/* calendar-bridge.gs(구글 Apps Script에 붙여넣는 코드)를 구글 없이 돌려 본다 — 지어낸 캘린더와 흉내 낸 도구로.
   쓰는 법: node tests/bridge_check.js  → 결과를 JSON으로 적는다(tests/regress.py가 읽는다). 실제 구글 계정 · 캘린더에는 닿지 않는다. */
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'calendar-bridge.gs'), 'utf8'), asked = [];
const mk = (code, cals) => {   // 구글의 캘린더 · 날짜 도구 흉내(서울 시각으로만 계산)
  const fmt = (d, z, f) => { const k = new Date(d.getTime() + 9 * 3600000).toISOString(); return f === 'HH:mm' ? k.slice(11, 16) : k.slice(0, 10); };
  const Utilities = { parseDate: s => new Date(s.replace(' ', 'T') + ':00+09:00'), formatDate: fmt }, Session = { getScriptTimeZone: () => 'Asia/Seoul' };
  const ContentService = { MimeType: { JSON: 'json' }, createTextOutput: t => ({ setMimeType: () => JSON.parse(t) }) };
  const CalendarApp = { getCalendarsByName: n => { asked.push(n); return cals[n] ? [{ getEvents: (a, b) => cals[n].filter(e => e.s < b && e.e > a).map(e => ({ isAllDayEvent: () => !!e.all, getAllDayStartDate: () => e.s, getAllDayEndDate: () => e.e, getStartTime: () => e.s, getEndTime: () => e.e, getTitle: () => e.title })) }] : []; } };
  return new Function('Utilities', 'Session', 'ContentService', 'CalendarApp', code + '; return doGet;')(Utilities, Session, ContentService, CalendarApp);
};
const T = s => new Date(s + '+09:00');
const cals = { '중앙성서교회': [{ s: T('2027-01-10T11:00:00'), e: T('2027-01-10T12:00:00'), title: '장년부 가상 일정' }],
  '중앙성서교회 교육부': [{ s: T('2027-01-14T00:00:00'), e: T('2027-01-17T00:00:00'), all: true, title: '교육부 가상 사흘' }, { s: T('2027-01-10T09:00:00'), e: T('2027-01-10T10:00:00'), title: '교육부 가상 모임' }] };
const q = { from: '2027-01-01', to: '2027-01-31' }, run = (code, c, p) => { asked.length = 0; const r = mk(code, c)({ parameter: Object.assign({}, q, p) }); return [r, asked.slice()]; };
const noEdu = src.replace(/const EDU_CALENDARS = \[[^\]]*\]/, 'const EDU_CALENDARS = []');
process.stdout.write(JSON.stringify({ main: run(src, cals, {}), edu: run(src, cals, { cal: 'edu' }), other: run(src, cals, { cal: '중앙성서교회 교육부' }), none: run(noEdu, cals, { cal: 'edu' }),
  hidden: run(src, { '중앙성서교회': cals['중앙성서교회'] }, { cal: 'edu' }), changed: noEdu !== src }));
