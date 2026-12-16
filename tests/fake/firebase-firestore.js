// 시험용 가짜 Firestore: 문서를 localStorage('fake-fs')에 두고, 듣는 쪽에 바뀐 것을 알려 준다. 실제 서버에 닿지 않는다.
// firestore.rules의 교적부 규칙을 그대로 흉내 낸다(전체 계정 / 부서 계정). 규칙을 바꾸면 여기도 함께 바꾼다.
const KEY = 'fake-fs', clone = o => JSON.parse(JSON.stringify(o));
const F = window.__fake || (window.__fake = { docs: new Map(Object.entries(JSON.parse(localStorage.getItem(KEY) || '{}'))), ls: new Set(), deny: false, writes: 0, batches: 0, served: new Set() });
const save = () => localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(F.docs)));
const user = () => (window.__fakeAuthState || {}).user;
const ROLES = { 'gyojeok@centralbible.net': { all: true }, 'kid@centralbible.net': { dept: '영유치부' }, 'youth@centralbible.net': { dept: '초등부' }, 'teen@centralbible.net': { dept: '중고등부' }, 'flame@centralbible.net': { dept: '청년부' } };
const role = () => { const u = user(); return (u && ROLES[u.email]) || null; };
const denied = () => { const e = new Error('Missing or insufficient permissions.'); e.code = 'permission-denied'; return e; };
const parent = p => p.split('/').slice(0, -1).join('/'), idOf = p => p.split('/').pop();
/* 문서 하나: op = get | create | update | delete,  old = 지금 문서, neu = 새 문서 */
function allow(path, op, old, neu) {
  const r = role(); if (!r || F.deny) return false;
  if (/^depts\/\w+\/students\/[^/]+$/.test(path)) return !!r.all && op === 'get';
  if (path === 'gyojeok/main') return op === 'get' || !!r.all;
  const m = /^gyojeok\/main\/(people|houses|visits|photos)\/[^/]+$/.exec(path); if (!m) return false;
  if (r.all) return true;
  const col = m[1], mine = d => !!d && (col === 'houses' ? (d.depts || []).includes(r.dept) : d.dept === r.dept);
  if (col === 'visits') return false;
  if (op === 'create') return mine(neu);
  if (op === 'delete') return col === 'photos' && mine(old);
  return mine(old);   // get · update
}
/* 목록: "규칙은 거르개가 아니다" — 물음의 조건만으로 모든 결과가 허락되는 것이어야 한다 */
function allowList(q) {
  const r = role(); if (!r || F.deny) return false;
  if (/^depts\/\w+\/students$/.test(q.path)) return !!r.all;
  const m = /^gyojeok\/main\/(people|houses|visits|photos)$/.exec(q.path); if (!m) return false;
  if (r.all) return true;
  const col = m[1], w = q.where; if (!w || col === 'visits') return false;
  return col === 'houses' ? w[0] === 'depts' && w[1] === 'array-contains' && w[2] === r.dept : w[0] === 'dept' && w[1] === '==' && w[2] === r.dept;
}
const hit = (q, d) => !q.where || (q.where[1] === '==' ? d[q.where[0]] === q.where[2] : (d[q.where[0]] || []).includes(q.where[2]));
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
export function query(col, w) { return { type: 'col', path: col.path, where: w }; }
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
export function writeBatch() {
  const ops = [];
  return {
    set(ref, data, opt) { ops.push([ref.path, data, !!(opt && opt.merge)]); }, delete(ref) { ops.push([ref.path, null]); },
    commit() {   // 진짜처럼: 내 화면에는 먼저 반영되고, 서버가 거절하면 조금 뒤 원래대로 되돌아온다
      F.batches++;
      const before = ops.map(([p]) => [p, F.docs.has(p) ? clone(F.docs.get(p)) : null]);
      const todo = ops.map(([p, d, merge]) => [p, d && merge ? Object.assign({}, F.docs.get(p) || {}, d) : d]);
      const ok = todo.every(([p, d]) => { const old = F.docs.get(p); return allow(p, d ? (old ? 'update' : 'create') : 'delete', old, d); });
      apply(todo);
      if (!ok) return new Promise((_, rej) => setTimeout(() => { apply(before); rej(denied()); }, 30));
      F.writes += ops.length; return new Promise(r => setTimeout(r, 10));
    },
  };
}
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
