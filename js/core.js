'use strict';
/* 중앙성서교회 교적부 — 공통: 도구 · 자료 짜임 · 화면 틀 · 창 · 알림 · 인쇄
   자료 짜임은 지금 쓰는 종이 교적부(교인기록카드 · 뒷면 심방카드)의 칸을 그대로 따른다. */
const VERSION = '2026-12-16';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clone = o => JSON.parse(JSON.stringify(o));
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-2);
const pad = (n, w = 2) => String(n).padStart(w, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => iso(new Date());
const nowISO = () => new Date().toISOString();
const dayOf = t => { const d = new Date(t); return t && !isNaN(d) ? iso(d) : String(t || '').slice(0, 10); };   // 저장된 시각 → 이 컴퓨터의 날짜(글자를 잘라 쓰면 오전 9시 전에는 하루 전 날짜가 된다)
const YEAR = () => new Date().getFullYear();
const ko = (a, b) => String(a).localeCompare(String(b), 'ko', { numeric: true });

/* 날짜: 650312 · 65.3.12 · 1965-3-12 · 19650312 · 1965 처럼 적어도 1965-03-12 꼴로 맞춘다 */
/* next = true: 작성일 · 변동일 · 심방일처럼 내년 날짜를 미리 적을 수 있는 칸(12월에 적는 270103 → 2027-01-03). 생년월일은 올해까지만 2000년대로 본다 */
function normDate(s, next) {
  const t = String(s || '').trim(); if (!t) return '';
  const ok = (y, m, d) => y >= 1880 && y <= YEAR() + 1 && (m == null || (m >= 1 && m <= 12)) && (d == null || (d >= 1 && d <= 31));
  const out = (y, m, d) => (ok(y, m, d) ? y + (m != null ? '-' + pad(m) + (d != null ? '-' + pad(d) : '') : '') : y >= 1000 && m != null ? `${y}-${pad(m)}${d != null ? '-' + pad(d) : ''}` : t);   // 없는 날짜(2016년13월11일 · 20280101)도 날짜 꼴로 풀어 두어 저장할 때 걸리게(19차 발견 606)
  const yy = n => (n <= (YEAR() + (next ? 1 : 0)) % 100 ? 2000 + n : 1900 + n);
  let m;
  if ((m = t.match(/^(\d{4})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})\s*[.일]?$/))) return out(+m[1], +m[2], +m[3]);
  if ((m = t.match(/^(\d{2})\s*[.\-/]\s*(\d{1,2})\s*[.\-/]\s*(\d{1,2})\.?$/))) return out(yy(+m[1]), +m[2], +m[3]);
  if ((m = t.match(/^(\d{4})\s*[.\-/년]\s*(\d{1,2})\s*[.월]?$/))) return out(+m[1], +m[2]);
  if (/^\d{8}$/.test(t)) { const y = +t.slice(0, 4), mo = +t.slice(4, 6), dd = +t.slice(6); return ok(y, mo, dd) || y < 1880 || y > YEAR() + 1 ? out(y, mo, dd) : `${y}-${pad(mo)}-${pad(dd)}`; }   // 20161311처럼 달력에 없는 숫자는 2016-13-11로 풀어 두어 저장할 때 '없는 날짜'로 걸리게(18차 발견 570)
  if (/^\d{6}$/.test(t) && !(+t.slice(2, 4) >= 1 && +t.slice(2, 4) <= 12) && +t.slice(0, 4) >= 1880 && +t.slice(0, 4) <= YEAR() + 1 && +t.slice(4) >= 1 && +t.slice(4) <= 12) return out(+t.slice(0, 4), +t.slice(4));   // 201603 = 2016년 3월
  if (/^\d{6}$/.test(t)) return out(yy(+t.slice(0, 2)), +t.slice(2, 4), +t.slice(4));
  if ((m = t.match(/^(\d{4})년?$/))) return out(+m[1]);
  return t;
}
/* 쓸 수 있는 날짜인가 — 연 · 연-월 · 연-월-일 어느 꼴이든 **적힌 부분은 모두** 달력에 있어야 한다(13월 · 0월 · 2월 30일은 안 된다). 1880년부터 올해(next이면 내년)까지.
   제적한 날을 받는 모든 길(카드 고치기 · 명단 · 다듬기)이 이 함수 하나로 가린다(10차 발견 209) */
const dateOK = (v, next) => { const m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(String(v || '')); if (!m) return false; const y = +m[1], mo = m[2] ? +m[2] : null, d = m[3] ? +m[3] : null;
  if (y < 1880 || y > YEAR() + (next ? 1 : 0) || (mo != null && (mo < 1 || mo > 12))) return false; if (d == null) return true; const t = new Date(y, mo - 1, d); return t.getMonth() === mo - 1 && t.getDate() === d; };
/* 가져오는 생년월일이 달력에 없거나(13월 · 2월 30일 · 음력 31일) 오늘보다 뒤이면: 믿을 수 있는 데까지 — 달이 맞으면 해 · 달, 달도 틀리면 해만(20차 발견 676 · 677) */
const birthFix = (b, lunar) => { const t = today(), ok = v => dateOK(v) && v <= t.slice(0, v.length); if (!b || (ok(b) && !(lunar && /-31$/.test(b)))) return { birth: b, bad: false }; if (dateOK(b) && b > t.slice(0, b.length)) return { birth: '', bad: true }; return { birth: [b.slice(0, 7), b.slice(0, 4)].find(v => v.length < b.length && ok(v)) || '', bad: true }; };
const dateOdd = v => /^\d{4}\s*[-./]\s*\d{1,2}(\s*[-./]\s*\d{1,2})?$/.test(String(v || '').trim()) && !dateOK(v, true);   // 날짜처럼 적었는데 달력에 없다(2026-13 · 2026-00 · 2026/02/32)
function ageOf(b) {
  const m = String(b || '').match(/^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?/); if (!m) return '';
  const n = new Date(); let a = n.getFullYear() - +m[1];
  if (m[2] && m[3] && (n.getMonth() + 1 < +m[2] || (n.getMonth() + 1 === +m[2] && n.getDate() < +m[3]))) a--;
  return a < 0 || a > 130 ? '' : a;
}
/* 화면에 보이는 나이는 늘 "만 n세". 생년만 있고 월 · 일이 없으면 생일이 지났는지 모르므로 "만 60~61세"로 적는다 */
const ageText = b => { const a = ageOf(b); return a === '' ? '' : /^\d{4}-\d{2}-\d{2}/.test(String(b)) ? `만 ${a}세` : `만 ${Math.max(a - 1, 0)}~${a}세`; };
/* 고인의 나이는 지금 나이가 아니라 소천한 날의 나이(향년 만 n세). 소천한 날이나 생년월일을 다 모르면 적지 않는다 */
const ageAtText = (b, d) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(b || ''), k = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ''); if (!m || !k) return ''; let a = +k[1] - +m[1]; if (+k[2] < +m[2] || (+k[2] === +m[2] && +k[3] < +m[3])) a--; return a < 0 || a > 130 ? '' : `향년 만 ${a}세`; };
const agePText = p => (isRip(p) ? ageAtText(p.birth, p.statusDate) : ageText(p.birth));
function normPhone(s) {
  const t = String(s || '').trim(), d = t.replace(/\D/g, '');
  if (!d || /[^\d\s\-().]/.test(t)) return t;
  if (d.length === 11 && d.startsWith('01')) return `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`;
  if (d.startsWith('02') && (d.length === 9 || d.length === 10)) return `02-${d.slice(2, d.length - 4)}-${d.slice(-4)}`;
  if (d.length === 10 || d.length === 11) return `${d.slice(0, 3)}-${d.slice(3, d.length - 4)}-${d.slice(-4)}`;
  if (d.length === 8) return `${d.slice(0, 4)}-${d.slice(4)}`;
  return t;
}
const normSex = s => { const t = String(s || '').trim(); return /^(남|ㄴ|[13]$|m)/i.test(t) ? '남' : /^(여|ㅇ|[24]$|f)/i.test(t) ? '여' : t; };
const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const chosung = s => [...String(s)].map(c => { const k = c.charCodeAt(0) - 0xAC00; return k >= 0 && k < 11172 ? CHO[Math.floor(k / 588)] : c; }).join('');

/* ---------- 자료 짜임 ---------- */
const LISTS0 = {
  depts: ['장년부', '청년부', '중고등부', '초등부', '영유치부'],
  faiths: ['세례', '입교', '유아세례', '학습', '없음'],
  offices: ['목사', '전도사', '장로', '권사', '안수집사', '집사', '성도'],
  rels: ['세대주', '배우자', '아들', '딸', '부', '모', '며느리', '사위', '손자', '손녀', '형제', '자매', '배우자의 형제', '배우자의 자매'],
};
const LIST_LABEL = { depts: '소속', faiths: '신급', offices: '직분', rels: '관계' };
const STATUSES = ['재적', '이명', '전출', '소천', '제적', '보관', '비교인', '타교인'];   // 비교인 = 가족사항에만 적는, 교인이 아닌 가족 · 타교인 = 다른 교회에 나가는 가족(2026-12-23 교역자) · 전출 = 이사 등으로 떠난 분(2026-12-29 교역자). 다루는 법은 이명과 같다
const NON = ['비교인', '타교인'], isNon = p => !!p && NON.includes(p.status);   // 우리 교회 교인이 아닌 분: 재적 · 등록 숫자에 세지 않는다
const GONE = ['이명', '전출', '소천', '제적', '보관'];
/* 고인(소천하신 분): 이름 앞에 십자가(✝)를 붙이고, 연락처 · 주소 같은 개인정보는 회색으로 — 목록 · 카드 · 가족사항 · 가족 관계 · 가계도 · 명단 · 인쇄 어디서나 같다(2026-12-18 교역자).
   표시는 화면에만 쓰고 저장하는 이름에는 넣지 않는다(엑셀 · 백업도 그대로) */
/* "별세"를 "소천"으로 바꿨다(2026-12-20 교역자). 서버에 저장하는 값은 전처럼 '별세' — 새로 고치지 않고 열어 둔 옛 화면이 '소천'을 모르는 상태로 보고 저장할 때 재적으로 되돌리는 일을 막으려고.
   읽을 때(서버 · 백업 파일 · 예전 명단) '별세'는 '소천'으로 바꿔 쓰고(reindex), 서버에 올릴 때만 '별세'로 적는다(stOut). 화면 · 엑셀 · 인쇄 · 백업 파일은 모두 "소천" */
const ST_OLD = '\uBCC4\uC138', stOut = s => (s === '소천' ? ST_OLD : s), stIn = s => (String(s || '').trim() === ST_OLD ? '소천' : s);
const isRip = p => !!p && p.status === '소천';
const ripMark = p => (isRip(p) ? '<span class="rip" title="고인(소천)" aria-label="고인">✝</span>' : '');
const ripName = p => (isRip(p) ? '✝ ' : '') + ((p && p.name) || '');
/* 제적 · 보관 · 복적 — 떠난 사람은 지우지 않고 상태를 바꾼다.
   제적(out) = 교적에서 뺀 사람. 날짜와 까닭을 남긴다.
   보관(keep) = 제적한 지 오래되어 따로 치워 둔 사람. 제적한 날 · 까닭은 그대로 둔다. 교적 카드 목록에는 나오지 않고 명단 → 보관에서 본다.
   제적 명단으로(back) = 보관에서 다시 제적으로.   복적(in) = 다시 재적으로. 떠났던 날 · 까닭은 기타 칸에 남긴다. */
function setStanding(ps, op, date, why) {
  const now = nowISO();   // 떠난 날은 저절로 오늘로 적지 않는다: 종이 카드를 옮기는 중이라 모두 올해가 된다(2026-12-23 교역자: "보관일자는 비워두고, 사람이 임의로 추가할 수 있도록")
  ps.forEach(p => {
    if (op === 'out') { p.status = '제적'; p.statusDate = date || ''; if (why) p.statusNote = why; }
    else if (op === 'keep') p.status = '보관';   // 제적한 날 · 까닭은 그대로(날짜를 모르면 모르는 채로 — 보관한 날을 제적일로 적지 않는다)
    else if (op === 'back') p.status = '제적';
    else if (op === 'in') { const bad = p.statusDate ? (!dateOK(p.statusDate, true) ? '없는 날짜' : goneDateBad(p.statusDate, p.birth)) : '', nt = backNote(p.status, bad ? '' : p.statusDate, [p.statusNote, bad && `변동일 ${p.statusDate}(확인 필요)`].filter(Boolean).join(', '), p.note);   /* 맞지 않는 옛 날짜를 복적 기록의 날짜로 굳히지 않는다(663) */ p.status = '재적'; p.statusDate = ''; p.statusNote = ''; p.note = tidyNote([p.note, nt].filter(Boolean).join(' / ')); }
    else if (op === 'unrip') { p.status = '재적'; p.statusDate = ''; p.statusNote = ''; }   // 소천을 잘못 눌렀을 때: 복적 기록 없이 재적으로(17차 발견 488)
    const h = IDX.house.get(p.hid); if (h) h.updated = now;
  });
}
/* 복적 기록(기타 칸에 남기는 글): 보관을 거친 분은 적힌 날이 제적한 날이다 — "보관 2019-04-01"로 적지 않는다(17차 발견 512) */
const backNote = (st, date, why, note) => `복적 ${today()}(${st === '보관' && /교적 상태 [^/]*\(확인 필요\)/.test([why, note].join(' / ')) ? ['보관', date].filter(Boolean).join(' ') /* 명단의 상태가 엇갈려 보관해 둔 분은 제적한 적이 없다(20차 발견 674) */ : st === '보관' ? ['제적', date].filter(Boolean).join(' ') + ', 보관 경유' : [st, date].filter(Boolean).join(' ')}${why ? ', ' + why : ''})`;
/* 변동일(이명 · 소천 · 제적한 날)이 맞지 않는 까닭 — 오늘보다 뒤 · 태어나기 전. 맞으면 ''(연도만 적힌 것은 견줄 수 있는 만큼만 견준다 — 17차 발견 487) */
const goneDateBad = (date, birth) => { const d = String(date || ''), b = String(birth || ''), t = today(); if (!/^\d{4}/.test(d)) return ''; if (d > t.slice(0, d.length)) return '오늘보다 뒤입니다'; const n = Math.min(d.length, b.length); return /^\d{4}/.test(b) && d.slice(0, n) < b.slice(0, n) ? '생년월일보다 앞섭니다' : ''; };
/* 가족 줄 종교 칸: 기독교 계열(개신교 · 기독교(장로교) · 예수교 …)이면 교인으로 본다(17차 발견 511) */
const isChristian = r => { let s = String(r || ''); { const m = /(에서|→|->)\s*(.+?)\s*(으로|로)?\s*(개종|옮|바꿈|$)/.exec(s); if (m) s = m[2]; } s = s.replace(/(무교|불교|천주교|가톨릭|원불교|유교|이슬람교?)\s*(은|는|이|가)?\s*(아님|아닌|아니)\S*/g, ' ');   /* 옮긴 뒤의 종교를 먼저 본다 · "무교 아님"은 무교가 아니다(20차 발견 666) */ if (/비\s*기독|비\s*개신|안\s*믿|불신|무교/.test(s)) return false;
  s = s.replace(/(장로교|감리교|침례교|성결교|순복음|루터교|성공회|예수교)\s*(은|는|이|가)?\s*(아님|아닌|아니)\S*/g, ' ');   // 교단만 아니라고 적은 것("기독교(장로교 아님)")은 기독교다(19차 발견 609)
  if (/(기독|개신)\S*?\s*(아님|아닌|아니)/.test(s)) return false; { const m = /(에서|→|->)\s*(.+?)\s*(으로|로)?\s*(개종|옮|바꿈|$)/.exec(s); if (m) s = m[2]; }   // "기독교에서 불교로 개종"은 뒤의 종교
  return /기독|개신|예수교|장로교|감리교|침례교|성결교|순복음|루터교|성공회/.test(s); };   // '비기독교' · '기독교 아님'은 기독교가 아니다(18차 발견 566)
/* 소천하신 날을 묻는다 → { date } (취소하면 null). 날짜를 모르면 비워 둘 수 있다(오늘 날짜로 적지 않는다 — 향년은 날짜를 알 때만 보인다) */
const askRip = (name, birth) => ask(`${name}님 — 소천`, `<p><b>${esc(name)}</b>님을 <b>소천</b>으로 바꿉니다. 카드는 그대로 남고 이름 앞에 ✝가 붙습니다. 가족의 카드에도 그대로 보입니다.</p><div class="form2"><label>소천하신 날 <input id="so-date" class="f" value="" inputmode="numeric" autocomplete="off" autofocus></label></div><div class="hint so-hint" id="so-hint">날짜는 2026-03-01처럼 적습니다. 모르면 비워 두세요.</div>`,
  [{ label: '소천으로 바꾸기', cls: 'primary', val: () => { const el = $('#so-date'), raw = el.value.trim(), d = raw ? normDate(raw, true) : '';
    if (raw && !dateOK(d, true)) { const h = $('#so-hint'); h.textContent = `"${raw}" — 없는 날짜입니다. 2026-03-01처럼 다시 적어 주세요.`; h.classList.add('bad'); el.setAttribute('aria-invalid', 'true'); el.focus(); el.select(); return STAY; }
    { const why = goneDateBad(d, birth); if (why) { const h = $('#so-hint'); h.textContent = `${d} — ${why}. 다시 적어 주세요(모르면 비워 두세요).`; h.classList.add('bad'); el.setAttribute('aria-invalid', 'true'); el.focus(); el.select(); return STAY; } }
    return { date: d }; } }, { label: '취소', cls: 'ghost', val: null }]);
/* 제적할 날과 까닭을 묻는다 → { date, why } (취소하면 null) */
const askOut = (title, who, birth, keep) => ask(title, `<p>${who} ${keep ? '제적하고 바로 <b>보관</b>에 둡니다. 카드는 지워지지 않지만 교적 카드 목록에는 나오지 않고, 명단 → 보관에서 볼 수 있으며' : '<b>제적</b>으로 바꿉니다. 카드는 지워지지 않고, 명단 → 제적에서 볼 수 있으며'} 언제든 복적할 수 있습니다.</p><div class="form2"><label>제적한 날 <input id="so-date" class="f" value="" inputmode="numeric" autocomplete="off"></label><label>까닭 <input id="so-why" class="f" placeholder="예: 3년 넘게 연락이 닿지 않음" autocomplete="off" autofocus></label></div><div class="hint so-hint" id="so-hint">날짜는 2026-03-01처럼 적습니다. 모르면 비워 두고, 나중에 적어도 됩니다.</div>`,
  /* 없는 날짜(2026-02-30)나 날짜가 아닌 글은 받지 않는다 — 오늘 날짜로 바꿔 적지 않고 창을 그대로 두어 다시 적게 한다(9차 발견 144) */
  [{ label: keep ? '보관' : '제적', cls: 'primary', val: () => { const el = $('#so-date'), raw = el.value.trim(), d = raw ? normDate(raw, true) : '';
    if (raw && !dateOK(d, true)) { const h = $('#so-hint'); h.textContent = `"${raw}" — 없는 날짜입니다. 2026-03-01처럼 다시 적어 주세요.`; h.classList.add('bad'); el.setAttribute('aria-invalid', 'true'); el.focus(); el.select(); return STAY; }
    { const why = goneDateBad(d, birth); if (why) { const h = $('#so-hint'); h.textContent = `"${raw || d}" — ${why}. 다시 적어 주세요.`; h.classList.add('bad'); el.setAttribute('aria-invalid', 'true'); el.focus(); el.select(); return STAY; } }   // 카드에서 고칠 때와 같은 잣대: 오늘보다 뒤 · 태어나기 전은 받지 않는다(18차 발견 554)
    return { date: d, why: $('#so-why').value.trim() }; } }, { label: '취소', cls: 'ghost', val: null }]);
const BAPTIZED = ['세례', '입교'];
/* 신급 칸은 "신급(연도)"로 적는다 — 세례(2019). "세례 2019" · "세례2019" · "세례(2019년)" · "세례 2019-04-06"처럼 적어도 그 꼴로 맞춘다.
   세는 일(현황 · 추리기 · 세례교인 · 고르는 목록)에는 연도를 뗀 신급(faithKind)을 쓴다 */
const normFaith = v => { const s = String(v || '').trim(), m = /^([^\d(（]+?)\s*[(（]?\s*((?:19|20)\d{2})(?:\s*년(?:\s*(\d{1,2})\s*월(?:\s*(\d{1,2})\s*일)?)?|\s*[-./]\s*(\d{1,2})(?:\s*[-./]\s*(\d{1,2}))?\.?)?\s*[)）]?$/.exec(s);
  if (m) { const mo = +(m[3] || m[5] || 1), d = +(m[4] || m[6] || 1); return mo >= 1 && mo <= 12 && d >= 1 && d <= 31 ? `${m[1].trim()}(${m[2]})` : s; }   // "세례 2019년 4월 6일"도 읽는다. 없는 달 · 날(2019-45-54)은 고치지 않고 적은 대로 둔다
  const r = /^((?:19|20)\d{2})(?:\s*년|(?:\s*[-./]\s*\d{1,2}){0,2})?\s*\.?\s*[(（]?\s*([^\d()（）.\s][^\d()（）]*?)\s*[)）]?$/.exec(s); return r ? `${r[2].trim()}(${r[1]})` : s; };   // "2024.(입교)"처럼 연도를 앞에 적은 것도 같은 모양으로
const faithKind = v => String(v || '').replace(/\s*[(（]\s*(?:19|20)\d{2}\s*[)）]\s*$/, '').trim(),   // 연도 괄호만 뗀다 — "세례(예정)" · "입교(취소)"는 세례 · 입교로 세지 않는다
   faithYear = v => (/[(（]\s*((?:19|20)\d{2})/.exec(String(v || '')) || [])[1] || '';
const withYear = (faith, date) => { const f = normFaith(faith), y = (/^(?:19|20)\d{2}/.exec(String(date || '')) || [])[0]; return f && y && !faithYear(f) ? `${faithKind(f)}(${y})` : f; };   // 연도가 없는 신급에 그 날짜의 연도를 붙인다
const isBap = p => BAPTIZED.includes(faithKind(p.faith));
const RELIGIONS = ['기독교', '천주교', '불교', '무교'];
let DB = null;
let IDX = { fam: new Map(), house: new Map(), person: new Map(), vis: new Map() };

/* 사람: 종이 카드 칸(번호 · 작성일 · 교구 · 구역 · 이름 … 인도자, 가족사항의 종교 · 기타) + 교적 관리 칸(소속 · 세대주와의 관계 · 상태 · 변동일 · 사유)
   종이의 교구 칸 = parish, 구역(속) 칸 = group. 화면에서는 장년은 "목장 · 셀", 교회학교는 "부서(= 소속 dept) · 목장(= group)"이라고 부른다.
   photo = 사진이 있으면 그 사진의 판 번호(사진 자체는 따로 저장하고 카드를 열 때만 읽는다). pos = 직위 */
/* 기도제목은 세 가지로 나눠 적는다(2026-12-20 교역자: "연초에는 새해 기도제목을 받습니다. 그리고 상시 기도제목이 있고(수능, 배우자 기도 등), 때마다 생기는 기도제목도 있겠죠"):
   prayY = 새해 기도제목(prayYr = 어느 해의 것) · pray = 상시(전부터 있던 칸 — 적혀 있던 것은 여기) · prayT = 때마다(줄마다 "26.12.20 …"처럼 날짜를 앞에) */
const prayYearDef = () => { const t = today(); return String(+t.slice(0, 4) + (+t.slice(5, 7) >= 11 ? 1 : 0)); };   // 11 · 12월에 받는 새해 기도제목은 다음 해의 것
const prayParts = p => [[`새해${p.prayYr ? ' ' + p.prayYr : ''}`, p.prayY], ['상시', p.pray], ['때마다', p.prayT]].filter(x => String(x[1] || '').trim());
const hasPray = p => prayParts(p).length > 0;
/* 새해 기도제목은 해마다 남긴다(2026-12-20 교역자: "새해 기도제목 해년마다 남기세요"): prayY · prayYr = 가장 최근 해의 것(명단 · 인쇄가 읽는 칸), prayH = { 해: 글 } = 그 앞 해들의 것 */
const prayYAll = p => { const m = {}, h = (p && p.prayH) || {}; Object.keys(h).forEach(y => { if (String(h[y] || '').trim()) m[y] = h[y]; }); if (p && String(p.prayY || '').trim()) m[p.prayYr || prayYearDef()] = p.prayY; return m; };   // { 해: 글 } 모두
function prayYSet(p, m) { const ys = Object.keys(m).filter(y => String(m[y] || '').trim()).sort(), last = ys.pop(), h = {}; ys.forEach(y => { h[y] = m[y]; }); p.prayY = last ? m[last] : ''; p.prayYr = last || ''; if (ys.length) p.prayH = h; else delete p.prayH; }   // 가장 최근 해를 prayY로, 나머지는 prayH로
function praySwap(p, yr) { const all = prayYAll(p), rest = Object.assign({}, all); delete rest[yr]; p.prayY = all[yr] || ''; p.prayYr = yr; if (Object.keys(rest).length) p.prayH = rest; else delete p.prayH; }   // 고치는 동안: 칸에 올릴 해를 바꾼다(적던 글은 그 해 것으로 남는다)
/* 기도제목(pray): 심방카드 위의 칸. 기타 칸에 "기도제목: …"으로 적혀 있던 것은 자료 → 가져온 자료 다듬기에서 옮긴다 */
const prayOf = v => { const keep = [], pr = []; String(v || '').split(' / ').forEach(t => { const m = /^\s*기도\s*(?:제목|요청|부탁)?\s*[:：]\s*(.+)$/.exec(t) || /^\s*기도\s*제목\s+(.+)$/.exec(t); if (m) pr.push(m[1].trim()); else if (t.trim()) keep.push(t); }); return { note: keep.join(' / '), pray: pr.join(' / ') }; };
const P0 = () => ({ id: uid(), hid: '', ord: 0, no: '', made: '', rel: '', name: '', hanja: '', sex: '', birth: '', lunar: false, phone: '', email: '', dept: '', parish: '', group: '', faith: '', office: '', service: '', career: '', job: '', school: '', pos: '', jobTel: '', hobby: '', edu: '', guide: '', society: '', socBy: '', training: '', religion: '', status: '재적', statusDate: '', statusNote: '', note: '', pray: '', prayY: '', prayYr: '', prayT: '', sick: '', sickAt: '', photo: '', pa: '', ma: '', paBy: '', maBy: '' });   // pa · ma: 아버지 · 어머니의 카드(다른 가정에 있어도 이어 둔다 — 친척을 찾는 데 쓴다) · paBy · maBy: 그 선을 무엇으로 이었나('' = 사람이 카드에서 직접 · 'f' + 줄의 표시 = 가져온 명단의 그 줄 — 그 줄을 "다른 사람"으로 정할 때 이 선만 끊는다, 10차 발견 180)
/* 카드에 남기는 줄의 표시(links)는 개수로 잘라 버리지 않는다 — 사람이 정한 것이 열두 개를 넘어도 처음 정한 것을 잊지 않게(10차 발견 186). 안전을 위한 끝만 둔다 */
const LINKMAX = 400;
/* 표시 목록을 줄일 때는 **이 줄로 만들었다는 표시('c…')만** 오래된 것부터 뺀다. 사람이 정한 것(같은 사람으로 이은 줄 · "다른 사람" 표시 'x…')은 몇 개가 쌓여도 지우지 않는다(11차 발견 240) */
const capLinks = L => { const cs = L.filter(v => v[0] === 'c'), room = Math.max(40, LINKMAX - (L.length - cs.length)), drop = new Set(cs.slice(0, Math.max(0, cs.length - room))); return L.filter(v => !drop.has(v)); };
/* 부모 카드를 이은 근거(paBy · maBy)가 이 줄(들)의 표시를 담고 있는가: 'f' + 표시 하나 또는 'f' + 표시 + '+' + 표시 (자녀 줄과 부모 줄 — 어느 쪽을 "다른 사람"으로 풀어도 그 선을 끊을 수 있게, 11차 발견 243) */
const bySrc = (by, sigs) => !!by && by[0] === 'f' && by.slice(1).split('+').some(v => sigs.includes(v));
/* 2026-12-17 교역자: 카드에서 뺀 칸(주거환경 · E-mail · 봉사기관 · 수상경력 · 직장의 직위와 전화 · 학력). 화면 · 인쇄 · 명단 · 가져오기에서 쓰지 않는다.
   이미 저장된 값은 그대로 두고(열쇠 이름도 남긴다), 자료 → 가져온 자료 다듬기에서 확인하고 비운다. 새로 생긴 칸: society(전도회) · training(교육내용) */
const DROPPED = ['email', 'service', 'career', 'pos', 'jobTel', 'edu'];
/* 교육내용은 "내용(수료연도)" 또는 "내용(수료연도-학기)"로 적는다 — 새가족 수료(26), 성경공부반 수료(26-2). 연도는 두 자리, 여러 개는 쉼표로.
   "새가족 수료 2026" · "성경공부반 수료 26년 2학기" · "… 2026-2"처럼 적어도 같은 모양으로 바꾼다. 알아볼 수 없는 것("제자훈련 1기")은 적은 대로 둔다 */
const normTrain = v => String(v || '').split(/\s*[,，\n]\s*/).map(t => {
  const s = t.trim(), C = '^(.*?[^\\d\\s(（.\\-/])', T = '(?:\\s*년\\s*(?:([1-4])\\s*학기)?|\\s*-\\s*([1-4])(?:\\s*학기)?|\\s+([1-4])\\s*학기)?';   // 학기는 1~4만. 점(2026.5)은 달일 수 있어 바꾸지 않는다
  const m = new RegExp(C + '\\s*[(（]\\s*(?:19|20)?(\\d{2})' + T + '\\s*[)）]$').exec(s)   // 괄호 안: (26) · (2026) · (26-2) · (2026년 2학기)
    || new RegExp(C + '\\s+(?:19|20)(\\d{2})' + T + '$').exec(s)                           // 괄호 없이 네 자리 연도: 2026 · 2026-2 · 2026년 2학기
    || new RegExp('^(.*(?:수료|이수|졸업|마침|완료))\\s+(\\d{2})(?:\\s*년\\s*(?:([1-4])\\s*학기)?|\\s*-\\s*([1-4])(?:\\s*학기)?)$').exec(s)   // 괄호 없이 두 자리: "… 수료 26년 2학기" · "… 수료 26-2"처럼 수료했다는 말이 있을 때만("창세기 12-3"은 성경 범위다)
    || new RegExp(C + '\\s+(\\d{2})\\s*년(?:\\s*([1-4])\\s*학기)?$').exec(s);
  if (!m) return s; const term = m[3] || m[4] || m[5]; return `${m[1].trim()}(${m[2]}${term ? '-' + term : ''})`;
}).filter(Boolean).join(', ');
/* 교육내용 칸을 항목 하나씩으로 — 쉼표 · 전각 쉼표 · 줄바꿈 · 빗금으로 나뉘어 있어도 같은 모양으로 맞춰 견준다(11차 발견 267) */
/* 가운뎃점(·)은 "찬양·예배학교"처럼 과정 이름 안에도 쓰므로, 나뉜 쪽이 모두 수료 기록(…수료 · …(17))처럼 보일 때만 항목 경계로 본다(12차 발견 305) */
/* 수료 기록 한 토막: 끝이 "(17)" 꼴이거나, 과정 이름 뒤에 수료 · 이수 · 졸업 …(뒤에 연도 · 학기가 붙어도 됨)이 온다. "졸업" 한 낱말만으로는 기록이 아니다(13차 발견 336 — "졸업·진급예배 수료"는 한 과정) */
const TRAIN_ONE = /[(（]\s*(?:19|20)?\d{2}(?:\s*-\s*[1-4])?\s*[)）]$|\S\s*(?:수료|이수|졸업|마침|완료)(?:\s*(?:19|20)?\d{2}\s*년?)?(?:\s*-?\s*[1-4]\s*(?:학기)?)?$/;
/* 가운뎃점으로 나눌 때는 토막마다 제 연도가 있거나 "수료 · 이수"로 끝나야 한다 — "초등부 졸업·진급예배 수료(17)"는 한 과정이다(14차 발견 358) */
const TRAIN_CUT = /[(（]\s*(?:19|20)?\d{2}(?:\s*-\s*[1-4])?\s*[)）]$|(?:수료|이수)(?:\s*(?:19|20)?\d{2}\s*년?)?(?:\s*-?\s*[1-4]\s*(?:학기)?)?$|(?:졸업|마침|완료)\s*(?:19|20)?\d{2}\s*년?(?:\s*-?\s*[1-4]\s*(?:학기)?)?$/;
const trainList = v => [...new Set(String(v || '').split(/\s*[,，\n/]\s*/).flatMap(t => { const ps = t.split(/\s*·\s*/); return ps.length > 1 && ps.every(x => TRAIN_ONE.test(x.trim()) && TRAIN_CUT.test(x.trim())) ? ps : [t]; }).map(t => normTrain(t)).filter(Boolean))];
/* 봉사기관 칸에 적혀 있던 전도회(남전도회 · 여전도회 · 선교회)는 버리지 않고 전도회 칸으로 옮긴다 */
const socTok = p => { const seen = new Set(); return String(p.service || '').split(/\s*[,，\n/·]\s*/).map(t => t.trim()).filter(t => /전도회|선교회/.test(t) && !/미가입|탈퇴|없음|아님|안함|해당없/.test(t.replace(/\s/g, '')))   /* "미 가입"처럼 띄어 써도 가입하지 않은 것(13차 발견 337) */.filter(t => { const k = t.replace(/\s/g, ''); if (seen.has(k)) return false; seen.add(k); return true; }); };   // 같은 전도회가 되풀이되어 있으면 한 번만(11차 발견 268)
const socList = v => String(v || '').split(/\s*[,，\n/·]\s*/).map(t => t.replace(/\s/g, '')).filter(Boolean);   // 전도회 칸을 이름 하나씩으로(빈칸은 뺀다)
const societyOf = p => (p.society ? p.society : socTok(p).join(', ')), societyLeft = p => { if (!p.society) return ''; const have = socList(p.society); return socTok(p).filter(t => !have.includes(t.replace(/\s/g, ''))).join(', '); };   // 이름 전체가 같아야 같은 전도회다 — "1남전도회"는 "11남전도회"에 들어 있는 글자지만 다른 전도회다(10차 발견 211)   // societyLeft: 이미 적힌 전도회와 다른, 봉사기관의 전도회
const H0 = () => ({ id: uid(), address: '', tel: '', housing: '', updated: nowISO() });
const V0 = hid => ({ id: uid(), hid, date: '', by: '', bible: '', hymn: '', text: '', pray: '' });
/* 같은 심방 기록인가: 날짜 · 심방자 · 성경 · 찬송 · 소견 · 기도제목이 모두 같아야 같다(날짜와 소견만 같고 기도제목이 다른 것은 서로 다른 기록 — 지우지 않는다).
   coversVisit: 가져오는 줄(inc)에 적힌 칸이 이미 있는 기록(ex)과 모두 같다 — 같은 파일을 다시 가져올 때만 쓴다(손으로 기도제목을 덧붙인 기록이 있어도 또 넣지 않게) */
const VKEYS = ['date', 'by', 'bible', 'hymn', 'text', 'pray'], vv = (v, k) => String((v && v[k]) || '').trim();
const sameVisit = (a, b) => VKEYS.every(k => vv(a, k) === vv(b, k)), coversVisit = (ex, inc) => VKEYS.every(k => !vv(inc, k) || vv(inc, k) === vv(ex, k));
/* 가정이 합쳐질 때 심방 기록을 옮긴다. 모든 칸이 같은 기록이 이미 있을 때만 하나로 본다 */
function moveVisitsTo(from, to) { DB.visits = DB.visits.filter(v => { if (v.hid !== from) return true; const o = DB.visits.find(x => x !== v && x.hid === to && sameVisit(x, v)); if (o) { if (o.src && v.src) { const all = [...new Set(o.src.split(',').concat(v.src.split(',')))].sort().join(','); if (all.length <= 300) o.src = all; } return false; } v.hid = to; return true; }); }   // 같은 기록은 하나로 — 두 기록의 출처(src)는 함께 남긴다(14차 발견 349)
function blankDB() { return { v: 2, church: window.CBCS_CHURCH || '중앙성서교회', lists: clone(LISTS0), houses: [], people: [], visits: [], shadows: [], att: [], reports: [], backupAt: '', cal: '', soc: null, reg: regSet(null), changed: '' }; }
/* 전도회를 해마다 다시 정하기(교적부 공통 설정): on = 켬 · y = 마지막으로 정한 기준 연도 · n = 그때 바뀐 분 수. 사람 칸 socBy: 'hand' = 카드에서 직접 고친 전도회(저절로 바꾸지 않는다) */
/* soc.t: 손으로 고친 전도회 표 [{ s 성별, n 이름, a 이 나이부터, w 기혼만 }] · soc.old: 표에서 뺀 이름(그 이름으로 적힌 분도 표를 따르던 분으로 본다) */
const socRows = t => (Array.isArray(t) ? t.filter(r => r && ['남', '여'].includes(r.s) && String(r.n || '').trim() && +r.a >= 0).map(r => ({ s: r.s, n: String(r.n).trim(), a: +r.a, w: r.w ? 1 : 0 })) : []);
const socSet = v => { if (!v || typeof v !== 'object') return null; const o = { on: !!v.on, y: +v.y || 0, n: +v.n || 0 }, t = socRows(v.t), old = Array.isArray(v.old) ? v.old.map(String).filter(Boolean) : []; if (t.length) o.t = t; if (old.length) o.old = old; if (v.of && typeof v.of === 'object') o.of = { on: !!v.of.on, y: +v.of.y || 0 }; return o; };   // of: 원로 · 은퇴를 어느 해까지 정했는지(js/ledger.js)
const socPut = o => { DB.soc = Object.assign({}, socSet(DB.soc) || { on: true, y: 0, n: 0 }, o); };
/* 명부(js/ledger.js): { b: 세례교인, i: 유아세례교인, l: 학습, o: 임직 } — 번호 → 칸 */
const LG_KEYS = ['num', 'office', 'name', 'sex', 'age', 'birth', 'office', 'ldate', 'bdate', 'cdate', 'odate', 'rdate', 'by', 'note', 'fa', 'mo', 'fch', 'mch', 'pid', 'nid', 'kd', 'n3'], LG_LINK = ['pid', 'nid', 'kd', 'n3'];   // cdate 입교일 · n3 = 입교인의 세례일을 따로 적었다 · pid · nid · kd: 교적 카드와 이은 표시(js/ledger.js)
const regSet = v => { const o = { b: {}, i: {}, l: {}, o: {} }; Object.keys(o).forEach(k => Object.entries((v && v[k]) || {}).forEach(([no, r]) => { if (!/^[1-9]\d{0,3}$/.test(no) || !r || typeof r !== 'object') return; const x = {}; LG_KEYS.forEach(c => { if (r[c]) x[c] = String(r[c]).slice(0, LG_LINK.includes(c) ? 3000 : 300); }); if (Object.keys(x).length) o[k][no] = x; })); return o; };
const regCount = v => ['b', 'i', 'l', 'o'].reduce((n, k) => n + Object.keys((v && v[k]) || {}).length, 0);
function fixDB(d) {
  d.reg = regSet(d.reg);
  d.v = 2; d.church = d.church || window.CBCS_CHURCH || '중앙성서교회'; d.cal = typeof d.cal === 'string' ? d.cal : ''; d.soc = socSet(d.soc);
  d.lists = Object.assign(clone(LISTS0), d.lists || {}); for (const k in d.lists) if (!LISTS0[k]) delete d.lists[k];
  ['houses', 'people', 'visits', 'att', 'reports'].forEach(k => { if (!Array.isArray(d[k])) d[k] = []; }); d.shadows = [];   // att · reports = 출석부 · 보고서(js/books.js)
  const p0 = P0(), v0 = V0('');
  d.people.forEach(p => { for (const k in p0) if (k !== 'id' && p[k] == null) p[k] = p0[k]; p.no = String(p.no == null ? '' : p.no); });
  d.houses.forEach(h => { ['address', 'tel', 'housing', 'updated'].forEach(k => { if (h[k] == null) h[k] = ''; }); });
  d.visits.forEach(v => { for (const k in v0) if (k !== 'id' && k !== 'hid' && v[k] == null) v[k] = ''; });
  return d;
}
function reindex() {
  KINC.key = '';   // 가족 관계는 다시 계산한다
  DB.people.forEach(p => { if (p.status === ST_OLD) p.status = '소천'; unitFix(p); }); (DB.shadows || []).forEach(p => { if (p.status === ST_OLD) p.status = '소천'; });   // 예전 말로 저장된 것(서버 · 옛 백업)
  const fam = new Map(), house = new Map(), person = new Map(), vis = new Map();
  DB.houses.forEach(h => { house.set(h.id, h); fam.set(h.id, []); });
  DB.people.forEach(p => { person.set(p.id, p); if (!fam.has(p.hid)) fam.set(p.hid, []); fam.get(p.hid).push(p); });
  (DB.shadows || []).forEach(p => { if (fam.has(p.hid)) fam.get(p.hid).push(p); });   // 부서 계정: 볼 수 없는 가족의 요약(가족사항 줄로만 보인다). DB.people에는 없다
  /* 가족사항의 순서: 세대주 → 배우자 → 나머지는 태어난 순서(생년월일이 없는 사람은 그 뒤에, 적힌 순서대로). 가져온 자료든 손으로 적은 카드든 같은 순서로 보인다 */
  const rank = p => (p.rel === '세대주' ? 0 : REL_SPOUSE.includes(p.rel) ? 1 : 2);
  fam.forEach(a => a.sort((x, y) => rank(x) - rank(y) || (rank(x) < 2 ? 0 : (x.birth ? 0 : 1) - (y.birth ? 0 : 1) || (x.birth && y.birth ? (x.birth < y.birth ? -1 : x.birth > y.birth ? 1 : 0) : 0)) || (x.ord || 0) - (y.ord || 0)));
  DB.visits.forEach(v => { if (!vis.has(v.hid)) vis.set(v.hid, []); vis.get(v.hid).push(v); });
  vis.forEach(a => a.sort((x, y) => ((x.date || '9') < (y.date || '9') ? -1 : (x.date || '9') > (y.date || '9') ? 1 : 0)));   // 종이 심방카드처럼 오래된 것부터
  IDX = { fam, house, person, vis }; fam.forEach(coupleMok);
}
/* 부부는 같은 목장 · 셀(2026-12-23 교역자: "목장편성표는 주로 아내의 명의를 앞세우고 있어서 … 세대주이든 배우자이든 한 가정이 목장에 소속되어있는 경우 다른 쪽도 자동으로 목장에 편성하게 하세요").
   세대주와 배우자(둘 다 장년부 재적) 가운데 한 분만 목장이 적혀 있으면 다른 분도 그 목장으로 본다. unitBy = 배우자를 따라 채운 값 — 그 값 그대로이면 배우자의 목장이 바뀔 때 함께 바뀌고,
   손으로 다르게 적으면 그분의 것으로 남는다. 읽을 때 채우는 것이라 서버의 카드를 한꺼번에 고쳐 쓰지 않는다 */
function coupleMok(f) {
  if (f.length < 2) return; const ok = p => !p.shadow && p.status === '재적' && p.dept === ADULT, h = f.find(p => p.rel === '세대주'), w = f.filter(p => REL_SPOUSE.includes(p.rel)), u = p => `${p.parish || ''}|${p.group || ''}`;
  f.forEach(p => { if (p.unitBy && p.unitBy !== u(p)) delete p.unitBy; }); const pair = h && w.length === 1 && ok(h) && ok(w[0]) ? [h, w[0]] : null; f.forEach(p => { if (p.unitBy && (!pair || !pair.includes(p))) delete p.unitBy; }); if (!pair) return;
  pair.forEach((p, i) => { const o = pair[1 - i]; if ((p.unitBy || !p.parish) && !o.unitBy && (o.parish || p.unitBy)) { p.parish = o.parish || ''; p.group = o.group || ''; if (p.parish) p.unitBy = u(p); else delete p.unitBy; } });
}
const famOf = hid => IDX.fam.get(hid) || [];
const headOf = hid => { const f = famOf(hid); return f.find(p => p.rel === '세대주') || f[0] || null; };   // 가정의 이름이 되는 사람(부서 계정에서는 요약으로만 보이는 부모일 수 있다)
const houseName = hid => { const h = headOf(hid); return h && h.name ? h.name : '(이름 없음)'; };
/* 카드 번호: 본래 "등록연도-등록번호"(예: 26-1)로 적는다. 종이 카드에는 빠진 것이 많으니 비워 둘 수 있고, 다른 꼴로 적혀 있으면 적힌 대로 둔다.
   같은 번호인지 · 순서는 noKey / noParts로 본다(26-1 = 26-01 = 2026-1). 두 자리 연도는 내년까지 2000년대(12월에 미리 적는 27-1), 그보다 크면 1900년대 */
const normNo = v => String(v == null ? '' : v).trim().replace(/\s*[-–—―‐‑−ㅡ]\s*/g, '-');
const noParts = v => { const m = /^(\d{2}|\d{4})-(\d+)$/.exec(normNo(v)); if (!m) return null; const yy = +m[1] % 100; return { y: m[1].length === 4 ? +m[1] : (yy <= (YEAR() + 1) % 100 ? 2000 : 1900) + yy, n: +m[2] }; };
const noKey = v => { const t = normNo(v), a = noParts(t); return a ? `${a.y}-${a.n}` : /^\d+$/.test(t) ? String(+t) : t; };
const nextNo = () => { const y = YEAR(); return `${String(y).slice(2)}-${DB.people.reduce((m, p) => { const a = noParts(p.no); return a && a.y === y ? Math.max(m, a.n) : m; }, 0) + 1}`; };   // 올해 번호의 다음 차례
const regYear = p => (p.made ? p.made.slice(0, 4) : (a => (a ? String(a.y) : ''))(noParts(p.no)));   // 등록한 해: 작성일, 없으면 번호의 연도
/* 목장 · 셀: 장년부는 목장(종이의 교구 칸) 아래 셀(구역 칸), 교회학교(장년부가 아닌 소속)는 부서(= 소속) 아래 목장(구역 칸) */
const ADULT = '장년부';
const MEM_OK = ['재적', '비교인', '타교인'];   // 가져올 때 사람이 골라 바꿀 수 있는 상태(제적 · 보관 · 이명 · 소천는 카드에서만 바꾼다)
const isSchool = p => !!p.dept && p.dept !== ADULT;
/* 장년부의 목장 · 셀은 한 가지 꼴로: "5목장" · "2셀" (2026-12-22 교역자: "목장에 2목장이나 2나 2구역을 써도, 셀에 2-1이나 1이라고 써도 … 카드나 왼쪽이나 5목장 2셀로 통일하세요").
   숫자로 된 것만 맞춘다 — "믿음 목장" 같은 이름과 교육부의 반은 적은 그대로. 셀의 앞 숫자가 목장과 다르면("2목장"에 "3-1") 어느 쪽이 맞는지 모르므로 그대로 둔다.
   reindex가 부르므로 손으로 적은 것 · 가져온 것 · 서버에 전부터 있던 것이 모두 같은 꼴로 보인다(서버의 값은 그 카드를 다음에 저장할 때 바뀐다) */
const MOK_N = /^(?:제\s*)?0?(\d{1,2})\s*(?:목장|구역|목)?$/, CELL_N = /^(?:제\s*)?0?(\d{1,2})\s*셀?$/, UNIT_N = /^0?(\d{1,2})\s*(?:[-–—~]|목장)\s*0?(\d{1,2})\s*셀?$/;
function unitFix(p) {
  if (isSchool(p) || (!p.parish && !p.group)) return p; let a = String(p.parish || '').trim(), b = String(p.group || '').trim(), m = UNIT_N.exec(a);
  if (m && !b) { a = m[1]; b = m[2]; } m = MOK_N.exec(a); if (m) a = `${m[1]}목장`;
  m = UNIT_N.exec(b); if (m && (!a || a === `${m[1]}목장`)) { a = `${m[1]}목장`; b = `${m[2]}셀`; } else if ((m = CELL_N.exec(b))) b = `${m[1]}셀`;
  if (p.parish !== a) p.parish = a; if (p.group !== b) p.group = b; return p;
}
const unitOfCode = c => { const m = UNIT_N.exec(c || ''); return m ? `${m[1]}목장 ${m[2]}셀` : c || ''; }, cellOfCode = c => { const m = UNIT_N.exec(c || ''); return m ? `${m[2]}셀` : c || ''; };   // 편성표 · 환우 표의 "2-3"
const mokOf = p => (isSchool(p) ? p.group : p.parish) || '';
const cellOf = p => (isSchool(p) ? '' : p.group) || '';
const unitText = p => (isSchool(p) ? p.group : [p.parish, p.group].filter(Boolean).join(' ')) || '';
const unitNames = p => (isSchool(p) ? ['부서', '목장'] : ['목장', '셀']);
const allMoks = () => [...new Set(DB.people.map(mokOf).filter(Boolean))].sort(ko);
/* 구글 지도에서 주소 찾기. 지도에는 건물까지만 보낸다 — 동 · 호수 같은 상세 주소는 빼고(쉼표 뒤, "101동 902호", "3층") */
const mapAddr = addr => {
  let t = String(addr || '').split(',')[0].replace(/\s*\(.*$/, '').trim();
  t = t.replace(/\s+(\d+|[A-Za-z])동\s*\d+호.*$/, '').replace(/\s+(지하\s*)?[A-Za-z]?\d+(호|층)(\s.*)?$/, '');   // 101동 1502호 · 101동1502호 · B동 302호 · 1502호 · 3층
  const w = t.split(/\s+/);   // 끝의 "101-1502": 앞에 건물 번호(41, 123-4)가 따로 있으면 동-호수다. 번지(가상동 123-4)는 남긴다
  if (w.length > 2 && /^\d+-\d+$/.test(w[w.length - 1]) && w.slice(0, -1).some(x => /^\d+(-\d+)?(번지)?$/.test(x))) w.pop();
  return w.join(' ');
};
const mapURL = addr => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(mapAddr(addr));
/* 소속을 옮길 때: 예전 소속의 목장 · 셀 · 반 이름(고3, 6학년, 2셀 …)은 새 소속에 같은 이름을 쓰는 사람이 있을 때만 남긴다 */
function fitUnits(p, from) {
  if (!from || !p.dept || from === p.dept) return;
  const has = (k, v) => DB.people.some(x => x.id !== p.id && x.dept === p.dept && x[k] === v);
  if (p.group && !has('group', p.group)) p.group = '';
  if (p.parish && (isSchool(p) || !has('parish', p.parish))) p.parish = '';
}
/* 소속으로 추리기: '' = 전체, EDU = 교육부 전체(장년부가 아닌 소속 모두), 그 밖에는 그 소속 */
const EDU = '@edu', ADU = '@adu', inDept = (p, d) => !d || (typeof d === 'function' ? d(p) : d === EDU ? isSchool(p) : d === ADU ? !isSchool(p) : p.dept === d);   // d가 함수이면 그 조건(찾을 때의 "다른 부서")
/* 교적부는 두 쪽으로 나눠 본다: 장년부(초록) / 교육부(주황 — 장년부가 아닌 소속 모두). 어느 쪽인지는 "소속" 칸 하나로 정한다(소속이 비어 있으면 장년부 쪽).
   전체 계정은 위쪽 단추로 쪽을 고르고(S.side), 부서 계정은 자기 쪽으로 고정된다 — 화면에 다른 쪽이 있다는 표시가 없다.
   색은 "지금 보고 있는 쪽"이다: 반대쪽 사람의 카드를 열면 단추와 색이 따라간다(card.js의 followSide). */
const sideOf = p => (isSchool(p) ? 'e' : 'a'), sideName = s => (s === 'e' ? '교육부' : ADULT);
const savedSide = () => { try { return localStorage.getItem('cbcs-side') === 'e' ? 'e' : 'a'; } catch (e) { return 'a'; } };   // 마지막에 본 쪽(화면 설정일 뿐, 교인 자료가 아니다)
/* 앱으로 설치했을 때(웨일 · 크롬의 "페이지를 앱으로 설치")의 창 위쪽 색 · 휴대폰의 주소 줄 색도 지금 보는 쪽을 따른다: 장년부 초록, 교육부 주황(2026-12-18 교역자) */
const SIDE_TINT = { a: '#2f6f3a', e: '#a8521a' };
function paintSide() { document.body.classList.toggle('side-e', S.side === 'e'); { const m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', SIDE_TINT[S.side === 'e' ? 'e' : 'a']); } $$('#side [data-side]').forEach(b => { const on = b.dataset.side === S.side; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }); bookTabs(); }
function setSide(s, keep) { S.side = s === 'e' ? 'e' : 'a'; if (!keep) S.r = null; try { localStorage.setItem('cbcs-side', S.side); } catch (e) { /* 기억하지 못해도 쓰는 데는 지장 없다 */ } paintSide(); topInfo(); }
/* 지금 보는 범위: 전체 계정은 고른 쪽(교육부 쪽에서는 고른 부서가 있으면 그 부서), 부서 계정은 자기 부서 */
const scopeNow = () => (ME.all ? (S.side === 'e' ? (S.fDept || EDU) : ADU) : S.fDept && ME.depts.includes(S.fDept) ? S.fDept : ME.depts.length > 1 ? EDU : ME.dept);   // 부서를 둘 이상 맡은 분: 맡은 부서 전체(서버가 맡은 부서 사람만 내주므로 교육부 전체 = 맡은 부서들)
const moksIn = dept => (dept && dept !== '@none' ? [...new Set(DB.people.filter(p => inDept(p, dept)).map(mokOf).filter(Boolean))].sort(ko) : allMoks());   // 그 소속에서 쓰는 목장 이름
const allOf = k => [...new Set(DB.people.map(p => p[k]).filter(Boolean))].sort(ko);
/* 소속 짐작 — 소속 칸이 비어 있을 때만 쓴다. 적혀 있는 소속은 건드리지 않는다(검정고시 · 조기 졸업처럼 나이와 다른 경우는 교육총괄이 확인해 소속을 직접 정한다).
   - 학년은 태어난 해로 가른다: 초1 = 일곱 살 되는 해, 고3까지 중고등부.
   - 청년부: 만 19세가 되는 해부터 만 39세가 되는 해까지의 미혼. 혼인한 분, 사별 · 이혼한 분은 장년부. 마흔이 되는 해부터는 장년부.
   - 집사 임명을 받으면(그 위 직분 포함) 마흔이 안 되었어도 장년부(isDeacon).
   - 미혼인지는 교적부에 칸이 없어서 가족사항으로 짐작한다(seemsMarried). married = 가져오는 자료에 배우자 · 결혼 칸이 적혀 있을 때 */
const REL_SPOUSE = ['배우자', '처', '남편', '부인', '아내'], REL_ELDER = ['부', '모', '아버지', '어머니', '조부', '조모', '할아버지', '할머니', '장인', '장모', '시부', '시모'], REL_CHILD = ['아들', '딸', '자녀', '며느리', '사위', '손자', '손녀'];
/* 자녀를 뜻하는 관계 말: 아들 · 딸 · 자녀뿐 아니라 장남 · 차남 · 장녀 · 차녀 · 자 · 녀 …도 같은 "자녀"로 읽는다(적힌 말은 그대로 둔다 — 9차 발견 148).
   옛 명단에 "장남"으로 적힌 아들을 자녀로 알아보지 못하면 분가 · 부모 카드 · 가계도가 모두 어긋난다 */
const KID_M = /^(아들|장남|차남|삼남|사남|오남|막내아들|큰아들|작은아들|둘째아들|셋째아들|자|장자|차자)$/, KID_F = /^(딸|장녀|차녀|삼녀|사녀|오녀|막내딸|큰딸|작은딸|둘째딸|셋째딸|녀)$/;
const relWord = r => String(r || '').replace(/\s/g, ''), isKid = r => { r = relWord(r); return r === '자녀' || KID_M.test(r) || KID_F.test(r); }, kidSex = r => (KID_M.test(relWord(r)) ? '남' : KID_F.test(relWord(r)) ? '여' : '');
/* 손주로 적는 말들. 성별을 모르는 외가의 손주는 "외손주"로 적어 외가라는 것을 남긴다(10차 발견 218) */
const GKID = /^(손자|손녀|손주|외손자|외손녀|외손주)$/, SP_SIB = /^(처남|처형|처제|시누이|시숙|시동생|배우자의형제|배우자의자매)$/;   // 배우자의 형제 · 자매: 손위인지 손아래인지 모를 때(19차 발견 595)
const relChild = r => isKid(r) || REL_CHILD.includes(relWord(r)) || /^(손주|외손자|외손녀|외손주)$/.test(relWord(r));   // 그 집의 아랫대(자녀 · 며느리 · 사위 · 손주)
/* 부모 · 자식이 될 만큼 나이가 벌어졌는가 — 열다섯 살 "넘게"(9차 발견 152). 두 사람의 생년월일을 일까지 알면 날짜로 견주고, 연도만 알면 연도 차가 16 이상일 때만 그렇다고 본다
   (연도 차가 꼭 15이면 열다섯 해를 넘겼는지 알 수 없다 → 넘지 않은 것으로 둔다). 한쪽이라도 모르면 null */
const gapOver15 = (pb, cb, pl, cl) => { const ok = v => /^(19|20)\d{2}/.test(v || ''); if (!ok(pb) || !ok(cb)) return null;
  /* 적힌 날짜가 가리킬 수 있는 양력 날짜의 폭(날 수): 연도만이면 그해 전체, 연-월이면 그달 전체. 음력이면(pl · cl) 같은 숫자의 양력보다 15~85일 뒤(윤달 포함 — 10차 발견 191).
     "열다섯 살 넘게"는 **가장 늦게 태어났을 수 있는 부모**와 **가장 일찍 태어났을 수 있는 자녀**를 견주어도 넘을 때만 그렇다고 한다. 일부만 적힌 날짜에 음력이 섞여도 같은 기준(11차 발견 247) */
  const span = (v, lun) => { const y = +v.slice(0, 4), m = /^\d{4}-(\d{2})/.exec(v), d = /^\d{4}-\d{2}-(\d{2})$/.exec(v), D = (yy, mm, dd) => Date.UTC(yy, mm, dd) / 864e5;
    const lo = d ? D(y, +m[1] - 1, +d[1]) : m ? D(y, +m[1] - 1, 1) : D(y, 0, 1), hi = d ? lo : m ? D(y, +m[1], 0) : D(y, 11, 31); return lun ? [lo + 15, hi + 85] : [lo, hi]; };
  const P = span(pb, pl), C = span(cb, cl), last = new Date(P[1] * 864e5); return C[0] > Date.UTC(last.getUTCFullYear() + 15, last.getUTCMonth(), last.getUTCDate()) / 864e5; };
/* 기타 칸에 혼인한(했던) 것이 적혀 있는가: "사별", "이혼", "기혼" …으로 시작하는 토막이나 "결혼: …"(미혼이 아닌 것). "부모 이혼"처럼 다른 말 뒤에 붙은 것은 보지 않는다 */
/* 결혼 칸의 글: 날짜 · 기혼 · 사별 · 이혼 …만 혼인한(했던) 분. "아니오 · X · 미혼(청년)"이나 알 수 없는 말은 아니다 — 가져오기와 기타 칸이 같은 잣대(21차 발견 708) */
const wedWord = v => { const t0 = String(v || '').replace(/\s/g, ''), t = t0.replace(/[(（][^)）]*[)）]/g, '') || t0; if (!t || /미혼|비혼|독신/.test(t) || /(기혼|결혼|혼인|배우자|이혼|사별)(이|은|는|을|도)?(여부)?(아니|아님|안|않|못|없|모름|미정|미상|예정|x|×|n|no|무)/i.test(t)) return false;
  if (/기혼|유배우|배우자(가)?있|사별|이혼|재혼|별거|유부/.test(t)) return true;   // 날짜를 모를 뿐인 "기혼(일자 모름)"은 혼인한 분(22차 발견 733)
  if (/아니|아님|안함|안했|않|없|미정|모름|예정|^(무|x|n|no|false|0|-|\?)$/i.test(t)) return false; return /\d{4}|\d{2}[.\-/]\d|결혼|혼인|^(유|y|yes|o|○|◯|ㅇ|예|네|v|✓|true|1|기)$/i.test(t); };
const marriedNote = p => String(p.note || '').split(/\s*[/,;\n]\s*/).some(t => /^(사별|이혼|기혼|재혼|혼인)/.test(t) || (/^결혼\s*[:：]/.test(t) && wedWord(t.replace(/^결혼\s*[:：]/, ''))));
/* 누가 먼저 태어났나: true(a가 먼저) · false(b가 먼저) · null(적힌 것만으로는 모름). 음력은 양력보다 15~85일 뒤로 폭을 둔다 — 같은 해라도 음 · 양이 다르면 위아래를 정하지 않는다(19차 발견 595) */
const bornFirst = (a, al, b, bl) => { const sp = (v, lun) => { const m = /^((?:18|19|20)\d{2})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(v || ''); if (!m) return null; const D = (y, mo, d) => Date.UTC(y, mo, d) / 864e5, y = +m[1], lo = D(y, m[2] ? +m[2] - 1 : 0, m[3] ? +m[3] : 1), hi = m[3] ? lo : m[2] ? D(y, +m[2], 0) : D(y, 11, 31); return lun ? [lo + 15, hi + 85] : [lo, hi]; };
  const A = sp(a, al), B = sp(b, bl); if (!A || !B) return null; if (al && bl && a.length === 10 && b.length === 10) return a === b ? null : a < b; return A[1] < B[0] ? true : B[1] < A[0] ? false : null; };
/* 같은 뜻의 관계 말(아버지 = 부, 배우자 = 남편 = 아내 …) — 같은 말로 고쳐 적은 것은 바뀐 것이 아니다(19차 발견 576) */
const relBase = r => { const w = relWord(r).replace(/\?+$/, ''); return /^(아버지|아빠|부친|부)$/.test(w) ? '부' : /^(어머니|엄마|모친|모)$/.test(w) ? '모' : /^(배우자|남편|아내|처|부인)$/.test(w) ? '배우자' : /^(할아버지|조부|친할아버지)$/.test(w) ? '조부' : /^(할머니|조모|친할머니)$/.test(w) ? '조모' : /^(외할아버지|외조부)$/.test(w) ? '외조부' : /^(외할머니|외조모)$/.test(w) ? '외조모' : /^(시아버지|시부)$/.test(w) ? '시부' : /^(시어머니|시모)$/.test(w) ? '시모' : w; };
/* 기타에 "타교인"이라 적은 가족(2026-12-22 교역자: "기타에 '타교인'을 쓰면 카드를 만들지 마세요"): 가족사항에만 있고 교적 카드 · 목록 · 숫자에는 넣지 않는다(상태 = 타교인. 12/23 전에 적은 것은 비교인). 상태 칸에서 고른 분도 같다 */
const outNote = p => /(^|[^가-힣])타\s?교인(?!이었|에서)/.test(String(p.note || '')), isOut = p => isNon(p);   // 비교인 · 타교인은 교인기록카드가 없다(2026-12-23 교역자: "클릭도 안 되게 막는게 맞는거 같아요"). 가정에 그분뿐이면 열린다(cardOf)
const noCard = p => isOut(p) && cardOf(p.hid, p) !== p;
/* 새로 "타교인"이라 적었으면 타교인으로, 그 말을 지웠으면 다시 재적으로. 돌려주는 것: 'out' · 'in' · '' */
function outMark(p, was) {
  if (outNote(p) && !(was && outNote(was)) && (p.status === '재적' || p.status === '비교인')) { Object.assign(p, { status: '타교인', dept: '', parish: '', group: '', society: '', socBy: '' }); return 'out'; }
  if (was && outNote(was) && !outNote(p) && isNon(p) && isNon(was) && !(p.religion && !isChristian(p.religion))) { p.status = '재적'; return 'in'; } return '';
}
/* 그 집에서 열 카드: 타교인 가족은 카드가 없으므로 그 집의 교인 카드로 */
const cardOf = (hid, p) => { const f = famOf(hid).filter(q => !q.shadow && !isOut(q)); return !isOut(p) || !f.length ? p : f.find(q => q.rel === '세대주') || f.find(q => q.status === '재적') || f[0]; };
const seemsMarried = (p, fam) => {   // 본인이 배우자 · 부 · 모 · 며느리 · 사위로 적혀 있거나, 세대주인데 가족사항에 배우자 · 자녀가 있거나, 기타에 사별 · 이혼이 적혀 있으면 혼인한(했던) 분으로 본다
  if (marriedNote(p)) return true;
  const r = p.rel || '', others = (fam || []).filter(x => x !== p && x.id !== p.id && x.name).map(x => x.rel || '');
  if (REL_SPOUSE.includes(r) || REL_ELDER.includes(r) || r === '며느리' || r === '사위') return true;
  const single = x => /(^|[\s/,;(])(미혼|비혼|독신)/.test(String(x.note || ''));
  if (r === '세대주' || (!r && !others.includes('세대주'))) return others.some(o => REL_SPOUSE.includes(o) || (!single(p) && relChild(o)));   // 기타에 "미혼"이라 적힌 한부모는 자녀가 있어도 혼인한 분으로 치지 않는다(17차 발견 462)
  /* 그 집에 며느리(사위)가 있어도 어느 아들(딸)의 배우자인지 알 수 있을 때만: 기타에 "미혼"이라 적힌 사람은 아니고, 며느리 수가 (미혼이라 적히지 않은) 아들 수보다 적으면 가릴 수 없어 짐작하지 않는다 */
  if (single(p)) return false; if (p.id && (fam || []).some(x => x !== p && (x.links || []).includes('s~' + p.id))) return true;   // 며느리(사위)가 배우자로 직접 적은 분(24차 발견 755)
  const kin = (fam || []).filter(x => x !== p && x.id !== p.id && x.name), n = (rel, skip) => kin.filter(x => (x.rel || '') === rel && !((rel === '며느리' || rel === '사위') && tooYoung(x)) && !(skip && single(x)) && !(x.links || []).some(v => v === 's~?' || (v.startsWith('s~') && v !== 's~' + p.id))).length;   // 누구의 배우자인지 모른다고 적어 둔 며느리 · 사위로는 짐작하지 않는다
  const kids = (sex, skip) => kin.filter(x => kidSex(x.rel) === sex && !(skip && single(x))).length;
  return (kidSex(r) === '남' && n('며느리') > 0 && n('며느리') >= kids('남', true) + 1) || (kidSex(r) === '여' && n('사위') > 0 && n('사위') >= kids('여', true) + 1);
};
const ageYear = p => { const y = +String(p.birth).slice(0, 4); return y ? YEAR() - y : null; };   // 올해 되는 나이
const youthAge = p => { const a = ageYear(p); return a != null && a >= 19 && a <= 39; };            // 미혼이면 청년부인 나이
const isDeacon = o => /집사|권사|장로|목사/.test(o || '') && !/후보|예정|대상|(집사|권사|장로|목사)\s*(직분)?\s*교육(?!부)|교육\s*(중|생|과정|대상|수료|이수)|미\s*임(명|직)|임(명|직)\s*(전|안|취소|보류|철회)|취소|(안|못)\s*받|(받|되)지\s*(는|도|를)?\s*(않|못)|아님|아닌|아니|준비/.test(o || '');   /* '집사 교육 수료' · '집사 미 임명' · '집사 안 받음'도 임명이 아니다(19차 발견 607) */   /* '교육목사' · '교육부 집사'의 교육은 부서 이름이다. '집사 아님' · '집사 미임명'은 임명이 아니다(18차 발견 565) */   // "집사 후보" · "권사 예정"은 아직 임명이 아니다(17차 발견 510)   // 집사 임명을 받은 분(안수집사 · 권사 · 장로 · 목사 포함)
/* 직분 칸은 "직분(받은 해)"로 적는다 — 장로(21). 해는 두 자리(교육내용과 같은 꼴). "장로 2021" · "장로(2021년)"으로 적어도 같은 모양으로 맞춘다.
   세는 일 · 추리기 · 고르는 목록에는 해를 뗀 직분(officeKind)을 쓴다. "장로(은퇴)"처럼 해가 아닌 괄호는 그대로 둔다 */
const OFFICE_YEAR = /\s*[(（]\s*(\d{4}|\d{2})\s*년?\s*[)）]\s*$/;
const officeKind = v => String(v || '').replace(OFFICE_YEAR, '').trim();
const officeYear = v => { const m = OFFICE_YEAR.exec(String(v || '')); if (!m) return 0; const n = +m[1]; return n >= 1000 ? n : n <= (YEAR() + 1) % 100 ? 2000 + n : 1900 + n; };
function normOffice(v) { const t = String(v || '').replace(/\s+/g, ' ').trim(), m = /^(.*?[^\d\s(（])\s*[(（]?\s*((?:19|20)\d{2}|\d{2})\s*년?\s*[)）]?$/.exec(t); return m ? `${m[1].trim()}(${m[2].slice(-2)})` : t; }
/* 직분의 차례(교적 정리 — 2026-12-17 교역자가 정한 순서).
   남: 담임목사, 원로장로, 은퇴장로, 시무장로, 안수집사, 서리집사, 성도 / 여: 은퇴권사, 시무권사, 명예권사, 서리집사, 성도.
   둘을 한 줄로 세우면 담임목사 → (그 밖의 교역자) → 원로 · 은퇴 · 시무장로 → 은퇴 · 시무 · 명예권사 → 안수집사 → 서리집사 → (그 밖의 직분) → 성도.
   "장로"만 적으면 시무장로, "권사"는 시무권사, "집사"는 서리집사로 본다. 직분이 비어 있으면 성도 */
const OFFICE_NAMES = ['담임목사', '원로장로', '은퇴장로', '시무장로', '안수집사', '서리집사', '은퇴권사', '시무권사', '임명권사', '명예권사'];
function officeRank(v) {
  const k = officeKind(v).replace(/\s/g, ''); if (!k || k === '성도') return 110;
  if (/목사/.test(k)) return /담임/.test(k) ? 0 : 10; if (/강도사/.test(k)) return 13; if (/전도사/.test(k)) return 16; if (/선교사/.test(k)) return 18;
  if (/장로/.test(k)) return /원로/.test(k) ? 20 : /은퇴/.test(k) ? 30 : 40;
  if (/권사/.test(k)) return /은퇴/.test(k) ? 50 : /명예/.test(k) ? 70 : 60;
  if (/집사/.test(k)) return /안수/.test(k) ? 80 : 90;
  return 100;
}
/* 직분순으로 세울 때 견줄 값: 직분의 차례 → 받은 해가 이른 분(해가 없으면 그 뒤) → 연장자(생년월일이 없으면 그 뒤) → 이름 */
const officeOrder = p => [String(officeRank(p.office)).padStart(3, '0'), officeYear(p.office) || 9999, p.birth || '9999', p.name || ''].join('|');
const guessDept = (p, fam, married) => { const a = ageYear(p); if (a == null) return ''; if (a <= 6) return '영유치부'; if (a <= 12) return '초등부'; if (a <= 18) return '중고등부'; return a <= 39 && !married && !isDeacon(p.office) && !seemsMarried(p, fam) ? '청년부' : ADULT; };

/* 기타 칸 다듬기: " / "로 나눈 토막 가운데 똑같은 것, 다른 토막 안에 낱말째 들어 있는 것을 뺀다.
   "임원" + "청년부 임원(찬양팀장)" → 뒤의 것만.  "세례"는 "유아세례" 안에 있어도 다른 낱말이라 남긴다. */
/* 기타 칸에 그 글이 이미 들어 있는가(더해도 다듬은 기타가 그대로이면 이미 있는 것) */
const noteHas = (p, t) => !!t && tidyNote([p.note, t].filter(Boolean).join(' / ')) === tidyNote(p.note || '');
function tidyNote(s) {
  const parts = String(s || '').split(/\s+\/\s+|\s*\n+\s*/).map(x => x.trim()).filter(Boolean), key = x => x.replace(/\s+/g, ''), W = '0-9A-Za-z가-힣';
  const inside = (a, b) => key(a).length >= 2 && new RegExp(`(^|[^${W}])${a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^${W}])`).test(b);
  return parts.filter((x, i) => !parts.some((y, j) => j !== i && (key(y) === key(x) ? j < i : inside(x, y)))).join(' / ');
}
/* 예전 교육부 명단에는 "부서를 떠남"이 한 가지로 적혀 있다. 교회 전체의 교적에서는 뜻이 갈린다:
   결혼 · 직분 = 청년부 회원 자격이 끝나 장년부 소속이 된 것(교회를 떠난 것이 아님) → 장년부 · 재적
   졸업 · 상급 부서 진급 = 윗부서로 올라간 것 → 나이에 맞는 윗부서 · 재적
   타 교회 = 이명, 그 밖(제적 · 이사 · 기타 · 적히지 않음) = 제적.   재적으로 돌렸으면 true */
const LEFT_UP = ['결혼', '직분', '졸업', '상급 부서 진급'];
function leftToChurch(p, kind, reason, date) {
  const from = p.dept, why = [kind, reason].filter(Boolean).join(' · ');
  if (!LEFT_UP.includes(kind)) { p.status = kind === '타 교회' ? '이명' : '제적'; p.statusDate = date || ''; p.statusNote = why; return false; }
  if (kind === '직분' && !p.office) { const m = /^(\S+?)\s*직분/.exec(reason || ''); if (m && isDeacon(m[1])) p.office = m[1]; }
  if (kind === '결혼' || kind === '직분') p.dept = ADULT;
  else { const order = ['영유치부', '초등부', '중고등부', '청년부', ADULT], i = order.indexOf(from), g = guessDept(p, [], false); p.dept = g && order.indexOf(g) > i ? g : order[Math.min(i + 1, order.length - 1)]; }
  p.status = '재적'; p.statusDate = ''; p.statusNote = ''; if (p.dept !== from) { p.group = ''; p.parish = ''; }
  p.note = tidyNote([p.note, kind === '결혼' && '기혼', `${from}에서 옴${date ? ' ' + date : ''}(${why})`].filter(Boolean).join(' / ')); return true;
}

/* 고친 것을 저장소(체험: 이 브라우저 / 실제: 서버)에 보낸다. 성공하면 true */
async function commit() {
  commit.part = false; DB.changed = nowISO(); yearStamp(); reindex();
  if (DB.houses.some(h => !famOf(h.id).length)) { DB.houses = DB.houses.filter(h => famOf(h.id).length); DB.visits = DB.visits.filter(v => IDX.house.has(v.hid) && famOf(v.hid).length); reindex(); }
  const reg = lgFromCards();   // 고친 카드와 이은 명부의 줄
  topInfo();
  const slow = setTimeout(() => toast('아직 서버에 저장하는 중입니다. 인터넷을 확인하고, 이 창을 닫지 마세요.', 'bad'), 7000);
  try { await Store.push(); for (const [k, ch] of reg) await Store.regPut(k, ch); dirSoon(); return true; } catch (e) { toast(Store.why(e), 'bad'); if (e && e.part) commit.part = true; return false; } finally { clearTimeout(slow); }
}

/* ---------- 화면 상태 · 틀 ---------- */
const S = { view: 'card', side: savedSide(), q: '', fDept: '', mode: 'house', gone: false, hid: null, mid: null, prev: null, editing: false, dirty: false, draft: null, r: null, data: {} };
const VIEWS = { card: () => renderCardView(), roster: () => renderRoster(), reg: () => renderReg(), stats: () => renderStats(), data: () => renderData(), soc: () => renderData(), load: () => renderData(), tidy: () => renderData(), bak: () => renderData(), set: () => renderSettings(), att: () => renderAtt(), rep: () => renderRep() };   // att · rep = 출석부 · 보고서(js/books.js)
function render() { navSoon();   // 휴대폰의 뒤로가기(js/back.js)
  if ((S.view === 'att' || S.view === 'rep') && !bookOn()) S.view = 'card';   // 출석부 · 보고서가 없는 쪽(서버 화면 · 체험판의 장년부)
  $$('.tab').forEach(b => b.classList.toggle('on', b.dataset.view === S.view));
  $('#more').classList.toggle('on', !!$(`#more-pop [data-view="${S.view}"]`));
  VIEWS[S.view]();
  if (typeof KP !== 'undefined' && KP.focus) { if (S.view !== 'card') KP.focus = KP.origin = null; drawKinPane(); }   // 가족 관계 창: 교적 카드가 아닌 화면(명단 · 현황 · 자료 · 설정)으로 가면 닫고, 열려 있으면 바뀐 자료로 다시 그린다
  if (typeof SCAN !== 'undefined' && SCAN.pid && S.view !== 'card') closeScan();   // 실물 카드 창도 마찬가지
}
function topInfo() {
  const el = $('#top-info'); if (!el || !DB) return;
  const act = DB.people.filter(p => p.status === '재적' && (!ME.all || sideOf(p) === S.side));   // 가정 수는 현황과 같은 기준: 재적 교인이 있는 가정. 전체 계정은 지금 보는 쪽만
  el.textContent = `${ME.all ? sideName(S.side) + ' ' : ''}재적 ${act.length}명 · ${new Set(act.map(p => p.hid)).size}가정`;
  if ($('#who')) $('#who').textContent = DEMO ? '' : ME.label;
}
async function go(view) { if (!(await guard())) return; if (view === 'rep') bookFromAtt(); if (S.r) { S.r.edit = false; S.r.hold = null; } S.view = view; render(); }
/* 왼쪽 위의 이름을 누르면 처음 화면으로: 교적 카드 탭, 고른 카드 · 찾는 말 · 소속 추리기를 모두 비운다(고치던 것이 있으면 먼저 묻는다) */
async function goHome() { if (!(await guard())) return; Object.assign(S, { view: 'card', q: '', fDept: '', mode: 'house', gone: false, hid: null, mid: null }); render(); }
/* 서버에서 다른 사람이 고친 것이 들어왔을 때: 고치는 중이 아니면 지금 화면만 조용히 다시 그린다 */
function refreshView() {
  topInfo(); if (S.editing || $('#app').hidden) return;
  markSetTab(); if (S.view === 'tidy' || S.view === 'data') eduDraw();
  if (S.view === 'card') { if ($('#list-body')) renderList(); keepScroll(renderCard); markList(); }
  else if (S.view === 'roster' && $('#r-table')) { if (S.r.edit) patchRoster(); else drawRoster(); }   // 명단에서 고치는 중에는 줄의 자리를 바꾸지 않는다
  else if (S.view === 'att' || S.view === 'rep') bookRefresh();
  else if (S.view === 'reg') patchLg();
  else if (S.view === 'stats') { const pg = $('#st-main'), t = pg ? pg.scrollTop : 0; renderStats(); const p2 = $('#st-main'); if (p2) p2.scrollTop = t; }
}

/* 표의 한 줄을 새 모습으로: 칸은 그대로 두고 안의 글만 바꾼다 — 적던 칸을 벗어나며 같은 줄의 다른 칸을 눌러도 그 누름이 사라지지 않게. skip = 앞에서 건너뛸 칸 수 */
function morphRow(tr, html, skip = 0) { const t = document.createElement('tr'); t.innerHTML = html; [...t.children].forEach((b, i) => { const a = tr.children[i + skip]; if (!a) return tr.appendChild(b.cloneNode(true)); if (a.className !== b.className) a.className = b.className; if (a.title !== b.title) { if (b.title) a.title = b.title; else a.removeAttribute('title'); } if (a.innerHTML !== b.innerHTML) a.innerHTML = b.innerHTML; }); while (tr.children.length > t.children.length + skip) tr.lastChild.remove(); }

/* ---------- 창 · 알림 ---------- */
let modalResolve = null;
const STAY = Symbol('stay');   // 단추의 val 함수가 이것을 돌려주면 창을 닫지 않는다(적은 것이 맞지 않아 다시 적게 할 때)
/* 창을 열기 전에 쓰던 칸과 깜빡이 자리를 기억했다가, 닫히면(계속 적기 등) 그 칸으로 돌려준다(15차 발견 388) */
let modalRet = null;
function openModal(html, wide) {
  const m = $('#modal'), ae = document.activeElement; if (m.hidden && ae && ae !== document.body && !m.contains(ae)) modalRet = { el: ae, s: ae.selectionStart, e: ae.selectionEnd }; m.innerHTML = `<div class="modal ${wide === true ? 'wide' : wide || ''}" role="dialog" aria-modal="true">${html}</div>`; m.hidden = false;
  const f = m.querySelector('[autofocus]') || m.querySelector('.modal-btns .primary') || m.querySelector('button'); if (f) f.focus();
}
function closeModal(val) { const m = $('#modal'); m.hidden = true; m.innerHTML = ''; const r = modalResolve; modalResolve = null; const ret = modalRet; modalRet = null;
  if (ret && ret.el.isConnected && !ret.el.disabled) { try { ret.el.focus({ preventScroll: true }); if (ret.s != null && ret.el.setSelectionRange) ret.el.setSelectionRange(ret.s, ret.e); } catch (e) { /* 깜빡이를 둘 수 없는 칸 */ } }
  if (r) r(val == null ? null : val); }
/* 긴 단추 글은 ' · ' 사이에서만 줄을 바꾼다(휴대폰 번호 · 생년월일이 두 줄로 갈라지지 않게). 글자는 그대로 같다 */
const btnText = t => t.length > 24 && t.includes(' · ') ? t.split(' · ').map((x, i, a) => `<span class="bseg">${esc(x)}${i < a.length - 1 ? ' ·' : ''}</span>`).join(' ') : esc(t);
function ask(title, body, buttons, cls) {
  return new Promise(res => {
    openModal(`<h2>${esc(title)}</h2><div class="modal-body">${body}</div><div class="modal-btns">${buttons.map((b, i) => `<button class="btn ${b.cls || ''}${b.label.length > 24 ? ' long' : ''}" data-mv="${i}">${btnText(b.label)}</button>`).join('')}</div>`, cls);
    modalResolve = res;
    $$('#modal [data-mv]').forEach(b => { b.onclick = () => { const v = buttons[+b.dataset.mv].val, r = typeof v === 'function' ? v() : v; if (r === STAY) return; closeModal(r); }; });   // val이 함수이면 창을 닫기 전에 불러 값을 받는다(창 안의 칸에 적은 것)
  });
}
const confirmBox = (title, body, yes, danger) => ask(title, body, [{ label: yes, cls: danger ? 'danger' : 'primary', val: true }, { label: '취소', cls: 'ghost', val: null }]);
let toastT = 0;
function toast(msg, kind, ms) { const t = $('#toast'); t.textContent = msg; t.className = 'show ' + (kind || ''); clearTimeout(toastT); toastT = setTimeout(() => { t.className = ''; }, ms || (kind === 'bad' ? 5000 : 2600)); }
function popMenu(anchor, items) {
  closeMenu();
  const m = document.createElement('div'); m.className = 'menu'; m.id = 'pop-menu';
  m.innerHTML = items.map((it, i) => `<button data-i="${i}" class="${it.danger ? 'd' : ''}">${esc(it.label)}</button>`).join('');
  document.body.appendChild(m);
  const r = anchor.getBoundingClientRect(); m.style.top = Math.min(r.bottom + 4, innerHeight - m.offsetHeight - 8) + 'px'; m.style.left = Math.max(8, Math.min(r.right - m.offsetWidth, innerWidth - m.offsetWidth - 8)) + 'px';
  m.onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; e.stopPropagation(); closeMenu();   // 이 누름이 문서까지 가면, 항목이 새로 연 메뉴를 곧바로 닫는다(32차 977)
    items[+b.dataset.i].run(); };
  setTimeout(() => document.addEventListener('click', closeMenu, { once: true }), 0);
}
function closeMenu() { document.removeEventListener('click', closeMenu); const m = $('#pop-menu'); if (m) m.remove(); }

/* ---------- 내려받기 · 인쇄 ---------- */
function download(name, data, type) {
  const blob = data instanceof Blob ? data : new Blob([data], { type: type || 'application/octet-stream' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
const pageCSS = (land, who, head) => `@page{size:A4 ${land ? 'landscape' : 'portrait'};margin:11mm 12mm 13mm;@bottom-center{content:"${DB.church.replace(/["\\]/g, '')} ${who || '교적부'} · " counter(page) " / " counter(pages);font-size:8.5pt;color:#444}}${head ? `@page{@top-right{content:"${head.replace(/["\\]/g, '')}";font-size:8.5pt;color:#444}}@page:first{@top-right{content:none}}` : ''}`;   // head = 둘째 쪽부터 오른쪽 위에(무슨 보고서의 이어지는 쪽인지)
function printDoc(html, landscape, who, head) {
  $('#print').innerHTML = html; $('#page-style').textContent = pageCSS(landscape, who, head);
  setTimeout(() => window.print(), 60);
}
window.addEventListener('beforeprint', () => {   // Ctrl+P를 눌러도 지금 보는 것이 종이 꼴로 나오게
  if ($('#print').innerHTML || !DB || $('#app').hidden) return;
  if (SCAN.pid && $('#sc-img')) { const im = $('#sc-img'), land = im.naturalWidth >= im.naturalHeight; $('#print').innerHTML = `<section class="pg sc-pg ${land ? 'land' : 'port'}"><img src="${im.src}" alt=""></section>`; $('#page-style').textContent = pageCSS(land); }
  else if (S.view === 'card' && S.hid && IDX.house.get(S.hid)) { $('#print').innerHTML = cardPrintHTML(S.hid, S.mid, PHOTO.peek(IDX.person.get(S.mid))); $('#page-style').textContent = pageCSS(true); }
  else if (S.view === 'roster') { const d = rosterPrint(); $('#print').innerHTML = d.html; $('#page-style').textContent = pageCSS(d.land); }
  else if (S.view === 'reg') { $('#print').innerHTML = lgPrintHTML(); $('#page-style').textContent = pageCSS(true); }
  else if (S.view === 'stats') { $('#print').innerHTML = statsPrintHTML(); $('#page-style').textContent = pageCSS(false); }
  else if (S.view === 'att') { $('#print').innerHTML = attPrintHTML(); $('#page-style').textContent = pageCSS(attModeOf() !== 'cls', '', bkHead()); }
  else if (S.view === 'rep' && repPrintHTML()) { $('#print').innerHTML = repPrintHTML(); $('#page-style').textContent = pageCSS(false, bkFoot(), bkHead()); }
  else $('#print').innerHTML = '<p style="font-size:12pt">이 화면은 인쇄용이 아닙니다. 교적 카드 · 명단 · 현황 화면에서 인쇄해 주세요.</p>';
});
window.addEventListener('afterprint', () => { $('#print').innerHTML = ''; });
window.addEventListener('beforeunload', e => { if ((S.editing && S.dirty) || (typeof bookDirty === 'function' && bookDirty())) { e.preventDefault(); e.returnValue = ''; } });   // 적던 카드 · 적던 보고서(16차 발견 430)

/* ───────── 가족 관계(친척) ─────────
   심방 전도사의 요청(2026-12-17): 가족관계를 쉽게 파악하게 — 몇 세대가 함께 신앙생활하는지, 다른 가정에 있는 일가친척(조모 · 삼촌 · 조카 · 사촌 · 당숙 …)까지.
   자료 ① 가정 안의 관계(세대주 · 배우자 · 아들 · 딸 · 부 · 모 · 손자 · 며느리 …)에서 읽어 낸 부모 · 부부 ② 카드에 이어 둔 부모(pa · ma — 다른 가정의 카드).
   계산: 부모 → 자녀 선을 위로 u번, 아래로 d번 걸어 닿는 사람이 (u + d)촌. 호칭은 kinTerm이 붙인다. */
const KINC = { key: '', g: null };
/* 예전 명단의 배우자 칸에서 만든 카드에 적힌 "누구의 배우자인지"(카드를 만들 때 기타에 남긴 말) — 없으면 '' */
const spOf = w => { const m = /예전 명단의 배우자 칸에서 옴\(([^()]+)의 배우자\)/.exec(w.note || ''); return m ? m[1].replace(/\s/g, '') : ''; };
/* 그 배우자 기록이 가리키는 카드 id(가져올 때 남긴 links 's~') — 있으면 이름이 아니라 이 카드하고만 짝짓는다(14차 발견 363) */
const spId = w => { const t = (w.links || []).find(v => v.startsWith('s~')); return t ? t.slice(2) : ''; };
/* 기타 칸의 "부: 가푸름B" — 이름 끝의 구분 글자를 띄어 쓰거나 괄호로 묶어도("가푸름 B" · "가푸름(B)") 함께 읽는다(19차 발견 588) */
const nameBare = s => String(s || '').replace(/[\s()（）]/g, '');
/* 구분 글자 앞의 띄어쓰기 수 · 바로 뒤의 직분("가푸름B집사" · "가푸름 B님")과 상관없이 구분 글자를 읽는다. 숫자는 나이 · 목장 번호일 수 있어 끝이나 직분 앞일 때만(20차 발견 640) */
const NP_T = '님|씨|원로|은퇴|시무|안수|서리|명예|임명|장로|권사|집사|성도|목사|전도사|강도사|사모|선생|교사|청년|형제|자매';
const noteParent = (note, w) => { const m = new RegExp('(?:^|/)\\s*' + w + '\\s*[:：]\\s*([가-힣]{2,5}?)(?:(?:' + NP_T + ')*)(?:\\s*[(（]\\s*([A-Za-z]|\\d{1,2})\\s*(?:' + NP_T + ')*\\s*[)）]|\\s*([A-Za-z])(?![0-9A-Za-z])|\\s*(\\d{1,2})(?=\\s*(?:$|[/,;·(（]|' + NP_T + '))|(?=[^가-힣]|$)|(?=\\s*(?:' + NP_T + ')))').exec(String(note || '')); return m ? m[1] + (m[2] || m[3] || m[4] || '') : ''; };
/* 만 18세가 안 된(적힌 해 · 소속으로 보아) 분: 며느리 · 올케의 짝으로 정하지 않는다(20차 발견 639 · 21차 689) */
const tooYoung = p => { const b = String(p.birth || ''), m = /^((?:19|20)\d{2})(?:-(\d{2}))?$/.exec(b); if (b.length === 10) return +ageOf(b) < 18; if (m) return `${+m[1] + 18}-${m[2] || '12'}-31` > today();   /* 해 · 달만 알면 만 18세가 지난 것이 확실할 때만 어른으로 본다(22차 발견 720) */ return !!p.dept && p.dept !== ADULT && p.dept !== '청년부'; };
const saidSingle = p => !!p._single || /(^|[\s/,;(])(미혼|비혼|독신)/.test(String(p.note || ''));
function kinGraph() {
  const SH = ME.all ? [] : (DB.shadows || []), PP = SH.length ? DB.people.concat(SH) : DB.people;   // 부서 계정: 요약으로만 보이는 가족(부모 · 다른 부서 형제)도 사이를 셈할 때는 쓴다 — 부모를 모른다고 같은 집 형제를 "2촌쯤?"으로 두지 않게(2026-12-31 실무자)
  const key = DB.changed + '|' + DB.people.length + '|' + SH.length; if (KINC.g && KINC.key === key) return KINC.g;
  const P = new Map(PP.map(p => [p.id, p])), par = new Map(), mate = new Map(), byH = new Map();
  const add = (c, a) => { if (!a || a === c) return; if (!par.has(c)) par.set(c, new Set()); par.get(c).add(a); }, wed = (a, b) => { if (a && b && a !== b && !mate.has(a) && !mate.has(b)) { mate.set(a, b); mate.set(b, a); } };
  const yr = p => (/^(19|20)\d{2}/.test(p.birth || '') ? +p.birth.slice(0, 4) : 0), is = (p, re) => re.test(p.rel || '');
  PP.forEach(p => { if (!byH.has(p.hid)) byH.set(p.hid, []); byH.get(p.hid).push(p); });
  DB.people.forEach(p => { [p.pa, p.ma].forEach(a => { if (a && P.has(a)) add(p.id, a); }); });   // 카드에 이어 둔 부모(먼저 읽는다 — 손주의 부모를 아는지 따질 때 쓴다)
  /* 카드 주인이 직접 "오빠 · 누나 · 동생"이라고 적은 사이(links 'sb~')로 묶이는 분들 */
    const sbComps = f => { if (!f.some(k => (k.links || []).some(v => v.startsWith('sb~')))) return []; const ids = new Map(f.map(k => [k.id, k])), nb = new Map(f.map(k => [k.id, new Set()])), seen = new Set(), out = []; f.forEach(k => (k.links || []).forEach(v => { const o = v.startsWith('sb~') ? v.slice(3) : ''; if (o && o !== k.id && ids.has(o)) { nb.get(k.id).add(o); nb.get(o).add(k.id); } }));
    f.forEach(k => { if (seen.has(k.id) || !nb.get(k.id).size) return; const c = [], st = [k.id]; seen.add(k.id); while (st.length) { const v = st.pop(); c.push(ids.get(v)); nb.get(v).forEach(o => { if (!seen.has(o)) { seen.add(o); st.push(o); } }); } out.push(c); }); return out; };
  byH.forEach((f, hid) => {
    const SIBW = /^(형제|자매|형|오빠|누나|언니|동생|남동생|여동생)$/, cps = f.some(p => p.rel === '세대주' || REL_SPOUSE.includes(p.rel)) ? sbComps(f) : [], notMine = new Set(cps.filter(c => c.some(k => k.rel !== '세대주' && !SIBW.test(k.rel || ''))).flat().map(k => k.id));   // 조카 · 손녀의 동생으로 적은 분은 세대주의 동생이 아니다(20차 발견 636)
    const head = f.find(p => p.rel === '세대주'), sp = f.find(p => REL_SPOUSE.includes(p.rel)), kids = f.filter(p => isKid(p.rel)); wed(head && head.id, sp && sp.id);
    /* 세대주의 배우자: 보통은 그 집 자녀의 부모다. 다만 자녀 카드에 그 자리(아버지 · 어머니)로 **다른 분**이 이어져 있거나, 나이 차가 열다섯 살이 안 되면(재혼) 부모로 치지 않는다 —
       그러면 "아버지(어머니)의 배우자 · 확인 필요"로 나오고, 친부모 카드를 잇는 길이 막히지 않는다(10차 발견 192) */
    /* 기타 칸에 "부: 이름 / 모: 이름"으로 **다른 이름**의 부모가 적혀 있으면, 그 자리의 세대주(배우자)를 저절로 부모로 치지 않는다 — 재혼 가정(12차 발견 192) */
    const noteSays = (k, slot, who) => { if (!slot || !k.note) return false; const nm = noteParent(k.note, slot === 'pa' ? '부' : '모'); return !!nm && nm !== nameBare(who.name); };
    const reWed = [head, sp].some(q => q && /(^|[\s/,;(])재혼/.test(q.note || ''));   /* 기타에 "재혼"이 적힌 부부: 세대주의 배우자가 친부모인지는 카드로 이어 두었을 때만 믿는다(17차 발견 461) */
    const mk = (k, a) => (k.links || []).includes('st~' + a.id);   // 두 집을 부부로 합칠 때 "친부모인지 확인 필요"로 남긴 사이(19차 발견 599) — 부모 카드로 이으면 풀린다
    const stepOf = k => { if (!sp) return true; if (reWed || mk(k, sp)) return true; const slot = sp.sex === '여' ? ['ma'] : sp.sex === '남' ? ['pa'] : []; return slot.some(x => (k[x] && k[x] !== sp.id && P.has(k[x])) || noteSays(k, x, sp)) || gapOver15(sp.birth, k.birth, sp.lunar, k.lunar) === false; };
    const hSlot = head && (head.sex === '여' ? 'ma' : head.sex === '남' ? 'pa' : ''), notHead = k => mk(k, head) || !!hSlot && ((!!k[hSlot] && k[hSlot] !== head.id && P.has(k[hSlot])) || noteSays(k, hSlot, head));   /* 자녀 카드에 세대주 자리(아버지 · 어머니)로 다른 분을 이어 두었으면 세대주를 부모로 치지 않는다 — "부모의 배우자 · 확인 필요"로(11차 발견 252) */
    kids.forEach(k => { if (head && !notHead(k)) add(k.id, head.id); if (sp && !stepOf(k)) add(k.id, sp.id); });
    /* 부모 줄이 없는 가정에 아들 · 딸로만 적힌 분들: 카드 주인이 직접 "오빠 · 누나 · 동생"으로 적은 사이(links 'sb~')는 형제자매로 확정한다(17차 발견 443).
       그런 근거 없이 아들 · 딸 두 줄만 있는 옛 자료는 사촌일 수도 있다 → 같은 "부모 미상" 자리(?s:)로 잇되 "확인 필요"로 보인다(18차 발견 522) */
    if (!head && !sp && f.length > 1 && (kids.length > 1 || f.some(k => (k.links || []).some(v => v.startsWith('sb~'))))) { const ids = new Map(f.map(k => [k.id, k])), nb = new Map(f.map(k => [k.id, new Set()])); f.forEach(k => (k.links || []).forEach(v => { const o = v.startsWith('sb~') ? v.slice(3) : ''; if (o && o !== k.id && ids.has(o)) { nb.get(k.id).add(o); nb.get(o).add(k.id); } }));
      const seenK = new Set(); let whole = kids.length < 2; f.forEach(k => { if (seenK.has(k.id) || !nb.get(k.id).size) return; const comp = [], st = [k.id]; seenK.add(k.id); while (st.length) { const c = st.pop(); comp.push(c); nb.get(c).forEach(o => { if (!seenK.has(o)) { seenK.add(o); st.push(o); } }); } comp.forEach(c => add(c, '?p:' + comp[0])); if (kids.every(k => comp.includes(k.id))) whole = true; });
      if (!whole) kids.forEach(k => add(k.id, '?s:' + kids[0].id)); }
    const hf = f.find(p => is(p, /^(부|아버지)$/)), hm = f.find(p => is(p, /^(모|어머니)$/)), up = hf || hm ? [hf, hm].filter(Boolean).map(x => x.id) : head ? ['?p:' + head.id] : [];   // 세대주의 부모(그 집에 없으면 "부모 미상" 자리)
    const upOK = a => { const q = P.get(a), sl = q && (q.sex === '여' || is(q, /^(모|어머니)$/) ? 'ma' : 'pa'); return !(head && sl && head[sl] && head[sl] !== a && P.has(head[sl])); };   /* 세대주 카드에 그 자리로 다른 분을 이어 두었으면 가족사항의 부 · 모 줄은 부모로 치지 않는다(부모가 둘로 보이지 않게 — 12차 발견 243) */
    if (head && (hf || hm)) up.filter(upOK).forEach(a => add(head.id, a)); wed(hf && hf.id, hm && hm.id);
    const sf = f.find(p => is(p, /^(장인|시부|시아버지)$/)), sm = f.find(p => is(p, /^(장모|시모|시어머니)$/)); if (sp) { if (sf) add(sp.id, sf.id); if (sm) add(sp.id, sm.id); } wed(sf && sf.id, sm && sm.id);
    /* 배우자 줄이 없는 가정의 장인 · 장모(시부 · 시모): 자녀의 다른 쪽 부모(이 집에 카드가 없는 어머니 · 아버지)의 부모다 — 자녀에게는 외조부모(조부모)로 닿게 "부모 미상" 자리를 둔다(17차 발견 445) */
    if (head && !sp && (sf || sm) && (head.sex === '남' || head.sex === '여')) { const v = (head.sex === '남' ? '?m:' : '?f:') + head.id, sl = head.sex === '남' ? 'ma' : 'pa'; kids.forEach(k => { if (!(k[sl] && P.has(k[sl]))) add(k.id, v); }); if (sf) add(v, sf.id); if (sm) add(v, sm.id); }
    /* 배우자의 형제자매(처남 · 처형 · 처제 · 시누이 · 시숙 · 시동생): 배우자와 같은 부모(17차 발견 444) */
    { const ss = f.filter(p => SP_SIB.test(relWord(p.rel))); if (sp && ss.length) { const real = [sf, sm].filter(Boolean).map(x => x.id).concat([sp.pa, sp.ma].filter(a => a && P.has(a))), ups = real.length ? [...new Set(real)] : ['?p:' + sp.id]; ups.forEach(a => add(sp.id, a)); ss.forEach(x => ups.forEach(a => add(x.id, a))); }
      else if (head && ss.length && (head.sex === '남' || head.sex === '여')) { const v = (head.sex === '남' ? '?m:' : '?f:') + head.id, sl = head.sex === '남' ? 'ma' : 'pa', ups = sf || sm ? [sf, sm].filter(Boolean).map(x => x.id) : ['?p:' + v]; kids.forEach(k => { if (!(k[sl] && P.has(k[sl]))) add(k.id, v); }); ups.forEach(a => { add(v, a); ss.forEach(x => add(x.id, a)); }); } }   // 배우자 줄이 없는 가정: 이 집에 카드가 없는 쪽 부모("부모 미상" 자리)의 형제자매로 잇는다 — 자녀에게 삼촌 · 고모 · 외삼촌 · 이모로 닿게(17차 발견 449)
    /* 세대주의 형제자매 · 조부모 줄도 위의 걸러 낸 부모(upOK)를 쓴다 — 세대주 카드에 이어 둔 부모가 있으면 그분이 부모이고, 가족사항의 부 · 모 줄(따로 만든 카드)은 부모로 다시 넣지 않는다(13차 발견 327) */
    const hLinked = head ? [head.pa, head.ma].filter(a => a && P.has(a)) : [], upH = hLinked.length ? [...new Set([...up.filter(upOK).filter(a => !String(a).startsWith('?p:')), ...hLinked])] : up.filter(upOK);
    const sibs = f.filter(p => is(p, SIBW) && !notMine.has(p.id)); if (head && sibs.length) { upH.forEach(a => add(head.id, a)); sibs.forEach(x => upH.forEach(a => add(x.id, a))); }   // 세대주의 형제자매: 같은 부모
    f.filter(p => is(p, /^(조부|조모|할아버지|할머니)$/)).forEach(g => { if (head && upH.some(a => (par.get(a) || new Set()).has(g.id))) return upH.forEach(a => add(head.id, a));   /* 어느 부모의 부모인지 카드로 이어져 있으면 다른 쪽 부모에게는 잇지 않는다 */ if (head) upH.forEach(a => { add(head.id, a); add(a, g.id); }); });
    /* 며느리 · 사위: 그 집 아들(딸) 가운데 한 사람으로 정해질 때만 부부로 본다. 예전 명단의 어느 줄(아들 X의 배우자 칸)에서 온 분이면 그 아들만 짝이다 —
       그 아들이 분가해 이 집에 없으면 남은 다른 아들과 짝짓지 않는다(13차 발견 315) */
    f.filter(p => p.rel === '며느리' || p.rel === '사위').sort((a, b) => (spId(b) || spOf(b) ? 1 : 0) - (spId(a) || spOf(a) ? 1 : 0)).forEach(w => { const of = spOf(w), sid = spId(w), cs = kids.filter(k => (sid ? k.id === sid : !of || String(k.name || '').replace(/\s/g, '') === of) && (w.rel === '며느리' ? k.sex !== '여' && kidSex(k.rel) !== '여' : k.sex !== '남' && kidSex(k.rel) !== '남')), twoW = !sid && !of && f.filter(q => q.rel === w.rel && !spId(q) && !spOf(q)).length > 1, one = cs.length === 1 && !mate.has(cs[0].id) && !twoW /* 아들 한 분에 며느리가 둘이면 먼저 적힌 쪽으로 정하지 않는다(21차 발견 709) */ && !tooYoung(cs[0]) && !tooYoung(w) && (sid || !saidSingle(cs[0])) ? cs[0] : null; if (one) wed(one.id, w.id); });   /* 한 며느리의 짝을 정했다고 남은 아들 · 며느리가 저절로 부부가 되지 않는다(19차 발견 603) */   // 아들(딸)이 여럿이면 나이가 가깝다는 것만으로 짝을 정하지 않는다 — 분가할 때 그 짐작이 사실로 굳는다(17차 발견 460)
    /* 세대주를 바꾸면서 부부로 남겨 둔 두 분(links 's~'): 형수 · 숙모처럼 관계 말로는 짝을 알 수 없는 줄만 */
    f.filter(w => spId(w) && !(w.rel === '세대주' || REL_SPOUSE.includes(w.rel) || isKid(w.rel) || is(w, SIBW) || GKID.test(w.rel || '') || SP_SIB.test(relWord(w.rel)) || /^(며느리|사위)$/.test(w.rel || '') || REL_ELDER.includes(w.rel))).forEach(w => { if (f.some(q => q.id === spId(w))) wed(spId(w), w.id); });
    /* 손자 · 손녀: 부모는 카드에 이어 둔 것(pa · ma)만 믿는다. 그 집에 아들 · 딸이 한 사람뿐이라는 것만으로는 부모로 정하지 않는다 —
       함께 살지 않는 다른 자녀의 아이일 수 있다(독립 검증 우선 3). 이어 둔 부모가 이 집 세대주 부부의 자녀이면 그 선으로 조부모까지 닿고,
       그렇지 않으면 "부모 미상" 자리(?c:)를 손주마다 따로 두고 세대주 부부의 손주로만 잇는다.
       그 자리를 거쳐 닿는 사이(손주끼리, 손주와 그 집의 아들 · 딸)는 "확인 필요"로 둔다 — 형제일 수도 사촌일 수도, 부모일 수도 삼촌일 수도 있다 */
    /* 이어 둔 부모가 며느리 · 사위뿐이면(그분은 이 집 세대주 부부의 자녀가 아니다) 다른 쪽 부모는 여전히 모른다 → "부모 미상" 자리를 그대로 둔다.
       그 배우자를 거쳐 닿는 것으로 치면 조부모와 다른 손주가 가족 관계에서 사라진다(후속 검증 새 발견 7) */
    const gRoot = new Map(); cps.filter(c => c.every(k => is(k, GKID))).forEach(c => c.forEach(k => gRoot.set(k.id, c[0].id)));   // 형제자매로 적은 손주끼리는 같은 "부모 미상" 자리(636)
    f.filter(p => is(p, GKID)).forEach(g => { const via = [g.pa, g.ma].filter(a => a && P.has(a)).some(a => (head && (par.get(a) || new Set()).has(head.id)) || (sp && (par.get(a) || new Set()).has(sp.id)));
      if (!via) { const v = '?c:' + (gRoot.get(g.id) || g.id); add(g.id, v); if (head) add(v, head.id); if (sp) add(v, sp.id); } });
    /* 세대주가 뒤에 생겨도 직접 적은 형제자매는 형제자매다: 같은 부모가 아직 없으면 함께 쓰는 자리를 둔다(636) */
    cps.forEach(c => { const S = c.map(k => par.get(k.id) || new Set()); if (![...S[0]].some(a => S.every(x => x.has(a)))) c.forEach(k => add(k.id, '?p:' + c[0].id)); });
  });
  /* 직접 적은 형제자매가 분가해 서로 다른 집에 있어도 형제자매로 보인다 — 부모를 짐작하지 않고 함께 쓰는 자리만 둔다(22차 발견 726) */
  { const nb = new Map(), far = new Set(), at = id => { if (!nb.has(id)) nb.set(id, new Set()); return nb.get(id); }; DB.people.forEach(p => (p.links || []).forEach(v => { const q = v.startsWith('sb~') ? P.get(v.slice(3)) : null; if (!q || q.id === p.id) return; at(p.id).add(q.id); at(q.id).add(p.id); if (q.hid !== p.hid) { far.add(p.id); far.add(q.id); } }));
    /* 이어진 형제자매를 모두 한 묶음으로 — 첫째와 둘째, 첫째와 셋째를 이으면 둘째와 셋째도 형제자매다. 이미 있는 "부모 미상" 자리가 있으면 그 자리를 함께 쓴다(같은 집의 형제자매와도 이어지게) */
    const seen = new Set(); far.forEach(id0 => { if (seen.has(id0)) return; const c = [], st = [id0]; seen.add(id0); while (st.length) { const v = st.pop(); c.push(v); nb.get(v).forEach(o => { if (!seen.has(o)) { seen.add(o); st.push(o); } }); }
      const A = c.map(id => par.get(id) || new Set()); if ([...A[0]].some(a => A.every(x => x.has(a)))) return; const sl = [...new Set(A.flatMap(x => [...x].filter(a => String(a).startsWith('?p:'))))]; if (!sl.length) sl.push('?p:' + c.slice().sort()[0]); c.forEach(id => sl.forEach(a => add(id, a))); }); }
  DB.people.forEach(p => { if (P.has(p.pa) && P.has(p.ma)) wed(p.pa, p.ma); });   // 부모로 함께 이어 둔 두 분은 부부
  const kids = new Map(); par.forEach((S, c) => S.forEach(a => { if (!kids.has(a)) kids.set(a, new Set()); kids.get(a).add(c); }));
  KINC.key = key; KINC.g = { P, par, kids, mate }; return KINC.g;
}
/* 위로 u번 · 아래로 d번 걸어 닿는 피붙이. first: 위로 가는 첫걸음(아버지 쪽인지 어머니 쪽인지), last: 그 사람에게 내려가는 마지막 부모 */
function kinWalk(pid, G) {
  const up = new Map([[pid, { u: 0, first: null }]]), out = new Map(); let fr = [pid];
  for (let u = 1; u <= 4; u++) { const nx = []; fr.forEach(c => (G.par.get(c) || []).forEach(a => { if (!up.has(a)) { up.set(a, { u, first: u === 1 ? a : up.get(c).first }); nx.push(a); } })); fr = nx; }
  up.forEach((info, a) => { let cur = [[a, null]]; const seen = new Set([a]);
    for (let d = 0; d <= 4; d++) { if (d) { const nx = []; cur.forEach(([x]) => (G.kids.get(x) || []).forEach(c => { if (!seen.has(c)) { seen.add(c); nx.push([c, x]); } })); cur = nx; }
      cur.forEach(([x, via]) => { if (x === pid) return; const o = out.get(x); if (!o || info.u + d < o.u + o.d) out.set(x, { u: info.u, d, first: info.first, via, anc: a }); }); } });
  return out;
}
/* 부모가 누구인지 모르는 자리(?c:)를 거쳐 옆으로 닿았는가 — 그러면 호칭을 확정할 수 없다(곧은 줄인 조부모 · 손주는 명단에 적힌 대로라 확실하다) */
const kinUnsure = w => { const v = id => typeof id === 'string' && (id.startsWith('?c:') || id.startsWith('?s:')); return !(w.u === 1 && w.d === 1 && typeof w.first === 'string' && w.first.startsWith('?c:') && w.first === w.via) && ((v(w.first) && w.d > 0) || (v(w.via) && w.u > 0)); };   // 한 "부모 미상" 자리를 함께 쓰는 손주 = 형제자매로 적은 사이(636)   // ?s: = 부모 줄 없이 아들 · 딸로만 적힌 옛 자료(형제인지 확인 필요 — 18차 발견 522)
/* 호칭. me: 기준이 되는 사람, x: 친척, w: { u, d, first, via } */
/* 성별 칸이 비어 있어도 관계 말이 성별을 알려 주면 그것으로(딸 · 장남 · 손녀 · 며느리 · 누나 …). 호칭을 고를 때만 쓰고 카드의 성별 칸은 바꾸지 않는다 */
const SEX_REL = { 형: '남', 형님: '남', 오빠: '남', 남동생: '남', 손자: '남', 외손자: '남', 사위: '남', 누나: '여', 누님: '여', 언니: '여', 여동생: '여', 손녀: '여', 외손녀: '여', 며느리: '여', 처남: '남', 시숙: '남', 시동생: '남', 처형: '여', 처제: '여', 시누이: '여', 배우자의형제: '남', 배우자의자매: '여', 형수: '여', 형수님: '여', 제수: '여', 제수씨: '여', 올케: '여', 새언니: '여', 올케언니: '여', 매형: '남', 매제: '남', 매부: '남', 자형: '남', 형부: '남', 제부: '남', 삼촌: '남', 큰아버지: '남', 작은아버지: '남', 백부: '남', 숙부: '남', 외삼촌: '남', 외숙부: '남', 고모: '여', 이모: '여' };   // 형수 · 형부 · 이모 …에 반대 성별을 적으면 알린다(19차 발견 591)
/* 관계 말이 알려 주는 성별(아들 · 어머니 · 오빠 · 장인 …) — 없으면 '' */
const relSex = r => { const w = relWord(r); return kidSex(w) || SEX_REL[w] || (/^(아버지|아빠|부친|부|남편|할아버지|조부|친할아버지|외할아버지|외조부|시아버지|시부|장인|형제)$/.test(w) ? '남' : /^(어머니|엄마|모친|모|아내|처|부인|할머니|조모|친할머니|외할머니|외조모|시어머니|시모|장모|자매)$/.test(w) ? '여' : ''); };
const sexOf = p => (p.sex === '남' || p.sex === '여' ? p.sex : kidSex(p.rel) || SEX_REL[relWord(p.rel)] || '');
/* 형제자매의 위아래: 태어난 해가 다르면 해로, 같은 해이면 생년월일(일까지 · 양력 음력이 같을 때)로. 1 = x가 손위, -1 = 손아래, 0 = 모름 */
const sibOrder = (x, me) => { const y = p => (/^(19|20)\d{2}/.test(p.birth || '') ? +p.birth.slice(0, 4) : 0), d = p => (/^(19|20)\d{2}-\d{2}-\d{2}$/.test(p.birth || '') ? p.birth : ''), a = y(x), b = y(me);
  if (!a || !b) return 0; if (a !== b && !!x.lunar === !!me.lunar) return a < b ? 1 : -1; const o = bornFirst(x.birth, x.lunar, me.birth, me.lunar); return o == null ? 0 : o ? 1 : -1; };   // 저장할 때의 말(처형 · 처제)과 같은 잣대 — 음 · 양이 다르면 폭을 두고 견준다(595의 남은 부분)
function kinTerm(me, x, w, G) {
  const xs = sexOf(x), m = xs === '남', f = xs === '여', by = (a, b, c) => (m ? a : f ? b : c), fp = w.first && G.P.get(w.first), mat = fp ? fp.sex === '여' : typeof w.first === 'string' && w.first.startsWith('?m:'), ex = mat ? '외' : '', yr = p => (/^(19|20)\d{2}/.test(p.birth || '') ? +p.birth.slice(0, 4) : 0);
  const k = w.u + ',' + w.d;
  if (kinUnsure(w)) return k === '2,1' ? by('아버지 또는 삼촌', '어머니 또는 고모', '부모 또는 삼촌 · 고모') : k === '1,2' ? by('아들 또는 조카', '딸 또는 조카', '자녀 또는 조카') : k === '2,2' ? '형제자매 또는 사촌' : `${w.u + w.d}촌쯤`;
  if (k === '1,0') return by('아버지', '어머니', '부모'); if (k === '2,0') return ex + by('할아버지', '할머니', '조부모'); if (k === '3,0') return ex + by('증조할아버지', '증조할머니', '증조부모'); if (k === '4,0') return ex + '고조부모';
  if (k === '0,1') return by('아들', '딸', '자녀'); if (k === '0,2') return by('손자', '손녀', '손주'); if (k === '0,3') return by('증손자', '증손녀', '증손'); if (k === '0,4') return '고손';
  if (k === '1,1') { const older = sibOrder(x, me), ms = sexOf(me), mm = ms === '남', mf = ms === '여';   // 성별을 모르면 '손위 형제자매' 대신 될 수 있는 호칭을 함께(형 · 누나)
    return older > 0 ? (m ? (mf ? '오빠' : mm ? '형' : '형 · 오빠') : f ? (mf ? '언니' : mm ? '누나' : '누나 · 언니') : mm ? '형 · 누나' : mf ? '오빠 · 언니' : '형 · 누나 · 오빠 · 언니') : older < 0 ? by('남동생', '여동생', '동생') : by('형제', '자매', '형제자매'); }
  if (k === '2,1') return mat ? by('외삼촌', '이모', '외삼촌 · 이모') : by('삼촌(큰아버지 · 작은아버지)', '고모', '삼촌 · 고모');
  if (k === '1,2') return '조카'; if (k === '1,3') return '조카손주'; if (k === '2,2') return ex + '사촌'; if (k === '3,1') return ex + by('종조부(작은할아버지)', '대고모(고모할머니)', '종조부모'); if (k === '3,2') return ex + by('당숙', '당고모', '당숙 · 당고모'); if (k === '2,3') return '당질(사촌의 자녀)'; if (k === '3,3') return '육촌'; if (k === '4,1') return ex + '증조부모의 형제자매';
  return `${w.u + w.d}촌`;
}
/* 카드를 합칠 때 아버지(어머니)가 될 분이 여럿이라 기타 칸에 "어머니 후보 …"로 적어 둔 분: 그 자리를 이어 두기 전에는 같은 집의 세대주(배우자)를 "적힌 관계"로 단정하지 않는다(13차 발견 249 · 289) */
const candSays = (k, slot) => !!k && !k[slot] && ((k.links || []).some(v => v.startsWith(slot[0] + 'c~')) || new RegExp('(?:^| / )합친 카드: ' + (slot === 'pa' ? '아버지' : '어머니') + ' 후보 ').test(k.note || ''));   // 카드에 남긴 후보 표시(pc~ · mc~). 표시가 없는 예전 카드는 앱이 적은 글 꼴 그대로일 때만(14차 발견 369)
/* 부모 · 자녀 한 칸의 나이 차가 열다섯 살이 안 된다(음력은 양력으로 바꿔 견준다) — c 자녀, a 부모 */
const gapAsk = (c, a) => !!c && !!a && gapOver15(a.birth, c.birth, a.lunar, c.lunar) === false;
/* 한 사람의 친척 목록: [{ p, term, chon, gen(나보다 윗대 +, 아랫대 −), kind: 'blood' | 'mate' | 'inlaw' | 'side', far(다른 가정) }] — 가까운 순서 */
function kinOf(pid, sh) {   // sh = 요약으로만 보이는 가족도(가족사항의 관계 칸). 가족 관계 창 · 찾기에는 넣지 않는다
  const G = kinGraph(), me = G.P.get(pid); if (!me) return []; const W = kinWalk(pid, G), out = [], seen = new Set([pid]);
  /* sure: 'ok' 명단 · 카드에 적힌 그대로(배우자 · 부모 · 자녀 · 같은 집의 형제자매) / 'calc' 그 선들을 따라가 셈한 호칭 / 'ask' 확인 필요(부모 미상 자리를 거침 · 부모의 배우자) */
  const push = (id, term, chon, gen, kind, sure, w, by) => { const p = G.P.get(id); if (!p || seen.has(id)) return; seen.add(id); if (p.shadow && !sh) return; out.push({ p, term, chon, gen, kind, far: p.hid !== me.hid, sure, w: w || null, by: by || null }); };
  const myMate = G.mate.get(pid); if (myMate) push(myMate, '배우자', 0, 0, 'mate', 'ok');
  const vp = id => typeof id === 'string' && id.startsWith('?p:'), vc = id => typeof id === 'string' && id.startsWith('?c:');
  /* 확인이 필요한 부모 · 자녀 선(나이 차가 열다섯 살이 안 됨 · 합칠 때 후보가 여럿)을 거쳐 셈한 윗대 · 아랫대 호칭도 "확인 필요"(13차 발견 328) */
  const unsureStep = (c, a) => !!c && !!a && (gapAsk(c, a) || candSays(c, a.sex === '여' ? 'ma' : 'pa'));
  /* 곧은 윗대 · 아랫대는 가운데 칸까지 모두 본다 — 증조부모 · 증손주도 가운데 부모 · 자녀 선이 "확인 필요"이면 확인 필요(14차 발견 364) */
  const chainUp = (from, to, n) => { if (!n) return from === to ? [from] : null; for (const a of G.par.get(from) || []) { if (typeof a !== 'string' || a.startsWith('?')) continue; const r = chainUp(a, to, n - 1); if (r) return [from, ...r]; } return null; },
    chainAsk = ch => !!ch && ch.some((id, k) => k < ch.length - 1 && unsureStep(G.P.get(id), G.P.get(ch[k + 1])));
  const upAsk = (w, p) => { if (w.u >= 2 && !w.d) { const ch = chainUp(pid, p.id, w.u); if (ch) return chainAsk(ch); const f = G.P.get(w.first); return unsureStep(me, f) || (w.u === 2 && unsureStep(f, p)); }
    if (!w.u && w.d >= 2) { const ch = chainUp(p.id, pid, w.d); if (ch) return chainAsk(ch); const v = G.P.get(w.via); return !!v && (unsureStep(p, v) || (w.d === 2 && unsureStep(v, me))); } return false; };
  /* 윗대의 배우자를 부를 때: 그 줄(나에게서 그분까지의 길)의 한 칸 아래 분에게 같은 성별의 부모가 따로 이어져 있으면 "○○의 배우자"(재혼 — 12차 발견 294, 증조부모 대까지 13차 발견 329) */
  const stepAt = (u, id, sp, sex) => { let fr = [pid]; for (let i = 0; i < u - 1; i++) fr = fr.flatMap(x => [...(G.par.get(x) || [])]); return fr.filter(x => (G.par.get(x) || new Set()).has(id)).some(c => [...G.par.get(c)].some(a2 => a2 !== sp && a2 !== id && G.P.get(a2) && G.P.get(a2).sex === sex)); };
  const grand = (g, a) => g.hid === a.hid && GKID.test(g.rel || '') && (a.rel === '세대주' || REL_SPOUSE.includes(a.rel));   // 가족사항에 손주와 세대주 부부로 적혀 있다
  const matG = (t, g, a) => (grand(g, a) && /^외/.test(g.rel || '') && !/^외/.test(t) ? '외' + t : t);
  /* 외손자 · 외손녀로 적힌 분이 "부모 미상" 자리를 거쳐 닿는 그 집의 아들 · 딸: 어머니는 그 집의 딸이므로 아들은 외삼촌, 딸은 "어머니 또는 이모", 사위는 "아버지 또는 이모부"(후속 검증 새 발견 9) */
  const matMe = /^외(손자|손녀|손주)$/.test(me.rel || ''), mine = w => matMe && vc(w.first) && w.u === 2 && w.d === 1;
  const matU = (t, w) => (!mine(w) ? t : t === '아버지 또는 삼촌' ? '외삼촌' : t === '어머니 또는 고모' ? '어머니 또는 이모' : t === '부모 또는 삼촌 · 고모' ? '어머니 또는 외삼촌 · 이모' : t);   // 가족사항에 외손자 · 외손녀로 적힌 손주: 부모 카드가 없어도 외가라는 것을 호칭에 남긴다(9차 발견 166)
  /* 거꾸로: 그 집의 아들이 외손자 · 외손녀로 적힌 분을 볼 때 — 그분의 어머니는 이 집의 딸이므로 아들에게는 조카다(11차 발견 255). 딸에게는 "딸 또는 조카" 그대로 */
  const matDx = (who, t, w, x) => (/^외(손자|손녀|손주)$/.test(x.rel || '') && x.hid === who.hid && vc(w.via) && w.u === 1 && w.d === 2 && isKid(who.rel) && (who.sex === '남' || kidSex(who.rel) === '남') && /또는 조카$/.test(t) ? '조카' : t), matD = (t, w, x) => matDx(me, t, w, x);
  /* 부모가 "확인 필요"(pc~ · mc~)로만 이어진 두 분: 형제자매도 아직 모른다 — 직접 적은 형제자매(sb~)이면 그대로(21차 발견 711) */
  const sibAsk = (w, p) => { if (w.u !== 1 || w.d !== 1 || (me.links || []).includes('sb~' + p.id) || (p.links || []).includes('sb~' + me.id)) return false; const B = G.par.get(p.id) || new Set(), com = [...(G.par.get(pid) || [])].filter(a => B.has(a)); return com.length > 0 && com.every(a => { const q = G.P.get(a), s = q && (q.sex === '여' ? 'ma' : 'pa'); return !!q && (candSays(me, s) || candSays(p, s)); }); };
  W.forEach((w, id) => { const p = G.P.get(id); if (p && sibAsk(w, p)) return push(id, '형제자매 또는 사촌', 2, 0, 'blood', 'ask', w); if (p) push(id, w.u === 2 && !w.d ? matG(kinTerm(me, p, w, G), me, p) : !w.u && w.d === 2 ? matG(kinTerm(me, p, w, G), p, me) : matD(matU(kinTerm(me, p, w, G), w), w, p), w.u + w.d, w.u - w.d, 'blood', kinUnsure(w) || (w.u + w.d === 1 && gapOver15(w.u ? p.birth : me.birth, w.u ? me.birth : p.birth, w.u ? p.lunar : me.lunar, w.u ? me.lunar : p.lunar) === false) || (w.u === 1 && !w.d && candSays(me, p.sex === '여' ? 'ma' : 'pa')) || (!w.u && w.d === 1 && candSays(p, me.sex === '여' ? 'ma' : 'pa')) || upAsk(w, p) ? 'ask' : w.u + w.d === 1 || (w.u === 1 && w.d === 1 && (vp(w.anc) || vc(w.anc))) || (w.u === 2 && !w.d && (vc(w.first) || grand(me, p))) || (!w.u && w.d === 2 && (vc(w.via) || grand(p, me))) ? 'ok' : 'calc', w); });   // 손주로 적힌 분과 그 집의 세대주 부부도 "적힌 관계"다
  /* 피붙이의 배우자(며느리 · 사위 · 숙모 · 고모부 …) */
  W.forEach((w, id) => { const sp = G.mate.get(id), x = G.P.get(id), q = sp && G.P.get(sp); if (!x || !q || seen.has(sp) || W.has(sp)) return; const k = w.u + ',' + w.d, t = kinTerm(me, x, w, G);
    const term = k === '0,1' ? (q.sex === '남' ? '사위' : '며느리') : k === '1,0' ? ([...(G.par.get(pid) || [])].some(a2 => a2 !== sp && G.P.get(a2) && G.P.get(a2).sex === q.sex) ? `${t}의 배우자` : q.sex === '남' ? '아버지' : '어머니') :   /* 친어머니(친아버지) 카드가 따로 이어져 있으면 부모의 배우자는 "아버지의 배우자"로 부른다(10차 발견 192) */ k === '2,0' ? ([...(G.par.get(w.first) || [])].some(a2 => a2 !== sp && a2 !== id && G.P.get(a2) && G.P.get(a2).sex === q.sex) ? `${t}의 배우자` : t.replace(/할아버지|할머니|조부모/, q.sex === '남' ? '할아버지' : '할머니')) :   /* 그 줄에 같은 성별의 조부모가 따로 이어져 있으면 "할아버지의 배우자"로(12차 발견 294) */ k === '3,0' ? (stepAt(3, id, sp, q.sex) ? `${t}의 배우자` : t.replace(/증조할아버지|증조할머니|증조부모/, q.sex === '남' ? '증조할아버지' : '증조할머니')) :   /* 부모 · 조부모의 배우자는 부모 · 조부모로 부른다(한쪽만 이어 둔 경우가 많다) */ k === '2,1' ? (kinUnsure(w) ? (mine(w) ? (q.sex === '남' ? '아버지 또는 이모부' : '외숙모') : q.sex === '남' ? '아버지 또는 고모부' : '어머니 또는 숙모') : ({ '외삼촌': '외숙모', '이모': '이모부', '고모': '고모부' }[t] || '숙모')) : k === '0,2' ? (q.sex === '남' ? '손녀사위' : '손자며느리') : k === '1,2' ? (q.sex === '남' ? '조카사위' : '조카며느리') : `${t.replace(/\(.*\)/, '')}의 배우자`;
    push(sp, k === '2,0' ? matG(term, me, q) : term, w.u + w.d, w.u - w.d, 'inlaw', k === '1,0' || kinUnsure(w) || ((k === '2,0' || k === '3,0') && /의 배우자$/.test(term)) ? 'ask' : 'calc', w, id); });   // 부모의 배우자: 어머니(아버지)인지는 카드로 이어 두지 않았으면 확인이 필요하다(재혼일 수 있다)
  /* 배우자의 피붙이(시가 · 처가): 부모 · 조부모 · 형제자매 · 조카까지 */
  if (myMate && G.P.get(myMate)) { const sm = G.P.get(myMate), wife = me.sex === '남'; kinWalk(myMate, G).forEach((w, id) => { const x = G.P.get(id); if (!x || seen.has(id)) return; const k = w.u + ',' + w.d, t = matDx(sm, kinTerm(sm, x, w, G), w, x);   /* 외숙모가 보는 외손주도 "배우자의 조카"(12차 발견 295) */
    const term = k === '1,0' ? (wife ? (x.sex === '남' ? '장인' : '장모') : me.sex === '여' ? (x.sex === '남' ? '시아버지' : '시어머니') : '배우자의 ' + t) : ['2,0', '1,1', '1,2', '2,1'].includes(k) ? '배우자의 ' + t.replace(/\(.*\)/, '') : '';
    if (term) push(id, term, w.u + w.d, w.u - w.d, 'side', kinUnsure(w) ? 'ask' : 'calc', w, myMate); }); }
  /* 예전 명단의 아들(딸) X의 배우자 칸에서 만든 며느리(사위) 카드인데 짝을 정하지 못했다(X가 분가해 이 집에 없다 — 13차 발견 315):
     그 집의 세대주와 X에게 "확인 필요"로 보이고, 지금 배우자와 다른 분이면 어느 쪽이 맞는지 카드에서 확인한다 */
  { const ilTerm = h => (h.sex !== '여' && h.sex !== '남' ? '배우자의 부모' : me.rel === '며느리' ? (h.sex === '여' ? '시어머니' : '시아버지') : (h.sex === '여' ? '장모' : '장인'));   // 성별을 모르면 한쪽으로 부르지 않는다(25차 발견 766)
    const sq = v => String(v || '').replace(/\s/g, ''), headOf = q => DB.people.find(o => o.hid === q.hid && o.rel === '세대주' && o !== q), rec = (q, x) => `예전 명단의 ${x} 줄 배우자 칸에서 온 분입니다 — 지금 적힌 배우자와 다르면 어느 쪽이 맞는지 카드에서 확인하세요`;
    const pushR = (id, term, why) => { const n = out.length; push(id, term, 1, 0, 'inlaw', 'ask'); if (out.length > n) out[n].spRec = why; };
    const kidOf = (x, h) => !!h && (G.par.get(x.id) || new Set()).has(h.id);
    if ((me.rel === '며느리' || me.rel === '사위') && !myMate && spOf(me)) { const h = headOf(me), of = spOf(me); if (h) pushR(h.id, ilTerm(h), rec(me, of)); DB.people.filter(x => (spId(me) ? x.id === spId(me) : sq(x.name) === of && kidOf(x, h))).forEach(x => pushR(x.id, '배우자 기록', rec(me, of))); }
    DB.people.forEach(q => { if (q === me || seen.has(q.id) || G.mate.has(q.id) || !(q.rel === '며느리' || q.rel === '사위')) return; const of = spOf(q); if (!of) return; const h = headOf(q);
      if (h === me) pushR(q.id, q.rel, rec(q, of)); else if (spId(q) ? spId(q) === me.id : sq(me.name) === of && kidOf(me, h)) pushR(q.id, '배우자 기록', rec(q, of)); });
    /* 누구의 배우자인지 정해지지 않은 며느리 · 사위(아들 · 딸이 여럿이거나 "짝 미정"): 나이로 짝짓지 않되 가족 관계에서 사라지지 않게, 그 집의 세대주 부부와 본인에게 "확인 필요"로 보인다(18차 발견 541) */
    { const lone = q => (q.rel === '며느리' || q.rel === '사위') && !G.mate.has(q.id) && !spOf(q), why = '누구의 배우자인지 정해지지 않았습니다 — 그분 카드의 정리 ▾ → "누구의 배우자인지 정하기"에서 골라 주세요', isLead = o => o.rel === '세대주' || REL_SPOUSE.includes(o.rel);
      if (lone(me)) DB.people.filter(o => o.hid === me.hid && isLead(o)).forEach(h => pushR(h.id, ilTerm(h), why));
      else if (isLead(me)) DB.people.forEach(q => { if (q.hid === me.hid && q !== me && lone(q)) pushR(q.id, q.rel, why); }); } }
  const rank = { mate: 0, blood: 1, inlaw: 2, side: 3 };
  const sx = x => (x.p.sex === '남' ? 0 : x.p.sex === '여' ? 1 : 2);
  return out.sort((a, b) => b.gen - a.gen || a.chon - b.chon || rank[a.kind] - rank[b.kind] || (a.gen > 0 ? sx(a) - sx(b) : 0) || ko(a.p.birth || '9', b.p.birth || '9'));   // 윗대부터, 가까운 촌수부터, 윗대는 남자 먼저
}
/* 이 관계를 어떻게 알았는지 짧은 글로(x: kinOf의 한 줄). 예: "분가형 · 분가제 두 분은 분가부 장로의 아들입니다" */
function kinWhy(pid, x) {
  const G = kinGraph(), me = G.P.get(pid); if (!me || !x) return ''; const nm = id => { const q = G.P.get(id); return q ? q.name + (q.office ? ' ' + officeKind(q.office) : '') : ''; }, w = x.w, same = x.p.hid === me.hid;
  const linked = (c, a) => c.pa === a.id || c.ma === a.id, how = (c, a) => (linked(c, a) ? '부모 카드로 이어 둔 분입니다' : c.hid === a.hid ? (REL_SPOUSE.includes(a.rel) && isKid(c.rel) ? '같은 가정에 세대주의 배우자와 자녀로 적혀 있습니다(친부모가 따로 있으면 자녀 카드에 그분의 카드를 이으세요)' : '같은 가정에 부모와 자녀로 적혀 있습니다') : '');
  if (x.kind === 'mate') return same ? '같은 가정에 부부로 적혀 있습니다' : '부부로 이어져 있습니다';
  if (x.kind === 'side') return `배우자 ${nm(x.by)}의 가족입니다`;
  if (x.spRec) return x.spRec;
  if (x.kind === 'inlaw') return w && w.u === 1 && w.d === 0 ? `${nm(x.by)}의 배우자입니다. 친부모가 맞으면 ${x.p.sex === '남' ? '아버지' : '어머니'} 카드로 이어 주세요` : `${nm(x.by)}의 배우자입니다`;
  if (!w) return '';
  if (x.sure === 'ask') { const vid = [w.first, w.via].find(v => typeof v === 'string' && (v.startsWith('?c:') || v.startsWith('?s:'))), g = vid && G.P.get(vid.slice(3)), one = g && [g.pa, g.ma].map(a => a && G.P.get(a)).find(Boolean);   // 한쪽 부모만 이어 둔 손주
    /* 부모 미상 자리를 거치지 않은 "확인 필요": 까닭을 가려 적는다 — 나이 차 · 합칠 때 후보가 여럿 · 그런 선을 거쳐 셈한 호칭(13차 발견 328) */
    if (!vid) { const kid = w.u ? me : x.p, par0 = w.u ? x.p : me, lun = kid.lunar || par0.lunar;
      if (w.u + w.d === 1) { if (candSays(kid, par0.sex === '여' ? 'ma' : 'pa')) return !/합친 카드: /.test(kid.note || '') ? `명단에 ${nm(kid.id)}의 부모가 적혀 있지 않습니다 — 맞으면 부모 카드로 이어 주세요` : `카드를 합칠 때 ${par0.sex === '여' ? '어머니' : '아버지'}가 될 분이 여럿이었습니다(기타 칸) — 맞는 분을 카드에서 이어 주세요`; if (gapAsk(kid, par0)) return `${nm(par0.id)}와(과) ${nm(kid.id)}의 나이 차가 열다섯 해를 넘지 않습니다${lun ? '(음력 생일은 양력 날짜를 정확히 알 수 없어 넉넉히 어림해 견줌)' : ''} — 부모 · 자녀가 맞는지 생년월일을 확인해 주세요`; }   // 꼭 열다섯 해도 "넘지 않음"이다(14차 발견 365)
      else if (w.u === 1 && w.d === 1) return '부모가 확인되지 않아 형제자매인지 확인이 필요합니다 — 부모 카드를 이으면 정해집니다';
      else { const f = G.P.get(w.u ? w.first : w.via); if (f) return `${nm(f.id)}와(과)의 부모 · 자녀 선이 확인 필요(나이 차 또는 후보가 여럿)라 이 호칭도 확인이 필요합니다`; } }
    if (vid.startsWith('?s:')) return '부모가 적혀 있지 않아 형제자매인지 확인이 필요합니다 — 부모 카드를 적거나 이으면 정해집니다';   // 아들 · 딸로만 적힌 두 분(18차 발견 522의 남은 부분)
    return one ? `${g.name}님은 ${one.sex === '여' ? '어머니' : '아버지'}(${one.name}) 카드만 이어져 있고 ${one.sex === '여' ? '아버지' : '어머니'}가 누구인지는 적혀 있지 않습니다` : '손주로만 적혀 있고 부모가 누구인지 적혀 있지 않습니다'; }
  const k = w.u + ',' + w.d, up = G.P.get(w.first), dn = G.P.get(w.via), top = G.P.get(w.anc);
  if (k === '1,0') return how(me, x.p); if (k === '0,1') return how(x.p, me);
  if (k === '1,1') { if (!top) return me.hid === x.p.hid ? '같은 가정에 형제자매로 적혀 있습니다' : '카드에 직접 형제자매로 적었습니다'; const sp = G.mate.get(top.id), both = [me, x.p], kind = both.every(q => q.sex === '남') ? '아들' : both.every(q => q.sex === '여') ? '딸' : '자녀'; const both2 = a => [...(G.par.get(pid) || [])].includes(a) && [...(G.par.get(x.p.id) || [])].includes(a); return `${me.name} · ${x.p.name} 두 분은 ${nm(top.id)}${sp && G.P.get(sp) && both2(sp) && ![me, x.p].some(q => candSays(q, G.P.get(sp).sex === '여' ? 'ma' : 'pa')) ? ' · ' + nm(sp) : ''}의 ${kind}입니다`; }   // 두 사람에게 모두 이어진 부모만 적는다 — 한쪽에만 이어 둔 어머니를 둘 다의 어머니처럼 적지 않는다(후속 검증 새 발견 8)
  if (k === '2,0') return up ? `${nm(up.id)}의 ${x.p.sex === '여' ? '어머니' : '아버지'}입니다` : '같은 가정에 조부모와 손주로 적혀 있습니다';
  if (k === '0,2') return dn ? `${nm(dn.id)}의 자녀입니다` : '같은 가정에 조부모와 손주로 적혀 있습니다';
  if (k === '2,1') return up && top ? `${nm(up.id)}의 형제자매입니다(두 분 모두 ${nm(top.id)}의 자녀)` : '';
  if (k === '1,2') return dn ? `형제자매 ${nm(dn.id)}의 자녀입니다` : '';
  if (k === '2,2') return up && dn ? `${nm(up.id)}의 형제자매 ${nm(dn.id)}의 자녀입니다` : '';
  return top ? `${nm(top.id)}에게서 갈라진 ${w.u + w.d}촌입니다` : '';
}
/* 몇 대가 함께: 본인과 피붙이(재적 교인)가 걸쳐 있는 세대 수 */
const kinGens = (pid, L) => { const me = IDX.person.get(pid), gs = new Set((L || kinOf(pid)).filter(x => x.kind === 'blood' && x.p.status === '재적').map(x => x.gen)); if (me && me.status === '재적') gs.add(0); return gs.size ? Math.max(...gs) - Math.min(...gs) + 1 : 0; };
/* 아들 · 딸로 있던 집을 떠날 때(분가 · 혼인 · 다른 가정으로 옮기기) 그 집의 세대주를 부모 카드로 남겨 둔다 — 가정이 갈라져도 친척 관계가 끊기지 않게 */
function keepParents(p, src) { if (!isKid(p.rel)) return []; const head = DB.people.find(q => q.hid === p.hid && q !== p && q.rel === '세대주'); if (!head || (p.links || []).includes('st~' + head.id) || gapOver15(head.birth, p.birth, head.lunar, p.lunar) === false) return [];
  const k = head.sex === '여' ? 'ma' : head.sex === '남' ? 'pa' : ''; if (!k || p[k] || p.pa === head.id || p.ma === head.id) return [];   /* 세대주의 성별을 모르면 아버지인지 어머니인지 알 수 없다 → 잇지 않는다(10차 발견 194) */ p[k] = head.id; p[k + 'By'] = src || ''; return [head]; }   // 세대주만 잇는다 — "아들 · 딸"은 세대주를 기준으로 적힌 말이다. 세대주의 배우자는 친부모가 아닐 수 있어(재혼) 권하기만 한다(9차 발견 155)

/* 가계도: 이 사람의 맨 윗대 어른(아버지 쪽 · 어머니 쪽)에서 아래로 다섯 대까지. 한 마디 = 부부(또는 한 사람), 그 아래에 자녀들.
   부모가 누구인지 적혀 있지 않은 손주는 손주마다 "(부모 미상)" 마디를 따로 두고 그 아래에 둔다 */
function kinTop(id, G, preferMale) { let cur = id; for (let n = 0; n < 5; n++) { const ps = [...(G.par.get(cur) || [])]; if (!ps.length) break; const real = ps.filter(x => G.P.has(x)), ghost = ps.find(x => !G.P.has(x)), pick = real.find(x => (G.P.get(x).sex === '남') === preferMale) || (n === 0 && ghost) || real[0] || ps[0]; cur = pick; } return cur; }
function kinTree(id, G, depth, seen) {
  seen = seen || new Set(); if (seen.has(id)) return null; seen.add(id); const p = G.P.get(id) || null, mate = p && G.mate.get(id) && G.P.get(G.mate.get(id)) ? G.P.get(G.mate.get(id)) : null; if (mate) seen.add(mate.id);
  /* 배우자(며느리 · 사위) 쪽으로만 이어 둔 자녀는, 다른 쪽 부모가 누구인지 아직 모르면("부모 미상" 자리가 남아 있으면) 이 부부의 자녀로 그리지 않는다 —
     조부모 아래의 "한쪽 부모 미확인" 가지에 남긴다. 다른 쪽까지 이은 뒤에야 부부의 자녀로 그린다(10차 발견 216) */
  const ghostOf = k => [...(G.par.get(k) || [])].some(a => !G.P.has(a)), mateKids = mate ? [...(G.kids.get(mate.id) || [])].filter(k => (G.kids.get(id) || new Set()).has(k) || !ghostOf(k)) : [];
  const kidIds = new Set([...(G.kids.get(id) || []), ...mateKids]), yr = x => { const q = G.P.get(x); return q && q.birth ? q.birth : '9'; };
  const real = [...kidIds].filter(k => G.P.has(k)), ghost = [...kidIds].filter(k => !G.P.has(k)), under = [...new Set(ghost.flatMap(k => [...(G.kids.get(k) || [])]))];
  ghost.forEach(k => seen.add(k));
  /* 이 부부 가운데 한 분만 부모인 자녀: 다른 쪽 부모 카드가 따로 이어져 있으면 그분을 자녀 칸에 함께 적고(11차 발견 253), 다른 쪽을 모르면 "한쪽 부모 미확인" 가지에 둔다(216) */
  const kids = []; if (depth < 4) real.sort((a, b) => ko(yr(a), yr(b))).forEach(k => { const ps = [...(G.par.get(k) || [])], both = mate && ps.includes(id) && ps.includes(mate.id), op = ps.filter(a => a !== id && (!mate || a !== mate.id) && G.P.has(a)).map(a => G.P.get(a)), sub = kinTree(k, G, depth + 1, seen); if (!sub) return;
    /* 다른 쪽 부모를 따로 이어 둔 자녀는 부부 칸에서 바로 내려 긋지 않고 "○○ · △△의 자녀" 칸을 거친다 — 선으로도 누구의 자녀인지 가리게(12차 발견 253) */
    if (op.length && mate && !both) { const mine0 = G.P.get(ps.includes(id) ? id : mate.id); kids.push({ p: null, mate: null, pair: [mine0, ...op].filter(Boolean), not: mate && !ps.includes(mate.id) ? G.P.get(mate.id) : ps.includes(id) ? null : G.P.get(id), kids: [sub], more: false }); return; }
    if (op.length) sub.op = op; if (mate && !both && !op.length) { const kn = G.P.get(ps.includes(id) ? id : mate.id); kids.push({ p: null, mate: null, known: kn, kids: [sub], more: false }); } else kids.push(sub); });
  /* 부모가 적혀 있지 않은 손주는 한 칸에 모으지 않고 손주마다 "부모 미상" 가지를 따로 둔다 — 한 칸에 모으면 형제처럼 보인다(형제인지 사촌인지 모른다).
     한쪽 부모(며느리 · 사위)만 이어 둔 손주는 그 가지에 이어 둔 분의 이름을 적는다(known) */
  if (depth < 4) under.sort((a, b) => ko(yr(a), yr(b))).forEach(k => { const sub = kinTree(k, G, depth + 2, seen), kn = [...(G.par.get(k) || [])].map(a => G.P.get(a)).find(Boolean) || null; if (sub) kids.push({ p: null, mate: null, known: kn, kids: [sub], more: false }); });
  /* 누구의 배우자인지 정해지지 않은 며느리 · 사위: 아들에게 잇지 않고 "배우자 확인 필요" 칸으로 따로 보인다(18차 발견 541의 남은 부분) */
  if (depth < 4 && [p, mate].some(q => q && q.rel === '세대주')) DB.people.filter(q => q.hid === (p.rel === '세대주' ? p : mate).hid && (q.rel === '며느리' || q.rel === '사위') && !G.mate.has(q.id) && !seen.has(q.id)).forEach(q => { seen.add(q.id); kids.push({ p: q, mate: null, lone: true, kids: [], more: false }); });
  return { p, mate, kids, more: depth >= 4 && kidIds.size > 0 };
}
/* 이 사람의 가계도들: 아버지 쪽(친가) 하나, 어머니 쪽(외가)이 따로 이어져 있으면 하나 더 */
function kinTrees(pid) {
  const G = kinGraph(), me = G.P.get(pid); if (!me) return []; const all = [...(G.par.get(pid) || [])], ps = all.map(x => G.P.get(x)).filter(Boolean), fa = ps.find(x => x.sex === '남'), mo = ps.find(x => x.sex === '여'), ghost = all.find(x => !G.P.has(x)) || null;
  /* 한쪽 부모만 이어 둔 손주(다른 쪽은 "부모 미상" 자리 — 그 집 세대주 부부의 자녀인 누군가): 모르는 쪽은 그 자리를 거쳐 조부모에게 올라간다 */
  const loneH = (me.rel === '며느리' || me.rel === '사위') && !G.mate.has(pid) ? DB.people.find(q => q.hid === me.hid && q.rel === '세대주') : null; if (loneH && !all.length) return [{ title: '', root: kinTree(kinTop(loneH.id, G, true), G, 0) }].filter(x => x.root);
  const s1 = fa ? fa.id : ghost && mo ? ghost : pid, s2 = mo ? mo.id : ghost && fa ? ghost : null;
  const matMe = /^외(손자|손녀|손주)$/.test(me.rel || ''), t1 = kinTop(s1, G, true), out = [{ title: fa ? '친가' : matMe ? '외가' : ghost && mo ? '친가' : '', root: kinTree(t1, G, 0) }];   // 외손자 · 외손녀로 적힌 분이 부모 미상 자리로 올라가 닿는 집은 외가다(10차 발견 218)
  if (s2) { const t2 = kinTop(s2, G, true); if (t2 !== s2 && t2 !== t1 && G.mate.get(t2) !== t1) { const tr = kinTree(t2, G, 0); if (tr) out.push({ title: '외가', root: tr }); } }
  return out.filter(x => x.root);
}

/* 기타 칸의 "부: 이름 / 모: 이름"으로 부모 카드를 찾는다 — 그 이름의 카드가 하나뿐이고, 성별이 어긋나지 않고, (둘 다 생년을 알면) 열다섯 살 넘게 위일 때만.
   only를 주면 그 사람 것만. 이미 부모를 알고 있는 쪽(같은 집의 세대주 부부, 이어 둔 카드)은 빼고 찾는다 */
function kinSuggest(only) {
  const G = kinGraph(), by = new Map(), yr = q => (/^(19|20)\d{2}/.test(q.birth || '') ? +q.birth.slice(0, 4) : 0), out = [];
  DB.people.forEach(q => { if (!q.shadow && q.name) { const k = nameBare(q.name); if (!by.has(k)) by.set(k, []); by.get(k).push(q); } });
  (only ? [only] : DB.people).forEach(p => { if (p.shadow || !p.note) return; const mine = [...(G.par.get(p.id) || [])].map(x => G.P.get(x)).filter(Boolean);
    [['pa', '부', '남', '여'], ['ma', '모', '여', '남']].forEach(([k, w, sex, not]) => { if (p[k]) return; const nm = noteParent(p.note, w), m = [nm, nm]; if (!nm || mine.some(q => q.sex === sex && nameBare(q.name) === nm)) return;   /* 같은 집의 세대주 배우자가 있어도, 기타에 **다른 이름**의 부모가 적혀 있으면 권한다(재혼 가정 — 10차 발견 192) */
      const c = (by.get(m[1]) || []).filter(q => q.id !== p.id && q.sex !== not && gapOver15(q.birth, p.birth, q.lunar, p.lunar) !== false && q.id !== p[k === 'pa' ? 'ma' : 'pa']); if (c.length === 1 && (by.get(m[1]) || []).filter(q => q.id !== p.id).length === 1) out.push({ p, k, parent: c[0] });   /* 그 이름의 카드가 정말 하나뿐일 때만 — 나이 · 성별로 걸러 한 명이 남은 것은 권하지 않는다(동명이인, 9차 발견 146) */ }); });
  { const two = new Set(); out.forEach(o => { const t = out.find(z => z !== o && z.p === o.p && z.parent === o.parent); if (t) two.add(o); }); return out.filter(o => !two.has(o)); }   // 부 · 모에 같은 카드가 걸리면 둘 다 권하지 않는다(12차 발견 291)
}
/* 손주로 적힌 분의 부모로 "보이는" 사람: 같은 집에 (나이가 맞는) 아들 · 딸이 한 분뿐이면 그분과, 그분의 배우자로 보이는 며느리 · 사위.
   저절로 잇지 않는다 — 카드의 단추나 다듬기에서 사람이 맞다고 할 때만 부모 카드로 잇는다(그 전에는 "확인 필요"). only를 주면 그 사람 것만 */
function kinGuess(only) {
  const G = kinGraph(), yr = q => (/^(19|20)\d{2}/.test(q.birth || '') ? +q.birth.slice(0, 4) : 0), out = [], key = q => (q.sex === '여' || kidSex(q.rel) === '여' || q.rel === '며느리' ? 'ma' : q.sex === '남' || kidSex(q.rel) === '남' || q.rel === '사위' ? 'pa' : '');
  (only ? [only] : DB.people).forEach(g => { if (g.shadow || !GKID.test(g.rel || '')) return; const ok = q => gapOver15(q.birth, g.birth, q.lunar, g.lunar) !== false;   // 음력 생일도 날짜 폭으로 따진다(11차 발견 254)
    const mat = /^외/.test(g.rel || ''), cs = DB.people.filter(q => q.hid === g.hid && !q.shadow && isKid(q.rel) && ok(q) && (!mat || (q.sex !== '남' && kidSex(q.rel) !== '남'))); if (cs.length !== 1) return;   // 외손자 · 외손녀의 어머니는 그 집의 딸이다 — 아들(외삼촌)과 며느리(외숙모)를 부모로 권하지 않는다(10차 발견 217)
    const a = cs[0], m = G.mate.get(a.id) && G.P.get(G.mate.get(a.id)), sp = m && m.hid === g.hid && ok(m) ? m : null;
    [a, sp].forEach(q => { const k = q && key(q); if (k && !g[k] && !out.some(o => o.p === g && o.k === k)) out.push({ p: g, k, parent: q, guess: true }); }); });
  return out;
}
/* 다른 가정에 있는 형제자매를 잇는다(2026-12-22 교역자: "분가한 형제자매 카드 잇는 기능 없나요?"). 부모 카드가 없어도 된다 — 표시(links 'sb~')만 남긴다. 이을 수 없으면 { bad: 까닭 } */
const sibParents = p => [...(kinGraph().par.get(p.id) || [])].map(id => IDX.person.get(id)).filter(Boolean);
function sibBad(a, b) {
  const G = kinGraph(), up = id => { const o = new Set(), st = [id]; while (st.length) (G.par.get(st.pop()) || []).forEach(v => { if (!o.has(v)) { o.add(v); st.push(v); } }); return o; };
  if (a.id === b.id) return '같은 카드입니다'; if (a.hid === b.hid) return `${b.name}님은 같은 가정에 있습니다 — "수정"을 눌러 가족사항에서 관계를 고쳐 주세요`;
  if (G.mate.get(a.id) === b.id) return `${b.name}님은 ${a.name}님의 배우자입니다`; if (up(a.id).has(b.id)) return `${b.name}님은 ${a.name}님의 윗대(부모 · 조부모)로 이어져 있습니다`; if (up(b.id).has(a.id)) return `${b.name}님은 ${a.name}님의 자녀 · 손주로 이어져 있습니다`;
  const A = G.par.get(a.id) || new Set(); if ([...(G.par.get(b.id) || [])].some(v => A.has(v))) return `${b.name}님은 이미 ${a.name}님의 형제자매로 이어져 있습니다`;
  for (const s of ['남', '여']) { const x = sibParents(a).find(q => normSex(q.sex) === s), y = sibParents(b).find(q => normSex(q.sex) === s); if (x && y) return `두 분의 ${s === '남' ? '아버지' : '어머니'} 카드가 서로 다릅니다(${x.name} · ${y.name}) — 같은 분이면 그 두 카드를 먼저 한 장으로 합쳐 주세요`; }
  return '';
}
const touchHouse = p => { const h = IDX.house.get(p.hid); if (h) h.updated = nowISO(); };
function linkSib(a, b) { a.links = capLinks((a.links || []).filter(v => v !== 'sb~' + b.id).concat('sb~' + b.id)); touchHouse(a); KINC.key = ''; }
function unlinkSib(a, b) { [[a, b], [b, a]].forEach(([p, q]) => { if ((p.links || []).includes('sb~' + q.id)) { p.links = p.links.filter(v => v !== 'sb~' + q.id); touchHouse(p); } }); KINC.key = ''; }
const farSibs = p => DB.people.filter(q => q !== p && !q.shadow && q.hid !== p.hid && ((p.links || []).includes('sb~' + q.id) || (q.links || []).includes('sb~' + p.id)));   // 직접 이어 둔 다른 가정의 형제자매
/* 부모 카드를 잇는다(k: 'pa' 아버지 · 'ma' 어머니). 자녀 · 손주로 이어진 사람은 부모로 잇지 않는다({ bad }).
   alone이 아니면, 그분의 배우자가 같은 집에 있을 때 다른 쪽 부모로 함께 잇는다({ also, o }) */
/* 외손자 · 외손녀로 적힌 분에게 그 집의 아들(이나 며느리)을 부모로 이으면 가족사항과 어긋난다 — 이으려면 관계를 무엇으로 고쳐야 하는지(어긋나지 않으면 ''). 카드와 다듬기가 같은 검사를 쓴다(11차 발견 250) */
const kinLinkBad = (p, k, q) => (!/^외/.test(p.rel || '') || q.hid !== p.hid || !((isKid(q.rel) && (q.sex === '남' || kidSex(q.rel) === '남')) || q.rel === '며느리') ? '' : p.rel.replace(/^외/, ''));
/* 카드를 합친 뒤의 부모 칸을 미리 그려 보고 맞지 않으면 알린다(13차 발견 311 · 325) — 합치기(명단 · 다듬기 · 가져오기의 "다시 정하기") 모두 같은 검사를 쓴다.
   cycle: 합치는 카드끼리 윗대 · 아랫대(부모 칸을 따라 올라가면 서로 만난다) — 합치면 자기 자신의 부모 · 조상이 된다
   both:  한 사람의 아버지 칸과 어머니 칸이 같은 카드가 된다(남는 카드와, 지우는 카드를 부모로 이어 둔 다른 자녀 모두)
   fin: 합친 뒤 남는 카드의 부모 { pa, ma }(합치기 규칙대로 미리 정한 것) */
function mergeKinClash(keepId, goneIds, fin) {
  const gone = new Set(goneIds), m = id => (id && gone.has(id) ? keepId : id || ''), P = new Map(DB.people.map(p => [p.id, p])), nm = id => (P.get(id) || {}).name || '';
  const up0 = id => { const out = new Set(); let fr = [id]; while (fr.length) { const nx = []; fr.forEach(x => { const q = P.get(x); if (!q) return; [q.pa, q.ma].forEach(a => { if (a && !out.has(a)) { out.add(a); nx.push(a); } }); }); fr = nx; } return out; };
  const U = up0(keepId); for (const g of gone) { if (U.has(g)) return { kind: 'cycle', up: nm(g), down: nm(keepId) }; if (up0(g).has(keepId)) return { kind: 'cycle', up: nm(keepId), down: nm(g) }; }
  const par = id => { if (id === keepId) return [m(fin && fin.pa), m(fin && fin.ma)].filter(Boolean); const q = P.get(id); return q && !gone.has(id) ? [m(q.pa), m(q.ma)].filter(Boolean) : []; };
  { const seen = new Set(); let fr = par(keepId); while (fr.length) { const nx = []; for (const a of fr) { if (a === keepId) return { kind: 'cycle', up: nm(keepId), down: nm(keepId) }; if (!seen.has(a)) { seen.add(a); nx.push(...par(a)); } } fr = nx; } }
  const fp = m(fin && fin.pa), fm = m(fin && fin.ma); if (fp && fp === fm) return { kind: 'both', who: nm(keepId), par: nm(fp) };
  for (const q of DB.people) { if (gone.has(q.id) || q.id === keepId) continue; const a = m(q.pa), b = m(q.ma); if (a && a === b && (gone.has(q.pa) || gone.has(q.ma))) return { kind: 'both', who: q.name, par: nm(a) }; }
  return null;
}
const mergeKinMsg = c => (c.kind === 'cycle' ? `${c.up}은(는) ${c.down}의 윗대(부모 · 조부모)로 이어져 있어 한 사람으로 합칠 수 없습니다` : `합치면 ${c.who}의 아버지와 어머니가 같은 카드(${c.par})가 됩니다 — 이어 둔 부모 카드를 먼저 바로잡아 주세요`);
function linkParent(p, k, q, alone, src) {
  const G = kinGraph(), down = new Set([p.id]); let fr = [p.id]; while (fr.length) { const nx = []; fr.forEach(x => (G.kids.get(x) || []).forEach(c => { if (!down.has(c)) { down.add(c); nx.push(c); } })); fr = nx; }
  if (down.has(q.id)) return { bad: true };
  if (p[k === 'pa' ? 'ma' : 'pa'] === q.id) return { bad: true, same: true };   // 같은 카드를 아버지 · 어머니 양쪽에 잇지 않는다(12차 발견 291)
  { const mt = src ? null : G.P.get(G.mate.get(p.id)); if (mt && (mt.pa === q.id || mt.ma === q.id || (G.par.get(mt.id) || new Set()).has(q.id))) return { bad: true, mate: mt.name }; }   // 부부 두 분에게 같은 부모를 잇지 않는다(23차 발견 747)
  p[k] = q.id; p[k + 'By'] = src || ''; const o = k === 'pa' ? 'ma' : 'pa', sp = G.mate.get(q.id), also = !alone && !p[o] && sp && G.P.get(sp) && !down.has(sp) ? G.P.get(sp) : null; if (also) { p[o] = also.id; p[o + 'By'] = src || ''; }
  const h = IDX.house.get(p.hid); if (h) h.updated = nowISO(); KINC.key = '';
  return { also, o };
}
/* 이미 들어와 있는 "한 분의 카드 두 장": 부모 집의 아들 · 딸 카드(c)와 자기 가정의 세대주 · 배우자 카드(o) — 이름이 같고, 생년월일이 어긋나지 않고, 성별이 다르지 않다.
   strong: 생년월일이 일까지 같다. 사람이 "다른 사람"이라고 정한 짝(links의 'x' + 상대 id)은 다시 내지 않는다. 저절로 합치지 않는다 — 다듬기에서 한 가족씩 고른다 */
function kinDupes() {
  const nm = v => String(v || '').replace(/\s/g, ''), lead = q => q.rel === '세대주' || REL_SPOUSE.includes(q.rel), kid = q => isKid(q.rel), bOK = (x, y) => !x || !y || x.startsWith(y) || y.startsWith(x), by = new Map(), out = [];
  DB.people.forEach(q => { if (q.shadow || !q.name) return; const k = nm(q.name); if (!by.has(k)) by.set(k, []); by.get(k).push(q); });
  by.forEach(g => { if (g.length < 2) return; g.filter(kid).forEach(c => { const head = DB.people.find(o => o.hid === c.hid && o.rel === '세대주' && o !== c); if (!head) return;
    g.filter(o => o !== c && lead(o) && o.hid !== c.hid && bOK(o.birth, c.birth) && !(o.sex && c.sex && o.sex !== c.sex) && !(o.links || []).includes('x' + c.id) && !(c.links || []).includes('x' + o.id))
      .forEach(o => out.push({ c, o, head, strong: !!c.birth && c.birth.length === 10 && c.birth === o.birth })); }); });
  /* 같은 카드가 두 줄 이상에 나오면(옛집의 아들 한 장 ↔ 동명 세대주 둘, 또는 두 옛집의 아들 ↔ 세대주 한 장) 그 줄들에 표시한다 — "같은 사람"은 한 줄만 고를 수 있다(13차 발견 326) */
  const seen = new Map(); out.forEach(x => [x.c.id, x.o.id].forEach(id => seen.set(id, (seen.get(id) || 0) + 1))); out.forEach(x => { x.shared = (seen.get(x.c.id) > 1) || (seen.get(x.o.id) > 1); });
  return out.sort((a, b) => ko(a.head.name, b.head.name) || ko(a.c.name, b.c.name) || ko(cardTag(a.o), cardTag(b.o)));
}
/* 카드를 가르는 짧은 꼬리: 휴대폰 끝자리 · 번호 · 함께 사는 배우자(세대주) — 이름 · 생일 · 가정 이름이 같은 두 카드를 다듬기 목록에서 가리려고(13차 발견 326) */
const cardTag = q => { const t = String(q.phone || '').replace(/\D/g, '').slice(-4), mate = famOf(q.hid).find(o => o !== q && (q.rel === '세대주' ? REL_SPOUSE.includes(o.rel) : o.rel === '세대주')); return [t && `휴대폰 끝 ${t}`, q.no && `번호 ${q.no}`, mate && `${REL_SPOUSE.includes(mate.rel) ? '배우자' : '세대주'} ${mate.name}`].filter(Boolean).join(' · '); };
/* 다른 가정에 사는 가까운 가족(부모 · 자녀 · 형제자매 — 형제자매는 2026-12-23 교역자: 분가한 언니도): 카드의 가족사항 아래에 함께 보인다(2026-12-20 교역자 원칙 1 — "그 카드에는 직계 모든 가족을 보이세요").
   카드에 이어 둔 부모(pa · ma)와 그 반대쪽(나를 부모로 이어 둔 자녀)만 — "확인 필요"(부모의 배우자 등)는 넣지 않는다 */
function farKin(p) { return p && IDX.person.get(p.id) ? kinOf(p.id).filter(x => x.far && x.kind === 'blood' && ((x.chon === 1 && Math.abs(x.gen) === 1) || (x.chon === 2 && x.gen === 0)) && x.sure !== 'ask') : []; }
/* 한 가정에 같은 분이 두 줄로 적힌 것으로 보이는 짝(2026-12-20 교역자 원칙 3): 이름이 같다 — 띄어쓰기 · 호칭 · 이름 끝의 구분 글자(A · B · 1 · 2)는 빼고 견준다
   (동명이인을 가르려고 붙인 글자가 한쪽 줄에만 있는 경우). 생년월일 · 성별이 어긋나면 내지 않고, 사람이 "다른 사람"이라고 정한 짝(links 'x' + id)도 내지 않는다.
   a = 생년월일이 적힌 줄(같으면 적힌 것이 더 많은 줄 — 남길 줄로 권한다) · sure = 관계가 같거나 한쪽이 비어 있음(그렇지 않으면 근거가 약하다). 저절로 합치지 않는다 */
const lunOdd = (x, y) => !!x.birth && !!y.birth && !!x.lunar !== !!y.lunar;   // 두 생년월일의 음 · 양이 다르다 — 같은 분으로 미리 고르지 않는다(20차 발견 670 · 671)
function famTwins() {
  const base = q => nameKey(q).replace(/[A-Za-z0-9]+$/, ''), bOK = (x, y) => !x || !y || x.startsWith(y) || y.startsWith(x), cnt = p => Object.keys(p).filter(k => p[k] && !['id', 'hid', 'ord'].includes(k)).length, by = new Map(), out = [];
  DB.people.forEach(q => { if (q.shadow || !q.name || !base(q)) return; const k = q.hid + '|' + base(q); if (!by.has(k)) by.set(k, []); by.get(k).push(q); });
  const G = by.size ? kinGraph() : null, up = (c, a) => (G.par.get(c.id) || new Set()).has(a.id);
  by.forEach(g => { if (g.length < 2) return; const bl = q => String(q.birth || '').length; g.sort((x, y) => bl(y) - bl(x) || cnt(y) - cnt(x) || (x.id < y.id ? -1 : 1));   // 생년월일이 적힌 줄을 먼저(그 다음이 적힌 칸 수)
    /* 같은 이름이 세 줄 이상이어도 서로 맞는 짝을 모두 본다 — 첫 줄(아버지)과 맞지 않는다고 뒤의 두 줄(같은 아들이 두 번)을 놓치지 않게. 부모와 자녀로 이어진 두 줄은 내지 않는다. 한 줄은 한 짝에만(17차 발견 482) */
    const used = new Set(); for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) { const a = g[i], b = g[j]; if (used.has(a.id) || used.has(b.id)) continue;
      if (!bOK(a.birth, b.birth) || (a.sex && b.sex && a.sex !== b.sex) || (a.links || []).includes('x' + b.id) || (b.links || []).includes('x' + a.id) || up(a, b) || up(b, a)) continue;
      { const full = bl(a) === 10 && a.birth === b.birth && !!a.lunar === !!b.lunar, L = q => q.rel === '세대주' || REL_SPOUSE.includes(q.rel); if (!full && ((L(a) && L(b) && a.rel !== b.rel) || G.mate.get(a.id) === b.id)) continue;   /* 세대주와 배우자로 적힌 두 줄(부부)은 이름이 같아도 다른 분이기 쉽다 — 생년월일까지 같을 때만 낸다(18차 발견 547) */
        used.add(a.id); used.add(b.id); const wk = (a.links || []).includes('wk~' + b.id) || (b.links || []).includes('wk~' + a.id);   // 두 가정을 합칠 때 이름만 같아 남긴 두 줄: 근거가 늘 때까지 약한 후보(19차 발견 614)
        out.push({ a, b, sure: full || (!wk && !lunOdd(a, b) && !!(a.birth || b.birth) && (!a.rel || !b.rel || a.rel === b.rel)), full, wk: wk && !full }); } } });
  return out.sort((x, y) => ko(houseName(x.a.hid), houseName(y.a.hid)) || ko(x.a.name, y.a.name));
}
/* 부모 집을 떠나는 자녀(분가 · 다른 가정의 배우자로): 지금 가족 관계에서 부모로 보이는 분 — 세대주와, 친부모가 아니라는 표시(나이 · 이어 둔 다른 부모 · 기타의 "부: · 모:")가 없는 그 배우자 — 을
   부모 카드로 이어 둔다. 떠난 뒤에도 두 카드의 가족사항에 서로 보이게(2026-12-20 교역자 원칙 2). 명단을 가져올 때는 전처럼 세대주만 잇는다(keepParents — 9차 발견 155) */
function keepBoth(p, any) { if (!any && !isKid(p.rel)) return; const G = kinGraph(); (G.par.get(p.id) || new Set()).forEach(a => { const q = G.P.get(a); if (!q || q.hid !== p.hid || p.pa === a || p.ma === a) return; const k = q.sex === '남' ? 'pa' : q.sex === '여' ? 'ma' : ''; if (k && !p[k]) { p[k] = a; p[k + 'By'] = ''; } }); }   // 지금 가족 관계가 부모로 보는 분만 — "친부모인지 확인 필요"(st~)로 둔 분은 떠날 때도 확정하지 않는다(20차 발견 648)
/* 같은 식구가 두 가정에 적힌 경우(2026-12-20 교역자: 청년부에서 고치고 장년부에서 또 등록해 같은 부부가 두 가정으로 생김): 두 가정에 이름이 같은 분이 둘 이상 있다
   (생년월일 · 성별이 어긋나지 않고, 사람이 "다른 사람"이라 정한 짝이 아님). 남길 가정(keep) = 겹치는 분들이 세대주 · 배우자로 적힌 쪽(같으면 적힌 것이 많은 쪽).
   합칠 때는 겹치는 분의 카드만 남길 가정 쪽 카드로 한 장씩 합친다 — 다른 쪽 가정에 남는 식구(예: 아들 부부가 분가한 뒤의 부모)는 그대로 둔다. 저절로 합치지 않는다 */
function dupHouses() {
  const base = q => nameKey(q).replace(/[A-Za-z0-9]+$/, ''), bOK = (x, y) => !x || !y || x.startsWith(y) || y.startsWith(x), lead = q => q.rel === '세대주' || REL_SPOUSE.includes(q.rel), cnt = p => Object.keys(p).filter(k => p[k] && !['id', 'hid', 'ord'].includes(k)).length;
  const by = new Map(), pr = new Map(), out = [];
  DB.people.forEach(q => { if (q.shadow || !q.name || !base(q)) return; const k = base(q); if (!by.has(k)) by.set(k, []); by.get(k).push(q); });
  by.forEach(g => { for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) { const x = g[i], y = g[j];
    if (x.hid === y.hid || !bOK(x.birth, y.birth) || lunOdd(x, y) || (x.sex && y.sex && x.sex !== y.sex) || (x.links || []).includes('x' + y.id) || (y.links || []).includes('x' + x.id)) continue;
    const a = x.hid < y.hid ? [x, y] : [y, x], key = a[0].hid + '|' + a[1].hid; if (!pr.has(key)) pr.set(key, []); pr.get(key).push(a); } });
  pr.forEach(ps0 => { const u0 = new Set(), u1 = new Set();
    /* 한 사람에게 맞는 짝이 둘 이상이면(홍가상 · 홍가상B ↔ 홍가상B): 구분 글자까지 같은 이름 · 생년월일 · 휴대폰이 더 맞는 쪽을 먼저, 똑같이 맞으면 정하지 않는다(20차 발견 672) */
    const sc = ([x, y]) => (nameKey(x) === nameKey(y) ? 4 : 0) + (String(x.birth || '').length === 10 && x.birth === y.birth ? 2 : 0) + (x.phone && x.phone === y.phone ? 2 : 0) + ((x.rel || '') === (y.rel || '') ? 1 : 0), held = new Set(); [0, 1].forEach(k => ps0.forEach(p => { const L = ps0.filter(q => q[k] === p[k]).map(sc), m = Math.max(...L); if (L.filter(v => v === m).length > 1) held.add(p[k]); }));   // 가장 잘 맞는 짝이 둘이면 그분은 통째로 보류 — 덜 맞는 분과 대신 짝짓지 않는다(21차 발견 707)
    const ps = ps0.slice().sort((a, b) => sc(b) - sc(a)).filter(p => !held.has(p[0]) && !held.has(p[1]));
    const one = ps.filter(([x, y]) => { if (u0.has(x.id) || u1.has(y.id)) return false; u0.add(x.id); u1.add(y.id); return true; });   // 한 사람은 한 번만 짝짓는다
    if (one.length < 2) return;
    if (!one.some(([x, y]) => lead(x) || lead(y) || (String(x.birth || '').length === 10 && x.birth === y.birth))) return;   // 세대주 · 배우자가 겹치지도 않고 생년월일까지 같은 분도 없으면(이름만 같은 자녀들 — 사촌일 수 있다) 같은 식구로 내지 않는다(17차 발견 477)
    const L = s => one.filter(p => lead(p[s])).length, C = s => one.reduce((n, p) => n + cnt(p[s]), 0), ks = L(0) !== L(1) ? (L(0) > L(1) ? 0 : 1) : C(0) >= C(1) ? 0 : 1;
    /* 이름만 같은 짝(생년월일을 견줄 수 없음): 두 가정의 세대주 · 배우자가 겹칠 때만(같은 부모의 자녀) 함께 합친다. 부모가 다른 두 집의 이름만 같은 자녀는 그대로 둔다(18차 발견 548) */
    const sameDay = (x, y) => String(x.birth || '').length === 10 && x.birth === y.birth && !!x.lunar === !!y.lunar, strong = ([x, y]) => lead(x) || lead(y) || sameDay(x, y);   // 같은 생일 = 음 · 양까지 같음(19차 발견 616)
    /* 세대주는 같은데 두 집의 배우자가 서로 다른 분이면(이름이 다름) 자녀는 이름만으로 같은 분이라 하지 않는다(19차 발견 615) */
    const hx = one[0][0].hid, hy = one[0][1].hid, used2 = new Set(one.flat().map(q => q.id)), oth = h => DB.people.some(q => q.hid === h && !q.shadow && lead(q) && !used2.has(q.id)), anyLead = one.some(([x, y]) => lead(x) || lead(y)) && !(oth(hx) && oth(hy)), use = one.filter(p => strong(p) || anyLead), weak = one.filter(p => !use.includes(p));
    if (use.length) out.push({ keep: one[0][ks].hid, drop: one[0][1 - ks].hid, pairs: use.map(p => [p[ks].id, p[1 - ks].id]), weak: weak.map(p => [p[ks].id, p[1 - ks].id]) }); });
  return out;
}
/* 달력에 없는 날짜(2026-02-30) */
const badDate = v => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || '')); if (!m) return false; const t = new Date(+m[1], +m[2] - 1, +m[3]); return t.getFullYear() !== +m[1] || t.getMonth() !== +m[2] - 1 || t.getDate() !== +m[3]; };
