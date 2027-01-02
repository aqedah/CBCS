'use strict';
/* ---------- 해마다 바뀌는 것: 소속(진급) · 학년 · 목장 · 셀 · 반 ----------
   2026-12-23 교역자: "2026년 12월 현재, 2027년 진급자를 불러와서 반(목장) 편성할 수 있도록 … 2027년 새해가 되면 자동으로 학년, 나이가 바뀌게 …
     현재 교적부에 들어가는 모든 내용(목장, 셀, 반 편성)은 2027년 기준입니다. 2028년에는 목장, 셀, 반 등이 바뀔 수 있습니다."
   · 카드의 목장 · 셀 · 반(p.parish · p.group) = "지금 편성"(uYear의 것). 2026년 12월에 적힌 것은 2027년의 것(UNIT0).
   · 카드의 소속(p.dept) = 오늘의 소속. 새해 첫날 저절로 윗부서로 바뀐다(12월 마지막 주일의 출석 · 보고서는 그때 부서로 남는다).
   · 다음 해의 편성은 p.plan = { '2028': { g 반(셀), p 목장, d 옮길 부서 } }에 미리 적어 두고, 그 해가 되면 카드로 옮긴다. 지난 편성은 p.uh = { '2027': [소속, 목장, 반(셀)] }에 남긴다.
   · p.uy = 소속 · 반을 어느 해까지 맞췄는지(교육부). 비어 있으면 2026년. p.upY · p.upF = 언제 · 어느 부서에서 올라왔는지. p.gAdj · p.gAdjY = 학년을 한 해 늦춤(-1)과 그 첫해
   · 학년과 나이는 적어 두지 않고 태어난 해로 그때그때 셈한다 */
const UNIT0 = 2027;
const uYear = () => Math.max(UNIT0, YEAR()), planOn = () => +today().slice(5, 7) >= 10;   // 다음 해 준비는 10월부터
const clsYears = () => { const u = uYear(), n = YEAR() + 1; return planOn() && n > u ? [u, n] : [u]; };   // 편성할 수 있는 해: 지금 것, 10월부터는 다음 해 것도
const upYear = () => (planOn() || YEAR() < UNIT0 ? YEAR() + 1 : YEAR());   // 진급자 명단의 해: 10~12월은 다음 해에 올라갈 분, 1~9월은 올해 올라온 분
const bornY = p => +(/^((?:19|20)\d{2})/.exec(p.birth || '') || [])[1] || 0;
const schAge = (p, y) => { const b = bornY(p); return b ? y - b + (p.gAdj && y >= +(p.gAdjY || 0) ? +p.gAdj : +(p.gAdjP || 0)) : null; };   // 초1 = 일곱 살 되는 해
const gradeOf = (p, y = YEAR()) => { const a = schAge(p, y); return a == null || a < 7 || a > 18 ? '' : a <= 12 ? `초${a - 6}` : a <= 15 ? `중${a - 12}` : `고${a - 15}`; };
const ageGr = p => { const g = isSchool(p) && !isRip(p) ? gradeOf(p) : ''; return agePText(p) + (g ? ` · ${g}` : ''); };   // 카드의 나이 옆에 학년
const stageOf = (p, y) => { const a = schAge(p, y); if (a == null) return ''; const d = a <= 6 ? '영유치부' : a <= 12 ? '초등부' : a <= 18 ? '중고등부' : y - bornY(p) <= 39 ? '청년부' : ADULT; return DB.lists.depts.includes(d) ? d : ''; };
/* 중3 → 고1: 소속은 중고등부 그대로이지만 진급자 명단에는 "고등부"로 나온다(2027-01-02 교역자: "교육부 진급자 명단에는 중3에서 고1올라가는 명단도 나올 수 있도록") */
const HIGH = '고등부', MH = '중고등부';
const upOrd = d => (d === ADULT ? 9 : d === HIGH ? EDU_ORD.indexOf(MH) + .5 : EDU_ORD.indexOf(d));
const upAble = p => !!p && !p.shadow && p.status === '재적' && isSchool(p) && upOrd(p.dept) >= 0;
/* 학년 맞춤: gAdj = gAdjY년부터의 차이, gAdjP = 그 전까지의 차이(두 해 잇달아 늦춘 분 — 30차 발견 900) */
const adjGet = p => [p.gAdj || '', p.gAdjY || '', p.gAdjP || ''], adjSet = (p, o) => { [p.gAdj, p.gAdjY, p.gAdjP] = [o[0] || '', o[1] || '', o[2] || '']; }, adjAt = (p, y) => (p.gAdj && y >= +(p.gAdjY || 0) ? +p.gAdj : +(p.gAdjP || 0)), adjNew = (p, y, v) => { const was = adjAt(p, y - 1); adjSet(p, v || was ? [String(v), String(y), was ? String(was) : ''] : []); };
/* y년에 옮겨 갈 부서('' = 그대로). 그해에 나이가 부서의 경계를 넘는 분만 — 전부터 나이와 다른 부서에 있던 분(검정고시 · 조기 졸업 …)은 저절로 옮기지 않는다 */
function yrMove(p, y) { if (!upAble(p)) return ''; const pl = (p.plan || {})[y]; if (pl && pl.d) return pl.d === p.dept ? '' : pl.d; const a = stageOf(p, y - 1), b = stageOf(p, y); return a === p.dept && b && b !== a ? b : ''; }
/* 반 이름이 학년이면(5학년 · 초5 · 중1반 …) 다음 해 학년으로. 그 학생의 학년과 맞을 때만 */
function gShift(g, p, y) { const a = gradeOf(p, y - 1), b = gradeOf(p, y), m = /^(초|중|고)?\s?([1-6])(학년)?(반)?$/.exec(String(g || '')); if (!m || !a || !b || (!m[1] && !m[3]) || (m[1] || '초') !== a[0] || m[2] !== a[1]) return g || ''; return `${m[1] || b[0] !== '초' ? b[0] : ''}${b[1]}${m[3] || ''}${m[4] || ''}`; }

/* ── 편성 화면이 보는 해 ── */
const cy = () => { const b = bk(), L = clsYears(); return L.includes(b.clsY) ? b.clsY : L[0]; };
const cuBase = (p, y) => y === uYear() && !(y > YEAR() && yrMove(p, y));   // 카드의 반 칸이 곧 그해의 반인가
function cuAt(p, y) { if (cuBase(p, y)) return p.group || ''; const pl = (p.plan || {})[y]; return pl && pl.g != null ? pl.g : y > YEAR() && yrMove(p, y) ? '' : gShift(p.group, p, y); }
function cuPut(p, y, g) { if (cuBase(p, y)) p.group = g; else p.plan = Object.assign({}, p.plan, { [y]: Object.assign({}, (p.plan || {})[y], { g }) }); }
const cuG = p => cuAt(p, cy()), cuS = (p, g) => cuPut(p, cy(), g);
const cuPs = (dept, y = cy()) => (y > YEAR() ? DB.people.filter(p => !p.shadow && p.status === '재적' && (yrMove(p, y) || p.dept) === dept) : bkPeople(dept));

/* ── 진급자 ── { k: 'go' 올라감 | 'gr' 부서는 그대로, 중3 → 고1 | 'hold' 진급하지 않음 | 'chk' 나이로는 벌써 윗부서(저절로 옮기지 않음), from, to } */
function upOf(p, y = upYear()) {
  if (!p || p.shadow || p.status !== '재적') return null; const t = y > YEAR() ? yrMove(p, y) : p.upY === String(y) && upOrd(p.dept) > upOrd(p.upF) ? p.dept : '';   // 올라왔다가 생년 · 부서를 바로잡아 전 부서로 되돌린 분은 진급자가 아니다(2027-01-02 교역자)
  if (t) return { k: 'go', from: y > YEAR() ? p.dept : p.upF, to: t };
  if (!upAble(p)) return null; if (p.gAdjY === String(y) && p.gAdj && +p.gAdj < +(p.gAdjP || 0)) return { k: 'hold', from: p.dept, to: p.dept === MH && gradeOf(p, y) === '중3' ? HIGH : p.dept }; const s = stageOf(p, y), s0 = stageOf(p, y - 1);
  if (s && s === p.dept && s0 && upOrd(s0) < upOrd(s)) return { k: 'go', from: s0, to: s };   // 그해에 올라갈 나이인데 카드에서 손으로 먼저 윗부서로 바꾼 분(2027-01-02 교역자: "20년생 중에 … 초등부로 수기로 교체했는데 진급자 명단에 안 뜨네요")
  return s && upOrd(s) > upOrd(p.dept) ? { k: 'chk', from: p.dept, to: s } : p.dept === MH && gradeOf(p, y) === '고1' && gradeOf(p, y - 1) === '중3' ? { k: 'gr', from: p.dept, to: HIGH } : null;
}
/* 해마다의 까닭: p.upW = { '2027': { w 사유, m 손으로 넣은 진급(1), o 그전의 [gAdj, gAdjY] } } — 태어난 해만으로는 알 수 없는 조기졸업 · 검정고시 · 월반 · 조기입학 · 유학 …(2026-12-23 교역자) */
const upWhy = (p, y = upYear()) => (p.upW || {})[y] || {}, upWhySet = (p, y, v) => { const o = Object.assign({}, p.upW); if (v && (v.w || v.m || v.h)) o[y] = v; else delete o[y]; if (Object.keys(o).length) p.upW = o; else delete p.upW; };
const upText = p => { const u = upOf(p); return !u ? '' : u.k === 'go' || u.k === 'gr' ? u.to : u.k === 'hold' ? '진급 안 함' : `확인(${u.to} 나이)`; };
const upKey = p => { const u = upOf(p), y = bornY(p); return u ? `${{ go: 0, gr: 0, hold: 1, chk: 2 }[u.k]}${String(Math.round(upOrd(u.to) * 10)).padStart(2, '0')}${9999 - y}${p.name}` : null; };
Object.assign(COLS, { grade: ['학년', p => gradeOf(p)], upTo: ['올라갈 부서', upText], upWhy: ['사유', p => (upOf(p) ? upWhy(p).w || '' : '')], upFr: ['전 부서', p => (upOf(p) || { from: '' }).from], upGr: ['새 학년', p => gradeOf(p, upYear())], upG: ['새 반 · 목장', p => { const u = upOf(p); return u && u.k !== 'chk' ? cuAt(p, upYear()) : ''; }],
  next: ['다음 해 편성', p => { const y = YEAR() + 1, pl = (p.plan || {})[y]; return pl || (upAble(p) && yrMove(p, y)) ? [yrMove(p, y), pl && pl.p, pl && pl.g].filter(Boolean).join(' ') : ''; }] });
Object.assign(COLW, { grade: 56, upTo: 124, upWhy: 104, upFr: 90, upGr: 76, upG: 110, next: 150 });
PRESETS.up = { label: '진급자', cols: ['upTo', 'upGr', 'name', 'upWhy', 'sex', 'birth', 'school', 'upFr', 'mok', 'upG', 'phone', 'head'], f: { up: '1' }, sort: ['upTo', 1] };
/* 단추의 차례(2026-12-23 교역자: "단추는 가장 실용적인 것부터 차례로 두세요"): 늘 보는 명단 → 돌봄 → 직분 · 신급 → 교회를 떠난 분 → 카드 정리 */
const PRESET_ORD = { a: ['all', 'mok', 'addr', 'bday', 'sick', 'pray', 'office', 'soc', 'bap', 'newc', 'house', 'kin', 'out', 'gone', 'left', 'kept', 'todo', 'same'], e: ['all', 'mok', 'up', 'bday', 'addr', 'newc', 'pray', 'bap', 'house', 'kin', 'out', 'left', 'kept', 'todo', 'same'] };   // 교육부에는 환우 · 직분자 · 전도회별 · 이명·소천 단추를 두지 않는다(2026-12-23 교역자)
const upDepts = () => [...EDU_ORD.slice(1), ADULT].filter(d => DB.lists.depts.includes(d)), upTos = () => upDepts().filter(d => ME.all || d !== ADULT).flatMap(d => (d === MH && (ME.all || ME.depts.includes(MH)) ? [d, HIGH] : [d]));   // upTos = 진급자 명단에서 추릴 수 있는 것
Object.assign(ACT, {
  /* 고른 분의 진급을 바꾼다: hold = 진급하지 않음(학년도 한 해 늦춘다), go = 올라가게 */
  'r-up': async el => {
    const y = upYear(), op = el.dataset.op, ps = [...S.r.picked].map(id => IDX.person.get(id)).filter(p => { const u = upOf(p); return u && (op === 'hold' ? u.k === 'go' || u.k === 'gr' : u.k === 'hold' || u.k === 'chk'); }); if (!ps.length) return; const mine = op === 'hold' && ps.every(p => upWhy(p, y).m), bs = ps.map(p => clone(p)), drop = p => { const pl = Object.assign({}, p.plan); delete pl[y]; if (Object.keys(pl).length) p.plan = pl; else delete p.plan; };
    ps.forEach(p => { const u = upOf(p), ahead = y > YEAR();
      const m = upWhy(p, y);
      if (op === 'hold' && m.m) { if (m.b) upBack(p, y); else { drop(p); if (!ahead) { p.dept = u.from; p.group = ''; p.upY = ''; p.upF = ''; } adjSet(p, m.o || []); upWhySet(p, y, null); } }   // 손으로 넣은 분은 넣기 전으로
      else if (op === 'hold' && u.k === 'gr') { upWhySet(p, y, { w: m.w || '', o: adjGet(p), h: {} }); adjNew(p, y, adjAt(p, y) - 1); }   // 중3을 한 해 더: 부서 · 반은 그대로 두고 학년만
      else if (op === 'hold') { const own = ahead && ((p.plan || {})[y] || {}).d, o = adjGet(p), h = ahead ? (p.plan || {})[y] || {} : { g: p.group || '' }, b4 = (p.uh || {})[y - 1]; drop(p); if (!ahead) { p.dept = u.from; p.group = b4 && b4[0] === u.from ? b4[2] || '' : ''; p.upY = ''; p.upF = ''; } if (!own) { upWhySet(p, y, { w: m.w || '', o, h }); adjNew(p, y, adjAt(p, y) - 1); } }   // 짜 둔 반은 기억해 두었다가 "진급하게"로 돌아오면 되살린다(899)
      else if (u.k === 'hold') { const h = m.h; upWhySet(p, y, null); adjSet(p, m.o || []); if (ahead) { if (h && Object.keys(h).length) p.plan = Object.assign({}, p.plan, { [y]: h }); } else { const s = stageOf(p, y); if (s && s !== p.dept) { upMove(p, s, y); if (h && h.g) p.group = h.g; } } }
      else if (ahead) p.plan = Object.assign({}, p.plan, { [y]: { d: u.to } }); else upMove(p, u.to, y);
      touchH(p); });
    const nb = op === 'hold' ? bs.filter(p => upWhy(p, y).m).length : 0; undoPush(mine ? `진급자에서 빼기 ${ps.length}명` : op === 'hold' ? `진급하지 않음 ${ps.length}명` : `진급 ${ps.length}명`, bs); S.r.picked.clear(); reindex(); const done = commit(); drawRoster(); if (await done) toast(mine ? `${ps.length}명을 ${y}년 진급자에서 뺐습니다.` : nb ? `손으로 넣은 ${nb}명은 진급자에서 뺐고, ${ps.length - nb}명은 ${y}년에 올라가지 않습니다(학년도 한 해 늦춥니다).` : op === 'hold' ? `${ps.length}명은 ${y}년에 올라가지 않습니다. 학년도 한 해 늦춥니다.` : `${ps.length}명을 ${y}년 진급자에 넣었습니다.`);
  },
  'r-up-add': () => upAdd(), 'r-up-why': () => upAdd([...S.r.picked].filter(id => upOf(IDX.person.get(id)))),
  'r-up-cls': async () => { if (!(await guard())) return; if (ME.all && S.r.f.upto === ADULT) { setSide('a', true); S.view = 'roster'; setPreset('mok'); render(); if (upYear() > YEAR()) toast(`${upYear()}년에 장년부로 오는 분은 새해부터 이 명단에 나옵니다.`, '', 6000); return; } const b = bk(), t = S.r.f.upto === HIGH ? MH : S.r.f.upto, ds = bkDepts(), y = upYear(), n = d => cuPs(d, y).filter(p => (upOf(p, y) || {}).k === 'go').length; if (S.side !== 'e') setSide('e', true); b.dept = t && ds.includes(t) ? t : ds.find(d => d !== ds[0] && n(d)) || ds[0]; b.mode = 'cls'; b.clsY = y; b.pick.clear(); S.view = 'att'; render(); },
  'b-cl-year': el => { const b = bk(); b.clsY = +el.dataset.y; b.pick.clear(); attUndoOff(); drawCls(); },
});
/* 진급자에 손으로 더하기 · 사유 적기. ids를 주면 고른 분들의 사유만 적는다 */
const UP_WHY = ['조기졸업', '검정고시', '월반', '조기입학'], UP_AGE = { 초등부: 7, 중고등부: 13, 청년부: 19 };
function upAdd(ids) {
  const y = upYear(), ahead = y > YEAR(), only = !!ids; if (only && !ids.length) return; let sel = null, busy = false; const one = only && ids.length === 1 ? IDX.person.get(ids[0]) : null;
  openModal(`<h2>${only ? `사유 적기 — ${one ? esc(one.name) : ids.length + '명'}` : `${y}년 진급자 더하기`}</h2>
    ${only ? '' : '<input id="ua-q" class="search" autocomplete="off" placeholder="학생 이름" aria-label="학생 이름"><div class="ua-list" id="ua-list"></div><label class="ua-r"><b>올라갈 부서</b><select id="ua-to" disabled><option value="">학생을 먼저 고르세요</option></select></label>'}
    <div class="ua-r"><b>사유</b><input id="ua-w" maxlength="30" autocomplete="off" placeholder="직접 적어도 됩니다" aria-label="사유" value="${esc(one ? upWhy(one, y).w || '' : '')}"></div><div class="ua-c">${(only ? [...UP_WHY, '유학', '유급'] : UP_WHY).map(w => `<button type="button" class="btn sm" data-w="${w}">${w}</button>`).join('')}</div>
    <div class="modal-btns"><button type="button" class="btn primary" id="ua-ok"${only ? '' : ' disabled'}>${only ? '적기' : '진급자에 넣기'}</button><button type="button" class="btn ghost" id="ua-no">취소</button></div>`);
  const m = $('#modal .modal'), q = $('#ua-q'), w = $('#ua-w'); m.classList.add('ua');
  const list = () => { const mt = matcher(q.value), L = mt ? DB.people.filter(p => upAble(p) && upOrd(p.dept) < upOrd(ADULT) && mt.p(p)).sort((a, b) => ko(a.name, b.name)).slice(0, 30) : []; $('#ua-list').innerHTML = L.map(p => { const u = upOf(p, y); return `<button type="button" class="li${p.id === sel ? ' on' : ''}" data-p="${p.id}"><span><b>${esc(p.name)}</b><i>${esc([p.birth, gradeOf(p)].filter(Boolean).join(' · '))}</i></span><span class="sub">${esc([p.dept, p.group, p.school, `${houseName(p.hid)} 가정`].filter(Boolean).join(' · '))}</span>${u && u.k === 'go' ? `<span class="cnt">이미 ${esc(u.to)}로</span>` : ''}</button>`; }).join('') || `<p class="sc-msg">${q.value.trim() ? '교육부 재적 학생 가운데 없습니다.' : '이름을 적으면 나옵니다.'}</p>`; };
  const pick = id => { sel = id; const p = IDX.person.get(id), ds = upDepts().filter(d => upOrd(d) > upOrd(p.dept)), u = upOf(p, y), t = $('#ua-to'); t.innerHTML = ds.map(d => `<option${u && u.k !== 'hold' && u.to === d ? ' selected' : ''}>${d}</option>`).join(''); t.disabled = !ds.length; $('#ua-ok').disabled = !ds.length; w.value = upWhy(p, y).w || ''; list(); };
  if (q) { q.oninput = () => { sel = null; $('#ua-to').innerHTML = '<option value="">학생을 먼저 고르세요</option>'; $('#ua-to').disabled = $('#ua-ok').disabled = true; list(); }; q.onkeydown = e => { if (e.key !== 'Enter' || e.isComposing) return; e.preventDefault(); const L = $$('#ua-list [data-p]'); if (L.length === 1) { pick(L[0].dataset.p); w.focus(); } }; list(); q.focus(); } else w.focus();
  w.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (!$('#ua-ok').disabled) $('#ua-ok').click(); } };
  m.addEventListener('click', async e => { const b = e.target.closest('button'); if (!b || b.disabled || busy) return; if (b.dataset.w) { w.value = b.dataset.w; return w.focus(); } if (b.dataset.p) { pick(b.dataset.p); return w.focus(); } if (b.id === 'ua-no') return closeModal(null); if (b.id !== 'ua-ok') return;
    busy = true; const why = w.value.trim(), to = only ? '' : $('#ua-to').value, ps = (only ? ids : [sel]).map(id => IDX.person.get(id)).filter(p => p && !p.shadow && (only || upAble(p))); closeModal(null); if (!ps.length || !S.r) return; const bs = ps.map(p => clone(p));
    ps.forEach(p => { const m0 = upWhy(p, y); if (only) upWhySet(p, y, Object.assign({}, m0, { w: why })); else upPut(p, to, y, why); touchH(p); });
    const nm = only ? `${ps.length}명` : ps[0].name; undoPush(only ? `진급 사유 ${nm}` : `진급자 더하기 ${nm}`, bs); if (!only && S.r.f.upto && S.r.f.upto !== to) S.r.f.upto = ''; S.r.picked.clear(); reindex(); const done = commit(); drawRoster(); if (await done) toast(only ? '사유를 적었습니다.' : `${nm} 학생을 ${y}년 ${to} 진급자에 넣었습니다.${ahead ? ' 새해에 저절로 옮겨집니다.' : ''}`); });
}
/* 나이로는 아직인 분을 올린다. 학년도 새 부서의 첫 학년에 맞춘다(초등부 초1 · 중고등부 중1 · 청년부는 학년 없음) — 그 뒤로는 한 해씩 저절로 */
function upPut(p, to, y, why) {
  const u = upOf(p, y), ahead = y > YEAR(); if (u && u.k === 'go' && u.to === to) return upWhySet(p, y, Object.assign({}, upWhy(p, y), { w: why }));
  const m = upWhy(p, y), v = { w: why, m: 1, o: m.m || m.h ? m.o || [] : adjGet(p), b: m.b || upSnap(p, y) }, a = UP_AGE[to], b = bornY(p); adjSet(p, v.o);
  if (a && b && schAge(p, y) < a) adjNew(p, y, a - (y - b));
  if (ahead) p.plan = Object.assign({}, p.plan, { [y]: { d: to } }); else { const f0 = m.m ? p.upF : ''; upMove(p, to, y); if (f0) p.upF = f0; } upWhySet(p, y, v);
}
/* 손으로 넣기 직전의 모습을 통째로 적어 두었다가(p.upW[해].b) 빼면 그대로 돌린다: 짜 둔 반 · 진급하지 않음과 그 사유 · 학년 · 목장까지(31차 발견 914). 부서를 다시 골라도 처음의 것을 지킨다 */
const upSnap = (p, y) => { const w = (p.upW || {})[y]; return { a: y > YEAR() ? 1 : 0, l: clone((p.plan || {})[y] || null), w: w ? clone(w) : null, j: adjGet(p), d: p.dept || '', g: p.group || '', p: p.parish || '', y: p.upY || '', f: p.upF || '' }; };
function upBack(p, y) {
  const b = upWhy(p, y).b, pl = Object.assign({}, p.plan); if (b.a && y <= YEAR()) { p.dept = p.upF || b.d; p.group = (b.l && b.l.g != null ? b.l.g : gShift(b.g, Object.assign({}, p, { gAdj: b.j[0], gAdjY: b.j[1], gAdjP: b.j[2] }), y)) || ''; p.parish = (b.l && b.l.p) || b.p; p.upY = ''; p.upF = ''; }   // 지난해에 미리 넣어 새해에 옮겨진 분
  else if (y > YEAR()) { delete pl[y]; if (b.l) pl[y] = clone(b.l); if (Object.keys(pl).length) p.plan = pl; else delete p.plan; } else { p.dept = b.d; p.group = b.g; p.parish = b.p; p.upY = b.y; p.upF = b.f; }
  adjSet(p, b.j); upWhySet(p, y, b.w);
}
const upMove = (p, to, y) => { p.upY = String(y); p.upF = p.dept; p.dept = to; p.group = ''; p.parish = ''; };

/* ───────── 그해 연말의 모습(2026-12-24 교역자: "2028년에는 7목장 1셀이 되었다면 이전 기록을 열람할 수 있습니까? … 현황탭 역시 과거 기록을 볼 수 있습니까?") ─────────
   해가 바뀌어 처음 들어온 분의 화면이, 새해로 넘기기 **전에** 부서마다 한 장씩 남긴다: DB.reports의 { id: 'snap|부서|해', kind: 'snap', dept, y, at 남긴 날, ps: [[번호, 가정, 이름, 성별, 생년월일, 음력, 소속, 목장, 반 · 셀, 관계, 직분, 신급, 전도회], …] }.
   한 번 남긴 것은 고치지 않는다(카드를 나중에 고쳐도 그해의 모습은 그대로). 장년부 것은 부서 계정이 읽을 수 없다(보고서와 같은 규칙) */
const SNAP = ['id', 'hid', 'name', 'sex', 'birth', 'lunar', 'dept', 'parish', 'group', 'rel', 'office', 'faith', 'society'];
function snapRows(ps, dept, y) {
  const out = []; ps.forEach(p => { if (p.shadow || p.status !== '재적') return; const u = (p.uh || {})[y], d = u ? u[0] : p.dept || '', q = u ? Object.assign({}, p, { dept: d, parish: u[1], group: u[2] }) : p; if ((d && d !== ADULT ? d : ADULT) === dept) out.push(SNAP.map(k => (k === 'lunar' ? (p.lunar ? 1 : 0) : String(q[k] || '')))); }); return out;
}
const snapRec = (dept, y, ps, at) => ({ id: `snap|${dept}|${y}`, kind: 'snap', dept, y, at: at || today(), ps });
const snaps = y => (DB.reports || []).filter(r => r.kind === 'snap' && (!y || +r.y === +y) && Array.isArray(r.ps)), snapYears = () => [...new Set(snaps().map(r => +r.y))].sort((a, b) => b - a);
const SNC = new WeakMap(), snapOf = r => { if (!SNC.has(r)) SNC.set(r, r.ps.map(a => { const o = Object.assign(P0(), { snap: +r.y, status: '재적' }); SNAP.forEach((k, i) => { o[k] = k === 'lunar' ? !!a[i] : String(a[i] || ''); }); return o; })); return SNC.get(r); };   // 그해의 사람들(보기만 한다)
const snapPs = y => { const seen = new Set(); return snaps(y).flatMap(snapOf).filter(p => !seen.has(p.id) && seen.add(p.id)); };
async function snapYear(y) {   // 돌려주는 것: 남겼거나 남길 것이 없으면 true
  if (y < UNIT0 || (snaps(y).length && +today().slice(5, 7) > 1)) return true; const have = new Set(snaps(y).map(r => r.dept)), L = (ME.all ? [ADULT, ...DB.lists.depts.filter(d => d !== ADULT)] : ME.depts).filter(d => d && !have.has(d)).map(d => snapRec(d, y, snapRows(DB.people, d, y))); if (!L.length) return true;
  if (DEMO) { DB.reports = [...DB.reports, ...L]; return commit(); }
  try { await Store.snapPut(L); return true; } catch (e) { toast('지난해의 모습을 남기지 못했습니다. 잠시 뒤 저절로 다시 합니다. ' + Store.why(e), 'bad'); return false; }
}
/* 카드의 "지난 소속": 해마다 연말의 소속 · 목장 · 셀(반). 새해에 바뀐 분은 카드에도 적혀 있다(p.uh) */
function pastUnits(p) {
  const m = new Map(Object.entries(p.uh || {}).map(([y, u]) => [+y, u])); snaps().forEach(r => { if (!m.has(+r.y)) { const q = snapOf(r).find(x => x.id === p.id); if (q) m.set(+r.y, [q.dept, q.parish, q.group]); } });
  return [...m].filter(([y]) => y < YEAR()).sort((a, b) => b[0] - a[0]).map(([y, u]) => [y, u.filter(Boolean).join(' ')]).filter(x => x[1]);
}
const pastHTML = p => { const L = pastUnits(p); return L.length ? `<div class="pastu"><b>지난 소속</b>${L.map(([y, t]) => `<span>${y}년 ${esc(t)}</span>`).join('')}</div>` : ''; };

/* ───────── 새해: 소속 · 반을 그해의 것으로 ─────────
   그해에 처음 들어온 분의 화면이 한 번 한다(부서만 보는 분은 자기 부서 분만). 카드마다 어느 해까지 했는지(p.uy) 적으므로 두 번 하거나 두 분이 함께 들어와도 같다.
   이 컴퓨터의 날짜가 틀렸을 수 있어 서버의 시각도 그해인지 먼저 본다 */
const ROLL = { y: 0, busy: false };
function rollOne(p, y) {   // y-1년의 모습 → y년의 모습. 돌려주는 것: 'up' | 'ch' | ''
  const to = yrMove(p, y), pl = (p.plan || {})[y], old = [p.dept || '', p.parish || '', p.group || ''], ed = upAble(p), g0 = gradeOf(p, y - 1), g1 = gradeOf(p, y);
  if (to) { upMove(p, to, y); if (pl) { p.group = pl.g || ''; if (pl.p) p.parish = pl.p; } }
  else if (pl && y > UNIT0) { if (pl.g != null) p.group = pl.g; else if (ed) p.group = gShift(p.group, p, y); if (pl.p != null) p.parish = pl.p; }
  else if (ed && y > UNIT0) p.group = gShift(p.group, p, y);
  if (ed && g0 && g1 && g0[0] === g1[0]) p.school = String(p.school || '').replace(/([1-6])(\s*학년)/, (m, n, t) => (n === g0[1] ? g1[1] + t : m));   // "한빛초 4학년"처럼 학교 칸에 적은 학년도
  if (p.plan) { const q = {}; Object.keys(p.plan).forEach(k => { if (+k > y) q[k] = p.plan[k]; }); if (Object.keys(q).length) p.plan = q; else delete p.plan; }
  const ch = old.join('|') !== [p.dept || '', p.parish || '', p.group || ''].join('|'); if (ch) p.uh = Object.assign({}, p.uh, { [y - 1]: old }); return to ? 'up' : ch ? 'ch' : '';
}
/* 한 분을 Y년까지. 돌려주는 것: { n 고칠 것이 있는가, up 윗부서로 갔는가, ch 자리가 바뀌었는가 } */
function rollP(p, Y) {
  const out = { n: 0, up: 0, ch: 0 }; if (p.shadow) return out; const ed = isSchool(p), had = Object.keys(p.plan || {}).some(k => +k <= Y); if (!ed && !had) return out; let up = false, ch = false;
    for (let y = ed ? +(p.uy || UNIT0 - 1) + 1 : UNIT0; y <= Y; y++) { if (!isSchool(p) && !((p.plan || {})[y])) continue; const r = rollOne(p, y); up = up || r === 'up'; ch = ch || !!r; }
    if (ed && +(p.uy || 0) < Y) { p.uy = String(Y); out.n++; } else if (ch) out.n++; out.ch = ch ? 1 : 0; out.up = up ? 1 : 0; return out;
}
function clsRoll(L, dept, Y) {   // 편성 기록들(L) → Y년의 것으로. 돌려주는 것: { L, n 바뀐 해의 수 }
  const at = y => L.find(r => r.kind === 'clsY' && r.dept === dept && +r.y === y && !r.past), cur = () => L.find(r => r.kind === 'cls' && r.dept === dept), c0 = cur(); let n = 0;
  for (let y = c0 ? +(c0.y || UNIT0) + 1 : UNIT0 + 1; y <= Y; y++) { const c = cur(), nx = at(y); if (!c && !nx) continue; L = L.filter(r => r !== c && r !== nx); if (c) L.push(Object.assign({}, c, { id: `cls|${dept}|${y - 1}`, kind: 'clsY', y: y - 1, past: 1 })); L.push(Object.assign({}, nx || c, { id: `cls|${dept}`, kind: 'cls', y, gs: (nx || c).gs })); n++; }
  return { L, n };
}
function rollAll(ids) {   // ids를 주면 바뀐 분의 번호를 담는다
  const Y = YEAR(), out = { up: 0, n: 0 }; if (Y < UNIT0) return out;
  DB.people.forEach(p => { const r = rollP(p, Y); if (r.ch) touchH(p); out.n += r.n; out.up += r.up; if (r.n && ids) ids.push(p.id); });
  /* 반의 차례 · 담임 · 리더: 지난 것은 해를 붙여 남기고, 미리 짜 둔 것이 있으면 그것으로 */
  [...new Set(DB.reports.filter(r => r.kind === 'cls' || r.kind === 'clsY').map(r => r.dept))].forEach(dept => { if (!ME.all && !ME.depts.includes(dept)) return; const r = clsRoll(DB.reports, dept, Y); DB.reports = r.L; out.n += r.n; });
  return out;
}
async function yearSure() { if (DEMO) return true;   // 서버의 시각(우리나라 시각으로)과 같은 해일 때만 — 앞서도 뒤처져도 하지 않는다(898)
  try { const r = await fetch('index.html', { method: 'HEAD', cache: 'no-store' }), d = Date.parse(r.headers.get('date') || ''); return new Date(d + 9 * 36e5).getUTCFullYear() === YEAR(); } catch (e) { return false; } }
async function yearRoll() {
  const Y = YEAR(); if (Y < UNIT0 || ROLL.y === Y || ROLL.busy || !DB || S.editing || $('#app').hidden || (S.view === 'rep' && S.bk && repCur().ed)) return; ROLL.busy = true;
  try { if (!(await yearSure()) || S.editing || $('#app').hidden || !DB.people.length) return; if (!(await snapYear(Y - 1)) || S.editing) return; let r; if (DEMO) { r = rollAll(); if (r.n) { reindex(); if (!(await commit())) return; } }
    else {   /* 서버: 화면의 자료로 셈만 해 보고(되돌려 둔다), 올릴 때는 한 분 한 분 그 순간의 카드를 읽어 아직 올해로 넘기지 않은 분만 넘긴다 — 두 분이 함께 들어와도, 늦게 도착해도 그 사이 고친 반을 되돌리지 않는다(896). 실패하면 아무것도 바뀌지 않아 다음에 다시 한다(897) */
      const P0s = DB.people, R0s = DB.reports, H0s = DB.houses, ids = [], old = new Map(R0s.map(x => [x.id, JSON.stringify(x)])); DB.people = clone(P0s); DB.reports = clone(R0s); DB.houses = clone(H0s); let reps, hs;
      try { reindex(); r = rollAll(ids); reindex(); reps = DB.reports.filter(x => old.get(x.id) !== JSON.stringify(x)); hs = new Map(ids.map(id => IDX.person.get(id).hid).map(h => [h, houseDoc(h)])); } finally { DB.people = P0s; DB.reports = R0s; DB.houses = H0s; reindex(); }
      if (r.n) { try { r.up = await Store.yearPut(Y, ids, hs, reps); } catch (e) { toast('새해로 넘기지 못했습니다. 잠시 뒤 저절로 다시 합니다. ' + Store.why(e), 'bad'); return; } }
    } ROLL.y = Y; if (r.n) { if (S.r) S.r.hold = null; if (S.view === 'card' || S.view === 'att') render(); else refreshView(); } if (r.up) toast(`${Y}년이 되어 ${r.up}명을 윗부서로 ${ME.all ? '옮겼습니다. 명단 → 진급자에서 볼 수 있습니다.' : '보냈습니다. 그 아이들은 이제 받는 부서에서 봅니다.'}`, '', 9000); } finally { ROLL.busy = false; }
}
/* 새해 뒤에 만든 교육부 카드에는 그해를 적어 둔다(이미 그해의 소속으로 적은 것이다) */
const yearStamp = () => { if (ROLL.y === YEAR()) DB.people.forEach(p => { if (!p.uy && !p.shadow && isSchool(p)) p.uy = String(YEAR()); }); };
document.addEventListener('visibilitychange', () => { if (!document.hidden) yearRoll(); }); setInterval(() => yearRoll(), 6e5);   // 켜 둔 채 해를 넘긴 창
