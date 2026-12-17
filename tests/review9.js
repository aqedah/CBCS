/* 9차 바깥 검토(발견 141–179)의 재현 자료 — 모두 지어낸 이름 · 번호 · 주소. tests/regress.py가 체험 모드에서 이 함수를 실행한다.
   미리 보기를 실제로 띄워 기본값 그대로(또는 사람이 고른 대로) 가져온다 — 미리 보기 = 결과. */
async () => {
  const R = {}, T = '010-0000-', H = ['이름', '성별', '생년월일', '교회직분', '신앙세대주', '세대주와의관계', '핸드폰', '지번 주소', '메모', '최근심방일'];
  const one = n => DB.people.filter(p => p.name === n), cnt = pre => DB.people.filter(p => p.name.startsWith(pre)).length, homes = pre => new Set(DB.people.filter(p => p.name.startsWith(pre)).map(p => p.hid)).size;
  const nvis = pre => DB.visits.filter(v => DB.people.some(p => p.hid === v.hid && p.name.startsWith(pre))).length, ch = pre => cnt(pre) + '·' + homes(pre);
  const sheet = (rows, lite) => () => buildSheet([H, ...rows], lite);
  const put = async (mk, act) => { const b = mk(), box = document.createElement('div'); box.id = 'n9box'; box.hidden = true; document.body.appendChild(box); previewBundle('#n9box', b); if (act) await act(box, b);
    const txt = e => e.textContent.replace(/\s+/g, ' ').trim(), tags = [...box.querySelectorAll('.pv-near:not(.pv-live):not(.pv-hint) label .tg')].map(txt), lv = [...box.querySelectorAll('.pv-live .lv')].map(l => (l.querySelector('select') || {}).value), hint = [...box.querySelectorAll('.pv-hint label')].map(l => txt(l.querySelector('.tg')) + ' / ' + txt(l.querySelector('.w')));
    const res = txt(box.querySelector('.pv-res')).replace(/^가져오면\s*/, ''), notes = b.notes.slice(), r = applyBundle(b); reindex(); box.remove(); return { r, tags, lv, hint, res, notes }; };
  /* 가정마다 "이름:관계(부=…)(모=…) … | 심방 월-일 | 주소 끝 세 글자" */
  const see = pre => { reindex(); const hs = new Map(), nm = id => (IDX.person.get(id) || { name: pre + '?' }).name.slice(pre.length); DB.people.filter(p => p.name.startsWith(pre)).forEach(p => { if (!hs.has(p.hid)) hs.set(p.hid, []); hs.get(p.hid).push(p); });
    return [...hs.values()].map(f => f.sort((a, b) => a.ord - b.ord).map(p => p.name.slice(pre.length) + ':' + p.rel + (p.pa ? '(부=' + nm(p.pa) + ')' : '') + (p.ma ? '(모=' + nm(p.ma) + ')' : '')).join(' ') + ' | 심방 ' + (IDX.vis.get(f[0].hid) || []).map(v => v.date.slice(5)).sort().join(',') + ' | ' + ((IDX.house.get(f[0].hid) || {}).address || '').slice(-3)).sort(); };
  const kin = (a, b2) => { const x = kinOf(one(a)[0].id).find(y => y.p.name === b2); return x ? x.term + '/' + x.sure : '-'; };
  const pick = (sel, v) => box => { const s = box.querySelector(sel); if (!s) return; s.value = String(v); s.dispatchEvent(new Event('change')); };
  const head = v => pick('.pv-live [data-livehead]', v), line = (box, n, q) => [...box.querySelectorAll(q)].find(x => x.textContent.includes(n));
  const live = (n, v) => box => { const s = line(box, n, '.pv-near label').querySelector('select[data-live]'); s.value = v; s.dispatchEvent(new Event('change')); };
  const amb = (n, v) => box => { const s = line(box, n, '.pv-amb .lv').querySelector('select'); s.value = String(v); s.dispatchEvent(new Event('change')); };
  const untick = n => box => { const c = line(box, n, '.pv-near label').querySelector('input'); if (c.checked) c.click(); }, both = (...fs) => box => fs.forEach(f => f(box));
  /* 아버지 집(101: 부 · 형 · 제)과 두 아들의 집(202: 형 · 형처 · 형손 / 303: 제 · 제처 · 제손). 집마다 최근 심방일이 다르다 */
  const base = (pre, son1, son2) => { const r = (n, sex, y, hd, rel, a, vis, office) => [pre + n, sex, y + '-01-01', office || '', pre + hd, rel, '', `가상시 ${pre}길 ${a}`, '', vis || '']; return {
    old: [r('부', '남', 1953, '부', '본인', 101, '2026-10-01', '장로'), r('형', '남', 1981, '부', son1 || '아들', 101, '2026-10-01'), r('제', '남', 1983, '부', son2 || '아들', 101, '2026-10-01')],
    now: [r('형', '남', 1981, '형', '본인', 202, '2026-10-02'), r('형처', '여', 1985, '형', '배우자', 202, '2026-10-02'), r('형손', '남', 2012, '형', '아들', 202, '2026-10-02'), r('제', '남', 1983, '제', '본인', 303, '2026-10-03'), r('제처', '여', 1984, '제', '배우자', 303, '2026-10-03'), r('제손', '남', 2014, '제', '아들', 303, '2026-10-03')] }; };

  /* 148 — 아들을 "장남 · 차남"으로 적어도 아들과 같다: 옛 → 최근, 최근 → 옛, 한 묶음. 세 번씩 넣어도 7명 · 3가정, 집마다 심방 1건 */
  { let F = base('넘가', '장남', '차남'), o = []; for (let k = 0; k < 3; k++) { await put(sheet(F.old, false)); await put(sheet(F.now, false)); o.push(ch('넘가')); } R.s148 = [o, see('넘가'), kin('넘가형', '넘가형처'), kin('넘가형', '넘가형손'), kin('넘가형', '넘가제')];
    F = base('넘나', '장남', '차남'); o = []; for (let k = 0; k < 3; k++) { await put(sheet(F.now, false)); await put(sheet(F.old, false)); o.push(ch('넘나')); } R.s148.push(o, see('넘나'));
    F = base('넘다', '장남', '차남'); await put(sheet([...F.old, ...F.now], false)); R.s148.push(ch('넘다'), see('넘다')); }

  /* 150 — 주소가 같은 3대: 부모 먼저 · 최근 먼저 · 한 파일, 모두 4명 · 1가정(아들의 가족은 며느리 · 손자로). "따로 두 가정"을 고르면 4명 · 2가정 */
  { const mk = pre => { const q = (n, sex, y, h2, rel) => [pre + n, sex, y + '-01-01', '', pre + h2, rel, '', '가상시 넘동길 77', '', '']; return { a: [q('부', '남', 1953, '부', '본인'), q('형', '남', 1981, '부', '아들')], l: [q('형', '남', 1981, '형', '본인'), q('형처', '여', 1985, '형', '배우자'), q('형손', '남', 2012, '형', '아들')] }; };
    let F = mk('넘라'), o = []; for (let k = 0; k < 2; k++) { await put(sheet(F.a, false)); await put(sheet(F.l, false)); o.push(ch('넘라')); } const s1 = [o, see('넘라')];
    F = mk('넘마'); o = []; let t0 = null; for (let k = 0; k < 2; k++) { await put(sheet(F.l, false)); const a = await put(sheet(F.a, false)); if (!k) t0 = [a.tags, a.res]; o.push(ch('넘마')); } const s2 = [o, see('넘마'), t0];
    F = mk('넘바'); o = []; for (let k = 0; k < 2; k++) { await put(sheet([...F.a, ...F.l], false)); o.push(ch('넘바')); } const s3 = [o, see('넘바')];
    F = mk('넘사'); await put(sheet(F.l, false)); const b2 = await put(sheet(F.a, false), live('넘사형', 'two')), b3 = await put(sheet(F.a, false)); const s4 = [b2.tags, see('넘사'), b3.res];
    F = mk('넘아'); const d = await put(sheet([...F.a, ...F.l], false), live('넘아형', 'two')); const s5 = [d.tags, see('넘아')];
    R.s150 = [s1, s2, s3, s4, s5]; }

  /* 151 — 옛 명단(주소를 남기지 않음)의 아들이 혼자 세대주로 온다: 기본은 보류(아버지 집의 주소 · 심방에 손대지 않는다). "분가"를 고르면 혼자 서고 주소 · 심방이 그 집에, "함께 삶"을 고르면 아버지 집에 */
  { const out = {}; for (const [pre, v] of [['넘자', ''], ['넘차', 'two'], ['넘카', 'one']]) { const F = base(pre), solo = [F.now[0]]; await put(sheet(F.old, true)); const a = await put(sheet(solo, false), v ? head(v) : null), b2 = await put(sheet(solo, false), v ? head(v) : null); out[v || 'hold'] = [a.lv, a.res, b2.res, see(pre)]; } R.s151 = out; }

  /* 152 — 열다섯 살 경계: 14년 · 꼭 15년 차이는 부모 · 자녀로 보지 않아 가르지 않고(2명 · 1가정), 16년 · 15년 하루 차이는 분가(3명 · 2가정) */
  { const run = async (pre, pb, cb) => { await put(sheet([[pre + '부', '남', '1950-01-01', '', pre + '부', '본인', '', '', '', ''], [pre + '형', '남', pb, '', pre + '부', '아들', '', '', '', '']], true));
      await put(sheet([[pre + '형', '남', pb, '', pre + '형', '본인', '', '', '', ''], [pre + '아이', '남', cb, '', pre + '형', '아들', '', '', '', '']], true)); return ch(pre); };
    R.s152 = [await run('넘타', '1981-01-01', '1995-01-01'), await run('넘파', '1981-01-01', '1996-01-01'), await run('넘하', '1981-01-01', '1997-01-01'), await run('넘거', '1981-01-01', '1996-01-02')]; }

  /* 153 — "보호자"로 적힌 사람이 자기 가정의 세대주로도 온다 / 154 — 옛집에 며느리로 있던 분이 아들의 집 배우자로 온다: 두 순서 모두 4명 · 2가정 */
  { const mk = (pre, rel3) => ({ a: [[pre + '부', '남', '1953-01-01', '', pre + '부', '본인', '', `가상시 ${pre}길 101`, '', '2026-10-01'], [pre + '형', '남', '1981-01-01', '', pre + '부', rel3 ? '아들' : '보호자', '', `가상시 ${pre}길 101`, '', '2026-10-01']].concat(rel3 ? [[pre + '형처', '여', '1985-01-01', '', pre + '부', '며느리', '', `가상시 ${pre}길 101`, '', '2026-10-01']] : []),
      l: [[pre + '형', '남', '1981-01-01', '', pre + '형', '본인', '', `가상시 ${pre}길 202`, '', '2026-10-02'], [pre + '형처', '여', '1985-01-01', '', pre + '형', '배우자', '', `가상시 ${pre}길 202`, '', '2026-10-02'], [pre + '형손', '남', '2012-01-01', '', pre + '형', '아들', '', `가상시 ${pre}길 202`, '', '2026-10-02']] });
    const run = async (pre, rel3, lFirst) => { const F = mk(pre, rel3), o = []; for (let k = 0; k < 2; k++) { await put(sheet(lFirst ? F.l : F.a, false)); await put(sheet(lFirst ? F.a : F.l, false)); o.push(ch(pre)); } return [o, see(pre)]; };
    R.s153 = [await run('넘너', false, false), await run('넘더', false, true)]; R.s154 = [await run('넘러', true, false), await run('넘머', true, true)];
    /* 옛 명단을 주소 없이 먼저 넣은 경우: 기본은 보류 3줄, "분가"를 고르면 며느리 카드가 배우자로 옮겨 가고(새 카드 없이) 손자만 새로 */
    const F = mk('넘버', true); await put(sheet(F.a, true)); const a = await put(sheet(F.l, false)), s1 = see('넘버'), b2 = await put(sheet(F.l, false), head('two')), c = await put(sheet(F.l, false)), d = await put(sheet(F.a, true));
    R.s154.push([a.lv, a.res, s1, b2.res, see('넘버'), c.res, d.res]); }

  /* 155 · 163 — 아버지의 지금 배우자를 어머니로 저장하지 않는다(아버지 카드만 잇고, 그 배우자는 "확인 필요"). 부모 카드를 잇는 사람 수는 세 순서 모두 미리 보기에 나온다 */
  { const mk = pre => ({ a: [[pre + '부', '남', '1953-01-01', '', pre + '부', '본인', '', `가상시 ${pre}길 101`, '', ''], [pre + '새모', '여', '1957-01-01', '', pre + '부', '배우자', '', `가상시 ${pre}길 101`, '', ''], [pre + '형', '남', '1981-01-01', '', pre + '부', '아들', '', `가상시 ${pre}길 101`, '', '']],
      l: [[pre + '형', '남', '1981-01-01', '', pre + '형', '본인', '', `가상시 ${pre}길 202`, '', ''], [pre + '형처', '여', '1985-01-01', '', pre + '형', '배우자', '', `가상시 ${pre}길 202`, '', ''], [pre + '형손', '남', '2012-01-01', '', pre + '형', '아들', '', `가상시 ${pre}길 202`, '', '']] });
    let F = mk('넘서'); await put(sheet(F.a, false)); const a2 = await put(sheet(F.l, false)), s1 = [see('넘서'), kin('넘서형', '넘서새모'), /부모 카드를 잇는 사람 1명/.test(a2.res), a2.r.kin];
    F = mk('넘어'); await put(sheet(F.l, false)); const b2 = await put(sheet(F.a, false)), s2 = [see('넘어'), kin('넘어형', '넘어새모'), /부모 카드를 잇는 사람 1명/.test(b2.res), b2.r.kin];
    F = mk('넘저'); const c = await put(sheet([...F.a, ...F.l], false)), s3 = [see('넘저'), kin('넘저형', '넘저새모'), /부모 카드를 잇는 사람 1명/.test(c.res), kin('넘저형손', '넘저형처')];
    R.s155 = [s1, s2, s3]; }

  /* 161 — "다른 사람"으로 정한 줄은 옛 명단과 최근 명단을 한 파일로 다시 넣어도 그대로 두 사람이다(미리 보기에서 정한 것 · 다듬기에서 정한 것) */
  { let F = base('넘처'); await put(sheet(F.now, true)); await put(sheet(F.old, true), untick('넘처형')); const n1 = cnt('넘처'); await put(sheet(F.old, true)); const n2 = cnt('넘처'), a = await put(sheet([...F.old, ...F.now], true)); const s1 = [n1, n2, cnt('넘처'), a.r.people, see('넘처')];
    F = base('넘커'); const nob = F.old.map((r, i) => (i ? [r[0], r[1], '', ...r.slice(3)] : r)); await put(sheet(F.now, true)); await put(sheet(nob, true)); const d = kinDupes().filter(x => x.c.name.startsWith('넘커'));
    d.forEach(x => { [[x.c, x.o], [x.o, x.c]].forEach(([p, q]) => { p.links = (p.links || []).concat('x' + q.id); }); }); reindex(); const b2 = await put(sheet([...nob, ...F.now], true));
    R.s161 = [s1, [d.length, cnt('넘커'), b2.r.people, homes('넘커')]]; }

  /* 143 · 169 — 같은 날 같은 소견의 심방이 칸을 나눠 여러 번 와도 한 건으로 모이고(어느 순서든), 채운 것을 센다 */
  { const h = newHouse(); DB.houses.push(h); DB.people.push(Object.assign(P0(), { id: uid(), hid: h.id, name: '넘터심방', rel: '세대주', sex: '남', birth: '1970-01-01', dept: '장년부', status: '재적' })); reindex();
    const mkv = o => Object.assign(V0('x'), { id: uid(), date: '2026-07-01', text: '정기심방' }, o), X = { by: '시험 전도사' }, Y = { bible: '시 23편', hymn: '301' }, Z = { by: '시험 전도사', bible: '시 23편', hymn: '301' };
    const imp = vs => { const bh = newHouse(); return applyBundle({ houses: [bh], people: [Object.assign(P0(), { id: uid(), hid: bh.id, name: '넘터심방', rel: '세대주', sex: '남', birth: '1970-01-01' })], visits: vs.map(v => Object.assign(mkv(v), { hid: bh.id })), notes: [] }); };
    const n = () => (reindex(), (IDX.vis.get(h.id) || []).map(v => [v.by, v.bible, v.hymn].map(x => (x ? 1 : 0)).join('')).join(' ')), wipe = () => { DB.visits = DB.visits.filter(v => v.hid !== h.id); };
    imp([X]); imp([Y]); const r3 = imp([Z]), a = n(); wipe(); imp([Z]); imp([X]); imp([Y]); const b2 = n(); wipe(); imp([X, Y, Z]); const c = n(); wipe(); imp([{}]); const r5 = imp([Z]);
    R.s143 = [a, b2, c, [r3.visits, r3.vfill], [r5.visits, r5.vfill, n()]]; wipe(); }

  /* 141 — 이름 · 생년월일이 같은 세대주 두 분(주소 없음, 전화만 다름)과 배우자 둘: 배우자는 기본 보류. 세대주 없는 세 번째 집을 만들지 않고 심방도 두 건뿐.
     어느 세대주의 가족인지 고르면 4명 · 2가정 · 심방 2건(줄의 순서를 뒤집어 다시 넣어도 그대로). 처음부터 골라 넣어도 같다 */
  { const mk = pre => [[pre + '동명', '남', '1970-01-01', '', pre + '동명', '본인', T + '7701', '', '', '2026-10-01'], [pre + '처일', '여', '1972-01-01', '', pre + '동명', '배우자', '', '', '', '2026-10-01'], [pre + '동명', '남', '1970-01-01', '', pre + '동명', '본인', T + '7702', '', '', '2026-10-02'], [pre + '처이', '여', '1973-01-01', '', pre + '동명', '배우자', '', '', '', '2026-10-02']];
    let pre = '넘퍼', rows = mk(pre); const a = await put(sheet(rows, false)), s1 = [a.lv, a.res, cnt(pre), homes(pre), nvis(pre), a.notes.some(t => /가릴 수 없는 사람 2명/.test(t))];
    const b2 = await put(sheet(rows, false), both(amb(pre + '처일', 0), amb(pre + '처이', 1))), s2 = [b2.res, cnt(pre), homes(pre), nvis(pre), see(pre)];
    const c = await put(sheet([...rows].reverse(), false), both(amb(pre + '처일', 1), amb(pre + '처이', 0))), s3 = [c.r.people, cnt(pre), homes(pre), nvis(pre)];
    pre = '넘허'; rows = mk(pre); const d = await put(sheet(rows, false), both(amb(pre + '처일', 0), amb(pre + '처이', 1))), s4 = [d.res, cnt(pre), homes(pre), nvis(pre), see(pre)];
    /* "따로 둠": 새 가정으로 혼자 서고, 기타에 "확인 필요"와 적혀 있던 최근 심방일을 남긴다(심방 기록은 만들지 않는다) */
    pre = '넘고'; const e = await put(sheet([[pre + '동명', '남', '1970-01-01', '', pre + '동명', '본인', T + '7711', '', '', ''], [pre + '동명', '남', '1971-01-01', '', pre + '동명', '본인', T + '7712', '', '', ''], [pre + '딸', '여', '2001-01-01', '', pre + '동명', '딸', '', '', '', '2026-09-09']], false), amb(pre + '딸', 'alone'));
    R.s141 = [s1, s2, s3, s4, [e.res, homes(pre), nvis(pre), one(pre + '딸')[0].note]]; }

  /* 149 — 예전 CBCS 명단의 학생: 적힌 부모 이름과 주소가 교적부의 한 가정과 맞으면 그 가정에 넣기를 권한다(풀 수 있다). 한쪽 이름만 맞고 주소가 다르면 권하지 않는다 */
  { const home = async pre => { const q = (n, sex, y, h2, rel) => [pre + n, sex, y + '-01-01', '', pre + h2, rel, '', `가상시 ${pre}길 303`, '', '']; await put(sheet([q('제', '남', 1983, '제', '본인'), q('제처', '여', 1984, '제', '배우자')], false)); };
    const stu = (pre, n, f, m, a) => () => buildCBCS([{ d: 'elem', s: { name: pre + n, sex: '남', birth: '2014-01-01', father: pre + f, mother: pre + m, address: `가상시 ${pre}길 ${a}` } }]);
    await home('넘노'); const a = await put(stu('넘노', '손', '제', '제처', 303)), s1 = [a.hint, a.res, see('넘노'), kin('넘노손', '넘노제')], b2 = await put(stu('넘노', '손', '제', '제처', 303));
    await home('넘도'); const c = await put(stu('넘도', '손', '제', '제처', 303), box => { box.querySelector('[data-hint]').click(); }), far = await put(stu('넘도', '남', '제', '다른', 999));
    R.s149 = [s1, [b2.hint, b2.res, cnt('넘노')], [c.hint, c.res, see('넘도').length], [far.hint, homes('넘도')]]; }

  /* 158 — 예전 CBCS: 이름 · 생년월일이 같아도 성별 · 보호자가 다르면 다른 학생(두 순서 모두 둘 다 남는다). 진급으로 두 부서에 있던 같은 학생은 한 번만
     159 — 형제자매 칸의 이름이 같아도 보호자 · 주소가 다르면 한 집으로 묶지 않는다 */
  { const pre = '넘로', st = [{ d: 'youth', s: { name: pre + '동명', birth: '2010-03-03', sex: '남', father: pre + '부일', mother: pre + '모일', address: '가상시 넘로길 1' } }, { d: 'youth', s: { name: pre + '동명', birth: '2010-03-03', sex: '여', father: pre + '부이', mother: pre + '모이', address: '가상시 넘로길 2' } }];
    const b1 = buildCBCS(st), b2 = buildCBCS([...st].reverse()), a = await put(() => buildCBCS(st));
    const mv = buildCBCS([{ d: 'elem', s: { name: pre + '진급', birth: '2012-03-03', sex: '남', father: pre + '부', address: '가상시 넘로길 3' } }, { d: 'youth', s: { name: pre + '진급', birth: '2012-03-03', sex: '남', father: pre + '부', address: '가상시 넘로길 3' } }]);
    R.s158 = [b1.people.map(p => p.sex).sort(), b1.houses.length, b2.people.map(p => p.sex).sort(), b1.notes.some(t => /다른 학생으로 보고 따로/.test(t)), b1.notes.some(t => /한 번만 넣었습니다/.test(t)), [cnt(pre), homes(pre)], [mv.people.length, mv.notes.some(t => /1명은 한 번만/.test(t))]];
    const p2 = '넘모', sib = buildCBCS([{ d: 'youth', s: { name: p2 + '하나', birth: '2010-03-03', sex: '남', father: p2 + '부일', mother: p2 + '모일', address: '가상시 넘모길 11번지', siblings: [p2 + '두울'] } }, { d: 'youth', s: { name: p2 + '두울', birth: '2011-03-03', sex: '남', father: p2 + '부이', mother: p2 + '모이', address: '가상시 넘모길 22번지' } }]);
    const ok = buildCBCS([{ d: 'youth', s: { name: p2 + '세엣', birth: '2010-03-03', sex: '남', father: p2 + '부삼', siblings: [p2 + '네엣'] } }, { d: 'youth', s: { name: p2 + '네엣', birth: '2011-03-03', sex: '남', father: p2 + '부삼' } }]);
    R.s159 = [sib.houses.length, sib.notes.some(t => /한 집으로 묶지 않은 학생: 넘모하나/.test(t)), ok.houses.length]; }

  /* 142 — 한글 학생 표 두 장에 아버지의 교회 · 직분이 다르게 적혀 있으면 미리 보기에서 교인인지 고른다(기본은 비교인, 두 메모는 남는다)
     166 — 외조부 · 외조모와 사는 손주는 외손자로 적고 호칭도 외할아버지 · 외할머니 */
  { const keep = window.hwpStudents; window.hwpStudents = d => ({ students: JSON.parse(JSON.stringify(d.students)), blank: 0, noPic: 0 });
    try { const st = (pre, n, church, etc) => ({ name: pre + n, sex: '남', birth: '2012-01-01', phone: '', hobby: '', school: '', faith: '', address: `가상시 ${pre}길 5`, memo: '', fam: [{ name: pre + '부', rel: '부', birth: '1980-01-01', church, etc }] });
      const mk = pre => () => buildHwp([{ name: '가상 명단', students: [st(pre, '일', '집사', '기도 하나'), st(pre, '이', '타 교회 집사', '기도 둘')] }], '초등부');
      const a = await put(mk('넘보')), f1 = one('넘보부').map(p => [p.status, p.dept, p.office, /기도 하나/.test(p.note) && /기도 둘/.test(p.note)]);
      const b2 = await put(mk('넘소'), pick('[data-mem]', 1)), f2 = one('넘소부').map(p => [p.status, p.dept, p.office]);
      R.s142 = [a.lv, a.notes.some(t => /우리 교회 교인인지/.test(t)), f1, b2.lv, f2, [cnt('넘보'), homes('넘보')]];
      const p3 = '넘오'; await put(() => buildHwp([{ name: '가상 명단', students: [{ name: p3 + '손', sex: '남', birth: '2012-01-01', phone: '', hobby: '', school: '', faith: '', address: '가상시 넘오길 5', memo: '', fam: [{ name: p3 + '외조부', rel: '외조부', birth: '1950-01-01', church: '장로', etc: '' }, { name: p3 + '외조모', rel: '외조모', birth: '1952-01-01', church: '권사', etc: '' }] }] }], '초등부'));
      R.s166 = [see(p3), kin(p3 + '손', p3 + '외조부'), kin(p3 + '손', p3 + '외조모'), kin(p3 + '외조부', p3 + '손')];
    } finally { window.hwpStudents = keep; } }

  /* 167 · 168 — 청지기: 심방 파일 둘은 모두 읽고(순서와 상관없이), 교인 파일 둘은 멈춘다. 가정 번호가 맞지 않는 심방 · 날짜만 있는 심방 · 빈 줄을 알린다 */
  { const dbf = (fields, rows) => { const hl = 32 + 32 * fields.length + 1, rl = 1 + fields.reduce((a, f) => a + f[1], 0), u = new Uint8Array(hl + rl * rows.length + 1), dv = new DataView(u.buffer); u[0] = 3; dv.setUint32(4, rows.length, true); dv.setUint16(8, hl, true); dv.setUint16(10, rl, true);
      fields.forEach((f, i) => { const o = 32 + 32 * i; for (let k = 0; k < f[0].length; k++) u[o + k] = f[0].charCodeAt(k); u[o + 11] = 67; u[o + 16] = f[1]; }); u[32 + 32 * fields.length] = 13;
      rows.forEach((r, i) => { let o = hl + rl * i; u[o++] = 32; fields.forEach(f => { const v = String(r[f[0]] || ''); for (let k = 0; k < f[1]; k++) u[o + k] = k < v.length ? v.charCodeAt(k) : 32; o += f[1]; }); }); return u.buffer; };
    const file = (name, buf) => ({ name, arrayBuffer: async () => buf }), sindo = () => file('sindo._DB', dbf([['DNUM', 6], ['NAME', 10], ['GOAN', 8], ['SEX', 2], ['BIRTH', 10]], [{ DNUM: '007', NAME: 'NumTestA', GOAN: 'head', SEX: 'M', BIRTH: '1970.01.01' }]));
    const sb = (name, rows) => file(name, dbf([['DNUM', 6], ['SBDATE', 10], ['SBMAN', 10], ['SBWHY', 10], ['SMEMO', 40]], rows)), v1 = [{ DNUM: '007', SBDATE: '2026.07.01', SBMAN: 'kim', SMEMO: 'first' }], v2 = [{ DNUM: '007', SBDATE: '2026.07.02', SBMAN: 'kim', SMEMO: 'second' }];
    const two = await readCC4([sindo(), sb('sinbaq._DB', v1), sb('sinbaq2._DB', v2)]), rev = await readCC4([sb('sinbaq2._DB', v2), sindo(), sb('sinbaq._DB', v1)]); let err = ''; try { await readCC4([sindo(), sindo()]); } catch (e) { err = e.message; }
    const lost = await readCC4([sindo(), sb('sinbaq._DB', [{ DNUM: '005', SBDATE: '2026.07.01', SBMAN: 'kim', SMEMO: 'lost' }, { DNUM: '007', SBDATE: '2026.07.03' }, { DNUM: '007' }])]);
    R.s167 = [two.visits.map(v => v.date).sort(), rev.visits.map(v => v.date).sort(), two.notes.some(t => /심방 파일 2개를 함께 읽었습니다/.test(t)), /교인 파일을 둘 고르셨습니다/.test(err)];
    R.s168 = [lost.visits.map(v => [v.date, v.text]), ['넣지 못한 심방 · 상담 1건: 가정 번호 005', '날짜만 적힌 심방 · 상담 1건', '빈 줄 1개'].map(t => lost.notes.some(x => x.includes(t)))]; }

  /* 145 — 수상경력 칸의 글: 신앙 기록은 기타로, 수료 기록은 교육내용으로, 나머지만 지울 것으로 가른다
     146 — 부모 이름의 카드가 둘 이상이면(나이로 한 사람만 남아도) 권하지 않는다 */
  { const p = P0(); p.career = '침례 2020 / 원입 2001 / 2019년 세례 / 새가족 수료 2020 / 개근상'; R.s145 = careerSplit(p);
    const fam1 = (rows) => { const h = newHouse(); DB.houses.push(h); rows.forEach((o, i) => DB.people.push(Object.assign(P0(), { id: uid(), hid: h.id, ord: i, status: '재적', dept: '장년부' }, o))); };
    fam1([{ name: '넘조자식', rel: '세대주', sex: '남', birth: '1981-01-01', note: '부: 넘조아비' }]); fam1([{ name: '넘조아비', rel: '세대주', sex: '남', birth: '1953-01-01' }]); fam1([{ name: '넘조아비', rel: '세대주', sex: '남', birth: '2000-01-01' }]);
    fam1([{ name: '넘초자식', rel: '세대주', sex: '남', birth: '1981-01-01', note: '부: 넘초아비' }]); fam1([{ name: '넘초아비', rel: '세대주', sex: '남', birth: '1953-01-01' }]); reindex(); KINC.key = '';
    const sg = kinSuggest().filter(x => /^넘[조초]/.test(x.p.name)).map(x => x.p.name + '→' + x.parent.name); R.s146 = sg; }

  /* 162 — 이어 둔 아버지 카드가 서로 다른 두 장을 합치면: 계획에 알리고, 남기는 카드의 아버지가 남고 다른 쪽은 기타에 적힌다 */
  { const mk1 = (n, y, extra) => { const h = newHouse(); DB.houses.push(h); const p = Object.assign(P0(), { id: uid(), hid: h.id, name: n, rel: '세대주', sex: '남', birth: y + '-01-01', status: '재적', dept: '장년부' }, extra || {}); DB.people.push(p); return p; };
    const fa = mk1('넘코부일', 1950), fb = mk1('넘코부이', 1952), c1 = mk1('넘코동명', 1981, { pa: fa.id }), c2 = mk1('넘코동명', 1981, { pa: fb.id }); reindex();
    const plan = mergePlan(c1.id, [c2.id]), clash = plan.parClash.map(c => [c.label, c.keep, c.drop]); await mergePeople(c1.id, [c2.id], { lostPhotoOk: true }); reindex(); const left = one('넘코동명');
    R.s162 = [clash, left.length, (IDX.person.get(left[0].pa) || {}).name, /이어 두었던 아버지 카드 넘코부이\(1952-01-01 · 넘코부이 가정\)/.test(left[0].note)]; }

  /* 144 — 없는 날짜 */
  R.s144 = [badDate('2026-02-30'), badDate('2026-02-28'), badDate('2024-02-29'), badDate('2026-13-01')];

  /* 177 — 받은 일정이 깨져 있으면(날짜 없음) 센다 / 178 — 체험판은 주소가 적혀 있어도 지어낸 일정만 쓴다 */
  { const c = calClean([{ d: '2027-01-10', title: '가상 일정' }, { title: '날짜 없음' }, null]), was = DB.cal; DB.cal = 'https://script.google.com/macros/s/FAKE/exec'; const src = [Cal.source('a'), Cal.source('e')]; DB.cal = was; R.s177 = [c.length, c.bad, src]; }
  return R;
}
