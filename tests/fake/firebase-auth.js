// 시험용 가짜 로그인: 비밀번호가 'correct-horse'이면 통과
const KEY = 'fake-auth';
const read = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } };
const st = window.__fakeAuthState || (window.__fakeAuthState = { user: read(), persist: 'SESSION' });
export const browserLocalPersistence = 'LOCAL', browserSessionPersistence = 'SESSION';
export function getAuth(app) { return { app, get currentUser() { return st.user; }, authStateReady: async () => {} }; }
export async function setPersistence(auth, p) { st.persist = p; }
export async function signInWithEmailAndPassword(auth, email, pw) {
  await new Promise(r => setTimeout(r, 20));
  if (pw !== 'correct-horse') { const e = new Error('wrong password'); e.code = 'auth/invalid-credential'; throw e; }
  st.user = { email, uid: 'fake-uid' }; (st.persist === 'LOCAL' ? localStorage : sessionStorage).setItem(KEY, JSON.stringify(st.user));
}
export async function signOut() { st.user = null; sessionStorage.removeItem(KEY); localStorage.removeItem(KEY); }
export function onAuthStateChanged(auth, cb) { setTimeout(() => cb(st.user), 0); return () => {}; }
