'use strict';
/* ---------- 저장소와 로그인 ----------
   실제: Firebase 로그인(ID + 비밀번호) + Firestore.  누가 무엇을 보는지는 서버 규칙(firestore.rules)이 막는다 — 화면에서만 가리는 것이 아니다.
         member/main                 고르는 목록 · 마지막 백업 날짜
         member/main/people/{사람}   사람 한 명(교인기록카드의 칸 + 가정 hid · 순서 ord).  부서 계정은 자기 부서(dept) 사람만 읽는다
         member/main/houses/{가정}   주소 · 전화(집) · 주거환경 + 가족 요약 fam[](이름 · 관계 · 휴대폰 · 소속) + 그 집에 있는 소속 depts[].
                                      부서 계정은 자기 부서 사람이 있는 집만 읽는다(부모는 요약으로만 보인다)
         member/main/visits/{가정}   심방카드 items[].  전체 계정만
         member/main/photos/{사람}   사진 한 장(줄인 JPEG) + 소속.  카드를 열 때만 읽는다
   체험(?demo=1 또는 파일을 직접 연 경우): 가상 자료, 이 브라우저에만 저장 */
const DEMO = new URLSearchParams(location.search).has('demo') || location.protocol === 'file:';
const LOGINS = window.CBCS_LOGINS || {};
const ROOT = 'member';   // 서버에서 교적부가 놓인 자리(member/main/…). firestore.rules의 match /member/… 와 같아야 한다
/* 지금 들어온 계정: all = 전체(장년 포함), dept = 그 부서만 */
let ME = { id: 'demo', all: true, dept: '', label: '체험' };
const roleOf = email => { const e = String(email || '').toLowerCase(); for (const id in LOGINS) { const r = LOGINS[id]; if (String(r.email).toLowerCase() === e) return { id, all: !!r.all, dept: r.all ? '' : r.dept || '', label: r.all ? '전체' : r.dept || id }; } return null; };

const personDoc = p => { const z = P0(), o = {}; for (const k in z) if (k !== 'id') o[k] = p[k] == null ? z[k] : p[k]; if (Array.isArray(p.links) && p.links.length) o.links = capLinks(p.links); return o; };   // links: 가져올 때 사람이 "같은 사람"으로 정한 줄의 표시(있을 때만 올린다)
const normV = v => Object.assign({ id: v.id, date: v.date || '', by: v.by || '', bible: v.bible || '', hymn: v.hymn || '', text: v.text || '', pray: v.pray || '' }, v.src ? { src: String(v.src).slice(0, 300) } : null);   // src: 명단의 최근 심방일로 만든 기록이면 그 줄의 사람(이름/생년월일) — 분가할 때 어느 집의 기록인지 가린다(12차 발견 245 · 286)
const houseDoc = hid => {
  const h = IDX.house.get(hid), f = famOf(hid);
  return { address: h.address || '', tel: h.tel || '', housing: h.housing || '', updated: h.updated || '', depts: [...new Set(f.map(p => p.dept).filter(Boolean))].sort(),
    fam: f.map(p => ({ id: p.id, ord: p.ord || 0, name: p.name || '', rel: p.rel || '', phone: p.phone || '', dept: p.dept || '', status: p.status || '재적' })) };
};
const metaDoc = () => ({ church: DB.church, lists: DB.lists, backupAt: DB.backupAt || '', cal: DB.cal || '' });   // cal: 월간 계획을 읽어 오는 주소(js/cal.js)
const photoIds = () => new Map(DB.people.filter(p => p.photo).map(p => [p.id, p.dept || '']));

const LocalStore = {
  kind: 'demo', KEY: 'cbcs-gyojeok-demo-v3', PKEY: 'cbcs-gyojeok-demo-photos', pq: new Map(), mem: null,
  load() { try { const t = localStorage.getItem(this.KEY); if (t) { const d = JSON.parse(t); if (d && d.v === 2) return fixDB(d); } } catch (e) { /* 저장소를 못 쓰는 브라우저 */ } return null; },
  photos() { if (!this.mem) { try { this.mem = JSON.parse(localStorage.getItem(this.PKEY) || '{}') || {}; } catch (e) { this.mem = {}; } } return this.mem; },
  push() {
    const ph = this.photos(), keep = photoIds();
    this.pq.forEach((d, id) => { if (d) ph[id] = d; else delete ph[id]; }); this.pq.clear();
    for (const id in ph) if (!keep.has(id)) delete ph[id];   // 사람이 지워지면 사진도 지운다
    try { localStorage.setItem(this.KEY, JSON.stringify(DB)); localStorage.setItem(this.PKEY, JSON.stringify(ph)); } catch (e) { /* 체험판은 저장이 안 되어도 계속 쓴다 */ }
    return Promise.resolve();
  },
  photoQueue(id, data) { this.pq.set(id, data); },
  photoGet(id) { return Promise.resolve(this.photos()[id] || null); },
  photoAll() { return Promise.resolve(Object.assign({}, this.photos())); },
  why() { return '저장하지 못했습니다.'; },
};

const FireStore = {
  kind: 'fire', f: null, auth: null, db: null, unsub: [], timer: 0, rawM: null, rawP: new Map(), rawH: new Map(), rawV: new Map(),
  syncP: new Map(), syncH: new Map(), syncV: new Map(), meta: '', pq: new Map(), photoDept: new Map(),
  async load() {
    if (this.f) return;
    const B = 'https://www.gstatic.com/firebasejs/10.14.1/';
    const [a, b, c] = await Promise.all([import(B + 'firebase-app.js'), import(B + 'firebase-auth.js'), import(B + 'firebase-firestore.js')]);
    const app = a.initializeApp(window.CBCS_FIREBASE, 'member');   // 교육부 수첩 등 다른 화면의 로그인과 섞이지 않게 이름을 따로 둔다
    this.f = Object.assign({}, b, c); this.auth = b.getAuth(app); this.db = c.getFirestore(app);
    if (this.auth.authStateReady) await this.auth.authStateReady(); else await new Promise(ok => { const off = b.onAuthStateChanged(this.auth, () => { off(); ok(); }); });
  },
  role() { const u = this.auth && this.auth.currentUser; return u ? roleOf(u.email) : null; },
  async login(id, pw, keep) {
    const key = String(id || '').trim().toLowerCase(), r = LOGINS[key] || Object.values(LOGINS).find(x => String(x.email).toLowerCase() === key);
    if (!r) { const e = new Error('unknown id'); e.code = 'app/unknown-id'; throw e; }
    const f = this.f; await f.setPersistence(this.auth, keep ? f.browserLocalPersistence : f.browserSessionPersistence);
    await f.signInWithEmailAndPassword(this.auth, r.email, pw);
  },
  async logout() { this.stop(); try { await this.f.signOut(this.auth); } catch (e) { /* 이미 나간 상태 */ } },
  stop() {
    clearTimeout(this.timer); this.unsub.forEach(u => { try { u(); } catch (e) { /* 무시 */ } }); this.unsub = []; this.rawM = null;
    [this.rawP, this.rawH, this.rawV, this.syncP, this.syncH, this.syncV, this.pq, this.photoDept].forEach(m => m.clear()); this.meta = '';
  },
  col(name) { return this.f.collection(this.db, ROOT, 'main', name); },
  ref(name, id) { return this.f.doc(this.db, ROOT, 'main', name, id); },
  /* 서버 자료를 듣기 시작한다. 처음 한 번 다 받으면 끝나고, 그 뒤로는 누가 고칠 때마다 화면이 따라 바뀐다.
     부서 계정은 자기 부서 사람 · 자기 부서 사람이 있는 집만 달라고 한다(그 밖의 것은 서버가 내주지 않는다) */
  start() {
    const f = this.f; this.stop(); DB = blankDB(); reindex();
    const qP = ME.all ? this.col('people') : f.query(this.col('people'), f.where('dept', '==', ME.dept));
    const qH = ME.all ? this.col('houses') : f.query(this.col('houses'), f.where('depts', 'array-contains', ME.dept));
    return new Promise((res, rej) => {
      const need = new Set(['meta', 'people', 'houses'].concat(ME.all ? ['visits'] : [])); let done = false;
      const got = k => { if (done) return this.soon(); need.delete(k); if (!need.size) { done = true; this.rebuild(); res(); } };
      const fail = e => { if (!done) { done = true; rej(e); } else this.lost(e); };
      const listen = (k, q, raw) => this.unsub.push(f.onSnapshot(q, snap => { snap.docChanges().forEach(ch => { if (ch.type === 'removed') raw.delete(ch.doc.id); else raw.set(ch.doc.id, ch.doc.data()); }); got(k); }, fail));
      this.unsub.push(f.onSnapshot(f.doc(this.db, ROOT, 'main'), s => { this.rawM = s.exists() ? s.data() : null; got('meta'); }, fail));
      listen('people', qP, this.rawP); listen('houses', qH, this.rawH); if (ME.all) listen('visits', this.col('visits'), this.rawV);
    });
  },
  /* 여러 묶음(사람 · 가정 · 심방)의 알림이 잇달아 와도 화면은 한 번만 다시 짠다 */
  soon() { clearTimeout(this.timer); this.timer = setTimeout(() => { this.rebuild(); refreshView(); }, 0); },
  rebuild() {
    const m = this.rawM;
    if (m) { DB.church = m.church || DB.church; DB.lists = Object.assign(clone(LISTS0), m.lists || {}); for (const k in DB.lists) if (!LISTS0[k]) delete DB.lists[k]; DB.backupAt = m.backupAt || ''; DB.cal = typeof m.cal === 'string' ? m.cal : ''; }
    const people = [], houses = [], visits = [], shadows = [], hs = new Set(), old = new Set();
    this.rawP.forEach((d, id) => people.push(Object.assign(P0(), d, { id })));
    this.rawH.forEach((d, id) => {
      hs.add(id); houses.push({ id, address: d.address || '', tel: d.tel || '', housing: d.housing || '', updated: d.updated || '' });
      /* 부서 계정: 볼 수 없는 가족(부모 등)은 요약(이름 · 관계 · 휴대폰)만 "그림자"로 가족사항에 보인다. 그림자는 고치거나 저장하지 않는다 */
      /* 12/16 첫 판의 짜임(가정 문서 안에 가족 people[] · 심방 visits[])으로 저장된 것이 있으면 읽어 들인다. 전체 계정이 들어올 때 새 짜임으로 다시 저장한다 */
      if (ME.all && (Array.isArray(d.people) || Array.isArray(d.visits))) {
        old.add(id);
        (d.people || []).forEach((q, i) => { const pid = q.id || id + '-' + i; if (!this.rawP.has(pid)) people.push(Object.assign(P0(), q, { id: pid, hid: id, ord: i })); });
        if (!this.rawV.has(id)) (d.visits || []).forEach((v, i) => visits.push(Object.assign(V0(id), v, { id: v.id || id + '-v' + i, hid: id })));
      }
      if (!ME.all) (d.fam || []).forEach((b, i) => { if (b && b.id && !this.rawP.has(b.id)) shadows.push(Object.assign(P0(), { id: b.id, hid: id, ord: b.ord == null ? i : b.ord, name: b.name || '', rel: b.rel || '', phone: b.phone || '', dept: b.dept || '', status: b.status || '재적', shadow: true })); });
    });
    /* 가정 문서가 아직 오지 않은 사람(알림이 잠깐 어긋난 때)도 화면이 깨지지 않게 빈 가정을 둔다. 이런 가정은 서버에 올리지 않는다 */
    people.forEach(p => { if (!hs.has(p.hid)) { hs.add(p.hid); houses.push({ id: p.hid, address: '', tel: '', housing: '', updated: '', ghost: true }); } });
    this.rawV.forEach((d, hid) => (d.items || []).forEach((v, i) => visits.push(Object.assign(V0(hid), v, { id: v.id || hid + '-v' + i, hid }))));
    DB.houses = houses; DB.people = people; DB.visits = visits; DB.shadows = shadows; reindex();
    /* 지금 서버에 있는 모습을 적어 둔다(다음에 저장할 때 달라진 것만 올리려고) */
    this.syncP.clear(); this.syncH.clear(); this.syncV.clear();
    people.forEach(p => { if (this.rawP.has(p.id)) this.syncP.set(p.id, JSON.stringify(personDoc(p))); });   // 첫 판의 짜임에서 읽어 들인 사람은 아직 사람 문서가 없다 → 다음 저장 때 올라간다
    houses.forEach(h => { if (!h.ghost && !old.has(h.id)) this.syncH.set(h.id, JSON.stringify(houseDoc(h.id))); });
    this.old = old.size;
    this.rawV.forEach((d, hid) => { const it = IDX.vis.get(hid) || []; if (it.length) this.syncV.set(hid, JSON.stringify({ items: it.map(normV) })); else this.syncV.set(hid, '{"items":[]}'); });
    this.meta = m ? JSON.stringify(metaDoc()) : ''; this.photoDept = photoIds();
  },
  /* 지금 화면의 자료와 서버에 올라간 자료를 견주어, 달라진 문서만 올린다 */
  push() {
    const f = this.f, ops = [];   // [묶음, id, 문서(null = 지움), 크기, 덧쓰기]
    const put = (col, id, d, map) => { const js = d ? JSON.stringify(d) : ''; if ((map.get(id) || '') === js) return; ops.push([col, id, d, js.length]); if (d) map.set(id, js); else map.delete(id); };
    const pids = new Set(), hids = new Set();
    for (const p of DB.people) { pids.add(p.id); put('people', p.id, personDoc(p), this.syncP); }
    for (const id of [...this.syncP.keys()]) if (!pids.has(id)) put('people', id, null, this.syncP);
    for (const h of DB.houses) { hids.add(h.id); if (!h.ghost) put('houses', h.id, houseDoc(h.id), this.syncH); }
    for (const id of [...this.syncH.keys()]) if (!hids.has(id)) { put('houses', id, null, this.syncH); if (this.syncV.has(id)) put('visits', id, null, this.syncV); }   // 내가 없앤 가정: 그 집 심방카드도 함께
    if (ME.all) {
      for (const h of DB.houses) { const it = IDX.vis.get(h.id) || []; put('visits', h.id, it.length ? { items: it.map(normV) } : null, this.syncV); }
      const mj = JSON.stringify(metaDoc()); if (mj !== this.meta) { this.meta = mj; ops.push(['@meta', '', metaDoc(), mj.length]); }
    }
    /* 사진: 넣기 · 바꾸기 · 지우기로 줄 선 것 + 사람이 지워져 주인 없는 사진 지우기 + 소속이 바뀐 사람의 사진에 새 소속 적기 */
    const now = photoIds();
    this.pq.forEach((data, id) => { if (data) { ops.push(['photos', id, { data, dept: now.get(id) || '', at: nowISO() }, data.length]); this.photoDept.set(id, now.get(id) || ''); } else if (this.photoDept.has(id)) { ops.push(['photos', id, null, 0]); this.photoDept.delete(id); } });
    this.pq.clear();
    for (const [id, dept] of [...this.photoDept]) {
      if (!now.has(id)) { ops.push(['photos', id, null, 0]); this.photoDept.delete(id); }
      else if (now.get(id) !== dept) { ops.push(['photos', id, { dept: now.get(id) }, 0, true]); this.photoDept.set(id, now.get(id)); }
    }
    if (!ops.length) return Promise.resolve();
    /* 한 번에 보낼 수 있는 양에 맞춰 나눈다(문서 200개 · 약 2.5MB) */
    const jobs = []; let b = null, n = 0, bytes = 0;
    const flush = () => { if (b) jobs.push(b.commit()); b = null; n = 0; bytes = 0; };
    for (const [col, id, d, size, merge] of ops) {
      if (b && (n >= 200 || bytes + size > 2500000)) flush();
      if (!b) b = f.writeBatch(this.db);
      const ref = col === '@meta' ? f.doc(this.db, ROOT, 'main') : this.ref(col, id);
      if (!d) b.delete(ref); else if (merge) b.set(ref, d, { merge: true }); else b.set(ref, d);
      n++; bytes += size;
    }
    flush(); return Promise.all(jobs);
  },
  photoQueue(id, data) { this.pq.set(id, data); },
  async photoGet(id) { const s = await this.f.getDoc(this.ref('photos', id)); return s.exists() ? s.data().data || null : null; },
  async photoAll() { const f = this.f, out = {}, s = await f.getDocs(ME.all ? this.col('photos') : f.query(this.col('photos'), f.where('dept', '==', ME.dept))); s.forEach(x => { out[x.id] = x.data().data; }); return out; },
  why(e) {
    const c = (e && e.code) || '';
    if (c === 'permission-denied') return '서버가 저장을 받아 주지 않았습니다(권한 없음). 고친 내용은 반영되지 않았습니다.';
    if (c === 'unavailable') return '서버에 닿지 않습니다. 인터넷을 확인해 주세요.';
    return '서버에 저장하지 못했습니다. ' + (c || (e && e.message) || '');
  },
  lost(e) { toast('서버와 연결이 끊겼습니다. 새로고침해 주세요. ' + ((e && e.code) || ''), 'bad'); },
  /* 예전 CBCS(교육부 화면)의 학생 명단을 서버에서 읽는다 — 읽기만 한다(전체 계정) */
  async legacyStudents() {
    const f = this.f, out = [];
    for (const d of ['kinder', 'elem', 'youth', 'young']) { const s = await f.getDocs(f.collection(this.db, 'depts', d, 'students')); s.forEach(x => out.push({ d, s: x.data() })); }
    return out;
  },
};
let Store = DEMO ? LocalStore : FireStore;

/* ---------- 로그인 화면 ---------- */
const LOGIN_ERR = {
  'auth/invalid-credential': 'ID나 비밀번호가 맞지 않습니다.', 'auth/wrong-password': 'ID나 비밀번호가 맞지 않습니다.', 'auth/invalid-login-credentials': 'ID나 비밀번호가 맞지 않습니다.',
  'auth/user-not-found': '이 ID의 계정이 아직 없습니다. 관리자가 Firebase에 계정을 만들어야 합니다.', 'auth/missing-password': '비밀번호를 적어 주세요.', 'app/unknown-id': '없는 ID입니다.',
  'auth/too-many-requests': '여러 번 틀려 잠시 막혔습니다. 조금 뒤에 다시 해 주세요.', 'auth/network-request-failed': '인터넷 연결을 확인해 주세요.', 'auth/user-disabled': '이 계정은 사용이 중지되어 있습니다.',
};
function showLogin(msg, busy) {
  $('#app').hidden = true; $('#login').hidden = false; $('#login-msg').textContent = msg || ''; $('#login-msg').className = msg && !busy ? 'err' : '';
  ['#login-go', '#login-id', '#login-pw'].forEach(s => { $(s).disabled = !!busy; }); if (!busy) $($('#login-id').value ? '#login-pw' : '#login-id').focus();
}
function showApp() {
  $('#login').hidden = true; $('#app').hidden = false; $('#demo-bar').hidden = !DEMO; $('#logout').hidden = DEMO;
  $('#who').textContent = DEMO ? '' : ME.label; $('#who').hidden = DEMO; $('.tab[data-view="data"]').hidden = !ME.all; $('.tab[data-view="set"]').hidden = !ME.all;   // 자료(백업 · 가져오기 · 모두 지우기)는 전체 계정만
  Object.assign(S, { view: 'card', q: '', fDept: '', hid: null, mid: null, editing: false, draft: null, dirty: false, r: null });
  $('#side').hidden = !ME.all; setSide(ME.all ? savedSide() : sideOf({ dept: ME.dept }));   // 부서 계정은 자기 쪽으로 고정(단추 없음)
  PHOTO.clear(); topInfo(); render();
}
async function enter() {
  ME = FireStore.role(); showLogin('자료를 불러오는 중…', true);
  try { await FireStore.start(); if (FireStore.old) await commit(); showApp(); idleWatch(); }   // 첫 판의 짜임으로 저장된 것이 있으면 새 짜임으로 다시 저장해 둔다
  catch (e) {
    const c = (e && e.code) || ''; await FireStore.logout();
    showLogin(c === 'permission-denied' ? '로그인은 되었지만 자료를 읽을 권한이 없습니다. 관리자가 Firebase에 새 규칙(firestore.rules)을 올려야 합니다.' : '자료를 불러오지 못했습니다. 인터넷을 확인해 주세요. ' + c);
  }
}
async function logout(msg) { clearTimeout(idleT); await FireStore.logout(); DB = blankDB(); reindex(); PHOTO.clear(); Cal.reset(); Cal.ym = null; KP.focus = KP.origin = null; drawKinPane(); $('#main').innerHTML = ''; showLogin(msg || ''); }
/* 한 시간 동안 아무것도 누르지 않으면 로그아웃한다(적던 것이 있으면 기다린다) */
let idleT = 0;
function idleWatch() {
  const arm = () => { clearTimeout(idleT); idleT = setTimeout(() => { if (S.editing && S.dirty) return arm(); if (!$('#app').hidden) logout('한 시간 동안 쓰지 않아 로그아웃했습니다.'); }, 60 * 60 * 1000); };
  if (!idleWatch.on) { idleWatch.on = true; ['keydown', 'pointerdown'].forEach(ev => document.addEventListener(ev, () => { if (!DEMO && !$('#app').hidden) arm(); }, true)); }
  arm();
}

/* ---------- 시작 ---------- */
async function boot() {
  $$('.tab').forEach(b => { b.onclick = () => go(b.dataset.view); });
  $('#home').onclick = goHome;
  /* 장년부 | 교육부 단추: 누르면 교적 카드 · 명단 · 현황이 그쪽으로 바뀐다. 열어 둔 카드는 닫는다(그 카드는 이전 쪽의 것) */
  $('#side').onclick = async e => { const b = e.target.closest('[data-side]'); if (!b || b.dataset.side === S.side) return; if (!(await guard())) return; setSide(b.dataset.side); Object.assign(S, { fDept: '', hid: null, mid: null }); render(); };   // 왼쪽 위의 이름 = 처음 화면으로
  $('#modal').addEventListener('mousedown', e => { if (e.target.id === 'modal' && !$('#modal .modal.hold')) closeModal(null); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('#modal').hidden) closeModal(null); closeMenu(); } });
  bindCardEvents();
  $('#logout').onclick = async () => { if (await guard()) logout(''); };
  $('#demo-reset').onclick = async () => {
    if (!(await confirmBox('체험 자료를 처음으로 되돌릴까요?', '<p>체험판에서 고친 것을 모두 버리고 처음의 가상 자료로 돌아갑니다.</p>', '처음으로'))) return;
    S.editing = false; S.draft = null; S.dirty = false; DB = makeDemo(); reindex(); await commit(); showApp(); toast('체험 자료를 처음으로 되돌렸습니다.');
  };
  $('#login-form').addEventListener('submit', async e => {
    e.preventDefault(); const id = $('#login-id').value.trim(), pw = $('#login-pw').value;
    if (!id) return showLogin('ID를 적어 주세요.'); if (!pw) return showLogin('비밀번호를 적어 주세요.');
    showLogin('확인하는 중…', true);
    try { await FireStore.login(id, pw, $('#login-keep').checked); $('#login-pw').value = ''; enter(); }
    catch (er) { showLogin(LOGIN_ERR[er && er.code] || '로그인하지 못했습니다. ' + ((er && er.code) || '')); $('#login-pw').select(); }
  });
  if (DEMO) { DB = LocalStore.load(); if (!DB) { DB = makeDemo(); reindex(); LocalStore.push(); } reindex(); showApp(); return; }
  if (!Object.keys(LOGINS).length || !window.CBCS_FIREBASE) return showLogin('설정 파일(config.js)에 계정 정보가 없습니다.', true);
  showLogin('준비하는 중…', true);
  try { await FireStore.load(); } catch (e) { showLogin('인터넷에 연결되지 않아 시작하지 못했습니다. 연결한 뒤 새로고침해 주세요.', true); return; }
  if (FireStore.role()) enter(); else { if (FireStore.auth.currentUser) await FireStore.logout(); showLogin(''); }
}
