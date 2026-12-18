'use strict';
/* ---------- 자리를 비우면 잠금 · 이 기기로 잠금 풀기 · 짧은 기록 ----------
   관리를 편하게 하자는 것이므로 쓰는 사람에게 일을 더 시키지 않는다(2026-12-18 교역자: "불편한 건 안 받을 겁니다" — 백업 암호 · 내보내기 전 본인 확인 · 2단계 인증은 받지 않음).
   잠금: 예전의 "한 시간 동안 쓰지 않으면 로그아웃"을 바꿨다 — 한 시간 동안 아무것도 누르지 않으면(고치는 중에도) 화면을 가려 두고, 한 번 눌러 푼다(적던 것 · 보던 화면 그대로).
         가려 둔 동안 화면의 자료는 보이지도 · 눌리지도 · 인쇄되지도 않는다. 잠긴 창을 새로 고쳐도 잠긴 채로(그 창에만 표시). 창을 새로 열면 전처럼 그대로 들어간다.
         푸는 길: 같은 구글 계정 창 · 이 기기의 지문 · 얼굴 · PIN(켜 둔 경우 — WebAuthn) · 공용 계정은 비밀번호.
   알아 둘 것: 자리를 비운 사이 지나가는 사람에게 화면을 가려 두는 정도다(창을 새로 열거나 개발자 도구를 쓰면 비켜 간다). */
const LOCK = { on: false, pre: false, at: 0, seen: Date.now(), saved: 0, MIN: 60, iv: 0, busy: false };
const LOG_N = 20;   // 이보다 많은 사람을 인쇄할 때만 기록에 남긴다(몇 사람의 카드 · 명단 인쇄는 남기지 않는다)
const SEEN_KEY = 'cbcs-seen', LOCK_KEY = 'cbcs-locked', OK_KEY = 'cbcs-ok', DEV_KEY = 'cbcs-dev';
const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* 저장 공간이 없으면 그냥 둔다 */ } };
const ssGet = k => { try { return sessionStorage.getItem(k); } catch (e) { return null; } }, ssSet = (k, v) => { try { if (v == null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) { /* 무시 */ } };
/* 마지막으로 쓴 때: 이 탭의 것과 같은 브라우저의 다른 탭이 남긴 것 가운데 늦은 것(한 탭을 쓰는 동안 다른 탭이 잠기지 않게) */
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
  if (!LOCK.on && !$('#app').hidden && Date.now() - lastSeen() > LOCK.MIN * 60000) lockNow();
}
/* 처음 열 때: 잠긴 채 새로 고친 창이면(그 창에만 남는 표시) 자료를 받기 전에 잠긴 화면으로. true = 잠갔다(풀면 들어간다) */
function lockAtBoot() {
  if (!lockOn() || !ssGet(LOCK_KEY)) return false;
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
    <p>${LOCK.pre ? '잠긴 채 새로 고친 창입니다.' : `한 시간 동안 쓰지 않아 화면을 가려 두었습니다.${dirty ? ' <b>적던 내용은 그대로 있습니다.</b>' : ''}`}</p>
    <p class="lock-who"><b>${esc(nm)}</b><span>${esc(u.email || '')}</span></p>
    ${dev ? '<button type="button" class="btn primary wide" id="lk-dev" title="지문 · 얼굴 · PIN">이 기기로 풀기</button>' : ''}
    ${g ? `<button type="button" class="btn ${dev ? '' : 'primary '}wide" id="lk-g">구글 계정으로 풀기</button>`
      : '<form id="lk-pwf" class="lock-pw"><input type="password" id="lk-pw" autocomplete="current-password" placeholder="공용 계정 비밀번호" aria-label="공용 계정 비밀번호"><button class="btn primary">풀기</button></form>'}
    <button type="button" class="btn ghost wide" id="lk-out">로그아웃${dirty ? '(적던 내용은 버립니다)' : ''}</button>
    <p class="lock-msg" id="lk-msg" role="alert">${esc(msg || '')}</p></div>`;
  const say = t => { $('#lk-msg').textContent = t; };
  if (dev) $('#lk-dev').onclick = async () => { if (await devCheck(u.email).catch(() => false)) unlockDone(); else say('기기에서 확인하지 못했습니다. 다시 하거나 구글 계정으로 풀어 주세요.'); };
  if (g) $('#lk-g').onclick = async () => { const r = await reauthGoogle(); if (r === true) unlockDone(); else if (r) say(r); };
  else { $('#lk-pwf').onsubmit = async e => { e.preventDefault(); const pw = $('#lk-pw').value; if (!pw) return say('비밀번호를 적어 주세요.'); const r = await reauthPw(pw); $('#lk-pw').value = ''; if (r === true) unlockDone(); else say(r); }; $('#lk-pw').focus(); }
  $('#lk-out').onclick = async () => { if (dirty && !(await lockAsk())) return; unlockDone(true, true); S.editing = false; S.dirty = false; S.draft = null; logout(''); };
}
/* 잠금 화면 위의 "적던 것을 버릴까요" — 잠금 화면 안에서 묻는다(모달은 잠금 아래에 있다) */
function lockAsk() { return new Promise(res => { const m = $('#lk-msg'); m.innerHTML = '적던 내용을 버리고 로그아웃할까요? <button type="button" class="btn sm danger" id="lk-y">버리고 로그아웃</button> <button type="button" class="btn sm ghost" id="lk-n">그대로</button>'; m.scrollIntoView({ block: 'nearest' }); $('#lk-y').onclick = () => res(true); $('#lk-n').onclick = () => { m.textContent = ''; res(false); }; }); }
/* 풀었다: quiet = 다른 탭에서 풀었거나 로그아웃하는 길(다른 탭에 알리지 않는다) */
function unlockDone(quiet, out) {
  const pre = LOCK.pre; LOCK.on = false; LOCK.pre = false; LOCK.seen = Date.now(); LOCK.saved = 0; ssSet(LOCK_KEY, null);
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
/* ---------- 이 기기로 잠금 풀기(지문 · 얼굴 · PIN) ----------
   켜고 싶은 분만 오른쪽 위 내 이름에서 켠다(묻지 않는다). 기기 안의 인증기(WebAuthn — 윈도 헬로 · 터치 ID · 페이스 ID · 휴대폰 화면 잠금)에 이 교적부용 열쇠를 하나 만들고, 그 열쇠가 있는 기기에서만 그 방법으로 푼다.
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
