'use strict';
/* ---------- 실물 카드: 종이 교적 카드를 스캔해 보관하고, 전산 카드와 그 자리에서 바꿔 본다 ----------
   그림은 사람 기록에 넣지 않는다. 한 쪽 = 문서 하나(member/main/photos/scan~{k} = { data, dept: '', at }), 사람에게는 쪽의 차례만 둔다: p.scan = [{ k: 표시, r: 돌린 횟수(0~3) }] — 서버에서는 member/main/visits/scan~{사람}에(store.js).
   dept를 비워 두므로 서버 규칙이 전체를 보는 분에게만 내준다(뒷면이 심방카드라서 심방 기록과 같은 범위). 볼 때만 한 쪽씩 읽는다. */
const SCAN = { ses: 0, pid: null, own: null, i: 0, z: 1, fit: true, cache: new Map(), turn: 0,
  put(k, d) { this.cache.delete(k); this.cache.set(k, d); while (this.cache.size > 12) this.cache.delete(this.cache.keys().next().value); } };   // 손에 쥐고 있는 것은 열두 쪽까지
const scanOf = p => (p && Array.isArray(p.scan) ? p.scan.filter(x => x && /^[\w-]{4,40}$/.test(x.k)) : []);
/* 종이 카드는 한 가정에 한 장인 일이 많다: 본인 것이 없으면 같은 가정에서 카드가 있는 분의 것을 보여 준다(세대주 먼저) */
function scanOwner(p) { if (!p) return null; if (scanOf(p).length) return p; const L = famOf(p.hid).filter(q => scanOf(q).length); return L.find(q => q.rel === '세대주') || L[0] || null; }
const scanName = (i, n) => (n > 2 ? `${i + 1}쪽` : i ? '뒷면' : '앞면');
function scanBtn(p) { if (!ME.all || !p || !IDX.person.has(p.id)) return ''; const has = !!scanOwner(IDX.person.get(p.id)); return `<button type="button" class="btn sm scan-b${has ? ' has' : ''}" data-act="scan-pane" title="${has ? '스캔해 둔 종이 카드로 바꿔 봅니다' : '아직 스캔이 없습니다. 눌러서 넣습니다'}">실물 카드</button>`; }

/* ── 그림 줄이기: 긴 쪽 2000점, 한 쪽에 80만 자 아래로(서버 문서 하나의 한도가 1MB) ── */
const SCAN_L = 2000, SCAN_MAX = 800000;
function scanShrink(src, w, h, rot) {
  const k = Math.min(1, SCAN_L / Math.max(w, h)), c = document.createElement('canvas'), x = c.getContext('2d'); let W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k)), q = 0.7, d = '';
  for (let n = 0; n < 8; n++) {
    c.width = rot % 2 ? H : W; c.height = rot % 2 ? W : H; x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.translate(c.width / 2, c.height / 2); x.rotate(rot * Math.PI / 2); x.drawImage(src, -W / 2, -H / 2, W, H); x.setTransform(1, 0, 0, 1, 0, 0);
    d = c.toDataURL('image/webp', q); if (!d.startsWith('data:image/webp')) d = c.toDataURL('image/jpeg', q);   // 사파리는 webp로 내보내지 못한다
    if (d.length <= SCAN_MAX) break; if (q > 0.5) q -= 0.1; else { W = Math.round(W * 0.85); H = Math.round(H * 0.85); }
  }
  return d;
}
const scanImg = url => new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => no(new Error('열 수 없는 그림입니다')); im.src = url; });
let PDFJS = null;
function loadPDF() {   // PDF를 읽는 도구(vendor/pdfjs)는 PDF를 고를 때만 불러온다
  if (!PDFJS) PDFJS = new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/pdfjs/pdf.min.js'; s.onload = () => { const L = window.pdfjsLib; L.GlobalWorkerOptions.workerSrc = 'vendor/pdfjs/pdf.worker.min.js'; ok(L); }; s.onerror = () => { PDFJS = null; s.remove(); no(new Error('PDF 도구를 불러오지 못했습니다')); }; document.head.append(s); });
  return PDFJS;
}
/* 고른 파일 → 쪽의 줄. 그림은 여기서 읽지 않고 볼 때 읽는다. bad = 읽지 못한 파일 */
async function scanPages(files) {
  const out = [], bad = [], fs = [...files].sort((a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true }));
  for (const f of fs) {
    if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') {
      try { const L = await loadPDF(), doc = await L.getDocument({ data: new Uint8Array(await f.arrayBuffer()), isEvalSupported: false, disableFontFace: true }).promise; for (let i = 1; i <= doc.numPages; i++) out.push({ name: f.name, no: i, of: doc.numPages, doc }); } catch (e) { bad.push(f.name); }
    } else if (/^image\//.test(f.type) || /\.(jpe?g|png|webp|bmp|gif)$/i.test(f.name)) out.push({ name: f.name, no: 1, of: 1, file: f });
    else bad.push(f.name);
  }
  return { pages: out, bad };
}
/* rot = 'auto': 세로로 찍힌 그림은 시계 반대 방향으로 90° 돌려 넣는다(2026-12-30 교역자: "카메라로 사진을 찍으면 세로로 나와서 … 시계반대방향으로 90도 돌려야 제대로 나와요. 업로드할 때부터 돌아가게"). 교인기록카드는 가로 */
const scanAuto = (rot, w, h) => (rot === 'auto' ? (h > w * 1.05 ? 3 : 0) : rot || 0);
async function scanRead(pg, rot) {   // 한 쪽 → 줄인 그림
  if (pg.doc) { const p = await pg.doc.getPage(pg.no), v1 = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: SCAN_L / Math.max(v1.width, v1.height) }), c = document.createElement('canvas'); c.width = Math.round(v.width); c.height = Math.round(v.height); await p.render({ canvasContext: c.getContext('2d'), viewport: v }).promise; p.cleanup(); return scanShrink(c, c.width, c.height, scanAuto(rot, c.width, c.height)); }
  const url = URL.createObjectURL(pg.file); try { const im = await scanImg(url); const r = scanAuto(rot, im.naturalWidth, im.naturalHeight); if (r && pg.turned) pg.turned.n++; return scanShrink(im, im.naturalWidth, im.naturalHeight, r); } finally { URL.revokeObjectURL(url); }
}

/* ── 넣기 · 빼기 ── */
function scanSet(pid, L) { const p = IDX.person.get(pid), dp = S.draft ? S.draft.fam.find(x => x.id === pid) : null; [p, dp].forEach(q => { if (!q) return; if (L.length) q.scan = L.map(x => ({ ...x })); else delete q.scan; }); }
async function scanAdd(pid, datas) {   // 그림을 먼저 올리고, 다 올라간 뒤에 카드에 적는다. 돌려주는 것: 넣은 쪽의 표시(실패면 null)
  const ks = datas.map((_, i) => `${uid()}${i}`.replace(/[^\w-]/g, ''));
  try { for (let i = 0; i < ks.length; i++) { await Store.scanPut(ks[i], datas[i]); SCAN.put(ks[i], datas[i]); } }
  catch (e) { ks.forEach(k => Store.scanDel(k).catch(() => { /* 올라가지 않은 쪽 */ })); toast('실물 카드를 넣지 못했습니다. ' + Store.why(e), 'bad'); return null; }
  const p = IDX.person.get(pid); if (!p) { ks.forEach(k => Store.scanDel(k).catch(() => { /* 무시 */ })); toast('그 사이 카드가 지워져 넣지 못했습니다.', 'bad'); return null; }
  const was = scanOf(p); scanSet(pid, was.concat(ks.map(k => ({ k, r: 0 }))));
  if (await commit()) return ks;
  { const q = IDX.person.get(pid); if (q) scanSet(pid, scanOf(q).filter(x => !ks.includes(x.k))); } ks.forEach(k => Store.scanDel(k).catch(() => { /* 무시 */ })); return null;
}
async function scanCut(pid, ks) { const p = IDX.person.get(pid); if (!p) return false; const was = scanOf(p); scanSet(pid, was.filter(x => !ks.includes(x.k))); if (await commit()) { ks.forEach(k => SCAN.cache.delete(k)); return true; } scanSet(pid, was); return false; }
async function scanData(k) { const h = SCAN.cache.get(k); if (h) return h; const ses = SCAN.ses, d = await Store.scanGet(k); if (ses !== SCAN.ses) return null; if (d) SCAN.put(k, d); return d; }   // 로그아웃한 뒤에 도착한 그림은 버린다

/* ── 카드 자리에서 바꿔 보기(2026-12-23 교역자: "실물카드를 누르면 전산상에 있는 교인기록카드 창이 실물카드로 바뀌게 하세요") ──
   전산 카드는 가려 둘 뿐 그대로 있다 — 고치던 것도 남는다. 같은 단추를 다시 누르거나 Esc면 돌아온다 */
function closeScan() { if (!SCAN.pid && !SCAN.el) return; const back = SCAN.pid; SCAN.pid = SCAN.own = null; drawScan(); if (back && back === S.mid) { const pn = $('#pane-card'); if (pn) { growAll(pn); pn.scrollTop = SCAN.top || 0; } } }
function openScan(pid) { const pn = $('#pane-card'); SCAN.top = pn ? pn.scrollTop : 0; SCAN.pid = pid; SCAN.own = null; SCAN.i = 0; SCAN.fit = true; if (pn) pn.scrollTop = 0; drawScan(); }
function syncScan() { if (!SCAN.pid) return; if (!S.hid || S.mid !== SCAN.pid) return closeScan(); drawScan(); }   // 카드를 다시 그릴 때: 같은 분이면 그대로, 다른 분을 열면 전산 카드부터
function drawScan() {
  let el = SCAN.el; const p = SCAN.pid ? IDX.person.get(SCAN.pid) : null, card = $('#pane-card .card'), btn = $('#pane-card .scan-b'), on = !!(p && ME.all && card);
  document.body.classList.toggle('sc-open', on); if (card) card.classList.toggle('sc-on', on);
  if (btn) { btn.textContent = on ? '전산 카드' : '실물 카드'; btn.setAttribute('aria-pressed', on); btn.title = on ? '교인기록카드로 돌아갑니다(Esc)' : btn.classList.contains('has') ? '스캔해 둔 종이 카드로 바꿔 봅니다' : '아직 스캔이 없습니다. 눌러서 넣습니다'; }
  if (!on) { SCAN.pid = null; if (el) { el.remove(); SCAN.el = null; } return; }
  if (!el) {
    el = SCAN.el = document.createElement('section'); el.id = 'scanpane'; el.className = 'scanpane'; el.setAttribute('aria-label', '실물 카드');
    el.innerHTML = `<div class="sc-bar"><div class="seg" id="sc-tabs"></div><span id="sc-who"></span><span class="sp"></span><button type="button" class="btn sm" data-sc="out" aria-label="작게">−</button><button type="button" class="btn sm" data-sc="fit" title="창에 맞춰 한 쪽이 다 보이게 · 다시 누르면 너비에 맞게">맞춤</button><button type="button" class="btn sm" data-sc="in" aria-label="크게">+</button><button type="button" class="btn sm" data-sc="rot">돌리기</button></div>
      <div class="sc-stage"><div class="sc-view" id="sc-view" tabindex="0"></div><button type="button" class="sc-nav l" data-sc="prev" aria-label="앞 쪽" hidden>‹</button><button type="button" class="sc-nav r" data-sc="next" aria-label="다음 쪽" hidden>›</button></div>
      <div class="sc-foot"><label class="btn sm sc-cam"><span id="sc-shot"></span><input type="file" id="sc-cam" accept="image/*" capture="environment" class="vh"></label><label class="btn sm"><span id="sc-add"></span><input type="file" id="sc-file" accept="image/*,.pdf" multiple class="vh"></label><label class="btn sm" id="sc-own" hidden><span></span><input type="file" id="sc-file3" accept="image/*,.pdf" multiple class="vh"></label><button type="button" class="btn sm" data-sc="swap">앞뒤 바꾸기</button><span class="sp"></span><button type="button" class="btn sm danger" data-sc="del">지우기</button></div>`;
    el.addEventListener('click', e => { const b = e.target.closest('[data-sc]'); if (b && !b.disabled) scanDo(b.dataset.sc, b); }); const v = el.querySelector('#sc-view'); scanHand(v); v.addEventListener('keydown', e => { if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && (SCAN.fit || v.scrollWidth <= v.clientWidth + 1)) { const b = el.querySelector(`[data-sc="${e.key === 'ArrowLeft' ? 'prev' : 'next'}"]`); if (b && !b.hidden) { e.preventDefault(); scanDo(b.dataset.sc, b); } } }); v.addEventListener('scroll', () => { if (v.isConnected) SCAN.at = [v.scrollLeft, v.scrollTop]; });
    ['#sc-file', '#sc-cam'].forEach(k => el.querySelector(k).addEventListener('change', e => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) scanTake(fs); }));
    if (window.ResizeObserver) new ResizeObserver(() => { if (SCAN.fit) scanFit(); }).observe(v);   // 창 크기를 바꿔도 맞춤 그대로
    el.querySelector('#sc-file3').addEventListener('change', e => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) scanTake(fs, SCAN.pid); });
    el.addEventListener('dragover', e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); el.classList.add('drop'); } }); el.addEventListener('dragleave', e => { if (!el.contains(e.relatedTarget)) el.classList.remove('drop'); });
    el.addEventListener('drop', e => { el.classList.remove('drop'); if (!e.dataTransfer || !e.dataTransfer.files.length) return; e.preventDefault(); scanTake([...e.dataTransfer.files]); });
  }
  if (el.parentNode !== card) { const at = SCAN.at; $('#kinsum').after(el); if (at && $('#sc-img')) { const v = $('#sc-view'); v.scrollLeft = at[0]; v.scrollTop = at[1]; } }   // 카드를 다시 그려도 보던 자리 그대로
  const ow = scanOwner(p), L = scanOf(ow), n = L.length; SCAN.own = ow ? ow.id : null; SCAN.i = Math.max(0, Math.min(SCAN.i, n < 2 ? n : n - 1));   // 아직 없는 앞면 · 뒷면 자리도 열어 볼 수 있다
  $('#sc-who').textContent = ow && ow !== p ? `${ow.name}님의 카드(같은 가정)` : ''; const oth = !!(ow && ow !== p); const nx = n < 2 ? scanName(n, 2) : '쪽', wh = oth ? `${ow.name}님 ` : ''; $('#sc-add').textContent = `${wh}${nx} ${n < 2 ? '올리기' : '더하기'}`; $('#sc-shot').textContent = `${nx} 찍기`; $('#sc-add').parentNode.classList.toggle('primary', n < 2); $('#sc-shot').parentNode.classList.toggle('primary', n < 2); $('#sc-own').hidden = !oth; $('#sc-own span').textContent = `${p.name}님 카드로 따로 넣기`;
  $('#sc-tabs').innerHTML = (n > 1 ? L : [0, 1]).map((_, i) => `<button type="button" data-sc="tab" data-i="${i}" class="${i === SCAN.i ? 'on' : ''}${i < n ? '' : ' none'}"${i > n ? ' disabled' : ''}${i < n ? '' : ' title="아직 없습니다"'}>${i < n ? '' : '+ '}${scanName(i, n)}</button>`).join('');
  { const last = n > 1 ? n - 1 : n, pv = $('[data-sc="prev"]'), nx = $('[data-sc="next"]'); if (pv) { pv.hidden = SCAN.i <= 0; nx.hidden = SCAN.i >= last; } }   // 사진 좌우의 ‹ › (2026-12-30 교역자: "사진 좌우로 투명한 < > 화살표 버튼 만들어서 앞 뒤를 이동")
  el.querySelectorAll('[data-sc]').forEach(b => { if (b.dataset.sc !== 'tab') b.disabled = SCAN.i >= n || (b.dataset.sc === 'swap' && n < 2); }); const sw = el.querySelector('[data-sc="swap"]'); sw.textContent = n > 2 ? '앞으로 옮기기' : '앞뒤 바꾸기'; if (n > 2 && !SCAN.i) sw.disabled = true;
  scanShow();
}
async function scanShow() {
  const v = $('#sc-view'); if (!v) return; const ow = SCAN.own && IDX.person.get(SCAN.own), pg = scanOf(ow)[SCAN.i], turn = ++SCAN.turn;
  if (!pg) {   // 고르는 칸은 아래 줄에 늘 있는 것을 쓴다 — 사진을 찍는 사이 화면이 다시 그려져도 찍은 것이 사라지지 않게
    const nm = scanName(scanOf(ow).length, 2), key = 'none/' + nm; if (v.dataset.k === key) return; v.dataset.k = key; v.style.removeProperty('--pic'); v.scrollTop = v.scrollLeft = 0;
    v.innerHTML = `<div class="sc-empty"><b>${nm}이 아직 없습니다</b><div class="row"><label class="btn primary sc-cam" for="sc-cam">사진 찍기</label><label class="btn primary" for="sc-file">파일 고르기</label></div><span>사진(JPG · PNG)과 PDF. <i class="sc-drag">이 자리에 끌어다 놓아도 됩니다. </i>${scanOf(ow).length ? '' : '앞면 · 뒷면을 한꺼번에 골라도 됩니다.'}</span></div>`; return; }
  const key = pg.k + '/' + (pg.r || 0); if (v.dataset.k === key) return SCAN.fit ? scanFit() : scanZoom(SCAN.z);
  v.dataset.k = ''; v.innerHTML = '<p class="sc-msg">여는 중…</p>'; let d = null, err = null;
  try { d = await scanData(pg.k); if (d && pg.r) { const im = await scanImg(d), c = document.createElement('canvas'), w = im.naturalWidth, h = im.naturalHeight; c.width = pg.r % 2 ? h : w; c.height = pg.r % 2 ? w : h; const x = c.getContext('2d'); x.translate(c.width / 2, c.height / 2); x.rotate(pg.r * Math.PI / 2); x.drawImage(im, -w / 2, -h / 2); d = c.toDataURL('image/jpeg', 0.92); } } catch (e) { err = e; }
  if (turn !== SCAN.turn || !v.isConnected) return;
  if (!d) { v.innerHTML = `<p class="sc-msg">${err ? '실물 카드를 읽지 못했습니다. ' + esc(Store.why(err).replace(/^서버에 저장하지 못했습니다\. ?/, '')) : '이 쪽의 그림이 없습니다. "지우기"를 누르고 다시 넣어 주세요.'}</p>`; return; }
  v.innerHTML = '<img id="sc-img" alt="스캔한 종이 카드" draggable="false">'; { const im = $('#sc-img'); im.style.visibility = 'hidden'; im.src = d; try { await im.decode(); } catch (e) { /* 그림이 깨졌으면 그대로 둔다 */ } if (turn !== SCAN.turn || !im.isConnected) return; im.style.visibility = ''; } v.dataset.k = key; v.scrollTop = v.scrollLeft = 0; if (SCAN.fit) scanFit(); else scanZoom(SCAN.z);
}
/* 창에 맞춤: 한 쪽이 통째로 보이는 크기(2026-12-29 교역자: "처음부터 브라우저 창 크기에 맞춤으로 나오게 하세요") */
function scanWhole() { const v = $('#sc-view'), im = $('#sc-img'); if (v) v.style.removeProperty('--pic'); return v && im && im.naturalWidth && v.offsetWidth ? Math.min(1, (v.offsetHeight - 1) / (v.offsetWidth * im.naturalHeight / im.naturalWidth)) : 1; }
function scanFit() { SCAN.fit = true; scanZoom(scanWhole()); }
/* 크기 바꾸기: 보고 있던 자리(cx · cy = 창 안의 자리)를 붙잡는다. 1 = 창 너비에 맞춤 */
function scanZoom(z, cx, cy) { const v = $('#sc-view'), im = $('#sc-img'); if (!v || !im) return; z = Math.min(6, Math.max(0.1, z)); const x = cx == null ? v.clientWidth / 2 : cx, y = cy == null ? v.clientHeight / 2 : cy, f = z / (+im.dataset.z || 1), sx = (v.scrollLeft + x) * f - x, sy = (v.scrollTop + y) * f - y; SCAN.z = z; im.dataset.z = z; im.style.width = z * 100 + '%'; if (im.naturalWidth && v.offsetWidth) v.style.setProperty('--pic', `${v.offsetWidth * z * im.naturalHeight / im.naturalWidth}px`);   /* 휴대폰: 보는 자리의 높이를 사진에 맞춘다(2026-12-30 교역자: "사진 위아래 회색 없애서 화면 맞추세요"). 크게 하면 화면이 닿는 데까지 커진다 */ v.classList.toggle('big', z > 1); if (f !== 1) { v.scrollLeft = sx; v.scrollTop = sy; } }
function scanHand(v) {   // 끌어서 옮기기(마우스) · Ctrl+휠 · 두 손가락 · 두 번 누르기
  let d = null, pin = null; const at = (x, y) => { const b = v.getBoundingClientRect(); return [x - b.left, y - b.top]; };
  v.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' || e.button || !$('#sc-img')) return; d = { x: e.clientX, y: e.clientY, l: v.scrollLeft, t: v.scrollTop }; v.setPointerCapture(e.pointerId); v.classList.add('grab'); });
  v.addEventListener('pointermove', e => { if (d) { v.scrollLeft = d.l - (e.clientX - d.x); v.scrollTop = d.t - (e.clientY - d.y); } }); ['pointerup', 'pointercancel'].forEach(t => v.addEventListener(t, () => { d = null; v.classList.remove('grab'); }));
  v.addEventListener('wheel', e => { if (!e.ctrlKey) return; e.preventDefault(); SCAN.fit = false; scanZoom(SCAN.z * (e.deltaY < 0 ? 1.15 : 1 / 1.15), ...at(e.clientX, e.clientY)); }, { passive: false });
  v.addEventListener('dblclick', e => { if (!$('#sc-img')) return; if (SCAN.fit) { SCAN.fit = false; scanZoom(SCAN.z * 2.2, ...at(e.clientX, e.clientY)); } else scanFit(); });
  const gap = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY) || 1;
  v.addEventListener('touchstart', e => { pin = e.touches.length === 2 ? { g: gap(e.touches), z: SCAN.z } : null; }, { passive: true }); v.addEventListener('touchend', () => { pin = null; });
  v.addEventListener('touchmove', e => { if (!pin || e.touches.length !== 2) return; e.preventDefault(); SCAN.fit = false; const t = e.touches; scanZoom(pin.z * gap(t) / pin.g, ...at((t[0].clientX + t[1].clientX) / 2, (t[0].clientY + t[1].clientY) / 2)); }, { passive: false });
}
async function scanDo(k, b) {
  const ow = SCAN.own && IDX.person.get(SCAN.own), L = scanOf(ow), i = SCAN.i;
  if (k === 'tab' || k === 'prev' || k === 'next') { SCAN.i = k === 'tab' ? +b.dataset.i : Math.max(0, Math.min(SCAN.i + (k === 'next' ? 1 : -1), L.length > 1 ? L.length - 1 : L.length)); SCAN.fit = true; return drawScan(); } if (!L[i]) return;
  if (k === 'in' || k === 'out') { SCAN.fit = false; return scanZoom(k === 'in' ? SCAN.z * 1.3 : SCAN.z / 1.3); } if (k === 'fit') { if (!SCAN.fit) return scanFit(); SCAN.fit = false; return scanZoom(1); }
  if (k === 'rot' || k === 'swap') { const N = L.map(x => ({ ...x })); if (k === 'rot') N[i].r = ((N[i].r || 0) + 1) % 4; else { const j = N.length > 2 ? i - 1 : 0, o = N.length > 2 ? i : 1; [N[j], N[o]] = [N[o], N[j]]; if (N.length > 2) SCAN.i = j; } scanSet(ow.id, N); drawScan(); if (!(await commit())) { scanSet(ow.id, L); drawScan(); } return; }
  if (k === 'print') { const im = $('#sc-img'); if (!im) return; const ds = [], no = []; try { for (const [n, x] of L.entries()) { const d = await scanData(x.k); if (!d) no.push(n + 1); ds.push(d ? await scanTurn(d, x.r || 0) : null); } } catch (e) { return toast('실물 카드를 읽지 못했습니다.', 'bad'); } const wide = []; for (const d of ds) { if (!d) { wide.push(null); continue; } const q = await scanImg(d); wide.push(q.naturalWidth >= q.naturalHeight); } const land = wide.some(Boolean), out = []; for (let n = 0; n < ds.length; n++) out.push(ds[n] && land && !wide[n] ? await scanTurn(ds[n], 3) : ds[n]);   // 가로가 섞여 있으면 세로 쪽은 눕혀서 종이에 가득 차게
    if (no.length) toast(`${no.join(' · ')}쪽은 그림이 없습니다. 인쇄에는 그 자리에 적혀 나옵니다.`, 'bad', 8000);   // 빠진 쪽을 조용히 건너뛰지 않는다(934)
    return printDoc(out.map((d, n) => `<section class="pg sc-pg ${land ? 'land' : 'port'}">${d ? `<img src="${d}" alt="">` : `<p>${n + 1}쪽 그림 없음</p>`}</section>`).join(''), land); }
  if (k === 'del') { if (!(await ask('이 쪽을 지울까요?', `<p>${esc(ow.name)}님의 실물 카드 ${scanName(i, L.length)}을 지웁니다. 되돌릴 수 없습니다.</p>`, [{ label: '지우기', cls: 'danger', val: 1 }, { label: '취소', cls: 'ghost', val: null }]))) return; if (await scanCut(ow.id, [L[i].k])) { SCAN.i = Math.max(0, Math.min(i, L.length - 2)); SCAN.fit = true; toast('지웠습니다.'); } render1(); }
}
const scanTurn = async (d, r) => { if (!r) return d; const im = await scanImg(d); return scanShrink(im, im.naturalWidth, im.naturalHeight, r); };
const render1 = () => { if (S.view === 'card' && !S.editing) keepScroll(renderCard); drawScan(); };
/* 놓은(고른) 파일: 지금 보고 있는 카드의 주인에게 차례로 더한다 */
async function scanTake(files, to) {
  const pid = to || SCAN.own || SCAN.pid; if (!pid || SCAN.busy) return; SCAN.busy = true;
  try {
    toast('읽는 중…', '', 60000); const { pages, bad } = await scanPages(files), n0 = scanOf(IDX.person.get(pid)).length;
    if (!pages.length) return toast('읽을 수 있는 파일이 없습니다. JPG · PNG · PDF를 골라 주세요.', 'bad');
    if (pages.length > 8) return toast(`${pages.length}쪽입니다. 여러 분의 카드라면 ☰ → 불러오기 → 실물 카드 스캔에서 넣어 주세요.`, 'bad', 8000);
    const ds = [], turned = { n: 0 }; for (const g of pages) { g.turned = turned; ds.push(await scanRead(g, 'auto')); } const ks = await scanAdd(pid, ds); if (!ks) return;
    if (SCAN.pid) { SCAN.own = pid; SCAN.i = n0; SCAN.fit = true; } toast(`${n0 + ks.length === 1 ? '앞면을 넣었습니다. 뒷면도 넣을 수 있습니다.' : n0 === 1 && ks.length === 1 ? '뒷면을 넣었습니다.' : `실물 카드 ${ks.length}쪽을 넣었습니다.`}${turned.n ? ' 세로 사진은 가로로 돌렸습니다. 거꾸로면 "돌리기"를 누르세요.' : ''}${bad.length ? ` 읽지 못한 파일 ${bad.length}개.` : ''}`); render1();
  } catch (e) { toast('파일을 읽지 못했습니다. ' + (e.message || ''), 'bad'); } finally { SCAN.busy = false; }
}

/* ── 한꺼번에 넣기: 왼쪽에 스캔, 오른쪽에서 이름을 찾아 Enter ──
   파일 이름에 교인 이름이 있으면 그분을 먼저 골라 둔다. 이름만으로 정할 수 없으면(동명이인 · 없는 이름) 고르지 않는다 */
const SI = { pages: [], at: 0, n: 2, take: 0, rot: [0, 0], done: [], sel: null, sig: '', q: '', img: new Map(), tick: 0, ready: false, held: false };
/* 파일 이름의 교인: 서로 다른 이름이 둘 이상 들어 있으면 누구 것인지 알 수 없으므로 고르지 않는다(30차 발견 862) */
const SCAN_WORD = /^(?:앞|뒤|앞면|뒷면|뒤면|앞쪽|뒤쪽|뒷쪽|앞장|뒷장|님|씨|댁|가정|가족|카드|교적|교적부|교인|기록|심방|실물|스캔|사본|원본|성도|집사|안수집사|서리집사|권사|장로|목사|전도사|강도사|사모|청년|학생)+$/;
function scanFileName(f) {
  const by = new Set(DB.people.map(nameKey).filter(Boolean)), hit = new Set(); let odd = false;
  (f.replace(/\.[^.]+$/, '').normalize('NFC').match(/[가-힣]+[A-Za-z]?/g) || []).forEach(t => {
    if (by.has(t)) return hit.add(t); if (SCAN_WORD.test(t)) return; let n = Math.min(5, t.length - 1);
    for (; n >= 2; n--) if (by.has(t.slice(0, n)) && SCAN_WORD.test(t.slice(n))) return hit.add(t.slice(0, n));   // "홍길동앞" · "홍길동님카드"처럼 붙여 쓴 말은 떼고 본다(31차 발견 930)
    for (let i = 0; i < t.length; i++) for (n = 3; n <= 5 && i + n <= t.length; n++) if (by.has(t.slice(i, i + n))) odd = true; });   // 알 수 없는 말에 교인 이름이 섞여 있으면 저절로 넣지 않는다
  return hit.size === 1 && !odd ? [...hit][0] : '';
}
const scanCand = nm => DB.people.filter(p => !p.shadow && !isNon(p) && nameKey(p) === nm);
/* 이름이 같은 분이 둘이면 파일마다 따로 고르게 한다 — 앞 · 뒤만 다른 파일은 한 분 것(31차 발견 931) */
const siBase = f => f.replace(/\.[^.]+$/, '').normalize('NFC').replace(/(앞|뒤|뒷)(면|쪽|장)?/g, '').replace(/[\s_.-]+$/, '');
/* 지금 볼 묶음의 쪽 수: 이름이 같은 파일은 모두, 이름이 없으면 "한 분에 n쪽" — 단 PDF가 끝나면 거기서 끊는다(다음 PDF의 첫 쪽과 섞지 않게. 863) */
const siTake = () => { const P = SI.pages, a = P[SI.at]; if (!a) return 0; if (SI.take) return Math.min(SI.take, P.length - SI.at); let n = 1; const nx = () => { const q = P[SI.at + n]; return q && !q.used ? q : null; }; if (a.nm) { const two = scanCand(a.nm).length > 1; while (nx() && nx().nm === a.nm && (!two || siBase(nx().name) === siBase(a.name))) n++; return n; } while (n < SI.n && nx() && !nx().nm && nx().doc === a.doc) n++; return n; };
const siRot = (x, i) => (SI.pages[x].r != null ? SI.pages[x].r : SI.rot[i] || 0);   // 돌린 방향: 그 쪽에 정한 것이 먼저, 없으면 바로 앞 분의 같은 자리와 같게
const siSig = p => (p ? [p.name, p.birth, p.hid].join('|') : ''), siPick = id => { SI.sel = id || null; SI.sig = id ? siSig(IDX.person.get(id)) : ''; };
async function scanIn(files) {
  const w = toast('파일을 읽는 중…', '', 120000), { pages, bad } = await scanPages(files); void w; $('#toast').className = '';
  if (!pages.length) return toast('읽을 수 있는 파일이 없습니다. JPG · PNG · PDF를 골라 주세요.', 'bad');
  pages.forEach(p => { p.nm = scanFileName(p.name); }); Object.assign(SI, { pages, at: 0, take: 0, rot: [0, 0], done: [], sel: null, q: '', busy: false }); SI.img.clear();
  openModal(`<div class="si-head"><h2>실물 카드 넣기</h2><span id="si-n"></span><span class="sp"></span><label title="파일 이름에 교인 이름이 있으면 그 이름의 파일을 모두 한 분 것으로 봅니다">이름 없는 파일은 한 분에 <span class="seg" id="si-per"><button type="button" data-n="1">1쪽</button><button type="button" data-n="2">2쪽</button></span></label></div>
    <div class="si-body"><div class="si-left"><div class="si-imgs" id="si-imgs"></div><div class="si-tools"><button type="button" class="btn sm" data-si="less">쪽 빼기</button><button type="button" class="btn sm" data-si="more">다음 쪽도 이분 것</button></div></div>
    <div class="si-right"><label class="si-lb" for="si-q">누구의 카드입니까?</label><input id="si-q" class="search" autocomplete="off" placeholder="이름 · 전화 · 주소"><div class="si-list" id="si-list"></div><div class="si-new" id="si-new"></div>
      <button type="button" class="btn primary wide" data-si="save">넣고 다음 <kbd>Enter</kbd></button><div class="row"><button type="button" class="btn" data-si="skip">건너뛰기</button><button type="button" class="btn" data-si="undo">방금 것 되돌리기</button></div>
      <button type="button" class="btn wide" data-si="auto" id="si-auto"></button><button type="button" class="btn ghost wide" data-si="end">마치기</button></div></div>`);
  const m = $('#modal .modal'); m.classList.add('hold', 'si');
  m.addEventListener('click', e => { const b = e.target.closest('[data-si],[data-n],[data-pick],[data-rot]'); if (!b || b.disabled) return; if (b.dataset.n) { SI.n = +b.dataset.n; SI.take = 0; return siDraw(); } if (b.dataset.pick) { siPick(b.dataset.pick); siList(); return $('#si-q').focus(); } if (b.dataset.rot) { const i = +b.dataset.rot; SI.rot[i] = SI.pages[SI.at + i].r = (siRot(SI.at + i, i) + 1) % 4; siImgs(); return $('#si-q').focus(); } siDo(b.dataset.si); });
  m.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); } });   // 잘못 누른 Esc로 남은 쪽을 잃지 않게
  const q = $('#si-q'); q.oninput = () => { SI.q = q.value; siPick(null); siList(true); }; q.onkeyup = e => { if (e.key === 'Enter') SI.held = false; };
  q.onkeydown = e => { if (e.isComposing) return; if (e.key === 'Enter') { e.preventDefault(); if (e.repeat || SI.held || !SI.ready) return; SI.held = true; siDo('save'); } else if (/^Arrow(Up|Down)$/.test(e.key)) { const L = [...$$('#si-list [data-pick]')].map(b => b.dataset.pick); if (!L.length) return; e.preventDefault(); const i = L.indexOf(SI.sel); siPick(L[e.key === 'ArrowDown' ? Math.min(L.length - 1, i + 1) : Math.max(0, i - 1)]); siList(); } };
  siDraw(); if (bad.length) toast(`읽지 못한 파일 ${bad.length}개: ${bad.slice(0, 3).join(', ')}`, 'bad', 7000);
}
function siDraw() {   // 다음 묶음을 놓는다
  if (!$('#si-n')) return; const a = SI.pages[SI.at], n = siTake(); siPick(null); SI.q = a && a.nm ? a.nm : ''; $('#si-q').value = SI.q;
  $('#si-n').textContent = `${Math.min(SI.at + n, SI.pages.length)} / ${SI.pages.length}쪽 · 넣은 분 ${SI.done.filter(d => d.pid).length}명`; $$('#si-per button').forEach(b => b.classList.toggle('on', +b.dataset.n === SI.n));
  siImgs(); siList(true); siBtns(); if (matchMedia('(hover:hover)').matches) $('#si-q').focus();
}
function siBtns() { if (!$('#si-n')) return; const n = siTake(), no = !SI.pages[SI.at], b = k => $(`[data-si="${k}"]`); b('less').disabled = SI.busy || n < 2; b('more').disabled = SI.busy || no || SI.at + n >= SI.pages.length; b('save').disabled = SI.busy || no || !SI.sel; b('skip').disabled = SI.busy || no; b('undo').disabled = SI.busy || !SI.done.length; b('end').disabled = !!SI.busy; const k = siAuto().length; $('#si-auto').disabled = SI.busy || !k; $('#si-auto').textContent = k ? `파일 이름으로 찾은 ${k}명(${siAuto().reduce((a, x) => a + x[1].length, 0)}쪽) 한꺼번에 넣기` : '파일 이름으로 찾은 분 없음'; }
function siImgs() {
  const box = $('#si-imgs'); if (!box) return; const n = siTake(); if (!n) { box.innerHTML = `<p class="sc-msg">${SI.pages.length}쪽을 모두 보았습니다.</p>`; return; }
  box.innerHTML = SI.pages.slice(SI.at, SI.at + n).map((p, i) => `<figure><figcaption><b>${scanName(i, n)}</b><span>${esc(p.name)}${p.of > 1 ? ` · ${p.no}쪽` : ''}</span><button type="button" class="btn sm" data-rot="${i}">돌리기</button></figcaption><div class="si-im" data-x="${SI.at + i}">여는 중…</div></figure>`).join('');
  /* Enter는 새 그림이 다 보이고 0.4초 뒤부터 받는다 — 두 번 잇달아 눌러 다음 분까지 저장되지 않게(865) */
  const tk = ++SI.tick; let left = n; SI.ready = false; SI.pages.slice(SI.at, SI.at + n).forEach(async (p, i) => { const x = SI.at + i, r = siRot(x, i); let d = null; try { d = await siData(x, r); } catch (e) { d = null; } const c = box.querySelector(`[data-x="${x}"]`); if (!c || tk !== SI.tick) return; if (d) { c.innerHTML = '<img alt="">'; c.firstChild.src = d; } else c.textContent = '읽지 못했습니다'; if (!--left) setTimeout(() => { if (tk === SI.tick) SI.ready = true; }, 400); });
}
async function siData(x, r) { const k = x + '/' + r, h = SI.img.get(k); if (h) return h; const pg = SI.pages[x], ses = SCAN.ses, d = await scanRead(pg, r); if (ses !== SCAN.ses) throw new Error('로그아웃했습니다'); SI.img.set(k, d); while (SI.img.size > 8) SI.img.delete(SI.img.keys().next().value); return d; }
function siList(pick) {
  const box = $('#si-list'); if (!box) return; const mt = matcher(SI.q), nk = SI.q.replace(/\s/g, ''), ex = nk ? scanCand(nk) : [];
  const L = mt ? DB.people.filter(p => !p.shadow && !isNon(p) && (mt.p(p) || mt.h(IDX.house.get(p.hid) || {}))).sort((a, b) => (nameKey(b) === nk) - (nameKey(a) === nk) || (b.status === '재적') - (a.status === '재적') || ko(a.name, b.name)).slice(0, 40) : [];
  if (pick) siPick(ex.length === 1 ? ex[0].id : L.length === 1 ? L[0].id : null);   // 같은 이름이 둘이면 고르게 둔다
  box.innerHTML = L.map(p => { const o = scanOf(p).length, h = IDX.house.get(p.hid) || {}; return `<button type="button" class="li${p.id === SI.sel ? ' on' : ''}" data-pick="${p.id}"><span><b>${ripMark(p)}${esc(p.name)}</b><i>${esc([p.birth, p.office, p.status !== '재적' && p.status].filter(Boolean).join(' · '))}</i></span><span class="sub">${esc([p.dept, unitText(p), `${houseName(p.hid)} 가정`, h.address].filter(Boolean).join(' · '))}</span>${o ? `<span class="cnt">있음 ${o}쪽</span>` : ''}</button>`; }).join('') || (SI.q ? '<p class="sc-msg">찾는 분이 없습니다.</p>' : '');
  $('#si-new').innerHTML = !ex.length && /^[가-힣]{2,5}[A-Za-z]?$/.test(nk) ? `<button type="button" class="btn wide" data-si="new">${esc(nk)} — 새 카드 만들고 넣기</button>` : '';
  const on = box.querySelector('.on'); if (on) on.scrollIntoView({ block: 'nearest' }); if (!pick || $('[data-si="save"]')) siBtns();
}
/* 파일 이름으로 정해진 분: 그 이름이 교적에 한 분뿐이고, 아직 실물 카드가 없는 분만 */
function siAuto() { const g = new Map(); SI.pages.forEach((p, i) => { if (i < SI.at || p.used || !p.nm) return; if (!g.has(p.nm)) g.set(p.nm, []); g.get(p.nm).push(i); }); const out = []; g.forEach((xs, nm) => { const c = scanCand(nm); if (c.length === 1 && !scanOf(c[0]).length && xs.length <= 8) out.push([c[0].id, xs]); }); return out; }
const siMade = p => { const o = personDoc(p), h = IDX.house.get(p.hid) || {}; delete o.scan; return JSON.stringify([o, h.address, h.tel, h.housing]); };
const siSkip = () => { while (SI.pages[SI.at] && SI.pages[SI.at].used) SI.at++; };
async function siPut(pid, xs) {
  const p = IDX.person.get(pid); if (!p) return null; const ds = []; for (let i = 0; i < xs.length; i++) ds.push(await siData(xs[i], siRot(xs[i], i)));
  const ks = await scanAdd(pid, ds); if (ks) { xs.forEach(x => { SI.pages[x].used = true; }); } return ks;
}
async function siDo(k) {
  if (SI.busy) return; const at = SI.at, n = siTake(), xs = Array.from({ length: n }, (_, i) => at + i);
  if (k === 'end') { closeModal(null); SI.pages.forEach(p => { if (p.doc && p.no === 1) p.doc.destroy(); }); SI.pages = []; SI.img.clear(); return render(); }
  if (k === 'less' || k === 'more') { SI.take = n + (k === 'more' ? 1 : -1); const q = SI.q, s = SI.sel; siImgs(); SI.q = q; SI.sel = s; return siBtns(); }
  if (k === 'skip') { if (!n) return; SI.done.push({ at, take: n }); SI.at += n; SI.take = 0; siSkip(); return siDraw(); }
  if (k === 'undo') { const d = SI.done[SI.done.length - 1]; if (!d) return; SI.busy = true; siBtns(); let ok = true; if (d.sets) for (const s of d.sets) { if (ok) ok = await scanCut(s.pid, s.ks); if (ok) s.xs.forEach(x => { SI.pages[x].used = false; }); }
    let left = false; if (ok && d.made) { const p = IDX.person.get(d.pid); if (p && !scanOf(p).length && !(await Store.scanLeft(p.id)) && siMade(p) === d.made && famOf(p.hid).length === 1 && !(IDX.vis.get(p.hid) || []).length) { DB.people = DB.people.filter(x => x !== p); await commit(); } else left = !!p; }   // 방금 만든 카드도 함께 — 그 사이 누가 한 칸이라도 적었으면 카드는 둔다(866)
    SI.busy = false; if (ok) { SI.done.pop(); SI.at = d.at; SI.take = d.take || 0; toast(left ? '스캔만 뺐습니다. 새 카드에는 그 사이 더한 내용이나 스캔이 있어 그대로 두었습니다.' : '되돌렸습니다.', '', left ? 7000 : undefined); } return siDraw(); }
  if (k === 'save' || k === 'new') {
    if (!n || (k === 'save' && !SI.sel)) return; let pid = SI.sel, made = '';
    if (k === 'save' && siSig(IDX.person.get(pid)) !== SI.sig) { siList(true); siPick(null); siList(); return toast('고른 분의 카드가 그 사이 바뀌었습니다. 다시 골라 주세요.', 'bad'); }   // 이름 · 생년월일 · 가정(867)
    SI.busy = true; siBtns();
    try {
      for (let i = 0; i < xs.length; i++) await siData(xs[i], siRot(xs[i], i));   // 그림부터 읽어 본다 — 깨진 파일로 빈 카드가 생기지 않게(873)
      if (k === 'new') { const nm = SI.q.replace(/\s/g, ''); if (scanCand(nm).length) return; const h = { id: uid(), address: '', tel: '', housing: '', updated: nowISO() }, p = Object.assign(P0(), { id: uid(), hid: h.id, rel: '세대주', name: nm, dept: ADULT, status: '재적' }); DB.houses.push(h); DB.people.push(p); reindex(); pid = p.id; if (!(await commit())) { DB.houses = DB.houses.filter(x => x !== h); DB.people = DB.people.filter(x => x !== p); reindex(); return; } made = siMade(IDX.person.get(pid)); }
      const ks = await siPut(pid, xs); if (!ks) { if (made) toast('새 카드는 만들었지만 스캔은 넣지 못했습니다. 이름을 찾아 다시 넣어 주세요.', 'bad', 7000); return; } const nm = IDX.person.get(pid).name; SI.done.push({ at, take: SI.take, pid, made, sets: [{ pid, ks, xs }] }); SI.at += n; SI.take = 0; siSkip(); toast(`${nm}님의 카드를 넣었습니다.${k === 'new' ? ' 새 카드의 내용은 나중에 "실물 카드"를 보며 적으세요.' : ''}`);
    } catch (e) { toast('이 쪽을 읽지 못했습니다. ' + (e.message || ''), 'bad'); } finally { SI.busy = false; siDraw(); }
    return;
  }
  if (k === 'auto') {
    const L = siAuto(); if (!L.length) return; SI.busy = true; siBtns(); const sets = [];
    try { for (const [pid, ix] of L) { if (!$('#si-auto')) break; $('#si-auto').textContent = `넣는 중 ${sets.length + 1} / ${L.length}`; const ks = await siPut(pid, ix); if (!ks) break; sets.push({ pid, ks, xs: ix }); } } catch (e) { toast('읽지 못한 쪽이 있어 멈췄습니다. ' + (e.message || ''), 'bad'); }
    SI.busy = false; sets.forEach(s => SI.done.push({ at: s.xs[0], pid: s.pid, sets: [s] })); SI.take = 0; siSkip(); siDraw(); if (sets.length) toast(`${sets.length}명의 카드를 넣었습니다.`);
  }
}
const scanCount = () => { const o = new Set(); let n = 0; DB.people.forEach(p => { const k = scanOf(p).length; if (k) { o.add(p.hid); n += k; } }); return [o.size, n]; };
const scanPrint = () => { if (!SCAN.pid || !$('#sc-img')) return false; scanDo('print'); return true; };   // 카드 위의 "인쇄"는 보이는 것을 인쇄한다
Object.assign(ACT, { 'scan-pane': () => { if (S.mid && IDX.person.has(S.mid)) { if (SCAN.pid) closeScan(); else openScan(S.mid); } } });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && SCAN.pid && !KP.origin && $('#modal').hidden && !$('#pop-menu') && $('#more-pop').hidden) closeScan(); }, true);   // 다른 창 · 차림표가 열려 있으면 그것부터 닫힌다

/* 체험판의 견본: 저장된 그림이 없는 표시(demo-…)는 그 가정의 내용으로 그려 보여 준다(가상 자료) */
function scanDemo(k) {
  const p = DB.people.find(q => scanOf(q).some(x => x.k === k)); if (!p) return null; const back = /-2$/.test(k), W = 1400, H = 1000, c = document.createElement('canvas'), x = c.getContext('2d'), hand = '"Nanum Pen Script","Gaegu","Segoe Print",cursive'; c.width = W; c.height = H;
  x.fillStyle = '#f6f1e2'; x.fillRect(0, 0, W, H); x.strokeStyle = '#3d7a57'; x.fillStyle = '#2f6547'; x.lineWidth = 2; x.textBaseline = 'middle';
  const T = (t, a, b, s, f) => { x.font = `${s}px ${f || 'sans-serif'}`; x.fillText(t, a, b); }, box = (a, b, w, h) => x.strokeRect(a, b, w, h), ink = (t, a, b, s) => { x.save(); x.fillStyle = '#26345c'; x.translate(a, b); x.rotate(-0.012); T(String(t || ''), 0, 0, s || 34, hand); x.restore(); };
  x.textAlign = 'center'; T(back ? '심 방 카 드' : '교 인 기 록 카 드', W / 2, 70, 44); x.textAlign = 'left';
  const h = IDX.house.get(p.hid) || {};
  if (!back) { [['이름', p.name], ['성별', p.sex], ['생년월일', p.birth], ['휴대폰', p.phone], ['신급', p.faith], ['직분', p.office], ['주소', h.address]].forEach(([l, v], i) => { const w = i === 6 ? 1260 : 420, a = 70 + (i % 3) * 420, b = 130 + Math.floor(i / 3) * 80; box(a, b, w, 80); T(l, a + 14, b + 40, 24); ink(v, a + 120, b + 42); }); T('가족사항', 70, 420, 26); ['이름', '관계', '생년월일', '신급', '직분'].forEach((l, i) => { box(70 + i * 252, 445, 252, 50); T(l, 84 + i * 252, 470, 22); }); for (let r = 0; r < 8; r++) { const q = famOf(p.hid).filter(o => o !== p)[r]; [q && q.name, q && q.rel, q && q.birth, q && q.faith, q && q.office].forEach((v, i) => { box(70 + i * 252, 495 + r * 55, 252, 55); if (v) ink(v, 84 + i * 252, 524 + r * 55, 30); }); } }
  else { ['심방년월일', '심방자', '성경 · 찬송', '심방소견'].forEach((l, i) => { const a = [70, 290, 510, 780][i], w = [220, 220, 270, 550][i]; box(a, 130, w, 55); T(l, a + 14, 158, 22); }); for (let r = 0; r < 9; r++) { const v = (IDX.vis.get(p.hid) || [])[r]; [220, 220, 270, 550].forEach((w, i) => { const a = [70, 290, 510, 780][i]; box(a, 185 + r * 80, w, 80); if (v) ink([v.date, v.by, v.bible, String(v.text || '').slice(0, 22)][i], a + 12, 226 + r * 80, 28); }); } }
  return c.toDataURL('image/jpeg', 0.85);
}
