/* 14차 바깥 검토(5c0764f 기준 — 발견 340~373과 다시 본 항목)의 재현 자료. 모두 지어낸 이름 · 번호 · 주소. tests/regress.py가 체험 모드에서 이 함수를 실행한다. */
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
  /* 343 — 이사 전후 같은 학생(한 번 확인) + 합본을 되풀이 */
  { const pre = '사일', S = o => st('youth', Object.assign({ name: pre + '별', birth: '2012-01-01', father: pre + '솔빛', mother: pre + '별빛', guardianPhone: T + '3333' }, o)),
      A = S({ phone: T + '1111', address: '가상시 가짜로 101동 202호', note: '가상 이사 전' }), B = S({ phone: T + '2222', address: '가상시 가짜로 103동 304호', note: '가상 이사 후', school: '모의중' });
    await put(() => buildCBCS([A])); const a2 = await put(() => buildCBCS([B]), tick(pre + '별', true)); const n0 = cnt(pre);
    await put(() => buildCBCS([B])); await put(() => buildCBCS([B])); const n1 = cnt(pre); const seq = [];
    for (let i = 0; i < 3; i++) { await put(() => buildCBCS([A, B])); seq.push(cnt(pre)); } for (let i = 0; i < 3; i++) { await put(() => buildCBCS([B, A])); seq.push(cnt(pre)); }
    R.f343 = [a2.lines.map(l => l.slice(0, 50)), n0, n1, seq, homes(pre)]; }
  { const pre = '사일삼', S = o => st('youth', Object.assign({ name: pre + '별', birth: '2012-01-01', father: pre + '솔빛', mother: pre + '별빛', guardianPhone: T + '3333' }, o)),
      A = S({ phone: T + '1111', address: '가상시 가짜로 101동 202호', note: '가상 이사 전' }), B = S({ phone: T + '2222', address: '가상시 가짜로 103동 304호', note: '가상 이사 후', school: '모의중' });
    await put(() => buildCBCS([A])); const a2 = await put(() => buildCBCS([A, B]), tick(pre + '별', true)); const n1 = cnt(pre); await put(() => buildCBCS([A, B])); await put(() => buildCBCS([B, A]));
    R.f343b = [a2.tags, n1, cnt(pre), homes(pre)]; }
  /* 344 — 생일이 덜 적힌 동명 학생(휴대폰 · 주소 모두 다름) */
  { const out = []; for (const [k, b2] of [['가', ''], ['나', '2012'], ['다', '2012-01']]) { const pre = '사이' + k, S = o => st('youth', Object.assign({ name: pre + '별' }, o)),
      A = S({ birth: '2012-01-01', phone: T + '1111', address: '가상시 가짜로 101동 202호' }), B = S({ birth: b2, phone: T + '2222', address: '가상시 가짜로 103동 304호', school: '모의중', note: '둘메모', father: '가솔빛' });
    await put(() => buildCBCS([A])); const a = await put(() => buildCBCS([B])); const f = one(pre + '별').find(p => p.phone.endsWith('1111')) || {};
    out.push([cnt(pre), a.res, a.tags, f.school || '', f.note || '']); } R.f344 = out; }
  /* 347 — 모름 · 미정이 연도까지 적힌 신급을 밀어내지 않는다 */
  { const pre = '사칠', S = o => st('youth', Object.assign({ name: pre + '별', birth: '2012-01-01', classId: '중1' }, o)), X = S({ faith: '입교', faithYear: '2021' });
    R.f347 = ['모름', '미정', ''].map(w => [[X, S({ faith: w })], [S({ faith: w }), X]].map(L => buildCBCS(L).people[0].faith)); }
  /* 349 — 같은 주소 세 줄 같은 날 심방, 동거 → 분가: 합본 순서와 상관없이 같은 결과 */
  { const out = []; for (const rev of [false, true]) { const pre = rev ? '사구역' : '사구정', rows = [row(pre, '부', '남', '1953-01-01', '부', '본인', '', 101, '', '2026-10-01'), row(pre, '형', '남', '1981-01-01', '부', '아들', '', 101, '', '2026-10-01'), row(pre, '형', '남', '1981-01-01', '형', '본인', '', 101, '', '2026-10-01'), row(pre, '형처', '여', '1985-01-01', '형', '배우자', '', 101), row(pre, '손', '남', '2012-01-01', '형', '아들', '', 101)], L = rev ? rows.slice().reverse() : rows;
    const a1 = await put(sheet(L, false), box => sel(box, 'select[data-live]', pre + '형', 'one')); const s1 = see(pre);
    const a2 = await put(sheet(L, false), box => sel(box, 'select[data-live]', pre + '형', 'two')); const s2 = see(pre); await put(sheet(L, false)); await put(sheet(L, false));
    out.push([a1.lv, s1, a2.lv, s2, see(pre), cnt(pre), vis(pre)]); } R.f349 = out; }
  /* 350 — 주소가 다른 두 집: 옛 아들 줄 · 지금 세대주 줄에만 같은 날 심방 */
  { const out = []; for (const how of ['old', 'now', 'mix', 'rev']) { const pre = '사오' + how, old = [row(pre, '부', '남', '1953-01-01', '부', '본인', '', 101), row(pre, '형', '남', '1981-01-01', '부', '아들', '', 101, '', '2026-10-01')],
      now = [row(pre, '형', '남', '1981-01-01', '형', '본인', '', 202, '', '2026-10-01'), row(pre, '형처', '여', '1985-01-01', '형', '배우자', '', 202), row(pre, '손', '남', '2012-01-01', '형', '아들', '', 202)];
    const seq = how === 'old' ? [old, now] : how === 'now' ? [now, old] : how === 'mix' ? [[...old, ...now]] : [[...now, ...old].reverse()];
    for (let i = 0; i < 3; i++) for (const s of seq) await put(sheet(s, false)); out.push([how, cnt(pre), homes(pre), visD(pre)]); } R.f350 = out; }
  /* 353 — 생일 · 배우자가 다른 세대주를 같은 전화로 잇지 않는다 */
  { const pre = '사삼', a = [row(pre, '이른', '남', '1982-01-01', '이른', '본인', '0000', 202, '', '2026-10-02'), row(pre, '봄결', '여', '1985-01-01', '이른', '배우자', '', 202), row(pre, '한별', '남', '2012-01-01', '이른', '아들', '', 202)],
      b2 = [row(pre, '이른', '남', '1979-01-01', '이른', '본인', '0000', 202, '', '2026-11-27'), row(pre, '새별', '여', '1980-01-01', '이른', '배우자', '', 202)];
    await put(sheet(a, false)); const r = await put(sheet(b2, false)); R.f353 = [r.tags, r.res, see(pre), cnt(pre), homes(pre)]; }
  /* 345 · 346 — 한글 학생 표: 친조모 · 외조모 이름이 같아도 두 분 · 따로 둔 외가에 학생 주소를 옮겨 적지 않는다 */
  { const keep = window.hwpStudents; window.hwpStudents = d => ({ students: JSON.parse(JSON.stringify(d.students)), blank: 0, noPic: 0 }); const out = [];
    try { for (const [k, rev] of [['가', 0], ['나', 1]]) { const pre = '사사' + k, fam0 = [{ name: pre + '솔빛', rel: '친조부', birth: '1953-01-01', church: '', etc: '' }, { name: pre + '별빛', rel: '친조모', birth: '1957-01-01', church: '', etc: '' }, { name: pre + '별빛', rel: '외조모', birth: '1955-01-01', church: '', etc: '' }];
        const F = rev ? fam0.slice().reverse() : fam0; for (let i = 0; i < 3; i++) await put(() => buildHwp([{ name: '가상 명단', students: [{ name: pre + '한별', sex: '남', birth: '2012-01-01', phone: '', hobby: '', school: '', faith: '', address: '가상시 도로 888', memo: '', fam: F }] }], '중고등부'));
        out.push([cnt(pre), homes(pre), see(pre)]); } } finally { window.hwpStudents = keep; } R.f345 = out; }
  /* 358 · 359 — 뺀 칸 지우기 */
  R.f358 = [trainList('초등부 졸업·진급예배 수료(17)'), oldPlan(Object.assign(P0(), { training: '초등부 졸업·진급예배 수료(17)', career: '초등부 졸업·진급예배 수료 2017' })).trainAdd, trainList('성경공부 수료(17)·새가족 수료(18)'), trainList('찬양·예배학교 수료(17)')];
  { const clickYes = () => setTimeout(() => { const b = [...document.querySelectorAll('#modal button')].find(x => /지우기/.test(x.textContent)); if (b) b.click(); }, 30), last = () => txt(document.querySelector('#toast'));
    const v0 = S.view; S.view = 'data'; render(); await ACT['d-tidy'](); clickYes(); await ACT['d-tidy-old']();
    const pre = '사오구', [Q] = fam(pre, [['솔', '세대주', '남', '1958-01-01', { career: '가상수상 / 가상다른수상', note: '예전 수상경력: 가상수상' }]]); reindex();
    await ACT['d-tidy'](); const ko = document.querySelector(`#pv-tidy [data-keepold="${Q.id}"]`); if (ko) ko.checked = true;
    clickYes(); await ACT['d-tidy-old'](); await new Promise(r => setTimeout(r, 50)); R.f359 = [!!ko, last(), Q.note]; S.view = v0; render(); }
  const holdSel = (n, v) => box => sel(box, 'select[data-hold]', n, v);
  /* 353 — 위 b1에서 */
  /* 256 · 354 — 공용 번호 · 공통 주소만으로 동명 세대주를 가리지 않는다(배우자를 맞바꾸면) */
  { const out = []; for (const [k, t1, t2, ad] of [['가', '7701', '7701', ''], ['나', '', '', '가상시 은빛로 1']]) { const pre = '사오사' + k;
      const rows = o => [[pre + '주', '남', '1980-01-01', o ? '장로' : '', pre + '주', '본인', t1 ? T + t1 : '', ad, '가상0', '2026-10-01'], [pre + '사랑', '여', '1982-01-01', '', pre + '주', '배우자', '', ad, '', '2026-10-06'], [pre + '주', '남', '1980-01-01', o ? '집사' : '', pre + '주', '본인', t2 ? T + t2 : '', ad, '가상1', '2026-10-02'], [pre + '여린', '여', '1983-01-01', '', pre + '주', '배우자', '', ad, '', '2026-10-07']];
      const asg = m => async box => { for (const [n, v] of m) { const el = [...box.querySelectorAll('[data-amb]')].find(s2 => s2.closest('.lv').textContent.includes(pre + n)); if (el) { el.value = v; el.dispatchEvent(new Event('change')); } } };
      await put(sheet(rows(false), false), asg([['사랑', '0'], ['여린', '1']])); const s0 = [cnt(pre), homes(pre), vis(pre)]; const a = await put(sheet(rows(true), false), asg([['사랑', '1'], ['여린', '0']])); await put(sheet(rows(true), false), asg([['사랑', '1'], ['여린', '0']]));
      out.push([s0, a.res, [cnt(pre), homes(pre), vis(pre)], one(pre + '주').map(p => p.note + ':' + (p.office || '-'))]); } R.f354 = out; }
  /* 355 · 356 — 한 줄의 메모 · 심방일 하나로 동명 세대주의 다른 칸을 채우지 않는다 */
  { const out = []; for (const k of ['가', '나', '다']) { const pre = '사오오' + k, base = ['첫째', '둘째', '셋째'].flatMap((m, n) => [r2(pre, '솔빛', '남', '1980-01-01', '솔빛', '본인', '', '', '가상' + m, `2026-10-0${n + 1}`), r2(pre, ['사랑', '여린', '연빛'][n], '여', '1982-01-01', '솔빛', '배우자', '', '')]);
      await put(sheet2(base, false), async box => { for (const n of ['사랑', '여린', '연빛']) holdSel(pre + n, 'skip')(box); });
      const add = k === '가' ? [r2(pre, '솔빛', '남', '1980-01-01', '솔빛', '본인', '', '', '가상첫째', '2026-10-01'), r2(pre, '솔빛', '남', '1980-01-01', '솔빛', '본인', '', '', '', '2026-10-02', '9123')] : k === '나' ? [r2(pre, '솔빛', '남', '1980-01-01', '솔빛', '본인', '', '', '', '2026-10-01')] : [r2(pre, '솔빛', '남', '1980-01-01', '솔빛', '본인', '', '', '', '2026-10-02')];
      const H3 = ['이름', '성별', '생년월일', '교회직분', '신앙세대주', '세대주와의관계', '핸드폰', '지번 주소', '메모', '최근심방일', '전화번호', '교육내용', '전도회'], extra = k === '가' ? [] : k === '나' ? ['가상학당 수료(22)', '1남전도회'] : ['가상학당 수료(22)', '2남전도회'];
      const a = await put(() => buildSheet([k === '가' ? H2 : H3, ...add.map(r => (k === '가' ? r : r.slice(0, 11).concat(extra)))], false));
      out.push([a.res, a.tags, visD(pre), DB.houses.filter(h => DB.people.some(p => p.hid === h.id && p.name === pre + '솔빛')).map(h => h.tel || '-'), one(pre + '솔빛').map(p => (p.training || '-') + ':' + (p.society || '-'))]); } R.f355 = out; }
  /* 360 — 생일 · 전화 · 주소가 모두 없는 줄도 기존 카드 확인을 건너뛰지 않는다 */
  for (const lite of [false, true]) { const pre = lite ? '사육가' : '사육나', R1 = [pre + '전출', '남', '1986-01-01', '', pre + '전출', '본인', T + '0561', `가상시 ${pre}길 561`, '', ''];
    const one1 = [[pre + '전출', '남', '', '', pre + '전출', '본인', '', '', '옛주소', '']], two = [one1[0], [pre + '전출', '남', '', '', pre + '전출', '본인', '', '', '새주소', '']];
    await put(sheet([R1], true)); const a = await put(sheet(one1, lite)); const n1 = cnt(pre); const c = await put(sheet(two, lite)); R['f360' + (lite ? 'L' : 'F')] = [a.res, a.tags, n1, c.res, cnt(pre)]; }
  /* 316 — 한 줄에만 생일이 있는 두 줄 */
  for (const lite of [false, true]) { const pre = lite ? '사일육가' : '사일육나', tl = T + '0561', R1 = [pre + '전출', '남', '1986-01-01', '', pre + '전출', '본인', tl, `가상시 ${pre}길 561`, '', ''];
    const two = [[pre + '전출', '남', '1986-01-01', '', pre + '전출', '본인', tl, `가상시 ${pre}길 561`, '옛주소', ''], [pre + '전출', '남', '', '', pre + '전출', '본인', tl, `가상시 ${pre}길 562`, '새주소', '']];
    await put(sheet([R1], true)); const a = await put(sheet(two, lite)); const b2 = await put(sheet(two.slice().reverse(), lite)); R['f316' + (lite ? 'L' : 'F')] = [a.res, a.tags, b2.res, cnt(pre), homes(pre)]; }
  /* 362 — 형제의 배우자 이름이 같으면 전화 · 직분이 한 장에 섞이지 않는다 */
  { const out = []; for (const rev of [false, true]) { const pre = rev ? '사육이역' : '사육이정', A = `가상시 ${pre}길 1`, H4 = ['이름', '성별', '생년월일', '교회직분', '신앙세대주', '세대주와의관계', '핸드폰', '지번 주소', '메모', '최근심방일', '전화번호', '배우자', '배우자연락처', '배우자직분'];
      const r4 = (n, sex, b, hd, rel, tel, a, sp, spt, spo) => [pre + n, sex, b, '', pre + hd, rel, tel ? T + tel : '', a, '', '', '', sp ? pre + sp : '', spt ? T + spt : '', spo || ''];
      await put(() => buildSheet([H4, r4('이른', '남', '1981-01-01', '이른', '본인', '0001', '가상시 404'), r4('봄결', '여', '1985-01-01', '이른', '배우자', '', '가상시 404')], false));
      const old = [r4('솔빛', '남', '1953-01-01', '솔빛', '본인', '', A), r4('이른', '남', '1981-01-01', '솔빛', '아들', '0001', A, '가상', '9188', '집사'), r4('가온', '남', '1979-01-01', '솔빛', '아들', '', A, '가상', '4444', '')], L = rev ? old.slice().reverse() : old;
      for (let i = 0; i < 3; i++) await put(() => buildSheet([H4, ...L], false));
      out.push([cnt(pre), homes(pre), one(pre + '가상').map(p => (p.phone || '').slice(-4) + ':' + (p.office || '-') + ':' + p.rel).sort()]); } R.f362 = out; }
  /* 363 — 동명 형제가 남아 있어도 분가한 사람의 옛 배우자를 그 형제의 배우자로 보지 않는다 */
  { const pre = '사육삼', A = '가상시 사육삼길 1';
    await put(sheet2([r2(pre, '이른', '남', '1981-01-01', '이른', '본인', '0001', '가상시 사육삼길 404'), r2(pre, '봄결', '여', '1985-01-01', '이른', '배우자', '', '가상시 사육삼길 404')], false));
    const old = [r2(pre, '솔빛', '남', '1953-01-01', '솔빛', '본인', '', A), r2(pre, '이른', '남', '1981-01-01', '솔빛', '아들', '0001', A, '', '', '', pre + '가상'), r2(pre, '이른', '남', '1979-01-01', '솔빛', '아들', '', A)];
    for (let i = 0; i < 3; i++) await put(sheet2(old, false)); const S = one(pre + '가상')[0], Y = one(pre + '이른').find(p => p.birth === '1979-01-01'), X = one(pre + '이른').find(p => p.birth === '1981-01-01');
    R.f363 = [cnt(pre), homes(pre), S ? kin(pre, S.id) : null, Y ? kin(pre, Y.id).filter(v => v.startsWith('가상')) : null, X ? kin(pre, X.id).filter(v => v.startsWith('가상')) : null, S && (S.links || []).some(v => v === 's~' + X.id)]; }
  /* 364 — 가운데 선이 "확인 필요"이면 증조 · 증손도 확인 필요 */
  { const pre = '사육사', [A] = fam(pre, [['솔빛', '세대주', '남', '1943-01-01']]), [I] = fam(pre, [['이른', '세대주', '남', '1970-01-01']]), [H] = fam(pre, [['한별', '세대주', '남', '1982-01-01']]), [C] = fam(pre, [['초승', '세대주', '남', '2016-01-01']]);
    I.pa = A.id; H.pa = I.id; C.pa = H.id; reindex(); R.f364 = [kin(pre, C.id).sort(), kin(pre, A.id).sort()]; }
  /* 365 — 꼭 열다섯 해 차이 */
  { const pre = '사육오', [F] = fam(pre, [['부', '세대주', '남', '1997-01-01']]), [S] = fam(pre, [['아들', '세대주', '남', '2012-01-01']]); S.pa = F.id; reindex(); const x = kinOf(S.id).find(v => v.p.id === F.id); R.f365 = [x && x.sure, x ? kinWhy(S.id, x) : '']; }
  /* 369 · 370 — 동명 후보 두 분: 기타에 카드 표시로 가려 적고, "확인 필요"는 기타의 띄어쓰기와 상관없다 */
  { const pre = '사칠공', [k0] = fam(pre, [['별', '세대주', '남', '2006-01-01']]), k1 = fam(pre, [['온빛', '세대주', '여', '1981-01-01'], ['별', '아들', '남', '2006-01-01']])[1], k2 = fam(pre, [['온빛', '세대주', '여', '1981-01-01'], ['별', '아들', '남', '2006-01-01']])[1];
    await mergePeople(k0.id, [k1.id, k2.id]); reindex(); const K = one(pre + '별')[0], s0 = candSays(K, 'ma'), n0 = K.note; K.note = K.note.replace('어머니 후보', '어머니  후보'); const s1 = candSays(K, 'ma');
    const [G] = fam(pre, [['다른', '세대주', '남', '2006-01-01', { note: '행사 준비를 도울 어머니 후보 추천 부탁' }]]);
    R.f370 = [(n0.match(/\[카드 /g) || []).length, (K.links || []).filter(v => v.startsWith('mc~')).length, s0, s1, candSays(G, 'ma'), one(pre + '온빛').length]; }
  /* 371 · 357 — 고르는 목록에서 똑같이 보이는 두 줄을 가린다 */
  { const pre = '사칠일', a = fam(pre, [['온빛', '세대주', '여', '1981-01-01']])[0], b2 = fam(pre, [['온빛', '세대주', '여', '1981-01-01']])[0]; const rows = pickRows([a, b2]).map(r => r[1]); R.f371 = [rows[0] !== rows[1], rows.every(t => /카드 /.test(t))]; }
  /* 372 — 부모 · 자녀 카드 표시의 앞 여섯 자가 같아도 두 기록 */
  { const pre = '사칠이', mk = (id, n, rel, sex, b, hid) => Object.assign(P0(), { id, hid, ord: 0, name: pre + n, rel, sex, birth: b, dept: '장년부', status: '재적' });
    const hs = [0, 1, 2, 3, 4, 5].map(() => { const h = newHouse(); DB.houses.push(h); return h; }); const M = [0, 1, 2].map(k => mk('mmm000000' + k, '온빛', '세대주', '여', '1981-01-01', hs[k].id)), Cs = [0, 1, 2].map(k => mk('ccc000000' + k, '별', '세대주', '남', '2006-01-01', hs[3 + k].id)); Cs.forEach((c, k) => { c.ma = M[k].id; }); DB.people.push(...M, ...Cs); reindex();
    await mergePeople(Cs[0].id, [Cs[1].id, Cs[2].id]); reindex(); const K = IDX.person.get('ccc0000000'); R.f372 = (K.note.match(/\[카드 [^\]]+\]/g) || []); }
  /* 366 — 다듬기: "같은 사람" 다음 줄의 "다른 사람"도 남는다 */
  { const pre = '사육육', [A0, Y0] = fam(pre, [['솔빛', '세대주', '남', '1953-01-01'], ['이른', '아들', '남', '1981-01-01']]), [Y1] = fam(pre, [['이른', '세대주', '남', '1981-01-01', { phone: T + '1122' }], ['봄결', '배우자', '여', '1985-01-01']]), [Y2] = fam(pre, [['이른', '세대주', '남', '1981-01-01', { phone: T + '1133' }], ['여울', '배우자', '여', '1984-01-01']]);
    const v0 = S.view; S.view = 'data'; render(); await ACT['d-tidy'](); const sels = [...document.querySelectorAll('#pv-kd [data-kd]')].filter(el => el.dataset.kd.startsWith(Y0.id + '|'));
    sels.forEach(el => { el.value = el.dataset.kd.endsWith(Y1.id) ? 'same' : 'diff'; }); const hint = [...document.querySelectorAll('#pv-kd li .hint')].map(txt).filter(t => t.includes(pre)); await ACT['d-kd-go'](); reindex();
    const Y = IDX.person.get(Y1.id), Z = IDX.person.get(Y2.id); await ACT['d-tidy'](); const again = [...document.querySelectorAll('#pv-kd [data-kd]')].filter(el => [Y1.id, Y2.id].some(id => el.dataset.kd.includes(id))).length;
    R.f366 = [sels.length, !!Y && !!Z && (Y.links || []).includes('x' + Z.id) && (Z.links || []).includes('x' + Y.id), again, hint.length]; S.view = v0; render(); }
  /* 367 · 368 — 지금 가정의 "모" 줄과 다른 옛집 세대주를 어머니로 정하지 않는다 */
  { const pre = '사육칠', [P0x, Y0] = fam(pre, [['라온', '세대주', '여', '1953-01-01'], ['이른', '아들', '남', '1981-01-01']]), [Y1, , M1] = fam(pre, [['이른', '세대주', '남', '1981-01-01'], ['봄결', '배우자', '여', '1985-01-01'], ['느리', '모', '여', '1956-01-01']]);
    const pl = mergePlan(Y1.id, [Y0.id], { stay: true }); const tx = kdParTxt({ c: Y0, o: Y1 }); await kinJoin(Y0.id, Y1.id); reindex(); const Y = IDX.person.get(Y1.id);
    R.f367 = [Y.ma || '', candSays(Y, 'ma'), tx, kin(pre, Y.id).filter(v => /라온|느리/.test(v)).sort()]; }
  /* 348 — 최근 세 줄만으로 분가한 뒤 옛 아들 줄을 "다른 사람"으로: 부모 선이 끊긴다 */
  for (const [pre, sx] of [['사사팔', '남'], ['사사팔모', '여']]) {
    const old = [row(pre, '부', sx, '1953-01-01', '부', '본인', '', 101, '', '2026-10-01'), row(pre, '형', '남', '1981-01-01', '부', '아들', '', 101)];
    const now = [row(pre, '형', '남', '1981-01-01', '형', '본인', '', 101, '', '2026-10-02'), row(pre, '형처', '여', '1985-01-01', '형', '배우자', '', 101), row(pre, '손', '남', '2012-01-01', '형', '아들', '', 101)];
    await put(sheet(now, false)); await put(sheet(old, false)); const s2 = see(pre);
    const a3 = await put(sheet(now, false), async box => sel(box, 'select[data-livehead]', pre + '형', 'two')); const s3 = see(pre);
    const L = () => DB.people.find(p => p.name === pre + '형' && p.rel === '세대주'), k = sx === '남' ? 'pa' : 'ma', by3 = (L() || {})[k + 'By'];
    const a4 = await put(sheet(old, false), apart(pre + '형')); await put(sheet(old, false)); await put(sheet(old, false));
    R['f348' + sx] = [s2, s3, by3, a4.notes.filter(t => /부모 카드/.test(t)), (L() || {})[k] || '', cnt(pre), homes(pre), vis(pre)]; }
  /* 351 — 옛집 기록을 고친 뒤: 새 가정에 넣었다는 안내는 처음 한 번만 */
  { const pre = '사오일', five = T5(pre); await put(sheet(five, false)); legacy(pre); await put(sheet(five, false), async box => sel(box, 'select[data-live]', pre + '형', 'two'));
    const A = DB.people.find(p => p.name === pre + '부'), v2 = DB.visits.find(v => v.hid === A.hid && v.date === '2026-10-02'); if (v2) v2.date = '2026-10-03';
    const n = []; for (let k = 0; k < 3; k++) { const a = await put(sheet(five.slice(2), false)); n.push((a.r.vback || []).length); } R.f351 = [n, visD(pre)]; }
  /* 287 — 합본에서 "한 가정으로"를 골라도 열 살 남짓 차이의 아들 줄을 형제로 바꾸지 않는다 */
  { const pre = '사팔칠', rows = [row(pre, '부', '남', '1953-01-01', '부', '본인', '', 101), row(pre, '형', '남', '1981-01-01', '부', '아들', '', 101), row(pre, '형', '남', '1981-01-01', '형', '본인', '', 101), row(pre, '손', '남', '1991-12-31', '형', '아들', '', 101)];
    const a = await put(sheet(rows, false), box => sel(box, 'select[data-live]', pre + '형', 'one')); const P = one(pre + '손')[0]; R.f287 = [a.lv, see(pre), P ? kin(pre, P.id).sort() : null]; }
  /* 361 — 전화 · 주소 없는 동명 세대주: 배우자를 원래대로 고르면 그대로 넣는다(맞바꾸면 미룬다) */
  { const pre = '사육일', rows = [[pre + '주', '남', '1980-01-01', '장로', pre + '주', '본인', '', '', '가상0', '2026-10-01'], [pre + '사랑', '여', '1982-01-01', '', pre + '주', '배우자', '', '', '', '2026-10-06'], [pre + '주', '남', '1980-01-01', '집사', pre + '주', '본인', '', '', '가상1', '2026-10-02'], [pre + '여린', '여', '1983-01-01', '', pre + '주', '배우자', '', '', '', '2026-10-07']];
    const asg = m => async box => { for (const [n, v] of m) { const el = [...box.querySelectorAll('[data-amb]')].find(s2 => s2.closest('.lv').textContent.includes(pre + n)); if (el) { el.value = v; el.dispatchEvent(new Event('change')); } } };
    await put(sheet(rows, false), asg([['사랑', '0'], ['여린', '1']])); const s0 = [cnt(pre), homes(pre), vis(pre)];
    const a = await put(sheet(rows, false), asg([['사랑', '0'], ['여린', '1']])); const b2 = await put(sheet(rows, false), asg([['사랑', '1'], ['여린', '0']]));
    R.f361 = [s0, a.res, b2.res, [cnt(pre), homes(pre), vis(pre)], one(pre + '주').map(p => p.note + ':' + (p.office || '-')).sort()]; }
  /* 323 — 분가 때 옛집에 둔 심방: 집 · 날짜를 결과에 적는다 */
  { const pre = '사이삼', five = T5(pre); await put(sheet(five, false)); legacy(pre); const a = await put(sheet(five, false), async box => sel(box, 'select[data-live]', pre + '형', 'two')); R.f323 = [a.r.vkeep, a.r.vkeptL]; }
  /* 373 — 한글 학생 표: 제적인 아버지는 고를 수 없으니 "정해 주세요"로 세지 않는다 */
  { const keep = window.hwpStudents; window.hwpStudents = d => ({ students: JSON.parse(JSON.stringify(d.students)), blank: 0, noPic: 0 });
    try { const pre = '사칠삼', [D] = fam(pre, [['이른', '세대주', '남', '1975-01-01', { status: '제적', dept: '' }]]);
      const st3 = ['한별', '온별', '새별'].map((n, k) => ({ name: pre + n, sex: '남', birth: `201${k}-01-01`, phone: '', hobby: '', school: '', faith: '', address: '', memo: '', fam: [{ name: pre + '이른', rel: '부', birth: '1975-01-01', church: ['집사', '권사', '장로'][k], etc: '' }] }));
      const b0 = buildHwp([{ name: '가상 명단', students: st3 }], '중고등부'), box = document.createElement('div'); box.id = 'v14box'; document.body.appendChild(box); previewBundle('#v14box', b0); const T0 = txt(box); box.remove();
      R.f373 = [/정해 주세요 \(1명\)/.test(T0), /그대로 두는 분 \(1명\)/.test(T0), /골라 주세요\./.test(T0), D.status]; } finally { window.hwpStudents = keep; } }

  return R;
}
