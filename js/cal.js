/* 처음 화면의 월간 계획.
   구글 캘린더의 일정을 읽어 와서 "보여 주기만" 한다(일정을 고치는 것은 구글 캘린더에서).
   구글 캘린더의 달 보기는 하루에 일정이 많으면 "+N개 더보기"로 접는다 → 여기서는 몇 개든 접지 않고 모두 적는다(칸이 일정만큼 길어진다).

   달력은 두 벌이다: 장년부 화면에는 장년부 캘린더, 교육부 화면과 교육부서 계정에는 교육부 캘린더"만" 보인다(교육부의 부서들은 교육부 캘린더 하나를 함께 본다).
     · 어느 쪽인가(side): 전체 계정은 위쪽의 장년부 | 교육부 단추, 부서 계정은 늘 자기 쪽.
     · 읽어 둔 것(cache)과 읽는 중인 것(pend)은 쪽 · 주소 · 달마다 따로 둔다. 화면에는 "가장 나중에 그리기로 한 것"만 그린다(seq) —
       장년부 → 교육부 → 장년부로 빨리 바꿔도 늦게 온 답이 다른 쪽 화면에 섞이지 않는다.
     · 보는 달(ym)은 한 벌이라 쪽을 바꿔도 같은 달이다.

   읽어 오는 길: 캘린더를 볼 수 있는 사람이 자기 구글 계정에 작은 "웹 앱"(calendar-bridge.gs)을 하나 만들어 두고, 그 주소를 "설정 → 월간 계획"에 적는다.
     · 주소는 서버의 설정 문서(member/main의 cal)에만 있다 — 이 공개 저장소에는 적지 않는다(주소를 아는 사람은 일정 제목을 읽을 수 있다).
     · 보내는 것은 날짜 두 개(from · to), 교육부 것을 물을 때는 cal=edu 하나 더. 교인 자료는 쓰지도 보내지도 않는다.
       어느 캘린더를 내줄지는 웹 앱에 적힌 이름이 정한다(화면에서 캘린더 이름을 보내지 않는다).
     · 받는 것은 날짜 · 시각 · 제목뿐. 화면에 넣을 때는 글자로만 넣는다(esc).
     · 교육부 것은 답에 "교육부 것"이라고 적혀 있을 때만 쓴다(cal: 'edu'). 예전 코드의 웹 앱은 cal=edu를 모르고 장년부 일정을 내주므로,
       그 답을 교육부 화면에 그리지 않는다. 장년부 것은 예전 답(표시 없음)도 그대로 쓴다 — 전에 연결해 둔 것이 그대로 돌아간다.
   체험판은 지어낸 계획을 보여 준다(쪽마다 다른 것). 어느 쪽도 연결이 없으면 달력을 보이지 않는다.

   일정 한 건: { d: 시작 날짜 'YYYY-MM-DD', e: 끝 날짜(그날까지), t: 시작 시각 'HH:MM'(종일이면 ''), title, c: 캘린더 이름 } */
const CAL_ADDR = /^https:\/\/script\.google\.com\/(?:a\/macros\/[\w.-]+\/|macros\/)s\/[\w-]+\/exec$/;
const calAddr = s => { const u = String(s || '').trim().split(/[?#]/)[0]; return CAL_ADDR.test(u) ? u : ''; };   // 웹 앱 주소가 맞으면 그 주소, 아니면 ''
/* 설정 문서의 cal 한 칸에 두 주소를 함께 적는다: "장년부 주소#edu=교육부 주소"(어느 쪽이든 비어 있을 수 있다).
   · 장년부 주소는 예전 그대로 맨 앞 — 전에 연결해 둔 것(주소 하나)은 그대로 장년부 달력이다.
   · 아직 새로 고치지 않은 예전 화면은 # 앞만 읽고, 설정을 저장할 때 이 칸을 통째로 되적는다 → 교육부 주소가 지워지지 않는다(칸을 따로 두면 예전 화면이 지운다). */
const calParts = s => { const t = String(s || ''), i = t.indexOf('#edu='); return { a: calAddr(t), e: i < 0 ? '' : calAddr(t.slice(i + 5)) }; };
const calJoin = (a, e) => (a || '') + (e ? '#edu=' + e : '');
const calSideName = side => (side === 'e' ? '교육부' : '장년부');
const CAL_DAY = /^\d{4}-\d{2}-\d{2}$/;
function calClean(list, mon) {
  /* bad: 시작 날짜가 없거나 달력에 없는 날짜(2월 30일 · 13월)라 쓰지 못한 줄의 수 — 빈 달과 가려 알리기 위해 센다.
     odd: 날짜는 맞지만 시각(27:72)이나 끝 날짜(13월 1일 · 시작보다 앞)를 알 수 없어, 시작한 날에 시각 없이 적은 줄(10차 발견 225).
     over: 너무 많아(3,000건 넘게) 화면에 넣지 않은 줄 · unseen: 살펴보지도 못한 줄(20,000줄 뒤). 앞의 줄이 모두 깨져 있어도 뒤의 멀쩡한 줄은 살린다(227) */
  /* mon: [그 달 1일, 말일] — 화면에 보일 달의 일정을 먼저 넣는다. 앞쪽 날짜의 일정이 너무 많아도 그 달의 일정이 밀려나지 않게(11차 발견 270).
     oddT: 시각만 알 수 없어 시각 없이 적은 줄 · oddE: 끝 날짜를 알 수 없어 시작한 날에만 적은 줄 — 따로 센다(269) */
  const out = [], all = Array.isArray(list) ? list : [], day = v => CAL_DAY.test(v) && !badDate(v) && +v.slice(5, 7) >= 1 && +v.slice(5, 7) <= 12; out.bad = 0; out.odd = 0; out.oddT = 0; out.oddE = 0; out.over = 0; out.overM = 0; out.inM = 0; out.unseen = Math.max(0, all.length - 20000);   /* inM: 그 달에 실제로 넣은 일정 수(12차 발견 308 · 309) */
  const ok = all.slice(0, 20000).filter(x => { if (!x || !day(x.d)) { out.bad++; return false; } return true; }), endOf = x => (x.e == null || x.e === '' || !(day(x.e) && x.e >= x.d) ? x.d : x.e), inM = x => !!mon && x.d <= mon[1] && endOf(x) >= mon[0];
  for (const x of mon ? ok.filter(inM).concat(ok.filter(x => !inM(x))) : ok) {
    if (out.length >= 3000) { out.over++; if (inM(x)) out.overM++; continue; } if (inM(x)) out.inM++;
    const t0 = x.t == null ? '' : String(x.t), tOK = /^([01]\d|2[0-3]):[0-5]\d$/.test(t0), eOK = x.e == null || x.e === '' || (day(x.e) && x.e >= x.d); if ((t0 !== '' && !tOK) || !eOK) out.odd++; if (!eOK) out.oddE++; if (t0 !== '' && !tOK) out.oddT++;   /* 시각과 끝 날짜는 따로 본다 — 둘 다 틀린 일정도 일정 수(odd)는 한 번만(13차 발견 339) */
    out.push({ d: x.d, e: eOK && x.e ? x.e : x.d, t: tOK ? t0 : '',   /* 끝 날짜만 틀렸으면 시작 시각은 그대로 둔다(12차 발견 307) */ title: String(x.title == null ? '' : x.title).trim().slice(0, 200) || '(제목 없음)', c: String(x.c == null ? '' : x.c).slice(0, 60), h: x.h ? 1 : 0 });   // h: 휴일 캘린더의 일정(이름 대신 표시로 받는다 — 캘린더를 ID로 적어도 휴일을 가린다, 223)
  }
  return out;
}
/* 읽지 못한 까닭(kind):
   'old'  이 웹 앱은 이쪽 캘린더를 내주지 않는다 — 교육부 것을 물었는데 예전 코드라 모르거나, 그 묶음이 비어 있거나, 다른 쪽 것만 내주는 웹 앱
   'perm' 웹 앱의 구글 계정에서 그 캘린더가 보이지 않는다(공유되지 않았거나 이름이 다름) — names: 찾지 못한 캘린더 이름
   'dup'  같은 이름의 캘린더가 그 계정에 둘 이상 있어 웹 앱이 읽기를 멈췄다 — names: 그 이름들
   'data' 답은 왔지만 일정이 모두 깨져 있다(날짜가 없음) — 빈 달이 아니다
   'net'  그 밖(인터넷 · 주소 · 배포) */
const calErr = (kind, names) => Object.assign(new Error('cal:' + kind), { kind, names: names || [] });
/* 웹 앱에서 from ~ to(그날까지)의 일정을 읽는다 → { events, missing: 찾지 못한 캘린더 이름들 }. side: 'a' 장년부(예전 그대로 날짜만 보냄) · 'e' 교육부(cal=edu) */
async function calFetch(url, from, to, side, mon) {
  const ac = new AbortController(), timer = setTimeout(() => ac.abort(), 15000), edu = side === 'e';
  try {
    let j = null;
    try {
      const r = await fetch(`${url}?from=${from}&to=${to}${edu ? '&cal=edu' : ''}`, { credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal: ac.signal });
      if (!r.ok) throw new Error('http');
      j = await r.json();
    } catch (e) { throw calErr('net'); }
    if (j && j.ok === false && j.error === 'none') throw calErr('old');            // 그 묶음에 적어 둔 캘린더가 없다
    if (j && j.ok === false && j.error === 'dup') throw calErr('dup', (Array.isArray(j.dup) ? j.dup : []).map(s => String(s).slice(0, 60)).slice(0, 10));   // 같은 이름의 캘린더가 둘 이상
    if (!j || j.ok !== true || !Array.isArray(j.events)) throw calErr('net');
    if (edu ? j.cal !== 'edu' : (j.cal != null && j.cal !== 'main')) throw calErr('old');   // 물은 쪽의 답이 아니다 → 쓰지 않는다(섞이지 않게)
    const events = calClean(j.events, mon), missing = (Array.isArray(j.missing) ? j.missing : []).map(s => String(s).slice(0, 60)).slice(0, 10);
    if (missing.length && !events.length) throw calErr('perm', missing);          // 적어 둔 캘린더를 하나도 볼 수 없다
    if (events.bad && !events.length && !events.unseen) throw calErr('data');     // 받은 일정이 모두 깨져 있다 → 빈 달로 보이지 않게 읽기 오류로 알린다
    return { events, missing, bad: events.bad, odd: events.odd, oddT: events.oddT, oddE: events.oddE, over: events.over, unseen: events.unseen, inMonth: events.inM, unsure: !!(events.unseen || events.overM || (events.bad && !events.inM)),   /* 살펴본 뒤 넣지 못한 것(over)과 살펴보지 못한 것(unseen)을 따로 · 날짜를 모르는 일정이 있고 그 달에 확인된 일정이 없으면 비었다고 하지 않는다(12차 발견 270 · 308) */ twice: (Array.isArray(j.twice) ? j.twice : []).map(v => String(v).slice(0, 60)).slice(0, 10) };
  } finally { clearTimeout(timer); }
}

const Cal = {
  ym: null,            // 보고 있는 달 { y, m } (m: 1~12). 쪽을 바꿔도 그대로
  cache: new Map(),    // '쪽|읽는 곳|y-m' → { at, ev, missing }   (10분 동안은 다시 읽지 않는다)
  pend: new Map(),     // 같은 열쇠로 읽는 중인 것(같은 것을 두 번 묻지 않는다)
  seq: 0,              // 그리기로 한 차례 — 가장 나중 것만 화면에 그린다
  gen: 0,              // 연결이 바뀐 차례 — 바뀌기 전에 묻던 답은 읽어 둔 것에 넣지 않는다
  side() { return ME.all ? (S.side === 'e' ? 'e' : 'a') : ((ME.depts[0] || ME.dept) === ADULT ? 'a' : 'e'); },   // 지금 보는 쪽
  addr(side) { const p = calParts(DB && DB.cal); return side === 'e' ? p.e : p.a; },
  source(side) { return DEMO ? 'demo' : this.addr(side || this.side()); },   // 체험판은 늘 지어낸 일정만 쓴다(주소가 적혀 있어도 읽지 않는다)
  on() { return DEMO || !!(this.addr('a') || this.addr('e')); },   // 어느 한쪽이라도 연결돼 있으면 달력 자리를 둔다(이쪽이 비었으면 "연결되지 않았다"고 알린다)
  key(side, y, m) { return `${side}|${this.source(side)}|${y}-${m}`; },
  reset() { this.cache.clear(); this.pend.clear(); this.gen++; this.seq++; },   // 연결을 바꾸거나 끊었을 때 · 로그아웃할 때
  now() { const n = new Date(); return { y: n.getFullYear(), m: n.getMonth() + 1 }; },
  /* 달력에 보이는 범위: 그 달 1일이 든 주의 주일부터, 말일이 든 주의 토요일까지 */
  range(y, m) { const a = new Date(y, m - 1, 1), b = new Date(y, m, 0); a.setDate(a.getDate() - a.getDay()); b.setDate(b.getDate() + 6 - b.getDay()); return [a, b]; },
  fresh(hit) { return hit && Date.now() - hit.at < 600000; },
  load(side, y, m, again) {
    const src = this.source(side), k = this.key(side, y, m), hit = this.cache.get(k), gen = this.gen;
    if (!again && this.fresh(hit)) return Promise.resolve(hit);
    if (this.pend.has(k)) return this.pend.get(k);
    const [a, b] = this.range(y, m);
    const job = (async () => {
      const r = src === 'demo' ? { events: side === 'e' ? demoPlanEdu(a, b) : demoPlan(a, b), missing: [], bad: 0 } : await calFetch(src, iso(a), iso(b), side, [iso(new Date(y, m - 1, 1)), iso(new Date(y, m, 0))]);
      r.events.sort((p, q) => (p.d < q.d ? -1 : p.d > q.d ? 1 : p.t < q.t ? -1 : p.t > q.t ? 1 : 0));
      const got = { at: Date.now(), ev: r.events, missing: r.missing, bad: r.bad || 0, over: (r.over || 0) + (r.unseen || 0) ? { o: r.over || 0, u: r.unseen || 0 } : 0, odd: { t: r.oddT || 0, e: r.oddE || 0, n: r.odd || 0 }, unsure: !!r.unsure };
      if (gen === this.gen) this.cache.set(k, got);
      return got;
    })();
    this.pend.set(k, job);
    const done = () => { if (this.pend.get(k) === job) this.pend.delete(k); };
    /* 다시 읽기에 실패하면 전에 읽어 둔 것을 버린다 — 다른 쪽을 보고 돌아왔을 때 옛 일정이 방금 읽은 것처럼 보이지 않게(다시 읽거나 오류를 그대로 보인다, 10차 발견 226) */
    job.then(done, () => { done(); if (gen === this.gen && this.cache.get(k) === hit) this.cache.delete(k); });
    return job;
  },
  head(y, m, note, side) {
    return `<div class="mcal-head"><h2>${m}월 월간 계획</h2><span class="hint">${y}년${ME.all && side ? ' · ' + calSideName(side) : ''}${note ? ' · ' + note : ''}</span><span class="sp"></span>
      <button type="button" class="btn sm" data-cal="-1" aria-label="지난달">◀</button><button type="button" class="btn sm" data-cal="0">이번 달</button><button type="button" class="btn sm" data-cal="1" aria-label="다음 달">▶</button><button type="button" class="btn sm" data-cal="r" title="구글 캘린더에서 다시 읽기">다시 읽기</button></div>`;
  },
  /* 달력 표. 하루의 일정은 종일 일정 먼저, 그다음 시각 순으로 "모두" 적는다 */
  html(y, m, ev, side, missing, bad, over, odd, unsure) {
    const oT = odd && typeof odd === 'object' ? odd.t : 0, oE = odd && typeof odd === 'object' ? odd.e : odd || 0, oO = over && typeof over === 'object' ? over.o : over || 0, oU = over && typeof over === 'object' ? over.u : 0;
    const [a, b] = this.range(y, m), td = today(), weeks = [], WD = ['주일', '월', '화', '수', '목', '금', '토'];
    for (let d = new Date(a); d <= b;) { const w = []; for (let i = 0; i < 7; i++) { w.push(new Date(d)); d.setDate(d.getDate() + 1); } weeks.push(w); }
    const of = ds => ev.filter(x => x.d <= ds && ds <= x.e).sort((p, q) => (!p.t === !q.t ? 0 : p.t ? 1 : -1));
    const cell = d => {
      const ds = iso(d), list = of(ds), cls = [d.getMonth() + 1 !== m ? 'out' : '', ds === td ? 'today' : '', d.getDay() === 0 || list.some(x => x.h || /휴일/.test(x.c)) ? 'sun' : '', list.length ? '' : 'none'].filter(Boolean).join(' ');
      return `<td class="${cls}" data-d="${ds}"><div class="dn">${d.getDate() === 1 || ds === iso(a) ? `${d.getMonth() + 1}/` : ''}${d.getDate()}</div>${list.map(x => `<div class="ev${x.t && x.d === ds ? '' : ' all'}${x.d < ds ? ' cont' : ''}${x.h || /휴일/.test(x.c) ? ' hol' : ''}">${x.t && x.d === ds ? `<b>${esc(x.t)}</b> ` : ''}${esc(x.title)}</div>`).join('')}</td>`;
    };
    const n = ev.filter(x => x.e >= iso(new Date(y, m - 1, 1)) && x.d <= iso(new Date(y, m, 0))).length;
    return `<section class="mcal" id="mcal" data-side="${side}" aria-label="월간 계획">${this.head(y, m, `${m}월 월간 계획 · ${ME.all ? (side === 'e' ? '교육부 ' : ADULT + ' ') : ''}${n}건`, side)}
      <table class="mcal-t"><thead><tr>${WD.map((w, i) => `<th${i ? '' : ' class="sun"'}>${w}</th>`).join('')}</tr></thead>
        <tbody>${weeks.map(w => `<tr>${w.map(cell).join('')}</tr>`).join('')}</tbody></table>
      ${n ? '' : unsure ? '<div class="hint mcal-foot mcal-bad">이 달에 확인된 일정은 0건이지만 일정을 모두 확인하지 못했습니다 — 이 달이 비어 있는지 알 수 없습니다. "다시 읽기"를 눌러 보세요.</div>' : '<div class="hint mcal-foot mcal-empty">이 달에는 캘린더에 적힌 일정이 없습니다.</div>'}${missing && missing.length ? `<div class="hint mcal-foot">읽지 못한 캘린더: ${missing.map(esc).join(', ')}</div>` : ''}${bad ? `<div class="hint mcal-foot mcal-bad">날짜를 알 수 없어 보여 주지 못한 일정이 ${bad}건 있습니다. "다시 읽기"를 눌러 보세요.</div>` : ''}${oT ? `<div class="hint mcal-foot mcal-bad">시각을 알 수 없어 시각 없이 적은 일정이 ${oT}건 있습니다(날짜는 그대로)${oE && odd.n && oT + oE > odd.n ? ` — 그중 ${oT + oE - odd.n}건은 끝 날짜도 알 수 없습니다` : ''}.</div>` : ''}${oE ? `<div class="hint mcal-foot mcal-bad">끝 날짜를 알 수 없어 시작한 날에만 적은 일정이 ${oE}건 있습니다.</div>` : ''}${oO ? `<div class="hint mcal-foot mcal-bad">일정이 너무 많아 ${oO}건은 보여 주지 못했습니다.</div>` : ''}${oU ? `<div class="hint mcal-foot mcal-bad">받은 줄이 너무 많아 ${oU}줄은 살펴보지 못했습니다.</div>` : ''}${this.source(side) === 'demo' ? '<div class="hint mcal-foot">체험판의 계획은 지어낸 것입니다. 실제로는 교회의 구글 캘린더에서 읽어 옵니다(설정 → 월간 계획).</div>' : ''}</section>`;
  },
  /* 이쪽 캘린더가 연결되지 않았다(다른 쪽만 연결됨) — 다른 쪽 일정을 대신 보여 주지 않는다 */
  offHTML(side) {
    return `<section class="mcal mcal-off" id="mcal" data-side="${side}" aria-label="월간 계획"><div class="mcal-head"><h2>월간 계획</h2></div><div class="pv mcal-note">${ME.all ? calSideName(side) + ' ' : ''}월간 계획은 아직 연결되지 않았습니다.${ME.all ? ` <b>설정 → 월간 계획</b>에서 ${calSideName(side)} 캘린더를 연결하면 여기에 보입니다.` : ' 연결은 전체 계정을 쓰는 교역자(교육총괄)에게 요청해 주세요.'}</div></section>`;
  },
  errHTML(y, m, side, e) {
    const kind = e && e.kind, set = ME.all ? ' <b>설정 → 월간 계획</b>에서 다시 연결해 주세요.' : ' 전체 계정을 쓰는 교역자(교육총괄)에게 알려 주세요.';   // 부서 계정에는 누구에게 알릴지 적는다(10차 — 9차 179의 남은 일)
    const msg = kind === 'perm' ? `연결한 구글 계정에서 ${ME.all ? calSideName(side) + ' ' : ''}캘린더${e.names && e.names.length ? `(${e.names.map(esc).join(', ')})` : ''}를 볼 수 없습니다. 그 계정에 캘린더가 공유되어 있는지 확인해 주세요.`
      : kind === 'old' ? `연결된 웹 앱이 ${calSideName(side)} 캘린더를 내주지 않습니다.${set}`
        : kind === 'dup' ? `연결한 구글 계정에 같은 이름의 캘린더${e.names && e.names.length ? `(${e.names.map(esc).join(', ')})` : ''}가 둘 이상 있어 일정을 읽지 않았습니다.${ME.all ? ' 캘린더 이름을 서로 다르게 바꿔 주세요.' : ''}`
        : kind === 'data' ? '월간 계획을 읽었지만 일정의 날짜를 알 수 없어 보여 주지 못했습니다. "다시 읽기"를 눌러 보세요.'
        : `월간 계획을 읽어 오지 못했습니다. 인터넷을 확인하고 "다시 읽기"를 눌러 주세요.${ME.all ? ' 계속 안 되면 설정 → 월간 계획에서 주소를 다시 확인해 주세요.' : ''}`;
    return `<section class="mcal" id="mcal" data-side="${side}" aria-label="월간 계획">${this.head(y, m, '', side)}<div class="pv w mcal-err" data-kind="${['perm', 'old', 'dup', 'data'].includes(kind) ? kind : 'net'}">${msg}</div></section>`;
  },
  wire(box) {
    box.querySelectorAll('[data-cal]').forEach(bt => {
      bt.onclick = () => {
        const s = bt.dataset.cal;
        if (s === '0') this.ym = this.now();
        else if (s !== 'r') { const d = new Date(this.ym.y, this.ym.m - 1 + (+s), 1); this.ym = { y: d.getFullYear(), m: d.getMonth() + 1 }; }
        this.draw(box, s === 'r');
      };
    });
  },
  /* 처음 화면에 달력을 그린다(box: 달력이 들어갈 자리). 읽지 못해도 교적부의 다른 일은 그대로 된다 */
  async draw(box, again) {
    if (!box || !this.on()) return; if (!this.ym) this.ym = this.now();
    const side = this.side(), { y, m } = this.ym, turn = ++this.seq, mine = () => box.isConnected && turn === this.seq;   // 이 뒤에 다시 그리기로 했으면(쪽 · 달이 바뀜) 이 답은 그리지 않는다
    if (!this.source(side)) { box.innerHTML = this.offHTML(side); box.classList.remove('busy'); return; }
    const hit = this.cache.get(this.key(side, y, m));
    if (!again && this.fresh(hit)) { box.innerHTML = this.html(y, m, hit.ev, side, hit.missing, hit.bad, hit.over, hit.odd, hit.unsure); box.classList.remove('busy'); this.wire(box); return; }   // 읽어 둔 달: 화면이 깜박이지 않게 바로
    const shown = box.querySelector('.mcal');
    if (!shown || shown.dataset.side !== side) box.innerHTML = `<section class="mcal" data-side="${side}" aria-label="월간 계획">${this.head(y, m, '읽는 중…', side)}</section>`;   // 다른 쪽 달력이 남아 있으면 지우고 읽는다
    box.classList.add('busy');
    try { const got = await this.load(side, y, m, again); if (!mine()) return; box.innerHTML = this.html(y, m, got.ev, side, got.missing, got.bad, got.over, got.odd, got.unsure); }
    catch (e) { if (!mine()) return; box.innerHTML = this.errHTML(y, m, side, e); }
    box.classList.remove('busy'); this.wire(box);
  },
};

/* 체험판에 보여 줄 지어낸 월간 계획(교회에서 흔한 모임 이름만 쓴다. 사람 이름은 넣지 않는다) */
function demoPlan(a, b) {
  const out = [], add = (d, t, title, days) => { const e = new Date(d); e.setDate(e.getDate() + (days || 1) - 1); out.push({ d: iso(d), e: iso(e), t, title, c: '' }); };
  for (let d = new Date(a); d <= b; d.setDate(d.getDate() + 1)) {
    const wd = d.getDay(), dt = d.getDate(), mo = d.getMonth() + 1, nth = Math.ceil(dt / 7), day = new Date(d);
    if (wd === 0) {
      add(day, '09:00', '주일 1부 예배'); add(day, '11:00', '주일 2부 예배'); add(day, '11:00', '교회학교 예배(영유치 · 초등 · 중고등)'); add(day, '13:30', '오후찬양예배');
      if (nth === 1) { add(day, '', '성찬 주일'); add(day, '15:00', '교육위원회'); }
      if (nth === 2) add(day, '15:00', '교사 월례회');
      if (nth === 3) add(day, '15:00', '목장 리더 모임');
      if (nth === 4) add(day, '15:00', '청년부 임원회');
    }
    if (wd === 2) add(day, '10:00', '교역자 회의');
    if (wd === 3) add(day, '19:30', '수요예배');
    if (wd === 5) add(day, '21:00', '금요기도회');
    if (wd === 6 && nth === 2) add(day, '10:00', '새가족 환영 모임');
    if (wd === 4 && nth === 3) add(day, '', '교사 수련회', 3);
    if (mo === 12 && dt === 25) { add(day, '', '성탄절'); add(day, '11:00', '성탄 축하 예배'); }
    if (mo === 12 && dt === 31) add(day, '23:00', '송구영신예배');
    if (mo === 1 && dt === 1) add(day, '11:00', '신년 감사 예배');
  }
  return out;
}

/* 체험판의 교육부 계획(지어낸 것. 사람 이름은 넣지 않는다). 여러 날 일정이 달력의 첫 주에 걸쳐 들어오는 것도 보이게 범위 엿새 앞부터 짓는다 */
function demoPlanEdu(a, b) {
  const out = [], add = (d, t, title, days) => { const e = new Date(d); e.setDate(e.getDate() + (days || 1) - 1); if (iso(e) >= iso(a)) out.push({ d: iso(d), e: iso(e), t, title, c: '' }); };
  const from = new Date(a); from.setDate(from.getDate() - 6);
  for (let d = from; d <= b; d.setDate(d.getDate() + 1)) {
    const wd = d.getDay(), dt = d.getDate(), mo = d.getMonth() + 1, nth = Math.ceil(dt / 7), day = new Date(d), last = new Date(d.getFullYear(), mo, 0).getDate();
    if (wd === 0) {
      add(day, '09:00', '교사 기도회'); add(day, '11:00', '영유치부 · 초등부 예배'); add(day, '11:00', '중고등부 예배'); add(day, '13:30', '청년부 예배');
      if (nth === 1) add(day, '15:00', '교육위원회');
      if (nth === 2) add(day, '15:00', '교사 월례회');
      if (nth === 3) add(day, '12:30', '부서별 교사 모임');
      if (nth === 4) add(day, '15:00', '청년부 임원회');
      if (mo === 12 && dt > last - 7) add(day, '', '진급식 · 졸업식');
    }
    if (wd === 6 && nth === 1) add(day, '10:00', '교사 교육');
    if (wd === 6 && nth === 3) add(day, '14:00', '중고등부 토요 모임');
    if (wd === 5 && nth === 2) add(day, '19:30', '청년부 금요 모임');
    if (mo === 1 && wd === 4 && nth === 2) add(day, '', '겨울성경학교', 3);
    if (mo === 2 && wd === 5 && nth === 3) add(day, '', '교사 수련회', 2);
    if (mo === 7 && wd === 4 && nth === 4) add(day, '', '여름성경학교', 3);
    if (mo === 8 && wd === 4 && nth === 2) add(day, '', '청년부 여름 수련회', 3);
    if (mo === 12 && dt === 23) add(day, '', '성탄 발표회 준비', 2);
    if (mo === 12 && dt === 25) add(day, '11:00', '성탄 축하 발표회');
  }
  return out.filter(x => x.d <= iso(b));
}
