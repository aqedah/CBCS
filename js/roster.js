'use strict';
/* ---------- 명단: 조건으로 추려 보고, 인쇄하고, 엑셀로 받고, 한꺼번에 바꾸기 · 현황 ---------- */
const hOf = p => IDX.house.get(p.hid) || {};
const COLS = {
  no: ['번호'], made: ['작성일'], name: ['이름'], hanja: ['한문'], sex: ['성별'], birth: ['생년월일', p => p.birth + (p.lunar ? ' (음)' : '')], age: ['만 나이', p => (isRip(p) ? ageAtText(p.birth, p.statusDate) : ageOf(p.birth))],
  bday: ['생일', p => (p.birth.length >= 10 ? p.birth.slice(5) : '') + (p.lunar ? ' (음)' : '')], phone: ['휴대폰'], dept: ['소속'], mok: ['목장', p => mokOf(p)], cell: ['셀', p => cellOf(p)], faith: ['신급'], office: ['직분'], society: ['전도회'],
  training: ['교육내용'], job: ['직장'], school: ['학교'], hobby: ['취미'], guide: ['인도자'], head: ['세대주', p => houseName(p.hid)], rel: ['관계'], address: ['주소', p => hOf(p).address || ''], tel: ['전화(집)', p => hOf(p).tel || ''],
  famn: ['가족 수', p => famOf(p.hid).length], fam: ['가족', p => { const tm = ME.all ? null : ownTerms(p); return famOf(p.hid).filter(q => q !== p).map(q => { const r = tm ? (tm.has(q.id) ? tm.get(q.id) : '') : q.rel; return q.name + (r ? `(${r})` : ''); }).join(' · '); }],
  religion: ['종교'], prayY: ['새해 기도제목', p => (String(p.prayY || '').trim() ? `${p.prayYr ? `(${p.prayYr}) ` : ''}${p.prayY}` : '')], prayH: ['지난 새해 기도제목', p => Object.keys(p.prayH || {}).sort().reverse().map(y => `(${y}) ${p.prayH[y]}`).join(' / ')], pray: ['상시 기도제목'], prayT: ['때마다 기도제목'], sick: ['환우 내용'], sickAt: ['장소'], status: ['상태'], statusDate: ['변동일'], statusNote: ['사유'], note: ['기타'],
  /* 같은 이름 가운데 같은 사람으로 보이는 카드: 휴대폰이 같거나 같은 가정에 있다(한 집에 같은 이름이 둘일 수 없다) — 생년월일이 다르게 적혀 두 장이 된 것을 찾기 쉽게 */
  kin: ['다른 가정의 친척', p => kinOf(p.id).filter(x => x.far && x.p.status === '재적').map(x => `${x.term.replace(/\(.*\)/, '')} ${x.p.name}`).join(' · ')], gens: ['함께하는 세대', p => (n => (n >= 2 ? n + '대' : ''))(kinGens(p.id))],
  twin: ['같은 사람?', p => { const k = nameKey(p), o = k && DB.people.find(q => q !== p && nameKey(q) === k && ((p.phone && q.phone === p.phone) || q.hid === p.hid)); return o ? (p.phone && o.phone === p.phone ? '휴대폰이 같음' : '같은 가정') : ''; }],
};
/* 칸의 너비(px 기준값): 표는 내용과 상관없이 이 비율로 나눈다 — 사람이 있든 없든, 누구의 이름이 길든 칸 제목과 세로줄의 자리가 같다
   (2026-12-18 교역자: "명단이 있을 때랑 없을 때랑 레이아웃이 다르네요" — 전에는 내용에 맞춰 칸이 넓어지고 좁아졌다). 넘치는 글은 끝을 줄이고 마우스를 올리면 다 보인다 */
const COLW = { no: 60, made: 106, name: 92, hanja: 72, sex: 50, birth: 128, age: 84, bday: 90, phone: 128, dept: 76, mok: 90, cell: 62, faith: 116, office: 96, society: 86, training: 170, job: 100, school: 104, hobby: 70, guide: 88, head: 78, rel: 64,
  address: 280, tel: 114, famn: 68, fam: 320, religion: 60, prayY: 250, prayH: 250, pray: 250, prayT: 250, sick: 200, sickAt: 140, status: 62, statusDate: 104, statusNote: 180, note: 220, kin: 320, gens: 104, twin: 104 }, CKW = 36;
const colVal = (p, k) => { const c = COLS[k]; const v = c[1] ? c[1](p) : p[k]; return v == null ? '' : v; };
const F0 = () => ({ status: '재적', dept: '', mok: '', office: '', faith: '', sex: '', bmonth: '', madeYear: '', noNo: '', dup: '', kin: '', pray: '', sick: '', up: '', upto: '', house: '', age1: '', age2: '', q: '', ids: null, idsT: '' });   // ids: 현황에서 고른 분들만(js/stats.js)
const nameKey = p => { const n = String(p.name || '').replace(/\s/g, ''), t = titleSplit(n); return t ? t[0] : n; };   // "홍길동자매"도 "홍길동"과 같은 이름으로 모아 보인다(같은 이름 · 한 장으로 합치기)
/* 정렬 고르기(교적 정리): 고른 차례대로 화면 · 인쇄 · 엑셀 · 교적 카드 인쇄가 나온다. 직분순(남) · (여)는 그 성별만 추려서 세운다.
   칸 제목을 눌러 정한 차례는 여기에 없는 것이면 "칸 제목으로 정함"으로 보인다 */
const ORDERS = [
  ['name', '가나다순', ['name', 1]], ['old', '나이순(연장자부터)', ['birth', 1]], ['young', '나이순(어린 분부터)', ['birth', -1]],
  ['rankM', '직분순(남)', ['office', 1], '남'], ['rankF', '직분순(여)', ['office', 1], '여'], ['rank', '직분순(남녀 함께)', ['office', 1], ''],
  ['made', '등록순(작성일)', ['made', 1]], ['mok', '목장 · 셀순', ['mok', 1]], ['house', '가정별(세대주 · 가족)', ['house', 1]],
];
const orderNow = () => { const [k, d] = S.r.sort, sex = S.r.f.sex, o = ORDERS.find(x => x[2][0] === k && x[2][1] === d && (x[3] === undefined || x[3] === sex)); return o ? o[0] : ''; };
const orderOpts = () => { const cur = orderNow(); return `${cur ? '' : '<option value="" selected>정렬: 칸 제목으로 정함</option>'}${ORDERS.map(o => `<option value="${o[0]}"${cur === o[0] ? ' selected' : ''}>정렬: ${o[1]}</option>`).join('')}`; };
function setOrder(v) {
  const o = ORDERS.find(x => x[0] === v); if (!o) return; S.r.sort = [...o[2]];   // 차례만 바꾸면 고른 사람은 그대로(15차 발견 403 — 풀면 인쇄 · 엑셀이 명단 전체로 나간다)
  if (o[3] !== undefined) { S.r.f.sex = o[3]; S.r.sexBy = !!o[3]; } else if (S.r.sexBy) { S.r.f.sex = ''; S.r.sexBy = false; }   // 직분순(남 · 여)이 걸어 둔 성별 추리기는 다른 차례를 고르면 푼다
  if (o[2][0] === 'office' && !S.r.cols.includes('office')) { const i = S.r.cols.indexOf('name'); S.r.cols.splice(i < 0 ? 0 : i + 1, 0, 'office'); }   // 직분순이면 직분 칸이 보이게
}
const PRESETS = {
  all: { label: '전체 명단', cols: ['no', 'name', 'sex', 'birth', 'age', 'phone', 'dept', 'mok', 'cell', 'office', 'faith'], f: {}, sort: ['name', 1] },
  addr: { label: '주소록', cols: ['name', 'phone', 'head', 'address', 'tel', 'mok'], f: {}, sort: ['name', 1] },
  mok: { label: '목장별', cols: ['dept', 'mok', 'cell', 'name', 'sex', 'age', 'phone', 'office'], f: {}, sort: ['mok', 1] },
  sick: { label: '환우', cols: ['mok', 'cell', 'name', 'sex', 'age', 'sick', 'sickAt', 'phone', 'address'], f: { sick: '1' }, sort: ['mok', 1] },   // js/sick.js
  bap: { label: '세례교인', cols: ['name', 'sex', 'birth', 'faith', 'office', 'note'], f: { faith: '@bap' }, sort: ['name', 1] },
  office: { label: '직분자', cols: ['office', 'name', 'sex', 'age', 'phone', 'mok', 'society'], f: { office: '@any' }, sort: ['office', 1] },
  newc: { label: '올해 등록 · 재적', cols: ['made', 'no', 'name', 'sex', 'age', 'phone', 'guide', 'dept', 'note'], f: () => ({ madeYear: String(YEAR()) }), sort: ['made', -1] },
  bday: { label: '이달 생일', cols: ['bday', 'name', 'age', 'dept', 'mok', 'phone'], f: () => ({ bmonth: String(new Date().getMonth() + 1) }), sort: ['bday', 1] },
  gone: { label: '이명·전출·소천', cols: ['status', 'statusDate', 'name', 'sex', 'age', 'statusNote', 'dept'], f: { status: '@away' }, sort: ['statusDate', -1] },
  left: { label: '제적', cols: ['statusDate', 'name', 'sex', 'birth', 'age', 'dept', 'mok', 'statusNote', 'phone'], f: { status: '제적' }, sort: ['statusDate', -1] },   // 제적한 분: 고르면 복적 · 보관으로
  kept: { label: '보관', cols: ['statusDate', 'name', 'sex', 'birth', 'age', 'dept', 'mok', 'statusNote', 'phone'], f: { status: '보관' }, sort: ['name', 1] },   // 제적한 지 오래되어 치워 둔 분: 고르면 복적 · 제적 명단으로
  todo: { label: '번호 없는 카드', cols: ['name', 'sex', 'birth', 'age', 'phone', 'dept', 'mok', 'office', 'head'], f: { noNo: '1' }, sort: ['name', 1] },
  soc: { label: '전도회별', cols: ['society', 'name', 'sex', 'birth', 'age', 'phone', 'mok', 'office'], f: {}, sort: ['society', 1] },
  pray: { label: '기도제목', cols: ['name', 'dept', 'mok', 'prayY', 'pray', 'prayT', 'phone'], f: { pray: '1' }, sort: ['name', 1] },   // 기도제목이 적힌 분(2026-12-18 교역자: 기도제목 리스트)
  kin: { label: '친척이 함께', cols: ['name', 'age', 'dept', 'head', 'gens', 'kin'], f: { status: '재적', kin: '1', dept: '' }, sort: ['name', 1] },   // 다른 가정에 재적 친척이 있는 분(부모 카드 잇기 · 분가로 이어진 선)
  same: { label: '같은 이름', cols: ['name', 'birth', 'age', 'sex', 'dept', 'mok', 'status', 'statusDate', 'phone', 'twin', 'head', 'note'], f: { status: '', dup: '1', dept: '' }, sort: ['name', 1] },   // 이름이 같은 카드(모든 상태): 같은 사람이면 골라서 한 장으로 합친다
  house: { label: '가정별', cols: ['head', 'birth', 'famn', 'fam', 'address', 'tel'], f: { status: '', dept: '', house: '1' }, sort: ['head', 1] },   // 한 줄이 한 가정(세대주 기준): 골라서 한 가정으로 합치거나 지운다(전체 계정 — 2026-12-18 교역자)
  out: { label: '비교인 · 타교인', cols: ['status', 'name', 'head', 'rel', 'sex', 'age', 'religion', 'phone', 'statusNote', 'note'], f: { status: '@non', dept: '' }, sort: ['name', 1] },
};
/* 전체 계정의 명단은 지금 보는 쪽(장년부 / 교육부 전체)에서 시작한다. 두 쪽을 함께 봐야 하는 명단(같은 이름 · 비교인 가족)은 "교회 전체"로. 소속 칸에서 "교회 전체"를 고르면 언제든 함께 볼 수 있다 */
const deptSide = d => (d === ADULT ? 'a' : d && d !== '@none' ? 'e' : '');   // 소속 추리기가 어느 쪽 것인지('' = 어느 쪽도 아님: 교회 전체 · 빈 칸)
function setPreset(k) { const ed = !!(S.r && S.r.edit) && k !== 'house', p = PRESETS[k], f = typeof p.f === 'function' ? p.f() : p.f; S.r = { preset: k, f: Object.assign(F0(), f), cols: k === 'all' && S.side === 'e' ? p.cols.flatMap(c => (c === 'age' ? ['age', 'grade'] : c === 'cell' ? [] : [c])) : k === 'mok' && S.side === 'a' ? [...p.cols, 'society'] /* 장년부 목장별에는 전도회도(2026-12-29 교역자) */ : k === 'up' && upYear() <= YEAR() ? p.cols.filter(c => c !== 'mok') : [...p.cols], sort: [...p.sort], picked: new Set(), colsOpen: false, edit: ed, hold: null }; if (ME.all && !('dept' in f)) S.r.f.dept = S.side === 'e' ? EDU : ADULT; }

function rosterRows() {
  if (S.r.edit && S.r.hold) return S.r.hold.map(id => IDX.person.get(id)).filter(p => p && !p.shadow);   // 고치는 동안에는 이름 · 소속을 바꿔도 줄이 움직이거나 사라지지 않는다
  const f = S.r.f, mt = matcher(f.q), [sk, dir] = S.r.sort, cnt = new Map();
  if (f.dup) DB.people.forEach(p => { const k = nameKey(p); if (k) cnt.set(k, (cnt.get(k) || 0) + 1); });
  const ok = p => {
    if (f.ids && !f.ids.has(p.id)) return false;
    if (f.dup && !(cnt.get(nameKey(p)) > 1)) return false;   // 같은 이름이 둘 이상인 사람만
    if (f.kin && !kinOf(p.id).some(x => x.far && x.p.status === '재적')) return false;
    if (f.sick && !String(p.sick || '').trim()) return false;
    if (f.pray && !hasPray(p)) return false;   // 기도제목이 적힌 분만   // 다른 가정에 친척이 있는 분만
    if (f.status === '@gone') { if (!GONE.includes(p.status)) return false; } else if (f.status === '@away') { if (!['이명', '전출', '소천'].includes(p.status)) return false; } else if (f.status === '@non') { if (!isNon(p)) return false; } else if (f.status && p.status !== f.status) return false;
    if (f.up) { const u = upOf(p); if (!u || (f.upto && u.to !== f.upto) || (f.dept && f.dept !== EDU && f.dept !== u.from)) return false; } else if (f.dept && (f.dept === '@none' ? !!p.dept : !inDept(p, f.dept === ADULT ? ADU : f.dept))) return false;   // "장년부" = 장년부 쪽 모두(소속이 빈 사람 포함 — 위쪽 숫자 · 카드 · 현황과 같은 기준)
    if (f.mok && mokOf(p) !== f.mok) return false;
    if (f.office === '@any') { if (!p.office || officeKind(p.office) === '성도') return false; } else if (f.office && officeKind(p.office) !== f.office) return false;   // 직분 칸의 "(받은 해)"는 떼고 견준다
    if (f.faith === '@bap') { if (!isBap(p)) return false; } else if (f.faith === '@none') { if (p.faith) return false; } else if (f.faith && faithKind(p.faith) !== f.faith) return false;   // 신급 칸에는 "세례(2019)"처럼 연도가 붙어 있다 — 추릴 때는 신급만 본다
    if (f.sex && p.sex !== f.sex) return false;
    if (f.bmonth && +p.birth.slice(5, 7) !== +f.bmonth) return false;
    if (f.madeYear && regYear(p) !== f.madeYear) return false;   // 작성일이 비었으면 번호의 연도(26-1 → 2026)
    if (f.noNo && p.no) return false;   // 번호가 빈 사람(종이 카드에도 빠진 것이 많다)
    if (f.age1 !== '' || f.age2 !== '') { const a = ageOf(p.birth); if (a === '' || (f.age1 !== '' && a < +f.age1) || (f.age2 !== '' && a > +f.age2)) return false; }
    if (mt && !(mt.p(p) || mt.h(hOf(p)) || famHit(p, f.q))) return false;
    return true;
  };
  const rows = f.house ? DB.houses.map(h => (famOf(h.id).some(ok) ? ownerOf(h.id) : null)).filter(Boolean) : DB.people.filter(ok);   // 가정별: 조건에 맞는 사람이 한 명이라도 있는 가정 — 줄은 그 가정의 세대주
  const rank = (list, v) => { const i = list.indexOf(v); return i < 0 ? 999 : i; };
  const key = p => {
    if (sk === 'age') { const a = ageOf(p.birth); return a === '' ? null : a; }
    if (sk === 'upTo') return upKey(p); if (sk === 'grade' || sk === 'upGr') { const b = bornY(p), g = gradeOf(p, sk === 'grade' ? YEAR() : upYear()); return g ? '초중고'.indexOf(g[0]) * 10 + +g[1] : b ? (YEAR() - b < 10 ? -1 : 99) : null; }
    if (sk === 'no') { if (!p.no) return null; const a = noParts(p.no); return a ? a.y * 1e6 + a.n : /^\d+$/.test(p.no) ? +p.no : p.no; }   // 등록연도 → 등록번호 순
    if (sk === 'office') return officeOrder(p);   // 직분의 차례 → 받은 해 → 연장자(core.js)
    if (sk === 'house') return houseName(p.hid) + '|' + p.hid + '|' + pad(p.ord || 0, 3);   // 가정별: 세대주 이름 순, 한 가정 안에서는 카드에 적힌 순서
    if (sk === 'dept') return p.dept ? rank(DB.lists.depts, p.dept) : null;
    if (sk === 'mok') { const m = mokOf(p); return m ? pad(rank(DB.lists.depts, p.dept), 3) + m + ' ' + cellOf(p) : null; }
    const v = colVal(p, sk); return v === '' ? null : v;
  };
  rows.sort((a, b) => { const x = key(a), y = key(b); if (x == null || y == null) return x == null && y == null ? ko(a.name, b.name) : x == null ? 1 : -1; const c = typeof x === 'number' && typeof y === 'number' ? x - y : ko(x, y); return c ? c * dir : ko(a.name, b.name); });
  return rows;
}
/* 휴대폰: 이름 찾기 · 소속만 늘 보이고 나머지 조건은 "거르기 · 정렬"을 눌러 편다. 걸어 둔 조건의 수를 단추에 적는다(2026-12-25 교역자: "모바일로 보니까 되게 난잡하네요") */
const fxText = () => { const f = S.r.f, n = ['mok', 'office', 'faith', 'sex', 'bmonth'].filter(k => f[k]).length + (f.age1 || f.age2 ? 1 : 0) + (f.status === '재적' ? 0 : 1); return `거르기 · 정렬${n ? ` (${n})` : ''} ${S.r.fx ? '▴' : '▾'}`; };
function renderRoster() {
  if (!S.r) setPreset('all');
  if (ME.all) { const ds = deptSide(S.r.f.dept); if (ds && ds !== S.side) { S.r.f.dept = S.side === 'e' ? EDU : ADULT; S.r.f.mok = ''; S.r.hold = null; } }   // 쪽이 바뀌었으면 소속 추리기도 그쪽으로
  const f = S.r.f, opt = (arr, cur, first, extra = []) => `<option value="">${first}</option>${extra.map(([v, l]) => `<option value="${v}"${cur === v ? ' selected' : ''}>${l}</option>`).join('')}${arr.map(v => `<option${cur === v ? ' selected' : ''}>${esc(v)}</option>`).join('')}`;
  $('#main').innerHTML = `<div class="page fixed">
    <header class="page-head"><h1>명단</h1>${f.ids ? `<span class="r-ids">현황에서 고른 분: <b>${esc(f.idsT)}</b><button type="button" data-act="r-ids-x" aria-label="전체 명단으로">✕</button></span>` : ''}<span class="sp"></span><button class="btn r-undo" data-act="r-undo" id="r-undo">되돌리기</button><button class="btn r-edit${S.r.edit ? ' primary' : ''}" data-act="r-edit" aria-pressed="${!!S.r.edit}"${S.r.f.house ? ' disabled title="가정별에서는 고칠 수 없습니다"' : ''}>${S.r.edit ? '수정 끝' : '수정'}</button>${S.r.preset === 'pray' ? '<button class="btn" data-act="r-pray-in">새해 기도제목 넣기 (엑셀)</button>' : ''}${S.r.preset === 'sick' ? '<button class="btn" data-act="sk-in" title="엑셀 · 한글 · 워드의 표">환우 명단 불러오기</button><button class="btn" data-act="sk-add">환우 더하기</button>' : ''}<button class="btn x" data-act="r-cards">교적 카드로 인쇄</button><button class="btn x" data-act="r-print">명단 인쇄</button><button type="button" class="btn r-more" data-act="r-more">더 보기</button><span class="bt2 x"><button class="btn primary" data-act="r-xlsx" title="전체 명단 · 목장별은 출석부 틀로, 다른 명단은 보이는 칸 그대로">엑셀로 받기</button><button class="btn primary" data-act="r-xlsx-m" aria-label="엑셀로 받는 꼴 고르기" aria-haspopup="true">▾</button></span></header>
    <div class="chips-row">${PRESET_ORD[S.side === 'e' ? 'e' : 'a'].filter(k => (k !== 'same' && k !== 'house') || ME.all).map(k => [k, PRESETS[k]]).map(([k, p]) => `<button class="chip ${S.r.preset === k ? 'on' : ''}" data-act="r-preset" data-k="${k}">${p.label}</button>`).join('')}</div>
    <div class="filters${S.r.fx ? ' fopen' : ''}" id="r-filters">
      <input type="search" class="r-find" data-f="q" placeholder="이름(번호, 전화, 주소)" value="${esc(f.q)}" aria-label="이름 찾기">
      ${f.up ? `<select data-f="upto" class="r-upto" aria-label="올라갈 부서">${`<option value="">${upYear()}년 진급자 모두</option>` + upTos().map(d => `<option value="${d}"${f.upto === d ? ' selected' : ''}>${d === HIGH ? '고등부로(중3 → 고1)' : d + '로'}</option>`).join('')}</select><button type="button" class="btn sm primary" data-act="r-up-cls">${f.upto === ADULT ? '지금 장년부 목장별 명단' : `${upYear()}년 반 · 목장 편성하기`}</button>${ME.all || upYear() > YEAR() ? '<button type="button" class="btn sm" data-act="r-up-add" title="조기졸업 · 검정고시처럼 태어난 해로는 알 수 없는 진급">+ 진급자 더하기</button>' : ''}` : ''}
      <select data-f="status" aria-label="상태">${opt(STATUSES, f.status, '상태 전체', [['@away', '이명·전출·소천'], ['@non', '비교인·타교인'], ['@gone', '떠난 분 모두(보관 포함)']])}</select>
      <select data-f="dept" aria-label="소속">${ME.all ? opt(DB.lists.depts, f.dept, '교회 전체', [[EDU, '교육부 전체'], ['@none', '소속 빈 칸']]) : opt(ME.depts.length > 1 ? ME.depts : [], f.dept, ME.depts.length > 1 ? '소속 전체' : esc(ME.depts[0]))}</select>
      <button type="button" class="btn sm r-fx" data-act="r-fx" aria-expanded="${!!S.r.fx}">${fxText()}</button>
      <select data-f="mok" aria-label="목장">${opt(moksIn(f.dept), f.mok, '목장 전체')}</select>
      <select data-f="office" aria-label="직분">${opt(DB.lists.offices, f.office, '직분 전체', [['@any', '직분 있는 분']])}</select>
      <select data-f="faith" aria-label="신급">${opt(DB.lists.faiths, f.faith, '신급 전체', [['@bap', '세례·입교'], ['@none', '신급 빈 칸']])}</select>
      <select data-f="sex" aria-label="성별">${opt(['남', '여'], f.sex, '남녀')}</select>
      <select data-f="bmonth" aria-label="생일 달">${opt([], f.bmonth, '생일 달', Array.from({ length: 12 }, (_, i) => [String(i + 1), `${i + 1}월 생일`]))}</select>
      <label>만 나이 <input class="num" data-f="age1" inputmode="numeric" value="${esc(f.age1)}" aria-label="나이부터">~<input class="num" data-f="age2" inputmode="numeric" value="${esc(f.age2)}" aria-label="나이까지"></label>
      <select id="r-order" aria-label="정렬" title="명단의 차례. 인쇄 · 엑셀 · 교적 카드 인쇄도 이 차례로 나옵니다">${orderOpts()}</select>
      <button class="btn sm" data-act="r-cols">보일 칸 ▾</button>
    </div>
    <div class="cols" id="r-cols" ${S.r.colsOpen ? '' : 'hidden'}>${Object.keys(COLS).map(k => `<label><input type="checkbox" data-col="${k}" ${S.r.cols.includes(k) ? 'checked' : ''}> ${COLS[k][0]}</label>`).join('')}</div>
    <div class="sheet-wrap"><div class="sheet"><table class="roster" id="r-table"></table></div><div class="bulk pin" id="r-bulk" hidden></div></div>
    <div class="r-foot" id="r-foot"></div></div>`;
  $('#r-filters').addEventListener('input', e => {
    const k = e.target.dataset.f; if (!k) return; S.r.f[k] = e.target.value.trim(); { const x = $('#r-filters .r-fx'); if (x) x.textContent = fxText(); } S.r.picked.clear(); S.r.hold = null;
    if (k === 'dept' && ME.all) { const ds = deptSide(f.dept); if (ds && ds !== S.side) setSide(ds, true); }   // 반대쪽 소속을 골랐으면 단추와 색도 그쪽으로
    if (k === 'dept') { const list = moksIn(f.dept), m = $('#r-filters [data-f="mok"]'); if (!list.includes(f.mok)) f.mok = ''; m.innerHTML = opt(list, f.mok, '목장 전체'); }   // 목장 목록은 고른 소속의 것만
    drawRoster();
  });
  $('#r-order').addEventListener('change', e => { S.r.hold = null; setOrder(e.target.value); renderRoster(); });
  $('#r-cols').addEventListener('change', e => { const k = e.target.dataset.col; if (!k) return; S.r.cols = Object.keys(COLS).filter(c => (c === k ? e.target.checked : S.r.cols.includes(c))); drawRoster(); });
  bindCells($('#r-table'));
  $('#r-table').addEventListener('change', e => {
    const t = e.target; if (t.closest('td.on')) return; if (t.id === 'r-all') { const rows = rosterRows(); S.r.picked = new Set(t.checked ? rows.map(p => p.id) : []); drawRoster(); return; }
    if (t.dataset.pick) { if (t.checked) S.r.picked.add(t.dataset.pick); else S.r.picked.delete(t.dataset.pick); markAll(); drawBulk(); }
  });
  drawRoster();
}
/* 한 줄의 칸들(고르는 칸 빼고). 고치는 중에는 이름도 누르는 글이 아니라 고치는 칸이다 */
const rowCells = p => S.r.cols.map(k => { if (!S.r.edit && (k === 'name' || (S.r.f.house && k === 'head'))) return `<td><button class="lk" data-act="r-open" data-hid="${p.hid}" data-mid="${p.id}">${ripMark(p)}${esc(k === 'head' ? colVal(p, k) : p.name)}</button></td>`;
  const v = String(colVal(p, k)); return `<td${S.r.edit ? ` data-c="${k}"${cellOK(p, k) ? ' class="e"' : ''}` : ''}${v.length > 8 ? ` title="${esc(v)}"` : ''}>${k === 'name' ? ripMark(p) : ''}${esc(v)}</td>`; }).join('');
function drawRoster() {
  if (S.r.edit && !S.r.hold) S.r.hold = rosterRows().map(p => p.id);
  const rows = rosterRows(), cols = S.r.cols, [sk, dir] = S.r.sort, CAP = 1500;
  { const W = cols.map(k => COLW[k] || 90), sum = W.reduce((a, b) => a + b, CKW), t = $('#r-table'); t.style.minWidth = Math.round(sum * 0.9) + 'px'; S.r.colgroup = `<colgroup><col style="width:${(CKW / sum * 100).toFixed(3)}%">${W.map(w => `<col style="width:${(w / sum * 100).toFixed(3)}%">`).join('')}</colgroup>`; }
  $('#r-table').innerHTML = `${S.r.colgroup}<thead><tr><th class="ck"><input type="checkbox" id="r-all" aria-label="모두 고르기" ${rows.length && rows.every(p => S.r.picked.has(p.id)) ? 'checked' : ''}></th>${cols.map(k => `<th data-act="r-sort" data-k="${k}" class="${sk === k ? 's' + (dir < 0 ? ' d' : '') : ''}">${COLS[k][0]}</th>`).join('')}</tr></thead>
  <tbody>${rows.slice(0, CAP).map((p, i) => `<tr data-id="${p.id}"${(c => (c ? ` class="${c}"` : ''))([S.r.f.dup && i && nameKey(rows[i - 1]) !== nameKey(p) ? 'grp' : '', isRip(p) ? 'rip' : ''].filter(Boolean).join(' '))}><td class="ck"><input type="checkbox" data-pick="${p.id}" aria-label="${esc(pickLabel(p))}" ${S.r.picked.has(p.id) ? 'checked' : ''}></td>${rowCells(p)}</tr>`).join('')}</tbody>`;
  $('#r-table').classList.toggle('ed', !!S.r.edit); undoBtn();
  const m = rows.filter(p => p.sex === '남').length, w = rows.filter(p => p.sex === '여').length;
  markAll(rows);
  if (S.r.f.house) $('#r-foot').innerHTML = rows.length ? `<b>${rows.length}가정</b> · ${rows.reduce((n, p) => n + famOf(p.hid).length, 0)}명` : '조건에 맞는 가정이 없습니다.';
  else $('#r-foot').innerHTML = rows.length ? `<b>${rows.length}명</b> (남 ${m} · 여 ${w}${rows.length - m - w ? ` · 성별 빈 칸 ${rows.length - m - w}` : ''}) · ${new Set(rows.map(p => p.hid)).size}가정${rows.length > CAP ? ` · 화면에는 ${CAP}명까지만 보입니다(인쇄·엑셀에는 모두 들어갑니다)` : ''}` : '조건에 맞는 사람이 없습니다.';
  drawBulk();
}
const sortBy = k => { S.r.hold = null; S.r.sort = S.r.sort[0] === k ? [k, -S.r.sort[1]] : [k, 1]; drawRoster(); const o = $('#r-order'); if (o) o.innerHTML = orderOpts(); };
/* ---------- 명단에서 바로 고치기(2026-12-22 교역자: "교적카드 탭 말고 명단에서도 수정 가능하게 하세요") ----------
   "수정"을 누르면 칸을 눌러 그 자리에서 고친다. 칸을 벗어나면 바로 저장한다(Enter = 아래 줄, Tab = 옆 칸, Esc = 그만두기).
   칸 제목을 누르면 그 칸을 통째로 비우거나 한 값으로 바꾼다. 값을 다듬고 막는 규칙은 교적 카드와 같다 */
const CELLS = { no: 't', made: 't', name: 't', hanja: 't', sex: 's', birth: 't', phone: 't', dept: 's', mok: 'l', cell: 'l', faith: 'l', office: 'l', society: 'l', training: 't', job: 't', school: 't', hobby: 't', guide: 't', religion: 't', pray: 't', sick: 't', sickAt: 'l', note: 't', statusDate: 't', statusNote: 't' };
const CLEARS = ['office', 'faith', 'society', 'mok', 'cell', 'training', 'job', 'school', 'hobby', 'guide', 'sick', 'statusDate', 'statusNote'];
const cellRaw = (p, k) => String((k === 'mok' ? mokOf(p) : k === 'cell' ? cellOf(p) : p[k]) || '');
const cellOK = (p, k) => !!CELLS[k] && !(k === 'cell' && isSchool(p)) && !(k === 'statusDate' && !GONE.includes(p.status)) && !(k === 'statusNote' && !GONE.includes(p.status) && p.status !== '타교인') && !cellRaw(p, k).includes('\n');   // 여러 줄로 적은 글은 카드에서
const youthNo = p => p.dept !== '청년부' && (isDeacon(p.office) || seemsMarried(p, famOf(p.hid)));
/* 되돌리기: 바꾸기 전의 모습과 견주어 달라진 칸만 적어 둔다. 되돌릴 때 그 사이 다른 분이 또 고친 칸은 건드리지 않는다 */
const UNDO = [], same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function undoPush(label, befores, made) { const items = befores.map(b => { const p = IDX.person.get(b.id); if (!p) return null; const ks = [...new Set([...Object.keys(b), ...Object.keys(p)])].filter(k => !same(b[k], p[k]) && !/^(updated|upBy|upAt)$/.test(k)); return ks.length ? { id: p.id, ks, b, a: clone(p) } : null; }).filter(Boolean); if (!items.length && !(made && made.length)) return null; const u = { label, items, made: (made || []).map(id => clone(IDX.person.get(id))) };   // made: 이번에 새로 만든 카드 — 되돌리면 지운다(그 뒤에 고친 카드는 둔다)
  UNDO.push(u); if (UNDO.length > 30) UNDO.shift(); undoBtn(); return u; }
function undoBtn() { const b = $('#r-undo'); if (!b) return; b.classList.toggle('on', !!UNDO.length); b.disabled = !UNDO.length; b.title = UNDO.length ? `방금 바꾼 것: ${UNDO[UNDO.length - 1].label}` : ''; }
const touchH = p => { const h = IDX.house.get(p.hid); if (h) h.updated = nowISO(); };
/* 한 칸의 값을 바꾼다. 돌려주는 것: { bad: 막는 까닭 } 또는 { note: 함께 알릴 말 } */
function setCell(p, k, raw) {
  const t = String(raw || '').trim(), was = clone(p), bad = m => ({ bad: m }); let note = '';
  if (k === 'name') { const v = cleanName(t); if (!v) return bad('이름은 비울 수 없습니다.'); p.name = v; }
  else if (k === 'no') { const v = normNo(t), c = v && DB.people.find(x => x !== p && x.no && noKey(x.no) === noKey(v)); if (c) return bad(`번호 ${v}은(는) ${c.name}님의 카드가 쓰고 있습니다.`); p.no = v; }
  else if (k === 'made' || k === 'birth') {
    const lun = k === 'birth' && /음/.test(t) ? true : k === 'birth' && /양/.test(t) ? false : null, v = normDate(k === 'birth' ? t.replace(/[(（]?\s*(음력|양력|음|양)\s*[)）]?/g, '').replace(/생$/, '').trim() : t, k !== 'birth');
    if (v && (!/^(18|19|20)\d{2}(-\d{2}(-\d{2})?)?$/.test(v) || badDate(v) || dateOdd(v))) return bad(`"${t}"은(는) 날짜로 읽을 수 없습니다. 1965-03-12처럼 적어 주세요.`);
    if (k === 'made') p.made = v;
    else { if (v && v > today().slice(0, v.length)) return bad(`생년월일(${v})이 오늘보다 뒤입니다.`); const L = lun == null ? !!p.lunar : lun; if (L && /-31$/.test(v)) return bad('음력에는 31일이 없습니다.'); p.birth = v; p.lunar = v ? L : false; } }
  else if (k === 'statusDate') { const v = t ? normDate(t, true) : ''; if (v && !dateOK(v, true)) return bad(`"${t}"은(는) 날짜로 읽을 수 없습니다. 2019 또는 2019-03-12처럼 적어 주세요.`); const y = goneDateBad(v, p.birth); if (y) return bad(`변동일(${v})이 ${y}.`); p.statusDate = v; }
  else if (k === 'sex') { const v = normSex(t), rs = relSex(p.rel); if (v && rs && rs !== v) return bad(`가족사항의 관계가 "${p.rel}"이라 성별을 ${v}(으)로 바꿀 수 없습니다. 교적 카드에서 관계를 먼저 고쳐 주세요.`); p.sex = v;
    const m = v && famOf(p.hid).find(q => q !== p && q.sex === v && ((p.rel === '세대주' && REL_SPOUSE.includes(q.rel)) || (REL_SPOUSE.includes(p.rel) && q.rel === '세대주'))); if (m) note = `배우자 ${m.name}님의 성별(${m.sex})도 확인해 주세요.`; }
  else if (k === 'dept') { if (t === '청년부' && youthNo(p)) return bad(`${p.name}님은 혼인한(했던) 분이거나 집사 임명을 받은 분이라 청년부로 옮기지 않습니다(청년부는 미혼만).`); p.dept = t; fitUnits(p, was.dept); if (cellRaw(was, 'mok') && !cellRaw(p, 'mok')) note = `전에 있던 "${cellRaw(was, 'mok')}"은(는) 비웠습니다.`; }
  else if (k === 'mok') { if (isSchool(p)) { p.group = t; clsLeave([p.id]); } else { p.parish = t; if (!t) { p.group = ''; const m = mateOf(p); if (m && m.parish && !m.unitBy) note = `배우자 ${m.name}님의 목장(${unitText(m)})을 따라 다시 채워집니다. 따로 두려면 다른 목장을 적으세요.`; } } }
  else if (k === 'cell') p.group = t;
  else if (k === 'sick') { const q = p.sickAt ? { t, at: p.sickAt } : skPlace(t); p.sick = q.t || (q.at && t ? '환우' : ''); p.sickAt = t ? q.at : ''; if (!t && was.sick) note = '환우 명단에서 빠졌습니다.'; else if (!was.sickAt && q.at) note = `장소 칸에 "${q.at}"을(를) 옮겨 적었습니다.`; }
  else if (k === 'sickAt') { p.sickAt = t; if (t && !p.sick) p.sick = '환우'; }
  else if (k === 'office') { p.office = normOffice(t); if (isDeacon(p.office) && p.dept === '청년부' && ME.all) { p.dept = ADULT; fitUnits(p, '청년부'); note = '집사 임명을 받은 분이라 장년부로 옮겼습니다.'; } }
  else if (k === 'society') { if (t !== String(p.society || '').trim()) p.socBy = t && socByAge(p, socNow()).name === t ? '' : 'hand'; p.society = t; }
  else p[k] = k === 'phone' ? normPhone(t) : k === 'faith' ? normFaith(t) : k === 'training' ? normTrain(t) : t;
  if (k === 'note' && ME.all && p.rel !== '세대주' && famOf(p.hid).some(q => q !== p && !isOut(q)) && outMark(p, was) === 'out') note = '타교인이라 교적 카드에서 빼고 가족사항에만 둡니다.';
  if (k === 'birth' || k === 'sex') { const m = socMove(p, was, famOf(p.hid).map(q => (q === p ? was : q)), famOf(p.hid)); if (m) note = [note, `전도회(${socNow()}년 기준): ${m}.`].filter(Boolean).join(' '); }
  if (['birth', 'sex', 'dept', 'office'].includes(k) && socFill([p]).length) note = [note, `전도회(${socNow()}년 기준): ${p.name} ${p.society}.`].filter(Boolean).join(' ');
  return { note };
}
/* 고치는 중에 다른 분의 저장이 들어오면 달라진 줄만 새로 그린다(적고 있는 줄은 그대로) */
function patchRoster() { $$('#r-table tbody tr').forEach(tr => { if (tr.querySelector('td.on')) return; const p = IDX.person.get(tr.dataset.id); if (!p) return tr.remove(); const h = rowCells(p); if (tr._h === h) return; tr._h = h; morphRow(tr, h, 1); tr.classList.toggle('rip', isRip(p)); }); undoBtn(); }
function openCell(td) {
  const p = IDX.person.get(td.parentElement.dataset.id), k = td.dataset.c; if (!p || td.classList.contains('on')) return;
  if (!cellOK(p, k)) return toast(['statusDate', 'statusNote'].includes(k) ? '변동일 · 사유는 이명 · 전출 · 소천 · 제적 · 보관인 분에게 적습니다.' : CELLS[k] && k !== 'cell' ? '여러 줄로 적힌 글은 교적 카드에서 고칩니다.' : k === 'cell' ? '교회학교에는 셀 칸이 없습니다.' : k === 'status' ? '상태는 왼쪽 칸에서 고른 뒤 아래 줄에서 바꿉니다.' : `${COLS[k][0]} 칸은 교적 카드에서 고칩니다.`);
  const v0 = cellRaw(p, k), lists = { sex: ['남', '여'], dept: DB.lists.depts, faith: DB.lists.faiths, office: DB.lists.offices, society: socNames() }, L = lists[k] || [...new Set(DB.people.filter(q => isSchool(q) === isSchool(p) && (!isSchool(p) || q.dept === p.dept)).map(q => cellRaw(q, k)))].filter(Boolean).sort(ko);
  td.classList.add('on'); td._busy = false; td.removeAttribute('title');
  td.innerHTML = CELLS[k] === 's' ? `<select class="ce" aria-label="${esc(p.name)} ${COLS[k][0]}">${k === 'dept' && !ME.all && v0 ? '' : '<option value=""></option>'}${[...new Set([...L, v0].filter(Boolean))].map(v => `<option${v === v0 ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select>`
    : `<input class="ce" value="${esc(v0 + (k === 'birth' && p.lunar && v0 ? ' (음)' : ''))}" aria-label="${esc(p.name)} ${COLS[k][0]}" autocomplete="off"${CELLS[k] === 'l' ? ' list="ce-dl"' : ''}>${CELLS[k] === 'l' ? `<datalist id="ce-dl">${L.map(v => `<option value="${esc(v)}">`).join('')}</datalist>` : ''}`;
  const el = td.querySelector('.ce'); td._v0 = v0; td._t0 = el.value; el.focus(); if (el.select) el.select(); td.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
/* 칸을 닫는다. save = 적은 것을 저장 · stay = 막히면 칸을 닫지 않고 다시 적게 한다. 돌려주는 것: 닫았는가 */
function closeCell(td, save, stay) {
  const el = td.querySelector('.ce'), tr = td.parentElement, k = td.dataset.c, p = IDX.person.get(tr.dataset.id); if (!el || td._busy) return true;
  let res = null, b = null; const shut = () => { td._busy = true; td.classList.remove('on'); tr._h = ''; patchRoster(); };
  if (save && p && el.value.trim() !== td._t0.trim()) {
    if (cellRaw(p, k) !== td._v0) { shut(); toast(`${p.name}님의 ${COLS[k][0]} 칸을 다른 분이 방금 고쳤습니다. 바뀐 값을 보고 다시 고쳐 주세요.`, 'bad'); return true; }
    b = clone(p); res = setCell(p, k, el.value);
    if (res.bad) { if (stay) { toast(res.bad, 'bad'); el.focus(); return false; } shut(); toast(`${res.bad} 바꾸지 않았습니다.`, 'bad'); return true; }
  }
  if (res && !same(b, p)) { touchH(p); reindex(); const u = undoPush(`${b.name} ${COLS[k][0]}`, [b]), nm = p.name; shut(); topInfo(); commit().then(ok => { if (!ok) { const i = UNDO.indexOf(u); if (i >= 0) UNDO.splice(i, 1); undoBtn(); return; } toast([`${nm} — ${COLS[k][0]} 칸을 저장했습니다.`, res.note].filter(Boolean).join(' '), '', res.note ? 7000 : 0); if (k === 'name' && ME.all) dupAfterSave(p.id); }); }
  else shut();
  return true;
}
function bindCells(t) {
  t.addEventListener('click', e => { if (!S.r.edit) return; const td = e.target.closest('tbody td[data-c]'); if (td && !e.target.closest('.ce')) openCell(td); });
  t.addEventListener('focusout', e => { const td = e.target.closest('td.on'); if (td && e.target.classList.contains('ce')) closeCell(td, true); });
  t.addEventListener('change', e => { const td = e.target.closest('td.on'); if (td && e.target.tagName === 'SELECT') closeCell(td, true); });
  t.addEventListener('keydown', e => {
    const td = e.target.closest('td.on'); if (!td || e.isComposing || e.keyCode === 229) return; const tr = td.parentElement, k = td.dataset.c;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeCell(td, false); }
    else if (e.key === 'Enter') { e.preventDefault(); const nx = e.shiftKey ? tr.previousElementSibling : tr.nextElementSibling; if (closeCell(td, true, true) && nx && $('#modal').hidden) { const c = nx.querySelector(`td.e[data-c="${k}"]`); if (c) openCell(c); } }
    else if (e.key === 'Tab') { const ks = S.r.cols.filter(c => cellOK(IDX.person.get(tr.dataset.id), c)), n = ks[ks.indexOf(k) + (e.shiftKey ? -1 : 1)]; if (!n) return; e.preventDefault(); if (closeCell(td, true, true)) { const c = tr.querySelector(`td.e[data-c="${n}"]`); if (c) openCell(c); } }
  });
}
/* 칸 제목 → 모두 비우기: 어떤 값이 몇 명인지 보여 주고, 고른 값만 비운다. 직분은 교회학교 · 청년부의 것만 미리 골라 두고 교역자(전도사 …)는 남긴다 */
async function clearCol(k) {
  const picked = S.r.picked.size > 0, rows = outRows().filter(p => cellRaw(p, k) && !(k === 'cell' && isSchool(p))), lab = COLS[k][0], G = new Map(); if (!rows.length) return toast(`${lab} 칸에 적힌 것이 없습니다.`);
  rows.forEach(p => { const v = k === 'office' ? officeKind(p.office) : k === 'faith' ? faithKind(p.faith) : cellRaw(p, k); if (!G.has(v)) G.set(v, []); G.get(v).push(p); });
  const gs = [...G].sort((a, b) => b[1].length - a[1].length || ko(a[0], b[0])), on = ([v, ps]) => k !== 'office' || (!/목사|강도사|전도사|선교사/.test(v) && ps.every(isSchool));
  const a = await ask(`${lab} 비우기`, `<p>${picked ? `고른 ${S.r.picked.size}명` : '지금 명단'}에서 ${lab} 칸이 적힌 분은 <b>${rows.length}명</b>입니다. 표시한 것만 비웁니다.</p><div class="clr-list">${gs.map((g, i) => `<label><input type="checkbox" data-cl="${i}"${on(g) ? ' checked' : ''}> <b>${esc(g[0])}</b> ${g[1].length}명 <span>${esc(g[1].slice(0, 4).map(p => p.name).join(' · '))}${g[1].length > 4 ? ' …' : ''}</span></label>`).join('')}</div>${k === 'society' ? '<p>비운 분은 해가 바뀌어도 자동으로 채우지 않습니다.</p>' : ''}`,
    [{ label: '표시한 것 비우기', cls: 'danger', val: () => { const v = $$('#modal [data-cl]').filter(c => c.checked).map(c => +c.dataset.cl); if (!v.length) { toast('비울 것을 표시해 주세요.', 'bad'); return STAY; } return v; } }, { label: '취소', cls: 'ghost', val: null }]);
  if (!a) return; const ids = a.flatMap(i => gs[i][1].map(p => p.id)), ps = ids.map(id => IDX.person.get(id)).filter(p => p && cellRaw(p, k)), bs = ps.map(p => clone(p));
  ps.forEach(p => { setCell(p, k, ''); touchH(p); }); reindex(); undoPush(`${lab} 비우기 ${ps.length}명`, bs); const done = commit(); S.r.picked.clear(); drawRoster(); topInfo(); if (await done) toast(`${ps.length}명의 ${lab} 칸을 비웠습니다. 잘못 비웠으면 위의 "되돌리기"를 누르세요.`, '', 7000);
}
function colMenu(th, k) {
  const n = S.r.picked.size, who = n ? `고른 ${n}명` : '모두', L = [];
  if (CLEARS.includes(k)) L.push({ label: `${who} 비우기 …`, danger: true, run: () => clearCol(k) });
  if (BULK[k] && k !== 'status') L.push({ label: `${who} 한 값으로 바꾸기 …`, run: () => { if (!S.r.picked.size) S.r.picked = new Set(rosterRows().map(p => p.id)); S.r.bulkKey = k; S.r.bulkVal = ''; drawRoster(); const v = $('#bk-val'); if (v) v.focus(); } });
  L.push({ label: '이 칸으로 정렬', run: () => sortBy(k) }); popMenu(th, L);
}
/* 고른 카드가 둘 이상이고 모두 같은 이름이면 한 장으로 합칠 수 있다(전체 계정) */
const canMerge = () => { const ps = [...S.r.picked].map(id => IDX.person.get(id)).filter(Boolean); return ME.all && ps.length > 1 && new Set(ps.map(nameKey)).size === 1; };
const BULK = { dept: '소속', mok: '목장', cell: '셀', office: '직분', faith: '신급', status: '상태' };
/* 제적한 지 오래된 분(보관으로 옮길 만한 분): 제적한 날이 두 해 넘게 지났거나 적혀 있지 않다 */
const oldLeft = p => { if (p.status !== '제적') return false; const d = p.statusDate || ''; return !d || (d.length === 4 ? d + '-12-31' : d.length === 7 ? d + '-31' : d) < `${YEAR() - 2}-${today().slice(5)}`; };   // 연 · 월만 적힌 날짜는 그 기간의 마지막 날로 견준다
function drawBulk() {
  const el = $('#r-bulk'), n = S.r.picked.size, olds = S.r.preset === 'left' ? rosterRows().filter(oldLeft) : [];
  if (S.r.f.house) {   // 가정별: 고른 가정을 한 가정으로 합치거나 지운다. 단추는 늘 같은 자리(두 가정부터 합칠 수 있다)
    el.hidden = !n; padSheet(); if (!n) return;
    el.innerHTML = `<b>${n}가정 고름</b><span class="only">인쇄 · 엑셀은 고른 ${n}가정만</span><button class="btn sm primary" data-act="r-hjoin"${n < 2 ? ' disabled title="두 가정 이상 고르면 합칠 수 있습니다"' : ''}>한 가정으로 합치기</button><button class="btn sm danger" data-act="r-hdel">가정 지우기</button><button class="btn sm ghost" data-act="r-unpick">고르기 풀기</button>`;
    padSheet(); return;
  }
  el.hidden = !n && !olds.length; padSheet(); if (el.hidden) return;
  if (!n) { el.innerHTML = `<span>제적한 지 두 해가 넘었거나 날짜가 없는 분 <b>${olds.length}명</b></span><button class="btn sm" data-act="r-pick-old">이분들 고르기</button><span class="only">고른 뒤 "보관으로"를 누르면 제적 명단에서 빼서 보관에 둡니다.</span>`; return; }
  const ps = [...S.r.picked].map(id => IDX.person.get(id)).filter(Boolean), all = st => ps.length > 0 && ps.every(p => p.status === st);
  const stand = all('재적') ? '<button class="btn sm" data-act="r-stand" data-op="out">제적</button>' : all('제적') ? '<button class="btn sm primary" data-act="r-stand" data-op="keep">보관으로</button><button class="btn sm" data-act="r-stand" data-op="in">복적</button>' : all('보관') ? '<button class="btn sm" data-act="r-stand" data-op="back">제적 명단으로</button><button class="btn sm" data-act="r-stand" data-op="in">복적</button>' : '';
  const keys = Object.keys(BULK).filter(v => v !== 'cell' || ps.some(p => !isSchool(p)));   // 교회학교 학생에게는 셀 칸이 없다(15차 발견 409)
  const k = keys.includes(S.r.bulkKey) ? S.r.bulkKey : S.r.f.dept && S.r.f.dept !== ADULT && S.r.f.dept !== '@none' ? 'dept' : 'mok', lists = { dept: DB.lists.depts, office: DB.lists.offices, faith: DB.lists.faiths, status: STATUSES };   // 교육부에서는 첫 칸이 소속(진급)
  el.innerHTML = `<b>${n}명 고름</b><span class="only">인쇄 · 엑셀은 고른 ${n}명만</span><span>한꺼번에 바꾸기:</span><select id="bk-key" aria-label="바꿀 칸">${keys.map(v => `<option value="${v}"${v === k ? ' selected' : ''}>${BULK[v]}</option>`).join('')}</select>
    ${lists[k] ? `<select id="bk-val" aria-label="바꿀 값">${k === 'status' ? '' : '<option value="">(비움)</option>'}${lists[k].map(v => `<option>${esc(v)}</option>`).join('')}</select>` : `<input id="bk-val" list="bk-dl" placeholder="새 값" aria-label="바꿀 값" autocomplete="off"><datalist id="bk-dl">${[...new Set(DB.people.map(p => (k === 'mok' ? mokOf(p) : cellOf(p))).filter(Boolean))].sort(ko).map(v => `<option value="${esc(v)}">`).join('')}</datalist>`}
    <button class="btn sm primary" data-act="r-bulk">바꾸기</button>${stand}${canMerge() ? '<button class="btn sm" data-act="r-merge">한 장으로 합치기</button>' : ''}${S.r.f.up ? `${ps.some(p => ['go', 'gr'].includes((upOf(p) || {}).k)) ? '<button class="btn sm" data-act="r-up" data-op="hold">' + (ps.filter(p => ['go', 'gr'].includes((upOf(p) || {}).k)).every(p => upWhy(p).m) ? '진급자에서 빼기' : '진급하지 않음') + '</button>' : ''}${ps.some(p => ['hold', 'chk'].includes((upOf(p) || {}).k)) ? '<button class="btn sm primary" data-act="r-up" data-op="go">진급하게</button>' : ''}${ps.some(p => upOf(p)) ? '<button class="btn sm" data-act="r-up-why">사유 적기</button>' : ''}` : ''}<button class="btn sm ghost" data-act="r-unpick">고르기 풀기</button>`;
  $('#bk-key').onchange = e => { S.r.bulkKey = e.target.value; S.r.bulkVal = ''; drawBulk(); };
  /* 사람을 더 고르거나 빼도 고른 값은 그대로(15차 발견 408 — 전에는 "(비움)"으로 돌아갔다) */
  const bv = $('#bk-val'); if (bv) { if (S.r.bulkVal && S.r.bulkFor === k) { bv.value = S.r.bulkVal; if (bv.value !== S.r.bulkVal && bv.tagName === 'SELECT') bv.value = ''; } bv.oninput = bv.onchange = () => { S.r.bulkVal = bv.value; S.r.bulkFor = k; }; }
  padSheet();
}
/* 표 아래에 겹친 "고른 뒤의 일" 줄만큼 표 끝에 빈자리를 둔다 — 마지막 줄도 가리지 않고 읽게(표의 자리와 높이는 그대로) */
function padSheet() { const el = $('#r-bulk'), t = $('#r-table'); if (!el || !t) return; let f = t.querySelector('tfoot.pad'); const h = el.hidden ? 0 : el.offsetHeight + 16; if (!h) { if (f) f.remove(); return; } if (!f) { f = document.createElement('tfoot'); f.className = 'pad'; f.innerHTML = '<tr><td colspan="99"></td></tr>'; t.appendChild(f); } f.querySelector('td').style.height = h + 'px'; }
/* 맨 위 칸: 모두 고름 · 일부 고름 · 고른 사람 없음(15차 발견 406) */
function markAll(rows) { const a = $('#r-all'); if (!a) return; const rs = rows || rosterRows(), n = rs.filter(p => S.r.picked.has(p.id)).length; a.checked = !!rs.length && n === rs.length; a.indeterminate = n > 0 && n < rs.length; }
/* 체크 칸의 읽기 이름: 같은 이름의 두 줄도 소속 · 출생 연도로 가린다(15차 발견 410 — 화면 칸은 그대로) */
const pickLabel = p => S.r.f.house ? `${houseName(p.hid)} 가정 · 가족 ${famOf(p.hid).length}명 고르기` : [p.name, sideOf(p) === 'a' ? ADULT : p.dept, /^\d{4}/.test(p.birth || '') && p.birth.slice(0, 4) + '년생', '고르기'].filter(Boolean).join(' ');
/* 인쇄 · 엑셀 · 교적 카드로 나갈 사람: 표에서 고른(체크한) 사람이 있으면 그 사람들만, 없으면 지금 명단 전부 */
const outRows = () => { const rows = rosterRows(), pk = S.r.picked; return pk.size ? rows.filter(p => pk.has(p.id)) : rows; };
function rosterTable() {
  const rows = outRows(), keys = S.r.cols;
  return { keys, head: keys.map(k => (k === 'no' ? '교적번호' : COLS[k][0])), rows: rows.map(p => keys.map(k => colVal(p, k))), people: rows };
}
/* 인쇄 제목 · 엑셀 파일 이름: 처음 고른 묶음 그대로이면 그 이름, 추리기를 바꿨으면 지금 추린 것으로(15차 발견 407 — "세례교인"에서 학습을 골라도 "세례교인"이던 것) */
function rosterTitle() {
  if (S.r.f.up) return `${upYear()}년 진급자${S.r.f.upto ? ` — ${S.r.f.upto}로` : ''}${S.r.f.dept && S.r.f.dept !== EDU ? ` (지금 ${S.r.f.dept})` : ''}${S.r.picked.size ? ` — 고른 ${S.r.picked.size}명` : ''}`;
  const f = S.r.f, P = PRESETS[S.r.preset], f0 = Object.assign(F0(), typeof P.f === 'function' ? P.f() : P.f), same = Object.keys(F0()).every(k => k === 'dept' || k === 'mok' || k === 'q' || String(f[k] || '') === String(f0[k] || ''));
  const dep = f.dept === EDU ? '교육부' : f.dept === '@none' ? '소속 빈 칸' : f.dept || (ME.all ? '교회 전체' : ''), tail = S.r.picked.size ? ` — 고른 ${S.r.picked.size}${f.house ? '가정' : '명'}` : '';
  if (same) { const bits = [dep, f.mok, f.q && `"${f.q}"`].filter(Boolean); return P.label + (bits.length ? ` (${bits.join(' · ')})` : '') + tail; }
  const st = { '': '모든 상태', '재적': '', '@away': '이명·전출·소천', '@non': '비교인·타교인', '@gone': '떠난 분 모두' }, w = [dep, f.mok,
    f.status in st ? st[f.status] : f.status, f.sex, f.age1 !== '' || f.age2 !== '' ? `만 ${f.age1}~${f.age2}세` : '',
    f.office === '@any' ? '직분자' : f.office, f.faith === '@bap' ? '세례·입교 교인' : f.faith === '@none' ? '신급 빈 칸' : f.faith ? f.faith + ' 교인' : '',
    f.madeYear && f.madeYear + '년 등록', f.bmonth && f.bmonth + '월 생일', f.noNo && '번호 없는 카드', f.kin && '친척이 함께', f.pray && '기도제목', f.sick && '환우', f.dup && '같은 이름', f.q && `"${f.q}"`].filter(Boolean);
  return (w.length > 1 || (w.length === 1 && w[0] !== dep) ? w.join(' ') : `${dep} 명단`.trim()) + tail;
}
function rosterPrint(only) {
  const t = rosterTable();
  if (S.r.f.up && !only) { const ks = [...new Set(t.people.map(upText))]; if (ks.length > 1) return { land: true, html: ks.map(k => rosterPrint(k).html).join('') }; if (ks.length) only = ks[0]; }
  if (only) { const i = t.people.map((p, j) => (upText(p) === only ? j : -1)).filter(j => j >= 0); t.people = i.map(j => t.people[j]); t.rows = i.map(j => t.rows[j]); }
  return { land: t.keys.length > 7, html: `<section class="pg${S.side === 'e' ? ' pedu' : ''}"><div class="pt n">${esc(only ? `${upYear()}년 진급자 — ${upDepts().includes(only) || only === HIGH ? only + '로' : only}` : rosterTitle())}</div><div class="pmeta"><span>${esc(DB.church)}</span><span>${t.rows.length}${S.r.f.house ? '가정' : '명'} · 출력 ${today()}</span></div>
    <table class="plist"><thead><tr><th>순번</th>${t.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${t.rows.map((r, i) => `<tr${isRip(t.people[i]) ? ' class="rip"' : ''}><td>${i + 1}</td>${r.map((c, j) => `<td${['address', 'note', 'pray', 'prayY', 'prayH', 'prayT', 'fam', 'sick', 'sickAt', 'statusNote', 'service', 'career'].includes(t.keys[j]) ? ' class="l"' : ''}>${esc(t.keys[j] === 'name' && isRip(t.people[i]) ? '✝ ' + c : c)}</td>`).join('')}</tr>`).join('')}</tbody></table></section>` };
}
Object.assign(ACT, {
  'r-preset': el => { setPreset(el.dataset.k); renderRoster(); },
  'r-sort': el => { if (S.r.edit) colMenu(el, el.dataset.k); else sortBy(el.dataset.k); },
  'r-edit': () => { S.r.edit = !S.r.edit; S.r.hold = null; renderRoster(); if (S.r.edit) toast('칸을 누르면 고칩니다. 칸 제목을 누르면 그 칸을 한꺼번에 비우거나 바꿉니다.', '', 6000); },
  'r-undo': async () => {
    const u = UNDO.pop(); if (!u) return; let n = 0, skip = 0;
    u.items.forEach(x => { const p = IDX.person.get(x.id); if (!p || x.ks.some(k => !same(p[k], x.a[k]))) { skip++; return; } x.ks.forEach(k => { if (x.b[k] === undefined) delete p[k]; else p[k] = clone(x.b[k]); }); touchH(p); n++; });
    { const gone = new Set((u.made || []).filter(m => { const p = IDX.person.get(m.id); if (!p) return false; if (Object.keys(m).some(k => !/^(ord|updated|upBy|upAt)$/.test(k) && !same(p[k], m[k])) || famOf(p.hid).length > 1) { skip++; return false; } return true; }).map(m => m.id)); if (gone.size) { DB.people = DB.people.filter(p => !gone.has(p.id)); if (S.r) S.r.hold = null; } }
    if (u.req && n) DB.reports = DB.reports.map(x => { if (x.id !== u.req) return x; const y = Object.assign({}, x, { st: '' }); delete y.fd; return y; });   // 수정 요청을 반영한 것이면 요청도 다시 기다리는 것으로(958)
    reindex(); const done = commit(); drawRoster(); topInfo(); if (await done) toast(`되돌렸습니다: ${u.label}${skip ? (!ME.all && u.items.some(x => !IDX.person.get(x.id)) ? ` — 다른 부서로 간 ${u.items.filter(x => !IDX.person.get(x.id)).length}명은 여기서 되돌릴 수 없습니다. 전체 계정에 부탁해 주세요` : ` — 그 뒤에 다시 고친 ${skip}명은 그대로 두었습니다`) : ''}.`, '', skip ? 7000 : 0);
  },
  'r-fx': el => { S.r.fx = !S.r.fx; $('#r-filters').classList.toggle('fopen', S.r.fx); el.textContent = fxText(); el.setAttribute('aria-expanded', String(S.r.fx)); },
  'r-more': el => popMenu(el, [{ label: '교적 카드로 인쇄', run: () => ACT['r-cards']($('[data-act="r-cards"]')) }, { label: '명단 인쇄', run: () => ACT['r-print']($('[data-act="r-print"]')) }, { label: '엑셀로 받기', run: () => ACT['r-xlsx']($('[data-act="r-xlsx"]')) }, { label: '엑셀로 받는 꼴 고르기', run: () => ACT['r-xlsx-m'](el) }]),
  'r-cols': () => { S.r.colsOpen = !S.r.colsOpen; $('#r-cols').hidden = !S.r.colsOpen; },
  'r-open': el => openHouse(el.dataset.hid, el.dataset.mid),
  'r-unpick': () => { S.r.picked.clear(); drawRoster(); },
  'r-merge': async () => {
    if (!canMerge()) return; const ps = [...S.r.picked].map(id => IDX.person.get(id)).filter(Boolean);
    const par = p => ['pa', 'ma'].map(k => { const q = p[k] && IDX.person.get(p[k]); return q ? `${k === 'pa' ? '부' : '모'} ${cardLabel(q)}` : ''; }).filter(Boolean).join(' · ');   // 이어 둔 부모 카드(두 장이 다르면 여기서 보인다)
    const line = p => [p.birth || '생년월일 없음', p.no && `번호 ${p.no}`, `${houseName(p.hid)} 가정${p.rel && p.rel !== '세대주' ? '의 ' + p.rel : ''}`, [p.dept, mokOf(p)].filter(Boolean).join(' '), p.status + (p.statusDate ? ' ' + p.statusDate : ''), p.phone, p.photo && '사진 있음', famOf(p.hid).length > 1 && `가족 ${famOf(p.hid).length - 1}명`, par(p)].filter(Boolean).join(' · '), nph = ps.filter(p => p.photo).length;
    const keep = await ask(`${ps[0].name} — 어느 카드를 남길까요?`, `<p>고른 ${ps.length}장을 한 장으로 합칩니다. <b>남기는 카드에 적힌 것이 우선</b>이고, 그 카드의 빈 칸만 다른 카드에서 채웁니다. 서로 다른 생년월일 · 휴대폰은 기타 칸에 적어 둡니다. 나머지 카드는 지워집니다(가족과 심방 기록은 남습니다).</p>${nph > 1 ? '<p><b>사진은 한 장만 남습니다.</b> 어느 사진이 남는지는 남길 카드를 고르면 알려 드립니다.</p>' : ''}`, [...ps.map(p => ({ label: line(p), val: p.id })), { label: '취소', cls: 'ghost', val: null }]);
    if (!keep) return;
    /* 사진이 지워지거나 가족이 옮겨 가면, 무엇이 일어나는지 그대로 보여 주고 한 번 더 묻는다(mergePlan — 실제로 합칠 때와 같은 계산) */
    const plan = mergePlan(keep, ps.filter(p => p.id !== keep).map(p => p.id)), say = [];
    if (plan.kinBad) { await ask('합칠 수 없습니다', `<p>고른 카드 가운데 <b>${esc(plan.kinBad.parent.name)}</b>(${esc(plan.kinBad.parent.birth || '생년월일 없음')})은(는) <b>${esc(plan.kinBad.child.name)}</b>(${esc(plan.kinBad.child.birth || '생년월일 없음')})의 부모(윗대)로 이어져 있습니다. 부모와 자녀를 한 사람으로 합칠 수 없습니다 — 이름이 같은 부모 카드를 함께 고르지 않았는지 확인해 주세요.</p>`, [{ label: '확인', cls: 'primary', val: null }]); return; }
    if (plan.kinClash) { await ask('합칠 수 없습니다', `<p>${esc(mergeKinMsg(plan.kinClash))}.</p><p class="hint">카드를 합치면 부모 칸이 이렇게 바뀌어 가족 관계가 틀어집니다. 가족 관계 창에서 이어 둔 부모 카드를 먼저 확인해 주세요.</p>`, [{ label: '확인', cls: 'primary', val: null }]); return; }   /* 13차 발견 325 */
    /* 어느 카드인지: 생년월일만으로는 가릴 수 없을 때가 있어 번호 · 휴대폰 끝자리 · 소속을 함께 적는다 */
    const tagOf = p => [p.birth || '생년월일 없음', p.no && `번호 ${p.no}`, p.phone && `휴대폰 끝 ${p.phone.replace(/\D/g, '').slice(-4)}`, p.dept, famOf(p.hid).length > 1 && `${houseName(p.hid)} 가정`].filter(Boolean).join(' · ');
    if (plan.lost || plan.give) say.push(plan.give ? `남기는 카드에 사진이 없어 <b>${esc(tagOf(plan.give))}</b> 카드의 사진을 가져옵니다.${plan.lost ? ` 다른 카드의 사진 ${plan.lost}장은 지워집니다.` : ''}` : `남기는 카드의 사진이 남고, 다른 카드의 사진 ${plan.lost}장은 지워집니다.`);
    /* 가족: 옮겨 다니는 과정이 아니라 합친 뒤의 모습을 보여 준다(남기는 카드의 마지막 가정과 가족, 따로 남는 가정) */
    if (plan.moved || plan.heads.length > 1 || plan.spouses.length > 1) say.push(`합친 뒤 <b>${esc(plan.A.name)}</b>의 가정: ${plan.fin.map(p => `${esc(p.rel || '관계 없음')} <b>${esc(p.name)}</b>`).join(' · ')}`);
    if (plan.moved && plan.left.length) say.push(`따로 남는 가정: ${plan.left.map(f => `${esc(f.head)} 가정 ${f.n}명`).join(', ')}`);
    if (plan.ambOut) say.push(`지우는 카드들이 서로 다른 집(${[...new Set(plan.Bs.map(B => houseName(B.hid)))].map(esc).join(', ')} 가정)의 아들 · 딸로 적혀 있어 <b>어느 집으로 옮길지 정하지 않고</b> 남기는 카드는 지금 가정에 둡니다. 맞는 가정이 있으면 합친 뒤 카드의 "정리"로 옮겨 주세요.`);   // 13차 발견 324
    if (plan.spouses.length > 1) say.push(`<b>이 가정에 배우자가 ${plan.spouses.length}명이 됩니다</b>(${esc(plan.spouses.join(' · '))}). 어느 줄이 맞는지는 프로그램이 정하지 않습니다 — 합친 뒤 가족사항에서 직접 고쳐 주세요. 같은 사람이 아닐 수도 있으니 다시 확인해 주세요.`);
    plan.parAdd.forEach(x => say.push(`${x.from === plan.A ? `남기는 카드(<b>${esc(plan.A.name)}</b>)는 <b>${esc(x.head.name)}</b> 가정의 아들 · 딸로 적혀 있었고, 합치면 그 가정을 떠나 <b>${esc(houseName(plan.home))}</b> 가정으로 옮겨 갑니다` : `지우는 카드는 <b>${esc(x.head.name)}</b> 가정의 아들 · 딸로 적혀 있었습니다`} — 그 관계가 사라지지 않게 남기는 카드에 <b>${x.label} 카드로 ${esc(x.head.name)}</b>(${esc(x.head.birth || '생년월일 없음')})을(를) 이어 둡니다.`));   // 남기는 카드가 옮겨 가는지 지우는 카드의 옛집인지 가려 적는다(12차 발견 288)
    { const mny = plan.parClash.filter(c => c.many); if (mny.length) ['아버지', '어머니'].forEach(lb => { const g = mny.filter(c => c.label === lb); if (g.length) say.push(`${g[0].linked ? `지우는 카드들에 이어 둔 ${lb} 카드가 서로 다르고 남기는 카드에는 없습니다` : '고른 카드들은 서로 다른 집의 아들 · 딸로 적혀 있었습니다'} — ${lb}가 될 분이 <b>${g.length}명</b>(${g.map(c => `<b>${esc(c.drop)}</b>${c.stay ? '(남기는 카드가 머무는 집)' : ''}`).join(', ')})이라 <b>어느 분도 새로 잇지 않고</b> 기타 칸에 적어 둡니다. 합친 뒤 카드에서 맞는 분을 직접 이어 주세요.`); }); }
    plan.parClash.filter(c => c.home && !c.many).forEach(c => say.push(`지우는 카드는 <b>${esc(c.drop)}</b>의 아들 · 딸로 적혀 있었지만, 남기는 카드에는 ${c.label} 카드로 <b>${esc(c.keep)}</b>이(가) 이어져 있습니다 — 이어 둔 것은 바꾸지 않고 기타 칸에 적어 둡니다. 같은 사람이 맞는지 확인해 주세요.`));
    plan.parClash.filter(c => !c.home && !c.many).forEach(c => say.push(`<b>두 카드에 이어 둔 ${c.label} 카드가 서로 다릅니다</b> — 남기는 카드의 <b>${esc(c.keep)}</b>이(가) 남고, 다른 카드의 <b>${esc(c.drop)}</b>은(는) 기타 칸에 적어 둡니다. 같은 사람이 맞는지, 어느 쪽이 맞는지 확인해 주세요. 확실하지 않으면 취소하세요.`));
    if (plan.heads.length > 1) say.push(`<b>이 가정에 세대주가 ${plan.heads.length}명이 됩니다</b>(${esc(plan.heads.join(' · '))}) — 합친 뒤 가족사항에서 직접 고쳐 주세요.`);
    if (say.length && !(await ask('이렇게 합칩니다', say.map(t => `<p>${t}</p>`).join(''), [{ label: '합치기', cls: 'primary', val: 1 }, { label: '취소', cls: 'ghost', val: null }]))) return;
    const done = await mergePeople(keep, ps.filter(p => p.id !== keep).map(p => p.id)); S.r.picked.clear(); renderRoster(); if (done) toast(`${ps.length}장을 한 장으로 합쳤습니다.`);
  },
  'r-print': () => { const d = rosterPrint(); printDoc(d.html, d.land); },
  'r-cards': async () => {   // 나가는 것이 많으니 늘 무엇이 몇 장 나오는지 보여 주고, 뒷면(심방카드)을 넣을지 고르게 한다
    const rows = outRows(), pick = S.r.picked.size > 0 || !ME.all; if (!rows.length) return toast('인쇄할 카드가 없습니다.', 'bad');
    const hs = [...new Set(rows.map(p => p.hid))], cards = pick ? rows.map(p => [p.hid, p]) : hs.map(hid => [hid, ownerOf(hid)]);   // 고른 사람이 있으면 그 사람의 카드, 없으면 가정마다 세대주 카드
    const vis = ME.all ? hs.filter(hid => (IDX.vis.get(hid) || []).length).length : 0;
    const how = await ask(`교적 카드 ${cards.length}장을 인쇄할까요?`, `<p>${pick ? `${S.r.picked.size ? '고른' : '지금 명단의'} <b>${rows.length}명</b>의 카드가 한 사람에 한 장씩` : `지금 명단의 <b>${rows.length}명</b>이 속한 <b>${hs.length}가정</b>이 가정마다 한 장씩(세대주 기준)`} 나옵니다. 교인기록카드에는 그 사람의 <b>가족사항</b>이 함께 들어 있습니다.</p>
      <p><b>뒷면까지 인쇄</b>하면 소속 · 교적 상태 칸과 심방표가 나옵니다. ${vis ? `심방 기록이 있는 <b>${vis}가정</b>은 <b>심방소견 · 기도제목</b>도 나옵니다.` : '적혀 있는 심방 기록은 없습니다.'}</p>`,
    [{ label: '앞면만 인쇄', cls: 'primary', val: 'front' }, { label: '뒷면까지 인쇄', val: 'both' }, { label: '취소', cls: 'ghost', val: null }]);
    if (!how) return;
    const out = []; for (const [hid, o] of cards) { const one = cardPrintHTML(hid, o && o.id, o && o.photo ? await photoData(o).catch(() => null) : null, how === 'both'); out.push(one); if (how === 'both' && (one.match(/<section class="pg/g) || []).length % 2) out.push('<section class="pg pblank"></section>'); }   // 사진이 있는 카드는 사진도 함께. 양면 묶음은 사람마다 홀수 쪽에서 시작(15차 발견 420 — 면이 홀수이면 빈 면 하나)
    printDoc(out.join(''), true);
  },
  /* 가정별: 고른 가정을 한 가정으로 합친다 — 남길 가정을 고르고, 무엇이 옮겨 오는지 보고, (옮겨 오는 가정에 세대주가 따로 있으면) 남는 세대주와의 관계를 정한다 */
  'r-hjoin': async () => {
    if (!ME.all || !S.r.f.house) return; const hs = [...new Set([...S.r.picked].map(id => IDX.person.get(id)).filter(Boolean).map(p => p.hid))]; if (hs.length < 2) return;
    if (hs.length > 6) return toast('한 번에 여섯 가정까지 합칠 수 있습니다.', 'bad');
    const lab = hid => { const h = IDX.house.get(hid) || {}, o = ownerOf(hid), f = famOf(hid); return [`${houseName(hid)} 가정`, o && /^\d{4}/.test(o.birth || '') && o.birth.slice(0, 4) + '년생', f.length > 1 ? `가족 ${f.length}명(${f.filter(p => p !== o).map(p => p.name).join(', ')})` : '혼자', h.address].filter(Boolean).join(' · '); };
    const keep = await ask('어느 가정으로 합칠까요?', `<p>고른 <b>${hs.length}가정</b>을 한 가정으로 합칩니다. <b>남길 가정</b>을 고르세요 — 그 가정의 세대주와 주소가 남습니다.</p>`, [...hs.map(hid => ({ label: lab(hid), val: hid })), { label: '취소', cls: 'ghost', val: null }]);
    if (!keep) return;
    const others = hs.filter(x => x !== keep), pairs = joinPairs(keep, others), nv = others.reduce((n, o) => n + (IDX.vis.get(o) || []).length, 0), np = others.reduce((n, o) => n + famOf(o).length, 0);
    const rows = others.map(o => `<li><b>${esc(houseName(o))} 가정</b> — ${famOf(o).map(p => `${esc(p.name)}${p.rel ? `(${esc(p.rel)})` : ''}`).join(' · ')}</li>`).join('');
    const sel = x => { const g = viaGuess(x.B, x.A), wb = wedBad(x.B, x.A); return `<label class="hj-row"><span><b>${esc(x.B.name)}</b> — <b>${esc(x.A.name)}</b>(남는 세대주)의</span><select data-via="${x.other}" aria-label="${esc(x.B.name)}: ${esc(x.A.name)}의 누구">${KIN_VIA.map(([v, l]) => `<option value="${v}"${v === g ? ' selected' : ''}${wb && v === 'sp' ? ' disabled' : ''}>${l}</option>`).join('')}</select></label>${wb ? `<p class="hint">배우자는 고를 수 없습니다 — ${esc(wb)}.</p>` : ''}`; };
    const vias = await ask('이렇게 합칩니다', `<p><b>${esc(houseName(keep))} 가정</b>으로 ${others.length}가정 ${np}명${nv ? ` · 심방 기록 ${nv}건` : ''}이 옮겨 옵니다.</p><ul class="hj-list">${rows}</ul>${pairs.length ? `<div class="hj-via">${pairs.map(sel).join('')}<p class="hint">고른 관계에 맞춰 그 가족의 관계 칸을 남는 세대주 기준으로 바꿔 적습니다.</p></div>` : ''}`,
      [{ label: '합치기', cls: 'primary', val: () => { const v = {}; $$('#modal [data-via]').forEach(s => { v[s.dataset.via] = s.value; }); return v; } }, { label: '취소', cls: 'ghost', val: null }]);
    if (!vias) return;
    if (others.includes(S.hid)) S.hid = keep;
    const done = joinHouses(keep, others, vias), name = houseName(keep); S.r.picked.clear(); renderRoster(); if (await done) toast(`${hs.length}가정을 ${name} 가정으로 합쳤습니다. 관계 칸을 확인해 주세요.${wedTold(JOIN_TOLD)}`, '', 7000);
  },
  /* 가정별: 고른 가정을 지운다(가족 · 심방 기록 · 사진까지). 모든 가정을 고른 것은 받지 않는다 — 그것은 자료 → 모두 지우기 */
  'r-hdel': async () => {
    if (!ME.all || !S.r.f.house) return; const hs = [...new Set([...S.r.picked].map(id => IDX.person.get(id)).filter(Boolean).map(p => p.hid))]; if (!hs.length) return;
    if (hs.length > 1 && hs.length === DB.houses.length) return toast('모든 가정을 고르셨습니다. 모두 지우려면 ☰ → 백업 → 모두 지우기를 쓰세요.', 'bad', 7000);
    const ps = hs.flatMap(h => famOf(h)), nv = hs.reduce((n, h) => n + (IDX.vis.get(h) || []).length, 0), nph = ps.filter(p => p.photo).length, act = ps.filter(p => p.status === '재적').length;
    const names = hs.slice(0, 8).map(h => `${houseName(h)}(${famOf(h).length}명)`).join(' · ') + (hs.length > 8 ? ' 등' : '');
    if (!(await confirmBox(`${hs.length}가정을 지울까요?`, `<p><b>${esc(names)}</b></p><p>사람 <b>${ps.length}명</b>${act ? `(재적 ${act}명)` : ''}${nv ? ` · 심방 기록 ${nv}건` : ''}${nph ? ` · 사진 ${nph}장` : ''}을 모두 지웁니다. <b>되돌릴 수 없습니다.</b></p><p class="hint">교회를 떠난 분은 지우지 말고 제적 · 이명 · 전출로 바꿔 주세요.</p>`, `${hs.length}가정 지우기`, true))) return;
    if (hs.includes(S.hid)) { S.hid = null; S.mid = null; }
    const done = deleteHouses(hs); S.r.picked.clear(); renderRoster(); if (await done) toast(`${hs.length}가정(${ps.length}명)을 지웠습니다.`);
  },
  'r-pick-old': () => { rosterRows().filter(oldLeft).forEach(p => S.r.picked.add(p.id)); drawRoster(); },
  'r-stand': async el => {
    const op = el.dataset.op, ps = [...S.r.picked].map(id => IDX.person.get(id)).filter(Boolean), n = ps.length; if (!n) return; let a = null;
    const who = `<b>${esc(ps.slice(0, 5).map(p => p.name).join(' · '))}${n > 5 ? ` 등 ${n}명` : ''}</b>님을`;
    if (op === 'out') { a = await askOut(`${n}명 제적`, who, ps.map(p => p.birth || '').filter(b => /^\d{4}/.test(b)).sort().pop() || ''); if (!a) return; }   // 고른 분 가운데 가장 늦게 태어난 분보다 앞선 날은 받지 않는다(18차 발견 554)
    else if (!(await confirmBox({ keep: `${n}명을 보관으로 옮길까요?`, back: `${n}명을 제적 명단으로 되돌릴까요?`, in: `${n}명을 복적할까요?` }[op], `<p>${who} ${{ keep: '제적 명단에서 빼서 <b>보관</b>에 둡니다. 기록은 그대로 남고, 명단 → 보관에서 보고 언제든 되돌릴 수 있습니다.', back: '보관에서 꺼내 <b>제적 명단</b>으로 되돌립니다.', in: '다시 <b>재적</b>으로 바꿉니다. 떠났던 날과 까닭은 기타 칸에 남깁니다.' }[op]}</p>`, { keep: '보관', back: '되돌리기', in: '복적' }[op]))) return;
    setStanding(ps, op, a && a.date, a && a.why); const done = commit(); S.r.picked.clear(); renderRoster();
    if (await done) toast({ out: `${n}명을 제적으로 바꿨습니다.`, keep: `${n}명을 보관으로 옮겼습니다.`, back: `${n}명을 제적 명단으로 되돌렸습니다.`, in: `${n}명을 복적했습니다.` }[op]);
  },
  'r-bulk': async () => {
    const k = $('#bk-key').value, v = $('#bk-val').value.trim(), all = [...S.r.picked]; if (!all.length) return;
    const ids = k === 'cell' ? all.filter(id => { const p = IDX.person.get(id); return p && !isSchool(p); }) : all, skip = all.length - ids.length;   // 셀은 장년만 — 교회학교 학생은 세지 않는다(15차 발견 409)
    if (!ids.length) return toast('고른 분 가운데 셀 칸이 있는 분(장년)이 없습니다.', 'bad');
    /* 청년부로 옮길 때: 혼인한(했던) 분 · 집사 임명을 받은 분은 빼고 까닭을 알린다 — 카드에서 저장할 때와 같은 규칙(17차 발견 464) */
    const noY = k === 'dept' && v === '청년부' ? ids.filter(id => { const p = IDX.person.get(id); return p && p.dept !== '청년부' && (isDeacon(p.office) || seemsMarried(p, famOf(p.hid))); }) : [], noYn = noY.map(id => IDX.person.get(id).name);
    if (noY.length) { noY.forEach(id => ids.splice(ids.indexOf(id), 1)); if (!ids.length) return toast(`${noYn.join(' · ')}님은 혼인한(했던) 분이거나 집사 임명을 받은 분이라 청년부로 옮기지 않습니다(청년부는 미혼만).`, 'bad', 7000); }
    const what = k === 'dept' && v ? `<b>${ids.length}명</b>을 <b>${esc(v)}</b>(으)로 옮깁니다.` : `<b>${ids.length}명</b>의 ${BULK[k]}을(를) <b>${v ? esc(v) : '빈 칸'}</b>(으)로 바꿉니다.`;
    if (!(await confirmBox(k === 'dept' && v ? `${ids.length}명을 ${v}(으)로 옮길까요?` : `${ids.length}명의 ${BULK[k]}을(를) 바꿀까요?`, `<p>${what}${skip ? ` 교회학교 학생 ${skip}명은 셀 칸이 없어 그대로 둡니다.` : ''}${noYn.length ? ` <b>${esc(noYn.join(' · '))}</b>님은 혼인한(했던) 분이거나 집사 임명을 받은 분이라 옮기지 않습니다(청년부는 미혼만).` : ''}</p>`, '바꾸기'))) return;
    const now = nowISO(), bs = ids.map(id => IDX.person.get(id)).filter(Boolean).map(p => clone(p)); let toAdult = 0;
    ids.forEach(id => { const p = IDX.person.get(id); if (!p) return; if (k === 'mok') { if (isSchool(p)) p.group = v; else p.parish = v; } else if (k === 'cell') { if (!isSchool(p)) p.group = v; } else if (k === 'dept') { const from = p.dept; p.dept = v; fitUnits(p, from); }
      else if (k === 'faith') { const nv = normFaith(v); if (faithKind(p.faith) !== faithKind(nv) || faithYear(nv)) { if (p.faith && faithKind(p.faith) !== faithKind(nv)) p.note = tidyNote([p.note, `이전 신급 ${p.faith}`].filter(Boolean).join(' / ')); p.faith = nv; } }   // 이미 그 신급인 사람의 연도는 지우지 않는다
      else if (k === 'status') { const was = p.status; if (v === '재적' && GONE.includes(was)) setStanding([p], was === '소천' ? 'unrip' : 'in'); else if (v !== was) { p.status = v; if (GONE.includes(v)) { if (!GONE.includes(was)) { p.statusDate = ''; p.statusNote = ''; } } else p.statusDate = ''; } }   // 재적으로 돌리면 복적과 같은 기록을 남긴다. 떠난 날은 비워 둔다
      else if (k === 'office') { if (officeKind(p.office) !== officeKind(v) || officeYear(v)) p.office = normOffice(v); }   // 이미 그 직분인 사람의 받은 해는 지우지 않는다
      else p[k] = v;
      if (k === 'office' && isDeacon(v) && p.dept === '청년부' && ME.all) { p.dept = ADULT; fitUnits(p, '청년부'); toAdult++; }   // 집사 임명을 받으면 장년부
      const h = IDX.house.get(p.hid); if (h) h.updated = now; });
    clsLeave(ids); reindex(); undoPush(`${BULK[k]} 바꾸기 ${bs.length}명`, bs);
    S.r.bulkVal = ''; const done = commit(); S.r.picked.clear(); renderRoster(); const okB = await done; const hm = []; if (okB && k === 'status' && v === '소천') for (const b of bs) { const q = b.status !== '소천' && IDX.person.get(b.id); if (q && headGone(q)) { const m = await headAsk(q.hid, true); if (m) hm.push(m); } } if (hm.length) renderRoster(); if (okB) toast((hm.length ? hm.join(' ') + ' ' : '') + (k === 'dept' && v ? `${ids.length}명을 ${v}(으)로 옮겼습니다.` : `${ids.length}명을 바꿨습니다.`) + (toAdult ? ` 청년부였던 ${toAdult}명은 집사 임명을 받은 분이라 장년부로 옮겼습니다.` : ''), '', toAdult || hm.length ? 8000 : 0);
  },
});

/* ---------- 현황 ---------- */
function statsData() {
  const mine = p => !ME.all || sideOf(p) === S.side, all = stAll().filter(p => p.status === '재적'), act = all.filter(mine), y = String(stY());   // 전체 계정은 지금 보는 쪽만 센다
  const by = (f, order) => {
    const m = new Map(); act.forEach(p => { const k = f(p) || '(빈 칸)'; if (!m.has(k)) m.set(k, { k, m: 0, f: 0, n: 0 }); const o = m.get(k); o.n++; if (p.sex === '남') o.m++; else if (p.sex === '여') o.f++; });
    const arr = [...m.values()]; const rk = k => { if (k === '(빈 칸)') return 9999; const i = order ? order.indexOf(k) : -1; return i < 0 ? 999 : i; };
    return arr.sort((a, b) => rk(a.k) - rk(b.k) || ko(a.k, b.k));
  };
  const BANDS = ['0–9세', '10대', '20대', '30대', '40대', '50대', '60대', '70대', '80세 이상'];
  return {
    n: act.length, m: act.filter(p => p.sex === '남').length, f: act.filter(p => p.sex === '여').length, houses: new Set(act.map(p => p.hid)).size,
    bap: act.filter(isBap).length,
    reg: DB.people.filter(p => mine(p) && regYear(p) === y && !isNon(p)).length, out: DB.people.filter(p => mine(p) && isNon(p)).length,
    gone: ['이명', '전출', '소천', '제적'].map(s => [s, DB.people.filter(p => mine(p) && (p.status === s || (s === '제적' && p.status === '보관')) && p.statusDate.startsWith(y)).length]), goneNo: S.sy ? 0 : DB.people.filter(p => mine(p) && GONE.includes(p.status) && !p.statusDate).length,   // 올해 떠난 분(보관으로 옮긴 분도 제적으로 센다)
    whole: { n: all.length, a: all.filter(p => sideOf(p) === 'a').length, e: all.filter(p => sideOf(p) === 'e').length, houses: new Set(all.map(p => p.hid)).size },   // 교회 전체
    dept: by(p => p.dept, DB.lists.depts), office: by(p => officeKind(p.office), DB.lists.offices), faith: by(p => faithKind(p.faith), DB.lists.faiths), group: by(p => (mokOf(p) ? (p.dept ? p.dept + ' · ' : '') + mokOf(p) : ''), null).sort((a, b) => { const rk = k => { if (k === '(빈 칸)') return 9999; const i = DB.lists.depts.indexOf(k.split(' · ')[0]); return i < 0 ? 999 : i; }; return rk(a.k) - rk(b.k) || ko(a.k, b.k); }),
    age: by(p => { const a = stAge(p); return a === '' ? '' : BANDS[Math.min(8, Math.floor(a / 10))]; }, BANDS),
  };
}
/* 현황의 화면 · 인쇄: js/stats.js */

/* ── 새해 기도제목을 엑셀로 한꺼번에(2026-12-20 교역자: "한 번에 엑셀로 넣을 수 있도록 만들어 보세요") — 명단 → 기도제목의 "새해 기도제목 넣기 (엑셀)".
   엑셀 · CSV의 "이름" 칸과 "…기도…" 칸을 읽어 교적부의 같은 이름(재적)을 찾고, 고른 해의 새해 기도제목으로 넣는다. 지난 해의 것은 그대로 남는다(prayH).
   생년월일 · 소속 · 목장 · 휴대폰 칸이 있으면 같은 이름을 가리는 데 쓴다. 가릴 수 없는 줄은 묻고(기본: 넣지 않음), 교적부에 없는 이름은 넣지 않는다. 넣기 전에 늘 먼저 보여 준다 */
const PIN = { rows: [], over: false, file: '' };
const prayInPool = () => DB.people.filter(p => !p.shadow && p.status === '재적' && String(p.name || '').trim());
const prayInScope = p => inDept(p, S.r && S.r.f.dept);   // 양식에 넣을 사람: 지금 명단이 보고 있는 쪽 · 부서
const prayWho = p => [p.name, p.birth, isSchool(p) ? p.dept : ADULT, mokOf(p)].filter(Boolean).join(' · ');
function prayInRead(aoa) {
  const norm = v => String(v == null ? '' : v).replace(/\s/g, ''), txt = v => (v instanceof Date ? iso(v) : String(v == null ? '' : v).trim()), dig = v => String(v || '').replace(/\D/g, '');
  const hi = aoa.findIndex((r, i) => i < 12 && r.some(c => /^(이름|성명)$/.test(norm(c))));
  if (hi < 0) throw new Error('"이름" 칸을 찾지 못했습니다. 첫 줄에 이름 · 새해 기도제목 같은 칸 이름을 적어 주세요.');
  const H = aoa[hi].map(norm), col = re => H.findIndex(h => re.test(h)), cn = col(/^(이름|성명)$/), cny = H.findIndex(h => /새해/.test(h) && /기도/.test(h)), cp = cny >= 0 ? cny : col(/기도/);
  if (cp < 0) throw new Error('"새해 기도제목" 칸을 찾지 못했습니다. 칸 이름에 "기도"가 들어 있어야 합니다.');
  const cb = col(/생년월일|생일|생년/), cd = col(/^(소속|부서)/), cm = col(/목장/), ct = col(/휴대폰|핸드폰|연락처|전화/), pool = prayInPool(), out = [];
  aoa.slice(hi + 1).forEach((r, i) => { const name = norm(r[cn]); if (!name) return;
    const raw = txt(r[cp]).replace(/\r/g, ''), mY = /^\(((?:19|20)\d{2})\) (?=\S)/.exec(raw), pray = mY ? raw.slice(mY[0].length) : raw, key = nameKey({ name }),   /* 명단에서 받은 파일의 해 표기 "(2026) 글"만 떼고(그 해를 줄에 적어 둔다) 넣는다 — 다시 넣을 때 두 번 붙지 않게(17차 발견 503). "(2025)여름부터" · "(2026)"처럼 본문일 수 있는 글은 그대로 둔다(18차 발견 557) */ birth = cb >= 0 ? txt(r[cb]) : '', dept = cd >= 0 ? norm(r[cd]) : '', mok = cm >= 0 ? norm(r[cm]) : '', tel = ct >= 0 ? dig(r[ct]) : '', all = pool.filter(p => nameKey(p) === key);
    let c = all; const narrow = f => { const d = c.filter(f); if (d.length) c = d; };   // 맞는 분이 있을 때만 좁힌다(칸이 틀리게 적혀 있어도 이름으로는 남게)
    if (c.length > 1 && birth) { const b = normDate(birth, false) || birth, bd = dig(b); narrow(p => !!p.birth && (p.birth === b || dig(p.birth) === bd || (bd.length === 4 && (p.birth.startsWith(bd) || dig(p.birth).endsWith(bd))))); }
    if (c.length > 1 && dept) narrow(p => { const pd = norm(isSchool(p) ? p.dept : ADULT); return pd === dept || pd.startsWith(dept) || dept.startsWith(pd); });
    if (c.length > 1 && mok) narrow(p => norm(mokOf(p)) === mok);
    if (c.length > 1 && tel.length >= 4) narrow(p => dig(p.phone).endsWith(tel.slice(-4)));
    /* 한 분으로 좁혀졌어도 줄에 적힌 단서가 그 카드에 적힌 것과 어긋나면(다른 생년월일 · 다른 소속 · 다른 휴대폰) 고르게 한다 — 기본은 "넣지 않음"(17차 발견 501). 카드에 그 칸이 비어 있는 것은 어긋남이 아니다 */
    const one = c.length === 1 ? c[0] : null, bN = birth ? (normDate(birth, false) || birth) : '', bD = dig(bN), pdOf = p => norm(isSchool(p) ? p.dept : ADULT);
    const off = !!one && ((bD.length >= 4 && !!one.birth && !(one.birth === bN || dig(one.birth) === bD || (bD.length === 4 && (one.birth.startsWith(bD) || dig(one.birth).endsWith(bD))))) || (!!dept && !(pdOf(one) === dept || pdOf(one).startsWith(dept) || dept.startsWith(pdOf(one)))) || (!!mok && !!norm(mokOf(one)) && norm(mokOf(one)) !== mok) || (tel.length >= 4 && !!dig(one.phone) && !dig(one.phone).endsWith(tel.slice(-4))));
    out.push({ line: hi + i + 2, name: txt(r[cn]), pray, yr: mY ? mY[1] : '', cands: all.map(p => p.id), pid: one && !off ? one.id : '', off, st: !pray ? 'empty' : !all.length ? 'none' : one && !off ? 'ok' : 'amb' }); });
  { const ys = [...new Set(String(H[cp]).match(/(?:19|20)\d{2}/g) || [])]; const near = /((?:19|20)\d{2})년?(?:도)?(?:새해)?기도/.exec(String(H[cp])); out.fileYr = ys.length === 1 ? ys[0] : ys.length ? (near ? near[1] : ys.join(' · ')) : ''; }   // 해가 여럿이면 "2026 새해 기도제목"처럼 바로 앞의 해, 그것도 없으면 보류(21차 발견 714). 해를 앞에 적든 뒤에 "(2026)"으로 적든 같다(20차 발견 678)
  //   // 칸 이름에 적힌 해("2026 새해 기도제목")
  return out;
}
/* 미리 보기에 쓰는 셈: 누구에게 무엇을 넣는지(같은 분이 두 줄이면 두 글을 함께), 이미 그 해 것이 있는 분, 못 고른 줄, 없는 이름 */
function prayInPlan(yr) {
  /* 파일에 적힌 해(칸 이름 "2026 새해 기도제목" · 줄 앞의 "(2026) ")가 고른 해와 다른 줄은 넣지 않고 따로 보인다 — 2026년 글이 2025년 칸에 들어가지 않게(17차 발견 503의 남은 부분) */
  const yOf = r => r.yr || PIN.fileYr || '', offYr = PIN.rows.filter(r => r.pray && ((yOf(r) && yOf(r) !== String(yr)) || (r.yr && PIN.fileYr && r.yr !== PIN.fileYr)));   // 칸 이름의 해와 줄에 적힌 해가 서로 다르면 어느 해인지 알 수 없다 → 넣지 않는다(19차 발견 629)
  const byId = new Map(); PIN.rows.forEach(r => { if (r.pray && r.pid && IDX.person.get(r.pid) && !offYr.includes(r)) { const o = byId.get(r.pid), T = o ? o.many || [o.pray.trim()] : [r.pray.trim()]; if (o && !T.includes(r.pray.trim())) T.push(r.pray.trim()); byId.set(r.pid, T.length > 1 ? Object.assign({}, r, { pray: T.join('\n'), many: T }) : o || r); } });   // 한 분에게 두 줄이면 두 글을 함께 넣는다(20차 발견 679)
  const list = [...byId.values()], cur = r => String(prayYAll(IDX.person.get(r.pid))[yr] || '').trim(), same = list.filter(r => cur(r) === r.pray.trim()), has = list.filter(r => cur(r) && cur(r) !== r.pray.trim());
  const put = list.filter(r => !same.includes(r) && (PIN.over || !has.includes(r)));
  return { list, same, has, put, offYr, amb: PIN.rows.filter(r => r.st === 'amb' && r.pray && !offYr.includes(r)), none: PIN.rows.filter(r => r.st === 'none' && r.pray), empty: PIN.rows.filter(r => r.st === 'empty').length };
}
function prayInPreview() {
  const pv = $('#pin-pv'), go = $('#pin-go'); if (!pv) return; const yr = $('#pin-year').value;
  if (!PIN.rows.length) { go.disabled = true; go.textContent = '넣기'; return; }
  const P = prayInPlan(yr), li = (r, extra) => `<li><b>${esc(prayWho(IDX.person.get(r.pid)))}</b> — ${esc(r.pray)}${r.many ? ` <span class="n2">(${r.many.length}줄을 함께)</span>` : ''}${extra || ''}</li>`;
  /* 고를 수 있는 해가 아니면 "바꾸면 넣습니다"라고 하지 않는다(19차 발견 631) */
  const opts = [...$('#pin-year').options].map(o => o.value), offT = L => { const mix = L.filter(r => r.yr && PIN.fileYr && r.yr !== PIN.fileYr).length, can = L.some(r => !(r.yr && PIN.fileYr && r.yr !== PIN.fileYr) && opts.includes(r.yr || PIN.fileYr));
    return `파일에 적힌 해가 ${yr}년이 아니어서 넣지 않는 ${L.length}줄 — ${mix === L.length ? '칸 이름의 해와 줄에 적힌 해가 서로 다릅니다. 파일을 고쳐 다시 골라 주세요' : can ? `"어느 해"를 파일의 해로 바꾸면 넣습니다${L.some(r => !opts.includes(r.yr || PIN.fileYr)) ? ` · ${opts[0]}~${opts[opts.length - 1]}년이 아닌 줄은 그분의 카드에서 적어 주세요` : ''}` : `여기서는 ${opts[0]}~${opts[opts.length - 1]}년만 넣을 수 있습니다. 다른 해는 그분의 카드에서 적어 주세요`}`; };
  const ambN = P.amb.filter(r => !r.pid).length;
  pv.innerHTML = `<p><b>${esc(PIN.file)}</b> · ${PIN.rows.length}줄을 읽었습니다. <b>${yr}년 새해 기도제목</b>으로 <b id="pin-n">${P.put.length}명</b>에게 넣습니다.${P.same.length ? ` 이미 같은 글이 적힌 ${P.same.length}명은 그대로 둡니다.` : ''}${P.empty ? ` 기도제목이 빈 ${P.empty}줄은 건너뜁니다.` : ''}</p>
    ${P.offYr.length ? `<h4 class="bad">${offT(P.offYr)}</h4><ul>${P.offYr.slice(0, 50).map(r => `<li>${r.line}째 줄 <b>${esc(r.name)}</b> — (${esc(r.yr && PIN.fileYr && r.yr !== PIN.fileYr ? `칸 이름 ${PIN.fileYr} · 줄 ${r.yr}` : r.yr || PIN.fileYr)}) ${esc(r.pray)}</li>`).join('')}</ul>` : ''}
    ${P.has.length ? `<h4><label><input type="checkbox" id="pin-over"${PIN.over ? ' checked' : ''}> 이미 ${yr}년 것이 적힌 ${P.has.length}명도 새 글로 바꾸기</label></h4><ul>${P.has.map(r => li(r, ` <span class="n2">(지금: ${esc(prayYAll(IDX.person.get(r.pid))[yr])})</span>`)).join('')}</ul>` : ''}
    ${P.amb.length ? `<h4>같은 이름이 여럿이거나 적힌 생년월일 · 소속 · 휴대폰이 카드와 다른 ${P.amb.length}줄 — ${ambN ? `아직 고르지 못한 ${ambN}줄, 누구인지 골라 주세요` : '모두 골랐습니다'}</h4><ul>${P.amb.map(r => `<li>${r.line}째 줄 <b>${esc(r.name)}</b> — ${esc(r.pray)}<br><select class="f pin-pick" data-line="${r.line}" aria-label="${esc(r.name)} — 누구인지"><option value="">넣지 않음</option>${r.cands.map(id => `<option value="${id}"${r.pid === id ? ' selected' : ''}>${esc(prayWho(IDX.person.get(id)))}</option>`).join('')}</select></li>`).join('')}</ul>` : ''}
    ${P.none.length ? `<h4>교적부(재적)에서 찾지 못한 이름 ${P.none.length}줄 — 넣지 않습니다</h4><ul>${P.none.map(r => `<li>${r.line}째 줄 <b>${esc(r.name)}</b></li>`).join('')}</ul>` : ''}
    ${P.put.length ? `<h4>넣을 분 ${P.put.length}명</h4><ul>${P.put.slice(0, 300).map(r => li(r)).join('')}</ul>${P.put.length > 300 ? `<p class="n2">… 외 ${P.put.length - 300}명</p>` : ''}` : ''}`;
  go.disabled = !P.put.length; go.textContent = P.put.length ? `${P.put.length}명 넣기` : '넣기';
}
function prayInOpen() {
  const y = +today().slice(0, 4), def = prayYearDef(), scope = prayInPool().filter(prayInScope); Object.assign(PIN, { rows: [], over: false, file: '', fileYr: '' });
  openModal(`<h2>새해 기도제목 한꺼번에 넣기</h2>
    <p class="note">엑셀(CSV) 파일의 <b>이름</b> 칸과 <b>새해 기도제목</b> 칸을 읽어 교적 카드에 넣습니다. 생년월일 · 소속 · 목장 · 휴대폰 칸이 있으면 같은 이름을 가리는 데 씁니다. 지난 해의 것은 지워지지 않고 해마다 남습니다.</p>
    <div class="pin-row"><label>어느 해 <select id="pin-year" class="f">${[y - 1, y, y + 1].map(v => `<option${String(v) === def ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
      <button type="button" class="btn" id="pin-form">양식 받기 <small>(${scope.length}명)</small></button><label class="btn primary" for="pin-file" tabindex="0" id="pin-pick">엑셀 파일 고르기</label><input type="file" id="pin-file" accept=".xlsx,.xls,.csv" hidden></div>
    <div id="pin-pv" class="pin-pv"><p class="note">"양식 받기"로 이름이 적힌 엑셀을 받아 기도제목 칸을 채운 뒤, 그 파일을 고르면 넣기 전에 먼저 보여 드립니다. 다른 엑셀도 이름 · 기도제목 칸만 있으면 됩니다.</p></div>
    <div class="modal-btns"><button class="btn ghost" id="pin-x">닫기</button><button class="btn primary" id="pin-go" disabled>넣기</button></div>`, true);
  $('#pin-x').onclick = () => closeModal(null);
  $('#pin-pick').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#pin-file').click(); } };
  $('#pin-year').onchange = () => { PIN.over = false; prayInPreview(); };   // 해를 바꾸면 덮어쓰기 선택을 푼다 — 다른 해의 글을 모르고 덮어쓰지 않게(17차 발견 502)
  $('#pin-form').onclick = () => { const yr = $('#pin-year').value, ps = scope.slice().sort((a, b) => ko(isSchool(a) ? a.dept : '', isSchool(b) ? b.dept : '') || ko(mokOf(a), mokOf(b)) || ko(a.name, b.name));
    saveSheet(`새해 기도제목 양식 ${yr}`, [['이름', '생년월일', '소속', '목장', `${yr} 새해 기도제목`], ...ps.map(p => [p.name, p.birth, isSchool(p) ? p.dept : ADULT, mokOf(p), prayYAll(p)[yr] || ''])]); };
  $('#pin-file').onchange = async e => { const f = e.target.files[0]; if (!f) return; const pv = $('#pin-pv');
    try { PIN.rows = prayInRead(await readSheetFile(f)); PIN.fileYr = PIN.rows.fileYr || ''; PIN.file = f.name; PIN.over = false; if (!PIN.rows.length) throw new Error('이름이 적힌 줄이 없습니다.'); { const pr = PIN.rows.filter(r => r.pray), ys = pr.some(r => r.yr && PIN.fileYr && r.yr !== PIN.fileYr) ? [] /* 해가 서로 다르면 고른 해를 바꾸지 않는다(629) */ : pr.every(r => r.yr || PIN.fileYr) ? [...new Set(pr.map(r => r.yr || PIN.fileYr))] : [], /* 일부 줄에만 해가 적혀 있으면 나머지까지 그 해로 옮기지 않는다(19차 발견 630) */ sel = $('#pin-year'); if (ys.length === 1 && [...sel.options].some(o => o.value === ys[0])) sel.value = ys[0]; }   /* 파일에 해가 적혀 있으면 그 해로 맞춰 둔다 */ prayInPreview(); }
    catch (err) { PIN.rows = []; PIN.fileYr = ''; if (pv) pv.innerHTML = `<p class="bad">${esc(err.message || '파일을 읽지 못했습니다.')}</p>`; prayInPreview(); }
    e.target.value = ''; };
  $('#pin-pv').onchange = e => { const t = e.target; if (t.id === 'pin-over') { PIN.over = t.checked; prayInPreview(); } else if (t.classList.contains('pin-pick')) { const r = PIN.rows.find(x => x.line === +t.dataset.line); if (r) { r.pid = t.value; PIN.over = false;   /* 누구에게 넣을지를 바꾸면 덮어쓰기 선택을 푼다 — 다른 분의 글을 모르고 덮어쓰지 않게(18차 발견 556) */ prayInPreview(); const s2 = $(`#pin-pv .pin-pick[data-line="${t.dataset.line}"]`); if (s2) s2.focus(); } } };
  $('#pin-go').onclick = () => { const yr = $('#pin-year').value, P = prayInPlan(yr); if (!P.put.length) return;
    P.put.forEach(r => { const p = IDX.person.get(r.pid), m = prayYAll(p); m[yr] = r.pray; prayYSet(p, m); });
    closeModal(true); commit(); if (S.view === 'roster') renderRoster(); toast(`${P.put.length}명의 ${yr}년 새해 기도제목을 넣었습니다.`); };
}
ACT['r-pray-in'] = () => prayInOpen();

