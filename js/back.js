'use strict';
/* ---------- 휴대폰의 뒤로가기 ----------
   2026-12-25 교역자: "휴대폰의 뒤로가기 버튼을 누르니까 앱이 꺼져요."
   화면 하나로 된 앱이라 브라우저에는 "앞 화면"이 없어서 첫 뒤로가기에 꺼졌다. 지나온 화면을 NAV.a에 쌓고, 그 수만큼 브라우저 기록에 자리를 만들어 둔다.
   누르면: 열린 창 · 차림표부터 닫고 → 고치던 것이 있으면 묻고 → 바로 앞 화면으로. 첫 화면(고른 카드가 없는 교적 탭)에서는 한 번 알리고, 한 번 더 누르면 닫힌다.
   · 기록의 자리(h)는 숫자일 뿐이고 무엇을 보일지는 NAV.a가 안다. "‹ 목록"처럼 화면의 단추로 되돌아가면 a만 줄고 남는 자리는 그대로 둔다(모자랄 때만 만든다).
   · 안드로이드 크롬은 손을 대지 않은 채 만든 자리를 건너뛴다 → 자리는 누른 뒤에 만들고, 창을 닫은 뒤에는 새로 만들지 않고 앞으로 돌아간다(history.go).
   · 기록에는 이름 · 번호 같은 것을 넣지 않는다({ n: 숫자 }만) */
const NAV = { a: [], h: (history.state && history.state.n) || 0, top: (history.state && history.state.n) || 0, skip: 0, t: 0, busy: false, tap: false };
const NAV_SC = ['.sheet', '#list-body', '#pane-card', '.st-main', '#att-sheet', '.bk-main', '.bk-wrap', '.page.fixed'];   // 돌아왔을 때 보던 높이로
const navOn = () => !$('#app').hidden && !LOCK.on;
const navSig = () => { const v = S.view, k = v === 'card' ? (S.hid ? `card|${S.hid}|${S.mid || ''}` : 'home') : v === 'roster' ? `roster|${S.side}|${(S.r && S.r.preset) || ''}` : `${v}|${S.side}`; return { k, view: v, side: S.side, hid: v === 'card' ? S.hid : null, mid: v === 'card' ? S.mid : null, r: v === 'roster' ? S.r : null }; };
/* 화면이 바뀌면 부른다(render · renderCard). 다 그린 뒤에 한 번만 본다 */
function navSoon() { clearTimeout(NAV.t); NAV.t = setTimeout(navMark, 0); }
function navMark() {
  if (!DB || !navOn() || S.editing || NAV.busy) return; const g = navSig(), a = NAV.a, l = a[a.length - 1];
  if (g.k === 'home' || !l) a.splice(0, a.length, g); else if (l.k === g.k) Object.assign(l, g); else if (a.length > 1 && a[a.length - 2].k === g.k) { a.pop(); Object.assign(a[a.length - 1], g); } else a.push(g);
  if (a.length > 40) a.splice(1, 1); navRoom();
}
function navRoom() { if (NAV.skip || !NAV.tap || !navOn()) return; while (NAV.h < NAV.a.length) { history.pushState({ n: ++NAV.h }, ''); NAV.top = NAV.h; } }
/* 앞으로 돌아가 자리를 되찾는다(창만 닫았을 때 · 계속 적기를 골랐을 때) */
function navKeep() { if (NAV.skip || NAV.h >= NAV.a.length) return; if (NAV.top >= NAV.a.length) navGo(NAV.a.length - NAV.h); else navRoom(); }
function navGo(d) { if (!d) return; clearTimeout(NAV.skip); NAV.skip = setTimeout(() => { NAV.skip = 0; navRoom(); }, 600); history.go(d); }
/* 열려 있는 것 하나를 닫는다. 닫은 것이 있으면 true */
function navClose() {
  const m = $('#modal'); if (!m.hidden) { if (m.querySelector('.modal.hold')) toast('이 창은 아래의 단추로 닫아 주세요.'); else closeModal(null); return true; }
  if ($('#pop-menu')) { closeMenu(); return true; } if (!$('#more-pop').hidden) { closeMore(); return true; } if (!$('#me-pop').hidden) { closeMe(); return true; }
  if (EGG.on) { eggClose(); return true; } if (SCAN.pid) { closeScan(); return true; } if (KP.focus) { KP.focus = KP.origin = null; drawKinPane(); return true; }
  if (S.view === 'rep' && S.bk && S.bk.listOn && innerWidth <= 860 && !$('.bk-wrap.none')) { ACT['b-list'](); return true; } return false;
}
function navShow(g) {
  if (g.side !== S.side && ME.all) setSide(g.side, true); if (g.view === 'roster' && g.r) { S.r = g.r; g.r.edit = false; g.r.hold = null; }
  if (S.view === 'card' && g.view === 'card' && $('#pane-card')) { Object.assign(S, { hid: g.hid, mid: g.mid }); if (g.hid) renderCard(); else { renderList(); renderCard(); } markList(); } else { Object.assign(S, { view: g.view }, g.view === 'card' ? { hid: g.hid, mid: g.mid } : {}); render(); }
  if (g.sc) requestAnimationFrame(() => NAV_SC.forEach((q, i) => { const e = $(q); if (e && g.sc[i]) e.scrollTop = g.sc[i]; }));
}
async function navBack() {
  if (!navOn() || !NAV.a.length) return;   // 로그인 · 잠금 화면에서는 막지 않는다
  if (navClose()) return navKeep(); if (NAV.busy) return navKeep();
  NAV.busy = true; try {
    if (S.editing) { await guard(); return; }   // 고치던 카드: 고치기만 그만둔다(적은 것이 있으면 묻는다)
    if (NAV.a.length > 1) { if (await guard()) { NAV.a.pop(); navShow(NAV.a[NAV.a.length - 1]); } return; }
    if (!(await guard())) return;
    NAV.tap = false; toast('한 번 더 누르면 교적부를 닫습니다.'); if (NAV.h > 0) navGo(-NAV.h);
  } finally { NAV.busy = false; navSoon(); if (NAV.tap) navKeep(); }
}
window.addEventListener('popstate', e => { const n = (e.state && e.state.n) || 0, d = NAV.h - n; NAV.h = n; if (NAV.skip) { clearTimeout(NAV.skip); NAV.skip = 0; navRoom(); return; } if (d > 0) navBack(); });
/* 눌렀을 때: 떠나기 전의 높이를 적어 두고, 첫 화면의 자리를 만든다 */
document.addEventListener('click', () => { if (!navOn()) return; const l = NAV.a[NAV.a.length - 1]; if (l) l.sc = NAV_SC.map(q => { const e = $(q); return e ? e.scrollTop : 0; }); NAV.tap = true; navRoom(); }, true);
