'use strict';
/* ---------- 현황 (2026-12-22 교역자: "장년부, 교육부 현황 탭은 정리정돈이 필요해 보입니다. 뭘 남기고 뭘 없앨지 판단해 보세요. 또 … 눌러서 상호작용하게 하면 관리가 편할 겁니다") ----------
   장년부: 목장별 · 나이대별 · 직분별 · 신급별 · 전도회별.  교육부: 부서별 · 반별 · 최근 출석 · 신급별.
   뺀 것: 장년부의 소속별(늘 한 줄), 교육부의 직분별(교육부에는 직분이 없다) · 나이대별(부서와 같은 말).
   숫자 · 막대를 누르면 오른쪽에 그 이름들이 나온다. 이름을 누르면 카드, "명단에서 고치기"를 누르면 그분들만 명단에 모아 바로 고친다. "챙길 것"은 빈 칸 · 생일 · 결석처럼 손봐야 할 분들 */
/* S.sy = 보고 있는 지난해(0 = 지금). 그해 연말에 남긴 사람들로 같은 셈을 한다(js/year.js). 등록 · 떠난 분은 카드의 작성일 · 변동일로 그해를 센다 */
const stY = () => S.sy || YEAR(), stAll = () => (S.sy ? snapPs(S.sy) : DB.people), stAge = p => { if (!p.snap) return ageOf(p.birth); const m = /\d+/.exec(ageAtText(p.birth, `${p.snap}-12-31`)); return m ? +m[0] : ''; };
const stWhen = () => (S.sy ? `${S.sy}년 말 기준` : `${today()} 재적 기준`);
const stMine = p => !p.shadow && (!ME.all || sideOf(p) === S.side), stAct = () => stAll().filter(p => p.status === '재적' && stMine(p)), ST_NONE = '(빈 칸)';
const ST_BY = { mok: p => (isSchool(p) && !(bkDepts().length < 2) ? p.dept + ' · ' : '') + mokOf(p), age: p => stBand(p), office: p => officeKind(p.office), faith: p => faithKind(p.faith), soc: p => String(p.society || '').trim(), dept: p => p.dept };
const stBand = p => { const a = stAge(p); return a === '' ? '' : ['0–9세', '10대', '20대', '30대', '40대', '50대', '60대', '70대', '80세 이상'][Math.min(8, Math.floor(a / 10))]; };
const stKey = (kind, p) => (kind === 'mok' && !mokOf(p) ? ST_NONE : ST_BY[kind](p) || ST_NONE);
const ST_EMPTY = { mok: '없음', age: '나이 모름', office: '적지 않음', faith: '적지 않음', soc: '없음', dept: '적지 않음' };
/* 챙길 것: [열쇠, 이름, 누구인가, 명단에서 고칠 칸] */
function stTodo() {
  const e = S.side === 'e', mm = pad(new Date().getMonth() + 1), docs = new Map(), ls = lastSunday(), str = p => { if (!docs.has(p.dept)) docs.set(p.dept, attDocs(p.dept)); return attStreak(docs.get(p.dept), p.id, ls).n; };
  return [['bday', '이달 생일', p => (p.birth || '').slice(5, 7) === mm, 'bday'], ['sick', '환우', p => !!String(p.sick || '').trim(), 'sick'], ...(e && bookOn() ? [['abs', '3주 이상 결석', p => str(p) >= 3, 'phone']] : []),
    ['nomok', e ? '반(목장) 없음' : '목장 없음', p => !mokOf(p), 'mok'], ['nobirth', '생년월일 없음', p => (p.birth || '').length < 10, 'birth'], ['nosex', '성별 없음', p => !p.sex, 'sex'],
    ['nophone', e ? '연락처 없음(가족도)' : '휴대폰 없음', p => !p.phone && (!e || (!famOf(p.hid).some(q => q.phone) && !/\d{3}[-.\s]?\d{4}/.test(p.note || ''))), 'phone'], ['nofaith', '신급 없음', p => !p.faith, 'faith'], ...(e ? [] : [['nodept', '소속 없음', p => !p.dept, 'dept']])];
}
/* 고른 것 { k, v, s } → { t: 제목, ps: 사람들, col: 고칠 칸, grp: 묶는 법, act: 덧붙일 단추 } */
function statPick(q) {
  const act = stAct(), y = String(stY()), sx = p => !q.s || (q.s === '-' ? !p.sex : p.sex === q.s), st = q.s === '-' ? ' · 성별 없음' : q.s ? ` · ${q.s}` : '', byN = a => a.slice().sort((x, z) => ko(x.name, z.name));
  if (q.k === 'all') return { t: '재적 교인' + st, ps: byN(act.filter(sx)) };
  if (q.k === 'house') return { t: '가정(세대주)', ps: byN([...new Set(act.map(p => p.hid))].map(h => { if (!S.sy) return ownerOf(h); const f = act.filter(p => p.hid === h); return f.find(p => p.rel === '세대주') || f[0]; }).filter(p => p && !p.shadow)) };
  if (q.k === 'bap') return { t: '세례교인', ps: byN(act.filter(isBap)), col: 'faith' };
  if (q.k === 'reg') return { t: `${y}년 등록`, ps: byN(DB.people.filter(p => stMine(p) && regYear(p) === y && !isNon(p))), col: 'made' };
  if (q.k === 'gone' && q.v === '-') return { t: '떠난 날이 비어 있는 분', ps: byN(DB.people.filter(p => stMine(p) && GONE.includes(p.status) && !p.statusDate)), col: 'status' };
  if (q.k === 'gone') return { t: `${y}년 ${q.v || '떠난 분'}`, ps: byN(DB.people.filter(p => stMine(p) && GONE.includes(p.status) && (!q.v || p.status === q.v || (q.v === '제적' && p.status === '보관')) && p.statusDate.startsWith(y))), col: 'status' };
  if (q.k === 'todo') { const x = stTodo().find(z => z[0] === q.v); if (!x) return null; return { t: x[1], ps: q.v === 'bday' ? act.filter(x[2]).sort((a, b) => (a.birth.slice(5) < b.birth.slice(5) ? -1 : 1)) : byN(act.filter(x[2])), col: x[3], fix: q.v.startsWith('no') }; }
  if (q.k === 'att') { const d = attDoc(q.v, q.d), v = +q.s, ps = d ? Object.keys(d.m).filter(id => d.m[id] === v).map(bkWho).filter(Boolean) : []; return { t: `${q.v} ${md(q.d)} ${v ? '출석' : '결석'}`, ps: byN(ps), col: 'phone', att: true }; }
  if (!ST_BY[q.k]) return null; const ps = act.filter(p => stKey(q.k, p) === q.v && sx(p));
  return { t: (q.v === ST_NONE ? `${{ mok: S.side === 'e' ? '반' : '목장', age: '나이', office: '직분', faith: '신급', soc: '전도회', dept: '소속' }[q.k]} ${ST_EMPTY[q.k]}` : q.v) + st, ps: byN(ps), col: { mok: 'mok', age: 'birth', office: 'office', faith: 'faith', soc: 'society', dept: 'dept' }[q.k], grp: q.k === 'mok' && S.side !== 'e' ? cellOf : null };
}
function statPanels() {
  const act = stAct(), by = (kind, order) => { const m = new Map(); act.forEach(p => { const k = stKey(kind, p); if (!m.has(k)) m.set(k, { k, m: 0, f: 0, u: 0, n: 0 }); const o = m.get(k); o.n++; o[p.sex === '남' ? 'm' : p.sex === '여' ? 'f' : 'u']++; }); const rk = k => { if (k === ST_NONE) return 1e4; const i = order ? order(k) : 0; return i < 0 ? 999 : i; }; return [...m.values()].sort((a, b) => rk(a.k) - rk(b.k) || ko(a.k, b.k)); };
  const at = L => k => L.indexOf(k), od = bkDepts(), P = (kind, t, rows) => ({ kind, t, rows }), faith = P('faith', '신급별', by('faith', at(DB.lists.faiths)));
  if (S.side === 'e') return [...(od.length > 1 ? [P('dept', '부서별', by('dept', at(od)))] : []), P('mok', '반(목장)별', by('mok', od.length > 1 ? k => { const [d, g] = k.split(' · '), i = clsOf(d).findIndex(x => x.n === g); return od.indexOf(d) * 100 + (i < 0 ? 99 : i); } : k => clsOf(od[0]).findIndex(x => x.n === k))), faith];
  return [P('mok', '목장별', by('mok')), P('age', '나이대별(만 나이)', by('age')), P('office', '직분별', by('office', at(DB.lists.offices))), P('soc', '전도회별', by('soc', at([...new Set([...socNames(), ...socKnown()])]))), faith];
}
/* 교육부의 최근 출석: 부서마다 최근 여덟 주. 카드가 지워진 분은 세지 않는다(출석부 · 이름 목록과 같은 수) */
const statAtt = () => { const ls = lastSunday(), ds = [7, 6, 5, 4, 3, 2, 1, 0].map(i => addDays(ls, -7 * i)); return { ds, rows: bkDepts().map(d => ({ d, v: ds.map(s => { const x = attDoc(d, s); if (!x) return null; const vs = Object.keys(x.m).filter(bkWho).map(id => x.m[id]); return vs.length ? [vs.filter(v => v === 1).length, vs.filter(v => v === 0).length] : null; }) })) }; };
const stOn = (k, v, s, d) => { const q = S.st; return q && q.k === k && (q.v || '') === (v || '') && (q.s || '') === (s || '') && (q.d || '') === (d || '') ? ' on' : ''; };
const stBtn = (cls, k, v, s, html, lab, d) => `<button type="button" class="${cls}${stOn(k, v, s, d)}" data-act="s-pick" data-k="${k}"${v ? ` data-v="${esc(v)}"` : ''}${s ? ` data-s="${s}"` : ''}${d ? ` data-d="${d}"` : ''} aria-label="${esc(lab)}">${html}</button>`;
function renderStats() {
  const ys = snapYears(); if (S.sy && !ys.includes(S.sy)) S.sy = 0; const d = statsData(), y = stY(), goneN = d.gone.reduce((s, x) => s + x[1], 0), e = S.side === 'e'; if (S.st && S.st.side !== S.side) S.st = null;
  const bars = P => { const max = Math.max(1, ...P.rows.map(r => r.n)); return `<div class="stb">${P.rows.map(r => { const nm = r.k === ST_NONE ? ST_EMPTY[P.kind] : r.k, n = (s, v, w) => (v ? stBtn('st-n', P.kind, r.k, s, `${w ? w + ' ' : ''}${v}`, `${nm} ${w} ${v}명`) : `<span class="st-n z">${w ? w + ' ' : ''}0</span>`);
    return `<div class="st-r${r.k === ST_NONE ? ' none' : ''}">${stBtn('st-k', P.kind, r.k, '', `<span>${esc(nm)}</span><i class="bar"><i style="width:${r.m / max * 100}%"></i><i class="f2" style="width:${r.f / max * 100}%"></i><i class="u" style="width:${r.u / max * 100}%"></i></i><b>${r.n}</b>`, `${nm} ${r.n}명 보기`)}${n('남', r.m, '남')}${n('여', r.f, '여')}</div>`; }).join('')}</div>`; };
  const tile = (k, v, t, n, sub) => `<div class="tile">${stBtn('st-t', k, v, '', `<span>${t}</span><b>${n}</b>`, `${t} ${n} 보기`)}<small>${sub || ''}</small></div>`, A = e && bookOn() && !S.sy ? statAtt() : null;
  $('#main').innerHTML = `<div class="page fixed st-page">
    <header class="page-head"><h1>${ME.all ? sideName(S.side) + ' ' : ''}현황</h1>${ys.length ? `<select id="st-y" class="${S.sy ? 'on' : ''}" aria-label="어느 때의 현황"><option value="">지금</option>${ys.map(v => `<option value="${v}"${v === S.sy ? ' selected' : ''}>${v}년 말</option>`).join('')}</select>` : ''}<span class="note">${stWhen()}${ME.all ? ` · 교회 전체 재적 ${d.whole.n}명(장년부 ${d.whole.a} · 교육부 ${d.whole.e}) · ${d.whole.houses}가정` : ''}</span><span class="sp"></span><button class="btn" data-act="s-print">인쇄</button></header>
    <div class="st-wrap"><div class="st-main" id="st-main">
      <div class="tiles">${tile('all', '', '재적 교인', d.n, stBtn('st-n', 'all', '', '남', `남 ${d.m}`, `남 ${d.m}명 보기`) + stBtn('st-n', 'all', '', '여', `여 ${d.f}`, `여 ${d.f}명 보기`))}${tile('house', '', '가정', d.houses)}${tile('bap', '', '세례교인', d.bap, '세례 · 입교')}${tile('reg', '', `${y}년 등록`, d.reg, '떠난 분 포함')}${tile('gone', '', `${y}년 떠난 분`, goneN, d.gone.map(x => (x[1] ? stBtn('st-n', 'gone', x[0], '', `${x[0]} ${x[1]}`, `${x[0]} ${x[1]}명 보기`) : `<span class="st-n z">${x[0]} 0</span>`)).join('') + (d.goneNo ? stBtn('st-n', 'gone', '-', '', `날짜 없음 ${d.goneNo}`, `떠난 날이 비어 있는 ${d.goneNo}명 보기`) : ''))}</div>
      ${S.sy ? '' : `<section class="panel st-todo"><h2>챙길 것</h2><div class="st-chips">${stTodo().map(([k, t, f]) => { const n = stAct().filter(f).length; return n ? stBtn('st-c' + (k.startsWith('no') ? '' : ' i'), 'todo', k, '', `${t} <b>${n}</b>`, `${t} ${n}명 보기`) : `<span class="st-c z">${t} <b>0</b></span>`; }).join('')}</div></section>`}
      ${A ? `<section class="panel st-att"><h2>최근 출석</h2><div class="tw"><table><thead><tr><th></th>${A.ds.map(s => `<th>${md(s)}</th>`).join('')}</tr></thead><tbody>${A.rows.map(r => `<tr><th>${esc(r.d)}</th>${r.v.map((v, i) => `<td>${v ? stBtn('st-n a', 'att', r.d, '1', v[0], `${r.d} ${md(A.ds[i])} 출석 ${v[0]}명 보기`, A.ds[i]) + (v[1] ? stBtn('st-n x', 'att', r.d, '0', '-' + v[1], `${r.d} ${md(A.ds[i])} 결석 ${v[1]}명 보기`, A.ds[i]) : '') : '<span class="st-n z">·</span>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>` : ''}
      <div class="st-ps">${statPanels().map(P => `<section class="panel"><h2>${P.t}</h2>${P.rows.length ? bars(P) : '<p class="hint">재적 교인이 없습니다.</p>'}</section>`).join('')}</div>
    </div><aside class="st-side" id="st-side" aria-live="polite"></aside></div></div>`;
  drawStSide();
}
function drawStSide() {
  const el = $('#st-side'), R = S.st && statPick(S.st); if (!el) return;
  if (!R) { el.innerHTML = '<div class="st-hint"><b>누르면 이름이 나옵니다</b><p>숫자나 막대를 누르면 여기에 그분들의 이름이 나옵니다. 이름을 누르면 카드가 열립니다.</p></div>'; return; }
  const line = p => { const g = isSchool(p) && S.side === 'e' ? [bkDepts().length > 1 ? p.dept : '', mokOf(p)] : [mokOf(p), cellOf(p)], a = stAge(p), q = S.st, x = q.k === 'todo' && q.v === 'bday' ? `${+p.birth.slice(5, 7)}/${+p.birth.slice(8, 10)}${p.lunar ? '(음)' : ''}` : q.k === 'todo' && q.v === 'sick' ? [p.sick, p.sickAt].filter(Boolean).join(' · ') : q.k === 'gone' ? `${p.status} ${p.statusDate}` : q.k === 'bap' || q.k === 'faith' ? p.faith : q.k === 'office' ? p.office : '';
    return `<li>${IDX.person.has(p.id) ? `<button type="button" class="st-p" data-act="r-open" data-hid="${p.hid}" data-mid="${p.id}">` : '<span class="st-p">'}<b>${ripMark(p)}${esc(p.name)}</b><small>${esc([a === '' ? '' : a + '세', ...(q.k === 'mok' ? [] : g)].filter(Boolean).join(' · '))}</small><em>${esc(x || p.phone || '')}</em>${IDX.person.has(p.id) ? '</button>' : '</span>'}</li>`; };
  let body = ''; if (R.grp) { const m = new Map(); R.ps.forEach(p => { const g = R.grp(p) || ''; if (!m.has(g)) m.set(g, []); m.get(g).push(p); }); body = [...m].sort((a, b) => (!a[0] ? 1 : !b[0] ? -1 : ko(a[0], b[0]))).map(([g, ps]) => (m.size > 1 || g ? `<h3>${esc(g || '셀 없음')} <small>${ps.length}</small></h3>` : '') + `<ul>${ps.map(line).join('')}</ul>`).join(''); } else body = `<ul>${R.ps.map(line).join('')}</ul>`;
  const top = el.scrollTop, canList = R.ps.some(p => !p.snap && IDX.person.has(p.id));
  el.innerHTML = `<header><h2>${esc(R.t)} <small>${R.ps.length}명</small></h2><button type="button" class="btn ghost sm" data-act="s-off" aria-label="닫기">✕</button></header><div class="st-do">${R.att ? '<button type="button" class="btn sm" data-act="s-att">출석부 열기</button>' : ''}${canList ? `<button type="button" class="btn sm${R.fix ? ' primary' : ''}" data-act="s-list" data-ed="1">${R.fix ? '빈 칸 채우기' : '명단에서 고치기'}</button><button type="button" class="btn sm" data-act="s-list">명단으로 보기</button>` : ''}</div><div class="st-list">${body || ''}${R.ps.length ? '' : '<p class="hint">해당하는 분이 없습니다.</p>'}</div>`; el.scrollTop = top;
}
Object.assign(ACT, {
  's-pick': el => { const { k, v, s, d } = el.dataset, same = el.classList.contains('on'); S.st = same ? null : { side: S.side, k, v: v || '', s: s || '', d: d || '' }; $$('#st-main .on').forEach(x => x.classList.remove('on')); if (!same) el.classList.add('on'); drawStSide(); if (!same) { $('#st-side').scrollTop = 0; if (innerWidth <= 1000) $('#st-side').scrollIntoView({ block: 'start', behavior: 'smooth' }); } },
  's-off': () => { S.st = null; $$('#st-main .on').forEach(x => x.classList.remove('on')); drawStSide(); if (innerWidth <= 1000) $('#st-main').scrollIntoView({ block: 'start' }); },
  's-att': async () => { const q = S.st; if (!q || !(await guard())) return; const b = bk(); b.dept = q.v; b.wk = q.d; b.ym = q.d.slice(0, 7); b.grp = ''; if (b.mode === 'cls') b.mode = 'week'; S.view = 'att'; render(); },
  /* 그분들만 명단에 모은다: 화면 · 인쇄 · 엑셀 · 한꺼번에 바꾸기가 모두 그분들로. ed = 고치는 상태로 연다 */
  's-list': async el => { const R = S.st && statPick(S.st); if (!R || !(await guard())) return; const ids = new Set(R.ps.filter(p => IDX.person.has(p.id)).map(p => p.id)); setPreset('all'); Object.assign(S.r, { edit: !!el.dataset.ed, hold: el.dataset.ed ? [...ids] : null }); Object.assign(S.r.f, { status: '', ids, idsT: R.t }); S.r.preset = '';
    if (R.col) { const c = S.r.cols.filter(x => x !== R.col), i = c.indexOf('name'); c.splice(i + 1, 0, R.col); if (R.col === 'sick') c.splice(i + 2, 0, 'sickAt'); if (R.col === 'status') c.splice(i + 2, 0, 'statusDate', 'statusNote'); S.r.cols = c; } if (R.t.startsWith('이달 생일')) S.r.sort = ['bday', 1]; S.view = 'roster'; render(); },
  'r-ids-x': () => { setPreset('all'); renderRoster(); },
  's-print': () => printDoc(statsPrintHTML()),
});
document.addEventListener('change', e => { if (e.target.id !== 'st-y') return; S.sy = +e.target.value || 0; S.st = null; renderStats(); const el = $('#st-y'); if (el) el.focus(); });
/* 인쇄: 화면과 같은 묶음을 표로 */
function statsPrintHTML() {
  const d = statsData(), y = stY(), goneN = d.gone.reduce((s, x) => s + x[1], 0), P = statPanels(), A = S.side === 'e' && bookOn() && !S.sy ? statAtt() : null;
  const tbl = p => `<div><h3>${p.t}</h3><table class="plist"><thead><tr><th>구분</th><th>남</th><th>여</th><th>계</th></tr></thead><tbody>${p.rows.map(r => `<tr><td>${esc(r.k === ST_NONE ? ST_EMPTY[p.kind] : r.k)}</td><td>${r.m}</td><td>${r.f}</td><td class="b">${r.n}</td></tr>`).join('')}</tbody></table></div>`;
  const scope = ME.all ? sideName(S.side) : (ME.depts || []).join(' · ') || '';   // 화면 제목과 같은 쪽(15차 발견 423 — 두 쪽 모두 "교세 현황"이던 것)
  return `<section class="pg${S.side === 'e' ? ' pedu' : ''}"><div class="pt n">${esc(DB.church)} ${esc(scope)} 현황</div><div class="pmeta"><span>${stWhen()}${ME.all ? ` · 교회 전체 재적 ${d.whole.n}명` : ''}</span><span>${today()}</span></div>
    <div class="ptiles"><div>재적 교인<b>${d.n}</b>남 ${d.m} · 여 ${d.f}</div><div>가정<b>${d.houses}</b></div><div>세례교인<b>${d.bap}</b></div><div>${y}년 등록<b>${d.reg}</b></div><div>${y}년 떠난 분<b>${goneN}</b></div></div>
    ${A ? `<h3>최근 출석</h3><table class="plist"><thead><tr><th>부서</th>${A.ds.map(s => `<th>${md(s)}</th>`).join('')}</tr></thead><tbody>${A.rows.map(r => `<tr><td>${esc(r.d)}</td>${r.v.map(v => `<td>${v ? v[0] : ''}</td>`).join('')}</tr>`).join('')}</tbody></table>` : ''}<div class="pcols">${P.map(tbl).join('')}</div></section>`;
}
