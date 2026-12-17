/* 후속 독립 검증(316ca10 기준 — 미해결 1~5 · 새 발견 1~11)의 재현 자료. 모두 지어낸 이름 · 번호 · 주소. tests/regress.py가 체험 모드에서 이 함수를 실행한다.
   미리 보기를 실제로 띄워 기본값 그대로(또는 사람이 고른 대로) 가져온다 — 미리 보기 = 결과. */
async () => {
  const R = {}, T = '010-0000-', H = ['이름', '성별', '생년월일', '교회직분', '신앙세대주', '세대주와의관계', '핸드폰', '지번 주소', '메모', '최근심방일'];
  const one = n => DB.people.filter(p => p.name === n), cnt = pre => DB.people.filter(p => p.name.startsWith(pre)).length, homes = pre => new Set(DB.people.filter(p => p.name.startsWith(pre)).map(p => p.hid)).size;
  const sheet = (rows, lite) => () => buildSheet([H, ...rows], lite);
  const put = async (mk, act) => { const b = mk(), box = document.createElement('div'); box.id = 'v2box'; box.hidden = true; document.body.appendChild(box); previewBundle('#v2box', b); if (act) await act(box, b);
    const txt = e => e.textContent.replace(/\s+/g, ' ').trim(), L = [...box.querySelectorAll('.pv-near:not(.pv-live):not(.pv-hint) label')], tags = L.map(l => txt(l.querySelector('.tg'))), why = L.map(l => txt(l.querySelector('.w') || { textContent: '' })), made = L.map(l => txt(l.querySelector('.made') || { textContent: '' }));
    const res = txt(box.querySelector('.pv-res')).replace(/^가져오면\s*/, ''), r = applyBundle(b); reindex(); box.remove(); return { r, tags, why, made, res }; };
  /* 가정마다 "이름:관계(부=…)[기타] …" */
  const see = pre => { reindex(); const hs = new Map(), nm = id => (IDX.person.get(id) || { name: pre + '?' }).name.slice(pre.length); DB.people.filter(p => p.name.startsWith(pre)).forEach(p => { if (!hs.has(p.hid)) hs.set(p.hid, []); hs.get(p.hid).push(p); });
    return [...hs.values()].map(f => f.sort((a, b) => a.ord - b.ord).map(p => p.name.slice(pre.length) + ':' + p.rel + (p.pa ? '(부=' + nm(p.pa) + ')' : '') + (p.ma ? '(모=' + nm(p.ma) + ')' : '') + (p.note ? '[' + p.note + ']' : '')).join(' ')).sort(); };
  const line = (box, n) => [...box.querySelectorAll('.pv-near label')].find(x => x.textContent.includes(n));
  const tick = (n, on) => box => { const c = line(box, n).querySelector('input[type=checkbox]'); if (c.checked !== on) c.click(); };
  /* 그 줄을 "다른 사람 · 새 카드"로: 켜져 있으면 풀고, 보류로 되어 있으면 새 카드로 바꾼다 */
  const apart = n => box => { const l = line(box, n); if (!l) return; const c = l.querySelector('input[type=checkbox]'); if (c && c.checked) c.click(); else { const s = l.querySelector('select[data-hold]'); if (s) { s.value = 'new'; s.dispatchEvent(new Event('change')); } } };
  /* 우선 1의 세 사례(옛집 A · 아들 L · 아들 M / 현재 L · 배우자 · 아들). 옛 아들 줄에만 메모.
     ① 옛 아들 생일 없음, A와 두 L이 번호 하나를 함께 씀  ② 이름 · 생일 같음, 두 L의 번호가 다름, 주소 101 · 202  ③ 생일이 다름(1982 · 1981), 번호 함께 씀, 옛집 주소 없음 */
  const mk = (pre, k, memo) => { const A = '가상시 ' + pre + '길 ', cs = { 1: { ob: '', pa: T + '0000', po: T + '0000', pn: T + '0000', ao: A + '101' }, 2: { ob: '1981-01-01', pa: '', po: T + '0000', pn: T + '0001', ao: A + '101' }, 3: { ob: '1982-01-01', pa: T + '0000', po: T + '0000', pn: T + '0000', ao: '' } }[k];
    return { old: [[pre + '부', '남', '1953-01-01', '장로', pre + '부', '본인', cs.pa, cs.ao, '', '2026-10-01'], [pre + '형', '남', cs.ob, '', pre + '부', '아들', cs.po, cs.ao, memo || '동명별도성도', '2026-10-01'], [pre + '제', '남', '1983-01-01', '', pre + '부', '아들', '', cs.ao, '', '2026-10-01']],
      now: [[pre + '형', '남', '1981-01-01', '', pre + '형', '본인', cs.pn, A + '202', '', '2026-10-02'], [pre + '형처', '여', '1985-01-01', '', pre + '형', '배우자', '', A + '202', '', '2026-10-02'], [pre + '형손', '남', '2012-01-01', '', pre + '형', '아들', '', A + '202', '', '2026-10-02']] }; };
  /* 우선 2의 바탕: 현재 두 집 → 옛 파일(생일 없는 두 아들, 오래된 명단 방식) → 다듬기에서 "같은 사람으로 연결하고 분가 유지" 두 건 → 7명 · 3가정 */
  const base = pre => { const r = (n, sex, y, hd, rel, a, vis, office) => [pre + n, sex, y ? y + '-01-01' : '', office || '', pre + hd, rel, '', `가상시 ${pre}길 ${a}`, '', vis || '']; return {
    old: [r('부', '남', 1953, '부', '본인', 101, '', '장로'), r('형', '남', 0, '부', '아들', 101), r('제', '남', 0, '부', '아들', 101)],
    now: [r('형', '남', 1981, '형', '본인', 202, '2026-10-02'), r('형처', '여', 1985, '형', '배우자', 202, '2026-10-02'), r('형손', '남', 2012, '형', '아들', 202, '2026-10-02'), r('제', '남', 1983, '제', '본인', 303, '2026-10-03'), r('제처', '여', 1984, '제', '배우자', 303, '2026-10-03'), r('제손', '남', 2014, '제', '아들', 303, '2026-10-03')] }; };
  const clean = async pre => { const F = base(pre); await put(sheet(F.now, false)); await put(sheet(F.old, true)); const n0 = cnt(pre), d = kinDupes().filter(x => x.c.name.startsWith(pre)); for (const x of d) await kinJoin(x.c.id, x.o.id); reindex(); return [F, n0, cnt(pre)]; };

  /* 미해결 1 — 옛집을 먼저 넣고 현재 집을 따로 넣어도 한 파일일 때와 같은 판정: ①은 다른 사람 · 새 카드, ②③은 보류. 현재 L에게 옛 메모 · 아버지가 넘어가지 않는다. 다시 넣어도 같다 */
  R.u1 = []; for (const k of [1, 2, 3]) { const pre = '뒤가' + k, F = mk(pre, k); await put(sheet(F.old, false)); const a = await put(sheet(F.now, false)), s1 = [a.tags, a.res, cnt(pre), homes(pre)], b2 = await put(sheet(F.now, false));
    R.u1.push([s1, [b2.tags, b2.r.people, cnt(pre)], see(pre).filter(v => /형:세대주/.test(v))]); }
  /* … ②에서 사람이 "같은 사람"으로 켜면 그때 분가하고(메모 · 아버지 카드), 다시 넣어도 그대로 */
  { const pre = '뒤나', F = mk(pre, 2); await put(sheet(F.old, false)); const a = await put(sheet(F.now, false), box => { const s = line(box, pre + '형').querySelector('select[data-hold]'); s.value = 'new'; s.dispatchEvent(new Event('change')); tick(pre + '형', true)(box); }), b2 = await put(sheet(F.now, false));
    R.u1on = [a.res, cnt(pre), homes(pre), b2.r.people, b2.tags, see(pre)]; }

  /* 미해결 2 — "다른 카드 찾기"로 이름이 다른 카드를 직접 고른 결정을 기억한다: 같은 파일을 두 번 더 넣어도 늘지 않고, 고른 카드에 켜 둔 채 나온다 */
  R.u2 = []; for (const k of [1, 2]) { const pre = '뒤다' + k, F = mk(pre, k), all = [...F.old, ...F.now], h = newHouse(); DB.houses.push(h); const tgt = Object.assign(P0(), { id: uid(), hid: h.id, name: pre + '형름', rel: '세대주', sex: '남', dept: '장년부', status: '재적' }); DB.people.push(tgt); reindex();
    const pick = (box, b) => { const row = b.people.find(p => p.name === pre + '형' && p.rel === '아들'); b.fix.set(row.id, { eid: tgt.id, on: true, skip: false, why: '직접 고른 카드', o: { name: tgt.name, full: tgt.name, house: tgt.name, eaddr: '', to: tgt.name } }); };
    await put(sheet(all, false), pick); const n1 = cnt(pre), b2 = await put(sheet(all, false)), n2 = cnt(pre), c = await put(sheet(all, false));
    R.u2.push([n1, n2, cnt(pre), b2.tags, b2.why.some(t => /전에 같은 사람으로 정한 줄/.test(t)), [b2.r.people, c.r.people], /동명별도성도/.test(one(pre + '형름')[0].note), one(pre + '형').map(p => p.note || '').join('|')]); }

  /* 미해결 3 — 옛집(아버지 · 그 배우자 · 아들)부터 넣어도 분가하면서 이은 부모 카드가 미리 보기에 나온다. 아버지의 지금 배우자는 어머니로 저장하지 않는다 */
  { const pre = '뒤라', A = '가상시 뒤라길 ', old = [[pre + '부', '남', '1953-01-01', '', pre + '부', '본인', '', A + '101', '', ''], [pre + '새모', '여', '1957-01-01', '', pre + '부', '배우자', '', A + '101', '', ''], [pre + '형', '남', '1981-01-01', '', pre + '부', '아들', '', A + '101', '', '']], F = mk(pre, 2); F.now[0][6] = '';
    await put(sheet(old, false)); const a = await put(sheet(F.now, false)), L = one(pre + '형')[0]; R.u3 = [/분가해 따로 서는 가정 1/.test(a.res) && /부모 카드를 잇는 사람 1명/.test(a.res), a.r.kin, (IDX.person.get(L.pa) || {}).name, L.ma || '']; }

  /* 새 발견 1 — 같은 사람으로 이어 둔 줄을 다음 파일에서 "다른 사람"으로 풀면: 새 카드가 생기고(행 안내와 합계가 같다) 새 메모는 그 카드에만, 현재 세대주에게 가지 않는다.
     전에 이어 둔 표시와 아버지 카드도 물린다. 그 뒤 두 번 더 넣어도 묻지 않고 0명 */
  R.n1 = []; for (const k of [1, 2]) { const pre = '뒤마' + k, F = mk(pre, k), all = [...F.old, ...F.now], F2 = mk(pre, k, '다른사람추가상담'), all2 = [...F2.old, ...F2.now];
    await put(sheet(all, false), tick(pre + '형', true)); const n1 = cnt(pre), b2 = await put(sheet(all2, false), apart(pre + '형')), n2 = cnt(pre), c = await put(sheet(all2, false)), d = await put(sheet(all2, false));
    R.n1.push([n1, b2.tags, /새로 넣는 사람 1명/.test(b2.res), n2, [c.tags.length, c.r.people, d.r.people, cnt(pre)], see(pre)]); }

  /* 새 발견 2 — 처음에 따로 넣어 두 장이 된 뒤(①의 기본값) 다음에 "같은 사람"으로 켜면: 미리 보기에 따로 만든 카드가 있다고 알리고, 그 카드를 한 장으로 합친다(부자 관계도 하나) */
  { const pre = '뒤바', F = mk(pre, 1), all = [...F.old, ...F.now]; await put(sheet(all, false)); const n1 = cnt(pre), b2 = await put(sheet(all, false), tick(pre + '형', true)), n2 = cnt(pre), c = await put(sheet(all, false));
    R.n2 = [n1, b2.made.some(t => /따로 만들어 둔 뒤바형 카드/.test(t) && /합칩니다/.test(t)), /두 장이던 카드를 한 장으로 1/.test(b2.res), n2, [c.tags, c.r.people, cnt(pre)], see(pre)]; }

  /* 새 발견 3 — 다듬기에서 정리한 7명에서 같은 옛 파일의 한 줄을 "다른 사람"으로 풀면 8명. 그 뒤 두 번 더 넣어도 그 줄은 다시 켜지지 않고 0명(계속 늘지 않는다).
     옛 줄에 새 메모를 적어 넣으면 따로 둔 카드에만 들어간다 */
  { const pre = '뒤사', [F, n0, n1] = await clean(pre), a0 = await put(sheet(F.old, true)), out = [n0, n1, a0.tags, a0.r.people];
    for (let k = 0; k < 3; k++) { const a = await put(sheet(F.old, true), apart(pre + '형')); out.push([a.tags.length, a.r.people, cnt(pre)]); }
    const memo = F.old.map(r => r.slice()); memo[1][8] = '분리뒤새메모'; await put(sheet(memo, false)); out.push(see(pre)); R.n3 = out; }

  /* 새 발견 4 — 정리한 뒤, 옛집에서 형제 한 줄을 빼고 현재 집과 한 파일(5줄)로 넣어도 이어 둔 부모 카드로 알아본다: 0명. 2줄 · 9줄도 0명 */
  { const pre = '뒤아', [F] = await clean(pre), five = [...F.old.slice(0, 2), ...F.now.slice(0, 3)], a = await put(sheet(five, true)), n1 = cnt(pre), b2 = await put(sheet(F.old.slice(0, 2), true)), c = await put(sheet([...F.old, ...F.now], true));
    R.n4 = [a.tags, a.why.some(t => /부모 카드로 이어 둔 분/.test(t)), a.r.people, n1, b2.r.people, c.r.people, cnt(pre), homes(pre)]; }

  /* 새 발견 5 — 같은 사람으로 정한 뒤, 현재 집을 이름 · 생일만 같은 "다른 가정"(전화 · 주소 · 배우자가 다름)으로 바꿔 한 파일로 넣으면: 예전 결정은 원래 카드에만 쓰이고
     새 가정의 세대주에게 옛 메모 · 아버지가 붙지 않는다 */
  { const pre = '뒤자', F = mk(pre, 2), A = '가상시 뒤자길 '; await put(sheet([...F.old, ...F.now], false), tick(pre + '형', true));
    const other = [[pre + '형', '남', '1981-01-01', '', pre + '형', '본인', T + '7777', A + '405', '', ''], [pre + '딴처', '여', '1986-01-01', '', pre + '형', '배우자', '', A + '405', '', ''], [pre + '딴손', '남', '2013-01-01', '', pre + '형', '아들', '', A + '405', '', '']];
    const a = await put(sheet([...F.old, ...other], false)); R.n5 = [a.tags, a.r.people, cnt(pre), see(pre).filter(v => /형:세대주/.test(v))]; }

  /* 새 발견 6 — 다른 아버지의 아들이 이름 · 생일까지 같아도, 그분의 카드에 다른 분이 아버지로 이어져 있으면 기본은 보류(메모가 넘어가지 않는다) */
  { const pre = '뒤차', [F] = await clean(pre), a = await put(sheet([[pre + '딴부', '남', '1950-01-01', '', pre + '딴부', '본인', '', '가상시 뒤차길 909', '', ''], [pre + '형', '남', '1981-01-01', '', pre + '딴부', '아들', '', '가상시 뒤차길 909', '다른아들메모', '']], false));
    R.n6 = [a.tags, a.why.some(t => /다른 분이 부모 카드로 이어져/.test(t)), a.r.people, cnt(pre), see(pre).filter(v => /형:세대주/.test(v))]; }

  /* ── 가족 관계 ── */
  const fam = rows => { const h = newHouse(); DB.houses.push(h); rows.forEach((o, i) => DB.people.push(Object.assign(P0(), { id: uid(), hid: h.id, ord: i, status: '재적' }, o))); reindex(); KINC.key = ''; };
  const kin = n => { KINC.key = ''; return kinOf(one(n)[0].id).map(x => x.p.name.slice(2) + ':' + x.term + '/' + x.sure); }, k1 = (n, m) => { KINC.key = ''; const x = kinOf(one(n)[0].id).find(y => y.p.name === m); return x ? x.term + '/' + x.sure : '-'; };
  const why = (n, m) => { KINC.key = ''; const x = kinOf(one(n)[0].id).find(y => y.p.name === m); return x ? kinWhy(one(n)[0].id, x) : '-'; };
  const names = t => (t ? [t.p ? t.p.name.slice(2) : '(미상)', t.mate ? t.mate.name.slice(2) : ''].filter(Boolean).join('+') + (t.kids.length ? '[' + t.kids.map(names).join(',') + ']' : '') : ''), tree = n => { KINC.key = ''; return kinTrees(one(n)[0].id).map(t => (t.title || '-') + ':' + names(t.root)); };
  /* 새 발견 7 — 손자에게 며느리만 어머니로 먼저 이어도 조부와 다른 손주가 가족 관계 · 가계도에 그대로 남는다(아버지는 여전히 "확인 필요"). 아버지까지 이으면 확정 */
  fam([{ name: '뒤칠부', rel: '세대주', sex: '남', birth: '1953-01-01', dept: '장년부' }, { name: '뒤칠자', rel: '아들', sex: '남', birth: '1981-01-01', dept: '장년부' }, { name: '뒤칠며', rel: '며느리', sex: '여', birth: '1985-01-01', dept: '장년부' }, { name: '뒤칠일', rel: '손자', sex: '남', birth: '2012-01-01', dept: '중고등부' }, { name: '뒤칠이', rel: '손자', sex: '남', birth: '2014-01-01', dept: '초등부' }]);
  linkParent(one('뒤칠일')[0], 'ma', one('뒤칠며')[0], true); reindex();
  R.n7 = [kin('뒤칠일'), kin('뒤칠부').filter(v => /손자/.test(v)), tree('뒤칠일'), tree('뒤칠부'), why('뒤칠일', '뒤칠자')];
  linkParent(one('뒤칠일')[0], 'pa', one('뒤칠자')[0], true); reindex(); R.n7.push(kin('뒤칠일'));
  /* 새 발견 8 — 한 손주에게는 부 · 모, 다른 손주에게는 부만 이어 둔 경우: 어느 쪽에서 읽어도 근거에는 둘 다에게 이어진 부모(아버지)만 적는다 */
  linkParent(one('뒤칠이')[0], 'pa', one('뒤칠자')[0], true); reindex(); R.n8 = [k1('뒤칠일', '뒤칠이'), why('뒤칠일', '뒤칠이'), k1('뒤칠이', '뒤칠일'), why('뒤칠이', '뒤칠일'), k1('뒤칠이', '뒤칠며')];
  /* 새 발견 9 — 외손자로 적힌 손주: 부모 카드가 없어도 외할아버지, 그 집의 딸은 "어머니 또는 이모", 사위는 "아버지 또는 이모부", 아들은 외삼촌 */
  fam([{ name: '뒤구조', rel: '세대주', sex: '남', birth: '1953-01-01', dept: '장년부' }, { name: '뒤구딸', rel: '딸', sex: '여', birth: '1985-01-01', dept: '장년부' }, { name: '뒤구서', rel: '사위', sex: '남', birth: '1981-01-01', dept: '장년부' }, { name: '뒤구남', rel: '아들', sex: '남', birth: '1988-01-01', dept: '장년부' }, { name: '뒤구일', rel: '외손자', sex: '남', birth: '2012-01-01', dept: '중고등부' }, { name: '뒤구이', rel: '외손자', sex: '남', birth: '2014-01-01', dept: '초등부' }]);
  R.n9 = kin('뒤구일');
  /* 새 발견 11 — 기타에 적힌 부모 이름과 "같은 집의 아들 · 며느리"가 같은 분을 가리킨다(화면에서 한 번만 권하는지는 regress.py가 본다) */
  fam([{ name: '뒤십부', rel: '세대주', sex: '남', birth: '1953-01-01', dept: '장년부' }, { name: '뒤십자', rel: '아들', sex: '남', birth: '1981-01-01', dept: '장년부' }, { name: '뒤십며', rel: '며느리', sex: '여', birth: '1985-01-01', dept: '장년부' }, { name: '뒤십일', rel: '손자', sex: '남', birth: '2012-01-01', dept: '중고등부', note: '부: 뒤십자 / 모: 뒤십며' }]);
  R.n11 = [kinSuggest(one('뒤십일')[0]).map(x => x.k + ':' + x.parent.name), kinGuess(one('뒤십일')[0]).map(x => x.k + ':' + x.parent.name)];
  /* 이 시험에서 일부러 남긴 "카드 두 장"(기본값으로 따로 둔 줄)은 "다른 사람"으로 적어 둔다 — 뒤의 다듬기 시험에 섞이지 않게 */
  R.left = kinDupes().filter(x => /^뒤/.test(x.c.name)).map(x => { x.c.links = (x.c.links || []).concat('x' + x.o.id); x.o.links = (x.o.links || []).concat('x' + x.c.id); return x.c.name; }).sort(); reindex();
  return R;
}
