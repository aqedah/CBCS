'use strict';
/* ---------- 사진: 고르기 → 끌어서 옮기고 크기를 맞춰 자르기(3:4) → 저장 · 바꾸기 · 지우기 ----------
   사진은 사람 기록에 넣지 않고 따로 저장한다(카드를 열 때만 읽는다). 사람에게는 사진의 판 번호(p.photo)만 적어 둔다.
   이미 저장된 사람의 사진은 "저장"을 누르는 대로 바로 저장된다. 아직 저장하지 않은 새 카드의 사진은 카드를 저장할 때 함께 올라간다. */
const PHOTO = {
  cache: new Map(),   // 사람 id → { v: 판 번호, data: 사진 }
  clear() { this.cache.clear(); },
  put(id, v, data) { this.cache.set(id, { v, data }); },
  peek(p) {            // 이미 손에 있는 사진(없으면 null)
    if (!p || !p.photo) return null;
    const pend = S.draft && S.draft.photos && S.draft.photos[p.id]; if (pend) return pend;
    const c = this.cache.get(p.id); return c && c.v === p.photo ? c.data : null;
  },
};
async function photoData(p) {
  if (!p || !p.photo) return null; const hit = PHOTO.peek(p); if (hit) return hit;
  const v = p.photo, data = await Store.photoGet(p.id); if (data) PHOTO.put(p.id, v, data); return data;
}
const photoPerson = () => { const vm = S.view === 'card' && (S.hid || S.editing) ? curVM() : null; return vm ? vm.fam.find(x => x.id === S.mid && !x.shadow) || null : null; };
function fillPhoto() {   // 카드를 그린 뒤 사진 칸을 채운다
  const p = photoPerson(), img = $('#k-photo img'); if (!p || !p.photo || !img || img.getAttribute('src')) return;
  const id = p.id, v = p.photo;
  photoData(p).then(d => { const q = photoPerson(), im = $('#k-photo img'); if (!im || !q || q.id !== id || q.photo !== v) return; if (d) im.src = d; else $('#k-photo').innerHTML = '<i>사진</i>'; }).catch(() => { /* 못 읽으면 빈 칸으로 둔다 */ });
}
function pickPhoto() { const f = $('#photo-file'); f.value = ''; f.click(); }

/* 사진 자르기: 틀(3:4) 안에서 끌어 옮기고, 휠 · 막대 · 두 손가락으로 크기를 맞춘다. 사진은 늘 틀을 가득 채운다 */
function openPhotoEditor(file) {
  const p = photoPerson(); if (!p || !file) return;
  const url = URL.createObjectURL(file), img = new Image();
  img.onerror = () => { URL.revokeObjectURL(url); ask('사진을 열 수 없습니다', '<p>이 파일은 사진으로 읽을 수 없습니다. JPG나 PNG 사진을 골라 주세요.</p>', [{ label: '확인', cls: 'primary', val: null }]); };
  img.onload = () => {
    const W = 450, H = 600, ZMAX = 8 /* 단체 사진에서 한 분만 잘라 쓸 만큼(2026-12-22 교역자 — 전에는 4) */, iw = img.naturalWidth, ih = img.naturalHeight;
    openModal(`<h2>사진 자르기</h2><p class="lead">끌어서 옮기고, 마우스 휠이나 아래 막대로 크기를 맞추세요.</p>
      <div class="ped-stage"><canvas id="ped-cv" width="${W}" height="${H}" aria-label="사진 자르기"></canvas></div>
      <div class="ped-zoom"><span aria-hidden="true">−</span><input type="range" id="ped-zoom" min="1" max="${ZMAX}" step="0.01" value="1" aria-label="확대 · 축소"><span aria-hidden="true">+</span><button type="button" class="btn sm" id="ped-rot" title="옆으로 누운 사진을 돌립니다">돌리기</button></div>
      <div class="modal-btns"><button class="btn primary" id="ped-save">저장</button><button class="btn ghost" id="ped-x">취소</button></div>`);
    $('#modal .modal').classList.add('hold', 'ped');   // 바깥을 눌러도 닫히지 않게
    const cv = $('#ped-cv'), ctx = cv.getContext('2d'), zr = $('#ped-zoom'); let z = 1, ox = 0, oy = 0, rot = 0;
    const dims = () => (rot % 2 ? [ih, iw] : [iw, ih]);
    const base = () => { const [w, h] = dims(); return Math.max(W / w, H / h); };
    const clamp = () => { const [w0, h0] = dims(), k = base() * z, mx = Math.max(0, (w0 * k - W) / 2), my = Math.max(0, (h0 * k - H) / 2); ox = Math.min(mx, Math.max(-mx, ox)); oy = Math.min(my, Math.max(-my, oy)); };
    const paint = (c, k) => { const s = base() * z * k; c.save(); c.imageSmoothingQuality = 'high'; c.fillStyle = '#fff'; c.fillRect(0, 0, W * k, H * k); c.translate((W / 2 + ox) * k, (H / 2 + oy) * k); c.rotate(rot * Math.PI / 2); c.drawImage(img, -iw * s / 2, -ih * s / 2, iw * s, ih * s); c.restore(); };
    const draw = () => { clamp(); paint(ctx, 1); };
    /* 보고 있던 자리(px · py = 틀 가운데에서 떨어진 거리)를 붙잡고 크기를 바꾼다 — 키우는 동안 얼굴이 틀 밖으로 밀려나지 않게 */
    const setZ = (nz, px = 0, py = 0) => { const n = Math.min(ZMAX, Math.max(1, nz)), f = n / z; ox = px + (ox - px) * f; oy = py + (oy - py) * f; z = n; zr.value = z; draw(); };
    zr.oninput = () => setZ(+zr.value);
    $('#ped-rot').onclick = () => { rot = (rot + 1) % 4; ox = 0; oy = 0; draw(); };
    const ratio = () => W / cv.getBoundingClientRect().width, pts = new Map(); let last = null, pinch = null;
    cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, z }; } else last = { x: e.clientX, y: e.clientY }; };
    cv.onpointermove = e => {
      if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2 && pinch) { const [a, b] = [...pts.values()]; const q = cv.getBoundingClientRect(), r = ratio(); setZ(pinch.z * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d, ((a.x + b.x) / 2 - q.left) * r - W / 2, ((a.y + b.y) / 2 - q.top) * r - H / 2); return; }
      if (last) { const r = ratio(); ox += (e.clientX - last.x) * r; oy += (e.clientY - last.y) * r; last = { x: e.clientX, y: e.clientY }; draw(); }
    };
    const up = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (pts.size === 1) { const q = [...pts.values()][0]; last = { x: q.x, y: q.y }; } else last = null; };
    cv.onpointerup = up; cv.onpointercancel = up;
    cv.onwheel = e => { e.preventDefault(); const b = cv.getBoundingClientRect(), r = ratio(); setZ(z * (e.deltaY < 0 ? 1.08 : 1 / 1.08), (e.clientX - b.left) * r - W / 2, (e.clientY - b.top) * r - H / 2); };
    const close = () => { URL.revokeObjectURL(url); closeModal(null); };
    $('#ped-x').onclick = close;
    $('#ped-save').onclick = () => {
      const o = document.createElement('canvas'); o.width = 360; o.height = 480; paint(o.getContext('2d'), 360 / W);
      let data = o.toDataURL('image/jpeg', 0.85); if (data.length > 160000) data = o.toDataURL('image/jpeg', 0.7);   // 한 장이 너무 크지 않게
      close(); photoSave(p.id, data);
    };
    draw();
  };
  img.src = url;
}

async function photoSave(pid, data) {
  const v = Date.now().toString(36), cur = IDX.person.get(pid), dp = S.draft ? S.draft.fam.find(x => x.id === pid) : null;
  if (!cur) {   // 아직 저장하지 않은 새 카드
    if (!dp) return; (S.draft.photos = S.draft.photos || {})[pid] = data; dp.photo = v; S.dirty = true; keepScroll(renderCard);
    return toast('사진을 넣었습니다. 카드를 저장하면 함께 저장됩니다.');
  }
  const prev = cur.photo; cur.photo = v; if (dp) dp.photo = v; PHOTO.put(pid, v, data); Store.photoQueue(pid, data);
  if (S.view === 'card') keepScroll(renderCard);
  if (await commit()) return toast(prev ? '사진을 바꿨습니다.' : '사진을 저장했습니다.');
  photoUndo(pid, v, prev);
}
async function photoRemove(pid) {
  const cur = IDX.person.get(pid), dp = S.draft ? S.draft.fam.find(x => x.id === pid) : null;
  if (!cur) { if (dp) { if (S.draft.photos) delete S.draft.photos[pid]; dp.photo = ''; keepScroll(renderCard); } return; }
  const prev = cur.photo; cur.photo = ''; if (dp) dp.photo = ''; Store.photoQueue(pid, null);
  if (S.view === 'card') keepScroll(renderCard);
  if (await commit()) { PHOTO.cache.delete(pid); return toast('사진을 지웠습니다.'); }
  photoUndo(pid, '', prev);
}
/* 서버가 받아 주지 않았을 때: 화면을 저장 전으로 돌린다 */
function photoUndo(pid, v, prev) {
  const c = IDX.person.get(pid), dp = S.draft ? S.draft.fam.find(x => x.id === pid) : null;
  if (c && c.photo === v) c.photo = prev; if (dp && dp.photo === v) dp.photo = prev;
  if (v) PHOTO.cache.delete(pid); if (S.view === 'card') keepScroll(renderCard);
}

ACT.photo = async () => {
  const p = photoPerson(); if (!p) return;
  if (!p.photo) return pickPhoto();
  const id = p.id, d = await photoData(p).catch(() => null);
  const a = await ask(`${p.name || '새 카드'} 사진`, `<div class="ph-view">${d ? `<img src="${d}" alt="">` : '<p>사진을 읽지 못했습니다.</p>'}</div>`, [{ label: '새 사진 고르기', cls: 'primary', val: 'new' }, { label: '사진 지우기', cls: 'danger', val: 'del' }, { label: '닫기', cls: 'ghost', val: null }]);
  if (a === 'new') pickPhoto(); else if (a === 'del') photoRemove(id);
};
$('#photo-file').addEventListener('change', e => { const f = e.target.files[0]; if (f) openPhotoEditor(f); });
