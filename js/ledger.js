'use strict';
/* ---------- 명부: 교회에 있는 종이 명부 세 권을 그대로 옮겨 적는다(2026-12-22 교역자) ----------
   세례교인 1~1471 · 유아세례교인 1~314 · 학습 1~1207. 번호는 확정된 것이라 미리 넣어 두고 고치지 않는다.
   칸을 누르면 그 자리에서 적고 칸을 벗어나면 바로 저장한다. 종이에 적힌 대로 두는 것이 먼저라, 알아볼 수 없는 날짜도 막지 않는다.
   나이는 세례(학습)받은 날 기준으로 셈한다. 두 날짜 가운데 하나라도 다 적혀 있지 않으면 손으로 적은 나이를 쓴다.
   교적 카드와는 따로인 기록이다. 전체를 보는 분만 — 서버에서는 심방카드와 같은 자리(member/main/visits/reg~…)에 두어 같은 규칙이 지킨다 */
const LG = {
  b: { name: '세례교인 명부', tab: '세례교인', n: 1471, on: 'bdate', cols: [['name', '이름', 96], ['sex', '성별', 52], ['age', '나이(세례 때)', 92], ['birth', '생년월일', 116], ['office', '직분', 92], ['ldate', '학습받은 날', 124, '학습일 또는 유아세례일'], ['bdate', '세례받은 날', 116], ['by', '주례자', 96], ['note', '비고', 170, '입교 · 세례']] },
  i: { name: '유아세례교인 명부', tab: '유아세례교인', n: 314, on: 'bdate', cols: [['name', '이름', 96], ['sex', '성별', 52], ['age', '나이(세례 때)', 92], ['birth', '생년월일', 116], ['fa', '아버지 이름', 96], ['mo', '어머니 이름', 96], ['fch', '아버지 교적', 104], ['mch', '어머니 교적', 104], ['bdate', '유아세례일', 116], ['by', '주례자', 96], ['note', '비고', 130]] },
  l: { name: '학습 명부', tab: '학습', n: 1207, on: 'ldate', cols: [['name', '이름', 96], ['sex', '성별', 52], ['age', '나이(학습 때)', 92], ['birth', '생일', 116], ['office', '직분', 92], ['ldate', '학습받은 날', 116], ['by', '주례자', 96], ['note', '비고', 220]] },
};
const LGS = { k: 'b', q: '', more: { b: 0, i: 0, l: 0 }, undo: [] }, LGP = { list: [], i: 0, z: 1 };   // LGP: 보며 적는 사진 — 이 창에만 있고 저장하거나 보내지 않는다
const lgRows = k => (DB.reg && DB.reg[k]) || {}, lgRow = (k, no) => lgRows(k)[no] || {}, lgDate = k => /^(birth|bdate|ldate)$/.test(k), lgHas = r => LG_KEYS.some(k => r[k]);
const lgN = k => Math.max(LG[k].n, ...Object.keys(lgRows(k)).filter(no => lgHas(lgRows(k)[no])).map(Number)) + LGS.more[k];
/* 세례(학습)받은 날의 만 나이. 한 살이 안 되었으면 개월 수 */
function lgAge(k, r) {
  const f = v => /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || ''), a = f(r.birth), b = f(r[LG[k].on]); if (!a || !b || !dateOK(r.birth) || !dateOK(r[LG[k].on], true)) return '';
  const m = (+b[1] - +a[1]) * 12 + (+b[2] - +a[2]) - (+b[3] < +a[3] ? 1 : 0); return m < 0 || m > 1560 ? '' : m < 12 ? `${m}개월` : String(Math.floor(m / 12));
}
const lgVal = (k, r, c) => (c === 'age' ? lgAge(k, r) || r.age || '' : r[c] || '');
function lgShown() {
  const k = LGS.k, q = LGS.q.replace(/\s/g, ''), out = []; for (let no = 1, n = lgN(k); no <= n; no++) { if (q) { const r = lgRow(k, no); if (/^\d{1,4}$/.test(q) ? no !== +q : !['name', 'fa', 'mo', 'by', 'office', 'note', 'birth', 'bdate', 'ldate'].some(c => String(r[c] || '').replace(/\s/g, '').includes(q))) continue; } out.push(no); }
  return out;
}
const lgCells = no => { const k = LGS.k, r = lgRow(k, no); return `<td class="no">${no}</td>` + LG[k].cols.map(([c]) => { const v = String(lgVal(k, r, c)), auto = c === 'age' && !!lgAge(k, r); return `<td data-c="${c}" class="e${auto ? ' auto' : ''}"${v.length > 8 ? ` title="${esc(v)}"` : ''}>${esc(v)}</td>`; }).join(''); };
function renderReg() {
  const L = LG[LGS.k];
  $('#main').innerHTML = `<div class="page fixed lg">
    <header class="page-head"><h1>명부</h1><span class="sp"></span><button class="btn r-undo" data-act="lg-undo" id="lg-undo">되돌리기</button><button class="btn" data-act="lg-photo">사진 보며 적기</button><button class="btn" data-act="lg-print">명부 인쇄</button><button class="btn" data-act="lg-xlsx">엑셀로 받기</button><button class="btn primary" data-act="lg-next">이어 적기</button></header>
    <div class="filters"><div class="seg" id="lg-seg" role="group" aria-label="명부 고르기">${Object.entries(LG).map(([k, x]) => `<button type="button" class="${k === LGS.k ? 'on' : ''}" data-act="lg-tab" data-k="${k}">${x.tab}</button>`).join('')}</div>
      <input type="search" id="lg-q" placeholder="이름 · 번호 · 주례자" value="${esc(LGS.q)}" aria-label="명부에서 찾기"><span class="hint lg-hint">칸을 누르면 적습니다 · Tab 옆 칸 · Enter 아래 줄 · 엑셀에서 복사해 붙여 넣을 수 있습니다</span></div>
    <div class="lg-ph" id="lg-ph" hidden></div>
    <div class="sheet-wrap"><div class="sheet"><table class="roster ed" id="lg-t"><colgroup>${(s => [58, ...L.cols.map(c => c[2])].map(w => `<col style="width:${(w / s * 100).toFixed(3)}%">`).join(''))(58 + L.cols.reduce((a, c) => a + c[2], 0))}</colgroup><thead><tr><th>번호</th>${L.cols.map(([, t, , tip]) => `<th${tip ? ` title="${tip}"` : ''}>${t}</th>`).join('')}</tr></thead><tbody></tbody></table></div></div>
    <div class="r-foot"><span id="lg-foot"></span><span class="sp"></span><button class="btn sm" data-act="lg-add">번호 더하기</button></div></div>`;
  $('#lg-t').style.minWidth = 58 + L.cols.reduce((a, c) => a + c[2], 0) + 'px';
  $('#lg-q').oninput = e => { LGS.q = e.target.value.trim(); drawLg(); };
  bindLg($('#lg-t')); drawLg(); drawLgPhoto();
}
function drawLg() { $('#lg-t tbody').innerHTML = lgShown().map(no => `<tr data-no="${no}">${lgCells(no)}</tr>`).join(''); lgFoot(); }
function lgFoot() {
  const k = LGS.k, n = lgN(k), done = Object.values(lgRows(k)).filter(lgHas).length, f = $('#lg-foot'); if (!f) return;
  f.innerHTML = `<b>${LG[k].name}</b> 1 ~ ${n}번 · 적은 번호 <b>${done}</b>개${LGS.q ? ` · 찾은 번호 ${$$('#lg-t tbody tr').length}개` : ''}`;
  const b = $('#lg-undo'), u = LGS.undo[LGS.undo.length - 1]; b.classList.toggle('on', !!u); b.disabled = !u; b.title = u ? `방금 적은 것: ${LG[u.k].tab} ${u.label}` : '';
}
/* 다른 분이 적은 것이 들어오면 달라진 줄만 다시 그린다(적고 있는 줄은 그대로) */
function patchLg() { const t = $('#lg-t'); if (!t) return; if (!LGS.q && t.tBodies[0].rows.length !== lgN(LGS.k) && !t.querySelector('td.on')) return drawLg(); [...t.tBodies[0].rows].forEach(tr => { if (tr.querySelector('td.on')) return; const h = lgCells(+tr.dataset.no); if (tr._h !== h) { morphRow(tr, h); tr._h = h; } }); lgFoot(); }
/* 저장: 바뀐 번호의 바뀐 칸만 보낸다 — 두 분이 같은 명부를 함께 적어도 서로의 줄을 덮지 않는다 */
async function lgPut(k, ch, label, noUndo) {
  const back = []; DB.reg = DB.reg || regSet(null);
  ch.forEach(([no, o]) => { const r = DB.reg[k][no] || (DB.reg[k][no] = {}), b = {}; Object.keys(o).forEach(c => { b[c] = r[c] || ''; r[c] = o[c]; }); back.push([no, b, Object.assign({}, o)]); });
  if (!noUndo) { LGS.undo.push({ k, label, back }); if (LGS.undo.length > 30) LGS.undo.shift(); }
  patchLg(); try { await Store.regPut(k, ch); return true; } catch (e) { back.forEach(([no, b]) => Object.assign(DB.reg[k][no], b)); if (!noUndo) LGS.undo.pop(); patchLg(); toast(Store.why(e), 'bad'); return false; }
}
const lgClean = (c, v) => { const t = String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); return c === 'sex' ? normSex(t) : c === 'name' ? cleanName(t) : lgDate(c) ? normDate(t, c !== 'birth') : t; };
function lgOpen(no, c) {
  const td = $(`#lg-t tr[data-no="${no}"] td[data-c="${c}"]`); if (!td || td.classList.contains('on')) return;
  const k = LGS.k, r = lgRow(k, no); if (c === 'age' && lgAge(k, r)) return toast(`나이는 생년월일과 ${LG[k].on === 'ldate' ? '학습' : '세례'}받은 날로 셈합니다.`);
  const lists = { sex: ['남', '여'], note: k === 'b' ? ['입교', '세례'] : [], office: DB.lists.offices, by: [...new Set(Object.values(lgRows(k)).map(x => x.by).filter(Boolean))].sort(ko) }, L = lists[c] || [];
  td.classList.add('on'); td._busy = false; td.innerHTML = `<input class="ce" value="${esc(r[c] || '')}" aria-label="${no}번 ${LG[k].cols.find(x => x[0] === c)[1]}" autocomplete="off"${lgDate(c) ? ' placeholder="19650312"' : ''}${L.length ? ' list="lg-dl"' : ''}>${L.length ? `<datalist id="lg-dl">${L.map(v => `<option value="${esc(v)}">`).join('')}</datalist>` : ''}`;
  const el = td.querySelector('.ce'); td._v0 = r[c] || ''; el.focus(); el.select(); td.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
function lgClose(td, save) {
  const el = td.querySelector('.ce'), tr = td.parentElement, no = +tr.dataset.no, c = td.dataset.c; if (!el || td._busy) return; td._busy = true; const v = lgClean(c, el.value), k = LGS.k, now = lgRow(k, no)[c] || '';
  td.classList.remove('on'); tr._h = '';
  if (!save || el.value.trim() === td._v0 || v === td._v0) return patchLg();
  if (now !== td._v0 && now !== v) { patchLg(); return toast(`${no}번의 이 칸을 다른 분이 방금 적었습니다(${now || '비움'}). 보고 다시 적어 주세요.`, 'bad'); }
  if (lgDate(c) && v && !(dateOK(v, c !== 'birth'))) toast(`${no}번 "${v}" — 날짜로 읽을 수 없어 적은 그대로 두었습니다.`, '', 5000);
  lgPut(k, [[no, { [c]: v }]], `${no}번`);
}
function bindLg(t) {
  t.addEventListener('click', e => { const td = e.target.closest('tbody td[data-c]'); if (td && !e.target.closest('.ce')) lgOpen(+td.parentElement.dataset.no, td.dataset.c); });
  t.addEventListener('focusout', e => { const td = e.target.closest('td.on'); if (td && e.target.classList.contains('ce')) lgClose(td, true); });
  t.addEventListener('keydown', e => {
    const td = e.target.closest('td.on'); if (!td || e.isComposing || e.keyCode === 229) return; const tr = td.parentElement, c = td.dataset.c;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); lgClose(td, false); }
    else if (e.key === 'Enter') { e.preventDefault(); const n = e.shiftKey ? tr.previousElementSibling : tr.nextElementSibling; lgClose(td, true); if (n) lgOpen(+n.dataset.no, c); }
    else if (e.key === 'Tab') {   // 마지막 칸 다음은 아래 번호의 이름. 저절로 셈한 나이는 건너뛴다
      e.preventDefault(); lgClose(td, true); const cs = LG[LGS.k].cols.map(x => x[0]), d = e.shiftKey ? -1 : 1; let i = cs.indexOf(c) + d, row = tr;
      for (;;) { if (i < 0 || i >= cs.length) { row = d > 0 ? row.nextElementSibling : row.previousElementSibling; if (!row) return; i = d > 0 ? 0 : cs.length - 1; } if (cs[i] === 'age') { i += d; continue; } break; }
      lgOpen(+row.dataset.no, cs[i]); }
  });
  /* 엑셀 · 표에서 복사한 여러 칸을 붙여 넣는다: 누른 칸부터 오른쪽 · 아래로. 이름 칸에서 첫 칸이 번호인 표를 붙이면 그 번호의 줄에 */
  t.addEventListener('paste', async e => {
    const td = e.target.closest('td.on'), x = (e.clipboardData && e.clipboardData.getData('text/plain')) || ''; if (!td || !/[\t\n]/.test(x.trim())) return; e.preventDefault();
    const k = LGS.k, no0 = +td.parentElement.dataset.no, cs = LG[k].cols.map(q => q[0]), i0 = cs.indexOf(td.dataset.c), rows = x.replace(/\r/g, '').split('\n').filter(l => l.trim()).map(l => l.split('\t')); lgClose(td, false);
    const num = i0 === 0 && rows.filter(r => /^\s*\d{1,4}\s*$/.test(r[0])).length >= Math.max(1, rows.length - 1), src = num ? rows.filter(r => /^\s*\d{1,4}\s*$/.test(r[0])) : rows, ch = []; let over = 0;
    src.forEach((r, j) => { const no = num ? +r[0] : no0 + j, o = {}; if (no < 1 || no > 9999) return; (num ? r.slice(1) : r).forEach((v, q) => { const c = cs[i0 + q]; if (!c) return; const nv = lgClean(c, v), ov = lgRow(k, no)[c] || ''; if (!nv || nv === ov) return; if (ov) over++; o[c] = nv; }); if (Object.keys(o).length) ch.push([no, o]); });   // 붙인 표의 빈 칸은 있던 것을 지우지 않는다
    if (!ch.length) return toast('붙여 넣을 것이 없습니다.');
    if (over && !(await confirmBox('이미 적힌 칸이 있습니다', `<p>${ch[0][0]}번부터 ${ch.length}개 번호에 붙여 넣습니다. 이미 적힌 칸 <b>${over}개</b>가 새 값으로 바뀝니다.</p>`, '바꾸며 붙여 넣기'))) return;
    if (await lgPut(k, ch, `붙여 넣기 ${ch.length}개 번호`)) toast(`${ch.length}개 번호에 붙여 넣었습니다(${ch[0][0]}번 ~ ${ch[ch.length - 1][0]}번). 잘못 붙였으면 "되돌리기"를 누르세요.`, '', 6000);
  });
}
/* 사진 보며 적기: 종이를 찍은 사진을 표 위에 띄워 두고 옮겨 적는다. 사진은 이 창에만 있다(서버에 올리지 않고, 창을 닫으면 사라진다) */
function lgPhotoClear() { LGP.list.forEach(u => URL.revokeObjectURL(u)); LGP.list = []; LGP.i = 0; LGP.z = 1; }
function lgPickPhoto() { const f = document.createElement('input'); f.type = 'file'; f.accept = 'image/*'; f.multiple = true; f.id = 'lg-file'; f.hidden = true; document.body.appendChild(f); f.onchange = () => { const L = [...f.files]; f.remove(); if (!L.length) return; LGP.i = LGP.list.length; LGP.list.push(...L.map(x => URL.createObjectURL(x))); LGP.z = 1; drawLgPhoto(); }; f.click(); }
function drawLgPhoto() {
  const el = $('#lg-ph'); if (!el) return; el.hidden = !LGP.list.length; if (el.hidden) { el.innerHTML = ''; return; }
  el.innerHTML = `<div class="lg-bar"><button class="btn sm" data-act="lg-ph" data-op="prev"${LGP.i ? '' : ' disabled'}>◀</button><span>사진 ${LGP.i + 1} / ${LGP.list.length}</span><button class="btn sm" data-act="lg-ph" data-op="next"${LGP.i < LGP.list.length - 1 ? '' : ' disabled'}>▶</button><button class="btn sm" data-act="lg-ph" data-op="out">작게</button><button class="btn sm" data-act="lg-ph" data-op="in">크게</button><button class="btn sm" data-act="lg-ph" data-op="rot">돌리기</button><button class="btn sm" data-act="lg-ph" data-op="add">사진 더하기</button><span class="hint">끌어서 옮깁니다 · 사진은 저장하지 않습니다</span><span class="sp"></span><button class="btn sm ghost" data-act="lg-ph" data-op="close">닫기</button></div><div class="lg-view"><img src="${LGP.list[LGP.i]}" alt="명부 사진" draggable="false" style="width:${LGP.z * 100}%"></div>`;
  const v = el.querySelector('.lg-view'); let p = null; v.onpointerdown = e => { p = [e.clientX, e.clientY, v.scrollLeft, v.scrollTop]; v.setPointerCapture(e.pointerId); }; v.onpointermove = e => { if (p) { v.scrollLeft = p[2] - (e.clientX - p[0]); v.scrollTop = p[3] - (e.clientY - p[1]); } }; v.onpointerup = v.onpointercancel = () => { p = null; };
}
const lgFilled = () => lgShown().filter(no => lgHas(lgRow(LGS.k, no)));
function lgPrintHTML() {
  const L = LG[LGS.k], ns = lgFilled(); return `<section class="pg"><div class="pt n">${L.name}</div><div class="pmeta"><span>${esc(DB.church)}</span><span>${ns.length}명 · 출력 ${today()}</span></div><table class="plist"><thead><tr><th>번호</th>${L.cols.map(c => `<th>${c[1]}</th>`).join('')}</tr></thead><tbody>${ns.map(no => `<tr><td>${no}</td>${L.cols.map(([c]) => `<td${c === 'note' ? ' class="l"' : ''}>${esc(lgVal(LGS.k, lgRow(LGS.k, no), c))}</td>`).join('')}</tr>`).join('')}</tbody></table></section>`;
}
Object.assign(ACT, {
  'lg-tab': el => { if (el.dataset.k === LGS.k) return; LGS.k = el.dataset.k; LGS.q = ''; renderReg(); },
  'lg-add': () => { LGS.more[LGS.k]++; LGS.q = ''; $('#lg-q').value = ''; drawLg(); const n = lgN(LGS.k); lgOpen(n, 'name'); },
  'lg-next': () => { if (LGS.q) { LGS.q = ''; $('#lg-q').value = ''; drawLg(); } const k = LGS.k, last = Math.max(0, ...Object.keys(lgRows(k)).filter(no => lgHas(lgRow(k, no))).map(Number)), n = lgN(k); if (last >= n) return toast('마지막 번호까지 적었습니다. 더 있으면 아래의 "번호 더하기"를 누르세요.'); lgOpen(last + 1, 'name'); },
  'lg-undo': async () => { const u = LGS.undo.pop(); if (!u) return; const ch = []; let skip = 0; u.back.forEach(([no, b, a]) => { const r = lgRow(u.k, no); if (Object.keys(a).some(c => (r[c] || '') !== a[c])) { skip++; return; } ch.push([no, b]); }); if (ch.length && !(await lgPut(u.k, ch, '', true))) return; lgFoot(); toast(`되돌렸습니다: ${LG[u.k].tab} ${u.label}${skip ? ` — 그 뒤에 다시 고친 ${skip}개 번호는 그대로 두었습니다` : ''}.`); },
  'lg-photo': () => lgPickPhoto(),
  'lg-ph': async el => { const op = el.dataset.op;
    if (op === 'close') { lgPhotoClear(); return drawLgPhoto(); } if (op === 'add') return lgPickPhoto(); if (op === 'prev' || op === 'next') { LGP.i += op === 'next' ? 1 : -1; return drawLgPhoto(); }
    if (op === 'in' || op === 'out') { const v = $('.lg-view'), z0 = LGP.z, cx = v.scrollLeft + v.clientWidth / 2, cy = v.scrollTop + v.clientHeight / 2; LGP.z = Math.min(6, Math.max(.4, z0 * (op === 'in' ? 1.25 : .8))); $('.lg-view img').style.width = LGP.z * 100 + '%'; v.scrollLeft = cx * LGP.z / z0 - v.clientWidth / 2; v.scrollTop = cy * LGP.z / z0 - v.clientHeight / 2; return; }
    const im = $('.lg-view img'), c = document.createElement('canvas'); c.width = im.naturalHeight; c.height = im.naturalWidth; const x = c.getContext('2d'); x.translate(c.width, 0); x.rotate(Math.PI / 2); x.drawImage(im, 0, 0); const b = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .92)); if (!b) return; URL.revokeObjectURL(LGP.list[LGP.i]); LGP.list[LGP.i] = URL.createObjectURL(b); drawLgPhoto(); },
  'lg-print': () => { if (!lgFilled().length) return toast('적은 것이 없습니다.', 'bad'); printDoc(lgPrintHTML(), true); },
  'lg-xlsx': () => { const L = LG[LGS.k], ns = lgFilled(); if (!ns.length) return toast('적은 것이 없습니다.', 'bad'); saveSheet(`${L.name} ${today()}`, [['번호', ...L.cols.map(c => c[1])], ...ns.map(no => [no, ...L.cols.map(([c]) => lgVal(LGS.k, lgRow(LGS.k, no), c))])]); },
});
