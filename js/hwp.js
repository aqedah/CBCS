'use strict';
/* ---------- 주일학교 학생 명단(한글 파일 .hwp · .hwpx) 가져오기 ----------
   주일학교에서 쓰는 양식 그대로 읽는다. 학생 한 명이 표 하나:
     이름 · 성별 · 생년월일 / 핸드폰 · 취미 / 학교 · 신급 / 주소 / 상담내용(참고사항) / (사진) / 가족사항(이름 · 관계 · 생년월일 · 교회명(직분) · 기타)
   칸의 자리가 아니라 "이름표 칸의 글"을 보고 그 오른쪽 칸을 읽으므로, 줄 수나 칸 너비가 조금 달라도 읽힌다. 이름이 빈 표(빈 양식)는 건너뛴다.

   .hwpx = 압축 파일 안의 XML(Contents/section*.xml), 사진은 BinData/ 아래.
   .hwp  = 묶음 파일(OLE) 안의 BodyText/Section* (눌러 담은 레코드 줄), 사진은 BinData/BIN0001.jpg …
   두 가지 모두 엑셀 도구(vendor/xlsx)의 묶음 파일 읽기(XLSX.CFB)로 연다 — 바깥 사이트의 프로그램을 새로 받지 않는다.
   파일은 이 브라우저 안에서만 읽고, 어디에도 올리지 않는다(교적부에 저장할 때만 서버로 간다). */

const hwpU16 = (d, o) => d[o] | (d[o + 1] << 8), hwpU32 = (d, o) => (d[o] | (d[o + 1] << 8) | (d[o + 2] << 16) | (d[o + 3] << 24)) >>> 0;
const hwpU8 = x => (x instanceof Uint8Array ? x : new Uint8Array(x || []));
/* 사진 파일인지(첫 바이트로): jpg · png · gif · bmp */
const hwpImgKind = b => (b && b.length > 8 ? (b[0] === 0xff && b[1] === 0xd8 ? 'jpg' : b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 ? 'png' : b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 ? 'gif' : b[0] === 0x42 && b[1] === 0x4d ? 'bmp' : '') : '');

/* 묶음 파일(.hwp의 OLE, .hwpx의 zip)을 열어 "경로 → 내용" */
function hwpOpen(C, u8) {
  const cfb = C.read(u8, { type: 'array' }), files = new Map();
  cfb.FullPaths.forEach((p, i) => { const f = cfb.FileIndex[i]; if (f && f.content && f.content.length != null && !/\/$/.test(p)) files.set(p.replace(/^Root Entry\//, ''), hwpU8(f.content)); });
  return files;
}

/* .hwp: 레코드 줄을 끊는다 — 머리 4바이트(종류 10비트 · 깊이 10비트 · 길이 12비트, 길이가 4095이면 다음 4바이트가 길이) */
function hwpRecords(buf) {
  const out = []; let o = 0;
  while (o + 4 <= buf.length) { const h = hwpU32(buf, o); o += 4; let size = h >>> 20; if (size === 0xfff) { size = hwpU32(buf, o); o += 4; } out.push({ tag: h & 0x3ff, level: (h >>> 10) & 0x3ff, data: buf.subarray(o, o + size) }); o += size; }
  return out;
}
/* .hwp의 문단 글(UTF-16). 32 미만은 조종 글자: 표 · 그림 자리 같은 것은 8글자 자리를 차지한다 */
function hwpParaText(d) {
  let s = '';
  for (let i = 0; i + 1 < d.length; i += 2) {
    const c = hwpU16(d, i);
    if (c >= 32) s += String.fromCharCode(c);
    else if (c === 10) s += '\n';
    else if (c === 9) { s += ' '; i += 14; }
    else if (c === 30 || c === 31) s += ' ';
    else if (c === 24) s += '-';
    else if ((c >= 1 && c <= 8) || c === 11 || c === 12 || (c >= 14 && c <= 23)) i += 14;
  }
  return s;
}
function hwp5Doc(files, C) {
  const fh = files.get('FileHeader');
  if (!fh || String.fromCharCode(...fh.subarray(0, 17)) !== 'HWP Document File') throw new Error('한글(.hwp) 파일이 아닙니다.');
  const flags = hwpU32(fh, 36);
  if (flags & 2) throw new Error('암호가 걸린 파일은 읽을 수 없습니다. 한글에서 암호를 풀어 저장한 뒤 다시 넣어 주세요.');
  if (flags & 4) throw new Error('배포용 문서는 읽을 수 없습니다. 원본 파일을 넣어 주세요.');
  const inflate = b => hwpU8(C.utils._inflateRaw(b)), body = b => (flags & 1 ? inflate(b) : b);
  /* 사진 목록(DocInfo): 그림이 가리키는 번호 → BinData 안의 파일 이름 */
  const bins = [], di = files.get('DocInfo');
  if (di) hwpRecords(body(di)).forEach(r => {
    if (r.tag !== 18) return; const d = r.data, type = hwpU16(d, 0) & 15;
    if (type === 1 && d.length >= 6) { const n = hwpU16(d, 4); let ext = ''; for (let i = 0; i < n && 7 + i * 2 < d.length; i++) ext += String.fromCharCode(hwpU16(d, 6 + i * 2)); bins.push({ id: hwpU16(d, 2), ext: ext.toLowerCase() }); } else bins.push(null);
  });
  const keys = [...files.keys()], imgs = new Map();   // imgs: 한 번 푼 사진(같은 사진을 여러 표가 가리켜도 다시 풀지 않는다)
  const image = n => { if (!imgs.has(n)) imgs.set(n, image1(n)); return imgs.get(n); };
  const image1 = n => {
    const b = bins[n - 1], want = b ? `bindata/bin${('000' + b.id.toString(16)).slice(-4)}.` : `bindata/bin${('000' + n.toString(16)).slice(-4)}.`, k = keys.find(x => x.toLowerCase().startsWith(want)); if (!k) return null;
    let bytes = files.get(k); if (!hwpImgKind(bytes)) { try { bytes.l = 0; bytes = inflate(bytes); } catch (e) { return null; } }   // 사진도 눌러 담겨 있다
    return hwpImgKind(bytes) ? { bytes, ext: hwpImgKind(bytes) } : null;
  };
  const tables = [], loose = [];
  keys.filter(k => /^BodyText\/Section\d+$/i.test(k)).sort((a, b) => +a.replace(/\D/g, '') - +b.replace(/\D/g, '')).forEach(k => {
    const st = [];   // 지금 들어와 있는 표 · 칸 { k: 't' | 'c', lv, t | c }. 칸 머리와 그 칸의 문단은 같은 깊이라서, 칸의 lv는 반 칸 얕게(깊이 − 0.5) 적어 둔다
    const cell = () => { for (let i = st.length - 1; i >= 0; i--) if (st[i].k === 'c') return st[i].c; return null; };
    for (const r of hwpRecords(body(files.get(k)))) {
      while (st.length && st[st.length - 1].lv >= r.level) st.pop();
      if (r.tag === 71 && r.data.length >= 4 && String.fromCharCode(r.data[3], r.data[2], r.data[1], r.data[0]) === 'tbl ') { const t = { cells: [] }; if (!cell()) tables.push(t); st.push({ k: 't', lv: r.level, t }); }
      else if (r.tag === 72) { while (st.length && st[st.length - 1].k === 'c' && st[st.length - 1].lv >= r.level - 0.5) st.pop(); const top = st[st.length - 1]; if (top && top.k === 't' && r.data.length >= 16) { const c = { col: hwpU16(r.data, 8), row: hwpU16(r.data, 10), cs: hwpU16(r.data, 12) || 1, rs: hwpU16(r.data, 14) || 1, paras: [], imgs: [] }; top.t.cells.push(c); st.push({ k: 'c', lv: r.level - 0.5, c }); } }
      else if (r.tag === 66) { const c = cell(); (c ? c.paras : loose).push(''); }
      else if (r.tag === 67) { const c = cell(), a = c ? c.paras : loose; if (!a.length) a.push(''); a[a.length - 1] += hwpParaText(r.data); }
      else if (r.tag === 85 && r.data.length >= 73) { const c = cell(), im = image(hwpU16(r.data, 71)); if (c && im) c.imgs.push(im); else if (c) c.badImg = true; }
    }
  });
  tables.forEach(t => t.cells.forEach(c => { c.text = c.paras.join('\n'); }));
  return { tables, loose };
}

/* .hwpx: XML */
function hwpxDoc(files) {
  const dec = new TextDecoder('utf-8'), xml = k => new DOMParser().parseFromString(dec.decode(files.get(k)), 'application/xml'), keys = [...files.keys()];
  const kids = (el, name) => [...el.children].filter(x => x.localName === name), under = (el, name) => { for (let p = el.parentElement; p; p = p.parentElement) if (p.localName === name) return true; return false; };
  const href = new Map(), hpf = keys.find(k => /content\.hpf$/i.test(k));
  if (hpf) [...xml(hpf).getElementsByTagName('*')].forEach(x => { if (x.localName === 'item' && x.getAttribute('id') && x.getAttribute('href')) href.set(x.getAttribute('id'), x.getAttribute('href')); });
  const image = id => {
    const h = href.get(id), k = (h && keys.find(x => x.toLowerCase() === h.toLowerCase().replace(/^\.?\//, ''))) || keys.find(x => x.toLowerCase().startsWith(`bindata/${String(id).toLowerCase()}.`));
    const bytes = k && files.get(k); return bytes && hwpImgKind(bytes) ? { bytes, ext: hwpImgKind(bytes) } : null;
  };
  const tables = [], loose = [];
  keys.filter(k => /^Contents\/section\d+\.xml$/i.test(k)).sort((a, b) => +a.replace(/\D/g, '') - +b.replace(/\D/g, '')).forEach(k => {
    const all = [...xml(k).getElementsByTagName('*')];
    all.filter(x => x.localName === 'p' && !under(x, 'tbl')).forEach(p => { const s = [...p.getElementsByTagName('*')].filter(x => x.localName === 't' && !under(x, 'tbl')).map(x => x.textContent).join(''); if (s) loose.push(s); });
    all.filter(x => x.localName === 'tbl' && !under(x, 'tbl')).forEach(tb => {
      const t = { cells: [] };
      kids(tb, 'tr').forEach(tr => kids(tr, 'tc').forEach(tc => {
        const ad = kids(tc, 'cellAddr')[0], sp = kids(tc, 'cellSpan')[0], num = (el, a) => (el ? +el.getAttribute(a) || 0 : 0), inner = [...tc.getElementsByTagName('*')];
        const paras = inner.filter(x => x.localName === 'p').filter(p => { for (let q = p.parentElement; q && q !== tc; q = q.parentElement) if (q.localName === 'tbl') return false; return true; });   // 칸 안에 든 다른 표의 문단은 뺀다
        const text = paras.map(p => [...p.getElementsByTagName('*')].filter(x => x.localName === 't').map(x => x.textContent).join('')).join('\n');
        const imgs = []; let bad = false; inner.forEach(x => { const id = x.getAttribute('binaryItemIDRef'); if (!id) return; const im = image(id); if (im) imgs.push(im); else bad = true; });
        t.cells.push({ col: num(ad, 'colAddr'), row: num(ad, 'rowAddr'), cs: num(sp, 'colSpan') || 1, rs: num(sp, 'rowSpan') || 1, text, imgs, badImg: bad && !imgs.length });
      }));
      tables.push(t);
    });
  });
  return { tables, loose };
}

/* 파일 하나 → { tables, loose(표 밖의 글: 제목), name } */
function hwpRead(C, u8, name) {
  const doc = u8[0] === 0x50 && u8[1] === 0x4b ? hwpxDoc(hwpOpen(C, u8)) : u8[0] === 0xd0 && u8[1] === 0xcf ? hwp5Doc(hwpOpen(C, u8), C) : null;
  if (!doc) throw new Error('한글 파일(.hwp · .hwpx)이 아닙니다.');
  doc.name = name || ''; return doc;
}

/* 생년월일: "2015.03.07", "2015. 3. 7 (만 10세)", "2015.OO.OO"(달 · 날 모름 → 연도만), "150307" */
const hwpDate = s => birthFix(hwpDate0(s)).birth, hwpOdd = s => { const m = /^\D*(\d{4})\s*[.\-/년]\s*(\d{1,2})/.exec(String(s || '')); return birthFix(hwpDate0(s)).bad || (!!m && (+m[2] < 1 || +m[2] > 12) && !/^0+$/.test(m[2])); };   // 달력에 없는 날짜는 믿을 수 있는 데까지만 넣고 적힌 글은 기타에(677)
function hwpDate0(s) {
  s = String(s || '').replace(/\(.*?\)/g, ' ').replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).trim(); if (!s) return '';
  const six = /^(\d{2})(\d{2})(\d{2})$/.exec(s.replace(/\s/g, '')); if (six) return normDate(six[0]);
  const m = /(\d{4}|\d{2})\s*[.\-/년]?\s*(\d{1,2})?\s*[.\-/월]?\s*(\d{1,2})?/.exec(s); if (!m) return '';
  let y = +m[1]; if (m[1].length === 2) y += y <= YEAR() % 100 ? 2000 : 1900;
  const mo = +m[2] || 0, d = +m[3] || 0;
  return mo >= 1 && mo <= 12 && d >= 1 && d <= 31 ? `${y}-${pad(mo)}-${pad(d)}` : String(y);
}
const hwpPhone = s => { const d = String(s || '').replace(/\D/g, ''); return /^01\d{8,9}$/.test(d) ? d.replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3') : ''; };

/* 표 → 학생. 이름표 칸(글에서 띄어쓰기를 뺀 것)을 찾아 같은 줄의 바로 오른쪽 칸을 값으로 읽는다 */
function hwpStudents(doc) {
  const N = s => String(s || '').replace(/[\s ]/g, ''), out = [], T = s => String(s || '').replace(/\s*\n\s*/g, ' ').trim();
  let blank = 0, noPic = 0;
  doc.tables.forEach(t => {
    const cells = t.cells.slice().sort((a, b) => a.row - b.row || a.col - b.col);
    const right = x => cells.find(y => y.row === x.row && y.col === x.col + x.cs), lab = re => cells.find(x => re.test(N(x.text))), val = re => { const l = lab(re), v = l && right(l); return v ? T(v.text) : ''; };
    if (!lab(/^이름$/) || !lab(/^(성별|생년월일)$/)) return;   // 학생 표가 아니다(표지의 작은 표 등)
    const name = N(val(/^이름$/)); if (!name) { blank++; return; }   // 빈 양식
    const s = { name, sex: /여/.test(val(/^성별$/)) ? '여' : /남/.test(val(/^성별$/)) ? '남' : '', birth: hwpDate(val(/^생년월일$/)), phone: hwpPhone(val(/^(핸드폰|휴대폰|휴대전화|연락처|전화번호|전화)$/)), hobby: val(/^취미$/), school: val(/^학교/), faith: N(val(/^신급$/)), address: val(/^주소$/), memo: val(/^(상담내용|참고사항)/), fam: [], img: null };
    const pic = cells.find(c => c.imgs && c.imgs.length); if (pic) s.img = pic.imgs[0]; else if (cells.some(c => c.badImg)) noPic++;
    const fl = lab(/^가족사항$/);
    if (fl) {
      const col = {}; cells.filter(c => c.row === fl.row && c !== fl).forEach(c => { const k = N(c.text); if (/^이름$/.test(k)) col.name = c.col; else if (/^관계$/.test(k)) col.rel = c.col; else if (/^생년월일$/.test(k)) col.birth = c.col; else if (/교회|직분/.test(k)) col.church = c.col; else if (/^기타$/.test(k)) col.etc = c.col; });
      const at = (r, c) => { const x = c == null ? null : cells.find(y => y.row === r && y.col === c); return x ? T(x.text) : ''; };
      if (col.name != null) for (let r = fl.row + 1; r < fl.row + fl.rs; r++) { const nm = N(at(r, col.name)); if (nm) s.fam.push({ name: nm, rel: N(at(r, col.rel)), birth: hwpDate(at(r, col.birth)), church: at(r, col.church), etc: at(r, col.etc) }); }
    }
    if (hwpOdd(val(/^생년월일$/))) s.memo = [s.memo, `생년월일 ${val(/^생년월일$/)}(확인 필요)`].filter(Boolean).join(' / ');
    out.push(s);
  });
  return { students: out, blank, noPic };
}

/* 표 밖의 글(제목 "○○부 학생 명단")에서 부서를 알아낸다 */
function hwpDept(doc) {
  const s = (doc.loose.join(' ') + ' ' + doc.name).replace(/\s/g, ''), have = d => (DB.lists.depts.includes(d) ? d : '');
  return /영아|유아|영유|유치/.test(s) ? have('영유치부') : /중등|고등|중고|청소년/.test(s) ? have('중고등부') : /유년|초등|아동|소년부/.test(s) ? have('초등부') : /청년/.test(s) ? have('청년부') : '';   // "청소년부" 안에 "소년부"가 들어 있으므로 청소년을 먼저 본다
}

/* 가족의 관계(학생에게서 본 것) → 무엇인지 */
const hwpRole = r => (/^(부|아버지|아빠|부친|父)$/.test(r) ? 'F' : /^(모|어머니|엄마|모친|母)$/.test(r) ? 'M' : /^(형|오빠|남동생|제|弟|兄|남형제)$/.test(r) ? 'B' : /^(누나|언니|여동생|매|姉|妹|자|여형제)$/.test(r) ? 'S' : /^(동생|형제|자매|남매)$/.test(r) ? 'C' : 'X');
const HWP_NOT_HERE = /등록\s*안|미등록|타\s*교회|다른\s*교회|불신|무교|안\s*다니|비신자|불교|천주교|성당/;

/* 읽은 학생들 → 교적부에 넣을 묶음. pick: 고른 소속('' = 파일 제목의 부서, 없으면 나이로)
   · 한 집 묶기: 부모 이름이 같고(부는 부끼리, 모는 모끼리) 주소가 어긋나지 않으면 한 가정. 서로를 형제자매로 적은 학생도 한 가정.
   · 관계는 교적부의 방식(세대주 기준)으로 바꾼다: 부 → 세대주, 모 → 배우자(부가 없으면 세대주), 학생 · 형제자매 → 아들 · 딸.
   · 가족 줄의 사람: 직분이 적혀 있고 "등록 안 하심" 같은 말이 없으면 교인(장년부 · 재적), 그 밖에는 비교인으로 넣어 둔다(숫자에 세지 않음).
     형제자매는 자기 부서의 명단에서 학생으로 들어오면 재적이 된다. */
function buildHwp(docs, pick) {
  const N = s => String(s || '').replace(/\s/g, ''), notes = [], photos = new Map(), aK = v => N(v).replace(/(\d+)동(\d+)호?/g, '$1-$2');
  const studs = [];
  docs.forEach(doc => {
    const r = hwpStudents(doc), d = pick || hwpDept(doc);
    r.students.forEach(s => { s.dept = d; s.from = doc.name; studs.push(s); });
    if (!r.students.length) notes.push(`${doc.name || '파일'}: 학생 표를 찾지 못했습니다(이름 · 성별 · 생년월일 칸이 있는 표).`);
    if (r.blank) notes.push(`${doc.name || '파일'}: 이름이 비어 있는 표 ${r.blank}개는 건너뛰었습니다.`);
    if (r.noPic) notes.push(`${doc.name || '파일'}: 읽지 못한 사진 ${r.noPic}장(jpg · png · gif · bmp만 읽습니다).`);
    if (r.students.length && !d) notes.push(`${doc.name || '파일'}: 제목에서 부서를 알 수 없어 나이로 소속을 정했습니다. 위에서 부서를 고르면 그 부서로 넣습니다.`);
  });
  /* 한 집 묶기 */
  /* 한 집인가: 부모(이름이 같고 생년월일이 어긋나지 않는 아버지나 어머니)가 같거나 서로를 형제자매로 적었고, 어긋나는 것(다른 주소 · 다른 아버지 · 다른 어머니)이 없다.
     묶음에 넣을 때는 그 묶음의 "모든" 학생과 어긋나지 않아야 한다 — 주소가 빈 학생 하나가 아버지 이름만 같은 다른 두 집을 이어 붙이지 않게.
     주소가 적힌 학생부터 묶고, 주소가 빈 학생은 맞는 묶음이 하나일 때만 넣는다(표의 순서와 상관없이 같은 결과) */
  const kinOf = (s, role) => s.fam.filter(f => hwpRole(f.rel) === role), sibs = s => s.fam.filter(f => 'BSC'.includes(hwpRole(f.rel))).map(f => f.name), bOK = (x, y) => !x || !y || x.startsWith(y) || y.startsWith(x);
  const pSame = (a, b, role) => kinOf(a, role).some(f => kinOf(b, role).some(g => N(f.name) === N(g.name) && bOK(f.birth, g.birth)));
  const pClash = (a, b, role) => kinOf(a, role).length > 0 && kinOf(b, role).length > 0 && !pSame(a, b, role);
  const okAddr = (a, b) => !aK(a.address) || !aK(b.address) || aK(a.address) === aK(b.address);
  const clash = (a, b) => !okAddr(a, b) || pClash(a, b, 'F') || pClash(a, b, 'M');
  const same = (a, b) => !clash(a, b) && (pSame(a, b, 'F') || pSame(a, b, 'M') || (sibs(a).includes(b.name) && sibs(b).includes(a.name)));
  /* 같은 학생이 두 번(같은 명단의 원본과 수정본을 함께 고른 경우): 이름 · 생년월일(적힌 대로) · 성별이 같고 전화 · 주소 · 부모가 어긋나지 않으면 한 번으로 본다(다른 집의 같은 이름 아이는 그대로 둘).
     빈 칸은 서로 채우고 가족 줄은 합치며, 사진은 먼저 나온 것 한 장만 쓴다. 부모를 적지 않은 학생 · 생년월일이 연도뿐인 학생도 두 명이 되지 않게(8차: 발견 90 미해결) */
  { const seen = new Map(), twice = [], okv = (x, y) => !N(x) || !N(y) || N(x) === N(y);
    for (let i = 0; i < studs.length; i++) { const s = studs[i], k = [N(s.name), s.birth || '', s.sex || ''].join('|'), o = seen.get(k);
      if (o && s.birth && okv(o.phone, s.phone) && !clash(o, s)) { ['phone', 'hobby', 'school', 'faith', 'address', 'memo', 'img'].forEach(f => { if (!o[f] && s[f]) o[f] = s[f]; }); if (s.memo && o.memo !== s.memo && !String(o.memo).includes(s.memo)) o.memo = [o.memo, s.memo].filter(Boolean).join(' / '); o.fam = o.fam.concat(s.fam); twice.push(s.name); studs.splice(i--, 1); }
      else if (!o) seen.set(k, s); }
    if (twice.length) notes.push(`같은 학생이 두 번 들어 있어 한 번만 넣습니다(사진은 먼저 나온 것): ${[...new Set(twice)].slice(0, 12).join(', ')}${twice.length > 12 ? ' …' : ''}`); }
  const groups = [], par = studs.map((_, i) => i), find = i => (par[i] === i ? i : (par[i] = find(par[i])));
  studs.forEach((a, i) => studs.forEach((c, j) => { if (j > i && same(a, c)) par[find(i)] = find(j); }));
  const comps = new Map(); studs.forEach((s, i) => { const r = find(i); if (!comps.has(r)) comps.set(r, []); comps.get(r).push(s); });
  /* 덩어리 안에 어긋나는 것(다른 주소 · 다른 아버지 · 다른 어머니)이 없으면 그대로 한 집(아버지만 적은 표 + 어머니만 적은 표 + 둘 다 적은 표 → 어느 순서로 넣어도 한 집).
     어긋나는 것이 있으면 예전처럼 주소가 적힌 학생부터 하나씩 묶는다 */
  const rest = []; comps.forEach(g => { if (g.length > 1 && !g.some((a, i) => g.some((c, j) => j > i && clash(a, c)))) groups.push(g); else rest.push(...g); });
  /* 부모의 생년월일이 비어 있는데, 같은 이름의 부모가 다른 표들에 서로 다른 생년월일로 적혀 있는 학생: 어느 집인지 가릴 수 없다 → 맨 나중에 보고, 맞는 집이 둘이면 따로 둔다(표의 순서와 상관없이 — 8차 발견 109) */
  const ambOf = s => ['F', 'M'].flatMap(role => kinOf(s, role).filter(f => !f.birth).map(f => ({ f, role, births: [...new Set(rest.flatMap(o => kinOf(o, role)).filter(g => N(g.name) === N(f.name) && g.birth).map(g => g.birth))].sort() })).filter(x => x.births.length >= 2)), amb = s => ambOf(s).length > 0;
  [...rest.filter(s => !amb(s) && aK(s.address)), ...rest.filter(s => !amb(s) && !aK(s.address)), ...rest.filter(amb)].forEach(s => {
    const fit = groups.filter(g => !g.some(o => clash(o, s)) && g.some(o => same(o, s)));
    if (fit.length === 1) fit[0].push(s); else { groups.push([s]); if (fit.length > 1) {
      /* 가릴 수 없는 부모는 카드를 만들지 않는다(같은 이름의 카드가 셋이 되지 않게) — 학생의 기타 칸에 이름만 적어 두고 사람이 정한다 */
      if (amb(s)) { const a = ambOf(s); s.hold = a.map(x => x.f); s.memo = [s.memo, ...a.map(x => `${x.role === 'F' ? '부' : '모'}: ${x.f.name}(생년월일 없음 — 확인 필요)`)].filter(Boolean).join(' / ');
        notes.push(`${s.name}: ${a.map(x => `${x.role === 'F' ? '아버지' : '어머니'} ${x.f.name}의 생년월일이 적혀 있지 않은데 같은 이름의 분이 둘(${x.births.join(', ')})`).join(', ')}이라 어느 가정인지 가릴 수 없어 따로 두었습니다(그 부모의 카드는 만들지 않고 기타 칸에 적어 둠). 가져온 뒤 카드의 "정리"로 가정에 옮겨 주세요.`); }
      else notes.push(`${s.name}: 주소가 없고 맞는 가정이 둘 이상이라 따로 두었습니다. 가져온 뒤 카드의 "정리"로 가정에 옮겨 주세요.`); } }
  });
  const b = { houses: [], people: [], visits: [], notes, photos, addNote: true, roster: true };
  let nPar = 0, nSplit = 0;
  groups.forEach(g => {
    const h = H0(); h.address = (g.find(s => s.address) || {}).address || ''; b.houses.push(h);
    const mem = [], add = o => { const p = Object.assign(P0(), o, { hid: h.id, ord: mem.length }); mem.push(p); return p; };
    /* 가족 줄의 사람(여러 학생의 표에 겹쳐 나오면 한 번만, 빈 칸은 서로 채운다) */
    const kin = new Map();
    /* 부모 밖의 가족은 이름만이 아니라 친가 · 외가와 관계 · 생년월일까지 같아야 한 분이다 — 친조모와 외조모의 이름이 같아도 한 분을 버리지 않는다(14차 발견 345) */
    const kKey = (role, f) => { if (role === 'F' || role === 'M') return role + '|' + f.name; const r = N(f.rel), sd = /외/.test(r) ? '외' : '친', rg = r.replace(/^[친외]/, '').replace(/할머니$/, '조모').replace(/할아버지$/, '조부'); let k = 'K|' + sd + '|' + rg + '|' + f.name, n = 1; while (kin.has(k) && kin.get(k).birth && f.birth && kin.get(k).birth !== f.birth) k = 'K|' + sd + '|' + rg + '|' + f.name + '#' + ++n; return k; };
    g.forEach(s => s.fam.forEach(f => { if (s.hold && s.hold.includes(f)) return; const role = hwpRole(f.rel), k = kKey(role, f), o = kin.get(k); if (!o) kin.set(k, Object.assign({ role }, f)); else { if (!o.birth) o.birth = f.birth; ['church', 'etc'].forEach(x => { if (!o[x]) o[x] = f[x]; else if (f[x] && N(f[x]) !== N(o[x]) && !o[x].split(' / ').some(v => N(v) === N(f[x]))) { o[x] = [...o[x].split(' / '), f[x]].sort().join(' / '); if (x === 'church') { o.clash = o[x]; notes.push(`${f.name}: 두 표에 교회 · 직분이 다르게 적혀 있습니다(${o[x]}). 아래 "우리 교회 교인인지"에서 골라 주세요.`); } } }); } }));
    const kinP = f => {
      const office = (/목사|전도사|장로|권사|안수집사|집사|성도/.exec(N(f.church)) || [''])[0], rest = N(f.church) === office ? '' : f.church, here = !!office && !HWP_NOT_HERE.test(f.church + ' ' + f.etc);
      return Object.assign({ name: f.name, birth: f.birth, office, status: here && !f.clash ? '재적' : '비교인', dept: here && !f.clash ? ADULT : '', note: [rest && (office ? rest : `교회: ${rest}`), f.etc].filter(Boolean).join(' / '), _fam: 1 }, f.clash ? { _mem: f.clash } : null);   // _fam: 학생 표의 가족 줄 — 교적부에 이미 있는 분의 상태를 이 줄로 바꾸지 않는다(11차 발견 260)   // _mem: 표마다 다르게 적혀 있어 사람이 고를 것(9차 발견 142)
    };
    const F = [...kin.values()].find(f => f.role === 'F'), M = [...kin.values()].find(f => f.role === 'M');
    /* 부모 가운데 어머니만 우리 교인이면 어머니가 세대주(2026-12-31 교역자) — 전에는 늘 아버지가 세대주라 비교인이 세대주인 가정이 생겼다 */
    const pF = F && kinP(F), pM = M && kinP(M), mFirst = !!pF && !!pM && pF.status !== '재적' && pM.status === '재적', addF = () => { if (pF) { add(Object.assign(pF, { rel: mFirst ? '배우자' : '세대주', sex: '남' })); nPar++; } }, addM = () => { if (pM) { add(Object.assign(pM, { rel: pF && !mFirst ? '배우자' : '세대주', sex: '여' })); nPar++; } };
    if (mFirst) { addM(); addF(); } else { addF(); addM(); }
    /* 부모 없이 조부 · 조모만 적힌 집(조손 가정): 조부(없으면 조모)가 세대주, 학생과 형제자매는 손자 · 손녀 — 세대주 없이 "딸"로만 적으면 누구의 딸인지 알 수 없다(8차 발견 140) */
    /* 조부모는 친가 · 외가로 먼저 나눈다 — 표에 적힌 줄의 순서와 상관없이 같은 쪽 두 분만 부부로 본다(13차 발견 330). 한 집(학생과 사는 쪽)은 조부가 있는 쪽(둘 다 있으면 친가),
       없으면 조모가 있는 쪽(둘 다 있으면 친가). 다른 쪽 조부모는 따로 한 가정으로 두고 기타에 적는다(친가의 조부와 외가의 조모는 부부가 아니다 — 12차 발견 292) */
    const side = f => (/외/.test(N(f.rel)) ? '외' : '친'), GR = { 친: {}, 외: {} };
    if (!F && !M) [...kin.values()].forEach(f => { const r = N(f.rel), k = /^(조부|할아버지|친조부|외조부|외할아버지|친할아버지|祖父)$/.test(r) ? 'F' : /^(조모|할머니|친조모|외조모|외할머니|친할머니|祖母)$/.test(r) ? 'M' : ''; if (k && !GR[side(f)][k]) GR[side(f)][k] = f; });
    const main = GR.친.F ? '친' : GR.외.F ? '외' : GR.친.M ? '친' : '외', oth = main === '친' ? '외' : '친', GF = GR[main].F || null, GM = GR[main].M || null, G2 = [GR[oth].F, GR[oth].M].filter(Boolean);
    const grand = !!(GF || GM), mat = grand && main === '외', gk = sex => (sex === '여' ? (mat ? '외손녀' : '손녀') : sex === '남' ? (mat ? '외손자' : '손자') : mat ? '외손주' : '손주');   // 외조부 · 외조모와 사는 손주는 외손자 · 외손녀로 적어 외가라는 것을 남긴다(9차 발견 166)
    if (GF) add(Object.assign(kinP(GF), { rel: '세대주', sex: '남' })); if (GM) add(Object.assign(kinP(GM), { rel: GF ? '배우자' : '세대주', sex: '여' }));
    if (grand && G2.length) { const h2 = H0(); h2.address = ''; b.houses.push(h2); /* 따로 두는 가정의 주소는 표에 근거가 없다 — 학생의 주소를 옮겨 적지 않는다(14차 발견 346) */ const was = (GF || GM).rel;
      G2.forEach((f, i) => b.people.push(Object.assign(P0(), kinP(f), { hid: h2.id, ord: i, rel: i ? '배우자' : '세대주', sex: f === GR[oth].F ? '남' : '여', note: [kinP(f).note, `학생 ${g.map(x => x.name).join(' · ')}의 ${f.rel}(학생 표) — 함께 적힌 ${was}와 친가 · 외가가 달라 한 집으로 넣지 않았습니다`].filter(Boolean).join(' / ') }))); nSplit++; }
    /* 학생 */
    g.forEach(s => {
      const p = add({ name: s.name, sex: s.sex, birth: s.birth, phone: s.phone, hobby: s.hobby, school: s.school, faith: normFaith(s.faith), note: s.memo, rel: grand ? gk(s.sex) : s.sex === '여' ? '딸' : s.sex === '남' ? '아들' : '자녀', status: '재적', dept: s.dept });
      if (!p.dept) p.dept = guessDept(p, mem, false) || '';
      if (s.img) photos.set(p.id, s.img);
    });
    /* 학생으로 들어오지 않은 형제자매 · 그 밖의 가족 */
    [...kin.values()].forEach(f => {
      if (f.role === 'F' || f.role === 'M' || f === GF || f === GM || G2.includes(f) || g.some(s => s.name === f.name)) return;
      const o = kinP(f); add(Object.assign(o, 'BSC'.includes(f.role) ? { rel: grand ? gk(f.role === 'B' ? '남' : f.role === 'S' ? '여' : '') : f.role === 'B' ? '아들' : f.role === 'S' ? '딸' : '자녀', sex: f.role === 'B' ? '남' : f.role === 'S' ? '여' : '' } : { rel: f.rel }));
    });
    b.people.push(...mem);
  });
  if (nSplit) notes.push(`친가와 외가의 조부모가 함께 적힌 표 ${nSplit}개 — 한 집으로 넣지 않고, 학생과 함께 적힌 쪽이 아닌 조부모는 따로 한 가정으로 두었습니다(기타에 적어 둠). 맞게 고쳐 주세요.`);
  if (nPar) notes.push('가족사항의 부모 · 형제자매는 직분이 적힌 분만 교인(장년부 · 재적)으로, 나머지는 비교인으로 넣습니다(숫자에 세지 않습니다). 형제자매는 자기 부서의 명단을 가져오면 재적으로 바뀌고, 그 밖에는 카드에서 바꿉니다.');
  if (photos.size) notes.push('사진은 세로 3:4로 가운데를 잘라 넣습니다. 이미 사진이 있는 카드에는 넣지 않습니다.');
  return b;
}

/* 파일 속 사진(jpg · png · gif · bmp) → 교적부의 사진 꼴(3:4, 360×480 JPEG). 가운데를 기준으로 자른다 */
async function hwpPhotoData(im) {
  try {
    const bmp = await createImageBitmap(new Blob([im.bytes], { type: 'image/' + (im.ext === 'jpg' ? 'jpeg' : im.ext) })), W = 360, H = 480, cv = document.createElement('canvas');
    cv.width = W; cv.height = H; const k = Math.max(W / bmp.width, H / bmp.height), w = bmp.width * k, h = bmp.height * k, ctx = cv.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.drawImage(bmp, (W - w) / 2, (H - h) / 2, w, h);
    let data = cv.toDataURL('image/jpeg', 0.85); if (data.length > 160000) data = cv.toDataURL('image/jpeg', 0.7);
    return data;
  } catch (e) { return ''; }
}
