'use strict';
/* ── 출석부 · 주일 보고서 · 목장 보고서 (2026-12-19 교역자: "견본은 직접 사용할 수 있도록 체험판 앱에 넣어보세요") ──
   지금은 체험판에서만 켠다(BOOKS). 서버 저장 · 부서 계정의 범위 · 규칙은 체험판에서 써 보고 확정한 뒤에 붙인다.
   · 출석부 = 예배 출석. 목장(반)별로 묶는다 — 교적 카드의 목장 칸(장년부는 목장, 교육부는 목장/반)을 그대로 읽으므로 카드에서 목장을 편성하면 출석부도 따라 바뀐다.
       DB.att = [{ id: '소속|주일 날짜', dept, date, m: { 사람 id: 1(출석) | 0(결석) } }]
   · 보고서 DB.reports = [{ id, kind: 'sun'(교육부 주일 보고서) | 'mok'(장년부 목장 보고서), … }]
       주일 보고서의 출석 현황 · 반별 출석 · 장기결석자는 출석부에서 셈해 저장할 때 함께 적어 둔다(auto — 나중에 명단이 바뀌어도 낸 보고서는 그대로).
       목장 보고서의 기도제목은 그분 카드의 기도제목 칸 첫 줄에 "[목장 26.12.17] …"로 넣는다(가장 최근 보고서 것 하나 · 연도를 함께). */
const BOOKS = DEMO;
/* 2026-12-19 교역자: "장년부에서 출석부와 목장보고서 항목은 지웁니다(서버에는 둡니다). 교육부는 둡니다."
   → 장년부 쪽에서는 출석부 · 보고서 탭을 보이지 않는다. 코드(장년부 예배 출석부 · 목장 보고서 · 기도제목 ↔ 카드)와 시험은 그대로 둔다.
     체험판 주소에 &books=all 을 붙이면 장년부 쪽도 켜진다(시험이 그렇게 연다). 다시 살릴 때는 아래 한 줄을 BOOKS 로 바꾸면 된다. */
const BOOKS_ADULT = BOOKS && new URLSearchParams(location.search).get('books') === 'all';
const bookOn = () => BOOKS && (S.side === 'e' || BOOKS_ADULT);   // 지금 보는 쪽에서 출석부 · 보고서를 쓰는가
/* 탭: 서버 화면에는 아예 없고(hidden), 체험판의 장년부 쪽에서는 자리만 남기고 보이지 않게(off) — 두 탭은 맨 끝에 있어 쪽을 바꿔도 다른 탭이 움직이지 않는다 */
function bookTabs() {
  ['att', 'rep'].forEach(v => { const t = document.querySelector(`.tab[data-view="${v}"]`); if (!t) return; const off = BOOKS && !bookOn(); t.hidden = !BOOKS; t.classList.toggle('off', off); t.disabled = off; t.setAttribute('aria-hidden', off ? 'true' : 'false'); });
  const w = document.getElementById('tab-rep-w'); if (w) w.textContent = S.side === 'e' || !BOOKS_ADULT ? '주일 ' : '목장 ';
}
const BOOKS_KEY = 'cbcs-gyojeok-demo-books';   // 이 브라우저의 체험 자료에 견본을 넣은 적이 있다(모두 지우기 · 백업으로 바꾸기 뒤에 견본이 다시 끼어들지 않게)
const bookSeeded = () => { try { return !!localStorage.getItem(BOOKS_KEY); } catch (e) { return true; } };
const NOGRP = '';   // 목장(반)이 비어 있는 분의 묶음
const sundaysIn = (y, m) => { const out = [], d = new Date(y, m - 1, 1); d.setDate(1 + (7 - d.getDay()) % 7); for (; d.getMonth() === m - 1; d.setDate(d.getDate() + 7)) out.push(iso(d)); return out; };
const dateOf = s => new Date(s + 'T00:00:00');
const DOW = ['일', '월', '화', '수', '목', '금', '토'];
const addDays = (s, n) => { const d = dateOf(s); d.setDate(d.getDate() + n); return iso(d); };
const lastSunday = s => { const d = dateOf(s || today()); d.setDate(d.getDate() - d.getDay()); return iso(d); };
const weekNo = s => { const d = dateOf(s), f = new Date(d.getFullYear(), 0, 1); f.setDate(1 + (7 - f.getDay()) % 7); return 1 + Math.round((d - f) / 6048e5); };   // 그해 첫 주일이 1주
const md = s => (s ? `${+s.slice(5, 7)}/${+s.slice(8, 10)}` : '');
const ymdDot = s => (s ? `${s.slice(2, 4)}.${+s.slice(5, 7)}.${+s.slice(8, 10)}` : '');   // 26.12.17 — 해가 바뀐 뒤에도 헷갈리지 않게 연도를 함께
const weekText = s => `${+s.slice(0, 4)}년 ${weekNo(s)}주차 (${md(s)} 주일)`;
const atText = t => { const d = new Date(t); return t && !isNaN(d) ? `${String(d.getFullYear()).slice(2)}.${d.getMonth() + 1}.${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}` : ''; };   // 저장된 시각 → 이 컴퓨터의 날짜 · 시각 "26.12.27 14:20"(글자를 잘라 쓰면 오전 9시 전에는 하루 전 — 1월 1일에는 지난해 — 로 보인다. 해가 바뀐 뒤에도 헷갈리지 않게 연도를 함께 — 16차 발견 434)
const byNew = (a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : String(a.upAt || '') < String(b.upAt || '') ? 1 : String(a.upAt || '') > String(b.upAt || '') ? -1 : 0);   // 최근 날짜가 위, 같은 날이면 나중에 저장한 것이 위(16차 발견 428)
const dowOf = s => { const d = dateOf(s); return isNaN(d) ? '' : `(${DOW[d.getDay()]})`; };   // 날짜 칸을 비운 채 다시 그려도 "(undefined)"가 보이지 않게(16차 발견 432)
const TERMS = dept => (/청년/.test(dept || '') ? { cls: '목장', lead: '목장리더', stu: '목원' } : { cls: '반', lead: '담임교사', stu: '학생' });   // 교육부 주일 보고서 공통 양식과 같은 말: 청년부는 목장 · 목장리더 · 목원
const BK_GONE = '\u0000gone';   // 지금은 이 명단에 없는 분(다른 부서로 옮김 · 제적 …) — 지난 출석은 그대로 보인다
const RECENT = 28;   // 이 날수 안의 주일은 "요즘"으로 본다(명단이 그때와 거의 같다)
const bkDepts = () => (ME.all ? DB.lists.depts.filter(d => d !== ADULT) : ME.depts);
const bkDept = () => (S.side === 'a' ? ADULT : bk().dept);
const bkPeople = dept => DB.people.filter(p => !p.shadow && p.status === '재적' && (dept === ADULT ? !isSchool(p) : p.dept === dept));
const bkGroups = ps => { const g = [...new Set(ps.map(mokOf))].sort(ko); return g.includes(NOGRP) ? [...g.filter(Boolean), NOGRP] : g; };   // 목장(반) 이름 차례, 비어 있는 묶음은 맨 끝
const grpName = (g, dept) => (g === BK_GONE ? '지금은 이 명단에 없는 분' : g || `${dept === ADULT || S.side === 'a' ? '목장' : TERMS(dept || bkDept()).cls} 없음`);
function bk() {
  if (!S.bk) S.bk = { ym: today().slice(0, 7), dept: '', grp: '', sun: { id: null, date: '', year: 0, ed: false, d: null, dirty: false }, mok: { mok: '', id: null, ed: false, d: null, dirty: false } };
  const ds = bkDepts(); if (!ds.includes(S.bk.dept)) S.bk.dept = ds[0] || ''; return S.bk;
}
const bkMe = () => (DEMO ? '체험하는 나' : ME.name || ME.label || '');

/* ───────── 출석부 ───────── */
const attId = (dept, date) => `${dept}|${date}`;
const attDocs = dept => DB.att.filter(d => d.dept === dept).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
const attClean = d => { if (d && !Object.keys(d.m).length) DB.att = DB.att.filter(x => x !== d); };   // 적힌 것이 하나도 없는 주는 남기지 않는다("적지 않은 주"와 같게)
/* 그 주 출석 표시의 지문 — 낸 보고서 뒤에 출석부가 바뀌었는지 볼 때 쓴다(사람 · 표시가 같으면 같은 값) */
const attSig = m => { const ks = Object.keys(m).sort(), s = ks.map(k => `${k}:${m[k]}`).join(','); let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return `${ks.length}.${(h >>> 0).toString(36)}`; };
function attDoc(dept, date, make) { let d = DB.att.find(x => x.id === attId(dept, date)); if (!d && make) { d = { id: attId(dept, date), dept, date, m: {} }; DB.att.push(d); } return d; }
/* 이어서 빠진 주 수와 마지막으로 나온 날(upto까지). 적지 않은 주는 세지 않고 건너뛴다 */
function attStreak(docs, pid, upto) { let n = 0, last = ''; for (let i = docs.length - 1; i >= 0; i--) { const d = docs[i]; if (upto && d.date > upto) continue; const v = d.m[pid]; if (v === 1) { last = d.date; break; } if (v === 0) n++; } return { n, last }; }
function attModel() {
  const b = bk(), dept = bkDept(), [y, m] = b.ym.split('-').map(Number), suns = sundaysIn(y, m), td = today(), all = bkPeople(dept), groups = bkGroups(all);
  if (b.grp !== '*' && b.grp && !groups.includes(b.grp)) b.grp = '';
  const pick = b.grp === '*' ? NOGRP : b.grp, shown = b.grp ? groups.filter(g => g === pick) : groups, docs = attDocs(dept), yd = docs.filter(d => d.date.slice(0, 4) === String(y) && d.date <= td), byDate = new Map(docs.map(d => [d.date, d]));
  const asof = suns.filter(s => s <= td).pop() || (suns[0] > td ? td : suns[suns.length - 1]);   // 연속 결석을 세는 기준 날: 보는 달의 마지막(지난) 주일
  const row = p => { const marks = suns.map(s => (byDate.get(s) ? byDate.get(s).m[p.id] : undefined)), rec = marks.filter(v => v != null).length, here = marks.filter(v => v === 1).length, yr = yd.filter(d => d.m[p.id] != null), st = attStreak(docs, p.id, asof);
    return { p, marks, month: rec ? `${here}/${rec}` : '', year: yr.length ? `${yr.filter(d => d.m[p.id] === 1).length}/${yr.length}` : '', streak: st.n }; };
  const rows = shown.map(g => ({ g, ps: all.filter(p => mokOf(p) === g).sort((a, c) => ko(a.name, c.name)).map(row) }));
  /* 해가 바뀌어 진급하거나 제적된 분: 그 달에 출석이 적혀 있으면 맨 끝 묶음에 그대로 보인다(지난 달의 합계가 달라지지 않게) */
  const cur = new Set(all.map(p => p.id)), left = b.grp ? [] : [...new Set(suns.flatMap(s => (byDate.get(s) ? Object.keys(byDate.get(s).m) : [])))].filter(id => !cur.has(id)).map(id => IDX.person.get(id)).filter(p => p && !p.shadow).sort((a, c) => ko(a.name, c.name));
  if (left.length) rows.push({ g: BK_GONE, ps: left.map(row) });
  const ps = rows.flatMap(r => r.ps);
  return { b, dept, y, m, suns, td, all, groups, rows, ps, left: left.length, tot: suns.map((s, i) => (ps.some(r => r.marks[i] != null) ? ps.filter(r => r.marks[i] === 1).length : null)) };
}
const attMark = v => (v === 1 ? '○' : v === 0 ? '×' : '');
const attMemo = (g, r) => (g.g === BK_GONE ? (r.p.status !== '재적' ? r.p.status : `→ ${isSchool(r.p) ? r.p.dept : ADULT}`) : r.streak >= 2 ? `${r.streak}주 연속 결석` : '');   // 지금은 명단에 없는 분: 어디로 갔는지(셋째 칸은 다른 줄과 같이 성별 · 직분 — 16차)
function attTableHTML(M, print) {
  const third = M.dept === ADULT ? '직분' : '성별', W = [5, 14, 9, 9, 9, 9, 9, 9, 8, 9, 10], slots = [0, 1, 2, 3, 4];
  const head = slots.map(i => { const s = M.suns[i]; return !s ? '<th class="fut"></th>' : s > M.td || print ? `<th class="${s > M.td ? 'fut' : ''}">${md(s)}</th>` : `<th><button type="button" class="att-h" data-act="b-fill" data-date="${s}" title="이 주의 빈 칸을 모두 출석으로 — 빠진 분만 눌러 바꿉니다" aria-label="${md(s)} 빈 칸을 모두 출석으로 적기">${md(s)}</button></th>`; }).join('');
  let no = 0;
  const body = M.rows.map(g => `<tr class="grp"><th colspan="3" scope="colgroup">${esc(grpName(g.g, M.dept))} <small>${g.ps.length}명</small></th>${slots.map(i => `<td>${M.suns[i] && g.ps.some(r => r.marks[i] != null) ? g.ps.filter(r => r.marks[i] === 1).length : ''}</td>`).join('')}<td></td><td></td><td></td></tr>` +
    g.ps.map(r => `<tr><td>${++no}</td><td class="l">${print ? esc(r.p.name) : `<button class="lk" data-act="r-open" data-hid="${r.p.hid}" data-mid="${r.p.id}">${esc(r.p.name)}</button>`}</td><td>${esc(M.dept === ADULT ? officeKind(r.p.office) : r.p.sex)}</td>${slots.map(i => { const s = M.suns[i], v = r.marks[i];
      return !s || s > M.td ? '<td class="fut"></td>' : print ? `<td>${attMark(v)}</td>` : `<td class="ac"><button type="button" class="att-c${v === 0 ? ' off' : ''}" data-act="b-att" data-pid="${r.p.id}" data-date="${s}" aria-label="${esc(r.p.name)} ${md(s)} ${v === 1 ? '출석' : v === 0 ? '결석' : '아직 안 적음'}">${attMark(v)}</button></td>`; }).join('')}<td>${r.month}</td><td>${r.year}</td><td class="memo l">${esc(attMemo(g, r))}</td></tr>`).join('')).join('');
  return `<colgroup>${W.map(w => `<col style="width:${w}%">`).join('')}</colgroup><thead><tr><th>번호</th><th>이름</th><th>${third}</th>${head}<th>이달</th><th>${M.y}년</th><th>메모</th></tr></thead>
    <tbody>${body}</tbody><tfoot><tr><th colspan="3">출석 / ${M.ps.length}명</th>${slots.map(i => `<td>${M.tot[i] == null ? '' : M.tot[i]}</td>`).join('')}<td></td><td></td><td></td></tr></tfoot>`;
}
function renderAtt() {
  const b = bk(), ds = bkDepts();
  $('#main').innerHTML = `<div class="page fixed" id="att-page">
    <header class="page-head"><h1>${S.side === 'a' ? '예배 출석부' : '출석부'}</h1>${S.side === 'e' && ds.length > 1 ? `<select class="bk-sel" data-bksel="dept" aria-label="부서">${ds.map(d => `<option${d === b.dept ? ' selected' : ''}>${esc(d)}</option>`).join('')}</select>` : S.side === 'e' ? `<b class="bk-dept">${esc(b.dept)}</b>` : ''}
      <span class="att-nav"><button type="button" class="btn sm" data-act="b-mon" data-d="-1" aria-label="이전 달">◀</button><b id="att-ym"></b><button type="button" class="btn sm" data-act="b-mon" data-d="1" aria-label="다음 달">▶</button><button type="button" class="btn sm" data-act="b-mon" data-d="0">이번 달</button></span>
      <span class="sp"></span><button class="btn" data-act="b-att-print">인쇄</button><button class="btn primary" data-act="b-att-xlsx">엑셀로 받기</button></header>
    <div class="chips-row" id="att-grps"></div>
    <p class="bk-hint">날짜를 누르면 그 주의 빈 칸을 모두 ○ 로 적습니다. 칸은 누를 때마다 ○ → × → 빈칸. 목장은 교적 카드에서 바꾸면 여기도 바뀝니다.</p>
    <div class="sheet-wrap"><div class="sheet" id="att-sheet"><table class="roster attb" id="att-table"></table></div></div>
    <div class="r-foot" id="att-foot"></div></div>`;
  drawAtt();
}
function drawAtt(focus) {
  const M = attModel(), b = M.b, sh = $('#att-sheet'), top = sh ? sh.scrollTop : 0;
  $('#att-ym').textContent = `${M.y}년 ${M.m}월`;
  $('#att-grps').innerHTML = `<button class="chip ${b.grp ? '' : 'on'}" data-act="b-grp" data-g="">전체 <small>${M.all.length}</small></button>` + M.groups.map(g => `<button class="chip ${(g ? b.grp === g : b.grp === '*') ? 'on' : ''}" data-act="b-grp" data-g="${esc(g || '*')}">${esc(grpName(g, M.dept))} <small>${M.all.filter(p => mokOf(p) === g).length}</small></button>`).join('');
  $('#att-table').innerHTML = attTableHTML(M, false); sh.scrollTop = top;
  $('#att-foot').innerHTML = M.ps.length ? `<b>${M.ps.length - M.left}명</b> · ${M.rows.length - (M.left ? 1 : 0)}개 ${M.dept === ADULT ? '목장' : TERMS(M.dept).cls}${M.left ? ` · 지금은 명단에 없는 분 ${M.left}명` : ''} · ○ 출석 · × 결석 · 빈칸은 아직 적지 않은 주 · ${M.y}년 = 그해에 나온 주 / 적은 주` : `재적 교인이 없습니다. 교적 카드에서 ${S.side === 'a' ? '장년부' : esc(b.dept)} 카드를 먼저 적어 주세요.`;
  if (focus) { const t = $(`#att-table [data-act="${focus.act}"][data-date="${focus.date}"]${focus.pid ? `[data-pid="${focus.pid}"]` : ''}`); if (t) t.focus({ preventScroll: true }); }
}
/* 날짜 단추를 잘못 눌렀을 때: 알림의 "되돌리기"(또는 Ctrl+Z)로 방금 채운 칸만 다시 비운다. 확인 창은 늘리지 않는다(16차 발견 429) */
let bkUndo = null;
function toastUndo(msg, fn) { toast(msg, '', 8000); const t = $('#toast'), b = document.createElement('button'); b.type = 'button'; b.className = 'toast-b'; b.textContent = '되돌리기'; b.addEventListener('click', () => { t.className = ''; b.remove(); fn(); }); t.classList.add('act'); t.append(b); setTimeout(() => { if (b.isConnected) { b.remove(); if (bkUndo && bkUndo.b === b) bkUndo = null; } }, 8000); if (bkUndo) bkUndo.b = b; }
function attUndoOff() { if (!bkUndo) return; bkUndo = null; const t = $('#toast'); if (t.classList.contains('act')) { t.className = ''; t.textContent = ''; } }   // 칸을 고치기 시작하면 되돌리기는 거둔다
function attUndo() { const u = bkUndo; bkUndo = null; if (!u) return; const d = attDoc(u.dept, u.date); if (!d) return; u.ids.forEach(id => { delete d.m[id]; }); attClean(d); commit(); if (S.view === 'att') drawAtt({ act: 'b-fill', date: u.date }); toast(`${md(u.date)} — 방금 적은 ${u.ids.length}명을 다시 비웠습니다.`); }
function attPrintHTML() {
  const M = attModel();
  return `<div class="bprint${S.side === 'e' ? ' pedu' : ''}"><h1 class="rt">${esc(DB.church)} ${esc(M.dept)} ${S.side === 'a' ? '예배 ' : ''}출석부 — ${M.y}년 ${M.m}월</h1><table class="attp">${attTableHTML(M, true)}</table><p class="pnote">○ 출석 · × 결석 · 출력 ${today()}</p></div>`;
}
Object.assign(ACT, {
  'b-mon': el => { const b = bk(), n = +el.dataset.d; if (!n) b.ym = today().slice(0, 7); else { const d = new Date(+b.ym.slice(0, 4), +b.ym.slice(5, 7) - 1 + n, 1); b.ym = iso(d).slice(0, 7); } drawAtt(); },
  'b-grp': el => { bk().grp = el.dataset.g; drawAtt(); },
  'b-att': el => { const p = IDX.person.get(el.dataset.pid); if (!p) return; const d = attDoc(bkDept(), el.dataset.date, true), v = d.m[p.id]; attUndoOff();
    if (v === 1) d.m[p.id] = 0; else if (v === 0) delete d.m[p.id]; else d.m[p.id] = 1;   // ○ → × → 빈칸(잘못 적은 주를 지울 수 있게 — 16차 발견 429)
    attClean(d); commit(); drawAtt({ act: 'b-att', date: el.dataset.date, pid: p.id }); },
  'b-fill': el => { const M = attModel(), date = el.dataset.date, d = attDoc(M.dept, date, true), blank = M.rows.filter(g => g.g !== BK_GONE).flatMap(g => g.ps).filter(r => d.m[r.p.id] == null).map(r => r.p.id);   // 지금 명단의 분만 — 옮긴 · 제적된 분은 채우지 않는다(16차 발견 425)
    if (!blank.length) { attClean(d); return toast(`${md(date)}은 이미 모두 적었습니다. 바꿀 분만 눌러 주세요.`); }
    blank.forEach(id => { d.m[id] = 1; }); commit(); drawAtt({ act: 'b-fill', date }); bkUndo = { dept: M.dept, date, ids: blank };
    toastUndo(`${md(date)} — 빈 칸 ${blank.length}명을 출석으로 적었습니다.`, attUndo); },
  'b-att-print': () => { const M = attModel(); bkPrint(attPrintHTML(), true, `${M.y}-${pad(M.m)} ${M.dept} 출석부`); },
  'b-att-xlsx': () => { const M = attModel(); if (!M.ps.length) return toast('받을 출석부가 없습니다.', 'bad');
    saveSheet(`${M.dept} 출석부 ${M.y}-${pad(M.m)}`, [[M.dept === ADULT ? '목장' : TERMS(M.dept).cls, '번호', '이름', M.dept === ADULT ? '직분' : '성별', ...M.suns.map(md), '이달', `${M.y}년`, '메모'], ...M.rows.flatMap(g => g.ps.map((r, i) => [grpName(g.g, M.dept), i + 1, r.p.name, M.dept === ADULT ? officeKind(r.p.office) : r.p.sex, ...r.marks.map(attMark), r.month, r.year, attMemo(g, r)]))]); },
});

/* ───────── 보고서 공통 ───────── */
const bkGet = (o, path) => path.split('|').reduce((x, k) => (x == null ? x : x[k]), o);
function bkSet(o, path, v) { const ks = path.split('|'); let x = o; ks.slice(0, -1).forEach((k, i) => { if (x[k] == null || typeof x[k] !== 'object') x[k] = /^\d+$/.test(ks[i + 1]) ? [] : {}; x = x[k]; }); x[ks[ks.length - 1]] = v; }
/* 보고서의 칸: 볼 때는 글, 고칠 때는 적는 칸. 칸의 크기는 같다 */
function bkF(r, ed, path, o = {}) {
  const raw = bkGet(r, path), v = raw == null ? '' : String(raw), cls = (o.tall ? ` tall${o.tall > 1 ? o.tall : ''}` : '') + (o.num ? ' n' : '');
  if (!ed) return `<div class="bv${cls}">${esc(v)}</div>`;
  return `<textarea class="bf${cls}" data-bk="${esc(path)}" rows="1" aria-label="${esc(o.label || '')}"${o.num ? ' inputmode="numeric"' : ''}${o.ph ? ` placeholder="${esc(o.ph)}"` : ''}>${esc(v)}</textarea>`;
}
/* 적는 칸의 높이를 내용에 맞춘다 — 볼 때의 칸(.bv)과 같은 높이가 된다 */
function bkGrow(ts) { ts = ts || $$('#bk-main textarea.bf'); ts.forEach(t => { t.style.height = 'auto'; }); const hs = ts.map(t => t.scrollHeight); ts.forEach((t, i) => { t.style.height = hs[i] + 'px'; }); }
const bkAdd = (ed, k) => `<div class="b-add">${ed ? `<button type="button" class="btn sm" data-act="b-row" data-k="${k}" data-d="1">+ 줄</button><button type="button" class="btn sm" data-act="b-row" data-k="${k}" data-d="-1">− 줄</button>` : ''}</div>`;
const repCur = () => (S.side === 'e' ? bk().sun : bk().mok);
const repOf = id => DB.reports.find(r => r.id === id) || null;
function repFrame(list, ttl, btns, hint, sheet) {
  $('#main').innerHTML = `<div class="bk-wrap"><aside class="bk-list" id="bk-list" aria-label="보고서 목록">${list}</aside>
    <section class="bk-main" id="bk-main"><div class="bk-bar"><div class="bk-ttl">${ttl}</div><div class="bk-btns">${btns}</div></div><p class="bk-hint">${hint}</p><div class="bk-sheets">${sheet}</div></section></div>`;
  bkGrow();
}
const bkRow = (act, attrs, a, b2, on, cls) => `<button type="button" class="bk-row${on ? ' on' : ''}${cls ? ' ' + cls : ''}" data-act="${act}" ${attrs}><span>${a}</span><span class="st">${b2}</span></button>`;
const bkEmpty = (t, btn) => `<div class="bk-none"><p>${t}</p>${btn || ''}</div>`;
async function bookGuard() {   // 적던 보고서가 있으면 묻는다(다른 화면 · 다른 보고서로 가기 전에)
  if (!BOOKS || !S.bk) return true; const c = S.view === 'rep' ? repCur() : null; if (!c || !c.ed) return true;
  if (!c.dirty) { c.ed = false; c.d = null; return true; }
  const a = await ask('저장하지 않은 보고서가 있습니다', '<p>적던 보고서를 어떻게 할까요?</p>', [{ label: '저장', cls: 'primary', val: 'save' }, { label: '버리기', val: 'drop' }, { label: '계속 적기', cls: 'ghost', val: null }]);
  if (a === 'save') return repSave(); if (a === 'drop') { c.ed = false; c.d = null; c.dirty = false; return true; } return false;
}
function repSave() { return S.side === 'e' ? sunSave() : mokSave(); }
function renderRep() { if (S.side === 'e') renderSun(); else renderMok(); }
function repKeep(fn) { const m = $('#bk-main'), t = m ? m.scrollTop : 0; fn(); const n = $('#bk-main'); if (n) n.scrollTop = t; }

/* ───────── 주일 보고서(교육부) ───────── */
const sunId = (dept, date) => `sun|${dept}|${date}`;   // 부서 · 주일마다 하나 — 서버에 붙였을 때 두 사람이 같은 주 보고서를 따로 만들지 않게(16차)
const SUN0 = () => ({ id: uid(), kind: 'sun', dept: '', date: '', writer: '', mc: '', pray: '', text: '', title: '', preacher: '', notice: '', g: ['', '', '', ''], newc: [{}], care: [{}], tch: {}, why: {}, lng: {}, lngx: [],
  tr: '', ta: '', tb: '', tin: '', tout: '', act: '', meet: '', note: '', sch: [['', '', ''], ['', '', ''], ['', '', ''], ['', '', ''], ['', '', '']], nx: ['', '', '', ''], ex1: '', ex2: '', made: '', auto: null, upBy: '', upAt: '' });   // made = 작성일(처음 쓴 날 — 이 컴퓨터의 날짜), date = 보고하는 주일
const sunFind = (dept, date) => DB.reports.find(r => r.kind === 'sun' && r.dept === dept && r.date === date) || null;
/* 그 주일의 출석 셈. 명단은 "그 주에 출석이 적힌 분" — 요즘(RECENT일 안) 주일이면 지금 명단도 함께.
   해가 바뀌어 진급 · 제적이 있어도 지난 주일의 재적 · 출석 수가 달라지지 않는다. 지금은 그 부서에 없는 분은 "옮긴 분" 줄에 */
function sunAuto(dept, date) {
  const doc = attDoc(dept, date), m = doc ? doc.m : {}, docs = attDocs(dept), now = bkPeople(dept), cur = new Set(now.map(p => p.id)), T = TERMS(dept);
  const marked = Object.keys(m).map(id => IDX.person.get(id)).filter(p => p && !p.shadow), recent = date >= addDays(today(), -RECENT);
  const other = new Set(DB.att.filter(d => d.date === date && d.dept !== dept).flatMap(d => Object.keys(d.m)));   // 그 주일에 다른 부서 출석부에 적힌 분 — 그때는 그 부서 사람이었다(뒤에 진급해 온 학생이 지난 주일 재적에 더해지지 않게 — 16차 발견 426)
  const here = now.filter(p => m[p.id] != null || !other.has(p.id));
  const ps = recent || !marked.length ? [...here, ...marked.filter(p => !cur.has(p.id))] : marked, grp = p => (cur.has(p.id) ? mokOf(p) : BK_GONE), cnt = f => [ps.filter(p => p.sex === '남' && f(p)).length, ps.filter(p => p.sex === '여' && f(p)).length, ps.filter(f).length];
  const gs = [...bkGroups(ps.filter(p => cur.has(p.id))), ...(ps.some(p => !cur.has(p.id)) ? [BK_GONE] : [])];
  const cls = gs.map(g => { const gp = ps.filter(p => grp(p) === g).sort((a, b) => ko(a.name, b.name)); return { g: g === BK_GONE ? `옮긴 ${T.stu}` : g, reg: gp.length, att: gp.filter(p => m[p.id] === 1).length, here: gp.filter(p => m[p.id] === 1).map(p => p.name), gone: gp.filter(p => m[p.id] === 0).map(p => ({ pid: p.id, n: p.name })) }; });
  const lng = ps.map(p => ({ p, s: attStreak(docs, p.id, date) })).filter(x => x.s.n >= 4).map(x => ({ pid: x.p.id, n: x.p.name, g: cur.has(x.p.id) ? mokOf(x.p) : '', weeks: x.s.n, last: x.s.last }));   // 마지막 출석 뒤 3주를 넘겨 결석
  return { r: cnt(() => true), a: cnt(p => m[p.id] === 1), cls, lng, rec: !!doc && Object.keys(m).length > 0, sig: attSig(m) };
}
/* 낸 보고서 뒤에 그 주 출석부가 바뀌었는가 — 출석 표시(지문)만 본다. 진급 · 반 편성 · 새 카드로 명단이 달라진 것은 지난 보고서를 바꿀 까닭이 아니다(16차 발견 426). 지문이 없는 예전 보고서는 숫자로 견준다 */
const sunStale = (x, y) => (x.sig != null ? x.sig !== y.sig : !sunSame(x, y));
const sunBlank = X => (X.rec ? Math.max(0, X.r[2] - X.cls.reduce((s, c) => s + c.here.length + c.gone.length, 0)) : 0);   // 출석부에 아직 ○ · × 를 적지 않은 사람 수(16차 발견 437)
const rowHas = x => !!x && Object.values(x).some(v => String(v || '').trim());
const sunSame = (x, y) => JSON.stringify([x.r, x.a, x.cls, x.lng]) === JSON.stringify([y.r, y.a, y.cls, y.lng]);
const newCnt = (r, k) => { const xs = (r.newc || []).filter(x => x && x.k === k && (x.n || '').trim()); return [xs.filter(x => x.s === '남').length, xs.filter(x => x.s === '여').length, xs.length]; };
function sunPrev(dept, date) { const p = sunFind(dept, addDays(date, -7)); if (p && p.auto) return { r: p.auto.r[2], a: p.auto.a[2], f: newCnt(p, '새친구')[2], v: newCnt(p, '방문')[2] }; const d = attDoc(dept, addDays(date, -7)); return { r: '', a: d ? Object.values(d.m).filter(v => v === 1).length : '', f: '', v: '' }; }
const won = v => { const n = +String(v || '').replace(/[^\d]/g, ''); return n ? n.toLocaleString('ko-KR') : ''; };
const gsum = r => won(r.g.reduce((s, v) => s + (+String(v || '').replace(/[^\d]/g, '') || 0), 0));
function sunSheetHTML(r, ed) {
  const A = r.auto || sunAuto(r.dept, r.date), T = TERMS(r.dept), P = sunPrev(r.dept, r.date),   // 낸 보고서의 숫자(auto)는 저절로 다시 세지 않는다 — "새 숫자로 바꾸기"를 눌러야
  F = (path, o) => bkF(r, ed, path, o), nf = newCnt(r, '새친구'), nv = newCnt(r, '방문');
  const h2 = (t, s) => `<h3>${t}${s ? ` <small>${s}</small>` : ''}</h3>`, num = v => `<td class="n">${v === '' || v == null ? '' : v}</td>`, addRow = k => bkAdd(ed, k);
  const foot = n => `<div class="bft"><span>${n} / 2</span><b>${esc(DB.church)} 교육위원회</b><span></span></div>`;
  const LX = Array.isArray(r.lngx) ? r.lngx : [], lx = LX.map((x, i) => (ed || rowHas(x) ? i : -1)).filter(i => i >= 0);   // 손으로 더 적은 장기결석자(출석부를 쓰기 전부터 빠진 분 — 16차 발견 437)
  const p1 = `<section class="bsheet" aria-label="주일 보고서 1쪽">
    <div class="bhd"><div class="bttl">${esc(r.dept)} 주일 보고서</div><table class="bt bmeta"><colgroup><col style="width:11%"><col style="width:30.5%"><col style="width:12.5%"><col style="width:46%"></colgroup><tbody>
      <tr><th>작성일</th><td><div class="bv one">${esc(r.made || r.date)}</div></td><th>주차</th><td><div class="bv one" title="${weekText(r.date)}">${weekText(r.date)}</div></td></tr>
      <tr><th>작성자</th><td>${F('writer', { label: '작성자' })}</td><th>최종수정</th><td><div class="bv one">${esc(atText(r.upAt))}</div></td></tr></tbody></table></div>
    ${h2('1. 예배 현황')}<div class="btwo"><table class="bt"><colgroup><col style="width:27%"><col></colgroup><tbody>
      ${[['mc', '인도자'], ['pray', '기도인도'], ['text', '설교본문'], ['title', '설교제목'], ['preacher', '설교자'], ['notice', '광고자']].map(([k, l]) => `<tr><th>${l}</th><td>${F(k, { label: l })}</td></tr>`).join('')}</tbody></table>
      <table class="bt"><colgroup><col style="width:32%"><col style="width:17%"><col style="width:17%"><col style="width:17%"><col style="width:17%"></colgroup><thead><tr><th colspan="5">출석 현황 (명)</th></tr><tr><th>구분</th><th>남</th><th>여</th><th>계</th><th>지난주</th></tr></thead><tbody>
      <tr><th>재적</th>${num(A.r[0])}${num(A.r[1])}<td class="n b">${A.r[2]}</td>${num(P.r)}</tr><tr><th>출석</th>${num(A.rec ? A.a[0] : '')}${num(A.rec ? A.a[1] : '')}<td class="n b">${A.rec ? A.a[2] : ''}</td>${num(P.a)}</tr>
      <tr><th>새친구</th><td class="n" data-ax="f0">${nf[0]}</td><td class="n" data-ax="f1">${nf[1]}</td><td class="n b" data-ax="f2">${nf[2]}</td>${num(P.f)}</tr><tr><th>방문</th><td class="n" data-ax="v0">${nv[0]}</td><td class="n" data-ax="v1">${nv[1]}</td><td class="n b" data-ax="v2">${nv[2]}</td>${num(P.v)}</tr></tbody></table></div>
    ${h2('2. 새친구 · 방문자')}<table class="bt"><colgroup><col style="width:10%"><col style="width:12%"><col style="width:7%"><col style="width:14%"><col style="width:11%"><col style="width:12%"><col></colgroup><thead><tr><th>구분</th><th>이름</th><th>성별</th><th>학교 (직장)</th><th>학년 (나이)</th><th>인도자</th><th>관계 · 연락 · 후속 조치</th></tr></thead><tbody>
      ${r.newc.map((_, i) => `<tr><td class="c">${ed ? `<select data-bk="newc|${i}|k" aria-label="구분">${['', '새친구', '방문'].map(o => `<option${(r.newc[i].k || '') === o ? ' selected' : ''}>${o}</option>`).join('')}</select>` : `<div class="bv">${esc(r.newc[i].k || '')}</div>`}</td><td>${F(`newc|${i}|n`, { label: '이름' })}</td><td class="c">${ed ? `<select data-bk="newc|${i}|s" aria-label="성별">${['', '남', '여'].map(o => `<option${(r.newc[i].s || '') === o ? ' selected' : ''}>${o}</option>`).join('')}</select>` : `<div class="bv">${esc(r.newc[i].s || '')}</div>`}</td><td>${F(`newc|${i}|sc`, { label: '학교' })}</td><td class="c">${F(`newc|${i}|g`, { label: '학년' })}</td><td>${F(`newc|${i}|by`, { label: '인도자' })}</td><td>${F(`newc|${i}|memo`, { label: '관계 · 연락 · 후속 조치' })}</td></tr>`).join('')}</tbody></table>${addRow('newc')}
    ${h2('3. 헌금 집계 (원)')}<table class="bt"><thead><tr><th>① 주일헌금</th><th>② 십일조</th><th>③ 감사헌금</th><th>④ 절기·기타</th><th>합계</th></tr></thead><tbody><tr>${[0, 1, 2, 3].map(i => `<td>${ed ? F(`g|${i}`, { num: 1, label: '헌금' }) : `<div class="bv n">${won(r.g[i])}</div>`}</td>`).join('')}<td class="n b" data-ax="gsum">${gsum(r)}</td></tr></tbody></table>
    ${h2(`4. ${T.cls}별 출석`)}<table class="bt"><colgroup><col style="width:12%"><col style="width:11%"><col><col style="width:35%"><col style="width:7%"><col style="width:7%"></colgroup><thead><tr><th>${T.cls}</th><th>${T.lead}</th><th>출석 ${T.stu}</th><th>결석 ${T.stu} · 사유</th><th>재적</th><th>출석</th></tr></thead><tbody>
      ${A.cls.map(c => `<tr><td class="c"><div class="bv">${esc(c.g || `${T.cls} 없음`)}</div></td><td class="c">${F(`tch|${c.g || '-'}`, { label: `${c.g} ${T.lead}` })}</td><td><div class="bv wrap">${esc(c.here.join(' · '))}</div></td><td><div class="bv wrap">${c.gone.map(x => `<span class="gw">${esc(x.n)}${ed ? `<input data-bk="why|${x.pid}" value="${esc(r.why[x.pid] || '')}" placeholder="사유" aria-label="${esc(x.n)} 결석 사유">` : `<span class="gwv">${esc(r.why[x.pid] || '')}</span>`}</span>`).join('')}</div></td>${num(c.reg)}${num(A.rec ? c.att : '')}</tr>`).join('')}
      <tr><th colspan="4">합계</th><td class="n b">${A.r[2]}</td><td class="n b">${A.rec ? A.a[2] : ''}</td></tr></tbody></table>
    ${h2('5. 심방 · 연락 필요')}<table class="bt"><colgroup><col style="width:13%"><col style="width:11%"><col style="width:31%"><col><col style="width:14%"></colgroup><thead><tr><th>이름</th><th>${T.cls}</th><th>상황 (사유)</th><th>조치</th><th>담당</th></tr></thead><tbody>
      ${r.care.map((_, i) => `<tr><td>${F(`care|${i}|n`, { label: '이름' })}</td><td class="c">${F(`care|${i}|c`, { label: T.cls })}</td><td>${F(`care|${i}|why`, { label: '상황' })}</td><td>${F(`care|${i}|act`, { label: '조치' })}</td><td>${F(`care|${i}|who`, { label: '담당' })}</td></tr>`).join('')}</tbody></table>${addRow('care')}
    ${h2('6. 장기결석자', '마지막 출석 후 3주를 넘겨 결석 — 출석부에서 채우고, 아래 줄에 더 적을 수 있습니다')}<table class="bt"><colgroup><col style="width:11%"><col style="width:13%"><col style="width:9%"><col style="width:11%"><col style="width:23%"><col><col style="width:11%"></colgroup><thead><tr><th>이름</th><th>${T.cls}</th><th>연속 결석</th><th>마지막 출석</th><th>상황 (사유)</th><th>조치</th><th>담당</th></tr></thead><tbody>
      ${A.lng.map(x => (x ? `<tr><td><div class="bv">${esc(x.n)}</div></td><td class="c"><div class="bv">${esc(x.g)}</div></td><td class="c"><div class="bv">${x.weeks}주</div></td><td class="c"><div class="bv">${md(x.last)}</div></td><td>${F(`lng|${x.pid}|why`, { label: '상황' })}</td><td>${F(`lng|${x.pid}|act`, { label: '조치' })}</td><td>${F(`lng|${x.pid}|who`, { label: '담당' })}</td></tr>` : '')).join('')}${lx.map(i => `<tr><td>${F(`lngx|${i}|n`, { label: '이름' })}</td><td class="c">${F(`lngx|${i}|c`, { label: T.cls })}</td><td class="c">${F(`lngx|${i}|wk`, { label: '연속 결석' })}</td><td class="c">${F(`lngx|${i}|last`, { label: '마지막 출석' })}</td><td>${F(`lngx|${i}|why`, { label: '상황' })}</td><td>${F(`lngx|${i}|act`, { label: '조치' })}</td><td>${F(`lngx|${i}|who`, { label: '담당' })}</td></tr>`).join('')}${A.lng.length || lx.length ? '' : '<tr><td><div class="bv"></div></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>'}</tbody></table>${addRow('lngx')}
    ${foot(1)}</section>`;
  const p2 = `<section class="bsheet" aria-label="주일 보고서 2쪽"><div class="bp2">${esc(DB.church)} ${esc(r.dept)} 주일 보고서 · ${esc(r.date)}</div>
    ${h2('7. 교사 현황')}<table class="bt"><colgroup><col style="width:13%"><col><col style="width:13%"><col><col style="width:13%"><col></colgroup><tbody><tr><th>재적</th><td class="c">${F('tr', { num: 1, label: '교사 재적' })}</td><th>출석</th><td class="c">${F('ta', { num: 1, label: '교사 출석' })}</td><th>결석</th><td class="c">${F('tb', { num: 1, label: '교사 결석' })}</td></tr>
      <tr><th>출석 교사</th><td colspan="5">${F('tin', { label: '출석 교사' })}</td></tr><tr><th>결석 교사</th><td colspan="5">${F('tout', { label: '결석 교사' })}</td></tr></tbody></table>
    ${h2('8. 활동 · 회의')}<table class="bt"><colgroup><col style="width:13%"><col></colgroup><tbody><tr><th>예배 · 활동</th><td>${F('act', { tall: 1, label: '예배 · 활동' })}</td></tr><tr><th>교사회의</th><td>${F('meet', { tall: 1, label: '교사회의' })}</td></tr><tr><th>특이사항<br>기도제목</th><td>${F('note', { tall: 1, label: '특이사항 · 기도제목' })}</td></tr></tbody></table>
    ${h2('9. 이달 주요 일정')}<table class="bt"><colgroup><col style="width:10%"><col style="width:14%"><col><col style="width:32%"></colgroup><thead><tr><th>주차</th><th>날짜</th><th>부서 일정</th><th>교회 · 교육부 공통</th></tr></thead><tbody>
      ${[0, 1, 2, 3, 4].map(i => `<tr><td class="c"><div class="bv">${i + 1}주</div></td><td class="c">${F(`sch|${i}|0`, { label: '날짜' })}</td><td>${F(`sch|${i}|1`, { label: '부서 일정' })}</td><td>${F(`sch|${i}|2`, { label: '교회 · 교육부 공통' })}</td></tr>`).join('')}</tbody></table>
    ${h2('10. 다음 주 준비')}<table class="bt"><colgroup><col style="width:13%"><col><col style="width:13%"><col><col style="width:13%"><col></colgroup><tbody><tr><th>설교자</th><td>${F('nx|0', { label: '다음 주 설교자' })}</td><th>사회자</th><td>${F('nx|1', { label: '다음 주 사회자' })}</td><th>기도자</th><td>${F('nx|2', { label: '다음 주 기도자' })}</td></tr><tr><th>준비 사항</th><td colspan="5">${F('nx|3', { label: '준비 사항' })}</td></tr></tbody></table>
    ${h2('별첨', '기타 사항 · 건의 · 문의 등 양식에 없는 내용')}<table class="bt"><colgroup><col style="width:13%"><col></colgroup><tbody><tr><th>기타 사항</th><td>${F('ex1', { tall: 1, label: '기타 사항' })}</td></tr><tr><th>건의 · 문의</th><td>${F('ex2', { tall: 1, label: '건의 · 문의' })}</td></tr></tbody></table>
    <table class="bt bsign"><colgroup><col style="width:13%"><col></colgroup><tbody><tr><th>교육디렉터<br>확인</th><td></td></tr><tr><th>교장<br>확인</th><td></td></tr></tbody></table>
    ${foot(2)}</section>`;
  return p1 + p2;
}
const sunYears = dept => { const ys = DB.reports.filter(r => r.kind === 'sun' && r.dept === dept).map(r => +r.date.slice(0, 4)), ty = +lastSunday().slice(0, 4); return { min: Math.min(ty - 1, ...ys), max: ty }; };
/* 왼쪽 목록이 보여 주는 해. 고른 해(◀ ▶ · 저장)는 그날만 기억한다 — 창을 켜 둔 채 날이 바뀌면 다시 올해로(16차) */
function sunYear() { const b = bk(), c = b.sun, Y = sunYears(b.dept); if (c.year && c.yearOn !== today()) c.year = 0; return { Y, y: Math.min(Y.max, Math.max(Y.min, c.year || Y.max)) }; }
function sunList() {
  const b = bk(), c = b.sun, ds = bkDepts(), ls = lastSunday(), { Y, y } = sunYear(), weeks = [];
  for (let s = (y === Y.max ? ls : lastSunday(`${y}-12-31`)); s.slice(0, 4) === String(y); s = addDays(s, -7)) weeks.push(s);   // 그해의 주일(올해는 이번 주까지), 최근 주가 위
  const cur = c.ed && c.d ? c.d.date : c.id ? (repOf(c.id) || {}).date : c.date;
  return `${ds.length > 1 ? `<select class="bk-sel wide" data-bksel="sdept" aria-label="부서">${ds.map(d => `<option${d === b.dept ? ' selected' : ''}>${esc(d)}</option>`).join('')}</select>` : `<b class="bk-dept">${esc(b.dept)}</b>`}
    ${ds.length > 1 ? `<h3>이번 주(${md(ls)}) 제출</h3><div class="bk-sub">${ds.map(d => { const r = sunFind(d, ls); return bkRow('b-sun-dept', `data-dept="${esc(d)}"`, esc(d), r ? '냈음' : '아직 없음', false, r ? '' : 'no'); }).join('')}</div>` : ''}
    <div class="bk-yr"><button type="button" class="btn sm" data-act="b-sun-yr" data-y="${y - 1}" aria-label="${y - 1}년 보기"${y <= Y.min ? ' disabled' : ''}>◀</button><b id="bk-year">${esc(b.dept)} · ${y}년</b><button type="button" class="btn sm" data-act="b-sun-yr" data-y="${y + 1}" aria-label="${y + 1}년 보기"${y >= Y.max ? ' disabled' : ''}>▶</button></div>
    <div class="bk-rows">${weeks.map(s => { const r = sunFind(b.dept, s); return bkRow('b-sun-open', `data-date="${s}"`, `${weekNo(s)}주차 · ${md(s)}`, r ? '냈음' : '—', s === cur, r ? '' : 'no'); }).join('')}</div>`;
}
const sunLast = (dept, y) => DB.reports.filter(x => x.kind === 'sun' && x.dept === dept && (!y || +x.date.slice(0, 4) === y)).sort(byNew)[0] || null;   // 그 부서의(그해의) 가장 최근 보고서
function renderSun() {
  const b = bk(), c = b.sun, { y } = sunYear(); if (!c.ed) { const r0 = repOf(c.id); if (!r0 || r0.kind !== 'sun' || r0.dept !== b.dept || +r0.date.slice(0, 4) !== y) { const l = sunLast(b.dept, y); c.id = l ? l.id : null; } }   // 고른 것이 없으면 왼쪽 목록의 해에서 가장 최근 보고서 — 왼쪽과 오른쪽의 해가 어긋나지 않게(16차 발견 431). 그해 것이 없으면 빈 안내
  const r = c.ed ? c.d : repOf(c.id), isNew = c.ed && !repOf(c.d.id);
  const ttl = r ? `<h1>${esc(r.dept)} 주일 보고서</h1><span class="note">${weekText(r.date)}${r.upBy ? ` · 마지막 저장 ${esc(r.upBy)}` : ''}</span>` : `<h1>${esc(b.dept)} 주일 보고서</h1>`;
  const btns = !r ? '' : c.ed ? `<button class="btn" data-act="b-sun-copy" title="지난 보고서에서 빈 칸만 채웁니다 — 작성자 · 인도자 · 설교자 · 기도인도 · 광고자 · 담임교사 · 교사 · 이달 일정">지난주에서 가져오기</button>${isNew ? '' : '<button class="btn danger" data-act="b-rep-del">지우기</button>'}<button class="btn" data-act="b-rep-cancel">취소</button><button class="btn primary" data-act="b-rep-save">저장</button>` : '<button class="btn" data-act="b-rep-print">인쇄</button><button class="btn primary" data-act="b-rep-edit">수정</button>';
  const A = r ? sunAuto(r.dept, r.date) : null, T = TERMS(b.dept), recent = r && r.date >= addDays(today(), -RECENT);
  const stale = r && r.auto && sunStale(r.auto, A), X = r && (r.auto || A), nb = r ? sunBlank(X) : 0;   // 낸 뒤에 그 주 출석부가 바뀌었다 · 아직 적지 않은 사람 수
  if (r && c.ed) { if (!Array.isArray(r.lngx)) r.lngx = []; if (!X.lng.length && !r.lngx.length) r.lngx.push({}); }   // 장기결석자가 없으면 적을 줄 하나(볼 때의 빈 줄과 같은 자리)
  const redo = '<button type="button" class="lk2" data-act="b-sun-redo">새 숫자로 바꾸기</button>';
  const hint = !r ? '왼쪽에서 주를 고르면 그 주의 보고서가 열립니다.'
    : stale && c.ed ? (recent ? `보고서를 낸 뒤 <b>출석부</b>가 바뀌었습니다. ${redo}` : `출석 숫자는 보고서를 낼 때의 것 그대로입니다. 지금 출석부로 다시 세려면 ${redo}`)
    : stale && recent ? '보고서를 낸 뒤 <b>출석부</b>가 바뀌었습니다. 수정 → 새 숫자로 바꾸기를 누르면 바뀝니다.'
    : c.ed && !X.rec ? `${md(r.date)} 출석부가 비어 있습니다. <button type="button" class="lk2" data-act="b-go-att" data-date="${r.date}">출석부 열기</button>`
    : nb && (c.ed || recent) ? `${md(r.date)} 출석부에 아직 적지 않은 ${T.stu}이 <b>${nb}명</b> 있습니다. <button type="button" class="lk2" data-act="b-go-att" data-date="${r.date}">출석부 열기</button>`
    : `출석 현황 · ${T.cls}별 출석 · 장기결석자는 <b>출석부</b>에서 채웁니다. 나머지 칸만 적으면 됩니다.`;
  repFrame(sunList(), ttl, btns, hint, r ? sunSheetHTML(r, c.ed) : bkEmpty(`${esc(b.dept)} · ${y}년 보고서가 아직 없습니다. 왼쪽에서 주를 고르면 쓸 수 있습니다.`, `<button class="btn primary" data-act="b-sun-open" data-date="${lastSunday()}">${md(lastSunday())} 보고서 ${sunFind(b.dept, lastSunday()) ? '열기' : '쓰기'}</button>`));
  const on = $('#bk-list .bk-row.on'); if (on) on.scrollIntoView({ block: 'nearest' });
}
function sunSave() {
  const c = bk().sun, r = c.d; if (!r) return true;
  r.newc = r.newc.filter(x => x && Object.values(x).some(v => String(v || '').trim())); if (!r.newc.length) r.newc = [{}];
  r.care = r.care.filter(x => x && Object.values(x).some(v => String(v || '').trim())); if (!r.care.length) r.care = [{}];
  r.lngx = (r.lngx || []).filter(rowHas);
  r.auto = r.auto || sunAuto(r.dept, r.date); r.made = r.made || today(); r.upBy = bkMe(); r.upAt = nowISO();
  DB.reports = [...DB.reports.filter(x => x.id !== r.id), r]; Object.assign(c, { id: r.id, date: r.date, year: +r.date.slice(0, 4), yearOn: today(), ed: false, d: null, dirty: false });
  commit(); renderSun(); toast(`${r.dept} ${md(r.date)} 주일 보고서를 저장했습니다.`); return true;
}

/* ───────── 목장 보고서(장년부) ───────── */
const moksNow = () => bkGroups(bkPeople(ADULT)).filter(Boolean);
const mokMembers = mok => bkPeople(ADULT).filter(p => p.parish === mok).sort((a, b) => ko(a.name, b.name));
const mokReps = mok => DB.reports.filter(r => r.kind === 'mok' && (!mok || r.mok === mok)).sort(byNew);
function mokNew(mok) {
  const last = mokReps(mok)[0], ps = mokMembers(mok), rows = ps.map(p => ({ pid: p.id, n: p.name, a: 1, note: '', pray: '' })); while (rows.length < 10) rows.push({ pid: '', n: '', a: '', note: '', pray: '' });
  return { id: uid(), kind: 'mok', mok, date: today(), time: last ? last.time : '', place: last ? last.place : '', leader: last ? last.leader : '', rows, op: '', upBy: '', upAt: '' };
}
function mokSheetHTML(r, ed) {
  const F = (path, o) => bkF(r, ed, path, o);
  return `<section class="bsheet bmok" aria-label="목장모임 보고서">
    <div class="mttl"><small>(작성후 부교역자실로 제출해 주세요)</small><b>목장모임 보고서</b></div>
    <table class="bt"><colgroup><col style="width:17%"><col style="width:33%"><col style="width:17%"><col style="width:33%"></colgroup><tbody>
      <tr><th>날짜 / 시간</th><td>${ed ? `<span class="two"><input type="date" data-bk="date" value="${esc(r.date)}" max="${today()}" aria-label="날짜"><input data-bk="time" value="${esc(r.time)}" placeholder="19:30" aria-label="시간"></span>` : `<div class="bv">${esc(r.date)}${dowOf(r.date)} ${esc(r.time)}</div>`}</td><th>소속 목장</th><td><div class="bv">${esc(r.mok)}</div></td></tr>
      <tr><th>장 소</th><td>${F('place', { label: '장소' })}</td><th>인도자</th><td>${F('leader', { label: '인도자' })}</td></tr></tbody></table>
    <h3 class="mbar">1) 목장 모임 현황</h3>
    <table class="bt mrows"><colgroup><col style="width:7%"><col style="width:13%"><col style="width:9%"><col style="width:29%"><col></colgroup><thead><tr><th>번호</th><th>이름</th><th>출석</th><th>개인별 특이사항</th><th>기도제목(불참자는 결석 사유)</th></tr></thead><tbody>
      ${r.rows.map((x, i) => `<tr><td class="c"><div class="bv">${i + 1}</div></td><td class="c">${x.pid || !ed ? `<div class="bv">${esc(x.n)}</div>` : F(`rows|${i}|n`, { label: '이름' })}</td>
        <td class="c">${ed ? `<button type="button" class="m-att${x.a === 0 ? ' off' : ''}" data-act="b-mok-att" data-i="${i}" aria-label="${esc(x.n)} ${x.a === 0 ? '불참' : '출석'} — 눌러서 바꾸기"${x.n || x.pid ? '' : ' hidden'}>${x.a === 0 ? '불참' : '출석'}</button>` : `<div class="bv${x.a === 0 ? ' bad' : ''}">${x.n ? (x.a === 0 ? '불참' : '출석') : ''}</div>`}</td>
        <td>${F(`rows|${i}|note`, { label: '개인별 특이사항' })}</td><td>${F(`rows|${i}|pray`, { label: x.a === 0 ? '결석 사유' : '기도제목', ph: x.a === 0 ? '결석 사유' : '' })}</td></tr>`).join('')}</tbody></table>${bkAdd(ed, 'rows')}
    <h3 class="mbar">2) 목장 모임 소견 및 건의사항</h3>
    <div class="mop"><small>* 목장모임을 인도하면서 느낀 소견을 반드시 적어 주세요.</small>${F('op', { tall: 2, label: '소견 및 건의사항' })}</div></section>`;
}
const moksOld = () => { const now = moksNow(); return [...new Set(DB.reports.filter(r => r.kind === 'mok').map(r => r.mok))].filter(m => m && !now.includes(m)).sort(ko); };   // 편성이 바뀌어 지금은 없는 목장(지난 보고서는 남는다)
const dayText = s => `${s.slice(0, 4) === today().slice(0, 4) ? '' : `${+s.slice(0, 4)}년 `}${+s.slice(5, 7)}월 ${+s.slice(8, 10)}일(${DOW[dateOf(s).getDay()]})`;   // 올해가 아니면 연도를 함께
function mokList() {
  const c = bk().mok, ms = moksNow(), old = moksOld(), ws = lastSunday(), we = addDays(ws, 6);
  const cur = c.ed && c.d ? c.d.id : c.id;
  return `<h3>이번 주(${md(ws)}~${md(we)}) 목장 모임</h3><div class="bk-sub">${ms.map(m => { const r = mokReps(m).find(x => x.date >= ws && x.date <= we); return bkRow('b-mok-pick', `data-mok="${esc(m)}"`, esc(m), r ? `${md(r.date)} 냈음` : '아직 없음', m === c.mok, r ? '' : 'no'); }).join('') || '<p class="hint">교적 카드에 목장을 적으면 여기에 나옵니다.</p>'}</div>
    ${old.length ? `<h3>지금은 없는 목장</h3><div class="bk-sub">${old.map(m => bkRow('b-mok-pick', `data-mok="${esc(m)}"`, esc(m), `${mokReps(m).length}건`, m === c.mok, 'no')).join('')}</div>` : ''}
    ${c.mok ? `<h3>${esc(c.mok)} · 지난 보고서</h3><div class="bk-rows">${mokReps(c.mok).map(r => bkRow('b-mok-open', `data-id="${r.id}"`, dayText(r.date), `출석 ${r.rows.filter(x => x.n && x.a !== 0).length}명`, r.id === cur)).join('') || '<p class="hint">아직 보고서가 없습니다.</p>'}</div>
    ${ms.includes(c.mok) ? '<div class="bk-new"><button class="btn primary" data-act="b-mok-new">+ 새 목장 보고서</button></div>' : ''}` : ''}`;
}
function renderMok() {
  const c = bk().mok, ms = moksNow(); if (!ms.includes(c.mok) && !moksOld().includes(c.mok)) c.mok = ms[0] || '';
  if (!c.ed) { const r0 = repOf(c.id); if (!r0 || r0.kind !== 'mok' || r0.mok !== c.mok) { const l = mokReps(c.mok)[0]; c.id = c.mok && l ? l.id : null; } }   // 고른 것이 없으면 그 목장의 가장 최근 보고서
  const list = mokList(), r = c.ed ? c.d : repOf(c.id), isNew = c.ed && !repOf(c.d.id);
  const here = r ? r.rows.filter(x => x.n && x.a !== 0).length : 0, all = r ? r.rows.filter(x => x.n).length : 0;
  const ttl = r ? `<h1>${esc(r.mok)} 모임 보고서</h1><span class="note">${esc(r.date)}${dowOf(r.date)} · 출석 ${here}명 / ${all}명${r.upBy ? ` · 마지막 저장 ${esc(r.upBy)}` : ''}</span>` : `<h1>${esc(c.mok || '목장')} 모임 보고서</h1>`;
  const btns = !r ? '' : c.ed ? `${isNew ? '' : '<button class="btn danger" data-act="b-rep-del">지우기</button>'}<button class="btn" data-act="b-rep-cancel">취소</button><button class="btn primary" data-act="b-rep-save">저장</button>` : '<button class="btn" data-act="b-rep-print">인쇄</button><button class="btn primary" data-act="b-rep-edit">수정</button>';
  repFrame(list, ttl, btns, r ? '이름은 교적부의 그 목장 식구로 채웁니다. 기도제목은 저장하면 그분 <b>카드의 기도제목</b>에도 들어갑니다.' : '왼쪽에서 목장을 고르고 보고서를 열거나 새로 씁니다.',
    r ? mokSheetHTML(r, c.ed) : bkEmpty(c.mok ? `${esc(c.mok)}의 보고서를 고르거나 새로 씁니다.` : '교적 카드에 목장을 먼저 적어 주세요.', ms.includes(c.mok) ? '<button class="btn primary" data-act="b-mok-new">+ 새 목장 보고서</button>' : ''));
}
/* 목장 보고서의 기도제목 → 그분 카드의 기도제목 칸 첫 줄 "[목장 26.12.17] …"(해가 바뀐 뒤에도 언제 것인지 알 수 있게 연도를 함께). 그분이 나와서 기도제목을 낸 가장 최근 보고서의 것 하나만 둔다(보고서를 고치거나 지우면 따라 바뀐다). 손으로 적은 다른 줄은 그대로 */
const PRAY_TAG = /^\[목장 (\d{2}\.\d{1,2}\.\d{1,2}|\d{1,2}\/\d{1,2})\] .*(\n|$)/gm;
function syncPray(pids) {
  const reps = mokReps('');
  [...new Set(pids)].filter(Boolean).forEach(pid => { const p = IDX.person.get(pid); if (!p || p.shadow) return;
    let line = ''; for (const r of reps) { const x = r.rows.find(q => q.pid === pid); if (x && x.a !== 0 && String(x.pray || '').trim()) { line = `[목장 ${ymdDot(r.date)}] ${String(x.pray).trim().replace(/\s*\n\s*/g, ' ')}`; break; } }
    const rest = String(p.pray || '').replace(PRAY_TAG, '').replace(/^\n+|\n+$/g, ''), next = [line, rest].filter(Boolean).join('\n');
    if (next !== (p.pray || '')) { p.pray = next; const h = IDX.house.get(p.hid); if (h) h.updated = nowISO(); } });
}
async function mokSave() {
  const c = bk().mok, r = c.d; if (!r) return true;
  if (!r.date) { toast('날짜를 적어 주세요.', 'bad'); return false; }
  if (/^\d{4}-/.test(r.date) && +r.date.slice(0, 4) < 2000) { toast(`연도(${+r.date.slice(0, 4)}년)를 확인해 주세요. 네 자리로 적습니다(예: ${today().slice(0, 4)}).`, 'bad'); return false; }   // 0026 · 1926 같은 연도(16차 발견 432)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.date) || isNaN(dateOf(r.date)) || iso(dateOf(r.date)) !== r.date) { toast('날짜를 확인해 주세요.', 'bad'); return false; }
  if (r.date > today()) { toast(`날짜(${r.date})가 오늘보다 뒤입니다. 연도와 날짜를 확인해 주세요.`, 'bad'); return false; }
  const was = repOf(r.id);
  if (r.date < addDays(today(), -60) && !(was && was.date === r.date) && !(await confirmBox('날짜를 확인해 주세요', `<p>모임 날짜가 <b>${esc(r.date)}(${DOW[dateOf(r.date).getDay()]})</b>입니다. 두 달도 더 지난 날짜인데 맞습니까?</p>`, '맞습니다'))) return false;
  if (DB.reports.some(x => x.kind === 'mok' && x.mok === r.mok && x.date === r.date && x.id !== r.id) && !(await confirmBox('같은 날 보고서가 있습니다', `<p><b>${esc(r.mok)}</b>의 ${esc(r.date)} 보고서가 이미 있습니다. 하나 더 저장할까요?</p>`, '하나 더 저장'))) return false;   // 같은 목장 · 같은 날을 모르고 두 번 만들지 않게(16차 발견 428)
  const pids = [...(was ? was.rows : []), ...r.rows].map(x => x.pid);
  r.rows = r.rows.map(x => ({ pid: x.pid || '', n: String(x.n || '').trim(), a: x.n || x.pid ? (x.a === 0 ? 0 : 1) : '', note: x.note || '', pray: x.pray || '' })); while (r.rows.length > 10 && !r.rows[r.rows.length - 1].n) r.rows.pop();
  r.upBy = bkMe(); r.upAt = nowISO(); DB.reports = [...DB.reports.filter(x => x.id !== r.id), r]; Object.assign(c, { id: r.id, ed: false, d: null, dirty: false });
  syncPray(pids); commit(); renderMok(); toast(`${r.mok} ${md(r.date)} 보고서를 저장했습니다. 기도제목을 카드에 넣었습니다.`); return true;
}
/* 인쇄하는 동안만 창 제목을 바꾼다 — PDF로 저장할 때 그 이름이 파일 이름이 된다(연도를 맨 앞에) */
function bkPrint(html, land, title) { const t0 = document.title; document.title = title; window.addEventListener('afterprint', () => { document.title = t0; }, { once: true }); printDoc(html, land, bkFoot()); }
const bkFoot = () => (S.view === 'rep' && S.side === 'e' ? '교육위원회' : '');   // 주일 보고서는 종이 아래쪽에 "교회 이름 교육위원회 · 쪽" 한 줄만(교회 이름이 두 줄로 겹치지 않게 — 16차)
function repPrintHTML() { const c = repCur(), r = c.ed ? c.d : repOf(c.id); return r ? `<div class="bprint${S.side === 'e' ? ' pedu' : ''}">${S.side === 'e' ? sunSheetHTML(r, false) : mokSheetHTML(r, false)}</div>` : ''; }

Object.assign(ACT, {
  'b-sun-dept': async el => { if (!(await bookGuard())) return; const b = bk(); b.dept = el.dataset.dept; const r = sunFind(b.dept, lastSunday()); Object.assign(b.sun, { id: r ? r.id : null, date: '', year: 0, ed: false, d: null, dirty: false }); renderSun(); },
  'b-sun-yr': el => { const dir = el.textContent; Object.assign(bk().sun, { year: +el.dataset.y, yearOn: today() }); repKeep(renderSun); const bs = $$('#bk-list [data-act="b-sun-yr"]'), t = bs.find(x => x.textContent === dir && !x.disabled) || bs.find(x => !x.disabled); if (t) t.focus({ preventScroll: true }); },   // 해를 넘겨 보기(지난해 보고서)
  'b-sun-redo': () => { const c = bk().sun; if (!c.ed || !c.d) return; c.d.auto = null; c.dirty = true; repKeep(renderSun); toast('출석 숫자를 지금 출석부로 다시 셌습니다. 저장을 눌러야 남습니다.'); },
  'b-sun-open': async el => { if (!(await bookGuard())) return; const b = bk(), date = el.dataset.date, r = sunFind(b.dept, date);
    Object.assign(b.sun, { year: +date.slice(0, 4), yearOn: today() });   // 연 보고서의 해를 왼쪽 목록에
    if (r) Object.assign(b.sun, { id: r.id, date, ed: false, d: null, dirty: false });
    else { const last = DB.reports.filter(x => x.kind === 'sun' && x.dept === b.dept && x.date < date).sort(byNew)[0]; Object.assign(b.sun, { id: null, date, ed: true, dirty: false, d: Object.assign(SUN0(), { id: sunId(b.dept, date), dept: b.dept, date, made: today(), writer: last ? last.writer : bkMe(), tch: last ? clone(last.tch) : {} }) }); }
    renderSun(); if (!r) { const m = $('#bk-main'); if (m) m.scrollTop = 0; } },
  'b-sun-copy': () => { const c = bk().sun, r = c.d, p = DB.reports.filter(x => x.kind === 'sun' && x.dept === r.dept && x.date < r.date).sort(byNew)[0]; if (!p) return toast('가져올 지난 보고서가 없습니다.', 'bad');
    /* 지난 보고서의 "10. 다음 주 준비"(설교자 · 사회자 · 기도자)가 먼저 — 그것이 이번 주 계획이다. 그래도 빈 칸만 지난주 것으로(16차 발견 427) */
    const nx = p.nx || []; [['preacher', 0], ['mc', 1], ['pray', 2]].forEach(([k, i]) => { if (!r[k] && nx[i]) r[k] = nx[i]; });
    ['writer', 'mc', 'preacher', 'notice', 'tr'].forEach(k => { if (!r[k]) r[k] = p[k]; });
    if (!r.tin) r.tin = [p.tin, String(p.tout || '').replace(/\s*\([^)]*\)/g, '')].map(s => String(s || '').trim()).filter(Boolean).join(', ');   // 지난주에 빠진 교사도 이번 주 명단에(괄호 속 사유는 빼고) — 빠진 분만 아래 칸으로 옮기면 된다(16차) Object.keys(p.tch || {}).forEach(k => { if (!r.tch[k]) r.tch[k] = p.tch[k]; });
    if (p.date.slice(0, 7) === r.date.slice(0, 7)) r.sch = r.sch.map((x, i) => (x.some(Boolean) ? x : (p.sch[i] || x).slice()));
    c.dirty = true; repKeep(renderSun); toast(`${md(p.date)} 보고서에서 빈 칸을 채웠습니다.`); },
  'b-mok-pick': async el => { if (!(await bookGuard())) return; const c = bk().mok, ws = lastSunday(); c.mok = el.dataset.mok; const r = mokReps(c.mok).find(x => x.date >= ws) || mokReps(c.mok)[0]; Object.assign(c, { id: r ? r.id : null, ed: false, d: null, dirty: false }); renderMok(); },
  'b-mok-open': async el => { if (!(await bookGuard())) return; Object.assign(bk().mok, { id: el.dataset.id, ed: false, d: null, dirty: false }); renderMok(); },
  'b-mok-new': async () => { if (!(await bookGuard())) return; const c = bk().mok; if (!c.mok || !moksNow().includes(c.mok)) return; Object.assign(c, { ed: true, dirty: false, d: mokNew(c.mok) }); renderMok(); const m = $('#bk-main'); if (m) m.scrollTop = 0; const f = $('#bk-main [data-bk="time"]'); if (f) f.focus(); },
  'b-mok-att': el => { const c = bk().mok, x = c.d.rows[+el.dataset.i]; x.a = x.a === 0 ? 1 : 0; c.dirty = true; repKeep(renderMok); const t = $(`#bk-main [data-act="b-mok-att"][data-i="${el.dataset.i}"]`); if (t) t.focus({ preventScroll: true }); },
  'b-row': el => { const c = repCur(), r = c.d, k = el.dataset.k, add = +el.dataset.d > 0, blank = k === 'rows' ? { pid: '', n: '', a: '', note: '', pray: '' } : {};
    const min = k === 'rows' ? 10 : k === 'lngx' ? ((r.auto || sunAuto(r.dept, r.date)).lng.length ? 0 : 1) : 1, has = x => (k === 'rows' ? !!x.pid || [x.n, x.note, x.pray].some(v => String(v || '').trim()) : rowHas(x));   // 목장 보고서의 빈 줄: 출석 표시만 남은 줄은 빈 줄이다(16차 발견 433)
    if (!Array.isArray(r[k])) r[k] = [];
    if (add) r[k].push(blank); else { const last = r[k][r[k].length - 1]; if (r[k].length <= min) return; if (last && has(last)) return toast('마지막 줄에 적힌 것이 있습니다. 지우고 나서 줄을 빼 주세요.', 'bad'); r[k].pop(); }
    c.dirty = true; repKeep(renderRep); },
  'b-rep-edit': () => { const c = repCur(), r = repOf(c.id); if (!r) return; Object.assign(c, { ed: true, dirty: false, d: clone(r) }); repKeep(renderRep); },
  'b-rep-cancel': async () => { const c = repCur(); if (c.dirty && !(await confirmBox('적던 것을 버릴까요?', '<p>저장하지 않은 내용이 사라집니다.</p>', '버리기', true))) return; Object.assign(c, { ed: false, d: null, dirty: false }); repKeep(renderRep); },
  'b-rep-save': () => { repSave(); },
  'b-rep-del': async () => { const c = repCur(), r = repOf(c.id); if (!r) return;
    if (!(await confirmBox('이 보고서를 지울까요?', `<p><b>${esc(r.kind === 'sun' ? `${r.dept} ${md(r.date)} 주일 보고서` : `${r.mok} ${md(r.date)} 보고서`)}</b>를 지웁니다. 되돌릴 수 없습니다.</p>`, '지우기', true))) return;
    DB.reports = DB.reports.filter(x => x.id !== r.id); if (r.kind === 'mok') syncPray(r.rows.map(x => x.pid)); Object.assign(c, { id: null, ed: false, d: null, dirty: false }); commit(); renderRep(); toast('보고서를 지웠습니다.'); },
  'b-rep-print': () => { const h = repPrintHTML(), c = repCur(), r = c.ed ? c.d : repOf(c.id); if (h) bkPrint(h, false, `${r.date.slice(0, 4)} ${r.kind === 'sun' ? `${r.dept} 주일보고서` : `${r.mok} 모임보고서`}(${r.date.slice(5, 7)}.${r.date.slice(8, 10)})`); },
  'b-go-att': async el => { if (!(await guard())) return; const b = bk(); b.ym = el.dataset.date.slice(0, 7); b.grp = ''; S.view = 'att'; render(); },
});
/* 보고서의 적는 칸 · 출석부의 부서 고르기 */
document.addEventListener('input', e => {
  const t = e.target; if (!t.dataset || !t.dataset.bk || S.view !== 'rep') return; const c = repCur(); if (!c.ed || !c.d) return;
  bkSet(c.d, t.dataset.bk, t.value); c.dirty = true; if (t.matches('textarea.bf')) bkGrow([t]);
  const nm = /^rows\|(\d+)\|n$/.exec(t.dataset.bk); if (nm) { const bt = $(`#bk-main [data-act="b-mok-att"][data-i="${nm[1]}"]`); if (bt) bt.hidden = !t.value.trim(); }   // 손님 이름을 적으면 곧바로 출석 · 불참 단추(16차 발견 433)
  if (S.side === 'e' && /^(g|newc)\|/.test(t.dataset.bk)) { const r = c.d, f = newCnt(r, '새친구'), v = newCnt(r, '방문'), set = (k, x) => { const el = $(`#bk-main [data-ax="${k}"]`); if (el) el.textContent = x; }; set('gsum', gsum(r)); [0, 1, 2].forEach(i => { set('f' + i, f[i]); set('v' + i, v[i]); }); }
});
document.addEventListener('change', async e => {
  const t = e.target; if (!t.dataset || !t.dataset.bksel) return;
  if (t.dataset.bksel === 'dept') { const b = bk(); b.dept = t.value; b.grp = ''; drawAtt(); }
  else if (t.dataset.bksel === 'sdept') { const b = bk(), v = t.value; if (!(await bookGuard())) { t.value = b.dept; return; } b.dept = v; const r = sunFind(v, lastSunday()); Object.assign(b.sun, { id: r ? r.id : null, date: '', year: 0, ed: false, d: null, dirty: false }); renderSun(); }
});

/* ───────── 체험 자료: 최근 여덟 주의 출석과 보고서 몇 건(난수를 쓰지 않는다 — 늘 같은 모양) ───────── */
/* 체험판을 열 때 한 번: 예전 판에서 목장 보고서를 써 본 브라우저에는 카드의 기도제목에 "[목장 …]" 줄이 남아 있다.
   장년부 쪽을 끈 동안에는 그 줄을 거두고(보고서 자료는 그대로 둔다), 다시 켜면 보고서에서 다시 넣는다. 바뀐 것이 있으면 true */
function bookTidy() {
  const moks = DB.reports.filter(r => r.kind === 'mok'), before = JSON.stringify(DB.people.map(p => p.pray || ''));
  if (BOOKS_ADULT) syncPray(moks.flatMap(r => r.rows.map(x => x.pid)));
  else DB.people.forEach(p => { if (p.pray && p.pray.includes('[목장 ')) p.pray = p.pray.replace(PRAY_TAG, '').replace(/^\n+|\n+$/g, ''); });
  return before !== JSON.stringify(DB.people.map(p => p.pray || ''));
}
function seedBooks(db) {
  db.att = []; db.reports = []; db.books = 1;
  const DB0 = DB, IDX0 = IDX; DB = db; IDX = { person: new Map(db.people.map(p => [p.id, p])), house: new Map(db.houses.map(h => [h.id, h])) };   // 아래의 셈(bkPeople · sunAuto · syncPray)은 DB · IDX를 본다
  try {
    const ls = lastSunday(), suns = [7, 6, 5, 4, 3, 2, 1, 0].map(k => addDays(ls, -7 * k)), depts = [...db.lists.depts.filter(d => d !== ADULT), ...(BOOKS_ADULT ? [ADULT] : [])], of = d => bkPeople(d).sort((x, y) => ko(x.name, y.name));
    depts.forEach(d => { const ps = of(d); suns.forEach((s, w) => { const m = {}; ps.forEach((p, i) => { m[p.id] = i % 17 === 5 && w >= 2 ? 0 : i % 13 === 4 && w >= 6 ? 0 : (i * 7 + w * 3) % 6 === 0 ? 0 : 1; }); if (ps.length) db.att.push({ id: `${d}|${s}`, dept: d, date: s, m }); }); });
    const edu = depts.filter(d => d !== ADULT), plan = [[0, [0]], [1, [0, 1, 2]], [2, [1]], [3, [0, 1]]];   // 부서마다 낸 주(0 = 이번 주일): 한 부서는 이번 주 것이 없다
    plan.forEach(([di, ws]) => { const d = edu[di]; if (!d || !of(d).length) return; ws.forEach(k => { const date = addDays(ls, -7 * k), r = Object.assign(SUN0(), { id: sunId(d, date), dept: d, date, writer: '가상 교육전도사', mc: '가상 교육전도사', pray: '가상 학생', text: ['누가복음 2:8–14', '마태복음 1:18–25', '이사야 9:6–7'][k % 3], title: ['기쁜 소식', '임마누엘', '평화의 왕'][k % 3], preacher: '가상 교육전도사', notice: '가상 교사',
      g: ['32000', '', '10000', ''], newc: k === 0 ? [{ k: '새친구', n: '가상친구', s: '남', sc: '가상초', g: '4학년', by: '가상 학생', memo: '같은 반 친구. 보호자 연락처 받음' }] : [{}], care: [{}], tr: '6', ta: '5', tb: '1', tin: '가상 교사 다섯 분', tout: '가상 교사 한 분(출장)',
      act: '성탄 발표회 찬양 연습', meet: '성탄 발표회 순서 확정', note: '발표회 준비가 은혜롭게', nx: ['가상 교육전도사', '가상 학생', '가상 학생', '발표회 의상, 간식'], made: date, upBy: '가상 교육전도사', upAt: new Date(`${date}T14:20:00`).toISOString() }); r.auto = sunAuto(d, date); db.reports.push(r); }); });
    const moks = [...new Set(of(ADULT).map(mokOf))].filter(Boolean).sort(ko), PR = ['자녀의 진학과 믿음', '가족 구원', '건강 회복', '직장과 사업', '새 집에서의 신앙생활', '부모님의 건강'], NT = ['', '이사 준비 중', '새 직장에 출근', '', '자녀가 입시를 마침', ''];
    (BOOKS_ADULT ? moks.slice(0, 3) : []).forEach((mk, mi) => [0, 1].forEach(k => { const date = addDays(ls, -7 * k + 2 + mi); if (date > today()) return; const ps = of(ADULT).filter(p => p.parish === mk);
      const rows = ps.map((p, i) => { const a = (i + k * 2 + mi) % 5 === 4 ? 0 : 1; return { pid: p.id, n: p.name, a, note: a ? NT[(i + mi) % NT.length] : '', pray: a ? PR[(i + k + mi) % PR.length] : ['야근', '가족 모임', '병원 진료'][i % 3] }; }); while (rows.length < 10) rows.push({ pid: '', n: '', a: '', note: '', pray: '' });
      db.reports.push({ id: uid(), kind: 'mok', mok: mk, date, time: '19:30', place: `${ps[0] ? ps[0].name : '가상'} 댁`, leader: ps[0] ? ps[0].name : '', rows, op: '한 해 동안 감사했던 일을 한 가지씩 나누었습니다.', upBy: '가상 부목사', upAt: new Date(`${date}T21:00:00`).toISOString() }); }));
    syncPray(db.reports.filter(r => r.kind === 'mok').flatMap(r => r.rows.map(x => x.pid)));
  } finally { DB = DB0; IDX = IDX0; }
  try { localStorage.setItem(BOOKS_KEY, '1'); } catch (e) { /* 기억하지 못해도 쓰는 데는 지장 없다 */ }
  return db;
}
/* 출석부: 방향키로 칸 사이를 옮긴다(한 주를 따라 아래로 적어 내려가기 쉽게 — 16차 발견 435) · Ctrl+Z = 방금 날짜 단추로 채운 것 되돌리기 */
document.addEventListener('keydown', e => {
  const t = e.target; if (!/^Arrow(Up|Down|Left|Right)$/.test(e.key) || e.altKey || e.ctrlKey || e.metaKey || !t.matches || !t.matches('#att-table .att-c')) return;
  const td = t.closest('td'), tr = td.parentElement, i = [...tr.children].indexOf(td), side = e.key === 'ArrowLeft' || e.key === 'ArrowRight', back = e.key === 'ArrowLeft' || e.key === 'ArrowUp', step = x => (back ? x.previousElementSibling : x.nextElementSibling), cell = x => (side ? x : x.children[i]); let x = side ? td : tr;
  do { x = step(x); } while (x && !(cell(x) && cell(x).querySelector('.att-c')));
  if (x) { e.preventDefault(); cell(x).querySelector('.att-c').focus(); }
});
document.addEventListener('keydown', e => { if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.key.toLowerCase() !== 'z' || !bkUndo || S.view !== 'att' || !$('#modal').hidden || (e.target.matches && e.target.matches('input,textarea,select'))) return; e.preventDefault(); attUndo(); });
const bookDirty = () => BOOKS && !!S.bk && S.view === 'rep' && repCur().ed && repCur().dirty;   // 적던 보고서가 있다 — 창을 닫거나 새로 고칠 때 묻는다(16차 발견 430)
document.addEventListener('keydown', e => { const t = e.target; if (e.key !== 'Enter' || e.isComposing || !t.matches || !t.matches('textarea.bf:not(.tall):not(.tall2)')) return; e.preventDefault(); const all = $$('#bk-main [data-bk]'), i = all.indexOf(t); if (all[i + 1]) all[i + 1].focus(); });   // 한 줄 칸: Enter = 다음 칸
document.addEventListener('keydown', e => { if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 's' || !BOOKS || S.view !== 'rep' || !$('#modal').hidden) return; const c = repCur(); if (!c.ed) return; e.preventDefault(); repSave(); });   // 적는 중에 Ctrl+S = 저장(교적 카드와 같게)
