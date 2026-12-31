'use strict';
/* ---------- 저장소와 로그인 ----------
   실제: Firebase 로그인 + Firestore.  누가 무엇을 보는지는 서버 규칙(firestore.rules)이 막는다 — 화면에서만 가리는 것이 아니다.
         로그인: 구글 계정(관리자가 승인한 사람만) · 공용 계정 bible(ID + 비밀번호, 관리자가 "공용 계정 닫기"를 누르기 전까지)
         member/main                 고르는 목록 · 마지막 백업 날짜
         member/main/staff/{이메일}  승인 명단: 이름 · 전체(all) 또는 맡은 부서들(depts) · 관리자(admin).  관리자만 읽고 고친다(본인은 자기 줄만 읽는다)
                                      staff/_off 가 있으면 공용 계정은 닫힌 것
         member/main/ask/{이메일}    승인 요청(이름 · 시각).  구글로 처음 들어온 사람이 남기고 관리자가 승인하거나 지운다
         member/main/people/{사람}   사람 한 명(교인기록카드의 칸 + 가정 hid · 순서 ord + 마지막으로 저장한 사람 upBy · 때 upAt).  부서만 보는 사람은 자기 부서(dept) 사람만 읽는다
         member/main/houses/{가정}   주소 · 전화(집) · 주거환경 + 가족 요약 fam[](이름 · 관계 · 휴대폰 · 소속) + 그 집에 있는 소속 depts[].
                                      부서만 보는 사람은 자기 부서 사람이 있는 집만 읽는다(부모는 요약으로만 보인다)
         member/main/visits/{가정}   심방카드 items[].  전체를 보는 사람만
         member/main/photos/{사람}   사진 한 장(줄인 JPEG) + 소속.  카드를 열 때만 읽는다
         member/main/photos/att~{부서}~{주일} · rep~{보고서}   교육부 출석부 · 보고서(bk: 1, dept).  사진과 같은 자리에 두는 까닭: "자기 부서 것만 읽고 쓰고 지운다"는 규칙이 이미 그대로 걸려 있어
                                      규칙을 새로 게시하지 않아도 된다(2026-12-22). 출석부는 바뀐 칸만 덧써서 두 분이 함께 적어도 서로의 것을 지우지 않는다
   체험(?demo=1 또는 파일을 직접 연 경우): 가상 자료, 이 브라우저에만 저장 */
const DEMO = new URLSearchParams(location.search).has('demo') || location.protocol === 'file:';
const LOGINS = window.CBCS_LOGINS || {};
const ROOT = 'member';   // 서버에서 교적부가 놓인 자리(member/main/…). firestore.rules의 match /member/… 와 같아야 한다
/* 지금 들어온 사람: all = 전체(장년 포함), depts = 맡은 부서들(부서만 보는 사람), admin = 사용자를 승인하는 사람, old = 공용 계정(bible) */
let ME = { id: 'demo', all: true, dept: '', depts: [], admin: true, label: '체험', name: '체험', email: '', old: false };
/* 공용 계정: config.js의 CBCS_LOGINS 주소로 가린다 */
const roleOf = email => { const e = String(email || '').toLowerCase(); for (const id in LOGINS) { const r = LOGINS[id]; if (String(r.email).toLowerCase() === e) { const all = !!r.all, ds = all ? [] : r.depts || []; return { id, all, dept: ds[0] || '', depts: [...ds], admin: all, label: all ? '전체' : r.label || ds.join(' · ') || id, off: r.off || '_off', name: '공용 계정 ' + id, email: e, old: true }; } } return null; };
/* 구글 계정: 승인 명단의 한 줄 → 볼 수 있는 범위.  전체도 부서도 없으면 null(승인은 되었지만 범위가 비었다) */
const staffRole = (email, d) => {
  const all = !!d && d.all === true, depts = all || !d || !Array.isArray(d.depts) ? [] : [...new Set(d.depts.filter(x => typeof x === 'string' && x))];
  if (!all && !depts.length) return null;
  return { id: email, all, dept: depts[0] || '', depts, admin: all && d.admin === true, label: all ? '전체' : depts.join(' · '), name: String(d.name || '').trim().slice(0, 40) || String(email).split('@')[0], email, old: false };
};
const isStaffId = id => String(id).includes('@');   // staff/_off 같은 표시는 사람이 아니다
/* 승인 명단을 다루는 관리자 화면이 보는 것(관리자만 채워진다) */
const ADM = { on: false, staff: new Map(), ask: new Map(), off: null, offE: null, lock: null, logs: null };   // lock: 구글 관리자가 두 분이 되어 공용 계정이 승인하지 못하게 된 표시(staff/_lock) · logs: 불러 본 기록

const personDoc = p => { const z = P0(), o = {}; for (const k in z) if (k !== 'id') o[k] = p[k] == null ? z[k] : p[k]; o.status = stOut(o.status); if (Array.isArray(p.links) && p.links.length) o.links = capLinks(p.links); ['uy', 'upY', 'upF', 'gAdj', 'gAdjY', 'gAdjP', 'unitBy'].forEach(k => { if (p[k]) o[k] = String(p[k]); }); ['plan', 'uh', 'upW', ...(ME.all ? [] : ['scan'])].forEach(k => { if (p[k] && Object.keys(p[k]).length) o[k] = p[k]; }); return o; };   // links: 가져올 때 사람이 "같은 사람"으로 정한 줄의 표시(있을 때만 올린다)
const normV = v => Object.assign({ id: v.id, date: v.date || '', by: v.by || '', bible: v.bible || '', hymn: v.hymn || '', text: v.text || '', pray: v.pray || '' }, v.src ? { src: String(v.src).slice(0, 300) } : null);   // src: 명단의 최근 심방일로 만든 기록이면 그 줄의 사람(이름/생년월일) — 분가할 때 어느 집의 기록인지 가린다(12차 발견 245 · 286)
/* 가정 문서의 가족 요약은 부서 계정도 받는다: 교적 상태는 소천만 남기고 제적 · 전출 · 비교인 …은 싣지 않는다(32차 936). 소천은 알아야 한다 — 돌아가신 부모의 안부를 묻지 않게 */
const stFam = s => { const o = stOut(s || '재적'); return o === stOut('소천') ? o : '재적'; };
const houseDoc = hid => {
  const h = IDX.house.get(hid), f = famOf(hid);
  return { address: h.address || '', tel: h.tel || '', housing: h.housing || '', updated: h.updated || '', depts: [...new Set(f.map(p => p.dept).filter(Boolean))].sort(),
    fam: f.map(p => ({ id: p.id, ord: p.ord || 0, name: p.name || '', rel: p.rel || '', phone: p.phone || '', dept: p.dept || '', status: stFam(p.status) })) };
};
const metaDoc = () => ({ church: DB.church, lists: DB.lists, backupAt: DB.backupAt || '', cal: DB.cal || '', ...(DB.soc ? { soc: DB.soc } : {}) });   // soc: 전도회를 해마다 다시 정하기 · cal: 월간 계획을 읽어 오는 주소(js/cal.js)
const scanIds = () => new Set(DB.people.flatMap(p => scanOf(p).map(x => x.k)));   // 실물 카드의 쪽(js/scan.js)
/* 실물 카드의 쪽 목록: 사람 문서가 아니라 전체를 보는 분만 읽는 자리(member/main/visits/scan~{사람})에 둔다 — 두 분이 함께 넣어도 서로의 쪽이 남고(30차 발견 868), 부서 계정은 목록도 보거나 비울 수 없다(869).
   처음(12/23 오후)에는 사람 문서의 scan 칸에 적었다. 그렇게 적힌 것은 전체를 보는 분이 들어올 때 옮긴다 */
const scanMerge = (base, mine, theirs) => { const has = (L, k) => L.some(x => x.k === k), at = (L, k) => L.find(x => x.k === k), same = JSON.stringify(base) === JSON.stringify(theirs), L = same ? mine : theirs.filter(x => has(mine, x.k) || !has(base, x.k)).map(x => { const m = at(mine, x.k), b = at(base, x.k); return m && b && (m.r || 0) !== (b.r || 0) ? m : x; }).concat(mine.filter(x => !has(base, x.k) && !has(theirs, x.k))); return L.map(x => ({ k: x.k, r: x.r || 0 })); };
/* 가정 문서의 가족 요약 · 심방카드: 처음(base)과 견주어 내가 바꾼 분 · 칸만 지금 서버의 것(theirs)에 넣는다(31차 발견 906 · 916) */
const famMerge = (base, mine, theirs) => {
  const by = L => new Map(L.filter(x => x && x.id).map(x => [x.id, x])), B = by(base), M = by(mine), T = by(theirs), J = v => JSON.stringify(v == null ? '' : v), out = [];
  mine.forEach(m => { const b = B.get(m.id), t = T.get(m.id); if (b && !t && Object.keys(m).every(k => J(m[k]) === J(b[k]))) return; if (!b || !t) return out.push(m); const o = Object.assign({}, m); Object.keys(m).forEach(k => { if (J(m[k]) === J(b[k]) && t[k] != null) o[k] = t[k]; }); out.push(o); });
  theirs.forEach(t => { if (t && t.id && !B.has(t.id) && !M.has(t.id)) out.push(t); }); const S = out.map((x, i) => [x, i]).sort((a, b) => (a[0].ord || 0) - (b[0].ord || 0) || a[1] - b[1]).map(x => ('status' in x[0] ? Object.assign({}, x[0], { status: stFam(x[0].status) }) : x[0])); return { fam: S, depts: [...new Set(S.map(x => x.dept).filter(Boolean))].sort() };
};
const visMerge = (base, mine, theirs) => { const by = L => new Map(L.map(x => [x.id, x])), J = JSON.stringify, B = by(base), M = by(mine), T = by(theirs), N = v => J(normV(v)); return mine.filter(m => T.has(m.id) || !B.has(m.id) || N(m) !== N(B.get(m.id))).map(m => (B.has(m.id) && T.has(m.id) && N(m) === N(B.get(m.id)) ? T.get(m.id) : m)).concat(theirs.filter(t => !B.has(t.id) && !M.has(t.id))); };
const photoIds = () => new Map(DB.people.filter(p => p.photo).map(p => [p.id, p.dept || '']));

/* 체험판의 승인 명단: 가상 사람 · 가상 주소(example.com)뿐이다 */
const demoStaff = () => ({
  staff: { 'demo@example.com': { name: '체험하는 나', all: true, admin: true }, 'pastor.b@example.com': { name: '가상 부목사', all: true, admin: true },
    'pastor.c@example.com': { name: '가상 전도사', all: true }, 'edu.d@example.com': { name: '가상 교육전도사', all: false, depts: ['초등부', '중고등부'] } },
  ask: { 'new.e@example.com': { name: '새로 온 가상 전도사', at: new Date(Date.now() - 36e5).toISOString() } }, off: null, lock: null, log: [] });

const LocalStore = {
  kind: 'demo', KEY: 'cbcs-gyojeok-demo-v3', PKEY: 'cbcs-gyojeok-demo-photos', pq: new Map(), mem: null,
  load() { try { const t = localStorage.getItem(this.KEY); if (t) { const d = JSON.parse(t); if (d && d.v === 2) return fixDB(d); } } catch (e) { /* 저장소를 못 쓰는 브라우저 */ } return null; },
  photos() { if (!this.mem) { try { this.mem = JSON.parse(localStorage.getItem(this.PKEY) || '{}') || {}; } catch (e) { this.mem = {}; } } return this.mem; },
  push() {
    const ph = this.photos(), keep = photoIds();
    this.pq.forEach((d, id) => { if (d) ph[id] = d; else delete ph[id]; }); this.pq.clear();
    for (const id in ph) if (!keep.has(id)) delete ph[id];   // 사람이 지워지면 사진도 지운다
    try { localStorage.setItem(this.KEY, JSON.stringify(DB)); localStorage.setItem(this.PKEY, JSON.stringify(ph)); } catch (e) { if (this.sNew.size) { this.sNew.clear(); return Promise.reject(new Error('full')); } /* 체험판은 저장이 안 되어도 계속 쓴다 — 실물 카드를 넣는 중이면 넣지 못했다고 알린다(933) */ }
    if (this.sNew.size || this.sm) { try { this.scanSave(); } catch (e) { /* 저장해 둔 것은 그대로 남는다 */ } this.sNew.clear(); }
    return Promise.resolve();
  },
  regPut() { return this.push(); }, regAll() { return this.push(); },   // 명부(체험판): 자료와 함께 이 브라우저에
  photoQueue(id, data) { this.pq.set(id, data); },
  photoGet(id) { return Promise.resolve(this.photos()[id] || null); },
  photoAll() { return Promise.resolve(Object.assign({}, this.photos())); },
  /* 실물 카드(체험판): 이 브라우저에만. 자리(약 5MB)가 모자라면 넣지 못했다고 알린다 */
  CKEY: 'cbcs-gyojeok-demo-scans', sm: null, scans() { if (!this.sm) { try { this.sm = JSON.parse(localStorage.getItem(this.CKEY) || '{}') || {}; } catch (e) { this.sm = {}; } } return this.sm; },
  scanSave() { const s = this.scans(), now = scanIds(); const out = {}; for (const k in s) if (now.has(k) || this.sNew.has(k)) out[k] = s[k]; localStorage.setItem(this.CKEY, JSON.stringify(out)); },
  sNew: new Set(), async scanPut(k, d) { this.scans()[k] = d; this.sNew.add(k); try { this.scanSave(); } catch (e) { delete this.scans()[k]; this.sNew.delete(k); throw new Error('full'); } }, async scanDel(k) { delete this.scans()[k]; this.sNew.delete(k); try { this.scanSave(); } catch (e) { /* 줄어드는 것이라 실패하지 않는다 */ } }, scanGet(k) { return Promise.resolve(this.scans()[k] || (/^demo-/.test(k) ? scanDemo(k) : null)); }, scanLeft(id) { return Promise.resolve(scanOf(IDX.person.get(id)).length); },
  why(e) { return e && e.message === 'full' ? '체험판은 이 브라우저의 작은 자리에만 저장합니다. 쪽을 지우거나 "처음으로 되돌리기"를 눌러 주세요.' : '저장하지 못했습니다.'; },
  /* 승인 명단(체험판): 이 브라우저에만 남는다 */
  SKEY: 'cbcs-gyojeok-demo-staff', am: null, acb: null,
  adm() { if (!this.am) { let d = null; try { d = JSON.parse(localStorage.getItem(this.SKEY) || 'null'); } catch (e) { d = null; } this.am = d && d.staff && d.ask ? d : demoStaff(); } return this.am; },
  admSave() {
    try { localStorage.setItem(this.SKEY, JSON.stringify(this.am)); } catch (e) { /* 체험판은 저장이 안 되어도 계속 쓴다 */ }
    ADM.on = true; ADM.staff = new Map(Object.entries(clone(this.am.staff))); ADM.ask = new Map(Object.entries(clone(this.am.ask))); ADM.off = this.am.off || null; ADM.offE = this.am.offE || null; ADM.lock = this.am.lock || null; if (this.acb) this.acb();
  },
  admReset() { this.am = demoStaff(); this.admSave(); },
  watchAdmin(cb) { this.acb = cb; this.adm(); this.admSave(); },
  stopAdmin() { this.acb = null; },
  approve(email, d) { const a = this.adm(); a.staff[email] = d; delete a.ask[email]; this.admSave(); return Promise.resolve(); },
  staffPut(email, d) { this.adm().staff[email] = d; this.admSave(); return Promise.resolve(); },
  staffDel(email) { delete this.adm().staff[email]; this.admSave(); return Promise.resolve(); },
  askDel(email) { delete this.adm().ask[email]; this.admSave(); return Promise.resolve(); },
  closeOld(by) { this.adm().off = { by, at: nowISO() }; this.admSave(); return Promise.resolve(); },
  eduOpen(on, by) { this.adm().offE = on ? null : { by, at: nowISO() }; this.admSave(); return Promise.resolve(); },
  lockOld(by) { this.adm().lock = { by, at: nowISO() }; this.admSave(); return Promise.resolve(); },
  /* 기록(체험판): 이 브라우저에만, 최근 200건 */
  logPut(act, n) { const a = this.adm(), at = nowISO(); a.log = (a.log || []).concat({ who: ME.email || 'demo@example.com', name: ME.name || '', act: String(act).slice(0, 40), n: Math.max(0, Math.round(+n || 0)), at, ym: today().slice(0, 7) }).slice(-200); try { localStorage.setItem(this.SKEY, JSON.stringify(a)); } catch (e) { /* 무시 */ } },
  logList(ym) { return Promise.resolve((this.adm().log || []).filter(x => x.ym === ym).map(x => clone(x))); },
  logClear() { const a = this.adm(), n = (a.log || []).length; a.log = []; this.admSave(); return Promise.resolve(n); },
};

/* 출석 문서 { m: 사람 → 1 · 0, w: 사람 → 결석 사유 }를 한 겹으로: 사유는 'w~사람' */
const attFlat = d => { const o = {}; Object.entries((d && d.m) || {}).forEach(([k, v]) => { if (v === 0 || v === 1) o[k] = v; }); Object.entries((d && d.w) || {}).forEach(([k, v]) => { if (typeof v === 'string' && v) o['w~' + k] = v; }); return o; };
const FireStore = {
  kind: 'fire', f: null, auth: null, db: null, unsub: [], unsubMe: [], unsubA: [], timer: 0, rawM: null, rawP: new Map(), rawH: new Map(), rawV: new Map(), rawB: new Map(), qP: [], qH: [], qB: [],
  syncP: new Map(), syncH: new Map(), syncV: new Map(), syncB: new Map(), syncD: new Map(), meta: '', pq: new Map(), photoDept: new Map(), syncS: new Map(), junk: new Set(),
  async load() {
    if (this.f) return;
    const B = 'https://www.gstatic.com/firebasejs/10.14.1/';
    const [a, b, c] = await Promise.all([import(B + 'firebase-app.js'), import(B + 'firebase-auth.js'), import(B + 'firebase-firestore.js')]);
    const app = a.initializeApp(window.CBCS_FIREBASE, 'member');   // 교육부 수첩 등 다른 화면의 로그인과 섞이지 않게 이름을 따로 둔다
    this.f = Object.assign({}, b, c); this.auth = b.getAuth(app); this.db = c.getFirestore(app);
    if (this.auth.authStateReady) await this.auth.authStateReady(); else await new Promise(ok => { const off = b.onAuthStateChanged(this.auth, () => { off(); ok(); }); });
  },
  user() { return (this.auth && this.auth.currentUser) || null; },
  /* 구글로 들어왔는가(아니면 공용 계정) */
  isGoogle() { const u = this.user(); return !!u && (u.providerData || []).some(x => x && x.providerId === 'google.com'); },
  /* 지금 들어온 사람의 범위. 구글: 서버의 승인 명단에서 자기 줄을 읽는다 — 없으면 null(승인 전), 있지만 범위가 비었으면 { none: true } */
  async role() {
    const u = this.user(); if (!u) return null;
    if (!this.isGoogle()) { const r = roleOf(u.email); if (r && r.admin) { try { if ((await this.f.getDoc(this.ref('staff', '_lock'))).exists()) r.admin = false; } catch (e) { /* 읽지 못하면 서버 규칙이 막는다 */ } } return r; }   // 구글 관리자가 두 분이 되면 공용 계정은 승인하지 못한다
    const s = await this.f.getDoc(this.ref('staff', u.email));
    return s.exists() ? staffRole(u.email, s.data()) || { none: true } : null;
  },
  /* 구글 로그인: 작은 창(팝업)에서 계정을 고른다. 고를 계정을 늘 묻는다(한 컴퓨터를 여럿이 쓸 때 다른 사람 계정으로 들어가지 않게) */
  async google(keep) {
    const f = this.f; await f.setPersistence(this.auth, keep ? f.browserLocalPersistence : f.browserSessionPersistence);
    const pv = new f.GoogleAuthProvider(); pv.setCustomParameters({ prompt: 'select_account' });
    await f.signInWithPopup(this.auth, pv);
  },
  /* 승인 요청을 남긴다(이미 있으면 그대로) */
  async askFor() {
    const u = this.user(), f = this.f, r = this.ref('ask', u.email);
    try { if ((await f.getDoc(r)).exists()) return; } catch (e) { /* 아래에서 다시 해 본다 */ }
    await f.setDoc(r, { name: String(u.displayName || '').trim().slice(0, 60), at: nowISO() });
  },
  /* 내 승인 줄을 지켜본다: 승인되면 · 범위가 바뀌면 · 지워지면 알린다 */
  watchMe(cb) { const u = this.user(); if (!u) return; this.unsubMe.push(this.f.onSnapshot(this.ref('staff', u.email), s => cb(s.exists() ? s.data() : null), () => cb(undefined))); },
  /* 공용 계정: "공용 계정 닫기" 표시(staff/_off)를 지켜본다 — 닫히면 이미 열어 둔 창도 곧바로 비우고 로그아웃한다(14차 발견 342) */
  watchOff(cb) { this.unsubMe.push(this.f.onSnapshot(this.ref('staff', ME.off || '_off'), s => { if (s.exists()) cb(); }, () => { /* 못 읽음: 예전 규칙 — 다음 요청부터 서버가 거절한다 */ })); },
  stopMe() { this.unsubMe.forEach(u => { try { u(); } catch (e) { /* 무시 */ } }); this.unsubMe = []; },
  /* 관리자: 승인 명단과 요청을 듣는다 */
  watchAdmin(cb) {
    const f = this.f, seen = { s: false, a: false }, raw = new Map(); this.stopAdmin(); ADM.on = true;
    const on = (k, col, map) => this.unsubA.push(f.onSnapshot(this.col(col), snap => {
      snap.docChanges().forEach(ch => { if (ch.type === 'removed') map.delete(ch.doc.id); else map.set(ch.doc.id, ch.doc.data()); });
      if (k === 's') { ADM.off = raw.get('_off') || null; ADM.offE = raw.get('_offedu') || null; ADM.lock = raw.get('_lock') || null; ADM.staff = new Map([...raw].filter(([id]) => isStaffId(id))); }
      seen[k] = true; if (seen.s && seen.a) cb();
    }, () => { ADM.on = false; cb(); }));
    on('s', 'staff', raw); on('a', 'ask', ADM.ask);
  },
  stopAdmin() { this.unsubA.forEach(u => { try { u(); } catch (e) { /* 무시 */ } }); this.unsubA = []; ADM.on = false; ADM.staff = new Map(); ADM.ask = new Map(); ADM.off = null; ADM.offE = null; ADM.lock = null; ADM.logs = null; },
  async approve(email, d) { const b = this.f.writeBatch(this.db); b.set(this.ref('staff', email), d); b.delete(this.ref('ask', email)); await b.commit(); },
  staffPut(email, d) { return this.f.setDoc(this.ref('staff', email), d); },
  staffDel(email) { return this.f.deleteDoc(this.ref('staff', email)); },
  askDel(email) { return this.f.deleteDoc(this.ref('ask', email)); },
  closeOld(by) { return this.f.setDoc(this.ref('staff', '_off'), { by, at: nowISO() }); },
  eduOpen(on, by) { const r = this.ref('staff', '_offedu'); return on ? this.f.deleteDoc(r) : this.f.setDoc(r, { by, at: nowISO() }); },
  lockOld(by) { return this.f.setDoc(this.ref('staff', '_lock'), { by, at: nowISO() }); },
  /* 본인 다시 확인(잠금 풀기 · 자료를 내보내기 전): 지금 들어와 있는 계정으로만 — 다른 계정을 고르면 실패한다(auth/user-mismatch) */
  async reauthGoogle() { const f = this.f, pv = new f.GoogleAuthProvider(); pv.setCustomParameters({ prompt: 'select_account' }); await f.reauthenticateWithPopup(this.user(), pv); },
  async reauthPw(pw) { const f = this.f, u = this.user(); await f.reauthenticateWithCredential(u, f.EmailAuthProvider.credential(u.email, pw)); },
  /* 기록: 한 건씩 새로 쓴다(고치거나 지우지 못한다 — 규칙). 관리자는 달마다 읽는다 */
  logPut(d) { return this.f.setDoc(this.ref('log', uid()), d); },
  async logList(ym) { const s = await this.f.getDocs(this.f.query(this.col('log'), this.f.where('ym', '==', ym))); const out = []; s.forEach(d => out.push(d.data())); return out; },
  /* 기록 초기화(관리자): 남아 있는 기록을 모두 지운다 — 400건씩 묶어서 */
  async logClear() { const s = await this.f.getDocs(this.col('log')), ids = []; s.forEach(d => ids.push(d.id)); for (let i = 0; i < ids.length; i += 400) { const b = this.f.writeBatch(this.db); ids.slice(i, i + 400).forEach(id => b.delete(this.ref('log', id))); await b.commit(); } return ids.length; },
  async login(id, pw, keep) {
    const key = String(id || '').trim().toLowerCase(), r = LOGINS[key] || Object.values(LOGINS).find(x => String(x.email).toLowerCase() === key);
    if (!r) { const e = new Error('unknown id'); e.code = 'app/unknown-id'; throw e; }
    const f = this.f; await f.setPersistence(this.auth, keep ? f.browserLocalPersistence : f.browserSessionPersistence);
    await f.signInWithEmailAndPassword(this.auth, r.email, pw);
  },
  async logout() { this.stop(); this.stopMe(); this.stopAdmin(); try { await this.f.signOut(this.auth); } catch (e) { /* 이미 나간 상태 */ } },
  stop() {
    clearTimeout(this.timer); this.unsub.forEach(u => { try { u(); } catch (e) { /* 무시 */ } }); this.unsub = []; this.rawM = null;
    [this.rawP, this.rawH, this.rawV, this.rawB, this.syncP, this.syncH, this.syncV, this.syncB, this.pq, this.photoDept].forEach(m => m.clear()); this.qP = []; this.qH = []; this.qB = []; this.meta = '';
  },
  col(name) { return this.f.collection(this.db, ROOT, 'main', name); },
  ref(name, id) { return this.f.doc(this.db, ROOT, 'main', name, id); },
  /* 서버 자료를 듣기 시작한다. 처음 한 번 다 받으면 끝나고, 그 뒤로는 누가 고칠 때마다 화면이 따라 바뀐다.
     부서만 보는 사람은 맡은 부서마다 그 부서 사람 · 그 부서 사람이 있는 집만 달라고 한다(그 밖의 것은 서버가 내주지 않는다).
     두 부서에 걸친 집은 두 물음에서 다 올 수 있어, 부서마다 따로 받아 두고 합친다(한쪽에서 빠져도 다른 쪽에 있으면 남는다) */
  start() {
    const f = this.f; this.stop(); DB = blankDB(); reindex();
    const ds = ME.all ? [''] : ME.depts; this.qP = ds.map(() => new Map()); this.qH = ds.map(() => new Map()); this.qB = ds.map(() => new Map());
    return new Promise((res, rej) => {
      const need = new Set(['meta'].concat(ds.map((d, i) => 'p' + i), ds.map((d, i) => 'h' + i), ds.map((d, i) => 'b' + i), ME.all ? ['visits'] : [])); let done = false;
      const got = k => { if (done) return this.soon(); need.delete(k); if (!need.size) { done = true; this.rebuild(); res(); } };
      const fail = e => { if (!done) { done = true; rej(e); } else this.lost(e); };
      this.bookOff = false; const listen = (k, q, raw, bad) => this.unsub.push(f.onSnapshot(q, snap => { snap.docChanges().forEach(ch => { if (ch.type === 'removed') raw.delete(ch.doc.id); else raw.set(ch.doc.id, ch.doc.data()); }); got(k); }, bad || fail));
      this.unsub.push(f.onSnapshot(f.doc(this.db, ROOT, 'main'), s => { this.rawM = s.exists() ? s.data() : null; got('meta'); }, fail));
      ds.forEach((d, i) => {
        listen('p' + i, d ? f.query(this.col('people'), f.where('dept', '==', d)) : this.col('people'), this.qP[i]);
        listen('b' + i, f.query(this.col('photos'), ...(d ? [f.where('dept', '==', d)] : []), f.where('bk', '==', 1)), this.qB[i], () => { this.bookOff = true; if (!done) got('b' + i); else bookTabs(); setTimeout(() => { if (S.side === 'e' && !$('#app').hidden) toast('출석부 · 보고서를 불러오지 못했습니다. 새로고침해 보시고, 그래도 안 보이면 관리자에게 알려 주세요.', 'bad', 9000); }, 1500); });   // 출석부 · 보고서(사진은 함께 오지 않는다)
        listen('h' + i, d ? f.query(this.col('houses'), f.where('depts', 'array-contains', d)) : this.col('houses'), this.qH[i]);
      });
      if (ME.all) listen('visits', this.col('visits'), this.rawV);
    });
  },
  /* 여러 묶음(사람 · 가정 · 심방)의 알림이 잇달아 와도 화면은 한 번만 다시 짠다 */
  soon() { clearTimeout(this.timer); this.timer = setTimeout(() => { this.rebuild(); refreshView(); }, 0); },
  rebuild() {
    const m = this.rawM, merge = (to, from) => { to.clear(); from.forEach(q => q.forEach((d, id) => to.set(id, d))); };
    merge(this.rawP, this.qP); merge(this.rawH, this.qH); merge(this.rawB, this.qB);
    if (m) { DB.church = m.church || DB.church; DB.lists = Object.assign(clone(LISTS0), m.lists || {}); for (const k in DB.lists) if (!LISTS0[k]) delete DB.lists[k]; DB.backupAt = m.backupAt || ''; DB.cal = typeof m.cal === 'string' ? m.cal : ''; DB.soc = socSet(m.soc); }
    const people = [], houses = [], visits = [], shadows = [], hs = new Set(), old = new Set();
    this.rawP.forEach((d, id) => { const p = Object.assign(P0(), d, { id }); if (ME.all) { const s = this.rawV.get('scan~' + id); if (s) { if ((s.scan || []).length) p.scan = clone(s.scan); else delete p.scan; } } people.push(p); });
    this.rawH.forEach((d, id) => {
      hs.add(id); houses.push({ id, address: d.address || '', tel: d.tel || '', housing: d.housing || '', updated: d.updated || '' });
      /* 부서 계정: 볼 수 없는 가족(부모 등)은 요약(이름 · 관계 · 휴대폰)만 "그림자"로 가족사항에 보인다. 그림자는 고치거나 저장하지 않는다 */
      /* 12/16 첫 판의 짜임(가정 문서 안에 가족 people[] · 심방 visits[])으로 저장된 것이 있으면 읽어 들인다. 전체 계정이 들어올 때 새 짜임으로 다시 저장한다 */
      if (ME.all && (Array.isArray(d.people) || Array.isArray(d.visits))) {
        old.add(id);
        (d.people || []).forEach((q, i) => { const pid = q.id || id + '-' + i; if (!this.rawP.has(pid)) people.push(Object.assign(P0(), q, { id: pid, hid: id, ord: i })); });
        if (!this.rawV.has(id)) (d.visits || []).forEach((v, i) => visits.push(Object.assign(V0(id), v, { id: v.id || id + '-v' + i, hid: id })));
      }
      if (!ME.all) (d.fam || []).forEach((b, i) => { if (b && b.id && !this.rawP.has(b.id)) shadows.push(Object.assign(P0(), { id: b.id, hid: id, ord: b.ord == null ? i : b.ord, name: b.name || '', rel: b.rel || '', phone: b.phone || '', dept: b.dept || '', status: stFam(b.status), shadow: true })); });
    });
    /* 가정 문서가 아직 오지 않은 사람(알림이 잠깐 어긋난 때)도 화면이 깨지지 않게 빈 가정을 둔다. 이런 가정은 서버에 올리지 않는다 */
    people.forEach(p => { if (!hs.has(p.hid)) { hs.add(p.hid); houses.push({ id: p.hid, address: '', tel: '', housing: '', updated: '', ghost: true }); } });
    { const g = { b: {}, i: {}, l: {}, o: {} }; this.rawV.forEach((d, id) => { if (/^reg~/.test(id) && g[d.reg]) Object.assign(g[d.reg], d.rows || {}); }); DB.reg = regSet(g); }
    this.rawV.forEach((d, hid) => (d.items || []).forEach((v, i) => visits.push(Object.assign(V0(hid), v, { id: v.id || hid + '-v' + i, hid }))));
    DB.houses = houses; DB.people = people; DB.visits = visits; DB.shadows = shadows; this.booksIn(); reindex(); lgSnap();
    /* 지금 서버에 있는 모습을 적어 둔다(다음에 저장할 때 달라진 것만 올리려고) */
    this.syncP.clear(); this.syncH.clear(); this.syncV.clear();
    people.forEach(p => { if (this.rawP.has(p.id)) this.syncP.set(p.id, JSON.stringify(personDoc(p)) + (ME.all && (this.rawP.get(p.id) || {}).scan ? ' ' : '')); });   // 첫 판의 짜임에서 읽어 들인 사람은 아직 사람 문서가 없다 → 다음 저장 때 올라간다
    houses.forEach(h => { if (!h.ghost && !old.has(h.id)) this.syncH.set(h.id, JSON.stringify(houseDoc(h.id))); });
    this.old = old.size;
    this.rawV.forEach((d, hid) => { if (/^(reg|scan)~/.test(hid)) return; const it = IDX.vis.get(hid) || []; if (it.length) this.syncV.set(hid, JSON.stringify({ items: it.map(normV) })); else this.syncV.set(hid, '{"items":[]}'); });
    this.meta = m ? JSON.stringify(metaDoc()) : ''; this.photoDept = photoIds();
    this.syncS.clear(); this.rawV.forEach((d, id) => { if (/^scan~/.test(id)) this.syncS.set(id.slice(5), JSON.stringify(d.scan || [])); });
    if (ME.all && !this.moved && [...this.rawP.values()].some(d => d.scan)) { this.moved = true; setTimeout(() => { if (ME.all) this.push().catch(() => { this.moved = false; }); }, 300); }   // 사람 문서에 적힌 쪽 목록을 새 자리로 옮긴다(한 번)
  },
  /* 출석부 · 보고서: 서버 → DB.att · DB.reports. names = 그때 적은 이름 · 성별(부서만 보는 분에게는 진급해 간 학생의 카드가 오지 않는다 — 지난 출석의 이름과 합계가 사라지지 않게) */
  booksIn() {
    DB.att = []; DB.reports = []; DB.gone = new Map(); DB.dir = {}; this.syncB.clear(); this.syncD.clear();
    this.rawB.forEach((d, id) => {
      if (d.k === 'att' && d.dept && d.date) { const fl = attFlat(d), m = {}, w = {}; Object.entries(fl).forEach(([k, v]) => { if (k.startsWith('w~')) w[k.slice(2)] = v; else m[k] = v; }); this.syncB.set(id, fl); if (Object.keys(m).length) DB.att.push(Object.assign({ id: `${d.dept}|${d.date}`, dept: d.dept, date: d.date, m }, Object.keys(w).length ? { w } : {}));
        if (!ME.all) Object.keys(m).forEach(pid => { const n = (d.n || {})[pid]; if (Array.isArray(n) && !this.rawP.has(pid)) DB.gone.set(pid, Object.assign(P0(), { id: pid, name: n[0] || '', sex: n[1] || '', moved: true })); }); }
      else if (d.k === 'dir') { this.syncD.set(d.dept, d.json); if (!ME.all) try { DB.dir[d.dept] = JSON.parse(d.json); } catch (e) { /* 읽을 수 없는 길잡이는 없는 것으로 */ } }   // 부서마다의 길잡이(js/edu.js)
      else if (d.k === 'rep') { try { const r = JSON.parse(d.json); if (r && r.id && r.kind) { DB.reports.push(r); this.syncB.set(id, d.json); } } catch (e) { /* 읽을 수 없는 문서는 건너뛴다 */ } }
    });
  },
  /* 부서마다의 길잡이(js/edu.js): 달라진 것만. 실패해도 저장에는 상관없다 — 다음에 다시 한다 */
  async dirPut() { for (const D of DB.lists.depts.filter(d => d !== ADULT)) { const js = JSON.stringify(dirMake(D)); if (this.syncD.get(D) === js) continue; await this.f.setDoc(this.ref('photos', 'dir~' + D.replace(/\//g, '／')), { bk: 1, k: 'dir', dept: D, json: js, at: nowISO() }); this.syncD.set(D, js); } },
  booksOut(ops) {
    const seen = new Set(), key = s => String(s).replace(/\//g, '／'), by = { upBy: ME.name || ME.label || '', upAt: nowISO() };
    const mark = (id, dept, date, d) => { const m = attFlat(d), was = this.syncB.get(id) || {}, ch = {}, cw = {}, n = {}, has = o => Object.keys(o).length > 0, set = (k, v) => { if (k.startsWith('w~')) cw[k.slice(2)] = v; else ch[k] = v; }; Object.keys(m).forEach(k => { if (was[k] !== m[k]) { set(k, m[k]); const p = !k.startsWith('w~') && IDX.person.get(k); if (p) n[k] = [p.name || '', p.sex || '']; } }); Object.keys(was).forEach(k => { if (m[k] == null) set(k, null); });
      /* 빈 묶음({})을 보내면 서버의 그 칸이 통째로 비워진다 — 바뀐 것이 있는 묶음만 보낸다 */
      if (has(ch) || has(cw)) ops.push(['photos', id, Object.assign({ bk: 1, k: 'att', dept, date }, has(ch) ? { m: ch } : {}, has(cw) ? { w: cw } : {}, has(n) ? { n } : {}, by), JSON.stringify([ch, cw]).length * 3, true]); this.syncB.set(id, m); };
    (DB.att || []).forEach(d => { const id = `att~${key(d.dept)}~${d.date}`; seen.add(id); mark(id, d.dept, d.date, d); });
    (DB.reports || []).forEach(r => { if (!r.dept) return; const id = `rep~${key(r.id)}`, js = JSON.stringify(r); seen.add(id); if (this.syncB.get(id) === js) return; ops.push(['photos', id, Object.assign({ bk: 1, k: 'rep', dept: r.dept, json: js }, by), js.length, false, this.syncB.get(id)]); this.syncB.set(id, js); });
    for (const id of [...this.syncB.keys()]) if (!seen.has(id)) { if (/^rep~/.test(id)) { ops.push(['photos', id, null, 0]); this.syncB.delete(id); } else { const d = this.rawB.get(id); if (d && Object.keys(this.syncB.get(id)).length) mark(id, d.dept, d.date, {}); else if (!d) { const [, dept, date] = id.split('~'); mark(id, dept, date, {}); } } }   // 비운 주는 칸만 비운다(다른 분이 방금 적은 칸은 남는다)
  },
  /* 지금 화면의 자료와 서버에 올라간 자료를 견주어, 달라진 문서만 올린다 */
  push() {
    const f = this.f, ops = [];   // [묶음, id, 문서(null = 지움), 크기, 덧쓰기, 전의 기록, 전에 서버에 있던 모습]
    const put = (col, id, d, map) => { const js = d ? JSON.stringify(d) : ''; if ((map.get(id) || '') === js) return; { const o = [col, id, d, js.length, false, undefined, map.has(id) ? map.get(id).trim() : null]; o.bk = [map, id, map.get(id), js]; ops.push(o); } if (d) map.set(id, js); else map.delete(id); };
    const pids = new Set(), hids = new Set();
    for (const p of DB.people) { pids.add(p.id); put('people', p.id, personDoc(p), this.syncP); }
    for (const id of [...this.syncP.keys()]) if (!pids.has(id)) put('people', id, null, this.syncP);
    for (const h of DB.houses) { hids.add(h.id); if (!h.ghost) put('houses', h.id, houseDoc(h.id), this.syncH); }
    for (const id of [...this.syncH.keys()]) if (!hids.has(id)) { put('houses', id, null, this.syncH); if (this.syncV.has(id)) put('visits', id, null, this.syncV); }   // 내가 없앤 가정: 그 집 심방카드도 함께
    if (ME.all) {
      for (const h of DB.houses) { const it = IDX.vis.get(h.id) || []; put('visits', h.id, it.length ? { items: it.map(normV) } : null, this.syncV); }
      const mj = JSON.stringify(metaDoc()); if (mj !== this.meta) { this.meta = mj; ops.push(['@meta', '', metaDoc(), mj.length]); }
    }
    this.booksOut(ops);
    /* 사진: 넣기 · 바꾸기 · 지우기로 줄 선 것 + 사람이 지워져 주인 없는 사진 지우기 + 소속이 바뀐 사람의 사진에 새 소속 적기 */
    const now = photoIds();
    this.pq.forEach((data, id) => { if (data) { ops.push(['photos', id, { data, dept: now.get(id) || '', at: nowISO() }, data.length]); this.photoDept.set(id, now.get(id) || ''); } else if (this.photoDept.has(id)) { ops.push(['photos', id, null, 0]); this.photoDept.delete(id); } });
    this.pq.clear();
    for (const [id, dept] of [...this.photoDept]) {
      if (!now.has(id)) { ops.push(['photos', id, null, 0]); this.photoDept.delete(id); }
      else if (now.get(id) !== dept) { ops.push(['photos', id, { dept: now.get(id) }, 0, true]); this.photoDept.set(id, now.get(id)); }
    }
    /* 실물 카드의 쪽 목록: 바뀐 분만. 그 순간의 목록을 읽어 내가 더하고 뺀 쪽만 반영하고, 아무도 쓰지 않게 된 그림은 함께 지운다 */
    const lists = []; if (ME.all) {
      const L = p => scanOf(p).map(x => ({ k: x.k, r: x.r || 0 })); DB.people.forEach(p => { const js = JSON.stringify(L(p)), was = this.syncS.get(p.id), old = was == null && (this.rawP.get(p.id) || {}).scan; if (js !== (was || '[]')) lists.push([p.id, L(p), was, js, old ? JSON.stringify(old) : '']); });
      for (const [id, was] of [...this.syncS]) if (!pids.has(id)) lists.push([id, null, was, null, '']);
      lists.forEach(([id, , , js]) => { if (js == null) this.syncS.delete(id); else this.syncS.set(id, js); }); this.junk.forEach(k => { ops.push(['photos', 'scan~' + k, null, 0]); }); this.junk.clear();
    }
    if (!ops.length && !lists.length) return Promise.resolve();
    const stamp = { upBy: ME.name || ME.label || '', upAt: nowISO() };   // 누가 · 언제 마지막으로 저장했는지(사람 · 가정 · 심방카드). 견줄 때는 빼고 본다
    const refOf = (col, id) => (col === '@meta' ? f.doc(this.db, ROOT, 'main') : this.ref(col, id)), own = col => col === 'people' || col === 'houses' || col === 'visits', del = () => f.deleteField();
    /* 사람 · 가정은 바뀐 칸만 올린다: 같은 분의 다른 칸을 방금 고친 동료의 것이 옛 값으로 돌아가지 않게(31차 발견 906) */
    const patch = o => { if (!o[2] || o[6] == null || (o[0] !== 'people' && o[0] !== 'houses')) return null; const was = JSON.parse(o[6]), d = o[2], out = {}; new Set([...Object.keys(was), ...Object.keys(d)]).forEach(k => { if (JSON.stringify(was[k]) !== JSON.stringify(d[k])) out[k] = k in d ? d[k] : null; }); if (o[0] === 'people' && ME.all && (this.rawP.get(o[1]) || {}).scan) out.scan = null; return out; };
    ops.forEach(o => { o.p = patch(o); if (o.p) o[3] = JSON.stringify(o.p).length; o.fam = !!o.p && o[0] === 'houses' && ('fam' in o.p || 'depts' in o.p); o.vis = o[0] === 'visits' && !!o[2] && o[6] != null; });
    const isCls = o => o[2] && o[0] === 'photos' && /^rep~cls\|/.test(o[1]);
    const put1 = (w, o, now) => { const [col, id, d, , merge] = o, ref = refOf(col, id); if (!d) return w.delete(ref); if (merge) return w.set(ref, d, { merge: true });
      if (o.fam && now) o.p = Object.assign({}, o.p, famMerge(JSON.parse(o[6]).fam || [], d.fam, now.fam || []));   // 가족 요약: 내가 바꾼 분의 칸만
      if (o.p && (!o.fam || now)) return w.update(ref, Object.assign(Object.fromEntries(Object.entries(o.p).map(([k, v]) => [k, v === null ? del() : v])), stamp));
      if (o.vis && now) return w.set(ref, Object.assign({}, d, { items: visMerge(JSON.parse(o[6]).items || [], d.items || [], now.items || []) }, stamp));
      return w.set(ref, own(col) ? Object.assign({}, d, stamp) : d); };
    /* 함께 바뀐 것은 한 묶음(트랜잭션)으로: 반 편성과 그 사람들(888), 카드와 실물 카드의 쪽 목록(928 · 929), 사람과 그 가정의 요약. 아주 많으면(480개 · 약 2.5MB를 넘으면) 가정 단위로 나눈다 */
    const U = new Map(), at = (k, o, z) => { if (!U.has(k)) U.set(k, { ops: [], lists: [], n: 0, z: 0 }); const u = U.get(k); if (o) u.ops.push(o); u.n++; u.z += z || 0; return u; }, homeOf = id => (IDX.person.get(id) || {}).hid || (this.rawP.get(id) || {}).hid || id;
    ops.forEach((o, i) => at(isCls(o) ? '@cls' : o[0] === 'people' ? 'h' + homeOf(o[1]) : o[0] === 'houses' || o[0] === 'visits' ? 'h' + o[1] : 'x' + i, o, o[3])); lists.forEach(l => at('h' + homeOf(l[0]), null, l[3] ? l[3].length : 0).lists.push(l));
    const packs = [], cls0 = U.has('@cls'); let k = null; [...U].sort((a, b) => (b[0] === '@cls') - (a[0] === '@cls')).forEach(([, u]) => { if (!k || k.n + u.n > (k.big ? 480 : 200) || k.z + u.z > 2500000) packs.push(k = { ops: [], lists: [], n: 0, z: 0, big: !!cls0 }); k.ops.push(...u.ops); k.lists.push(...u.lists); k.n += u.n; k.z += u.z; });
    const send = async K => {
      const cls = K.ops.filter(isCls), look = K.ops.filter(o => o.fam || o.vis || isCls(o)); if (!look.length && !K.lists.length) { const b = f.writeBatch(this.db); K.ops.forEach(o => put1(b, o)); return b.commit(); }
      /* 부서 계정은 없는 문서를 읽어 볼 수 없다 → 빈 문서부터 둔다(글 칸은 건드리지 않으므로 동시에 해도 서로 지우지 않는다. 30차 발견 886) */
      if (!ME.all) for (const o of cls) if (!o[5]) await f.setDoc(this.ref('photos', o[1]), { bk: 1, k: 'rep', dept: o[2].dept }, { merge: true });
      await f.runTransaction(this.db, async t => {
        const got = async ref => { const s = await t.get(ref); return s.exists() ? s.data() : null; }, now = new Map(), L0 = [];
        await Promise.all(look.map(async o => { now.set(o, await got(refOf(o[0], o[1]))); })); await Promise.all(K.lists.map(async (l, i) => { L0[i] = await got(this.ref('visits', 'scan~' + l[0])); }));
        K.ops.forEach(o => { const c = now.get(o); if (!isCls(o)) return put1(t, o, c); const [, id, d, , , base] = o; let v = d;   // 반 편성 기록: 그 사이 다른 분이 고친 것이 서버에 있으면 내가 바꾼 칸만 넣는다(29차 발견 836)
          if (c && c.json && c.json !== base) { try { v = Object.assign({}, d, { json: JSON.stringify(recMerge(base ? JSON.parse(base) : null, JSON.parse(d.json), JSON.parse(c.json))) }); } catch (e) { /* 읽을 수 없는 기록이면 내 것으로 */ } } t.set(this.ref('photos', id), v); });
        K.lists.forEach(([id, mine, was, , old], i) => { const ref = this.ref('visits', 'scan~' + id), c = L0[i], base = JSON.parse(was || old || '[]'), theirs = c ? c.scan || [] : old ? base : [], L = mine ? scanMerge(base, mine, theirs) : [], used = scanIds(), keep = new Set(L.map(x => x.k));   // old = 사람 문서에 적혀 있던 옛 목록: 벌써 옮겨졌으면 옮겨진 것이 먼저다
          if (mine) t.set(ref, Object.assign({ scan: L }, stamp)); else t.delete(ref); new Set([...base, ...theirs].map(x => x.k)).forEach(q => { if (!keep.has(q) && !used.has(q)) t.delete(this.ref('photos', 'scan~' + q)); }); });
      });
    };
    return Promise.allSettled(packs.map(send)).then(rs => {   // 받지 못한 것은 "올렸다"고 적어 두지 않는다 — 다시 누르면 다시 보낸다. 올라간 묶음의 것은 그대로
      const bad = rs.find(r => r.status === 'rejected'); if (!bad) return;
      rs.forEach((r, i) => { if (r.status !== 'rejected') return; packs[i].lists.forEach(([id, , was]) => { if (was == null) this.syncS.delete(id); else this.syncS.set(id, was); });
        packs[i].ops.forEach(o => { if (o.bk) { const [m, id, was, js] = o.bk; if ((m.get(id) || '') !== js) return; if (was == null) m.delete(id); else m.set(id, was); } else if (o[0] === 'photos' && /^(att|rep)~/.test(o[1])) { const id = o[1], d = this.rawB.get(id); if (!d) this.syncB.delete(id); else this.syncB.set(id, d.k === 'rep' ? d.json : attFlat(d)); } }); });
      const e = bad.reason || new Error('save'); try { e.part = rs.some(r => r.status === 'fulfilled'); } catch (x) { /* 고칠 수 없는 오류 */ } throw e; });
  },
  /* 명부: member/main/visits/reg~{b · i · l · o}~{묶음} = { reg, rows: { 번호: { 칸: 값 } } } — 번호 쉰 개씩 한 문서. 심방카드와 같은 자리라 전체를 보는 분만 읽고 쓴다(규칙을 따로 올릴 필요가 없다).
     바뀐 칸만 덧써서(merge) 두 분이 함께 적어도 서로의 것을 지우지 않는다 */
  async regPut(k, ch) {
    const f = this.f, by = new Map(), stamp = { upBy: ME.name || ME.label || '', upAt: nowISO() }; ch.forEach(([no, o]) => { const c = Math.floor((no - 1) / 50); if (!by.has(c)) by.set(c, {}); by.get(c)[no] = o; });
    const b = f.writeBatch(this.db); by.forEach((rows, c) => b.set(this.ref('visits', `reg~${k}~${c}`), Object.assign({ reg: k, rows }, stamp), { merge: true })); await b.commit();
  },
  /* 백업으로 바꿀 때: 명부를 통째로 */
  async regAll(reg) {
    const f = this.f, b = f.writeBatch(this.db), keep = new Set(); ['b', 'i', 'l', 'o'].forEach(k => { const by = new Map(); Object.entries(reg[k]).forEach(([no, r]) => { const c = Math.floor((no - 1) / 50); if (!by.has(c)) by.set(c, {}); by.get(c)[no] = r; }); by.forEach((rows, c) => { const id = `reg~${k}~${c}`; keep.add(id); b.set(this.ref('visits', id), { reg: k, rows, upBy: ME.name || '', upAt: nowISO() }); }); });
    this.rawV.forEach((d, id) => { if (/^reg~/.test(id) && !keep.has(id)) b.delete(this.ref('visits', id)); }); await b.commit();
  },
  /* 새해로 넘기기(js/year.js): 사람마다 지금 서버의 카드에서 셈한다. 이미 그해로 넘긴 카드 · 편성은 건드리지 않는다 */
  async snapPut(L) {   // 지난해의 모습: 벌써 남긴 것이 있으면 그대로 둔다(두 분이 함께 들어와도 먼저 것)
    const f = this.f; for (const r of L) { const ref = this.ref('photos', `rep~${r.id}`), base = { bk: 1, k: 'rep', dept: r.dept }; if (!ME.all) await f.setDoc(ref, base, { merge: true });
      await f.runTransaction(this.db, async t => { const s = await t.get(ref); if (s.exists() && s.data().json) return; t.set(ref, Object.assign(base, { json: JSON.stringify(r), upBy: ME.name || ME.label || '', upAt: nowISO() })); }); }
  },
  async yearPut(Y, ids, hs, reps) {   // 돌려주는 것: 이번에 정말 윗부서로 옮긴 사람 수(921)
    const f = this.f, stamp = { upBy: ME.name || ME.label || '', upAt: nowISO() }, by = new Map(), parts = [], pics = new Map(); let up = 0;
    ids.forEach(id => { const h = (this.rawP.get(id) || {}).hid || id; if (!by.has(h)) by.set(h, []); by.get(h).push(id); });   // 한 집 식구는 한 묶음에(916)
    by.forEach(L => { const c = parts[parts.length - 1]; if (c && c.length + L.length <= 100) c.push(...L); else parts.push([...L]); });
    for (const part of parts) up += await f.runTransaction(this.db, async t => {
      const ps = []; let n = 0; await Promise.all(part.map(async id => { const s = await t.get(this.ref('people', id)); if (!s.exists() || +(s.data().uy || 0) >= Y) return; const p = Object.assign(P0(), clone(s.data()), { id }), r = rollP(p, Y); if (r.n) { n += r.up; ps.push([p, s.data(), r]); } }));
      const homes = new Map(); await Promise.all([...new Set(ps.filter(x => x[2].ch).map(x => x[0].hid))].map(async h => { const s = await t.get(this.ref('houses', h)); if (s.exists()) homes.set(h, s.data()); }));
      ps.forEach(([p, , r]) => { if (r.up && p.photo) pics.set(p.id, p.dept || ''); });
      ps.forEach(([p, was]) => { const d = personDoc(p); if (ME.all && was.scan) d.scan = was.scan; t.set(this.ref('people', p.id), Object.assign(d, stamp)); });
      homes.forEach((h, id) => { const fam = Array.isArray(h.fam) ? h.fam.map(x => { const q = ps.find(y => y[0].id === x.id); return q ? Object.assign({}, x, { dept: q[0].dept || '' }) : x; }) : (hs.get(id) || {}).fam; if (fam) t.set(this.ref('houses', id), { depts: [...new Set(fam.map(x => x.dept).filter(Boolean))].sort(), fam, ...stamp }, { merge: true }); });   // 요약은 지금 서버의 것에서 이번에 넘긴 분의 소속만
      return n; });
    /* 올라간 아이의 사진도 새 부서의 것으로(32차 968) — 사진 문서는 부서로 읽는다. 하나가 안 되어도 나머지는 한다 */
    for (const [id, dept] of pics) try { await f.runTransaction(this.db, async t => { t.update(this.ref('photos', id), { dept }); }); } catch (e) { /* 사진 문서가 없다 */ }
    const key = id => `rep~${String(id).replace(/\//g, '／')}`;
    for (const dept of [...new Set(reps.map(r => r.dept))]) await f.runTransaction(this.db, async t => {   // 반 편성도 지금 서버에 있는 올해 · 다음 해의 것에서(917)
      const L = []; for (const r of DB.reports.filter(x => x.dept === dept && (x.kind === 'cls' || (x.kind === 'clsY' && !x.past)) && this.rawB.has(key(x.id)))) { const s = await t.get(this.ref('photos', key(r.id))); if (s.exists()) { try { L.push(JSON.parse(s.data().json)); } catch (e) { /* 읽을 수 없는 기록 */ } } }
      const was = new Map(L.map(r => [r.id, JSON.stringify(r)])), c = L.find(r => r.kind === 'cls'); if (c && +(c.y || 0) >= Y) return; clsRoll(L, dept, Y).L.forEach(r => { const js = JSON.stringify(r); if (was.get(r.id) !== js) t.set(this.ref('photos', key(r.id)), { bk: 1, k: 'rep', dept, json: js, ...stamp }); });
    });
    return up;
  },
  photoQueue(id, data) { this.pq.set(id, data); },
  async photoGet(id) { const s = await this.f.getDoc(this.ref('photos', id)); return s.exists() ? s.data().data || null : null; },
  async photoAll() {
    const f = this.f, out = {};
    if (ME.all) { const ids = [...photoIds().keys()]; await Promise.all(Array.from({ length: 20 }, async () => { for (let id = ids.pop(); id; id = ids.pop()) out[id] = await this.photoGet(id); })); return out; }   // 사진만 하나씩 — 같은 자리에 있는 실물 카드(큰 그림)까지 받지 않는다
    for (const d of ME.depts) { const s = await f.getDocs(f.query(this.col('photos'), f.where('dept', '==', d))); s.forEach(x => { out[x.id] = x.data().data; }); }
    return out;
  },
  /* 실물 카드 한 쪽(js/scan.js): 소속을 비워 두어 전체를 보는 분만 읽고 쓴다(규칙을 새로 올릴 필요가 없다) */
  scanPut(k, data) { return this.f.setDoc(this.ref('photos', 'scan~' + k), { data, dept: '', k: 'scan', at: nowISO() }); },
  async scanDel(k) { try { await this.f.deleteDoc(this.ref('photos', 'scan~' + k)); } catch (e) { this.junk.add(k); throw e; } },   // 지우지 못한 그림은 다음에 저장할 때 다시 지운다
  scanGet(k) { return this.photoGet('scan~' + k); },
  async scanLeft(id) { const s = await this.f.getDoc(this.ref('visits', 'scan~' + id)); return s.exists() ? (s.data().scan || []).length : 0; },   // 지금 서버에 남은 쪽(932)
  why(e) {
    const c = (e && e.code) || '';
    if (c === 'permission-denied') return '서버가 저장을 받아 주지 않았습니다(권한 없음). 고친 내용은 반영되지 않았습니다.';
    if (c === 'not-found') return '그 사이 다른 분이 지운 카드가 있어 저장하지 못했습니다. 화면이 새로 그려지면 다시 해 주세요.';
    if (c === 'unavailable') return '서버에 닿지 않습니다. 인터넷을 확인해 주세요.';
    return '서버에 저장하지 못했습니다. ' + (c || (e && e.message) || '');
  },
  lost(e) {
    /* 받던 자료를 서버가 더는 내주지 않는다(승인 · 범위 · 공용 계정이 바뀜): 전에 받은 자료를 화면 · 인쇄에 남기지 않고 로그아웃한다(14차 발견 341 · 342) */
    if (e && e.code === 'permission-denied') return logout('볼 수 있는 권한이 바뀌어 화면을 비우고 로그아웃했습니다. 다시 들어와 주세요.');
    toast('서버와 연결이 끊겼습니다. 새로고침해 주세요. ' + ((e && e.code) || ''), 'bad'); },
};
let Store = DEMO ? LocalStore : FireStore;

/* ---------- 로그인 화면 ---------- */
const LOGIN_ERR = {
  'auth/invalid-credential': 'ID나 비밀번호가 맞지 않습니다.', 'auth/wrong-password': 'ID나 비밀번호가 맞지 않습니다.', 'auth/invalid-login-credentials': 'ID나 비밀번호가 맞지 않습니다.',
  'auth/user-not-found': '이 ID의 계정이 아직 없습니다. 관리자가 Firebase에 계정을 만들어야 합니다.', 'auth/missing-password': '비밀번호를 적어 주세요.', 'app/unknown-id': '없는 ID입니다.',
  'auth/too-many-requests': '여러 번 틀려 잠시 막혔습니다. 조금 뒤에 다시 해 주세요.', 'auth/network-request-failed': '인터넷 연결을 확인해 주세요.', 'auth/user-disabled': '이 계정은 사용이 중지되어 있습니다.',
  'auth/popup-blocked': '로그인 창(팝업)이 막혔습니다. 이 사이트의 팝업을 허용하고 다시 눌러 주세요.',
  'auth/operation-not-allowed': 'Firebase에서 구글 로그인이 아직 켜지지 않았습니다. 관리자가 Authentication → 로그인 방법에서 Google을 켜야 합니다.',
  'auth/admin-restricted-operation': '처음 들어오는 구글 계정을 Firebase가 받지 않습니다. 관리자가 Authentication → 설정 → 사용자 작업에서 "만들기(가입)"를 켜야 합니다.',
  'auth/unauthorized-domain': '이 주소가 Firebase의 승인된 도메인에 없습니다. 관리자가 Authentication → 설정 → 승인된 도메인에 넣어야 합니다.',
  'auth/web-storage-unsupported': '이 브라우저 설정으로는 로그인할 수 없습니다. 크롬이나 사파리로 열어 주세요.',
  'auth/internal-error': '로그인 창과 연결하지 못했습니다. 크롬이나 사파리로 열어 다시 해 주세요.',
};
const QUIET = new Set(['auth/popup-closed-by-user', 'auth/cancelled-popup-request', 'auth/user-cancelled']);   // 로그인 창을 스스로 닫은 것: 알릴 것이 없다
/* 카카오톡 · 밴드 같은 앱 안의 브라우저: 구글이 로그인을 막는다(앱 밖의 크롬 · 사파리로 열어야 한다) */
const INAPP = (ua => (/KAKAOTALK/i.test(ua) ? 'kakao' : /NAVER\(inapp|BAND\/|Instagram|FBAN|FBAV|Line\/|DaumApps|everytimeApp|; wv\)/i.test(ua) ? 'app' : ''))(navigator.userAgent || '');
function inappBox() {
  const url = location.href.split('#')[0], and = /Android/i.test(navigator.userAgent || '');
  const open = INAPP === 'kakao' ? 'kakaotalk://web/openExternal?url=' + encodeURIComponent(url) : and ? 'intent://' + url.replace(/^https?:\/\//, '') + '#Intent;scheme=https;package=com.android.chrome;end' : '';
  return `<p><b>카카오톡 · 밴드 같은 앱 안에서 열렸습니다.</b> 여기서는 구글 로그인이 되지 않으니 크롬이나 사파리로 열어 주세요.${open ? '' : ' 화면 위나 아래의 ⋯ 단추에서 "다른 브라우저로 열기"를 누릅니다.'}</p>
    ${open ? `<a class="btn wide" href="${esc(open)}">크롬 · 사파리로 열기</a>` : ''}<button type="button" class="btn ghost wide" id="login-copy">주소 복사</button>`;
}
function showLogin(msg, busy) {
  $('#app').hidden = true; $('#login').hidden = false; $('#login-msg').textContent = msg || ''; $('#login-msg').className = msg && !busy ? 'err' : '';
  $('#login-start').hidden = false; $('#login-old').hidden = false; $('#login-wait').hidden = true; $('#login-wait').innerHTML = '';
  ['#login-google', '#login-go', '#login-id', '#login-pw'].forEach(s => { $(s).disabled = !!busy; });
  if (INAPP) $('#login-google').hidden = true;   // 앱 안에서는 눌러도 되지 않는 단추 — 숨기고 "크롬 · 사파리로 열기"(없으면 주소 복사)를 먼저(15차 발견 374)
  if (!busy) { if ($('#login-old').open) $($('#login-id').value ? '#login-pw' : '#login-id').focus(); else (INAPP ? $('#login-inapp .btn') : $('#login-google')).focus(); }
}
/* 구글로 들어왔지만 아직 승인되지 않은 분: 이메일을 보여 주고 승인을 기다린다(승인되면 저절로 넘어간다) */
function showWait(u, msg, bad) {
  $('#app').hidden = true; $('#login').hidden = false; $('#login-start').hidden = true; $('#login-old').hidden = true;
  const w = $('#login-wait'); w.hidden = false;
  w.innerHTML = `<p class="wait-who"><b>${esc((u && u.displayName) || '구글 계정')}</b><span>${esc((u && u.email) || '')}</span></p>
    <p class="wait-note">관리자의 승인을 기다리고 있습니다. 승인되면 이 화면이 저절로 넘어갑니다.</p><button type="button" class="btn wide" id="login-other">다른 계정으로 로그인</button>`;
  $('#login-other').onclick = async () => { FireStore.stopMe(); await FireStore.logout(); showLogin(''); };
  $('#login-msg').textContent = msg || ''; $('#login-msg').className = bad ? 'err' : '';
}
async function waitApproval(note) {
  const u = FireStore.user(); FireStore.stopMe();
  showWait(u, note || '승인 요청을 남기는 중…', !!note);
  if (!note) { try { await FireStore.askFor(); showWait(u, '승인 요청을 남겼습니다.'); } catch (e) { showWait(u, '승인 요청을 남기지 못했습니다. 새로고침해 다시 해 주세요. ' + ((e && e.code) || ''), true); } }
  FireStore.watchMe(d => { if (d && staffRole(u.email, d)) { FireStore.stopMe(); enter(); } });
}
function showApp() {
  $('#login').hidden = true; $('#app').hidden = false; $('#demo-bar').hidden = !DEMO; $('#logout').hidden = DEMO;
  $('#who').textContent = DEMO ? '' : ME.label; $('#who').title = DEMO ? '' : [ME.name, ME.email].filter(Boolean).join(' · '); $('#who').hidden = DEMO;
  $$('#more-pop .tab').forEach(t => { t.hidden = !ME.all; }); $('#more').hidden = !ME.all; closeMore(); Object.assign(LGS, { k: 'b', q: '', undo: [], old: null, pg: { b: 0, i: 0, l: 0, o: 0 } }); lgSnap(); bookTabs(); S.bk = null; document.body.classList.toggle('books', BOOKS);   // 자료(백업 · 가져오기 · 모두 지우기) · 설정은 전체를 보는 분만
  Object.assign(S, { view: 'card', q: '', fDept: '', hid: null, mid: null, editing: false, draft: null, dirty: false, r: null });
  $('#side').hidden = !ME.all; setSide(ME.all ? savedSide() : sideOf({ dept: ME.depts[0] || ME.dept }));   // 부서만 보는 분은 자기 쪽으로 고정(단추 없음)
  PHOTO.clear(); topInfo(); render(); adminWatch(); drawMe(); ROLL.y = 0; yearRoll().then(socAuto).then(offAuto).then(dirSoon);   // 해가 바뀌었으면 전도회를 다시 정한다
}
/* 관리자: 승인 명단 · 요청을 듣는다. 기다리는 분이 있으면 설정 탭에 점을 찍는다 */
function adminWatch() {
  if (!ME.admin) { if (Store.stopAdmin) Store.stopAdmin(); return markSetTab(); }
  Store.watchAdmin(() => { markSetTab(); lockOldAdmin(); if (S.view === 'set' && $('#p-staff') && !(document.activeElement && document.activeElement.matches('#p-staff input'))) drawStaff(); });   // 고르거나 적는 중이면 그대로 둔다(단추를 누른 뒤에는 다시 그린다)
}
/* 오른쪽 위 프로필: 구글로 들어온 분(과 체험판)만. 사진은 구글 계정의 것, 없거나 못 읽으면 이름 첫 글자 */
const avatarHTML = cls => (ME.photo ? `<img class="me-av${cls ? ' ' + cls : ''}" src="${esc(ME.photo)}" alt="" referrerpolicy="no-referrer">` : `<span class="me-av${cls ? ' ' + cls : ''}" aria-hidden="true">${esc([...String(ME.name || ME.email || '?')][0])}</span>`);
function drawMe() {
  const b = $('#me'), pop = $('#me-pop'), on = !!ME.name && (DEMO || !ME.old);
  const lo = $('#logout'); if (pop.contains(lo)) pop.after(lo);   // 로그아웃: 프로필이 있으면 그 안에(2026-12-25 교역자: "로그아웃은 프로필사진 누르면 나오게 하세요"), 없으면(옛 공용 계정) 전처럼 위쪽 줄에
  b.hidden = !on; pop.hidden = true; b.setAttribute('aria-expanded', 'false'); b.parentNode.classList.toggle('has-me', on);   // 좁은 화면에서는 범위 꼬리표 대신 프로필(범위는 프로필 안에)
  if (!on) { b.innerHTML = ''; pop.innerHTML = ''; b.removeAttribute('title'); return; }
  b.innerHTML = `${avatarHTML()}<span class="me-nm">${esc(ME.name)}</span>`; b.title = [ME.name, ME.email].filter(Boolean).join(' · '); b.setAttribute('aria-label', '내 계정 — ' + ME.name);
  pop.innerHTML = `<div class="me-head">${avatarHTML('lg')}<div><b>${esc(ME.name)}</b>${ME.email ? `<span>${esc(ME.email)}</span>` : ''}</div></div>
    <dl><dt>볼 수 있는 범위</dt><dd>${esc(ME.all ? '전체(장년부까지)' + (ME.admin ? ' · 관리자' : '') : ME.depts.join(' · '))}</dd></dl><dl id="me-dev"></dl><p class="hint">${DEMO ? '체험판입니다.' : '구글 계정으로 로그인했습니다.'}</p>`;
  pop.append(lo);
  $$('#me img.me-av, #me-pop img.me-av').forEach(i => i.addEventListener('error', () => { ME.photo = ''; drawMe(); }, { once: true }));   // 사진을 못 읽으면 첫 글자로
  devRow();
}
function closeMe() { if ($('#me-pop').hidden) return; $('#me-pop').hidden = true; $('#me').setAttribute('aria-expanded', 'false'); }
/* 오른쪽 위 메뉴(☰): 명부 · 설정(2026-12-23 교역자: "명부는 상단탭에서 빼내서 … 로그아웃 옆에 메뉴 하나 만들어서 … 설정도 그곳으로") */
function closeMore() { const p = $('#more-pop'); if (!p || p.hidden) return; p.hidden = true; $('#more').setAttribute('aria-expanded', 'false'); }
function markSetTab() { const t = $('.tab[data-view="set"]'); if (!t) return; const rq = ME.all ? reqNew().length : 0, td = $('.tab[data-view="tidy"]'); td.classList.toggle('dot', rq > 0); if (rq) td.setAttribute('aria-label', `정리, 교육부 수정 요청 ${rq}건`); else td.removeAttribute('aria-label'); const n = ME.admin && ADM.on ? ADM.ask.size : 0; t.classList.toggle('dot', n > 0); $('#more').classList.toggle('dot', n + rq > 0); $('#more').setAttribute('aria-label', n || rq ? ['메뉴', n && `승인 대기 ${n}명`, rq && `교육부 수정 요청 ${rq}건`].filter(Boolean).join(', ') : '메뉴'); if (n) t.setAttribute('aria-label', `설정, 승인 대기 ${n}명`); else t.removeAttribute('aria-label'); }   // 읽는 이름에도(15차 발견 418)
/* 구글로 들어온 분: 내 승인 줄을 지켜본다. 지워지면 로그아웃, 범위가 바뀌면 다시 불러온다 */
function watchRole() {
  const key = r => JSON.stringify([r.all, [...r.depts].sort(), r.admin]);
  FireStore.watchMe(d => {
    if (d === undefined) return;   // 못 읽음(인터넷 등): 그대로 둔다
    const r = d ? staffRole(ME.email, d) : null;
    if (!r) { FireStore.stopMe(); return logout('승인이 지워져 로그아웃했습니다. 다시 쓰려면 관리자의 승인을 받아야 합니다.'); }
    if (key(r) === key(ME)) { if (r.name !== ME.name) { ME.name = r.name; drawMe(); } return; }
    /* 범위가 줄었으면(전체 → 부서 · 부서가 빠짐 · 관리자가 아님) 고치는 중이어도 곧바로 다시 불러온다 — 전에 받은 자료가 화면 · 찾기 · 인쇄에 남지 않게(14차 발견 341). 넓어지기만 했으면 저장할 때까지 기다린다 */
    const narrow = (!r.all && (ME.all || ME.depts.some(d => !r.depts.includes(d)))) || (ME.admin && !r.admin);
    if (!narrow && S.editing && S.dirty) return toast('볼 수 있는 범위가 넓어졌습니다. 저장한 뒤 새로고침하면 보입니다.', '', 8000);
    const lostEdit = narrow && S.editing && S.dirty; if (lostEdit) { S.editing = false; S.dirty = false; S.draft = null; }
    toast(lostEdit ? '볼 수 있는 범위가 줄어 다시 불러옵니다(고치던 내용은 저장하지 않았습니다).' : '볼 수 있는 범위가 바뀌어 다시 불러옵니다.', narrow ? 'bad' : '', 8000);
    $('#print').innerHTML = ''; DB = blankDB(); reindex(); $('#main').innerHTML = ''; FireStore.stopMe(); enter();
  });
}
async function enter() {
  showLogin('확인하는 중…', true);
  let r = null;
  try { r = await FireStore.role(); }
  catch (e) {
    const c = (e && e.code) || ''; await FireStore.logout();
    return showLogin(c === 'permission-denied' ? '서버 규칙이 아직 예전 것입니다. 관리자가 새 규칙(firestore.rules)을 Firebase에 올려야 합니다.' : '승인 명단을 읽지 못했습니다. 인터넷을 확인해 주세요. ' + c);
  }
  if (!r) { if (FireStore.isGoogle()) return waitApproval(); await FireStore.logout(); return showLogin('교적부 계정이 아닙니다.'); }
  if (r.none) return waitApproval('승인은 되었지만 볼 수 있는 범위(전체 · 부서)가 비어 있습니다. 관리자에게 알려 주세요.');
  if (!r.old) { const u = FireStore.user(), ph = (u && u.photoURL) || ''; r.photo = /^https:\/\//.test(ph) ? ph : ''; }   // 프로필 사진(구글 계정의 것)
  ME = r; showLogin('자료를 불러오는 중…', true);
  try { await FireStore.start(); if (FireStore.old) await commit(); showApp(); lockSeen(); lockWatch(); if (!ME.old) watchRole(); else FireStore.watchOff(() => logout('공용 계정이 닫혀 화면을 비우고 로그아웃했습니다. 구글 계정으로 들어와 주세요.')); }   // 첫 판의 짜임으로 저장된 것이 있으면 새 짜임으로 다시 저장해 둔다
  catch (e) {
    const c = (e && e.code) || '', old = ME.old; await FireStore.logout();
    showLogin(c !== 'permission-denied' ? '자료를 불러오지 못했습니다. 인터넷을 확인해 주세요. ' + c
      : old ? '이 계정으로는 자료를 읽을 권한이 없습니다. 공용 계정이 닫혔으면 구글 계정으로 로그인해 주세요. (처음 설치하는 중이면 관리자가 새 규칙(firestore.rules)을 올려야 합니다.)'
        : '승인은 되었지만 자료를 읽을 권한이 없습니다. 관리자가 새 규칙(firestore.rules)을 Firebase에 올렸는지 확인해 주세요.');
  }
}
async function logout(msg) { eggClose(); CLH.back = []; CLH.fwd = []; $('#print').innerHTML = ''; LGS.undo = []; LGS.old = null; LGS.ix = null; if (LOCK.on) unlockDone(true, true); ssSet(LOCK_KEY, null); await FireStore.logout(); ME = { id: '', all: false, dept: '', depts: [], admin: false, label: '', name: '', email: '', old: false }; markSetTab(); drawMe(); DB = blankDB(); reindex(); PHOTO.clear(); Cal.reset(); Cal.ym = null; KP.focus = KP.origin = null; drawKinPane(); closeScan(); SCAN.ses++; SCAN.cache.clear(); if (!$('#modal').hidden && $('#modal .si')) closeModal(null); SI.pages = []; SI.img.clear(); $('#main').innerHTML = ''; showLogin(msg || ''); }
/* 쓰지 않을 때: 예전에는 한 시간 뒤 로그아웃(적던 것이 있으면 기다림)이었다 → 한 시간 뒤 화면 잠금(고치는 중에도, 적던 것은 그대로 · 한 번 눌러 푼다) — js/lock.js */

/* ---------- 시작 ---------- */
async function boot() {
  $$('.tab').forEach(b => { b.onclick = () => { closeMore(); go(b.dataset.view); }; });
  $('#more').onclick = () => { const p = $('#more-pop'); closeMe(); p.hidden = !p.hidden; $('#more').setAttribute('aria-expanded', String(!p.hidden)); if (!p.hidden) { const t = p.querySelector('.tab:not([hidden])'); if (t) t.focus({ preventScroll: true }); } };
  document.addEventListener('click', e => { if (!e.target.closest('#more, #more-pop')) closeMore(); }); document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#more-pop').hidden) { closeMore(); $('#more').focus(); } });
  $('#home').onclick = goHome;
  /* 장년부 | 교육부 단추: 누르면 교적 카드 · 명단 · 현황이 그쪽으로 바뀐다. 열어 둔 카드는 닫는다(그 카드는 이전 쪽의 것) */
  $('#side').onclick = async e => { const b = e.target.closest('[data-side]'); if (!b || b.dataset.side === S.side) return; if (!(await guard())) return; setSide(b.dataset.side); Object.assign(S, { fDept: '', hid: null, mid: null }); render(); };   // 왼쪽 위의 이름 = 처음 화면으로
  $('#modal').addEventListener('mousedown', e => { if (e.target.id === 'modal' && !$('#modal .modal.hold')) closeModal(null); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('#modal').hidden) closeModal(null); closeMenu(); } });
  bindCardEvents();
  $('#logout').onclick = async () => { if (await guard()) logout(''); };
  $('#demo-reset').onclick = async () => {
    if (!(await confirmBox('체험 자료를 처음으로 되돌릴까요?', '<p>체험판에서 고친 것을 모두 버리고 처음의 가상 자료로 돌아갑니다.</p>', '처음으로'))) return;
    S.editing = false; S.draft = null; S.dirty = false; DB = makeDemo(); reindex(); await commit(); LocalStore.admReset(); showApp(); toast('체험 자료를 처음으로 되돌렸습니다.');
  };
  if (INAPP) { const box = $('#login-inapp'); box.innerHTML = inappBox(); box.hidden = false; $('#login-copy').onclick = async () => { try { await navigator.clipboard.writeText(location.href.split('#')[0]); toast('주소를 복사했습니다. 크롬이나 사파리 주소 칸에 붙여 넣어 주세요.'); } catch (e) { toast('복사하지 못했습니다. 주소 칸을 길게 눌러 복사해 주세요.', 'bad'); } }; }
  $('#me').onclick = () => { const p = $('#me-pop'); p.hidden = !p.hidden; $('#me').setAttribute('aria-expanded', String(!p.hidden)); };
  document.addEventListener('click', e => { if (!e.target.closest('#me, #me-pop')) closeMe(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMe(); });
  $('#login-google').onclick = async () => {
    if (INAPP) return showLogin('');   // 위의 안내가 같은 말을 한다(되풀이하지 않는다)
    showLogin('구글 로그인 창에서 계정을 골라 주세요…', true);
    try { await FireStore.google($('#login-keep').checked); lockSeen(); enter(); }
    catch (er) { const c = (er && er.code) || ''; showLogin(QUIET.has(c) ? '' : LOGIN_ERR[c] || `구글로 로그인하지 못했습니다(${c || '알 수 없음'}). 홈 화면에 둔 앱이면 크롬이나 사파리에서 열어 다시 해 주세요.`); }
  };
  $('#login-form').addEventListener('submit', async e => {
    e.preventDefault(); const id = $('#login-id').value.trim(), pw = $('#login-pw').value;
    if (!id) return showLogin('ID를 적어 주세요.'); if (!pw) return showLogin('비밀번호를 적어 주세요.');
    showLogin('확인하는 중…', true);
    try { await FireStore.login(id, pw, $('#login-keep').checked); $('#login-pw').value = ''; lockSeen(); enter(); }
    catch (er) { showLogin(LOGIN_ERR[er && er.code] || '로그인하지 못했습니다. ' + ((er && er.code) || '')); $('#login-pw').select(); }
  });
  if (DEMO) { Object.assign(ME, { email: 'demo@example.com', name: '체험하는 나' }); DB = LocalStore.load(); if (!DB) { DB = makeDemo(); reindex(); LocalStore.push(); } else if (BOOKS && !DB.books && !bookSeeded()) { seedBooks(DB); LocalStore.push(); } reindex(); if (BOOKS && bookTidy()) LocalStore.push(); showApp(); return; }   // 예전에 열어 둔 체험 자료에는 출석부 · 보고서 견본만 덧붙인다
  if (!window.CBCS_FIREBASE) return showLogin('설정 파일(config.js)에 Firebase 정보가 없습니다.', true);
  showLogin('준비하는 중…', true);
  try { await FireStore.load(); } catch (e) { showLogin('인터넷에 연결되지 않아 시작하지 못했습니다. 연결한 뒤 새로고침해 주세요.', true); return; }
  if (FireStore.user()) { if (!lockAtBoot()) enter(); } else showLogin('');   // 잠긴 채 새로 고친 창만 잠긴 화면으로(창을 새로 열면 그대로 들어간다)
}
