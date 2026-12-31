'use strict';
/* ---------- 자료: 백업 · 가져오기(예전 CBCS 교육부 명단 / 엑셀 / 한글 학생 표) · 가정 합치기 도우미 · 목록 ---------- */
/* 오른쪽 위 메뉴(☰)의 화면들(2026-12-29 교역자: "삼지창에는 명부, 정리, 설정 … 불러오기도 삼지창으로 빼고 … 실무자에게 편한 방법으로"). 설정 안의 "일반 | 자료"를 없애고 하는 일마다 화면 하나로.
   { 화면: [제목, [[묶음 이름, [항목 …]] …]] } — S.view가 'data'이면 모두 한 화면에(시험에서만 쓴다) */
const DPAGES = { soc: ['전도회', [['', ['soc']]]], load: ['불러오기', [['자주 쓰는 것', ['mok', 'sick', 'scan']], ['교적 카드를 만드는 것', ['xls', 'hwp']]]], tidy: ['정리', [['교육부에서 보낸 것', ['req']], ['확인할 것', ['rel', 'age', 'two', 'nonh']], ['다듬기', ['cands', 'tidy']]]], bak: ['백업', [['백업', ['bk', 'rs']], ['지우기', ['wipe']]]] };
/* 자료 화면(2026-12-22 교역자: "이것저것 난잡하게 들어있는데 정리좀 해보세요"): 하는 일로 묶고(백업 · 명단 불러오기 · 정리하기 · 지우기), 한 줄에 이름 · 한마디 · 단추만 둔다. 긴 설명은 "자세히"에. 펴 둔 것은 창을 닫을 때까지 기억한다 */
const DMORE = new Set();
const dItem = (k, name, line, ctl, pv, more, label, body) => `<div class="di" data-k="${k}"><div class="di-h"><div class="di-t"><h3>${name}</h3><p>${line}</p></div><div class="row">${ctl}</div></div>${more ? `<details class="di-more" data-k="${k}"${DMORE.has(k) ? ' open' : ''}><summary>${label || '자세히'}</summary><div><p>${more}</p></div></details>` : ''}${body || ''}${pv ? `<div id="${pv}"></div>` : ''}</div>`;
const grp = (name, items) => `<div class="panel dgrp">${name ? `<h2>${name}</h2>` : ''}${items.join('')}</div>`;
const DITEMS = {
  soc: () => dItem('soc', '전도회 채우기', `나이에 맞게 전도회를 채웁니다. <span id="soc-st">${socState()}</span>`, `<label class="chk"><input type="checkbox" id="soc-auto" ${!DB.soc || DB.soc.on ? 'checked' : ''}> 해가 바뀌면 자동으로</label><select id="soc-year" aria-label="기준 연도">${[YEAR() - 1, YEAR(), YEAR() + 1, YEAR() + 2].map(y => `<option${y === socYear() ? ' selected' : ''}>${y}</option>`).join('')}</select><button class="btn" data-act="d-soc-fill">빈 칸만 채우기</button><button class="btn" data-act="d-soc">바뀔 분 보기</button>`, 'pv-soc', '', '', '<div class="soc-body"><h4>전도회 표</h4><div id="soc-tb"></div><p>표대로 <b>장년부 재적</b> 교인의 전도회를 채웁니다. 표의 태어난 해는 해가 바뀌면 한 해씩 저절로 옮겨집니다. 남자의 "기혼만" 전도회에 드는 기혼자는 집사 직분이 없으면 서리집사도 함께 권합니다.</p></div>'),
  mok: () => dItem('mok', '목장편성표', '교인의 목장과 셀을 채웁니다. 엑셀 · 한글 · 워드', `<label class="btn">파일 고르기<input type="file" id="d-mok" accept="${SHEET_ACCEPT}" class="vh"></label>`, 'pv-mok', `목장장 · 총무 · 셀(1-1 …) · 셀 리더 · 셀 원이 적힌 편성표를 고르면, 이름을 찾아 <b>장년부 재적</b> 교인의 목장과 셀을 채웁니다. 넣기 전에 바뀔 분을 먼저 보여 줍니다. 카드가 없는 분은 새 카드를 만들 수 있습니다.`),
  sick: () => dItem('sick', '환우 명단', '환우의 내용 · 장소를 넣습니다. 엑셀 · 한글 · 워드', '<button class="btn" data-act="sk-in">파일 고르기</button>', '', '목장 · 총무 · 셀 · 리더 · 환우 · 내용 · 전화번호가 적힌 표를 읽습니다. 넣기 전에 먼저 보여 주고, 넣으면 명단의 "환우"가 열립니다. 카드가 없는 분은 새 카드를 만들 수 있습니다.'),
  scan: () => dItem('scan', '실물 카드 스캔', `종이 교적 카드를 스캔해 교인기록카드 자리에서 봅니다. ${(([h, n]) => (n ? `지금 <b>${h}가정 · ${n}쪽</b>` : '아직 없음'))(scanCount())}`, '<label class="btn">파일 고르기<input type="file" id="d-scan" accept="image/*,.pdf" multiple class="vh"></label>', '', '사진(JPG · PNG)이나 PDF를 여러 개 고르면, 스캔을 보며 누구의 카드인지 이름을 찾아 넣습니다. 여러 장을 한 PDF로 스캔한 것도 됩니다. 파일 이름에 교인 이름이 있으면(예: 홍길동_앞.jpg) 저절로 찾아 둡니다. 전체를 보는 분만 볼 수 있습니다. <b>교적부 백업 파일에는 들어가지 않으니</b> 스캔한 원본 파일은 교회 컴퓨터에 따로 보관하세요.'),
  xls: () => dItem('xls', '교적 명단 (엑셀)', '예전 교적 명단으로 교적 카드를 만듭니다.', '<label class="btn">파일 고르기<input type="file" id="d-xls" accept=".xlsx,.xls,.csv" class="vh"></label>', 'pv-xls', `첫 줄에 칸 이름(이름 · 성별 · 생년월일 · 직분 · 세대주 · 관계 …)이 있는 엑셀 파일을 고르거나, 엑셀에서 표를 복사해 아래 칸에 붙여넣으세요. 세대주가 같은 줄은 한 가정으로 묶입니다.</p><label class="chk"><input type="checkbox" id="d-xls-lite" ${xlsLite() ? 'checked' : ''}> <b>오래된 명단</b> — 이름 · 성별 · 생년월일(음양) · 직분 · 세대주 · 가족관계 · 교적 상태만 가져오기(변동일 · 사유는 넣지 않음)</label><div class="row"><button class="btn ghost sm" data-act="d-template">빈 양식 받기</button></div><textarea class="paste" id="d-paste" placeholder="엑셀에서 복사한 표를 여기에 붙여넣기 (첫 줄은 칸 이름)" aria-label="엑셀 표 붙여넣기"></textarea><p hidden>`, '가져올 칸 · 붙여넣기 · 양식'),
  hwp: () => dItem('hwp', '주일학교 학생 명단 (한글)', '학생 카드를 사진 · 가족과 함께 만듭니다.', `<select id="hwp-dept" aria-label="넣을 부서"><option value="">부서: 파일 제목대로(없으면 나이로)</option>${DB.lists.depts.filter(d => d !== ADULT).map(d => `<option>${esc(d)}</option>`).join('')}</select><label class="btn">파일 고르기<input type="file" id="d-hwp" accept=".hwp,.hwpx" multiple class="vh"></label>`, 'pv-hwp', '주일학교에서 쓰는 한글 양식(이름 · 성별 · 생년월일 · 핸드폰 · 취미 · 학교 · 신급 · 주소 · 상담내용 · <b>사진</b> · 가족사항)을 그대로 읽습니다. <b>.hwp</b>와 <b>.hwpx</b> 모두 되고, 여러 파일을 한꺼번에 고를 수 있습니다.'),
  req: () => dItem('req', '수정 요청', '교육부 계정에서 적어 보낸 것입니다. 확인하고 누르면 반영됩니다.', '', '', '', '', '<div id="pv-req"></div>'),
  rel: () => dItem('rel', '관계가 비었거나 맞지 않는 가족', '세대주를 기준으로 적습니다. 고른 분만 바꿉니다.', '', '', '', '', '<div id="pv-rel"></div>'),
  age: () => dItem('age', '나이와 부서가 맞지 않는 분', '예전 부서에 그대로 남아 있는 아이를 찾습니다. 고른 분만 옮깁니다.', '', '', '', '', '<div id="pv-age"></div>'),
  two: () => dItem('two', '카드가 두 장으로 보이는 분', '이름과 생년월일이 같거나, 한 가정에 같은 이름이 둘인 분입니다.', '', '', '', '', '<div id="pv-two"></div>'),
  nonh: () => dItem('nonh', '교인이 아닌 분이 세대주인 가정', '비교인 · 타교인이 세대주이고, 그 집에 교인이 있습니다.', '', '', '', '', '<div id="pv-nonh"></div>'),
  cands: () => dItem('cands', '가정 합치기', '둘로 나뉜 가정, 두 번 적힌 분을 찾습니다.', '<button class="btn" data-act="d-cands">찾아보기</button>', 'pv-cands', '한 집이 둘로 나뉘어 들어간 경우(자녀의 "기타"에 적힌 부모 이름, 같은 주소)와 <b>같은 분이 두 번 적힌 경우</b>(한 가정에 같은 이름 두 줄 · 같은 식구가 두 가정에)를 찾습니다.'),
  tidy: () => dItem('tidy', '가져온 자료 다듬기', '예전 명단에서 온 카드의 되풀이된 글 · 소속 · 세례 연도를 손봅니다.', '<button class="btn" data-act="d-tidy">찾아보기</button>', 'pv-tidy', '예전 명단에서 가져온 카드를 한꺼번에 손봅니다: <b>기타 칸에 되풀이된 내용</b> 지우기, <b>소속 · 상태</b>를 지금 가져올 때와 같은 기준으로 바로잡기(결혼 · 직분 · 진급으로 부서를 떠난 분, 다른 교회로 간 분, 청년부의 기혼 · 집사), <b>세례 연도</b>를 신급 칸에 "세례(2019)"로 옮겨 적기, <b>카드에서 뺀 칸</b>(주거환경 · E-mail · 봉사기관 …)에 남은 내용 지우기. 먼저 무엇이 바뀌는지 보여 드리고, 누르기 전에는 아무것도 바꾸지 않습니다.'),
  bk: () => dItem('bk', '백업 받기', `교적 · 증명사진 · 심방 · 명부를 파일 하나로 받습니다(실물 카드 스캔은 빠짐). 마지막 백업: <b>${DB.backupAt ? esc(dayOf(DB.backupAt)) : '없음'}</b>`, '<button class="btn primary" data-act="d-backup">백업 파일 받기</button>', '', '사진도 함께 들어갑니다. 한 달에 한 번은 받아서 시놀로지의 보호 폴더에 두세요(메신저 · 메일로 보내지 않습니다).'),
  rs: () => dItem('rs', '백업 불러오기', '받아 둔 백업으로 교적부를 통째로 바꿉니다. 바꾸기 전에 먼저 보여 줍니다.', '<label class="btn">파일 고르기<input type="file" id="d-restore" accept=".json,application/json" class="vh"></label>', 'pv-restore', ''),
  wipe: () => dItem('wipe', '모두 지우기', '교적부를 통째로 비웁니다. 되돌릴 수 없으니 먼저 백업을 받으세요.', '<button class="btn danger" data-act="d-wipe">모두 지우기</button>', '', ''),
};
function renderData() {
  const pg = DPAGES[S.view], all = S.view === 'data'; if (!pg && !all) return;   // 일이 끝나기 전에 다른 화면으로 갔으면 그 화면을 덮지 않는다
  $('#main').innerHTML = `<div class="page">
  <header class="page-head"><h1>${all ? '모두' : pg[0]}</h1>${Store.kind === 'fire' ? '' : '<span class="note">체험판입니다. 자료는 이 브라우저에만 저장됩니다.</span>'}</header>
  <div class="panels one">${(all ? Object.values(DPAGES).flatMap(p => p[1].map(([n, L]) => [n || p[0], L])) : pg[1]).map(([n, L]) => grp(n, L.map(k => DITEMS[k]()))).join('')}</div></div>`;
  eduDraw();
  $$('#main details.di-more').forEach(d => { d.ontoggle = () => { DMORE[d.open ? 'add' : 'delete'](d.dataset.k); }; });
  /* 파일을 읽는 동안 다른 파일을 또 고르면, 먼저 고른 파일이 늦게 읽혀도 나중에 고른 파일의 미리 보기를 덮지 않는다(fresh() — 후속 검증 미해결 4) */
  /* 새 파일을 고르면 **그 순간** 앞 파일의 미리 보기와 실행 단추를 치운다. 새 파일을 읽지 못해도 앞 파일의 "이 백업으로 바꾸기 · 가져오기"가 남아 있지 않게(10차 발견 229).
     실행 직전에도 한 번 더 본다(fresh) — 그 미리 보기가 마지막으로 고른 파일의 것인지 */
  if ($('#d-scan')) $('#d-scan').onchange = e => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) scanIn(fs); };
  const onFile = (id, pv, fn) => { const el = $(id); if (el) el.onchange = async e => { const fs = [...e.target.files]; e.target.value = ''; if (!fs.length) return; const TURN = (S.data.turn = S.data.turn || {}), turn = (TURN[id] = (TURN[id] || 0) + 1), fresh = () => TURN[id] === turn && !!$(id);
    if ($(pv)) $(pv).innerHTML = `<div class="pv">${esc(fs[0].name)}${fs.length > 1 ? ` 등 ${fs.length}개` : ''} 파일을 읽는 중…</div>`;
    try { await fn(fs, fresh); } catch (er) { if (fresh()) { if ($(pv)) $(pv).innerHTML = `<div class="pv w">${esc(fs[0].name)} — ${esc(er.message || '파일을 읽지 못했습니다.')} 앞서 고른 파일의 미리 보기도 치웠습니다.</div>`; toast(er.message || '파일을 읽지 못했습니다.', 'bad'); } } }; };
  onFile('#d-restore', '#pv-restore', async (fs, fresh) => { let j = JSON.parse(await fs[0].text()), locked = false;
    if (j && j.kind === BK_KIND) { locked = true; if ($('#pv-restore')) $('#pv-restore').innerHTML = `<div class="pv">${esc(fs[0].name)} — 암호를 건 백업입니다. 암호를 적으면 열어 봅니다.</div>`; j = await openLockedBackup(j, fs[0].name); if (!j) { if (fresh() && $('#pv-restore')) $('#pv-restore').innerHTML = ''; return; } }
    if (fresh()) previewRestore(j, fs[0].name, fresh, locked); });
  /* 주일학교 한글 양식: 파일은 이 브라우저 안에서만 읽는다. 부서를 바꿔 고르면 읽어 둔 것으로 미리 보기를 다시 만든다 */
  onFile('#d-hwp', '#pv-hwp', async (fs, fresh) => { S.data.hwp = null; const X = await loadXLSX(), docs = []; for (const f of fs) docs.push(hwpRead(X.CFB, new Uint8Array(await f.arrayBuffer()), f.name)); if (!fresh()) return; S.data.hwp = docs; { const bd = buildHwp(docs, $('#hwp-dept').value); bd.ok = fresh; previewBundle('#pv-hwp', bd); } });
  if ($('#hwp-dept')) $('#hwp-dept').onchange = () => { if (S.data.hwp) previewBundle('#pv-hwp', buildHwp(S.data.hwp, $('#hwp-dept').value)); };
  /* 엑셀: 어느 파일의 미리 보기인지(파일 이름 · 줄 수) 보이고, 새 파일을 읽는 동안에는 앞 파일의 미리 보기 · 가져오기 단추를 치운다. 가져온 뒤에는 읽어 둔 표를 버려,
     "오래된 명단" 표시를 바꿔도 이미 가져온 파일의 미리 보기가 다시 나오지 않는다 */
  const showXls = (aoa, from) => { S.data.xls = aoa; S.data.xlsFrom = from || S.data.xlsFrom || ''; const bd = buildSheet(aoa, xlsLite()); bd.from = `${S.data.xlsFrom}${S.data.xlsFrom ? ' · ' : ''}사람 ${bd.rows}줄 · ${xlsLite() ? '오래된 명단 방식' : '모든 칸 가져오기'}`; bd.done = () => { S.data.xls = null; S.data.xlsFrom = ''; }; previewBundle('#pv-xls', bd); };
  onFile('#d-mok', '#pv-mok', async (fs, fresh) => { MK.res = null; const L = await readTables(fs[0]); if (fresh()) mkLoad(L, fs[0].name); });
  onFile('#d-xls', '#pv-xls', async (fs, fresh) => { S.data.xls = null; S.data.xlsFrom = ''; const aoa = await readSheetFile(fs[0]); if (fresh()) showXls(aoa, fs[0].name); });
  if ($('#soc-tb')) { socDraw(); $('#soc-year').onchange = () => { socDraw(); $('#pv-soc').innerHTML = ''; }; }
  if ($('#soc-auto')) $('#soc-auto').onchange = async e => { const on = e.target.checked; DB.soc = Object.assign({ on, y: 0, n: 0 }, DB.soc, { on });   /* 처음 넣기 전에 고른 것도 기억한다(25차 발견 767) */ const ok = await commit(); if ($('#soc-st')) $('#soc-st').textContent = socState(); if (ok) toast(on ? '해가 바뀌면 전도회를 자동으로 다시 정합니다.' : '전도회를 자동으로 바꾸지 않습니다.'); };
  if ($('#d-xls-lite')) $('#d-xls-lite').onchange = e => { try { localStorage.setItem('cbcs-xls', e.target.checked ? 'lite' : 'all'); } catch (er) { /* 기억하지 못해도 이번에는 고른 대로 */ } S.data.lite = e.target.checked; if (S.data.xls && $('#pv-xls').innerHTML) { try { showXls(S.data.xls); } catch (er) { $('#pv-xls').innerHTML = `<div class="pv w">${esc(er.message)}</div>`; } } };
  /* "교육부 명단 옮겨 오기"(예전 CBCS 백업 파일) 칸은 뺐다(2026-12-18 교역자). 읽는 함수(legacyFromFile · buildCBCS)는 남겨 둔다 — 시험이 교육부 명단 방식(같은 부서의 같은 이름 등)을 이것으로 본다 */
  if ($('#d-paste')) $('#d-paste').addEventListener('input', e => {
    (S.data.turn = S.data.turn || {})['#d-xls'] = ((S.data.turn || {})['#d-xls'] || 0) + 1;   // 표를 붙여 넣으면 읽고 있던 파일의 결과는 받지 않는다
    const t = e.target.value; if (!t.trim()) { $('#pv-xls').innerHTML = ''; return; }
    try { showXls(t.replace(/\r/g, '').split('\n').map(l => l.split('\t')), '붙여 넣은 표'); /* 빈 줄은 읽을 때 거른다 — 줄 번호를 원본대로 알려 주려고 */ } catch (er) { $('#pv-xls').innerHTML = `<div class="pv w">${esc(er.message)}</div>`; }
  });
}

/* 전도회 표를 화면에서 고치기: 한 줄에 "몇 년생까지"만 적는다(부터는 윗줄에서 저절로). 저장은 나이로 한다 — 해가 바뀌면 태어난 해가 한 해씩 옮겨진다.
   고치는 중인 것은 S.data.soct에 두고, "표 저장"을 눌러야 남는다. 표를 저장해도 카드의 전도회는 바뀔 분을 보고 나서 바꾼다 */
const socDirty = () => !!(S.data && S.data.soct);
const socDft = () => (S.data.soct = S.data.soct || socSort(socTb()).map(r => ({ ...r })));
function socSpan(T, r, Y) {   // 그 줄의 "부터"와 나이
  if (!(r.a >= 0)) return ['', '']; const up = T.filter(x => x.s === r.s && x !== r && x.a > r.a).map(x => x.a).sort((a, b) => a - b)[0]; return [up ? `${Y - up + 1} ~` : '~', up ? (r.a ? (up - 1 === r.a ? `${r.a}세` : `${r.a}~${up - 1}세`) : `${up - 1}세까지`) : r.a ? `${r.a}세부터` : '모두'];
}
function socDraw() {
  const box = $('#soc-tb'); if (!box) return; const Y = +$('#soc-year').value, T = S.data.soct || socSort(socTb()), own = !!(DB.soc && DB.soc.t);
  const tb = s => `<div><h4>${s}자</h4><table class="soct"><thead><tr><th>전도회</th><th>태어난 해</th><th title="${Y}년의 나이(태어난 해로만 셈)">나이</th><th>기혼만</th><th></th></tr></thead><tbody>${T.map((r, i) => [r, i]).filter(([r]) => r.s === s).map(([r, i]) => { const [fr, ag] = socSpan(T, r, Y); return `<tr data-i="${i}"><td><input data-k="n" value="${esc(r.n)}" maxlength="12" aria-label="전도회 이름"></td><td class="yr"><span>${fr}</span><input data-k="y" value="${r.raw != null ? esc(r.raw) : r.a ? Y - r.a : ''}" inputmode="numeric" maxlength="4" placeholder="끝까지" aria-label="몇 년생까지"></td><td class="ag">${ag}</td><td><input type="checkbox" data-k="w" ${r.w ? 'checked' : ''} aria-label="기혼만"></td><td><button type="button" class="soct-x" data-act="d-soct-del" data-i="${i}" aria-label="${esc(r.n || '이 줄')} 지우기" title="이 줄 지우기">✕</button></td></tr>`; }).join('')}</tbody></table><button type="button" class="btn sm" data-act="d-soct-add" data-s="${s}">+ 전도회</button></div>`;
  box.innerHTML = `<div class="soct2">${tb('남')}${tb('여')}</div><div class="row soct-b"><button type="button" class="btn primary" data-act="d-soct-save"${socDirty() ? '' : ' disabled'}>표 저장</button><button type="button" class="btn" data-act="d-soct-undo"${socDirty() ? '' : ' disabled'}>고친 것 취소</button>${own ? '<button type="button" class="btn" data-act="d-soct-first">처음 표로</button>' : ''}<span class="hint">가장 젊은 분의 태어난 해를 적으세요. 비우면 그 아래 모두입니다.</span></div>`;
  box.oninput = e => { const el = e.target, tr = el.closest('tr'); if (!tr || !el.dataset.k) return; const D = socDft(), r = D[+tr.dataset.i], k = el.dataset.k; if (k === 'n') r.n = el.value; else if (k === 'w') r.w = el.checked ? 1 : 0; else { const v = el.value.trim(); r.raw = v; r.a = !v ? 0 : /^\d{4}$/.test(v) && +v >= 1880 && +v < Y ? Y - +v : NaN; if (r.a >= 0) delete r.raw; }
    box.querySelectorAll('tr[data-i]').forEach(x => { const [fr, ag] = socSpan(D, D[+x.dataset.i], Y); x.querySelector('.yr span').textContent = fr; x.querySelector('.ag').textContent = ag; }); box.querySelectorAll('.soct-b .btn').forEach(b => { b.disabled = false; }); };
}
Object.assign(ACT, {
  'd-soct-add': el => { socDft().push({ s: el.dataset.s, n: '', a: NaN, raw: '', w: 0 }); socDraw(); const L = $$(`#soc-tb tr[data-i="${S.data.soct.length - 1}"] input`); if (L[0]) L[0].focus(); },
  'd-soct-del': el => { socDft().splice(+el.dataset.i, 1); socDraw(); },
  'd-soct-undo': () => { S.data.soct = null; socDraw(); },
  'd-soct-first': async () => { if (!(await confirmBox('처음 표로 돌릴까요?', '<p>직접 고친 표를 지우고 처음에 넣어 둔 표로 돌립니다. 카드의 전도회는 아직 바뀌지 않습니다.</p>', '처음 표로'))) return; await socTbPut(null); },
  'd-soct-save': async () => { const D = S.data.soct; if (!D) return; const bad = m => toast(m, 'bad', 6000);
    for (const r of D) { if (!r.n.trim()) return bad('이름이 빈 전도회가 있습니다. 이름을 적거나 그 줄을 지워 주세요.'); if (!(r.a >= 0) && r.raw) return bad(`${r.n} — "${r.raw}"은(는) 태어난 해가 아닙니다. 1944처럼 네 자리로 적어 주세요.`); }
    const T = D.map(r => ({ s: r.s, n: r.n.trim(), a: r.a >= 0 ? r.a : 0, w: r.w ? 1 : 0 })); if (!T.length) return bad('표가 비었습니다.');
    for (const s of ['남', '여']) { const L = T.filter(r => r.s === s), dup = L.find((r, i) => L.some((q, j) => j < i && q.a === r.a)); if (dup) return bad(dup.a ? `${s}자 표에 같은 해(${+$('#soc-year').value - dup.a}년생까지)가 두 번 있습니다.` : `${s}자 표에 태어난 해가 빈 줄이 둘입니다. 한 줄만 비울 수 있습니다.`); }
    await socTbPut(socSort(T)); },
  /* 전도회가 빈 분만 표대로(2026-12-29 교역자: "생년월일이 기입됐는데 전도회가 안 나온 교적이 있습니다 … 자동으로 채울 수 있는 버튼이 있나요?") */
  'd-soc-fill': async () => { if (socDirty()) return toast('고친 표를 먼저 저장해 주세요.', 'bad'); const L = socFill(socPeople(), +$('#soc-year').value); L.forEach(p => { const h = IDX.house.get(p.hid); if (h) h.updated = nowISO(); }); const em = socPeople().filter(p => !String(p.society || '').trim() && !p.socBy).length;
    const ok = L.length ? await commit() : true; if (!$('#soc-st')) return; $('#soc-st').textContent = socState(); if (em) ACT['d-soc'](); else $('#pv-soc').innerHTML = ''; if (ok) toast(L.length ? `전도회가 빈 ${L.length}명을 채웠습니다.${em ? ` ${em}명은 정할 수 없어 아래에 보였습니다.` : ''}` : em ? `저절로 채울 분은 없습니다. 빈 ${em}명은 아래에서 확인해 주세요.` : '전도회가 빈 분이 없습니다.', '', 7000); },
});
async function socTbPut(t) {
  const was = clone(DB.soc), gone = [...new Set([...((was && was.old) || []), ...socNames()])], on = $('#soc-auto') ? $('#soc-auto').checked : true; socPut({ on }); if (t) DB.soc.t = t; else delete DB.soc.t; const now = socNames(), old = gone.filter(n => !now.includes(n) && !SOC0.some(r => r.n === n)); if (old.length) DB.soc.old = old; else delete DB.soc.old;
  const dft = S.data.soct; S.data.soct = null; const ok = await commit(); if (!ok) { DB.soc = was; S.data.soct = dft; if ($('#soc-tb')) socDraw(); return; } if (!$('#soc-tb')) return; socDraw(); $('#soc-st').textContent = socState(); ACT['d-soc'](); toast('전도회 표를 저장했습니다. 아래에서 바뀔 분을 확인하고 바꾸세요.', '', 7000);
}

/* ---------- 설정(전체를 보는 분) ---------- 처음 화면의 월간 계획 연결, 고르는 목록, 사용자 승인(js/staff.js). 자료를 넣고 빼는 일은 "자료"에 둔다 */
function renderSettings() {
  $('#main').innerHTML = `<div class="page">
  <header class="page-head"><h1>설정</h1></header>
  <div class="panels">
    ${ME.admin ? `<div class="panel" id="p-staff">${staffHTML()}</div>` : ''}
    <div class="panel" id="p-cal"><h2>월간 계획 (구글 캘린더)</h2><p>처음 화면에 이번 달 계획을 달력으로 보여 줍니다. 장년부 화면에는 장년부 캘린더가, 교육부 화면과 교육부서 계정에는 교육부 캘린더만 보입니다.</p>
      ${(c => ['a', 'e'].map(k => `<div class="calrow"><span>${calSideName(k)}</span><b id="cal-state${k === 'e' ? '-e' : ''}">${c[k] ? '연결됨' : '연결 안 됨'}</b>${c[k] ? `<button class="btn sm" data-act="d-cal-off" data-side="${k}">연결 끊기</button>` : ''}</div>`).join(''))(calParts(DB.cal))}
      <details class="how"><summary>연결하기 · 주소 바꾸기 <span class="hint">— 처음 한 번, 구글 캘린더를 관리하는 분이 합니다</span></summary>
      ${(c => ['a', 'e'].map(k => `<label class="callab" for="cal-url${k === 'e' ? '-e' : ''}">${calSideName(k)} 캘린더를 읽는 웹 앱 주소</label><div class="calin"><input id="cal-url${k === 'e' ? '-e' : ''}" class="addr" type="url" placeholder="https://script.google.com/macros/s/…/exec" value="${esc(c[k])}" autocomplete="off" spellcheck="false"><button class="btn primary" data-act="d-cal-save" data-side="${k}">연결</button></div>`).join(''))(calParts(DB.cal))}
      <div class="row" style="margin-top:8px"><button class="btn ghost" data-act="d-cal-code">넣을 코드 보기</button></div>
      <ol class="steps"><li>그 캘린더를 볼 수 있는 구글 계정으로 <b>script.google.com</b>에 들어가 <b>새 프로젝트</b>를 만듭니다.</li><li><b>넣을 코드 보기</b>의 코드를 복사해, 원래 있던 내용을 지우고 붙여넣습니다. 맨 위 <b>CALENDARS</b>(장년부) · <b>EDU_CALENDARS</b>(교육부)에 캘린더 이름을 적습니다. 그 계정으로 내주지 않을 쪽은 <b>[]</b>로 비웁니다.</li><li><b>배포 → 새 배포 → 유형: 웹 앱</b>에서 실행은 <b>나</b>, 액세스 권한은 <b>모든 사용자</b>로 배포합니다(구글 화면에 적힌 이름입니다. 달력의 일정을 읽어 오는 설정일 뿐, 교적부의 로그인과는 상관없습니다).</li><li>나온 <b>웹 앱 주소</b>(…/exec로 끝남)를 위의 맞는 칸에 붙여넣고 <b>연결</b>을 누릅니다. 한 계정에서 두 캘린더를 다 볼 수 있으면 같은 주소를 두 칸에 적어도 됩니다.</li><li>전에 연결해 둔 장년부 웹 앱은 그대로 두어도 됩니다. 그 웹 앱으로 교육부 캘린더도 내주려면 코드를 새로 붙여넣고 <b>배포 관리 → 수정 → 새 버전</b>으로 다시 배포합니다(주소는 그대로).</li></ol></details>
      <div id="pv-cal"></div></div>
    <div class="pstack">
    <div class="panel"><h2>고르는 목록</h2><p>쉼표로 나눠 적습니다. 적은 순서대로 화면에 나옵니다.</p>
      <div class="lists">${Object.keys(LIST_LABEL).map(k => `<label for="ls-${k}">${LIST_LABEL[k]}</label><input id="ls-${k}" value="${esc(DB.lists[k].join(', '))}" autocomplete="off">`).join('')}</div>
      <div class="row" style="margin-top:10px"><button class="btn" data-act="d-lists">목록 저장</button></div></div>
    ${ME.admin ? '' : `<div class="panel" id="p-staff">${staffHTML()}</div>`}
    </div>
  </div></div>`;   /* 관리자: 사용자 승인을 맨 앞에(승인 요청이 첫 화면에 보이게 — 15차 발견 418). 관리자가 아니면 지금 계정만 보이는 칸이라 전처럼 아래에 */
}

/* ---------- 백업 ----------
   백업 파일은 암호 없이 받는다(2026-12-18 교역자: 받을 때 암호를 넣는 것이 불편하다 — 받지 않기로 함).
   그 전에 잠깐(같은 날 한 시간 남짓) 암호를 걸어 받은 백업이 있을 수 있어, 그런 파일을 불러올 때만 받을 때 정한 암호를 묻는다 */
const BK_KIND = 'cbcs-gyojeok-backup-locked';
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function bkOpen(j, pw) { const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']), key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: unb64(j.salt), iterations: j.iter }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(j.iv) }, key, unb64(j.data)))); }   // 암호가 틀리면 여기서 실패한다
/* 암호를 건 백업을 연다: 암호를 묻고, 틀리면 다시 묻는다. 취소하면 null */
async function openLockedBackup(j, fname) {
  let msg = '';
  for (;;) {
    const pw = await ask('백업 파일의 암호', `<p>${fname ? `<b>${esc(fname)}</b>은(는) ` : ''}암호를 걸어 받은 백업입니다. 받을 때 정한 암호를 적어 주세요.</p><input type="password" id="bk-in" class="search" autocomplete="off" aria-label="백업 암호"><p class="w" style="min-height:1.4em">${esc(msg)}</p>`,
      [{ label: '열기', cls: 'primary', val: () => $('#bk-in').value || STAY }, { label: '취소', cls: 'ghost', val: null }]);
    if (pw == null) return null;
    try { return await bkOpen(j, pw); } catch (e) { msg = '암호가 맞지 않습니다(또는 파일이 깨졌습니다). 다시 적어 주세요.'; }
  }
}
async function doBackup() {
  const photos = {};
  try { const all = await Store.photoAll(), ids = photoIds(); for (const id in all) if (ids.has(id) && all[id]) photos[id] = all[id]; }
  catch (e) { toast('사진을 읽지 못해 백업을 받지 못했습니다. 인터넷을 확인하고 다시 해 주세요.', 'bad'); return false; }
  DB.backupAt = nowISO(); const done = commit(); logAct('백업 받기', DB.people.length);
  download(`${DB.church} 교적부 백업 ${today()}.json`, JSON.stringify({ kind: 'cbcs-gyojeok-backup', v: 2, saved: DB.backupAt, db: { church: DB.church, lists: DB.lists, ...(DB.soc ? { soc: DB.soc } : {}), houses: DB.houses.map(h => ({ id: h.id, address: h.address, tel: h.tel, housing: h.housing, updated: h.updated })), people: DB.people, visits: DB.visits, reg: DB.reg, ...(BOOKS ? { att: DB.att, reports: DB.reports, books: 1 } : {}) }, photos }), 'application/json');
  return done;
}
/* 12/16 첫 시제품(파일 한 장짜리)의 백업을 지금 짜임으로 바꾼다 */
function upgradeV1(o) {
  const db = blankDB(), join = a => a.filter(Boolean).join(' / ');
  db.houses = (o.houses || []).map(h => ({ id: h.id, address: h.address || '', tel: h.tel || '', housing: h.housing || '', updated: h.updated || nowISO() }));
  db.people = (o.people || []).map(p => Object.assign(P0(), {
    id: p.id, hid: p.hid, ord: p.ord || 0, rel: p.rel || '', name: p.name || '', hanja: p.hanja || '', sex: p.sex || '', birth: p.birth || '', lunar: !!p.lunar, phone: p.phone || '', email: p.email || '', dept: p.dept || '', parish: p.parish || '', group: p.group || '',
    faith: BAPTIZED.includes(faithKind(p.faith)) ? withYear(p.faith, p.bapDate) : normFaith(p.faith), office: p.office || '', service: p.service || '', job: p.job || '', jobTel: p.jobTel || '', hobby: p.hobby || '', edu: p.edu || '', guide: p.guide || '', religion: p.religion || '', made: p.regDate || '',
    career: '',   // 수상경력(첫 시제품에는 없던 칸). 시제품의 신앙 기록은 기타 칸으로
    status: STATUSES.includes(stIn(p.status)) ? stIn(p.status) : '재적', statusDate: p.statusDate || '', statusNote: p.statusNote || '', note: join([p.note, p.married && '결혼: ' + p.married + (p.wedDate ? ' ' + p.wedDate : ''), p.guardian && '보호자 ' + p.guardian, p.career, p.regKind && p.regKind + ' 등록', p.prevChurch && '전 교회 ' + p.prevChurch, (p.bapChurch || p.bapBy || (p.bapDate && !BAPTIZED.includes(faithKind(p.faith)))) && '세례 ' + [p.bapDate, p.bapChurch, p.bapBy].filter(Boolean).join(' '), p.officeDate && (p.office || '직분') + ' ' + p.officeDate]),
  }));
  (o.houses || []).forEach(h => { const f = db.people.filter(p => p.hid === h.id).sort((a, b) => a.ord - b.ord), head = f.find(p => p.rel === '세대주') || f[0]; if (!head) return; if (h.no) head.no = String(h.no); if (h.made && !head.made) head.made = h.made; if (h.note) head.note = join([head.note, h.note]); });
  db.visits = (o.visits || []).map(v => ({ id: v.id, hid: v.hid, date: v.date || '', by: v.by || '', bible: v.bible || '', hymn: v.hymn || '', text: [v.kind && '[' + v.kind + ']', v.text].filter(Boolean).join(' '), pray: v.pray || '' }));
  if (o.lists) ['depts', 'faiths', 'offices', 'rels'].forEach(k => { if (Array.isArray(o.lists[k]) && o.lists[k].length) db.lists[k] = o.lists[k]; });
  return db;
}
function previewRestore(j, fname, fresh, locked) {
  if (!j || j.kind !== 'cbcs-gyojeok-backup' || !j.db || !Array.isArray(j.db.people)) throw new Error('교적부 백업 파일이 아닙니다.');
  const nd = fixDB(j.v === 2 ? clone(j.db) : upgradeV1(j.db)), ph = (j.v === 2 && j.photos) || {}, nph = nd.people.filter(p => p.photo && ph[p.id]).length;
  $('#pv-restore').innerHTML = `<div class="pv"><b>${esc(dayOf(j.saved))}</b>에 받은 백업 — ${nd.houses.length}가정 · ${nd.people.length}명 · 심방 ${nd.visits.length}건${regCount(nd.reg) ? ` · 명부 ${regCount(nd.reg)}줄` : ''}${nd.att.length || nd.reports.length ? ` · 출석부 ${nd.att.length}주 · 보고서 ${nd.reports.length}건` : ''}${nph ? ` · 사진 ${nph}장` : ''}${j.v === 2 ? '' : ' (첫 시제품 백업을 지금 짜임으로 바꿔 넣습니다)'}${fname ? `<div class="pv-from">${esc(fname)}${locked ? ' · 암호를 건 백업' : ''}</div>` : ''}<div class="row" style="margin-top:8px"><button class="btn primary sm" id="rs-go">이 백업으로 바꾸기</button><button class="btn ghost sm" id="rs-x">취소</button></div></div>`;
  $('#rs-x').onclick = () => { $('#pv-restore').innerHTML = ''; };
  $('#rs-go').onclick = async () => {
    if (fresh && !fresh()) { $('#pv-restore').innerHTML = ''; return toast('그 뒤에 다른 파일을 골랐습니다. 백업 파일을 다시 고르세요.', 'bad'); }   // 마지막으로 고른 파일의 미리 보기가 아니면 바꾸지 않는다
    const has = DB.people.length > 0;
    const keepIds = new Set(nd.people.map(p => p.id)), cur = DB.people.filter(p => scanOf(p).length), lose = cur.filter(p => !keepIds.has(p.id)).reduce((s, p) => s + scanOf(p).length, 0), kept = scanCount()[1] - lose, miss = nd.people.filter(p => scanOf(p).length && !scanOf(IDX.person.get(p.id)).length).length, part = nd.people.map(p => { const c = scanOf(IDX.person.get(p.id)); return c.length ? scanOf(p).filter(x => !c.some(y => y.k === x.k)).length : 0; }).filter(Boolean);
    const scl = lose || kept || miss || part.length ? `<p>실물 카드 스캔은 백업에 들어 있지 않습니다. ${[kept && `지금 있는 ${kept}쪽은 그대로 두고`, lose && `<b>백업에 없는 분의 ${lose}쪽은 지워집니다</b>`, miss && `${miss}명의 카드는 스캔을 다시 넣어야 합니다`, part.length && `${part.length}명은 백업 때 있던 ${part.reduce((a, b) => a + b, 0)}쪽이 지금 없습니다`].filter(Boolean).join(', ')}.</p>` : '';
    const a = await ask('백업으로 바꿀까요?', `<p>지금 교적부(${DB.houses.length}가정 · ${DB.people.length}명 · 심방 ${DB.visits.length}건)를 <b>모두 지우고</b> ${fname ? `<b>${esc(fname)}</b> — ` : ''}${esc(dayOf(j.saved))}에 받은 백업(<b>${nd.houses.length}가정 · ${nd.people.length}명 · 심방 ${nd.visits.length}건</b>)으로 바꿉니다.${Store.kind === 'fire' ? ' 함께 쓰는 모든 분의 화면이 바뀝니다.' : ''}</p>${scl}`, [...(has ? [{ label: '지금 것을 백업 받고 바꾸기', cls: 'primary', val: 'b' }] : []), { label: has ? '그냥 바꾸기' : '바꾸기', cls: has ? 'danger' : 'primary', val: 'y' }, { label: '취소', cls: 'ghost', val: null }]);
    if (!a) return; if (fresh && !fresh()) { $('#pv-restore').innerHTML = ''; return toast('그 뒤에 다른 파일을 골랐습니다. 백업 파일을 다시 고르세요.', 'bad'); } if (a === 'b' && !(await doBackup())) return;
    DB.houses = nd.houses; DB.people = nd.people; DB.visits = nd.visits; DB.lists = nd.lists; const hasReg = regCount(nd.reg) > 0; if (hasReg) DB.reg = nd.reg;   /* 명부가 없는 예전 백업이면 지금 명부를 그대로 둔다 */ if (nd.att.length || nd.reports.length || DEMO) { const ks = snaps().filter(r => !nd.reports.some(x => x.id === r.id)); DB.att = nd.att; DB.reports = [...nd.reports, ...ks]; }   /* 해마다 남긴 연말의 모습은 백업에 없어도 그대로 둔다 */   /* 출석부 · 보고서도 마찬가지 */ if (nd.soc) DB.soc = nd.soc; DB.shadows = []; Object.assign(S, { hid: null, mid: null, r: null, q: '' });
    DB.people.forEach(p => { const c = IDX.person.get(p.id), L = scanOf(c); if (L.length) p.scan = L; else delete p.scan; });   // 실물 카드는 백업에 그림이 들어 있지 않다 — 지금 있는 것만 잇는다(없는 그림을 있는 것처럼 세지 않는다)
    PHOTO.clear(); DB.people.forEach(p => { if (!p.photo) return; if (ph[p.id]) { Store.photoQueue(p.id, ph[p.id]); PHOTO.put(p.id, p.photo, ph[p.id]); } else p.photo = ''; });   // 사진: 백업에 든 것만 되살린다
    ROLL.y = 0; let ok = await commit(); if (ok && hasReg) { try { await Store.regAll(DB.reg); } catch (e) { ok = false; toast('명부를 되살리지 못했습니다. ' + Store.why(e), 'bad'); } } render(); if (ok) { toast('백업 내용으로 바꿨습니다.'); yearRoll(); }
  };
}

/* ---------- 가져온 묶음을 지금 교적부에 더하기 ----------
   같은 사람(이름 + 생년월일)이 이미 있으면 새로 만들지 않고 빈 칸만 채운다.
   이미 있는 사람들로만 이루어진 가정(예: 자녀만 있는 가정)이 새 가정에 통째로 들어 있으면 새 가정으로 합친다. */
/* 가져온 묶음(b)을 교적부에 넣는다. trace(Map)를 주면 사람마다 어떻게 되었는지 적어 준다(미리 보기용).
   이미 있는 사람 찾기:
   ① 이름 + 생년월일(일까지)이 같다 — 같은 사람.
   ② 이름이 같고 생년월일이 어긋나지 않으면서, 휴대폰이나 집 주소가 같거나 ①로 닿은 가정 안에 있다 — 같은 사람으로 "본다"(미리 보기에서 한 명씩 묻는다).
      · 후보가 여럿이면 점수가 가장 높은 분과 짝짓는다: 닿은 가정 안 > 휴대폰 같음 > 주소 같음 > 관계 같음. (먼저 눈에 띈 사람이 아니라 가장 잘 맞는 사람)
      · 미리 보기에 처음 보여 준 표시(켜짐 · 꺼짐)를 굳혀 둔다(b.fix). 사람이 끄면 어떤 길로도 그 사람과 합치지 않고 새 사람으로, 켜면 그분과 합친다. 한 줄을 바꿔도 다른 줄은 그대로다.
      · 성별이 다르거나, 같은 집인데 관계의 세대가 다르거나(배우자 ↔ 딸), 가릴 수 없으면(가장 좋은 짝짓기가 여럿) 합치지 않는다 — 사람이 표시를 켜야 합친다.
      · 이번에 함께 가져오는 사람끼리는 쓰지 않고, 이미 다른 줄과 짝지은 분은 다시 쓰지 않는다. 줄의 순서는 결과에 영향을 주지 않는다.
   닿은 가정의 세대주와 가져온 가족의 세대주가 다른 사람이면 ②는 믿지 않고 새 가정으로 둔다. */
function applyBundle(b, trace) {
  reindex();
  const nm = v => String(v || '').replace(/\s/g, ''), aK = v => nm(v).replace(/(\d+)동(\d+)호?/g, '$1-$2').replace(/(\d)호$/, '$1');
  const bOK = (x, y) => !x || !y || x.startsWith(y) || y.startsWith(x);   // 생년월일이 서로 어긋나지 않는다(한쪽이 비었거나 연도만 있는 것 포함)
  const byName = new Map(), added = new Map(), rank = new Map(), key = p => nm(p.name) + '|' + p.birth; DB.people.forEach((p, n) => { const k = nm(p.name); if (!byName.has(k)) byName.set(k, []); byName.get(k).push(p); rank.set(p, n); });
  const byLink = new Map(); DB.people.forEach(e => (e.links || []).forEach(v => { if (!byLink.has(v)) byLink.set(v, []); byLink.get(v).push(e); }));   // 줄의 표시(links) → 그 표시가 남아 있는 카드들. 이름이 달라도 찾는다(사람이 직접 고른 카드 — 후속 검증 미해결 2)
  const houseOf = hid => DB.houses.find(x => x.id === hid), addrOf = e => { const h = houseOf(e.hid) || {}; return aK(h.address || h._addr); },   // _addr: 오래된 명단에서 근거로만 쓰는 주소(끝에 지운다)
     fill = (H, h) => { if (H) ['address', 'tel', 'housing'].forEach(k => { if (!H[k] && h[k]) { H[k] = h[k]; H.updated = now; } }); };
  const usedNo = new Set(DB.people.map(p => noKey(p.no)).filter(Boolean)); b.people.forEach(p => { p.no = normNo(p.no); { const left = societyLeft(p); p.note = tidyNote([p.note, left && `예전 봉사기관의 전도회: ${left}`].filter(Boolean).join(' / ')); } p.society = societyOf(p); p.training = normTrain(p.training); p.office = normOffice(p.office); DROPPED.forEach(k => { p[k] = ''; }); }); b.houses.forEach(h => { h.housing = ''; });   // 카드에서 뺀 칸(주거환경 · E-mail · 봉사기관 · 수상경력 · 직위 · 직장 전화 · 학력)은 어느 가져오기에서도 넣지 않는다
  const res = { houses: 0, people: 0, filled: 0, joined: 0, visits: 0, merged: 0, split: 0, wed: 0, addr: 0, kept: 0 }, now = nowISO(), touch = hid => { const h = houseOf(hid); if (h) h.updated = now; }, fix = b.fix || new Map();
  const mark = (p, o) => { if (trace) trace.set(p.id, o); }, headName = hid => { const f = DB.people.filter(x => x.hid === hid).sort((x, y) => x.ord - y.ord), hd = f.find(x => x.rel === '세대주') || f[0]; return hd ? hd.name : ''; };
  const VNAME = { date: '심방년월일', by: '심방자', bible: '성경', hymn: '찬송', text: '심방소견', pray: '기도요청제목' };
  const vOld = new Map(DB.visits.map(v => [v.id, VKEYS.map(k => vv(v, k)).join('\u0001')])), vStat = { rows: 0, dup: 0, old: 0, hit: new Set() };   // 가져오기 전의 심방 기록 — 새 기록 · 보완은 끝에 앞뒤를 견주어 센다(줄이 들어온 순서와 상관없게, 10차 발견 206)
  const rowKey = new Map(b.people.map(p => [p.id, nm(p.name) + '/' + (p.birth || '')]));   // 심방일이 적힌 줄의 사람
  /* 그 줄이 적힌 집의 주소(짧은 표시) — 심방의 출처에 '사람@주소'로 붙인다. 분가할 때 옛집의 기록이 "그 집에 살 때 적은 것"인지 가린다(14차 발견 350) */
  const adH = a => { let h = 5381; for (let k = 0; k < a.length; k++) h = ((h << 5) + h + a.charCodeAt(k)) >>> 0; return h.toString(36).slice(0, 5); };
  const rowAd = new Map(); { const hb = new Map(b.houses.map(h => [h.id, h])); b.people.forEach(p => { const ho = hb.get(p.hid) || {}, a = aK(ho.address || ho._addr); if (a) rowAd.set(p.id, adH(a)); }); }
  const srcOf = v => [...new Set((v._src || []).map(id => rowKey.get(id) && rowKey.get(id) + (rowAd.has(id) ? '@' + rowAd.get(id) : '')).filter(Boolean))];
  /* 같은 기록이 이미 있으면 이 줄의 출처를 그 기록에 더한다 — 어느 줄이 먼저 왔든 같은 출처가 남게(14차 발견 349) */
  const addSrc = (o, v) => { const t = srcOf(v); if (!t.length || !o.src) return; const all = [...new Set(o.src.split(',').concat(t))].sort().join(','); if (all !== o.src && all.length <= 300) { o.src = all; touch(o.hid); } };
  const addVisit = (v, hid) => { vStat.rows++; if (v._src && !v.src) v.src = srcOf(v).sort().join(','); { const cov = DB.visits.find(x => x.hid === hid && coversVisit(x, v)); if (cov) { addSrc(cov, v); if (vOld.has(cov.id)) vStat.dup++; return; } }   // 전부터 있던 기록과 같으면 되풀이(dup), 이번에 넣은 기록과 같으면 "한 건으로 정리"로 센다
    /* 이미 있는 기록이 이 줄의 일부만 적은 것이면 그 기록을 채운다. 그런 기록이 여럿이면(심방자만 적은 줄 · 성경과 찬송만 적은 줄) 모두 이 줄 하나에 들어 있는 것이므로 하나로 모은다 —
       어느 줄이 먼저 왔든 결과가 같게(9차 발견 143). 채운 것은 "새 심방"이 아니라 "보완"으로 따로 세고 무엇을 채웠는지 적어 둔다(169) */
    const parts = DB.visits.filter(x => x.hid === hid && coversVisit(v, x)).sort((m, n) => vOld.has(n.id) - vOld.has(m.id));   // 전부터 있던 기록을 남긴다
    if (parts.length) { const part = parts[0]; if (vOld.has(part.id)) vStat.old++; const got = VKEYS.filter(k => !vv(part, k) && vv(v, k)); got.forEach(k => { part[k] = v[k]; }); if (parts.length > 1) { const gone = new Set(parts.slice(1)); DB.visits = DB.visits.filter(x => !gone.has(x)); }
      if ((got.length || parts.length > 1) && vOld.has(part.id)) { vStat.hit.add(part.id); (res.vfills = res.vfills || []).push(`${headName(hid)} 가정 ${part.date} 심방: ${got.map(k => `${VNAME[k] || k}(빈 칸 → ${String(v[k]).length > 20 ? String(v[k]).slice(0, 20) + '…' : v[k]})`).join(' · ')}${got.length ? '을(를) 채움' : ''}${parts.length > 1 ? `${got.length ? ', ' : ''}나뉘어 있던 ${parts.length}건을 한 건으로` : ''}`); touch(hid); } return; }
    v.hid = hid; DB.visits.push(v); touch(hid); };   // 같은 날 같은 내용은 다시 넣지 않는다
  /* 가정이 합쳐질 때 심방 기록을 옮긴다. 같은 날 같은 내용이 이미 있으면 버린다(되풀이해 가져와도 늘지 않게) */
  const moveVisits = moveVisitsTo;   // 모든 칸이 같은 기록만 하나로 본다(core.js)
  /* 견줄 때 보여 줄 "이미 있는 사람"의 모습 — 빈 칸을 채우기 전에 적어 둔다(채운 뒤에 적으면 없던 생년월일이 원래 있던 것처럼 보인다) */
  const brief = e => `${e.name} ${e.birth || '(생년월일 없음)'}`, shape = e => ({ eid: e.id, name: e.name, eaddr: (houseOf(e.hid) || {}).address || '', to: brief(e), full: brief(e) + (e.rel ? ` · ${e.rel}` : '') + (e.phone ? ` · ${e.phone}` : ''), house: headName(e.hid) });
  /* 관계의 세대(세대주 · 배우자 0, 자녀 1, 손주 2, 부모 -1, 조부모 -2). 같은 집에서 세대가 다르면 이름이 같아도 다른 사람이기 쉽다 */
  const gen = r => { r = String(r || ''); return !r ? null : r === '세대주' || REL_SPOUSE.includes(r) ? 0 : /손자|손녀|손주/.test(r) ? 2 : /조부|조모|할아버지|할머니/.test(r) ? -2 : /아들|딸|자녀|며느리|사위|장남|차남|장녀|차녀|조카/.test(r) ? 1 : /^(부|모|아버지|어머니|장인|장모|시부|시모|시아버지|시어머니)$/.test(r) ? -1 : null; };
  /* 가져온 세대주(hv: 교적부에서 찾은 그분)가 그 집의 세대주가 아닐 때(아들 · 딸 · 며느리 · 사위 · 부 · 모), 함께 온 가족의 관계를 그 집 세대주 기준으로 바꾼 것
     (아들의 배우자 → 며느리, 아들의 자녀 → 손자 · 손녀). 나이 차가 열다섯 살이 안 되면 그 사람의 자녀가 아니라 형제자매다 → 손주로 바꾸지 않는다 */
  const relVia = (hv, p) => {
    const pos = hv ? hv.rel || '세대주' : '세대주', r = p.rel || ''; if (pos === '세대주' || !r) return r; const sp = REL_SPOUSE.includes(r), f = p.sex === '여' || kidSex(r) === '여', m = p.sex === '남' || kidSex(r) === '남', kid = isKid(r) && !sibSure(hv, p);   /* 나이 차가 열두 살 이하이면 부모 · 자식일 수 없다(형제자매 묶음) → 손주로 바꾸지 않는다. 열세 ~ 열다섯 살 차이는 가릴 수 없다 — 명단에 "○○의 아들"로 적힌 것을 세대주의 자녀로 바꿔 적지 않는다(10차 발견 190) */
    if (isKid(pos) && (r === '형제' || r === '자매')) return r === '자매' || p.sex === '여' ? '딸' : '아들';   // 그 집 아들 · 딸의 형제자매 = 그 집의 아들 · 딸
    if (isKid(pos)) return sp ? (p.sex === '남' ? '사위' : p.sex === '여' ? '며느리' : hv.sex === '여' ? '사위' : '며느리') : kid ? (f ? '손녀' : m ? '손자' : '손주') : r;
    if (pos === '며느리' || pos === '사위') return sp ? (pos === '사위' ? '딸' : '아들') : kid ? (f ? '손녀' : m ? '손자' : '손주') : r;
    if (pos === '부' || pos === '모') return sp ? (pos === '부' ? '모' : '부') : kid ? (f ? '자매' : m ? '형제' : r) : r;
    return r;
  };
  /* 이 가족의 세대주로 교적부에서 찾은 분: 세대주 줄이 짝지은 분, 세대주 줄이 없으면 세대주 이름으로 찾아 둔 분(x.headE) */
  const headE = x => { const hi = x.inc.findIndex(q => q.rel === '세대주'); return hi >= 0 ? x.dup[hi] : x.headE || null; };
  const relIn = (x, p, e) => { const hv = x && headE(x); return hv && hv !== e && p.rel !== '세대주' && e.hid === hv.hid ? relVia(hv, p) : p.rel; };   // 그분과 같은 집에 있는 사람과 견줄 때만 바꾼다
  /* 다른 가정의 자녀인가(8차 발견 100): 이 줄은 자녀 줄이고, 가져온 가족에 부모(세대주 · 배우자)가 적혀 있는데 그 이름이 그분의 집 누구와도 같지 않고, 그 집에도 부모가 따로 있다.
     부모가 적히지 않은 명단(교육부 명단의 형제자매 묶음)에는 쓰지 않는다 — 그런 줄을 모두 새 카드로 만들지 않게 */
  const strangers = (x, p, e) => { if (!x || lead(p) || grownE(e)) return false;   /* 그분이 자기 가정의 세대주(배우자)이면 다른 집 명단의 가족 줄(아들 · 딸 · 며느리 · 사위 · 보호자 …)과 어긋나지 않는다(분가한 자녀 · 며느리, 9차 발견 153 · 154) */ const a = x.inc.filter(q => q !== p && (lead(q) || (GKID.test(p.rel || '') && (isKid(q.rel) || /^(며느리|사위)$/.test(q.rel || '')))) && q.name).map(q => nm(q.name));   /* 손주 줄: 그 줄의 아들 · 며느리가 따로 세운 가정에 있으면 그 집의 자녀다(분가해 넣은 명단을 다시 넣어도 늘지 않게 — 463) */ if (!a.length || (x.headE && x.headE.hid === e.hid)) return false;
    const mem = DB.people.filter(o => o.hid === e.hid && o !== e); return mem.some(lead) && !mem.some(o => a.includes(nm(o.name))); };
  const PARENTS = '이름은 같지만 부모(세대주)가 다른 가정의 자녀입니다';
  const doubt = (p, e, home, x) => { const pr = relIn(x, p, e); return p.sex && e.sex && p.sex !== e.sex ? '성별이 다름' : strangers(x, p, e) ? PARENTS : home && p.rel !== '세대주' && gen(pr) != null && gen(e.rel) != null && gen(pr) !== gen(e.rel) ? `관계가 다름(${e.rel} ↔ ${pr})` : ''; };   // 명단의 "본인"은 교적부에서 누구의 아들 · 딸일 수 있다(8차 발견 107) → 세대가 다르다고 물리지 않는다
  const ids = new Map(); res.ids = ids;   // 가져온 사람의 id → 교적부에 들어간 사람의 id(사진을 넣을 때 쓴다)
  const taken = new Set(), asks = new Map(), filled = new Set();   // taken: 이번에 이미 짝지은 분 / asks: 합치지 않고 물어볼 것(사람 id → 견준 분 · 까닭) / filled: 빈 칸이 채워진 사람
  const ckey = p => [p.rel, p.sex, p.birth, p.phone, p.note, p.job, p.school, p.office, p.faith, p.email].join('\u0001');   // 줄의 내용 — 차례를 정해야 할 때 "적힌 순서"가 아니라 이것으로 정한다
  const sexBad = (p, e) => !!(p.sex && e.sex && p.sex !== e.sex);
  /* 자기 가정을 이룬 어른: 세대주(배우자)이고 열아홉 살이 넘었거나(생년을 모르면 그 가정에 다른 식구가 있음) */
  const grownE = e => !!e && (e.rel === '세대주' || REL_SPOUSE.includes(e.rel)) && (yr(e.birth) ? !tooYoung({ birth: e.birth }) : DB.people.some(o => o.hid === e.hid && o !== e));
  const yr = v => (/^(19|20)\d{2}/.test(v || '') ? +v.slice(0, 4) : 0), sibAge = (a, c) => !!(a && c) && gapOver15(a.birth, c.birth, a.lunar, c.lunar) === false, sibSure = (a, c) => { if (!(a && c) || !yr(a.birth) || !yr(c.birth)) return false; if (b.roster) return yr(c.birth) - yr(a.birth) <= 12;
    /* 그 밖의 명단: 열 해를 넘지 않는 것이 확실할 때만 틀림없는 형제자매다 — 날짜를 다 알면 날짜로, 연도만 알면 연도 차 9 이하. "○○의 아들"로 적힌 열 해 남짓 차이(1981-01-01 ↔ 1991-12-31)는 형제로 바꾸지 않고 명단대로 둔다(가족 관계에서 "확인 필요" — 14차 발견 287) */
    const full = v => /^\d{4}-\d{2}-\d{2}$/.test(v || ''); if (full(a.birth) && full(c.birth)) { const d = new Date(a.birth + 'T00:00:00Z'); d.setUTCFullYear(d.getUTCFullYear() + 10); return new Date(c.birth + 'T00:00:00Z') <= d; } return yr(c.birth) - yr(a.birth) <= 9; }, /* 틀림없는 형제자매: 학생 명단은 열두 살 이하, 그 밖의 명단은 열 살 이하 차이(열한 살부터는 명단에 아들로 적힌 대로 두고 확인받는다 — 11차 발견 246) */ sibDoubt = (a, c) => sibAge(a, c) && !sibSure(a, c);   // sibSure: 틀림없는 형제자매 · sibDoubt: 부모 · 자식인지 가릴 수 없는 나이 차(열세 ~ 열다섯 살, 음력 · 양력이 섞인 경계)   // 부모 · 자식이라기엔 나이가 가깝다
  /* 자기 가정(세대주 · 배우자)이 따로 있는 사람이 이 명단의 다른 가정(부모 집)의 가족 줄에도 적혀 있으면 — 이름 + 생년월일(일까지), 성별이 어긋나지 않음 —
     가족 줄은 빼고 자기 가정의 줄 하나로 본다. 두 줄을 다 넣으면 가져올 때마다 분가와 합치기가 되풀이되고 심방 기록이 늘어난다 */
  /* 표시에는 그 줄이 어느 가정의 줄인지(세대주의 이름 · 생년월일 + 그 가족의 이름들)도 넣는다 — 이름만 적힌 자녀 줄이 다른 가정의 같은 이름 자녀와 같은 표시가 되지 않게(8차 발견 103) */
  const hctx = new Map(); { const G = new Map(); b.people.forEach(q => { if (!G.has(q.hid)) G.set(q.hid, []); G.get(q.hid).push(q); }); G.forEach((f, hid) => { const hd = f.find(q => q.rel === '세대주'); hctx.set(hid, (hd ? nm(hd.name) + '/' + (hd.birth || '') : '') + '#' + f.map(q => nm(q.name)).sort().join('+')); }); }
  /* 표시는 'c'(이 줄로 만든 카드) · 'x'(다른 사람)로 시작하는 다른 표시와 헷갈리지 않게, c · x로 시작하면 앞에 q를 붙인다(12차 발견 284).
     예전에 그런 표시를 저장해 둔 카드는 그 줄을 다시 만날 때 새 꼴로 바꿔 적는다(legacy) — 다른 카드의 표시는 건드리지 않는다 */
  const NOFILL = ['id', 'hid', 'ord', 'status', 'lunar', 'rel', 'no', 'links', 'pa', 'ma', 'paBy', 'maBy', 'note', 'name', 'birth', 'sex', 'dept', 'photo'];
  const legacy = new Set(), relabel = (old, now) => { if (legacy.has(now)) return; legacy.add(now); const fx = v => (v === old ? now : v === 'c' + old ? 'c' + now : v === 'x~' + old ? 'x~' + now : v), fb = by => (by && by[0] === 'f' ? 'f' + by.slice(1).split('+').map(t => (t === old ? now : t)).join('+') : by);
    DB.people.forEach(q => { if (q.links && q.links.some(v => v === old || v === 'c' + old || v === 'x~' + old)) q.links = q.links.map(fx); if (q.paBy) q.paBy = fb(q.paBy); if (q.maBy) q.maBy = fb(q.maBy); });
    /* 찾아보기 표(byLink)도 새 꼴로 옮긴다 — 처음 미리 보기부터 전에 고른 카드를 알아보게(13차 발견 319) */
    [[old, now], ['c' + old, 'c' + now]].forEach(([a, z]) => { const L = byLink.get(a); if (!L) return; byLink.set(z, [...new Set([...(byLink.get(z) || []), ...L])]); byLink.delete(a); }); };
  const sigOf = (ak, p) => { const t = [nm(p.name), p.birth || '', p.phone || p._ph || '', ak || '', p.rel || '', p.sex || '', hctx.get(p.hid) || ''].join('|'); let h = 5381; for (let k = 0; k < t.length; k++) h = ((h << 5) + h + t.charCodeAt(k)) >>> 0; const r = h.toString(36); if (!/^[cx]/.test(r)) return r; relabel(r, 'q' + r); return 'q' + r; };
  /* 느슨한 표시: 함께 적힌 식구(hctx)를 빼고 만든 것 — "다른 사람"으로 정한 줄은 이것도 남겨, 식구 일부만 다시 보내도 그 결정을 알아본다(13차 발견 317) */
  const looseOf = (ak, p) => { const t = [nm(p.name), p.birth || '', p.phone || p._ph || '', ak || '', p.rel || '', p.sex || ''].join('|'); let h = 5381; for (let k = 0; k < t.length; k++) h = ((h << 5) + h + t.charCodeAt(k)) >>> 0; return 'l' + h.toString(36); };
  /* 줄마다의 표시(아무것도 바꾸기 전의 것). 이 줄로 이은 부모 카드에는 'f' + 이 표시를 적어 둔다(paBy · maBy) — 나중에 이 줄을 "다른 사람"으로 정하면 이 줄이 이은 선만 끊는다(10차 발견 180) */
  /* 다른 줄의 배우자 · 부 · 모 칸에서 온 연락처 · 직분(_fills): 보류하지 않은 줄의 것만 채운다(13차 발견 314). 줄의 표시를 만들기 전에 — 예전과 같은 표시가 나오게 */
  { const sk = new Set(b.people.filter(p => (fix.get(p.id) || {}).skip).map(p => p.id)), hs = new Set(b.people.filter(p => sk.has(p.id) && p.rel === '세대주').map(p => p.hid)), off = id => sk.has(id) || b.people.some(p => p.id === id && hs.has(p.hid));
    b.people.forEach(q => { (q._fills || []).forEach(f => { if (off(f.from)) return; if (!q.phone && f.tel) q.phone = f.tel; if (!q.office && f.office) q.office = f.office; }); delete q._fills; }); }
  const rowSig = new Map(); { const hb0 = new Map(b.houses.map(h => [h.id, h])); b.people.forEach(q => { const ho = hb0.get(q.hid) || {}; rowSig.set(q.id, sigOf(aK(ho.address || ho._addr), q)); }); }
  /* 관계의 근거(부모 ↔ 자녀): 가져온 가정의 세대주 · 그 배우자 줄과 그 가정의 아들 · 딸 줄. 중복 줄을 접거나 그분의 가정이 따로 있어도 이 근거는 남겨 두었다가,
     다 넣은 뒤 교적부에 들어간 사람의 id로 다시 잇는다(kinEv → 맨 끝). 가정을 합치는 근거로는 쓰지 않는다 — 사람 · 지금 가정 · 가족 관계는 따로 본다.
     부모 · 자식이라기엔 나이가 가까우면(열다섯 살 미만) 잇지 않는다 */
  let kinKeep = 0; const kinEv = [], kinWho = new Set(), liveOf = id => (b.live && b.live.get(id)) || '';   // liveOf: 미리 보기에서 고른 "한 가정으로 / 따로 두 가정"(줄의 id → 'one' | 'two')
  { const G = new Map(); b.people.forEach(q => { if (!G.has(q.hid)) G.set(q.hid, []); G.get(q.hid).push(q); });
    /* "아들 · 딸"은 세대주를 기준으로 적힌 말이다 → 세대주만 부모로 본다. 세대주의 배우자는 친부모가 아닐 수 있어(재혼) 저절로 잇지 않는다(9차 발견 155).
       세대주의 "부 · 모"로 적힌 줄은 세대주의 부모다 */
    G.forEach(f => { const hd = f.find(q => q.rel === '세대주'); if (!hd) return;
      f.forEach(c => { if (c === hd) return; if (isKid(c.rel)) { if (!sibAge(hd, c)) kinEv.push({ c: c.id, a: hd.id, k: hd.sex === '여' ? 'ma' : hd.sex === '남' ? 'pa' : '' }); }   /* 세대주의 성별이 비어 있으면 아버지인지 어머니인지 알 수 없다 → 잇지 않고 알린다(10차 발견 194) */
        else if (/^(부|아버지|모|어머니)$/.test(c.rel || '') && !sibAge(c, hd)) kinEv.push({ c: hd.id, a: c.id, k: /^(모|어머니)$/.test(c.rel) ? 'ma' : 'pa' }); }); }); }
  const xMate = e => (e.links || []).filter(v => v[0] === 'x').map(v => IDX.person.get(v.slice(1))).filter(q => q && nm(q.name) === nm(e.name));   // 이 카드와 "다른 사람"으로 정해 둔 같은 이름의 카드들
  const xHome = (hd, p) => (!hd || !hd.name ? [] : (byName.get(nm(p.name)) || []).filter(e => xMate(e).length && bOK(e.birth, p.birth) && !sexBad(p, e) && DB.people.some(m => m.hid === e.hid && m !== e && nm(m.name) === nm(hd.name) && bOK(m.birth, hd.birth) && !sexBad(hd, m))));   // 그 집의 어른은 이름뿐 아니라 생년월일 · 성별도 어긋나지 않아야 한다 — 이름만 같은 다른 아버지의 집에 예전 결정을 옮겨 쓰지 않는다(10차 발견 184)
  /* 본인 휴대폰인가: 그 번호를 다른 이름의 사람(교적부 · 이 명단)이 쓰지 않는다. 부모와 자녀가 함께 쓰는 번호는 "같은 사람"의 근거가 못 된다(독립 검증 우선 1) */
  const telBy = new Map(), telOf = p => p.phone || p._ph || ''; { const put = (t, n) => { if (!t || !n) return; if (!telBy.has(t)) telBy.set(t, new Set()); telBy.get(t).add(nm(n)); }; DB.people.forEach(p => put(p.phone, p.name)); b.people.forEach(p => put(telOf(p), p.name)); }
  const ownTel = (t, name) => !!t && [...(telBy.get(t) || [])].every(n => n === nm(name));
  const TELDIFF = '이름 · 생년월일은 같지만 휴대폰이 다릅니다 — 같은 분이면 켜세요', NAMEONLY = '이름만 같습니다(다른 가정의 세대주 · 배우자) — 같은 분이면 켜세요', SHARED = '이름과 전화가 같지만 이 번호는 다른 분도 씁니다 — 같은 분이면 켜세요', PARLINK = '부모 카드로 이어 둔 분', LINKED = '전에 같은 사람으로 정한 줄', PARDIFF = '이름 · 생년월일은 같지만 그분의 카드에는 다른 분이 부모 카드로 이어져 있습니다 — 같은 분이면 켜세요', REVNAME = '이름만 같습니다(교적부에서는 다른 세대주의 자녀로 있는 분) — 같은 분이면 켜세요', XMATE = '이름이 같은 다른 분의 카드가 따로 있습니다(전에 "다른 사람"으로 정한 짝) — 어느 분의 줄인지 확인하세요';
  /* 이번에는 보류: 미리 보기에서 보류로 둔 줄은 이번에 넣지 않는다. 보류한 줄이 세대주이면 그 가족도 함께 미룬다(세대주 없이 들어가지 않게) */
  const skipped = new Map(); { const sk = new Set(b.people.filter(p => (fix.get(p.id) || {}).skip).map(p => p.id)), hs = new Set(b.people.filter(p => sk.has(p.id) && p.rel === '세대주').map(p => p.hid));
    b.people.forEach(p => { if (sk.has(p.id)) skipped.set(p.id, 'self'); else if (hs.has(p.hid)) skipped.set(p.id, 'head'); });
    if (skipped.size) { b.people = b.people.filter(p => !skipped.has(p.id)); const alive = new Set(b.people.map(p => p.hid)); b.visits = b.visits.filter(v => alive.has(v.hid) && !(v._from && skipped.has(v._from)) && !(v._src && v._src.length && v._src.every(id => skipped.has(id))));   /* 보류한 줄에서만 읽은 심방일은 넣지 않는다(12차 발견 271) */
      b.people = b.people.filter(p => !(p._fromRow && skipped.has(p._fromRow)));   /* 보류한 줄의 배우자 · 부 · 모 칸으로 만든 가족도 함께 미룬다(273) */
      b.houses.forEach(h => { if (!h._rows) return; const live = h._rows.filter(r => !skipped.has(r.id)), pick = k => (live.find(r => r[k]) || {})[k] || ''; if (live.length === h._rows.length) return; if (b.lite) h._addr = pick('a'); else { h.address = pick('a'); h.tel = pick('t'); h.housing = pick('hs'); } });   /* 보류한 줄만 가진 주소 · 집전화로 가정의 빈 칸을 채우지 않는다(272) */ } }   // 보류한 줄의 최근 심방일로 만든 기록도 넣지 않는다
  /* 한 명단 안에서 한 사람이 두 가정에 적힌 경우(부모 집의 가족 줄 o ↔ 자기 가정의 세대주 · 배우자 줄 own): 같은 사람이면 자기 가정의 줄 하나로 본다.
     두 줄을 다 넣으면 가져올 때마다 분가와 합치기가 되풀이되고 심방 기록이 늘어난다. 다만 저절로 정해 버리지 않는다 — 미리 보기에 한 줄씩 보이고 바꿀 수 있다(b.fix의 tw 줄).
     · strong(기본: 같은 사람): 이름 + 생년월일(일까지)이 같고 어긋나는 것이 없다 / 본인 휴대폰이 같다 / 교적부에서 그분이 지금 그 부모와 한 집에 있다 / 전에 같은 사람으로 정한 줄이다.
     · clash(기본: 이번에는 보류): 이름 + 생년월일은 같은데 두 줄의 휴대폰이 다르다.
     · weak(기본: 다른 사람 · 새 카드): 이름만 같다(생년월일이 한쪽에만 있음) · 함께 쓰는 번호만 같다.
     한 사람으로 보지 않는 동안에는 메모 · 빈 칸 · 부모와의 선을 옮기지 않는다(독립 검증 우선 1). folds: 같은 사람으로 본 줄의 표시 — 그분의 카드에 남겨 다시 가져올 때도 알아본다 */
  const reask = b.reask || new Set(), xp = new Map();   // xp: 전에 "다른 사람"으로 정한 짝을 따라 묻지 않고 넣는 줄(줄 id → 그 카드) — 미리 보기에 보이고 "다시 정하기"를 누르면(reask) 처음처럼 묻는다(10차 발견 230)
  const twLive = new Map();   // 한 명단의 두 줄(부모 집의 자녀 줄 ↔ 자기 가정의 세대주 줄)로 "어느 가정에 둘지"를 이미 고르게 한 분 — 세대주 줄에서 또 묻지 않는다(11차 발견 245)
  const foldKid = new Map();   // 접은 줄 가운데 아들 · 딸 줄의 표시(남은 줄의 id → 표시들) — 분가 · 혼인으로 옮길 때 부모와의 선의 근거로 쓴다(13차 발견 285)
  const twins = new Map(), folds = [], twAsk = new Map(), twNot = [], twOne = new Map(), deny = [], joins = [], revoke = [];   // deny: 사람이 "이 명단의 그 줄과 다른 사람"으로 정한 줄 · joins: 사람이 같은 사람으로 정한 줄(따로 만든 카드가 있으면 합친다) · revoke: 지울 예전 표시
  { const G = new Map(), rk = p => (p.rel === '세대주' ? 0 : REL_SPOUSE.includes(p.rel) ? 1 : 2), hn = new Map(), hb = new Map(b.houses.map(h => [h.id, h]));
    const sgOf = o => { const ho = hb.get(o.hid) || {}; return sigOf(aK(ho.address || ho._addr), o); }, named = o => byName.get(nm(o.name)) || [];
    const ld = q => q.rel === '세대주' || REL_SPOUSE.includes(q.rel), headRow = o => b.people.find(q => q.hid === o.hid && q.rel === '세대주' && q !== o) || null;
    /* 교적부의 카드 e가 이 명단의 own 줄(자기 가정의 세대주 · 배우자 줄)이 가리킬 카드일 수 있는가: 이름이 같고(또는 own 줄로 만들었거나 own 줄에 이어 둔 카드),
       배우자가 서로 다르지 않고(둘 다 있을 때), 전화와 주소가 모두 다르지도 않다. 이름 · 생년월일이 같은 "다른 집"의 세대주에게 예전 결정을 옮겨 쓰지 않는다(후속 검증 새 발견 5) */
    const fits = (e, own) => { if (nm(e.name) !== nm(own.name)) { const L = e.links || []; if (!L.length) return false; const so = sgOf(own); if (!L.includes(so) && !L.includes('c' + so)) return false; } if (sexBad(own, e) || !bOK(e.birth, own.birth)) return false;
      const a = b.people.find(m => m.hid === own.hid && m !== own && ld(m)), c = DB.people.find(m => m.hid === e.hid && m !== e && ld(m)); if (ld(e) && a && c && nm(a.name) !== nm(c.name)) return false;
      const ho = hb.get(own.hid) || {}, ak = aK(ho.address || ho._addr), ea = addrOf(e), t = telOf(own); return !(t && e.phone && t !== e.phone && ak && ea && ak !== ea); };
    const known = (own, sg) => (byLink.get(sg) || []).some(e => fits(e, own));   // 전에 이 줄을 그분(own 줄이 가리키는 카드)으로 정했다
    const elsewhere = (own, sg) => { const L = byLink.get(sg) || []; return L.length > 0 && !L.some(e => fits(e, own)); };   // 전에 이 줄을 다른 카드로 정해 두었다(직접 고른 카드 · 다른 집의 동명이인) → own 줄과 견주지 않는다
    /* own 줄이 가리킬 카드에 이어 둔 부모 카드: 1 = 이 줄의 세대주(hd)가 이어져 있다(다듬기에서 정리한 분 — 가족 줄의 수가 달라져도 알아본다, 새 발견 4) · -1 = 다른 분이 이어져 있다(새 발견 6) · 0 = 모른다 */
    const parCard = (own, hd) => { if (!hd) return 0; const ks = hd.sex === '여' ? ['ma'] : hd.sex === '남' ? ['pa'] : ['pa', 'ma']; let r = 0; DB.people.forEach(e => { if (r === 1 || !ld(e) || !fits(e, own)) return; ks.forEach(k => { const q = e[k] && IDX.person.get(e[k]); if (q && r !== 1) r = nm(q.name) === nm(hd.name) && bOK(q.birth, hd.birth) ? 1 : ks.length === 1 ? -1 : r; }); }); return r; };
    const apartCard = (o, sg) => named(o).some(e => (e.links || []).includes('c' + sg) && (e.links || []).some(v => v[0] === 'x' && named(o).some(q => q.id === v.slice(1))));   // 전에 이 줄을 "다른 사람"으로 정해 따로 만든 카드가 있다 → 다시 묻지 않는다
    const apartHome = o => { const hd = b.people.find(q => q.hid === o.hid && q.rel === '세대주' && q !== o); return !!hd && xHome(hd, o).length === 1; };   // 교적부에 이 줄의 카드가 "다른 사람"으로 정해져 따로 있다(9차 발견 161)
    b.people.forEach(p => { if (p.rel === '세대주') hn.set(p.hid, p.name); if (p.name && p.birth && p.birth.length === 10) { const k = key(p); if (!G.has(k)) G.set(k, []); G.get(k).push(p); } });
    const foldIn = (o, own, tw) => { if (isKid(o.rel) && rowSig.get(o.id)) foldKid.set(own.id, (foldKid.get(own.id) || []).concat(rowSig.get(o.id)));
      for (const f in o) { if (['id', 'hid', 'ord', 'rel', 'status', 'note', 'lunar'].includes(f)) continue; if (o[f] && !own[f]) own[f] = o[f]; }
      if (own.status === '비교인' && o.status === '재적') own.status = '재적'; if (o.note) own.note = tidyNote([own.note, o.note].filter(Boolean).join(' / ')); twins.set(o.id, { own, hid: o.hid, house: hn.get(own.hid) || own.name, tw: tw || null }); };
    const briefRow = q => `${q.name} ${q.birth || '(생년월일 없음)'}${q.rel ? ' · ' + q.rel : ''}${q.phone ? ' · ' + q.phone : ''}`;
    /* 같은 주소의 3대(9차 발견 150): 부모 집의 아들 · 딸 줄과 자기 가정(세대주)의 줄이 **같은 주소**이면 한 집에 사는 것이다 → 자기 가정의 식구를 부모 집으로 옮겨 적고
       (배우자 → 며느리 · 사위, 자녀 → 손주) 부모 집의 줄 하나로 본다. 부모부터 넣든 자녀 가정부터 넣든 한 파일로 넣든 같은 모습이 되게. 미리 보기에서 "따로 두 가정"으로 바꿀 수 있다 */
    const joinFold = (o, own, tw) => { b.people.forEach(q => { if (q.hid === own.hid && q !== own) { q.rel = relVia(o, q); q.hid = o.hid; q.ord = 100 + q.ord; } });
      for (const f in own) { if (['id', 'hid', 'ord', 'rel', 'status', 'note', 'lunar'].includes(f)) continue; if (own[f] && !o[f]) o[f] = own[f]; }
      if (o.status === '비교인' && own.status === '재적') o.status = '재적'; if (own.note) o.note = tidyNote([o.note, own.note].filter(Boolean).join(' / ')); twins.set(own.id, { own: o, hid: own.hid, house: hn.get(o.hid) || o.name, tw: null }); twOne.set(o.id, tw); };
    const decide = (o, own, kind, why, sg) => {
      const f = fix.get(o.id); if (f && !f.tw && !f.hint) return;   // 이 줄은 사람이 교적부의 카드를 직접 골랐다 → 그 결정이 먼저다
      const ho = hb.get(o.hid) || {}, hw = hb.get(own.hid) || {}, same = !b.lite && !!aK(ho.address) && aK(ho.address) === aK(hw.address), hdO = b.people.find(q => q.hid === o.hid && q.rel === '세대주' && q !== o);
      /* 주소가 같아도 저절로 한 가정으로 묶지 않는 경우: 교적부에 이미 두 가정으로 따로 있다(전에 "분가 유지"로 정했다 — 10차 발견 189) · 자기 가정의 자녀 줄이 부모 · 자식이라기엔 나이가 가깝다(묶으면 관계를 바꿔 적어야 한다 — 190) */
      const parNow = hdO ? named(hdO).filter(q => q.rel === '세대주' && bOK(q.birth, hdO.birth) && !sexBad(hdO, q)) : [], apartNow = parNow.length > 0 && DB.people.some(e => ld(e) && fits(e, own) && !parNow.some(q => q.hid === e.hid));
      const doubtKid = b.people.some(q => q.hid === own.hid && q !== own && isKid(q.rel) && (b.roster ? sibDoubt(own, q) : sibAge(own, q)));   // 일반 명단은 열 살 이하 차이도 저절로 한 집으로 묶지 않는다 — 묶으면 명단에 아들로 적힌 분이 형제가 된다(12차 발견 287)
      /* 결혼한 자녀는 주소가 같아도 카드로는 분가한다 — 묻지 않고, 까닭(이혼 뒤 합가 · 명단의 실수)도 따지지 않는다(2026-12-22 교역자 결정, 463) */
      const marOwn = marriedNote(own) || !!own._wed || b.people.some(q => q.hid === own.hid && q !== own && (REL_SPOUSE.includes(q.rel) || isKid(q.rel))) && !doubtKid;
      const pick0 = liveOf(o.id), pick = apartNow && pick0 === 'one' ? 'two' : pick0, liv = isKid(o.rel) && own.rel === '세대주' && !!hdO && !twins.has(hdO.id) && !sibAge(hdO, o) && !marOwn && (same || pick) ? pick || (apartNow || doubtKid ? 'two' : 'one') : '';   // 교적부에 이미 따로 두 가정으로 있으면 여기서 한 가정으로 합치지 않는다 — 합치려면 카드에서(11차 발견 244)
      const sgo = sgOf(o), mc = (byLink.get('c' + sgo) || []).filter(c => !ld(c)), mine = !!f && !f.auto;   // mc: 교적부에 이 줄로 따로 만들어 둔 카드 · mine: 사람이 직접 정한 줄
      let made = mc.length === 1 && DB.people.some(e => e !== mc[0] && ld(e) && fits(e, own)) ? { name: mc[0].name, house: headName(mc[0].hid), photo: !!mc[0].photo } : null;   /* 세대주 줄이 가리킬 카드가 따로 있을 때만 "두 장을 합친다" — 그 카드 한 장뿐이면 합칠 것이 없다(13차 발견 323) */
      /* 이 줄로 만든 카드는 없지만, 생년월일 같은 칸을 고친 "비슷한 줄"로 만든 카드가 그 부모의 집에 남아 있다 — 같은 줄인지 확실하지 않으므로 합치지 않고 알리기만 한다(11차 발견 239) */
      if (!made && hdO) { const so = sgOf(own), soft = named(o).filter(c => !ld(c) && (c.links || []).some(v => v[0] === 'c') && !(c.links || []).some(v => v === so || v === 'c' + so) && DB.people.some(m => m.hid === c.hid && m.rel === '세대주' && nm(m.name) === nm(hdO.name) && bOK(m.birth, hdO.birth)) && DB.people.some(e => ld(e) && e.hid !== c.hid && fits(e, own)));
        if (soft.length === 1) made = { name: soft[0].name, house: headName(soft[0].hid), photo: !!soft[0].photo, soft: true }; }
      const tw = { id: own.id, name: own.name, full: briefRow(own), house: hn.get(own.hid) || own.name, why, kind, hold: kind === 'clash', live: liv ? { kind: 'twin', now: liv, same, into: hdO.name, apart: apartNow } : null, made };
      if (f ? !!f.on : kind === 'strong') { if (liv) twLive.set(own.id, { oid: o.id, now: liv }); if (sg || mine) folds.push([own, sg || sgo, mine, o.id]); if (liv === 'one') joinFold(o, own, tw); else foldIn(o, own, tw); }
      else { o._apart = true; twAsk.set(o.id, tw); if (mine) { twNot.push([o.id, own.id]); deny.push({ o, own, sg: sgo }); } }   // 따로 둔다(사람이 그렇게 정했으면 두 카드에 "다른 사람" 표시를 남기고, 전에 같은 사람으로 이어 둔 것을 물린다)
    };
    G.forEach(g => { if (g.length < 2) return; const own = g.filter(p => rk(p) < 2).sort((x, y) => rk(x) - rk(y) || (ckey(x) < ckey(y) ? -1 : 1))[0]; if (!own) return;
      g.forEach(o => { if (o === own || rk(o) < 2 || o.hid === own.hid || sexBad(o, own)) return; const sg = sgOf(o); if (!reask.has(o.id) && (apartCard(o, sg) || apartHome(o))) { o._apart = true; xp.set(o.id, 1); return; }
        if (elsewhere(own, sg)) return;
        const pc = isKid(o.rel) ? parCard(own, headRow(o)) : 0, lk = known(own, sg), kn = lk || pc === 1, td = !!telOf(o) && !!telOf(own) && telOf(o) !== telOf(own), clash = !kn && (pc === -1 || td);
        decide(o, own, clash ? 'clash' : 'strong', lk ? LINKED : pc === 1 ? PARLINK : pc === -1 ? PARDIFF : td ? TELDIFF : '', clash || kn ? sg : null); }); });
    /* 같은 가정 안에 이름 + 생년월일(일까지)이 같은 줄이 둘이면 한 사람이다(같은 학생이 든 파일 두 개를 함께 고른 경우). 먼저 적힌 줄 하나로 본다 */
    G.forEach(g => { const live = g.filter(p => !twins.has(p.id)); live.forEach((o, n) => { if (twins.has(o.id)) return; const own = live.slice(0, n).find(q => q.hid === o.hid && !twins.has(q.id) && !sexBad(o, q) && !(o._apart && q._apart)); if (own) foldIn(o, own); }); });   // 명단을 읽을 때 다른 사람으로 따로 둔 두 줄은 한 사람으로 접지 않는다(258)
    /* 생년월일이 한쪽 줄에만 있는 경우: 부모 집의 자녀 줄(생년월일이 없거나 연도만)과 자기 가정의 세대주(배우자) 줄.
       근거가 있으면 strong, 없으면(이름만 같거나 함께 쓰는 번호만 같음) weak — 나이가 맞지 않으면(부모와 열다섯 살 미만 차이) 묻지도 않는다 */
    { const owns = b.people.filter(p => rk(p) < 2 && p.name && !twins.has(p.id));
      b.people.forEach(o => { if (twins.has(o.id) || rk(o) < 2 || !o.name || (o.birth && o.birth.length === 10)) return; const hd = b.people.find(q => q.hid === o.hid && q.rel === '세대주' && q !== o);
        const sg = sgOf(o); if (!reask.has(o.id) && (apartCard(o, sg) || apartHome(o))) { xp.set(o.id, 1); return; }
        const all = owns.filter(w => w.hid !== o.hid && nm(w.name) === nm(o.name) && bOK(w.birth, o.birth) && !sexBad(o, w) && !elsewhere(w, sg));
        const why = w => (!!telOf(o) && telOf(o) === telOf(w) && ownTel(telOf(o), o.name) ? '본인 휴대폰이 같음' : known(w, sg) ? LINKED : isKid(o.rel) && parCard(w, hd) === 1 ? PARLINK :
          !!w.birth && w.birth.length === 10 && !!hd && DB.people.some(e => nm(e.name) === nm(w.name) && e.birth === w.birth && DB.people.some(m => m.hid === e.hid && m !== e && nm(m.name) === nm(hd.name) && bOK(m.birth, hd.birth))) ? '교적부에서 지금 그 부모와 한 집에 있는 분' : '');
        const cs = all.filter(why);
        if (cs.length === 1) return decide(o, cs[0], 'strong', why(cs[0]), sg);
        if (cs.length || all.length !== 1 || !isKid(o.rel) || !hd) return;
        const w = all[0], minor = q => !!yr(q.birth) && YEAR() - yr(q.birth) < 19; if (gapOver15(hd.birth, w.birth, hd.lunar, w.lunar) === false || minor(o) || minor(w) || parCard(w, hd) === -1) return;   // 열아홉 살이 안 된 사람은 다른 가정의 세대주(배우자)일 수 없다 — 학생 명단의 같은 이름을 묻지 않는다
        decide(o, w, 'weak', !!telOf(o) && telOf(o) === telOf(w) ? SHARED : NAMEONLY, sg); }); }
    if (twins.size) { b.people = b.people.filter(p => !twins.has(p.id)); const alive = new Set(b.people.map(p => p.hid)); twins.forEach(t => { if (!alive.has(t.hid)) b.visits.forEach(v => { if (v.hid === t.hid) v.hid = t.own.hid; }); }); }
  }
  const byH = new Map(), visH = new Map();
  b.people.forEach(p => { if (!byH.has(p.hid)) byH.set(p.hid, []); byH.get(p.hid).push(p); });
  b.visits.forEach(v => { if (!visH.has(v.hid)) visH.set(v.hid, []); visH.get(v.hid).push(v); });
  /* 짝짓기는 "명단 전체"를 놓고 먼저 끝낸 다음에 넣는다 — 줄의 순서에 따라 결과가 달라지지 않게, 견주는 모습이 채우기 전의 것이게.
     가정마다의 상태: dup(짝지은 기존 사람) · how(어떻게) · was(그때의 모습) · sc(얼마나 잘 맞는지) · ch(빈 칸을 채웠는지) · held(합치지 않기로 한 줄) · used(이 가족이 이미 쓴 사람) */
  const HS = b.houses.map(h => { const inc = byH.get(h.id) || [], off = inc.some(p => { const f = fix.get(p.id); return !!f && !!f.hint && !f.use; }), hint = off ? null : h._to, hintWhy = h._why || ''; delete h._to; delete h._why;   // off: 미리 보기에서 "그 가정에 넣지 않음"으로 풀었다
    const headE = h._head && !off ? IDX.person.get(h._head) || null : null; delete h._head; return { h, inc, hint, hintWhy, headE, ak: aK(h.address || h._addr), real: aK(h.address), used: new Set(), held: new Set(), up: new Set(), liveAsk: new Map(), dup: inc.map(() => null), how: inc.map(() => ''), was: inc.map(() => null), sc: inc.map(() => 0), ch: inc.map(() => false), clash: false }; }).filter(x => x.inc.length);
  /* 'x~' + 줄의 표시: 사람이 이 줄을 이 카드와 "다른 사람"으로 정했다 — 가정을 통째로 미뤄 새 카드가 생기지 않았어도 다음에 저절로 다시 짝짓지 않는다(12차 발견 238) */
  /* 이 줄의 휴대폰 · 주소가 이름 · 생년월일이 맞는 카드 가운데 **한 장만** 가리키는가 — 두 카드에 같이 적힌 번호 · 주소는 어느 분인지 가리는 근거가 못 된다(14차 발견 256 · 354) */
  const sameOnes = p => (byName.get(nm(p.name)) || []).filter(e => bOK(e.birth, p.birth)), uniqTel = p => { const t = telOf(p); return !!t && sameOnes(p).filter(e => e.phone === t).length <= 1; }, uniqAd = (x, p) => !!x.ak && sameOnes(p).filter(e => addrOf(e) === x.ak).length <= 1;
  const denied = (x, p, e) => (e.links || []).includes('x~' + sigOf(x.ak, p)), deniedL = (x, p, e) => !denied(x, p, e) && (e.links || []).includes('x~' + looseOf(x.ak, p)), cand = (x, p) => (byName.get(nm(p.name)) || []).filter(e => !x.used.has(e) && !denied(x, p, e));
  /* 이름 · 생년월일이 같아도 다른 사람으로 볼 근거: 둘 다 그 집의 세대주(배우자)인데 배우자(세대주) 이름이 서로 다르고(둘 다 있음), 주소가 같다고 확인되지도 않는다 */
  const lead = q => q.rel === '세대주' || REL_SPOUSE.includes(q.rel), mate = (L, q) => L.find(o => o !== q && (q.rel === '세대주' ? REL_SPOUSE.includes(o.rel) : o.rel === '세대주'));
  const otherHome = (x, i, e) => { const p = x.inc[i]; if (!lead(p) || !lead(e)) return false; const a = mate(x.inc, p), c = mate(DB.people.filter(o => o.hid === e.hid), e); if (!a || !c || nm(a.name) === nm(c.name)) return false; return !(x.ak && addrOf(e) && x.ak === addrOf(e)); };   // 배우자가 다르고, 같은 주소라고 확인되지도 않는다(8차 발견 98: 주소를 모르는 오래된 명단에서도 합치지 않는다)
  /* 사람이 미리 보기에서 "같은 사람"으로 정한 줄의 표시(이름 · 생년월일 · 전화 · 주소 · 관계 · 성별을 섞은 짧은 값). 그분의 카드(links)에 남겨 두었다가 같은 줄이 다시 오면 알아본다 */
  const linkNew = [];
  const take = (x, i, e, w, why, sc) => { x.dup[i] = e; x.how[i] = w; x.sc[i] = sc || 0; x.was[i] = Object.assign(shape(e), { why: why || '' }); x.used.add(e); taken.add(e); };
  const hold = (x, i, e, why, more) => { x.held.add(i); asks.set(x.inc[i].id, Object.assign(shape(e), { why }, more || null)); };   // more: { away: 분가한 자녀의 줄로 보이는 것, hold: 근거가 엇갈려 기본을 보류로 둘 것 }   // 합치지 않는다 → 새 사람으로(미리 보기에서 묻는다)
  const HOME = '이름 · 생년월일이 같지만 배우자가 다른 가정입니다', CROSS = '이름 · 생년월일이 같은 분이 여럿이고 휴대폰 · 주소 · 가족이 서로 다른 분을 가리킵니다', WHO2 = '이름 · 생년월일이 같은 분이 여럿이라 가릴 수 없음', MEMO = '이 줄의 메모가 이분의 기타 칸에 이미 있습니다 — 같은 분이면 켜세요', OTHERHEAD = '세대주가 다른 가정에 있는 분';
  const SEX = '성별이 다름', TAKEN = '이 명단의 다른 줄이 먼저 이분과 짝지어졌습니다', WHO = '이름이 같은 분이 여럿이라 가릴 수 없음', ROWS = '이 명단에 같은 조건의 줄이 여럿이라 가릴 수 없음';
  /* 이 줄의 기타가 그분의 기타 칸에 이미 다 들어 있다 = 전에 같은 사람으로 넣었던 줄 */
  const seen = (p, e) => { const t = String(p.note || '').split(' / ').filter(Boolean), has = new Set(String(e.note || '').split(' / ')); return t.length > 0 && t.every(v => has.has(v)); };
  /* 이 가족이 이미 들어 있는 가정: ①로 닿은 가정 → 세대주 이름으로 찾아 둔 가정 → ②로 닿은 가정 */
  /* 분가한 자녀의 줄(away): 이 가족에 세대주 줄이 있고, 이 줄은 아들 · 딸 줄인데 짝지은 분은 "다른 가정"의 세대주(배우자)다.
     그분의 가정은 이 가족이 들어갈 가정이 아니다 — 그 집에 부모를 넣거나 그분을 다시 자녀로 돌려놓지 않는다. 그분의 가정 · 배우자 · 자녀 · 심방은 그대로 두고 부모와의 선만 남긴다(kinEv) */
  const awayRaw = (x, i) => { const p = x.inc[i], e = x.dup[i]; if (!e || lead(p) || !grownE(e)) return false; const hi = x.inc.findIndex(q => q.rel === '세대주'); if (hi < 0 || hi === i) return false; const he = x.dup[hi]; return !(he && he.hid === e.hid); }, away = (x, i) => awayRaw(x, i) && !x.up.has(i);
  /* 짝짓기 전에 가늠하는 "분가한 자녀의 줄": 이 줄은 아들 · 딸 줄이고 그분(e)은 다른 가정의 세대주(배우자)이며, 그 집에 이 가족의 세대주와 이름이 같은 사람이 없다 */
  const awayLike = (x, p, e) => { if (lead(p) || !grownE(e)) return false; const hd = x.inc.find(q => q.rel === '세대주'); return !!hd && hd !== p && !DB.people.some(m => m.hid === e.hid && m !== e && nm(m.name) === nm(hd.name)); };
  /* 나이로 보아 그 부모의 자녀일 수 있는가: 가져온 세대주보다 열다섯 살 넘게 어리고, 그분의 집에 있는 자녀보다 열다섯 살 넘게 위다(둘 다 생년을 알 때만 따진다) */
  const agesOK = (x, p, e) => { const hd = x.inc.find(q => q.rel === '세대주'), y = [e.birth, p.birth].find(v => yr(v)); if (y && tooYoung({ birth: y })) return false;   /* 만 18세 — 처음 분가할 때와 같은 잣대(23차 발견 750) */   /* 열아홉 살이 안 된 사람은 다른 가정의 세대주(배우자)일 수 없다 */ const by = yr(e.birth) ? e.birth : p.birth; if (hd && gapOver15(hd.birth, by) === false) return false; return !DB.people.some(m => m.hid === e.hid && isKid(m.rel) && gapOver15(by, m.birth) === false); };
  const Tof = x => { const live = x.dup.map((e, i) => (e && !away(x, i) ? e : null)); return (live[x.how.findIndex((w, i) => w === 'same' && !!live[i])] || {}).hid || (x.hint && houseOf(x.hint) ? x.hint : null) || (live.find(Boolean) || {}).hid || null; };
  /* 얼마나 잘 맞는가: 닿은 가정 안 64 · 휴대폰 32 · 주소 16 · 관계 8 · 같은 부서 명단 6 · 전에 넣었던 줄 4 · 같은 반 2 · 적힌 생년이 같음 1.
     가정 · 휴대폰 · 주소 가운데 하나도 없으면 견주지 않는다. 다만 교육부 명단(예전 교육부 명단 · 학생 명단 한글 파일)은 "같은 부서의 같은 이름"도 근거로 본다 —
     이름만 적힌 학생(생년월일 · 전화 · 주소 없음)이 명단을 다시 가져올 때마다 한 장씩 더 생기지 않게(미리 보기에서 끌 수 있다) */
  const score = (x, p, e, Tx) => { const inT = !!Tx && e.hid === Tx, tel = p.phone || p._ph, ph = !!tel && e.phone === tel, ad = !!x.ak && addrOf(e) === x.ak, dp = !!b.roster && !!p.dept && isSchool(p) && e.dept === p.dept, kn = inT ? [] : kinNames(x, p, e);
    return inT || ph || ad || dp || kn.length ? { e, inT, ph, ad, dp, kn, sc: (inT ? 64 : 0) + (ph ? 32 : 0) + (ad ? 16 : 0) + (kn.length ? 12 : 0) + (p.rel && e.rel === relIn(x, p, e) ? 8 : 0) + (dp ? 6 : 0) + (seen(p, e) ? 4 : 0) + (dp && p.group && e.group === p.group ? 2 : 0) + (p.birth && e.birth === p.birth ? 1 : 0) } : null; };
  /* 함께 적힌 가족이 그분의 집에 있다(2026-12-18 교역자: 같은 분의 카드 두 장을 왜 잇지 않았나) — 이 줄의 가족(이름이 같고 생년월일 · 성별이 어긋나지 않음)이 그 카드와 한 집에 있으면
     같은 사람으로 "본다"(②, 미리 보기에서 끌 수 있다). 이름이 같은 분이 그 집에 있을 뿐이면 생년월일이 둘 다 적혀 있어야 같다고 보지는 않는다 — 어긋나지만 않으면 된다 */
  const kinNames = (x, p, e) => { const fam = DB.people.filter(m => m.hid === e.hid && m !== e); return x.inc.filter(q => q !== p && q.name && fam.some(m => nm(m.name) === nm(q.name) && bOK(m.birth, q.birth) && !sexBad(q, m))).map(q => q.name); };
  /* ⓪ 미리 보기에서 정해진 줄(b.fix): 켠 줄은 그분과 짝짓고 끈 줄은 새 사람으로. 처음 보여 준 대로 굳혀 두므로, 한 줄을 바꿔도 손대지 않은 줄은 그대로다 */
  const notSame = [];   // 사람이 끈 줄(다른 사람): 새로 만든 카드와 그분의 카드에 서로 "다른 사람" 표시('x' + 상대 id)를 남긴다
  HS.forEach(x => x.inc.forEach((p, i) => { const f = fix.get(p.id), e = f && IDX.person.get(f.eid); if (!e) return; const sg = sigOf(x.ak, p), mine = !f.auto;
    if (!f.on) { if (f.keepAlt) { const M = IDX.person.get(f.keepAlt); if (M && !x.used.has(M)) return take(x, i, M, 'same', '', 950); }   /* "다시 정하기"에서 다시 다른 사람으로 둔 줄: 전에 따로 둔 카드 그대로 — 셋째 카드를 만들지 않는다(11차 발견 237) */
      if (mine) { notSame.push([p.id, e.id]); revoke.push({ e, sg, x, p, mine: true }); } return hold(x, i, e, f.why, f.away ? { away: true } : null); }   // 사람이 "다른 사람"으로 정했다 → 전에 이어 둔 표시도 물린다(새 발견 1 · 3)
    /* 켜면 따로 만들어 둔 카드(C)를 그분의 카드로 합치게 되는데, 두 카드가 윗대 · 아랫대로 이어져 있거나 한 분이 아버지 · 어머니 양쪽이 되면 합칠 수 없다 →
       이 줄을 통째로 보류한다(메모 · 부모 · "다른 사람" 표시를 바꾸지 않는다). 까닭은 그 줄에 적는다(14차 발견 352 · 311) */
    if (mine) { const alt = f.keepAlt && IDX.person.get(f.keepAlt), cs = (alt && alt !== e ? [alt] : byLink.get('c' + sg) || []).filter(o => o !== e && !lead(o) && o.hid !== e.hid && !sexBad(o, e)), C = cs.length === 1 ? cs[0] : null;
      const kc = C && !C.photo && mergeKinClash(e.id, [C.id], { pa: e.pa || (C.pa !== e.id ? C.pa : '') || '', ma: e.ma || (C.ma !== e.id ? C.ma : '') || '' });
      if (kc) return hold(x, i, e, `이 줄로 따로 만들어 둔 ${C.name} 카드와 이 카드는 합칠 수 없습니다(${mergeKinMsg(kc)}) — 이번에는 넣지 않습니다. 카드의 부모 · 자녀 연결을 먼저 확인해 주세요`, { hold: true, kinNo: true }); }
    const c = score(x, p, e, null); linkNew.push([e, sg, x, p]); if (mine) { joins.push([e, sg, p.id, x, f.keepAlt || '']); (byLink.get(sg) || []).forEach(o => { if (o !== e) revoke.push({ e: o, sg, x, p, keep: true }); }); }   /* 이 줄을 전에 다른 카드로 정해 두었으면 그 표시(와 이 줄로 이은 부모 카드)를 물린다 — 마지막에 고른 카드 하나만 남게(10차 발견 185) */ take(x, i, e, 'near', f.why, p.birth && p.birth.length === 10 && e.birth === p.birth ? 1000 : c ? c.sc : 0); }));
  /* "다른 사람"으로 정해 따로 둔 카드(9차 발견 161): 이 줄의 세대주와 이름이 같은 사람과 한 집에 사는 같은 이름의 카드가, 같은 이름의 다른 카드와 서로 "다른 사람" 표시를 주고받았으면
     이 줄은 그 카드다 — 명단을 다시 짜서(생년월일을 채우거나 한 파일로 묶어) 넣어도 전에 정한 것이 먼저다 */
  HS.forEach(x => { const hd = x.inc.find(q => q.rel === '세대주'); if (!hd) return; x.inc.forEach((p, i) => { if (x.dup[i] || x.held.has(i) || lead(p) || reask.has(p.id)) return; const es = xHome(hd, p).filter(e => !x.used.has(e)); if (es.length === 1) { take(x, i, es[0], 'same', '', 950); xp.set(p.id, es[0]); } }); });
  /* ⓪′ 이 줄로 만든 카드 · 전에 사람이 이 줄을 이어 둔 카드(줄의 표시가 그분의 카드에 남아 있다) — 이름 · 생년월일로 찾기 전에 먼저 본다.
     사람이 직접 고른 카드는 이름이 달라도 알아보고(미해결 2), 이름 · 생년월일이 같은 다른 분이 있어도 전에 정한 카드가 먼저다. 기타 칸의 메모가 같다는 것만으로는 그렇게 보지 않는다.
     그 카드가 다른 가정의 세대주(배우자)이면(분가 유지로 이어 둔 줄) 미리 보기에 켜 둔 채 보여 준다 — 사람이 다시 풀 수 있게(새 발견 3) */
  HS.forEach(x => x.inc.forEach((p, i) => { if (x.dup[i] || x.held.has(i)) return; const sg = sigOf(x.ak, p), okE = e => !x.used.has(e) && !sexBad(p, e) && !strangers(x, p, e) && !(reask.has(p.id) && xMate(e).length);
    const made = (byLink.get('c' + sg) || []).filter(okE), cs = (byLink.get(sg) || []).filter(okE), vd = (visH.get(x.h.id) || []).map(v => v.date).filter(Boolean), tk = v => String(v || '').split(' / ').map(t => t.trim()).filter(Boolean), newInfo = o => ['office', 'faith', 'job', 'hobby', 'guide'].some(k => p[k] && String(p[k]).trim() !== String(o[k] || '').trim()) || Object.keys(p).some(k => k[0] !== '_' && !NOFILL.includes(k) && p[k] && !o[k]) || (!!p.no && !o.no),   /* 실제로 빈 칸을 채울 칸(교육내용 · 전도회 · 번호 · 목장 …)이 하나라도 있으면 심방일만으로 고르지 않는다(14차 발견 356) */ houseNew = o => { const H = houseOf(o.hid) || {}; return [['tel', x.h.tel], ['address', x.h.address || x.h._addr]].some(([k, v]) => !!v && aK(v) !== aK(H[k] || '')); }, mark1 = o => (p.note ? tk(p.note).every(t => tk(o.note).includes(t)) : vd.length > 0 && !newInfo(o) && !houseNew(o) && vd.every(d => DB.visits.some(v => v.hid === o.hid && v.date === d))),   /* 심방일로 가릴 때는 이 줄의 날짜가 모두 그 집에 이미 있고 집전화 · 주소도 새로 보탤 것이 없어야 한다(13차 발견 320) */   /* 메모는 토막이 그대로 다 있어야, 심방일은 메모가 없고 이 줄이 새로 보탤 것이 없을 때만 가리는 근거로 쓴다(12차 발견 277) */ pool = !cs.length && made.length > 1 ? made.filter(o => !taken.has(o) && mark1(o)) : [];
    if (!cs.length && made.length > 1 && pool.length !== 1) return hold(x, i, made[0], `똑같이 적힌 줄로 만든 카드가 ${made.length}장 있습니다 — 메모 · 심방일로 가릴 수 없어 어느 카드인지 정하지 않습니다("다른 카드 찾기"로 고르세요)`, { hold: true });   /* 차례로 짝짓지 않는다 — 다른 집의 심방이 섞인다(11차 발견 234) */
    const e = cs.length === 1 ? cs[0] : made.length === 1 && !cs.length ? made[0] : pool[0] || null; if (!e) return;   /* 사람이 고른 카드(표시)가 이 줄로 만든 카드보다 먼저다 — 마지막 결정. 똑같은 줄(표시가 같은 줄)로 만든 카드가 여럿이면 서로 바꿔도 같은 카드들이다 → 아직 짝짓지 않은 카드와 차례로 짝짓는다(연락처 없는 동명 세대주가 가져올 때마다 늘지 않게 — 10차 발견 199) */
    const quiet = !awayLike(x, p, e) && (made.includes(e) || (!!p.birth && p.birth.length === 10 && e.birth === p.birth));
    if (cs.includes(e)) (x.userL = x.userL || new Set()).add(i);   // 전에 사람이 이 줄을 그분으로 정했다
    if (!uniqTel(p) && !uniqAd(x, p)) (x.kinOnly = x.kinOnly || new Set()).add(i);   /* 휴대폰 · 주소 없는 줄의 표시는 함께 적힌 식구 이름으로 갈린다 — 식구 배정을 바꾸면 다른 집 카드를 가리킬 수 있다(13차 발견 256) */
    take(x, i, e, quiet ? 'same' : 'near', quiet ? '' : LINKED, made.includes(e) ? 900 : 500); }));
  /* 교적부에서는 다른 세대주의 가족으로 있는 분(e)과, 가져온 가정의 세대주 · 배우자 줄(p) — 옛집을 먼저 넣고 자기 가정의 명단이 나중에 온 경우. awayLike의 거꾸로다 */
  const revLike = (x, p, e) => { if (!lead(p) || lead(e)) return false; const hd = DB.people.find(m => m.hid === e.hid && m !== e && m.rel === '세대주'); return !!hd && !x.inc.some(q => q !== p && nm(q.name) === nm(hd.name)); };
  /* 그분의 카드에 이어 둔 부모 카드가 이 가족의 세대주가 아닌 다른 분이다(다른 아버지의 같은 이름 · 같은 생일 아들 — 새 발견 6) */
  const parDiff = (x, p, e) => { if (!isKid(p.rel)) return false; const hd = x.inc.find(q => q.rel === '세대주'); if (!hd || hd === p) return false; if (!hd.sex) return false; const k = hd.sex === '여' ? 'ma' : 'pa', q = e[k] && IDX.person.get(e[k]); return !!q && !(nm(q.name) === nm(hd.name) && bOK(q.birth, hd.birth)); };
  /* 둘 다 자기 가정의 세대주(배우자)인데 휴대폰 · 주소 · 식구 가운데 둘 이상이 다르면 이름 · 생년월일이 같은 다른 집일 수 있다 → 기본은 보류(그 집에 새 식구 · 메모 · 심방을 넣지 않는다 — 10차 발견 183).
     오래된 명단 방식도 같다 — 전화 · 주소는 카드에 넣지 않을 뿐 같은 사람인지 가리는 데에는 쓴다(11차 발견 235). 후보가 여럿이라 식구 이름으로 한 분을 골랐을 때도 같다(236) */
  const leadClash = (x, p, e) => { if (!lead(p) || !lead(e)) return ''; const t = telOf(p), mem = DB.people.filter(o => o.hid === e.hid && o !== e).map(o => nm(o.name)), mine = x.inc.filter(q => q !== p && q.name).map(q => nm(q.name)), ea = addrOf(e);
    const df = [!!t && !!e.phone && t !== e.phone && '휴대폰', !!x.ak && !!ea && x.ak !== ea && '주소', mine.length > 0 && mem.length > 0 && !mine.some(n => mem.includes(n)) && '식구'].filter(Boolean), kidNo = mine.length > 0 && mem.length > 0 && x.inc.some(q => q !== p && mem.includes(nm(q.name)) && DB.people.some(o => o.hid === e.hid && nm(o.name) === nm(q.name) && yr(o.birth) && yr(q.birth) && !bOK(o.birth, q.birth)));
    if (kidNo && !df.includes('식구')) df.push('같은 이름 자녀의 생년월일');   // 자녀 이름이 겹쳐도 생년월일이 다르면 같은 식구가 아니다
    return df.length >= 2 ? `이름 · 생년월일은 같지만 ${df.join(' · ')}${(df[df.length - 1].charCodeAt(df[df.length - 1].length - 1) - 0xAC00) % 28 ? '이' : '가'} 다른 가정입니다 — 같은 분이면 켜세요` : ''; };
  /* 세대주 · 배우자가 아닌 줄(학생 · 자녀)도: 이름 · 생년월일은 같은데 휴대폰과 주소가 모두 다르면 같은 사람이라고 단정하지 않는다 — 기본은 보류.
     한 줄짜리 파일로 동명 학생을 넣을 때 다른 학생의 학교 · 메모 · 부모 이름이 이미 있는 카드에 채워지지 않게(13차 발견 312) */
  const kidClash = (x, p, e) => { if (lead(p) || lead(e)) return ''; const dg = v => String(v || '').replace(/\D/g, ''), t = dg(telOf(p)), et = dg(e.phone || e._ph), ea = addrOf(e); return t && et && t !== et && x.ak && ea && x.ak !== ea ? '이름 · 생년월일은 같지만 휴대폰과 주소가 모두 다릅니다 — 다른 분일 수 있어 이번에는 넣지 않습니다(같은 분이면 켜세요)' : ''; };
  /* 전에 사람이 "다른 사람"으로 정한 카드(x~): 저절로 짝짓지 않고, 그 카드와 견주는 줄로 보여 준다(기본: 새 카드). 가정을 통째로 미루게 되어도 이 줄에서 다시 켤 수 있다(12차 발견 238) */
  HS.forEach(x => x.inc.forEach((p, i) => { if (x.dup[i] || x.held.has(i)) return; const es = (byName.get(nm(p.name)) || []).filter(e => !x.used.has(e) && denied(x, p, e) && !sexBad(p, e)); if (es.length) hold(x, i, es[0], '전에 이 줄을 이 카드와 다른 사람으로 정했습니다 — 같은 분이면 켜세요'); }));
  /* 함께 적힌 식구만 달라진 같은 줄(이름 · 생년월일 · 전화 · 주소 · 관계가 같다): 전에 정한 "다른 사람"을 저절로 풀지 않는다 — 확인할 때까지 보류(13차 발견 317) */
  HS.forEach(x => x.inc.forEach((p, i) => { if (x.dup[i] || x.held.has(i)) return; const es = (byName.get(nm(p.name)) || []).filter(e => !x.used.has(e) && deniedL(x, p, e) && !sexBad(p, e)); if (es.length) hold(x, i, es[0], '전에 이 카드와 다른 사람으로 정한 줄과 이름 · 생년월일 · 전화 · 주소가 같습니다(함께 적힌 식구만 다름) — 그때 정한 것을 다시 확인하세요', { hold: true }); }));
  /* ① 이름 + 생년월일(일까지). 그런 분이 여럿이면 성별이 어긋나지 않는 분. 성별이 다른 분뿐이면 확정하지 않고 묻는다 */
  HS.forEach(x => x.inc.forEach((p, i) => {
    if (x.dup[i] || x.held.has(i) || !p.birth || p.birth.length !== 10) return; const cs = cand(x, p).filter(o => o.birth === p.birth); if (!cs.length) return;
    const ok = cs.filter(o => !sexBad(p, o)); if (!ok.length) return hold(x, i, cs[0], SEX);
    const live0 = ok.filter(o => !otherHome(x, i, o)); if (!live0.length) return hold(x, i, ok[0], HOME);   // 주소도 배우자도 다른 동명 세대주: 다른 집으로 두고 묻는다
    const live = live0.filter(o => !strangers(x, p, o)); if (!live.length) return hold(x, i, live0[0], PARENTS);   // 부모가 다른 집의 같은 이름 · 같은 생일 자녀: 한 자녀 때문에 두 집을 합치지 않는다
    if (live.length === 1) { const e = live[0], t = telOf(p), far = awayLike(x, p, e), rev = !far && revLike(x, p, e);
      /* 둘 다 자기 가정의 세대주(배우자)인데 휴대폰 · 주소 · 식구 가운데 둘 이상이 다르면 이름 · 생년월일이 같은 다른 집일 수 있다 → 기본은 보류(그 집에 새 식구 · 메모 · 심방을 넣지 않는다 — 10차 발견 183) */
      { const lc = leadClash(x, p, e) || kidClash(x, p, e); if (lc) return hold(x, i, e, lc, { hold: true }); }
      /* 배우자가 다르다는 것(otherHome)으로 다른 카드를 뺐는데 뺀 카드가 이 줄의 휴대폰을 가졌다: 전화는 저 카드, 배우자는 이 카드를 가리킨다 → 보류.
         휴대폰 · 주소 없이 배우자 이름으로만 한 분이 남았으면 "식구 이름으로만 알아본 것"이다(배정을 바꾸면 두 집이 섞인다 — 13차 발견 256) */
      if (live0.length < ok.length) { const tp = telOf(p); if (tp && ok.some(o => !live0.includes(o) && o.phone === tp) && e.phone !== tp) return hold(x, i, e, CROSS, { hold: true }); if (!(tp && e.phone === tp && uniqTel(p)) && !(x.ak && addrOf(e) === x.ak && uniqAd(x, p))) (x.kinOnly = x.kinOnly || new Set()).add(i); }   /* 두 카드가 함께 쓰는 번호 · 주소는 한 분을 가리키지 못한다(14차 발견 256 · 354) */
      if (far && xMate(e).some(q => bOK(q.birth, p.birth) && !sexBad(p, q))) return hold(x, i, e, XMATE, { away: true, hold: true });   // 이름이 같은 "다른 사람" 카드가 따로 있다 → 어느 분의 줄인지 저절로 정하지 않는다(184)
      if ((far || rev) && !!t && !!e.phone && t !== e.phone) return hold(x, i, e, TELDIFF, far ? { away: true, hold: true } : { hold: true });   // 다른 가정의 세대주(또는 다른 세대주의 가족으로 있는 분)인데 전화도 다르다: 근거가 엇갈린다 → 기본은 보류. 어느 쪽을 먼저 넣었든 같다(독립 검증 우선 1 · 후속 검증 미해결 1)
      if (far && parDiff(x, p, e)) return hold(x, i, e, PARDIFF, { away: true, hold: true });
      return take(x, i, e, 'same', '', 1000); }
    { const sg = sigOf(x.ak, p), lk = live.filter(o => (o.links || []).some(v => v === sg || v === 'c' + sg)); if (lk.length === 1) return take(x, i, lk[0], 'same', '', 1000); }   // 전에 이 줄을 그분으로 정했다(8차 발견 105)
    /* 그런 분이 여럿(예: 생년월일이 같은 동명 남녀인데 이 줄에 성별이 없다): 먼저 눈에 띈 분으로 정하지 않는다 — 휴대폰 · 주소가 맞는 한 분이 있으면 그분, 가릴 수 없으면 묻는다 */
    const kin = o => { const ns = new Set(DB.people.filter(q => q.hid === o.hid && q !== o).map(q => nm(q.name))); return Math.min(3, x.inc.filter(q => q !== p && ns.has(nm(q.name))).length); };   // 그 집에 이 가족과 이름이 같은 사람이 몇인가
    const L = live.map(o => ({ o, s: (o.phone && o.phone === (p.phone || p._ph) ? 8 : 0) + (x.ak && addrOf(o) === x.ak ? 4 : 0) + kin(o) })).sort((m, n) => n.s - m.s || rank.get(m.o) - rank.get(n.o));
    if (L[0].s > 0 && L[1].s === 0) { const lc = leadClash(x, p, L[0].o) || kidClash(x, p, L[0].o); if (lc) return hold(x, i, L[0].o, lc, { hold: true }); if (L[0].s < 4) (x.kinOnly = x.kinOnly || new Set()).add(i); return take(x, i, L[0].o, 'same', '', 1000); }   /* kinOnly: 휴대폰 · 주소 없이 함께 온 식구 이름으로만 고른 분(12차 발견 256) */ hold(x, i, L[0].o, L[1].s > 0 ? CROSS : WHO2, { hold: true });   // 끝까지 가릴 수 없으면 새 카드가 아니라 보류가 기본이다(199)   // 근거가 한 분만 가리킬 때만. 전화는 이분, 주소는 저분을 가리키면 묻는다(8차 발견 102)
  }));
  /* 명단이 "다른 학생으로 따로 넣는다"고 정한 동명 학생 두 줄이 교적부의 한 카드에 함께 짝지어졌다: 휴대폰이 그 카드와 같은 한 줄만 그 카드로,
     나머지 줄은 새 카드로 두고 묻는다(두 학생의 메모 · 연락처가 한 카드에 섞이지 않게 — 12차 발견 296). 휴대폰으로도 가릴 수 없으면 모두 보류 */
  if (b.roster) { const dg = v => String(v || '').replace(/\D/g, ''), by = new Map(); HS.forEach(x => x.inc.forEach((p, i) => { const e = x.dup[i]; if (!e) return; if (!by.has(e)) by.set(e, []); by.get(e).push({ x, i, p }); }));
    by.forEach((L, e) => { if (L.length < 2 || !L.some(r => r.p._apart)) return;
      /* 사람이 정한 줄(이번 미리 보기에서 켠 줄 · 전에 이 카드로 정한 줄 · 이 카드를 만든 줄)은 그 카드 그대로 — 이사 전후로 두 번 적힌 한 학생을 사람이 같은 학생으로 정했으면 다시 새 카드로 돌리지 않는다(14차 발견 343).
         정하지 않은 줄이 섞여 있으면 그 줄만 보류한다(새 카드를 만들지 않는다) */
      const byUser = r => { const f = fix.get(r.p.id); return (f && f.on && !f.auto) || (r.x.userL && r.x.userL.has(r.i)); }, made = r => (e.links || []).includes('c' + sigOf(r.x.ak, r.p));
      const mine = L.some(byUser) ? L.filter(r => byUser(r) || made(r)) : [];   // 사람이 정한 줄이 있을 때만: 그 줄과 이 카드를 만든 줄은 한 학생이다
      if (mine.length === L.length) return;
      if (mine.length) { L.forEach(r => { if (mine.includes(r)) return; r.x.used.delete(e); r.x.dup[r.i] = null; r.x.how[r.i] = ''; r.x.was[r.i] = null; hold(r.x, r.i, e, '이 명단의 다른 줄을 전에 이 학생으로 정했습니다 — 이 줄도 같은 학생이면 켜세요', { hold: true }); }); return; }
      const hit = L.filter(r => dg(r.p.phone) && dg(r.p.phone) === dg(e.phone)), keep = hit.length === 1 ? hit[0] : null;
      L.forEach(r => { if (r === keep) return; r.x.used.delete(e); r.x.dup[r.i] = null; r.x.how[r.i] = ''; r.x.was[r.i] = null; hold(r.x, r.i, e, keep ? `이름 · 생년월일이 같은 다른 학생으로 따로 적힌 줄입니다 — 교적부의 이 카드는 휴대폰이 같은 다른 줄과 짝지었습니다. 같은 학생이면 켜세요` : '이름 · 생년월일이 같은 다른 학생으로 따로 적힌 줄이 둘 있는데, 교적부의 카드 한 장과 어느 줄이 같은 학생인지 휴대폰으로도 가릴 수 없습니다', keep ? null : { hold: true }); });
      if (!keep) taken.delete(e); }); }
  /* ② 이름이 같은 줄과 사람을 한꺼번에 놓고, 점수의 합이 가장 큰 짝짓기를 찾는다(먼저 적힌 줄이 이기지 않는다).
     그런 짝짓기가 여럿이라 줄의 짝이 갈리면 가릴 수 없는 것 → 합치지 않고 묻는다. 성별 · 세대가 어긋나는 짝은 저절로 맺지 않는다 */
  const solve = R => {
    const n = R.length, ub = new Array(n + 1).fill(0), cur = new Array(n).fill(null), busy = new Set(); for (let k = n - 1; k >= 0; k--) ub[k] = ub[k + 1] + Math.max(...R[k].es.map(g => g.sc));
    let best = -1, sols = [], steps = 0;
    const go = (k, w) => {
      if (++steps > 200000 || w + ub[k] < best) return;
      if (k === n) { if (w > best) { best = w; sols = []; } if (sols.length < 300) sols.push(cur.slice()); return; }
      for (const g of R[k].es) { if (busy.has(g.e)) continue; busy.add(g.e); cur[k] = g.e; go(k + 1, w + g.sc); busy.delete(g.e); }
      cur[k] = null; go(k + 1, w);
    };
    go(0, 0); const over = steps > 200000 || sols.length >= 300;
    /* 가장 좋은 짝짓기가 여럿이어도, 짝지어지는 줄과 사람이 늘 같고 서로 자리만 바꾼 것이면(견줄 것이 모두 같은 줄들과 사람들) 가릴 것이 없다 → 하나로 정한다(줄의 내용 · 교적부의 순서로) */
    if (!over && sols.length > 1) { const sig = o => [o.map(e => (e ? 1 : 0)).join(''), o.filter(Boolean).map(e => rank.get(e)).sort((m, n2) => m - n2).join()].join('|');
      if (new Set(sols.map(sig)).size === 1) { const ord = R.map((r, k) => k).sort((m, n2) => (ckey(R[m].p) < ckey(R[n2].p) ? -1 : ckey(R[m].p) > ckey(R[n2].p) ? 1 : 0)), key = o => ord.map(k => (o[k] ? String(rank.get(o[k])).padStart(7, '0') : 'x')).join(); sols = [sols.slice().sort((m, n2) => (key(m) < key(n2) ? -1 : 1))[0]]; } }
    return R.map((r, k) => { const v = new Set(sols.map(o => o[k])); return over ? { amb: 'who' } : v.size === 1 ? { e: [...v][0] } : { amb: [...v].filter(Boolean).length > 1 ? 'who' : 'rows' }; });
  };
  let pend = [];
  for (let pass = 0; pass < 4; pass++) {
    const R = [], G = new Map(); let got = 0;
    HS.forEach(x => { const Tx = Tof(x); x.inc.forEach((p, i) => {
      if (x.dup[i] || x.held.has(i)) return; const r = { x, i, p, es: [], gone: [], bad: [], out: null };
      cand(x, p).forEach(e => { if (!bOK(e.birth, p.birth)) return; const c = score(x, p, e, Tx); if (!c) return; const far = awayLike(x, p, e); if (c.ph && !c.inT && !c.ad && !c.dp && (far || revLike(x, p, e)) && !ownTel(telOf(p), p.name)) return;   // 함께 쓰는 번호만 같은 것은 근거가 못 된다(어느 쪽을 먼저 넣었든)
        c.why = far && parDiff(x, p, e) ? PARDIFF : (c.kc = kidClash(x, p, e)) || doubt(p, e, c.inT || c.ad, x); (c.why ? r.bad : taken.has(e) ? r.gone : r.es).push(c); });   /* 같은 부서의 같은 이름이라도 휴대폰과 주소가 모두 다르면 보류(생년월일이 덜 적혀 있어도 — 14차 발견 344) */
      if (r.es.length || r.gone.length || r.bad.length) R.push(r);
    }); });
    R.forEach(r => { if (!r.es.length) return; const k = nm(r.p.name); if (!G.has(k)) G.set(k, []); G.get(k).push(r); });
    G.forEach(g => solve(g).forEach((o, k) => { const r = g[k]; r.out = o; if (o.e) { const c = r.es.find(v => v.e === o.e); take(r.x, r.i, o.e, c.ph || c.ad || c.dp ? 'near' : 'fam', c.dp && !c.ph && !c.ad && !c.inT ? '같은 부서 명단의 같은 이름' : !c.inT && !c.ph && !c.ad && c.kn.length ? `함께 적힌 가족(${c.kn.slice(0, 3).join(' · ')})이 그 집에 있음` : '', c.sc); got++; } }));
    pend = R.filter(r => !r.x.dup[r.i]);
    if (!got) break;
  }
  /* 짝을 얻지 못한 줄: 가릴 수 없는 줄 · 맞는 분을 다른 줄이 차지한 줄 · 성별이나 세대가 어긋나는 줄 → 합치지 않고 묻는다.
     다만 이 줄의 메모가 그분의 기타에 이미 있으면(전에 같은 사람으로 넣은 줄) 같은 사람으로 본다 — 같은 파일을 다시 가져와도 늘지 않게 */
  const top = L => L.slice().sort((m, n) => n.sc - m.sc || rank.get(m.e) - rank.get(n.e))[0];
  pend.forEach(r => { const { x, i, p } = r; if (x.dup[i] || x.held.has(i)) return;
    if (r.es.length) return hold(x, i, top(r.es).e, r.out && r.out.amb === 'rows' ? ROWS : WHO, { hold: true });
    if (r.gone.length) { const c = top(r.gone); return hold(x, i, c.e, seen(p, c.e) ? MEMO : TAKEN, (!p.birth || p.birth.length < 10) && c.ph ? { hold: true } : null); }   /* 생년월일이 없거나 덜 적힌 줄인데 휴대폰이 그 카드와 같다 — 이사 전후로 두 번 적힌 한 분일 수 있어 새 카드가 아니라 보류가 기본(14차 발견 316). 주소만 같은 줄은 전처럼 새 카드(5차 48) */   // 메모가 같다는 것만으로는 같은 사람으로 정하지 않는다(사람이 켠 줄은 ①′에서 알아본다)
    const c = top(r.bad); hold(x, i, c.e, c.why, c.why === PARDIFF ? { away: true, hold: true } : c.kc ? { hold: true } : null);
  });
  /* 분가한 자녀로 보이는 줄(부모 집의 아들 · 딸 줄 ↔ 다른 가정의 세대주 · 배우자)인데 위의 근거(생년월일 · 본인 휴대폰 · 주소 · 전에 정한 줄)가 없는 경우.
     · 그분의 카드에 이 가족의 세대주(배우자)가 부모 카드로 이어져 있으면 같은 사람으로 본다 — 다듬기에서 "같은 사람으로 연결"한 뒤 같은 명단을 다시 넣어도 카드가 다시 생기지 않게(독립 검증 우선 2).
     · 그 밖에는 이름만 같거나 함께 쓰는 번호만 같은 것이다 → 저절로 잇지 않고 묻는다(기본: 다른 사람 · 새 카드). 그런 분이 여럿이면 묻지 않는다 */
  HS.forEach(x => { const par = new Set(x.inc.map((q, k) => (lead(q) && x.dup[k] ? x.dup[k].id : null)).filter(Boolean));
    x.inc.forEach((p, i) => { if (x.dup[i] || x.held.has(i) || !isKid(p.rel)) return;
      const es = cand(x, p).filter(e => !taken.has(e) && bOK(e.birth, p.birth) && !sexBad(p, e) && awayLike(x, p, e) && agesOK(x, p, e)); if (!es.length) return;
      const lk = es.filter(e => par.has(e.pa) || par.has(e.ma));
      if (lk.length === 1) return take(x, i, lk[0], 'near', PARLINK, 400);
      if (es.length === 1 && !lk.length) hold(x, i, es[0], !!telOf(p) && telOf(p) === es[0].phone ? SHARED : NAMEONLY, { away: true }); }); });
  /* 거꾸로 온 경우(옛집을 먼저 넣고 자기 가정의 명단이 나중에 옴): 가져온 세대주 · 배우자 줄과 이름이 같은 분이 교적부에서는 다른 세대주의 자녀로 있는데 위의 근거가 없다
     (이름만 같거나 함께 쓰는 번호만 같다) → 저절로 잇지 않고 묻는다(기본: 다른 사람 · 새 카드). 어느 쪽을 먼저 넣었든 같은 판정이 되게(후속 검증 미해결 1). 그런 분이 여럿이면 묻지 않는다 */
  HS.forEach(x => x.inc.forEach((p, i) => { if (x.dup[i] || x.held.has(i) || !lead(p) || !p.name || (yr(p.birth) && YEAR() - yr(p.birth) < 19)) return;
    const es = cand(x, p).filter(e => !taken.has(e) && isKid(e.rel) && bOK(e.birth, p.birth) && !sexBad(p, e) && revLike(x, p, e) && !(yr(e.birth) && YEAR() - yr(e.birth) < 19) && gapOver15((DB.people.find(m => m.hid === e.hid && m.rel === '세대주') || {}).birth, p.birth || e.birth) !== false);
    if (es.length === 1) hold(x, i, es[0], !!telOf(p) && telOf(p) === es[0].phone ? SHARED : REVNAME); }));
  /* 견줄 것이 없는 같은 이름의 세대주(배우자) 카드: 오래된 명단 방식으로 넣어 휴대폰 · 주소가 남아 있지 않은 카드와, 생년월일(일까지)이 없는 줄.
     저절로 새 카드를 만들지도 잇지도 않는다 — 기본은 보류, 같은 분이면 켜고 다른 분이면 새 카드로(13차 발견 316) */
  /* 이 줄에 휴대폰 · 주소가 없어도 같다(14차 발견 360). 그 카드를 이 명단의 다른 줄(생년월일이 적힌 줄)이 먼저 차지했어도 이 줄에서 다시 확인하게 한다(316) */
  HS.forEach(x => x.inc.forEach((p, i) => { if (x.dup[i] || x.held.has(i) || !lead(p) || !p.name || (p.birth && p.birth.length === 10)) return;
    const es = cand(x, p).filter(e => lead(e) && bOK(e.birth, p.birth) && !sexBad(p, e) && !e.phone && !addrOf(e)); if (es.length !== 1) return;
    hold(x, i, es[0], taken.has(es[0]) ? '이름이 같은 세대주 카드를 이 명단의 다른 줄(생년월일이 적힌 줄)과 짝지었는데, 이 줄은 생년월일이 없고 그 카드에는 휴대폰 · 주소가 남아 있지 않아 같은 분인지 견줄 수 없습니다 — 같은 분이면 켜세요(이사 전후의 두 줄이면 한 카드로 들어갑니다)'
      : '이름이 같은 세대주 카드가 있는데 그 카드에 휴대폰 · 주소가 남아 있지 않아(오래된 명단 방식) 같은 분인지 견줄 수 없습니다 — 같은 분이면 켜세요', { hold: true }); }));
  /* ②′ 생년월일만 다른 같은 사람: 이름이 같고 본인 휴대폰이 같거나, 이 가족이 닿은 가정 안의 같은 세대인데, 두 명단에 생년월일이 다르게 적힌 줄.
     한 집에 같은 이름이 둘일 수 없고 같은 번호를 쓰는 동명이인도 없다 → 새 카드를 만들지 않고 한 장으로 본다(미리 보기에 까닭을 보이고, 끌 수 있다).
     어느 쪽이 맞는지는 알 수 없으므로 있던 생년월일은 그대로 두고, 다른 쪽은 기타 칸에 적어 둔다 */
  { const O = [], n = new Map();
    HS.forEach(x => { const Tx = Tof(x); x.inc.forEach((p, i) => { if (x.dup[i] || x.held.has(i) || !yr(p.birth)) return;
      const es = cand(x, p).filter(e => yr(e.birth) && !bOK(e.birth, p.birth) && !taken.has(e) && !sexBad(p, e) && Math.abs(yr(e.birth) - yr(p.birth)) < 15).map(e => score(x, p, e, Tx)).filter(c => c && (c.ph || (c.inT && Math.abs(yr(c.e.birth) - yr(p.birth)) <= 2 && !doubt(p, c.e, true, x))));   // 생년이 셋 이상 다르면 같은 집이라는 것만으로는 같은 사람으로 보지 않는다(1953년생과 1960년생 — 11차 발견 184)
      if (es.length === 1) { O.push({ x, i, c: es[0] }); n.set(es[0].e, (n.get(es[0].e) || 0) + 1); } }); });
    O.forEach(o => { if (n.get(o.c.e) !== 1) return; const p = o.x.inc[o.i], e = o.c.e, tel = p.phone || p._ph || '', more = [p.no && e.no && noKey(p.no) !== noKey(e.no) && '번호', o.x.ak && addrOf(e) && o.x.ak !== addrOf(e) && '주소', tel && e.phone && tel !== e.phone && '휴대폰'].filter(Boolean);
      const m1 = lead(p) && lead(e) ? mate(o.x.inc, p) : null, m2 = m1 ? mate(DB.people.filter(q => q.hid === e.hid), e) : null;
      if (m1 && m2 && nm(m1.name) !== nm(m2.name)) hold(o.x, o.i, e, `생년월일(교적부 ${e.birth} ↔ 이 명단 ${p.birth})과 배우자(교적부 ${m2.name} ↔ 이 명단 ${m1.name})가 모두 다릅니다 — 다른 가정일 수 있어 이번에는 넣지 않습니다(같은 분이면 켜세요)`, { hold: true });   /* 휴대폰이 같아도 한 집에 배우자가 둘이 되지 않게(14차 발견 353) */
      else if (o.c.ph && !o.c.inT && !ownTel(tel, p.name)) hold(o.x, o.i, e, `이름과 전화가 같지만 생년월일이 다르고(교적부 ${e.birth} ↔ 이 명단 ${p.birth}) 이 번호는 다른 분도 씁니다`, { hold: true });   /* 함께 쓰는 번호만으로 생년월일이 다른 분을 잇지 않는다(14차 238 · 256) */
      else if (o.c.ph && !o.c.inT && (awayLike(o.x, p, e) || revLike(o.x, p, e)) && !ownTel(tel, p.name)) hold(o.x, o.i, e, `이름과 전화가 같지만 생년월일이 다르고(교적부 ${e.birth} ↔ 이 명단 ${p.birth}) 이 번호는 다른 분도 씁니다`, awayLike(o.x, p, e) ? { away: true, hold: true } : { hold: true });   // 부모와 함께 쓰는 번호는 근거가 못 된다 → 기본은 보류(독립 검증 우선 1)
      else if (more.length) hold(o.x, o.i, e, `생년월일 말고 ${more.join(' · ')}도 다릅니다(교적부 ${e.birth} ↔ 이 명단 ${p.birth})`);   // 다른 것이 더 있으면 다른 사람일 수 있다(8차 발견 121) → 꺼 둔 채로 묻는다
      else if (!o.c.ph && lead(p) && !(fix.get(p.id) || {}).on) o.x.off = `가져오는 세대주(배우자) ${p.name}(${p.birth})은(는) 교적부의 ${e.name}(${e.birth}) 가정에 이어 보이지만 생년월일이 다르고, 같은 집이라는 것 말고는 같은 분이라는 근거(휴대폰 등)가 없습니다. 다른 집의 같은 이름 가족일 수 있어 이 가정을 통째로 미룹니다(이번에는 넣지 않습니다). 같은 분이면 교적부 카드의 생년월일을 맞게 고친 뒤 다시 가져오세요.`;   /* 자녀 줄로 닿은 집이라는 것만으로 다른 생년의 세대주를 같은 분으로 켜지 않는다 — 부자를 함께 미룬다(12차 발견 275) */
      else take(o.x, o.i, e, 'near', `생년월일만 다름(교적부 ${e.birth} ↔ 이 명단 ${p.birth})${o.c.ph ? ' · 휴대폰이 같음' : ' · 같은 가정'}`, o.c.sc); }); }
  /* 사람이 "이 줄은 이 명단의 ○○○ 줄과 다른 사람"이라고 정한 줄이 그 줄과 같은 카드에 짝지어졌으면 물린다 — 전에 같은 사람으로 이어 둔 표시보다 방금 정한 것이 먼저다(후속 검증 새 발견 1) */
  deny.forEach(d => { let a = null, c = null; HS.forEach(x => x.inc.forEach((p, i) => { if (p === d.o) a = [x, i]; if (p === d.own) c = [x, i]; })); if (!a || !c) return; const [x, i] = a, E = c[0].dup[c[1]]; if (!E) return;
    revoke.push({ e: E, sg: d.sg, x, p: d.o }); if (x.dup[i] !== E) return; x.used.delete(E); x.dup[i] = null; x.how[i] = ''; x.was[i] = null; x.sc[i] = 0; x.held.add(i); });
  /* 같은 주소로 확인된 3대(9차 발견 150): 가져온 세대주는 새 사람이고, 그 아들 · 딸 줄이 교적부에서는 **같은 주소**의 세대주이면 한 집에 사는 것이다 —
     부모부터 넣든 자녀 가정부터 넣든 같은 모습(윗대가 세대주, 아들 · 며느리 · 손주)이 되게 그 가정에 윗대를 세대주로 넣고 관계를 바꿔 적는다. 주소를 모르거나 다르면 따로 두 가정(분가 유지).
     미리 보기에서 "한 가정으로 / 따로 두 가정"을 바꿀 수 있다(b.live). 그런 줄이 둘 이상이면 저절로 묶지 않는다 */
  HS.forEach(x => { const hi = x.inc.findIndex(q => q.rel === '세대주'); if (hi < 0 || x.dup[hi] || x.held.has(hi)) return; const c = [];
    x.inc.forEach((p, i) => { const e = x.dup[i]; if (!e || !isKid(p.rel) || e.rel !== '세대주' || !awayRaw(x, i) || sibAge(x.inc[hi], p)) return; const real = aK((houseOf(e.hid) || {}).address), same = !!x.real && !!real && real === x.real, pick = liveOf(p.id), kidsE = DB.people.filter(m => m.hid === e.hid && m !== e && isKid(m.rel));
      if (marriedNote(e) || p._wed || DB.people.some(m => m.hid === e.hid && m !== e && REL_SPOUSE.includes(m.rel)) || (kidsE.length && !kidsE.some(m => (b.roster ? sibDoubt(e, m) : sibAge(e, m))))) return;   // 결혼한 자녀의 가정: 주소가 같아도 따로 둔다(463)
      if (same || pick) c.push({ i, now: pick || (DB.people.some(m => m.hid === e.hid && m !== e && isKid(m.rel) && (b.roster ? sibDoubt(e, m) : sibAge(e, m))) ? 'two' : 'one'), same }); });   // 그분의 자녀가 부모 · 자식이라기엔 나이가 가까우면 저절로 묶지 않는다(190). 일반 명단은 열 살 이하 차이도 — 어느 쪽을 먼저 넣었든 같게(13차 발견 287)
    c.forEach(o => { if (c.length > 1 && !liveOf(x.inc[o.i].id)) o.now = 'two'; x.liveAsk.set(o.i, o); if (o.now === 'one' && !x.up.size) x.up.add(o.i); }); });
  /* "어느 세대주의 가족인지"를 고른 줄(배우자 · 자녀)이 교적부에서는 고른 세대주가 아닌 **다른 가정**의 분과 짝지어졌다: 기존 부부 · 가족과 새 배정이 엇갈린다 →
     그 줄은 보류하고 그 줄의 최근 심방일로 만든 기록도 넣지 않는다 — 다른 집의 심방 · 메모가 섞이지 않게(11차 발견 256) */
  HS.forEach(x => { const hi = x.inc.findIndex(q => q.rel === '세대주'), hc = hi >= 0 ? x.dup[hi] : null; if (!hc) return;
    const tel = v => String(v || '').replace(/\D/g, ''), hp = x.inc[hi], hpT = hp.phone || hp._ph, telX = !!tel(hpT) && !!tel(hc.phone) && tel(hpT) !== tel(hc.phone) && !(fix.get(hp.id) || {}).on;   /* 오래된 명단 방식의 대조용 전화(_ph)로도 견준다(12차 발견 276) */
    /* 고른 배우자 · 자녀 때문에 세대주까지 휴대폰이 다른 카드에 짝지어졌다: 두 집이 엇갈린 것이다 → 이 가정을 통째로 미룬다 */
    if (telX && x.inc.some((p, i) => i !== hi && p._ambTo != null && x.dup[i] && x.dup[i].hid === hc.hid)) { x.off = `고른 가족이 교적부에서는 ${hc.name}(휴대폰 끝 ${tel(hc.phone).slice(-4)}) 가정에 있는데, 가져오는 세대주의 휴대폰은 끝 ${tel(hpT).slice(-4)}입니다. 어느 가정의 가족인지 엇갈려 이 가정을 통째로 미룹니다 — "어느 세대주의 가족인지"를 다시 확인하세요.`; return; }
    /* 휴대폰 · 주소로 가릴 수 없는 동명 세대주를 "고른 가족"의 이름으로만 알아보았다: 그 가족을 다른 세대주에게 바꿔 고른 것일 수 있다 → 확인할 근거가 없어 이 가정을 통째로 미룬다 */
    /* 고른 가족이 모두 교적부에서 그 세대주의 가정에 있고, 이 줄의 메모 · 심방일이 다른 동명 세대주를 가리키지도 않으면 고른 것이 교적부와 맞는다 → 그대로 넣는다(14차 발견 361).
       고른 가족이 다른 가정에 있거나 새 사람이거나, 메모 · 심방일이 다른 동명 세대주를 가리키면 엇갈린 것이다 → 통째로 미룬다(14차 발견 354 · 256) */
    const picked = x.inc.map((p, i) => [p, i]).filter(([p, i]) => i !== hi && p._ambTo != null), others = (byName.get(nm(hp.name)) || []).filter(o => o !== hc && lead(o) && bOK(o.birth, hp.birth)),
      tk = v => String(v || '').split(' / ').map(t => t.trim()).filter(Boolean), vdH = (visH.get(x.h.id) || []).map(v => v.date).filter(Boolean),
      pointsElse = others.some(o => (tk(hp.note).length > 0 && tk(hp.note).every(t => tk(o.note).includes(t)) && !tk(hp.note).every(t => tk(hc.note).includes(t))) || vdH.some(d => DB.visits.some(v => v.hid === o.hid && v.date === d) && !DB.visits.some(v => v.hid === hc.hid && v.date === d))),
      offClash = !!hp.office && !!hc.office && officeKind(hp.office) !== officeKind(hc.office),   // 이 줄의 직분이 고른 세대주의 직분과 다르다(오래된 명단 방식으로 넣어 직분만 남은 카드 — 13차 발견 276)
      agree = picked.length > 0 && picked.every(([, i]) => x.dup[i] && x.dup[i].hid === hc.hid) && !pointsElse && !offClash;
    if (!telX && x.kinOnly && x.kinOnly.has(hi) && !(fix.get(hp.id) || {}).on && picked.length && !agree) { x.off = `이름 · 생년월일이 같은 세대주가 여럿이고 휴대폰 · 주소로 가릴 수 없어, 고른 가족의 이름으로만 ${hc.name} 가정을 알아보았습니다. 전에 고른 것과 다르게 골랐으면 두 가정의 식구 · 심방이 섞일 수 있어 이 가정을 통째로 미룹니다 — 교적부 카드에서 가족을 먼저 맞게 옮긴 뒤 다시 가져오세요.`; return; }
    x.inc.forEach((p, i) => { const e = x.dup[i]; if (i === hi || !e || p._ambTo == null || e.hid === hc.hid || (fix.get(p.id) || {}).on) return;
      x.used.delete(e); taken.delete(e); x.dup[i] = null; x.how[i] = ''; x.was[i] = null; hold(x, i, e, `교적부에서는 ${headName(e.hid)} 가정에 있는 분입니다 — 고른 가정(${hc.name})과 다릅니다. 어느 가정이 맞는지 확인하세요`, { hold: true });
      visH.set(x.h.id, (visH.get(x.h.id) || []).filter(v => v._from !== p.id)); }); });
  /* 이 명단의 서로 다른 가정의 세대주 줄 둘 이상이 저절로 교적부의 한 카드에 짝지어졌다: 두 집의 메모 · 심방이 한 카드에 섞인다 → 그 가정들을 통째로 미룬다(12차 발견 256) */
  { const by = new Map(); HS.forEach(x => { if (x.off) return; const hi = x.inc.findIndex(q => q.rel === '세대주'), e = hi >= 0 ? x.dup[hi] : null; if (!e || twins.has(x.inc[hi].id) || [...twins.values()].some(t => t.own === x.inc[hi])) return; if (!by.has(e)) by.set(e, []); by.get(e).push({ x, hi }); });   // 이 명단 안의 두 줄을 한 사람으로 본 것(twins)은 이미 따로 묻는다
    by.forEach((L, e) => { if (L.length < 2) return; if (L.some(o => { const f = fix.get(o.x.inc[o.hi].id); return (f && f.on && !f.auto) || (o.x.userL && o.x.userL.has(o.hi)) || (e.links || []).includes(sigOf(o.x.ak, o.x.inc[o.hi])); })) return;   // 전에 사람이 이 줄을 그분으로 정해 둔 표시가 있으면 그대로   // 사람이 "같은 사람"으로 켠 줄이 있으면 그대로(이사 전후로 두 번 적힌 한 사람 — 5차 발견 51)
      L.forEach(o => { o.x.off = `이 명단의 다른 가정의 세대주 줄과 함께 교적부의 ${e.name}(${e.birth || '생년월일 없음'}) 카드 한 장에 짝지어졌습니다 — 두 가정의 메모 · 심방이 섞이지 않게 이 가정을 통째로 미룹니다. 어느 줄이 그분인지 확인해 주세요.`; }); }); }
  /* 세대주가 서로 다른 사람이면 다른 가정이다: 이름 · 주소만으로 맞춘 것은 물린다(빈 칸을 채우기 전에 정한다. 사람이 켜 둔 줄은 그대로) */
  HS.forEach(x => { const { inc, dup, how } = x, T = Tof(x);
    x.clash = !!T && inc.some((p, i) => !dup[i] && p.rel === '세대주') && DB.people.some(o => o.hid === T && o.rel === '세대주' && !dup.includes(o));
    if (x.clash) inc.forEach((p, i) => { const e = dup[i]; if (!e || how[i] === 'same' || (fix.get(p.id) || {}).on) return;
      if (REL_SPOUSE.includes(p.rel) && isKid(e.rel) && !!e.phone && e.phone === (p.phone || p._ph)) return;   // 혼인해 새 가정의 배우자로 온 분
      x.used.delete(e); taken.delete(e); dup[i] = null; how[i] = ''; x.was[i] = null; hold(x, i, e, OTHERHEAD); }); });
  /* 가정을 통째로 미루는 경우(x.off = 까닭): 가져온 세대주는 새 카드가 되는데(사람이 "다른 사람"으로 정했거나 기본값), 함께 온 식구는 교적부에서 **이름이 같은 다른 세대주**의 가정에 들어 있다.
     세대주가 다른 사람이면 그 식구와 심방이 어느 집 것인지 가릴 수 없다 — 세대주만 새 가정으로 세우고 같은 심방을 두 집에 남기지 않는다(10차 발견 182). 아무것도 넣지 않고 까닭을 보인다 */
  HS.forEach(x => { const hi = x.inc.findIndex(q => q.rel === '세대주'); if (hi < 0 || x.dup[hi]) return; const hp = x.inc[hi], fam = [];
    x.inc.forEach((p, i) => { const e = x.dup[i]; if (!e || i === hi) return; const E0 = DB.people.find(m => m.hid === e.hid && m !== e && m.rel === '세대주' && nm(m.name) === nm(hp.name) && !sexBad(hp, m)); if (E0) fam.push([p, E0]); });
    if (fam.length) { const E0 = fam[0][1]; x.off = `${fam.map(f => f[0].name).join(' · ')}은(는) 교적부에서 이름이 같은 다른 세대주 ${E0.name}(${E0.birth || '생년월일 없음'})의 가정에 들어 있습니다. 가져오는 세대주 ${hp.name}(${hp.birth || '생년월일 없음'})이(가) 그분과 다른 사람이면 식구와 심방이 어느 집 것인지 가릴 수 없어 이 가정을 통째로 미룹니다(이번에는 이 가정의 줄을 넣지 않습니다). 같은 분이면 교적부의 ${E0.name} 카드의 생년월일 등을 맞게 고친 뒤 다시 가져오고, 다른 분이면 식구를 카드에서 옮긴 뒤 다시 가져오세요.`;   /* 미리 보기에 없는 단추를 안내하지 않는다(12차 발견 278) */ } });
  /* 빈 칸 채우기. 한 사람에게 여러 줄이 들어가면(사람이 켜서) 더 잘 맞는 줄부터 채우고, 그 줄들의 메모는 모두 남긴다 — 줄의 순서와 상관없게 */
  const many = new Map(), apart = new Set();   // apart: 이름 · 생년월일이 같은 분이 이 명단의 다른 가정에도 있지만 주소 · 배우자가 달라 따로 둔 줄
  const fillOne = (x, i) => {
    const p = x.inc[i], e = x.dup[i]; let ch = false; const hadBirth = !!e.birth;
    const famDept = p._fam && !(p._memPick != null && p.status === '재적' && MEM_OK.includes(e.status));   /* 제적 · 보관 · 이명인 분은 "우리 교회 교인"을 골라도 소속을 채우지 않는다(13차 발견 335) */   /* 학생 표의 가족 줄이 정한 소속(장년부)은 이미 있는 분의 빈 소속 칸에 넣지 않는다 — 사람이 "우리 교회 교인"으로 고른 때만(12차 발견 301) */
    for (const k in p) { if (k[0] === '_' || ['id', 'hid', 'ord', 'status', 'lunar', 'rel', 'no', 'links', 'pa', 'ma'].includes(k) || (k === 'dept' && famDept)) continue; if (p[k] && !e[k]) { e[k] = p[k]; ch = true; } }
    if (!hadBirth && e.birth) e.lunar = !!p.lunar;   // 생년월일을 채웠으면 음 · 양도 함께
    if (p.no && !e.no && !usedNo.has(noKey(p.no))) { e.no = p.no; usedNo.add(noKey(p.no)); ch = true; }
    if (p.birth && e.birth && p.birth.length > e.birth.length && p.birth.startsWith(e.birth)) { e.birth = p.birth; ch = true; }
    if (e.faith && !faithYear(e.faith) && faithYear(p.faith) && faithKind(e.faith) === faithKind(p.faith)) { e.faith = p.faith; ch = true; }   // 같은 신급인데 연도가 없었으면 연도를 채운다
    if (e.office && !officeYear(e.office) && officeYear(p.office) && officeKind(e.office) === officeKind(p.office)) { e.office = p.office; ch = true; }   // 같은 직분인데 받은 해가 없었으면 채운다
    if (!b.lite && e.status === '제적' && p.status === '보관') { e.status = '보관'; ch = true; res.kept++; }   // 예전 명단에서 보관해 둔 분이 제적으로 들어와 있었으면 보관으로
    if (p._mem) { if (p._memPick != null && MEM_OK.includes(e.status) && e.status !== p.status && !(isNon(e) && isNon(p))) { e.status = p.status; if (p.status === '재적' && !e.dept) e.dept = p.dept; ch = true; } }   /* 표마다 교회 · 직분이 다르게 적힌 분: 사람이 고른 때에만 교적부의 상태를 바꾼다(양쪽 다). 고르지 않으면 전에 정한 그대로(10차 발견 195) */
    else if (!b.lite && !p._fam && e.status === '비교인' && p.status === '재적') { e.status = '재적'; ch = true; }   // 오래된 명단(lite)은 이미 있는 카드의 상태를 바꾸지 않는다   // 가족 줄로만 적혀 있던 사람(비교인)이 명단에 교인으로 들어오면 재적으로
    if (yr(p.birth) && yr(e.birth) && !bOK(e.birth, p.birth)) { const t = tidyNote([e.note, `생년월일이 ${p.birth}로 적힌 명단도 있음`].filter(Boolean).join(' / ')); if (t !== e.note) { e.note = t; ch = true; res.bdiff = (res.bdiff || 0) + 1; } }   // 생년월일만 다른 같은 사람: 있던 것을 그대로 두고 다른 쪽을 적어 둔다
    if ((b.addNote || many.get(e) > 1) && p.note && e.note) { const t = tidyNote(e.note + ' / ' + p.note); if (t !== e.note) { e.note = t; ch = true; } }   // 기타는 없는 내용만 덧붙인다(상담내용 · 둘째 줄의 메모가 사라지지 않게)
    ids.set(p.id, e.id); x.ch[i] = ch; if (ch) { filled.add(e.id); touch(e.hid); }
  };
  { const jobs = []; HS.forEach(x => !x.off && x.dup.forEach((e, i) => { if (e) { many.set(e, (many.get(e) || 0) + 1); jobs.push({ x, i, k: ckey(x.inc[i]) }); } }));
    jobs.sort((m, n) => n.x.sc[n.i] - m.x.sc[m.i] || (m.k < n.k ? -1 : m.k > n.k ? 1 : 0)).forEach(j => fillOne(j.x, j.i)); }
  /* 혼인: 배우자와 함께 온 청년부는 장년부로(혼인하면 장년부) */
  const wed = (e, how, p) => { if (e.dept !== '청년부') return; e.dept = ADULT; e.group = ''; e.parish = ''; e.note = tidyNote([e.note, '기혼', `청년부에서 옴(${how})`].filter(Boolean).join(' / ')); touch(e.hid); res.wed++; const t = trace && trace.get(p.id); if (t) t.wed = '청년부'; };

  /* 분가 · 혼인으로 옮길 때 부모와의 선을 남기는 근거: 이 명단에서 그분을 **아들 · 딸로 적은 줄**(옛집의 자녀 줄). 그런 줄이 없으면 그 카드를 만든 줄.
     지금 가정의 세대주 줄을 근거로 적으면, 나중에 옛집의 자녀 줄을 "다른 사람"으로 풀어도 선이 끊기지 않는다(12차 발견 285) */
  /* 부모 가정 밑에 아들 · 며느리 · 손주로 함께 적혀 들어온 결혼한 자녀: 카드로는 따로 한 가정으로 — 주소 · 집전화는 부모 집과 같게, 부모 카드는 이어 둔다(2026-12-22 교역자 결정, 463).
     이번 명단에 적힌 분만. 누구의 배우자인지 모르는 며느리 · 사위와, 자녀가 여럿이라 부모를 알 수 없는 손주는 그 집에 그대로 둔다 */
  const splitMarried = () => { KINC.key = ''; const rowsIn = new Map(); HS.forEach(x => { if (!x.off) x.inc.forEach(p => { const id = ids.get(p.id); if (id) rowsIn.set(id, p); }); });
    [...new Set(DB.people.filter(q => rowsIn.has(q.id)).map(q => q.hid))].forEach(hid => { const F = DB.people.filter(q => q.hid === hid), head = F.find(q => q.rel === '세대주'); if (!head) return; const G = kinGraph(), kids = F.filter(q => isKid(q.rel) && !sibAge(head, q));
      const noted = k => marriedNote(k) || !!(rowsIn.get(k.id) || {})._wed, sx = k => normSex(k.sex) || kidSex(k.rel);
      /* 아들이 여럿이어도 혼인했다고 적힌 아들이 한 분, 짝을 모르는 며느리도 한 분이면 두 분이 부부다(딸 · 사위도) */
      const lone = {}; [['며느리', '남'], ['사위', '여']].forEach(([r, s]) => { const w = F.filter(q => q.rel === r && !G.mate.has(q.id) && !spId(q) && !spOf(q)), n = kids.filter(k => sx(k) === s && !G.mate.has(k.id) && noted(k)); if (w.length === 1 && n.length === 1) lone[n[0].id] = w[0]; });
      const mateOf = k => { const m = F.find(q => q.id === G.mate.get(k.id)); return m && /^(며느리|사위)$/.test(m.rel) ? m : lone[k.id] || null; }, mar = kids.map(k => ({ k, m: mateOf(k) })).filter(o => (rowsIn.has(o.k.id) || (o.m && rowsIn.has(o.m.id))) && (o.m || noted(o.k))); if (!mar.length) return;
      const plan = mar.map(({ k, m }) => ({ k, m, g: F.filter(q => GKID.test(q.rel || '') && ([k.id, m && m.id].some(id => id && (q.pa === id || q.ma === id)) || (kids.length === 1 && !(q.pa && G.P.has(q.pa)) && !(q.ma && G.P.has(q.ma)) && !sibAge(k, q) && (/^외/.test(q.rel) ? '여' : '남') === (normSex(k.sex) || kidSex(k.rel))))) }));
      plan.forEach(({ k, m, g }) => { const kp = keepParents(k, kidSrc(k)); if (kp.length) { kinWho.add(k.id); kinKeep += kp.length; }
        const o = houseOf(hid) || {}, h = Object.assign(H0(), { address: o.address || '', tel: o.tel || '', housing: o.housing || '', updated: now }), ks = normSex(k.sex) || kidSex(k.rel), slot = ks === '여' ? 'ma' : ks === '남' ? 'pa' : ''; if (o._addr) h._addr = o._addr; DB.houses.push(h); res.houses++; res.split++;
        /* 부모가 적혀 있던 손주는 그대로, 적혀 있지 않던 손주는 함께 옮기되 이분들의 자녀인지 "확인 필요"로 — 따로 사는 다른 자녀의 아이일 수 있다 */
        g.forEach(q => { if ([k.id, m && m.id].some(id => id && (q.pa === id || q.ma === id))) return; [[slot, k], [slot === 'pa' ? 'ma' : slot === 'ma' ? 'pa' : '', m]].forEach(([s, w]) => { if (s && w && !q[s]) q.links = capLinks((q.links || []).filter(v => v !== s[0] + 'c~' + w.id).concat(s[0] + 'c~' + w.id)); }); }); k.hid = h.id; k.ord = 0; k.rel = '세대주'; if (m) { m.hid = h.id; m.ord = 1; m.rel = '배우자'; }
        g.forEach((q, i) => { const s = normSex(q.sex) || (/손자$/.test(q.rel) ? '남' : /손녀$/.test(q.rel) ? '여' : ''); q.hid = h.id; q.ord = 2 + i; q.rel = s === '남' ? '아들' : s === '여' ? '딸' : '자녀'; });
        [k, m].forEach(q => { if (q && q.status === '재적' && q.dept === '청년부') { q.dept = ADULT; fitUnits(q, '청년부'); } }); touch(hid); KINC.key = '';
        if (trace) { const r = rowsIn.get(k.id), t = r && trace.get(r.id); if (t) t.split = { from: head.name, old: hid }; [m, ...g].filter(Boolean).forEach(q => { const r2 = rowsIn.get(q.id), t2 = r2 && trace.get(r2.id); if (t2) t2.moved = { from: head.name, to: k.name }; }); } });
      /* 같은 집에 짝을 모르는 며느리 · 사위가 남으면 "짝 미정" — 자녀가 떠나 한 분만 남았다고 그분의 배우자로 정해지지 않게 */
      if (kids.length > plan.length) DB.people.filter(q => q.hid === hid && /^(며느리|사위)$/.test(q.rel) && !G.mate.has(q.id) && !spId(q) && !spOf(q)).forEach(q => { q.links = capLinks((q.links || []).filter(v => !v.startsWith('s~')).concat('s~?')); }); }); KINC.key = ''; };
  const kidSrc = e => { const sg = []; HS.forEach(x2 => x2.inc.forEach((q, i2) => { if (x2.dup[i2] !== e) return; if (isKid(q.rel) && rowSig.get(q.id)) sg.push(rowSig.get(q.id)); sg.push(...(foldKid.get(q.id) || [])); }));   /* 이 줄에 접힌 옛집의 아들 · 딸 줄도 근거다 — 지금 세대주 줄의 표시를 적지 않는다(13차 발견 285) */ if (!sg.length) sg.push(...(e.links || []).filter(v => v.startsWith('k~')).map(v => v.slice(2)));   /* 이 명단에 아들 · 딸 줄이 없으면: 전에 이 카드를 그 집의 자녀로 넣은 줄(k~)이 근거다 — 지금 세대주 줄(c)이 아니다(14차 발견 348) */
    if (!sg.length) { const cl = (e.links || []).find(v => v[0] === 'c'); if (cl) sg.push(cl.slice(1)); } return sg.length ? 'f' + [...new Set(sg)].join('+') : ''; };
  const ownOf = new Map(); HS.forEach(x => !x.off && x.inc.forEach((p, i) => { if (x.dup[i] && lead(p)) ownOf.set(x.dup[i], x); })); let offRows = 0;   // 세대주 · 배우자 줄로 짝지어진 분 → 그 가정
  for (const x of HS) {
    const { h, inc, dup, how, was } = x;
    if (x.off) { inc.forEach(p => mark(p, { how: 'skip', by: 'fam', why: x.off })); offRows += inc.length; (res.offs = res.offs || []).push({ name: (inc.find(q => q.rel === '세대주') || inc[0]).name, n: inc.length, why: x.off }); continue; }
    /* 이번에 먼저 넣은 사람과 이름 + 생년월일이 같으면 같은 사람(한 사람이 두 가정에 적힌 경우) */
    inc.forEach((p, i) => { if (dup[i] || x.held.has(i) || !p.birth || p.birth.length !== 10) return; const o = added.get(key(p)); if (o && !x.used.has(o) && !sexBad(p, o) && (p._apart || o._apart || otherHome(x, i, o) || strangers(x, p, o) || (lead(p) && lead(o) && !!x.ak && !!addrOf(o) && x.ak !== addrOf(o) && !!(p.phone || p._ph) && !!(o.phone || o._ph) && (p.phone || p._ph) !== (o.phone || o._ph)))) apart.add(p.id);   // 배우자가 다르거나, 부모가 다른 집의 자녀이거나, 주소 · 전화가 모두 다른 세대주(8차 발견 100 · 101)
       else if (o && !x.used.has(o) && !sexBad(p, o)) { dup[i] = o; how[i] = 'same'; was[i] = shape(o); x.used.add(o); many.set(o, 2); fillOne(x, i); } });
    const aw = inc.map((p, i) => away(x, i));   // 분가한 자녀의 줄(가정을 옮기기 전에 정해 둔다)
    inc.forEach((p, i) => { if (dup[i]) mark(p, Object.assign({ how: how[i], filled: x.ch[i] }, was[i], aw[i] ? { away: headName(dup[i].hid) } : null, x.liveAsk.has(i) ? { live: { kind: 'away', now: x.liveAsk.get(i).now, same: x.liveAsk.get(i).same, into: (inc.find(q => q.rel === '세대주') || {}).name || '', eid: dup[i].id, ename: dup[i].name, ehouse: headName(dup[i].hid) } } : null)); });
    /* 이 가족이 들어갈 가정: 가져온 세대주가 이미 있는 분이면 그분의 가정이 기준이다 */
    const hi = inc.findIndex(p => p.rel === '세대주'), he = hi >= 0 ? dup[hi] : null, hasSp = inc.some(p => REL_SPOUSE.includes(p.rel)), couple = inc.map(p => p.rel === '세대주' || REL_SPOUSE.includes(p.rel));
    let T = x.clash ? null : he ? he.hid : Tof(x), split = null;
    /* 분가: 가져온 가족의 세대주가 교적부에서는 다른 세대주 밑의 자녀로 적혀 있고 주소도 다르면, 그 집에 식구를 더하는 것이 아니라
       새 가정을 만들어 그 사람(과 함께 온, 그 집에 있던 가족)을 옮긴다 */
    /* 주소를 견줄 수 없을 때(오래된 명단은 주소를 남기지 않는다): 가져온 가족이 "자기 가정"(배우자나 자녀 줄이 있다)이고 그 배우자 · 자녀가 부모 집의 식구로 들어 있지 않으면,
       명단이 그분을 세대주로 적은 대로 분가로 본다. 주소가 같다고 확인되면(3대가 한 집) 전처럼 그 집에 며느리 · 손주로 더한다 */
    const farAddr = !!(he && x.real && addrOf(he) && x.real !== addrOf(he)), sameAddr = !!(he && x.ak && addrOf(he) && x.ak === addrOf(he));
    const ownFam = hi >= 0 && inc.some((p, i) => i !== hi && (REL_SPOUSE.includes(p.rel) || (isKid(p.rel) && !!yr(p.birth) && !!yr(inc[hi].birth) && !sibAge(inc[hi], p)))) && !inc.some((p, i) => i !== hi && dup[i] && dup[i].hid === T);   // 배우자 줄이 있거나, 열다섯 살 넘게 어린 자녀 줄이 있다(나이가 가까운 "자녀"는 형제자매 묶음이다)
    /* 가져온 세대주가 교적부에서는 다른 세대주의 집 식구일 때(under) 어디에 둘지:
       · 주소가 다르다고 확인됨 → 그 집에서 나온다(분가).  · 주소가 같다고 확인됨 → 그 집에 그대로(며느리 · 손주로).
       · 그 집에서의 자리가 아들 · 딸 · 며느리 · 사위 · 부 · 모가 아니고(보호자 · 기타 …) 가족과 함께 왔으면 → 따로(그 집 세대주의 배우자 · 자녀가 되지 않게, 9차 발견 153).
       · 주소를 견줄 수 없으면: 자기 가족(배우자 · 자녀)이 함께 왔고 그 집에 들어 있지 않으면 분가. 그 밖에 집의 주소 · 심방을 들고 왔거나 가족과 함께 왔으면 **정하지 않고 묻는다**
         (미리 보기의 기본은 보류 — 혼자 사는 세대주의 주소와 심방이 아버지 집에 섞이지 않게, 9차 발견 151 · 154). 들고 온 것이 없으면 그 집에 그대로.
       미리 보기에서 고른 것(b.live)이 있으면 그대로 따른다 */
    const otherHead = !!T && DB.people.some(o => o.hid === T && o.rel === '세대주' && o.status === '재적' && !dup.includes(o)), under = !!(he && he.hid === T && otherHead && he.rel !== '세대주' && !REL_SPOUSE.includes(he.rel));
    const conv = under && (isKid(he.rel) || /^(며느리|사위|부|모)$/.test(he.rel || '')), others = inc.length > 1, brings = !!x.real || (visH.get(h.id) || []).length > 0, tl = hi >= 0 ? twLive.get(inc[hi].id) : null, pickL = under ? liveOf(inc[hi].id) || (tl ? liveOf(tl.oid) || tl.now : '') : '';
    const doubtKid = hi >= 0 && inc.some((p, i) => i !== hi && isKid(p.rel) && (b.roster ? sibDoubt(inc[hi], p) : sibAge(inc[hi], p)));   // 함께 온 자녀 줄이 부모 · 자식이라기엔 나이가 가깝다 → 저절로 그 집에 묶지 않고 묻는다(190). 일반 명단은 열 살 이하 차이도 — 명단에 아들로 적힌 분을 확인 없이 그 집 세대주의 아들(형제)로 옮기지 않는다(12차 발견 287)
    const marH = !!he && conv && !/^(부|모)$/.test(he.rel || '') && (hasSp || marriedNote(he) || marriedNote(inc[hi]) || !!inc[hi]._wed || (inc.some((p, i) => i !== hi && isKid(p.rel)) && !doubtKid));   // 결혼한 자녀 → 주소가 같거나 몰라도 분가(2026-12-22 교역자 결정, 463)
    let live = !under ? '' : farAddr || marH ? 'two' : !conv && others ? 'two' : sameAddr ? (doubtKid ? 'ask' : 'one') : ownFam ? 'two' : brings || others ? 'ask' : 'one'; if (pickL && !marH && !(pickL === 'one' && !conv && others)) live = pickL;
    if (under && trace && !tl && !farAddr && !marH && (conv || !others) && (live === 'ask' || pickL || sameAddr || ownFam)) { const t = trace.get(inc[hi].id); if (t) t.live = { kind: 'head', now: live, into: headName(T), rel: he.rel, same: sameAddr, why: sameAddr ? 'same' : ownFam ? 'fam' : 'ask' }; }
    if (under && live === 'two') {
      split = { from: headName(T), old: T }; h.updated = now; DB.houses.push(h); res.houses++; res.split++;
      inc.forEach((p, i) => { const e = dup[i]; if (e && e.hid === split.old) { { const h0 = DB.people.find(q => q.hid === e.hid && q !== e && q.rel === '세대주'); if (isKid(e.rel) && h0 && !h0.sex && e.pa !== h0.id && e.ma !== h0.id) (res.noSex = res.noSex || []).push(`${h0.name} ↔ ${e.name}`); } const kp = keepParents(e, kidSrc(e)); if (kp.length) { kinWho.add(e.id); kinKeep += kp.length; const t = trace && trace.get(p.id); if (t) (t.kin = t.kin || []).push(...kp.map(q => q.name)); } e.hid = h.id;   /* 옛집의 아들 · 딸 카드가 명단의 줄로 만든 카드이면 그 줄을 근거로 적는다 — 나중에 그 줄을 "다른 사람"으로 풀면 이 선도 끊긴다(어느 쪽을 먼저 넣었든 같게, 11차 발견 241) */ e.ord = p.ord; if (p.rel) e.rel = p.rel; } });   // 분가해도 부모(세대주)와의 선은 남긴다
      touch(split.old); T = h.id; const t = trace && trace.get(inc[hi].id); if (t) t.split = split;
    }
    /* 분가하지 않고 그 집에 그대로 있는 경우: 가져온 세대주가 그 집에서는 아들(딸)이면, 함께 온 가족의 관계를 그 집의 세대주 기준으로 바꿔 적는다
       (아들의 배우자 → 며느리, 아들의 자녀 → 손자 · 손녀). 그대로 "배우자"라고 넣으면 아버지의 배우자가 된다 */
    const ghost = inc.map((p, i) => !!dup[i] && !lead(p) && ((ownOf.has(dup[i]) && ownOf.get(dup[i]) !== x) || aw[i]));   // 자기 가정의 줄이 따로 있는 사람의 자녀 줄 · 교적부에 자기 가정이 따로 있는 분의 자녀 줄
    const sibRef = hi < 0 && T ? dup.find((e, i) => e && e.hid === T && isKid(inc[i].rel) && GKID.test(e.rel || '')) : null;   // 세대주 줄이 없는 형제자매 묶음에서, 이미 그 집의 손주로 있는 형제(8차 발견 125)
    const hv = he || x.headE || null, relAs0 = p => relVia(hv && !split && T && hv.hid === T ? hv : null, p), relAs = p => (sibRef && isKid(p.rel) && sibAge(sibRef, p) !== null && Math.abs(yr(sibRef.birth) - yr(p.birth)) < 25 && yr(p.birth) ? (sx => (sx ? (/^외/.test(sibRef.rel) ? '외' : '') + sx : '손주'))(p.sex === '여' || kidSex(p.rel) === '여' ? '손녀' : p.sex === '남' || kidSex(p.rel) === '남' ? '손자' : '') : relAs0(p));   // 형제가 손주이면 그 형제자매도 손주
    const fresh = inc.filter((p, i) => !dup[i]);
    const sig0 = new Map(inc.map(p => [p.id, sigOf(x.ak, p)]));   // 관계를 바꿔 적기 전의 줄 표시
    const addNew = (p, hid) => { if (sig0.has(p.id)) p.links = ['c' + sig0.get(p.id)]; if (p.no && usedNo.has(noKey(p.no))) p.no = ''; if (p.no) usedNo.add(noKey(p.no)); p.hid = hid; DB.people.push(p); if (p.birth && p.birth.length === 10) added.set(key(p), p); res.people++; ids.set(p.id, p.id); };
    let H = T;
    if (!T) {   // 처음 보는 가족(또는 세대주가 다른 가정): 새 가정
      if (fresh.length) { h.updated = now; DB.houses.push(h); res.houses++; fresh.forEach(p => { addNew(p, h.id); mark(p, { how: 'new', house: '' }); }); H = h.id; }
      const vt = fresh.length ? h.id : (dup.find(Boolean) || {}).hid; if (vt) (visH.get(h.id) || []).forEach(v => addVisit(v, vt));
    } else {
      /* 이미 있는 가정: 새로 온 가족은 그 가정에 더하고, 가져온 가족이 통째로 들어 있던 다른 가정(예: 자녀만 있던 가정)은 이 가정으로 합친다 */
      fill(houseOf(T), h);
      if (fresh.length) {
        const hadHead = fresh.some(p => p.rel === '세대주');
        inc.forEach((p, i) => { const e = dup[i]; if (e && !ghost[i] && p.rel && (!e.rel || (hadHead && e.rel === '세대주' && p.rel !== '세대주'))) e.rel = relAs(p); });
        const tn = split ? '' : headName(T), hinted = !!x.hintWhy && !he && x.hint === T; fresh.forEach(p => { p.rel = relAs(p); p.ord = split ? p.ord : 1000 + p.ord; addNew(p, T); if (!split) res.joined++; mark(p, Object.assign({ how: 'new', house: tn }, hinted ? { hint: { house: tn, why: x.hintWhy } } : null)); }); touch(T);
        x.up.forEach(i => { const e = dup[i]; if (!e || e.hid !== T || e.rel === '세대주') return; const pos = { rel: e.rel, sex: e.sex, birth: e.birth };   // e는 방금 아들 · 딸로 바뀌었다
          DB.people.filter(m => m.hid === T && m !== e && !dup.includes(m) && !fresh.includes(m)).forEach(m => { if (isKid(m.rel) && !sibAge(e, m) && e.sex) { const k = e.sex === '여' ? 'ma' : 'pa'; if (!m[k] && m.pa !== e.id && m.ma !== e.id) { m[k] = e.id; m[k + 'By'] = ''; } }   // 그분의 자녀로 적혀 있던 것을 부모 카드로 남긴다
            const r0 = m.rel; m.rel = relVia(pos, m);
            /* 사람이 "한 가정으로"를 골랐는데 그분의 자녀가 나이가 가깝다: 명단에 적힌 대로 손주로 두고(형제로 바꾸지 않는다) 부모는 잇지 않는다 — "확인 필요"로 남는다(13차 발견 287) */
            if (isKid(r0) && sibAge(e, m)) { const f = m.sex === '여' || kidSex(r0) === '여', ml = m.sex === '남' || kidSex(r0) === '남'; if (isKid(m.rel)) m.rel = f ? '손녀' : ml ? '손자' : '손주'; m.note = tidyNote([m.note, `명단에는 ${e.name}의 ${r0}로 적혀 있음(나이 차가 가까워 부모 · 자녀인지 확인 필요)`].filter(Boolean).join(' / ')); } }); res.up = (res.up || 0) + 1; });
      }
      const dupSet = new Set(dup.filter((e, i) => e && !ghost[i])), moved = [];
      new Set([...dupSet].map(e => e.hid)).forEach(oh => {
        if (oh === T) return; const mem = DB.people.filter(o => o.hid === oh); if (!mem.length || !mem.every(o => dupSet.has(o))) return;
        const from = headName(oh);
        mem.forEach(o => { const i = dup.indexOf(o); o.hid = T; o.ord = 1000 + inc[i].ord; if (inc[i].rel) o.rel = relAs(inc[i]); res.joined++; moved.push([inc[i], from]); });
        fill(houseOf(T), houseOf(oh) || {}); moveVisits(oh, T); DB.houses = DB.houses.filter(o => o.id !== oh); res.merged++; touch(T);
      });
      /* 명단의 주소가 교적부의 주소와 다르면: 교적부의 것을 그대로 두되(빈 칸만 채운다) 미리 보기에 알린다 — 이사한 집을 놓치지 않게 */
      const Hh = houseOf(T); if (!split && x.real && Hh && aK(Hh.address) && aK(Hh.address) !== x.real) { res.addr++; const t = trace && trace.get(inc[hi >= 0 ? hi : 0].id); if (t) t.addr = h.address; }
      if (trace && moved.length) { const tn = headName(T); moved.forEach(([p, from]) => { const t = trace.get(p.id); if (t) t.moved = { from, to: tn }; }); }   // 가정이 합쳐져 옮겨 가는 사람
      /* 분가해 나온 가정: 옛집에 이미 있는 같은 심방이 **이 줄들에서 온 것**이면 옛집에 그대로 두고 새 가정에 또 넣지 않는다(11차 발견 245). 옛집 사람의 줄에서 온 같은 날 기록이면 두 집의 기록이다 — 새 가정에도 넣는다(12차 발견 286).
         옛집에 둔 날은 새 가정 세대주 카드에 'v~' + 날짜로 적어 두어, 같은 명단을 다시 넣어도 새 가정에 또 만들지 않는다(12차 발견 245) */
      /* 옛집의 기록이 "이 가족의 줄들에서만" 온 것일 때만 같은 심방으로 본다 — 옛집 세대주의 줄 등 다른 사람의 줄도 함께 적은 기록이면 두 집의 기록이다(13차 발견 321).
         같은 가족 안에서 적은 줄만 바뀐 것(아들 줄 → 며느리 줄)은 같은 심방이다(322). 옛집에 둔 기록은 그 기록의 id와 함께 적어 두고(v~날짜~id), 다시 넣을 때 그 기록만 본다 — 상관없는 집의 같은 날 심방 때문에 빠지지 않게(313) */
      const HC = DB.people.find(o => o.hid === T && o.rel === '세대주'), famK = new Set(inc.map(p => rowKey.get(p.id)).concat(dup.filter(Boolean).map(e => nm(e.name) + '/' + (e.birth || ''))).filter(Boolean)),
        famAd = (() => { const a = aK(h.address || h._addr); return a ? adH(a) : ''; })(),
        fromHere = o => !o.src || o.src.split(',').every(t => { const [k, ad] = t.split('@'); return famK.has(k) && (!ad || !famAd || ad === famAd); }) /* 옛집에 살 때(다른 주소에서) 적은 기록은 새 가정의 기록과 다른 심방이다(14차 발견 350) */, marks = d => (!HC || !d ? [] : (HC.links || []).filter(t => t === 'v~' + d || t.startsWith('v~' + d + '~'))),
        oldAt = (v, L) => L.map(t => t.split('~')[2]).filter(Boolean).map(id => DB.visits.find(o => o.id === id)).find(o => o && o.hid !== T && coversVisit(o, v)) ||
          (L.includes('v~' + v.date) ? DB.visits.find(o => o.hid !== T && o.date === v.date && coversVisit(o, v) && [HC.pa, HC.ma].some(id => !!id && DB.people.some(q => q.id === id && q.hid === o.hid))) : null);   // 예전 꼴(v~날짜): 세대주의 부모 집만 본다
      (visH.get(h.id) || []).forEach(v => { const vk = o => { res.vkeep = (res.vkeep || 0) + 1; (res.vkeptL = res.vkeptL || []).push(`${headName(o.hid)} 가정 ${v.date}`); const t = trace && trace.get(inc[hi >= 0 ? hi : 0].id); if (t) { t.vkeep = (t.vkeep || 0) + 1; (t.vkept = t.vkept || []).push({ date: v.date, house: headName(o.hid) }); } };
        if (split) { const o = DB.visits.find(q => q.hid === split.old && coversVisit(q, v) && fromHere(q)); if (o) { vk(o); if (HC && v.date && !marks(v.date).includes(`v~${v.date}~${o.id}`)) { HC.links = capLinks((HC.links || []).filter(t => t !== 'v~' + v.date).concat(`v~${v.date}~${o.id}`)); touch(T); } return; } }
        if (!split && v.date && v._src) { const L = marks(v.date); if (L.length) { const o = oldAt(v, L); if (o) { vk(o); return; } if (!DB.visits.some(q => q.hid === T && coversVisit(q, v))) (res.vback = res.vback || []).push(`${headName(T)} 가정 ${v.date}`); } }   /* 이미 새 가정에 넣은 기록이면 다시 알리지 않는다(14차 발견 351) */   // 옛집에 둔 기록이 지워졌거나 고쳐졌다 → 이 가정에 넣고 알린다
        addVisit(v, T); });   // 분가해 나온 가정: 옛집에 이미 있는 같은 심방은 옛집에 그대로 두고 새 가정에 또 넣지 않는다(11차 발견 245)
    }
    /* 혼인: 가져온 가족의 배우자가 교적부에서는 다른 집의 자녀(아들 · 딸)로 있으면 이 가정으로 옮긴다(부부가 각각 부모 집에 적혀 있던 경우) */
    if (H) inc.forEach((p, i) => {
      const e = dup[i]; if (!e || !REL_SPOUSE.includes(p.rel) || e.hid === H || !isKid(e.rel)) return;
      const oh = e.hid, from = headName(oh), kp = keepParents(e, kidSrc(e)); if (kp.length) { kinWho.add(e.id); kinKeep += kp.length; } e.hid = H; e.ord = H === h.id ? p.ord : 1000 + p.ord; e.rel = relAs(p); touch(oh); touch(H); res.joined++;
      if (!DB.people.some(o => o.hid === oh)) { fill(houseOf(H), houseOf(oh) || {}); moveVisits(oh, H); DB.houses = DB.houses.filter(o => o.id !== oh); res.merged++; }
      const t = trace && trace.get(p.id); if (t) t.moved = { from, to: headName(H) };
    });
    if (hasSp) { if (he) wed(he, split ? '혼인 · 분가' : '혼인', inc[hi]); else if (x.headE && T && x.headE.hid === T) wed(x.headE, '혼인', inc.find(p => REL_SPOUSE.includes(p.rel))); inc.forEach((p, i) => { if (dup[i] && REL_SPOUSE.includes(p.rel)) wed(dup[i], '혼인', p); });
      inc.forEach((p, i) => { if (dup[i] || !couple[i] || p.dept !== '청년부') return; p.dept = ADULT; p.group = ''; p.parish = ''; p.note = tidyNote([p.note, '기혼', '청년부 명단에서 옴(혼인)'].filter(Boolean).join(' / ')); res.wed++; const t = trace && trace.get(p.id); if (t) t.wed = '청년부'; }); }   // 새로 넣는 부부도 같은 때에 장년부로(다시 가져올 때 바뀌는 것이 없게)
    if (H) headFirst(DB.people.filter(o => o.hid === H));
  }
  folds.forEach(([own, sg, mine, rid]) => { const e = DB.people.find(q => q.id === ids.get(own.id)); if (e) { linkNew.push([e, sg]); if (mine) joins.push([e, sg, rid]); } });
  /* 아들 · 딸 줄로 짝지어진 카드에는 그 줄의 표시를 'k~'로 남긴다 — 나중에 그 줄이 없는 명단으로 분가해도 부모와의 선의 근거로 쓰고, 그 줄을 "다른 사람"으로 정하면 함께 끊는다(14차 발견 348) */
  HS.forEach(x => { if (x.off) return; x.inc.forEach((p, i) => { const e = x.dup[i], sg = rowSig.get(p.id); if (!e || !sg || !isKid(p.rel) || x.held.has(i) || revoke.some(r => r.p === p)) return; const E = DB.people.find(q => q.id === (ids.get(p.id) || e.id)); if (E && !(E.links || []).includes('k~' + sg)) E.links = capLinks((E.links || []).concat('k~' + sg)); }); });
  linkNew.forEach(([e, sg, x, p]) => { if (x && x.off) return; const lo = x && p ? 'x~' + looseOf(x.ak, p) : '', L = (e.links || []).filter(v => v !== 'x~' + sg && v !== lo); if (!L.includes(sg)) { e.links = capLinks(L.concat(sg)); touch(e.hid); } else if (L.length !== (e.links || []).length) { e.links = L; touch(e.hid); } });   // 다시 같은 사람으로 정하면 "다른 사람" 표시(x~)를 지운다   // 사람이 같은 사람으로 정한 줄의 표시를 그분의 카드에 남긴다
  if (trace) apart.forEach(id => { const t = trace.get(id); if (t) t.apart = true; });
  if (trace) xp.forEach((e, id) => { const t = trace.get(id), c = e && e.id ? e : DB.people.find(q => q.id === ids.get(id)); if (!t || !c) return; const m = (c.links || []).filter(v => v[0] === 'x').map(v => DB.people.find(q => q.id === v.slice(1))).find(q => q && nm(q.name) === nm(c.name));
    t.xpair = { id: c.id, name: c.name, house: headName(c.hid), rel: c.rel || '', mate: m ? { id: m.id, name: m.name, house: headName(m.hid), full: `${m.name} ${m.birth || '(생년월일 없음)'}${m.rel ? ' · ' + m.rel : ''}${m.phone ? ' · ' + m.phone : ''}`, eaddr: (houseOf(m.hid) || {}).address || '' } : null }; });   // 짝(처음에 견주었던 카드)도 남긴다 — "다시 정하기"는 그분과 다시 견준다(11차 발견 237)
  res.skip = skipped.size + offRows; if (trace) skipped.forEach((by, id) => trace.set(id, { how: 'skip', by }));
  /* 배우자 칸에서 만든 카드: 누구의 배우자인지 그분의 카드 id로 남긴다(links 's~') — 이름만 남기면 분가한 뒤 같은 집의 같은 이름 형제와 부부로 보인다(14차 발견 363) */
  DB.people.forEach(q => { if (!q._spOf) return; const t = ids.get(q._spOf); if (t && IDX.person && t !== q.id) q.links = (q.links || []).filter(v => !v.startsWith('s~')).concat('s~' + t); });
  if (!b.roster) splitMarried();
  /* "미혼"이라 적힌 아들(딸)만 있는 집의 며느리(사위): 짝 미정이라고 카드에 남긴다 — 오래된 명단은 결혼 칸을 남기지 않아, 다시 넣을 때 부부로 보고 분가하던 것(23차 발견 749) */
  { KINC.key = ''; const G = kinGraph(); DB.people.filter(q => /^(며느리|사위)$/.test(q.rel || '') && !G.mate.has(q.id) && !spId(q) && !spOf(q) && DB.people.some(k => k.hid === q.hid && k._single && isKid(k.rel))).forEach(q => { q.links = capLinks((q.links || []).concat('s~?')); }); KINC.key = ''; }
  DB.people.forEach(p => { ['_wed', '_single', '_ph', '_row', '_spOf', '_spNo', '_apart', '_amb', '_ambTo', '_ambNote', '_ambPick', '_hid0', '_vis', '_mem', '_memPick', '_mem0', '_fam', '_fromRow'].forEach(k => { delete p[k]; }); }); DB.visits.forEach(v => { delete v._from; delete v._src; }); DB.houses.forEach(h => { delete h._addr; delete h._rows; });   // 알아보는 데에만 쓴 전화 · 주소는 남기지 않는다
  twins.forEach((t, id) => { ids.set(id, ids.get(t.own.id)); if (trace) trace.set(id, ids.get(t.own.id) ? { how: 'twin', house: t.house, tw: t.tw } : { how: 'skip', by: 'fam' }); });
  if (trace) { twAsk.forEach((a, id) => { const t = trace.get(id); if (t) t.twAsk = a; }); twOne.forEach((a, id) => { const t = trace.get(id); if (t) t.tw = a; }); }
  { const P = new Map(DB.people.map(p => [p.id, p])), put = (a, b2) => { const L = a.links || []; if (!L.includes('x' + b2.id)) a.links = capLinks(L.concat('x' + b2.id)); };
    notSame.forEach(([pid, eid]) => { const n = P.get(ids.get(pid)), e = P.get(eid); if (n && e && n !== e) { put(n, e); put(e, n); } });
    twNot.forEach(([oid, wid]) => { const n = P.get(ids.get(oid)), e = P.get(ids.get(wid)); if (n && e && n !== e) { put(n, e); put(e, n); } }); }
  { const P = new Map(DB.people.map(p => [p.id, p]));
    /* 사람이 "다른 사람"으로 정한 줄: 그분의 카드에 남아 있던 이 줄의 표시를 지우고(다음에 다시 켜 둔 채 나오지 않게), 이 줄 때문에 이어 둔 부모 카드(이 가족의 세대주)도 끊는다 */
    revoke.forEach(r => { const e = P.get(r.e.id); if (!e || (r.x.off && !r.mine)) return; const L = e.links || []; if (L.includes(r.sg) || L.includes('c' + r.sg) || L.includes('k~' + r.sg)) { e.links = L.filter(v => v !== r.sg && v !== 'c' + r.sg && v !== 'k~' + r.sg); touch(e.hid); } if (r.mine) { const add = ['x~' + r.sg, 'x~' + looseOf(r.x.ak, r.p)].filter(v => !(e.links || []).includes(v)); if (add.length) { e.links = capLinks((e.links || []).concat(add)); touch(e.hid); } }   // 가정을 통째로 미뤄도 사람이 직접 "다른 사람"으로 정한 것은 남긴다 — 다음에 전에 정한 짝이 다시 켜지지 않게(11차 발견 238)
      /* 부모 카드: **이 줄이 근거인 선만** 끊는다 — 이 줄이 자녀 줄이면 그 카드의 부모 칸, 부모(부 · 모) 줄이면 그 카드를 부모로 이은 자녀의 칸(11차 발견 243).
         카드에서 직접 이었거나 다른 줄 · 다른 명단으로 이은 선은 그대로 두고 누구와 누구의 선인지 알린다 */
      const sigs = [r.sg, rowSig.get(r.p.id)].filter(Boolean), t = trace && trace.get(r.p.id);
      P.forEach(c => ['pa', 'ma'].forEach(k => { if (!c[k] || !(c === e || c[k] === e.id) || !bySrc(c[k + 'By'], sigs)) return; const a = P.get(c[k]); c[k] = ''; c[k + 'By'] = ''; res.cut = (res.cut || 0) + 1; touch(c.hid); if (t) t.cut = { c: c.name, a: a ? a.name : '', lab: k === 'pa' ? '아버지' : '어머니' }; }));
      const hr = isKid(r.p.rel) ? r.x.inc.find(q => q.rel === '세대주') : null, hc = hr && P.get(ids.get(hr.id));
      if (hc && hc !== e) ['pa', 'ma'].forEach(k => { if (e[k] !== hc.id) return; res.keptPar = (res.keptPar || 0) + 1; if (t) t.keptPar = { c: e.name, a: hc.name, lab: k === 'pa' ? '아버지' : '어머니' }; });
      /* 부 · 모 줄을 "다른 사람"으로 풀었는데 세대주 카드에는 그 자리로 이분을 카드에서 직접 이어 두었다: 이어 둔 것은 그대로 두고, 이 줄로 새로 만드는 카드는 세대주의 부모로 치지 않는다 — 미리 알린다(12차 발견 243) */
      const pk = /^(부|아버지)$/.test(r.p.rel || '') ? 'pa' : /^(모|어머니)$/.test(r.p.rel || '') ? 'ma' : '', hr2 = pk && r.x.inc.find(q => q.rel === '세대주'), hc2 = hr2 && P.get(ids.get(hr2.id)); if (hc2 && hc2[pk] === e.id && t) t.twoPar = { c: hc2.name, a: e.name, lab: pk === 'pa' ? '아버지' : '어머니' }; });
    /* 사람이 "같은 사람"으로 정한 줄: 교적부에 이 줄로 따로 만들어 둔 카드(부모 집의 가족 카드)가 있으면 그분의 카드로 합친다 — 두 장이 남지 않게(새 발견 2). 가정 · 심방은 그대로이고, 사진이 있는 카드는 손대지 않는다 */
    const foldCard = (C, E) => { const hadBirth = !!E.birth; if (!E.society && C.society) E.socBy = C.socBy || ''; for (const k in C) { if (k[0] === '_' || k === 'socBy' || ['id', 'hid', 'ord', 'status', 'statusDate', 'statusNote', 'lunar', 'rel', 'photo', 'note', 'dept', 'parish', 'group', 'links', 'pa', 'ma', 'paBy', 'maBy', 'no'].includes(k)) continue; if (C[k] && !E[k]) E[k] = C[k]; }
      ['pa', 'ma'].forEach(k => { if (C[k] && C[k] !== E.id && !E[k]) { E[k] = C[k]; E[k + 'By'] = C[k + 'By'] || ''; } else if (C[k] && C[k] === E[k] && !C[k + 'By']) E[k + 'By'] = ''; });   // 없어지는 카드에 이어 둔 부모 카드는 남는 카드로 넘긴다(10차 발견 181). 같은 부모를 한쪽은 직접 이었으면 직접 이은 것으로 남긴다(11차 발견 242)
      if (!hadBirth && E.birth) E.lunar = !!C.lunar; E.note = tidyNote([E.note, C.note].filter(Boolean).join(' / '));
      const mineL = (E.links || []).filter(v => v !== 'x' + C.id), add = [...new Set((C.links || []).flatMap(v => (v[0] === 'c' ? [v, v.slice(1)] : [v])))].filter(v => v !== 'x' + E.id && v !== 'x' + C.id && !mineL.includes(v)); E.links = capLinks(mineL.concat(add));
      DB.people.forEach(q => { if (q.pa === C.id) q.pa = E.id; if (q.ma === C.id) q.ma = E.id; if (q !== E && q !== C && (q.links || []).includes('x' + C.id)) q.links = [...new Set(q.links.map(v => (v === 'x' + C.id ? 'x' + E.id : v)))]; }); if (E.pa === E.id) E.pa = ''; if (E.ma === E.id) E.ma = '';
      DB.people = DB.people.filter(q => q !== C); touch(C.hid); touch(E.hid); };
    /* 사진이 있는 카드 · 두 카드에 이어 둔 부모 카드가 서로 다른 경우는 여기서 합치지 않고 두 장을 남긴다 — 그 까닭을 그 줄에 알린다(10차 발견 181 · 187) */
    /* "다시 정하기"에서 같은 사람으로 켠 줄(ka: 전에 따로 둔 카드): 두 카드의 "다른 사람" 표시를 지우고, 따로 둔 카드를 그분의 카드로 합친다 — 생년월일을 채워 줄의 표시가 바뀌어도(12차 발견 282) */
    joins.forEach(([e0, sg, rid, x, ka]) => { const E = P.get(e0.id); if (!E || (x && x.off)) return; const alt = ka && P.get(ka);
      const cs = (alt && alt !== E ? [alt] : byLink.get('c' + sg) || []).filter(c => c !== E && P.get(c.id) === c && !lead(c) && c.hid !== E.hid && !sexBad(c, E)), unX = () => { if (alt) [[E, alt], [alt, E]].forEach(([a, b2]) => { if ((a.links || []).includes('x' + b2.id)) { a.links = a.links.filter(v => v !== 'x' + b2.id); touch(a.hid); } }); };
      if (cs.length !== 1) return unX(); const C = cs[0];
      const clash = ['pa', 'ma'].some(k => C[k] && E[k] && C[k] !== E[k] && C[k] !== E.id && E[k] !== C.id);
      const kc = !C.photo && !clash && mergeKinClash(E.id, [C.id], { pa: E.pa || (C.pa !== E.id ? C.pa : '') || '', ma: E.ma || (C.ma !== E.id ? C.ma : '') || '' });   /* 윗대 · 아랫대로 이어진 두 카드, 한 분이 아버지 · 어머니 양쪽이 되는 합치기는 하지 않는다(13차 발견 311 · 325) */
      if (C.photo || clash || kc) { res.joinNo = (res.joinNo || 0) + 1; const t = trace && rid && trace.get(rid); if (t) t.joinNo = { name: C.name, house: headName(C.hid), why: C.photo ? 'photo' : kc ? 'kin' : 'par', msg: kc ? mergeKinMsg(kc) : '' }; return; }
      unX(); foldCard(C, E); P.delete(C.id); ids.forEach((v, k) => { if (v === C.id) ids.set(k, E.id); }); DB.people.forEach(q => { if ((q.links || []).includes('x' + C.id)) q.links = q.links.filter(v => v !== 'x' + C.id); }); res.joinC = (res.joinC || 0) + 1; }); }
  /* 관계의 근거를 교적부에 들어간 사람의 id로 잇는다: 자녀와 부모가 서로 다른 가정에 있을 때만 부모 카드(pa · ma)를 남긴다. 이미 이어 둔 것은 바꾸지 않고, 자녀 · 손주를 부모로 잇지 않는다 */
  { KINC.key = ''; const P = new Map(DB.people.map(p => [p.id, p])); res.kin = 0; res.kinN = kinKeep;
    kinEv.forEach(ev => { const c = P.get(ids.get(ev.c)), a = P.get(ids.get(ev.a)); if (!c || !a || c === a || c.pa === a.id || c.ma === a.id) return;
      if (!ev.k) { if (c.hid !== a.hid) (res.noSex = res.noSex || []).push(`${a.name} ↔ ${c.name}`); return; } if (c[ev.k]) return;
      if (c.hid === a.hid && !GKID.test(c.rel || '')) return;   // 같은 집: 가족사항에 적힌 그대로라 따로 잇지 않는다. 손주로 들어간 자녀(3대가 한 집)만 부모가 누구인지 남긴다(독립 검증 우선 3)
      if (linkParent(c, ev.k, a, true, 'f' + [rowSig.get(ev.c), rowSig.get(ev.a)].filter(Boolean).join('+')).bad) return; res.kinN++; kinWho.add(c.id); touch(c.hid); const t = trace && trace.get(ev.c); if (t) (t.kin = t.kin || []).push(a.name); });
    res.kin = kinWho.size; KINC.key = ''; }
  res.filled = filled.size;   // 빈 칸을 채운 "사람" 수(채운 횟수가 아니라, 가정만 옮긴 사람도 아니다)
  /* 심방: 새 기록 = 가져오기 전에는 없던 것, 보완 = 전부터 있던 기록의 내용이 달라진 것, 정리 = 명단의 여러 줄이 한 건이 된 것 */
  { const now2 = new Map(DB.visits.map(v => [v.id, VKEYS.map(k => vv(v, k)).join('\u0001')])); res.visits = [...now2.keys()].filter(id => !vOld.has(id)).length; res.vfill = vStat.hit.size; res.vjoin = Math.max(0, vStat.rows - vStat.dup - vStat.old - res.visits); }
  if (trace) asks.forEach((a, id) => { const t = trace.get(id) || {}; t.ask = a; trace.set(id, t); });
  [['depts', 'dept'], ['offices', 'office'], ['faiths', 'faith']].forEach(([lk, pk]) => { new Set(DB.people.map(p => (pk === 'faith' ? faithKind(p.faith) : pk === 'office' ? officeKind(p.office) : p[pk])).filter(Boolean)).forEach(v => { if (!DB.lists[lk].includes(v)) DB.lists[lk].push(v); }); });
  return res;
}
/* 미리 보기는 실제로 가져올 때와 똑같은 계산을 교적부의 사본에 해 본 결과다 — 미리 보기와 저장한 결과가 달라지지 않게 */
function dryRun(b) {
  const real = DB, copy = o => JSON.parse(JSON.stringify(o)), trace = new Map(); let res;
  try { DB = copy(real); const bb = copy({ houses: b.houses, people: b.people, visits: b.visits }); bb.fix = b.fix; bb.live = b.live; bb.reask = b.reask; bb.addNote = b.addNote; bb.roster = b.roster; bb.lite = b.lite; res = applyBundle(bb, trace);
    /* 실제로 들어갈 사진 수: 이미 사진이 있는 카드에는 넣지 않는다 */
    if (b.photos) { const got = new Set(); b.photos.forEach((im, pid) => { const q = DB.people.find(o => o.id === res.ids.get(pid)); if (q && !q.photo) got.add(q.id); }); res.photos = got.size; }
  } finally { DB = real; reindex(); }
  return { res, trace };
}
/* 예전 엑셀에 전출 · 소천으로 적힌 분 가운데 교적부에는 재적인 분: 바꿀 것을 보여 주고 켜 둔 분만 바꾼다. 가족을 어디에 둘지 정하지 못해 미룬 줄도 이름 · 생년월일이 같은 카드가 하나뿐이면 상태는 바꿀 수 있다.
   꺼 두는 분: 이 명단에 다른 줄이 또 있는 분 · 목장이 직접 적힌 분(지금 나오시는 분일 수 있다) · 생년월일이 꼭 같지는 않은 분 */
function stPlan(b, r, trace) {
  const L = new Map(), lost = []; if (!b.stOld || !b.stOld.size || !ME.all) return { L: [], lost };
  const find = p => { const e = IDX.person.get(r.ids.get(p.id)); if (e) return e; const c = DB.people.filter(q => !q.shadow && q.name === p.name && (p.birth || '').length >= 10 && q.birth === p.birth && (!p.sex || !q.sex || p.sex === q.sex)); return c.length === 1 ? c[0] : null; };
  const live = new Set(b.people.filter(p => !b.stOld.has(p.id)).map(p => r.ids.get(p.id)).filter(Boolean));
  b.people.forEach(p => { const o = b.stOld.get(p.id); if (!o) return; const e = find(p); if (!e) { if ((trace.get(p.id) || {}).how === 'skip') lost.push(p.name); return; } if (e.status !== '재적') return;
    const had = L.get(e.id), why = had && had.s !== o.s ? `명단에 ${had.s} · ${o.s}(으)로 다르게 적혀 있음` : live.has(e.id) ? '이 명단에 다른 줄도 있음' : (e.parish || e.group) && !e.unitBy ? '지금 목장(반)이 적혀 있음' : e.birth !== p.birth ? '생년월일이 꼭 같지는 않음' : ''; L.set(e.id, { e, s: o.s, note: o.why, why }); });
  return { L: [...L.values()], lost };
}
const stPickOn = (b, x) => (b.stPick && b.stPick.has(x.e.id) ? b.stPick.get(x.e.id) : !x.why);
function stApply(L) {   // 켠 분의 상태를 바꾼다. 떠난 날은 모르므로 비워 둔다 → { n, heads }
  const heads = []; let n = 0; L.forEach(x => { const p = IDX.person.get(x.e.id); if (!p || p.status !== '재적') return; p.status = x.s; p.statusDate = ''; p.statusNote = x.note || ''; touchH(p); n++; if (p.rel === '세대주') heads.push(p); }); reindex(); return { n, heads: heads.filter(p => headCan(p.hid).length).map(p => p.name) };
}
const stTold = o => (o.n ? `상태를 바꾼 사람 ${o.n}명${o.heads.length ? ` · 세대주였던 분: ${o.heads.slice(0, 12).join(', ')}${o.heads.length > 12 ? ` 등 ${o.heads.length}명` : ''} — 카드의 정리 ▾ → "세대주 바꾸기"에서 다음 세대주를 정해 주세요` : ''}` : '');
function previewBundle(sel, b) {
  const box = $(sel);
  if (!b.people.length) { box.innerHTML = `<div class="pv w">가져올 사람이 없습니다.${b.notes.length ? '<ul>' + b.notes.map(n => `<li>${esc(n)}</li>`).join('') + '</ul>' : ''}</div>`; return; }
  b.people.forEach(p => { p.note = tidyNote(p.note); });   // 미리 보기의 기타 칸도 실제로 들어갈 모습으로(되풀이된 토막을 뺀 것)
  b.live = b.live || new Map();   // "한 가정으로 / 따로 두 가정"을 사람이 고른 줄(줄의 id → 'one' | 'two')
  b.fix = b.fix || new Map();   // 같은 사람인지 묻는 줄마다 { eid: 견준 분, on: 켜짐, why: 까닭 } — 처음 보여 준 대로 굳혀 두고, 사람이 누른 줄만 바꾼다
  const CAPV = 600, order = new Map(b.houses.map((h, i) => [h.id, i]));
  /* 어느 세대주의 가족인지 가릴 수 없는 줄(엑셀 — 9차 발견 141): 기본은 보류. 미리 보기에서 가정을 고르면 그 가정의 줄로 옮긴다 */
  const ambHold = p => b.fix.set(p.id, { skip: true, auto: true, amb: true, o: { name: p.name, full: p.name, house: '' } });
  b.people.forEach(p => { if (p._amb && p._amb.length && p._ambPick == null && !b.fix.has(p.id)) ambHold(p); });
  /* 고른 대로 옮긴다 — v: 'skip' 보류 · 'alone' 따로 둠(새 가정, 기타에 "확인 필요"와 적혀 있던 최근 심방일) · 숫자: 그 후보 가정의 줄로(그 가정에 그 날짜의 심방이 없으면 날짜도 함께) */
  const ambSet = (p, v) => { const drop = t => { p.note = String(p.note || '').split(' / ').filter(x => x && x !== t).join(' / '); }, put = t => { if (t) p.note = [p.note, t].filter(Boolean).join(' / '); }, vn = p._vis ? `예전 명단의 최근 심방일 ${p._vis}` : '';
    if (p._hid0) { p.hid = p._hid0; p.ord = 0; } delete p._ambTo; drop(p._ambNote); drop(vn); put(p._ambNote);   // 먼저 처음 자리로
    p._ambPick = v; if (v === 'skip') { ambHold(p); return ambVisits(); } b.fix.delete(p.id);
    if (v === 'alone') { put(vn); return ambVisits(); }
    const c = p._amb[+v]; p._hid0 = p._hid0 || p.hid; p.hid = c.hid; p.ord = 50; p._ambTo = +v; drop(p._ambNote); ambVisits(); };
  /* 가릴 수 없던 줄의 최근 심방일로 만드는 심방 기록: 고를 때마다 **마지막 배정 전체**로 다시 만든다 — 누른 순서와 상관없이 같은 배정이면 같은 기록이 되게(10차 발견 202) */
  const ambVisits = () => { b.visits = b.visits.filter(x => !x._from); b.people.forEach(q => { if (q._ambTo == null || !q._vis || !q._amb) return; const c = q._amb[q._ambTo]; if (c && !b.visits.some(x => x.hid === c.hid && x.date === q._vis)) b.visits.push({ id: uid(), hid: c.hid, date: q._vis, by: '', bible: '', hymn: '', text: '예전 명단에 적힌 최근 심방일', pray: '', _from: q.id }); }); };
  const draw = () => {
    const ae = document.activeElement, fkey = ae && box.contains(ae) && ae !== box ? ae.tagName + [...ae.attributes].filter(a => a.name.startsWith('data-')).map(a => `[${a.name}="${CSS.escape(a.value)}"]`).join('') : '';   // 15차 발견 413
    const xs = [...box.querySelectorAll('.tw')].map(t => t.scrollLeft), pg = box.closest('.page'), py = pg ? pg.scrollTop : 0;
    const hs = new Set(b.people.map(p => p.hid)).size;
    const rows = []; let last = null; [...b.people].sort((x, y) => (order.get(x.hid) || 0) - (order.get(y.hid) || 0) || x.ord - y.ord).forEach(p => { rows.push([p.hid !== last ? rows.filter(r => r[0]).length + 1 : '', p]); last = p.hid; });   // 가정 번호는 그 가정의 첫 줄에만
    const met = t => t.how === 'near' || t.how === 'fam', keep = (box.querySelector('.pv-all') || {}).scrollTop || 0;   // met: 생년월일까지 같지는 않지만 같은 사람으로 본 것
    let { res: r, trace } = dryRun(b);
    for (let n = 0; n < 3; n++) {   // 새로 물을 줄이 있으면 보여 줄 표시대로 굳히고, 굳힌 대로 다시 넣어 본다 — 미리 보기 = 실제 결과
      let add = 0; b.people.forEach(p => { const t = trace.get(p.id) || {}, tw = t.tw || t.twAsk, f0 = b.fix.get(p.id);
        /* 사람이 "같은 사람"으로 켠 세대주 줄도, 어느 가정에 둘지 아직 정하지 않았으면 그 가족을 통째로 보류한다 — 같은 사람인지와 어느 가정에 둘지는 따로 기억한다(10차 발견 188) */
        if (f0) { if (f0.eid && f0.on && !f0.skip && t.live && t.live.kind === 'head' && t.live.now === 'ask' && !b.live.has(p.id)) { f0.skip = true; f0.liveHold = t.live; add++; } return; }
        if (t.live && t.live.kind === 'head' && t.live.now === 'ask' && !b.live.has(p.id)) { b.fix.set(p.id, { skip: true, auto: true, liveHold: t.live, o: { name: p.name, full: p.name, house: '' } }); add++; return; }   // 어느 가정에 둘지 정하지 못한 세대주: 기본은 보류(주소 · 심방이 다른 집에 섞이지 않게)
        if (t.hint) { b.fix.set(p.id, { hint: true, use: true, auto: true, o: { name: t.hint.house, full: t.hint.house, house: t.hint.house, why: t.hint.why } }); add++; return; }   // 부모의 가정에 넣는 학생(풀 수 있다)
        if (tw) { b.fix.set(p.id, { tw: tw.id, on: !!t.tw, skip: !t.tw && !!tw.hold, auto: true, why: tw.why || '', away: true, o: { name: tw.name, full: tw.full, house: tw.house, eaddr: '', to: tw.full, row: true, made: tw.made || null } }); add++; return; }   // 이 명단의 다른 줄과 같은 사람인지(분가한 자녀)
        const up = !!(t.live && t.live.kind === 'away'), on = met(t) || !!t.away || up, o = on ? t : t.ask; if (o && o.eid) { b.fix.set(p.id, { eid: o.eid, on, skip: !on && !!o.hold, auto: true, why: o.why || (t.away || up ? '자기 가정이 따로 있는 분' : ''), away: !!t.away || up || !!o.away, o: { name: o.name, full: o.full, house: o.house, eaddr: o.eaddr, to: o.to } }); add++; } });   // auto: 사람이 손대지 않은 기본값(보류 · 새 카드로 두어도 "다른 사람" 표시를 남기지 않는다)
      if (!add) break; ({ res: r, trace } = dryRun(b));
    }
    const act = b.people.filter(p => { const t = (p._mem || p._fam) && trace.get(p.id), e = t && t.eid && IDX.person.get(t.eid), keep = !!e && (p._memPick == null || !MEM_OK.includes(e.status)); return (keep ? e.status : p.status) === '재적'; }).length;   /* 바꿀 수 없는 상태(제적 · 보관 …)는 고른 것과 상관없이 교적부의 상태로 센다(13차 발견 335) */   /* 가족 줄로 이미 있는 분은 고르는 칸이 없어도 교적부의 상태로 센다(12차 발견 302) */   // 고를 때마다 다시 센다(10차 발견 205) · 정하지 않은 분은 교적부의 지금 상태로 센다(11차 발견 261)
    const twOn = t => !!t.tw, near = b.people.filter(p => { const t = trace.get(p.id) || {}, f = b.fix.get(p.id); return !(f && (f.liveHold || f.amb || f.hint)) && (met(t) || !!(f && f.keepAlt) || t.ask || twOn(t) || t.twAsk || (t.how === 'skip' && !!f)); });
    const xps = b.people.filter(p => (trace.get(p.id) || {}).xpair), ambs = b.people.filter(p => p._amb && p._amb.length), mems = b.people.filter(p => p._mem), memE = p => { const t = trace.get(p.id) || {}; return t.eid && IDX.person.get(t.eid); }, memFixed = mems.filter(p => memE(p) && !MEM_OK.includes(memE(p).status)), memPick = mems.filter(p => !memFixed.includes(p)), hints = b.people.filter(p => (b.fix.get(p.id) || {}).hint);
    /* 어느 가정에 둘지: 가져오는 세대주가 교적부에서는 다른 세대주의 집 식구인 줄(주소가 같아 그대로 두는 줄 · 가족과 함께 와 분가하는 줄 · 정하지 못해 보류한 줄) */
    const lvOf = new Map(); b.people.forEach(p => { const t = trace.get(p.id) || {}, f = b.fix.get(p.id); if (t.live && t.live.kind === 'head') lvOf.set(p.id, t.live); else if (f && f.liveHold) lvOf.set(p.id, f.liveHold); });
    const heads = b.people.filter(p => lvOf.has(p.id)), nvis = hid => b.visits.filter(v => v.hid === hid).length;   // 사람이 확인할 것: 같은 사람으로 본 것 + 합치지 않고 둔 것 + 보류한 것
    const cutN = t => (t.cut ? ` · ${t.cut.c} 카드에 이 줄로 이어 두었던 ${t.cut.lab} ${t.cut.a} 카드 연결을 끊음` : '') + (t.keptPar ? ` · ${t.keptPar.c} 카드에 이어 둔 ${t.keptPar.lab} ${t.keptPar.a} 카드는 그대로 둠(이 줄로 이은 것이 아님 — 끊으려면 ${t.keptPar.c} 카드에서)` : '') + (t.twoPar ? ` · ${t.twoPar.c} 카드에 ${t.twoPar.lab}로 ${t.twoPar.a} 카드를 직접 이어 두었습니다 — 그대로 두고, 이 줄로 새로 만드는 카드는 ${t.twoPar.lab}로 치지 않습니다(같은 분이면 켜세요)` : '');
    const kn = t => (t.kin && t.kin.length ? ` · 부모 카드로 ${t.kin.join(' · ')}을(를) 이음` : ''), aw = t => (t.away ? ` · 지금 가정(${t.away} 가정)은 그대로` : '');
    const mv = t => aw(t) + kn(t) + (t.split ? ` · ${t.split.from} 가정에서 나와 새 가정의 세대주로(분가)` : '') + (t.vkept && t.vkept.length ? ` · ${[...new Set(t.vkept.map(k => String(k.date).replace(/^\d{4}-0?(\d+)-0?(\d+)$/, '$1월 $2일')))].join(' · ')} 심방은 ${t.vkept[0].house} 가정에 그대로 둠(이 가족과 함께 한 같은 심방)` : '') + (t.moved ? ` · ${t.moved.from} 가정에서 ${t.moved.to} 가정으로 옮김` : '') + (t.wed ? ` · ${t.wed} → 장년부(혼인)` : '') + (t.addr ? ` · 주소가 다름(명단: ${t.addr}) — 교적부의 주소를 그대로 둠` : '') + cutN(t);
    const where = p => { const t = trace.get(p.id) || {}; return t.how === 'skip' ? (t.by === 'head' ? '세대주를 보류해 함께 미룸 — 이번에는 넣지 않음' : t.by === 'fam' ? '가정을 통째로 미룸 — 이번에는 넣지 않음' : '이번에는 보류 — 넣지 않음') : t.how === 'twin' ? `이 명단의 ${t.house} 가정 줄과 같은 사람 — 그 줄 하나로 넣음${kn(t)}` : t.how === 'new' ? (t.split ? `새 가정의 세대주로(${t.split.from} 가정에서 분가)` : t.moved ? `${t.moved.to} 가정(분가)` : t.house ? `있던 ${t.house} 가정에 더함` : '새 가정') + (t.ask ? ' (같은 이름이 이미 있음 — 확인)' : t.twAsk ? ' (이 명단의 다른 가정에 같은 이름 — 확인)' : '') + (t.apart ? ' — 이름 · 생년월일이 같은 분이 이 명단의 다른 가정에도 있음(주소 · 배우자가 달라 따로 둠)' : '') + (t.wed ? ` · ${t.wed} → 장년부(혼인)` : '') : t.how === 'same' ? '이미 있음 — 빈 칸만 채움' + mv(t) : met(t) ? `이미 있는 ${t.to}(으)로 봄 — 확인` + mv(t) : ''; };
    const hAddr0 = q => { const h = b.houses.find(o => o.id === q.hid) || {}; return h.address || h._addr || ''; };
    const hmap = new Map(b.houses.map(h => [h.id, h])), hAddr = q => { const h = hmap.get(q.hid) || {}; return h.address || h._addr || ''; }, aKey = v => String(v || '').replace(/\s/g, ''), mvt = t => (mv(t) ? `<span class="w">${esc(mv(t))}</span>` : '');
    const ST = stPlan(b, r, trace);
    const who = o => `<b>${esc(o.name)}</b>${esc(o.full.slice(o.name.length))}${o.house ? ` (${esc(o.house)} 가정)` : ''}`;
    box.innerHTML = `<div class="pv">${b.from ? `<div class="pv-from">${esc(b.from)}</div>` : ''}<b>${hs}가정 · ${b.people.length}명</b>${act !== b.people.length ? ` (재적 ${act}명, 그 밖 ${b.people.length - act}명)` : ''}${b.visits.length ? ` · 심방 기록 ${b.visits.length}건` : ''}
      <div class="pv-res"><b>가져오면</b> 새 가정 ${r.houses} · 새로 넣는 사람 ${r.people}명${r.filled ? ` · 이미 있어 빈 칸만 채우는 사람 ${r.filled}명` : ''}${r.joined ? ` · 있던 가정에 더하는 사람 ${r.joined}명` : ''}${r.merged ? ` · 다른 가정에 합쳐져 없어지는 가정 ${r.merged}` : ''}${r.split ? ` · 분가해 따로 서는 가정 ${r.split}` : ''}${r.wed ? ` · 혼인으로 장년부로 옮기는 사람 ${r.wed}명` : ''}${r.kept ? ` · 제적에서 보관으로 옮기는 사람 ${r.kept}명` : ''}${r.up ? ` · 주소가 같아 한 가정으로 묶는 가정 ${r.up}` : ''}${r.joinC ? ` · 두 장이던 카드를 한 장으로 ${r.joinC}` : ''}${r.cut ? ` · 끊는 부모 카드 연결 ${r.cut}` : ''}${r.keptPar ? ` · 그대로 두는 부모 카드 연결 ${r.keptPar}(이 명단으로 이은 것이 아님)` : ''}${r.joinNo ? ` · 합치지 않고 두 장으로 두는 카드 ${r.joinNo}` : ''}${r.kin ? ` · 부모 카드를 잇는 사람 ${r.kin}명 · 잇는 부모 카드 ${r.kinN}장${r.split || r.up || r.merged ? '' : '(가정은 그대로)'}` : ''}${r.skip ? ` · 보류 ${r.skip}줄(이번에는 넣지 않음)` : ''}${r.bdiff ? ` · 생년월일이 교적부와 다르게 적힌 사람 ${r.bdiff}명(교적부의 것을 두고, 다른 쪽은 기타에 적음)` : ''}${r.visits ? ` · 심방 기록 ${r.visits}건${r.vjoin ? `(명단의 ${r.visits + r.vjoin}줄을 ${r.visits}건으로 정리)` : ''}` : ''}${r.vfill ? ` · 이미 있는 심방 기록 보완 ${r.vfill}건` : ''}${r.vkeep ? ` · 분가 전 집에 그대로 두는 심방 ${r.vkeep}건` : ''}${b.photos && b.photos.size ? ` · 사진: 파일에 ${b.photos.size}장 · 새로 넣음 ${r.photos}장${r.photos < b.photos.size ? ` · 넣지 않음 ${b.photos.size - r.photos}장(이미 사진이 있는 카드 · 같은 사람의 둘째 사진)` : ''}` : ''}${r.addr ? ` · 주소가 교적부와 다른 가정 ${r.addr}(교적부의 주소를 그대로 둠)` : ''}</div>
      ${ST.L.length || ST.lost.length ? `<div class="pv-near pv-st"><b>명단에 전출 · 소천으로 적힌 분 — 교적부에는 재적 (${ST.L.length}명)</b><div class="hint">켠 분만 바꿉니다. 떠난 날은 비워 둡니다. 아래 "가져오기"를 눌러도 함께 바뀌고, 다른 것은 넣지 않으려면 <b>상태만 바꾸기</b>를 누르세요.</div>${ST.L.length ? `<ul class="pv-scroll">${ST.L.map(x => `<li><label><input type="checkbox" data-stp="${x.e.id}" ${stPickOn(b, x) ? 'checked' : ''}> <b>${esc(x.e.name)}</b> ${esc([x.e.birth || '(생년월일 없음)', x.e.rel, x.e.dept].filter(Boolean).join(' · '))} — 재적 → <b>${esc(x.s)}</b>${x.note ? ` (${esc(x.note)})` : ''}${x.why ? ` <span class="w">${esc(x.why)} — 꺼 둠</span>` : ''}</label></li>`).join('')}</ul><div class="row"><button type="button" class="btn primary sm" data-stgo>상태만 바꾸기</button></div>` : ''}${ST.lost.length ? `<div class="hint">어느 카드인지 정하지 못한 분: ${esc(ST.lost.slice(0, 20).join(', '))}${ST.lost.length > 20 ? ` 등 ${ST.lost.length}명` : ''}</div>` : ''}</div>` : ''}
      ${b.notes.length ? `<ul>${b.notes.map(n => { const fx = memFixed.find(p => n.startsWith(p.name + ': 두 표에 교회') && /골라 주세요\.$/.test(n)); return `<li class="w">${esc(fx ? n.replace(/ 아래 "우리 교회 교인인지"에서 골라 주세요\.$/, ` 교적부에 ${memE(fx).status}(으)로 있어 바꾸지 않습니다.`) : n)}</li>`; }).join('')}</ul>` : ''}
      ${r.vback && r.vback.length ? `<ul><li class="w">분가할 때 옛집에 그대로 두었던 심방이 교적부에서 지워졌거나 고쳐져, 이번에는 새 가정에 넣습니다: ${esc([...new Set(r.vback)].slice(0, 8).join(', '))} — 옛집의 기록과 같은 심방이면 하나를 지우세요.</li></ul>` : ''}
      ${r.vfills && r.vfills.length ? `<ul class="pv-vf">${r.vfills.slice(0, 20).map(n => `<li>${esc(n)}</li>`).join('')}${r.vfills.length > 20 ? `<li>… 그 밖에 ${r.vfills.length - 20}건</li>` : ''}</ul>` : ''}
      ${r.noSex && r.noSex.length ? `<ul><li class="w">세대주의 성별이 적혀 있지 않아 아버지인지 어머니인지 알 수 없습니다 — 부모 카드를 잇지 않았습니다: ${esc([...new Set(r.noSex)].slice(0, 8).join(', '))}${r.noSex.length > 8 ? ' …' : ''}. 성별을 적어 다시 가져오거나 자녀의 카드에서 직접 이으세요.</li></ul>` : ''}
      ${xps.length ? `<div class="pv-near pv-live pv-xp"><b>전에 "다른 사람"으로 정한 짝 (${xps.length}줄)</b><div class="hint">이름이 같은 다른 분의 카드와 다른 사람이라고 전에 정해 둔 줄입니다. 다시 묻지 않고 그때 따로 둔 카드로 넣습니다. 잘못 정했으면 <b>다시 정하기</b>를 누르세요 — 처음처럼 같은 사람인지 묻습니다.</div>${xps.map(p => { const t = trace.get(p.id) || {}; return `<div class="lv">가져오는 <b>${esc(p.name)}</b> ${esc(p.birth || '(생년월일 없음)')}${p.rel ? ' · ' + esc(p.rel) : ''} → 따로 둔 <b>${esc(t.xpair.name)}</b> 카드(${esc(t.xpair.house)} 가정${t.xpair.rel ? '의 ' + esc(t.xpair.rel) : ''}) <button type="button" class="lnk" data-reask="${p.id}">다시 정하기</button></div>`; }).join('')}</div>` : ''}
      ${r.offs && r.offs.length ? `<div class="pv-near pv-live pv-off"><b>이번에는 넣지 않는 가정 (${r.offs.length}가정 · ${r.offs.reduce((a, o) => a + o.n, 0)}줄)</b>${r.offs.map(o => `<div class="lv"><b>${esc(o.name)}</b> 가정 ${o.n}줄 — ${esc(o.why)}</div>`).join('')}</div>` : ''}
      ${ambs.length ? `<div class="pv-near pv-live pv-amb"><b>어느 세대주의 가족인지 정해 주세요 (${ambs.length}줄)</b><div class="hint">세대주로 적힌 이름이 이 명단에 여럿이라 프로그램이 가릴 수 없습니다. 고르지 않은 줄은 <b>이번에는 넣지 않습니다</b>.</div>
        ${ambs.map(p => { const cur = p._ambPick == null ? 'skip' : String(p._ambPick);
          return `<div class="lv">가져오는 <b>${esc(p.name)}</b> ${esc(p.birth || '(생년월일 없음)')}${p.rel ? ' · ' + esc(p.rel) : ''}${p._vis ? ` · 최근 심방일 ${esc(p._vis)}` : ''} <select data-amb="${p.id}" aria-label="${esc(p.name)}의 가정"><option value="skip"${cur === 'skip' ? ' selected' : ''}>이번에는 보류(넣지 않음)</option>${p._amb.map((c, k) => `<option value="${k}"${cur === String(k) ? ' selected' : ''}>${esc(c.label)}</option>`).join('')}<option value="alone"${cur === 'alone' ? ' selected' : ''}>따로 둠(새 가정 · 기타에 "확인 필요")</option></select>${(sp => (sp ? ` <span class="w">이 가정에는 배우자 줄(${esc(sp.name)})이 이미 있습니다 — 맞는지 확인하세요</span>` : ''))(REL_SPOUSE.includes(p.rel) && p._ambTo != null ? b.people.find(q => q !== p && q.hid === p.hid && REL_SPOUSE.includes(q.rel)) : null)}</div>`; }).join('')}<div class="row" style="margin-top:6px"><button type="button" class="btn sm" data-amball${ambs.some(p => p._ambPick == null || p._ambPick === 'skip') ? '' : ' disabled'}>고르지 않은 줄을 모두 따로 두기</button></div></div>` : ''}
      ${mems.length ? `<div class="pv-near pv-live pv-mem"><b>${memPick.length ? `우리 교회 교인인지 정해 주세요 (${memPick.length}명)` : `교회 · 직분이 다르게 적혔지만 교적부의 상태를 그대로 두는 분 (${memFixed.length}명)`}</b><div class="hint">${memPick.length ? '표마다 교회 · 직분이 다르게 적혀 있습니다. 정하지 않으면 새로 넣는 분은 교인이 아닌 가족(비교인)으로 넣고, 교적부에 이미 있는 분은 지금 상태 그대로 둡니다.' : '교적부에 제적 · 보관 · 이명 · 전출 · 소천으로 있는 분은 학생 표로 바꾸지 않습니다. 고를 것은 없습니다.'}</div>
        ${mems.map(p => { const t = trace.get(p.id) || {}, e = t.eid && IDX.person.get(t.eid), keep = !!e && p._memPick == null, cur = keep ? e.status === '재적' : p.status === '재적';
          if (e && !MEM_OK.includes(e.status)) return `<div class="lv">가져오는 <b>${esc(p.name)}</b>${p.rel ? ' · ' + esc(p.rel) : ''} — 적힌 것: ${esc(p._mem)} <span class="w">교적부에는 지금 ${esc(e.status)}(으)로 있어 여기서는 바꾸지 않습니다(소속도 그대로). 다시 교인이면 카드에서 복적해 주세요.</span></div>`;   /* 제적 · 보관 · 이명 · 소천인 분은 학생 표로 상태 · 소속을 바꾸지 않는다(13차 발견 335) */
          return `<div class="lv">가져오는 <b>${esc(p.name)}</b>${p.rel ? ' · ' + esc(p.rel) : ''} — 적힌 것: ${esc(p._mem)} <select data-mem="${p.id}" aria-label="${esc(p.name)} 교인 여부">${e ? `<option value=""${keep ? ' selected' : ''}>교적부에 있는 그대로(${esc(e.status)})</option>` : ''}<option value="0"${!keep && !cur ? ' selected' : ''}>교인이 아닌 가족(비교인)</option><option value="1"${!keep && cur ? ' selected' : ''}>우리 교회 교인(장년부 · 재적)</option></select>${e ? ` <span class="w">교적부에는 지금 ${esc(e.status)}(으)로 있습니다${keep ? ' — 고르지 않으면 바꾸지 않습니다' : e.status !== p.status ? ` → ${esc(p.status)}(으)로 바꿉니다` : ''}</span>` : ''}</div>`; }).join('')}</div>` : ''}
      ${hints.length ? `<div class="pv-near pv-hint"><b>부모의 가정에 넣을 학생 (${hints.length}명)</b><div class="hint">기타에 적힌 부모 이름(과 주소)이 교적부의 한 가정과 맞습니다. <b>체크를 풀면</b> 그 가정에 넣지 않고 따로 둡니다. 한 집으로 묶인 형제자매는 함께 움직입니다.</div>
        ${hints.map(p => { const f = b.fix.get(p.id); return `<label class="${f.use ? '' : 'off'}"><input type="checkbox" data-hint="${p.id}" ${f.use ? 'checked' : ''}> <span class="tg${f.use ? '' : ' new'}">${f.use ? `${esc(f.o.house)} 가정에 넣음` : '따로 둠(새 가정)'}</span> 가져오는 <b>${esc(p.name)}</b> ${esc(p.birth || '(생년월일 없음)')}${p.rel ? ' · ' + esc(p.rel) : ''} — <span class="w">${esc(f.o.why || '')}</span>${p.note ? `<small class="src">${esc(p.note.length > 40 ? p.note.slice(0, 40) + '…' : p.note)}</small>` : ''}</label>`; }).join('')}</div>` : ''}
      ${heads.length ? `<div class="pv-near pv-live"><b>어느 가정에 둘지 정해 주세요 (${heads.length}줄)</b><div class="hint">가져오는 세대주가 교적부에서는 다른 세대주의 집 식구로 적혀 있습니다. 따로 사는지 함께 사는지 알 수 없는 줄은 <b>보류</b>로 두었습니다 — 고르기 전에는 두 집의 주소와 심방을 섞지 않습니다.</div>
        ${heads.map(p => { const lv = lvOf.get(p.id), f = b.fix.get(p.id) || {}, cur = f.skip ? 'skip' : b.live.get(p.id) || (lv.now === 'ask' ? 'skip' : lv.now), ha = hAddr0(p), nv = nvis(p.hid);
          return `<div class="lv">가져오는 <b>${esc(p.name)}</b> ${esc(p.birth || '(생년월일 없음)')} · 세대주${ha ? ' · 주소 ' + esc(ha) : ''}${nv ? ` · 심방 ${nv}건` : ''} — 교적부에서는 <b>${esc(lv.into)}</b> 가정의 ${esc(lv.rel || '가족')}${f.eid && f.on ? ' <span class="tg">같은 사람으로 정함</span>' : ''} <select data-livehead="${p.id}" aria-label="${esc(p.name)} 가정"><option value="skip"${cur === 'skip' ? ' selected' : ''}>이번에는 보류(넣지 않음)</option><option value="two"${cur === 'two' ? ' selected' : ''}>그 가정에서 나와 따로(분가)</option><option value="one"${cur === 'one' ? ' selected' : ''}>그 가정에 그대로(함께 삶)</option></select> <span class="w">${lv.why === 'same' ? '주소가 같습니다' : lv.why === 'fam' ? '주소를 견줄 수 없지만 배우자 · 자녀와 함께 왔습니다' : '주소를 견줄 수 없습니다'}</span></div>`; }).join('')}</div>` : ''}
      ${near.length ? `<div class="pv-near"><b>기존 카드에 이어 적을 사람을 골라 주세요 (확인할 ${near.length}줄)</b><div class="hint"><b>체크하면</b> 기존 카드에 이어 적고(빈 칸만 채움), <b>체크를 풀면 새 카드를 만듭니다</b>. 잘 모르겠으면 <b>이번에는 보류</b>(그 줄은 넣지 않음), 맞는 카드가 따로 있으면 <b>다른 카드 찾기</b>. 성별 · 관계가 다르거나 가릴 수 없는 줄, 이름만 같은 줄은 풀어 두었고, 근거가 엇갈리는 줄(이름 · 생년월일은 같은데 전화가 다름 등)은 보류로 두었습니다. <b>분가 유지</b>는 그분의 지금 가정 · 배우자 · 자녀 · 심방을 그대로 두고 부모 카드만 잇는다는 뜻입니다. <button type="button" class="lnk" data-holdall>체크를 푼 줄은 모두 보류</button></div>
        ${near.map(p => { const t = trace.get(p.id) || {}, f = b.fix.get(p.id) || {}, row = !!f.tw, on = row ? twOn(t) : f.keepAlt ? !!f.on : met(t), skip = t.how === 'skip', fam = skip && t.by === 'fam', o = row || skip || (f.keepAlt && !on) ? f.o || { name: p.name, full: p.name, house: '' } : on ? t : t.ask; const ha = hAddr(p), src = [p._row && `명단 ${p._row}행`, ha && `주소 ${ha}`, p.note && `메모 ${p.note.length > 24 ? p.note.slice(0, 24) + '…' : p.note}`].filter(Boolean).join(' · '), ea = o.eaddr && aKey(o.eaddr) !== aKey(ha) ? `교적부의 주소 ${o.eaddr}` : '';
          const lv = (t.tw && t.tw.live) || (t.live && t.live.kind === 'away' ? t.live : null), one = !!lv && lv.now === 'one', lvSel = on && lv ? (lv.apart ? `<span class="w"> · 교적부에 이미 따로 두 가정으로 있습니다(여기서 한 가정으로 합치지 않습니다 — 합치려면 카드의 정리 ▾ → 가정 합치기)</span>` : `<select data-live="${p.id}" aria-label="${esc(p.name)} 가정"><option value="one"${one ? ' selected' : ''}>한 가정으로(${esc(lv.into)} 세대주)</option><option value="two"${one ? '' : ' selected'}>따로 두 가정(분가 유지)</option></select>`) : '';
          const why = row || skip ? f.why : o.why, away = row || !!t.away || !!lv, off = f.keepAlt ? '다른 사람 · 따로 둔 카드 그대로' : f.away ? '다른 사람 · 새 카드' : '새 카드 만들기', done = one ? `<span class="w">${esc(` · ${lv.same ? '주소가 같아 ' : ''}${lv.into} 가정에 함께(배우자 → 며느리 · 사위, 자녀 → 손주)`)}</span>` : row ? `<span class="w">${esc(` · 그 줄 하나로 넣음 · 지금 가정(${o.house} 가정)은 그대로${kn(t)}`)}</span>` : mvt(t);
          return `<label class="${on ? '' : 'off'}"><input type="checkbox" data-near="${p.id}" ${on ? 'checked' : ''}> <span class="tg${on ? '' : ' new'}">${on ? (one ? '같은 사람 · 한 가정으로' : away ? '같은 사람 · 분가 유지' : '기존 카드에 연결') : fam ? '가정을 통째로 미룸' : skip ? '이번에는 보류' : off}</span> 가져오는 <b>${esc(p.name)}</b> ${esc(p.birth || '(생년월일 없음)')}${p.rel ? ' · ' + esc(p.rel) : ''}${p.phone ? ' · ' + esc(p.phone) : ''} ${on ? '=' : '≠'} ${row ? '이 명단의' : '이미 있는'} ${who(o)}${why ? ` — <span class="w">${esc(why)}</span>` : ''}${on ? done : fam ? ' → 이번에는 넣지 않음(위의 "이번에는 넣지 않는 가정")' : skip ? ' → 이번에는 넣지 않음' : f.keepAlt ? ` → 전에 따로 둔 ${esc(f.alt || '')} 카드에 넣음(새 카드를 만들지 않음)` : ' → 새 사람으로 넣음' + (cutN(t) ? `<span class="w">${esc(cutN(t))}</span>` : '')}<span class="pick">${on ? lvSel : `<select data-hold="${p.id}" aria-label="${esc(p.name)} 처리"><option value="new"${skip && !fam ? '' : ' selected'}>${off}</option><option value="skip"${skip && !fam ? ' selected' : ''}>이번에는 보류</option></select>`}<button type="button" class="lnk" data-other="${p.id}">다른 카드 찾기</button></span>${src || ea ? `<small class="src">${esc([src, ea].filter(Boolean).join(' ／ '))}</small>` : ''}${f.keepAlt ? (cards => (cards ? `<small class="src">${esc(cards)}</small>` : ''))((() => { const A = IDX.person.get(f.keepAlt), E = IDX.person.get(f.eid), sh = v => (v.length > 30 ? v.slice(0, 30) + '…' : v), cm = q => (q ? [q.note && `기타 ${sh(q.note)}`, q.photo && '사진 있음', q.pa && IDX.person.get(q.pa) && `부 ${IDX.person.get(q.pa).name}`, q.ma && IDX.person.get(q.ma) && `모 ${IDX.person.get(q.ma).name}`].filter(Boolean).join(' · ') || '적힌 것 없음' : ''); return A && E ? `따로 둔 카드(${houseName(A.hid)} 가정): ${cm(A)} ／ 견주는 카드(${houseName(E.hid)} 가정): ${cm(E)}` : ''; })()) : ''}${row && o.made && o.made.soft ? `<small class="src made">교적부에 이 줄과 비슷한 줄(생년월일 같은 칸이 달랐던 줄)로 따로 만들어 둔 ${esc(o.made.name)} 카드(${esc(o.made.house)} 가정)가 있습니다 — 같은 줄인지 확실하지 않아 여기서는 합치지 않습니다. ${on ? '카드 두 장이 남고, 이 줄의 메모와 부모 카드는 이분의 카드에만 적습니다' : skip ? '이번에는 이 줄을 넣지 않으므로 메모 · 부모 카드도 넣지 않습니다(카드 두 장은 그대로)' : '이 줄로 새 카드를 한 장 더 만들고, 이 줄의 메모는 새 카드에 적습니다'}. 같은 분이면 명단 → 같은 이름에서 카드를 합치세요.</small>` : ''}${row && o.made && !o.made.soft ? `<small class="src made">교적부에 이 줄로 따로 만들어 둔 ${esc(o.made.name)} 카드(${esc(o.made.house)} 가정)가 있습니다 — ${on ? (f.auto ? '그 카드는 그대로 둡니다(정리는 ☰ → 정리 → 가져온 자료 다듬기의 "카드 두 장")' : o.made.photo ? '그 카드에 사진이 있어 여기서는 합치지 않습니다 — 카드 두 장이 그대로 남고, 이 줄의 메모와 부모 카드는 이분의 카드에만 적습니다. 합치려면 명단에서 두 카드를 골라 사진을 보고 합치세요' : t.joinNo && t.joinNo.why === 'kin' ? `${esc(t.joinNo.msg)} — 여기서는 합치지 않고 카드 두 장을 그대로 둡니다. 가족 관계 창에서 이어 둔 부모 카드를 먼저 확인해 주세요` : t.joinNo ? '두 카드에 이어 둔 부모 카드가 서로 달라 여기서는 합치지 않습니다 — 카드 두 장이 그대로 남습니다. 명단에서 두 카드를 골라 어느 부모 카드를 남길지 보고 합치세요' : '그 카드를 이분의 카드로 합칩니다(가정 · 심방은 그대로)') : o.made.photo ? '그 카드에는 사진이 있어 체크해도 합치지 않습니다(두 장이 남습니다)' : '체크하면 두 카드를 한 장으로 합칩니다'}.</small>` : ''}</label>`; }).join('')}</div>` : ''}
      <div class="tw pv-all" style="margin-top:8px"><table style="table-layout:auto"><thead><tr><th>가정</th><th>이름</th><th>관계</th><th>들어가는 곳</th><th>생년월일</th><th>소속</th><th>목장 · 셀</th><th>직분</th><th>신급</th><th>휴대폰</th><th>기타</th></tr></thead><tbody>${rows.slice(0, CAPV).map(([n, p]) => `<tr class="${n ? 'hd' : ''}${(t => met(t) || t.ask || twOn(t) || t.twAsk)(trace.get(p.id) || {}) ? ' near' : ''}">${[n, p.name, p.rel, where(p), p.birth, p.dept, unitText(p), p.office, p.faith, p.phone, p.note].map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <div class="hint" style="margin-top:6px">${rows.length > CAPV ? `처음 ${CAPV}명입니다(모두 ${rows.length}명). ` : ''}가정마다 묶인 대로 보입니다. 한 가족이 갈라졌거나 다른 가족이 섞이지 않았는지, 날짜 · 전화가 맞게 들어갔는지, "들어가는 곳"이 맞는지 보세요. 위의 "가져오면" 숫자는 지금 교적부에 실제로 넣어 본 결과와 같습니다.</div>
      <div class="row" style="margin-top:8px"><button class="btn primary sm" data-go>가져오기</button><button class="btn ghost sm" data-x>취소</button></div></div>`;
    const pa = box.querySelector('.pv-all'); if (pa) pa.scrollTop = keep;
    box.querySelectorAll('.tw').forEach((t, i) => { if (xs[i]) t.scrollLeft = xs[i]; }); if (pg) pg.scrollTop = py;
    if (fkey && /\[data-/.test(fkey)) { const el = box.querySelector(fkey); if (el) el.focus({ preventScroll: true }); }
    box.querySelectorAll('[data-near]').forEach(el => { el.onchange = () => { const f = b.fix.get(el.dataset.near); if (f) { f.on = el.checked; f.skip = false; delete f.auto; } draw(); }; });
    box.querySelectorAll('[data-hold]').forEach(el => { el.onchange = () => { const f = b.fix.get(el.dataset.hold); if (f) { f.skip = el.value === 'skip'; f.on = false; delete f.auto; } draw(); }; });
    box.querySelectorAll('[data-other]').forEach(el => { el.onclick = async ev => { ev.preventDefault(); const row = b.people.find(p => p.id === el.dataset.other), id = await pickPerson(`${row ? row.name : ''} — 이어 적을 카드를 고르세요`), q = id && IDX.person.get(id); if (!q) return;
      const f0 = b.fix.get(el.dataset.other), orig = f0 && (f0.orig || (f0.keepAlt ? { eid: f0.eid, keepAlt: f0.keepAlt, alt: f0.alt } : null)), keepA = Object.assign(orig ? { orig } : {}, orig && orig.eid === q.id ? { keepAlt: orig.keepAlt, alt: orig.alt } : null);   /* 처음 견주던 그 카드를 다시 골랐으면 "따로 둔 카드" 기억을 그대로 둔다 — 체크를 풀어도 셋째 카드가 생기지 않게(12차 발견 280). 다른 카드를 몇 번 거쳐 돌아와도 같다(13차 발견 318) */
      b.fix.set(el.dataset.other, Object.assign({ eid: q.id, on: true, skip: false, why: '직접 고른 카드', o: { name: q.name, full: `${q.name} ${q.birth || '(생년월일 없음)'}${q.rel ? ' · ' + q.rel : ''}${q.phone ? ' · ' + q.phone : ''}`, house: houseName(q.hid), eaddr: (IDX.house.get(q.hid) || {}).address || '', to: `${q.name} ${q.birth || '(생년월일 없음)'}` } }, keepA)); draw(); }; });
    /* 어느 가정에 둘지를 바꾸면, 프로그램이 정해 둔 기본값(사람이 손대지 않은 줄)은 바뀐 배정에 맞춰 다시 정한다 — 앞의 배정으로 굳힌 "새 카드"가 남아 자녀 · 심방이 겹치지 않게(10차 발견 189 · 199). 사람이 고른 줄은 그대로 */
    const reauto = () => { [...b.fix].forEach(([id, f]) => { if (f.auto && !f.amb) b.fix.delete(id); }); };
    box.querySelectorAll('[data-reask]').forEach(el => { el.onclick = () => { const id = el.dataset.reask, xp0 = (trace.get(id) || {}).xpair; (b.reask = b.reask || new Set()).add(id);
      /* 처음에 견주었던 분과 다시 견준다: 체크하면 같은 사람(따로 둔 카드는 그분의 카드로 합친다), 풀어 두면 전에 따로 둔 카드 그대로(셋째 카드를 만들지 않는다), 보류도 고를 수 있다(11차 발견 230 · 237) */
      if (xp0 && xp0.mate) b.fix.set(id, { eid: xp0.mate.id, on: false, skip: false, keepAlt: xp0.id, alt: `${xp0.name}(${xp0.house} 가정)`, orig: { eid: xp0.mate.id, keepAlt: xp0.id, alt: `${xp0.name}(${xp0.house} 가정)` }, why: '전에 "다른 사람"으로 정한 짝입니다 — 같은 분이면 체크하세요', o: { name: xp0.mate.name, full: xp0.mate.full, house: xp0.mate.house, eaddr: xp0.mate.eaddr, to: xp0.mate.full } });
      reauto(); draw(); }; });
    box.querySelectorAll('[data-amb]').forEach(el => { el.onchange = () => { ambSet(b.people.find(q => q.id === el.dataset.amb), el.value); reauto(); draw(); }; });
    { const aa = box.querySelector('[data-amball]'); if (aa) aa.onclick = () => { b.people.forEach(p => { if (p._amb && p._amb.length && (p._ambPick == null || p._ambPick === 'skip')) ambSet(p, 'alone'); }); reauto(); draw(); }; }
    box.querySelectorAll('[data-mem]').forEach(el => { el.onchange = () => { const p = b.people.find(q => q.id === el.dataset.mem); if (!p._mem0) p._mem0 = { status: p.status, dept: p.dept }; if (el.value === '') { delete p._memPick; p.status = p._mem0.status; p.dept = p._mem0.dept; return draw(); }   /* "그대로"로 되돌리면 임시로 바꾼 상태 · 소속도 처음대로(13차 발견 334) */ const on = el.value === '1'; p.status = on ? '재적' : '비교인'; p.dept = on ? ADULT : ''; p._memPick = on ? 1 : 0; draw(); }; });
    box.querySelectorAll('[data-hint]').forEach(el => { el.onchange = () => { const me = b.people.find(q => q.id === el.dataset.hint); b.people.forEach(q => { const f = me && q.hid === me.hid ? b.fix.get(q.id) : null; if (f && f.hint) { f.use = el.checked; delete f.auto; } }); reauto(); draw(); }; });   // 한 집으로 묶인 학생(형제자매)은 함께 움직인다 — 한 줄만 풀었는데 둘 다 빠지고 표시는 남는 일이 없게(10차 발견 198)
    box.querySelectorAll('[data-live]').forEach(el => { el.onchange = () => { b.live.set(el.dataset.live, el.value); const f = b.fix.get(el.dataset.live); if (f) delete f.auto; reauto(); draw(); }; });
    box.querySelectorAll('[data-livehead]').forEach(el => { el.onchange = () => { const id = el.dataset.livehead, f = b.fix.get(id);
      if (el.value === 'skip') { b.live.delete(id); if (f) { f.skip = true; f.liveHold = f.liveHold || lvOf.get(id); delete f.auto; } else b.fix.set(id, { skip: true, liveHold: lvOf.get(id), o: { name: '', full: '', house: '' } }); }
      else { b.live.set(id, el.value); if (f) { f.skip = false; delete f.auto; if (f.eid) delete f.liveHold; } } reauto(); draw(); }; });
    { const ha = box.querySelector('[data-holdall]'); if (ha) ha.onclick = () => { b.fix.forEach(f => { if (!f.on && !f.liveHold && !f.amb && !f.hint) { f.skip = true; delete f.auto; } }); draw(); }; }   // 한꺼번에 보류한 줄도 사람이 고른 것이다 — 배정을 바꿔도 다시 "새 카드"로 돌아가지 않게(11차 발견 233)
    box.querySelector('[data-x]').onclick = () => { box.innerHTML = ''; };
    box.querySelectorAll('[data-stp]').forEach(el => { el.onchange = () => { (b.stPick = b.stPick || new Map()).set(el.dataset.stp, el.checked); }; });
    { const sg = box.querySelector('[data-stgo]'); if (sg) sg.onclick = async () => { if (b.ok && !b.ok()) { box.innerHTML = ''; return toast('그 뒤에 다른 파일을 골랐습니다. 파일을 다시 고르세요.', 'bad'); }
      const on = ST.L.filter(x => stPickOn(b, x)); if (!on.length) return toast('바꿀 분을 켜 주세요.', 'bad'); sg.disabled = true; const bs = on.map(x => IDX.person.get(x.e.id)).filter(Boolean).map(p => clone(p)), o = stApply(on), u = undoPush(`상태 바꾸기 ${o.n}명`, bs), ok = await commit();
      if (!ok) { const i = UNDO.indexOf(u); if (i >= 0) UNDO.splice(i, 1); if (box.isConnected) draw(); return; } if (b.done) b.done(); topInfo(); if (box.isConnected) box.innerHTML = `<div class="pv"><b>바꿨습니다.</b> ${esc(stTold(o))}. 다른 것은 넣지 않았습니다.</div>`; toast(`${o.n}명의 교적 상태를 바꿨습니다.`); }; }
    box.querySelector('[data-go]').onclick = async e => {
      if (b.ok && !b.ok()) { box.innerHTML = ''; return toast('그 뒤에 다른 파일을 골랐습니다. 파일을 다시 고르세요.', 'bad'); }   // 마지막으로 고른 파일의 미리 보기가 아니면 넣지 않는다(10차 발견 229)
      e.target.disabled = true; const stGo = ST.L.filter(x => stPickOn(b, x)), r2 = applyBundle(b); let np = 0; if (b.done) b.done();
      if (b.photos && b.photos.size) {   // 한글 파일의 사진: 사진이 없는 카드에만 넣는다
        reindex(); e.target.textContent = '사진을 넣는 중…';
        for (const [pid, im] of b.photos) { const p = IDX.person.get(r2.ids.get(pid)); if (!p || p.photo) continue; const data = await hwpPhotoData(im); if (!data) continue; p.photo = Date.now().toString(36) + (np++).toString(36); PHOTO.put(p.id, p.photo, data); Store.photoQueue(p.id, data); }
      }
      reindex(); const stO = stApply(stGo), soN = socFill([...new Set(r2.ids.values())].map(id => IDX.person.get(id))).length, done = commit(); Object.assign(S, { hid: null, mid: null, r: null, q: '' }); render();
      $(sel).innerHTML = `<div class="pv"><b>가져왔습니다.</b> 새 가정 ${r2.houses} · 새로 넣은 사람 ${r2.people}명${stO.n ? ` · ${esc(stTold(stO))}` : ''}${soN ? ` · 전도회를 채운 사람 ${soN}명(${socNow()}년 기준)` : ''}${r2.filled ? ` · 이미 있어 빈 칸만 채운 사람 ${r2.filled}명` : ''}${r2.joined ? ` · 가족에게 합친 사람 ${r2.joined}명` : ''}${r2.merged ? ` · 합쳐져 없어진 가정 ${r2.merged}` : ''}${r2.split ? ` · 분가해 따로 선 가정 ${r2.split}` : ''}${r2.up ? ` · 주소가 같아 한 가정으로 묶은 가정 ${r2.up}` : ''}${r2.kin ? ` · 부모 카드를 이은 사람 ${r2.kin}명 · 이은 부모 카드 ${r2.kinN}장` : ''}${r2.joinC ? ` · 두 장이던 카드를 한 장으로 ${r2.joinC}` : ''}${r2.cut ? ` · 끊은 부모 카드 연결 ${r2.cut}` : ''}${r2.keptPar ? ` · 그대로 둔 부모 카드 연결 ${r2.keptPar}` : ''}${r2.joinNo ? ` · 합치지 않고 두 장으로 둔 카드 ${r2.joinNo}` : ''}${np ? ` · 사진 ${np}장` : ''}${r2.visits ? ` · 심방 기록 ${r2.visits}건` : ''}${r2.vfill ? ` · 이미 있던 심방 기록 보완 ${r2.vfill}건` : ''}${r2.vkeep ? ` · 분가 전 집에 그대로 둔 심방 ${r2.vkeep}건${r2.vkeptL && r2.vkeptL.length ? `(${esc([...new Set(r2.vkeptL)].slice(0, 6).join(', '))})` : ''}` : ''}${r2.skip ? ` · 보류 ${r2.skip}줄(넣지 않음)` : ''}</div>`;
      if (await done) toast('가져왔습니다.');
    };
  };
  draw();
}
/* 이미 들어와 있는 카드 가운데, 지금 새로 가져오면 다르게 들어갈 사람(가져올 때와 같은 기준):
   left = 결혼 · 직분 · 졸업 · 진급으로 부서를 떠났는데 제적 → 지금 소속의 재적 / out = "타 교회"로 떠났는데 제적 → 이명 / adult = 청년부 재적인데 기혼이거나 집사 임명을 받음 → 장년부 */
const leftKind = p => /^(결혼|직분|졸업|상급 부서 진급)(?: · (.*))?$/.exec(p.statusNote || '');
/* 예전에 가져올 때 수상경력 칸(그때는 "신앙경력"으로 잘못 알았다)이나 기타 칸에 넣은 신앙 기록을 제자리로:
   · "세례 2019" · "세례 2019-04-06"처럼 날짜뿐인 토막이 그 사람의 신급과 같은 것이고 신급 칸에 연도가 없으면 → 신급 칸에 "세례(2019)"로 적고 그 토막은 지운다.
   · 수상경력 칸의 그 밖의 신앙 기록(전 교회 · 등록 · 이명 · 교회나 집례자가 붙은 세례 기록 · 다른 신급의 날짜)은 기타 칸으로 옮긴다. 수상경력으로 적은 글은 그대로 둔다 */
const faithTok = t => /^(세례|입교|유아세례|학습)(\s|\d|[(（]|$)|^전 교회\s|\s등록$|^등록\s*\d|^이명\s*\d|에서 이명$|^(목사|장로|권사|안수집사|집사|직분)\s\d{4}/.test(t) || /(세례|침례|입교|원입)/.test(t);   // "2019년 세례" · "침례 2020" · "원입 2001"처럼 적힌 것도 신앙 기록이다(9차 발견 145)
/* 뺀 칸(수상경력)의 글을 토막마다 가른다 — train: 교육내용 칸으로(… 수료), note: 기타 칸으로(신앙 기록), drop: 지울 것(상 이름 등).
   알아보지 못한 토막을 조용히 지우지 않도록, 다듬기 화면이 이 셋을 사람마다 그대로 보여 주고 "지우지 않고 기타에 남기기"를 고를 수 있게 한다 */
const FAITH_WORD = /(세례|침례|입교|학습|원입|등록|이명|교회|임직|장립|안수|취임|임명|전입|새가족|새신자|성경공부|제자훈련|양육|직분|목사|장로|권사|집사)/;
/* 뺀 칸을 지울 때 한 사람에게 일어나는 일 — 목록(미리 보여 주는 것)과 실제로 지우는 것이 같은 계산을 쓴다.
   faith: 신급 칸이 이렇게 바뀜('' = 그대로) · note: 기타로 옮기는 글 · train: 교육내용으로 옮기는 글 · drop: 지우는 수상경력 · soc: 전도회 칸으로 · etc: 그대로 지우는 다른 칸 */
const oldPlan = p => { const m = faithMove(p), toks = v => String(v || '').split(' / ').map(t => t.trim()).filter(Boolean), kept = m ? toks(m.career) : toks(p.career), inNote = m ? toks(m.note) : [], c = careerSplit({ career: kept.join(' / ') });
  const L = { email: 'E-mail', service: '봉사기관', pos: '직위', jobTel: '직장 전화', edu: '학력' }, left = societyLeft(p), soc = p.society ? '' : societyOf(p);
  /* 교육내용으로 옮길 글: 같은 수료 기록은 한 번만, 이미 교육내용 칸에 있는 것은 옮기지 않는다(trainAdd = 실제로 더하는 것 · trainHave = 이미 있어 더하지 않는 것 — 10차 발견 212) */
  const have = trainList(p.training), all = [...new Set(c.train.map(t => normTrain(t)).filter(Boolean))], trainAdd = all.filter(t => !have.includes(t)), trainHave = all.filter(t => have.includes(t));
  return { m, faith: m && m.faith !== p.faith ? m.faith : '', note: (m ? toks(p.career).filter(t => !kept.includes(t) && inNote.includes(t)) : []).concat(c.note), train: c.train, trainAdd, trainHave, drop: c.drop, soc, left, etc: Object.keys(L).filter(k => p[k]).map(k => `${L[k]}: ${p[k]}`) }; };
const careerSplit = p => { const out = { train: [], note: [], drop: [] }; String(p.career || '').split(/\s*\/\s*|\s*[,，\n]\s*/).map(t => t.trim()).filter(Boolean).forEach(t => { (/(수료|이수)/.test(t) && !/(세례|침례)/.test(t) ? out.train : FAITH_WORD.test(t) ? out.note : out.drop).push(t); }); return out; };
const faithMove = p => {
  const sp = v => String(v || '').split(' / ').map(t => t.trim()).filter(Boolean), kind = faithKind(normFaith(p.faith)); let faith = normFaith(p.faith), hit = faith !== p.faith;
  const eat = t => { const m = /^(세례|입교|유아세례|학습)\s*[(（]?\s*((?:19|20)\d{2})(-\d{2}(?:-\d{2})?)?\s*[)）]?$/.exec(t); if (!m || !kind || faithYear(faith) || m[1] !== kind) return false; /* 그 신급의 날짜일 때만 — 세례일을 입교 연도로 쓰지 않는다 */ faith = `${kind}(${m[2]})`; hit = true; return !m[3]; };   // 월 · 일까지 적힌 원문은 지우지 않고 남긴다(연도만 신급 칸에)
  const keep = [], toNote = []; sp(p.career).forEach(t => { if (!eat(t)) (faithTok(t) ? toNote : keep).push(t); });
  const note = sp(p.note).filter(t => !eat(t));
  return hit || toNote.length ? { faith, career: keep.join(' / '), note: tidyNote([...note, ...toNote].join(' / ')) } : null;
};
/* 혼인한(했던) 분으로 보는 까닭: 기타 칸의 표시, 또는 가족사항(배우자로 적혀 있거나 세대주인데 배우자 · 자녀가 있음) — 새로 가져올 때와 같은 기준(seemsMarried) */
const wedWhy = p => (marriedNote(p) ? '기혼' : seemsMarried(p, famOf(p.hid)) ? '가족사항에 배우자 · 자녀' : '');
/* 손자 · 손녀로 적혀 있지만 그 집의 아들 · 딸과 나이 차가 열다섯 살이 안 되는 사람 — 예전에 교육부 명단을 가져올 때 형제자매를 부모 · 자식으로 잘못 적어 생긴 것.
   그 집에 부모가 될 만한(열다섯 살 넘게 많은) 아들 · 딸 · 며느리 · 사위가 하나라도 있으면 진짜 손주로 본다 */
const wrongGrand = p => { if (!/^(손자|손녀|손주)$/.test(p.rel || '') || !/^(19|20)\d{2}/.test(p.birth || '')) return null; const y = +p.birth.slice(0, 4), yr = o => (/^(19|20)\d{2}/.test(o.birth || '') ? +o.birth.slice(0, 4) : 0), fam = DB.people.filter(o => o.hid === p.hid && o !== p);
  if (fam.some(o => (o.rel === '세대주' || REL_SPOUSE.includes(o.rel)) && yr(o) && y - yr(o) >= 40)) return null;   // 세대주(배우자)와 마흔 살 넘게 차이: 손주가 맞다
  const ks = fam.filter(o => (isKid(o.rel) || /^(며느리|사위)$/.test(o.rel || '')) && yr(o)); return ks.length && ks.every(o => gapOver15(o.birth, p.birth, o.lunar, p.lunar) === false) ? ks[0] : null; };
function tidyFixes() {
  return DB.people.map(p => {
    if (p.status === '제적' && isSchool(p) && leftKind(p)) { const c = Object.assign({}, p), m = leftKind(p); leftToChurch(c, m[1], m[2] || '', p.statusDate); return { p, kind: 'left', was: `${p.dept} · 제적(${p.statusNote})`, to: `${c.dept} · 재적` }; }
    if (p.status === '제적' && /^타 교회( · |$)/.test(p.statusNote || '')) return { p, kind: 'out', was: `${p.dept || '소속 없음'} · 제적(${p.statusNote})`, to: `${p.dept || '소속 없음'} · 이명` };
    if (p.status === '재적' && p.dept === '청년부' && (wedWhy(p) || isDeacon(p.office))) return { p, kind: 'adult', was: `청년부 · 재적(${wedWhy(p) || p.office})`, to: '장년부 · 재적' };
    const sib = wrongGrand(p); if (sib) return { p, kind: 'rel', was: `${p.rel}(같은 집 ${sib.rel} ${sib.name}보다 ${Math.abs(+p.birth.slice(0, 4) - +sib.birth.slice(0, 4))}살 ${+p.birth.slice(0, 4) >= +sib.birth.slice(0, 4) ? '아래' : '위'} — 손주가 아니라 형제자매)`, to: p.sex === '남' || p.rel === '손자' ? '아들' : '딸' };
    return null;
  }).filter(Boolean);
}
function tidyFix(x) {
  const p = x.p, m = leftKind(p);
  if (x.kind === 'left') leftToChurch(p, m[1], m[2] || '', p.statusDate);
  else if (x.kind === 'out') p.status = '이명';
  else if (x.kind === 'rel') p.rel = x.to;
  else { const why = marriedNote(p) ? '기혼' : wedWhy(p) ? '혼인' : p.office; p.dept = ADULT; p.note = tidyNote([p.note, `청년부에서 옴(${[why, p.group && '팸 ' + p.group].filter(Boolean).join(', ')})`].filter(Boolean).join(' / ')); p.group = ''; p.parish = ''; }
  const h = IDX.house.get(p.hid); if (h) h.updated = nowISO();
}
const newHouse = (o = {}) => Object.assign({ id: uid(), address: '', tel: '', housing: '', updated: nowISO() }, o);
const headFirst = people => { const byH = new Map(); people.forEach(p => { if (!byH.has(p.hid)) byH.set(p.hid, []); byH.get(p.hid).push(p); }); byH.forEach(f => f.sort((a, b) => (b.rel === '세대주') - (a.rel === '세대주') || a.ord - b.ord).forEach((p, i) => { p.ord = i; })); return byH; };

/* ---------- 전도회(2026-12-18 교역자의 2027년 표) ----------
   연나이(기준 연도 − 태어난 해)로 정한다 — 해가 바뀌면 태어난 해의 경계가 저절로 한 해씩 옮겨 간다("2028년에는 연생 기준이 달라진다").
   표의 디모데 "1998년생부터 ~ 1981년생까지"의 1981은 오기(2027년에 1981년생은 연나이 46세 = 샬롬) → 표에서 뺐다.
   2026-12-22 교역자: "디모데 만 44세까지. 만 45세가 되는 해부터 샬롬으로." → 2027년이면 1983년생까지 디모데, 1982년생부터 샬롬.
   2026-12-29 교역자: "1944년생부터 여성분들은 사랑방 소속입니다." → 2027년 기준 83세부터 사랑방, 마리아는 76~82세. 경계는 다른 전도회처럼 해마다 한 해씩 옮긴다(2028년이면 1945년생부터).
   디모데(2026-12-18 교역자): "결혼한 자는 자동으로 집사 직분을 부여하고 디모데 소속. 미혼자는 36세부터 디모데" → 36~44세는 모두, 35세까지는 기혼자만(집사 직분이 없으면 서리집사를 함께).
   루디아는 46세까지의 기혼자. 기혼인지는 가족사항 · 기타로 짐작한다(seemsMarried) — 알 수 없으면 꺼 둔 채 묻는다. 그 밖의 나이(미혼 남 35세까지, 미혼 여 46세까지)는 비워 둔다 */
const SOC0 = [['남', '바울', 71], ['남', '스데반', 60], ['남', '샬롬', 45], ['남', '디모데', 36], ['남', '디모데', 0, 1], ['여', '사랑방', 83], ['여', '마리아', 76], ['여', '요게벳', 71], ['여', '사라', 65], ['여', '드보라', 59], ['여', '한나', 53], ['여', '에스더', 47], ['여', '루디아', 0, 1]].map(([s, n, a, w]) => ({ s, n, a, w: w || 0 }));
/* 지금 쓰는 표: ☰ → 전도회에서 고친 것이 있으면 그것(2026-12-29 교역자: "표를 하나 두어서 수기로도 바꿀 수 있도록"). 한 줄은 "이 나이부터 바로 윗줄 아래까지" — 겹치거나 비는 나이가 생기지 않는다 */
const socTb = () => (DB.soc && DB.soc.t && DB.soc.t.length ? DB.soc.t : SOC0), socSort = t => ['남', '여'].flatMap(s => t.filter(r => r.s === s).sort((a, b) => b.a - a.a));
const socNames = () => [...new Set(socSort(socTb()).map(r => r.n))], socKnown = () => new Set([...socNames(), ...SOC0.map(r => r.n), ...((DB.soc && DB.soc.old) || [])]);
const socYear = () => { const d = new Date(); return d.getMonth() >= 10 ? d.getFullYear() + 1 : d.getFullYear(); };   // 11 · 12월이면 다음 해 편성
const socNow = () => (DB.soc && DB.soc.y ? Math.max(DB.soc.y, YEAR()) : socYear());   // 카드를 저장할 때 쓰는 기준 연도: 마지막으로 정한 해(아직 없으면 전도회 정하기의 기본 해)
function socByAge(p, Y, fam) {
  const y = +(/^(\d{4})/.exec(p.birth || '') || [])[1]; if (!y) return { why: '생년월일 없음' }; if (p.sex !== '남' && p.sex !== '여') return { why: '성별 빈 칸' };
  const a = Y - y, T = socSort(socTb()).filter(x => x.s === p.sex), r = T.find(x => a >= x.a); if (!r) return { a, why: `연나이 ${a}세 — 표에 없음` };
  const wed = seemsMarried(p, fam || famOf(p.hid)), deacon = p.sex === '남' && T.some(x => x.w && x.n === r.n) && (!p.office || officeKind(p.office) === '성도') ? '서리집사' : '';   // 기혼 남(디모데)은 집사 직분을 함께
  if (r.w && !wed) return { a, name: r.n, unwed: true, office: deacon };
  return { a, name: r.n, office: wed ? deacon : '' };
}
/* 빈 전도회 채우기: 명단을 가져왔을 때 · 명단에서 생년월일 · 성별 · 소속 · 상태를 적었을 때(2026-12-24 교역자: "왜 전도회 자동으로 안 들어가요?"). 직접 비운 분 · 기혼인지 알 수 없는 분은 그대로, 직분은 넣지 않는다 */
function socFill(ps, Y = socNow()) {
  if (!ME.all) return []; const L = ps.filter(p => { if (!p || p.shadow || p.dept !== ADULT || p.status !== '재적' || String(p.society || '').trim() || p.socBy) return false; const r = socByAge(p, Y); if (!r.name || r.unwed) return false; p.society = r.name; return true; });
  if (L.length && !(DB.soc && DB.soc.y)) socPut({ y: Y }); return L;
}
/* 생년월일 · 성별을 바로잡아 표의 자리가 달라졌다: 표를 따르던 분(직접 고치지 않은 분)은 새 자리로 옮기고 알릴 말을 돌려준다(25차 발견 769). 카드 · 명단에서 함께 쓴다 */
function socMove(p, was, famWas, fam) {
  if (!was || p.socBy || p.dept !== ADULT || p.status !== '재적' || !p.society || p.society !== was.society || (was.birth === p.birth && was.sex === p.sex) || !p.birth || !p.sex) return '';
  const Y = socNow(), a = socByAge(was, Y, famWas), b = socByAge(p, Y, fam); if (a.name !== p.society || a.name === b.name) return '';
  if (b.name && !b.unwed) { p.society = b.name; return `${p.name} ${a.name} → ${b.name}`; } return `${p.name} ${a.name}(생년월일이 바뀌었으니 확인해 주세요)`;
}
/* 해가 바뀌면 자동으로(2026-12-22 교역자 요청): 새해에 전체 계정이 처음 들어올 때 그해 기준으로 한 번 다시 정한다. 표의 전도회 이름이거나 빈 칸인 분만 —
   카드에서 직접 고친 분(socBy) · 표에 없는 이름(1남전도회 …) · 기혼인지 알 수 없는 분은 그대로 둔다. 직분은 저절로 바꾸지 않는다 */
const socPeople = () => DB.people.filter(p => !p.shadow && p.status === '재적' && sideOf(p) === 'a');
const socState = () => { const s = DB.soc, h = DB.people.filter(p => p.socBy && !p.shadow).length, em = socPeople().filter(p => !p.society && !p.socBy).length; return (!s || (s.on && !s.y) ? '아직 넣지 않았습니다. 한 번 넣으면 해마다 1월에 처음 들어올 때 다시 정합니다.' : s.on ? `${s.y}년 기준까지 정함 — ${s.y + 1}년에 처음 들어올 때 다시 정합니다.` : `자동 꺼짐(${s.y ? s.y + '년 기준까지 정함' : '아직 정하지 않음'})`) + (h ? ` 카드에서 직접 고친 ${h}명은 그대로 둡니다.` : '') + (s && s.y && em ? ` 전도회가 빈 분 ${em}명은 "바뀔 분 보기"에서 넣을 수 있습니다.` : ''); };
async function socAuto() {
  const s = DB.soc, Y = YEAR(); if (!ME.all || !s || !s.on || !s.y || s.y >= Y || S.editing) return;
  const ch = [], KN = socKnown(); socPeople().forEach(p => { if (p.socBy || (p.society && !KN.has(p.society))) return; const r = socByAge(p, Y); if (!r.name || r.unwed || r.name === p.society) return; p.society = r.name; ch.push(p); const h = IDX.house.get(p.hid); if (h) h.updated = nowISO(); });
  socPut({ on: true, y: Y, n: ch.length }); const ok = await commit(); refreshView(); if (ok && ch.length) toast(`${Y}년이 되어 ${ch.length}명의 전도회를 새로 정했습니다. 명단 → 전도회별에서 볼 수 있습니다.`, '', 9000);
}
/* ---------- 예전 CBCS(교육부 화면)의 학생 명단 ---------- */
function legacyFromFile(j) {
  const studs = [];
  if (j && Array.isArray(j.raw)) j.raw.forEach(x => { const m = /^depts\/(\w+)\/students\/[^/]+$/.exec(x.path || ''); if (m && x.data) studs.push({ d: m[1], s: x.data }); });
  else if (j && j.depts) Object.entries(j.depts).forEach(([d, v]) => (v.students || []).forEach(s => studs.push({ d, s })));
  if (!studs.length) throw new Error('이 파일에서 교육부 명단을 찾지 못했습니다. 예전 CBCS에서 받은 백업 파일(CBCS-backup-날짜.json)인지 확인해 주세요.');
  return studs;
}
function buildCBCS(studs) {
  const DN = { kinder: '영유치부', elem: '초등부', youth: '중고등부', young: '청년부' }, best = new Map(), notes0 = [];
  /* 두 부서에 함께 적힌 한 학생(진급 · 이동)은 한 번만 넣는다. 다만 이름 · 생년월일이 같아도 성별이나 보호자(아버지 · 어머니)가 다르게 적혀 있으면 다른 학생이다 —
     한 명을 조용히 버리지 않고 둘 다 넣는다(9차 발견 158) */
  { const vs = v => String(v == null ? '' : v).replace(/\s+/g, ''), dg = v => String(v == null ? '' : v).replace(/\D/g, ''), cmpV = (k, v) => (k === 'phone' ? dg(v) : k === 'address' ? akv(v) : vs(v)), dif = (m, n2, k) => !!cmpV(k, m.s[k]) && !!cmpV(k, n2.s[k]) && cmpV(k, m.s[k]) !== cmpV(k, n2.s[k]), akv = v => vs(v).replace(/(\d+)동(\d+)호?/g, '$1-$2').replace(/(\d)호$/, '$1'),   /* 전화는 숫자만, 주소는 동 · 호수 표기를 맞춰 견준다(12차 발견 298) */ difA = (m, n2) => !!akv(m.s.address) && !!akv(n2.s.address) && akv(m.s.address) !== akv(n2.s.address),
      /* 다른 학생으로 볼 근거: 성별 · 보호자가 다르다. 전화나 주소가 다르게 적혀 있어도 한 명을 조용히 버리지 않는다. **같은 부서**에 두 번 적힌 것은 진급 · 이동이 아니므로, 적힌 것이 하나라도 다르면 둘 다 남긴다(10차 발견 196) */
      other = (m, n2) => dif(m, n2, 'sex') || dif(m, n2, 'father') || dif(m, n2, 'mother') || dif(m, n2, 'phone') || difA(m, n2) || (m.d === n2.d && ['phone', 'address', 'father', 'mother', 'note', 'classId'].some(k => cmpV(k, m.s[k]) !== cmpV(k, n2.s[k]))); let twin = 0;
    const sameDeptN = new Map(); const clash = []; studs.forEach(x => { if (!x.s || !x.s.name) return; const k0 = x.s.name + '|' + (x.s.birth || 'row' + best.size), sc = y => (y.s.status === 'left' ? 0 : 1); let k = k0, n = 1;   // 생년월일이 없으면 이름만으로 한 명을 버리지 않는다(같은 이름의 다른 학생일 수 있다)
      while (best.has(k) && other(best.get(k), x)) k = k0 + '#' + (++n);
      if (n > 1 && !best.has(k)) { twin++; x.apart = true; best.get(k0).apart = true; }
      const cur = best.get(k); if (!cur) return best.set(k, x);
      /* 한 학생으로 볼 두 줄: 남기는 줄(재적인 쪽)에 비어 있는 칸은 다른 줄에서 채운다 — 줄의 순서와 상관없이 학교 · 신급이 남게. 둘 다 적혀 있는데 다르면 기타에 적어 둔다(11차 발견 259) */
      const A = sc(x) > sc(cur) ? x : cur, B = A === x ? cur : x, LB = { school: '학교', faith: '신급', faithYear: '신급 연도', churchRole: '직분', evangelist: '인도자', hobby: '취미', classId: '반' };
      /* 둘 다 적혀 있는데 다른 값: 줄의 순서와 상관없이 같은 값을 카드에 두고(가나다순으로 앞의 것) 다른 값은 기타에 적는다. 그렇게 만든 글은 원문(note)과 따로 두어
         다음 줄과 견줄 때 쓰지 않는다(12차 발견 259 · 299). 보호자 관계 · 전화도 짝으로 견주어 둘 다 남긴다(300) */
      A.s = Object.assign({}, A.s); const more = A.more = (cur.more || []).concat(x.more || []), gd = o => (o.guardianPhone ? `보호자 ${normPhone(o.guardianPhone)}${o.guardianRel ? ' (' + o.guardianRel + ')' : ''}` : '');
      /* 보호자는 관계 · 번호를 한 짝으로: 한 줄에만 있으면 그 짝을 채우고, 번호가 같아도 관계가 다르면(부 · 모가 한 번호) 둘 다 남긴다(13차 발견 332) */
      { const ga = gd(A.s), gb = gd(B.s); if (!ga && gb) { A.s.guardianPhone = B.s.guardianPhone; A.s.guardianRel = B.s.guardianRel; } else if (ga && gb && ga !== gb) { const [k1, k2] = [ga, gb].sort((m, n2) => ko(m, n2)); if (k1 !== ga) { const t = [A.s.guardianPhone, A.s.guardianRel]; A.s.guardianPhone = B.s.guardianPhone; A.s.guardianRel = B.s.guardianRel; B.s = Object.assign({}, B.s, { guardianPhone: t[0], guardianRel: t[1] }); } if (!more.includes(k2)) more.push(k2); } }
      /* 신급과 신급 연도는 한 짝으로 견준다 — 따로 고르면 "세례(2021)"처럼 어느 줄에도 없던 짝이 생긴다(13차 발견 331) */
      { const un = f => (['모름', '미정', '?', '-'].includes(String(f || '').trim()) ? '' : f || ''), fa = [un(A.s.faith), un(A.s.faith) ? A.s.faithYear || '' : ''], fb = [un(B.s.faith), un(B.s.faith) ? B.s.faithYear || '' : ''], txt = f => `${f[0]}${f[1] ? '(' + f[1] + ')' : ''}`;   // "모름" · "미정"은 빈 칸으로 보고 견준다(14차 발견 347)
        if (!fa[0]) { A.s.faith = ''; A.s.faithYear = ''; }
        if (!fa[0] && fb[0]) { A.s.faith = fb[0]; A.s.faithYear = fb[1]; } else if (fa[0] && fb[0] && fa[0].trim() === fb[0].trim() && !fa[1] && fb[1]) A.s.faithYear = fb[1];
        else if (fa[0] && fb[0] && (fa[0].trim() !== fb[0].trim() || (fa[1] && fb[1] && String(fa[1]).trim() !== String(fb[1]).trim()))) { const [k1, k2] = [fa, fb].sort((m, n2) => ko(txt(m), txt(n2))); A.s.faith = k1[0]; A.s.faithYear = k1[1]; more.push(`신급 ${txt(k2)}`); if (!clash.includes(A.s.name)) clash.push(A.s.name); } }
      for (const f in B.s) { if (/^(status|left|id$|classId$)/.test(f) && A.d !== B.d) continue; if (/^(status|left|guardian|faith)/.test(f)) continue; const a = A.s[f], v = B.s[f]; if (v == null || v === '' || (Array.isArray(v) && !v.length)) continue; if (a == null || a === '' || (Array.isArray(a) && !a.length)) A.s[f] = v; else if (LB[f] && String(a).trim() !== String(v).trim()) { const [k1, k2] = [String(a).trim(), String(v).trim()].sort((m, n2) => ko(m, n2)); A.s[f] = k1; more.push(`${LB[f]} ${k2}`); if (!clash.includes(A.s.name)) clash.push(A.s.name); } }
      if (cur.apart) A.apart = true; if (A.d === B.d) sameDeptN.set(k, (sameDeptN.get(k) || 1) + 1); best.set(k, A); });
    /* 학생 수와 줄 수를 따로 센다 — 한 학생이 세 줄이면 "학생 1명 · 3줄"(13차 발견 333) */
    const sameDept = sameDeptN.size, sameRows = [...sameDeptN.values()].reduce((a, c) => a + c, 0);
    if (sameDept) notes0.push(`같은 부서에 여러 번 적힌 학생 ${sameDept}명(원본 ${sameRows}줄)은 한 명씩만 넣었습니다(한쪽에만 적힌 칸은 서로 채웠습니다).`); best.sameDept = sameRows - sameDept;   // 한 명으로 접힌 줄 수(두 부서 이동을 셀 때 뺀다)
    if (clash.length) notes0.push(`두 줄에 학교 · 신급 등이 서로 다르게 적힌 학생: ${clash.slice(0, 12).join(', ')}${clash.length > 12 ? ` 등 ${clash.length}명` : ''} — 한 값을 카드에 두고 다른 값은 기타에 "다른 줄에 적힌 것"으로 적었습니다. 맞는 값을 확인해 주세요.`);
    if (twin) notes0.push(`이름 · 생년월일이 같지만 성별 · 보호자 · 전화 · 주소가 다르게 적힌(또는 같은 부서에 다르게 두 번 적힌) 학생 ${twin}명은 다른 학생으로 보고 따로 넣습니다. 같은 사람이면 가져온 뒤 명단 → 같은 이름에서 합쳐 주세요.`); }
  const list = [...best.values()], par = list.map((_, i) => i), find = i => (par[i] === i ? i : (par[i] = find(par[i]))), uni = (a, b) => { par[find(a)] = find(b); };
  const byName = new Map(), byAddr = new Map(), na0 = a => String(a || '').replace(/\s+/g, ''), na = a => na0(a).replace(/(\d+)동(\d+)호?/g, '$1-$2').replace(/(\d)호$/, '$1'), sibNo = new Set(), sibAmb = new Set();   // na: 동 · 호수의 표기("101동 202호" = "101-202")를 맞춘 주소 — 부모의 가정을 권할 때와 같은 기준(10차 발견 208)
  list.forEach((x, i) => { if (!byName.has(x.s.name)) byName.set(x.s.name, []); byName.get(x.s.name).push(i); });
  /* 한 집으로 묶기 전에 **양쪽 묶음에 든 모든 학생**의 보호자 · 주소를 견준다 — 형제 이름을 두 단계 거쳐(가 → 나 → 다) 부모가 다른 두 집이 한 집이 되지 않게(10차 발견 197).
     보호자도 주소도 적히지 않은 학생은 맨 나중에 본다: 이어진 집이 하나면 그 집으로, 서로 다른 집 둘에 이어져 있으면 어느 집에도 넣지 않고 알린다 */
  const info = list.map(x => ({ F: new Set(x.s.father ? [String(x.s.father).trim()] : []), M: new Set(x.s.mother ? [String(x.s.mother).trim()] : []), A: new Set(na(x.s.address).length >= 8 ? [na(x.s.address)] : []) }));
  const fits = (a, b) => { const A = info[find(a)], B = info[find(b)]; return ['F', 'M', 'A'].every(k => new Set([...A[k], ...B[k]]).size <= 1); }, join2 = (a, b) => { const ra = find(a), rb = find(b); if (ra === rb) return; ['F', 'M', 'A'].forEach(k => info[ra][k].forEach(v => info[rb][k].add(v))); par[ra] = rb; };
  const bare = i => !list[i].s.father && !list[i].s.mother && na(list[i].s.address).length < 8, edges = [];
  list.forEach((x, i) => (x.s.siblings || []).forEach(n => { const js = byName.get(String(n).trim()); if (js && js.length === 1 && js[0] !== i) edges.push([i, js[0]]); }));
  edges.forEach(([i, j]) => { if (bare(i) || bare(j)) return; if (fits(i, j)) join2(i, j); else sibNo.add(list[i].s.name); });
  /* 같은 주소에 "다른 학생으로 따로 넣는" 동명 학생이 있으면 그 주소에서는 주소만으로 묶지 않는다 — 다른 학생이 어느 쪽과 한 집이 되는지가 줄의 순서로 정해지지 않게(12차 발견 297) */
  const twinAt = new Map(), addrNo = new Set(); list.forEach(x => { if (!x.apart) return; const a = na(x.s.address); if (a.length < 8) return; if (!twinAt.has(a)) twinAt.set(a, new Map()); const m = twinAt.get(a); m.set(x.s.name, (m.get(x.s.name) || 0) + 1); });
  list.forEach((x, i) => { const a = na(x.s.address); if (a.length < 8) return; const tw = twinAt.get(a); if (tw && [...tw.values()].some(c => c > 1)) { if (!x.apart) addrNo.add(x.s.name); return; } const j = byAddr.get(a); if (j == null) byAddr.set(a, i); else if (fits(i, j)) join2(i, j); });   // 다른 학생으로 따로 넣기로 한 두 동명 학생은 주소가 같아도 한 집으로 묶지 않는다(11차 발견 258)
  edges.forEach(([i, j]) => { if (bare(i) && bare(j)) join2(i, j); });
  { const to = new Map(); edges.forEach(([i, j]) => { if (bare(i) === bare(j)) return; const b0 = find(bare(i) ? i : j), o = bare(i) ? j : i; if (!to.has(b0)) to.set(b0, []); to.get(b0).push(o); });
    to.forEach((os, b0) => { const roots = [...new Set(os.map(o => find(o)))]; if (roots.length === 1) join2(b0, os[0]); else list.forEach((x, i) => { if (find(i) === b0) sibAmb.add(x.s.name); }); }); }
  const houses = [], people = [], hmap = new Map(), notes = notes0, parOf = new Map();
  if (sibAmb.size) notes.push(`보호자도 주소도 적혀 있지 않은데 형제자매 칸으로 서로 다른 두 집에 이어져 있어 어느 집에도 넣지 않은 학생: ${[...sibAmb].slice(0, 12).join(', ')}${sibAmb.size > 12 ? ` 등 ${sibAmb.size}명` : ''}. 어느 집 학생인지 확인해 가져온 뒤 가정 합치기 도우미로 묶어 주세요.`);
  if (addrNo.size) notes.push(`같은 주소에 이름이 같은 다른 학생이 따로 있어, 주소만으로는 어느 집과 한 가족인지 정하지 않은 학생: ${[...addrNo].slice(0, 12).join(', ')}${addrNo.size > 12 ? ` 등 ${addrNo.size}명` : ''}. 한 가족이면 가져온 뒤 가정 합치기 도우미로 묶어 주세요.`);
  if (sibNo.size) notes.push(`형제자매로 적혀 있지만 보호자나 주소가 서로 다르게 적혀 있어 한 집으로 묶지 않은 학생: ${[...sibNo].slice(0, 12).join(', ')}${sibNo.size > 12 ? ` 등 ${sibNo.size}명` : ''}. 한 가족이면 가져온 뒤 가정 합치기 도우미로 묶어 주세요.`);
  list.forEach((x, i) => {
    const s = x.s, g = find(i); let h = hmap.get(g); if (!h) { h = newHouse(); hmap.set(g, h); houses.push(h); }
    if (!h.address && s.address) h.address = s.address;
    const parents = [s.father && '부: ' + s.father, s.mother && '모: ' + s.mother].filter(Boolean).join(' / ');
    { const o = parOf.get(h.id) || { f: new Set(), m: new Set() }; if (s.father) o.f.add(cleanName(s.father)); if (s.mother) o.m.add(cleanName(s.mother)); parOf.set(h.id, o); }
    const p = P0(); if (x.apart) p._apart = true; p.hid = h.id; p.name = cleanName(s.name); p.sex = s.sex || ''; p.birth = normDate(s.birth); p.phone = normPhone(s.phone); p.dept = DN[x.d] || ''; p.group = s.classId || '';
    p.faith = withYear(['모름', '미정'].includes(s.faith) ? '' : s.faith, s.faithYear); p.school = s.school || '';   // 신급 칸에 "세례(2019)"로
    p.made = normDate(s.churchJoin || s.joinDate || '', true); p.guide = s.evangelist || ''; p.office = s.churchRole || '';
    p.note = [s.note, parents, s.guardianPhone && `보호자 ${normPhone(s.guardianPhone)}${s.guardianRel ? ' (' + s.guardianRel + ')' : ''}`, s.married === true && '기혼', x.more && x.more.length && `다른 줄에 적힌 것: ${[...new Set(x.more)].join(', ')}`].filter(Boolean).join(' / ');
    const a = ageOf(p.birth); p.rel = (a !== '' && a < 20) || parents ? (s.sex === '남' ? '아들' : s.sex === '여' ? '딸' : '') : '세대주';
    if (s.status === 'left' && s.archived) { p.status = '보관'; p.statusDate = normDate(s.leftDate || '', true); p.statusNote = [s.leftKind, s.leftReason].filter(Boolean).join(' · '); }   // 예전 명단에서 보관해 둔 분은 보관으로
    else if (s.status === 'left') leftToChurch(p, s.leftKind || '', s.leftReason || '', normDate(s.leftDate || '', true));   // 결혼 · 직분 · 진급으로 부서를 떠난 분은 제적이 아니다
    else if (p.dept === '청년부' && (s.married === true || isDeacon(p.office))) { p.dept = ADULT; p.group = ''; p.note = tidyNote([p.note, `청년부 명단에서 옴(${[s.married === true ? '기혼' : p.office, s.classId && '팸 ' + s.classId].filter(Boolean).join(', ')})`].filter(Boolean).join(' / ')); }   // 혼인했거나 집사 임명을 받은 분은 장년부
    people.push(p);
  });
  const byH = new Map(); people.forEach(p => { if (!byH.has(p.hid)) byH.set(p.hid, []); byH.get(p.hid).push(p); });
  /* 한 집으로 묶인 학생들은 형제자매다(부모는 이 명단에 없다). 스무 살이 넘은 형 · 언니를 "세대주", 동생을 "아들 · 딸"로 적으면 남매가 부모 · 자식이 되고,
     교적부에 부모가 있으면 동생이 손자 · 손녀로 들어간다. 동생이 자녀로 적히는 집에서는 형 · 언니도 자녀로 적는다(세대주는 명단에 없는 부모) */
  byH.forEach(f => { if (f.length > 1 && f.some(p => p.rel === '아들' || p.rel === '딸')) f.forEach(p => { if (p.rel === '세대주') p.rel = p.sex === '남' ? '아들' : p.sex === '여' ? '딸' : ''; }); });
  byH.forEach(f => { f.sort((a, b) => (b.rel === '세대주') - (a.rel === '세대주') || ko(a.birth || '9', b.birth || '9')).forEach((p, i) => { p.ord = i; if (p.rel === '세대주' && i > 0) p.rel = p.sex === '남' ? '형제' : p.sex === '여' ? '자매' : ''; }); });   // 어른 형제자매끼리 묶인 집: 맏이가 세대주, 나머지는 그 형제 · 자매(빈 칸으로 두면 세대주처럼 읽힌다)
  { const valid = studs.filter(x => x.s && x.s.name).length; const mv = valid - list.length - (best.sameDept || 0); if (mv > 0) notes.push(`두 부서에 함께 있던 ${mv}명은 한 번만 넣었습니다(진급 · 이동).`); }
  { const seen = new Map(), twice = new Set(); people.forEach(p => { const k = p.dept + '|' + p.name.replace(/\s/g, ''), o = seen.get(k); if (o && (!o.birth || !p.birth || (o.birth !== p.birth && (o.birth.startsWith(p.birth) || p.birth.startsWith(o.birth))))) twice.add(`${p.name}(${p.dept})`); else if (!o) seen.set(k, p); });   // 두 줄의 생년월일이 똑같으면 이 안내를 내지 않는다(따로 넣는 까닭은 위의 안내에 있다 — 10차 발견 207)
    if (twice.size) notes.push(`같은 부서에 같은 이름이 두 번 있습니다: ${[...twice].slice(0, 12).join(', ')}${twice.size > 12 ? ` 등 ${twice.size}명` : ''}. 생년월일이 한쪽에만 있거나 한쪽은 연도만 있어 같은 사람인지 가릴 수 없어 따로 넣습니다 — 같은 사람이면 가져온 뒤 명단 → 같은 이름에서 합쳐 주세요.`); }
  /* 부모의 가정이 교적부에 이미 있으면 그 가정을 권한다(9차 발견 149): 학생에게 적힌 아버지 · 어머니 이름이 한 가정의 세대주 · 배우자와 맞고(둘 다 적혀 있으면 둘 다),
     주소가 어긋나지 않는 가정이 **하나뿐**일 때. 한쪽 이름만 맞으면 주소까지 같아야 한다. 미리 보기에 한 줄로 보이고 풀 수 있다(풀면 전처럼 따로 둔다) */
  { const lead = q => q.rel === '세대주' || REL_SPOUSE.includes(q.rel), ak = a => na(a).replace(/(\d+)동(\d+)호?/g, '$1-$2').replace(/(\d)호$/, '$1'), byHome = new Map(); DB.people.forEach(q => { if (!q.shadow && q.name && lead(q)) { if (!byHome.has(q.hid)) byHome.set(q.hid, []); byHome.get(q.hid).push(q); } });
    houses.forEach(h => { const o = parOf.get(h.id); if (!o || o.f.size > 1 || o.m.size > 1 || (!o.f.size && !o.m.size)) return; const f = [...o.f][0] || '', m = [...o.m][0] || '', mine = ak(h.address), hit = [];
      byHome.forEach((L, hid) => { const nf = !!f && L.some(q => q.name.replace(/\s/g, '') === f && q.sex !== '여'), nm2 = !!m && L.some(q => q.name.replace(/\s/g, '') === m && q.sex !== '남'), at = ak((DB.houses.find(x => x.id === hid) || {}).address), same = !!mine && mine === at, far = !!mine && !!at && mine !== at;
        if (far) return; if ((f && m ? nf && nm2 : false) || ((nf || nm2) && same && !(f && m && L.length > 1 && !(nf && nm2)))) hit.push({ hid, why: (nf && nm2 ? '아버지 · 어머니 이름' : nf ? '아버지 이름' : '어머니 이름') + (same ? '과 주소가 같음' : '이 같음') }); });
      if (hit.length === 1) { const hd = DB.people.find(q => q.hid === hit[0].hid && q.rel === '세대주'); h._to = hit[0].hid; if (hd) h._head = hd.id; h._why = hit[0].why; } }); }
  notes.push('심방 카드(부서 관리자 비밀번호로 잠긴 기록)는 옮겨 오지 않습니다.');
  return { houses, people, visits: [], notes, roster: true };   // roster: 교육부 명단(같은 부서의 같은 이름도 같은 사람의 근거로 본다)
}

/* ---------- 엑셀 · 붙여넣기 ----------
   칸 이름으로 알아듣는다. 종이 카드의 칸 이름과, 교회가 예전에 쓰던 교적 엑셀의 칸 이름
   (목장 · 셀은 종이의 교구 · 구역 칸이다. 교회학교 사람은 "목장" 한 칸만 쓰므로 가져온 뒤 구역 칸(group)으로 옮긴다.)
   (그룹 · 그룹직책 · 생년/월/일 · 양/음 · 교회직분 · 신앙세대주 · 세대주와의관계 · 전화번호 · 핸드폰 · 지번 주소 · 집례일 · 최근심방일 ·
    가족관계 · 배우자(연락처 · 직분 · 교인구분) · 부(연락처) · 모(연락처) · 최근연간메모 · 특이사항 · 최초입력일)을 모두 받는다. */
const XMAP = {
  no: ['번호', '카드번호', '교적번호'], made: ['작성일', '등록일', '최초입력일'], name: ['이름', '성명', '한글이름'], hanja: ['한문', '한문이름', '한자', '한자이름'], sex: ['성별'], birth: ['생년월일', '생일', '출생일', '월일', '생월일'], lunar: ['음양', '음력', '양음'],
  phone: ['휴대폰', '핸드폰', '휴대전화', 'HP', '연락처', '전화번호', '전화'], email: ['EMAIL', '이메일', '전자우편', '메일'], address: ['주소', '집주소', '지번주소', '도로명주소'], tel: ['전화집', '집전화', '자택전화'], housing: ['주거환경'],
  head: ['신앙세대주', '신앙시대주', '세대주', '시대주'], rel: ['관계', '세대주와의관계'], dept: ['소속', '부서', '소속부서'], parish: ['목장', '교구'], group: ['셀', '구역속', '구역', '그룹', '속', '반', '순', '팸'], faith: ['신급'], office: ['직분', '교회직분'], service: ['봉사기관', '봉사', '소속기관', '그룹직책'],
  career: ['수상경력', '수상', '상벌', '포상'], job: ['직장', '직장학교', '직업'], school: ['학교', '학교명', '학교(학년)', '출신학교'], pos: ['직위'], jobTel: ['직장전화'], hobby: ['취미'], edu: ['학력'], guide: ['인도자', '전도자'], religion: ['종교'],
  society: ['전도회', '남전도회', '여전도회', '선교회'], training: ['교육내용', '교육', '수료'],
  status: ['상태', '교적상태', '교적 상태', '재적상태'], statusDate: ['변동일'], statusNote: ['사유', '사유옮겨간교회'], note: ['기타', '기타메모', '메모', '비고', '특이사항', '최근연간메모'],
  x_by: ['생년', '출생년도', '출생연도', '출생년'], x_bm: ['월', '생월'], x_bd: ['일', '생일일'], x_bap: ['세례일', '수세일', '집례일'], x_bapCh: ['세례받은교회', '세례교회', '수세교회'], x_bapBy: ['집례자'], x_prev: ['전에다닌교회', '전교회', '이전교회', '전출석교회'], x_regKind: ['등록구분'], x_faith: ['신앙경력'],
  x_married: ['결혼', '결혼여부'], x_guard: ['보호자연락처', '보호자'], x_visit: ['최근심방일'], x_fam: ['가족관계', '가족관계나이전체', '가족사항'], x_age: ['나이'],
  x_sp: ['배우자'], x_spTel: ['배우자연락처'], x_spOffice: ['배우자직분'], x_spKind: ['배우자교인구분'], x_dad: ['부연락처', '부'], x_mom: ['모연락처', '모'],
};
const X_SKIP = ['우편번호', '최종수정일', '연번', '순번', 'NO', '전체'];   // 쓰지 않아도 되는 칸(알림 없이 넘긴다)
const TEMPLATE = ['번호', '작성일', '목장', '셀', '이름', '한문', '성별', '생년월일', '음양', '휴대폰', '신급', '직분', '전화(집)', '전도회', '주소', '교육내용', '직장', '취미', '인도자', '세대주', '관계', '종교', '소속', '상태', '변동일', '사유', '기타'];
const schoolUnit = p => { if (isSchool(p) && p.parish) { if (!p.group && !DB.lists.depts.includes(p.parish)) p.group = p.parish; p.parish = ''; } return p; };   // 교회학교는 "목장" 한 칸(구역 칸)만 쓴다
const deptOfGroup = g => (/청년/.test(g) ? '청년부' : /중고|중등|고등|학생회/.test(g) ? '중고등부' : /초등|아동|유년|소년/.test(g) ? '초등부' : /유치|영아|유아/.test(g) ? '영유치부' : '');
/* 엑셀 읽기 · 쓰기 도구(SheetJS 0.18.5): 바깥 사이트에서 받지 않고 이 저장소(vendor/)에 둔 것을 쓴다 */
let XLSXP = null;
function loadXLSX() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  if (!XLSXP) XLSXP = new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'vendor/xlsx.full.min.js?v=0.18.5'; s.onload = () => (window.XLSX ? res(window.XLSX) : rej(new Error('xlsx'))); s.onerror = () => { XLSXP = null; s.remove(); rej(new Error('offline')); }; document.head.appendChild(s); });
  return XLSXP;
}
async function readSheetFile(f, every) {   // every: 시트마다 [{ name, rows }]
  if (/\.csv$/i.test(f.name)) {   // 엑셀이 저장한 CSV는 한글 윈도우 글자표(CP949)일 때가 많다
    const buf = await f.arrayBuffer(); let t;
    try { t = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { t = new TextDecoder('euc-kr').decode(buf); }
    { const rows = parseCSV(t.replace(/^\ufeff/, '')); return every ? [{ name: f.name, rows }] : rows; }
  }
  let X; try { X = await loadXLSX(); } catch (e) { throw new Error('엑셀 도구를 불러오지 못했습니다. 인터넷을 확인하거나, 엑셀에서 표를 복사해 아래 칸에 붙여넣어 주세요.'); }
  const rowsOf = ws => {
  /* 세로로 합친 칸(예: 한 가족의 신앙세대주 칸을 합쳐 둔 것)은 맨 위 칸에만 값이 있다 → 아래 칸에도 같은 값을 채운다 */
  (ws['!merges'] || []).forEach(m => { if (m.s.c !== m.e.c || m.e.r <= m.s.r) return; const top = ws[X.utils.encode_cell(m.s)]; if (!top) return; for (let r = m.s.r + 1; r <= m.e.r; r++) ws[X.utils.encode_cell({ r, c: m.s.c })] = Object.assign({}, top); });
  return X.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' });
  };
  const wb = X.read(await f.arrayBuffer(), { type: 'array', cellDates: true }); if (every) return wb.SheetNames.map(n => ({ name: n, rows: rowsOf(wb.Sheets[n]) })); return rowsOf(wb.Sheets[wb.SheetNames.find(n => n.trim() === '전체') || wb.SheetNames[0]]);   // "전체" 시트가 있으면 그것을, 없으면 첫 시트를 읽는다
}
function parseCSV(t) {
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < t.length; i++) { const c = t[i]; if (q) { if (c === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; } else if (c === '"') q = true; else if (c === ',') { row.push(cur); cur = ''; } else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; } else if (c !== '\r') cur += c; }
  if (cur || row.length) { row.push(cur); rows.push(row); } return rows;
}
/* 엑셀을 어떻게 가져올지: 기본은 "오래된 명단"(몇 칸만). 표시를 끄면 모든 칸. 고른 대로 이 브라우저가 기억한다 */
const xlsLite = () => { if (S.data && typeof S.data.lite === 'boolean') return S.data.lite; try { return localStorage.getItem('cbcs-xls') !== 'all'; } catch (e) { return true; } };
/* lite = 오래된 명단(몇 해 전의 장년부 교적 엑셀): 지금과 많이 달라서 이름 · 성별 · 생년월일(음양) · 직분 · 세대주 · 가족관계만 가져온다(2026-12-17 교역자).
   전화 · 주소는 가정을 묶고 이미 있는 분을 알아보는 데에만 쓰고(_ph · _addr) 넣지 않는다. 그룹 · 신급 · 메모 · 심방일 · 배우자/부/모 칸의 사람도 넣지 않는다 */
/* 다듬기 "카드 두 장": 같은 사람으로 연결하면 부모 카드가 어떻게 되는지 — 실제 합치기(mergePlan)와 같은 판단으로 적는다(14차 발견 368) */
function kdParTxt(x) {
  let pl = null; try { pl = mergePlan(x.o.id, [x.c.id], { stay: true }); } catch (e) { pl = null; } if (!pl) return '';
  const rp = pl.parClash.filter(c => c.rowPar), kept = pl.parClash.filter(c => !c.rowPar && c.keep && c.home), many = pl.parClash.filter(c => c.many);
  if (pl.parAdd.length) return `부모 카드로 ${pl.parAdd.map(a => a.head.name).join(' · ')}을(를) 잇습니다.`;
  if (rp.length) return `지금 가정에 적힌 ${rp.map(c => c.keep.split('(')[0]).join(' · ')}와(과) 옛집의 ${rp.map(c => c.drop.split('(')[0]).join(' · ')}이(가) 달라 부모 카드를 잇지 않고 둘 다 기타에 적습니다(확인 필요).`;
  if (kept.length) return `부모 카드는 지금 이어 둔 ${kept.map(c => c.keep.split('(')[0]).join(' · ')} 그대로 두고, 옛집의 ${kept.map(c => c.drop.split('(')[0]).join(' · ')}은(는) 기타에 적습니다.`;
  if (many.length) return `부모가 될 분이 여럿이라 잇지 않고 기타에 적습니다(확인 필요).`;
  return '부모 카드는 새로 잇지 않습니다.';
}
/* 세대주를 뜻하는 관계 말: 본인 · 세대주 · 신앙세대주와 그 오기(신앙시대주 · 시대주), 세대주(본인) · 가장 · 호주 — 모두 카드의 "세대주"(2026-12-18) */
const headRel = r => /^(신앙)?[세시]대주(본인)?$|^본인(세대주)?$|^(가장|호주)$/.test(String(r || '').replace(/[\s()（）[\]·.,]/g, ''));
const HEAD_FLAG = /^(y|yes|o|v|○|◯|●|◎|✓|✔|예|네|본인|세대주|신앙세대주|1)$/i;   // 세대주 칸에 이름 대신 적은 표시
/* 가족관계(나이,전체) 칸: "처(60) 자(25)" · "처 60, 장남 30" → [{ rel, age }].
   관계를 뜻하는 말만 읽는다(이름이 적혀 있으면 넘긴다). "본인(66)"은 세대주 자신의 나이 */
const FAM_W = /^(본인|형|오빠|누나|언니|동생|남동생|여동생|형제|자매|자부|조카|외손|증손)$/;
const famList = v => [...String(v || '').matchAll(/([가-힣]{1,6})\s*\(?\s*(\d{1,3})\s*세?\s*\)?/g)].map(m => ({ rel: m[1], age: +m[2] }))
  .filter(t => t.age > 0 && t.age < 120 && (FAM_W.test(t.rel) || REL_SPOUSE.includes(t.rel) || REL_ELDER.includes(t.rel) || relChild(t.rel) || GKID.test(t.rel)));
const famKind = r => (REL_SPOUSE.includes(relWord(r)) ? 'sp' : isKid(r) ? 'k' : relWord(r));   // 자녀를 뜻하는 말(자 · 녀 · 장남 …)은 모두 "자녀"로 맞춘다
const famSex = r => ({ 처: '여', 아내: '여', 부인: '여', 남편: '남', 모: '여', 어머니: '여', 부: '남', 아버지: '남', 녀: '여' })[relWord(r)] || (relWord(r) === '자' ? '' : kidSex(r));   // "자"는 아들 · 딸 모두에 쓴다
/* 생일 칸의 월 · 일: "12-25" · "12.25" · "12/25" · "1225" · "307" · "5월 6일" · 엑셀 날짜(2025-01-12) → [월, 일, 적혀 있던 해] (모르면 null) */
const monthDay = v => {
  const t = String(v || '').trim(), ok = (m, d) => m >= 1 && m <= 12 && d >= 1 && d <= 31; let m;
  if ((m = /^(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})\s*일?\.?$/.exec(t)) && ok(+m[2], +m[3])) return [+m[2], +m[3], m[1]];
  if ((m = /^(\d{1,2})\s*[-./월]\s*(\d{1,2})\s*일?\.?$/.exec(t)) && ok(+m[1], +m[2])) return [+m[1], +m[2], ''];
  if ((m = /^(\d{2})(\d{2})$/.exec(t)) && ok(+m[1], +m[2])) return [+m[1], +m[2], ''];
  if (/^\d{3}$/.test(t)) { const c = [[+t[0], +t.slice(1)], [+t.slice(0, 2), +t[2]]].filter(([a, b]) => ok(a, b)); if (c.length === 1) return [...c[0], '']; }   // "307" = 3월 7일, "112"처럼 둘로 읽히면 모른다
  return null;
};
/* 예전 엑셀의 "그룹직책" 칸에 적힌 전출 · 소천 …(2026-12-29 교역자: "옛날 엑셀 자료에는 그룹직책에 '전출', '소천'이 있습니다"). 뒤에 붙은 글(전출(부산))은 사유로 */
const roleSt = v => { const m = /^(전출|이명|소천|별세|사망|제적)\s*(?:[([/·,:-]\s*(.*?)\s*[)\]]?|(\d.*))?$/.exec(String(v || '').trim()); return m ? { s: /별세|사망/.test(m[1]) ? '소천' : m[1], why: m[2] || m[3] || '' } : null; };
function buildSheet(aoa, lite) {
  const cell = v => (v instanceof Date ? iso(new Date(v.getTime() + 12 * 3600 * 1000)) : String(v == null ? '' : v).trim());
  const all = aoa.map((r, n) => { const c = r.map(cell); c._n = n + 1; return c; }).filter(r => r.some(Boolean));   // _n: 빈 줄을 거르기 전의 줄 번호
  const nz = s => String(s).replace(/[\s·.,/()_-]/g, '').toUpperCase(), isName = c => XMAP.name.some(a => nz(a) === nz(c));
  const hi = all.slice(0, 12).findIndex(r => r.some(isName));   // 제목 줄("전체" 등)이 위에 있어도 칸 이름 줄을 찾아낸다
  if (hi < 0) throw new Error('"이름" 칸을 찾지 못했습니다. 칸 이름이 적힌 줄이 있는지 확인해 주세요.');
  const rows = all.slice(hi), head = rows[0].map(nz), col = {}, taken = new Set();
  if (rows.length < 2) throw new Error('칸 이름 줄 아래에 사람이 한 줄도 없습니다.');
  for (const k in XMAP) { const idx = []; XMAP[k].forEach(a => head.forEach((h, i) => { if (nz(a) === h && !taken.has(i)) { idx.push(i); taken.add(i); } })); if (idx.length) col[k] = idx; }
  /* "전화번호"와 "핸드폰"이 함께 있으면 전화번호는 집 전화다 */
  if (col.phone && col.phone.length > 1 && !col.tel) { const mob = col.phone.filter(i => /휴대|핸드|HP/.test(head[i])); if (mob.length && mob.length < col.phone.length) { col.tel = col.phone.filter(i => !mob.includes(i)); col.phone = mob; } }
  const unknown = rows[0].filter((h, i) => h && !taken.has(i) && !X_SKIP.includes(nz(h)));
  const get = (r, k) => (col[k] ? col[k].map(i => r[i]).filter(Boolean).join(['job', 'note', 'service'].includes(k) ? ' / ' : ' ').trim() : '');
  /* 전화번호 칸: 엑셀이 숫자로 바꿔 앞의 0이 떨어진 것, 띄어 쓴 것(010 0000 0000), 한 칸에 여러 개 적은 것을 모두 읽는다. 첫 번호를 쓰고 나머지는 기타에 남긴다 */
  const tels = v => {
    let t = String(v || '').trim(); if (!t) return [];
    if (/^[1-9]\d{7,9}$/.test(t)) t = '0' + t;
    const found = (t.match(/0\d{1,2}[\s.)-]*\d{3,4}[\s.-]*\d{4}/g) || []).map(x => normPhone(x.replace(/\D/g, '')));
    if (found.length) return [...new Set(found)];
    const d = t.replace(/\D/g, ''); return [d.length >= 7 && d.length <= 11 && !/[^\d\s().-]/.test(t) ? normPhone(d) : normPhone(t.split(/[\s,]/)[0] || '')].filter(Boolean);
  };
  const tel0 = v => tels(v)[0] || '';
  /* 날짜 칸: 뒤에 붙은 시각은 떼고, "2020. 3. 7."처럼 띄어 쓴 것도 읽는다 */
  const date1 = (v, birth) => normDate(String(v || '').trim().replace(/\s+\d{1,2}:\d{2}(:\d{2})?(\s*[AP]M)?$/i, ''), !birth), join = a => a.filter(Boolean).join(' / ');
  const isDate = d => /^\d{4}(-\d{2}(-\d{2})?)?$/.test(d);
  const isWed = wedWord;   // 결혼 칸: 날짜 · 기혼 · 사별 · 이혼은 혼인한(했던) 분, "미혼 · 아니오"는 아니다
  const nameTel = v => { const t = String(v || '').trim(), nm = (t.match(/^[가-힣]{2,5}/) || [''])[0], ph = (t.replace(/^[가-힣\s]*/, '').match(/[\d][\d\s-]{6,}/) || [''])[0]; return { name: nm, tel: tel0(ph), raw: t }; };
  const addrKey = a => String(a || '').replace(/\s/g, '').replace(/(\d+)동(\d+)호?/g, '$1-$2').replace(/(\d)호$/, '$1');   // 같은 집을 다르게 적은 것도 같게 본다(101동 1502호 = 101-1502)
  const riteCol = !!col.x_bap && col.x_bap.some(i => head[i] === nz('집례일'));   // "집례일"은 신급에 따라 세례 · 입교 · 유아세례 · 학습의 날짜다
  const notes = [], visits = [], extraTel = [], stOld = new Map(), roleCol = (col.service || []).filter(i => head[i] === nz('그룹직책'));   // stOld: 그룹직책에 전출 · 소천이 적힌 줄(줄의 id → { s, why })

  /* 이름 뒤의 호칭 · 직분("홍길동자매"): 뗀 이름이 이 명단이나 교적부에 있으면 뗀 이름으로 읽는다 — 같은 사람을 알아보게. 없으면 그대로 두고 알린다 */
  const known = new Set([...rows.slice(1).map(r => cleanName(get(r, 'name')).replace(/\s/g, '')), ...DB.people.map(q => String(q.name || '').replace(/\s/g, ''))]), titled = [];
  const deTitle = n => { const t = titleSplit(n); return t && known.has(t[0]) ? t : null; };
  /* 1) 줄마다 사람 한 명으로 읽는다(아직 가정은 정하지 않는다) */
  const recs = rows.slice(1).map((r, ri) => {
    let name = cleanName(get(r, 'name')); if (!name) return null;
    const tt = deTitle(name); if (tt) name = tt[0]; else if (titleSplit(name)) titled.push(name);
    const p = P0(); p.name = name; p._row = r._n || hi + ri + 2;   // 원본의 줄 번호(미리 보기에서 어느 줄인지 알려 주는 데에만 쓴다)
    ['no', 'rel', 'hanja', 'email', 'dept', 'parish', 'group', 'faith', 'office', 'service', 'job', 'school', 'pos', 'hobby', 'edu', 'guide', 'society', 'training', 'religion', 'statusNote'].forEach(k => { p[k] = get(r, k); });
    ['made', 'statusDate'].forEach(k => { p[k] = date1(get(r, k)); });
    let by = get(r, 'x_by').replace(/\D/g, ''); const bm = get(r, 'x_bm').replace(/\D/g, ''), bd = get(r, 'x_bd').replace(/\D/g, '');
    if (by.length === 2) by = String((+by <= YEAR() % 100 ? 2000 : 1900) + +by);   // 두 자리 생년
    /* 생년과 생일(월 · 일)이 다른 칸에 있는 명단(청년부 출석부 — 2026-12-18): 생일 칸의 "12-25" · "12.25" · "1225" · "5월 6일"에 생년 칸의 해를 붙인다.
       엑셀이 "1/12"를 그해의 날짜(2025-01-12)로 바꿔 둔 것도 월 · 일만 쓴다 — 생년 칸이 있으면 해는 늘 생년 칸의 것 */
    const bRaw = get(r, 'birth'), md = by.length === 4 ? monthDay(bRaw) : null;
    p.birth = md ? normDate(`${by}.${md[0]}.${md[1]}`) || date1(bRaw, true) : bRaw ? date1(bRaw, true) : by ? normDate([by, bm, bd].filter(Boolean).join('.')) : '';
    const bNote = md && md[2] && md[2] !== by && +md[2] < YEAR() - 5 ? `생일 칸에는 ${bRaw}` : '';   // 생일 칸에 다른 해의 생년월일이 적혀 있었다(엑셀이 바꾼 올해 · 지난해 날짜는 알리지 않는다)
    p.sex = normSex(get(r, 'sex')); if (!['남', '여'].includes(p.sex)) p.sex = '';
    const mob = tels(get(r, 'phone')); p.phone = mob[0] || ''; p.jobTel = tel0(get(r, 'jobTel'));
    const lun = get(r, 'lunar'); p.lunar = /음|陰|윤/.test(lun);
    /* 생년월일: 13월 · 오늘보다 뒤 · 음력 31일이면 믿을 수 있는 데까지(해 · 월)만 넣고 적힌 글은 기타에 — 그 가족의 카드 저장이 막히지 않게(19차 발견 611) */
    { const f = isDate(p.birth) ? birthFix(p.birth, p.lunar) : null; if (f && f.bad) { p._bdOdd = bRaw || p.birth; p.birth = f.birth; } }
    /* 교적 상태: "상태" · "교적 상태" 칸이 함께 있어도 칸마다 읽는다(두 칸을 이어 붙인 "소천 소천"은 알아보지 못해 재적이 됐다 — 18차 발견 551). 예전 엑셀의 "별세"는 소천으로. 두 칸이 서로 다르면 재적이 아닌 쪽으로 넣고 미리 보기에 알린다 */
    const role = roleCol.map(i => roleSt(r[i])).find(Boolean); if (role) { stOld.set(p.id, role); p.service = p.service.split(' / ').filter(t => !roleSt(t)).join(' / '); if (role.why) p.statusNote = join([p.statusNote, role.why]); }
    { const vs = [...new Set([...(col.status || []).map(i => stIn(String(r[i] == null ? '' : r[i]).trim())), role ? role.s : ''].filter(v => STATUSES.includes(v)))], out = vs.filter(v => v !== '재적'); p.status = out.length === 1 ? out[0] : vs.length === 1 ? vs[0] : out.length > 1 ? '보관' : '재적'; if (out.length > 1) p.statusNote = join([p.statusNote, `교적 상태 ${out.join(' · ')}(확인 필요)`]);   /* 소천 · 이명처럼 둘 다 재적이 아니면서 서로 다르다: 재적으로 되살리지도, 한쪽으로 정하지도 않고 보관에 둔다(19차 발견 610) */ if (vs.length > 1) p._stOdd = vs.join(' · '); }
    /* 변동일: 달력에 없는 날짜 · 태어나기 전 · 오늘보다 뒤이면 날짜 칸에 넣지 않고 적힌 글 그대로 사유 칸으로 옮긴다 — 카드에서 고칠 수 있게, 그리고 다른 가족의 카드 저장을 막지 않게(18차 발견 554 · 555) */
    { const raw = get(r, 'statusDate'), sd = p.statusDate; if (raw && (!dateOK(sd, true) || goneDateBad(sd, p.birth))) { p.statusDate = ''; p.statusNote = join([p.statusNote, `변동일 ${raw}(확인 필요)`]); p._sdOdd = raw; } }
    /* 세대주 칸이 둘이면(신앙세대주 · 세대주) 신앙세대주를 먼저 본다 — 두 칸을 이어 붙이지 않는다(2026-12-18). 세대주 칸에 이름 대신 표시(○ · Y · 본인)만 있으면 그 줄이 세대주다 */
    const hv = (col.head || []).map(i => String(r[i] || '').trim()).filter(Boolean), flag = hv.some(v => HEAD_FLAG.test(v)), hn = hv.filter(v => !HEAD_FLAG.test(v)).map(cleanName).map(v => (deTitle(v) || [v])[0]);
    const headN = hn[0] || '', self = headRel(p.rel) || (!p.rel && ((!!headN && headN === name) || (flag && !headN))); if (self) p.rel = '세대주';
    const headOther = hn.find(v => v !== headN && v !== name) || '';
    const rite = date1(get(r, 'x_bap')), bap = [rite, get(r, 'x_bapCh'), get(r, 'x_bapBy')].filter(Boolean).join(' ');
    const riteName = riteCol ? (/입교/.test(p.faith) ? '입교' : /유아/.test(p.faith) ? '유아세례' : /학습/.test(p.faith) ? '학습' : '세례') : '세례';
    p.career = get(r, 'career');   // 수상경력
    /* 집례일은 그 신급의 날짜다 → 신급 칸에 "세례(1980)"처럼 연도로 적는다. 신급이 비었거나 다른 신급의 날짜이거나 교회 · 집례자가 함께 적혀 있으면 기타 칸에도 남긴다.
       전 교회 · 등록 구분 · "신앙경력" 칸은 카드에 자리가 없으므로 기타 칸으로 */
    p.faith = normFaith(p.faith); const fits = !!rite && !!p.faith && faithKind(p.faith) === riteName, clashY = fits && !!faithYear(p.faith) && faithYear(p.faith) !== String(rite).slice(0, 4); if (fits) p.faith = withYear(p.faith, rite);
    const faithNote = [get(r, 'x_faith'), get(r, 'x_regKind') && get(r, 'x_regKind') + ' 등록', get(r, 'x_prev') && '전 교회 ' + get(r, 'x_prev'), bap && (!fits || clashY || get(r, 'x_bapCh') || get(r, 'x_bapBy')) && riteName + ' ' + bap];
    const dad = nameTel(get(r, 'x_dad')), mom = nameTel(get(r, 'x_mom')), sp = { name: cleanName(get(r, 'x_sp')), tel: tel0(get(r, 'x_spTel')), office: get(r, 'x_spOffice'), kind: get(r, 'x_spKind') };
    if (tt && !p.office && /목사|전도사|강도사|장로|권사|집사/.test(tt[1])) p.office = tt[1];
    p.note = join([get(r, 'note'), tt && `명단에는 ${cleanName(get(r, 'name'))}(으)로 적힘`, /윤/.test(lun) && '윤달', mob.length > 1 && '다른 번호 ' + mob.slice(1).join(', '), get(r, 'x_married') && '결혼: ' + get(r, 'x_married'), get(r, 'x_guard') && '보호자 ' + tel0(get(r, 'x_guard')), get(r, 'x_fam') && '가족관계: ' + get(r, 'x_fam'), headOther && '세대주 칸 ' + headOther, bNote, p._bdOdd && `생년월일 ${p._bdOdd}(확인 필요)`, ...faithNote]);
    { const pr = prayOf(p.note); if (pr.pray) { p.pray = pr.pray; p.note = pr.note; } }   // 기타에 "기도제목: …"이 있으면 기도제목 칸으로
    if (mob.length > 1) extraTel.push(name);
    if (saidSingle(p) || (get(r, 'x_married') && /미\s*혼|비혼|독신/.test(get(r, 'x_married')))) p._single = true;   // 오래된 명단에서도 분가를 정할 때까지만 쓴다(734)
    if (isWed(get(r, 'x_married')) || (sp.name && !tooYoung(p) /* 어린 자녀의 배우자 칸은 잘못 적힌 것일 수 있다(735) */)) p._wed = true;   // 혼인한(했던) 분 — 카드로는 따로 한 가정(463)
    if (bNote) p._bNote = bNote;   // 오래된 명단에서도 남긴다(생년월일이 두 칸에서 엇갈림)
    const address = get(r, 'address');
    return { p, ri, headN: self ? name : headN, self, fam: famList(get(r, 'x_fam')), age: +get(r, 'x_age').replace(/\D/g, '') || 0, address, addrK: addrKey(address), tel: tel0(get(r, 'tel')), housing: get(r, 'housing'), dad, mom, sp, wed: isWed(get(r, 'x_married')), need: !p.dept && !isNon(p), visit: date1(get(r, 'x_visit')) };
  }).filter(Boolean);

  /* 2) 한 가정으로 묶기.
     - "본인" 줄이 세대주다. 이름이 같아도 생년월일이 다르면 다른 세대주(다른 가정)로 본다.
     - 가족 줄은 세대주 이름으로 찾아간다. 그 이름의 세대주가 한 명이면 주소 표기가 달라도 그 가정, 여럿이면 주소가 같은 쪽.
     - 세대주 칸이 빈 줄은 주소가 같은 가정으로. 서로 배우자로 적힌 두 세대주는 한 가정으로 합친다.
     - 한 엑셀 안에 같은 사람이 두 줄 있으면(이름이 같고 생년월일이 어긋나지 않음) 한 사람으로 합친다. */
  let merged = 0, wed2 = 0;
  const bOK = (x, y) => !x || !y || x.startsWith(y) || y.startsWith(x);
  const okv = (x, y) => !x || !y || x === y;   // 서로 어긋나지 않는다(한쪽이 비었거나 같다)
  /* 같은 세대주가 두 줄로 적힌 것인가: 이름 + 생년월일(일까지)이 같으면 같은 사람. 그렇지 않으면 생년월일 · 주소 · 전화가 하나도 어긋나지 않고, 주소나 전화가 실제로 같아야 한다.
     (한 파일 안에서 주소나 전화가 다르면 다른 사람으로 둔다 — 잘못 합치면 한 사람이 조용히 사라지고, 따로 두면 눈에 보여서 고칠 수 있다) */
  const apartHome = (a, b) => !!a.addrK && !!b.addrK && a.addrK !== b.addrK && ((!!a.p.phone && !!b.p.phone && a.p.phone !== b.p.phone) || (!!a.sp.name && !!b.sp.name && a.sp.name !== b.sp.name));   // 주소가 다르고 전화나 배우자도 다르다 → 다른 집의 동명 세대주
  const samePerson = (a, b) => a.p.name === b.p.name && okv(a.p.sex, b.p.sex) && ((a.p.birth.length === 10 && a.p.birth === b.p.birth && !apartHome(a, b)) || (bOK(a.p.birth, b.p.birth) && okv(a.addrK, b.addrK) && okv(a.p.phone, b.p.phone) && ((!!a.addrK && a.addrK === b.addrK) || (!!a.p.phone && a.p.phone === b.p.phone))));
  const absorb = (t, o) => {   // 같은 사람의 두 번째 줄: 빈 칸만 채운다(휴대폰이 서로 다르면 둘째 번호는 기타에 적어 둔다)
    if (o.p.phone && t.p.phone && o.p.phone !== t.p.phone && !t.p.note.includes(o.p.phone)) t.p.note = join([t.p.note, `다른 번호 ${o.p.phone}`]);
    for (const k in o.p) { if (['id', 'hid', 'ord', 'status', 'lunar', 'rel', 'note'].includes(k)) continue; if (o.p[k] && !t.p[k]) t.p[k] = o.p[k]; }
    if (o.p.birth.length > t.p.birth.length && bOK(o.p.birth, t.p.birth)) t.p.birth = o.p.birth;
    t.p.lunar = t.p.lunar || o.p.lunar; if (!t.p.rel) t.p.rel = o.p.rel;
    o.p.note.split(' / ').filter(Boolean).forEach(x => { if (!t.p.note.split(' / ').includes(x)) t.p.note = join([t.p.note, x]); });
    ['address', 'addrK', 'tel', 'housing', 'visit'].forEach(k => { if (!t[k]) t[k] = o[k]; }); t.vs = [...new Set([...(t.vs || [t.visit]), ...(o.vs || [o.visit])].filter(Boolean))];   // 최근 심방일이 줄마다 다르면 모두 남긴다(11차 발견 257)
    ['dad', 'mom'].forEach(k => { if (!t[k].raw) t[k] = o[k]; }); if (!t.sp.name) t.sp = o.sp; t.wed = t.wed || o.wed; t.need = t.need && o.need; merged++;
  };
  const groups = [], heads = new Map(), unsure = [], lost = [];
  const mk = rec => { const g = { m: [rec], head: null, missing: '' }; groups.push(g); return g; };
  const into = (g, rec) => { const d = g.m.find(x => x !== g.head && x !== rec && x.p.name === rec.p.name && bOK(x.p.birth, rec.p.birth) && okv(x.p.rel, rec.p.rel) && okv(x.p.sex, rec.p.sex)); if (d) absorb(d, rec); else g.m.push(rec); };   // 세대주와 이름이 같은 가족 줄(아들 · 딸 …)은 다른 사람이다
  /* 그 세대주 이름으로 적힌 배우자 줄이 둘(서로 다른 이름)이면 같은 이름의 세대주가 두 사람이다 — 전화나 주소가 빠져 있어도 한 사람으로 합치지 않는다(8차 발견 99) */
  const spN = new Map(); recs.forEach(x => { if (!x.self && x.headN && REL_SPOUSE.includes(x.p.rel)) { if (!spN.has(x.headN)) spN.set(x.headN, new Set()); spN.get(x.headN).add(x.p.name); } }); const twoHomes = n => (spN.get(n) || new Set()).size >= 2;
  /* 세대주 칸이 빈 배우자 줄이 한 주소에 둘 이상(서로 다른 이름)이면 그 주소에 세대주가 여럿이다 — 이름 · 생년월일 · 주소가 같아도 전화가 다른 세대주를 한 사람으로 합치지 않는다(10차 발견 201) */
  const spA = new Map(); recs.forEach(x => { if (!x.self && !x.headN && REL_SPOUSE.includes(x.p.rel) && x.addrK) { if (!spA.has(x.addrK)) spA.set(x.addrK, new Set()); spA.get(x.addrK).add(x.p.name); } }); const crowded = rec => !!rec.addrK && (spA.get(rec.addrK) || new Set()).size >= 2;
  recs.filter(x => x.self).forEach(rec => {
    if (twoHomes(rec.p.name)) rec.p._apart = true;
    const list = heads.get(rec.p.name) || [], d = twoHomes(rec.p.name) ? null : list.find(g => samePerson(g.head, rec) && !(crowded(rec) && !(rec.p.phone && rec.p.phone === g.head.p.phone)));
    if (!d && crowded(rec) && list.some(g => samePerson(g.head, rec))) rec.p._apart = true;
    /* 교적부에 이름 · 생년월일이 맞는 세대주(배우자) 카드가 둘 이상이면, 메모 · 심방일 · 전화가 다른 두 줄을 한 사람으로 묶지 않는다 — 한 줄의 메모로 다른 줄의 집까지 정하지 않게(14차 발견 355) */
    const dbMany = () => DB.people.filter(q => q.name.replace(/\s/g, '') === rec.p.name.replace(/\s/g, '') && (q.rel === '세대주' || REL_SPOUSE.includes(q.rel)) && bOK(q.birth, rec.p.birth)).length >= 2,
      differ = o => (o.p.note || '') !== (rec.p.note || '') || (o.visit || '') !== (rec.visit || '') || (o.tel || '') !== (rec.tel || '') || (o.p.phone || '') !== (rec.p.phone || '');
    if (d && !(differ(d.head) && dbMany())) return absorb(d.head, rec);
    const g = mk(rec); g.head = rec; list.push(g); heads.set(rec.p.name, list);
  });
  const orphan = new Map();   // 세대주가 명단에 없는 가족: 세대주 이름(+ 주소)으로 묶는다
  recs.filter(x => !x.self && x.headN).forEach(rec => {
    const list = heads.get(rec.headN) || [];
    if (list.length === 1) return into(list[0], rec);
    if (list.length > 1) {
      const hit = list.filter(g => g.m.some(x => x.addrK && x.addrK === rec.addrK)); if (hit.length === 1) return into(hit[0], rec);
      /* 가릴 수 없다 → 어느 가정에도 넣지 않고 한 줄씩 따로 둔다. 같은 처지의 줄끼리도 묶지 않는다 — 이름이 같은 두 세대주의 배우자 둘이 "세대주 없는 한 집"이 되지 않게(9차 발견 141).
         그 줄에 적힌 최근 심방일로 심방 기록을 만들지 않는다(어느 가정의 것인지 모른다). 미리 보기에서 어느 세대주의 가족인지 고른다(기본은 보류) */
      unsure.push(`${rec.p.name}(세대주 ${rec.headN})`); const n = mk(rec); n.unsure = rec.headN; n.cands = list; return;
    }
    const og = orphan.get(rec.headN) || [], g = og.find(x => !rec.addrK || x.m.every(y => !y.addrK || y.addrK === rec.addrK));
    if (g) return into(g, rec);
    const n = mk(rec); n.missing = rec.headN; og.push(n); orphan.set(rec.headN, og);
  });
  recs.filter(x => !x.self && !x.headN).forEach(rec => {
    const hit = rec.addrK.length >= 8 ? groups.filter(g => !g.cands && (g.head || g.missing) && g.m.some(x => x.addrK === rec.addrK)) : [];   // 후보는 세대주가 있는 가정뿐 — 가정을 정하지 못한 줄 · 세대주 칸이 빈 줄끼리는 서로의 후보가 되지 않는다(10차 발견 200)
    if (hit.length === 1) return into(hit[0], rec);
    if (hit.length > 1) { unsure.push(`${rec.p.name}(세대주 칸이 비어 있음)`); const n = mk(rec); n.cands = hit; n.unsure = ''; return; }
    mk(rec);
  });
  groups.forEach(g => {   // 서로를 배우자로 적은 두 세대주(각자 "본인")
    if (g.gone || !g.head || !g.head.sp.name) return;
    const c = (heads.get(g.head.sp.name) || []).filter(o => o !== g && !o.gone && (o.head.sp.name === g.head.p.name || (!!o.head.addrK && o.head.addrK === g.head.addrK)));
    if (c.length !== 1) return;
    const sp = c[0].head; sp.p.rel = '배우자'; c[0].m.forEach(x => into(g, x)); c[0].gone = true; wed2++;
    const i = g.m.indexOf(sp); if (i > 1) { g.m.splice(i, 1); g.m.splice(1, 0, sp); }   // 배우자는 세대주 바로 다음 줄에
  });
  /* 가족관계(나이,전체) 칸("처(60) 자(25)")으로 맞춰 본다 — 가정을 새로 묶거나 합치지는 않는다(불충분한 근거로 합치지 않는다).
     - 관계 칸이 빈 가족: 그 칸의 관계 하나와만 맞으면(성별 · 나이) 그 관계를 적는다
     - 그 칸에 적혔는데 그 가정에 없는 가족은 미리 보기에 알린다(다른 가정으로 갔거나 명단에 줄이 없다) */
  const famMiss = [];
  groups.filter(g => !g.gone && g.head && g.head.fam.length).forEach(g => {
    const hd = g.head, me = hd.fam.find(t => t.rel === '본인'), hy = +String(hd.p.birth).slice(0, 4), ha = hd.age || (me ? me.age : 0), E = hy && ha ? hy + ha : 0;   // 엑셀을 만든 해(쯤): 세대주의 출생 연도 + 그 줄의 나이
    const ageOK = (x, t) => { const y = +String(x.p.birth).slice(0, 4); return !E || !y || Math.abs(E - y - t.age) <= 1; };
    const left = hd.fam.filter(t => t.rel !== '본인'), take = t => left.splice(left.indexOf(t), 1);
    g.m.filter(x => x !== hd && x.p.rel).forEach(x => { const t = left.find(t => famKind(t.rel) === famKind(x.p.rel) && ageOK(x, t)) || left.find(t => famKind(t.rel) === famKind(x.p.rel)); if (t) take(t); });
    g.m.filter(x => x !== hd && !x.p.rel).forEach(x => { const c = left.filter(t => ageOK(x, t) && (!x.p.sex || !famSex(t.rel) || famSex(t.rel) === x.p.sex)); if (c.length === 1 && E && x.p.birth) { x.p.rel = c[0].rel; take(c[0]); } });
    if (left.length) famMiss.push(`${hd.p.name} 가정의 ${left.map(t => `${t.rel}(${t.age})`).join(' · ')}`);
  });
  const houses = [], people = [], sheetNames = new Set(recs.map(x => x.p.name)), extra = [], found = [];
  groups.filter(g => !g.gone).forEach(g => {
    const first = k => (g.m.find(x => x[k]) || {})[k] || '', h = newHouse({ address: (g.head && g.head.address) || first('address'), tel: first('tel'), housing: first('housing') }); houses.push(h); g.h = h;
    h._rows = [g.head, ...g.m.filter(x => x !== g.head)].filter(Boolean).map(x => ({ id: x.p.id, a: x.address || '', t: x.tel || '', hs: x.housing || '' }));   // 어느 줄이 주소 · 집전화를 주었는지(그 줄을 보류하면 다시 정한다 — 12차 발견 272)
    g.m.forEach((x, i) => {
      x.p.hid = h.id; x.p.ord = i; people.push(x.p); extra.push(Object.assign(x, { h }));
      if (g.cands) { if (isDate(x.visit)) x.p._vis = x.visit; return; }   // 어느 가정인지 모르는 줄: 심방 기록은 가정을 고른 뒤에
      (x.vs || [x.visit]).forEach(d => { if (!isDate(d)) return; const o = visits.find(v => v.hid === h.id && v.date === d); if (o) { if (!o._src.includes(x.p.id)) o._src.push(x.p.id); return; } visits.push({ id: uid(), hid: h.id, date: d, by: '', bible: '', hymn: '', text: '예전 명단에 적힌 최근 심방일', pray: '', _src: [x.p.id] }); });   // _src: 이 심방일이 적힌 줄들(모두 보류하면 넣지 않는다 — 12차 발견 271)
    });
    if (g.cands) { const w = g.unsure ? `세대주 ${g.unsure}(같은 이름의 세대주가 여럿 — 어느 가정인지 확인 필요)` : '세대주 칸이 비어 있음(주소가 같은 가정이 여럿 — 어느 가정인지 확인 필요)'; g.m[0].p.note = join([g.m[0].p.note, w]); g.m[0].p._warn = w; }
    if (g.missing) {   // 세대주가 이 명단에는 없다: 교적부에 이미 있는 분이면(이름이 같고 주소가 어긋나지 않는 한 사람) 그 가정에 넣는다
      const ak = addrKey(h.address), cand = DB.people.filter(q => q.name === g.missing && !isNon(q)), at = q => addrKey((DB.houses.find(x => x.id === q.hid) || {}).address);
      const hit = ak ? cand.filter(q => at(q) === ak) : [], one = hit.length === 1 ? hit[0] : (cand.length === 1 && okv(at(cand[0]), ak) ? cand[0] : null);
      if (one) { h._to = one.hid; h._head = one.id; /* 그분이 누구인지도 넘긴다 — 본인 줄이 없어도 가족의 관계를 그 집 세대주 기준으로 바꿔 적게 */ found.push(g.missing); } else { const w = `세대주 ${g.missing}(명단에 없음)`; g.m[0].p.note = join([g.m[0].p.note, w]); g.m[0].p._warn = w; lost.push(g.missing); }
    }
  });
  /* 가릴 수 없는 줄의 후보 가정(미리 보기에서 고른다): 세대주의 생년월일 · 전화 끝자리 · 배우자 · 주소로 가려 적는다 */
  { const lab = c => { const hd = c.head ? c.head.p : c.m[0].p, sp = c.m.find(x => REL_SPOUSE.includes(x.p.rel)), ph = (hd.phone || '').replace(/\D/g, '').slice(-4); return [hd._row && `${hd._row}행`, ph && `끝 ${ph}`, /^\d{4}/.test(hd.birth || '') ? hd.birth.slice(0, 4) + '년생' : '', sp && `배우자 ${sp.p.name}`, (c.h && c.h.address) || ''].filter(Boolean).join(' · ') || `${hd.name} 가정`; };   // 짧게 — 세대주 이름은 위에 있다(15차 발견 414)   // 후보마다 명단의 줄 번호도 보인다 — 이름 · 생년월일이 같은 세대주를 가릴 수 있게(10차 발견 199)
    groups.filter(g => !g.gone && g.cands).forEach(g => { g.m[0].p._amb = g.cands.filter(c => !c.gone && c.h).map(c => ({ hid: c.h.id, label: lab(c) })); }); }
  /* 배우자 · 부 · 모 칸: 가족으로 이미 있으면 빈 연락처 · 직분만 채우고, 명단에 따로 줄이 없는 사람은 가족사항 줄로 만든다(교인인지 모르면 비교인) */
  let made = 0;
  extra.forEach(({ p, h, dad, mom, sp }) => {
    const fam = () => people.filter(q => q.hid === h.id), who = n => fam().find(q => q.name === n);
    /* 배우자 · 부 · 모 칸은 그 줄의 사람 기준이다. 가족사항의 관계는 세대주 기준이라 — 세대주 줄이면 그대로, 아들 · 딸 줄의 배우자는 며느리 · 사위로 만들고,
       그 밖(아들 · 딸 줄의 부 · 모, 손주 줄 …)은 누구인지 정할 수 없어 카드를 만들지 않고 그 줄의 기타에 적는다(12차 발견 274). 만든 카드에는 어느 줄에서 왔는지 남긴다(그 줄을 보류하면 함께 미룬다 — 273) */
    const asRel = rel => (p.rel === '세대주' || !p.rel ? rel : rel === '배우자' && isKid(p.rel) ? (p.sex === '남' || kidSex(p.rel) === '남' ? '며느리' : p.sex === '여' || kidSex(p.rel) === '여' ? '사위' : '') : '');
    const addFam = (o, rel, sex, member) => { const r2 = asRel(rel); if (!r2) { p.note = join([p.note, `${rel}: ${[o.name, o.tel].filter(Boolean).join(' ')}`]); return; } const q = P0(); Object.assign(q, { hid: h.id, ord: fam().length, name: o.name, rel: r2, sex, phone: o.tel || '', office: o.office || '', status: member ? '재적' : '비교인', dept: member ? '장년부' : '', note: '예전 명단의 ' + rel + ' 칸에서 옴' + (r2 !== rel ? `(${p.name}의 ${rel})` : ''), _fromRow: p.id, _spOf: rel === '배우자' ? p.id : '' }); people.push(q); made++; };   // _spOf: 누구의 배우자인지(그 줄의 사람) — 넣은 뒤 그분의 카드 id로 남긴다(14차 발견 363)
    /* 가족으로 이미 따로 줄이 있는 분: 빈 연락처 · 직분을 지금 채우지 않고 "어느 줄에서 온 값인지"와 함께 적어 둔다 — 그 줄(아들 줄 …)을 보류하면 이 값도 들어가지 않는다(13차 발견 314) */
    const fill = (q, o) => { if (o.tel || o.office) (q._fills = q._fills || []).push({ from: p.id, tel: o.tel || '', office: o.office || '' }); };
    /* 며느리 · 사위 줄이 따로 있어도, 어느 아들(딸)의 배우자 칸에 적힌 이름인지는 남긴다(21차 발견 710). 두 아들의 칸에 같은 이름이면 정하지 않는다 */
    if (sp.name && isKid(p.rel) && !tooYoung(p)) { const c = fam().filter(q => q.name === sp.name && /^(며느리|사위)$/.test(q.rel)); if (c.length === 1 && !c[0]._fromRow) { if (c[0]._spOf && c[0]._spOf !== p.id) { c[0]._spOf = ''; c[0]._spNo = 1; } else if (!c[0]._spNo) c[0]._spOf = p.id; } }
    if (lite) return;   // 오래된 명단: 배우자 · 부 · 모 칸의 사람은 넣지 않는다(소속을 정할 때 혼인 여부로만 쓴다)
    /* 다른 줄의 배우자 칸으로 이미 만든 같은 이름의 사람은 그 줄의 배우자다 — 전화가 다르거나 다른 사람의 배우자이면 따로 만든다(형제의 배우자 이름이 같을 때 전화 · 직분이 한 장에 섞이지 않게 — 14차 발견 362) */
    if (sp.name) { const q0 = who(sp.name), q = q0 && q0._fromRow && q0._fromRow !== p.id && (q0._spOf || (sp.tel && q0.phone && sp.tel !== q0.phone)) ? null : q0; if (q) fill(q, sp); else if (sheetNames.has(sp.name)) p.note = join([p.note, '배우자 ' + [sp.name, sp.tel].filter(Boolean).join(' ')]); else addFam(sp, '배우자', p.sex === '남' ? '여' : p.sex === '여' ? '남' : '', /교인|등록|재적/.test(sp.kind) && !/비|불신|타|미/.test(sp.kind)); }
    [[dad, '부', '남'], [mom, '모', '여']].forEach(([o, rel, sex]) => {
      if (!o.raw) return;
      const q = o.name && who(o.name); if (q) return fill(q, o);
      if (o.name && !sheetNames.has(o.name)) addFam(o, rel, sex, false);
      else p.note = join([p.note, rel + ': ' + [o.name, o.tel || (o.name ? '' : o.raw)].filter(Boolean).join(' ')]);
    });
  });
  /* 소속이 비어 있는 사람: 생년월일이 있으면 지금 나이로 정한다(만 19~39세 미혼은 청년부 — 집사 이상이거나, 배우자 · 결혼 칸이 적혀 있거나, 가족에 배우자 · 자녀가 있으면 장년부).
     예전 명단의 그룹은 몇 해 전 것이라, 지금 소속과 맞지 않으면 목장 · 셀로 쓰지 않고 "기타"에 옮겨 적는다. 생년월일이 없으면 그룹 이름으로 짐작한다 */
  let aged = 0, moved = 0;
  extra.forEach(({ p, sp, need, wed }) => {
    if (need) {
      const byAge = guessDept(p, people.filter(q => q.hid === p.hid), !!sp.name || wed);
      if (byAge) {
        p.dept = byAge; aged++;
        const old = [p.parish, p.group].filter(v => v && (deptOfGroup(v) || ADULT) !== byAge);
        if (old.length) { ['parish', 'group'].forEach(k => { if (old.includes(p[k])) p[k] = ''; }); p.note = join([p.note, '예전 그룹: ' + old.join(' ')]); moved++; }
      } else p.dept = deptOfGroup(p.group) || deptOfGroup(p.parish);
    }
    schoolUnit(p);
  });
  /* 부모 집의 "아들" 줄과 자기 집의 "세대주" 줄로 두 번 적힌 분: 자기 집에서 혼인한 분으로 읽혔으면 부모 집의 줄도 장년부 — 한 파일에 함께 있든 두 파일로 나뉘든 같게(19차 의견 · 463) */
  extra.forEach(({ p, need }) => { if (need && p.dept === '청년부' && p.birth.length === 10 && isKid(p.rel) && extra.some(o => o.need && o.p !== p && !isKid(o.p.rel) /* 두 집에 저마다 아들로 적힌 동명이인은 서로의 소속에 쓰지 않는다(20차 발견 673) */ && o.p.dept === ADULT && o.p.name === p.name && o.p.birth === p.birth && !!o.p.lunar === !!p.lunar && okv(o.p.sex, p.sex))) p.dept = ADULT; });
  if (aged) notes.push(`소속 칸이 비어 있던 ${aged}명은 지금 나이로 소속을 정했습니다(만 19~39세 미혼은 청년부. 집사 이상이거나 배우자 · 자녀가 있으면 장년부). 나이와 다른 분은 카드에서 소속을 고쳐 주세요.`);
  if (moved) notes.push(`그 가운데 ${moved}명은 예전 그룹이 지금 소속과 맞지 않아 목장 · 셀로 쓰지 않고 기타 칸에 "예전 그룹: …"으로 적어 두었습니다.`);
  if (merged) notes.push(`같은 사람으로 보이는 줄 ${merged}개는 한 사람으로 합쳤습니다(이름이 같고 생년월일이 어긋나지 않으며, 주소나 전화가 같거나 한 가족인 줄).`);
  if (wed2) notes.push(`서로를 배우자로 적은 세대주 ${wed2}쌍은 한 가정으로 합쳤습니다(먼저 나온 분이 세대주).`);
  if (unsure.length) notes.push(`어느 가정인지 가릴 수 없는 사람 ${unsure.length}명: ${unsure.slice(0, 12).join(', ')}${unsure.length > 12 ? ' …' : ''} — 이름이 같은 세대주가 여럿이거나 세대주 칸이 비어 있습니다. 아래 "어느 세대주의 가족인지"에서 골라 주세요(고르지 않으면 이번에는 넣지 않습니다).`);
  if (found.length) notes.push(`세대주로 적힌 ${[...new Set(found)].slice(0, 12).join(', ')}${new Set(found).size > 12 ? ' …' : ''} 님은 이 명단에는 줄이 없지만 교적부에 이미 있어, 가족을 그 가정에 넣습니다.`);
  if (lost.length) notes.push(`세대주로 적힌 ${[...new Set(lost)].slice(0, 12).join(', ')}${new Set(lost).size > 12 ? ' …' : ''} 님은 명단에 줄이 없습니다. 그 가족의 기타 칸에 "세대주 …(명단에 없음)"으로 적어 두었습니다.`);
  if (extraTel.length) notes.push(`휴대폰 칸에 번호가 여러 개인 ${extraTel.length}명은 첫 번호를 쓰고 나머지는 기타 칸에 "다른 번호 …"로 적었습니다.`);
  const odd = people.filter(q => (q.birth && !isDate(q.birth)) || (q.phone && !/^[\d-]+$/.test(q.phone))), oddB = people.filter(q => q.birth && !isDate(q.birth));
  if (odd.length) notes.push(`생년월일이나 휴대폰을 알아보지 못해 적힌 그대로 둔 사람 ${odd.length}명: ${odd.slice(0, 12).map(q => q.name).join(', ')}${odd.length > 12 ? ' …' : ''}`);
  const chk = [];   // 오래된 명단에서도 알릴 것(생년월일 · 교적 상태가 어긋난 분)
  { const a = people.filter(q => q._sdOdd), b = people.filter(q => q._stOdd), c = people.filter(q => q._bdOdd), nm = L => L.slice(0, 12).map(q => q.name).join(', ') + (L.length > 12 ? ' …' : '');
    if (c.length) chk.push(`생년월일이 달력에 없거나 오늘보다 뒤이거나 음력 31일인 ${c.length}명: ${nm(c)} — 믿을 수 있는 데까지(해 · 월)만 넣고 적힌 글은 기타 칸에 "생년월일 …(확인 필요)"로 옮겼습니다`);
    if (a.length) notes.push(`변동일이 달력에 없거나 생년월일보다 앞서거나 오늘보다 뒤인 ${a.length}명: ${nm(a)} — 날짜 칸에는 넣지 않고 적힌 그대로 사유 칸에 "변동일 …(확인 필요)"로 옮겼습니다`);
    { const b2 = b.filter(q => q.status === '보관' && !/보관/.test(q._stOdd)), b1 = b.filter(q => !b2.includes(q));
      if (b1.length) chk.push(`교적 상태 칸이 서로 다르게 적힌 ${b1.length}명: ${nm(b1)} — 재적이 아닌 쪽으로 넣었습니다. 가져온 뒤 카드에서 확인해 주세요`);
      if (b2.length) chk.push(`교적 상태가 두 칸에 서로 다르게 적힌 ${b2.length}명: ${b2.slice(0, 12).map(q => `${q.name}(${q._stOdd})`).join(', ')}${b2.length > 12 ? ' …' : ''} — 어느 쪽인지 정하지 않고 "보관"에 두었습니다. 카드에서 맞는 상태로 바꿔 주세요`); }
    notes.push(...chk);
    people.forEach(q => { if (q._bdOdd) q._bNote = [q._bNote, `생년월일 ${q._bdOdd}(확인 필요)`].filter(Boolean).join(' / '); if (q._stOdd && q.status === '보관') q._bNote = [q._bNote, `교적 상태 ${q._stOdd}(확인 필요)`].filter(Boolean).join(' / '); delete q._sdOdd; delete q._stOdd; delete q._bdOdd; }); }
  headFirst(people);
  if (made) notes.push(`배우자 · 부 · 모 칸에만 있는 ${made}명은 가족사항 줄로 만들었습니다(교인인지 알 수 없으면 "비교인"). 교인이면 그분 카드에서 상태를 "재적"으로 바꿔 주세요.`);
  if (unknown.length) notes.push(`알아보지 못해 가져오지 않는 칸: ${unknown.join(', ')}`);
  if (!col.head) notes.push('세대주 칸이 없어, 주소가 같은 사람끼리만 한 가정으로 묶었습니다.');
  if (lite) {
    const KEEP = ['id', 'hid', 'ord', 'name', 'sex', 'birth', 'lunar', 'office', 'rel', 'dept', 'status', '_spOf'];   // _spOf: 이 파일 안에서 누구의 배우자인지(가져온 뒤에는 지운다 — 22차 발견 734)
    people.forEach(p => { const ph = p.phone, keepNote = [p._warn, p._bNote].filter(Boolean).join(' / ');   // 원본의 기타는 모두 뺀다. 프로그램이 만든 확인 안내만 남긴다
       Object.keys(p).forEach(k => { if (!KEEP.includes(k) && typeof p[k] === 'string') p[k] = ''; }); p.note = keepNote; if (keepNote) p._warn = keepNote; if (ph) p._ph = ph; });   // _warn도 되살린다 — 가정을 고르면 그 안내를 지울 수 있게(12차 발견 279)
    houses.forEach(h => { if (h.address) h._addr = h.address; h.address = ''; h.tel = ''; h.housing = ''; });
    const keepN = notes.filter(n => n.startsWith('소속 칸이 비어 있던'));   // 나이로 소속을 정했다는 알림은 오래된 명단에서도 남긴다(청년부 출석부처럼 소속 칸이 없는 명단)
    visits.length = 0; notes.length = 0; notes.push(...keepN, ...chk);
    if (oddB.length) notes.push(`생년월일을 알아보지 못해 적힌 그대로 둔 사람 ${oddB.length}명: ${oddB.slice(0, 12).map(q => q.name).join(', ')}${oddB.length > 12 ? ' …' : ''} — 생년 칸이 없거나 날짜 꼴이 아닙니다`);   // 오래된 명단에서도 알린다
    { const gone = people.filter(q => q.status !== '재적'), by = {}; gone.forEach(q => { by[q.status] = (by[q.status] || 0) + 1; });
      notes.push(`이름 · 성별 · 생년월일(음양) · 직분 · 세대주 · 가족관계 · 교적 상태만 가져옵니다${gone.length ? `(재적이 아닌 분 ${Object.keys(by).map(k => `${k} ${by[k]}명`).join(' · ')}: ${gone.slice(0, 12).map(q => `${q.name}(${q.status})`).join(', ')}${gone.length > 12 ? ' …' : ''})` : ''}. 변동일 · 사유 · 전화 · 주소 · 그룹 · 신급 · 메모 · 심방일은 넣지 않습니다(전화 · 주소는 이미 있는 분을 알아보는 데에만 씁니다).`); }   // 고르는 곳의 설명과 같은 말 + 누가 재적이 아닌지(17차 발견 492의 남은 부분)
    if (unsure.length) notes.push(`어느 가정인지 가릴 수 없는 사람: ${unsure.slice(0, 10).join(', ')}${unsure.length > 10 ? ` 등 ${unsure.length}명` : ''} — 아래에서 어느 세대주의 가족인지 골라 주세요(고르지 않으면 이번에는 넣지 않습니다).`);
  }
  if (famMiss.length) notes.push(`가족관계 칸에는 적혀 있는데 그 가정에 없는 가족: ${famMiss.slice(0, 8).join(', ')}${famMiss.length > 8 ? ` 등 ${famMiss.length}가정` : ''} — 다른 가정으로 들어갔거나 명단에 줄이 없습니다. 가져온 뒤 카드에서 확인해 주세요(합치지는 않습니다).`);
  if (titled.length) notes.push(`이름에 호칭이 붙은 것 같은 줄: ${titled.slice(0, 10).join(', ')}${titled.length > 10 ? ` 등 ${titled.length}명` : ''} — 이름 칸을 확인해 주세요(같은 이름의 분이 없어 그대로 둡니다)`);
  people.forEach(p => { if (p._amb) p._ambNote = p._warn || ''; delete p._warn; delete p._bNote; });
  return lite ? { houses, people, visits, notes, stOld, lite: true, rows: recs.length } : { houses, people, visits, notes, stOld, rows: recs.length };   // lite: 오래된 명단(이미 있는 카드의 상태를 바꾸지 않는다)
}
const csvOf = aoa => aoa.map(r => r.map(c => { let s = String(c == null ? '' : c); if (/^[=+@]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\r\n');
async function saveSheet(name, aoa) {
  try {
    const X = await loadXLSX(), ws = X.utils.aoa_to_sheet(aoa), wb = X.utils.book_new();
    ws['!cols'] = aoa[0].map((h, i) => ({ wch: Math.min(44, Math.max(String(h).length * 2 + 2, ...aoa.slice(1, 300).map(r => [...String(r[i] == null ? '' : r[i])].reduce((n, c) => n + (c.charCodeAt(0) > 255 ? 2 : 1), 0) + 2))) }));
    X.utils.book_append_sheet(wb, ws, '명단');
    download(name + '.xlsx', new Blob([X.write(wb, { bookType: 'xlsx', type: 'array' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    toast('엑셀 파일로 받았습니다.');
  } catch (e) { download(name + '.csv', '\ufeff' + csvOf(aoa), 'text/csv'); toast('엑셀 도구를 불러오지 못해 CSV 파일로 받았습니다. 엑셀에서 그대로 열립니다.'); }
}

/* ---------- 가정 합치기 도우미 ---------- */
function mergeCands() {
  const out = [], seen = new Set(), grown = new Map(), na = a => String(a || '').replace(/\s+/g, '');
  DB.people.forEach(p => { const a = ageOf(p.birth); if (a !== '' && a < 20) return; if (!grown.has(p.name)) grown.set(p.name, new Set()); grown.get(p.name).add(p.hid); });
  const apart = (a, b) => famOf(a).some(p => (p.links || []).includes('xh~' + b)) || famOf(b).some(p => (p.links || []).includes('xh~' + a));   // 사람이 "다른 가정"으로 정한 두 집은 다시 권하지 않는다
  /* 분가한 자녀의 가정과 부모의 가정은 주소가 같아도 합치라고 권하지 않는다(463) */
  const Gk = kinGraph(), grownKid = (a, b) => famOf(a).some(q => (q.rel === '세대주' || REL_SPOUSE.includes(q.rel)) && [...(Gk.par.get(q.id) || [])].some(id => { const u = Gk.P.get(id); return u && u.hid === b; }));
  const push = (from, to, why) => { const k = from + '>' + to; if (from === to || seen.has(k) || seen.has(to + '>' + from) || apart(from, to) || grownKid(from, to) || grownKid(to, from)) return; seen.add(k); out.push({ from, to, why }); };
  /* 같은 분이 두 번 적힌 경우를 먼저(2026-12-20 교역자 원칙 3): 한 가정의 두 줄(famTwins) · 같은 식구가 두 가정에(dupHouses). 식구를 옮기는 것이 아니라 카드를 한 장으로 합친다 */
  famTwins().forEach(t => out.push({ twin: [t.a.id, t.b.id], sure: t.sure, from: t.a.hid, to: t.a.hid }));
  dupHouses().forEach(d0 => { const sw = (S.data.dupSwap || []).includes([d0.keep, d0.drop].sort().join('|')), d = sw ? { keep: d0.drop, drop: d0.keep, pairs: d0.pairs.map(p => [p[1], p[0]]), weak: (d0.weak || []).map(p => [p[1], p[0]]) } : d0;   // 남길 가정을 사람이 바꿔 두었으면 그쪽으로(17차 발견 480)
    const k = d.drop + '>' + d.keep; if (apart(d.drop, d.keep)) return; seen.add(k); out.push({ from: d.drop, to: d.keep, dup: d }); });
  DB.houses.forEach(h => {
    const names = [...new Set(famOf(h.id).flatMap(p => [...String(p.note || '').matchAll(/(?:부|모)\s*[:：]\s*([가-힣]{2,4})/g)].map(m => m[1])))]; if (!names.length) return;
    const tg = new Set(); names.forEach(n => (grown.get(n) || []).forEach(x => { if (x !== h.id) tg.add(x); }));
    if (tg.size === 1) push(h.id, [...tg][0], `"기타"에 적힌 부모 이름(${names.join(', ')})`);
  });
  const byA = new Map(); DB.houses.forEach(h => { const a = na(h.address); if (a.length < 8) return; if (!byA.has(a)) byA.set(a, []); byA.get(a).push(h.id); });
  byA.forEach(ids => { if (ids.length < 2) return; ids.sort((a, b) => famOf(b).length - famOf(a).length); ids.slice(1).forEach(x => push(x, ids[0], '주소가 같음')); });
  return out;
}
/* 학교 칸이 생기기 전(2026-12-18)에는 학생의 학교를 직장 칸에 넣었다 — 교육부 분의 직장 칸 글을 학교 칸으로 옮길 후보.
   영유치 · 초등 · 중고등부는 직장 칸의 글이 곧 학교, 청년부는 학교 이름처럼 끝나는 것만(회사 · 대학생 같은 글은 그대로) */
const SCHOOL_RE = /(학교|대학원|유치원|어린이집|여고|여중|공고|상고|[초중고]|[^군부]대)$/;
const schoolMoves = () => DB.people.filter(p => !p.shadow && isSchool(p) && String(p.job || '').trim() && !String(p.school || '').trim() && (p.dept !== '청년부' || SCHOOL_RE.test(String(p.job).replace(/\s/g, ''))));
/* 도우미의 한 줄 — 한 가정에 같은 분이 두 줄(이름 끝의 구분 글자 A만 다른 줄 등): 적힌 것이 많은 줄을 남긴다 */
function candTwin(x, i) {
  const a = IDX.person.get(x.twin[0]), b = IDX.person.get(x.twin[1]); if (!a || !b) return '';
  const tl = q => [q.rel, q.birth || '생년월일 없음', q.office, q.phone && '휴대폰 끝 ' + String(q.phone).replace(/\D/g, '').slice(-4)].filter(Boolean).join(' · ');
  return `<div class="cand"><span><b>${esc(houseName(a.hid))} 가정</b>에 같은 분이 두 줄: <b>${esc(a.name)}</b> (${esc(tl(a))}) ＝ <b>${esc(b.name)}</b> (${esc(tl(b))})<br><span class="hint">${x.sure ? '이름이 같고 관계도 같습니다' : lunOdd(a, b) ? '이름은 같지만 생년월일의 음 · 양이 다릅니다 — 근거가 약합니다' : !a.rel || !b.rel || a.rel === b.rel ? '이름만 같아 두 줄로 남아 있습니다 — 근거가 약합니다' : '이름은 같지만 관계가 다르게 적혀 있습니다 — 근거가 약합니다'} · 합치면 <b>${esc(a.name)}</b> 줄이 남고, 빈 칸은 다른 줄에서 채웁니다. 서로 다른 생년월일 · 휴대폰은 기타에 남깁니다.</span></span><span class="sp"></span><span class="row"><button class="btn sm" data-act="d-twin" data-i="${i}">한 줄로 합치기</button><button class="btn sm ghost" data-act="d-twin-x" data-i="${i}" title="이름만 같은 다른 사람 — 다시 권하지 않습니다">다른 사람</button></span></div>`;
}
/* 도우미의 한 줄 — 같은 식구가 두 가정에: 겹치는 분의 카드만 남길 가정 쪽으로 한 장씩 합친다 */
function candDup(x, i) {
  const fam = hid => famOf(hid).map(q => `${q.name}${q.rel ? '(' + q.rel + ')' : ''}`).join(' · '), about = hid => [[...new Set(famOf(hid).map(q => q.dept).filter(Boolean))].join(' · '), (IDX.house.get(hid) || {}).address || '주소 없음'].filter(Boolean).join(' · ');
  /* 합친 뒤 뒤의 가정에 세대주 · 배우자가 남지 않으면 남은 식구도 앞의 가정으로 옮기고 그 가정은 없어진다(dupHouseJoin) — 안내도 그대로 적는다(17차 발견 479).
     이름만 같은 짝(생년월일을 견줄 수 없고 부모가 겹치지 않음)은 합치지 않는다고 알린다(18차 발견 548) */
  const body = d => { const ps = d.pairs.map(p => [IDX.person.get(p[0]), IDX.person.get(p[1])]).filter(p => p[0] && p[1]), gone = new Set(d.pairs.map(p => p[1])), rest = famOf(d.drop).filter(q => !gone.has(q.id)), wk = (d.weak || []).map(p => IDX.person.get(p[0])).filter(Boolean);
    const stays = rest.some(q => q.rel === '세대주' || REL_SPOUSE.includes(q.rel)), nv = (IDX.vis.get(d.drop) || []).length, vis = nv ? `심방 기록 ${nv}건도 옮깁니다` : '';
    const tail = stays ? `뒤의 가정에는 ${esc(rest.map(q => q.name).join(' · '))}님이 남습니다.` : rest.length ? `뒤의 가정에 남는 ${esc(rest.map(q => q.name).join(' · '))}님도 앞의 가정으로 옮기고(세대주 · 배우자가 없어지므로 — 관계는 앞의 가정 세대주 기준으로 다시 적습니다) 뒤의 가정은 없어집니다${vis ? ' — ' + vis : ''}.` : `뒤의 가정은 없어집니다${vis ? ' — ' + vis : ''}.`;
    return `<b>${esc(houseName(d.keep))} 가정</b> (${esc(fam(d.keep))} — ${esc(about(d.keep))}) ＝ <b>${esc(houseName(d.drop))} 가정</b> (${esc(fam(d.drop))} — ${esc(about(d.drop))})<br><span class="hint">같은 식구가 두 가정에 적혀 있습니다: <b>${esc(ps.map(p => p[0].name).join(' · '))}</b> · 합치면 <b>앞의 가정</b> 쪽 카드로 한 장씩 합치고(빈 칸은 채움 · 소속과 주소는 앞의 가정 것), ${tail}${wk.length ? ` <b>${esc(wk.map(q => q.name).join(' · '))}</b>님은 이름만 같아 합치지 않습니다.` : ''}</span>`; };
  /* 남길 가정을 바꿔도 단추가 움직이지 않게: 두 방향의 글을 같은 자리에 겹쳐 두고(한쪽은 보이지 않게) 더 긴 쪽의 높이를 쓴다(18차 발견 550) */
  const d = x.dup, sw = { keep: d.drop, drop: d.keep, pairs: d.pairs.map(p => [p[1], p[0]]), weak: (d.weak || []).map(p => [p[1], p[0]]) };
  return `<div class="cand"><span class="cand-2"><span>${body(d)}</span><span aria-hidden="true">${body(sw)}</span></span><span class="sp"></span><span class="row"><button class="btn sm" data-act="d-dupjoin" data-i="${i}">한 가정으로 합치기</button><button class="btn sm ghost" data-act="d-dupswap" data-i="${i}" title="뒤의 가정을 남기고 앞의 가정 쪽 카드를 합칩니다">남길 가정 바꾸기</button><button class="btn sm ghost" data-act="d-apart" data-i="${i}" title="이름만 같은 다른 가정 — 다시 권하지 않습니다">다른 가정</button></span></div>`;
}
/* "다른 사람" · "다른 가정"으로 표시해 둔 짝: 잘못 눌렀으면 여기서 후보로 되돌린다(되돌리기만 하고 합치지는 않는다 — 17차 발견 484의 남은 부분) */
function apartList() {
  const P = [], H = [], seenP = new Set(), seenH = new Set();
  DB.people.forEach(p => (p.links || []).forEach(v => {
    if (v.startsWith('xh~')) { const o = v.slice(3), k = [p.hid, o].sort().join('|'); if (IDX.house.get(o) && famOf(o).length && !seenH.has(k)) { seenH.add(k); H.push([p.hid, o]); } }
    else if (v[0] === 'x') {   /* 번호가 h로 시작하는 카드도 빠지지 않게 'xh~'만 가정 표시로 본다(19차 발견 618) */ const q = IDX.person.get(v.slice(1)), k = q && [p.id, q.id].sort().join('|'); if (q && !seenP.has(k) && nameKey(p).replace(/[A-Za-z0-9]+$/, '') === nameKey(q).replace(/[A-Za-z0-9]+$/, '')) { seenP.add(k); P.push([p, q]); } } }));
  return { P, H };
}
function apartHtml() { const a = apartList(), n = a.P.length + a.H.length; if (!n) return '';
  return `<details class="apart"><summary>다른 사람 · 다른 가정으로 표시한 짝 ${n}</summary>${a.P.map(([p, q]) => `<div class="cand"><span>${esc(p.name)}(${esc(houseName(p.hid))} 가정) · ${esc(q.name)}(${esc(houseName(q.hid))} 가정) — 다른 사람</span><span class="sp"></span><button class="btn sm ghost" data-act="d-apart-undo" data-a="${p.id}" data-b="${q.id}">후보로 되돌리기</button></div>`).join('')}${a.H.map(([x, y]) => `<div class="cand"><span>${esc(houseName(x))} 가정 · ${esc(houseName(y))} 가정 — 다른 가정</span><span class="sp"></span><button class="btn sm ghost" data-act="d-apart-undo" data-ha="${x}" data-hb="${y}">후보로 되돌리기</button></div>`).join('')}</details>`; }
function drawCands() {
  const c = mergeCands(), box = $('#pv-cands'); if (!box) return; const opn = !!box.querySelector('details.apart[open]');
  box.innerHTML = c.length ? `<div class="pv">${c.map((x, i) => (x.twin ? candTwin(x, i) : x.dup ? candDup(x, i) : `<div class="cand"><span><b>${esc(houseName(x.from))} 가정</b> (${esc(famOf(x.from).map(p => p.name).join(' · '))}) → <b>${esc(houseName(x.to))} 가정</b> (${esc(famOf(x.to).map(p => p.name).join(' · '))})<br><span class="hint">${esc(x.why)} · ${esc(houseName(x.from))} 가정의 식구를 ${esc(houseName(x.to))} 가정으로 옮깁니다. ${esc(houseName(x.to))}이(가) 세대주로 남습니다.</span></span><span class="sp"></span><span class="row"><button class="btn sm" data-act="d-merge" data-i="${i}">${esc(houseName(x.to))} 가정으로 합치기</button><button class="btn sm ghost" data-act="d-apart" data-i="${i}" title="손으로 적은 명단에 남의 주소가 들어간 경우 등 — 다시 권하지 않습니다">다른 가정</button></span></div>`)).join('')}</div>` : '<div class="pv">합칠 만한 가정을 찾지 못했습니다.</div>';
  box.innerHTML += apartHtml(); if (opn) { const dt = box.querySelector('details.apart'); if (dt) dt.open = true; }   // 하나를 되돌려도 목록은 펼친 채로(19차 발견 620)
  S.data.cands = c;
}

Object.assign(ACT, {
  'd-backup': async el => { el.disabled = true; const ok = await doBackup(); renderData(); if (ok) toast('백업 파일을 받았습니다.'); },
  /* 서버에서 예전 교육부 명단을 바로 읽던 단추는 뺐다(2026-12-18 교역자: 서버에 정보가 남아 있다는 오해를 받을 수 있다) — 예전 백업 파일로만 가져온다 */
  'd-template': () => saveSheet('교적부 명단 양식', [TEMPLATE, ['1', '2010-01-03', '믿음 목장', '1셀', '홍길동', '', '남', '1970-03-12', '양', '010-0000-0000', '세례(1995)', '집사', '', '1남전도회', '가상시 새봄구 한빛로 1', '새가족 수료(10), 성경공부반 수료(26-2)', '', '', '', '홍길동', '세대주', '', '장년부', '재적', '', '', '이 줄은 본보기입니다. 지우고 쓰세요.']]),
  'd-cands': () => drawCands(),
  'd-twin': async el => { const x = (S.data.cands || [])[+el.dataset.i], a = x && x.twin && IDX.person.get(x.twin[0]), b = a && IDX.person.get(x.twin[1]); if (!a || !b) return drawCands(); el.disabled = true; if (!a.rel && b.rel) a.rel = b.rel; const nm = a.name, ok = await mergePeople(a.id, [b.id]); drawCands(); if (ok) toast(`${nm}님의 두 줄을 한 줄로 합쳤습니다.`); },
  'd-twin-x': async el => { const x = (S.data.cands || [])[+el.dataset.i], a = x && x.twin && IDX.person.get(x.twin[0]), b = a && IDX.person.get(x.twin[1]); if (!a || !b) return drawCands(); [[a, b], [b, a]].forEach(([p, q]) => { const L = p.links || []; if (!L.includes('x' + q.id)) p.links = capLinks(L.concat('x' + q.id)); }); const h = IDX.house.get(a.hid); if (h) h.updated = nowISO(); const done = commit(); drawCands(); if (await done) toastUndo(`${a.name} · ${b.name} 두 줄을 다른 사람으로 두었습니다. 다시 권하지 않습니다.`, () => { [[a, b], [b, a]].forEach(([p, q]) => { p.links = (p.links || []).filter(v => v !== 'x' + q.id); }); commit(); drawCands(); toast('되돌렸습니다 — 다시 후보로 나옵니다.'); }); },   // 잘못 눌렀을 때 그 자리에서 되돌린다(17차 발견 484)
  'd-apart-undo': async el => { const ds = el.dataset;
    if (ds.a) { const a = IDX.person.get(ds.a), b = IDX.person.get(ds.b); if (a && b) [[a, b], [b, a]].forEach(([p, q]) => { p.links = (p.links || []).filter(v => v !== 'x' + q.id); const h = IDX.house.get(p.hid); if (h) h.updated = nowISO(); }); }
    else { [[ds.ha, ds.hb], [ds.hb, ds.ha]].forEach(([x, y]) => { famOf(x).forEach(p => { if ((p.links || []).includes('xh~' + y)) p.links = p.links.filter(v => v !== 'xh~' + y); }); const h = IDX.house.get(x); if (h) h.updated = nowISO(); }); }
    const done = commit(); drawCands(); const again = ds.a ? mergeCands().some(c => (c.twin && [ds.a, ds.b].every(i => c.twin.includes(i))) || (c.dup && c.dup.pairs.concat(c.dup.weak || []).some(p => p.includes(ds.a) && p.includes(ds.b)))) : mergeCands().some(c => [c.from, c.to].includes(ds.ha) && [c.from, c.to].includes(ds.hb)); if (await done) toast(again ? '후보로 되돌렸습니다 — 합치지는 않았습니다.' : '"다른 사람" 표시를 지웠습니다 — 지금은 합칠 후보로 나오지 않습니다. 명단을 가져올 때 정한 답은 그대로입니다.', '', 6000); },   // 되돌려도 후보가 아닌 짝(엑셀에서 제외한 짝 …)에는 그렇게 알린다(19차 발견 619)
  'd-dupswap': el => { const x = (S.data.cands || [])[+el.dataset.i]; if (!x || !x.dup) return drawCands(); const k = [x.dup.keep, x.dup.drop].sort().join('|'), L = S.data.dupSwap || (S.data.dupSwap = []), j = L.indexOf(k); if (j >= 0) L.splice(j, 1); else L.push(k); drawCands(); },
  'd-dupjoin': async el => { const x = (S.data.cands || [])[+el.dataset.i]; if (!x || !x.dup || !IDX.house.get(x.from) || !IDX.house.get(x.to)) return drawCands(); el.disabled = true; const nm = houseName(x.to), n = await dupHouseJoin(x.dup); drawCands(); toast(n ? `${nm} 가정으로 ${n}분의 카드를 한 장씩 합쳤습니다.` : '합치지 못했습니다. 카드를 열어 확인해 주세요.', n ? '' : 'bad'); },
  /* 가져온 자료 다듬기: 찾아서 보여 주고(d-tidy), 누르면 고친다(d-tidy-note · d-tidy-left) */
  'd-tidy': () => {
    const notes = DB.people.filter(p => p.note && tidyNote(p.note) !== p.note), fix = tidyFixes(), kinL = kinSuggest(), gueL = kinGuess().filter(x => !kinL.some(y => y.p.id === x.p.id && y.k === x.k && y.parent.id === x.parent.id)), gueAlso = new Set(kinGuess().map(x => `${x.p.id}|${x.k}|${x.parent.id}`)),   /* 기타에 적힌 이름과 같은 집의 아들 · 며느리가 같은 분을 가리키면 한 줄로(후속 검증 새 발견 11) */ kd = kinDupes(), car = DB.people.filter(faithMove), old = DB.people.filter(p => DROPPED.some(k => p[k])), oldH = DB.houses.filter(h => h.housing);
    const eg = notes.map(p => `<li><b>${esc(p.name)}</b> — ${esc(p.note)} → <b>${esc(tidyNote(p.note)) || '(비움)'}</b></li>`).join('');
    const prs = DB.people.filter(p => !p.shadow && prayOf(p.note).pray);   const sch = schoolMoves();   // 기타 칸에 "기도제목: …"이 적힌 분 → 기도제목 칸으로(2026-12-18 교역자)
    $('#pv-tidy').innerHTML = `${prs.length ? `<div class="pv"><b>기타 칸에 기도제목이 적힌 분 ${prs.length}명</b> — 심방카드 위의 <b>기도제목</b> 칸으로 옮깁니다<ul class="pv-scroll">${prs.map(p => { const m = prayOf(p.note); return `<li><b>${esc(p.name)}</b> — 기도제목: ${esc(m.pray)}${p.pray ? ` (이미 적힌 것 뒤에 덧붙임)` : ''}</li>`; }).join('')}</ul><div class="row" style="margin-top:8px"><button class="btn primary sm" data-act="d-tidy-pray">기도제목 칸으로 옮기기 (${prs.length}명)</button></div></div>` : ''}${sch.length ? `<div class="pv"><b>직장 칸에 학교가 적힌 교육부 분 ${sch.length}명</b> — 새로 생긴 <b>학교</b> 칸으로 옮깁니다<ul class="pv-scroll">${sch.map(p => `<li><b>${esc(p.name)}</b> ${esc(p.dept)} — ${esc(p.job)}</li>`).join('')}</ul><div class="row" style="margin-top:8px"><button class="btn primary sm" data-act="d-tidy-school">학교 칸으로 옮기기 (${sch.length}명)</button></div></div>` : ''}<div class="pv">${notes.length ? `<b>기타 칸에 되풀이된 내용이 있는 카드 ${notes.length}장</b><ul class="pv-scroll">${eg}</ul><div class="row" style="margin-top:8px"><button class="btn primary sm" data-act="d-tidy-note">기타 칸 정리하기 (${notes.length}장)</button></div>` : '기타 칸에 되풀이된 내용은 없습니다.'}</div>
      <div class="pv">${fix.length ? `<b>소속 · 상태를 바로잡을 분 ${fix.length}명</b> — 지금 새로 가져오면 이렇게 들어갑니다: 결혼 · 직분으로 떠난 분은 장년부 재적, 졸업 · 진급은 윗부서 재적, 타 교회는 이명, 청년부에 있는 기혼(기타 칸의 표시나 가족사항의 배우자 · 자녀) · 집사는 장년부, 형제자매로 보이는데 손자 · 손녀로 적힌 분은 아들 · 딸(이 줄은 꺼 두었습니다 — 맞는지 보고 켜세요. 조부모와 사는 진짜 손주일 수 있습니다). 떠난 날과 까닭은 기타 칸에 남깁니다. 그대로 둘 분은 표시를 끄세요.<ul class="fixes">${fix.map(x => `<li><label><input type="checkbox" data-fix="${x.p.id}"${x.kind === 'rel' ? '' : ' checked'}> <b>${esc(x.p.name)}</b> ${esc(x.was)} → <b>${esc(x.to)}</b></label></li>`).join('')}</ul><div class="row" style="margin-top:8px"><button class="btn primary sm" data-act="d-tidy-left">소속 · 상태 바로잡기</button></div>` : '소속 · 상태를 바로잡을 분은 없습니다.'}</div>${kd.length ? `<div class="pv" id="pv-kd"><b>한 분의 카드가 두 장으로 보이는 경우 ${kd.length}건</b> — 부모 집에는 아들 · 딸로, 자기 가정에는 세대주(배우자)로 따로 들어와 있는 분입니다. 한 가족씩 보고 고르세요. 고르지 않은 줄은 그대로 둡니다(보류).<ul class="kd scroll">${kd.map(x => { const nv = (IDX.vis.get(x.o.hid) || []).length, nf = famOf(x.o.hid).length, why = x.strong ? '이름 · 생년월일이 같음' : `이름이 같음(생년월일: ${x.c.birth || '없음'} / ${x.o.birth || '없음'}) — 근거가 약합니다`;
          return `<li><div><b>${esc(x.c.name)}</b> ${esc(x.c.birth || '(생년월일 없음)')} — <b>${esc(x.head.name)}</b> 가정의 ${esc(x.c.rel)} 카드${cardTag(x.c) ? ` (${esc(cardTag(x.c))})` : ''} ＝ <b>${esc(houseName(x.o.hid))}</b> 가정의 ${esc(x.o.rel)} 카드${cardTag(x.o) ? ` (${esc(cardTag(x.o))})` : ''} <span class="src">${esc(why)}</span></div>${x.shared ? '<div class="w">이 카드는 다른 줄에도 나옵니다 — "같은 사람"은 그 가운데 한 줄만 고를 수 있습니다.</div>' : ''}
            <div class="hint">같은 사람으로 연결하면: ${esc(x.head.name)} 가정의 ${esc(x.c.rel)} 카드는 없어지고(적힌 것은 남는 카드의 빈 칸으로), ${esc(houseName(x.o.hid))} 가정(식구 ${nf}명${nv ? ` · 심방 ${nv}건` : ''})은 그대로이며, ${esc(kdParTxt(x))} 두 가정의 심방 기록은 옮기지 않습니다.</div>
            <div class="row"><select data-kd="${x.c.id}|${x.o.id}" aria-label="${esc(x.c.name)} 처리"><option value="">이번에는 보류</option><option value="same">같은 사람으로 연결하고 분가 유지</option><option value="diff">다른 사람</option></select><button type="button" class="lnk" data-act="d-kd-other" data-id="${x.c.id}">다른 카드 찾기</button></div></li>`; }).join('')}</ul><div class="row" style="margin-top:8px"><button class="btn sm" data-act="d-kd-go">고른 대로 하기</button></div></div>` : ''}${kinL.length ? `<div class="pv"><b>부모 카드를 이을 수 있는 분 ${new Set(kinL.map(x => x.p.id)).size}명 · 이을 부모 카드 ${kinL.length}장</b> — 기타 칸에 "부: ○○○ / 모: ○○○"로 적혀 있고, 그 이름의 카드가 교적부에 하나뿐인 경우입니다(성별 · 나이가 맞을 때만). 이으면 가족 관계 · 가계도에 조부모 · 삼촌 · 사촌까지 나옵니다. 아닌 줄은 표시를 끄세요.<ul class="scroll">${kinL.map(x => `<li><label><input type="checkbox" data-kin="${x.p.id}|${x.k}|${x.parent.id}"${kinLinkBad(x.p, x.k, x.parent) ? '' : ' checked'}> <b>${esc(x.p.name)}</b>${x.p.birth ? ' ' + esc(x.p.birth.slice(0, 4)) : ''}의 ${x.k === 'pa' ? '아버지' : '어머니'} → <b>${esc(x.parent.name)}</b> ${esc([x.parent.birth && x.parent.birth.slice(0, 4), x.parent.dept, houseName(x.parent.hid) + ' 가정', gueAlso.has(`${x.p.id}|${x.k}|${x.parent.id}`) && `같은 집의 ${x.parent.rel}`].filter(Boolean).join(' · '))}${(to => (to ? ` <span class="w">가족사항에는 ${esc(x.p.rel)}(으)로 적혀 있어 어긋납니다 — 켜고 이으면 관계를 ${esc(to)}(으)로 고칩니다</span>` : ''))(kinLinkBad(x.p, x.k, x.parent))}</label></li>`).join('')}</ul><div class="row" style="margin-top:8px"><button class="btn sm" data-act="d-tidy-kin">부모 카드 잇기</button></div></div>` : ''}${gueL.length ? `<div class="pv" id="pv-gue"><b>손주의 부모를 확인할 분 ${new Set(gueL.map(x => x.p.id)).size}명</b> — 손자 · 손녀로 적혀 있는데 부모 카드가 이어져 있지 않습니다. 같은 집에 아들 · 딸이 한 분뿐이라 그분(과 배우자)의 자녀로 보이지만, 맞는지 확인한 줄만 표시해 이으세요. 잇기 전에는 가족 관계에 "확인 필요"로 나옵니다.<ul class="scroll">${gueL.map(x => `<li><label><input type="checkbox" data-gue="${x.p.id}|${x.k}|${x.parent.id}"> <b>${esc(x.p.name)}</b>${x.p.birth ? ' ' + esc(x.p.birth.slice(0, 4)) : ''}(${esc(houseName(x.p.hid))} 가정의 ${esc(x.p.rel)})의 ${x.k === 'pa' ? '아버지' : '어머니'} → 같은 집의 ${esc(x.parent.rel)} <b>${esc(x.parent.name)}</b>${x.parent.birth ? ' ' + esc(x.parent.birth.slice(0, 4)) : ''}</label></li>`).join('')}</ul><div class="row" style="margin-top:8px"><button class="btn sm" data-act="d-tidy-gue">표시한 줄만 부모 카드 잇기</button></div></div>` : ''}${car.length ? `<div class="pv"><b>신급 칸에 연도를 옮겨 적을 카드 ${car.length}장</b> — 기타 · 수상경력 칸의 "세례 2019" 같은 기록을 신급 칸에 <b>세례(2019)</b>로 적고, 수상경력 칸의 전 교회 · 등록 · 이명 기록은 기타로 옮깁니다. 월 · 일까지 적힌 원문은 기타에 그대로 둡니다. 바뀌는 칸을 모두 보여 드립니다.<ul class="scroll">${car.map(p => { const m = faithMove(p), ch = [m.faith !== p.faith && `신급: ${p.faith || '(빈 칸)'} → ${m.faith}`, m.note !== (p.note || '') && `기타: ${p.note || '(빈 칸)'} → ${m.note || '(빈 칸)'}`, m.career !== (p.career || '') && `수상경력: ${p.career} → ${m.career || '(빈 칸)'}`].filter(Boolean); return `<li><b>${esc(p.name)}</b> — ${esc(ch.join(' ／ '))}</li>`; }).join('')}</ul><div class="row" style="margin-top:8px"><button class="btn sm" data-act="d-tidy-faith">옮겨 적기 (${car.length}장)</button></div></div>` : ''}${old.length + oldH.length ? `<div class="pv"><b>카드에서 뺀 칸에 내용이 남아 있는 카드 ${old.length}장${oldH.length ? ` · 가정 ${oldH.length}` : ''}</b> — 주거환경 · E-mail · 봉사기관 · 수상경력 · 직장의 직위와 전화 · 학력은 이제 카드에 없는 칸이라 화면에 보이지 않습니다. 누르면 이 칸들의 내용을 지웁니다(다른 칸은 그대로). 봉사기관에 적힌 전도회 이름은 전도회 칸으로 옮기고, 수상경력 칸의 글은 아래처럼 <b>신앙 기록은 기타로 · 수료 기록은 교육내용으로</b> 옮긴 뒤 나머지만 지웁니다. 지워질 글을 남기고 싶은 분은 <b>남기기</b>에 표시하세요(기타 칸으로 옮깁니다).<ul class="scroll oldl">${old.map(p => { const pl = oldPlan(p), tag = (c, t, v) => (v ? ` <span class="${c}">${t}</span> ${esc(v)}` : '');
          return `<li><b>${esc(p.name)}</b>${tag('mv', '신급 칸', pl.faith)}${tag('mv', '기타로', pl.note.filter(t => !noteHas(p, t)).join(' · '))}${tag('rm', '기타에 이미 있음', pl.note.filter(t => noteHas(p, t)).join(' · '))}${tag('mv', '교육내용으로', pl.trainAdd.join(' · '))}${tag('rm', '교육내용에 이미 있어 지움', pl.trainHave.join(' · '))}${tag('mv', '전도회 칸으로', pl.soc)}${(t => tag(noteHas(p, t) ? 'rm' : 'mv', noteHas(p, t) ? '기타에 이미 있음' : '기타로', pl.left && t))(`예전 봉사기관의 전도회: ${pl.left}`)}${pl.drop.length ? `${tag('rm', '지움', pl.drop.join(' · '))} <label class="kold"><input type="checkbox" data-keepold="${p.id}"> 남기기</label>` : ''}${tag('rm', '지움', pl.etc.join(' / '))}</li>`; }).join('')}${oldH.map(h => `<li><b>${esc(houseName(h.id))} 가정</b> ${famOf(h.id).some(q => q.rel === '세대주') ? '<span class="rm">지움</span>' : '<span class="mv">그대로</span>'} 주거환경: ${esc(h.housing)} ${(hd => (hd ? `<label class="kold"><input type="checkbox" data-keephouse="${h.id}"> 남기기(세대주 ${esc(hd.name)}의 기타로)</label>` : '<span class="w">세대주가 없어 이번에는 지우지 않습니다 — 먼저 세대주를 정하세요</span>'))(famOf(h.id).find(q => q.rel === '세대주'))}</li>`).join('')}</ul><div class="row" style="margin-top:8px"><button class="btn sm" data-act="d-tidy-old">뺀 칸의 내용 지우기</button></div></div>` : ''}`;
  },
  'd-tidy-gue': async () => { const on = $$('#pv-tidy [data-gue]').filter(c => c.checked).map(c => c.dataset.gue.split('|')); if (!on.length) return toast('맞는 줄을 표시하세요.', 'bad'); let n = 0; const who = new Set(); on.forEach(([pid, k, aid]) => { const p = IDX.person.get(pid), q = IDX.person.get(aid); if (p && q && !p[k]) { const to = kinLinkBad(p, k, q); if (!linkParent(p, k, q, true).bad) { if (to) p.rel = to; n++; who.add(p.id); } }   /* 가족사항과 어긋나는 줄은 표시를 꺼 두었다 — 사람이 켜고 이으면 관계도 함께 고친다(11차 발견 250) */ }); const ok = await commit(); renderData(); if (ok) toast(`자녀 ${who.size}명에게 부모 카드 ${n}장을 이었습니다.`); },
  'd-tidy-kin': async () => { const on = $$('#pv-tidy [data-kin]').filter(c => c.checked).map(c => c.dataset.kin.split('|')); if (!on.length) return toast('이을 분을 고르세요.', 'bad'); let n = 0; const who = new Set(); on.forEach(([pid, k, aid]) => { const p = IDX.person.get(pid), q = IDX.person.get(aid); if (p && q && !p[k]) { const to = kinLinkBad(p, k, q); if (!linkParent(p, k, q, true).bad) { if (to) p.rel = to; n++; who.add(p.id); } }   /* 가족사항과 어긋나는 줄은 표시를 꺼 두었다 — 사람이 켜고 이으면 관계도 함께 고친다(11차 발견 250) */ }); const ok = await commit(); renderData(); if (ok) toast(`자녀 ${who.size}명에게 부모 카드 ${n}장을 이었습니다.`); },
  /* 카드 두 장: 고른 줄만 한다. 같은 사람 → 자녀 카드를 자기 가정의 카드에 합치고(그 가정은 그대로) 부모 카드를 잇는다. 다른 사람 → 두 카드에 표시를 남겨 다시 묻지 않는다 */
  'd-kd-go': async () => {
    const picks = $$('#pv-kd [data-kd]').filter(c => c.value).map(c => [c.value, ...c.dataset.kd.split('|')]); if (!picks.length) return toast('줄마다 어떻게 할지 고르세요(고르지 않은 줄은 그대로 둡니다).', 'bad');
    /* 같은 카드가 "같은 사람"으로 두 줄 이상에 골라져 있으면 하나도 하지 않는다 — 차례대로 하면 먼저 나온 줄만 되고 어느 쪽인지 알 수 없다(13차 발견 326) */
    { const n = new Map(); picks.filter(p => p[0] === 'same').forEach(([, a, b2]) => [a, b2].forEach(id => n.set(id, (n.get(id) || 0) + 1))); const dup = [...n].filter(([, c]) => c > 1).map(([id]) => IDX.person.get(id)).filter(Boolean);
      if (dup.length) return toast(`${dup.map(p => `${p.name}(${houseName(p.hid)} 가정)`).join(', ')} 카드가 두 줄 이상에서 "같은 사람"으로 골라져 있습니다 — 한 줄만 고르고 다시 눌러 주세요. 아무것도 바꾸지 않았습니다.`, 'bad', 8000); }
    let same = 0, diff = 0;
    /* "다른 사람"을 먼저 적고 "같은 사람"을 그 뒤에 한다 — 앞줄이 합쳐 없앤 카드를 뒷줄에서 찾지 못해 결정을 잃지 않게(합치면 그 표시는 남는 카드로 옮겨 간다 — 14차 발견 366) */
    picks.sort((m, n2) => (m[0] === 'same') - (n2[0] === 'same'));
    for (const [how, cid, oid] of picks) { const c = IDX.person.get(cid), o = IDX.person.get(oid); if (!c || !o) continue;
      if (how === 'same') { if (await kinJoin(cid, oid)) same++; }
      else { [[c, o], [o, c]].forEach(([a, b2]) => { const L = a.links || []; if (!L.includes('x' + b2.id)) a.links = capLinks(L.concat('x' + b2.id));   /* 앞서 정한 표시를 개수로 잘라 버리지 않는다(12차 발견 283) */ const h = IDX.house.get(a.hid); if (h) h.updated = nowISO(); }); diff++; } }
    const ok = await commit(); renderData(); if (ok) toast([same && `${same}건을 같은 사람으로 연결했습니다(가정은 그대로)`, diff && `${diff}건을 다른 사람으로 적어 두었습니다`].filter(Boolean).join(' · ') || '바뀐 것이 없습니다.');
  },
  'd-kd-other': async el => { const c = IDX.person.get(el.dataset.id); if (!c) return; const id = await pickPerson(`${c.name} — 같은 사람의 카드를 고르세요`, c.id), o = id && IDX.person.get(id); if (!o) return;
    if (!(await confirmBox('이 카드와 같은 사람으로 연결할까요?', `<p><b>${esc(c.name)}</b>(${esc(houseName(c.hid))} 가정의 ${esc(c.rel || '가족')}) 카드를 <b>${esc(o.name)}</b> ${esc(o.birth || '')}(${esc(houseName(o.hid))} 가정의 ${esc(o.rel || '가족')}) 카드에 합칩니다. ${esc(houseName(o.hid))} 가정은 그대로 두고, 부모 카드를 잇습니다.</p>`, '연결', false))) return;
    const ok = await kinJoin(c.id, o.id); renderData(); if (ok) toast('같은 사람으로 연결했습니다(가정은 그대로).'); },
  'd-tidy-old': async () => {
    const hasHead = h => famOf(h.id).some(q => q.rel === '세대주'), hsClr = DB.houses.filter(h => h.housing && hasHead(h)), hsSkip = DB.houses.filter(h => h.housing && !hasHead(h)).length;   /* 확인창과 실제로 지우는 것이 같은 가정 목록을 쓴다(12차 발견 303) */
    const keepH = new Set($$('#pv-tidy [data-keephouse]').filter(c => c.checked).map(c => c.dataset.keephouse)), keepAll = new Set($$('#pv-tidy [data-keepold]').filter(c => c.checked).map(c => c.dataset.keepold)), who = DB.people.filter(p => DROPPED.some(k => p[k])), plans = new Map(who.map(p => [p.id, oldPlan(p)])), cnt = k => who.reduce((a, p) => a + plans.get(p.id)[k].length, 0), kept = who.filter(p => keepAll.has(p.id) && plans.get(p.id).drop.length).length;
    if (!who.length && !hsClr.length) return toast(hsSkip ? '지울 내용이 없습니다 — 남은 주거환경은 세대주가 없는 가정의 것이라, 세대주를 정한 뒤에 지울 수 있습니다.' : '지울 내용이 없습니다.', 'bad');
    if (!(await confirmBox('뺀 칸의 내용을 지울까요?', `<p>주거환경 · E-mail · 봉사기관 · 수상경력 · 직장의 직위와 전화 · 학력 칸에 남아 있는 내용을 지웁니다. 되돌리려면 백업 파일이 있어야 합니다.</p><p>수상경력 칸의 글 가운데 <b>기타로 옮기는 것 ${cnt('note')}건 · 교육내용으로 옮기는 것 ${cnt('trainAdd')}건${cnt('trainHave') ? `(이미 있어 더하지 않는 것 ${cnt('trainHave')}건)` : ''} · 지우는 것 ${cnt('drop')}건</b>${hsClr.length ? ` · 주거환경 ${hsClr.length}가정${keepH.size ? `(그중 ${keepH.size}가정은 세대주의 기타로 옮김)` : ''}` : ''}${hsSkip ? ` · 세대주가 없어 손대지 않는 주거환경 ${hsSkip}가정` : ''}${kept ? ` — 그중 "남기기"를 표시한 ${kept}명의 글은 지우지 않고 기타로 옮깁니다` : ''}. 사람마다 무엇이 옮겨지고 지워지는지는 목록에 적혀 있습니다.</p>`, '지우기', true))) return;
    let n = 0, mv = 0, tr = 0, del = 0, dupN = 0;
    who.forEach(p => { const pl = plans.get(p.id), stay = keepAll.has(p.id) ? pl.drop : [];   // 목록에 보인 그대로 옮기고 지운다
      if (pl.m) { p.faith = pl.m.faith; p.note = pl.m.note; }
      if (pl.left) { const was = p.note || ''; p.note = tidyNote([p.note, `예전 봉사기관의 전도회: ${pl.left}`].filter(Boolean).join(' / ')); if ((p.note || '') !== was) mv++; else dupN++; }   // 기타로 옮긴 전도회도 센다(11차 발견 266) — 이미 기타에 있던 글은 따로 센다(12차 발견 304)
      if (pl.trainAdd.length) { const have = trainList(p.training); p.training = [...have, ...pl.trainAdd].join(', '); tr += pl.trainAdd.length; }
      const toNote = pl.note.filter(t => !noteHas(p, t));   // 신급 옮기기가 이미 기타에 넣은 글은 두 번 적지 않는다
      if (toNote.length) p.note = tidyNote([p.note, ...toNote].filter(Boolean).join(' / '));
      /* 남기는 수상경력은 한 건씩 기타와 견준다 — 이미 "예전 수상경력:"에 있는 것은 세지 않고, 새 것만 그 줄에 더한다(13차 발견 338 · 14차 발견 359) */
      let stayN = 0; if (stay.length) { const segs = String(p.note || '').split(' / ').filter(Boolean), at = segs.findIndex(t => /^예전 수상경력:/.test(t)), had = at < 0 ? [] : segs[at].replace(/^예전 수상경력:\s*/, '').split(/\s*,\s*/).filter(Boolean), add = stay.filter(t => !had.includes(t) && !noteHas(p, t));
        if (add.length) { if (at < 0) segs.push(`예전 수상경력: ${add.join(', ')}`); else segs[at] = `예전 수상경력: ${had.concat(add).join(', ')}`; p.note = tidyNote(segs.join(' / ')); } stayN = add.length; dupN += stay.length - add.length; }
      mv += toNote.length + stayN; dupN += pl.note.length - toNote.length; del += pl.drop.length - stay.length;
      p.society = societyOf(p); DROPPED.forEach(k => { p[k] = ''; }); n++; const h = IDX.house.get(p.hid); if (h) h.updated = nowISO(); });
    DB.houses.forEach(h => { if (!h.housing) return; const hd = famOf(h.id).find(q => q.rel === '세대주'); if (!hd) return;   /* 세대주가 없는 가정의 주거환경은 받을 카드가 없어 이번에는 지우지 않는다(11차 발견 265) */ if (keepH.has(h.id)) { const was = hd.note || ''; hd.note = tidyNote([hd.note, `예전 주거환경: ${h.housing}`].filter(Boolean).join(' / ')); if ((hd.note || '') !== was) mv++; else dupN++; } h.housing = ''; h.updated = nowISO(); n++; }); const ok = await commit(); renderData(); if (ok) toast(`${n}곳의 내용을 지웠습니다${mv || tr || del ? ` — 기타로 옮긴 글 ${mv}건 · 교육내용으로 옮긴 글 ${tr}건 · 지운 수상경력 ${del}건` : ''}${dupN ? ` · 이미 기타에 있어 다시 적지 않은 글 ${dupN}건` : ''}${hsSkip ? ` · 세대주가 없어 그대로 둔 주거환경 ${hsSkip}가정` : ''}.`, '', 6000); },
  'd-tidy-school': async () => { const xs = schoolMoves(); if (!xs.length) return; xs.forEach(p => { p.school = String(p.job).trim(); p.job = ''; const h = IDX.house.get(p.hid); if (h) h.updated = nowISO(); }); const done = commit(); if ($('#pv-tidy')) ACT['d-tidy'](); if (await done) toast(`${xs.length}명의 학교를 학교 칸으로 옮겼습니다.`); },
  'd-tidy-pray': async () => { let n = 0; DB.people.forEach(p => { if (p.shadow) return; const m = prayOf(p.note); if (!m.pray) return; p.pray = [p.pray, m.pray].filter(Boolean).join('\n'); p.note = m.note; n++; const h = IDX.house.get(p.hid); if (h) h.updated = nowISO(); }); if (!n) return; const done = commit(); if ($('#pv-tidy')) ACT['d-tidy'](); if (await done) toast(`${n}명의 기도제목을 기도제목 칸으로 옮겼습니다.`); },
  /* 전도회: 바뀔 분을 보여 주고(켜 둔 줄만) 누르면 바꾼다. 기혼인지 알 수 없는 루디아 나이의 여성은 꺼 둔 채로 */
  'd-soc': () => {
    const Y = +$('#soc-year').value, box = $('#pv-soc'), ps = socPeople();
    if (socDirty()) return toast('고친 표를 먼저 저장해 주세요.', 'bad'); const KN = socKnown(), rows = [], skip = []; ps.forEach(p => { const r = socByAge(p, Y); if (!r.name) { if (!p.society || KN.has(p.society)) skip.push([p, r.why]); return; } if (r.name !== p.society || (r.office && !r.unwed)) rows.push([p, r]); });
    S.data.soc = { Y, rows };
    box.innerHTML = `<div class="pv">${rows.length ? `<b>${Y}년 기준으로 전도회가 바뀌는 분 ${rows.length}명</b> — 지금 칸 → 새로<ul class="pv-scroll">${rows.map(([p, r], i) => `<li><label><input type="checkbox" data-soc="${i}" ${r.unwed || p.socBy ? '' : 'checked'}> <b>${esc(p.name)}</b> ${esc(p.sex)} · ${esc(p.birth.slice(0, 4))}년생 · 연나이 ${r.a}세 — ${r.name === p.society ? esc(r.name) : `${esc(p.society || '(빈 칸)')} → <b>${esc(r.name)}</b>`}${r.office ? ` · 직분 ${esc(p.office || '(빈 칸)')} → <b>${esc(r.office)}</b>` : ''}${r.unwed ? ' <span class="w">기혼인지 알 수 없어 꺼 둠(기혼이면 켜세요)</span>' : ''}${p.socBy ? ' <span class="w">카드에서 직접 고친 분이라 꺼 둠(켜면 표대로)</span>' : ''}</label></li>`).join('')}</ul>
      <div class="row" style="margin-top:8px"><button class="btn primary sm" data-act="d-soc-go">켠 분의 전도회 바꾸기</button></div>` : `${Y}년 기준으로 바꿀 분이 없습니다.${DB.soc && DB.soc.y >= Y ? '' : ` <button class="btn sm" data-act="d-soc-ok">${Y}년 기준으로 정함</button>`}`}${skip.length ? `<div class="hint" style="margin-top:6px">정하지 못한 분 ${skip.length}명(그대로 둠): ${skip.slice(0, 12).map(([p, w]) => `${esc(p.name)}(${esc(w)})`).join(', ')}${skip.length > 12 ? ' …' : ''}</div>` : ''}</div>`;
    box.scrollIntoView({ block: 'nearest' });
  },
  'd-soc-go': async () => {
    const st = S.data.soc; if (!st) return; const on = $$('#pv-soc [data-soc]').filter(c => c.checked).map(c => st.rows[+c.dataset.soc]).filter(Boolean); if (!on.length) return toast('바꿀 분을 켜 주세요.', 'bad');
    on.forEach(([p, r]) => { p.society = r.name; p.socBy = ''; if (r.office) p.office = r.office; const h = IDX.house.get(p.hid); if (h) h.updated = nowISO(); });   // 켠 줄: 기혼으로 본 것(꺼 둔 줄을 켰으면 사람이 기혼이라고 정한 것)
    socPut({ on: $('#soc-auto').checked, y: Math.max(st.Y, (DB.soc && DB.soc.y) || 0), n: on.length });
    const done = commit(); $('#soc-st').textContent = socState(); ACT['d-soc'](); if (await done) toast(`${on.length}명의 전도회를 ${st.Y}년 기준으로 바꿨습니다.`);
  },
  'd-soc-ok': async () => { const st = S.data.soc; if (!st) return; socPut({ on: $('#soc-auto').checked, y: Math.max(st.Y, (DB.soc && DB.soc.y) || 0), n: 0 }); const ok = await commit(); if ($('#soc-st')) { $('#soc-st').textContent = socState(); ACT['d-soc'](); } if (ok) toast(`${st.Y}년 기준으로 정해 두었습니다.`); },
  'd-tidy-faith': async () => { let n = 0; DB.people.forEach(p => { const m = faithMove(p); if (m) { p.faith = m.faith; p.career = m.career; p.note = m.note; n++; const h = IDX.house.get(p.hid); if (h) h.updated = nowISO(); } }); const ok = await commit(); renderData(); if (ok) toast(`${n}장을 옮겨 적었습니다.`); },
  'd-tidy-note': async () => { let n = 0; DB.people.forEach(p => { const t = tidyNote(p.note); if (p.note && t !== p.note) { p.note = t; n++; const h = IDX.house.get(p.hid); if (h) h.updated = nowISO(); } }); const ok = await commit(); renderData(); if (ok) toast(`기타 칸 ${n}장을 정리했습니다.`); },
  'd-tidy-left': async () => { const on = new Set($$('#pv-tidy [data-fix]').filter(c => c.checked).map(c => c.dataset.fix)), L = tidyFixes().filter(x => on.has(x.p.id)); if (!L.length) return toast('바로잡을 분을 고르세요.', 'bad'); L.forEach(tidyFix); const ok = await commit(); renderData(); if (ok) toast(`${L.length}명의 소속 · 상태를 바로잡았습니다.`); },
  'd-apart': async el => { const x = (S.data.cands || [])[+el.dataset.i]; if (!x) return drawCands(); const a = ownerOf(x.from), b = ownerOf(x.to); if (!a || !b) return drawCands();
    a.links = capLinks([...(a.links || []).filter(v => v !== 'xh~' + x.to), 'xh~' + x.to]); b.links = capLinks([...(b.links || []).filter(v => v !== 'xh~' + x.from), 'xh~' + x.from]);
    [x.from, x.to].forEach(hid => { const h = IDX.house.get(hid); if (h) h.updated = nowISO(); }); const done = commit(); drawCands(); if (await done) toastUndo(`${houseName(x.from)} · ${houseName(x.to)} 두 가정을 다른 가정으로 두었습니다. 다시 권하지 않습니다.`, () => { a.links = (a.links || []).filter(v => v !== 'xh~' + x.to); b.links = (b.links || []).filter(v => v !== 'xh~' + x.from); commit(); drawCands(); toast('되돌렸습니다 — 다시 후보로 나옵니다.'); }); },
  'd-merge': el => { const x = (S.data.cands || [])[+el.dataset.i]; if (!x || !IDX.house.get(x.from) || !IDX.house.get(x.to)) return drawCands(); const to = houseName(x.to), from = houseName(x.from); mergeHouses(x.to, x.from); drawCands(); toast(`${from} 가정을 ${to} 가정으로 합쳤습니다.`); },
  'd-lists': async () => { Object.keys(LIST_LABEL).forEach(k => { const v = $('#ls-' + k).value.split(',').map(s => s.trim()).filter(Boolean); if (v.length) DB.lists[k] = [...new Set(v)]; }); const ok = await commit(); render(); if (ok) toast('목록을 저장했습니다.'); },
  /* 월간 계획: 주소를 적으면 먼저 그쪽 캘린더의 이번 달 일정을 읽어 보고, 읽히면 저장한다(data-side: a 장년부 · e 교육부). 다른 쪽 주소는 그대로 둔다 */
  'd-cal-save': async el => {
    if (DEMO) return toast('체험판에서는 캘린더를 연결하지 않습니다. 지어낸 일정만 보여 줍니다.', 'bad');   // 9차 발견 178
    const side = el.dataset.side === 'e' ? 'e' : 'a', nm = calSideName(side), box = $('#pv-cal'), u = calAddr($(side === 'e' ? '#cal-url-e' : '#cal-url').value);
    if (!u) { box.innerHTML = '<div class="pv w">구글 Apps Script의 웹 앱 주소가 아닙니다. <b>https://script.google.com/macros/s/…/exec</b> 꼴의 주소를 붙여넣어 주세요.</div>'; return; }
    el.disabled = true; box.innerHTML = '<div class="pv">일정을 읽어 보는 중…</div>';
    const n = Cal.now(), [a, b] = Cal.range(n.y, n.m); let got = null, err = null;
    try { got = await calFetch(u, iso(a), iso(b), side, [iso(new Date(n.y, n.m - 1, 1)), iso(new Date(n.y, n.m, 0))]); } catch (e) { err = e; }
    if (S.view !== 'set' || !$('#pv-cal')) return;
    const stop = html => { el.disabled = false; $('#pv-cal').innerHTML = `<div class="pv w">${html}</div>`; };
    const again = '<b>배포 관리 → 수정 → 새 버전</b>으로 다시 배포한 뒤 연결을 눌러 주세요.', list = side === 'e' ? 'EDU_CALENDARS' : 'CALENDARS';
    if (err && err.kind === 'old') return stop(side === 'e' ? `이 웹 앱은 교육부 캘린더를 내주지 않습니다(예전 코드이거나 EDU_CALENDARS가 비어 있음). <b>넣을 코드 보기</b>의 코드로 바꾸고 EDU_CALENDARS에 교육부 캘린더 이름을 적은 다음, ${again}` : `이 웹 앱은 장년부 캘린더를 내주지 않습니다(CALENDARS가 비어 있음). 교육부 캘린더만 내주는 웹 앱이면 교육부 칸에 적어 주세요.`);
    if (err && err.kind === 'dup') return stop(`이 웹 앱의 구글 계정에 같은 이름의 캘린더${err.names.length ? ` <b>${err.names.map(esc).join(', ')}</b>` : ''}가 둘 이상 있어 읽지 않았습니다. 구글 캘린더에서 이름을 서로 다르게 바꾼 뒤 다시 연결을 눌러 주세요.`);
    if (err && err.kind === 'data') return stop('이 주소에서 답은 왔지만 일정의 날짜를 알 수 없습니다. <b>넣을 코드 보기</b>의 코드로 바꾸고, ' + again);
    if (err && err.kind === 'perm') return stop(`이 웹 앱의 구글 계정에서 캘린더 <b>${err.names.map(esc).join(', ')}</b>을(를) 찾지 못했습니다. 그 계정에 ${nm} 캘린더가 공유되어 있는지, 코드 맨 위 ${list}의 이름이 구글 캘린더 왼쪽에 보이는 이름과 똑같은지 확인하고, ${again}`);
    if (!got) return stop('이 주소에서 일정을 읽지 못했습니다. 배포할 때 <b>액세스 권한: 모든 사용자</b>로 했는지, 주소가 <b>/exec</b>로 끝나는지 확인해 주세요. 코드를 고친 뒤에는 <b>배포 관리 → 수정 → 새 버전</b>으로 다시 배포해야 바뀝니다.');
    if (!got.inMonth && got.unsure) return stop('일정을 모두 확인하지 못했습니다 — 날짜가 없거나 너무 많은 일정이 앞에 있어 이번 달 일정을 살펴보지 못했습니다. 연결하지 않았습니다. 구글 캘린더에서 그 일정을 정리하거나, 코드 맨 위 캘린더 이름이 맞는지 확인해 주세요.');   // 확인하지 못한 채 0건으로 저장하지 않는다(11차 발견 270)
    if (got.missing.length) return stop(`캘린더 <b>${got.missing.map(esc).join(', ')}</b>을(를) 찾지 못했습니다. 코드 맨 위 ${list}의 이름을 구글 캘린더 왼쪽에 보이는 이름과 똑같이 적고, ${again}`);
    const was = DB.cal, c = calParts(DB.cal); DB.cal = side === 'e' ? calJoin(c.a, u) : calJoin(u, c.e); Cal.reset(); const ok = await commit(); if (!ok) DB.cal = was;
    render(); if (!ok) return;
    $('#pv-cal').innerHTML = `<div class="pv">${nm} 캘린더를 연결했습니다. 이번 달 일정 <b>${got.inMonth}건</b>을 읽었습니다${got.events.length > got.inMonth ? `(앞뒤 달까지 ${got.events.length}건)` : ''}.${got.bad ? ` <b>날짜를 알 수 없어 넣지 못한 일정이 ${got.bad}건</b> 있습니다(구글 캘린더에서 그 일정을 확인해 주세요).` : ''}${got.oddT ? ` 시각을 알 수 없어 시각 없이 적은 일정이 ${got.oddT}건 있습니다(날짜는 그대로)${got.oddE && got.odd && got.oddT + got.oddE > got.odd ? ` — 그중 ${got.oddT + got.oddE - got.odd}건은 끝 날짜도 알 수 없습니다` : ''}.` : ''}${got.oddE ? ` 끝 날짜를 알 수 없어 시작한 날에만 적은 일정이 ${got.oddE}건 있습니다.` : ''}${got.over ? ` 일정이 너무 많아 ${got.over}건은 넣지 못했습니다.` : ''}${got.unseen ? ` 받은 줄이 너무 많아 ${got.unseen}줄은 살펴보지 못했습니다.` : ''}${got.twice && got.twice.length ? ` 같은 캘린더를 두 번 적은 줄(${got.twice.map(esc).join(', ')})은 한 번만 읽습니다.` : ''} 교적 카드의 처음 화면에서 확인하세요.</div>`; toast(`${nm} 월간 계획을 연결했습니다.`);
  },
  'd-cal-off': async el => { if (DEMO) return toast('체험판에서는 캘린더 연결을 바꾸지 않습니다.', 'bad'); const side = el.dataset.side === 'e' ? 'e' : 'a', was = DB.cal, c = calParts(DB.cal); DB.cal = side === 'e' ? calJoin(c.a, '') : calJoin('', c.e); Cal.reset(); const ok = await commit(); if (!ok) DB.cal = was; render(); if (ok) toast(`${calSideName(side)} 월간 계획 연결을 끊었습니다.`); },
  'd-cal-code': async () => {
    const box = $('#pv-cal');
    try {
      const r = await fetch('calendar-bridge.gs', { cache: 'no-store' }); if (!r.ok) throw new Error('http'); const t = await r.text();
      box.innerHTML = '<div class="pv"><div class="row"><b>Apps Script에 붙여넣을 코드</b><button class="btn sm" id="cal-copy" style="margin-left:auto">복사</button></div><textarea class="paste code" id="cal-code" readonly spellcheck="false" aria-label="Apps Script에 붙여넣을 코드"></textarea></div>';
      $('#cal-code').value = t;
      $('#cal-copy').onclick = async () => { try { await navigator.clipboard.writeText(t); toast('코드를 복사했습니다.'); } catch (e) { $('#cal-code').select(); toast('칸 안의 코드를 모두 골랐습니다. Ctrl+C로 복사하세요.'); } };
    } catch (e) { box.innerHTML = '<div class="pv w">코드를 불러오지 못했습니다. 인터넷을 확인해 주세요.</div>'; }
  },
  'd-wipe': async () => {
    const word = '모두 지우기';
    const a = await new Promise(res => {
      openModal(`<h2>교적부를 모두 지울까요?</h2><div class="modal-body"><p>${DB.houses.length}가정 · ${DB.people.length}명 · 심방 기록 ${DB.visits.length}건${scanCount()[1] ? ` · 실물 카드 ${scanCount()[1]}쪽` : ''}을 모두 지웁니다(명부 · 출석부 · 보고서는 그대로 둡니다). <b>되돌릴 수 없습니다.</b>${Store.kind === 'fire' ? ' 함께 쓰는 모든 분의 화면에서 사라집니다.' : ''}</p><p>정말 지우려면 아래 칸에 <b>${word}</b>라고 적어 주세요.</p><input id="wipe-in" class="search" autocomplete="off" autofocus aria-label="확인 글자"></div><div class="modal-btns"><button class="btn danger" id="wipe-go" disabled>모두 지우기</button><button class="btn ghost" id="wipe-x">취소</button></div>`);
      modalResolve = res; $('#wipe-in').oninput = e => { $('#wipe-go').disabled = e.target.value.trim() !== word; }; $('#wipe-go').onclick = () => closeModal(true); $('#wipe-x').onclick = () => closeModal(null);
    });
    if (!a) return;
    DB.houses = []; DB.people = []; DB.visits = []; Object.assign(S, { hid: null, mid: null, r: null, q: '' }); const ok = await commit(); render(); if (ok) toast('모두 지웠습니다.');
  },
});
