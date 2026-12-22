/* 13차 바깥 검토(95d2955 기준 — 발견 310~339와 다시 본 항목)의 재현 자료. 모두 지어낸 이름 · 번호 · 주소. tests/regress.py가 체험 모드에서 이 함수를 실행한다. */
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


  /* 285 — 최근 집 먼저 → 옛집(동거) → 합본에서 분가 → 옛 아들 줄만 다른 사람 */
  for (const [pre, sx] of [['삼키', '남'], ['삼끼', '여']]) {
    const old = [row(pre, '부', sx, '1953-01-01', '부', '본인', '', 101, '', '2026-10-01'), row(pre, '형', '남', '1981-01-01', '부', '아들', '', 101)];
    const now = [row(pre, '형', '남', '1981-01-01', '형', '본인', '', 101, '', '2026-10-02'), row(pre, '형처', '여', '1985-01-01', '형', '배우자', '', 101), row(pre, '손', '남', '2012-01-01', '형', '아들', '', 101)];
    await put(sheet(now, false)); const s1 = see(pre); await put(sheet(old, false)); const s2 = see(pre);
    const a3 = await put(sheet([...old, ...now], false), async box => sel(box, 'select[data-live]', pre + '형', 'two')); const s3 = see(pre);
    const L = () => DB.people.find(p => p.name === pre + '형' && p.rel === '세대주'), k = sx === '남' ? 'pa' : 'ma', by3 = (L() || {})[k + 'By'];
    const a4 = await put(sheet(old, false), apart(pre + '형')); const s4 = see(pre); await put(sheet(old, false)); await put(sheet(old, false));
    R['f285' + sx] = [s1, s2, s3, by3, a4.lines, s4, see(pre), (L() || {})[k] || '', cnt(pre), homes(pre), vis(pre)]; }
  /* 312 — 이름 · 생일이 같고 휴대폰 · 주소가 모두 다른 학생을 한 명씩 */
  { const pre = '삼다', S = o => st('youth', Object.assign({ name: pre + '별', birth: '2012-01-01' }, o)), A = S({ phone: T + '3121', address: '가상시 가짜로 101동 202호' }), B = S({ phone: T + '3122', address: '가상시 가짜로 103동 304호', school: '모의중', note: '둘메모', father: '가솔빛' });
    await put(() => buildCBCS([A])); const a2 = await put(() => buildCBCS([B])); const first = () => one(pre + '별').find(p => p.phone.endsWith('3121')) || {};
    const c2 = [cnt(pre), first().school || '', first().note || '', a2.res, a2.lines.map(l => l.slice(0, 60))];
    const a3 = await put(() => buildCBCS([A, B])); const a4 = await put(() => buildCBCS([B, A]));
    R.f312 = [c2, a3.res, a4.res, one(pre + '별').map(p => p.phone.slice(-4) + ':' + (p.school || '-') + ':' + (p.note || '-')).sort()]; }
  /* 313 — 분가 뒤 옛집 2일을 3일로 고치고, 상관없는 집에 2일 심방 */
  { const pre = '삼라', five = T5(pre); await put(sheet(five, false)); legacy(pre); let T1 = ''; await put(sheet(five, false), async box => { sel(box, 'select[data-live]', pre + '형', 'two'); T1 = txt(box); });
    const v1 = visD(pre); const A = DB.people.find(p => p.name === pre + '부'), v2 = DB.visits.find(v => v.hid === A.hid && v.date === '2026-10-02'); if (v2) v2.date = '2026-10-03';
    await put(sheet([row(pre, '비늘', '남', '1962-01-01', '비늘', '본인', '', 606, '', '2026-10-02')], false));
    for (let k = 0; k < 3; k++) await put(sheet(five.slice(2), false));
    R.f313 = [/10월 2일 심방은 삼라부 가정에 그대로 둠/.test(T1), v1, visD(pre)]; }
  { const pre = '삼마', five = T5(pre); await put(sheet(five, false)); legacy(pre); await put(sheet(five, false), async box => sel(box, 'select[data-live]', pre + '형', 'two'));
    await put(sheet([row(pre, '비늘', '남', '1962-01-01', '비늘', '본인', '', 606, '', '2026-10-02')], false)); for (let k = 0; k < 3; k++) await put(sheet(five.slice(2), false)); R.f313b = visD(pre); }
  /* 321 — 옛 아들 줄에도 같은 심방일 */
  { const pre = '삼바', old = [row(pre, '부', '남', '1953-01-01', '부', '본인', '', 101, '', '2026-10-01'), row(pre, '형', '남', '1981-01-01', '부', '아들', '', 101, '', '2026-10-01')], now = [row(pre, '형', '남', '1981-01-01', '형', '본인', '', 202, '', '2026-10-01'), row(pre, '형처', '여', '1985-01-01', '형', '배우자', '', 202)];
    await put(sheet(old, false)); await put(sheet(now, false)); const v1 = visD(pre); await put(sheet(now, false)); await put(sheet(now, false)); R.f321 = [v1, visD(pre), cnt(pre), homes(pre)]; }
  /* 322 — 동거 때 L 줄의 심방일을 Y 줄로 옮겨 분가 */
  { const pre = '삼사', five = T5(pre); await put(sheet(five, false)); legacy(pre); const f2 = five.map(r => r.slice()); f2[2][9] = ''; f2[3][9] = '2026-10-02';
    let T1 = ''; await put(sheet(f2, false), async box => { sel(box, 'select[data-live]', pre + '형', 'two'); T1 = txt(box); }); await put(sheet(f2, false)); await put(sheet(f2, false)); R.f322 = [visD(pre), cnt(pre), homes(pre), /10월 2일 심방은 삼사부 가정에 그대로 둠/.test(T1)]; }
  /* 323 — 한 장뿐인 카드로 분가할 때 합친다는 안내가 없다 */
  { const pre = '삼아', five = T5(pre); await put(sheet(five, false)); legacy(pre); let T1 = ''; await put(sheet(five, false), async box => { sel(box, 'select[data-live]', pre + '형', 'two'); T1 = txt(box); });
    await put(sheet(five, false)); R.f323 = [/합칩니다/.test(T1), /10월 2일 심방은 삼아부 가정에 그대로 둠/.test(T1), visD(pre), cnt(pre)]; }
  /* 315 — 분가한 아들의 옛 배우자를 남은 형의 배우자로 보지 않는다 */
  { const pre = '삼자', A = '가상시 삼자길 1';
    await put(sheet2([r2(pre, '이른', '남', '1981-01-01', '이른', '본인', '0001', '가상시 삼자길 404'), r2(pre, '봄결', '여', '1985-01-01', '이른', '배우자', '', '가상시 삼자길 404')], false));
    const old = [r2(pre, '솔빛', '남', '1953-01-01', '솔빛', '본인', '', A), r2(pre, '이른', '남', '1981-01-01', '솔빛', '아들', '0001', A, '', '', '', pre + '가상'), r2(pre, '가온', '남', '1979-01-01', '솔빛', '아들', '', A)];
    const a = await put(sheet2(old, false)); await put(sheet2(old, false)); const G = one(pre + '가온')[0], S = one(pre + '가상')[0];
    R.f315 = [see(pre), G ? kin(pre, G.id) : null, S ? kin(pre, S.id) : null, a.lines.map(l => l.slice(0, 50))]; }
  { const pre = '삼자'; R.f315b = [kin(pre, one(pre + '솔빛')[0].id), kin(pre, DB.people.find(p => p.name === pre + '이른').id)]; }
  /* 316 — 처음만 오래된 명단 방식 */
  for (const lite of [false, true]) { const pre = lite ? '삼차' : '삼카', tl = T + (lite ? '0563' : '0561'), R1 = [pre + '전출', '남', '1986-01-01', '', pre + '전출', '본인', tl, `가상시 ${pre}길 561`, '', ''];
    const two = [[pre + '전출', '남', '', '', pre + '전출', '본인', tl, `가상시 ${pre}길 561`, '옛주소', ''], [pre + '전출', '남', '', '', pre + '전출', '본인', tl, `가상시 ${pre}길 562`, '새주소', '']];
    await put(sheet([R1], true)); const n = [cnt(pre)]; const a = await put(sheet(two, lite)); n.push(cnt(pre)); await put(sheet(two, lite)); n.push(cnt(pre));
    const c = await put(sheet(two, lite), async box => { for (let k = 0; k < 4; k++) { const c = [...box.querySelectorAll('.pv-near:not(.pv-live) label input[type=checkbox]')].find(q => !q.checked); if (c) c.click(); } });
    n.push(cnt(pre), homes(pre)); R['f316' + (lite ? 'L' : 'F')] = [n, a.res, a.lines.map(l => l.slice(0, 90)), c.res, one(pre + '전출').map(p => p.note)]; }
  /* 317 · 238 — 가정을 통째로 미룬 뒤 식구 일부만 다시 보내도 다른 사람 결정이 풀리지 않는다 */
  { const out = []; for (const [k, part] of [['가', r => r.slice(0, 1)], ['나', r => r.slice(0, 2)], ['다', r => [r[0], r[1], r[2].map((v, i) => (i === 0 ? v + '솔' : v))]]]) {
      const pre = '삼타' + k, F = mk3(pre, 3); await put(sheet(F.old, false)); await put(sheet(F.now, false), tick(pre + '형', true)); await put(sheet(F.now, false), tick(pre + '형', false)); const s0 = [cnt(pre), vis(pre)];
      const now2 = F.now.map(r => r.map((v, i) => (i === 9 && v ? '2026-11-27' : v))); const a = await put(sheet(part(now2), false)); await put(sheet(part(now2), false));
      out.push([s0, a.res, a.tags, [cnt(pre), vis(pre)], DB.people.filter(p => p.name.startsWith(pre)).map(p => p.note).filter(Boolean)]); } R.f317 = out; }
  /* 318 — 다른 카드를 거쳐 처음 견주던 카드로 돌아와도 따로 둔 카드 그대로 */
  { const pre = '삼파', F = mk3(pre, 1), all = [...F.old, ...F.now]; await put(sheet(all, false), async box => { tick(pre + '형', true)(box); tick(pre + '형', false)(box); }); const n1 = cnt(pre);
    const realPick = window.pickPerson; const L0 = DB.people.find(p => p.name === pre + '형' && p.rel === '세대주'), K0 = DB.people.find(p => p.name === pre + '형' && p.rel !== '세대주'); const seq = [K0.id, L0.id]; window.pickPerson = async () => seq.shift();
    let tg = ''; try { const a = await put(sheet(all, false), async box => { const r = box.querySelector('[data-reask]'); if (r) r.click();
        for (let k = 0; k < 2; k++) { const o = [...box.querySelectorAll('.pv-near:not(.pv-live) label')].find(x => x.querySelector('[data-other]') && x.textContent.includes(pre + '형')); const btn = o && o.querySelector('[data-other]'); if (btn) { btn.click(); await new Promise(res => setTimeout(res, 50)); } }
        tick(pre + '형', false)(box); tg = txt(line(box, pre + '형').querySelector('.tg')); }); R.f318 = [n1, a.res, tg, cnt(pre)]; } finally { window.pickPerson = realPick; }
    await put(sheet(all, false)); await put(sheet(all, false)); R.f318.push(cnt(pre)); }
  /* 319 — 예전 꼴의 표시(c · x로 시작)를 처음 읽을 때부터 알아본다 */
  { const pre = '삼하', nmz = v => String(v || '').replace(/\s/g, ''), aKz = v => nmz(v).replace(/(\d+)동(\d+)호?/g, '$1-$2').replace(/(\d)호$/, '$1'), djb = t => { let h = 5381; for (let k = 0; k < t.length; k++) h = ((h << 5) + h + t.charCodeAt(k)) >>> 0; return h.toString(36); };
    let N = 0, r = ''; for (let n = 1; n < 5000 && !N; n++) { const ak = aKz(`가상시 ${pre}길 ${n}`), hctx = nmz(pre + '부') + '/1953-01-01#' + [pre + '부', pre + '형'].map(nmz).sort().join('+'); const v = djb([nmz(pre + '형'), '', '', ak, '아들', '남', hctx].join('|')); if (/^c/.test(v)) { N = n; r = v; } }
    const old = [row(pre, '부', '남', '1953-01-01', '부', '본인', '', N, '', '2026-10-01'), row(pre, '형', '남', '', '부', '아들', '', N, '동명메모')]; const G = mkCard(pre + '이름', { birth: '1981-01-01' });
    await put(sheet(old, false), pick(pre, '형', '아들', G)); const ok0 = (G.links || []).includes('q' + r);
    G.links = (G.links || []).map(v => (v === 'q' + r ? r : v)); DB.people.forEach(q => { ['paBy', 'maBy'].forEach(k => { if (q[k]) q[k] = q[k].replace('q' + r, r); }); }); const n0 = cnt(pre);
    const a = await put(sheet(old, false)); await put(sheet(old, false)); await put(sheet(old, false)); R.f319 = [N > 0, ok0, n0, a.res, cnt(pre), (G.links || []).includes('q' + r), (G.links || []).includes(r)]; }
  /* 320 · 256 — 심방일 하나가 같다고 동명 세대주의 집전화 · 다른 날짜를 채우지 않는다 */
  { const out = []; for (const [k, rows] of [['가', [['2026-10-01', '9133']]], ['나', [['2026-10-01', ''], ['2026-10-11', '']]], ['다', [['2026-10-02', '9133'], ['2026-10-11', '9133']]]]) {
      const pre = '삼거' + k, base = ['첫째', '둘째', '셋째'].flatMap((m, n) => [r2(pre, '솔빛', '남', '1980-01-01', '솔빛', '본인', '', '', '가상' + m, `2026-10-0${n + 1}`), r2(pre, ['사랑', '여린', '연빛'][n], '여', '1982-01-01', '솔빛', '배우자', '', '')]);
      await put(sheet2(base, false), async box => { for (const n of ['사랑', '여린', '연빛']) holdSel(pre + n, 'skip')(box); });
      const add = rows.map(([d, home]) => r2(pre, '솔빛', '남', '1980-01-01', '솔빛', '본인', '', '', '', d, home)); const a = await put(sheet2(add, false)); await put(sheet2(add, false)); await put(sheet2(add, false));
      out.push([a.res, a.tags, DB.houses.filter(h => DB.people.some(p => p.hid === h.id && p.name === pre + '솔빛')).map(h => h.tel || '-'), visD(pre)]); } R.f320 = out; }
  /* 256 — 전화가 없을 때도 배우자를 맞바꾸면 두 집을 미룬다 */
  { const out = []; for (const [k, t1, t2] of [['가', '7711', '7712'], ['나', '', ''], ['다', '7711', '']]) { const pre = '삼너' + k;
      const rows = [[pre + '주', '남', '1980-01-01', '', pre + '주', '본인', t1 ? T + t1 : '', '', '가상0', '2026-10-01'], [pre + '사랑', '여', '1982-01-01', '', pre + '주', '배우자', '', '', '', '2026-10-06'], [pre + '주', '남', '1980-01-01', '', pre + '주', '본인', t2 ? T + t2 : '', '', '가상1', '2026-10-02'], [pre + '여린', '여', '1983-01-01', '', pre + '주', '배우자', '', '', '', '2026-10-07']];
      const asg = m => async box => { for (const [n, v] of m) { const el = [...box.querySelectorAll('[data-amb]')].find(s2 => s2.closest('.lv').textContent.includes(pre + n)); if (el) { el.value = v; el.dispatchEvent(new Event('change')); } } };
      await put(sheet(rows, false), asg([['사랑', '0'], ['여린', '1']])); const s0 = [cnt(pre), homes(pre), vis(pre)]; const a = await put(sheet(rows, false), asg([['사랑', '1'], ['여린', '0']])); await put(sheet(rows, false), asg([['사랑', '1'], ['여린', '0']]));
      out.push([s0, a.res, [cnt(pre), homes(pre), vis(pre)], one(pre + '주').map(p => p.note)]); } R.f256 = out; }
  /* 276 — 오래된 명단 방식으로 먼저 넣고 배우자를 맞바꾸면 두 집을 미룬다(직분이 뒤바뀌지 않는다) */
  { const out = []; for (const [k, l1, l2] of [['가', true, false], ['나', true, true], ['다', false, true]]) { const pre = '삼더' + k;
      const rows = [[pre + '주', '남', '1980-01-01', '장로', pre + '주', '본인', T + '7721', '', '', '2026-10-01'], [pre + '사랑', '여', '1982-01-01', '', pre + '주', '배우자', '', '', '', '2026-10-06'], [pre + '주', '남', '1980-01-01', '집사', pre + '주', '본인', T + '7722', '', '', '2026-10-02'], [pre + '여린', '여', '1983-01-01', '', pre + '주', '배우자', '', '', '', '2026-10-07']];
      const asg = m => async box => { for (const [n, v] of m) { const el = [...box.querySelectorAll('[data-amb]')].find(s2 => s2.closest('.lv').textContent.includes(pre + n)); if (el) { el.value = v; el.dispatchEvent(new Event('change')); } } };
      await put(sheet(rows, l1), asg([['사랑', '0'], ['여린', '1']])); const s0 = [vis(pre), visD(pre)]; const a = await put(sheet(rows, l2), asg([['사랑', '1'], ['여린', '0']])); await put(sheet(rows, l2), asg([['사랑', '1'], ['여린', '0']]));
      out.push([s0, a.res, [cnt(pre), homes(pre), vis(pre)], one(pre + '주').map(p => (p.office || '-') + ':' + (p.phone ? p.phone.slice(-4) : '-') + ':' + (DB.people.find(q => q.hid === p.hid && q !== p) || { name: '' }).name.slice(pre.length)).sort()]); } R.f276 = out; }
  /* 287 — 최근 집 먼저: 열 살 차이의 아들 줄을 형제로 옮기지 않는다 */
  { const out = []; for (const [k, pb, pick] of [['가', '1991-12-31', ''], ['나', '1991-12-31', 'one'], ['다', '1992-01-01', '']]) { const pre = '삼러' + k;
      const old = [row(pre, '부', '남', '1953-01-01', '부', '본인', '', 101), row(pre, '형', '남', '1981-01-01', '부', '아들', '', 101)];
      const now = [row(pre, '형', '남', '1981-01-01', '형', '본인', '', 101), row(pre, '손', '남', pb, '형', '아들', '', 101)];
      await put(sheet(now, false)); let lv = []; const a = await put(sheet(old, false), async box => { lv = [...box.querySelectorAll('.pv-live .lv')].map(txt).map(t => t.slice(0, 80)); if (pick) sel(box, 'select[data-live]', pre + '형', pick); });
      const P = one(pre + '손')[0]; out.push([lv, a.res, see(pre), P ? kin(pre, P.id) : null]); } R.f287 = out; }
  /* 314 — 보류한 아들 줄의 배우자 · 모 칸에서 다른 카드로 전화 · 직분이 넘어가지 않는다 */
  { const H3 = ['이름', '성별', '생년월일', '교회직분', '신앙세대주', '세대주와의관계', '핸드폰', '지번 주소', '메모', '최근심방일', '배우자', '배우자연락처', '배우자직분', '모'], out = [];
    for (const [k, rev, tel] of [['가', false, '0011'], ['나', true, '0012']]) { const pre = '삼머' + k, A = '가상시 삼머길 9', q = (n, sex, b, rel, o) => Object.assign([pre + n, sex, b, '', pre + '솔빛', rel, '', A, '', '', '', '', '', ''], o || {});
      const rows = [q('솔빛', '남', '1953-01-01', '본인'), q('이른', '남', '', '아들', { 6: T + tel, 10: pre + '가상', 11: T + (k === '가' ? '9188' : '9198'), 12: '집사', 13: pre + '여가 ' + T + (k === '가' ? '9189' : '9199') }), q('가상', '여', '1986-04-10', '며느리'), q('여가', '여', '1957-03-17', '배우자')];
      await put(() => buildSheet([H3, [pre + '이른', '남', '1981-01-01', '', pre + '이른', '본인', T + tel, '가상시 삼머길 404', '', '', '', '', '', ''], [pre + '봄결', '여', '1985-01-01', '', pre + '이른', '배우자', '', '가상시 삼머길 404', '', '', '', '', '', '']], false));
      const L = rev ? rows.slice().reverse() : rows, hold = async box => { const l = line(box, pre + '이른'), c = l && l.querySelector('input[type=checkbox]'); if (c && c.checked) c.click(); return holdSel(pre + '이른', 'skip')(box); }, tg = [];
      const a = await put(() => buildSheet([H3, ...L], false), async box => { tg.push(await hold(box)); }); await put(() => buildSheet([H3, ...L], false), async box => { tg.push(await hold(box)); });
      out.push(['가상', '여가'].map(n => { const p = one(pre + n)[0] || {}; return n + ':' + (p.phone || '-') + ':' + (p.office || '-'); }).concat(cnt(pre), tg, a.res)); } R.f314 = out; }
  /* 310 — 다듬기의 "같은 사람으로 연결하고 분가 유지": 혼자 사는 세대주의 가정 · 주소 · 심방이 그대로 */
  { const pre = '삼고', [A, K] = fam(pre, [['솔빛', '세대주', '남', '1953-01-01'], ['이른', '아들', '남', '1981-01-01']], `가상시 ${pre}길 101`), [L] = fam(pre, [['이른', '세대주', '남', '1981-01-01']], `가상시 ${pre}길 202`);
    const v1 = { id: uid(), hid: A.hid, date: '2026-10-01', by: '', bible: '', hymn: '', text: '', pray: '' }, v2 = { id: uid(), hid: L.hid, date: '2026-10-02', by: '', bible: '', hymn: '', text: '', pray: '' }; DB.visits.push(v1, v2); reindex();
    const ok = await kinJoin(K.id, L.id); reindex(); const E = IDX.person.get(L.id) || {};
    R.f310 = [!!ok, cnt(pre), homes(pre), E.hid === L.hid, E.rel, (IDX.house.get(L.hid) || {}).address || '', [v1, v2].map(v => (DB.visits.find(x => x.id === v.id) || {}).hid === (v === v1 ? A.hid : L.hid)), E.pa === A.id]; }
  /* 311 — 윗대 · 아랫대로 이어진 두 카드는 합치지 않는다(서로의 아버지가 되지 않게) */
  { const pre = '삼노', [C1] = fam(pre, [['형', '세대주', '남', '1981-01-01']]), [G] = fam(pre, [['이름', '세대주', '남', '']]), [C2] = fam(pre, [['형', '세대주', '남', '1981-01-01']]);
    C1.pa = G.id; G.pa = C2.id; reindex(); const kc = mergeKinClash(C1.id, [C2.id], { pa: C1.pa, ma: '' }), ok = await mergePeople(C1.id, [C2.id]); reindex();
    R.f311 = [!!kc, !!ok, cnt(pre), C1.pa === G.id && G.pa === C2.id, !!mergeKinMsg(kc)]; }
  /* 325 — 같은 카드가 아버지 · 어머니 양쪽이 되는 합치기는 하지 않는다 */
  { const pre = '삼도', [Q] = fam(pre, [['라온', '세대주', '', '1981-01-01']]), k1 = mkCard(pre + '별', { birth: '2006-01-01' }), k2 = mkCard(pre + '별', { birth: '2006-01-01' }); k1.pa = Q.id; k2.ma = Q.id; reindex();
    const kc1 = mergeKinClash(k1.id, [k2.id], { pa: Q.id, ma: Q.id }), ok1 = await mergePeople(k1.id, [k2.id]); reindex();
    const [Q1] = fam(pre, [['솔', '세대주', '', '1981-01-01']]), [Q2] = fam(pre, [['솔', '세대주', '', '1981-01-01']]), X = mkCard(pre + '한', { birth: '2010-01-01' }); X.pa = Q1.id; X.ma = Q2.id; reindex();
    const kc2 = mergeKinClash(Q1.id, [Q2.id], {}), ok2 = await mergePeople(Q1.id, [Q2.id]); reindex();
    R.f325 = [!!kc1, !!ok1, one(pre + '별').length, !!kc2, !!ok2, one(pre + '솔').length, X.pa !== X.ma]; }
  /* 324 — 혼자 사는 세대주 카드와 두 집의 아들 카드를 합치면 어느 집으로도 옮기지 않고 어머니도 잇지 않는다(메모가 있어도 같다) */
  { const out = []; for (const memo of ['', '별도메모']) { const pre = memo ? '삼로' : '삼모', [k0] = fam(pre, [['별', '세대주', '남', '2006-01-01']]), k1 = fam(pre, [['라온', '세대주', '여', '1981-02-01'], ['별', '아들', '남', '2006-01-01']])[1], k2 = fam(pre, [['느리', '세대주', '여', '1981-03-01'], ['별', '아들', '남', '2006-01-01', { note: memo }]])[1];
      const pl = mergePlan(k0.id, [k1.id, k2.id]); await mergePeople(k0.id, [k1.id, k2.id]); reindex(); const K = one(pre + '별')[0];
      out.push([!!pl.ambOut, K.hid === k0.hid, K.rel, K.ma || '', K.pa || '', /어머니 후보/.test(K.note || ''), cnt(pre), homes(pre)]); } R.f324 = out; }
  /* 326 — 다듬기: 같은 카드가 두 줄에 함께 나오면 알아보게 적고, 한꺼번에 같은 사람으로 정하지 않는다 */
  { const pre = '삼보', [, S0] = fam(pre, [['솔빛', '세대주', '남', '1953-01-01'], ['이른', '아들', '남', '1981-01-01']], `가상시 ${pre}길 101`);
    fam(pre, [['이른', '세대주', '남', '1981-01-01', { phone: T + '1122' }], ['봄결', '배우자', '여', '1983-01-01']], `가상시 ${pre}길 202`); fam(pre, [['이른', '세대주', '남', '1981-01-01', { phone: T + '1133' }], ['여울', '배우자', '여', '1984-01-01']], `가상시 ${pre}길 303`); reindex();
    const L = kinDupes().filter(x => x.c.id === S0.id); R.f326 = [L.length, L.every(x => x.shared), [...new Set(L.map(x => cardTag(x.o)))].length, L.map(x => cardTag(x.o)).some(t => /1122/.test(t))]; }
  /* 327 — 카드에 직접 이은 아버지가 있으면 가족사항의 부 줄(따로 만든 카드)은 형제 · 조부모 줄에서도 부모로 치지 않는다 */
  { const out = []; for (const extra of [['비늘', '남동생', '남', '1984-01-01'], ['할', '조부', '남', '1927-01-01']]) { const pre = extra[0] === '비늘' ? '삼소' : '삼오', [Ar] = fam(pre, [['부', '세대주', '남', '1953-01-01']]);
      const [L, , , Ah, X] = fam(pre, [['형', '세대주', '남', '1981-01-01'], ['형처', '배우자', '여', '1985-01-01'], ['손', '아들', '남', '2012-01-01'], ['부', '부', '남', '1953-01-01'], extra]); L.pa = Ar.id; reindex();
      const dads = id => kinOf(id).filter(x => x.gen === 1 && x.chon === 1 && x.p.sex === '남' && x.kind === 'blood').map(x => x.p.id);
      out.push([dads(L.id).length === 1 && dads(L.id)[0] === Ar.id, extra[1] === '남동생' ? dads(X.id).length === 1 && dads(X.id)[0] === Ar.id : kinOf(L.id).filter(x => x.gen === 2 && x.kind === 'blood').length, !kinOf(L.id).some(x => x.p.id === Ah.id && x.gen === 1 && x.kind === 'blood')]); } R.f327 = out; }
  /* 328 — 나이 차로 "확인 필요"인 부모는 그 까닭을 적고, 그 선을 거쳐 셈한 할아버지도 "확인 필요" */
  { const pre = '삼조', [A] = fam(pre, [['부', '세대주', '남', '1953-01-01']]), [L, P] = fam(pre, [['형', '세대주', '남', '1981-01-01'], ['손', '아들', '남', '1993-01-01']]); L.pa = A.id; reindex();
    const ks = kinOf(P.id), xl = ks.find(x => x.p.id === L.id), xa = ks.find(x => x.p.id === A.id); R.f328 = [xl && xl.sure, xa && xa.sure, xl ? kinWhy(P.id, xl) : '']; }
  /* 329 — 재혼 가정: 증손자가 보는 증조할아버지의 배우자는 증조할머니로 단정하지 않는다 */
  { const pre = '삼초', [, , I, H] = fam(pre, [['솔빛', '세대주', '남', '1945-01-01'], ['별빛', '배우자', '여', '1947-01-01'], ['이른', '아들', '남', '1970-01-01'], ['한별', '손자', '남', '1990-01-01']]), [W] = fam(pre, [['여울', '세대주', '여', '1950-01-01']]), [C] = fam(pre, [['초승', '세대주', '남', '2016-01-01']]);
    I.ma = W.id; H.pa = I.id; C.pa = H.id; reindex(); R.f329 = kin(pre, C.id).filter(v => /^(별빛|여울):/.test(v)).sort(); }
  /* 330 — 한글 학생 표: 친조모 · 외조모의 순서가 바뀌어도 같은 가정 수 · 같은 관계 */
  { const keep = window.hwpStudents; window.hwpStudents = d => ({ students: JSON.parse(JSON.stringify(d.students)), blank: 0, noPic: 0 }); const out = [];
    try { for (const [k, ord] of [['가', 0], ['나', 1]]) { const pre = '삼코' + k, G = [{ name: pre + '별빛', rel: '친조모', birth: '1957-01-01', church: '', etc: '' }, { name: pre + '여울', rel: '외조모', birth: '1955-01-01', church: '', etc: '' }], fam0 = [{ name: pre + '솔빛', rel: '친조부', birth: '1953-01-01', church: '', etc: '' }, ...(ord ? G.slice().reverse() : G)];
        await put(() => buildHwp([{ name: '가상 명단', students: [{ name: pre + '한별', sex: '남', birth: '2012-01-01', phone: '', hobby: '', school: '', faith: '', address: `가상시 ${pre}길 5`, memo: '', fam: fam0 }] }], '중고등부'));
        const S1 = one(pre + '한별')[0]; out.push([cnt(pre), homes(pre), kin(pre, S1.id).sort()]); } } finally { window.hwpStudents = keep; }
    R.f330 = out; }
  /* 331 · 332 · 333 — 예전 CBCS: 신급과 연도는 한 쌍 · 보호자는 관계와 번호를 묶어 · 세 줄은 한 학생 */
  { const pre = '삼토', S = o => st('youth', Object.assign({ name: pre + '별', birth: '2012-01-01', classId: '중1' }, o)), X = S({ faith: '입교', faithYear: '2021' }), Y = S({ faith: '세례', faithYear: '2024' });
    R.f331 = [[X, Y], [Y, X]].map(L => { const p = buildCBCS(L).people[0]; return [p.faith, /입교\(2021\)|입교 2021|입교\(21\)/.test(p.note) || /세례\(2024\)|세례 2024/.test(p.note), /신급 연도/.test(p.note)]; });
    const G0 = S({}), G1 = S({ guardianRel: '부', guardianPhone: T + '3333' }), G2 = S({ guardianRel: '모', guardianPhone: T + '3333' });
    R.f332 = [[G0, G1], [G1, G0], [G1, G2], [G2, G1]].map(L => buildCBCS(L).people[0].note || '');
    const b3 = buildCBCS([S({ school: '가상중' }), S({ school: '모의중' }), S({})]); R.f333 = [b3.people.length, b3.notes.filter(n => /같은 부서에 여러 번 적힌 학생/.test(n))]; }
  /* 336 · 337 — 과정명 안의 "졸업·" · 띄어 쓴 "미 가입" */
  R.f336 = [trainList('졸업·진급예배 수료(17)'), oldPlan(Object.assign(P0(), { training: '졸업·진급예배 수료(17)', career: '졸업·진급예배 수료 2017' })).trainAdd];
  R.f337 = ['1남전도회\n2남전도회 미 가입', '1남전도회 / 2남전도회 미 가입'].map(v => societyOf(Object.assign(P0(), { service: v })));
  /* 339 — 시각과 끝 날짜가 함께 틀린 일정: 두 가지를 따로 센다 */
  { const M = ['2026-12-01', '2026-12-31'], c = calClean([{ d: '2026-12-03', e: '2026-12-02', t: '27:00', title: '둘 다 틀림' }], M); R.f339 = [c.length, c.oddT, c.oddE, c[0] && c[0].t || '']; }
  /* 334 · 335 — 한글 학생 표의 부모: "그대로"로 되돌리면 미리 보기의 소속도 처음대로 · 제적 · 보관 · 이명인 분은 고를 수 없고 소속도 채우지 않는다 */
  { const keep = window.hwpStudents; window.hwpStudents = d => ({ students: JSON.parse(JSON.stringify(d.students)), blank: 0, noPic: 0 });
    const mk = (pre, offs) => () => buildHwp([{ name: '가상 명단', students: ['한별', '온별', '새별'].map((n, i) => ({ name: pre + n, sex: '남', birth: `201${2 + i}-01-01`, phone: '', hobby: '', school: '', faith: '', address: `가상시 ${pre}길 7`, memo: '', fam: [{ name: pre + '이른', rel: '부', birth: '1981-01-01', church: offs[i], etc: '' }] })) }], '중고등부');
    const rowTxt = (box, n) => txt([...box.querySelectorAll('.pv-all tr')].find(r => r.textContent.includes(n)));
    try { { const pre = '삼포'; await put(mk(pre, ['집사', '타 교회 집사', '권사'])); let t0 = '', t1 = '', t2 = '', top = '';
        await put(mk(pre, ['집사', '타 교회 집사', '권사']), async box => { t0 = rowTxt(box, pre + '이른'); sel(box, '[data-mem]', pre + '이른', '1'); t1 = rowTxt(box, pre + '이른'); sel(box, '[data-mem]', pre + '이른', ''); t2 = rowTxt(box, pre + '이른'); top = txt(box.querySelector('.pv')).slice(0, 60); });
        R.f334 = [t0 === t2, t1 !== t0, top, (one(pre + '이른')[0] || {}).dept || '']; }
      { const out = []; for (const s of ['제적', '보관', '이명']) { const pre = '삼호' + s; fam(pre, [['이른', '세대주', '남', '1981-01-01', { status: s, dept: '' }]], `가상시 ${pre}길 7`); let hasSel = null, lv = '', top = '';
          await put(mk(pre, ['집사', '권사', '장로']), async box => { hasSel = !![...box.querySelectorAll('[data-mem]')].find(x => x.closest('.lv').textContent.includes(pre + '이른')); lv = txt([...box.querySelectorAll('.lv')].find(x => x.textContent.includes(pre + '이른'))); top = txt(box.querySelector('.pv')).slice(0, 60); });
          const D = one(pre + '이른')[0]; out.push([hasSel, /바꿀 수 없|그대로 둡니다|바꾸지 않/.test(lv), top, D.status, D.dept || '']); } R.f335 = out; } } finally { window.hwpStudents = keep; } }
  /* 338 — 뺀 칸의 글이 이미 기타에 있으면 "옮긴 글"로 세지 않는다 */
  { const clickYes = () => setTimeout(() => { const b = [...document.querySelectorAll('#modal button')].find(x => /지우기/.test(x.textContent)); if (b) b.click(); }, 30), last = () => txt(document.querySelector('#toast'));
    const v0 = S.view; S.view = 'data'; render(); await ACT['d-tidy'](); clickYes(); await ACT['d-tidy-old']();
    const pre = '삼구', [H] = fam(pre, [['별빛', '세대주', '여', '1960-01-01', { note: '예전 주거환경: 가상주거별빛' }]]), [Q] = fam(pre, [['솔', '세대주', '남', '1958-01-01', { career: '가상수상', note: '예전 수상경력: 가상수상' }]]); IDX.house.get(H.hid).housing = '가상주거별빛'; reindex();
    await ACT['d-tidy'](); const kh = document.querySelector(`#pv-tidy [data-keephouse="${H.hid}"]`), ko = document.querySelector(`#pv-tidy [data-keepold="${Q.id}"]`); if (kh) kh.checked = true; if (ko) ko.checked = true;
    clickYes(); await ACT['d-tidy-old'](); await new Promise(r => setTimeout(r, 50)); R.f338 = [!!kh, !!ko, last(), H.note, Q.note]; S.view = v0; render(); }

  return R;
}
