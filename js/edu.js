'use strict';
/* ---------- 교육부 계정과 전체 계정 사이 (2026-12-31 교역자 · 실무자의 피드백) ----------
   부서 계정은 자기 부서의 카드만 받는다. 그래서 ① 부모 · 다른 부서 형제가 아이에게 누구인지(아버지 · 어머니 · 형 · 동생) ② 새로 적는 아이가 이미 다른 부서에 있는지를 알 수 없었다.
   전체 계정이 부서마다 "길잡이" 한 장을 서버에 둔다: photos/dir~{부서} = { bk: 1, k: 'dir', dept, json }
     t: { 아이: { 가족: [호칭, 적힌 관계의 짝] } } — 이름은 없다(번호만)
     h: { 이름 + 생년월일을 섞은 값: [지금 부서, 새해에 이 부서로 오면 1] } — 이름 · 생년월일을 그대로 적지 않는다
   사진과 같은 자리라 "부서 계정은 자기 부서 것만 읽는다"는 규칙이 이미 걸려 있다(규칙을 새로 올리지 않아도 된다) */
const dirKey = p => { const s = String(p.name || '').replace(/\s/g, '') + '|' + (p.birth || '') + '|' + (p.lunar ? 1 : 0); let a = 0xdeadbeef, b = 0x41c6ce57; for (let r = 0; r < 64; r++) for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36); };
const dirSig = (p, q) => (p.rel || '') + '|' + (q.rel || '');
function dirMake(D) {
  const t = {}, h = {}, y = YEAR();
  DB.people.filter(p => p.dept === D && !p.shadow).sort((a, b) => (a.id < b.id ? -1 : 1)).forEach(p => { const m = ownTerms(p), o = {}; famOf(p.hid).forEach(q => { const w = q !== p && q.dept !== D && m.get(q.id); if (w) o[q.id] = [w, dirSig(p, q)]; }); if (Object.keys(o).length) t[p.id] = o; });
  DB.people.filter(q => q.dept !== D && q.name && (q.birth || '').length === 10 && (isSchool(q) || y - +q.birth.slice(0, 4) <= 40)).sort((a, b) => (a.id < b.id ? -1 : 1)).forEach(q => { h[dirKey(q)] = [q.dept || '', yrMove(q, y + 1) === D ? 1 : 0]; });
  return { t, h };
}
/* 부서 계정: 가족사항의 관계 칸. 길잡이가 있으면 전체 계정이 보는 호칭 그대로, 없으면 "부모" · "형제자매"까지만 — 세대주 기준의 말(세대주 · 배우자 · 아들)을 아이의 카드에 그대로 보이지 않는다 */
function dirTerms(p, m) {
  const T = ((DB.dir || {})[p.dept] || {}).t || {}, o = T[p.id] || {};
  const vague = w => /촌쯤/.test(w || ''), kids = q => isKid(p.rel) && isKid(q.rel);   // "2촌쯤?"은 쓰지 않는다: 같은 집의 아들 · 딸끼리는 형제자매
  famOf(p.hid).forEach(q => { if (q === p) return; if (vague(m.get(q.id)) && kids(q)) m.set(q.id, '형제자매'); if (!q.shadow) return; const x = o[q.id]; if (x && x[1] === dirSig(p, q) && !(vague(x[0]) && kids(q))) return void m.set(q.id, x[0]); const w = m.get(q.id); if (w) return void m.set(q.id, w.replace(/\?+$/, ''));
    if (isKid(p.rel) && (q.rel === '세대주' || REL_SPOUSE.includes(q.rel))) m.set(q.id, '부모'); else if (kids(q)) m.set(q.id, '형제자매'); });
}

let DIR_T = 0;
function dirSoon() { clearTimeout(DIR_T); if (DEMO || !ME.all || !Store.dirPut) return; DIR_T = setTimeout(() => { if (ME.all && !$('#app').hidden) Store.dirPut().catch(() => { /* 다음 저장 때 다시 */ }); }, 4000); }

/* 새로 적는 아이가 이미 있다(다른 부서 · 이 집 가족사항의 요약): 저장을 멈추고 어느 부서인지만 알린다. 돌려주는 것: 멈췄으면 true */
async function dirStop(d, ps) {
  const H = Object.assign({}, ...ME.depts.map(D => ((DB.dir || {})[D] || {}).h || {})), nm = p => String(p.name || '').replace(/\s/g, ''); d.dirOK = d.dirOK || {};
  for (const p of ps) { const sg = nm(p) + '|' + (p.birth || ''); if (!p.name || d.dirOK[p.id] === sg) continue;
    const sib = d.fam.find(q => q.shadow && nm(q) === nm(p)), x0 = (p.birth || '').length === 10 ? H[dirKey(p)] : null, x = x0 && !ME.depts.includes(x0[0]) ? x0 : null; if (!sib && !x) continue;
    const at = x ? x[0] : sib.dept, up = !!x && !!x[1], whr = at ? `<b>${esc(at)}</b>에` : '교적부에';
    const a = await ask('이미 카드가 있는 분입니다', `<p><b>${esc(p.name)}</b>${p.birth ? `(${esc(p.birth)})` : ''}님은 이미 ${whr} 있습니다.${up ? ` 새해가 되면 <b>${esc(p.dept || ME.depts[0])}</b>로 저절로 올라옵니다.` : ''}</p><p>${up ? '새로 만들지 마시고, 올라온 뒤에 고쳐 주세요.' : '새로 만들면 카드가 두 장이 됩니다. 요청을 보내면 전체 계정에서 확인하고 옮겨 드립니다.'}</p>`,
      [...(up ? [{ label: '확인', cls: 'primary', val: null }] : [{ label: `${p.dept || ME.depts[0]}로 옮겨 달라고 요청`, cls: 'primary', val: 'req' }]), { label: '다른 사람입니다 — 새로 저장', val: 'new' }, ...(up ? [] : [{ label: '취소', cls: 'ghost', val: null }])]);
    if (a === 'new') { d.dirOK[p.id] = sg; continue; }
    if (a === 'req' && await reqSend({ nm: p.name, bd: p.birth || '', pid: sib && !x ? sib.id : '', f: { dept: p.dept || ME.depts[0] }, memo: '' }, true)) { if (d === S.draft && d.isNew && d.fam.filter(q => !q.shadow && !blankPerson(q)).length < 2) { S.editing = false; S.dirty = false; S.draft = null; render(); } toast('요청을 보냈습니다. 전체 계정에서 확인하면 이 부서로 옮겨집니다.', '', 7000); }
    return true; }
  return false;
}

/* ---------- 수정 요청 ----------
   DB.reports의 { id: 'req|…', kind: 'req', dept, pid 누구(카드 번호, 모르면 ''), nm, bd, from 적은 카드의 이름, f: { 칸: 값 }, rel, memo, by, at, st: '' | 'done' | 'no', dby, dat } — 서버에서는 보고서와 같은 자리라 부서 계정은 자기 부서 것만 읽고 쓴다 */
const REQ_F = [['name', '이름'], ['sex', '성별'], ['birth', '생년월일'], ['phone', '휴대폰'], ['faith', '신급'], ['office', '직분'], ['dept', '소속']];
const reqAll = () => (DB.reports || []).filter(r => r.kind === 'req').sort((a, b) => (a.at < b.at ? 1 : -1)), reqNew = () => reqAll().filter(r => !r.st);
async function reqSend(o, quiet) {
  const r = Object.assign({ id: 'req|' + uid(), kind: 'req', dept: (o.f && ME.depts.includes(o.f.dept) && o.f.dept) || (IDX.person.get(S.mid) || {}).dept || ME.depts[0], pid: '', nm: '', bd: '', from: '', f: {}, rel: '', memo: '', by: ME.name || ME.label || '', at: nowISO(), st: '' }, o);
  DB.reports = [...DB.reports, r]; const ok = await commit(); if (!ok) DB.reports = DB.reports.filter(x => x.id !== r.id); else if (!quiet) toast('요청을 보냈습니다. 전체 계정에서 확인하면 반영됩니다.', '', 6000); return ok;
}
const reqWhat = r => [...REQ_F.filter(([k]) => r.f && r.f[k]).map(([k, l]) => `${l} ${r.f[k]}`), r.rel && `관계 ${r.rel}`, r.memo].filter(Boolean).join(' · ');
Object.assign(ACT, {
  'req-new': async () => {
    const me = IDX.person.get(S.mid); if (!me) return; const tm = ownTerms(me), F = famOf(me.hid).filter(q => q !== me), old = reqAll().filter(r => r.card === me.id).slice(0, 5);
    const ST = r => (r.st === 'done' ? '반영됨' : r.st === 'no' ? '반영하지 않음' : '기다리는 중');
    const go = ask('수정 요청', `<p class="hint">바꿀 칸만 적어 주세요. 전체 계정에서 확인하고 반영합니다.</p><div class="rq">
      <label>누구<select id="rq-who"><option value="${me.id}">${esc(me.name)} (이 카드)</option>${F.map(q => `<option value="${q.id}">${esc(q.name)}${tm.get(q.id) ? ` (${esc(tm.get(q.id))})` : ''}</option>`).join('')}<option value="+">가족사항에 없는 가족</option></select></label>
      <label id="rq-relw" class="off">${esc(me.name)}의<input id="rq-rel" placeholder="아버지 · 어머니 · 동생" autocomplete="off"></label>
      ${REQ_F.map(([k, l]) => `<label data-rq="${k}">${l}${k === 'sex' ? '<select id="rq-sex"><option></option><option>남</option><option>여</option></select>' : k === 'dept' ? `<select id="rq-dept"><option></option>${DB.lists.depts.map(d => `<option>${esc(d)}</option>`).join('')}</select>` : `<input id="rq-${k}" autocomplete="off">`}</label>`).join('')}
      <label class="w">그 밖에<textarea id="rq-memo" rows="2" placeholder="예: 이 아이 카드가 두 장입니다"></textarea></label></div>
      ${old.length ? `<div class="rq-old"><b>보낸 요청</b><ul>${old.map(r => `<li>${esc(r.nm)} — ${esc(reqWhat(r))} <span class="tag${r.st ? '' : ' warn'}">${ST(r)}</span></li>`).join('')}</ul></div>` : ''}`,
      [{ label: '보내기', cls: 'primary', val: () => { const v = k => String($('#rq-' + k).value || '').trim(), w = v('who'), f = {}; REQ_F.forEach(([k]) => { if (v(k)) f[k] = v(k); });
        if (w === '+' && (!f.name || !v('rel'))) { toast('이름과 관계를 적어 주세요.', 'bad'); return STAY; } if (!Object.keys(f).length && !v('memo')) { toast('바꿀 것을 적어 주세요.', 'bad'); return STAY; }
        if (f.birth) { const b = normDate(f.birth.replace(/[(（]?\s*(음력|양력|음|양)\s*[)）]?/g, '').trim()); if (!/^(18|19|20)\d{2}(-\d{2}(-\d{2})?)?$/.test(b) || badDate(b)) { toast('생년월일을 2015-03-12처럼 적어 주세요.', 'bad'); return STAY; } }
        return { w, f, rel: w === '+' ? v('rel') : '', memo: v('memo') }; } }, { label: '닫기', cls: 'ghost', val: null }], 'fit');
    const who = () => { const n = $('#rq-who').value === '+'; $('#rq-relw').classList.toggle('off', !n); }; $('#rq-who').onchange = who; who();
    const a = await go; if (!a) return; const q = a.w === '+' ? null : F.find(x => x.id === a.w) || me; await reqSend({ card: me.id, from: me.name, pid: q ? q.id : '', nm: q ? q.name : a.f.name, bd: q ? q.birth || '' : a.f.birth || '', f: a.f, rel: a.rel, memo: a.memo });
  },
  /* 전체 계정: 반영 · 카드 열기 · 끝냄 */
  'req-ok': async el => {
    const r = DB.reports.find(x => x.id === el.dataset.id), p = r && reqWho(r); if (!r || r.st || !p) return; const b = clone(p), notes = [];
    for (const [k, l] of REQ_F) { const v = r.f && r.f[k]; if (!v) continue; const res = setCell(p, k, v); if (res.bad) { Object.keys(p).forEach(x => { delete p[x]; }); Object.assign(p, b); return toast(`${l}: ${res.bad} 반영하지 않았습니다.`, 'bad', 7000); } if (res.note) notes.push(res.note); }
    touchH(p); reindex(); undoPush(`${b.name} 수정 요청`, [b]); await reqEnd(r, 'done', `${p.name}님에게 반영했습니다.${r.rel || r.memo ? ' "' + [r.rel, r.memo].filter(Boolean).join(' · ') + '"은(는) 카드에서 직접 고쳐 주세요.' : ''} ${notes.join(' ')}`.trim());
  },
  'req-open': el => { const r = DB.reports.find(x => x.id === el.dataset.id), p = r && (IDX.person.get(r.card) || reqWho(r)); if (p) openHouse(p.hid, p.id); else toast('카드를 찾지 못했습니다. 이름으로 찾아 주세요.', 'bad'); },
  'req-done': el => { const r = DB.reports.find(x => x.id === el.dataset.id); if (r) reqEnd(r, 'done', '끝낸 것으로 적었습니다.'); },
  'req-no': el => { const r = DB.reports.find(x => x.id === el.dataset.id); if (r) reqEnd(r, 'no', '반영하지 않은 것으로 적었습니다.'); },
  'age-go': async () => {
    const L = $$('#pv-age [data-age]').filter(c => c.checked).map(c => [IDX.person.get(c.dataset.age), $(`#pv-age [data-agd="${c.dataset.age}"]`).value]).filter(([p, v]) => p && v && v !== p.dept); if (!L.length) return toast('옮길 분을 고르세요.', 'bad');
    const bs = [], no = []; L.forEach(([p, v]) => { const b = clone(p), r = setCell(p, 'dept', v); if (r.bad) return no.push(p.name); bs.push(b); touchH(p); }); if (!bs.length) return toast(`옮기지 못했습니다: ${no.join(', ')}`, 'bad'); reindex(); undoPush(`부서 옮기기 ${bs.length}명`, bs); const ok = await commit(); eduDraw(); if (ok) toast(`${bs.length}명을 옮겼습니다.${no.length ? ` ${no.join(', ')}님은 카드에서 확인해 주세요.` : ''} 잘못 옮겼으면 명단의 "되돌리기"를 누르세요.`, '', 7000);
  },
  'age-all': () => { const c = $$('#pv-age [data-age]'), on = c.some(x => !x.checked); c.forEach(x => { x.checked = on; }); },
  'two-go': async el => { const ids = el.dataset.ids.split(' ').filter(i => IDX.person.has(i)); if (ids.length < 2) return eduDraw(); go('roster'); setPreset('same'); renderRoster(); S.r.picked = new Set(ids); drawRoster(); await ACT['r-merge'](); if (S.view === 'roster') go('tidy'); },
  'two-open': el => { const p = IDX.person.get(el.dataset.id); if (p) openHouse(p.hid, p.id); },
  'nonh-go': async el => { const m = await headAsk(el.dataset.hid); if (m) toast(m, '', 7000); eduDraw(); },
});
/* 누구에 대한 요청인지: 번호로, 없으면 이름 + 생년월일이 같은 분이 한 분일 때만 */
const reqWho = r => { if (r.pid) return IDX.person.get(r.pid) || null; if (r.rel) return null; const L = DB.people.filter(p => !p.shadow && String(p.name).replace(/\s/g, '') === String(r.nm).replace(/\s/g, '') && (!r.bd || p.birth === r.bd)); return L.length === 1 ? L[0] : null; };
async function reqEnd(r, st, msg) { DB.reports = DB.reports.map(x => (x.id === r.id ? Object.assign({}, x, { st, dby: ME.name || ME.label || '', dat: nowISO() }) : x)).filter(x => !(x.kind === 'req' && x.st && x.dat && x.dat.slice(0, 10) < addDays(today(), -90))); const ok = await commit(); eduDraw(); markSetTab(); if (ok) toast(msg, '', 7000); }

/* ---------- 정리 화면의 "확인할 것" ---------- 저절로 바꾸지 않는다: 보고 고른 것만 */
const AGE_D = ['영유치부', '초등부', '중고등부'];
/* 올해의 나이로 본 부서와 지금 소속이 다른 분. 새해에 저절로 올라갈 분은 아직 맞는 부서에 있으므로 나오지 않는다. 학년을 손으로 맞춘 분(진급하지 않음 …)은 맞춘 학년으로 */
const ageOdd = () => DB.people.filter(p => !p.shadow && p.status === '재적' && bornY(p)).map(p => [p, stageOf(p, YEAR())]).filter(([p, s]) => s && s !== p.dept && (AGE_D.includes(p.dept) || AGE_D.includes(s))).sort((a, b) => ko(a[0].dept || '', b[0].dept || '') || ko(a[0].name, b[0].name));
const twoOdd = () => { const G = new Map(); DB.people.forEach(p => { if (p.shadow || !p.name || p.status === '보관') return; const k = nameKey(p); if (!G.has(k)) G.set(k, []); G.get(k).push(p); }); const out = []; G.forEach(L => { const left = L.slice(); while (left.length) { const a = left.shift(), g = [a]; for (let i = left.length - 1; i >= 0; i--) { const b = left[i], okS = !a.sex || !b.sex || a.sex === b.sex, okB = (a.birth || '').length === 10 && a.birth === b.birth, par = REL_ELDER.includes(a.rel) !== REL_ELDER.includes(b.rel); if (okS && (okB || (a.hid === b.hid && !par && (!a.birth || !b.birth || a.birth.slice(0, 4) === b.birth.slice(0, 4))))) g.push(...left.splice(i, 1)); } if (g.length > 1) out.push(g); } }); return out.sort((x, y) => ko(x[0].name, y[0].name)); };
const nonHeads = () => DB.houses.map(h => [h, famOf(h.id).find(p => p.rel === '세대주')]).filter(([h, o]) => o && isNon(o) && headCan(h.id).length).sort((a, b) => ko(a[1].name, b[1].name));
function eduDraw() {
  if (!ME.all) return; const put = (id, html) => { const el = $(id); if (el && el._h !== html) { el._h = html; el.innerHTML = html; } }, none = t => `<p class="ed-none">${t}</p>`, dt = s => String(s || '').slice(5, 10).replace('-', '/');
  if ($('#pv-req')) { const L = reqNew();
    put('#pv-req', L.length ? `<ul class="ed-l">${L.map(r => { const p = reqWho(r), F = REQ_F.filter(([k]) => r.f && r.f[k]), can = p && F.length; return `<li><div class="ed-t"><b>${esc(p ? p.name : r.nm)}</b>${r.from && r.from !== r.nm ? ` <i>${esc(r.from)}의 카드에서</i>` : ''} <i>${esc([r.dept, r.by, dt(r.at)].filter(Boolean).join(' · '))}</i>
      ${F.map(([k, l]) => (p ? `<span class="ed-c">${l} <s>${esc(p[k] || '빈 칸')}</s> → <b>${esc(r.f[k])}</b></span>` : k === 'name' ? '' : `<span class="ed-c">${l} <b>${esc(r.f[k])}</b></span>`)).join('')}${r.rel ? `<span class="ed-c">가족사항에 없는 분 · ${esc(r.from)}의 ${esc(r.rel)}</span>` : ''}${r.memo ? `<span class="ed-c">${esc(r.memo)}</span>` : ''}${!p && !r.rel ? '<span class="ed-c w">같은 이름이 없거나 여럿입니다. 카드를 찾아 직접 고쳐 주세요.</span>' : ''}</div>
      <div class="row">${can ? `<button class="btn sm primary" data-act="req-ok" data-id="${esc(r.id)}">반영</button>` : `<button class="btn sm" data-act="req-done" data-id="${esc(r.id)}">끝냄</button>`}<button class="btn sm" data-act="req-open" data-id="${esc(r.id)}">카드 열기</button><button class="btn sm ghost" data-act="req-no" data-id="${esc(r.id)}">반영 안 함</button></div></li>`; }).join('')}</ul>` : none('기다리는 요청이 없습니다.')); }
  if ($('#pv-age')) { const L = ageOdd(), ds = DB.lists.depts;
    put('#pv-age', L.length ? `<ul class="ed-l sc">${L.map(([p, s]) => `<li><label class="ed-t"><input type="checkbox" data-age="${p.id}"> <b>${esc(p.name)}</b> <i>${esc([p.birth, agePText(p), gradeOf(p), `${houseName(p.hid)} 가정`].filter(Boolean).join(' · '))}</i></label><div class="row"><span>${esc(p.dept || '소속 없음')} →</span><select data-agd="${p.id}" aria-label="${esc(p.name)} 옮길 부서">${ds.map(d => `<option${d === s ? ' selected' : ''}>${esc(d)}</option>`).join('')}</select></div></li>`).join('')}</ul><div class="row ed-b"><button class="btn sm" data-act="age-all">모두 고르기</button><button class="btn sm primary" data-act="age-go">고른 분 옮기기</button><span class="hint">${L.length}명</span></div>` : none('없습니다.')); }
  if ($('#pv-two')) { const L = twoOdd();
    put('#pv-two', L.length ? `<ul class="ed-l sc">${L.map(g => `<li><div class="ed-t"><b>${esc(g[0].name)}</b>${g.map(p => `<span class="ed-c"><button type="button" class="lk" data-act="two-open" data-id="${p.id}">${esc([p.birth || '생년월일 없음', p.dept || '소속 없음', p.status !== '재적' && p.status, `${houseName(p.hid)} 가정${p.rel && p.rel !== '세대주' ? '의 ' + p.rel : ''}`].filter(Boolean).join(' · '))}</button></span>`).join('')}</div><div class="row"><button class="btn sm primary" data-act="two-go" data-ids="${g.map(p => p.id).join(' ')}">한 장으로 합치기</button></div></li>`).join('')}</ul>` : none('없습니다.')); }
  if ($('#pv-nonh')) { const L = nonHeads();
    put('#pv-nonh', L.length ? `<ul class="ed-l sc">${L.map(([h, o]) => `<li><div class="ed-t"><b>${esc(o.name)}</b> <i>${esc(o.status)} · 세대주</i><span class="ed-c">교인: ${esc(headCan(h.id).map(p => `${p.name}${p.rel ? `(${p.rel})` : ''}`).join(', '))}</span></div><div class="row"><button class="btn sm primary" data-act="nonh-go" data-hid="${h.id}">세대주 바꾸기</button></div></li>`).join('')}</ul>` : none('없습니다.')); }
}
