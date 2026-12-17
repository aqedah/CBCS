/* 교적부 처음 화면의 "월간 계획"에 구글 캘린더 일정을 내주는 작은 웹 앱 (Google Apps Script).
   이 코드는 캘린더를 볼 수 있는 사람의 구글 계정(script.google.com)에 붙여넣어 쓴다. 교적부 저장소에서 돌아가는 코드가 아니다.

   하는 일: 교적부가 "몇 월 며칠부터 며칠까지"라고 물으면, 아래에 적어 둔 캘린더에서 그 기간의 일정을 찾아
           날짜 · 시작 시각 · 제목만 돌려준다. 설명 · 장소 · 참석자는 내주지 않는다. 일정을 고치거나 지우지 않는다.

   캘린더는 두 묶음이다 — 장년부 화면에는 CALENDARS, 교육부 화면과 교육부서 계정에는 EDU_CALENDARS.
     · 교적부는 "장년부 것"(아무 표시 없음) 또는 "교육부 것"(cal=edu)이라고만 묻는다. 캘린더 이름은 밖에서 정할 수 없다 — 여기 적은 것만 내준다.
     · 답에는 어느 묶음인지 적는다(cal: 'main' · 'edu'). 교적부는 물은 쪽의 답일 때만 쓴다.
     · 이 구글 계정으로 내주지 않을 쪽은 [] 로 비워 둔다(예: 교육부 캘린더만 내주는 웹 앱이면 CALENDARS = []).
     · 같은 이름의 캘린더가 이 계정에 둘 이상 보이면 일정을 섞지 않고 멈춘다(error: 'dup'). 그때는 이름을 서로 다르게 바꾸거나,
       이름 대신 캘린더 ID(구글 캘린더 → 설정 → 캘린더 통합의 "캘린더 ID", …@group.calendar.google.com)를 적는다. ID는 답에 넣지 않는다.

   주의: 배포한 웹 앱의 주소를 아는 사람은 로그인 없이 일정 제목을 읽을 수 있다. 주소는 교적부의 "설정 → 월간 계획"에만 적고,
        다른 곳(문자 · 게시판 · 공개 저장소)에 올리지 않는다. 그만 쓰려면 Apps Script의 "배포 관리"에서 배포를 보관(삭제)하면 주소가 죽는다. */

// 캘린더 이름 — 구글 캘린더 왼쪽 "내 캘린더 / 다른 캘린더"에 보이는 이름 그대로(또는 캘린더 ID). 여러 개면 ['이름1', '이름2'], 내주지 않으면 []
const CALENDARS = ['중앙성서교회'];              // 장년부 화면
const EDU_CALENDARS = ['중앙성서교회 교육부'];   // 교육부 화면 · 교육부서 계정

function doGet(e) {
  const p = (e && e.parameter) || {};
  // 어느 묶음을 물었는가: cal=edu 이면 교육부, 없으면(예전 화면 포함) 장년부. 그 밖의 값은 받지 않는다
  const set = p.cal === 'edu' ? 'edu' : (p.cal == null || p.cal === '' || p.cal === 'main') ? 'main' : '';
  if (!set) return out({ ok: false, error: 'cal' });
  const names = set === 'edu' ? EDU_CALENDARS : CALENDARS;

  const isDay = s => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
  if (!isDay(p.from) || !isDay(p.to)) return out({ ok: false, error: 'from, to 날짜가 필요합니다', cal: set });
  if (!names.length) return out({ ok: false, error: 'none', cal: set });   // 이 웹 앱은 그 묶음을 내주지 않는다

  const tz = 'Asia/Seoul', DAY = 24 * 3600 * 1000;
  const from = Utilities.parseDate(p.from + ' 00:00', tz, 'yyyy-MM-dd HH:mm');
  const to = new Date(Utilities.parseDate(p.to + ' 00:00', tz, 'yyyy-MM-dd HH:mm').getTime() + DAY);   // to 날짜의 끝까지
  if (to <= from || to - from > 70 * DAY) return out({ ok: false, error: '기간이 맞지 않습니다', cal: set });

  const stz = Session.getScriptTimeZone();
  const fmt = (d, zone, f) => Utilities.formatDate(d, zone, f);
  const events = [], missing = [], dup = [], twice = [], seen = {};

  names.forEach(function (entry, i) {
    const byId = String(entry).indexOf('@') > 0;                       // 캘린더 ID로 적은 것
    const shown = byId ? (i + 1) + '번째 캘린더(ID)' : String(entry);    // 답 · 안내에 쓰는 이름(ID는 내보내지 않는다)
    let cals = [];
    if (byId) { const one = CalendarApp.getCalendarById(String(entry)); if (one) cals = [one]; } else cals = CalendarApp.getCalendarsByName(String(entry));
    if (!cals.length) { missing.push(shown); return; }   // 이 계정에서 그 캘린더가 보이지 않는다(공유되지 않았거나 이름이 다름)
    if (cals.length > 1) { dup.push(shown); return; }    // 같은 이름의 캘린더가 둘 이상 — 어느 것인지 알 수 없으므로 읽지 않는다
    // 한 캘린더를 이름으로도 ID로도 적었으면 한 번만 읽는다(같은 일정이 두 번 나오지 않게). 어느 줄이 겹쳤는지는 알린다
    const cid = String(cals[0].getId() || ''); if (cid && seen[cid]) { twice.push(shown); return; } if (cid) seen[cid] = 1;
    // ID로 적은 캘린더의 표시 이름이 ID와 같거나 주소 꼴이면 이름 대신 순번을 쓴다 — 답에 ID가 실리지 않게
    const real = String(cals[0].getName() || ''), name = byId ? (real && real.indexOf('@') < 0 && real !== String(entry) ? real : shown) : shown;
    const hol = /휴일|holiday/i.test(real) ? 1 : 0;   // 휴일 캘린더인지는 이름 대신 표시로 넘긴다
    cals.forEach(function (cal) {
      cal.getEvents(from, to).forEach(function (ev) {
        if (ev.isAllDayEvent()) {
          // 종일 일정: 끝 날짜는 "마지막 날의 다음 날 0시"로 오므로 반나절을 빼서 마지막 날을 얻는다
          const last = new Date(ev.getAllDayEndDate().getTime() - DAY / 2);
          events.push({ d: fmt(ev.getAllDayStartDate(), stz, 'yyyy-MM-dd'), e: fmt(last, stz, 'yyyy-MM-dd'), t: '', title: ev.getTitle(), c: name, h: hol });
        } else {
          const s = ev.getStartTime();
          const last = new Date(Math.max(s.getTime(), ev.getEndTime().getTime() - 1));   // 자정에 끝나는 일정은 그 전날까지
          events.push({ d: fmt(s, tz, 'yyyy-MM-dd'), e: fmt(last, tz, 'yyyy-MM-dd'), t: fmt(s, tz, 'HH:mm'), title: ev.getTitle(), c: name, h: hol });
        }
      });
    });
  });
  if (dup.length) return out({ ok: false, error: 'dup', dup: dup, cal: set });   // 섞인 일정을 내주지 않는다
  return out({ ok: true, cal: set, events: events, missing: missing, twice: twice });
}

function out(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
