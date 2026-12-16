// 시험용 가짜 Firestore: 문서를 localStorage('fake-fs')에 두고, 듣는 쪽에 바뀐 것을 알려 준다.
// 규칙 흉내: gyojeok/** 는 공용 계정만 읽고 쓰기, depts/*/students 는 공용 계정이 읽기만.
const KEY = 'fake-fs', clone = o => JSON.parse(JSON.stringify(o));
const F = window.__fake || (window.__fake = { docs: new Map(Object.entries(JSON.parse(localStorage.getItem(KEY) || '{}'))), ls: new Set(), deny: false, writes: 0 });
const save = () => localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(F.docs)));
const user = () => (window.__fakeAuthState || {}).user;
const can = (path, write) => { if (F.deny) return false; const u = user(); if (!u || u.email !== 'gyojeok@centralbible.net') return false; if (path.startsWith('gyojeok/')) return true; return !write && /^depts\/\w+(\/students(\/|$).*)?$/.test(path); };
const denied = () => { const e = new Error('Missing or insufficient permissions.'); e.code = 'permission-denied'; return e; };
const parent = p => p.split('/').slice(0, -1).join('/'), idOf = p => p.split('/').pop();
const docSnap = path => ({ id: idOf(path), exists: () => F.docs.has(path), data: () => (F.docs.has(path) ? clone(F.docs.get(path)) : undefined) });
function notify(changes) {   // changes: [[type, path]]
  F.ls.forEach(l => {
    if (l.ref.type === 'doc') { if (changes.some(c => c[1] === l.ref.path)) l.next(docSnap(l.ref.path)); return; }
    const mine = changes.filter(c => parent(c[1]) === l.ref.path); if (!mine.length) return;
    l.next({ docChanges: () => mine.map(([type, p]) => ({ type, doc: { id: idOf(p), data: () => clone(type === 'removed' ? {} : F.docs.get(p)) } })) });
  });
}
function apply(ops) { const ch = []; ops.forEach(([op, path, data]) => { if (op === 'set') { ch.push([F.docs.has(path) ? 'modified' : 'added', path]); F.docs.set(path, clone(data)); } else if (F.docs.has(path)) { F.docs.delete(path); ch.push(['removed', path]); } }); save(); setTimeout(() => notify(ch), 0); }   // 진짜처럼: 듣는 쪽에는 조금 뒤에 알린다
export function getFirestore(app) { return { app }; }
export function doc(db, ...seg) { return { type: 'doc', path: seg.join('/') }; }
export function collection(db, ...seg) { return { type: 'col', path: seg.join('/') }; }
export function onSnapshot(ref, next, err) {
  const l = { ref, next }; let off = false;
  setTimeout(() => {
    if (off) return; if (!can(ref.path + (ref.type === 'col' ? '/x' : ''), false)) return err(denied());
    F.ls.add(l);
    if (ref.type === 'doc') next(docSnap(ref.path));
    else { const kids = [...F.docs.keys()].filter(p => parent(p) === ref.path); next({ docChanges: () => kids.map(p => ({ type: 'added', doc: { id: idOf(p), data: () => clone(F.docs.get(p)) } })) }); }
  }, 15);
  return () => { off = true; F.ls.delete(l); };
}
export function writeBatch() {
  const ops = [];
  return { set(ref, data) { ops.push(['set', ref.path, data]); }, delete(ref) { ops.push(['del', ref.path]); },
    commit() {   // 진짜처럼: 내 화면에는 먼저 반영되고, 서버가 거절하면 조금 뒤 원래대로 되돌아온다
      F.batches = (F.batches || 0) + 1;
      if (ops.some(o => !can(o[1], true))) { const before = ops.map(o => [F.docs.has(o[1]) ? 'set' : 'del', o[1], F.docs.get(o[1])]); apply(ops); return new Promise((_, rej) => setTimeout(() => { apply(before); rej(denied()); }, 30)); }
      F.writes += ops.length; apply(ops); return new Promise(r => setTimeout(r, 10));
    } };
}
export async function getDocs(ref) { if (!can(ref.path + '/x', false)) throw denied(); const kids = [...F.docs.keys()].filter(p => parent(p) === ref.path).map(p => ({ id: idOf(p), data: () => clone(F.docs.get(p)) })); return { docs: kids, forEach: fn => kids.forEach(fn) }; }
// 시험에서 "다른 사람이 고친 것"을 흉내 낼 때 쓴다
F.remoteSet = (path, data) => apply([['set', path, data]]);
F.remoteDel = path => apply([['del', path]]);
F.get = path => (F.docs.has(path) ? clone(F.docs.get(path)) : null);
F.paths = prefix => [...F.docs.keys()].filter(p => p.startsWith(prefix));
