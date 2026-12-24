'use strict';
/* ---------- 명부: 교회에 있는 종이 명부 세 권을 그대로 옮겨 적는다(2026-12-22 교역자) ----------
   세례교인 1~1471 · 유아세례교인 1~314 · 학습 1~1207. 번호는 확정된 것이라 미리 넣어 두고 고치지 않는다.
   칸을 누르면 그 자리에서 적고 칸을 벗어나면 바로 저장한다. 종이에 적힌 대로 두는 것이 먼저라, 알아볼 수 없는 날짜도 막지 않는다.
   나이는 세례(학습)받은 날 기준으로 셈한다. 두 날짜 가운데 하나라도 다 적혀 있지 않으면 손으로 적은 나이를 쓴다.
   백 개씩 나누어 보여 준다. 이름과 생년월일이 같은 교적 카드와는 이어서 서로 맞춘다(아래 "교적과 맞추기"). 전체를 보는 분만 — 서버에서는 심방카드와 같은 자리(member/main/visits/reg~…)에 두어 같은 규칙이 지킨다 */
const LG = {
  b: { name: '세례교인 명부', tab: '세례교인', n: 1471, on: 'bdate', cols: [['name', '이름', 96], ['sex', '성별', 52], ['age', '나이(세례 때)', 92], ['birth', '생년월일', 116], ['ldate', '학습일', 112], ['bdate', '세례일', 112, '입교하신 분은 유아세례일'], ['cdate', '입교일', 112], ['by', '주례자', 96], ['note', '비고', 130, '입교 · 세례']] },
  i: { name: '유아세례교인 명부', tab: '유아세례교인', n: 314, on: 'bdate', cols: [['name', '이름', 96], ['sex', '성별', 52], ['age', '나이(세례 때)', 92], ['birth', '생년월일', 116], ['fa', '아버지 이름', 96], ['mo', '어머니 이름', 96], ['fch', '아버지 교적', 104], ['mch', '어머니 교적', 104], ['bdate', '유아세례일', 116], ['by', '주례자', 96], ['note', '비고', 130]] },
  l: { name: '학습 명부', tab: '학습', n: 1207, on: 'ldate', cols: [['name', '이름', 96], ['sex', '성별', 52], ['age', '나이(학습 때)', 92], ['birth', '생일', 116], ['ldate', '학습받은 날', 116], ['by', '주례자', 96], ['note', '비고', 220]] },
};
const LGS = { k: 'b', q: '', more: { b: 0, i: 0, l: 0 }, pg: { b: 0, i: 0, l: 0 }, undo: [], ix: null, snap: null, mute: false };
/* 세례교인 명부의 날짜 세 칸(2026-12-24 교역자: "학습일, 세례일, 입교일. 비고란에 입교로 되어있는 사람들은 세례받은 날을 입교일에 넣으세요"):
   전에는 입교도 "세례받은 날" 칸에 적었다. 비고가 입교이고 입교일이 비어 있으면 그 날짜를 입교일로 읽는다(저장된 것은 그 줄을 고칠 때 함께 옮긴다). n3 = 그 뒤에 세례일을 따로 적은 줄이라 옮기지 않는다 */
const lgOld = (k, r) => k === 'b' && !!r.bdate && !r.cdate && !r.n3 && /입교/.test(r.note || ''), lgFix = (k, r) => (lgOld(k, r) ? Object.assign({}, r, { cdate: r.bdate, bdate: '' }) : r);
const lgOn = (k, r) => (k === 'b' && (r.cdate || r.inf || /입교/.test(r.note || '')) ? 'cdate' : LG[k].on);   // 그 명부에 오른 날: 세례일 · 입교하신 분은 입교일
/* 날짜 칸에 적을 때 함께 바꿀 것 */
function lgWith(k, no, o) {
  const r = lgRaw(k, no); if (k !== 'b' || !('cdate' in o || 'bdate' in o)) return o; if (lgOld(k, r)) return Object.assign('cdate' in o ? { bdate: '' } : { cdate: r.bdate }, o);
  const c = 'cdate' in o ? o.cdate : r.cdate, b = 'bdate' in o ? o.bdate : r.bdate; return /입교/.test(('note' in o ? o.note : r.note) || '') && b && !c && !r.n3 ? Object.assign({ n3: '1' }, o) : o;
}
const lgRows = k => (DB.reg && DB.reg[k]) || {}, lgRaw = (k, no) => lgRows(k)[no] || {}, lgRow = (k, no) => lgFix(k, lgRaw(k, no)), lgDate = k => /^(birth|bdate|ldate|cdate)$/.test(k), lgHas = r => LG_KEYS.some(k => r[k] && !LG_LINK.includes(k));
const lgN = k => Math.max(LG[k].n, ...Object.keys(lgRows(k)).filter(no => lgHas(lgRows(k)[no])).map(Number)) + LGS.more[k];
/* 세례(학습)받은 날의 만 나이. 한 살이 안 되었으면 개월 수 */
function lgAge(k, r) {
  const f = v => /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || ''), a = f(r.birth), on = r[lgOn(k, r)], b = f(on); if (!a || !b || !dateOK(r.birth) || !dateOK(on, true)) return '';
  const m = (+b[1] - +a[1]) * 12 + (+b[2] - +a[2]) - (+b[3] < +a[3] ? 1 : 0); return m < 0 || m > 1560 ? '' : m < 12 ? `${m}개월` : String(Math.floor(m / 12));
}
/* 같은 날 여럿이 세례받은 것은 첫 줄에만 적는다(2026-12-22 교역자: "수세일자를 보고 다음 년도를 기입하면 그 안에는 모두 같은 수세일로 두세요. 엑셀로 따지면 병합하는 거죠"):
   날짜가 적힌 두 줄 사이의 빈 날짜는 위의 날짜로 본다. 적어 넣는 것이 아니라 보는 것이라, 위의 날짜를 고치면 함께 바뀐다.
   아래에 다음 날짜가 없으면 채우지 않는다(어디까지인지 모른다). 빈 번호가 다섯 줄 넘게 이어지거나, 날짜가 아닌 글("모름")이 있거나, 아래 날짜가 더 이르면 거기서 끊는다 */
function lgSpan(k, inf) {
  const rows = lgRows(k), d = new Map(), N = Math.max(0, ...Object.keys(rows).map(Number)); let up = '', wait = [], gap = 0;
  for (let no = 1; no <= N; no++) { const r = lgFix(k, rows[no] || {}), v = r[inf && inf.has(no) ? 'cdate' : lgOn(k, r)]; if (v) { const ok = dateOK(v, true); if (ok && up && v >= up) wait.forEach(x => d.set(x, up)); up = ok ? v : ''; wait = []; gap = 0; } else if (r.name) { if (up) wait.push(no); gap = 0; } else if (++gap >= 5) { up = ''; wait = []; } }
  return d;
}
/* 학습 명부에도 있는 분(이름과 생년월일이 같거나 같은 교적 카드에 이은 분): 세례교인 명부의 빈 "학습받은 날"은 학습 명부의 날짜로 보인다
   (2026-12-22 교역자: "학습자 명부에 있고, 세례자 명부에도 있으면 세례자 명부에 학습받은 날을 자동으로 채우세요"). 적어 둔 것이 있으면 적은 것이 먼저. 이름만 같으면 채우지 않는다 */
function lgLearn(k = 'l', to = 'ldate') {   // 유아세례교인 명부(k = 'i')의 날짜는 "세례일"로(2026-12-24 교역자: "유아세례교인/학습에 날짜가 있으면 세례교인에 자동으로 불러오세요"). 비고가 세례인 분에게는 넣지 않는다 — 그 칸은 세례받은 날이다
  const by = new Map(), out = new Map(), L = lgRows(k), on = LG[k].on, sp = lgSpan(k), put = (key, v) => { if (!by.has(key) || v < by.get(key)) by.set(key, v); }; Object.keys(L).forEach(no => { const r = L[no], v = r[on] || sp.get(+no); if (!r.name || !v) return; if (fullD(r.birth)) put(lgKeyN(r) + '|' + r.birth, v); if (r.pid) put('p|' + r.pid, v); });
  if (by.size) Object.entries(lgRows('b')).forEach(([no, r0]) => { const r = lgFix('b', r0); if (r.name && !r[to] && (k === 'l' || /입교/.test(r.note || '') || r.cdate || !/세례/.test(r.note || ''))) { const v = (fullD(r.birth) && by.get(lgKeyN(r) + '|' + r.birth)) || (r.pid && by.get('p|' + r.pid)); if (v) out.set(+no, v); } }); return out;
}
/* 한 줄을 보는 대로(이어받은 날짜까지) */
const lgR = (k, no, ix = LGS.ix) => { const r = lgRow(k, no), at = ix && ix.k === k, v = at && ix.d.get(+no), l = at && ix.ld && ix.ld.get(+no), i = at && ix.bd && ix.bd.get(+no), q = i ? Object.assign({}, r, { bdate: i, inf: 1 }) : r; return v || l ? Object.assign({}, q, v ? { [lgOn(k, q)]: v } : null, l ? { ldate: l } : null) : q; };
const lgVal = (k, r, c) => (c === 'age' ? lgAge(k, r) || r.age || '' : r[c] || '');
/* 보이는 번호: 백 개씩. 찾을 때와 인쇄 · 엑셀(all)은 모든 번호에서 */
function lgShown(all) {
  const k = LGS.k, q = LGS.q.replace(/\s/g, ''), out = [], n1 = lgN(k), pg = LGS.pg[k] = Math.min(LGS.pg[k], Math.floor((n1 - 1) / 100)), part = !q && !all; for (let no = part ? pg * 100 + 1 : 1, n = part ? Math.min(n1, pg * 100 + 100) : n1; no <= n; no++) { if (q) { const r = lgR(k, no); if (/^\d{1,4}$/.test(q) ? no !== +q : !['name', 'fa', 'mo', 'by', 'note', 'birth', 'bdate', 'cdate', 'ldate'].some(c => String(r[c] || '').replace(/\s/g, '').includes(q))) continue; } out.push(no); }
  return out;
}
const lgCells = no => { const k = LGS.k, r = lgR(k, no), r0 = lgRow(k, no); return lgNo(k, no, r) + LG[k].cols.map(([c]) => { const v = String(lgVal(k, r, c)), auto = c === 'age' && !!lgAge(k, r); return `<td data-c="${c}" class="e${auto ? ' auto' : ''}${lgDate(c) && r[c] && !r0[c] ? (c === lgOn(k, r) ? ' mg' : ' auto2') : ''}"${v.length > 8 ? ` title="${esc(v)}"` : ''}>${esc(v)}</td>`; }).join(''); };
function renderReg() {
  const L = LG[LGS.k];
  $('#main').innerHTML = `<div class="page fixed lg">
    <header class="page-head"><h1>명부</h1><span class="sp"></span><button class="btn r-undo" data-act="lg-undo" id="lg-undo">되돌리기</button><button class="btn lg-syn" data-act="lg-sync" id="lg-sync">교적과 맞추기</button><button class="btn" data-act="lg-print">명부 인쇄</button><button class="btn" data-act="lg-xlsx">엑셀로 받기</button><button class="btn primary" data-act="lg-next">이어 적기</button></header>
    <div class="filters"><div class="seg" id="lg-seg" role="group" aria-label="명부 고르기">${Object.entries(LG).map(([k, x]) => `<button type="button" class="${k === LGS.k ? 'on' : ''}" data-act="lg-tab" data-k="${k}">${x.tab}</button>`).join('')}</div>
      <input type="search" id="lg-q" placeholder="이름 · 번호 · 주례자" value="${esc(LGS.q)}" aria-label="명부에서 찾기"><span class="hint lg-hint">칸을 누르면 적습니다 · Tab 옆 칸 · Enter 아래 줄 · 엑셀에서 복사해 붙여 넣을 수 있습니다</span></div>
    <div class="lg-pg" id="lg-pg" role="group" aria-label="번호 범위"></div>
    <div class="sheet-wrap"><div class="sheet"><table class="roster ed" id="lg-t"><colgroup>${(s => [80, ...L.cols.map(c => c[2])].map(w => `<col style="width:${(w / s * 100).toFixed(3)}%">`).join(''))(80 + L.cols.reduce((a, c) => a + c[2], 0))}</colgroup><thead><tr><th>번호</th>${L.cols.map(([, t, , tip]) => `<th${tip ? ` title="${tip}"` : ''}>${t}</th>`).join('')}</tr></thead><tbody></tbody></table></div></div>
    <div class="r-foot"><span id="lg-foot"></span><span class="sp"></span><button class="btn sm" data-act="lg-add">번호 더하기</button></div></div>`;
  $('#lg-t').style.minWidth = 80 + L.cols.reduce((a, c) => a + c[2], 0) + 'px';
  $('#lg-q').oninput = e => { LGS.q = e.target.value.trim(); drawLg(); };
  bindLg($('#lg-t')); drawLg();
}
function drawLg() { lgIdx(); const pg = $('#lg-pg'), n = lgN(LGS.k); $('#lg-t tbody').innerHTML = lgShown().map(no => `<tr data-no="${no}">${lgCells(no)}</tr>`).join('');
  pg.innerHTML = Array.from({ length: Math.ceil(n / 100) }, (_, i) => `<button type="button" class="${!LGS.q && i === LGS.pg[LGS.k] ? 'on' : ''}" data-act="lg-pg" data-i="${i}">${i * 100 + 1}~${Math.min(n, i * 100 + 100)}</button>`).join(''); lgFoot(); }
function lgFoot() {
  const k = LGS.k, n = lgN(k), done = Object.values(lgRows(k)).filter(lgHas).length, f = $('#lg-foot'); if (!f) return;
  f.innerHTML = `<b>${LG[k].name}</b> 1 ~ ${n}번 · 적은 번호 <b>${done}</b>개${LGS.q ? ` · 찾은 번호 ${$$('#lg-t tbody tr').length}개` : ''} <span class="hint lg-key"><i class="mk ok"></i>교적과 이어짐 <i class="mk w"></i>채울 칸 있음 <i class="mk q">?</i>같은 이름 있음 <i class="mk d">≠</i>교적과 다름 <i class="mk n">=</i>동명이인</span>`;
  { const w = lgWork(k), n1 = w.fill.length + w.dup.length + w.diff.length, x = $('#lg-sync'); x.textContent = `교적과 맞추기${n1 ? ` ${n1}` : ''}`; x.classList.toggle('on', n1 > 0); }
  const b = $('#lg-undo'), u = LGS.undo[LGS.undo.length - 1]; b.classList.toggle('on', !!u); b.disabled = !u; b.title = u ? `방금 적은 것: ${LG[u.k].tab} ${u.label}` : '';
}
/* 다른 분이 적은 것이 들어오면 달라진 줄만 다시 그린다(적고 있는 줄은 그대로) */
function patchLg() { const t = $('#lg-t'); if (!t) return; lgIdx(); if (!LGS.q && t.tBodies[0].rows.length !== lgShown().length && !t.querySelector('td.on')) return drawLg(); [...t.tBodies[0].rows].forEach(tr => { if (tr.querySelector('td.on')) return; const h = lgCells(+tr.dataset.no); if (tr._h !== h) { morphRow(tr, h); tr._h = h; } }); lgFoot(); }
/* 저장: 바뀐 번호의 바뀐 칸만 보낸다 — 두 분이 같은 명부를 함께 적어도 서로의 줄을 덮지 않는다 */
async function lgPut(k, ch, label, noUndo, cards) {
  const back = []; DB.reg = DB.reg || regSet(null);
  ch.forEach(([no, o]) => { const r = DB.reg[k][no] || (DB.reg[k][no] = {}), b = {}; Object.keys(o).forEach(c => { b[c] = r[c] || ''; r[c] = o[c]; }); back.push([no, b, Object.assign({}, o)]); });
  if (!noUndo) { LGS.undo.push({ k, label, back, cards: cards || [] }); if (LGS.undo.length > 30) LGS.undo.shift(); }
  patchLg(); try { await Store.regPut(k, ch); return true; } catch (e) { back.forEach(([no, b]) => Object.assign(DB.reg[k][no], b)); if (!noUndo) LGS.undo.pop(); patchLg(); toast(Store.why(e), 'bad'); return false; }
}
const lgClean = (c, v) => { const t = String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); return c === 'sex' ? normSex(t) : c === 'name' ? cleanName(t) : lgDate(c) ? normDate(t, c !== 'birth') : t; };
function lgOpen(no, c) {
  if (no < 1 || no > lgN(LGS.k)) return; if (!LGS.q && Math.floor((no - 1) / 100) !== LGS.pg[LGS.k]) { LGS.pg[LGS.k] = Math.floor((no - 1) / 100); drawLg(); }
  const td = $(`#lg-t tr[data-no="${no}"] td[data-c="${c}"]`); if (!td || td.classList.contains('on')) return;
  const k = LGS.k, r = lgRow(k, no), rr = lgR(k, no); if (c === 'age' && lgAge(k, rr)) return toast(`나이는 생년월일과 ${lgOn(k, rr) === 'cdate' ? '입교한' : LG[k].on === 'ldate' ? '학습받은' : '세례받은'} 날로 셈합니다.`);
  const lists = { sex: ['남', '여'], note: k === 'b' ? ['입교', '세례'] : [], by: [...new Set(Object.values(lgRows(k)).map(x => x.by).filter(Boolean))].sort(ko) }, L = lists[c] || [];
  td.classList.add('on'); td._busy = false; td.innerHTML = `<input class="ce" value="${esc(r[c] || '')}" aria-label="${no}번 ${LG[k].cols.find(x => x[0] === c)[1]}" autocomplete="off"${lgDate(c) ? ` placeholder="${rr[c] && !r[c] ? rr[c] : '19650312'}"` : ''}${L.length ? ' list="lg-dl"' : ''}>${L.length ? `<datalist id="lg-dl">${L.map(v => `<option value="${esc(v)}">`).join('')}</datalist>` : ''}`;
  const el = td.querySelector('.ce'); td._v0 = r[c] || ''; el.focus(); el.select(); td.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
function lgClose(td, save) {
  const el = td.querySelector('.ce'), tr = td.parentElement, no = +tr.dataset.no, c = td.dataset.c; if (!el || td._busy) return; td._busy = true; const v = lgClean(c, el.value), k = LGS.k, now = lgRow(k, no)[c] || '';
  td.classList.remove('on'); tr._h = '';
  if (!save || el.value.trim() === td._v0 || v === td._v0) return patchLg();
  if (now !== td._v0 && now !== v) { patchLg(); return toast(`${no}번의 이 칸을 다른 분이 방금 적었습니다(${now || '비움'}). 보고 다시 적어 주세요.`, 'bad'); }
  if (lgDate(c) && v && !(dateOK(v, c !== 'birth'))) toast(`${no}번 "${v}" — 날짜로 읽을 수 없어 적은 그대로 두었습니다.`, '', 5000);
  const m = LGS.old = LGS.old || new Map(), ix0 = lgIdx(k), keep = n => { const id = `${k}~${n}`; if (!m.has(id)) m.set(id, Object.assign({}, lgR(k, n, ix0))); }; keep(no);
  lgPut(k, [[no, lgWith(k, no, { [c]: v })]], `${no}번`); const d1 = lgIdx(k).d, got = [...d1.keys()].filter(n => n !== no && d1.get(n) !== ix0.d.get(n)); [...got, ...[...ix0.d.keys()].filter(n => n !== no && !d1.has(n))].forEach(keep);   // 날짜를 이어받는 줄이 달라졌으면 그 줄도 교적과 맞춘다
  if (c === lgOn(k, lgRow(k, no)) && got.length) toast(`${got[0]}번${got.length > 1 ? ` ~ ${got[got.length - 1]}번` : ''} ${got.length}명을 ${d1.get(got[0])}로 두었습니다.`, '', 5000);
  lgLater();
}
/* 아래 · 위 번호: 백 개의 끝에서는 다음 백 개로 넘어간다(찾는 중에는 보이는 줄 안에서만) */
const lgStep = (tr, d) => { if (!LGS.q) return +tr.dataset.no + d; const n = d > 0 ? tr.nextElementSibling : tr.previousElementSibling; return n ? +n.dataset.no : 0; };
function bindLg(t) {
  t.addEventListener('click', e => { const td = e.target.closest('tbody td[data-c]'); { const n = e.target.closest('tbody td.no.lk'); if (n) return lgNoMenu(+n.parentElement.dataset.no, n); } if (td && !e.target.closest('.ce')) lgOpen(+td.parentElement.dataset.no, td.dataset.c); });
  t.addEventListener('focusout', e => { const td = e.target.closest('td.on'); if (td && e.target.classList.contains('ce')) lgClose(td, true); });
  t.addEventListener('keydown', e => {
    const td = e.target.closest('td.on'); if (!td || e.isComposing || e.keyCode === 229) return; const tr = td.parentElement, c = td.dataset.c;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); lgClose(td, false); }
    else if (e.key === 'Enter') { e.preventDefault(); const n = lgStep(tr, e.shiftKey ? -1 : 1); lgClose(td, true); if (n) lgOpen(n, c); }
    else if (e.key === 'Tab') {   // 마지막 칸 다음은 아래 번호의 이름. 저절로 셈한 나이는 건너뛴다
      e.preventDefault(); lgClose(td, true); const cs = LG[LGS.k].cols.map(x => x[0]), d = e.shiftKey ? -1 : 1; let i = cs.indexOf(c) + d, row = +tr.dataset.no;
      for (;;) { if (i < 0 || i >= cs.length) { row = lgStep(tr, d); if (!row) return; i = d > 0 ? 0 : cs.length - 1; } if (cs[i] === 'age') { i += d; continue; } break; }
      lgOpen(row, cs[i]); }
  });
  /* 엑셀 · 표에서 복사한 여러 칸을 붙여 넣는다: 누른 칸부터 오른쪽 · 아래로. 이름 칸에서 첫 칸이 번호인 표를 붙이면 그 번호의 줄에 */
  t.addEventListener('paste', async e => {
    const td = e.target.closest('td.on'), x = (e.clipboardData && e.clipboardData.getData('text/plain')) || ''; if (!td || !/[\t\n]/.test(x.trim())) return; e.preventDefault();
    const k = LGS.k, no0 = +td.parentElement.dataset.no, cs = LG[k].cols.map(q => q[0]), rows = x.replace(/\r/g, '').split('\n').filter(l => l.trim()).map(l => l.split('\t')); let i0 = cs.indexOf(td.dataset.c); lgClose(td, false);
    /* 제목 줄이 함께 왔으면 칸의 자리가 아니라 제목으로 찾는다(지금 없는 칸 — 직분 등 — 은 버린다) */
    { const T = { '번호': 'no', '생일': 'birth', '생년월일': 'birth', '수세일': LG[k].on, '세례일': 'bdate', '세례받은날': 'bdate', '입교일': 'cdate', '입교받은날': 'cdate', '학습일': 'ldate', '학습받은날': 'ldate' }, nz = v => String(v || '').replace(/[(（].*$/, '').replace(/\s/g, ''); LG[k].cols.forEach(q => { T[nz(q[1])] = q[0]; }); const H = rows[0].map(v => T[nz(v)] || ''); if (H.filter(Boolean).length > 1 && H.includes('name')) { const at = H.indexOf('no'), cut = rows.slice(1).map(r => [at >= 0 ? r[at] : '', ...cs.map(c => (H.includes(c) ? r[H.indexOf(c)] || '' : ''))]).filter(r => at < 0 || /^\s*\d{1,4}\s*$/.test(r[0])); rows.length = 0; rows.push(...cut.map(r => (at < 0 ? r.slice(1) : r))); i0 = 0; if (!rows.length) return toast('붙여 넣을 것이 없습니다.'); } }
    const num = i0 === 0 && rows.filter(r => /^\s*\d{1,4}\s*$/.test(r[0])).length >= Math.max(1, rows.length - 1), src = num ? rows.filter(r => /^\s*\d{1,4}\s*$/.test(r[0])) : rows, ch = []; let over = 0;
    { const j = cs.indexOf('cdate'), q = j - i0 + (num ? 1 : 0), V = j < i0 ? [] : src.map(r => String(r[q] || '').trim()).filter(Boolean); if (j > i0 && V.length && !V.some(v => /\d/.test(v))) cs.splice(j, 1); }   // 입교일 칸이 없던 때의 표(제목 줄 없이): 그 자리에 주례자가 온다
    src.forEach((r, j) => { const no = num ? +r[0] : no0 + j, o = {}; if (no < 1 || no > 9999) return; (num ? r.slice(1) : r).forEach((v, q) => { const c = cs[i0 + q]; if (!c) return; const nv = lgClean(c, v), ov = lgRow(k, no)[c] || (c === 'bdate' && lgRaw(k, no).bdate) || ''; if (!nv || nv === ov) return; if (ov) over++; o[c] = nv; }); if (Object.keys(o).length) ch.push([no, 'cdate' in o ? lgWith(k, no, o) : o]); });   // 붙인 표의 빈 칸은 있던 것을 지우지 않는다
    if (!ch.length) return toast('붙여 넣을 것이 없습니다.');
    if (over && !(await confirmBox('이미 적힌 칸이 있습니다', `<p>${ch[0][0]}번부터 ${ch.length}개 번호에 붙여 넣습니다. 이미 적힌 칸 <b>${over}개</b>가 새 값으로 바뀝니다.</p>`, '바꾸며 붙여 넣기'))) return;
    const m = LGS.old = LGS.old || new Map(), ix0 = lgIdx(k), keep = n => { const id = `${k}~${n}`; if (!m.has(id)) m.set(id, Object.assign({}, lgR(k, n, ix0))); }; ch.forEach(([n]) => keep(n));   // 붙여 넣은 줄도 손으로 적은 줄처럼 교적과 맞춘다(2026-12-24 교역자: "신급이 연동 안 된 이유는?")
    if (await lgPut(k, ch, `붙여 넣기 ${ch.length}개 번호`)) { const d1 = lgIdx(k).d; new Set([...ix0.d.keys(), ...d1.keys()]).forEach(n => { if (ix0.d.get(n) !== d1.get(n)) keep(n); }); lgLater(); toast(`${ch.length}개 번호에 붙여 넣었습니다(${ch[0][0]}번 ~ ${ch[ch.length - 1][0]}번). 잘못 붙였으면 "되돌리기"를 누르세요.`, '', 6000); }
  });
}
/* ---------- 교적과 맞추기 (2026-12-22 교역자: "명부에 있는 이름과 생일이 교적과 같으면 서로 동기화 하세요. 이름만 같고 나이가 다르면 동명이인 찾기 하세요") ----------
   이름과 생년월일이 같은 카드가 하나면 이은 것으로 본다. 줄에 남기는 표시: pid = 이은 카드 · nid = 다른 분(동명이인)으로 정한 카드들 · kd = 서로 다르지만 그대로 두기로 한 값.
   서로 맞추는 칸: 성별 · 생년월일(한쪽을 고치면 다른 쪽도) · 신급(명부 → 카드: 세례(1958) 꼴. 카드에는 해만 있어 명부의 날짜는 고치지 않는다). 직분 칸은 없앴다(2026-12-22 교역자: "세례 받기 전에는 직분을 주지 않으니까. 삭제하세요").
   둘 다 적혀 있는데 다르면 저절로 덮지 않고 고르게 한다 */
const LG_RANK = { '': 0, '없음': 0, '학습': 1, '유아세례': 2, '세례': 3, '입교': 3 }, lgKeyN = r => nameKey({ name: r.name || '' }), lgIds = v => String(v || '').split(',').filter(Boolean), fullD = v => /^\d{4}-\d{2}-\d{2}$/.test(v || '');
const lgFaith = (k, r) => { const y = (/^(?:18|19|20)\d{2}/.exec(r[lgOn(k, r)] || '') || [''])[0], f = k === 'b' ? (lgOn(k, r) === 'cdate' ? '입교' : '세례') : k === 'i' ? '유아세례' : '학습'; return y ? `${f}(${y})` : f; };
const near2 = (a, b) => a !== b && (a.startsWith(b) || b.startsWith(a));   // "1950"과 "1950-03-01": 더 자세한 쪽으로
/* 이름으로 찾는 표 — 다시 그릴 때마다 한 번 만든다. took = 이 명부에서 이미 제 줄이 있는 카드(다른 줄의 동명이인 후보로 내밀지 않는다) */
function lgIdx(k = LGS.k) {
  const nm = new Map(); DB.people.forEach(p => { if (p.shadow || !p.name) return; const n = nameKey(p); if (!nm.has(n)) nm.set(n, []); nm.get(n).push(p); });
  const bd = k === 'b' ? lgLearn('i', 'bdate') : null, ix = { k, nm, took: new Set(), d: lgSpan(k, bd), ld: k === 'b' ? lgLearn() : null, bd }; Object.values(lgRows(k)).forEach(r => { const x = lgLink(r, ix); if (x && x.p) ix.took.add(x.p.id); }); return k === LGS.k ? (LGS.ix = ix) : ix;
}
/* 이 줄의 카드: { p } 이은 카드 · { c } 이름이 같은 분들(고를 것) · null */
function lgLink(r, ix) {
  if (!r.name) return null; const n = lgKeyN(r), q = r.pid && IDX.person.get(r.pid); if (q && !q.shadow && (nameKey(q) === n || (r.birth && r.birth === q.birth))) return { p: q };
  const no = lgIds(r.nid), L = (ix.nm.get(n) || []).filter(p => !no.includes(p.id)), ex = fullD(r.birth) ? L.filter(p => p.birth === r.birth) : []; if (ex.length === 1) return { p: ex[0] }; if (ex.length) return { c: ex };
  const c = L.filter(p => !ix.took.has(p.id)); return c.length ? { c } : null;
}
/* 이은 줄에서 할 일: row = 명부에 채울 것 · card = 카드에 채울 것 · diff = 둘 다 적혀 있는데 다른 것 */
function lgPlan(k, r, p) {
  const row = {}, card = {}, diff = [], kept = lgIds(r.kd), dif = (f, t, a, b) => { if (!kept.includes(`${f}=${a}~${b}`)) diff.push({ f, t, a, b }); };
  if (lgKeyN(r) !== nameKey(p)) dif('name', '이름', r.name, p.name);
  ['sex', 'birth'].forEach(f => { const a = r[f] || '', b = p[f] || ''; if (a === b) return; if (!a) row[f] = b; else if (!b) { if (f === 'sex' || dateOK(a)) card[f] = a; } else if (f === 'birth' && near2(a, b)) { if (a.length > b.length) card.birth = a; else row.birth = b; } else dif(f, f === 'sex' ? '성별' : '생년월일', a, b); });
  const F = lgFaith(k, r), c = normFaith(p.faith), fk = faithKind(F), ck = faithKind(c), fr = LG_RANK[fk], cr = LG_RANK[ck];
  if (cr === undefined) { if (F !== c) dif('faith', '신급', F, c); } else if (fr > cr) card.faith = F; else if (fr === cr) { const fy = faithYear(F), cy = faithYear(c), old = k === 'b' && !/입교|세례/.test(r.note || ''); if (fk === ck || old) { if (fy && !cy) card.faith = `${ck}(${fy})`; else if (fy && cy && fy !== cy) dif('faith', '신급', F, c); } else dif('faith', '신급', F, c); }
  return { row, card, diff };
}
function lgWork(k, only) {
  const ix = LGS.ix && LGS.ix.k === k && !only ? LGS.ix : lgIdx(k), w = { fill: [], dup: [], diff: [], link: [] };
  Object.keys(lgRows(k)).map(Number).sort((a, b) => a - b).forEach(no => { if (only && no !== only) return; const r = lgR(k, no, ix), x = lgLink(r, ix); if (!x) return; if (x.c) return w.dup.push({ no, r, c: x.c }); const P = lgPlan(k, r, x.p), o = { no, r, p: x.p }; if (r.pid !== x.p.id) w.link.push(o); if (Object.keys(P.row).length || Object.keys(P.card).length) w.fill.push(Object.assign({}, o, { row: P.row, card: P.card })); if (P.diff.length) w.diff.push(Object.assign({}, o, { diff: P.diff })); });
  return w;
}
function lgNo(k, no, r) {
  const ix = LGS.ix || lgIdx(), x = lgLink(r, ix), P = x && x.p && lgPlan(k, r, x.p), d = P && P.diff.length, w = P && (Object.keys(P.row).length || Object.keys(P.card).length), m = !x ? (r.nid && r.name ? 'n' : '') : x.c ? 'q' : d ? 'd' : w ? 'w' : 'ok';
  return `<td class="no${m ? ' lk' : ''}" title="${m === 'w' ? '이어져 있지만 아직 채우지 않은 칸이 있습니다. 눌러서 채우세요' : m === 'ok' ? '교적 카드와 이어져 있습니다' : m === 'q' ? `교적에 이름이 같은 분이 ${x.c.length}명 있습니다. 눌러서 고르세요` : m === 'd' ? '교적과 다르게 적힌 칸이 있습니다' : m === 'n' ? '교적의 같은 이름과 다른 분(동명이인)으로 정했습니다' : ''}">${m ? `<i class="mk ${m}">${{ q: '?', d: '≠', n: '=' }[m] || ''}</i>` : ''}${no}</td>`;
}
/* 카드를 고치고 저장한다(이 저장은 다시 명부로 옮기지 않는다) */
async function lgCommit(ids) { (ids || []).forEach(id => { const p = IDX.person.get(id), h = p && IDX.house.get(p.hid); if (h) h.updated = nowISO(); }); LGS.mute = true; try { return await commit(); } finally { LGS.mute = false; } }
async function lgApply(k, ch, cards, label, tie) {
  const cs = []; cards.forEach(([id, o]) => { const p = IDX.person.get(id); if (!p) return; const b = {}; Object.keys(o).forEach(c => { b[c] = p[c] || ''; }); cs.push([id, b, o]); });
  if (!(await lgPut(k, ch, label, false, cs))) return false; if (tie) LGS.undo[LGS.undo.length - 1].tie = true;   // 적은 칸과 함께 되돌린다
  cs.forEach(([id, , o]) => Object.assign(IDX.person.get(id), o)); if (cs.length && !(await lgCommit(cs.map(c => c[0])))) return false; patchLg(); return true;
}
/* 적던 줄을 떠나면 그 줄을 교적과 맞춘다 */
let lgT = 0; function lgLater() { clearTimeout(lgT); lgT = setTimeout(lgSettle, 500); }
async function lgSettle() {
  const m = LGS.old; if (!m || !m.size || !DB || !ME.all) return; const on = $('#lg-t td.on'), cur = on ? `${LGS.k}~${on.parentElement.dataset.no}` : '';
  const J = {}; for (const [id, old] of [...m]) {
    if (id === cur) { lgLater(); continue; } m.delete(id); const [k, n] = id.split('~'), no = +n, j = J[k] || (J[k] = { ix: lgIdx(k), ch: [], cs: new Map(), who: [] }), ix = j.ix, r = lgR(k, no, ix), was = lgLink(old, ix), now = lgLink(r, ix); let p = now && now.p; const card = {};
    /* 이어져 있던 줄에서 고친 칸: 카드도 고치기 전의 명부와 같았으면 함께 고친다 */
    if (was && was.p && lgKeyN(old) === lgKeyN(r) && lgKeyN(r) === nameKey(was.p) && (!p || p === was.p)) { p = was.p; ['sex', 'birth'].forEach(f => { if (old[f] && r[f] && old[f] !== r[f] && p[f] === old[f] && (f === 'sex' || dateOK(r[f]))) card[f] = r[f]; }); if (lgFaith(k, old) !== lgFaith(k, r) && normFaith(p.faith) === lgFaith(k, old)) card.faith = lgFaith(k, r); }
    if (!p) continue; const P = lgPlan(k, r, Object.assign({}, p, card)), row = Object.assign({}, P.row, r.pid === p.id ? {} : { pid: p.id }), C = Object.assign(card, P.card);
    if (Object.keys(row).length) j.ch.push([no, row]); if (Object.keys(C).length) j.cs.set(p.id, Object.assign(j.cs.get(p.id) || {}, C)); if (Object.keys(row).length || Object.keys(C).length) j.who.push([no, r.name, lgSay(P.row, C)]);
  }
  for (const k of Object.keys(J)) { const j = J[k], w = j.who; if (w.length && await lgApply(k, j.ch, [...j.cs], `${w[0][0]}번${w.length > 1 ? ` 등 ${w.length}명` : ''} 교적과 맞춤`, true)) toast(w.length > 1 ? `${w.length}명을 교적 카드와 맞췄습니다.` : `${w[0][0]}번 ${w[0][1]}님을 교적 카드와 이었습니다${w[0][2] ? ` — ${w[0][2]}` : ''}.`, '', 5000); }
}
const LG_NM = { sex: '성별', birth: '생년월일', faith: '신급', name: '이름' }, lgSay = (row, card) => [...Object.keys(card).map(f => `교적 ${LG_NM[f]} ${card[f]}`), ...Object.keys(row).map(f => `명부 ${LG_NM[f]} ${row[f]}`)].join(' · ');
/* 카드가 바뀌어 저장될 때(commit) 이은 줄도 맞춘다: 명부가 고치기 전의 카드와 같았던 칸, 비어 있던 칸. 한꺼번에 많이 바뀌면(가져오기 · 백업) 하지 않고 "교적과 맞추기"에 맡긴다 */
const lgSig = p => ({ n: nameKey(p), sex: p.sex || '', birth: p.birth || '', faith: p.faith || '' });
function lgSnap() { LGS.snap = new Map(DB.people.map(p => [p.id, lgSig(p)])); }
function lgFromCards() {
  const S0 = LGS.snap, out = []; if (!ME.all || LGS.mute || !S0 || !regCount(DB.reg)) { lgSnap(); return out; }
  const by = new Map(DB.people.filter(p => { const o = S0.get(p.id), n = lgSig(p); return !p.shadow && (!o || ['n', 'sex', 'birth', 'faith'].some(f => o[f] !== n[f])); }).map(p => [p.id, p])); if (!by.size || by.size > 200) { lgSnap(); return out; }
  Object.keys(LG).forEach(k => { const ix = lgIdx(k), ch = []; Object.keys(lgRows(k)).forEach(n => {
    const r = lgR(k, n, ix); if (!r.name) return; const rn = lgKeyN(r), x = lgLink(r, ix); let p = x && x.p && by.get(x.p.id);
    if (!p && fullD(r.birth) && !(x && x.p)) p = [...by.values()].find(q => { const o = S0.get(q.id); return o && o.n === rn && o.birth === r.birth && nameKey(q) === rn && !lgIds(r.nid).includes(q.id); }); if (!p) return;
    const o = S0.get(p.id), row = {}; if (r.pid !== p.id) row.pid = p.id; if (o && nameKey(p) === rn) ['sex', 'birth'].forEach(f => { if (r[f] && r[f] === o[f] && p[f] && p[f] !== r[f]) row[f] = p[f]; });
    const P = lgPlan(k, Object.assign({}, r, row), p); Object.assign(row, P.row); Object.keys(P.card).forEach(f => { if (!o || o[f] === (p[f] || '')) p[f] = P.card[f]; });   // 방금 사람이 고친 칸은 다시 채우지 않는다
    if (Object.keys(row).length) ch.push([+n, row]); }); if (ch.length) { ch.forEach(([n, o]) => Object.assign(DB.reg[k][n], o)); out.push([k, ch]); } });
  lgSnap(); return out;
}
/* 번호를 누르면: 이은 카드 열기 · 끊기 · 고르기 */
function lgNoMenu(no, el) {
  const k = LGS.k, ix = lgIdx(), r = lgR(k, no, ix), x = lgLink(r, ix), it = [];
  if (x && x.p) { const p = x.p; const P = lgPlan(k, r, p); if (P.diff.length) it.push({ label: '다르게 적힌 칸 보기', run: () => lgSync(no) }); else if (Object.keys(P.row).length || Object.keys(P.card).length) it.push({ label: `빈 칸 채우기 — ${lgSay(P.row, P.card)}`, run: async () => { if (await lgApply(k, [[no, Object.assign({ pid: p.id }, P.row)]], [[p.id, P.card]], `${no}번 교적과 맞춤`)) toast(`${no}번 ${r.name}님을 교적 카드와 맞췄습니다.`); } }); it.push({ label: '교적 카드 열기', run: async () => { if (sideOf(p) !== S.side) setSide(sideOf(p)); openHouse(p.hid, p.id); } }, { label: '다른 분입니다(이음 끊기)', run: async () => { if (await lgPut(k, [[no, { pid: '', nid: [...lgIds(r.nid), p.id].join(',') }]], `${no}번 이음 끊기`)) toast(`${no}번과 교적 카드의 이음을 끊었습니다.`); } }); }
  else if (x) return lgSync(no); else it.push({ label: '동명이인 다시 찾기', run: async () => { if (await lgPut(k, [[no, { nid: '' }]], `${no}번 다시 찾기`)) lgSync(no); } });
  popMenu(el, it);
}
async function lgSync(only) {
  const k = LGS.k, w = lgWork(k, only), sel = (kind, i, o, lab) => `<select data-${kind}="${i}" aria-label="${esc(lab)}">${o.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join('')}</select>`, CAP = 60, more = L => (L.length > CAP ? `<div class="hint">그 밖에 ${L.length - CAP}개는 이것을 끝낸 뒤 다시 누르면 나옵니다.</div>` : ''), D = w.diff.flatMap(x => x.diff.map(d => Object.assign({}, x, d)));
  if (!w.fill.length && !w.dup.length && !D.length) { if (w.link.length) await lgPut(k, w.link.map(x => [x.no, { pid: x.p.id }]), '교적과 이음'); return toast('모두 맞춰져 있습니다.'); }
  const dup = w.dup.slice(0, CAP), dif = D.slice(0, CAP);
  const res = await ask(`교적과 맞추기 — ${LG[k].tab}${only ? ` ${only}번` : ''}`, `
    ${w.fill.length ? `<div class="pv-near"><b>이름과 생년월일이 같은 분 — 빈 칸 채우기 ${w.fill.length}명</b><ul class="pv-scroll">${w.fill.map(x => `<li><b>${x.no}번 ${esc(x.r.name)}</b> ${esc(lgSay(x.row, x.card))}</li>`).join('')}</ul></div>` : ''}
    ${dup.length ? `<div class="pv-near"><b>동명이인 찾기 ${w.dup.length}명</b><div class="hint">교적에 이름이 같은 분이 있는데 생년월일이 다르거나 비어 있습니다.</div>${dup.map((x, i) => `<label class="mk-p"><span><b>${x.no}번 ${esc(x.r.name)}</b> ${esc(x.r.birth || '생년월일 없음')}</span>${sel('ld', i, [['', '나중에'], ...pickRows(x.c).map(([q, t]) => [q.id, `같은 분: ${t} · ${houseName(q.hid)} 가정`]), ['no', '다른 분(동명이인)']], `${x.no}번 ${x.r.name}`)}</label>`).join('')}${more(w.dup)}</div>` : ''}
    ${dif.length ? `<div class="pv-near"><b>서로 다르게 적힌 칸 ${D.length}개</b><div class="hint">어느 쪽이 맞는지 고르세요. 고른 값으로 다른 쪽을 고칩니다.</div>${dif.map((x, i) => `<label class="mk-p"><span><b>${x.no}번 ${esc(x.r.name)}</b> ${x.t}</span>${sel('lf', i, [['', '나중에'], ['a', `명부가 맞음: ${x.a}`], ['b', `교적이 맞음: ${x.b}${x.f === 'faith' ? ' (명부는 그대로)' : ''}`], ['k', '둘 다 그대로 두기']], `${x.no}번 ${x.r.name} ${x.t}`)}</label>`).join('')}${more(D)}</div>` : ''}`,
    [{ label: '맞추기', cls: 'primary', val: () => ({ d: $$('#modal [data-ld]').map(s => s.value), f: $$('#modal [data-lf]').map(s => s.value) }) }, { label: '닫기', cls: 'ghost', val: null }], true); if (!res) return;
  const R = new Map(), C = new Map(), add = (M, id, o) => M.set(id, Object.assign(M.get(id) || {}, o)); let again = false, n = w.fill.length;
  w.link.forEach(x => add(R, x.no, { pid: x.p.id })); w.fill.forEach(x => { add(R, x.no, x.row); add(C, x.p.id, x.card); });
  dup.forEach((x, i) => { const v = res.d[i]; if (!v) return; n++; if (v === 'no') add(R, x.no, { nid: [...new Set([...lgIds(x.r.nid), ...x.c.map(p => p.id)])].join(',') }); else { add(R, x.no, { pid: v }); again = x.no; } });
  dif.forEach((x, i) => { const v = res.f[i]; if (!v) return; n++; if (v === 'k' || (v === 'b' && x.f === 'faith')) add(R, x.no, { kd: [...lgIds((R.get(x.no) || {}).kd || x.r.kd), `${x.f}=${x.a}~${x.b}`].join(',') }); else if (v === 'a') add(C, x.p.id, { [x.f]: x.a }); else add(R, x.no, { [x.f]: x.b }); });
  const ch = [...R].filter(([, o]) => Object.keys(o).length), cs = [...C].filter(([, o]) => Object.keys(o).length); if (!ch.length && !cs.length) return toast('고른 것이 없습니다.');
  if (!(await lgApply(k, ch, cs, `교적과 맞추기 ${n}건`))) return; toast(`${n}건을 맞췄습니다. 잘못 맞췄으면 "되돌리기"를 누르세요.`, '', 5000);
  if (again) { const w2 = lgWork(k, only); if (w2.fill.length || w2.diff.length) return lgSync(only); }   // 같은 분으로 고른 뒤에는 서로 다른 칸을 이어서 묻는다
}
const lgFilled = () => lgShown(true).filter(no => lgHas(lgRow(LGS.k, no)));
function lgPrintHTML() {
  const L = LG[LGS.k], ns = lgFilled(); return `<section class="pg"><div class="pt n">${L.name}</div><div class="pmeta"><span>${esc(DB.church)}</span><span>${ns.length}명 · 출력 ${today()}</span></div><table class="plist"><thead><tr><th>번호</th>${L.cols.map(c => `<th>${c[1]}</th>`).join('')}</tr></thead><tbody>${ns.map(no => `<tr><td>${no}</td>${L.cols.map(([c]) => `<td${c === 'note' ? ' class="l"' : ''}>${esc(lgVal(LGS.k, lgR(LGS.k, no), c))}</td>`).join('')}</tr>`).join('')}</tbody></table></section>`;
}
Object.assign(ACT, {
  'lg-tab': el => { if (el.dataset.k === LGS.k) return; LGS.k = el.dataset.k; LGS.q = ''; renderReg(); },
  'lg-pg': el => { LGS.pg[LGS.k] = +el.dataset.i; LGS.q = ''; $('#lg-q').value = ''; drawLg(); $('#lg-t').closest('.sheet').scrollTop = 0; },
  'lg-sync': () => lgSync(),
  'lg-add': () => { LGS.more[LGS.k]++; LGS.q = ''; $('#lg-q').value = ''; drawLg(); const n = lgN(LGS.k); lgOpen(n, 'name'); },
  'lg-next': () => { if (LGS.q) { LGS.q = ''; $('#lg-q').value = ''; drawLg(); } const k = LGS.k, last = Math.max(0, ...Object.keys(lgRows(k)).filter(no => lgHas(lgRow(k, no))).map(Number)), n = lgN(k); if (last >= n) return toast('마지막 번호까지 적었습니다. 더 있으면 아래의 "번호 더하기"를 누르세요.'); lgOpen(last + 1, 'name'); },
  'lg-undo': async () => { const u = LGS.undo.pop(); if (!u) return; const ch = []; let skip = 0; u.back.forEach(([no, b, a]) => { const r = lgRaw(u.k, no); if (Object.keys(a).some(c => (r[c] || '') !== a[c])) { skip++; return; } ch.push([no, b]); }); if (ch.length && !(await lgPut(u.k, ch, '', true))) return; if (u.cards && u.cards.length) { let n = 0; u.cards.forEach(([id, b, a]) => { const p = IDX.person.get(id); if (!p) return; if (Object.keys(a).some(c => (p[c] || '') !== a[c])) { skip++; return; } Object.assign(p, b); n++; }); if (n && !(await lgCommit())) return; } patchLg(); if (u.tie && LGS.undo.length) return ACT['lg-undo'](); toast(`되돌렸습니다: ${LG[u.k].tab} ${u.label}${skip ? ` — 그 뒤에 다시 고친 ${skip}개는 그대로 두었습니다` : ''}.`); },
  'lg-print': () => { if (!lgFilled().length) return toast('적은 것이 없습니다.', 'bad'); printDoc(lgPrintHTML(), true); },
  'lg-xlsx': () => { const L = LG[LGS.k], ns = lgFilled(); if (!ns.length) return toast('적은 것이 없습니다.', 'bad'); saveSheet(`${L.name} ${today()}`, [['번호', ...L.cols.map(c => c[1])], ...ns.map(no => [no, ...L.cols.map(([c]) => lgVal(LGS.k, lgR(LGS.k, no), c))])]); },
});
