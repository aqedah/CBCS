/* 11차 바깥 검토(7f548b1 기준 — 발견 233~270)의 재현 자료. 모두 지어낸 이름 · 번호 · 주소. tests/regress.py가 체험 모드에서 이 함수를 실행한다. */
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
  /* 233 — "체크를 푼 줄은 모두 보류"로 미룬 줄은 다른 줄의 배정을 바꿔도 계속 보류 */
  { const pre = '십사', q = '십서', S = [row(q, '부', '남', '1953-01-01', '부', '본인', '0001', 303), row(q, '형', '남', '', '부', '아들', '0001', 303, '독립메모'), row(q, '형', '남', '1981-01-01', '형', '본인', '0001', 404), row(q, '형처', '여', '1985-01-01', '형', '배우자', '0001', 404), row(q, '손', '남', '2012-01-01', '형', '아들', '0001', 404)];
    let mid = null; const a = await put(sheet([...T5(pre), ...S], false), async box => { const ha = box.querySelector('[data-holdall]'); mid = [!!ha]; if (ha) ha.click(); mid.push(txt(box.querySelector('.pv-res'))); sel(box, 'select[data-live]', pre + '형', 'two'); mid.push(txt(box.querySelector('.pv-res'))); });
    R.f233 = [mid, a.res, cnt(pre), cnt(q)]; }
  /* 234 — 같은 줄로 만든 카드가 여럿(동명 · 같은 생일 세대주 셋): 순서를 바꾸거나 일부만 다시 넣어도 심방이 다른 집에 붙지 않는다 */
  { const pre = '십라', hd = [1, 2, 3].map(k => [pre + '주', '남', '1980-01-01', '', pre + '주', '본인', '', '', '가상' + k, '2026-10-0' + k]), sp = [1, 2, 3].map(k => [pre + '처' + k, '여', '1982-01-0' + k, '', pre + '주', '배우자', '', '', '', '2026-10-0' + k]);
    const vv = () => DB.visits.filter(v => DB.people.some(p => p.hid === v.hid && p.name.startsWith(pre))).map(v => (DB.people.find(p => p.hid === v.hid && p.rel === '세대주') || {}).note + ':' + v.date.slice(5)).sort().join(' ');
    await put(sheet([1, 2, 3].flatMap(k => [hd[k - 1], sp[k - 1]]), false)); const v0 = vv(); const b2 = await put(sheet(hd.slice().reverse(), false)), v1 = vv(); await put(sheet(hd.slice().reverse(), false)); const v2 = vv(); const b4 = await put(sheet([hd[0], hd[2]], false));
    R.f234 = [v0, v1, v2, vv(), b2.res, b4.res, cnt(pre)]; }
  /* 235 — 오래된 명단 방식에서도 전화 · 주소 · 식구가 다르면 묻는다 */
  { const pre = '십나'; await put(sheet([row(pre, '형', '남', '1981-01-01', '형', '본인', '0001', 202, '', '2026-10-02'), row(pre, '형처', '여', '1985-01-01', '형', '배우자', '', 202), row(pre, '손', '남', '2012-01-01', '형', '아들', '', 202)], false));
    const a = await put(sheet([row(pre, '형', '남', '1981-01-01', '형', '본인', '7777', 405, '', '', '장로'), row(pre, '손', '남', '2012-01-01', '형', '아들', '', 405), row(pre, '별', '남', '2014-01-01', '형', '아들', '', 405)], true)); R.f235 = [a.res, [cnt(pre), homes(pre)], see(pre)]; }
  /* 236 — 동명 · 같은 생일 세대주가 이미 둘: 후보마다 전화 · 주소 · 식구를 먼저 본다 */
  { const pre = '십다'; await put(sheet([row(pre, '형', '남', '1981-01-01', '형', '본인', '0001', 202, '', '2026-10-02'), row(pre, '형처', '여', '1985-01-01', '형', '배우자', '', 202), row(pre, '손', '남', '2012-01-01', '형', '아들', '', 202)], false));
    fam(pre, [['형', '세대주', '남', '1981-01-01', { phone: T + '0005' }], ['온', '아들', '남', '2013-01-01']], `가상시 ${pre}길 505`);
    const a = await put(sheet([row(pre, '형', '남', '1981-01-01', '형', '본인', '7777', 405, '셋째가정별도상담', '2026-10-06'), row(pre, '별', '남', '2014-01-01', '형', '아들', '', 405), row(pre, '손', '남', '2015-01-01', '형', '아들', '', 405)], false)); R.f236 = [a.res, [cnt(pre), homes(pre), vis(pre)]]; }
  /* 237 — "다시 정하기"에서 계속 다른 사람으로 두면 전에 따로 둔 카드를 그대로 쓴다(셋째 카드를 만들지 않는다) */
  { const pre = '십아', F = mk3(pre, 1), all = [...F.old, ...F.now]; await put(sheet(all, false), async box => { tick(pre + '형', true)(box); tick(pre + '형', false)(box); }); const n1 = cnt(pre); let lab = null;
    const a = await put(sheet(all, false), async box => { const r = box.querySelector('[data-reask]'); if (r) r.click(); lab = [...box.querySelectorAll('.pv-near:not(.pv-live) label .tg')].map(txt); }); R.f237 = [n1, lab, a.res, cnt(pre), (await put(sheet(all, false))).res, cnt(pre)]; }
  /* 240 — 표시를 줄일 때 사람이 정한 것은 남긴다 */
  { const L = ['x1', 'sig0'].concat(Array.from({ length: 500 }, (_, i) => 'c' + i)), C = capLinks(L); R.f240 = [C.includes('x1'), C.includes('sig0'), C.length <= LINKMAX, C.includes('c499'), C.includes('c0')]; }
  /* 246 — 열두 살 차이: 명단의 아들을 형제로 바꾸지 않는다 */
  { const pre = '십바'; await put(sheet([row(pre, '부', '남', '1953-01-01', '부', '본인', '', 101, '', '2026-10-01'), row(pre, '형', '남', '1981-01-01', '부', '아들', '', 101), row(pre, '형', '남', '1981-01-01', '형', '본인', '', 101, '', '2026-10-02'), row(pre, '손', '남', '1993-01-01', '형', '아들', '', 101)], false));
    const P = one(pre + '손')[0]; R.f246 = [see(pre), P ? kin(pre, P.id) : null]; }
  /* 247 — 음력 연말과 일부만 적힌 생일: 열다섯 살을 확실히 넘을 때만 */
  R.f247 = [['1997-01-01', 1], ['1997-01', 1], ['1997', 1], ['1997', 0], ['1998', 1]].map(([c, l]) => gapOver15('1981-12-29', c, !!l, false));
  /* 248 — 옛집의 아들 카드를 남겨 합쳐도 옛집 세대주를 아버지로 */
  { const pre = '십사', [F0, S0] = fam(pre, [['부', '세대주', '남', '1953-01-01'], ['형', '아들', '남', '1981-01-01']]), [L0] = fam(pre, [['형', '세대주', '남', '1981-01-01'], ['형처', '배우자', '여', '1985-01-01'], ['손', '아들', '남', '2012-01-01']]);
    const pl = mergePlan(S0.id, [L0.id]); R.f248 = [pl.parAdd.map(x => x.label + ':' + x.head.name.slice(pre.length)), pl.home === L0.hid]; await mergePeople(S0.id, [L0.id]); reindex(); R.f248b = [see(pre), kin(pre, S0.id)]; void F0; }
  /* 249 — 옛집 어머니 후보가 둘 이상이면 아무도 잇지 않고 모두 알린다 */
  { const pre = '십자', ks = ['새울', '라온', '느리'].map((n, i) => fam(pre, [[n, '세대주', '여', `1981-0${i + 1}-01`], ['별', '아들', '남', '2006-01-01']])[1]);
    const pl = mergePlan(ks[0].id, [ks[1].id, ks[2].id]); R.f249 = [pl.parAdd.length, pl.parClash.filter(c => c.many).map(c => c.drop.slice(pre.length, pre.length + 2)).sort()]; await mergePeople(ks[0].id, [ks[1].id, ks[2].id]); reindex(); const K = one(pre + '별')[0]; R.f249b = [K.pa, K.ma, (K.note.match(/어머니 후보/g) || []).length, ['새울', '라온', '느리'].every(n => K.note.includes(pre + n))]; }
  /* 250 · 251 — 외손자 · 외손녀에게 그 집의 아들을 부모로: 같은 검사, 거절하면 관계도 그대로 */
  { const pre = '십차', [, son, , g1] = fam(pre, [['솔', '세대주', '남', '1953-01-01'], ['이른', '아들', '남', '1981-01-01'], ['봄결', '며느리', '여', '1983-01-01'], ['한별', '외손자', '남', '2010-01-01', { note: '부: 십차이른' }]]);
    const sg = kinSuggest(g1).map(x => x.parent.name.slice(pre.length)); R.f250 = [kinLinkBad(g1, 'pa', son), sg, g1.rel, g1.pa]; }
  /* 252 — 세대주와 다른 아버지 카드를 이으면 세대주는 "아버지의 배우자"가 아니라 확인할 사람 */
  { const pre = '십카', [, , L] = fam(pre, [['솔', '세대주', '남', '1953-01-01'], ['별', '배우자', '여', '1957-01-01'], ['이른', '아들', '남', '1981-01-01']]), [X] = fam(pre, [['초롱', '세대주', '남', '1955-01-01']]); linkParent(L, 'pa', X, true); reindex(); R.f252 = kin(pre, L.id).filter(v => /^(솔|별|초롱):/.test(v)); }
  /* 253 · 216 · 218 — 가계도: 따로 이은 어머니를 자녀 칸에 함께 */
  { const pre = '십타', [, , L] = fam(pre, [['솔', '세대주', '남', '1953-01-01'], ['별', '배우자', '여', '1970-01-01'], ['이른', '아들', '남', '1981-01-01']]), [M] = fam(pre, [['여울', '세대주', '여', '1955-01-01']]); linkParent(L, 'ma', M, true); reindex();
    const walk = (t, out) => { if (!t) return out; if (t.pair && (t.kids || []).some(k => k.p && k.p.id === L.id)) out.push(t.pair.map(q => q.name.slice(pre.length)).join(' · ')); (t.kids || []).forEach(k => walk(k, out)); return out; }; R.f253 = kinTrees(L.id).map(t => walk(t.root, []).join('|')); }
  { const pre = '십파', [, , , g] = fam(pre, [['솔', '세대주', '남', '1953-01-01'], ['별', '배우자', '여', '1957-01-01'], ['딸', '딸', '여', '1981-01-01'], ['한별', '외손자', '남', '2010-01-01']]); R.f218 = kinTrees(g.id).map(t => t.title); }
  /* 254 — 음력 생일로 열다섯 살이 불확실하면 부모로 권하지 않는다 */
  { const pre = '십하', out = []; for (const [lun, gb] of [[true, '2012-01-02'], [false, '2012-01-02'], [true, '2012-05-02']]) { const q = pre + '가나다'[out.length], [, a, g] = fam(q, [['솔', '세대주', '남', '1950-01-01'], ['이른', '아들', '남', '1997-01-01', { lunar: lun }], ['한별', '손자', '남', gb, { note: '부: ' + q + '이른' }]]); out.push([kinSuggest(g).length, kinGuess(g).length]); void a; } R.f254 = out; }
  /* 255 — 외삼촌이 보는 외손자는 조카 */
  { const pre = '십가', [, son, , g] = fam(pre, [['솔', '세대주', '남', '1953-01-01'], ['이른', '아들', '남', '1981-01-01'], ['딸', '딸', '여', '1983-01-01'], ['한별', '외손자', '남', '2010-01-01']]); R.f255 = [kin(pre, son.id).filter(v => /^한별:/.test(v)), kin(pre, g.id).filter(v => /^이른:/.test(v))]; }
  /* 256 — 기존 배우자를 다른 세대주에 배정하면 보류한다(심방이 다른 집으로 가지 않는다) */
  { const pre = '십마', rows = [[pre + '주', '남', '1980-01-01', '', pre + '주', '본인', T + '7701', '', '', '2026-10-01'], [pre + '사랑', '여', '1982-01-01', '', pre + '주', '배우자', '', '', '', '2026-10-06'], [pre + '주', '남', '1980-01-01', '', pre + '주', '본인', T + '7702', '', '', '2026-10-02'], [pre + '여린', '여', '1983-01-01', '', pre + '주', '배우자', '', '', '', '2026-10-07']];
    const asg = m => async box => { for (const [n, v] of m) { const el = [...box.querySelectorAll('[data-amb]')].find(s2 => s2.closest('.lv').textContent.includes(pre + n)); if (el) { el.value = v; el.dispatchEvent(new Event('change')); } } };
    await put(sheet(rows, false), asg([['사랑', '0'], ['여린', '1']])); const s0 = [cnt(pre), homes(pre), vis(pre)]; const a = await put(sheet(rows, false), asg([['사랑', '1'], ['여린', '0']])); R.f256 = [s0, a.res, [cnt(pre), homes(pre), vis(pre)]]; }
  /* 257 — 같은 세대주의 서로 다른 심방일은 모두 남는다 */
  { const pre = '십사방', rs = [1, 2, 3].map(k => [pre + '주', '남', '1980-01-01', '', pre + '주', '본인', '', '가상시 고요로 888', '', '2026-10-0' + k]); await put(sheet(rs, false)); const s1 = [cnt(pre), vis(pre)]; await put(sheet(rs.slice().reverse(), false)); R.f257 = [s1, [cnt(pre), vis(pre)]]; }
  /* 258 · 259 — 예전 CBCS: 따로 넣는다고 한 학생은 같은 주소여도 따로, 같은 부서의 같은 학생은 빈 칸을 채운다 */
  { const pre = '십생', L = [st('youth', { name: pre + '별', birth: '2012-01-01', phone: T + '1111', address: '가상시 가짜로 101동 202호', note: '첫메모' }), st('youth', { name: pre + '별', birth: '2012-01-01', phone: T + '2222', address: '가상시 가짜로 101동 202호', note: '둘메모' })];
    const b = buildCBCS(L), b2 = buildCBCS(L.slice().reverse()); R.f258 = [b.people.length, b.people.map(p => p.phone.slice(-4)).sort(), b2.people.length]; }
  { const pre = '십학', s0 = { name: pre + '별', birth: '2012-01-01', phone: T + '3333', address: '가상시 학교로 1', note: '같은메모', classId: '중1' }, L = [st('youth', s0), st('youth', Object.assign({}, s0, { school: '가상중' }))];
    const b = buildCBCS(L), b2 = buildCBCS(L.slice().reverse()); R.f259 = [b.people.length, b.people[0].school, b2.people[0].school, b.notes.map(n => n.slice(0, 40))]; }
  /* 260 · 261 — 학생 표의 가족 줄은 교적부의 상태를 바꾸지 않는다 · "그대로"는 늘 고를 수 있다 */
  { const pre = '십한', mk = (mem, st0) => () => { const h = newHouse({ address: '가상시 십한길 1' }), kid = Object.assign(P0(), { id: uid(), hid: h.id, ord: 1, name: pre + '생', rel: '아들', sex: '남', birth: '2014-01-01', dept: '초등부', status: '재적' }), dad = Object.assign(P0(), { id: uid(), hid: h.id, ord: 0, name: pre + '부', rel: '세대주', sex: '남', birth: '1980-01-01', status: st0, dept: st0 === '재적' ? '장년부' : '', _fam: 1 }, mem ? { _mem: mem } : null); return { houses: [h], people: [dad, kid], visits: [], notes: [], roster: true }; };
    const stat = () => one(pre + '부').map(p => p.status).join(); const pick = v => async box => { const s2 = box.querySelector('[data-mem]'); s2.value = v; s2.dispatchEvent(new Event('change')); };
    await put(mk('집사 / 권사', '비교인')); const s1 = stat(); await put(mk('', '재적')); const s2 = stat(); await put(mk('', '재적')); const s3 = stat();
    let opts = null, top = ''; await put(mk('집사 / 권사', '비교인'), async box => { await pick('1')(box); opts = [...box.querySelector('[data-mem]').options].map(o => o.textContent.slice(0, 12)); await pick('')(box); top = txt(box.querySelector('.pv')).slice(0, 30); }); R.f260 = [s1, s2, s3, opts, top, stat()]; }
  /* 263 — 몇 대 위든 직계 조상과는 합치지 않는다 */
  { const pre = '십대', ys = [2010, 1993, 1976, 1959, 1942, 1925], ns = ['별', '푸른', '여울', '이슬', '시내', '별'], cs = ys.map((y, i) => mkCard(pre + ns[i], { birth: y + '-01-01' })); for (let i = 0; i < 5; i++) linkParent(cs[i], 'pa', cs[i + 1], true); reindex(); R.f263 = [!!mergePlan(cs[0].id, [cs[5].id]).kinBad, await mergePeople(cs[0].id, [cs[5].id]), cnt(pre)]; }
  /* 264 — 같은 이름 · 생일 · 가정명의 어머니 카드도 가려 적는다 */
  { const pre = '십엄', ms = [0, 1, 2].map(i => mkCard(pre + '빛', { sex: '여', birth: '1981-01-01', phone: T + '123' + i })), ks = ms.map(m => { const k = mkCard(pre + '별', { birth: '2010-01-01' }); linkParent(k, 'ma', m, true); return k; }); reindex();
    const pl = mergePlan(ks[0].id, [ks[1].id, ks[2].id]); R.f264 = pl.parClash.map(c => c.keep + ' / ' + c.drop); }
  /* 266 · 267 · 268 — 뺀 칸 지우기 */
  { const a = Object.assign(P0(), { training: '성경공부 수료(17)\n새가족 수료(18)', career: '성경공부 수료 2017 / 새가족 수료 2018' }), b2 = Object.assign(P0(), { training: '성경공부 수료(17)，새가족 수료(18)', career: '성경공부 수료 2017 / 새가족 수료 2018' });
    R.f267 = [oldPlan(a).trainAdd, oldPlan(b2).trainAdd, trainList('a 수료(17)\n b 수료(18)').length]; R.f268 = [societyOf(Object.assign(P0(), { service: '1남전도회 / 1남전도회' })), societyLeft(Object.assign(P0(), { society: '1남전도회', service: '2남전도회 / 2남전도회' }))]; }
  /* 269 · 270 — 달력: 시각만 틀린 것과 끝 날짜를 바꾼 것을 따로 세고, 그 달의 일정을 먼저 */
  { const c = calClean([{ d: '2026-12-03', e: '2026-12-05', t: '27:72', title: '시각만' }, { d: '2026-12-04', e: '2026-13-01', title: '끝이 틀림' }]);
    const big = calClean(Array.from({ length: 3000 }, () => ({ d: '2026-11-30', title: '앞' })).concat([{ d: '2026-12-03', title: '그 달' }]), ['2026-12-01', '2026-12-31']);
    R.f269 = [c.oddT, c.oddE, c[0].e]; R.f270 = [big.some(x => x.d === '2026-12-03'), big.length, big.overM]; }

  return R;
}
