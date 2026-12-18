// 시험용 가짜 로그인: 비밀번호가 'correct-horse'이면 통과. 구글 로그인은 시험이 window.__fakeGoogle = { email, name }로 고른 계정으로 들어간다(없으면 창을 닫은 것)
const KEY = 'fake-auth';
const read = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } };
const st = window.__fakeAuthState || (window.__fakeAuthState = { user: read(), persist: 'SESSION' });
const keep = () => (st.persist === 'LOCAL' ? localStorage : sessionStorage).setItem(KEY, JSON.stringify(st.user));
export const browserLocalPersistence = 'LOCAL', browserSessionPersistence = 'SESSION';
export function getAuth(app) { return { app, get currentUser() { return st.user; }, authStateReady: async () => {} }; }
export async function setPersistence(auth, p) { st.persist = p; }
export async function signInWithEmailAndPassword(auth, email, pw) {
  await new Promise(r => setTimeout(r, 20));
  if (pw !== 'correct-horse') { const e = new Error('wrong password'); e.code = 'auth/invalid-credential'; throw e; }
  st.user = { email, uid: 'fake-uid', providerData: [{ providerId: 'password' }] }; keep();
}
export class GoogleAuthProvider { constructor() { this.params = {}; } setCustomParameters(p) { this.params = p; } }
export async function signInWithPopup(auth, provider) {
  await new Promise(r => setTimeout(r, 20));
  window.__fakePopup = provider && provider.params;
  const g = window.__fakeGoogle; if (!g) { const e = new Error('closed'); e.code = 'auth/popup-closed-by-user'; throw e; }
  if (g.error) { const e = new Error(g.error); e.code = g.error; throw e; }
  st.user = { email: g.email, uid: 'g-' + g.email, displayName: g.name || '', photoURL: g.photo || null, emailVerified: true, providerData: [{ providerId: 'google.com' }] }; keep();
}
export async function signOut() { st.user = null; sessionStorage.removeItem(KEY); localStorage.removeItem(KEY); }
export function onAuthStateChanged(auth, cb) { setTimeout(() => cb(st.user), 0); return () => {}; }
