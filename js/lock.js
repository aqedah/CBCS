'use strict';
/* ---------- 자리를 비우면 잠금 · 본인 다시 확인 · 이 기기로 잠금 풀기 · 짧은 기록 ----------
   잠금: 15분 동안 아무것도 누르지 않으면(고치는 중에도) 화면을 잠근다. 화면은 그대로 두고 덮는 것이 아니라 보이지도 · 눌리지도 · 인쇄되지도 않게 하고(inert),
         새로 고치거나 새 창으로 열어도 풀리지 않는다(마지막으로 쓴 때를 이 브라우저에 시각만 남긴다 — 교인 자료는 남기지 않는다). 적던 내용은 그대로 남는다.
         푸는 길: 이 기기의 지문 · 얼굴 · PIN(켜 둔 경우 — 기기 안의 인증기 WebAuthn) · 구글 계정 창 · 공용 계정은 비밀번호. 열두 시간 넘게 쓰지 않았으면 로그아웃.
   다시 확인: 자료를 통째로 내보내거나 바꾸는 일(백업 · 복원 · 모두 지우기 · 가져오기 · 명단 엑셀 · 많은 인쇄 · 사용자 승인) 전에 한 번 더. 확인하면 10분 동안은 묻지 않는다.
   알아 둘 것: 브라우저의 개발자 도구를 다룰 줄 아는 사람은 잠금을 비켜 갈 수 있다(잠금은 자리를 비운 사이 지나가는 사람을 막는 것). */
const LOCK = { on: false, pre: false, at: 0, okAt: 0, seen: Date.now(), saved: 0, MIN: 15, LONG: 12 * 60, RE: 10, iv: 0, busy: false };
const OUT_N = 20;   // 이보다 많은 사람을 인쇄할 때만 다시 확인한다(몇 사람의 카드 · 명단 인쇄는 그대로)
const SEEN_KEY = 'cbcs-seen', LOCK_KEY = 'cbcs-locked', OK_KEY = 'cbcs-ok', DEV_KEY = 'cbcs-dev';
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* 저장 공간이 없으면 그냥 둔다 */ } };
const ssGet = k => { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, ssSet = (k, v) => { try { if (v == null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) { /* 무시 */ } };
/* 마지막으로 쓴 때: 이 탭의 것과 같은 브라우저의 다른 탭이 남긴 것 가운데 늦은 것 */
const lastSeen = () => Math.max(LOCK.seen, +lsGet(SEEN_KEY) || 0);
function lockSeen() { LOCK.seen = Date.now(); if (LOCK.seen - LOCK.saved > 30000) { LOCK.saved = LOCK.seen; lsSet(SEEN_KEY, String(LOCK.seen)); } }
const lockOn = () => !DEMO && Store.kind === 'fire' && !!FireStore.user();

/* 들어와 있는 동안: 누를 때마다 시각을 적고, 30초마다 · 탭으로 돌아올 때 잠글지 본다 */
function lockWatch() {
  if (lockWatch.on) return; lockWatch.on = true;
  ['keydown', 'pointerdown', 'wheel', 'touchstart'].forEach(ev => document.addEventListener(ev, () => { if (!LOCK.on && !$('#app').hidden) lockSeen(); }, { capture: true, passive: true }));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) lockCheck(); });
  window.addEventListener('focus', lockCheck);
  window.addEventListener('storage', e => { if (e.key === OK_KEY && LOCK.on && e.newValue) unlockDone(true); });   // 다른 탭에서 풀었다(같은 브라우저 · 같은 사람)
  LOCK.iv = setInterval(lockCheck, 30000);
}
function lockCheck() {
  if (!lockOn() || LOCK.busy) return;
  const idle = Date.now() - lastSeen();
  if (idle > LOCK.LONG * 60000) return logout('열두 시간 넘게 쓰지 않아 로그아웃했습니다. 다시 로그인해 주세요.');
  if (!LOCK.on && !$('#app').hidden && idle > LOCK.MIN * 60000) lockNow();
}
/* 처음 열 때(새로 고침 · 새 창): 로그인이 남아 있어도 오래 쓰지 않았으면 자료를 받기 전에 잠근다. true = 잠갔다(풀면 들어간다) */
function lockAtBoot() {
  if (!lockOn()) return false;
  const t = +lsGet(SEEN_KEY) || 0, idle = t ? Date.now() - t : 0;   // 기록이 없으면(처음) 잠그지 않는다
  if (t && idle > LOCK.LONG * 60000) { FireStore.logout(); showLogin('열두 시간 넘게 쓰지 않아 로그아웃했습니다. 다시 로그인해 주세요.'); return true; }
  if (!(ssGet(LOCK_KEY) || (t && idle > LOCK.MIN * 60000))) return false;
  LOCK.pre = true; lockNow(); return true;
}
function lockNow() {
  if (LOCK.on || !lockOn()) return;
  LOCK.on = true; LOCK.at = Date.now(); ssSet(LOCK_KEY, '1'); lockWatch();   // 처음 열 때 잠근 탭도 다른 탭에서 푼 것을 알아듣게
  closeMe(); if ($('#toast')) $('#toast').className = '';
  document.body.classList.add('locked'); ['#app', '#modal', '#print', '#login'].forEach(s => { const e = $(s); if (e) e.inert = true; });
  drawLock();
}
/* 잠금 화면: 누구의 화면인지와 푸는 길 */
async function drawLock(msg) {
  const box = $('#lock'), u = FireStore.user(); if (!box || !u) return;
  const g = FireStore.isGoogle(), dev = g && (await devHas(u.email)), dirty = !LOCK.pre && S.editing && S.dirty;
  const nm = LOCK.pre ? (g ? u.displayName || '' : '공용 계정') : ME.name || u.displayName || '';
  box.hidden = false;
  box.innerHTML = `<div class="lock-card" role="dialog" aria-modal="true" aria-labelledby="lk-t"><img src="church-logo.png" alt="" width="30" height="38"><h1 id="lk-t">화면을 잠갔습니다</h1>
    <p>${LOCK.pre ? '마지막으로 쓴 뒤 시간이 지나 자료를 열기 전에 잠가 두었습니다.' : `${LOCK.MIN}분 동안 쓰지 않아 화면을 잠갔습니다.${dirty ? ' <b>적던 내용은 그대로 있습니다.</b>' : ''}`}</p>
    <p class="lock-who"><b>${esc(nm)}</b><span>${esc(u.email || '')}</span></p>
    ${dev ? '<button type="button" class="btn primary wide" id="lk-dev">이 기기의 지문 · 얼굴 · PIN으로 풀기</button>' : ''}
    ${g ? `<button type="button" class="btn ${dev ? '' : 'primary '}wide" id="lk-g">구글 계정으로 풀기</button>`
      : '<form id="lk-pwf" class="lock-pw"><input type="password" id="lk-pw" autocomplete="current-password" placeholder="공용 계정 비밀번호" aria-label="공용 계정 비밀번호"><button class="btn primary">풀기</button></form>'}
    <button type="button" class="btn ghost wide" id="lk-out">로그아웃${dirty ? '(적던 내용은 버립니다)' : ''}</button>
    <p class="lock-msg" id="lk-msg" role="alert">${esc(msg || '')}</p></div>`;
  const say = t => { $('#lk-msg').textContent = t; };
  if (dev) $('#lk-dev').onclick = async () => { if (await devCheck(u.email).catch(() => false)) unlockDone(); else say('기기에서 확인하지 못했습니다. 다시 하거나 구글 계정으로 풀어 주세요.'); };
  if (g) $('#lk-g').onclick = async () => { const r = await reauthGoogle(); if (r === true) { unlockDone(); offerDev(); } else if (r) say(r); };
  else { $('#lk-pwf').onsubmit = async e => { e.preventDefault(); const pw = $('#lk-pw').value; if (!pw) return say('비밀번호를 적어 주세요.'); const r = await reauthPw(pw); $('#lk-pw').value = ''; if (r === true) unlockDone(); else say(r); }; $('#lk-pw').focus(); }
  $('#lk-out').onclick = async () => { if (dirty && !(await lockAsk())) return; unlockDone(true, true); S.editing = false; S.dirty = false; S.draft = null; logout(''); };
}
/* 잠금 화면 위의 "적던 것을 버릴까요" — 잠금 화면 안에서 묻는다(모달은 잠금 아래에 있다) */
function lockAsk() { return new Promise(res => { const m = $('#lk-msg'); m.innerHTML = '적던 내용을 버리고 로그아웃할까요? <button type="button" class="btn sm danger" id="lk-y">버리고 로그아웃</button> <button type="button" class="btn sm ghost" id="lk-n">그대로</button>'; $('#lk-y').onclick = () => res(true); $('#lk-n').onclick = () => { m.textContent = ''; res(false); }; }); }
/* 풀었다: quiet = 다른 탭에서 풀었거나 로그아웃하는 길(다른 탭에 알리지 않는다) */
function unlockDone(quiet, out) {
  const pre = LOCK.pre; LOCK.on = false; LOCK.pre = false; LOCK.okAt = out ? 0 : Date.now(); LOCK.seen = Date.now(); LOCK.saved = 0; ssSet(LOCK_KEY, null);
  if (!out) { lockSeen(); if (!quiet) lsSet(OK_KEY, String(Date.now())); }
  const box = $('#lock'); if (box) { box.hidden = true; box.innerHTML = ''; }
  document.body.classList.remove('locked'); ['#app', '#modal', '#print', '#login'].forEach(s => { const e = $(s); if (e) e.inert = false; });
  if (pre && !out) enter();
}
/* 구글 계정 창으로 본인 확인: true · 알릴 말 · ''(창을 닫음) */
async function reauthGoogle() {
  LOCK.busy = true;
  try { await FireStore.reauthGoogle(); return true; }
  catch (e) { const c = (e && e.code) || ''; return QUIET.has(c) ? '' : c === 'auth/user-mismatch' ? '다른 구글 계정입니다. 그 계정으로 쓰려면 로그아웃한 뒤 다시 들어오세요.' : LOGIN_ERR[c] || `확인하지 못했습니다(${c || '알 수 없음'}).`; }
  finally { LOCK.busy = false; }
}
async function reauthPw(pw) {
  LOCK.busy = true;
  try { await FireStore.reauthPw(pw); return true; }
  catch (e) { const c = (e && e.code) || ''; return /wrong-password|invalid-credential|invalid-login/.test(c) ? '비밀번호가 맞지 않습니다.' : LOGIN_ERR[c] || `확인하지 못했습니다(${c || '알 수 없음'}).`; }
  finally { LOCK.busy = false; }
}
/* 자료를 통째로 내보내거나 바꾸기 전에 한 번 더 확인한다(10분 안에 확인했으면 묻지 않는다). 체험판은 묻지 않는다 */
async function recheck(what) {
  if (!lockOn() || Date.now() - LOCK.okAt < LOCK.RE * 60000) return true;
  const u = FireStore.user(), g = FireStore.isGoogle(), dev = g && (await devHas(u.email));
  const ok = await new Promise(res => {
    openModal(`<h2>본인 확인</h2><div class="modal-body"><p><b>${esc(what)}</b> 전에 한 번 더 확인합니다. 확인하면 ${LOCK.RE}분 동안은 다시 묻지 않습니다.</p>
      <div class="rc-ways">${dev ? '<button type="button" class="btn primary" id="rc-dev">이 기기의 지문 · 얼굴 · PIN</button>' : ''}${g ? `<button type="button" class="btn${dev ? '' : ' primary'}" id="rc-g">구글 계정으로 확인</button>` : '<form id="rc-pwf" class="lock-pw"><input type="password" id="rc-pw" autocomplete="current-password" placeholder="공용 계정 비밀번호" aria-label="공용 계정 비밀번호" autofocus><button class="btn primary">확인</button></form>'}</div>
      <p class="w" id="rc-msg" style="min-height:1.4em"></p></div><div class="modal-btns"><button class="btn ghost" id="rc-x">취소</button></div>`);
    $('#modal .modal').classList.add('hold'); modalResolve = res;
    const say = t => { $('#rc-msg').textContent = t; };
    $('#rc-x').onclick = () => closeModal(null);
    if (dev) $('#rc-dev').onclick = async () => { if (await devCheck(u.email).catch(() => false)) closeModal(true); else say('기기에서 확인하지 못했습니다.'); };
    if (g) $('#rc-g').onclick = async () => { const r = await reauthGoogle(); if (r === true) closeModal(true); else if (r) say(r); };
    else $('#rc-pwf').onsubmit = async e => { e.preventDefault(); const pw = $('#rc-pw').value; if (!pw) return say('비밀번호를 적어 주세요.'); const r = await reauthPw(pw); $('#rc-pw').value = ''; if (r === true) closeModal(true); else say(r); };
  });
  if (ok) { LOCK.okAt = Date.now(); lockSeen(); }
  return !!ok;
}

/* ---------- 이 기기로 잠금 풀기(지문 · 얼굴 · PIN) ----------
   기기 안의 인증기(WebAuthn — 윈도 헬로 · 터치 ID · 페이스 ID · 휴대폰 화면 잠금)에 이 교적부용 열쇠를 하나 만들고, 그 열쇠가 있는 기기에서만 그 방법으로 푼다.
   이 브라우저에는 열쇠의 번호만 남는다(계정 이메일을 섞어 줄인 값을 이름표로 — 이메일 자체는 남기지 않는다). 서버에는 아무것도 보내지 않는다.
   교회의 여럿이 쓰는 컴퓨터에서는 켜지 않는다 */
const b64u = u8 => { let s = ''; u8.forEach(x => { s += String.fromCharCode(x); }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = s => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((String(s).length + 3) % 4)), c => c.charCodeAt(0));
async function devAvail() { try { const P = window.PublicKeyCredential; return !!(P && P.isUserVerifyingPlatformAuthenticatorAvailable && navigator.credentials && (await P.isUserVerifyingPlatformAuthenticatorAvailable())); } catch (e) { return false; } }
async function devTag(email) { const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('cbcs|' + String(email || '').toLowerCase()))); return b64u(h.slice(0, 12)); }
const devMap = () => { try { return JSON.parse(lsGet(DEV_KEY) || '{}') || {}; } catch (e) { return {}; } };
async function devHas(email) { if (!email || !(await devAvail())) return false; return !!devMap()[await devTag(email)]; }
async function devAdd() {
  const u = FireStore.user(); if (!u || !(await devAvail())) return false;
  const c = await navigator.credentials.create({ publicKey: { rp: { name: '중앙성서교회 교적부' }, user: { id: crypto.getRandomValues(new Uint8Array(16)), name: u.email, displayName: ME.name || u.email },
    challenge: crypto.getRandomValues(new Uint8Array(32)), pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, timeout: 60000, attestation: 'none' } });
  if (!c) return false; const m = devMap(); m[await devTag(u.email)] = b64u(new Uint8Array(c.rawId)); lsSet(DEV_KEY, JSON.stringify(m)); return true;
}
async function devDel(email) { const m = devMap(); delete m[await devTag(email)]; lsSet(DEV_KEY, JSON.stringify(m)); }
/* 기기에서 본인을 확인했는가: 그 열쇠로, 사람 확인(지문 · 얼굴 · PIN)을 거쳤다는 표시가 있어야 한다 */
async function devCheck(email) {
  const id = devMap()[await devTag(email)]; if (!id) return false;
  LOCK.busy = true;
  try {
    const a = await navigator.credentials.get({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), allowCredentials: [{ type: 'public-key', id: unb64u(id), transports: ['internal'] }], userVerification: 'required', timeout: 60000 } });
    if (!a || b64u(new Uint8Array(a.rawId)) !== id) return false;
    const ad = new Uint8Array(a.response.authenticatorData); return ad.length > 32 && !!(ad[32] & 0x04);   // UV: 사람 확인을 거쳤다
  } finally { LOCK.busy = false; }
}
/* 구글 창으로 푼 뒤 한 번: 이 기기에서 지문 · 얼굴 · PIN으로 풀 수 있으면 권한다 */
async function offerDev() {
  const u = FireStore.user(); if (!u || !FireStore.isGoogle() || offerDev.asked || !(await devAvail()) || (await devHas(u.email))) return; offerDev.asked = true;
  if (!(await confirmBox('다음부터 이 기기로 풀까요?', '<p>이 기기의 <b>지문 · 얼굴 · PIN</b>으로 잠금을 풀고 본인을 확인할 수 있습니다. <b>내 기기에서만</b> 켜세요(교회의 여럿이 쓰는 컴퓨터에서는 켜지 않습니다). 오른쪽 위 내 이름을 눌러 언제든 끌 수 있습니다.</p>', '켜기'))) return;
  try { if (await devAdd()) { toast('이 기기로 잠금을 풀 수 있게 했습니다.'); drawMe(); } } catch (e) { toast('켜지 못했습니다. ' + ((e && e.name) || ''), 'bad'); }
}
/* 프로필 창의 한 줄: 이 기기로 잠금 풀기 켜기 · 끄기 */
async function devRow() {
  const el = $('#me-dev'); if (!el || DEMO || !FireStore.isGoogle()) return;
  if (!(await devAvail())) { el.innerHTML = ''; return; }
  const on = await devHas(ME.email);
  el.innerHTML = `<dt>잠금 풀기</dt><dd>${on ? '이 기기의 지문 · 얼굴 · PIN <button type="button" class="btn sm ghost" id="me-dev-x">끄기</button>' : `구글 계정 창 <button type="button" class="btn sm" id="me-dev-on">이 기기로 풀기 켜기</button>`}</dd>`;
  if (on) $('#me-dev-x').onclick = async e => { e.stopPropagation(); await devDel(ME.email); toast('이 기기로 풀기를 껐습니다.'); devRow(); };
  else $('#me-dev-on').onclick = async e => { e.stopPropagation(); if (!(await confirmBox('이 기기로 잠금을 풀까요?', '<p>이 기기의 <b>지문 · 얼굴 · PIN</b>으로 잠금을 풀고 본인을 확인합니다. <b>내 기기에서만</b> 켜세요.</p>', '켜기'))) return; try { if (await devAdd()) toast('이 기기로 잠금을 풀 수 있게 했습니다.'); } catch (er) { toast('켜지 못했습니다. ' + ((er && er.name) || ''), 'bad'); } devRow(); };
}

/* ---------- 기록: 누가 · 언제 · 무엇을 · 몇 명(교인 이름 · 내용은 적지 않는다). 관리자만 보고, 아무도 고치거나 지우지 못한다 ---------- */
function logAct(act, n) {
  if (DEMO) { if (LocalStore.logPut) LocalStore.logPut(act, n); return; }
  const u = FireStore.user(); if (Store.kind !== 'fire' || !u) return;
  FireStore.logPut({ who: u.email, name: String(ME.name || '').slice(0, 60), act: String(act).slice(0, 40), n: Math.max(0, Math.round(+n || 0)), at: nowISO(), ym: today().slice(0, 7) }).catch(() => { /* 기록을 남기지 못해도 하던 일은 그대로 */ });
}
