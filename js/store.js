'use strict';
/* ---------- 저장소와 로그인 ----------
   실제: Firebase 공용 계정 하나(비밀번호 로그인) + Firestore
         gyojeok/main                 고르는 목록 · 마지막 백업 날짜
         gyojeok/main/houses/{가정}   가정 한 집(주소 · 전화 · 주거환경 · 가족 people[] · 심방 visits[])
   체험(?demo=1 또는 파일을 직접 연 경우): 가상 자료, 이 브라우저에만 저장 */
const DEMO = new URLSearchParams(location.search).has('demo') || location.protocol === 'file:';
const LOGIN_EMAIL = String(window.CBCS_LOGIN_EMAIL || '').toLowerCase();
const normP = (p, i) => { const z = P0(), o = {}; for (const k in z) if (k !== 'hid') o[k] = k === 'id' ? p.id : k === 'ord' ? i : (p[k] == null ? z[k] : p[k]); return o; };
const normV = v => ({ id: v.id, date: v.date || '', by: v.by || '', bible: v.bible || '', hymn: v.hymn || '', text: v.text || '', pray: v.pray || '' });
const houseDoc = hid => { const h = IDX.house.get(hid); return { address: h.address || '', tel: h.tel || '', housing: h.housing || '', updated: h.updated || '', people: famOf(hid).map(normP), visits: (IDX.vis.get(hid) || []).map(normV) }; };
const metaDoc = () => ({ church: DB.church, lists: DB.lists, backupAt: DB.backupAt || '' });

const LocalStore = {
  kind: 'demo', KEY: 'cbcs-gyojeok-demo-v2',
  load() { try { const t = localStorage.getItem(this.KEY); if (t) { const d = JSON.parse(t); if (d && d.v === 2) return fixDB(d); } } catch (e) { /* 저장소를 못 쓰는 브라우저 */ } return null; },
  push() { try { localStorage.setItem(this.KEY, JSON.stringify(DB)); } catch (e) { /* 체험판은 저장이 안 되어도 계속 쓴다 */ } return Promise.resolve(); },
  why() { return '저장하지 못했습니다.'; },
};

const FireStore = {
  kind: 'fire', f: null, auth: null, db: null, unsub: [], raw: new Map(), sync: new Map(), meta: '',
  async load() {
    if (this.f) return;
    const B = 'https://www.gstatic.com/firebasejs/10.14.1/';
    const [a, b, c] = await Promise.all([import(B + 'firebase-app.js'), import(B + 'firebase-auth.js'), import(B + 'firebase-firestore.js')]);
    const app = a.initializeApp(window.CBCS_FIREBASE, 'gyojeok');   // 교육부 수첩 등 다른 화면의 로그인과 섞이지 않게 이름을 따로 둔다
    this.f = Object.assign({}, b, c); this.auth = b.getAuth(app); this.db = c.getFirestore(app);
    if (this.auth.authStateReady) await this.auth.authStateReady(); else await new Promise(ok => { const off = b.onAuthStateChanged(this.auth, () => { off(); ok(); }); });
  },
  signedIn() { const u = this.auth && this.auth.currentUser; return !!(u && String(u.email || '').toLowerCase() === LOGIN_EMAIL); },
  async login(pw, keep) {
    const f = this.f; await f.setPersistence(this.auth, keep ? f.browserLocalPersistence : f.browserSessionPersistence);
    await f.signInWithEmailAndPassword(this.auth, LOGIN_EMAIL, pw);
  },
  async logout() { this.stop(); try { await this.f.signOut(this.auth); } catch (e) { /* 이미 나간 상태 */ } },
  stop() { this.unsub.forEach(u => { try { u(); } catch (e) { /* 무시 */ } }); this.unsub = []; this.raw.clear(); this.sync.clear(); this.meta = ''; },
  /* 서버 자료를 듣기 시작한다. 처음 한 번 다 받으면 끝나고, 그 뒤로는 누가 고칠 때마다 화면이 따라 바뀐다 */
  start() {
    const f = this.f; this.stop(); DB = blankDB(); reindex();
    return new Promise((res, rej) => {
      let got = 0, first1 = true, first2 = true; const ok = () => { if (++got === 2) res(); };
      this.unsub.push(f.onSnapshot(f.doc(this.db, 'gyojeok', 'main'), s => {
        const d = s.exists() ? s.data() : null;
        if (d) { DB.church = d.church || DB.church; DB.lists = Object.assign(clone(LISTS0), d.lists || {}); for (const k in DB.lists) if (!LISTS0[k]) delete DB.lists[k]; DB.backupAt = d.backupAt || ''; this.meta = JSON.stringify(metaDoc()); }
        if (first1) { first1 = false; ok(); } else refreshView();
      }, e => { if (first1) { first1 = false; rej(e); } else this.lost(e); }));
      this.unsub.push(f.onSnapshot(f.collection(this.db, 'gyojeok', 'main', 'houses'), snap => {
        snap.docChanges().forEach(ch => { if (ch.type === 'removed') this.raw.delete(ch.doc.id); else this.raw.set(ch.doc.id, ch.doc.data()); });
        this.rebuild();
        if (first2) { first2 = false; ok(); } else refreshView();
      }, e => { if (first2) { first2 = false; rej(e); } else this.lost(e); }));
    });
  },
  rebuild() {
    const houses = [], people = [], visits = [];
    this.raw.forEach((d, id) => {
      houses.push({ id, address: d.address || '', tel: d.tel || '', housing: d.housing || '', updated: d.updated || '' });
      (d.people || []).forEach((p, i) => people.push(Object.assign(P0(), p, { id: p.id || id + '-' + i, hid: id, ord: i })));
      (d.visits || []).forEach((v, i) => visits.push(Object.assign(V0(id), v, { id: v.id || id + '-v' + i, hid: id })));
    });
    DB.houses = houses; DB.people = people; DB.visits = visits; reindex();
    this.sync.clear(); houses.forEach(h => this.sync.set(h.id, JSON.stringify(houseDoc(h.id))));
  },
  /* 지금 화면의 자료와 서버에 올라간 자료를 견주어, 달라진 가정만 올린다 */
  push() {
    const f = this.f, ops = [], seen = new Set();
    for (const h of DB.houses) { seen.add(h.id); const d = houseDoc(h.id), js = JSON.stringify(d); if (this.sync.get(h.id) !== js) { ops.push([h.id, d]); this.sync.set(h.id, js); } }
    for (const id of [...this.sync.keys()]) if (!seen.has(id)) { ops.push([id, null]); this.sync.delete(id); }
    const mj = JSON.stringify(metaDoc()); if (mj !== this.meta) { this.meta = mj; ops.push(['@meta', metaDoc()]); }
    if (!ops.length) return Promise.resolve();
    const jobs = [];
    for (let i = 0; i < ops.length; i += 300) {
      const b = f.writeBatch(this.db);
      ops.slice(i, i + 300).forEach(([id, d]) => { const ref = id === '@meta' ? f.doc(this.db, 'gyojeok', 'main') : f.doc(this.db, 'gyojeok', 'main', 'houses', id); if (d) b.set(ref, d); else b.delete(ref); });
      jobs.push(b.commit());
    }
    return Promise.all(jobs);
  },
  why(e) {
    const c = (e && e.code) || '';
    if (c === 'permission-denied') return '서버가 저장을 받아 주지 않았습니다(권한 없음). 다시 로그인해 보세요. 고친 내용은 반영되지 않았습니다.';
    if (c === 'unavailable') return '서버에 닿지 않습니다. 인터넷을 확인해 주세요.';
    return '서버에 저장하지 못했습니다. ' + (c || (e && e.message) || '');
  },
  lost(e) { toast('서버와 연결이 끊겼습니다. 새로고침해 주세요. ' + ((e && e.code) || ''), 'bad'); },
  /* 예전 CBCS(교육부 화면)의 학생 명단을 서버에서 읽는다 — 읽기만 한다 */
  async legacyStudents() {
    const f = this.f, out = [];
    for (const d of ['kinder', 'elem', 'youth', 'young']) { const s = await f.getDocs(f.collection(this.db, 'depts', d, 'students')); s.forEach(x => out.push({ d, s: x.data() })); }
    return out;
  },
};
let Store = DEMO ? LocalStore : FireStore;

/* ---------- 로그인 화면 ---------- */
const LOGIN_ERR = {
  'auth/invalid-credential': '비밀번호가 맞지 않습니다.', 'auth/wrong-password': '비밀번호가 맞지 않습니다.', 'auth/invalid-login-credentials': '비밀번호가 맞지 않습니다.',
  'auth/user-not-found': '교적부 공용 계정이 아직 없습니다. 관리자가 Firebase에 계정을 만들어야 합니다.', 'auth/missing-password': '비밀번호를 적어 주세요.',
  'auth/too-many-requests': '여러 번 틀려 잠시 막혔습니다. 조금 뒤에 다시 해 주세요.', 'auth/network-request-failed': '인터넷 연결을 확인해 주세요.', 'auth/user-disabled': '이 계정은 사용이 중지되어 있습니다.',
};
function showLogin(msg, busy) {
  $('#app').hidden = true; $('#login').hidden = false; $('#login-msg').textContent = msg || ''; $('#login-msg').className = msg && !busy ? 'err' : '';
  $('#login-go').disabled = !!busy; $('#login-pw').disabled = !!busy; if (!busy) $('#login-pw').focus();
}
function showApp() {
  $('#login').hidden = true; $('#app').hidden = false; $('#demo-bar').hidden = !DEMO; $('#logout').hidden = DEMO;
  Object.assign(S, { view: 'card', q: '', hid: null, mid: null, editing: false, draft: null, dirty: false, r: null });
  topInfo(); render();
}
async function enter() {
  showLogin('자료를 불러오는 중…', true);
  try { await FireStore.start(); showApp(); idleWatch(); }
  catch (e) {
    const c = (e && e.code) || ''; await FireStore.logout();
    showLogin(c === 'permission-denied' ? '로그인은 되었지만 자료를 읽을 권한이 없습니다. 관리자가 Firebase에 새 규칙(firestore.rules)을 올려야 합니다.' : '자료를 불러오지 못했습니다. 인터넷을 확인해 주세요. ' + c);
  }
}
async function logout(msg) { clearTimeout(idleT); await FireStore.logout(); DB = blankDB(); reindex(); $('#main').innerHTML = ''; showLogin(msg || ''); }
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
  $('#modal').addEventListener('mousedown', e => { if (e.target.id === 'modal') closeModal(null); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('#modal').hidden) closeModal(null); closeMenu(); } });
  bindCardEvents();
  $('#logout').onclick = async () => { if (await guard()) logout(''); };
  $('#demo-reset').onclick = async () => {
    if (!(await confirmBox('체험 자료를 처음으로 되돌릴까요?', '<p>체험판에서 고친 것을 모두 버리고 처음의 가상 자료로 돌아갑니다.</p>', '처음으로'))) return;
    S.editing = false; S.draft = null; S.dirty = false; DB = makeDemo(); reindex(); await commit(); showApp(); toast('체험 자료를 처음으로 되돌렸습니다.');
  };
  $('#login-form').addEventListener('submit', async e => {
    e.preventDefault(); const pw = $('#login-pw').value; if (!pw) return showLogin('비밀번호를 적어 주세요.');
    showLogin('확인하는 중…', true);
    try { await FireStore.login(pw, $('#login-keep').checked); $('#login-pw').value = ''; enter(); }
    catch (er) { showLogin(LOGIN_ERR[er && er.code] || '로그인하지 못했습니다. ' + ((er && er.code) || '')); $('#login-pw').select(); }
  });
  if (DEMO) { DB = LocalStore.load(); if (!DB) { DB = makeDemo(); reindex(); LocalStore.push(); } reindex(); showApp(); return; }
  if (!LOGIN_EMAIL || !window.CBCS_FIREBASE) return showLogin('설정 파일(config.js)에 공용 계정 정보가 없습니다.', true);
  showLogin('준비하는 중…', true);
  try { await FireStore.load(); } catch (e) { showLogin('인터넷에 연결되지 않아 시작하지 못했습니다. 연결한 뒤 새로고침해 주세요.', true); return; }
  if (FireStore.signedIn()) enter(); else { if (FireStore.auth.currentUser) await FireStore.logout(); showLogin(''); }
}
