// firestore.rules를 진짜 규칙 엔진(Firestore 에뮬레이터)으로 시험한다. 가상 자료(example.com · 가상 이름)만 쓰고 실제 서버에는 닿지 않는다.
// 돌리기: cd tests/rules && npm install --legacy-peer-deps && npm test
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { readFileSync } from 'fs';
import { doc, getDoc, setDoc, deleteDoc, collection, query, where, getDocs } from 'firebase/firestore';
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
await t('두부서 사진', getDoc(doc(two, R + 'photos/p1')), true);
await t('두부서 사진 목록', getDocs(query(collection(two, R + 'photos'), where('dept', '==', '초등부'))), true);
await t('두부서 목록 읽기', getDoc(doc(two, 'member/main')), true);
await t('두부서 목록 고치기', setDoc(doc(two, 'member/main'), { lists: {} }), false);
await t('두부서 승인 명단', getDocs(collection(two, R + 'staff')), false);
await t('두부서 자기 줄', getDoc(doc(two, R + 'staff/two@example.com')), true);
await t('두부서 자기 범위 넓히기', setDoc(doc(two, R + 'staff/two@example.com'), { all: true }), false);
await t('두부서 예전 학생 명단', getDoc(doc(two, 'depts/kinder/students/s1')), false);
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
// 공용 계정 닫기
await t('관리자 공용 계정 닫기', setDoc(doc(boss, R + 'staff/_off'), { by: '관리', at: 'now' }), true);
await t('닫은 뒤 bible', getDocs(collection(bible, R + 'people')), false);
await t('닫은 뒤 bible 목록', getDoc(doc(bible, 'member/main')), false);
await t('닫은 뒤 bible 승인 명단', getDocs(collection(bible, R + 'staff')), false);
await t('닫은 뒤 bible 심방', getDoc(doc(bible, R + 'visits/h1')), false);
await t('닫은 뒤 구글 관리자', getDocs(collection(boss, R + 'people')), true);
await t('닫은 뒤 두부서', people(two, '초등부'), true);
console.log(`rules: ${pass} passed, ${fail} failed`);
await env.cleanup();
process.exit(fail ? 1 : 0);
