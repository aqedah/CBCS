// Firebase 프로젝트 설정 (공개되어도 되는 식별자. 접근 통제는 로그인 + Firestore 보안 규칙이 담당)
window.CBCS_FIREBASE = {
  apiKey: "AIzaSyDVBdHThwjvyxiUhmI6RVLAw3WJfwsG_pM",
  authDomain: "cbcs-ec627.firebaseapp.com",
  projectId: "cbcs-ec627",
  storageBucket: "cbcs-ec627.firebasestorage.app",
  messagingSenderId: "878740501675",
  appId: "1:878740501675:web:40f14cd2b0612f991db3ee"
};
// 로그인은 구글 계정 + 관리자 승인이다. 승인 명단은 서버(Firestore의 member/main/staff)에만 있고 여기에는 적지 않는다(공개 저장소이므로).
// 공용 계정은 bible(전체)과 edu(교육부만 — 2026-12-31 교역자) 둘이다. 부서 공용 계정(kid · youth · teen · flame)은 없앴다 — 부서는 구글 계정으로 승인한다.
//   로그인 화면에 적는 ID → Firebase Authentication의 사용자(이메일).  all: true = 장년부까지 전부 보고, 사용자 승인도 한다.
// 설정 → 사용자 승인의 "공용 계정 닫기"를 누르면 서버가 bible도 받지 않는다(원할 때만).
// 여기를 바꾸면 firestore.rules의 주소도 똑같이 바꾼다. 반드시 교회가 가진 도메인(centralbible.net)의 주소를 쓴다.
window.CBCS_LOGINS = {
  bible:   { email: "bible@centralbible.net",   all: true },
  edu:     { email: "edu@centralbible.net",     label: "교육부", off: "_offedu", depts: ["영유치부", "초등부", "중고등부", "청년부"] },   // 교육부만(2026-12-31 교역자). 따로 닫고 다시 연다
};
window.CBCS_CHURCH = "중앙성서교회";

// ── 아래는 교육부 수첩(planner/)만 쓰던 예전 설정. 예전 계정(…@cbcs.app)을 지워서 수첩은 지금 로그인할 수 없다. 수첩을 정리할 때 함께 지운다 ──
window.CBCS_EMAIL_DOMAIN = "cbcs.app";
window.CBCS_ACCOUNTS = { kinder: "kid", elem: "youth", youth: "teen", young: "flame", committee: "minist" };
window.CBCS_DEPT_NAMES = { kinder: "영유치부", elem: "초등부", youth: "중고등부", young: "청년부" };
window.CBCS_HIDDEN_DEPTS = ["kinder", "elem", "youth"];
window.CBCS_YEAR = 2026;
