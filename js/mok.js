'use strict';
/* ---------- 목장편성표(엑셀) → 교적부의 목장 · 셀(2026-12-22 교역자) ----------
   표의 꼴: 목장장(위 칸은 "1목장", 아래로 합친 칸은 이름) · 총무 · 셀(1-1 …) · 셀 리더 · 셀 원(한 칸에 여러 이름을 띄어 씀).
   목장 칸에는 "1목장", 셀 칸에는 표에 적힌 대로 "1-1"을 넣는다. 장년부 재적 교인만. 이름만으로 가릴 수 없으면 넣지 않고 고르게 한다 */
const MK = { sheets: [], at: 0, file: '', res: null };
const mkTxt = v => (v instanceof Date ? (d => `${d.getMonth() + 1}-${d.getDate()}`)(new Date(v.getTime() + 36e5)) : String(v == null ? '' : v).replace(/\u00a0/g, ' ').trim());   // 엑셀이 "1-1"을 1월 1일로 바꿔 둔 칸도 1-1로 읽는다
const mkCode = v => { const m = /^(\d{1,2})\s*[-–—~]\s*(\d{1,2})(?:\s*셀)?$/.exec(mkTxt(v)); return m ? [+m[1], +m[2]] : null; };
/* 한 칸의 이름들: 띄어쓰기 · 쉼표 · 가운뎃점으로 나누고, 이름 뒤의 직분과 괄호 속 태어난 해는 같은 이름을 가리는 데 쓴다 */
function mkNames(v) {
  const out = [], odd = []; mkTxt(v).replace(/[(（]\s*([^)）]*)[)）]/g, (a, x) => `(${x.replace(/\s/g, '')})`).split(/[\s,，、·ㆍ/;]+/).filter(Boolean).forEach(t0 => {
    const m = /^([^()]*)(?:\(([^)]*)\))?$/.exec(t0); if (!m) { odd.push(t0); return; } const last = out[out.length - 1], h = m[2] || '', yr = (/(?:^|\D)((?:19|20)?\d{2})(?:년?생?)?$/.exec(h) || [])[1] || ''; let t = m[1];
    if (!t) { if (last && yr) last.yr = yr; else if (h) odd.push(t0); return; }
    if (/^(원로|은퇴|시무|안수|서리|명예|임명)?(장로|권사|집사|목사|전도사|강도사|성도|사모|선교사)님?$/.test(t)) { if (last && !last.title) last.title = t.replace(/님$/, ''); return; }
    const s = titleSplit(t); let title = ''; if (s) { t = s[0]; title = s[1]; } if (/^[가-힣]{2,5}[A-Za-z0-9]?$/.test(t)) out.push({ name: t, title, yr }); else odd.push(t0); });
  return { out, odd };
}
/* 표 → [{ name, title, yr, mok, cell, role }] */
function mkRead(rows) {
  const T = rows.map(r => [...r].map(mkTxt)), flat0 = s => s.replace(/\s/g, ''), seen = new Map(), list = [], odd = [], codes = new Set(); let H = { cell: -1, lead: -1, head: -1, gen: -1 };
  T.forEach(r => { const a = r.map(flat0), c = a.indexOf('셀'); if (c >= 0) H = { cell: c, lead: a.findIndex(x => /^(셀)?(리더|장)$/.test(x) && x !== '셀'), head: a.indexOf('목장장'), gen: a.indexOf('총무') }; });
  if (H.cell < 0) { for (const r of rows) { const i = [...r].findIndex(v => mkCode(v)); if (i >= 0) { H = { cell: i, lead: i + 1, head: i - 2, gen: i - 1 }; break; } } }
  if (H.cell < 0) return { list, odd, codes }; if (H.lead < 0) H.lead = H.cell + 1; let cur = 0;
  const add = (v, mok, cell, role) => { const n = mkNames(v); n.odd.forEach(t => odd.push(`${cell || mok + '목장'} "${t}"`)); n.out.forEach(x => { const k = [mok, role === 'm' || role === 'l' ? cell : role, x.name, x.title, x.yr].join('|'); if ((role === 'h' || role === 'g') && seen.has(k)) return; seen.set(k, 1); list.push(Object.assign(x, { mok, cell, role })); }); };
  rows.forEach((r, i) => { const c = mkCode(r[H.cell]), hd = H.head >= 0 ? T[i][H.head] || '' : '', hm = /^(\d{1,2})\s*목장/.exec(hd); if (c) cur = c[0]; else if (hm) cur = +hm[1]; if (!cur || (!c && T[i].some(x => /^(셀|총무|목장장|셀리더|셀원)$/.test(flat0(x))))) return;
    if (H.head >= 0) add(hd.replace(/^\d{1,2}\s*목장\s*/, ''), cur, '', 'h'); if (H.gen >= 0) add(T[i][H.gen], cur, '', 'g'); if (!c) return;
    const code = c.join('-'); codes.add(code); add(T[i][H.lead], cur, code, 'l'); T[i].slice(H.lead + 1).forEach(v => add(v, cur, code, 'm')); });
  return { list, odd, codes };
}
/* 표의 이름을 교적부에서 찾는다. 이름 끝의 구분 글자까지 같은 카드가 먼저, 그다음 직분 · 태어난 해, 지금 같은 목장인 분 */
function mkMatch(x) {
  const nk = p => nameKey(p), base = n => n.replace(/[A-Za-z0-9]+$/, ''), all = DB.people.filter(p => !p.shadow && p.name && (nk(p) === x.name || base(nk(p)) === base(x.name))), ex = a => { const e = a.filter(p => nk(p) === x.name); return e.length ? e : /[A-Za-z0-9]$/.test(x.name) ? [] : a; };
  let c = ex(all.filter(p => p.status === '재적' && sideOf(p) === 'a')); const lost = !c.length ? all.find(p => p.status === '재적') || all[0] : null;
  const nar = f => { const y = c.filter(f); if (y.length) c = y; };
  if (c.length > 1 && x.yr) nar(p => (p.birth || '').slice(0, 4).endsWith(x.yr)); if (c.length > 1 && x.title) nar(p => { const o = officeKind(p.office); return o && (o.endsWith(x.title) || x.title.endsWith(o)); });
  return { c, lost };
}
function mkPlan(R) {
  const out = { rows: [], pick: [], none: [], same: 0, odd: R.odd, by: new Map() };
  const items = R.list.map(x => Object.assign({}, x, mkMatch(x)));
  /* 한 카드가 두 셀에 걸렸다: 목장장 · 총무로도 적힌 것은 셀이 있는 쪽 하나로, 서로 다른 셀이면 고르게 한다 */
  items.filter(x => x.c.length === 1).forEach(x => { const id = x.c[0].id; if (!out.by.has(id)) out.by.set(id, []); out.by.get(id).push(x); });
  items.forEach(x => { if (!x.c.length) return out.none.push(x); if (x.c.length > 1) { if (!((x.role === 'h' || x.role === 'g') && items.some(y => y !== x && y.name === x.name && y.mok === x.mok && y.cell))) out.pick.push(x); return; }
    const L = out.by.get(x.c[0].id); if (L.some(y => y !== x && y.mok === x.mok && y.cell && (!x.cell || (y.cell === x.cell && L.indexOf(y) < L.indexOf(x)))) || (!x.cell && L.some(y => y !== x && !y.cell && y.mok === x.mok && L.indexOf(y) < L.indexOf(x)))) return;
    if (L.some(y => y.mok !== x.mok || (y.cell && x.cell && y.cell !== x.cell))) { x.twice = true; return out.pick.push(x); }
    const p = x.c[0], to = mkTo(p, x); if ((p.parish || '') === to[0] && (p.group || '') === to[1]) out.same++; else out.rows.push({ p, x, to }); });
  const told = new Set([...items.flatMap(x => x.c.map(p => p.id))]); out.rest = DB.people.filter(p => !p.shadow && p.status === '재적' && sideOf(p) === 'a' && (p.parish || p.group) && !told.has(p.id));
  return out;
}
const mkTo = (p, x) => [`${x.mok}목장`, x.cell || (p.parish === `${x.mok}목장` ? p.group || '' : '')];   // 셀에 이름이 없는 목장장 · 총무는 목장만
const mkNow = p => [p.parish, p.group].filter(Boolean).join(' ') || '빈 칸';
function mkDraw() {
  const box = $('#pv-mok'); if (!box) return; const S0 = MK.sheets, use = MK.many ? [S0[MK.at]] : S0, R = { list: use.flatMap(s => s.r.list), odd: use.flatMap(s => s.r.odd), codes: new Set(use.flatMap(s => [...s.r.codes])) }, P = MK.res = mkPlan(R), moks = new Set([...R.codes].map(c => c.split('-')[0])), at = x => x.cell || `${x.mok}목장 ${x.role === 'h' ? '목장장' : '총무'}`;
  box.innerHTML = `<div class="pv"><div class="pv-from">${esc(MK.file)}</div>${MK.many ? `<div class="row"><label>어느 시트를 쓸까요? <select id="mk-sheet">${S0.map((s, i) => `<option value="${i}"${i === MK.at ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label></div>` : ''}
    <b>${moks.size}개 목장 · ${R.codes.size}개 셀</b> — 바뀔 분 ${P.rows.length}명 · 이미 같은 분 ${P.same}명${P.pick.length ? ` · 골라야 할 이름 ${P.pick.length}개` : ''}${P.none.length ? ` · 찾지 못한 이름 ${P.none.length}개` : ''}
    ${P.pick.length ? `<div class="pv-near"><b>누구인지 골라 주세요</b><div class="hint">같은 이름이 여럿이거나 한 분이 두 셀에 적혀 있습니다. 고르지 않으면 넣지 않습니다.</div>${P.pick.map((x, i) => `<label class="mk-p"><span><b>${esc(x.name)}</b> ${at(x)}</span><select data-mk="${i}" aria-label="${esc(x.name)} ${at(x)}"><option value="">넣지 않음</option>${pickRows(x.c).map(([q, t]) => `<option value="${q.id}">${esc(`${q.name} · ${t} · 지금 ${mkNow(q)}`)}</option>`).join('')}</select></label>`).join('')}</div>` : ''}
    ${P.none.length ? `<div class="pv-near"><b>넣지 못하는 이름</b><ul class="pv-scroll">${P.none.map(x => `<li><b>${esc(x.name)}</b> ${at(x)} — ${!x.lost ? '교적부에 없음' : x.lost.status !== '재적' ? `재적이 아님(${esc(x.lost.status)})` : `교육부 소속(${esc(x.lost.dept)})`}</li>`).join('')}</ul></div>` : ''}
    ${P.odd.length ? `<p class="hint">이름으로 읽지 못한 글: ${esc(P.odd.slice(0, 20).join(', '))}${P.odd.length > 20 ? ` … 모두 ${P.odd.length}개` : ''}</p>` : ''}
    ${P.rows.length ? `<ul class="pv-scroll">${P.rows.map((r, i) => `<li><label><input type="checkbox" data-mkr="${i}" checked> <b>${esc(r.p.name)}</b> ${esc(mkNow(r.p))} → <b>${esc(r.to.filter(Boolean).join(' '))}</b></label></li>`).join('')}</ul>` : ''}
    ${P.rest.length ? `<label class="chk"><input type="checkbox" id="mk-rest"> 편성표에 없는 장년부 재적 교인 <b>${P.rest.length}명</b>의 목장 · 셀은 비우기 <span class="hint">(${esc(P.rest.slice(0, 5).map(p => p.name).join(' · '))}${P.rest.length > 5 ? ' …' : ''})</span></label>` : ''}
    <div class="row" style="margin-top:8px"><button class="btn primary sm" data-act="mk-go">목장 · 셀 채우기</button><button class="btn ghost sm" data-act="mk-x">취소</button></div></div>`;
  if ($('#mk-sheet')) $('#mk-sheet').onchange = e => { MK.at = +e.target.value; mkDraw(); };
}
/* 시트마다 읽는다. 같은 셀 번호가 두 시트에 있으면(지난해 · 올해) 하나를 고르게 하고, 목장마다 시트가 나뉘어 있으면 모두 합친다 */
function mkLoad(sheets, file) {
  const L = sheets.map(s => ({ name: s.name, r: mkRead(s.rows) })).filter(s => s.r.codes.size && s.r.list.length); if (!L.length) throw new Error('편성표를 읽지 못했습니다. "셀" 칸에 1-1, 1-2 …가 적히고 이름이 있는 표인지 확인해 주세요.');
  const cs = L.flatMap(s => [...s.r.codes]); Object.assign(MK, { sheets: L, at: 0, file, many: L.length > 1 && new Set(cs).size < cs.length }); mkDraw();
}
Object.assign(ACT, {
  'mk-x': () => { $('#pv-mok').innerHTML = ''; MK.sheets = []; MK.res = null; },
  'mk-go': async () => {
    const P = MK.res; if (!P) return; const todo = new Map(), clash = [], put = (id, x) => { const y = todo.get(id), p = IDX.person.get(id); if (!p) return; if (y && (y.mok !== x.mok || (y.cell && x.cell && y.cell !== x.cell))) clash.push(p.name); if (!y || !y.cell) todo.set(id, x); };
    $$('[data-mkr]').forEach(c => { if (c.checked) { const r = P.rows[+c.dataset.mkr]; put(r.p.id, r.x); } }); $$('[data-mk]').forEach(s => { if (s.value) put(s.value, P.pick[+s.dataset.mk]); });
    if (clash.length) return toast(`${[...new Set(clash)].join(' · ')}님을 두 셀에 골랐습니다 — 한 곳은 "넣지 않음"으로 바꿔 주세요.`, 'bad', 7000);
    const rest = $('#mk-rest') && $('#mk-rest').checked ? P.rest.map(p => IDX.person.get(p.id)).filter(Boolean) : []; if (!todo.size && !rest.length) return toast('바꿀 분이 없습니다.', 'bad');
    if (rest.length && !(await confirmBox('편성표에 없는 분의 목장 · 셀을 비울까요?', `<p>편성표대로 <b>${todo.size}명</b>을 채우고, 편성표에 없는 <b>${rest.length}명</b>의 목장 · 셀은 비웁니다.</p>`, '채우고 비우기'))) return;
    const ps = [...todo.keys()].map(id => IDX.person.get(id)).concat(rest), bs = ps.map(p => clone(p)), miss = P.none.length;
    todo.forEach((x, id) => { const p = IDX.person.get(id), to = mkTo(p, x); p.parish = to[0]; p.group = to[1]; touchH(p); }); rest.forEach(p => { p.parish = ''; p.group = ''; touchH(p); });
    reindex(); undoPush(`목장편성표 ${ps.length}명`, bs); const ok = await commit(); if (!ok) return; ACT['mk-x'](); toast(`${todo.size}명의 목장 · 셀을 채웠습니다${rest.length ? `(편성표에 없는 ${rest.length}명은 비움)` : ''}.${miss ? ` 찾지 못한 이름 ${miss}개는 넣지 않았습니다.` : ''} 잘못 넣었으면 명단의 "되돌리기"를 누르세요.`, '', 9000);
  },
});
