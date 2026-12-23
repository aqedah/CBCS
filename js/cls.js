'use strict';
/* ── 반(목장) 편성 화면 (js/books.js의 출석부 → "반 편성" · "목장 편성") ──
   2026-12-23 교역자: 청년부에서 쓰던 "목장 편성기"의 끌어다 놓기 · 목장리더/부리더 편성 같은 세부 기능을 교적부에 넣고, 편성기 화면 그대로는 이스터에그로(청년부만).
   누가 어느 반인지는 교적 카드의 목장/반 칸(p.group) 하나뿐이다. 그 밖의 것은 DB.reports의 { id: 'cls|부서', kind: 'cls', dept,
     gs: [{ n 이름, t 담임(목장리더) 이름, l 리더의 사람 id, s 부리더의 사람 id, m 비고 }], keep: [보관함의 사람 id], posts: { 회장: id … }, memo: { id: 글 }, title }
   보관함 = 편성할 때 잠시 빼 두는 자리. 카드의 상태(재적)는 바꾸지 않는다 */
const clsYoung = dept => /청년/.test(dept || '');
const CLS_POSTS = ['회장', '부회장', '총무', '서기', '회계'];
const clsNew = p => { const y = +String(p.birth || '').slice(0, 4); return !!y && y >= cy() - 19; };   // 청년부의 신입 = 그해에 만 19세가 되는 분부터
const clsTitle = dept => (clsRec(dept, cy()) || {}).title || `${cy()}년 목장 편성표`;
/* 한 부서의 편성에 딸린 것: 지금 명단에 있는 분의 것만 */
function clsX(dept, ps) {
  const r = clsRec(dept, cy()) || {}, by = new Map(ps.map(p => [p.id, p])), post = new Map(); CLS_POSTS.forEach(k => { const id = (r.posts || {})[k]; if (by.has(id)) post.set(id, k); });
  return { keep: new Set((r.keep || []).filter(id => by.has(id) && !cuG(by.get(id)))), post, memo: r.memo || {}, by };
}
/* 그 목장의 리더 · 부리더. 이름만 적혀 있으면(전에 적은 것) 목원 가운데 같은 이름이 한 분일 때 그분. 아니면 적힌 이름(txt) */
function clsRole(g, m) { const at = id => (id && m.find(p => p.id === id)) || null, same = g.l ? [] : m.filter(p => g.t && p.name === g.t), L = at(g.l) || (same.length === 1 ? same[0] : null), s = at(g.s); return { L, s: s === L ? null : s, txt: L ? '' : g.t || '' }; }
const clsBySex = ps => [['남', '남'], ['여', '여'], ['', '성별 모름']].map(([k, t]) => ({ k, t, ps: ps.filter(p => (p.sex === '남' || p.sex === '여' ? p.sex : '') === k) })).filter(x => x.ps.length);
const clsMF = ps => { const n = k => ps.filter(p => p.sex === k).length, u = ps.length - n('남') - n('여'); return `남 ${n('남')} · 여 ${n('여')}${u ? ` · 모름 ${u}` : ''}`; };
const clsSort = () => (bk().clsS === 'age' ? (a, b) => (a.birth || '9').localeCompare(b.birth || '9') || ko(a.name, b.name) : (a, b) => ko(a.name, b.name));
const clsNm = (nm, p, sex) => `${esc(nm(p))}<small>${esc([sex ? p.sex : '', nm(p) === p.name && p.birth.slice(2, 4) ? `${p.birth.slice(2, 4)}년생` : ''].filter(Boolean).join(' '))}</small>`;   // 이름이 같은 두 분은 출석부와 같은 표시로(808)

/* 왼쪽 = 아직 반이 없는 학생, 오른쪽 = 반마다 상자 하나 + 점선 상자(2026-12-23 교역자: "점선으로 박스를 만들어 놓고, 클릭해서 반을 구성하게 하는게 편하지 않나요?")
   점선 상자: 끌어다 놓거나, 이름을 고른 뒤 누르면 그리로. 아무도 고르지 않고 누르면 학생을 고르는 창. data-drop = 놓을 수 있는 자리 */
function drawCls() {
  const b = bk(), dept = b.dept, T = TERMS(dept), Y = clsYoung(dept), ps = cuPs(dept).sort(clsSort()), gs = clsAll(dept), nm = nameOf(ps), X = clsX(dept, ps); [...b.pick].forEach(id => { if (!X.by.has(id)) b.pick.delete(id); });
  const sh = $('#att-sheet'), top = sh.scrollTop, l0 = $('#cl-none'), lt = l0 ? l0.scrollTop : 0, k = b.pick.size, q0 = document.activeElement && document.activeElement.id === 'cl-q' ? document.activeElement.selectionStart : null;
  $('#att-hint').textContent = `이름을 누르고 갈 자리를 누르세요. 끌어다 놓아도 됩니다(휴대폰은 꾹 눌러서). ${cy() !== uYear() ? `${cy()}년 새해에 교적 카드와 보고서에 반영됩니다. 지금 편성은 그대로입니다.` : '교적 카드와 새 보고서에 반영됩니다(이미 저장한 보고서는 그대로).'}`;
  const tag = p => (X.post.has(p.id) ? `<i class="po">${X.post.get(p.id)}</i>` : '') + (Y ? (clsNew(p) ? '<i>신입</i>' : '') : (upOf(p, cy()) || {}).k === 'go' ? '<i>진급</i>' : ''), memo = p => (X.memo[p.id] ? `<em>${esc(X.memo[p.id])}</em>` : '');
  const chip = p => `<button type="button" class="cl-p${b.pick.has(p.id) ? ' on' : ''}" data-act="b-cl-p" data-pid="${p.id}" aria-pressed="${b.pick.has(p.id)}"${X.memo[p.id] ? ` title="${esc(X.memo[p.id])}"` : ''}>${clsNm(nm, p)}${tag(p)}${memo(p)}</button>`;
  const rows = m => clsBySex(m).map(x => `<div class="cl-row"><span class="cl-sx ${x.k === '남' ? 'm' : x.k ? 'f' : ''}" title="${x.t}">${x.k || '?'}</span><div>${x.ps.map(chip).join('')}</div></div>`).join('');
  const zone = (g, n) => `<button type="button" class="cl-zone${n ? '' : ' big'}" data-act="b-cl-to" data-g="${esc(g)}" aria-label="${esc(g)}에 ${T.stu} 넣기">${k ? `<b>고른 ${k}명 여기로</b>` : n ? `+ ${T.stu} 넣기` : `<b>${T.stu}을 여기로 끌어다 놓으세요</b><span>또는 눌러서 고르세요</span>`}</button>`;
  const slot = (g, r, p, txt) => `<div class="cl-slot" data-drop="${r}:${esc(g)}"><small>${r === 'l' ? '리더' : '부리더'}</small>${p ? chip(p) : txt ? `<span class="tx">${esc(txt)}<button type="button" data-act="b-cl-txt" data-g="${esc(g)}" title="지우기" aria-label="${esc(g)} 리더 지우기">×</button></span>` : `<button type="button" class="cl-zone" data-act="b-cl-role" data-g="${esc(g)}" data-r="${r}" aria-label="${esc(g)} ${r === 'l' ? '리더' : '부리더'} 정하기">${k === 1 ? '<b>여기로</b>' : '끌어다 놓기'}</button>`}</div>`;
  const none = ps.filter(p => !cuG(p) && !X.keep.has(p.id)), kept = ps.filter(p => X.keep.has(p.id));
  const card = (g, i) => { const m = ps.filter(p => cuG(p) === g.n), R = Y ? clsRole(g, m) : {}, rest = Y ? m.filter(p => p !== R.L && p !== R.s) : m, n = esc(g.n);
    return `<section class="wk-card cl-card" data-g="${n}" data-drop="g:${n}" aria-label="${n}"><header><input class="nm" data-cln="${i}" data-g="${n}" value="${n}" aria-label="${T.cls} 이름">${Y ? '<span class="sp"></span>' : `<input class="t" data-clt="${i}" data-g="${n}" data-was="${esc(g.t || '')}" value="${esc(g.t)}" placeholder="${T.lead}" aria-label="${n} ${T.lead}">`}<small>${m.length}명</small><button type="button" class="btn sm" data-act="b-cl-up" data-i="${i}" data-g="${n}" title="앞으로" aria-label="${n} 앞으로"${i ? '' : ' disabled'}>↑</button><button type="button" class="btn sm" data-act="b-cl-del" data-i="${i}" data-g="${n}" title="${T.cls} 지우기" aria-label="${n} 지우기">×</button></header>
      ${Y ? `<div class="cl-lead">${slot(g.n, 'l', R.L, R.txt)}${slot(g.n, 's', R.s, '')}</div>` : ''}<div class="cl-ps">${rows(rest)}${zone(g.n, rest.length)}</div><footer><span>${clsMF(m)}</span><input data-clm="${i}" data-g="${n}" data-was="${esc(g.m)}" value="${esc(g.m)}" placeholder="비고" maxlength="60" aria-label="${n} 비고"></footer></section>`; };
  const post = P => { const id = [...X.post].find(([, v]) => v === P), p = id && X.by.get(id[0]); return `<div class="cl-slot" data-drop="p:${P}"><small>${P}</small>${p ? `<span class="tx">${esc(nm(p))}<button type="button" data-act="b-cl-post-x" data-k="${P}" title="비우기" aria-label="${P} 비우기">×</button></span>` : `<button type="button" class="cl-zone" data-act="b-cl-role" data-r="p" data-g="${P}" aria-label="${P} 정하기">${k === 1 ? '<b>여기로</b>' : '끌어다 놓기'}</button>`}</div>`; };
  const tl = (act, t, on, ti) => `<button type="button" class="btn sm" data-act="${act}"${on ? '' : ' disabled'}${ti ? ` title="${ti}"` : ''}>${t}</button>`, has = L => L.some(e => e.dept === dept && e.y === y), y = cy(), ys = clsYears();
  $('#att-grps').style.visibility = ''; $('#att-grps').innerHTML = `<div class="cl-tools">${ys.length > 1 ? `<span class="bk-seg" role="group" aria-label="어느 해의 편성">${ys.map(v => `<button type="button" class="${v === y ? 'on' : ''}" data-act="b-cl-year" data-y="${v}" aria-pressed="${v === y}">${v}년${v === uYear() ? '(지금)' : ' 준비'}</button>`).join('')}</span>` : `<b class="cl-y">${y}년 편성</b>`}<i></i>${tl('b-cl-undo', '되돌리기', has(CLH.back), 'Ctrl+Z')}${tl('b-cl-redo', '다시 하기', has(CLH.fwd), 'Ctrl+Y')}<i></i>${tl('b-cl-memo', '메모', k === 1, '한 명을 고른 뒤 누르세요')}${tl('b-cl-card', '교적 카드', k === 1, '한 명을 고른 뒤 누르세요')}<i></i>${tl('b-cl-copy', '글로 복사', gs.length)}${tl('b-cl-clear', '배치 비우기', ps.some(cuG))}</div>`;
  clsBusy = true; try { $('#att-table').innerHTML = `<div id="cl-box"><div class="cl-side"><section class="wk-card cl-card cl-left" data-g="" data-drop="g:" aria-label="${T.cls} 없음"><header><h2>${T.cls} 없음<small>${none.length}명</small></h2><span class="sp"></span><button type="button" class="btn sm" data-act="b-cl-off"${k ? '' : ' disabled'}>고르기 취소</button></header><div class="cl-find"><input id="cl-q" type="search" placeholder="이름 찾기" aria-label="이름 찾기" autocomplete="off" value="${esc(b.clsQ || '')}"><span class="bk-seg">${[['', '가나다순'], ['age', '나이순']].map(([v, t]) => `<button type="button" class="${(b.clsS || '') === v ? 'on' : ''}" data-act="b-cl-sort" data-k="${v}" aria-pressed="${(b.clsS || '') === v}">${t}</button>`).join('')}</span></div><div class="cl-ps" id="cl-none">${rows(none) || `<p class="hint">${ps.length ? `모두 ${T.cls}에 들어갔습니다.` : `${T.stu}이 없습니다.`}</p>`}</div><button type="button" class="cl-zone out" data-act="b-cl-to" data-g=""${k ? '' : ' disabled'}>${T.cls}에서 빼려면 여기로</button><button type="button" class="cl-zone mk" data-act="b-cl-new"${k ? '' : ' disabled'}>${k ? `<b>고른 ${k}명으로 새 ${T.cls}</b>` : `이름을 고르면 새 ${T.cls}을 만들 수 있습니다`}</button></section>
    ${Y ? `<section class="wk-card cl-card cl-keep" data-drop="k:" aria-label="보관함"><header><h2>보관함<small>${kept.length}명</small></h2><span class="sp"></span></header><div class="cl-ps">${rows(kept)}<button type="button" class="cl-zone" data-act="b-cl-keep"${k ? '' : ' disabled'}>${k ? `<b>고른 ${k}명 여기로</b>` : '편성에서 잠시 빼 둘 분을 여기로'}</button></div></section>` : ''}</div>
    <div class="cl-main">${Y ? `<section class="wk-card cl-posts" aria-label="임원"><h2>임원</h2>${CLS_POSTS.map(post).join('')}</section>` : ''}<div class="cl-grid">${gs.map(card).join('')}<button type="button" class="cl-new" data-act="b-cl-new" data-drop="new"><b>+ 새 ${T.cls}</b><span>${k ? `고른 ${k}명으로 새 ${T.cls}을 만듭니다` : `눌러서 만들거나, ${T.stu}을 끌어다 놓으세요`}</span></button></div></div></div>`; } finally { clsBusy = false; } sh.scrollTop = top; const l1 = $('#cl-none'); if (l1) l1.scrollTop = lt;
  $('#att-foot').innerHTML = `<b>${ps.length}명</b> · ${gs.length}개 ${T.cls} · ${T.cls} 없음 ${none.length}명${kept.length ? ` · 보관함 ${kept.length}명` : ''}${y > YEAR() ? (n => (n ? ` · ${y}년에 윗부서로 가는 ${n}명은 그 부서 편성에 있습니다` : ''))(bkPeople(dept).filter(p => yrMove(p, y)).length) + (ME.all ? '' : ' · 올라올 학생은 전체를 보는 분의 화면에 나옵니다') : ''}${Y ? `<button type="button" class="egg-in" data-act="b-egg" title="목장 편성기" aria-label="목장 편성기 열기">${EGG_SHEEP}</button>` : ''}`;
  clsFind(); if (q0 != null) { const q = $('#cl-q'); q.focus({ preventScroll: true }); q.setSelectionRange(q0, q0); } if (EGG.on && !EGG.self) eggSync();
}
/* 이름 찾기: 왼쪽 명단은 찾은 분만, 반에 있는 분은 나머지를 흐리게 */
function clsFind() { const q = (bk().clsQ || '').trim(); $$('#cl-box .cl-p').forEach(e => { const hit = !q || e.textContent.includes(q), l = !!e.closest('#cl-none'); e.classList.toggle('hid', l && !hit); e.classList.toggle('dim', !l && !hit); }); $$('#cl-none .cl-row').forEach(r => { r.hidden = !r.querySelector('.cl-p:not(.hid)'); }); }
document.addEventListener('input', e => { if (e.target.id === 'cl-q') { bk().clsQ = e.target.value; clsFind(); } });

/* 편성 기록 한 건을 칸별로 합친다(29차 발견 836 · 840 · 847): b(처음) → m(내가 바꾼 것)의 차이만 t(지금 것)에 넣는다. 두 분이 다른 목장 · 다른 칸을 함께 고쳐도 서로의 것이 남는다.
   서버에 올릴 때(js/store.js) · 되돌릴 때 · 편성기에서 받을 때가 모두 이것을 쓴다 */
function recMerge(b, m, t, own) {   // own = 되돌릴 때: 지금 값이 내가 둔 값(b)과 같은 칸만 바꾼다 — 그 사이 다른 분이 같은 칸을 새로 정했으면 둔다(30차 발견 887)
  if (!b && !t) return m; if (!m) m = { gs: [] }; const E = { gs: [] }, B = b || E, T0 = t || E, out = Object.assign({}, T0, { id: m.id || T0.id || B.id, kind: m.kind || T0.kind || B.kind, dept: m.dept || T0.dept || B.dept, upBy: m.upBy || T0.upBy, upAt: m.upAt || T0.upAt }), j = JSON.stringify, y = m.y || T0.y; if (y) out.y = y;
  if ((m.title || '') !== (B.title || '') && (!own || (T0.title || '') === (B.title || ''))) out.title = m.title || ''; ['posts', 'memo'].forEach(k => { const x = B[k] || {}, z = m[k] || {}, o = Object.assign({}, T0[k]); new Set([...Object.keys(x), ...Object.keys(z)]).forEach(i => { if (x[i] !== z[i] && (!own || (o[i] || '') === (x[i] || ''))) { if (z[i]) o[i] = z[i]; else delete o[i]; } }); if (k === 'posts') Object.keys(z).forEach(i => { if (z[i] !== x[i] && o[i] === z[i]) Object.keys(o).forEach(q => { if (q !== i && o[q] === z[i]) delete o[q]; }); }); out[k] = o; });
  { const x = new Set(B.keep || []), z = new Set(m.keep || []), o = new Set(T0.keep || []); z.forEach(i => { if (!x.has(i)) o.add(i); }); x.forEach(i => { if (!z.has(i)) o.delete(i); }); out.keep = [...o]; }
  const nm = L => L.map(g => g.n), bn = nm(B.gs), mn = nm(m.gs), at = (L, n) => L.find(g => g.n === n), add = mn.filter(n => !bn.includes(n)), del = bn.filter(n => !mn.includes(n)), ren = {}; if (add.length === 1 && del.length === 1 && bn.indexOf(del[0]) === mn.indexOf(add[0])) ren[add[0]] = del[0];
  const mix = n => { const o = at(B.gs, ren[n] || n), g = at(m.gs, n), c = at(T0.gs, n) || at(T0.gs, ren[n]); if (!c) return o ? null : Object.assign({}, g); if (!o) { const x = Object.assign({}, c); Object.keys(g).forEach(k => { if (g[k]) x[k] = g[k]; }); return x; } const r = Object.assign({}, c, { n }); if ((o.t || '') !== (g.t || '') || (o.l || '') !== (g.l || '')) if (!own || ((c.t || '') === (o.t || '') && (c.l || '') === (o.l || ''))) { r.t = g.t || ''; r.l = g.l || ''; } ['s', 'm'].forEach(k => { if ((o[k] || '') !== (g[k] || '') && (!own || (c[k] || '') === (o[k] || ''))) r[k] = g[k] || ''; }); return r; };
  const moved = j(bn.filter(n => mn.includes(n))) !== j(mn.filter(n => bn.includes(n))), tn = nm(T0.gs).filter(n => !del.includes(n) || Object.values(ren).includes(n)).map(n => Object.keys(ren).find(k => ren[k] === n) || n), order = moved ? [...mn, ...tn.filter(n => !mn.includes(n))] : [...tn, ...mn.filter(n => !tn.includes(n))];
  out.gs = [...new Set(order)].map(n => (at(m.gs, n) ? mix(n) : Object.assign({}, at(T0.gs, n)))).filter(Boolean).map(g => { ['l', 's', 'm'].forEach(k => { if (!g[k]) delete g[k]; }); return g; });
  ['title', 'keep', 'posts', 'memo'].forEach(k => { const v = out[k]; if (!v || (typeof v !== 'string' && !Object.keys(v).length)) delete out[k]; }); return out;
}
/* 카드에서 목장 · 소속을 바꿔 그 목장을 떠난 분은 리더 · 부리더에서도 뺀다 — 뒤에 돌아와도 저절로 리더가 되지 않게(29차 발견 852) */
function clsLeave(ids) { const S0 = new Set(ids); DB.reports = DB.reports.map(r => { if (r.kind !== 'cls' || !Array.isArray(r.gs) || !r.gs.some(g => S0.has(g.l) || S0.has(g.s))) return r; let ch = false; const gs = r.gs.map(g => { const o = Object.assign({}, g); ['l', 's'].forEach(k => { const p = S0.has(g[k]) && IDX.person.get(g[k]); if (S0.has(g[k]) && !(p && p.status === '재적' && ((p.dept === r.dept && (p.group || '') === g.n) || (yrMove(p, uYear()) === r.dept && cuAt(p, uYear()) === g.n)))) { ch = true; delete o[k]; if (k === 'l') o.t = ''; } }); return o; }); return ch ? Object.assign({}, r, { gs, upBy: bkMe(), upAt: nowISO() }) : r; }); }

/* ───────── 저장 · 되돌리기 ───────── */
/* 바꾼 것을 차례로 기억한다: who = [사람 id, 전의 반, 뒤의 반], r0 · r1 = 편성 기록의 전 · 뒤. 되돌릴 때는 그 사이 다른 분이 바꾼 것을 건드리지 않는다 */
const CLH = { back: [], fwd: [] };
/* 반 편성을 바꾸고 저장한다. 저장하지 못하면 방금 바꾼 것만 되돌린다 — 다음에 다른 학생을 옮길 때 함께 저장되지 않게(28차 발견 828).
   fn은 { undo, redo }를 돌려줄 수 있다(편성 밖에서 함께 바꾼 것). step = 되돌리기 · 다시 하기로 부른 것 */
const clsPend = new Map(); let clsSeq = 0;   // 저장을 기다리는 학생의 칸(출석의 attPend와 같은 방식 — 29차 발견 849)
async function clsDo(fn, step) {
  const dept = bk().dept, y = cy(), P = cuPs(dept), b4 = P.map(p => cuG(p)), r0 = clsRec(dept, y), n0 = clsAll(dept).map(g => g.n), ex = fn() || {}, af = P.map(p => cuG(p)), r1 = clsRec(dept, y), who = P.map((p, i) => [p.id, b4[i], af[i]]).filter(x => x[1] !== x[2]), e = { dept, y, who, r0, r1, n0, n1: clsAll(dept).map(g => g.n), undo: ex.undo, redo: ex.redo }, sq = ++clsSeq;
  if (!step && (who.length || r0 !== r1)) { const my = x => x.dept === dept && x.y === y; CLH.back = [...CLH.back, e].slice(-150); CLH.fwd = CLH.fwd.filter(x => !my(x)); clsDo.last = e; } else if (!step) clsDo.last = null;   // 되돌리기 기록은 부서마다 따로(850)
  const key = id => `${dept}|${y}|${id}`; who.forEach(([id, a, z]) => { const q = clsPend.get(key(id)) || { base: a, ok: 0, n: 0 }; q.n++; q.last = z; clsPend.set(key(id), q); });
  const done = commit(); if (S.view === 'att' && attModeOf() === 'cls') drawCls(); const ok = await done; let bad = !ok;
  who.forEach(([id, , z]) => { const q = clsPend.get(key(id)); if (!q) return; if (ok && sq > q.ok) { q.ok = sq; q.base = z; } if (!--q.n) { clsPend.delete(key(id)); if (q.last !== q.base) { const p = IDX.person.get(id); if (p && cuAt(p, y) === q.last) { cuPut(p, y, q.base); bad = true; } } } });
  if (ok && !bad) return true; if (!ok) { const c = clsRec(dept, y); if (r1 !== r0) clsRecSet(dept, !r0 && JSON.stringify(c) === JSON.stringify(r1) ? null : recMerge(r1, r0, c, true), y); if (ex.undo) ex.undo(); CLH.back = CLH.back.filter(x => x !== e); }
  bkUndo = null; reindex(); if (S.view === 'att') drawAtt(); if (!ok && commit.part && Store.soon) { Store.soon(); toast('일부만 저장되었습니다. 지금 저장된 대로 다시 보여 드리니, 남은 분만 다시 옮겨 주세요.', 'bad', 9000); } else if (!ok) toast('반 편성을 저장하지 못해 되돌렸습니다. 인터넷을 확인하고 다시 해 주세요.', 'bad', 8000); return ok;
}
const clsRecSet = (dept, r, y = cy()) => { const id = y === uYear() ? `cls|${dept}` : `cls|${dept}|${y}`; DB.reports = [...DB.reports.filter(x => x.id !== id), ...(r ? [r] : [])]; };
/* 되돌리기(d = -1) · 다시 하기(d = 1). 내가 바꾼 학생 · 칸만 견주어 되돌린다: 그 사이 다른 분이 옮긴 학생, 이 부서를 떠난 학생(837), 이름이 바뀐 반으로 돌아갈 학생(847)은 그대로 둔다.
   저장에 성공한 것만 반대쪽 기록으로 옮긴다(848) */
async function clsStep(d, e) {
  const dept = bk().dept, y = cy(), F = d < 0 ? 'back' : 'fwd', G = d < 0 ? 'fwd' : 'back'; e = e || CLH[F].filter(x => x.dept === dept && x.y === y).pop(); if (!e || e.dept !== dept || e.y !== y || !CLH[F].includes(e)) return; attUndoOff();
  const [a, z, ra, rz, na, nz] = d < 0 ? [2, 1, e.r1, e.r0, e.n1, e.n0] : [1, 2, e.r0, e.r1, e.n0, e.n1], cur = clsRec(dept, y), M = ra === rz ? cur : !rz && JSON.stringify(cur) === JSON.stringify(ra) ? null : recMerge(ra, rz, cur, true), names = new Set([...clsAll(dept).map(g => g.n), ...((M && M.gs) || []).map(g => g.n), ...nz.filter(n => !na.includes(n))]);
  const by = new Map(cuPs(dept).map(p => [p.id, p])), ok = e.who.filter(w => { const p = by.get(w[0]); return p && cuG(p) === w[a] && (!w[z] || names.has(w[z])); }), left = e.who.length - ok.length, rec = JSON.stringify([M && M.gs, M && M.posts, M && M.keep, M && M.memo, M && M.title]) !== JSON.stringify([cur && cur.gs, cur && cur.posts, cur && cur.keep, cur && cur.memo, cur && cur.title]);
  const at = CLH[F].indexOf(e), e2 = Object.assign({}, e, { who: ok }); CLH[F] = CLH[F].filter(x => x !== e);
  if (!ok.length && !rec) { drawCls(); return toast(e.who.length ? '이미 다른 반으로 옮겨져 되돌릴 학생이 없습니다.' : '그 사이 다른 분이 바꾸어 되돌릴 것이 없습니다.'); }
  CLH[G] = [...CLH[G], e2]; const x = d < 0 ? e.undo : e.redo, back = d < 0 ? e.redo : e.undo;
  const done = clsDo(() => { ok.forEach(w => { const p = by.get(w[0]); cuS(p, w[z]); touchH(p); }); if (rec) clsRecSet(dept, M); if (x) x(); return { undo: back }; }, true);
  toast(d > 0 ? '다시 했습니다.' : `${ok.length ? `${ok.length}명을 ` : ''}되돌렸습니다.${left ? ` ${left}명은 그 사이 다른 반으로 옮겨져 그대로 두었습니다.` : ''}`);
  if (!(await done)) { CLH[G] = CLH[G].filter(q => q !== e2); CLH[F].splice(at, 0, e); if (S.view === 'att' && attModeOf() === 'cls') drawCls(); }
}
document.addEventListener('keydown', e => { const k = e.key.toLowerCase(); if (e.defaultPrevented || !(e.ctrlKey || e.metaKey) || (k !== 'z' && k !== 'y') || S.view !== 'att' || attModeOf() !== 'cls' || EGG.on || !$('#modal').hidden || (e.target.matches && e.target.matches('input,textarea,select'))) return; e.preventDefault(); clsStep(k === 'y' || e.shiftKey ? 1 : -1); });

/* ───────── 옮기기 ───────── */
/* to = { g: 반 이름('' = 반 없음), r: 'l' 리더 | 's' 부리더, keep: 보관함으로 }. 리더 · 부리더를 서로의 칸에 놓으면 자리를 바꾸고, 다른 분이 있던 칸이면 그분은 목원으로.
   snap = 창을 열 때의 반: 그 사이 다른 분이 옮겼거나 제적된 학생은 건너뛴다(827) */
function clsPlace(ids, to, snap) {
  const dept = bk().dept, T = TERMS(dept), g = to.g || '', all = cuPs(dept), X = clsX(dept, all), gs = clsAll(dept), G = gs.find(x => x.n === g); bk().pick.clear();
  if (to.r && ids.length > 1) { drawCls(); return toast('리더 · 부리더 칸에는 한 명씩만 넣을 수 있습니다.', 'bad'); } if (g && !G) return clsGone();
  const role = new Map(); gs.forEach(x => { const R = clsRole(x, all.filter(p => cuG(p) === x.n)); if (R.L) role.set(R.L.id, 'l'); if (R.s) role.set(R.s.id, 's'); });
  const at = p => `${cuG(p)}|${role.get(p.id) || ''}|${X.keep.has(p.id) ? 1 : ''}`, want = `${g}|${to.r || ''}|${to.keep ? 1 : ''}`, free = ids.map(id => X.by.get(id)).filter(p => p && (!snap || cuG(p) === snap.get(p.id))), ps = free.filter(p => at(p) !== want);
  const miss = snap ? ids.length - free.length : 0, mt = miss ? ` ${miss}명은 그 사이 다른 분이 바꾸어 옮기지 않았습니다.` : ''; if (!ps.length) { drawCls(); return miss ? toast(mt.trim(), 'bad', 7000) : null; }
  const mv = new Set(ps.map(p => p.id)), was = gs.map(x => { const R = clsRole(x, all.filter(p => cuG(p) === x.n)); return { x, l: R.L ? R.L.id : '', s: R.s ? R.s.id : '' }; });
  clsDo(() => {
    let ch = false; const set = (x, k, p) => { ch = true; if (k === 'l') { x.l = p ? p.id : ''; x.t = p ? p.name : ''; } else x.s = p ? p.id : ''; };
    if (to.r) { const c = was.find(w => w.x === G), o = to.r === 'l' ? 's' : 'l', p = ps[0], cur = c[to.r]; if (cur && c[o] === p.id) set(G, o, X.by.get(cur)); else if (c[o] === p.id) set(G, o, null); was.forEach(w => { if (w !== c) ['l', 's'].forEach(k => { if (w[k] === p.id) set(w.x, k, null); }); }); set(G, to.r, p); }
    else was.forEach(w => ['l', 's'].forEach(k => { if (mv.has(w[k])) set(w.x, k, null); }));
    ps.forEach(p => { if ((cuG(p)) !== g) { cuS(p, g); touchH(p); } });
    const kp = new Set(X.keep), n0 = [...kp].join(); mv.forEach(id => { if (to.keep) kp.add(id); else kp.delete(id); }); if (ch || [...kp].join() !== n0) clsPut(dept, gs, { keep: [...kp] });
  });
  const e = clsDo.last, who = ps.length === 1 ? ps[0].name + '님을' : ps.length + '명을', back = () => { bkUndo = null; clsStep(-1, e); }; bkUndo = { fn: back };
  toastUndo(to.r ? `${ps[0].name}님을 ${g} ${to.r === 'l' ? '리더' : '부리더'}로 정했습니다.` : to.keep ? `${who} 보관함으로 옮겼습니다.` : `${who} ${g || T.cls + ' 없음'}(으)로 옮겼습니다.${mt}`, back);
}
/* 이름을 고른 순간의 반(29차 발견 845): 그 사이 다른 분이 옮긴 학생은 건너뛴다 */
const pickSnap = () => new Map([...bk().pick].map(id => [id, bk().pickG && bk().pickG.has(id) ? bk().pickG.get(id) : (p => (p ? cuG(p) : null))(IDX.person.get(id))]));
const clsMove = (ids, g, snap) => clsPlace(ids, { g }, snap);
/* 임원: 직분마다 한 분, 한 분은 한 직분 */
const CLS_MOVED = '그 사이 다른 분이 이 칸을 바꾸었습니다. 바뀐 화면을 보고 다시 해 주세요.';
async function clsPost(k, id, was) { const dept = bk().dept, r = clsRec(dept, cy()) || {}, po = Object.assign({}, r.posts), p = id && cuPs(dept).find(q => q.id === id); bk().pick.clear(); if (id && !p) { drawCls(); return toast('그 사이 이 부서 명단에서 빠진 분입니다. 정하지 않았습니다.', 'bad', 7000); } if (was != null && (po[k] || '') !== was) { drawCls(); return toast(CLS_MOVED, 'bad', 7000); } CLS_POSTS.forEach(x => { if (po[x] === id) delete po[x]; }); if (id) po[k] = id; else delete po[k]; if (await clsDo(() => clsPut(dept, clsAll(dept), { posts: po }))) toast(p ? `${k}: ${p.name}` : `${k}을(를) 비웠습니다.`); }
/* 끌기 시작할 때의 리더 · 부리더 · 임원 칸. 끄는 동안 그 칸이 바뀌었으면 덮지 않는다(887) */
const clsHold = () => { const dept = bk().dept, all = cuPs(dept), o = {}; clsAll(dept).forEach(x => { const R = clsRole(x, all.filter(p => cuG(p) === x.n)); o['l:' + x.n] = R.L ? R.L.id : R.txt || ''; o['s:' + x.n] = R.s ? R.s.id : ''; }); Object.entries((clsRec(dept, cy()) || {}).posts || {}).forEach(([k, id]) => { o['p:' + k] = id; }); return o; };
const clsDrop = (ids, z, snap) => { if (snap && snap.hold && /^[lsp]:/.test(z) && (snap.hold[z] || '') !== (clsHold()[z] || '')) { bk().pick.clear(); drawCls(); return toast(CLS_MOVED, 'bad', 7000); } const i = z.indexOf(':'), k = i < 0 ? z : z.slice(0, i), g = i < 0 ? '' : z.slice(i + 1); if (k === 'new') return ACT['b-cl-new']({ ids, snap }); if (k === 'k') return clsPlace(ids, { keep: true }, snap); if (k === 'p') return ids.length > 1 ? toast('임원 칸에는 한 명씩만 넣을 수 있습니다.', 'bad') : clsPost(g, ids[0]); return clsPlace(ids, k === 'g' ? { g } : { g, r: k }, snap); };
/* 빈 리더 · 부리더 · 임원 칸을 눌렀을 때: 한 명을 골라 두었으면 그분, 아니면 고르는 창(그 목장의 목원이 먼저) */
async function clsRolePick(r, g) {
  const b = bk(), dept = b.dept, T = TERMS(dept), t = r === 'p' ? g : `${g} ${r === 'l' ? '리더' : '부리더'}`; if (b.pick.size > 1) return toast('이 칸에는 한 명씩만 넣을 수 있습니다.', 'bad'); if (b.pick.size) return clsDrop([...b.pick], `${r}:${g}`, pickSnap());
  const ps = cuPs(dept).sort((x, y) => ko(x.name, y.name)), nm = nameOf(ps), snap = clsSnap(ps.map(p => p.id)), who = () => { if (r === 'p') return ((clsRec(dept, cy()) || {}).posts || {})[g] || ''; const x = clsAll(dept).find(q => q.n === g), R = x && clsRole(x, cuPs(dept).filter(p => cuG(p) === g)); return !x ? null : r === 'l' ? (R.L ? R.L.id : R.txt) : R.s ? R.s.id : ''; }, was = who(), box = (h, L) => (L.length ? `<h3>${esc(h)} <small>${L.length}명</small></h3><div class="cl-ps">${L.map(p => `<label class="cl-l"><input type="radio" name="cl-r" value="${p.id}"><span>${clsNm(nm, p, true)}</span></label>`).join('')}</div>` : '');
  const v = await ask(t, `<div class="cl-dlg">${r === 'p' ? '' : box(g, ps.filter(p => cuG(p) === g))}${box(r === 'p' ? T.stu : `다른 ${T.cls} · ${T.cls} 없음`, ps.filter(p => r === 'p' || cuG(p) !== g))}</div>${r === 'l' ? `<div class="form2"><label>명단에 없는 분이면 이름 <input id="cl-rt" class="f" autocomplete="off"></label></div>` : ''}`, [{ label: '정하기', cls: 'primary', val: () => { const i = $('#modal [name="cl-r"]:checked'), x = $('#cl-rt'); return x && x.value.trim() ? { t: x.value.trim() } : i ? { id: i.value } : null; } }, { label: '취소', cls: 'ghost', val: null }]); if (!v) return; if (who() !== was) { drawCls(); return toast(CLS_MOVED, 'bad', 7000); }
  if (v.t) { const x = clsAll(dept).find(q => q.n === g); return x ? clsLead(g, x.t, v.t) : clsGone(); } if (r === 'p') return clsPost(g, v.id, was); clsPlace([v.id], { g, r }, snap);
}
/* 카카오톡에 붙일 글 */
function clsText() { const C = clsRows(), po = CLS_POSTS.map(k => { const e = [...C.X.post].find(x => x[1] === k); return e && C.young ? `${k} ${C.nd(C.X.by.get(e[0]))}` : ''; }).filter(Boolean), no = C.gs.find(g => g.none); return `[${C.title}]\n${po.length ? po.join(' · ') + '\n' : ''}` + C.gs.filter(g => !g.none).map(g => `\n■ ${g.n}${g.L || g.t || g.s ? ` (${[g.L || g.t ? `${C.young ? '리더' : C.T.lead}: ${g.L ? C.nd(g.L) : g.t}` : '', g.s ? `부리더: ${C.nd(g.s)}` : ''].filter(Boolean).join(', ')})` : ''} ${g.ps.length}명\n${clsBySex(g.rest).map(x => `${x.k || '미정'}: ${x.ps.map(C.nm).join(', ')}`).join('\n') || '(아직 없음)'}${g.m ? `\n※ ${g.m}` : ''}`).join('\n') + `\n${no ? `\n(아직 ${C.T.cls}이 없는 분 ${no.ps.length}명)\n` : ''}`; }
Object.assign(ACT, {
  'b-cl-undo': () => clsStep(-1), 'b-cl-redo': () => clsStep(1), 'b-cl-keep': () => clsPlace([...bk().pick], { keep: true }, pickSnap()), 'b-cl-role': el => clsRolePick(el.dataset.r, el.dataset.g), 'b-cl-post-x': el => clsPost(el.dataset.k, ''),
  'b-cl-txt': el => { const x = clsAll(bk().dept).find(q => q.n === el.dataset.g); if (x) clsLead(x.n, x.t, ''); },
  'b-cl-sort': el => { bk().clsS = el.dataset.k; drawCls(); },
  'b-cl-card': async () => { const p = IDX.person.get([...bk().pick][0]); if (p) ACT['r-open']({ dataset: { hid: p.hid, mid: p.id } }); },
  'b-cl-memo': async () => { const dept = bk().dept, p = IDX.person.get([...bk().pick][0]); if (!p) return; const m0 = ((clsRec(dept, cy()) || {}).memo || {})[p.id] || '', v = await ask(`${p.name} — 편성 메모`, `<input id="cl-mm" class="f" style="width:100%" maxlength="60" value="${esc(m0)}" placeholder="예: 5월 입대" autocomplete="off" autofocus>`, [{ label: '저장', cls: 'primary', val: () => ({ v: $('#cl-mm').value.trim() }) }, { label: '취소', cls: 'ghost', val: null }]); if (!v || v.v === m0) return; if ((((clsRec(dept, cy()) || {}).memo || {})[p.id] || '') !== m0) { drawCls(); return toast('그 사이 다른 분이 이 메모를 고쳤습니다. 다시 열어 주세요.', 'bad', 7000); }
    const memo = Object.assign({}, (clsRec(dept, cy()) || {}).memo); if (v.v) memo[p.id] = v.v; else delete memo[p.id]; bk().pick.clear(); if (await clsDo(() => clsPut(dept, clsAll(dept), { memo }))) toast(`${p.name}님의 메모를 ${v.v ? '적었습니다' : '지웠습니다'}.`); },
  'b-cl-copy': async () => { if (!(await ask('글로 복사', `<textarea id="cl-tx" class="f" rows="14" style="width:100%">${esc(clsText())}</textarea>`, [{ label: '복사하기', cls: 'primary', val: () => { const t = $('#cl-tx'); t.select(); const old = () => document.execCommand('copy'); if (navigator.clipboard) navigator.clipboard.writeText(t.value).catch(() => {}); old(); return true; } }, { label: '닫기', cls: 'ghost', val: null }]))) return; toast('복사했습니다. 카카오톡에 붙여 넣으세요.'); },
  'b-cl-clear': async () => { const dept = bk().dept, T = TERMS(dept), n = cuPs(dept).filter(cuG).length; if (!(await confirmBox('배치를 비울까요?', `<p><b>${n}명</b>을 모두 "${T.cls} 없음"으로 옮기고 ${clsYoung(dept) ? '리더 · 부리더' : T.lead}도 비웁니다. ${T.cls} 이름은 그대로 둡니다.</p>`, '비우기', true))) return; bk().pick.clear();
    if (await clsDo(() => { const gs = clsAll(dept).map(x => ({ n: x.n, m: x.m })); cuPs(dept).forEach(p => { if (cuG(p)) { cuS(p, ''); touchH(p); } }); clsPut(dept, gs); })) { const e = clsDo.last, back = () => { bkUndo = null; clsStep(-1, e); }; bkUndo = { fn: back }; toastUndo(`${n}명의 배치를 비웠습니다.`, back); } },
  'b-egg': () => eggOpen(),
});

const CLS_DRAG = { on: false, late: false };
/* ───────── 끌어다 놓기: 마우스는 바로, 손가락은 꾹 누른 뒤(편성기의 방식 그대로) ───────── */
{ let D = null, T = null, eat = false, raf = 0; const zoneAt = (x, y) => { const e = document.elementFromPoint(x, y); return e && e.closest ? e.closest('#cl-box [data-drop]') : null; }, chipAt = e => (S.view === 'att' && e.target.closest ? e.target.closest('#cl-box .cl-p') : null);
  const stop = () => { if (T) { clearTimeout(T.t); T = null; } if (!D) return; if (D.gh) D.gh.remove(); $$('#cl-box .lift,#cl-box .drop').forEach(x => x.classList.remove('lift', 'drop')); document.body.classList.remove('cl-drag'); cancelAnimationFrame(raf); D = null; CLS_DRAG.on = false; if (CLS_DRAG.late) { CLS_DRAG.late = false; bookRefresh(); } };   // 끄는 동안 온 새 자료는 놓은 뒤에 그린다
  const start = () => { D.on = true; const k = bk().pick; D.ids = k.has(D.id) ? [...k] : [D.id]; D.snap = k.has(D.id) ? pickSnap() : clsSnap([D.id]); D.snap.hold = clsHold(); CLS_DRAG.on = true; const g = document.createElement('div'); g.className = 'cl-ghost'; g.innerHTML = D.el.outerHTML + (D.ids.length > 1 ? `<b>${D.ids.length}명</b>` : ''); g.firstChild.classList.remove('on', 'dim', 'hid'); document.body.appendChild(g); D.gh = g; D.ids.forEach(id => { const e = $(`#cl-box .cl-p[data-pid="${id}"]`); if (e) e.classList.add('lift'); }); document.body.classList.add('cl-drag');
    const sc = ['#att-sheet', '#att-page', '#main'].map(q => $(q)).find(x => x && x.scrollHeight > x.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(x).overflowY)), bar = $('.tabs'), low = getComputedStyle(bar).position === 'fixed' ? bar.getBoundingClientRect().top : innerHeight;
    const loop = () => { if (!D || !D.on) return; const r = sc ? sc.getBoundingClientRect() : { top: 0, bottom: innerHeight }, t = Math.max(r.top, 0) + 50, b = Math.min(r.bottom, low) - 50, d = D.y < t ? -Math.ceil((t - D.y) / 5) : D.y > b ? Math.ceil((D.y - b) / 5) : 0, v = Math.max(-16, Math.min(16, d)); if (v) { if (sc) sc.scrollTop += v; else window.scrollBy(0, v); hi(); } raf = requestAnimationFrame(loop); }; loop(); };
  const hi = () => { if (D.x1 == null) return; const x = D.x1, y = D.y; const z = zoneAt(x, y); $$('#cl-box .drop').forEach(e => { if (e !== z) e.classList.remove('drop'); }); if (z) z.classList.add('drop'); };
  const move = (x, y) => { D.x1 = x; D.y = y; D.gh.style.transform = `translate(${x - 18}px,${y - 18}px)`; hi(); };
  const drop = (x, y) => { const z = zoneAt(x, y), to = z && z.dataset.drop, ids = D.ids, sn = D.snap; stop(); if (to) clsDrop(ids, to, sn); };
  document.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') return; if (D) stop(); if (e.button !== 0) return; const c = chipAt(e); if (c) D = { id: c.dataset.pid, el: c, x: e.clientX, y: e.clientY, on: false }; });
  document.addEventListener('pointermove', e => { if (!D || e.pointerType === 'touch') return; if (!D.on) { if (Math.abs(e.clientX - D.x) + Math.abs(e.clientY - D.y) < 7) return; start(); } move(e.clientX, e.clientY); });
  document.addEventListener('pointerup', e => { if (!D || e.pointerType === 'touch') return; if (!D.on) { D = null; return; } eat = true; setTimeout(() => { eat = false; }, 0); drop(e.clientX, e.clientY); });
  document.addEventListener('pointercancel', e => { if (e.pointerType !== 'touch') stop(); }); window.addEventListener('blur', stop);
  window.addEventListener('click', e => { if (eat) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);   // 끌어다 놓은 뒤의 누름은 고르기가 아니다
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && D && D.on) { e.preventDefault(); stop(); } });
  document.addEventListener('touchstart', e => { if (T || D) stop(); if (e.touches.length !== 1) return; const c = chipAt(e); if (!c) return; const t = e.touches[0]; T = { x: t.clientX, y: t.clientY, t: setTimeout(() => { if (!T) return; T.t = 0; D = { id: c.dataset.pid, el: c, x: T.x, y: T.y, on: false }; start(); move(T.x, T.y); if (navigator.vibrate) navigator.vibrate(10); }, 300) }; }, { passive: true });
  document.addEventListener('touchmove', e => { if (!T) return; const t = e.touches[0]; if (T.t) { if (Math.abs(t.clientX - T.x) + Math.abs(t.clientY - T.y) > 10) { clearTimeout(T.t); T = null; } return; } e.preventDefault(); if (D && D.on) move(t.clientX, t.clientY); }, { passive: false });
  document.addEventListener('touchend', e => { if (!T) return; if (T.t) { clearTimeout(T.t); T = null; return; } const t = e.changedTouches[0]; T = null; e.preventDefault(); if (D && D.on) drop(t.clientX, t.clientY); }, { passive: false });
  document.addEventListener('touchcancel', stop); document.addEventListener('contextmenu', e => { if (T && chipAt(e)) e.preventDefault(); }); }

/* ───────── 인쇄 · 엑셀 ───────── */
/* 편성 화면에서는 편성표를 인쇄 · 엑셀로(고른 반이 숨어 있어 일부만 나오던 것 — 26차 발견 783) */
const clsRows = () => { const dept = bk().dept, T = TERMS(dept), young = clsYoung(dept), ps = cuPs(dept).sort(young ? (a, b) => (a.birth || '9').localeCompare(b.birth || '9') || ko(a.name, b.name) : (x, y) => ko(x.name, y.name)), of = g => ps.filter(p => cuG(p) === g), no = of(NOGRP), X = clsX(dept, ps), nm = nameOf(ps);
  return { nd: nm, dept, T, young, n: ps.length, nm: young ? p => (nm(p) === p.name && p.birth.slice(2, 4) ? `${p.name}(${p.birth.slice(2, 4)})` : nm(p)) : nm, X, title: young ? clsTitle(dept) : `${dept} ${T.cls} 편성표`, gs: [...clsAll(dept).map(g => { const m = of(g.n), R = young ? clsRole(g, m) : { L: null, s: null }; return { n: g.n, t: g.t, m: g.m, ps: m, L: R.L, s: R.s, rest: m.filter(p => p !== R.L && p !== R.s) }; }), ...(no.length ? [{ n: `${T.cls} 없음`, t: '', m: '', ps: no, rest: no, none: true }] : [])] }; };
function clsPrintHTML() {
  const C = clsRows(), note = C.gs.some(g => g.m), nm = p => esc(C.nm(p)), po = C.young ? CLS_POSTS.map(k => { const e = [...C.X.post].find(x => x[1] === k); return e ? `${k} ${esc(C.nd(C.X.by.get(e[0])))}` : ''; }).filter(Boolean).join(' · ') : '', list = g => (C.young ? clsBySex(g.rest).map(x => `<div>${x.k || '미정'}: ${x.ps.map(nm).join(' · ')}</div>`).join('') : g.ps.map(nm).join(' · ')), w = note ? '<col style="width:15%">' : '';
  return `<div class="bprint pedu"><h1 class="rt">${esc(DB.church)} ${esc(C.young ? `${C.dept} ${C.title}` : `${cy()}년 ${C.title}`)}</h1>${po ? `<p class="pnote">${po}</p>` : ''}<table class="clsp"><colgroup><col style="width:15%"><col style="width:14%">${C.young ? '<col style="width:14%">' : ''}<col>${w}<col style="width:9%"></colgroup><thead><tr><th>${C.T.cls}</th><th>${C.T.lead}</th>${C.young ? '<th>부리더</th>' : ''}<th>${C.T.stu}</th>${note ? '<th>비고</th>' : ''}<th>인원</th></tr></thead><tbody>${C.gs.map(g => `<tr><td class="c b">${esc(g.n)}</td><td class="c">${g.L ? nm(g.L) : esc(g.t)}</td>${C.young ? `<td class="c">${g.s ? nm(g.s) : ''}</td>` : ''}<td>${list(g)}</td>${note ? `<td>${esc(g.m)}</td>` : ''}<td class="c">${g.ps.length}</td></tr>`).join('')}</tbody><tfoot><tr><th colspan="${3 + (C.young ? 1 : 0) + (note ? 1 : 0)}">합계</th><th>${C.n}</th></tr></tfoot></table><p class="pnote">출력 ${today()}</p></div>`;
}
const clsSheet = C => [[C.T.cls, C.T.lead, ...(C.young ? ['맡은 일'] : []), '번호', '이름', '성별', '생년월일', ...(C.gs.some(g => g.m) ? ['비고'] : [])], ...C.gs.flatMap(g => [g.L, g.s, ...g.rest].filter(Boolean).map((p, i) => [g.n, g.L ? g.L.name : g.t, ...(C.young ? [[p === g.L ? '리더' : p === g.s ? '부리더' : '', C.X.post.get(p.id)].filter(Boolean).join(' · ')] : []), i + 1, p.name, p.sex, p.birth || '', ...(C.gs.some(x => x.m) ? [g.m] : [])]))];

/* ───────── 이스터에그: 목장 편성기(egg/) — 청년부만 ─────────
   2026-12-23 교역자: "청년부 목장 편성은 이스터에그로 html을 넣어보세요. 픽셀스타일 그대로, 드래그앤드롭 경험 그대로. 청년부만. 이스터에그 진입 경로를 열어두세요."
   들어가는 길: 청년부 → 출석부 → 목장 편성의 맨 아래 줄 오른쪽 끝에 있는 양 한 마리. 따로 열리는 창(iframe)이고 자료는 갖고 있지 않다 — 아래 다리(MokEgg)로 교적부의 편성을 읽고 쓴다 */
const EGG = { on: false, self: false, el: null };
const EGG_SHEEP = (() => { const A = ['..............', '....oo..oo....', '..ooWWooWWoo..', '.oWWWWWWWWWWo.', 'oWWWWWWWWWWWWo', 'oWWWooooooWWWo', 'oWooFFFFFFooWo', 'ooEEFoFFoFEEoo', 'oWooFFFFFFooWo', 'oWWoFFNNFFoWWo', 'oWWWoFFFFoWWWo', '.oWWWooooWWWo.', '.oWwWWWWWWwWo.', '..oowwwwwwoo..', '...oLo..oLo...', '...ooo..ooo...'], C = { o: '#3a2a1e', W: '#fff', w: '#d9deee', F: '#ffe3c4', E: '#f3bf95', N: '#e58f9c', L: '#5a4636' }; return `<svg viewBox="0 0 14 16" width="21" height="24" shape-rendering="crispEdges" aria-hidden="true">${A.map((r, y) => [...r].map((c, x) => (C[c] ? `<rect x="${x}" y="${y}" width="1" height="1" fill="${C[c]}"/>` : '')).join('')).join('')}</svg>`; })();
function eggOpen() {
  const dept = bk().dept; if (EGG.on || S.side !== 'e' || !clsYoung(dept)) return; bk().pick.clear(); attUndoOff(); const f = document.createElement('iframe'); f.id = 'egg'; f.title = '목장 편성기'; f.src = `egg/index.html?v=${(/v=(\d+)/.exec(($('script[src*="js/cls.js"]') || {}).src || '') || [])[1] || ''}`; $('#app').appendChild(f); Object.assign(EGG, { on: true, el: f }); document.body.classList.add('egg-on'); f.addEventListener('load', () => { try { f.contentWindow.focus(); } catch (e) { /* 닫힌 뒤 */ } });
}
function eggClose() { if (!EGG.on) return; EGG.el.remove(); Object.assign(EGG, { on: false, el: null, cb: null }); document.body.classList.remove('egg-on'); if (S.view === 'att' && $('#att-table') && DB) { drawAtt(); const t = $('.egg-in'); if (t) t.focus({ preventScroll: true }); } }
const eggSync = () => { if (EGG.cb) EGG.cb(); };
window.MokEgg = {
  on: cb => { EGG.cb = cb; }, close: () => eggClose(), seen: () => lockSeen(),
  get() {
    const dept = bk().dept, ps = cuPs(dept).sort((a, b) => ko(a.name, b.name)), X = clsX(dept, ps), role = new Map(), gs = clsAll(dept).map(g => { const R = clsRole(g, ps.filter(p => cuG(p) === g.n)); if (R.L) role.set(R.L.id, 'l'); if (R.s) role.set(R.s.id, 's'); return { name: g.n, note: g.m, txt: R.txt }; });
    return { title: clsTitle(dept), groups: gs, people: ps.map(p => ({ id: p.id, name: p.name, year: String(p.birth || '').slice(2, 4), sex: p.sex === '남' ? 'M' : p.sex === '여' ? 'F' : '', isNew: clsNew(p), keep: X.keep.has(p.id), memo: X.memo[p.id] || '', post: X.post.get(p.id) || '', group: cuG(p), role: role.get(p.id) || '' })) };
  },
  /* n = { title, groups: [{ was, n, m, l, s, t }], move: [{ id, from, to }], sex: [{ id, from, to }], keep, posts, memo } — 바뀐 것만. 그 사이 다른 분이 옮긴 분은 그대로 둔다 */
  put(n) {
    const dept = bk().dept; if (!EGG.on || !clsYoung(dept)) return Promise.resolve(false); const SX = { M: '남', F: '여', '': '' }, P = id => { const p = IDX.person.get(id); return p && !p.shadow && p.status === '재적' && ((cy() > YEAR() && yrMove(p, cy())) || p.dept) === dept ? p : null; }, ren = n.groups.filter(g => g.was && g.was !== g.n);
    EGG.self = true; try { return clsDo(() => {
      const mv = [], reps = []; n.move.forEach(m => { const p = P(m.id); if (p && (cuG(p)) === m.from) { cuS(p, m.to); touchH(p); mv.push(p); } }); const sx = n.sex.filter(m => { const p = P(m.id); return p && (p.sex || '') === SX[m.from]; }), sex = k => sx.forEach(m => { const p = P(m.id); if (p) { p.sex = SX[m[k]]; touchH(p); } }); sex('to');
      if (cy() === uYear()) ren.forEach(g => DB.reports.forEach(r => { if (r.kind === 'sun' && r.dept === dept && r.tch && r.date >= addDays(today(), -RECENT) && r.tch[g.was] && !r.tch[g.n]) { r.tch[g.n] = r.tch[g.was]; reps.push([r.id, g.was, g.n]); } }));
const L = (q, gs) => ({ gs: gs.map(g => { const p = g.l && P(g.l); return Object.assign({ n: g.n, t: p ? p.name : g.t || '' }, g.l && { l: g.l }, g.s && { s: g.s }, g.m && { m: g.m }); }), title: q.title === `${cy()}년 목장 편성표` ? '' : q.title, keep: q.keep, posts: q.posts, memo: q.memo });
      const c0 = clsRec(dept, cy()) || {}, M = recMerge(L(n.base, n.base.groups), L(n, n.groups), { gs: clsAll(dept), title: c0.title || '', keep: c0.keep, posts: c0.posts, memo: c0.memo }); clsPut(dept, M.gs, { title: M.title || '', keep: M.keep || [], posts: M.posts || {}, memo: M.memo || {} });
      const rt = v => reps.forEach(([id, a, z]) => { const r = DB.reports.find(x => x.id === id); if (!r || !r.tch) return; if (v) r.tch[z] = r.tch[a]; else delete r.tch[z]; }); return { undo: () => { sex('from'); rt(false); }, redo: () => { sex('to'); rt(true); } };
    }); } finally { EGG.self = false; }
  },
};
