/* calendar-bridge.gs(구글 Apps Script에 붙여넣는 코드)를 구글 없이 돌려 본다 — 지어낸 캘린더와 흉내 낸 도구로.
   쓰는 법: node tests/bridge_check.js  → 결과를 JSON으로 적는다(tests/regress.py가 읽는다). 실제 구글 계정 · 캘린더에는 닿지 않는다. */
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'calendar-bridge.gs'), 'utf8'), asked = [];
const mk = (code, cals) => {   // 구글의 캘린더 · 날짜 도구 흉내(서울 시각으로만 계산)
  const fmt = (d, z, f) => { const k = new Date(d.getTime() + 9 * 3600000).toISOString(); return f === 'HH:mm' ? k.slice(11, 16) : k.slice(0, 10); };
  const Utilities = { parseDate: s => new Date(s.replace(' ', 'T') + ':00+09:00'), formatDate: fmt }, Session = { getScriptTimeZone: () => 'Asia/Seoul' };
  const ContentService = { MimeType: { JSON: 'json' }, createTextOutput: t => ({ setMimeType: () => JSON.parse(t) }) };
  const one = (list, name, id) => ({ getName: () => name, getId: () => id, getEvents: (a, b) => list.filter(e => e.s < b && e.e > a).map(e => ({ isAllDayEvent: () => !!e.all, getAllDayStartDate: () => e.s, getAllDayEndDate: () => e.e, getStartTime: () => e.s, getEndTime: () => e.e, getTitle: () => e.title })) });
  /* cals[이름]: 일정 목록 하나, 또는 { twins: [목록, 목록] }(같은 이름의 캘린더가 둘). ids[캘린더 ID]: { name, list } */
  /* cals[이름]이 { list, id }이면 그 캘린더의 ID가 id다(이름으로도 ID로도 같은 캘린더를 찾게 할 때) */
  const CalendarApp = { getCalendarsByName: n => { asked.push(n); const c = cals[n]; return !c ? [] : c.twins ? c.twins.map((l, i) => one(l, n, 'n:' + n + ':' + i)) : [one(c.list || c, n, c.id || 'n:' + n)]; }, getCalendarById: id => { asked.push('id'); const c = (cals.ids || {})[id]; return c ? one(c.list, c.name, id) : null; } };
  return new Function('Utilities', 'Session', 'ContentService', 'CalendarApp', code + '; return doGet;')(Utilities, Session, ContentService, CalendarApp);
};
const T = s => new Date(s + '+09:00');
const cals = { '중앙성서교회': [{ s: T('2027-01-10T11:00:00'), e: T('2027-01-10T12:00:00'), title: '장년부 가상 일정' }],
  '중앙성서교회 교육부': [{ s: T('2027-01-14T00:00:00'), e: T('2027-01-17T00:00:00'), all: true, title: '교육부 가상 사흘' }, { s: T('2027-01-10T09:00:00'), e: T('2027-01-10T10:00:00'), title: '교육부 가상 모임' }] };
const q = { from: '2027-01-01', to: '2027-01-31' }, run = (code, c, p) => { asked.length = 0; const r = mk(code, c)({ parameter: Object.assign({}, q, p) }); return [r, asked.slice()]; };
const noEdu = src.replace(/const EDU_CALENDARS = \[[^\]]*\]/, 'const EDU_CALENDARS = []');
/* 9차 발견 176: 같은 이름의 캘린더가 둘이면 섞지 않고 멈춘다 / 이름 대신 캘린더 ID로 적을 수 있다(ID는 답에 넣지 않는다) */
const twins = Object.assign({}, cals, { '중앙성서교회': { twins: [cals['중앙성서교회'], [{ s: T('2027-01-11T10:00:00'), e: T('2027-01-11T11:00:00'), title: '다른 캘린더의 가상 일정' }]] } });
const ID = 'fake0123456789@group.calendar.google.com', byId = src.replace(/const CALENDARS = \[[^\]]*\]/, `const CALENDARS = ['${ID}']`), idCals = { ids: { [ID]: { name: '가상 ID 캘린더', list: cals['중앙성서교회'] } } };
const idRun = run(byId, idCals, {}), idGone = run(byId, {}, {});
/* 10차 발견 223: 캘린더의 표시 이름이 ID와 같아도 답 어디에도 ID가 실리지 않는다(휴일 캘린더인지는 h로 넘긴다) / 224: 한 캘린더를 이름과 ID로 함께 적어도 일정은 한 번만 */
const sameName = run(byId, { ids: { [ID]: { name: ID, list: cals['중앙성서교회'] } } }, {}), holId = run(byId, { ids: { [ID]: { name: '대한민국의 휴일', list: cals['중앙성서교회'] } } }, {});
const both = src.replace(/const CALENDARS = \[[^\]]*\]/, `const CALENDARS = ['중앙성서교회', '${ID}']`), bothRun = run(both, { '중앙성서교회': { list: cals['중앙성서교회'], id: ID }, ids: { [ID]: { name: '중앙성서교회', list: cals['중앙성서교회'] } } }, {});
process.stdout.write(JSON.stringify({ dup: run(src, twins, {}), byId: idRun, idLeak: JSON.stringify([idRun, idGone]).includes(ID), idGone, sameLeak: JSON.stringify(sameName).includes(ID), sameName, holId, bothRun, bothLeak: JSON.stringify(bothRun).includes(ID), main: run(src, cals, {}), edu: run(src, cals, { cal: 'edu' }), other: run(src, cals, { cal: '중앙성서교회 교육부' }), none: run(noEdu, cals, { cal: 'edu' }),
  hidden: run(src, { '중앙성서교회': cals['중앙성서교회'] }, { cal: 'edu' }), changed: noEdu !== src }));
