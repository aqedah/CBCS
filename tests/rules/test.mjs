// firestore.rules를 진짜 규칙 엔진(Firestore 에뮬레이터)으로 시험한다. 가상 자료(example.com · 가상 이름)만 쓰고 실제 서버에는 닿지 않는다.
// 돌리기: cd tests/rules && npm install --legacy-peer-deps && npm test
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { readFileSync } from 'fs';
import { doc, getDoc, setDoc, deleteDoc, collection, query, where, getDocs, updateDoc, runTransaction, deleteField } from 'firebase/firestore';
const env = await initializeTestEnvironment({ projectId: 'demo-cbcs', firestore: { rules: readFileSync(process.argv[2], 'utf8'), host: '127.0.0.1', port: 8089 } });
const R = 'member/main/';
let pass = 0, fail = 0;
const t = async (name, p, ok) => { try { await (ok ? assertSucceeds(p) : assertFails(p)); pass++; } catch (e) { fail++; console.log('FAIL', name, e.message.slice(0, 160)); } };
const seed = async (fn) => env.withSecurityRulesDisabled(async c => fn(c.firestore()));
await seed(async db => {
  await setDoc(doc(db, 'member/main'), { lists: {} });
  await setDoc(doc(db, R + 'people/p1'), { name: '가상초등', dept: '초등부' });
  await setDoc(doc(db, R + 'people/p2'), { name: '가상중고', dept: '중고등부' });
  await setDoc(doc(db, R + 'people/p3'), { name: '가상장년', dept: '장년부' });
  await setDoc(doc(db, R + 'people/p4'), { name: '가상청년', dept: '청년부' });
  await setDoc(doc(db, R + 'houses/h1'), { depts: ['장년부', '중고등부'] });
  await setDoc(doc(db, R + 'houses/h2'), { depts: ['장년부'] });
  await setDoc(doc(db, R + 'houses/h3'), { depts: ['초등부'] });
  await setDoc(doc(db, R + 'visits/h1'), { items: [] });
  await setDoc(doc(db, R + 'photos/p1'), { dept: '초등부', data: 'x' });
  await setDoc(doc(db, R + 'photos/scan~pg1'), { dept: '', k: 'scan', data: 'x' });
  await setDoc(doc(db, R + 'visits/scan~p1'), { scan: [{ k: 'pg1', r: 0 }] });
  await setDoc(doc(db, R + 'staff/two@example.com'), { name: '두부서', all: false, depts: ['초등부', '중고등부'] });
  await setDoc(doc(db, R + 'staff/all@example.com'), { name: '전체', all: true });
  await setDoc(doc(db, R + 'staff/boss@example.com'), { name: '관리', all: true, admin: true });
  await setDoc(doc(db, R + 'staff/fake@example.com'), { name: '부서인데관리', all: false, depts: ['청년부'], admin: true });
});
const g = (email, verified = true) => env.authenticatedContext('u-' + email, { email, email_verified: verified, firebase: { sign_in_provider: 'google.com' } }).firestore();
const pw = (email) => env.authenticatedContext('p-' + email, { email, email_verified: false, firebase: { sign_in_provider: 'password' } }).firestore();
const people = (db, d) => getDocs(query(collection(db, R + 'people'), where('dept', '==', d)));
const houses = (db, d) => getDocs(query(collection(db, R + 'houses'), where('depts', 'array-contains', d)));

// 공용 계정 bible(닫기 전). 부서 공용 계정(kid · teen …)은 없앴다 — 그 주소로 비밀번호 계정을 새로 만들어도 아무것도 못 읽어야 한다
const bible = pw('bible@centralbible.net'), kid = pw('kid@centralbible.net'), teen = pw('teen@centralbible.net');
await t('bible 사람 전체', getDocs(collection(bible, R + 'people')), true);
await t('bible 심방', getDoc(doc(bible, R + 'visits/h1')), true);
await t('bible 승인 명단', getDocs(collection(bible, R + 'staff')), true);
await t('bible 승인 명단 쓰기', setDoc(doc(bible, R + 'staff/new@example.com'), { name: '새', all: true }), true);
await t('없앤 teen 주소: 중고등부 사람', people(teen, '중고등부'), false);
await t('없앤 teen 주소: 다른 부서', people(teen, '초등부'), false);
await t('없앤 teen 주소: 전체 사람', getDocs(collection(teen, R + 'people')), false);
await t('없앤 teen 주소: 중고등부 집', houses(teen, '중고등부'), false);
await t('없앤 kid 주소: 영유치부 집', houses(kid, '영유치부'), false);
await t('없앤 kid 주소: 고르는 목록', getDoc(doc(kid, 'member/main')), false);
await t('없앤 teen 주소: 승인 명단', getDocs(collection(teen, R + 'staff')), false);
await t('bible 주소인데 구글 계정(같은 주소의 구글)', getDocs(collection(g('bible@centralbible.net'), R + 'people')), false);
// 공용 계정 edu(교육부 네 부서만 — 2026-12-31)
const edu = pw('edu@centralbible.net');
for (const d of ['영유치부', '초등부', '중고등부', '청년부']) { await t('edu ' + d + ' 사람', people(edu, d), true); await t('edu ' + d + ' 집', houses(edu, d), true); }
await t('edu 장년부 사람', people(edu, '장년부'), false);
await t('edu 사람 전체', getDocs(collection(edu, R + 'people')), false);
await t('edu 장년만 있는 집', getDoc(doc(edu, R + 'houses/h2')), false);
await t('edu 심방', getDoc(doc(edu, R + 'visits/h1')), false);
await t('edu 자기 부서 사진', getDoc(doc(edu, R + 'photos/p1')), true);
await t('edu 실물 카드', getDoc(doc(edu, R + 'photos/scan~pg1')), false);
await t('edu 고르는 목록 읽기', getDoc(doc(edu, 'member/main')), true);
await t('edu 고르는 목록 고치기', setDoc(doc(edu, 'member/main'), { lists: {} }), false);
await t('edu 초등부 고치기', updateDoc(doc(edu, R + 'people/p1'), { school: '가상초' }), true);
await t('edu 장년 고치기', updateDoc(doc(edu, R + 'people/p3'), { school: 'x' }), false);
await t('edu 장년으로 새로 만들기', setDoc(doc(edu, R + 'people/px'), { name: 'x', dept: '장년부' }), false);
await t('edu 지우기', deleteDoc(doc(edu, R + 'people/p1')), false);
await t('edu 승인 명단', getDocs(collection(edu, R + 'staff')), false);
await t('edu 스스로 승인', setDoc(doc(edu, R + 'staff/me@example.com'), { all: true }), false);
await t('edu 닫힘 표시 읽기', getDoc(doc(edu, R + 'staff/_offedu')), true);
await t('edu 닫힘 표시 쓰기', setDoc(doc(edu, R + 'staff/_offedu'), { by: 'x' }), false);
await t('edu 주소인데 구글 계정', people(g('edu@centralbible.net'), '초등부'), false);
await t('관리자가 edu 닫기', setDoc(doc(g('boss@example.com'), R + 'staff/_offedu'), { by: '관리', at: 'x' }), true);
await t('닫은 뒤 edu 초등부', people(edu, '초등부'), false);
await t('닫아도 bible은 그대로', getDocs(collection(bible, R + 'people')), true);
await t('관리자가 edu 다시 열기', deleteDoc(doc(g('boss@example.com'), R + 'staff/_offedu')), true);
await t('다시 연 뒤 edu 초등부', people(edu, '초등부'), true);
await t('비밀번호로 만든 다른 주소', getDoc(doc(pw('stranger@centralbible.net'), R + 'people/p1')), false);
// 구글: 승인 안 됨
const nobody = g('nobody@example.com');
await t('미승인 자기 줄 읽기(없음)', getDoc(doc(nobody, R + 'staff/nobody@example.com')), true);
await t('미승인 남의 줄 읽기', getDoc(doc(nobody, R + 'staff/two@example.com')), false);
await t('미승인 사람 읽기', getDoc(doc(nobody, R + 'people/p1')), false);
await t('미승인 목록', getDoc(doc(nobody, 'member/main')), false);
await t('미승인 요청', setDoc(doc(nobody, R + 'ask/nobody@example.com'), { name: '아무개', at: '2026-12-18T01:00:00.000Z' }), true);
await t('미승인 자기 요청 읽기', getDoc(doc(nobody, R + 'ask/nobody@example.com')), true);
await t('미승인 요청 고치기', setDoc(doc(nobody, R + 'ask/nobody@example.com'), { name: '바꿈', at: 'x' }), false);
await t('미승인 요청 목록', getDocs(collection(nobody, R + 'ask')), false);
await t('미승인 남 이름으로 요청', setDoc(doc(nobody, R + 'ask/other@example.com'), { name: 'x', at: 'y' }), false);
await t('미승인 요청에 다른 칸', setDoc(doc(g('n2@example.com'), R + 'ask/n2@example.com'), { name: 'x', at: 'y', all: true }), false);
await t('미승인 긴 이름', setDoc(doc(g('n3@example.com'), R + 'ask/n3@example.com'), { name: 'x'.repeat(61), at: 'y' }), false);
await t('미승인 스스로 승인', setDoc(doc(nobody, R + 'staff/nobody@example.com'), { all: true, admin: true }), false);
await t('확인 안 된 이메일', getDoc(doc(g('two@example.com', false), R + 'people/p1')), false);
await t('승인된 이메일인데 비밀번호 계정', getDoc(doc(pw('two@example.com'), R + 'people/p1')), false);
// 구글: 두 부서
const two = g('two@example.com');
await t('두부서 초등부 사람', people(two, '초등부'), true);
await t('두부서 중고등부 사람', people(two, '중고등부'), true);
await t('두부서 청년부 사람', people(two, '청년부'), false);
await t('두부서 장년 한 명', getDoc(doc(two, R + 'people/p3')), false);
await t('두부서 중고등 한 명', getDoc(doc(two, R + 'people/p2')), true);
await t('두부서 초등부 집', houses(two, '초등부'), true);
await t('두부서 중고등부 집(둘째 부서)', houses(two, '중고등부'), true);
await t('두부서 장년 집', getDoc(doc(two, R + 'houses/h2')), false);
await t('두부서 섞인 집', getDoc(doc(two, R + 'houses/h1')), true);
await t('두부서 새 사람(중고등부)', setDoc(doc(two, R + 'people/n1'), { dept: '중고등부' }), true);
await t('두부서 새 사람(장년부)', setDoc(doc(two, R + 'people/n2'), { dept: '장년부' }), false);
await t('두부서 사람 지우기', deleteDoc(doc(two, R + 'people/p1')), false);
await t('두부서 심방', getDoc(doc(two, R + 'visits/h1')), false);
// 실물 카드(30차 869): 부서만 보는 분은 그림도 쪽 목록도 읽거나 덮거나 지울 수 없다
for (const [n, r] of [['그림', 'photos/scan~pg1'], ['쪽 목록', 'visits/scan~p1']]) {
  await t('두부서 스캔 ' + n + ' 읽기', getDoc(doc(two, R + r)), false);
  await t('두부서 스캔 ' + n + ' 덮기', setDoc(doc(two, R + r), { dept: '초등부', scan: [] }), false);
  await t('두부서 스캔 ' + n + ' 고치기', updateDoc(doc(two, R + r), { dept: '초등부' }), false);
  await t('두부서 스캔 ' + n + ' 지우기', deleteDoc(doc(two, R + r)), false);
}
await t('두부서 스캔 새로 넣기', setDoc(doc(two, R + 'photos/scan~pg2'), { dept: '', k: 'scan', data: 'x' }), false);
await t('두부서 스캔 목록 묻기', getDocs(query(collection(two, R + 'photos'), where('dept', '==', ''))), false);
// 한 묶음으로 저장하기(31차 906 · 928): 바뀐 칸만, 가정 요약과 편성은 읽고 나서
await t('두부서 편성 · 사람 · 가정 한 묶음', runTransaction(two, async x => { const h = await x.get(doc(two, R + 'houses/h3')); await x.get(doc(two, R + 'photos/att~x')); x.update(doc(two, R + 'people/p1'), { group: '1반', plan: deleteField() }); x.update(doc(two, R + 'houses/h3'), { depts: h.data().depts, fam: [] }); }), false);   // 없는 문서를 읽으면 막힌다 → 앱은 빈 문서부터 둔다
await t('두부서 편성 문서 먼저', setDoc(doc(two, R + 'photos/rep~cls|초등부'), { bk: 1, k: 'rep', dept: '초등부' }, { merge: true }), true);
await t('두부서 편성 한 묶음', runTransaction(two, async x => { const h = await x.get(doc(two, R + 'houses/h3')); await x.get(doc(two, R + 'photos/rep~cls|초등부')); x.update(doc(two, R + 'people/p1'), { group: '1반', plan: deleteField() }); x.update(doc(two, R + 'houses/h3'), { depts: h.data().depts, fam: [] }); x.set(doc(two, R + 'photos/rep~cls|초등부'), { bk: 1, k: 'rep', dept: '초등부', json: '{}' }); }), true);
await t('두부서 지워진 사람 고치기', updateDoc(doc(two, R + 'people/none'), { group: '1반' }), false);
const allG = g('all@example.com');
await t('전체 스캔 목록 · 사람 한 묶음', runTransaction(allG, async x => { await x.get(doc(allG, R + 'visits/scan~p1')); await x.get(doc(allG, R + 'visits/scan~p3')); x.update(doc(allG, R + 'people/p1'), { scan: deleteField() }); x.set(doc(allG, R + 'visits/scan~p3'), { scan: [] }); }), true);
await t('두부서 사진', getDoc(doc(two, R + 'photos/p1')), true);
await setDoc(doc(two, R + 'photos/att~초등부~2026-12-20'), { bk: 1, k: 'att', dept: '초등부', date: '2026-12-20', m: { p1: 1 } }, { merge: true });
await t('두부서 출석부 덧쓰기', setDoc(doc(two, R + 'photos/att~초등부~2026-12-20'), { bk: 1, dept: '초등부', m: { p1: null } }, { merge: true }), true);
await t('두부서 출석부 · 보고서 목록', getDocs(query(collection(two, R + 'photos'), where('dept', '==', '초등부'), where('bk', '==', 1))), true);
await t('두부서 다른 부서 보고서 목록', getDocs(query(collection(two, R + 'photos'), where('dept', '==', '청년부'), where('bk', '==', 1))), false);
await t('두부서 부서를 가리지 않은 출석부 목록', getDocs(query(collection(two, R + 'photos'), where('bk', '==', 1))), false);
await t('두부서 다른 부서 보고서 쓰기', setDoc(doc(two, R + 'photos/rep~x'), { bk: 1, k: 'rep', dept: '청년부', json: '{}' }), false);
await t('두부서 자기 부서 보고서 지우기', deleteDoc(doc(two, R + 'photos/att~초등부~2026-12-20')), true);
await t('두부서 사진 목록', getDocs(query(collection(two, R + 'photos'), where('dept', '==', '초등부'))), true);
await t('두부서 목록 읽기', getDoc(doc(two, 'member/main')), true);
await t('두부서 목록 고치기', setDoc(doc(two, 'member/main'), { lists: {} }), false);
await t('두부서 승인 명단', getDocs(collection(two, R + 'staff')), false);
await t('두부서 자기 줄', getDoc(doc(two, R + 'staff/two@example.com')), true);
await t('두부서 자기 범위 넓히기', setDoc(doc(two, R + 'staff/two@example.com'), { all: true }), false);
await t('두부서 예전 학생 명단', getDoc(doc(two, 'depts/kinder/students/s1')), false);
// 예전 교육부 명단(depts/…)은 아무도 읽지 못한다 — 서버에서 바로 가져오기를 뺐다(2026-12-18)
await t('관리자 예전 학생 명단', getDoc(doc(g('boss@example.com'), 'depts/kinder/students/s1')), false);
await t('관리자 예전 학생 목록', getDocs(collection(g('boss@example.com'), 'depts/kinder/students')), false);
await t('bible 예전 학생 명단', getDoc(doc(pw('bible@centralbible.net'), 'depts/kinder/students/s1')), false);
// 부서인데 admin 표시: 관리자가 아니다
const fake = g('fake@example.com');
await t('부서+admin 표시 승인 명단', getDocs(collection(fake, R + 'staff')), false);
// 구글: 전체(관리자 아님)
const all = g('all@example.com');
await t('전체 사람', getDocs(collection(all, R + 'people')), true);
await t('전체 심방', getDocs(collection(all, R + 'visits')), true);
await t('전체 지우기', deleteDoc(doc(all, R + 'people/p4')), true);
await t('전체 승인 명단', getDocs(collection(all, R + 'staff')), false);
await t('전체 요청 목록', getDocs(collection(all, R + 'ask')), false);
// 구글: 관리자
const boss = g('boss@example.com');
await t('관리자 승인 명단', getDocs(collection(boss, R + 'staff')), true);
await t('관리자 요청 목록', getDocs(collection(boss, R + 'ask')), true);
await t('관리자 승인', setDoc(doc(boss, R + 'staff/nobody@example.com'), { name: '아무개', all: false, depts: ['청년부'] }), true);
await t('관리자 요청 지우기', deleteDoc(doc(boss, R + 'ask/nobody@example.com')), true);
await t('승인된 뒤 청년부 사람', people(g('nobody@example.com'), '청년부'), true);
await t('승인된 뒤 요청(이미 승인)', setDoc(doc(g('nobody@example.com'), R + 'ask/nobody@example.com'), { name: 'x', at: 'y' }), false);
await t('관리자 승인 지우기', deleteDoc(doc(boss, R + 'staff/nobody@example.com')), true);
await t('지운 뒤 청년부 사람', people(g('nobody@example.com'), '청년부'), false);
await t('지운 뒤 자기 줄(없음)', getDoc(doc(g('nobody@example.com'), R + 'staff/nobody@example.com')), true);
// 기록: 자기 이름으로 새로 쓰기만, 관리자만 읽는다
const ym = '2026-12', L = (who, more) => Object.assign({ who, name: '가상', act: '백업 받기', n: 3, at: '2026-12-18T05:00:00.000Z', ym }, more || {});
await t('전체 기록 쓰기(자기 이름)', setDoc(doc(all, R + 'log/l1'), L('all@example.com')), true);
await t('두부서 기록 쓰기(자기 이름)', setDoc(doc(two, R + 'log/l2'), L('two@example.com')), true);
await t('bible 기록 쓰기', setDoc(doc(bible, R + 'log/l3'), L('bible@centralbible.net')), true);
await t('남의 이름으로 기록', setDoc(doc(all, R + 'log/l4'), L('boss@example.com')), false);
await t('기록에 다른 칸', setDoc(doc(all, R + 'log/l5'), L('all@example.com', { extra: 1 })), false);
await t('기록의 몇 명이 글자', setDoc(doc(all, R + 'log/l6'), L('all@example.com', { n: '3' })), false);
await t('기록의 달 꼴', setDoc(doc(all, R + 'log/l7'), L('all@example.com', { ym: '2026-12-18' })), false);
await t('미승인 기록 쓰기', setDoc(doc(g('nobody@example.com'), R + 'log/l8'), L('nobody@example.com')), false);
await t('기록 고치기', setDoc(doc(all, R + 'log/l1'), L('all@example.com', { act: '고침' })), false);
await t('관리자가 아닌 분의 기록 지우기', deleteDoc(doc(all, R + 'log/l1')), false);
await t('두부서 기록 지우기', deleteDoc(doc(two, R + 'log/l2')), false);
await t('관리자 기록 지우기(기록 초기화)', deleteDoc(doc(boss, R + 'log/l3')), true);
await t('관리자 기록 읽기', getDocs(query(collection(boss, R + 'log'), where('ym', '==', ym))), true);
await t('전체(관리자 아님) 기록 읽기', getDocs(query(collection(all, R + 'log'), where('ym', '==', ym))), false);
await t('두부서 기록 읽기', getDoc(doc(two, R + 'log/l2')), false);
// 구글 관리자가 두 분이 되면(staff/_lock) bible은 승인하지 못한다 — 자료는 그대로 본다
await t('bible _lock 전 요청 목록', getDocs(collection(bible, R + 'ask')), true);
await t('관리자 _lock 남기기', setDoc(doc(boss, R + 'staff/_lock'), { by: '관리', at: 'now' }), true);
await t('bible _lock 읽기', getDoc(doc(bible, R + 'staff/_lock')), true);
await t('전체(구글) _lock 읽기', getDoc(doc(all, R + 'staff/_lock')), true);
await t('두부서 _lock 읽기', getDoc(doc(two, R + 'staff/_lock')), false);
await t('_lock 뒤 bible 승인 명단', getDocs(collection(bible, R + 'staff')), false);
await t('_lock 뒤 bible 승인하기', setDoc(doc(bible, R + 'staff/new2@example.com'), { name: '새', all: true, admin: true }), false);
await t('_lock 뒤 bible _lock 지우기', deleteDoc(doc(bible, R + 'staff/_lock')), false);
await t('_lock 뒤 bible 요청 목록', getDocs(collection(bible, R + 'ask')), false);
await t('_lock 뒤 bible 기록 읽기', getDocs(query(collection(bible, R + 'log'), where('ym', '==', ym))), false);
await t('_lock 뒤 bible 사람 전체', getDocs(collection(bible, R + 'people')), true);
await t('_lock 뒤 bible 심방', getDoc(doc(bible, R + 'visits/h1')), true);
await t('_lock 뒤 구글 관리자 승인', setDoc(doc(boss, R + 'staff/new3@example.com'), { name: '새', all: false, depts: ['청년부'] }), true);
// 공용 계정 닫기 — 공용 계정은 닫혔는지(_off)만 읽을 수 있다(열어 둔 창을 곧바로 비우려고). 다른 사람은 읽지 못한다
await t('닫기 전 bible _off 읽기(없음)', getDoc(doc(bible, R + 'staff/_off')), true);
await t('두부서 _off 읽기', getDoc(doc(two, R + 'staff/_off')), false);
await t('관리자 공용 계정 닫기', setDoc(doc(boss, R + 'staff/_off'), { by: '관리', at: 'now' }), true);
await t('닫은 뒤 bible _off 읽기', getDoc(doc(bible, R + 'staff/_off')), true);
await t('닫은 뒤 bible _off 지우기', deleteDoc(doc(bible, R + 'staff/_off')), false);
await t('닫은 뒤 bible 다른 승인 줄', getDoc(doc(bible, R + 'staff/boss@example.com')), false);
await t('닫은 뒤 bible', getDocs(collection(bible, R + 'people')), false);
await t('닫은 뒤 bible 목록', getDoc(doc(bible, 'member/main')), false);
await t('닫은 뒤 bible 승인 명단', getDocs(collection(bible, R + 'staff')), false);
await t('닫은 뒤 bible 심방', getDoc(doc(bible, R + 'visits/h1')), false);
await t('닫은 뒤 구글 관리자', getDocs(collection(boss, R + 'people')), true);
await t('닫은 뒤 두부서', people(two, '초등부'), true);
console.log(`rules: ${pass} passed, ${fail} failed`);
await env.cleanup();
process.exit(fail ? 1 : 0);
