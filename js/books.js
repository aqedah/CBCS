'use strict';
/* ── 출석부 · 주일 보고서 · 목장 보고서 (2026-12-19 교역자: "견본은 직접 사용할 수 있도록 체험판 앱에 넣어보세요") ──
   2026-12-22 교역자: "교육부에 출석부와 보고서를 넣으세요." → 서버로 들어온 화면에도 켰다(교육부 쪽만). 저장 자리는 js/store.js의 booksIn · booksOut. 부서 계정은 자기 부서 것만.
   · 출석부 = 예배 출석. 목장(반)별로 묶는다 — 교적 카드의 목장 칸(장년부는 목장, 교육부는 목장/반)을 그대로 읽으므로 카드에서 목장을 편성하면 출석부도 따라 바뀐다.
       DB.att = [{ id: '소속|주일 날짜', dept, date, m: { 사람 id: 1(출석) | 0(결석) } }]
   · 보고서 DB.reports = [{ id, kind: 'sun'(교육부 주일 보고서) | 'mok'(장년부 목장 보고서), … }]
       주일 보고서의 출석 현황 · 반별 출석 · 장기결석자는 출석부에서 셈해 저장할 때 함께 적어 둔다(auto — 나중에 명단이 바뀌어도 낸 보고서는 그대로).
       목장 보고서의 기도제목은 그분 카드의 기도제목 칸 첫 줄에 "[목장 26.12.17] …"로 넣는다(가장 최근 보고서 것 하나 · 연도를 함께). */
const BOOKS = true;
/* 2026-12-19 교역자: "장년부에서 출석부와 목장보고서 항목은 지웁니다(서버에는 둡니다). 교육부는 둡니다."
   → 장년부 쪽에서는 출석부 · 보고서 탭을 보이지 않는다. 코드(장년부 예배 출석부 · 목장 보고서 · 기도제목 ↔ 카드)와 시험은 그대로 둔다.
     체험판 주소에 &books=all 을 붙이면 장년부 쪽도 켜진다(시험이 그렇게 연다). 다시 살릴 때는 아래 한 줄을 BOOKS 로 바꾸면 된다. */
const BOOKS_ADULT = DEMO && new URLSearchParams(location.search).get('books') === 'all';
const bookOn = () => BOOKS && !Store.bookOff && (S.side === 'e' || BOOKS_ADULT);   // 지금 보는 쪽에서 출석부 · 보고서를 쓰는가
/* 탭의 차례(2026-12-19 밤 교역자: "명단, 출석부, 주일 보고서, 현황, 자료, 설정 순서가 실무자에게 직관적"): 교적 카드 · 명단 · 출석부 · 보고서 · 현황 · 설정. 장년부 쪽에서는 출석부 · 보고서 탭이 없다 */
function bookTabs() {
  ['att', 'rep'].forEach(v => { const t = document.querySelector(`.tab[data-view="${v}"]`); if (t) t.hidden = !bookOn(); });   // 장년부 쪽 · 서버 화면에는 없다
  const w = document.getElementById('tab-rep-w'); if (w) w.textContent = S.side === 'a' && BOOKS_ADULT ? '목장 ' : '';   // 교육부 쪽은 "보고서"(주일 · 월별)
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
/* 부서의 차례(2026-12-22 교역자): 영유치부 · 초등부 · 중고등부 · 청년부. 그 밖의 부서는 그 뒤 */
const EDU_ORD = ['영유치부', '초등부', '중고등부', '청년부'], bkDepts = () => { const at = d => { const i = EDU_ORD.indexOf(d); return i < 0 ? 99 : i; }; return (ME.all ? DB.lists.depts.filter(d => d !== ADULT) : ME.depts).slice().sort((a, b) => at(a) - at(b)); };
/* 반(목장) 편성: DB.reports에 { id: 'cls|부서', kind: 'cls', dept, gs: [{ n: 반 이름, t: 담임 }] } 한 건 — 반의 차례 · 담임 · 아직 학생이 없는 반. 누가 어느 반인지는 교적 카드의 목장/반 칸(p.group) 그대로 */
/* gs의 l · s = 목장리더 · 부리더의 사람 id(청년부 — js/cls.js), m = 비고. 리더가 그 목장을 떠났거나 카드의 이름이 바뀌었으면 읽을 때 바로잡는다 */
const clsRec = (dept, y) => (DB.reports || []).find(x => x.dept === dept && (y && y !== uYear() ? x.kind === 'clsY' && +x.y === y && !x.past : x.kind === 'cls')) || null;   // y = 어느 해의 편성(js/year.js). 비우면 지금 것
const sameName = (p, dept) => (DB.people.some(q => q !== p && !q.shadow && q.status === '재적' && q.dept === dept && q.name === p.name) ? nameOf(bkPeople(dept))(p) : p.name);   // 같은 부서에 이름이 같은 분이 있으면 구별 표시까지(29차 발견 853)
const clsFix = (x, dept, y) => { if (!x.l && !x.s) return x; const at = id => { const p = id && IDX.person.get(id); return p && !p.shadow && p.status === '재적' && (y ? (y > YEAR() && yrMove(p, y)) || p.dept : p.dept) === dept && (y ? cuAt(p, y) : p.group || '') === x.n ? p : null; }, L = at(x.l), s = at(x.s); return Object.assign({}, x, { t: x.l ? (L ? sameName(L, dept) : '') : x.t, l: L ? L.id : '', s: s ? s.id : '' }); };
const clsOf = (dept, y) => { const r = clsRec(dept, y) || (y ? clsRec(dept) : null); return r && Array.isArray(r.gs) ? r.gs.map(x => clsFix(x, dept, y)) : []; };   // 다음 해 것을 아직 손대지 않았으면 지금 편성에서 시작한다
const bkDept = () => (S.side === 'a' ? ADULT : bk().dept);
const bkPeople = dept => DB.people.filter(p => !p.shadow && p.status === '재적' && (dept === ADULT ? !isSchool(p) : p.dept === dept));
const bkGroups = (ps, dept) => { const od = dept ? clsOf(dept).map(x => x.n) : [], at = g => { const i = od.indexOf(g); return i < 0 ? 999 : i; }, g = [...new Set(ps.map(mokOf))].sort((a, b) => at(a) - at(b) || ko(a, b)); return g.includes(NOGRP) ? [...g.filter(Boolean), NOGRP] : g; };   // 목장(반) 이름 차례, 비어 있는 묶음은 맨 끝
const grpName = (g, dept) => (g === BK_GONE ? '지금은 이 명단에 없는 분' : g || `${dept === ADULT || S.side === 'a' ? '목장' : TERMS(dept || bkDept()).cls} 없음`);
const ATT_MODES = ['week', 'month', 'cls'], attMode0 = () => { try { const m = localStorage.getItem('cbcs-att-mode'); return ATT_MODES.includes(m) && m !== 'cls' ? m : 'week'; } catch (e) { return 'week'; } };   // 출석부를 어떻게 볼지는 이 브라우저가 기억한다
function bk() {
  if (!S.bk) S.bk = { mode: attMode0(), wk: lastSunday(), pick: new Set(), ym: today().slice(0, 7), dept: '', grp: '', kind: 'sun', sun: { id: null, date: '', year: 0, ed: false, d: null, dirty: false }, mon: { id: null, year: 0, yearOn: '', ed: false, d: null, dirty: false }, mok: { mok: '', id: null, ed: false, d: null, dirty: false } };
  const ds = bkDepts(); if (!ds.includes(S.bk.dept)) S.bk.dept = ds[0] || ''; return S.bk;
}
/* 출석부에 적힌 사람: 지금 볼 수 있는 카드, 없으면 그때 적은 이름(부서만 보는 분에게 진급해 간 학생 — DB.gone) */
const bkWho = id => { const p = IDX.person.get(id); return p && !p.shadow ? p : (DB.gone && DB.gone.get(id)) || null; };
const bkMe = () => (DEMO ? '체험하는 나' : ME.name || ME.label || '');

/* 한 부서에 이름이 똑같은 분이 있을 때만 이름 뒤에 태어난 해(그것도 같으면 생일)를 붙인다 — 이미 A · B로 나눠 적은 이름은 서로 다른 이름이라 그대로다(26차 발견 784) */
function nameOf(ps) {
  const by = new Map(), out = new Map(); ps.forEach(p => { if (!by.has(p.name)) by.set(p.name, []); by.get(p.name).push(p); });
  by.forEach(L => { const yr = p => (p.birth || '').slice(2, 4), full = L.length > 1 && new Set(L.map(yr)).size < L.length; L.forEach(p => { const b = p.birth || ''; out.set(p.id, L.length < 2 || !yr(p) ? p.name : `${p.name}(${full && b.length === 10 ? `${yr(p)}.${+b.slice(5, 7)}.${+b.slice(8)}` : `${yr(p)}년생`})`); }); });
  return p => out.get(p.id) || p.name;
}

/* ───────── 출석부 ───────── */
const attId = (dept, date) => `${dept}|${date}`;
const attDocs = dept => DB.att.filter(d => d.dept === dept).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
const attClean = d => { if (d && !Object.keys(d.m).length) DB.att = DB.att.filter(x => x !== d); };   // 적힌 것이 하나도 없는 주는 남기지 않는다("적지 않은 주"와 같게)
/* 그 주 출석 표시의 지문 — 낸 보고서 뒤에 출석부가 바뀌었는지 볼 때 쓴다(사람 · 표시가 같으면 같은 값) */
const attSig = m => { const ks = Object.keys(m).sort(), s = ks.map(k => `${k}:${m[k]}`).join(','); let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return `${ks.length}.${(h >>> 0).toString(36)}`; };
const attOther = (dept, date, pid) => { if (!date) return ''; const d = DB.att.find(x => x.date === date && x.dept !== dept && x.m[pid] != null); return d ? d.dept : ''; };
function attDoc(dept, date, make) { let d = DB.att.find(x => x.id === attId(dept, date)); if (!d && make) { d = { id: attId(dept, date), dept, date, m: {} }; DB.att.push(d); } return d; }
/* 이어서 빠진 주 수와 마지막으로 나온 날(upto까지). 적지 않은 주는 세지 않고 건너뛴다 */
function attStreak(docs, pid, upto) { let n = 0, last = ''; for (let i = docs.length - 1; i >= 0; i--) { const d = docs[i]; if (upto && d.date > upto) continue; const v = d.m[pid]; if (v === 1) { last = d.date; break; } if (v === 0) n++; } return { n, last }; }
/* 옮긴 분의 표시를 잘못 눌러 지워도 그 줄은 남는다(다시 누를 수 있게 — 28차 발견 821). stay = ['부서|주일|사람'] */
const stayOf = (dept, suns) => (bk().stay || []).map(x => x.split('|')).filter(x => x[0] === dept && suns.includes(x[1])).map(x => x[2]), stayAdd = (p, date) => { const b = bk(), dept = bkDept(); if (p.status !== '재적' || p.moved || (dept === ADULT ? isSchool(p) : p.dept !== dept)) b.stay = [...new Set([...(b.stay || []), `${dept}|${date}|${p.id}`])]; };
function attModel(whole) {   // whole = 한 달 전체의 기준(인쇄 · 엑셀은 어느 주를 보고 있었든 같다 — 27차 발견 807)
  const b = bk(), dept = bkDept(), [y, m] = b.ym.split('-').map(Number), suns = sundaysIn(y, m), td = today(), all = bkPeople(dept), groups = bkGroups(all, dept);
  if (b.grp !== '*' && b.grp && !groups.includes(b.grp)) b.grp = '';
  const pick = b.grp === '*' ? NOGRP : b.grp, shown = b.grp ? groups.filter(g => g === pick) : groups, docs = attDocs(dept), yd = docs.filter(d => d.date.slice(0, 4) === String(y) && d.date <= td), byDate = new Map(docs.map(d => [d.date, d]));
  const asof = !whole && attModeOf() === 'week' && suns.includes(b.wk) ? b.wk : suns.filter(s => s <= td).pop() || (suns[0] > td ? td : suns[suns.length - 1]);   // 주별 적기에서는 고른 주일까지만(26차 발견 780)
    // 연속 결석을 세는 기준 날: 보는 달의 마지막(지난) 주일
  const row = p => { const marks = suns.map(s => (byDate.get(s) ? byDate.get(s).m[p.id] : undefined)), rec = marks.filter(v => v != null).length, here = marks.filter(v => v === 1).length, yr = yd.filter(d => d.m[p.id] != null), st = attStreak(docs, p.id, asof);
    return { p, marks, month: rec ? `${here}/${rec}` : '', year: yr.length ? `${yr.filter(d => d.m[p.id] === 1).length}/${yr.length}` : '', streak: st.n }; };
  const rows = shown.map(g => ({ g, ps: all.filter(p => mokOf(p) === g).sort((a, c) => ko(a.name, c.name)).map(row) }));
  /* 해가 바뀌어 진급하거나 제적된 분: 그 달에 출석이 적혀 있으면 맨 끝 묶음에 그대로 보인다(지난 달의 합계가 달라지지 않게) */
  const cur = new Set(all.map(p => p.id)), left = b.grp ? [] : [...new Set([...suns.flatMap(s => (byDate.get(s) ? Object.keys(byDate.get(s).m) : [])), ...(whole ? [] : stayOf(dept, suns))])].filter(id => !cur.has(id)).map(bkWho).filter(Boolean).sort((a, c) => ko(a.name, c.name));
  if (left.length) rows.push({ g: BK_GONE, ps: left.map(row) });
  const ps = rows.flatMap(r => r.ps);
  return { nm: nameOf(ps.map(r => r.p)), b, dept, y, m, suns, td, all, groups, rows, ps, left: left.length, tot: suns.map((s, i) => (ps.some(r => r.marks[i] != null) ? ps.filter(r => r.marks[i] === 1).length : null)) };
}
const attMark = v => (v === 1 ? '○' : v === 0 ? '×' : '');
const attMemo = (g, r) => (g.g === BK_GONE ? (r.p.moved ? '옮김' : r.p.status !== '재적' ? r.p.status : `→ ${isSchool(r.p) ? r.p.dept : ADULT}`) : r.streak >= 2 ? `${r.streak}주 연속 결석` : '');   // 지금은 명단에 없는 분: 어디로 갔는지(셋째 칸은 다른 줄과 같이 성별 · 직분 — 16차)
/* 인쇄: 묶음(반 · 목장)마다 표 하나. 반 이름과 날짜가 표의 머리라, 다음 쪽으로 넘어가도 되풀이된다(26차 발견 789) */
function attTableHTML(M) {
  const third = M.dept === ADULT ? '직분' : '성별', W = [5, 16, 8, 9, 9, 9, 9, 9, 8, 8, 10], slots = [0, 1, 2, 3, 4], cg = `<colgroup>${W.map(w => `<col style="width:${w}%">`).join('')}</colgroup>`; let no = 0;
  const card = g => `<table class="attp">${cg}<thead><tr class="grp"><th colspan="2" class="l">${esc(grpName(g.g, M.dept))} <small>${g.ps.length}명</small></th><th>${third}</th>${slots.map(i => `<th class="${!M.suns[i] || M.suns[i] > M.td ? 'fut' : ''}">${M.suns[i] ? md(M.suns[i]) : ''}${M.suns[i] && g.ps.some(r => r.marks[i] != null) ? ` <small>(${g.ps.filter(r => r.marks[i] === 1).length}명)</small>` : ''}</th>`).join('')}<th>이달</th><th>${M.y}년</th><th>메모</th></tr></thead><tbody>${g.ps.map(r => `<tr><td>${++no}</td><td class="l">${esc(M.nm(r.p))}</td><td>${esc(M.dept === ADULT ? officeKind(r.p.office) : r.p.sex)}</td>${slots.map(i => `<td${!M.suns[i] || M.suns[i] > M.td ? ' class="fut"' : ''}>${attMark(r.marks[i])}</td>`).join('')}<td>${r.month}</td><td>${r.year}</td><td class="memo l">${esc(attMemo(g, r))}</td></tr>`).join('')}</tbody></table>`;
  return M.rows.map(card).join('') + (M.rows.length > 1 ? `<table class="attp all">${cg}<tbody><tr class="sum"><td colspan="3">전체 출석 / ${M.ps.length}명</td>${slots.map(i => `<td>${M.tot[i] == null ? '' : M.tot[i]}</td>`).join('')}<td></td><td></td><td></td></tr></tbody></table>` : '');
}
/* 화면의 출석부: 묶음(목장 · 반)마다 작은 표 하나 — 넓은 화면에서는 여러 묶음이 옆으로 나란히 선다(2026-12-19 교역자: "출석부는 PC로 보면 칸이 낭비").
   맨 앞은 묶음별 출석 수를 모은 "전체" 표. 전체 표의 날짜 = 그 주의 빈 칸 모두, 묶음 표의 날짜 = 그 묶음만. 인쇄 · 엑셀은 전처럼 한 표(attTableHTML) */
const attMemoShort = (g, r) => (g.g === BK_GONE ? attMemo(g, r) : r.streak >= 2 ? `${r.streak}주 연속` : '');
function attCardsHTML(M, noSum) {
  const adult = M.dept === ADULT, slots = [0, 1, 2, 3, 4], ok = i => M.suns[i] && M.suns[i] <= M.td;
  const cols = `<colgroup><col class="c-n"><col class="c-s${adult ? ' wide' : ''}">${slots.map(() => '<col class="c-d">').join('')}<col class="c-m"><col class="c-y"><col class="c-x"></colgroup>`;
  const head = (act, g, tip) => slots.map(i => { const s = M.suns[i]; return !s ? '<th class="fut"></th>' : s > M.td ? `<th class="fut">${md(s)}</th>` : `<th><button type="button" class="att-h" data-act="${act}" data-date="${s}"${g == null ? '' : ` data-g="${esc(g)}"`} title="${esc(tip(s))}" aria-label="${esc(tip(s))}">${md(s)}</button></th>`; }).join('');
  const cnt = (ps, i) => (M.suns[i] && ps.some(r => r.marks[i] != null) ? ps.filter(r => r.marks[i] === 1).length : '');
  const sum = `<section class="att-card sum" aria-label="전체"><table class="attb">${cols}<thead><tr><th class="l">전체 <small>${M.ps.length}명</small></th><th></th>${head('b-fill', null, s => `${md(s)} — 모두 출석 · 모두 결석 · 모두 지우기`)}<th></th><th></th><th></th></tr></thead>
    <tbody>${M.rows.map(g => `<tr><td class="l" colspan="2">${esc(grpName(g.g, M.dept))} <small>${g.ps.length}명</small></td>${slots.map(i => `<td${ok(i) ? '' : ' class="fut"'}>${cnt(g.ps, i)}</td>`).join('')}<td></td><td></td><td></td></tr>`).join('')}</tbody>
    <tfoot><tr><th class="l" colspan="2">출석 / ${M.ps.length}명</th>${slots.map(i => `<td>${M.tot[i] == null ? '' : M.tot[i]}</td>`).join('')}<td></td><td></td><td></td></tr></tfoot></table></section>`;
  const card = g => { const gone = g.g === BK_GONE, name = gone ? '명단에 없는 분' : grpName(g.g, M.dept);
    return `<section class="att-card${gone ? ' gone' : ''}" aria-label="${esc(name)}"><table class="attb">${cols}<thead><tr class="grp"><th class="l" colspan="2" title="${esc(grpName(g.g, M.dept))}">${esc(name)} <small>${g.ps.length}명</small></th>${gone ? slots.map(i => `<th class="${ok(i) ? '' : 'fut'}">${M.suns[i] ? md(M.suns[i]) : ''}</th>`).join('') : head('b-fillg', g.g, s => `${name} ${md(s)} — 모두 출석 · 모두 결석 · 모두 지우기`)}<th>이달</th><th title="${M.y}년에 나온 주 / 적은 주">${String(M.y).slice(2)}년</th><th title="이어서 빠진 주">결석</th></tr></thead>
    <tbody>${g.ps.map(r => `<tr><td class="l"><button class="lk" data-act="r-open" data-hid="${r.p.hid}" data-mid="${r.p.id}">${esc(M.nm(r.p))}</button></td><td>${esc(adult ? officeKind(r.p.office) : r.p.sex)}</td>${slots.map(i => { const s = M.suns[i], v = r.marks[i];
      const od = attOther(M.dept, s, r.p.id);   // 그날 다른 부서 출석부에 적혀 있다(진급 전 주일 — 18차 발견 558)
      return !s || s > M.td ? '<td class="fut"></td>' : `<td class="ac"><button type="button" class="att-c${v === 0 ? ' off' : ''}${od ? ' oth' : ''}" data-act="b-att" data-pid="${r.p.id}" data-date="${s}"${od ? ` title="${esc(od)} 출석부에도 적혀 있습니다"` : ''} aria-label="${esc(M.nm(r.p))} ${md(s)} ${v === 1 ? '출석' : v === 0 ? '결석' : '아직 안 적음'}${od ? ` · ${esc(od)} 출석부에도 적힘` : ''}">${attMark(v)}</button></td>`; }).join('')}<td>${r.month}</td><td>${r.year}</td><td class="memo" title=""${esc(attMemo(g, r))}">${esc(attMemoShort(g, r))}</td></tr>`).join('')}</tbody>
    <tfoot><tr><th class="l" colspan="2">출석</th>${slots.map(i => `<td>${cnt(g.ps, i)}</td>`).join('')}<td></td><td></td><td></td></tr></tfoot></table></section>`; };
  return (M.b.grp || noSum ? '' : sum) + M.rows.map(card).join('');
}
/* 부서 고르기: 펼침 메뉴 대신 알약 단추(2026-12-24 교역자: "부서가 네 개 밖에 없으니까"). 출석부 · 보고서가 함께 쓴다 */
const deptPills = k => `<div class="bk-pills" role="group" aria-label="부서" data-bksel="${k}">${bkDepts().map(d => `<button type="button" class="chip${d === bk().dept ? ' on' : ''}" data-act="b-dept" data-k="${k}" data-v="${esc(d)}" aria-pressed="${d === bk().dept}">${esc(d)}</button>`).join('')}</div>`;
function renderAtt() {
  const b = bk(), ds = bkDepts();
  $('#main').innerHTML = `<div class="page fixed" id="att-page">
    <header class="page-head"><h1>${S.side === 'a' ? '예배 출석부' : '출석부'}</h1>${S.side === 'e' && ds.length > 1 ? deptPills('dept') : S.side === 'e' ? `<b class="bk-dept">${esc(b.dept)}</b>` : ''}
      <div class="bk-seg" role="group" aria-label="보기">${[['week', '주별 적기'], ['month', '한 달 보기'], ...(S.side === 'e' ? [['cls', `${TERMS(b.dept).cls} 편성`]] : [])].map(([k, t]) => `<button type="button" class="${attModeOf() === k ? 'on' : ''}" data-act="b-mode" data-k="${k}" aria-pressed="${attModeOf() === k}">${t}</button>`).join('')}</div>
      <span class="att-nav" id="att-nav"><button type="button" class="btn sm" data-act="b-mon" data-d="-1" aria-label="이전">◀</button><b id="att-ym"></b><button type="button" class="btn sm" data-act="b-mon" data-d="1" aria-label="다음">▶</button><button type="button" class="btn sm" data-act="b-mon" data-d="0" id="att-now">이번 달</button></span>
      <span class="sp"></span><button type="button" class="btn" data-act="b-att-more">더 보기</button></header>
    <div class="att-box" id="att-box"><div id="att-grps"></div>
    <div class="att-pane"><p class="bk-hint" id="att-hint"></p>
    <div class="att-wrap" id="att-sheet"><div class="att-2" id="att-table"></div></div></div></div>
    <div class="r-foot" id="att-foot"></div></div>`;
  drawAtt();
  const k = b.back; b.back = null; if (k && k.key === attKey()) { const sh = $('#att-sheet'); sh.scrollTop = k.top; const t = $(`#att-table .lk[data-mid="${k.pid}"]`); if (t) { t.focus({ preventScroll: true }); const r = t.getBoundingClientRect(), w = sh.getBoundingClientRect(); if (r.top < Math.max(w.top, 0) + 70 || r.bottom > Math.min(w.bottom, innerHeight)) t.scrollIntoView({ block: 'center' }); } }
}
/* 출석부에서 보고서 탭으로 갈 때: 보던 그 주일의 보고서로(12/20 출석을 마쳤는데 12/13 보고서가 열리던 것 — 26차 발견 770) */
function bookFromAtt() { if (S.view !== 'att' || S.side !== 'e' || attModeOf() !== 'week') return; Object.assign(bk().sun, { id: null, date: bk().wk, year: 0 }); }
/* 출석부에서 이름을 눌러 교적을 보러 갈 때의 자리(26차 발견 790) */
const attKey = () => { const b = bk(); return [S.side, b.dept, attModeOf(), attModeOf() === 'month' ? b.ym : b.wk, b.grp, b.only || ''].join('|'); };
document.addEventListener('click', e => { const t = e.target.closest && e.target.closest('#att-table .lk[data-mid]'); if (t) bk().back = { key: attKey(), pid: t.dataset.mid, top: $('#att-sheet').scrollTop }; }, true);
const attModeOf = () => (S.side !== 'e' && bk().mode === 'cls' ? 'week' : bk().mode);
function drawAtt(focus) {
  const mode = attModeOf(); $('#att-table').className = mode === 'cls' ? 'att-cls' : 'att-2'; $('#att-nav').style.visibility = mode === 'cls' ? 'hidden' : ''; $('#att-ym').classList.toggle('w', mode === 'week'); $('#att-now').textContent = mode === 'week' ? '이번 주' : '이번 달'; { const g = $('#att-grps'), t = mode !== 'cls'; g.className = t ? 'att-tabs' : 'chips-row'; if (t) { g.setAttribute('role', 'group'); g.setAttribute('aria-label', '묶음 고르기'); } $('#att-box').classList.toggle('tb', t); }
  if (mode === 'cls') return drawCls(); if (mode === 'week') bk().ym = bk().wk.slice(0, 7);
  const M = attModel(), b = M.b, sh = $('#att-sheet'), top = sh ? sh.scrollTop : 0, cls = M.dept === ADULT ? '목장' : TERMS(M.dept).cls;
  $('#att-ym').textContent = `${M.y}년 ${M.m}월`;
  if (mode === 'week') $('#att-ym').textContent = `${M.y}년 ${md(b.wk)} 주일`;
  const early = mode === 'week' && b.wk < lastSunday() && M.ps.length && !attDocs(M.dept).some(x => x.date < b.wk && Object.keys(x.m).length);   // 앞선 기록이 없어 그때 명단을 알 수 없는 주(885)
  const fst = new Map(), lt = mode === 'week' && !early && b.wk < lastSunday() ? attLate(M.dept, b.wk) : null; if (lt) attDocs(M.dept).forEach(x => Object.keys(x.m).forEach(id => { if (!fst.has(id) || x.date < fst.get(id)) fst.set(id, x.date); })); const nw = lt ? bkPeople(M.dept).filter(p => fst.has(p.id) && fst.get(p.id) > b.wk && !lt.has(p.id)).length : 0;   // 앞선 기록이 몇 분 것뿐인 주(910)
  $('#att-hint').textContent = nw ? `이 주보다 앞서 적은 출석이 없는 분이 ${nw}명 있습니다. "모두 출석"을 누르면 그분들도 적히니, 이 주 뒤에 온 분은 다시 눌러 비워 주세요.` : early ? `이 주보다 앞서 적은 출석이 없습니다. "모두 출석"을 누르면 지금 명단 ${M.ps.length - M.left}명에게 적히니, 이 주 뒤에 온 분은 다시 눌러 비워 주세요.` : mode === 'week' ? '"모두 출석"을 누른 뒤 빠진 분만 누르세요. 누를 때마다 ○ → 결석 → 빈칸. 바로 저장됩니다.' : `날짜를 누르면 그 주를 모두 출석 · 결석으로 적거나 지웁니다(${cls} 표의 날짜는 그 ${cls}만). 칸은 누를 때마다 ○ → × → 빈칸.`;
  /* 반(목장) 고르기는 아래 표에 붙은 탭(2026-12-24 교역자: "반별 알약단추를 아래의 표랑 탭으로 만들어서 합치세요") */
  { const wd = mode === 'week' ? attDoc(M.dept, b.wk) || { m: {} } : null, tab = (g, on, t, ps) => { const v = k => ps.filter(p => wd.m[p.id] === k).length, l = wd ? ps.length - v(1) - v(0) : 0; return `<button type="button" class="att-tab${on ? ' on' : ''}" data-act="b-grp" data-g="${esc(g)}" aria-pressed="${on}">${esc(t)} ${l ? `<small class="left">안 적음 ${l}</small>` : `<small>${wd ? `${v(1)}/${ps.length}` : ps.length}</small>`}</button>`; }; $('#att-box').classList.toggle('one', !!b.grp);
    $('#att-grps').innerHTML = tab('', !b.grp, '전체', M.all) + M.groups.map(g => tab(g || '*', g ? b.grp === g : b.grp === '*', grpName(g, M.dept), M.all.filter(p => mokOf(p) === g))).join('');
    const w = $('#att-grps'), t = $('#att-grps .on'); if (t && w.scrollWidth > w.clientWidth && (t.offsetLeft < w.scrollLeft || t.offsetLeft + t.offsetWidth > w.scrollLeft + w.clientWidth)) w.scrollLeft = t.offsetLeft - (w.clientWidth - t.offsetWidth) / 2; }
  $('#att-table').innerHTML = mode === 'week' ? attWeekHTML(M) : attMonthHTML(M); sh.scrollTop = top;
  $('#att-foot').innerHTML = M.ps.length ? `<b>${M.ps.length - M.left}명</b> · ${M.rows.length - (M.left ? 1 : 0)}개 ${cls}${M.left ? ` · 지금은 명단에 없는 분 ${M.left}명` : ''} ${mode === 'week' ? '' : ` · ○ 출석 · × 결석 · 빈칸은 아직 적지 않은 주 · ${M.y}년 = 그해에 나온 주 / 적은 주`} · ${cls}은 ${S.side === 'e' ? `"${cls} 편성"에서` : '교적 카드에서'} 바꿉니다` : `재적 교인이 없습니다. 교적 카드에서 ${S.side === 'a' ? '장년부' : esc(b.dept)} 카드를 먼저 적어 주세요.`;
  if (focus && focus.v != null) { const t = $(`#att-table .wk-p[data-pid="${focus.pid}"]`); if (t) t.focus({ preventScroll: true }); }
  else if (focus) { const t = $$(`#att-table [data-act="${focus.act}"][data-date="${focus.date}"]`).find(x => (focus.pid ? x.dataset.pid === focus.pid : focus.g != null ? x.dataset.g === focus.g : true)); if (t) t.focus({ preventScroll: true }); }
}
/* 결석 사유는 그 주 출석에 함께 적는다(2026-12-24 교역자: "1-2번 다 하세요"): 출석 문서의 w = { 사람: 사유 }. 보고서를 쓸 때 그대로 넘어간다 */
const attWhy = (dept, date, pid) => { const d = attDoc(dept, date); return (d && d.w && d.w[pid]) || ''; };
const attWhySet = (dept, date, pid, v) => { const d = attDoc(dept, date); if (!d) return; if (!d.w) d.w = {}; if (v) d.w[pid] = v; else delete d.w[pid]; if (!Object.keys(d.w).length) delete d.w; };
const WHYS = ['여행', '아픔', '일', '학업', '다른 교회 출석', '연락 안 됨'], whyList = () => `<datalist id="why-l">${WHYS.map(w => `<option value="${w}"></option>`).join('')}</datalist>`;
/* 주별 적기: 이름 한 칸을 누를 때마다 ○ → 결석 → 빈칸(한 달 보기와 같은 차례). 목장마다 "모두 출석" 뒤에 빠진 분만 누른다 */
function attWeekHTML(M) {
  const s = M.b.wk, i = M.suns.indexOf(s), cls = M.dept === ADULT ? '목장' : TERMS(M.dept).cls, tch = new Map(clsOf(M.dept).map(q => [q.n, q.t])); if (!M.ps.length) return '';
  const n = (ps, v) => ps.filter(r => (v == null ? r.marks[i] == null : r.marks[i] === v)).length, live = M.rows.filter(g => g.g !== BK_GONE).flatMap(g => g.ps), bl = n(live, null);
  const tile = (g, r) => { const v = r.marks[i], od = attOther(M.dept, s, r.p.id), nm = M.nm(r.p), memo = g.g === BK_GONE ? attMemo(g, r) : od ? `${od} 출석부에도 적힘` : '', t = v === 1 ? '○' : v === 0 ? (r.streak >= 2 ? `${r.streak}주째` : '결석') : od ? esc(od) : '';
    return `<button type="button" class="wk-p ${v === 1 ? 'y' : v === 0 ? 'x' : 'n'}" data-act="b-wk" data-pid="${r.p.id}" data-v="${v == null ? 1 : 0}" title="${esc(memo)}" aria-label="${esc(nm)} ${v === 1 ? '출석' : v === 0 ? '결석' : '아직 안 적음'}${memo ? ' · ' + esc(memo) : ''}"><b>${esc(nm)}</b><span>${t}</span></button>`; };
  const cards = M.rows.map(g0 => { const ps = g0.g === BK_GONE ? g0.ps.filter(r => r.marks[i] != null || stayOf(M.dept, [s]).includes(r.p.id)) : g0.ps; if (!ps.length) return ''; const gone = g0.g === BK_GONE, nm = gone ? '명단에 없는 분' : grpName(g0.g, M.dept), t = tch.get(g0.g), l = n(ps, null);
    return `<section class="wk-g" aria-label="${esc(nm)}"><header><h2>${esc(nm)}</h2><small>${l === ps.length ? `${ps.length}명` : `출석 ${n(ps, 1)} · 결석 ${n(ps, 0)}${l ? ` · 안 적음 ${l}` : ''}`}${t ? ` · ${esc(t)}` : ''}</small><span class="sp"></span>${gone || !l || M.rows.length < 2 ? '' : `<button type="button" class="btn sm" data-act="b-wk-all" data-g="${esc(g0.g)}" data-v="1" title="이 ${cls}의 빈 칸을 모두 출석으로">모두 출석</button>`}</header><div class="wk-ps">${ps.map(r => tile({ g: g0.g }, r)).join('')}</div></section>`; }).join('');
  return `<div class="wk-main"><div class="wk-do">${bl ? `<button type="button" class="btn primary" data-act="b-wk-all" data-v="1">${bl === live.length ? '모두 출석' : `안 적은 ${bl}명 모두 출석`}</button>` : '<b>모두 적었습니다.</b>'}</div>${cards}</div>${attSideHTML(M, s)}`;
}
/* 오른쪽: 그 주의 결석자. 3주를 넘겨 빠진 분이 먼저. 사유는 여기서 바로 적는다 */
function attSideHTML(M, s) {
  const i = M.suns.indexOf(s), docs = attDocs(M.dept), edu = S.side === 'e', all = M.rows.filter(g => g.g !== BK_GONE).flatMap(g => g.ps), gone = M.rows.filter(g => g.g === BK_GONE).flatMap(g => g.ps).filter(r => r.marks[i] != null), ps = [...all, ...gone], n = v => ps.filter(r => r.marks[i] === v).length, bl = all.filter(r => r.marks[i] == null).length;
  const ab = ps.filter(r => r.marks[i] === 0).map(r => ({ r, s: attStreak(docs, r.p.id, s) })).sort((a, c) => c.s.n - a.s.n || ko(a.r.p.name, c.r.p.name));
  const row = ({ r, s: k }) => { const p = r.p, nm = M.nm(p); return `<div class="ab"><div class="ab-n"><button type="button" class="lk" data-act="r-open" data-hid="${p.hid}" data-mid="${p.id}" title="카드 열기">${esc(nm)}</button><small${k.n > 3 ? ' class="bad"' : ''}>${k.n >= 2 ? `${k.n}주째${k.last ? ` · 마지막 ${md(k.last)}` : ''}` : esc(gone.includes(r) ? attMemo({ g: BK_GONE }, r) : grpName(mokOf(p), M.dept))}</small></div><input data-attw="${p.id}" data-date="${s}" value="${esc(attWhy(M.dept, s, p.id))}" list="why-l" maxlength="60" placeholder="사유" autocomplete="off" aria-label="${esc(nm)} 결석 사유">${p.phone ? `<a class="btn sm" href="tel:${esc(p.phone.replace(/[^\d+]/g, ''))}" title="${esc(p.phone)}" aria-label="${esc(nm)} 전화">전화</a>` : '<span></span>'}</div>`; };
  const L = ab.filter(x => x.s.n > 3), N = ab.filter(x => x.s.n <= 3), sec = (t, X, c) => (X.length ? `<h3${c ? ` class="${c}"` : ''}>${t}</h3>${X.map(row).join('')}` : '');
  return `<aside class="wk-side" aria-label="결석자"><div class="wk-sum"><h2>${attModeOf() === 'month' ? `${md(s)} ` : ''}결석 <b>${n(0)}</b>명</h2><small>출석 ${n(1)} · 안 적음 ${bl} · 모두 ${ps.length}명${gone.length ? ` (옮긴 분 ${gone.length}명 포함)` : ''}</small></div>
    <div class="wk-abs">${sec('먼저 연락할 분 · 3주 넘게 결석', L, 'bad')}${sec(L.length ? '이번 주 결석' : '결석한 분', N)}${ab.length ? '' : `<p class="wk-none">${n(1) ? '결석한 분이 없습니다.' : '아직 적지 않았습니다.'}</p>`}</div>${edu ? `<button type="button" class="btn primary wk-go" data-act="b-go-rep" data-date="${s}">${md(s)} 보고서 ${sunFind(M.dept, s) ? '열기' : '쓰기'}</button>` : ''}${whyList()}</aside>`;
}
const attMonSun = M => { const L = M.suns.filter(x => x <= M.td); return L.filter(x => attDoc(M.dept, x)).pop() || L.pop() || M.suns[0]; };   // 한 달 보기의 결석자: 그 달에 적은 마지막 주일
function attMonthHTML(M) {
  const two = M.b.only === '2', X = two ? Object.assign({}, M, { rows: M.rows.map(g => ({ g: g.g, ps: g.ps.filter(r => r.streak >= 2) })).filter(g => g.ps.length) }) : M; if (!M.ps.length) return '';
  return `<div class="wk-main"><div class="wk-do"><span class="bk-seg" role="group" aria-label="누구를 볼지">${[['', '모두'], ['2', '2주 이상 빠진 분']].map(([k, t]) => `<button type="button" class="${(M.b.only || '') === k ? 'on' : ''}" data-act="b-only" data-k="${k}" aria-pressed="${(M.b.only || '') === k}">${t}</button>`).join('')}</span></div><div class="att-cards">${two && !X.rows.length ? '<p class="wk-none">2주 이상 빠진 분이 없습니다.</p>' : attCardsHTML(X, two)}</div></div>${attSideHTML(M, attMonSun(M))}`;
}
/* ── 반(목장) 편성(2026-12-22 교역자: "교육부의 출석부에서는 목장(반) 편성을 가능하게 하고, 그것이 보고서의 목장(반)과 연동되게 하세요") ──
   이름을 눌러 고르고 "여기로"를 누르거나 끌어다 놓는다. 교적 카드의 목장/반 칸이 바로 바뀌므로 카드 · 명단 · 출석부 · 보고서가 모두 같은 편성을 쓴다 */
function clsPut(dept, gs, more) { const y = cy(), cur = y === uYear(), id = cur ? `cls|${dept}` : `cls|${dept}|${y}`, r0 = clsRec(dept, y) || {}, x = cur ? (r0.y ? { y: r0.y } : {}) : { y }; ['title', 'keep', 'posts', 'memo'].forEach(k => { const v = more && k in more ? more[k] : r0[k]; if (v && (typeof v === 'string' || Object.keys(v).length)) x[k] = v; });
  if (cur && !x.y && YEAR() >= UNIT0) x.y = y;
  DB.reports = [...DB.reports.filter(r => r.id !== id), Object.assign({ id, kind: cur ? 'cls' : 'clsY', dept, gs: gs.map(g => { const o = { n: g.n, t: g.t || '' }; ['l', 's', 'm'].forEach(k => { if (g[k]) o[k] = g[k]; }); return o; }) }, x, { upBy: bkMe(), upAt: nowISO() })]; }
const clsAll = dept => { const gs = clsOf(dept, cy()).map(x => ({ n: x.n, t: x.t || '', l: x.l || '', s: x.s || '', m: x.m || '' })), has = new Set(gs.map(x => x.n)); [...new Set(cuPs(dept).map(p => cuG(p)))].sort(ko).forEach(g => { if (g && !has.has(g)) gs.push({ n: g, t: '' }); }); return gs; };
let clsBusy = false;   // 다시 그리는 동안 사라지는 칸이 보내는 change는 듣지 않는다
/* 점선 상자를 눌렀을 때: 넣을 학생을 고르는 창. 반 없는 학생이 먼저, 그 아래 다른 반의 학생 */
const clsSnap = ids => new Map(ids.map(id => { const p = IDX.person.get(id); return [id, p ? cuG(p) : null]; }));
async function clsPick(g) {
  const dept = bk().dept, T = TERMS(dept), ps = cuPs(dept).filter(p => cuG(p) !== g).sort((x, y) => ko(x.name, y.name)); if (!ps.length) return toast(`넣을 ${T.stu}이 없습니다.`);
  const snap = clsSnap(ps.map(p => p.id)), nm = nameOf(cuPs(dept)), box = (t, L) => (L.length ? `<h3>${esc(t)} <small>${L.length}명</small></h3><div class="cl-ps">${L.map(p => `<label class="cl-l"><input type="checkbox" value="${p.id}"><span>${clsNm(nm, p, true)}</span></label>`).join('')}</div>` : '');
  const ids = await ask(`${g}에 넣을 ${T.stu}`, `<div class="cl-dlg">${box(`${T.cls} 없음`, ps.filter(p => !cuG(p)))}${clsAll(dept).map(q => q.n).filter(n => n !== g && ps.some(p => cuG(p) === n)).map(x => box(x, ps.filter(p => cuG(p) === x))).join('')}</div>`, [{ label: '넣기', cls: 'primary', val: () => $$('#modal .cl-dlg input:checked').map(i => i.value) }, { label: '취소', cls: 'ghost', val: null }]); if (!ids || !ids.length) return; if (!clsAll(dept).some(x => x.n === g)) return clsGone(); clsMove(ids, g, snap);
}
/* 반 이름을 바꾸면: 편성에 보이는 그 반의 학생들(재적 — 보관 · 이명하신 분의 카드는 그대로), 요즘(4주) 보고서의 담임 칸도 새 이름으로 */
const clsGone = () => { toast('그 사이 다른 분이 반 편성을 바꾸었습니다. 바뀐 화면을 보고 다시 적어 주세요.', 'bad', 7000); drawCls(); };   // 칸의 차례가 아니라 적기 시작한 반의 이름으로 찾는다(826)
async function clsRename(old, to) {
  const dept = bk().dept, T = TERMS(dept), find = () => clsAll(dept); to = to.trim().replace(/\|/g, ''); if (!to || to === old) return drawCls(); if (!find().some(x => x.n === old)) return clsGone();
  if (find().some(x => x.n === to) && !(await confirmBox(`${to}과(와) 합칠까요?`, `<p><b>${esc(to)}</b>이(가) 이미 있습니다. <b>${esc(old)}</b>의 ${T.stu}을 모두 ${esc(to)}(으)로 옮깁니다.</p>`, '합치기'))) return drawCls();
  const gs = find(), i = gs.findIndex(x => x.n === old), g = gs[i], dup = gs.find(x => x.n === to); if (!g) return clsGone();
  if (await clsDo(() => { const ch = []; cuPs(dept).forEach(p => { if (cuG(p) === old) { cuS(p, to); touchH(p); } }); if (dup) { if (!dup.t && !dup.l) { dup.t = g.t; dup.l = g.l; } if (!dup.s && g.s !== dup.l) dup.s = g.s; dup.m = [dup.m, g.m].filter(Boolean).join(' / '); gs.splice(i, 1); } else g.n = to; clsPut(dept, gs);
    if (cy() === uYear()) DB.reports.forEach(r => { if (r.kind === 'sun' && r.dept === dept && r.tch && r.date >= addDays(today(), -RECENT) && r.tch[old] && !r.tch[to]) { r.tch[to] = r.tch[old]; ch.push(r.id); } }); const set = v => ch.forEach(id => { const r = DB.reports.find(x => x.id === id); if (!r || !r.tch) return; if (v) r.tch[to] = r.tch[old]; else delete r.tch[to]; }); return { undo: () => set(false), redo: () => set(true) }; })) toast(`${old} → ${to}`);
}
async function clsLead(n, was, t, k = 't') { const dept = bk().dept, gs = clsAll(dept), g = gs.find(x => x.n === n); t = t.trim(); if (!g || (g[k] || '') !== was) return clsGone(); if (t === was) return; if (await clsDo(() => { g[k] = t; if (k === 't') g.l = ''; clsPut(dept, gs); })) toast(`${n} ${k === 'm' ? '비고' : TERMS(dept).lead}: ${t || '비움'}`); }
Object.assign(ACT, {
  'b-mode': el => { attUndoOff(); const b = bk(), k = el.dataset.k; b.only = ''; if (k === 'week' && b.mode === 'month' && b.wk.slice(0, 7) !== b.ym) b.wk = sundaysIn(+b.ym.slice(0, 4), +b.ym.slice(5, 7)).filter(s => s <= lastSunday()).pop() || lastSunday(); b.mode = k; b.pick.clear(); try { localStorage.setItem('cbcs-att-mode', k); } catch (e) { /* 기억하지 못해도 된다 */ } renderAtt(); const t = $(`#att-page [data-act="b-mode"][data-k="${k}"]`); if (t) t.focus({ preventScroll: true }); },
  'b-wk': el => { const p = bkWho(el.dataset.pid), b = bk(); if (!p) return; attUndoOff(); stayAdd(p, b.wk);
    const d = attDoc(bkDept(), b.wk, true), v = +el.dataset.v, od = d.m[p.id] == null ? attOther(bkDept(), b.wk, p.id) : ''; const b4 = d.m[p.id]; if (b4 === v) delete d.m[p.id]; else d.m[p.id] = v; attClean(d); attSave(bkDept(), b.wk, { [p.id]: b4 }); drawAtt({ pid: p.id, v });
    if (od) toast(`${p.name}님은 ${md(b.wk)}에 ${od} 출석부에도 적혀 있습니다. 그날 있던 부서 한 곳에만 남겨 주세요.`, 'bad', 8000); },
  'b-only': el => { const b = bk(), k = el.dataset.k; b.only = k; drawAtt(); const t = $(`#att-table [data-act="b-only"][data-k="${k}"]`); if (t) t.focus({ preventScroll: true }); },   // 안 적은 분만 · 결석한 분만
  'b-go-rep': async el => { const b = bk(), date = el.dataset.date; if (!(await guard())) return; b.kind = 'sun'; S.view = 'rep'; b.sun.date = date; b.sun.year = 0; render(); await ACT['b-sun-open']({ dataset: { date } }); },   // 적던 그 주일의 보고서로
  'b-wk-all': el => { const M = attModel(), g = el.dataset.g, rows = M.rows.filter(x => x.g !== BK_GONE && (g == null || x.g === g)).flatMap(x => x.ps), lab = g == null ? '' : `${grpName(g, M.dept)} `, v = el.dataset.v; if (v === '') attClear(M, M.b.wk, rows, lab); else attFill(M, M.b.wk, rows, lab, null, +v); },
  'b-cl-p': el => { const b = bk(), k = b.pick, id = el.dataset.pid, p = IDX.person.get(id); if (k.has(id)) k.delete(id); else { k.add(id); (b.pickG = b.pickG || new Map()).set(id, p ? cuG(p) : null); } drawCls(); const t = $(`#att-table .cl-p[data-pid="${id}"]`); if (t) t.focus({ preventScroll: true }); },
  'b-cl-off': () => { bk().pick.clear(); drawCls(); },
  'b-cl-to': el => { const k = bk().pick, g = el.dataset.g; return k.size ? clsMove([...k], g, pickSnap()) : g ? clsPick(g) : null; },
  'b-cl-up': el => { const gs = clsAll(bk().dept), i = gs.findIndex(x => x.n === el.dataset.g); if (i < 0) return clsGone(); if (!i) return; clsDo(() => { [gs[i - 1], gs[i]] = [gs[i], gs[i - 1]]; clsPut(bk().dept, gs); }); },
  'b-cl-new': async el => { const dept = bk().dept, T = TERMS(dept), pick = el && el.ids ? el.ids : [...bk().pick], snap = el && el.snap ? el.snap : el && el.ids ? clsSnap(pick) : pickSnap(), v = await ask(`새 ${T.cls}`, `<div class="form2"><label>이름 <input id="cl-n" class="f" placeholder="${T.cls === '반' ? '예: 사랑반' : '예: 다윗 목장'}" autocomplete="off" autofocus></label>${clsYoung(dept) ? '' : `<label>${T.lead} <input id="cl-t" class="f" autocomplete="off"></label>`}</div>`, [{ label: '만들기', cls: 'primary', val: () => ({ n: $('#cl-n').value.trim().replace(/\|/g, ''), t: $('#cl-t') ? $('#cl-t').value.trim() : '' }) }, { label: '취소', cls: 'ghost', val: null }]); if (!v || !v.n) return;
    const gs = clsAll(dept); if (gs.some(x => x.n === v.n)) return toast(`${v.n}은(는) 이미 있습니다.`, 'bad'); const ok = clsDo(() => { gs.push(v); clsPut(dept, gs); }); if (pick.length) { if (await ok) clsMove(pick, v.n, snap); } else if (await ok) toast(`${v.n}을(를) 만들었습니다.`); },
  'b-cl-del': async el => { const dept = bk().dept, T = TERMS(dept), g = clsAll(dept).find(x => x.n === el.dataset.g); if (!g) return clsGone(); const n = cuPs(dept).filter(p => cuG(p) === g.n).length;   // 보관 · 이명하신 분의 카드에 적힌 반은 건드리지 않는다(26차 발견 773)
    if (n && !(await confirmBox(`${g.n}을(를) 지울까요?`, `<p>${T.stu} <b>${n}명</b>은 "${T.cls} 없음"으로 갑니다. 출석 기록은 그대로입니다.</p>`, '지우기', true))) return;
    if (await clsDo(() => { cuPs(dept).forEach(p => { if (cuG(p) === g.n) { cuS(p, ''); touchH(p); } }); clsPut(dept, clsAll(dept).filter(x => x.n !== g.n)); })) toast(`${g.n}을(를) 지웠습니다.`); },
});
document.addEventListener('change', e => { const t = e.target; if (!t.dataset || S.view !== 'att' || clsBusy) return; if (t.dataset.cln != null) clsRename(t.dataset.g, t.value); else if (t.dataset.clt != null) clsLead(t.dataset.g, t.dataset.was, t.value); else if (t.dataset.clm != null) clsLead(t.dataset.g, t.dataset.was, t.value, 'm'); });
/* 출석부의 결석 사유: 칸을 떠나면 저장한다. 저장이 화면을 다시 그려 막 누른 단추를 놓치지 않게 잠깐 뒤에 보낸다 */
document.addEventListener('change', async e => { const t = e.target; if (!t.dataset || t.dataset.attw == null || S.view !== 'att') return; const dept = bkDept(), date = t.dataset.date, pid = t.dataset.attw, v = t.value.trim().replace(/\s+/g, ' '), was = attWhy(dept, date, pid); if (v === was || !attDoc(dept, date)) return;
  attWhySet(dept, date, pid, v); await new Promise(r => setTimeout(r, 250)); if (attWhy(dept, date, pid) !== v) return; if (await commit()) return; if (attWhy(dept, date, pid) === v) attWhySet(dept, date, pid, was); if (S.view === 'att') drawAtt(); toast('결석 사유를 저장하지 못했습니다. 인터넷을 확인하고 다시 적어 주세요.', 'bad', 7000); });
/* 출석을 저장한다. 서버가 받지 못하면 방금 바꾼 칸만 저장되어 있던 값으로 되돌려, 저장되지 않은 숫자가 집계 · 보고서 · 인쇄에 섞이지 않게 한다(26차 발견 776). was = { 사람: 바꾸기 전 값 } */
/* 저장을 기다리는 칸 → { base: 서버에 저장되어 있는 값, ok: 그 값을 저장한 순번, last: 내가 마지막에 적은 값, n: 기다리는 저장의 수 }.
   같은 칸을 잇달아 누른 저장이 섞여 성공 · 실패해도, 모두 끝난 뒤 가장 나중에 성공한 값이 남는다(27차 797 · 28차 819) */
const attPend = new Map(), attJobs = new Map(); let attSeq = 0;
function attSave(dept, date, was) { const k = `${dept}|${date}`, L = attJobs.get(k) || new Set(), j = attSave1(dept, date, was).finally(() => { L.delete(j); if (!L.size) attJobs.delete(k); }); L.add(j); attJobs.set(k, L); return j; }
/* 그 주 출석의 저장이 끝나기를 기다린다. 끝나지 않으면 false */
const attIdle = (dept, date) => { const L = attJobs.get(`${dept}|${date}`); return L ? Promise.race([Promise.allSettled([...L]).then(() => attIdle(dept, date)), new Promise(r => setTimeout(() => r(false), 9000))]) : Promise.resolve(true); };
/* 그 부서의 출석 가운데 저장을 기다리는 주가 있는가 · 모두 끝나기를 기다린다 — 지난주 비교 · 장기결석 · 월별은 다른 주의 출석도 본다(29차 발견 843) */
const attBusy = dept => [...attJobs.keys()].some(k => k.startsWith(dept + '|')), attCalm = async dept => { for (const k of [...attJobs.keys()]) if (k.startsWith(dept + '|') && (await attIdle(dept, k.slice(dept.length + 1))) === false) return false; return true; };
async function attSave1(dept, date, was) {
  const d0 = attDoc(dept, date), ids = Object.keys(was), key = id => `${dept}|${date}|${id}`, sq = ++attSeq, now = {}; ids.forEach(id => { now[id] = d0 ? d0.m[id] : undefined; const e = attPend.get(key(id)) || { base: was[id], ok: 0, n: 0 }; e.n++; e.last = now[id]; attPend.set(key(id), e); });
  const ok = await commit(), back = []; ids.forEach(id => { const e = attPend.get(key(id)); if (!e) return; if (ok && sq > e.ok) { e.ok = sq; e.base = now[id]; } if (!--e.n) { attPend.delete(key(id)); if ((e.last ?? null) !== (e.base ?? null)) back.push([id, e]); } });
  if (!back.length) return ok;
  const d = attDoc(dept, date, true); let n = 0; back.forEach(([id, e]) => { if ((d.m[id] ?? null) !== (e.last ?? null)) return; if (e.base == null) delete d.m[id]; else d.m[id] = e.base; n++; }); attClean(d); attUndoOff(); bkUndo = null; reindex();
  if (S.view === 'att') drawAtt();
  /* 그 출석으로 이미 보고서를 쓰기 시작했으면 숫자를 바로 거둔다. 적던 글 · 커서는 그대로(27차 발견 796) */
  if (n && S.bk) { const c = bk().sun, on = S.view === 'rep' && S.side === 'e' && bk().kind === 'sun'; if (c.ed && c.d && c.d.dept === dept && c.d.date >= date && c.d.auto) { sunRetake(c.d); if (on) { const a = document.activeElement, k = a && a.dataset && a.dataset.bk, p = k && 'selectionStart' in a ? a.selectionStart : null; repKeep(renderSun); const f = k && $$('#bk-main [data-bk]').find(x => x.dataset.bk === k); if (f) { f.focus({ preventScroll: true }); if (p != null) f.setSelectionRange(p, p); } } } else if (on) bookRefresh(); }
  if (n && S.bk) { const c = bk().mon; if (c.ed && c.d && c.d.dept === dept && date.slice(0, 7) <= c.d.ym && monStale(c.d).length) { if (S.view === 'rep' && S.side === 'e' && bk().kind === 'mon') ACT['b-mrep-pull'](); else c.pull = true; } }   // 쓰고 있던 월별 보고서도(881)
  if (n) toast(`${md(date)} 출석 ${n}명을 저장하지 못해 되돌렸습니다. 인터넷을 확인하고 다시 눌러 주세요.`, 'bad', 9000); return false;
}
/* 날짜 단추: 그 주의 빈 칸을 출석으로(rows = 채울 줄들 — 지금 명단의 분만, 옮긴 · 제적된 분은 채우지 않는다 — 16차 발견 425) */
function attFill(M, date, rows, label, focus, v = 1, opt) {
  const other = new Set(DB.att.filter(x => x.date === date && x.dept !== M.dept).flatMap(x => Object.keys(x.m)));   // 그날 다른 부서 출석부에 적힌 분: 그때는 그 부서 사람이었다(주일 보고서의 셈과 같은 규칙 — 17차 발견 504). 한 분씩 누르면 적을 수 있다
  attUndoOff(); const d = attDoc(M.dept, date, true), open = rows.filter(r => d.m[r.p.id] == null), free = open.filter(r => !other.has(r.p.id)), skip = open.length - free.length;
  /* 지난 주를 채울 때 그 뒤에야 처음 적힌 분이 있으면 묻는다 — 나중에 온 학생인지, 그때도 나오던 분인지는 자료만으로 알 수 없다(26차 발견 782 · 27차 795) */
  const L = opt ? new Set() : attLate(M.dept, date), late = free.filter(r => L.has(r.p.id)), nm = M.nm || (p => p.name);
  if (late.length) { attClean(d); const w = v ? '출석' : '결석'; return ask('그때도 다니던 분입니까?', `<p>아래 <b>${late.length}명</b>은 ${md(date)} 뒤에 처음 출석부에 적힌 분입니다. 그 뒤에 새로 온 분이면 비워 두세요.</p><p class="late">${late.map(r => esc(nm(r.p))).join(' · ')}</p>`, [{ label: '비워 두기', cls: 'primary', val: 'skip' }, { label: `${late.length}명도 ${w}으로`, val: 'all' }, { label: '취소', cls: 'ghost', val: null }]).then(a => (a ? attFill(M, date, a === 'all' ? rows : rows.filter(r => !L.has(r.p.id)), label, focus, v, { left: a === 'all' ? 0 : late.length }) : null)); }
  const blank = free.map(r => r.p.id);
  const lt = opt && opt.left ? ` ${opt.left}명은 비워 두었습니다.` : '', newer = !opt && date < lastSunday() ? blank.filter(id => { const f = attDocs(M.dept).find(x => x.m[id] != null); return f && f.date > date; }).length : 0;
  if (!blank.length) { attClean(d); return toast(lt ? `${label}${md(date)} —${lt}` : skip ? `${label}${md(date)} — 남은 ${skip}명은 그날 다른 부서 출석부에 적혀 있어 채우지 않았습니다.` : `${label}${md(date)}은 이미 모두 적었습니다. 바꿀 분만 눌러 주세요.`); }
  blank.forEach(id => { d.m[id] = v; }); attSave(M.dept, date, Object.fromEntries(blank.map(id => [id, null]))); drawAtt(focus); bkUndo = { dept: M.dept, date, ids: blank, v };
  toastUndo(`${label}${md(date)} — 빈 칸 ${blank.length}명을 ${v ? '출석' : '결석'}으로 적었습니다.${skip ? ` 그날 다른 부서 출석부에 적힌 ${skip}명은 채우지 않았습니다.` : ''}${lt}${newer && newer < blank.length ? ` 이날 뒤에 처음 적힌 ${newer}명도 들어 있습니다.` : newer ? ' 이날 전에 적은 출석이 없어 지금 명단 모두에게 적었습니다. 뒤에 온 분은 다시 눌러 비워 주세요.' : ''}`, attUndo);
}
/* 그 주에 적은 것을 모두 지운다(2026-12-22 교역자: "전체 출석체크 기능은 있는데 전체 삭제 기능은 없네요") — 한 반만 지울 때는 그 반의 분만. 알림의 "되돌리기"로 되살린다 */
function attClear(M, date, rows, label, focus) {
  attUndoOff();
  const d = attDoc(M.dept, date), was = {}, whole = !label && !M.b.grp; if (d) (whole ? Object.keys(d.m) : rows.map(r => r.p.id)).forEach(id => { if (d.m[id] != null) was[id] = d.m[id]; });   // 한 주를 통째로 지울 때는 다른 부서로 옮긴 분 · 카드가 지워진 분에게 적힌 것도 함께(2026-12-23 교역자: "비웠는데 현황판에서 출석은 그대로 남아있네요?")
  const n = Object.keys(was).length; if (!n) return toast(`${label}${md(date)}은 적은 것이 없습니다.`);
  Object.keys(was).forEach(id => { delete d.m[id]; }); attClean(d); attSave(M.dept, date, was); drawAtt(focus); bkUndo = { dept: M.dept, date, was }; toastUndo(`${label}${md(date)} — 적은 것 ${n}명을 지웠습니다.`, attUndo);
}
/* 날짜를 누르면: 무엇을 할지 고른다 */
function attMenu(el, M, date, rows, label, focus) { popMenu(el, [{ label: '빈 칸 모두 출석', run: () => attFill(M, date, rows, label, focus) }, { label: '빈 칸 모두 결석', run: () => attFill(M, date, rows, label, focus, 0) }, { label: '적은 것 모두 지우기', danger: true, run: () => attClear(M, date, rows, label, focus) }]); }
/* 날짜 단추를 잘못 눌렀을 때: 알림의 "되돌리기"(또는 Ctrl+Z)로 방금 채운 칸만 다시 비운다. 확인 창은 늘리지 않는다(16차 발견 429) */
let bkUndo = null;
function toastUndo(msg, fn, ms = 8000) { toast(msg, '', ms); const t = $('#toast'), b = document.createElement('button'); b.type = 'button'; b.className = 'toast-b'; b.textContent = '되돌리기'; b.addEventListener('click', () => { t.className = ''; b.remove(); fn(); }); t.classList.add('act'); t.append(b); setTimeout(() => { if (b.isConnected) b.remove(); if (bkUndo && bkUndo.b === b) bkUndo = null; }, ms); if (bkUndo) bkUndo.b = b; }   // 알림이 다른 글로 바뀌었어도 시간이 지나면 되돌리기는 끝난다(26차 발견 777)
function attUndoOff() { if (!bkUndo) return; bkUndo = null; const t = $('#toast'); if (t.classList.contains('act')) { t.className = ''; t.textContent = ''; } }   // 칸을 고치기 시작하면 되돌리기는 거둔다
function attUndo() { const u = bkUndo; bkUndo = null; if (!u) return; if (u.fn) return u.fn(); if (u.was) { const d = attDoc(u.dept, u.date, true); const b4 = {}; Object.entries(u.was).forEach(([id, v]) => { if (d.m[id] == null) { b4[id] = null; d.m[id] = v; } }); attSave(u.dept, u.date, b4); if (S.view === 'att') drawAtt(); return toast(`${md(u.date)} — 지운 ${Object.keys(b4).length}명을 되살렸습니다.`); }
  const d = attDoc(u.dept, u.date); if (!d) return; const ids = u.ids.filter(id => d.m[id] === u.v), b4 = Object.fromEntries(ids.map(id => [id, u.v])), chg = u.ids.length - ids.length; ids.forEach(id => { delete d.m[id]; }); attClean(d); attSave(u.dept, u.date, b4); if (S.view === 'att') drawAtt({ act: 'b-fill', date: u.date }); toast(`${md(u.date)} — 방금 적은 ${ids.length}명을 다시 비웠습니다.${chg ? ` 그 뒤에 바뀐 ${chg}명은 그대로 두었습니다.` : ''}`); }   // 그 사이 다른 분이 고친 칸은 지우지 않는다(26차 발견 777)
/* 편성 화면에서는 편성표를 인쇄 · 엑셀로(고른 반이 숨어 있어 일부만 나오던 것 — 26차 발견 783) */
const attScope = M => (M.b.grp ? `${M.b.grp === '*' ? grpName('', M.dept) : M.b.grp} ` : '');   // 한 반만 골랐으면 제목 · 파일 이름에 그 반을 적는다
function attPrintHTML() {
  if (attModeOf() === 'cls') return clsPrintHTML(); const M = attModel(true);
  return `<div class="bprint${S.side === 'e' ? ' pedu' : ''}"><h1 class="rt">${esc(DB.church)} ${esc(M.dept)} ${esc(attScope(M))}${S.side === 'a' ? '예배 ' : ''}출석부 — ${M.y}년 ${M.m}월</h1>${attTableHTML(M)}<p class="pnote">○ 출석 · × 결석 · 출력 ${today()}</p></div>`;
}
Object.assign(ACT, {
  'b-mon': el => { attUndoOff(); const b = bk(), n = +el.dataset.d; b.only = ''; if (attModeOf() === 'week') { const to = n ? addDays(b.wk, 7 * n) : lastSunday(); if (to > lastSunday()) return toast('아직 오지 않은 주일입니다.'); b.wk = to; return drawAtt(); } if (!n) b.ym = today().slice(0, 7); else { const d = new Date(+b.ym.slice(0, 4), +b.ym.slice(5, 7) - 1 + n, 1); b.ym = iso(d).slice(0, 7); } drawAtt(); },
  'b-grp': el => { attUndoOff(); bk().grp = el.dataset.g; drawAtt(); $('#att-sheet').scrollTop = 0; const t = $('#att-grps .on'); if (t) t.focus({ preventScroll: true }); },
  'b-dept': async el => { const b = bk(), { k, v } = el.dataset; if (v === b.dept) return;
    if (k === 'dept') { attUndoOff(); b.dept = v; b.grp = ''; b.only = ''; b.pick.clear(); renderAtt(); }
    else { if (!(await bookGuard())) return; b.dept = v; const r = sunFind(v, lastSunday()); Object.assign(b.sun, { id: r ? r.id : null, date: '', year: 0, ed: false, d: null, dirty: false }); Object.assign(b.mon, { id: null, year: 0, ed: false, d: null, dirty: false }); renderRep(); }
    const on = $(`[data-bksel="${k}"] .on`); if (on) on.focus({ preventScroll: true }); },
  'b-att': el => { const p = bkWho(el.dataset.pid); if (!p) return; const d = attDoc(bkDept(), el.dataset.date, true), v = d.m[p.id]; attUndoOff(); stayAdd(p, el.dataset.date);
    if (v === 1) d.m[p.id] = 0; else if (v === 0) delete d.m[p.id]; else d.m[p.id] = 1;   // ○ → × → 빈칸(잘못 적은 주를 지울 수 있게 — 16차 발견 429)
    const od = v == null ? attOther(bkDept(), el.dataset.date, p.id) : '';
    attClean(d); attSave(bkDept(), el.dataset.date, { [p.id]: v }); drawAtt({ act: 'b-att', date: el.dataset.date, pid: p.id });
    if (od) toast(`${p.name}님은 ${md(el.dataset.date)}에 ${od} 출석부에도 적혀 있습니다 — 두 부서에서 함께 세어집니다. 그날 있던 부서 한 곳에만 남겨 주세요.`, 'bad', 8000); },
  'b-fill': el => { const M = attModel(); attMenu(el, M, el.dataset.date, M.rows.filter(g => g.g !== BK_GONE).flatMap(g => g.ps), '', { act: 'b-fill', date: el.dataset.date }); },
  'b-fillg': el => { const M = attModel(), g = M.rows.find(x => x.g === el.dataset.g && x.g !== BK_GONE); if (g) attMenu(el, M, el.dataset.date, g.ps, `${grpName(g.g, M.dept)} `, { act: 'b-fillg', date: el.dataset.date, g: g.g }); },   // 그 묶음(목장 · 반)만
  'b-att-more': el => { const it = [{ label: '인쇄', run: () => ACT['b-att-print']() }, { label: '엑셀로 받기', run: () => ACT['b-att-xlsx']() }], all = v => () => ACT['b-wk-all']({ dataset: { v } }), w = `${bk().grp ? attScope(attModel()) : ''}`;
    if (attModeOf() === 'week') it.push({ label: `${w}안 적은 분 모두 결석`, run: all('0') }, { label: `${w}이 주에 적은 것 모두 지우기`, danger: true, run: all('') }); popMenu(el, it); },
  'b-att-print': () => { if (attModeOf() === 'cls') return bkPrint(clsPrintHTML(), false, `${today().slice(0, 4)} ${bk().dept} ${TERMS(bk().dept).cls} 편성표`); const M = attModel(); bkPrint(attPrintHTML(), true, `${M.y}-${pad(M.m)} ${M.dept} ${attScope(M)}출석부`); },
  'b-att-xlsx': () => { if (attModeOf() === 'cls') { const C = clsRows(); if (!C.n) return toast('받을 편성표가 없습니다.', 'bad'); return saveSheet(`${C.dept} ${C.T.cls} 편성표`, clsSheet(C)); } const M = attModel(true); if (!M.ps.length) return toast('받을 출석부가 없습니다.', 'bad');
    saveSheet(`${M.dept} ${attScope(M)}출석부 ${M.y}-${pad(M.m)}`, [[M.dept === ADULT ? '목장' : TERMS(M.dept).cls, '번호', '이름', M.dept === ADULT ? '직분' : '성별', ...M.suns.map(md), '이달', `${M.y}년`, '메모'], ...M.rows.flatMap(g => g.ps.map((r, i) => [grpName(g.g, M.dept), i + 1, M.nm(r.p), M.dept === ADULT ? officeKind(r.p.office) : r.p.sex, ...r.marks.map(attMark), r.month, r.year, attMemo(g, r)]))]); },
});

/* ───────── 보고서 공통 ───────── */
const bkGet = (o, path) => path.split('|').reduce((x, k) => (x == null ? x : x[k]), o);
function bkSet(o, path, v) { const ks = path.split('|'); let x = o; ks.slice(0, -1).forEach((k, i) => { if (x[k] == null || typeof x[k] !== 'object') x[k] = /^\d+$/.test(ks[i + 1]) ? [] : {}; x = x[k]; }); x[ks[ks.length - 1]] = v; }
/* 보고서의 칸: 볼 때는 글, 고칠 때는 적는 칸. 칸의 크기는 같다 */
function bkF(r, ed, path, o = {}) {
  const raw = bkGet(r, path), v = raw == null ? '' : String(raw), cls = (o.tall ? ` tall${o.tall > 1 ? o.tall : ''}` : '') + (o.num ? ' n' : '') + (o.ml ? ' ml' : '');   // ml = 여러 줄을 적는 칸(Enter = 줄 바꿈)
  if (!ed) return `<div class="bv${cls}">${esc(v)}</div>`;
  return `<textarea class="bf${cls}" data-bk="${esc(path)}" rows="1" aria-label="${esc(o.label || '')}"${o.num ? ' inputmode="numeric"' : ''}${o.ph ? ` placeholder="${esc(o.ph)}"` : ''}>${esc(v)}</textarea>`;
}
/* 적는 칸의 높이를 내용에 맞춘다 — 볼 때의 칸(.bv)과 같은 높이가 된다 */
function bkGrow(ts) { ts = ts || $$('#bk-main textarea.bf'); ts.forEach(t => { t.style.height = 'auto'; }); const hs = ts.map(t => t.scrollHeight); ts.forEach((t, i) => { t.style.height = hs[i] + 'px'; }); }
const bkAdd = (ed, k) => `<div class="b-add">${ed ? `<button type="button" class="btn sm" data-act="b-row" data-k="${k}" data-d="1">+ 줄</button><button type="button" class="btn sm" data-act="b-row" data-k="${k}" data-d="-1">− 줄</button>` : ''}</div>`;
const repCur = () => (S.side === 'e' ? (bk().kind === 'mon' ? bk().mon : bk().sun) : bk().mok);
const repOf = id => DB.reports.find(r => r.id === id) || null;
function repFrame(list, ttl, btns, hint, sheet) {
  $('#main').innerHTML = `<div class="bk-wrap${/class="fm"/.test(sheet) ? ' form' : ''}${/class="(bsheet|fm")/.test(sheet) && !(S.bk && S.bk.listOn) ? ' shut' : ''}${/class="(bsheet|fm")/.test(sheet) ? '' : ' none'}"><button type="button" class="btn bk-open" data-act="b-list">${S.bk && S.bk.listOn ? '목록 접기' : '다른 주 · 부서 보기'}</button><aside class="bk-list" id="bk-list" aria-label="보고서 목록">${list}</aside>
    <section class="bk-main" id="bk-main"><div class="bk-bar"><div class="bk-ttl">${ttl}</div><div class="bk-btns">${btns}${/class="btn[^"]* x"/.test(btns) ? '<button type="button" class="btn more" data-act="b-more">더보기</button>' : ''}</div></div><p class="bk-hint">${hint}</p><div class="bk-sheets">${sheet}</div></section></div>`;
  bkLabel(); bkGrow();
}
/* 휴대폰: 표의 칸 이름을 칸마다 달아 둔다 — 좁은 화면에서는 표를 풀어 항목을 세로로 적고(style.css), 인쇄는 늘 A4 양식 */
function bkLabel() {
  $$('#bk-main .bsheet table.bt').forEach(t => { if (t.closest('.bmok')) return; if (!t.tHead) { t.classList.add('kvt'); return; } if (t.querySelector('tbody th:first-child:not([colspan])') && t.tHead.rows.length > 1) return; t.classList.add('lst');
    const hs = [...t.tHead.rows[t.tHead.rows.length - 1].cells].map(h => h.textContent.trim()); [...t.tBodies].forEach(b => [...b.rows].forEach(tr => { let i = 0; [...tr.cells].forEach(td => { const l = hs[i] || ''; i += td.colSpan; if (td.tagName !== 'TD') return; td.dataset.l = l; if (/사유|조치|세부|특이|비고|일정|공통|출석 학생|출석 목원/.test(l)) td.classList.add('wide'); }); })); });
}
const bkRow = (act, attrs, a, b2, on, cls) => `<button type="button" class="bk-row${on ? ' on' : ''}${cls ? ' ' + cls : ''}" data-act="${act}" ${attrs}><span>${a}</span><span class="st">${b2}</span></button>`;
const bkEmpty = (t, btn) => `<div class="bk-none"><p>${t}</p>${btn || ''}</div>`;
async function bookGuard() {   // 적던 보고서가 있으면 묻는다(다른 화면 · 다른 보고서로 가기 전에)
  if (!BOOKS || !S.bk) return true; const c = S.view === 'rep' ? repCur() : null; if (!c || !c.ed) return true;
  if (c === bk().sun && sunDraft(c)) { if (c.flush) await c.flush; if (await sunFlush(c)) { if (c.d) bk().cont = c.d.id; c.ed = false; c.d = null; return true; } }   // 적는 대로 저장되는 보고서: 묻지 않고 마저 저장한 뒤 나간다
  if (!c.dirty) { c.ed = false; c.d = null; return true; }
  const a = await ask('저장하지 않은 보고서가 있습니다', '<p>적던 보고서를 어떻게 할까요?</p>', [{ label: '저장', cls: 'primary', val: 'save' }, { label: '버리기', val: 'drop' }, { label: '계속 적기', cls: 'ghost', val: null }]);
  if (a === 'save') return repSave(); if (a === 'drop') { c.ed = false; c.d = null; c.dirty = false; return true; } return false;
}
/* 보고서 저장: 적는 사이에 다른 분이 같은 보고서를 저장했으면 묻는다. 서버가 받지 못하면 적던 것을 그대로 다시 연다 */
const bkLost = new Map();   // 다른 주로 옮긴 뒤에 저장이 실패한 보고서의 글(그 보고서를 다시 열면 이어 적는다 — 28차 발견 820)
const lostOpen = (c, id) => { const d = bkLost.get(id); if (!d) return false; bkLost.delete(id); const cur = repOf(id); d.upAt = cur ? d.upAt : ''; Object.assign(c, { id: cur ? id : null, ed: true, dirty: true, d }); return true; };
const REPQ = new Map();
async function repPut(c, set, name) {
  const r = c.d, base = r.upAt || '', cur = repOf(r.id);
  if (cur && (cur.upAt || '') !== base && !(await confirmBox('다른 분이 먼저 저장했습니다', `<p>적으시는 사이에 <b>${esc(cur.upBy || '다른 분')}</b>님이 이 보고서를 저장했습니다(${esc(atText(cur.upAt))}). 지금 저장하면 그 내용이 지금 적으신 것으로 바뀝니다.</p>`, '내 것으로 저장', true))) return false;
  if (!cur && base && !(await confirmBox('다른 분이 지운 보고서입니다', '<p>적으시는 사이에 이 보고서가 지워졌습니다. 저장하면 지금 적으신 내용으로 다시 만듭니다.</p>', '다시 만들기'))) return false;   // 26차 발견 779
  { const c2 = repOf(r.id); if ((c2 ? c2.upAt || '' : null) !== (cur ? cur.upAt || '' : null)) { toast('방금 다른 분이 이 보고서를 또 고쳤습니다. 저장을 다시 눌러 확인해 주세요. 적으신 것은 그대로 있습니다.', 'bad', 8000); return false; } }   // 창을 읽는 사이에 바뀌었으면 덮지 않는다(27차 발견 798)
  r.upBy = bkMe(); r.upAt = nowISO(); DB.reports = [...DB.reports.filter(x => x.id !== r.id), r]; Object.assign(c, { id: r.id, ed: false, d: null, dirty: false }, set);
  /* 같은 보고서를 잇달아 저장했을 때: 앞의 실패가 뒤의 성공을 되돌리지 않게, 모두 끝난 뒤 마지막으로 성공한 것을 남긴다(29차 발견 842) */
  const q = REPQ.get(r.id) || { ok: cur, okN: 0, n: 0, wait: 0 }, my = ++q.n; q.wait++; REPQ.set(r.id, q);
  const done = commit(); renderRep(); const ok = await done; q.wait--; if (ok && my > q.okN) { q.okN = my; q.ok = r; } if (!q.wait) REPQ.delete(r.id);
  if (ok) { if (!q.wait && q.okN < q.n) { DB.reports = [...DB.reports.filter(x => x.id !== r.id), q.ok]; reindex(); if (S.view === 'rep' && !repCur().ed) renderRep(); } toast(`${name}를 저장했습니다.`); return true; }
  if (my < q.n) return false;   // 뒤에 다시 저장한 것이 있다 — 그 결과를 따른다
  DB.reports = [...DB.reports.filter(x => x.id !== r.id), ...(q.ok ? [q.ok] : [])]; r.upAt = q.ok ? q.ok.upAt || '' : ''; reindex();
  if (!c.ed && c.id === r.id) { Object.assign(c, { ed: true, d: r, dirty: true }); if (S.view === 'rep') renderRep(); } else { bkLost.set(r.id, r); if (S.view === 'rep' && !repCur().ed) renderRep(); toast(`${name}를 저장하지 못했습니다. 적으신 것은 남겨 두었습니다. 그 보고서를 다시 열면 이어 적을 수 있습니다.`, 'bad', 10000); } return false;
}
function repSave() { return S.side === 'e' ? (bk().kind === 'mon' ? monSave() : sunSave()) : mokSave(); }
function renderRep() { if (S.side !== 'e') renderMok(); else if (bk().kind === 'mon') renderMon(); else renderSun(); }
const repName = r => (r.kind === 'sun' ? `${r.dept} ${md(r.date)} 주일 보고서` : r.kind === 'mon' ? `${r.dept} ${+r.ym.slice(5, 7)}월 월별 보고서` : `${r.mok} ${md(r.date)} 보고서`);
function repKeep(fn) { const at = () => [$('#bk-main'), $('.bk-wrap')], t = at().map(x => (x ? x.scrollTop : 0)); fn(); at().forEach((x, i) => { if (x) x.scrollTop = t[i]; }); }   // 휴대폰에서는 바깥 상자(.bk-wrap)가 움직인다(27차 발견 804)

/* ───────── 주일 보고서(교육부) ───────── */
const sunId = (dept, date) => `sun|${dept}|${date}`;   // 부서 · 주일마다 하나 — 서버에 붙였을 때 두 사람이 같은 주 보고서를 따로 만들지 않게(16차)
const SUN0 = () => ({ id: uid(), kind: 'sun', dept: '', date: '', writer: '', mc: '', pray: '', text: '', title: '', preacher: '', notice: '', g: ['', '', '', ''], newc: [{}], care: [{}], tch: {}, why: {}, lng: {}, lngx: [],
  tr: '', ta: '', tb: '', tin: '', tout: '', act: '', meet: '', note: '', sch: [['', '', ''], ['', '', ''], ['', '', ''], ['', '', ''], ['', '', '']], nx: ['', '', '', ''], ex1: '', ex2: '', made: '', auto: null, upBy: '', upAt: '' });   // made = 작성일(처음 쓴 날 — 이 컴퓨터의 날짜), date = 보고하는 주일
const sunFind = (dept, date) => DB.reports.find(r => r.kind === 'sun' && r.dept === dept && r.date === date) || null;
/* 그 주일의 출석 셈. 명단은 "그 주에 출석이 적힌 분" — 요즘(RECENT일 안) 주일이면 지금 명단도 함께.
   해가 바뀌어 진급 · 제적이 있어도 지난 주일의 재적 · 출석 수가 달라지지 않는다. 지금은 그 부서에 없는 분은 "옮긴 분" 줄에 */
/* 그 주일 뒤에야 처음 적힌 분: 다른 분들(명단의 절반 이상)은 그 전부터 적혀 있는데 그분만 뒤에 나타났으면, 그 주에는 아직 다니지 않았을 수 있다(782 · 795) */
function attLate(dept, date) {
  if (date >= lastSunday()) return new Set(); const cur = new Set(bkPeople(dept).map(p => p.id)), first = new Map(), docs = attDocs(dept); docs.forEach(x => Object.keys(x.m).forEach(id => { if (cur.has(id) && (!first.has(id) || x.date < first.get(id))) first.set(id, x.date); }));
  const full = docs.filter(x => Object.keys(x.m).filter(id => cur.has(id)).length * 2 >= cur.size).map(x => x.date), out = new Set(); first.forEach((f, id) => { if (f > date && full.some(d => d < f)) out.add(id); }); return out;
}
/* 저장된 보고서의 그때 명단과 반 { 사람: 반 }. 예전 보고서에는 없어서 결석 줄 · 출석한 이름으로 되짚는다(안 적은 분이 있던 것은 되짚을 수 없다) */
function sunWho(r) {
  const X = r.auto; if (!X) return null;
  if (X.who && (X.rec || X.fix)) {   // fix = 한 번 출석으로 확정한 명단 — 그 뒤 출석을 모두 지워도 그대로 쓴다(28차 발견 813)
    if (X.pn) return { who: X.who, pn: X.pn }; const ids = Object.keys(X.who), ps = ids.map(bkWho), pn = {}; let m = X.r[0] - ps.filter(p => p && p.sex === '남').length, f = X.r[1] - ps.filter(p => p && p.sex === '여').length;
    ids.forEach((id, i) => { if (ps[i]) return; const g = X.cls.flatMap(c => c.gone).find(x => x.pid === id); pn[id] = [g ? g.n : '', m-- > 0 ? '남' : f-- > 0 ? '여' : '']; }); return { who: X.who, pn }; }
  if (!X.rec || sunBlank(X)) return null;
  /* 명단이 없는 예전 보고서: 이름표가 꼭 한 곳에만 있고 반마다 인원까지 맞을 때만 되짚는다(814) */
  const d = attDoc(r.dept, r.date), who = {}; if (!d) return null; X.cls.forEach(c => c.gone.forEach(g => { who[g.pid] = c.g; })); const ps = Object.keys(d.m).map(bkWho).filter(p => p && !(p.id in who)), nm = nameOf(Object.keys(d.m).map(bkWho).filter(Boolean)), at = t => X.cls.filter(c => c.here.includes(t));
  for (const p of ps) { const L = at(nm(p)).length ? at(nm(p)) : at(p.name); if (L.length !== 1 || ps.filter(q => nm(q) === nm(p)).length > 1) return null; who[p.id] = L[0].g; }
  return X.cls.every(c => Object.values(who).filter(g => g === c.g).length === c.reg) ? { who, pn: {} } : null;
}
/* who = 그때의 명단: 주면 출석 표시만 새로 읽고 재적 · 반은 그때 그대로(지난 출석 한 칸을 고쳤다고 나중에 온 학생이 그 주 재적에 들어가지 않게 — 27차 발견 791) */
function sunAuto(dept, date, W) {
  const who = W && W.who, pn = (W && W.pn) || {}, whoOf = id => bkWho(id) || (who && id in who && pn[id] ? { id, name: pn[id][0], sex: pn[id][1], birth: '', gone: true } : null);   // 카드를 더는 볼 수 없는 분(진급 · 삭제)도 그때 재적에 그대로(28차 발견 812)
  const doc = attDoc(dept, date), m = doc ? doc.m : {}, docs = attDocs(dept), now = bkPeople(dept), cur = new Set(now.map(p => p.id)), T = TERMS(dept);
  const marked = Object.keys(m).map(bkWho).filter(Boolean), recent = date >= addDays(today(), -RECENT);
  const other = new Set(DB.att.filter(d => d.date === date && d.dept !== dept).flatMap(d => Object.keys(d.m)));   // 그 주일에 다른 부서 출석부에 적힌 분 — 그때는 그 부서 사람이었다(뒤에 진급해 온 학생이 지난 주일 재적에 더해지지 않게 — 16차 발견 426)
  const here = now.filter(p => m[p.id] != null || !other.has(p.id));   // 뒤에 온 분인지 모르면 빼지 않고 "안 적음"으로 보인다(28차 발견 815)
  const gname = `옮긴 ${T.stu}`, ps = who ? [...new Set([...Object.keys(who), ...Object.keys(m)])].map(whoOf).filter(Boolean) : recent || !marked.length ? [...here, ...marked.filter(p => !cur.has(p.id))] : marked, grp = p => (who && p.id in who ? (who[p.id] === gname ? BK_GONE : who[p.id]) : cur.has(p.id) ? mokOf(p) : BK_GONE), cnt = f => [ps.filter(p => p.sex === '남' && f(p)).length, ps.filter(p => p.sex === '여' && f(p)).length, ps.filter(f).length];
  const od = clsOf(dept).map(x => x.n), at = g => (g === BK_GONE ? 2e3 : g === NOGRP ? 1e3 : od.includes(g) ? od.indexOf(g) : 999), gs = [...new Set(ps.map(grp))].sort((a, b) => at(a) - at(b) || ko(a, b));
  const nm = nmThen(ps, pn), cls = gs.map(g => { const gp = ps.filter(p => grp(p) === g).sort((a, b) => ko(a.name, b.name)); return { g: g === BK_GONE ? gname : g, reg: gp.length, att: gp.filter(p => m[p.id] === 1).length, here: gp.filter(p => m[p.id] === 1).map(nm), gone: gp.filter(p => m[p.id] === 0).map(p => ({ pid: p.id, n: nm(p) })) }; });
  const dbl = ps.filter(p => m[p.id] != null && other.has(p.id)).map(p => `${p.name}(${attOther(dept, date, p.id)})`);   // 같은 주일에 다른 부서 출석부에도 적힌 분 — 보고서 화면에서 알린다(18차 발견 558의 남은 부분)
  const lng = ps.map(p => ({ p, s: attStreak(docs, p.id, date) })).filter(x => x.s.n >= 4).map(x => ({ pid: x.p.id, n: nm(x.p), g: grp(x.p) === BK_GONE ? '' : grp(x.p), weeks: x.s.n, last: x.s.last }));   // 마지막 출석 뒤 3주를 넘겨 결석
  return { r: cnt(() => true), a: cnt(p => m[p.id] === 1), cls, lng, rec: !!doc && Object.keys(m).length > 0, sig: attSig(m), dbl, who: Object.fromEntries(ps.map(p => [p.id, grp(p) === BK_GONE ? gname : grp(p)])), pn: Object.fromEntries(ps.map(p => [p.id, [p.name, p.sex || '', nm(p)]])) };
}
/* 편성에 적은 담임을 보고서의 빈 담임 칸에 */
/* 지난 보고서의 담임(목장리더)을 이어 쓰되, 그분이 지금은 이 부서의 다른 목장에 있으면 잇지 않는다(29차 발견 851) */
const tchKeep = (dept, tch, X) => { const o = clone(tch), ps = bkPeople(dept), then = new Set(Object.values((X && X.pn) || {}).map(v => v[0])), made = new Set(((clsRec(dept) || {}).gs || []).map(g => g.n));   // 편성에 있는 목장인데 리더가 비어 있으면 비운 것이다. 명단에 없는 분(교사 · 외부)의 이름만 이어 쓴다(889)
  Object.keys(o).forEach(g => { const n = String(o[g] || '').trim(), same = n && ps.filter(p => p.name === n.replace(/\([^)]*\)$/, '')); if (same && !same.length && then.has(n.replace(/\([^)]*\)$/, ''))) delete o[g];   /* 그때는 우리 명단에 있던 분이 떠났다(이명 · 진급 — 911) */ else if (same && same.length && (made.has(g) || !same.some(p => mokOf(p) === g))) delete o[g]; }); return o; };
const clsTch = (dept, tch) => { clsOf(dept).forEach(g => { if (g.t && !tch[g.n]) tch[g.n] = g.t; }); return tch; };
/* 보고서를 낸 뒤 반 편성만 바뀌었는가: 같은 학생들이 다른 반에 있다. 지난 2주 · 같은 해의 보고서만(새해 편성이 지난해 보고서를 건드리지 않게), 진급 · 제적으로 명단이 달라진 것은 아니다 */
const sunRegrp = (r, A) => { if (!r.auto || r.date < addDays(today(), -14) || r.date.slice(0, 4) !== today().slice(0, 4)) return false; const f = X => X.cls.map(c => [c.g, [...c.here, ...c.gone.map(g => g.n)].sort()]).filter(x => x[1].length), a = f(r.auto), b = f(A), all = x => x.flatMap(y => y[1]).sort().join(); return !A.cls.some(c => c.g === `옮긴 ${TERMS(r.dept).stu}`) && all(a) === all(b) && JSON.stringify(a.slice().sort()) !== JSON.stringify(b.slice().sort()); };
/* 낸 보고서 뒤에 그 주 출석부가 바뀌었는가 — 출석 표시(지문)만 본다. 진급 · 반 편성 · 새 카드로 명단이 달라진 것은 지난 보고서를 바꿀 까닭이 아니다(16차 발견 426). 지문이 없는 예전 보고서는 숫자로 견준다 */
const lngSig = x => JSON.stringify((x.lng || []).filter(Boolean).map(l => [l.pid, l.weeks, l.last]).sort());   // 앞 주의 출석을 뒤늦게 바로잡으면 장기결석자가 달라진다(26차 발견 774)
/* 비교용 지난주 숫자가 달라졌는가(적혀 있던 것만 견준다 — 27차 발견 800) */
const pvDiff = (x, y) => (!x.pv || !y.pv ? [] : [['a', '출석'], ['r', '재적'], ['f', '새친구'], ['v', '방문']].filter(([k]) => (String(x.pv[k]) !== '' || (k === 'a' && String(y.pv[k]) !== '')) && String(x.pv[k]) !== String(y.pv[k])).map(([k, t]) => `${t} ${x.pv[k] === '' ? '없음' : x.pv[k]} → ${y.pv[k] === '' ? '없음' : y.pv[k]}`));
const sunMoved = (x, y) => (x.sig != null ? x.sig !== y.sig || lngSig(x) !== lngSig(y) : !sunSame(x, y));   // 그 주의 출석 · 장기결석이 달라졌다
const sunStale = (x, y) => sunMoved(x, y) || pvDiff(x, y).length > 0;
/* 저장된 보고서와 견줄 지금의 숫자: 그때 명단 그대로, 출석 표시만 지금 것으로 */
const sunNow = r => sunTake(r.dept, r.date, sunWho(r));
/* 무엇이 달라졌는지 한마디로 */
const sunDiff = (x, y) => [(x.rec ? x.a[2] : '없음') !== (y.rec ? y.a[2] : '없음') ? `출석 ${x.rec ? x.a[2] : '없음'} → ${y.rec ? y.a[2] : '없음'}` : '', lngSig(x) !== lngSig(y) ? (x.lng.length !== y.lng.length ? `장기결석자 ${x.lng.length}명 → ${y.lng.length}명` : '장기결석 주 수') : '', pvDiff(x, y).length ? `지난주 ${pvDiff(x, y).join(', ')}` : ''].filter(Boolean).join(' · ') || '출석 표시';
/* 보고서에 굳혀 두는 숫자: 그 주 출석 + 비교용 지난주. 적기 시작할 때 한 번 세어 두고, 화면 · 저장 · 인쇄가 모두 이것을 쓴다(26차 발견 778) */
const sunTake = (dept, date, who) => Object.assign(sunAuto(dept, date, who), { pv: sunPrev(dept, date) });
/* 심방 · 연락 표에서 그분의 줄: 담아 둔 줄, 없으면 손으로 같은 이름을 적어 둔 줄 */
/* 지난 보고서의 이름표: 그때 붙인 구별 표시(16년생)를 그대로 쓴다 — 뒤에 생년월일을 고치거나 카드가 없어져도 그때의 두 분이 한 분으로 보이지 않게(31차 발견 909) */
const nmThen = (ps, pn) => { const f = nameOf(ps); return p => { const x = pn && pn[p.id]; return x && x[2] && x[0] === p.name ? x[2] : f(p); }; };
const careOf = (r, pid, n, g) => r.care.find(y => y && y.pid === pid) || careHand(r, n, g)[0] || null;
/* 손으로 적은 줄을 그분의 것으로 볼 수 있는가: 이름이 같고 반도 같을 때. 반을 비워 두었으면 그 이름이 부서에 한 분뿐일 때만(다른 반의 동명이인 기록이 섞이지 않게 — 28차 발견 811) */
function careHand(r, n, g) { const t = v => String(v || '').trim(), X = r.auto || sunAuto(r.dept, r.date), bare = v => t(v).replace(/\([^)]*\)$/, ''), W = X.who || {};   // 출석을 안 적은 분까지 그때 명단에서 센다. 같은 반에 같은 이름이 둘이면 반을 적었어도 누구의 것인지 모른다(29차 발견 833)
  const ps = Object.keys(W).map(id => bkWho(id) || { id, name: ((X.pn || {})[id] || [])[0] || '' }), nm = nmThen(ps, X.pn), L = ps.length ? ps.map(p => [bare(p.name), W[p.id], nm(p)]) : X.cls.flatMap(c => [...c.here, ...c.gone.map(x => x.n)].map(x => [bare(x), c.g, x])), full = t(n) !== bare(n), all = L.filter(x => (full ? t(x[2]) === t(n) : x[0] === bare(n))), one = q => (q == null ? all : all.filter(x => t(x[1]) === t(q))).length < 2;
  return r.care.filter(y => y && !y.pid && t(y.n) && t(y.n) === t(n) && (t(y.c) ? t(y.c) === t(g) && one(g) : one())); }
/* 숫자를 새로 셀 때: 장기결석자에서 빠진 분에게 적어 둔 상황 · 조치는 "심방 · 연락 필요"로 옮겨 남긴다 */
function sunRetake(r, regrp) {
  const was = r.auto, w0 = sunWho(r), who = w0 && regrp ? { pn: w0.pn, who: Object.fromEntries(Object.entries(w0.who).map(([id, g]) => { const p = IDX.person.get(id); return [id, p && !p.shadow && p.status === '재적' && p.dept === r.dept ? mokOf(p) : g]; })) } : w0;   // 새 편성으로 바꿀 때도 명단은 그때 그대로, 반만 지금 것으로
  const now = sunTake(r.dept, r.date, who); let n = 0; if (now.rec || w0) now.fix = 1;   r.lng = r.lng || {};
  ((was && was.lng) || []).filter(Boolean).forEach(x => { const o = r.lng[x.pid], K = ['why', 'act', 'who'], t = (y, k) => String((y && y[k]) || '').trim(); if (!o || !rowHas(o) || now.lng.some(y => y && y.pid === x.pid)) return;
    /* 서로 다른 내용은 두 줄로 남긴다 — 한쪽이 비었거나 같을 때만 한 줄에 모은다(27차 발견 792) */
    const own = [...r.care.filter(y => y && y.pid === x.pid), ...careHand(r, x.n, x.g)], c = own.find(y => K.every(k => !t(y, k) || !t(o, k) || t(y, k) === t(o, k)));
    if (c) K.forEach(k => { if (!t(c, k)) c[k] = o[k] || ''; }); else { r.care = r.care.filter(rowHas); r.care.push(Object.assign(own.length ? {} : { pid: x.pid }, { n: x.n, c: x.g || '', why: o.why || '', act: o.act || '', who: o.who || '' })); } delete r.lng[x.pid]; n++; });
  r.auto = now; r.tch = r.tch || {}; if (regrp) clsTch(r.dept, r.tch); return n;   // 숫자만 바꿀 때는 비어 있던 담임 칸도 그때 그대로(28차 발견 831)
}
const sunBlank = X => (X.rec ? Math.max(0, X.r[2] - X.cls.reduce((s, c) => s + c.here.length + c.gone.length, 0)) : 0);   // 출석부에 아직 ○ · × 를 적지 않은 사람 수(16차 발견 437)
const rowHas = x => !!x && Object.entries(x).some(([k, v]) => k !== 'pid' && String(v || '').trim());   // pid(이어진 학생)만 남은 줄은 빈 줄
const sunSame = (x, y) => JSON.stringify([x.r, x.a, x.cls, x.lng]) === JSON.stringify([y.r, y.a, y.cls, y.lng]);
const newCnt = (r, k) => { const xs = (r.newc || []).filter(x => x && x.k === k && (x.n || '').trim()); return [xs.filter(x => x.s === '남').length, xs.filter(x => x.s === '여').length, xs.length]; };
function sunPrev(dept, date) { const p = sunFind(dept, addDays(date, -7)); if (p && p.auto) return { r: p.auto.r[2], a: p.auto.rec ? p.auto.a[2] : (d0 => (d0 ? Object.values(d0.m).filter(v => v === 1).length : ''))(attDoc(dept, p.date)), f: newCnt(p, '새친구')[2], v: newCnt(p, '방문')[2] }; const d = attDoc(dept, addDays(date, -7)); return { r: '', a: d ? Object.values(d.m).filter(v => v === 1).length : '', f: '', v: '' }; }
const won = v => { const t = String(v == null ? '' : v).trim(); if (!t) return ''; const n = numOf(t); return n == null ? esc(t) : n.toLocaleString('ko-KR'); };   // 칸마다도 합계와 같게 읽고, 읽지 못한 값은 적힌 그대로 보인다(20차 발견 685)
/* 헌금 네 칸의 합: '8만원'도 월별 보고서와 같게 읽는다. 읽지 못한 칸이 있으면 합계를 짐작하지 않고 "확인 필요"(19차 발견 625) */
const gsum = r => { let s = 0, bad = false, any = false; r.g.forEach(v => { if (!String(v == null ? '' : v).trim()) return; any = true; const n = numOf(v); if (n == null) bad = true; else s += n; }); return bad ? '확인 필요' : any ? s.toLocaleString('ko-KR') : ''; };   // 0원이라고 적은 것은 빈칸이 아니다(20차 발견 684)
/* 적은 수가 서로 맞는지(26차 발견 785) — 막지 않고 그 자리에서 알리기만. 인쇄에는 나오지 않는다 */
function sunChk(r) {
  const n = k => numP(r[k]), t = ['tr', 'ta', 'tb'].map(n), miss = (r.newc || []).filter(x => x && String(x.n || '').trim() && !x.k).length, sx = (r.newc || []).filter(x => x && String(x.n || '').trim() && x.k && !x.s).length;
  return { tc: t.every(x => x != null) && t[0] !== t[1] + t[2] ? `확인: 재적 ${t[0]}명 · 출석과 결석을 더하면 ${t[1] + t[2]}명` : '', nc: miss ? `확인: 구분을 고르지 않은 ${miss}명은 세지 않았습니다` : sx ? `성별을 고르지 않은 ${sx}명은 계에만 들어갑니다` : '' };
}
function sunSheetHTML(r, ed) {
  const A = r.auto || sunAuto(r.dept, r.date), T = TERMS(r.dept), P = A.pv || sunPrev(r.dept, r.date),   // 낸 보고서의 숫자(auto)는 저절로 다시 세지 않는다 — "새 숫자로 바꾸기"를 눌러야
  F = (path, o) => bkF(r, ed, path, o), nf = newCnt(r, '새친구'), nv = newCnt(r, '방문');
  const h2 = (t, s) => `<h3>${t}${s ? ` <small>${s}</small>` : ''}</h3>`, num = v => `<td class="n">${v === '' || v == null ? '' : v}</td>`, addRow = k => bkAdd(ed, k);
  const foot = () => `<div class="bft"><span></span><b>${esc(DB.church)} 교육위원회</b><span></span></div>`;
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
    ${h2('2. 새친구 · 방문자', `<span class="chk" id="sun-nc">${sunChk(r).nc}</span>`)}<table class="bt"><colgroup><col style="width:10%"><col style="width:12%"><col style="width:7%"><col style="width:14%"><col style="width:11%"><col style="width:12%"><col></colgroup><thead><tr><th>구분</th><th>이름</th><th>성별</th><th>학교 (직장)</th><th>학년 (나이)</th><th>인도자</th><th>관계 · 연락 · 후속 조치</th></tr></thead><tbody>
      ${r.newc.map((_, i) => `<tr><td class="c">${ed ? `<select data-bk="newc|${i}|k" aria-label="구분">${['', '새친구', '방문'].map(o => `<option${(r.newc[i].k || '') === o ? ' selected' : ''}>${o}</option>`).join('')}</select>` : `<div class="bv">${esc(r.newc[i].k || '')}</div>`}</td><td>${F(`newc|${i}|n`, { label: '이름' })}</td><td class="c">${ed ? `<select data-bk="newc|${i}|s" aria-label="성별">${['', '남', '여'].map(o => `<option${(r.newc[i].s || '') === o ? ' selected' : ''}>${o}</option>`).join('')}</select>` : `<div class="bv">${esc(r.newc[i].s || '')}</div>`}</td><td>${F(`newc|${i}|sc`, { label: '학교' })}</td><td class="c">${F(`newc|${i}|g`, { label: '학년' })}</td><td>${F(`newc|${i}|by`, { label: '인도자' })}</td><td>${F(`newc|${i}|memo`, { label: '관계 · 연락 · 후속 조치' })}</td></tr>`).join('')}</tbody></table>${addRow('newc')}
    ${h2('3. 헌금 집계 (원)')}<table class="bt"><thead><tr><th>① 주일헌금</th><th>② 십일조</th><th>③ 감사헌금</th><th>④ 절기·기타</th><th>합계</th></tr></thead><tbody><tr>${[0, 1, 2, 3].map(i => `<td>${ed ? F(`g|${i}`, { num: 1, label: '헌금' }) : `<div class="bv n">${won(r.g[i])}</div>`}</td>`).join('')}<td class="n b" data-ax="gsum">${gsum(r)}</td></tr></tbody></table>
    ${h2(`4. ${T.cls}별 출석`, sunBlank(A) ? `출석부에 안 적음 ${sunBlank(A)}명` : '')}<table class="bt"><colgroup><col style="width:12%"><col style="width:11%"><col><col style="width:35%"><col style="width:7%"><col style="width:7%"></colgroup><thead><tr><th>${T.cls}</th><th>${T.lead}</th><th>출석 ${T.stu}</th><th>결석 ${T.stu} · 사유</th><th>재적</th><th>출석</th></tr></thead><tbody>
      ${A.cls.map(c => `<tr><td class="c"><div class="bv">${esc(c.g || `${T.cls} 없음`)}</div></td><td class="c">${F(`tch|${c.g || '-'}`, { label: `${c.g} ${T.lead}` })}</td><td><div class="bv wrap">${esc(c.here.join(' · '))}</div></td><td><div class="bv wrap">${c.gone.map(x => `<span class="gw">${esc(x.n)}${ed ? `<input data-bk="why|${x.pid}" value="${esc(r.why[x.pid] || '')}" placeholder="사유" aria-label="${esc(x.n)} 결석 사유"><button type="button" class="gwb${r.care.some(q => q && q.pid === x.pid) ? ' on' : ''}" data-act="b-care" data-pid="${x.pid}" aria-pressed="${r.care.some(q => q && q.pid === x.pid)}" title="심방 · 연락 필요에 담기">연락</button>` : `<span class="gwv" title="${esc(r.why[x.pid] || '')}">${esc(r.why[x.pid] || '')}</span><span class="gwb" aria-hidden="true"></span>`}</span>`).join('')}</div></td>${num(c.reg)}${num(A.rec ? c.att : '')}</tr>`).join('')}
      <tr><th colspan="4">합계</th><td class="n b">${A.r[2]}</td><td class="n b">${A.rec ? A.a[2] : ''}</td></tr></tbody></table>
    ${h2('5. 심방 · 연락 필요')}<table class="bt"><colgroup><col style="width:13%"><col style="width:11%"><col style="width:31%"><col><col style="width:14%"></colgroup><thead><tr><th>이름</th><th>${T.cls}</th><th>상황 (사유)</th><th>조치</th><th>담당</th></tr></thead><tbody>
      ${r.care.map((_, i) => `<tr><td>${F(`care|${i}|n`, { label: '이름' })}</td><td class="c">${F(`care|${i}|c`, { label: T.cls })}</td><td>${F(`care|${i}|why`, { label: '상황' })}</td><td>${F(`care|${i}|act`, { label: '조치' })}</td><td>${F(`care|${i}|who`, { label: '담당' })}</td></tr>`).join('')}</tbody></table>${addRow('care')}
    ${h2('6. 장기결석자', '마지막 출석 후 3주를 넘겨 결석 — 출석부에서 채우고, 아래 줄에 더 적을 수 있습니다')}<table class="bt"><colgroup><col style="width:11%"><col style="width:13%"><col style="width:9%"><col style="width:11%"><col style="width:23%"><col><col style="width:11%"></colgroup><thead><tr><th>이름</th><th>${T.cls}</th><th>연속 결석</th><th>마지막 출석</th><th>상황 (사유)</th><th>조치</th><th>담당</th></tr></thead><tbody>
      ${A.lng.map(x => (x ? `<tr><td><div class="bv">${esc(x.n)}</div></td><td class="c"><div class="bv">${esc(x.g)}</div></td><td class="c"><div class="bv">${x.weeks}주</div></td><td class="c"><div class="bv">${md(x.last)}</div></td><td>${F(`lng|${x.pid}|why`, { label: '상황' })}</td><td>${F(`lng|${x.pid}|act`, { label: '조치' })}</td><td>${F(`lng|${x.pid}|who`, { label: '담당' })}</td></tr>` : '')).join('')}${lx.map(i => `<tr><td>${F(`lngx|${i}|n`, { label: '이름' })}</td><td class="c">${F(`lngx|${i}|c`, { label: T.cls })}</td><td class="c">${F(`lngx|${i}|wk`, { label: '연속 결석' })}</td><td class="c">${F(`lngx|${i}|last`, { label: '마지막 출석' })}</td><td>${F(`lngx|${i}|why`, { label: '상황' })}</td><td>${F(`lngx|${i}|act`, { label: '조치' })}</td><td>${F(`lngx|${i}|who`, { label: '담당' })}</td></tr>`).join('')}${A.lng.length || lx.length ? '' : '<tr><td><div class="bv"></div></td><td></td><td></td><td></td><td></td><td></td><td></td></tr>'}</tbody></table>${addRow('lngx')}
    ${foot()}</section>`;
  const p2 = `<section class="bsheet" aria-label="주일 보고서 2쪽"><div class="bp2">${esc(DB.church)} ${esc(r.dept)} 주일 보고서 · ${esc(r.date)}</div>
    ${h2('7. 교사 현황', `<span class="chk" id="sun-tc">${sunChk(r).tc}</span>`)}<table class="bt"><colgroup><col style="width:13%"><col><col style="width:13%"><col><col style="width:13%"><col></colgroup><tbody><tr><th>재적</th><td class="c">${F('tr', { num: 1, label: '교사 재적' })}</td><th>출석</th><td class="c">${F('ta', { num: 1, label: '교사 출석' })}</td><th>결석</th><td class="c">${F('tb', { num: 1, label: '교사 결석' })}</td></tr>
      <tr><th>출석 교사</th><td colspan="5">${F('tin', { label: '출석 교사' })}</td></tr><tr><th>결석 교사</th><td colspan="5">${F('tout', { label: '결석 교사' })}</td></tr></tbody></table>
    ${h2('8. 활동 · 회의')}<table class="bt"><colgroup><col style="width:13%"><col></colgroup><tbody><tr><th>예배 · 활동</th><td>${F('act', { tall: 1, label: '예배 · 활동' })}</td></tr><tr><th>교사회의</th><td>${F('meet', { tall: 1, label: '교사회의' })}</td></tr><tr><th>특이사항<br>기도제목</th><td>${F('note', { tall: 1, label: '특이사항 · 기도제목' })}</td></tr></tbody></table>
    ${h2('9. 이달 주요 일정')}<table class="bt"><colgroup><col style="width:10%"><col style="width:14%"><col><col style="width:32%"></colgroup><thead><tr><th>주차</th><th>날짜</th><th>부서 일정</th><th>교회 · 교육부 공통</th></tr></thead><tbody>
      ${[0, 1, 2, 3, 4].map(i => `<tr><td class="c"><div class="bv">${i + 1}주</div></td><td class="c">${F(`sch|${i}|0`, { label: '날짜' })}</td><td>${F(`sch|${i}|1`, { label: '부서 일정' })}</td><td>${F(`sch|${i}|2`, { label: '교회 · 교육부 공통' })}</td></tr>`).join('')}</tbody></table>
    ${h2('10. 다음 주 준비')}<table class="bt"><colgroup><col style="width:13%"><col><col style="width:13%"><col><col style="width:13%"><col></colgroup><tbody><tr><th>설교자</th><td>${F('nx|0', { label: '다음 주 설교자' })}</td><th>사회자</th><td>${F('nx|1', { label: '다음 주 사회자' })}</td><th>기도자</th><td>${F('nx|2', { label: '다음 주 기도자' })}</td></tr><tr><th>준비 사항</th><td colspan="5">${F('nx|3', { label: '준비 사항' })}</td></tr></tbody></table>
    ${h2('별첨', '기타 사항 · 건의 · 문의 등 양식에 없는 내용')}<table class="bt"><colgroup><col style="width:13%"><col></colgroup><tbody><tr><th>기타 사항</th><td>${F('ex1', { tall: 1, label: '기타 사항' })}</td></tr><tr><th>건의 · 문의</th><td>${F('ex2', { tall: 1, label: '건의 · 문의' })}</td></tr></tbody></table>
    <table class="bt bsign"><colgroup><col style="width:13%"><col></colgroup><tbody><tr><th>교육디렉터<br>확인</th><td></td></tr><tr><th>교장<br>확인</th><td></td></tr></tbody></table>
    ${foot()}</section>`;
  return p1 + p2;
}
const sunYears = dept => { const ys = DB.reports.filter(r => r.kind === 'sun' && r.dept === dept).map(r => +r.date.slice(0, 4)), ty = +lastSunday().slice(0, 4); return { min: Math.min(ty - 1, ...ys), max: ty }; };
/* 왼쪽 목록이 보여 주는 해. 고른 해(◀ ▶ · 저장)는 그날만 기억한다 — 창을 켜 둔 채 날이 바뀌면 다시 올해로(16차) */
function sunYear() { const b = bk(), c = b.sun, Y = sunYears(b.dept); if (c.year && c.yearOn !== today()) c.year = 0; return { Y, y: Math.min(Y.max, Math.max(Y.min, c.year || Y.max)) }; }
/* 저장된 보고서에 무엇이 남았는가 — "냈음" 한마디로는 빈 보고서도 다 쓴 것처럼 보였다(26차 발견 771) */
const sunState = r => { if (r.draft) return '쓰는 중'; const X = r.auto || sunAuto(r.dept, r.date), nb = sunBlank(X); return r.auto && sunMoved(r.auto, sunNow(r)) ? '출석 바뀜' : !X.rec ? '출석 없음' : nb ? `안 적음 ${nb}명` : '저장됨'; };
/* 보고서의 주일: 고른 주일. 없거나 왼쪽 목록과 다른 해이면 이번(지난) 주일, 그것도 다른 해이면 없음 */
const sunWant = y => { const d = bk().sun.date, l = lastSunday(), on = s => s && +s.slice(0, 4) === y; return on(d) ? d : on(l) ? l : ''; };
function sunList() {
  const b = bk(), ds = bkDepts(), ls = lastSunday(), { Y, y } = sunYear();
  return `${repHead()}
    ${ds.length > 1 ? `<h3>이번 주(${md(ls)}) 보고서</h3><div class="bk-sub">${ds.map(d => { const r = sunFind(d, ls); return bkRow('b-sun-dept', `data-dept="${esc(d)}"`, esc(d), r ? sunState(r) : '아직 없음', d === b.dept, r && sunState(r) === '저장됨' ? '' : 'no'); }).join('')}</div>` : ''}
    <div class="bk-yr"><button type="button" class="btn sm" data-act="b-sun-yr" data-y="${y - 1}" aria-label="${y - 1}년 보기"${y <= Y.min ? ' disabled' : ''}>◀</button><b id="bk-year">${esc(b.dept)} · ${y}년</b><button type="button" class="btn sm" data-act="b-sun-yr" data-y="${y + 1}" aria-label="${y + 1}년 보기"${y >= Y.max ? ' disabled' : ''}>▶</button></div>
    ${sunBoard(b.dept, y)}`;
}
const sunLast = (dept, y) => DB.reports.filter(x => x.kind === 'sun' && x.dept === dept && (!y || +x.date.slice(0, 4) === y)).sort(byNew)[0] || null;   // 그 부서의(그해의) 가장 최근 보고서
/* 종이 위의 안내 한 줄: 출석부와 달라진 것 · 안 적은 분. 그때 명단을 되짚을 수 없는 예전 보고서는 그렇게 알린다(814) */
function sunHint() {
  const c = bk().sun, r = c.ed ? c.d : repOf(c.id), T = TERMS(bk().dept); if (!r) return '왼쪽에서 주를 고르면 그 주의 보고서가 열립니다.';
  const A = sunAuto(r.dept, r.date), N = r.auto ? sunNow(r) : A, recent = r.date >= addDays(today(), -RECENT), X = r.auto || A, stale = r.auto && sunStale(r.auto, N), nb = sunBlank(X), isNew = c.ed && !repOf(r.id), bt = (act, t) => `<button type="button" class="lk2" data-act="${act}"${act === 'b-go-att' ? ` data-date="${r.date}"` : ''}>${t}</button>`;
  const wn = !c.ed && !stale && r.auto ? sunWhyNew(r).length : 0;
  const t = wn ? `출석부에 적은 결석 사유 ${wn}건이 보고서에 없습니다. ${bt('b-sun-why', '가져와 저장')}` : stale && (c.ed || recent) ? (recent ? `${isNew ? '적는 동안' : '보고서를 저장한 뒤'} <b>출석부</b>가 바뀌었습니다(${esc(sunDiff(r.auto, N))}).${r.auto.rec && !sunWho(r) ? ' 명단을 적어 두기 전의 보고서라 <b>재적 · 반도 지금 명단</b>으로 바뀝니다.' : ''} ${bt('b-sun-redo', c.ed ? '새 숫자로 바꾸기' : '새 숫자로 바꿔 저장')}` : `출석 숫자는 보고서를 저장할 때의 것 그대로입니다. 지금 출석부로 다시 세려면 ${bt('b-sun-redo', '새 숫자로 바꾸기')}`)
    : r.auto && sunRegrp(r, A) ? `${T.cls} 편성이 바뀌었습니다. ${bt('b-sun-regrp', c.ed ? '새 편성으로 바꾸기' : '새 편성으로 바꿔 저장')}`
    : (c.ed || recent) && !X.rec ? `${md(r.date)} 출석부가 비어 있습니다. ${bt('b-go-att', '출석부 열기')}`
    : nb && (c.ed || recent) ? `${md(r.date)} 출석부에 아직 적지 않은 ${T.stu}이 <b>${nb}명</b> 있습니다. ${bt('b-go-att', '출석부 열기')}`
    : `출석 현황 · ${T.cls}별 출석 · 장기결석자는 <b>출석부</b>에서 채웁니다. ${sunForm(c) ? '적을 것만 차례로 적으세요. 종이 양식에 그대로 들어갑니다.' : '나머지 칸만 적으면 됩니다.'}`;
  return t + (A.dbl.length ? ` · <b class="bad">두 부서 출석부에 적힌 분 ${esc(A.dbl.slice(0, 3).join(' · '))}${A.dbl.length > 3 ? ` 외 ${A.dbl.length - 3}` : ''}</b>` : '');
}
/* ── 보고서를 적는 화면(2026-12-24 교역자: "보고서 탭도, 실제로 사용하기에 편해야 합니다. 부서 교역자들이 보고서를 작성할 겁니다") ──
   종이 두 장 모양 대신 적을 것만 차례로. 칸의 자리(data-bk)는 종이와 같으므로 저장 · 인쇄 · 월별 보고서는 그대로다. "종이로 보기"를 누르면 종이에 바로 적을 수도 있다(이 브라우저가 기억).
   아직 마치지 않은 보고서(draft)는 적는 대로 저장된다. "작성 마치기"를 눌러야 "저장됨"이 된다. 마친 보고서를 고칠 때는 전처럼 [저장]을 눌러야 바뀐다 */
const repPaper = () => { const b = bk(); if (b.paper == null) { try { b.paper = localStorage.getItem('cbcs-rep-view') === 'paper'; } catch (e) { b.paper = false; } } return b.paper; };
const sunForm = c => !!c.ed && !!c.d && c.d.kind === 'sun' && !repPaper(), sunDraft = c => sunForm(c) && (!!c.d.draft || !c.d.upAt);
const tNames = dept => { const r = DB.reports.find(x => x.kind === 'tch' && x.dept === dept); return r && Array.isArray(r.ts) ? r.ts : []; };   // 부서마다 한 번 적어 두는 교사 명단
/* 교사: 빠진 분(tx = { 이름: 사유 })만 고르면 종이의 재적 · 출석 · 결석 · 이름 칸이 채워진다. ts = 이 보고서를 쓸 때의 명단 */
function tFill(r) { const ts = r.ts || [], out = ts.filter(n => r.tx && n in r.tx); Object.assign(r, { tr: String(ts.length), tb: String(out.length), ta: String(ts.length - out.length), tin: ts.filter(n => !out.includes(n)).join(', '), tout: out.map(n => n + (String(r.tx[n] || '').trim() ? `(${String(r.tx[n]).trim()})` : '')).join(', ') }); return r; }
function tUse(r, ts, keep) { const was = String(r.tout || ''), tx = {}; ts.forEach(n => { if (keep && r.tx) { if (n in r.tx) tx[n] = r.tx[n]; } else { const m = was.split(/\s*,\s*(?![^(]*\))/).map(x => /^(.*?)\s*(?:\(([^)]*)\))?$/.exec(x.trim())).find(x => x && x[1] === n); if (m) tx[n] = m[2] || ''; } }); r.ts = ts.slice(); r.tx = tx; return tFill(r); }
/* 결석 사유: 출석부에 적은 것을 보고서로(빈 칸 · 그 사이 바뀐 것). 바뀐 수를 돌려준다. 그분의 연락 · 장기결석 줄에 같은 글이 있었으면 함께 */
function sunWhySet(r, pid, v, lng) { const was = String(r.why[pid] || ''), c = r.care.find(x => x && x.pid === pid); r.why[pid] = v; if (c && String(c.why || '') === was) c.why = v; if (lng && String((r.lng[pid] || {}).why || '') === was) r.lng[pid] = Object.assign({}, r.lng[pid], { why: v }); }
const sunWhyNew = r => (r.date < addDays(today(), -RECENT) || !r.auto ? [] : r.auto.cls.flatMap(c => c.gone).map(g => [g.pid, attWhy(r.dept, r.date, g.pid)]).filter(([id, v]) => v && v !== String((r.why || {})[id] || '')));
function sunWhyPull(r) { const L = sunWhyNew(r), lg = new Set((r.auto ? r.auto.lng : []).map(x => x.pid)); r.why = r.why || {}; r.lng = r.lng || {}; r.care = r.care || [{}]; L.forEach(([id, v]) => sunWhySet(r, id, v, lg.has(id))); return L.length; }
/* 보고서에서 고친 사유를 출석부에도(두 곳이 어긋나지 않게). 저장이 실패하면 부를 되돌리기를 돌려준다 */
function sunWhyPush(c) { const r = c.d, wy = c.wy || new Set(), was = []; wy.forEach(id => { const d = attDoc(r.dept, r.date); if (!d || d.m[id] !== 0) return; const v = String(r.why[id] || '').trim(), o = attWhy(r.dept, r.date, id); if (v !== o) { was.push([id, o, v]); attWhySet(r.dept, r.date, id, v); } }); return () => was.forEach(([id, o, v]) => { if (attWhy(r.dept, r.date, id) === v) attWhySet(r.dept, r.date, id, o); }); }
/* 차례마다 얼마나 적었는가 */
function sunSteps(r) {
  const A = r.auto || sunAuto(r.dept, r.date), t = v => String(v == null ? '' : v).trim(), left = L => { const n = L.filter(v => !t(v)).length; return n ? [`${n}칸 남음`, 'todo'] : ['다 적음', 'ok']; }, gone = A.cls.flatMap(c => c.gone), nw = gone.filter(g => !t(r.why[g.pid])).length, nn = (r.newc || []).filter(x => x && t(x.n)).length, g = gsum(r);
  return [['예배', ...left(['text', 'title', 'pray', 'mc', 'preacher', 'notice', 'writer'].map(k => r[k]))], ['출석과 결석자', ...(!A.rec ? ['출석부 비어 있음', 'todo'] : nw ? [`사유 ${nw}`, 'todo'] : ['다 적음', 'ok'])], ['새친구 · 방문', ...(nn ? [`${nn}명`, 'ok'] : r.nn ? ['없음', 'ok'] : ['안 적음', 'todo'])], ['헌금', ...(g ? [g, 'ok'] : ['안 적음', 'todo'])],
    ['교사', ...(r.ts ? [Object.keys(r.tx || {}).length ? `결석 ${Object.keys(r.tx).length}` : '모두 출석', 'ok'] : t(r.ta) ? [`출석 ${t(r.ta)}`, 'ok'] : ['안 적음', 'todo'])], ['활동 · 회의 · 기도', ...left([r.act, r.meet, r.note])], ['다음 주 · 일정', ...left(r.nx || [])], ['기타 · 건의', t(r.ex1) || t(r.ex2) ? '적음' : '있을 때만', '']];
}
const sunNav = (r, m) => `<nav class="fs-nav${m ? ' m' : ''}" aria-label="보고서 차례">${sunSteps(r).map(([t, s, c], i) => `<button type="button" data-act="b-fs" data-i="${i}"><span>${t}</span><small class="${c}" data-fs="${i}">${esc(s)}</small></button>`).join('')}</nav>`;
function sunLive(r) { sunSteps(r).forEach(([, s, c], i) => $$(`[data-fs="${i}"]`).forEach(e => { e.textContent = s; e.className = c; })); }
function sunFormHTML(r) {
  const c = bk().sun, A = r.auto || sunAuto(r.dept, r.date), T = TERMS(r.dept), P = A.pv || sunPrev(r.dept, r.date), t = v => String(v == null ? '' : v).trim(), pre = c.pre || new Set(), nm = new Map(), lg = new Map(A.lng.map(x => [x.pid, x])), docs = attDocs(r.dept);
  const F = (k, l, o = {}) => `<label class="ff${o.w ? ' w' : ''}${pre.has(k) ? ' pre' : ''}">${l}${bkF(r, true, k, Object.assign({ label: l }, o))}</label>`, card = (i, h, sub, body, btn) => `<section class="fc" id="fs-${i}"><header><h2>${h}</h2>${sub ? `<p>${sub}</p>` : ''}${btn ? `<span class="sp"></span>${btn}` : ''}</header>${body}</section>`, inp = (k, l, o = '') => `<input data-bk="${k}" value="${esc(bkGet(r, k) || '')}" placeholder="${l}" autocomplete="off"${o}>`;
  /* 결석자: 이번 주에 빠진 분 + 이번 주는 안 적었지만 3주 넘게 빠진 분. 장기결석이면 조치 · 담당이 늘 열려 있다 */
  const gone = A.cls.flatMap(k => k.gone.map(g => ({ pid: g.pid, n: g.n, g: k.g }))), all = [...gone, ...A.lng.filter(x => !gone.some(g => g.pid === x.pid)).map(x => ({ pid: x.pid, n: x.n, g: x.g, only: 1 }))].map(x => Object.assign(x, { L: lg.get(x.pid), s: lg.has(x.pid) ? lg.get(x.pid).weeks : attStreak(docs, x.pid, r.date).n })).sort((a, b) => b.s - a.s || ko(a.n, b.n));
  const used = new Set(), rows = all.map(x => { const L = x.L, ci = L ? -1 : r.care.findIndex(q => q && q.pid === x.pid), on = ci >= 0, o = r.lng[x.pid] || {}, wk = x.only ? `lng|${x.pid}|why` : `why|${x.pid}`, dif = L && !x.only && t(o.why) && t(o.why) !== t(r.why[x.pid]), k = L ? `lng|${x.pid}` : `care|${ci}`; if (on) used.add(ci);
    return `<div class="fr"><div><b>${esc(x.n)}</b><small class="${L ? 'bad' : ''}">${esc(x.g || `${T.cls} 없음`)}${x.s >= 2 ? ` · ${x.s}주째` : ''}${L && L.last ? ` · 마지막 ${md(L.last)}` : ''}</small></div>${inp(wk, '사유', ` list="why-l" aria-label="${esc(x.n)} 결석 사유"`)}${L ? '<small class="bad" style="text-align:center;margin:0">장기결석</small>' : `<button type="button" class="btn sm tg${on ? ' on' : ''}" data-act="b-care" data-pid="${x.pid}" aria-pressed="${on}">연락 필요</button>`}${L || on ? `<div class="fx${dif || (on && t(r.care[ci].why) !== t(r.why[x.pid])) ? ' w3' : ''}">${dif || (on && t(r.care[ci].why) !== t(r.why[x.pid])) ? inp(`${k}|why`, '상황', ` aria-label="${esc(x.n)} 상황"`) : ''}${inp(`${k}|act`, '조치 (예: 이번 주 전화)', ` aria-label="${esc(x.n)} 조치"`)}${inp(`${k}|who`, '담당', ` aria-label="${esc(x.n)} 담당"`)}</div>` : ''}</div>`; }).join('');
  const hand = r.care.map((x, i) => (used.has(i) || !(rowHas(x) || (i === r.care.length - 1 && r.care.length > 1)) ? '' : `<div class="fr hand">${inp(`care|${i}|n`, '이름')}${inp(`care|${i}|c`, T.cls)}${inp(`care|${i}|why`, '상황')}${inp(`care|${i}|act`, '조치')}${inp(`care|${i}|who`, '담당')}</div>`)).join('') + (r.lngx || []).map((x, i) => (!rowHas(x) ? '' : `<div class="fr hand">${inp(`lngx|${i}|n`, '이름')}${inp(`lngx|${i}|wk`, '연속 결석')}${inp(`lngx|${i}|why`, '상황')}${inp(`lngx|${i}|act`, '조치')}${inp(`lngx|${i}|who`, '담당')}</div>`)).join('');
  const nb = sunBlank(A), noT = A.cls.filter(k => !t(r.tch[k.g || '-'])).length, sel = (k, L) => `<select data-bk="${k}">${L.map(o => `<option${(bkGet(r, k) || '') === o ? ' selected' : ''}>${o}</option>`).join('')}</select>`;
  const news = (r.newc || []).map((x, i) => (rowHas(x) || (i === r.newc.length - 1 && r.newc.length > 1) ? `<div class="fg f4" style="margin-top:8px"><label class="ff">구분${sel(`newc|${i}|k`, ['', '새친구', '방문'])}</label>${F(`newc|${i}|n`, '이름')}<label class="ff">성별${sel(`newc|${i}|s`, ['', '남', '여'])}</label>${F(`newc|${i}|sc`, '학교 (직장)')}${F(`newc|${i}|g`, '학년 (나이)')}${F(`newc|${i}|by`, '인도자')}<div style="grid-column:span 2">${F(`newc|${i}|memo`, '관계 · 연락 · 후속 조치', { w: 1 })}</div></div>` : '')).join('');
  const ts = tNames(r.dept), tb = `<button type="button" class="btn sm" data-act="b-tch-list">${ts.length ? '교사 명단 고치기' : '교사 명단 등록'}</button>`, out = r.ts ? r.ts.filter(n => n in (r.tx || {})) : [];
  const teach = r.ts ? `<div class="ft">${r.ts.map(n => `<button type="button" class="ft-t${out.includes(n) ? ' x' : ''}" data-act="b-tch-x" data-n="${esc(n)}" aria-pressed="${out.includes(n)}" aria-label="${esc(n)} ${out.includes(n) ? '결석' : '출석'}">${esc(n)}${out.includes(n) ? ' 결석' : ''}</button>`).join('')}</div>${out.length ? `<div class="fw">${out.map(n => `<span>${esc(n)}</span><input data-tx="${esc(n)}" value="${esc(r.tx[n] || '')}" list="why-l" placeholder="사유" autocomplete="off" aria-label="${esc(n)} 결석 사유">`).join('')}</div>` : ''}`
    : `<div class="fg">${F('tr', '재적', { num: 1 })}${F('ta', '출석', { num: 1 })}${F('tb', '결석', { num: 1 })}</div><div class="fg f2" style="margin-top:10px">${F('tin', '출석 교사')}${F('tout', '결석 교사')}</div>`;
  const schN = (r.sch || []).filter(x => x.some(v => t(v))).length;
  return `<div class="fm">${sunNav(r, 1)}
    ${card(0, '예배', pre.size ? '옅은 칸은 지난주 보고서에서 가져왔습니다.' : '', `<div class="fg">${F('text', '설교 본문')}${F('title', '설교 제목')}${F('pray', '기도 인도')}${F('mc', '인도자')}${F('preacher', '설교자')}${F('notice', '광고')}${F('writer', '작성자')}</div>`)}
    ${card(1, '출석과 결석자', `재적 ${A.r[2]} · <b>출석 ${A.rec ? A.a[2] : '—'}</b> · 결석 ${gone.length}${nb ? ` · 안 적음 ${nb}` : ''}${P.a === '' ? '' : ` (지난주 출석 ${P.a})`}`, `${rows}${hand ? `<h3 style="font-size:13px;margin:14px 0 4px;color:var(--label)">그 밖에 연락할 분</h3>${hand}` : ''}<div class="row" style="margin-top:10px"><button type="button" class="btn sm" data-act="b-row" data-k="care" data-d="1">그 밖에 연락할 분 적기</button></div>
      <details${c.tchOn ? ' open' : ''} id="fm-tch"><summary>${T.cls}별 ${T.lead}${noT ? ` · ${noT}곳 비어 있음` : ''}</summary><div class="fg f4">${A.cls.map(k => F(`tch|${k.g || '-'}`, esc(k.g || `${T.cls} 없음`))).join('')}</div></details>`, `<button type="button" class="btn sm" data-act="b-go-att" data-date="${r.date}">출석부에서 고치기</button>`)}
    ${card(2, '새친구 · 방문', `<span class="chk" id="sun-nc">${sunChk(r).nc}</span>`, news, `<button type="button" class="btn sm" data-act="b-row" data-k="newc" data-d="1">새친구 적기</button><button type="button" class="btn sm tg${r.nn ? ' on' : ''}" data-act="b-newc-no" aria-pressed="${!!r.nn}">없음</button>`)}
    ${card(3, '헌금', `합계(원) <b data-ax="gsum">${gsum(r)}</b>`, `<div class="fg f4">${['주일헌금', '십일조', '감사헌금', '절기 · 기타'].map((l, i) => F(`g|${i}`, l, { num: 1 })).join('')}</div>`)}
    ${card(4, '교사', r.ts ? `빠진 교사만 누르세요. 출석 ${r.ta} · 결석 ${r.tb}` : `<span class="chk" id="sun-tc">${sunChk(r).tc}</span>`, teach, `${!r.ts && ts.length ? '<button type="button" class="btn sm" data-act="b-tch-use">명단으로 적기</button>' : ''}${tb}`)}
    ${card(5, '활동 · 회의 · 기도제목', '', `<div class="fg">${F('act', '예배 · 활동', { tall: 1, ml: 1, w: 1 })}${F('meet', '교사회의', { tall: 1, ml: 1, w: 1 })}${F('note', '특이사항 · 기도제목', { tall: 1, ml: 1, w: 1 })}</div>`)}
    ${card(6, '다음 주 준비 · 이달 일정', '', `<div class="fg f4">${['설교자', '사회자', '기도자', '준비 사항'].map((l, i) => F(`nx|${i}`, l)).join('')}</div><details${c.schOn ? ' open' : ''} id="fm-sch"><summary>이달 주요 일정${schN ? ` · ${schN}건` : ' 적기'}</summary><div class="fs-sch"><span></span><span>날짜</span><span>부서 일정</span><span>교회 · 교육부 공통</span>${[0, 1, 2, 3, 4].map(i => `<span>${i + 1}주</span>${[0, 1, 2].map(j => bkF(r, true, `sch|${i}|${j}`, { label: `${i + 1}주 ${['날짜', '부서 일정', '공통'][j]}` })).join('')}`).join('')}</div></details>`)}
    ${card(7, '기타 · 건의', '있을 때만 적습니다.', `<div class="fg f2">${F('ex1', '기타 사항', { tall: 1, ml: 1, w: 1 })}${F('ex2', '건의 · 문의', { tall: 1, ml: 1, w: 1 })}</div>`)}
    <div class="fm-end"><span class="fm-st" id="fm-st2">${sunDraft(c) ? '적는 대로 저장됩니다. 나중에 이어서 적어도 됩니다.' : ''}</span><span class="sp"></span><button type="button" class="btn" data-act="b-paper">종이로 보기</button><button type="button" class="btn primary" data-act="b-rep-save">${sunDraft(c) ? '작성 마치기' : '저장'}</button></div>${whyList()}</div>`;
}
/* 적는 대로 저장: 손을 멈추고 2초 뒤. 다른 분이 같은 보고서를 먼저 저장했으면 멈추고 알린다("작성 마치기"를 누르면 묻는다) */
let sunT = 0;
const sunSt = (t, bad) => { const e = $('#fm-st'); if (e) { e.textContent = t; e.classList.toggle('bad', !!bad); } };
function sunLater() { const c = bk().sun; clearTimeout(sunT); if (!sunDraft(c)) return; sunSt('적는 중…'); sunT = setTimeout(() => sunFlush(c), 2000); }
async function sunFlush(c) { clearTimeout(sunT); if (c.flush) await c.flush; if (!sunDraft(c) || !c.dirty) return true; return (c.flush = sunFlush1(c).finally(() => { c.flush = null; })); }
async function sunFlush1(c) {
  const r = c.d, cur = repOf(r.id), base = r.upAt || ''; if ((cur ? cur.upAt || '' : '') !== base) { sunSt(cur ? `${cur.upBy || '다른 분'}님이 이 보고서를 먼저 저장했습니다` : '다른 분이 이 보고서를 지웠습니다', true); return false; }
  const was = r.draft, n = clone(r); Object.assign(n, { draft: 1, upBy: bkMe(), upAt: nowISO() }); const back = sunWhyPush(c); DB.reports = [...DB.reports.filter(x => x.id !== r.id), n]; c.dirty = false; r.draft = 1; r.upAt = n.upAt; r.upBy = n.upBy; sunSt('저장하는 중…');
  if (await commit()) { if (repOf(r.id)) c.id = r.id; sunSt(c.dirty ? '적는 중…' : `저장됨 ${atText(n.upAt).split(' ')[1]}`); if (S.view === 'rep' && c.ed && c.d === r && bk().navOff) { const l = $('#bk-list'); if (l) l.innerHTML = sunSideHTML(); } return true; }
  back(); if (repOf(r.id) === n) DB.reports = [...DB.reports.filter(x => x !== n), ...(cur ? [cur] : [])]; if (!was) delete r.draft; r.upAt = base; c.dirty = true; reindex(); sunSt('저장하지 못했습니다. 인터넷을 확인해 주세요', true); return false;
}
const sunSideHTML = () => { const b = bk(), c = b.sun; return sunForm(c) && !b.navOff ? `${repHead()}${sunNav(c.d)}<button type="button" class="btn sm" style="width:100%" data-act="b-nav">다른 주 보고서</button>` : (sunForm(c) ? '<button type="button" class="btn sm" style="width:100%;margin-bottom:10px" data-act="b-nav">차례로 돌아가기</button>' : '') + sunList(); };
/* 새 보고서: 지난 보고서의 "다음 주 준비"가 먼저, 없으면 지난주 것을 이어 쓴다(기도 인도는 주마다 바뀌므로 준비에 적힌 것만). 채운 칸은 옅게 보인다 */
function sunFill(r, p) {
  const set = new Set(), put = (k, v) => { if (!String(r[k] || '').trim() && String(v || '').trim()) { r[k] = v; set.add(k); } }, ts = tNames(r.dept);
  if (p) { const nx = p.nx || []; put('preacher', nx[0]); put('mc', nx[1]); put('pray', nx[2]); ['mc', 'preacher', 'notice', 'tr'].forEach(k => put(k, p[k])); if (p.date.slice(0, 7) === r.date.slice(0, 7)) r.sch = r.sch.map((x, i) => (p.sch[i] || x).slice()); }
  if (ts.length) tUse(r, ts); set.delete('tr'); if (p && r.writer) set.add('writer'); sunWhyPull(r); return set;
}
Object.assign(ACT, {
  'b-paper': async () => { const b = bk(), c = b.sun; if (sunDraft(c) && c.dirty) await sunFlush(c); b.paper = !repPaper(); try { localStorage.setItem('cbcs-rep-view', b.paper ? 'paper' : 'form'); } catch (e) { /* 기억하지 못해도 된다 */ } renderSun(); const m = $('#bk-main'), w = $('.bk-wrap'); if (m) m.scrollTop = 0; if (w) w.scrollTop = 0; },
  'b-nav': () => { bk().navOff = !bk().navOff; $('#bk-list').innerHTML = sunSideHTML(); },
  'b-fs': el => { const t = $(`#fs-${el.dataset.i}`); if (!t) return; t.scrollIntoView({ block: 'start' }); const f = t.querySelector('textarea,input,select,.ft-t'); if (f && innerWidth > 860) f.focus({ preventScroll: true }); },
  'b-newc-no': () => { const c = bk().sun, r = c.d; if (!r) return; if (!r.nn && r.newc.some(rowHas)) return toast('적은 새친구가 있습니다. 먼저 지워 주세요.', 'bad'); if (r.nn) delete r.nn; else { r.nn = 1; r.newc = [{}]; } c.dirty = true; repKeep(renderSun); sunLater(); },
  'b-tch-x': el => { const c = bk().sun, r = c.d, n = el.dataset.n; if (!r || !r.ts) return; r.tx = r.tx || {}; if (n in r.tx) delete r.tx[n]; else r.tx[n] = ''; tFill(r); c.dirty = true; repKeep(renderSun); sunLater(); const t = $$('#fs-4 .ft-t').find(x => x.dataset.n === n); if (t) t.focus({ preventScroll: true }); },
  'b-tch-use': () => { const c = bk().sun; tUse(c.d, tNames(c.d.dept)); c.dirty = true; repKeep(renderSun); sunLater(); },
  'b-tch-list': async () => { const c = bk().sun, dept = bk().dept, was = tNames(dept), v = await ask(`${dept} 교사 명단`, `<div class="form2"><label>한 줄에 한 분씩 적으세요. 보고서에서는 빠진 분만 누르면 됩니다.<textarea id="tch-l" class="f" rows="12" autofocus>${esc(was.join('\n'))}</textarea></label></div>`, [{ label: '저장', cls: 'primary', val: () => $('#tch-l').value }, { label: '취소', cls: 'ghost', val: null }]); if (v == null) return;
    const ts = [...new Set(v.split(/[\n,]/).map(x => x.replace(/[()|]/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean))], id = `tch|${dept}`, old = DB.reports.find(x => x.id === id); if (JSON.stringify(ts) === JSON.stringify(was)) return;
    const n = { id, kind: 'tch', dept, ts, upBy: bkMe(), upAt: nowISO() }; DB.reports = [...DB.reports.filter(x => x.id !== id), ...(ts.length ? [n] : [])]; if (!(await commit())) { DB.reports = [...DB.reports.filter(x => x.id !== id), ...(old ? [old] : [])]; reindex(); return; }
    if (c.ed && c.d && c.d.dept === dept) { if (ts.length) tUse(c.d, ts, !!c.d.ts); else { delete c.d.ts; delete c.d.tx; } c.dirty = true; repKeep(renderSun); sunLater(); } toast(`교사 ${ts.length}명을 저장했습니다.`); },
  'b-sun-why': async () => { const c = bk().sun, r = repOf(c.id); if (c.ed || !r) return; Object.assign(c, { ed: true, dirty: true, d: clone(r), wy: null }); sunWhyPull(c.d); if (r.draft) { const ok = await repPut(c, {}, repName(r)); return ok; } await sunSave(); },
});
document.addEventListener('input', e => { const t = e.target; if (!t.dataset || t.dataset.tx == null || S.view !== 'rep') return; const c = bk().sun; if (!c.ed || !c.d || !c.d.tx) return; c.d.tx[t.dataset.tx] = t.value; tFill(c.d); c.dirty = true; sunLater(); });
document.addEventListener('toggle', e => { const c = S.bk && S.bk.sun; if (!c || !e.target.id) return; if (e.target.id === 'fm-tch') c.tchOn = e.target.open; if (e.target.id === 'fm-sch') c.schOn = e.target.open; if (e.target.open && /^fm-/.test(e.target.id)) bkGrow(); }, true);
const sunOpenEd = x => { const d = clone(x); if (attDoc(d.dept, d.date) && !(d.auto && d.auto.rec)) sunRetake(d); const n = sunWhyPull(d); return { ed: true, dirty: false, d, pre: null, wy: null, n }; };
function renderSun() {
  const b = bk(), c = b.sun, { y } = sunYear(); if (!c.ed) { const r0 = repOf(c.id); if (!r0 || r0.kind !== 'sun' || r0.dept !== b.dept || +r0.date.slice(0, 4) !== y) { const w = sunWant(y), l = w ? sunFind(b.dept, w) : sunLast(b.dept, y); c.id = l ? l.id : null; } }
  if (!c.ed && b.cont) { const x = repOf(c.id); if (x && x.draft && b.cont === x.id && !repPaper()) Object.assign(c, sunOpenEd(x)); b.cont = ''; }   // 고른 것이 없으면 고른 주일(처음에는 이번 주일)의 보고서, 없으면 쓰기 단추. 다른 해를 보는 중이면 그해의 가장 최근 보고서 — 왼쪽과 오른쪽의 해가 어긋나지 않게(16차 발견 431). 그해 것이 없으면 빈 안내
  const r = c.ed ? c.d : repOf(c.id), isNew = c.ed && !repOf(c.d.id);
  const ttl = r ? `<h1>${esc(r.dept)} 주일 보고서</h1><span class="note">${weekText(r.date)}${r.draft && !c.ed ? ` · 쓰는 중 ${esc(r.upBy || '')}` : r.upBy ? ` · 마지막 저장 ${esc(r.upBy)}` : ''}</span>` : `<h1>${esc(b.dept)} 주일 보고서</h1>`;
  const form = sunForm(c), dr = sunDraft(c), pb = `<button class="btn${form ? '' : ' x'}" data-act="b-paper">${form ? '종이로 보기' : '쉽게 적기'}</button>`;
  const btns = !r ? '' : c.ed ? `${dr ? '<span class="fm-st" id="fm-st"></span>' : ''}<button class="btn x" data-act="b-sun-copy" title="지난 보고서에서 빈 칸만 채웁니다 — 작성자 · 인도자 · 설교자 · 기도인도 · 광고자 · 담임교사 · 교사 · 이달 일정">지난주에서 가져오기</button><button class="btn${form ? ' x' : ''}" data-act="b-rep-print" title="지금 적은 대로 인쇄합니다">인쇄</button>${isNew ? '' : '<button class="btn danger x" data-act="b-rep-del">지우기</button>'}${dr && !isNew ? '' : `<button class="btn${form && !dr ? '' : ' x'}" data-act="b-rep-cancel">${dr ? '쓰지 않고 닫기' : '취소'}</button>`}${pb}<button class="btn primary" data-act="b-rep-save">${dr ? '작성 마치기' : '저장'}</button>` : `<button class="btn" data-act="b-rep-print">인쇄</button><button class="btn primary" data-act="b-rep-edit">${r.draft ? '이어서 쓰기' : '수정'}</button>`;
  if (r && c.ed && !form) { if (!Array.isArray(r.lngx)) r.lngx = []; if (!(r.auto || sunAuto(r.dept, r.date)).lng.length && !r.lngx.length) r.lngx.push({}); }   // 장기결석자가 없으면 적을 줄 하나(볼 때의 빈 줄과 같은 자리)
  const yw = sunWant(y), d = yw && attDoc(b.dept, yw), D = d ? sunAuto(b.dept, yw) : null;
  repFrame(sunSideHTML(), ttl, btns, sunHint(), r ? (form ? sunFormHTML(r) : sunSheetHTML(r, c.ed)) : yw ? bkEmpty(`<b>${esc(b.dept)} · ${md(yw)} 주일 보고서가 아직 없습니다.</b><br>${D && D.rec ? `출석 ${D.a[2]} / ${D.r[2]}명${sunBlank(D) ? ` · 안 적음 ${sunBlank(D)}명` : ''}` : '출석부도 아직 비어 있습니다.'}`, `<div class="row"><button class="btn primary" data-act="b-sun-open" data-date="${yw}">${md(yw)} 보고서 쓰기</button><button class="btn" data-act="b-go-att" data-date="${yw}">${md(yw)} 출석부</button></div>`)
    : bkEmpty(`${esc(b.dept)} · ${y}년 보고서가 아직 없습니다. 왼쪽에서 주를 고르면 쓸 수 있습니다.`));
  const on = $('#bk-list .bk-row.on'); if (on) on.scrollIntoView({ block: 'nearest' });
}
async function sunSave() {
  const c = bk().sun, r = c.d; if (!r) return true; clearTimeout(sunT); if (c.flush) { await c.flush; if (c.d !== r) return true; }
  /* 그 주 출석이 아직 저장되는 중이면 끝난 뒤에 숫자를 확정한다(28차 발견 818) */
  if (attBusy(r.dept)) { toast('출석을 저장하는 중입니다. 끝나는 대로 보고서를 저장합니다.', '', 9000); if (!(await attCalm(r.dept))) { toast('출석이 아직 저장되지 않아 보고서를 저장하지 못했습니다. 적으신 것은 그대로 있습니다. 잠시 뒤 다시 저장해 주세요.', 'bad', 8000); return false; } if (c.d !== r) return false; }
  r.newc = r.newc.filter(x => x && Object.values(x).some(v => String(v || '').trim())); if (!r.newc.length) r.newc = [{}];
  r.care = r.care.filter(rowHas); if (!r.care.length) r.care = [{}];
  r.lngx = (r.lngx || []).filter(rowHas);
  r.auto = r.auto || sunTake(r.dept, r.date); if (r.auto.rec) r.auto.fix = 1; r.made = r.made || today();
  const dr = r.draft; delete r.draft; const back = sunWhyPush(c), ok = await repPut(c, { date: r.date, year: +r.date.slice(0, 4), yearOn: today() }, `${r.dept} ${md(r.date)} 주일 보고서`); if (!ok) { back(); if (dr && c.d === r) { r.draft = 1; if (S.view === 'rep') repKeep(renderSun); } } return ok;
}

/* 보고서 현황 — 예전 HTML 양식의 "52주 현황판"과 같은 꼴(2026-12-19 교역자: "html처럼 보고서 현황은 간략화 하세요"): 달마다 한 줄, 주일마다 작은 칸.
   저장됨(찬 칸) · 빠짐(붉은 칸 — 첫 보고서 뒤의 지난 주일인데 보고서가 없음) · 앞으로(점선). 칸을 누르면 그 주의 보고서가 열리거나(있으면) 바로 쓴다(없으면) */
const repHead = () => { const b = bk(), ds = bkDepts(); return `${ds.length > 1 ? deptPills('sdept') : `<b class="bk-dept">${esc(b.dept)}</b>`}
    <div class="bk-seg" role="group" aria-label="보고서 종류">${[['sun', '주일 보고서'], ['mon', '월별 보고서']].map(([k, t]) => `<button type="button" class="${b.kind === k ? 'on' : ''}" data-act="b-kind" data-k="${k}" aria-pressed="${b.kind === k}">${t}</button>`).join('')}</div>`; };
const bkStat = (n, unit) => `<div class="bk-stat"><div><b>${n.ok}</b>저장</div>${n.drf == null ? '' : `<div><b>${n.drf}</b>쓰는 중</div>`}<div class="${n.miss ? 'miss' : ''}"><b>${n.miss}</b>빠짐</div><div><b>${n.fut}</b>남은 ${unit}</div></div>`;
const BK_LEG = '<div class="bk-leg"><span><i class="k ok"></i>저장됨</span><span><i class="k miss"></i>빠짐</span><span><i class="k fut"></i>앞으로</span></div>';
function sunBoard(dept, y) {
  const c = bk().sun, ls = lastSunday(), all = DB.reports.filter(r => r.kind === 'sun' && r.dept === dept).map(r => r.date).sort(), has = new Set(all), drf = new Set(DB.reports.filter(r => r.kind === 'sun' && r.dept === dept && r.draft).map(r => r.date)), first = all[0] || '', n = { ok: 0, drf: 0, miss: 0, fut: 0, pre: 0 };
  const cur = c.ed && c.d ? c.d.date : c.id ? (repOf(c.id) || {}).date : sunWant(y);
  const rows = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(m => { const ss = sundaysIn(y, m); return `<div class="bk-mo"><span>${m}월</span>${[0, 1, 2, 3, 4].map(i => { const s = ss[i]; if (!s) return '<i></i>';
    const st = drf.has(s) ? 'drf' : has.has(s) ? 'ok' : s > ls ? 'fut' : first && s > first ? 'miss' : 'pre'; n[st]++;
    const tip = `${weekNo(s)}주차 · ${md(s)} · ${st === 'ok' ? '저장된 보고서 열기' : st === 'drf' ? '쓰는 중 — 이어서 쓰기' : st === 'fut' ? '아직 오지 않은 주' : '보고서 없음 — 눌러서 쓰기'}`;
    return `<button type="button" class="wk ${st}${s === cur ? ' on' : ''}" data-act="b-sun-open" data-date="${s}" title="${tip}" aria-label="${tip}"${st === 'fut' ? ' disabled' : ''}>${+s.slice(8)}</button>`; }).join('')}</div>`; }).join('');
  return `${bkStat(n, '주')}<div class="bk-grid" id="bk-grid">${rows}</div>${BK_LEG.replace('저장됨</span>', '저장됨</span><span><i class="k drf"></i>쓰는 중</span>')}`;
}

/* ───────── 월별 보고서(교육부) — 교육부 주일 보고서 공통 양식의 "월별보고서"와 같은 칸(2026-12-19 교역자: "월별보고서는 남깁니다") ─────────
   DB.reports = [{ id: 'mon|부서|연-월', kind: 'mon', dept, ym, made, writer, rp[5] · rpx(이달 보고), pl[5] · plx(다음 달 계획),
     w[5]{ g 헌금, m 남, f 여, t 합계, r 재적, n 새친구, x 특이사항 }, sx, bud 부서 예산, prev 전월 잔액, dprev 찬조금 전월 이월, dnote, acc[]{ d, k 구분, item, memo, amt, note } }]
   출석 · 헌금 · 새친구는 그 달의 주일 보고서(없으면 출석부)에서 가져와 칸에 넣는다 — 고쳐 적을 수 있고, "주일 보고서에서 다시 가져오기"로 다시 넣는다. 합계 · 예산 · 찬조금 · 항목별 소계는 셈한다 */
const ymAdd = (ym, k) => iso(new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + k, 1)).slice(0, 7);
const monDefault = () => { const t = today(); return +t.slice(8) <= 15 ? ymAdd(t.slice(0, 7), -1) : t.slice(0, 7); };   // 15일까지는 지난달 것을 쓴다(공통 양식과 같게)
const monId = (dept, ym) => `mon|${dept}|${ym}`;
const monFind = (dept, ym) => DB.reports.find(r => r.kind === 'mon' && r.dept === dept && r.ym === ym) || null;
const monOf = dept => DB.reports.filter(r => r.kind === 'mon' && r.dept === dept).sort((a, b) => (a.ym < b.ym ? 1 : a.ym > b.ym ? -1 : 0));   // 최근 달이 위
const monText = ym => `${+ym.slice(0, 4)}년 ${+ym.slice(5, 7)}월`;
const monSuns = ym => sundaysIn(+ym.slice(0, 4), +ym.slice(5, 7));
const numOf = v => { const s = String(v == null ? '' : v).replace(/[,\s]/g, '').replace(/원$/, '').replace(/^[−–]/, '-'); if (s !== '' && !isNaN(+s)) return +s;
  const U = { 억: 1e8, 만: 1e4, 천: 1e3, 백: 1e2 }, m = /^(-?)((?:\d+(?:\.\d+)?[억만천백]?)+)$/.exec(s); if (!m || !/[억만천백]/.test(s)) return null;   // '8만' · '2천' · '1만5천'(18차 발견 563). '칠백'처럼 숫자가 없는 글은 읽지 않는다
  /* 큰 자리부터 차례로 적은 것만(1만5천 · 3만2천5백). '1만2만' · '2원5천원'처럼 자리가 겹치거나 거꾸로이면 읽지 않는다(19차 발견 626) */
  let t = 0, pu = Infinity, bad = false; m[2].replace(/(\d+(?:\.\d+)?)([억만천백]?)/g, (_, n, u) => { const k = U[u] || 1, v = +n * k; if (k >= pu || (pu !== Infinity && v >= pu)) bad = true; pu = k; t += v; return ''; }); return bad ? null : (m[1] ? -1 : 1) * t; };
const numP = v => { const s = String(v == null ? '' : v).trim(); return /원/.test(s) ? null : numOf(s.replace(/\s*명$/, '')); };   // 사람 수: '3명'은 읽고 '3원'은 읽지 않는다. 금액은 그 반대(27차 발견 806)
const fmtN = v => (v == null || isNaN(v) ? '' : Math.round(v).toLocaleString('ko-KR'));
const ACC_KINDS = ['정규예산', '찬조금 수입', '찬조금 지출'], CAT_ORD = { reg: 0, din: 1, dout: 2 }, CAT_NAME = { reg: '정규예산', din: '찬조금 수입', dout: '찬조금 지출' };
const accCat = k => { const s = String(k || '').replace(/\s/g, ''); return /찬조|수입/.test(s) ? (/수입/.test(s) ? 'din' : 'dout') : 'reg'; };   // 비우면 정규예산
const MON0 = () => ({ id: '', kind: 'mon', dept: '', ym: '', made: '', writer: '', rp: ['', '', '', '', ''], rpx: '', pl: ['', '', '', '', ''], plx: '', w: [0, 1, 2, 3, 4].map(() => ({ g: '', m: '', f: '', t: '', r: '', n: '', x: '' })), sx: '',
  bud: '', prev: '', dprev: '', dnote: '', acc: [{}, {}, {}], upBy: '', upAt: '' });
const actOf = r => (String(r.act || '').trim() || String(r.meet || '').trim()).split('\n').map(l => l.replace(/^\s*(\d+\s*[).]|[가-하]\s*\.|\(\d+\)|[-·•▲※])\s*/, '').trim()).filter(Boolean).join(' / ').slice(0, 300);
/* 그 달 주마다: 주일 보고서가 있으면 그 보고서의 굳은 숫자 · 헌금 · 새친구, 없으면 출석부의 숫자만 */
function monPull(dept, ym) {
  const ss = monSuns(ym);
  return [0, 1, 2, 3, 4].map(i => { const s = ss[i], z = { g: '', m: '', f: '', t: '', r: '', n: '', x: '' }; if (!s) return z;
    const r = sunFind(dept, s), A = r ? (r.auto && (r.auto.rec || !attDoc(dept, s)) ? r.auto : sunAuto(dept, s)) : (attDoc(dept, s) ? sunAuto(dept, s) : null);   // 출석을 적기 전에 저장한 보고서면 지금 출석부로
    if (A && A.rec) Object.assign(z, { m: String(A.a[0]), f: String(A.a[1]), t: String(A.a[2]), r: String(A.r[2]) }); else if (r && A) z.r = String(A.r[2]);
    if (r) { const names = (r.newc || []).filter(x => x && x.k === '새친구' && (x.n || '').trim()).map(x => x.n.trim()); Object.assign(z, { g: gsum(r), n: String(names.length), x: names.length ? `새친구 ${names.join(', ')}` : '' }); }
    z.xa = z.x; z.au = { g: z.g, m: z.m, f: z.f, t: z.t, r: z.r, n: z.n }; return z; });   // xa = 특이사항에 프로그램이 넣은 부분(다시 가져올 때 이 부분만 새로 쓴다 — 17차 발견 505)
}
function monCalc(r) {
  let g = 0, gany = false, n = 0, lastR = '', reg = 0, din = 0, dout = 0; const tm = [], tf = [], tt = [], groups = new Map(), badC = { reg: 0, din: 0, dout: 0 };
  const suns = r.ym ? monSuns(r.ym) : null;
  (r.w || []).forEach((w, wi) => { if (suns && !suns[wi]) return;   /* 그 달에 없는 주(17차 발견 507) */ const gv = numOf(w.g); if (gv != null) { g += gv; gany = true; } const t = numP(w.t);
    if (t != null) { tt.push(t); const m = numP(w.m), f = numP(w.f); if (m != null) tm.push(m); if (f != null) tf.push(f); }
    if (String(w.r || '').trim()) lastR = String(w.r).trim(); n += numP(w.n) || 0; });
  const avg = a => (a.length ? String(Math.round(a.reduce((x, y) => x + y, 0) / a.length * 100) / 100) : '');
  (r.acc || []).forEach(a => { const amt = numOf(a && a.amt); if (amt == null) { if (a && String(a.amt || '').trim()) badC[accCat(a.k)]++; return; } const cat = accCat(a.k); if (cat === 'din') din += amt; else if (cat === 'dout') dout += amt; else reg += amt;
    const item = String(a.item || '').trim() || '(항목 없음)', key = `${cat}\u0001${item}`, x = groups.get(key) || { cat, item, n: 0, sum: 0 }; x.n++; x.sum += amt; groups.set(key, x); });
  const bud = numOf(r.bud), prv = numOf(r.prev), txt = v => String(v == null ? '' : v).trim() !== '';
  /* 숫자로 읽지 못한 금액(전월 잔액 · 찬조금 이월 · 부서 예산 · 주별 헌금): 0이나 빈칸으로 치고 셈하지 않는다 — 어느 칸인지 알린다(18차 발견 563) */
  const badF = [txt(r.bud) && bud == null ? '부서 예산' : '', txt(r.prev) && prv == null ? '전월 잔액' : '', txt(r.dprev) && numOf(r.dprev) == null ? '찬조금 전월 이월' : '', ...(r.w || []).map((w, wi) => ((!suns || suns[wi]) && txt(w.g) && numOf(w.g) == null ? `${wi + 1}주 헌금` : ''))].filter(Boolean);
  if (badF.some(x => /헌금/.test(x))) gany = false;
  const C = { sg: gany ? fmtN(g) : '', sm: tm.length === tt.length ? avg(tm) : '', sf: tf.length === tt.length ? avg(tf) : '', st: avg(tt), sr: lastR, sn: tt.length || n ? String(n) : '',   // 남 · 여가 빠진 주가 있으면 평균이 틀어지므로 비운다
    reg: fmtN(reg), din: fmtN(din), dout: fmtN(dout), sub: [...groups.values()].sort((a, b) => CAT_ORD[a.cat] - CAT_ORD[b.cat]), spend: reg ? fmtN(reg) : '', brem: '', cum: '', rate: '', drem: fmtN((numOf(r.dprev) || 0) + din - dout) };
  /* 지난달 잔액을 모른다(보고서가 없었음 · 있어도 잔액이 비어 있었음): 전월 잔액을 적기 전에는 잔액을 셈하지 않는다. 빠졌던 달을 뒤늦게 적었으면 그렇게 알린다(18차 발견 561 · 562) */
  { const gm = r.gap ? +r.gap.slice(5, 7) : 0, pvM = r.gap && r.dept ? monFind(r.dept, r.gap) : null, late = !!pvM && (r.gapk !== 'blank' || (P => P.brem !== '')(monCalc(pvM)));   // 비어 있던 지난달 잔액을 그 뒤에 채웠는지도 지금 보고서로 다시 본다(19차 발견 624)
    C.gap = r.gap && prv == null ? (late ? `${gm}월 ${r.gapk === 'blank' ? '잔액이 채워졌습니다' : '보고서가 생겼습니다'} · "다시 가져오기"를 누르면 잔액을 이어받습니다` : r.gapk === 'blank' ? `${gm}월 보고서의 잔액이 비어 있습니다 · 전월 잔액을 적으면 셈합니다` : `${gm}월 보고서 없음 · 전월 잔액을 적으면 셈합니다`) : '';
    /* 정규 잔액은 적었는데 찬조금 이월만 비었을 때도 알린다(624) */
    if (!C.gap && r.gap && String(r.dprev == null ? '' : r.dprev).trim() === '' && r.ym) { const dr = pvM ? monCalc(pvM).drem : ''; if (dr !== '') C.gap = `${gm}월 찬조금 잔액이 있습니다 · "다시 가져오기"를 누르면 이어받습니다`; } }
  if ((r.gap && numOf(r.dprev) == null) || badF.includes('찬조금 전월 이월') || badC.din || badC.dout) C.drem = '';   // 읽지 못한 지출이 있으면 그 재원의 잔액은 아직 모른다 — 다음 달로도 넘기지 않는다(19차 발견 627)
  C.bad = (r.acc || []).filter(a => a && String(a.amt || '').trim() && numOf(a.amt) == null).length;   // 금액을 숫자로 읽지 못한 줄(합계에서 빠진다 — 알려 준다. 17차 발견 508)
  { const L = [C.bad ? `회계 내역 ${C.bad}줄` : '', ...badF].filter(Boolean); C.badT = L.length ? `금액을 숫자로 읽지 못했습니다(${L.join(' · ')}) · 2,000처럼 적어 주세요` : ''; }
  if (badC.reg) { C.spend = ''; C.reg = '확인 필요'; } if (badC.din) C.din = '확인 필요'; if (badC.dout) C.dout = '확인 필요';   // 읽지 못한 금액이 있는 재원의 합계는 확정된 숫자처럼 보이지 않게(20차 발견 686)
  if (bud && !(r.gap && prv == null) && !badF.includes('전월 잔액') && !badC.reg) { const rem = (prv != null ? prv : bud) - reg, cum = bud - rem; Object.assign(C, { spend: fmtN(reg), brem: fmtN(rem), cum: fmtN(cum), rate: `${Math.round(cum / bud * 1000) / 10}%` }); }   // 이달 잔액 = 전월 잔액 − 이달 정규예산 지출, 누계 지출 = 부서 예산 − 이달 잔액
  return C;
}
/* 주별 숫자가 서로 맞지 않거나 읽지 못한 줄 */
function monChk(r) {
  const ss = monSuns(r.ym), out = []; (r.w || []).forEach((w, i) => { if (!ss[i]) return; const t = v => String(v == null ? '' : v).trim(), v = k => numP(w[k]), bad = [['m', '남'], ['f', '여'], ['t', '합계'], ['r', '재적'], ['n', '새친구']].filter(([k]) => t(w[k]) && v(k) == null).map(x => x[1]);
    if (bad.length) out.push(`${i + 1}주 ${bad.join(' · ')} 칸은 숫자로 적어 주세요`); else if (v('t') != null && (v('m') || 0) + (v('f') || 0) > v('t')) out.push(`${i + 1}주 남 · 여를 더하면 합계보다 많습니다`); else if (v('t') != null && v('m') != null && v('f') != null && v('m') + v('f') !== v('t') && w.au && [['m', '남'], ['f', '여'], ['t', '합계']].some(([k]) => String(w.au[k]) !== t(w[k]))) out.push(`${i + 1}주 ${[['m', '남'], ['f', '여'], ['t', '합계']].filter(([k]) => String(w.au[k]) !== t(w[k])).map(x => x[1]).join(' · ')} 칸은 직접 적으신 수입니다. 남 · 여를 더하면 ${v('m') + v('f')}명, 합계는 ${v('t')}명`);
    else if (v('t') != null && v('r') != null && v('t') > v('r')) out.push(`${i + 1}주 출석이 재적보다 많습니다`); }); return out.map(x => '확인: ' + x);
}
/* 가져온 뒤에 원본(주일 보고서 · 출석부)이 달라진 주 */
const monStale = r => { const ss = monSuns(r.ym), P = monPull(r.dept, r.ym); return ss.filter((s, i) => { const o = r.w[i] && r.w[i].au; return o && ['g', 'm', 'f', 't', 'r', 'n'].some(k => String(o[k] || '') !== String(P[i][k] || '')); }); };
function monNew(dept, ym) {
  const r = Object.assign(MON0(), { id: monId(dept, ym), dept, ym, made: today(), writer: bkMe() }), olds = monOf(dept).filter(x => x.ym < ym), prev = monFind(dept, ymAdd(ym, -1)), same = olds.find(x => x.ym.slice(0, 4) === ym.slice(0, 4)), ss = monSuns(ym);
  if (olds[0] && olds[0].writer) r.writer = olds[0].writer;
  if (prev) { const C = monCalc(prev); r.dprev = C.drem; if (ym.slice(5) !== '01') { r.bud = prev.bud; r.prev = C.brem; }
    if ((ym.slice(5) !== '01' && String(prev.bud || '').trim() && C.brem === '') || C.drem === '') { r.gap = prev.ym; r.gapk = 'blank'; } }   // 지난달의 잔액이 비어 있었으면(미확인) 이달 잔액도 셈하지 않는다 — 한 달 뒤에 예산 전액 · 찬조금 0원으로 돌아오지 않게(18차 발견 561)
  else if (same) { r.bud = same.bud; r.gap = ymAdd(ym, -1); }   // 예산 · 찬조금 잔액은 지난달 보고서에서 이어받는다(1월의 부서 예산은 새로 적는다). 지난달 보고서가 없으면 그 달을 적어 둔다 — 전월 잔액을 적기 전에는 잔액을 셈하지 않는다(17차 발견 506)
  r.w = monPull(dept, ym); r.rp = r.rp.map((_, i) => { const sr = ss[i] && sunFind(dept, ss[i]); return sr ? actOf(sr) : ''; });
  return r;
}
const subHTML = C => (C.sub.length ? C.sub.map(x => `<tr><td class="c"><div class="bv">${CAT_NAME[x.cat]}</div></td><td><div class="bv">${esc(x.item)}</div></td><td class="n">${x.n}건</td><td class="n b">${fmtN(x.sum)}</td></tr>`).join('') : '<tr><td colspan="4"><div class="bv" style="text-align:center;color:#777">회계 내역이 없습니다</div></td></tr>');
function monSheetHTML(r, ed) {
  const C = monCalc(r), F = (path, o) => bkF(r, ed, path, o), nx = ymAdd(r.ym, 1), s1 = monSuns(r.ym), s2 = monSuns(nx), M = +r.ym.slice(5, 7), MN = +nx.slice(5, 7), ax = (k, cls, src) => `<td class="n${cls || ''}" data-ax="m-${k}">${C[src || k]}</td>`;
  const W = (path, lab) => (ed ? F(path, { num: 1, label: lab }) : `<div class="bv n">${numOf(bkGet(r, path)) == null ? esc(bkGet(r, path) || '') : fmtN(numOf(bkGet(r, path)))}</div>`);   // 금액: 볼 때는 쉼표를 넣어
  const h2 = (t, s) => `<h3>${t}${s ? ` <small>${s}</small>` : ''}</h3>`, foot = () => `<div class="bft"><span></span><b>${esc(DB.church)} 교육위원회</b><span></span></div>`;
  const wk = (ss, i) => `${i + 1}주${ss[i] ? ` <small>(${md(ss[i])})</small>` : ''}`, PH = '그 밖에 적을 일 (수련회, 교육, 회의 등)';
  const plan = (k, ss) => `<table class="bt"><colgroup><col style="width:14%"><col></colgroup><tbody>${[0, 1, 2, 3, 4].map(i => `<tr><th>${wk(ss, i)}</th><td>${F(`${k}|${i}`, { ml: 1, label: `${i + 1}주` })}</td></tr>`).join('')}<tr><th>※</th><td>${F(`${k}x`, { ml: 1, label: '그 밖에', ph: PH })}</td></tr></tbody></table>`;
  const p1 = `<section class="bsheet bmon" aria-label="월별 보고서 1쪽">
    <div class="bhd"><div class="bttl mon"><span>${esc(r.dept)} · ${monText(r.ym)}<br>월별 보고서</span></div><table class="bt bmeta"><colgroup><col style="width:11%"><col style="width:30.5%"><col style="width:12.5%"><col style="width:46%"></colgroup><tbody>
      <tr><th>작성일</th><td><div class="bv one">${esc(r.made || '')}</div></td><th>보고 월</th><td><div class="bv one">${monText(r.ym)}</div></td></tr>
      <tr><th>작성자</th><td>${F('writer', { label: '작성자' })}</td><th>최종수정</th><td><div class="bv one">${esc(atText(r.upAt))}</div></td></tr></tbody></table></div>
    ${h2(`1. ${M}월 보고`)}${plan('rp', s1)}
    ${h2(`2. ${MN}월 계획`)}${plan('pl', s2)}
    ${h2('3. 출석 현황 및 헌금 집계', `헌금 · 새친구는 합계, 남 · 여 · 출석은 적힌 주의 평균, 재적은 마지막 주`)}<table class="bt"><colgroup><col style="width:7%"><col style="width:9%"><col style="width:14%"><col style="width:8%"><col style="width:8%"><col style="width:9%"><col style="width:8%"><col style="width:9%"><col></colgroup>
      <thead><tr><th>주</th><th>주일</th><th>헌금 (원)</th><th>남</th><th>여</th><th>합계</th><th>재적</th><th>새친구</th><th>특이사항</th></tr></thead><tbody>
      ${[0, 1, 2, 3, 4].map(i => `<tr><th>${i + 1}주</th><td class="c"><div class="bv">${s1[i] ? md(s1[i]) : '—'}</div></td>${s1[i] ? `<td>${W(`w|${i}|g`, `${i + 1}주 헌금`)}</td>${['m', 'f', 't', 'r', 'n'].map(k => `<td>${F(`w|${i}|${k}`, { num: 1, label: `${i + 1}주 ${{ m: '남', f: '여', t: '합계', r: '재적', n: '새친구' }[k]}` })}</td>`).join('')}<td>${F(`w|${i}|x`, { label: `${i + 1}주 특이사항` })}</td>` : '<td><div class="bv"></div></td>'.repeat(7)}</tr>`).join('')}
      <tr><th colspan="2">합계 (평균)</th>${ax('sg', ' b')}${ax('sm')}${ax('sf')}${ax('st', ' b')}${ax('sr')}${ax('sn')}<td>${F('sx', { label: '합계 특이사항' })}</td></tr></tbody></table><div class="chk" id="mon-chk">${monChk(r).map(esc).join('<br>')}</div>
    ${h2('4. 예산 집행 (원)', `<span id="mon-gap">${esc(C.gap)}</span>`)}<table class="bt"><thead><tr><th>부서 예산</th><th>전월 잔액</th><th>이달 지출</th><th>누계 지출</th><th>이달 잔액</th><th>집행률</th></tr></thead><tbody><tr><td>${W('bud', '부서 예산')}</td><td>${W('prev', '전월 잔액')}</td>${ax('spend')}${ax('cum')}${ax('brem', ' b')}${ax('rate')}</tr></tbody></table>
    ${h2('5. 찬조금 (원)')}<table class="bt"><colgroup><col><col><col><col><col style="width:30%"></colgroup><thead><tr><th>전월 이월</th><th>이달 수입</th><th>이달 지출</th><th>이달 잔액</th><th>비고</th></tr></thead><tbody><tr><td>${W('dprev', '찬조금 전월 이월')}</td>${ax('din')}${ax('dout')}${ax('drem', ' b')}<td>${F('dnote', { label: '비고' })}</td></tr></tbody></table>
    ${foot()}</section>`;
  const acc = Array.isArray(r.acc) ? r.acc : [];
  const p2 = `<section class="bsheet bmon" aria-label="월별 보고서 2쪽 — 회계 내역"><div class="bp2">${esc(DB.church)} ${esc(r.dept)} ${monText(r.ym)} 회계보고서</div>
    ${h2('회계 내역 (별첨)', '구분을 비우면 정규예산 · 환불은 금액 앞에 −')}<table class="bt"><colgroup><col style="width:10%"><col style="width:15%"><col style="width:15%"><col><col style="width:13%"><col style="width:14%"></colgroup><thead><tr><th>날짜</th><th>구분</th><th>항목</th><th>지출 세부 내역</th><th>금액 (원)</th><th>비고</th></tr></thead><tbody>
      ${acc.map((a, i) => `<tr><td class="c">${F(`acc|${i}|d`, { label: '날짜' })}</td><td class="c">${ed ? `<select data-bk="acc|${i}|k" aria-label="구분">${['', ...ACC_KINDS].map(o => `<option${((a && a.k) || '') === o ? ' selected' : ''}>${o}</option>`).join('')}</select>` : `<div class="bv">${esc((a && a.k) || '')}</div>`}</td><td>${F(`acc|${i}|item`, { label: '항목' })}</td><td>${F(`acc|${i}|memo`, { label: '지출 세부 내역' })}</td><td>${W(`acc|${i}|amt`, '금액')}</td><td>${F(`acc|${i}|note`, { label: '비고' })}</td></tr>`).join('')}</tbody></table>${bkAdd(ed, 'acc')}
    ${h2('항목별 소계', `<span id="mon-bad" class="bad" title="${esc(C.badT)}">${esc(C.badT)}</span>`)}<table class="bt"><colgroup><col style="width:18%"><col><col style="width:10%"><col style="width:18%"></colgroup><thead><tr><th>구분</th><th>항목</th><th>건수</th><th>소계 (원)</th></tr></thead><tbody id="mon-sub">${subHTML(C)}</tbody></table>
    <table class="bt" style="margin-top:10px"><thead><tr><th>정규예산 지출 합계</th><th>찬조금 수입 합계</th><th>찬조금 지출 합계</th></tr></thead><tbody><tr>${ax('reg', ' b')}${ax('din2', ' b', 'din')}${ax('dout2', ' b', 'dout')}</tr></tbody></table>
    ${foot()}</section>`;
  return p1 + p2;
}
/* 적는 동안: 합계 · 예산 · 찬조금 · 항목별 소계를 그 자리에서 다시 셈한다 */
function monLive(r) { const ck = $('#mon-chk'); if (ck) ck.innerHTML = monChk(r).map(esc).join('<br>'); const C = monCalc(r), set = (k, v) => { const el = $(`#bk-main [data-ax="m-${k}"]`); if (el) el.textContent = v; }; ['sg', 'sm', 'sf', 'st', 'sr', 'sn', 'spend', 'cum', 'brem', 'rate', 'din', 'dout', 'drem', 'reg'].forEach(k => set(k, C[k])); set('din2', C.din); set('dout2', C.dout); const sb = $('#mon-sub'); if (sb) { sb.innerHTML = subHTML(C); bkLabel(); } const gp = $('#mon-gap'); if (gp) gp.textContent = C.gap; const bd = $('#mon-bad'); if (bd) { bd.textContent = C.badT; bd.title = C.badT; } }
function monYear() { const b = bk(), c = b.mon, ty = +today().slice(0, 4), ys = monOf(b.dept).map(r => +r.ym.slice(0, 4)), Y = { min: Math.min(ty - 1, ...ys), max: ty }; if (c.year && c.yearOn !== today()) c.year = 0; return { Y, y: Math.min(Y.max, Math.max(Y.min, c.year || +monDefault().slice(0, 4))) }; }
function monList() {
  const b = bk(), c = b.mon, { Y, y } = monYear(), tm = today().slice(0, 7), all = monOf(b.dept).map(r => r.ym), has = new Set(all), first = all[all.length - 1] || '', n = { ok: 0, miss: 0, fut: 0, pre: 0, now: 0 };
  const cur = c.ed && c.d ? c.d.ym : c.id ? (repOf(c.id) || {}).ym : '';
  const cells = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(m => { const ym = `${y}-${pad(m)}`, st = has.has(ym) ? 'ok' : ym > tm ? 'fut' : ym === tm ? 'now' : first && ym > first ? 'miss' : 'pre'; n[st]++;
    const tip = `${monText(ym)} · ${st === 'ok' ? '저장된 보고서 열기' : st === 'fut' ? '아직 오지 않은 달' : '보고서 없음 — 눌러서 쓰기'}`;
    return `<button type="button" class="wk mo ${st === 'now' ? 'pre' : st}${ym === cur ? ' on' : ''}" data-act="b-mrep-open" data-ym="${ym}" title="${tip}" aria-label="${tip}"${st === 'fut' ? ' disabled' : ''}>${m}월</button>`; }).join('');
  return `${repHead()}
    <div class="bk-yr"><button type="button" class="btn sm" data-act="b-mrep-yr" data-y="${y - 1}" aria-label="${y - 1}년 보기"${y <= Y.min ? ' disabled' : ''}>◀</button><b id="bk-year">${esc(b.dept)} · ${y}년</b><button type="button" class="btn sm" data-act="b-mrep-yr" data-y="${y + 1}" aria-label="${y + 1}년 보기"${y >= Y.max ? ' disabled' : ''}>▶</button></div>
    ${bkStat(n, '달')}<div class="bk-mgrid" id="bk-grid">${cells}</div>${BK_LEG}`;
}
function renderMon() {
  const b = bk(), c = b.mon, { y } = monYear();
  if (!c.ed) { const r0 = repOf(c.id); if (!r0 || r0.kind !== 'mon' || r0.dept !== b.dept || +r0.ym.slice(0, 4) !== y) { const l = monOf(b.dept).find(x => +x.ym.slice(0, 4) === y); c.id = l ? l.id : null; } }   // 고른 것이 없으면 그해의 가장 최근 월별 보고서
  const r = c.ed ? c.d : repOf(c.id), isNew = c.ed && !repOf(c.d.id), dm = monDefault();
  const ttl = r ? `<h1>${esc(r.dept)} 월별 보고서</h1><span class="note">${monText(r.ym)}${r.upBy ? ` · 마지막 저장 ${esc(r.upBy)}` : ''}</span>` : `<h1>${esc(b.dept)} 월별 보고서</h1>`;
  const btns = !r ? '' : c.ed ? `<button class="btn x" data-act="b-mrep-pull" title="그 달 주일 보고서의 헌금 · 출석 · 새친구를 다시 넣습니다(적어 둔 숫자는 바뀝니다). 비어 있는 '이달 보고' 칸에는 그 주의 활동을 넣습니다">주일 보고서에서 다시 가져오기</button><button class="btn" data-act="b-rep-print" title="지금 적은 대로 인쇄합니다">인쇄</button>${isNew ? '' : '<button class="btn danger x" data-act="b-rep-del">지우기</button>'}<button class="btn x" data-act="b-rep-cancel">취소</button><button class="btn primary" data-act="b-rep-save">저장</button>` : '<button class="btn" data-act="b-rep-print">인쇄</button><button class="btn primary" data-act="b-rep-edit">수정</button>';
  let hint = '왼쪽에서 달을 고르면 그 달의 보고서가 열립니다.';
  if (r) { const ss = monSuns(r.ym), miss = ss.filter(s => !sunFind(r.dept, s)); hint = `${+r.ym.slice(5, 7)}월 <b>주일 보고서</b> ${ss.length - miss.length}/${ss.length}주 있음${miss.length ? ` · 없는 주: ${miss.map(md).join(', ')}(출석부의 숫자만 넣거나 직접 적습니다)` : ''}`; const st = monStale(r); if (st.length) hint = `<b>${st.map(md).join(', ')}</b> 숫자가 가져온 뒤에 바뀌었습니다. ${c.ed ? '"다시 가져오기"를 누르면 새로 넣습니다.' : '수정 → "다시 가져오기"를 누르면 새로 넣습니다.'}`; const df = ss.map(s => ({ s, x: sunFind(r.dept, s) })).filter(o => o.x && o.x.auto && o.x.auto.rec).map(o => ({ ...o, y: sunNow(o.x) })).filter(o => !o.y.rec || String(o.x.auto.a) !== String(o.y.a)); if (df.length) hint = df.slice(0, 2).map(o => `<b>${md(o.s)}</b> 주일 보고서 ${o.y.rec && o.x.auto.a[2] === o.y.a[2] ? `남 ${o.x.auto.a[0]} · 여 ${o.x.auto.a[1]}, 출석부 남 ${o.y.a[0]} · 여 ${o.y.a[1]}` : `${o.x.auto.a[2]}명 · 출석부 ${o.y.rec ? o.y.a[2] + '명' : '없음'}`} <button type="button" class="lk2" data-act="b-sun-open" data-date="${o.s}">그 보고서 열기</button>`).join(' · ') + (df.length > 2 ? ` 외 ${df.length - 2}주` : ''); }   // 월별은 주일 보고서를 따르므로, 출석부와 다른 주를 먼저 알린다(27차 발견 802)
  repFrame(monList(), ttl, btns, hint, r ? monSheetHTML(r, c.ed) : bkEmpty(`${esc(b.dept)} · ${y}년 월별 보고서가 아직 없습니다. 왼쪽에서 달을 고르면 쓸 수 있습니다.`, `<button class="btn primary" data-act="b-mrep-open" data-ym="${dm}">${+dm.slice(5, 7)}월 보고서 ${monFind(b.dept, dm) ? '열기' : '쓰기'}</button>`));
}
async function monSave() {
  const c = bk().mon, r = c.d; if (!r) return true;
  if (attBusy(r.dept)) { toast('출석을 저장하는 중입니다. 끝나는 대로 보고서를 저장합니다.', '', 9000); if (!(await attCalm(r.dept))) { toast('출석이 아직 저장되지 않아 보고서를 저장하지 못했습니다. 적으신 것은 그대로 있습니다. 잠시 뒤 다시 저장해 주세요.', 'bad', 8000); return false; } if (c.d !== r) return false; if (monStale(r).length) ACT['b-mrep-pull'](); }
  if (c.pull) { c.pull = false; if (monStale(r).length) ACT['b-mrep-pull'](); }
  r.acc = (r.acc || []).filter(rowHas); while (r.acc.length < 3) r.acc.push({});
  r.made = r.made || today();
  return repPut(c, { year: +r.ym.slice(0, 4), yearOn: today() }, `${r.dept} ${+r.ym.slice(5, 7)}월 월별 보고서`);
}
Object.assign(ACT, {
  'b-kind': async el => { if (!(await bookGuard())) return; bk().kind = el.dataset.k === 'mon' ? 'mon' : 'sun'; renderRep(); const t = $(`#bk-list [data-act="b-kind"][data-k="${bk().kind}"]`); if (t) t.focus({ preventScroll: true }); },
  'b-mrep-yr': el => { const dir = el.textContent; Object.assign(bk().mon, { year: +el.dataset.y, yearOn: today() }); repKeep(renderMon); const bs = $$('#bk-list [data-act="b-mrep-yr"]'), t = bs.find(x => x.textContent === dir && !x.disabled) || bs.find(x => !x.disabled); if (t) t.focus({ preventScroll: true }); },
  'b-mrep-open': async el => { if (!(await bookGuard())) return; const b = bk(), ym = el.dataset.ym, r = monFind(b.dept, ym); b.listOn = false; Object.assign(b.mon, { year: +ym.slice(0, 4), yearOn: today() });
    if (lostOpen(b.mon, monId(b.dept, ym))) { renderMon(); return toast('저장하지 못했던 글을 다시 열었습니다. 저장을 눌러 주세요.', '', 6000); }
    if (r) Object.assign(b.mon, { id: r.id, ed: false, d: null, dirty: false }); else Object.assign(b.mon, { id: null, ed: true, dirty: false, d: monNew(b.dept, ym) });
    renderMon(); if (!r) { const m = $('#bk-main'); if (m) m.scrollTop = 0; } },
  'b-mrep-pull': () => { const c = bk().mon, r = c.d; if (!c.ed || !r) return; const ss = monSuns(r.ym), kept = [], LB = { g: ' 헌금', m: ' 남', f: ' 여', t: ' 합계', r: ' 재적', n: ' 새친구' }; r.w = monPull(r.dept, r.ym).map((w, i) => { const o = r.w[i] || {}, sr0 = ss[i] && sunFind(r.dept, ss[i]);
      /* 주일 보고서가 없는 주: 손으로 적어 둔 헌금 · 새친구 · 출석을 지우지 않는다. 보고서가 있어도 그 칸이 비었으면 손으로 적은 값은 남긴다(19차 발견 623) */
      /* 프로그램이 넣은 값(au와 같은 값)은 원본이 없어졌으면 비운다. 주일 보고서 없이 출석부만 있는 주는 손으로 고쳐 적은 남 · 여 · 합계 · 재적을 그대로 둔다(26차 발견 772) */
      const tv = k => String(o[k] == null ? '' : o[k]).trim(), hand = k => !!tv(k) && !!o.au && o.au[k] !== o[k];
      ['g', 'm', 'f', 't', 'r', 'n'].forEach(k => { if (!tv(k)) return; if (!sr0 && hand(k)) { if (w[k] !== o[k] && w[k] !== '' && ss[i] && kept[kept.length - 1] !== md(ss[i]) + LB[k]) kept.push(md(ss[i]) + LB[k]); w[k] = o[k]; return; } if (w[k] === '' && (!o.au || hand(k))) w[k] = o[k]; });   // 직접 고친 그 칸만 남기고 나머지는 원본을 따른다(27차 발견 794)
      const oa = o.xa != null ? String(o.xa) : null, tidy = s => s.replace(/^[\s·]+|[\s·]+$/g, '');
      /* 손으로 쓴 특이사항은 남기고, 주일 보고서에서 온 새친구 이름만 새로 쓴다(없어졌으면 그 부분만 지운다).
         · 프로그램이 넣은 글을 사람이 고쳐 적었으면(이름 정정) 그 글을 그대로 둔다 — 원래 이름을 덧붙이지 않는다(18차 발견 559)
         · 자동 원문 기록(xa)이 없는 옛 보고서의 글은 모두 손으로 쓴 것으로 본다 — "새친구 심방 예정"이 지워지지 않게(560) */
      /* 앞글자만 같은 이름(가나 · 가나다)을 같은 글로 보지 않는다 — 뒤가 끝나거나 띄어져 있을 때만. 사람이 이름을 고친 뒤에 주일 보고서에 새 이름이 더해졌으면 그 이름만 덧붙인다(19차 발견 622) */
      const at = (s, t) => { let j = s.indexOf(t); while (j >= 0) { const c = s[j + t.length]; if (c == null || /[\s·(]/.test(c)) return j; j = s.indexOf(t, j + 1); } return -1; }, nms = s => String(s || '').replace(/^새친구\s*/, '').split(/\s*,\s*/).filter(Boolean), ox0 = String(o.x || '').trim(), was = (o.xp || []).filter(n => !nms(w.xa).includes(n)), ox = !was.length ? ox0 : ox0.split(' · ').map(t => (/^새친구 /.test(t) ? (L => (L.length ? '새친구 ' + L.join(', ') : ''))(nms(t).filter(n => !was.includes(n))) : t)).filter(Boolean).join(' · '), tok = new Set(ox.split(/[\s,·/()]+/).filter(Boolean));
      const add = nms(w.xa).filter(n => !nms(oa).includes(n) && !tok.has(n) && !n.split(/\s+/).every(t => tok.has(t))), j0 = oa ? at(ox, oa) : -1;
      const x = j0 >= 0 ? [tidy(ox.slice(0, j0) + ox.slice(j0 + oa.length)), w.xa].filter(Boolean).join(' · ') : oa ? [ox, add.length ? `새친구 ${add.join(', ')}` : ''].filter(Boolean).join(' · ') : !ox || !w.xa || at(ox, w.xa) >= 0 ? ox || w.xa : `${ox} · ${w.xa}`;
      w.xp = j0 >= 0 || !oa ? [] : [...new Set([...(o.xp || []).filter(n => nms(w.xa).includes(n)), ...add])]; if (!w.xp.length) delete w.xp;   // 사람이 고친 글 뒤에 프로그램이 덧붙인 이름 — 주일 보고서에서 지우면 이것만 뺀다(20차 발견 683)
      return Object.assign(w, { x }); });
    /* 빠졌던 지난달을 뒤늦게 적었으면 그 잔액을 이어받는다 — 사람이 이미 적은 금액은 그대로(562) */
    { const pv = r.gap ? monFind(r.dept, ymAdd(r.ym, -1)) : null; if (pv) { const C = monCalc(pv), t = v => String(v == null ? '' : v).trim(); if (C.brem !== '' && !t(r.prev) && r.ym.slice(5) !== '01') r.prev = C.brem; if (C.drem !== '' && !t(r.dprev)) r.dprev = C.drem;
        if ((C.brem !== '' || !t(pv.bud) || r.ym.slice(5) === '01') && C.drem !== '') { delete r.gap; delete r.gapk; } else { r.gap = pv.ym; r.gapk = 'blank'; } } }
    r.rp = r.rp.map((v, i) => { const sr = ss[i] && sunFind(r.dept, ss[i]); return String(v || '').trim() || !sr ? v : actOf(sr); });
    c.dirty = true; repKeep(renderMon); { const nr = ss.filter(s => sunFind(r.dept, s)).length, na = ss.filter(s => !sunFind(r.dept, s) && attDoc(r.dept, s)).length; toast(`${+r.ym.slice(5, 7)}월 주일 보고서 ${nr}주${na ? ` · 출석부 ${na}주` : ''}의 숫자를 다시 넣었습니다.${kept.length ? ` 직접 적으신 수를 그대로 둔 칸: ${kept.join(', ')}(출석부 숫자를 쓰려면 그 칸을 비우고 다시 누르세요).` : ''} 저장을 눌러야 남습니다.`, '', kept.length ? 9000 : 0); } },
});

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
  const btns = !r ? '' : c.ed ? `${isNew ? '' : '<button class="btn danger x" data-act="b-rep-del">지우기</button>'}<button class="btn x" data-act="b-rep-cancel">취소</button><button class="btn primary" data-act="b-rep-save">저장</button>` : '<button class="btn" data-act="b-rep-print">인쇄</button><button class="btn primary" data-act="b-rep-edit">수정</button>';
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
function bkPrint(html, land, title) { const t0 = document.title; document.title = title; window.addEventListener('afterprint', () => { document.title = t0; }, { once: true }); printDoc(html, land, bkFoot(), bkHead()); }
const bkHead = () => { if (S.view === 'att') return attModeOf() === 'cls' ? '' : (M => `${M.dept} ${attScope(M)}출석부 · ${M.y}년 ${M.m}월`)(attModel()); if (S.side !== 'e') return ''; const c = repCur(), r = c.ed ? c.d : repOf(c.id); return !r ? '' : r.kind === 'mon' ? `${r.dept} ${monText(r.ym)} 월별 보고서` : `${r.dept} 주일 보고서 · ${r.date}`; };
const bkFoot = () => (S.view === 'rep' && S.side === 'e' ? '교육위원회' : '');   // 주일 보고서는 종이 아래쪽에 "교회 이름 교육위원회 · 쪽" 한 줄만(교회 이름이 두 줄로 겹치지 않게 — 16차)
function repPrintHTML() { const c = repCur(), r = c.ed ? c.d : repOf(c.id); return r ? `<div class="bprint${S.side === 'e' ? ' pedu' : ''}">${r.kind === 'mon' ? monSheetHTML(r, false) : r.kind === 'sun' ? sunSheetHTML(r, false) : mokSheetHTML(r, false)}</div>` : ''; }

Object.assign(ACT, {
  'b-sun-dept': async el => { if (!(await bookGuard())) return; const b = bk(); b.dept = el.dataset.dept; Object.assign(b.mon, { id: null, year: 0, ed: false, d: null, dirty: false }); const r = sunFind(b.dept, lastSunday()); Object.assign(b.sun, { id: r ? r.id : null, date: '', year: 0, ed: false, d: null, dirty: false }); renderSun(); },
  'b-sun-yr': el => { const dir = el.textContent; Object.assign(bk().sun, { year: +el.dataset.y, yearOn: today() }); repKeep(renderSun); const bs = $$('#bk-list [data-act="b-sun-yr"]'), t = bs.find(x => x.textContent === dir && !x.disabled) || bs.find(x => !x.disabled); if (t) t.focus({ preventScroll: true }); },   // 해를 넘겨 보기(지난해 보고서)
  'b-sun-regrp': async (el = 'grp') => { if (el !== 'num') el = 'grp'; const c = bk().sun, r = repOf(c.id); if (!c.ed) { if (!r) return; Object.assign(c, { ed: true, dirty: true, d: clone(r) }); sunRetake(c.d, el === 'grp'); await sunSave(); } else ACT['b-sun-redo'](el); },
  'b-sun-redo': el => { const c = bk().sun; if (!c.ed) return ACT['b-sun-regrp']('num'); if (!c.d) return; const n = sunRetake(c.d, el === 'grp'); sunWhyPull(c.d); c.dirty = true; repKeep(renderSun); sunLater(); toast(`출석 숫자를 지금 출석부로 다시 셌습니다.${n ? ` 장기결석자에서 빠진 ${n}명에게 적어 두신 내용은 "심방 · 연락 필요"로 옮겼습니다.` : ''}${sunDraft(c) ? '' : ' 저장을 눌러야 남습니다.'}`, '', n ? 7000 : 0); },   // 보는 중에는 바로 저장까지
  'b-sun-open': async el => { if (!(await bookGuard())) return; const b = bk(); b.kind = 'sun'; b.listOn = false; const date = el.dataset.date, r = sunFind(b.dept, date);
    Object.assign(b.sun, { year: +date.slice(0, 4), yearOn: today() });   // 연 보고서의 해를 왼쪽 목록에
    if (lostOpen(b.sun, sunId(b.dept, date))) { b.sun.date = date; renderSun(); return toast('저장하지 못했던 글을 다시 열었습니다. 저장을 눌러 주세요.', '', 6000); }
    if (r) { Object.assign(b.sun, { id: r.id, date, ed: false, d: null, dirty: false }); if (r.draft && !repPaper()) Object.assign(b.sun, sunOpenEd(r)); }
    else { const last = DB.reports.filter(x => x.kind === 'sun' && x.dept === b.dept && x.date < date).sort(byNew)[0]; Object.assign(b.sun, { id: null, date, ed: true, dirty: false, d: Object.assign(SUN0(), { id: sunId(b.dept, date), dept: b.dept, date, made: today(), writer: last ? last.writer : bkMe(), tch: Object.assign({}, last ? tchKeep(b.dept, last.tch || {}, last.auto) : {}, clsTch(b.dept, {})), auto: sunTake(b.dept, date) }), wy: null }); b.sun.pre = sunFill(b.sun.d, last); }   // 담임은 지금 편성의 것이 먼저, 편성에 없으면 지난 보고서의 것(26차 발견 775)
    renderSun(); if (!r) { const m = $('#bk-main'); if (m) m.scrollTop = 0; } },
  'b-sun-copy': () => { const c = bk().sun, r = c.d, p = DB.reports.filter(x => x.kind === 'sun' && x.dept === r.dept && x.date < r.date).sort(byNew)[0]; if (!p) return toast('가져올 지난 보고서가 없습니다.', 'bad');
    /* 지난 보고서의 "10. 다음 주 준비"(설교자 · 사회자 · 기도자)가 먼저 — 그것이 이번 주 계획이다. 그래도 빈 칸만 지난주 것으로(16차 발견 427) */
    const nx = p.nx || []; [['preacher', 0], ['mc', 1], ['pray', 2]].forEach(([k, i]) => { if (!r[k] && nx[i]) r[k] = nx[i]; });
    ['writer', 'mc', 'preacher', 'pray', 'notice', 'tr'].forEach(k => { if (!r[k]) r[k] = p[k]; });
    if (!r.tin) r.tin = [p.tin, String(p.tout || '').replace(/\s*\([^)]*\)/g, '')].map(s => String(s || '').trim()).filter(Boolean).join(', ');   // 지난주에 빠진 교사도 이번 주 명단에(괄호 속 사유는 빼고) — 빠진 분만 아래 칸으로 옮기면 된다(16차)
    { const pt = tchKeep(r.dept, p.tch || {}, p.auto); Object.keys(pt).forEach(k => { if (!r.tch[k]) r.tch[k] = pt[k]; }); }
    if (p.date.slice(0, 7) === r.date.slice(0, 7)) r.sch = r.sch.map((x, i) => (x.some(Boolean) ? x : (p.sch[i] || x).slice()));
    c.dirty = true; repKeep(renderSun); sunLater(); toast(`${md(p.date)} 보고서에서 빈 칸을 채웠습니다.`); },
  'b-mok-pick': async el => { if (!(await bookGuard())) return; const c = bk().mok, ws = lastSunday(); c.mok = el.dataset.mok; const r = mokReps(c.mok).find(x => x.date >= ws) || mokReps(c.mok)[0]; Object.assign(c, { id: r ? r.id : null, ed: false, d: null, dirty: false }); renderMok(); },
  'b-mok-open': async el => { if (!(await bookGuard())) return; Object.assign(bk().mok, { id: el.dataset.id, ed: false, d: null, dirty: false }); renderMok(); },
  'b-mok-new': async () => { if (!(await bookGuard())) return; const c = bk().mok; if (!c.mok || !moksNow().includes(c.mok)) return; Object.assign(c, { ed: true, dirty: false, d: mokNew(c.mok) }); renderMok(); const m = $('#bk-main'); if (m) m.scrollTop = 0; const f = $('#bk-main [data-bk="time"]'); if (f) f.focus(); },
  'b-mok-att': el => { const c = bk().mok, x = c.d.rows[+el.dataset.i]; x.a = x.a === 0 ? 1 : 0; c.dirty = true; repKeep(renderMok); const t = $(`#bk-main [data-act="b-mok-att"][data-i="${el.dataset.i}"]`); if (t) t.focus({ preventScroll: true }); },
  'b-row': el => { const c = repCur(), r = c.d, k = el.dataset.k, add = +el.dataset.d > 0, blank = k === 'rows' ? { pid: '', n: '', a: '', note: '', pray: '' } : {};
    const min = k === 'rows' ? 10 : k === 'acc' ? 3 : k === 'lngx' ? ((r.auto || sunAuto(r.dept, r.date)).lng.length ? 0 : 1) : 1, has = x => (k === 'rows' ? !!x.pid || [x.n, x.note, x.pray].some(v => String(v || '').trim()) : rowHas(x));   // 목장 보고서의 빈 줄: 출석 표시만 남은 줄은 빈 줄이다(16차 발견 433)
    if (!Array.isArray(r[k])) r[k] = [];
    if (add) r[k].push(blank); else { const last = r[k][r[k].length - 1]; if (r[k].length <= min) return; if (last && has(last)) return toast('마지막 줄에 적힌 것이 있습니다. 지우고 나서 줄을 빼 주세요.', 'bad'); r[k].pop(); }
    if (k === 'newc') delete r.nn; c.dirty = true; repKeep(renderRep); sunLater(); if (add) { const f = $(`#bk-main [data-bk^="${k}|${r[k].length - 1}|"]`); if (f) { f.focus({ preventScroll: true }); f.scrollIntoView({ block: 'nearest' }); } } },
  'b-rep-edit': () => { const c = repCur(), r = repOf(c.id); if (!r) return; if (r.kind === 'sun') Object.assign(c, sunOpenEd(r)); else Object.assign(c, { ed: true, dirty: false, d: clone(r) });   // 출석을 적기 전에 저장해 둔 보고서: 지금 출석부의 숫자로 이어 적는다(26차 발견 771)
    repKeep(renderRep); },
  'b-rep-cancel': async () => { const c = repCur(); if (c.dirty && !(await confirmBox('적던 것을 버릴까요?', '<p>저장하지 않은 내용이 사라집니다.</p>', '버리기', true))) return; Object.assign(c, { ed: false, d: null, dirty: false }); repKeep(renderRep); },
  'b-rep-save': () => { repSave(); },
  'b-more': el => popMenu(el, $$('#bk-main .bk-btns .btn.x').map(t => ({ label: t.textContent, danger: t.classList.contains('danger'), run: () => t.click() }))),   // 휴대폰의 더보기(26차 발견 787)
  'b-list': () => { const b = bk(); b.listOn = !b.listOn; if (S.side === 'e' && b.kind === 'sun' && sunForm(b.sun)) { b.navOff = b.listOn; $('#bk-list').innerHTML = sunSideHTML(); } $('.bk-wrap').classList.toggle('shut', !b.listOn); $('.bk-open').textContent = b.listOn ? '목록 접기' : '다른 주 · 부서 보기'; },
  'b-care': el => { const c = bk().sun, r = c.d, id = el.dataset.pid; if (!c.ed || !r) return; const i = r.care.findIndex(x => x && x.pid === id), K = (r.auto || sunAuto(r.dept, r.date)).cls.find(k => k.gone.some(g => g.pid === id)), g = K && K.gone.find(x => x.pid === id);
    if (i >= 0) { const x = r.care[i]; if (String(x.act || '').trim() || String(x.who || '').trim()) return toast(sunForm(c) ? '조치 · 담당에 적은 것을 먼저 지워 주세요.' : '조치 · 담당을 적은 줄입니다. "5. 심방 · 연락 필요"에서 지워 주세요.', 'bad'); r.care.splice(i, 1); if (!r.care.length) r.care.push({}); }
    else if (g && careOf(r, id, g.n, K.g)) { const x = careOf(r, id, g.n, K.g); x.pid = id; if (!x.c) x.c = K.g; if (!x.why) x.why = r.why[id] || ''; }
    else if (g) { r.care = r.care.filter(rowHas); r.care.push({ pid: id, n: g.n, c: K.g, why: r.why[id] || '' }); }
    c.dirty = true; repKeep(renderSun); sunLater(); const t = $(`#bk-main [data-act="b-care"][data-pid="${id}"]`); if (t) t.focus({ preventScroll: true }); },   // 결석한 분 → 심방 · 연락 필요(이름 · 반 · 이번 주 사유만)
  'b-rep-del': async () => { { const f = repCur(); clearTimeout(sunT); if (f.flush) await f.flush; } const c = repCur(), seen = c.d ? c.d.upAt || '' : null, r = repOf(c.id); if (!r) { Object.assign(c, { id: null, ed: false, d: null, dirty: false }); renderRep(); return toast('다른 분이 이미 지운 보고서입니다.'); }
    const newer = seen != null && (r.upAt || '') !== seen;
    if (!(await confirmBox('이 보고서를 지울까요?', `${newer ? `<p class="bad">적으시는 사이에 <b>${esc(r.upBy || '다른 분')}</b>님이 고쳐 저장했습니다(${esc(atText(r.upAt))}). 그 내용까지 지워집니다.</p>` : ''}<p><b>${esc(repName(r))}</b>를 지웁니다. 되돌릴 수 없습니다.</p>`, '지우기', true))) return;
    { const r2 = repOf(r.id); if (!r2 || (r2.upAt || '') !== (r.upAt || '')) return toast(r2 ? '방금 다른 분이 이 보고서를 또 고쳤습니다. 지우지 않았습니다. 다시 확인해 주세요.' : '다른 분이 이미 지운 보고서입니다.', 'bad', 8000); }
    const keep = Object.assign({}, c); DB.reports = DB.reports.filter(x => x.id !== r.id); if (r.kind === 'mok') syncPray(r.rows.map(x => x.pid)); Object.assign(c, { id: null, ed: false, d: null, dirty: false }); const done = commit(); renderRep(); if (await done) return toast('보고서를 지웠습니다.');
    if (!repOf(r.id)) DB.reports = [...DB.reports, r]; if (!c.ed && c.id == null) Object.assign(c, keep); else if (keep.dirty && keep.d) bkLost.set(r.id, keep.d); if (r.kind === 'mok') syncPray(r.rows.map(x => x.pid)); reindex(); if (S.view === 'rep' && (!repCur().ed || repCur().d === keep.d)) renderRep(); toast('지우지 못했습니다. 보고서는 그대로 있습니다.', 'bad', 7000); },   // 799
  'b-rep-print': async () => { const id0 = (repCur().d || repCur()).id; { const d = (repCur().d || repOf(repCur().id) || {}).dept; if (d && (attBusy(d) || REPQ.size)) { toast('저장이 끝나는 대로 인쇄합니다.', '', 9000); const calm = await attCalm(d); for (let i = 0; REPQ.size && i < 90; i++) await new Promise(ok => setTimeout(ok, 100));
      if (calm === false || REPQ.size) return toast('아직 저장되지 않아 인쇄하지 않았습니다. 인터넷을 확인하고 잠시 뒤 다시 눌러 주세요.', 'bad', 8000);   // 저장되지 않은 숫자를 종이에 남기지 않는다(882)
      if (S.view !== 'rep' || (repCur().d || repCur()).id !== id0) return toast('다른 보고서를 여셔서 인쇄를 그만두었습니다.'); { const c = repCur(); if (c.ed && c.d && c.d.kind === 'mon' && monStale(c.d).length) ACT['b-mrep-pull'](); } } } const h = repPrintHTML(), c = repCur(), r = c.ed ? c.d : repOf(c.id); if (h) bkPrint(h, false, r.kind === 'mon' ? `${r.ym.slice(0, 4)} ${r.dept} 월별보고서(${+r.ym.slice(5, 7)}월)` : `${r.date.slice(0, 4)} ${r.kind === 'sun' ? `${r.dept} 주일보고서` : `${r.mok} 모임보고서`}(${r.date.slice(5, 7)}.${r.date.slice(8, 10)})`); },
  'b-go-att': async el => { if (!(await guard())) return; const b = bk(); b.ym = el.dataset.date.slice(0, 7); b.wk = el.dataset.date; if (b.mode === 'cls') b.mode = 'week'; b.grp = ''; S.view = 'att'; render(); },
});
/* 보고서의 적는 칸 · 출석부의 부서 고르기 */
document.addEventListener('input', e => {
  const t = e.target; if (!t.dataset || !t.dataset.bk || S.view !== 'rep') return; const c = repCur(); if (!c.ed || !c.d) return;
  const was0 = String(bkGet(c.d, t.dataset.bk) || ''); bkSet(c.d, t.dataset.bk, t.value); c.dirty = true; if (t.matches('textarea.bf')) bkGrow([t]); if (S.side === 'e' && bk().kind === 'sun') { if (/^t(r|a|b|in|out)$/.test(t.dataset.bk) && c.d.ts) { delete c.d.ts; delete c.d.tx; } const w = /^why\|(.+)$/.exec(t.dataset.bk); if (w) (c.wy = c.wy || new Set()).add(w[1]); if (w && sunForm(c)) { const L = c.d.auto && c.d.auto.lng.some(x => x.pid === w[1]), o = (c.d.lng || {})[w[1]] || {}; if (L && String(o.why || '') === was0) { c.d.lng = c.d.lng || {}; c.d.lng[w[1]] = Object.assign({}, o, { why: t.value }); } } if (sunForm(c)) { sunLive(c.d); sunLater(); } }
  const nm = /^rows\|(\d+)\|n$/.exec(t.dataset.bk); if (nm) { const bt = $(`#bk-main [data-act="b-mok-att"][data-i="${nm[1]}"]`); if (bt) bt.hidden = !t.value.trim(); }   // 손님 이름을 적으면 곧바로 출석 · 불참 단추(16차 발견 433)
  if (S.side === 'e' && bk().kind === 'mon') monLive(c.d);
  if (S.side === 'e' && bk().kind === 'sun' && /^(newc\||t[rab]$)/.test(t.dataset.bk)) { const k = sunChk(c.d); const a = $('#sun-nc'), b = $('#sun-tc'); if (a) a.textContent = k.nc; if (b) b.textContent = k.tc; }
  const cn = /^care\|(\d+)\|n$/.exec(t.dataset.bk); if (cn && c.d.care[+cn[1]] && c.d.care[+cn[1]].pid) { const x = c.d.care[+cn[1]], b = $(`#bk-main [data-act="b-care"][data-pid="${x.pid}"]`); delete x.pid; if (b) { b.classList.remove('on'); b.setAttribute('aria-pressed', 'false'); } }   // 이름을 직접 고치면 앞 학생과의 이음을 푼다(27차 발견 793)
  const wy = /^why\|(.+)$/.exec(t.dataset.bk); if (wy) { const i = (c.d.care || []).findIndex(x => x && x.pid === wy[1]); if (i >= 0 && String(c.d.care[i].why || '') === was0) { c.d.care[i].why = t.value; const f = $(`#bk-main [data-bk="care|${i}|why"]`); if (f) { f.value = t.value; bkGrow([f]); } } }   // 담아 둔 분의 사유를 고치면 연락 표도 함께
  if (S.side === 'e' && bk().kind === 'sun' && /^(g|newc)\|/.test(t.dataset.bk)) { const r = c.d, f = newCnt(r, '새친구'), v = newCnt(r, '방문'), set = (k, x) => { const el = $(`#bk-main [data-ax="${k}"]`); if (el) el.textContent = x; }; set('gsum', gsum(r)); [0, 1, 2].forEach(i => { set('f' + i, f[i]); set('v' + i, v[i]); }); }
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
      act: '성탄 발표회 찬양 연습', meet: '성탄 발표회 순서 확정', note: '발표회 준비가 은혜롭게', nx: ['가상 교육전도사', '가상 학생', '가상 학생', '발표회 의상, 간식'], made: date, upBy: '가상 교육전도사', upAt: new Date(`${date}T14:20:00`).toISOString() }); r.auto = sunTake(d, date); db.reports.push(r); }); });
    [1, 3].forEach(di => { const d = edu[di]; if (!d || !of(d).length) return; const ym = ymAdd(ls.slice(0, 7), -1), mm = +ym.slice(5, 7), r = monNew(d, ym);
      Object.assign(r, { made: `${ls.slice(0, 7)}-0${di + 2}`, writer: '가상 교육전도사', rp: r.rp.map((v, i) => v || ['주일 예배 · 반별 공과', '주일 예배 · 생일 축하', '주일 예배 · 교사 기도회', '주일 예배 · 암송 대회', ''][i]), rpx: '교사 월례회', pl: ['성탄 발표회 연습', '성탄 발표회 연습', '성탄 축하 예배', '송구영신 준비', ''], plx: '겨울 수련회 답사',
        bud: '1200000', prev: '430000', dprev: '50000', dnote: '가상 권사 찬조', acc: [{ d: `${mm}/8`, k: '정규예산', item: '간식비', memo: '주일 간식', amt: '45000' }, { d: `${mm}/15`, k: '정규예산', item: '교재비', memo: '공과 교재 12권', amt: '96000' }, { d: `${mm}/22`, k: '찬조금 수입', item: '찬조', memo: '가상 권사', amt: '100000' }, { d: `${mm}/29`, k: '찬조금 지출', item: '행사비', memo: '추수감사 발표회 선물', amt: '60000' }],
        upBy: '가상 교육전도사', upAt: new Date(`${ls.slice(0, 7)}-0${di + 2}T15:10:00`).toISOString() }); db.reports.push(r); });
    const moks = [...new Set(of(ADULT).map(mokOf))].filter(Boolean).sort(ko), PR = ['자녀의 진학과 믿음', '가족 구원', '건강 회복', '직장과 사업', '새 집에서의 신앙생활', '부모님의 건강'], NT = ['', '이사 준비 중', '새 직장에 출근', '', '자녀가 입시를 마침', ''];
    (BOOKS_ADULT ? moks.slice(0, 3) : []).forEach((mk, mi) => [0, 1].forEach(k => { const date = addDays(ls, -7 * k + 2 + mi); if (date > today()) return; const ps = of(ADULT).filter(p => p.parish === mk);
      const rows = ps.map((p, i) => { const a = (i + k * 2 + mi) % 5 === 4 ? 0 : 1; return { pid: p.id, n: p.name, a, note: a ? NT[(i + mi) % NT.length] : '', pray: a ? PR[(i + k + mi) % PR.length] : ['야근', '가족 모임', '병원 진료'][i % 3] }; }); while (rows.length < 10) rows.push({ pid: '', n: '', a: '', note: '', pray: '' });
      db.reports.push({ id: uid(), kind: 'mok', mok: mk, date, time: '19:30', place: `${ps[0] ? ps[0].name : '가상'} 댁`, leader: ps[0] ? ps[0].name : '', rows, op: '한 해 동안 감사했던 일을 한 가지씩 나누었습니다.', upBy: '가상 부목사', upAt: new Date(`${date}T21:00:00`).toISOString() }); }));
    syncPray(db.reports.filter(r => r.kind === 'mok').flatMap(r => r.rows.map(x => x.pid)));
    { const y = YEAR() - 1, ps = db.people.filter(p => p.status === '재적' && !(p.made && +p.made.slice(0, 4) > y)), mk = [...new Set(ps.filter(p => !isSchool(p)).map(p => p.parish))].filter(Boolean).sort(ko);   // 지난해 말의 모습 견본: 몇 가정은 다른 목장에 있었다
      const L = ps.map(p => { const i = db.houses.findIndex(h => h.id === p.hid); return !isSchool(p) && p.parish && i % 4 === 1 ? Object.assign({}, p, { parish: mk[(mk.indexOf(p.parish) + 1) % mk.length], group: '1셀' }) : p; }); db.lists.depts.forEach(d => { const r = snapRows(L, d, y); if (r.length) db.reports.push(snapRec(d, y, r, `${y}-12-31`)); }); }
  } finally { DB = DB0; IDX = IDX0; }
  try { localStorage.setItem(BOOKS_KEY, '1'); } catch (e) { /* 기억하지 못해도 쓰는 데는 지장 없다 */ }
  return db;
}
/* 출석부: 방향키로 칸 사이를 옮긴다(한 주를 따라 아래로 적어 내려가기 쉽게 — 16차 발견 435) · Ctrl+Z = 방금 날짜 단추로 채운 것 되돌리기 */
document.addEventListener('keydown', e => {
  const t = e.target; if (!/^Arrow(Up|Down|Left|Right)$/.test(e.key) || e.altKey || e.ctrlKey || e.metaKey || !t.matches || !t.matches('#att-table .att-c')) return;
  const td = t.closest('td'), tr = td.parentElement, i = [...tr.children].indexOf(td), side = e.key === 'ArrowLeft' || e.key === 'ArrowRight', back = e.key === 'ArrowLeft' || e.key === 'ArrowUp', step = x => (back ? x.previousElementSibling : x.nextElementSibling), has = x => !!x && !!x.querySelector('.att-c'); let n = null;
  if (side) { let x = td; do { x = step(x); } while (x && !has(x)); n = x; }
  else { let x = tr; do { x = step(x); } while (x && !has(x.children[i])); n = x ? x.children[i] : null;
    if (!n) { let c = t.closest('.att-card'); do { c = step(c); } while (c && !c.querySelector('tbody .att-c')); const rs = c ? [...c.querySelectorAll('tbody tr')].filter(r => has(r.children[i])) : []; n = rs.length ? (back ? rs[rs.length - 1] : rs[0]).children[i] : null; } }   // 묶음의 끝에서는 옆 묶음으로
  if (n) { e.preventDefault(); n.querySelector('.att-c').focus(); }
});
document.addEventListener('keydown', e => { if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.key.toLowerCase() !== 'z' || !bkUndo || S.view !== 'att' || !$('#modal').hidden || (e.target.matches && e.target.matches('input,textarea,select'))) return; e.preventDefault(); attUndo(); });
const bookDirty = () => BOOKS && !!S.bk && S.view === 'rep' && repCur().ed && repCur().dirty;   // 적던 보고서가 있다 — 창을 닫거나 새로 고칠 때 묻는다(16차 발견 430)
document.addEventListener('keydown', e => { const t = e.target; if (e.key !== 'Enter' || e.isComposing || !t.matches || !t.matches('textarea.bf:not(.tall):not(.tall2):not(.ml)')) return; e.preventDefault(); const all = $$('#bk-main [data-bk]'), i = all.indexOf(t); if (all[i + 1]) all[i + 1].focus(); });   // 한 줄 칸: Enter = 다음 칸
document.addEventListener('keydown', e => { if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 's' || !BOOKS || S.view !== 'rep' || !$('#modal').hidden) return; const c = repCur(); if (!c.ed) return; e.preventDefault(); if (c === bk().sun && sunDraft(c)) { c.dirty = true; sunFlush(c).then(ok => { if (ok) toast('저장했습니다. 이어서 적으셔도 됩니다.'); }); return; } repSave(); });   // 적는 중에 Ctrl+S = 저장(교적 카드와 같게)
/* 서버에서 다른 분이 고친 출석 · 보고서가 들어왔을 때: 누르던 칸과 보던 자리를 지키며 다시 그린다. 보고서를 적는 중이면 그대로 둔다(저장할 때 묻는다) */
function bookRefresh() {
  if (CLS_DRAG.on) { CLS_DRAG.late = true; return; }
  if (EGG.on) eggSync();
  if (S.view === 'att' && $('#att-table')) { const a = document.activeElement; if (a && a.matches && a.matches('.cl-card input')) return; if (a && a.matches && a.matches('[data-attw]')) { a.addEventListener('blur', () => setTimeout(() => { if (S.view === 'att' && !(document.activeElement && document.activeElement.matches('[data-attw]'))) drawAtt(); }, 300), { once: true }); return; }   /* 사유를 적는 중: 다 적은 뒤에 다시 그린다 */ const d = a && a.closest && a.closest('#att-table') ? a.dataset : null; drawAtt(d && d.act ? { act: d.act, date: d.date, pid: d.pid, g: d.g, v: d.act === 'b-wk' ? d.v : null } : null); }
  else if (S.view === 'rep' && !repCur().ed) repKeep(renderRep);
  else if (S.view === 'rep' && S.side === 'e' && bk().kind === 'sun') { const h = $('#bk-main .bk-hint'); if (h) h.innerHTML = sunHint(); }   // 적는 중: 글과 커서는 그대로 두고 알리기만 한다(숫자는 '새 숫자로 바꾸기'를 눌러야 — 778)
}
