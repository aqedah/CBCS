'use strict';
/* ---------- 체험 자료: 모든 이름 · 주소 · 전화는 임의로 만든 가상의 것 ---------- */
function makeDemo() {
  let seed = 20261216;
  const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pick = a => a[Math.floor(rnd() * a.length)], int = (a, b) => a + Math.floor(rnd() * (b - a + 1)), chance = p => rnd() < p;
  const SUR = [...'김이박최정강조윤장임한오서신권황안송류홍'], SYL = [...'가나다라린솔담온별결슬빛율봄솜찬한해하연윤은진희현준민서우재태경비바예람새록단휘'];
  const given = () => { const a = pick(SYL); let b = pick(SYL); while (b === a) b = pick(SYL); return a + b; };
  const db = blankDB(), Y = YEAR(), now = nowISO();
  const date = (y, m, d) => `${Math.min(y, Y)}-${pad(m || int(1, 12))}-${pad(d || int(1, 28))}`;
  const past = (y, m, d) => { const s = date(y, m, d); return s > today() ? today() : s; };
  const phone = () => `010-0000-${pad(int(0, 9999), 4)}`;
  const addr = () => `가상시 ${pick(['새봄구', '한빛구', '푸른구'])} ${pick(['한빛로', '새봄로', '푸른숲길', '맑은샘로', '은하수길', '솔바람로', '너른들길'])} ${int(3, 180)}${chance(.6) ? `, ${int(101, 112)}동 ${int(1, 15)}0${int(1, 4)}호` : ''}`;
  const CHURCH = ['새빛교회', '한마음교회', '은혜샘교회', '푸른언덕교회'], JOBS = ['회사원', '자영업', '교사', '간호사', '공무원', '주부', '운전', '요리사'];
  const MOK = ['믿음 목장', '소망 목장', '사랑 목장', '은혜 목장'], CELLS = ['다윗 목장', '요셉 목장', '에스더 목장'], KID = ['사랑반', '기쁨반', '소망반'], TEEN = ['중1', '중2', '중3', '고1', '고2', '고3'];
  let no = 0;
  const house = () => { const h = { id: uid(), address: addr(), tel: chance(.2) ? `02-000-${pad(int(0, 9999), 4)}` : '', housing: pick(['자가', '자가', '전세', '월세']), updated: now, mok: pick(MOK), cell: `${int(1, 3)}셀` }; db.houses.push(h); return h; };
  const add = (h, o) => { const p = Object.assign(P0(), o), bm = /(?:^| \/ )세례 (\d{4})$/.exec(p.note); if (bm && p.faith === '세례') { p.faith = `세례(${bm[1]})`; p.note = p.note.slice(0, bm.index); }   // 세례 연도는 신급 칸에
    if (p.dept === '장년부' && p.status === '재적' && p.sex && db.people.length % 3 === 0) p.society = (1 + db.people.length % 2) + (p.sex === '남' ? '남전도회' : '여전도회'); if (p.career) { p.training = db.people.length % 2 ? '새가족 수료(24)' : '성경공부반 수료(25-2)'; } DROPPED.forEach(k => { p[k] = ''; });   // 카드에서 뺀 칸은 비우고, 전도회 · 교육내용을 조금
    p.hid = h.id; p.ord = db.people.filter(x => x.hid === h.id).length; db.people.push(p); return p; };
  const grown = (h, sur, sex, age, rel, o = {}) => {
    const by = Y - age, reg = int(Math.max(by + 16, 1978), Y), bap = chance(.88), own = chance(.6);
    const office = age >= 62 ? (sex === '남' ? pick(['장로', '안수집사', '집사']) : pick(['권사', '권사', '집사'])) : age >= 36 ? pick(['집사', '집사', '성도']) : '성도';
    return add(h, Object.assign({ no: String(++no), made: past(reg), rel, name: sur + given(), sex, birth: date(by), lunar: age > 65 && chance(.3), phone: phone(), dept: '장년부', parish: h.mok, group: h.cell, office,
      service: chance(.25) ? pick(['찬양대', '주차 봉사', '교사', '새가족부', '셀 리더']) : '', faith: bap ? '세례' : pick(['학습', '없음', '']),
      note: [own ? '' : `${pick(CHURCH)}에서 이명`, bap ? `세례 ${past(own ? int(reg, Math.min(reg + 3, Y)) : int(by + 14, Math.max(by + 15, reg - 1))).slice(0, 4)}` : ''].filter(Boolean).join(' / '),
      career: no % 11 === 4 ? '성경통독 완독상' : no % 17 === 6 ? '교사 근속 10년 표창' : '',
      guide: chance(.3) ? pick(SUR) + given() : '', job: age < 66 && chance(.6) ? pick(JOBS) : '', pos: age < 60 && chance(.2) ? pick(['대리', '과장', '팀장']) : '', edu: chance(.5) ? pick(['고졸', '대졸', '대졸', '대학원졸']) : '', hobby: chance(.3) ? pick(['등산', '독서', '탁구', '뜨개질', '사진']) : '' }, o));
  };
  const child = (h, sur, age, o = {}) => {
    const sex = pick(['남', '여']), by = Y - age;
    const dept = age <= 6 ? '영유치부' : age <= 12 ? '초등부' : age <= 18 ? '중고등부' : '청년부';
    const group = age <= 6 ? pick(KID) : age <= 12 ? `${age - 6}학년` : age <= 18 ? TEEN[age - 13] : pick(CELLS);
    const faith = age < 14 ? (chance(.6) ? '유아세례' : '') : age < 17 ? pick(['유아세례', '유아세례', '입교', '']) : pick(['세례', '입교', '세례', '']);
    return add(h, Object.assign({ rel: sex === '남' ? '아들' : '딸', name: sur + given(), sex, birth: date(by), phone: age >= 12 ? phone() : '', dept, group, faith: faith ? `${faith}(${Math.min(Y, faith === '유아세례' ? by + 1 : by + 15)})` : '',
      ...(w => (age >= 7 && age <= 18 ? { job: '', school: w } : { job: w }))(age >= 7 && age <= 18 ? pick(['새봄', '한빛', '푸른']) + (age <= 12 ? '초등학교' : age <= 15 ? '중학교' : '고등학교') : age > 18 ? pick(['대학생', '회사원', '취업 준비']) : '') }, o));   // 학생의 학교는 학교 칸에(고른 차례는 예전 그대로)
  };
  for (let i = 0; i < 34; i++) {            // 부부와 자녀
    const h = house(), sur = pick(SUR), age = int(31, 58), dad = grown(h, sur, '남', age, '세대주'), mom = grown(h, pick(SUR), '여', age - int(0, 5), '배우자');
    if (i % 9 === 4) { Object.assign(dad, { status: '비교인', religion: pick(['무교', '불교']), rel: '배우자', no: '', made: '', dept: '', parish: '', group: '', office: '', service: '', faith: '', career: '', note: '', guide: '' }); mom.rel = '세대주'; }
    const kids = int(0, 3); let ka = age - int(26, 32); for (let k = 0; k < kids && ka >= 0; k++) { child(h, sur, ka); ka -= int(2, 4); }
  }
  for (let i = 0; i < 12; i++) {            // 어르신 가정
    const h = house(), age = int(66, 88);
    if (chance(.55)) { grown(h, pick(SUR), '남', age, '세대주'); grown(h, pick(SUR), '여', age - int(0, 5), '배우자'); } else grown(h, pick(SUR), pick(['여', '여', '남']), age, '세대주');
  }
  for (let i = 0; i < 14; i++) {            // 혼자 등록한 청년
    const h = house(), age = int(20, 34), sex = pick(['남', '여']), by = Y - age, bap = chance(.7);
    add(h, { no: String(++no), made: past(Y - int(0, 6)), rel: '세대주', name: pick(SUR) + given(), sex, birth: date(by), phone: phone(), dept: '청년부', group: pick(CELLS), office: '성도', faith: bap ? '세례' : '',
      note: bap ? `세례 ${by + int(15, 22)}` : '', career: i % 6 === 2 ? '성경암송대회 우수상' : '', guide: chance(.5) ? pick(SUR) + given() : '', job: pick(['대학생', '회사원', '간호사', '취업 준비', '대학원생']), service: chance(.3) ? pick(['기드온 찬양팀', '밀알선교팀', '영유치부 교사']) : '' });
  }
  for (let i = 0; i < 4; i++) {             // 삼대가 함께 사는 가정
    const h = house(), sur = pick(SUR), age = int(38, 48), dad = grown(h, sur, '남', age, '세대주'); grown(h, pick(SUR), '여', age - int(0, 4), '배우자');
    grown(h, pick(SUR), '여', age + int(26, 32), '모'); child(h, sur, age - int(27, 30)); child(h, sur, age - int(31, 34)); dad.society = '1남전도회';
  }
  for (let i = 0; i < 3; i++) {             // 교육부 명단으로만 들어와 있는 자녀(부모 카드는 아직 없음) — 새 카드에 부모 이름을 적으면 데려올 수 있다
    const h = house(), sur = pick(SUR), mom = pick(SUR) + given(), ph = phone(), a = int(8, 11);
    h.housing = ''; [a, a - int(2, 4)].forEach(k => { child(h, sur, k).note = `모: ${mom} 집사 / 보호자 ${ph} (모)`; });
  }
  const act = db.people.filter(p => p.dept === '장년부' && p.status === '재적');
  [['이명', '이사로 한마음교회에 이명'], ['이명', '직장을 따라 지방으로 옮김'], ['소천', ''], ['소천', ''], ['제적', '3년 넘게 연락이 닿지 않음']].forEach(([st, why], i) => {
    const p = st === '소천' ? act.filter(x => ageOf(x.birth) > 78 && x.status === '재적')[0] : act[7 + i * 11]; if (!p) return; p.status = st; p.statusDate = past(Y - (i % 2), int(1, 11)); p.statusNote = why;
  });
  db.people.filter(p => p.dept === '장년부' && p.status === '재적').slice(0, 7).forEach(p => { p.made = past(Y, int(1, 11)); });
  { const k = act.filter(x => x.status === '재적' && x.rel === '세대주' && db.people.filter(o => o.hid === x.hid).length === 1)[3]; if (k) { k.status = '보관'; k.statusDate = `${Y - 4}-12-31`; k.statusNote = '오래 출석하지 않음'; } }   // 보관해 둔 분 한 명(난수를 쓰지 않는다)
  db.houses.forEach(h => { h.housing = ''; });   // 주거환경은 카드에서 뺀 칸
  /* 친척 본보기(난수를 쓰지 않는다): 예순이 넘은 세대주의 집에, 성이 같고 스무 살 넘게 아래인 세대주 두 집을 아들 집으로 잇는다(세 집안까지) → 삼촌 · 사촌 · 조부모가 보인다 */
  { const age = p => YEAR() - +p.birth.slice(0, 4), heads = db.people.filter(p => p.rel === '세대주' && p.status === '재적' && p.dept === '장년부' && p.sex === '남' && /^\d{4}/.test(p.birth)), used = new Set(); let n = 0;
    heads.filter(a => age(a) >= 62).forEach(a => { if (n >= 3 || used.has(a.id)) return; const sons = heads.filter(b => b !== a && !used.has(b.id) && b.name[0] === a.name[0] && age(a) - age(b) >= 20 && age(a) - age(b) <= 40).slice(0, 2); if (sons.length < 2) return;   // 아들 집이 둘이어야 삼촌 · 사촌이 보인다
      const mom = db.people.find(q => q.hid === a.hid && q.rel === '배우자'); sons.forEach(b => { b.pa = a.id; if (mom) b.ma = mom.id; used.add(b.id); }); used.add(a.id); n++; }); }
  const TXT = ['가정 예배를 드림. 자녀 진학을 위해 함께 기도함.', '이사 뒤 첫 심방. 새 집을 위해 기도함.', '수술 뒤 회복 중. 다음 주 다시 찾아뵙기로 함.', '새가족 등록 심방. 구역 모임을 안내함.', '직장 문제로 상담. 주일 예배 뒤 다시 만나기로 함.', '전화로 안부를 물음. 건강은 좋아지는 중.'];
  db.houses.filter((_, i) => i % 3 === 0).forEach((h, i) => {
    for (let k = 0; k <= i % 2; k++) db.visits.push({ id: uid(), hid: h.id, date: past(Y - k, int(1, 11)), by: pick(['담임목사', '교구 목사', '청년부 전도사']), bible: pick(['시 23:1-6', '요 15:1-8', '빌 4:6-7', '롬 8:28', '수 1:9']), hymn: String(int(20, 580)), text: pick(TXT), pray: pick(['자녀의 진학과 믿음', '가족 구원', '건강 회복', '직장과 사업', '새 집에서의 신앙생활', '']) });
  });
  /* 번호는 "등록연도-등록번호"(26-1). 실제 종이 카드처럼 번호 · 작성일이 빠진 카드를 많이 섞어 둔다(올해 등록한 사람은 다 적혀 있다) */
  const seq = {};
  db.people.filter(p => p.no).sort((a, b) => (a.made < b.made ? -1 : a.made > b.made ? 1 : 0)).forEach((p, i) => {
    const y = p.made.slice(0, 4), old = +y !== Y; seq[y] = (seq[y] || 0) + 1; p.no = old && i % 5 < 3 ? '' : `${y.slice(2)}-${seq[y]}`; if (old && i % 4 === 1) p.made = '';
  });
  db.houses.forEach(h => { delete h.mok; delete h.cell; });
  { const NY = ['말씀 통독 일독', '가정 예배를 다시 시작하기', '새벽기도 주 3회', '전도 대상자 한 분 품기'], ST = ['자녀의 진로', '부모님의 건강', '배우자를 위한 기도', '직장에서의 믿음 생활', '수능 준비'], TM = ['아버지 수술 회복', '이사 갈 집', '면접 결과', '독감 회복'], yr = prayYearDef(), t = today(), tag = `${t.slice(2, 4)}.${+t.slice(5, 7)}.${+t.slice(8)}`;
    db.people.filter(p => p.status === '재적').forEach((p, i) => { if (i % 3 === 0) { p.prayY = NY[i % NY.length]; p.prayYr = yr; } if (i % 4 === 1 && !p.pray) p.pray = ST[i % ST.length]; if (i % 7 === 2) p.prayT = `${tag} ${TM[i % TM.length]}`; }); }   // 기도제목 견본: 새해 · 상시 · 때마다
  { const p = act.find(q => q.status === '재적' && q.rel === '세대주' && db.visits.some(v => v.hid === q.hid) && db.people.filter(o => o.hid === q.hid).length > 2); if (p) p.scan = [{ k: 'demo-1', r: 0 }, { k: 'demo-2', r: 0 }]; }   // 실물 카드 견본(js/scan.js가 그린다)
  seedBooks(db);   // 출석부 · 보고서 견본(js/books.js)
  return db;
}
