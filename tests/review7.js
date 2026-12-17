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

  /* 83 — 부모와 함께 사는 아들의 가족(생년월일 없음): 며느리 · 손자 · 손녀로 들어가고, 다시 가져와도 늘지 않는다 */
  applyBundle(fam('', [{ name: '칠아버', rel: '세대주', sex: '남', birth: '1960-01-01', dept: '장년부' }, { name: '칠아들', rel: '아들', sex: '남', birth: '1990-01-01', dept: '장년부' }]));
  const b83 = () => fam('', [{ name: '칠아들', rel: '세대주', sex: '남', birth: '1990-01-01' }, { name: '칠며늘', rel: '배우자', sex: '여', phone: T + '8301' }, { name: '칠손이', rel: '아들', sex: '남', phone: T + '8302' }, { name: '칠손녀', rel: '딸', sex: '여', phone: T + '8303' }]);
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
    R.v103 = [kid('팔가장').note, kid('팔나장').note, one('팔민수').length, (kid('팔가장').links || []).length]; }

  /* 104 — 그 표시는 서버에 올리는 사람 문서에도 들어간다(없으면 칸을 만들지 않는다) */
  R.v104 = [personDoc(Object.assign(P0(), { name: '팔표시', links: ['a1', 'b2'] })).links, 'links' in personDoc(Object.assign(P0(), { name: '팔없음' }))];

  /* 126 — 조부모와 사는 진짜 손녀(세대주와 마흔 살 넘게 차이)는 "딸로 바꾸기"에 나오지 않는다. 세대주의 생년월일을 모르면 나오되 꺼 둔 채로 */
  applyBundle(fam('', [{ name: '팔조모', rel: '세대주', sex: '여', birth: '1950-01-01', dept: '장년부' }, { name: '팔이모', rel: '딸', sex: '여', birth: '1995-01-01', dept: '청년부' }, { name: '팔진손', rel: '손녀', sex: '여', birth: '2005-01-01', dept: '청년부' }]));
  applyBundle(fam('', [{ name: '팔할매', rel: '세대주', sex: '여', dept: '장년부' }, { name: '팔언니', rel: '딸', sex: '여', birth: '2006-06-18', dept: '청년부' }, { name: '팔동생', rel: '손녀', sex: '여', birth: '2008-04-27', dept: '중고등부' }]));
  reindex(); R.v126 = tidyFixes().filter(x => x.kind === 'rel' && /^팔/.test(x.p.name)).map(x => x.p.name);
  return R;
}
