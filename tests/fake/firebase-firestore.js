// 시험용 가짜 Firestore: 문서를 localStorage('fake-fs')에 두고, 듣는 쪽에 바뀐 것을 알려 준다. 실제 서버에 닿지 않는다.
// firestore.rules의 교적부 규칙을 그대로 흉내 낸다(승인 명단 · 공용 계정 · 여러 부서). 규칙을 바꾸면 여기도 함께 바꾼다(진짜 규칙은 tests/rules가 따로 시험한다).
const KEY = 'fake-fs', clone = o => JSON.parse(JSON.stringify(o));
const F = window.__fake || (window.__fake = { docs: new Map(Object.entries(JSON.parse(localStorage.getItem(KEY) || '{}'))), ls: new Set(), deny: false, writes: 0, batches: 0, served: new Set() });
const save = () => localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(F.docs)));
const user = () => (window.__fakeAuthState || {}).user;
const ROLES = { 'bible@centralbible.net': { all: true }, 'edu@centralbible.net': { depts: ['영유치부', '초등부', '중고등부', '청년부'], off: '_offedu' } };   // 공용 계정: bible(전체) · edu(교육부만)
const STAFF = 'member/main/staff/', ASK = 'member/main/ask/', LOG = 'member/main/log/';
const google = () => { const u = user(); return !!u && (u.providerData || []).some(p => p.providerId === 'google.com') && u.emailVerified === true; };
/* 들어온 사람의 범위 { all, depts, admin } — 구글: 승인 명단(staff/{이메일}), 비밀번호: 예전 공용 계정(staff/_off 가 없을 때만) */
const role = () => {
  const u = user(); if (!u) return null;
  if (google()) { const d = F.docs.get(STAFF + u.email); if (!d) return null; const all = d.all === true, depts = all ? [] : d.depts || []; return all || depts.length ? { all, depts, admin: all && d.admin === true } : null; }
  const r = ROLES[u.email]; if (r && F.docs.has(STAFF + (r.off || '_off'))) return null; return r ? { all: !!r.all, depts: r.depts || [], admin: !!r.all && !F.docs.has(STAFF + '_lock') } : null;   // 구글 관리자가 두 분이 되면(staff/_lock) 공용 계정은 승인하지 못한다
};
const denied = () => { const e = new Error('Missing or insufficient permissions.'); e.code = 'permission-denied'; return e; };
const parent = p => p.split('/').slice(0, -1).join('/'), idOf = p => p.split('/').pop();
/* 문서 하나: op = get | create | update | delete,  old = 지금 문서, neu = 새 문서 */
function allow(path, op, old, neu) {
  if (F.deny) return false;
  const u = user(), r = role(), own = !!u && google() && idOf(path) === u.email;
  if (path.startsWith(STAFF)) return op === 'get' ? !!(r && r.admin) || own || (idOf(path) === '_lock' && !!(r && r.all)) || (idOf(path) === '_off' && !!u && !google() && u.email === 'bible@centralbible.net') || (idOf(path) === '_offedu' && !!u && !google() && u.email === 'edu@centralbible.net') : !!(r && r.admin);   // _off: 공용 계정이 닫혔는지 지켜본다
  if (path.startsWith(LOG)) {
    if (op === 'get' || op === 'delete') return !!(r && r.admin);   // 관리자만 읽고 지운다(기록 초기화)
    if (op !== 'create' || !r || !(r.all || r.depts.length)) return false;
    const d = neu || {}; return Object.keys(d).every(k => ['who', 'name', 'act', 'n', 'at', 'ym'].includes(k)) && d.who === u.email && typeof d.name === 'string' && d.name.length <= 60 && typeof d.act === 'string' && d.act.length <= 40
      && Number.isInteger(d.n) && d.n >= 0 && typeof d.at === 'string' && d.at.length <= 40 && typeof d.ym === 'string' && d.ym.length === 7;
  }
  if (path.startsWith(ASK)) {
    if (op === 'get') return !!(r && r.admin) || own;
    if (op === 'delete') return !!(r && r.admin) || own;
    if (op === 'create') return own && !F.docs.has(STAFF + u.email) && Object.keys(neu || {}).every(k => k === 'name' || k === 'at') && typeof neu.name === 'string' && neu.name.length <= 60 && typeof neu.at === 'string';
    return false;
  }
  if (!r) return false;
  if (path === 'member/main') return op === 'get' || !!r.all;
  const m = /^member\/main\/(people|houses|visits|photos)\/[^/]+$/.exec(path); if (!m) return false;
  if (r.all) return true;
  const col = m[1], mine = d => !!d && (col === 'houses' ? (d.depts || []).some(x => r.depts.includes(x)) : r.depts.includes(d.dept));
  if (col === 'visits') return false;
  if (op === 'create') return mine(neu);
  if (op === 'delete') return col === 'photos' && mine(old);
  return mine(old);   // get · update
}
/* 목록: "규칙은 거르개가 아니다" — 물음의 조건만으로 모든 결과가 허락되는 것이어야 한다 */
function allowList(q) {
  if (F.deny) return false;
  const r = role();
  if (q.path === 'member/main/staff' || q.path === 'member/main/ask') return !!(r && r.admin) && !q.where;
  if (q.path === 'member/main/log') return !!(r && r.admin);
  if (!r) return false;
  const m = /^member\/main\/(people|houses|visits|photos)$/.exec(q.path); if (!m) return false;
  if (r.all) return true;
  const col = m[1], w = q.where; F.lists = (F.lists || []).concat([[col, [q.where, ...(q.more || [])].filter(Boolean)]]); if (!w || col === 'visits') return false;
  F.asked = (F.asked || []).concat([col + ':' + w[2]]);
  return col === 'houses' ? w[0] === 'depts' && w[1] === 'array-contains' && r.depts.includes(w[2]) : w[0] === 'dept' && w[1] === '==' && r.depts.includes(w[2]);
}
const hit = (q, d) => (q.more || []).every(w => d[w[0]] === w[2]) && hit1(q, d), hit1 = (q, d) => !q.where || (q.where[1] === '==' ? d[q.where[0]] === q.where[2] : (d[q.where[0]] || []).includes(q.where[2]));
const docSnap = path => ({ id: idOf(path), exists: () => F.docs.has(path), data: () => (F.docs.has(path) ? clone(F.docs.get(path)) : undefined) });
function notify(paths) {
  F.ls.forEach(l => {
    if (l.ref.type === 'doc') { if (paths.includes(l.ref.path)) { if (F.docs.has(l.ref.path)) F.served.add(l.ref.path); l.next(docSnap(l.ref.path)); } return; }
    const ch = [];
    paths.filter(p => parent(p) === l.ref.path).forEach(p => {
      const was = l.seen.has(p), now = F.docs.has(p) && hit(l.ref, F.docs.get(p));
      if (now) { l.seen.add(p); F.served.add(p); ch.push({ type: was ? 'modified' : 'added', doc: { id: idOf(p), data: () => clone(F.docs.get(p)) } }); }
      else if (was) { l.seen.delete(p); ch.push({ type: 'removed', doc: { id: idOf(p), data: () => ({}) } }); }
    });
    if (ch.length) l.next({ docChanges: () => ch });
  });
}
function apply(ops) {   // ops: [경로, 문서(null = 지움)]
  ops.forEach(([path, d]) => { if (d) F.docs.set(path, clone(d)); else F.docs.delete(path); }); save();
  const paths = ops.map(o => o[0]); setTimeout(() => notify(paths), 0);   // 진짜처럼: 듣는 쪽에는 조금 뒤에 알린다
}
export function getFirestore(app) { return { app }; }
export function doc(db, ...seg) { return { type: 'doc', path: seg.join('/') }; }
export function collection(db, ...seg) { return { type: 'col', path: seg.join('/') }; }
export function where(field, op, value) { return [field, op, value]; }
export function query(col, ...ws) { return { type: 'col', path: col.path, where: ws[0], more: ws.slice(1) }; }
export function onSnapshot(ref, next, err) {
  const l = { ref, next, seen: new Set() }; let off = false;
  setTimeout(() => {
    if (off) return;
    if (ref.type === 'doc') { if (!allow(ref.path, 'get', F.docs.get(ref.path))) return err(denied()); F.ls.add(l); if (F.docs.has(ref.path)) F.served.add(ref.path); return next(docSnap(ref.path)); }
    if (!allowList(ref)) return err(denied());
    F.ls.add(l);
    const kids = [...F.docs.keys()].filter(p => parent(p) === ref.path && hit(ref, F.docs.get(p))); kids.forEach(p => { l.seen.add(p); F.served.add(p); });
    next({ docChanges: () => kids.map(p => ({ type: 'added', doc: { id: idOf(p), data: () => clone(F.docs.get(p)) } })) });
  }, 15);
  return () => { off = true; F.ls.delete(l); };
}
const plain = v => !!v && typeof v === 'object' && !Array.isArray(v), deep = (a, b) => { const o = Object.assign({}, a); for (const k in b) o[k] = plain(b[k]) && plain(o[k]) ? deep(o[k], b[k]) : b[k]; return o; };   // merge는 진짜 서버처럼 안쪽 칸까지 덧쓴다
const DEL = { __del: 1 }, patch = (a, d) => { const o = Object.assign({}, a); for (const k in d) if (d[k] && d[k].__del) delete o[k]; else o[k] = clone(d[k]); return o; }, gone = () => { const e = new Error('No document to update'); e.code = 'not-found'; return e; };   // update: 적은 칸만 통째로 바꾼다. 없는 문서면 거절
export const deleteField = () => DEL;
export function writeBatch() {
  const ops = [];
  return {
    set(ref, data, opt) { ops.push([ref.path, data, !!(opt && opt.merge)]); }, update(ref, d) { ops.push([ref.path, d, 'up']); }, delete(ref) { ops.push([ref.path, null]); },
    commit() {   // 진짜처럼: 내 화면에는 먼저 반영되고, 서버가 거절하면 조금 뒤 원래대로 되돌아온다
      F.batches++; if (ops.some(([p, , m]) => m === 'up' && !F.docs.has(p))) return new Promise((_, rej) => setTimeout(() => rej(gone()), 30));
      const before = ops.map(([p]) => [p, F.docs.has(p) ? clone(F.docs.get(p)) : null]);
      const todo = ops.map(([p, d, merge]) => [p, merge === 'up' ? patch(F.docs.get(p), d) : d && merge ? deep(F.docs.get(p) || {}, d) : d]);
      const ok = todo.every(([p, d]) => { const old = F.docs.get(p); return allow(p, d ? (old ? 'update' : 'create') : 'delete', old, d); });
      apply(todo);
      if (!ok) return new Promise((_, rej) => setTimeout(() => { apply(before); rej(denied()); }, 30));
      F.writes += ops.length; return new Promise(r => setTimeout(r, 10));
    },
  };
}
export async function runTransaction(db, fn) {   // 읽은 뒤 바뀌었으면 다시 — 진짜처럼
  for (let i = 0; i < 5; i++) { const seen = new Map(), w = []; const ret = await fn({ get: async ref => { if (F.docs.has(ref.path) ? !allow(ref.path, 'get', F.docs.get(ref.path)) : !allow(ref.path, 'get', null)) throw denied(); seen.set(ref.path, JSON.stringify(F.docs.get(ref.path))); return docSnap(ref.path); }, set: (ref, d, o) => { w.push([ref.path, o && o.merge ? deep(F.docs.get(ref.path) || {}, d) : d]); }, update: (ref, d) => { if (!F.docs.has(ref.path)) throw gone(); w.push([ref.path, patch(F.docs.get(ref.path), d)]); }, delete: ref => { w.push([ref.path, null]); } });
    await new Promise(r => setTimeout(r, 8)); if ([...seen].some(([p, j]) => JSON.stringify(F.docs.get(p)) !== j)) continue;
    if (!w.every(([p, d]) => allow(p, d ? (F.docs.has(p) ? 'update' : 'create') : 'delete', F.docs.get(p), d))) throw denied(); if (F.failTx && F.failTx(w.map(x => x[0]))) throw denied(); apply(w); F.writes += w.length; return ret; }
  throw new Error('contention');
}
export async function setDoc(ref, data, opt) { const old = F.docs.get(ref.path); if (opt && opt.merge) data = deep(old || {}, data); if (!allow(ref.path, old ? 'update' : 'create', old, data)) throw denied(); apply([[ref.path, data]]); F.writes++; }
export async function deleteDoc(ref) { if (!allow(ref.path, 'delete', F.docs.get(ref.path))) throw denied(); apply([[ref.path, null]]); F.writes++; }
export async function getDoc(ref) { if (!allow(ref.path, 'get', F.docs.get(ref.path))) throw denied(); if (F.docs.has(ref.path)) F.served.add(ref.path); return docSnap(ref.path); }
export async function getDocs(ref) {
  if (!allowList(ref)) throw denied();
  const kids = [...F.docs.keys()].filter(p => parent(p) === ref.path && hit(ref, F.docs.get(p))).map(p => { F.served.add(p); return { id: idOf(p), data: () => clone(F.docs.get(p)) }; });
  return { docs: kids, forEach: fn => kids.forEach(fn) };
}
// 시험에서 "다른 사람이 고친 것"을 흉내 낼 때 쓴다
F.remoteSet = (path, data) => apply([[path, data]]);
F.remoteDel = path => apply([[path, null]]);
F.get = path => (F.docs.has(path) ? clone(F.docs.get(path)) : null);
F.paths = prefix => [...F.docs.keys()].filter(p => p.startsWith(prefix));
