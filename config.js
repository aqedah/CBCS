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
// 아래는 구글로 옮기는 동안만 쓰는 예전 공용 계정: 로그인 화면에 적는 ID → Firebase Authentication의 사용자(이메일).
//   all: true   장년부까지 전부 보는 계정(공용 계정을 닫기 전까지는 사용자 승인도 할 수 있다 — 처음 관리자를 승인하려고)
//   dept: '…'   그 부서(소속) 사람만 보는 계정.  부서 이름은 교적부의 "소속" 이름과 글자까지 같아야 한다.
// 설정 → 사용자 승인의 "공용 계정 닫기"를 누르면 서버가 이 계정들을 받지 않는다. 그 뒤 Firebase 콘솔에서 계정을 지우고, 이 목록도 비워도 된다.
// 여기를 바꾸면 firestore.rules의 주소도 똑같이 바꾼다. 반드시 교회가 가진 도메인(centralbible.net)의 주소를 쓴다.
window.CBCS_LOGINS = {
  bible:   { email: "bible@centralbible.net",   all: true },
  kid:     { email: "kid@centralbible.net",     dept: "영유치부" },
  youth:   { email: "youth@centralbible.net",   dept: "초등부" },
  teen:    { email: "teen@centralbible.net",    dept: "중고등부" },
  flame:   { email: "flame@centralbible.net",   dept: "청년부" },
};
window.CBCS_CHURCH = "중앙성서교회";

// ── 아래는 교육부 수첩(planner/)만 쓰던 예전 설정. 예전 계정(…@cbcs.app)을 지워서 수첩은 지금 로그인할 수 없다. 수첩을 정리할 때 함께 지운다 ──
window.CBCS_EMAIL_DOMAIN = "cbcs.app";
window.CBCS_ACCOUNTS = { kinder: "kid", elem: "youth", youth: "teen", young: "flame", committee: "minist" };
window.CBCS_DEPT_NAMES = { kinder: "영유치부", elem: "초등부", youth: "중고등부", young: "청년부" };
window.CBCS_HIDDEN_DEPTS = ["kinder", "elem", "youth"];
window.CBCS_YEAR = 2026;
