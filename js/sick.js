'use strict';
/* ---------- 환우: 명단의 "환우" 단추 · 환우 명단 불러오기(2026-12-22 교역자: "목장편성표와 동일한 표로 환우 명단 표가 있습니다. 명단 탭에 환우 단추를 달고 구분하게 하고, hwp든 exel이든 word이든 표를 불러올 수 있도록 하세요") ----------
   표의 칸(2026-12-22 교역자): 목장 · 총무 · 셀 · 리더 · 환우 · 내용 · 전화번호. 내용에 적힌 요양원 · 병원 · 자택은 장소(sickAt) 칸으로 옮긴다.
   사람의 sick 칸에 글이 있으면 환우다. 병명 · 형편을 적고, 적을 것이 없으면 "환우". 비우면 명단에서 빠진다.
   파일은 이 브라우저 안에서만 읽는다. 넣기 전에 누구로 읽었는지 보여 주고, 고른 분만 넣는다 */
/* 한글 · 워드의 표 → 엑셀과 같은 줄 · 칸. 세로로 합친 칸은 엑셀을 읽을 때처럼 아래 칸에도 같은 글을 둔다 */
const cellRows = t => { const n = Math.max(0, ...t.cells.map(c => c.row + c.rs)), w = Math.max(0, ...t.cells.map(c => c.col + c.cs)), g = Array.from({ length: n }, () => Array(w).fill('')); t.cells.forEach(c => { for (let r = c.row; r < c.row + c.rs; r++) g[r][c.col] = c.text || ''; }); return g; };
function docxDoc(files) {
  const f = files.get('word/document.xml'); if (!f) throw new Error('워드(.docx) 파일이 아닙니다.'); const X = new DOMParser().parseFromString(new TextDecoder('utf-8').decode(f), 'application/xml'), kids = (el, n) => (el ? [...el.children].filter(x => x.localName === n) : []), at = (el, n) => { const a = el && [...el.attributes].find(x => x.localName === n); return a ? a.value : ''; };
  const flat = el => [...el.children].flatMap(x => (x.localName === 'sdt' || x.localName === 'sdtContent' || x.localName === 'ins' || x.localName === 'customXml' ? flat(x) : [x])), text = p => [...p.getElementsByTagName('*')].map(x => (x.localName === 't' ? x.textContent : x.localName === 'tab' || x.localName === 'br' ? ' ' : '')).join('');   // 지운 글(변경 추적의 delText)은 들어가지 않는다
  const tables = [...X.getElementsByTagName('*')].filter(x => x.localName === 'tbl' && (() => { for (let q = x.parentElement; q; q = q.parentElement) if (q.localName === 'tbl') return false; return true; })()).map(tb => {
    const cells = [], open = new Map(); flat(tb).filter(x => x.localName === 'tr').forEach((tr, row) => { let col = +at(kids(kids(tr, 'trPr')[0], 'gridBefore')[0], 'val') || 0; flat(tr).filter(x => x.localName === 'tc').forEach(tc => { const pr = kids(tc, 'tcPr')[0], cs = +at(kids(pr, 'gridSpan')[0], 'val') || 1, vm = kids(pr, 'vMerge')[0], go = vm && at(vm, 'val') !== 'restart', up = open.get(col);
      if (go && up) up.rs++; else { const c = { row, col, cs, rs: 1, text: flat(tc).filter(x => x.localName === 'p').map(text).join('\n') }; cells.push(c); if (vm) open.set(col, c); else open.delete(col); } col += cs; }); }); return { cells }; });
  return { tables };
}
/* 내용에서 장소를 떼어 낸다: "골절, 은평 성모병원 302호 입원" → 내용 "골절, 입원" · 장소 "은평 성모병원 302호". 병원만 따로 띄어 적었으면("세브란스 병원") 앞말을 붙인다 */
const SK_AT = /(?:요양\s?병원|요양\s?원|요양\s?센터|요양\s?시설|재활\s?병원|대학\s?병원|한방\s?병원|병원|의료원|한의원|의원|호스피스|재활원|실버타운|보호센터|복지원|양로원|중환자실|응급실|자택|본가|재가|집)/, SK_LOC = /^(서울|경기|인천|부산|대구|대전|광주|울산|세종|강원|충북|충남|전북|전남|경북|경남|제주|은평|서대문|마포|종로|신촌|강남|강북|강서|강동|일산|고양|파주|김포|의정부|양주|분당|수원|성남|용인|안양|부천|구로|노원|[가-힣]{1,4}(시|군|구|읍|면|동))$/;
function skPlace(v) {
  const at = []; let s = String(v || '').replace(/\s+/g, ' ').trim();
  s = s.replace(new RegExp('(^|[\\s,.·/(:;→-])((?:[가-힣A-Za-z0-9]+\\s)?)([가-힣A-Za-z0-9]*?)(' + SK_AT.source.slice(3, -1) + ')((?:\\s?\\d+\\s?(?:층|호실?|병동|병실))*)(?:에서|으로|에|로)?(?=$|[\\s,.·/):;→-]|입원|퇴원|요양|치료|통원|수술|계심|거주)', 'g'), (a, pre, w, head, kw, room) => {
    if (/^(집|자택|본가|재가|중환자실|응급실)$/.test(kw) && head) return a; if (/^(국회|구|시|도|군)$/.test(head) && kw === '의원') return a;
    const word = w.trim(), join = word && (SK_LOC.test(word) || (!head && !/^(집|자택|본가|재가)$/.test(kw) && word.length > 1 && !SK_ILL.test(word) && !/(중|후|전|예정|및|현재|계속|받음|다시|매주|매일|\d)$/.test(word))); at.push(`${join ? word + ' ' : ''}${head}${kw}${room}`.replace(/\s+/g, ' ').trim()); return `${pre}${join ? '' : w}`; });
  return { t: s.replace(/[(（]\s*[)）]/g, ' ').replace(/\s+/g, ' ').replace(/\s+([,.)])/g, '$1').replace(/([,·/])(?:\s*[,·/])+/g, '$1').replace(/^[\s,.·/:;→-]+|[\s,·/:;→-]+$/g, ''), at: [...new Set(at)].join(' · ') };
}
/* 표가 든 파일(엑셀 · CSV · 한글 .hwp .hwpx · 워드 .docx) → [{ name, rows }] */
const SHEET_ACCEPT = '.xlsx,.xls,.csv,.hwp,.hwpx,.docx';
async function readTables(f) {
  if (/\.(xlsx|xls|xlsm|csv)$/i.test(f.name)) return readSheetFile(f, true); if (/\.doc$/i.test(f.name)) throw new Error('옛 워드 파일(.doc)은 읽지 못합니다. 워드나 한글에서 .docx로 저장해 다시 골라 주세요.'); if (!/\.(hwp|hwpx|docx)$/i.test(f.name)) throw new Error('엑셀 · 한글(.hwp · .hwpx) · 워드(.docx) 파일을 골라 주세요.');
  let X; try { X = await loadXLSX(); } catch (e) { throw new Error('파일 읽는 도구를 불러오지 못했습니다. 인터넷을 확인해 주세요.'); }
  const u8 = new Uint8Array(await f.arrayBuffer()), doc = /\.docx$/i.test(f.name) ? docxDoc(hwpOpen(X.CFB, u8)) : hwpRead(X.CFB, u8, f.name), L = doc.tables.filter(t => t.cells.length).map((t, i) => ({ name: `표 ${i + 1}`, rows: cellRows(t) })); if (!L.length) throw new Error('이 파일에는 표가 없습니다.'); return L;
}

/* 표 → [{ name, title, yr, note, mok, cell, role }]. 목장편성표와 같은 꼴(목장장 · 총무 · 셀 · 셀 리더 · 환우 이름들)과, 이름 · 병명 칸이 있는 표를 읽는다.
   목장장 · 총무 · 셀 리더 칸의 분은 돌보는 분이므로 환우로 넣지 않는다(role = 'l') */
const SK_LAB = [['cell', /^(셀|구역|셀번호)$/], ['lead', /^(목장장|총무|셀?리더|셀장|부?리더|담당자?|교구장|구역장|인도자)$/], ['mok', /^(목장|교구|소속|부서)$/], ['birth', /^(생년월일|생일|생년)$/], ['name', /^(이름|성명|성도명?|환우.{0,4}|환자.{0,4}|셀원|목원|명단|대상자?)$/], ['title', /^(직분|직책)$/], ['phone', /^(전화|전화번호|연락처|휴대폰|휴대폰번호|휴대전화|핸드폰|핸드폰번호)$/], ['at', /^(장소|시설|계신곳|병원|병원명|요양원)$/], ['note', /(병명|질병|질환|증상|상태|상황|내용|형편|현황|비고|기도|입원|수술|치료|메모|기타|특이)/]];
const skLab = v => { const t = mkTxt(v).replace(/[\s()（）]/g, ''); if (!t || t.length > 10) return ''; if (/^(환우|환자)(내용|상태|현황|상황|병명|기도.*)$/.test(t)) return 'note'; const x = SK_LAB.find(([, re]) => re.test(t)); return x ? x[0] : ''; };
const SK_SUR = /^[김이박최정강조윤장임한오서신권황안송류유홍전고문양손배백허남심노하곽성차주우구나민진지엄채원천방공현함변염여추도소석선설마길연위표명기반왕금옥육인맹제모탁국어은편용]/, SK_ILL = /(혈압|수술|골절|투병|치료|입원|퇴원|통증|암|증|병|염|당뇨|디스크|허리|무릎|어깨|관절|회복|요양|항암|투석|재활|검사|심장|신장|간경화|치매|낙상|임신|출산|폐렴|간염|중풍|졸중|경색|출혈|종양|결핵|장애|마비|부전|몸살|감기|파킨슨|복통|두통|당뇨|노환|쇠약)$/;
/* 한 칸의 이름들. 이름 뒤의 괄호 · 줄표 뒤 · 이름으로 볼 수 없는 말은 그분의 형편으로 읽는다 */
function skNames(v, sure) {   // sure: 제목이 "환우 · 이름"인 칸 — 줄의 첫 말은 언제나 이름이다
  const out = [], odd = []; mkTxt(v).split(/[\n,，、;]+/).forEach(line => { let last = null; const say = t => { t = t.replace(/^[\s:：\-–—]+|[\s:：\-–—]+$/g, ''); if (!t) return; if (last) last.note = [last.note, t].filter(Boolean).join(' '); else odd.push(t); };
    (line.match(/[(（][^)）]*[)）]?|[^\s(（]+/g) || []).forEach(t => {
      if (/^[(（]/.test(t)) { const h = t.replace(/^[(（]|[)）]$/g, '').trim(), y = /^((?:19|20)?\d{2})\s*(년생|년|생)?$/.exec(h); if (y && last) last.yr = y[1]; else if (last && SK_TI.test(h)) last.title = h; else say(h); return; }
      t = t.replace(/^[·ㆍ/•○●▶\-–—]+(?=[가-힣])/, ''); const bits = t.split(/[·ㆍ/:：]/), multi = bits.length > 1 && bits.every(b => /^[가-힣]{2,4}$/.test(b) && skIs(b)); (multi ? bits : bits.length > 1 && !last ? [bits[0], bits.slice(1).join('·')] : [t]).filter(Boolean).forEach(w => {
        if (SK_TI.test(w)) { if (last && !last.title && !last.note) last.title = w.replace(/님$/, ''); else say(w); return; } const s = titleSplit(w), n = s ? s[0] : w.replace(/님$/, '');
        if (/^[가-힣]{2,5}[A-Za-z0-9]?$/.test(n) && (skIs(n) || (!last && (sure || !SK_ILL.test(n))) || (last && n.length === 3 && SK_SUR.test(n) && !SK_ILL.test(n)))) out.push(last = { name: n, title: s ? s[1] : '', yr: '', note: '' }); else say(w); }); }); });
  return { out, odd };
}
const SK_TI = /^(원로|은퇴|시무|안수|서리|명예|임명)?(장로|권사|집사|목사|전도사|강도사|성도|사모|선교사|청년|학생)님?$/;
let skSet = new Set(); const skIs = n => skSet.has(n);
const skTel = v => { const t = String(v || '').trim(); return normPhone(/^10\d{8}$/.test(t) ? '0' + t : t); };   // 엑셀이 앞의 0을 지운 휴대폰 번호
function skRead(rows) {
  const list = [], odd = []; let col = {}, cur = 0; const T = rows.map(r => [...r].map(mkTxt)), labs = T.map(r => r.map(skLab)), many = i => labs[i].filter(Boolean).length > 1, any = labs.some((r, i) => many(i)), isHead = i => many(i) || (!any && labs[i].filter(Boolean).length === 1 && labs[i].includes('name')), hasHead = T.some((r, i) => isHead(i)), codeAt = (() => { for (const r of rows) { const i = [...r].findIndex(v => mkCode(v)); if (i >= 0) return i; } return -1; })();
  if (!hasHead && codeAt >= 0) { col[codeAt] = 'cell'; [codeAt - 2, codeAt - 1, codeAt + 1].forEach(i => { if (i >= 0) col[i] = 'lead'; }); }
  const put = (v, x, sure) => { const n = skNames(v, sure); n.odd.forEach(t => odd.push(t)); n.out.forEach(y => list.push(Object.assign(y, x))); return n.out; };
  T.forEach((r, i) => {
    if (isHead(i)) { if (!i || !isHead(i - 1)) col = {}; labs[i].forEach((l, c) => { if (l) col[c] = l; else if (c && col[c - 1] === 'name' && !r[c] && !col[c]) col[c] = 'name'; }); return; }   // 이름 칸의 제목이 옆으로 합쳐져 있으면 그 칸들도 이름 if (!r.some(Boolean)) return;
    const names = Object.keys(col).filter(c => col[c] === 'name').map(Number), cc = Object.keys(col).find(c => col[c] === 'cell'), code = mkCode(cc == null ? (codeAt >= 0 ? rows[i][codeAt] : '') : rows[i][cc]), hm = r.map(v => /^(\d{1,2})\s*목장/.exec(v)).find(Boolean); const mk = Object.keys(col).filter(c => col[c] === 'mok').map(c => /^(\d{1,2})(\s*목장)?$/.exec(r[c])).find(Boolean); if (code) cur = code[0]; else if (mk || hm) cur = +(mk || hm)[1];
    const x = { mok: cur, cell: code ? code.join('-') : '' }, leads = Object.keys(col).filter(c => col[c] === 'lead').map(Number), last = Math.max(-1, ...leads, cc == null ? -1 : +cc), use = names.length ? names : r.map((v, c) => c).filter(c => c > last && !col[c]);
    leads.forEach(c => put(r[c].replace(/^\d{1,2}\s*목장\s*/, ''), Object.assign({ role: 'l' }, x)));
    /* 한 줄에 이름이 하나인 표: 병명 · 형편 칸을 그분의 것으로. 이름 칸이 합쳐져 여러 분이면 누구 것인지 모르므로 따로 알린다 */
    const got = use.flatMap(c => put(names.length || !/^\d{1,2}\s*목장$/.test(r[c]) ? r[c] : '', Object.assign({ role: 'm' }, x), names.length > 0)), of = l => Object.keys(col).filter(c => col[c] === l).map(c => r[c]).filter(Boolean).join(' · ').replace(/\s+/g, ' '), nt = of('note'); if (got.length === 1) { const g = got[0]; g.note = [g.note, nt].filter(Boolean).join(' · '); if (!g.title) g.title = of('title'); g.birth = normDate(of('birth')); g.phone = skTel(of('phone')); g.at = of('at'); }
    else if (got.length) { /* 한 칸에 여러 분을 줄로 나누어 적었으면 내용 · 전화도 줄끼리 짝짓는다 */ const by = l => { const L = Object.keys(col).filter(c => col[c] === l).map(c => String(r[c]).split('\n').map(t => t.trim())).find(L => L.some(Boolean)); return L && L.length === got.length ? L : null; }, A = by('note'), B = by('phone'), C = by('at'); got.forEach((g, j) => { if (A) g.note = [g.note, A[j]].filter(Boolean).join(' · '); if (B) g.phone = skTel(B[j]); if (C) g.at = C[j]; }); if (!A && nt) odd.push(nt); }
    else if (nt) odd.push(nt);
    got.forEach(g => { const q = skPlace(g.note); g.note = q.t; g.at = [g.at, q.at].filter(Boolean).join(' · '); }); });
  return { list, odd };
}
/* 이름 → 카드: 재적인 분 가운데서. 생년월일 · 태어난 해 · 직분 · 셀 · 목장으로 좁힌다 */
function skMatch(x) {
  const all = DB.people.filter(p => !p.shadow && p.name && nameKey(p) === x.name); let c = all.filter(p => p.status === '재적'); const lost = !c.length ? all[0] : null, nar = f => { if (c.length < 2) return; const y = c.filter(f); if (y.length) c = y; };
  if (/^\d{4}/.test(x.birth || '')) nar(p => p.birth && (p.birth.startsWith(x.birth) || x.birth.startsWith(p.birth))); if (x.phone) nar(p => p.phone === x.phone); if (x.yr) nar(p => (p.birth || '').slice(0, 4).endsWith(x.yr)); if (x.title) nar(p => { const o = officeKind(p.office); return o && (o.endsWith(x.title) || x.title.endsWith(o)); }); if (x.cell) nar(p => p.parish === `${x.mok}목장` && p.group === cellOfCode(x.cell)); if (x.mok) nar(p => p.parish === `${x.mok}목장`);
  return { c, lost };
}
function skPlan(L) {
  const P = { put: [], pick: [], make: [], lost: [], lead: [], odd: [...new Set(L.flatMap(s => s.odd))] }, seen = new Map(), mem = new Set(L.flatMap(s => s.list).filter(x => x.role === 'm').map(x => x.name));
  L.flatMap(s => s.list).forEach(x => { if (x.role === 'l') { if (!mem.has(x.name) && !P.lead.includes(x.name)) P.lead.push(x.name); return; } const m = skMatch(x); if (m.c.length === 1) { const id = m.c[0].id, y = seen.get(id); if (y) { if (x.note && !y.note.includes(x.note)) y.note = [y.note, x.note].filter(Boolean).join(' · '); y.at = y.at || x.at; y.phone = y.phone || x.phone; return; } seen.set(id, x); P.put.push(Object.assign(x, { p: m.c[0] })); } else if (m.c.length) P.pick.push(Object.assign(x, m)); else if (m.lost) P.lost.push(Object.assign(x, m)); else if (!P.make.some(y => y.name === x.name && y.mok === x.mok && y.cell === x.cell)) P.make.push(x); });
  const off1 = (a, b) => a.length === b.length && a.length > 2 && [...a].filter((c, i) => c !== b[i]).length === 1; P.make.forEach(x => { x.near = DB.people.filter(p => !p.shadow && p.status === '재적' && off1(nameKey(p), x.name)).slice(0, 6); x.dbl = P.make.some(y => y !== x && y.name === x.name); });
  const inF = new Set([...seen.keys(), ...P.pick.flatMap(x => x.c.map(p => p.id))]); P.rest = DB.people.filter(p => !p.shadow && p.sick && p.status === '재적' && !inF.has(p.id)); return P;
}
async function skLoad(f) {
  skSet = new Set(DB.people.filter(p => !p.shadow && p.name).map(nameKey)); const L = (await readTables(f)).map(s => skRead(s.rows)), P = skPlan(L); if (!P.put.length && !P.pick.length && !P.make.length && !P.lost.length) throw new Error('표에서 이름을 찾지 못했습니다. 이름이 적힌 표인지 확인해 주세요.');
  const at = x => unitOfCode(x.cell) || (x.mok ? `${x.mok}목장` : ''), note = x => (x.note ? ` — ${esc(x.note)}` : '') + (x.at ? ` <span class="tg">${esc(x.at)}</span>` : ''), tel = x => (x.phone && !(x.p && x.p.phone) ? ` <span class="hint">${esc(x.phone)}</span>` : x.phone && x.p && x.p.phone !== x.phone ? ` <span class="hint">전화가 카드와 다름(${esc(x.phone)})</span>` : ''), sel = (k, i, o, lab) => `<select data-${k}="${i}" aria-label="${esc(lab)}">${o.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join('')}</select>`;
  const known = new Set(DB.people.map(p => p.id)), wait = ask('환우 명단 불러오기', `<div class="pv-from">${esc(f.name)}</div>
    ${P.put.length ? `<div class="pv-near"><b>환우로 넣을 분 ${P.put.length}명</b><ul class="pv-scroll mk-new">${P.put.map((x, i) => `<li><label><input type="checkbox" data-skp="${i}" checked> <b>${esc(x.p.name)}</b> ${esc([x.p.office, isSchool(x.p) ? x.p.dept : [x.p.parish, x.p.group].filter(Boolean).join(' ')].filter(Boolean).join(' · '))}${note(x)}${tel(x)}</label></li>`).join('')}</ul></div>` : ''}
    ${P.pick.length ? `<div class="pv-near"><b>누구인지 골라 주세요</b>${P.pick.map((x, i) => `<label class="mk-p"><span><b>${esc(x.name)}</b> ${esc(at(x))}${note(x)}</span>${sel('skc', i, [['', '넣지 않음'], ...pickRows(x.c).map(([q, t]) => [q.id, t])], x.name)}</label>`).join('')}</div>` : ''}
    ${P.make.some(x => x.near.length) ? `<div class="pv-near"><b>잘못 적은 이름인지 봐 주세요</b><div class="hint">교적부에 없는데 한 글자만 다른 분이 있습니다.</div>${P.make.map((x, i) => (x.near.length ? `<label class="mk-p"><span><b>${esc(x.name)}</b> ${esc(at(x))}${note(x)}</span>${sel(`skm`, i, [['', '넣지 않음'], ...(ME.all ? [['new', '새 카드 만들기']] : []), ...pickRows(x.near).map(([q, t]) => [q.id, `${q.name}님임 · ${t}`])], x.name)}</label>` : '')).join('')}</div>` : ''}
    ${(n => (!n ? '' : !ME.all ? `<p class="hint">교적부에 없는 이름: ${esc(P.make.filter(x => !x.near.length).map(x => x.name).join(', '))}</p>` : `<div class="pv-near"><b>카드가 없는 분 — 새 카드 만들기</b><div class="hint">표시한 분은 장년부 새 카드를 만들어 환우로 넣습니다. 성별 · 생년월일은 만든 뒤 채워 주세요.</div><label><input type="checkbox" id="sk-all"> <b>모두 표시</b></label><ul class="pv-scroll mk-new">${P.make.map((x, i) => (x.near.length ? '' : `<li><label><input type="checkbox" data-skn="${i}"${x.dbl ? '' : ' checked'}> <b>${esc(x.name)}</b> ${esc(at(x))}${note(x)}${tel(x)}${x.dbl ? ' <span class="hint">두 곳에 적혀 있음 — 다른 두 분일 때만 모두 표시하세요</span>' : ''}</label></li>`)).join('')}</ul></div>`))(P.make.filter(x => !x.near.length).length)}
    ${P.lost.length ? `<p class="hint">재적이 아니어서 넣지 않는 분: ${esc(P.lost.map(x => `${x.name}(${x.lost.status})`).join(', '))}</p>` : ''}${P.lead.length ? `<p class="hint">총무 · 리더(목장장) 칸의 ${P.lead.length}명은 환우로 넣지 않습니다.</p>` : ''}${P.odd.length ? `<p class="hint">누구의 것인지 읽지 못한 글: ${esc(P.odd.slice(0, 15).join(', '))}${P.odd.length > 15 ? ' …' : ''}</p>` : ''}
    ${P.rest.length ? `<label class="chk"><input type="checkbox" id="sk-rest"> 이 표에 없는 환우 <b>${P.rest.length}명</b>은 환우에서 빼기 <span class="hint">(${esc(P.rest.slice(0, 5).map(p => p.name).join(' · '))}${P.rest.length > 5 ? ' …' : ''})</span></label>` : ''}`,
    [{ label: '환우로 넣기', cls: 'primary', val: () => ({ p: $$('#modal [data-skp]').filter(c => c.checked).map(c => +c.dataset.skp), c: $$('#modal [data-skc]').map(s => s.value), m: $$('#modal [data-skm]').map(s => [+s.dataset.skm, s.value]), n: $$('#modal [data-skn]').filter(c => c.checked).map(c => +c.dataset.skn), rest: !!($('#sk-rest') && $('#sk-rest').checked) }) }, { label: '취소', cls: 'ghost', val: null }], true);
  { const a = $('#sk-all'), L = $$('#modal [data-skn]'), see = () => { if (!a) return; const n = L.filter(c => c.checked).length; a.checked = n === L.length; a.indeterminate = n > 0 && n < L.length; }; if (a) a.onchange = () => { L.forEach(c => { c.checked = a.checked; }); }; L.forEach(c => { c.onchange = see; }); see(); }
  const res = await wait; if (!res) return;
  const todo = new Map(), put = (id, x) => { if (IDX.person.get(id)) todo.set(id, x); }, make = res.n.map(i => P.make[i]); res.p.forEach(i => put(P.put[i].p.id, P.put[i])); res.c.forEach((v, i) => { if (v) put(v, P.pick[i]); }); res.m.forEach(([i, v]) => { if (v === 'new') make.push(P.make[i]); else if (v) put(v, P.make[i]); });
  const dup = make.find(x => DB.people.some(p => !p.shadow && !known.has(p.id) && nameKey(p) === x.name)); if (dup) return toast(`${dup.name}님의 카드가 그 사이 생겼습니다. 파일을 다시 골라 주세요.`, 'bad', 7000);
  const rest = res.rest ? P.rest.map(p => IDX.person.get(p.id)).filter(p => p && !todo.has(p.id)) : [], ps = [...todo.keys()].map(id => IDX.person.get(id)).concat(rest), bs = ps.map(p => clone(p)); if (!ps.length && !make.length) return toast('고른 분이 없습니다.');
  todo.forEach((x, id) => { const p = IDX.person.get(id); p.sick = x.note || (x.at ? '' : p.sick) || '환우'; if (x.at || x.note) p.sickAt = x.at || ''; if (!p.phone && /^01/.test(x.phone || '')) p.phone = x.phone; touchH(p); }); rest.forEach(p => { p.sick = ''; p.sickAt = ''; touchH(p); });
  const made = make.map(x => { const h = H0(), p = Object.assign(P0(), { hid: h.id, name: x.name, rel: '세대주', dept: ADULT, status: '재적', parish: x.mok ? `${x.mok}목장` : '', group: cellOfCode(x.cell), office: normOffice(x.title || ''), birth: dateOK(x.birth) ? x.birth : '', sick: x.note || '환우', sickAt: x.at || '', phone: /^01/.test(x.phone || '') ? x.phone : '' }); if (x.phone && !p.phone) h.tel = x.phone; h.updated = nowISO(); DB.houses.push(h); DB.people.push(p); return p.id; });
  reindex(); undoPush(`환우 명단 ${ps.length + made.length}명`, bs, made); const done = commit(); skShow(made); if (await done) toast(`환우 ${todo.size + made.length}명을 넣었습니다${rest.length ? `(${rest.length}명은 뺌)` : ''}.${made.length ? ` 새 카드 ${made.length}장은 성별 · 생년월일을 여기서 바로 채우세요.` : ''} 잘못 넣었으면 "되돌리기"를 누르세요.`, '', 7000);
}
/* 환우 명단을 연다. 새로 만든 카드가 있으면 그분들만 모아 바로 고칠 수 있게("수정 끝"을 누르면 전체 환우) */
const skShow = made => { const away = S.view !== 'roster'; if (away) { S.r = null; S.view = 'roster'; } if (made && made.length && S.side !== 'a') setSide('a'); const ed = !!(S.r && S.r.edit), d = S.r && S.r.f.dept; setPreset('sick'); S.r.edit = ed; if (d != null) S.r.f.dept = d; if (made && made.length) { S.r.edit = true; S.r.hold = made.slice(); S.r.cols.splice(S.r.cols.indexOf('sex') + 1, 0, 'birth'); } render(); };
Object.assign(ACT, {
  'sk-in': () => { const f = document.createElement('input'); f.type = 'file'; f.accept = SHEET_ACCEPT; f.id = 'sk-file'; f.hidden = true; document.body.appendChild(f); f.onchange = async () => { const x = f.files[0]; f.remove(); if (!x) return; try { await skLoad(x); } catch (e) { toast(e.message || '파일을 읽지 못했습니다.', 'bad', 7000); } }; f.click(); },
  'sk-add': async () => {
    const id = await pickPerson('환우로 넣을 분', p => !!p.sick || p.status !== '재적'), p = id && IDX.person.get(id); if (!p) return;
    const v = await ask(`${p.name}님 — 환우`, '<div class="form2"><label>내용 <input id="sk-note" class="f" placeholder="예: 골절" autocomplete="off" autofocus></label><label>장소 <input id="sk-at" class="f" list="sk-atl" placeholder="예: 요양원 · 병원 · 자택" autocomplete="off"></label></div><datalist id="sk-atl"><option value="자택"><option value="병원"><option value="요양병원"><option value="요양원"></datalist>', [{ label: '환우로 넣기', cls: 'primary', val: () => { const q = skPlace($('#sk-note').value), a = $('#sk-at').value.trim(); return a ? { t: $('#sk-note').value.trim(), at: a } : { t: q.t, at: q.at }; } }, { label: '취소', cls: 'ghost', val: null }]); if (!v) return;
    const b = clone(p); p.sick = v.t || '환우'; p.sickAt = v.at; touchH(p); reindex(); undoPush(`${p.name} 환우`, [b]); const done = commit(); if (sideOf(p) !== S.side && ME.all) setSide(sideOf(p), true); skShow(); if (await done) toast(`${p.name}님을 환우로 넣었습니다.`); },
});
