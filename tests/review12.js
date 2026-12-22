/* 12차 바깥 검토(dd7ee06 기준 — 발견 271~309와 다시 본 항목)의 재현 자료. 모두 지어낸 이름 · 번호 · 주소. tests/regress.py가 체험 모드에서 이 함수를 실행한다. */
async () => {
  const R = {}, T = '010-0000-', H = ['이름', '성별', '생년월일', '교회직분', '신앙세대주', '세대주와의관계', '핸드폰', '지번 주소', '메모', '최근심방일'];
  const one = n => DB.people.filter(p => p.name === n), cnt = pre => DB.people.filter(p => p.name.startsWith(pre)).length, homes = pre => new Set(DB.people.filter(p => p.name.startsWith(pre)).map(p => p.hid)).size;
  const vis = pre => { const hs = new Set(DB.people.filter(p => p.name.startsWith(pre)).map(p => p.hid)); return DB.visits.filter(v => hs.has(v.hid)).length; };
  const sheet = (rows, lite) => () => buildSheet([H, ...rows], lite);
  const txt = e => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
  const put = async (mk, act) => { const b = mk(), box = document.createElement('div'); box.id = 'v2box'; box.hidden = true; document.body.appendChild(box); previewBundle('#v2box', b); if (act) await act(box, b);
    const L = [...box.querySelectorAll('.pv-near:not(.pv-live):not(.pv-hint) label')], tags = L.map(l => txt(l.querySelector('.tg'))), why = L.map(l => txt(l.querySelector('.w')));
    const lines = L.map(l => txt(l)), lv = [...box.querySelectorAll('.pv-live .lv')].map(l => txt(l) + ' => ' + ((l.querySelector('select') || {}).value || '')), notes = [...box.querySelectorAll('.pv > ul li')].map(txt);
    const res = txt(box.querySelector('.pv-res')).replace(/^가져오면\s*/, ''), top = txt(box.querySelector('.pv')).slice(0, 80), r = applyBundle(b); reindex(); box.remove(); return { r, tags, why, res, lines, lv, notes, top, b }; };
  const see = pre => { reindex(); const hs = new Map(), nm = id => (IDX.person.get(id) || { name: pre + '?' }).name.slice(pre.length); DB.people.filter(p => p.name.startsWith(pre)).forEach(p => { if (!hs.has(p.hid)) hs.set(p.hid, []); hs.get(p.hid).push(p); });
    return [...hs.entries()].map(([hid, f]) => f.sort((a, b) => a.ord - b.ord).map(p => p.name.slice(pre.length) + ':' + p.rel + (p.birth ? '<' + p.birth.slice(0, 4) + '>' : '') + (p.pa ? '(부=' + nm(p.pa) + ')' : '') + (p.ma ? '(모=' + nm(p.ma) + ')' : '') + (p.note ? '[' + p.note + ']' : '')).join(' ') + ' @' + ((IDX.house.get(hid) || {}).address || '').split(' ').pop() + ' v' + DB.visits.filter(v => v.hid === hid).map(v => v.date.slice(5)).join(',')).sort(); };
  const line = (box, n) => [...box.querySelectorAll('.pv-near:not(.pv-live) label')].find(x => x.textContent.includes(n));
  const tick = (n, on) => box => { const c = line(box, n).querySelector('input[type=checkbox]'); if (c.checked !== on) c.click(); };
  const apart = n => box => { const l = line(box, n); if (!l) return; const c = l.querySelector('input[type=checkbox]'); if (c && c.checked) c.click(); else { const s = l.querySelector('select[data-hold]'); if (s) { s.value = 'new'; s.dispatchEvent(new Event('change')); } } };
  const sel = (box, q, n, v) => { const s = [...box.querySelectorAll(q)].find(x => x.closest('label,.lv').textContent.includes(n)); if (s) { s.value = v; s.dispatchEvent(new Event('change')); } return !!s; };
  const row = (pre, n, sex, b, hd, rel, tel, a, memo, v, office) => [pre + n, sex, b, office || '', pre + hd, rel, tel ? T + tel : '', a ? `가상시 ${pre}길 ${a}` : '', memo || '', v || ''];
  const pick = (pre, rowName, rel, tgt) => (box, b) => { const r = b.people.find(p => p.name === pre + rowName && p.rel === rel); b.fix.set(r.id, { eid: tgt.id, on: true, skip: false, why: '직접 고른 카드', o: { name: tgt.name, full: tgt.name, house: tgt.name, eaddr: '', to: tgt.name } }); };
  const mkCard = (name, o) => { const h = newHouse(); DB.houses.push(h); const q = Object.assign(P0(), { id: uid(), hid: h.id, name, rel: '세대주', sex: '남', dept: '장년부', status: '재적' }, o || {}); DB.people.push(q); reindex(); return q; };
  /* 기준 세 사례(verify2와 같음) */
  const mk3 = (pre, k, memo) => { const A = '가상시 ' + pre + '길 ', cs = { 1: { ob: '', pa: T + '0000', po: T + '0000', pn: T + '0000', ao: A + '101' }, 2: { ob: '1981-01-01', pa: '', po: T + '0000', pn: T + '0001', ao: A + '101' }, 3: { ob: '1982-01-01', pa: T + '0000', po: T + '0000', pn: T + '0000', ao: '' } }[k];
    return { old: [[pre + '부', '남', '1953-01-01', '장로', pre + '부', '본인', cs.pa, cs.ao, '', '2026-10-01'], [pre + '형', '남', cs.ob, '', pre + '부', '아들', cs.po, cs.ao, memo || '동명별도성도', '2026-10-01'], [pre + '제', '남', '1983-01-01', '', pre + '부', '아들', '', cs.ao, '', '2026-10-01']],
      now: [[pre + '형', '남', '1981-01-01', '', pre + '형', '본인', cs.pn, A + '202', '', '2026-10-02'], [pre + '형처', '여', '1985-01-01', '', pre + '형', '배우자', '', A + '202', '', '2026-10-02'], [pre + '형손', '남', '2012-01-01', '', pre + '형', '아들', '', A + '202', '', '2026-10-02']] }; };

  const st = (d, o) => ({ d, s: Object.assign({ name: '', sex: '남', birth: '', father: '', mother: '', phone: '', address: '', siblings: [], note: '' }, o) });

  /* 지어낸 가족 한 집을 바로 만든다: [이름, 관계, 성별, 생년월일, 덧붙일 칸] */
  const fam = (pre, list, addr) => { const h = newHouse({ address: addr || '' }); DB.houses.push(h); const ps = list.map(([n, rel, sex, birth, o], i) => Object.assign(P0(), { id: uid(), hid: h.id, ord: i, name: pre + n, rel, sex, birth: birth || '', dept: '장년부', status: '재적' }, o || {})); DB.people.push(...ps); reindex(); return ps; };
  const kin = (pre, id) => kinOf(id).map(x => x.p.name.slice(pre.length) + ':' + x.term + '/' + x.sure);

  const T5 = (pre, a2) => [row(pre, '부', '남', '1953-01-01', '부', '본인', '', 101, '', '2026-10-01'), row(pre, '형', '남', '1981-01-01', '부', '아들', '', 101), row(pre, '형', '남', '1981-01-01', '형', '본인', '', a2 || 101, '', '2026-10-02'), row(pre, '형처', '여', '1985-01-01', '형', '배우자', '', a2 || 101), row(pre, '손', '남', '2012-01-01', '형', '아들', '', a2 || 101)];

  const H2 = ['이름', '성별', '생년월일', '교회직분', '신앙세대주', '세대주와의관계', '핸드폰', '지번 주소', '메모', '최근심방일', '전화번호', '배우자', '모'];
  const sheet2 = (rows, lite) => () => buildSheet([H2, ...rows], lite), r2 = (pre, n, sex, b, hd, rel, tel, a, memo, v, home, sp, mo) => [pre + n, sex, b, '', pre + hd, rel, tel ? T + tel : '', a || '', memo || '', v || '', home ? T + home : '', sp || '', mo || ''];
  /* 예전 방식으로 넣어 둔 집(결혼한 자녀가 부모 집에 며느리 · 손주와 함께) — 463 전의 자료를 만든다 */
  const legacy = pre => { reindex(); const A = one(pre + '부')[0], K = one(pre + '형')[0], old = K.hid; if (old === A.hid) return; [['형', '아들'], ['형처', '며느리'], ['손', '손자']].forEach(([n, r], i) => one(pre + n).forEach(p => { p.hid = A.hid; p.rel = r; p.ord = 1 + i; if (n === '형') p.pa = p.ma = ''; })); DB.visits.forEach(v => { if (v.hid === old) v.hid = A.hid; }); DB.houses = DB.houses.filter(h => h.id !== old); KINC.key = ''; reindex(); };
  const visD = pre => { const hs = new Map(DB.people.filter(p => p.name.startsWith(pre)).map(p => [p.hid, (DB.people.find(q => q.hid === p.hid && q.rel === '세대주') || p).name.slice(pre.length)])); return DB.visits.filter(v => hs.has(v.hid)).map(v => hs.get(v.hid) + ':' + v.date.slice(5)).sort(); };
  const holdSel = (n, v) => box => sel(box, 'select[data-hold]', n, v);

  /* 271 · 272 · 273 — 보류한 아들 줄에서만 읽은 심방일 · 주소 · 집전화 · 배우자 · 모는 넣지 않는다 */
  { const pre = '둘가', A = '가상시 별빛로 909';
    await put(sheet2([r2(pre, '이른', '남', '1981-01-01', '이른', '본인', '0001', '가상시 둘가길 404', '', '2026-10-04'), r2(pre, '봄결', '여', '1985-01-01', '이른', '배우자', '0001', '가상시 둘가길 404'), r2(pre, '한별', '남', '2012-01-01', '이른', '아들', '0001', '가상시 둘가길 404')], false));
    const old = [r2(pre, '솔빛', '남', '1953-01-01', '솔빛', '본인', '0001', '', '', '2026-10-03'), r2(pre, '이른', '남', '', '솔빛', '아들', '0001', A, '독립메모', '2026-10-29', '9123', pre + '가상', pre + '여가')];
    const a = await put(sheet2(old, false), holdSel(pre + '이른', 'skip')); const h = IDX.house.get((one(pre + '솔빛')[0] || {}).hid) || {};
    R.f271 = [a.res, visD(pre), [h.address || '', h.tel || ''], cnt(pre), one(pre + '가상').length + one(pre + '여가').length]; }
  /* 274 — 아들 줄의 배우자 칸은 며느리로, 모 칸은 세대주의 배우자로 단정하지 않는다 */
  { const pre = '둘나', b = sheet2([r2(pre, '솔빛', '남', '1953-01-01', '솔빛', '본인', '', '가상시 둘나길 1'), r2(pre, '이른', '남', '1981-01-01', '솔빛', '아들', '', '가상시 둘나길 1', '', '', '', pre + '가상', pre + '여가')], false)();
    R.f274 = b.people.map(p => p.name.slice(pre.length) + ':' + p.rel + (/모:/.test(p.note) ? '[모 적음]' : '')); }
  /* 275 — 아들 줄로 닿은 집이라는 것만으로 생년이 다른 세대주를 같은 분으로 켜지 않는다(부자를 함께 미룬다) */
  { const pre = '둘다'; await put(sheet([row(pre, '부', '남', '1953-01-01', '부', '본인', '', 101, '', '2026-10-01'), row(pre, '형', '남', '1981-01-01', '부', '아들', '', 101)], false)); const v0 = vis(pre);
    const a = await put(sheet([row(pre, '부', '남', '1954-01-01', '부', '본인', '', 405, '', '2026-10-09'), row(pre, '형', '남', '1981-01-01', '부', '아들', '7777', 405, '다른아들메모')], false));
    R.f275 = [a.res, [cnt(pre), vis(pre) - v0], see(pre)]; }
  /* 277 — 같은 날 심방 하나만 같다고 동명 세대주의 카드를 정하지 않는다(새로 보탤 직분이 있으면) */
  { const pre = '둘라', hd = k => [pre + '주', '남', '1980-01-01', '', pre + '주', '본인', '', '', '가상' + k, '2026-10-0' + k];
    await put(sheet([1, 2, 3].flatMap(k => [hd(k), [pre + '처' + k, '여', '1982-01-0' + k, '', pre + '주', '배우자', '', '', '', '2026-10-0' + k]]), false));
    const a = await put(sheet([[pre + '주', '남', '1980-01-01', '장로', pre + '주', '본인', '', '', '가상넷째', '2026-10-01']], false));
    R.f277 = [a.res, one(pre + '주').map(p => p.office || '-').sort(), visD(pre).length]; }
  /* 279 — 오래된 명단에서 가족을 고르면 "어느 가정인지 확인 필요" 안내를 지운다 */
  { const pre = '둘마', rows = [[pre + '주', '남', '1980-01-01', '', pre + '주', '본인', T + '7701', '', '', ''], [pre + '사랑', '여', '1982-01-01', '', pre + '주', '배우자', '', '', '', ''], [pre + '주', '남', '1980-01-01', '', pre + '주', '본인', T + '7702', '', '', ''], [pre + '여린', '여', '1983-01-01', '', pre + '주', '배우자', '', '', '', '']];
    const asg = async box => { for (const [n, v] of [['사랑', '0'], ['여린', '1']]) { const el = [...box.querySelectorAll('[data-amb]')].find(s2 => s2.closest('.lv').textContent.includes(pre + n)); if (el) { el.value = v; el.dispatchEvent(new Event('change')); } } };
    await put(sheet(rows, false), asg); await put(sheet(rows, true), asg); R.f279 = [cnt(pre), DB.people.filter(p => p.name.startsWith(pre) && /확인 필요/.test(p.note || '')).length]; }
  /* 280 · 230 — "다른 카드 찾기"로 처음 견주던 카드를 다시 골라도 따로 둔 카드 그대로 · 두 카드의 기타 · 부모를 함께 보인다 */
  { const pre = '둘바', F = mk3(pre, 1), all = [...F.old, ...F.now]; await put(sheet(all, false), async box => { tick(pre + '형', true)(box); tick(pre + '형', false)(box); }); const n1 = cnt(pre); let small = '';
    const realPick = window.pickPerson; const L0 = DB.people.find(p => p.name === pre + '형' && p.rel === '세대주'); window.pickPerson = async () => L0.id;
    try { await put(sheet(all, false), async box => { const r = box.querySelector('[data-reask]'); if (r) r.click(); small = [...box.querySelectorAll('.pv-near small.src')].map(txt).join(' | '); const o = line(box, pre + '형'); const btn = o && o.querySelector('[data-other]'); if (btn) { btn.click(); await new Promise(res => setTimeout(res, 50)); } tick(pre + '형', false)(box); }); } finally { window.pickPerson = realPick; }
    R.f280 = [n1, cnt(pre), /따로 둔 카드\(/.test(small)]; }
  /* 238 — 사람이 "다른 사람"으로 정한 것은 가정을 통째로 미뤄도 기억한다(공용 전화로 다시 켜지 않는다) */
  { const pre = '둘사', F = mk3(pre, 3); await put(sheet(F.old, false)); await put(sheet(F.now, false), tick(pre + '형', true)); await put(sheet(F.now, false), tick(pre + '형', false)); const s0 = [cnt(pre), vis(pre)];
    const now2 = F.now.map(r => r.map((v, i) => (i === 9 && v ? '2026-11-27' : i === 8 && r[5] === '본인' ? '다시온 다른 사람' : v))); const b2 = await put(sheet(now2, false));
    R.f238 = [s0, b2.tags, [cnt(pre), vis(pre)]]; }
  /* 245 — 분가할 때 옛집에 둔 심방은 같은 명단을 다시 넣어도 새 가정에 또 만들지 않는다 */
  { const pre = '둘아', five = T5(pre); await put(sheet(five, false)); legacy(pre); await put(sheet(five, false), async box => sel(box, 'select[data-live]', pre + '형', 'two')); const v1 = visD(pre); await put(sheet(five, false)); await put(sheet(five.slice(2), false));
    R.f245 = [v1, visD(pre), homes(pre)]; }
  /* 286 — 처음부터 다른 두 집의 같은 날 심방은 둘 다 남는다 */
  { const pre = '둘자', o2 = [row(pre, '부', '남', '1953-01-01', '부', '본인', '', 101, '', '2026-10-01'), row(pre, '형', '남', '1981-01-01', '부', '아들', '', 101)], n3 = [row(pre, '형', '남', '1981-01-01', '형', '본인', '', 202, '', '2026-10-01'), row(pre, '형처', '여', '1985-01-01', '형', '배우자', '', 202), row(pre, '손', '남', '2012-01-01', '형', '아들', '', 202)];
    await put(sheet(o2, false)); await put(sheet(n3, false)); const v1 = visD(pre); await put(sheet(n3, false)); R.f286 = [v1, visD(pre)]; }
  /* 287 — 명단에 아들로 적힌 분이 열 살 차이면 확인 없이 형제로 옮기지 않는다 */
  { const pre = '둘차', a = await put(sheet([row(pre, '부', '남', '1953-01-01', '부', '본인', '', 101), row(pre, '형', '남', '1981-01-01', '부', '아들', '', 101), row(pre, '형', '남', '1981-01-01', '형', '본인', '', 101), row(pre, '손', '남', '1991-12-31', '형', '아들', '', 101)], false));
    const P = one(pre + '손')[0]; R.f287 = [a.res, P ? P.rel : '(없음)', P ? kin(pre, P.id).filter(v => /^형:/.test(v)) : []]; }
  /* 242 · 289 · 290 — 카드 합치기의 부모 */
  { const pre = '둘카', [A0] = fam(pre, [['솔', '세대주', '남', '1953-01-01']]), c1 = mkCard(pre + '형', { birth: '1981-01-01' }), c2 = mkCard(pre + '형', { birth: '1981-01-01', no: '26-99' });
    linkParent(c1, 'pa', A0, true, 'fzz'); linkParent(c2, 'pa', A0, true, ''); reindex(); await mergePeople(c1.id, [c2.id]); reindex(); const K = one(pre + '형')[0]; R.f242 = [one(pre + '형').length, K.pa === A0.id, K.paBy]; }
  { const pre = '둘타', k1 = fam(pre, [['새울', '세대주', '여', '1981-01-01'], ['별', '아들', '남', '2006-01-01']])[1], k2 = fam(pre, [['라온', '세대주', '여', '1981-02-01'], ['별', '아들', '남', '2006-01-01']])[1];
    const pl = mergePlan(k1.id, [k2.id]); R.f289 = [pl.parAdd.length, pl.parClash.filter(c => c.many).length]; await mergePeople(k1.id, [k2.id]); reindex(); R.f289b = one(pre + '별').map(p => [p.ma, /라온/.test(p.note)]); }
  { const pre = '둘파', ms = [2, 3].map(m => mkCard(pre + '빛', { sex: '여', birth: `1981-0${m}-01` })), ks = [0, 1, 2].map(() => mkCard(pre + '별', { birth: '2006-01-01' })); linkParent(ks[1], 'ma', ms[0], true); linkParent(ks[2], 'ma', ms[1], true); reindex();
    const pl = mergePlan(ks[0].id, [ks[1].id, ks[2].id]); R.f290 = [Object.keys(pl.parMany), pl.parClash.filter(c => c.many).length]; await mergePeople(ks[0].id, [ks[1].id, ks[2].id]); reindex(); const K = one(pre + '별')[0]; R.f290b = [K.ma, (K.note.match(/이어 두었던 어머니 카드/g) || []).length]; }
  /* 291 — 같은 카드를 아버지 · 어머니 양쪽에 잇지 않는다 */
  { const pre = '둘하', [L] = fam(pre, [['이른', '세대주', '남', '1981-01-01', { note: `부: ${pre}초롱 / 모: ${pre}초롱` }]]), [Q] = fam(pre, [['초롱', '세대주', '', '1955-01-01']]); R.f291 = [kinSuggest(L).length, linkParent(L, 'pa', Q, true).bad ? 'bad' : 'ok', linkParent(L, 'ma', Q, true).bad ? 'bad' : 'ok']; }
  /* 192 · 252 · 294 · 295 — 가족 관계 */
  { const pre = '둘거', [, , L] = fam(pre, [['솔', '세대주', '남', '1953-01-01'], ['별', '배우자', '여', '1957-01-01'], ['이른', '아들', '남', '1981-01-01', { note: `모: ${pre}여울` }]]); fam(pre, [['여울', '세대주', '여', '1955-01-01']]); reindex(); R.f192 = kin(pre, L.id).filter(v => /^별:/.test(v)); }
  { const pre = '둘너', [, , L, G] = fam(pre, [['솔', '세대주', '남', '1953-01-01'], ['별', '배우자', '여', '1957-01-01'], ['이른', '아들', '남', '1981-01-01'], ['한별', '손자', '남', '2010-01-01']]), [M] = fam(pre, [['여울', '세대주', '여', '1955-01-01']]); linkParent(L, 'ma', M, true); linkParent(G, 'pa', L, true); reindex();
    R.f294 = kin(pre, G.id).filter(v => /^(별|여울):/.test(v)).sort(); R.f252 = kinOf(L.id).filter(x => x.gen === 1 && x.chon === 1 && x.kind !== 'side' && !/의 배우자$/.test(x.term)).map(x => x.p.name.slice(pre.length)).sort(); }
  { const pre = '둘더', [, son, sw, , g] = fam(pre, [['솔', '세대주', '남', '1953-01-01'], ['이른', '아들', '남', '1981-01-01'], ['봄결', '며느리', '여', '1983-01-01'], ['딸', '딸', '여', '1984-01-01'], ['한별', '외손자', '남', '2010-01-01']]); R.f295 = [kin(pre, sw.id).filter(v => /^한별:/.test(v)), kin(pre, son.id).filter(v => /^한별:/.test(v)), !!g]; }
  /* 246 — 부모 · 자녀로 적혔어도 열다섯 살 차이가 안 나면 확인 필요 */
  { const pre = '둘러', [, K] = fam(pre, [['형', '세대주', '남', '1981-01-01'], ['손', '아들', '남', '1993-01-01']]); R.f246b = kin(pre, K.id); }
  /* 296 · 297 · 298 · 299 · 300 — 예전 CBCS 명단 */
  { const pre = '둘머', S = o => st('youth', Object.assign({ name: pre + '별', birth: '2012-01-01', address: '가상시 가짜로 101동 202호' }, o)); await put(() => buildCBCS([S({ phone: T + '1111', note: '첫메모' })]));
    const a = await put(() => buildCBCS([S({ phone: T + '1111', note: '첫메모' }), S({ phone: T + '2222', note: '둘메모' })])); R.f296 = [a.res, one(pre + '별').map(p => p.phone.slice(-4) + ':' + p.note).sort()]; }
  { const pre = '둘버', S = (n, ph) => st('youth', { name: pre + n, birth: n === '온' ? '2014-01-01' : '2012-01-01', phone: T + ph, address: '가상시 가짜로 101동 202호' }), A = S('온', '5555'), B = S('별', '1111'), C = S('별', '2222'), hs = L => { const b = buildCBCS(L); const m = new Map(); b.people.forEach(p => m.set(p.hid, (m.get(p.hid) || []).concat(p.phone.slice(-4)))); return [...m.values()].map(v => v.sort().join('+')).sort().join(' | '); };
    R.f297 = [[A, B, C], [C, B, A], [B, A, C], [A, C, B]].map(hs); }
  { const pre = '둘서', S = o => st('youth', Object.assign({ name: pre + '별', birth: '2012-01-01', note: '같은메모', classId: '중1' }, o));
    R.f298 = [buildCBCS([S({ address: '가상시 가짜로 101동 202호', phone: T + '1111' }), S({ address: '가상시 가짜로 101-202', phone: '01000001111' })]).people.length];
    const X = S({ school: '가상중', faith: '세례' }), Y = S({ school: '모의중', faith: '입교' }), Z = S({}), perm = [[X, Y, Z], [Z, X, Y], [Y, Z, X], [Z, Y, X], [X, Z, Y], [Y, X, Z]];
    R.f299 = perm.map(L => { const b = buildCBCS(L); return b.people.length + ':' + b.people[0].school; });
    const G = (rel, ph) => S({ guardianRel: rel, guardianPhone: T + ph }); R.f300 = [buildCBCS([G('부', '3333'), G('모', '4444')]).people[0].note, buildCBCS([G('모', '4444'), G('부', '3333')]).people[0].note]; }
  /* 301 · 302 — 한글 학생 표의 가족 줄 */
  { const pre = '둘어', h0 = fam(pre, [['부', '세대주', '남', '1980-01-01', { status: '비교인', dept: '' }], ['생', '아들', '남', '2014-01-01', { dept: '초등부' }]], '가상시 둘어길 1');
    const mk = () => { const h = newHouse({ address: '가상시 둘어길 1' }), dad = Object.assign(P0(), { id: uid(), hid: h.id, ord: 0, name: pre + '부', rel: '세대주', sex: '남', birth: '1980-01-01', status: '재적', dept: '장년부', _fam: 1 }), kid = Object.assign(P0(), { id: uid(), hid: h.id, ord: 1, name: pre + '생', rel: '아들', sex: '남', birth: '2014-01-01', dept: '초등부', status: '재적' }); return { houses: [h], people: [dad, kid], visits: [], notes: [], roster: true }; };
    const a = await put(mk); const D = one(pre + '부')[0]; R.f301 = [D.status, D.dept || '(빈칸)', a.top]; void h0; }
  /* 305 · 306 — 뺀 칸 지우기의 과정명 · 전도회 */
  R.f305 = [trainList('찬양·예배학교 수료(17)'), trainList('성경공부 수료(17)·새가족 수료(18)'), oldPlan(Object.assign(P0(), { training: '찬양·예배학교 수료(17)', career: '예배학교 수료 2017' })).trainAdd];
  R.f306 = ['1남전도회\n2남전도회 미가입', '1남전도회，2남전도회 미가입', '1남전도회 / 2남전도회 미가입', '1남전도회\n1남전도회'].map(v => societyOf(Object.assign(P0(), { service: v })));
  /* 270 · 307 · 308 — 월간 계획 */
  { const M = ['2026-12-01', '2026-12-31'], c1 = calClean([{ d: '2026-12-03', e: '2026-12-02', t: '09:10', title: '끝만 틀림' }], M), c2 = calClean([{ d: '2026-11-30', title: '앞 달' }, { title: '날짜 없음' }], M), c3 = calClean(Array.from({ length: 20000 }, () => ({ title: '깨짐' })).concat([{ d: '2026-12-03', title: '뒤' }]), M);
    R.fcal = [[c1[0].t, c1.oddE], [c2.inM, c2.bad], [c3.unseen, c3.inM, c3.over]]; }
  /* 새 카드를 열었다가 취소하면 보던 사람의 카드로(교육부 쪽 그대로) */
  { const pre = '둘저', [A0, K0] = fam(pre, [['엄마', '세대주', '여', '1980-01-01'], ['딸', '딸', '여', '2014-01-01', { dept: '초등부' }]]); await openHouse(K0.hid, K0.id); const side0 = S.side, m0 = S.mid; await ACT['new-card'](); const mid1 = S.mid; await cancelEdit(true);
    R.fnew = [m0 === K0.id, mid1 !== K0.id, S.mid === K0.id, S.side === side0, txt(document.querySelector('#card-title'))]; void A0; }

  return R;
}
