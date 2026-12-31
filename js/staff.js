'use strict';
/* ---------- 설정 → 사용자 승인 ----------
   구글 계정으로 들어오는 분을 관리자가 승인한다. 승인 명단은 서버(member/main/staff/{이메일})에만 있다 — 공개 저장소에는 이메일을 적지 않는다.
   한 줄 = 이름 + 볼 수 있는 범위(전체 또는 교육부 부서들) + 관리자(승인하는 사람, 전체를 보는 분만).
   지키는 것: 내 줄은 여기서 바꾸거나 지우지 않는다(스스로 잠기지 않게) · 구글 관리자가 한 분은 남아야 한다 */
const EDU_LIST = extra => [...new Set([...(DB.lists.depts || []).filter(d => d !== ADULT), ...(extra || []).filter(d => d && d !== ADULT)])];
const scopeText = d => (d.all ? '전체' + (d.admin ? ' · 관리자' : '') : (d.depts || []).join(' · ') || '범위 없음');
const whenText = at => { const t = new Date(at || ''); if (isNaN(t)) return ''; const z = n => String(n).padStart(2, '0'); return `${t.getFullYear()}-${z(t.getMonth() + 1)}-${z(t.getDate())} ${z(t.getHours())}:${z(t.getMinutes())}`; };
const staffName = (em, d) => String((d && d.name) || '').trim() || String(em).split('@')[0];
const gAdmins = () => [...ADM.staff.values()].filter(d => d.all && d.admin).length;
const oldIds = () => Object.entries(window.CBCS_LOGINS || {}).filter(([, r]) => r.all).map(([id]) => id).join(' · ');   // 전체를 보는 공용 계정(교육부 공용 계정 edu는 따로 닫는다)

/* 범위 고르기: 전체를 켜면 부서는 끄고, 관리자는 전체일 때만 */
function scopeHTML(key, d, lock) {
  d = d || {}; const all = !!d.all, mine = d.depts || [], off = lock ? ' disabled' : '';
  return `<div class="scope" data-key="${esc(key)}" role="group" aria-label="볼 수 있는 범위">
    <label><input type="checkbox" data-sc="all"${all ? ' checked' : ''}${off}> 전체(장년부까지)</label>
    ${EDU_LIST(mine).map(x => `<label><input type="checkbox" data-sc="d" value="${esc(x)}"${!all && mine.includes(x) ? ' checked' : ''}${all || lock ? ' disabled' : ''}> ${esc(x)}</label>`).join('')}
    <label class="adm"><input type="checkbox" data-sc="admin"${all && d.admin ? ' checked' : ''}${!all || lock ? ' disabled' : ''}> 관리자(승인하는 분)</label>
  </div>`;
}
function syncScope(sc) {
  const all = sc.querySelector('[data-sc="all"]').checked, a = sc.querySelector('[data-sc="admin"]');
  sc.querySelectorAll('[data-sc="d"]').forEach(c => { c.disabled = all; if (all) c.checked = false; });
  a.disabled = !all; if (!all) a.checked = false;
}
const readScope = sc => { const all = sc.querySelector('[data-sc="all"]').checked; return { all, depts: all ? [] : [...sc.querySelectorAll('[data-sc="d"]:checked')].map(c => c.value), admin: all && sc.querySelector('[data-sc="admin"]').checked }; };
const scopeOf = key => $$('#main .scope, #modal .scope').find(x => x.dataset.key === key);
document.addEventListener('change', e => { const sc = e.target.closest && e.target.closest('.scope'); if (sc) syncScope(sc); });

function staffHTML() {
  if (!ME.admin) return `<h2>사용자</h2><p>지금 들어온 분: <b>${esc(ME.name)}</b>${ME.email ? ' · ' + esc(ME.email) : ''} · ${esc(ME.label)}</p><p class="hint">교적부를 쓸 분을 승인하는 일은 관리자가 합니다.</p>`;
  if (!ADM.on) return '<h2>사용자 승인</h2><p class="hint">승인 명단을 읽지 못했습니다. 인터넷을 확인하고 새로고침해 주세요.</p>';
  const asks = [...ADM.ask].sort((a, b) => String(a[1].at || '').localeCompare(String(b[1].at || '')));
  const list = [...ADM.staff].sort((a, b) => (b[1].all - a[1].all) || ko(staffName(...a), staffName(...b))), na = gAdmins();
  const askRow = ([em, d]) => `<div class="srow ask"><div class="sw"><b>${esc(d.name || '(이름 없음)')}</b><span>${esc(em)}</span><span>${esc(whenText(d.at))} 요청</span></div>
    ${scopeHTML(em, {})}<div class="row"><button class="btn primary sm" data-act="u-ok" data-em="${esc(em)}">승인</button><button class="btn sm ghost" data-act="u-no" data-em="${esc(em)}">거절</button></div></div>`;
  const row = ([em, d]) => { const me = em === ME.email; return `<div class="srow"><div class="sw"><b>${esc(staffName(em, d))}</b>${me ? '<span class="tag">나</span>' : ''}<span>${esc(em)}</span><span>${esc(scopeText(d))}</span></div>
    ${me ? '' : `<div class="row"><button class="btn sm" data-act="u-edit" data-em="${esc(em)}">바꾸기</button><button class="btn sm danger" data-act="u-del" data-em="${esc(em)}">지우기</button></div>`}</div>`; };
  return `<h2>사용자 승인</h2>
    <p>구글 계정으로 들어오는 분을 승인합니다. 승인을 지우면 그분은 다음에 서버에 요청할 때부터 막히고, 열어 둔 화면은 곧 로그아웃됩니다.</p>
    ${asks.length ? `<h3>승인을 기다리는 분 <b>${asks.length}</b></h3>${asks.map(askRow).join('')}` : ''}
    <h3>승인된 분 <b>${list.length}</b></h3>${list.map(row).join('') || '<p class="hint">아직 없습니다. 먼저 관리자로 쓸 분의 구글 계정을 승인하세요.</p>'}
    ${na < 2 ? `<div class="pv w">${na ? '구글 계정 관리자가 한 분뿐입니다' : '구글 계정 관리자가 아직 없습니다'}. 그 계정에 문제가 생기면 아무도 승인을 고칠 수 없으니 관리자를 두 분 이상 두세요.</div>` : ''}
    <details class="how"><summary>이메일로 미리 승인하기 <span class="hint">— 그분이 아직 들어와 보지 않았을 때</span></summary>
      <div class="snew"><input type="email" id="u-new-em" placeholder="구글 계정 이메일" autocomplete="off" spellcheck="false" aria-label="구글 계정 이메일"><input type="text" id="u-new-name" placeholder="이름(예: 홍길동 전도사)" autocomplete="off" aria-label="이름">
      ${scopeHTML('@new', {})}<div class="row"><button class="btn" data-act="u-add">승인</button></div></div></details>
    <h3>공용 계정</h3>${ADM.off ? `<p>닫혔습니다${ADM.off.at ? ` (${esc(whenText(ADM.off.at))}${ADM.off.by ? ' · ' + esc(ADM.off.by) : ''})` : ''}. ${esc(oldIds())} 계정으로는 들어올 수 없습니다.</p>`
      : `<p>공용 계정(${esc(oldIds())})이 열려 있습니다. 전체를 볼 수 있으니 비밀번호는 관리자만 아는 것이 좋습니다. ${ADM.lock ? '구글 계정 관리자가 두 분 이상이라 <b>공용 계정으로는 사용자 승인을 할 수 없습니다</b>(구글 관리자만 승인합니다).' : '구글 계정 관리자가 두 분이 되면 공용 계정으로는 사용자 승인을 할 수 없게 됩니다 — 비밀번호를 아는 사람이 자기 구글 계정을 승인해 두면 비밀번호를 바꿔도 남기 때문입니다.'}</p>${ME.old ? '<p class="hint">지금 공용 계정으로 들어와 있어서 여기서는 닫지 않습니다. 닫으려면 구글 계정 관리자로 들어와 주세요.</p>'
        : `<div class="row"><button class="btn danger" data-act="u-close"${na ? '' : ' disabled'}>공용 계정 닫기</button></div>`}`}
    <h3>교육부 공용 계정</h3><p>edu — 교육부 네 부서만 봅니다. ${ADM.offE ? `<b>닫혀 있습니다</b>${ADM.offE.at ? ` (${esc(whenText(ADM.offE.at))})` : ''}.` : '열려 있습니다. 쓰지 않을 때는 닫아 두세요.'}</p><div class="row"><button class="btn${ADM.offE ? '' : ' danger'}" data-act="u-edu">${ADM.offE ? '다시 열기' : '교육부 계정 닫기'}</button></div>
    <h3>기록</h3><p class="hint">누가 언제 <b>백업 파일</b>을 받았는지만 남습니다. 관리자만 봅니다.</p>
    ${ADM.logs ? logHTML(ADM.logs) : ''}<div class="row"><button class="btn sm" data-act="u-log">${ADM.logs ? '다시 읽기' : '이번 달 · 지난달 기록 보기'}</button><button class="btn sm danger" data-act="u-log-clear">기록 초기화</button></div>`;
}
const logHTML = L => (!L.length ? '<p class="hint">이번 달과 지난달에는 기록이 없습니다.</p>' : `<table class="slog"><thead><tr><th>때</th><th>누가</th><th>무엇을</th><th>몇 명</th></tr></thead><tbody>${L.slice().sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 300).map(x => `<tr><td>${esc(whenText(x.at))}</td><td>${esc(x.name || x.who)}</td><td>${esc(x.act)}</td><td>${x.n ? esc(String(x.n)) : ''}</td></tr>`).join('')}</tbody></table>${L.length > 300 ? `<p class="hint">최근 300건만 보입니다(모두 ${L.length}건).</p>` : ''}`);
/* 구글 계정 관리자가 두 분이 되면 공용 계정은 승인하지 못하게 표시를 남긴다(구글 관리자가 볼 때 한 번 — 되돌리려면 Firebase 콘솔에서 staff/_lock을 지운다) */
function lockOldAdmin() {
  if (!ME.admin || ME.old || !ADM.on || ADM.lock || ADM.off || gAdmins() < 2 || lockOldAdmin.busy) return;
  lockOldAdmin.busy = true; Store.lockOld(ME.name || '').catch(() => { /* 다음에 다시 해 본다 */ }).finally(() => { lockOldAdmin.busy = false; });
}
function drawStaff() { const el = $('#p-staff'); if (el) el.innerHTML = staffHTML(); }

/* 범위를 읽고 맞는지 본다(전체도 부서도 없으면 승인하지 않는다) */
const pickScope = sc => { if (!sc) return null; const r = readScope(sc); if (!r.all && !r.depts.length) { toast('전체나 부서를 하나 이상 골라 주세요.', 'bad'); return null; } return r; };
const staffDoc = (name, r) => ({ name: String(name || '').trim().slice(0, 40), all: r.all, depts: r.depts, admin: r.admin, by: ME.name || '', at: nowISO() });
async function staffWrite(job, done) { try { await job(); if (done) toast(done); return true; } catch (e) { toast(Store.why(e), 'bad'); return false; } }

Object.assign(ACT, {
  'u-ok': async el => {
    const em = el.dataset.em, a = ADM.ask.get(em); if (!a) return drawStaff();
    const r = pickScope(scopeOf(em)); if (!r) return;
    await staffWrite(() => Store.approve(em, staffDoc(a.name || em.split('@')[0], r)), `${a.name || em} — 승인했습니다(${scopeText(r)}).`);
  },
  'u-no': async el => {
    const em = el.dataset.em, a = ADM.ask.get(em); if (!a) return drawStaff();
    if (!(await confirmBox('승인 요청을 거절할까요?', `<p><b>${esc(a.name || '(이름 없음)')}</b> · ${esc(em)}</p><p>요청을 지웁니다. 그분이 다시 로그인하면 요청이 또 올 수 있습니다.</p>`, '거절', true))) return;
    await staffWrite(() => Store.askDel(em), '요청을 지웠습니다.');
  },
  'u-edit': async el => {
    const em = el.dataset.em, d = ADM.staff.get(em); if (!d || em === ME.email) return drawStaff();
    const r = await ask(`${staffName(em, d)} — 바꾸기`, `<p class="hint">${esc(em)}</p><label class="callab" for="u-ed-name">이름</label><input id="u-ed-name" class="addr" type="text" value="${esc(d.name || '')}" autocomplete="off">
      <div style="margin-top:10px">${scopeHTML('@edit', d)}</div>`, [{ label: '저장', cls: 'primary', val: () => { const s = pickScope(scopeOf('@edit')); return s ? Object.assign(s, { name: $('#u-ed-name').value }) : STAY; } }, { label: '취소', cls: 'ghost', val: null }]);
    if (!r) return;
    if (d.all && d.admin && !r.admin && gAdmins() < 2) return toast('구글 계정 관리자가 한 분은 있어야 합니다. 다른 분을 먼저 관리자로 정해 주세요.', 'bad');
    await staffWrite(() => Store.staffPut(em, staffDoc(r.name || staffName(em, d), r)), '바꿨습니다.');
  },
  'u-del': async el => {
    const em = el.dataset.em, d = ADM.staff.get(em); if (!d || em === ME.email) return drawStaff();
    if (d.all && d.admin && gAdmins() < 2) return toast('구글 계정 관리자가 한 분은 있어야 합니다. 다른 분을 먼저 관리자로 정해 주세요.', 'bad');
    if (!(await confirmBox(`${staffName(em, d)}의 승인을 지울까요?`, `<p><b>${esc(staffName(em, d))}</b> · ${esc(em)} · ${esc(scopeText(d))}</p>
      <p>지우면 이분은 다음에 서버에 요청할 때부터 교적부 자료를 받지 못하고, 열어 둔 화면은 곧 로그아웃됩니다.</p>
      <p class="hint">모든 기기에서 확실히 끊으려면 Firebase 콘솔 → Authentication → 사용자에서 이 계정도 지우세요(늦어도 한 시간 안에 끊깁니다). 인쇄물 · 내려받은 엑셀은 따로 돌려받아야 합니다.</p>`, '승인 지우기', true))) return;
    await staffWrite(() => Store.staffDel(em), '승인을 지웠습니다.');
  },
  'u-add': async () => {
    const em = String($('#u-new-em').value || '').trim().toLowerCase(), nm = $('#u-new-name').value;
    if (!/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(em)) { toast('구글 계정 이메일을 적어 주세요.', 'bad'); return $('#u-new-em').focus(); }
    if (ADM.staff.has(em)) return toast('이미 승인된 분입니다.', 'bad');
    const r = pickScope(scopeOf('@new')); if (!r) return;
    await staffWrite(() => Store.approve(em, staffDoc(nm || (ADM.ask.get(em) || {}).name || em.split('@')[0], r)), `${em} — 승인했습니다(${scopeText(r)}).`);
  },
  'u-close': async () => {
    if (ME.old || ADM.off) return drawStaff();
    if (!gAdmins()) return toast('구글 계정 관리자를 먼저 승인해 주세요.', 'bad');
    if (!(await confirmBox('공용 계정을 닫을까요?', `<p>닫으면 <b>${esc(oldIds())}</b> 계정으로는 더 들어올 수 없습니다. 지금 공용 계정으로 열어 둔 화면도 다음 요청부터 막힙니다.</p>
      <p>구글 계정 관리자로 들어올 수 있는지 먼저 확인하세요. 되돌리는 단추는 없습니다.</p>
      <p class="hint">닫은 뒤 Firebase 콘솔에서 이 계정을 지우고, Authentication → 로그인 방법에서 "이메일/비밀번호"를 끄세요.</p>`, '공용 계정 닫기', true))) return;
    await staffWrite(() => Store.closeOld(ME.name || ''), '공용 계정을 닫았습니다.');
  },
  'u-edu': async () => { const on = !!ADM.offE; await staffWrite(() => Store.eduOpen(on, ME.name || ''), on ? '교육부 공용 계정을 다시 열었습니다.' : '교육부 공용 계정을 닫았습니다. 열어 둔 화면도 곧 로그아웃됩니다.'); },
  /* 기록 초기화(2026-12-18 교역자): 지금까지 남은 기록을 모두 지운다(예전에 남긴 로그인 · 엑셀 · 인쇄 기록도) */
  'u-log-clear': async () => {
    if (!(await confirmBox('기록을 모두 지울까요?', '<p>지금까지 남은 기록을 모두 지웁니다. <b>되돌릴 수 없습니다.</b></p>', '기록 초기화', true))) return;
    try { const n = await Store.logClear(); ADM.logs = []; drawStaff(); toast(n ? `기록 ${n}건을 지웠습니다.` : '지울 기록이 없습니다.'); } catch (e) { toast('기록을 지우지 못했습니다. ' + Store.why(e), 'bad'); }
  },
  /* 기록: 이번 달과 지난달(달마다 따로 묻는다 — 한꺼번에 다 읽지 않게) */
  'u-log': async () => {
    const d = new Date(), z = n => String(n).padStart(2, '0'), ym0 = `${d.getFullYear()}-${z(d.getMonth() + 1)}`, p = new Date(d.getFullYear(), d.getMonth() - 1, 1), ym1 = `${p.getFullYear()}-${z(p.getMonth() + 1)}`;
    try { const [a, b] = await Promise.all([Store.logList(ym0), Store.logList(ym1)]); ADM.logs = a.concat(b); drawStaff(); } catch (e) { toast('기록을 읽지 못했습니다. ' + Store.why(e), 'bad'); }
  },
});
