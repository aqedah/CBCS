/* 7차 바깥 검토(발견 79–91)의 재현 자료 — 모두 지어낸 이름 · 번호 · 주소. tests/regress.py가 체험 모드에서 이 함수를 실행한다. */
async () => {
  const R = {}, fam = (addr, rows, extra) => { const h = newHouse(); h.address = addr || ''; return Object.assign({ houses: [h], people: rows.map((o, i) => Object.assign(P0(), { id: uid(), hid: h.id, ord: i }, o)), visits: [], notes: [] }, extra || {}); };
  const join = (...bs) => ({ houses: [].concat(...bs.map(b => b.houses)), people: [].concat(...bs.map(b => b.people)), visits: [].concat(...bs.map(b => b.visits)), notes: [] });
  const who = re => DB.people.filter(p => re.test(p.name)).map(p => [p.name, p.birth, p.rel, p.dept].join(' ').trim()).sort(), one = n => DB.people.filter(p => p.name === n);
  const homes = re => new Set(DB.people.filter(p => re.test(p.name)).map(p => p.hid)).size, vis = hid => DB.visits.filter(v => v.hid === hid);
  const V = (hid, o) => Object.assign(V0(hid), o), T = '010-0000-';

  /* 79 — 날짜 · 소견이 같아도 심방자 · 기도제목이 다르면 다른 기록 */
  applyBundle(fam('', [{ name: '칠심방', rel: '세대주', sex: '남', birth: '1980-01-01', phone: T + '7901', dept: '장년부' }]));
  applyBundle(fam('', [{ name: '칠심방', rel: '세대주', sex: '남', birth: '1980-02-02', phone: T + '7902', dept: '장년부' }]));
  { const [a, c] = one('칠심방');
    DB.visits.push(V(a.hid, { date: '2026-12-10', by: '칠목사', bible: '시 1편', hymn: '2', text: '정기심방', pray: '취업' }), V(c.hid, { date: '2026-12-10', by: '칠전도', bible: '롬 1장', hymn: '3', text: '정기심방', pray: '건강' }), V(c.hid, { date: '2026-12-10', by: '칠목사', bible: '시 1편', hymn: '2', text: '정기심방', pray: '취업' }));
    reindex(); await mergePeople(a.id, [c.id]); R.v79 = vis(a.hid).map(v => v.pray).sort(); }
  { const b = fam('', [{ name: '칠심방', rel: '세대주', sex: '남', birth: '1980-01-01' }]); b.visits = [V(b.houses[0].id, { date: '2026-12-10', text: '정기심방' }), V(b.houses[0].id, { date: '2026-12-11', text: '새 심방' })];
    applyBundle(b); R.v79b = vis(one('칠심방')[0].hid).length; }   // 적힌 칸이 모두 같은 기록이 이미 있으면 다시 넣지 않는다(있던 2건 + 새 것 1건)

  /* 80 — 이름 · 생년월일이 같은 남녀: 성별이 빈 줄은 휴대폰 · 주소가 맞는 분에게, 가릴 수 없으면 묻는다. 교적부의 순서와 상관없다 */
  for (const [nm1, order] of [['칠동명', [0, 1]], ['칠동이', [1, 0]]]) {
    const two = [{ name: nm1, rel: '세대주', sex: '남', birth: '1990-01-01', phone: T + '7610', dept: '장년부', _a: '가상시 검토로 761' }, { name: nm1, rel: '세대주', sex: '여', birth: '1990-01-01', phone: T + '7620', dept: '장년부', _a: '가상시 검토로 762' }];
    order.forEach(k => { const o = Object.assign({}, two[k]), a = o._a; delete o._a; applyBundle(fam(a, [o])); });
    applyBundle(fam('가상시 검토로 762', [{ name: nm1, rel: '세대주', birth: '1990-01-01', phone: T + '7620', note: '칠표식' }]));
  }
  R.v80 = ['칠동명', '칠동이'].map(n => one(n).map(p => p.sex + ':' + (p.note || '-')).sort().join(' '));
  { const b = fam('', [{ name: '칠동명', rel: '세대주', birth: '1990-01-01', note: '가릴수없음' }]), t = dryRun(b).trace.get(b.people[0].id); R.v80ask = [t.how, (t.ask || {}).why]; }

  /* 81 — 이름 · 생년월일이 같은 세대주라도 주소와 배우자가 다르면 다른 집 */
  const two81 = () => join(fam('가상시 배움로 731', [{ name: '칠한부', rel: '세대주', sex: '남', birth: '1970-01-01', dept: '장년부' }, { name: '칠한모', rel: '배우자', sex: '여', dept: '장년부' }, { name: '칠아이', rel: '아들', sex: '남', birth: '2015-01-01' }]),
    fam('가상시 배움로 732', [{ name: '칠한부', rel: '세대주', sex: '남', birth: '1970-01-01', dept: '장년부' }, { name: '칠딴모', rel: '배우자', sex: '여', dept: '장년부' }, { name: '칠아기', rel: '딸', sex: '여', birth: '2016-01-01' }]));
  applyBundle(two81()); R.v81 = [homes(/^칠(한부|한모|딴모|아이|아기)$/), who(/^칠(한부|한모|딴모|아이|아기)$/).length];
  { const r2 = applyBundle(two81()); R.v81again = [r2.people, r2.houses, homes(/^칠(한부|한모|딴모|아이|아기)$/), who(/^칠(한부|한모|딴모|아이|아기)$/).length]; }

  /* 82 — 생년월일이 한 줄에만 있어도(부모 집의 자녀 줄에는 없음) 분가는 한 번, 심방은 그 집에만. 줄의 순서 · 다시 가져오기와 상관없다 */
  const run82 = (tag, tel, rev) => {
    applyBundle(fam('가상시 검토로 771', [{ name: tag + '부모', rel: '세대주', sex: '남', birth: '1965-01-01', dept: '장년부' }, { name: tag + '분가', rel: '아들', sex: '남', birth: '1996-01-01', phone: tel, note: '저장메모', dept: '청년부' }]));
    const mk = () => { const a = fam('가상시 검토로 771', [{ name: tag + '부모', rel: '세대주', sex: '남', birth: '1965-01-01' }, { name: tag + '분가', rel: '아들', sex: '남', phone: tel }]), c = fam('가상시 검토로 772', [{ name: tag + '분가', rel: '세대주', sex: '남', birth: '1996-01-01', phone: tel }]);
      c.visits = [V(c.houses[0].id, { date: '2026-12-03', text: '분가 심방' })]; const b = rev ? join(c, a) : join(a, c); if (rev) b.people.reverse(); return b; };
    applyBundle(mk()); const first = [one(tag + '분가').length, one(tag + '분가')[0].rel, homes(new RegExp('^' + tag)), DB.visits.filter(v => v.text === '분가 심방' && DB.people.some(p => p.hid === v.hid && p.name === tag + '부모')).length];
    const r2 = applyBundle(mk()); return [first, [one(tag + '분가').length, r2.people, r2.houses, r2.split, DB.visits.filter(v => v.text === '분가 심방' && DB.people.some(p => p.hid === v.hid && p.name.startsWith(tag))).length]];
  };
  R.v82 = [run82('칠가', T + '7711', false), run82('칠나', T + '7712', true), run82('칠다', '', false)];

  /* 83 — 부모와 함께 사는(주소가 같은) 아들의 가족(생년월일 없음): 며느리 · 손자 · 손녀로 들어가고, 다시 가져와도 늘지 않는다 */
  applyBundle(fam('가상시 검토로 783', [{ name: '칠아버', rel: '세대주', sex: '남', birth: '1960-01-01', dept: '장년부' }, { name: '칠아들', rel: '아들', sex: '남', birth: '1990-01-01', dept: '장년부' }]));
  const b83 = () => fam('가상시 검토로 783', [{ name: '칠아들', rel: '세대주', sex: '남', birth: '1990-01-01' }, { name: '칠며늘', rel: '배우자', sex: '여', phone: T + '8301' }, { name: '칠손이', rel: '아들', sex: '남', phone: T + '8302' }, { name: '칠손녀', rel: '딸', sex: '여', phone: T + '8303' }]);
  applyBundle(b83()); const n83 = [who(/^칠(아버|아들|며늘|손이|손녀)$/).length]; applyBundle(b83()); n83.push(who(/^칠(아버|아들|며늘|손이|손녀)$/).length); const r83 = applyBundle(b83()); n83.push(who(/^칠(아버|아들|며늘|손이|손녀)$/).length, r83.people);
  R.v83 = [n83, ['칠며늘', '칠손이', '칠손녀'].map(n => one(n)[0].rel)];

  /* 84 — 새 세대주의 배우자로 온, 다른 집의 딸(생년월일 없음 · 본인 휴대폰 같음): 새 카드를 만들지 않고 그 집으로 옮긴다 */
  applyBundle(fam('가상시 검토로 841', [{ name: '칠장인', rel: '세대주', sex: '남', birth: '1960-02-02', dept: '장년부' }, { name: '칠따님', rel: '딸', sex: '여', birth: '1995-05-05', phone: T + '8401', dept: '청년부' }]));
  applyBundle(fam('가상시 검토로 842', [{ name: '칠사위', rel: '세대주', sex: '남', birth: '1993-03-03', dept: '장년부' }, { name: '칠따님', rel: '배우자', sex: '여', phone: T + '8401' }]));
  R.v84 = [one('칠따님').length, one('칠따님')[0].rel, one('칠따님')[0].dept, one('칠따님')[0].hid === one('칠사위')[0].hid];
  /* … 근거가 약해(주소만 같음) 물리는 짝은 버리지 않고 묻는다 */
  applyBundle(fam('가상시 검토로 845', [{ name: '칠옛집', rel: '세대주', sex: '남', birth: '1961-01-01', dept: '장년부' }, { name: '칠물음', rel: '딸', sex: '여', dept: '청년부' }]));
  { const b = fam('가상시 검토로 845', [{ name: '칠새집', rel: '세대주', sex: '남', birth: '1991-01-01' }, { name: '칠물음', rel: '딸', sex: '여' }]), t = dryRun(b).trace.get(b.people[1].id); R.v84ask = [t.how, (t.ask || {}).why]; }

  /* 85 — 세대주가 이름으로만 적힌 가족(본인 줄 없음): 그분이 그 집의 아들이면 배우자 → 며느리, 딸 → 손녀 */
  applyBundle(fam('', [{ name: '칠할아', rel: '세대주', sex: '남', birth: '1955-01-01', dept: '장년부' }, { name: '칠본인', rel: '아들', sex: '남', birth: '1988-08-08', dept: '장년부' }]));
  { const b = fam('', [{ name: '칠자매', rel: '배우자', sex: '여' }, { name: '칠아가', rel: '딸', sex: '여' }]); b.houses[0]._to = one('칠본인')[0].hid; b.houses[0]._head = one('칠본인')[0].id; applyBundle(b); }
  R.v85 = ['칠자매', '칠아가'].map(n => one(n)[0].rel + (one(n)[0].hid === one('칠할아')[0].hid ? '' : '(다른 집)'));

  /* 86 — 혼인해 분가한 청년부 부부: 이미 있던 사람도 새로 넣는 배우자도 같은 때에 장년부. 다시 가져오면 바뀌는 것이 없다 */
  applyBundle(fam('가상시 검토로 861', [{ name: '칠어미', rel: '세대주', sex: '여', birth: '1966-06-06', dept: '장년부' }, { name: '칠신랑', rel: '아들', sex: '남', birth: '1997-07-07', dept: '청년부' }]));
  const b86 = () => fam('가상시 검토로 862', [{ name: '칠신랑', rel: '세대주', sex: '남', birth: '1997-07-07', dept: '청년부' }, { name: '칠신부', rel: '배우자', sex: '여', birth: '1998-08-08', dept: '청년부' }]);
  const r86 = applyBundle(b86()), d86 = ['칠신랑', '칠신부'].map(n => one(n)[0].dept), r86b = applyBundle(b86()); R.v86 = [d86, r86.wed, r86b.wed, r86b.people];

  /* 87 — 형의 배우자(며느리)가 있다고 미혼 동생까지 혼인한 것으로 보지 않는다 */
  applyBundle(fam('', [{ name: '칠가장', rel: '세대주', sex: '남', birth: '1958-01-01', dept: '장년부' }, { name: '칠큰형', rel: '아들', sex: '남', birth: '1988-01-01', dept: '장년부', note: '기혼' }, { name: '칠아우', rel: '아들', sex: '남', birth: '1996-01-01', dept: '청년부', note: '미혼' }, { name: '칠막내', rel: '아들', sex: '남', birth: '1999-01-01', dept: '청년부' }, { name: '칠형수', rel: '며느리', sex: '여', birth: '1989-01-01', dept: '장년부' }]));
  applyBundle(fam('', [{ name: '칠외집', rel: '세대주', sex: '남', birth: '1957-01-01', dept: '장년부' }, { name: '칠외동', rel: '아들', sex: '남', birth: '1995-01-01', dept: '청년부' }, { name: '칠외며', rel: '며느리', sex: '여', birth: '1996-01-01', dept: '장년부' }]));
  reindex(); R.v87 = tidyFixes().filter(x => /^칠(아우|막내|외동)$/.test(x.p.name)).map(x => x.p.name).sort();

  /* 88 · 95 — 카드 합치기: 합친 뒤의 가정과 가족을 그대로 알려 준다(배우자가 둘이 되면 알린다, 마지막에 들어가는 가정은 하나) */
  applyBundle(fam('', [{ name: '칠한솔', rel: '세대주', sex: '남', phone: T + '7410', dept: '장년부' }, { name: '칠꽃잎', rel: '배우자', sex: '여', dept: '장년부' }]));
  applyBundle(fam('', [{ name: '칠한솔', rel: '세대주', sex: '남', phone: T + '7420', dept: '장년부' }, { name: '칠여울', rel: '배우자', sex: '여', dept: '장년부' }]));
  reindex(); { const [a, c] = one('칠한솔'), p = mergePlan(a.id, [c.id]); R.v88 = [p.spouses, p.fin.map(q => q.rel + ' ' + q.name)]; }
  applyBundle(fam('', [{ name: '칠셋장', rel: '세대주', sex: '남', dept: '장년부', note: '가' }]));
  applyBundle(fam('', [{ name: '칠셋부', rel: '세대주', sex: '남', birth: '1960-01-01', dept: '장년부' }, { name: '칠셋모', rel: '배우자', sex: '여', dept: '장년부' }, { name: '칠셋장', rel: '아들', sex: '남', dept: '청년부', note: '나' }]));
  applyBundle(fam('', [{ name: '칠셋장', rel: '세대주', sex: '남', dept: '장년부', note: '다' }, { name: '칠셋처', rel: '배우자', sex: '여', dept: '장년부' }]));
  reindex(); { const c = one('칠셋장'), a = c.find(p => famOf(p.hid).length === 1), ids = c.filter(p => p !== a).map(p => p.id), p = mergePlan(a.id, ids), plan = [p.fin.map(q => q.rel + ' ' + q.name), p.left.map(f => f.head + ' ' + f.n)];
    await mergePeople(a.id, ids); const me = one('칠셋장'); R.v95 = [plan, me.length, famOf(me[0].hid).map(q => q.rel + ' ' + q.name), famOf(one('칠셋부')[0].hid).map(q => q.name)]; }

  /* 89 — 사람이 켠 줄은 그분의 카드에 표시를 남겨 다음에도 알아본다. 메모가 같다는 것만으로는 켜지 않는다 */
  applyBundle(fam('가상시 검토로 851', [{ name: '칠이력', rel: '세대주', sex: '남', birth: '1990-01-01', phone: T + '8501', dept: '장년부' }]));
  const b89 = () => join(fam('가상시 검토로 851', [{ name: '칠이력', rel: '세대주', sex: '남', birth: '1990-01-01', phone: T + '8501' }]), fam('가상시 검토로 851', [{ name: '칠이력', rel: '세대주', sex: '남', phone: T + '8502' }]));
  { const b = b89(), t = dryRun(b).trace.get(b.people[1].id); R.v89ask = [t.how, (t.ask || {}).why]; b.fix = new Map([[b.people[1].id, { eid: one('칠이력')[0].id, on: true, why: '' }]]); applyBundle(b);
    const b2 = b89(), t2 = dryRun(b2).trace.get(b2.people[1].id), r2 = applyBundle(b2); R.v89 = [one('칠이력').length, t2.how, t2.why, r2.people]; }
  applyBundle(fam('가상시 검토로 852', [{ name: '칠같메', rel: '세대주', sex: '남', birth: '1991-01-01', phone: T + '8511', dept: '장년부', note: '찬양팀' }]));
  { const b = join(fam('가상시 검토로 852', [{ name: '칠같메', rel: '세대주', sex: '남', birth: '1991-01-01', phone: T + '8511', note: '찬양팀' }]), fam('가상시 검토로 852', [{ name: '칠같메', rel: '세대주', sex: '남', phone: T + '8512', note: '찬양팀' }])), t = dryRun(b).trace.get(b.people[1].id); R.v89memo = [t.how, (t.ask || {}).why]; }

  /* 90 — 같은 학생이 한 묶음에 두 번(같은 명단의 원본과 수정본을 함께 고름): 한 사람으로 */
  { const mk = () => fam('가상시 배움로 901', [{ name: '칠학부', rel: '세대주', sex: '남' }, { name: '칠학생', rel: '아들', sex: '남', birth: '2014-04-04', phone: T + '9001', dept: '초등부' }, { name: '칠학생', rel: '아들', sex: '남', birth: '2014-04-04', phone: T + '9001', dept: '초등부', note: '수정본' }]);
    const b = mk(), d = dryRun(b), r = applyBundle(mk()); R.v90 = [one('칠학생').length, r.people, d.trace.get(b.people[2].id).how, one('칠학생')[0].note]; }

  /* ── 8차 바깥 검토(요약으로 받은 것) ── */
  /* 98 — 오래된 명단(주소를 카드에 넣지 않고 근거로만 씀)에서도, 이름 · 생년월일이 같은 세대주 두 집(배우자가 다름)을 한 집으로 합치지 않는다. 다시 가져와도 그대로 */
  const lite = (addr, rows) => { const b = fam('', rows); b.houses[0]._addr = addr; return b; };
  const two98 = () => join(lite('가상시 배움로 981', [{ name: '팔한부', rel: '세대주', sex: '남', birth: '1970-01-01', dept: '장년부' }, { name: '팔한모', rel: '배우자', sex: '여', dept: '장년부' }]), lite('가상시 배움로 982', [{ name: '팔한부', rel: '세대주', sex: '남', birth: '1970-01-01', dept: '장년부' }, { name: '팔딴모', rel: '배우자', sex: '여', dept: '장년부' }]));
  applyBundle(two98()); R.v98 = [homes(/^팔(한부|한모|딴모)$/), who(/^팔(한부|한모|딴모)$/).length, DB.houses.some(h => '_addr' in h)];
  { const r2 = applyBundle(two98()); R.v98again = [r2.people, r2.houses, homes(/^팔(한부|한모|딴모)$/), who(/^팔(한부|한모|딴모)$/).length]; }

  /* 103 — 사람이 켠 줄의 표시는 그 가정의 줄에만 통한다: 다른 가정의 같은 이름 자녀(생년월일 · 전화 없음)에게 메모가 들어가지 않는다 */
  applyBundle(fam('', [{ name: '팔가장', rel: '세대주', sex: '남', birth: '1960-01-01', dept: '장년부' }, { name: '팔민수', rel: '아들', sex: '남', dept: '초등부' }]));
  applyBundle(fam('', [{ name: '팔나장', rel: '세대주', sex: '남', birth: '1961-01-01', dept: '장년부' }, { name: '팔민수', rel: '아들', sex: '남', dept: '초등부' }]));
  { const kid = head => DB.people.find(p => p.name === '팔민수' && p.hid === one(head)[0].hid);
    const a = fam('', [{ name: '팔가장', rel: '세대주', sex: '남', birth: '1960-01-01' }, { name: '팔민수', rel: '아들', sex: '남', note: '가집메모' }]); a.fix = new Map([[a.people[1].id, { eid: kid('팔가장').id, on: true, why: '' }]]); applyBundle(a);
    applyBundle(fam('', [{ name: '팔나장', rel: '세대주', sex: '남', birth: '1961-01-01' }, { name: '팔민수', rel: '아들', sex: '남', note: '나집메모' }]));
    R.v103 = [kid('팔가장').note, kid('팔나장').note, one('팔민수').length]; }

  /* 104 — 그 표시는 서버에 올리는 사람 문서에도 들어간다(없으면 칸을 만들지 않는다) */
  R.v104 = [personDoc(Object.assign(P0(), { name: '팔표시', links: ['a1', 'b2'] })).links, 'links' in personDoc(Object.assign(P0(), { name: '팔없음' }))];

  /* 126 — 조부모와 사는 진짜 손녀(세대주와 마흔 살 넘게 차이)는 "딸로 바꾸기"에 나오지 않는다. 세대주의 생년월일을 모르면 나오되 꺼 둔 채로 */
  applyBundle(fam('', [{ name: '팔조모', rel: '세대주', sex: '여', birth: '1950-01-01', dept: '장년부' }, { name: '팔이모', rel: '딸', sex: '여', birth: '1995-01-01', dept: '청년부' }, { name: '팔진손', rel: '손녀', sex: '여', birth: '2005-01-01', dept: '청년부' }]));
  applyBundle(fam('', [{ name: '팔할매', rel: '세대주', sex: '여', dept: '장년부' }, { name: '팔언니', rel: '딸', sex: '여', birth: '2006-06-18', dept: '청년부' }, { name: '팔동생', rel: '손녀', sex: '여', birth: '2008-04-27', dept: '중고등부' }]));
  reindex(); R.v126 = tidyFixes().filter(x => x.kind === 'rel' && /^팔/.test(x.p.name)).map(x => x.p.name);

  /* ── 8차 보고서의 나머지(100~140 가운데 함수로 확인할 수 있는 것) ── */
  const cnt = re => who(re).length, askOf = b => { const t = dryRun(b).trace; return b.people.map(q => { const x = t.get(q.id) || {}; return [x.how, (x.ask || {}).why || x.why || '']; }); };
  /* 100 — 부모가 다른 집의 같은 이름 · 같은 생일 자녀: 한 자녀 때문에 두 집을 합치지 않는다(따로 넣든, 한꺼번에 넣든, 다시 넣든) */
  const f100 = (tag, k) => fam('가상시 배움로 10' + k, [{ name: tag + '부' + k, rel: '세대주', sex: '남', dept: '장년부' }, { name: tag + '모' + k, rel: '배우자', sex: '여', dept: '장년부' }, { name: tag + '하봄', rel: '딸', sex: '여', birth: '2011-03-03', phone: T + '8833', dept: '초등부' }]);
  applyBundle(f100('구', 1)); applyBundle(f100('구', 2)); const a100 = [homes(/^구(부|모|하봄)/), cnt(/^구(부|모|하봄)/)]; const r100 = applyBundle(join(f100('구', 2), f100('구', 1)));
  applyBundle(join(f100('십', 1), f100('십', 2))); R.v100 = [a100, [r100.people, homes(/^구(부|모|하봄)/), cnt(/^구(부|모|하봄)/)], [homes(/^십(부|모|하봄)/), cnt(/^십(부|모|하봄)/)]];
  /* 101 — 배우자가 없어도 주소 · 전화가 모두 다른 동명 세대주 두 줄은 두 사람 */
  applyBundle(join(fam('가상시 검토로 891', [{ name: '구선배', rel: '세대주', sex: '남', birth: '1994-09-09', no: '26-01', phone: T + '8920', dept: '청년부' }]), fam('가상시 검토로 892', [{ name: '구선배', rel: '세대주', sex: '남', birth: '1994-09-09', no: '26-02', phone: T + '8930', dept: '장년부', note: '구후배 이력' }])));
  R.v101 = one('구선배').map(q => q.no + ':' + (q.note || '-')).sort();
  /* 102 — 전화는 이분, 주소는 저분을 가리키면 정하지 않고 묻는다 */
  applyBundle(fam('가상시 검토로 761', [{ name: '구교차', rel: '세대주', sex: '남', birth: '1990-01-01', phone: T + '7610', dept: '장년부' }])); applyBundle(fam('가상시 검토로 762', [{ name: '구교차', rel: '세대주', sex: '여', birth: '1990-01-01', phone: T + '7620', dept: '장년부' }]));
  R.v102 = askOf(fam('가상시 검토로 762', [{ name: '구교차', rel: '세대주', birth: '1990-01-01', phone: T + '7610', note: '구표식' }]))[0];
  /* 105 — 가릴 근거가 없는 줄을 사람이 켜서 이었으면, 다시 가져올 때 그 결정을 따른다 */
  applyBundle(fam('가상시 검토로 951', [{ name: '구새별', rel: '세대주', sex: '남', birth: '1980-01-01', phone: T + '9510', dept: '장년부' }])); applyBundle(fam('가상시 검토로 952', [{ name: '구새별', rel: '세대주', sex: '여', birth: '1980-01-01', phone: T + '9520', dept: '장년부' }]));
  { const mk = () => fam('', [{ name: '구새별', rel: '세대주', birth: '1980-01-01', note: '구결정' }]), b = mk(); b.fix = new Map([[b.people[0].id, { eid: one('구새별')[1].id, on: true, why: '' }]]); applyBundle(b); R.v105 = [askOf(mk())[0][0], applyBundle(mk()).people, one('구새별').map(q => q.sex + ':' + (q.note || '-')).sort()]; }
  /* 106 — 새집 세대주 줄에 생년월일이 없어 사람이 켜서 이은 경우에도 분가는 한 번, 심방은 새집에만(순서를 뒤집어도, 다시 가져와도) */
  const run106 = (tag, tel, rev) => {
    applyBundle(fam('가상시 검토로 771', [{ name: tag + '부모', rel: '세대주', sex: '남', birth: '1965-01-01', dept: '장년부' }, { name: tag + '분가', rel: '아들', sex: '남', birth: '1996-01-01', phone: tel, dept: '청년부' }]));
    const mk = () => { const a = fam('가상시 검토로 771', [{ name: tag + '부모', rel: '세대주', sex: '남', birth: '1965-01-01' }, { name: tag + '분가', rel: '아들', sex: '남', birth: '1996-01-01', phone: tel }]), c = fam('가상시 검토로 772', [{ name: tag + '분가', rel: '세대주', sex: '남', phone: tel }]);
      c.visits = [V(c.houses[0].id, { date: '2026-12-03', text: '분가 심방' })]; const b = rev ? join(c, a) : join(a, c); b._own = c.people[0]; return b; };
    const out = [], snap = () => [one(tag + '분가').length, homes(new RegExp('^' + tag)), DB.visits.filter(v => v.text === '분가 심방' && DB.people.some(q => q.hid === v.hid && q.name.startsWith(tag))).length, DB.visits.filter(v => v.text === '분가 심방' && DB.people.some(q => q.hid === v.hid && q.name === tag + '부모')).length];
    const b1 = mk(); b1.fix = new Map([[b1._own.id, { eid: one(tag + '분가')[0].id, on: true, why: '' }]]); applyBundle(b1); out.push(snap()); applyBundle(mk()); out.push(snap()); applyBundle(mk()); out.push(snap()); return out;
  };
  R.v106 = [run106('구가', T + '7721', false), run106('구나', T + '7722', true)];
  /* 107 — 부모와 사는 아들의 본인 줄에 생년월일이 없어도(전화 · 주소가 같음) 새 가정을 만들지 않고 그 집에 가족을 더한다 */
  applyBundle(fam('가상시 검토로 971', [{ name: '구아버', rel: '세대주', sex: '남', birth: '1960-01-01', dept: '장년부' }, { name: '구아들', rel: '아들', sex: '남', birth: '1996-01-01', phone: T + '9711', dept: '장년부' }]));
  const b107 = () => fam('가상시 검토로 971', [{ name: '구아들', rel: '세대주', sex: '남', phone: T + '9711' }, { name: '구며늘', rel: '배우자', sex: '여' }, { name: '구손이', rel: '아들', sex: '남' }, { name: '구손녀', rel: '딸', sex: '여' }]);
  applyBundle(b107()); applyBundle(b107()); R.v107 = [cnt(/^구(아버|아들|며늘|손이|손녀)$/), homes(/^구(아버|아들|며늘|손이|손녀)$/), ['구며늘', '구손이', '구손녀'].map(n => one(n)[0].rel)];
  /* 108 — 본인 줄 없이 세대주를 이름으로만 적은 부부도 둘 다 장년부 */
  applyBundle(fam('가상시 검토로 981', [{ name: '구부친', rel: '세대주', sex: '남', birth: '1962-01-01', dept: '장년부' }, { name: '구청년', rel: '아들', sex: '남', birth: '1997-01-01', dept: '청년부' }]));
  { const b = fam('가상시 검토로 981', [{ name: '구새댁', rel: '배우자', sex: '여', birth: '1999-01-01', dept: '청년부' }, { name: '구애기', rel: '딸', sex: '여', birth: '2018-01-01' }]); b.houses[0]._to = one('구청년')[0].hid; b.houses[0]._head = one('구청년')[0].id; applyBundle(b); }
  R.v108 = [one('구청년')[0].dept, one('구새댁')[0].dept, one('구새댁')[0].rel, one('구애기')[0].rel];
  /* 112 — 가정 합치기도 같은 심방 규칙(모든 칸이 같은 기록만 하나로) */
  applyBundle(fam('', [{ name: '구합일', rel: '세대주', sex: '남', birth: '1970-01-01', dept: '장년부' }])); applyBundle(fam('', [{ name: '구합이', rel: '세대주', sex: '여', birth: '1971-01-01', dept: '장년부' }]));
  { const h1 = one('구합일')[0].hid, h2 = one('구합이')[0].hid, v = o => Object.assign({ date: '2026-12-10', text: '정기심방' }, o); DB.visits.push(V(h1, v({ by: '구목사', pray: '취업' })), V(h2, v({ by: '구전도', pray: '건강' })), V(h2, v({ by: '구목사', pray: '취업' }))); reindex(); await mergeHouses(h1, h2); R.v112 = vis(h1).map(q => q.pray).sort(); }
  /* 113 — 세 장을 합칠 때 심방은 남기는 카드의 마지막 가정으로(합치는 차례와 상관없이) */
  applyBundle(fam('', [{ name: '구셋장', rel: '세대주', sex: '남', dept: '장년부', note: '가' }]));
  applyBundle(fam('', [{ name: '구셋부', rel: '세대주', sex: '남', birth: '1960-01-01', dept: '장년부' }, { name: '구셋모', rel: '배우자', sex: '여', dept: '장년부' }, { name: '구셋장', rel: '아들', sex: '남', dept: '청년부', note: '나', job: '회사원', hobby: '등산', guide: '구인도' }]));
  applyBundle(fam('', [{ name: '구셋장', rel: '세대주', sex: '남', dept: '장년부', note: '다' }, { name: '구셋처', rel: '배우자', sex: '여', dept: '장년부' }]));
  reindex(); { const c = one('구셋장'), a = c.find(q => famOf(q.hid).length === 1); DB.visits.push(V(a.hid, { date: '2026-12-01', text: '취업 심방' })); reindex(); await mergePeople(a.id, c.filter(q => q !== a).map(q => q.id)); const me = one('구셋장')[0]; R.v113 = [vis(me.hid).map(q => q.text), vis(one('구셋부')[0].hid).length, famOf(me.hid).map(q => q.name)]; }
  /* 119 — 생년월일이 없고 전화 · 주소를 카드에 넣지 않는(오래된 명단) 줄도 다시 가져오면 늘지 않는다 */
  { const mk = () => { const b = fam('', [{ name: '구생일', rel: '세대주', sex: '남', dept: '장년부', _ph: T + '7150' }]); b.houses[0]._addr = '가상시 검토로 715'; b.lite = true; return b; }; applyBundle(mk()); applyBundle(mk()); applyBundle(mk()); R.v119 = [one('구생일').length, one('구생일')[0].phone, '_ph' in one('구생일')[0]]; }
  /* 121 — 생년월일 말고도 번호 · 주소가 다르면 "생년월일만 다름"으로 잇지 않고 묻는다 */
  applyBundle(fam('가상시 검토로 870', [{ name: '구교육', rel: '세대주', sex: '남', birth: '1995-07-06', no: '26-11', phone: T + '8701', dept: '장년부' }]));
  { const mk = () => fam('가상시 검토로 873', [{ name: '구교육', rel: '세대주', sex: '남', birth: '1998-09-06', no: '26-12', phone: T + '8701', dept: '장년부', note: '둘째' }]); R.v121 = [askOf(mk())[0], applyBundle(mk()).people, one('구교육').length]; }
  /* 122 · 123 — 교육부 명단: 생년월일이 없는 같은 이름 학생을 한 명으로 줄이지 않고, 보호자가 다르면 주소가 같아도 한 집으로 묶지 않는다 */
  R.v122 = buildCBCS([{ d: 'youth', s: { name: '구아이', sex: '남', father: '구대부', address: '가상시 검토로 801' } }, { d: 'youth', s: { name: '구아이', sex: '여', father: '구소부', address: '가상시 검토로 802' } }]).people.map(q => q.sex).sort();
  R.v123 = buildCBCS([{ d: 'elem', s: { name: '구누이', sex: '여', birth: '2017-01-01', father: '구소부', address: '가상시 검토로 772' } }, { d: 'elem', s: { name: '구동무', sex: '남', birth: '2016-01-01', father: '구대부', address: '가상시 검토로 772' } }]).houses.length;
  /* 124 — 어른 남매(부모 이름 없음): 여동생을 세대주처럼 보지 않는다 → 부모 집의 딸로 들어가고, 혼인했다고 짐작하지 않는다 */
  applyBundle(fam('', [{ name: '구엄마', rel: '세대주', sex: '여', birth: '1970-01-01', dept: '장년부' }, { name: '구오빠', rel: '아들', sex: '남', birth: '1997-01-01', dept: '청년부' }]));
  { const b = buildCBCS([{ d: 'young', s: { name: '구오빠', sex: '남', birth: '1997-01-01', siblings: ['구누나'] } }, { d: 'young', s: { name: '구누나', sex: '여', birth: '2004-01-01', siblings: ['구오빠'] } }]), rels = b.people.map(q => q.name + ' ' + q.rel).sort(); applyBundle(b); reindex(); R.v124 = [rels, one('구누나')[0].rel, one('구누나')[0].hid === one('구엄마')[0].hid, tidyFixes().some(x => x.p.name === '구누나')]; }
  /* 125 — 이미 그 집의 손녀인 학생의 남동생은 손자로(조부의 아들이 아니다) */
  applyBundle(fam('', [{ name: '구조부', rel: '세대주', sex: '남', birth: '1955-01-01', dept: '장년부' }, { name: '구큰손', rel: '손녀', sex: '여', birth: '1998-01-01', dept: '청년부' }]));
  applyBundle(buildCBCS([{ d: 'young', s: { name: '구큰손', sex: '여', birth: '1998-01-01', siblings: ['구작손'] } }, { d: 'elem', s: { name: '구작손', sex: '남', birth: '2016-01-01', siblings: ['구큰손'] } }])); reindex();
  R.v125 = [one('구작손')[0].rel, one('구큰손')[0].rel, tidyFixes().some(x => /^구(큰손|작손)$/.test(x.p.name))];
  /* 127 · 128 · 131 · 137 — 글자를 다듬는 규칙 */
  R.v127 = ['제자훈련 1기', '창세기 12-3', '새가족 수료 2026.5', '성경공부반 수료 26-2', '성경공부반 수료 2026년 0학기', '새가족 수료 2026', '성경공부반 수료(26-2)'].map(normTrain);
  R.v128 = [normFaith('세례 2019년 4월 6일'), normFaith('세례 2019-45-54'), faithKind('세례(예정)'), isBap({ faith: '세례(예정)' }), isBap({ faith: '입교(취소)' }), isBap({ faith: '세례(2019)' })];
  { const q = Object.assign(P0(), { name: '구미상', status: '제적', statusDate: '', statusNote: '구사유' }); setStanding([q], 'keep'); R.v131 = [q.status, q.statusDate, q.statusNote]; }
  R.v137 = [societyLeft({ society: '1여전도회', service: '2여전도회 / 찬양대' }), societyOf({ society: '', service: '전도회 미가입' }), societyOf({ society: '', service: '가선교회 / 가전도회 / 교사' })];

  /* ── 가족 관계(친척): 다른 가정의 조부모 · 삼촌 · 사촌 · 당숙 · 외가까지 찾는다 ── */
  { const mkf = (rows) => { applyBundle(fam('', rows)); }, id = n => one(n)[0].id, link = (c, k, a) => { one(c)[0][k] = id(a); };
    mkf([{ name: '친증조', rel: '세대주', sex: '남', birth: '1925-01-01', dept: '장년부', status: '별세' }]);
    mkf([{ name: '친조부', rel: '세대주', sex: '남', birth: '1950-01-01', dept: '장년부' }, { name: '친조모', rel: '배우자', sex: '여', birth: '1952-01-01', dept: '장년부' }]);
    mkf([{ name: '친종조', rel: '세대주', sex: '남', birth: '1953-01-01', dept: '장년부' }]); mkf([{ name: '친당숙', rel: '세대주', sex: '남', birth: '1980-01-01', dept: '장년부' }]);
    mkf([{ name: '친삼촌', rel: '세대주', sex: '남', birth: '1975-01-01', dept: '장년부' }, { name: '친숙모', rel: '배우자', sex: '여', birth: '1977-01-01', dept: '장년부' }, { name: '친사촌', rel: '아들', sex: '남', birth: '2005-01-01', dept: '청년부' }]);
    mkf([{ name: '친아빠', rel: '세대주', sex: '남', birth: '1978-01-01', dept: '장년부' }, { name: '친엄마', rel: '배우자', sex: '여', birth: '1980-01-01', dept: '장년부' }, { name: '친나', rel: '아들', sex: '남', birth: '2008-01-01', dept: '중고등부' }, { name: '친누이', rel: '딸', sex: '여', birth: '2010-01-01', dept: '중고등부' }]);
    mkf([{ name: '친외모', rel: '세대주', sex: '여', birth: '1952-06-06', dept: '장년부' }]); mkf([{ name: '친이모', rel: '세대주', sex: '여', birth: '1982-01-01', dept: '장년부' }]);
    link('친조부', 'pa', '친증조'); link('친종조', 'pa', '친증조'); link('친당숙', 'pa', '친종조'); link('친삼촌', 'pa', '친조부'); link('친삼촌', 'ma', '친조모'); link('친아빠', 'pa', '친조부'); link('친엄마', 'ma', '친외모'); link('친이모', 'ma', '친외모'); reindex();
    const K = n => Object.fromEntries(kinOf(id(n)).map(x => [x.p.name, x.term.replace(/\(.*\)/, '') + ':' + x.chon + (x.far ? '*' : '')]));
    R.kin = [K('친나'), kinGens(id('친나')), K('친조부')['친나'], K('친엄마')['친조부'], K('친숙모')['친나']]; }
  /* ── 미뤄 두었던 것: 이번에는 보류 · 다른 카드 · 99 · 111 · 133 · 135 · 부모 카드 찾기 ── */
  applyBundle(fam('', [{ name: '보류가장', rel: '세대주', sex: '남', birth: '1970-01-01', dept: '장년부' }]));
  { const b = fam('', [{ name: '보류가장', rel: '세대주', sex: '남', birth: '1970-01-01' }, { name: '보류새댁', rel: '배우자', sex: '여' }, { name: '보류아이', rel: '아들', sex: '남' }]); b.fix = new Map([[b.people[1].id, { skip: true }]]); const r1 = applyBundle(b);
    const b2 = fam('', [{ name: '보류둘째', rel: '세대주', sex: '남', birth: '1971-01-01' }, { name: '보류딸', rel: '딸', sex: '여' }]); b2.fix = new Map([[b2.people[0].id, { skip: true }]]); const r2 = applyBundle(b2);
    R.hold = [r1.skip, one('보류새댁').length, one('보류아이').length, r2.skip, one('보류둘째').length, one('보류딸').length]; }
  applyBundle(fam('', [{ name: '다른하나', rel: '세대주', sex: '남', birth: '1960-01-01', dept: '장년부' }]));
  { const b = fam('', [{ name: '다른이름', rel: '세대주', sex: '남', note: '직접고름' }]); b.fix = new Map([[b.people[0].id, { eid: one('다른하나')[0].id, on: true, why: '직접 고른 카드' }]]); const r = applyBundle(b); R.other = [r.people, one('다른하나')[0].note, one('다른이름').length]; }
  { const H = ['이름', '성별', '생년월일', '신앙세대주', '세대주와의관계', '핸드폰', '지번 주소'], rows = [['구구하늘', '남', '1990-01-01', '구구하늘', '본인', '', '가상시 검토로 771'], ['구구바다', '여', '', '구구하늘', '배우자', '', '가상시 검토로 771'], ['구구하늘', '남', '1990-01-01', '구구하늘', '본인', '', '가상시 검토로 772'], ['구구보라', '여', '', '구구하늘', '배우자', '', '가상시 검토로 772']];
    const snap = () => DB.people.filter(q => /^구구(바다|보라)$/.test(q.name)).map(q => q.name + '@' + DB.people.filter(o => o.hid === q.hid).map(o => o.name).sort().join('+')).sort();
    applyBundle(buildSheet([H, ...rows], false)); const a = [one('구구하늘').length, snap()], r = applyBundle(buildSheet([H, ...rows.slice().reverse()], false)); R.v99 = [a, [r.people, one('구구하늘').length, snap()]]; }
  applyBundle(fam('', [{ name: '심방순서', rel: '세대주', sex: '남', birth: '1966-01-01', dept: '장년부' }]));
  { const mk = o => { const b = fam('', [{ name: '심방순서', rel: '세대주', sex: '남', birth: '1966-01-01' }]); b.visits = o.map(x => V(b.houses[0].id, x)); return b; }, S1 = { date: '2026-11-01', text: '정기심방' }, D1 = { date: '2026-11-01', text: '정기심방', by: '구목사', bible: '시 23편' }, S2 = { date: '2026-11-02', text: '정기심방' }, D2 = { date: '2026-11-02', text: '정기심방', by: '구목사' };
    applyBundle(mk([S1, D1])); applyBundle(mk([D2, S2])); applyBundle(mk([S1, D1, D2, S2])); const hv = vis(one('심방순서')[0].hid); R.v111 = [hv.length, hv.map(x => x.by).sort()]; }
  R.v133 = [badDate('2026-02-30'), badDate('2026-02-28'), badDate('2024-02-29'), badDate('2026-12')];
  { const q = Object.assign(P0(), { name: '옮김', faith: '세례', note: '세례 2019-04-06 / 가기록', career: '' }), m = faithMove(q); R.v135 = [m.faith, m.note]; }
  applyBundle(fam('', [{ name: '찾기아빠', rel: '세대주', sex: '남', birth: '1975-01-01', dept: '장년부' }, { name: '찾기엄마', rel: '배우자', sex: '여', birth: '1977-01-01', dept: '장년부' }]));
  applyBundle(fam('', [{ name: '찾기학생', rel: '아들', sex: '남', birth: '2010-01-01', dept: '초등부', note: '부: 찾기아빠 / 모: 찾기엄마 집사' }])); applyBundle(fam('', [{ name: '찾기둘', rel: '아들', sex: '남', birth: '2011-01-01', dept: '초등부', note: '부: 친삼촌' }])); applyBundle(fam('', [{ name: '찾기셋', rel: '아들', sex: '남', birth: '2012-01-01', dept: '초등부', note: '부: 구구하늘 / 모: 찾기아빠' }]));
  reindex(); R.kinSug = kinSuggest().filter(x => /^찾기/.test(x.p.name)).map(x => x.p.name + ':' + x.k + ':' + x.parent.name).sort();
  /* 분가하면 부모 카드가 저절로 이어진다(82번 자료: 칠가분가는 칠가부모의 집에서 나왔다) */
  R.kinSplit = [one('칠가분가')[0].pa === one('칠가부모')[0].id, kinOf(one('칠가부모')[0].id).some(x => x.p.name === '칠가분가' && x.term === '아들' && x.far)];

  /* ── 분가한 자녀: 사람 · 지금 가정 · 가족 관계를 따로 본다(9차). 가족마다 이름의 앞 두 글자를 달리해 서로 섞이지 않게 한다 ──
     옛 교적: 아버지(세대주, 장로) + 아들 둘. 최근 교적: 큰아들 가정(본인 · 배우자 · 아들), 작은아들 가정(본인 · 배우자 · 아들). 아홉 줄 → 일곱 명 · 세 가정이어야 한다 */
  const FH = ['이름', '성별', '생년월일', '교회직분', '신앙세대주', '세대주와의관계', '핸드폰', '지번 주소'];
  const famSet = pre => { const N = { A: pre + '부', L: pre + '형', M: pre + '제', Y: pre + '형처', P: pre + '형손', W: pre + '제처', O: pre + '제손' }, X = n => `가상시 ${pre}로 ${n}`, r = (n, sex, y, head, rel, a, office) => [n, sex, y + '-01-01', office || '', head, rel, '', X(a)];
    return { N, X, old: [r(N.A, '남', 1953, N.A, '본인', 1, '장로'), r(N.L, '남', 1981, N.A, '아들', 1), r(N.M, '남', 1983, N.A, '아들', 1)],
      now: [r(N.L, '남', 1981, N.L, '본인', 2), r(N.Y, '여', 1985, N.L, '배우자', 2), r(N.P, '남', 2012, N.L, '아들', 2), r(N.M, '남', 1983, N.M, '본인', 3), r(N.W, '여', 1984, N.M, '배우자', 3), r(N.O, '남', 2014, N.M, '아들', 3)] }; };
  /* 미리 보기에서 사람이 하듯: 묻는 줄(같은 이름이 이미 있음)은 모두 "기존 카드에 연결"로 켜고 넣는다. asked: 물은 줄의 수 */
  const putAll = mk => { const b0 = mk(); b0.fix = new Map(); const { trace } = dryRun(b0), b = mk(); b.fix = new Map(); let asked = 0; b0.people.forEach((p, i) => { const t = trace.get(p.id); if (t && t.ask && t.ask.eid) { b.fix.set(b.people[i].id, { eid: t.ask.eid, on: true, why: t.ask.why || '' }); asked++; } }); const r = applyBundle(b); reindex(); return { r, asked }; };
  const famSee = F => { reindex(); const N = F.N, all = Object.values(N), ps = DB.people.filter(p => all.includes(p.name)), L = ps.filter(p => p.name === N.L), P = ps.filter(p => p.name === N.P), key = Object.fromEntries(Object.entries(N).map(([k, v]) => [v, k]));
    const kin = q => Object.fromEntries(kinOf(q.id).filter(x => key[x.p.name]).map(x => [key[x.p.name], x.term.replace(/\(.*\)/, '')]));
    return [ps.length, new Set(ps.map(p => p.hid)).size, L.length === 1 ? kin(L[0]) : 'L×' + L.length, P.length === 1 ? kin(P[0]).O : 'P×' + P.length, ps.filter(p => p.status !== '재적').length]; };
  const visitTo = (name, text) => { const p = one(name)[0]; DB.visits.push(Object.assign(V0(p.hid), { id: uid(), date: '2026-11-11', text })); reindex(); }, visOf = F => Object.fromEntries(['A', 'L', 'M'].map(k => [k, one(F.N[k]).length === 1 ? vis(one(F.N[k])[0].hid).map(v => v.text).join('+') : '?']));
  const sheet = (rows, lite) => () => buildSheet([FH, ...rows], lite);
  R.fam = {};
  { const F = famSet('일가'); putAll(sheet([...F.old, ...F.now], true)); R.fam.one = famSee(F); }                                   // 아홉 줄을 한 번에
  { const F = famSet('이가'); putAll(sheet([...F.old, ...F.now].reverse(), true)); R.fam.rev = famSee(F); }                         // 거꾸로
  { const F = famSet('삼가'), all = [...F.old, ...F.now], mix = [4, 0, 7, 2, 8, 1, 5, 3, 6].map(i => all[i]); putAll(sheet(mix, true)); R.fam.mix = famSee(F); }   // 섞어서
  { const F = famSet('사가'); putAll(sheet(F.old, true)); visitTo(F.N.A, '사가 아버지 집'); putAll(sheet(F.now, true)); R.fam.oldNew = [famSee(F), visOf(F)]; }   // 옛 것 먼저(오래된 명단 방식)
  { const F = famSet('오가'); putAll(sheet(F.now, true)); visitTo(F.N.L, '오가 형 집'); visitTo(F.N.M, '오가 동생 집'); const a = putAll(sheet(F.old, true)); R.fam.newOld = [famSee(F), visOf(F), a.asked, a.r.kin]; }   // 최근 것 먼저
  { const F = famSet('육가'); putAll(sheet(F.old, false)); putAll(sheet(F.now, false)); const x = famSee(F); putAll(sheet(F.now, false)); putAll(sheet(F.old, false)); R.fam.full = [x, famSee(F)]; }   // 모든 칸 가져오기
  { const F = famSet('칠가'), seq = [F.old, F.now, F.old, F.now, [...F.now].reverse(), [...F.old, ...F.now]]; putAll(sheet(F.now, true)); visitTo(F.N.L, '칠가 형 집'); visitTo(F.N.M, '칠가 동생 집'); putAll(sheet(F.old, true)); visitTo(F.N.A, '칠가 아버지 집');
    const news = seq.map(rows => putAll(sheet(rows, true)).r.people); R.fam.repeat = [famSee(F), visOf(F), news]; }                 // 두세 번 되풀이
  /* 섞인 출처: 예전 CBCS 명단(초등부 학생 + 부모 이름) · 주일학교 한글 파일(학생 표) · 옛 엑셀 · 최근 엑셀을 정순과 역순으로 */
  { const runMix = (pre, order) => { const F = famSet(pre), N = F.N, keep = window.hwpStudents;
      const src = { cbcs: () => buildCBCS([{ d: 'elem', s: { name: N.P, sex: '남', birth: '2012-01-01', father: N.L, mother: N.Y, address: F.X(2) } }]),
        hwp: () => { window.hwpStudents = d => ({ students: JSON.parse(JSON.stringify(d.students)), blank: 0, noPic: 0 }); try { return buildHwp([{ name: '가상 명단', students: [{ name: N.O, sex: '남', birth: '2014-01-01', phone: '', hobby: '', school: '', faith: '', address: F.X(3), memo: '', fam: [{ name: N.M, rel: '부', birth: '1983-01-01', church: '', etc: '' }, { name: N.W, rel: '모', birth: '1984-01-01', church: '', etc: '' }] }] }], '초등부'); } finally { window.hwpStudents = keep; } },
        old: sheet(F.old, false), now: sheet(F.now, false) };
      const asked = order.map(k => putAll(src[k]).asked); order.forEach(k => putAll(src[k])); return [famSee(F), asked.reduce((a, c) => a + c, 0)]; };
    R.fam.srcA = runMix('팔가', ['cbcs', 'hwp', 'old', 'now']); R.fam.srcB = runMix('구가', ['now', 'old', 'hwp', 'cbcs']); R.fam.srcC = runMix('십가', ['old', 'cbcs', 'now', 'hwp']); }
  /* 근거 없이 정하지 않는다: 아들 둘 + 손자 둘만 있는 집 — 손자끼리는 형제인지 사촌인지, 아들과 손자는 부자인지 삼촌 · 조카인지 정하지 않는다 */
  applyBundle(fam('', [{ name: '손가부', rel: '세대주', sex: '남', birth: '1950-01-01', dept: '장년부' }, { name: '손가형', rel: '아들', sex: '남', birth: '1978-01-01', dept: '장년부' }, { name: '손가제', rel: '아들', sex: '남', birth: '1980-01-01', dept: '장년부' }, { name: '손가일', rel: '손자', sex: '남', birth: '2008-01-01', dept: '중고등부' }, { name: '손가이', rel: '손자', sex: '남', birth: '2010-01-01', dept: '초등부' }]));
  reindex(); { const k = (n, m) => { const x = kinOf(one(n)[0].id).find(y => y.p.name === m); return x ? x.term + '/' + x.sure : ''; }; R.grandAsk = [k('손가일', '손가이'), k('손가일', '손가형'), k('손가형', '손가일'), k('손가일', '손가부'), k('손가부', '손가일'), k('손가형', '손가제')]; }
  /* 부모 카드는 고른 분만 잇는다 — 그분의 지금 배우자를 다른 쪽 부모로 정하지 않는다(재혼일 수 있다). 그 배우자는 "확인 필요"로 보인다 */
  applyBundle(fam('', [{ name: '재혼부', rel: '세대주', sex: '남', birth: '1955-01-01', dept: '장년부' }, { name: '재혼처', rel: '배우자', sex: '여', birth: '1965-01-01', dept: '장년부' }])); applyBundle(fam('', [{ name: '재혼자', rel: '세대주', sex: '남', birth: '1982-01-01', dept: '장년부' }]));
  reindex(); { const c = one('재혼자')[0], a = one('재혼부')[0], r = linkParent(c, 'pa', a, true); reindex(); const m = kinOf(c.id).find(x => x.p.name === '재혼처'); R.noAuto = [c.pa === a.id, c.ma, !!r.also, m ? m.term + '/' + m.sure : '', kinWhy(c.id, m)]; }
  /* 이미 들어와 있는 카드 두 장: 찾아내기만 하고 저절로 합치지 않는다. "다른 사람"으로 정한 짝은 다시 내지 않는다 */
  applyBundle(fam('', [{ name: '두장부', rel: '세대주', sex: '남', birth: '1950-01-01', dept: '장년부' }, { name: '두장형', rel: '아들', sex: '남', birth: '1980-02-02', dept: '장년부', note: '옛 메모' }, { name: '두장딴', rel: '아들', sex: '남', birth: '1985-03-03', dept: '장년부' }]));
  { const mk = (n, by) => { const h = newHouse(); DB.houses.push(h); DB.people.push(Object.assign(P0(), { id: uid(), hid: h.id, name: n, rel: '세대주', sex: '남', birth: by, dept: '장년부', status: '재적' }), Object.assign(P0(), { id: uid(), hid: h.id, ord: 1, name: n + '처', rel: '배우자', sex: '여', dept: '장년부', status: '재적' })); DB.visits.push(Object.assign(V0(h.id), { id: uid(), date: '2026-10-10', text: n + ' 집 심방' })); };
    mk('두장형', '1980-02-02'); mk('두장딴', '1985'); reindex();
    const d0 = kinDupes().filter(x => /^두장/.test(x.c.name)).map(x => [x.c.name, x.head.name, x.o.rel, x.strong]), n0 = who(/^두장/).length;
    const x = kinDupes().find(y => y.c.name === '두장형'); await kinJoin(x.c.id, x.o.id); reindex();
    const o = one('두장형'), y = kinDupes().find(z => z.c.name === '두장딴'); y.c.links = ['x' + y.o.id]; y.o.links = ['x' + y.c.id];
    R.dupes = [d0, n0, o.length, o[0].rel, o[0].pa === one('두장부')[0].id, o[0].note, famOf(o[0].hid).map(p => p.name), vis(o[0].hid).map(v => v.text), kinDupes().filter(z => /^두장/.test(z.c.name)).length, who(/^두장/).length]; }
  /* 서버에 올리는 사람 문서와 백업 되살리기에도 부모 카드(pa · ma)가 남는다 */
  { const F = famSet('일가'), L = one(F.N.L)[0], A = one(F.N.A)[0], back = fixDB(JSON.parse(JSON.stringify({ v: 2, church: DB.church, lists: DB.lists, houses: DB.houses, people: DB.people, visits: DB.visits }))); R.keepPa = [personDoc(L).pa === A.id, (back.people.find(p => p.id === L.id) || {}).pa === A.id]; }
  /* ── 독립 검증(11296ac) 뒤: 저절로 정해 버리지 않는다 · 정한 것은 기억한다 · 손주의 부모는 적힌 것만 ──
     미리 보기를 실제로 띄워 기본값 그대로(또는 사람이 누른 대로) 가져온다 — 미리 보기 = 결과 */
  { const GH = ['이름', '성별', '생년월일', '교회직분', '신앙세대주', '세대주와의관계', '핸드폰', '지번 주소', '메모'], gsheet = (rows, lt) => () => buildSheet([GH, ...rows], lt), cnt = pre => DB.people.filter(p => p.name.startsWith(pre)).length;
    const put = async (mk, act) => { const b = mk(), box = document.createElement('div'); box.id = 'gvbox'; box.hidden = true; document.body.appendChild(box); previewBundle('#gvbox', b); if (act) act(box);
      const tags = [...box.querySelectorAll('.pv-near label')].map(l => l.querySelector('.tg').textContent + (l.textContent.includes('이 명단의') ? '(명단)' : '')), res = box.querySelector('.pv-res').textContent.replace(/^가져오면\s*/, ''), why = [...box.querySelectorAll('.pv-near label .w')].map(e => e.textContent).join(' / ');
      const r = applyBundle(b); reindex(); box.remove(); return { r, tags, res, why }; };
    const line = (box, name) => [...box.querySelectorAll('.pv-near label')].find(x => x.textContent.includes(name)), tick = (name, on) => box => { const c = line(box, name).querySelector('input'); if (c.checked !== on) c.click(); }, choose = (name, v) => box => { const e = line(box, name).querySelector('select'); e.value = v; e.dispatchEvent(new Event('change')); };
    const marks = n => one(n).map(p => (p.links || []).filter(v => v[0] === 'x' && IDX.person.get(v.slice(1))).length),   /* "다른 사람" 표시('x' + 상대 카드의 id)의 수 */ see = pre => DB.people.filter(p => p.name.startsWith(pre)).map(p => [p.name.slice(pre.length), p.birth.slice(0, 4), p.rel, p.note, p.pa ? IDX.person.get(p.pa).name.slice(pre.length) : ''].join('|')).sort();
    const base = pre => { const r = (n, sex, y, head, rel, a, office) => [pre + n, sex, y ? y + '-01-01' : '', office || '', pre + head, rel, '', `가상시 ${pre}길 ${a}`, '']; return [r('부', '남', 1953, '부', '본인', 1, '장로'), r('형', '남', 1981, '부', '아들', 1), r('제', '남', 1983, '부', '아들', 1), r('형', '남', 1981, '형', '본인', 2), r('형처', '여', 1985, '형', '배우자', 2), r('형손', '남', 2012, '형', '아들', 2), r('제', '남', 1983, '제', '본인', 3), r('제처', '여', 1984, '제', '배우자', 3), r('제손', '남', 2014, '제', '아들', 3)]; };
    const noBirth = rows => rows.map((r, i) => (i ? [r[0], r[1], '', ...r.slice(3)] : r)), G = R.gv = {};
    /* 우선 1 ─ 한 명단 안: (가) 옛 아들 줄에 생년월일이 없고 아버지 · 두 동명인이 번호 하나를 함께 쓴다 → 따로(여섯 명), 메모 · 부모 선을 옮기지 않는다 */
    for (const lt of [true, false]) { const pre = lt ? '독가' : '독나', X = T + (lt ? '5101' : '5102'), a = await put(gsheet([[pre + '부', '남', '1953-01-01', '장로', pre + '부', '본인', X, '가상시 독길 101', ''], [pre + '동명', '남', '', '', pre + '부', '아들', X, '가상시 독길 101', '동명별도성도'], [pre + '둘째', '남', '1983-01-01', '', pre + '부', '아들', '', '가상시 독길 101', ''],
        [pre + '동명', '남', '1981-01-01', '', pre + '동명', '본인', X, '가상시 독길 202', ''], [pre + '며늘', '여', '1985-01-01', '', pre + '동명', '배우자', '', '가상시 독길 202', ''], [pre + '손자', '남', '2012-01-01', '', pre + '동명', '아들', '', '가상시 독길 202', '']], lt));
      G[lt ? 'aLite' : 'aFull'] = [cnt(pre), a.tags, /다른 분도 씁니다/.test(a.why), see(pre).filter(v => /^동명/.test(v))]; }
    /* (나) 이름 · 생년월일 · 성별이 같은데 전화와 주소가 모두 다르다 → 기본은 보류(넣지 않음). 켜면 한 사람(메모 · 아버지 카드), 다시 넣으면 기억한다 */
    { const pre = '독다', rows = [[pre + '부', '남', '1953-01-01', '장로', pre + '부', '본인', T + '5201', '가상시 독길 111', ''], [pre + '동명', '남', '1981-01-01', '', pre + '부', '아들', T + '5202', '가상시 독길 111', '옛집메모'], [pre + '동명', '남', '1981-01-01', '', pre + '동명', '본인', T + '5203', '가상시 독길 222', ''], [pre + '며늘', '여', '1985-01-01', '', pre + '동명', '배우자', '', '가상시 독길 222', '']];
      const a = await put(gsheet(rows, false)), s1 = [cnt(pre), a.tags, a.r.skip, see(pre).filter(v => /^동명/.test(v))], b2 = await put(gsheet(rows, false), tick(pre + '동명', true)), s2 = [cnt(pre), see(pre).filter(v => /^동명/.test(v))], c = await put(gsheet(rows, false));
      G.b = [s1, s2, [c.r.people, c.tags, cnt(pre)]]; }
    /* (다) 따로 넣을 때: 동명 · 함께 쓰는 전화 · 생년월일이 다름 · 한쪽 주소 없음 → 기본은 보류. "다른 사람 · 새 카드"를 고르면 따로 서고 다시 묻지 않는다 / 켜면 같은 사람(분가 유지)이고 다시 넣어도 기억한다 */
    for (const how of ['new', 'same']) { const pre = how === 'new' ? '독라' : '독마', X = T + (how === 'new' ? '5301' : '5302'), old = gsheet([[pre + '부', '남', '1953-01-01', '', pre + '부', '본인', X, '', ''], [pre + '동명', '남', '1982-02-02', '', pre + '부', '아들', X, '', '']], true);
      await put(gsheet([[pre + '동명', '남', '1981-01-01', '', pre + '동명', '본인', X, '가상시 독길 232', ''], [pre + '며늘', '여', '1985-01-01', '', pre + '동명', '배우자', '', '가상시 독길 232', '']], false));
      const a = await put(old), n0 = cnt(pre), b2 = await put(old, how === 'new' ? choose(pre + '동명', 'new') : tick(pre + '동명', true)), n1 = cnt(pre), c = await put(old);
      G[how === 'new' ? 'cNew' : 'cSame'] = [n0, a.tags, a.r.skip, n1, marks(pre + '동명'), [c.r.people, c.r.skip || 0, c.tags, cnt(pre)], see(pre).filter(v => /^동명/.test(v))]; }
    /* 대조: 이름이 다르고 전화만 같은 두 사람은 따로 */
    { await put(gsheet([['독바하나', '남', '1970-01-01', '', '독바하나', '본인', T + '5401', '가상시 독길 301', '']], false)); const a = await put(gsheet([['독바두울', '남', '1970-01-01', '', '독바두울', '본인', T + '5401', '가상시 독길 302', '']], false)); G.ctl = [cnt('독바'), a.tags.length]; }
    /* 우선 2 ─ 다듬기에서 "같은 사람으로 연결하고 분가 유지"로 정리한 뒤 같은 옛 명단을 두 번 더 넣어도 다시 생기지 않는다(부모 카드를 끊어도 줄의 표시로 알아본다). 심방은 그대로 */
    { const pre = '독사', old = gsheet(noBirth(base(pre).slice(0, 3)), true); await put(gsheet(base(pre).slice(3), true)); visitTo(pre + '형', '독사 형 집'); visitTo(pre + '제', '독사 동생 집');
      const a = await put(old), n1 = cnt(pre), d = kinDupes().filter(x => x.c.name.startsWith(pre)), m0 = marks(pre + '형'); for (const x of d) await kinJoin(x.c.id, x.o.id); reindex(); const n2 = cnt(pre), b2 = await put(old), c = await put(old);
      one(pre + '형')[0].pa = ''; one(pre + '제')[0].pa = ''; KINC.key = ''; const e = await put(old);
      G.again = [n1, a.tags, m0, d.length, n2, [b2.r.people, b2.tags], [c.r.people, cnt(pre)], [e.r.people, e.tags, cnt(pre)], ['형', '제'].map(k => vis(one(pre + k)[0].hid).map(v => v.text).join('+')), new Set(DB.people.filter(p => p.name.startsWith(pre)).map(p => p.hid)).size]; }
    /* 손으로 적은 카드(명단의 표시가 없다)를 다듬기에서 합친 경우: 그분의 카드에 이어진 부모 카드로 알아본다 */
    { const pre = '독하', old = gsheet(noBirth(base(pre).slice(0, 3)), true); await put(gsheet(base(pre).slice(3), true)); await put(old); const d = kinDupes().filter(x => x.c.name.startsWith(pre)); d.forEach(x => { x.c.links = []; }); for (const x of d) await kinJoin(x.c.id, x.o.id); reindex();
      const b2 = await put(old), n = cnt(pre);
      /* 정한 것을 이름만 같은 다른 사람에게 쓰지 않는다: 다른 아버지의 아들 줄(같은 이름 · 생년월일 없음)은 그분으로 잇지 않고 풀어 둔 채 묻는다 */
      const o2 = await put(gsheet([['독하남부', '남', '1950-01-01', '', '독하남부', '본인', '', '가상시 독하길 9', ''], [pre + '형', '남', '', '', '독하남부', '아들', '', '가상시 독하길 9', '']], true));
      G.parlink = [d.length, b2.r.people, b2.tags, /부모 카드로 이어 둔 분/.test(b2.why), n, [o2.tags, o2.r.people, one(pre + '형').length]]; }
    /* 한 파일 아홉 줄: 두 아들의 줄은 "이 명단의 다른 줄과 같은 사람"으로 켜 둔 채 보이고(풀 수 있다), 한 줄을 풀면 여덟 명 — 다시 넣어도 여덟 명이고 그 줄은 다시 묻지 않는다 */
    { const pre = '독아', a = await put(gsheet(base(pre), true), tick(pre + '형', false)), n1 = cnt(pre), b2 = await put(gsheet(base(pre), true)), c = await put(gsheet(base(pre).reverse(), true)); G.twin = [a.tags, n1, marks(pre + '형'), [b2.r.people, b2.tags], [c.r.people, cnt(pre)], kinDupes().filter(x => x.c.name === pre + '형').length]; }
    /* 다른 집 부모 가정의 딸 줄: 세대주(아버지) 카드만 잇는다 — 그 배우자를 어머니로 저장하지 않고 "확인 필요"로 보여 준다(9차 발견 155). 사람 1명 · 부모 카드 1장 */
    { const pre = '독자'; await put(gsheet([[pre + '딸', '여', '1990-01-01', '', pre + '딸', '본인', '', '가상시 독길 402', ''], [pre + '사위', '남', '1988-01-01', '', pre + '딸', '배우자', '', '가상시 독길 402', '']], false));
      const a = await put(gsheet([[pre + '부', '남', '1960-01-01', '', pre + '부', '본인', '', '가상시 독길 401', ''], [pre + '모', '여', '1962-01-01', '', pre + '부', '배우자', '', '가상시 독길 401', ''], [pre + '딸', '여', '1990-01-01', '', pre + '부', '딸', '', '가상시 독길 401', '']], false)); G.kin2 = [a.r.kin, a.r.kinN, /부모 카드를 잇는 사람 1명 · 잇는 부모 카드 1장\(가정은 그대로\)/.test(a.res), cnt(pre), (IDX.person.get(one(pre + '딸')[0].pa) || {}).name, one(pre + '딸')[0].ma || '', (kinOf(one(pre + '딸')[0].id).find(y => y.p.name === pre + '모') || {}).sure]; }
    /* 우선 3 ─ 손주의 부모: 그 집에 아들이 한 분뿐이어도(부부여도) 적힌 근거가 없으면 정하지 않는다. 권하기만 하고, 이으면 정해진다. 가계도는 손주마다 "부모 미상" 가지 */
    { const k = (n, m) => { const x = kinOf(one(n)[0].id).find(y => y.p.name === m); return x ? x.term + '/' + x.sure : '-'; }, asks = n => kinOf(one(n)[0].id).filter(x => x.sure === 'ask').length, unk = t => (t ? (t.p ? 0 : 1) + t.kids.reduce((a2, c) => a2 + unk(c), 0) : 0);
      applyBundle(fam('', [{ name: '독차부', rel: '세대주', sex: '남', birth: '1953-01-01', dept: '장년부' }, { name: '독차일', rel: '손자', sex: '남', birth: '2012-01-01', dept: '중고등부' }, { name: '독차이', rel: '손자', sex: '남', birth: '2014-01-01', dept: '초등부' }])); reindex();
      const only = [k('독차일', '독차이'), unk(kinTrees(one('독차부')[0].id)[0].root)];
      applyBundle(fam('', [{ name: '독카부', rel: '세대주', sex: '남', birth: '1953-01-01', dept: '장년부' }, { name: '독카자', rel: '아들', sex: '남', birth: '1981-01-01', dept: '장년부' }, { name: '독카며', rel: '며느리', sex: '여', birth: '1985-01-01', dept: '장년부' }, { name: '독카일', rel: '손자', sex: '남', birth: '2012-01-01', dept: '중고등부' }, { name: '독카이', rel: '손자', sex: '남', birth: '2014-01-01', dept: '초등부' }])); reindex();
      const pair = [k('독카일', '독카이'), k('독카일', '독카자'), k('독카일', '독카며'), k('독카자', '독카일'), k('독카일', '독카부'), asks('독카일')], gu = kinGuess().filter(x => /^독카/.test(x.p.name)).map(x => x.p.name + ':' + x.k + ':' + x.parent.name).sort();
      kinGuess().filter(x => /^독카/.test(x.p.name)).forEach(x => linkParent(x.p, x.k, x.parent, true)); reindex();
      G.grand = [only, pair, gu, [k('독카일', '독카이'), k('독카일', '독카자'), k('독카일', '독카며'), k('독카일', '독카부'), asks('독카일'), kinGuess().filter(x => /^독카/.test(x.p.name)).length]]; }
    /* 3대가 한 집: 아들의 가족이 부모 집에 며느리 · 손주로 들어갈 때는 명단에 부모가 적혀 있다 → 손주의 부모 카드를 남긴다(확인 필요가 아니다) */
    { const pre = '독타'; await put(gsheet([[pre + '부', '남', '1953-01-01', '', pre + '부', '본인', '', '가상시 독길 501', ''], [pre + '형', '남', '1981-01-01', '', pre + '부', '아들', '', '가상시 독길 501', '']], false));
      await put(gsheet([[pre + '형', '남', '1981-01-01', '', pre + '형', '본인', '', '가상시 독길 501', ''], [pre + '형처', '여', '1985-01-01', '', pre + '형', '배우자', '', '가상시 독길 501', ''], [pre + '형손', '남', '2012-01-01', '', pre + '형', '아들', '', '가상시 독길 501', '']], false));
      const g = one(pre + '형손')[0], k = n => { const x = kinOf(g.id).find(y => y.p.name === n); return x ? x.term + '/' + x.sure : '-'; }; G.three = [cnt(pre), new Set(DB.people.filter(p => p.name.startsWith(pre)).map(p => p.hid)).size, g.rel, (IDX.person.get(g.pa) || {}).name, (IDX.person.get(g.ma) || {}).name, k(pre + '형'), k(pre + '형처'), k(pre + '부')]; }
    /* 이 시험에서 일부러 남긴 "카드 두 장"(기본값으로 둔 줄)은 "다른 사람"으로 적어 둔다 — 뒤의 다듬기 시험에 섞이지 않게 */
    G.left = kinDupes().filter(x => /^독/.test(x.c.name)).map(x => { x.c.links = (x.c.links || []).concat('x' + x.o.id); x.o.links = (x.o.links || []).concat('x' + x.c.id); return x.c.name; }).sort(); reindex();
  }
  return R;
}
