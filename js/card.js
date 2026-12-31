'use strict';
/* ---------- 교적 카드: 왼쪽 찾기 목록 + 오른쪽 "교인기록카드"(종이 카드와 같은 칸 · 같은 순서) ----------
   가정 한 집이 한 묶음이고, 그 안의 한 사람이 카드의 주인이다. 나머지 가족은 가족사항 줄로 보인다.
   가족 줄을 누르면 그 사람이 주인인 카드로 바뀐다(종이로 치면 그 사람의 카드를 꺼내는 것). */
/* 교육부 계정은 가정 없이 사람만(2026-12-31 교역자: "교육부 계정은 가정탭 없이 사람만 보이게" — 형제가 한 줄에 묶여 첫 아이 이름으로만 들어가졌다) */
const byHouse = () => ME.all && S.mode === 'house';
function renderCardView() {
  const school = ME.all ? DB.lists.depts.filter(d => d !== ADULT) : ME.depts.length > 1 ? ME.depts : [];   // 교육부서(장년부가 아닌 소속). 부서를 둘 이상 맡은 분은 맡은 부서들
  $('#main').innerHTML = `<div class="split">
    <section class="pane-list">
      <div class="list-head">
        <div class="list-top">
          <input id="q" class="search" type="search" placeholder="이름·번호·전화·주소" value="${esc(S.q)}" autocomplete="off" aria-label="찾기(이름 · 초성 · 번호 · 전화 · 주소)">
          ${ME.all ? `<div class="seg" id="seg-mode"><button data-mode="house" class="${S.mode === 'house' ? 'on' : ''}">가정</button><button data-mode="person" class="${S.mode === 'person' ? 'on' : ''}">사람</button></div>` : ''}
        </div>
        ${(ME.all ? S.side === 'e' : ME.depts.length > 1) && school.length ? `<div class="seg dtabs row2" id="f-sub" role="group" aria-label="교육부서"><button type="button" data-d="">전체</button>${school.map(d => `<button type="button" data-d="${esc(d)}">${esc(d)}</button>`).join('')}</div>` : ''}
        <div class="list-meta"><span id="list-count"></span><span class="lm-f">${ME.all ? `<label title="스캔해 둔 종이 교인기록카드가 있는 가정만 봅니다"><input type="checkbox" id="f-scan" ${S.fScan ? 'checked' : ''}> 실물 카드 있음</label>` : ''}<label><input type="checkbox" id="f-gone" ${S.gone ? 'checked' : ''}> 재적 아닌 분 포함</label></span></div>
      </div>
      <div class="list-foot"><button class="btn primary wide" data-act="new-card">+ 새 카드</button></div>
      <div class="list-body" id="list-body"></div>
    </section>
    <section class="pane-card" id="pane-card"></section></div>`;
  $('#q').oninput = e => { S.q = e.target.value; renderList(); };
  /* 교육부 쪽에서만: 부서 단추(전체 · 청년부 · 중고등부 · 초등부 · 영유치부). 장년부 | 교육부는 위쪽 단추로 고른다 */
  if (S.fDept && !school.includes(S.fDept)) S.fDept = '';
  const markDept = () => $$('#f-sub button').forEach(b => b.classList.toggle('on', b.dataset.d === (S.fDept || '')));
  $$('#f-sub button').forEach(b => { b.onclick = () => { S.fDept = b.dataset.d; markDept(); renderList(); }; });
  markDept();
  $('#f-gone').onchange = e => { S.gone = e.target.checked; renderList(); };
  if ($('#f-scan')) $('#f-scan').onchange = e => { S.fScan = e.target.checked; renderList(); };
  $$('#seg-mode button').forEach(b => { b.onclick = () => { S.mode = b.dataset.mode; $$('#seg-mode button').forEach(x => x.classList.toggle('on', x === b)); renderList(); }; });
  renderList(); renderCard();
}

/* 찾기: 26-1 같은 꼴은 카드 번호, 숫자는 번호 · 전화(세 자리부터), 초성만 적으면 초성, 그 밖에는 이름 · 목장 · 셀 · 주소 */
function matcher(q) {
  q = String(q || '').trim(); if (!q) return null;
  const digits = q.replace(/[\s-]/g, ''), nk = noKey(q), un = UNIT_N.exec(q), isNo = p => (!!p.no && noKey(p.no) === nk) || (!!un && !isSchool(p) && p.parish === `${un[1]}목장` && p.group === `${un[2]}셀`);   // "2-3"은 2목장 3셀도 찾는다
  if (/^\d+$/.test(digits)) { const tel = digits.length >= (/^\d{2}-\d+$/.test(normNo(q)) ? 5 : 3); return { p: p => isNo(p) || (tel && ((p.phone || '').replace(/\D/g, '').includes(digits) || (String(p.note || '').match(/\d[\d\-.\s]{2,}\d/g) || []).some(t => t.replace(/\D/g, '').includes(digits)))), h: h => tel && (h.tel || '').replace(/\D/g, '').includes(digits) }; }
  if (/^[ㄱ-ㅎ]+$/.test(q)) return { p: p => chosung(p.name).includes(q), h: () => false };
  const l = q.toLowerCase(), ls = l.replace(/\s/g, '');   // 이름은 띄어쓰기를 빼고 견준다 — "신해서A"와 "신해서 A"가 같은 결과(15차 발견 381, 명단의 "같은 이름"과 같은 기준)
  return { p: p => (p.name || '').toLowerCase().replace(/\s/g, '').includes(ls) || (p.group || '').toLowerCase().includes(l) || (p.parish || '').toLowerCase().includes(l) || isNo(p), h: h => (h.address || '').toLowerCase().includes(l) };
}
/* 부서 계정: 부모 이름 · 전화로도 아이를 찾는다(32차 941). 요약으로 보이는 가족만 본다 — 같은 부서 형제는 저마다 한 줄이라 이름이 딸려 나오지 않게. 돌려주는 것: 맞은 가족 */
const famHit = (p, q) => { if (ME.all) return null; const t = String(q || '').trim(), l = t.toLowerCase().replace(/\s/g, ''), dg = t.replace(/[\s-]/g, ''), num = /^\d{3,}$/.test(dg); if (l.length < 2 || (/^\d+$/.test(dg) && !num)) return null; return famOf(p.hid).find(x => x !== p && x.shadow && (num ? (x.phone || '').replace(/\D/g, '').includes(dg) : (x.name || '').toLowerCase().replace(/\s/g, '').includes(l))) || null; };
const famHitText = (p, x) => { const w = ownTerms(p).get(x.id); return `${w || '가족'} ${x.name}`; };
/* 찾기 칸에 적은 것이 사람 이름이고 맞는 카드가 하나도 없으면 그 이름("+ 새 카드"에 미리 적는다). "홍길동 집사"의 호칭은 뗀다 */
function nameSought() { const q = String(S.q || '').trim(), mt = matcher(q); if (!mt || DB.people.some(p => mt.p(p) || famHit(p, q)) || DB.houses.some(h => mt.h(h))) return ''; const n = q.replace(/\s/g, ''), t = titleSplit(n), v = t ? t[0] : n; return /^[가-힣]{2,5}[A-Za-z0-9]?$/.test(v) && !DB.people.some(p => nameKey(p) === v) ? v : ''; }
function renderList() {
  const body = $('#list-body'); if (!body) return;
  /* 실물 카드 있는 가정만(2026-12-30 교역자: "실물카드 있는 가정들 따로 검색할 수 있는 기능"). 찾기 · 부서 단추와 함께 쓴다 */
  const sOK = ME.all && S.fScan ? hid => famOf(hid).some(q => scanOf(q).length) : () => true;
  const mt = matcher(S.q), act = p => (S.gone ? p.status !== '보관' && !noCard(p) : p.status === '재적'), CAP = 300, scope = scopeNow();   // 보관해 둔 분은 "재적 아닌 분 포함"을 켜도 목록에 나오지 않는다(명단 → 보관)
  /* 찾을 때는 지금 보는 범위 밖에서도 찾아 아래에 따로 보여 준다("없는 사람"으로 알고 새 카드를 또 만들지 않게):
     교육부에서 부서를 골라 보는 중이면 교육부의 다른 부서, 그리고 반대쪽 */
  const outs = !ME.all || !mt ? [] : [...(S.side === 'e' && S.fDept ? [{ sc: p => isSchool(p) && p.dept !== S.fDept, cls: 'e', label: '교육부의 다른 부서' }] : []), S.side === 'e' ? { sc: ADU, cls: 'a', label: ADULT } : { sc: EDU, cls: 'e', label: '교육부' }];
  const xhead = (o, n, unit) => `<div class="xside ${o.cls}">${o.label}에서 찾음 · ${n}${unit}</div>`;
  let html = '', label = '', xhtml = '';
  /* 거꾸로 찾기: "○○○ 자녀" · "○○○ 부모"처럼 이름 뒤에 관계를 적으면 그분의 그 가족을 보여 준다(다른 가정에 있어도). 부서 계정은 자기에게 보이는 사람들 안에서만 */
  { const kq = kinQuery(S.q); if (kq) { let n = 0;
      body.innerHTML = kq.groups.map(g => { n += g.list.length; return `<div class="xside kq">${esc(g.p.name)}${g.p.office ? ' ' + esc(officeKind(g.p.office)) : ''}(${esc(houseName(g.p.hid))} 가정)의 ${esc(/^(시부모|처부모)$/.test(kq.rel) ? (g.p.sex === '여' ? '시부모' : g.p.sex === '남' ? '처부모' : '배우자의 부모') : kq.rel)} · ${g.list.length}명</div>` + (g.list.map(x => `<button class="li ${x.p.id === S.mid ? 'on' : ''}${isRip(x.p) ? ' rip' : ''}" data-hid="${x.p.hid}" data-mid="${x.p.id}"><span><b>${ripMark(x.p)}${esc(x.p.name)}</b><i>${esc([x.term + (x.sure === 'ask' ? '(확인 필요)' : ''), ageText(x.p.birth), x.p.office].filter(Boolean).join(' · '))}</i></span><span class="sub">${esc([x.p.dept, houseName(x.p.hid) + ' 가정' + (x.far ? '(다른 가정)' : '')].filter(Boolean).join(' · '))}&nbsp;</span>${x.p.status !== '재적' ? `<span class="cnt">${esc(x.p.status)}</span>` : ''}</button>`).join('') || '<div class="empty-s">이어진 분이 없습니다.</div>'); }).join('') + (ME.all ? '' : '<div class="empty-s">맡은 부서의 카드 안에서만 찾습니다. 다른 부서 · 장년부의 가족은 카드의 가족사항에 보입니다.</div>');
      $('#list-count').textContent = `${n}명`; return; } }
  const drawP = rows => rows.slice(0, CAP).map(p => `<button class="li ${p.hid === S.hid && p.id === S.mid ? 'on' : ''}${isRip(p) ? ' rip' : ''}" data-hid="${p.hid}" data-mid="${p.id}"><span><b>${ripMark(p)}${esc(p.name)}</b><i>${esc([p.sex, agePText(p), p.office].filter(Boolean).join(' · '))}</i></span><span class="sub">${esc([(x => x && famHitText(p, x))(mt && !mt.p(p) && famHit(p, S.q)), p.dept, unitText(p), p.phone].filter(Boolean).join(' · '))}&nbsp;</span>${p.status !== '재적' ? `<span class="cnt">${esc(p.status)}</span>` : ''}</button>`).join('');
  /* 찾을 때는 목록에 나오지 않는 분(제적 · 이명 · 소천 · 보관)도 이름으로 찾아 맨 아래에 따로 보여 준다 — 이미 카드가 있는 분의 카드를 또 만들지 않게 */
  const hidden = shown => { if (!mt) return ''; const xr = DB.people.filter(p => !p.shadow && !act(p) && (!ME.all || !isNon(p)) && sOK(p.hid) && (mt.p(p) || famHit(p, S.q)) && !shown(p)).sort((a, b) => ko(a.name, b.name)); return xr.length ? `<div class="xside">${S.gone ? '보관해 둔 분' : '재적이 아닌 분'}에서 찾음 · ${xr.length}명</div>` + drawP(xr) : ''; };
  if (byHouse()) {
    /* sc: 보는 범위. only: 그 범위의 사람 이름이 찾는 말에 맞는 가정만(반대쪽용). skip: 이미 나온 가정 */
    const build = (sc, only, skip) => {
      const rows = [];
      for (const h of DB.houses) {
        if ((skip && skip.has(h.id)) || !sOK(h.id)) continue;
        const fam = famOf(h.id);
        if (!S.gone && fam.length && !fam.some(p => p.status === '재적')) continue;
        if ((ME.all || S.fDept) && !fam.some(p => !p.shadow && inDept(p, sc) && act(p))) continue;   /* 부서를 둘 이상 맡은 분이 한 부서를 골랐으면 그 부서 사람이 있는 집만 */
        if (!ME.all && fam.length && !fam.some(p => !p.shadow && act(p))) continue;   /* 부서 계정: 보이는 사람 가운데 목록에 낼 사람(보관이 아닌)이 있어야 한다 */
        let hit = [];
        if (mt) { hit = fam.filter(p => mt.p(p)); if (only ? !hit.some(p => inDept(p, sc)) : !hit.length && !mt.h(h)) continue; }
        /* 그 범위의 사람이 줄의 이름이 된다 — 교육부 쪽인데 장년부인 세대주 이름이 나오면 헷갈린다.
           세대주가 그 범위이면 세대주가 이름이고, 아니면 그 범위의 첫 사람이 이름, 아랫줄에 "○○○ 가정" */
        const head = headOf(h.id), mine = fam.filter(p => !p.shadow && inDept(p, sc) && act(p));
        rows.push({ h, fam, hit, head, mine, front: mine.length && !mine.includes(head) ? mine[0] : head });
      }
      return rows.sort((a, b) => ko(a.front ? a.front.name : '', b.front ? b.front.name : ''));
    };
    const draw = (rows, sc) => rows.slice(0, CAP).map(({ h, fam, hit, head, mine, front }) => {
      const nm = p => { const t = ripMark(p) + (hit.includes(p) ? `<mark>${esc(p.name)}</mark>` : esc(p.name)); return isRip(p) ? `<span class="ks-rip">${t}</span>` : t; };   // 고인은 이름 앞에 ✝ · 회색(같은 줄의 다른 가족은 그대로)
      const tag = p => ((sc === EDU || typeof sc === 'function') && isSchool(p) ? [p.dept, p.group].filter(Boolean).join(' ') : unitText(p) || p.dept);   // 교육부 전체를 볼 때는 어느 부서인지도 함께
      if (front !== head) {   // 그 범위의 사람이 이름인 줄: 누르면 그 사람의 카드가 열린다
        const mh = hit.filter(p => !p.shadow && inDept(p, sc)), go = mh.length ? mh[0] : hit.length && !hit[0].shadow ? hit[0] : front, rest = mine.filter(p => p !== front).map(nm).join(' · ');
        return `<button class="li ${h.id === S.hid ? 'on' : ''}${isRip(front) ? ' riph' : ''}" data-hid="${h.id}" data-mid="${go.id}"><span><b>${nm(front)}</b><i>${esc(tag(front))}</i></span><span class="sub">${head && head.name ? nm(head) + ' 가정' : ''}${rest ? ' · ' + rest : ''}&nbsp;</span><span class="cnt">${fam.filter(p => p.status === '재적').length}</span></button>`;
      }
      const others = fam.filter(p => p !== head && (act(p) || hit.includes(p))).map(p => (p.rel ? esc(p.rel) + ' ' : '') + nm(p)).join(' · ');
      return `<button class="li ${h.id === S.hid ? 'on' : ''}${isRip(head) ? ' riph' : ''}" data-hid="${h.id}"${hit.length && hit[0] !== head && !hit[0].shadow ? ` data-mid="${hit[0].id}"` : ''}><span><b>${head ? nm(head) : '(이름 없음)'}</b><i>${esc(head ? tag(head) : '')}</i></span><span class="sub">${others || esc(h.address || '')}&nbsp;</span><span class="cnt">${fam.filter(p => p.status === '재적').length}</span></button>`;
    }).join('');
    const rows = build(scope), got = new Set(rows.map(r => r.h.id));
    html = draw(rows, scope); outs.forEach(o => { const xr = build(o.sc, true, got); xr.forEach(r => got.add(r.h.id)); if (xr.length) xhtml += xhead(o, xr.length, '가정') + draw(xr, o.sc); });
    xhtml += hidden(p => got.has(p.hid));
    label = `${rows.length}가정`; if (rows.length > CAP) html += `<div class="empty-s">${CAP}가정까지만 보입니다. 이름을 찾아 좁히세요.</div>`;
  } else {
    const draw = drawP;
    const rows = DB.people.filter(p => act(p) && sOK(p.hid) && ((!ME.all && !S.fDept) || inDept(p, scope)) && (!mt || mt.p(p) || mt.h(IDX.house.get(p.hid) || {}) || famHit(p, S.q))).sort((a, b) => ko(a.name, b.name));
    html = draw(rows); outs.forEach(o => { const xr = DB.people.filter(p => act(p) && sOK(p.hid) && inDept(p, o.sc) && mt.p(p)).sort((a, b) => ko(a.name, b.name)); if (xr.length) xhtml += xhead(o, xr.length, '명') + draw(xr); });
    xhtml += hidden(() => false);
    label = `${rows.length}명`; if (!ME.all && mt) { const n = DB.people.filter(p => !p.shadow && !act(p) && (mt.p(p) || famHit(p, S.q))).length; if (n) label = `재적 ${rows.length}명 · 그 밖 ${n}명`; }
    if (rows.length > CAP) html += `<div class="empty-s">${CAP}명까지만 보입니다. 이름을 찾아 좁히세요.</div>`;
  }
  body.innerHTML = (html || `<div class="empty-s">${!DB.houses.length || (ME.all && !S.q && !S.fDept && !xhtml && !DB.people.some(p => sideOf(p) === S.side)) ? (ME.all ? `아직 ${DB.houses.length ? sideName(S.side) + ' ' : ''}카드가 없습니다.` : `${esc(ME.depts.join(' · '))}에 남은 카드가 없습니다.`) : xhtml ? (ME.all ? `${S.side === 'e' && S.fDept ? S.fDept : sideName(S.side)}에는 없습니다.` : '재적 중에는 없습니다. 아래에서 찾았습니다.') : ME.all && S.fScan ? (S.q ? '실물 카드가 있는 가정에서는 찾지 못했습니다.' : '실물 카드를 넣어 둔 가정이 아직 없습니다.') : '찾는 사람이 없습니다.'}</div>`) + xhtml;
  $('#list-count').textContent = ME.all && xhtml ? `${S.side === 'e' && S.fDept ? S.fDept : sideName(S.side)} ${label}` : label;   // 아래에 반대쪽에서 찾은 것이 있으면 위의 숫자가 어느 쪽 것인지 적는다(15차 발견 382)
}
function markList() { $$('#list-body .li').forEach(b => b.classList.toggle('on', b.dataset.hid === S.hid && (byHouse() || b.dataset.mid === S.mid))); }
const OUT_MSG = p => `${p.name}님은 ${p.status}이라 교적 카드가 없습니다. 고치려면 이 카드에서 "수정"을 누르세요.`;
async function openHouse(hid, mid) {
  if (!(await guard())) return;
  { const q = mid && S.view === 'card' && S.hid === hid && IDX.person.get(mid); if (q && noCard(q) && cardOf(hid, q).id === S.mid) return toast(OUT_MSG(q)); }   // 보고 있는 카드의 가족: 알리기만 한다(화면이 위로 튀지 않게)
  S.hid = hid; { const p0 = mid && IDX.person.get(mid) || ownerOf(hid), p1 = cardOf(hid, p0); S.mid = (p1 || {}).id || null; if (mid && p1 !== p0) toast(OUT_MSG(p0)); }
  if (S.view !== 'card') { S.view = 'card'; render(); } else { renderCard(); markList(); }
  const pane = $('#pane-card'); if (pane) pane.scrollTop = 0;
}

/* ---------- 카드 그리기 ---------- */
const vmOf = hid => ({ h: IDX.house.get(hid), fam: famOf(hid), visits: IDX.vis.get(hid) || [] });
/* 카드의 주인이 될 수 있는 사람: 세대주(없으면 첫 사람). 부서 계정에서 요약으로만 보이는 가족(그림자)은 주인이 될 수 없다 */
const ownerIn = fam => { const f = fam.filter(p => !p.shadow); return f.find(p => p.rel === '세대주') || f[0] || null; };
const ownerOf = hid => ownerIn(famOf(hid));
const curVM = () => (S.editing ? S.draft : vmOf(S.hid));
const fyCls = v => 'fy' + (String(v || '').length > 8 ? ' long' : '');   // 신급 칸: "유아세례(2015)"처럼 긴 글은 조금 작게(칸 너비는 그대로)
function inp(b, val, o = {}) {   // ph = 고칠 때만 보이는 흐린 글, hint = 볼 때도 보이는 흐린 글(빈 칸이 무슨 칸인지 알려 줄 때)
  const ro = !S.editing || !!o.ro;
  return `<input class="f ${o.cls || ''}" data-b="${b}" value="${esc(val)}"${o.n ? ` data-n="${o.n}"` : ''}${o.list && !ro ? ` list="${o.list}"` : ''}${o.hint || (o.ph && !ro) ? ` placeholder="${esc(o.hint || o.ph)}"` : ''}${ro ? ' readonly tabindex="-1"' : ''}${o.tip && ro && val ? ` title="${esc(val)}"` : ''}${o.label ? ` aria-label="${esc(o.label)}"` : ''} autocomplete="off">`;   // tip: 볼 때 칸에 다 안 들어가는 글을 마우스를 올려 다 읽게
}
function sel(b, val, opts, label, lock) {
  const all = !val || opts.includes(val) ? opts : [...opts, val];
  return `<select class="f" data-b="${b}"${S.editing && !lock ? '' : ' disabled tabindex="-1"'}${label ? ` aria-label="${esc(label)}"` : ''}><option value=""></option>${all.map(o => `<option${o === val ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
}
const area = (b, val, label, o = {}) => `<textarea class="f" rows="1" data-b="${b}"${o.n ? ` data-n="${o.n}"` : ''}${S.editing ? (o.ph ? ` placeholder="${esc(o.ph)}"` : '') : ' readonly tabindex="-1"'}${label ? ` aria-label="${esc(label)}"` : ''}>${esc(val)}</textarea>`;
const grow = t => { const ph = t.placeholder; if (!t.value && ph) t.placeholder = ''; t.style.height = 'auto'; t.style.height = Math.max(32, t.scrollHeight + 2) + 'px'; if (ph) t.placeholder = ph; };   // 빈 칸의 높이는 흐린 예문이 아니라 실제 글로 잰다(15차 발견 385)
const growAll = r => $$('textarea.f', r).forEach(grow);
const dl = (id, arr) => `<datalist id="${id}">${arr.map(v => `<option value="${esc(v)}">`).join('')}</datalist>`;
const lunBtn = p => (S.editing ? `<button type="button" class="lun ${p.lunar ? 'on' : ''}" data-act="lunar" data-id="${p.id}" title="음력 생일이면 누르세요" aria-pressed="${p.lunar}">${p.lunar ? '음' : '양'}</button>` : `<i class="lun ${p.lunar ? 'on' : ''}">${p.birth ? (p.lunar ? '음' : '양') : ''}</i>`);
const chipsOf = p => { return [p.dept, p.office, agePText(p)].filter(Boolean).map(esc).join(' · ') + (isRip(p) ? ` <span class="tag rip">✝ 소천${p.statusDate ? ' ' + esc(p.statusDate) : ''}</span>` : p.status !== '재적' ? ` <span class="tag warn">${esc(p.status)}</span>` : ''); };   // 고인: 소천한 날 · 향년

/* 색과 단추는 지금 보는 카드의 주인을 따라간다(전체 계정). 고치는 중에는 바꾸지 않고, 저장하고 나서 따라간다. 명단에서 고르던 것은 그대로 둔다 */
function followSide() { if (!ME.all || S.editing || !S.hid) return false; const p = IDX.person.get(S.mid) || ownerOf(S.hid); if (!p || p.shadow || sideOf(p) === S.side) return false; setSide(sideOf(p), true); S.fDept = ''; return true; }
function renderCard() { navSoon();
  const pane = $('#pane-card'); if (!pane) return;
  if (!S.editing && (!S.hid || !IDX.house.get(S.hid))) S.hid = null;
  $('.split').classList.toggle('has-card', !!(S.hid || S.editing));
  if (!S.hid && !S.editing) { pane.innerHTML = emptyCardHTML(); Cal.draw($('#home-cal')); syncKinPane(); syncScan(); return; }
  if (!S.editing && S.mid) { const q = IDX.person.get(S.mid), c = q && cardOf(q.hid, q); if (c && c !== q) S.mid = c.id; }   // 보고 있던 분이 비교인 · 타교인이 되었다(명단 · 다른 분의 화면에서)
  if (followSide()) { render(); return; }   // 반대쪽 사람의 카드를 열었으면 단추와 색이 따라간다
  const vm = curVM();
  if (!vm.fam.some(p => p.id === S.mid && !p.shadow)) S.mid = (ownerIn(vm.fam) || {}).id || null;
  pane.innerHTML = cardHTML(vm); watchPane(pane); growAll(pane); drawHint(); fillPhoto(); syncKinPane(); syncScan();
}
/* 카드 자리의 너비가 바뀌면(가족 관계 창을 열고 닫음 · 화면을 돌림 · 창 크기) 글 칸의 높이를 다시 잰다 — 심방소견의 끝 줄이 가려지던 것(15차 발견 394).
   좁으면(760px 아래) 심방표를 휴대폰처럼 한 건씩 세로로 */
const PANE_W = new WeakMap();
function watchPane(pane) {
  const fit = () => { const w = pane.clientWidth; pane.classList.toggle('narrow', w > 0 && w < 800); pane.classList.toggle('stack', w > 0 && w < 680); if (PANE_W.get(pane) !== w) { PANE_W.set(pane, w); growAll(pane); } };
  if (!PANE_W.has(pane) && window.ResizeObserver) { PANE_W.set(pane, -1); new ResizeObserver(() => requestAnimationFrame(fit)).observe(pane); }
  fit(); growAll(pane);
}
function keepScroll(fn) { const pane = $('#pane-card'), t = pane ? pane.scrollTop : 0, tw = $('#pane-card .kfam .tw'), x = tw ? tw.scrollLeft : 0, who = S.mid; fn(); const p2 = $('#pane-card'); if (p2) p2.scrollTop = t; const tw2 = $('#pane-card .kfam .tw'); if (tw2 && x && S.mid === who) tw2.scrollLeft = x; }   // 같은 카드를 다시 그릴 때는 가족사항 표의 가로 위치도 되돌린다(17차 발견 515)
function focusSel(s) { const el = $(s); if (el) { el.focus(); if (el.select && el.tagName === 'INPUT') el.select(); } }
function emptyCardHTML() {
  const act = DB.people.filter(p => p.status === '재적' && (!ME.all || sideOf(p) === S.side)), nh = new Set(act.map(p => p.hid)).size;   // 위쪽 · 현황과 같은 기준: 재적 교인이 있는 가정. 전체 계정은 지금 보는 쪽만
  const cal = Cal.on(), logo = '<img class="home-logo" src="church-logo.png" alt="" width="77" height="100">', calBox = cal ? '<div id="home-cal" class="home-cal"></div>' : '';   // 월간 계획(js/cal.js)
  /* 카드가 하나도 없을 때도 카드가 있을 때와 같은 배치다(2026-12-18 교역자: 큰 로고 화면 때문에 달력이 아래로 밀렸다 — "교적 있을 때 화면으로").
     없는지는 **지금 보는 쪽**으로 따진다 — 장년부에 한 명을 넣었다고 교육부(0명)의 화면이 바뀌지 않게. 숫자 자리에는 "새 카드" · "자료 가져오기" 단추 */
  const none = ME.all ? !DB.people.some(p => sideOf(p) === S.side) : !DB.houses.length;
  const say = !none ? '왼쪽에서 고르면 교인기록카드가 열립니다.' : ME.all ? `아직 ${sideName(S.side)} 카드가 없습니다. "새 카드"로 옮겨 적거나 "자료"에서 가져옵니다.` : `${esc(ME.depts.join(' · '))}에 남은 카드가 없습니다.`;   // 부서 계정: 마지막 학생을 다른 부서로 보낸 뒤에 "옮겨 적기 시작하세요"라고 하지 않는다(15차 발견 401)
  const nums = none ? `<div class="nums acts"><button class="btn${ME.all ? ' primary' : ''}" data-act="new-card">+ 새 카드</button>${ME.all ? '<button class="btn" data-act="go-data">명단 불러오기</button>' : ''}</div>`
    : `<div class="nums"><span><b>${act.length}</b>${ME.all ? sideName(S.side) + ' 재적' : '재적 교인'}</span><span><b>${nh}</b>가정</span></div>`;
  const tips = '<ul><li>찾기 칸에 <b>이름</b>, <b>초성</b>(ㄱㅎㄷ), <b>카드 번호</b>, <b>전화 뒷자리</b>, <b>주소</b>를 적으면 바로 좁혀집니다.</li><li><b>새 카드</b>는 종이 카드와 같은 순서로 칸이 놓여 있습니다. Tab으로 옆 칸, Enter로 다음 칸, <b>Ctrl+Enter</b>로 저장하고 다음 카드.</li><li>카드는 보기만 되고, <b>수정</b>을 눌러야 고칠 수 있습니다. 고친 뒤에는 <b>저장</b>을 누르세요.</li></ul>';
  /* 월간 계획이 있으면: 위에 이름 · 숫자를 한 줄로 줄이고, 달력을 가운데 크게, 쓰는 법은 아래로 */
  if (cal) return `<div class="empty-card with-cal">${logo}<div class="home-name"><h1>${esc(DB.church)} 교적부</h1><p>${say}</p></div>${nums}</div>${calBox}<div class="home-tips">${tips}</div>`;
  return `<div class="empty-card">${logo}<h1>${esc(DB.church)} 교적부</h1><p>${say}</p>
    ${nums}${tips}<p class="hint home-calhint">${ME.all ? '월간 계획은 아직 연결되지 않았습니다. <b>설정 → 월간 계획</b>에서 연결하면 이 화면에 이번 달 계획이 보입니다.' : '월간 계획은 아직 연결되지 않았습니다. 교육부 캘린더 연결은 전체 계정을 쓰는 교역자(교육총괄)에게 요청해 주세요.'}</p></div>`;   // 양쪽 다 연결되지 않았을 때: 부서 계정에도 그 상태를 알린다(9차 발견 179)
}
/* 종이의 "교구 · 구역(속)" 두 칸: 장년은 목장 · 셀, 교회학교(장년부가 아닌 소속)는 부서 · 목장 */
function unitsHTML(p) {
  const b = k => `p|${p.id}|${k}`, school = isSchool(p), mates = DB.people.filter(x => x.id !== p.id && isSchool(x) === school && (!school || x.dept === p.dept));
  const uniq = k => [...new Set(mates.map(x => x[k]).filter(Boolean))].sort(ko), nw = !ME.all && !IDX.person.get(p.id), [n1, n2] = unitNames(p);   // 부서만 보는 분이 새로 적는 사람은 맡은 부서 가운데서만(하나면 고정)
  return `${M(n1, school ? sel(b('dept'), p.dept, nw ? ME.depts : DB.lists.depts, '부서', nw && ME.depts.length < 2) : inp(b('parish'), p.parish, { list: 'dl-parish', label: '목장' }), 'u1')}
    ${M(n2, inp(b('group'), p.group, { list: 'dl-groups', label: n2 }), 'u2')}${school ? '' : dl('dl-parish', uniq('parish'))}${dl('dl-groups', uniq('group'))}`;
}
/* 소속이 바뀌면 위의 두 칸 이름을 맞춘다(목장 · 셀 ↔ 부서 · 목장).
   예전 소속의 목장 · 셀 · 반 이름은 따라가지 않는다(fitUnits). 고치는 동안 소속을 되돌리면 적혀 있던 값이 돌아온다 */
function deptChanged(p) {
  const d = S.draft, was = IDX.person.get(p.id), t = (d.units || (d.units = {}))[p.id] || (d.units[p.id] = { dept: was ? was.dept : '', by: {} });
  if (t.dept !== p.dept) {
    t.by[t.dept] = { parish: p.parish, group: p.group };
    if (t.by[p.dept]) Object.assign(p, t.by[p.dept]); else fitUnits(p, t.dept);
    t.dept = p.dept;
  }
  if (isSchool(p) && p.parish && !p.group && !DB.lists.depts.includes(p.parish)) { p.group = p.parish; p.parish = ''; }
  { const ws = $$('.kform > .kw'); if (ws.length && ws.length !== (workSplit(p) ? 1 : 2)) { const f = ws.some(x => x.contains(document.activeElement)) ? document.activeElement.dataset.b : ''; ws[0].insertAdjacentHTML('beforebegin', workCells(p, k => `p|${p.id}|${k}`)); ws.forEach(x => x.remove()); if (f) { const t = $(`.kform [data-b="${f}"]`); if (t) t.focus(); } } }   // 소속이 장년부 ↔ 교육부로 바뀌면 학교 칸을 보이고 숨긴다(적은 값은 그대로)
  const box = $('#k-units'); if (!box) return;
  const had = box.contains(document.activeElement) ? document.activeElement.dataset.b : '';
  box.innerHTML = unitsHTML(p); $$(`.card [data-b="p|${p.id}|dept"]`).forEach(x => { x.value = p.dept; });
  if (had) { const t = box.querySelector(`[data-b="${had}"]`) || box.querySelector('.f'); if (t) t.focus(); }
}
/* 직장 줄: 교육부(장년부가 아닌 소속) 카드는 학교 · 직장 두 칸(2026-12-18 교역자: "교육부 카드에서 직장은 학교로 변경하고, 그 옆에 칸을 추가해서 직장을 따로").
   장년부 카드는 직장 한 칸 — 학교가 적힌 분만 두 칸. 세로줄 자리는 위 줄(이름 · 성별)과 같다 */
const workSplit = p => isSchool(p) || !!String(p.school || '').trim();
const workCells = (p, b) => (workSplit(p) ? `<div class="kw kwx">${L('학교')}${V(1, inp(b('school'), p.school, { label: '학교', tip: true }))}${L('직장')}${V(1, inp(b('job'), p.job, { label: '직장', tip: true }))}</div>` : `${L('직장')}${V(3, inp(b('job'), p.job, { label: '직장', tip: true }))}`.replace(/class="k([lv])/g, 'class="kw k$1'));   // kw: 소속이 바뀌면 이 칸들만 바꿔 그린다. 두 칸일 때는 한 덩어리(kwx) 안에서 학교 · 직장 칸의 너비를 같게(2026-12-20 교역자)
const sub = (tag, html, cls) => `<label class="sub ${cls || ''}"><i>${tag}</i>${html}</label>`;
/* 표 위의 줄(번호 · 작성일 · 목장 · 셀): 표의 칸이 아니라 밑줄 그은 빈칸 — 표는 반듯한 네모로 두고, 자주 비어 있는 번호 · 작성일이 눈에 걸리지 않게 */
const M = (t, html, cls) => `<label class="mf ${cls}"><span>${t}</span>${html}</label>`;
/* 새해 기도제목 줄: 이름표에 해를 고르는 칸 — 볼 때는 적힌 해가 둘 이상이면 지난 해 것을 골라 볼 수 있고(S.pyv, 저장하는 것은 없다), 고칠 때는 고른 해의 글을 칸에 올려 적는다(praySwap) */
function prayYRow(p, ed, b) {
  const def = prayYearDef(); if (ed && S.pyv && S.pyv.id === p.id) { if (S.pyv.yr !== (p.prayYr || def)) praySwap(p, S.pyv.yr); S.pyv = null; }   // 지난 해 것을 보다가 "수정"을 누르면 그 해를 고친다
  const all = prayYAll(p), ys = Object.keys(all).sort().reverse(), cur = ed ? (p.prayYr || def) : (S.pyv && S.pyv.id === p.id && all[S.pyv.yr] != null ? S.pyv.yr : (p.prayYr || def));
  const opts = ed ? [...new Set([...ys, ...prayYears(p)])].sort().reverse() : ys;
  const sel = ed || ys.length > 1 ? `<select class="py-sel" aria-label="${ed ? '어느 해의 새해 기도제목을 적는지' : '어느 해의 새해 기도제목을 볼지'}"${ed ? '' : ' title="지난 해의 새해 기도제목 보기"'}>${opts.map(y => `<option${y === cur ? ' selected' : ''}>${y}</option>`).join('')}</select>` : `<span class="py-y">${esc(cur)}</span>`;
  return `<div class="kl l2">새해<br>${sel}</div>${V(9, area(b('prayY'), ed ? (p.prayY || '') : (all[cur] || ''), '새해 기도제목', { ph: '예: 말씀 통독, 가정 예배' }))}`;
}
document.addEventListener('change', e => { const t = e.target; if (!t.matches || !t.matches('#pane-card .py-sel')) return;
  if (S.editing && S.draft) { const p = S.draft.fam.find(x => x.id === S.mid); if (!p) return; praySwap(p, t.value); const a = $(`#pane-card [data-b="p|${p.id}|prayY"]`); if (a) { a.value = p.prayY; grow(a); } }
  else { S.pyv = { id: S.mid, yr: t.value }; keepScroll(renderCard); const s2 = $('#pane-card .py-sel'); if (s2) s2.focus({ preventScroll: true }); }
});
const prayYears = p => { const y = +today().slice(0, 4); return [...new Set([String(y - 1), String(y), String(y + 1), p.prayYr || prayYearDef()])].sort(); };   // 새해 기도제목의 해: 지난해 · 올해 · 내년(+ 적혀 있는 해)
/* 표의 칸: L = 이름표 칸(두 글자 이름은 종이처럼 벌려 쓴다), V = 적는 칸(n = 차지하는 세로줄 수). 세로줄 자리는 style.css의 .kgrid가 정한다 */
const L = t => `<div class="kl${t.length === 2 ? ' w2' : ''}">${t}</div>`;
const V = (n, html, cls) => `<div class="kv${cls ? ' ' + cls : ''}" style="--s:${n}">${html}</div>`;
function photoCell(p) {
  const d = PHOTO.peek(p);
  return `<button type="button" class="photo" id="k-photo" data-act="photo" title="${p.photo ? '사진 보기 · 바꾸기' : '사진 넣기'}" aria-label="사진">${p.photo ? `<img alt=""${d ? ` src="${d}"` : ''}>` : '<i>사진</i>'}</button>`;
}
function cardHTML(vm) {
  const ed = S.editing, h = vm.h, p = vm.fam.find(x => x.id === S.mid) || vm.fam[0], others = vm.fam.filter(x => x !== p), far = farKin(p), b = k => `p|${p.id}|${k}`, age = ageOf(p.birth);
  const head = vm.fam.find(x => x.rel === '세대주') || vm.fam[0], newD = !ME.all && !IDX.person.get(p.id);
  const noHead = !vm.fam.some(x => x.rel === '세대주') && vm.fam.some(x => relChild(x.rel));   // 자녀만 있는 가정(부모의 카드가 아직 없음): 관계 "아들 · 딸"은 부모 기준
  return `<article class="card ${ed ? 'edit' : 'ro'}${isRip(p) ? ' rip' : ''}">
  <header class="card-head">
    <button class="btn ghost sm back" data-act="back">‹ 목록</button>
    <div class="who"><h1 id="card-title">${ripMark(p)}${esc(p.name || '새 카드')}</h1><span class="chips" id="card-chips">${chipsOf(p)}</span>${!ed && p.phone ? `<a class="tel" href="tel:${esc(p.phone.replace(/[^\d+]/g, ''))}">${esc(p.phone)}</a>` : ''}</div>
    <div class="card-actions">${ed ? `${vm.isNew ? `<button class="btn ca2" data-act="save-next" title="Ctrl+Enter">다음 카드</button>` : '<span class="btn ca2 ph" aria-hidden="true">인쇄</span>'}<button class="btn primary ca1" data-act="save" title="Ctrl+S">저장</button><button class="btn ca3" data-act="cancel">취소</button>` : `<button class="btn ca2" data-act="print-card">인쇄</button><button class="btn primary ca1" data-act="edit">수정</button><button class="btn ca3" data-act="card-menu">정리 ▾</button>`}</div>
  </header>
  ${kinSumHTML(p)}
  <div id="k-hint"></div>
  <section class="paper">
    <div class="khead">
      <div class="kmeta">${M('번호', inp(b('no'), p.no, { ph: '다음 ' + nextNo(), label: '번호(등록연도-등록번호)' }), 'no')}${M('작성일', inp(b('made'), p.made, { n: 'date', ph: '연월일', label: '작성일' }), 'made')}</div>
      <div class="k-title">교인기록카드</div>
      <div class="kmeta r" id="k-units">${unitsHTML(p)}</div>
    </div>
    <div class="kgrid kform">
      ${L('이름')}${V(1, inp(b('name'), p.name, { cls: 'nm', label: '이름' }))}
      ${L('성별')}${V(1, inp(b('sex'), p.sex, { n: 'sex', ph: 'ㄴ 남 · ㅇ 여', label: '성별' }))}
      ${L('생년월일')}${V(3, `${inp(b('birth'), p.birth, { n: 'date', label: '생년월일', ph: '650312' })}${lunBtn(p)}<em class="age" id="own-age">${ageGr(p)}</em>`, 'bd')}
      ${photoCell(p)}
      ${L('휴대폰')}${V(3, inp(b('phone'), p.phone, { n: 'phone', label: '휴대폰' }))}
      ${L('신급')}${V(1, inp(b('faith'), p.faith, { list: 'dl-faiths', label: '신급(연도)', n: 'faith', ph: '세례(연도)', cls: fyCls(p.faith), tip: true }))}
      ${L('직분')}${V(1, inp(b('office'), p.office, { list: 'dl-offices', label: '직분(받은 해)', n: 'office', ph: '장로(21)' }))}
      ${L('전화(집)')}${V(3, inp('h|tel', h.tel, { n: 'phone', label: '전화(집)' }))}
      ${L('전도회')}${V(3, inp(b('society'), p.society, { list: 'dl-societies', label: '전도회' }))}
      ${L('주소')}${V(3, !ed && h.address ? `<a class="f addr${pLen(h.address) > 26 ? ' long' : ''}" href="${esc(mapURL(h.address))}" target="_blank" rel="noopener noreferrer" title="구글 지도에서 보기(동 · 호수는 보내지 않습니다)">${esc(h.address)}</a>` : inp('h|address', h.address, { label: '주소' }), 'addr2')}
      ${L('교육내용')}${V(3, area(b('training'), p.training, '교육내용', { n: 'train', ph: '새가족 수료(26)' }))}
      ${workCells(p, b)}
      ${L('취미')}${V(3, inp(b('hobby'), p.hobby, { label: '취미' }))}
      ${L('인도자')}${V(1, !ed && p.guide ? `<button type="button" class="f lkf" data-act="open-guide" data-name="${esc(p.guide)}" title="${esc(p.guide)}의 카드 열기">${esc(p.guide)}</button>` : inp(b('guide'), p.guide, { label: '인도자' }))}
    </div>
    <div class="kgrid kfam"><div class="kl k-vert">가족사항</div>
      <div class="tw"><table class="fam"><colgroup><col style="width:8%"><col style="width:6.5%"><col style="width:3.8%"><col style="width:11%"><col style="width:3.4%"><col style="width:9.8%"><col style="width:6.5%"><col style="width:8.5%"><col style="width:4.8%"><col><col style="width:13.8%"><col style="width:13%"></colgroup>
      <thead><tr><th>이름</th><th>관계</th><th>성별</th><th>생년월일</th><th>음양</th><th>신급</th><th>직분</th><th>직업</th><th>종교</th><th>기타</th><th class="plus" title="종이 카드에는 없는 칸입니다. 목장 · 셀은 그분의 카드에서 고칩니다">목장/셀</th><th class="plus" title="종이 카드에는 없는 칸입니다">휴대폰</th></tr></thead>
      <tbody>${(t => others.map(q => famRow(q, t)).join(''))(ed ? relShow(vm) : ownTerms(p))}${ed ? '' : `<tr class="pad">${'<td></td>'.repeat(12)}</tr>`.repeat(Math.max(1, famRows() - others.length - far.length))}${far.map(farRow).join('')}</tbody></table></div>
    </div>
    <div class="famfoot">${relNone(p) ? `<span class="relno">아래 "세대주와의 관계"를 적어 주세요(딸 · 아들 …). 비어 있어 가족의 관계를 알 수 없습니다.</span>` : ''}${ed ? `<button class="btn sm add" data-act="add-person">+ 가족 줄</button><span class="hint tip" title="가족사항에서 Enter는 아래 칸, 마지막 줄에서는 새 줄. 날짜는 650312처럼, 성별은 ㄴ/ㅇ만 쳐도 됩니다">${ownRel(vm) || (/^외?(손자|손녀|손주)$/.test(relWord(p.rel)) && vm.fam.some(q => q.rel === '세대주' && q !== p)) ? `관계는 ${esc(p.name || '이 카드의 주인')}님 기준으로 적습니다 · ` : p.rel && p.rel !== '세대주' ? (RAW_DEP.test(relWord(p.rel)) ? `보이는 관계는 ${esc(p.name || '주인')}님 기준 · 고치거나 새로 적는 관계는 세대주 기준(배우자 · 자녀로 적는 줄은 ${esc(p.name || '주인')}님 기준) · ` : `보이는 관계는 ${esc(p.name || '주인')}님 기준 · 고치거나 새로 적는 관계는 세대주 기준${/^(며느리|사위)$/.test(relWord(p.rel)) ? `(아들 · 딸로 적는 줄은 ${esc(p.name || '주인')}님의 자녀)` : ''} · `) : ''}Tab 옆칸 · Enter 다음칸${ME.all ? '' : ' · 가족 줄에는 같은 부서의 형제자매만(부모는 기타 칸에)'}</span>` : `<span class="hint tip">${[others.length ? '가족 줄을 누르면 그 사람의 카드가 열립니다.' + (ME.all ? (others.some(x => sideOf(x) !== S.side) ? ` "${sideName(S.side === 'e' ? 'a' : 'e')}"라고 표시된 가족은 누르면 그쪽으로 넘어갑니다.` : '') : ' 다른 부서 · 장년 가족은 이름 · 관계 · 휴대폰만 보입니다.') : '', noHead ? '세대주(부모)의 카드가 아직 없어, 관계는 부모를 기준으로 적혀 있습니다.' : ''].filter(Boolean).join(' ')}</span>`}</div>
  </section>
  <section class="blk"><div class="blk-head"><h2>소속 · 교적 상태</h2><span class="hint"><span class="xh">종이 카드에 칸이 없는 것 — 어느 부서 소속인지, 지금 교인인지(재적 · 이명 · 전출 · 소천 · 제적 · 보관 · 타교인) · </span>${esc(head && head.name ? head.name : p.name || '새')} 가정 ${vm.fam.filter(x => x === p || !blankPerson(x)).length}명${!ed && p.upBy ? ` · 마지막 저장 ${esc(p.upBy)}${p.upAt ? ' ' + esc(dayOf(p.upAt)) : ''}` : ''}</span></div>
    <div class="kgrid kmng">
      ${L('소속')}${V(1, sel(b('dept'), p.dept, newD ? ME.depts : DB.lists.depts, '소속', newD && ME.depts.length < 2))}
      <div class="kl l2">세대주와의<br>관계</div>${V(1, inp(b('rel'), p.rel, { list: 'dl-rels', label: '세대주와의 관계' }))}
      ${L('교적 상태')}${V(1, `<select class="f" data-b="${b('status')}"${ed ? '' : ' disabled tabindex="-1"'} aria-label="교적 상태">${STATUSES.map(st => `<option${st === p.status ? ' selected' : ''}>${st}</option>`).join('')}</select>`)}
      ${L('변동일')}${V(3, inp(b('statusDate'), p.statusDate, { n: 'date', label: '변동일', hint: '이명 · 전출 · 소천 · 제적한 날' }))}
      ${L('사유')}${V(1, inp(b('statusNote'), p.statusNote, { label: '사유 · 옮겨 간 교회', hint: '까닭 · 옮긴 교회' }))}
      ${L('종교')}${V(1, inp(b('religion'), p.religion, { list: 'dl-religion', label: '종교(교인이 아닌 가족)', hint: '비교인만' }))}
      ${L('기타')}${V(5, inp(b('note'), p.note, { label: '기타', hint: '그 밖에 적어 둘 것', tip: true }))}
    </div>${pastHTML(p)}</section>
  ${kinBlock(p)}
  <section class="blk prayblk"><div class="blk-head"><h2>기도제목</h2><span class="hint xh">${ed ? '줄을 바꾸려면 Shift+Enter · "+ 오늘"은 때마다 칸 맨 위에 오늘 날짜를 넣습니다' : '새해 · 상시 · 때마다로 나눠 적습니다 — 명단 → 기도제목에서 모아 봅니다'}</span></div>
    <div class="kgrid kpray">
      ${prayYRow(p, ed, b)}
      ${L('상시')}${V(9, area(b('pray'), p.pray || '', '상시 기도제목', { ph: '예: 자녀의 진로, 부모님의 건강, 배우자를 위한 기도' }))}
      <div class="kl l2">때마다${ed ? '<button type="button" class="py-add" data-act="pray-today" title="때마다 칸 맨 위에 오늘 날짜로 새 줄을 넣습니다">+ 오늘</button>' : ''}</div>${V(9, area(b('prayT'), p.prayT || '', '때마다 생기는 기도제목', { ph: '예: 26.12.20 아버지 수술' }))}
    </div></section>
  ${ME.all ? `<section class="blk"><div class="blk-head"><h2>심방카드</h2><span class="hint" id="vis-n">${(n => (n ? n + '건' : ''))(vm.visits.filter(keepVisit).length)}</span><span class="sp"></span><button class="btn sm" data-act="add-visit">+ 심방 기록</button></div>${visitsHTML(vm)}</section>` : ''}
  ${dl('dl-rels', DB.lists.rels)}${dl('dl-rels-kid', OWN_KID)}${dl('dl-rels-mate', OWN_MATE)}${dl('dl-faiths', DB.lists.faiths)}${dl('dl-offices', [...new Set([...DB.lists.offices, ...OFFICE_NAMES])])}${dl('dl-societies', [...new Set(DB.people.map(q => q.society).filter(Boolean))].sort(ko))}${dl('dl-religion', RELIGIONS)}
  </article>`;
}
/* 가족 관계: 이 카드의 주인을 기준으로 윗대부터 아랫대까지, 같은 집 가족과 다른 가정의 친척을 함께 보여 준다(누르면 그분의 카드).
   다른 가정의 친척은 "부모 카드 잇기"로 이어 둔 선(pa · ma)과 가정 안의 관계에서 계산한다(core.js kinOf) */
function kinBlock(p) {
  if (!IDX.person.get(p.id)) return '';   // 아직 저장하지 않은 새 카드
  const L = kinOf(p.id), gens = kinGens(p.id, L), far = L.filter(x => x.far), G = kinGraph(), nm = id => { const q = G.P.get(id); return q ? q.name : ''; };
  const GEN = g => (g >= 3 ? '증조부모 대' : g === 2 ? '조부모 대' : g === 1 ? '부모 대' : g === 0 ? '같은 대' : g === -1 ? '자녀 대' : g === -2 ? '손주 대' : '증손 대'), rows = new Map(); L.forEach(x => { if (!rows.has(x.gen)) rows.set(x.gen, []); rows.get(x.gen).push(x); });
  const chip = x => `<button type="button" class="kchip${noCard(x.p) ? ' noc' : ''}${x.far ? ' far' : ''}${x.p.status !== '재적' ? ' off' : ''}${x.sure === 'ask' ? ' ask' : ''}" data-act="kin-open" data-hid="${x.p.hid}" data-mid="${x.p.id}" title="${esc([x.sure === 'ask' && x.w && x.kind !== 'inlaw' && x.kind !== 'side' ? (!/또는/.test(x.term) ? `${x.chon}촌쯤(확인 필요)` : {  '2,1': '1촌 또는 3촌(확인 필요)', '1,2': '1촌 또는 3촌(확인 필요)', '2,2': '2촌 또는 4촌(확인 필요)' }[x.w.u + ',' + x.w.d] || '촌수 확인 필요') : x.sure === 'ask' ? '확인 필요' : x.chon ? x.chon + '촌' : '', x.p.dept, x.p.office, x.p.status !== '재적' ? x.p.status : '', x.far ? houseName(x.p.hid) + ' 가정' : '같은 집'].filter(Boolean).join(' · '))}"><i>${esc(x.term)}${x.sure === 'ask' ? ' ?' : ''}</i>${ripMark(x.p)}${esc(x.p.name)}${x.p.status === '타교인' ? '<small class="oc">타교인</small>' : ''}${x.far ? `<small>${esc(houseName(x.p.hid) === x.p.name ? '다른 가정' : houseName(x.p.hid) + ' 가정')}</small>` : ''}</button>`;
  const mine = [...(G.par.get(p.id) || [])].map(id => G.P.get(id)).filter(Boolean), has = { pa: mine.some(q => q.sex === '남') && !candSays(p, 'pa'), ma: mine.some(q => q.sex === '여') && !candSays(p, 'ma') };   // 합칠 때 후보가 여럿이었던 자리는 잇기 단추를 낸다(13차 발견 289)   // 이미 알고 있는 부모(같은 집의 세대주 부부 등)가 있으면 잇기 단추를 내지 않는다
  const mateOf = k => { const o = k === 'pa' ? 'ma' : 'pa', a = p[o] && G.P.get(p[o]), m = a && G.mate.get(a.id) && G.P.get(G.mate.get(a.id)); return m && m.id !== p.id && m.sex !== (k === 'pa' ? '여' : '남') && gapOver15(m.birth, p.birth, m.lunar, p.lunar) !== false ? m : null; };   // 나이(음력 포함)가 맞지 않으면 권하지 않는다(12차 발견 293)   // 이어 둔 한쪽 부모의 배우자(저절로 잇지 않고 권하기만 한다)
  const can = ME.all, sug = can ? kinSuggest(p) : [], gue = can ? kinGuess(p) : [], par = k => (p[k] && G.P.get(p[k]) ? `<span class="kpar">${k === 'pa' ? '아버지' : '어머니'} 카드 <b>${esc(nm(p[k]))}</b>${can ? `<button type="button" class="lnk" data-act="kin-link" data-k="${k}">바꾸기</button><button type="button" class="lnk" data-act="kin-unlink" data-k="${k}">끊기</button>` : ''}</span>` : can && has[k] ? `${(g => (g ? `<button type="button" class="btn sm primary" data-act="kin-sug" data-k="${k}" data-id="${g.parent.id}" title="기타 칸에는 ${k === 'pa' ? '부' : '모'}가 ${esc(g.parent.name)}(으)로 적혀 있습니다. 같은 집의 세대주 배우자가 친부모가 아니면 이으세요">기타의 ${k === 'pa' ? '부' : '모'} ${esc(g.parent.name)} 카드 잇기</button>` : ''))(sug.find(x => x.k === k))}` : can && !has[k] ? `${(g => (g ? `<button type="button" class="btn sm primary" data-act="kin-sug" data-k="${k}" data-id="${g.parent.id}" title="기타 칸에 적힌 이름과 같은 카드가 하나 있습니다${mateOf(k) && mateOf(k).id === g.parent.id ? ` · 이어 둔 ${k === 'pa' ? '어머니' : '아버지'}의 배우자이기도 합니다` : ''}">기타의 ${k === 'pa' ? '부' : '모'} ${esc(g.parent.name)} 카드 잇기</button>` : ''))(sug.find(x => x.k === k))}${(g => (g ? `<button type="button" class="btn sm primary" data-act="kin-sug" data-k="${k}" data-id="${g.parent.id}" title="같은 집에 ${esc(g.parent.rel)}이(가) 한 분뿐이라 권합니다. 이분의 자녀가 맞을 때만 이으세요">같은 집의 ${esc(g.parent.rel)} ${esc(g.parent.name)} 카드 잇기</button>` : ''))(gue.find(x => x.k === k && !sug.some(y => y.k === k && y.parent.id === x.parent.id)))}${(q => (q && !gue.some(x => x.k === k && x.parent.id === q.id) && !sug.some(x => x.k === k && x.parent.id === q.id) ? `<button type="button" class="btn sm" data-act="kin-sug" data-k="${k}" data-id="${q.id}" title="이어 둔 ${k === 'pa' ? '어머니' : '아버지'}의 배우자입니다. 친부모가 맞을 때만 이으세요">${k === 'pa' ? '어머니' : '아버지'}의 배우자 ${esc(q.name)} 카드 잇기</button>` : ''))(mateOf(k))}` : ''), join = can ? ['pa', 'ma'].filter(k => !(p[k] && G.P.get(p[k])) && !has[k]) : [];
  return `<section class="blk kinblk"><div class="blk-head"><h2>가족 관계</h2><span class="hint">${[gens >= 2 ? `재적 ${gens}대가 함께` : '', far.length ? `다른 가정의 친척 ${far.length}명` : ''].filter(Boolean).join(' · ') || '다른 집의 부모 · 형제자매 · 자녀 카드도 이을 수 있습니다.'}</span><span class="sp"></span><span class="kin-tools${S.editing ? ' ed' : ''}"${S.editing ? ' inert title="저장한 뒤에 바꿀 수 있습니다"' : ''}>${par('pa')}${par('ma')}${can ? farSibs(p).map(q => `<span class="kpar">형제자매 <b>${esc(q.name)}</b><button type="button" class="lnk" data-act="kin-unsib" data-id="${q.id}">끊기</button></span>`).join('') + `<button type="button" class="btn sm" data-act="kin-join" data-k="${join.join()}">카드 잇기 ▾</button>` : ''}</span>${L.length ? '<button type="button" class="btn sm" data-act="kin-pane">가족 관계 보기</button><button type="button" class="btn sm" data-act="kin-tree">가계도</button>' : ''}</div>
    ${L.length ? `<div class="kin">${[...rows.keys()].sort((a, b) => b - a).map(g => `<div class="kin-row${g === 0 ? ' me' : ''}"><span class="gen">${GEN(g)}</span><span class="chips">${g === 0 ? `<span class="kchip self"><i>본인</i>${esc(p.name)}</span>` : ''}${rows.get(g).map(chip).join('')}</span></div>`).join('')}</div>` : ''}</section>`;
}
/* 이름 아래의 가족 요약 — 카드를 볼 때도 고칠 때도 늘 같은 자리에 한 줄(레이아웃이 달라지지 않게). 배우자 · 자녀, 그리고 다른 가정에 있는 부모 · 형제자매 */
function kinSumHTML(p) {
  if (!p || !IDX.person.get(p.id)) return '<div class="kinsum" id="kinsum"><span class="ks-none">저장하면 가족 관계가 여기에 보입니다.</span></div>';
  const L = kinOf(p.id), nm = x => `<span class="${isRip(x.p) ? 'ks-rip' : ''}">${ripMark(x.p)}${esc(x.p.name)}</span>${x.sure === 'ask' ? '?' : ''}`, pick = f => L.filter(f), list = (label, a) => (a.length ? `<span class="ks-g"><i>${label}</i>${a.slice(0, 4).map(nm).join(', ')}${a.length > 4 ? ` 외 ${a.length - 4}` : ''}</span>` : '');
  /* 부모와 배우자 쪽 부모(시부모 · 처부모)는 따로 센다. 여기에 이름이 나오지 않는 다른 가정의 친척(조부모 · 삼촌 · 사촌 …)도 있다는 것은 알린다 */
  const mate = pick(x => x.kind === 'mate'), kids = pick(x => x.kind === 'blood' && x.gen === -1 && x.chon === 1), par = pick(x => x.far && x.gen === 1 && x.chon === 1 && x.kind !== 'side' && !/의 배우자$/.test(x.term)), sib = pick(x => x.far && x.kind === 'blood' && x.gen === 0 && x.chon === 2 && x.sure !== 'ask'), inl = pick(x => x.far && x.kind === 'side' && x.gen === 1 && x.chon === 1);
  const gpa = pick(x => x.far && x.gen === 2 && x.chon === 2 && x.kind !== 'side'), kil = pick(x => x.far && x.kind === 'inlaw' && x.gen === -1 && x.chon === 1), gkd = pick(x => x.far && x.kind === 'blood' && x.gen === -2 && x.chon === 2);   // 조부모 · 며느리 · 사위 · 손주(17차 발견 500)
  const told = new Set([...mate, ...kids, ...par, ...sib, ...inl, ...gpa, ...kil, ...gkd]), rest = pick(x => x.far && !told.has(x)), farN = pick(x => x.far).length, askN = pick(x => x.sure === 'ask').length;
  const cnt = (label, a) => (a.length ? `<span class="ks-g ks-c"><i>${label}</i>${a.length}명</span>` : '');   // 한 줄에 다 넣지 못하므로 손주 · 며느리 · 조부모는 수로 — 배우자 · 자녀 · 부모 · 형제자매의 이름이 줄어들지 않게(19차 발견 596)
  const near = [list('배우자', mate), list('자녀', kids)].filter(Boolean).join(''), few = !mate.length && !kids.length && !par.length && !sib.length, side = few ? list : cnt, far = [list('부모', par), list('형제자매', sib), list(p.sex === '여' ? '시부모' : p.sex === '남' ? '처부모' : '배우자 부모', inl), side('조부모', gpa), side('며느리 · 사위', kil), side('손주', gkd), rest.length ? (par.length || sib.length || inl.length ? `<span class="ks-g"><i>그 밖의 친척</i>${rest.length}명</span>` : list('친척', rest)) : ''].filter(Boolean).join('');
  const none = L.length ? '같은 가정의 가족만 있습니다.' : ME.all ? '이어진 가족이 없습니다.' : '가족은 아래 가족사항에 보입니다.';
  const body = near || far ? `${near}${far ? `<span class="ks-far">다른 가정</span>${far}` : ''}` : `<span class="ks-none">${none}</span>`;
  const brief = L.length ? `${ME.all ? '가족' : '우리 부서 가족'} ${L.length}명${farN ? ` · 다른 가정 ${farN}명` : ''}${askN ? ` · 확인 필요 ${askN}` : ''}` : none;   // 좁은 화면: 이름을 "배… / 자…"로 줄이지 않고 수만 보인다
  return `<div class="kinsum" id="kinsum"><span class="ks-full">${body}</span><span class="ks-brief">${brief}</span><span class="sp"></span>${L.length ? '<button type="button" class="btn sm" data-act="kin-pane">가족 관계 보기</button>' : ''}${ME.all ? '' : `<button type="button" class="btn sm" data-act="req-new">수정 요청${reqNew().length ? ` <b class="rqn">${reqNew().length}</b>` : ''}</button>`}${scanBtn(p)}</div>`;
}
/* 가족 관계 보기: 카드 옆에 여는 창(좁은 화면에서는 한 화면 가득). 가정별로 묶어 보여 주고, 이름을 누르면 그분을 기준으로 다시 보여 준다.
   보는 동안 열어 둔 카드(고르던 사람 · 고치던 내용 · 적던 심방 기록)는 건드리지 않는다 — 카드를 바꾸는 것은 "교적 카드 열기"를 누를 때뿐이다.
   KP: { origin: 처음 연 사람, focus: 지금 기준인 사람 } */
const KP = { origin: null, focus: null };
function kinGroupStat(pid, L) {   // 이 사람과 이어진 가족 전체: 가정 · 사람 · 세대 · 소속(재적만 센다 — 출석은 교적부에 적지 않는다)
  const me = IDX.person.get(pid), all = [me, ...L.map(x => x.p)].filter(Boolean), act = all.filter(q => q.status === '재적'), by = new Map(); act.forEach(q => by.set(q.dept || '소속 없음', (by.get(q.dept || '소속 없음') || 0) + 1));
  const gens = new Set([0, ...L.filter(x => x.kind !== 'side').map(x => x.gen)]);
  return { homes: new Set(all.map(q => q.hid)).size, n: all.length, act: act.length, gens: Math.max(...gens) - Math.min(...gens) + 1, depts: [...by].sort((a, b) => b[1] - a[1]) };
}
function kinPaneHTML() {
  const me = IDX.person.get(KP.focus), org = IDX.person.get(KP.origin); if (!me) return '';
  const L = kinOf(me.id), st = kinGroupStat(me.id, L), homes = new Map(); [{ p: me, self: true }, ...L].forEach(x => { if (!homes.has(x.p.hid)) homes.set(x.p.hid, []); homes.get(x.p.hid).push(x); });
  const order = [me.hid, ...[...homes.keys()].filter(h => h !== me.hid).sort((a, b) => Math.max(...homes.get(b).map(x => x.gen || 0)) - Math.max(...homes.get(a).map(x => x.gen || 0)) || ko(houseName(a), houseName(b)))];   // 내 가정 먼저, 그다음 윗대의 가정부터
  const SURE = { ok: ['적힌 관계', '교적 카드에 적힌 그대로입니다(배우자 · 부모 · 자녀 · 같은 집의 형제자매)'], calc: ['셈한 호칭', '적힌 관계를 따라가 셈한 호칭입니다'], ask: ['확인 필요', '근거가 모자라 정하지 않았습니다'] };
  const row = x => { const q = x.p, why = x.self ? '' : kinWhy(me.id, x); return `<li class="kp-row${q.status !== '재적' ? ' off' : ''}${x.self ? ' self' : ''}"><button type="button" class="kp-who" data-kp="go" data-id="${q.id}"${x.self ? ' disabled' : ''} title="${x.self ? '' : '이분을 기준으로 보기'}"><i>${esc(x.self ? '기준' : x.term)}</i><b>${ripMark(q)}${esc(q.name)}</b><small>${esc([q.office, q.dept, agePText(q), q.status !== '재적' ? q.status : ''].filter(Boolean).join(' · '))}</small></button>${x.self ? '' : `<span class="kp-sure ${x.sure}" title="${SURE[x.sure][1]}">${SURE[x.sure][0]}</span>`}${why ? `<div class="kp-why">${esc(why)}</div>` : ''}</li>`; };
  const home = hid => { const f = homes.get(hid).slice().sort((a, b) => (b.gen || 0) - (a.gen || 0) || (a.chon || 0) - (b.chon || 0) || ko(a.p.birth || '9', b.p.birth || '9')), h = IDX.house.get(hid) || {}, nv = (IDX.vis.get(hid) || []).length;
    return `<section class="kp-home${hid === me.hid ? ' mine' : ''}"><h3>${esc(houseName(hid))} 가정<small>${hid === me.hid ? '기준이 되는 분의 가정' : '다른 가정'}${ME.all && h.address ? ' · ' + esc(h.address) : ''}${ME.all && nv ? ` · 심방 기록 ${nv}건` : ''}</small></h3><ul>${f.map(row).join('')}</ul></section>`; };
  return `<header class="kp-head"><h2>가족 관계</h2><button type="button" class="btn ghost sm" data-kp="close" title="Esc">닫기 <kbd>Esc</kbd></button></header>
    <div class="kp-focus"><div class="kp-name"><b>${ripMark(me)}${esc(me.name)}</b>${me.office ? ' ' + esc(officeKind(me.office)) : ''} <span>기준</span><small>${esc([me.dept, agePText(me), me.status !== '재적' ? me.status : '', houseName(me.hid) + ' 가정'].filter(Boolean).join(' · '))}</small></div>
      <div class="kp-acts">${org && org.id !== me.id ? `<button type="button" class="btn sm primary" data-kp="back" aria-label="${esc(org.name)} 기준으로 돌아가기">‹ ${esc(org.name)} 기준으로</button>` : '<button type="button" class="btn sm primary" tabindex="-1" aria-hidden="true" style="visibility:hidden">‹ 기준으로</button>'}<button type="button" class="btn sm" data-kp="card" data-id="${me.id}" aria-label="${esc(me.name)}의 교적 카드 열기">${esc(me.name)} 카드 열기</button></div></div>
    <div class="kp-stat">${L.length ? `이어진 가족 <b>${st.homes}가정 · ${st.n}명</b> · 재적 ${st.act}명${st.n - st.act ? ` · 재적 아님 ${st.n - st.act}명` : ''} · ${st.gens}대${st.depts.length ? ' · ' + st.depts.map(([d, n]) => `${esc(d)} ${n}`).join(' · ') : ''}` : '이어진 가족이 없습니다.'}</div>
    <div class="kp-find"><span>찾기</span>${[0, 1, 2, 3, 5, 4].map(i => { const n = L.filter(KP_ONLY[i]).length, t = i === 5 ? (me.sex === '여' ? '시부모' : me.sex === '남' ? '처부모' : '배우자 부모') : KP_NAME[i]; return i === 5 && !n ? '' : `<button type="button" class="kp-chip${KP.only === i ? ' on' : ''}" data-kp="only" data-i="${i}"${n ? '' : ' disabled'}>${t} ${n}</button>`; }).join('')}</div>
    <div class="kp-body" data-only="${KP.only == null ? '' : KP.only}">${order.map(home).join('')}</div>
    <div class="kp-legend"><span class="kp-sure ok">적힌 관계</span> 카드에 적힌 그대로 <span class="kp-sure calc">셈한 호칭</span> 적힌 관계를 따라가 셈함 <span class="kp-sure ask">확인 필요</span> 근거가 모자람 · 이름을 누르면 그분 기준으로 바뀝니다</div>`;
}
/* 찾기 단추(번호는 바꾸지 않는다): 0 부모(배우자 쪽 부모는 넣지 않는다) · 1 자녀 · 2 형제자매 · 3 손주 · 4 확인 필요 · 5 배우자 쪽 부모(시부모 · 처부모) */
const KP_NAME = ['부모', '자녀', '형제자매', '손주', '확인 필요', '배우자 부모'], KP_ONLY = [x => x.gen === 1 && x.chon === 1 && x.kind !== 'side' && x.kind !== 'inlaw' && !/의 배우자$/.test(x.term),   /* 부모로 확인되지 않은 부모의 배우자(현 배우자)는 부모 수에 넣지 않는다 — 확인 필요에 센다(13차 재검증 192) */   /* 부모의 배우자는 부모 수에 넣지 않는다(확인 필요에 센다 — 12차 발견 252) */ x => x.gen === -1 && x.chon === 1 && x.kind === 'blood', x => x.gen === 0 && x.chon === 2 && x.kind === 'blood', x => x.gen === -2 && x.kind === 'blood', x => x.sure === 'ask', x => x.kind === 'side' && x.gen === 1 && x.chon === 1];
function drawKinPane(keep) {
  let el = $('#kinpane'); const at = keep && el && el.querySelector('.kp-body') ? el.querySelector('.kp-body').scrollTop : 0; if (!KP.focus || !IDX.person.get(KP.focus)) { if (el) { el.remove(); kpTrap(false); const o = KP.opener; KP.opener = null; if (o && o.isConnected) o.focus(); } document.body.classList.remove('kp-open'); return; }
  const fresh = !el; if (fresh) KP.opener = document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
  if (!el) { el = document.createElement('aside'); el.id = 'kinpane'; el.className = 'kinpane'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', '가족 관계'); document.body.appendChild(el);
    el.addEventListener('click', e => { const b = e.target.closest('[data-kp]'); if (!b) return; const k = b.dataset.kp;
      if (k === 'close') { KP.focus = KP.origin = null; drawKinPane(); }
      else if (k === 'go') { KP.focus = b.dataset.id; KP.only = null; drawKinPane(); }
      else if (k === 'back') { KP.focus = KP.origin; KP.only = null; drawKinPane(); }
      else if (k === 'only') { KP.only = KP.only === +b.dataset.i ? null : +b.dataset.i; drawKinPane(); }
      else if (k === 'card') { const q = IDX.person.get(b.dataset.id); if (q) openHouse(q.hid, q.id).then(() => { if (S.mid === q.id) { KP.focus = KP.origin = null; drawKinPane(); } }); } }); }   // 카드를 여는 것은 이 단추뿐(고치던 것이 있으면 먼저 묻는다)
  document.body.classList.add('kp-open'); el.innerHTML = kinPaneHTML();
  if (!KP.esc) { KP.esc = true; document.addEventListener('keydown', e => { if (e.key === 'Escape' && KP.focus && $('#modal').hidden) { KP.focus = KP.origin = null; drawKinPane(); } }); }
  if (KP.only != null) { const me = KP.focus, keep = new Set(kinOf(me).filter(KP_ONLY[KP.only]).map(x => x.p.id)); el.querySelectorAll('.kp-row').forEach(li => { const b = li.querySelector('[data-id]'); li.hidden = !(b && keep.has(b.dataset.id)); }); el.querySelectorAll('.kp-home').forEach(sec => { sec.hidden = ![...sec.querySelectorAll('.kp-row')].some(li => !li.hidden); }); }
  const body = el.querySelector('.kp-body'); if (body) body.scrollTop = at;
  kpTrap(true); if (fresh || !el.contains(document.activeElement)) { const c = el.querySelector('[data-kp="close"]'); if (c) c.focus({ preventScroll: true }); }   // 15차 발견 396
}
/* 창이 화면을 덮는 너비(1199px 아래)에서는 뒤의 카드에 초점이 가지 않게 한다(inert) — 창 안에서만 Tab */
function kpTrap(on) { const app = $('#app'); if (!app) return; const cover = on && matchMedia('(max-width:1199px)').matches; if (app.inert !== cover) app.inert = cover; }
function openKinPane(pid) { KP.origin = pid; KP.focus = pid; KP.only = null; drawKinPane(); }
/* 가족 관계 창은 "열어 둔 카드의 사람"을 따라간다: 다른 카드를 열면(목록 · 가족 줄 · 친척 이름) 그분 기준으로 바뀌고, 카드를 닫거나 새 카드를 적기 시작하면 창도 닫힌다.
   창 안에서 이름을 눌러 둘러보는 것은 카드를 바꾸지 않으므로 여기에 걸리지 않는다(같은 카드를 고치거나 저장해 다시 그려도 그대로) */
function syncKinPane() {
  if (!KP.origin) return; const id = S.hid && S.mid && IDX.person.get(S.mid) ? S.mid : null; if (id === KP.origin) { if (!S.editing) drawKinPane(true); return; }   // 같은 카드: 저장한 뒤의 내용(심방 기록 수 · 고친 관계)으로 다시 그린다 — 기준과 보던 자리는 그대로
  if (id) { KP.origin = KP.focus = id; KP.only = null; } else KP.origin = KP.focus = null;
  drawKinPane();
}
/* 찾기 칸의 "○○○ 자녀" · "○○○ 부모"(거꾸로 찾기): 이름 뒤에 관계를 적으면 그분의 그 가족을 보여 준다. 직분을 붙여 적어도 된다("○○○ 장로 자녀") */
const KIN_ASK = { 부모: x => x.gen === 1 && x.chon === 1 && x.kind !== 'side', 시부모: x => x.kind === 'side' && x.gen === 1 && x.chon === 1, 처부모: x => x.kind === 'side' && x.gen === 1 && x.chon === 1, 자녀: x => x.gen === -1 && x.chon === 1 && x.kind === 'blood', 아들: x => x.gen === -1 && x.chon === 1 && x.kind === 'blood' && x.p.sex === '남', 딸: x => x.gen === -1 && x.chon === 1 && x.kind === 'blood' && x.p.sex === '여', 배우자: x => x.kind === 'mate', 형제: x => x.gen === 0 && x.chon === 2 && x.kind === 'blood', 형제자매: x => x.gen === 0 && x.chon === 2 && x.kind === 'blood', 손주: x => x.gen === -2 && x.kind === 'blood', 조부모: x => x.gen === 2 && x.kind === 'blood', 가족: () => true, 친척: x => x.far };
function kinQuery(q) {
  const m = /^(.+?)\s+(부모|시부모|처부모|자녀|아들|딸|배우자|형제자매|형제|손주|조부모|가족|친척)$/.exec(String(q || '').trim()); if (!m) return null;
  const name = m[1].replace(/\s*(목사|전도사|장로|권사|안수집사|집사|성도)$/, '').replace(/\s/g, ''), who = DB.people.filter(p => !p.shadow && p.name && p.name.replace(/\s/g, '') === name); if (!who.length) return null;
  return { rel: m[2], groups: who.map(p => ({ p, list: kinOf(p.id).filter(KIN_ASK[m[2]]) })) };
}
/* 자녀 카드(cid)를 그분 자신의 카드(oid)에 합치고 부모 카드를 잇는다 — 남는 카드의 가정 · 배우자 · 자녀 · 심방은 그대로(분가 유지).
   부모는 자녀 카드가 있던 가정의 세대주(그 자녀로 적혀 있었다). 나이가 맞지 않으면(열다섯 살 넘게 차이 나지 않으면) 잇지 않는다 */
async function kinJoin(cid, oid) {
  const c = IDX.person.get(cid), o = IDX.person.get(oid); if (!c || !o || c === o) return false;
  const head = famOf(c.hid).find(q => q.rel === '세대주' && q !== c);
  const rowP = k => o.rel === '세대주' && famOf(o.hid).some(q => q !== o && q.rel === (k === 'pa' ? '부' : '모') && q.id !== (head || {}).id);   // 지금 가정에 다른 부 · 모 줄이 있으면 잇지 않는다(14차 발견 367)
  const par = isKid(c.rel) && head && head.id !== o.id && head.hid !== o.hid && head.sex && !rowP(head.sex === '여' ? 'ma' : 'pa') && gapOver15(head.birth, o.birth || c.birth, head.lunar, o.birth ? o.lunar : c.lunar) !== false ? [[head.id, head.sex === '여' ? 'ma' : 'pa']] : [];   // 세대주만(그 자녀로 적혀 있었다). 세대주의 배우자는 권하기만 한다
  const cl = (c.links || []).find(v => v[0] === 'c'), src = cl ? 'f' + cl.slice(1) : '';   // 이 자녀 카드를 만든 명단의 줄 — 그 줄을 나중에 "다른 사람"으로 정하면 이 선을 끊을 수 있게 적어 둔다
  if (!(await mergePeople(o.id, [c.id], { parSrc: src, stay: true }))) return false;   // 분가 유지: 자기 가정의 카드(o)는 그 가정 그대로
  reindex(); const O = IDX.person.get(oid); par.forEach(([aid, key]) => { const A = IDX.person.get(aid); if (A && O && !O[key] && !(O.links || []).some(v => v.startsWith(key[0] + 'c~'))) linkParent(O, key, A, true, src); });   // 합치면서 그 자리의 후보가 여럿이라 "확인 필요"로 남겼으면 여기서 한 분으로 정하지 않는다(17차 발견 478)
  return commit();
}
/* 같은 식구가 두 가정에 적힌 경우(dupHouses): 겹치는 분을 남길 가정 쪽 카드(k)로 한 장씩 합친다 — 그 가정은 그대로(분가 유지).
   없어질 쪽의 세대주 → 배우자 → 나머지 차례로 합친다(자녀 카드를 합칠 때 겹치는 세대주를 부모로 잇지 않게). 겹치지 않는 세대주(부모)의 자녀였으면 부모 카드를 잇는다(kinJoin).
   다 합친 뒤 다른 쪽 가정에 세대주 · 배우자 없이 식구만 남으면 남길 가정으로 옮긴다. 돌려주는 것: 합친 사람 수 */
async function dupHouseJoin(x) {
  const rank = id => { const p = IDX.person.get(id); return !p ? 9 : p.rel === '세대주' ? 0 : REL_SPOUSE.includes(p.rel) ? 1 : 2; }, shared = new Set(x.pairs.map(p => p[1])), pre = new Map(), kidsOf0 = new Map(); let n = 0;
  /* 없어질 쪽에서 세대주 · 배우자이던 분의 자녀(겹치지 않는 식구): 남는 카드를 부모 카드로 먼저 이어 둔다 — 본가를 남기는 쪽으로 합쳐도 손자가 조부모의 아들로 읽히지 않게(18차 발견 520) */
  { const G = kinGraph(); x.pairs.forEach(([kid, oid]) => { const Kp = IDX.person.get(kid), O = IDX.person.get(oid); if (!Kp || !O || !(O.rel === '세대주' || REL_SPOUSE.includes(O.rel))) return; const s = normSex(O.sex) || normSex(Kp.sex), slot = s === '남' ? 'pa' : s === '여' ? 'ma' : '';
      (G.kids.get(O.id) || []).forEach(id => { const c = IDX.person.get(id); if (c && c.hid === O.hid && !shared.has(c.id) && slot && !c[slot] && c.pa !== Kp.id && c.ma !== Kp.id && gapOver15(Kp.birth || O.birth, c.birth, Kp.birth ? Kp.lunar : O.lunar, c.lunar) !== false) { c[slot] = Kp.id; c[slot + 'By'] = ''; if (!pre.has(oid)) pre.set(oid, []); pre.get(oid).push([c.id, slot, Kp.id]); }
        if (c && c.hid === O.hid && !shared.has(c.id)) { if (!kidsOf0.has(oid)) kidsOf0.set(oid, []); kidsOf0.get(oid).push(c.id); } }); }); reindex(); }
  for (const [kid, oid] of x.pairs.slice().sort((a, b) => rank(a[1]) - rank(b[1]))) { const K = IDX.person.get(kid), O = IDX.person.get(oid); if (!K || !O) continue;
    const head = famOf(O.hid).find(q => q.rel === '세대주' && q !== O);
    /* 세대주가 없는 가정(자녀만 있는 가정)에 "아버지 · 어머니"로 적혀 있던 줄: 그 집의 자녀는 이분의 자녀다 → 합친 뒤 남는 카드를 부모 카드로 이어 둔다 */
    const pk = !head && /^(아버지|어머니)$/.test(relWord(O.rel)) ? (relWord(O.rel) === '아버지' ? 'pa' : 'ma') : '', kids = pk ? famOf(O.hid).filter(q => q !== O && isKid(q.rel) && !shared.has(q.id)).map(q => q.id) : [];
    const okJ = isKid(O.rel) && head && !shared.has(head.id) ? await kinJoin(O.id, K.id) : await mergePeople(K.id, [O.id], { stay: true });
    /* 합치지 못한 짝(다른 분으로 밝혀졌거나 부모 · 자녀로 이어진 사이): 미리 이어 둔 부모 카드도 되돌린다(19차 발견 612) */
    if (!okJ) { (pre.get(oid) || []).forEach(([cid, k, kid2]) => { const c = IDX.person.get(cid); if (c && c[k] === kid2) { c[k] = ''; c[k + 'By'] = ''; } }); kidsOf0.delete(oid); reindex(); if (pre.has(oid)) await commit(); }
    if (okJ) { n++;
      if (kids.length) { reindex(); const P = IDX.person.get(kid); kids.forEach(id => { const c = IDX.person.get(id); if (P && c && !c[pk] && c.pa !== P.id && c.ma !== P.id && gapOver15(P.birth, c.birth, P.lunar, c.lunar) !== false) linkParent(c, pk, P, true); }); await commit(); } } }
  reindex(); const left = famOf(x.drop);
  if (n && left.length && IDX.house.get(x.keep) && !left.some(q => q.rel === '세대주' || REL_SPOUSE.includes(q.rel))) {
    /* 옮겨 가는 식구의 관계는 남는 가정의 세대주 기준으로 다시 적는다(손자 · 손녀 · 며느리 · 사위) — 옛집의 "아들 · 딸"을 그대로 가져가면 세대를 건너뛴다(520) */
    KINC.key = ''; const H = famOf(x.keep).find(q => q.rel === '세대주'), ts = H ? kinOf(H.id) : [], fix = left.map(q => [q, ts.find(t => t.p.id === q.id)]);
    await mergeHouses(x.keep, x.drop); let ch = false; fix.forEach(([q, t]) => { if (t && t.sure !== 'ask' && /^(손자|손녀|손주|외손자|외손녀|외손주|며느리|사위)$/.test(t.term) && q.rel !== t.term) { q.rel = t.term; ch = true; return; }
      /* 부모의 성별이 비어 부모 카드로 잇지 못한 아이도, 남는 집에서는 "아들 · 딸"의 아이다 → 손주(19차 발견 613) */
      const pr = x.pairs.find(([, oid]) => (kidsOf0.get(oid) || []).includes(q.id)), Kp = pr && IDX.person.get(pr[0]); if (Kp && Kp.hid === q.hid && isKid(Kp.rel) && isKid(q.rel)) { const s = kidSex(q.rel) || normSex(q.sex); q.rel = (sexOf(Kp) === '여' ? '외' : '') + (s === '남' ? '손자' : s === '여' ? '손녀' : '손주'); ch = true; } });
    (x.weak || []).forEach(([a, b]) => { const P1 = IDX.person.get(a), P2 = IDX.person.get(b); if (P1 && P2 && P1.hid === P2.hid) { P1.links = capLinks((P1.links || []).filter(v => v !== 'wk~' + b).concat('wk~' + b)); ch = true; } });   // 이름만 같아 합치지 않은 두 줄: 한 집이 된 뒤에도 약한 후보로만 보인다(19차 발견 614)
    if (ch) await commit(); }
  return n;
}
/* 고르는 목록의 한 줄: 생년월일 · 성별 · 소속 · 번호 · 휴대폰 끝자리. 그래도 똑같이 보이는 줄이 둘 이상이면 카드 표시를 붙여 가린다(기타에 적힌 "[카드 …]"와 같은 값 — 14차 발견 357 · 371) */
function pickRows(rows) {
  const base = q => [q.birth || '생년월일 없음', q.sex, q.dept, q.status !== '재적' && q.status, q.no && '번호 ' + q.no, q.phone && '휴대폰 끝 ' + String(q.phone).replace(/\D/g, '').slice(-4)].filter(Boolean).join(' · '), key = q => q.name + '|' + base(q) + '|' + houseName(q.hid) + '|' + (q.rel || '');
  const n = new Map(); rows.forEach(q => n.set(key(q), (n.get(key(q)) || 0) + 1));
  const more = q => { const v = (IDX.vis.get(q.hid) || []).map(x => x.date).filter(Boolean).sort().pop(), t = String(q.note || '').split(' / ')[0]; return [t && `기타 "${t.length > 14 ? t.slice(0, 14) + '…' : t}"`, v && `최근 심방 ${v}`, `카드 ${q.id}`].filter(Boolean).join(' · '); };
  return rows.map(q => [q, base(q) + (n.get(key(q)) > 1 ? ' · ' + more(q) : '')]);
}
/* 사람 한 명 고르기(부모 카드 잇기) */
function pickPerson(title, exclude) {
  return new Promise(res => {
    openModal(`<h2>${esc(title)}</h2><input id="pk-q" class="search" type="search" placeholder="이름 · 전화 뒷자리" autofocus autocomplete="off"><div class="pk-list" id="pk-list"></div><div class="modal-btns"><button class="btn ghost" id="pk-x">닫기</button></div>`);
    modalResolve = res;
    const draw = () => { const mt = matcher($('#pk-q').value), rows = mt ? DB.people.filter(q => !q.shadow && !(typeof exclude === 'function' ? exclude(q) : q.id === exclude) && q.name && mt.p(q)).sort((a, b) => ko(a.name, b.name) || ko(a.birth || '9', b.birth || '9')).slice(0, 40) : [];
      $('#pk-list').innerHTML = pickRows(rows).map(([q, t]) => `<button class="li${isRip(q) ? ' rip' : ''}" data-pk="${q.id}"><span><b>${ripMark(q)}${esc(q.name)}</b><i>${esc(t)}</i></span><span class="sub">${esc(houseName(q.hid))} 가정${q.rel ? '의 ' + esc(q.rel) : ''}&nbsp;</span></button>`).join('') || `<div class="empty-s">${mt ? '찾는 분이 없습니다.' : '이름을 적어 찾으세요.'}</div>`; };
    $('#pk-q').oninput = draw; $('#pk-x').onclick = () => closeModal(null);
    $('#pk-list').onclick = e => { const b = e.target.closest('[data-pk]'); if (b) closeModal(b.dataset.pk); };
    draw();
  });
}
/* 가족사항 한 줄: 종이와 같은 칸 순서(이름 … 종교 · 기타), 그 뒤에 종이에 없는 휴대폰 칸 */
/* 볼 때 가족사항의 관계는 카드 주인을 기준으로 — 세대주가 아닌 분의 카드에서 세대주의 어머니가 "어머니"로 보이던 것(2026-12-18 교역자: 손녀의 카드에서 할머니가 "어머니"로 보임).
   저장하는 값(고칠 때 보이는 값)은 전처럼 세대주 기준. 셈한 호칭이 없으면 적힌 관계를 그대로 */
/* 아이 본인의 "세대주와의 관계"가 비어 있다: 가족이 아이에게 누구인지 셈할 수 없다 → 세대주 기준의 말(딸? · 세대주)을 보이지 않고, 그 칸을 적어 달라고 알린다(2026-12-31 교역자) */
const relNone = p => !!p && !String(p.rel || '').trim() && (isSchool(p) || (!!p.birth && tooYoung(p))) && famOf(p.hid).some(q => q !== p && q.id !== p.id && q.rel === '세대주');
function ownTerms(owner) { const m = new Map(); if (!owner || !IDX.person.get(owner.id)) return m;
  /* 세대주의 카드: "아들 · 딸"로 적혀 있어도 부모 카드로는 다른 분이 이어져 있거나 친부모인지 확인 필요로 둔 줄은 "아들?"(19차 발견 621) */
  if (owner.rel === '세대주') { const G = kinGraph(), k = sexOf(owner) === '여' ? 'ma' : sexOf(owner) === '남' ? 'pa' : ''; famOf(owner.hid).forEach(q => { if (q !== owner && !q.shadow && isKid(q.rel) && !(G.par.get(q.id) || new Set()).has(owner.id) && (candSays(q, k || 'pa') || (k && q[k] && q[k] !== owner.id && IDX.person.get(q[k])) || (q.links || []).includes('st~' + owner.id))) m.set(q.id, relWord(q.rel) + '?'); }); return m; } kinOf(owner.id, !ME.all).forEach(x => { if (x.p.hid === owner.hid && x.term) m.set(x.p.id, x.sure === 'ask' ? x.term + '?' : x.term); }); famOf(owner.hid).forEach(q => { if (q !== owner && !q.shadow && !m.has(q.id) && (relChild(q.rel) || REL_SPOUSE.includes(q.rel))) m.set(q.id, relWord(q.rel) + '?'); }); if (!ME.all) dirTerms(owner, m); if (relNone(owner)) famOf(owner.hid).forEach(q => { if (q !== owner && (!m.has(q.id) || /\?$/.test(m.get(q.id)))) m.set(q.id, ''); }); return m; }   // 주인과 어떤 사이인지 셈하지 못한 줄: 세대주 기준의 말(딸 …)을 그대로 보이면 주인의 딸로 읽힌다 → "딸?"(17차 발견 449의 남은 부분)
/* 가족사항의 목장/셀(2026-12-29 교역자: "가족사항에 목장/셀도 넣으세요 … 교육부는 교육부 단추가 따로 나오니까 목장/셀만"): 장년만, 보기만 한다(부부는 함께 바뀌고 카드마다 두 칸이라 그분의 카드에서 고친다). 교육부 · 타교인 · 소천 … 꼬리표와 고칠 때의 ×도 이 칸 오른쪽에 함께 둔다(같은 날: "목장/셀 안에 넣으세요. 마지막 칸은 지우고") */
const cellTxt = p => (isSchool(p) ? '' : [p.parish, p.group].map(v => String(v || '').trim()).filter(Boolean).join(' ')), famCell = p => (t => `<input class="f fcell" value="${esc(t)}"${t ? ` title="${esc(t)}"` : ''} readonly tabindex="-1" aria-label="목장/셀" autocomplete="off">`)(cellTxt(p));
function famRow(p, terms) {
  const b = k => `p|${p.id}|${k}`, ro = !!p.shadow, o = x => Object.assign({ ro }, x), rv = terms && terms.has(p.id) ? terms.get(p.id) : p.rel, own = S.editing && S.draft && S.draft.own, om = own ? own.mode : '', hro = (om === 'kid' || om === 'mate') && p.rel === '세대주' && !own.touched[p.id] && !!IDX.person.get(p.id);   // 주인 기준으로 적는 카드(자녀 · 배우자의 카드)에서 세대주 줄의 관계는 세대주 카드에서 고친다   // 그림자(부서 계정에서 요약만 보이는 가족)는 고칠 수 없다
  const canDel = S.editing && !ro && (ME.all || !IDX.person.get(p.id));   // 부서 계정은 이미 저장된 사람을 지울 수 없다
  /* 직업 칸: 직장이 없고 학교가 적혀 있거나(또는 교회학교 소속이면) 학교를 보이고 학교로 저장한다. 고치는 동안에는 처음 정한 대로 — 학교를 지웠다 다시 적는 사이에 직장 칸으로 바뀌지 않게(18차 발견 564) */
  const jk0 = !p.job && (p.school || (isSchool(p) && p.dept !== '청년부')) ? 'school' : 'job', jm = S.editing && S.draft ? (S.draft.jobK || (S.draft.jobK = {})) : null, jobK = jm ? (jm[p.id] || (jm[p.id] = jk0)) : jk0, jkM = jm ? (S.draft.jobT || (S.draft.jobT = {})) : null, jkOn = !!jm && !ro && (jkM[p.id] = jkM[p.id] || jk0 === 'school' || jobK === 'school' || isSchool(p));   // 한 번 전환할 수 있었던 줄은 고치는 동안 늘 되돌릴 수 있다(20차 발견 662)
 
  return `<tr data-mid="${p.id}" class="${GONE.includes(p.status) ? 'gone' : ''}${isRip(p) ? ' rip' : ''}${ro ? ' shadow' : ''}${noCard(p) ? ' noc' : ''}">
    <td>${inp(b('name'), p.name, o({ cls: 'nm', label: '가족 이름' }))}</td><td>${inp(b('rel'), rv, o({ list: om === 'kid' ? 'dl-rels-kid' : om === 'mate' ? 'dl-rels-mate' : 'dl-rels', label: '관계', ro: ro || hro }))}</td><td>${inp(b('sex'), p.sex, o({ n: 'sex', label: '성별' }))}</td>
    <td>${inp(b('birth'), p.birth, o({ n: 'date', label: '생년월일' }))}</td><td class="c">${ro ? '' : lunBtn(p)}</td>
    <td>${inp(b('faith'), p.faith, o({ list: 'dl-faiths', label: '신급(연도)', n: 'faith', cls: fyCls(p.faith), tip: true }))}</td><td>${inp(b('office'), p.office, o({ list: 'dl-offices', label: '직분(받은 해)', n: 'office' }))}</td>
    <td class="${jkOn ? 'jke' : jobK === 'school' ? 'jk' : ''}">${jkOn ? `<button type="button" class="jkb" tabindex="-1" data-act="job-kind" data-mid="${p.id}" title="누르면 ${jobK === 'school' ? '직장' : '학교'}으로 바꿔 저장합니다">${jobK === 'school' ? '학교' : '직장'}</button>` : ''}${jobK === 'school' ? inp(b('school'), p.school, o({ label: '학교(이 칸에 적으면 학교로 저장)', ph: '학교', tip: true })) : inp(b('job'), p.job, o({ label: '직업', tip: true }))}</td><td>${inp(b('religion'), p.religion, o({ list: 'dl-religion', label: '종교' }))}</td>
    <td>${inp(b('note'), ro ? (p.dept || '') : p.note, o({ label: ro ? '소속' : '기타' }))}</td>
    <td class="x"><div class="cx">${famCell(p)}${canDel && IDX.person.get(p.id) && (isNon(p) || isNon(IDX.person.get(p.id))) ? `<button type="button" class="stb" data-act="fam-status" data-mid="${p.id}" title="교적 상태 바꾸기 · 이 줄 지우기" aria-label="${esc(p.name)} 교적 상태 ${esc(p.status)}">${esc(p.status)}</button>` : canDel ? `<button type="button" class="xbtn" data-act="del-person" title="이 줄 지우기" aria-label="${esc(p.name)} 줄 지우기">×</button>` : (!S.editing && p.status !== '재적' ? `<span class="tag warn${isRip(p) ? ' rip' : ''}">${isRip(p) ? '✝ ' : ''}${isNon(p) && outNote(p) ? '타교인' : esc(p.status)}</span>` : !S.editing && ME.all && sideOf(p) !== S.side ? `<span class="tag side">${sideName(sideOf(p))}</span>` : '')}</div></td><td>${inp(b('phone'), p.phone, o({ n: 'phone', label: '휴대폰' }))}</td></tr>`;   // 반대쪽 가족은 색이 아니라 글자 꼬리표로 알린다(초록과 주황을 한 화면에 섞지 않는다)
}
function visitsHTML(vm) {
  const ed = S.editing; if (!vm.visits.length) return `<div class="hint pad">아직 기록이 없습니다.</div>`;
  return `<div class="tw"><table class="vis"><colgroup><col style="width:13%"><col style="width:11%"><col style="width:12%"><col style="width:7%"><col><col style="width:24%"><col style="width:4%"></colgroup>
  <thead><tr><th>심방년월일</th><th>심방자</th><th>성경</th><th>찬송</th><th>심방소견</th><th>기도요청제목</th><th></th></tr></thead><tbody>${vm.visits.map(v => {
    const b = k => `v|${v.id}|${k}`;
    return `<tr data-vid="${v.id}"><td data-l="심방년월일">${inp(b('date'), v.date, { n: 'date', label: '심방년월일' })}</td><td data-l="심방자">${inp(b('by'), v.by, { label: '심방자' })}</td><td data-l="성경">${inp(b('bible'), v.bible, { label: '성경' })}</td><td data-l="찬송">${inp(b('hymn'), v.hymn, { label: '찬송' })}</td><td data-l="심방소견">${area(b('text'), v.text, '심방소견')}</td><td data-l="기도요청제목">${area(b('pray'), v.pray, '기도요청제목')}</td><td class="x">${ed ? `<button type="button" class="xbtn" data-act="del-visit" title="이 기록 지우기" aria-label="심방 기록 지우기">×</button>` : ''}</td></tr>`;
  }).join('')}</tbody></table></div>`;
}
function selectPerson(mid) {
  if (S.mid === mid) return;
  if (!IDX.person.get(mid)) return toast('이 분의 카드는 전체 계정에서만 볼 수 있습니다.');   // 부서 계정에서 요약으로만 보이는 가족
  { const p = IDX.person.get(mid); if (cardOf(p.hid, p) !== p) return toast(OUT_MSG(p)); }
  S.mid = mid; renderCard(); const pane = $('#pane-card'); if (pane) pane.scrollTop = 0; if (!byHouse()) markList();
}

/* ---------- 새 카드를 적을 때: 이미 있는 사람 · 교육부 명단의 자녀 알림 ---------- */
const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const cleanName = s => { const t = String(s || '').trim(); return /^[가-힣\s]+$/.test(t) ? t.replace(/\s/g, '') : t; };
/* 이름 뒤에 붙은 호칭 · 직분("홍길동자매", "홍길동 집사"): [이름, 호칭]. 이름이 두 글자 이상 남을 때만(2026-12-18 교역자: 호칭이 붙어 같은 사람으로 알아보지 못함) */
const TITLE_RE = /^([가-힣]{2,4}?)\s*(원로장로|은퇴장로|시무장로|안수집사|서리집사|시무권사|명예권사|임명권사|은퇴권사|전도사|강도사|목사|장로|권사|집사|성도|자매|형제|청년|사모|선생|교사)님?$|^([가-힣]{2,4}?)님$/;
const titleSplit = n => { const m = TITLE_RE.exec(String(n || '').replace(/\s+/g, ' ').trim()); return m ? (m[1] ? [m[1], m[2]] : [m[3], '']) : null; };
/* 기타의 "부: 이름 / 모: 이름"이 이 이름인 분들. 구분 글자(B)까지 같아야 하고, 그 자리에 이미 다른 카드가 이어져 있으면 뺀다(21차 발견 691) */
const kidsOf = (name, skip, sex) => { if (!ME.all) return []; const nm = nameBare(name); return DB.people.filter(x => !x.shadow && !skip.has(x.id) && [['pa', '부', '여'], ['ma', '모', '남']].some(([k, w, not]) => sex !== not && nameBare(noteParent(x.note, w)) === nm && !(x[k] && IDX.person.get(x[k])))); };
/* 이미 배우자 · 부모와 한 가정을 이룬 분은 집을 옮기지 않고 부모 카드만 잇는다(22차 발견 716) */
const kidStays = x => (!!x.rel && !isKid(x.rel)) || famOf(x.hid).some(m => m !== x && (m.rel === '세대주' || REL_SPOUSE.includes(m.rel)));
/* 함께 데려올 형제자매: 부모 카드 없이 자녀만 있는 가정의 식구 가운데 다른 부모가 적혀 있거나 이어져 있지 않은 분 */
const kidMates = (kids, name, sex) => { const nm = nameBare(name), out = new Set(); kids.forEach(k => { const f = famOf(k.hid); if (f.some(m => m.rel === '세대주' || REL_SPOUSE.includes(m.rel))) return; f.forEach(m => { if (kids.includes(m) || !isKid(m.rel)) return; if ([['pa', '부', '여'], ['ma', '모', '남']].some(([s, w, not]) => sex !== not && ((m[s] && IDX.person.get(m[s])) || (noteParent(m.note, w) && nameBare(noteParent(m.note, w)) !== nm)))) return; out.add(m); }); }); return [...out]; };
function drawHint() {
  const box = $('#k-hint'), d = S.draft; if (!box) return;
  const put = html => { if (box._h !== html) { box._h = html; box.innerHTML = html; } };   // 내용이 같으면 다시 그리지 않는다(이름을 적고 곧바로 띠의 단추를 누를 때 누름이 사라지지 않게)
  if (!S.editing || !d || !d.isNew) return put('');
  const p = d.fam.find(x => x.id === S.mid) || d.fam[0], name = cleanName(p.name); if (name.length < 2) return put('');
  /* 적어 둔 성별 · 생년월일과 어긋나는 카드는 권하지 않는다. 누구인지 가릴 수 있게 성별 · 함께 있는 가족 · 휴대폰 끝자리를 보인다(18차 발견 530 · 532) */
  const skip = new Set([...(d.adopted || []), ...(d.linkKids || [])]), ts = normSex(p.sex), tb = normDate(p.birth), all = DB.people.filter(x => !x.shadow && x.name === name && !skip.has(x.id) && !(ts && normSex(x.sex) && ts !== normSex(x.sex)) && !(tb && x.birth && (!(tb.startsWith(x.birth) || x.birth.startsWith(tb)) || (tb.length === 10 && x.birth.length === 10 && !!x.lunar !== !!p.lunar)))), same = all.slice(0, 4), kids = kidsOf(name, skip, ts), movs = kids.filter(x => !kidStays(x)), mates = kidMates(movs, name, ts), kv = [...new Set([...movs, ...mates].map(x => x.hid))].filter(h => famOf(h).every(m => movs.includes(m) || mates.includes(m))).reduce((n, h) => n + (IDX.vis.get(h) || []).length, 0);
  put((same.length ? `<div class="hintbar"><b>같은 이름이 이미 있습니다.</b> 같은 분이면 새로 만들지 말고 그 카드에 이어 적으세요.${same.map(x => `<div class="hrow"><span>${esc(x.name)} · ${esc(whoCue(x))}</span><button type="button" class="btn sm" data-act="dup-open" data-id="${x.id}">이 카드에 이어 적기</button></div>`).join('')}${all.length > 4 ? `<div class="hrow"><span>… 그 밖에 ${all.length - 4}장 — 저장을 누르면 모두 보고 고를 수 있습니다.</span></div>` : ''}</div>` : '')
    + (kids.length ? `<div class="hintbar"><b>교육부 명단에 자녀로 적힌 사람이 있습니다.</b><div class="hrow"><span>${kids.map(x => `${esc(x.name)} (${esc([x.dept, mokOf(x)].filter(Boolean).join(' ') || x.birth)})`).join(' · ')}${mates.length ? ` — 함께 있는 ${mates.map(x => esc(x.name)).join(' · ')}도` : ''}${kv ? ` · 심방 기록 ${kv}건도 옮겨집니다` : ''}${movs.length < kids.length ? ` — ${kids.filter(kidStays).map(x => esc(x.name)).join(' · ')}님은 지금 가정에 그대로 두고 부모 카드만 잇습니다` : ''}</span><button type="button" class="btn sm" data-act="adopt-kids">${movs.length ? '가족사항으로 데려오기' : '부모 카드로 잇기'}</button></div></div>` : ''));
}
const BOTH_NM = { name: '이름', birth: '생년월일', sex: '성별', phone: '휴대폰', faith: '신급', office: '직분', job: '직장', school: '학교', religion: '종교', dept: '소속', parish: '목장', group: '셀', pa: '아버지 카드', ma: '어머니 카드', status: '교적 상태' };
/* 기타 칸을 두 분이 함께 고쳤다: 두 글을 모두 남긴다(내가 지운 토막은 지운 대로) */
const noteBoth = (base, mine, theirs) => { const S = s => String(s || '').split(' / ').map(x => x.trim()).filter(Boolean), b = S(base), m = S(mine), t = S(theirs); return [...new Set([...t.filter(x => m.includes(x) || !b.includes(x)), ...m.filter(x => !t.includes(x) && !b.includes(x))])].join(' / '); };   // 토막 전체가 같은 것만 한 번 — "병원 심방"과 "병원 심방 취소"는 둘 다(21차 발견 698)
const addNote = (note, t) => noteBoth('', t, note);   // 뒤에 덧붙인다(같은 토막이 있으면 그대로)
/* 옛집의 주소 · 집전화 가운데 새 집(th)에 남지 않아 기타에 적어 둘 말. 이미 "이전 주소 …"로 적혀 있는 것과 **주소 전체가** 같을 때만 뺀다 — "20번지" 때문에 "2번지"가 빠지지 않게(20차 발견 647) */
const flat = s => String(s || '').replace(/\s/g, '');
function lostOf(note, h, th) { const dg = s => String(s || '').replace(/\D/g, ''), ad = String((h && h.address) || '').trim(), tl = String((h && h.tel) || '').trim(), G = String(note || '').split(' / ').map(s => s.trim()), P = G.map(s => /^이전 주소 (.+?)(?: ☎ (\S+))?$/.exec(s)).filter(Boolean);
  const a = !!ad && flat(ad) !== flat(th && th.address) && !P.some(m => flat(m[1]) === flat(ad)), t = !!tl && dg(tl) !== dg(th && th.tel) && !P.some(m => dg(m[2]) === dg(tl)) && !G.some(s => /^이전 집전화 /.test(s) && dg(s) === dg(tl)); return a ? `이전 주소 ${ad}${t ? ` ☎ ${tl}` : ''}` : t ? `이전 집전화 ${tl}` : ''; }
function adopt(d, x, typed) {   // 다른 가정에 이미 있는 사람을 이 카드의 가족으로 데려온다(저장할 때 옛 가정에서 빠진다)
  (d.adBase = d.adBase || {})[x.id] = { x: clone(x), sig: cardSig(x) };   // 데려올 때의 모습 — 저장 직전에 견주어, 그 사이 다른 담당자가 고친 칸은 최신 값을 쓴다(19차 발견 575)
  const c = clone(x); if (typed && isKid(c.rel) && typed.rel && !isKid(typed.rel)) keepBoth(c);   // 부모 집의 자녀를 다른 자리(배우자 · 세대주)로 데려오면 부모와의 선은 남긴다
  c.hid = d.h.id;
  if (typed) { c.rel = typed.rel || '';   /* 이 가정에서의 관계는 방금 적은 것 — 적지 않았으면 비워 둔다(예전 가정의 "세대주"를 가져오면 한 가정에 세대주가 둘이 된다 — 17차 발견 469) */ for (const k in typed) if (!['id', 'hid', 'ord', 'status', 'lunar', 'photo'].includes(k) && typed[k] && !c[k]) { c[k] = typed[k]; if (k === 'birth') c.lunar = !!typed.lunar; } if (typed.note && x.note) c.note = addNote(x.note, typed.note);   /* 기타는 빈칸이 아니어도 함께 남긴다(21차 발견 695) */ d.fam[d.fam.indexOf(typed)] = c; }
  else { let i = d.fam.length; while (i > 1 && d.fam[i - 1].id !== S.mid && !d.fam[i - 1].shadow && blankPerson(d.fam[i - 1])) i--; d.fam.splice(i, 0, c); }   // 끝의 빈 줄들 앞에 넣는다
  (d.adopted = d.adopted || []).push(x.id); return c;
}

/* ---------- 고치기 · 저장 ---------- */
function startEdit() {
  closeScan();   // 실물 카드를 보다가 수정을 누르면 적는 칸으로
  if (S.editing || !S.hid) return;
  S.draft = clone(vmOf(S.hid)); S.draft.isNew = false; S.draft.base = S.draft.h.updated; spareRows(S.draft); S.editing = true; S.dirty = false; keepScroll(renderCard);
}
/* 가족사항은 적어도 여섯 줄 — 가족이 없든 다섯이든 그 아래 "소속 · 교적 상태"의 자리가 같다(15차 발견 386. 전에는 세 줄) */
const famRows = () => (matchMedia('(max-width:860px)').matches ? 0 : 6);   // 휴대폰에서는 빈 줄 하나만(2026-12-25 교역자: "모바일로 보니까 되게 난잡하네요") — 볼 때 · 고칠 때 줄 수는 역시 같다
/* 적기 편하게 가족사항 맨 아래에 빈 줄을 늘 둔다(종이처럼 적어도 여섯 줄. 새 카드는 심방카드에도 한 줄). 빈 줄은 저장할 때 사라진다 */
function spareRows(d) {
  const owner = d.fam.find(x => x.id === S.mid) || d.fam[0], add = () => { const p = P0(); p.hid = d.h.id; d.fam.push(p); };
  while (d.fam.length > 1) { const l = d.fam[d.fam.length - 1]; if (l === owner || l.shadow || !blankPerson(l)) break; d.fam.pop(); }   // 끝에 있던 빈 줄을 걷고
  const far = farKin(owner).length; add(); while (d.fam.length + far < famRows() + 1) add();   // 빈 줄을 하나 두되, 가족 줄이 적어도 여섯 줄이 되게(다른 가정의 직계 줄도 센다 — 볼 때와 줄 수가 같게)
  if (ME.all && d.isNew && !d.visits.length) d.visits.push(V0(d.h.id));
}
/* 마지막으로 쓰던 칸과 깜빡이 자리: "계속 적기"를 누르면 그 칸으로 돌아간다(15차 발견 388) */
let lastField = null;
document.addEventListener('focusout', e => { const t = e.target; if (t && t.matches && t.matches('#pane-card .card.edit .f')) lastField = { el: t, s: t.selectionStart, e: t.selectionEnd }; }, true);
function backToField() { const l = lastField; if (!l || !l.el.isConnected || !S.editing) return; setTimeout(() => { try { l.el.focus({ preventScroll: false }); if (l.s != null && l.el.setSelectionRange) l.el.setSelectionRange(l.s, l.e); } catch (er) { /* 깜빡이를 둘 수 없는 칸 */ } }, 0); }
async function cancelEdit(silent) {
  if (!S.editing) return true;
  if (S.dirty && !silent && !(await ask('고친 내용을 버릴까요?', '<p>저장하지 않은 내용은 사라집니다.</p>', [{ label: '버리기', cls: 'danger', val: true }, { label: '계속 적기', cls: 'ghost', val: null }]))) { backToField(); return false; }
  if (S.draft && S.draft.isNew) { const pv = S.prev || {}, h = pv.hid && IDX.house.get(pv.hid), m = h && pv.mid && IDX.person.get(pv.mid); S.hid = h ? pv.hid : null; S.mid = m && m.hid === pv.hid ? pv.mid : null; }
  S.editing = false; S.draft = null; S.dirty = false; keepScroll(renderCard); markList(); return true;
}
async function guard() {
  if (typeof bookGuard === 'function' && !(await bookGuard())) return false;   // 적던 보고서(js/books.js)
  if (!S.editing) return true;
  if (!S.dirty) return cancelEdit(true);
  const a = await ask('저장하지 않은 내용이 있습니다', '<p>적던 카드를 어떻게 할까요?</p>', [{ label: '저장', cls: 'primary', val: 'save' }, { label: '버리기', val: 'drop' }, { label: '계속 적기', cls: 'ghost', val: null }]);
  if (a === 'save') return saveCard();
  if (a === 'drop') return cancelEdit(true);
  backToField(); return false;
}
const keepVisit = v => [v.by, v.bible, v.hymn, v.text, v.pray].some(x => String(x || '').trim()) || (!!String(v.date || '').trim() && v.date !== v.auto);   // "+ 심방 기록"이 넣어 준 오늘 날짜만 있는 줄은 빈 줄
const blankPerson = p => !['name', 'rel', 'sex', 'birth', 'phone', 'note', 'job', 'school', 'faith', 'office', 'religion'].some(k => String(p[k] || '').trim());
let saving = false;
async function saveCard(next) {
  closeScan();   // 고쳐야 할 칸을 가리킬 수 있게 전산 카드로
  const d = S.draft; if (!d || saving) return !d;
  saving = true; try { return await saveCard2(d, next); } finally { saving = false; }
}
/* 저장: 먼저 주인 기준으로 적은 관계를 세대주 기준으로 바꾸고(relPrep), 저장을 그만두면(되묻는 창에서 "계속 적기" · 빠진 칸) 적은 말 그대로 돌려놓는다 */
async function saveCard2(d, next) {
  if (d.relSet) { d.fam.forEach(p => { if (d.relSet[p.id]) { p.rel = d.relSet[p.id]; if (d.own) d.own.touched[p.id] = true; } }); d.relSet = null; }   // "이미 카드가 있는 분입니다" 창에서 고른 관계
  d.next = next; const back = relPrep(d); if (!back) return false; d.kidOff = []; d.kidAge = [];
  const me0 = d.fam.find(x => x.id === S.mid) || d.fam[0]; d.dirLink = [];
  const ok = await saveCard3(d, next); if (ok && d.dirLink.length) await dirLinkSend(me0, d.dirLink); if (ok && d.dirTwo) await dirTwoSend(d.dirTwo); if (ok && d.dirNo && !DEMO) toast('저장했습니다. 다른 부서에 같은 아이가 있는지는 아직 견주지 못했습니다. 전체 계정이 한 번 들어오면 확인됩니다.', '', 8000);
  if (!ok && S.draft === d && S.editing) { back(); const f = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.b : ''; keepScroll(renderCard); if (f) focusSel(`[data-b="${f}"]`); }
  return ok;
}
async function saveCard3(d, next) {
  const owner = d.fam.find(x => x.id === S.mid) || d.fam[0], name0 = d.isNew ? '' : ((IDX.person.get(owner.id) || {}).name || ''), adopted = new Set(d.adopted || []), fail = (msg, sel) => { keepScroll(renderCard); if (sel) focusSel(sel); toast(msg, 'bad'); return false; };
  /* "가족사항으로 데려오기"로 옮겨 오는 자녀도 저장할 때의 이름 · 성별로 다시 견준다: 맞지 않으면 그분과 함께 온 형제, 그 집 · 심방을 그대로 둔다(24차 발견 751) */
  /* 한 분씩 본다(25차 발견 760): 이 화면에서 고친 기타 · 생년월일과 다른 담당자가 방금 고친 것을 모두 — 같은 집의 형제도 그분의 기타에 다른 부모가 적혀 있으면 데려오지 않는다 */
  const kidBad = k => { const p = d.fam.find(q => q.id === k.id), x = IDX.person.get(k.id); if (!p || !x) return ''; const b = ((d.adBase || {})[k.id] || {}).x || x, sx = normSex(owner.sex), nmO = nameBare(cleanName(owner.name)), W = [['여', '부'], ['남', '모']].filter(([not]) => sx !== not).map(([, w]) => w), nm = (n, w) => nameBare(noteParent(n, w)), notes = [x.note].concat((p.note || '') !== (b.note || '') ? [p.note] : []);
    if (notes.some(n => (k.mate ? W.some(w => nm(n, w) && nm(n, w) !== nmO) : !W.some(w => nm(n, w) === nmO)))) return 'name';
    const pb = (p.birth || '') !== (b.birth || '') ? normDate(p.birth || '') : x.birth || ''; return gapOver15(normDate(owner.birth || ''), pb, owner.lunar, (p.birth || '') !== (b.birth || '') ? p.lunar : x.lunar) === false ? 'age' : ''; };
  if (d.kidAd && d.kidAd.length) { const here = d.kidAd.filter(k => adopted.has(k.id) && d.fam.some(p => p.id === k.id)), why = new Map(here.map(k => [k.id, kidBad(k)])), okH = new Set(here.filter(k => !k.mate && !why.get(k.id)).map(k => k.hid)), off = here.filter(k => why.get(k.id) || (k.mate && !okH.has(k.hid)));
    if (off.length) { const f0 = d.fam.slice(), a0 = (d.adopted || []).slice(), ids = new Set(off.map(k => k.id)), nmOf = k => (IDX.person.get(k.id) || d.fam.find(p => p.id === k.id)).name, aged = off.filter(k => why.get(k.id) === 'age'); ownOf(d).undo.push(() => { d.fam = f0; d.adopted = a0; }); d.kidAge = (d.kidAge || []).concat(aged.map(nmOf)); d.kidOff = (d.kidOff || []).concat(off.filter(k => !aged.includes(k)).map(nmOf)); d.fam = d.fam.filter(p => !ids.has(p.id)); d.adopted = d.adopted.filter(id => !ids.has(id)); ids.forEach(id => adopted.delete(id)); } }
  d.fam = d.fam.filter(p => p === owner || p.shadow || !blankPerson(p));
  d.fam.forEach(x => { if (!x.shadow && (x.prayH || String(x.prayY || '').trim() || x.prayYr)) prayYSet(x, prayYAll(x)); });   // 새해 기도제목: 가장 최근 해를 앞에, 나머지 해는 prayH에(해마다 남긴다)
  const real = () => d.fam.filter(p => !p.shadow);   // 그림자(부서 계정에서 요약만 보이는 가족)는 그대로 두고 저장하지 않는다
  real().forEach(p => {
    for (const k in p) if (typeof p[k] === 'string') p[k] = p[k].trim();
    if (/\?$/.test(p.rel || '')) p.rel = p.rel.replace(/\s*\?+$/, '');   // 화면의 "확인 필요" 물음표를 관계 말로 저장하지 않는다(20차 발견 655)
    { const w0 = IDX.person.get(p.id), same = !!w0 && String(w0.birth || '').trim() === (p.birth || ''), m = same && p !== owner ? null : /^(.*\d.*?)\s*(?:생|일생)?\s*[(（]?\s*(음력|양력|음|양)?\s*[)）]?\s*생?$/.exec(p.birth || ''), bare = m && m[1].replace(/생$/, '').trim(); if (m && bare !== p.birth && (normDate(bare) !== bare || /^\d{4}-\d{2}(-\d{2})?$/.test(bare))) { if (m[2] && !same && !(d.lunSet || {})[p.id]) p.lunar = m[2][0] === '음'; p.birth = bare; } }   // "2016.04.05 (음력)" · "…일생"도 같은 날짜로 읽고 검사한다(664 · 699). 손대지 않은 다른 가족의 생일과, 단추로 직접 고른 음 · 양은 그대로(21차 발견 696)
    p.name = cleanName(p.name); p.no = normNo(p.no); p.sex = normSex(p.sex); ['birth', 'made', 'statusDate'].forEach(k => { p[k] = normDate(p[k], k !== 'birth'); }); { const w = p !== owner && IDX.person.get(p.id); if (w && w.birth && w.birth !== p.birth && normDate(w.birth) === p.birth && !dateOK(p.birth)) p.birth = w.birth; } /* 손대지 않은 다른 가족의 옛 생일 때문에 이 카드의 저장이 막히지 않게(667) */ p.phone = normPhone(p.phone); p.office = normOffice(p.office); p.faith = normFaith(p.faith); p.training = normTrain(p.training);
  });
  if (!owner.name) return fail('이름을 적어 주세요.', `[data-b="p|${owner.id}|name"]`);
  if (real().some(p => !p.name)) return fail('가족사항에 이름이 빈 줄이 있습니다. 이름을 적거나 그 줄을 지워 주세요.');
  for (const p of real()) { if (!p.no) continue; const k = noKey(p.no), c = DB.people.find(x => x.no && noKey(x.no) === k && x.id !== p.id && !adopted.has(x.id)) || real().find(x => x !== p && x.no && noKey(x.no) === k); if (c) return fail(`번호 ${p.no}은(는) ${c.name}님의 카드가 쓰고 있습니다.`, p === owner ? `[data-b="p|${p.id}|no"]` : null); }
  /* 이미 다른 가정에 있는 사람(이름 + 생년월일이 같음)을 또 만들지 않게 묻는다 */
  { const odd = v => badDate(v) || dateOdd(v), bad = [...real().flatMap(p => [[p, 'birth', '생년월일'], [p, 'made', '작성일']].filter(([q, k]) => odd(q[k]) && !(k === 'birth' && q !== owner && IDX.person.get(q.id) && IDX.person.get(q.id).birth === q[k])).map(([q, k, l]) => ({ q, k, t: `${q.name} ${l} ${q[k]}` }))), ...(d.visits || []).filter(v => odd(v.date)).map(v => ({ t: `심방 날짜 ${v.date}` })),
      /* 변동일(제적 · 이명 · 소천한 날)은 날짜가 아닌 글도 받지 않는다. 다만 이번에 손대지 않은 다른 가족의 옛 값(가져온 자료)은 그 카드에서 고칠 일이다 — 이 카드의 저장을 막지 않는다(18차 발견 555) */
      ...real().filter(p => { const was = IDX.person.get(p.id); if (p !== owner && was && p.statusDate && was.statusDate !== p.statusDate && normDate(was.statusDate, true) === p.statusDate) p.statusDate = was.statusDate;   /* 손대지 않은 옛 글(20161311)은 모양만 바뀐 것 — 적힌 그대로 둔다(555의 남은 부분) */ return p.statusDate && !dateOK(p.statusDate, true) && (p === owner || !was || (was.statusDate || '') !== p.statusDate); }).map(p => ({ q: p, k: 'statusDate', t: `${p.name} 변동일 ${p.statusDate}` }))];
    if (bad.length) { keepScroll(renderCard); if (bad[0].q) focusSel(`[data-b="p|${bad[0].q.id}|${bad[0].k}"]`); toast(`달력에 없는 날짜가 있습니다(${bad.map(x => x.t).join(', ')}). 고친 뒤 저장해 주세요.`, 'bad', 7000); return false; }
    /* 생년월일: 오늘보다 뒤일 수 없고(태어나기 전), 음력에는 31일이 없다 — 이번에 적거나 고친 값만 본다(18차 발견 571 · 572) */
    for (const p of real()) { const was = IDX.person.get(p.id), b = p.birth || ''; if (!/^\d{4}(-\d{2}(-\d{2})?)?$/.test(b) || (was && (was.birth || '') === b && !!was.lunar === !!p.lunar)) continue;
      if (b > today().slice(0, b.length)) return fail(`${p.name}님의 생년월일(${b})이 오늘보다 뒤입니다. 고친 뒤 저장해 주세요.`, `[data-b="p|${p.id}|birth"]`);
      if (p.lunar && /-31$/.test(b)) return fail(`${p.name}님 — 음력에는 31일이 없습니다(${b}). 날짜나 음력 표시를 확인해 주세요.`, `[data-b="p|${p.id}|birth"]`); } }
  /* 한 카드가 두 줄에: 저장하지 않는다(17차 발견 466) */
  { const seen = new Set(), tw = real().find(p => (seen.has(p.id) ? true : (seen.add(p.id), false))); if (tw) return fail(`${tw.name}님이 두 줄에 적혀 있습니다. 한 줄을 지워 주세요.`); }
  /* 변동일 · 사유: 재적인 채로 새로 적으면 저장할 때 사라진다 → 상태를 고르게 한다(17차 발견 485). 이명 · 소천 · 제적한 날은 오늘보다 뒤이거나 태어나기 전일 수 없다(487). 전부터 적혀 있던 값은 막지 않는다 */
  for (const p of real()) { const was = IDX.person.get(p.id), ch = k => (p[k] || '') !== ((was && was[k]) || '');
    if (!GONE.includes(p.status) && !(was && GONE.includes(was.status)) && ((p.statusDate && ch('statusDate')) || (p.statusNote && ch('statusNote') && p.status !== '타교인'))) return fail(p.statusNote && upOf(was) ? '이 칸은 이명 · 전출 · 소천 · 제적의 사유입니다. 비우고 저장한 뒤, 진급 사유는 명단 → 진급자에서 학생을 고르고 "사유 적기"로 적어 주세요.' : '변동일 · 사유는 교적 상태가 이명 · 전출 · 소천 · 제적일 때 적습니다. 교적 상태를 고르거나, 가족 이야기이면 기타 칸에 적어 주세요.', p === owner ? `[data-b="p|${p.id}|status"]` : null);
    if (GONE.includes(p.status) && p.statusDate && (ch('statusDate') || ch('status') || ch('birth'))) { const why = goneDateBad(p.statusDate, p.birth); if (why) return fail(`${p.name}님의 변동일(${p.statusDate})이 ${why}. 고친 뒤 저장해 주세요.`, p === owner ? `[data-b="p|${p.id}|statusDate"]` : null); }
    /* 재적으로 되돌릴 때 기타에 남기는 "떠났던 날": 방금 고쳐 적은 날짜가 없는 날짜 · 태어나기 전 · 오늘 뒤이면 남기지 않고 알린다(18차 발견 553) */
    if (was && GONE.includes(was.status) && was.status !== '소천' && p.status === '재적') { d.gone = d.gone || {}; const typed = String(p.statusDate || '').trim(), g0 = typed || (p.id in d.gone ? d.gone[p.id] : was.statusDate) || '';   // 재적을 먼저 고른 뒤 변동일을 적었으면 그 날이 떠났던 날이다(19차 발견 604)
      const g = normDate(g0, true), why = !g ? '' : !dateOK(g, true) ? '달력에 없는 날짜입니다' : goneDateBad(g, p.birth);   // 전부터 적혀 있던 날도 본다 — 생년월일을 고쳐 앞뒤가 바뀐 경우까지(605)
      if (why) return fail(`${p.name}님 — 복적 기록에 남길 ${was.status}한 날(${g0})이 ${why}. 교적 상태를 다시 ${was.status}(으)로 고르고 날짜를 고치거나 지운 뒤 재적으로 바꿔 주세요.`, p === owner ? `[data-b="p|${p.id}|status"]` : null); d.gone[p.id] = g; } }
  /* "그 카드에 이어 적기": 가족 줄까지 적었으면(새 가정을 꾸리는 중) 적던 것을 버리지 않고 **그분을 이 카드의 주인으로 데려온다** — 부모 집의 자녀였으면 분가(부모 카드는 이어 둔다).
     가족 없이 주인만 적었거나, 그분이 자기 가족이 있는 세대주(배우자)이면 전처럼 그 카드를 연다(2026-12-20 교역자: "장년부에서 카드를 등록했는데 청년부 카드에는 그대로 남아 있네요") */
  const carry = x => { if (!ME.all || !real().some(p => p !== owner) || ((x.rel === '세대주' || REL_SPOUSE.includes(x.rel)) && famOf(x.hid).some(q => q !== x))) return false; const rel = owner.rel || '세대주', oh = IDX.house.get(x.hid);
    { const f0 = d.fam.slice(), a0 = (d.adopted || []).slice(), h0 = { address: d.h.address, tel: d.h.tel, housing: d.h.housing }, m0 = S.mid; ownOf(d).undo.push(() => { d.fam = f0; d.adopted = a0; Object.assign(d.h, h0); S.mid = m0; }); }   // 저장을 끝내지 못하면 적던 줄로 되돌린다 — 데려온 카드를 고치다 그 카드의 이름이 바뀌지 않게(18차 발견 518)
    if (oh && famOf(x.hid).length === 1 && (!String(d.h.address || '').trim() || flat(d.h.address) === flat(oh.address))) /* 다른 주소를 적었으면 옛집의 전화 · 주거를 새 주소에 붙이지 않는다 — 옛 주소와 함께 기타에 남는다(20차 발견 646) */ ['address', 'tel', 'housing'].forEach(k => { if (!String(d.h[k] || '').trim()) d.h[k] = oh[k] || ''; }); else if (oh && !String(d.h.address || '').trim()) d.h.address = oh.address || '';   /* 부모 집에서 나오는 분: 주소를 비웠으면 본가와 같은 주소로(728) */   /* 혼자 있던 가정의 주소 · 집전화는 새 가정이 이어받는다(17차 발견 467) */ const c = adopt(d, x, owner); c.rel = rel; S.mid = c.id; return true; };
  const isNewP = p => !IDX.person.get(p.id), sexNo = (p, x) => !!normSex(p.sex) && !!normSex(x.sex) && normSex(p.sex) !== normSex(x.sex);
  const twins = p => (p.birth.length >= 10 ? DB.people.filter(x => !x.shadow && x.name === p.name && x.birth === p.birth && !!x.lunar === !!p.lunar && x.id !== p.id && x.hid !== d.h.id && !adopted.has(x.id) && !sexNo(p, x)) : []);   // 같은 날 = 음 · 양까지 같음(18차 발견 531)
  /* 부서 계정: 가족 줄에 관계를 비워 적으면 부모도 그 부서 학생이 된다(32차 943) */
  if (!ME.all) { const x = real().find(p => p !== owner && isNewP(p) && !String((d.own && d.own.typed[p.id]) || p.rel || '').trim()); if (x) return fail(`${x.name}님의 관계를 적어 주세요. 가족 줄에는 같은 부서의 형제자매만 적습니다. 부모님은 아래 기타 칸에 "모: 이름 전화"로 적어 주세요.`, `[data-b="p|${x.id}|rel"]`); }
  /* 새로 적은 두 줄이 같은 분이다(951) */
  { const L = real(), k = p => p.name + '|' + p.birth + '|' + (p.lunar ? 1 : 0), tw = L.find((p, i) => (p.birth || '').length === 10 && L.some((q, j) => j < i && k(q) === k(p) && !sexNo(p, q) && isNewP(p) && isNewP(q))); if (tw) return fail(`${tw.name}님이 두 줄에 적혀 있습니다(이름과 생년월일이 같습니다). 한 줄을 지워 주세요.`); }
  /* 부서 계정: 이미 다른 부서에 있는 아이면 새로 만들지 않게 멈춘다(2026-12-31 교역자 — js/edu.js) */
  if (!ME.all) { const r = await dirStop(d, real().filter(p => { const w = IDX.person.get(p.id); return !w || w.name !== p.name || (w.birth || '') !== p.birth || !!w.lunar !== !!p.lunar; }), owner); if (r) return false; if (d !== S.draft) return false; }
  /* 주인이 이미 있는 분인지: 한 번 답한 것은 주인의 이름 · 생년월일 · 성별이 그대로인 동안 다시 묻지 않는다. 고치면 다시 묻는다(518) */
  const osig = [owner.name, owner.birth, owner.lunar ? 1 : 0, owner.sex, owner.phone || ''].join('|');   // 휴대폰을 고쳐도 다시 묻는다(19차 발견 578)
  if (isNewP(owner) && d.dupNew !== osig) {
    const go = (x, sg) => { if (sg && cardSig(IDX.person.get(x.id)) !== sg) { toast(`${x.name}님의 카드를 다른 분이 방금 고쳤거나 지웠습니다. 다시 저장해 바뀐 내용을 보고 골라 주세요.`, 'bad', 8000); return false; } x = IDX.person.get(x.id); if (carry(x)) { d.dupCarry = { sig: osig, id: x.id, x: cardSig(x) }; return saveCard3(d, next); } ACT['dup-open'](null, null, x.id); return false; };
    if (d.dupCarry && d.dupCarry.sig === osig && IDX.person.get(d.dupCarry.id) && cardSig(IDX.person.get(d.dupCarry.id)) === d.dupCarry.x && carry(IDX.person.get(d.dupCarry.id))) return saveCard3(d, next);
    const ots = twins(owner), ot = ots.length === 1 ? ots[0] : null;
    /* 새 카드: 이름이 같고 생년월일(음 · 양 포함) · 성별이 어긋나지 않는 카드 — 한쪽이 비었거나 연도만 적힌 것도. 성별이 다른 카드(18차 발견 530), 날짜는 같은데 음 · 양이 다른 카드(531)는 권하지 않는다 */
    const nb = ots.length || !owner.name ? [] : DB.people.filter(x => !x.shadow && x.name === owner.name && x.id !== owner.id && x.hid !== d.h.id && !adopted.has(x.id) && !sexNo(owner, x) && (!owner.birth || !x.birth || ((x.birth.startsWith(owner.birth) || owner.birth.startsWith(x.birth)) && !(x.birth.length === 10 && owner.birth.length === 10 && !!x.lunar !== !!owner.lunar))));
    const cands = ots.length ? ots : nb, sg = new Map(cands.map(x => [x.id, cardSig(x)]));
    if (cands.length === 1) {
      const x = cands[0], a = await ask(ot ? '이미 있는 분입니다' : '같은 이름의 카드가 이미 있습니다', `<p><b>${esc(x.name)}</b>${ot ? `(${esc(owner.birth)})님은 이미 <b>${esc(houseName(x.hid))} 가정</b>에 들어 있습니다.` : ' — 같은 분이면 새로 만들지 말고 그 카드에 이어 적으세요.'}</p><p>${esc(whoCue(x))}</p>`, [{ label: '그 카드에 이어 적기', cls: 'primary', val: 'open' }, { label: '따로 새로 저장', val: 'new' }, { label: '취소', cls: 'ghost', val: null }]);
      if (a === 'open') return go(x, sg.get(x.id)); if (!a) return false;
    } else if (cands.length) {
      /* 둘 이상: 먼저 저장된 쪽으로 정하지 않고 고르게 한다(17차 발견 468). 목록만 스크롤하고 "따로 새로 저장 · 취소"는 늘 같은 자리(19차 발견 585) */
      const a = await new Promise(done => { openModal(`<h2>${ots.length ? '이미 있는 분입니다' : '같은 이름의 카드가 이미 있습니다'}</h2><div class="modal-body"><p><b>${esc(owner.name)}</b>${ots.length ? `(${esc(owner.birth)}) — 이름과 생년월일이` : ' — 이름이'} 같은 카드가 ${cands.length}장 있습니다. 같은 분이면 그 카드를 누르세요.</p><div class="own-list">${cands.slice(0, 20).map((x, i) => `<button type="button" class="btn long" data-own="${i}" aria-label="${i + 1}번 카드에 이어 적기"><b>${i + 1}번</b> ${esc(whoCue(x))}</button>`).join('')}</div>${cands.length > 20 ? `<p>… 그 밖에 ${cands.length - 20}장(이름으로 찾아 그 카드에서 고쳐 주세요)</p>` : ''}</div><div class="modal-btns"><button class="btn" id="own-new">따로 새로 저장</button><button class="btn ghost" id="own-x">취소</button></div>`, 'fit');
        modalResolve = done; $$('#modal [data-own]').forEach(b => { b.onclick = () => closeModal('o' + b.dataset.own); }); $('#own-new').onclick = () => closeModal('new'); $('#own-x').onclick = () => closeModal(null); });
      if (a && a[0] === 'o') { const x = cands[+a.slice(1)]; return go(x, sg.get(x.id)); } if (!a) return false;
    }
    d.dupNew = osig;
  }
  /* 가족 줄에 적은 분이 이미 다른 가정에 있다: 잇기 · 옮겨 오기 · 다른 분(가정 사이에 사람을 옮기는 것은 전체 계정만 — 부서 계정은 볼 수 있는 카드만 알려 주고 "이 줄은 넣지 않음"을 고를 수 있다. 17차 발견 496).
     저장할 때마다 다시 본다 — 그대로인 줄은 앞의 답을 쓰고, 고친 줄 · 새 줄만 묻는다(18차 발견 518) */
  if (!(await sameAsk(d, owner, adopted))) return false;
  /* 내가 고치는 사이 다른 분이 이 가정을 고쳤으면 묻는다 */
  const cur = IDX.house.get(d.h.id);
  const clash = async () => {
    const a = await ask('다른 분이 방금 이 카드를 고쳤습니다', '<p>내가 적은 것으로 덮어쓰면 그분이 고친 내용이 사라질 수 있습니다.</p>', [{ label: '내 것으로 덮어쓰기', cls: 'danger', val: 'over' }, { label: '내 수정 버리고 새로 보기', val: 'drop' }, { label: '계속 적기', cls: 'ghost', val: null }]);
    if (a === 'drop') { await cancelEdit(true); return false; } return a === 'over';
  };
  if (!d.isNew && cur && cur.updated !== d.base && !(await clash())) return false;
  const upd0 = (IDX.house.get(d.h.id) || {}).updated;
  /* 자녀로 적힌 분(카드 주인)의 배우자 · 자녀를 적었다 → 그분이 세대주가 된다(2026-12-20 교역자 원칙 2: 결혼하면 분가하고 부모 카드를 잇는다).
     부모 · 형제와 한 가정이면 새 가정으로 나누고(전체 계정만) 부모 카드를 잇는다. 혼자 있던 가정이면 그 가정에서 세대주가 된다. 청년부는 아래 "혼인하면 장년부"가 이어서 옮긴다 */
  let split = null, splitPar = [], splitAddr = null;
  /* 세대주는 한 가정에 한 분: 이번에 고쳐서 둘이 되었으면 저장하지 않는다(옮겨 온 세대주 · 본인의 관계를 세대주로 바꿈 — 17차 발견 469). 전부터 둘이던 가정은 막지 않는다 */
  { const hs = real().filter(p => p.rel === '세대주'), had = d.isNew ? 0 : famOf(d.h.id).filter(p => p.rel === '세대주').length; if (hs.length > 1 && hs.length > had) return fail(`세대주는 한 가정에 한 분입니다(${hs.map(p => p.name).join(' · ')}). 관계를 확인해 주세요 — 세대주를 바꾸려면 지금 세대주의 관계부터 고쳐 주세요.`); }
  { const mine = d.own && d.own.mine;
    if (mine && (mine.sp.length || mine.kids.length)) {
      const sp = mine.sp[0] || null, nu = [owner, sp, ...mine.kids].filter(Boolean), rest = real().filter(p => !nu.includes(p)), head = rest.find(p => p.rel === '세대주'), hsp = rest.find(p => REL_SPOUSE.includes(p.rel));
      /* 부서 계정: 배우자 · 자녀를 적으면 주인만 장년부로 넘어가고 배우자는 그 부서에 남는다 → 저장하지 않고, 누구에게 무엇을 부탁할지 알린다(17차 발견 494 · 497) */
      if (!ME.all) return fail(`저장 전입니다 — 배우자 · 자녀 등록(혼인 · 분가)은 전체 계정에서 합니다. 전체 담당자에게 "${owner.name} 카드에 ${sp ? '배우자 ' + sp.name : '자녀 ' + mine.kids.map(k => k.name).join(' · ')} 등록"을 요청해 주세요.`);
      /* 배우자(자녀)로 적은 분이 주인의 부모 카드로 이어져 있다(예전 자료): 몰래 끊지 않고 알린다(17차 발견 481) */
      { const bad = nu.find(q => q !== owner && (owner.pa === q.id || owner.ma === q.id));   // 고치는 중에는 "가족 관계"의 끊기를 누를 수 없다 → 여기서 묻고, 저장할 때 함께 끊는다. 그만두면 그대로(18차 발견 481)
        if (bad) { const k = owner.pa === bad.id ? 'pa' : 'ma', a = await ask('부모 카드로 이어져 있는 분입니다', `<p><b>${esc(bad.name)}</b>님은 지금 <b>${esc(owner.name)}</b>님의 ${k === 'pa' ? '아버지' : '어머니'} 카드로 이어져 있습니다. ${esc(mine.sp.includes(bad) ? '배우자' : '자녀')}로 적은 것이 맞으면 그 연결을 끊고 저장합니다.</p>`, [{ label: '끊고 저장', cls: 'primary', val: 1 }, { label: '계속 적기', cls: 'ghost', val: null }]); if (!a) return false;
          const o0 = [owner[k], owner[k + 'By']]; d.own.undo.push(() => { owner[k] = o0[0]; owner[k + 'By'] = o0[1]; d.cutPar = null; }); owner[k] = ''; owner[k + 'By'] = ''; d.cutPar = [owner.id, bad.id]; } }
      if (rest.length || d.fam.some(p => p.shadow)) {
        /* 이 화면에서 고치거나 적은 주소 · 전화는 분가하는 새 가정의 것이다 — 본가의 주소 · 전화는 저장돼 있던 그대로 둔다(22차 발견 721) */
        { const b0 = d.isNew ? null : IDX.house.get(d.h.id); delete d.newHome; if (b0) { const nh0 = d.nh || {}, F = ['address', 'tel', 'housing'], h0 = { address: d.h.address, tel: d.h.tel, housing: d.h.housing }, dg = s => flat(s).replace(/-/g, ''), ed = k => !!(d.hEd || {})[k] || (d.nhShown ? false : k === 'tel' ? dg(d.h[k]) !== dg(b0[k]) : flat(d.h[k]) !== flat(b0[k])), v = k => String((ed(k) ? d.h[k] : nh0[k]) || '').trim();
          if (F.some(k => ed(k) || nh0[k])) { d.newHome = { address: v('address') || (ed('address') ? '' : b0.address || ''), tel: v('tel'), housing: v('housing') }; if (!d.newHome.address) d.newHome.address = b0.address || ''; d.own.undo.push(() => { Object.assign(d.h, h0); delete d.newHome; }); F.forEach(k => { d.h[k] = b0[k] || ''; }); } } }
        /* 부모 카드 잇기: 지금 가족 관계에서 부모인 분만(세대주 · 그 배우자 — 재혼 등으로 부모가 아니라고 되어 있는 분은 잇지 않는다. 세대주의 형제자매는 그 집의 부 · 모 줄). 방금 적은 부모는 나이만 맞으면 잇는다.
           무엇을 이을지 먼저 정해 창에 그대로 보여 주고, "분가하고 저장"을 누른 뒤에 넣는다(17차 발견 457) */
        const gp = IDX.person.get(owner.id) ? (kinGraph().par.get(owner.id) || new Set()) : null, kidMode = !d.own || d.own.mode !== 'raw';
        /* 이번에 기타에 "재혼"을 함께 적었으면 그것도 본다 — 세대주의 배우자가 친부모인지는 카드로 이어 두었을 때만 믿는다(저장된 것만 보면 같은 화면에서 적은 재혼을 놓친다 — 18차 발견 537) */
        const reWedD = [head, hsp].some(q => q && /(^|[\s/,;(])재혼/.test(q.note || ''));
        const cand = kidMode ? [head, hsp].filter(q => q && (!IDX.person.get(q.id) || !gp || gp.has(q.id)) && !(reWedD && q === hsp && IDX.person.get(q.id))) : rest.filter(q => gp && gp.has(q.id)), plan = [];
        cand.forEach(q => { const o2 = cand.find(x => x !== q), s = normSex(q.sex), s2 = o2 ? normSex(o2.sex) : '', k = s === '남' ? 'pa' : s === '여' ? 'ma' : s2 === '남' ? 'ma' : s2 === '여' ? 'pa' : ''; if (!k || owner[k] || plan.some(x => x.k === k) || owner.pa === q.id || owner.ma === q.id || gapOver15(q.birth, owner.birth, q.lunar, owner.lunar) === false) return; plan.push({ k, q }); });
        const linked = [...rest.filter(q => owner.pa === q.id || owner.ma === q.id), ...plan.map(x => x.q)], not = kidMode ? [head, hsp].filter(q => q && !linked.includes(q)) : [];
        const spOld = sp && adopted.has(sp.id) ? IDX.person.get(sp.id) : null, spH = spOld && famOf(spOld.hid).length === 1 ? IDX.house.get(spOld.hid) : null, nv = spH ? (IDX.vis.get(spOld.hid) || []).length : 0, home = (head || rest[0] || owner).name;
        /* 혼자 살던 배우자의 집 주소: 본가 주소와 다르면 새 가정의 주소를 고르게 한다 — 고르지 않은 주소도 사라지지 않는다(본가 주소는 본가에, 배우자의 옛 주소는 그 카드의 기타에). 전에는 배우자의 주소가 말없이 사라지고 집전화만 본가 주소에 붙었다(18차 발견 538) */
        d.spTried = true;
        const nh = d.newHome || null, adH = String((nh || d.h).address || '').trim(), adS = spH ? String(spH.address || '').trim() : '', two = !!adH && !!adS && adH !== adS;
        const adLi = two ? `<li>새 가정의 주소 <select id="sp-addr" class="f sp-addr" aria-label="새 가정의 주소"><option value="sp">${esc(sp.name)}님 주소 — ${esc(adS)}</option><option value="home"${d.spAddr && d.spAddr.id === sp.id && d.spAddr.v === 'home' ? ' selected' : ''}>${nh ? '방금 적은 주소' : `${esc(home)} 가정 주소`} — ${esc(adH)}</option></select></li>` : `<li>주소는 ${adS && !adH ? `${esc(sp.name)}님의 주소(${esc(adS)})로 둡니다` : nh ? `방금 적은 것(${esc(adH)}${nh.tel ? ' ☎ ' + esc(nh.tel) : ''})으로 두고, ${esc(home)} 가정의 주소 · 전화는 그대로 둡니다` : '지금 것을 그대로 가져갑니다'}.</li>`;
        const willAdult = owner.dept !== ADULT && !isNon(owner) && (!!sp || (owner.dept === '청년부' && seemsMarried(Object.assign({}, owner, { rel: '세대주' }), nu)));   // 저장이 실제로 하는 것과 같은 잣대로 알린다(462)
        const keepAd = () => { if (two) d.spAddr = { id: sp.id, v: ($('#sp-addr') || {}).value || 'sp' }; };   // 고른 주소는 "계속 적기"로 돌아갔다 와도 그대로(19차 발견 597)
        const a = await ask(`${owner.name}님 — 새 가정으로 분가합니다`, `<p>${sp ? `<b>${esc(sp.name)}</b>님을 <b>${esc(owner.name)}</b>님의 배우자로 적었습니다.` : `<b>${esc(mine.kids.map(k => k.name).join(' · '))}</b>님을 <b>${esc(owner.name)}</b>님의 자녀로 적었습니다.`} 결혼한 분은 따로 한 가정으로 둡니다.</p><ul><li>새 가정: <b>${esc(nu.map((p, i) => p.name + (i ? '' : '(세대주)')).join(' · '))}</b></li>${linked.length ? `<li>부모 카드(${esc(linked.map(p => p.name).join(' · '))})와 이어 둡니다${not.length ? ` — ${esc(not.map(p => p.name).join(' · '))}님은 친부모인지 확인되지 않아 잇지 않습니다` : ''}.</li>` : `<li>${esc(home)} 가정에 이을 부모 카드가 없습니다. 분가한 뒤 "가족 관계"에서 부모 카드를 이을 수 있습니다.</li>`}${willAdult ? `<li>소속은 ${esc(owner.dept || '빈칸')}에서 장년부로 옮깁니다.</li>` : ''}${adLi}<li>심방 기록은 ${esc(home)} 가정에 남습니다${nv ? ` — ${esc(sp.name)}님 가정의 심방 기록 ${nv}건은 새 가정으로 옮깁니다` : ''}${d.visits.some(v => v._nw) ? ` — 새 카드에 적은 심방 ${d.visits.filter(v => v._nw && keepVisit(v)).length}건은 새 가정에 둡니다` : ''}.</li></ul>`, [{ label: '분가하고 저장', cls: 'primary', val: () => ({ addr: two ? ($('#sp-addr') || {}).value || 'sp' : '' }) }, ...(Object.values(d.smPrev || {}).some(o => o.val) ? [{ label: '같은 분 다시 고르기', val: () => { keepAd(); return 're'; } }] : []), { label: '계속 적기', cls: 'ghost', val: () => { keepAd(); return null; } }], 'fit still');
        if (a === 're') { d.smForce = true; setTimeout(() => saveCard(next), 0); return false; }   // 앞서 고른 답을 바꾸는 길 — 줄을 고치지 않아도 창을 다시 연다(19차 의견)
        if (!a) return false;
        if (two && a.addr !== 'home') splitAddr = spOld.hid;   // 주소는 저장 직전에 그 집의 최신 값으로(20차 발견 645). 고르지 않은 주소는 옛집을 정리할 때 기타에 남는다(644)
        plan.forEach(x => { owner[x.k] = x.q.id; owner[x.k + 'By'] = ''; });
        /* 그 집에 짝을 모르는 며느리 · 사위가 남는다: 아들(딸)이 한 사람 줄었다고 남은 한 사람의 배우자로 정해지지 않게 "짝 미정"으로 적어 둔다(17차 발견 460) */
        loneInlaw({ rel: own0Rel(d, owner), sex: owner.sex }, rest);
        split = nu; splitPar = linked.map(p => p.name);
      }
      [owner, sp].filter(Boolean).forEach(p => d.own.undo.push([p, p.rel, p.sex])); owner.rel = '세대주'; if (sp) sp.rel = '배우자';
    }
  }
  /* 창(분가 · 부모 연결 …)을 열어 둔 사이 바뀐 것: 이 가정이 바뀌었으면 다시 묻고, 데려오는 카드는 이름 · 가정 · 식구가 달라졌으면 멈추고, 그 밖의 칸은 손대지 않은 만큼 최신 값으로(19차 발견 575) */
  if (!d.isNew && (IDX.house.get(d.h.id) || {}).updated !== upd0 && !(await clash())) return false;
  for (const c of real()) { const b = adopted.has(c.id) && (d.adBase || {})[c.id]; if (!b) continue; const x = IDX.person.get(c.id);
    const ptel = (Object.values(d.smPrev || {}).find(v => v && v.tel && String(v.val).split('|')[1] === c.id) || {}).tel;   // 번호로 고른 분인데 그 번호가 그 사이 바뀌었거나 다른 분에게 갔다(21차 발견 693)
    if (!x || cardSig(x) !== b.sig || (ptel && ptel !== [x.phone || '', telSolo(x)].join('|'))) { const pv = d.smPrev || {}; Object.keys(pv).forEach(k => { if (String((pv[k] || {}).val).split('|')[1] === c.id) delete pv[k]; });   /* 바뀐 분의 답만 비운다 — 다른 줄의 "다른 분"은 그대로(20차 발견 641) */ d.dupCarry = null; d.smForce = true; return fail(`${c.name}님의 카드나 그 가정을 다른 분이 방금 고쳤습니다. 적은 것은 그대로 두었습니다 — 다시 저장해 바뀐 내용을 보고 골라 주세요.`); }
    const both = [];
    new Set([...Object.keys(x), ...Object.keys(b.x)]).forEach(k => { if (['id', 'hid', 'ord', 'rel', 'photo', 'links', 'scan'].includes(k)) return; const v = JSON.stringify(x[k]), v0 = JSON.stringify(b.x[k]), cv = JSON.stringify(c[k]); if (v === v0 || cv === v) return; if (cv === v0) c[k] = x[k] == null ? x[k] : clone(x[k]); else if (k === 'note') c.note = noteBoth(b.x.note, c.note, x.note); else if (!/By$|^(updated|lunar)$/.test(k) && x[k]) both.push(k); });
    /* 두 분이 같은 칸을 다르게 적었다: 한쪽을 버리지 않고 멈춘다 — 다시 저장하면 그분이 적은 값을 두고 이어 간다(20차 발견 644) */
    if (both.length) return fail(`${c.name}님의 ${both.map(k => BOTH_NM[k] || k).join(' · ')}을(를) 다른 분이 방금 적었습니다(${both.map(k => x[k]).join(' · ')}). 적은 것은 그대로 두었습니다 — 다시 저장하면 그분이 적은 값을 둡니다. 다르면 저장한 뒤 그 카드에서 고쳐 주세요.`);
    { const nw = (x.links || []).filter(v => /^x/.test(v) && !(b.x.links || []).includes(v) && !(c.links || []).includes(v)); if (nw.length) c.links = capLinks((c.links || []).concat(nw)); const del = (b.x.links || []).filter(v => /^x/.test(v) && !(x.links || []).includes(v)); if (del.length) c.links = (c.links || []).filter(v => !del.includes(v)); }   // 그 사이 정한 "다른 사람" 표시도 가져간다(660)
  }
  { const k = (d.kidAd || []).find(q => adopted.has(q.id) && kidBad(q)); if (k) return fail(`${IDX.person.get(k.id).name}님의 카드를 다른 분이 방금 고쳤습니다. 적은 것은 그대로 두었습니다 — 다시 저장해 주세요.`); }   // 창을 연 사이 바뀐 것(760)
  /* 배우자로 새로 적은(옮겨 온 · 있던 줄을 고친) 분이 주인과 같은 부모 카드로 이어져 있으면 저장하지 않는다 — 분가 창이 뜨지 않은 때도, 창을 연 사이 이어진 때도(20차 발견 643 · 21차 694) */
  const newSp = (d.own && d.own.mine && d.own.mine.sp[0]) || (owner.rel === '세대주' ? real().find(q => q !== owner && REL_SPOUSE.includes(q.rel) && (isNewP(q) || adopted.has(q.id) || !REL_SPOUSE.includes((IDX.person.get(q.id) || {}).rel))) : null) || null;
  /* 어느 분의 카드에서 적었든, 저장한 뒤 새로 부부가 되는 두 분을 모두 본다(22차 발견 724) */
  { const live = p => { const x = IDX.person.get(p.id), cut = d.cutPar && d.cutPar[0] === p.id ? d.cutPar[1] : ''; return [p.pa, p.ma, x && x.pa, x && x.ma].filter(a => a && a !== cut); /* 방금 "끊고 저장"을 고른 연결은 빼고 */ };
    const pairIn = L => { const h = L.find(p => p.rel === '세대주') || (L.includes(owner) && !owner.rel ? owner : null), s = h && L.find(p => p !== h && REL_SPOUSE.includes(p.rel)); return h && s ? [h, s] : null; }, wasPair = (a, b) => { const x = IDX.person.get(a.id), y = IDX.person.get(b.id); return !!x && !!y && x.hid === y.hid && ((x.rel === '세대주' && REL_SPOUSE.includes(y.rel)) || (y.rel === '세대주' && REL_SPOUSE.includes(x.rel))); };
    const prs = [newSp ? [owner, newSp] : null, pairIn(split ? real().filter(p => !split.includes(p)) : real())].filter(v => v && v[0] !== v[1] && !wasPair(v[0], v[1]));
    for (const [o, c] of prs) { const A = live(o), B = live(c); if (B.some(a => a === o.id || A.includes(a)) || A.includes(c.id)) { const pv = d.smPrev || {}; Object.keys(pv).forEach(k => { if (String((pv[k] || {}).val).split('|')[1] === c.id) delete pv[k]; }); d.dupCarry = null; if (adopted.has(c.id)) d.smForce = true; return fail(`${c.name}님과 ${o.name}님은 같은 부모 카드로 이어져 있어(형제자매 · 부모 자녀) 배우자로 저장하지 않았습니다. 관계나 부모 카드를 확인해 주세요.`); } } }
  if (splitAddr) { const h = IDX.house.get(splitAddr); splitAddr = h ? { address: h.address || '', tel: h.tel || '', housing: h.housing || '' } : null; }
  /* 이어 적기에서 보여 준 새집 주소를 손대지 않은 채 분가 없이 저장한다(배우자 줄을 지움): 본가의 주소 · 전화를 바꾸지 않는다(22차 발견 721) */
  let keptHome = ''; if (!split && !d.isNew && (d.nhShown || d.spTried)) { const b0 = IDX.house.get(d.h.id), F = ['address', 'tel', 'housing']; if (b0 && F.some(k => (d.h[k] || '') !== (b0[k] || ''))) { F.forEach(k => { d.h[k] = b0[k] || ''; }); keptHome = `분가하지 않았으므로 ${houseName(d.h.id)} 가정의 주소 · 전화는 그대로 두었습니다. 온 가족의 것이 바뀌었으면 다시 "수정"을 눌러 고쳐 주세요.`; } }   // 칸을 고친 뒤 그만둔 때도(23차 발견 740)
  { const n = !split && d.fromNew ? d.visits.filter(v => v._nw && keepVisit(v)).length : 0; if (n) keptHome = [keptHome, `새 카드에 적은 심방 ${n}건은 ${houseName(d.h.id)} 가정의 심방 기록에 넣었습니다.`].filter(Boolean).join(' '); }
  const pend = d.photos || {};
  d.fam.forEach((p, i) => { p.ord = i; p.hid = d.h.id; });
  const inlawNew = real().filter(p => isNewP(p) && !outNote(p) && !adopted.has(p.id) && (p.rel === '며느리' || p.rel === '사위')).map(p => p.name);
  const IDXs = ((IDX.person.get(owner.id) || {}).links || []).includes('s~?');   // 전부터 짝 미정이었으면 되풀이해 알리지 않는다
  const IDX0 = (w => (w ? { sex: normSex(w.sex), ad: (IDX.house.get(w.hid) || {}).address || '' } : null))(IDX.person.get(owner.id));   // 저장하기 전 주인의 성별
  /* 가족 줄에 새로 적은 어른(배우자 · 부모 …) 가운데 신급 · 직분 · 종교를 모두 비운 분: 교인인지 알 수 없다 → 재적으로 넣되 저장 뒤에 알려 준다(18차 발견 542) */
  const newReg = !ME.all ? [] : real().filter(p => p !== owner && !outNote(p) && isNewP(p) && !adopted.has(p.id) && (!p.status || p.status === '재적') && !p.faith && !p.office && !p.religion && !p.dept && (REL_SPOUSE.includes(p.rel) || REL_ELDER.includes(p.rel) || p.rel === '세대주' || p.rel === '며느리' || p.rel === '사위')).map(p => p.name);   // 세대주 카드에 새로 적은 며느리 · 사위: 분가하는 길을 알려 준다(17차 발견 465)
  const famNow = q => (!split ? real() : split.includes(q) ? split : real().filter(x => !split.includes(x)));
  const youth = [], deacon = [], wed = [], sent = [], outs = [];   // 미혼으로 보아 청년부에 넣은 사람 · 집사 임명으로 장년부로 옮긴 사람 · 혼인으로 장년부로 옮긴 사람(저장한 뒤에 알려 준다)
  real().forEach(p => {
    if (!STATUSES.includes(p.status)) p.status = '재적';
    if ((p.links || []).includes('s~?') && (p.rel === '세대주' || REL_SPOUSE.includes(p.rel))) p.links = p.links.filter(v => v !== 's~?');   // 관계를 배우자로 고쳤으면 "짝 미정"은 끝났다(18차 발견 539)
    if (!ME.all && isNewP(p)) { if (!ME.depts.includes(p.dept)) p.dept = [owner && owner.dept, S.fDept].concat(ME.depts).find(d => d && ME.depts.includes(d)) || ME.dept; }   // 부서만 보는 분이 새로 적는 사람은 맡은 부서 사람이다(고른 부서가 맡은 부서가 아니면 카드 주인의 부서 → 고른 부서 → 첫 부서)
    else if (p !== owner && isNewP(p) && !adopted.has(p.id) && p.status === '재적' && p.religion && !isChristian(p.religion)) p.status = '비교인';   // 가족사항 종교 칸에 다른 종교를 적은 사람
    if (ME.all && p !== owner && outMark(p, IDX.person.get(p.id)) === 'out') outs.push(p.name);
    { const was = IDX.person.get(p.id);   // 저장하기 전의 모습
      if (!GONE.includes(p.status)) {   /* 떠난 날을 적지 않았으면 빈 채로 둔다(2026-12-23 교역자) */ if (was && GONE.includes(was.status) && was.status !== '소천' && p.status === '재적') p.note = tidyNote([p.note, backNote(was.status, d.gone && p.id in d.gone ? d.gone[p.id] : was.statusDate, p.statusNote, p.note)].filter(Boolean).join(' / ')); if (!was || GONE.includes(was.status) || (was.status === '타교인' && p.status !== '타교인')) { p.statusDate = ''; if (p.status !== '타교인') p.statusNote = ''; }   /* 타교인은 사유 칸에 다니는 교회를 적는다 */ } }   /* 전부터 재적인 채로 적혀 있던 변동일 · 사유(가져온 자료)는 손대지 않았으면 그대로 둔다 — 가족 한 분의 직장만 고쳤는데 다른 분의 사유가 사라지지 않게(18차 발견 485) */   // 소천을 재적으로 바로잡는 것은 잘못 누른 것을 고치는 일 — 복적 기록을 만들지 않는다(488). 떠났던 날 · 까닭은 마지막으로 적어 둔 것으로(485)   // 재적으로 돌리면 정리 ▾ 의 복적과 같게: 떠났던 날 · 까닭은 기타에, 사유 칸은 비운다
    if (!p.dept && DB.lists.depts.includes(p.parish)) { p.dept = p.parish; p.parish = ''; }   // 종이의 교구 칸에 부서 이름이 적힌 카드(교회학교 · 청년부)
    if (!p.dept && !isNon(p)) {
      p.dept = guessDept(p, real());
      if (p.dept === '청년부') {   // 만 19~39세 미혼. 장년 목장 · 셀이 적혀 있었으면 청년부에는 가져가지 않는다
        const had = p.parish ? [p.parish, p.group].filter(Boolean).join(' ') : ''; if (had) fitUnits(p, ADULT);
        youth.push(p.name + (had ? `(적혀 있던 목장 · 셀 "${had}"은 넣지 않음)` : ''));
      }
    }
    const was = IDX.person.get(p.id);
    if (p.dept === '청년부' && isDeacon(p.office) && (ME.all || was) && !(was && was.dept === '청년부' && isDeacon(was.office))) { p.dept = ADULT; fitUnits(p, '청년부'); deacon.push([p.name, officeKind(p.office)]); }   // 집사 임명을 받으면 마흔이 안 되어도 장년부
    /* 청년부는 미혼만: 가족사항에 배우자(자녀)를 적거나 기타에 기혼 · 사별 · 이혼을 적어 저장하면 장년부로 옮기고 알려 준다.
       전부터 그렇게 적혀 있던 청년부 카드는 저장할 때 손대지 않는다(자료 → 가져온 자료 다듬기에서 한꺼번에 바로잡는다) */
    if (p.dept === '청년부' && !isNon(p) && seemsMarried(p, famNow(p)) && (ME.all || was) && !(was && was.dept === '청년부' && seemsMarried(was, famOf(was.hid)))) { p.dept = ADULT; fitUnits(p, '청년부'); wed.push(p.name); }   // 분가하면 새 가정의 식구로 본다 — 분가 창에 알린 것과 저장이 같게(18차 발견 462)
    if (ME.all && p === owner && ((d.own && d.own.mine && d.own.mine.sp.length) || (p.rel === '세대주' && real().some(q => q !== p && REL_SPOUSE.includes(q.rel) && (isNewP(q) || adopted.has(q.id) || !REL_SPOUSE.includes((IDX.person.get(q.id) || {}).rel))))) /* 세대주로 시작한 카드에 배우자를 새로 적은 때도(20차 발견 653) */ && p.dept !== ADULT && !isNon(p)) { const from = p.dept; p.dept = ADULT; if (from) fitUnits(p, from); wed.push(p.name); }   // 배우자를 적은 주인은 교회학교 소속이어도, 소속이 비어 있어도 장년부로(17차 발견 450 · 18차)   // 배우자를 적은 주인은 교회학교 소속이어도 장년부로(17차 발견 450)
    if (ME.all && isNewP(p) && !p.dept && p.status === '재적' && (REL_SPOUSE.includes(p.rel) || (p.rel === '세대주' && real().some(q => q !== p && REL_SPOUSE.includes(q.rel))))) p.dept = ADULT;   // 새로 적은 배우자: 생년월일을 몰라도 혼인한 분이므로 장년부(17차 발견 451)
    /* 며느리(사위) 카드에서 배우자로 직접 적은 두 분: 생년월일이 비었거나 만 18세여도 장년부(25차 발견 765) */
    if (ME.all && p.status === '재적' && p.dept !== ADULT && real().some(q => q !== p && [[p, q], [q, p]].some(([a, b]) => (a.links || []).includes('s~' + b.id) && !((IDX.person.get(a.id) || {}).links || []).includes('s~' + b.id)))) { const from = p.dept; p.dept = ADULT; if (from) { fitUnits(p, from); if (!wed.includes(p.name)) wed.push(p.name); } }
    if (isSchool(p) && p.parish) { if (!p.group && !DB.lists.depts.includes(p.parish)) p.group = p.parish; p.parish = ''; }   // 교회학교는 "목장" 한 칸(구역 칸)만 쓴다
    if (!ME.all && was && was.dept && p.dept && p.dept !== was.dept && !ME.depts.includes(p.dept)) sent.push(`${p.name}님을 ${p.dept}(으)로 보냈습니다.`);   // 맡은 부서 밖으로 보낸 분: 어디로 갔는지 알린다(15차 발견 401)
    { const v = String(p.society || '').trim(), v0 = String((was && was.society) || '').trim(); if (v !== v0 || (p.socBy && v && (d.socEd || {})[p.id])) p.socBy = v && socByAge(p, socNow(), real()).name === v ? '' : 'hand'; }   // 카드에서 고친 전도회는 해가 바뀌어도 그대로. 표와 같은 이름으로 적으면 다시 표를 따른다
    if (was && was.scan) p.scan = was.scan; else delete p.scan;   // 실물 카드도 사진처럼 따로 저장된다
    p.photo = was ? was.photo : (pend[p.id] ? p.photo : '');   // 사진은 카드 저장과 따로 저장되므로 지금 서버에 있는 것을 따른다(새 사람만 함께 올린다)
  });
  if (ME.all && newSp && newSp.dept && newSp.dept !== ADULT && !isNon(newSp)) { const from = newSp.dept; newSp.dept = ADULT; fitUnits(newSp, from); if (!wed.includes(newSp.name)) wed.push(newSp.name); }   // 새로 부부가 된 두 분 모두 장년부(21차 발견 701)
  if (ME.all && !owner.rel && !real().some(p => p.rel === '세대주') && (d.isNew || real().some(p => p !== owner && (REL_SPOUSE.includes(p.rel) || isKid(p.rel))))) owner.rel = '세대주';   // 관계가 빈 카드에 배우자 · 자녀를 적었으면 그분이 세대주다(17차 발견 455)
  /* 전도회(2026-12-22 교역자): 새로 적은 분 · 이번에 장년부가 된 분 · 이 카드의 주인의 전도회 칸이 비어 있으면 표대로 채운다. 직접 비운 분 · 기혼인지 알 수 없는 분은 그대로, 직분은 넣지 않는다 */
  /* 생년월일 · 성별을 바로잡아 표의 자리가 달라졌다: 표를 따르던 분(직접 고치지 않은 분)은 새 자리로 옮기고 알린다(25차 발견 769) */
  const socN = [], socM = []; if (ME.all) real().forEach(p => { const was = IDX.person.get(p.id), t = was ? socMove(p, was, famOf(was.hid), famNow(p)) : ''; if (t) socM.push(t); });
  if (ME.all) real().forEach(p => { const was = IDX.person.get(p.id); if (p.dept !== ADULT || p.status !== '재적' || String(p.society || '').trim() || p.socBy || !(p === owner || !was || was.dept !== ADULT)) return; const r = socByAge(p, socNow(), famNow(p)); if (!r.name || r.unwed) return; p.society = r.name; socN.push(`${p.name} ${r.name}`); });
  if (socN.length && !(DB.soc && DB.soc.y)) socPut({ y: socNow() });   // 카드로 채우기 시작했으면 해마다 다시 정하기도 함께 켠다
  const ripNew = real().filter(p => { const w = IDX.person.get(p.id); return p.status === '소천' && w && w.status !== '소천'; }).map(p => p.id);
  d.visits = d.visits.filter(keepVisit);
  d.visits.forEach(v => { v.hid = d.h.id; v.date = normDate(v.date, true); delete v.auto; });
  const house = { id: d.h.id, address: String(d.h.address || '').trim(), tel: normPhone(d.h.tel), housing: String(d.h.housing || '').trim(), updated: nowISO() };
  real().forEach(p => { const x = IDX.person.get(p.id); if (x && x.hid !== house.id) adopted.add(p.id); });   // 어떤 길로 왔든 한 분은 한 집에만 저장한다(761)
  const oldH = new Map(); DB.people.forEach(p => { if (!adopted.has(p.id)) return; if (!oldH.has(p.hid)) oldH.set(p.hid, { ids: [], h: IDX.house.get(p.hid) }); oldH.get(p.hid).ids.push(p.id); });   // 데려온 분들이 있던 가정
  const hi = DB.houses.findIndex(x => x.id === house.id); if (hi < 0) DB.houses.push(house); else DB.houses[hi] = house;
  DB.people = DB.people.filter(p => p.hid !== house.id && !adopted.has(p.id)).concat(real());
  if (split) { const h2 = H0(); d.visits.forEach(v => { if (v._nw) v.hid = h2.id; }); h2.address = house.address; if (d.newHome) Object.assign(h2, { address: d.newHome.address, tel: normPhone(d.newHome.tel), housing: d.newHome.housing }); if (splitAddr) Object.assign(h2, splitAddr); h2.updated = nowISO(); DB.houses.push(h2); split.forEach((p, i) => { p.hid = h2.id; p.ord = i; }); }   // 분가: 주인 · 배우자 · 자녀를 새 가정으로(심방 기록은 본가에 남는다)
  d.visits.forEach(v => { delete v._nw; });
  DB.shadows = (DB.shadows || []).filter(p => p.hid !== house.id).concat(d.fam.filter(p => p.shadow));
  if (ME.all) DB.visits = DB.visits.filter(v => v.hid !== house.id).concat(d.visits);
  real().forEach(p => { if (pend[p.id] && p.photo) { Store.photoQueue(p.id, pend[p.id]); PHOTO.put(p.id, p.photo, pend[p.id]); } });
  reindex();
  /* 아무도 남지 않은 옛 가정의 심방 기록 · 주소는 그분이 **마지막에 있게 되는 가정**으로(분가했으면 새 가정 — 전에는 부모 집으로 갔다. 17차 발견 440) */
  oldH.forEach((o, oh) => { if (oh === house.id) return; if (famOf(oh).length) { const x = IDX.house.get(oh); if (x) x.updated = nowISO(); return; } const to = (IDX.person.get(o.ids[0]) || {}).hid || house.id, th = IDX.house.get(to); moveVisitsTo(oh, to); if (th && o.h) { const ad0 = String(th.address || '').trim(), sameAd = !ad0 || flat(ad0) === flat(o.h.address); ['address', 'tel', 'housing'].forEach(k => { if (!th[k] && o.h[k] && sameAd) th[k] = o.h[k]; });
    /* 새 집에 붙이지 않은 옛 주소 · 전화는 없애지 않고 그분의 기타에 남긴다 — 분가가 아니라 함께 살게 된 경우도, 옛집의 주소가 비어 전화만 있던 경우도(18차 발견 538의 남은 부분 · 19차 발견 598) */
    const w = IDX.person.get(o.ids[0]), lost = lostOf(w && w.note, o.h, th);
    if (w && lost) w.note = addNote(w.note, lost); } });   // 집전화 · 주거는 같은 주소일 때만 따라간다 — 다른 집의 전화가 이 주소에 붙지 않게(18차 발견 538)
  reindex();
  const noLink = (d.kidOff || []).slice(), noAge = (d.kidAge || []).slice(), noPair = [];
  if (d.linkKids && d.linkKids.length) { const k = normSex(owner.sex) === '여' ? 'ma' : normSex(owner.sex) === '남' ? 'pa' : ''; d.linkKids.forEach(id => { const x = IDX.person.get(id); if (x && (!k || nameBare(noteParent(x.note, k === 'pa' ? '부' : '모')) !== nameBare(owner.name))) { noLink.push(x.name); return; }   /* 단추를 누른 뒤 이름 · 성별이나 자녀의 기타가 바뀌었다: 저장할 때의 것으로 다시 견준다(23차 발견 737) */ { const mt = x && kinGraph().mate.get(x.id), m = mt && IDX.person.get(mt); if (m && (d.linkKids.includes(m.id) || m.pa === owner.id || m.ma === owner.id)) { noPair.push(x.name); return; } }   // 부부 두 분을 한꺼번에 같은 부모에게 잇지 않는다(24차 발견 758)
    if (x && k && gapOver15(owner.birth, x.birth, owner.lunar, x.lunar) === false) { noAge.push(x.name); return; }   // 까닭을 알린다(754)
    if (!k || !x || x.id === owner.id || (x[k] && IDX.person.get(x[k])) || x[k === 'pa' ? 'ma' : 'pa'] === owner.id || gapOver15(owner.birth, x.birth, owner.lunar, x.lunar) === false) return; x[k] = owner.id; x[k + 'By'] = ''; const h = IDX.house.get(x.hid); if (h) h.updated = nowISO(); }); KINC.key = ''; }   // 집은 그대로 두고 부모 카드만(716)
  if (d.after && d.after.length) { KINC.key = ''; d.after.forEach(f => f()); KINC.key = ''; }   // 잇기로 고른 분들: 저장된 카드끼리 부모 · 자녀로 잇고, 적어 둔 칸은 그 카드의 빈 칸으로
  S.editing = false; S.draft = null; S.dirty = false; S.hid = owner.hid; S.mid = owner.id;
  const card1 = cardOf(owner.hid, owner); if (card1 !== owner) { if (owner.statusNote) { owner.note = addNote(owner.note, owner.statusNote); owner.statusNote = ''; } S.mid = card1.id; }   // 카드 주인을 비교인 · 타교인으로 바꿨다: 카드는 없어지고 가족 줄에 남는다. 사유(다니는 교회)는 보이는 칸인 기타로
  clsLeave(real().map(p => p.id)); const done = commit();
  if ($('#list-body')) renderList();
  let headMsg = ''; if (ripNew.length && await done) { const q = ripNew.map(id => IDX.person.get(id)).find(headGone); if (q) { keepScroll(renderCard); toast('저장했습니다.'); headMsg = await headAsk(q.hid, true); if (headMsg && $('#list-body')) renderList(); } }   // 세대주를 소천으로 바꿔 저장했다
  if (next) await ACT['new-card'](); else keepScroll(renderCard);
  const sexAsk = (() => { const was = IDX0 && IDX0.sex, now = normSex(owner.sex); if (!was || !now || was === now) return ''; const m = real().concat(split || []).find(q => q !== owner && ((owner.rel === '세대주' && REL_SPOUSE.includes(q.rel)) || (REL_SPOUSE.includes(owner.rel) && q.rel === '세대주')) && q.hid === owner.hid); return m && normSex(m.sex) === now ? `${owner.name}님의 성별을 ${now}(으)로 고쳤습니다 — 배우자 ${m.name}님의 성별(${m.sex})도 확인해 주세요.` : ''; })();   // 배우자의 성별은 주인의 반대로 채웠던 것일 수 있다(18차 발견 524)
  const selfKid = (d.own && d.own.selfKid) || [];
  /* 며느리(사위)부터 적은 카드에 아들(딸)만 있고 배우자라는 말이 없다: 짐작하지 않고, 어디서 정하는지 알린다(762) */
  const oddMate = (owner.links || []).includes('s~?') && !IDXs ? famOf(owner.hid).filter(q => q !== owner && isKid(q.rel) && !(owner.links || []).includes('n~' + q.id) && (normSex(q.sex) || kidSex(q.rel)) !== normSex(owner.sex) && !tooYoung(q)).map(q => q.name) : [];
  const adMany = !ME.all && IDX0 && flat(IDX0.ad) !== flat((IDX.house.get(owner.hid) || {}).address || '') ? famOf(owner.hid).length : 0;
  const tell = [adMany > 1 && `주소는 가족 ${adMany}명에게 함께 바뀌었습니다. 이 아이만 이사했으면 "수정 요청"으로 알려 주세요.`, headMsg, card1 !== owner && `${owner.name}님은 ${owner.status}이라 이제 ${card1.name}님 카드의 가족사항에 있습니다.`, oddMate.length && `${owner.name}님의 배우자가 ${oddMate.join(' · ')}님${oddMate.length > 1 ? ' 가운데 한 분' : ''}이면 정리 ▾ → "누구의 배우자인지 정하기"에서 골라 주세요.`, noAge.length && `${noAge.join(' · ')}님은 ${owner.name}님과 나이 차이가 열다섯 살이 안 되어 자녀로 잇지 않았습니다 — 생년월일을 확인해 주세요.`, noPair.length && `${noPair.join(' · ')}님은 부부라 한꺼번에 잇지 않았습니다 — 친자녀인 분의 카드에서 부모 카드를 이어 주세요.`, noLink.length && `${noLink.join(' · ')}님은 기타에 적힌 부모와 이 카드의 이름 · 성별이 달라 잇지 않았습니다 — 맞으면 그 카드의 "가족 관계"에서 이어 주세요.`, keptHome, sexAsk, selfKid.length && `${[...new Set(selfKid)].join(' · ')}님을 ${owner.name}님의 자녀로 적었습니다 — 세대주의 자녀이면 세대주 카드에서 "아들 · 딸"로 고쳐 주세요.`, newReg.length && `${newReg.join(' · ')}님은 재적으로 넣었습니다 — 우리 교회 교인이 아니면 그 줄의 기타에 "타교인"이라고 적어 주세요.`, outs.length && `${outs.join(' · ')}님은 타교인이라 교적 카드를 만들지 않고 가족사항에만 두었습니다.`, youth.length && `${youth.join(', ')}님은 미혼 청년(만 19~39세)으로 보아 청년부에 넣었습니다. 혼인 · 사별 · 이혼하신 분이면 소속을 장년부로 바꿔 주세요.`, deacon.length && `${deacon.map(x => x[0]).join(', ')}님은 ${deacon.every(x => /집사/.test(x[1])) ? '집사 임명을 받은' : `직분(${[...new Set(deacon.map(x => x[1]))].join(' · ')})이 있는`} 분이라 장년부로 옮겼습니다.`, wed.length && `${wed.join(', ')}님은 혼인한(했던) 분이라 장년부로 옮겼습니다(청년부는 미혼만).`, (socN.length || socM.length) && `전도회(${socNow()}년 기준): ${[...socN, ...socM].join(' · ')}.`, split && `${owner.name}님을 새 가정으로 분가했습니다${splitPar.length ? ` — 부모 카드(${splitPar.join(' · ')})와 이어 두었습니다` : ''}. 주소를 확인해 주세요.`, inlawNew.length && `${inlawNew.join(' · ')}님(며느리 · 사위)을 적었습니다 — 결혼한 자녀를 따로 한 가정으로 두려면 그 자녀의 카드에서 정리 ▾ → 분가를 누르세요.`].filter(Boolean);
  markList(); done.then(ok => { if (ok) toast([sent.length ? sent.join(' ') : '저장했습니다.', ...tell].join(' '), '', tell.length ? 9000 : sent.length ? 6000 : 0); if (ok && ME.all && !next && name0 && owner.name !== name0) dupAfterSave(owner.id); });
  return true;
}
function setBound(b, val) {
  const [t, id, k] = b.split('|'), d = S.draft; if (!d) return;
  if (t === 'h') { d.h[id] = val; (d.hEd = d.hEd || {})[id] = true; }   // 마지막으로 직접 고친 칸(지운 것도 고친 것 — 23차 발견 743)
  else if (t === 'p') {
    const p = d.fam.find(x => x.id === id); if (!p || p.shadow) return;
    else { if (k === 'birth' && d.lunSet) { const mk = v => (/음|양/.exec(String(v || '')) || [''])[0]; if (mk(p[k]) !== mk(val)) delete d.lunSet[id]; }
      if (k === 'birth') { const m = /음|양/.exec(String(val || '')); if (m && !(d.lunSet || {})[id] && p.lunar !== (m[0] === '음')) { p.lunar = m[0] === '음'; const b = $(`#pane-card [data-act="lunar"][data-id="${id}"]`); if (b) { b.classList.toggle('on', p.lunar); b.textContent = p.lunar ? '음' : '양'; b.setAttribute('aria-pressed', p.lunar); } } }   // 글에 적은 음 · 양을 단추에도 바로(23차 발견 748)
        /* 날짜 숫자만 고쳤으면 단추로 고른 음 · 양은 그대로(22차 발견 729) */ p[k] = val; }
    if (k === 'rel' && d.fromNew && (OWN_RE.sp.test(relWord(val)) || isKid(relWord(val)))) d.spTried = true;   // 새 가정을 꾸리려던 카드 — 그만두어도 새집 주소를 본가에 쓰지 않는다(23차 발견 740)
    if (k === 'society') (d.socEd = d.socEd || {})[id] = true;   // 같은 이름으로 다시 적은 것도 손댄 것(25차 발견 768)
    if (k === 'rel' && d.own) d.own.touched[id] = true;
    if (k === 'statusDate') { d.noDate = d.noDate || {}; if (String(val).trim()) delete d.noDate[id]; else d.noDate[id] = true; }   // 보여 준 변동일을 지웠다 = 모르는 날(저장할 때 오늘 날짜로 채우지 않는다)   // 관계 칸에 손댄 줄: 적은 말(주인 기준)을 저장할 때 세대주 기준으로 바꾼다
    if (k === 'statusDate' && p.status === '재적' && d.gone && id in d.gone) d.gone[id] = String(val).trim();   // 재적으로 바꾼 뒤 변동일을 적었다가 지웠으면 옛 날짜를 되살리지 않는다(651)
    if (k === 'prayY' && String(val).trim() && !p.prayYr) p.prayYr = prayYearDef();   // 새해 기도제목을 적으면 어느 해의 것인지도 함께(고르지 않았으면 기본 해)
  }
  else if (t === 'v') { const v = d.visits.find(x => x.id === id); if (v) { v[k] = val; if (d.fromNew && !(IDX.vis.get(d.h.id) || []).some(x => x.id === id)) v._nw = 1; /* 새 카드에서 이어 적는 중에 쓴 심방(23차 발견 741) */ if (k === 'date') delete v.auto; } const vn = $('#vis-n'), c = d.visits.filter(keepVisit).length; if (vn) vn.textContent = c ? c + '건' : ''; }   // 날짜를 손으로 적은 줄은 "자동으로 넣은 오늘 날짜만 있는 빈 줄"이 아니다(17차 발견 514)
  S.dirty = true;
}
function afterField(el, typing) {   // 고친 칸에 따라 옆에 보이는 것만 살짝 맞춘다(화면을 다시 그리지 않음). typing = 아직 치는 중(칸을 떠나기 전)
  const [t, id, k] = el.dataset.b.split('|'); if (t !== 'p' || id !== S.mid) return;
  const p = S.draft.fam.find(x => x.id === id); if (!p) return; let k2 = '', rv = null;
  if (k === 'name') { $('#card-title').innerHTML = ripMark(p) + esc(p.name || '새 카드'); drawHint(); }
  if ((k === 'sex' || k === 'birth') && !typing) drawHint();   // 성별 · 생년월일을 적으면 위의 '같은 이름' 띠도 그에 맞는 카드만
  if (k === 'birth') {
    $('#own-age').textContent = ageGr(p);
    /* 프로그램이 짐작해 넣은 소속은 생년월일을 고치면 다시 짐작한다(오타 2016 → 1980인데 초등부로 남지 않게 — 18차 발견 569). 사람이 고른 소속은 그대로. 만 19~39세는 가족사항까지 적은 뒤(저장할 때) 정한다 */
    { const au = S.draft.deptAuto || (S.draft.deptAuto = {}); if (!isNon(p) && ME.all && (!p.dept || au[id] === p.dept)) { const g = youthAge(p) ? '' : guessDept(p, S.draft.fam); if (g !== (p.dept || '')) { p.dept = g; deptChanged(p); } au[id] = g; } }
  }
  if (k === 'dept') { if (S.draft.deptAuto) delete S.draft.deptAuto[id]; deptChanged(p); }
  if (k === 'parish' && !typing && !p.dept && DB.lists.depts.includes(p.parish) && (ME.all || ME.depts.includes(p.parish))) {   // 교구 자리에 부서 이름(청년부, 초등부 …)을 적고 칸을 떠나면 그 소속이 된다(치는 도중에는 바꾸지 않는다 — 한글을 조합하는 중일 수 있다)
    p.dept = p.parish; p.parish = ''; deptChanged(p); setTimeout(() => focusSel(`[data-b="p|${p.id}|group"]`), 0);
  }
  if ((k === 'parish' || k === 'group') && !typing) { unitFix(p); ['parish', 'group'].forEach(f => { const i = $(`#k-units [data-b="p|${p.id}|${f}"]`); if (i && i.value !== p[f]) i.value = p[f]; }); }   // 5 → 5목장, 2-3 → 3셀(칸을 떠날 때)
  if (k === 'statusNote' && !typing) {   // 사유 칸에 "소천"(별세 · 사망 …)이라고만 적으면 교적 상태도 소천으로(2026-12-20 교역자: "사유에 적어도 변동이 없고요").
    /* 글이 통째로 그 말일 때만 — "소천하신 아버지를 모심" · "소천 예정"은 이분의 상태가 아니다. 저절로 바꾼 뒤 글을 고치면 상태 · 날짜도 되돌린다(17차 발견 442) */
    const exact = /^(소천|\uBCC4\uC138|사망|작고|타계)$/.test(String(p.statusNote || '').trim()), dr = S.draft, ss = $(`[data-b="p|${id}|status"]`);
    /* 저절로 바꾼 소천은, 그 뒤에 날짜를 손으로 고쳤어도 사유의 글을 고치면 되돌린다(18차 발견 442). 되돌릴 때 지우는 날짜는 프로그램이 넣은 오늘 날짜뿐 — 전에 적어 둔 날짜 · 고쳐 적은 날짜는 칸에 그대로 둔다(552) */
    if (exact && p.status === '재적') { p.status = '소천'; if (ss) ss.value = '소천'; dr.soAuto = { id, fill: null }; k2 = 'status'; }
    else if (!exact && dr.soAuto && dr.soAuto.id === id && p.status === '소천') { p.status = '재적'; if (ss) ss.value = '재적'; rv = dr.soAuto; delete dr.soAuto; k2 = 'status'; } }
  if (k === 'status' && S.draft.soAuto) delete S.draft.soAuto;   // 상태를 손으로 골랐으면 저절로 되돌리지 않는다
  if (k === 'status' || k2 === 'status') { const sd = $(`[data-b="p|${id}|statusDate"]`), so = S.draft.soAuto && S.draft.soAuto.id === id ? S.draft.soAuto : null; if (so && so.fill === null) so.fill = '';
    /* 원래 상태(이명 · 제적)로 되돌아왔다: 오늘이 아니라 기억해 둔 떠난 날을 다시 보인다. 그날을 지웠던 것이면 모르는 날로 둔다(20차 발견 651) */
    const sv0 = IDX.person.get(id), st0 = (S.draft.stNow || {})[id] || (sv0 ? sv0.status : ''); if (k === 'status' && sv0 && GONE.includes(sv0.status) && st0 === sv0.status && p.status !== st0 && GONE.includes(p.status)) (S.draft.gone = S.draft.gone || {})[id] = p.statusDate || '';   /* 이명일을 고친 뒤 곧바로 제적을 거쳐도 고친 날을 기억한다(22차 발견 731) */ (S.draft.stNow = S.draft.stNow || {})[id] = p.status;   // 바로 앞의 상태
    { const sv = sv0, g = S.draft.gone, nd = S.draft.noDate = S.draft.noDate || {}; if (k === 'status' && GONE.includes(p.status) && (!p.statusDate || (sv && sv.status === p.status && st0 !== p.status && p.statusDate === today()))) { if (g && id in g && sv && sv.status === p.status) { p.statusDate = g[id] || ''; if (sd) sd.value = p.statusDate; if (p.statusDate) delete nd[id]; else nd[id] = true; } else if (sv && sv.status !== p.status) delete nd[id]; } }
    if (GONE.includes(p.status) && k === 'status' && S.draft.gone && (!sv0 || sv0.status === p.status)) delete S.draft.gone[id];
    if (!GONE.includes(p.status)) { if (k === 'status' && (!sv0 || !GONE.includes(sv0.status) || st0 === sv0.status) /* 거쳐 간 제적의 오늘 날짜를 이명일로 기억하지 않는다(21차 발견 700) */ && (p.statusDate || !(S.draft.gone && id in S.draft.gone))) (S.draft.gone = S.draft.gone || {})[id] = p.statusDate || '';   /* 이 함수는 한 번 고를 때 두 번 불릴 수 있다 — 두 번째에 빈 값으로 덮어쓰지 않는다 */   /* 재적으로 돌리기 직전에 적혀 있던 날(고쳐 적었거나 지운 것일 수 있다) — 복적 기록에 쓴다(17차 발견 485 · 18차 553) */
      if (k === 'status' || (rv && rv.fill && p.statusDate === rv.fill)) { p.statusDate = ''; if (sd) sd.value = ''; } } }
  if (['birth', 'dept', 'office', 'status', 'statusDate'].includes(k) || k2) $('#card-chips').innerHTML = chipsOf(p);
  if (k === 'status' || k === 'statusDate' || k2) { $('#own-age').textContent = ageGr(p); $('#card-title').innerHTML = ripMark(p) + esc(p.name || '새 카드'); const c = $('#pane-card .card'); if (c) c.classList.toggle('rip', isRip(p)); }   // 소천로 바꾸면 곧바로 ✝ · 향년 · 회색(자리는 그대로)
}

/* ---------- 가정 정리: 합치기 · 분가 · 옮기기 · 지우기 ---------- */
function pickHouse(title, exclude) {
  return new Promise(res => {
    openModal(`<h2>${esc(title)}</h2><input id="pk-q" class="search" type="search" placeholder="세대주 · 가족 이름 · 주소" autofocus autocomplete="off"><div class="pk-list" id="pk-list"></div><div class="modal-btns"><button class="btn ghost" id="pk-x">닫기</button></div>`);
    modalResolve = res;
    const draw = () => {
      const mt = matcher($('#pk-q').value);
      const rows = DB.houses.filter(h => h.id !== exclude && (!mt || famOf(h.id).some(mt.p) || mt.h(h))).sort((a, b) => ko(houseName(a.id), houseName(b.id))).slice(0, 40);
      $('#pk-list').innerHTML = rows.map(h => `<button class="li" data-pk="${h.id}"><span><b>${esc(houseName(h.id))}</b><i>${esc(h.address || '')}</i></span><span class="sub">${esc(famOf(h.id).map(p => p.name).join(' · '))}&nbsp;</span></button>`).join('') || '<div class="empty-s">찾는 가정이 없습니다.</div>';
    };
    $('#pk-q').oninput = draw; $('#pk-x').onclick = () => closeModal(null);
    $('#pk-list').onclick = e => { const b = e.target.closest('[data-pk]'); if (b) closeModal(b.dataset.pk); };
    draw();
  });
}
/* 가져올 때 기타 칸에 붙인 꼬리표 "세대주 …(… 어느 가정인지 확인 필요)" · "세대주 …(명단에 없음)": 사람이 가정을 정해 주면(옮기기 · 합치기) 뗀다 */
const dropHouseNote = p => { if (p.note) p.note = p.note.split(' / ').filter(x => !/^세대주 .+\((같은 이름의 세대주가 여럿 — 어느 가정인지 확인 필요|명단에 없음)\)$/.test(x.trim())).join(' / '); };
/* 없어지는 가정(o)의 주소 · 집전화 · 주거: 남는 가정에 주소가 없거나 같은 주소일 때만 빈 칸을 채운다. 붙이지 못한 옛 주소 · 전화는 그 집 세대주(w)의 기타에 남긴다 — 카드에서 옮겨 올 때와 같게(20차 발견 650) */
function homeInto(k, o, w) { if (!k || !o) return; if (!String(k.address || '').trim() || flat(k.address) === flat(o.address)) ['address', 'tel', 'housing'].forEach(f => { if (!k[f] && o[f]) k[f] = o[f]; }); const t = w ? lostOf(w.note, o, k) : ''; if (t) w.note = addNote(w.note, t); }
function mergeHouses(keep, other) {
  const k = IDX.house.get(keep), o = IDX.house.get(other); if (!k || !o || keep === other) return;
  [...famOf(keep), ...famOf(other)].forEach(dropHouseNote);
  let ord = famOf(keep).length; const hasHead = famOf(keep).some(p => p.rel === '세대주');
  famOf(other).forEach(p => { p.hid = keep; p.ord = ord++; if (hasHead && p.rel === '세대주') p.rel = ''; });
  moveVisitsTo(other, keep);   // 모든 칸이 같은 기록만 하나로(카드 합치기 · 가져오기와 같은 규칙)
  homeInto(k, o, famOf(other).find(p => p.rel === '세대주') || famOf(other)[0]);
  k.updated = nowISO(); DB.houses = DB.houses.filter(h => h.id !== other); return commit();
}
/* ── 고른 가정들을 한 가정으로(명단 → 가정별 — 2026-12-18 교역자: "체크해서 가정들 통합을 하거나 체크한 가정 삭제") ──
   옮겨 오는 가정에 세대주가 따로 있으면, 그분이 남는 세대주의 누구인지(via)에 맞춰 그 가족의 관계를 **남는 세대주 기준**으로 바꿔 적는다
   (그대로 두면 옮겨 온 세대주의 배우자가 남는 세대주의 배우자로, 그 자녀가 남는 세대주의 자녀로 읽힌다).
   via: sp 배우자 · kid 아들 · 딸 · par 부모 · sib 형제자매 · '' 모름(관계 칸을 비운다).
   관계 칸을 바꾸거나 비워도 "누구의 자녀였는지"는 부모 카드(pa · ma)로, 며느리 · 사위가 누구의 배우자인지는 카드 표시(s~)로 남긴다 */
const KIN_VIA = [['', '모름(비워 둠)'], ['sp', '배우자'], ['kid', '아들 · 딸'], ['par', '부모'], ['sib', '형제자매']];
/* 이미 아는 사이면 그것으로(부모 카드로 이어 둔 사이), 모르면 '' */
const viaGuess = (B, A) => { const sp = famOf(A.hid).find(p => REL_SPOUSE.includes(p.rel)); return [B.pa, B.ma].some(x => x && (x === A.id || (sp && x === sp.id))) ? 'kid' : A.pa === B.id || A.ma === B.id ? 'par' : ''; };
/* 두 분을 부부로 둘 수 없는 까닭(없으면 ''): 이미 배우자가 있음 · 직계나 형제자매 · 만 18세가 안 됨 · 성별이 같음. 합치기 · 옮기기가 카드에 적을 때와 같은 잣대를 쓴다(19차 발견 600 · 601) */
function wedBad(B, A) {
  const G = kinGraph(), nm = id => (IDX.person.get(id) || {}).name || '', sp = q => { const m = G.mate.get(q.id) || (q.rel === '세대주' ? (famOf(q.hid).find(x => REL_SPOUSE.includes(x.rel) && x !== q) || {}).id : ''); return m && m !== A.id && m !== B.id ? m : ''; };
  for (const q of [A, B]) { const m = sp(q); if (m) return `${q.name}님에게 이미 배우자(${nm(m)})가 있습니다`; }
  if (G.mate.get(A.id) === B.id) return '';
  const anc = id => { const S2 = new Set(), st = [id]; while (st.length) (G.par.get(st.pop()) || []).forEach(a => { if (!S2.has(a)) { S2.add(a); st.push(a); } }); return S2; };
  if (anc(A.id).has(B.id) || anc(B.id).has(A.id)) return `${A.name}님과 ${B.name}님은 부모 · 자녀(윗대 · 아랫대)로 이어져 있습니다`;
  if ([...(G.par.get(A.id) || [])].some(a => (G.par.get(B.id) || new Set()).has(a))) return `${A.name}님과 ${B.name}님은 형제자매로 이어져 있습니다`;
  if (sexOf(A) && sexOf(A) === sexOf(B)) return `${A.name}님과 ${B.name}님의 성별이 같습니다`;
  /* 카드에 적을 때와 같은 잣대: 해(달)까지만 적혀 만 18세가 되었는지 모르거나, 생년월일 없이 교회학교 소속이면 부부로 두지 않는다(20차 발견 668) */
  for (const q of [A, B]) { const b = q.birth || '', m = /^(\d{4})(?:-(\d{2}))?$/.exec(b), t = today(); if (b.length === 10 ? +ageOf(b) < 18 : m ? t < `${+m[1] + 18}-${m[2] || '01'}-01` : !b && q.dept && q.dept !== ADULT && q.dept !== '청년부') return b ? `${q.name}님은 만 18세가 되지 않았습니다` : `${q.name}님은 ${q.dept} 소속이고 생년월일이 없습니다`; if (m && t < `${+m[1] + 18}-${m[2] || '12'}-31`) return `${q.name}님의 생년월일을 일까지 적어야 만 18세가 되었는지 알 수 있습니다`; }
  return '';
}
/* 부부로 정한 두 분은 장년부로(청년부는 미혼만) — 분가할 때와 같은 규칙(19차 발견 602). 옮긴 분의 이름을 돌려준다 */
function wedAdult(...ps) { const out = []; ps.forEach(q => { if (q && q.dept !== ADULT && q.status === '재적') { const from = q.dept; q.dept = ADULT; if (from) fitUnits(q, from); out.push(q.name); } }); return out; }
const wedTold = a => (a.length ? ` ${a.join(' · ')}님은 혼인한 분이라 장년부로 옮겼습니다.` : '');
/* 두 집의 세대주를 부부로 합칠 때 한쪽의 자녀: 지금 부모(own)는 카드로 이어 남기고, 새 배우자(nu)는 친부모인지 "확인 필요"로 둔다 — 부모 카드로 이으면 풀린다(19차 발견 599) */
function stepMark(m, own, nu, G) { const s = sexOf(own), k = G && !(G.par.get(m.id) || new Set()).has(own.id) ? '' /* 다른 부모가 적혀 있어 이 집 세대주도 친부모로 보지 않던 자녀: 새로 잇지 않고 새 배우자만 확인 필요로(20차 발견 649) */ : s === '남' ? 'pa' : s === '여' ? 'ma' : ''; if (k && !m[k] && m.pa !== own.id && m.ma !== own.id) { m[k] = own.id; m[k + 'By'] = ''; } if (m.pa !== nu.id && m.ma !== nu.id) m.links = capLinks((m.links || []).filter(v => v !== 'st~' + nu.id).concat('st~' + nu.id)); }
function reRel(B, A, via, fam) {
  const G0 = kinGraph();
  const sb = sexOf(B), sa = sexOf(A), slot = sb === '남' ? 'pa' : sb === '여' ? 'ma' : '', by = (s, m, f, x) => (s === '남' ? m : s === '여' ? f : x);
  const keepPar = m => { if (slot && !m[slot] && m.pa !== B.id && m.ma !== B.id) { m[slot] = B.id; m[slot + 'By'] = ''; } };   // B의 자녀였다는 것을 카드에 남긴다
  B.rel = via === 'sp' ? '배우자' : via === 'kid' ? by(sb, '아들', '딸', '자녀') : via === 'par' ? by(sb, '부', '모', '') : via === 'sib' ? by(sb, '형제', '자매', '') : '';
  fam.filter(m => m !== B).forEach(m => {
    const r = relWord(m.rel), sm = sexOf(m), kid = isKid(r), spz = REL_SPOUSE.includes(r), g = kidSex(r) || sm;
    if (via === 'sp') { if (kid) stepMark(m, B, A, G0); m.rel = kid ? m.rel : /^(부|아버지)$/.test(r) ? by(sa, '장인', '시부', '') : /^(모|어머니)$/.test(r) ? by(sa, '장모', '시모', '') : ''; }   // 배우자의 자녀는 그대로(누구의 자녀였는지는 부모 카드로 남긴다), 배우자의 부모는 장인 · 장모(시부 · 시모)
    else if (via === 'kid') {
      if (spz) { m.rel = by(sb, '며느리', '사위', by(sm, '사위', '며느리', '')); if (m.rel) m.links = [...(m.links || []).filter(v => !v.startsWith('s~')), 's~' + B.id]; }
      else if (kid) { m.rel = (sb === '여' ? '외' : '') + by(g, '손자', '손녀', '손주'); keepPar(m); }
      else m.rel = '';
    } else if (via === 'par') m.rel = spz ? by(sb, '모', '부', by(sm, '부', '모', '')) : kid ? by(g, '형제', '자매', '') : '';   // 부모의 배우자는 다른 쪽 부모, 부모의 자녀는 형제자매
    else { if (kid) keepPar(m); m.rel = via === 'sib' && kid ? '조카' : ''; }   // 형제자매 · 모름: 그 자녀는 부모 카드로 남기고 관계 칸은 비운다(형제자매의 자녀는 조카)
  });
}
/* 어느 세대주끼리의 관계를 물어야 하는지: [{ other, B(옮겨 오는 세대주), A(남는 세대주) }] — 남길 가정에 세대주가 없으면 처음 오는 세대주가 세대주로 남는다 */
function joinPairs(keep, others) { let A = famOf(keep).find(p => p.rel === '세대주') || null; const out = []; others.forEach(o => { const B = famOf(o).find(p => p.rel === '세대주'); if (!B) return; if (A) out.push({ other: o, B, A }); else A = B; }); return out; }
let JOIN_TOLD = [];
function joinHouses(keep, others, vias) {
  JOIN_TOLD = [];
  const k = IDX.house.get(keep); if (!k) return Promise.resolve(false); vias = vias || {};
  others.filter(o => o !== keep && IDX.house.get(o)).forEach(other => {
    const o = IDX.house.get(other), fam = famOf(other).slice(), into = DB.people.filter(p => p.hid === keep);   // 앞서 옮겨 온 분까지 넣어서 본다
    [...into, ...fam].forEach(dropHouseNote);
    const A = into.find(p => p.rel === '세대주'), B = fam.find(p => p.rel === '세대주'); if (A && B) { let v = vias[other] || ''; if (v === 'sp' && wedBad(B, A)) v = ''; if (v === 'sp') { const Gk = kinGraph(); into.filter(m => m !== A && isKid(m.rel)).forEach(m => stepMark(m, A, B, Gk)); JOIN_TOLD = JOIN_TOLD.concat(wedAdult(A, B)); } reRel(B, A, v, fam); }
    let ord = into.length; fam.forEach(p => { p.hid = keep; p.ord = ord++; });
    moveVisitsTo(other, keep);
    homeInto(k, o, B || fam[0]);
    DB.houses = DB.houses.filter(h => h.id !== other);
  });
  k.updated = nowISO(); return commit();
}
/* 지운 사람을 가리키던 부모 카드 · 배우자 표시를 푼다(없는 카드를 가리키는 선이 남으면 "부모 카드 잇기"가 막힌다) */
function unlinkGone(gone) { DB.people.forEach(p => { ['pa', 'ma'].forEach(k => { if (p[k] && gone.has(p[k])) { p[k] = ''; p[k + 'By'] = ''; } }); if (p.links && p.links.some(v => v.startsWith('s~') && gone.has(v.slice(2)))) p.links = p.links.filter(v => !(v.startsWith('s~') && gone.has(v.slice(2)))); { const dead = v => { const m = /^(?:sb|st|pc|mc|wk)~(.+)$/.exec(v); return !!m && gone.has(m[1]); }; if (p.links && p.links.some(dead)) p.links = p.links.filter(v => !dead(v)); } }); }
function deleteHouses(hids) { const H = new Set(hids), gone = new Set(DB.people.filter(p => H.has(p.hid)).map(p => p.id)); DB.houses = DB.houses.filter(h => !H.has(h.id)); DB.people = DB.people.filter(p => !H.has(p.hid)); DB.visits = DB.visits.filter(v => !H.has(v.hid)); unlinkGone(gone); return commit(); }
/* 같은 사람의 카드가 두 장 이상일 때(생년월일을 잘못 적어 따로 들어온 경우 등) 한 장으로 합친다.
   남기는 카드(keep)에 적힌 것이 우선이고, 빈 칸만 다른 카드에서 채운다. 서로 다른 생년월일 · 휴대폰은 기타 칸에 적어 둔다.
   · 생년월일을 채우면 음 · 양도 함께 가져온다.
   · 목장 · 셀은 한 묶음이다: 남기는 카드에 둘 다 없을 때만 통째로 가져오고, 목장이 같을 때만 빈 셀을 채운다("1목장" + 남의 "2셀"이 되지 않게).
   · 사진 · 가족이 어떻게 되는지는 mergePlan이 정한다(합치기 전에 그대로 알린다).
   · 합쳐진 카드는 지운다. 그 사람 혼자 있던 가정이면 심방 기록은 남기는 쪽 가정으로 옮긴다(같은 날 같은 내용은 한 번만). */
/* 합치면 무엇이 일어나는지 미리 정한다 — 알리는 말(명단의 확인창)과 실제 결과가 같게, 고른 순서와 상관없게.
   · 채우는 차례: 더 많이 적힌 카드부터.
   · 사진: 남기는 카드의 사진. 없으면 그 차례에서 처음 나오는 사진 한 장(give). 나머지는 카드와 함께 지워진다(lost).
   · 가족(moves): 지우는 카드가 그 집의 세대주였고 가족이 남으면 — 남기는 카드도 자기 집의 세대주(배우자)이면 그 가족을 남기는 카드의 가정으로 옮기고('in'),
     남기는 카드가 혼자이거나 다른 집의 자녀이면 남기는 카드가 그 가족의 가정으로 들어간다('out'). 가족이 세대주 없이 남지 않게. */
/* 카드를 가려 적는 말: 이름 · 생년월일 · 가정 · 휴대폰 끝자리 · 번호. 이름 · 생일 · 가정명이 같은 부모 카드도 가릴 수 있게(11차 발견 264 · 12차 발견 264 · 213) */
const cardLabel = q => { const t = q && String(q.phone || '').replace(/\D/g, '').slice(-4); return q ? `${q.name}(${[q.birth || '생년월일 없음', `${houseName(q.hid)} 가정`, t && `휴대폰 끝 ${t}`, q.no && `번호 ${q.no}`].filter(Boolean).join(' · ')})` : ''; };
function mergePlan(keep, others, opt) {
  const A = IDX.person.get(keep), cnt = p => Object.keys(p).filter(k => p[k] && !['id', 'hid', 'ord'].includes(k)).length;
  const Bs = others.map(id => IDX.person.get(id)).filter(p => p && p !== A).sort((x, y) => cnt(y) - cnt(x) || (x.id < y.id ? -1 : 1)), gone = new Set(Bs);
  const give = A.photo ? null : Bs.find(p => p.photo) || null, lost = Bs.filter(p => p.photo && p !== give).length, moves = [];
  let home = A.hid, alone = famOf(A.hid).filter(p => p !== A && !gone.has(p)).length === 0, lead = A.rel === '세대주' || REL_SPOUSE.includes(A.rel);
  /* 혼자 있는 카드를 남기는데 지우는 카드들이 서로 다른 두 집의 아들 · 딸이고 세대주(배우자)인 카드는 없으면: 어느 집으로 옮길지 프로그램이 고르지 않는다(채워진 칸 수로 정하지 않는다) — 지금 가정에 둔다(13차 발견 324) */
  const famB = Bs.filter(B => B.hid !== A.hid && famOf(B.hid).some(p => p !== B && p !== A && !gone.has(p))), ambOut = alone && !famB.some(B => B.rel === '세대주' || REL_SPOUSE.includes(B.rel)) && new Set(famB.map(B => B.hid)).size > 1;
  Bs.forEach(B => {
    const rest = famOf(B.hid).filter(p => p !== B && p !== A && !gone.has(p)); if (B.hid === home || !rest.length || (opt && opt.stay) || ambOut) return;   // 분가 유지(opt.stay): 남기는 카드는 자기 가정 그대로 — 혼자 사는 세대주여도 옛집으로 옮기지 않는다(13차 발견 310)
    if (alone || (B.rel === '세대주' && !lead)) { moves.push({ B, how: 'out', names: rest.map(p => p.name) }); home = B.hid; alone = false; lead = B.rel === '세대주' || REL_SPOUSE.includes(B.rel); }
    else if (B.rel === '세대주') moves.push({ B, how: 'in', names: rest.map(p => p.name) });
  });
  /* 합친 뒤의 모습: 남기는 카드가 마지막에 있게 되는 가정(home)과 그 가족, 따로 남는 가정. 알릴 때는 중간에 옮겨 다니는 과정이 아니라 이것을 보여 준다 */
  const ins = moves.filter(m => m.how === 'in'), outs = moves.filter(m => m.how === 'out'), relA = outs.length && outs[outs.length - 1].B.rel ? outs[outs.length - 1].B.rel : A.rel;
  const fin = [{ name: A.name, rel: relA }].concat(famOf(home).filter(p => p !== A && !gone.has(p)).map(p => ({ name: p.name, rel: p.rel })), ...ins.map(m => famOf(m.B.hid).filter(p => p !== m.B && p !== A && !gone.has(p)).map(p => ({ name: p.name, rel: p.rel }))));
  const inH = new Set(ins.map(m => m.B.hid)), left = [...new Set([A.hid, ...Bs.map(B => B.hid)])].filter(hid => hid !== home && !inH.has(hid)).map(hid => famOf(hid).filter(p => p !== A && !gone.has(p))).filter(f => f.length).map(f => ({ head: (f.find(p => p.rel === '세대주') || f[0]).name, n: f.length }));
  const many = rel => fin.filter(p => (rel === '세대주' ? p.rel === '세대주' : REL_SPOUSE.includes(p.rel))).map(p => p.name);
  /* 이어 둔 부모 카드가 서로 다른 경우(9차 발견 162): 남기는 카드의 것이 남고, 다른 카드의 것은 기타 칸에 적어 둔다 */
  const who = id => cardLabel(IDX.person.get(id)), parClash = [], parMany = {};   // 이름 · 생년월일 · 가정이 같아도 가릴 수 있게 휴대폰 끝자리 · 카드 번호까지(11차 발견 264)   // 이름 · 연도가 같은 부모 카드도 가릴 수 있게 생년월일(일까지)과 가정을 적는다(10차 발견 213)
  ['pa', 'ma'].forEach(k => { const label = k === 'pa' ? '아버지' : '어머니';
    /* 남기는 카드에 이어 둔 부모가 없는데 다른 카드들이 서로 다른 분을 가리키면, 채워진 칸 수나 카드 차례로 한 분을 고르지 않는다 — 모두 보여 주고 아무도 잇지 않는다(12차 발견 290) */
    if (!A[k]) { const vs = [...new Set(Bs.map(B => B[k] || '').filter(v => v && v !== A.id && IDX.person.get(v)))]; if (vs.length > 1) { parMany[k] = vs; vs.forEach(v => parClash.push({ k, label, keep: '', drop: who(v), many: vs.length, linked: true })); return; } }
    let cur = A[k] || ''; Bs.forEach(B => { const v = B[k] || ''; if (!v || v === A.id) return; if (!cur) { cur = v; return; } if (v !== cur && who(v)) parClash.push({ k, label, keep: who(cur), drop: who(v) }); }); });
  /* 부모와 자녀(윗대와 아랫대)를 한 사람으로 합치려는 경우(잘못 고름): 합치지 않는다(10차 발견 214) */
  let kinBad = null; { const G = kinGraph(), S2 = [A, ...Bs], up = id => { const seen = new Set(); let fr = [id]; while (fr.length) { const nx = []; fr.forEach(x => (G.par.get(x) || []).forEach(a => { if (!seen.has(a)) { seen.add(a); nx.push(a); } })); fr = nx; } return seen; };
    S2.forEach(c => { if (kinBad) return; const U = up(c.id), a = S2.find(q => q !== c && U.has(q.id)); if (a) kinBad = { child: c, parent: a }; }); }
  /* 합친 뒤 부모 칸: 순환 · 아버지 = 어머니가 되지 않는지(13차 발견 311 · 325) — 남는 카드의 부모는 아래 합치기 규칙과 같게 미리 정해 본다 */
  const finPar = k => A[k] || (parMany[k] ? '' : (Bs.find(B => B[k] && B[k] !== A.id) || {})[k] || ''), kinClash = kinBad ? null : mergeKinClash(A.id, Bs.map(B => B.id), { pa: finPar('pa'), ma: finPar('ma') });
  /* 옛집의 아들 · 딸 카드를 지우고 자기 가정의 카드를 남기면, 그 집 세대주와의 부모 · 자녀 관계가 가족사항에서 사라진다 → 부모 카드로 이어 둔다(이미 다른 분이 이어져 있으면 바꾸지 않고 알린다 — 10차 발견 193) */
  /* 옛집의 세대주를 부모 후보로 모은다 — 지우는 카드뿐 아니라 **남기는 카드가 옛집에서 옮겨 가는 경우**도(11차 발견 248). 같은 역할의 후보가 둘 이상이면 프로그램이 고르지 않고 모두 알린다(249) */
  /* 남기는 카드가 머무는 집(home)의 세대주도 그 자녀의 부모 쪽으로 센다 — 떠나는 집의 세대주만 부모로 잇지 않게(12차 발견 289). 후보마다 어느 카드의 옛집인지(from) 적어 안내에 쓴다(288) */
  const parAdd = [], cand = { pa: new Map(), ma: new Map() }, stay = new Set();
  [A, ...Bs].forEach(c => { if (!isKid(c.rel)) return; const atHome = c.hid === home; const H = famOf(c.hid).find(q => q.rel === '세대주' && q !== c && q !== A && !gone.has(q)); if (!H || !H.sex || gapOver15(H.birth, A.birth || c.birth, H.lunar, A.birth ? A.lunar : c.lunar) === false) return; const k = H.sex === '여' ? 'ma' : 'pa'; if (!cand[k].has(H.id)) cand[k].set(H.id, { H, from: c }); if (atHome) stay.add(H.id); });
  ['pa', 'ma'].forEach(k => { const label = k === 'pa' ? '아버지' : '어머니', cur = A[k] || (parMany[k] ? '' : (Bs.find(x => x[k] && x[k] !== A.id) || {})[k] || ''), hs = [...cand[k].values()].filter(o => o.H.id !== cur && A.pa !== o.H.id && A.ma !== o.H.id);
    if (!hs.length || parMany[k]) return; const away = hs.filter(o => !stay.has(o.H.id));
    /* 남기는 카드가 자기 가정의 세대주이고 그 가정에 "부 · 모" 줄이 따로 있으면(지금 집에 적힌 아버지 · 어머니), 그분과 다른 옛집 세대주를 부모로 정하지 않는다 — 둘 다 후보로 남긴다(14차 발견 367) */
    const rowP = !cur && A.rel === '세대주' ? famOf(A.hid).find(q => q !== A && !gone.has(q) && q.rel === (k === 'pa' ? '부' : '모')) : null;
    if (rowP && away.some(o => o.H.id !== rowP.id)) { away.filter(o => o.H.id !== rowP.id).forEach(o => parClash.push({ k, label, keep: who(rowP.id), drop: who(o.H.id), dropId: o.H.id, rowPar: rowP.id, home: true })); return; }
    if (cur) away.forEach(o => parClash.push({ k, label, keep: who(cur), drop: who(o.H.id), home: true }));
    else if (hs.length === 1) { if (away.length) parAdd.push({ k, label, head: hs[0].H, from: hs[0].from }); }   // 머무는 집의 세대주뿐이면 그대로(가족사항에 이미 적혀 있다)
    else hs.forEach(o => parClash.push({ k, label, keep: '', drop: who(o.H.id), dropId: o.H.id, home: true, many: hs.length, stay: stay.has(o.H.id) })); });
  return { A, Bs, give, lost, moves, home, moved: home !== A.hid || ins.length > 0, fin, left, heads: many('세대주'), spouses: many('배우자'), parClash, kinBad, kinClash, parAdd, parMany, ambOut };
}
/* 이름을 고쳐 저장했더니(예: 이름 끝의 구분 글자 A를 지우고 저장) 같은 가정에 같은 이름의 카드가 있다 — 한 사람이 두 장일 수 있으니 한 번 묻는다(2026-12-18 교역자).
   다른 가정이면 생년월일까지 같을 때만 묻는다. 합치면 이 카드가 남는다(가족 · 심방 · 사진의 처리는 명단의 "한 장으로 합치기"와 같다) */
async function dupAfterSave(id) {
  const p = IDX.person.get(id); if (!p || !p.name) return; const k = nameKey(p), ok = (a, b) => !a || !b || a.startsWith(b) || b.startsWith(a);
  const tw = DB.people.filter(q => q !== p && !q.shadow && nameKey(q) === k && ok(q.birth, p.birth) && !(q.sex && p.sex && q.sex !== p.sex) && (q.hid === p.hid || (p.birth.length === 10 && q.birth === p.birth)));
  if (!tw.length) return; const q = tw[0], same = q.hid === p.hid;
  const tag = x => [x.rel && `${x.rel}`, x.office, x.birth || '생년월일 없음', x.dept, x.phone && `휴대폰 끝 ${x.phone.replace(/\D/g, '').slice(-4)}`].filter(Boolean).join(' · ');
  const a = await ask(`${p.name} — 같은 분의 카드가 ${tw.length + 1}장일 수 있습니다`, `<p>${same ? '같은 가정에' : `<b>${esc(houseName(q.hid))}</b> 가정에`} 이름${same ? '' : ' · 생년월일'}이 같은 카드가 있습니다: <b>${esc(q.name)}</b> (${esc(tag(q))}).</p><p>같은 분이면 지금 카드(${esc(tag(p))})로 한 장으로 합칩니다. 빈 칸은 다른 카드에서 채우고, 다른 생년월일 · 휴대폰은 기타에 남깁니다.</p>`,
    [{ label: '한 장으로 합치기', cls: 'primary', val: 'm' }, { label: '따로 두기', cls: 'ghost', val: null }]);
  if (a !== 'm') return;
  if (same && !p.rel && q.rel) p.rel = q.rel;   // 가족사항에 적혀 있던 관계(배우자 등)는 남는 카드로
  if (await mergePeople(p.id, [q.id])) { S.hid = p.hid; S.mid = p.id; render(); toast('한 장으로 합쳤습니다.'); }
}
/* 카드를 합칠 때 출석부 · 보고서가 가리키는 사람도 남는 카드로 옮긴다(17차 발견 476). 같은 주일에 두 카드 모두 적혀 있으면 출석(○)이 하나라도 있으면 출석.
   주일 보고서의 결석 사유 · 장기 결석 메모 · 낸 보고서에 남긴 이름표, 목장 보고서의 줄도 함께 */
const whyJoin = (a, b) => { const L = s => String(s || '').split(' / ').map(x => x.trim()).filter(Boolean), x = L(a); L(b).forEach(v => { if (!x.includes(v)) x.push(v); }); return x.join(' / '); };
function bookMove(from, to) {
  /* 같은 주일에 두 장이 서로 다른 부서 출석부에 적혀 있었으면 한 사람이 두 번 세어지지 않게 한 곳에만 남긴다: 출석(○)한 부서, 둘 다 ○(또는 둘 다 결석)이면 남는 카드가 적혀 있던 부서.
     합치면서 **이번에 겹치게 된 날짜만** 정리한다 — 전부터 있던 다른 날짜의 기록은 그대로(18차 발견 546 · 19차 발견 617) */
  { const byDate = new Map(); (DB.att || []).forEach(d => { if (d.m && (d.m[from] != null || d.m[to] != null)) { if (!byDate.has(d.date)) byDate.set(d.date, []); byDate.get(d.date).push(d); } });
    byDate.forEach(ds => { const F = ds.filter(d => d.m[from] != null), T = ds.filter(d => d.m[to] != null); if (!F.length) return;
      F.forEach(d => { const v = d.m[from]; delete d.m[from]; if (d.w && d.w[from]) { d.w[to] = whyJoin(d.w[to], d.w[from]); delete d.w[from]; } if (d.m[to] != null) { if (v === 1) d.m[to] = 1; return; }   // 같은 출석부에 둘 다: 하나라도 ○이면 ○
        if (!T.length) { d.m[to] = v; return; } if (v === 1 && !T.some(t => t.m[to] === 1)) { T.forEach(t => { delete t.m[to]; }); T.length = 0; T.push(d); d.m[to] = 1; } }); });
    DB.att = (DB.att || []).filter(d => !d.m || Object.keys(d.m).length); }
  (DB.reports || []).forEach(r => {
    if (r.kind === 'snap') { if (Array.isArray(r.ps) && r.ps.some(a => a[0] === from)) r.ps = r.ps.some(a => a[0] === to) ? r.ps.filter(a => a[0] !== from) : r.ps.map(a => (a[0] === from ? [to, ...a.slice(1)] : a)); SNC.delete(r); return; }   // 그해 연말의 모습
    ['why', 'lng'].forEach(k => { const o = r[k]; if (!o || Array.isArray(o) || typeof o !== 'object' || !(from in o)) return; if (!o[to]) o[to] = o[from]; else if (typeof o[to] === 'string' && typeof o[from] === 'string') o[to] = whyJoin(o[to], o[from]); else if (o[to] && o[from] && typeof o[to] === 'object') Object.keys(o[from]).forEach(f => { o[to][f] = whyJoin(o[to][f], o[from][f]); });   /* 장기결석의 사유 · 조치 · 담당도 둘 다(20차 발견 681) */ /* 서로 다른 결석 사유는 둘 다 남긴다(545) */ delete o[from]; });
    if (r.auto && r.auto.who && from in r.auto.who) { if (!(to in r.auto.who)) r.auto.who[to] = r.auto.who[from]; delete r.auto.who[from]; if (r.auto.pn) { if (!(to in r.auto.pn)) r.auto.pn[to] = r.auto.pn[from]; delete r.auto.pn[from]; } }
    if (r.auto) { (r.auto.cls || []).forEach(c => (c.gone || []).forEach(g => { if (g.pid === from) { g.pid = to; g._mv = 1; } })); (r.auto.lng || []).forEach(g => { if (g.pid === from) { g.pid = to; g._mv = 1; } });
      /* 낸 보고서의 이름표에 두 장이 다 있었으면 한 줄로 — 사유는 서로 다른 것만 모은다(18차 발견 545의 남은 부분) */
      const one = L => (L || []).filter((g, i) => { if (g.pid !== to) return true; const f = L.find(x => x.pid === to && !x._mv) || L.find(x => x.pid === to); if (f === g) return true; ['why', 'memo', 'txt'].forEach(k => { if (typeof g[k] === 'string' && g[k]) f[k] = typeof f[k] === 'string' && f[k] ? whyJoin(f[k], g[k]) : g[k]; }); return false; }); { const cs = (r.auto.cls || []).filter(c => c.gone); cs.forEach(c => { c.gone = one(c.gone); }); const all = cs.flatMap(c => c.gone.filter(g => g.pid === to)), keepG = all.find(g => !g._mv) || all[0]; cs.forEach(c => { c.gone = c.gone.filter(g => g.pid !== to || g === keepG); }); all.forEach(g => { delete g._mv; }); }   /* 남긴 카드의 이름 · 반으로(21차 발견 715) */   /* 다른 반에 있던 두 줄도 한 줄만(545) */ if (r.auto.lng) { r.auto.lng = one(r.auto.lng); r.auto.lng.forEach(g => { delete g._mv; }); } }
    (r.care || []).forEach(x => { if (x && x.pid === from) x.pid = to; });
    if (Array.isArray(r.rows)) r.rows.forEach(x => { if (x.pid === from) x.pid = r.rows.some(y => y !== x && y.pid === to) ? '' : to; });
  });
}
async function mergePeople(keep, others, opt) {
  const A = IDX.person.get(keep); if (!A) return false; const plan = mergePlan(keep, others, opt), homes = [...new Set([A.hid, ...plan.Bs.map(B => B.hid)])];
  if (plan.kinBad) { toast(`${plan.kinBad.parent.name}은(는) ${plan.kinBad.child.name}의 부모(윗대)로 이어져 있어 한 사람으로 합칠 수 없습니다. 고른 카드를 다시 확인해 주세요.`, 'bad', 7000); return false; }
  if (plan.kinClash) { toast(mergeKinMsg(plan.kinClash) + '. 합치지 않았습니다.', 'bad', 8000); return false; }
  let gift = null; if (plan.give) { try { gift = await Store.photoGet(plan.give.id); } catch (e) { gift = null; } if (!gift && !(opt && opt.lostPhotoOk) && !(await ask('가져올 사진을 읽지 못했습니다', '<p>남기는 카드에 넣을 사진을 읽어 오지 못했습니다. 지금은 합치지 않고 잠시 뒤에 다시 하는 것이 안전합니다.</p><p><b>사진 없이 합치면</b> 그 사진은 지우는 카드와 함께 없어집니다.</p>', [{ label: '합치지 않기', cls: 'primary', val: null }, { label: '사진 없이 합치기', val: 1 }]))) return false; }   // 사진을 읽지 못하면 묻는다 — 모르는 사이에 사진이 없어지지 않게(8차 발견 114)
  for (const B of plan.Bs) {
    const diff = [B.birth && A.birth && B.birth !== A.birth && `생년월일 ${B.birth}`, B.phone && A.phone && B.phone !== A.phone && `휴대폰 ${B.phone}`].filter(Boolean);
    ['pa', 'ma'].forEach(k => { const q = B[k] && (A[k] || plan.parMany[k]) && B[k] !== A[k] && B[k] !== A.id ? IDX.person.get(B[k]) : null; if (q) diff.push(`이어 두었던 ${k === 'pa' ? '아버지' : '어머니'} 카드 ${cardLabel(q)}${B[k + 'By'] ? ' — 명단에서 이음' : ' — 카드에서 직접 이음'} [카드 ${q.id} ← 지운 카드 ${B.id}]`); });   /* 카드 표시는 줄이지 않고 전부 — 앞 여섯 자가 같은 두 연결이 한 토막으로 접히지 않게(14차 발견 372) */   // 이름 · 생일 · 가정 · 전화 · 번호가 모두 같아도 두 연결이 한 토막으로 접히지 않게 카드 표시를 함께 적는다(13차 재검증 213 · 264)   // 부모 카드가 서로 다르면 지우는 쪽의 것을 기타에 남긴다(휴대폰 끝자리 · 번호 · 이은 길까지 — 12차 발견 264 · 213)
    const hadBirth = !!A.birth;
    const pya = prayYAll(A), pym = Object.assign({}, prayYAll(B), pya), both = (x, y) => { const L = s => String(s || '').split('\n').map(t => t.trim()).filter(Boolean), a2 = L(x), b2 = L(y).filter(l => !a2.includes(l)); return !b2.length ? x : !a2.length ? y : [...a2, ...b2].join('\n'); };   /* 한 줄 전체가 같을 때만 한 번 — '회복'이 '아버지 회복'의 일부라고 빠지지 않게(18차 발견 483) */   // 새해 기도제목: 두 카드의 해를 모은다. 같은 해에 글이 다르면 둘 다 남긴다(남기는 카드 것을 위에 — 17차 발견 483)
    Object.keys(pym).forEach(y => { if (y in pya) pym[y] = both(pya[y], prayYAll(B)[y]); }); ['pray', 'prayT'].forEach(k => { if (A[k] && B[k]) A[k] = both(A[k], B[k]); });   // 상시 · 때마다도 같은 규칙
    const soc0 = A.society; for (const k in B) { if (['id', 'hid', 'ord', 'status', 'statusDate', 'statusNote', 'lunar', 'rel', 'photo', 'note', 'dept', 'parish', 'group', 'links', 'pa', 'ma', 'paBy', 'maBy'].includes(k)) continue; if (k === 'socBy') { if (!soc0 && B.society) A.socBy = B.socBy || ''; continue; } if (B[k] && !A[k]) A[k] = B[k]; }   // 직접 고친 전도회라는 표시는 그 전도회와 함께만 옮긴다
    prayYSet(A, pym);
    ['pa', 'ma'].forEach(k => { if (B[k] && B[k] !== A.id && !A[k] && !plan.parMany[k]) { A[k] = B[k]; A[k + 'By'] = B[k + 'By'] || ''; } else if (B[k] && B[k] === A[k] && !B[k + 'By'] && A[k + 'By']) A[k + 'By'] = ''; });   // 부모 카드는 무엇으로 이었는지(paBy · maBy)와 함께 넘긴다. 같은 부모를 한쪽이 카드에서 직접 이었으면 어느 카드를 남기든 직접 이은 것으로 남긴다(12차 발견 242)
    /* 가져올 때 알아보는 표시(links)도 남기는 카드로 옮긴다 — 지우는 카드를 만든 명단의 줄('c' + 표시)은 그대로 두고, "사람이 같은 사람으로 정한 줄"(표시)로도 적어 둔다.
       그래야 두 장을 한 장으로 정리한 뒤 같은 명단을 다시 가져와도 카드가 다시 생기지 않는다(독립 검증 우선 2). "다른 사람" 표시('x' + id)도 따라온다 */
    { const mine = A.links || [], add = [...new Set((B.links || []).flatMap(v => (v[0] === 'c' ? [v, v.slice(1)] : [v])))].filter(v => v !== 'x' + A.id && v !== 'x' + B.id && !mine.includes(v));
      if (add.length || mine.includes('x' + B.id)) A.links = capLinks(mine.filter(v => v !== 'x' + B.id).concat(add));
      DB.people.forEach(q => { if (q !== A && q !== B && (q.links || []).includes('x' + B.id)) q.links = [...new Set(q.links.map(v => (v === 'x' + B.id ? 'x' + A.id : v)))]; }); }
    /* 사람을 가리키는 표시(배우자 s~ · 형제 sb~ · 확인 필요 st~ · 부모 후보 pc~ · mc~ · 이름만 같은 줄 wk~)도 남는 카드로 — 지운 카드를 가리킨 채 남으면 형제 관계가 끊긴다(19차 발견 587) */
    DB.people.forEach(q => { if (q === B || !(q.links || []).some(v => /^(s|sb|st|pc|mc|wk)~/.test(v) && (v.endsWith('~' + B.id) || (q === A && v.endsWith('~' + A.id))))) return; q.links = [...new Set(q.links.map(v => (/^(s|sb|st|pc|mc|wk)~/.test(v) && v.endsWith('~' + B.id) ? v.slice(0, -B.id.length) + A.id : v)))].filter(v => !(/^(s|sb|st|pc|mc|wk)~/.test(v) && v.endsWith('~' + q.id))); });
    if (!A.dept && B.dept) { A.dept = B.dept; A.parish = B.parish; A.group = B.group; } else if (A.dept === B.dept) { if (!A.parish && !A.group) { A.parish = B.parish; A.group = B.group; } else if (!A.group && A.parish === B.parish) A.group = B.group; }
    if (A.status === B.status) { if (!A.statusDate) A.statusDate = B.statusDate; if (!A.statusNote) A.statusNote = B.statusNote; }
    if (!hadBirth && A.birth) A.lunar = !!B.lunar;
    if (A.faith && !faithYear(A.faith) && faithYear(B.faith) && faithKind(A.faith) === faithKind(B.faith)) A.faith = B.faith;   // 같은 신급이면 연도가 적힌 쪽으로
    A.note = tidyNote([A.note, B.note, diff.length && `합친 카드: ${diff.join(', ')}`].filter(Boolean).join(' / '));
    if (scanOf(B).length) A.scan = scanOf(A).concat(scanOf(B));   // 두 카드의 실물 카드를 모두 남긴다
    if (B === plan.give && gift) { A.photo = B.photo; Store.photoQueue(A.id, gift); PHOTO.put(A.id, A.photo, gift); }
    const oh = B.hid, mv = plan.moves.find(m => m.B === B), ha = IDX.house.get(A.hid), hb = IDX.house.get(oh);
    const fillH = (to, from) => homeInto(to, from, A);   // 가정 합치기와 같은 잣대 — 다른 주소의 전화를 섞지 않고 옛 주소 · 전화는 그분의 기타에(21차 발견 705)
    DB.reports = (DB.reports || []).map(r => (r.kind === 'req' && (r.pid === B.id || r.card === B.id) ? Object.assign({}, r, { pid: r.pid === B.id ? A.id : r.pid, card: r.card === B.id ? A.id : r.card }) : r));   // 기다리는 수정 요청도 남는 카드로(962)
    DB.people.forEach(q => { if (q.pa === B.id) q.pa = A.id; if (q.ma === B.id) q.ma = A.id; }); if (A.pa === A.id) A.pa = ''; if (A.ma === A.id) A.ma = ''; if (A.rel === '세대주') DB.people.forEach(q => { if (q.hid === A.hid && !q.rel && (q.pa === A.id || q.ma === A.id)) q.rel = normSex(q.sex) === '남' ? '아들' : normSex(q.sex) === '여' ? '딸' : '자녀'; });   /* 관계가 빈 자녀: 부모 카드가 이어져 있으니 채운다(704) */   // 지우는 카드를 부모로 이어 둔 선은 남기는 카드로
    bookMove(B.id, A.id);   // 출석부 · 보고서에 적힌 것도 남는 카드로(17차 발견 476)
    DB.people = DB.people.filter(x => x !== B); reindex();
    if (oh !== A.hid && !famOf(oh).length) fillH(ha, hb);   // 혼자 있던 가정
    else if (mv && mv.how === 'out') { const ah = A.hid; A.hid = oh; A.ord = B.ord; if (B.rel) A.rel = B.rel; reindex(); if (!famOf(ah).length) fillH(hb, ha); }   // 남기는 카드가 지운 카드의 가족에게로
    else if (mv && mv.how === 'in') { let ord = famOf(A.hid).length; famOf(oh).forEach(p => { p.hid = A.hid; p.ord = ord++; }); fillH(ha, hb); reindex(); }   // 지운 카드의 가족이 남기는 카드의 가정으로
    if (ha) ha.updated = nowISO(); if (hb) hb.updated = nowISO();
  }
  /* 심방: 합치는 중간에 옮기면 사진이 어느 카드에 있었는지(합치는 차례)에 따라 다른 집에 남는다 → 다 합친 뒤, 아무도 남지 않은 가정의 기록만 남기는 카드의 마지막 가정으로 한 번 옮긴다 */
  plan.parAdd.forEach(x => { const H = IDX.person.get(x.head.id); if (H && !A[x.k] && A.hid !== H.hid) linkParent(A, x.k, H, true, (opt && opt.parSrc) || ''); });   // 옛집 세대주와의 관계를 부모 카드로 남긴다(193)
  plan.parClash.filter(c => c.home && !c.stay && !c.many && !c.rowPar).forEach(c => { A.note = tidyNote([A.note, `합친 카드: 옛집에서는 ${c.drop}의 자녀로 적혀 있었음`].filter(Boolean).join(' / ')); });
  plan.parClash.filter(c => c.rowPar).forEach(c => { if (A[c.k]) return; A.note = tidyNote([A.note, `합친 카드: ${c.label} 후보 ${c.drop}(옛집에서는 그 자녀로 적혀 있었음) · ${c.keep}(지금 가정의 ${c.k === 'pa' ? '부' : '모'} 줄) — 맞는 분을 카드에서 이어 주세요`].filter(Boolean).join(' / ')); A.links = capLinks((A.links || []).filter(v => v !== c.k[0] + 'c~' + c.dropId && v !== c.k[0] + 'c~' + c.rowPar).concat([c.k[0] + 'c~' + c.dropId, c.k[0] + 'c~' + c.rowPar])); });   // 확정하기 전까지 "확인 필요"(367)
  /* 아버지(어머니)가 될 분이 여럿이라 잇지 않은 자리: "어머니 후보 …"로 적어 둔다 — 그 자리를 이을 때까지 가족 관계에서 "확인 필요"로 보이고 잇기 단추가 나온다(13차 발견 249 · 289) */
  /* 후보는 카드마다 남긴다: 기타의 글은 이름 · 생일 · 가정이 같아도 카드 표시로 가려 적고(14차 발견 370), "확인 필요"는 기타의 글이 아니라 카드에 남긴 표시(links 'pc~' · 'mc~')로 본다 — 기타를 고쳐도 바뀌지 않게(369) */
  ['pa', 'ma'].forEach(k => { const g = plan.parClash.filter(c => c.many && c.k === k); if (!g.length || A[k]) return; const ids = [...new Set(g.map(c => c.dropId).filter(Boolean))], lab = new Map(g.map(c => [c.dropId, c.drop])), dupL = t => [...lab.values()].filter(v => v === t).length > 1;
    A.note = tidyNote([A.note, `합친 카드: ${k === 'pa' ? '아버지' : '어머니'} 후보 ${ids.map(id => lab.get(id) + (dupL(lab.get(id)) ? ` [카드 ${id}]` : '')).join(' · ')} — 맞는 분을 카드에서 이어 주세요`].filter(Boolean).join(' / '));
    A.links = capLinks((A.links || []).filter(v => !v.startsWith(k[0] + 'c~')).concat(ids.map(id => k[0] + 'c~' + id))); });
  homes.forEach(hid => { if (hid !== A.hid && !famOf(hid).length) moveVisitsTo(hid, A.hid); });
  return commit();
}
/* 분가할 때 함께 가는 식구: 그분의 배우자와 자녀(같은 집에 며느리 · 사위 · 손주로 적힌 분) — 가족 관계가 그렇게 알고 있는 분만(2026-12-20 교역자 원칙 2: 결혼한 자녀는 분가) */
function splitWith(p) {
  if (!p || !isKid(p.rel)) return []; const G = kinGraph(), same = id => { const q = G.P.get(id); return q && q.hid === p.hid && q !== p ? q : null; }, mate = same(G.mate.get(p.id));
  const kids = [...(G.kids.get(p.id) || [])].map(same).filter(Boolean);   // 그분의 자녀로 이어진 분만 — 배우자 쪽으로만 이어진 자녀 · 다른 분이 아버지로 적힌 손주는 데려가지 않는다(주인의 자녀로 굳어진다 — 17차 발견 459)
  return [mate, ...kids.filter(q => q !== mate)].filter(Boolean);
}
/* 분가할 때 그대로 두는 아이: 배우자 쪽으로만 이어져 있어 주인의 자녀인지 알 수 없는 분(창에 따로 알린다) */
function splitStay(p) { if (!p || !isKid(p.rel)) return []; const G = kinGraph(), m = G.mate.get(p.id), mine = G.kids.get(p.id) || new Set(); return m ? [...(G.kids.get(m) || [])].map(id => G.P.get(id)).filter(q => q && q.hid === p.hid && q !== p && !mine.has(q.id)) : []; }
/* 그 집에 짝을 모르는 며느리 · 사위가 남는데 아들(딸) 한 사람이 떠난다: 남은 한 사람의 배우자로 저절로 정해지지 않게 "짝 미정"(links 's~?')으로 적어 둔다(17차 발견 460) */
function loneInlaw(p, rest) { if (!p || !isKid(p.rel)) return; const G = kinGraph(), os = normSex(p.sex) || kidSex(p.rel); rest.forEach(w => { if (!IDX.person.get(w.id) || G.mate.has(w.id) || spId(w) || spOf(w)) return; if ((w.rel === '며느리' && os !== '여') || (w.rel === '사위' && os !== '남')) w.links = capLinks((w.links || []).filter(v => !v.startsWith('s~')).concat('s~?')); }); }
let SPLIT_TOLD = [];
/* ---------- 세대주 바꾸기 (2026-12-25 교역자: 세대주가 소천하면 다음 세대주를 묻는다) ----------
   가족의 관계 칸을 새 세대주 기준으로 다시 적는다. 부모 · 부부 · 형제 사이는 바꾸기 전과 같아야 한다:
   관계 말만으로 이어지지 않게 되는 사이는 카드에 이어 두고(pa · ma · s~ · sb~), 말로 옮길 수 없는 관계는 짐작하지 않고 비운 뒤 전의 관계를 기타에 남긴다. */
const headCan = hid => { const O = famOf(hid).find(p => p.rel === '세대주'); return famOf(hid).filter(p => p !== O && !p.shadow && p.status === '재적' && !tooYoung(p)).sort((a, b) => (REL_SPOUSE.includes(b.rel) ? 1 : 0) - (REL_SPOUSE.includes(a.rel) ? 1 : 0) || (isKid(b.rel) ? 1 : 0) - (isKid(a.rel) ? 1 : 0) || ko(a.birth || '9', b.birth || '9')); };
const HEAD_REL = { 아버지: '부', 어머니: '모', 할아버지: '조부', 할머니: '조모', 시아버지: '시부', 시어머니: '시모', 형: '형제', 오빠: '형제', 남동생: '형제', 누나: '자매', 언니: '자매', 여동생: '자매' };
function headSwap(hid, nid) {
  const f = famOf(hid), O = f.find(p => p.rel === '세대주'), N = f.find(p => p.id === nid); if (!O || !N || O === N) return null;
  const G0 = kinGraph(), par0 = new Map([...G0.par].map(([k, v]) => [k, new Set(v)])), mate0 = new Map(G0.mate), T = new Map(kinOf(N.id).map(x => [x.p.id, x])), wife = mate0.get(N.id) === O.id, was = new Map(f.map(p => [p.id, p.rel || ''])), odd = [];
  const fresh = () => { reindex(); KINC.key = ''; return kinGraph(); }, drop = p => { const r = was.get(p.id); p.rel = ''; if (r && !odd.includes(p)) { odd.push(p); p.note = addNote(p.note, `${O.name}님의 ${r === '세대주' ? '가족' : r}`); } };
  f.forEach(p => { const r = was.get(p.id), x = T.get(p.id), w = x ? x.term.replace(/\(.*\)/, '').trim() : ''; if (p === N) { p.rel = '세대주'; return; }
    if (mate0.get(N.id) === p.id) { p.rel = '배우자'; return; }
    if (wife && (isKid(r) || GKID.test(r) || r === '며느리' || r === '사위')) return;   // 부부 사이에 바뀔 때 자녀 · 손주 · 며느리 · 사위는 말이 같다
    if (!r) return; if (!w || /또는| · |촌쯤|\?/.test(w) || (x.sure === 'ask' && !(x.w && x.w.u + x.w.d === 1))) return drop(p);
    if (x.kind === 'side' && x.w === null) return drop(p);
    const bs = /^배우자의 (형|누나|오빠|언니|남동생|여동생|형제|자매)$/.exec(w); p.rel = bs ? (sexOf(p) === '여' ? '배우자의자매' : '배우자의형제') : HEAD_REL[w] || w; });
  let G = fresh(); const inH = new Map(f.map(p => [p.id, p])), at = (g, id) => g.get(id) || new Set();
  /* 끊긴 부모 → 카드로 잇는다 */
  f.forEach(c => at(par0, c.id).forEach(a => { const q = IDX.person.get(a); if (!q || (at(G.par, c.id).has(a) && !/^(조부|조모)$/.test(q.rel || ''))) return; const s = sexOf(q) || relSex(was.get(a) || ''), k = s === '여' ? 'ma' : s === '남' ? 'pa' : ''; if (k && !c[k]) { c[k] = a; c[k + 'By'] = ''; } })); G = fresh();
  /* 같은 "부모 미상" 자리로만 형제자매였던 분들 */
  f.forEach((a, i) => f.slice(i + 1).forEach(b => { const com = (P, u) => [...at(P, a.id)].filter(v => at(P, b.id).has(v) && u(String(v))); if (com(par0, v => v.startsWith('?p:')).length && !com(G.par, () => true).length) a.links = capLinks((a.links || []).filter(v => v !== 'sb~' + b.id).concat('sb~' + b.id)); })); G = fresh();
  /* 전에는 부모가 아니던 분이 관계 말 때문에 부모가 되지 않게 */
  f.forEach(c => at(G.par, c.id).forEach(a => { if (!inH.has(a) || at(par0, c.id).has(a)) return; if (isKid(c.rel)) c.links = capLinks((c.links || []).filter(v => v !== 'st~' + a).concat('st~' + a)); else if (c !== N) drop(c); else drop(inH.get(a)); })); G = fresh();
  /* 끊긴 부부 */
  mate0.forEach((b, a) => { const x = inH.get(a), y = inH.get(b); if (!x || !y || G.mate.get(a) === b) return; const l0 = x.links; x.links = capLinks((x.links || []).filter(v => !v.startsWith('s~')).concat('s~' + b)); G = fresh(); if (G.mate.get(a) !== b) { x.links = l0; G = fresh(); } });   // 이어지지 않는 쪽에는 표시를 남기지 않는다
  const mt = IDX.person.get(G.mate.get(N.id) || ''), rk = p => (p === N ? 0 : p === mt ? 1 : 2); f.slice().sort((a, b) => rk(a) - rk(b)).forEach((p, i) => { p.ord = i; });
  touchHouse(N); fresh(); return { N, O, odd };
}
/* 다음 세대주를 묻는다 → 알릴 말(바꾸지 않았으면 ''). gone: 방금 소천으로 바꾼 때 */
async function headAsk(hid, gone) {
  const O = famOf(hid).find(p => p.rel === '세대주'), cs = headCan(hid); if (!ME.all || !O || !cs.length) return '';
  const id = await ask('세대주를 누구로 할까요?', `<p>${gone ? `세대주 <b>${esc(O.name)}</b>님을 소천으로 바꿨습니다.` : `지금 세대주는 <b>${esc(O.name)}</b>님입니다.`} 고른 분이 세대주가 되고, 가족의 관계도 그분을 기준으로 다시 적습니다.</p><div class="hd-pick" role="radiogroup" aria-label="새 세대주">${cs.map((p, i) => `<label><input type="radio" name="hd-new" value="${p.id}"${i ? '' : ' checked'}><b>${esc(p.name)}</b><span>${esc([p.rel, /^\d{4}/.test(p.birth || '') && p.birth.slice(0, 4) + '년생'].filter(Boolean).join(' · '))}</span></label>`).join('')}</div>`,
    [{ label: '세대주 바꾸기', cls: 'primary', val: () => ($('#modal [name="hd-new"]:checked') || {}).value }, { label: '그대로 두기', cls: 'ghost', val: null }]);
  if (!id) return '';
  const now = famOf(hid), O2 = now.find(p => p.rel === '세대주'), N = now.find(p => p.id === id); if (!O2 || O2.id !== O.id || !N || !headCan(hid).includes(N)) { toast('그 사이 이 가정이 바뀌었습니다. 정리 ▾ → "세대주 바꾸기"에서 다시 골라 주세요.', 'bad', 7000); return ''; }
  const bs = now.map(p => clone(p)), r = headSwap(hid, id); if (!r) return ''; const u = undoPush(`세대주 바꾸기 ${r.N.name}`, bs), ok = await commit();
  if (!ok) { const i = UNDO.indexOf(u); if (i >= 0) UNDO.splice(i, 1); return ''; }
  return `이제 ${r.N.name}님이 세대주입니다.${r.odd.length ? ` ${r.odd.map(p => p.name).join(' · ')}님의 관계는 비워 두었으니 적어 주세요(전의 관계는 기타 칸에 있습니다).` : ''}`;
}
const headGone = p => ME.all && !!p && p.rel === '세대주' && p.status === '소천' && headCan(p.hid).length > 0;
function splitPerson(mid, withIds) {
  const p = IDX.person.get(mid); if (!p) return null; const old = p.hid, o = IDX.house.get(old), h = H0(); loneInlaw(p, famOf(old).filter(q => q !== p && !(withIds || []).includes(q.id))); keepBoth(p, true);   // 분가해도 부모와의 선은 남긴다(세대주 + 지금 부모로 보이는 그 배우자)
  const others = (withIds || []).map(id => IDX.person.get(id)).filter(q => q && q.hid === old && q !== p), mateId = others.length ? kinGraph().mate.get(p.id) : '';
  h.address = o ? o.address : ''; DB.houses.push(h);
  p.hid = h.id; p.ord = 0; p.rel = '세대주'; if (o) o.updated = nowISO();
  others.forEach((q, i) => { const w = relWord(q.rel); q.hid = h.id; q.ord = i + 1; q.rel = q.id === mateId ? '배우자' : q.sex === '남' || /^(손자|외손자)$/.test(w) ? '아들' : q.sex === '여' || /^(손녀|외손녀)$/.test(w) ? '딸' : '자녀'; });   // 새 가정에서는 세대주 기준: 며느리 · 사위 → 배우자, 손주 → 아들 · 딸
  SPLIT_TOLD = []; if (mateId) [p, IDX.person.get(mateId)].forEach(q => { if (q && q.dept !== ADULT && q.status === '재적') { const from = q.dept; q.dept = ADULT; if (from) fitUnits(q, from); SPLIT_TOLD.push(q.name); } });   // 배우자가 확인된 두 분은 장년부로(청년부는 미혼만 — 17차 발견 464)
  reindex(); if (!famOf(old).length) DB.visits.forEach(v => { if (v.hid === old) v.hid = h.id; });
  commit(); return h.id;
}
function movePerson(mid, to, opt) {
  const p = IDX.person.get(mid); if (!p || p.hid === to) return; const old = p.hid, o = IDX.house.get(old), t = IDX.house.get(to);
  const G0 = kinGraph(), m0 = G0.mate.get(p.id), q0 = (m0 && IDX.person.get(m0)) || null, hadHead = famOf(old).some(x => x.rel === '세대주' && x !== p), lead0 = p.rel === '세대주' || REL_SPOUSE.includes(p.rel);
  if (p.rel === '세대주') { const q = q0; if (q && q.hid === old && REL_SPOUSE.includes(q.rel)) q.links = capLinks((q.links || []).filter(v => !v.startsWith('s~')).concat('s~' + p.id)); }   // 남는 배우자: 누구의 배우자인지 적어 둔다(뒤따라 옮길 때 쓴다)
  /* 배우자 쪽이 먼저 떠날 때도 누구의 배우자인지 그 카드에 적어 둔다 — 며느리부터 옮겨도 뒤따라 온 아들과 부부로 남게(17차 발견 458의 남은 순서) */
  if (REL_SPOUSE.includes(p.rel) && q0 && q0.hid === old) p.links = capLinks((p.links || []).filter(v => !v.startsWith('s~')).concat('s~' + q0.id));
  /* 부모(세대주 · 배우자)가 먼저 떠난다: 남는 자녀의 카드에 부모 카드를 이어 둔다 — 뒤에 따라 옮긴 자녀가 그 집 세대주의 자녀로 읽히지 않게(부모가 형제로, 조부모가 부모로 보이던 것 — 18차 발견 536) */
  if (lead0) (G0.kids.get(p.id) || []).forEach(id => { const k = IDX.person.get(id); if (!k || k.hid !== old || k.pa === p.id || k.ma === p.id) return; const s = normSex(p.sex), o = q0 ? normSex(q0.sex) : '', slot = s === '남' ? 'pa' : s === '여' ? 'ma' : o === '남' ? 'ma' : o === '여' ? 'pa' : ''; if (slot && !k[slot]) { k[slot] = p.id; k[slot + 'By'] = ''; } });
  /* 아들(딸)이 떠난다: 그 집에 짝을 모르는 며느리 · 사위가 남으면 "짝 미정"으로 — 남은 아들 한 사람의 배우자로 저절로 정해지지 않게. 분가와 같은 잣대(18차 발견 540) */
  if (isKid(p.rel)) loneInlaw(p, famOf(old).filter(q => q !== p));
  keepBoth(p); dropHouseNote(p); reindex();   // 어머니까지 — 딸이 먼저 떠나도 두 분과의 선이 남는다(18차 발견 536의 남은 부분)
  { const H = famOf(to).find(x => x.rel === '세대주'), sp = famOf(to).find(x => REL_SPOUSE.includes(x.rel)), t = H ? kinOf(H.id).find(x => x.p.id === p.id) : null, w = t && t.sure !== 'ask' ? t.term : '';   // 가족 관계가 아는 사이면 그 말로(분가를 되돌릴 때: 아들 · 며느리 · 손자 …)
    const nr = !w ? '' : t.kind === 'mate' ? '배우자' : /^(아들|딸|자녀|손자|손녀|손주|며느리|사위|장인|장모)$/.test(w) ? w : { 아버지: '부', 어머니: '모', 시아버지: '시부', 시어머니: '시모', 형: '형제', 오빠: '형제', 남동생: '형제', 형제: '형제', 누나: '자매', 언니: '자매', 여동생: '자매', 자매: '자매' }[w] || '';
    const mine = spId(p) && famOf(to).find(x => x.id === spId(p) && isKid(x.rel));   // 먼저 옮겨 간 배우자가 그 집의 아들 · 딸로 있다 → 며느리 · 사위
    if (mine) p.rel = (normSex(mine.sex) || kidSex(mine.rel)) === '여' ? '사위' : '며느리'; else if (nr && !(nr === '배우자' && sp)) p.rel = nr; else if ((p.rel === '세대주' && H) || (REL_SPOUSE.includes(p.rel) && (sp || H))) p.rel = '';
    else if (isKid(p.rel) && H && hadHead) p.rel = '';   // 옛집 세대주의 "아들 · 딸"이라는 말을 가족 관계를 모르는 새 집으로 가져가지 않는다 — 그 집 세대주의 자녀로 읽힌다(536). 세대주 없이 자녀만 있던 가정에서 온 분은 그대로(부모 집으로 들어가는 흔한 경우)
    /* 짝 미정이던 며느리 · 사위를 분가한 아들(딸)의 집으로 옮기면서 "배우자로"를 골랐다: 두 카드를 부부로 맞추고 짝 미정 표시를 지운다(18차 발견 539) */
    if (opt && opt.as === 'sp' && H && !sp) { p.rel = '배우자'; p.links = (p.links || []).filter(v => !v.startsWith('s~')); } else if (opt && opt.as === 'blank') p.rel = ''; }   // 세대주 · 배우자 자리는 그 가정에 이미 있는 분의 것 — 두 번째 배우자로 넣지 않는다(17차 발견 458)
  p.hid = to; p.ord = famOf(to).length; if (t) t.updated = nowISO(); if (o) o.updated = nowISO();
  reindex(); if (!famOf(old).length) { DB.visits.forEach(v => { if (v.hid === old) v.hid = to; }); if (o && t) homeInto(t, o, p); }
  return commit();
}
function deletePerson(mid) { const p = IDX.person.get(mid); if (!p) return; const h = IDX.house.get(p.hid); if (h) h.updated = nowISO(); DB.people = DB.people.filter(x => x.id !== mid); unlinkGone(new Set([mid])); return commit(); }
function deleteHouse(hid) { return deleteHouses([hid]); }
function afterStructure(hid, mid, msg) { S.hid = hid; S.mid = mid || null; if ($('#list-body')) renderList(); renderCard(); markList(); toast(msg); }

/* ---------- 관계 칸은 카드 주인 기준 ---------- */
/* 가족사항의 관계는 볼 때도 고칠 때도 **이 카드의 주인 기준**으로 보이고, 그렇게 적는다(2026-12-20 교역자: "수정을 누르면 부모가 배우자가 된다?" · "아버지로 바꿔 저장했더니 외조부모?").
   저장하는 값은 전처럼 세대주 기준 — 저장할 때 바꿔 넣는다(relPrep). 카드 아래 "세대주와의 관계" 칸(주인 자신의 관계)은 그대로 세대주 기준.
   mode: head = 주인이 세대주(적는 말이 곧 세대주 기준) · kid = 세대주의 아들 · 딸(부모 카드가 없는 "자녀만 있는 가정" 포함) · mate = 세대주의 배우자 · raw = 그 밖(전처럼 세대주 기준으로 적는다) */
function ownOf(d) {
  if (d.own) return d.own;
  const owner = d.fam.find(x => x.id === S.mid) || d.fam[0], sv = owner && IDX.person.get(owner.id), head = sv && famOf(sv.hid).find(q => q.rel === '세대주');
  const mode = !sv || sv.rel === '세대주' || (!sv.rel && !head) ? 'head' : isKid(sv.rel) ? 'kid' : REL_SPOUSE.includes(sv.rel) && head ? 'mate' : 'raw';
  const rel0 = {}; d.fam.forEach(p => { if (IDX.person.get(p.id)) rel0[p.id] = p.rel || ''; });
  return (d.own = { mode, terms: mode === 'kid' || mode === 'mate' || mode === 'raw' ? ownTerms(sv) : new Map(), rel0, touched: {}, typed: {}, undo: [] });
}
const own0Rel = (d, owner) => { const o = ownOf(d); return owner.id in o.rel0 ? o.rel0[owner.id] : owner.rel; };   // 이번에 고치기 전, 주인의 "세대주와의 관계"
const ownRel = d => { const m = ownOf(d).mode; return m === 'kid' || m === 'mate'; };
/* 고칠 때 관계 칸에 보이는 말: 손대지 않은 줄은 볼 때와 같은 말(주인 기준), 손댄 줄 · 새 줄은 적은 그대로 */
function relShow(d) { const o = ownOf(d), m = new Map(); if (ownRel(d) || o.mode === 'raw') o.terms.forEach((t, id) => { if (!o.touched[id]) m.set(id, t); }); return m; }   // 손자 · 며느리의 카드도 손대지 않은 줄은 볼 때와 같은 말로 — "수정"을 누르면 아버지 · 어머니가 아들 · 며느리로 바뀌던 것(17차 발견 456의 남은 부분)
const OWN_RE = { pa: /^(아버지|아빠|부친|부)$/, ma: /^(어머니|엄마|모친|모)$/, par: /^부모$/, bro: /^(형|오빠|남동생|형제)$/, sis: /^(누나|언니|여동생|자매)$/, sib: /^(동생|남매|형제자매)$/, sp: /^(배우자|남편|아내|처|부인)$/, gpa: /^(할아버지|조부|친할아버지)$/, gma: /^(할머니|조모|친할머니)$/, xpa: /^(외할아버지|외조부)$/, xma: /^(외할머니|외조모)$/, fil: /^(시아버지|시부|장인)$/, mil: /^(시어머니|시모|장모)$/ };
const OWN_UNC = { 삼촌: 'p남', 큰아버지: 'p남', 작은아버지: 'p남', 백부: 'p남', 숙부: 'p남', 고모: 'p여', 외삼촌: 'm남', 외숙부: 'm남', 이모: 'm여' };   // 부모의 형제자매: [아버지 쪽 p · 어머니 쪽 m][성별]
const RAW_DEP = /^(형|오빠|누나|언니|남동생|여동생|동생|형제|자매|남매|형제자매|손자|손녀|손주|외손자|외손녀|외손주|조카|처남|처형|처제|시누이|시숙|시동생|배우자의형제|배우자의자매)$/;   // 세대주의 형제자매 · 손주 · 조카 · 배우자의 형제자매로 적힌 분: 그 카드에 새로 적는 배우자 · 자녀는 그분의 가족
const OWN_UP = /^(아버지|아빠|부친|부|어머니|엄마|모친|모|부모|할아버지|조부|친할아버지|할머니|조모|친할머니|외할아버지|외조부|외할머니|외조모|시아버지|시부|장인|시어머니|시모|장모)$/;   // 윗대(부모 · 조부모 · 배우자의 부모)
const OWN_KID = ['아버지', '어머니', '형', '오빠', '누나', '언니', '남동생', '여동생', '배우자', '아들', '딸', '할아버지', '할머니', '외할아버지', '외할머니'], OWN_MATE = ['아들', '딸', '며느리', '사위', '손자', '손녀', '시아버지', '시어머니', '장인', '장모', '아버지', '어머니'];
/* 주인 기준으로 적은 관계를 세대주 기준으로 바꿔 넣는다. 돌려주는 것: 되돌리는 함수(저장을 그만두면 적은 말 그대로 돌려놓는다) · 맞지 않으면 false.
   kid: 아버지 · 어머니 → 세대주의 배우자(부모 카드가 없는 가정이면 세대주 · 배우자) + 빈 성별 채움 / 형 · 오빠 · 누나 · 언니 · 동생 → 아들 · 딸 /
        할아버지 · 할머니 · 외할아버지 · 외할머니 → 세대주의 부 · 모(또는 장인 · 장모 · 시부 · 시모) / 배우자 · 아들 · 딸 → 주인의 배우자 · 자녀(own.mine — 저장할 때 주인이 세대주가 된다)
   mate: 시아버지 · 시어머니 · 장인 · 장모 → 부 · 모 / 아버지 · 어머니(주인의 친부모) → 장인 · 장모(시부 · 시모) */
const bdOf = p => normDate(p.birth || '');
function relPrep(d) {
  const own = ownOf(d), owner = d.fam.find(x => x.id === S.mid) || d.fam[0], undo = own.undo = [], back = () => { undo.reverse().forEach(u => { if (typeof u === 'function') u(); else { u[0].rel = u[1]; u[0].sex = u[2]; } }); undo.length = 0; delete own.mine; };
  const word = v => relWord(v).replace(/\?+$/, ''), isNew = p => !IDX.person.get(p.id) || (d.adopted || []).includes(p.id);   // 새로 적은 줄 · 이번에 다른 가정에서 데려온 줄
  const rows = d.fam.filter(p => !p.shadow && p !== owner && !blankPerson(p)), isT = p => isNew(p) || !!own.touched[p.id];
  const set = (p, rel, sex) => { undo.push([p, p.rel, p.sex]); if (!(p.id in own.typed)) own.typed[p.id] = p.rel; p.rel = rel; if (sex && !normSex(p.sex)) p.sex = sex; };
  const bad = msg => { back(); toast(msg, 'bad', 8000); return false; };
  own.typed = {}; delete own.selfKid;
  /* 세대주 줄의 관계를 이 카드에서 고쳤다(2026-12-22 교역자: "왜 수정이 안 되는 사람도 있는거죠"): 적은 말은 주인이 보는 세대주이므로, 뒤집어 주인의 "세대주와의 관계"로 저장한다(남편의 카드에서 세대주를 "배우자"로 → 주인이 배우자) */
  if (own.mode === 'raw') { const H = rows.find(p => own.rel0[p.id] === '세대주' && own.touched[p.id]);
    if (H) { const w = word(H.rel), t0 = own.terms.get(H.id) || '', r0 = own.rel0[owner.id] || '', os = normSex(owner.sex), by = (m, f, u) => (os === '남' ? m : os === '여' ? f : u), typed = H.rel; undo.push(() => { H.rel = typed; own.touched[H.id] = true; }); H.rel = '세대주'; delete own.touched[H.id];
      if (w && w !== '세대주' && relBase(w) !== relBase(t0) && (owner.rel || '') === r0) {
        const hs = relSex(w), nr = isKid(w) ? by('부', '모', '') : OWN_RE.sp.test(w) || REL_SPOUSE.includes(w) ? '배우자' : OWN_RE.pa.test(w) || OWN_RE.ma.test(w) || OWN_RE.par.test(w) ? by('아들', '딸', '자녀') : OWN_RE.bro.test(w) || OWN_RE.sis.test(w) || OWN_RE.sib.test(w) ? by('형제', '자매', '') : /^(할아버지|할머니|조부|조모|친할아버지|친할머니)$/.test(w) ? by('손자', '손녀', '손주') : OWN_RE.xpa.test(w) || OWN_RE.xma.test(w) ? by('외손자', '외손녀', '외손주') : /^(시아버지|시어머니|시부|시모)$/.test(w) ? '며느리' : /^(장인|장모)$/.test(w) ? '사위' : /^며느리$/.test(w) ? by('시부', '시모', '') : /^사위$/.test(w) ? by('장인', '장모', '') : /^(손자|손녀|손주)$/.test(w) ? by('조부', '조모', '') : '';
        if (!nr) return bad(os ? `세대주 ${H.name}님의 관계 "${w}"은(는) 알아볼 수 없습니다 — 배우자 · 아들 · 딸 · 아버지 · 어머니 · 형 · 누나 · 동생처럼 적어 주세요.` : `${owner.name}님의 성별을 먼저 적어 주세요 — 세대주 ${H.name}님과의 관계를 정할 수 있습니다.`);
        if (hs && normSex(H.sex) && hs !== normSex(H.sex)) return bad(`${H.name}님 — 관계 "${w}"와 성별 "${normSex(H.sex)}"이 맞지 않습니다. 둘 중 하나를 고쳐 주세요.`);
        if (nr === '배우자') { const o = d.fam.find(q => q !== owner && q !== H && REL_SPOUSE.includes(own.rel0[q.id] || q.rel)); if (o) return bad(`${H.name}님의 배우자로 이미 ${o.name}님이 적혀 있습니다. 관계를 확인해 주세요.`); if (os && os === normSex(H.sex)) return bad(`${owner.name}님과 ${H.name}님의 성별이 같아 배우자로 적을 수 없습니다. 성별을 확인해 주세요.`);
          const y = [owner, H].find(q => tooYoung(q)); if (y) return bad(`${y.name}님은 만 18세가 되지 않아 배우자로 적을 수 없습니다. 관계나 생년월일을 확인해 주세요.`); }
        const up = /^(아들|딸|자녀)$/.test(nr) ? [H, owner] : /^(부|모)$/.test(nr) ? [owner, H] : null; if (up && gapOver15(bdOf(up[0]), bdOf(up[1]), up[0].lunar, up[1].lunar) === false) return bad(`${owner.name}님과 ${H.name}님은 나이 차이가 열다섯 살이 안 되어 부모 · 자녀로 적을 수 없습니다. 관계나 생년월일을 확인해 주세요.`);
        const m0 = own.mode, k0 = [owner, H].map(q => [q, q.pa, q.paBy, q.ma, q.maBy]); undo.push(() => { owner.rel = r0; own.mode = m0; own.rel0[owner.id] = r0; k0.forEach(([q, a, b, c, e]) => { q.pa = a; q.paBy = b; q.ma = c; q.maBy = e; }); });
        owner.rel = nr; own.rel0[owner.id] = nr; own.mode = nr === '배우자' ? 'mate' : isKid(nr) ? 'kid' : 'raw';
        [[owner, H], [H, owner]].forEach(([c, a]) => ['pa', 'ma'].forEach(k => { if (c[k] === a.id && !(up && up[1] === c)) { c[k] = ''; c[k + 'By'] = ''; } }));   // 부모 · 자녀가 아니라고 고쳤으면 두 분 사이의 부모 카드도 푼다
      } } }
  /* 본인의 관계가 비어 있는 아이의 카드에서 "아버지 · 어머니 · 언니"로 적었다: 그대로 저장하면 세대주의 아버지가 된다(2026-12-31 교역자: "아이 기준 아버지로 바꾸었을 가능성이 있는데, 그게 장년부 교적에 그대로 나타난 건가요?").
     세대주의 자녀인 것이 분명하면 본인의 관계를 아들 · 딸로 채우고 아이 기준으로 읽는다. 분명하지 않으면 본인의 관계부터 적게 한다 */
  if (own.mode === 'raw' && !own.rel0[owner.id] && (!owner.rel || isKid(owner.rel)) && (isSchool(owner) || (owner.birth && tooYoung(owner)))) {
    const H = d.fam.find(p => p !== owner && p.rel === '세대주'), tch = rows.filter(isT), is = (...ks) => p => ks.some(k => OWN_RE[k].test(word(p.rel))), up = tch.filter(p => p !== H && is('pa', 'ma', 'par')(p)), sb = tch.filter(is('bro', 'sis', 'sib')), g = (a, b) => gapOver15(bdOf(a), bdOf(b), a.lunar, b.lunar);
    if (H && (up.length || sb.length) && !tch.some(p => isKid(word(p.rel)) || is('sp')(p))) {
      const pair = p => g(p, H) === false && g(H, p) === false && !(normSex(p.sex) && normSex(p.sex) === normSex(H.sex)), kid = isKid(owner.rel) || sb.some(p => isKid(own.rel0[p.id] || '')) || (g(H, owner) === true && up.length > 0 && up.every(pair));
      if (kid) { const r0 = owner.rel, m0 = own.mode, k0 = own.rel0[owner.id]; undo.push(() => { owner.rel = r0; own.mode = m0; own.rel0[owner.id] = k0; }); const os = normSex(owner.sex); if (!isKid(owner.rel)) owner.rel = os === '남' ? '아들' : os === '여' ? '딸' : '자녀'; own.rel0[owner.id] = owner.rel; own.mode = 'kid'; }
      else if (up.length) return bad(`${owner.name}님의 "세대주와의 관계"를 먼저 적어 주세요(아들 · 딸 · 손자 · 손녀 …). 그래야 ${up[0].name}님의 관계를 정할 수 있습니다.`); } }
  /* 적은 관계 말과 성별 칸이 어긋난다(어머니 + 남, 언니 + 남): 어느 쪽이 맞는지 프로그램이 고르지 않는다(17차 발견 447) */
  for (const p of rows.filter(isT)) { const w = word(p.rel), ws = relSex(w), s = normSex(p.sex); if (ws && s && ws !== s) return bad(`${p.name}님 — 관계 "${w}"와 성별 "${s}"이 맞지 않습니다. 둘 중 하나를 고쳐 주세요.`); }
  /* 부서 계정: 부모 · 조부모는 어느 카드에서든 가족 줄에 새로 적지 않는다 — 세대주의 카드에서도(17차 발견 495). 그 부서 사람으로 등록되지 않게 */
  if (!ME.all && rows.filter(isNew).some(p => OWN_UP.test(word(p.rel)))) return bad('부모 · 조부모는 전체 계정에서 가족 줄에 적습니다. 지금은 기타 칸에 "부: 이름 / 모: 이름"으로 적어 두고, 전체 담당자에게 카드를 이어 달라고 요청해 주세요.');
  /* 새로 적은 줄의 빈 성별: 관계 말이 알려 주면 채운다(아들 · 딸 · 남편 · 아내 · 어머니 …). 세대주 카드의 "배우자"는 세대주의 반대 성별(17차 발견 451) */
  rows.filter(isNew).forEach(p => { const w = word(p.rel), hd0 = owner.rel && word(owner.rel) !== '세대주' ? rows.find(q => word(q.rel) === '세대주') : owner, os = hd0 ? normSex(hd0.sex) : '', s = relSex(w) || (own.mode === 'head' && REL_SPOUSE.includes(w) ? (os === '남' ? '여' : os === '여' ? '남' : '') : ''); if (s && !normSex(p.sex)) { const s0 = p.sex; undo.push(() => { p.sex = s0; }); p.sex = s; } });
  /* 부서 계정: 세대주의 카드에 배우자 · 자녀를 새로 적으면 그분만 장년부로 넘어가고 적은 분은 그 부서 사람으로 남는다 → 저장하지 않고 누구에게 무엇을 부탁할지 알린다(17차 발견 494 · 497) */
  if (!ME.all) { const noHead = own.mode === 'raw' && !d.fam.some(p => p.rel === '세대주' && p !== owner && IDX.person.get(p.id)), isSp = p => OWN_RE.sp.test(word(p.rel)) || REL_SPOUSE.includes(word(p.rel));   // 관계가 빈 주인 · 세대주가 없는 가정에서도 같은 잣대(18차 발견 527)
    const was = p => { const t = own.terms.get(p.id), r = own.rel0[p.id] || ''; return [t || '', r]; }, turned = p => !isNew(p) && own.touched[p.id] && ((isSp(p) && !was(p).some(v => OWN_RE.sp.test(word(v)))) || ((own.mode !== 'mate') && isKid(word(p.rel)) && !was(p).some(v => isKid(word(v)))));   // 이미 있던 줄을 배우자 · 자녀로 바꿔 적어도 같다(19차 발견 577)
    const x = rows.find(p => (isNew(p) && (isSp(p) || ((own.mode === 'head' || noHead) && isKid(word(p.rel))))) || turned(p)); if (x) return bad(`저장 전입니다 — 배우자 · 자녀 등록(혼인 · 분가)은 전체 계정에서 합니다. 전체 담당자에게 "${owner.name} 카드에 ${isSp(x) ? '배우자' : '자녀'} ${x.name} 등록"을 요청해 주세요.${isSp(x) ? '' : ' 형제자매이면 관계를 형 · 누나 · 동생으로 적어 주세요.'}`); }
  /* 이미 있던 줄을 이번에 배우자 · 자녀로 고쳐 적었다(전에는 아니었다) — 새 줄과 같은 잣대로 본다(20차 발견 638 · 652) */
  const isSpW = v => OWN_RE.sp.test(word(v)) || REL_SPOUSE.includes(word(v)), turnedP = p => !isNew(p) && !!own.touched[p.id] && [isSpW, v => isKid(word(v))].some(t => t(p.rel) && ![own.terms.get(p.id) || '', own.rel0[p.id] || ''].some(t)), isN = p => isNew(p) || turnedP(p);
  /* 새 카드의 주인을 딸 · 손녀 · 조카로 적었고 세대주 줄이 없다: 첫 저장부터 이미 있는 1인 카드와 똑같이 주인 기준으로 읽는다 — 배우자 · 자녀 · 형제자매 모두(20차 발견 637 · 21차 687) */
  const newOwn = own.mode === 'head' && !IDX.person.get(owner.id) && !!owner.rel && word(owner.rel) !== '세대주' && rows.some(isN), hdRow = rows.find(p => word(p.rel) === '세대주' && !IDX.person.get(p.id)) || null;
  if (newOwn) { const w = word(owner.rel), m = isKid(w) ? 'kid' : RAW_DEP.test(w) || /^(며느리|사위)$/.test(w) ? 'raw' : ''; if (m) { const r0 = own.rel0[owner.id]; own.mode = m; own.rel0[owner.id] = owner.rel; undo.push(() => { own.mode = 'head'; if (r0 == null) delete own.rel0[owner.id]; else own.rel0[owner.id] = r0; }); } }
  const young = (q = owner) => { const owner = q, b = normDate(owner.birth || ''), m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(b), a = m && m[3] ? ageOf(b) : '';
    if (!m || (m[3] && a === '')) return !!owner.dept && owner.dept !== ADULT && owner.dept !== '청년부'; if (m[3]) return a < 18;
    const t = today(), y18 = +m[1] + 18, lo = `${y18}-${m[2] || '01'}-01`, hi = `${y18}-${m[2] || '12'}-31`; return t >= hi ? false : t < lo ? true : null; };   // null = 적힌 것만으로는 만 18세가 되었는지 알 수 없다(2008 · 2008-12 — 18차 발견 525)
  /* 세대주 줄까지 한 번에 처음 적는 카드: "세대주 · 배우자 · 아들"처럼 세대주 기준으로 적은 말과 "여동생 · 시어머니"처럼 주인 기준으로 적은 말이 섞인다.
     말과 나이로 주인의 가족이 분명한 줄만 주인 기준으로 읽고, 나머지(asIs)는 전처럼 적은 그대로 둔다(18차 521 · 22차 발견 719) */
  const bd = p => normDate(p.birth || ''), older = (p, q) => gapOver15(bd(p), bd(q), p.lunar, q.lunar), asIs = new Set(), oddSelf = new Set();
  if (hdRow && ((newOwn && own.mode !== 'head') || own.mode === 'raw')) { const yg = young() !== false, hs = normSex(hdRow.sex);
    const il = /^(며느리|사위)$/.test(word(owner.rel)), osx = normSex(owner.sex) || (/^(며느리|딸|손녀|외손녀)$/.test(word(owner.rel)) ? '여' : /^(사위|아들|손자|외손자)$/.test(word(owner.rel)) ? '남' : ''), selfSp = (p, w, ps) => !yg && !(ps && osx && ps === osx) /* 며느리 카드의 "처 · 아내"는 며느리의 배우자가 아니다(24차 발견 752) */ && older(p, owner) !== true && (older(p, owner) === false || (!!ps && !!hs && ps === hs) || !/^배우자$/.test(w));   // "남편 · 아내"는 생년월일이 없어도 주인의 배우자(23차 발견 739)
    const newR = rows.filter(p => p !== hdRow && isN(p)), sps = newR.filter(p => isSpW(p.rel)), wS = p => normSex(p.sex) || relSex(word(p.rel)), headPat = sps.some(p => !selfSp(p, word(p.rel), wS(p))) && !sps.some(p => selfSp(p, word(p.rel), wS(p)));   // "세대주 · 배우자(· 아들)"로 적은 카드 = 세대주 기준(23차 발견 744)
    /* 배우자로 받을 수 없는 어린 주인: 그 줄을 세대주의 배우자로 돌리지 않고 멈춘다(752) */
    { const x = yg && il ? sps.find(p => older(p, owner) !== true && !(wS(p) && osx && wS(p) === osx)) : null;   /* 어른 쪽 생년월일이 비어 있어도(25차 발견 763) */ if (x) return bad(young() === null ? `${owner.name}님의 생년월일을 일까지 적어 주세요 — 만 18세가 되었는지 알아야 배우자 · 자녀를 적을 수 있습니다.` : `${owner.name}님은 만 18세가 되지 않아 배우자를 적을 수 없습니다. ${x.name}님의 관계를 확인해 주세요 — 세대주의 배우자이면 ${x.name}님의 생년월일도 적어 주세요.`); }
    rows.forEach(p => { const w = word(p.rel), ps = wS(p); if (p === hdRow || !isN(p)) { asIs.add(p); return; }
      const g = older(owner, p), self = /^(형|오빠|누나|언니|남동생|여동생|동생)$/.test(w) ? older(p, owner) !== true
        : isKid(w) ? !yg && g !== false && (il ? g === true || !headPat : !headPat)   /* 생년월일이 비었다는 것은 세대주 기준이라는 근거가 아니다 — 주인의 자녀로 읽고, 갈리면 짝을 정하지 않는다(739) */
        : isSpW(w) ? selfSp(p, w, ps) : /^(아버지|아빠|부친|어머니|엄마|모친)$/.test(w) ? older(p, hdRow) !== true : own.mode === 'kid' ? OWN_UP.test(w) && !/^[부모]$/.test(w) || !!OWN_UNC[w] : !/^(부|모|형제|자매|남매|형제자매|세대주)$/.test(w) && !isKid(w) && !REL_SPOUSE.includes(w);
      if (!self) { asIs.add(p); if (il && isKid(w) && (g == null || (ps || '') !== osx)) oddSelf.add(p); /* 생년월일이 적혀 있어도 짝으로 단정하지 않는다(25차 발견 762) */ } }); }
  /* 세대주(혼자인 새 카드 포함)로 적은 어린 주인에게 배우자 · 자녀를 적는 것도 막는다(19차 발견 593) */
  /* 관계를 비운 주인(세대주 없음)에게 오빠 · 동생을 적었다: 직접 적은 형제자매라는 근거를 남긴다(594의 남은 부분) */
  if (own.mode === 'head' && !owner.rel && !rows.some(p => word(p.rel) === '세대주')) rows.filter(isNew).filter(p => { const w = word(p.rel); return OWN_RE.bro.test(w) || OWN_RE.sis.test(w) || OWN_RE.sib.test(w); }).forEach(p => { const l0 = p.links; undo.push(() => { p.links = l0; }); p.links = capLinks((p.links || []).filter(v => !v.startsWith('sb~')).concat('sb~' + owner.id)); });
  /* 세대주의 카드에서 손자 · 손녀로 적힌 분을 아들 · 딸로 바로잡으면, 같은 집의 아들 · 며느리를 부모로 이어 둔 것도 함께 푼다(22차 발견 717) */
  if (own.mode === 'head') rows.filter(p => turnedP(p) && isKid(word(p.rel)) && GKID.test(own.rel0[p.id] || '')).forEach(p => ['pa', 'ma'].forEach(k => { const q = p[k] && d.fam.find(x => x.id === p[k]); if (!q || q === owner || !(isKid(q.rel) || /^(며느리|사위)$/.test(q.rel || ''))) return; const o0 = [p[k], p[k + 'By']]; undo.push(() => { p[k] = o0[0]; p[k + 'By'] = o0[1]; }); p[k] = ''; p[k + 'By'] = ''; }));
  if (own.mode === 'head') { const kd = !owner.rel || owner.rel === '세대주' ? rows.filter(isN).find(p => isSpW(p.rel) && young(p) === true) : null; if (kd) return bad(`${kd.name}님은 만 18세가 되지 않아 배우자로 적을 수 없습니다. ${kd.name}님의 관계나 생년월일을 확인해 주세요.`);
    const f0 = !owner.rel || owner.rel === '세대주' ? rows.filter(isN).find(p => OWN_RE.sp.test(word(p.rel)) || isKid(word(p.rel))) : null;
    if (f0) { const y = young(); if (y === null) return bad(`${owner.name}님의 생년월일을 일까지 적어 주세요 — 만 18세가 되었는지 알아야 배우자 · 자녀를 적을 수 있습니다.`); if (y) return bad(`${owner.name}님은 ${owner.birth ? '만 18세가 되지 않아' : `소속이 ${owner.dept}이고 생년월일이 없어`} 배우자 · 자녀를 적을 수 없습니다. ${f0.name}님의 관계를 확인해 주세요 — 부모이면 "아버지" · "어머니", 형제자매이면 "오빠 · 동생"으로 적습니다.`); }
    return back; }
  /* 주인 자신의 "세대주와의 관계"를 다른 자리로 고쳤으면(자녀 → 세대주 …) 바꾸지 않는다(적은 그대로). 아들 → 자녀처럼 같은 자리 안에서 고친 것은 그대로 주인 기준(17차 발견 441) */
  const seat = r => { const w = word(r); return /^(형|오빠|누나|언니|남동생|여동생|동생|형제|자매|남매|형제자매)$/.test(w) ? '형제' : /^외?(손자|손녀|손주)$/.test(w) ? '손주' : relBase(w); };   // 동생 → 여동생처럼 같은 자리 안에서 고친 것은 주인 기준 그대로(19차 발견 592)
  const moved = own.mode === 'kid' ? !isKid(owner.rel) : own.mode === 'mate' ? !REL_SPOUSE.includes(owner.rel) : seat(owner.rel) !== seat(own.rel0[owner.id]);
  /* 본인의 관계를 다른 자리로 고치면서(딸 → 동생 · 세대주) 새 배우자 · 자녀를 함께 적었다: 어린 주인은 막고(전에는 이 길로 나이 확인을 건너뛰었다), 세대주로 고친 것이 아니면 누구의 가족인지 가릴 수 없으니 나눠 저장하게 한다(18차 발견 526) */
  if (moved) { const fx = own.mode === 'raw' && !own.rel0[owner.id] ? [] : rows.filter(isN).filter(p => isSpW(p.rel) || isKid(word(p.rel)));   // 이미 있던 줄을 배우자 · 자녀로 고친 것도(21차 발견 690)
    if (fx.length) { const y = young(); if (y === null) return bad(`${owner.name}님의 생년월일을 일까지 적어 주세요 — 만 18세가 되었는지 알아야 배우자 · 자녀를 적을 수 있습니다.`); if (y) return bad(`${owner.name}님은 ${owner.birth ? '만 18세가 되지 않아' : `소속이 ${owner.dept}이고 생년월일이 없어`} 배우자 · 자녀를 적을 수 없습니다. ${fx[0].name}님의 관계를 확인해 주세요.`);
      if (owner.rel !== '세대주') return bad(`본인의 "세대주와의 관계"와 새 배우자 · 자녀 줄을 한 번에 고치면 ${fx[0].name}님이 누구의 가족인지 가릴 수 없습니다 — 관계를 먼저 저장한 뒤 가족 줄을 적어 주세요.`); }
    return back; }
  const mineOK = mine => {   // 주인의 배우자 · 자녀로 적은 줄: 한 분의 배우자 · 어린 주인은 막는다 · 배우자의 성별은 말(남편 · 아내)이나 주인의 반대로 채운다(17차 발견 451)
    if (mine.sp.length > 1) return bad('배우자는 한 분만 적을 수 있습니다.');
    { const kd = mine.sp.find(p => young(p) === true); if (kd) return bad(`${kd.name}님은 만 18세가 되지 않아 배우자로 적을 수 없습니다. ${kd.name}님의 관계나 생년월일을 확인해 주세요.`); }
    { const kb = mine.kids.find(p => gapOver15(normDate(owner.birth || ''), normDate(p.birth || ''), owner.lunar, p.lunar) === false); if (kb) return bad(`${kb.name}님과 ${owner.name}님은 나이 차이가 열다섯 살이 안 됩니다 — 형제자매이면 "오빠 · 누나 · 동생"으로, 자녀가 맞으면 생년월일을 확인해 주세요.`); }
    if (mine.sp.length || mine.kids.length) { const y = young(), first = (mine.sp[0] || mine.kids[0]).name;
      if (y === null) return bad(`${owner.name}님의 생년월일을 일까지 적어 주세요 — 만 18세가 되었는지 알아야 배우자 · 자녀를 적을 수 있습니다.`);
      if (y) return bad(own.mode === 'kid' ? `관계는 ${owner.name}님 기준으로 적습니다 — ${first}님이 부모이면 "아버지" · "어머니", 형제자매이면 "형 · 오빠 · 누나 · 언니 · 동생"으로 적어 주세요.` : `${owner.name}님은 ${owner.birth ? '만 18세가 되지 않아' : `소속이 ${owner.dept}이고 생년월일이 없어`} 배우자 · 자녀를 적을 수 없습니다. ${first}님의 관계를 확인해 주세요.`); }
    mine.sp.forEach(p => { if (!(p.id in own.typed)) own.typed[p.id] = p.rel; const s = relSex(word(p.rel)) || (normSex(owner.sex) === '남' ? '여' : normSex(owner.sex) === '여' ? '남' : ''); if (s && !normSex(p.sex)) { const s0 = p.sex; undo.push(() => { p.sex = s0; }); p.sex = s; } });
    if (mine.sp.length || mine.kids.length) own.mine = mine;
    return true;
  };
  if (own.mode === 'raw') {
    /* 세대주의 형제자매 · 손주 · 며느리 · 사위 · 부모의 카드: 이미 있는 줄은 보이는 그대로(세대주 기준)이고, **새로 적는 줄**은 이 카드의 주인 기준으로 읽는다(17차 발견 456).
       형제자매 · 손주 · 조카: 배우자 · 아들 · 딸 → 주인의 가족(저장할 때 분가) / 며느리 · 사위: 아들 · 딸 → 세대주의 손자 · 손녀(+ 부모 카드) / 부 · 모: 배우자 → 모 · 부. 그 밖의 말은 세대주 카드에서 적는다 */
    const turned = new Set(rows.filter(turnedP)), same = new Set();
    rows.filter(p => !isNew(p) && own.touched[p.id]).forEach(p => { const t = own.terms.get(p.id); if (t != null && own.rel0[p.id] != null && relBase(p.rel) === relBase(t)) { same.add(p); set(p, own.rel0[p.id]); } });   // 보이던 말(주인 기준)을 그대로 둔 줄은 저장된 값 그대로
    const w0 = word(owner.rel), inlaw = /^(며느리|사위)$/.test(w0), wifeIn = w0 === '며느리', dep = RAW_DEP.test(w0), gk = /^(외?)(손자|손녀|손주)$/.exec(w0);
    const SIL = wifeIn ? /^(시누이|시숙|시동생|배우자의(형|오빠|누나|언니|남동생|여동생|동생|형제|자매))$/ : /^(처남|처형|처제|배우자의(형|오빠|누나|언니|남동생|여동생|동생|형제|자매))$/;   // 며느리(사위)가 적은 시누이 · 시동생(처남 · 처제) = 세대주의 자녀(22차 발견 718)
    let head = d.fam.find(p => p.rel === '세대주' && p !== owner); const saved = !!head && !!IDX.person.get(head.id);
    /* 이미 있던 줄의 관계를 이번에 주인이 부르는 말로 고쳐 적었다(보이던 말을 그대로 둔 줄 · 세대주 기준의 말 "부 · 모"를 그대로 다시 적은 줄은 빼고) */
    const OWNW = /^(아버지|아빠|부친|부|어머니|엄마|모친|모|형|오빠|누나|언니|남동생|여동생|동생)$/, chg = p => !isNew(p) && !!own.touched[p.id] && !same.has(p) && !(/^[부모]$/.test(word(p.rel)) && word(p.rel) === own.rel0[p.id]), lost = p => saved && chg(p) && (inlaw || w0 === '조카') && OWNW.test(word(p.rel));
    let N = rows.filter(p => isNew(p) || lost(p) || (gk && saved && chg(p) && (OWNW.test(word(p.rel)) || !!OWN_UNC[word(p.rel)] || OWN_RE.gpa.test(word(p.rel)) || OWN_RE.gma.test(word(p.rel)) || OWN_RE.xpa.test(word(p.rel)) || OWN_RE.xma.test(word(p.rel)))) || (turned.has(p) && (inlaw || dep)) || (inlaw && !!own.touched[p.id] && SIL.test(word(p.rel)))).filter(p => word(p.rel) && !asIs.has(p));   // 며느리의 카드에서 이미 있던 줄을 아들로 고쳐도 며느리의 아들(21차 발견 688)
    const lk = (p, v, re) => { const l0 = p.links; undo.push(() => { p.links = l0; }); p.links = capLinks((p.links || []).filter(x => !re.test(x)).concat(v)); }, par = (p, k, id) => { const v0 = [p[k], p[k + 'By']]; undo.push(() => { p[k] = v0[0]; p[k + 'By'] = v0[1]; }); if (!p[k]) p[k] = id; };
    /* 세대주가 없는 카드에 시어머니(장모 · 할머니)를 적었다: 며느리 · 손녀라는 말의 기준이 되는 그분이 세대주다(22차 발견 719) */
    { const U = inlaw ? (wifeIn ? [OWN_RE.fil, OWN_RE.mil] : [/^장인$/, /^장모$/]) : gk ? (gk[1] ? [OWN_RE.xpa, OWN_RE.xma] : [OWN_RE.gpa, OWN_RE.gma]) : [];
      if (!saved) U.forEach((re, i) => N.filter(p => re.test(word(p.rel))).forEach(p => { const s = i ? '여' : '남'; if (!head) { set(p, '세대주', s); head = p; } else if (normSex(head.sex) !== s && !rows.some(q => q !== p && REL_SPOUSE.includes(q.rel) && !N.includes(q))) set(p, '배우자', s); else return; N = N.filter(q => q !== p); })); }
    if (inlaw) {
      const hb = N.find(p => isSpW(p.rel)); let m = IDX.person.get(owner.id) ? kinGraph().mate.get(owner.id) : ''; if (m && !IDX.person.get(m)) m = '';
      if (hb && !saved && !m) { { const y = young(); if (y === null) return bad(`${owner.name}님의 생년월일을 일까지 적어 주세요 — 만 18세가 되었는지 알아야 배우자 · 자녀를 적을 수 있습니다.`); if (y) return bad(`${owner.name}님은 ${owner.birth ? '만 18세가 되지 않아' : `소속이 ${owner.dept}이고 생년월일이 없어`} 배우자를 적을 수 없습니다. ${hb.name}님의 관계를 확인해 주세요.`); } if (young(hb) === true) return bad(`${hb.name}님은 만 18세가 되지 않아 배우자로 적을 수 없습니다. ${hb.name}님의 관계나 생년월일을 확인해 주세요.`); set(hb, wifeIn ? '아들' : '딸', wifeIn ? '남' : '여'); lk(owner, 's~' + hb.id, /^s~/); m = hb.id; N = N.filter(q => q !== hb); }
      /* 시누이 · 시동생(처제 · 처남)이라고 적은 분은 주인의 배우자가 아니다 — 세대주의 자녀가 그분 하나뿐이어도 짝으로 보지 않게 적어 둔다(23차 발견 738) */
      { const sl = N.filter(p => SIL.test(word(p.rel))).map(p => p.id); if (sl.length) { if (sl.includes(m)) m = ''; lk(owner, sl.filter(id => !(owner.links || []).includes('n~' + id)).map(id => 'n~' + id), /^$/); lk(owner, m ? 's~' + m : 's~?', /^s~/); } }
      { const ch = new Set(rows.filter(p => !isNew(p) && own.touched[p.id] && !SIL.test(word(own.typed[p.id] || p.rel)) && relBase(own.typed[p.id] || p.rel) !== relBase(own.terms.get(p.id) || '')).map(p => 'n~' + p.id)); if ((owner.links || []).some(v => ch.has(v))) { const l0 = owner.links; undo.push(() => { owner.links = l0; }); owner.links = l0.filter(v => !ch.has(v)); } }   // 관계를 바꾼 분만 표시를 푼다(25차 발견 764)
      if (oddSelf.size && !m && !(owner.links || []).some(v => v.startsWith('s~'))) lk(owner, 's~?', /^s~/);
      const mk = N.filter(p => isKid(word(p.rel))); if (mk.length) { const y = young(); if (y === null) return bad(`${owner.name}님의 생년월일을 일까지 적어 주세요 — 만 18세가 되었는지 알아야 배우자 · 자녀를 적을 수 있습니다.`); }
      for (const p of N) { const w = word(p.rel), s = relSex(w) || normSex(p.sex);
        if (isKid(w)) { const mr = m && (IDX.person.get(m) || rows.find(q => q.id === m));
          if (older(owner, p) === false || (mr && older(mr, p) === false)) return bad(`${p.name}님과 ${(older(owner, p) === false ? owner : mr).name}님은 나이 차이가 열다섯 살이 안 됩니다 — 이 카드의 "아들 · 딸"은 ${owner.name}님의 자녀입니다. 세대주의 자녀이면 "${wifeIn ? '시누이 · 시동생' : '처제 · 처남'}"(으)로 적거나 세대주 카드에서 고쳐 주세요.`);
          set(p, s === '남' ? '손자' : s === '여' ? '손녀' : '손주', s); const k = normSex(owner.sex) === '남' || !wifeIn ? 'pa' : 'ma'; par(p, k, owner.id); if (m) par(p, k === 'pa' ? 'ma' : 'pa', m); if (turned.has(p) || (hdRow && older(owner, p) == null)) own.selfKid = (own.selfKid || []).concat(p.name); }   // 손주의 부모는 카드에 이어 둔 것만 믿는다 → 주인과 그 배우자를 부모 카드로
        else if (SIL.test(w)) { const r0 = own.rel0[p.id], s2 = /^(시누이|처형|처제)$/.test(w) ? '여' : /^(시숙|시동생|처남)$/.test(w) ? '남' : relSex(w.replace(/^배우자의/, '')) || normSex(p.sex); set(p, r0 && isKid(r0) ? r0 : s2 === '남' ? '아들' : s2 === '여' ? '딸' : '자녀', s2); }
        else if (saved && (isNew(p) || turned.has(p) || lost(p))) return bad(`${p.name}님의 관계 "${w}"은(는) ${owner.name}님 카드에서 정할 수 없습니다 — 세대주 ${head.name}님 카드에서 적어 주세요.`); }
      return back; }
    /* 손자 · 손녀의 카드(세대주 = 조부모): 아버지 · 어머니 · 형제 · 삼촌 · 고모도 새 줄이든 있던 줄이든 주인이 부르는 말이다(2026-12-30 교역자: "교육부 카드(손자 명의)에서 어머니로 바꾸니까 증조할머니가 됐습니다").
       어머니 → 그 집의 며느리(외손이면 딸) + 부모 카드. 이미 딸 · 며느리로 적혀 있던 분은 그 자리 그대로 두고 부모 카드만 잇는다 */
    if (gk && saved) { const X = !!gk[1], rest = [], put = (p, k, id) => { const v0 = [p[k], p[k + 'By']]; undo.push(() => { p[k] = v0[0]; p[k + 'By'] = v0[1]; }); p[k] = id; p[k + 'By'] = ''; }, live = id => rows.find(q => q.id === id) || IDX.person.get(id) || null, no = (p, w) => bad(`${p.name}님의 관계 "${w}"은(는) ${owner.name}님 카드에서 정할 수 없습니다 — 세대주 ${head.name}님 카드에서 적어 주세요.`);
      const ord = p => (OWN_RE.pa.test(word(p.rel)) ? 0 : OWN_RE.ma.test(word(p.rel)) ? 1 : 2);
      for (const p of N.slice().sort((a, b) => ord(a) - ord(b))) { const w = word(p.rel), r0 = isNew(p) ? '' : own.rel0[p.id] || '', k = OWN_RE.pa.test(w) ? 'pa' : OWN_RE.ma.test(w) ? 'ma' : '', sibling = OWN_RE.bro.test(w) || OWN_RE.sis.test(w) || OWN_RE.sib.test(w), up = OWN_RE.gpa.test(w) || OWN_RE.gma.test(w) ? 'p' : OWN_RE.xpa.test(w) || OWN_RE.xma.test(w) ? 'm' : '', un = OWN_UNC[w];
        if (!k && !sibling && !up && !un) { rest.push(p); continue; }
        if (!k) ['pa', 'ma'].forEach(z => { if (owner[z] === p.id) put(owner, z, ''); });   // 부모로 이어 두었던 분을 다른 관계로 바로잡았다
        if (k) { const lab = k === 'pa' ? '아버지' : '어머니', q = owner[k] && owner[k] !== p.id ? live(owner[k]) : null;
          if (q) return bad(`${owner.name}님의 ${lab}로 이미 ${q.name}님이 이어져 있습니다. ${p.name}님의 관계를 확인해 주세요.`);
          if (older(p, owner) === false) return bad(`${p.name}님과 ${owner.name}님은 나이 차이가 열다섯 살이 안 되어 ${lab}로 적을 수 없습니다. 관계나 생년월일을 확인해 주세요.`);
          if (older(p, head) === true) return bad(`${p.name}님은 세대주 ${head.name}님보다 열다섯 살 이상 많아 ${owner.name}님의 ${lab}로 적을 수 없습니다. 관계나 생년월일을 확인해 주세요.`);
          const to = isKid(r0) || r0 === (k === 'pa' ? '사위' : '며느리') ? r0 : k === 'pa' ? (X ? '사위' : '아들') : X ? '딸' : '며느리';
          if (isKid(to) && older(head, p) === false) return bad(`${p.name}님과 세대주 ${head.name}님은 나이 차이가 열다섯 살이 안 됩니다. ${p.name}님의 관계나 생년월일을 확인해 주세요.`);
          set(p, to, k === 'pa' ? '남' : '여'); put(owner, k, p.id); if (kinLinkBad(owner, k, p)) set(owner, kinLinkBad(owner, k, p));
          const o = live(owner[k === 'pa' ? 'ma' : 'pa']); if (o && o.hid === p.hid) { const il = [p, o].find(z => /^(며느리|사위)$/.test(z.rel || '')), kd = [p, o].find(z => isKid(z.rel || '')); if (il && kd && rows.includes(il)) lk(il, 's~' + kd.id, /^s~/); } }
        else if (sibling) { const s = relSex(w) || normSex(p.sex), dif = ['pa', 'ma'].find(z => owner[z] && p[z] && owner[z] !== p[z]); if (dif) return bad(`${p.name}님과 ${owner.name}님은 ${dif === 'pa' ? '아버지' : '어머니'}가 다르게 이어져 있습니다. ${p.name}님의 카드에서 부모를 먼저 확인해 주세요.`);
          set(p, /^외?(손자|손녀|손주)$/.test(r0) ? r0 : gk[1] + (s === '남' ? '손자' : s === '여' ? '손녀' : '손주'), s); ['pa', 'ma'].forEach(z => { if (owner[z] && !p[z]) put(p, z, owner[z]); }); lk(p, 'sb~' + owner.id, /^sb~/); }
        else if (up) { const s = relSex(w); if ((up === 'm') !== X || !s || normSex(head.sex) === s || rows.some(q => q !== p && REL_SPOUSE.includes(q.rel))) return no(p, w); set(p, '배우자', s); }
        else { if (!isKid(r0) && (un[0] === 'm') !== X) return no(p, w); set(p, isKid(r0) ? r0 : un[1] === '남' ? '아들' : '딸', un[1]); } }
      N = rest; }
    /* 세대주가 없는 가정(손녀 혼자 · 동생 혼자 있는 카드)이나 세대주를 이번에 처음 적는 카드: 새 배우자 · 자녀는 주인의 가족이고 나이도 본다. 오빠 · 동생으로 적은 분은 주인의 형제자매라는 근거(sb~)를 남긴다(19차 발견 594) */
    if (N.length && !saved && dep) { const mine = { sp: [], kids: [] }, fa = gk && head ? N.find(p => OWN_RE.pa.test(word(p.rel))) : null;
      for (const p of N) { const w = word(p.rel), s = relSex(w) || normSex(p.sex); if (isSpW(w)) mine.sp.push(p); else if (isKid(w)) mine.kids.push(p);
        else if (OWN_RE.bro.test(w) || OWN_RE.sis.test(w) || OWN_RE.sib.test(w)) { set(p, gk ? gk[1] + (s === '남' ? '손자' : s === '여' ? '손녀' : '손주') : w0 === '조카' ? '조카' : /^(처남|처형|처제|시누이|시숙|시동생|배우자의형제|배우자의자매)$/.test(w0) && s ? (s === '남' ? '배우자의 형제' : '배우자의 자매') : s === '남' ? '형제' : s === '여' ? '자매' : w, s); lk(p, 'sb~' + owner.id, /^sb~/); }
        else if (gk && head && p === fa) { set(p, gk[1] ? '사위' : '아들', '남'); par(owner, 'pa', p.id); }   // 손녀의 아버지 = 그 집의 아들
        else if (gk && head && OWN_RE.ma.test(w)) { set(p, gk[1] ? '딸' : '며느리', '여'); par(owner, 'ma', p.id); if (fa) lk(gk[1] ? fa : p, 's~' + (gk[1] ? p : fa).id, /^s~/); }
        else if (gk && head && OWN_UNC[w] && (OWN_UNC[w][0] === 'm') === !!gk[1]) set(p, OWN_UNC[w][1] === '남' ? '아들' : '딸', OWN_UNC[w][1]); }   // 손녀의 고모 · 삼촌(외손녀의 이모 · 외삼촌) = 그 집의 딸 · 아들
      return mineOK(mine) ? back : false; }
    if (!N.length || !saved) return back;   // 세대주 줄이 이번에 처음 적히는 그 밖의 가정: 볼 기준이 아직 없다 → 적은 말 그대로 세대주 기준으로 받는다(18차 발견 521)
    const pair = { 부: '모', 모: '부', 아버지: '어머니', 어머니: '아버지', 장인: '장모', 장모: '장인', 시부: '시모', 시모: '시부' }[w0], mine = { sp: [], kids: [] }, sib = /^(형|오빠|누나|언니|남동생|여동생|동생|형제|자매|남매|형제자매)$/.test(w0);
    if (!dep && !pair) return back;   // 그 밖의 관계(친척 · 동거인 …)로 적힌 분의 카드: 전처럼 적은 그대로(세대주 기준)
    for (const p of N) { const w = word(p.rel);
      if (dep && OWN_RE.sp.test(w)) mine.sp.push(p); else if (dep && isKid(w)) mine.kids.push(p);
      else if (sib && OWN_RE.pa.test(w)) set(p, '부', '남'); else if (sib && OWN_RE.ma.test(w)) set(p, '모', '여');   // 세대주의 형제자매가 적은 아버지 · 어머니 = 세대주의 부 · 모
      else if (pair && OWN_RE.sp.test(w)) set(p, pair, relSex(pair));
      else return bad(`${p.name}님의 관계 "${w}"은(는) ${owner.name}님 카드에서 정할 수 없습니다 — 세대주 ${head.name}님 카드에서 적어 주세요.`); }
    return mineOK(mine) ? back : false;
  }
  /* 보이던 말을 그대로 둔(다시 적은) 줄은 바뀐 것이 없다 → 저장된 값 그대로 */
  const T = rows.filter(isT).filter(p => !asIs.has(p) && word(p.rel) !== '세대주').filter(p => { const t = own.terms.get(p.id); if (t != null && own.rel0[p.id] != null && relBase(p.rel) === relBase(t)) { set(p, own.rel0[p.id]); return false; } return true; });
  let head = d.fam.find(p => p.rel === '세대주' && p !== owner && !T.includes(p)) || null, mate = rows.find(p => p !== head && REL_SPOUSE.includes(p.rel) && !T.includes(p)) || null;
  const W = new Map(T.map(p => [p, word(p.rel)])), by = re => T.filter(p => re.test(W.get(p)));   // 적은 말(바꾸기 전)로 가른다
  if (own.mode === 'kid') {
    for (const p of [...by(OWN_RE.pa), ...by(OWN_RE.ma), ...by(OWN_RE.par)]) {
      const w = W.get(p), sx = OWN_RE.pa.test(w) ? '남' : OWN_RE.ma.test(w) ? '여' : normSex(p.sex), lab = sx === '남' ? '아버지' : '어머니', dup = q => !!q && !!sx && normSex(q.sex) === sx;
      if (dup(head) || dup(mate)) return bad(`${lab}가 두 분이 됩니다 — ${(dup(head) ? head : mate).name}님이 이미 ${lab}로 적혀 있습니다. ${p.name}님의 관계를 확인해 주세요.`);   // 세대주 줄이 없는 가정의 배우자 줄(어머니)도 센다(17차 발견 446)
      if (!head) { set(p, '세대주', sx); head = p; }
      else if (!mate) { set(p, '배우자', sx); mate = p; }
      else return bad(`부모는 두 분까지 적을 수 있습니다(${head.name} · ${mate.name}). ${p.name}님의 관계를 확인해 주세요.`);
    }
    by(OWN_RE.bro).forEach(p => set(p, '아들', '남')); by(OWN_RE.sis).forEach(p => set(p, '딸', '여'));
    by(OWN_RE.sib).forEach(p => set(p, normSex(p.sex) === '남' ? '아들' : normSex(p.sex) === '여' ? '딸' : '자녀'));
    /* 부모 줄이 없는 가정: 주인이 "오빠 · 누나 · 동생"이라고 적은 줄에는 그 근거(sb~주인)를 남긴다 — 가족 관계가 이 표시가 있는 사이만 형제자매로 확정하고, 출처를 모르는 옛 아들 · 딸 두 줄은 "확인 필요"로 둔다(18차 발견 522) */
    if (!head && !mate) [...by(OWN_RE.bro), ...by(OWN_RE.sis), ...by(OWN_RE.sib)].forEach(p => { const l0 = p.links; undo.push(() => { p.links = l0; }); p.links = capLinks((p.links || []).filter(v => !v.startsWith('sb~')).concat('sb~' + owner.id)); });
    /* 형수 · 제수 · 올케(형제의 아내) → 며느리, 매형 · 매제 · 형부 · 제부(자매의 남편) → 사위, 조카 → 손자 · 손녀: 세대주(부모) 기준의 말로 바꿔 적는다. 전에는 적은 말 그대로 남아 그분의 카드에서 주인이 "딸"로만 보였다(17차 발견 449의 남은 부분).
       누구의 배우자인지: 주인 말고 그 성별의 형제(자매)가 한 분뿐이면 그분, 여럿이면 "짝 미정" */
    const gMate = kinGraph().mate, taken = new Set();
    if (head) for (const p of T) { const w = W.get(p), il = /^(형수|형수님|제수|제수씨|올케|새언니|올케언니)$/.test(w) ? '며느리' : /^(매형|매제|매부|자형|형부|제부)$/.test(w) ? '사위' : '';
      if (il) { const sx = il === '며느리' ? '남' : '여', sibW = q => !T.includes(q) || OWN_RE.bro.test(W.get(q)) || OWN_RE.sis.test(W.get(q)) || OWN_RE.sib.test(W.get(q)), cs = rows.filter(q => q !== p && isKid(q.rel) && sibW(q) && (normSex(q.sex) || kidSex(q.rel)) === sx), l0 = p.links; set(p, il, il === '며느리' ? '여' : '남'); undo.push(() => { p.links = l0; }); const one = cs.length === 1 && !tooYoung(cs[0]) && !saidSingle(cs[0]) && !taken.has(cs[0].id) && (!gMate.has(cs[0].id) || gMate.get(cs[0].id) === p.id) ? cs[0].id : ''; if (one) taken.add(one); p.links = capLinks((p.links || []).filter(v => !v.startsWith('s~')).concat(one ? 's~' + one : 's~?')); }   /* 한 형제에게 형수 · 올케가 둘이면 둘째는 짝 미정(19차 발견 590) */
      else if (w === '조카') { const s = normSex(p.sex); set(p, s === '남' ? '손자' : s === '여' ? '손녀' : '손주'); } }
    /* 조부모: 아버지 쪽(할아버지 · 할머니)은 아버지의 부모, 어머니 쪽(외-)은 어머니의 부모 — 그분이 세대주이면 "부 · 모", 세대주의 배우자이면 "장인 · 장모"(세대주가 여자이면 "시부 · 시모").
       그 부모의 카드가 이 가정에 없으면(어머니만 있는 가정의 할아버지) 세대주에게는 시부 · 시모(장인 · 장모)다 — 전에는 적은 말 그대로 남아 증조부모로 셈했다(17차 발견 445) */
    const sexOf = q => (q ? normSex(q.sex) : ''), fa = sexOf(head) === '남' ? head : sexOf(mate) === '남' ? mate : null, mo = sexOf(head) === '여' ? head : sexOf(mate) === '여' ? mate : null;
    const gps = [[OWN_RE.gpa, fa, true, false], [OWN_RE.gma, fa, false, false], [OWN_RE.xpa, mo, true, true], [OWN_RE.xma, mo, false, true]];
    for (const [re, par, m, x] of gps) for (const p of by(re)) {
      if (par === head && head) set(p, m ? '부' : '모', m ? '남' : '여');
      else if (par) set(p, sexOf(head) === '여' ? (m ? '시부' : '시모') : (m ? '장인' : '장모'), m ? '남' : '여');
      else if (head && !mate && sexOf(head) === (x ? '남' : '여')) set(p, x ? (m ? '장인' : '장모') : (m ? '시부' : '시모'), m ? '남' : '여');   // 이 가정에 없는 쪽 부모의 부모
      else return bad(`${p.name}님(${W.get(p)})을 이으려면 ${x ? '어머니' : '아버지'}가 누구인지 알아야 합니다 — 부모를 먼저 적고(성별 포함) 다시 저장해 주세요.`);
    }
    /* 삼촌 · 고모(아버지의 형제자매) · 외삼촌 · 이모(어머니의 형제자매): 그 부모가 세대주이면 세대주의 형제 · 자매, 세대주의 배우자(또는 이 가정에 카드가 없는 쪽)이면 처남 · 처형(시숙 · 시누이).
       전에는 적은 말 그대로 남아 세대주의 삼촌으로 읽혔고, 그분의 카드에서는 주인이 "딸"로 보였다(17차 발견 449) */
    for (const p of T) { const u = OWN_UNC[W.get(p)]; if (!u) continue; const pa = u[0] === 'p', sx = u[1], par = pa ? fa : mo, hs = sexOf(head);
      if (par && par === head) set(p, sx === '남' ? '형제' : '자매', sx);
      else if (head && (par || (!mate && hs === (pa ? '여' : '남')))) { const older = /^(큰아버지|백부)$/.test(W.get(p)) ? true : /^(작은아버지|숙부)$/.test(W.get(p)) ? false : bornFirst(normDate(p.birth || ''), p.lunar, normDate((par && par.birth) || ''), par && par.lunar);   // 생년월일을 견줄 수 있으면 그것으로(이모가 어머니보다 어리면 처제), 모르면 위아래를 정하지 않고 "배우자의 자매 · 형제"로(18차 발견 523 · 19차 발견 595)
        set(p, hs === '여' ? (sx === '남' ? (older == null ? '배우자의 형제' : older ? '시숙' : '시동생') : '시누이') : (sx === '남' ? '처남' : older == null ? '배우자의 자매' : older ? '처형' : '처제'), sx); }
      else return bad(`${p.name}님(${W.get(p)})을 이으려면 ${pa ? '아버지' : '어머니'}가 누구인지 알아야 합니다 — 부모를 먼저 적고(성별 포함) 다시 저장해 주세요.`); }
    if (!mineOK({ sp: by(OWN_RE.sp), kids: T.filter(p => isKid(W.get(p))) })) return false;
  } else if (head) {
    const os = normSex(owner.sex), wife = os ? os === '여' : normSex(head.sex) !== '여';   // 주인이 아내인가(성별을 모르면, 세대주가 여자가 아닌 한 아내로 본다)
    for (const p of T) { const w = W.get(p), s = relSex(w) || normSex(p.sex);
      if (OWN_RE.sp.test(w)) return bad(`${owner.name}님의 배우자는 세대주 ${head.name}님입니다. ${p.name}님의 관계를 확인해 주세요.`);
      /* 배우자의 부모(아내가 적은 시아버지 · 시어머니, 남편이 적은 장인 · 장모)는 세대주의 부 · 모. 세대주 기준의 말(아내의 카드에 적은 장인 · 장모 = 아내 자신의 부모)은 적은 그대로(17차 발견 452) */
      if ((wife ? /^(시아버지|시부)$/ : /^장인$/).test(w)) set(p, '부', '남'); else if ((wife ? /^(시어머니|시모)$/ : /^장모$/).test(w)) set(p, '모', '여');
      else if (OWN_RE.pa.test(w)) set(p, wife ? '장인' : '시부', '남'); else if (OWN_RE.ma.test(w)) set(p, wife ? '장모' : '시모', '여');
      /* 주인의 형제자매(오빠 · 언니 · 동생)는 세대주에게 처남 · 처형 · 처제(시숙 · 시동생 · 시누이)다 — 전에는 적은 말 그대로 남아 세대주의 형제로 셈했다(17차 발견 444) */
      else if (OWN_RE.bro.test(w) || OWN_RE.sis.test(w) || OWN_RE.sib.test(w)) { if (!s) return bad(`${p.name}님의 성별을 적어 주세요 — ${owner.name}님의 형제자매를 세대주 기준의 말로 바꿔 적습니다.`);
        const older = /^(형|오빠|누나|언니)$/.test(w) ? true : /동생$/.test(w) ? false : bornFirst(normDate(p.birth || ''), p.lunar, normDate(owner.birth || ''), owner.lunar); set(p, wife ? (s === '남' ? '처남' : older == null ? '배우자의 자매' : older ? '처형' : '처제') : (s === '여' ? '시누이' : older == null ? '배우자의 형제' : older ? '시숙' : '시동생'), s); }
    }
  }
  return back;
}
/* 다른 가정에 사는 부모 · 자녀 · 형제자매 줄: 가족사항 맨 아래에 보이기만 한다(고칠 수 없다). 누르면 그분의 카드로 — 원칙 1 */
function farRow(x) {
  const q = x.p, c = (v, cls) => `<td><input class="f${cls ? ' ' + cls : ''}" value="${esc(v || '')}" readonly tabindex="-1" autocomplete="off"></td>`;
  const tag = q.status !== '재적' ? `<span class="tag warn${isRip(q) ? ' rip' : ''}">${isRip(q) ? '✝ ' : ''}${esc(q.status)}</span>` : `<span class="tag far">${x.gen > 0 || (!x.gen && famOf(q.hid).some(a => a !== q && (kinGraph().par.get(q.id) || new Set()).has(a.id))) ? '본가' : '분가'}</span>`;
  return `<tr class="far${GONE.includes(q.status) ? ' gone' : ''}${isRip(q) ? ' rip' : ''}" data-far="${q.id}" data-hid="${q.hid}" title="${esc(houseName(q.hid))} 가정에 있는 분 — ${S.editing ? '저장한 뒤 누르면 그분의 카드가 열립니다' : '누르면 그분의 카드가 열립니다'}">${c(q.name, 'nm')}${c(x.term)}${c(q.sex)}${c(q.birth)}<td class="c"></td>${c(q.faith)}${c(q.office)}${c(q.job || q.school)}${c(q.religion)}${c(houseName(q.hid) + ' 가정')}<td class="x"><div class="cx">${famCell(q)}${tag}</div></td>${c(q.phone)}</tr>`;
}
/* 가족 줄에 새로 적은 분이 이미 다른 가정에 카드가 있다 → 한 번 묻고, 같은 분이면 새로 만들지 않는다(2026-12-20 교역자: "왼쪽에 있는 카드와 자동 연결이 안 되네요").
   잇기 = 그 카드는 자기 가정에 그대로 두고 부모 · 자녀로만 잇는다(적은 줄은 넣지 않는다 — 결혼해 분가한 자녀, 따로 사는 부모) · 옮겨 오기 = 그 카드를 이 가정으로 · 다른 분 = 새로 적는다.
   견주는 것: 이름(띄어쓰기 무시)이 같고 생년월일 · 성별이 어긋나지 않음. 정하는 것은 사람이다 — 후보가 여럿이거나 어느 쪽이 맞는지 가릴 수 없으면 미리 골라 두지 않는다 */
/* 카드를 가려 적는 말(같은 이름이 여럿일 때): 생년월일(음) · 성별 · 소속 · 가정 · 함께 있는 가족 · 휴대폰 끝자리 · 번호 */
const famCue = x => { const f = famOf(x.hid).filter(q => q !== x && !q.shadow); return f.length ? `가족 ${f.slice(0, 3).map(q => q.name + (q.rel ? `(${q.rel})` : '')).join(' · ')}${f.length > 3 ? ' …' : ''}` : '혼자 있는 카드'; };
const whoCue = x => [x.birth ? x.birth + (x.lunar ? '(음)' : '') : '생년월일 없음', x.sex, x.dept, x.status !== '재적' && x.status, `${houseName(x.hid)} 가정${x.rel && x.rel !== '세대주' ? '의 ' + x.rel : ''}`, famCue(x), (t => t && '휴대폰 끝 ' + t)(String(x.phone || '').replace(/\D/g, '').slice(-4)), x.no && '번호 ' + x.no].filter(Boolean).join(' · ');
/* 고를 때의 상대 카드를 알아보는 값: 이름 · 생년월일 · 성별 · 가정 · 관계 · 함께 있는 식구 */
const cardSig = x => (x ? [x.name, x.birth || '', x.lunar ? 1 : 0, normSex(x.sex), x.hid, x.rel || '', famOf(x.hid).filter(q => !q.shadow).map(q => q.id).sort().join('.')].join('|') : '없음');
const twinCue = x => { const b = s => nameBare(s).replace(/[A-Za-z0-9]+$/, ''); return DB.people.some(q => q.id !== x.id && !q.shadow && b(q.name) === b(x.name)); };   // 구분 글자 A · B를 뗀 이름으로 견준다(23차 발견 742)   // 이름이 같은 카드가 또 있으면 창에 보인 휴대폰도 가리는 단서다(22차 발견 723)
const telSolo = x => (DB.people.some(q => q.id !== x.id && q.phone && q.phone === x.phone) ? 0 : 1);
async function sameAsk(d, owner, adopted) {
  const nk = s => String(s || '').replace(/\s/g, ''), base = s => nk(s).replace(/[A-Za-z0-9]+$/, ''), bOK = (a, b) => !a || !b || a.startsWith(b) || b.startsWith(a), sOK = (a, b) => !normSex(a) || !normSex(b) || normSex(a) === normSex(b);
  const fullB = (x, p) => !!p.birth && p.birth.length === 10 && x.birth === p.birth && !!x.lunar === !!p.lunar;   // 같은 날 = 날짜와 음 · 양이 모두 같음(18차 발견 531)
  const own = ownOf(d), mine = own.mine || { sp: [], kids: [] }, fam = () => d.fam.filter(p => !p.shadow);
  const saidOf = p => (p.id in own.typed ? own.typed[p.id] : p.rel) || '', wSex = p => normSex(p.sex) || relSex(saidOf(p));   // 성별 칸을 비웠어도 적은 관계 말(아들 · 어머니 · 오빠)이 성별을 알려 준다 — 그것과 어긋나는 카드는 같은 분으로 내지 않는다(17차 발견 470)
  const fit = (x, p) => (nk(x.name) === nk(p.name) || (base(x.name) === base(p.name) && fullB(x, p))) && bOK(x.birth, p.birth) && sOK(x.sex, wSex(p));   // 이름 끝의 구분 글자(A · B · 1)만 다른 카드는 생년월일까지 같을 때만 후보로(474)
  /* 이 가정에 이미 있는 줄(hs): 적은 자리와 같은 자리의 줄만 "이미 적혀 있음"으로 낸다. 주인의 배우자 · 자녀로 적은 줄은 이 집의 세대주 · 그 배우자 · 자녀(= 주인의 부모 · 형제)와 같은 분일 수 없다 —
     이름과 집 전화가 같은 어머니가 아들의 배우자로 옮겨지던 것(18차 발견 517). 생년월일이 달라도 이름 · 성별 · 자리가 같으면 후보로는 내되 미리 고르지 않는다(533) */
  const cls = r => (r === '세대주' ? 'H' : REL_SPOUSE.includes(r) ? 'S' : isKid(r) ? 'K' : relWord(r) || '');
  const G = kinGraph(), anc = id => { const S2 = new Set(), st = [id]; while (st.length) (G.par.get(st.pop()) || []).forEach(a => { if (!S2.has(a)) { S2.add(a); st.push(a); } }); return S2; };
  const related = (a, b) => anc(a.id).has(b.id) || anc(b.id).has(a.id) || [...(G.par.get(a.id) || [])].some(v => (G.par.get(b.id) || new Set()).has(v));
  const haveOK = (q, p) => nk(q.name) === nk(p.name) && sOK(q.sex, wSex(p)) && (mine.sp.includes(p) || mine.kids.includes(p) ? !/^[HSK]$/.test(cls(q.rel)) && !related(q, owner) && !(G.mate.has(q.id) && G.mate.get(q.id) !== owner.id) /* 같은 집의 할아버지가 손녀의 남편 · 아들로 옮겨지지 않게 — 윗대 · 부모 · 형제, 다른 분의 배우자는 후보에서 뺀다(19차 발견 573) */ : !p.rel || !q.rel || cls(p.rel) === cls(q.rel));
  /* cs: 다른 가정의 카드 · hs: 이 가정에 이미 적혀 있는 줄(같은 자녀를 또 적은 경우 — 473) */
  const rows = fam().filter(p => p !== owner && p.name && !IDX.person.get(p.id)).map(p => ({ p, cs: outNote(p) ? [] : DB.people.filter(x => !x.shadow && x.hid !== d.h.id && !adopted.has(x.id) && fit(x, p)), hs: fam().filter(q => q !== p && q !== owner && !!IDX.person.get(q.id) && !adopted.has(q.id) && haveOK(q, p)) })).filter(r => r.cs.length || r.hs.length);
  /* 앞서 고른 카드가 그 사이 지워졌다: 말없이 새 카드를 만들지 않고 한 번 알린다(19차 발견 579) */
  { const pv = d.smPrev || {}, lost = fam().find(p => { const o = pv[p.id], id = o && String(o.val).split('|')[1]; return id && !/^have/.test(o.val) && !IDX.person.get(id); }); if (lost) { delete pv[lost.id]; d.smForce = true; toast(`앞서 고른 ${lost.name}님의 카드가 그 사이 없어졌습니다(다른 분이 지웠거나 합쳤습니다). 확인한 뒤 다시 저장하면 새로 적습니다.`, 'bad', 9000); return false; } }
  if (!rows.length && !Object.keys(d.smPrev || {}).length) return true;
  const head = () => fam().find(p => p.rel === '세대주') || null, hsp = () => fam().find(p => !mine.sp.includes(p) && REL_SPOUSE.includes(p.rel)) || null;
  /* 적은 줄이 이 가정에서 누구인가: sp 배우자(주인의 · 세대주의) · mykid 주인의 자녀 · kid 세대주의 자녀(부모 카드가 없는 가정이면 주인의 형제자매) · par 이 가정 자녀들의 부모 · up 세대주의 부모 · etc 그 밖 */
  const role = p => (mine.sp.includes(p) ? 'sp' : mine.kids.includes(p) ? 'mykid' : p.rel === '세대주' ? 'par' : REL_SPOUSE.includes(p.rel) ? (own.mode === 'kid' ? 'par' : 'sp') : isKid(p.rel) ? 'kid' : /^(부|모|아버지|어머니)$/.test(relWord(p.rel)) ? 'up' : own.mode === 'head' && /^(형|오빠|누나|언니|남동생|여동생|동생|형제|자매|남매|형제자매)$/.test(relWord(p.rel)) ? 'sib' : 'etc');   // sib = 세대주인 주인의 형제자매(부모 카드가 없어도 형제자매로 잇는다)
  const lead = x => x.rel === '세대주' || REL_SPOUSE.includes(x.rel), rest = x => famOf(x.hid).filter(q => q !== x), ownFam = x => lead(x) && rest(x).length > 0, alone = x => famOf(x.hid).length === 1;
  const noMove = ownFam;   // 가족이 있는 세대주 · 배우자: 혼자 옮겨 오면 남은 가족이 세대주(부모) 없이 끊긴다 → 옮겨 오기를 내지 않는다(454 · 18차 발견 529)
  /* 미리 골라 두는 것은 이름 말고도 맞는 것이 있을 때만: 생년월일이 일까지(음 · 양도) 같음, 또는 휴대폰이 같음 — 휴대폰은 그 카드 한 장만 쓰는 번호일 때만 근거다.
     온 가족이 함께 적어 둔 집 번호로 할아버지가 손자 자리에 골라지던 것(18차 발견 519) */
  const phoneOnly = (p, x) => !!p.phone && p.phone === x.phone && !DB.people.some(q => q.id !== x.id && q.phone === p.phone) && !d.fam.some(q => q !== p && q.id !== x.id && q.phone === p.phone);
  const bFit = (a, b) => !a.birth || !b.birth || (bOK(a.birth, b.birth) && !!a.lunar === !!b.lunar);   // 생년월일이 (음 · 양까지) 어긋나지 않음
  const sure = (p, x) => nk(x.name) === nk(p.name) && (fullB(x, p) || (phoneOnly(p, x) && bFit(p, x)));   // 생일이 다르면 번호 하나만으로는 골라 두지 않는다(19차 발견 581)
  /* 가족 관계에 맞지 않는 잇기 · 옮겨 오기: 윗대(부모 · 조부모)를 자녀로, 나이 차이가 열다섯 살이 안 되는 분을 부모 · 자녀로, 이미 부모 · 자녀 · 형제인 분을 배우자로 두지 않는다 — 옮겨 오기도 잇기와 같은 잣대(519) */
  const asKid = (c, q) => (!c || !q || c === q ? '' : anc(q.id).has(c.id) ? `${c.name}님은 가족 관계에서 ${q.name}님의 윗대(부모 · 조부모)입니다 — 자녀로 둘 수 없습니다` : gapOver15(q.birth, c.birth, q.lunar, c.lunar) === false ? `${q.name}님과 ${c.name}님은 나이 차이가 열다섯 살이 안 되어 부모 · 자녀로 둘 수 없습니다(재혼한 배우자이면 그 부모의 카드에서 "배우자"로 적어 주세요)` : '');
  /* 옮겨 오면 지금의 부모가 바뀐다: 그 집에 부모로 적힌(또는 이어 둔) 분과 같은 자리에 다른 분이 있으면 막는다(19차 발견 582). 이름이 같아도 카드가 다르면 다른 분이다 — 같은 분이면 카드부터 합친다(20차 발견 634) */
  const parBad = (x, ps) => { const ol = [...(G.par.get(x.id) || [])].map(id => IDX.person.get(id)).filter(a => a && !ps.some(q => q && q.id === a.id)), nu = ps.filter(Boolean).filter(q => !(G.par.get(x.id) || new Set()).has(q.id)); if (!ol.length || !nu.length) return '';
    for (const a of ol) { const s = normSex(a.sex), t = s && nu.find(q => normSex(q.sex) === s); if (t) return `${x.name}님에게는 이미 ${s === '남' ? '아버지' : '어머니'}(${cardLabel(a)})가 있습니다 — ${nk(t.name) === nk(a.name) ? `이름이 같은 다른 카드(${IDX.person.get(t.id) ? cardLabel(t) : '지금 적는 카드'})입니다. 같은 분이면 두 카드를 먼저 한 장으로 합친 뒤 적어 주세요` : `옮겨 오면 부모가 ${t.name}님으로 바뀝니다. 같은 분이 맞는지 확인해 주세요`}`; }
    /* 성별을 모르는 부모가 있으면 어느 자리인지 가릴 수 없다 → 먼저 적게 한다(20차 발견 635) */
    const q = [...ol, ...nu].find(v => !normSex(v.sex)); return q ? `${q.name}님의 성별이 비어 있어 ${x.name}님의 아버지인지 어머니인지 가릴 수 없습니다(지금 부모: ${ol.map(a => a.name).join(' · ')}) — ${q.name}님의 성별을 먼저 적어 주세요` : ol.length + nu.length > 2 ? `${x.name}님에게는 이미 부모(${ol.map(a => a.name).join(' · ')})가 있습니다. 같은 분이 맞는지 확인해 주세요` : ''; };
  const moveBad = (p, x) => { const r = role(p), H = head();
    if (noMove(x)) return `${x.name}님은 가족이 있는 ${x.rel}라 혼자 옮겨 올 수 없습니다`;
    if (r === 'kid') return H && H !== p ? asKid(x, H) || parBad(x, [H, hsp()].filter(q => q !== p)) : '';
    if (r === 'mykid') return asKid(x, owner) || parBad(x, [owner, mine.sp[0]]);
    if (r === 'sp') { const mt = mine.sp.includes(p) ? owner : H; return mt && mt !== p && related(x, mt) ? `${x.name}님은 가족 관계에서 ${mt.name}님과 이미 부모 · 자녀 · 형제자매로 이어져 있습니다 — 배우자로 옮겨 올 수 없습니다` : ''; }
    if (r === 'par') return (own.mode === 'kid' ? [owner] : fam().filter(q => q !== p && isKid(q.rel))).map(c => asKid(c, x)).find(Boolean) || '';
    if (r === 'up') return H ? asKid(H, x) : '';
    return ''; };
  const defMode = (p, x) => { const r = role(p); if (r === 'par' || r === 'up' || r === 'sib') return 'link'; if (r === 'sp') return ownFam(x) ? '' : 'move'; if (alone(x)) return 'move'; if (r === 'etc' || ownFam(x)) return 'link'; return r === 'kid' && own.mode === 'kid' && !(head() && IDX.person.get(head().id)) ? 'link' : ''; };   // 부모 집에 사는 형제자매는 그대로 두고 잇기만. 다른 세대주 밑에 있는 분을 이 집 자녀로 적은 것은 가릴 수 없다 → 고르게 한다
  const canLinkOf = p => ME.all && /^(par|up|kid|mykid|sib)$/.test(role(p));
  /* 줄마다 고를 수 있는 값 */
  const valsOf = r => { const p = r.p, said = saidOf(p), cl = canLinkOf(p); return [...r.cs.flatMap(x => (!ME.all ? ['skip|' + x.id] : !said ? [] : [...(cl ? ['link|' + x.id] : []), ...(noMove(x) ? [] : ['move|' + x.id])])), ...r.hs.map(q => 'have|' + q.id), 'new']; };
  /* 앞서 고른 것: "계속 적기"로 돌아갔다 다시 저장할 때, **그대로인 줄**은 다시 묻지 않고 같은 답을 쓴다. 이름 · 생년월일 · 성별 · 관계 · 휴대폰을 고친 줄은 앞의 답을 버리고 다시 묻는다 —
     배우자 이름을 다른 분으로 고쳤는데 앞서 고른 카드가 개명되고 그 집 심방까지 옮겨지던 것(18차 발견 518) */
  /* 답에는 "누구의 가족으로 고른 것인지"(주인 · 세대주)와 "고를 때 상대가 어떤 카드였는지"(이름 · 생년월일 · 성별 · 가정 · 관계)도 함께 기억한다.
     주인을 다른 분으로 고쳤거나, 그 사이 상대가 다른 집으로 옮겨 갔거나 고쳐졌으면 그 줄은 다시 묻는다(19차 발견 574 · 579 · 580) */
  const whoSig = q => (q ? [q.id, nk(q.name), q.birth || '', normSex(q.sex)].join(',') : ''), sigOf = p => [nk(p.name), p.birth || '', p.lunar ? 1 : 0, normSex(p.sex), saidOf(p), p.phone || '', whoSig(owner), role(p), whoSig(head() !== p ? head() : null)].join('|'), prev = d.smPrev || (d.smPrev = {});
  const byTel = (p, x) => !!x && !!p.phone && p.phone === x.phone && !fullB(x, p);   // 휴대폰으로 알아본 짝
  const xOf = (v, p) => { const id = String(v || '').split('|')[1], x = id ? IDX.person.get(id) : null; return id ? cardSig(x) + (x && p && byTel(p, x) ? '|☎' + (phoneOnly(p, x) ? 1 : 0) : '') + (x && twinCue(x) ? '|#' + (x.phone || '') : '') : ''; };   // 휴대폰이 같아서 고른 답은 그 번호가 바뀌거나 다른 분에게 옮겨 가면 다시 묻는다(20차 발견 642)
  const old = r => { const o = prev[r.p.id]; return o && o.sig === sigOf(r.p) && o.x === xOf(o.val, r.p) && valsOf(r).includes(o.val) ? o.val : ''; };
  const diffOf = (q, p) => [p.birth && q.birth && !(bOK(q.birth, p.birth) && (!!q.lunar === !!p.lunar || (!q.lunar && q.birth.length < 10))) ? (bOK(q.birth, p.birth) ? '생년월일의 음 · 양' : '생년월일') : '', p.phone && q.phone && p.phone !== q.phone ? '휴대폰' : ''].filter(Boolean);
  /* 앞서 고른 카드가 그대로 있는데 이름 · 생년월일이 고쳐져 후보에서 빠졌다: 말없이 새 카드를 만들지 않는다(20차 발견 657) */
  { const off = fam().find(p => { const o = prev[p.id], id = o && String(o.val).split('|')[1]; return id && !/^have/.test(o.val) && o.sig === sigOf(p) && IDX.person.get(id) && !adopted.has(id) && !(rows.find(r => r.p === p) || { cs: [] }).cs.some(x => x.id === id); }); if (off) { const x = IDX.person.get(String(prev[off.id].val).split('|')[1]); delete prev[off.id]; d.smForce = true; toast(`앞서 고른 ${off.name}님의 카드가 그 사이 고쳐져(지금: ${x.name} · ${x.birth || '생년월일 없음'}) 적은 줄과 맞지 않습니다. 같은 분이면 줄의 생년월일을 그 카드와 같게 고치고, 다른 분이면 그대로 다시 저장해 주세요.`, 'bad', 10000); return false; } }
  if (!rows.length) return true;
  /* 관계를 비운 줄: 창에서 바로 고른다(2026-12-22 교역자: "잇고 싶은데 이름만 같다고 선택권이 없어요"). 카드의 성별과 어긋나는 말은 빼고 낸다 */
  const relPick = r => { if (!ME.all || saidOf(r.p) || !r.cs.length) return null; const sx = [...new Set(r.cs.map(x => normSex(r.p.sex) || normSex(x.sex)))], s = sx.length === 1 ? sx[0] : '', os = normSex(owner.sex); return ['배우자', '아들', '딸', '아버지', '어머니', '형', '오빠', '누나', '언니', '남동생', '여동생', '며느리', '사위', '손자', '손녀'].filter(w => (!s || !relSex(w) || relSex(w) === s) && !(os === '남' && /^(오빠|언니)$/.test(w)) && !(os === '여' && /^(형|누나)$/.test(w))); };
  const tr = (r, i) => { const p = r.p, said = saidOf(p), canLink = canLinkOf(p), ev = [...r.cs, ...r.hs].filter(x => sure(p, x)), one = ev.length === 1 ? ev[0] : null;
    let def = !one ? '' : r.hs.includes(one) ? 'have' : !ME.all ? 'skip' : !said ? '' : defMode(p, one); if ((def === 'move' && moveBad(p, one)) || (def === 'link' && !canLink)) def = '';
    const pv = old(r), sel = (v, x) => ((pv ? pv === v + '|' + x.id : one === x && def === v) ? ' selected' : ''), lab = x => esc(x.name + ' · ' + whoCue(x)), hn = x => esc(houseName(x.hid));
    const og = x => (!ME.all ? `<optgroup label="${lab(x)}"><option value="skip|${x.id}"${sel('skip', x)}>같은 분(${hn(x)} 가정) — 이 줄은 빼고 가족 잇기 요청</option></optgroup>`
      : !said || (!canLink && noMove(x)) ? '' : `<optgroup label="${lab(x)}">${canLink ? `<option value="link|${x.id}"${sel('link', x)}>같은 분(${hn(x)} 가정) — 잇기(그 가정에 그대로)</option>` : ''}${noMove(x) ? '' : `<option value="move|${x.id}"${sel('move', x)}>같은 분(${hn(x)} 가정) — 이 가정으로 옮겨 오기</option>`}</optgroup>`);
    const oh = q => `<optgroup label="${esc([q.name, '이 가정의 ' + (q.rel || '가족'), q.birth ? q.birth + (q.lunar ? '(음)' : '') : '생년월일 없음'].join(' · '))}"><option value="have|${q.id}"${sel('have', q)}>같은 분 — 이미 이 가정에 적혀 있음(이 줄은 넣지 않음)</option></optgroup>`;
    /* 가족이 있는 세대주(배우자)를 배우자로 적었다: 반대쪽 카드로 보내지 않는다 — 두 가정 모두 가족이 있으면 어느 카드에서 적어도 같은 안내가 돌았다(528). 한 가정으로 하는 길(가정 합치기)을 알린다 */
    const notes = [r.cs.map(x => x.name + ' · ' + whoCue(x)).join(' / '), ME.all && !said && r.cs.length ? '같은 분이면 왼쪽에서 관계를 먼저 고르세요 — 잇기 · 옮겨 오기가 나옵니다.' : '',
      ...(ME.all && !canLink && said ? r.cs.filter(noMove).map(x => x.rel !== '세대주' ? `${x.name}님은 ${houseName(x.hid)} 가정의 ${x.rel}로 적혀 있어 혼자 옮겨 올 수 없습니다 — 같은 이름의 다른 분이면 "다른 분"을 골라 주세요.` /* 다른 집의 배우자에게 두 세대주를 부부로 합치라고 하지 않는다(19차 발견 584) */ : `${x.name}님은 가족이 있는 ${x.rel}라 혼자 옮겨 올 수 없습니다 — 두 가정을 한 가정으로 하려면 "다른 분"으로 두지 말고 "계속 적기"로 돌아가 이 줄을 지운 뒤, 정리 ▾ → "다른 가정을 이 가정에 합치기"에서 두 세대주의 사이(배우자)를 골라 주세요.`) : []),
      ...r.hs.map(q => [q, diffOf(q, p)]).filter(v => v[1].length).map(([q, df]) => `이 가정의 ${q.name} 줄과 ${df.join(' · ')}이(가) 다릅니다 — 같은 분으로 고르면 있던 값을 그대로 둡니다(고치려면 그 줄에서 직접).`)].filter(Boolean);   // 잇기를 고를 수 있는 줄(부모 · 자녀)에는 옮겨 오기 안내를 붙이지 않는다
    return `<tr><td><b>${esc(p.name)}</b><small>${esc(mine.sp.includes(p) ? owner.name + '의 배우자' : mine.kids.includes(p) ? owner.name + '의 ' + said : said || (relPick(r) ? '' : '관계 없음'))}</small>${relPick(r) ? `<select class="f" data-smrel="${p.id}" aria-label="${esc(p.name)}님은 ${esc(owner.name)}님의 누구인지"><option value="">관계 고르기</option>${relPick(r).map(w => `<option>${w}</option>`).join('')}</select>` : ''}</td><td><select class="f" data-sm="${i}" aria-label="${esc(p.name)} — 같은 분인지"><option value="">— 고르세요 —</option>${r.cs.map(og).join('')}${r.hs.map(oh).join('')}<option value="new"${pv === 'new' ? ' selected' : ''}>다른 분 — 새로 적기</option></select><small class="sm-who">${esc(notes.join(' '))}</small></td></tr>`; };
  const again = msg => { d.smForce = true; toast(msg, 'bad', 9000); return false; };   // 고른 것이 맞지 않는다: 줄은 그대로 두고, 다음 저장 때 창을 다시 보인다
  let res; const seen0 = new Map(rows.flatMap(r => [...r.cs, ...r.hs].map(x => [r.p.id + '|' + x.id, xOf('_|' + x.id, r.p)])));   // 창을 띄울 때 보여 준 카드의 모습
  if (!d.smForce && rows.every(old)) res = rows.map(old);
  else { d.smForce = false; res = await new Promise(done => {
    openModal(`<h2>이미 카드가 있는 분입니다</h2><div class="modal-body"><p>가족 줄에 적은 분과 이름이 같은 카드가 있습니다. 같은 분이면 새로 만들지 않습니다. <b>이름만 같을 때는 미리 골라 두지 않습니다</b> — 함께 있는 가족을 보고 골라 주세요.</p><table class="sm-t"><thead><tr><th>적은 줄</th><th>이미 있는 카드</th></tr></thead><tbody>${rows.map(tr).join('')}</tbody></table><p class="hint">${ME.all ? '<b>잇기</b>: 그 카드는 지금 가정에 그대로 두고 가족으로만 잇습니다(분가한 자녀 · 따로 사는 부모). 두 카드의 가족사항에 서로 보입니다.<br><b>옮겨 오기</b>: 그 카드를 이 가정으로 옮깁니다(함께 사는 가족).' : '같은 분이면 이 줄을 새로 만들지 않습니다. 카드를 잇거나 가정을 옮기는 일은 전체 담당자에게 요청해 주세요.'}</p></div><div class="modal-btns"><button class="btn primary" id="sm-go">저장</button><button class="btn ghost" id="sm-x">계속 적기</button></div>`, 'wide fit still');
    modalResolve = done; $('#sm-x').onclick = () => closeModal(null);
    $$('#modal [data-smrel]').forEach(s => { s.onchange = () => { if (s.value) closeModal({ rel: { [s.dataset.smrel]: s.value }, v: $$('#modal [data-sm]').map(q => q.value) }); }; });
    $('#sm-go').onclick = () => { const v = $$('#modal [data-sm]').map(s => s.value); if (v.some(x => !x)) return toast('줄마다 같은 분인지 골라 주세요.', 'bad');
      { const ids = v.map(x => x.split('|')[1]).filter(Boolean), tw = ids.find((x, i) => ids.indexOf(x) !== i); if (tw) return toast(`${(IDX.person.get(tw) || {}).name || '한 카드'}님의 카드를 두 줄에 골랐습니다 — 한 줄은 "다른 분"으로 하거나 "계속 적기"로 돌아가 줄을 지워 주세요.`, 'bad', 8000); }
      closeModal(v); };
  }); }
  if (res && res.rel) {   // 관계를 골랐다: 그 줄에 적고 처음부터 다시 본다(누구의 가족인지에 따라 고를 수 있는 것이 달라진다). 다른 줄에서 고른 것은 그대로
    rows.forEach((r, i) => { if (res.v[i] && !res.rel[r.p.id]) prev[r.p.id] = { sig: sigOf(r.p), val: res.v[i], x: xOf(res.v[i], r.p), tel: '' }; }); d.relSet = res.rel; d.smForce = true; setTimeout(() => saveCard(d.next), 0); return false; }
  if (!res) return false;
  /* 창을 열어 둔 사이 다른 담당자가 그 카드를 고치거나 지웠다: 고른 것을 쓰지 않고 다시 보여 준다(19차 발견 580) */
  { const ch = res.map((v, i) => { const id = v.split('|')[1]; return !!id && seen0.get(rows[i].p.id + '|' + id) !== xOf(v, rows[i].p); }), j = ch.indexOf(true); if (j >= 0) { rows.forEach((r, i) => { if (ch[i]) delete prev[r.p.id]; else prev[r.p.id] = { sig: sigOf(r.p), val: res[i], x: xOf(res[i], r.p) }; });   /* 바뀐 줄을 모두(20차 발견 658) */ return again(`${rows.filter((r, i) => ch[i]).map(r => r.p.name).join(' · ')}님으로 고른 카드를 다른 분이 방금 고쳤거나 지웠습니다. 저장을 다시 눌러 바뀐 내용을 보고 골라 주세요.`); } }
  rows.forEach((r, i) => { const x = IDX.person.get(String(res[i]).split('|')[1]); prev[r.p.id] = { sig: sigOf(r.p), val: res[i], x: xOf(res[i], r.p), tel: byTel(r.p, x) || (x && twinCue(x)) ? [x.phone || '', telSolo(x)].join('|') : '' }; });
  { const ids = res.map(x => x.split('|')[1]).filter(Boolean), twice = ids.find((x, i) => ids.indexOf(x) !== i);   // 한 카드를 두 줄이 가리키면 같은 사람이 두 번 저장된다(17차 발견 466)
    if (twice) return again(`${(IDX.person.get(twice) || {}).name || '한 카드'}님의 카드를 두 줄에 골랐습니다 — 한 줄은 "다른 분"으로 하거나 줄을 지워 주세요.`); }
  const picks = rows.map((r, i) => { const [how, xid] = res[i].split('|'); return { p: r.p, how, x: !xid ? null : how === 'have' ? d.fam.find(q => q.id === xid) : IDX.person.get(xid), ro: role(r.p) }; }).filter(o => o.how !== 'new' && o.x);
  /* 옮겨 오기도 가족 관계에 맞아야 한다(519 · 529) */
  for (const o of picks) if (o.how === 'move') { const why = moveBad(o.p, o.x); if (why) return again(`${why}. 줄은 그대로 두었습니다.`); }
  /* 잇기에는 아버지인지 어머니인지(성별)가 있어야 한다 — 모르면 줄을 버리지 않고 돌아가 적게 한다 */
  const slotOf = (q, hint) => { const s = normSex(q.sex); return s === '남' ? 'pa' : s === '여' ? 'ma' : hint || ''; }, hintOf = p => { const w = relWord(saidOf(p)), s = normSex(p.sex); return /^(아버지|부|아빠|부친)$/.test(w) || s === '남' ? 'pa' : /^(어머니|모|엄마|모친)$/.test(w) || s === '여' ? 'ma' : ''; };
  const links = picks.filter(v => v.how === 'link'), mHint = (H, M, p) => (M && M !== p ? (normSex(M.sex) === '여' ? 'pa' : normSex(M.sex) === '남' ? 'ma' : '') : '');
  for (const o of links) {
    const H = head(), M = hsp(), other = q => (q === H ? M : H), need = o.ro === 'kid' && H && H !== o.p ? H : o.ro === 'mykid' ? owner : null;
    if (need && !slotOf(need, (s => (s === '남' ? 'ma' : s === '여' ? 'pa' : ''))(other(need) && other(need) !== o.p ? normSex(other(need).sex) : ''))) return again(`${need.name}님의 성별을 적어 주세요 — 아버지인지 어머니인지 알아야 ${o.p.name}님의 카드를 이을 수 있습니다.`);
    if ((o.ro === 'par' || o.ro === 'up') && !slotOf(o.x, hintOf(o.p))) return again(`${o.p.name}님의 성별을 적어 주세요 — 아버지인지 어머니인지 알아야 이을 수 있습니다.`);
  }
  /* 잇기를 골랐는데 실제로는 이을 수 없다(그 자리에 다른 부모 카드가 이미 있음 · 나이 차이가 열다섯 살이 안 됨 · 윗대를 자녀로 · 부모 카드가 없는 형제자매): 줄을 없애지 않고 까닭을 알린다(17차 발견 471 · 472) */
  const gPar = (c, q, k) => (IDX.person.get(c.id) ? [...(kinGraph().par.get(c.id) || [])].map(id => IDX.person.get(id)).find(a => a && a.id !== q.id && normSex(a.sex) === (k === 'pa' ? '남' : '여')) : null) || null;   // 그 자리(아버지 · 어머니)에 이미 있는 분 — 이어 둔 카드뿐 아니라 같은 가정에 부모로 적힌 분도
  const whyNot = (c, q, hint) => { const nx = IDX.person.get(c.id) ? [...(kinGraph().par.get(c.id) || [])].map(id => IDX.person.get(id)).find(a => a && a.id !== q.id && !normSex(a.sex)) : null; if (nx && c.pa !== q.id && c.ma !== q.id && !(kinGraph().par.get(c.id) || new Set()).has(q.id)) return `${nx.name}님의 성별이 비어 있어 ${c.name}님의 아버지인지 어머니인지 가릴 수 없습니다 — ${nx.name}님의 성별을 먼저 적어 주세요`; const k = slotOf(q, hint), cur = !k ? null : (c[k] && c[k] !== q.id && IDX.person.get(c[k])) || gPar(c, q, k); return cur ? `${c.name}님에게는 이미 ${k === 'pa' ? '아버지' : '어머니'}(${cur.name})가 있습니다 — 같은 분이 맞는지 확인해 주세요` : asKid(c, q); };
  /* 실제로 잇는 차례와 같게 본다: 부모(par · up) 줄을 "잇기"로 고르면 그 줄은 가정에서 빠진다 → 그 뒤의 세대주 · 배우자를 기준으로 */
  const goneP = new Set(links.filter(v => v.ro === 'par' || v.ro === 'up').map(v => v.p));
  for (const o of links) { const H = fam().find(p => p.rel === '세대주' && !goneP.has(p)) || null, M = fam().find(p => !mine.sp.includes(p) && REL_SPOUSE.includes(p.rel) && !goneP.has(p)) || null; let why = '';
    if (o.ro === 'kid' && H && H !== o.p) why = whyNot(o.x, H, mHint(H, M, o.p));
    else if (o.ro === 'kid') { const sv = IDX.person.get(owner.id), ps = [...(sv ? [sv.pa, sv.ma].map(a => a && IDX.person.get(a)).filter(Boolean) : []), ...links.filter(v => v.ro === 'par').map(v => v.x)];
      why = ps.length ? ps.map(q => whyNot(o.x, q, '')).find(Boolean) || '' : ''; }   // 고를 수 있는 것만 권한다(18차 발견 534)
    else if (o.ro === 'mykid') why = whyNot(o.x, owner, mine.sp[0] && normSex(mine.sp[0].sex) === '여' ? 'pa' : mine.sp[0] && normSex(mine.sp[0].sex) === '남' ? 'ma' : '');
    else if (o.ro === 'par') { const main = own.mode === 'kid' ? [owner] : fam().filter(q => q !== o.p && isKid(q.rel)), ws = main.map(c => whyNot(c, o.x, hintOf(o.p))); why = !main.length ? `이 가정에 ${o.p.name}님의 자녀로 적힌 분이 없어 이을 수 없습니다` : ws.every(Boolean) ? ws[0] : ''; }
    else if (o.ro === 'sib') why = anc(o.x.id).has(owner.id) || anc(owner.id).has(o.x.id) || G.mate.get(o.x.id) === owner.id ? `${o.x.name}님은 가족 관계에서 ${owner.name}님의 형제자매가 아닙니다(부모 · 자녀 · 배우자)` : '';
    else if (o.ro === 'up' && H) why = whyNot(H, o.x, hintOf(o.p));
    if (why) return again(`${why}. 줄은 그대로 두었습니다.`);
  }
  /* 여기서부터 적던 것을 바꾼다 — 저장을 끝내지 못하면(뒤의 창에서 "계속 적기" · 막힘) 모두 되돌려, 적은 줄이 적은 그대로 남게 한다(18차 발견 518) */
  { const s0 = { fam: d.fam.slice(), sp: mine.sp.slice(), kids: mine.kids.slice(), ad: (d.adopted || []).slice(), after: (d.after || []).slice(), touched: Object.assign({}, own.touched), have: picks.filter(o => o.how === 'have').map(o => [o.x, Object.assign({}, o.x)]) };
    own.undo.push(() => { d.fam = s0.fam; mine.sp = s0.sp; mine.kids = s0.kids; d.adopted = s0.ad; d.after = s0.after; own.touched = s0.touched; s0.have.forEach(([x, v]) => { Object.keys(x).forEach(k => { delete x[k]; }); Object.assign(x, v); }); }); }
  const after = d.after || (d.after = []), sibs = [];
  const link = (cid, pid, hint) => after.push(() => { const c = IDX.person.get(cid), q = IDX.person.get(pid); if (!c || !q || c === q || c.pa === q.id || c.ma === q.id || (kinGraph().par.get(c.id) || new Set()).has(q.id)) return; const k = slotOf(q, hint); if (!k || c[k] || gPar(c, q, k) || gapOver15(q.birth, c.birth, q.lunar, c.lunar) === false) return; linkParent(c, k, q, true); });
  const fill = (xid, t) => after.push(() => { const X = IDX.person.get(xid); if (!X) return; let ch = false; ['sex', 'birth', 'phone', 'faith', 'office', 'job', 'religion'].forEach(k => { if (t[k] && !X[k]) { X[k] = t[k]; if (k === 'birth') X.lunar = !!t.lunar; ch = true; } }); if (t.note) { const n0 = X.note || ''; X.note = addNote(n0, t.note); if (X.note !== n0) ch = true; } if (ch) { const h = IDX.house.get(X.hid); if (h) h.updated = nowISO(); } });
  const drop = p => { d.fam = d.fam.filter(q => q !== p); mine.sp = mine.sp.filter(q => q !== p); mine.kids = mine.kids.filter(q => q !== p); };
  /* 부모(par · up)를 먼저 — 그 줄이 빠진 뒤의 가정을 보고 자녀 · 형제자매를 잇는다 */
  picks.sort((a, b) => (/^(par|up)$/.test(b.ro) ? 1 : 0) - (/^(par|up)$/.test(a.ro) ? 1 : 0)).forEach(o => { const p = o.p, x = o.x;
    if (o.how === 'skip') { d.dirLink = [...(d.dirLink || []), { nm: p.name, bd: (x && x.birth) || p.birth || '', at: x ? x.dept : '', rel: (d.own && d.own.typed[p.id]) || relWord(p.rel) || '가족' }]; return drop(p); }   // 부서 계정: 같은 분이면 줄을 만들지 않는다(잇기는 전체 담당자가)
    if (o.how === 'have') {   // 이 가정에 이미 있는 줄: 적은 것으로 그 줄의 빈 칸만 채우고 새 줄은 넣지 않는다. 연도만 적혀 있던 생년월일은 더 자세히 적은 것으로(533). 주인의 배우자 · 자녀로 적은 것이면 그 줄이 그 자리를 맡는다
      ['sex', 'birth', 'phone', 'faith', 'office', 'job', 'religion', 'note'].forEach(k => { if (k === 'note' && p.note && x.note) { x.note = addNote(x.note, p.note); return; } if (p[k] && (!x[k] || (k === 'birth' && x.birth.length < p.birth.length && p.birth.startsWith(x.birth) && !(x.lunar && !p.lunar) /* 음력으로 적힌 해를 양력 날짜로 바꾸지 않는다(19차 발견 583) */))) { x[k] = p[k]; if (k === 'birth') x.lunar = !!p.lunar; } });
      ['sp', 'kids'].forEach(k => { const j = mine[k].indexOf(p); if (j >= 0) { mine[k][j] = x; x.rel = saidOf(p); own.touched[x.id] = true; } });
      d.fam = d.fam.filter(q => q !== p); return; }
    if (o.how === 'move') { const hs2 = o.ro === 'mykid' ? [owner, mine.sp[0]] : [head(), hsp()], c = adopt(d, x, p); adopted.add(x.id);
      /* 자녀를 자녀로 옮겨 온다(아버지 집 → 어머니 집): 옛집에서 부모로 보이던 분은, 새 집에 그 자리의 부모가 없으면 부모 카드로 남긴다(19차 발견 582) */
      if (/^(kid|mykid)$/.test(o.ro)) (G.par.get(x.id) || []).forEach(id => { const a = IDX.person.get(id), s = a && normSex(a.sex), k = s === '남' ? 'pa' : s === '여' ? 'ma' : ''; if (k && !c[k] && !hs2.some(q => q && q !== p && normSex(q.sex) === s)) { c[k] = a.id; c[k + 'By'] = ''; } }); ['sp', 'kids'].forEach(k => { const j = mine[k].indexOf(p); if (j >= 0) mine[k][j] = c; });
      own.touched[c.id] = true; if (p.id in own.typed) own.typed[c.id] = own.typed[p.id]; return; }
    const H = head(), M = hsp();
    if (o.ro === 'par') fam().filter(q => q !== p && (isKid(q.rel) || (q === owner && own.mode === 'kid'))).forEach(k => link(k.id, x.id, hintOf(p)));
    else if (o.ro === 'up') { if (H) link(H.id, x.id, hintOf(p)); }
    else if (o.ro === 'mykid') { link(x.id, owner.id, mine.sp[0] && normSex(mine.sp[0].sex) === '여' ? 'pa' : mine.sp[0] && normSex(mine.sp[0].sex) === '남' ? 'ma' : ''); if (mine.sp[0]) link(x.id, mine.sp[0].id); }
    else if (o.ro === 'kid') { if (H && H !== p) { link(x.id, H.id, mHint(H, M, p)); if (M && M !== p) link(x.id, M.id); } else sibs.push(x.id); }
    else if (o.ro === 'sib') after.push(() => { const X = IDX.person.get(x.id), O = IDX.person.get(owner.id), A = X && kinGraph().par.get(X.id) || new Set(), B = O && kinGraph().par.get(O.id) || new Set(); if (!X || !O || [...A].some(a => B.has(a)) || (X.links || []).includes('sb~' + O.id)) return; X.links = capLinks((X.links || []).concat('sb~' + O.id)); const h = IDX.house.get(X.hid); if (h) h.updated = nowISO(); });
    fill(x.id, p); drop(p);
  });
  /* 부모 카드가 없는 가정에서 형제자매로 적은 분: 주인에게 이어 둔 부모가 있으면 같은 부모로 잇는다(나이가 맞을 때만 — 472) */
  if (sibs.length) after.push(() => { const o = IDX.person.get(owner.id); if (!o) return; sibs.forEach(id => { const X = IDX.person.get(id); if (!X || X === o) return; ['pa', 'ma'].forEach(k => { const q = o[k] && IDX.person.get(o[k]); if (q && q !== X && !X[k] && X.pa !== q.id && X.ma !== q.id && gapOver15(q.birth, X.birth, q.lunar, X.lunar) !== false && !(kinGraph().par.get(X.id) || new Set()).has(q.id)) linkParent(X, k, q, true); }); if (!sibBad(o, X)) linkSib(X, o); }); });
  if (own.mine && !mine.sp.length && !mine.kids.length) delete own.mine;
  return true;
}
/* 가족 줄 합치기: 같은 분이 한 가정에 두 줄로 적혀 있을 때 손으로 한 줄로(원칙 3 — 이름 끝에 A가 붙은 줄과 안 붙은 줄). 남기는 줄에 적힌 것이 우선 */
async function twinMerge(hid, mid) {
  const fam = famOf(hid).filter(q => !q.shadow); if (fam.length < 2) return toast('가족이 한 분뿐입니다.', 'bad');
  const tw = famTwins().find(t => t.a.hid === hid), a0 = tw && tw.sure ? tw.a.id : mid, b0 = tw && tw.sure ? tw.b.id : '';   // 관계가 다르게 적힌 약한 짝(세대주와 자녀 …)은 미리 고르지 않는다(18차 발견 547)   // 같은 분으로 보이는 짝이 없으면 없앨 줄을 미리 고르지 않는다 — 멀쩡한 부부가 골라져 있지 않게(17차 발견 438)
  const line = q => [q.name, q.rel, q.birth || '생년월일 없음', q.office, q.phone].filter(Boolean).join(' · '), opts = (on, blank) => (blank ? `<option value=""${on ? '' : ' selected'}>— 고르세요 —</option>` : '') + fam.map(q => `<option value="${q.id}"${q.id === on ? ' selected' : ''}>${esc(line(q))}</option>`).join('');
  const r = await new Promise(done => {
    openModal(`<h2>가족 줄 합치기</h2><div class="modal-body"><p>같은 분이 두 줄로 적혀 있을 때 한 줄로 합칩니다. <b>남기는 줄에 적힌 것이 우선</b>이고, 빈 칸만 다른 줄에서 채웁니다. 서로 다른 생년월일 · 휴대폰은 기타에 남깁니다.</p><div class="form2"><label>남길 줄 <select id="tw-a" class="f">${opts(a0)}</select></label><label>없앨 줄 <select id="tw-b" class="f">${opts(b0, true)}</select></label></div><div class="hint tw-hint" id="tw-hint">&nbsp;</div></div><div class="modal-btns"><button class="btn primary" id="tw-go">한 줄로 합치기</button><button class="btn ghost" id="tw-x">닫기</button></div>`);
    modalResolve = done; $('#tw-x').onclick = () => closeModal(null);
    const hint = () => { const A = IDX.person.get($('#tw-a').value), B = IDX.person.get($('#tw-b').value); $('#tw-hint').textContent = A && B && A !== B && nameKey(A) !== nameKey(B) ? '이름이 다릅니다. 같은 분인가요?' : A && B && A !== B && lunOdd(A, B) ? '생년월일의 음 · 양이 다릅니다. 같은 분인가요?' : A && B && A !== B && A.rel && B.rel && A.rel !== B.rel ? '관계가 다릅니다. 같은 분인가요?' : '\u00a0'; };   /* 끝의 구분 글자(A · B)만 달라도 알린다 · 좁은 화면에서 한 줄(18차 발견 547 · 549) */ $('#tw-a').onchange = $('#tw-b').onchange = hint; hint();
    $('#tw-go').onclick = () => { const a = $('#tw-a').value, b2 = $('#tw-b').value; if (!b2) return toast('없앨 줄을 골라 주세요.', 'bad'); if (a === b2) return toast('서로 다른 두 줄을 골라 주세요.', 'bad'); closeModal([a, b2]); };
  });
  if (!r) return; const A = IDX.person.get(r[0]), B = IDX.person.get(r[1]); if (!A || !B) return;
  if (!A.rel && B.rel) A.rel = B.rel;   // 가족사항에 적혀 있던 관계는 남는 줄로
  if (await mergePeople(A.id, [B.id])) afterStructure(hid, A.id, '한 줄로 합쳤습니다.');
}
/* ---------- 누름 동작 ---------- */
const ACT = {
  'go-data': () => go('load'),
  'new-card': async (el, ev, fill) => {   // fill: 다른 화면에서 채워 여는 새 카드(둘째 자리에는 누름 자체가 온다)
    if (!(await guard())) return;
    const h = H0(), p = P0(); p.hid = h.id; if (ME.all) { p.rel = '세대주'; if (S.side === 'e' && S.fDept) p.dept = S.fDept; } else p.dept = [S.fDept].concat(ME.depts).find(d => d && ME.depts.includes(d)) || ME.dept;   // 부서만 보는 분이 적는 카드는 맡은 부서 사람(둘 이상이면 고른 부서, 안 골랐으면 첫 부서). 전체 계정이 교육부 쪽에서 부서를 골라 두었으면 그 부서
    if (fill) Object.assign(p, fill); else p.name = nameSought();   // fill = 주일 보고서의 새친구 줄(js/books.js newcFill)
    // 찾던 이름이 없어서 새로 적는 카드(2026-12-22 교역자)
    S.prev = S.editing ? S.prev : { hid: S.hid, mid: S.mid }; /* 보던 가정과 보던 사람을 함께 기억한다 — 취소하면 그 사람의 카드로(세대주 카드나 반대쪽으로 넘어가지 않게) */ S.draft = { h, fam: [p], visits: [], isNew: true }; spareRows(S.draft); S.hid = h.id; S.mid = p.id; S.editing = true; S.dirty = !!fill;
    if (S.view !== 'card') { S.view = 'card'; render(); } else { renderCard(); markList(); }
    $('#pane-card').scrollTop = 0; focusSel(`[data-b="p|${p.id}|no"]`); if (p.name) { const el = $(`[data-b="p|${p.id}|name"]`); if (el) afterField(el); }
  },
  edit: () => startEdit(),
  'kin-open': el => openHouse(el.dataset.hid, el.dataset.mid),
  'kin-pane': () => { if (S.mid && IDX.person.get(S.mid)) openKinPane(S.mid); },
  /* 가계도: 맨 윗대 어른부터 아래로 다섯 대까지 그림으로(부부는 한 칸, 그 아래 자녀). 이름을 누르면 그분의 카드로 */
  'kin-tree': async () => {
    const me = IDX.person.get(S.mid); if (!me) return; const one = (q, cls) => (q ? `<button type="button" class="ftp${q.id === me.id ? ' me' : ''}${q.status !== '재적' ? ' off' : ''} ${cls || ''}" data-ft="${q.id}" title="${esc([q.birth, q.dept, q.status !== '재적' ? q.status : '', houseName(q.hid) + ' 가정'].filter(Boolean).join(' · '))}"><b>${ripMark(q)}${esc(q.name)}</b><small>${esc([q.office, faithKind(q.faith)].filter(Boolean).join(' · ') || (isNon(q) ? q.status : q.dept || ''))}</small></button>` : '<span class="ftp none"><b>부모 미상</b><small>카드가 이어져 있지 않음</small></span>');
    const half = kn => `<span class="ftp none"><b>한쪽 부모 미확인</b><small>${esc(kn.sex === '여' ? '어머니' : '아버지')} ${esc(kn.name)} 카드만 이어짐</small></span>`;
    const pair = t => `<span class="ftp none"><b>${esc(t.pair.map(q => q.name).join(' · '))}의 자녀</b>${t.not ? `<small>${esc(t.not.name)}의 자녀로 이어져 있지 않음</small>` : ''}</span>`;
    const node = t => `<li><div class="ftn">${!t.p && t.pair ? pair(t) : !t.p && t.known ? half(t.known) : one(t.p)}${t.mate ? one(t.mate, 'mate') : ''}</div>${t.lone ? '<div class="ftop">배우자 확인 필요</div>' : ''}${t.op ? `<div class="ftop">${t.op.map(q => `${q.sex === '여' ? '어머니' : q.sex === '남' ? '아버지' : '부모'} ${one(q, 'sm')}`).join(' ')}</div>` : ''}${t.kids.length ? `<ul>${t.kids.map(node).join('')}</ul>` : t.more ? '<div class="ftmore">… 아래 세대가 더 있습니다</div>' : ''}</li>`;
    const trees = kinTrees(me.id), pick = await new Promise(res => { openModal(`<h2>${esc(me.name)}의 가계도</h2><div class="modal-body"><p class="hint">맨 윗대 어른부터 아래로 다섯 대까지입니다. 부부는 한 칸에, 그 아래가 자녀입니다. 흐린 이름은 재적이 아닌 분. 이름을 누르면 그분의 카드가 열립니다.</p>${trees.map(t => `${t.title ? `<h3 class="fth">${t.title}</h3>` : ''}<div class="ftwrap"><div class="ft"><ul>${node(t.root)}</ul></div></div>`).join('')}</div><div class="modal-btns"><button class="btn" id="ft-print">인쇄</button><button class="btn ghost" id="ft-x">닫기</button></div>`, true); modalResolve = res;
      /* 사진이 있는 분은 이름 위에 작게(손에 있는 것은 바로, 없는 것은 읽어 와서). jobs: 읽는 중인 사진 — 인쇄는 이것이 다 끝난 뒤에 한다(9차 발견 147) */
      const jobs = new Map(), late = ms => new Promise(r => setTimeout(() => r(null), ms));
      /* 사진 글을 받았어도 브라우저가 그림으로 읽어 내지 못하면(깨진 자료) 빠진 사진으로 센다 — 깨진 그림 표시를 넣지 않고, 손에 든 깨진 자료는 버려 다음에 다시 읽게 한다(10차 발견 215) */
      const drawn = src => new Promise(r => { const im = new Image(); im.onload = () => r(im.naturalWidth > 0); im.onerror = () => r(false); im.src = src; });
      const loadPh = b => { const q = IDX.person.get(b.dataset.ft); if (!q || !q.photo) return; jobs.set(b, (async () => { let data = null; try { data = await Promise.race([photoData(q), late(8000)]); } catch (e) { data = null; } if (data && !(await Promise.race([drawn(data), late(8000)]))) { PHOTO.cache.delete(q.id); data = null; } if (data && b.isConnected && !b.querySelector('.ftimg')) b.insertAdjacentHTML('afterbegin', `<img class="ftimg" src="${data}" alt="">`); return !!data; })()); };
      $('#modal').querySelectorAll('[data-ft]').forEach(loadPh);
      /* 열자마자 기준이 되는 분이 보이게: 그림 안쪽의 가로 자리만 그분 가운데로(인쇄 배치는 그대로 — 15차 발견 400) */
      { const meB = $('#modal .ftp.me'); let sc = meB && meB.parentElement; while (sc && sc !== document.body && !(sc.scrollWidth > sc.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(sc).overflowX))) sc = sc.parentElement;
        if (meB && sc && sc !== document.body) { const a = sc.getBoundingClientRect(), r = meB.getBoundingClientRect(); sc.scrollLeft += (r.left + r.width / 2) - (a.left + a.width / 2); } }
      $('#ft-print').onclick = async () => { const bt = $('#ft-print'); if (!bt || bt.disabled) return; bt.disabled = true; bt.setAttribute('aria-busy', 'true');
        let got = await Promise.all([...jobs.values()]); const bad = [...jobs.keys()].filter((b, i) => !got[i]); if (bad.length) { bad.forEach(loadPh); got = await Promise.all(bad.map(b => jobs.get(b))); }   // 읽지 못한 사진은 한 번 더 읽어 본다
        if (!bt.isConnected) return; bt.disabled = false; bt.removeAttribute('aria-busy'); const miss = bad.length ? got.filter(v => !v).length : 0;
        if (miss) toast(`사진 ${miss}장을 읽지 못해 그 사진은 빼고 인쇄합니다. 인쇄를 다시 누르면 한 번 더 읽어 봅니다.`, 'bad');
        printDoc(`<section class="pft"><h1>${esc(me.name)}의 가계도</h1>${[...$('#modal').querySelectorAll('.fth, .ftwrap .ft')].map(el => (el.classList.contains('fth') ? el.outerHTML : `<div class="ft">${el.innerHTML}</div>`)).join('')}<div class="pfoot">${esc(DB.church)} · 출력 ${today()}${miss ? ` · 사진 ${miss}장은 읽지 못해 빠졌습니다` : ''}</div></section>`, true); };
      $('#ft-x').onclick = () => closeModal(null); $('#modal').querySelectorAll('[data-ft]').forEach(b => { b.onclick = () => closeModal(b.dataset.ft); }); });
    const q = pick && IDX.person.get(pick); if (q) openHouse(q.hid, q.id);
  },
  /* 부모 카드 잇기: 다른 가정에 있는 아버지 · 어머니의 카드를 골라 이어 둔다(자기 후손을 부모로 이을 수는 없다) */
  /* 외손자 · 외손녀로 적힌 분에게 그 집의 아들(이나 며느리)을 부모로 이으려 하면 가족사항과 어긋난다 → 먼저 묻고, 이으면 관계도 손자 · 손녀로 고친다(호칭과 근거가 함께 바뀌게 — 10차 발견 217) */
  kinLinkOK: async (p, k, q) => { const to = kinLinkBad(p, k, q); if (!to) return true;
    const a = await ask('가족사항과 어긋납니다', `<p><b>${esc(p.name)}</b>님은 가족사항에 <b>${esc(p.rel)}</b>(으)로 적혀 있습니다 — 어머니가 이 집의 딸이라는 뜻입니다.</p><p><b>${esc(q.name)}</b>(${esc(q.rel)})을(를) ${k === 'pa' ? '아버지' : '어머니'}로 이으면 이 집의 친손주가 됩니다. 그렇게 이으려면 관계도 <b>${esc(to)}</b>(으)로 고칩니다.</p>`, [{ label: `잇고 관계를 ${to}(으)로 고치기`, cls: 'primary', val: 1 }, { label: '취소', cls: 'ghost', val: null }]);
    return a ? { to } : false; },   // 관계는 잇기가 된 뒤에만 고친다 — 잇기를 거절하면 관계도 그대로(11차 발견 251)
  /* 다른 가정의 부모 · 형제자매 카드 잇기: 단추 셋을 하나로(2026-12-25 교역자: "가족관계 카드 잇기 단추는 더 압축할 수도 있을거 같고요") */
  'kin-join': el => popMenu(el, [...el.dataset.k.split(',').filter(Boolean).map(k => ({ label: `${k === 'pa' ? '아버지' : '어머니'} 카드 잇기`, run: () => ACT['kin-link']({ dataset: { k } }) })), { label: '형제자매 카드 잇기', run: () => ACT['kin-sib']() }, { label: '자녀 카드 잇기', run: () => ACT['kin-kid']() }]),
  'kin-link': async el => { const p = IDX.person.get(S.mid), k = el.dataset.k; if (!p || !ME.all) return; const id = await pickPerson(`${p.name}의 ${k === 'pa' ? '아버지' : '어머니'} 카드를 고르세요`, p.id), q = id && IDX.person.get(id); const okv = q && (await ACT.kinLinkOK(p, k, q)); if (!okv) return;
    const r = linkParent(p, k, q, true); if (r.bad) return toast(r.mate ? `${q.name}님은 이미 배우자 ${r.mate}님의 부모로 이어져 있습니다 — 잘못 이은 쪽을 먼저 끊어 주세요.` : r.same ? `${q.name} 카드는 이미 ${p.name}의 ${k === 'pa' ? '어머니' : '아버지'}로 이어져 있어 ${k === 'pa' ? '아버지' : '어머니'}로 또 이을 수 없습니다.` : `${q.name}은(는) ${p.name}의 자녀 · 손주로 이어져 있어 부모로 이을 수 없습니다.`, 'bad'); if (okv.to) p.rel = okv.to;   // 고른 분만 잇는다 — 그분의 지금 배우자는 친부모가 아닐 수 있다(재혼). 맞으면 옆의 단추로 따로 잇는다
    const ok = await commit(); keepScroll(renderCard); if (ok) toast(`${p.name}의 ${k === 'pa' ? '아버지' : '어머니'} 카드로 ${q.name}을(를) 이었습니다.`); },
  'kin-sug': async el => { const p = IDX.person.get(S.mid), k = el.dataset.k, q = IDX.person.get(el.dataset.id); if (!p || !q || !ME.all) return; const okv = await ACT.kinLinkOK(p, k, q); if (!okv) return; const r = linkParent(p, k, q, true); if (r.bad) return toast(r.mate ? `${q.name}님은 이미 배우자 ${r.mate}님의 부모로 이어져 있습니다 — 잘못 이은 쪽을 먼저 끊어 주세요.` : r.same ? `${q.name} 카드는 이미 ${p.name}의 ${k === 'pa' ? '어머니' : '아버지'}로 이어져 있어 ${k === 'pa' ? '아버지' : '어머니'}로 또 이을 수 없습니다.` : `${q.name}은(는) ${p.name}의 자녀 · 손주로 이어져 있어 부모로 이을 수 없습니다.`, 'bad'); if (okv.to) p.rel = okv.to; const ok = await commit(); keepScroll(renderCard); if (ok) toast(`${p.name}의 ${k === 'pa' ? '아버지' : '어머니'} 카드로 ${q.name}을(를) 이었습니다.`); },
  /* 분가한 형제자매: 카드를 골라 잇는다. 한쪽에만 부모 카드가 있으면 그 부모를 함께 이을지 묻는다(재혼 가정일 수 있어 저절로 하지 않는다) */
  'kin-sib': async () => { const p = IDX.person.get(S.mid); if (!p || !ME.all) return; const id = await pickPerson(`${p.name}의 형제자매 카드를 고르세요`, p.id), q = id && IDX.person.get(id); if (!q) return;
    const why = sibBad(p, q); if (why) return toast(`${why}.`, 'bad', 7000);
    const A = sibParents(p), B = sibParents(q), give = A.length && !B.length ? [q, A] : B.length && !A.length ? [p, B] : null; let ps = give ? give[1].filter(a => normSex(a.sex) && gapOver15(a.birth, give[0].birth, a.lunar, give[0].lunar) !== false) : [], how = 'sib';
    if (ps.length) { how = await ask(`${p.name} · ${q.name} — 형제자매로 잇기`, `<p>${esc((give[0] === q ? p : q).name)}님에게는 부모 카드(<b>${esc(ps.map(a => a.name).join(' · '))}</b>)가 이어져 있습니다. ${esc(give[0].name)}님도 같은 부모이면 함께 이어 둡니다.</p>`, [{ label: '부모 카드도 함께 잇기', cls: 'primary', val: 'par' }, { label: '형제자매로만 잇기', val: 'sib' }, { label: '취소', cls: 'ghost', val: null }]); if (!how) return; }
    if (how === 'par') { for (const a of ps) { const r = linkParent(give[0], normSex(a.sex) === '남' ? 'pa' : 'ma', a, true); if (r.bad) return toast(`${a.name}님을 ${give[0].name}님의 부모로 이을 수 없습니다. "형제자매로만 잇기"를 골라 주세요.`, 'bad', 7000); } KINC.key = ''; } else linkSib(p, q);
    const ok = await commit(); keepScroll(renderCard); if (ok) toast(`${p.name}님과 ${q.name}님을 형제자매로 이었습니다${how === 'par' ? `(부모 카드 ${ps.map(a => a.name).join(' · ')}도 함께)` : ''}. 두 분은 지금 가정에 그대로 있습니다.`, '', 6000); },
  /* 자녀(2026-12-26 교역자: "자녀 잇기도 넣으세요"): 고른 분의 카드에 이 카드를 아버지 · 어머니로 잇는다. 배우자도 부모인지는 묻는다(재혼일 수 있다) */
  'kin-kid': async () => { const p = IDX.person.get(S.mid); if (!p || !ME.all) return; const sx = sexOf(p), k = sx === '남' ? 'pa' : sx === '여' ? 'ma' : '', o = k === 'pa' ? 'ma' : 'pa', w = x => (x === 'pa' ? '아버지' : '어머니'); if (!k) return toast(`${p.name}님의 성별을 먼저 적어 주세요. 아버지인지 어머니인지 알아야 이을 수 있습니다.`, 'bad', 6000);
    const id = await pickPerson(`${p.name}의 자녀 카드를 고르세요`, p.id), q = id && IDX.person.get(id); if (!q) return; const G = kinGraph(), par = G.par.get(q.id) || new Set(), ask1 = candSays(q, k);
    if (par.has(p.id) && !ask1) return toast(`${q.name}님은 이미 ${p.name}님의 자녀로 이어져 있습니다.`); if (G.mate.get(p.id) === q.id) return toast(`${q.name}님은 ${p.name}님의 배우자입니다.`, 'bad', 6000);
    if (gapOver15(p.birth, q.birth, p.lunar, q.lunar) === false) return toast(`${q.name}님은 ${p.name}님과 나이 차이가 열다섯 살이 안 되어 자녀로 이을 수 없습니다. 생년월일을 확인해 주세요.`, 'bad', 7000);
    const cur = q[k] && q[k] !== p.id && IDX.person.get(q[k]); if (cur && !(await confirmBox(`${w(k)} 카드를 바꿀까요?`, `<p><b>${esc(q.name)}</b>님에게는 이미 ${w(k)} 카드(<b>${esc(cur.name)}</b>)가 이어져 있습니다. <b>${esc(p.name)}</b>님으로 바꿉니다.</p>`, '바꾸기'))) return;
    const okv = await ACT.kinLinkOK(q, k, p); if (!okv) return; const m = IDX.person.get(G.mate.get(p.id) || ''); let two = false;
    if (m && m.id !== q.id && !par.has(m.id) && !(q[o] && IDX.person.get(q[o])) && sexOf(m) && sexOf(m) !== sx && gapOver15(m.birth, q.birth, m.lunar, q.lunar) !== false) { const a = await ask(`${q.name}님을 자녀로 잇기`, `<p>배우자 <b>${esc(m.name)}</b>님도 ${esc(q.name)}님의 ${w(o)}이면 함께 이어 둡니다.</p>`, [{ label: `${m.name}님도 함께 잇기`, cls: 'primary', val: 'two' }, { label: `${p.name}님만 잇기`, val: 'one' }, { label: '취소', cls: 'ghost', val: null }]); if (!a) return; two = a === 'two'; }
    const c = IDX.person.get(q.id), me = IDX.person.get(p.id); if (!c || !me) return; const r = linkParent(c, k, me, true); if (r.bad) return toast(r.mate ? `${p.name}님은 이미 배우자 ${r.mate}님의 부모로 이어져 있습니다. 잘못 이은 쪽을 먼저 끊어 주세요.` : r.same ? `${p.name}님은 이미 ${c.name}님의 ${w(o)}로 이어져 있습니다.` : `${c.name}님은 ${p.name}님의 부모 · 조부모로 이어져 있어 자녀로 이을 수 없습니다.`, 'bad', 7000);
    if (okv.to) c.rel = okv.to; const m2 = two && IDX.person.get(m.id), also = !!m2 && !linkParent(c, o, m2, true).bad; const ok = await commit(); keepScroll(renderCard); if (ok) toast(`${c.name}님을 ${me.name}님${also ? ` · ${m2.name}님` : ''}의 자녀로 이었습니다.${c.hid === me.hid ? '' : ' 두 분은 지금 가정에 그대로 있습니다.'}`, '', 6000); },
  'kin-unsib': async el => { const p = IDX.person.get(S.mid), q = IDX.person.get(el.dataset.id); if (!p || !q || !ME.all) return; unlinkSib(p, q); const ok = await commit(); keepScroll(renderCard); if (ok) toast(`${q.name}님과의 형제자매 연결을 끊었습니다.`); },
  'kin-unlink': async el => { const p = IDX.person.get(S.mid), k = el.dataset.k; if (!p || !ME.all) return; p[k] = ''; p[k + 'By'] = ''; const h = IDX.house.get(p.hid); if (h) h.updated = nowISO(); await commit(); keepScroll(renderCard); },
  /* 인도자 이름을 누르면 그분의 카드로. 이름 뒤에 붙은 직분("김인도 집사")은 떼고 찾는다. 같은 이름이 여럿이면 왼쪽 목록에 추려 보여 주고 고르게 한다 */
  'open-guide': async el => {
    const raw = String(el.dataset.name || '').trim(), sq = v => String(v || '').replace(/\s/g, ''), bare = sq(raw.replace(/[(（]\s*([A-Za-z]|\d{1,2})\s*(?:[·,/]?\s*[가-힣]{2,5})?\s*[)）]/g, '$1').replace(/[(（][^)）]*[)）]/g, ''));   /* '가도움(B)'의 B는 동명이인을 가르는 글자다(19차 발견 589) */   // "가도움(집사)"의 괄호는 뗀다
    const who = bare.replace(/(원로|은퇴|명예|시무|담임|부)?(목사|전도사|강도사|선교사|장로|안수집사|서리집사|권사|집사|성도|사모|청년|형제|자매|선생|교사|목자|구역장|셀장|순장|부장|회장|총무|간사|팀장|리더)님?$/, '') || bare;
    /* 이름이 인도자 칸의 글과 같거나, 그 글이 "이름 + 직분"인 사람(가장 긴 이름부터). 지금 계정이 볼 수 있는 카드만 */
    let L = DB.people.filter(q => !q.shadow && q.name && (sq(q.name) === bare || sq(q.name) === who));
    /* 이름 뒤에 붙은 것이 직분 · 호칭(한글)일 때만 앞의 이름으로 찾는다 — "신해서B"의 B는 예전에 동명이인을 가르던 표시라, 지금 한 분 남은 "신해서"를 열지 않는다(15차 발견 387) */
    /* 앞글자만 같은 카드는 열지 않는다 — '가길순'을 적었는데 '가길' 카드가 열리지 않게(18차 발견 568) */
    if (L.length === 1) return openHouse(L[0].hid, L[0].id);
    if (!L.length) return toast(/[A-Za-z0-9]$/.test(bare) ? `${raw}(으)로 확인된 카드가 없습니다.` : ME.all ? `교적부에 "${who}" 카드가 없습니다.` : `이 계정에서 볼 수 있는 카드에는 "${who}"이(가) 없습니다.`);
    const pick = await ask(`"${who}" — 같은 이름이 ${L.length}명입니다`, '<p>어느 분의 카드를 열까요?</p>', [...L.slice(0, 12).map(q => ({ label: [q.birth || '생년월일 없음', q.no && `번호 ${q.no}`, q.dept, q.status !== '재적' && q.status, `${houseName(q.hid)} 가정${q.rel ? '의 ' + q.rel : ''}`].filter(Boolean).join(' · '), val: q.id })), { label: '취소', cls: 'ghost', val: null }]);
    const q = pick && IDX.person.get(pick); if (q) openHouse(q.hid, q.id);
  },
  cancel: () => { cancelEdit(); },
  save: () => { saveCard(); },
  'save-next': () => { saveCard(true); },
  back: async () => { if (!(await guard())) return; S.hid = null; renderCard(); markList(); },
  /* 직업 칸이 학교로 저장되는지 직장으로 저장되는지 그 자리에서 바꾼다 — 적어 둔 글도 함께 옮긴다(18차 발견 564의 남은 부분) */
  'job-kind': el => { const d = S.draft, p = d && d.fam.find(q => q.id === el.dataset.mid); if (!p) return; const from = d.jobK[p.id], to = from === 'school' ? 'job' : 'school'; if (p[from] && p[to]) return toast('학교와 직장이 모두 적혀 있습니다. 그분의 카드에서 고쳐 주세요.', 'bad'); p[to] = p[to] || p[from] || ''; p[from] = ''; d.jobK[p.id] = to; S.dirty = true; keepScroll(renderCard); focusSel(`[data-b="p|${p.id}|${to}"]`); },
  'add-person': () => {   // 비어 있는 가족 줄로 가고, 없으면 새 줄을 만든다
    const d = S.draft; let p = d.fam.find(x => x.id !== S.mid && !x.shadow && blankPerson(x));
    if (!p) { p = P0(); p.hid = d.h.id; d.fam.push(p); keepScroll(renderCard); }
    focusSel(`[data-b="p|${p.id}|name"]`); return p;
  },
  /* 카드가 없는 가족(비교인 · 타교인)의 교적 상태는 가족 줄에서 바꾼다 */
  'fam-status': el => { const p = S.draft && S.draft.fam.find(x => x.id === el.dataset.mid); if (!p) return; popMenu(el, [...['재적', '비교인', '타교인', '이명', '전출', '소천'].filter(s => s !== p.status).map(s => ({ label: `${s}${s === '전출' ? '로' : '으로'}`, run: () => { if (!S.draft) return; setBound(`p|${p.id}|status`, s); const b = $(`#pane-card .stb[data-mid="${p.id}"]`); if (b) { b.textContent = s; b.focus({ preventScroll: true }); } } })), { label: '이 줄 지우기', danger: true, run: () => ACT['del-person'](el) }]); },
  'del-person': async el => {
    const id = el.closest('tr').dataset.mid, d = S.draft, p = d.fam.find(x => x.id === id); if (!p) return;
    if (IDX.person.get(id) && !(d.adopted || []).includes(id) && !(await confirmBox(`${p.name || '이 사람'}의 기록을 지울까요?`, '<p>교적에서 완전히 지웁니다. <b>다른 교회로 옮겼거나 소천하신 분은 지우지 말고</b>, 그분 카드의 "상태"를 이명 · 전출 · 소천 · 제적으로 바꿔 주세요.</p><p>저장을 눌러야 실제로 지워집니다.</p>', '이 줄 지우기', true))) return;
    d.fam = d.fam.filter(x => x.id !== id); if (d.adopted) d.adopted = d.adopted.filter(x => x !== id); S.dirty = true; keepScroll(renderCard);
  },
  lunar: el => { const p = S.draft.fam.find(x => x.id === el.dataset.id); if (!p) return; p.lunar = !p.lunar; S.dirty = true; (S.draft.lunSet = S.draft.lunSet || {})[p.id] = true; if (p.id === S.mid) drawHint(); el.classList.toggle('on', p.lunar); el.textContent = p.lunar ? '음' : '양'; el.setAttribute('aria-pressed', p.lunar); },
  'pray-today': () => {   // 때마다 생기는 기도제목: 맨 위에 "26.12.20 "을 넣고 그 뒤에서 적게 한다(최근 것이 위)
    if (!S.editing || !S.draft) return; const t = $(`#pane-card [data-b="p|${S.mid}|prayT"]`); if (!t) return;
    const d = today(), tag = `${d.slice(2, 4)}.${+d.slice(5, 7)}.${+d.slice(8)} `; t.value = tag + (t.value ? '\n' + t.value : ''); setBound(t.dataset.b, t.value); grow(t); t.focus(); t.setSelectionRange(tag.length, tag.length);
  },
  'add-visit': () => {
    if (!ME.all) return; if (!S.editing) startEdit(); if (!S.draft) return;
    const v = V0(S.draft.h.id); v.date = v.auto = today(); S.draft.visits.push(v); S.dirty = true; keepScroll(renderCard); focusSel(`[data-b="v|${v.id}|date"]`);
  },
  'del-visit': el => { const id = el.closest('tr').dataset.vid; S.draft.visits = S.draft.visits.filter(v => v.id !== id); S.dirty = true; keepScroll(renderCard); },
  'print-card': async () => { if (scanPrint()) return; const p = IDX.person.get(S.mid), ph = p && p.photo ? await photoData(p).catch(() => null) : null; printDoc(cardPrintHTML(S.hid, S.mid, ph), true); },
  'dup-open': (el, ev, pid) => {   // 새 카드에 적던 것을 버리지 않고, 이미 있는 그 사람의 카드에 이어 적는다
    const x = IDX.person.get(pid || el.dataset.id), d = S.draft; if (!x) return;
    { const t = d && d.isNew ? d.fam.find(q => q.id === S.mid) : null, tb = t ? normDate(t.birth) : '', ts = t ? normSex(t.sex) : '';
      const why = !t ? '' : ts && normSex(x.sex) && ts !== normSex(x.sex) ? `성별이 다릅니다(그 카드는 ${normSex(x.sex)})` : tb && x.birth && !(tb.startsWith(x.birth) || x.birth.startsWith(tb)) ? `생년월일이 다릅니다(그 카드는 ${x.birth})` : tb.length === 10 && x.birth === tb && !!x.lunar !== !!t.lunar ? `생년월일의 음 · 양이 다릅니다(그 카드는 ${x.lunar ? '음력' : '양력'})` : '';
      if (why) return toast(`${x.name}님 카드와 ${why}. 같은 분이면 적은 것을 고친 뒤 다시 눌러 주세요 — 다른 분이면 그대로 저장하면 됩니다.`, 'bad', 8000); }   // 남자로 적은 새 카드의 가족이 같은 이름의 여자 카드에 붙지 않게(18차 발견 530)
    const typed = d && d.isNew ? d.fam.find(q => q.id === S.mid) : null, th = d && d.isNew ? d.h : null, extra = d && d.isNew ? d.fam.filter(q => q !== typed && !blankPerson(q)) : [], tv = d && d.isNew ? d.visits : [];
    let later = ''; const pic = typed && d.photos && d.photos[typed.id];   // 새 카드에 넣어 둔 사진
    S.editing = false; S.draft = null; S.dirty = false; S.hid = x.hid; S.mid = x.id; startEdit();
    const me = S.draft.fam.find(q => q.id === x.id);
    if (typed) for (const k in typed) if (!['id', 'hid', 'ord', 'status', 'lunar', 'rel', 'photo'].includes(k) && typed[k] && !me[k]) me[k] = typed[k];
    if (typed && typed.birth && !x.birth) me.lunar = !!typed.lunar;   // 있던 생년월일을 두면 그 음 · 양 표시도 그대로(18차 발견 531)
    /* 새 카드에 적은 주소가 그 카드의 가정과 다르면: 혼자 있던 분은 새 주소로 바꾸고 옛 주소 · 전화를 기타에. 부모 집의 자녀이면 본가에 섞지 않고 분가할 때 새 가정의 주소로 쓴다(21차 발견 692) */
    if (!famOf(x.hid).every(q => q === x)) { S.draft.fromNew = !!(d && d.isNew) && x.rel !== '세대주' && !REL_SPOUSE.includes(x.rel); S.draft.nh = th ? { address: String(th.address || '').trim(), tel: th.tel || '', housing: th.housing || '' } : null; if (S.draft.fromNew && extra.some(q => q.rel && (OWN_RE.sp.test(relWord(q.rel)) || isKid(relWord(q.rel))))) S.draft.spTried = true;   /* 주소를 아직 안 적었어도 분가하려던 카드다(24차 발견 753) */ }
    if (th) { const na = String(th.address || '').trim(), dh = S.draft.h, far = !!na && !!String(dh.address || '').trim() && flat(na) !== flat(dh.address), solo = famOf(x.hid).length === 1, wedX = extra.some(q => q.rel && (OWN_RE.sp.test(relWord(q.rel)) || isKid(q.rel)));
      if (far && solo) { const t = lostOf(me.note, dh, th); if (t) me.note = addNote(me.note, t); dh.address = na; dh.tel = th.tel || ''; dh.housing = th.housing || ''; }
      else if (!solo && wedX && (na || th.tel)) { S.draft.nhShown = { address: na || dh.address || '', tel: th.tel || '', housing: th.housing || '' }; Object.assign(dh, S.draft.nhShown); }   // 분가할 새 가정의 주소 · 전화를 그대로 보이고, 저장할 때 본가는 원래대로 둔다(22차 발견 721)
      else if (far) later = `적은 주소(${na})는 ${houseName(x.hid)} 가정의 주소와 달라 넣지 않았습니다. 온 가족이 이사했으면 여기서 고치고, 혼자 이사했으면 분가한 뒤 고쳐 주세요.`;
      else ['address', 'tel', 'housing'].forEach(k => { if (th[k] && !dh[k]) dh[k] = th[k]; }); }
    S.draft.fam = S.draft.fam.filter(q => q.id === x.id || !blankPerson(q)); /* 새 카드로 데려온 분들(가족사항으로 데려오기)은 데려온 분으로 이어 간다 — 옛집과 이 집에 두 번 저장되지 않게(25차 발견 761) */
    if (d && d.isNew) { const D2 = S.draft, has = new Set(D2.fam.map(q => q.id)), mv = (d.adopted || []).filter(id => !has.has(id) && extra.some(q => q.id === id)); D2.adopted = mv; D2.adBase = Object.fromEntries(Object.entries(d.adBase || {}).filter(([id]) => mv.includes(id))); D2.kidAd = (d.kidAd || []).filter(k => mv.includes(k.id)); D2.linkKids = (d.linkKids || []).filter(id => id !== x.id); }
    extra.filter(q => !S.draft.fam.some(o => o.id === q.id)).forEach(q => { q.hid = x.hid; S.draft.fam.push(q); }); tv.filter(keepVisit).forEach(v => { v.hid = x.hid; if (famOf(x.hid).length > 1) v._nw = 1; S.draft.visits.push(v); }); spareRows(S.draft);
    S.dirty = true; renderCard(); if ($('#list-body')) { renderList(); markList(); } $('#pane-card').scrollTop = 0; focusSel(`[data-b="p|${x.id}|no"]`); toast(later || '이미 있던 카드에 이어 적습니다. 다 적은 뒤 저장을 누르세요.', '', later ? 8000 : undefined);
    if (pic && !x.photo) photoSave(x.id, pic);
  },
  'adopt-kids': () => {
    const d = S.draft, p = d.fam.find(x => x.id === S.mid) || d.fam[0], ts = normSex(p.sex), all = kidsOf(cleanName(p.name), new Set([...(d.adopted || []), ...(d.linkKids || [])]), ts); if (!all.length) return;
    const stay = all.filter(kidStays), kids = all.filter(x => !kidStays(x)), mates = new Set(kidMates(kids, cleanName(p.name), ts));   // 띠에 보인 분들만
    if (stay.length && !ts) return toast(`${stay.map(x => x.name).join(' · ')}님과 이으려면 아버지인지 어머니인지 알아야 합니다 — 성별을 먼저 적어 주세요.`, 'bad', 6000);
    d.linkKids = [...(d.linkKids || []), ...stay.map(x => x.id)];
    d.kidAd = [...(d.kidAd || []), ...kids.map(k => ({ id: k.id, hid: k.hid })), ...[...mates].map(k => ({ id: k.id, hid: k.hid, mate: 1 }))];
    [...kids, ...mates].forEach(k => adopt(d, k)); spareRows(d); S.dirty = true; keepScroll(renderCard); toast([kids.length + mates.size && `${kids.length + mates.size}명을 가족사항으로 데려왔습니다.`, stay.length && `${stay.map(x => x.name).join(' · ')}님은 저장할 때 자녀로 잇습니다(가정은 그대로).`].filter(Boolean).join(' '), '', stay.length ? 6000 : undefined);
  },
  'card-menu': el => {
    const p = IDX.person.get(S.mid), hid = S.hid; if (!p || p.shadow) return; const fam = famOf(hid);
    /* 제적 · 보관 · 복적(부서 계정도 자기 부서 사람은 할 수 있다) */
    const stand = async (op, msg, q) => { if (q && !(await confirmBox(q[0], q[1], q[2]))) return; setStanding([p], op); const ok = await commit(); if ($('#list-body')) renderList(); renderCard(); if (ok) toast(msg); };
    const rip = { label: `${p.name} — 소천`, run: async () => { const a = await askRip(p.name, p.birth); if (!a) return; p.status = '소천'; p.statusDate = a.date; const h = IDX.house.get(p.hid); if (h) h.updated = nowISO(); const ok = await commit(); if ($('#list-body')) renderList(); renderCard(); if (!ok) return; toast(`${p.name}님을 소천으로 바꿨습니다. 가족의 카드에는 ✝ 표시로 그대로 보입니다.`); const q = IDX.person.get(p.id), m = headGone(q) ? await headAsk(q.hid, true) : ''; if (m) { if ($('#list-body')) renderList(); renderCard(); toast(m, '', 7000); } } };   // 교적 상태 칸을 찾지 못해도 여기서 바꿀 수 있게(2026-12-20 교역자)
    const st = p.status === '재적' ? [rip, { label: `${p.name} — 제적`, run: async () => { const a = await askOut(`${p.name}님 제적`, `<b>${esc(p.name)}</b>님을`, p.birth); if (!a) return; setStanding([p], 'out', a.date, a.why); const ok = await commit(); if ($('#list-body')) renderList(); renderCard(); if (ok) toast(`${p.name}님을 제적으로 바꿨습니다. 명단 → 제적에서 볼 수 있습니다.`); } },
        { label: `${p.name} — 보관`, run: async () => { const a = await askOut(`${p.name}님 보관`, `<b>${esc(p.name)}</b>님을`, p.birth, true); if (!a) return; setStanding([p], 'out', a.date, a.why); setStanding([p], 'keep'); const ok = await commit(); if ($('#list-body')) renderList(); renderCard(); if (ok) toast(`${p.name}님을 보관으로 옮겼습니다. 명단 → 보관에서 볼 수 있습니다.`); } }]   /* 제적을 거치지 않고 한 번에(2026-12-29 교역자) */
      : p.status === '제적' ? [{ label: `${p.name} — 복적(다시 재적으로)`, run: () => stand('in', `${p.name}님을 복적했습니다.`, [`${p.name}님을 복적할까요?`, '<p>다시 재적으로 바꿉니다. 제적한 날과 까닭은 기타 칸에 남깁니다.</p>', '복적']) }, { label: `${p.name} — 보관으로`, run: () => stand('keep', `${p.name}님을 보관으로 옮겼습니다. 명단 → 보관에서 볼 수 있습니다.`, [`${p.name}님을 보관으로 옮길까요?`, '<p>제적한 지 오래된 분을 따로 치워 두는 곳입니다. 기록은 그대로 남고, 교적 카드 목록에는 나오지 않습니다. 명단 → 보관에서 보고 언제든 되돌릴 수 있습니다.</p>', '보관']) }]
      : p.status === '보관' ? [{ label: `${p.name} — 복적(다시 재적으로)`, run: () => stand('in', `${p.name}님을 복적했습니다.`, [`${p.name}님을 복적할까요?`, '<p>다시 재적으로 바꿉니다. 제적한 날과 까닭은 기타 칸에 남깁니다.</p>', '복적']) }, { label: `${p.name} — 제적 명단으로 되돌리기`, run: () => stand('back', `${p.name}님을 제적 명단으로 되돌렸습니다.`) }]
      : p.status === '소천' ? [{ label: `${p.name} — 소천 표시 취소(재적으로)`, run: () => stand('unrip', `${p.name}님의 소천 표시를 취소했습니다.`, [`${p.name}님의 소천 표시를 취소할까요?`, '<p>잘못 누른 소천 표시를 지우고 다시 재적으로 바꿉니다. 복적 기록은 남기지 않습니다.</p>', '소천 표시 취소']) }]   /* 잘못 누른 소천을 바로잡는 길(17차 발견 488) */
      : p.status === '이명' || p.status === '전출' ? [{ label: `${p.name} — 복적(다시 재적으로)`, run: () => stand('in', `${p.name}님을 복적했습니다.`, [`${p.name}님을 복적할까요?`, `<p>다시 재적으로 바꿉니다. ${p.status}한 날과 까닭은 기타 칸에 남깁니다.</p>`, '복적']) }] : [];
    if (!ME.all) return st.length ? popMenu(el, st) : toast('이 카드에서 할 수 있는 정리가 없습니다.');
    popMenu(el, [...st,
      ...(fam.some(q => q.rel === '세대주') && headCan(hid).length ? [{ label: '세대주 바꾸기', run: async () => { const m = await headAsk(hid); if (!m) return; if ($('#list-body')) renderList(); renderCard(); toast(m, '', 7000); } }] : []),
      { label: `${p.name} — 새 가정으로 분가`, run: async () => {
        if (fam.length < 2) return toast('혼자 있는 가정은 분가할 수 없습니다.', 'bad');
        const withP = splitWith(p), stayP = splitStay(p), Gm = kinGraph().mate, ps = normSex(p.sex) || kidSex(p.rel), loneP = !isKid(p.rel) ? [] : fam.filter(w => !Gm.has(w.id) && !spId(w) && !spOf(w) && ((w.rel === '며느리' && ps !== '여') || (w.rel === '사위' && ps !== '남')));
        if (!(await confirmBox(`${p.name}님을 새 가정으로 분가할까요?`, `<p>가족에서 떼어 따로 한 가정으로 만듭니다.${withP.length ? ` <b>${esc(withP.map(q => q.name).join(' · '))}</b>님(배우자 · 자녀)도 함께 옮깁니다.` : ''}${stayP.length ? ` <b>${esc(stayP.map(q => q.name).join(' · '))}</b>님은 ${esc(p.name)}님의 자녀로 이어져 있지 않아 그대로 둡니다(함께 옮기려면 먼저 그 카드에 부모 카드를 이어 주세요).` : ''}${loneP.length ? ` ${esc(loneP.map(q => q.rel + ' ' + q.name).join(' · '))}님은 누구의 배우자인지 적혀 있지 않아 그대로 둡니다 — ${esc(p.name)}님의 배우자이면 분가한 뒤 그 카드에서 "다른 가정으로 옮기기"를 눌러 주세요.` : ''}${isKid(p.rel) ? ' 부모 카드는 이어 둡니다.' : ''} 주소는 지금 것을 그대로 가져가니, 옮긴 뒤 고쳐 주세요.</p>`, '분가'))) return;
        { const nh = splitPerson(p.id, withP.map(q => q.id)); afterStructure(nh, p.id, `분가했습니다. ${SPLIT_TOLD.length ? `${SPLIT_TOLD.join(' · ')}님은 혼인한 분이라 장년부로 옮겼습니다. ` : ''}주소를 확인해 주세요.`); }
      } },
      { label: `${p.name} — 다른 가정으로 옮기기`, run: async () => {
        const to = await pickHouse(`${p.name}님을 옮길 가정`, p.hid); if (!to) return;
        /* 짝이 정해지지 않은 며느리 · 사위를 배우자 없는 세대주의 집으로: 배우자로 옮기는지 묻는다(18차 발견 539) */
        let as = ''; { const H = famOf(to).find(x => x.rel === '세대주'), hasSp = famOf(to).some(x => REL_SPOUSE.includes(x.rel)), hs = H ? normSex(H.sex) : '';
          if ((p.rel === '며느리' || p.rel === '사위') && !kinGraph().mate.has(p.id) && H && !hasSp && hs !== (p.rel === '며느리' ? '여' : '남') && !wedBad(p, H)) { as = await ask(`${p.name}님을 ${houseName(to)} 가정으로 옮깁니다`, `<p><b>${esc(p.name)}</b>님은 누구의 배우자인지 정해져 있지 않습니다. 세대주 <b>${esc(H.name)}</b>님의 배우자로 옮길까요?</p>`, [{ label: `${H.name}님의 배우자로 옮기기`, cls: 'primary', val: 'sp' }, { label: '관계는 비워 두고 옮기기', val: 'blank' }, { label: '취소', cls: 'ghost', val: null }]); if (!as) return; } }
        const wa = as === 'sp' ? wedAdult(p, famOf(to).find(x => x.rel === '세대주')) : []; movePerson(p.id, to, { as }); afterStructure(to, p.id, as === 'sp' ? `${houseName(to)} 가정으로 옮기고 배우자로 적었습니다.${wedTold(wa)}` : `${houseName(to)} 가정으로 옮겼습니다. 관계 칸을 확인해 주세요.`);
      } },
      ...((p.rel === '며느리' || p.rel === '사위') && !kinGraph().mate.has(p.id) ? [{ label: `${p.name} — 누구의 배우자인지 정하기`, run: async () => {   // 아들 · 딸이 여럿인 집의 며느리 · 사위(18차 발견 541)
        const G = kinGraph(), cs = fam.filter(k => k !== p && isKid(k.rel) && !G.mate.has(k.id) && !(p.links || []).includes('n~' + k.id) /* 시동생 · 처제라고 적은 분(24차 발견 756) */ && (normSex(k.sex) || kidSex(k.rel)) !== (p.rel === '며느리' ? '여' : '남'));
        if (!cs.length) return toast(`이 가정에 ${p.name}님의 배우자가 될 ${p.rel === '며느리' ? '아들' : '딸'} 줄이 없습니다 — 세대주의 카드에 실제 배우자를 먼저 적어 주세요. 분가한 분의 배우자이면 "다른 가정으로 옮기기"로 그 가정에 옮겨 주세요.`, 'bad', 8000);
        const id = await ask(`${p.name}님은 누구의 배우자입니까?`, '<p>고른 분과 부부로 이어 둡니다. 관계 칸은 그대로입니다.</p>', [...cs.slice(0, 8).map(k => ({ label: `${k.name}${k.birth ? ' · ' + k.birth.slice(0, 4) : ''}`, val: k.id })), { label: '취소', cls: 'ghost', val: null }]); if (!id) return;
        { const wb = wedBad(p, IDX.person.get(id)); if (wb) return toast(`${wb} — 배우자로 이을 수 없습니다.`, 'bad', 8000); } p.links = capLinks((p.links || []).filter(v => !v.startsWith('s~')).concat('s~' + id)); const wa = wedAdult(p, IDX.person.get(id)), h = IDX.house.get(p.hid); if (h) h.updated = nowISO(); await commit(); afterStructure(hid, p.id, `${p.name}님을 ${(IDX.person.get(id) || {}).name}님의 배우자로 이어 두었습니다.${wedTold(wa)}`);
      } }] : []),
      ...(fam.length > 1 ? [{ label: '가족 줄 합치기(같은 분이 두 줄)', run: () => twinMerge(hid, p.id) }] : []),
      { label: `${p.name} — 다른 가정의 같은 분 카드와 합치기`, run: async () => {
        const id = await pickPerson(`${p.name} — 같은 분의 카드를 고르세요`, p.id), o = id && IDX.person.get(id); if (!o) return;
        if (o.hid === p.hid) return toast('같은 가정의 줄은 "가족 줄 합치기"를 쓰세요.', 'bad');
        /* 없앨 카드 = 부모 집에 자녀로 적힌 줄, 남길 카드 = 자기 가족이 있는 세대주(배우자) — 어느 쪽 카드에서 시작해도 같다(분가한 쪽에서 시작하면 그 집에 세대주가 없어지던 것 — 17차 발견 475) */
        const isLead = q => q.rel === '세대주' || REL_SPOUSE.includes(q.rel), withFam = q => isLead(q) && famOf(q.hid).some(x => x !== q), leadP = isLead(p);
        /* 두 분 모두 가족이 있는 세대주(배우자): 한 장만 합치면 없어지는 쪽의 가족이 세대주 없이 남는다 → 가정째 합치는 길로 보낸다. 한쪽만 가족이 있으면 그 카드를 남긴다 — 어느 카드에서 시작해도 같다(18차 발견 544) */
        if (withFam(p) && withFam(o)) return toast(`두 분 모두 가족이 있는 ${p.rel}입니다 — 카드 한 장만 합치면 남은 가족이 세대주 없이 남습니다. ☰ → 정리 → "가정 합치기"나 정리 ▾ → "다른 가정을 이 가정에 합치기"로 가정째 합친 뒤(사이는 "모름") 가족 줄 합치기로 두 줄을 한 줄로 해 주세요.`, 'bad', 10000);
        const flip = (leadP && isKid(o.rel)) || (withFam(p) && !withFam(o)), c = flip ? o : p, k = flip ? p : o, ch = c.hid;
        const hd = q => famOf(q.hid).find(x => x.rel === '세대주' && x !== q) || null, hc = hd(c), hk = hd(k), two = isKid(c.rel) && isKid(k.rel) && hc && hk && hc !== hk && !(sexOf(hc) && sexOf(hk) && sexOf(hc) !== sexOf(hk)) /* 아버지 한 분 · 어머니 한 분이면 고를 것이 없다 — 두 분 다 남는다(478) */, nv = (IDX.vis.get(c.hid) || []).length, ad = (IDX.house.get(k.hid) || {}).address;
        const slT = hc && sexOf(hc) === '여' ? 'ma' : 'pa', fixed = [k, c].map(q => q[slT] && IDX.person.get(q[slT])).find(Boolean) || null;   // 그 자리의 부모가 이미 정해져 있으면 후보라고 하지 않는다(17차 발견 478의 남은 부분)
        const parTxt = !isKid(c.rel) || !hc ? '' : fixed ? ` 이미 이어 둔 ${slT === 'ma' ? '어머니' : '아버지'} 카드(${esc(fixed.name)})는 그대로 둡니다.` : two ? ` 두 가정의 세대주(${esc(hc.name)} · ${esc(hk.name)})가 부모 후보로 남습니다 — 합친 뒤 "가족 관계"에서 한 분을 골라 주세요.` : (k.pa && IDX.person.get(k.pa)) || (k.ma && IDX.person.get(k.ma)) ? ` 이미 이어 둔 부모 카드(${esc([k.pa, k.ma].map(a => a && IDX.person.get(a)).filter(Boolean).map(a => a.name).join(' · '))})는 그대로 둡니다.` : ` ${esc(houseName(c.hid))} 가정의 세대주(${esc(hc.name)})를 부모 카드로 이어 둡니다.`;   // 실제로 하는 일과 같은 말(17차 발견 478)
        const restTxt = famOf(c.hid).length === 1 ? ` ${esc(houseName(c.hid))} 가정은 없어지고${nv ? `, 그 심방 기록 ${nv}건은 ${esc(houseName(k.hid))} 가정으로 옮깁니다` : ''}.` : ` ${esc(houseName(c.hid))} 가정의 다른 가족(${esc(famOf(c.hid).filter(x => x !== c).slice(0, 4).map(x => x.name).join(' · '))})과 심방 기록은 그 가정에 그대로 둡니다.`;
        if (!(await confirmBox('이 카드와 같은 분으로 합칠까요?', `<p><b>${esc(c.name)}</b>(${esc(houseName(c.hid))} 가정의 ${esc(c.rel || '가족')}) 줄을 없애고, <b>${esc(k.name)}</b> ${esc(k.birth || '')}(${esc(houseName(k.hid))} 가정의 ${esc(k.rel || '가족')}) 카드에 합칩니다.</p><p>남는 가정: <b>${esc(houseName(k.hid))} 가정</b>${ad ? `(${esc(ad)})` : ''} · ${esc(famCue(k))}.${restTxt}${parTxt} 적힌 것은 남는 카드의 빈 칸으로 옮깁니다.</p>`, '합치기', false))) return;
        if (await kinJoin(c.id, k.id)) { const left = flip || !famOf(ch).length; afterStructure(left ? k.hid : ch, left ? k.id : null, '같은 분으로 합쳤습니다(그 가정은 그대로).'); }
      } },
      { label: '다른 가정을 이 가정에 합치기', run: async () => {
        const other = await pickHouse(`${houseName(hid)} 가정에 합칠 가정`, hid); if (!other) return;
        /* 두 가정에 세대주가 따로 있으면 두 분의 사이를 묻고, 옮겨 오는 가족의 관계를 남는 세대주 기준으로 다시 적는다(명단 → 가정별의 통합과 같은 규칙).
           가족이 있는 두 세대주가 부부가 될 때 어느 카드에서 적어도 "그분 카드에서 적으라"는 안내만 돌던 것의 나가는 길(18차 발견 528) */
        const prs = joinPairs(hid, [other]), say = `<p><b>${esc(houseName(other))} 가정</b>(${famOf(other).length}명)의 가족과 심방 기록을 <b>${esc(houseName(hid))} 가정</b>으로 옮깁니다.</p>`;
        if (prs.length) { const x = prs[0], g = viaGuess(x.B, x.A), wb = wedBad(x.B, x.A), v = await ask('두 가정을 합칠까요?', `${say}<p><b>${esc(x.B.name)}</b>님은 남는 세대주 <b>${esc(x.A.name)}</b>님의 누구입니까? 옮겨 오는 가족의 관계를 여기에 맞춰 다시 적습니다.</p>${wb ? `<p class="hint">배우자는 고를 수 없습니다 — ${esc(wb)}.</p>` : ''}`, [...KIN_VIA.filter(k => k[0] && !(wb && k[0] === 'sp')).map(([k, l]) => ({ label: l, val: k, cls: k === g ? 'primary' : '' })), { label: '모름(관계는 비워 둠)', val: 'none' }, { label: '취소', cls: 'ghost', val: null }]); if (!v) return;
          await joinHouses(hid, [other], { [other]: v === 'none' ? '' : v }); return afterStructure(hid, p.id, `합쳤습니다. 관계 칸을 확인해 주세요.${wedTold(JOIN_TOLD)}`); }
        if (!(await confirmBox('두 가정을 합칠까요?', say, '합치기'))) return;
        mergeHouses(hid, other); afterStructure(hid, p.id, '합쳤습니다. 관계 칸을 확인해 주세요.');
      } },
      ...(fam.length > 1 ? [{ label: `${p.name} — 이 사람의 기록 지우기`, danger: true, run: async () => {
        if (!(await confirmBox(`${p.name}님의 기록을 지울까요?`, '<p>교적에서 완전히 지웁니다. <b>되돌릴 수 없습니다.</b></p><p>다른 교회로 옮겼거나 소천하신 분은 지우지 말고 "상태"를 바꿔 주세요.</p>', '이 사람 지우기', true))) return;
        deletePerson(p.id); afterStructure(hid, null, '지웠습니다.');
      } }] : []),
      { label: '이 가정 모두 지우기', danger: true, run: async () => {
        if (!(await confirmBox(`${houseName(hid)} 가정을 지울까요?`, `<p>가족 ${fam.length}명과 심방 기록 ${(IDX.vis.get(hid) || []).length}건을 모두 지웁니다. <b>되돌릴 수 없습니다.</b></p><p>교회를 떠난 가정이라면 지우지 말고 "상태"를 이명 · 전출 · 제적으로 바꿔 주세요.</p>`, '가정 지우기', true))) return;
        deleteHouse(hid); afterStructure(null, null, '지웠습니다.');
      } },
    ]);
  },
};
function bindCardEvents() {
  const main = $('#main');
  document.addEventListener('keydown', e => {   // Ctrl+S 저장 · Ctrl+Enter 저장하고 다음 카드 (깜빡이가 칸 밖에 있어도 듣는다)
    if (!S.editing || S.view !== 'card' || e.isComposing || e.keyCode === 229 || !(e.ctrlKey || e.metaKey) || !['s', 'S', 'Enter'].includes(e.key)) return;
    e.preventDefault(); if (!$('#modal').hidden) return;
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    saveCard(e.key === 'Enter' && S.draft && S.draft.isNew);
  });
  main.addEventListener('click', e => {
    const a = e.target.closest('[data-act]'); if (a) { const f = ACT[a.dataset.act]; if (f) { e.preventDefault(); f(a, e); } return; }
    if (S.editing && S.draft) { const q = e.target.closest('.fam tr[data-mid] td:nth-child(2) .f'), p = q && q.readOnly && S.draft.fam.find(x => x.id === q.closest('tr').dataset.mid); if (p && !p.shadow) toast(`${p.name}님은 이 가정의 세대주입니다. 이 카드 주인과의 관계는 아래 "세대주와의 관계" 칸에서 고칩니다.`, '', 6000); }
    const li = e.target.closest('.li'); if (li && li.dataset.hid) { openHouse(li.dataset.hid, li.dataset.mid); return; }
    const fr = !S.editing && e.target.closest('.fam tr[data-far]'); if (fr) { openHouse(fr.dataset.hid, fr.dataset.far); return; }   // 다른 가정의 직계 가족 줄: 그분의 카드로
    const tr = !S.editing && e.target.closest('.fam tr[data-mid]'); if (tr) selectPerson(tr.dataset.mid);
  });
  main.addEventListener('dragover', e => { if (e.target.closest && e.target.closest('#k-photo') && e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
  main.addEventListener('drop', e => { const box = e.target.closest && e.target.closest('#k-photo'); if (!box || !e.dataTransfer || !e.dataTransfer.files.length) return; e.preventDefault(); openPhotoEditor(e.dataTransfer.files[0]); });   // 사진 파일을 사진 칸에 끌어다 놓기
  main.addEventListener('input', e => {
    const el = e.target; if (!S.editing || !el.dataset || !el.dataset.b) return;
    setBound(el.dataset.b, el.value);
    if (el.tagName === 'TEXTAREA') grow(el);
    if (!el.dataset.n) afterField(el, true);
  });
  main.addEventListener('change', e => {
    const el = e.target; if (!S.editing || !el.dataset || !el.dataset.b) return;
    const n = el.dataset.n; if (n) { const v = n === 'date' ? normDate(el.value, !/\|birth$/.test(el.dataset.b || '')) : n === 'sex' ? normSex(el.value) : n === 'faith' ? normFaith(el.value) : n === 'train' ? normTrain(el.value) : n === 'office' ? normOffice(el.value) : normPhone(el.value); if (v !== el.value) { el.value = v; setBound(el.dataset.b, v); if (el.tagName === 'TEXTAREA') grow(el); } if (n === 'faith') el.classList.toggle('long', el.value.length > 8); }
    afterField(el);
  });
  main.addEventListener('keydown', e => {
    if (!S.editing || e.isComposing || e.keyCode === 229 || e.ctrlKey || e.metaKey) return;
    if (e.key !== 'Enter') return;
    const el = e.target; if (!el.classList || !el.classList.contains('f')) return;
    if (el.tagName === 'TEXTAREA' && e.shiftKey) return;
    e.preventDefault();
    const td = el.closest('.fam td, .vis td');
    if (td) {
      const tr = td.parentElement, i = [...tr.children].indexOf(td), nx = tr.nextElementSibling, t = nx && nx.children[i] && nx.children[i].querySelector('.f');
      if (t && !t.readOnly) { t.focus(); return; }
      el.dispatchEvent(new Event('change', { bubbles: true }));
      const tb = tr.parentElement.parentElement;
      if (tb.classList.contains('fam')) { const p = S.draft.fam.find(x => x.id === tr.dataset.mid); if (p && (p.shadow || !blankPerson(p))) { const q = P0(); q.hid = S.draft.h.id; S.draft.fam.push(q); keepScroll(renderCard); const rows = $$('.fam tbody tr[data-mid]'), f = rows[rows.length - 1].children[i].querySelector('.f'); if (f) f.focus(); } }   /* 다른 가정의 직계 줄(맨 아래, 읽기만)은 건너뛴다 */
      else if (tb.classList.contains('vis')) { const v = V0(S.draft.h.id); S.draft.visits.push(v); S.dirty = true; keepScroll(renderCard); const rows = $$('.vis tbody tr'), f = rows[rows.length - 1].children[i].querySelector('.f'); if (f) f.focus(); }
      return;
    }
    const all = $$('.card .f:not([disabled])'), k = all.indexOf(el); if (all[k + 1]) all[k + 1].focus();
  });
}

/* ---------- 인쇄: 종이 교인기록카드 · 심방카드와 같은 자리에 같은 칸 ---------- */
/* 인쇄한 카드의 세로줄 자리: 화면(style.css의 .kgrid)과 같은 비율 — 종이 카드를 재서 옮긴 것 */
const KCOLS = [6.9, 15, 7.1, 15, 7.6, 13, 6, 13.9, 6.2, 9.3];   // 2026-12-22 교역자: 한문 칸을 없애고 성별을 직장 칸의 자리로 — 생년월일 · 신급 · 직분이 잘리지 않게
/* 인쇄의 글 길이 가늠: 한글 한 자 = 1, 숫자 · 영문 · 띄어쓰기 = 0.55. 칸 너비(mm)와 글자 크기(9.5pt ≈ 3.35mm)로 몇 줄이 될지 본다 */
const pLen = t => [...String(t || '')].reduce((a, c) => a + (c.charCodeAt(0) > 0x2e80 ? 1 : 0.55), 0);
const pLines = (t, mm) => String(t || '').split('\n').reduce((a, l) => a + Math.max(1, Math.ceil(pLen(l) / (mm / 3.35))), 0);
/* 긴 글을 한 칸에 들어갈 만큼 자른다(뒤는 다른 면에 싣는다) */
const pCut = (t, n) => { let w = 0, o = ''; for (const c of String(t)) { w += c.charCodeAt(0) > 0x2e80 ? 1 : 0.55; if (w > n) return o.trimEnd() + '…'; o += c; } return o; };
function cardPrintHTML(hid, mid, photo, back) {   // back: false = 앞면(교인기록카드)만, true = 뒷면도 늘, 안 주면 뒷면에 적을 것이 있을 때만
  const { h, fam, visits } = vmOf(hid), e = esc, s = fam.find(p => p.id === mid && !p.shadow) || ownerIn(fam) || P0(), others = fam.filter(p => p !== s), farP = farKin(s);   // farP: 다른 가정의 부모 · 자녀 · 형제자매 — 화면과 같이 가족사항 아래에
  const [u1, u2] = unitNames(s), v1 = isSchool(s) ? s.dept : s.parish, v2 = s.group;
  const blank = (n, cols) => Array.from({ length: Math.max(0, n) }, () => `<tr>${'<td></td>'.repeat(cols)}</tr>`).join('');
  const bd = p => { const m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(p.birth || ''); return m ? `${m[1]}년${m[2] ? ' ' + +m[2] + '월' : ''}${m[3] ? ' ' + +m[3] + '일생' : ''}` : e(p.birth); };
  const etc = p => [GONE.includes(p.status) ? `${p.status} ${p.statusDate}` : p.status === '타교인' && !outNote(p) ? ['타교인', p.statusNote].filter(Boolean).join(' ') : '', p.note, p.phone].filter(Boolean).join(' · ');
  /* 앞면은 늘 한 장(15차 발견 420): 가족의 기타는 칸에 두 줄까지만 싣고, 이어지는 글은 그분 이름과 함께 뒷면(또는 이어지는 면)에 */
  const FAM_CAP = 34, more = others.map(p => ({ p, t: etc(p) })).filter(x => pLen(x.t) > FAM_CAP);
  const famNote = more.map(x => `가족 기타 — ${x.p.name}: ${x.t}`);
  const memo = [...prayParts(s).map(([l, t]) => `기도제목(${l}): ${t}`), s.note && `기타: ${s.note}`, s.dept && !isSchool(s) && `소속: ${s.dept}`, ...fam.filter(p => GONE.includes(p.status)).map(p => `${p.name} ${p.status} ${p.statusDate} ${p.statusNote}`.trim())].filter(Boolean).join('\n');
  const who = `${s.no ? `번호 ${e(s.no)} · ` : ''}${e(s.name)}`, foot = `<div class="pfoot">${e(DB.church)} · 출력 ${today()}</div>`;
  const front = `<section class="pg kc${isSchool(s) ? ' pedu' : ''}">
  <div class="kc-head"><div class="kc-m"><span><i>번호</i><b>${e(s.no)}</b></span><span><i>작성일</i><b>${e(s.made)}</b></span></div><div class="pt">교인기록카드</div><div class="kc-m r"><span><i>${u1}</i><b>${e(v1)}</b></span><span><i>${u2}</i><b>${e(v2)}</b></span></div></div>
  <table class="kc-t"><colgroup>${KCOLS.map(w => `<col style="width:${w}%">`).join('')}</colgroup>
    <tr><th>이름</th><td class="l"><b>${e(ripName(s))}</b></td><th>성별</th><td>${e(s.sex)}</td><th>생년월일</th><td colspan="3">${bd(s)}${s.birth ? (s.lunar ? ' (음)' : ' (양)') : ''}</td><td colspan="2" rowspan="4" class="photo">${photo ? `<img src="${photo}" alt="">` : '사진'}</td></tr>
    <tr><th>휴대폰</th><td colspan="3" class="l">${e(s.phone)}</td><th>신급</th><td>${e(s.faith)}</td><th>직분</th><td>${e(s.office)}</td></tr>
    <tr><th>전화(집)</th><td colspan="3" class="l">${e(h.tel)}</td><th>전도회</th><td colspan="3" class="l">${e(s.society)}</td></tr>
    <tr><th>주소</th><td colspan="3" class="l">${e(h.address)}</td><th>교육내용</th><td colspan="3" class="l">${e(s.training)}</td></tr>
    <tr>${workSplit(s) ? `<th>학교</th><td colspan="3" class="l kwp"><div class="kwp-g"><span>${e(s.school)}</span><b>직장</b><span>${e(s.job)}</span></div></td>` : `<th>직장</th><td colspan="3" class="l">${e(s.job)}</td>`}<th>취미</th><td colspan="3" class="l">${e(s.hobby)}</td><th>인도자</th><td>${e(s.guide)}</td></tr>
  </table>
  <table class="kc-f"><colgroup><col style="width:${KCOLS[0]}%"><col style="width:9%"><col style="width:7%"><col style="width:4.5%"><col style="width:10.5%"><col style="width:4.5%"><col style="width:9.5%"><col style="width:6.5%"><col style="width:9.5%"><col style="width:6.5%"><col></colgroup>
    <tr><th rowspan="${Math.max(others.length + farP.length, 8) + 1}" class="vert">가<br>족<br>사<br>항</th><th>이름</th><th>관계</th><th>성별</th><th>생년월일</th><th>음양</th><th>신급</th><th>직분</th><th>직업</th><th>종교</th><th>기타</th></tr>
    ${(tm => others.map(p => { const t = etc(p), cut = pLen(t) > FAM_CAP; return `<tr${isRip(p) ? ' class="rip"' : ''}><td class="b">${e(ripName(p))}</td><td>${e(tm.has(p.id) ? tm.get(p.id) : p.rel)}</td><td>${e(p.sex)}</td><td class="nw">${e(p.birth)}</td><td>${p.birth ? (p.lunar ? '음' : '양') : ''}</td><td>${e(p.faith)}</td><td>${e(p.office)}</td><td>${e(p.job || p.school)}</td><td>${e(p.religion || '')}</td><td class="l">${e(cut ? pCut(t, FAM_CAP - 6) : t)}${cut ? `<small class="pmore">${back === false ? '이어서' : '뒷면'}</small>` : ''}</td></tr>`; }).join(''))(ownTerms(s))}${farP.map(x => { const q = x.p; return `<tr${isRip(q) ? ' class="rip"' : ''}><td class="b">${e(ripName(q))}</td><td>${e(x.term)}</td><td>${e(q.sex)}</td><td class="nw">${e(q.birth)}</td><td>${q.birth ? (q.lunar ? '음' : '양') : ''}</td><td>${e(q.faith)}</td><td>${e(q.office)}</td><td>${e(q.job || q.school)}</td><td>${e(q.religion || '')}</td><td class="l">${x.gen > 0 ? '본가' : '분가'}(${e(houseName(q.hid))} 가정)</td></tr>`; }).join('')}${blank(8 - others.length - farP.length, 10)}
  </table>${foot}</section>`;
  /* 이어지는 면: 이름 · 번호를 위에 적는다 */
  const cont = (title, body) => `<section class="pg kc${isSchool(s) ? ' pedu' : ''}"><div class="kc-head"><span class="kc-who">${who}</span><div class="pt">${title}</div><span class="kc-who"></span></div>${body}${foot}</section>`;
  if (back === false || (back !== true && !visits.length && !memo && !famNote.length)) return front + (famNote.length ? cont('교인기록카드 (이어서)', `<div class="pnote">${e(famNote.join('\n'))}</div>`) : '');
  /* 뒷면: 심방이 한 면에 넘치면 "심방카드 (이어서)" 면을 더한다 — 늘 면의 수가 그대로 장수가 되게(양면 묶음에서 다음 사람이 홀수 쪽에서 시작하도록 인쇄 쪽에서 맞춘다) */
  const USE = 186 - 12 - 9 - 7, rowH = v => Math.max(9, Math.max(pLines(v.text, 92), pLines(v.pray, 68), pLines(v.bible, 27), 1) * 4.9 + 1.6);
  const note = [memo, ...famNote].filter(Boolean).join('\n'), noteH = 7 + Math.max(12, pLines(note, 270) * 4.9 + 3.2);
  const pages = [[]]; let used = 0;
  visits.forEach(v => { const hh = rowH(v); if (used + hh > USE && pages[pages.length - 1].length) { pages.push([]); used = 0; } pages[pages.length - 1].push(v); used += hh; });
  if (used + noteH > USE && pages[pages.length - 1].length) { pages.push([]); used = 0; }
  const vt = (vs, fill) => `<table class="kc-v"><colgroup><col style="width:12%"><col style="width:10%"><col style="width:11%"><col style="width:6%"><col style="width:35%"><col></colgroup>
    <thead><tr><th>심방년월일</th><th>심방자</th><th colspan="2">성경 · 찬송</th><th>심방소견</th><th>기도요청제목</th></tr></thead>
    <tbody>${vs.map(v => `<tr><td class="nw">${e(v.date)}</td><td>${e(v.by)}</td><td>${e(v.bible)}</td><td>${e(v.hymn)}</td><td class="l">${e(v.text)}</td><td class="l">${e(v.pray)}</td></tr>`).join('')}${blank(fill, 6)}</tbody></table>`;
  return front + pages.map((vs, k) => { const last = k === pages.length - 1, fill = last ? Math.max(0, Math.min(10 - visits.length, Math.floor((USE - used - noteH) / 9))) : 0;
    return `<section class="pg kc${isSchool(s) ? ' pedu' : ''}"><div class="kc-head"><span class="kc-who">${who}</span><div class="pt">${k ? '심방카드 (이어서)' : '심방카드'}</div><span class="kc-who"></span></div>${vs.length || last ? vt(vs, fill) : ''}${last ? `<div class="pkeep"><h3>소속 · 교적 상태 (종이 카드에 없는 칸)</h3><div class="pnote">${e(note)}</div>${foot}</div>` : foot}</section>`; }).join('');
}
