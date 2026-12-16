// Firebase 프로젝트 설정 (공개되어도 되는 식별자. 접근 통제는 로그인 + Firestore 보안 규칙이 담당)
window.CBCS_FIREBASE = {
  apiKey: "AIzaSyDVBdHThwjvyxiUhmI6RVLAw3WJfwsG_pM",
  authDomain: "cbcs-ec627.firebaseapp.com",
  projectId: "cbcs-ec627",
  storageBucket: "cbcs-ec627.firebasestorage.app",
  messagingSenderId: "878740501675",
  appId: "1:878740501675:web:40f14cd2b0612f991db3ee"
};
// 교적부 공용 계정. Firebase Authentication에 이 이메일로 사용자를 하나 만들면, 그 비밀번호가 곧 "교적부 비밀번호"가 된다.
// 실제로 메일을 받는 주소일 필요는 없지만, 반드시 교회가 가진 도메인의 주소를 쓴다(남이 가질 수 있는 도메인을 쓰면 비밀번호 재설정 메일로 계정을 빼앗길 수 있다).
// 이 값을 바꾸면 firestore.rules의 isGyojeok()에 적힌 주소도 똑같이 바꾼다.
window.CBCS_LOGIN_EMAIL = "gyojeok@centralbible.net";
window.CBCS_CHURCH = "중앙성서교회";

// ── 아래는 교육부 수첩(planner/)만 쓰는 예전 설정. 수첩을 정리할 때 함께 지운다 ──
window.CBCS_EMAIL_DOMAIN = "cbcs.app";
window.CBCS_ACCOUNTS = { kinder: "kid", elem: "youth", youth: "teen", young: "flame", committee: "minist" };
window.CBCS_DEPT_NAMES = { kinder: "영유치부", elem: "초등부", youth: "중고등부", young: "청년부" };
window.CBCS_HIDDEN_DEPTS = ["kinder", "elem", "youth"];
window.CBCS_YEAR = 2026;
