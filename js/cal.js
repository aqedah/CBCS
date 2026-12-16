/* 처음 화면의 월간 계획.
   구글 캘린더의 일정을 읽어 와서 "보여 주기만" 한다(일정을 고치는 것은 구글 캘린더에서).
   구글 캘린더의 달 보기는 하루에 일정이 많으면 "+N개 더보기"로 접는다 → 여기서는 몇 개든 접지 않고 모두 적는다(칸이 일정만큼 길어진다).

   읽어 오는 길: 캘린더를 볼 수 있는 사람이 자기 구글 계정에 작은 "웹 앱"(calendar-bridge.gs)을 하나 만들어 두고, 그 주소를 "자료 → 월간 계획"에 적는다.
     · 주소는 서버의 설정 문서(member/main의 cal)에만 있다 — 이 공개 저장소에는 적지 않는다(주소를 아는 사람은 일정 제목을 읽을 수 있다).
     · 보내는 것은 날짜 두 개(from · to)뿐. 교인 자료는 쓰지도 보내지도 않는다.
     · 받는 것은 날짜 · 시각 · 제목뿐. 화면에 넣을 때는 글자로만 넣는다(esc).
   체험판은 지어낸 계획을 보여 준다. 연결이 없으면 달력을 보이지 않는다.

   일정 한 건: { d: 시작 날짜 'YYYY-MM-DD', e: 끝 날짜(그날까지), t: 시작 시각 'HH:MM'(종일이면 ''), title, c: 캘린더 이름 } */
const CAL_ADDR = /^https:\/\/script\.google\.com\/(?:a\/macros\/[\w.-]+\/|macros\/)s\/[\w-]+\/exec$/;
const calAddr = s => { const u = String(s || '').trim().split(/[?#]/)[0]; return CAL_ADDR.test(u) ? u : ''; };   // 웹 앱 주소가 맞으면 그 주소, 아니면 ''
const CAL_DAY = /^\d{4}-\d{2}-\d{2}$/;
function calClean(list) {
  const out = [];
  for (const x of (Array.isArray(list) ? list : []).slice(0, 3000)) {
    if (!x || !CAL_DAY.test(x.d)) continue;
    const e = CAL_DAY.test(x.e) && x.e >= x.d ? x.e : x.d;
    out.push({ d: x.d, e, t: /^\d{2}:\d{2}$/.test(x.t) ? x.t : '', title: String(x.title == null ? '' : x.title).trim().slice(0, 200) || '(제목 없음)', c: String(x.c == null ? '' : x.c).slice(0, 60) });
  }
  return out;
}
/* 웹 앱에서 from ~ to(그날까지)의 일정을 읽는다 → { events, missing: 찾지 못한 캘린더 이름들 } */
async function calFetch(url, from, to) {
  const ac = new AbortController(), timer = setTimeout(() => ac.abort(), 15000);
  try {
    const r = await fetch(`${url}?from=${from}&to=${to}`, { credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal: ac.signal });
    if (!r.ok) throw new Error('http');
    const j = await r.json();
    if (!j || j.ok !== true || !Array.isArray(j.events)) throw new Error('shape');
    return { events: calClean(j.events), missing: (Array.isArray(j.missing) ? j.missing : []).map(s => String(s).slice(0, 60)).slice(0, 10) };
  } finally { clearTimeout(timer); }
}

const Cal = {
  ym: null,            // 보고 있는 달 { y, m } (m: 1~12)
  cache: new Map(),    // '읽는 곳|y-m' → { at, ev }   (10분 동안은 다시 읽지 않는다)
  source() { const u = calAddr(DB && DB.cal); return u || (DEMO ? 'demo' : ''); },
  on() { return !!this.source(); },
  now() { const n = new Date(); return { y: n.getFullYear(), m: n.getMonth() + 1 }; },
  /* 달력에 보이는 범위: 그 달 1일이 든 주의 주일부터, 말일이 든 주의 토요일까지 */
  range(y, m) { const a = new Date(y, m - 1, 1), b = new Date(y, m, 0); a.setDate(a.getDate() - a.getDay()); b.setDate(b.getDate() + 6 - b.getDay()); return [a, b]; },
  async load(y, m, fresh) {
    const src = this.source(), k = `${src}|${y}-${m}`, hit = this.cache.get(k);
    if (hit && !fresh && Date.now() - hit.at < 600000) return hit.ev;
    const [a, b] = this.range(y, m), ev = src === 'demo' ? demoPlan(a, b) : (await calFetch(src, iso(a), iso(b))).events;
    ev.sort((p, q) => (p.d < q.d ? -1 : p.d > q.d ? 1 : p.t < q.t ? -1 : p.t > q.t ? 1 : 0));
    this.cache.set(k, { at: Date.now(), ev }); return ev;
  },
  head(y, m, note) {
    return `<div class="mcal-head"><h2>${m}월 월간 계획</h2><span class="hint">${y}년${note ? ' · ' + note : ''}</span><span class="sp"></span>
      <button type="button" class="btn sm" data-cal="-1" aria-label="지난달">◀</button><button type="button" class="btn sm" data-cal="0">이번 달</button><button type="button" class="btn sm" data-cal="1" aria-label="다음 달">▶</button><button type="button" class="btn sm" data-cal="r" title="구글 캘린더에서 다시 읽기">다시 읽기</button></div>`;
  },
  /* 달력 표. 하루의 일정은 종일 일정 먼저, 그다음 시각 순으로 "모두" 적는다 */
  html(y, m, ev) {
    const [a, b] = this.range(y, m), td = today(), weeks = [], WD = ['주일', '월', '화', '수', '목', '금', '토'];
    for (let d = new Date(a); d <= b;) { const w = []; for (let i = 0; i < 7; i++) { w.push(new Date(d)); d.setDate(d.getDate() + 1); } weeks.push(w); }
    const of = ds => ev.filter(x => x.d <= ds && ds <= x.e).sort((p, q) => (!p.t === !q.t ? 0 : p.t ? 1 : -1));
    const cell = d => {
      const ds = iso(d), list = of(ds), cls = [d.getMonth() + 1 !== m ? 'out' : '', ds === td ? 'today' : '', d.getDay() === 0 || list.some(x => /휴일/.test(x.c)) ? 'sun' : '', list.length ? '' : 'none'].filter(Boolean).join(' ');
      return `<td class="${cls}" data-d="${ds}"><div class="dn">${d.getDate() === 1 || ds === iso(a) ? `${d.getMonth() + 1}/` : ''}${d.getDate()}</div>${list.map(x => `<div class="ev${x.t && x.d === ds ? '' : ' all'}${x.d < ds ? ' cont' : ''}${/휴일/.test(x.c) ? ' hol' : ''}">${x.t && x.d === ds ? `<b>${esc(x.t)}</b> ` : ''}${esc(x.title)}</div>`).join('')}</td>`;
    };
    const n = ev.filter(x => x.e >= iso(new Date(y, m - 1, 1)) && x.d <= iso(new Date(y, m, 0))).length;
    return `<section class="mcal" id="mcal" aria-label="월간 계획">${this.head(y, m, `일정 ${n}건 · 하루의 일정을 접지 않고 모두 보여 줍니다`)}
      <table class="mcal-t"><thead><tr>${WD.map((w, i) => `<th${i ? '' : ' class="sun"'}>${w}</th>`).join('')}</tr></thead>
        <tbody>${weeks.map(w => `<tr>${w.map(cell).join('')}</tr>`).join('')}</tbody></table>
      ${n ? '' : '<div class="hint mcal-foot">이 달에는 캘린더에 적힌 일정이 없습니다.</div>'}${this.source() === 'demo' ? '<div class="hint mcal-foot">체험판의 계획은 지어낸 것입니다. 실제로는 교회의 구글 캘린더에서 읽어 옵니다(자료 → 월간 계획).</div>' : ''}</section>`;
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
  async draw(box, fresh) {
    if (!box || !this.on()) return; if (!this.ym) this.ym = this.now();
    const { y, m } = this.ym, same = () => box.isConnected && this.ym.y === y && this.ym.m === m;
    const hit = this.cache.get(`${this.source()}|${y}-${m}`);
    if (hit && !fresh && Date.now() - hit.at < 600000) { box.innerHTML = this.html(y, m, hit.ev); this.wire(box); return; }   // 읽어 둔 달: 화면이 깜박이지 않게 바로
    if (!box.firstChild) box.innerHTML = `<section class="mcal" aria-label="월간 계획">${this.head(y, m, '읽는 중…')}</section>`;
    box.classList.add('busy');
    try { const ev = await this.load(y, m, fresh); if (!same()) return; box.innerHTML = this.html(y, m, ev); }
    catch (e) {
      if (!same()) return;
      box.innerHTML = `<section class="mcal" id="mcal" aria-label="월간 계획">${this.head(y, m, '')}<div class="pv w mcal-err">월간 계획을 읽어 오지 못했습니다. 인터넷을 확인하고 "다시 읽기"를 눌러 주세요.${ME.all ? ' 계속 안 되면 자료 → 월간 계획에서 주소를 다시 확인해 주세요.' : ''}</div></section>`;
    }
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
