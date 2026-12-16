/* 교적부 처음 화면의 "월간 계획"에 구글 캘린더 일정을 내주는 작은 웹 앱 (Google Apps Script).
   이 코드는 캘린더를 볼 수 있는 사람의 구글 계정(script.google.com)에 붙여넣어 쓴다. 교적부 저장소에서 돌아가는 코드가 아니다.

   하는 일: 교적부가 "몇 월 며칠부터 며칠까지"라고 물으면, 아래 CALENDARS에 적은 캘린더에서 그 기간의 일정을 찾아
           날짜 · 시작 시각 · 제목만 돌려준다. 설명 · 장소 · 참석자는 내주지 않는다. 일정을 고치거나 지우지 않는다.

   주의: 배포한 웹 앱의 주소를 아는 사람은 로그인 없이 일정 제목을 읽을 수 있다. 주소는 교적부의 "설정 → 월간 계획"에만 적고,
        다른 곳(문자 · 게시판 · 공개 저장소)에 올리지 않는다. 그만 쓰려면 Apps Script의 "배포 관리"에서 배포를 보관(삭제)하면 주소가 죽는다. */

// 보여 줄 캘린더 이름 — 구글 캘린더 왼쪽 "내 캘린더 / 다른 캘린더"에 보이는 이름 그대로. 여러 개면 ['이름1', '이름2']
const CALENDARS = ['중앙성서교회'];

function doGet(e) {
  const p = (e && e.parameter) || {};
  const isDay = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
  if (!isDay(p.from) || !isDay(p.to)) return out({ ok: false, error: 'from, to 날짜가 필요합니다' });

  const tz = 'Asia/Seoul', DAY = 24 * 3600 * 1000;
  const from = Utilities.parseDate(p.from + ' 00:00', tz, 'yyyy-MM-dd HH:mm');
  const to = new Date(Utilities.parseDate(p.to + ' 00:00', tz, 'yyyy-MM-dd HH:mm').getTime() + DAY);   // to 날짜의 끝까지
  if (to <= from || to - from > 70 * DAY) return out({ ok: false, error: '기간이 맞지 않습니다' });

  const stz = Session.getScriptTimeZone();
  const fmt = (d, zone, f) => Utilities.formatDate(d, zone, f);
  const events = [], missing = [];

  CALENDARS.forEach(function (name) {
    const cals = CalendarApp.getCalendarsByName(name);
    if (!cals.length) { missing.push(name); return; }
    cals.forEach(function (cal) {
      cal.getEvents(from, to).forEach(function (ev) {
        if (ev.isAllDayEvent()) {
          // 종일 일정: 끝 날짜는 "마지막 날의 다음 날 0시"로 오므로 반나절을 빼서 마지막 날을 얻는다
          const last = new Date(ev.getAllDayEndDate().getTime() - DAY / 2);
          events.push({ d: fmt(ev.getAllDayStartDate(), stz, 'yyyy-MM-dd'), e: fmt(last, stz, 'yyyy-MM-dd'), t: '', title: ev.getTitle(), c: name });
        } else {
          const s = ev.getStartTime();
          const last = new Date(Math.max(s.getTime(), ev.getEndTime().getTime() - 1));   // 자정에 끝나는 일정은 그 전날까지
          events.push({ d: fmt(s, tz, 'yyyy-MM-dd'), e: fmt(last, tz, 'yyyy-MM-dd'), t: fmt(s, tz, 'HH:mm'), title: ev.getTitle(), c: name });
        }
      });
    });
  });
  return out({ ok: true, events: events, missing: missing });
}

function out(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
