/* 10차 바깥 검토(bfcea34 기준 — 발견 180~232)의 재현 자료. 모두 지어낸 이름 · 번호 · 주소. tests/regress.py가 체험 모드에서 이 함수를 실행한다.
   미리 보기를 실제로 띄워 기본값 그대로(또는 사람이 고른 대로) 가져온다 — 미리 보기 = 결과. */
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

  /* 180 */
  { const pre = '열가', now = [row(pre, '형', '남', '1981-01-01', '형', '본인', '', 202, '', '2026-10-02'), row(pre, '형처', '여', '1985-01-01', '형', '배우자', '', 202), row(pre, '형손', '남', '2012-01-01', '형', '아들', '', 202)];
    await put(sheet(now, false)); await put(sheet([row(pre, '부', '남', '1953-01-01', '부', '본인', '', 101, '', '2026-10-01', '장로')], false));
    const L = one(pre + '형')[0], A = one(pre + '부')[0]; linkParent(L, 'pa', A, true); reindex();
    const old = [row(pre, '부', '남', '1953-01-01', '부', '본인', '', 101, '', '2026-10-01', '장로'), row(pre, '형', '남', '1981-01-01', '부', '아들', '', 101, '옛메모')];
    const a = await put(sheet(old, false), apart(pre + '형')); R.f180 = [a.res, a.lines, see(pre)]; const b2 = await put(sheet(old, false)); R.f180b = [b2.res, b2.tags, see(pre)]; }

  /* 188 */
  { const pre = '열나', old = [row(pre, '부', '남', '1953-01-01', '부', '본인', '', 101, '', '', '장로'), row(pre, '형', '남', '1981', '부', '아들', '', 101)];
    await put(sheet(old, true)); const now = [row(pre, '형', '남', '1981', '형', '본인', '', 202, '', '2026-10-02'), row(pre, '형손', '남', '1996', '형', '아들', '', 202)];
    const a = await put(sheet(now, false), async (box, b) => { R.f188pre = [[...box.querySelectorAll('.pv-near:not(.pv-live) label')].map(l => l.textContent.replace(/\s+/g, ' ').trim().slice(0, 120))]; tick(pre + '형', true)(box); R.f188lv = [...box.querySelectorAll('.pv-live .lv')].map(l => l.textContent.replace(/\s+/g, ' ').slice(0, 160) + ' => ' + l.querySelector('select').value); });
    R.f188 = [a.res, a.lines.map(s => s.slice(0, 140)), a.lv, see(pre)]; }

  /* 181: ① 기본 분리 저장 → 옛 아들 카드에 다른 집 여성 나여린을 모친으로, 손자 P의 부친으로 옛 아들 카드 → 같은 여섯 줄에서 직접 동일인 */
  { const pre = '열다', F = mk3(pre, 1), all = [...F.old, ...F.now]; await put(sheet(all, false)); const mom = mkCard(pre + '모', { sex: '여', birth: '1958-01-01' }), C = one(pre + '형').find(p => p.rel === '아들'), P = one(pre + '형손')[0];
    linkParent(C, 'ma', mom, true); linkParent(P, 'pa', C, true); reindex(); const a = await put(sheet(all, false), tick(pre + '형', true)); R.f181 = [a.res, a.lines.map(s => s.slice(-170)), see(pre)]; }
  /* 187: 사진 있는 옛 아들 카드 */
  { const pre = '열라', F = mk3(pre, 1), all = [...F.old, ...F.now]; await put(sheet(all, false)); const C = one(pre + '형').find(p => p.rel === '아들'); C.photo = 'zz1'; const a = await put(sheet(all, false), tick(pre + '형', true)); R.f187 = [a.res, a.lines.map(s => s.slice(-230)), see(pre)]; }
  /* 182: ③ 옛집부터 전체 → 현재 L·Y·P에서 보류된 세대주 L을 켠다 → 같은 현재 파일의 세대주를 새 카드로 풀고 두 번 더 */
  { const pre = '열마', F = mk3(pre, 3); await put(sheet(F.old, false)); const a = await put(sheet(F.now, false), async box => { R.f182pre = [...box.querySelectorAll('.pv-near label')].map(l => txt(l).slice(0, 150)); const l = line(box, pre + '형'); const s = l.querySelector('select[data-hold]'); if (s) { s.value = 'new'; s.dispatchEvent(new Event('change')); } tick(pre + '형', true)(box); R.f182lv = [...box.querySelectorAll('.pv-live .lv')].map(l2 => txt(l2).slice(0, 120) + '=>' + l2.querySelector('select').value); sel(box, '[data-livehead]', pre + '형', 'two'); });
    const s1 = [a.res, cnt(pre), homes(pre), vis(pre), see(pre)]; const b2 = await put(sheet(F.now, false), apart(pre + '형')); const s2 = [b2.res, b2.lines.map(s => s.slice(0, 200)), cnt(pre), homes(pre), vis(pre), see(pre)]; const c = await put(sheet(F.now, false)); R.f182 = [s1, s2, [c.res, c.tags, cnt(pre), homes(pre), vis(pre)]]; }
  /* 183: ②에서 두 L을 같은 사람으로 → 최근 파일의 L을 다른 사람(전화 7777, 주소 405, 메모, 심방 10-06, 배우자 없음, 자녀 별빛) */
  { const pre = '열바', F = mk3(pre, 2), all = [...F.old, ...F.now]; const a = await put(sheet(all, false), async box => { const l = line(box, pre + '형'); const s = l.querySelector('select[data-hold]'); if (s) { s.value = 'new'; s.dispatchEvent(new Event('change')); } tick(pre + '형', true)(box); }); const s1 = [a.res, see(pre)];
    const oth = [row(pre, '형', '남', '1981-01-01', '형', '본인', '7777', 405, '다른세대주상담', '2026-10-06'), row(pre, '별빛', '남', '2013-01-01', '형', '아들', '', 405, '', '2026-10-06')];
    const b2 = await put(sheet([...F.old, ...oth], false)); R.f183 = [s1, b2.res, b2.lines.map(s => s.slice(0, 220)), b2.lv, see(pre)]; }

  const base = pre => { const r = (n, sex, y, hd, rel, a, vis, office) => [pre + n, sex, y ? y + '-01-01' : '', office || '', pre + hd, rel, '', `가상시 ${pre}길 ${a}`, '', vis || '']; return {
    old: [r('부', '남', 1953, '부', '본인', 101, '', '장로'), r('형', '남', 0, '부', '아들', 101), r('제', '남', 0, '부', '아들', 101)],
    now: [r('형', '남', 1981, '형', '본인', 202, '2026-10-02'), r('형처', '여', 1985, '형', '배우자', 202, '2026-10-02'), r('형손', '남', 2012, '형', '아들', 202, '2026-10-02'), r('제', '남', 1983, '제', '본인', 303, '2026-10-03'), r('제처', '여', 1984, '제', '배우자', 303, '2026-10-03'), r('제손', '남', 2014, '제', '아들', 303, '2026-10-03')] }; };
  /* 184 */
  { const pre = '열사', F = base(pre); await put(sheet(F.now, false)); const a = await put(sheet(F.old, true)); const s1 = [a.tags, cnt(pre), homes(pre)];
    const nw = [row(pre, '부', '남', '1960-01-01', '부', '본인', '', 405, '', '2026-10-09'), row(pre, '형', '남', '1981-01-01', '부', '아들', '7777', 405, '다른아들메모', '2026-10-09')];
    const b2 = await put(sheet(nw, false)); R.f184 = [s1, b2.res, b2.lines.map(s => s.slice(0, 230)), cnt(pre), homes(pre), vis(pre), see(pre)]; }
  /* 185: 다른 카드 찾기의 대상을 바꾼다 */
  for (const k of [1, 2]) { const pre = '열아' + k, F = mk3(pre, k), all = [...F.old, ...F.now], t1 = mkCard(pre + '형름', { birth: '1981-01-01' }), t2 = mkCard(pre + '형린', { birth: '1981-01-01' });
    await put(sheet(all, false), pick(pre, '형', '아들', t1)); const n1 = cnt(pre); const all2 = all.map(r => (r[0] === pre + '형' && r[5] === '아들' ? r.map((v, i) => (i === 8 ? '바꾼메모' : v)) : r));
    await put(sheet(all2, false), pick(pre, '형', '아들', t2)); const n2 = cnt(pre); const c = await put(sheet(all2, false)), n3 = cnt(pre), d = await put(sheet(all2, false));
    R['f185_' + k] = [n1, n2, n3, cnt(pre), c.tags, c.lines.map(s => s.slice(0, 160)), d.tags, see(pre).filter(v => /형름|형린/.test(v))]; }
  /* 186: 같은 카드에 결정 13개 */
  { const pre = '열자', F = mk3(pre, 1), all = [...F.old, ...F.now], t1 = mkCard(pre + '형름', { birth: '1981-01-01' }); await put(sheet(all, false), pick(pre, '형', '아들', t1)); const n0 = cnt(pre);
    for (let n = 2001; n <= 2013; n++) { const v = all.map(r => (r[4] === pre + '부' ? r.map((x, i) => (i === 7 ? `가상시 ${pre}길 ${n}` : x)) : r)); await put(sheet(v, false), pick(pre, '형', '아들', t1)); }
    const z = await put(sheet(all, false)); R.f186 = [n0, cnt(pre), z.r.people, z.tags, (t1.links || []).length]; }
  /* 189: 모두 주소 101 — 분가 유지 선택 뒤 다시 */
  { const pre = '열차', rows = [row(pre, '부', '남', '1953-01-01', '부', '본인', '', 101, '', '2026-10-01'), row(pre, '형', '남', '1981-01-01', '부', '아들', '', 101), row(pre, '형', '남', '1981-01-01', '형', '본인', '', 101, '', '2026-10-02'), row(pre, '형처', '여', '1985-01-01', '형', '배우자', '', 101), row(pre, '형손', '남', '2012-01-01', '형', '아들', '', 101)];
    const a = await put(sheet(rows, false), async box => { R.f189sel = [...box.querySelectorAll('select[data-live]')].map(s => s.value); sel(box, 'select[data-live]', pre + '형', 'two'); }); const s1 = [a.res, cnt(pre), homes(pre), vis(pre), see(pre)];
    const b2 = await put(sheet(rows, false), async box => { R.f189sel2 = [...box.querySelectorAll('select[data-live]')].map(s => s.value); }); const s2 = [b2.res, b2.lines.map(s => s.slice(0, 200)), cnt(pre), homes(pre), vis(pre), see(pre)];
    const c = await put(sheet(rows.slice().reverse(), false)); R.f189 = [s1, s2, [c.res, cnt(pre), homes(pre), vis(pre)]]; }
  /* 190: 정확히 15년 차이 · 한 주소 */
  { const out = []; for (const [k, pb] of [['a', '1996-01-01'], ['b', '1996'], ['c', '1996-01-02']]) { const pre = '열카' + k, rows = [row(pre, '부', '남', '1953-01-01', '부', '본인', '', 101, '', '2026-10-01'), row(pre, '형', '남', '1981-01-01', '부', '아들', '', 101), row(pre, '형', '남', '1981-01-01', '형', '본인', '', 101, '', '2026-10-02'), row(pre, '형손', '남', pb, '형', '아들', '', 101)];
      const a = await put(sheet(rows, false)); out.push([a.res, a.lines.map(s => s.slice(0, 150)), see(pre)]); } R.f190 = out; }
  /* 194: 성별이 빈 어머니 세대주 */
  { const pre = '열타', old = [[pre + '모', '', '1955-01-01', '권사', pre + '모', '본인', '', `가상시 ${pre}길 101`, '', '2026-10-01'], row(pre, '부', '남', '1953-01-01', '모', '배우자', '', 101), row(pre, '형', '남', '1981-01-01', '모', '아들', '', 101)], now = mk3(pre, 2).now;
    await put(sheet(old, false)); const a = await put(sheet(now, false), async box => { R.f194pre = [...box.querySelectorAll('.pv-near label,.pv-live .lv')].map(l => txt(l).slice(0, 140)); const l = line(box, pre + '형'); if (l) { const c = l.querySelector('input'); if (!c.checked) c.click(); } sel(box, '[data-livehead]', pre + '형', 'two'); });
    R.f194 = [a.res, see(pre), a.notes.filter(n => /성별이 적혀 있지 않아/.test(n)).map(n => n.slice(0, 40))]; }

  /* 199 */
  { const pre = '열파', rows = [1, 2, 3].flatMap(k => [[pre + '주', '남', '1980-01-01', '', pre + '주', '본인', '', '', '', '2026-10-0' + k], [pre + '처' + k, '여', '1982-01-0' + k, '', pre + '주', '배우자', '', '', '', '2026-10-0' + k]]);
    const out = []; for (let n = 0; n < 3; n++) { const a = await put(sheet(rows, false)); out.push([a.res.slice(0, 60), a.tags, cnt(pre), homes(pre), vis(pre)]); } R.f199a = out;
    const pre2 = '열하', rows2 = [1, 2, 3].flatMap(k => [[pre2 + '주', '남', '1980-01-01', '', pre2 + '주', '본인', '', '', '', '2026-10-0' + k], [pre2 + '처' + k, '여', '1982-01-0' + k, '', pre2 + '주', '배우자', '', '', '', '2026-10-0' + k]]);
    const out2 = []; for (let n = 0; n < 3; n++) { const a = await put(sheet(rows2, false), async box => { [...box.querySelectorAll('[data-amb]')].forEach((s2, k) => { const el = box.querySelectorAll('[data-amb]')[k]; el.value = String(k); el.dispatchEvent(new Event('change')); }); }); out2.push([a.res.slice(0, 70), a.tags, cnt(pre2), homes(pre2), vis(pre2)]); } R.f199b = out2; R.f199see = see(pre2); }
  /* 200 */
  { const pre = '열거', A = `가상시 ${pre}길 12345`, rows = [['가', '나', '다'].map((k, i) => [pre + k, '남', `197${i}-01-01`, '', pre + k, '본인', '', A, '', '2026-10-01']), [[pre + '처1', '여', '1980-01-01', '', '', '배우자', '', A, '', ''], [pre + '처2', '여', '1981-01-01', '', '', '배우자', '', A, '', '']]].flat();
    const b = sheet(rows, false)(); R.f200 = b.people.filter(p => p._amb).map(p => [p.name, p._amb.map(c => c.label.slice(0, 14))]); }
  /* 201 */
  { const pre = '열너', A = `가상시 ${pre}길 12345`, rows = [1, 2, 3].flatMap(k => [[pre + '주', '남', '1980-01-01', '', pre + '주', '본인', T + '770' + k, A, '', '2026-10-0' + k], [pre + '처' + k, '여', '1982-01-0' + k, '', '', '배우자', '', A, '', '']]);
    const b = sheet(rows, false)(); R.f201 = [b.people.map(p => p.name.slice(pre.length) + ':' + p.rel + ':' + (p.phone || '').slice(-4) + (p._amb ? '?' + p._amb.length : '')), new Set(b.people.map(p => p.hid)).size, b.notes.map(n => n.slice(0, 60))]; }
  /* 202 */
  { const pre = '열더', rows = [[pre + '주', '남', '1980-01-01', '', pre + '주', '본인', T + '1111', `가상시 ${pre}길 101`, '', '2026-10-01'], [pre + '주', '남', '1975-01-01', '', pre + '주', '본인', T + '2222', `가상시 ${pre}길 202`, '', '2026-10-02'], [pre + '갑', '여', '', '', pre + '주', '딸', '', '', '', '2026-10-08'], [pre + '을', '여', '', '', pre + '주', '딸', '', '', '', '2026-10-08']];
    const run = async order => { const b = sheet(rows, false)(), box = document.createElement('div'); box.id = 'v2box'; box.hidden = true; document.body.appendChild(box); previewBundle('#v2box', b);
      for (const [n, v] of order) { const el = [...box.querySelectorAll('[data-amb]')].find(s2 => s2.closest('.lv').textContent.includes(pre + n)); el.value = v; el.dispatchEvent(new Event('change')); }
      const out = b.visits.map(v => b.houses.findIndex(h => h.id === v.hid) + ':' + v.date.slice(5)).sort(); box.remove(); return out; };
    R.f202 = [await run([['갑', '0'], ['을', '0'], ['갑', '1']]), await run([['갑', '1'], ['을', '0']])]; }

  const st = (d, o) => ({ d, s: Object.assign({ name: '', sex: '남', birth: '', father: '', mother: '', phone: '', address: '', siblings: [], note: '' }, o) });
  /* 196 */
  { const pre = '열러', L = [st('youth', { name: pre + '생', birth: '2012-01-01', phone: T + '1111', address: '가상시 열러길 101동 202호', note: '첫메모' }), st('youth', { name: pre + '생', birth: '2012-01-01', phone: T + '2222', address: '가상시 열러길 102동 303호', note: '둘메모' })];
    const b = buildCBCS(L), b2 = buildCBCS(L.slice().reverse()); R.f196 = [b.people.map(p => p.phone.slice(-4) + p.note), b2.people.map(p => p.phone.slice(-4)), b.notes.map(n => n.slice(0, 70))]; }
  /* 207 */
  { const pre = '열머', L = [st('youth', { name: pre + '생', birth: '2012-01-01', sex: '남', father: pre + '부1', address: '가상시 열머길 1111' }), st('youth', { name: pre + '생', birth: '2012-01-01', sex: '여', father: pre + '부2', address: '가상시 열머길 2222' })];
    R.f207 = buildCBCS(L).notes.map(n => n.slice(0, 90)); }
  /* 197 */
  { const pre = '열버', L = [st('elem', { name: pre + '가', birth: '2014-01-01', father: pre + '형', mother: pre + '형처', address: '가상시 열버길 1111', siblings: [pre + '나'] }), st('elem', { name: pre + '나', birth: '2015-01-01', siblings: [pre + '다'] }), st('elem', { name: pre + '다', birth: '2016-01-01', father: pre + '제', mother: pre + '제처', address: '가상시 열버길 2222' })];
    const b = buildCBCS(L); R.f197 = [b.people.length, new Set(b.people.map(p => p.hid)).size, b.notes.map(n => n.slice(0, 80))]; }
  /* 208 */
  { const pre = '열서', L = [st('elem', { name: pre + '가', birth: '2014-01-01', father: pre + '부', mother: pre + '모', address: '가상시 열서길 101동 202호', siblings: [pre + '나'] }), st('elem', { name: pre + '나', birth: '2015-01-01', father: pre + '부', mother: pre + '모', address: '가상시 열서길 101-202' })];
    const b = buildCBCS(L); R.f208 = [new Set(b.people.map(p => p.hid)).size, b.notes.map(n => n.slice(0, 60))]; }
  /* 198 */
  { const pre = '열어', A = '가상시 열어길 12345'; await put(sheet([row(pre, '부', '남', '1975-01-01', '부', '본인', '', '', '', ''), row(pre, '모', '여', '1977-01-01', '부', '배우자', '', '', '', '')].map(r => (r[7] = A, r)), false));
    const L = [st('elem', { name: pre + '가', birth: '2014-01-01', father: pre + '부', mother: pre + '모', address: A }), st('elem', { name: pre + '나', birth: '2015-01-01', father: pre + '부', mother: pre + '모', address: A })];
    const a = await put(() => buildCBCS(L), async box => { const c = box.querySelectorAll('[data-hint]'); R.f198pre = [...c].map(x => x.checked); c[0].click(); R.f198mid = [...box.querySelectorAll('[data-hint]')].map(x => x.checked + ':' + txt(x.closest('label').querySelector('.tg'))); });
    R.f198 = [a.res.slice(0, 80), see(pre)]; }

  /* 192: 재혼 가정 — 같은 집의 세대주 배우자(11살 차이)와 기타의 친어머니 */
  { const pre = '열저'; await put(sheet([row(pre, '부', '남', '1953-01-01', '부', '본인', '', 101), row(pre, '새모', '여', '1970-01-01', '부', '배우자', '', 101), row(pre, '형', '남', '1981-01-01', '부', '아들', '', 101, '모: ' + pre + '친모')], false)); const mom = mkCard(pre + '친모', { sex: '여', birth: '1955-01-01' });
    const L = one(pre + '형')[0], k0 = kinOf(L.id).map(x => x.p.name.slice(pre.length) + ':' + x.term + '/' + x.sure), sg = kinSuggest(L).map(x => x.k + '>' + x.parent.name.slice(pre.length)); linkParent(L, 'ma', mom, true); reindex();
    R.f192 = [k0, sg, kinOf(L.id).map(x => x.p.name.slice(pre.length) + ':' + x.term + '/' + x.sure)]; }
  { const pre = '열처'; await put(sheet([row(pre, '부', '남', '1953-01-01', '부', '본인', '', 101), row(pre, '모', '여', '1957-01-01', '부', '배우자', '', 101), row(pre, '형', '남', '1981-01-01', '부', '아들', '', 101)], false)); const L = one(pre + '형')[0]; R.f192n = [kinOf(L.id).map(x => x.p.name.slice(pre.length) + ':' + x.term + '/' + x.sure), kinWhy(L.id, kinOf(L.id).find(x => x.p.name === pre + '모'))]; }
  /* 193: 명단에서 합치기 — 옛집 세대주와의 관계 */
  { const pre = '열커', F = mk3(pre, 1); await put(sheet(F.now, false)); await put(sheet(F.old.slice(0, 2), true)); const A = one(pre + '형').find(p => p.rel === '세대주'), C = one(pre + '형').find(p => p.rel === '아들');
    const plan = C ? mergePlan(A.id, [C.id]) : null; R.f193 = [cnt(pre), !!C, plan && plan.parAdd.map(x => x.label + ':' + x.head.name.slice(pre.length))]; if (C) { await mergePeople(A.id, [C.id]); reindex(); R.f193b = see(pre); } }
  /* 214: 부모와 자녀를 한 사람으로 */
  { const pre = '열터', kid = mkCard(pre + '별', { birth: '2006-01-01' }), mom = mkCard(pre + '별', { sex: '여', birth: '1970-01-01' }); linkParent(kid, 'ma', mom, true); reindex(); const pl = mergePlan(kid.id, [mom.id]); R.f214 = [!!pl.kinBad, await mergePeople(kid.id, [mom.id]), cnt(pre)]; }
  /* 216 · 217 */
  { const pre = '열퍼'; await put(sheet([row(pre, '부', '남', '1950-01-01', '부', '본인', '', 101), row(pre, '자', '남', '1978-01-01', '부', '아들', '', 101), row(pre, '며', '여', '1980-01-01', '부', '며느리', '', 101), row(pre, '일', '남', '2008-01-01', '부', '손자', '', 101), row(pre, '이', '남', '2010-01-01', '부', '손자', '', 101)], false));
    const P = one(pre + '일')[0], Y = one(pre + '며')[0], L = one(pre + '자')[0]; linkParent(P, 'ma', Y, true); reindex(); const show = t => (t.p ? t.p.name.slice(pre.length) : t.known ? '(반:' + t.known.name.slice(pre.length) + ')' : '(미상)') + (t.mate ? '+' + t.mate.name.slice(pre.length) : '') + (t.kids.length ? '[' + t.kids.map(show).join(',') + ']' : '');
    const t1 = kinTrees(P.id).map(t => show(t.root)); linkParent(P, 'pa', L, true); reindex(); R.f216 = [t1, kinTrees(P.id).map(t => show(t.root))]; }
  { const pre = '열허'; await put(sheet([row(pre, '부', '남', '1950-01-01', '부', '본인', '', 101), row(pre, '자', '남', '1978-01-01', '부', '아들', '', 101), row(pre, '며', '여', '1980-01-01', '부', '며느리', '', 101), row(pre, '일', '남', '2008-01-01', '부', '외손자', '', 101)], false));
    R.f217 = kinGuess(one(pre + '일')[0]).map(x => x.k + '>' + x.parent.name.slice(pre.length)); }
  /* 211 · 212 */
  { const a = Object.assign(P0(), { society: '11남전도회', service: '1남전도회' }), b2 = Object.assign(P0(), { society: '2남전도회', service: '1남전도회' }); R.f211 = [societyLeft(a), societyLeft(b2)];
    const c = Object.assign(P0(), { career: '새가족 수료 2018 / 새가족 수료 2018 / 성경공부 수료 2017 / 성경공부 수료 2017' }), d = Object.assign(P0(), { training: '성경공부 수료(10)', career: '성경공부 수료 2010' }); R.f212 = [oldPlan(c).trainAdd, oldPlan(d).trainAdd, oldPlan(d).trainHave]; }
  /* 209 */
  R.f209 = ['2026-13', '2026-00', '2026-02-30', '2099-01-01', '2026-03', '2026', '2026-03-01', '미정'].map(v => dateOK(v, true));
  /* 191 */
  R.f191 = [gapOver15('1981-01-01', '1996-01-02', true, false), gapOver15('1981-01-02', '1996-01-01', false, true), gapOver15('1981-01-01', '1996-01-02', false, false), gapOver15('1981-01-01', '1996-01-01', false, false)];

  /* 184(사람이 직접 "다른 사람"으로 정한 뒤) — 이름만 같은 다른 아버지(1960년생)의 집과 그 아들: 전에 따로 둔 카드로 보내지 않고, 아버지는 새 가정, 아들 줄은 기본 보류 */
  { const pre = '열고', F = base(pre); await put(sheet(F.now, false)); await put(sheet(F.old, true), async box => { tick(pre + '형', true)(box); tick(pre + '형', false)(box); }); const n0 = cnt(pre);
    const nw = [row(pre, '부', '남', '1960-01-01', '부', '본인', '', 405, '', '2026-10-09'), row(pre, '형', '남', '1981-01-01', '부', '아들', '7777', 405, '다른아들메모', '2026-10-09')];
    const b2 = await put(sheet(nw, false)); R.f184x = [n0, b2.res, b2.tags, b2.why.map(w => w.slice(0, 24)), cnt(pre), one(pre + '형').map(p => p.note || '').join('|'), one(pre + '부').map(p => p.birth.slice(0, 4) + '@' + ((IDX.house.get(p.hid) || {}).address || '').split(' ').pop()).sort()]; }
  /* 230 — 전에 "다른 사람"으로 정한 짝은 미리 보기에 보이고, "다시 정하기"를 누르면 처음처럼 묻는다. 그때 같은 사람으로 켜면 두 장이 한 장이 되고, 다시 넣어도 그대로 */
  { const pre = '열노', F = mk3(pre, 1), all = [...F.old, ...F.now]; await put(sheet(all, false), async box => { tick(pre + '형', true)(box); tick(pre + '형', false)(box); }); const n1 = cnt(pre);
    let xp0 = null, lines = null; const a = await put(sheet(all, false), async box => { xp0 = [...box.querySelectorAll('.pv-xp .lv')].map(l => txt(l).slice(0, 60)); box.querySelector('[data-reask]').click(); lines = [...box.querySelectorAll('.pv-near:not(.pv-live) label')].map(l => txt(l.querySelector('.tg'))); tick(pre + '형', true)(box); });
    const n2 = cnt(pre), b2 = await put(sheet(all, false)); R.f230 = [n1, xp0, lines, a.res.slice(0, 90), n2, [b2.r.people, b2.tags, cnt(pre)], see(pre).filter(v => /형:세대주/.test(v))]; }
  /* 195 · 205 — 표마다 교회 · 직분이 다르게 적힌 분: 새로 넣을 때는 고르지 않으면 비교인, 이미 있는 분은 고르지 않으면 그대로, 고르면 양쪽으로 바뀐다. 맨 위의 재적 수도 고르는 대로 */
  { const pre = '열도', mkb = () => { const h = newHouse({ address: '가상시 열도길 1' }), kid = Object.assign(P0(), { id: uid(), hid: h.id, ord: 1, name: pre + '생', rel: '아들', sex: '남', birth: '2014-01-01', dept: '초등부', status: '재적' }), dad = Object.assign(P0(), { id: uid(), hid: h.id, ord: 0, name: pre + '부', rel: '세대주', sex: '남', birth: '1980-01-01', status: '비교인', dept: '', _mem: '집사 / 타 교회 집사' }); return { houses: [h], people: [dad, kid], visits: [], notes: [], roster: true }; };
    const stat = () => one(pre + '부').map(p => p.status).join(); const pickMem = v => async box => { const s2 = box.querySelector('[data-mem]'); s2.value = v; s2.dispatchEvent(new Event('change')); };
    let top1 = '', top2 = '', opts = null; await put(mkb, async box => { top1 = txt(box.querySelector('.pv')).slice(0, 34); await pickMem('1')(box); top2 = txt(box.querySelector('.pv')).slice(0, 34); }); const s1 = stat();
    await put(mkb, async box => { opts = [...box.querySelector('[data-mem]').options].map(o => o.textContent.slice(0, 16) + (o.selected ? '*' : '')); }); const s2 = stat(); await put(mkb, pickMem('0')); const s3 = stat(); await put(mkb); R.f195 = [top1, top2, s1, opts, s2, s3, stat()]; }
  /* 203 · 204 — 청지기: 삭제 보관함의 심방 · 상담은 보관함 가정의 것, 교인이 없는 가정의 심방은 넣지 못했다고 알린다 */
  { const T2 = { sindo: { fields: [], rows: [{ NAME: '열로갑', DNUM: '007', GOAN: '세대주', SEX: '남', BIRTH: '1970-01-01' }] }, isindo: { fields: [], rows: [{ NAME: '열로을', DNUM: '007', GOAN: '세대주', SEX: '남', BIRTH: '1960-01-01' }] }, sed: { fields: [], rows: [{ DNUM: '007', ADD: '가상시 열로길 7' }, { DNUM: '005', ADD: '가상시 열로길 5' }] }, ised: { fields: [], rows: [{ DNUM: '007', ADD: '가상시 열로길 70' }] },
      sinbaq: { fields: [], rows: [{ DNUM: '007', SBDATE: '2026-07-01', SMEMO: '현재심방' }, { DNUM: '005', SBDATE: '2026-07-01', SMEMO: '빈집심방' }] }, isinbaq: { fields: [], rows: [{ DNUM: '007', SBDATE: '2026-06-01', SMEMO: '보관심방' }] }, isangdam: { fields: [], rows: [{ DNUM: '007', SBDATE: '2026-06-02', SMEMO: '보관상담' }] } };
    const b = buildCC4(T2), hOf = n => b.people.find(p => p.name === n).hid; R.f203 = [b.visits.filter(v => v.hid === hOf('열로갑')).map(v => v.text), b.visits.filter(v => v.hid === hOf('열로을')).map(v => v.text).sort(), b.notes.filter(n => /교인이 한 명도 없는|줄 가운데/.test(n)).map(n => n.slice(0, 46))]; }
  /* 206 — 빈 교적에 나뉘어 온 심방 세 줄: 어느 순서로 와도 새 기록 1건 · 보완 0건(세 줄을 한 건으로) */
  { const pre = '열모', out = []; for (const ord of [[0, 1, 2], [0, 2, 1], [2, 0, 1]]) { const tag = pre + ord.join(''), bh = newHouse(), V = [{ by: '시험 전도사' }, { bible: '시 23편', hymn: '301' }, { by: '시험 전도사', bible: '시 23편', hymn: '301' }];
      const r = applyBundle({ houses: [bh], people: [Object.assign(P0(), { id: uid(), hid: bh.id, name: tag, rel: '세대주', sex: '남', birth: '1970-01-01' })], visits: ord.map(k => Object.assign(V0(bh.id), { id: uid(), date: '2026-07-01', text: '정기심방' }, V[k])), notes: [] }); reindex(); out.push([r.visits, r.vfill, r.vjoin, vis(tag)]); } R.f206 = out; }
  /* 213 — 이름 · 연도가 같은 어머니 카드가 서로 다른 두 장을 합칠 때 생년월일(일까지)과 가정으로 가려 보인다 */
  { const pre = '열보', m1 = mkCard(pre + '모', { sex: '여', birth: '1981-01-01' }), m2 = mkCard(pre + '모', { sex: '여', birth: '1981-02-01' }), k1 = mkCard(pre + '별', { birth: '2006-01-01' }), k2 = mkCard(pre + '별', { birth: '2006-01-01' }); linkParent(k1, 'ma', m1, true); linkParent(k2, 'ma', m2, true); reindex();
    const pl = mergePlan(k1.id, [k2.id]); R.f213 = pl.parClash.map(c => [c.keep.slice(pre.length), c.drop.slice(pre.length)]); }
  /* 218 — 성별을 모르는 외가의 손주("외손주")도 외가로 읽는다 */
  { const pre = '열소'; await put(sheet([row(pre, '외조', '남', '1950-01-01', '외조', '본인', '', 101), row(pre, '손', '', '2012-01-01', '외조', '외손주', '', 101)], false)); const g = one(pre + '손')[0]; R.f218 = [g.rel, kinOf(g.id).map(x => x.term + '/' + x.sure)]; }
  /* 219 · 220 · 222 — 확인 필요한 친척의 촌수는 범위로 / 같은 어머니는 한 번만 권한다 */
  { const pre = '열오'; await put(sheet([row(pre, '부', '남', '1950-01-01', '부', '본인', '', 101), row(pre, '자', '남', '1978-01-01', '부', '아들', '', 101), row(pre, '일', '남', '2008-01-01', '부', '손자', '', 101), row(pre, '이', '남', '2010-01-01', '부', '손자', '', 101)], false));
    const P = one(pre + '일')[0], html = kinBlock(P), tips = [...html.matchAll(/title="([^"]*)"/g)].map(m => m[1].split(' · ')[0]); R.f219 = tips.filter(t => /촌/.test(t)).sort(); }
  { const pre = '열조'; await put(sheet([row(pre, '부', '남', '1953-01-01', '부', '본인', '', 101), row(pre, '모', '여', '1957-01-01', '부', '배우자', '', 101)], false)); await put(sheet([row(pre, '형', '남', '1981-01-01', '형', '본인', '', 202, '모: ' + pre + '모')], false));
    const L = one(pre + '형')[0], A = one(pre + '부')[0]; linkParent(L, 'pa', A, true); reindex(); const html = kinBlock(L); R.f220 = [...html.matchAll(/data-act="kin-sug" data-k="ma"[^>]*>([^<]*)</g)].map(m => m[1]); }
  /* 225 · 227 — 달력: 없는 날짜는 버리고 세며, 시각 · 끝 날짜를 알 수 없으면 시작한 날에 시각 없이. 앞의 3,000줄이 깨져 있어도 뒤의 멀쩡한 줄은 살린다 */
  { const c = calClean([{ d: '2026-02-30', title: '없는 날' }, { d: '2026-12-03', e: '2026-13-01', title: '끝이 없는 달' }, { d: '2026-12-04', t: '27:72', title: '없는 시각' }, { d: '2026-12-05', t: '09:30', title: '멀쩡' }]);
    const big = calClean(Array.from({ length: 3000 }, () => ({ title: '날짜 없음' })).concat([{ d: '2026-12-06', title: '마지막 하나' }])); R.f225 = [c.map(x => [x.d, x.e, x.t]), c.bad, c.odd, big.length, big.bad]; }

  return R;
}
