// 시험용 가짜 Firebase — 브라우저 안에서만 도는 흉내. 실제 서버에 닿지 않는다.
export function initializeApp(cfg, name) { return { cfg, name: name || '[DEFAULT]' }; }
