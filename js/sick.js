'use strict';
/* ---------- 환우: 명단의 "환우" 단추 · 환우 명단 불러오기(2026-12-22 교역자: "목장편성표와 동일한 표로 환우 명단 표가 있습니다. 명단 탭에 환우 단추를 달고 구분하게 하고, hwp든 exel이든 word이든 표를 불러올 수 있도록 하세요") ----------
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
/* 표가 든 파일(엑셀 · CSV · 한글 .hwp .hwpx · 워드 .docx) → [{ name, rows }] */
const SHEET_ACCEPT = '.xlsx,.xls,.csv,.hwp,.hwpx,.docx';
async function readTables(f) {
  if (/\.(xlsx|xls|xlsm|csv)$/i.test(f.name)) return readSheetFile(f, true); if (/\.doc$/i.test(f.name)) throw new Error('옛 워드 파일(.doc)은 읽지 못합니다. 워드나 한글에서 .docx로 저장해 다시 골라 주세요.'); if (!/\.(hwp|hwpx|docx)$/i.test(f.name)) throw new Error('엑셀 · 한글(.hwp · .hwpx) · 워드(.docx) 파일을 골라 주세요.');
  let X; try { X = await loadXLSX(); } catch (e) { throw new Error('파일 읽는 도구를 불러오지 못했습니다. 인터넷을 확인해 주세요.'); }
  const u8 = new Uint8Array(await f.arrayBuffer()), doc = /\.docx$/i.test(f.name) ? docxDoc(hwpOpen(X.CFB, u8)) : hwpRead(X.CFB, u8, f.name), L = doc.tables.filter(t => t.cells.length).map((t, i) => ({ name: `표 ${i + 1}`, rows: cellRows(t) })); if (!L.length) throw new Error('이 파일에는 표가 없습니다.'); return L;
}

/* 표 → [{ name, title, yr, note, mok, cell, role }]. 목장편성표와 같은 꼴(목장장 · 총무 · 셀 · 셀 리더 · 환우 이름들)과, 이름 · 병명 칸이 있는 표를 읽는다.
   목장장 · 총무 · 셀 리더 칸의 분은 돌보는 분이므로 환우로 넣지 않는다(role = 'l') */
const SK_LAB = [['cell', /^(셀|구역|셀번호)$/], ['lead', /^(목장장|총무|셀?리더|셀장|부?리더|담당자?|교구장|구역장|인도자)$/], ['mok', /^(목장|교구|소속|부서)$/], ['birth', /^(생년월일|생일|생년)$/], ['name', /^(이름|성명|성도명?|환우.{0,4}|환자.{0,4}|셀원|목원|명단|대상자?)$/], ['title', /^(직분|직책)$/], ['note', /(병명|질병|질환|증상|상태|상황|내용|형편|현황|비고|기도|병원|입원|수술|치료|메모|기타|특이)/]];
const skLab = v => { const t = mkTxt(v).replace(/[\s()（）]/g, ''); if (!t || t.length > 10) return ''; if (/^(환우|환자)(내용|상태|현황|상황|병명|기도.*)$/.test(t)) return 'note'; const x = SK_LAB.find(([, re]) => re.test(t)); return x ? x[0] : ''; };
const SK_SUR = /^[김이박최정강조윤장임한오서신권황안송류유홍전고문양손배백허남심노하곽성차주우구나민진지엄채원천방공현함변염여추도소석선설마길연위표명기반왕금옥육인맹제모탁국어은편용]/, SK_ILL = /(혈압|수술|골절|투병|치료|입원|퇴원|통증|암|증|병|염|당뇨|디스크|허리|무릎|어깨|관절|회복|요양|항암|투석|재활|검사|심장|신장|간경화|치매|낙상|임신|출산)$/;
/* 한 칸의 이름들. 이름 뒤의 괄호 · 줄표 뒤 · 이름으로 볼 수 없는 말은 그분의 형편으로 읽는다 */
function skNames(v) {
  const out = [], odd = []; mkTxt(v).split(/[\n,，、;]+/).forEach(line => { let last = null; const say = t => { t = t.replace(/^[\s:：\-–—]+|[\s:：\-–—]+$/g, ''); if (!t) return; if (last) last.note = [last.note, t].filter(Boolean).join(' '); else odd.push(t); };
    (line.match(/[(（][^)）]*[)）]?|[^\s(（]+/g) || []).forEach(t => {
      if (/^[(（]/.test(t)) { const h = t.replace(/^[(（]|[)）]$/g, '').trim(), y = /^((?:19|20)?\d{2})\s*(년생|년|생)?$/.exec(h); if (y && last) last.yr = y[1]; else if (last && SK_TI.test(h)) last.title = h; else say(h); return; }
      t = t.replace(/^[·ㆍ/•○●▶\-–—]+(?=[가-힣])/, ''); const bits = t.split(/[·ㆍ/:：]/), multi = bits.length > 1 && bits.every(b => /^[가-힣]{2,4}$/.test(b) && skIs(b)); (multi ? bits : bits.length > 1 && !last ? [bits[0], bits.slice(1).join('·')] : [t]).filter(Boolean).forEach(w => {
        if (SK_TI.test(w)) { if (last && !last.title && !last.note) last.title = w.replace(/님$/, ''); else say(w); return; } const s = titleSplit(w), n = s ? s[0] : w.replace(/님$/, '');
        if (/^[가-힣]{2,5}[A-Za-z0-9]?$/.test(n) && (skIs(n) || (!last && !SK_ILL.test(n)) || (last && n.length === 3 && SK_SUR.test(n) && !SK_ILL.test(n)))) out.push(last = { name: n, title: s ? s[1] : '', yr: '', note: '' }); else say(w); }); }); });
  return { out, odd };
}
const SK_TI = /^(원로|은퇴|시무|안수|서리|명예|임명)?(장로|권사|집사|목사|전도사|강도사|성도|사모|선교사|청년|학생)님?$/;
let skSet = new Set(); const skIs = n => skSet.has(n);
function skRead(rows) {
  const list = [], odd = []; let col = {}, cur = 0; const T = rows.map(r => [...r].map(mkTxt)), labs = T.map(r => r.map(skLab)), many = i => labs[i].filter(Boolean).length > 1, any = labs.some((r, i) => many(i)), isHead = i => many(i) || (!any && labs[i].filter(Boolean).length === 1 && labs[i].includes('name')), hasHead = T.some((r, i) => isHead(i)), codeAt = (() => { for (const r of rows) { const i = [...r].findIndex(v => mkCode(v)); if (i >= 0) return i; } return -1; })();
  if (!hasHead && codeAt >= 0) { col[codeAt] = 'cell'; [codeAt - 2, codeAt - 1, codeAt + 1].forEach(i => { if (i >= 0) col[i] = 'lead'; }); }
  const put = (v, x) => { const n = skNames(v); n.odd.forEach(t => odd.push(t)); n.out.forEach(y => list.push(Object.assign(y, x))); return n.out; };
  T.forEach((r, i) => {
    if (isHead(i)) { if (!i || !isHead(i - 1)) col = {}; labs[i].forEach((l, c) => { if (l) col[c] = l; else if (c && col[c - 1] === 'name' && !r[c] && !col[c]) col[c] = 'name'; }); return; }   // 이름 칸의 제목이 옆으로 합쳐져 있으면 그 칸들도 이름 if (!r.some(Boolean)) return;
    const names = Object.keys(col).filter(c => col[c] === 'name').map(Number), cc = Object.keys(col).find(c => col[c] === 'cell'), code = mkCode(cc == null ? (codeAt >= 0 ? rows[i][codeAt] : '') : rows[i][cc]), hm = r.map(v => /^(\d{1,2})\s*목장/.exec(v)).find(Boolean); if (code) cur = code[0]; else if (hm) cur = +hm[1];
    const x = { mok: cur, cell: code ? code.join('-') : '' }, leads = Object.keys(col).filter(c => col[c] === 'lead').map(Number), last = Math.max(-1, ...leads, cc == null ? -1 : +cc), use = names.length ? names : r.map((v, c) => c).filter(c => c > last && !col[c]);
    leads.forEach(c => put(r[c].replace(/^\d{1,2}\s*목장\s*/, ''), Object.assign({ role: 'l' }, x)));
    /* 한 줄에 이름이 하나인 표: 병명 · 형편 칸을 그분의 것으로. 이름 칸이 합쳐져 여러 분이면 누구 것인지 모르므로 따로 알린다 */
    const got = use.flatMap(c => put(names.length || !/^\d{1,2}\s*목장$/.test(r[c]) ? r[c] : '', Object.assign({ role: 'm' }, x))), of = l => Object.keys(col).filter(c => col[c] === l).map(c => r[c]).filter(Boolean).join(' · ').replace(/\s+/g, ' '), nt = of('note'); if (got.length === 1) { const g = got[0]; g.note = [g.note, nt].filter(Boolean).join(' · '); if (!g.title) g.title = of('title'); g.birth = normDate(of('birth')); } else if (nt) odd.push(nt); });
  return { list, odd };
}
/* 이름 → 카드: 재적인 분 가운데서. 생년월일 · 태어난 해 · 직분 · 셀 · 목장으로 좁힌다 */
function skMatch(x) {
  const all = DB.people.filter(p => !p.shadow && p.name && nameKey(p) === x.name); let c = all.filter(p => p.status === '재적'); const lost = !c.length ? all[0] : null, nar = f => { if (c.length < 2) return; const y = c.filter(f); if (y.length) c = y; };
  if (/^\d{4}/.test(x.birth || '')) nar(p => p.birth && (p.birth.startsWith(x.birth) || x.birth.startsWith(p.birth))); if (x.yr) nar(p => (p.birth || '').slice(0, 4).endsWith(x.yr)); if (x.title) nar(p => { const o = officeKind(p.office); return o && (o.endsWith(x.title) || x.title.endsWith(o)); }); if (x.cell) nar(p => p.group === x.cell); if (x.mok) nar(p => p.parish === `${x.mok}목장`);
  return { c, lost };
}
function skPlan(L) {
  const P = { put: [], pick: [], make: [], lost: [], lead: [], odd: [...new Set(L.flatMap(s => s.odd))] }, seen = new Map(), mem = new Set(L.flatMap(s => s.list).filter(x => x.role === 'm').map(x => x.name));
  L.flatMap(s => s.list).forEach(x => { if (x.role === 'l') { if (!mem.has(x.name) && !P.lead.includes(x.name)) P.lead.push(x.name); return; } const m = skMatch(x); if (m.c.length === 1) { const id = m.c[0].id, y = seen.get(id); if (y) { if (x.note && !y.note.includes(x.note)) y.note = [y.note, x.note].filter(Boolean).join(' · '); return; } seen.set(id, x); P.put.push(Object.assign(x, { p: m.c[0] })); } else if (m.c.length) P.pick.push(Object.assign(x, m)); else if (m.lost) P.lost.push(Object.assign(x, m)); else P.make.push(x); });
  const off1 = (a, b) => a.length === b.length && a.length > 2 && [...a].filter((c, i) => c !== b[i]).length === 1; P.make.forEach(x => { x.near = DB.people.filter(p => !p.shadow && p.status === '재적' && off1(nameKey(p), x.name)).slice(0, 6); });
  const inF = new Set([...seen.keys(), ...P.pick.flatMap(x => x.c.map(p => p.id))]); P.rest = DB.people.filter(p => !p.shadow && p.sick && p.status === '재적' && !inF.has(p.id)); return P;
}
async function skLoad(f) {
  skSet = new Set(DB.people.filter(p => !p.shadow && p.name).map(nameKey)); const L = (await readTables(f)).map(s => skRead(s.rows)), P = skPlan(L); if (!P.put.length && !P.pick.length && !P.make.length && !P.lost.length) throw new Error('표에서 이름을 찾지 못했습니다. 이름이 적힌 표인지 확인해 주세요.');
  const at = x => x.cell || (x.mok ? `${x.mok}목장` : ''), note = x => (x.note ? ` — ${esc(x.note)}` : ''), sel = (k, i, o, lab) => `<select data-${k}="${i}" aria-label="${esc(lab)}">${o.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join('')}</select>`;
  const known = new Set(DB.people.map(p => p.id)), res = await ask('환우 명단 불러오기', `<div class="pv-from">${esc(f.name)}</div>
    ${P.put.length ? `<div class="pv-near"><b>환우로 넣을 분 ${P.put.length}명</b><ul class="pv-scroll mk-new">${P.put.map((x, i) => `<li><label><input type="checkbox" data-skp="${i}" checked> <b>${esc(x.p.name)}</b> ${esc([x.p.office, isSchool(x.p) ? x.p.dept : [x.p.parish, x.p.group].filter(Boolean).join(' ')].filter(Boolean).join(' · '))}${note(x)}</label></li>`).join('')}</ul></div>` : ''}
    ${P.pick.length ? `<div class="pv-near"><b>누구인지 골라 주세요</b>${P.pick.map((x, i) => `<label class="mk-p"><span><b>${esc(x.name)}</b> ${esc(at(x))}${note(x)}</span>${sel('skc', i, [['', '넣지 않음'], ...pickRows(x.c).map(([q, t]) => [q.id, t])], x.name)}</label>`).join('')}</div>` : ''}
    ${P.make.length ? `<div class="pv-near"><b>교적부에 카드가 없는 이름 ${P.make.length}개</b>${P.make.map((x, i) => `<label class="mk-p"><span><b>${esc(x.name)}</b> ${esc(at(x))}${note(x)}</span>${sel('skm', i, [['', '넣지 않음'], ...pickRows(x.near).map(([q, t]) => [q.id, `${q.name}님임 · ${t}`]), ...(ME.all ? [['new', '새 카드 만들기(장년부)']] : [])], x.name)}</label>`).join('')}</div>` : ''}
    ${P.lost.length ? `<p class="hint">재적이 아니어서 넣지 않는 분: ${esc(P.lost.map(x => `${x.name}(${x.lost.status})`).join(', '))}</p>` : ''}${P.lead.length ? `<p class="hint">목장장 · 총무 · 셀 리더 칸의 ${P.lead.length}명은 환우로 넣지 않습니다.</p>` : ''}${P.odd.length ? `<p class="hint">누구의 것인지 읽지 못한 글: ${esc(P.odd.slice(0, 15).join(', '))}${P.odd.length > 15 ? ' …' : ''}</p>` : ''}
    ${P.rest.length ? `<label class="chk"><input type="checkbox" id="sk-rest"> 이 표에 없는 환우 <b>${P.rest.length}명</b>은 환우에서 빼기 <span class="hint">(${esc(P.rest.slice(0, 5).map(p => p.name).join(' · '))}${P.rest.length > 5 ? ' …' : ''})</span></label>` : ''}`,
    [{ label: '환우로 넣기', cls: 'primary', val: () => ({ p: $$('#modal [data-skp]').filter(c => c.checked).map(c => +c.dataset.skp), c: $$('#modal [data-skc]').map(s => s.value), m: $$('#modal [data-skm]').map(s => s.value), rest: !!($('#sk-rest') && $('#sk-rest').checked) }) }, { label: '취소', cls: 'ghost', val: null }], true); if (!res) return;
  const todo = new Map(), put = (id, x) => { if (IDX.person.get(id)) todo.set(id, [todo.get(id), x.note].filter(Boolean).join(' · ')); }, make = []; res.p.forEach(i => put(P.put[i].p.id, P.put[i])); res.c.forEach((v, i) => { if (v) put(v, P.pick[i]); }); res.m.forEach((v, i) => { if (v === 'new') make.push(P.make[i]); else if (v) put(v, P.make[i]); });
  const dup = make.find(x => DB.people.some(p => !p.shadow && !known.has(p.id) && nameKey(p) === x.name)); if (dup) return toast(`${dup.name}님의 카드가 그 사이 생겼습니다. 파일을 다시 골라 주세요.`, 'bad', 7000);
  const rest = res.rest ? P.rest.map(p => IDX.person.get(p.id)).filter(p => p && !todo.has(p.id)) : [], ps = [...todo.keys()].map(id => IDX.person.get(id)).concat(rest), bs = ps.map(p => clone(p)); if (!ps.length && !make.length) return toast('고른 분이 없습니다.');
  todo.forEach((n, id) => { const p = IDX.person.get(id); p.sick = n || p.sick || '환우'; touchH(p); }); rest.forEach(p => { p.sick = ''; touchH(p); });
  const made = make.map(x => { const h = H0(), p = Object.assign(P0(), { hid: h.id, name: x.name, rel: '세대주', dept: ADULT, status: '재적', parish: x.mok ? `${x.mok}목장` : '', group: x.cell || '', office: normOffice(x.title || ''), birth: dateOK(x.birth) ? x.birth : '', sick: x.note || '환우' }); DB.houses.push(h); DB.people.push(p); return p.id; });
  reindex(); undoPush(`환우 명단 ${ps.length + made.length}명`, bs, made); const done = commit(); skShow(); if (await done) toast(`환우 ${todo.size + made.length}명을 넣었습니다${rest.length ? `(${rest.length}명은 뺌)` : ''}. 잘못 넣었으면 "되돌리기"를 누르세요.`, '', 7000);
}
const skShow = () => { if (S.view !== 'roster') return; const ed = S.r && S.r.edit, d = S.r && S.r.f.dept; setPreset('sick'); S.r.edit = ed; if (d != null) S.r.f.dept = d; renderRoster(); };
Object.assign(ACT, {
  'sk-in': () => { const f = document.createElement('input'); f.type = 'file'; f.accept = SHEET_ACCEPT; f.id = 'sk-file'; f.hidden = true; document.body.appendChild(f); f.onchange = async () => { const x = f.files[0]; f.remove(); if (!x) return; try { await skLoad(x); } catch (e) { toast(e.message || '파일을 읽지 못했습니다.', 'bad', 7000); } }; f.click(); },
  'sk-add': async () => {
    const id = await pickPerson('환우로 넣을 분', p => !!p.sick || p.status !== '재적'), p = id && IDX.person.get(id); if (!p) return;
    const v = await ask(`${p.name}님 — 환우`, '<div class="form2"><label>병명 · 형편 <input id="sk-note" class="f" placeholder="비워 두어도 됩니다" autocomplete="off" autofocus></label></div>', [{ label: '환우로 넣기', cls: 'primary', val: () => ({ t: $('#sk-note').value.trim() }) }, { label: '취소', cls: 'ghost', val: null }]); if (!v) return;
    const b = clone(p); p.sick = v.t || '환우'; touchH(p); reindex(); undoPush(`${p.name} 환우`, [b]); const done = commit(); if (sideOf(p) !== S.side && ME.all) setSide(sideOf(p), true); skShow(); if (await done) toast(`${p.name}님을 환우로 넣었습니다.`); },
});
