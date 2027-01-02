#!/usr/bin/env python3
"""중앙성서교회 교적부 회귀 시험 — 브라우저를 띄워 실제로 눌러 본다.

    python -m http.server 8765 &          # 저장소 맨 위에서
    python tests/regress.py http://localhost:8765

1부  체험 모드(?demo=1, 가상 자료): 카드 적기 · 중복 알림 · 가정 정리 · 명단 · 현황 · 백업 · 가져오기
2부  로그인 + 서버 저장: 진짜 Firebase 대신 tests/fake/ 의 흉내를 끼워, 로그인 · 저장 · 다른 사람이 고친 것 받기 · 거절을 본다.
     (실제 서버에는 닿지 않는다. 이름 · 주소 · 전화는 모두 지어낸 것이다.)

환경 변수(없어도 됨)
    CBCS_TODAY   시험의 오늘(기본 2026-12-30, real = 진짜 오늘)
    CBCS_CHROME  쓸 크롬 실행 파일.  없으면 playwright가 깐 chromium
"""
import base64, datetime, json, os, pathlib, struct, sys, tempfile, zlib
import re as RX
from playwright.sync_api import sync_playwright

# 시험의 오늘: 2026-12-30으로 세운다(시각은 흐른다). "2026년 12월에 2027년을 준비하는" 시험이 많아, 진짜 날짜로 하면 해가 바뀔 때 어긋난다(2027-01-02). CBCS_TODAY=real 이면 진짜 오늘, 날짜를 주면 그날
def day_off():
    v = os.environ.get('CBCS_TODAY', '2026-12-30')
    return 0 if v == 'real' else (datetime.date.fromisoformat(v) - datetime.date.today()).days


OFF = day_off()


def NOW():
    return datetime.datetime.now() + datetime.timedelta(days=OFF)


def TODAY():
    return NOW().date()


def fix_today(browser):   # 여는 창마다 시계를 그만큼 옮긴다. 시계를 따로 세우는 시험(clock.set_fixed_time)은 그것이 이긴다
    new = browser.new_context
    js = "if (!window.__pwClock) { const D = Date, o = %d * 864e5; window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + o); } static now() { return D.now() + o; } }; }" % OFF

    def ctx(**k):
        c = new(**k)
        if OFF:
            c.add_init_script(js)
        return c
    browser.new_context = ctx


YY = str(TODAY().year)[2:]   # 카드 번호는 "등록연도-등록번호"(26-1)
NY = str(TODAY().year + 1)[2:]   # 내년(12월에 미리 적는 날짜 · 번호)

BASE = (sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8765').rstrip('/')
HERE = pathlib.Path(__file__).resolve().parent
TMP = pathlib.Path(tempfile.mkdtemp(prefix='cbcs-test-'))
FAILS, COUNT, ERRORS = [], [0], []


def ok(name, cond, detail=''):
    COUNT[0] += 1
    if not cond:
        FAILS.append(name)
        print(f'  ✗ {name}  {detail}')


def section(t):
    print(f'— {t}')


def png(w, h, g=140):
    """시험용 그림 파일(색이 서서히 바뀌는 사각형)."""
    raw = b''.join(b'\x00' + b''.join(bytes((x * 255 // w, g, y * 255 // h)) for x in range(w)) for y in range(h))
    chunk = lambda k, d: struct.pack('>I', len(d)) + k + d + struct.pack('>I', zlib.crc32(k + d) & 0xffffffff)
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw)) + chunk(b'IEND', b'')


OLD_HEAD = ['그룹', '그룹직책', '이름', '성별', '생년', '월', '일', '양/음', '나이', '교회직분', '신앙세대주', '세대주와의관계', '전화번호', '이메일', '핸드폰', '지번 주소', '우편번호', '신급', '집례일', '인도자',
            '최근심방일', '가족관계(나이,전체)', '배우자', '배우자연락처', '배우자직분', '배우자 교인구분', '부(연락처)', '모(연락처)', '최근연간메모', '특이사항', '최초입력일', '최종수정일']


def old_rows(a):
    """교회가 예전에 쓰던 교적 엑셀의 칸 이름 그대로. a = 이름 앞 글자(겹치지 않게)."""
    R = lambda **k: [k.get(h, '') for h in OLD_HEAD]
    return [
        R(**{'그룹': '3구역', '그룹직책': '구역장', '이름': a + '하나', '성별': '남', '생년': '1960', '월': '3', '일': '5', '양/음': '양', '나이': '66', '교회직분': '장로', '신앙세대주': a + '하나', '세대주와의관계': '본인',
             '전화번호': '200001111', '이메일': 'a@example.com', '핸드폰': '1000001234', '지번 주소': '가상시 엑셀구 엑셀로 10', '우편번호': '12345', '신급': '세례', '집례일': '1980-04-06', '인도자': '김인도',
             '최근심방일': '2021-05-06', '가족관계(나이,전체)': '처(64) 자(30)', '배우자': a + '두리', '배우자연락처': '01000002222', '배우자직분': '권사', '배우자 교인구분': '교인', '최근연간메모': '메모A', '특이사항': '특이A',
             '최초입력일': '2015-01-02', '최종수정일': '2021-06-07'}),
        R(**{'그룹': '3구역', '이름': a + '두리', '성별': '여', '생년': '1962', '월': '7', '일': '8', '양/음': '음', '교회직분': '권사', '신앙세대주': a + '하나', '세대주와의관계': '처', '핸드폰': '01000002222',
             '지번 주소': '가상시 엑셀구 엑셀로 10', '신급': '세례'}),
        R(**{'그룹': '청년1부', '그룹직책': '회장', '이름': a + '세나', '성별': '여', '생년': '1996', '월': '1', '일': '2', '양/음': '양', '교회직분': '성도', '신앙세대주': a + '하나', '세대주와의관계': '자', '핸드폰': '01000003333',
             '부(연락처)': a + '하나 010-0000-1122', '모(연락처)': a + '두리'}),
        R(**{'그룹': '5구역', '이름': a + '네모', '성별': '남', '생년': '1975', '교회직분': '집사', '신앙세대주': a + '네모', '세대주와의관계': '본인', '핸드폰': '01000004444', '지번 주소': '가상시 엑셀구 다른로 3', '신급': '학습',
             '배우자': a + '배우', '배우자연락처': '01000005555', '배우자 교인구분': '비교인'}),
        R(**{'그룹': '중고등부', '이름': a + '다섯', '성별': '남', '생년': '2010', '월': '4', '일': '4', '지번 주소': '가상시 엑셀구 학생로 9', '부(연락처)': a + '아빠 01000006666', '모(연락처)': '010-0000-7777'}),
    ]


def cbcs_load(ev, path):
    """예전 CBCS 백업 파일 읽기 — 화면의 칸은 2026-12-18에 뺐다. 같은 함수(legacyFromFile · buildCBCS)와 미리 보기로 가져오기 엔진의 교육부 명단 방식을 본다."""
    ev("""(t) => { let el = document.querySelector('#pv-cbcs'); if (!el) { el = document.createElement('div'); el.id = 'pv-cbcs'; document.body.appendChild(el); }   // 자료 화면을 다시 그려도 남게
      const bd = buildCBCS(legacyFromFile(JSON.parse(t))); bd.ok = () => true; previewBundle('#pv-cbcs', bd); }""", pathlib.Path(path).read_text(encoding='utf-8'))


def run(pw):
    kw = {'args': ['--no-sandbox']}
    if os.environ.get('CBCS_CHROME'):
        kw['executable_path'] = os.environ['CBCS_CHROME']
    kw['ignore_default_args'] = ['--hide-scrollbars']   # 스크롤 막대를 실제 창처럼 보이게(막대가 생길 때 너비가 달라지는지 본다)
    browser = pw.chromium.launch(**kw)
    fix_today(browser)

    def new_ctx():
        ctx = browser.new_context(viewport={'width': 1440, 'height': 900}, accept_downloads=True)
        ctx.add_init_script('window.print = () => { window.__printed = (window.__printed || 0) + 1; };')
        ctx.add_init_script("try { if (!localStorage.getItem('cbcs-xls')) localStorage.setItem('cbcs-xls', 'all'); } catch (e) {}")   # 엑셀 시험은 모든 칸을 가져오는 쪽으로(기본은 "오래된 명단" — 따로 시험한다)
        ctx.add_init_script("try { if (!localStorage.getItem('cbcs-att-mode')) localStorage.setItem('cbcs-att-mode', 'month'); } catch (e) {}")   # 출석부 시험은 한 달 보기로(기본은 주별 적기 — 따로 시험한다)
        ctx.route('**/fonts.googleapis.com/**', lambda r: r.fulfill(body='', content_type='text/css'))
        ctx.route('**/fonts.gstatic.com/**', lambda r: r.abort())
        return ctx

    def watch(page):
        page.on('pageerror', lambda e: ERRORS.append('pageerror: ' + str(e)))
        page.on('console', lambda m: ERRORS.append('console: ' + m.text) if m.type == 'error' and 'fonts.' not in m.text and 'ERR_FAILED' not in m.text else None)

    # ══════════════ 1부: 체험 모드 ══════════════
    ctx = new_ctx()
    WALL = lambda v, k=None: ev("([v, g]) => { ACT['b-wk-all']({ dataset: g == null ? { v } : { v, g } }); }", [v, k])   # 주별 적기: 빈 칸 모두 · 한 반만
    WB = lambda pid, v: ev("([pid, v]) => { ACT['b-wk']({ dataset: { pid, v } }); }", [pid, v])   # 주별 적기: 한 분을 그 표시로(같은 표시를 다시 누르면 빈칸)
    page = ctx.new_page()
    watch(page)
    ev = page.evaluate
    page.goto(BASE + '/?demo=1')
    page.wait_for_selector('#app:not([hidden])')

    def toast(text):
        try:
            page.wait_for_function("t => { const e = document.querySelector('#toast'); return e.className.includes('show') && e.textContent.includes(t); }", arg=text, timeout=5000)
            ev("document.querySelector('#toast').className = ''")   # 본 알림은 지워서 다음 확인을 통과시키지 못하게
            return True
        except Exception:
            return False

    def go_data():   # ☰의 전도회 · 불러오기 · 정리 · 백업을 한 화면에 모아 연다(시험에서만). 화면마다 여는 길은 '메뉴의 화면들' 구역에서 본다
        ev("go('data')"); page.wait_for_selector('.di[data-k="wipe"]')
        for i in range(page.locator('#main .di-more:not([open])').count()): page.locator('#main .di-more:not([open]) > summary').first.click()   # 접어 둔 설명 · 붙여넣기 칸을 편다
    def modal(label):
        page.locator('#modal').get_by_role('button', name=label, exact=True).click()

    def modal_title():
        return page.locator('#modal h2').inner_text() if page.locator('#modal h2').count() else ''

    def own(k):
        return f'#pane-card [data-b="p|{ev("S.mid")}|{k}"]'

    def fkey():
        return ev("(document.activeElement.dataset.b || '').split('|').pop()")

    def setv(sel, v):   # 칸에 적고 다른 칸으로 나가기(change까지)
        page.fill(sel, v)
        page.dispatch_event(sel, 'change')

    def counts():
        return ev("({h: DB.houses.length, p: DB.people.length, a: DB.people.filter(p => p.status === '재적').length, v: DB.visits.length})")

    top_all = lambda: ev("(() => { const a = DB.people.filter(p => p.status === '재적'); return `재적 ${a.length}명 · ${new Set(a.map(p => p.hid)).size}가정`; })()")   # 교적부 전체(화면의 위쪽 숫자는 전체 계정에게는 지금 보는 쪽만)
    side_now = lambda: ev("(() => { const a = DB.people.filter(p => p.status === '재적' && sideOf(p) === S.side); return [sideName(S.side), a.length, new Set(a.map(p => p.hid)).size]; })()")

    def new_card():
        page.click('#main [data-act="new-card"]')
        page.wait_for_selector('.card.edit')

    def save(expect='저장했습니다.'):
        page.keyboard.press('Control+s')
        return toast(expect)

    def menu(text):
        page.click('[data-act="card-menu"]')
        page.locator('#pop-menu button', has_text=text).click()

    def open_person(pid):
        ev("id => { const p = IDX.person.get(id); return openHouse(p.hid, p.id); }", pid)
        page.wait_for_selector('.card.ro')

    section('시작 · 찾기')
    c0 = counts()
    ok('체험 자료가 들어 있다', c0['h'] > 50 and c0['p'] > 120, c0)
    ok('이름은 "중앙성서교회 교적부"(창 제목) · 위쪽 줄에는 "중앙성서교회"만', page.title() == '중앙성서교회 교적부' and page.inner_text('.brand').split() == ['중앙성서교회'], page.title())
    al = ev("(() => { const R = q => document.querySelector(q).getBoundingClientRect(); return [R('.brandlogo').left, R('#q').left, R('#side').right, R('.list-top .seg').right, R('#side').height, R('.list-top .seg').height]; })()")
    ok('위쪽 줄: 로고는 찾기 칸의 왼쪽 끝, 장년부 | 교육부는 "가정 | 사람"의 오른쪽 끝과 같은 줄 · 같은 높이', abs(al[0] - al[1]) < 0.6 and abs(al[2] - al[3]) < 0.6 and abs(al[4] - al[5]) < 0.6, al)
    ok('체험판 띠가 보이고 로그아웃 단추는 숨는다', page.is_visible('#demo-bar') and not page.is_visible('#logout'))
    live = lambda: ev("new Set(DB.people.filter(p => p.status === '재적').map(p => p.hid)).size")   # 재적 교인이 있는 가정
    ok('위쪽에 지금 보는 쪽의 재적 · 가정 수가 보인다(재적 교인이 있는 가정)', page.inner_text('#top-info') == '%s 재적 %d명 · %d가정' % tuple(side_now()) and top_all() == f"재적 {c0['a']}명 · {live()}가정", page.inner_text('#top-info'))
    ok('교적 카드 첫 화면의 큰 숫자도 같은 기준', page.locator('.empty-card .nums b').all_inner_texts() == [str(x) for x in side_now()[1:]], page.locator('.empty-card .nums b').all_inner_texts())
    someone = ev("(() => { const p = DB.people.find(p => p.status === '재적' && p.rel === '세대주' && p.phone); return {id: p.id, name: p.name, tail: p.phone.slice(-4), cho: chosung(p.name), no: p.no}; })()")
    page.fill('#q', someone['name'])
    ok('이름으로 찾는다', someone['name'] in page.inner_text('#list-body'))
    page.fill('#q', someone['cho'])
    ok('초성으로 찾는다', someone['name'] in page.inner_text('#list-body'))
    page.fill('#q', someone['tail'])
    ok('전화 뒷자리로 찾는다', someone['name'] in page.inner_text('#list-body'))
    page.fill('#q', '없는이름없는이름')
    ok('없으면 없다고 알려 준다', '찾는 사람이 없습니다' in page.inner_text('#list-body'))
    page.fill('#q', someone['name'])
    page.click('#list-body .li')
    page.wait_for_selector('.card.ro')
    ok('누르면 카드가 열린다(읽기만)', page.inner_text('#card-title') == someone['name'] and ev("document.querySelector('.card [data-b$=\"|name\"]').readOnly"))
    ok('종이 카드의 칸이 순서대로 있다', ev("[...document.querySelectorAll('.paper .kl')].map(s => s.textContent).join(',')")
       == '이름,성별,생년월일,휴대폰,신급,직분,전화(집),전도회,주소,교육내용,직장,취미,인도자,가족사항')
    ok('표 위의 줄: 번호 · 작성일(왼쪽), 목장 · 셀(오른쪽)', ev("[...document.querySelectorAll('.khead .mf > span')].map(s => s.textContent).join(',')") == '번호,작성일,목장,셀'
       and ev("(() => { const x = s => document.querySelector(s).getBoundingClientRect(), t = x('.k-title'); return x('.mf.made').right < t.left && x('.mf.u1').left > t.right; })()"))
    ok('칸 안의 작은 이름표는 없다(한문 칸은 2026-12-22에 뺐다)', page.locator('.paper .sub > i').count() == 0 and page.locator('.paper [data-b$="|hanja"]').count() == 0)
    LINES = """(() => { const R = {}, near = (a, b) => Math.abs(a - b) <= 1.5; document.querySelectorAll('.paper .kl').forEach(e => { R[e.textContent] = e.getBoundingClientRect(); });
        const r = s => document.querySelector(s).getBoundingClientRect(), ph = r('#k-photo'), form = r('.kform'), fam = r('.kfam'), tw = document.querySelector('.kfam .tw');
        const mf = [...document.querySelectorAll('.khead .mf')].map(e => e.getBoundingClientRect()), inForm = e => { const b = e.getBoundingClientRect(); return b.left >= form.left - 1 && b.right <= form.right + 1 && b.top >= form.top - 1 && b.bottom <= form.bottom + 1; };
        const same = (names, side) => names.every(n => near(R[n][side], R[names[0]][side]));
        return {
          '이름표 줄(이름 · 휴대폰 · 전화 · 주소 · 직장 · 가족사항)': same(['이름', '휴대폰', '전화(집)', '주소', '직장', '가족사항'], 'left') && same(['이름', '휴대폰', '전화(집)', '주소', '직장', '가족사항'], 'right'),
          '생년월일 · 신급 · 전도회 · 교육내용 · 취미 줄': same(['생년월일', '신급', '전도회', '교육내용', '취미'], 'left') && same(['생년월일', '신급', '전도회', '교육내용', '취미'], 'right'),
          '사진 · 인도자 줄': near(ph.left, R['인도자'].left),
          '사진은 이름 줄부터 주소 줄까지 네 줄': near(ph.top, R['이름'].top) && near(ph.bottom, R['주소'].bottom),
          '본표와 가족사항의 왼쪽 · 오른쪽 끝': near(form.left, fam.left) && near(form.right, fam.right),
          '번호 · 작성일 · 목장 · 셀은 표 밖(위)에 있다': mf.length === 4 && mf.every(m => m.bottom <= form.top + 1 && m.left >= form.left - 1 && m.right <= form.right + 1) && !document.querySelector('.khead .kl, .khead .kv'),
          '표는 튀어나온 데 없는 네모': [...document.querySelectorAll('.kform > *')].every(inForm) && near(R['이름'].top, R['성별'].top) && near(R['이름'].top, ph.top),
          '가족사항 표가 옆으로 넘치지 않는다': tw.scrollWidth <= tw.clientWidth + 1,
        }; })()"""
    geo = ev(LINES)
    ok('표의 세로줄이 종이처럼 위아래로 반듯하게 이어진다', all(geo.values()), [k for k, v in geo.items() if not v])
    page.set_viewport_size({'width': 1180, 'height': 800})
    geo = ev(LINES)
    ok('창이 좁아져도(1180) 줄이 맞고 가족사항이 넘치지 않는다', all(geo.values()), [k for k, v in geo.items() if not v])
    page.set_viewport_size({'width': 1440, 'height': 900})
    ok('가족사항 칸이 종이와 같다(종이에 없는 목장/셀 · 휴대폰은 맨 뒤)', ev("[...document.querySelectorAll('.fam thead th')].map(s => s.textContent).filter(Boolean).join(',')") == '이름,관계,성별,생년월일,음양,신급,직분,직업,종교,기타,목장/셀,휴대폰')
    adr = ev("(() => { const a = document.querySelector('.kv a.addr'), h = IDX.house.get(S.hid); return a ? {href: a.href, want: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(h.address.split(',')[0]), target: a.target, text: a.textContent === h.address} : null; })()")
    ok('주소를 누르면 구글 지도가 새 창으로 열린다', bool(adr) and adr['href'] == adr['want'] and adr['target'] == '_blank' and adr['text'], adr)
    ok('지도에는 건물까지만 보낸다(동 · 호수는 빼고)', ev("['가상시 가상구 가상로 12, 101동 1502호 (가상동)', '가상시 신사1동 123-4 가상아파트 101동 1502호', '가상시 가상로 5 3층', '가상시 한빛로 3호길 12', '가상시 한빛로 149', '가상시 솔길 41 101-1502', '가상시 솔길 47 101동1502호', '가상시 가상동 123-4', '가상시 솔길 41 가상아파트 101-1502', '가상시 솔길 41 B동 302호', '가상시 솔길 41 1502호'].map(mapAddr)")
       == ['가상시 가상구 가상로 12', '가상시 신사1동 123-4 가상아파트', '가상시 가상로 5', '가상시 한빛로 3호길 12', '가상시 한빛로 149', '가상시 솔길 41', '가상시 솔길 47', '가상시 가상동 123-4', '가상시 솔길 41 가상아파트', '가상시 솔길 41', '가상시 솔길 41'])
    page.fill('#q', '')

    section('새 카드: 종이 카드를 보고 자판으로만 옮겨 적기')
    new_card()
    ok('새 카드를 열면 번호 칸에 깜빡이가 있다', fkey() == 'no', fkey())
    seq = [('no', f'{YY} - 901'), ('made', '100307'), ('parish', '2교구'), ('group', '7구역'), ('name', '가나다'), ('sex', 'ㄴ'), ('birth', '650312'), ('phone', '01000001234'),
           ('faith', '세례'), ('office', '집사'), ('tel', '020001111'), ('society', '1남전도회'), ('address', '가상시 시험구 시험로 1'), ('training', '새가족 수료 2026, 성경공부반 수료 26년 2학기'),
           ('job', '회사원'), ('hobby', '등산'), ('guide', '나인도')]
    order_ok = True
    for k, v in seq:
        if fkey() != k:
            order_ok = False
            ok(f'Enter로 다음 칸: {k}', False, f'지금 칸 {fkey()}')
            page.focus(own(k) if k not in ('housing', 'tel', 'address') else f'#pane-card [data-b="h|{k}"]')
        if v:
            page.keyboard.type(v)
        page.keyboard.press('Enter')
    ok('Enter가 종이 카드 순서대로 칸을 옮긴다', order_ok)
    ok('적는 대로 제목이 바뀐다', page.inner_text('#card-title') == '가나다')
    ok('ㄴ만 쳐도 남', page.input_value(own('sex')) == '남', page.input_value(own('sex')))
    ok('650312 → 1965-03-12, 나이가 보인다', page.input_value(own('birth')) == '1965-03-12' and page.inner_text('#own-age').endswith('세'))
    ok('나이는 "만 n세"로 적는다(생년만 있으면 "만 n~n+1세")', page.inner_text('#own-age').startswith('만 ') and ev("[ageText((YEAR() - 30) + '-01-01'), ageText(String(YEAR() - 30)), ageText('')]") == ['만 30세', '만 29~30세', ''], page.inner_text('#own-age'))
    ok('전화번호에 줄표가 들어간다', page.input_value(own('phone')) == '010-0000-1234' and page.input_value('#pane-card [data-b="h|tel"]') == '02-000-1111')
    ok('생년월일을 적으면 소속이 짐작된다', page.input_value(own('dept')) == '장년부', page.input_value(own('dept')))
    ok('인도자 다음은 가족사항 첫 줄', fkey() == 'name' and ev("!!document.activeElement.closest('.fam')"))
    row = '.fam tbody tr:nth-child(%d) [data-b$="|%s"]'
    page.keyboard.type('라마바')
    for k, v in [('rel', '배우자'), ('sex', 'ㅇ'), ('birth', '680505'), ('religion', '불교'), ('phone', '01000008765')]:
        setv(row % (1, k), v)
    ok('가족 줄도 ㅇ → 여, 날짜 맞춤', page.input_value(row % (1, 'sex')) == '여' and page.input_value(row % (1, 'birth')) == '1968-05-05')
    page.focus(row % (1, 'name'))
    page.keyboard.press('Enter')
    ok('가족사항에는 빈 줄이 여섯 줄 있고(15차 발견 386 — 가족 수와 상관없이 아래 표의 자리가 같게), Enter를 치면 아래 줄로 간다', page.locator('.fam tbody tr').count() == 6 and ev("document.activeElement.closest('tr') === document.querySelectorAll('.fam tbody tr')[1]"))
    page.keyboard.type('가아들')
    page.fill(row % (6, 'name'), '여섯째줄')
    page.focus(row % (6, 'name'))
    page.keyboard.press('Enter')
    ok('마지막 가족 줄에서 Enter를 치면 새 줄이 생긴다', page.locator('.fam tbody tr').count() == 7 and ev("document.activeElement.closest('tr') === document.querySelectorAll('.fam tbody tr')[6]"))
    page.fill(row % (6, 'name'), '')
    page.focus(row % (2, 'name'))
    setv(row % (2, 'rel'), '아들')
    setv(row % (2, 'birth'), '20150909')
    ok('새 카드에는 심방카드 빈 줄이 미리 있다', page.locator('.vis tbody tr').count() == 1)
    vis = '.vis tbody tr:nth-child(%d) [data-b$="|%s"]'
    for k, v in [('date', '20240310'), ('by', '김목사'), ('bible', '시 23'), ('hymn', '301'), ('text', '가정 예배를 드림'), ('pray', '자녀의 믿음')]:
        setv(vis % (1, k), v)
    ok('Ctrl+S로 저장', save())
    r = ev("""(() => { const p = DB.people.find(x => x.no === '%s-901'); if (!p) return null; const h = IDX.house.get(p.hid);
        return {p, h, fam: famOf(p.hid).map(x => [x.name, x.rel, x.sex, x.birth, x.status, x.dept, x.religion, x.phone]), vis: IDX.vis.get(p.hid) || [], editing: S.editing}; })()""" % YY)
    ok('저장된 카드가 있다(번호의 줄표 옆 빈칸은 다듬어진다)', bool(r))
    if r:
        p = r['p']
        ok('카드 주인의 칸이 그대로 저장된다', [p['made'], p['parish'], p['group'], p['name'], p['sex'], p['birth'], p['phone'], p['faith'], p['office'], p['society'], p['training'], p['job'], p['hobby'], p['guide'], p['rel'], p['dept'], p['status']]
           == ['2010-03-07', '2교구', '7구역', '가나다', '남', '1965-03-12', '010-0000-1234', '세례', '집사', '1남전도회', '새가족 수료(26), 성경공부반 수료(26-2)', '회사원', '등산', '나인도', '세대주', '장년부', '재적'], p)
        ok('주소 · 집 전화는 가정에 저장된다', [r['h']['address'], r['h']['tel']] == ['가상시 시험구 시험로 1', '02-000-1111'], r['h'])
        ok('종교가 다른 가족은 비교인으로 들어간다', r['fam'][1] == ['라마바', '배우자', '여', '1968-05-05', '비교인', '', '불교', '010-0000-8765'], r['fam'])
        ok('자녀는 나이로 소속이 정해진다', r['fam'][2][:2] == ['가아들', '아들'] and r['fam'][2][5] == '초등부', r['fam'])
        ok('심방카드 줄이 저장된다', len(r['vis']) == 1 and [r['vis'][0][k] for k in ('date', 'by', 'bible', 'hymn', 'text', 'pray')] == ['2024-03-10', '김목사', '시 23', '301', '가정 예배를 드림', '자녀의 믿음'], r['vis'])
        ok('저장하면 읽기 화면으로 돌아온다', not r['editing'] and page.locator('.card.ro').count() == 1)
    c1 = counts()
    ok('재적은 2명(비교인 빼고), 가정은 1 늘었다', c1['a'] == c0['a'] + 2 and c1['h'] == c0['h'] + 1 and c1['p'] == c0['p'] + 3, (c0, c1))
    ok('위쪽 숫자도 따라 바뀐다', page.inner_text('#top-info') == '%s 재적 %d명 · %d가정' % tuple(side_now()) and top_all() == f"재적 {c1['a']}명 · {live()}가정", page.inner_text('#top-info'))
    page.reload()
    page.wait_for_selector('#app:not([hidden])')
    ok('새로고침해도 남아 있다(체험: 이 브라우저)', ev("DB.people.some(p => p.no === '%s-901')" % YY))
    ok('번호는 등록연도-등록번호: 줄표 옆의 빈칸은 다듬고, 26-1 · 26-01 · 2026-1은 같은 번호로 본다',
       ev("[noKey('26-1') === noKey('2026-01'), noKey('26 - 1'), normNo('26ㅡ7'), noParts('99-5').y, noParts('05-3').y, noParts('가-1'), noKey('0012')]") == [True, '2026-1', '26-7', 1999, 2005, None, '12'])
    def found(q):
        page.fill('#q', q)
        return [x[:3] for x in page.locator('#list-body .li').all_inner_texts()]
    ok('번호로 찾는다(26-901 · 2026-0901)', found(f'{YY}-901') == ['가나다'] and found(f'20{YY}-0901') == ['가나다'], found(f'{YY}-901'))
    ok('전화 뒷자리로 찾기는 그대로', '가나다' in found('0000-1234') and '가나다' in found('1234'), found('0000-1234'))
    page.fill('#q', '')

    section('저장하고 다음 카드 · 번호 겹침 · 버리기')
    new_card()
    ok('올해의 다음 번호를 알려 준다', page.get_attribute(own('no'), 'placeholder') == f'다음 {YY}-902', page.get_attribute(own('no'), 'placeholder'))
    page.keyboard.type(f'{YY}-902')
    setv(own('name'), '다음사람')
    page.keyboard.press('Control+Enter')
    ok('Ctrl+Enter: 저장하고 바로 새 카드', toast('저장했습니다.') and ev("S.editing && S.draft.isNew && !S.dirty") and fkey() == 'no' and ev("DB.people.some(p => p.no === '%s-902' && p.name === '다음사람')" % YY))
    page.keyboard.type(f'20{YY}-0901')
    setv(own('name'), '번호겹침')
    page.keyboard.press('Control+s')
    ok('이미 쓰는 번호는 막는다(적은 꼴이 달라도)', toast(f'번호 20{YY}-0901') and ev('S.editing'))
    page.fill(own('made'), f'{NY}0103')
    page.keyboard.press('Tab')
    page.fill(own('birth'), f'{NY}0103')
    page.keyboard.press('Tab')
    ok('두 자리 연도: 작성일은 내년까지 2000년대(12월에 미리 적기), 생년월일은 1900년대', [page.input_value(own('made')), page.input_value(own('birth'))] == [f'20{NY}-01-03', f'19{NY}-01-03'], [page.input_value(own('made')), page.input_value(own('birth'))])
    ok('번호 · 변동일 · 심방일도 내년까지', ev("[noParts('%s-1').y, noParts('%s-1').y, normDate('%s.1.3', true), normDate('%s0103')]" % (NY, str(int(NY) + 1), NY, NY)) == [2000 + int(NY), 1901 + int(NY), f'20{NY}-01-03', f'19{NY}-01-03'])
    page.click('[data-act="cancel"]')
    ok('고친 것이 있으면 버릴지 묻는다', modal_title() == '고친 내용을 버릴까요?')
    modal('버리기')
    ok('버리면 저장되지 않는다', not ev("S.editing || DB.people.some(p => p.name === '번호겹침')"))
    new_card()
    page.keyboard.press('Control+s')
    ok('이름 없는 카드는 저장되지 않는다', toast('이름을 적어 주세요') and ev('S.editing'))
    page.click('[data-act="cancel"]')

    section('이미 있는 사람: 알림 → 그 카드에 이어 적기')
    x = ev("(() => { const p = DB.people.find(p => p.status === '재적' && p.dept === '청년부' && p.rel === '세대주' && !p.hobby && DB.people.filter(q => q.name === p.name).length === 1); p.no = ''; reindex(); return {id: p.id, name: p.name, hid: p.hid}; })()")
    cA = counts()
    new_card()
    page.keyboard.type('9010')
    setv(own('name'), x['name'])
    page.wait_for_selector('.hintbar')
    ok('같은 이름이 있으면 바로 알려 준다', '같은 이름이 이미 있습니다' in page.inner_text('#k-hint'))
    setv(own('hobby'), '낚시')
    page.click('[data-act="dup-open"]')
    ok('"이 카드에 이어 적기": 있던 카드가 고치기로 열린다', ev("S.editing && !S.draft.isNew && S.hid === '%s'" % x['hid']) and page.input_value(own('no')) == '9010' and page.input_value(own('hobby')) == '낚시')
    ok('이어 적은 뒤 저장', save())
    ok('사람이 늘지 않고 번호 · 적은 칸만 채워진다', counts() == cA and ev("(p => p.no === '9010' && p.hobby === '낚시')(IDX.person.get('%s'))" % x['id']), counts())

    section('신급 칸은 "신급(연도)"')
    r = ev("['세례 2019', '세례2019', '세례(2019년)', '세례 (2019)', '유아세례 2012-05-06', '입교 2021. 5. 9.', '세례', '세례(2019)', '없음', ''].map(normFaith)")
    ok('"세례 2019" · "세례(2019년)" · "유아세례 2012-05-06"처럼 적어도 "신급(연도)" 꼴로 맞춘다', r == ['세례(2019)', '세례(2019)', '세례(2019)', '세례(2019)', '유아세례(2012)', '입교(2021)', '세례', '세례(2019)', '없음', ''], r)
    open_person(x['id'])
    page.click('[data-act="edit"]')
    setv(own('faith'), '세례 2019')
    v1 = page.input_value(own('faith'))
    ok('신급 칸에 "세례 2019"라고 적으면 "세례(2019)"로 바뀌고 그대로 저장된다', v1 == '세례(2019)' and save() and ev("IDX.person.get('%s').faith" % x['id']) == '세례(2019)' and page.input_value(own('faith')) == '세례(2019)', v1)
    r = ev("(id => { const p = IDX.person.get(id), n = DB.lists.faiths.length; return [isBap(p), faithKind(p.faith), faithYear(p.faith), DB.lists.faiths.includes('세례(2019)'), n]; })('%s')" % x['id'])
    ok('세는 일(세례교인 · 현황 · 추리기 · 고르는 목록)에는 연도를 뗀 신급을 쓴다', r[:4] == [True, '세례', '2019', False], r)

    section('교육부 명단의 자녀: 부모 카드를 적을 때 가족사항으로 데려오기')
    k = ev("(() => { const p = DB.people.find(p => /모: /.test(p.note)); return {hid: p.hid, mom: p.note.match(/모: (\\S+)/)[1], n: famOf(p.hid).length}; })()")
    cB = counts()
    new_card()
    page.focus(own('name'))
    page.keyboard.type(k['mom'])   # 이름을 치고 곧바로 띠의 단추를 누른다(다른 칸을 거치지 않고)
    page.wait_for_selector('[data-act="adopt-kids"]')
    ok('부모 이름을 적으면 자녀가 있다고 알려 준다', '교육부 명단에 자녀로' in page.inner_text('#k-hint'))
    page.click('[data-act="adopt-kids"]')
    ok('자녀가 가족사항 줄로 들어온다(맨 아래 빈 줄은 그대로)', page.locator('.fam tbody tr').count() == max(k['n'] + 1, 6) and page.input_value('.fam tbody tr:last-child [data-b$="|name"]') == '')
    ok('데려온 뒤 저장', save())
    cB2 = counts()
    ok('자녀만 있던 가정은 사라지고 부모 가정에 합쳐진다', cB2['h'] == cB['h'] and cB2['p'] == cB['p'] + 1 and ev("!IDX.house.get('%s') && famOf(S.hid).length === %d" % (k['hid'], k['n'] + 1)), (cB, cB2))

    section('이름과 생년월일이 같은 사람을 또 만들 때')
    y = ev("(() => { const p = DB.people.find(p => p.status === '재적' && p.birth.length === 10 && p.rel === '아들' && famOf(p.hid).length >= 3); return {id: p.id, name: p.name, birth: p.birth, hid: p.hid}; })()")
    cC = counts()
    new_card()
    setv(own('name'), y['name'])
    setv(own('birth'), y['birth'])
    page.keyboard.press('Control+s')
    page.wait_for_selector('#modal:not([hidden])')
    ok('카드 주인이 이미 있으면 묻는다', modal_title() == '이미 있는 분입니다')
    modal('취소')
    ok('취소하면 그대로 적던 화면', ev('S.editing && S.draft.isNew') and counts() == cC)
    page.click('[data-act="cancel"]')
    modal('버리기')
    new_card()
    setv(own('name'), '새아버지')
    page.fill(row % (1, 'name'), y['name'])
    setv(row % (1, 'birth'), y['birth'])
    setv(row % (1, 'rel'), '조카')   # 부모가 이미 있는 분을 다른 분의 아들로 옮기는 것은 막는다(20차 발견 634 · 635)
    page.keyboard.press('Control+s')
    page.wait_for_selector('#modal:not([hidden])')
    ok('가족 줄에 이미 있는 사람을 적으면 묻는다 — 다른 세대주 밑에 있는 분이라 어느 쪽인지 미리 골라 두지 않는다', modal_title() == '이미 카드가 있는 분입니다' and page.input_value('#modal [data-sm]') == '')
    page.click('#sm-go')
    ok('고르지 않으면 저장하지 않는다', toast('줄마다 같은 분인지 골라 주세요.') and page.is_visible('#modal'))
    page.select_option('#modal [data-sm]', 'move|' + y['id'])
    page.click('#sm-go')
    ok('옮겨 오면 저장된다', toast('저장했습니다.'))
    cC2 = counts()
    ok('한 사람이 두 번 생기지 않는다', cC2['p'] == cC['p'] + 1 and ev("(p => p.hid === S.hid && p.rel === '조카')(IDX.person.get('%s'))" % y['id']) and ev("DB.people.filter(p => p.name === '%s' && p.birth === '%s').length" % (y['name'], y['birth'])) == 1, (cC, cC2))

    section('고치기 · 다른 곳으로 갈 때 묻기 · 심방 기록')
    open_person(ev("DB.people.find(p => p.name === '가나다').id"))
    ok('수정을 누르기 전에는 고칠 수 없다', ev("document.querySelector('.card [data-b$=\"|hobby\"]').readOnly"))
    page.click('[data-act="edit"]')
    ok('고칠 때 가족사항 맨 아래에 빈 줄이 있다(적어도 여섯 줄)', page.locator('.fam tbody tr').count() == 6 and page.input_value('.fam tbody tr:last-child [data-b$="|name"]') == '')
    setv(own('hobby'), '탁구')
    page.click('.tab[data-view="roster"]')
    page.wait_for_selector('#modal:not([hidden])')
    ok('적던 것이 있으면 다른 화면으로 가기 전에 묻는다', modal_title() == '저장하지 않은 내용이 있습니다')
    modal('계속 적기')
    ok('"계속 적기"면 그대로', ev("S.view === 'card' && S.editing"))
    page.click('[data-act="add-visit"]')
    ok('"+ 심방 기록"은 오늘 날짜를 넣어 준다', page.input_value('.vis tbody tr:last-child [data-b$="|date"]') == ev('today()'))
    page.click('[data-act="add-visit"]')
    setv('.vis tbody tr:last-child [data-b$="|date"]', '2025.6.1')
    page.locator('.vis tbody tr').nth(1).locator('[data-b$="|text"]').fill('전화 심방')
    ok('저장', save())
    r = ev("(() => { const p = DB.people.find(x => x.name === '가나다'); return {hobby: p.hobby, n: famOf(p.hid).length, vis: (IDX.vis.get(p.hid) || []).map(v => [v.date, v.text, 'auto' in v])}; })()")
    ok('고친 것이 저장되고 빈 가족 줄은 사라진다', r['hobby'] == '탁구' and r['n'] == 3, r)
    ok('심방: 내용이 있는 줄 · 날짜만 적은 줄은 남고, 오래된 것부터 놓인다', r['vis'] == [['2024-03-10', '가정 예배를 드림', False], ['2025-06-01', '', False], [ev('today()'), '전화 심방', False]], r['vis'])
    page.click('[data-act="edit"]')
    page.click('[data-act="add-visit"]')
    page.keyboard.press('Control+s')
    toast('저장했습니다.')
    ok('오늘 날짜만 들어간 빈 심방 줄은 저장되지 않는다', ev("(IDX.vis.get(S.hid) || []).length") == 3)
    page.click('.fam tbody tr:nth-child(2)')
    ok('가족 줄을 누르면 그 사람의 카드가 된다', page.inner_text('#card-title') == '가아들' and ev("[...document.querySelectorAll('.fam tbody [data-b$=\"|name\"]')].map(e => e.value).join()") == '가나다,라마바')

    section('목장 · 셀 (교회학교는 부서 · 목장)')
    units = lambda: ev("[...document.querySelectorAll('#k-units .mf > span')].map(s => s.textContent).join()")
    kid = ev("(() => { const p = DB.people.find(p => p.dept === '초등부' && p.status === '재적' && p.group); return {id: p.id, group: p.group}; })()")
    open_person(kid['id'])
    ok('교회학교 카드: 교구 자리는 부서, 구역 자리는 목장', units() == '부서,목장' and page.input_value('#k-units select') == '초등부' and page.input_value('#k-units input') == kid['group'], units())
    page.click('[data-act="edit"]')
    page.select_option('#k-units select', '장년부')
    gval = lambda: ev("document.querySelector('#k-units [data-b$=\"|group\"]').value")
    ok('소속을 장년부로 바꾸면 목장 · 셀로 바뀌고, 예전 반 이름은 따라가지 않는다', units() == '목장,셀' and page.input_value('.blk select[data-b$="|dept"]') == '장년부' and gval() == '', [units(), gval()])
    page.select_option('.blk select[data-b$="|dept"]', '청년부')
    ok('아래 "소속"을 바꿔도 위 칸이 따라 바뀐다', units() == '부서,목장' and page.input_value('#k-units select') == '청년부' and gval() == '', units())
    page.select_option('#k-units select', '초등부')
    ok('고치는 동안 소속을 되돌리면 적혀 있던 목장이 돌아온다', gval() == kid['group'], gval())
    ok('진급(소속 옮기기): 새 소속에 같은 이름의 목장이 있을 때만 남는다', ev("""(() => { const a = Object.assign({}, DB.people.find(p => p.dept === '중고등부' && p.group)), had = a.group; a.dept = '청년부'; fitUnits(a, '중고등부');
        const b = Object.assign({}, DB.people.find(p => p.dept === '청년부' && p.group), {id: 'x'}), g = b.group; fitUnits(b, '중고등부'); return [!!had, a.group, b.group === g]; })()""") == [True, '', True])
    page.click('[data-act="cancel"]')
    modal('버리기')
    open_person(ev("DB.people.find(p => p.name === '가나다').id"))
    ok('장년 카드: 교구 자리는 목장, 구역 자리는 셀', units() == '목장,셀' and [page.input_value(own('parish')), page.input_value(own('group'))] == ['2교구', '7구역'])

    section('표의 크기는 어느 상황에서나 같다 · 소속 · 교적 상태 표 · 소속 단추 · 처음 화면으로')
    SIG = """(() => { const r = e => e.getBoundingClientRect(), f = r(document.querySelector('.kform')), q = x => Math.round(x * 2) / 2;
        return { w: q(f.width), fam: q(r(document.querySelector('.kfam')).width), mng: q(r(document.querySelector('.kmng')).width),
          cols: [...document.querySelectorAll('.fam thead th')].map(e => q(r(e).left - f.left) + ':' + q(r(e).width)).join(' '),
          rows: [...new Set([...document.querySelectorAll('.fam tbody tr')].map(e => q(r(e).height)))].join(' '),
          labs: [...document.querySelectorAll('.kform .kl')].map(e => q(r(e).left - f.left) + ',' + q(r(e).top - f.top) + ' ' + q(r(e).width) + 'x' + q(r(e).height)).join('|') }; })()"""
    def card_of(expr):
        ev("(() => { const p = DB.people.find(p => %s); return openHouse(p.hid, p.id); })()" % expr)
        page.wait_for_selector('.card.ro')
        return ev(SIG)
    page.set_viewport_size({'width': 1440, 'height': 1500})
    a = card_of("p.rel === '세대주' && p.dept === '장년부' && p.status === '재적' && famOf(p.hid).length === 1")   # 가족 없음, 스크롤 없음
    bb = card_of("p.rel === '세대주' && p.status === '재적' && famOf(p.hid).length >= 5")                         # 가족 다섯
    page.click('[data-act="edit"]')
    cc = ev(SIG)                                                                                              # 고치는 중
    page.click('[data-act="cancel"]')
    page.set_viewport_size({'width': 1440, 'height': 560})
    page.wait_for_function("() => { const e = document.querySelector('#pane-card'); return e.scrollHeight > e.clientHeight; }")
    dd = ev(SIG)                                                                                              # 창이 낮아 스크롤 막대가 생김
    bar = ev("(e => e.offsetWidth - e.clientWidth)(document.querySelector('#pane-card'))")
    page.set_viewport_size({'width': 1440, 'height': 900})
    ok('가족이 없든 많든, 보든 고치든, 스크롤 막대가 생기든 표의 너비 · 칸 자리 · 줄 높이가 같다', a == bb == cc == dd and a['rows'] == '36' and bar > 0, {k: [x[k] for x in (a, bb, cc, dd)] for k in a if len({x[k] for x in (a, bb, cc, dd)}) > 1} or bar)
    m = ev("""(() => { const r = s => document.querySelector(s).getBoundingClientRect(), L = t => [...document.querySelectorAll('.kform .kl')].find(e => e.textContent === t).getBoundingClientRect(), M = [...document.querySelectorAll('.kmng .kl')];
        const near = (x, y) => Math.abs(x - y) <= 1.5, g = t => M.find(e => e.textContent === t).getBoundingClientRect();
        return { labels: M.map(e => e.textContent).join(), line: near(g('소속').left, L('이름').left) && near(g('소속').right, L('이름').right) && near(g('세대주와의관계').left, L('성별').left) && near(g('교적 상태').left, L('생년월일').left) && near(g('사유').left, L('이름').left) && near(g('기타').left, L('생년월일').left),
          edge: near(r('.kmng').left, r('.kform').left) && near(r('.kmng').right, r('.kform').right), tint: getComputedStyle(M[0]).backgroundColor !== 'rgb(255, 255, 255)' }; })()""")
    ok('"소속 · 교적 상태"도 이름표 칸 · 값 칸이 있는 표이고, 카드의 세로줄과 맞는다', m == {'labels': '소속,세대주와의관계,교적 상태,변동일,사유,종교,기타', 'line': True, 'edge': True, 'tint': True}, m)
    ok('빈 칸이 무슨 칸인지 흐린 글로 알려 준다(볼 때도)', ev("[...document.querySelectorAll('.kmng input')].map(i => i.placeholder).join('|')") == '|이명 · 전출 · 소천 · 제적한 날|까닭 · 옮긴 교회|비교인만|그 밖에 적어 둘 것' and '어느 부서 소속인지, 지금 교인인지' in page.inner_text('.kmng >> xpath=..'))
    g = ev("""(() => { const r = s => document.querySelector(s).getBoundingClientRect(), c = r('.kv.bd'), f = r('.kv.bd .f'), l = r('.kv.bd .lun'), a = r('.kv.bd .age'); return [Math.round(l.left - f.right), a.left - l.right > 20, Math.round(c.right - a.right) <= 2, document.querySelector('.kv.bd .lun').textContent]; })()""")
    ok('양 · 음은 생년월일 바로 뒤에 붙고, 나이는 칸의 오른쪽 끝에 떨어져 있다', g[0] <= 4 and g[1] and g[2] and g[3] in ('양', '음'), g)
    cnt = lambda: int(page.inner_text('#list-count').replace('가정', '').replace('명', '').strip())
    section('장년부 | 교육부: 위쪽 단추로 나누고 색으로 구분한다 (전체 계정)')
    SIDE = "[S.side, document.body.classList.contains('side-e'), [...document.querySelectorAll('#side button.on')].map(b => b.textContent).join(), getComputedStyle(document.body).getPropertyValue('--accent').trim()]"
    exp = lambda sd: ev("(sd => { const a = DB.people.filter(p => p.status === '재적' && sideOf(p) === sd); return [a.length, new Set(a.map(p => p.hid)).size]; })('%s')" % sd)
    def to_side(sd):
        if ev('S.side') != sd:
            page.click('#side [data-side="%s"]' % sd)
        page.wait_for_function("s => S.side === s && !!document.querySelector('#list-count')", arg=sd)
    to_side('a')
    page.click('.tab[data-view="card"]')
    n_ad, lab_ad = cnt(), [page.inner_text('#top-info'), page.is_visible('#side'), ev(SIDE), page.query_selector('#f-dept') is None, page.query_selector('#f-sub') is None]
    ok('장년부 쪽: 초록, 목록에는 장년부 사람이 있는 가정만, 숫자도 장년부만', lab_ad == ['장년부 재적 %d명 · %d가정' % tuple(exp('a')), True, ['a', False, '장년부', '#2f6f3a'], True, True] and n_ad == exp('a')[1], (lab_ad, n_ad))
    rows = ev("""[...document.querySelectorAll('#list-body .li')].map(li => { const p = IDX.person.get(li.dataset.mid) || headOf(li.dataset.hid); return !isSchool(p) && li.querySelector('b').textContent === p.name; })""")
    ok('… 줄의 이름은 장년부 사람이다', len(rows) == n_ad and all(rows))
    page.click('#side [data-side="e"]')
    page.wait_for_function("() => S.side === 'e'")
    n_edu, lab_e = cnt(), [page.inner_text('#top-info'), ev(SIDE), ev("[...document.querySelectorAll('#f-sub button')].map(b => b.textContent).join()"), ev("[...document.querySelectorAll('#f-sub button.on')].map(b => b.textContent).join()"), page.locator('.empty-card .nums').inner_text().replace('\n', ' ')]
    ok('교육부 쪽: 주황(교육부 자료의 벽돌색), 숫자도 교육부만, 목록에 부서 단추(전체 · 청년부 · 중고등부 · 초등부 · 영유치부)', lab_e[:4] == ['교육부 재적 %d명 · %d가정' % tuple(exp('e')), ['e', True, '교육부', '#a8521a'], '전체,청년부,중고등부,초등부,영유치부', '전체'] and n_edu == exp('e')[1] and '교육부 재적' in lab_e[4], (lab_e, n_edu))
    rows = ev("""[...document.querySelectorAll('#list-body .li')].map(li => { const p = IDX.person.get(li.dataset.mid) || headOf(li.dataset.hid), hd = headOf(li.dataset.hid); return [isSchool(p) && li.querySelector('b').textContent === p.name, p !== hd && li.querySelector('.sub').textContent.includes(hd.name + ' 가정'), p === hd]; })""")
    page.click('#list-body .li[data-mid]')
    page.wait_for_selector('.card.ro')
    opened = ev("(p => [p.dept !== '장년부' && !!p.dept, document.querySelector('#card-title').textContent === p.name])(IDX.person.get(S.mid))")
    ok('… 줄의 이름은 교육부 사람이다(장년부 세대주가 아니라) — 아랫줄에 "○○○ 가정", 누르면 그 사람의 카드', all(r[0] for r in rows) and any(r[1] for r in rows) and all(r[1] or r[2] for r in rows) and opened == [True, True], [sum(1 for r in rows if not r[0]), opened])
    page.click('#f-sub [data-d="초등부"]')
    n_el, on = cnt(), ev("[...document.querySelectorAll('#f-sub button.on')].map(b => b.textContent).join()")
    page.click('#f-sub [data-d=""]')
    ok('부서 단추를 누르면 그 부서만, "전체"를 누르면 교육부 전체', 0 < n_el < n_edu and on == '초등부' and cnt() == n_edu and n_el == ev("new Set(DB.people.filter(p => p.status === '재적' && p.dept === '초등부').map(p => p.hid)).size"), [n_edu, n_el, on])
    # 부모 + 자녀 가정: 교육부 쪽에서 자녀의 카드 → 가족사항의 부모 줄에 초록 띠 → 누르면 장년부 쪽으로 넘어간다
    kid = ev("(p => { openHouse(p.hid, p.id); return [p.id, p.hid, famOf(p.hid).find(x => x.dept === '장년부').id]; })(DB.people.find(p => p.dept === '초등부' && p.status === '재적' && famOf(p.hid).some(x => x.dept === '장년부' && x.status === '재적')))")
    page.wait_for_function("id => S.mid === id && !!document.querySelector('.card.ro')", arg=kid[0])
    TAGS = "[...document.querySelectorAll('.fam tbody tr[data-mid]')].map(tr => [sideOf(IDX.person.get(tr.dataset.mid)), (tr.querySelector('.tag.side') || {}).textContent || ''])"
    band = ev(TAGS)
    ok('가족사항에서 반대쪽(장년부) 가족은 맨 끝 칸의 글자 꼬리표로 알아본다(색을 섞지 않는다)', ev('S.side') == 'e' and all(x[1] == ('장년부' if x[0] == 'a' else '') for x in band) and any(x[1] for x in band) and '"장년부"라고 표시된 가족은' in page.inner_text('.famfoot') and ev("getComputedStyle(document.querySelector('.tag.side')).backgroundColor") == 'rgb(255, 255, 255)', band)
    page.click('.fam tbody tr[data-mid="%s"]' % kid[2])
    page.wait_for_function("id => S.mid === id && S.side === 'a'", arg=kid[2])
    band = ev(TAGS)
    ok('그 줄을 누르면 그 사람의 카드로 가면서 단추와 색이 따라간다(색 = 지금 보는 카드의 쪽)', ev(SIDE) == ['a', False, '장년부', '#2f6f3a'] and all(x[1] == ('교육부' if x[0] == 'e' else '') for x in band) and any(x[1] for x in band) and '"교육부"라고 표시된 가족은' in page.inner_text('.famfoot') and page.locator('#list-body .li.on').count() == 1, (ev(SIDE), band))
    g = ev("(() => { const r = s => document.querySelector(s).getBoundingClientRect(), q = r('#q'), m = r('#seg-mode'); return [Math.abs((q.top + q.bottom) - (m.top + m.bottom)) < 4, q.right <= m.left, document.querySelector('#q').placeholder, document.querySelector('#q').scrollWidth <= document.querySelector('#q').clientWidth + 1]; })()")
    ok('찾기 칸과 가정 | 사람 단추가 한 줄에 있고, 흐린 안내 글이 잘리지 않는다', g == [True, True, '이름·번호·전화·주소', True], g)
    # 찾기는 반대쪽에서도 찾아 따로 보여 준다
    nm_kid = ev("(p => p.name)(DB.people.find(p => p.dept === '청년부' && p.status === '재적' && famOf(p.hid).every(x => x.dept !== '장년부') && DB.people.filter(x => x.name === p.name).length === 1))")
    page.fill('#q', nm_kid)
    page.wait_for_selector('#list-body .xside')
    x = [page.inner_text('#list-body .xside'), page.inner_text('#list-body .empty-s'), page.locator('#list-body .xside ~ .li').count(), page.inner_text('#list-count')]
    page.click('#list-body .xside ~ .li')
    page.wait_for_function("() => S.side === 'e' && !!document.querySelector('.card.ro')")
    ok('찾는 사람이 반대쪽에 있으면 "교육부에서 찾음"으로 따로 보여 주고, 누르면 그쪽으로 넘어간다', x == ['교육부에서 찾음 · 1가정', '장년부에는 없습니다.', 1, '장년부 0가정'] and page.inner_text('#card-title') == nm_kid and ev(SIDE)[0] == 'e', x)
    page.fill('#q', '')
    # 새 카드: 저장하면 그 사람의 소속 쪽으로 따라간다
    to_side('a')
    new_card()
    setv(own('name'), '쪽따라감')
    setv(own('birth'), '%d0505' % (TODAY().year - 10))
    page.keyboard.press('Control+s')
    page.wait_for_function("() => !S.editing")
    ok('장년부 쪽에서 적은 열 살 아이의 카드는 저장하면 초등부 → 교육부 쪽(주황)으로 따라간다', ev("DB.people.find(p => p.name === '쪽따라감').dept") == '초등부' and ev(SIDE)[:2] == ['e', True], ev(SIDE))
    ev("(async () => { const p = DB.people.find(x => x.name === '쪽따라감'); DB.people = DB.people.filter(x => x !== p); reindex(); await commit(); S.hid = null; S.mid = null; render(); })()")
    # 명단 · 현황도 지금 쪽
    page.click('.tab[data-view="roster"]')
    page.wait_for_selector('#r-table')
    r_e = [page.eval_on_selector('#r-filters [data-f="dept"]', 'e => e.value'), ev("rosterRows().every(isSchool)"), page.eval_on_selector('#r-filters [data-f="dept"]', 'e => e.options[0].textContent')]
    page.select_option('#r-filters [data-f="dept"]', '장년부')
    page.wait_for_function("() => S.side === 'a'")
    r_a = [ev(SIDE)[0], ev("rosterRows().length > 0 && rosterRows().every(p => !isSchool(p)) && rosterRows().some(p => p.dept === '장년부')")]
    page.select_option('#r-filters [data-f="dept"]', '')
    r_all = [ev(SIDE)[0], ev("rosterRows().some(isSchool) && rosterRows().some(p => p.dept === '장년부')")]
    ok('명단은 지금 쪽에서 시작한다. 반대쪽 소속을 고르면 색이 따라가고, "교회 전체"를 고르면 두 쪽을 함께 본다', r_e == ['@edu', True, '교회 전체'] and r_a == ['a', True] and r_all == ['a', True], (r_e, r_a, r_all))
    page.click('[data-act="r-preset"][data-k="same"]')
    ok('"같은 이름"은 두 쪽에 걸쳐 찾는다(교회 전체)', page.eval_on_selector('#r-filters [data-f="dept"]', 'e => e.value') == '')
    page.click('.tab[data-view="stats"]')
    st = [page.inner_text('.page-head h1'), page.locator('.tile b').first.inner_text(), page.inner_text('.page-head .note')]
    page.click('#side [data-side="e"]')
    page.wait_for_function("() => S.side === 'e' && document.querySelector('.page-head h1').textContent === '교육부 현황'")
    st2 = [page.locator('.tile b').first.inner_text(), ev('S.view')]
    ok('현황도 지금 쪽만 세고, 교회 전체 숫자를 한 줄로 함께 보여 준다', st[0] == '장년부 현황' and st[1] == str(exp('a')[0]) and '교회 전체 재적 %d명(장년부 %d · 교육부 %d)' % (exp('a')[0] + exp('e')[0], exp('a')[0], exp('e')[0]) in st[2] and st2 == [str(exp('e')[0]), 'stats'], (st, st2))
    page.reload()
    page.wait_for_selector('#list-count')
    ok('마지막에 본 쪽을 이 브라우저가 기억한다', ev(SIDE) == ['e', True, '교육부', '#a8521a'])
    to_side('a')
    page.fill('#q', '가')
    page.click('#home')
    page.wait_for_selector('.empty-card')
    page.wait_for_function("() => [...document.querySelectorAll('#home img, .empty-card .home-logo')].every(i => i.complete && i.naturalWidth > 0)")   # 느린 시험 기계에서는 그림이 조금 늦게 뜬다
    ok('왼쪽 위의 이름(교회 로고)을 누르면 처음 화면으로: 고른 카드 · 찾는 말이 풀린다(보던 쪽은 그대로)', ev("[S.view, S.hid, S.q, S.fDept, S.side]") == ['card', None, '', '', 'a'] and page.input_value('#q') == '' and cnt() == n_ad and ev("[...document.querySelectorAll('#home img, .empty-card .home-logo')].every(i => i.complete && i.naturalWidth > 0)") and ev("getComputedStyle(document.querySelector('#home b')).color") == 'rgb(47, 111, 58)')
    section('처음 화면의 월간 계획 (체험판: 지어낸 계획)')
    page.wait_for_selector('#mcal .mcal-t')
    cal = ev("""() => { const t = document.querySelector('#mcal .mcal-t'), tds = [...t.querySelectorAll('td')], evs = td => [...td.querySelectorAll('.ev')], w = [...t.querySelectorAll('thead th')].map(th => th.getBoundingClientRect().width);
        return { title: document.querySelector('#mcal h2').textContent, month: (new Date().getMonth() + 1) + '월 월간 계획', cols: w.length, weeks: t.querySelectorAll('tbody tr').length, today: t.querySelectorAll('td.today').length,
          even: Math.max(...w) - Math.min(...w) < 1.5, most: Math.max(...tds.map(td => evs(td).length)), sun: Math.min(...[...t.querySelectorAll('tbody tr')].map(tr => evs(tr.children[0]).length)),
          clipped: tds.filter(td => td.scrollHeight > td.clientHeight + 1 || evs(td).some(e => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().height < 10 || getComputedStyle(e).display === 'none')).length,
          more: /더보기|\+\s*\d/.test(t.innerText), nums: document.querySelectorAll('.empty-card .nums b').length }; }""")
    ok('처음 화면에 이번 달 월간 계획이 달력으로 보인다(주일부터 토요일까지 같은 너비의 일곱 칸, 오늘 표시)', cal['title'] == cal['month'] and cal['cols'] == 7 and 4 <= cal['weeks'] <= 6 and cal['today'] == 1 and cal['even'] and cal['nums'] == 2, cal)
    ok('하루에 일정이 넷을 넘어도 접지 않고 모두 보인다(잘리지 않고, "+N" · "더보기"로 줄지 않는다)', cal['most'] >= 6 and cal['sun'] >= 4 and cal['clipped'] == 0 and not cal['more'], cal)
    mon = ev("new Date().getMonth() + 1")
    page.click('#mcal [data-cal="1"]')
    nxt = page.inner_text('#mcal h2')
    page.click('#mcal [data-cal="-1"]')
    page.click('#mcal [data-cal="-1"]')
    prv = page.inner_text('#mcal h2')
    page.click('#mcal [data-cal="0"]')
    ok('지난달 · 다음 달 · 이번 달로 넘겨 본다', [nxt, prv, page.inner_text('#mcal h2')] == ['%d월 월간 계획' % (mon % 12 + 1), '%d월 월간 계획' % ((mon - 2) % 12 + 1), '%d월 월간 계획' % mon], [nxt, prv])
    # 장년부 | 교육부: 쪽마다 다른 달력(체험판은 둘 다 지어낸 것). 쪽을 바꿔도 같은 달
    CALSEE = "() => { const m = document.querySelector('#mcal'); return { side: m.dataset.side, title: m.querySelector('h2').textContent, hint: m.querySelector('.hint').textContent, text: m.innerText }; }"
    for _ in range((1 - mon) % 12):   # 1월로 넘긴다(교육부의 지어낸 계획에 사흘짜리 겨울성경학교가 있다)
        page.click('#mcal [data-cal="1"]')
    adult = ev(CALSEE)
    page.click('#side [data-side="e"]')
    page.wait_for_function("() => (document.querySelector('#mcal') || {dataset: {}}).dataset.side === 'e' && !!document.querySelector('#mcal .mcal-t')")
    edu = ev(CALSEE)
    ok('체험판: 교육부 쪽으로 바꾸면 교육부의 지어낸 계획만 보인다(같은 달 그대로, 장년부 일정은 섞이지 않는다)', adult['side'] == 'a' and '장년부' in adult['hint'] and '주일 1부 예배' in adult['text'] and '교사 기도회' not in adult['text']
       and edu['title'] == adult['title'] == '1월 월간 계획' and '교육부' in edu['hint'] and '교사 기도회' in edu['text'] and '주일 1부 예배' not in edu['text'] and '수요예배' not in edu['text'], (adult['hint'], edu['hint']))
    days = ev("() => [...document.querySelectorAll('#mcal td')].filter(td => td.textContent.includes('겨울성경학교')).map(td => [td.dataset.d, [...td.querySelectorAll('.ev')].find(e => e.textContent.includes('겨울성경학교')).className])")
    d0 = datetime.date.fromisoformat(days[0][0]) if days else None
    ok('여러 날 일정(사흘짜리 겨울성경학교)은 날마다 적고, 둘째 날부터는 이어지는 표시를 한다', len(days) == 3 and [d[0] for d in days] == [(d0 + datetime.timedelta(days=i)).isoformat() for i in range(3)] and [d[1] for d in days] == ['ev all', 'ev all cont', 'ev all cont'], days)
    page.click('#side [data-side="a"]')
    page.wait_for_function("() => (document.querySelector('#mcal') || {dataset: {}}).dataset.side === 'a' && !!document.querySelector('#mcal .mcal-t')")
    back = ev(CALSEE)
    ok('… 장년부로 돌아와도 같은 달이고, 교육부 일정이 남아 있지 않다', back['title'] == '1월 월간 계획' and '겨울성경학교' not in back['text'] and '주일 1부 예배' in back['text'])
    page.click('#mcal [data-cal="0"]')
    open_person(ev("DB.people.find(p => p.name === '가나다').id"))   # 다음 시험은 이 카드에서 이어진다

    section('청년부: 만 19세가 되는 해부터 만 39세가 되는 해까지의 미혼')
    ok('소속 짐작 규칙(나이 · 배우자 · 자녀 · 가져온 자료의 결혼 칸)', ev("""(() => { const Y = YEAR(), P = (age, rel) => ({ id: 'x', name: '가', rel, birth: (Y - age) + '-05-05' }), F = (...r) => r.map((rel, i) => ({ id: 'f' + i, name: '나', rel }));
        return [guessDept(P(19, '세대주'), []), guessDept(P(39, '세대주'), []), guessDept(P(40, '세대주'), []), guessDept(P(18, '아들'), []), guessDept(P(30, '세대주'), F('배우자')), guessDept(P(30, '세대주'), F('딸')),
          guessDept(P(30, '배우자'), []), guessDept(P(28, '아들'), F('세대주', '배우자')), guessDept(P(33, '아들'), F('세대주', '며느리')), guessDept(P(25, '세대주'), F('모')), guessDept(P(25, '세대주'), [], true), guessDept({ name: '가', rel: '세대주', birth: '' }, [])]; })()""")
       == ['청년부', '청년부', '장년부', '중고등부', '장년부', '장년부', '장년부', '청년부', '장년부', '청년부', '장년부', ''])
    yb = lambda age: f'{TODAY().year - age}0101'
    new_card()
    for k, v in [('parish', '시험 목장'), ('group', '시험 셀'), ('name', '미혼청년'), ('birth', yb(25))]:
        setv(own(k), v)
    ok('만 19~39세는 적는 동안 소속을 정하지 않는다(가족사항까지 본 뒤 저장할 때)', page.input_value('.blk select[data-b$="|dept"]') == '' and units() == '목장,셀', units())
    page.keyboard.press('Control+s')
    ok('혼자 등록한 미혼 청년은 청년부로 들어가고, 그렇게 넣었다고 알려 준다', toast('미혼 청년(만 19~39세)으로 보아 청년부에 넣었습니다'))
    r = ev("(p => [p.dept, p.parish, p.group])(DB.people.find(p => p.name === '미혼청년'))")
    ok('적혀 있던 장년 목장 · 셀은 청년부로 가져가지 않는다', r == ['청년부', '', ''], r)
    ok('기타에 사별 · 이혼이라고 적혀 있으면 혼자 등록한 분도 장년부("부모 이혼" · "결혼: 미혼"은 아니다)', ev("""['사별', '이혼', '기혼 / 메모', '메모 / 사별(2020)', '결혼: 2015-05-05', '부모 이혼', '결혼: 미혼', ''].map(n => guessDept({ id: 'x', name: '가', rel: '세대주', note: n, birth: (YEAR() - 30) + '-01-01' }, []))""")
       == ['장년부', '장년부', '장년부', '장년부', '장년부', '청년부', '청년부', '청년부'])
    ok('집사 임명을 받은 분은 마흔이 안 되어도 장년부(안수집사 · 권사 포함, 성도 · 전도사는 그대로)', ev("""['집사', '안수집사', '권사', '성도', '전도사', ''].map(o => guessDept({ id: 'x', name: '가', rel: '세대주', office: o, birth: (YEAR() - 30) + '-01-01' }, []))""")
       == ['장년부', '장년부', '장년부', '청년부', '청년부', '청년부'])
    page.click('[data-act="edit"]')
    setv(own('office'), '집사')
    page.keyboard.press('Control+s')
    ok('청년부 사람의 직분을 집사로 바꿔 저장하면 장년부로 옮기고 알려 준다', toast('집사 임명을 받은 분이라 장년부로 옮겼습니다') and ev("DB.people.find(p => p.name === '미혼청년').dept") == '장년부')
    new_card()
    for k, v in [('parish', '시험 목장'), ('group', '시험 셀'), ('name', '기혼청년'), ('birth', yb(30))]:
        setv(own(k), v)
    setv(row % (1, 'name'), '기혼배우')
    setv(row % (1, 'rel'), '배우자')
    ok('배우자가 있는 카드 저장', save())
    r = ev("(p => [p.dept, p.parish, p.group])(DB.people.find(p => p.name === '기혼청년'))")
    ok('같은 나이라도 배우자가 있으면 장년부(목장 · 셀 그대로)', r == ['장년부', '시험 목장', '시험 셀'], r)
    # 청년부에 있던 사람의 가족사항에 배우자를 적어 저장하면 장년부로(청년부는 미혼만)
    ev("(async () => { const h = H0(), h2 = H0(); DB.houses.push(h, h2); DB.people.push(Object.assign(P0(), { name: '혼인청년', rel: '세대주', hid: h.id, dept: '청년부', group: '믿음 팸', status: '재적', birth: (YEAR() - 30) + '-03-03' }), Object.assign(P0(), { name: '전부터혼', rel: '세대주', hid: h2.id, dept: '청년부', status: '재적' }), Object.assign(P0(), { name: '전부터짝', rel: '배우자', hid: h2.id, ord: 1, dept: '장년부', status: '재적' })); reindex(); await commit(); })()")
    open_person(ev("DB.people.find(p => p.name === '혼인청년').id"))
    page.click('[data-act="edit"]')
    setv(row % (1, 'name'), '혼인배우')
    setv(row % (1, 'rel'), '배우자')
    page.keyboard.press('Control+s')
    r = [toast('혼인한(했던) 분이라 장년부로 옮겼습니다'), ev("(p => [p.dept, p.group])(DB.people.find(p => p.name === '혼인청년'))")]
    ok('청년부 사람의 가족사항에 배우자를 적어 저장하면 장년부로 옮기고 알려 준다(청년부 팸은 가져가지 않는다)', r == [True, ['장년부', '']], r)
    open_person(ev("DB.people.find(p => p.name === '전부터혼').id"))
    page.click('[data-act="edit"]')
    setv(own('hobby'), '산책')
    ok('전부터 배우자가 적혀 있던 청년부 카드는 다른 칸을 고쳐 저장해도 그대로 둔다 — 다듬기에서 한꺼번에 바로잡는다', save() and ev("DB.people.find(p => p.name === '전부터혼').dept") == '청년부' and ev("tidyFixes().some(x => x.p.name === '전부터혼' && x.to === '장년부 · 재적')"))
    ev("(async () => { DB.people = DB.people.filter(p => !['혼인청년', '혼인배우', '전부터혼', '전부터짝'].includes(p.name)); reindex(); await commit(); S.hid = null; S.mid = null; render(); })()")
    new_card()
    page.focus(own('parish'))
    page.keyboard.type('청년부')   # 실제로 치는 것처럼(칸을 떠날 때 바뀐 것으로 알린다)
    page.keyboard.press('Enter')
    page.wait_for_function("() => (document.activeElement.dataset.b || '').endsWith('|group')")
    ok('교구 자리에 부서 이름을 적으면 그 소속이 된다(부서 · 목장으로 바뀌고 깜빡이는 목장 칸으로)', units() == '부서,목장' and page.input_value('#k-units select') == '청년부' and fkey() == 'group', [units(), fkey()])
    page.click('[data-act="cancel"]')
    modal('버리기')
    open_person(ev("DB.people.find(p => p.name === '가나다').id"))   # 다음 시험은 이 카드에서 이어진다

    section('사진: 넣기 · 자르기 · 바꾸기 · 지우기')
    pid = ev('S.mid')
    pick = lambda act, w=400, h=300, g=140, name='face.png', data=None: (lambda fc: fc.value.set_files({'name': name, 'mimeType': 'image/png', 'buffer': data or png(w, h, g)}))(chooser(act))

    def chooser(act):
        with page.expect_file_chooser() as fc:
            act()
        return fc

    def photo_state(sel='#k-photo img'):
        return ev("""async sel => { const im = document.querySelector(sel); if (!im) return null; if (!(im.complete && im.naturalWidth)) await new Promise(r => { im.onload = r; setTimeout(r, 3000); });
            return {src: im.src.slice(0, 23), w: im.naturalWidth, h: im.naturalHeight}; }""", sel)

    ok('사진 칸은 처음에 비어 있다', page.inner_text('#k-photo').replace(' ', '') == '사진' and not ev("IDX.person.get('%s').photo" % pid))
    pick(lambda: page.click('#k-photo'))
    page.wait_for_selector('#ped-cv')
    ok('사진을 고르면 자르기 창이 뜬다', page.inner_text('#modal h2') == '사진 자르기' and page.locator('#ped-save').inner_text() == '저장')
    before = ev("document.querySelector('#ped-cv').toDataURL().length")
    ev("(() => { const z = document.querySelector('#ped-zoom'); z.value = 2.2; z.dispatchEvent(new Event('input')); })()")
    box = page.locator('#ped-cv').bounding_box()
    page.mouse.move(box['x'] + 120, box['y'] + 150)
    page.mouse.down()
    page.mouse.move(box['x'] + 190, box['y'] + 210, steps=5)
    page.mouse.up()
    page.click('#ped-rot')
    ok('막대로 키우고, 끌어 옮기고, 돌릴 수 있다', ev("document.querySelector('#ped-cv').toDataURL().length") != before and ev("+document.querySelector('#ped-zoom').value") == 2.2)
    page.mouse.click(8, 8)
    ok('자르는 중에는 바깥을 눌러도 닫히지 않는다', page.is_visible('#ped-cv'))
    page.click('#ped-save')
    ok('저장을 누르면 바로 저장된다', toast('사진을 저장했습니다'))
    st = photo_state()
    v1 = ev("IDX.person.get('%s').photo" % pid)
    ok('3:4로 잘려 사진 칸에 보인다', st and st['src'] == 'data:image/jpeg;base64,' and (st['w'], st['h']) == (360, 480) and bool(v1) and ev("!!LocalStore.photos()['%s']" % pid), st)
    ok('사진은 사람 기록에 넣지 않고 따로 둔다', ev("JSON.stringify(IDX.person.get('%s')).length < 1500" % pid))
    page.click('#k-photo')
    page.wait_for_selector('.ph-view img')
    ok('사진을 누르면 크게 보이고 바꾸기 · 지우기가 있다', page.locator('#modal .modal-btns button').all_inner_texts() == ['새 사진 고르기', '사진 지우기', '닫기'])
    pick(lambda: modal('새 사진 고르기'), 300, 500, 30)
    page.wait_for_selector('#ped-cv')
    # 단체 사진: 오른쪽 위 구석의 작은 점을 가리키고 끝까지 키워도 그 점이 가리킨 자리에 그대로 있다
    zb = page.locator('#ped-cv').bounding_box(); zp = [zb['x'] + zb['width'] * .8, zb['y'] + zb['height'] * .25]; page.mouse.move(*zp)
    ZPX = "() => { const c = document.querySelector('#ped-cv'); return [...c.getContext('2d').getImageData(c.width * .8 | 0, c.height * .25 | 0, 1, 1).data].slice(0, 3); }"
    z0 = ev(ZPX)
    for _ in range(40): page.mouse.wheel(0, -100)
    page.wait_for_timeout(100); z1 = ev(ZPX)
    ok('사진은 여덟 배까지 커지고, 가리킨 자리를 중심으로 커진다', ev("+document.querySelector('#ped-zoom').value") == 8 and max(abs(a - b) for a, b in zip(z0, z1)) <= 12, [z0, z1])
    page.click('#ped-save')
    ok('바꾸기', toast('사진을 바꿨습니다') and ev("IDX.person.get('%s').photo" % pid) not in ('', v1))
    page.click('[data-act="edit"]')
    ok('고치는 중에도 사진이 보인다', (photo_state() or {}).get('w') == 360)
    page.click('[data-act="cancel"]')
    page.reload()
    page.wait_for_selector('#app:not([hidden])')
    open_person(pid)
    ok('새로고침해도 사진이 남아 있다', (photo_state() or {}).get('w') == 360)
    page.click('[data-act="print-card"]')
    page.wait_for_function('() => window.__printed >= 1')
    ok('인쇄할 때 사진 칸에 사진이 들어간다', 'class="photo"><img src="data:image/jpeg' in page.inner_html('#print'))
    ev("window.dispatchEvent(new Event('afterprint'))")
    pick(lambda: (page.click('#k-photo'), page.wait_for_selector('.ph-view img'), modal('새 사진 고르기')))
    page.wait_for_selector('#ped-cv')
    v2 = ev("IDX.person.get('%s').photo" % pid)
    page.click('#ped-x')
    ok('자르기에서 취소하면 그대로', ev("IDX.person.get('%s').photo" % pid) == v2 and not page.is_visible('#modal'))
    pick(lambda: (page.click('#k-photo'), page.wait_for_selector('.ph-view img'), modal('새 사진 고르기')), name='notes.txt', data=b'not a picture')
    page.wait_for_selector('#modal h2')
    ok('사진이 아닌 파일은 알려 준다', page.inner_text('#modal h2') == '사진을 열 수 없습니다')
    modal('확인')
    page.click('#k-photo')
    page.wait_for_selector('.ph-view img')
    modal('사진 지우기')
    ok('지우기', toast('사진을 지웠습니다') and page.inner_text('#k-photo').replace(' ', '') == '사진' and ev("!IDX.person.get('%s').photo && !LocalStore.photos()['%s']" % (pid, pid)))
    new_card()
    setv(own('name'), '사진새사람')
    npid = ev('S.mid')
    pick(lambda: page.click('#k-photo'))
    page.wait_for_selector('#ped-cv')
    page.click('#ped-save')
    ok('새 카드: 사진은 카드를 저장할 때 함께 저장된다고 알려 준다', toast('카드를 저장하면 함께 저장됩니다') and (photo_state() or {}).get('w') == 360 and ev("!LocalStore.photos()['%s']" % npid))
    ok('새 카드 저장', save())
    ok('새 카드의 사진이 함께 저장된다', ev("!!IDX.person.get('%s').photo && !!LocalStore.photos()['%s']" % (npid, npid)) and (photo_state() or {}).get('w') == 360)
    new_card()
    setv(own('name'), '사진버림')
    xpid = ev('S.mid')
    pick(lambda: page.click('#k-photo'))
    page.wait_for_selector('#ped-cv')
    page.click('#ped-save')
    toast('카드를 저장하면')
    page.click('[data-act="cancel"]')
    modal('버리기')
    ok('새 카드를 버리면 사진도 남지 않는다', ev("!LocalStore.photos()['%s'] && !DB.people.some(p => p.name === '사진버림')" % xpid))
    open_person(npid)
    menu('이 가정 모두 지우기')
    modal('가정 지우기')
    ok('사람을 지우면 사진도 지워진다', toast('지웠습니다') and ev("!LocalStore.photos()['%s']" % npid))
    open_person(pid)
    pick(lambda: page.click('#k-photo'))
    page.wait_for_selector('#ped-cv')
    page.click('#ped-save')
    toast('사진을 저장했습니다')
    page.click('.fam tbody tr:nth-child(2)')   # 다음 시험을 위해 가족(가아들)의 카드로

    section('인쇄')
    page.click('[data-act="print-card"]')
    page.wait_for_function('() => window.__printed >= 1')
    html = page.inner_html('#print')
    ok('교인기록카드 + 심방카드가 인쇄 꼴로 만들어진다', '교인기록카드' in html and '심방카드' in html and '가아들' in html and '가정 예배를 드림' in html)
    pr = ev("""(() => { const q = s => document.querySelector('#print ' + s), cols = [...document.querySelectorAll('#print .kc-t col')].map(c => c.style.width), ph = q('.kc-t .photo');
        return {cols: cols.length, same: cols.join() === KCOLS.map(w => w + '%').join(), fam: q('.kc-f col').style.width === KCOLS[0] + '%', photo: ph.rowSpan, head: [...document.querySelectorAll('#print .kc-m i')].slice(0, 4).map(i => i.textContent).join(), box: !!q('.kc-head table')}; })()""")
    ok('인쇄한 카드도 같은 세로줄 자리를 쓰고(사진 네 줄), 번호 · 작성일 · 목장 · 셀은 표 밖의 밑줄 빈칸', pr.pop('head') in ('번호,작성일,목장,셀', '번호,작성일,부서,목장') and pr == {'cols': 10, 'same': True, 'fam': True, 'photo': 4, 'box': False}, pr)
    ok('가로 A4', 'landscape' in ev("document.querySelector('#page-style').textContent"))
    ev("window.dispatchEvent(new Event('afterprint'))")

    section('가정 정리: 분가 · 옮기기 · 합치기 · 지우기')
    cD = counts()
    home = ev('S.hid')
    menu('새 가정으로 분가')
    modal('분가')
    ok('분가하면 가정이 하나 늘고 세대주가 된다', toast('분가했습니다') and counts()['h'] == cD['h'] + 1 and ev("(p => p.rel === '세대주' && p.hid !== '%s' && IDX.house.get(p.hid).address === '가상시 시험구 시험로 1')(IDX.person.get(S.mid))" % home))
    menu('다른 가정으로 옮기기')
    page.fill('#pk-q', '가나다')
    page.click(f'#pk-list [data-pk="{home}"]')
    ok('다른 가정으로 옮기면 빈 가정은 사라진다', toast('가정으로 옮겼습니다') and counts() == cD and ev("S.hid === '%s' && famOf(S.hid).length === 3" % home), counts())
    two = ev("(() => { const hs = DB.houses.filter(h => famOf(h.id).length === 1 && famOf(h.id)[0].status === '재적' && famOf(h.id)[0].dept === '청년부').slice(0, 2); return hs.map(h => ({hid: h.id, pid: famOf(h.id)[0].id, name: famOf(h.id)[0].name})); })()")
    open_person(two[0]['pid'])
    menu('다른 가정을 이 가정에 합치기')
    page.fill('#pk-q', two[1]['name'])
    page.click(f'#pk-list [data-pk="{two[1]["hid"]}"]')   # 같은 이름이 다른 가정에도 있을 수 있어 가정을 짚어 고른다
    page.wait_for_selector('#modal .modal-btns')
    modal('모름(관계는 비워 둠)' if page.locator('#modal').get_by_role('button', name='모름(관계는 비워 둠)', exact=True).count() else '합치기')   # 두 가정에 세대주가 따로 있으면 두 분의 사이를 묻는다(18차 발견 528)
    ok('합치면 한 가정이 된다', toast('합쳤습니다') and counts()['h'] == cD['h'] - 1 and ev("famOf('%s').length === 2 && !IDX.house.get('%s')" % (two[0]['hid'], two[1]['hid'])))
    open_person(two[1]['pid'])
    menu('이 사람의 기록 지우기')
    modal('이 사람 지우기')
    ok('사람 지우기', toast('지웠습니다') and counts()['p'] == cD['p'] - 1 and ev("!IDX.person.get('%s')" % two[1]['pid']))
    open_person(two[0]['pid'])
    menu('이 가정 모두 지우기')
    modal('가정 지우기')
    ok('가정 지우기', toast('지웠습니다') and counts()['h'] == cD['h'] - 2 and ev("!IDX.house.get('%s') && !S.hid" % two[0]['hid']))

    section('명단')
    page.click('.tab[data-view="roster"]')
    page.wait_for_selector('#r-table tbody tr')
    c = counts()
    IN = "inDept(p, S.side === 'e' ? EDU : ADULT)"   # 전체 계정의 명단은 지금 보는 쪽에서 시작한다
    ok('전체 명단은 (지금 보는 쪽의) 재적만', page.inner_text('#r-foot').startswith('%d명' % ev("DB.people.filter(p => p.status === '재적' && %s).length" % IN)) and page.eval_on_selector('#r-filters [data-f="dept"]', 'e => e.value') == ev("S.side === 'e' ? EDU : ADULT"), page.inner_text('#r-foot'))
    page.select_option('#r-filters [data-f="dept"]', '초등부')
    moks = ev("[...document.querySelectorAll('#r-filters [data-f=\"mok\"] option')].map(o => o.value).filter(Boolean)")
    ok('소속을 고르면 목장 목록은 그 소속의 것만', len(moks) > 0 and moks == ev("[...new Set(DB.people.filter(p => p.dept === '초등부').map(p => p.group).filter(Boolean))].sort(ko)"), moks)
    page.click('[data-act="r-preset"][data-k="todo"]')
    n_todo = ev("DB.people.filter(p => p.status === '재적' && !p.no && %s).length" % IN)
    ok('"번호 없는 카드" = 번호가 빈 재적 교인', page.inner_text('#r-foot').startswith(f'{n_todo}명') and n_todo > 0, page.inner_text('#r-foot'))
    page.click('[data-act="r-preset"][data-k="newc"]')
    page.select_option('#r-filters [data-f="dept"]', '')   # 교회 전체
    n_new = ev("DB.people.filter(p => p.status === '재적' && (p.made ? p.made.slice(0, 4) === String(YEAR()) : p.no.startsWith('%s-'))).length" % YY)
    ok('"올해 등록": 작성일이 비어 있으면 번호의 연도로 센다', page.inner_text('#r-foot').startswith(f'{n_new}명') and '다음사람' in page.inner_text('#r-table') and ev("DB.people.some(p => p.name === '다음사람' && !p.made)"), page.inner_text('#r-foot'))
    page.click('[data-act="r-preset"][data-k="out"]')
    ok('"비교인 가족"에 방금 넣은 배우자가 있다', '라마바' in page.inner_text('#r-table'))
    ev("(setPreset('gone'), renderRoster())")   # 교육부 쪽에는 단추가 없다(장년부에만)
    page.select_option('#r-filters [data-f="dept"]', '')   # 교회 전체
    ok('"이명·전출·소천"', page.locator('#r-table tbody tr').count() == ev("DB.people.filter(p => ['이명', '전출', '소천'].includes(p.status)).length"))

    section('제적 · 보관 · 복적')
    ev("(async () => { const h = H0(), h2 = H0(); DB.houses.push(h, h2); DB.people.push(Object.assign(P0(), { name: '제적시험', rel: '세대주', hid: h.id, dept: '장년부', status: '재적', phone: '010-0000-9911' }), Object.assign(P0(), { name: '제적둘째', rel: '세대주', hid: h2.id, dept: '장년부', status: '재적' })); reindex(); await commit(); })()")
    PS = lambda n: ev("(p => [p.status, p.statusDate, p.statusNote, p.note])(DB.people.find(p => p.name === '%s'))" % n)
    page.click('.tab[data-view="card"]')
    open_person(ev("DB.people.find(p => p.name === '제적시험').id"))
    menu('제적시험 — 제적')
    page.fill('#so-date', '240301')
    page.fill('#so-why', '오래 연락이 닿지 않음')
    modal('제적')
    ok('카드의 정리 → 제적: 날짜와 까닭을 적어 제적으로 바꾼다(카드는 지워지지 않는다)', toast('제적으로 바꿨습니다') and PS('제적시험') == ['제적', '2024-03-01', '오래 연락이 닿지 않음', ''], PS('제적시험'))
    page.fill('#q', '제적시험')
    page.wait_for_function("() => /찾음/.test(document.querySelector('#list-body').textContent)")
    lt = page.inner_text('#list-body')
    ok('제적한 분은 목록에서 빠지지만, 이름으로 찾으면 "재적이 아닌 분에서 찾음"으로 나온다(카드를 또 만들지 않게)', '재적이 아닌 분에서 찾음 · 1명' in lt and '제적' in lt, lt)
    page.fill('#q', '')
    page.click('.tab[data-view="roster"]')
    page.click('[data-act="r-preset"][data-k="left"]')
    page.select_option('#r-filters [data-f="dept"]', '')
    bt = page.inner_text('#r-bulk')
    ok('명단 → 제적: 제적한 분이 모여 있고, 두 해 넘은 분을 한꺼번에 고를 수 있다', '제적시험' in page.inner_text('#r-table') and '제적한 지 두 해가 넘었거나 날짜가 없는 분' in bt, bt)
    page.click('[data-act="r-pick-old"]')
    n_old = ev("S.r.picked.size")
    ev("(() => { S.r.picked = new Set([DB.people.find(p => p.name === '제적시험').id]); drawRoster(); })()")
    page.click('[data-act="r-stand"][data-op="keep"]')
    modal('보관')
    ok('고른 분을 "보관으로": 제적한 날 · 까닭은 그대로 두고 상태만 보관으로', toast('1명을 보관으로 옮겼습니다') and n_old >= 1 and PS('제적시험') == ['보관', '2024-03-01', '오래 연락이 닿지 않음', ''], (n_old, PS('제적시험')))
    page.click('[data-act="r-preset"][data-k="kept"]')
    page.select_option('#r-filters [data-f="dept"]', '')
    ok('명단 → 보관에 나온다', '제적시험' in page.inner_text('#r-table') and page.locator('#r-table tbody tr').count() == ev("DB.people.filter(p => p.status === '보관').length"))
    page.click('.tab[data-view="card"]')
    page.check('#f-gone')
    page.click('#seg-mode [data-mode="person"]')
    r1 = ev("[...document.querySelectorAll('#list-body .li b')].some(b => b.textContent === '제적시험')")
    page.fill('#q', '제적시험')
    page.wait_for_function("() => /찾음/.test(document.querySelector('#list-body').textContent)")
    lt = page.inner_text('#list-body')
    ok('보관해 둔 분은 "재적 아닌 분 포함"을 켜도 목록에 나오지 않고, 이름으로 찾으면 "보관해 둔 분에서 찾음"으로 나온다', not r1 and '보관해 둔 분에서 찾음 · 1명' in lt, (r1, lt))
    page.click('#list-body .li')
    page.wait_for_selector('.card.ro')
    menu('제적시험 — 제적 명단으로 되돌리기')
    ok('보관 → 제적 명단으로 되돌리기', toast('제적 명단으로 되돌렸습니다') and PS('제적시험')[:3] == ['제적', '2024-03-01', '오래 연락이 닿지 않음'], PS('제적시험'))
    menu('제적시험 — 복적')
    modal('복적')
    r = PS('제적시험')
    ok('복적: 다시 재적으로. 제적한 날과 까닭은 기타 칸에 남긴다', toast('복적했습니다') and r[:3] == ['재적', '', ''] and r[3] == '복적 %s(제적 2024-03-01, 오래 연락이 닿지 않음)' % ev('today()'), r)
    page.fill('#q', '')
    page.uncheck('#f-gone')
    page.click('#seg-mode [data-mode="house"]')
    page.click('.tab[data-view="roster"]')
    page.click('[data-act="r-preset"][data-k="all"]')
    page.select_option('#r-filters [data-f="dept"]', '')
    ev("(() => { S.r.picked = new Set(DB.people.filter(p => /^제적(시험|둘째)$/.test(p.name)).map(p => p.id)); drawRoster(); })()")
    page.click('[data-act="r-stand"][data-op="out"]')
    page.fill('#so-why', '한꺼번에')
    modal('제적')
    ok('명단에서 여러 명을 골라 한꺼번에 제적', toast('2명을 제적으로 바꿨습니다') and PS('제적시험')[0] == '제적' and PS('제적둘째')[:3] == ['제적', '', '한꺼번에'], (PS('제적시험'), PS('제적둘째')))
    ev("(async () => { DB.people = DB.people.filter(p => !/^제적(시험|둘째)$/.test(p.name)); reindex(); await commit(); })()")
    ev("(setPreset('gone'), renderRoster())")   # 교육부 쪽에는 단추가 없다(장년부에만)
    page.select_option('#r-filters [data-f="dept"]', '')
    page.click('[data-act="r-preset"][data-k="all"]')
    page.select_option('#r-filters [data-f="dept"]', '청년부')
    ok('소속으로 추리기', page.locator('#r-table tbody tr').count() == ev("DB.people.filter(p => p.status === '재적' && p.dept === '청년부').length"))
    page.fill('#r-filters [data-f="age1"]', '20')
    page.fill('#r-filters [data-f="age2"]', '25')
    ok('나이로 추리기', page.locator('#r-table tbody tr').count() == ev("DB.people.filter(p => p.status === '재적' && p.dept === '청년부' && ageOf(p.birth) !== '' && ageOf(p.birth) >= 20 && ageOf(p.birth) <= 25).length"))
    page.fill('#r-filters [data-f="age1"]', '')
    page.fill('#r-filters [data-f="age2"]', '')
    page.locator('#r-table [data-pick]').nth(0).check()
    page.locator('#r-table [data-pick]').nth(1).check()
    ok('고르면 "한꺼번에 바꾸기"가 나온다', page.is_visible('#r-bulk') and '2명 고름' in page.inner_text('#r-bulk'))
    page.select_option('#bk-key', 'mok')
    page.fill('#bk-val', '시험 목장')
    page.click('[data-act="r-bulk"]')
    modal('바꾸기')
    ok('한꺼번에 바꾸기', toast('2명을 바꿨습니다') and ev("DB.people.filter(p => p.group === '시험 목장').length") == 2)
    page.click('[data-act="r-print"]')
    page.wait_for_function("() => document.querySelector('#print').innerHTML.includes('plist')")
    ok('명단 인쇄', '전체 명단 (청년부)' in page.inner_text('#print') or '전체 명단 (청년부)' in page.inner_html('#print'))
    ev("window.dispatchEvent(new Event('afterprint'))")
    with page.expect_download() as d:
        page.click('[data-act="r-xlsx-m"]'); page.locator('#pop-menu button', has_text='보이는 칸').click()
    fn = d.value.suggested_filename
    ok('엑셀로 받기', fn.startswith('교적부 전체 명단 (청년부)') and fn.endswith(('.xlsx', '.csv')), fn)
    print(f'    (받은 파일: {fn})')
    page.check('#r-table tbody tr:first-child [data-pick]')
    one = page.inner_text('#r-table tbody tr:first-child .lk')
    page.click('[data-act="r-print"]')
    page.wait_for_function("() => document.querySelector('#print').innerHTML.includes('고른 1명')")
    ok('표에서 고른 사람이 있으면 그 사람만 인쇄된다', ev("document.querySelectorAll('#print .plist tbody tr').length") == 1 and '고른 1명만' in page.inner_text('#r-bulk'))
    ev("window.dispatchEvent(new Event('afterprint'))")
    page.click('[data-act="r-cards"]')
    mt = page.inner_text('#modal')
    ok('교적 카드 인쇄는 무엇이 몇 장 나오는지 알려 주고, 뒷면(심방카드)을 넣을지 고르게 한다', all(x in mt for x in ('교적 카드 1장', '고른 1명', '가족사항', '앞면만 인쇄', '뒷면까지 인쇄')), mt)
    modal('앞면만 인쇄')
    page.wait_for_function("() => document.querySelector('#print').innerHTML.includes('교인기록카드')")
    html = page.inner_html('#print')
    ok('고른 사람 자신의 카드가 앞면만 인쇄된다', html.count('<div class="pt">교인기록카드</div>') == 1 and '심방카드' not in html and '교적 상태' not in html and f'<td class="l"><b>{one}</b>' in html, html[:300])
    ev("window.dispatchEvent(new Event('afterprint'))")
    page.click('[data-act="r-cards"]')
    modal('뒷면까지 인쇄')
    page.wait_for_function("() => document.querySelector('#print').innerHTML.includes('교적 상태')")
    ok('뒷면까지 고르면 소속 · 교적 상태 · 심방표가 따라 나온다', page.inner_html('#print').count('<div class="pt">교인기록카드</div>') == 1)
    ev("window.dispatchEvent(new Event('afterprint'))")
    page.click('[data-act="r-unpick"]')
    page.click('[data-act="r-cards"]')
    modal('앞면만 인쇄')
    page.wait_for_function("() => document.querySelector('#print').innerHTML.includes('교인기록카드')")
    ok('명단에 나온 가정을 교적 카드로 한꺼번에 인쇄', page.inner_html('#print').count('<div class="pt">교인기록카드</div>') == ev("new Set(rosterRows().map(p => p.hid)).size"))
    ev("window.dispatchEvent(new Event('afterprint'))")
    page.click('#r-table .lk')
    page.wait_for_selector('.card.ro')
    ok('명단에서 이름을 누르면 카드가 열린다', ev("S.view === 'card' && !!S.hid"))

    section('현황')
    page.click('.tab[data-view="stats"]')
    tiles = page.locator('.tile b').all_inner_texts()
    c = counts()
    ok('위쪽의 가정 수도 현황과 같은 기준(재적 교인이 있는 가정)', page.inner_text('#top-info') == '%s 재적 %d명 · %s가정' % (side_now()[0], side_now()[1], tiles[1]), page.inner_text('#top-info'))
    ok('재적 · 가정 · 세례교인 수(지금 보는 쪽)', tiles[:3] == [str(side_now()[1]), str(side_now()[2]), str(ev("DB.people.filter(p => p.status === '재적' && sideOf(p) === S.side && BAPTIZED.includes(p.faith.replace(/\\(.*$/, ''))).length"))] and page.inner_text('#top-info') == '%s 재적 %d명 · %d가정' % tuple(side_now()), tiles)
    ok('소속별 합계가 재적과 같다', ev("statsData().dept.reduce((s, r) => s + r.n, 0)") == side_now()[1] and ev("(w => w.a + w.e === w.n)(statsData().whole)") and ev("statsData().whole.n") == c['a'])
    page.click('[data-act="s-print"]')
    page.wait_for_function("() => document.querySelector('#print').innerHTML.includes(' 현황</div>')")
    ok('현황 인쇄: 제목은 화면과 같은 쪽(장년부 · 교육부) 현황 — 15차 발견 423', ev("document.querySelector('#print .pt').textContent") == ev("DB.church") + ' ' + side_now()[0] + ' 현황', ev("document.querySelector('#print .pt').textContent"))
    ev("window.dispatchEvent(new Event('afterprint'))")

    section('자료: 백업 · 목록 · 모두 지우기 · 불러오기')
    (page.click('#more'), page.click('.tab[data-view="set"]'))
    ok('설정 화면: 관리자에게는 사용자 승인이 맨 앞(15차 발견 418) · 월간 계획 · 고르는 목록(전체를 보는 분에게만 보이는 탭)', page.inner_text('.page-head h1') == '설정' and page.locator('.panel h2').all_inner_texts() == (['사용자 승인', '월간 계획 (구글 캘린더)', '고르는 목록'] if ev('ME.admin') else ['월간 계획 (구글 캘린더)', '고르는 목록', '사용자 승인']), page.locator('.panel h2').all_inner_texts())
    st = page.inner_text('#p-staff')
    ok('체험판의 사용자 승인: 가상 사람(example.com)만 · 기다리는 분 · 승인된 분 · 공용 계정 안내', '승인을 기다리는 분 1' in st and '새로 온 가상 전도사' in st and '가상 교육전도사' in st and '초등부 · 중고등부' in st and '공용 계정 닫기' in st and '공용 계정(bible)' in st and 'kid' not in st and '@centralbible.net' not in st, st[:300])
    ok('체험판에서도 오른쪽 위 프로필을 미리 볼 수 있다(이름 첫 글자)', page.is_visible('#me') and page.inner_text('#me .me-av') == '체' and page.inner_text('#me .me-nm') == '체험하는 나', page.inner_text('#me'))
    ok('기다리는 분이 있으면 설정 탭에 점이 찍힌다 · 내 줄에는 바꾸기 · 지우기가 없다', ev("document.querySelector('.tab[data-view=\"set\"]').classList.contains('dot')") and ev("[...document.querySelectorAll('#p-staff .srow')].filter(r => r.textContent.includes('나demo@example.com')).every(r => !r.querySelector('[data-act]'))"))
    page.click('#p-staff [data-act="u-ok"]')
    ok('범위를 고르지 않고 승인하면 막는다', toast('전체나 부서를 하나 이상') and ev("LocalStore.adm().ask['new.e@example.com'] !== undefined"))
    page.check('#p-staff .scope[data-key="new.e@example.com"] input[value="청년부"]')
    ok('부서만 고르면 관리자 칸은 꺼진 채 고를 수 없다', page.is_disabled('#p-staff .scope[data-key="new.e@example.com"] [data-sc="admin"]'))
    page.check('#p-staff .scope[data-key="new.e@example.com"] [data-sc="all"]')
    ok('전체를 켜면 부서 칸이 꺼지고 관리자를 고를 수 있다', page.is_disabled('#p-staff .scope[data-key="new.e@example.com"] input[value="청년부"]') and not page.is_checked('#p-staff .scope[data-key="new.e@example.com"] input[value="청년부"]') and page.is_enabled('#p-staff .scope[data-key="new.e@example.com"] [data-sc="admin"]'))
    page.uncheck('#p-staff .scope[data-key="new.e@example.com"] [data-sc="all"]')
    page.check('#p-staff .scope[data-key="new.e@example.com"] input[value="청년부"]')
    page.check('#p-staff .scope[data-key="new.e@example.com"] input[value="중고등부"]')
    page.click('#p-staff [data-act="u-ok"]')
    ok('두 부서로 승인하면 요청이 승인 명단으로 옮겨진다', toast('승인했습니다') and ev("(a => !a.ask['new.e@example.com'] && JSON.stringify(a.staff['new.e@example.com'].depts) === JSON.stringify(['청년부', '중고등부']) && a.staff['new.e@example.com'].all === false && a.staff['new.e@example.com'].by === '체험하는 나')(LocalStore.adm())") and '승인을 기다리는 분' not in page.inner_text('#p-staff') and not ev("document.querySelector('.tab[data-view=\"set\"]').classList.contains('dot')"))
    page.click('#p-staff .srow:has-text("new.e@example.com") [data-act="u-edit"]')
    page.wait_for_selector('#modal .scope')
    page.check('#modal [data-sc="all"]')
    page.check('#modal [data-sc="admin"]')
    page.fill('#u-ed-name', '새 가상 부목사')
    modal('저장')
    ok('바꾸기: 이름과 범위(전체 · 관리자)를 바꾼다', toast('바꿨습니다') and ev("(d => d.name === '새 가상 부목사' && d.all && d.admin && !d.depts.length)(LocalStore.adm().staff['new.e@example.com'])"))
    page.click('#p-staff .srow:has-text("pastor.c@example.com") [data-act="u-del"]')
    page.wait_for_selector('#modal:not([hidden])')
    ok('지우기 전에 묻고, 콘솔에서 계정도 지우라고 · 인쇄물은 따로 돌려받으라고 알린다', 'Authentication' in page.inner_text('#modal') and '인쇄물' in page.inner_text('#modal'))
    modal('승인 지우기')
    ok('승인을 지운다', toast('승인을 지웠습니다') and 'pastor.c@example.com' not in ev("Object.keys(LocalStore.adm().staff).join()"))
    page.click('#p-staff details.how summary')
    page.fill('#u-new-em', 'Typed.Person@Example.com')
    page.fill('#u-new-name', '미리 승인')
    page.check('#p-staff .scope[data-key="@new"] input[value="영유치부"]')
    page.click('#p-staff [data-act="u-add"]')
    ok('이메일로 미리 승인(소문자로 저장)', toast('승인했습니다') and ev("(d => !!d && d.name === '미리 승인' && d.depts[0] === '영유치부')(LocalStore.adm().staff['typed.person@example.com'])"))
    page.click('#p-staff [data-act="u-close"]')
    modal('공용 계정 닫기')
    ok('공용 계정 닫기: 닫혔다고 보이고 단추가 없어진다', toast('공용 계정을 닫았습니다') and '닫혔습니다' in page.inner_text('#p-staff') and page.locator('#p-staff [data-act="u-close"]').count() == 0)
    ev("LocalStore.admReset()")
    page.fill('#ls-depts', ev("DB.lists.depts.join(', ')") + ', 새가족부')
    page.click('[data-act="d-lists"]')
    ok('고르는 목록 고치기(설정)', toast('목록을 저장했습니다') and ev("DB.lists.depts.includes('새가족부')") and ev("S.view") == 'set')
    go_data()
    r = [[g.locator('h2').inner_text(), g.locator('h3').all_inner_texts()] for g in page.locator('.dgrp').all()]
    ok('하는 일로 묶는다: 전도회 · 불러오기 · 정리 · 백업 · 지우기', r == [['전도회', ['전도회 채우기']], ['자주 쓰는 것', ['목장편성표', '환우 명단', '실물 카드 스캔']], ['교적 카드를 만드는 것', ['교적 명단 (엑셀)', '주일학교 학생 명단 (한글)']], ['교육부에서 보낸 것', ['수정 요청']], ['확인할 것', ['관계가 비었거나 맞지 않는 가족', '나이와 부서가 맞지 않는 분', '카드가 두 장으로 보이는 분', '교인이 아닌 분이 세대주인 가정']], ['다듬기', ['가정 합치기', '가져온 자료 다듬기']], ['백업', ['백업 받기', '백업 불러오기']], ['지우기', ['모두 지우기']]], r)
    with page.expect_download() as d:
        page.click('[data-act="d-backup"]')
    ok('백업은 묻는 것 없이 바로 받는다(암호를 넣지 않는다)', not page.is_visible('#modal'))
    bpath = TMP / 'backup.json'
    d.value.save_as(str(bpath))
    b = json.loads(bpath.read_text(encoding='utf-8'))
    c = counts()
    ok('백업 파일에 모두 들어 있다', b.get('kind') == 'cbcs-gyojeok-backup' and b.get('v') == 2 and isinstance(b.get('photos'), dict) and [len(b['db'][k]) for k in ('houses', 'people', 'visits')] == [c['h'], c['p'], c['v']] and '새가족부' in b['db']['lists']['depts'])
    ok('백업 파일 이름', d.value.suggested_filename == f"중앙성서교회 교적부 백업 {ev('today()')}.json", d.value.suggested_filename)
    ok('백업에 사진도 들어 있다', len(b['photos']) == 1 and list(b['photos'].values())[0].startswith('data:image/jpeg'))
    ok('마지막 백업 날짜가 보인다', ev('today()') in page.inner_text('.di[data-k="bk"]'))
    page.click('[data-act="d-wipe"]')
    ok('모두 지우기는 글자를 적어야 눌린다', page.is_disabled('#wipe-go'))
    page.fill('#wipe-in', '모두 지우기')
    page.click('#wipe-go')
    ok('모두 지우기', toast('모두 지웠습니다') and counts() == {'h': 0, 'p': 0, 'a': 0, 'v': 0})
    ok('모두 지우면 사진도 지워진다', ev('Object.keys(LocalStore.photos()).length') == 0)
    page.click('.tab[data-view="card"]')
    ok('빈 교적부는 무엇을 할지 알려 준다(카드가 있을 때와 같은 배치 — 숫자 자리에 새 카드 · 명단 불러오기)', '카드가 없습니다' in page.inner_text('#pane-card') and page.locator('.empty-card [data-act="new-card"]').count() == 1)
    v1 = {'kind': 'cbcs-gyojeok-backup', 'v': 1, 'saved': '2026-12-16T00:00:00.000Z', 'db': {
        'houses': [{'id': 'h1', 'no': '12', 'made': '2001-02-03', 'address': '가상시 옛구 옛길 1', 'tel': '', 'note': '가정 메모'}],
        'people': [{'id': 'p1', 'hid': 'h1', 'ord': 0, 'rel': '세대주', 'name': '옛사람', 'sex': '남', 'birth': '1950-01-01', 'regDate': '2001-02-03', 'bapDate': '1970-04-05', 'bapChurch': '옛교회', 'status': '재적'}],
        'visits': [{'id': 'v1', 'hid': 'h1', 'date': '2020-01-01', 'kind': '대심방', 'text': '내용'}], 'lists': {}}}
    (TMP / 'v1.json').write_text(json.dumps(v1, ensure_ascii=False), encoding='utf-8')
    go_data()
    page.set_input_files('#d-restore', str(TMP / 'v1.json'))
    page.wait_for_selector('#rs-go')
    page.click('#rs-go')
    modal('바꾸기')
    ok('첫 시제품의 백업도 지금 짜임으로 바꿔 넣는다', toast('백업 내용으로 바꿨습니다') and ev("(p => p.no === '12' && p.made === '2001-02-03' && p.career === '' && p.note.includes('세례 1970-04-05 옛교회') && p.note.includes('가정 메모') && DB.visits[0].text === '[대심방] 내용')(DB.people[0])"), ev('DB.people[0]'))
    (TMP / 'locked.json').write_text(ev("""async ([t, pw]) => { const e = new TextEncoder(), salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), base = await crypto.subtle.importKey('raw', e.encode(pw), 'PBKDF2', false, ['deriveKey']);
        const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']), ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, e.encode(t)));
        const b = u => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
        return JSON.stringify({ kind: 'cbcs-gyojeok-backup-locked', v: 1, alg: 'AES-GCM-256', kdf: 'PBKDF2-SHA256', iter: 600000, salt: b(salt), iv: b(iv), data: b(ct) }); }""", [bpath.read_text(encoding='utf-8'), '가상암호1234']), encoding='utf-8')
    page.set_input_files('#d-restore', str(TMP / 'locked.json'))
    page.wait_for_selector('#bk-in')
    page.fill('#bk-in', '틀린암호입니다1'); page.click('#modal [data-mv="0"]')
    page.wait_for_function("() => /암호가 맞지 않습니다/.test(document.querySelector('#modal').textContent)", timeout=20000)
    ok('잠깐 동안 암호를 걸어 받은 백업도 불러온다 — 받을 때 정한 암호를 묻고, 틀리면 다시 묻는다', page.is_visible('#bk-in') and not page.is_visible('#rs-go'))
    page.fill('#bk-in', '가상암호1234'); page.click('#modal [data-mv="0"]')
    page.wait_for_selector('#rs-go', timeout=20000)
    ok('… 맞는 암호면 미리 보기', '암호를 건 백업' in page.inner_text('#pv-restore'), page.inner_text('#pv-restore')[:160])
    page.click('#rs-x')
    page.set_input_files('#d-restore', str(bpath))
    page.wait_for_selector('#rs-go')
    ok('불러오기 전에 몇 가정 · 몇 명 · 사진 몇 장인지 보여 준다', f"{c['h']}가정 · {c['p']}명" in page.inner_text('#pv-restore') and '사진 1장' in page.inner_text('#pv-restore'), page.inner_text('#pv-restore')[:120])
    page.click('#rs-go')
    ok('지금 자료가 있으면 먼저 백업 받을지 묻는다', page.locator('#modal').get_by_role('button', name='지금 것을 백업 받고 바꾸기', exact=True).count() == 1)
    modal('그냥 바꾸기')
    ok('백업으로 되돌리기', toast('백업 내용으로 바꿨습니다') and counts() == c and ev("DB.people.some(p => p.name === '가나다') && DB.lists.depts.includes('새가족부')"), counts())
    ok('미리 보기에 사진 수가 나오고, 되돌리면 사진도 돌아온다', ev("(p => !!p.photo && !!LocalStore.photos()[p.id])(DB.people.find(p => p.name === '가나다'))"))
    page.set_input_files('#d-restore', str(TMP / 'x.txt') if (TMP / 'x.txt').write_text('{"a":1}') else '')
    ok('다른 파일은 받지 않는다', toast('교적부 백업 파일이 아닙니다'))

    section('예전 교적 엑셀(약 5년 전 칸 이름) 가져오기 — 붙여넣기')
    c = counts()
    tsv = '전체\n' + '\t'.join(OLD_HEAD) + '\n' + '\n'.join('\t'.join(r) for r in old_rows('엑셀'))
    page.fill('#d-paste', tsv)
    page.wait_for_selector('#pv-xls [data-go]')
    pv = page.inner_text('#pv-xls')
    ok('칸 이름을 모두 알아듣는다(모르는 칸 없음)', '알아보지 못해' not in pv, pv[:300])
    ok('미리 보기: 3가정 · 7명', '3가정 · 7명' in pv, pv[:120])
    page.click('#pv-xls [data-go]')
    ok('가져오기', toast('가져왔습니다'))
    g = ev("""(() => { const P = n => DB.people.find(p => p.name === n), F = n => famOf(P(n).hid).map(p => p.name), o = {};
        for (const n of ['엑셀하나', '엑셀두리', '엑셀세나', '엑셀네모', '엑셀배우', '엑셀다섯', '엑셀아빠']) o[n] = P(n) || null;
        return {o, fam1: F('엑셀하나'), fam4: F('엑셀네모'), fam5: F('엑셀다섯'), h1: IDX.house.get(P('엑셀하나').hid), vis: (IDX.vis.get(P('엑셀하나').hid) || []).map(v => v.date), c: {h: DB.houses.length, p: DB.people.length}}; })()""")
    o = g['o']
    ok('가정 3 · 사람 7이 늘었다', g['c'] == {'h': c['h'] + 3, 'p': c['p'] + 7}, g['c'])
    ok('신앙세대주가 같으면 한 가정(주소가 빈 줄도)', g['fam1'] == ['엑셀하나', '엑셀두리', '엑셀세나'], g['fam1'])
    a = o['엑셀하나']
    ok('본인 → 세대주, 생년/월/일 → 생년월일, 교회직분 · 그룹 · 그룹직책', [a['rel'], a['birth'], a['office'], a['group'], a['dept'], a['faith'], a['guide'], a['made']]
       == ['세대주', '1960-03-05', '장로', '3구역', '장년부', '세례(1980)', '김인도', '2015-01-02'], a)
    ok('카드에서 뺀 칸(E-mail · 봉사기관 · 수상경력 · 직위 · 직장 전화 · 학력)은 가져오지 않는다', all(q[k] == '' for q in o.values() for k in ('email', 'service', 'career', 'pos', 'jobTel', 'edu')), a)
    ok('엑셀이 앞의 0을 떼어 버린 전화번호를 되살린다(핸드폰 · 집 전화)', a['phone'] == '010-0000-1234' and g['h1']['tel'] == '02-0000-1111' and g['h1']['address'] == '가상시 엑셀구 엑셀로 10', (a['phone'], g['h1']))
    ok('집례일 → 신급 칸에 "세례(1980)"(연도만). 메모 · 특이사항 · 가족관계 → 기타. 수상경력 칸에는 넣지 않는다', a['faith'] == '세례(1980)' and a['career'] == '' and '세례 1980' not in a['note'] and all(t in a['note'] for t in ('메모A', '특이A', '가족관계: 처(64) 자(30)')), (a['faith'], a['career'], a['note']))
    ok('최근심방일 → 심방카드 한 줄', g['vis'] == ['2021-05-06'], g['vis'])
    ok('양/음', o['엑셀두리']['lunar'] is True and a['lunar'] is False)
    ok('청년 그룹은 청년부, 부 · 모가 이미 가족이면 따로 만들지 않는다', o['엑셀세나']['dept'] == '청년부' and '부:' not in o['엑셀세나']['note'], o['엑셀세나'])
    b2 = o['엑셀배우']
    ok('배우자 칸에만 있는 사람은 가족사항 줄(비교인)로', g['fam4'] == ['엑셀네모', '엑셀배우'] and [b2['rel'], b2['sex'], b2['status'], b2['phone'], b2['dept']] == ['배우자', '여', '비교인', '010-0000-5555', ''], b2)
    ok('태어난 해만 있어도 받는다', o['엑셀네모']['birth'] == '1975' and o['엑셀네모']['dept'] == '장년부', o['엑셀네모'])
    d5, pa = o['엑셀다섯'], o['엑셀아빠']
    ok('부(연락처) → 가족사항 줄, 이름 없는 모 연락처 → 기타', g['fam5'] == ['엑셀다섯', '엑셀아빠'] and [pa['rel'], pa['sex'], pa['status'], pa['phone']] == ['부', '남', '비교인', '010-0000-6666'] and '모: 010-0000-7777' in d5['note'] and d5['dept'] == '중고등부', (d5, pa))
    go_data()
    page.fill('#d-paste', tsv)
    page.wait_for_selector('#pv-xls [data-go]')
    page.click('#pv-xls [data-go]')
    toast('가져왔습니다')
    ok('같은 명단을 또 가져와도 생년월일까지 같은 사람은 늘지 않는다', ev("['엑셀하나', '엑셀두리', '엑셀세나', '엑셀다섯'].every(n => DB.people.filter(p => p.name === n).length === 1)"))
    Y0 = TODAY().year
    rule = [['그룹', '이름', '성별', '생년', '월', '일', '신앙세대주', '세대주와의관계', '지번 주소', '배우자', '배우자 교인구분'],
            ['7구역', '청룰하나', '남', str(Y0 - 25), '3', '3', '청룰하나', '본인', '가상시 규칙구 규칙로 1', '', ''],
            ['7구역', '청룰두리', '남', str(Y0 - 30), '3', '3', '청룰두리', '본인', '가상시 규칙구 규칙로 2', '청룰배우', '비교인'],
            ['유치부', '청룰세나', '여', str(Y0 - 10), '3', '3', '청룰세나', '본인', '가상시 규칙구 규칙로 3', '', ''],
            ['청년2부', '청룰네모', '여', str(Y0 - 41), '3', '3', '청룰네모', '본인', '가상시 규칙구 규칙로 4', '', ''],
            ['청년2부', '청룰다섯', '남', str(Y0 - 22), '3', '3', '청룰다섯', '본인', '가상시 규칙구 규칙로 5', '', '']]
    go_data()
    page.fill('#d-paste', '\n'.join('\t'.join(r) for r in rule))
    page.wait_for_selector('#pv-xls [data-go]')
    pv = page.inner_text('#pv-xls')
    page.click('#pv-xls [data-go]')
    toast('가져왔습니다')
    got = ev("Object.fromEntries(['청룰하나', '청룰두리', '청룰세나', '청룰네모', '청룰다섯'].map(n => { const p = DB.people.find(x => x.name === n); return [n, [p.dept, p.group, p.note.includes('예전 그룹')]]; }))")
    ok('예전 엑셀: 소속은 지금 나이로(만 19~39세 미혼은 청년부, 배우자 칸이 있으면 장년부), 맞지 않는 예전 그룹은 기타로', got == {'청룰하나': ['청년부', '', True], '청룰두리': ['장년부', '7구역', False],
       '청룰세나': ['초등부', '', True], '청룰네모': ['장년부', '', True], '청룰다섯': ['청년부', '청년2부', False]} and '지금 나이로 소속을 정했습니다' in pv, (got, pv[-300:]))
    go_data()
    page.fill('#d-paste', '성명 없음\t주소\n가\t나')
    page.wait_for_selector('#pv-xls .pv.w')
    ok('이름 칸이 없으면 알려 준다', '"이름" 칸을 찾지 못했습니다' in page.inner_text('#pv-xls'))
    page.fill('#d-paste', '')

    section('예전 교적 엑셀 — 깨지기 쉬운 경우(동명이인 · 갈라지는 가족 · 겹치는 줄 · 전화 · 날짜 · 다시 가져오기)')
    R = lambda **k: [k.get(h, '') for h in OLD_HEAD]
    A = lambda n: f'가상시 깨짐구 깨짐로 {n}'
    def G(name, n, **k):   # 따로 적지 않으면 1980-01-02생, 본인, 3구역
        d = {'그룹': '3구역', '이름': name, '성별': '남', '생년': '1980', '월': '1', '일': '2', '양/음': '양', '신앙세대주': name, '세대주와의관계': '본인', '지번 주소': A(n)}
        d.update(k)
        return R(**d)
    Yn = TODAY().year
    hard = [
        G('깨같음', 5, 생년='1962'), G('깨같음', 5, 생년='1973', 세대주와의관계=''),                                              # 이름 같은 세대주, 같은 주소, 생일 다름 → 두 가정
        G('깨첫째', 9, 신앙세대주='깨없는', 세대주와의관계='아들'), G('깨둘째', 9, 신앙세대주='깨없는', 세대주와의관계='딸'),              # 세대주가 명단에 없음
        G('깨병합', 43), G('깨병짝', 43, 신앙세대주='', 세대주와의관계='배우자'),                                                    # 신앙세대주 칸을 세로로 합친 두 줄(아래에서 합침)
        G('깨주인', 45, 세대주와의관계=''), G('깨빈칸', 45, 신앙세대주='', 세대주와의관계='아들'),                                      # 가족 한 줄만 세대주 칸이 빔
        G('깨본남', 13, 배우자='깨본여', 배우자연락처='010-0000-0014'), G('깨본여', 13, 성별='여', 배우자='깨본남', 배우자연락처='010-0000-0013'),   # 부부가 각자 본인
        G('깨한집', 16, **{'배우자': '깨함께', '배우자연락처': '010-0000-0171', '부(연락처)': '깨부모 010-0000-0181', '모(연락처)': '깨엄마 010-0000-0191'}),
        G('깨함께', 16, 성별='여', 신앙세대주='깨한집', 세대주와의관계='배우자'), G('깨부모', 16, 생년='1950', 신앙세대주='깨한집', 세대주와의관계='부'), G('깨엄마', 16, 성별='여', 생년='1952', 신앙세대주='깨한집', 세대주와의관계='모'),
        G('깨두칸', 22, 생년='85', 월='', 일=''), G('깨한자', 23, **{'양/음': '陰'}), G('깨띄움', 25, 핸드폰='010 0000 0025'), G('깨복수', 24, 핸드폰='010-0000-0024, 010-0000-0124'),
        G('깨점날', 29, 집례일='2020. 3. 7.', 최초입력일='2021. 1. 1.', 최근심방일='2021. 7. 23.', 신급='세례'), G('깨입교', 47, 신급='입교', 집례일='2020-03-07'),
        G('깨완전', 34, 핸드폰='010-0000-0034'), G('깨완전', 34, 핸드폰='010-0000-0034'),                                         # 똑같은 줄 둘
        G('깨누락', 36, 핸드폰='010-0000-0036'), G('깨누락', 36, 핸드폰='010-0000-0036', 생년='', 월='', 일=''),                     # 한 줄은 생일이 빔
        G('깨표기', 41, **{'지번 주소': '가상시 솔길 41 101동 1502호'}), G('깨표짝', 41, 성별='여', 신앙세대주='깨표기', 세대주와의관계='배우자', **{'지번 주소': '가상시 솔길 41 101-1502'}),
        G('깨집사', 51, 생년=str(Yn - 30), 교회직분='집사'), G('깨미혼', 52, 생년=str(Yn - 30), 교회직분='성도'),                      # 집사는 마흔이 안 되어도 장년부
        G('깨연도', 20, 생년='1965', 월='', 일=''), G('깨참조', 15, **{'배우자': '깨배필', '배우자 교인구분': '교인', '부(연락처)': '깨부친 010-0000-0152'}),
    ]
    try:
        b64 = ev("""async rows => { const X = await loadXLSX(), wb = X.utils.book_new(), aoa = [['2021년 교적 가상 자료'], ...rows], hd = aoa[1], nc = hd.indexOf('이름'), hc = hd.indexOf('신앙세대주'), ws = X.utils.aoa_to_sheet(aoa);
            const i = aoa.findIndex(r => r[nc] === '깨병합'); delete ws[X.utils.encode_cell({r: i + 1, c: hc})];
            ws['!merges'] = [{s: {r: 0, c: 0}, e: {r: 0, c: hd.length - 1}}, {s: {r: i, c: hc}, e: {r: i + 1, c: hc}}];
            X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([['표지']]), '표지'); X.utils.book_append_sheet(wb, ws, '전체');
            return X.write(wb, {bookType: 'xlsx', type: 'base64'}); }""", [OLD_HEAD] + hard)
    except Exception as e:
        b64 = None
        print('    (엑셀 도구를 받지 못해 건너뜀: %s)' % str(e)[:80])
    if b64:
        (TMP / 'hard.xlsx').write_bytes(base64.b64decode(b64))
        go_data()
        c = counts()
        page.set_input_files('#d-xls', str(TMP / 'hard.xlsx'))
        page.wait_for_selector('#pv-xls [data-go]')
        pv = page.inner_text('#pv-xls')
        ok('미리 보기는 처음 몇 줄이 아니라 가정마다 묶인 대로 모두 보여 준다', page.locator('#pv-xls .pv-all tbody tr').count() == ev("document.querySelectorAll('#pv-xls .pv-all tbody tr.hd').length") + page.locator('#pv-xls .pv-all tbody tr:not(.hd)').count()
           and page.locator('#pv-xls .pv-all tbody tr').count() > 20 and '깨참조' in pv and '한 사람으로 합쳤습니다' in pv and '한 가정으로 합쳤습니다' in pv and '명단에 줄이 없습니다' in pv, pv[:400])
        page.click('#pv-xls [data-go]')
        toast('가져왔습니다')
        g = ev("""(() => { const P = n => DB.people.filter(p => p.name === n), fam = n => famOf(P(n)[0].hid).map(p => p.name + ':' + p.rel), one = n => P(n)[0];
            return { same: P('깨같음').map(p => [p.birth, p.rel, famOf(p.hid).length]).sort(), lost: [fam('깨첫째'), one('깨첫째').note],
              merged: fam('깨병합'), blank: fam('깨주인'), couple: [fam('깨본남'), one('깨본남').phone, one('깨본여').phone, P('깨본남').length + P('깨본여').length],
              tels: [fam('깨한집'), one('깨함께').phone, one('깨부모').phone, one('깨엄마').phone],
              yy: one('깨두칸').birth, lunar: one('깨한자').lunar, sp: one('깨띄움').phone, two: [one('깨복수').phone, one('깨복수').note],
              dates: [one('깨점날').faith, one('깨점날').career, one('깨점날').made, (IDX.vis.get(one('깨점날').hid) || []).map(v => v.date)], rite: one('깨입교').faith,
              dup: [P('깨완전').length, P('깨누락').length, one('깨누락').birth], addr: fam('깨표기'), dept: [one('깨집사').dept, one('깨미혼').dept],
              ref: fam('깨참조'), n: {h: DB.houses.length, p: DB.people.length, v: DB.visits.length} }; })()""")
        ok('이름이 같아도 생년월일이 다른 세대주는 다른 가정(같은 주소여도)', g['same'] == [['1962-01-02', '세대주', 1], ['1973-01-02', '세대주', 1]], g['same'])
        ok('세대주가 명단에 없으면 가족은 한 가정으로 묶고 세대주 이름을 기타에 남긴다', g['lost'][0] == ['깨첫째:아들', '깨둘째:딸'] and '세대주 깨없는(명단에 없음)' in g['lost'][1], g['lost'])
        ok('세로로 합친 신앙세대주 칸 · 한 줄만 빈 세대주 칸도 한 가정', g['merged'] == ['깨병합:세대주', '깨병짝:배우자'] and g['blank'] == ['깨주인:세대주', '깨빈칸:아들'], [g['merged'], g['blank']])
        ok('서로 배우자로 적은 두 "본인"은 한 가정, 배우자 연락처도 채운다', g['couple'] == [['깨본남:세대주', '깨본여:배우자'], '010-0000-0013', '010-0000-0014', 2], g['couple'])
        ok('배우자 · 부 · 모가 명단에도 있으면 따로 만들지 않고 빈 연락처를 채운다', g['tels'] == [['깨한집:세대주', '깨함께:배우자', '깨부모:부', '깨엄마:모'], '010-0000-0171', '010-0000-0181', '010-0000-0191'], g['tels'])
        ok('두 자리 생년 · 한자 陰 · 띄어 쓴 전화 · 한 칸의 두 번호', [g['yy'], g['lunar'], g['sp'], g['two'][0]] == ['1985', True, '010-0000-0025', '010-0000-0024'] and '다른 번호 010-0000-0124' in g['two'][1], [g['yy'], g['lunar'], g['sp'], g['two']])
        ok('"2020. 3. 7."처럼 띄어 쓴 날짜 · 입교 집례일(신급 칸에 연도로, 수상경력 칸은 비워 둔다)', g['dates'] == ['세례(2020)', '', '2021-01-01', ['2021-07-23']] and g['rite'] == '입교(2020)', [g['dates'], g['rite']])
        ok('한 엑셀 안의 같은 사람 두 줄은 한 사람(한 줄에 생일이 비어도)', g['dup'] == [1, 1, '1980-01-02'], g['dup'])
        ok('동 · 호수를 다르게 적어도 한 가정(101동 1502호 = 101-1502)', g['addr'] == ['깨표기:세대주', '깨표짝:배우자'], g['addr'])
        ok('집사는 마흔이 안 되어도 장년부, 같은 나이의 미혼 성도는 청년부', g['dept'] == ['장년부', '청년부'], g['dept'])
        go_data()
        page.set_input_files('#d-xls', str(TMP / 'hard.xlsx'))
        page.wait_for_selector('#pv-xls [data-go]')
        page.click('#pv-xls [data-go]')
        toast('가져왔습니다')
        n2 = ev("({h: DB.houses.length, p: DB.people.length, v: DB.visits.length, ref: famOf(DB.people.find(p => p.name === '깨참조').hid).map(p => p.name), yr: DB.people.filter(p => p.name === '깨연도').length})")
        ok('같은 엑셀을 또 가져와도 가정 · 사람 · 심방이 늘지 않는다(생년만 있는 사람, 배우자 · 부 칸에서 만든 사람 포함)', [n2['h'], n2['p'], n2['v']] == [g['n']['h'], g['n']['p'], g['n']['v']] and n2['ref'] == ['깨참조', '깨배필', '깨부친'] and n2['yr'] == 1, (g['n'], n2))

    section('예전 교적 엑셀 — 다른 사람을 합치지 않는다(이름이 같은 부자 · 같은 전화 · 가릴 수 없는 가족 · 이미 있는 가정)')
    HEAD3 = ['그룹', '이름', '성별', '생년', '월', '일', '교회직분', '신앙세대주', '세대주와의관계', '핸드폰', '지번 주소', '결혼', '특이사항']
    V = lambda n: f'가상시 검증구 검증로 {n}'
    def Q(name, n, by='', rel='본인', head=None, tel='', wed='', memo='', addr=None):
        return ['', name, '남', by, '1' if by else '', '1' if by else '', '', name if head is None else head, rel, ('010-0000-' + tel) if tel else '', V(n) if addr is None else addr, wed, memo]
    def paste(rows, go=True):
        go_data()
        page.fill('#d-paste', '\n'.join('\t'.join(r) for r in [HEAD3] + rows))
        page.wait_for_selector('#pv-xls [data-go]')
        pv = page.inner_text('#pv-xls')
        if go:
            page.click('#pv-xls [data-go]')
            toast('가져왔습니다')
        return pv
    fam3 = lambda n: ev("(n => DB.people.filter(p => p.name === n).map(p => [p.birth, p.rel, p.phone.slice(-4), famOf(p.hid).map(x => x.name + ':' + x.rel).join(' ')]).sort())('%s')" % n)
    pv = paste([
        Q('검반쪽', 101, '1960', tel='0101'), Q('검반쪽', 101, rel='아들', head='검반쪽', tel='0102'),          # 이름이 같은 부자, 아버지만 생일
        Q('검무일', 103, tel='0105'), Q('검무일', 103, rel='아들', head='검무일', tel='0106'),                   # 둘 다 생일 없음
        Q('검역순', 141, tel='0141', memo='부표식'), Q('검역순', 141, '1992', rel='아들', head='검역순', tel='0142', memo='자표식'),   # 아들만 생일
        Q('검공유', 104, '1970', tel='0111'), Q('검공유', 105, tel='0111'),                                     # 다른 주소, 같은 전화, 한쪽만 생일
        Q('검공폰', 143, tel='0143'), Q('검공폰', 144, tel='0143'),                                             # 다른 주소, 같은 전화, 생일 없음
        Q('검세집', 111, '1950'), Q('검세집', 112, '1960'), Q('검세집', 113, '1970'),
        Q('검세딸', 0, '2000', rel='딸', head='검세집', addr=''), Q('검확딸', 113, '2001', rel='딸', head='검세집'),   # 주소 없는 딸은 어느 집인지 가릴 수 없다
        Q('검혼인', 120, str(Yn - 30), wed='혼인'), Q('검사별', 121, str(Yn - 30), wed='사별'), Q('검미혼', 122, str(Yn - 30), wed='미혼'),
        Q('검하나', 161, '1971'), Q('검같자', 161, '2003', rel='아들', head='검하나', tel='0161'),               # 세대주가 다른 두 가정, 같은 주소, 아들 이름이 같음
        Q('검두집', 161, '1972'), Q('검같자', 161, rel='아들', head='검두집', tel='0162'),
        Q('검단독', 171, '1975'), Q('검오타', 181, '1975'),
    ], go=False)
    PLAN = "(() => { const m = /가져오면 새 가정 (\\d+) · 새로 넣는 사람 (\\d+)명/.exec(document.querySelector('#pv-xls .pv-res').textContent); return [+m[1], +m[2]]; })()"
    # 9차 발견 141: 어느 세대주의 가족인지 가릴 수 없는 줄은 기본이 보류(넣지 않음)이고, 미리 보기에서 가정을 고르거나 따로 둔다
    amb0 = [ev(PLAN), page.locator('#pv-xls .pv-amb .lv').count(), ev("document.querySelector('#pv-xls [data-amb]').value"), '보류 1줄' in page.inner_text('#pv-xls .pv-res'), ev("[...document.querySelectorAll('#pv-xls [data-amb] option')].map(o => o.textContent.slice(0, 16))")]
    ok('가릴 수 없는 가족은 기본이 보류다 — 어느 세대주의 가족인지 후보(명단의 줄 · 전화 끝 · 출생 연도로 짧게 — 15차 414)에서 고르거나 따로 둘 수 있다', amb0[:4] == [[17, 23], 1, 'skip', True] and len(amb0[4]) == 5 and amb0[4][1].startswith('12행 · ') and amb0[4][3].startswith('14행 · '), amb0)
    page.select_option('#pv-xls [data-amb]', 'alone')
    page.wait_for_function("() => /새 가정 18 · 새로 넣는 사람 24명/.test(document.querySelector('#pv-xls .pv-res').textContent)")
    plan = ev(PLAN)
    before = ev("({h: DB.houses.length, p: DB.people.length})")
    page.click('#pv-xls [data-go]')
    toast('가져왔습니다')
    after = ev("({h: DB.houses.length, p: DB.people.length})")
    ok('미리 보기의 "가져오면" 숫자가 실제로 저장된 것과 같다', [after['h'] - before['h'], after['p'] - before['p']] == plan and plan == [18, 24], (plan, before, after))
    ok('이름이 같은 부자는 생일이 한쪽에만 있어도(없어도) 두 사람으로 둔다', fam3('검반쪽') == [['', '아들', '0102', '검반쪽:세대주 검반쪽:아들'], ['1960-01-01', '세대주', '0101', '검반쪽:세대주 검반쪽:아들']]
       and [x[:3] for x in fam3('검무일')] == [['', '세대주', '0105'], ['', '아들', '0106']], [fam3('검반쪽'), fam3('검무일')])
    r = ev("DB.people.filter(p => p.name === '검역순').map(p => [p.rel, p.birth, p.phone.slice(-4), p.note, p.dept]).sort()")
    ok('아들의 생일 · 전화가 아버지 카드에 섞이지 않는다', r == [['세대주', '', '0141', '부표식', ''], ['아들', '1992-01-01', '0142', '자표식', '청년부']], r)
    ok('주소가 다른 동명이인은 전화가 같아도 한 파일 안에서는 합치지 않는다', [len(fam3('검공유')), len(fam3('검공폰')), ev("new Set(DB.people.filter(p => p.name === '검공유' || p.name === '검공폰').map(p => p.hid)).size")] == [2, 2, 4])
    r = ev("(() => { const P = n => DB.people.find(p => p.name === n), f = p => famOf(p.hid).map(x => x.name).join(' '); return [DB.people.filter(p => p.name === '검세집').map(p => p.birth.slice(0, 4) + ':' + f(p)).sort(), f(P('검세딸')), P('검세딸').note]; })()")
    ok('어느 세대주의 가족인지 가릴 수 없는 줄을 "따로 둠"으로 고르면 아무 가정에도 넣지 않고 따로 두며 기타에 적어 둔다', r[0] == ['1950:검세집', '1960:검세집', '1970:검세집 검확딸'] and r[1] == '검세딸' and '확인 필요' in r[2] and '가릴 수 없는 사람 1명: 검세딸' in pv, (r, pv[:300]))
    r = ev("['검혼인', '검사별', '검미혼'].map(n => DB.people.find(p => p.name === n).dept)")
    ok('결혼 칸: 혼인 · 사별은 장년부, "미혼"은 청년부', r == ['장년부', '장년부', '청년부'], r)
    ok('세대주가 다른 두 가정은 주소와 자녀 이름이 같아도 합쳐지지 않는다', fam3('검같자') == [['', '아들', '0162', '검두집:세대주 검같자:아들'], ['2003-01-01', '아들', '0161', '검하나:세대주 검같자:아들']], fam3('검같자'))
    pv = paste([Q('검단딸', 171, '2008', rel='딸', head='검단독')])
    r = ev("(p => [famOf(p.hid).map(x => x.name + ':' + x.rel).join(' '), p.note])(DB.people.find(p => p.name === '검단딸'))")
    ok('세대주가 이번 명단에 없어도 교적부에 이미 있으면 그 가정에 넣는다', r == ['검단독:세대주 검단딸:딸', ''] and '교적부에 이미 있어' in pv and '있던 검단독 가정에 더함' in pv, (r, pv[-300:]))
    pv = paste([Q('검오타', 181, tel='0124', memo='타가정표식'), Q('검오아', 181, '2007', rel='아들', head='검오타')], go=False)
    ok('이름 · 주소만으로 이미 있는 사람으로 본 경우는 미리 보기에서 묻는다 — 무엇을 하는지 글로 적고, 원본의 몇째 줄인지 · 주소 · 메모를 함께 보여 준다(발견 96)', '기존 카드에 이어 적을 사람을 골라 주세요 (확인할 1줄)' in pv and '체크를 풀면 새 카드를 만듭니다' in pv and '기존 카드에 연결' in pv and '명단 2행' in pv and '이미 있는 검오타 1975-01-01' in pv and page.locator('#pv-xls [data-near]').count() == 1 and '새 가정 0' in page.inner_text('#pv-xls .pv-res'), pv[:400])
    page.uncheck('#pv-xls [data-near]')
    page.wait_for_function("() => /새 가정 1 · 새로 넣는 사람 2명/.test(document.querySelector('#pv-xls .pv-res').textContent)")
    page.click('#pv-xls [data-go]')
    toast('가져왔습니다')
    r = ev("DB.people.filter(p => p.name === '검오타').map(p => [p.birth, p.phone.slice(-4), p.note, famOf(p.hid).map(x => x.name).join(' ')]).sort()")
    ok('"다른 사람"으로 표시를 끄면 이미 있던 사람은 그대로 두고 새 가정으로 넣는다', r == [['', '0124', '타가정표식', '검오타 검오아'], ['1975-01-01', '', '', '검오타']], r)

    section('예전 교적 엑셀 — 이미 있는 가족 안의 같은 이름(4차 검토: 끄면 반드시 새 사람 · 가장 잘 맞는 분 · 견줄 때는 원래 모습)')
    snap = lambda: ev("[DB.houses.length, DB.people.length, DB.visits.length]")
    who = lambda n: ev("(n => DB.people.filter(p => p.name === n).map(p => [p.birth, p.rel, p.phone.slice(-4), p.note, famOf(p.hid).map(x => x.name).join(' ')]).sort())('%s')" % n)
    near_txt = lambda: page.locator('#pv-xls .pv-near label').all_inner_texts()
    n0, o0 = snap(), who('검오타')
    pv = paste([Q('검오타', 181, tel='0124', memo='타가정표식'), Q('검오아', 181, '2007', rel='아들', head='검오타')], go=False)
    lab = near_txt()
    ok('따로 넣어 둔 동명 세대주를 다시 가져오면: 먼저 눈에 띈 분이 아니라 그 줄로 만들었던 카드로 알아본다(같은 줄이라 묻지도 않는다 — 8차 발견 119)', lab == [] and '새 가정 0 · 새로 넣는 사람 0명' in page.inner_text('#pv-xls .pv-res') and '없어지는 가정' not in pv and '채우는' not in page.inner_text('#pv-xls .pv-res'), lab)
    page.click('#pv-xls [data-go]')
    toast('가져왔습니다')
    ok('… 두 가정이 합쳐지지 않고, 1975년생 검오타의 카드에 남의 전화 · 메모가 들어가지 않는다', snap() == n0 and who('검오타') == o0 == [['', '세대주', '0124', '타가정표식', '검오타 검오아'], ['1975-01-01', '세대주', '', '', '검오타']], (snap(), n0, who('검오타')))
    n0 = snap()
    paste([Q('검하나', 161, '1971'), Q('검같자', 161, '2003', rel='아들', head='검하나', tel='0161'), Q('검두집', 161, '1972'), Q('검같자', 161, rel='아들', head='검두집', tel='0162', memo='두집표식')])
    r = ev("DB.people.filter(p => p.name === '검같자').map(p => [p.phone.slice(-4), p.note, famOf(p.hid)[0].name]).sort()")
    ok('같은 주소 두 집의 동명 자녀: 다른 집 아들이 아니라 자기 집(전화가 같은) 아들의 카드에 들어간다', r == [['0161', '', '검하나'], ['0162', '두집표식', '검두집']] and snap() == n0, r)
    paste([Q('검참조', 191, '1980'), Q('검배필', 191, rel='배우자', head='검참조', tel='0151')])
    n0 = snap()
    pv = paste([Q('검참조', 191, '1980'), Q('검배필', 191, '2013', rel='딸', head='검참조', tel='0451', memo='딸표식')], go=False)
    lab, box = near_txt(), page.locator('#pv-xls [data-near]')
    ok('견줄 때 이미 있는 사람은 원래 모습으로 보인다(없던 생년월일이 있는 것처럼 보이지 않는다) + 가져오는 사람의 관계 · 전화', len(lab) == 1 and '가져오는 검배필 2013-01-01 · 딸 · 010-0000-0451' in lab[0] and '이미 있는 검배필 (생년월일 없음) · 배우자 · 010-0000-0151 (검참조 가정)' in lab[0], lab)
    ok('같은 집인데 관계의 세대가 다르면(배우자 ↔ 딸) 합치지 않고 꺼 둔다', not box.is_checked() and '관계가 다름(배우자 ↔ 딸)' in lab[0] and '새 사람으로 넣음' in lab[0] and '새 가정 0 · 새로 넣는 사람 1명' in page.inner_text('#pv-xls .pv-res') and '있던 검참조 가정에 더함 (같은 이름이 이미 있음 — 확인)' in pv, (lab, page.inner_text('#pv-xls .pv-res')))
    box.check()
    page.wait_for_function("() => /새로 넣는 사람 0명 · 이미 있어 빈 칸만 채우는 사람 1명/.test(document.querySelector('#pv-xls .pv-res').textContent)")
    lab = near_txt()
    ok('사람이 켜면 그때만 같은 사람으로 본다(그래도 견주는 모습은 원래 것)', page.locator('#pv-xls [data-near]').is_checked() and '이미 있는 검배필 (생년월일 없음) · 배우자' in lab[0] and '2013-01-01 · 배우자' not in lab[0], lab)
    page.locator('#pv-xls [data-near]').uncheck()
    page.wait_for_function("() => /새로 넣는 사람 1명/.test(document.querySelector('#pv-xls .pv-res').textContent)")
    page.click('#pv-xls [data-go]')
    toast('가져왔습니다')
    r = ev("famOf(DB.people.find(p => p.name === '검참조').hid).map(p => [p.name, p.rel, p.birth, p.phone.slice(-4), p.note])")
    ok('"다른 사람"으로 둔 채 가져오면 배우자는 그대로, 딸이 새 사람으로 들어간다(딸의 생일이 배우자에게 가지 않는다)', r == [['검참조', '세대주', '1980-01-01', '', ''], ['검배필', '배우자', '', '0151', ''], ['검배필', '딸', '2013-01-01', '0451', '딸표식']] and snap() == [n0[0], n0[1] + 1, n0[2]], r)
    paste([Q('검참조', 191, '1980'), Q('검배필', 191, rel='배우자', head='검참조')], go=False)   # 전화를 적지 않은 줄(그 카드를 만든 줄과 다른 줄) — 닿은 가정 안의 같은 이름으로 견준다
    lab = near_txt()
    was_on = page.locator('#pv-xls [data-near]').is_checked() and '이미 있는 검배필 (생년월일 없음) · 배우자 · 010-0000-0151' in lab[0] and '새로 넣는 사람 0명' in page.inner_text('#pv-xls .pv-res')
    page.locator('#pv-xls [data-near]').uncheck()
    page.wait_for_function("() => /새로 넣는 사람 1명/.test(document.querySelector('#pv-xls .pv-res').textContent)")
    ok('생년월일로 닿은 가정 안의 같은 이름도: 켜 두면 그분(딸이 아니라 배우자), 끄면 어떤 길로도 합치지 않고 새 사람', was_on and '있던 검참조 가정에 더함' in page.inner_text('#pv-xls .pv-all') and '≠' in near_txt()[0], (lab, near_txt()))
    page.click('#pv-xls [data-x]')
    paste([Q('검아빠', 195, '1980'), Q('검막내', 196, '2015')])
    n0 = snap()
    pv = paste([Q('검아빠', 195, '1980'), Q('검막내', 195, '2015', rel='아들', head='검아빠')], go=False)
    ok('가정이 합쳐져 없어지는 것도 미리 보기에 나온다(누가 어느 가정에서 어느 가정으로)', '다른 가정에 합쳐져 없어지는 가정 1' in page.inner_text('#pv-xls .pv-res') and '검막내 가정에서 검아빠 가정으로 옮김' in pv, page.inner_text('#pv-xls .pv-res'))
    page.click('#pv-xls [data-go]')
    toast('가져왔습니다')
    ok('… 저장한 결과도 같다', snap() == [n0[0] - 1, n0[1], n0[2]] and ev("famOf(DB.people.find(p => p.name === '검아빠').hid).map(p => p.name + ':' + p.rel).join(' ')") == '검아빠:세대주 검막내:아들' and '합쳐져 없어진 가정 1' in page.inner_text('#pv-xls'))
    r = ev("""(async () => { const p = DB.people.find(x => x.name === '검세딸'), to = DB.people.find(x => x.name === '검세집' && x.birth.startsWith('1970')); const before = p.note; await movePerson(p.id, to.hid); return [before, p.note, famOf(to.hid).map(x => x.name).join(' ')]; })()""")
    ok('따로 둔 가족을 가정으로 옮기면 기타 칸의 "어느 가정인지 확인 필요" 꼬리표가 떨어진다', '확인 필요' in r[0] and '확인 필요' not in r[1] and '세대주 검세집' not in r[1] and r[2] == '검세집 검세딸 검확딸', r)   # 가족사항은 세대주 다음에 나이순(2000년생이 2001년생보다 먼저)

    section('예전 교적 엑셀 — 5차 검토: 줄의 순서와 상관없이 가장 잘 맞는 분 · 성별 · 분가 · 채운 사람 수')
    QF = lambda *a, **k: (lambda r: r[:2] + ['여'] + r[3:])(Q(*a, **k))   # 여자
    nm_of = lambda n: ev("(n => DB.people.filter(p => p.name === n).map(p => [p.sex, p.birth, p.phone.slice(-4), p.note, p.rel, p.dept, famOf(p.hid).map(x => x.name).join(' ')]).sort())('%s')" % n)
    row_of = lambda mark: ev("(m => { const tr = [...document.querySelectorAll('#pv-xls .pv-all tbody tr')].find(r => r.textContent.includes(m)); return tr ? tr.children[3].textContent : ''; })('%s')" % mark)
    paste([Q('검성일', 512, '1982', tel='0512'), Q('검경쟁', 521, '1983', tel='0521'), Q('검겹침', 523, '1984', tel='0523'), Q('검둘부', 531, '1967', tel='0531'), Q('검분자', 531, '1995', rel='아들', head='검둘부', tel='0532')])
    paste([QF('검성일', 513, '1982', tel='0513', memo='여성생일표식')], go=False)
    lab = near_txt()
    ok('이름 · 생년월일이 같아도 성별이 다르면 확정하지 않고 묻는다(꺼 둔 채로)', len(lab) == 1 and '성별이 다름' in lab[0] and not page.locator('#pv-xls [data-near]').is_checked() and '새 가정 1 · 새로 넣는 사람 1명' in page.inner_text('#pv-xls .pv-res'), lab)
    page.click('#pv-xls [data-go]')
    toast('가져왔습니다')
    ok('… 남자 카드에 여자의 정보가 들어가지 않고 두 사람으로 남는다', nm_of('검성일') == [['남', '1982-01-01', '0512', '', '세대주', '장년부', '검성일'], ['여', '1982-01-01', '0513', '여성생일표식', '세대주', '장년부', '검성일']], nm_of('검성일'))
    paste([Q('검동표', 551, tel='0551', memo='남자줄'), QF('검동표', 551, tel='0551', memo='여자줄'), Q('검새부', 581, '1974'), Q('검두자', 581, rel='자녀', head='검새부', tel='0582', memo='아들쪽'), QF('검두자', 581, rel='자녀', head='검새부', tel='0583', memo='딸쪽'),
           Q('검두폰', 591, '1975'), Q('검폰자', 591, rel='아들', head='검두폰', tel='0591'), Q('검폰자', 591, rel='아들', head='검두폰', tel='0592')])
    ok('한 명단 안에서도 성별이 다른 동명은 합치지 않는다(세대주 둘 · 남매 둘)', [x[:4] for x in nm_of('검동표')] == [['남', '', '0551', '남자줄'], ['여', '', '0551', '여자줄']] and [x[:4] + x[6:] for x in nm_of('검두자')] == [['남', '', '0582', '아들쪽', '검새부 검두자 검두자'], ['여', '', '0583', '딸쪽', '검새부 검두자 검두자']], (nm_of('검동표'), nm_of('검두자')))
    ok('같은 사람이 두 줄이고 전화만 다르면 한 사람으로 두되 둘째 번호를 기타에 남긴다', [x[2:4] for x in nm_of('검폰자')] == [['0591', '다른 번호 010-0000-0592']], nm_of('검폰자'))
    A, B = Q('검경쟁', 521, tel='0522', memo='주소만'), Q('검경쟁', 522, tel='0521', memo='전화만')
    res = []
    for rows in ([A, B], [B, A]):
        paste(rows, go=False)
        res.append([row_of('주소만'), row_of('전화만'), [RX.sub(r'명단 \d+행', '명단 N행', x.split(' — ')[-1]) for x in near_txt() if '≠' in x]])   # 줄 번호는 순서에 따라 다르다
        page.click('#pv-xls [data-x]')
    ok('줄의 순서를 바꿔도 결과가 같다: 전화까지 맞는 줄이 기존 카드와 짝지어지고, 밀린 줄은 묻는다', res[0] == res[1] and '(으)로 봄' in res[0][1] and '새 가정' in res[0][0] and any('다른 줄이 먼저 이분과 짝지어졌습니다' in x for x in res[0][2]), res)
    paste([Q('검겹침', 523, tel='0524', memo='앞사람'), Q('검겹침', 524, '1984', tel='0523', memo='뒤사람')], go=False)
    pr = page.inner_text('#pv-xls .pv-res')
    page.click('#pv-xls [data-go]')
    toast('가져왔습니다')
    ok('기존 한 사람에게 두 줄이 함께 들어가지 않는다: 생년월일이 같은 줄만 채우고, "채우는 사람" 수는 사람으로 센다', '새로 넣는 사람 1명 · 이미 있어 빈 칸만 채우는 사람 1명' in pr and [x[1:4] for x in nm_of('검겹침')] == [['', '0524', '앞사람'], ['1984-01-01', '0523', '뒤사람']], (pr, nm_of('검겹침')))
    paste([Q('검분자', 532, tel='0532', memo='분가완료'), QF('검분짝', 532, '1996', rel='배우자', head='검분자', tel='0533')], go=False)
    pr, wh = page.inner_text('#pv-xls .pv-res'), row_of('분가완료')
    page.click('#pv-xls [data-go]')
    toast('가져왔습니다')
    ok('분가: 아버지 가정의 아들이 다른 주소의 세대주로 들어오면 새 가정으로 옮기고(배우자도 그 가정에), 미리 보기에 알린다', '분가해 따로 서는 가정 1' in pr and '검둘부 가정에서 나와 새 가정의 세대주로(분가)' in wh and '청년부 → 장년부(혼인)' in wh
       and [x[4:] for x in nm_of('검분자')] == [['세대주', '장년부', '검분자 검분짝']] and [x[4:] for x in nm_of('검분짝')] == [['배우자', '장년부', '검분자 검분짝']] and [x[6] for x in nm_of('검둘부')] == ['검둘부'] and '분가완료' in nm_of('검분자')[0][3] and '청년부에서 옴(혼인 · 분가)' in nm_of('검분자')[0][3], (pr, wh, nm_of('검분자'), nm_of('검둘부')))
    paste([Q('검전출', 561, '1986', tel='0561')])
    paste([Q('검전출', 561, tel='0561', memo='옛주소'), Q('검전출', 562, tel='0561', memo='새주소')], go=False)   # 이사 전후로 두 번 적힌 한 사람
    lab = [x for x in near_txt() if '≠' in x]
    page.click('#pv-xls [data-near]:not(:checked)')   # 누르면 미리 보기가 다시 그려진다
    page.wait_for_function("() => !document.querySelector('#pv-xls [data-near]:not(:checked)')")
    pr = page.inner_text('#pv-xls .pv-res')
    page.click('#pv-xls [data-go]')
    toast('가져왔습니다')
    ok('이사 전후로 두 번 적힌 사람: 밀린 줄을 묻고, 같은 사람이라고 표시하면 한 사람으로 들어가며 두 줄의 메모가 다 남는다', len(lab) == 1 and '다른 줄이 먼저' in lab[0] and '새로 넣는 사람 0명 · 이미 있어 빈 칸만 채우는 사람 1명' in pr and [x[1:4] for x in nm_of('검전출')] == [['1986-01-01', '0561', '옛주소 / 새주소']], (lab, pr, nm_of('검전출')))
    paste([Q('검전출', 561, tel='0561', memo='옛주소'), Q('검전출', 562, tel='0561', memo='새주소')], go=False)
    pr, lab = page.inner_text('#pv-xls .pv-res'), near_txt()
    page.click('#pv-xls [data-x]')
    ok('… 사람이 같은 사람으로 정해 넣은 줄은 다시 가져올 때 알아본다(그분의 카드에 남긴 표시로) — 손대지 않아도 늘지 않고, 주소가 다른 것은 알려 준다', '새 가정 0 · 새로 넣는 사람 0명' in pr and '주소가 교적부와 다른 가정 1' in pr and any('전에 같은 사람으로 정한 줄' in x and ' = ' in x and '기존 카드에 연결' in x for x in lab), (pr, lab))
    pv = paste([Q('검되풀', 595, '1990', memo='찬양팀 / 찬양팀 / 찬양팀')], go=False)
    ok('미리 보기의 기타 칸도 실제로 들어갈 모습이다(되풀이된 토막을 뺀 것)', '찬양팀 / 찬양팀' not in pv and '찬양팀' in pv, pv[-200:])
    page.click('#pv-xls [data-x]')

    section('예전 교적 엑셀 — 6차 검토: 가장 좋은 짝짓기 · 굳힌 표시 · 성별 · 채우는 차례 · 메모')
    st = lambda: ev("Object.fromEntries([...document.querySelectorAll('#pv-xls .pv-near label')].map(l => [(/010-0000-(\\d{4})/.exec(l.textContent) || [])[1], l.querySelector('input').checked]))")   # 가져오는 줄의 전화 끝자리 → 표시
    def tick(tel):   # 그 줄의 표시를 누른다(누르면 미리 보기가 다시 그려진다)
        was = st()[tel]
        ev("t => [...document.querySelectorAll('#pv-xls .pv-near label')].find(l => (/010-0000-(\\d{4})/.exec(l.textContent) || [])[1] === t).querySelector('input').click()", tel)   # 가져오는 줄의 전화로 고른다(견준 분의 전화도 글에 들어 있다)
        page.wait_for_function("([t, w]) => [...document.querySelectorAll('#pv-xls .pv-near label')].some(l => (/010-0000-(\\d{4})/.exec(l.textContent) || [])[1] === t && l.querySelector('input').checked !== w)", arg=[tel, was])
    def QO(office, *a, **k):
        r = Q(*a, **k); r[6] = office; return r
    paste([Q('검교차', 721, '1981', tel='0721'), Q('검교차', 722, '1982', tel='0722'), Q('검동률', 711, '1980', tel='0711'), Q('검메모', 731, '1983', tel='0731', memo='기존기록'), Q('검정확', 701, '1979', tel='0701'), Q('검정순', 701, '1979', tel='0701')])
    X = [Q('검교차', 722, tel='0721', memo='양쪽'), Q('검교차', 723, tel='0721', memo='전화쪽')]
    res = []
    for rows in (X, X[::-1]):
        paste(rows, go=False)
        res.append([row_of('양쪽'), row_of('전화쪽'), page.inner_text('#pv-xls .pv-res')])
        page.click('#pv-xls [data-x]')
    ok('발견 59: 줄의 순서와 상관없이 가장 잘 맞는 짝짓기 — 전화만 맞는 줄은 그 전화의 분에게, 주소도 맞는 줄은 그 주소의 분에게(새 사람이 생기지 않는다)', res[0] == res[1] and '검교차 1982-01-01' in res[0][0] and '검교차 1981-01-01' in res[0][1] and '새로 넣는 사람 0명' in res[0][2], res)
    R3 = [Q('검동률', 711, tel='0712', memo='빨강'), Q('검동률', 711, tel='0713', memo='노랑'), Q('검동률', 711, tel='0714', memo='파랑')]
    res = []
    for rows in (R3, R3[::-1]):
        paste(rows, go=False)
        res.append([st(), page.inner_text('#pv-xls .pv-res'), sum('같은 조건의 줄이 여럿이라 가릴 수 없음' in x for x in near_txt())])
        page.click('#pv-xls [data-x]')
    ok('발견 60: 한 사람을 똑같은 조건의 세 줄이 다투면 먼저 적힌 줄이 이기지 않는다 — 셋 다 꺼 둔 채로 묻는다', res[0] == res[1] and res[0][0] == {'0712': False, '0713': False, '0714': False} and '보류 3줄' in res[0][1] and res[0][2] == 3, res)   # 끝까지 가릴 수 없는 줄은 새 카드가 아니라 보류가 기본이다(10차 발견 199)
    paste(R3, go=False)
    tick('0714'); s1 = st()
    tick('0712'); tick('0714'); s2 = st()
    tick('0712'); s3 = st()
    ok('발견 61: 한 줄의 표시를 바꿔도 손대지 않은 줄은 그대로다', s1 == {'0712': False, '0713': False, '0714': True} and s2 == {'0712': True, '0713': False, '0714': False} and s3 == {'0712': False, '0713': False, '0714': False}, (s1, s2, s3))
    tick('0714')
    ev("t => { const l = [...document.querySelectorAll('#pv-xls .pv-near label')].find(l => (/010-0000-(\\d{4})/.exec(l.textContent) || [])[1] === t), s = l.querySelector('select[data-hold]'); s.value = 'new'; s.dispatchEvent(new Event('change')); }", '0713')   # 손대지 않은 줄은 보류로 남으므로 새 카드로 고른다
    page.click('#pv-xls [data-go]')
    toast('가져왔습니다')
    pv = paste(R3, go=False)
    ok('… 파랑만 같은 사람으로 넣은 뒤 같은 명단을 다시 가져와도 늘지 않는다(전에 넣은 줄을 알아본다)', sorted(x[2:4] for x in nm_of('검동률')) == [['0711', '파랑'], ['0712', '빨강'], ['0713', '노랑']] and '새 가정 0 · 새로 넣는 사람 0명' in page.inner_text('#pv-xls .pv-res'), (nm_of('검동률'), page.inner_text('#pv-xls .pv-res')))
    page.click('#pv-xls [data-x]')
    S2 = [Q('검동생', 751, '1984', tel='0751'), QF('검동생', 752, '1984', tel='0752'), Q('검무생', 741, tel='0741'), QF('검무생', 741, tel='0741')]
    paste(S2)
    n1 = [len(nm_of('검동생')), len(nm_of('검무생'))]
    paste(S2, go=False)
    pr = page.inner_text('#pv-xls .pv-res')
    page.click('#pv-xls [data-go]')
    toast('가져왔습니다')
    ok('발견 62 · 63: 성별이 다른 동명(생년월일이 같든 없든)을 다시 가져와도 늘지 않는다 — 성별이 맞는 분과 짝짓는다', n1 == [2, 2] and [len(nm_of('검동생')), len(nm_of('검무생'))] == [2, 2] and '새 가정 0 · 새로 넣는 사람 0명' in pr, (n1, pr, nm_of('검동생'), nm_of('검무생')))
    out = []
    for nm6, rev in (('검정확', False), ('검정순', True)):
        rows = [QO('권사', nm6, 701, tel='0702', memo='주소표식'), QO('장로', nm6, 702, tel='0701', memo='전화표식'), QO('집사', nm6, 703, '1979', tel='0703', memo='생일표식')]
        paste(rows[::-1] if rev else rows, go=False)
        s0 = st(); tick('0702'); tick('0703')   # 생년월일이 같은 줄은 전화 · 주소가 모두 달라 기본이 보류다(10차 발견 183) → 사람이 켠다
        page.click('#pv-xls [data-go]')
        toast('가져왔습니다')
        out.append([s0, ev("(n => DB.people.filter(p => p.name === n).map(p => [p.office, p.note]))('%s')" % nm6)])
    ok('발견 64: 여러 줄을 한 사람으로 넣을 때 빈 칸은 더 잘 맞는 줄(생년월일이 같은 줄)의 것으로 채운다 — 순서와 상관없이', out[0] == out[1] and out[0][0] == {'0702': False, '0701': True, '0703': False} and out[0][1] == [['집사', '생일표식 / 전화표식 / 주소표식']], out)
    paste([Q('검메모', 731, tel='0732', memo='첫기록'), Q('검메모', 732, tel='0731', memo='둘기록')], go=False)
    s0 = st(); tick('0732')
    page.click('#pv-xls [data-go]')
    toast('가져왔습니다')
    ok('발견 65: 기타 칸에 이미 글이 있는 분에게 두 줄을 넣어도 두 줄의 메모가 다 남는다', s0 == {'0732': False, '0731': True} and [x[3] for x in nm_of('검메모')] == ['기존기록 / 둘기록 / 첫기록'], (s0, nm_of('검메모')))

    paste(X + R3 + S2 + [QO('권사', '검정확', 701, tel='0702', memo='주소표식'), QO('장로', '검정확', 702, tel='0701', memo='전화표식'), QO('집사', '검정확', 703, '1979', tel='0703', memo='생일표식'), Q('검메모', 731, tel='0732', memo='첫기록'), Q('검메모', 732, tel='0731', memo='둘기록')], go=False)
    pr = page.inner_text('#pv-xls .pv-res'); page.click('#pv-xls [data-x]')
    ok('… 위의 줄을 모두 한 명단으로 다시 가져와도 사람 · 가정이 늘지 않는다', '새 가정 0 · 새로 넣는 사람 0명' in pr, pr)

    section('예전 교적 엑셀 — 오래된 명단: 몇 칸만 가져오기')
    ok('엑셀 가져오기의 기본은 "오래된 명단"(이름 · 성별 · 생년월일 · 직분 · 세대주 · 가족관계만)', ev("(() => { const v = localStorage.getItem('cbcs-xls'); localStorage.removeItem('cbcs-xls'); delete S.data.lite; const r = xlsLite(); localStorage.setItem('cbcs-xls', v); return r; })()") is True)
    paste([Q('검얇기', 771, '1975', tel='0771', memo='예전부터 있던 분')])
    page.check('#d-xls-lite')
    L = [QO('집사', '검얇부', 772, '1966', tel='0772', memo='옛메모'), QF('검얇모', 772, '1968', rel='배우자', head='검얇부', tel='0773'), Q('검얇기', 779, tel='0771', memo='옛메모둘')]
    L[0][0] = '3구역'
    pv = paste(L, go=False)
    page.click('#pv-xls [data-go]')
    toast('가져왔습니다')
    r = ev("['검얇부', '검얇모', '검얇기'].map(n => DB.people.filter(p => p.name === n).map(p => [p.sex, p.birth, p.office, p.rel, p.dept, p.phone, p.note, p.group, p.parish, (IDX.house.get(p.hid) || {}).address, '_ph' in p]))")
    ok('오래된 명단: 이름 · 성별 · 생년월일 · 직분 · 세대주 · 가족관계만 들어간다(전화 · 주소 · 그룹 · 메모는 넣지 않는다)', '직분 · 세대주 · 가족관계 · 교적 상태만 가져옵니다' in pv and r[0] == [['남', '1966-01-01', '집사', '세대주', '장년부', '', '', '', '', '', False]] and r[1] == [['여', '1968-01-01', '', '배우자', '장년부', '', '', '', '', '', False]] and ev("famOf(DB.people.find(p => p.name === '검얇부').hid).length") == 2, (pv[:200], r))
    ok('… 전화는 이미 있는 분을 알아보는 데에만 쓴다: 같은 전화의 같은 이름은 새로 만들지 않고, 그분의 카드도 그대로 둔다', len(r[2]) == 1 and r[2][0][5:7] == ['010-0000-0771', '예전부터 있던 분'] and V(771) in r[2][0][9], r[2])
    page.uncheck('#d-xls-lite')
    ok('… 표시를 끄면 모든 칸을 가져오고, 고른 대로 기억한다', ev("[localStorage.getItem('cbcs-xls'), xlsLite()]") == ['all', False])

    section('예전 교적 엑셀 — 6차 검토: 분가 · 혼인 · 가족 자리')
    H4 = HEAD3 + ['최근심방일']
    def paste4(rows, go=True):
        go_data()
        page.fill('#d-paste', '\n'.join('\t'.join(r) for r in [H4] + rows))
        page.wait_for_selector('#pv-xls [data-go]')
        pv = page.inner_text('#pv-xls .pv-res')
        if go:
            page.click('#pv-xls [data-go]')
            toast('가져왔습니다')
        else:
            page.click('#pv-xls [data-x]')
        return pv
    S66 = "(n => { const s = DB.people.filter(p => p.name === n + '아'), f = DB.people.find(p => p.name === n + '부'); return [s.length, s[0].rel, famOf(s[0].hid).length, famOf(f.hid).length, DB.visits.filter(v => v.hid === s[0].hid).length, DB.visits.filter(v => v.hid === f.hid).length]; })('%s')"
    out = []
    for pre, n, rev in (('검숲', 708, False), ('검솔', 709, True)):
        paste([Q(pre + '부', n, '1965', tel='%d0' % n), Q(pre + '아', n, '1996', rel='아들', head=pre + '부', tel='%d1' % n)])
        L = [Q(pre + '부', n, '1965', tel='%d0' % n) + [''], Q(pre + '아', n, '1996', rel='아들', head=pre + '부', tel='%d1' % n) + [''], Q(pre + '아', n + 100, '1996', tel='%d1' % n) + ['2026-10-08']]
        L = L[::-1] if rev else L
        pv1 = paste4(L, go=False)
        paste4(L); a1 = ev(S66 % pre)
        pv2 = paste4(L); a2 = ev(S66 % pre)
        out.append([a1, a2, '분가해 따로 서는 가정 1' in pv1, pv2])
    ok('발견 66: 부모 집의 아들 줄과 분가한 세대주 줄이 한 명단에 함께 있어도 — 순서와 상관없이 분가한 가정 하나, 다시 가져와도 심방이 늘지 않는다', all(o[0] == [1, '세대주', 1, 1, 1, 0] and o[1] == o[0] and o[2] and '심방' not in o[3] and '새 가정 0 · 새로 넣는 사람 0명' in o[3] for o in out), out)
    fam6 = lambda n: ev("(n => famOf(DB.people.find(p => p.name === n).hid).map(p => [p.name, p.rel, p.dept]))('%s')" % n)
    for pre, n, by in (('검잔', 712, '1996'), ('검햇', 714, '')):   # 남편의 생년월일까지 맞는 경우 / 생년월일 없이 전화만 맞는 경우
        paste([Q(pre + '부', n, '1960', tel='%d0' % n), Q(pre + '아', n, '1996', rel='아들', head=pre + '부', tel='%d1' % n), Q(pre + '장', n + 1, '1961', tel='%d0' % (n + 1)), QF(pre + '짝', n + 1, '1997', rel='딸', head=pre + '장', tel='%d1' % (n + 1))])
    W = lambda pre, n, by: [Q(pre + '아', n + 100, by, tel='%d1' % n), QF(pre + '짝', n + 100, '1997', rel='배우자', head=pre + '아', tel='%d1' % (n + 1)), QF(pre + '손', n + 100, '2023', rel='딸', head=pre + '아')]
    pvA = paste(W('검잔', 712, '1996'), go=False); whA = row_of('7131')
    page.click('#pv-xls [data-go]'); toast('가져왔습니다')
    paste(W('검햇', 714, ''))
    okf = lambda pre: fam6(pre + '아') == [[pre + '아', '세대주', '장년부'], [pre + '짝', '배우자', '장년부'], [pre + '손', '딸', '영유치부']] and fam6(pre + '부') == [[pre + '부', '세대주', '장년부']] and fam6(pre + '장') == [[pre + '장', '세대주', '장년부']]
    ok('발견 67: 부부가 각각 부모 집에 적혀 있어도 새 가정에 부부와 자녀가 함께 들어간다(남편의 생년월일이 없고 전화만 맞아도)', okf('검잔') and okf('검햇') and '검잔장 가정에서 검잔아 가정으로 옮김' in whA and '청년부 → 장년부(혼인)' in whA and '혼인으로 장년부로 옮기는 사람 2명' in pvA and '청년부에서 옴(혼인)' in nm_of('검잔짝')[0][3], (fam6('검잔아'), fam6('검잔장'), fam6('검햇아'), fam6('검햇장'), whA, pvA[:200]))
    paste(W('검잔', 712, '1996') + W('검햇', 714, ''), go=False)
    pr = page.inner_text('#pv-xls .pv-res'); page.click('#pv-xls [data-x]')
    ok('… 다시 가져와도 그대로다', '새 가정 0 · 새로 넣는 사람 0명' in pr and '옮기는' not in pr and '분가' not in pr, pr)
    paste([Q('검산부', 704, '1965', tel='7040'), Q('검산아', 704, '1996', rel='아들', head='검산부', tel='7041')])
    paste([Q('검산아', 704, '1996', tel='7041'), QF('검산짝', 704, '1997', rel='배우자', head='검산아', tel='7042')])
    ok('발견 68 · 463: 주소가 같아도 결혼한 아들은 분가 — 아버지 집에는 아버지만, 아들 부부는 새 가정에(아버지의 배우자가 아니다) 장년부로', fam6('검산부') == [['검산부', '세대주', '장년부']] and fam6('검산아') == [['검산아', '세대주', '장년부'], ['검산짝', '배우자', '장년부']], (fam6('검산부'), fam6('검산아')))
    paste([Q('검홀부', 718, '1965', tel='7180'), Q('검홀아', 718, '1996', rel='아들', head='검홀부', tel='7181')])
    paste([Q('검홀아', 818, '1996', tel='7181')], go=False)
    pr = page.inner_text('#pv-xls .pv-res'); page.click('#pv-xls [data-x]')
    ok('발견 69: 가정만 옮기는 분가는 "빈 칸만 채우는 사람"으로 세지 않는다', '새 가정 1 · 새로 넣는 사람 0명 · 분가해 따로 서는 가정 1' in pr and '빈 칸만 채우는' not in pr, pr)

    section('6차 검토: 다듬기 · 명단의 장년부 · 다른 부서에서 찾기')
    r = ev("""(() => { const h = H0(), h2 = H0(); DB.houses.push(h, h2); [['다듬혼남', '세대주', h, ''], ['다듬혼녀', '배우자', h, ''], ['다듬혼글', '세대주', h2, '기혼'], ['다듬홀로', '세대주', H0(), '']].forEach(([name, rel, hh, note], i) => { if (!DB.houses.includes(hh)) DB.houses.push(hh); DB.people.push(Object.assign(P0(), { name, rel, hid: hh.id, ord: i, note, dept: '청년부', status: '재적', birth: '199' + i + '-01-01' })); });
      DB.people.push(Object.assign(P0(), { name: '소속빈칸', rel: '세대주', hid: (() => { const x = H0(); DB.houses.push(x); return x.id; })(), status: '재적', dept: '' })); reindex();
      return tidyFixes().filter(x => /^다듬(혼|홀)/.test(x.p.name)).map(x => x.p.name + ':' + x.was).sort(); })()""")
    ok('발견 72: 기타에 "기혼"이 없어도 가족사항에 배우자가 있는 청년부 부부는 다듬기에 나온다(혼자인 청년은 아니다)', r == ['다듬혼글:청년부 · 재적(기혼)', '다듬혼남:청년부 · 재적(가족사항에 배우자 · 자녀)', '다듬혼녀:청년부 · 재적(가족사항에 배우자 · 자녀)'], r)
    page.click('.tab[data-view="card"]')   # 쪽 단추는 교적 카드 화면에서 누른다(to_side가 목록을 기다린다)
    to_side('a')
    page.click('.tab[data-view="roster"]')
    page.wait_for_selector('#r-table')
    r = ev("[rosterRows().some(p => p.name === '소속빈칸'), rosterRows().filter(p => p.status === '재적').length === DB.people.filter(p => p.status === '재적' && !isSchool(p)).length, S.r.f.dept]")
    ok('발견 73: 소속이 빈 재적 교인도 장년부 명단에 나온다 — 위쪽 숫자 · 카드 · 현황과 같은 기준', r == [True, True, '장년부'], r)
    yn = ev("DB.people.find(p => p.dept === '청년부' && p.status === '재적' && DB.people.filter(q => q.name === p.name).length === 1).name")
    page.click('.tab[data-view="card"]')
    to_side('e')
    page.click('#f-sub [data-d="초등부"]')
    page.click('#seg-mode [data-mode="person"]')
    page.fill('#q', yn)
    page.wait_for_function("() => /찾음/.test(document.querySelector('#list-body').textContent)")
    lt = page.inner_text('#list-body')
    new_card()
    setv(own('name'), yn)
    page.keyboard.press('Control+s')
    page.wait_for_selector('#modal [data-mv]')
    mt = page.inner_text('#modal')
    modal('취소')
    page.click('[data-act="cancel"]')
    modal('버리기')
    ok('발견 74: 초등부만 보는 중에 청년부 사람을 찾으면 "교육부의 다른 부서에서 찾음"으로 보여 준다. 생년월일 없이 같은 이름의 새 카드를 저장하려 하면 한 번 묻는다', '초등부에는 없습니다' in lt and '교육부의 다른 부서에서 찾음 · 1명' in lt and yn in lt and '같은 이름의 카드가 이미 있습니다' in mt and '그 카드에 이어 적기' in mt and ev("DB.people.filter(p => p.name === '%s').length" % yn) == 1, (lt, mt))
    page.fill('#q', '')
    page.click('#seg-mode [data-mode="house"]')
    page.click('#f-sub [data-d=""]')
    to_side('a')
    ev("(async () => { DB.people = DB.people.filter(p => !/^(다듬(혼남|혼녀|혼글|홀로)|소속빈칸)$/.test(p.name)); reindex(); await commit(); render(); })()")
    (page.click('#more'), page.click('.tab[data-view="set"]'))
    ok('발견 78: 설정의 월간 계획은 연결하는 일(주소 칸 · 코드 · 순서)을 접어 둔다 — 열기 전에는 어려운 말이 보이지 않는다', not page.is_visible('#cal-url') and not page.is_visible('#p-cal .steps') and 'script.google.com' not in page.inner_text('#p-cal') and '연결하기' in page.inner_text('#p-cal'), page.inner_text('#p-cal'))
    go_data()

    section('카드 합치기 — 5차 검토: 음력 · 목장과 셀 · 가족 · 사진 안내')
    r = ev("""(async () => {
      const mk = (o, h) => { const p = Object.assign(P0(), o, { hid: h.id }); DB.people.push(p); return p; }, ha = H0(), hb = H0(); DB.houses.push(ha, hb);
      const A = mk({ name: '합침목장', rel: '세대주', dept: '장년부', status: '재적', parish: '1목장', photo: 'pa' }, ha), B = mk({ name: '합침목장', rel: '세대주', dept: '장년부', status: '재적', parish: '2목장', group: '2셀', birth: '1985-04-04', lunar: true, photo: 'pb' }, hb);
      mk({ name: '합침짝', rel: '배우자', dept: '장년부', status: '재적', ord: 1 }, hb); reindex();
      await mergePeople(A.id, [B.id]);
      return [A.parish, A.group, A.birth, A.lunar, A.hid === hb.id, A.rel, famOf(hb.id).map(p => p.name).join(' '), !!IDX.house.get(ha.id), DB.people.filter(p => p.name === '합침목장').length];
    })()""")
    ok('빈 생년월일을 채우면 음력 표시도 함께 온다. 목장이 다른 카드의 셀은 붙이지 않는다("1목장" + "2셀"이 되지 않게)', r[:4] == ['1목장', '', '1985-04-04', True], r)
    ok('혼자 있던 카드를 남기고 가족이 있는 카드를 지우면, 남긴 카드가 그 가족의 가정으로 들어간다(가족이 세대주 없이 남지 않게)', r[4:] == [True, '세대주', '합침목장 합침짝', False, 1], r)
    ev("""(() => { const h = H0(); DB.houses.push(h); ['1990-01-01', '1991-02-02'].forEach((b, i) => DB.people.push(Object.assign(P0(), { name: '합침사진', hid: h.id, ord: i, birth: b, dept: '장년부', status: '재적', photo: 'x' + i }))); reindex(); })()""")
    page.click('.tab[data-view="roster"]')
    page.click('[data-act="r-preset"][data-k="same"]')
    for i in ev("DB.people.filter(p => p.name === '합침사진').map(p => p.id)"):
        page.check('#r-table [data-pick="%s"]' % i)
    page.click('[data-act="r-merge"]')
    page.wait_for_selector('#modal [data-mv]')
    mt = page.inner_text('#modal')
    page.locator('#modal [data-mv]', has_text='1990-01-01').click()   # 남길 카드를 고르면, 무엇이 일어나는지 그대로 보여 주고 한 번 더 묻는다
    page.wait_for_function("() => /이렇게 합칩니다/.test(document.querySelector('#modal').textContent)")
    mt2 = page.inner_text('#modal')
    page.locator('#modal [data-mv]', has_text='취소').click()
    ok('사진이 있는 카드끼리 합칠 때는 한 장만 남는다는 것을 미리 알리고, 남길 카드를 고르면 어느 사진이 남는지 알려 준다', '사진은 한 장만 남습니다' in mt and mt.count('사진 있음') == 2 and '남기는 카드의 사진이 남고, 다른 카드의 사진 1장은 지워집니다' in mt2 and ev("DB.people.filter(p => p.name === '합침사진').length") == 2, (mt[:120], mt2))
    r = ev("""(async () => {
      const mk = (o, h) => { const p = Object.assign(P0(), { name: '합침양집', dept: '장년부', status: '재적' }, o, { hid: h.id }); DB.people.push(p); return p; }, ha = H0(), hb = H0(), hc = H0(); DB.houses.push(ha, hb, hc);
      const A = mk({ rel: '세대주' }, ha); mk({ name: '합침솔', rel: '배우자', ord: 1 }, ha);
      const B = mk({ rel: '세대주', photo: 'p2', job: '가상상사', email: 'a@example.com', birth: '1980-05-05' }, hb); mk({ name: '합침별', rel: '아들', ord: 1 }, hb); mk({ name: '합침달', rel: '딸', ord: 2 }, hb);
      const C = mk({ rel: '세대주', photo: 'p1' }, hc);
      DB.visits.push(Object.assign(V0(hb.id), { date: '2026-01-01', text: '색인650' }), Object.assign(V0(ha.id), { date: '2026-01-01', text: '색인650' })); reindex();
      const p1 = mergePlan(A.id, [B.id, C.id]), p2 = mergePlan(A.id, [C.id, B.id]), r = [p1.give === B, p2.give === B, p1.lost, p1.moves.map(m => m.how + ':' + m.names.join(','))];
      await mergePeople(A.id, [C.id, B.id], { lostPhotoOk: true });   // 이 시험의 사진은 표시만 있고 저장된 그림이 없다
      return r.concat([famOf(A.hid).map(p => p.name + ':' + p.rel).join(' '), !!IDX.house.get(hb.id), DB.visits.filter(v => v.text === '색인650').length, DB.people.filter(p => p.name === '합침양집').length]);
    })()""")
    ok('6차: 남기는 카드에 사진이 없으면 어느 카드의 사진이 올지는 고른 순서와 상관없다(더 많이 적힌 카드의 것)', r[:3] == [True, True, 1], r)
    ok('6차: 양쪽 다 가족이 있는 세대주 카드를 합치면 지운 카드의 가족이 남긴 카드의 가정으로 온다(세대주 없이 남지 않게). 같은 심방은 한 번만', r[3:] == [['in:합침별,합침달'], '합침양집:세대주 합침솔:배우자 합침별:아들 합침달:딸', False, 1, 1], r)
    r = ev("""(async () => {
      const mk = (o, h) => { const p = Object.assign(P0(), { name: '합침자녀', dept: '장년부', status: '재적' }, o, { hid: h.id }); DB.people.push(p); return p; }, ha = H0(), hb = H0(); DB.houses.push(ha, hb);
      mk({ name: '합침어른', rel: '세대주' }, ha); const A = mk({ rel: '아들', ord: 1 }, ha), B = mk({ rel: '세대주' }, hb); mk({ name: '합침아내', rel: '배우자', ord: 1 }, hb); reindex();
      const how = mergePlan(A.id, [B.id]).moves.map(m => m.how).join(); await mergePeople(A.id, [B.id]);
      return [how, A.hid === hb.id, A.rel, famOf(hb.id).map(p => p.name).join(' '), famOf(ha.id).map(p => p.name).join(' ')];
    })()""")
    ok('6차: 부모 집의 자녀 카드를 남기고 자기 가정의 세대주 카드를 지우면, 남긴 카드가 자기 가정의 세대주로 들어간다', r == ['out', True, '세대주', '합침자녀 합침아내', '합침어른'], r)
    ev("(async () => { DB.people = DB.people.filter(p => !/^합침(양집|솔|별|달|자녀|어른|아내)$/.test(p.name)); reindex(); await commit(); })()")
    ev("(async () => { DB.people = DB.people.filter(p => !['합침사진', '합침목장', '합침짝'].includes(p.name)); reindex(); await commit(); })()")
    go_data()

    section('휴대폰 너비: 보다가 고쳐도 카드가 오르내리지 않는다')
    page.set_viewport_size({'width': 390, 'height': 844})
    open_person(ev("DB.people.find(p => p.name === '검둘부').id"))
    POS = "Math.round((document.querySelector('.kmng').getBoundingClientRect().top - document.querySelector('.card').getBoundingClientRect().top) * 2) / 2"
    v1 = [ev(POS), ev("Math.round(document.querySelector('.card-head').getBoundingClientRect().height)")]
    page.click('[data-act="edit"]')
    v2 = [ev(POS), ev("Math.round(document.querySelector('.card-head').getBoundingClientRect().height)")]
    page.click('[data-act="cancel"]')
    ok('좁은 화면에서도 위쪽 띠(이름 · 단추)의 높이와 "소속 · 교적 상태"의 자리가 보기와 고치기에서 같다', v1 == v2 and v1[1] < 110, (v1, v2))
    page.set_viewport_size({'width': 1440, 'height': 900})
    go_data()

    section('예전 교적 엑셀 — 파일(.xlsx, "전체" 시트, 날짜 칸)')
    try:
        b64 = ev("""async rows => { const X = await loadXLSX(), wb = X.utils.book_new();
            X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([['안내'], ['이 시트는 읽지 않는다']]), '안내');
            const aoa = [['전체'], ...rows]; const hd = aoa[1], di = ['집례일', '최근심방일', '최초입력일'].map(h => hd.indexOf(h)), ni = ['생년', '월', '일', '전화번호', '핸드폰'].map(h => hd.indexOf(h));
            for (let i = 2; i < aoa.length; i++) { di.forEach(j => { const m = /^(\\d{4})-(\\d\\d)-(\\d\\d)$/.exec(aoa[i][j]); if (m) aoa[i][j] = new Date(+m[1], +m[2] - 1, +m[3]); }); ni.forEach(j => { if (/^\\d+$/.test(aoa[i][j])) aoa[i][j] = +aoa[i][j]; }); }
            X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(aoa, {cellDates: true}), '전체');
            return X.write(wb, {bookType: 'xlsx', type: 'base64'}); }""", [OLD_HEAD] + old_rows('파일'))
    except Exception as e:
        b64 = None
        print('    (엑셀 도구를 받지 못해 파일 시험은 건너뜀: %s)' % str(e)[:80])
    if b64:
        (TMP / 'old.xlsx').write_bytes(base64.b64decode(b64))
        page.set_input_files('#d-xls', str(TMP / 'old.xlsx'))
        page.wait_for_selector('#pv-xls [data-go]')
        ok('"전체" 시트를 골라 읽는다', '3가정 · 7명' in page.inner_text('#pv-xls') and '알아보지 못해' not in page.inner_text('#pv-xls'), page.inner_text('#pv-xls')[:200])
        src = page.inner_text('#pv-xls .pv-from')
        ok('미리 보기 맨 위에 어느 파일인지(파일 이름 · 사람 줄 수 · 가져오는 방식)가 보인다', src.startswith('old.xlsx · 사람 5줄 · '), src)
        page.click('#pv-xls [data-go]')
        toast('가져왔습니다')
        go_data()
        page.click('#d-xls-lite')
        back = page.locator('#pv-xls [data-go]').count()
        page.click('#d-xls-lite')
        ok('가져온 뒤에는 "오래된 명단" 표시를 바꿔도 이미 가져온 파일의 미리 보기 · 가져오기 단추가 다시 나오지 않는다', back == 0 and page.locator('#pv-xls [data-go]').count() == 0, back)
        # 후속 검증 미해결 4: 먼저 고른 파일이 늦게 읽혀도 나중에 고른 파일의 미리 보기를 덮지 않는다
        b2 = ev("""async () => { const X = await loadXLSX(), wb = X.utils.book_new(); X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([['이름', '성별', '생년월일', '신앙세대주', '세대주와의관계'], ['겹침나중', '남', '1970-01-01', '겹침나중', '본인']]), '전체'); return X.write(wb, {bookType: 'xlsx', type: 'base64'}); }""")
        (TMP / 'late.xlsx').write_bytes(base64.b64decode(b2))
        ev("(() => { window.__rsf = window.readSheetFile; let n = 0; window.readSheetFile = async f => { const first = !n++, r = await window.__rsf(f); if (first) await new Promise(res => setTimeout(res, 1000)); return r; }; })()")
        page.set_input_files('#d-xls', str(TMP / 'old.xlsx'))     # 먼저 고른 파일(늦게 읽힌다)
        page.set_input_files('#d-xls', str(TMP / 'late.xlsx'))    # 그 사이에 고른 파일
        page.wait_for_selector('#pv-xls [data-go]')
        seen1 = page.inner_text('#pv-xls .pv-from')
        page.wait_for_timeout(1400)
        seen2 = page.inner_text('#pv-xls .pv-from')
        ev("(() => { window.readSheetFile = window.__rsf; S.data.xls = null; document.querySelector('#pv-xls').innerHTML = ''; })()")
        ok('후속 검증 미해결 4: 파일을 읽는 사이에 다른 파일을 고르면 나중에 고른 파일의 미리 보기만 남는다 — 먼저 고른 파일이 늦게 읽혀도 덮지 않는다', seen1.startswith('late.xlsx · 사람 1줄') and seen2 == seen1, (seen1, seen2))
        a = ev("(() => { const p = DB.people.find(p => p.name === '파일하나'); return {p, tel: IDX.house.get(p.hid).tel, vis: (IDX.vis.get(p.hid) || []).map(v => v.date)}; })()")
        ok('숫자 · 날짜로 들어 있는 칸도 맞게 읽는다', [a['p']['birth'], a['p']['phone'], a['tel'], a['p']['faith'], a['p']['career'], a['p']['made'], a['vis']] == ['1960-03-05', '010-0000-1234', '02-0000-1111', '세례(1980)', '', '2015-01-02', ['2021-05-06']], a)
        with page.expect_download() as d:
            go_data()
            page.click('[data-act="d-template"]')
        ok('빈 양식 받기', d.value.suggested_filename == '교적부 명단 양식.xlsx', d.value.suggested_filename)

    section('교육부 명단(예전 CBCS 백업 파일) 옮겨 오기 · 가정 합치기 도우미')
    legacy = {'depts': {
        'kinder': {'students': [{'name': '옮김막내', 'sex': '여', 'birth': '2021-02-03', 'classId': '사랑반', 'mother': '옮김엄마', 'siblings': ['옮김첫째'], 'guardianPhone': '01000001234', 'guardianRel': '모'}]},
        'elem': {'students': [{'name': '옮김첫째', 'sex': '남', 'birth': '2016-05-06', 'classId': '3학년', 'address': '가상시 옮김구 옮김로 5', 'mother': '옮김엄마', 'faith': '유아세례', 'school': '새봄초등학교'},
                              {'name': '옮김진급', 'sex': '남', 'birth': '2013-01-01', 'classId': '6학년', 'status': 'left', 'leftKind': '진급'}]},
        'youth': {'students': [{'name': '옮김진급', 'sex': '남', 'birth': '2013-01-01', 'classId': '중1'}]},
        'young': {'students': [{'name': '옮김청년', 'sex': '여', 'birth': '1999-09-09', 'classId': '믿음 목장', 'phone': '01000005678', 'faith': '세례', 'faithYear': 2015}]}}}
    (TMP / 'legacy.txt').write_text(json.dumps(legacy, ensure_ascii=False), encoding='utf-8')
    c = counts()
    cbcs_load(ev, TMP / 'legacy.txt')
    page.wait_for_selector('#pv-cbcs [data-go]')
    pv = page.inner_text('#pv-cbcs')
    ok('미리 보기: 3가정 · 4명, 두 부서에 있던 사람은 한 번만', '3가정 · 4명' in pv and '1명은 한 번만' in pv and '심방 카드' in pv, pv[:300])
    page.click('#pv-cbcs [data-go]')
    toast('가져왔습니다')
    g = ev("""(() => { const P = n => DB.people.find(p => p.name === n); return {a: P('옮김첫째'), b: P('옮김막내'), j: P('옮김진급'), y: P('옮김청년'), same: P('옮김첫째').hid === P('옮김막내').hid, addr: IDX.house.get(P('옮김막내').hid).address}; })()""")
    ok('형제자매는 한 가정, 부모 이름은 기타', g['same'] and g['addr'] == '가상시 옮김구 옮김로 5' and '모: 옮김엄마' in g['a']['note'] and '보호자 010-0000-1234 (모)' in g['b']['note'], g)
    ok('반 · 소속 · 관계 · 학교', [g['a']['dept'], g['a']['group'], g['a']['rel'], g['a']['school'], g['a']['faith'], g['b']['dept'], g['b']['rel']] == ['초등부', '3학년', '아들', '새봄초등학교', '유아세례', '영유치부', '딸'], (g['a'], g['b']))
    ok('진급한 학생은 지금 부서로 한 번만, 청년은 세대주', g['j']['dept'] == '중고등부' and g['j']['status'] == '재적' and [g['y']['dept'], g['y']['rel'], g['y']['career'], g['y']['faith'], '세례 2015' in g['y']['note'], g['y']['phone']] == ['청년부', '세대주', '', '세례(2015)', False, '010-0000-5678'], (g['j'], g['y']))
    page.click('.tab[data-view="card"]')
    new_card()
    setv(own('name'), '옮김엄마')
    setv(own('birth'), '850505')
    ok('부모 카드를 따로 저장(데려오지 않고)', save())
    go_data()
    page.click('[data-act="d-cands"]')
    ok('합치기 도우미가 자녀 가정 → 부모 가정을 찾아 준다', '옮김첫째 가정' in page.inner_text('#pv-cands') and '옮김엄마 가정' in page.inner_text('#pv-cands'), page.inner_text('#pv-cands')[:200])
    page.locator('#pv-cands .cand', has_text='옮김엄마 가정').locator('[data-act="d-merge"]').click()
    ok('합치기', toast('합쳤습니다') and ev("famOf(DB.people.find(p => p.name === '옮김엄마').hid).map(p => p.name).join()") == '옮김엄마,옮김첫째,옮김막내')

    section('예전 교육부 명단 — 부서를 떠난 분(결혼 · 직분 · 졸업은 제적이 아니다) · 기타 칸 다듬기')
    Y = TODAY().year
    legacy2 = {'depts': {
        'youth': {'students': [{'name': '떠남졸업', 'sex': '남', 'birth': f'{Y - 20}-03-03', 'classId': '고3', 'status': 'left', 'leftKind': '졸업', 'leftDate': f'{Y - 1}-12-28'}]},
        'young': {'students': [
            {'name': '떠남집사', 'sex': '여', 'birth': '1988-03-03', 'classId': '소망 팸', 'status': 'left', 'leftKind': '직분', 'leftReason': '집사 직분으로 회원 자격 종료', 'leftDate': '2023-12-31'},
            {'name': '떠남결혼', 'sex': '남', 'birth': '1992-04-04', 'classId': '소망 팸', 'status': 'left', 'leftKind': '결혼', 'leftDate': '2025-05-10'},
            {'name': '떠남이명', 'sex': '남', 'birth': '1995-05-05', 'status': 'left', 'leftKind': '타 교회', 'leftReason': '이사', 'leftDate': '2025-01-05'},
            {'name': '떠남제적', 'sex': '남', 'birth': '1996-06-06', 'status': 'left', 'leftKind': '제적', 'leftDate': '2025-02-02'},
            {'name': '떠남보관', 'sex': '여', 'birth': '1991-09-09', 'status': 'left', 'archived': True, 'leftKind': '제적', 'leftReason': '장기 결석', 'leftDate': '2021-12-26'},
            {'name': '두번이름', 'sex': '여', 'birth': '2000', 'classId': '믿음 팸'}, {'name': '두번이름', 'sex': '여', 'classId': '새친구'},
            {'name': '남은기혼', 'sex': '여', 'birth': '1993-07-07', 'classId': '믿음 팸', 'married': True},
            {'name': '남은권사', 'sex': '여', 'birth': '1990-08-08', 'classId': '믿음 팸', 'churchRole': '권사'},
            {'name': '남은메모', 'sex': '남', 'birth': '1993-11-11', 'classId': '믿음 팸', 'note': '23년 등록 / 찬양팀장 / 임원 / 청년부 임원(찬양팀장) / 임원 / 세례 / 유아세례 받음'}]}}}
    (TMP / 'legacy2.txt').write_text(json.dumps(legacy2, ensure_ascii=False), encoding='utf-8')
    go_data()
    cbcs_load(ev, TMP / 'legacy2.txt')
    page.wait_for_selector('#pv-cbcs [data-go]')
    pvn = page.inner_text('#pv-cbcs')
    page.click('#pv-cbcs [data-go]')
    toast('가져왔습니다')
    ok('같은 부서에 같은 이름이 두 번 있으면(생년월일이 한쪽에만) 합치지 않고 미리 보기에 알린다', '같은 부서에 같은 이름이 두 번 있습니다: 두번이름(청년부)' in pvn and ev("DB.people.filter(p => p.name === '두번이름').length") == 2, pvn[:300])
    P2 = lambda n: ev("(n => { const p = DB.people.find(p => p.name === n); return [p.dept, p.status, p.office, p.group, p.statusDate, p.statusNote, p.note]; })('%s')" % n)
    r = P2('떠남집사')
    ok('직분(집사)으로 청년부를 떠난 분은 제적이 아니라 장년부 · 재적, 떠난 날과 까닭은 기타에', r == ['장년부', '재적', '집사', '', '', '', '청년부에서 옴 2023-12-31(직분 · 집사 직분으로 회원 자격 종료)'], r)
    r = P2('떠남결혼')
    ok('결혼으로 떠난 분도 장년부 · 재적(기타에 기혼)', r[:2] == ['장년부', '재적'] and r[6] == '기혼 / 청년부에서 옴 2025-05-10(결혼)', r)
    r = P2('떠남보관')
    ok('예전 명단에서 보관해 둔 분은 보관으로(떠난 날 · 까닭 그대로)', r[:2] + r[4:6] == ['청년부', '보관', '2021-12-26', '제적 · 장기 결석'], r)
    ev("(() => { DB.people.find(p => p.name === '떠남보관').status = '제적'; reindex(); })()")   # 보관 기능이 생기기 전에 제적으로 들어와 있던 자료 흉내
    cbcs_load(ev, TMP / 'legacy2.txt')
    page.wait_for_selector('#pv-cbcs [data-go]')
    pvn = page.inner_text('#pv-cbcs .pv-res')
    page.click('#pv-cbcs [data-x]')
    ev("(() => { DB.people.find(p => p.name === '떠남보관').status = '보관'; reindex(); })()")
    ok('제적으로 들어와 있던 분도 예전 명단을 다시 옮겨 오면 보관으로 바뀐다(미리 보기에 알림)', '제적에서 보관으로 옮기는 사람 1명' in pvn and '새로 넣는 사람 0명' in pvn, pvn)
    r = P2('떠남졸업')
    ok('졸업 · 진급으로 떠난 분은 나이에 맞는 윗부서 · 재적', r[:2] == ['청년부', '재적'] and r[3] == '' and '중고등부에서 옴' in r[6], r)
    ok('다른 교회로 간 분은 이명, 제적은 제적 그대로', P2('떠남이명')[:2] + P2('떠남이명')[4:6] == ['청년부', '이명', '2025-01-05', '타 교회 · 이사'] and P2('떠남제적')[:2] == ['청년부', '제적'], (P2('떠남이명'), P2('떠남제적')))
    ok('청년부 명단에 있어도 혼인했거나 직분(권사)을 받은 분은 장년부', P2('남은기혼')[:2] == ['장년부', '재적'] and '기혼' in P2('남은기혼')[6] and '팸 믿음 팸' in P2('남은기혼')[6] and P2('남은권사')[:3] == ['장년부', '재적', '권사'], (P2('남은기혼'), P2('남은권사')))
    ok('기타 칸: 되풀이된 것, 다른 토막에 낱말째 들어 있는 것을 뺀다("세례"는 "유아세례"와 다른 말이라 남김)', P2('남은메모')[6] == '23년 등록 / 청년부 임원(찬양팀장) / 세례 / 유아세례 받음', P2('남은메모')[6])
    ev("""(() => { const P = n => DB.people.find(p => p.name === n); Object.assign(P('떠남집사'), { dept: '청년부', status: '제적', office: '', statusDate: '2023-12-31', statusNote: '직분 · 집사 직분으로 회원 자격 종료', note: '' }); P('남은메모').note = '임원 / 청년부 임원 / 임원'; Object.assign(P('떠남이명'), { name: '다듬타교', status: '제적', statusNote: '타 교회 · 가상교회' }); Object.assign(P('남은권사'), { name: '다듬집사', dept: '청년부', office: '집사', group: '믿음 팸', note: '' }); reindex(); })()""")   # 고치기 전의 방식으로 들어와 있던 자료 흉내
    page.click('[data-act="d-tidy"]')
    t = page.inner_text('#pv-tidy')
    ok('가져온 자료 다듬기: 먼저 무엇이 바뀌는지 보여 준다', '되풀이된 내용이 있는 카드 1장' in t and '남은메모' in t and '소속 · 상태를 바로잡을 분 3명' in t and '떠남집사 청년부 · 제적(직분 · 집사 직분으로 회원 자격 종료) → 장년부 · 재적' in t and '다듬타교 청년부 · 제적(타 교회 · 가상교회) → 청년부 · 이명' in t and '다듬집사 청년부 · 재적(집사) → 장년부 · 재적' in t and P2('떠남집사')[1] == '제적', t[:400])
    page.uncheck('#pv-tidy [data-fix="%s"]' % ev("DB.people.find(p => p.name === '다듬타교').id"))   # 한 분은 그대로 두기로
    page.click('[data-act="d-tidy-left"]')
    ok('… 소속 · 상태 바로잡기: 표시한 분만, 새로 가져올 때와 같은 기준으로(청년부의 집사 → 장년부)', toast('2명의 소속 · 상태를 바로잡았습니다') and P2('떠남집사') == ['장년부', '재적', '집사', '', '', '', '청년부에서 옴 2023-12-31(직분 · 집사 직분으로 회원 자격 종료)'] and P2('다듬집사') == ['장년부', '재적', '집사', '', '', '', '청년부에서 옴(집사, 팸 믿음 팸)'] and P2('다듬타교')[1] == '제적', (P2('떠남집사'), P2('다듬집사'), P2('다듬타교')))
    page.click('[data-act="d-tidy"]')
    page.click('[data-act="d-tidy-left"]')
    ok('… 다른 교회로 간 분은 이명으로', toast('1명의 소속 · 상태를 바로잡았습니다') and P2('다듬타교')[:2] + P2('다듬타교')[5:6] == ['청년부', '이명', '타 교회 · 가상교회'], P2('다듬타교'))
    ev("(() => { const p = DB.people.find(x => x.name === '다듬타교'); p.faith = '세례'; p.career = '세례 2015 / 가상교회에서 이명 / 성경암송대회 우수상 / 전 교회 먼교회'; p.note = '예전 메모'; const q = DB.people.find(x => x.name === '다듬집사'); q.faith = '입교'; q.note = [q.note, '입교 2021-05-09', '세례 2020 가상교회'].join(' / '); reindex(); })()")
    page.click('[data-act="d-tidy"]')
    t = page.inner_text('#pv-tidy')
    page.click('[data-act="d-tidy-faith"]')
    got = ev("['다듬타교', '다듬집사'].map(n => (p => [p.faith, p.career, p.note])(DB.people.find(x => x.name === n)))")
    ok('예전에 수상경력 · 기타 칸에 들어간 세례 연도는 신급 칸에 "세례(2015)"로 옮겨 적고, 전 교회 · 이명 기록은 기타로, 수상경력은 그대로 둔다', '신급 칸에 연도를 옮겨 적을 카드 2장' in t and toast('2장을 옮겨 적었습니다') and got[0] == ['세례(2015)', '성경암송대회 우수상', '예전 메모 / 가상교회에서 이명 / 전 교회 먼교회'] and got[1][0] == '입교(2021)' and '입교 2021-05-09' in got[1][2] and '세례 2020 가상교회' in got[1][2], (t[-400:], got))
    page.click('[data-act="d-tidy"]')
    page.click('[data-act="d-tidy-note"]')
    ok('… 기타 칸 정리하기', toast('기타 칸 1장을 정리했습니다') and P2('남은메모')[6] == '청년부 임원', P2('남은메모')[6])
    ev("""(() => { const fam = rows => { const h = newHouse(); DB.houses.push(h); rows.forEach((o, i) => DB.people.push(Object.assign(P0(), { id: uid(), hid: h.id, ord: i, dept: '장년부' }, o))); };
      fam([{ name: '다듬할매', rel: '세대주', sex: '여', office: '집사' }, { name: '다듬언니', rel: '딸', sex: '여', birth: '2006-06-18', dept: '청년부' }, { name: '다듬동생', rel: '손녀', sex: '여', birth: '2008-04-27', dept: '중고등부' }]);
      fam([{ name: '다듬조모', rel: '세대주', sex: '여' }, { name: '다듬아비', rel: '아들', sex: '남', birth: '1975-05-05' }, { name: '다듬손녀', rel: '손녀', sex: '여', birth: '2008-01-01', dept: '중고등부' }]);
      fam([{ name: '다듬홀조', rel: '세대주', sex: '여' }, { name: '다듬홀손', rel: '손자', sex: '남', birth: '2010-01-01', dept: '초등부' }]);
      Object.assign(DB.people.find(p => p.name === '다듬할매'), { email: 'old@example.com', service: '2여전도회, 재정부', edu: '대졸', pos: '과장', jobTel: '02-000-0000' }); DB.houses.find(h => h.id === DB.people.find(p => p.name === '다듬할매').hid).housing = '자가'; reindex(); })()""")
    page.click('[data-act="d-tidy"]')
    t = page.inner_text('#pv-tidy')
    tf = page.inner_text('#pv-tidy .fixes')
    ok('다듬기: 형제자매인데 손녀로 들어간 분을 찾는다(부모가 될 만한 자녀가 있거나 조부모와만 사는 진짜 손주는 그대로)', '다듬동생 손녀(같은 집 딸 다듬언니보다 2살 아래 — 손주가 아니라 형제자매) → 딸' in tf and '다듬손녀' not in tf and '다듬홀손' not in tf, tf[:600])
    tg = page.inner_text('#pv-gue')
    ok('다듬기: 손주로 적혀 있고 부모 카드가 없는 분 — 같은 집에 아들이 한 분뿐이면 그분을 권하되(조부모와만 사는 손주는 권할 분이 없다) 표시는 꺼 둔 채로 보여 준다', '손주의 부모를 확인할 분' in tg and '다듬손녀' in tg and '같은 집의 아들 다듬아비' in tg and '다듬홀손' not in tg and page.locator('#pv-gue [data-gue]:checked').count() == 0, tg[:300])
    fid = ev("DB.people.find(p => p.name === '다듬동생').id")
    ok('… 이 줄은 꺼 둔 채로 나온다(조부모와 사는 진짜 손주일 수 있다 — 사람이 보고 켠다)', not page.is_checked('#pv-tidy [data-fix="%s"]' % fid))
    page.check('#pv-tidy [data-fix="%s"]' % fid)
    page.click('[data-act="d-tidy-left"]')
    ok('… 켜고 누르면 딸로 바로잡는다', toast('1명의 소속 · 상태를 바로잡았습니다') and ev("['다듬동생', '다듬손녀', '다듬홀손'].map(n => DB.people.find(p => p.name === n).rel)") == ['딸', '손녀', '손자'])
    page.click('[data-act="d-tidy"]')
    t = page.inner_text('#pv-tidy')
    t = ' '.join(t.split())
    ok('다듬기: 카드에서 뺀 칸에 남은 내용을 사람마다 보여 준다 — 옮기는 것(전도회 칸으로)과 지우는 것을 가려서', '카드에서 뺀 칸에 내용이 남아 있는 카드' in t and '다듬할매 전도회 칸으로 2여전도회 지움 E-mail: old@example.com / 봉사기관: 2여전도회, 재정부' in t, t[-700:])
    page.click('[data-act="d-tidy-old"]')
    modal('지우기')
    ok('… 지우면 뺀 칸이 모두 비고, 봉사기관에 적힌 전도회 이름은 전도회 칸으로 옮겨진다', toast('곳의 내용을 지웠습니다') and ev("DB.people.every(p => DROPPED.every(k => !p[k])) && DB.houses.every(h => !h.housing)") and ev("DB.people.find(p => p.name === '다듬할매').society") == '2여전도회')
    page.click('[data-act="d-tidy"]')
    ok('… 다시 열면 더 지울 것이 없다', '카드에서 뺀 칸' not in page.inner_text('#pv-tidy').replace('카드에서 뺀 칸(주거환경', ''))

    section('가족사항 아래 줄은 늘 같은 높이 · 자녀만 있는 가정 알림 · 긴 기타는 올려서 읽기')
    TOP = "(() => { const r = s => document.querySelector(s).getBoundingClientRect(); return [Math.round((r('.kmng').top - r('.kform').top) * 2) / 2, Math.round(r('.famfoot').height * 2) / 2, document.querySelectorAll('.fam tbody tr').length]; })()"
    def at(name, edit=False):
        open_person(ev("DB.people.find(p => p.name === '%s').id" % name))
        if edit:
            page.click('[data-act="edit"]')
        v = ev(TOP)
        if edit:
            page.click('[data-act="cancel"]')
        return v
    v = [at('남은메모'), at('옮김엄마'), at('남은메모', True), at('옮김엄마', True)]   # 혼자 / 가족 둘 / 고치는 중
    ok('가족이 없든 있든, 보든 고치든 "소속 · 교적 상태"의 자리가 같다(설명 줄 · 빈 줄의 높이가 같다)', len({tuple(x) for x in v}) == 1 and v[0][1] == 38 and v[0][2] == 6, v)
    open_person(ev("DB.people.find(p => p.name === '남은메모').id"))
    ok('가족이 없으면 설명은 비워 두되 자리는 남긴다', page.inner_text('.famfoot').strip() == '' and '가족 줄을 누르면' in (at('옮김엄마') and page.inner_text('.famfoot')))
    open_person(ev("DB.people.find(p => p.name === '옮김진급').id"))
    ok('자녀만 있는 가정(부모 카드가 아직 없음)에는 관계가 부모 기준임을 알려 준다', '세대주(부모)의 카드가 아직 없어' in page.inner_text('.famfoot') and ev("famOf(DB.people.find(p => p.name === '옮김진급').hid).every(p => p.rel !== '세대주')"), page.inner_text('.famfoot'))
    open_person(ev("DB.people.find(p => p.name === '떠남집사').id"))
    ok('볼 때 기타 칸에 마우스를 올리면 전체 글이 보인다', page.get_attribute('.kmng input[aria-label="기타"]', 'title') == '청년부에서 옴 2023-12-31(직분 · 집사 직분으로 회원 자격 종료)')
    big = ev("(p => { openHouse(p.hid, p.id); return p.id; })(DB.people.find(p => p.rel === '세대주' && p.status === '재적' && famOf(p.hid).length >= 5))")
    page.wait_for_selector('.card.ro')
    v1 = ev(TOP)
    page.click('[data-act="edit"]')
    v2 = ev(TOP)
    page.click('[data-act="cancel"]')
    ok('가족이 많은 집도 볼 때와 고칠 때 줄 수가 같다(볼 때도 빈 줄 하나를 둔다)', v1 == v2 and v1[2] >= 5, (v1, v2))

    section('명단: 같은 이름 — 같은 사람이면 한 장으로 합치기')
    page.click('.tab[data-view="card"]')
    for birth, extra in (('19900101', {'phone': '01000007001'}), ('19900110', {'phone': '01000007002'})):   # 생년월일을 잘못 적어 두 장이 된 한 사람
        new_card()
        setv(own('name'), '겹침이름')
        setv(own('birth'), birth)
        setv(own('phone'), extra['phone'])
        page.keyboard.press('Control+s')
        page.wait_for_timeout(150)
        if page.query_selector('#modal:not([hidden]) [data-mv]'):
            page.locator('#modal [data-mv]').first.click()
        toast('저장했습니다')
    ids2 = ev("DB.people.filter(p => p.name === '겹침이름').map(p => p.id)")
    ev("""(ids => { const [a, b] = ids.map(id => IDX.person.get(id)); a.note = '첫 카드'; b.faith = '세례'; b.note = '둘째 카드'; b.status = '제적'; DB.visits.push(Object.assign(V0(b.hid), { date: '2025-03-03', text: '둘째 카드의 심방' })); reindex(); })""", ids2)
    c1 = counts()
    page.click('.tab[data-view="roster"]')
    page.click('[data-act="r-preset"][data-k="same"]')
    page.wait_for_selector('#r-table tbody tr')
    names = ev("[...document.querySelectorAll('#r-table .lk')].map(b => b.textContent)")
    ok('"같은 이름" 명단: 이름이 같은 카드만(모든 상태), 같은 이름끼리 붙어서', len(ids2) == 2 and names.count('겹침이름') == 2 and all(names.count(n) > 1 for n in names) and names == sorted(names, key=lambda n: names.index(n)), names[:12])
    for i in ids2:
        page.check('#r-table [data-pick="%s"]' % i)
    ok('같은 이름을 둘 이상 고르면 "한 장으로 합치기"가 나온다', page.is_visible('[data-act="r-merge"]'))
    page.click('[data-act="r-merge"]')
    page.wait_for_selector('#modal [data-mv]')
    labs = page.locator('#modal [data-mv]').all_inner_texts()
    page.locator('#modal [data-mv]', has_text='1990-01-01').click()
    ok('어느 카드를 남길지 묻는다(생년월일 · 소속 · 상태 · 휴대폰으로 가려 본다)', len(labs) == 3 and '1990-01-01' in labs[0] and '재적' in labs[0] and '1990-01-10' in labs[1] and '제적' in labs[1] and labs[2] == '취소' and toast('2장을 한 장으로 합쳤습니다'), labs)
    r = ev("DB.people.filter(p => p.name === '겹침이름').map(p => [p.birth, p.phone, p.faith, p.status, p.note, DB.visits.filter(v => v.hid === p.hid).map(v => v.text).join()])")
    ok('남긴 카드가 우선, 빈 칸만 채우고, 다른 생년월일 · 휴대폰은 기타에, 심방 기록은 따라온다', r == [['1990-01-01', '010-0000-7001', '세례', '재적', '첫 카드 / 둘째 카드 / 합친 카드: 생년월일 1990-01-10, 휴대폰 010-0000-7002', '둘째 카드의 심방']] and counts()['p'] == c1['p'] - 1 and counts()['h'] == c1['h'] - 1, (r, counts(), c1))

    section('주일학교 학생 명단(한글 파일 .hwpx · .hwp) 가져오기 — 양식 그대로, 사진까지')
    import struct
    import zipfile
    import zlib
    def mkpng(w, h, rgb):   # 시험용 작은 사진(단색)
        raw = b''.join(b'\x00' + bytes(rgb) * w for _ in range(h))
        ch = lambda k, d: struct.pack('>I', len(d)) + k + d + struct.pack('>I', zlib.crc32(k + d) & 0xffffffff)
        return b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + ch(b'IDAT', zlib.compress(raw)) + ch(b'IEND', b'')
    def mkform(name, sex, birth, tel, hobby, school, faith, addr, memo, fam, pic=False):   # 주일학교 양식의 표 한 개: [줄, 칸, 칸 합침, 줄 합침, 글, 사진]
        c = [[0, 0, 1, 1, '이    름'], [0, 1, 1, 1, name], [0, 2, 1, 1, '성 별'], [0, 3, 1, 1, sex], [0, 4, 1, 1, '생년월일'], [0, 5, 1, 1, birth], [0, 6, 1, 5, '' if pic else '(사진)', pic],
             [1, 0, 1, 1, '핸 드 폰'], [1, 1, 1, 1, tel], [1, 2, 1, 1, '취  미'], [1, 3, 3, 1, hobby], [2, 0, 1, 1, '학    교'], [2, 1, 1, 1, school], [2, 2, 1, 1, '신급'], [2, 3, 3, 1, faith],
             [3, 0, 1, 1, '주    소'], [3, 1, 5, 1, addr], [4, 0, 1, 1, '상담내용\n(참고사항)'], [4, 1, 5, 1, memo],
             [5, 0, 1, 1 + max(3, len(fam)), '가 족 사 항'], [5, 1, 1, 1, '이 름'], [5, 2, 1, 1, '관 계'], [5, 3, 1, 1, '생년월일'], [5, 4, 1, 1, '교회명(직분)'], [5, 5, 2, 1, '기  타']]
        for i in range(max(3, len(fam))):
            f = fam[i] if i < len(fam) else ['', '', '', '', '']
            c += [[6 + i, 1, 1, 1, f[0]], [6 + i, 2, 1, 1, f[1]], [6 + i, 3, 1, 1, f[2]], [6 + i, 4, 1, 1, f[3]], [6 + i, 5, 2, 1, f[4]]]
        return [x + [False] if len(x) == 5 else x for x in c]
    xesc = lambda v: v.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')
    def mkhwpx(title, forms, img):   # .hwpx: 압축 파일 안의 XML
        tc = lambda r, c, cs, rs, tx, pic: '<hp:tc><hp:subList>' + ''.join('<hp:p><hp:run>%s<hp:t>%s</hp:t></hp:run></hp:p>' % ('<hp:pic><hc:img binaryItemIDRef="image1"/></hp:pic>' if pic and i == 0 else '', xesc(line)) for i, line in enumerate(tx.split('\n'))) + '</hp:subList><hp:cellAddr colAddr="%d" rowAddr="%d"/><hp:cellSpan colSpan="%d" rowSpan="%d"/></hp:tc>' % (c, r, cs, rs)
        tbl = lambda cells: '<hp:p><hp:run><hp:tbl>' + ''.join('<hp:tr>' + ''.join(tc(*x) for x in cells if x[0] == r) + '</hp:tr>' for r in sorted({x[0] for x in cells})) + '</hp:tbl></hp:run></hp:p>'
        sec = '<?xml version="1.0" encoding="UTF-8"?><hs:sec xmlns:hs="http://www.hancom.co.kr/hwpml/2011/section" xmlns:hp="http://www.hancom.co.kr/hwpml/2011/paragraph" xmlns:hc="http://www.hancom.co.kr/hwpml/2011/core"><hp:p><hp:run><hp:t>%s</hp:t></hp:run></hp:p>%s</hs:sec>' % (xesc(title), ''.join(tbl(f) for f in forms))
        path = TMP / 'students.hwpx'
        with zipfile.ZipFile(path, 'w', zipfile.ZIP_DEFLATED) as z:
            z.writestr('mimetype', 'application/hwp+zip')
            z.writestr('Contents/content.hpf', '<?xml version="1.0" encoding="UTF-8"?><opf:package xmlns:opf="http://www.idpf.org/2007/opf/"><opf:manifest><opf:item id="image1" href="BinData/image1.png" media-type="image/png" isEmbeded="1"/></opf:manifest></opf:package>')
            z.writestr('Contents/section0.xml', sec)
            z.writestr('BinData/image1.png', img)
        return str(path)
    AD = '가상시 한글로 1'
    f1 = mkform('한글하나', '남', '2015.03.07 (만 11세)', '010) 0000-9001', '축구', '가상초 4학년', '유아세례', AD, '간식 선택에 주의', [['한글아빠', '부', '1985.OO.OO', '집사', ''], ['한글엄마', '모', '', '', '등록 안 하심'], ['한글맏이', '누나', '', '', '중고등부'], ['한글두리', '제', '', '', '']], pic=True)
    f2 = mkform('한글두리', '남', '2017.OO.OO', '', '', '', '', AD, '', [['한글아빠', '부', '', '', ''], ['한글엄마', '모', '', '', ''], ['한글하나', '형', '', '', '']])
    f0 = mkform('', '', '', '', '', '', '', '', '', [])
    c1 = counts()
    go_data()
    page.set_input_files('#d-hwp', mkhwpx('가상교회 초등부 학생 명단', [f1, f2, f0], mkpng(40, 30, (200, 120, 60))))
    page.wait_for_selector('#pv-hwp [data-go]')
    pv = page.inner_text('#pv-hwp')
    ok('.hwpx: 학생 표를 양식 그대로 읽는다 — 형제는 한 가정으로, 빈 표는 건너뛰고, 제목에서 부서를 안다', '1가정 · 5명' in pv and '새 가정 1 · 새로 넣는 사람 5명' in pv and '사진: 파일에 1장 · 새로 넣음 1장' in pv and '함께 가져옵니다' not in pv and '이름이 비어 있는 표 1개는 건너뛰었습니다' in pv and '나이로 소속을 정했습니다' not in pv, pv[:260])
    page.click('#pv-hwp [data-go]')
    toast('가져왔습니다')
    FAM = "(n => famOf(DB.people.find(p => p.name === n).hid).map(p => [p.name, p.rel, p.sex, p.birth, p.status, p.dept, p.office, p.phone, p.hobby, p.school, p.faith, p.note]))('한글하나')"
    r = ev(FAM)
    ok('… 칸마다 제자리에: 관계는 세대주 기준으로 바꾸고, 가족 줄은 직분이 적힌 분만 재적', r == [['한글아빠', '세대주', '남', '1985', '재적', '장년부', '집사', '', '', '', '', ''], ['한글엄마', '배우자', '여', '', '비교인', '', '', '', '', '', '', '등록 안 하심'],
        ['한글하나', '아들', '남', '2015-03-07', '재적', '초등부', '', '010-0000-9001', '축구', '가상초 4학년', '유아세례', '간식 선택에 주의'], ['한글두리', '아들', '남', '2017', '재적', '초등부', '', '', '', '', '', ''], ['한글맏이', '딸', '여', '', '비교인', '', '', '', '', '', '', '중고등부']]
        and ev("IDX.house.get(DB.people.find(p => p.name === '한글하나').hid).address") == AD and counts()['p'] == c1['p'] + 5 and counts()['h'] == c1['h'] + 1, r)
    ph = ev("(async () => { const p = DB.people.find(x => x.name === '한글하나'), d = await photoData(p), im = new Image(); im.src = d; await im.decode(); return [!!p.photo, d.slice(0, 23), im.naturalWidth, im.naturalHeight, DB.people.filter(x => x.photo && x.name.startsWith('한글')).length]; })()")
    ok('… 사진도 함께 들어간다(세로 3:4로 맞춰서)', ph == [True, 'data:image/jpeg;base64,', 360, 480, 1], ph)
    page.set_input_files('#d-hwp', str(TMP / 'students.hwpx'))
    page.wait_for_selector('#pv-hwp [data-go]')
    ok('같은 파일을 다시 가져와도 늘지 않는다. 사진 수는 한 곳에서 한 번만 알린다(파일에 든 수 · 새로 넣는 수 · 넣지 않는 수 — 발견 97)', '새 가정 0 · 새로 넣는 사람 0명' in page.inner_text('#pv-hwp .pv-res') and '사진: 파일에 1장 · 새로 넣음 0장 · 넣지 않음 1장' in page.inner_text('#pv-hwp .pv-res'), page.inner_text('#pv-hwp .pv-res'))
    page.click('#pv-hwp [data-x]')
    fa = mkform('한글봄', '여', '2015.03.03', '', '', '', '', '가상시 배움로 731', '', [['한글한부', '부', '1980.01.01', '', ''], ['한글한모', '모', '1982.02.02', '', '']])
    fb = mkform('한글별', '남', '2017.03.03', '', '', '', '', '', '', [['한글한부', '부', '1980.01.01', '', ''], ['한글한모', '모', '1982.02.02', '', '']])
    fc = mkform('한글솔', '남', '2016.03.03', '', '', '', '', '가상시 배움로 732', '', [['한글한부', '부', '1970.01.01', '', ''], ['한글딴모', '모', '1972.02.02', '', '']])
    res = []
    for forms in ([fa, fb, fc], [fa, fc, fb], [fb, fc, fa]):
        page.set_input_files('#d-hwp', mkhwpx('가상교회 초등부 학생 명단', forms, mkpng(4, 4, (9, 9, 9))))
        page.wait_for_selector('#pv-hwp [data-go]')
        res.append([page.inner_text('#pv-hwp').split('\n')[0][:20], ev("[...document.querySelectorAll('#pv-hwp .pv-all tbody tr')].map(r => r.children[0].textContent + r.children[1].textContent).join(' ')")])
        page.click('#pv-hwp [data-x]')
    ok('발견 75: 주소가 빈 학생이 아버지 이름만 같은 다른 집을 이어 붙이지 않는다 — 표의 순서와 상관없이 두 가정 · 일곱 명(부모 넷이 다 들어간다)', all(r[0].startswith('2가정 · 7명') for r in res) and all(sorted(r[1].replace('1', '').replace('2', '').split()) == sorted(['한글한부', '한글한모', '한글봄', '한글별', '한글한부', '한글딴모', '한글솔']) for r in res), res)
    page.set_input_files('#d-hwp', mkhwpx('가상교회 초등부 학생 명단', [mkform('구조손', '여', '2015.03.03', '', '', '', '', '가상시 배움로 751', '', [['구조부', '조부', '1950.01.01', '', ''], ['구조모', '조모', '1952.02.02', '', '']]), mkform('구작별', '남', '2017', '010-0000-0702', '', '', '', '가상시 배움로 752', '', [['구작부', '부', '1985.01.01', '', '']]), mkform('구작별', '남', '2017', '010-0000-0702', '', '', '', '가상시 배움로 752', '수정본', [['구작부', '부', '1985.01.01', '', '']]), mkform('구작별', '남', '2017', '010-0000-0799', '', '', '', '가상시 배움로 753', '', [['구딴부', '부', '1986.01.01', '', '']])], mkpng(4, 4, (9, 9, 9))))
    page.wait_for_selector('#pv-hwp [data-go]')
    rows140 = ev("[...document.querySelectorAll('#pv-hwp .pv-all tbody tr')].map(r => r.children[1].textContent + ':' + r.children[2].textContent)")
    ok('8차 발견 140: 부모 없이 조부 · 조모만 적은 학생은 조부가 세대주, 학생은 손녀', all(x in rows140 for x in ('구조부:세대주', '구조모:배우자', '구조손:손녀')), rows140)
    ok('8차 발견 90: 생년만 있는 같은 학생이 두 번 들어 있으면 한 번만(메모는 남기고), 부모 · 주소가 다른 같은 이름 아이는 따로', rows140.count('구작별:아들') == 2 and '같은 학생이 두 번 들어 있어 한 번만 넣습니다' in page.inner_text('#pv-hwp'), rows140)
    page.click('#pv-hwp [data-x]')
    ga = mkform('칠하봄', '여', '2015.03.03', '', '', '', '', '가상시 배움로 741', '', [['칠하부', '부', '1980.01.01', '', '']])
    gb = mkform('칠하별', '남', '2017.03.03', '', '', '', '', '가상시 배움로 741', '', [['칠하모', '모', '1982.02.02', '', '']])
    gc = mkform('칠하솔', '남', '2016.03.03', '', '', '', '', '가상시 배움로 741', '', [['칠하부', '부', '1980.01.01', '', ''], ['칠하모', '모', '1982.02.02', '', '']])
    res = []
    for forms in ([ga, gb, gc], [ga, gc, gb], [gc, gb, ga], [gb, ga, gc]):
        page.set_input_files('#d-hwp', mkhwpx('가상교회 초등부 학생 명단', forms, mkpng(4, 4, (9, 9, 9))))
        page.wait_for_selector('#pv-hwp [data-go]')
        res.append(page.inner_text('#pv-hwp').split('\n')[0][:9] + ('|둘 이상' if '맞는 가정이 둘 이상' in page.inner_text('#pv-hwp') else ''))
        page.click('#pv-hwp [data-x]')
    ok('발견 91: 아버지만 · 어머니만 · 둘 다 적은 세 표(주소가 같다)는 어느 순서로 넣어도 한 가정 · 다섯 명', all(x.strip() == '1가정 · 5명' for x in res), res)
    ja = mkform('구부봄', '여', '2015.03.03', '', '', '', '', '가상시 배움로 761', '', [['구부한', '부', '1980.01.01', '', '']])
    jb = mkform('구부별', '남', '2016.03.03', '', '', '', '', '가상시 배움로 761', '', [['구부한', '부', '', '', '']])
    jc = mkform('구부솔', '남', '2017.03.03', '', '', '', '', '가상시 배움로 761', '', [['구부한', '부', '1970.02.02', '', '']])
    res = []
    for forms in ([ja, jb, jc], [ja, jc, jb], [jb, ja, jc], [jb, jc, ja], [jc, ja, jb], [jc, jb, ja]):
        page.set_input_files('#d-hwp', mkhwpx('가상교회 초등부 학생 명단', forms, mkpng(4, 4, (9, 9, 9))))
        page.wait_for_selector('#pv-hwp [data-go]')
        res.append([page.inner_text('#pv-hwp').split('\n')[0][:9].strip(), '같은 이름의 분이 둘(1970-02-02, 1980-01-01)' in page.inner_text('#pv-hwp'), ev("[...document.querySelectorAll('#pv-hwp .pv-all tbody tr')].filter(r => r.children[1].textContent === '구부별').map(r => r.textContent.includes('부: 구부한(생년월일 없음 — 확인 필요)')).join()")])
        page.click('#pv-hwp [data-x]')
    ok('8차 발견 109: 아버지의 생년월일이 빈 표는, 같은 이름의 아버지가 둘이면 어느 순서로 넣어도 어느 집에도 붙이지 않는다(3가정 · 5명 — 그 아버지의 카드는 만들지 않고 기타에 적어 둠, 두 생년월일을 알림)', all(x == ['3가정 · 5명', True, 'true'] for x in res), res)
    ka = mkform('구열봄', '여', '2015.03.03', '', '', '', '', '가상시 배움로 771', '', [['구열부', '부', '1980.01.01', '집사', '기도제목 하나']])
    kb = mkform('구열별', '남', '2016.03.03', '', '', '', '', '가상시 배움로 771', '', [['구열부', '부', '1980.01.01', '타 교회 집사', '기도제목 둘']])
    res = []
    for forms in ([ka, kb], [kb, ka]):
        page.set_input_files('#d-hwp', mkhwpx('가상교회 초등부 학생 명단', forms, mkpng(4, 4, (9, 9, 9))))
        page.wait_for_selector('#pv-hwp [data-go]')
        res.append([page.inner_text('#pv-hwp').split('\n')[0][:9].strip(), '구열부: 두 표에 교회 · 직분이 다르게 적혀 있습니다' in page.inner_text('#pv-hwp'), ev("[...document.querySelectorAll('#pv-hwp .pv-all tbody tr')].filter(r => r.children[1].textContent === '구열부').map(r => [r.textContent.includes('기도제목 하나'), r.textContent.includes('기도제목 둘')].join()).join('|')")])
        page.click('#pv-hwp [data-x]')
    ok('8차 발견 110: 같은 아버지를 두 표에 다르게 적었으면(집사 / 타 교회 집사) 순서와 상관없이 같은 결과 — 다르게 적혔다고 알리고, 두 표의 기타(기도제목)를 다 남긴다', res[0] == res[1] == ['1가정 · 3명', True, 'true,true'], res)
    page.set_input_files('#d-hwp', mkhwpx('가상교회 청소년부 학생 명단', [mkform('한글청소', '남', '2011.06.05', '', '', '', '', '가상시 배움로 733', '', [])], mkpng(4, 4, (9, 9, 9))))
    page.wait_for_selector('#pv-hwp [data-go]')
    pv = ev("[...document.querySelectorAll('#pv-hwp .pv-all tbody tr')].map(r => r.children[5].textContent).join()")
    page.click('#pv-hwp [data-x]')
    ok('발견 76: 제목이 "청소년부"이면 중고등부다("소년부"에 먼저 걸려 초등부가 되지 않는다)', pv == '중고등부', pv)
    # .hwp(묶음 파일 안의 눌러 담은 레코드): 같은 양식을 이 형식으로 지어서 읽힌다 — 누나의 표(사진 포함)
    f3 = mkform('한글맏이', '여', '2010.05.05', '', '', '가상중 1학년', '', AD, '', [['한글아빠', '부', '', '', ''], ['한글엄마', '모', '', '', ''], ['한글하나', '제', '', '', '']], pic=True)
    hwp_bytes = ev("""async ([title, cells, png]) => {
      const X = await loadXLSX(), C = X.CFB, U = C.utils, z = n => new Array(n).fill(0), u16 = n => [n & 255, n >> 8];
      const rec = (tag, lv, d) => { const n = d.length, h = (tag | (lv << 10) | (Math.min(n, 0xfff) << 20)) >>> 0, a = [h & 255, (h >>> 8) & 255, (h >>> 16) & 255, h >>> 24]; if (n >= 0xfff) a.push(n & 255, (n >>> 8) & 255, (n >>> 16) & 255, n >>> 24); return a.concat(d); };
      const txt = s => [...s].flatMap(ch => u16(ch.charCodeAt(0))).concat([13, 0]);
      const para = (lv, s, pre) => rec(66, lv, z(22)).concat(rec(67, lv + 1, (pre || []).concat(txt(s))));
      const picRec = z(71).concat(u16(1), z(10));
      let body = para(0, title).concat(rec(71, 1, [0x20, 0x6c, 0x62, 0x74].concat(z(42))), rec(77, 2, z(28)));
      cells.forEach(([r, c, cs, rs, tx, pic]) => {
        body = body.concat(rec(72, 2, [1, 0, 0, 0, 32, 0, 0, 5].concat(u16(c), u16(r), u16(cs), u16(rs), z(31))));
        tx.split('\\n').forEach((line, i) => { body = body.concat(para(2, line, pic && i === 0 ? [11, 0].concat(z(12), [11, 0]) : null)); });
        if (pic) body = body.concat(rec(71, 3, [0x20, 0x6f, 0x73, 0x67].concat(z(40))), rec(76, 4, z(20)), rec(85, 5, picRec));
      });
      const head = z(256); [...'HWP Document File'].forEach((ch, i) => { head[i] = ch.charCodeAt(0); }); head[32] = 0; head[33] = 1; head[34] = 1; head[35] = 5; head[36] = 1;   // 눌러 담음
      const def = a => U._deflateRaw(new Uint8Array(a)), cfb = U.cfb_new();
      U.cfb_add(cfb, '/FileHeader', new Uint8Array(head));
      U.cfb_add(cfb, '/DocInfo', def(rec(18, 0, [1, 0, 1, 0, 3, 0].concat(txt('png').slice(0, 6)))));
      U.cfb_add(cfb, '/BodyText/Section0', def(body));
      U.cfb_add(cfb, '/BinData/BIN0001.png', def(png));
      return Array.from(new Uint8Array(C.write(cfb, { type: 'array' })));
    }""", ['가상교회 중고등부 학생 명단', f3, list(mkpng(30, 60, (60, 120, 200)))])
    page.set_input_files('#d-hwp', files=[{'name': 'students.hwp', 'mimeType': 'application/x-hwp', 'buffer': bytes(hwp_bytes)}])
    page.wait_for_selector('#pv-hwp [data-go]')
    pv = page.inner_text('#pv-hwp')
    ok('.hwp: 같은 양식을 읽는다 — 이미 있는 가족을 찾아 그 가정으로, 사진도 읽는다', '새 가정 0 · 새로 넣는 사람 0명' in pv and '사진: 파일에 1장' in pv and '기존 카드에 이어 적을 사람을 골라 주세요 (확인할 4줄)' in pv and '한글맏이' in pv, pv[:300])
    page.click('#pv-hwp [data-go]')
    toast('가져왔습니다')
    r = ev("(n => famOf(DB.people.find(p => p.name === n).hid).map(p => [p.name, p.rel, p.birth, p.status, p.dept, p.school, !!p.photo]))('한글하나')")
    ok('가족 줄로만 적혀 있던 누나(비교인)가 자기 부서 명단으로 들어오면 재적이 되고, 가족사항은 세대주 · 배우자 · 나이순', r == [['한글아빠', '세대주', '1985', '재적', '장년부', '', False], ['한글엄마', '배우자', '', '비교인', '', '', False], ['한글맏이', '딸', '2010-05-05', '재적', '중고등부', '가상중 1학년', True], ['한글하나', '아들', '2015-03-07', '재적', '초등부', '가상초 4학년', True], ['한글두리', '아들', '2017', '재적', '초등부', '', False]] and counts()['p'] == c1['p'] + 5, r)
    ok('기타 칸은 없는 내용만 덧붙인다(가족 줄에 적혀 있던 메모가 지워지지 않는다)', ev("DB.people.find(p => p.name === '한글맏이').note") == '중고등부')
    page.set_input_files('#d-hwp', files=[{'name': 'memo.txt', 'mimeType': 'text/plain', 'buffer': b'hello'}])
    ok('한글 파일이 아니면 알려 준다', toast('한글 파일(.hwp · .hwpx)이 아닙니다'))

    section('교육부 명단의 형제자매는 부모 · 자식이 아니다 · 생년월일만 다른 같은 사람은 한 장으로')
    r = ev("""(() => {
      const fam = (addr, rows, extra) => { const h = newHouse(); h.address = addr || ''; return Object.assign({ houses: [h], people: rows.map((o, i) => Object.assign(P0(), { id: uid(), hid: h.id, ord: i }, o)), visits: [], notes: [] }, extra || {}); };
      const who = re => DB.people.filter(p => re.test(p.name)).map(p => [p.name, p.birth, p.rel].join(' ')).sort(), R = {};
      const studs = [{ d: 'young', s: { name: '자매언니', birth: '2006-06-18', sex: '여', phone: '010-0000-7001', siblings: ['자매동생'] } }, { d: 'youth', s: { name: '자매동생', birth: '2008-04-27', sex: '여', phone: '010-0000-7002', siblings: ['자매언니'], faith: '입교', faithYear: 2024 } }];
      R.rels = buildCBCS(studs).people.map(p => p.name + ' ' + p.rel).sort();
      applyBundle(fam('가상시 자매구 자매로 1', [{ name: '자매엄마', rel: '세대주', sex: '여', office: '집사', dept: '장년부' }, { name: '자매언니', rel: '딸', sex: '여', birth: '2006-06-18', phone: '010-0000-7001', dept: '청년부' }, { name: '자매동생', rel: '딸', sex: '여', birth: '2009-01-08', phone: '010-0000-7002', dept: '중고등부' }]));
      const b = buildCBCS(studs), t = dryRun(b).trace.get(b.people.find(p => p.name === '자매동생').id); R.how = t.how; R.why = t.why;
      applyBundle(b); R.one = who(/^자매/); R.note = DB.people.find(p => p.name === '자매동생').note;
      applyBundle(buildCBCS(studs)); R.again = who(/^자매/); R.note2 = DB.people.find(p => p.name === '자매동생').note;
      /* 같은 가정 안의 같은 이름(전화 없음) */
      applyBundle(fam('', [{ name: '형제아빠', rel: '세대주', sex: '남', dept: '장년부' }, { name: '형제큰애', rel: '아들', sex: '남', birth: '2005-02-02', dept: '청년부' }, { name: '형제작은', rel: '아들', sex: '남', birth: '2010-03-03', dept: '중고등부' }]));
      const b2 = buildCBCS([{ d: 'young', s: { name: '형제큰애', birth: '2005-02-02', sex: '남', siblings: ['형제작은'] } }, { d: 'youth', s: { name: '형제작은', birth: '2011-03-03', sex: '남', siblings: ['형제큰애'] } }]);
      R.why2 = dryRun(b2).trace.get(b2.people.find(p => p.name === '형제작은').id).why; applyBundle(b2); R.bro = who(/^형제/);
      /* 근거가 없으면(다른 집, 전화 없음) 생년월일이 다른 같은 이름은 다른 사람 */
      applyBundle(fam('', [{ name: '남남하나', rel: '세대주', sex: '남', birth: '1990-01-01', dept: '청년부' }])); applyBundle(fam('', [{ name: '남남하나', rel: '세대주', sex: '남', birth: '1991-01-01', dept: '청년부' }])); R.other = who(/^남남/);
      /* 끄면 새 카드로 — 그래도 손녀가 아니라 딸 */
      applyBundle(fam('', [{ name: '끔엄마', rel: '세대주', sex: '여', dept: '장년부' }, { name: '끔언니', rel: '딸', sex: '여', birth: '2006-06-18' }, { name: '끔동생', rel: '딸', sex: '여', birth: '2009-01-08', phone: '010-0000-7012' }]));
      const b3 = fam('', [{ name: '끔언니', rel: '세대주', sex: '여', birth: '2006-06-18' }, { name: '끔동생', rel: '딸', sex: '여', birth: '2008-04-27', phone: '010-0000-7012' }]); b3.fix = new Map([[b3.people[1].id, { eid: DB.people.find(p => p.name === '끔동생').id, on: false, why: '' }]]);
      applyBundle(b3); R.off = who(/^끔/);
      /* 진짜 손주: 아들(세대주로 온 사람)이 서른 살 많다 */
      applyBundle(fam('가상시 조손로 1', [{ name: '조손할매', rel: '세대주', sex: '여', dept: '장년부' }, { name: '조손아비', rel: '아들', sex: '남', birth: '1975-05-05', dept: '장년부' }]));
      applyBundle(fam('가상시 조손로 1', [{ name: '조손아비', rel: '세대주', sex: '남', birth: '1975-05-05', dept: '장년부' }, { name: '조손아이', rel: '딸', sex: '여', birth: '2005-01-01', dept: '청년부' }])); R.grand = who(/^조손/);   // 주소가 같다(3대가 한 집)
      /* 같은 이름 목록의 "같은 사람?" */
      const tw = n => colVal(DB.people.filter(p => p.name === n)[0], 'twin'); R.twin = [tw('끔동생'), tw('남남하나'), tw('자매동생')];
      R.faith = ['2024.(입교)', '2024 세례', '2019.4.6 세례', '세례(2019)', '2024', '유아세례'].map(normFaith);
      R.train = ['새가족수료(26)', '성경공부반 수료 2026-2', '성경공부반 수료 26년 2학기', '제자훈련 1기', '알파코스 12', '새가족 수료 (2026)\\n큐티학교 수료 26년'].map(normTrain);
      return R; })()""")
    ok('한 집으로 묶인 학생은 형제자매다: 스무 살 넘은 언니를 세대주로, 동생을 그 딸로 적지 않는다', r['rels'] == ['자매동생 딸', '자매언니 딸'], r['rels'])
    ok('이름 · 휴대폰이 같고 생년월일만 다른 줄은 같은 사람으로 보고 미리 보기에 까닭을 적는다', r['how'] == 'near' and r['why'] == '생년월일만 다름(교적부 2009-01-08 ↔ 이 명단 2008-04-27) · 휴대폰이 같음', (r['how'], r['why']))
    ok('… 카드는 한 장, 관계는 딸 그대로(손녀가 아니다), 있던 생년월일을 두고 다른 쪽은 기타에 적는다', r['one'] == ['자매동생 2009-01-08 딸', '자매언니 2006-06-18 딸', '자매엄마  세대주'] and '생년월일이 2008-04-27로 적힌 명단도 있음' in r['note'], (r['one'], r['note']))
    ok('… 다시 가져와도 늘지 않고 기타도 되풀이되지 않는다', r['again'] == r['one'] and r['note2'] == r['note'], (r['again'], r['note2']))
    ok('전화가 없어도 같은 가정 안의 같은 이름은 같은 사람', r['why2'] == '생년월일만 다름(교적부 2010-03-03 ↔ 이 명단 2011-03-03) · 같은 가정' and r['bro'] == ['형제아빠  세대주', '형제작은 2010-03-03 아들', '형제큰애 2005-02-02 아들'], (r['why2'], r['bro']))
    ok('근거(휴대폰 · 같은 가정)가 없으면 생년월일이 다른 같은 이름은 다른 사람', r['other'] == ['남남하나 1990-01-01 세대주', '남남하나 1991-01-01 세대주'], r['other'])
    ok('미리 보기에서 끄면 새 카드로 넣되, 나이 차가 얼마 안 나는 형제자매를 손녀로 적지 않는다', r['off'] == ['끔동생 2008-04-27 딸', '끔동생 2009-01-08 딸', '끔언니 2006-06-18 딸', '끔엄마  세대주'], r['off'])
    ok('주소가 같은 3대(463): 아이가 있는 아들은 분가 — 아들은 세대주, 아이는 그 집의 딸', r['grand'] == ['조손아비 1975-05-05 세대주', '조손아이 2005-01-01 딸', '조손할매  세대주'], r['grand'])
    ok('명단 → 같은 이름: 휴대폰이 같거나 같은 가정이면 "같은 사람?"에 알려 준다', r['twin'] == ['휴대폰이 같음', '', ''], r['twin'])
    ok('신급: 연도를 앞에 적은 것도 "입교(2024)" 모양으로', r['faith'] == ['입교(2024)', '세례(2024)', '세례(2019)', '세례(2019)', '2024', '유아세례'], r['faith'])
    ok('교육내용: 내용(수료연도-학기) 모양으로. 알아볼 수 없는 것은 적은 대로', r['train'] == ['새가족수료(26)', '성경공부반 수료(26-2)', '성경공부반 수료(26-2)', '제자훈련 1기', '알파코스 12', '새가족 수료(26), 큐티학교 수료(26)'], r['train'])

    section('7차 바깥 검토(발견 79–91): 심방 보존 · 사람과 가정 구별 · 다시 가져오기 · 가족관계와 소속')
    JS7 = (HERE / 'review7.js').read_text(encoding='utf-8')
    r = ev(JS7[JS7.index('async () =>'):])
    ok('발견 79: 날짜 · 소견이 같아도 심방자 · 기도제목이 다른 심방은 둘 다 남는다(모든 칸이 같은 것만 하나로). 같은 줄을 다시 가져와도 늘지 않는다', r['v79'] == ['건강', '취업'] and r['v79b'] == 3, (r['v79'], r['v79b']))
    ok('발견 80: 이름 · 생년월일이 같은 남녀 — 성별이 빈 줄은 휴대폰 · 주소가 맞는 분에게(교적부의 순서와 상관없이). 가릴 수 없으면 묻는다', r['v80'] == ['남:- 여:칠표식'] * 2 and r['v80ask'] == ['new', '이름 · 생년월일이 같은 분이 여럿이라 가릴 수 없음'], (r['v80'], r['v80ask']))
    ok('발견 81: 이름 · 생년월일이 같은 세대주라도 주소와 배우자가 다르면 두 가정 · 여섯 명. 다시 가져와도 그대로', r['v81'] == [2, 6] and r['v81again'] == [0, 0, 2, 6], (r['v81'], r['v81again']))
    ok('발견 82: 생년월일이 한 줄에만 있어도 분가는 한 번, 심방은 그 집에만 — 줄의 순서를 뒤집어도, 전화가 없어도, 다시 가져와도', all(x == [[1, '세대주', 2, 0], [1, 0, 0, 0, 1]] for x in r['v82']), r['v82'])
    ok('발견 83 · 463: 부모와 사는 아들의 가족은 따로 배우자 · 아들 · 딸로 서고, 세 번 가져와도 다섯 명', r['v83'] == [[5, 5, 5, 0], ['배우자', '아들', '딸']], r['v83'])
    ok('발견 84: 새 세대주의 배우자로 온 다른 집의 딸(본인 휴대폰 같음)은 새 카드 없이 그 집으로 옮기고 장년부로. 근거가 약한 짝은 버리지 않고 묻는다', r['v84'] == [1, '배우자', '장년부', True] and r['v84ask'] == ['new', '이름은 같지만 부모(세대주)가 다른 가정의 자녀입니다'], (r['v84'], r['v84ask']))
    ok('발견 85 · 463: 세대주가 이름으로만 적힌 가족도 그분을 새 가정의 세대주로 하고 배우자 · 딸로', r['v85'] == ['배우자(다른 집)', '딸(다른 집)'], r['v85'])
    ok('발견 86: 혼인해 분가한 청년부 부부는 처음부터 둘 다 장년부. 다시 가져오면 바뀌는 것이 없다', r['v86'] == [['장년부', '장년부'], 2, 0, 0], r['v86'])
    ok('발견 87: 형의 배우자가 있다고 미혼 동생을 혼인한 것으로 보지 않는다(혼인이 적힌 큰아들과 며느리, 외아들과 며느리는 넣을 때 이미 분가 · 장년부)', r['v87'] == [], r['v87'])
    ok('발견 88: 배우자가 있는 두 카드를 합치면 배우자가 둘이 된다는 것과 합친 뒤의 가족을 알려 준다', r['v88'] == [['칠꽃잎', '칠여울'], ['세대주 칠한솔', '배우자 칠꽃잎', '배우자 칠여울']], r['v88'])
    ok('발견 95: 세 장을 합칠 때 알려 주는 "합친 뒤의 가정 · 따로 남는 가정"이 실제 결과와 같다', r['v95'] == [[['세대주 칠셋장', '배우자 칠셋처'], ['칠셋부 2']], 1, ['세대주 칠셋장', '배우자 칠셋처'], ['칠셋부', '칠셋모']], r['v95'])
    ok('발견 89: 사람이 켠 줄은 다음에 가져올 때도 알아본다(메모가 없어도). 메모가 같다는 것만으로는 켜지 않는다', r['v89ask'][0] == 'new' and r['v89'] == [1, 'near', '전에 같은 사람으로 정한 줄', 0] and r['v89memo'] == ['new', '이 줄의 메모가 이분의 기타 칸에 이미 있습니다 — 같은 분이면 켜세요'], (r['v89ask'], r['v89'], r['v89memo']))
    ok('발견 90: 같은 학생이 한 묶음에 두 번 있으면 한 사람으로(메모는 남긴다)', r['v90'] == [1, 2, 'twin', '수정본'], r['v90'])
    ok('8차 발견 98: 주소를 카드에 넣지 않는 오래된 명단에서도 배우자가 다른 동명 세대주 두 집을 합치지 않는다(두 가정 · 네 명). 다시 가져와도 그대로, 근거로 쓴 주소는 남기지 않는다', r['v98'] == [2, 4, False] and r['v98again'] == [0, 0, 2, 4], (r['v98'], r['v98again']))
    ok('8차 발견 103: 사람이 켠 줄의 표시가 다른 가정의 같은 이름 자녀를 끌어오지 않는다(메모는 각자의 카드에)', r['v103'] == ['가집메모', '나집메모', 2], r['v103'])
    ok('8차 발견 104: 그 표시는 서버에 올리는 사람 문서에도 들어간다', r['v104'] == [['a1', 'b2'], False], r['v104'])
    ok('8차 발견 126: 세대주와 마흔 살 넘게 차이 나는 진짜 손녀는 "딸로 바꾸기"에 나오지 않는다(세대주의 생년월일을 모르는 집만 나온다)', r['v126'] == ['팔동생'], r['v126'])
    ok('8차 발견 100: 부모가 다른 집의 같은 이름 · 같은 생일 자녀 — 따로 넣든, 뒤집어 다시 넣든, 한꺼번에 넣든 두 가정 · 여섯 명', r['v100'] == [[2, 6], [0, 2, 6], [2, 6]], r['v100'])
    ok('8차 발견 101: 배우자가 없어도 주소 · 전화가 모두 다른 동명 세대주 두 줄은 두 사람(둘째의 메모는 둘째 카드에)', sorted(x.split(':')[1] for x in r['v101']) == ['-', '구후배 이력'], r['v101'])
    ok('8차 발견 102: 전화는 이분, 주소는 저분을 가리키면 정하지 않고 묻는다', r['v102'][0] == 'new' and '서로 다른 분을 가리킵니다' in r['v102'][1], r['v102'])
    ok('8차 발견 105: 가릴 근거가 없는 줄을 사람이 켜서 이었으면 다시 가져올 때 그 결정을 따른다(새 카드 0)', r['v105'] == ['same', 0, ['남:-', '여:구결정']], r['v105'])
    ok('8차 발견 106: 새집 세대주 줄에 생년월일이 없어 사람이 켜서 이은 경우에도 분가는 한 번, 심방은 새집에만 — 순서를 뒤집어도, 세 번 넣어도', all(x == [1, 2, 1, 0] for run in r['v106'] for x in run), r['v106'])
    ok('8차 발견 107: 부모와 사는 아들의 본인 줄에 생년월일이 없어도 카드를 새로 만들지 않고 분가한 한 가정으로(두 번 넣어도 다섯 명 · 두 가정)', r['v107'] == [5, 2, ['배우자', '아들', '딸']], r['v107'])
    ok('8차 발견 108: 본인 줄 없이 세대주를 이름으로만 적은 부부도 둘 다 장년부', r['v108'] == ['장년부', '장년부', '배우자', '딸'], r['v108'])
    ok('8차 발견 112 · 113: 가정 합치기도 같은 심방 규칙, 세 장을 합칠 때 심방은 남기는 카드의 마지막 가정으로', r['v112'] == ['건강', '취업'] and r['v113'] == [['취업 심방'], 0, ['구셋장', '구셋처']], (r['v112'], r['v113']))
    ok('8차 발견 119: 생년월일이 없고 전화 · 주소를 카드에 넣지 않는 줄도 세 번 가져와 한 명(전화는 카드에 남지 않는다)', r['v119'] == [1, '', False], r['v119'])
    ok('8차 발견 121: 생년월일 말고도 주소 · 번호가 다르면 잇지 않고 묻는다(두 사람으로)', r['v121'][0][0] == 'new' and '생년월일 말고' in r['v121'][0][1] and r['v121'][1:] == [1, 2], r['v121'])
    ok('8차 발견 122 · 123: 교육부 명단 — 생년월일이 없는 같은 이름 학생 둘을 다 남기고, 보호자가 다르면 주소가 같아도 두 집', r['v122'] == ['남', '여'] and r['v123'] == 2, (r['v122'], r['v123']))
    ok('8차 발견 124 · 125: 어른 남매의 여동생은 부모 집의 딸로(혼인했다고 짐작하지 않음), 손녀의 남동생은 손자로', r['v124'] == [['구누나 자매', '구오빠 세대주'], '딸', True, False] and r['v125'] == ['손자', '손녀', False], (r['v124'], r['v125']))
    ok('8차 발견 127: 교육내용 — 성경 범위(12-3) · 달(2026.5) · 0학기는 바꾸지 않는다', r['v127'] == ['제자훈련 1기', '창세기 12-3', '새가족 수료 2026.5', '성경공부반 수료(26-2)', '성경공부반 수료 2026년 0학기', '새가족 수료(26)', '성경공부반 수료(26-2)'], r['v127'])
    ok('8차 발견 128 · 131 · 137: 한글 날짜도 연도로, 없는 날짜는 그대로, 예정 · 취소는 세례교인으로 세지 않음 / 날짜 모르는 제적을 보관해도 날짜는 모르는 채 / 전도회 충돌 · 미가입', r['v128'] == ['세례(2019)', '세례 2019-45-54', '세례(예정)', False, False, True] and r['v131'] == ['보관', '', '구사유'] and r['v137'] == ['2여전도회', '', '가선교회, 가전도회'], (r['v128'], r['v131'], r['v137']))
    k = r['kin'][0]
    ok('가족 관계: 다른 가정의 조부모 · 증조부 · 삼촌 · 숙모 · 사촌 · 종조부 · 당숙, 외가의 외할머니 · 이모까지 호칭과 촌수로 찾는다(*는 다른 가정)', [k.get(n) for n in ('친조부', '친조모', '친증조', '친삼촌', '친숙모', '친사촌', '친종조', '친당숙', '친외모', '친이모', '친아빠', '친누이')] == ['할아버지:2*', '할머니:2*', '증조할아버지:3*', '삼촌:3*', '숙모:3*', '사촌:4*', '종조부:4*', '당숙:5*', '외할머니:2*', '이모:3*', '아버지:1', '여동생:2'], k)
    ok('… 몇 대가 함께인지 세고(소천하신 증조부는 빼고 3대), 윗사람 쪽에서 보면 손자 · 며느리의 시아버지 · 숙모의 조카', r['kin'][1:] == [3, '손자:2*', '시아버지:1*', '배우자의 조카:3*'], r['kin'][1:])
    ok('… 가져오기로 분가하면 부모 카드가 저절로 이어져 부모 집에서 "아들(다른 가정)"로 보인다', r['kinSplit'] == [True, True], r['kinSplit'])
    ok('이번에는 보류: 보류한 줄은 넣지 않고 가족은 그대로 넣는다. 세대주를 보류하면 그 가족도 함께 미룬다', r['hold'] == [1, 0, 1, 2, 0, 0], r['hold'])
    ok('다른 카드 찾기: 직접 고른 카드에 이어 적는다(이름이 달라도 새 카드를 만들지 않고 빈 칸만 채움)', r['other'] == [0, '직접고름', 0], r['other'])
    two = ['구구바다@구구바다+구구하늘', '구구보라@구구보라+구구하늘']
    ok('8차 발견 99: 같은 이름 · 같은 생년월일의 세대주 두 줄에 서로 다른 배우자 줄이 딸려 있으면 두 가정(전화가 없어도). 뒤집어 다시 넣어도 그대로', r['v99'] == [[2, two], [0, 2, two]], r['v99'])
    ok('8차 발견 111: 일부만 적힌 심방과 자세한 심방은 어느 쪽이 먼저 와도 한 건(자세한 쪽으로 채운다)', r['v111'] == [2, ['구목사', '구목사']], r['v111'])
    ok('8차 발견 133: 달력에 없는 날짜(2월 30일)를 가려낸다(윤년의 2월 29일 · 연-월만 적은 것은 그대로)', r['v133'] == [True, False, False, False], r['v133'])
    ok('8차 발견 135: 신급 칸에 연도를 옮겨도 월 · 일까지 적힌 원문은 기타에 남는다', r['v135'] == ['세례(2019)', '세례 2019-04-06 / 가기록'], r['v135'])
    ok('부모 카드 찾기: 기타 칸의 "부: ○○○ / 모: ○○○"와 같은 이름의 카드가 하나뿐일 때만 권한다(같은 이름이 둘이거나 성별이 어긋나면 권하지 않음)', r['kinSug'] == ['찾기둘:pa:친삼촌', '찾기학생:ma:찾기엄마', '찾기학생:pa:찾기아빠'], r['kinSug'])
    # ── 분가한 자녀: 사람 · 지금 가정 · 가족 관계를 따로 본다 ──
    WANT = [7, 3, {'A': '아버지', 'Y': '배우자', 'M': '남동생', 'W': '남동생의 배우자', 'P': '아들', 'O': '조카'}, '사촌', 0]   # 일곱 명 · 세 가정 · 큰아들에게서 본 호칭 · 두 손자는 사촌 · 모두 재적
    F = r['fam']
    ok('분가 가족(옛 교적: 아버지 + 아들 둘 / 최근 교적: 두 아들의 가정) 아홉 줄을 한 번에 넣으면 일곱 명 · 세 가정이고, 큰아들에게 아버지 · 남동생 · 배우자 · 아들 · 조카가 모두 이어진다(두 손자는 사촌)', F['one'] == WANT, F['one'])
    ok('… 줄을 거꾸로 · 섞어서 넣어도 같다', F['rev'] == WANT and F['mix'] == WANT, (F['rev'], F['mix']))
    ok('오래된 명단 방식(주소를 남기지 않음)으로 옛 교적을 먼저 넣고 최근 교적을 넣어도 세 가정이다 — 두 아들은 분가하고 아버지 집의 심방은 그대로', F['oldNew'] == [WANT, {'A': '사가 아버지 집', 'L': '', 'M': ''}], F['oldNew'])
    ok('최근 교적을 먼저 넣고 옛 교적을 넣어도 일곱 명 · 세 가정이다 — 두 아들의 가정 · 배우자 · 자녀 · 심방은 그대로 두고 아버지 카드만 잇는다(새 카드를 만들지 않고, 아버지를 아들 집의 세대주로 넣지 않는다)', F['newOld'] == [WANT, {'A': '', 'L': '오가 형 집', 'M': '오가 동생 집'}, 0, 2], F['newOld'])
    ok('모든 칸 가져오기로 넣고, 거꾸로 다시 넣어도 같다', F['full'] == [WANT, WANT], F['full'])
    ok('두세 번 되풀이해 넣어도(옛 · 최근 · 거꾸로 · 한꺼번에) 새로 생기는 사람이 없고, 세 집의 심방이 사라지거나 늘거나 옮겨지지 않는다', F['repeat'] == [WANT, {'A': '칠가 아버지 집', 'L': '칠가 형 집', 'M': '칠가 동생 집'}, [0, 0, 0, 0, 0, 0]], F['repeat'])
    ok('섞인 출처(예전 CBCS 명단 · 주일학교 한글 파일 · 옛 엑셀 · 최근 엑셀)를 세 가지 순서로, 두 번씩 넣어도 일곱 명 · 세 가정(물어보는 줄 없이)', F['srcA'] == [WANT, 0] and F['srcB'] == [WANT, 0] and F['srcC'] == [WANT, 0], (F['srcA'], F['srcB'], F['srcC']))
    ok('근거가 없으면 정하지 않는다: 아들 둘 + 손자 둘만 있는 집 — 손자끼리는 "형제자매 또는 사촌", 아들과 손자는 "아버지 또는 삼촌" · "아들 또는 조카"(확인 필요). 할아버지 · 손자 · 형제는 그대로', r['grandAsk'] == ['형제자매 또는 사촌/ask', '아버지 또는 삼촌/ask', '아들 또는 조카/ask', '할아버지/ok', '손자/ok', '남동생/calc'], r['grandAsk'])
    ok('부모 카드는 고른 분만 잇는다 — 그분의 지금 배우자를 어머니로 정하지 않고 "확인 필요"로 보여 준다(재혼일 수 있다)', r['noAuto'][:4] == [True, '', False, '어머니/ask'] and '친부모가 맞으면' in r['noAuto'][4], r['noAuto'])
    D = r['dupes']
    ok('이미 들어와 있는 "카드 두 장"(부모 집의 아들 카드 + 자기 가정의 세대주 카드)을 찾아낸다 — 생년월일이 일까지 같으면 근거 충분, 아니면 약함. 저절로 합치지 않는다', D[0] == [['두장딴', '두장부', '세대주', False], ['두장형', '두장부', '세대주', True]] and D[1] == 7, D[:2])
    ok('… "같은 사람으로 연결하고 분가 유지": 자녀 카드만 없어지고 자기 가정(세대주 · 배우자 · 심방)은 그대로, 아버지 카드가 이어지고 옛 메모가 남는다. "다른 사람"으로 적어 둔 짝은 다시 묻지 않는다', D[2:] == [1, '세대주', True, '옛 메모', ['두장형', '두장형처'], ['두장형 집 심방'], 0, 6], D[2:])
    ok('부모 카드(pa · ma)는 서버에 올리는 사람 문서와 백업을 되살린 자료에도 남는다', r['keepPa'] == [True, True], r['keepPa'])
    # ── 독립 검증(11296ac) 뒤: 저절로 정해 버리지 않는다 · 정한 것은 기억한다 · 손주의 부모는 적힌 것만 ──
    G = r['gv']
    ok('우선 1(가): 옛 아들 줄에 생년월일이 없고 아버지와 두 동명인이 번호 하나를 함께 쓰면 따로 둔다 — 여섯 명. 미리 보기에 풀어 둔 채 묻고("이 번호는 다른 분도 씁니다"), 메모와 아버지 선을 옮기지 않는다(오래된 명단 방식 · 모든 칸)', G['aLite'] == [6, ['다른 사람 · 새 카드(명단)'], True, ['동명|1981|세대주||', '동명||아들||']] and G['aFull'] == [6, ['다른 사람 · 새 카드(명단)'], True, ['동명|1981|세대주||', '동명||아들|동명별도성도|']], (G['aLite'], G['aFull']))
    ok('우선 1(나): 이름 · 생년월일 · 성별이 같은데 전화가 다르면 기본은 보류 — 그 줄은 넣지 않고, 다른 세대주의 카드에 메모 · 아버지 선이 생기지 않는다', G['b'][0] == [3, ['이번에는 보류(명단)'], 1, ['동명|1981|세대주||']], G['b'][0])
    ok('… 켜면 한 사람으로(메모와 아버지 카드가 이어진다), 같은 명단을 다시 넣으면 정한 대로 기억한다(새 사람 0명)', G['b'][1] == [3, ['동명|1981|세대주|옛집메모|부']] and G['b'][2] == [0, ['같은 사람 · 분가 유지(명단)'], 3], G['b'][1:])
    ok('우선 1(다): 따로 넣을 때 — 동명 · 함께 쓰는 전화인데 생년월일이 다르면 기본은 보류. "다른 사람 · 새 카드"를 고르면 따로 서고, 두 카드에 표시가 남아 다시 넣어도 묻지 않는다', G['cNew'] == [3, ['이번에는 보류'], 1, 4, [1, 1], [0, 0, [], 4], ['동명|1981|세대주||', '동명|1982|아들||']], G['cNew'])
    ok('… 켜면 같은 사람(분가 유지 — 다르게 적힌 생년월일은 기타에 남긴다), 같은 명단을 다시 넣어도 보류로 돌아가지 않고 그분으로', G['cSame'] == [3, ['이번에는 보류'], 1, 3, [0], [0, 0, ['같은 사람 · 분가 유지'], 3], ['동명|1981|세대주|생년월일이 1982-02-02로 적힌 명단도 있음|부']], G['cSame'])
    ok('대조: 이름이 다르고 전화만 같은 두 사람은 묻지 않고 따로 둔다', G['ctl'] == [2, 0], G['ctl'])
    A9 = G['again']
    ok('우선 2: 최근 두 가정을 넣고 생년월일이 빈 옛 아들 줄을 넣으면 아홉 명 — 이름만 같은 줄은 풀어 둔 채 묻고(기본값으로 두면 "다른 사람" 표시를 남기지 않아 다듬기에 그대로 나온다)', A9[:4] == [9, ['다른 사람 · 새 카드', '다른 사람 · 새 카드'], [0, 0], 2], A9[:4])
    ok('… 다듬기에서 두 건을 "같은 사람으로 연결하고 분가 유지"로 정리하면 일곱 명. 같은 옛 명단을 두 번 더 넣어도 새 사람 0명 · 일곱 명 · 세 가정이고(부모 카드를 끊어도 줄의 표시로 알아본다) 두 집의 심방은 그대로', A9[4:] == [7, [0, ['같은 사람 · 분가 유지', '같은 사람 · 분가 유지']], [0, 7], [0, ['같은 사람 · 분가 유지', '같은 사람 · 분가 유지'], 7], ['독사 형 집', '독사 동생 집'], 3], A9[4:])
    ok('… 손으로 적은 카드(명단의 표시가 없음)를 합친 경우에도, 그분의 카드에 이어진 부모 카드로 알아본다', G['parlink'][:5] == [2, 0, ['같은 사람 · 분가 유지', '같은 사람 · 분가 유지'], True, 7], G['parlink'])
    ok('… 정한 것을 이름만 같은 다른 사람에게 쓰지 않는다: 다른 아버지의 아들 줄(같은 이름 · 생년월일 없음)은 풀어 둔 채 묻고, 기본값으로는 새 카드', G['parlink'][5] == [['다른 사람 · 새 카드'], 2, 2], G['parlink'][5])
    ok('한 파일에 아홉 줄: 두 아들의 줄은 "이 명단의 다른 줄과 같은 사람"으로 켜 둔 채 보이고 풀 수 있다. 한 줄을 풀면 여덟 명 — 다시(거꾸로도) 넣어도 여덟 명이고 그 줄은 다시 묻지 않는다', G['twin'] == [['다른 사람 · 새 카드(명단)', '같은 사람 · 분가 유지(명단)'], 8, [1, 1], [0, ['같은 사람 · 분가 유지(명단)']], [0, 8], 0], G['twin'])
    ok('다른 집 부모 가정에 딸로 적힌 분은 세대주(아버지) 카드만 잇는다 — 그 배우자는 어머니로 저장하지 않고 "확인 필요"로 보여 준다(9차 발견 155). "사람 1명"으로 센다', G['kin2'] == [1, 1, True, 4, '독자부', '', 'ask'], G['kin2'])
    ok('우선 3: 손주의 부모는 적힌 근거가 있을 때만 — 조부와 손자 둘만 있으면 "형제자매 또는 사촌"이고 가계도에는 손주마다 "부모 미상" 가지(2개)', G['grand'][0] == ['형제자매 또는 사촌/ask', 2], G['grand'][0])
    ok('… 그 집에 아들 부부가 한 쌍뿐이면 분가할 때 손주가 함께 가되(463) 부모가 적혀 있지 않았으니 아버지 · 어머니 · 할아버지 · 형제자매는 모두 "확인 필요"(21차 711)', G['grand'][1] == ['형제자매 또는 사촌/ask', '아버지/ask', '어머니/ask', '아들/ask', '할아버지/ask', 4], G['grand'][1])
    ok('3대가 한 주소: 아들 가족은 분가해 아이는 그 집의 아들, 아버지 · 어머니는 적힌 관계 · 할아버지는 이어진 관계(463)', G['three'] == [4, 2, '아들', None, None, '아버지/ok', '어머니/ok', '할아버지/calc'], G['three'])
    ok('(시험 정리) 기본값으로 따로 둔 줄은 다듬기의 "카드 두 장"에 남아 있다 — 사람이 정할 때까지 감추지 않는다', G['left'] == ['독가동명', '독나동명', '독하형'], G['left'])
    ev('reindex()')

    section('9차 바깥 검토(발견 141–179): 분가와 가정 배정 · 가릴 수 없는 가족 · 부모 연결 · 옛 명단 · 다듬기')
    JS9 = (HERE / 'review9.js').read_text(encoding='utf-8')
    N = ev(JS9[JS9.index('async () =>'):])
    W3 = ['부:세대주 | 심방 10-01 | 101', '제:세대주(부=부) 제처:배우자 제손:아들 | 심방 10-03 | 303', '형:세대주(부=부) 형처:배우자 형손:아들 | 심방 10-02 | 202']
    q = N['s148']
    ok('발견 148: 아들을 "장남 · 차남"으로 적어도 아들과 같다 — 옛 명단 → 최근 명단을 세 번 넣어도 7명 · 3가정, 집마다 심방 1건, 형의 배우자 · 아들 · 동생 호칭이 맞다', q[0] == ['7·3'] * 3 and q[1] == W3 and q[2:5] == ['배우자/ok', '아들/ok', '남동생/calc'], q[:5])
    ok('… 최근 명단부터 넣어도, 한 묶음으로 넣어도 같다', q[5] == ['7·3'] * 3 and q[6] == W3 and q[7] == '7·3' and q[8] == W3, q[5:])
    q = N['s150']; ONE = ['부:세대주 형:아들 형처:며느리 형손:손자(부=형) | 심방  |  77']; TWO = ['부:세대주 | 심방  |  77', '형:세대주(부=부) 형처:배우자 형손:아들 | 심방  |  77']
    ok('발견 150: 주소가 같은 3대는 부모 먼저 · 최근 먼저 · 한 파일 어느 순서로 넣어도 4명 · 2가정(463: 결혼한 아들은 분가 · 주소는 그대로)', q[0] == [['4·2'] * 2, TWO] and q[1][:2] == [['4·2'] * 2, TWO] and q[2] == [['4·2'] * 2, TWO], q[:3])
    ok('… 미리 보기에 "같은 사람 · 분가 유지"로 보이고, 다시 넣어도 그대로(한 파일이어도)', q[1][2][0] == ['같은 사람 · 분가 유지'] and '한 가정으로 묶는' not in q[1][2][1] and q[3] == [['같은 사람 · 분가 유지'], TWO, '새 가정 0 · 새로 넣는 사람 0명'] and q[4] == [['같은 사람 · 분가 유지'], TWO], q[1:])
    q = N['s151']
    ok('발견 151: 옛 명단(주소 없음)의 아들이 혼자 세대주로 오면 기본은 보류 — 아버지 집의 주소 · 심방에 손대지 않는다(다시 넣어도 보류)', q['hold'] == [['skip'], '새 가정 0 · 새로 넣는 사람 0명 · 보류 1줄(이번에는 넣지 않음)', '새 가정 0 · 새로 넣는 사람 0명 · 보류 1줄(이번에는 넣지 않음)', ['부:세대주 형:아들 제:아들 | 심방  | ']], q['hold'])
    ok('… "분가"를 고르면 혼자 서고 주소 · 심방이 그 집에(아버지 카드를 잇는다), "함께 삶"을 고르면 아버지 집에 — 다시 넣으면 더 바뀌지 않는다', q['two'][0] == ['two'] and '분가해 따로 서는 가정 1' in q['two'][1] and q['two'][2:] == ['새 가정 0 · 새로 넣는 사람 0명', ['부:세대주 제:아들 | 심방  | ', '형:세대주(부=부) | 심방 10-02 | 202']]
       and q['one'][0] == ['one'] and q['one'][2:] == ['새 가정 0 · 새로 넣는 사람 0명', ['부:세대주 형:아들 제:아들 | 심방 10-02 | 202']], (q['two'], q['one']))
    ok('발견 152: 열다섯 살 경계 — 14년 · 꼭 15년 차이는 부모 · 자녀로 보지 않고(2명 · 1가정), 16년 · 15년 하루 차이는 분가(3명 · 2가정)', N['s152'] == ['2·1', '2·1', '3·2', '3·2'], N['s152'])
    AL = ['부:세대주 | 심방 10-01 | 101', '형:세대주 형처:배우자 형손:아들 | 심방 10-02 | 202']; ALP = [AL[0], '형:세대주(부=부) 형처:배우자 형손:아들 | 심방 10-02 | 202']
    ok('발견 153: "보호자"로 적힌 분이 자기 가정의 세대주로도 오면 두 순서 모두 4명 · 2가정(부모 · 자녀로 잇지 않는다)', N['s153'] == [[['4·2'] * 2, AL]] * 2, N['s153'])
    q = N['s154']
    ok('발견 154: 옛집에 며느리로 있던 분이 아들 집의 배우자로 오면 두 순서 모두 4명 · 2가정 — 며느리 카드가 새로 생기지 않는다(교적부에 있는 주소는 다른 주소가 와도 그대로)', q[0] == [['4·2'] * 2, [ALP[0], ALP[1].replace('202', '101')]] and q[1] == [['4·2'] * 2, ALP], q[:2])
    ok('… 옛 명단을 주소 없이 먼저 넣었어도 며느리가 있는 아들은 이미 분가라 묻지 않고, 빈 주소를 채우며 손자만 새로 생긴다. 다시 넣으면(최근 · 옛) 0명', q[2][0] == [] and '새로 넣는 사람 1명' in q[2][1] and '보류' not in q[2][1] and q[2][4] == ['부:세대주 | 심방  | ', '형:세대주(부=부) 형처:배우자 형손:아들 | 심방 10-02 | 202'] and q[2][5:] == ['새 가정 0 · 새로 넣는 사람 0명'] * 2, q[2])
    q = N['s155']; SP = ['부:세대주 새모:배우자 | 심방  | 101', '형:세대주(부=부) 형처:배우자 형손:아들 | 심방  | 202']
    ok('발견 155 · 163: 아버지의 지금 배우자를 어머니로 저장하지 않는다 — 세 순서 모두 아버지 카드만 잇고 그분은 "어머니 · 확인 필요". 부모 카드를 잇는 사람 1명이 미리 보기에 늘 나온다', all(x[0] == SP and x[1] == '어머니/ask' and x[2] is True for x in q) and q[0][3] == 1 and q[1][3] == 1 and q[2][3] == '어머니/ok', q)
    q = N['s161']
    ok('발견 161: "다른 사람"으로 정한 줄은 옛 명단과 최근 명단을 한 파일로 다시 넣어도 그대로 두 사람이다(미리 보기에서 정한 것 · 다듬기에서 정한 것)', q[0][:4] == [8, 8, 8, 0] and q[0][4][0] == '부:세대주 형:아들 | 심방  | ' and q[1] == [2, 9, 0, 3], q)
    ok('발견 143 · 169: 같은 날 같은 소견의 심방이 칸을 나눠 여러 번 와도 어느 순서든 한 건으로 모이고, 빈 칸을 채운 것을 센다', N['s143'] == ['111', '111', '111', [0, 1], [0, 1, '111']], N['s143'])
    q = N['s141']; PAIR = ['동명:세대주 처이:배우자 | 심방 10-02 | ', '동명:세대주 처일:배우자 | 심방 10-01 | ']
    ok('발견 141: 이름 · 생년월일이 같은 두 세대주의 배우자 둘은 기본이 보류 — 세대주 없는 세 번째 집을 만들지 않고 심방도 2건뿐', q[0] == [['skip', 'skip'], '새 가정 2 · 새로 넣는 사람 2명 · 보류 2줄(이번에는 넣지 않음) · 심방 기록 2건', 2, 2, 2, True], q[0])
    ok('… 어느 세대주의 가족인지 고르면 4명 · 2가정 · 심방 2건(줄을 뒤집어 다시 넣어도 0명). 처음부터 골라 넣어도 같다', q[1] == ['새 가정 0 · 새로 넣는 사람 2명 · 있던 가정에 더하는 사람 2명', 4, 2, 2, PAIR] and q[2] == [0, 4, 2, 2] and q[3] == ['새 가정 2 · 새로 넣는 사람 4명 · 심방 기록 2건', 4, 2, 2, PAIR], q[1:4])
    ok('… "따로 둠"을 고르면 혼자 새 가정으로 서고, 기타에 "확인 필요"와 적혀 있던 최근 심방일을 남긴다(심방 기록은 만들지 않는다)', q[4][:3] == ['새 가정 3 · 새로 넣는 사람 3명', 3, 0] and '확인 필요' in q[4][3] and '예전 명단의 최근 심방일 2026-09-09' in q[4][3], q[4])
    q = N['s149']
    ok('발견 149: 예전 CBCS 명단의 학생 — 적힌 부모 이름과 주소가 교적부의 한 가정과 맞으면 그 가정에 넣는다고 미리 보기에 보이고(풀 수 있다), 넣으면 그 집의 아들', q[0] == [['넘노제 가정에 넣음 / 아버지 · 어머니 이름과 주소가 같음'], '새 가정 0 · 새로 넣는 사람 1명 · 있던 가정에 더하는 사람 1명', ['제:세대주 제처:배우자 손:아들 | 심방  | 303'], '아버지/ok'] and q[1] == [[], '새 가정 0 · 새로 넣는 사람 0명', 3], q[:2])
    ok('… 체크를 풀면 따로 두고(새 가정), 한쪽 이름만 맞고 주소가 다르면 권하지 않는다', q[2][:2] == [['따로 둠(새 가정) / 아버지 · 어머니 이름과 주소가 같음'], '새 가정 1 · 새로 넣는 사람 1명'] and q[3] == [[], 3], q[2:])
    ok('발견 158: 예전 CBCS에서 이름 · 생년월일이 같아도 성별 · 보호자가 다르면 다른 학생 — 어느 순서든 둘 다 남고 알려 준다. 진급으로 두 부서에 있던 같은 학생은 한 번만', N['s158'] == [['남', '여'], 2, ['남', '여'], True, False, [2, 2], [1, True]], N['s158'])
    ok('발견 159: 형제자매 칸의 이름이 같아도 보호자 · 주소가 다르게 적혀 있으면 한 집으로 묶지 않고 알려 준다(어긋나지 않으면 묶는다)', N['s159'] == [2, True, 1], N['s159'])
    q = N['s142']
    ok('발견 142: 한글 학생 표 두 장에 아버지의 교회 · 직분이 다르게 적혀 있으면 미리 보기에서 교인인지 고른다 — 기본은 비교인(두 메모는 남는다), 고르면 장년부 재적', q == [['0'], True, [['비교인', '', '집사', True]], ['1'], [['재적', '장년부', '집사']], [3, 1]], q)
    ok('발견 166: 외조부 · 외조모와 사는 손주는 외손자로 적고, 호칭도 외할아버지 · 외할머니 · 외손자', N['s166'] == [['외조부:세대주 외조모:배우자 손:외손자 | 심방  | 길 5'], '외할아버지/ok', '외할머니/ok', '외손자/ok'], N['s166'])
    ok('발견 145: 수상경력 칸의 글을 가른다 — 침례 · 원입 · "2019년 세례"는 기타로, 새가족 수료는 교육내용으로, 상 이름만 지울 것', N['s145'] == {'train': ['새가족 수료 2020'], 'note': ['침례 2020', '원입 2001', '2019년 세례'], 'drop': ['개근상']}, N['s145'])
    ok('발견 146: 기타에 적힌 부모 이름의 카드가 둘 이상이면 나이로 한 사람만 남아도 권하지 않는다(하나뿐일 때만 권한다)', N['s146'] == ['넘초자식→넘초아비'], N['s146'])
    ok('발견 162: 이어 둔 아버지 카드가 서로 다른 두 장을 합칠 때 그 차이를 알리고, 남기는 카드의 아버지가 남으며 다른 쪽은 기타에 적어 둔다', N['s162'] == [[['아버지', '넘코부일(1950-01-01 · 넘코부일 가정)', '넘코부이(1952-01-01 · 넘코부이 가정)']], 1, '넘코부일', True], N['s162'])
    ok('발견 177 · 178: 받은 일정 가운데 날짜가 없는 줄을 센다. 체험판은 주소가 적혀 있어도 지어낸 일정만 쓴다', N['s177'] == [1, 2, ['demo', 'demo']] and N['s144'] == [True, False, False, True], (N['s177'], N['s144']))
    section('후속 독립 검증(316ca10 기준): 정정이 먼저 · 순서를 바꿔도 같은 판정 · 한쪽 부모만 이은 단계')
    JSV = (HERE / 'verify2.js').read_text(encoding='utf-8')
    FV = ev(JSV[JSV.index('async () =>'):])
    HOLD3 = '새 가정 0 · 새로 넣는 사람 0명 · 보류 3줄(이번에는 넣지 않음)'
    q = FV['u1']
    ok('미해결 1: 옛집을 먼저 넣고 현재 집을 따로 넣어도 한 파일일 때와 같은 판정 — ① 이름만 같고 번호를 함께 쓰면 "새 카드"(6명 · 2가정, 현재 세대주에게 옛 메모 · 아버지가 넘어가지 않는다). 다시 넣으면 0명', q[0] == [[['새 카드 만들기'], '새 가정 1 · 새로 넣는 사람 3명 · 심방 기록 1건', 6, 2], [[], 0, 6], ['형:세대주 형처:배우자 형손:아들']], q[0])
    ok('… ② 이름 · 생일은 같은데 전화가 다르면, ③ 생일이 다르고 함께 쓰는 번호만 같으면 기본은 보류(그 가정 세 줄을 넣지 않는다). 다시 넣어도 보류', all(x == [[['이번에는 보류'], HOLD3, 3, 1], [['이번에는 보류'], 0, 3], []] for x in q[1:]), q[1:])
    q = FV['u1on']
    ok('… ②에서 사람이 "같은 사람"으로 켜면 그때 분가하고(옛 메모 · 아버지 카드가 따라간다) 다시 넣으면 0명', '분가해 따로 서는 가정 1' in q[0] and q[1:5] == [5, 2, 0, []] and q[5] == ['부:세대주 제:아들', '형:세대주(부=부)[동명별도성도] 형처:배우자 형손:아들'], q)
    q = FV['u2']
    ok('미해결 2: "다른 카드 찾기"로 이름이 다른 카드를 직접 고른 결정을 기억한다 — 같은 파일을 두 번 더 넣어도 6명 그대로이고, 고른 카드에 켜 둔 채("전에 같은 사람으로 정한 줄") 나온다. 메모는 고른 카드에만', q[0] == [6, 6, 6, ['기존 카드에 연결'], True, [0, 0], True, ''] and q[1] == [6, 6, 6, ['같은 사람 · 분가 유지'], True, [0, 0], True, ''], q)
    ok('미해결 3: 옛집(아버지 · 그 배우자 · 아들)부터 넣어도 분가하면서 이은 부모 카드가 미리 보기에 나온다. 아버지의 지금 배우자는 어머니로 저장하지 않는다', FV['u3'] == [True, 1, '뒤라부', ''], FV['u3'])
    q = FV['n1']; SEP = ['부:세대주 제:아들 형:아들[다른사람추가상담]', '형:세대주[동명별도성도] 형처:배우자 형손:아들']
    ok('새 발견 1: 같은 사람으로 이어 둔 줄을 다음 파일에서 "다른 사람"으로 풀면 새 카드가 생기고(행 안내와 합계가 같다) 새 메모는 그 카드에만 — 현재 세대주에게 가지 않는다. 전에 이어 둔 표시와 아버지 카드도 물린다', all(x[:4] == [5, ['다른 사람 · 새 카드'], True, 6] and x[5] == SEP for x in q), q)
    ok('… 그 뒤 두 번 더 넣어도 그 줄은 다시 켜져 나오지 않고 0명(6명 그대로)', all(x[4] == [0, 0, 0, 6] for x in q), [x[4] for x in q])
    q = FV['n2']
    ok('새 발견 2: 처음에 따로 넣어 두 장이 된 줄을 다음에 "같은 사람"으로 켜면 — 미리 보기에 따로 만들어 둔 카드가 있다고 알리고, 그 카드를 한 장으로 합친다(6명 → 5명, 부자 관계도 하나). 다시 넣으면 0명', q == [6, True, True, 5, [['같은 사람 · 분가 유지'], 0, 5], ['부:세대주 제:아들', '형:세대주(부=부)[동명별도성도] 형처:배우자 형손:아들']], q)
    q = FV['n3']
    ok('새 발견 3: 다듬기에서 정리한 7명 — 같은 옛 파일은 두 줄이 켜진 채 0명. 한 줄을 "다른 사람"으로 풀면 8명이고, 그 뒤 두 번 더 넣어도 그 줄은 다시 켜지지 않아 0명(7→8→9→10으로 늘지 않는다)', q[:4] == [9, 7, ['같은 사람 · 분가 유지'] * 2, 0] and q[4:7] == [[2, 1, 8], [1, 0, 8], [1, 0, 8]], q[:7])
    ok('… 풀어 둔 뒤 옛 줄에 새 메모를 적어 넣으면 따로 둔 카드에만 들어가고, 세대주 카드의 아버지 연결은 끊긴 그대로다', q[7] == ['부:세대주 형:아들[분리뒤새메모]', '제:세대주(부=부) 제처:배우자 제손:아들', '형:세대주 형처:배우자 형손:아들'], q[7])
    ok('새 발견 4: 정리한 뒤 옛집에서 형제 한 줄을 빼고 현재 집과 한 파일(5줄)로 넣어도 이어 둔 부모 카드로 알아본다 — 0명 · 7명 · 3가정. 2줄 · 9줄도 0명', FV['n4'] == [['같은 사람 · 분가 유지'], True, 0, 7, 0, 0, 7, 3], FV['n4'])
    q = FV['n5']
    ok('새 발견 5: 같은 사람으로 정한 뒤 현재 집을 이름 · 생일만 같은 다른 가정(전화 · 주소 · 배우자가 다름)으로 바꿔 넣으면 — 예전 결정은 원래 카드에만 쓰이고, 새 가정의 세대주에게 옛 메모 · 아버지가 붙지 않는다', q == [['같은 사람 · 분가 유지', '새 카드 만들기'], 3, 8, ['형:세대주 딴처:배우자 딴손:아들', '형:세대주(부=부)[동명별도성도] 형처:배우자 형손:아들']], q)
    q = FV['n6']
    ok('새 발견 6: 다른 아버지의 아들이 이름 · 생일까지 같아도 그분의 카드에 다른 분이 아버지로 이어져 있으면 기본은 보류 — 메모가 넘어가지 않고 아버지도 그대로', q == [['이번에는 보류'], True, 1, 8, ['형:세대주(부=부) 형처:배우자 형손:아들']], q)
    q = FV['n7']
    ok('새 발견 7: 손자에게 며느리만 어머니로 먼저 이어도 조부와 다른 손주가 가족 관계에 남는다(아버지는 "아버지 또는 삼촌 · 확인 필요"). 조부 쪽에서도 손주 둘, 가계도도 같다', q[0] == ['부:할아버지/ok', '며:어머니/ok', '자:아버지 또는 삼촌/ask', '이:형제자매 또는 사촌/ask'] and q[1] == ['일:손자/ok', '이:손자/ok'] and q[2] == ['친가:부[자+며,(미상)[일],(미상)[이]]'] and q[3] == ['-:부[자+며,(미상)[일],(미상)[이]]'], q[:4])   # 며느리만 이은 손주는 부부의 자녀로 그리지 않고 "한쪽 부모 미확인" 가지에 둔다(10차 발견 216)
    ok('… 근거 글도 "어머니 카드만 이어져 있다"고 적고, 아버지까지 이으면 아버지 · 어머니로 확정된다', '어머니(뒤칠며) 카드만 이어져 있고' in q[4] and q[5][:3] == ['부:할아버지/ok', '자:아버지/ok', '며:어머니/ok'], q[4:])
    q = FV['n8']
    ok('새 발견 8: 한 손주에게는 부 · 모, 다른 손주에게는 부만 이어 둔 형제 — 어느 쪽에서 읽어도 근거에는 둘 다에게 이어진 아버지만 적는다(어머니는 한쪽에서 "확인 필요")', q == ['남동생/calc', '뒤칠일 · 뒤칠이 두 분은 뒤칠자의 아들입니다', '형/calc', '뒤칠이 · 뒤칠일 두 분은 뒤칠자의 아들입니다', '어머니/ask'], q)
    ok('새 발견 9: 외손자로 적힌 손주는 부모 카드가 없어도 외할아버지 — 그 집의 아들은 외삼촌, 딸은 "어머니 또는 이모", 사위는 "아버지 또는 이모부"', FV['n9'] == ['조:외할아버지/ok', '남:외삼촌/ask', '딸:어머니 또는 이모/ask', '서:아버지 또는 이모부/ask', '이:형제자매 또는 사촌/ask'], FV['n9'])
    # 새 발견 10: "○○○ 처부모"로 찾아도 그분에게 맞는 말(여자이면 시부모)로 적는다
    page.click('.tab[data-view="card"]')
    ev("(() => { setSide('a'); render(); })()")
    page.fill('#q', '뒤칠며 처부모')
    page.wait_for_selector('#list-body .xside.kq')
    kq = ' '.join(page.inner_text('#list-body').split())
    ok('새 발견 10: "○○○ 처부모"로 찾아도 결과의 제목은 그분에게 맞는 말로 적는다(여자이면 "시부모") — 제목과 줄의 호칭(시아버지)이 어긋나지 않는다', '의 시부모 · 1명' in kq and '처부모 ·' not in kq and '시아버지' in kq, kq[:200])
    page.fill('#q', '')
    # 새 발견 11: 기타에 적힌 부모 이름과 "같은 집의 아들 · 며느리"가 같은 분이면 단추도, 다듬기의 줄도 한 번만
    ev("(p => { setSide('e'); render(); return openHouse(p.hid, p.id); })(DB.people.find(p => p.name === '뒤십일'))")
    page.wait_for_function("() => IDX.person.get(S.mid) && IDX.person.get(S.mid).name === '뒤십일' && !!document.querySelector('.kinblk')")
    sugs = ev("[...document.querySelectorAll('.kinblk [data-act=\"kin-sug\"]')].map(b => b.textContent.trim())")
    ok('새 발견 11: 카드의 부모 카드 잇기 단추는 부 · 모 하나씩(같은 분을 가리키는 두 근거를 두 번 내지 않는다)', FV['n11'] == [['pa:뒤십자', 'ma:뒤십며']] * 2 and sugs == ['기타의 부 뒤십자 카드 잇기', '기타의 모 뒤십며 카드 잇기'], (FV['n11'], sugs))
    go_data()
    page.click('[data-act="d-tidy"]')
    page.wait_for_selector('#pv-tidy [data-kin]')
    td = ev("(() => { const t = document.querySelector('#pv-tidy'), kin = [...t.querySelectorAll('[data-kin]')].map(c => c.closest('li').textContent.replace(/\\s+/g, ' ').trim()).filter(v => v.includes('뒤십일')), gue = [...t.querySelectorAll('[data-gue]')].map(c => c.closest('li').textContent).filter(v => v.includes('뒤십일')).length, head = [...t.querySelectorAll('.pv > b')].map(b => b.textContent).find(v => v.includes('부모 카드를 이을 수 있는')) || ''; return { kin, gue, head }; })()")
    ok('… 다듬기에서도 한 줄씩만 나오고(손주의 부모 확인 목록에 되풀이하지 않는다) 근거 두 가지를 함께 적는다. 제목은 사람 수와 카드 수를 따로 센다', len(td['kin']) == 2 and td['gue'] == 0 and all('같은 집의' in v for v in td['kin']) and RX.search(r'\d+명 · 이을 부모 카드 \d+장', td['head']), td)
    # 발견 144: 제적 창에 없는 날짜를 적으면 오늘 날짜로 바꿔 적지 않고 창을 그대로 둔다
    page.click('.tab[data-view="card"]')
    ev("(p => { setSide('a'); render(); return openHouse(p.hid, p.id); })(DB.people.find(p => p.name === '넘터심방'))")
    page.wait_for_function("() => IDX.person.get(S.mid) && IDX.person.get(S.mid).name === '넘터심방' && !!document.querySelector('.card.ro')")
    menu('넘터심방 — 제적')
    h0 = ev("document.querySelector('#modal .modal').getBoundingClientRect().height")
    page.fill('#so-date', '2026-02-30')
    modal('제적')
    st = ev("({ open: !document.querySelector('#modal').hidden && !!document.querySelector('#so-date'), bad: document.querySelector('#so-hint').classList.contains('bad'), msg: document.querySelector('#so-hint').textContent, status: DB.people.find(p => p.name === '넘터심방').status, h: document.querySelector('#modal .modal').getBoundingClientRect().height })")
    page.fill('#so-date', '날짜아님')
    modal('제적')
    st2 = ev("[!!document.querySelector('#so-date'), DB.people.find(p => p.name === '넘터심방').status]")
    ok('발견 144: 제적 창에 없는 날짜(2026-02-30)나 날짜가 아닌 글을 적으면 창이 닫히지 않고 같은 자리에서 알린다(오늘 날짜로 바꿔 적지 않는다, 창의 높이도 그대로)', st['open'] and st['bad'] and '없는 날짜' in st['msg'] and st['status'] == '재적' and abs(st['h'] - h0) < 1 and st2 == [True, '재적'], (st, h0, st2))
    page.fill('#so-date', '2026-02-28')
    modal('제적')
    ok('… 맞는 날짜를 적으면 그 날짜로 제적한다', toast('제적으로 바꿨습니다') and ev("(p => [p.status, p.statusDate])(DB.people.find(p => p.name === '넘터심방'))") == ['제적', '2026-02-28'])
    ev("(p => { p.status = '재적'; p.statusDate = ''; p.statusNote = ''; reindex(); })(DB.people.find(p => p.name === '넘터심방'))")
    # 발견 147: 가계도를 열자마자 인쇄를 눌러도 사진을 다 읽은 뒤에 인쇄한다. 읽지 못한 사진은 수를 알린다
    ev("(() => { window.__pd0 = window.photoData; window.__pdFail = false; window.photoData = async q => { await new Promise(r => setTimeout(r, 500)); if (window.__pdFail) throw new Error('x'); return 'data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAACADs='; }; DB.people.find(p => p.name === '넘가부').photo = 'fake'; const p = DB.people.find(p => p.name === '넘가형'); window.__printed = 0; return openHouse(p.hid, p.id); })()")
    page.wait_for_function("() => IDX.person.get(S.mid) && IDX.person.get(S.mid).name === '넘가형' && !!document.querySelector('.kinblk [data-act=\"kin-tree\"]')")
    page.click('.kinblk [data-act="kin-tree"]')
    page.wait_for_selector('#ft-print')
    page.click('#ft-print')
    early = ev("[window.__printed, document.querySelector('#print').innerHTML.includes('ftimg')]")
    page.wait_for_function("() => window.__printed === 1")
    late = ev("[document.querySelector('#print').innerHTML.includes('class=\"ftimg\"'), document.querySelector('#print').innerHTML.includes('읽지 못해')]")
    ok('발견 147: 가계도를 열자마자 인쇄를 눌러도 사진을 다 읽은 뒤에 인쇄한다(늦게 읽힌 사진이 빠지지 않는다)', early == [0, False] and late == [True, False], (early, late))
    ev("document.querySelector('#print').innerHTML = ''")
    page.click('#ft-x')
    ev("(() => { window.__pdFail = true; window.__printed = 0; })()")
    page.click('.kinblk [data-act="kin-tree"]')
    page.wait_for_selector('#ft-print')
    page.click('#ft-print')
    page.wait_for_function("() => window.__printed === 1", timeout=20000)
    ok('… 사진을 읽지 못하면(한 번 더 읽어 본 뒤) 몇 장이 빠졌는지 알리고 인쇄한다', toast('사진 1장을 읽지 못해') and '사진 1장은 읽지 못해 빠졌습니다' in ev("document.querySelector('#print').textContent"))
    ev("(() => { document.querySelector('#print').innerHTML = ''; window.photoData = window.__pd0; DB.people.find(p => p.name === '넘가부').photo = ''; })()")
    page.click('#ft-x')
    page.click('.tab[data-view="card"]')
    # 가족 관계: 카드에서 보고, 누르면 그분의 카드로, 부모 카드 잇기
    ev("(p => { setSide('e'); render(); openHouse(p.hid, p.id); })(DB.people.find(p => p.name === '친나'))")
    page.wait_for_selector('.kinblk .kchip.far')
    kb = page.inner_text('.kinblk')
    ok('가족 관계가 카드에 보인다: 몇 대가 함께 · 다른 가정의 친척 수 · 윗대부터 아랫대까지', '3대가 함께' in kb and '다른 가정의 친척' in kb and all(x in kb for x in ('조부모 대', '부모 대', '같은 대', '친당숙', '친이모')) and page.locator('.kinblk [data-act="kin-link"]').count() == 0, kb[:300])
    page.click('.kinblk [data-act="kin-tree"]')
    page.wait_for_selector('.ft .ftp.me')
    ft = page.inner_text('#modal')
    ok('가계도: 맨 윗대 어른부터 그림으로(친가 · 외가). 부부는 한 칸, 본인은 진하게, 재적이 아닌 분은 흐리게', '친가' in ft and '외가' in ft and all(x in ft for x in ('친증조', '친조부', '친종조', '친당숙', '친사촌', '친외모', '친이모')) and page.locator('.ftwrap').count() == 2 and page.inner_text('.ft .ftp.me b') == '친나' and page.locator('.ft .ftp.off:has-text("친증조")').count() == 1, ft[:200])
    page.click('.ft [data-ft]:has-text("친당숙")')
    page.wait_for_function("() => IDX.person.get(S.mid) && IDX.person.get(S.mid).name === '친당숙'")
    ok('… 가계도에서 이름을 누르면 그분의 카드로 간다', '당질' in page.inner_text('.kinblk') or '친나' in page.inner_text('.kinblk'), page.inner_text('.kinblk')[:200])
    ev("(p => { setSide('e'); render(); openHouse(p.hid, p.id); })(DB.people.find(p => p.name === '친나'))")
    page.wait_for_selector('.kinblk .kchip.far')
    page.click('.kinblk .kchip.far:has-text("친삼촌")')
    page.wait_for_function("() => IDX.person.get(S.mid) && IDX.person.get(S.mid).name === '친삼촌'")
    ok('… 친척 이름을 누르면 그분의 카드로 간다(장년부 쪽으로 넘어간다)', ev('S.side') == 'a')
    ev("(p => openHouse(p.hid, p.id))(DB.people.find(p => p.name === '친이모'))")
    page.click('.kinblk [data-act="kin-join"]')
    page.click('#pop-menu button:has-text("아버지 카드 잇기")')
    page.fill('#pk-q', '친조부')
    page.click('#pk-list [data-pk]')
    ok('부모 카드 잇기: 찾아서 고르면 그분이 이어진다(이미 이어 둔 어머니는 그대로)', toast('아버지 카드로 친조부') and ev("(p => [IDX.person.get(p.pa).name, IDX.person.get(p.ma).name])(DB.people.find(p => p.name === '친이모'))") == ['친조부', '친외모'])
    page.click('.kinblk [data-act="kin-unlink"][data-k="pa"]')
    page.wait_for_function("() => DB.people.find(p => p.name === '친이모').pa === ''")
    ok('… 끊기', '친조부' not in page.inner_text('.kinblk'))
    # ── 교적 정리: 직분(받은 해) · 직분순 · 정렬 고르기 ──
    of = ev("""[['장로 2021', '장로(21)'], ['장로(2021년)', '장로(21)'], ['장로(21)', '장로(21)'], ['안수집사', '안수집사'], ['권사 98', '권사(98)'], ['장로(은퇴)', '장로(은퇴)'], ['', '']].map(([a, b]) => normOffice(a) === b)
      .concat([officeKind('장로(21)') === '장로', officeYear('장로(21)') === 2021, officeYear('권사(98)') === 1998, officeYear('집사') === 0, officeKind('장로(은퇴)') === '장로(은퇴)', isDeacon('서리집사(22)'), !isDeacon('성도')])""")
    ok('직분 칸은 "직분(받은 해)" — 장로(21): "장로 2021" · "장로(2021년)"으로 적어도 같은 꼴로 맞추고, 해를 뗀 직분과 받은 해를 따로 읽는다', all(of), of)
    ev("""(() => { const h = newHouse(); DB.houses.push(h); let n = 0; const add = (name, sex, birth, office) => DB.people.push(Object.assign(P0(), { id: uid(), hid: h.id, ord: n++, name, sex, birth, office, dept: '장년부', status: '재적', rel: n === 1 ? '세대주' : '' }));
      add('직순담임', '남', '1960-01-01', '담임목사(05)'); add('직순시무갑', '남', '1965-01-01', '장로(21)'); add('직순성도', '남', '1990-01-01', ''); add('직순서리', '남', '1980-01-01', '집사(22)'); add('직순원로', '남', '1940-01-01', '원로장로(01)');
      add('직순시무정', '남', '1955-01-01', '장로'); add('직순안수', '남', '1972-01-01', '안수집사(18)'); add('직순은퇴', '남', '1950-01-01', '은퇴장로(10)'); add('직순시무을', '남', '1960-01-01', '시무장로(21)'); add('직순시무병', '남', '1970-01-01', '장로(15)'); add('직순전도', '남', '1985-01-01', '전도사');
      add('직순여집', '여', '1982-01-01', '서리집사(23)'); add('직순명권', '여', '1950-01-01', '명예권사(20)'); add('직순여성', '여', '1995-01-01', '성도'); add('직순시권', '여', '1962-01-01', '권사(19)'); add('직순은권', '여', '1945-01-01', '은퇴권사(08)');
      reindex(); setSide('a'); render(); })()""")
    page.click('.tab[data-view="roster"]')
    page.click('[data-act="r-preset"][data-k="all"]')
    page.fill('#r-filters [data-f="q"]', '직순')
    names = lambda: ev("rosterRows().map(p => p.name.slice(2))")
    opts = page.locator('#r-order option').all_inner_texts()
    ok('명단에 "정렬" 고르기가 있다: 가나다순 · 나이순 · 직분순(남) · 직분순(여) · 직분순(남녀 함께) · 등록순 · 목장 · 셀순 · 가정별', [o.replace('정렬: ', '') for o in opts] == ['가나다순', '나이순(연장자부터)', '나이순(어린 분부터)', '직분순(남)', '직분순(여)', '직분순(남녀 함께)', '등록순(작성일)', '목장 · 셀순', '가정별(세대주 · 가족)'] and page.input_value('#r-order') == 'name', opts)
    page.select_option('#r-order', 'rankM')
    m = names()
    ok('직분순(남): 남자만 — 담임목사, (교역자), 원로장로, 은퇴장로, 시무장로, 안수집사, 서리집사, 성도. 같은 직분은 받은 해가 이른 분부터, 해가 같으면 연장자, 해가 없으면 그 뒤',
       m == ['담임', '전도', '원로', '은퇴', '시무병', '시무을', '시무갑', '시무정', '안수', '서리', '성도'] and page.input_value('#r-filters [data-f="sex"]') == '남' and '직분' in page.inner_text('#r-table thead'), m)
    page.select_option('#r-order', 'rankF')
    f = names()
    ok('직분순(여): 여자만 — 은퇴권사, 시무권사, 명예권사, 서리집사, 성도', f == ['은권', '시권', '명권', '여집', '여성'] and page.input_value('#r-filters [data-f="sex"]') == '여', f)
    page.select_option('#r-order', 'rank')
    b = names()
    ok('직분순(남녀 함께): 장로 다음에 권사, 그다음 안수집사 · 서리집사(서리집사끼리는 받은 해 순) · 성도', b == ['담임', '전도', '원로', '은퇴', '시무병', '시무을', '시무갑', '시무정', '은권', '시권', '명권', '안수', '서리', '여집', '성도', '여성'] and page.input_value('#r-filters [data-f="sex"]') == '', b)
    page.select_option('#r-order', 'rankM')
    page.select_option('#r-order', 'old')
    o = names()
    ok('나이순(연장자부터): 직분순(남)이 걸어 둔 성별 추리기는 풀리고, 생년월일이 이른 분부터', o[:2] == ['원로', '은권'] and set(o[2:4]) == {'은퇴', '명권'} and o[-1] == '여성' and len(o) == 16 and page.input_value('#r-filters [data-f="sex"]') == '', o)
    page.select_option('#r-order', 'young')
    y = names()
    page.select_option('#r-order', 'name')
    g = names()
    ok('나이순(어린 분부터) · 가나다순', y[0] == '여성' and y[-1] == '원로' and g == sorted(g) and len(g) == 16, (y[:3], g[:4]))
    page.click('#r-table thead th[data-k="phone"]')
    ok('칸 제목을 눌러 정한 차례는 "칸 제목으로 정함"으로 보인다', page.input_value('#r-order') == '' and '칸 제목으로 정함' in page.locator('#r-order option').first.inner_text())
    page.select_option('#r-order', 'rankM')
    page.select_option('#r-filters [data-f="office"]', '장로')
    k = names()
    page.select_option('#r-filters [data-f="office"]', '')
    ok('직분으로 추릴 때는 받은 해를 떼고 견준다("장로" → 장로(21) · 장로(15) · 장로)', k == ['시무병', '시무갑', '시무정'], k)
    n0 = ev('window.__printed || 0')
    page.click('[data-act="r-print"]')
    page.wait_for_function('n => window.__printed > n', arg=n0)
    pr = ev("[...document.querySelectorAll('#print tbody tr')].map(tr => tr.textContent).filter(t => t.includes('직순')).map(t => /직순(..)/.exec(t)[1] + (/직순.../.test(t) ? /직순..(.)/.exec(t)[1] : ''))")
    ok('인쇄도 고른 차례 그대로 나온다(직분순 남)', [x[:2] for x in pr][:4] == ['담임', '전도', '원로', '은퇴'] and len(pr) == 11, pr)
    page.select_option('#r-order', 'name')
    page.fill('#r-filters [data-f="q"]', '')
    page.click('.tab[data-view="card"]')
    ev("(p => { setSide('a'); render(); openHouse(p.hid, p.id); })(DB.people.find(p => p.name === '직순시무정'))")
    page.wait_for_selector('.card.ro')
    page.click('[data-act="edit"]')
    page.wait_for_selector('.card.edit')
    setv(own('office'), '장로 2019')
    ok('카드의 직분 칸에 "장로 2019"라고 적으면 칸을 벗어날 때 "장로(19)"가 된다', page.input_value(own('office')) == '장로(19)')
    ok('… 저장된다', save() and ev("DB.people.find(p => p.name === '직순시무정').office") == '장로(19)')
    page.click('#home')
    page.wait_for_selector('.empty-card')
    # ── 심방용 가족 관계: 이름 아래의 요약, 옆 창(가족 관계 보기) ──
    ev("(p => { setSide('a'); render(); openHouse(p.hid, p.id); })(DB.people.find(p => p.name === '일가형'))")
    page.wait_for_selector('#kinsum [data-act="kin-pane"]')
    ks = page.inner_text('#kinsum')
    ok('이름 아래에 가족 요약이 늘 보인다: 배우자 · 자녀, 그리고 다른 가정의 부모 · 형제자매', all(x in ks for x in ('배우자', '일가형처', '자녀', '일가형손', '다른 가정', '부모', '일가부', '형제자매', '일가제')), ks)
    hsum = ev("document.querySelector('#kinsum').getBoundingClientRect().height")
    page.click('[data-act="edit"]')
    page.wait_for_selector('.card.edit')
    page.click('[data-act="add-visit"]')
    setv('.vis tbody tr:last-child [data-b$="|text"]', '적던 심방 내용')
    ok('… 고칠 때도 같은 자리에 같은 높이로 있다(레이아웃이 달라지지 않는다)', ev("document.querySelector('#kinsum').getBoundingClientRect().height") == hsum and '일가부' in page.inner_text('#kinsum'))
    ev("""(() => { const h = newHouse(); DB.houses.push(h); DB.people.push(Object.assign(P0(), { id: uid(), hid: h.id, name: '홀로사는', rel: '세대주', sex: '남', birth: '1990-05-05', dept: '장년부', status: '재적' })); reindex(); window.__ksH = {}; })()""")
    # 가족 요약 줄의 높이: 단추가 있을 때(이어진 가족 있음) · 없을 때(안내 글만) · 새 카드 · 휴대폰 너비 — 모두 같다
    hs = {'가족 있음(단추)': hsum, '고치는 중': ev("document.querySelector('#kinsum').getBoundingClientRect().height")}
    hs['단추 있나'] = page.locator('#kinsum [data-act="kin-pane"]').count()
    page.set_viewport_size({'width': 390, 'height': 844})
    hs['휴대폰 너비'] = ev("document.querySelector('#kinsum').getBoundingClientRect().height")
    page.set_viewport_size({'width': 1440, 'height': 900})
    alone = ev("""async () => { const keep = { hid: S.hid, mid: S.mid, editing: S.editing, draft: S.draft, dirty: S.dirty }, box = document.createElement('div'), p = DB.people.find(q => q.name === '홀로사는'), blank = Object.assign(P0(), { id: 'new-x' });
      box.style.cssText = 'position:absolute;left:0;top:0;width:' + document.querySelector('#kinsum').getBoundingClientRect().width + 'px'; document.querySelector('#pane-card .card').appendChild(box);
      const m = html => { box.innerHTML = html; const el = box.firstElementChild; return [el.getBoundingClientRect().height, !!el.querySelector('[data-act="kin-pane"]'), el.textContent.trim()]; };
      const out = { none: m(kinSumHTML(p)), fresh: m(kinSumHTML(blank)) }; box.remove(); return out; }""")
    hs['이어진 가족 없음(안내 글만)'] = alone['none'][0]
    hs['새 카드'] = alone['fresh'][0]
    ok('가족 요약 줄은 단추가 있을 때나 안내 글만 있을 때나, 고칠 때나 새 카드일 때나, 휴대폰 너비에서도 높이가 같다', hs['단추 있나'] == 1 and not alone['none'][1] and '이어진 가족이 없습니다' in alone['none'][2] and len({hs[k] for k in hs if k != '단추 있나'}) == 1, (hs, alone))
    page.click('#kinsum [data-act="kin-pane"]')
    page.wait_for_selector('#kinpane .kp-home')
    kp = lambda: ev("() => ({ focus: document.querySelector('#kinpane .kp-name b').textContent, back: (document.querySelector('#kinpane [data-kp=back]') || {}).ariaLabel || '', homes: [...document.querySelectorAll('#kinpane .kp-home')].map(h => h.querySelector('h3').firstChild.textContent.trim() + ': ' + [...h.querySelectorAll('.kp-row')].map(r => r.querySelector('i').textContent + ' ' + r.querySelector('b').textContent + (r.querySelector('.kp-sure') ? '/' + r.querySelector('.kp-sure').textContent : '')).join(', ')), why: [...document.querySelectorAll('#kinpane .kp-why')].map(w => w.textContent), stat: document.querySelector('#kinpane .kp-stat').textContent, w: document.querySelector('#kinpane').getBoundingClientRect().width })")
    k1 = kp()
    ok('가족 관계 보기: 옆 창에 가정별로 묶어 보여 준다 — 내 가정, 아버지 가정, 동생 가정(적힌 관계 · 셈한 호칭을 구분하고 근거를 한 줄로)', k1['focus'] == '일가형' and k1['homes'] == ['일가형 가정: 기준 일가형, 배우자 일가형처/적힌 관계, 아들 일가형손/적힌 관계', '일가부 가정: 아버지 일가부/적힌 관계', '일가제 가정: 남동생 일가제/셈한 호칭, 남동생의 배우자 일가제처/셈한 호칭, 조카 일가제손/셈한 호칭']
       and '일가형 · 일가제 두 분은 일가부 장로의 아들입니다' in k1['why'] and '부모 카드로 이어 둔 분입니다' in k1['why'] and 380 < k1['w'] < 480, k1)
    ok('… 이어진 가족 전체를 한 줄로 센다(가정 · 사람 · 재적 · 세대 · 소속)', '3가정 · 7명' in k1['stat'] and '재적 7명' in k1['stat'] and '3대' in k1['stat'] and '장년부 5' in k1['stat'], k1['stat'])
    page.click('#kinpane .kp-who:has-text("일가부")')
    page.wait_for_function("() => document.querySelector('#kinpane .kp-name b').textContent === '일가부'")
    k2 = kp()
    ok('아버지를 누르면 아버지 기준으로: 두 아들의 가정이 따로, 각 가정의 며느리 · 손자가 구분된다', k2['homes'] == ['일가부 가정: 기준 일가부', '일가제 가정: 아들 일가제/적힌 관계, 며느리 일가제처/셈한 호칭, 손자 일가제손/셈한 호칭', '일가형 가정: 아들 일가형/적힌 관계, 며느리 일가형처/셈한 호칭, 손자 일가형손/셈한 호칭'] and k2['back'] == '일가형 기준으로 돌아가기', k2)
    page.click('#kinpane .kp-who:has-text("일가제"):not(:has-text("일가제처")):not(:has-text("일가제손"))')
    page.wait_for_function("() => document.querySelector('#kinpane .kp-name b').textContent === '일가제'")
    k3 = kp()
    ok('동생을 누르면 동생 기준으로 호칭이 바뀐다(형 · 형의 배우자 · 조카)', '일가형 가정: 형 일가형/셈한 호칭, 형의 배우자 일가형처/셈한 호칭, 조카 일가형손/셈한 호칭' in k3['homes'] and '일가제 가정: 기준 일가제, 배우자 일가제처/적힌 관계, 아들 일가제손/적힌 관계' in k3['homes'], k3['homes'])
    ok('둘러보는 동안 열어 둔 카드는 그대로다: 큰아들의 카드, 고치는 중, 적던 심방 내용도 그대로', page.inner_text('#card-title') == '일가형' and ev('S.editing') and page.input_value('.vis tbody tr:last-child [data-b$="|text"]') == '적던 심방 내용')
    page.click('#kinpane [data-kp="back"]')
    page.wait_for_function("() => document.querySelector('#kinpane .kp-name b').textContent === '일가형'")
    ok('"○○○ 기준으로 돌아가기"로 처음 사람 기준으로 돌아온다(돌아오면 그 단추는 없다)', kp()['back'] == '' and kp()['homes'][0].startswith('일가형 가정'))
    page.click('#kinpane .kp-chip:has-text("형제자매")')
    ok('창 안의 찾기: "형제자매"만 골라 본다', ev("[...document.querySelectorAll('#kinpane .kp-row:not([hidden]) b')].map(b => b.textContent)") == ['일가제'])
    page.set_viewport_size({'width': 390, 'height': 844})
    wm = ev("[document.querySelector('#kinpane').getBoundingClientRect().width, innerWidth]")
    page.set_viewport_size({'width': 1440, 'height': 900})
    ok('좁은 화면(휴대폰)에서는 한 화면 가득 펼친다', wm[0] == wm[1] == 390, wm)
    page.keyboard.press('Escape')
    ok('Esc로 닫는다(카드는 고치던 그대로)', not page.query_selector('#kinpane') and ev('S.editing') and page.input_value('.vis tbody tr:last-child [data-b$="|text"]') == '적던 심방 내용')
    page.click('[data-act="cancel"]')
    page.wait_for_selector('#modal:not([hidden])')
    modal('버리기')
    page.wait_for_selector('.card.ro')
    page.click('#kinsum [data-act="kin-pane"]')
    page.click('#kinpane .kp-who:has-text("일가부")')
    page.wait_for_function("() => document.querySelector('#kinpane .kp-name b').textContent === '일가부'")
    page.click('#kinpane [data-kp="card"]')
    page.wait_for_function("() => IDX.person.get(S.mid) && IDX.person.get(S.mid).name === '일가부'")
    ok('"교적 카드 열기"를 눌러야 그분의 카드로 간다(창은 닫힌다)', page.inner_text('#card-title') == '일가부' and not page.query_selector('#kinpane'))
    # 가족 관계 창은 열어 둔 카드를 따라간다: 창을 연 채 다른 카드를 열면 그분 기준으로, 카드를 닫거나 다른 화면으로 가면 닫힌다
    ev("(p => openHouse(p.hid, p.id))(DB.people.find(p => p.name === '일가형'))")
    page.wait_for_function("() => IDX.person.get(S.mid) && IDX.person.get(S.mid).name === '일가형'")
    page.click('#kinsum [data-act="kin-pane"]')
    page.click('#kinpane .kp-who:has-text("일가부")')
    page.wait_for_function("() => document.querySelector('#kinpane .kp-name b').textContent === '일가부'")
    page.fill('#q', '일가제')
    page.click('#list-body .li:has-text("일가제")')
    page.wait_for_function("() => IDX.person.get(S.mid) && IDX.person.get(S.mid).name === '일가제'")
    kf = kp()
    ok('가족 관계 창을 연 채 목록에서 다른 분의 카드를 열면 창도 그분 기준으로 바뀐다(앞사람 것이 남아 있지 않다)', kf['focus'] == '일가제' == page.inner_text('#card-title') and kf['back'] == '' and kf['homes'][0].startswith('일가제 가정: 기준 일가제') and '일가형 가정: 형 일가형/셈한 호칭, 형의 배우자 일가형처/셈한 호칭, 조카 일가형손/셈한 호칭' in kf['homes'], kf)
    page.click('.fam tbody tr[data-mid="%s"]' % ev("DB.people.find(p => p.name === '일가제처').id"))
    page.wait_for_function("() => IDX.person.get(S.mid) && IDX.person.get(S.mid).name === '일가제처'")
    ok('… 가족사항의 줄을 눌러 카드의 사람이 바뀌어도 따라간다', kp()['focus'] == '일가제처')
    page.fill('#q', '')
    page.click('#home')
    page.wait_for_selector('.empty-card')
    gone1 = not page.query_selector('#kinpane')
    ev("(p => openHouse(p.hid, p.id))(DB.people.find(p => p.name === '일가형'))")
    page.wait_for_selector('#kinsum [data-act="kin-pane"]')
    page.click('#kinsum [data-act="kin-pane"]')
    page.wait_for_selector('#kinpane .kp-home')
    page.click('.tab[data-view="roster"]')
    gone2 = not page.query_selector('#kinpane')
    page.click('.tab[data-view="card"]')
    ok('… 카드를 닫거나(처음 화면) 명단 같은 다른 화면으로 가면 창이 닫힌다', gone1 and gone2 and not page.query_selector('#kinpane'), (gone1, gone2))
    ev("(p => openHouse(p.hid, p.id))(DB.people.find(p => p.name === '일가부'))")
    page.wait_for_function("() => IDX.person.get(S.mid) && IDX.person.get(S.mid).name === '일가부'")
    # 거꾸로 찾기: 찾기 칸에 "이름 관계"
    page.fill('#q', '일가부 장로 자녀')
    rq = ev("[document.querySelector('#list-body .xside').textContent, [...document.querySelectorAll('#list-body .li b')].map(b => b.textContent), document.querySelector('#list-count').textContent]")
    page.fill('#q', '일가형손 부모')
    rq2 = ev("[...document.querySelectorAll('#list-body .li')].map(b => b.querySelector('b').textContent + ':' + b.querySelector('i').textContent.split(' · ')[0])")
    page.fill('#q', '')
    ok('거꾸로 찾기: 찾기 칸에 "일가부 장로 자녀"라고 적으면 다른 가정에 있는 두 아들이, "일가형손 부모"라고 적으면 아버지 · 어머니가 나온다', '일가부 장로' in rq[0] and '자녀 · 2명' in rq[0] and rq[1] == ['일가형', '일가제'] and rq[2] == '2명' and rq2 == ['일가형:아버지', '일가형처:어머니'], (rq, rq2))
    # ── 독립 검증(11296ac) 뒤의 화면 ──
    # 부모와 배우자 쪽 부모(시부모 · 처부모)는 따로: 요약 줄 · 창의 찾기 · 거꾸로 찾기
    ev("(p => openHouse(p.hid, p.id))(DB.people.find(p => p.name === '일가형처'))")
    page.wait_for_function("() => IDX.person.get(S.mid) && IDX.person.get(S.mid).name === '일가형처'")
    ksy = page.inner_text('#kinsum .ks-full')
    page.click('#kinsum [data-act="kin-pane"]')
    page.wait_for_selector('#kinpane .kp-home')
    chips = page.locator('#kinpane .kp-chip').all_inner_texts()
    page.click('#kinpane .kp-chip:has-text("시부모")')
    inl = ev("[...document.querySelectorAll('#kinpane .kp-row:not([hidden])')].map(r => r.querySelector('i').textContent + ' ' + r.querySelector('b').textContent)")
    page.fill('#q', '일가형처 부모')
    q0 = [page.inner_text('#list-body .xside'), page.locator('#list-body .li').count()]
    page.fill('#q', '일가형처 시부모')
    q1 = ev("[...document.querySelectorAll('#list-body .li')].map(b => b.querySelector('b').textContent + ':' + b.querySelector('i').textContent.split(' · ')[0])")
    page.fill('#q', '')
    ok('며느리의 요약 줄 · 창 · 거꾸로 찾기는 시아버지를 "부모"로 세지 않고 "시부모"로 따로 보인다(부모 0 · 시부모 1)', '시부모' in ksy and '일가부' in ksy and '부모 0' in chips and '시부모 1' in chips and inl == ['시아버지 일가부'] and '부모 · 0명' in q0[0] and q0[1] == 0 and q1 == ['일가부:시아버지'], (ksy, chips, inl, q0, q1))
    page.click('#kinpane [data-kp="close"]')
    ev("(p => openHouse(p.hid, p.id))(DB.people.find(p => p.name === '일가형손'))")
    page.wait_for_function("() => IDX.person.get(S.mid) && IDX.person.get(S.mid).name === '일가형손'")
    ksp = page.inner_text('#kinsum .ks-full')
    ok('자녀의 요약 줄: 다른 가정에 조부 · 삼촌 · 숙모 · 사촌이 있으면 "같은 가정의 가족만 있습니다"라고 하지 않고 그 친척을 보인다', '같은 가정의 가족만' not in ksp and '다른 가정' in ksp and '친척' in ksp and all(n in ksp for n in ('일가부', '일가제')), ksp)
    # 창을 연 동안 카드가 가리지 않는다: 1366px에서는 목록을 접고, 1440px부터는 목록도 함께 보인다
    ev("(p => openHouse(p.hid, p.id))(DB.people.find(p => p.name === '일가형'))")
    page.wait_for_function("() => IDX.person.get(S.mid) && IDX.person.get(S.mid).name === '일가형'")
    page.click('#kinsum [data-act="kin-pane"]')
    page.wait_for_selector('#kinpane .kp-home')
    cover = "(() => { const pane = document.querySelector('#kinpane').getBoundingClientRect(); return { hid: [...document.querySelectorAll('.card-actions .btn, [data-act=\"add-visit\"]')].filter(el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.right > pane.left + 1; }).length, list: document.querySelector('.pane-list').getBoundingClientRect().width, card: Math.round(document.querySelector('#pane-card .card').getBoundingClientRect().width), n: document.querySelectorAll('.card-actions .btn, [data-act=\"add-visit\"]').length }; })()"
    c1440 = ev(cover)
    page.set_viewport_size({'width': 1366, 'height': 768})
    c1366 = ev(cover)
    page.set_viewport_size({'width': 1920, 'height': 1000})
    c1920 = ev(cover)
    page.set_viewport_size({'width': 1440, 'height': 900})
    ok('가족 관계 창을 열어도 카드의 단추(수정 · 인쇄 · 정리 · 심방 기록 추가)가 창에 가리지 않는다 — 1366px에서는 그동안 목록을 접고, 1440px부터는 목록 · 카드 · 창이 나란히', c1366['hid'] == 0 and c1440['hid'] == 0 and c1920['hid'] == 0 and c1366['n'] >= 4 and c1366['list'] == 0 and c1440['list'] > 200 and c1920['list'] == 300 and c1366['card'] > 800 and c1440['card'] > 680, (c1366, c1440, c1920))
    # 창을 연 채 같은 카드의 심방을 적고 Ctrl+S로 저장하면 창의 심방 건수도 바로 바뀐다
    nv = lambda: ev("+((document.querySelector('#kinpane .kp-home.mine h3').textContent.match(/심방 기록 (\\d+)건/) || [0, 0])[1])")
    nv0 = nv()
    page.click('[data-act="add-visit"]')
    page.wait_for_selector('.card.edit')
    setv('.vis tbody tr:last-child [data-b$="|text"]', '창을 연 채 적은 심방')
    page.keyboard.press('Control+s')
    page.wait_for_selector('.card.ro')
    ok('가족 관계 창을 연 채 그 카드의 심방을 적어 Ctrl+S로 저장하면 창의 심방 기록 건수도 바로 늘어난다(창은 그대로 열려 있다)', nv() == nv0 + 1 and kp()['focus'] == '일가형', (nv0, nv()))
    # 휴대폰 너비: 요약 줄은 이름을 줄이지 않고 수만, 심방 기록은 옆으로 밀지 않고 세로로
    page.click('#kinpane [data-kp="close"]')
    page.set_viewport_size({'width': 390, 'height': 844})
    mob = ev("(() => { const k = document.querySelector('#kinsum'), v = document.querySelector('.vis'), w = v.parentElement, td = [...v.querySelectorAll('tbody tr:first-child td')]; return { brief: getComputedStyle(k.querySelector('.ks-brief')).display, full: getComputedStyle(k.querySelector('.ks-full')).display, text: k.querySelector('.ks-brief').textContent, h: k.getBoundingClientRect().height, over: w.scrollWidth > w.clientWidth + 1, labels: td.slice(0, 6).map(c => c.dataset.l), stack: td[4].getBoundingClientRect().top < td[5].getBoundingClientRect().top && Math.abs(td[4].getBoundingClientRect().left - td[5].getBoundingClientRect().left) < 2, wide: td[4].getBoundingClientRect().width > 300 }; })()")
    # 9차 발견 175: 휴대폰의 가족 관계 창 — 호칭과 이름은 첫 줄에(줄이 갈리지 않게), 소속 · 나이는 다음 줄에 잘리지 않게
    KPM = "(() => { openKinPane(DB.people.find(p => p.name === '넘가형손').id); return [...document.querySelectorAll('#kinpane .kp-row:not(.self)')].map(li => { const w = li.querySelector('.kp-who'), i = w.querySelector('i'), b = w.querySelector('b'), s = w.querySelector('small'), r = e => e.getBoundingClientRect(); return { term: i.textContent, one: r(i).height < 24 && r(b).height < 26, same: Math.abs(r(i).bottom - r(b).bottom) < 6, below: !s || !s.textContent || r(s).top >= r(b).bottom - 3, clip: !!s && s.scrollWidth > s.clientWidth + 1, over: li.scrollWidth > li.clientWidth + 1 }; }); })()"
    kpm = ev(KPM)
    page.set_viewport_size({'width': 320, 'height': 640})
    kpm2 = ev(KPM)
    ev("document.querySelector('#kinpane [data-kp=\"close\"]').click()")
    okrow = lambda L: len(L) >= 4 and all(x['one'] and x['same'] and x['below'] and not x['clip'] and not x['over'] for x in L) and any(x['term'].startswith('삼촌(') for x in L)
    ok('9차 발견 175: 휴대폰(390 · 320px)의 가족 관계 창은 긴 호칭과 이름이 첫 줄에 함께 있고(줄이 갈리지 않는다), 소속 · 나이는 다음 줄에 잘리지 않고 보인다', okrow(kpm) and okrow(kpm2), ([len(kpm), len(kpm2)], [x for x in kpm + kpm2 if not (x['one'] and x['same'] and x['below'] and not x['clip'] and not x['over'])], [x['term'] for x in kpm]))
    page.set_viewport_size({'width': 1440, 'height': 900})
    ok('휴대폰 너비: 가족 요약 줄은 이름을 "배… / 자…"로 줄이지 않고 "가족 ○명 · 다른 가정 ○명"으로 보인다(높이는 그대로)', mob['brief'] == 'block' and mob['full'] == 'none' and mob['text'].startswith('가족 6명 · 다른 가정 4명') and mob['h'] == hsum, mob)
    ok('휴대폰 너비: 심방 기록은 옆으로 밀지 않는다 — 칸 이름을 붙여 한 건씩 세로로, 심방소견 아래에 기도요청제목', not mob['over'] and mob['labels'] == ['심방년월일', '심방자', '성경', '찬송', '심방소견', '기도요청제목'] and mob['stack'] and mob['wide'], mob)
    # 손주의 부모: 카드에서 "같은 집의 아들 ○○○ 카드 잇기"를 권한다(누르기 전에는 확인 필요)
    ev("(p => openHouse(p.hid, p.id))(DB.people.find(p => p.name === '독카일'))")
    page.wait_for_function("() => IDX.person.get(S.mid) && IDX.person.get(S.mid).name === '독카일'")
    ok('부모 카드를 이어 둔 손주의 카드에는 권하는 단추가 없다(이미 정해졌다)', page.locator('.kinblk [data-act="kin-sug"]').count() == 0, page.inner_text('.kinblk')[:200])
    ev("(p => openHouse(p.hid, p.id))(DB.people.find(p => p.name === '다듬손녀'))")
    page.wait_for_function("() => IDX.person.get(S.mid) && IDX.person.get(S.mid).name === '다듬손녀'")
    gb = page.locator('.kinblk [data-act="kin-sug"]').all_inner_texts()
    gc = page.locator('.kinblk .kchip:has-text("다듬아비")').inner_text()
    page.click('.kinblk [data-act="kin-sug"]')
    ok('손주의 카드: 같은 집에 아들이 한 분뿐이면 "같은 집의 아들 ○○○ 카드 잇기"를 권한다 — 누르기 전에는 "아버지 또는 삼촌 ?", 누르면 아버지로 이어진다', gb == ['같은 집의 아들 다듬아비 카드 잇기'] and '아버지 또는 삼촌' in gc and '?' in gc and toast('아버지 카드로 다듬아비') and ev("(p => IDX.person.get(p.pa).name)(DB.people.find(p => p.name === '다듬손녀'))") == '다듬아비', (gb, gc))
    ev("(p => openHouse(p.hid, p.id))(DB.people.find(p => p.name === '일가부'))")
    page.wait_for_function("() => IDX.person.get(S.mid) && IDX.person.get(S.mid).name === '일가부'")
    # 미리 보기: 분가한 자녀의 줄은 "같은 사람 · 분가 유지"로 보여 주고, 풀면 "다른 사람 · 새 카드"
    ev("(() => { S.data = S.data || {}; S.data.lite = true; })()")
    Rf = lambda name, y, head, rel, n, office='', sex='남': ['', name, sex, str(y), '1', '1', office, head, rel, '', '가상시 화면분가로 %d' % n, '', '']
    paste([Rf('화면형', 1981, '화면형', '본인', 2), Rf('화면형처', 1985, '화면형', '배우자', 2, sex='여'), Rf('화면형손', 2012, '화면형', '아들', 2), Rf('화면제', 1983, '화면제', '본인', 3), Rf('화면제처', 1984, '화면제', '배우자', 3, sex='여')])
    toast('가져왔습니다')
    ev("(() => { const p = DB.people.find(q => q.name === '화면형'); DB.visits.push(Object.assign(V0(p.hid), { id: uid(), date: '2026-11-12', text: '화면형 집 심방' })); reindex(); })()")
    pv = paste([Rf('화면부', 1953, '화면부', '본인', 1, '장로'), Rf('화면형', 1981, '화면부', '아들', 1), Rf('화면제', 1983, '화면부', '아들', 1)], go=False)
    lab = page.locator('#pv-xls .pv-near label').all_inner_texts()
    ok('미리 보기: 옛 교적의 아들 줄이 자기 가정이 따로 있는 분이면 "같은 사람 · 분가 유지"로 켜 둔 채 보여 준다 — 지금 가정은 그대로, 부모 카드만 잇는다고 적는다', len(lab) == 2 and all('같은 사람 · 분가 유지' in x and '지금 가정' in x and '부모 카드로 화면부' in x for x in lab) and '새 가정 1 · 새로 넣는 사람 1명 · 부모 카드를 잇는 사람 2명 · 잇는 부모 카드 2장(가정은 그대로)' in page.inner_text('#pv-xls .pv-res') and '분가 유지는' in page.inner_text('#pv-xls .pv-near .hint'), (lab, page.inner_text('#pv-xls .pv-res')))
    page.locator('#pv-xls [data-near]').nth(1).uncheck()
    page.wait_for_function("() => /새로 넣는 사람 2명/.test(document.querySelector('#pv-xls .pv-res').textContent)")
    lab = page.locator('#pv-xls .pv-near label').all_inner_texts()
    ok('… 한 줄을 풀면 그 줄만 "다른 사람 · 새 카드"가 된다(다른 줄은 그대로)', '같은 사람 · 분가 유지' in lab[0] and '다른 사람 · 새 카드' in lab[1] and '부모 카드를 잇는 사람 1명' in page.inner_text('#pv-xls .pv-res'), lab)
    page.click('#pv-xls [data-go]')
    toast('가져왔습니다')
    rs = ev("""(() => { reindex(); const P = n => DB.people.filter(p => p.name === n), h = n => famOf(P(n)[0].hid).map(p => p.name + ':' + p.rel).join(' '); const L = P('화면형')[0];
      return [P('화면형').length, P('화면제').length, h('화면형'), h('화면부'), (IDX.person.get(L.pa) || {}).name || '', (IDX.vis.get(L.hid) || []).map(v => v.text), P('화면제').map(p => p.rel).sort(), kinDupes().filter(x => /^화면/.test(x.c.name)).length]; })()""")
    ok('… 가져오면: 켜 둔 큰아들은 카드 한 장(자기 가정 · 심방 그대로, 아버지 카드 이어짐), 풀어 둔 작은아들은 아버지 집에 새 카드가 생기고 다듬기에서 다시 묻지 않는다', rs == [1, 2, '화면형:세대주 화면형처:배우자 화면형손:아들', '화면부:세대주 화면제:아들', '화면부', ['화면형 집 심방'], ['세대주', '아들'], 0], rs)
    paste([Rf('화면부', 1953, '화면부', '본인', 1, '장로'), Rf('화면형', 1981, '화면부', '아들', 1), Rf('화면제', 1983, '화면부', '아들', 1)], go=False)
    ok('… 같은 옛 교적을 다시 가져오면 새로 넣을 사람이 없다(정한 것이 그대로 남아 있다)', '새 가정 0 · 새로 넣는 사람 0명' in page.inner_text('#pv-xls .pv-res'), page.inner_text('#pv-xls .pv-res'))
    page.click('#pv-xls [data-x]')
    # 다듬기: 예전에 들어간 "카드 두 장"을 한 가족씩 정한다
    ev("""(() => { const A = DB.people.find(p => p.name === '화면부'), o = DB.people.find(p => p.name === '화면형'); o.pa = ''; DB.people.push(Object.assign(P0(), { id: uid(), hid: A.hid, ord: 5, name: '화면형', sex: '남', birth: o.birth, rel: '아들', dept: '장년부', status: '재적', note: '옛 카드의 메모' })); reindex(); })()""")
    page.click('.tab[data-view="card"]')
    go_data()
    page.click('[data-act="d-tidy"]')
    page.wait_for_selector('#pv-kd')
    kd = page.inner_text('#pv-kd')
    ok('다듬기: 한 분의 카드가 두 장으로 보이는 경우를 한 가족씩 보여 준다 — 근거, 바뀌는 것, 고를 것(보류 · 같은 사람으로 연결하고 분가 유지 · 다른 사람 · 다른 카드 찾기). 처음에는 모두 보류', '1건' in kd and '화면부 가정의 아들 카드' in kd and '화면형 가정의 세대주 카드' in kd and '이름 · 생년월일이 같음' in kd and '심방 1건' in kd and '다른 카드 찾기' in kd
       and page.locator('#pv-kd [data-kd] option').all_inner_texts() == ['이번에는 보류', '같은 사람으로 연결하고 분가 유지', '다른 사람'] and page.input_value('#pv-kd [data-kd]') == '', kd[:300])
    page.click('[data-act="d-kd-go"]')
    ok('… 아무것도 고르지 않으면 아무것도 바꾸지 않는다', toast('줄마다 어떻게 할지 고르세요') and ev("DB.people.filter(p => p.name === '화면형').length") == 2)
    page.select_option('#pv-kd [data-kd]', 'same')
    page.click('[data-act="d-kd-go"]')
    ok('… "같은 사람으로 연결하고 분가 유지"를 고르면 카드 한 장이 되고, 자기 가정과 심방은 그대로, 아버지 카드가 이어지고 옛 메모가 남는다', toast('1건을 같은 사람으로 연결했습니다') and ev("""(() => { reindex(); const L = DB.people.filter(p => p.name === '화면형'); return [L.length, L[0].rel, famOf(L[0].hid).length, (IDX.person.get(L[0].pa) || {}).name, L[0].note, (IDX.vis.get(L[0].hid) || []).length]; })()""") == [1, '세대주', 3, '화면부', '옛 카드의 메모', 1])
    page.click('.tab[data-view="card"]')
    # 기타 칸에 적힌 부모 이름으로 카드를 권한다(카드에서 한 번에)
    ev("(p => { setSide('e'); render(); openHouse(p.hid, p.id); })(DB.people.find(p => p.name === '찾기학생'))")
    page.wait_for_selector('.kinblk [data-act="kin-sug"][data-k="pa"]')
    ok('기타 칸에 적힌 부모 이름과 같은 카드가 하나뿐이면 카드에서 바로 잇기를 권한다(아버지 · 어머니 따로)', page.locator('.kinblk [data-act="kin-sug"]').count() == 2 and '기타의 부 찾기아빠 카드 잇기' in page.inner_text('.kinblk') and '기타의 모 찾기엄마 카드 잇기' in page.inner_text('.kinblk'), page.inner_text('.kinblk')[:200])
    page.click('.kinblk [data-act="kin-sug"][data-k="pa"]')
    ok('… 누르면 그 카드가 아버지로 이어진다(어머니는 적힌 이름대로 따로 잇는다)', toast('아버지 카드로 찾기아빠') and ev("(p => [IDX.person.get(p.pa).name, p.ma])(DB.people.find(p => p.name === '찾기학생'))") == ['찾기아빠', ''])
    # 가계도: 사진 · 인쇄
    ev("(p => { const c = document.createElement('canvas'); c.width = 30; c.height = 40; c.getContext('2d').fillRect(0, 0, 30, 40); p.photo = 7; PHOTO.put(p.id, 7, c.toDataURL('image/png')); })(DB.people.find(p => p.name === '친조부'))")
    ev("(p => { setSide('e'); render(); openHouse(p.hid, p.id); })(DB.people.find(p => p.name === '친나'))")
    page.wait_for_selector('.kinblk [data-act="kin-tree"]')
    page.click('.kinblk [data-act="kin-tree"]')
    page.wait_for_selector('.ft .ftimg')
    n0 = ev('window.__printed || 0')
    page.click('#ft-print')
    page.wait_for_function('n => window.__printed > n', arg=n0)
    pr = ev("[document.querySelector('#print .pft h1').textContent, document.querySelectorAll('#print .ft').length, /landscape/.test(document.querySelector('#page-style').textContent), document.querySelectorAll('#print .ftimg').length, document.querySelectorAll('#modal .ft .ftimg').length]")
    ok('가계도: 사진이 있는 분은 이름 위에 사진이 보이고, "인쇄"를 누르면 화면의 그림 그대로(친가 · 외가, 사진까지) 가로 종이로 인쇄한다', pr == ['친나의 가계도', 2, True, 1, 1], pr)
    page.click('#ft-x')
    # 다듬기: 부모 카드 한꺼번에 잇기 / 신급 옮겨 적기는 바뀌는 칸을 모두 보여 준다 / 뺀 칸을 지워도 신앙 기록은 기타로
    ev("(() => { const h = newHouse(); DB.houses.push(h); DB.people.push(Object.assign(P0(), { id: uid(), hid: h.id, name: '다듬옮김', rel: '세대주', sex: '남', dept: '장년부', status: '재적', faith: '세례', note: '세례 2019-04-06 / 가기록', career: '등록 2001 옛교회 / 우수상' })); reindex(); })()")
    # 9차 발견 145: 침례 · 원입 · "2019년 세례" · 새가족 수료처럼 적힌 것도 지우지 않는다. 지울 글을 남기고 싶으면 "남기기"
    ev("(() => { [['다듬수상', '침례 2020 / 원입 2001 / 2019년 세례 / 새가족 수료 2020 / 개근상'], ['다듬남김', '개근상 / 정근상']].forEach(([n, c]) => { const h = newHouse(); DB.houses.push(h); DB.people.push(Object.assign(P0(), { id: uid(), hid: h.id, name: n, rel: '세대주', sex: '남', dept: '장년부', status: '재적', career: c })); }); reindex(); })()")
    go_data()
    page.click('[data-act="d-tidy"]')
    t = page.inner_text('#pv-tidy')
    kt = t[t.find('부모 카드를 이을 수 있는'):t.find('부모 카드 잇기')]
    ok('다듬기: 기타 칸의 부모 이름으로 이을 수 있는 분을 한꺼번에 보여 준다(이미 이은 쪽은 빼고)', '부모 카드를 이을 수 있는 분' in kt and '찾기학생 2010의 어머니 → 찾기엄마' in kt and '찾기학생 2010의 아버지' not in kt and '찾기둘 2011의 아버지 → 친삼촌' in kt and '찾기셋' not in kt, kt[-700:])
    ok('8차 발견 135: 신급 옮겨 적기의 미리 보기가 바뀌는 칸을 모두 보여 준다(신급 · 기타 · 수상경력)', '다듬옮김 — 신급: 세례 → 세례(2019)' in t and '수상경력: 등록 2001 옛교회 / 우수상' in t, t[t.find('다듬옮김'):][:300])
    ev("id => document.querySelectorAll('#pv-tidy [data-kin]').forEach(c => { c.checked = c.dataset.kin.startsWith(id + '|'); })", ev("DB.people.find(p => p.name === '찾기학생').id"))   # 한 분만 남기고 나머지는 아니라고 끄기
    page.click('[data-act="d-tidy-kin"]')
    ok('… 고른 줄만 잇는다', toast('자녀 1명에게 부모 카드 1장을 이었습니다') and ev("['찾기학생', '찾기둘'].map(n => (p => [p.pa && IDX.person.get(p.pa).name, p.ma && IDX.person.get(p.ma).name])(DB.people.find(p => p.name === n)))") == [['찾기아빠', '찾기엄마'], ['', '']])
    page.click('[data-act="d-tidy"]')
    ol = ' '.join(page.inner_text('#pv-tidy .oldl').split())
    ok('9차 발견 145: 뺀 칸을 지우기 전에 사람마다 무엇이 옮겨지고 지워지는지 그대로 보여 준다(기타로 · 교육내용으로 · 지움)', '다듬수상 기타로 침례 2020 · 원입 2001 · 2019년 세례 교육내용으로 새가족 수료(20) 지움 개근상 남기기' in ol and '다듬남김 지움 개근상 · 정근상 남기기' in ol and '다듬옮김 신급 칸 세례(2019) 기타로 등록 2001 옛교회 지움 우수상' in ol, ol[-600:])
    page.check('#pv-tidy [data-keepold="%s"]' % ev("DB.people.find(p => p.name === '다듬남김').id"))
    page.click('[data-act="d-tidy-old"]')
    ok('… 확인 창에 옮기는 글 · 지우는 글의 수와 "남기기"를 표시한 사람 수가 적혀 있다', '기타로 옮기는 것 4건 · 교육내용으로 옮기는 것 1건 · 지우는 것 4건' in ' '.join(page.inner_text('#modal').split()) and '"남기기"를 표시한 1명' in page.inner_text('#modal'), page.inner_text('#modal'))
    modal('지우기')
    page.wait_for_function("() => DB.people.find(p => p.name === '다듬옮김').career === ''")
    r145 = ev("['다듬수상', '다듬남김'].map(n => (p => [p.note, p.training, p.career])(DB.people.find(p => p.name === n)))")
    ok('… 지운 뒤: 침례 · 원입 · 세례 기록은 기타에, 새가족 수료는 교육내용에 남고 상 이름만 지워진다. "남기기"를 표시한 분의 글은 기타에 "예전 수상경력"으로 남는다', all(x in r145[0][0] for x in ('침례 2020', '원입 2001', '2019년 세례')) and '개근상' not in r145[0][0] and r145[0][1] == '새가족 수료(20)' and r145[0][2] == '' and r145[1][0] == '예전 수상경력: 개근상, 정근상' and r145[1][2] == '', r145)
    r136 = ev("(p => [p.faith, p.note, p.career])(DB.people.find(p => p.name === '다듬옮김'))")
    ok('8차 발견 136: 뺀 칸을 지워도 수상경력에 적힌 신앙 기록(등록 · 세례 · 교회)은 기타로 옮겨 남긴다(상 이름은 지운다)', r136[0] == '세례(2019)' and '등록 2001 옛교회' in r136[1] and '세례 2019-04-06' in r136[1] and '우수상' not in r136[1] and r136[2] == '', r136)
    # 발견 133: 달력에 없는 날짜는 저장하지 않는다
    page.click('.tab[data-view="card"]')
    ev("(p => { setSide('a'); render(); openHouse(p.hid, p.id); })(DB.people.find(p => p.name === '다듬옮김'))")
    page.wait_for_selector('.card.ro')
    page.click('[data-act="edit"]')
    page.wait_for_selector('.card.edit')
    setv(own('birth'), '1990-02-30')
    page.keyboard.press('Control+s')
    ok('8차 발견 133: 달력에 없는 날짜(2월 30일)는 저장하지 않고 알려 준다', toast('생년월일 1990-02-30') and ev('S.editing') and ev("DB.people.find(p => p.name === '다듬옮김').birth") == '')
    setv(own('birth'), '1990-02-28')
    ok('… 고치면 저장된다', save() and ev("DB.people.find(p => p.name === '다듬옮김').birth") == '1990-02-28')
    # 발견 134: 부서 계정의 가정 목록 — 보관해 둔 분만 있는 집은 "재적 아닌 분 포함"을 켜도 나오지 않는다
    r134 = ev("""(() => { const keep = ME, h = newHouse(); DB.houses.push(h); DB.people.push(Object.assign(P0(), { id: uid(), hid: h.id, name: '보관만', rel: '아들', sex: '남', dept: '초등부', status: '보관' })); reindex();
      ME = { id: 'kid', all: false, dept: '초등부', depts: ['초등부'], label: '초등부' }; S.mode = 'house'; S.gone = true; S.q = ''; renderList(); const t = document.querySelector('#list-body').textContent, n = document.querySelectorAll('#list-body .li').length;
      ME = keep; S.gone = false; render(); return [t.includes('보관만'), n > 0]; })()""")
    ok('8차 발견 134: 부서 계정의 가정 목록에 보관해 둔 분만 있는 집은 나오지 않는다', r134 == [False, True], r134)
    # 미리 보기의 확인 줄: 이번에는 보류 · 다른 카드 찾기
    ev("(() => { S.data = S.data || {}; S.data.lite = false; })()")
    paste([Q('보류화면', 801, '1970'), Q('보류고른', 802, '1971')])
    toast('가져왔습니다')
    paste([Q('보류화면', 801, tel='0811', memo='보류표식'), Q('보류화자', 801, '2009', rel='아들', head='보류화면')], go=False)
    ok('확인 줄: 체크한 줄에는 "다른 카드 찾기"만, 체크를 푼 줄에는 "새 카드 만들기 / 이번에는 보류" 고르기가 나온다', page.locator('#pv-xls [data-hold]').count() == 0 and page.locator('#pv-xls [data-other]').count() == 1 and '이번에는 보류' in page.inner_text('#pv-xls .pv-near .hint'))
    page.uncheck('#pv-xls [data-near]')
    page.wait_for_selector('#pv-xls [data-hold]')
    page.select_option('#pv-xls [data-hold]', 'skip')
    page.wait_for_function("() => /보류 2줄\\(이번에는 넣지 않음\\)/.test(document.querySelector('#pv-xls .pv-res').textContent)")
    rows = ev("[...document.querySelectorAll('#pv-xls .pv-all tbody tr')].map(r => r.textContent)")
    ok('이번에는 보류: 그 줄은 넣지 않는다. 보류한 줄이 세대주이면 가족도 함께 미루고, 미리 보기와 "가져오면" 숫자에 그대로 보인다', '새 가정 0 · 새로 넣는 사람 0명' in page.inner_text('#pv-xls .pv-res') and '이번에는 보류 — 넣지 않음' in rows[0] and '세대주를 보류해 함께 미룸' in rows[1] and '이번에는 넣지 않음' in page.inner_text('#pv-xls .pv-near label'), rows)
    n0 = ev('DB.people.length')
    page.click('#pv-xls [data-go]')
    ok('… 가져오기를 눌러도 보류한 줄은 들어가지 않는다', toast('가져왔습니다') and ev('DB.people.length') == n0 and ev("DB.people.filter(p => p.name === '보류화자').length") == 0)
    paste([Q('보류화면', 801, tel='0811', memo='보류표식'), Q('보류화자', 801, '2009', rel='아들', head='보류화면')], go=False)
    page.click('#pv-xls [data-other]')
    page.fill('#pk-q', '보류고른')
    page.click('#pk-list [data-pk]')
    page.wait_for_function("() => /이미 있는 보류고른/.test(document.querySelector('#pv-xls .pv-near label').textContent)")
    lab = page.inner_text('#pv-xls .pv-near label')
    ok('다른 카드 찾기: 고른 카드로 바뀌어 "기존 카드에 연결"로 보인다(직접 골랐다는 것과 주소가 다르다는 것을 알림)', '기존 카드에 연결' in lab and '이미 있는 보류고른 1971-01-01' in lab and '직접 고른 카드' in lab and page.locator('#pv-xls [data-near]').is_checked(), lab[:300])
    page.click('#pv-xls [data-go]')
    toast('가져왔습니다')
    r = ev("[DB.people.filter(p => p.name === '보류화면').length, DB.people.find(p => p.name === '보류고른').note, famOf(DB.people.find(p => p.name === '보류화자').hid).map(p => p.name)]")
    ok('… 가져오면 고른 카드에 이어 적고(빈 칸만), 가족도 그 가정에 들어간다', r == [1, '보류표식', ['보류고른', '보류화자']], r)
    paste([Q('보류화면', 801, tel='0811', memo='보류표식'), Q('보류모두', 803, '1975', rel='아들', head='보류화면', memo='모두표식')], go=False)
    page.uncheck('#pv-xls [data-near]')
    page.wait_for_selector('#pv-xls [data-holdall]')
    page.click('#pv-xls [data-holdall]')
    page.wait_for_function("() => /보류 \\d+줄/.test(document.querySelector('#pv-xls .pv-res').textContent)")
    ok('"체크를 푼 줄은 모두 보류": 풀어 둔 줄을 한 번에 보류로 바꾼다', page.locator('#pv-xls [data-hold]').evaluate_all("els => els.every(e => e.value === 'skip')") and page.locator('#pv-xls [data-hold]').count() >= 1)
    page.click('#pv-xls [data-x]')
    page.click('.tab[data-view="card"]')
    # 인도자: 볼 때 이름을 누르면 그분의 카드로(직분이 붙어 있어도, 다른 쪽이어도). 줄 높이는 그대로
    g = ev("""(() => { const g = DB.people.find(p => p.status === '재적' && p.dept === '청년부' && DB.people.filter(q => q.name === p.name).length === 1), a = DB.people.find(p => p.status === '재적' && p.dept === '장년부' && p.rel === '세대주' && p.name !== g.name); a.guide = g.name + ' 집사'; setSide('a'); render(); openHouse(a.hid, a.id); return g.name; })()""")
    page.wait_for_selector('.card.ro [data-act="open-guide"]')
    h0 = ev("document.querySelector('.kform').getBoundingClientRect().height")
    page.click('[data-act="open-guide"]')
    page.wait_for_function("n => IDX.person.get(S.mid) && IDX.person.get(S.mid).name === n", arg=g)
    ok('인도자 이름을 누르면 그분의 카드가 열린다(이름 뒤의 직분은 떼고 찾고, 교육부 사람이면 그쪽으로 넘어간다)', ev('S.side') == 'e' and ev("document.querySelector('.kform').getBoundingClientRect().height") == h0, (ev('S.side'), h0))
    ev("(() => { const a = DB.people.find(p => p.status === '재적' && p.dept === '장년부' && p.rel === '세대주' && !p.guide); a.guide = '없는사람'; openHouse(a.hid, a.id); })()")
    page.wait_for_selector('[data-name="없는사람"]')
    page.click('[data-act="open-guide"]')
    ok('… 교적부에 없는 이름이면 그렇게 알려 준다', toast('카드가 없습니다'))
    # 발견 93: 이미 있는 카드에 생년월일이 없고 새 카드에만 있어도 저장 전에 묻는다
    ev("(() => { const h = newHouse(); DB.houses.push(h); DB.people.push(Object.assign(P0(), { id: uid(), hid: h.id, name: '칠무일', rel: '세대주', sex: '남', dept: '초등부' })); reindex(); setSide('e'); render(); })()")
    page.click('[data-act="new-card"]')
    page.wait_for_function('() => S.editing && S.draft && S.draft.isNew')
    setv(own('name'), '칠무일')
    setv(own('birth'), '100305')
    page.keyboard.press('Control+s')
    page.wait_for_selector('#modal:not([hidden])')
    ok('발견 93: 있던 카드의 생년월일이 비어 있어도(새 카드에만 있어도) 저장 전에 같은 이름을 보여 주고 묻는다', page.locator('#modal h2').inner_text() == '같은 이름의 카드가 이미 있습니다' and '생년월일 없음' in page.inner_text('#modal'), page.inner_text('#modal')[:200])
    modal('취소')
    page.click('[data-act="cancel"]')
    if page.query_selector('#modal:not([hidden])'):
        modal('버리기')

    section('10차 바깥 검토(발견 180–232): 손으로 이은 것은 지킨다 · 정하지 않은 것은 넣지 않는다 · 가릴 수 없으면 보류')
    JS10 = (HERE / 'review10.js').read_text(encoding='utf-8')
    X = ev(JS10[JS10.index('async () =>'):])
    Z0 = '새 가정 0 · 새로 넣는 사람 0명'
    ok('발견 180: 카드에서 직접 이은 아버지는, 같은 이름 · 같은 생일의 옛 아들 줄을 "다른 사람"으로 풀어도 끊지 않는다 — 누구와 누구의 선인지 그 줄에 적고, 다시 넣어도 그대로', '그대로 두는 부모 카드 연결 1' in X['f180'][0] and '열가형 카드에 이어 둔 아버지 열가부 카드는 그대로 둠' in X['f180'][1][0] and any('형:세대주<1981>(부=부)' in v for v in X['f180'][2]) and X['f180b'][0] == Z0 and any('형:세대주<1981>(부=부)' in v for v in X['f180b'][2]), X['f180'])
    ok('발견 188: 세대주 줄을 "같은 사람"으로 켜도 어느 가정에 둘지 정하지 않았으면 가족을 통째로 보류한다 — 옛집에 주소 · 심방 · 자녀가 들어가지 않는다', X['f188'][0] == Z0 + ' · 보류 2줄(이번에는 넣지 않음)' and X['f188'][3] == ['부:세대주<1953> 형:아들<1981> @ v'] and '같은 사람으로 정함' in X['f188lv'][0] and X['f188lv'][0].endswith('=> skip'), X['f188'])
    ok('발견 181 · 187: 미리 보기에서 두 장을 합칠 때 없어지는 카드의 어머니 카드를 남는 카드로 넘긴다. 사진이 있는 카드는 합치지 않고 두 장이 남는다고 알린다', '(부=부)(모=모)' in X['f181'][2][2] and '형손:아들<2012>(부=형)' in X['f181'][2][2] and '두 장이던 카드를 한 장으로 1' in X['f181'][0] and '합치지 않고 두 장으로 두는 카드 1' in X['f187'][0] and '사진이 있어 여기서는 합치지 않습니다' in X['f187'][1][0], (X['f181'], X['f187']))
    ok('발견 182: 옛집부터 이어 둔 세대주를 다시 "다른 사람"으로 풀면, 식구가 그분의 가정에 들어 있으므로 가정을 통째로 미룬다 — 세대주만 새 가정으로 서고 같은 심방이 두 집에 남지 않는다', '보류 3줄' in X['f182'][1][0] and '가정을 통째로 미룸' in X['f182'][1][1][0] and X['f182'][1][2:5] == [5, 2, 2] and X['f182'][2][2:5] == [5, 2, 2], X['f182'])
    ok('발견 183: 이름 · 생년월일이 같아도 휴대폰 · 주소 · 식구가 다른 세대주는 기본이 보류다 — 있던 집에 새 자녀 · 메모 · 심방을 넣지 않는다', X['f183'][1] == Z0 + ' · 보류 2줄(이번에는 넣지 않음)' and any('휴대폰 · 주소 · 식구가 다른 가정입니다' in v for v in X['f183'][2]) and X['f183'][4] == X['f183'][0][1], X['f183'][1:])
    ok('발견 184: 이름만 같은 다른 아버지(생년이 다름)의 집에 예전 "다른 사람" 결정을 옮겨 쓰지 않는다 — 아버지는 새 가정, 아들 줄은 기본 보류(누구에게도 메모 · 번호를 넣지 않는다)', X['f184x'][2] == ['이번에는 보류'] and X['f184x'][5] == '|' and X['f184x'][6] == ['1953@', '1960@405'], X['f184x'])
    ok('발견 185 · 186: "다른 카드 찾기"의 대상을 바꾸면 마지막에 고른 카드 하나만 남고(앞 카드의 표시와 이 줄로 이은 아버지는 물린다) 다시 넣어도 늘지 않는다. 한 카드에 결정을 열세 번 쌓아도 처음 정한 것을 잊지 않는다',
       X['f185_1'][:4] == [7, 7, 7, 7] and X['f185_2'][:4] == [7, 7, 7, 7] and all('형름:세대주<1981>[' in q[7][0] and '형린:세대주<1981>(부=부)' in q[7][1] for q in (X['f185_1'], X['f185_2'])) and X['f186'][:3] == [6, 6, 0] and X['f186'][4] >= 14, (X['f185_1'], X['f186']))
    ok('발견 189: 같은 주소의 결혼한 자녀는 묻지 않고 분가로 넣고, 그 뒤 같은 파일을 다시(거꾸로도) 넣으면 기본이 분가 유지이고 자녀 · 심방이 겹치지 않는다', X['f189sel'] == [] and X['f189sel2'] == [] and X['f189'][1][2:5] == [4, 2, 2] and X['f189'][2][1:] == [4, 2, 2], X['f189'])
    ok('발견 190 · 191: 나이 차가 꼭 열다섯 살이면(또는 연도만 열다섯 해) 저절로 한 집으로 묶어 아버지를 형으로 바꿔 적지 않는다 — 명단에 적힌 대로 따로 둔다. 하루라도 넘어도 아이가 있는 아들이면 분가(463). 음력 · 양력이 섞인 경계는 날짜 폭을 넣어 따진다',
       X['f190'][0][2] == ['부:세대주<1953> @101 v10-01', '형:세대주<1981>(부=부) 형손:아들<1996> @101 v10-02'] and X['f190'][1][2] == ['부:세대주<1953> @101 v10-01', '형:세대주<1981>(부=부) 형손:아들<1996> @101 v10-02'] and X['f190'][2][2] == X['f190'][0][2] and X['f191'] == [False, True, True, False], (X['f190'], X['f191']))
    ok('발견 192: 같은 집의 세대주 배우자가 자녀와 열다섯 살 차이가 안 나면 어머니로 치지 않고(확인 필요), 기타에 적힌 친어머니를 권한다 — 이으면 배우자는 "아버지의 배우자"가 된다. 보통의 가정은 전과 같다', X['f192'] == [['부:아버지/ok', '새모:어머니/ask'], ['ma>친모'], ['부:아버지/ok', '친모:어머니/ok', '새모:아버지의 배우자/ask']] and X['f192n'][0] == ['부:아버지/ok', '모:어머니/ok'] and '세대주의 배우자와 자녀' in X['f192n'][1], (X['f192'], X['f192n']))
    ok('발견 193 · 213 · 214: 명단에서 두 장을 합치면 옛집 세대주를 아버지 카드로 이어 둔다. 이름 · 연도가 같은 부모 카드는 생년월일과 가정으로 가려 보이고, 부모와 자녀를 한 사람으로 합치지 않는다', X['f193'][2] == ['아버지:부'] and '형:세대주<1981>(부=부)' in X['f193b'][1] and X['f213'] == [['모(1981-01-01 · 열보모 가정)', '모(1981-02-01 · 열보모 가정)']] and X['f214'] == [True, False, 2], (X['f193'], X['f193b'], X['f213'], X['f214']))
    ok('발견 194: 세대주의 성별이 비어 있으면 아버지 칸에 넣지 않는다 — 잇지 않고 알린다', all('(부=' not in v and '(모=' not in v for v in X['f194'][1]) and len(X['f194'][2]) == 1, X['f194'])
    ok('발견 195 · 205: 표마다 교회 · 직분이 다르게 적힌 분 — 이미 있는 분은 고르지 않으면 그대로(기본 선택이 "교적부에 있는 그대로"), 고르면 양쪽으로 바뀐다. 맨 위의 재적 수도 고르는 대로 바뀐다', '재적 1명, 그 밖 1명' in X['f195'][0] and '재적' not in X['f195'][1][:14] and X['f195'][2] == '재적' and X['f195'][3][0] == '교적부에 있는 그대로(재적)*' and X['f195'][4:] == ['재적', '비교인', '비교인'], X['f195'])
    ok('발견 196 · 197 · 207 · 208: 같은 부서에 다르게 두 번 적힌 학생은 둘 다 남긴다 · 형제 이름을 두 단계 거쳐 부모가 다른 집을 묶지 않는다 · 생일이 같으면 "한쪽에만" 안내를 내지 않는다 · 동 · 호수 표기만 다른 형제는 한 집',
       len(X['f196'][0]) == 2 and len(X['f196'][1]) == 2 and X['f197'][:2] == [3, 3] and '서로 다른 두 집' in X['f197'][2][0] and not any('한쪽에만' in n for n in X['f207']) and X['f208'][0] == 1, (X['f196'], X['f197'], X['f207'], X['f208']))
    ok('발견 198: 부모의 가정에 넣을 형제자매는 함께 움직인다 — 한 줄을 풀면 둘 다 풀리고(표시도 같이) 한 집으로 따로 선다', X['f198pre'] == [True, True] and X['f198mid'] == ['false:따로 둠(새 가정)', 'false:따로 둠(새 가정)'] and X['f198'][0].startswith('새 가정 1 · 새로 넣는 사람 2명'), (X['f198mid'], X['f198']))
    ok('발견 199: 연락처 없는 동명 세대주 셋을 되풀이해 넣어도 늘지 않는다(배우자를 보류하든 차례로 고르든). 후보에는 명단의 줄 번호가 보인다', all(q[2:] == [3, 3, 3] for q in X['f199a']) and all(q[2:] == [6, 3, 3] for q in X['f199b']) and len(X['f199see']) == 3 and all(RX.search(r'\d+행', c) for q in X['f200'] for c in q[1]), (X['f199a'], X['f199b']))
    ok('발견 200 · 201 · 202: 가정을 정하지 못한 줄은 다음 줄의 후보가 되지 않는다 · 한 주소에 배우자 줄이 여럿이면 전화가 다른 동명 세대주를 합치지 않는다 · 배정을 번복해도 남은 가족의 심방일이 사라지지 않는다',
       [len(q[1]) for q in X['f200']] == [3, 3] and X['f201'][1] == 6 and X['f201'][0][:3] == ['주:세대주:7701', '주:세대주:7702', '주:세대주:7703'] and X['f202'][0] == X['f202'][1] == ['0:10-01', '0:10-08', '1:10-02', '1:10-08'], (X['f200'], X['f201'], X['f202']))
    ok('발견 206: 나뉘어 온 심방 세 줄은 어느 순서든 새 기록 1건(세 줄을 한 건으로) · 보완 0건', X['f206'] == [[1, 0, 2, 1]] * 3, X['f206'])
    ok('발견 209 · 211 · 212: 제적한 날은 적힌 부분이 모두 달력에 있어야 한다(13월 · 0월 · 너무 먼 해는 안 된다) · "1남전도회"는 "11남전도회"와 다른 전도회 · 같은 수료 기록은 한 번만, 이미 있는 것은 더하지 않는다', X['f209'] == [False, False, False, False, True, True, True, False] and X['f211'] == ['1남전도회', '1남전도회'] and X['f212'] == [['새가족 수료(18)', '성경공부 수료(17)'], [], ['성경공부 수료(10)']], (X['f209'], X['f211'], X['f212']))
    ok('발견 216 · 217 · 218 · 219 · 220: 며느리만 이은 손주는 "한쪽 부모 미확인" 가지에(다른 쪽까지 이으면 부부 아래로) · 외손자에게 아들 · 며느리를 부모로 권하지 않는다 · 성별을 모르는 외가의 손주도 외가로 · 확인 필요한 친척의 촌수는 범위로 · 같은 어머니는 한 번만 권한다',
       X['f216'] == [['부[자+며,(반:며)[일],(미상)[이]]'], ['부[자+며[일],(미상)[이]]']] and X['f217'] == [] and X['f218'] == ['외손주', ['외할아버지/ok']] and X['f219'] == ['1촌 또는 3촌(확인 필요)', '2촌', '2촌 또는 4촌(확인 필요)'] and X['f220'] == ['기타의 모 열조모 카드 잇기'], (X['f216'], X['f217'], X['f218'], X['f219'], X['f220']))
    ok('발견 225 · 227: 달력의 없는 날짜(2월 30일)는 버리고 세며, 시각(27:72) · 끝 날짜(13월)를 알 수 없으면 시작한 날에 시각 없이 적는다. 앞의 3,000줄이 깨져 있어도 뒤의 멀쩡한 한 줄은 살린다', X['f225'] == [[['2026-12-03', '2026-12-03', ''], ['2026-12-04', '2026-12-04', ''], ['2026-12-05', '2026-12-05', '09:30']], 1, 2, 1, 3000], X['f225'])
    ok('발견 230: 전에 "다른 사람"으로 정한 짝은 미리 보기에 보이고, "다시 정하기"를 누르면 처음처럼 묻는다 — 같은 사람으로 켜면 두 장이 한 장이 되고 다시 넣어도 그대로', X['f230'][0] == 6 and len(X['f230'][1]) == 1 and '다시 정하기' in X['f230'][1][0] and X['f230'][2] == ['다른 사람 · 따로 둔 카드 그대로'] and '두 장이던 카드를 한 장으로 1' in X['f230'][3] and X['f230'][4] == 5 and X['f230'][5] == [0, ['같은 사람 · 분가 유지'], 5], X['f230'])
    # 발견 229: 새 파일을 읽지 못하면 앞서 고른 백업의 "이 백업으로 바꾸기"가 남아 있지 않다
    go_data()
    (TMP / 'b10.json').write_text(json.dumps({'kind': 'cbcs-gyojeok-backup', 'v': 2, 'saved': '2026-12-01T00:00:00.000Z', 'db': {'church': '가상교회', 'lists': {}, 'houses': [{'id': 'zh1', 'address': '가상시 열길 1'}], 'people': [{'id': 'zp1', 'hid': 'zh1', 'name': '열백업', 'rel': '세대주', 'status': '재적'}], 'visits': []}}, ensure_ascii=False), encoding='utf-8')
    (TMP / 'b10bad.json').write_text('{"a":1}', encoding='utf-8')
    n10 = ev('DB.people.length')
    page.set_input_files('#d-restore', str(TMP / 'b10.json'))
    page.wait_for_selector('#rs-go')
    from10 = page.inner_text('#pv-restore')
    page.set_input_files('#d-restore', str(TMP / 'b10bad.json'))
    page.wait_for_function("() => /치웠습니다/.test(document.querySelector('#pv-restore').textContent)")
    ok('발견 229: 새로 고른 파일을 읽지 못하면 앞서 고른 백업의 미리 보기와 "이 백업으로 바꾸기"를 치운다 — 실패한 뒤에 이전 백업으로 바뀌는 길이 없다(미리 보기에는 파일 이름도 적는다)', 'b10.json' in from10 and page.locator('#rs-go').count() == 0 and '앞서 고른 파일의 미리 보기도 치웠습니다' in page.inner_text('#pv-restore') and ev('DB.people.length') == n10, page.inner_text('#pv-restore'))
    # 발견 232: 휴대폰 너비에서 가져오기 미리 보기가 화면 밖으로 나가지 않는다(가로로 움직이는 것은 표 안쪽뿐)
    for w10 in (390, 320):
        page.set_viewport_size({'width': w10, 'height': 844})
        ev("(() => { const H = ['이름', '성별', '생년월일', '교회직분', '신앙세대주', '세대주와의관계', '핸드폰', '지번 주소', '메모', '최근심방일'], r = (n, b, hd, rel, a) => ['열폭' + n, '남', b, '', '열폭' + hd, rel, '010-0000-0000', '가상시 열폭길 ' + a, '', '2026-10-01']; previewBundle('#pv-xls', buildSheet([H, r('부', '1953-01-01', '부', '본인', 101), r('형', '', '부', '아들', 101), r('형', '1981-01-01', '형', '본인', 202), r('형처', '1985-01-01', '형', '배우자', 202)], false)); })()")
        page.wait_for_selector('#pv-xls .pv-near select')
        m10 = ev("(() => { const vw = document.documentElement.clientWidth, R = q => document.querySelector(q).getBoundingClientRect(); return [vw, document.documentElement.scrollWidth, Math.round(R('#pv-xls .pv').right), Math.round(R('#pv-xls .pv-near select').right), Math.round(R('#pv-xls .pv-res').right), Math.round(R('#pv-xls [data-go]').right), document.querySelector('#pv-xls .pv-all').scrollWidth > document.querySelector('#pv-xls .pv-all').clientWidth]; })()")
        ok(f'발견 232: 너비 {w10}px에서 가져오기 미리 보기의 고르는 칸 · 합계 · 단추가 화면 안에 있다(가로로 움직이는 것은 표 안쪽뿐)', m10[1] <= m10[0] and all(v <= m10[0] for v in m10[2:6]) and m10[6], m10)
    page.click('#pv-xls [data-x]')
    page.set_viewport_size({'width': 1440, 'height': 900})

    section('11차 바깥 검토(발견 233–270): 정하지 않은 것은 넣지 않는다 · 엇갈리면 묻는다 · 부모 후보는 모두 알린다')
    JS11 = (HERE / 'review11.js').read_text(encoding='utf-8')
    Y = ev(JS11[JS11.index('async () =>'):])
    ok('발견 233: "체크를 푼 줄은 모두 보류"로 미룬 줄은 다른 가정의 배정을 바꿔도 계속 보류다', Y['f233'][0][0] is True and '보류 1줄' in Y['f233'][0][1] and '보류 1줄' in Y['f233'][0][2] and '새로 넣는 사람 8명' in Y['f233'][0][2], Y['f233'])
    ok('발견 234 · 361: 똑같이 적힌 세대주 줄로 만든 카드가 여럿이면 메모 · 고른 가족이 교적부와 맞는 카드로만 짓고(맞지 않으면 보류) — 순서를 바꾸거나 일부만 다시 넣어도 다른 집에 심방이 붙지 않는다', len(set(Y['f234'][:4])) == 1 and all('새로 넣는 사람 0명' in t for t in Y['f234'][4:6]) and Y['f234'][6] == 3, Y['f234'])
    ok('발견 235: 오래된 명단 방식에서도 전화 · 주소 · 식구가 다른 세대주는 보류한다 — 있던 집에 새 자녀가 들어가지 않는다', '보류 3줄' in Y['f235'][0] and Y['f235'][1] == [3, 1], Y['f235'])
    ok('발견 236: 동명 · 같은 생일 세대주가 이미 둘이어도 후보마다 전화 · 주소 · 식구를 먼저 본다 — 엉뚱한 집에 자녀 · 심방을 넣지 않는다', '보류 3줄' in Y['f236'][0] and Y['f236'][1] == [5, 2, 1], Y['f236'])
    ok('발견 237: "다시 정하기"에서 계속 다른 사람으로 두면 전에 따로 둔 카드를 그대로 쓴다(셋째 카드가 생기지 않는다)', Y['f237'][1] == ['다른 사람 · 따로 둔 카드 그대로'] and Y['f237'][0] == Y['f237'][3] == Y['f237'][5], Y['f237'])
    ok('발견 240: 표시를 줄여도 사람이 정한 것(같은 사람 · 다른 사람)은 남는다', Y['f240'][:4] == [True, True, True, True], Y['f240'])
    ok('발견 246: 열두 살 차이여도 명단에 아들로 적힌 분을 형제로 바꾸지 않는다(일반 명단은 열 살 이하만 틀림없는 형제) — 부자로 보기에 나이가 가까워 "확인 필요"(12차 발견 246)', '손:아들<1993>' in Y['f246'][0][1] and '형:아버지/ask' in Y['f246'][1], Y['f246'])
    ok('발견 247: 음력 연말 생일과 일부만 적힌 생일은 날짜 폭으로 따진다 — 열다섯 살을 확실히 넘을 때만', Y['f247'] == [False, False, False, True, True], Y['f247'])
    ok('발견 248: 옛집의 아들 카드를 남겨 합쳐도 옛집 세대주를 아버지 카드로 잇는다', Y['f248'] == [['아버지:부'], True] and '부:아버지/ok' in Y['f248b'][1], Y['f248'])
    ok('발견 249 · 289: 어머니 후보가 둘 이상이면(남기는 카드가 머무는 집의 세대주도 후보로 센다) 아무도 잇지 않고, 후보를 기타에 한 줄로 모아 적는다', Y['f249'] == [0, ['느리', '라온', '새울']] and Y['f249b'] == ['', '', 1, True], (Y['f249'], Y['f249b']))
    ok('발견 250 · 251: 외손자에게 그 집의 아들을 부모로 이으려 하면 카드와 다듬기가 같은 검사를 한다 — 잇기 전에는 관계도 부모 연결도 그대로', Y['f250'] == ['손자', ['이른'], '외손자', ''], Y['f250'])
    ok('발견 252: 세대주와 다른 아버지 카드를 이으면 세대주는 "어머니의 배우자 · 확인 필요"(아버지가 둘로 나오지 않는다)', Y['f252'] == ['초롱:아버지/ok', '별:어머니/ok', '솔:어머니의 배우자/ask'], Y['f252'])
    ok('발견 253 · 218: 따로 이은 어머니가 있는 자녀는 가계도에서 "아버지 · 어머니의 자녀" 칸을 거쳐 내려간다(12차) · 외손자의 가계도는 외가', Y['f253'] == ['솔 · 여울'] and Y['f218'] == ['외가'], (Y['f253'], Y['f218']))
    ok('발견 254: 음력 생일로 열다섯 살이 불확실하면 부모로 권하지 않는다(양력 · 넉넉한 경우는 권한다)', Y['f254'] == [[0, 0], [1, 1], [1, 1]], Y['f254'])
    ok('발견 255: 외삼촌이 보는 외손자는 조카(아들 또는 조카가 아니다)', Y['f255'] == [['한별:조카/ask'], ['이른:외삼촌/ask']], Y['f255'])
    ok('발견 256: 기존 배우자를 다른 세대주에게 배정하면 두 가정을 통째로 미룬다 — 다른 집의 심방이 붙지 않는다', '보류 4줄' in Y['f256'][1] and Y['f256'][0] == Y['f256'][2], Y['f256'])
    ok('발견 257: 같은 세대주의 서로 다른 최근 심방일은 모두 남는다', Y['f257'] == [[1, 3], [1, 3]], Y['f257'])
    ok('발견 258 · 259: 예전 CBCS — 따로 넣는다고 한 학생은 같은 주소여도 따로, 같은 부서에 두 번 적힌 학생은 한쪽에만 있는 학교를 순서와 상관없이 남긴다', Y['f258'] == [2, ['1111', '2222'], 2] and Y['f259'][:3] == [1, '가상중', '가상중'] and '같은 부서에 여러 번 적힌 학생 1명(원본 2줄)' in Y['f259'][3][0], (Y['f258'], Y['f259']))
    ok('발견 260 · 261: 학생 표의 가족 줄은 교적부의 상태를 바꾸지 않고, "교적부에 있는 그대로"는 늘 고를 수 있으며 맨 위 합계도 그것으로 센다', Y['f260'][:3] == ['비교인'] * 3 and Y['f260'][3][0].startswith('교적부에 있는 그대로') and '재적 1명, 그 밖 1명' in Y['f260'][4] and Y['f260'][5] == '비교인', Y['f260'])
    ok('발견 263: 몇 대 위든 직계 조상과는 합치지 않는다', Y['f263'] == [True, False, 6], Y['f263'])
    ok('발견 264 · 213: 이름 · 생일 · 가정명이 같은 어머니 카드도 휴대폰 끝자리로 가려 적는다', len(Y['f264']) == 2 and all('휴대폰 끝 1230' in v.split(' / ')[0] for v in Y['f264']) and sorted(v.split(' / ')[1][-5:-1] for v in Y['f264']) == ['1231', '1232'], Y['f264'])
    ok('발견 267 · 268: 교육내용이 줄바꿈 · 전각 쉼표로 나뉘어 있어도 이미 있는 수료는 더하지 않는다 · 같은 전도회는 한 번만', Y['f267'] == [[], [], 2] and Y['f268'] == ['1남전도회', '2남전도회'], (Y['f267'], Y['f268']))
    ok('발견 269 · 270: 달력 — 시각만 틀린 것과 끝 날짜를 바꾼 것을 따로 세고, 보이는 달의 일정을 먼저 넣는다', Y['f269'] == [1, 1, '2026-12-05'] and Y['f270'][0] is True, (Y['f269'], Y['f270']))

    section('12차 바깥 검토(발견 271–309와 다시 본 항목): 보류한 줄의 것은 모두 미룬다 · 사람이 정한 것은 기억한다 · 후보가 여럿이면 고르지 않는다')
    JS12 = (HERE / 'review12.js').read_text(encoding='utf-8')
    Z = ev(JS12[JS12.index('async () =>'):])
    ok('발견 271 · 272 · 273: 보류한 아들 줄에서만 읽은 심방일 · 주소 · 집전화 · 배우자 · 모는 넣지 않는다', Z['f271'][1] == ['솔빛:10-03', '이른:10-04'] and Z['f271'][2] == ['', ''] and Z['f271'][3:] == [4, 0], Z['f271'])
    ok('발견 274: 아들 줄의 배우자 칸은 며느리로 만들고, 모 칸은 누구인지 정할 수 없어 카드를 만들지 않고 그 줄의 기타에 적는다', Z['f274'] == ['솔빛:세대주', '이른:아들[모 적음]', '가상:며느리'], Z['f274'])
    ok('발견 275: 아들 줄로 닿은 집이라는 것만으로 생년이 다른 세대주를 같은 분으로 켜지 않는다 — 부자를 함께 미뤄 메모 · 전화 · 심방이 섞이지 않는다', '보류 2줄' in Z['f275'][0] and Z['f275'][1] == [2, 0], Z['f275'])
    ok('발견 277: 같은 날 심방 하나만 같다고 동명 세대주의 카드를 정하지 않는다(새로 보탤 직분이 있으면 보류)', '보류 1줄' in Z['f277'][0] and Z['f277'][1:] == [['-', '-', '-'], 3], Z['f277'])
    ok('발견 279: 오래된 명단에서 가족을 고르면 "어느 가정인지 확인 필요" 안내가 남지 않는다', Z['f279'] == [4, 0], Z['f279'])
    ok('발견 280 · 230: "다른 카드 찾기"로 처음 견주던 카드를 다시 골라도 따로 둔 카드 그대로(셋째 카드 없음) · 정정 줄에 두 카드의 기타 · 부모가 보인다', Z['f280'] == [6, 6, True], Z['f280'])
    ok('발견 238: 사람이 "다른 사람"으로 정한 줄은 가정을 통째로 미뤄도 기억한다 — 공용 전화로 다시 켜지지 않고 그 줄에서 다시 정할 수 있다', Z['f238'][0] == Z['f238'][2] and Z['f238'][1] == ['가정을 통째로 미룸'], Z['f238'])
    ok('발견 245: 분가할 때 옛집에 둔 심방은 같은 명단(전체 · 일부)을 다시 넣어도 새 가정에 또 만들지 않는다', Z['f245'] == [['부:10-01', '부:10-02'], ['부:10-01', '부:10-02'], 2], Z['f245'])
    ok('발견 286: 처음부터 다른 두 집의 같은 날 심방은 둘 다 남는다(다시 넣어도 그대로)', Z['f286'] == [['부:10-01', '형:10-01'], ['부:10-01', '형:10-01']], Z['f286'])
    ok('발견 287 · 246: 명단에 아들로 적힌 분이 열 살 차이여도 형제로 옮기지 않고, 부자로 보기에 나이가 가까우면 "확인 필요"', Z['f287'][1:] == ['아들', ['형:아버지/ask']] and Z['f246b'] == ['형:아버지/ask'], (Z['f287'], Z['f246b']))
    ok('발견 242: 같은 부모를 한쪽은 카드에서 직접 이었으면 어느 카드를 남기든 직접 이은 것으로 남는다', Z['f242'] == [1, True, ''], Z['f242'])
    ok('발견 289: 서로 다른 집의 아들 두 장을 합치면 머무는 집과 떠나는 집의 세대주를 함께 후보로 보고 어느 쪽도 잇지 않는다', Z['f289'] == [0, 2] and Z['f289b'] == [['', True]], (Z['f289'], Z['f289b']))
    ok('발견 290: 남길 카드에 어머니가 없고 다른 두 카드의 어머니가 서로 다르면 어느 쪽도 잇지 않고 둘 다 기타에 적는다', Z['f290'] == [['ma'], 2] and Z['f290b'] == ['', 2], (Z['f290'], Z['f290b']))
    ok('발견 291: 같은 카드를 아버지 · 어머니 양쪽에 잇지 않는다(권하지도 않는다)', Z['f291'] == [0, 'ok', 'bad'], Z['f291'])
    ok('발견 192: 기타에 다른 이름의 어머니가 적혀 있으면 세대주의 배우자를 어머니로 단정하지 않는다(나이가 맞아도)', Z['f192'] == ['별:어머니/ask'], Z['f192'])
    ok('발견 294 · 252: 손자에게 할머니가 둘로 나오지 않는다(할아버지의 배우자 · 확인 필요) · 부모 수에 부모의 배우자를 넣지 않는다', Z['f294'] == ['별:할아버지의 배우자/ask', '여울:할머니/calc'] and Z['f252'] == ['솔', '여울'], (Z['f294'], Z['f252']))
    ok('발견 295: 외숙모가 보는 외손주는 "배우자의 조카"', Z['f295'][:2] == [['한별:배우자의 조카/ask'], ['한별:조카/ask']], Z['f295'])
    ok('발견 296: 기존 학생 한 장에 동명 학생 두 줄이 함께 들어가지 않는다 — 휴대폰이 같은 줄만 그 카드로, 다른 줄은 새 카드(메모가 섞이지 않는다)', Z['f296'][1] == ['1111:첫메모', '2222:둘메모'], Z['f296'])
    ok('발견 297: 같은 주소에 따로 넣는 동명 학생이 있으면 세 번째 학생을 주소만으로 어느 집에도 묶지 않는다(줄 순서와 상관없이 같은 결과)', len(set(Z['f297'])) == 1 and Z['f297'][0] == '1111 | 2222 | 5555', Z['f297'])
    ok('발견 298 · 299 · 300: 같은 학생의 주소 · 전화 표기 차이는 같은 값으로 보고, 학교 · 신급이 엇갈려도 줄 순서와 상관없이 같은 결과, 보호자 연락처는 둘 다 남긴다', Z['f298'] == [1] and len(set(Z['f299'])) == 1 and Z['f299'][0] == '1:가상중' and Z['f300'][0] == Z['f300'][1] and '4444 (모)' in Z['f300'][0] and '3333 (부)' in Z['f300'][0], (Z['f298'], Z['f299'], Z['f300']))
    ok('발견 301 · 302: 한글 학생 표의 가족 줄은 이미 있는 비교인의 상태 · 소속을 바꾸지 않고, 맨 위 합계도 교적부의 상태로 센다', Z['f301'][:2] == ['비교인', '(빈칸)'] and '재적 1명, 그 밖 1명' in Z['f301'][2], Z['f301'])
    ok('발견 305 · 306: 가운뎃점이 든 과정명은 자르지 않고, 봉사기관의 줄바꿈 · 전각 쉼표도 항목 경계로 본다(미가입 표시는 그 항목에만)', Z['f305'] == [['찬양·예배학교 수료(17)'], ['성경공부 수료(17)', '새가족 수료(18)'], ['예배학교 수료(17)']] and Z['f306'] == ['1남전도회'] * 4, (Z['f305'], Z['f306']))
    ok('발견 307 · 308 · 270: 끝 날짜만 틀리면 시작 시각은 그대로 · 그 달에 확인된 일정 수를 따로 센다 · 살펴보지 못한 줄을 따로 센다', Z['fcal'] == [['09:10', 1], [0, 1], [1, 0, 0]], Z['fcal'])
    ok('새 카드를 열었다가 취소하면 보던 사람의 카드로 돌아간다(교육부 쪽 그대로 — 세대주 카드로 넘어가지 않는다)', Z['fnew'][:4] == [True, True, True, True], Z['fnew'])

    section('13차 바깥 검토(발견 310–339와 다시 본 항목): 근거가 엇갈리면 보류 · 사람이 정한 것과 줄의 출처를 끝까지 기억한다')
    JS13 = (HERE / 'review13.js').read_text(encoding='utf-8')
    W = ev(JS13[JS13.index('async () =>'):])
    ok('발견 285: 최근 집 먼저 → 옛집(동거) → 합본에서 분가 → 옛 아들 줄만 "다른 사람": 그 줄이 이은 아버지 · 어머니 선이 끊기고 세 번 더 넣어도 비어 있다', all(W['f285' + x][7] == '' and W['f285' + x][8:] == [5, 2, 2] and '연결을 끊음' in W['f285' + x][4][0] for x in ('남', '여')), (W['f285남'][3:], W['f285여'][3:]))
    ok('발견 312: 이름 · 생일이 같고 휴대폰 · 주소가 모두 다른 학생은 한 줄짜리 파일로 넣어도 이미 있는 학생 카드에 학교 · 메모를 채우지 않는다(보류)', W['f312'][0][:3] == [1, '', ''] and '보류 1줄' in W['f312'][0][3] and W['f312'][3] == ['3121:-:-'], W['f312'])
    ok('발견 313: 분가 때 옛집에 둔 심방은 그 기록만 본다 — 상관없는 집의 같은 날 심방 때문에 빠지지 않고, 옛집 기록을 고치면 새 가정에 넣는다 · 미리 보기에 옛집에 둔 날짜가 보인다', W['f313'][0] is True and W['f313'][2] == ['부:10-01', '부:10-03', '비늘:10-02', '형:10-02'] and W['f313b'] == ['부:10-01', '부:10-02', '비늘:10-02'], (W['f313'], W['f313b']))
    ok('발견 314: 보류한 아들 줄의 배우자 · 모 칸에 적힌 전화 · 직분은 다른 카드에 넣지 않는다(정순 · 역순)', all(x[:2] == ['가상:-:-', '여가:-:-'] and x[3:5] == [True, True] and '보류 1줄' in x[5] for x in W['f314']), W['f314'])
    ok('발견 315: 분가한 아들의 옛 배우자 칸에서 만든 며느리를 남은 형의 배우자로 보지 않는다 — 세대주와 그 아들에게 "확인 필요"로 보인다', not any(v.startswith('가상:') for v in W['f315'][1]) and W['f315'][2] == ['솔빛:시아버지/ask', '이른:배우자 기록/ask'] and '가상:며느리/ask' in W['f315b'][0] and '가상:배우자 기록/ask' in W['f315b'][1], (W['f315'], W['f315b']))
    ok('발견 316: 처음만 오래된 명단 방식으로 넣은 세대주(전화 · 주소 없음)와 생년월일 없는 두 줄은 보류가 기본이고, 둘 다 켜면 카드 한 장 · 한 가정', W['f316F'][0] == [1, 1, 1, 1, 1] and W['f316L'][0] == [1, 1, 1, 1, 1] and '보류 2줄' in W['f316F'][1] and '보류 2줄' in W['f316L'][1], (W['f316F'][:2], W['f316L'][:2]))
    ok('발견 317 · 238: 가정을 통째로 미룬 뒤 식구 일부만(이름을 바꾸어) 다시 보내도 "다른 사람" 결정을 저절로 풀지 않는다 — 심방 · 카드가 늘지 않는다', all(x[0] == x[3] and x[2] == ['이번에는 보류'] for x in W['f317']), W['f317'])
    ok('발견 318: "다시 정하기 → 다른 카드 찾기"로 다른 카드를 거쳐 처음 견주던 카드로 돌아와도 따로 둔 카드 그대로(셋째 카드 없음)', W['f318'] == [6, '새 가정 0 · 새로 넣는 사람 0명', '다른 사람 · 따로 둔 카드 그대로', 6, 6], W['f318'])
    ok('발견 319: 예전 꼴의 표시(c로 시작)로 전에 고른 카드를 처음 미리 보기부터 알아본다', W['f319'][:3] == [True, True, 2] and W['f319'][3] == '새 가정 0 · 새로 넣는 사람 0명' and W['f319'][4:] == [2, True, False], W['f319'])
    ok('발견 320 · 256: 심방일 하나가 같다는 것만으로 동명 세대주의 집전화 · 다른 날짜 심방을 넣지 않는다(보류)', all(('보류 1줄' in x[0] or '보류 2줄' in x[0]) and x[2] == ['-', '-', '-'] and x[3] == ['솔빛:10-01', '솔빛:10-02', '솔빛:10-03'] for x in W['f320']), W['f320'])   # 두 줄(심방일이 다름)은 14차 발견 355부터 한 사람으로 묶지 않고 줄마다 보류
    ok('발견 256: 전화가 없거나 한 집에만 있어도 동명 세대주의 배우자를 맞바꾸면 두 가정을 미룬다 — 심방 · 메모가 섞이지 않는다', all('보류 4줄' in x[1] and x[0] == x[2] and x[3] == ['가상0', '가상1'] for x in W['f256']), W['f256'])
    ok('발견 276: 오래된 명단 방식으로 먼저 넣었어도 배우자를 맞바꾸면 두 가정을 미루고 직분이 뒤바뀌지 않는다', all('보류 4줄' in x[1] and x[3][0].startswith('장로') and x[3][0].endswith(':사랑') and x[3][1].startswith('집사') and x[3][1].endswith(':여린') for x in W['f276']), W['f276'])
    ok('발견 321: 옛 아들 줄에도 같은 심방일이 있어도 독립한 두 집의 심방은 둘 다 남는다', W['f321'][:2] == [['부:10-01', '형:10-01']] * 2, W['f321'])
    ok('발견 322: 동거 때의 심방일을 같은 가족의 다른 줄로 옮겨 분가해도 한 건 그대로', W['f322'] == [['부:10-01', '부:10-02'], 4, 2, True], W['f322'])
    ok('발견 323: 한 장뿐인 카드로 분가할 때 "합칩니다"라고 하지 않고, 옛집에 그대로 둔 심방 날짜를 보여 준다', W['f323'][:2] == [False, True], W['f323'])
    ok('발견 287: 최근 집부터 넣어도 열 살 차이의 아들 줄을 형제로 옮기지 않는다 — 기본은 따로 두 가정(확인 필요), "한 가정으로"를 골라도 손주 · 확인 필요', W['f287'][0][2] == ['부:세대주<1953> @101 v', '형:세대주<1981>(부=부) 손:아들<1991> @101 v'] and W['f287'][0][3] == ['부:할아버지/ask', '형:아버지/ask'] and '손:손자<1991>' in W['f287'][1][2][0] and W['f287'][1][3] == ['부:할아버지/ok', '형:아버지 또는 삼촌/ask'], W['f287'])
    ok('발견 310: 다듬기의 "같은 사람으로 연결하고 분가 유지"는 혼자 사는 세대주의 가정 · 주소 · 심방을 그대로 두고 부모 카드만 잇는다', W['f310'] == [True, 2, 2, True, '세대주', '가상시 삼고길 202', [True, True], True], W['f310'])
    ok('발견 311: 윗대 · 아랫대로 이어진 두 카드는 합치지 않는다(서로의 아버지가 되지 않게)', W['f311'] == [True, False, 3, True, True], W['f311'])
    ok('발견 325: 같은 카드가 아버지 · 어머니 양쪽이 되는 합치기는 하지 않는다(자녀 두 장 · 부모 두 장)', W['f325'] == [True, False, 2, True, False, 2, True], W['f325'])
    ok('발견 324: 혼자 사는 세대주 카드와 두 집의 아들 카드를 합치면 어느 집으로도 옮기지 않고 어머니도 잇지 않는다(메모가 있어도 같다)', W['f324'] == [[True, True, '세대주', '', '', True, 3, 3]] * 2, W['f324'])
    ok('발견 326: 다듬기에서 같은 카드가 두 줄에 함께 나오면 알리고 줄마다 전화 끝자리로 가려 적는다', W['f326'] == [2, True, 2, True], W['f326'])
    ok('발견 327: 카드에 직접 이은 아버지가 있으면 가족사항의 부 줄 카드는 형제 · 조부모 줄에서도 부모로 치지 않는다', W['f327'] == [[True, True, True], [True, 1, True]], W['f327'])
    ok('발견 328: 나이 차로 "확인 필요"인 부모는 그 까닭을 적고, 그 선을 거쳐 셈한 할아버지도 "확인 필요"', W['f328'][:2] == ['ask', 'ask'] and '나이 차' in W['f328'][2] and '손주로만' not in W['f328'][2], W['f328'])
    ok('발견 329: 재혼 가정 — 증손자가 보는 증조할아버지의 배우자는 "증조할아버지의 배우자 · 확인 필요"', W['f329'] == ['별빛:증조할아버지의 배우자/ask', '여울:증조할머니/calc'], W['f329'])
    ok('발견 330: 한글 학생 표의 친조모 · 외조모 순서가 바뀌어도 같은 가정 수 · 같은 관계', W['f330'][0] == W['f330'][1] and W['f330'][0][:2] == [4, 2], W['f330'])
    ok('발견 331 · 332 · 333: 예전 CBCS — 신급과 연도는 한 쌍 · 보호자는 관계와 번호를 묶어 남김 · 세 줄은 한 학생(원본 3줄)', W['f331'] == [['세례(2024)', True, False]] * 2 and all('3333 (부)' in v for v in W['f332']) and all('3333 (모)' in v for v in W['f332'][2:]) and W['f333'][0] == 1 and '1명(원본 3줄)' in W['f333'][1][0], (W['f331'], W['f332'], W['f333']))
    ok('발견 334 · 335: 한글 학생 표 — "그대로"로 되돌리면 미리 보기도 처음대로 · 제적 · 보관 · 이명인 부모는 고를 칸이 없고 상태 · 소속을 그대로 둔다', W['f334'][:2] == [True, True] and W['f334'][3] == '' and all(x[0] is False and x[1] and '재적 3명, 그 밖 1명' in x[2] and x[4] == '' for x in W['f335']) and [x[3] for x in W['f335']] == ['제적', '보관', '이명'], (W['f334'], W['f335']))
    ok('발견 336 · 337 · 338: 과정명 안의 "졸업·"은 경계가 아니고, "미 가입"은 소속에 넣지 않으며, 이미 기타에 있는 글은 옮긴 글로 세지 않는다', W['f336'] == [['졸업·진급예배 수료(17)'], []] and W['f337'] == ['1남전도회', '1남전도회'] and W['f338'][:2] == [True, True] and '이미 기타에 있어 다시 적지 않은 글 2건' in W['f338'][2] and '기타로 옮긴 글' not in W['f338'][2], (W['f336'], W['f337'], W['f338']))
    ok('발견 339: 시각과 끝 날짜가 함께 틀린 일정은 한 건으로 세고 두 가지를 따로 알린다', W['f339'][:3] == [1, 1, 1], W['f339'])

    section('14차 바깥 검토(발견 340–373과 다시 본 항목): 한 분을 가리키지 못하는 근거로 정하지 않고, 사람이 정한 것 · 줄의 출처를 끝까지 지킨다')
    JS14 = (HERE / 'review14.js').read_text(encoding='utf-8')
    Q = ev(JS14[JS14.index('async () =>'):])
    ok('발견 343: 이사 전후의 같은 학생을 한 번 같은 학생으로 정하면, 두 줄을 한 파일로 정순 · 역순 여섯 번 넣어도 카드 한 장 · 한 가정', Q['f343'][1:] == [1, 1, [1, 1, 1, 1, 1, 1], 1] and Q['f343b'][1:] == [1, 1, 1], (Q['f343'], Q['f343b']))
    ok('발견 344: 생년월일이 덜 적힌 같은 부서의 동명 학생도 휴대폰 · 주소가 모두 다르면 보류(학교 · 메모를 옮기지 않는다)', all(x[0] == 1 and '보류 1줄' in x[1] and x[3:] == ['', ''] for x in Q['f344']), Q['f344'])
    ok('발견 347: "모름" · "미정"은 연도까지 적힌 신급을 밀어내지 않는다(줄 순서와 상관없이)', Q['f347'] == [['입교(2021)'] * 2] * 3, Q['f347'])
    ok('발견 349: 같은 날 심방한 세 줄을 동거 뒤 분가해도 합본 순서와 상관없이 같은 결과(두 줄의 출처를 함께 남긴다)', all(x[5:] == [4, 2] and len(x[4]) == 2 and all(t.endswith('v10-01') for t in x[4]) for x in Q['f349']), Q['f349'])
    ok('발견 350: 주소가 다른 두 집에 옛 아들 줄 · 지금 세대주 줄로 적힌 같은 날 심방은 넣는 순서와 상관없이 집마다 한 건', all(x[1:] == [4, 2, ['부:10-01', '형:10-01']] for x in Q['f350']), Q['f350'])
    ok('발견 353: 생년월일과 배우자가 모두 다른 세대주는 휴대폰이 같아도 잇지 않고 보류 — 한 집에 배우자가 둘이 되지 않는다', Q['f353'][0] == ['이번에는 보류'] and Q['f353'][3:] == [3, 1] and '새별' not in Q['f353'][2][0], Q['f353'])
    ok('발견 354 · 256: 두 카드가 함께 쓰는 번호 · 주소로는 배우자를 맞바꾼 동명 세대주를 가리지 않는다 — 네 줄 보류 · 직분 · 심방이 뒤바뀌지 않는다', all('보류 4줄' in x[1] and x[0] == x[2] == [4, 2, 4] and x[3] == ['가상0:-', '가상1:-'] for x in Q['f354']), Q['f354'])
    ok('발견 355 · 356: 한 줄의 메모나 심방일 하나로 동명 세대주의 다른 줄 · 교육내용 · 전도회 · 집전화를 채우지 않는다(보류)', all('보류 1줄' in x[0] and x[2] == ['솔빛:10-01', '솔빛:10-02', '솔빛:10-03'] and x[3] == ['-', '-', '-'] and x[4] == ['-:-'] * 3 for x in Q['f355']), Q['f355'])
    ok('발견 360: 생년월일 · 전화 · 주소가 모두 없는 줄도 이름이 같은 옛 세대주 카드 확인을 건너뛰지 않는다(보류 — 카드가 늘지 않는다)', all(Q[k][2] == 1 and Q[k][4] == 1 and '보류' in Q[k][0] for k in ('f360F', 'f360L')), (Q['f360F'], Q['f360L']))
    ok('발견 316: 한 줄에만 생년월일이 있는 두 줄 — 생년월일 없는 줄은 먼저 짝지은 카드와 다시 확인하게 보류(정순 · 역순, 두 방식)', all(Q[k][3:] == [1, 1] and '보류 1줄' in Q[k][0] and '보류 1줄' in Q[k][2] for k in ('f316F', 'f316L')), (Q['f316F'], Q['f316L']))
    ok('발견 345 · 346: 친조모 · 외조모 이름이 같아도 두 분 모두 넣고(네 명 · 두 가정), 따로 둔 외가에는 학생의 주소를 옮겨 적지 않는다', all(x[:2] == [4, 2] and x[2][0].endswith('@ v') and '@888' in x[2][1] for x in Q['f345']), Q['f345'])
    ok('발견 358 · 359: 부서명이 붙은 "졸업·진급예배" 과정은 한 과정 · 같은 글이 있으면 더하지 않고, 남기는 수상경력은 새 것만 "옮긴 글"로 센다', Q['f358'] == [['초등부 졸업·진급예배 수료(17)'], [], ['성경공부 수료(17)', '새가족 수료(18)'], ['찬양·예배학교 수료(17)']] and Q['f359'][0] and '기타로 옮긴 글 1건' in Q['f359'][1] and '다시 적지 않은 글 1건' in Q['f359'][1] and Q['f359'][2] == '예전 수상경력: 가상수상, 가상다른수상', (Q['f358'], Q['f359']))
    ok('발견 361: 전화 · 주소 없는 동명 세대주도 배우자를 원래대로 고르면 그대로 들어가고(미루지 않음), 맞바꾸면 미룬다 · 직분은 제자리', Q['f361'][1] == '새 가정 0 · 새로 넣는 사람 0명' and '보류 4줄' in Q['f361'][2] and Q['f361'][3] == [4, 2, 4] and Q['f361'][4] == ['가상0:장로', '가상1:집사'], Q['f361'])
    ok('발견 362: 형제의 배우자 이름이 같아도 두 분을 따로 둔다 — 전화 · 직분이 한 장에 섞이지 않는다(정순 · 역순)', all(x == [6, 3, ['4444:-:배우자', '9188:집사:며느리']] for x in Q['f362']), Q['f362'])
    ok('발견 363: 옛 배우자 기록은 그분의 카드에 이어 둔다 — 같은 집에 동명 형제가 남아 있어도 그 형제와 부부로 보지 않는다', Q['f363'][:2] == [5, 2] and Q['f363'][3] == [] and Q['f363'][4] == ['가상:배우자 기록/ask'] and Q['f363'][5] is True, Q['f363'])
    ok('발견 364 · 365: 가운데 부모 · 자녀 선이 "확인 필요"이면 증조 · 증손도 확인 필요 · 꼭 열다섯 해 차이는 "넘지 않습니다"', '솔빛:증조할아버지/ask' in Q['f364'][0] and '초승:증손자/ask' in Q['f364'][1] and Q['f365'][0] == 'ask' and '열다섯 해를 넘지 않습니다' in Q['f365'][1], (Q['f364'], Q['f365']))
    ok('발견 369 · 370: 동명 어머니 후보 둘은 카드 표시로 가려 적고, "확인 필요"는 기타의 띄어쓰기 · 다른 메모와 상관없다', Q['f370'] == [2, 2, True, True, False, 2], Q['f370'])
    ok('발견 371 · 357: 고르는 목록에 똑같이 보이는 두 줄은 카드 표시 · 기타 · 최근 심방으로 가려 보인다', Q['f371'] == [True, True], Q['f371'])
    ok('발견 372 · 213 · 264: 부모 · 자녀 카드 표시의 앞 여섯 자가 같아도 두 연결이 따로 남는다', len(Q['f372']) == 2 and Q['f372'][0] != Q['f372'][1], Q['f372'])
    ok('발견 366: 다듬기에서 한 줄은 같은 사람, 다른 줄은 다른 사람으로 정하면 둘 다 남는다(다시 묻지 않는다)', Q['f366'] == [2, True, 0, 2], Q['f366'])
    ok('발견 367 · 368: 지금 가정의 "모" 줄과 다른 옛집 세대주를 어머니로 정하지 않는다(확인 필요) · 다듬기의 안내도 실제로 하는 대로', Q['f367'][:2] == ['', True] and '잇지 않고 둘 다 기타에' in Q['f367'][2] and Q['f367'][3] == ['느리:어머니/ask'], Q['f367'])
    ok('발견 348: 최근 세 줄만으로 분가한 뒤 옛 아들 줄을 "다른 사람"으로 정하면 그 줄로 이은 아버지 · 어머니 선이 끊긴다', all(Q[k][4:] == ['', 5, 2, 2] and Q[k][2] for k in ('f348남', 'f348여')), (Q['f348남'], Q['f348여']))
    ok('발견 351 · 323: 새 가정에 넣은 옛집 심방은 처음 한 번만 알리고, 옛집에 둔 심방은 집 · 날짜를 결과에 적는다', Q['f351'][0] == [1, 0, 0] and Q['f323'] == [1, ['사이삼부 가정 2026-10-02']], (Q['f351'], Q['f323']))
    ok('발견 287: "한 가정으로"를 골라도 열 살 남짓 차이의 아들 줄을 형제로 바꾸지 않는다(손주 · 확인 필요)', '손:손자<1991>' in Q['f287'][1][0] and Q['f287'][2] == ['부:할아버지/ok', '형:아버지 또는 삼촌/ask'], Q['f287'])
    ok('발견 373: 한글 학생 표 — 상태를 바꿀 수 없는(제적) 부친은 "정해 주세요"로 세지 않고 그대로 둔다고 한 번 알린다', Q['f373'] == [False, True, False, '제적'], Q['f373'])

    section('고인(소천): 이름 앞에 십자가 · 개인정보는 회색 · 향년 — 칸의 자리는 그대로')
    rip = ev("""async () => {
      const h = newHouse({ address: '가상시 고인로 7' }); DB.houses.push(h);
      const mk = (name, rel, sex, birth, o) => Object.assign(P0(), { id: uid(), hid: h.id, name, rel, sex, birth, dept: '장년부', status: '재적', phone: '010-0000-7070' }, o || {});
      const A = mk('고인가상', '세대주', '남', '1940-05-01', { status: '소천', statusDate: '2025-03-02' }), B = mk('고인배우', '배우자', '여', '1945-01-01'); DB.people.push(A, B); reindex();
      S.view = 'card'; render(); openHouse(h.id, A.id); await new Promise(r => setTimeout(r, 80));
      const M = () => [...document.querySelectorAll('#pane-card .card-head, #pane-card .paper, #pane-card .kgrid, #pane-card .fam tr, #pane-card .fam td, #pane-card .kform > *')].map(e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round).join(); }).join('|');
      const bg = q => getComputedStyle(document.querySelector(q)).backgroundColor, tint = [bg('#pane-card .kform .kl'), bg('#pane-card .kfam .kl'), bg('#pane-card .kmng .kl')];
      const card = document.querySelector('#pane-card .card'), m1 = M(), t = [card.classList.contains('rip'), !!document.querySelector('#card-title span.rip'), document.querySelector('#card-chips').textContent, document.querySelector('#own-age').textContent, getComputedStyle(document.querySelector('.kform [data-b$="|phone"]')).color];
      document.querySelectorAll('.rip').forEach(e => e.classList.remove('rip')); const same = M() === m1;
      openHouse(h.id, B.id); await new Promise(r => setTimeout(r, 80)); const row = document.querySelector('.fam tr[data-mid="' + A.id + '"]'), sumTxt = (document.querySelector('#kinsum') || {}).textContent || '';
      S.q = '고인가'; S.gone = true; renderList(); const li0 = [...document.querySelectorAll('#list-body .li')].find(x => x.textContent.includes('고인가상')), liOk = !!li0 && /\\brip/.test(li0.className) && li0.textContent.includes('✝') && getComputedStyle(li0.querySelector('.ks-rip')).color === 'rgb(118, 122, 115)';
      const pr = cardPrintHTML(h.id, A.id, null, false); A.status = '재적'; reindex(); const pr2 = cardPrintHTML(h.id, A.id, null, false); A.status = '소천'; reindex();
      DB.people = DB.people.filter(q => q.hid !== h.id); DB.houses = DB.houses.filter(x => x !== h); reindex(); S.q = ''; S.gone = false; S.hid = null; render();
      return { t, tint, same, row: !!row && row.classList.contains('rip'), sum: sumTxt.includes('✝'), li: liOk, pr: pr.includes('✝ 고인가상') && !pr2.includes('✝'), name: A.name };
    }""")
    ok('고인: 카드 머리에 ✝ · "✝ 소천 날짜" · 향년 만 n세, 개인정보 칸은 회색', rip['t'][:2] == [True, True] and '✝ 소천 2025-03-02' in rip['t'][2] and rip['t'][3] == '향년 만 84세' and rip['t'][4] == 'rgb(118, 122, 115)', rip)
    ok('고인: 표시를 붙여도 표 · 줄 · 칸의 자리와 크기는 그대로', rip['same'], rip)
    ok('고인: 교적(카드 · 소속 · 교적 상태)은 회색, 가족사항만 초록 그대로', rip['tint'][0] == 'rgb(232, 233, 230)' and rip['tint'][1] == 'rgb(226, 238, 211)' and rip['tint'][2] == 'rgb(233, 234, 231)', rip['tint'])
    ok('고인: 가족사항 줄 · 이름 아래 가족 요약 · 왼쪽 목록 · 인쇄에도 ✝, 저장하는 이름에는 넣지 않는다', rip['row'] and rip['sum'] and rip['li'] and rip['pr'] and rip['name'] == '고인가상', rip)

    section('예전 교적 엑셀: 신앙세대주 · 오기 · 세대주 칸 둘 · 가족관계 칸 · 함께 적힌 가족으로 같은 분 알아보기 (2026-12-18)')
    fx = ev("""async () => {
      const snap = JSON.stringify(DB), show = b => b.houses.map(h => b.people.filter(p => p.hid === h.id).map(p => `${p.name}:${p.rel || '-'}${p.note ? '[' + p.note + ']' : ''}`).join(' + '));
      const H = ['이름', '성별', '생년', '월', '일', '나이', '교회직분', '세대주', '신앙세대주', '세대주와의관계', '지번 주소', '가족관계(나이,전체)'];
      const R = [['다상철', '남', '1961', '10', '19', '62', '장로', '다상철', '다상철', '신앙세대주', '가상시 갑로 1', '처(57) 자(22) 자(30)'],
        ['다상정', '여', '1966', '9', '30', '', '권사', '다상철', '다상철', '처', '가상시 을로 9', ''], ['다상현', '여', '2001', '9', '27', '', '학생', '다상철', '다상철', '', '', ''],
        ['나상수', '남', '1955', '1', '1', '', '집사', '', '나상수', '신앙시대주', '가상시 나로 5', ''], ['라여사', '여', '1950', '1', '1', '73', '권사', '라남편', '라여사', '본인', '가상시 병로 3', '']];
      const lite = buildSheet([H, ...R], true), all = buildSheet([H, ...R], false);
      const H2 = ['이름', '성별', '생년', '월', '일', '교회직분', '신앙세대주', '세대주와의관계'], R2 = [['다영주', '남', '1973', '4', '7', '서리집사', '다영주', '신앙세대주'], ['다정진', '남', '2002', '9', '29', '학생', '다영주', '자']];
      const hp = newHouse({}), hq = newHouse({ address: '가상시 정로 4' }); DB.houses.push(hp, hq);
      const mk = o => Object.assign(P0(), { id: uid(), status: '재적', dept: '장년부' }, o);
      DB.people.push(mk({ hid: hp.id, name: '다정진', sex: '남', birth: '2002-09-29', dept: '청년부', rel: '아들', note: '부: 다영주' }), mk({ hid: hq.id, name: '다영주', sex: '남', office: '집사', rel: '세대주', ord: 0 }),
        mk({ hid: hq.id, name: '성은미', sex: '여', office: '집사', rel: '배우자', ord: 1 }), mk({ hid: hq.id, name: '다정진', sex: '남', status: '비교인', dept: '', rel: '아들', ord: 2 })); reindex();
      const b2 = buildSheet([H2, ...R2], true), { trace } = dryRun(b2), t = trace.get(b2.people.find(p => p.name === '다영주').id) || {};
      applyBundle(b2); reindex(); const ys = DB.people.filter(p => p.name === '다영주'), kid = DB.people.find(p => p.name === '다정진' && p.birth);
      const out = { lite: show(lite), all: show(all), notes: lite.notes.join(' | '), fam: [t.how, JSON.stringify(t).includes('함께 적힌 가족(다정진)')], n: ys.length, y: ys[0] && [ys[0].birth, ys[0].hid === hq.id, ys[0].office], kidIn: !!kid && kid.hid === hq.id };
      DB = JSON.parse(snap); reindex(); return out;
    }""")
    ok('관계 칸의 "신앙세대주" · 오기 "신앙시대주" · "본인"은 모두 세대주 — "명단에 없음"이 붙지 않고, 주소가 다른 배우자도 그 가정으로', fx['lite'][0].startswith('다상철:세대주 + 다상정:처') and fx['lite'][1] == '나상수:세대주' and fx['lite'][2] == '라여사:세대주' and '명단에 없음' not in ' '.join(fx['all']), fx)
    ok('세대주 칸이 둘이면 신앙세대주를 쓰고 이어 붙이지 않는다(다른 이름은 기타에 "세대주 칸 …")', '라여사:세대주[세대주 칸 라남편]' in fx['all'] and '다상철 다상철' not in ' '.join(fx['all']), fx['all'])
    ok('가족관계 칸: 관계가 빈 가족은 나이가 맞는 관계로 채우고, 그 가정에 없는 가족은 미리 보기에 알린다(합치지는 않는다)', '다상현:자' in fx['lite'][0] and '다상철 가정의 자(30)' in fx['notes'] and '합치지는 않습니다' in fx['notes'], fx)
    sd = ev("""(() => { const H = ['연번', '이름', '생년', '생일', '성별', '연락처'];
      const R = [['1', '가청일', '1995', '12-25', '남', '010-0000-1001'], ['2', '가청이', '1998', '2025-01-12', '여', ''], ['3', '가청삼', '97', '3.7', '여', ''], ['4', '가청사', '2001', '1225', '남', ''], ['5', '가청오', '1999년', '5월 6일', '남', ''], ['6', '가청칠', '', '11-03', '여', ''], ['7', '가청팔', '1990', '1988-04-05', '여', '']];
      const l = buildSheet([H, ...R], true), a = buildSheet([H, ...R], false); return { l: l.people.map(p => p.name + ':' + p.birth + ':' + p.dept), n: l.notes.join(' | '), a8: a.people.find(p => p.name === '가청팔').note + '|' + l.people.find(p => p.name === '가청팔').note }; })()""")
    ok('생년 · 생일(월 · 일)이 다른 칸인 명단(청년부 출석부): 생일 칸의 12-25 · 3.7 · 1225 · 5월 6일 · 엑셀이 바꾼 2025-01-12에 생년 칸의 해를 붙인다 → 나이로 청년부', sd['l'][:5] == ['가청일:1995-12-25:청년부', '가청이:1998-01-12:청년부', '가청삼:1997-03-07:청년부', '가청사:2001-12-25:청년부', '가청오:1999-05-06:청년부'], sd)
    ok('생년 칸이 빈 줄은 알아보지 못했다고 오래된 명단에서도 알리고, 나이로 소속을 정한 것도 알린다 · 생일 칸에 다른 해가 적혀 있으면 기타에', sd['l'][5] == '가청칠:11-03:' and '생년월일을 알아보지 못해 적힌 그대로 둔 사람 1명: 가청칠' in sd['n'] and '지금 나이로 소속을 정했습니다' in sd['n'] and sd['l'][6].startswith('가청팔:1990-04-05') and sd['a8'] == '생일 칸에는 1988-04-05|생일 칸에는 1988-04-05', sd)
    ok('함께 적힌 가족(아들)이 그 집에 있는 같은 이름의 카드(생년월일 없음)는 같은 분으로 본다 — 카드가 한 장 더 생기지 않고 빈 생년월일이 채워진다', fx['fam'] == ['fam', True] and fx['n'] == 1 and fx['y'] == ['1973-04-07', True, '집사'] and fx['kidIn'], fx)

    section('15차 UX·UI 검토(374–424) · 카드 주인 기준 관계 · 호칭 · 이름을 고친 뒤 같은 분 · 기도제목 (2026-12-18)')
    u15 = ev("""async () => {
      const snap = JSON.stringify(DB), R = {};
      /* 카드 주인 기준 관계: 세대주의 딸 카드에서 세대주의 어머니는 할머니 */
      const h = newHouse({}); DB.houses.push(h); const mk = (name, rel, sex, birth, o) => Object.assign(P0(), { id: uid(), hid: h.id, name, rel, sex, birth, status: '재적', dept: '장년부' }, o || {});
      const F = [mk('주영훈', '세대주', '남', '1980-12-30'), mk('주지은', '배우자', '여', '1983-08-04'), mk('주은희', '어머니', '여', '1957-04-25'), mk('주가온', '딸', '여', '2011-09-03', { dept: '중고등부' })]; DB.people.push(...F); reindex();
      S.view = 'card'; render(); await openHouse(h.id, F[3].id); await new Promise(r => setTimeout(r, 60));
      R.rel = [...document.querySelectorAll('#pane-card .fam tbody tr[data-mid]')].map(tr => tr.querySelector('[data-b$="|name"]').value + ':' + tr.querySelector('[data-b$="|rel"]').value);
      R.relPrint = /<td class="b">주은희<\/td><td>할머니<\/td>/.test(cardPrintHTML(h.id, F[3].id, null, false));
      document.querySelector('[data-act="edit"]').click(); await new Promise(r => setTimeout(r, 60));
      R.relEdit = [...document.querySelectorAll('#pane-card .fam tbody tr[data-mid]')].map(tr => tr.querySelector('[data-b$="|rel"]').value).filter(Boolean);
      await cancelEdit(true);
      /* 기도제목: 칸 · 명단 · 기타에서 옮기기 */
      F[0].pray = ''; F[0].note = '등록 2020 / 기도제목: 아버님의 건강'; reindex(); const pm = prayOf(F[0].note); R.prayOf = [pm.note, pm.pray];
      ACT['d-tidy-pray'](); await new Promise(r => setTimeout(r, 30)); R.pray = [F[0].pray, F[0].note];
      S.side = 'a'; setPreset('pray'); S.view = 'roster'; render(); R.prayList = rosterRows().map(p => p.name).includes('주영훈') && rosterTitle().startsWith('기도제목');
      /* 403 · 407 · 408 · 409 · 410 · 422 */
      setPreset('all'); render(); const rows = rosterRows(); S.r.picked.add(rows[0].id); S.r.picked.add(rows[1].id); setOrder('old'); R.keep = outRows().length;
      S.r.f.office = '장로'; R.title = rosterTitle(); S.r.f.office = '';
      R.head = rosterPrint().html.includes('<th>순번</th>');
      R.label = pickLabel(rows[0]).includes('년생') || pickLabel(rows[0]).endsWith('고르기');
      /* 386: 가족 0명과 다섯 명에서 소속 표의 자리 */
      /* 387: 예전 구분 글자(B)는 지금 한 분 남은 같은 이름을 열지 않는다 */
      let t = ''; const tw = toast; toast = (m) => { t = m; }; await ACT['open-guide']({ dataset: { name: '주영훈B' } }); toast = tw; R.guideB = t;
      /* 381: 이름 찾기는 띄어쓰기와 상관없이 */
      R.space = !!matcher('주 영훈').p(F[0]);
      /* 호칭이 붙은 이름: 뗀 이름이 있으면 같은 이름으로 */
      const b = buildSheet([['이름', '성별', '생년'], ['주영훈집사', '남', '1980'], ['낯선이름자매', '여', '1990']], false);
      R.title2 = [b.people[0].name, b.people[0].office, b.people[1].name, b.notes.some(n => n.includes('낯선이름자매'))];
      R.nameKey = nameKey({ name: '주영훈 집사' }) === nameKey({ name: '주영훈' });
      /* 420: 양면 묶음에서 면의 수 · 421: 아래 줄 */
      F[1].note = '다음 달 목장 모임 전 연락하고 심방 장소를 정합니다. '.repeat(12); reindex();
      const both = cardPrintHTML(h.id, F[0].id, null, true), front = cardPrintHTML(h.id, F[0].id, null, false);
      R.print = [(both.match(/<section class="pg/g) || []).length, (front.match(/<section class="pg/g) || []).length, both.includes('가족 기타 — 주지은'), both.includes('class="pkeep"')];
      DB = JSON.parse(snap); reindex(); S.view = 'card'; S.hid = null; render(); return R;
    }""")
    ok('관계는 카드 주인 기준으로 보인다(세대주의 딸 카드에서 세대주의 어머니 = 할머니) · 인쇄도 · 고칠 때도 같은 말(주인 기준 — 2026-12-20 교역자: "수정을 누르면 부모가 배우자가 된다?")', u15['rel'] == ['주영훈:아버지', '주지은:어머니', '주은희:할머니'] and u15['relPrint'] and u15['relEdit'] == ['아버지', '어머니', '할머니'], u15)
    ok('기도제목: 기타의 "기도제목: …"을 기도제목 칸으로 옮기고(다듬기), 명단 → 기도제목에 모인다', u15['prayOf'] == ['등록 2020', '아버님의 건강'] and u15['pray'] == ['아버님의 건강', '등록 2020'] and u15['prayList'], u15)
    # 2026-12-20 교역자: "기도제목 칸이 너무 덩그러니 … 항목화를 하면 좋겠어요. 연초에는 새해 기도제목 … 상시 기도제목 … 때마다 생기는 기도제목"
    pid = ev("""(() => { S.side = 'a'; paintSide(); S.view = 'card'; render(); const p = DB.people.find(x => !isSchool(x) && x.status === '재적' && !x.prayY && !x.pray && !x.prayT); openHouse(p.hid, p.id); return p.id; })()""")
    page.wait_for_selector('#pane-card .kpray')
    PB = "(() => { const g = $('#pane-card .kpray'), r = g.getBoundingClientRect(); return [Math.round(r.height), Math.round(r.width), Math.round(r.top - $('#pane-card .prayblk').getBoundingClientRect().top), $$('#pane-card .kpray .kl, #pane-card .kpray .kv').map(x => Math.round(x.getBoundingClientRect().height)).join()]; })()"
    yr = ev("prayYearDef()")
    lab = ev("[$$('#pane-card .kpray .kl').map(x => x.textContent.replace(/\\s+/g, '')).join('|'), $$('#pane-card .kpray textarea').map(t => t.getAttribute('aria-label')).join('|'), Math.round($('#pane-card .kpray').getBoundingClientRect().width) === Math.round($('#pane-card .kmng').getBoundingClientRect().width)]")
    pb0 = ev(PB)
    page.click('#pane-card [data-act="edit"]')
    page.wait_for_selector('#pane-card .kpray .py-sel')
    pb1 = ev(PB)
    page.fill('#pane-card [data-b$="|prayY"]', '말씀 통독')
    page.fill('#pane-card [data-b$="|pray"]', '자녀의 진로')
    page.click('#pane-card [data-act="pray-today"]')
    page.keyboard.type('아버지 수술')
    tag = ev("(() => { const d = today(); return `${d.slice(2, 4)}.${+d.slice(5, 7)}.${+d.slice(8)} 아버지 수술`; })()")
    page.keyboard.press('Control+s')
    page.wait_for_function("() => !S.editing")
    sv = ev("i => { const p = IDX.person.get(i); return [p.prayY, p.prayYr, p.pray, p.prayT, prayParts(p).map(x => x[0]).join()]; }", pid)
    pb2 = ev(PB)
    rl = ev("i => { setPreset('pray'); S.view = 'roster'; render(); return [$$('#main thead th').map(x => x.textContent.trim()).filter(Boolean).join('|'), rosterRows().some(p => p.id === i)]; }", pid)
    ok('기도제목 칸은 세 줄로 나눠 적는다(2026-12-20 교역자) — 새해(어느 해의 것인지 함께, 11 · 12월에는 다음 해가 기본) · 상시 · 때마다("+ 오늘"이 맨 위에 오늘 날짜를 넣는다) · 카드의 다른 표와 같은 너비이고 볼 때와 고칠 때의 크기가 같다 · 명단 → 기도제목에는 세 칸으로 모인다',
       lab == ['새해' + yr + '|상시|때마다', '새해 기도제목|상시 기도제목|때마다 생기는 기도제목', True] and pb0 == pb1 == pb2 and sv == ['말씀 통독', yr, '자녀의 진로', tag, '새해 ' + yr + ',상시,때마다'] and rl == ['이름|소속|목장|새해 기도제목|상시 기도제목|때마다 기도제목|휴대폰', True], [lab, pb0, pb1, pb2, sv, rl])
    # 2026-12-20 교역자: "새해 기도제목 해년마다 남기세요. 한 번에 엑셀로 넣을 수 있도록 만들어 보세요."
    prev = str(int(yr) - 1)
    ev("i => { S.view = 'card'; render(); const p = IDX.person.get(i); openHouse(p.hid, p.id); }", pid)
    page.wait_for_selector('#pane-card .kpray')
    hv0 = ev("[!!$('#pane-card .py-sel'), Math.round($('#pane-card .kpray').getBoundingClientRect().height)]")
    page.click('#pane-card [data-act="edit"]')
    page.wait_for_selector('#pane-card .py-sel')
    page.select_option('#pane-card .py-sel', prev)
    sw = ev("[$('#pane-card [data-b$=\"|prayY\"]').value, S.dirty]")
    page.fill('#pane-card [data-b$="|prayY"]', '지난해 기도제목')
    page.keyboard.press('Control+s')
    page.wait_for_function("() => !S.editing")
    hs = ev("i => { const q = IDX.person.get(i); return [q.prayY, q.prayYr, JSON.stringify(q.prayH), [...$('#pane-card .py-sel').options].map(o => o.value + (o.selected ? '*' : '')).join(), $('#pane-card [data-b$=\"|prayY\"]').value]; }", pid)
    page.select_option('#pane-card .py-sel', prev)
    page.wait_for_function("y => $('#pane-card .py-sel').value === y && $('#pane-card [data-b$=\"|prayY\"]').value === '지난해 기도제목'", arg=prev)
    hv1 = ev("[S.editing, Math.round($('#pane-card .kpray').getBoundingClientRect().height)]")
    page.click('#pane-card [data-act="edit"]')
    page.wait_for_selector('#pane-card .py-add')
    he = ev("[$('#pane-card [data-b$=\"|prayY\"]').value, $('#pane-card .py-sel').value]")
    page.click('#pane-card [data-act="cancel"]')
    page.wait_for_function("() => !S.editing")
    ok('새해 기도제목은 해마다 남는다 — 고칠 때 해를 바꾸면 그 해의 글을 따로 적고(적어 둔 다른 해의 글은 그대로), 저장하면 가장 최근 해가 앞에 보인다 · 적힌 해가 둘 이상이면 볼 때도 해를 골라 지난 것을 보고, 그 상태에서 "수정"을 누르면 그 해를 고친다 · 칸의 크기는 그대로',
       hv0[0] is False and sw == ['', False] and hs == ['말씀 통독', yr, json.dumps({prev: '지난해 기도제목'}, ensure_ascii=False, separators=(',', ':')), yr + '*,' + prev, '말씀 통독'] and hv1 == [False, hv0[1]] and he == ['지난해 기도제목', prev], [hv0, sw, hs, hv1, he])
    info = ev("""i => { const ps = DB.people.filter(q => !isSchool(q) && q.status === '재적' && !q.prayY && !q.prayH && String(q.birth || '').length === 10), a = ps[0], b2 = ps[1], d1 = ps[2], d2 = ps.find(q => q !== a && q !== b2 && q !== d1 && q.birth !== d1.birth), me = IDX.person.get(i), old = d2.name; d2.name = d1.name; reindex();
      return { a: [a.id, a.name, a.birth], b: [b2.id, b2.name], d1: [d1.id, d1.name, d1.birth], d2: [d2.id, old], has: [i, me.name, me.birth] }; }""", pid)
    csvp = os.path.join(tempfile.mkdtemp(), 'saehae.csv')
    with open(csvp, 'w', encoding='utf-8-sig') as fh:
        fh.write('이름,생년월일,소속,목장,%s 새해 기도제목\n' % yr + '\n'.join(['%s,%s,,,통독 일독' % (info['a'][1], info['a'][2]), '%s,,,,' % info['b'][1], '%s,,,,누구일까요' % info['d1'][1], '%s,%s,,,생일로 가림' % (info['d1'][1], info['d1'][2]), '없는사람,,,,없는 이름', '%s,%s,,,새 글로 바꿀까' % (info['has'][1], info['has'][2])]) + '\n')
    ev("(() => { setPreset('pray'); S.view = 'roster'; render(); })()")
    page.click('[data-act="r-pray-in"]')
    page.wait_for_selector('#pin-file', state='attached')
    with page.expect_download() as d:
        page.click('#pin-form')
    form = d.value.suggested_filename
    page.set_input_files('#pin-file', csvp)
    page.wait_for_selector('#pin-n')
    pv1 = ev("[$('#pin-n').textContent, $$('#pin-pv h4').length, $$('#pin-pv .pin-pick').length, !!$('#pin-over'), $('#pin-go').disabled]")
    page.select_option('#pin-pv .pin-pick', info['d2'][0])
    page.check('#pin-over')
    pv2 = ev("$('#pin-go').textContent")
    page.click('#pin-go')
    done = [toast('새해 기도제목을 넣었습니다')] + ev("""x => [IDX.person.get(x.a[0]).prayY, IDX.person.get(x.a[0]).prayYr, IDX.person.get(x.b[0]).prayY, IDX.person.get(x.d1[0]).prayY, IDX.person.get(x.d2[0]).prayY, IDX.person.get(x.has[0]).prayY, JSON.stringify(IDX.person.get(x.has[0]).prayH), $('#modal').hidden]""", info)
    ev("x => { IDX.person.get(x.d2[0]).name = x.d2[1]; reindex(); }", info)
    ok('새해 기도제목을 엑셀로 한꺼번에(명단 → 기도제목 → "새해 기도제목 넣기 (엑셀)"): 이름이 적힌 양식을 받고, 고른 파일은 넣기 전에 먼저 보여 준다 — 이름(같은 이름은 생년월일로)으로 찾아 넣고, 가릴 수 없는 줄은 묻고(기본: 넣지 않음), 교적부에 없는 이름 · 빈 줄은 넣지 않고, 이미 그 해 것이 있는 분은 표시해야 바꾼다 · 지난 해의 것은 그대로 남는다',
       form == '새해 기도제목 양식 %s.xlsx' % yr and pv1 == ['2명', 4, 1, True, False] and pv2 == '4명 넣기' and done == [True, '통독 일독', yr, '', '생일로 가림', '누구일까요', '새 글로 바꿀까', json.dumps({prev: '지난해 기도제목'}, ensure_ascii=False, separators=(',', ':')), True], [form, pv1, pv2, done])
    ok('15차 403 · 407 · 422 · 410: 차례를 바꿔도 고른 2명만 · 추린 대로 제목("장년부 장로") · 인쇄 첫 칸은 순번 · 체크 칸 이름', u15['keep'] == 2 and u15['title'] == '장년부 장로 — 고른 2명' and u15['head'] and u15['label'], u15)
    ok('15차 387 · 381: "주영훈B"는 한 분 남은 주영훈을 열지 않고 알린다 · 이름 찾기는 띄어쓰기와 상관없이', u15['guideB'] == '주영훈B(으)로 확인된 카드가 없습니다.' and u15['space'], u15)
    ok('호칭이 붙은 이름: 뗀 이름이 있으면 그 이름으로(직분은 직분 칸으로), 없으면 그대로 두고 알린다 · 같은 이름으로 모아 보인다', u15['title2'] == ['주영훈', '집사', '낯선이름자매', True] and u15['nameKey'], u15)
    soc = ev("""(() => { const t = (sex, birth, wed) => { const h = newHouse({}); DB.houses.push(h); const p = Object.assign(P0(), { id: uid(), hid: h.id, sex, birth, rel: '세대주', dept: '장년부', status: '재적', name: '전가' + DB.people.length }); DB.people.push(p); if (wed) DB.people.push(Object.assign(P0(), { id: uid(), hid: h.id, sex: '남', rel: '배우자', name: '전배' + DB.people.length })); reindex(); const r = socByAge(p, 2027); DB.people = DB.people.filter(q => q.hid !== h.id); DB.houses = DB.houses.filter(x => x !== h); reindex(); return (r.name || '-') + (r.unwed ? '?' : '') + (r.office && !r.unwed ? '+' + r.office : ''); };
      return [t('남', '1956-03-01'), t('남', '1957-03-01'), t('남', '1968-03-01'), t('남', '1982-03-01'), t('남', '1983-03-01'), t('남', '1991-03-01'), t('남', '1992-03-01'), t('남', '1992-03-01', true), t('여', '1944-12-31'), t('여', '1945-01-01'), t('남', '1944-03-01'), t('여', '1951-03-01'), t('여', '1952-03-01'), t('여', '1957-03-01'), t('여', '1963-03-01'), t('여', '1969-03-01'), t('여', '1975-03-01'), t('여', '1980-03-01'), t('여', '1981-03-01', true), t('여', '1981-03-01')]; })()""")
    ok('전도회(2027년 표, 연나이): 바울 71~ · 스데반 60~70 · 샬롬 45~59(만 45세가 되는 해부터) · 디모데 36~44, 기혼은 35세까지도(서리집사를 함께), 미혼 35세까지는 묻는다 · 사랑방 83~(1944년생부터, 여성만) · 마리아 76~82 · 요게벳 · 사라 · 드보라 · 한나 · 에스더 · 루디아 46세까지 기혼(미혼으로 보이면 묻는다)', soc == ['바울', '스데반', '샬롬', '샬롬', '디모데', '디모데', '디모데?', '디모데+서리집사', '사랑방', '마리아', '바울', '마리아', '요게벳', '사라', '드보라', '한나', '에스더', '에스더', '루디아', '루디아?'], soc)
    ok('15차 420 · 421: 앞면은 늘 한 장(긴 가족 기타는 뒷면에 이름과 함께) · 앞면만이면 이어지는 면 · 아래 줄은 로그인 화면의 가운데 맞춤과 따로', u15['print'] == [2, 2, True, True], u15)

    for w in (1366, 320):
        page.set_viewport_size({'width': w, 'height': 800})
        mw = ev("""async () => { const L = ['2021 · 가상가 가정의 딸 · 비교인 · 가족 5명', '2020-05-25 · 가상가 가정의 딸 · 영유치부 · 재적 · 010-0000-0000 · 사진 있음 · 가족 5명 · 부 가상가(1980-01-01)'];
          const p = ask('가상순 — 어느 카드를 남길까요?', '<p>x</p>', [...L.map((l, i) => ({ label: l, val: i })), { label: '취소', cls: 'ghost', val: null }]); await new Promise(r => setTimeout(r, 50));
          const m = document.querySelector('#modal .modal').getBoundingClientRect(), bs = [...document.querySelectorAll('#modal .modal-btns .btn')];
          const inside = bs.every(b => { const r = b.getBoundingClientRect(); return r.left >= m.left && r.right <= m.right; });
          const ph = [...bs[1].querySelectorAll('.bseg')].find(s => s.textContent.startsWith('010-')), whole = ph && ph.getClientRects().length === 1 && ph.getBoundingClientRect().height < 30;
          const txt = bs[1].textContent === L[1]; closeModal(null); await p; return [inside, !!whole, txt]; }""")
        ok(f'긴 고르기 단추는 창 안에서 줄을 바꾼다({w}px) · 휴대폰 번호는 두 줄로 갈라지지 않는다 · 글은 그대로', mw == [True, True, True], mw)
    page.set_viewport_size({'width': 1440, 'height': 900})

    sib = ev("""async () => {
  const mk = (h, o) => { const p = Object.assign(P0(), { id: uid(), hid: h.id, dept: '장년부', status: '재적' }, o); DB.people.push(p); return p; };
  const h = newHouse({ address: '가상시 을동 2' }); DB.houses.push(h);
  mk(h, { name: '가상부', sex: '남', birth: '1960-01-01', rel: '세대주' });
  const A = mk(h, { name: '가상딸', sex: '', birth: '1990-05-01', rel: '딸' }), B = mk(h, { name: '가상아', sex: '남', birth: '1992-01-01', rel: '아들' }),
        C = mk(h, { name: '가상씨', sex: '남', birth: '1995-03-01', rel: '아들' }), D = mk(h, { name: '가상디', sex: '여', birth: '1995-11-01', rel: '딸' }),
        E = mk(h, { name: '가상이', sex: '', birth: '1988-01-01', rel: '자녀' });
  reindex();
  const t = (me, x) => (kinOf(me.id).find(k => k.p.id === x.id) || {}).term;
  const own = ownTerms(B), out = { B_A: t(B, A), A_B: t(A, B), D_C: t(D, C), C_D: t(C, D), B_E: t(B, E), A_E: t(A, E), E_A: t(E, A), ownA: own.get(A.id) };
  DB.people = DB.people.filter(p => p.hid !== h.id); DB.houses = DB.houses.filter(x => x !== h); reindex();
  return out;
}""")
    ok('형제자매 호칭: 성별 칸이 비어도 관계(딸 · 아들)로 누나 · 남동생 · 오빠 · 언니 — 같은 해는 생년월일로 위아래, 성별을 끝내 모르면 "손위 형제자매"가 아니라 될 수 있는 호칭을 함께(형 · 누나) · 카드 가족사항도 같다', sib == {'B_A': '누나', 'A_B': '남동생', 'D_C': '오빠', 'C_D': '여동생', 'B_E': '형 · 누나', 'A_E': '오빠 · 언니', 'E_A': '여동생', 'ownA': '누나'}, sib)

    page.set_viewport_size({'width': 1440, 'height': 900})
    sw = ev("""async () => {
      const w = ms => new Promise(r => setTimeout(r, ms)), R = {}, g = () => document.querySelector('.kform').getBoundingClientRect(), pos = el => { const r = el.getBoundingClientRect(), f = g(); return [Math.round(r.left - f.left), Math.round(r.right - f.left)]; };
      const kid = DB.people.find(p => p.dept === '초등부' && p.school), adult = DB.people.find(p => p.dept === '장년부' && p.rel === '세대주' && !p.school && famOf(p.hid).some(q => q.dept === '초등부' && q.school && !q.job));
      openHouse(kid.hid, kid.id); await w(150);
      const ws = [...document.querySelectorAll('.kform > .kwx > *')], sx = document.querySelector('.kform [data-b$="|sex"]').closest('.kv'), nmL = document.querySelector('.kform > .kl'), wd = el => Math.round(el.getBoundingClientRect().width);
      R.kid = [ws.map(x => x.classList.contains('kl') ? x.textContent : '').join('|'), String(pos(ws[0])) === String(pos(nmL)), Math.abs(wd(ws[1]) - wd(ws[3])) <= 1 && wd(ws[1]) > 100, pos(ws[3])[1] === pos(sx)[1], ws[1].querySelector('input').value === kid.school];
      openHouse(adult.hid, adult.id); await w(150);
      R.adult = document.querySelectorAll('.kform > .kw').length;
      R.fam = [...document.querySelectorAll('.fam tbody tr[data-mid]')].some(tr => { const p = IDX.person.get(tr.dataset.mid); return p.dept === '초등부' && tr.querySelector('[data-b$="|school"]').value === p.school; });   /* 학교만 적힌 자녀 줄은 학교 칸으로 묶인다(17차 발견 509) */
      document.querySelector('[data-act="edit"]').click(); await w(150);
      const j = document.querySelector('.kform .kw [data-b$="|job"]'); j.value = '가상회사'; j.dispatchEvent(new Event('input', { bubbles: true }));
      const set = v => { const d = document.querySelector(`.card [data-b="p|${adult.id}|dept"]`); d.value = v; d.dispatchEvent(new Event('input', { bubbles: true })); d.dispatchEvent(new Event('change', { bubbles: true })); };
      set('청년부'); await w(60); R.youth = [document.querySelectorAll('.kform > .kw').length, document.querySelector('.kform .kw [data-b$="|job"]').value];
      set('장년부'); await w(60); R.back = [document.querySelectorAll('.kform > .kw').length, document.querySelector('.kform .kw [data-b$="|job"]').value];
      S.dirty = false; ACT.cancel ? ACT.cancel() : null; await w(100);
      const k2 = DB.people.find(p => p.dept === '중고등부' && p.school); R.print = /<th>학교<\/th><td colspan="3" class="l kwp"><div class="kwp-g"><span>[^<]+<\/span><b>직장<\/b><span>/.test(String(cardPrintHTML(k2.hid, k2.id, false, false)));   /* 인쇄도 두 값 칸의 너비가 같다(17차 발견 493) */
      const a = DB.people.find(p => p.dept === '초등부' && p.school && p !== kid), ys = DB.people.filter(p => p.dept === '청년부' && !p.school), y = ys[0], y2 = ys[1], y2j = y2.job, sa = a.school;
      a.job = a.school; a.school = ''; y.job = '가상대'; y2.job = '가상회사'; reindex();
      R.cands = schoolMoves().filter(p => [a, y, y2].includes(p)).length;
      await ACT['d-tidy-school'](); await w(100); R.moved = [a.school === sa, a.job, y.school, y.job, y2.job, y2.school]; y2.job = y2j;
      return R; }""")
    ok('교육부 카드는 학교 · 직장 두 칸(두 칸의 너비가 같다 — 2026-12-20 교역자 · 줄의 오른쪽 끝은 성별 칸과 같다) · 장년부는 직장 한 칸 · 부모 카드의 가족사항 직업 칸에는 자녀의 학교 · 고치다 소속을 바꾸면 칸이 바뀌고 적은 것은 그대로 · 인쇄도 · 다듬기에서 직장 칸의 학교를 학교 칸으로(청년부는 학교 이름일 때만)', sw == {'kid': ['학교||직장|', True, True, True, True], 'adult': 2, 'fam': True, 'youth': [1, '가상회사'], 'back': [2, '가상회사'], 'print': True, 'cands': 2, 'moved': [True, '', '가상대', '', '가상회사', '']}, sw)

    # ── 가정 합치기 · 지우기(명단 → 가정별), 명단 표의 칸 자리, 처음 화면, 창 색 ──
    page.set_viewport_size({'width': 1440, 'height': 900})
    hj = ev("""async () => {
  const w = ms => new Promise(r => setTimeout(r, ms)), R = {};
  const mk = (h, o) => { const p = Object.assign(P0(), { id: uid(), hid: h.id, dept: '장년부', status: '재적' }, o); DB.people.push(p); return p; };
  const H = a => { const h = newHouse({ address: a }); DB.houses.push(h); return h; };
  const make = () => { const k = H('가상시 합동 1'), o = H('가상시 합동 2'), x = H('');
    const A = mk(k, { name: '합가갑', sex: '남', birth: '1950-01-01', rel: '세대주' }), A2 = mk(k, { name: '합가을', sex: '여', birth: '1952-01-01', rel: '배우자' });
    const B = mk(o, { name: '합가병', sex: '남', birth: '1980-01-01', rel: '세대주' }), C = mk(o, { name: '합가정', sex: '여', birth: '1982-01-01', rel: '배우자' }), D = mk(o, { name: '합가무', sex: '남', birth: '2010-01-01', rel: '아들' }), E = mk(o, { name: '합가기', sex: '', birth: '2012-01-01', rel: '딸' });
    const F = mk(x, { name: '합가경', sex: '여', birth: '1985-01-01', rel: '딸' });
    DB.visits.push({ id: uid(), hid: o.id, date: '2026-11-01', by: '가상', bible: '', hymn: '', note: '가상 심방', pray: '' });
    reindex(); return { k, o, x, A, A2, B, C, D, E, F }; };
  const rels = t => [t.A, t.A2, t.B, t.C, t.D, t.E, t.F].map(p => p.rel || '-').join(','), t = (me, x) => ((kinOf(me.id).find(q => q.p.id === x.id) || {}).term || '').replace(/\(.*\)/, '');
  const wipe = tt => { const ids = new Set([tt.k.id, tt.o.id, tt.x.id]); DB.people = DB.people.filter(p => !ids.has(p.hid)); DB.houses = DB.houses.filter(h => !ids.has(h.id)); DB.visits = DB.visits.filter(v => !ids.has(v.hid)); reindex(); };
  for (const via of ['kid', 'sp', 'par', 'sib', '']) {
    const tt = make(); R['pairs_' + via] = joinPairs(tt.k.id, [tt.o.id, tt.x.id]).map(x => x.B.name + '>' + x.A.name).join();
    await joinHouses(tt.k.id, [tt.o.id, tt.x.id], { [tt.o.id]: via });
    R[via || 'none'] = [rels(tt), famOf(tt.k.id).length, (IDX.vis.get(tt.k.id) || []).length, !!IDX.house.get(tt.o.id), tt.D.pa === tt.B.id, tt.E.pa === tt.B.id, (tt.C.links || []).join(), t(tt.D, tt.A), t(tt.A, tt.C), t(tt.D, tt.B), t(tt.B, tt.A)];
    wipe(tt);
  }
  /* 남길 가정에 세대주가 없으면 처음 오는 세대주가 남는다 */
  { const tt = make(); R.headless = joinPairs(tt.x.id, [tt.o.id, tt.k.id]).map(x => x.B.name + '>' + x.A.name).join(); await joinHouses(tt.x.id, [tt.o.id, tt.k.id], { [tt.k.id]: 'par' }); R.headless2 = rels(tt) + '|' + houseName(tt.x.id) + '|' + (IDX.house.get(tt.x.id).address); wipe(tt); }
  /* 지우기: 부모 카드로 가리키던 선을 푼다 */
  { const tt = make(); tt.F.pa = tt.A.id; tt.F.paBy = ''; reindex(); const n0 = DB.people.length; await deleteHouses([tt.k.id, tt.o.id]); R.del = [n0 - DB.people.length, tt.F.pa, !!IDX.house.get(tt.k.id), DB.visits.some(v => v.hid === tt.o.id)]; wipe(tt); }
  return R;
}""")
    ok('가정 합치기 — 옮겨 오는 세대주가 남는 세대주의 아들이면: 아들 · 며느리(누구의 배우자인지 표시) · 손자 · 손녀(아버지 카드로 이음), 가족 · 심방이 옮겨 오고 옛 가정은 없어진다', hj['kid'][0] == '세대주,배우자,아들,며느리,손자,손녀,딸' and hj['kid'][1:6] == [7, 1, False, True, True] and hj['kid'][6].startswith('s~') and hj['kid'][7:] == ['할아버지', '며느리', '아버지', '아버지'], hj['kid'])
    ok('… 두 분에게 이미 배우자가 있으면 배우자로 합치지 않고 관계 칸을 비운다(19차 발견 600) · 부모이면 부 · 모 · 형제 · 자매 · 형제자매이면 그 자녀는 조카(부모 카드로 남김) · 모르면 관계 칸을 비우고 부모 카드만 남긴다', hj['sp'][0] == '세대주,배우자,-,-,-,-,딸' and hj['par'][0] == '세대주,배우자,부,모,형제,자매,딸' and hj['par'][7:] == ['형', '어머니', '아버지', '아들'] and hj['sib'][0] == '세대주,배우자,형제,-,조카,조카,딸' and hj['sib'][7] == '삼촌' and hj['none'][0] == '세대주,배우자,-,-,-,-,딸' and hj['none'][4:6] == [True, True] and hj['none'][9] == '아버지', (hj['sp'], hj['par'], hj['sib'], hj['none']))
    ok('… 남길 가정에 세대주가 없으면 처음 오는 세대주가 세대주로 남고(주소도 채움), 그다음 세대주부터 관계를 묻는다 · 가정을 지우면 그분을 가리키던 부모 카드도 풀린다', hj['headless'] == '합가갑>합가병' and hj['headless2'] == '부,모,세대주,배우자,아들,딸,딸|합가병|가상시 합동 2' and hj['del'] == [6, '', False, False], (hj['headless'], hj['headless2'], hj['del']))
    hu = ev("""async () => {
  const w = ms => new Promise(r => setTimeout(r, ms)), R = {}, q = s => document.querySelector(s), qa = s => [...document.querySelectorAll(s)];
  const mk = (h, o) => { const p = Object.assign(P0(), { id: uid(), hid: h.id, dept: '장년부', status: '재적' }, o); DB.people.push(p); return p; };
  const H = a => { const h = newHouse({ address: a }); DB.houses.push(h); return h; };
  const k = H('가상시 합동 1'), o = H('가상시 합동 2'), x = H('가상시 합동 3');
  const A = mk(k, { name: '합가갑', sex: '남', birth: '1950-01-01', rel: '세대주' }), B = mk(o, { name: '합가병', sex: '남', birth: '1980-01-01', rel: '세대주', pa: A.id }), C = mk(o, { name: '합가정', sex: '여', birth: '1982-01-01', rel: '배우자' }), D = mk(o, { name: '합가무', sex: '남', birth: '2010-01-01', rel: '아들', dept: '중고등부' });
  const F = mk(x, { name: '합가경', sex: '여', birth: '1952-01-01', rel: '배우자' });
  reindex(); const nH = DB.houses.length, nP = DB.people.length;
  S.view = 'roster'; S.r = null; render(); await w(80);
  q('[data-act="r-preset"][data-k="house"]').click(); await w(80);
  R.rows = [qa('#r-table tbody tr').length === DB.houses.length, q('#r-foot').textContent, qa('#r-table thead th').map(t => t.textContent.trim()).join('|')];
  q('#r-filters [data-f="q"]').value = '합가'; q('#r-filters [data-f="q"]').dispatchEvent(new Event('input', { bubbles: true })); await w(60);
  R.found = qa('#r-table tbody tr').map(tr => tr.children[1].textContent + '/' + tr.children[3].textContent + '/' + tr.children[4].textContent);
  const pick = n => { const c = qa('#r-table tbody [data-pick]')[n]; c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); };
  pick(0); await w(30); R.bulk1 = [q('#r-bulk').textContent.replace(/\s+/g, ' ').trim(), q('[data-act="r-hjoin"]').disabled];
  const bb1 = q('#r-bulk').getBoundingClientRect();
  pick(1); pick(2); await w(30); const bb3 = q('#r-bulk').getBoundingClientRect(); R.bulk3 = [q('#r-bulk b').textContent, q('[data-act="r-hjoin"]').disabled, Math.round(bb1.top) === Math.round(bb3.top) && Math.round(bb1.height) === Math.round(bb3.height), Math.round(q('[data-act="r-hjoin"]').getBoundingClientRect().left)];
  q('[data-act="r-hjoin"]').click(); await w(60);
  R.ask1 = [q('#modal h2').textContent, qa('#modal [data-mv]').map(b => b.textContent)];
  qa('#modal [data-mv]').find(b => b.textContent.startsWith('합가갑')).click(); await w(60);
  R.ask2 = [q('#modal h2').textContent, q('#modal .modal-body p').textContent, qa('#modal .hj-list li').map(li => li.textContent), qa('#modal [data-via]').map(s => s.closest('label').textContent.replace(/\s+/g, ' ').slice(0, 40) + '=' + s.value)];
  { const m = q('#modal .modal').getBoundingClientRect(); R.inside = qa('#modal .modal *').every(e => { const r = e.getBoundingClientRect(); return r.width === 0 || (r.left >= m.left - 1 && r.right <= m.right + 1); }); }
  qa('#modal [data-mv]')[0].click(); await w(200);
  R.after = [DB.houses.length - nH, DB.people.length - nP, famOf(k.id).map(p => p.name + ':' + (p.rel || '-')).join(' '), D.pa === B.id, q('#toast').textContent, q('#r-bulk').hidden, qa('#r-table tbody tr').length];
  /* 지우기 */
  pick(0); await w(30); q('[data-act="r-hdel"]').click(); await w(60);
  R.del1 = [q('#modal h2').textContent, q('#modal .modal-body').textContent.replace(/\s+/g, ' '), qa('#modal [data-mv]').map(b => b.textContent + ':' + b.className.replace('btn ', ''))];
  qa('#modal [data-mv]')[0].click(); await w(200);
  R.del2 = [DB.houses.length - nH, DB.people.length - nP, q('#toast').textContent, qa('#r-table tbody tr').length];
  /* 모든 가정을 고르면 받지 않는다 */
  q('#r-filters [data-f="q"]').value = ''; q('#r-filters [data-f="q"]').dispatchEvent(new Event('input', { bubbles: true })); await w(60);
  q('#r-all').checked = true; q('#r-all').dispatchEvent(new Event('change', { bubbles: true })); await w(60); q('[data-act="r-hdel"]').click(); await w(60);
  R.all = [q('#modal').hidden, q('#toast').textContent, DB.houses.length - nH];
  q('[data-act="r-hjoin"]').click(); await w(60); R.cap = [q('#modal').hidden, q('#toast').textContent];
  return R;
}""")
    ok('명단 → 가정별: 한 줄이 한 가정(세대주 · 가족 수 · 가족 · 주소) · 가족 이름으로도 찾는다', hu['rows'][0] and '가정' in hu['rows'][1] and hu['rows'][2] == '|세대주|생년월일|가족 수|가족|주소|전화(집)' and hu['found'] == ['합가갑/1/', '합가경/1/', '합가병/3/합가정(배우자) · 합가무(아들)'], (hu['rows'], hu['found']))
    ok('… 한 가정만 고르면 합치기 단추는 꺼진 채 그 자리에 · 더 골라도 줄의 자리와 높이가 같다', hu['bulk1'][1] is True and '1가정 고름' in hu['bulk1'][0] and hu['bulk3'][:3] == ['3가정 고름', False, True], (hu['bulk1'], hu['bulk3']))
    ok('… 합치기: 남길 가정을 고르고 → 옮겨 오는 가정 · 세대주끼리의 관계(부모 카드로 이어 둔 사이는 미리 골라 둠)를 보고 → 합친다. 창 안의 것은 창 밖으로 나가지 않는다', hu['ask1'][0] == '어느 가정으로 합칠까요?' and len(hu['ask1'][1]) == 4 and hu['ask2'][0] == '이렇게 합칩니다' and '2가정 4명' in hu['ask2'][1] and hu['ask2'][3][0].endswith('=kid') and hu['inside'] and hu['after'][:4] == [-2, 0, '합가갑:세대주 합가경:배우자 합가병:아들 합가정:며느리 합가무:손자', True] and '합쳤습니다' in hu['after'][4] and hu['after'][5:] == [True, 1], (hu['ask1'], hu['ask2'], hu['after']))
    ok('… 지우기: 몇 가정 · 몇 명인지 보이고 단추에도 수를 적는다 · 모든 가정을 고르면 받지 않는다(자료 → 모두 지우기) · 합치기는 한 번에 여섯 가정까지', '1가정을 지울까요' in hu['del1'][0] and '사람 5명(재적 5명)' in hu['del1'][1] and hu['del1'][2][0] == '1가정 지우기:danger' and hu['del2'][:2] == [-3, -5] and hu['all'][0] is True and '모두 지우기' in hu['all'][1] and hu['all'][2] == -3 and '여섯 가정' in hu['cap'][1], (hu['del1'], hu['del2'], hu['all'], hu['cap']))
    rw = ev("""async () => { const w = ms => new Promise(r => setTimeout(r, ms)), R = {};
      S.view = 'roster'; S.r = null; render(); await w(80);
      const heads = () => { const t = document.querySelector('#r-table').getBoundingClientRect(); return [...document.querySelectorAll('#r-table thead th')].map(th => Math.round((th.getBoundingClientRect().left - t.left) * 10) / 10).join(','); };
      const full = heads(); S.r.f.q = '없는이름없는이름'; drawRoster(); await w(40); R.empty = heads() === full && document.querySelectorAll('#r-table tbody tr').length === 0;
      S.r.f.q = '김'; drawRoster(); await w(40); R.some = heads() === full; S.r.f.q = ''; drawRoster(); await w(40);
      R.clip = [...document.querySelectorAll('#r-table tbody td:not(.ck)')].filter(td => td.scrollWidth > td.clientWidth + 1).length; R.over = document.querySelector('.sheet').scrollWidth > document.querySelector('.sheet').clientWidth;
      return R; }""")
    ok('명단 표의 칸 자리는 사람이 있든 없든 같다(칸 너비는 내용이 아니라 정해 둔 비율) — 기본 명단에서 잘리는 칸 · 가로 넘침 없음', rw == {'empty': True, 'some': True, 'clip': 0, 'over': False}, rw)
    hm = ev("""async () => { const w = ms => new Promise(r => setTimeout(r, ms)), R = {}, keep = JSON.stringify([DB.people, DB.houses, DB.visits]);
      const geo = () => { const r = s => { const e = document.querySelector(s).getBoundingClientRect(); return [Math.round(e.top), Math.round(e.height)]; }; return JSON.stringify([r('.empty-card'), r('#home-cal')[0]]); };
      const tint = () => document.querySelector('meta[name="theme-color"]').content;
      setSide('a'); Object.assign(S, { view: 'card', hid: null, mid: null, q: '', fDept: '' }); render(); await w(300); const g0 = geo(); R.a = [tint(), !!document.querySelector('.empty-card .nums b')];
      DB.people = DB.people.filter(q => sideOf(q) === 'a'); reindex(); DB.houses = DB.houses.filter(h => famOf(h.id).length); reindex();
      setSide('e'); render(); await w(300); R.e = [tint(), geo() === g0, document.querySelector('.empty-card p').textContent.includes('아직 교육부 카드가 없습니다'), document.querySelectorAll('.empty-card .nums.acts button').length, document.querySelector('#list-body').textContent.trim()];
      setSide('a'); render(); await w(300); R.back = [tint(), geo() === g0, document.querySelector('.empty-card p').textContent.includes('왼쪽에서 고르면')];
      [DB.people, DB.houses, DB.visits] = JSON.parse(keep); reindex(); render(); return R; }""")
    ok('처음 화면: 카드가 없는 쪽도 카드가 있을 때와 같은 배치(달력이 같은 자리) · 없는지는 쪽마다 따진다 — 장년부에 카드가 있어도 교육부(0명)는 "아직 교육부 카드가 없습니다" · 창 색(theme-color)은 장년부 초록, 교육부 주황', hm == {'a': ['#2f6f3a', True], 'e': ['#a8521a', True, True, 2, '아직 교육부 카드가 없습니다.'], 'back': ['#2f6f3a', True, True]}, hm)

    col = ev("""async () => { const w = ms => new Promise(r => setTimeout(r, ms)), c = q => getComputedStyle(document.querySelector(q));
      const snap = () => [c('.brand b').color, c('#side button.on').backgroundColor, c('#side button:not(.on)').color, getComputedStyle(document.body).getPropertyValue('--accent').trim()];
      setSide('a'); render(); await w(40); const a = snap(); setSide('e'); render(); await w(40); const e = snap(); setSide('a'); render(); return { a, e }; }""")
    ok('위쪽의 교회 이름과 [장년부 | 교육부] 두 단추는 모두 지금 보는 쪽의 색이다 — 한 화면에 초록과 주황을 함께 두지 않는다(고른 쪽은 그 색 바탕, 다른 쪽은 그 색 글자)', col == {'a': ['rgb(47, 111, 58)'] * 3 + ['#2f6f3a'], 'e': ['rgb(168, 82, 26)'] * 3 + ['#a8521a']}, col)

    section('체험 자료 되돌리기')
    page.click('#demo-reset')
    modal('처음으로')
    ok('처음으로 되돌리기', toast('처음으로 되돌렸습니다') and counts() == c0, counts())

    section('장년부 쪽에는 출석부 · 목장 보고서가 없다 (2026-12-19 저녁 교역자: "장년부에서 출석부와 목장보고서 항목은 지웁니다(서버에는 둡니다). 교육부는 둡니다.")')
    VIS = "$$('.tab').filter(b => !b.hidden && getComputedStyle(b).visibility !== 'hidden').map(b => b.textContent.trim())"
    POS = "JSON.stringify($$('.tab').filter(b => !b.hidden).map(b => [b.dataset.view, Math.round(b.getBoundingClientRect().left), Math.round(b.getBoundingClientRect().width)]))"
    def go_side(sd):
        if ev('S.side') != sd:
            page.click('#side [data-side="%s"]' % sd)
        page.wait_for_function("s => S.side === s", arg=sd)
    go_side('a')
    ta, pa = ev(VIS), ev(POS)
    go_side('e')
    te, pe = ev(VIS), ev(POS)
    page.set_viewport_size({'width': 390, 'height': 800})
    me = ev(POS)
    go_side('a')
    ma, mv = ev(POS), ev(VIS)
    page.set_viewport_size({'width': 1440, 'height': 900})
    ok('탭의 차례(2026-12-19 밤 교역자: "명단, 출석부, 주일 보고서, 현황, 자료, 설정 순서가 실무자에게 직관적" · "자료 탭도 설정 안에"): 교육부 = 교적 카드 · 명단 · 출석부 · 보고서 · 현황 · 설정, 장년부 = 출석부 · 보고서 없이 네 개 — 자료 탭은 따로 없다(PC · 휴대폰)',
       ta == ['교적', '명단', '현황', '명부', '전도회', '불러오기', '정리', '백업', '설정'] and te == ['교적', '명단', '출석부', '보고서', '현황', '명부', '전도회', '불러오기', '정리', '백업', '설정'] and json.loads(pa)[:2] == json.loads(pe)[:2] and len(json.loads(me)) == 11 and len(json.loads(ma)) == 9 and mv == ta, [ta, te, pa, pe])
    go_side('e')
    page.click('.tab[data-view="att"]')
    page.wait_for_selector('#att-table tbody tr')
    go_side('a')
    v = ev("[S.view, $('.tab.on').dataset.view, $$('.tab').filter(b => !b.hidden && (b.dataset.view === 'att' || b.dataset.view === 'rep')).length, (S.view = 'rep', render(), S.view), (S.view = 'att', render(), S.view), !!$('#att-table')]")
    ok('교육부 출석부를 보다가 장년부로 가면 교적 카드로 — 장년부에서는 그 화면으로 가라고 해도 가지 않고, 출석부 · 보고서 탭은 없다', v == ['card', 'card', 0, 'card', 'card', False], v)
    seed = ev("[DB.att.some(d => d.dept === ADULT), DB.reports.some(r => r.kind === 'mok'), DB.people.some(p => /\\[목장 /.test(p.pray || '')), DB.att.length > 0, DB.reports.filter(r => r.kind === 'sun').length >= 5]")
    ok('체험 자료의 견본도 교육부 것만 — 장년부 출석 · 목장 보고서 · 카드의 "[목장 …]" 줄은 없다', seed == [False, False, False, True, True], seed)
    old = ev("""(() => { const p = DB.people.find(x => !isSchool(x) && x.status === '재적' && x.parish); DB.reports.push({ id: 'old-mok', kind: 'mok', mok: p.parish, date: addDays(today(), -3), time: '', place: '', leader: '', rows: [{ pid: p.id, n: p.name, a: 1, note: '', pray: '예전 기도제목' }], op: '', upBy: '', upAt: nowISO() }); p.pray = '[목장 26.12.16] 예전 기도제목\\n손으로 적은 줄'; LocalStore.push(); return p.id; })()""")
    page.reload()
    page.wait_for_selector('#app:not([hidden])')
    t1 = ev("i => [IDX.person.get(i).pray, DB.reports.some(r => r.id === 'old-mok')]", old)
    page.goto(BASE + '/?demo=1&books=all')
    page.wait_for_selector('#app:not([hidden])')
    t2 = ev("i => IDX.person.get(i).pray.split('\\n')", old)
    go_side('a')
    t3 = ev(VIS)
    ok('예전 판에서 목장 보고서를 써 본 브라우저: 장년부 쪽을 끈 동안에는 카드의 "[목장 …]" 줄만 거두고 손으로 적은 줄 · 보고서 자료는 둔다 — 코드는 남아 있어 주소에 books=all 을 붙이면 장년부 쪽 탭과 그 줄이 돌아온다',
       t1 == ['손으로 적은 줄', True] and len(t2) == 2 and t2[0].startswith('[목장 ') and t2[0].endswith('] 예전 기도제목') and t2[1] == '손으로 적은 줄' and t3 == ['교적', '명단', '출석부', '목장 보고서', '현황', '명부', '전도회', '불러오기', '정리', '백업', '설정'], [t1, t2, t3])
    ctx.close()

    # 아래 두 절은 장년부 쪽도 켠 체험판(?demo=1&books=all)에서 한다 — 꺼 둔 코드(장년부 출석부 · 목장 보고서 · 기도제목 ↔ 카드)가 썩지 않게
    ctx = new_ctx()
    page = ctx.new_page()
    watch(page)
    ev = page.evaluate
    page.goto(BASE + '/?demo=1&books=all')
    page.wait_for_selector('#app:not([hidden])')
    section('출석부 · 주일 보고서 · 목장 보고서 — 체험판 · 장년부 쪽도 켠 채 (2026-12-19 교역자: 목장(반)별 출석부, 카드의 목장과 연동, 목장 보고서 기도제목 ↔ 카드)')
    side = lambda sd: (page.click('#side [data-side="%s"]' % sd) if ev('S.side') != sd else None, page.wait_for_function("s => S.side === s", arg=sd))
    side('a')
    tabs = ev("$$('.tab').filter(b => !b.hidden && b.offsetParent).map(b => b.textContent.trim())")
    ok('장년부 쪽도 켜면 그쪽에도 출석부 · 보고서 탭이 있다(장년부 쪽은 목장 보고서)', tabs == ['교적', '명단', '출석부', '목장 보고서', '현황'], tabs)
    ok('체험 자료에 최근 여덟 주의 출석과 보고서 견본이 들어 있다', ev("DB.att.length === 8 * (DB.lists.depts.filter(d => bkPeople(d).length).length) && DB.reports.filter(r => r.kind === 'sun').length >= 5 && DB.reports.filter(r => r.kind === 'mok').length >= 3"), ev("[DB.att.length, DB.reports.length]"))
    page.click('.tab[data-view="att"]')
    page.wait_for_selector('#att-table tbody tr')
    GRP = "$$('#att-table tr.grp').map(t => t.querySelector('th').textContent.trim())"
    want = ev("(() => { const ps = DB.people.filter(p => p.status === '재적' && !isSchool(p)); return [...new Set(ps.map(p => p.parish))].sort(ko).map(g => `${g} ${ps.filter(p => p.parish === g).length}명`); })()")
    ok('장년부 출석부는 목장별로 묶인다 — 묶음과 사람 수가 교적 카드의 목장 칸과 같다', ev(GRP) == want and len(want) >= 3 and ev("$('#main h1').textContent") == '예배 출석부', ev(GRP))
    A = ev("(() => { const M = attModel(), p = M.rows[0].ps[0].p; return { id: p.id, hid: p.hid, name: p.name, from: M.rows[0].g, to: M.rows[1].g, date: M.suns.filter(s => s <= M.td).pop() }; })()")
    cell = '#att-table [data-act="b-att"][data-pid="%s"][data-date="%s"]' % (A['id'], A['date'])
    v0, t0 = page.inner_text(cell), page.inner_text('#att-table .att-card.sum tfoot')
    page.click(cell)
    v1 = page.inner_text(cell)
    ok('칸을 누르면 출석(○) ↔ 결석(×)이 바뀌고, 합계가 따라 바뀌고, 바로 저장된다 · 초점은 그 칸에 남는다',
       {v0, v1} == {'○', '×'} and page.inner_text('#att-table .att-card.sum tfoot') != t0 and ev("([id, d, v]) => JSON.parse(localStorage.getItem(LocalStore.KEY)).att.find(x => x.id === '장년부|' + d).m[id] === (v === '○' ? 1 : 0)", [A['id'], A['date'], v1]) and ev("s => document.activeElement === document.querySelector(s)", cell), [v0, v1])
    grp_of = "id => $(`#att-table [data-act=\"b-att\"][data-pid=\"${id}\"]`).closest('.att-card').querySelector('tr.grp th').textContent.trim()"
    g0 = ev(grp_of, A['id'])
    page.click('#att-table button.lk >> nth=0')
    page.wait_for_selector('#pane-card .card')
    page.click('#pane-card [data-act="edit"]')
    page.wait_for_selector('.card.edit')
    setv('#pane-card [data-b="p|%s|parish"]' % A['id'], A['to'])
    save()
    page.click('.tab[data-view="att"]')
    page.wait_for_selector('#att-table tbody tr')
    g1 = ev(grp_of, A['id'])
    ok('출석부의 이름을 누르면 그 카드가 열리고, 카드에서 목장을 바꾸면 출석부에서도 그 목장 묶음으로 옮겨 간다(적어 둔 출석은 그대로)', g0.startswith(A['from']) and g1.startswith(A['to']) and page.inner_text(cell) == v1, [g0, g1])
    nb = ev("async id => { const p = IDX.person.get(id), m = mateOf(p); [p, m].forEach(q => { if (q) { q.parish = ''; q.group = ''; } }); await commit(); drawAtt(); return m && bkPeople('장년부').includes(m) ? 2 : 1; }", A['id'])   # 부부는 같은 목장이라 함께 비운다
    ok('목장 칸이 빈 분은 맨 끝의 "목장 없음" 묶음에 — 위쪽 묶음 고르기에도 생긴다', ev(GRP)[-1] == f'목장 없음 {nb}명' and ev("$$('#att-grps .att-tab').pop().textContent.trim()") == f'목장 없음 {nb}', ev(GRP)[-1])
    page.click('#att-grps .att-tab >> nth=1')
    one = ev("[$$('#att-table tr.grp').length, $$('#att-table tbody tr').length, attModel().rows[0].ps.length]")
    page.click('#att-grps .att-tab >> nth=0')
    ok('목장 하나만 골라 볼 수 있다', one[0] == 1 and one[1] == one[2], one)
    page.click('#att-grps .att-tab >> nth=1'); r = ev("(() => { const t = $('#att-grps .on').getBoundingClientRect(), p = $('.att-pane').getBoundingClientRect(); return [Math.abs(t.bottom - p.top) <= 1.5, $$('#att-table .att-card.sum').length, document.activeElement === $('#att-grps .on')]; })()"); page.click('#att-grps .att-tab >> nth=0'); r += [page.locator('#att-table .att-card.sum').count()]
    ok('고른 탭은 아래 표와 붙어 있고, 하나만 보면 "전체" 표는 빠진다', r == [True, 0, True, 1], r)
    ev("async d => { DB.att = DB.att.filter(x => x.id !== '장년부|' + d); await commit(); drawAtt(); }", A['date'])
    blank = ev("d => $$(`#att-table [data-act=\"b-att\"][data-date=\"${d}\"]`).every(b => b.textContent === '')", A['date'])
    page.click('#att-table [data-act="b-fill"][data-date="%s"]' % A['date']); page.click('#pop-menu button >> nth=0')
    fill1 = toast('출석으로 적었습니다') and ev("d => $$(`#att-table [data-act=\"b-att\"][data-date=\"${d}\"]`).every(b => b.textContent === '○')", A['date'])
    page.click(cell)
    page.click('#att-table [data-act="b-fill"][data-date="%s"]' % A['date']); page.click('#pop-menu button >> nth=0')
    ok('날짜를 누르면 아직 적지 않은 주를 모두 출석으로 적는다 — 이미 적은 칸은 건드리지 않는다', blank and fill1 and toast('이미 모두 적었습니다') and page.inner_text(cell) == '×')
    fillb = '#att-table [data-act="b-fill"][data-date="%s"]' % A['date']
    MK = "([id, d]) => { const x = JSON.parse(localStorage.getItem(LocalStore.KEY)).att.find(x => x.id === '장년부|' + d); return x ? (x.m[id] == null ? null : x.m[id]) : 'none'; }"
    NM = "d => { const x = attDoc('장년부', d); return x ? Object.keys(x.m).length : 0; }"
    seq = []
    for _ in range(3):
        page.click(cell)
        seq.append([page.inner_text(cell), ev(MK, [A['id'], A['date']]), ev("s => document.querySelector(s).getAttribute('aria-label').split(' ').pop()", cell)])
    ok('칸은 누를 때마다 ○ → × → 빈칸으로 돈다 — 잘못 적은 칸을 "아직 안 적음"으로 되돌릴 수 있다(16차 발견 429)', seq == [['', None, '적음'], ['○', 1, '출석'], ['×', 0, '결석']], seq)
    ev("async d => { DB.att = DB.att.filter(x => x.id !== '장년부|' + d); await commit(); drawAtt(); }", A['date'])
    page.click(fillb); page.click('#pop-menu button >> nth=0')
    page.wait_for_selector('#toast.act .toast-b')
    nfill = ev(NM, A['date'])
    page.click('#toast .toast-b')
    und = toast('다시 비웠습니다') and ev("d => !attDoc('장년부', d) && $$(`#att-table [data-act=\"b-att\"][data-date=\"${d}\"]`).every(b => b.textContent === '')", A['date']) and ev(MK, [A['id'], A['date']]) == 'none'
    page.click(cell)
    page.click(cell)   # 한 분만 먼저 × 로 적어 둔다
    page.click(fillb); page.click('#pop-menu button >> nth=0')
    page.wait_for_selector('#toast.act .toast-b')
    page.keyboard.press('Control+z')
    und2 = toast('다시 비웠습니다') and page.inner_text(cell) == '×' and ev(NM, A['date']) == 1
    page.click(fillb); page.click('#pop-menu button >> nth=0')
    page.wait_for_selector('#toast.act .toast-b')
    page.click(cell)   # 칸을 고치기 시작하면(× → 빈칸) 되돌리기는 거둔다
    und3 = ev("!$('#toast').classList.contains('act') && !$('#toast .toast-b')")
    page.keyboard.press('Control+z')
    ok('날짜 단추를 잘못 눌렀으면 알림의 "되돌리기"(또는 Ctrl+Z)로 방금 채운 칸만 다시 비운다 — 먼저 적어 둔 칸은 그대로이고, 다 비운 주는 "적지 않은 주"로 돌아간다 · 칸을 고치기 시작하면 되돌리기는 사라진다(16차 발견 429)',
       nfill > 1 and und and und2 and und3 and ev(NM, A['date']) == nfill - 1, [nfill, und, und2, und3, ev(NM, A['date'])])
    page.click(cell)
    cols = "JSON.stringify([$$('#att-table thead th').map(t => Math.round(t.getBoundingClientRect().left)), Math.round($('#att-table').getBoundingClientRect().width), Math.round($('#att-sheet').getBoundingClientRect().top)])"
    c0_ = ev(cols)
    page.click('[data-act="b-mon"][data-d="1"]')
    nxt = ev("[$('#att-ym').textContent, $$('#att-table [data-act=\"b-att\"]').length, $$('#att-table [data-act=\"b-fill\"]').length, $$('#att-table thead th').length === 10 + 9 * ($$('.att-card').length - 1)]")
    c1_ = ev(cols)
    page.click('[data-act="b-mon"][data-d="-1"]')
    page.click('[data-act="b-mon"][data-d="-1"]')
    c2_ = ev(cols)
    page.click('[data-act="b-mon"][data-d="0"]')
    ok('달을 넘겨도 칸의 자리 · 너비가 같다(주일이 네 번인 달도 다섯 칸) · 앞날은 누를 수 없다', c0_ == c1_ == c2_ and nxt[1] == 0 and nxt[2] == 0 and nxt[3] is True, nxt)
    page.evaluate('window.__printed = 0')
    ev("() => { ACT['b-att-print'](); }")
    page.wait_for_function('() => window.__printed === 1')
    t_att = ev("[document.title, `${attModel().y}-${pad(attModel().m)} 장년부 출석부`]")
    ok('출석부 인쇄: 가로 종이, 목장 묶음 그대로, 누르는 단추 없이 · PDF로 받을 때의 이름(창 제목)은 "연-월 소속 출석부"', ev("$$('#print .attp tr.grp').length") == len(ev(GRP)) and ev("$$('#print button').length") == 0 and 'landscape' in ev("$('#page-style').textContent") and t_att[0] == t_att[1], t_att)
    ev("window.dispatchEvent(new Event('afterprint'))")
    ok('인쇄가 끝나면 창 제목이 돌아온다', ev("document.title") == '중앙성서교회 교적부' and ev("$('#print').innerHTML") == '', ev("document.title"))
    with page.expect_download() as d:
        ev("() => { ACT['b-att-xlsx'](); }")
    ok('출석부를 엑셀로 받는다', d.value.suggested_filename.startswith('장년부 출석부 ') and d.value.suggested_filename.endswith('.xlsx'), d.value.suggested_filename)
    side('e')
    page.wait_for_selector('[data-bksel="dept"]')
    eg = ev("(() => { const d = $('[data-bksel=\"dept\"] .on').dataset.v, ps = DB.people.filter(p => p.status === '재적' && p.dept === d); return [...new Set(ps.map(p => p.group))].sort(ko).map(g => `${g} ${ps.filter(p => p.group === g).length}명`); })()")
    ok('교육부 출석부: 부서를 고르고, 그 부서의 반(목장)별로 묶인다 · 탭 이름은 주일 보고서', ev(GRP) == eg and ev("$$('[data-bksel=\"dept\"] button').map(o => o.textContent)") == ['영유치부', '초등부', '중고등부', '청년부'] and ev("$('.tab[data-view=\"rep\"]').textContent.trim()") == '보고서' and ev("$('#main h1').textContent") == '출석부', ev(GRP))

    # 주일 보고서(교육부)
    page.click('.tab[data-view="rep"]')
    page.wait_for_selector('.bsheet')
    ok('주일 보고서: 들어가면 그 부서의 이번 주 보고서가 종이 꼴로 열린다 · 왼쪽에 이번 주 부서별 현황', ev("$$('.bsheet').length") == 2 and ev("$$('#bk-main [data-bk]').length") == 0 and ev("$$('#bk-list .bk-sub .bk-row').map(b => b.textContent.trim())") == ['영유치부저장됨', '초등부아직 없음', '중고등부저장됨', '청년부저장됨'], ev("$$('#bk-list .bk-sub .bk-row').map(b => b.textContent.trim())"))
    BOX = "(() => { const m = $('#bk-main'), box = s => $$(s).map(e => { const b = e.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top + m.scrollTop), Math.round(b.width), Math.round(b.height)].join(','); }); return JSON.stringify([box('.bsheet'), box('.bsheet td, .bsheet th, .bsheet h3, .mop'), box('.bk-bar, .bk-hint')]); })()"
    b0 = ev(BOX)
    page.click('[data-act="b-rep-edit"]')
    page.wait_for_selector('#bk-main textarea.bf')
    b1 = ev(BOX)
    page.click('[data-act="b-rep-cancel"]')
    ok('주일 보고서: 보기 ↔ 고치기에서 종이 · 칸 · 제목 · 단추 줄의 자리와 크기가 같다', b0 == b1 and ev(BOX) == b0)
    page.click('#bk-list .bk-sub .bk-row:has-text("초등부")')
    LS = ev('lastSunday()')
    page.click('#bk-list [data-act="b-sun-open"][data-date="%s"]' % LS)
    page.wait_for_selector('#bk-main textarea.bf')
    auto = ev("""d => { const ps = bkPeople('초등부'), m = attDoc('초등부', d).m, here = ps.filter(p => m[p.id] === 1), t = $$('.bsheet')[0].querySelectorAll('.btwo table')[1], n = (r, c) => t.rows[r].cells[c].textContent.trim();
      const h = $$('.bsheet h3').find(x => x.textContent.includes('4. 반별')).nextElementSibling, last = h.rows[h.rows.length - 1];
      return [[n(2, 1), n(2, 2), n(2, 3), n(3, 1), n(3, 2), n(3, 3)].join(), [ps.filter(p => p.sex === '남').length, ps.filter(p => p.sex === '여').length, ps.length, here.filter(p => p.sex === '남').length, here.filter(p => p.sex === '여').length, here.length].join(), last.cells[1].textContent + '/' + last.cells[2].textContent, ps.length + '/' + here.length, h.rows.length - 2, bkGroups(ps).length]; }""", LS)
    ok('보고서가 없는 주를 고르면 바로 적을 수 있고, 출석 현황(재적 · 출석 남/여/계)과 반별 출석은 출석부에서 채워진다', auto[0] == auto[1] and auto[2] == auto[3] and auto[4] == auto[5], auto)
    page.fill('[data-bk="newc|0|n"]', '가상새친구')
    page.select_option('[data-bk="newc|0|k"]', '새친구')
    page.select_option('[data-bk="newc|0|s"]', '여')
    page.fill('[data-bk="g|0"]', '12000')
    page.fill('[data-bk="g|2"]', '5,000')
    ok('새친구 줄을 적으면 출석 현황의 새친구 수가, 헌금을 적으면 합계가 바로 바뀐다', ev("[$('[data-ax=\"f0\"]').textContent, $('[data-ax=\"f1\"]').textContent, $('[data-ax=\"f2\"]').textContent, $('[data-ax=\"gsum\"]').textContent]") == ['0', '1', '1', '17,000'])
    page.click('[data-act="b-row"][data-k="newc"][data-d="1"]')
    r2 = ev("[$$('[data-bk^=\"newc|\"][data-bk$=\"|n\"]').length, $('[data-bk=\"newc|0|n\"]').value]")
    page.click('[data-act="b-row"][data-k="newc"][data-d="-1"]')
    ok('줄을 더하고 뺄 수 있다(적어 둔 것은 그대로)', r2 == [2, '가상새친구'] and ev("$$('[data-bk^=\"newc|\"][data-bk$=\"|n\"]').length") == 1, r2)
    BU = "(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; })()"
    bu = ev(BU)
    LX = "(() => { const t = $$('.bsheet h3').find(x => x.textContent.includes('6. 장기결석자')).nextElementSibling; return [t.tBodies[0].rows.length, $$('[data-bk^=\"lngx|\"][data-bk$=\"|n\"]').length, !!t.nextElementSibling.querySelector('[data-act=\"b-row\"][data-k=\"lngx\"]')]; })()"
    lx0 = ev(LX)
    if lx0[1] == 0: page.click('[data-act="b-row"][data-k="lngx"][data-d="1"]')
    page.fill('[data-bk="lngx|0|n"]', '가상장결')
    page.fill('[data-bk="lngx|0|wk"]', '6주')
    page.click('[data-act="b-row"][data-k="lngx"][data-d="1"]')
    lx1 = ev(LX)
    page.click('[data-act="b-row"][data-k="lngx"][data-d="-1"]')
    page.click('[data-act="b-row"][data-k="lngx"][data-d="-1"]')
    lx2 = ev(LX)
    ok('6. 장기결석자: 출석부에서 채운 줄 아래에 손으로 더 적을 수 있다(+ 줄 / − 줄, 적힌 줄은 빼지 않는다) — 출석부를 쓰기 전부터 빠진 분을 적을 길(16차 발견 437)',
       lx0[2] and lx1[1] == 2 and lx1[0] == lx0[0] + (2 if lx0[1] == 0 else 1) and lx2[1] == 1 and toast('마지막 줄에 적힌 것이 있습니다') and page.input_value('[data-bk="lngx|0|n"]') == '가상장결', [lx0, lx1, lx2])
    page.fill('[data-bk="title"]', '가상 설교 제목')
    page.click('[data-act="b-sun-copy"]')
    ok('"지난주에서 가져오기"는 빈 칸만 채운다(적어 둔 칸은 그대로)', toast('빈 칸을 채웠습니다') and page.input_value('[data-bk="preacher"]') == '가상 교육전도사' and page.input_value('[data-bk="title"]') == '가상 설교 제목')
    page.click('.tab[data-view="att"]')
    page.wait_for_selector('#modal:not([hidden])')
    mt = modal_title()
    modal('계속 적기')
    ok('보고서를 적다가 다른 화면으로 가려 하면 먼저 묻는다', mt == '저장하지 않은 보고서가 있습니다' and ev("S.view === 'rep' && S.bk.sun.ed") and page.input_value('[data-bk="title"]') == '가상 설교 제목', mt)
    page.click('[data-act="b-rep-save"]')
    ok('저장하면 보기로 돌아가고, 왼쪽 목록이 "저장됨"으로 바뀌고, 이 브라우저에 남는다', toast('주일 보고서를 저장했습니다') and ev("$$('#bk-main [data-bk]').length") == 0 and '저장됨' in page.inner_text('#bk-list .bk-sub .bk-row:has-text("초등부")') and ev("d => JSON.parse(localStorage.getItem(LocalStore.KEY)).reports.some(r => r.kind === 'sun' && r.dept === '초등부' && r.date === d && r.title === '가상 설교 제목' && r.auto.a[2] >= 0)", LS))
    bu2 = ev(BU)
    bx0 = ev(BOX)
    page.click('[data-act="b-rep-edit"]')
    page.wait_for_selector('#bk-main textarea.bf')
    bx1 = ev(BOX)
    page.click('[data-act="b-rep-cancel"]')
    ok('보고서를 적다가 창을 닫거나 새로 고치려 하면 브라우저가 묻고, 저장한 뒤에는 묻지 않는다(16차 발견 430) · 손으로 적은 장기결석자 줄은 저장한 보고서에 그대로 보이고, 보기 ↔ 고치기의 자리 · 크기도 같다',
       bu is True and bu2 is False and '가상장결' in ev("$$('.bsheet h3').find(x => x.textContent.includes('6. 장기결석자')).nextElementSibling.textContent") and ev("d => sunFind('초등부', d).lngx.length === 1 && sunFind('초등부', d).id === 'sun|초등부|' + d", LS) and bx0 == bx1, [bu, bu2, bx0 == bx1])
    lng = ev("""async d => { const ps = bkPeople('초등부'), p = ps.find(x => attDoc('초등부', d).m[x.id] === 1); [0, 7, 14, 21].forEach(k => { attDoc('초등부', addDays(d, -k)).m[p.id] = 0; }); await commit(); renderRep();
      const t = $$('.bsheet')[0].querySelectorAll('.btwo table')[1]; return { name: p.name, hint: $('#bk-main .bk-hint').textContent, shown: +t.rows[3].cells[3].textContent, now: ps.filter(x => attDoc('초등부', d).m[x.id] === 1).length }; }""", LS)
    page.click('[data-act="b-rep-edit"]')
    page.wait_for_selector('#bk-main textarea.bf')
    LNG = "n => { const t = $$('.bsheet')[0].querySelectorAll('.btwo table')[1], h = $$('.bsheet h3').find(x => x.textContent.includes('6. 장기결석자')).nextElementSibling; return [+t.rows[3].cells[3].textContent, [...h.rows].some(r => r.cells[0].textContent.trim() === n && r.cells[2].textContent.trim() === '4주')]; }"
    lng1 = ev(LNG, lng['name'])
    page.click('[data-act="b-sun-redo"]')
    lng2 = ev(LNG, lng['name'])
    page.click('[data-act="b-rep-save"]')
    ok('낸 보고서의 숫자는 저절로 바뀌지 않는다 — 출석부가 바뀌었다고 알려 주고, 수정 → "새 숫자로 바꾸기"를 눌러야 지금 출석부로 다시 센다 · 네 주 이어 빠진 학생은 장기결석자 표에 나온다',
       '출석부가 바뀌었습니다' in lng['hint'] and '편성' not in lng['hint'] and lng['shown'] == lng['now'] + 1 and lng1 == [lng['shown'], False] and lng2 == [lng['now'], True] and toast('저장했습니다') and '바뀌었습니다' not in page.inner_text('#bk-main .bk-hint'), [lng, lng1, lng2])
    page.evaluate('window.__printed = 0')
    page.click('[data-act="b-rep-print"]')
    page.wait_for_function('() => window.__printed === 1')
    ok('주일 보고서 인쇄: 두 쪽, 적는 칸 · 단추 없이 · PDF 이름은 "2026 초등부 주일보고서(12.13)" 꼴(연도가 맨 앞)', ev("$$('#print .bsheet').length") == 2 and ev("$$('#print textarea, #print input, #print select, #print button').length") == 0 and 'portrait' in ev("$('#page-style').textContent") and ev("document.title") == '%s 초등부 주일보고서(%s.%s)' % (LS[:4], LS[5:7], LS[8:10]), ev("document.title"))
    ev("window.dispatchEvent(new Event('afterprint'))")
    page.click('[data-act="b-rep-edit"]')
    page.click('[data-act="b-rep-del"]')
    modal('지우기')
    ok('보고서를 지울 수 있다(묻고 나서) — 지우면 그 주일은 빈 안내와 쓰기 단추', toast('보고서를 지웠습니다') and ev("d => !sunFind('초등부', d)", LS) and ev("$$('.bsheet').length") == 0 and page.locator('.bk-none [data-act="b-sun-open"]').count() == 1 and '아직 없음' in page.inner_text('#bk-list .bk-sub .bk-row:has-text("초등부")'))

    # 목장 보고서(장년부)
    side('a')
    page.wait_for_selector('#bk-list [data-act="b-mok-pick"]')
    sd = ev("(() => { const r = mokReps('믿음 목장')[0], x = r.rows.find(q => q.a !== 0 && q.pray), p = IDX.person.get(x.pid); return [p.pray.split('\\n')[0], `[목장 ${ymdDot(r.date)}] ${x.pray}`]; })()")
    ok('목장 보고서: 왼쪽에 이번 주 목장별 제출 현황과 지난 보고서 · 견본 보고서의 기도제목이 카드에 들어 있다', ev("$$('#bk-list .bk-sub .bk-row').length") == ev("moksNow().length") and ev("$$('.bsheet.bmok').length") == 1 and sd[0] == sd[1], sd)
    b0 = ev(BOX)
    page.click('[data-act="b-rep-edit"]')
    page.wait_for_selector('#bk-main textarea.bf')
    b1 = ev(BOX)
    page.click('[data-act="b-rep-cancel"]')
    ok('목장 보고서: 보기 ↔ 고치기에서 종이 · 칸 · 제목 · 단추 줄의 자리와 크기가 같다', b0 == b1)
    page.click('#bk-list .bk-sub .bk-row:has-text("은혜 목장")')
    page.click('#bk-list [data-act="b-mok-new"]')
    page.wait_for_selector('#bk-main textarea.bf')
    M3 = ev("(() => { const mem = mokMembers('은혜 목장'), c = S.bk.mok; mem[0].pray = '손으로 적은 기도제목'; mem[1].pray = ''; mem[2].pray = ''; return { ok: c.d.rows.length === Math.max(10, mem.length) && mem.every((p, i) => c.d.rows[i].pid === p.id && c.d.rows[i].n === p.name), date: c.d.date === today(), ids: mem.slice(0, 3).map(p => p.id), tag: `[목장 ${ymdDot(today())}] ` }; })()")
    ok('새 목장 보고서: 그 목장의 재적 식구가 줄로 채워지고 날짜는 오늘', M3['ok'] and M3['date'], M3)
    page.fill('[data-bk="rows|0|pray"]', '부모님의 구원')
    page.fill('[data-bk="rows|1|pray"]', '새 직장 적응')
    page.click('[data-act="b-mok-att"][data-i="2"]')
    page.fill('[data-bk="rows|2|pray"]', '출장')
    page.fill('[data-bk="op"]', '첫 줄\n둘째 줄')
    page.click('[data-act="b-rep-save"]')
    pr = ev("ids => ids.map(i => IDX.person.get(i).pray)", M3['ids'])
    ok('저장하면 나온 분의 기도제목이 그분 카드의 기도제목 첫 줄에 "[목장 26.12.17] …"(연도를 함께)로 들어간다 — 손으로 적어 둔 줄은 그대로, 불참자의 결석 사유는 들어가지 않는다',
       toast('기도제목을 카드에 넣었습니다') and pr == [M3['tag'] + '부모님의 구원\n손으로 적은 기도제목', M3['tag'] + '새 직장 적응', ''] and ev("i => JSON.parse(localStorage.getItem(LocalStore.KEY)).people.find(p => p.id === i).pray", M3['ids'][1]) == pr[1], pr)
    ev("([h, i]) => openHouse(h, i)", [ev("i => IDX.person.get(i).hid", M3['ids'][1]), M3['ids'][1]])
    page.wait_for_selector('#pane-card .prayblk')
    ok('그 기도제목이 교적 카드의 기도제목 칸에 보인다', '새 직장 적응' in (page.input_value('#pane-card .prayblk textarea[data-b$="|pray"]') if page.locator('#pane-card .prayblk textarea[data-b$="|pray"]').count() else page.inner_text('#pane-card .prayblk')))
    page.click('.tab[data-view="rep"]')
    page.wait_for_selector('.bsheet.bmok')
    page.click('[data-act="b-rep-edit"]')
    page.fill('[data-bk="rows|1|pray"]', '새 직장 적응과 건강')
    page.fill('[data-bk="rows|0|pray"]', '')
    n_ = ev("S.bk.mok.d.rows.length")
    page.click('[data-act="b-row"][data-k="rows"][data-d="1"]')
    page.fill('[data-bk="rows|%d|n"]' % n_, '가상손님')
    page.fill('[data-bk="rows|%d|pray"]' % n_, '손님 기도제목')
    page.keyboard.press('Control+s')
    pr2 = ev("ids => ids.map(i => IDX.person.get(i).pray)", M3['ids'])
    ok('보고서를 고치면 카드의 그 줄이 바뀐다(줄이 쌓이지 않는다) · 기도제목을 비우면 그 줄만 사라진다 · 교적에 없는 손님은 보고서에만 남는다 · Ctrl+S로도 저장',
       toast('저장했습니다') and pr2 == ['손으로 적은 기도제목', M3['tag'] + '새 직장 적응과 건강', ''] and ev("repOf(S.bk.mok.id).rows.slice(-1)[0].n") == '가상손님' and not ev("DB.people.some(p => (p.pray || '').includes('손님 기도제목'))"), pr2)
    page.evaluate('window.__printed = 0')
    page.click('[data-act="b-rep-print"]')
    page.wait_for_function('() => window.__printed === 1')
    ok('목장 보고서 인쇄: 적는 칸 · 단추 없이', ev("$$('#print .bsheet.bmok').length") == 1 and ev("$$('#print textarea, #print input, #print button').length") == 0 and ev("document.title").startswith(ev("today().slice(0, 4)") + ' 은혜 목장 모임보고서('), ev("document.title"))
    ev("window.dispatchEvent(new Event('afterprint'))")
    page.click('[data-act="b-rep-edit"]')
    page.click('[data-act="b-rep-del"]')
    modal('지우기')
    ok('목장 보고서를 지우면 카드에 넣었던 그 줄도 사라진다(이전 보고서가 있으면 그 기도제목으로)', toast('보고서를 지웠습니다') and ev("ids => ids.map(i => IDX.person.get(i).pray)", M3['ids']) == ['손으로 적은 기도제목', '', ''])

    # 폭 · 예전 체험 자료 · 되돌리기
    wd = {}
    for w in (861, 1101, 1440):
        page.set_viewport_size({'width': w, 'height': 800})
        wd[w] = ev("[Math.round($('.tabs').getBoundingClientRect().right) < Math.round($('.top-right').getBoundingClientRect().left), document.documentElement.scrollWidth <= innerWidth]")
    page.set_viewport_size({'width': 390, 'height': 800})
    page.click('.tab[data-view="att"]')
    page.wait_for_selector('#att-table tbody tr')
    m390 = ev("[document.documentElement.scrollWidth <= innerWidth, new Set($$('.tabs .tab').filter(b => !b.hidden).map(b => Math.round(b.getBoundingClientRect().top))).size, $$('.tabs .tab').filter(b => !b.hidden).length, getComputedStyle($('#tab-rep-w')).display]")
    page.set_viewport_size({'width': 1440, 'height': 900})
    ok('탭이 일곱 개가 되어도 위쪽 줄이 넘치거나 오른쪽 이름과 겹치지 않는다(861 · 1101 · 1440) · 휴대폰에서는 아래 한 줄(보고서는 짧은 이름)', all(v == [True, True] for v in wd.values()) and m390 == [True, 1, 5, 'none'], [wd, m390])
    go_data()
    with page.expect_download() as d:
        page.click('[data-act="d-backup"]')
    bk_ = json.loads(pathlib.Path(d.value.path()).read_text(encoding='utf-8'))
    ok('체험판의 백업 파일에는 출석부 · 보고서도 들어간다', len(bk_['db'].get('att', [])) == ev('DB.att.length') > 0 and len(bk_['db'].get('reports', [])) == ev('DB.reports.length') > 0)
    ev("(() => { const d = JSON.parse(localStorage.getItem(LocalStore.KEY)); delete d.att; delete d.reports; delete d.books; d.people.forEach(p => { p.pray = ''; }); localStorage.setItem(LocalStore.KEY, JSON.stringify(d)); localStorage.removeItem(BOOKS_KEY); })()")
    page.reload()
    page.wait_for_selector('#app:not([hidden])')
    ok('예전에 열어 둔 체험 자료(출석부 · 보고서가 없던 것)에는 견본만 덧붙인다 — 사람 · 가정은 그대로', ev("DB.books === 1 && DB.att.length > 0 && DB.reports.length > 0") and counts()['p'] == c0['p'] and ev("DB.people.some(p => /^\\[목장 /.test(p.pray || ''))"))
    ev("(() => { const d = JSON.parse(localStorage.getItem(LocalStore.KEY)); d.att = []; d.reports = []; delete d.books; localStorage.setItem(LocalStore.KEY, JSON.stringify(d)); })()")
    page.reload()
    page.wait_for_selector('#app:not([hidden])')
    ok('체험판에서 자료를 비우거나 백업으로 바꾼 뒤에는 견본이 다시 끼어들지 않는다', ev("DB.att.length === 0 && DB.reports.length === 0"))
    ctx.close()

    section('해가 바뀔 때 — 출석부 · 보고서 (2026-12-19 교역자: 예전 HTML 양식에서 "연도가 불일치하는 오류"가 났다 — 웹이 그대로 받지 않게)')
    def at(when, vw=1440):   # 시계를 그 시각(서울)에 세워 두고 체험판을 연다
        c = browser.new_context(viewport={'width': vw, 'height': 900}, timezone_id='Asia/Seoul', accept_downloads=True)
        c.add_init_script('window.print = () => { window.__printed = (window.__printed || 0) + 1; };')
        c.add_init_script("try { if (!localStorage.getItem('cbcs-att-mode')) localStorage.setItem('cbcs-att-mode', 'month'); } catch (e) {}")
        c.route('**/fonts.googleapis.com/**', lambda r: r.fulfill(body='', content_type='text/css'))
        c.route('**/fonts.gstatic.com/**', lambda r: r.abort())
        pg = c.new_page()
        watch(pg)
        pg.clock.set_fixed_time(when)
        pg.goto(BASE + '/?demo=1&books=all')   # 장년부 쪽(목장 보고서)도 켠 채
        pg.wait_for_selector('#app:not([hidden])')
        return c, pg
    # 2027-01-01(금) 오전 8시 — 서울은 새해, 세계 표준시로는 아직 2026-12-31 23시
    ctx, page = at('2027-01-01T08:00:00+09:00')
    ev = page.evaluate
    ok('주차: 그해 첫 주일이 1주차 — 2026-12-27 = 2026년 52주차, 2027-01-03 = 2027년 1주차, 주일이 53번인 해(2028)는 53주차까지', ev("[weekText('2026-12-27'), weekText('2027-01-03'), weekText('2028-01-02'), weekText('2028-12-31'), weekNo('2023-01-01'), weekNo('2023-12-31')]") == ['2026년 52주차 (12/27 주일)', '2027년 1주차 (1/3 주일)', '2028년 1주차 (1/2 주일)', '2028년 53주차 (12/31 주일)', 1, 53])
    ok('1월 1일(금): 오늘은 2027-01-01, 이번 주일(보고할 주)은 2026-12-27', ev("[today(), lastSunday()]") == ['2027-01-01', '2026-12-27'])
    page.click('#side [data-side="e"]')
    page.click('.tab[data-view="rep"]')
    page.wait_for_selector('.bsheet')
    y0 = ev("[$('#bk-year').textContent, $$('#bk-grid .wk').length, $$('#bk-grid .wk:not(.fut)').pop().dataset.date, $$('#bk-list [data-act=\"b-sun-yr\"]').map(b => b.dataset.y + (b.disabled ? '-' : '+')).join()]")
    ok('1월 1일의 주일 보고서 목록은 아직 2026년(52주차까지) — 다음 해로는 넘어가지 못하고 지난해로는 갈 수 있다', y0 == ['영유치부 · 2026년', 52, '2026-12-27', '2025+,2027-'], y0)
    page.click('#bk-list .bk-sub .bk-row:has-text("초등부")')
    page.click('#bk-list [data-act="b-sun-open"][data-date="2026-12-27"]')
    page.wait_for_selector('#bk-main textarea.bf')
    page.fill('[data-bk="title"]', '가상 송년 설교')
    page.click('[data-act="b-rep-save"]')
    meta = ev("[...$$('.bsheet')[0].querySelectorAll('.bmeta td')].map(t => t.textContent.trim())")
    ok('1월 1일 아침에 12/27 보고서를 쓰면: 작성일 2027-01-01 · 주차 2026년 52주차 (12/27 주일) · 최종수정 27.1.1 08:00(연도를 함께 — 16차 발견 434) — 저장 시각이 하루 전(지난해 12/31)으로 보이지 않는다',
       toast('주일 보고서를 저장했습니다') and meta[0] == '2027-01-01' and meta[1] == '2026년 52주차 (12/27 주일)' and meta[3] == '27.1.1 08:00' and ev("sunFind('초등부', '2026-12-27').upAt").startswith('2026-12-31T23:00') and '2026년 52주차 (12/27 주일)' in page.inner_text('#bk-main .note'), meta)
    page.clock.set_fixed_time('2027-01-03T09:00:00+09:00')
    ev("renderRep()")
    yk = ev("[$('#bk-year').textContent, !!$('.bk-none'), $$('.bsheet').length, ($('.bk-none .btn') || {}).textContent]")
    page.clock.set_fixed_time('2027-01-01T08:00:00+09:00')
    ev("renderRep()")
    ok('창을 켜 둔 채 새해 첫 주일(1/3)이 되면 목록이 2027년으로 넘어간다(지난해에 머물지 않는다) · 그해 보고서가 아직 없으면 오른쪽은 지난해 보고서가 아니라 빈 안내와 "1/3 보고서 쓰기" — 왼쪽과 오른쪽의 해가 어긋나지 않는다(16차 발견 431)',
       yk == ['초등부 · 2027년', True, 0, '1/3 보고서 쓰기'] and ev("$('#bk-year').textContent") == '초등부 · 2026년' and page.locator('.bk-none').count() + page.locator('.bsheet').count() > 0, yk)
    ev("() => { const l = sunLast('초등부'); if (!document.querySelector('.bsheet')) return ACT['b-sun-open']({ dataset: { date: l.date } }); }"); page.wait_for_selector('.bsheet')
    one = ev("(() => { const hs = () => [...$$('.bsheet')[0].querySelectorAll('.bmeta tr')].map(t => Math.round(t.getBoundingClientRect().height)), a = hs(); $$('.bsheet')[0].style.letterSpacing = '4px'; const b = hs(); $$('.bsheet')[0].style.letterSpacing = ''; return [a, b]; })()")
    ok('작성일 · 주차 줄은 한 줄 높이 그대로 — 연도까지 적어도, 글자가 넓은 글꼴이어도(글자 사이를 벌려 흉내) 저절로 채워지는 첫 줄은 줄이 바뀌지 않는다', one[0] == [28, 28] and one[1][0] == 28, one)
    page.click('#side [data-side="a"]')
    page.wait_for_selector('.bsheet.bmok')
    page.click('#bk-list [data-act="b-mok-new"]')
    page.wait_for_selector('#bk-main textarea.bf')
    page.fill('[data-bk="rows|0|pray"]', '새해 기도제목')
    PID = ev("S.bk.mok.d.rows[0].pid")
    page.fill('[data-bk="date"]', '2027-01-02')
    page.click('[data-act="b-rep-save"]')
    fut = toast('오늘보다 뒤입니다') and ev("S.bk.mok.ed")
    page.fill('[data-bk="date"]', '2026-01-01')
    page.click('[data-act="b-rep-save"]')
    page.wait_for_selector('#modal:not([hidden])')
    old_t = modal_title()
    modal('취소')
    old = old_t == '날짜를 확인해 주세요' and ev("S.bk.mok.ed")
    page.fill('[data-bk="date"]', '2027-01-01')
    page.click('[data-act="b-rep-save"]')
    ok('목장 보고서 날짜: 앞날은 받지 않고, 연도를 잘못 골라 한 해 전 날짜가 되면 한 번 묻는다 · 새해 첫날의 보고서는 카드에 "[목장 27.1.1] …"(연도를 함께)',
       fut and old and toast('보고서를 저장했습니다') and ev("i => IDX.person.get(i).pray.split('\\n')[0]", PID) == '[목장 27.1.1] 새해 기도제목', [fut, old, ev("i => IDX.person.get(i).pray", PID)])
    page.click('#bk-list [data-act="b-mok-new"]')
    page.wait_for_selector('#bk-main textarea.bf')
    page.fill('[data-bk="date"]', '1926-12-19')
    page.click('[data-act="b-rep-save"]')
    y1926 = toast('연도(1926년)를 확인해 주세요') and ev("S.bk.mok.ed")
    page.fill('[data-bk="date"]', '')
    n_ = ev("S.bk.mok.d.rows.length")
    page.click('[data-act="b-row"][data-k="rows"][data-d="1"]')   # 날짜가 빈 채 다시 그린다
    und_ = 'undefined' not in page.inner_text('#bk-main .bk-bar')
    HID = "i => $(`[data-act=\"b-mok-att\"][data-i=\"${i}\"]`).hidden"
    hid0 = ev(HID, n_)
    page.fill('[data-bk="rows|%d|n"]' % n_, '가상손님')
    hid1 = ev(HID, n_)
    page.click('[data-act="b-mok-att"][data-i="%d"]' % n_)
    ph = ev("i => $(`[data-bk=\"rows|${i}|pray\"]`).placeholder", n_)
    page.click('[data-act="b-mok-att"][data-i="%d"]' % n_)
    page.fill('[data-bk="rows|%d|n"]' % n_, '')
    page.click('[data-act="b-row"][data-k="rows"][data-d="-1"]')
    popped = ev("S.bk.mok.d.rows.length") == n_
    page.fill('[data-bk="date"]', '2027-01-01')
    page.click('[data-act="b-rep-save"]')
    page.wait_for_selector('#modal:not([hidden])')
    dup_t = modal_title()
    modal('취소')
    srt = ev("[[{ date: '2026-12-19', upAt: '2026-12-19T10:00:00.000Z', k: 1 }, { date: '2026-12-19', upAt: '2026-12-19T11:00:00.000Z', k: 2 }, { date: '2026-12-20', upAt: '', k: 3 }].sort(byNew).map(x => x.k).join(), byNew({ date: 'a', upAt: 'b' }, { date: 'a', upAt: 'b' })]")
    page.click('[data-act="b-rep-cancel"]')
    modal('버리기')
    ok('목장 보고서(꺼 둔 코드): 연도가 1926 같은 날짜는 받지 않고 까닭을 알려 준다 · 날짜를 비워도 "(undefined)"가 보이지 않는다 · 손님 이름을 적으면 곧바로 출석 단추, 불참 줄에는 "결석 사유" · 이름을 지운 빈 줄은 뺄 수 있다 · 같은 목장 · 같은 날 보고서는 한 번 묻는다 · 같은 날이면 나중에 저장한 것이 위(16차 발견 428 · 432 · 433 · 436)',
       y1926 and und_ and hid0 is True and hid1 is False and ph == '결석 사유' and popped and dup_t == '같은 날 보고서가 있습니다' and srt == ['3,2,1', 0] and ev("!S.bk.mok.ed"), [y1926, und_, hid0, hid1, ph, popped, dup_t, srt])
    lab = ev("$$('#bk-list .bk-rows .bk-row').map(b => b.textContent.trim().split('출석')[0])")
    ok('목장의 지난 보고서 목록: 올해 것은 "1월 1일(금)", 지난해 것은 "2026년 12월 …"로 연도를 함께', lab[0] == '1월 1일(금)' and all(x.startswith('2026년 12월 ') for x in lab[1:]) and len(lab) >= 2, lab)
    ev("i => { const p = IDX.person.get(i); p.upBy = '가상 교역자'; p.upAt = nowISO(); return openHouse(p.hid, i); }", PID)   # 서버에서는 저장할 때 붙는 표시(체험판에는 없어 직접 붙인다)
    page.wait_for_selector('#pane-card .card')
    ok('교적 카드의 "마지막 저장 … 날짜"도 이 컴퓨터의 날짜(2027-01-01) — 세계 표준시의 2026-12-31이 아니다', '2027-01-01' in page.inner_text('#pane-card .blk-head .hint') and '2026-12-31' not in page.inner_text('#pane-card .blk-head .hint'), page.inner_text('#pane-card .blk-head .hint')[-40:])
    ctx.close()

    # 2027-01-03(주일) — 새해 첫 주일
    ctx, page = at('2027-01-03T10:30:00+09:00')
    ev = page.evaluate
    page.click('#side [data-side="e"]')
    page.click('.tab[data-view="rep"]')
    page.wait_for_selector('.bsheet')
    y1 = ev("[$('#bk-year').textContent, $$('#bk-grid .wk:not(.fut)').map(b => b.dataset.date).join(), $$('#bk-list [data-act=\"b-sun-yr\"]').map(b => b.dataset.y + (b.disabled ? '-' : '+')).join()]")
    page.click('#bk-list .bk-sub .bk-row:has-text("초등부")')
    e431 = ev("[$('#bk-year').textContent, !!$('.bk-none'), $$('.bsheet').length]")
    page.click('.bk-none .btn')
    page.wait_for_selector('#bk-main textarea.bf')
    e431b = ev("[S.bk.sun.d.date, S.bk.sun.d.id, $('#bk-year').textContent, $('#bk-grid .wk.on').dataset.date]")
    ok('새해 첫 주일에 이번 주 보고서가 아직 없는 부서: 왼쪽은 2027년, 오른쪽은 빈 안내(지난해 52주차 보고서가 아니다) — 단추를 누르면 1/3 보고서를 바로 쓴다(16차 발견 431)',
       e431 == ['초등부 · 2027년', True, 0] and e431b == ['2027-01-03', 'sun|초등부|2027-01-03', '초등부 · 2027년', '2027-01-03'], [e431, e431b])
    ev("(() => { const p = sunFind('초등부', '2026-12-27'); Object.assign(p, { mc: '가상A', preacher: '가상B', pray: '가상F', tin: '가상 교사 갑, 가상 교사 을', tout: '가상 교사 병(출장)', nx: ['가상C', '가상D', '가상E', ''] }); const r = S.bk.sun.d; r.mc = r.preacher = r.pray = ''; })()")
    page.click('[data-act="b-sun-copy"]')
    c427 = ev("(() => { const r = S.bk.sun.d; return [r.preacher, r.mc, r.pray, r.tin, r.tout]; })()")
    ok('"지난주에서 가져오기": 지난 보고서의 "10. 다음 주 준비"(설교자 · 사회자 · 기도자)가 이번 주 예배 현황에 먼저 들어간다 · 지난주에 빠진 교사도 이번 주 출석 교사 칸에(괄호 속 사유는 빼고)(16차 발견 427)',
       toast('빈 칸을 채웠습니다') and c427 == ['가상C', '가상D', '가상E', '가상 교사 갑, 가상 교사 을, 가상 교사 병', ''], c427)
    page.click('[data-act="b-rep-cancel"]')
    modal('버리기')
    page.click('#bk-list .bk-sub .bk-row:has-text("중고등부")')
    page.click('#bk-list [data-act="b-sun-yr"][data-y="2026"]')
    y2 = ev("[$('#bk-year').textContent, $$('#bk-grid .wk').length, $$('#bk-grid .wk').pop().className.includes('ok'), $$('#bk-grid .wk')[0].dataset.date]")
    page.click('#bk-list [data-act="b-sun-open"][data-date="2026-12-27"]')
    page.wait_for_selector('.bsheet')
    note = page.inner_text('#bk-main .note')
    ok('새해 첫 주일: 목록은 2027년 1주차 하나 — ◀ 로 2026년(52주)을 열어 지난해 보고서를 볼 수 있다', y1 == ['영유치부 · 2027년', '2027-01-03', '2026+,2028-'] and y2 == ['중고등부 · 2026년', 52, True, '2026-01-04'] and '2026년 52주차 (12/27 주일)' in note and ev("$$('#bk-main [data-bk]').length") == 0, [y1, y2, note])
    page.click('#bk-list [data-act="b-sun-yr"][data-y="2027"]')
    prevw = ev("(() => { const d = '중고등부', r = sunFind(d, '2027-01-03'), p = sunFind(d, '2026-12-27'); return [!!r, !!p, sunPrev(d, '2027-01-03').a, p && p.auto.a[2]]; })()")
    ok('해를 넘어서도 "지난주"는 바로 앞 주일(12/27)의 숫자', prevw[0] and prevw[1] and prevw[2] == prevw[3], prevw)
    page.click('.tab[data-view="att"]')
    page.wait_for_selector('#att-table tbody tr')
    jan = ev("[$('#att-ym').textContent, [...$$('.att-card:not(.sum)')[0].querySelectorAll('thead th')].map(t => t.textContent.trim()).slice(1).join(), $$('#att-table [data-act=\"b-fill\"]').length, new Set($$('#att-table [data-act=\"b-att\"]').map(b => b.dataset.date)).size, attModel().ps.every(r => r.year === '' || /^[01]\\/1$/.test(r.year))]")
    page.click('[data-act="b-mon"][data-d="-1"]')
    dec = ev("[$('#att-ym').textContent, $$('.att-card:not(.sum) thead th')[7].textContent, attModel().ps.some(r => /\\/[5-9]$/.test(r.year)), $$('#att-table [data-act=\"b-att\"]').length > 0]")
    ok('출석부: 2027년 1월은 주일 다섯 칸(1/3 ~ 1/31) 가운데 오늘(1/3)만 적을 수 있고, 누계 칸의 이름은 "올해"가 아니라 그해(2027년 = 2027년 것만, 12월로 가면 2026년)', jan == ['2027년 1월', '1/3,1/10,1/17,1/24,1/31,이달,27년,결석', 1, 1, True] and dec == ['2026년 12월', '26년', True, True], [jan, dec])
    # 진급: 한 학생이 다른 부서로 옮겨 가도 지난 달의 출석과 합계는 그대로
    mv = ev("""async () => { const d = bkDept(), M = attModel(), tot0 = M.tot.slice(), r = M.rows[0].ps.find(x => x.marks.some(v => v != null)), p = r.p, rep = sunFind(d, '2026-12-27') || sunFind(d, '2026-12-20'), a0 = rep && JSON.stringify([rep.auto.r, rep.auto.a]);
      const to = DB.lists.depts.find(x => x !== ADULT && x !== d && sunFind(x, '2026-12-27')), in0 = JSON.stringify([sunAuto(to, '2026-12-27').r, sunAuto(to, '2026-12-27').a]); p.dept = to; p.group = '새 반'; await commit(); drawAtt(); const N = attModel(), g = N.rows[N.rows.length - 1];
      return { d, name: p.name, same: JSON.stringify(tot0) === JSON.stringify(N.tot), tail: grpName(g.g, d), inTail: g.ps.some(x => x.p.id === p.id) && JSON.stringify(g.ps.find(x => x.p.id === p.id).marks) === JSON.stringify(r.marks), foot: $('#att-foot').textContent, third: [...$$('#att-table tbody tr')].pop().cells[1].textContent, memo: [...$$('#att-table tbody tr')].pop().cells[9].textContent, sex: p.sex, to, in0, in1: JSON.stringify([sunAuto(to, '2026-12-27').r, sunAuto(to, '2026-12-27').a]), stale: [d, to].map(x => { const r = sunFind(x, '2026-12-27'); return r ? sunStale(r.auto, sunAuto(x, r.date)) : null; }),
        rep: rep && rep.date, a1: rep && JSON.stringify([sunAuto(d, rep.date).r, sunAuto(d, rep.date).a]), a0, notInNew: !(attDoc(to, '2026-12-27') && attDoc(to, '2026-12-27').m[p.id] != null) }; }""")
    ok('새해에 진급해 다른 부서로 간 학생: 지난 달 출석부에는 맨 끝 "지금은 이 명단에 없는 분"에 그대로 남고(메모 칸에 "→ 옮겨 간 부서") 주별 합계가 달라지지 않는다 · 지난 주일 보고서의 재적 · 출석 수는 보낸 부서도 받은 부서도 그대로이고, 낸 보고서에 "바뀌었습니다" 알림도 뜨지 않는다(16차 발견 426)',
       mv['same'] and mv['tail'] == '지금은 이 명단에 없는 분' and mv['inTail'] and '지금은 명단에 없는 분 1명' in mv['foot'] and mv['third'] == mv['sex'] and mv['memo'] == '→ ' + mv['to'] and mv['a0'] == mv['a1'] and mv['in0'] == mv['in1'] and mv['stale'] == [False, False] and mv['notInNew'], mv)
    page.click('#side [data-side="a"]')
    page.click('.tab[data-view="rep"]')
    page.wait_for_selector('#bk-list [data-act="b-mok-pick"]')
    oldm = ev("""async () => { const mk = moksNow()[0], n0 = mokReps(mk).length; bkPeople(ADULT).filter(p => p.parish === mk).forEach(p => { p.parish = '2027 새 목장'; }); await commit(); renderRep();
      return { mk, n0, now: moksNow().includes(mk), old: $$('#bk-list h3').map(h => h.textContent).includes('지금은 없는 목장'), row: $$('#bk-list .bk-sub .bk-row').map(b => b.textContent.trim()).filter(t => t.startsWith(mk)) }; }""")
    page.click('#bk-list .bk-sub .bk-row:has-text("%s")' % oldm['mk'])
    page.wait_for_selector('.bsheet.bmok')
    ok('새해에 목장 편성을 바꿔 없어진 목장: 지난 보고서는 "지금은 없는 목장"에서 그대로 열 수 있다(새 보고서는 쓰지 못한다)', (not oldm['now']) and oldm['old'] and oldm['row'] == ['%s%d건' % (oldm['mk'], oldm['n0'])] and oldm['n0'] >= 1 and oldm['mk'] in page.inner_text('#bk-main h1') and page.locator('[data-act="b-mok-new"]').count() == 0, oldm)
    ctx.close()

    # 청년부의 말: 반 → 목장, 담임교사 → 목장리더, 학생 → 목원 (교육부 주일 보고서 공통 양식과 같게)
    ctx, page = at('2026-12-20T13:00:00+09:00')
    ev = page.evaluate
    page.click('#side [data-side="e"]')
    page.click('.tab[data-view="rep"]')
    page.click('#bk-list .bk-sub .bk-row:has-text("청년부")')
    page.wait_for_function("() => $('#bk-main h1') && $('#bk-main h1').textContent.startsWith('청년부')")
    page.wait_for_selector('.bsheet')
    ty = ev("(() => { const h = t => $$('.bsheet h3').find(x => x.textContent.includes(t)), th = t => [...h(t).nextElementSibling.querySelectorAll('thead th')].map(x => x.textContent).join(); return [$('#bk-main h1').textContent, !!h('4. 목장별 출석'), th('4. 목장별 출석'), th('5. 심방'), th('6. 장기결석자').slice(0, 5)]; })()")
    page.click('#bk-list .bk-sub .bk-row:has-text("초등부")')
    ev("() => { const l = sunLast('초등부'); if (!document.querySelector('.bsheet')) return ACT['b-sun-open']({ dataset: { date: l.date } }); }"); page.wait_for_selector('.bsheet')
    tk = ev("(() => { const h = t => $$('.bsheet h3').find(x => x.textContent.includes(t)); return [!!h('4. 반별 출석'), [...h('4. 반별 출석').nextElementSibling.querySelectorAll('thead th')].map(x => x.textContent).join()]; })()")
    ok('주일 보고서의 말: 청년부는 목장 · 목장리더 · 목원, 다른 부서는 반 · 담임교사 · 학생', ty == ['청년부 주일 보고서', True, '목장,목장리더,출석 목원,결석 목원 · 사유,재적,출석', '이름,목장,상황 (사유),조치,담당', '이름,목장'] and tk == [True, '반,담임교사,출석 학생,결석 학생 · 사유,재적,출석'], [ty, tk])
    page.click('.tab[data-view="att"]')
    page.wait_for_selector('#att-table tbody tr')
    g425 = ev("""async () => { const d = bkDept(), date = '2026-12-20', p = attModel().rows[0].ps[0].p; DB.att = DB.att.filter(x => x.id !== d + '|' + date); p.status = '제적'; await commit(); drawAtt();
      $('#att-table [data-act="b-fill"][data-date="' + date + '"]').click(); $('#pop-menu button').click(); const M = attModel(), doc = attDoc(d, date), tail = M.rows[M.rows.length - 1], row = [...$$('#att-table tbody tr')].pop();
      return { d, gone: grpName(tail.g, d), mark: doc.m[p.id] === undefined, filled: Object.keys(doc.m).length, now: bkPeople(d).length, foot: $('#att-table tfoot th').textContent, rows: M.ps.length, over: M.tot.some(v => v > M.ps.length), third: row.cells[1].textContent, sex: p.sex, memo: row.cells[9].textContent }; }""")
    ok('날짜 단추는 지금 명단의 분만 채운다 — 제적 · 옮긴 분("지금은 이 명단에 없는 분")은 빈칸 그대로 · 합계 줄의 사람 수는 표에 있는 사람 수(출석이 그보다 많을 수 없다) · 그 줄의 셋째 칸은 다른 줄처럼 성별, 어떻게 되었는지는 메모 칸에(16차 발견 425)',
       g425['gone'] == '지금은 이 명단에 없는 분' and g425['mark'] and g425['filled'] == g425['now'] and g425['foot'] == '출석 / %d명' % g425['rows'] and g425['rows'] == g425['now'] + 1 and not g425['over'] and g425['third'] == g425['sex'] and g425['memo'] == '제적', g425)
    ar = ev("""() => { const key = k => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })), at = () => { const a = document.activeElement; return a.dataset.pid + '|' + a.dataset.date; };
      const M = attModel(), g0 = M.rows[0].ps, last0 = g0[g0.length - 1].p.id, first1 = M.rows[1].ps[0].p.id, out = []; $(`#att-table .att-c[data-pid="${last0}"][data-date="2026-12-13"]`).focus();
      key('ArrowDown'); out.push(at() === first1 + '|2026-12-13'); key('ArrowUp'); out.push(at() === last0 + '|2026-12-13'); key('ArrowRight'); out.push(at() === last0 + '|2026-12-20'); key('ArrowRight'); out.push(at() === last0 + '|2026-12-20'); key('ArrowLeft'); key('ArrowLeft'); out.push(at() === last0 + '|2026-12-06'); return out; }""")
    ok('출석부의 칸은 방향키로 옮겨 다닌다 — 묶음 제목 줄은 건너뛰고, 앞날 칸으로는 가지 않는다(16차 발견 435)', ar == [True] * 5, ar)
    ev("async () => { const doc = attDoc(bkDept(), '2026-12-20'); Object.keys(doc.m).slice(0, 2).forEach(i => { delete doc.m[i]; }); await commit(); }")
    page.click('.tab[data-view="rep"]')
    page.wait_for_selector('#bk-list [data-act="b-sun-open"]')
    page.click('#bk-list [data-act="b-sun-open"][data-date="2026-12-20"]')
    page.wait_for_selector('#bk-main textarea.bf')
    nbh = page.inner_text('#bk-main .bk-hint')
    ok('출석부에 ○ · × 를 아직 적지 않은 학생이 남아 있으면 주일 보고서가 몇 명인지 알려 주고 출석부로 가는 길을 준다(16차 발견 437)', '12/20 출석부에 아직 적지 않은 학생이 2명 있습니다' in nbh and page.locator('#bk-main .bk-hint [data-act="b-go-att"]').count() == 1, nbh)
    page.click('#bk-list [data-act="b-sun-open"][data-date="2026-12-13"]')
    page.wait_for_function("() => $$('.bsheet').length === 2 && !$('#bk-main textarea.bf')")
    page.evaluate('window.__printed = 0')
    page.click('[data-act="b-rep-print"]')
    page.wait_for_function('() => window.__printed === 1')
    page.emulate_media(media='print')
    pf = ev("[$('#page-style').textContent.includes(DB.church + ' 교육위원회 · '), $('#page-style').textContent.includes('교적부'), getComputedStyle($('#print .bft')).display]")
    page.emulate_media(media='screen')
    ev("window.dispatchEvent(new Event('afterprint'))")
    ok('주일 보고서 인쇄: 종이 아래쪽에는 "교회 이름 교육위원회 · 쪽" 한 줄만 — 교회 이름이 두 줄로 겹치지 않는다(16차)', pf == [True, False, 'none'], pf)
    page.set_viewport_size({'width': 390, 'height': 800})
    page.click('.bk-open'); h390 = ev("[Math.round($('#bk-list .bk-row').getBoundingClientRect().height), Math.round($('.bk-btns .btn').getBoundingClientRect().height)]")
    page.click('.tab[data-view="att"]')
    page.wait_for_selector('#att-table tbody tr')
    h390.append(ev("Math.round($('#att-table .att-c').getBoundingClientRect().height)"))
    page.set_viewport_size({'width': 1440, 'height': 900})
    ok('휴대폰: 보고서 목록의 줄 · 보고서 단추 · 출석부의 칸은 높이 44px(16차 발견 435 — 앱의 다른 곳과 같게)', h390 == [44, 44, 44], h390)
    # 2026-12-19 밤 교역자: 출석부(PC) 새 꼴 · 보고서 현황을 HTML 양식처럼 · 월별 보고서 · 자료는 설정 안으로
    lay = ev("""(() => { const cs = $$('.att-card'), xs = [...new Set(cs.map(c => Math.round(c.getBoundingClientRect().left)))], w = cs.map(c => Math.round(c.getBoundingClientRect().width));
      return { n: cs.length, cols: xs.length, same: new Set(w).size === 1, fit: document.documentElement.scrollWidth <= innerWidth, first: cs[0].classList.contains('sum'), groups: attModel().rows.length, cw: Math.round($('.att-card:not(.sum) .att-c').getBoundingClientRect().width) }; })()""")
    ok('출석부(PC 1440): 반마다 작은 표 하나씩, 여러 표가 옆으로 나란히 선다 — 맨 앞은 반별 출석 수를 모은 "전체" 표 · 출석 칸은 좁게(2026-12-19 교역자: "PC로 보면 칸이 낭비")',
       lay['first'] and lay['n'] == lay['groups'] + 1 and lay['cols'] >= 2 and lay['same'] and lay['fit'] and lay['cw'] <= 44, lay)
    gf = ev("""async () => { const d = bkDept(), date = '2026-12-13', M = attModel(), g = M.rows[1], other = M.rows[2]; g.ps.concat(other.ps).forEach(r => { delete attDoc(d, date).m[r.p.id]; }); await commit(); drawAtt();
      $$(`#att-table [data-act="b-fillg"][data-date="${date}"]`).find(b => b.dataset.g === g.g).click(); $('#pop-menu button').click(); const m = attDoc(d, date).m;
      return [g.ps.every(r => m[r.p.id] === 1), other.ps.every(r => m[r.p.id] == null), $('#toast').textContent.includes(grpName(g.g, d))]; }""")
    page.click('#toast .toast-b')
    gf2 = ev("(() => { const m = attDoc(bkDept(), '2026-12-13').m; return attModel().rows[1].ps.every(r => m[r.p.id] == null); })()")
    ok('반 표의 날짜를 누르면 그 반의 빈 칸만 출석으로 적는다(다른 반은 그대로) — 되돌리기도 그 반만', gf == [True, True, True] and gf2, [gf, gf2])
    page.click('.tab[data-view="rep"]')
    page.wait_for_selector('#bk-grid .wk')
    bd = ev("""(() => { const w = d => $(`#bk-grid .wk[data-date="${d}"]`), st = d => ['ok', 'miss', 'fut', 'pre'].find(k => w(d).classList.contains(k));
      return { n: $$('#bk-grid .wk').length, mo: $$('#bk-grid .bk-mo').length, st: [st('2026-12-06'), st('2026-12-13'), st('2026-12-20'), st('2026-12-27')], dis: w('2026-12-27').disabled, stat: $('.bk-stat').textContent.replace(/\\s+/g, ''), leg: $('.bk-leg').textContent.replace(/\\s+/g, ''), txt: w('2026-12-13').textContent, h: $('#bk-list').scrollHeight, ch: $('#bk-list').clientHeight, seg: $$('.bk-seg button').map(x => x.textContent + (x.classList.contains('on') ? '*' : '')).join() }; })()""")
    page.click('#bk-grid .wk[data-date="2026-12-06"]')
    page.wait_for_selector('#bk-main textarea.bf')
    bd2 = ev("[S.bk.sun.d.date, $('#bk-grid .wk.on').dataset.date]")
    page.click('[data-act="b-rep-cancel"]')
    ok('보고서 현황은 예전 HTML 양식의 52주 현황판처럼(2026-12-19 교역자: "html처럼 보고서 현황은 간략화 하세요") — 달마다 한 줄, 주일마다 작은 칸: 저장됨 · 빠짐(첫 보고서 뒤의 지난 주) · 앞으로(누를 수 없다), 위에 저장 · 빠짐 · 남은 주 수 · 칸을 누르면 그 주 보고서를 열거나 바로 쓴다 · 왼쪽 칸이 스크롤 없이 한눈에',
       bd['n'] == 52 and bd['mo'] == 12 and bd['st'] == ['pre', 'ok', 'miss', 'fut'] and bd['dis'] and bd['stat'] == '1저장0쓰는중1빠짐1남은주' and bd['leg'] == '저장됨쓰는중빠짐앞으로' and bd['txt'] == '13' and bd['h'] <= bd['ch'] and bd['seg'] == '주일 보고서*,월별 보고서' and bd2 == ['2026-12-06', '2026-12-06'], [bd, bd2])
    page.click('#bk-list [data-act="b-kind"][data-k="mon"]')
    page.wait_for_selector('#bk-grid .wk.mo')
    m0 = ev("[$$('#bk-grid .wk').length, $('.bk-none .btn').textContent, $$('.bsheet').length, $('#bk-grid .wk[data-ym=\"2027-01\"]') === null, $('#bk-grid .wk[data-ym=\"2026-12\"]').disabled]")
    page.click('.bk-none .btn')   # 12월 20일(15일 뒤)이므로 이번 달 것
    page.wait_for_selector('#bk-main textarea.bf')
    m1 = ev("""(() => { const r = S.bk.mon.d, d = r.dept, A = sunAuto(d, '2026-12-06'), s13 = sunFind(d, '2026-12-13');
      return { id: r.id, w0: [r.w[0].m, r.w[0].f, r.w[0].t, r.w[0].r, r.w[0].g].join(), a0: [A.a[0], A.a[1], A.a[2], A.r[2], ''].join(), g13: r.w[1].g, sg13: gsum(s13), rp1: r.rp[1], act13: actOf(s13), hint: $('#bk-main .bk-hint').textContent.slice(0, 20), h3: [...$$('.bsheet')[0].querySelectorAll('h3')].map(h => h.firstChild.textContent.trim()) }; })()""")
    ok('월별 보고서(2026-12-19 교역자: "월별보고서는 남깁니다"): 보고서 탭 안에서 "주일 | 월별"로 오간다 — 달 열두 칸에서 고르고, 새로 쓰면 그 달 주일 보고서의 헌금 · 활동과 출석(보고서가 없는 주는 출석부의 숫자)이 들어온다',
       m0 == [12, '12월 보고서 쓰기', 0, True, False] and m1['id'] == 'mon|초등부|2026-12' and m1['w0'] == m1['a0'] and m1['g13'] == m1['sg13'] != '' and m1['rp1'] == m1['act13'] != '' and m1['hint'].startswith('12/13 주일 보고서 13명 · 출') and m1['h3'] == ['1. 12월 보고', '2. 1월 계획', '3. 출석 현황 및 헌금 집계', '4. 예산 집행 (원)', '5. 찬조금 (원)'], [m0, m1])
    for k, v in (('bud', '1,200,000'), ('prev', '500000'), ('dprev', '50000'), ('acc|0|d', '12/6'), ('acc|0|item', '간식비'), ('acc|0|amt', '30000'), ('acc|1|item', '찬조'), ('acc|1|amt', '100000'), ('acc|2|item', '선물'), ('acc|2|amt', '40,000')):
        page.fill('[data-bk="%s"]' % k, v)
    page.select_option('[data-bk="acc|1|k"]', '찬조금 수입')
    page.select_option('[data-bk="acc|2|k"]', '찬조금 지출')
    live = ev("['spend', 'cum', 'brem', 'rate', 'din', 'dout', 'drem', 'reg', 'sg'].map(k => $(`#bk-main [data-ax=\"m-${k}\"]`).textContent)")
    sub = ev("$$('#mon-sub tr').map(t => t.textContent.replace(/\\s+/g, ''))")
    ok('월별 보고서의 셈은 적는 대로 바뀐다 — 이달 지출 = 정규예산 지출, 이달 잔액 = 전월 잔액 − 지출, 누계 지출 = 부서 예산 − 잔액, 집행률 · 찬조금 잔액 = 이월 + 수입 − 지출 · 회계 내역의 항목별 소계',
       live == ['30,000', '730,000', '470,000', '60.8%', '100,000', '40,000', '110,000', '30,000', m1['sg13']] and sub == ['정규예산간식비1건30,000', '찬조금수입찬조1건100,000', '찬조금지출선물1건40,000'], [live, sub])
    page.click('[data-act="b-rep-save"]')
    sv = toast('월별 보고서를 저장했습니다') and ev("(() => { const r = monFind('초등부', '2026-12'); return !!r && r.acc.length === 3 && $$('.bsheet').length === 2 && !$('#bk-main textarea.bf') && $('#bk-grid .wk[data-ym=\"2026-12\"]').className.includes('ok') && $('#bk-main').textContent.includes('1,200,000'); })()")
    page.evaluate('window.__printed = 0')
    page.click('[data-act="b-rep-print"]')
    page.wait_for_function('() => window.__printed === 1')
    pt = ev("[document.title, $$('#print .bsheet').length, $$('#print textarea, #print select, #print button').length]")
    ev("window.dispatchEvent(new Event('afterprint'))")
    carry = ev("(() => { const a = monNew('초등부', '2027-01'), b = monNew('중고등부', '2026-12'); return [a.dprev, a.bud, a.prev, b.dprev, b.bud, b.prev]; })()")
    page.click('#bk-list [data-act="b-kind"][data-k="sun"]')
    back = ev("[S.bk.kind, $$('#bk-grid .wk').length]")
    ok('월별 보고서를 저장하면 두 쪽 종이로 보이고(금액은 쉼표와 함께) 그 달 칸이 "저장됨"으로 바뀐다 · 인쇄 이름은 "2026 초등부 월별보고서(12월)" · 다음 달 보고서는 찬조금 잔액을, 1월이 아니면 부서 예산과 전월 잔액도 이어받는다',
       sv and pt == ['2026 초등부 월별보고서(12월)', 2, 0] and carry == ['110,000', '', '', '90,000', '1200000', '289,000'] and back == ['sun', 52], [sv, pt, carry, back])
    ctx.close()

    # ══ 가족을 손으로 적는 기본 사용(2026-12-20 교역자가 직접 써 보며 알려 준 경우들) — 새 체험판에서. 15차까지의 검토가 한 번도 따라가 보지 않은 길이라 그대로 시험에 둔다 ══
    ctx = new_ctx()
    page = ctx.new_page()
    watch(page)
    ev = page.evaluate
    page.goto(BASE + '/?demo=1')
    page.wait_for_selector('#app:not([hidden])')
    section('가족사항의 관계는 볼 때도 고칠 때도 카드 주인 기준 (2026-12-20 교역자: "수정을 누르면 부모가 배우자가 된다?" · "아버지로 바꿔 저장했더니 외조부모?")')
    F_MK = "const mk = (h, o, i) => { const p = P0(); Object.assign(p, { hid: h.id, ord: i || 0 }, o); DB.people.push(p); return p; }, nh = () => { const h = H0(); DB.houses.push(h); return h; };"
    f_rows = lambda tag=True: ev("tag => [...document.querySelectorAll('.fam tbody tr')].filter(tr => (tr.dataset.mid || tr.dataset.far) && tr.querySelector('input').value).map(tr => (tr.dataset.far ? 'far:' : '') + [...tr.querySelectorAll('input')].slice(0, 3).map(i => i.value).join('/') + (tag && tr.querySelector('.tag') ? '[' + tr.querySelector('.tag').textContent + ']' : ''))", tag)
    f_info = lambda pid: ev("id => { const p = IDX.person.get(id), f = famOf(p.hid); return { me: [p.rel, p.dept, p.pa ? IDX.person.get(p.pa).name : '', p.ma ? IDX.person.get(p.ma).name : ''], fam: f.map(x => [x.name, x.rel, x.sex, x.dept].join('/')) }; }", pid)
    f_sm = lambda: ev("[...document.querySelectorAll('#modal [data-sm]')].map(s => [s.closest('tr').querySelector('b').textContent, s.value.split('|')[0], [...s.options].map(o => o.value.split('|')[0]).join(',')])")
    f_pick = lambda name, how, nth=0: ev("([n, how, nth]) => { const s = [...document.querySelectorAll('#modal [data-sm]')].find(s => s.closest('tr').querySelector('b').textContent === n), o = [...s.options].filter(o => o.value.split('|')[0] === how)[nth]; s.value = o.value; }", [name, how, nth])   # 같은 분인지 묻는 창에서 한 줄을 고른다
    def f_new(n, rel, **kw):
        rid = ev("S.draft.fam.find(p => p.id !== S.mid && !p.name && !IDX.person.get(p.id)).id")
        page.fill(f'[data-b="p|{rid}|name"]', n); page.dispatch_event(f'[data-b="p|{rid}|name"]', 'change')
        setv(f'[data-b="p|{rid}|rel"]', rel)
        for k, v in kw.items(): setv(f'[data-b="p|{rid}|{k}"]', v)
        return rid
    b = ev("(async () => { " + F_MK + """ const h = nh(), m = mk(h, { name: '가상모이', rel: '세대주', sex: '여', birth: '1975-02-19', dept: '장년부' }), f = mk(h, { name: '가상부이', rel: '배우자', birth: '1975-10-05', dept: '장년부' }, 1), k = mk(h, { name: '가상딸이', rel: '딸', sex: '여', birth: '2002-05-16', dept: '청년부' }, 2), s = mk(h, { name: '가상오빠', rel: '아들', sex: '남', birth: '2001-01-04', dept: '청년부' }, 3);
      reindex(); S.side = 'e'; go('card'); await openHouse(h.id, k.id); return { m: m.id, f: f.id, k: k.id, s: s.id, h: h.id }; })()""")
    v = f_rows(False); page.click('[data-act="edit"]'); e = f_rows(False)
    ok('딸의 카드: 볼 때와 고칠 때 관계가 같은 말로 보인다 — 어머니 · 부모(성별을 모름) · 오빠', v == e and v == ['가상모이/어머니/여', '가상부이/부모/', '가상오빠/오빠/남'], (v, e))
    ok('안내는 "○○○님 기준으로 적습니다" · 세대주 줄의 관계는 여기서 고치지 않는다(읽기만) · 고르는 말도 주인 기준', '가상딸이님 기준으로 적습니다' in page.inner_text('.famfoot') and ev("document.querySelector('[data-b=\"p|%s|rel\"]').readOnly" % b['m']) and page.get_attribute('[data-b="p|%s|rel"]' % b['f'], 'list') == 'dl-rels-kid' and ev("[...document.querySelectorAll('#dl-rels-kid option')].map(o => o.value).slice(0, 4).join()") == '아버지,어머니,형,오빠', page.inner_text('.famfoot'))
    setv(f'[data-b="p|{b["f"]}|rel"]', '아버지')
    page.keyboard.press('Control+s')
    r = [toast('저장했습니다.'), ev("id => { const p = IDX.person.get(id); return [p.rel, p.sex]; }", b['f']), f_rows(False)[1]]
    ok('"부모"를 "아버지"로 고쳐 저장: 저장하는 값은 세대주의 배우자 그대로이고 빈 성별이 남으로 채워진다 — 화면에는 아버지(전에는 세대주의 아버지 = 외조부로 저장됐다)', r == [True, ['배우자', '남'], '가상부이/아버지/남'], r)
    page.click('[data-act="edit"]')
    setv(f'[data-b="p|{b["s"]}|rel"]', '오빠'); f_new('가상동생', '여동생'); f_new('가상할매', '할머니', birth='500101')
    page.keyboard.press('Control+s')
    r = [toast('저장했습니다.'), ev("hid => famOf(hid).map(p => [p.name, p.rel, p.sex].join('/'))", b['h']), f_rows(False)]
    ok('보이던 말을 그대로 다시 적은 줄은 바뀌지 않고, 여동생 → 세대주의 딸(성별 여), 할머니(아버지의 어머니) → 세대주가 어머니이므로 "시모"로 저장 — 화면에는 주인 기준의 말(오빠 · 자매 · 할머니)', r[0] and sorted(r[1]) == sorted(['가상모이/세대주/여', '가상부이/배우자/남', '가상딸이/딸/여', '가상오빠/아들/남', '가상동생/딸/여', '가상할매/시모/여']) and sorted(r[2]) == sorted(['가상모이/어머니/여', '가상부이/아버지/남', '가상할매/할머니/여', '가상오빠/오빠/남', '가상동생/자매/여']), r)
    page.click('[data-act="edit"]'); rid = f_new('가상또부', '아버지')
    page.keyboard.press('Control+s')
    r = [toast('아버지가 두 분이 됩니다'), ev('S.editing'), page.input_value(f'[data-b="p|{rid}|rel"]'), ev("id => S.draft.fam.find(p => p.id === id).rel", rid), f_rows(False)[:2]]
    ok('아버지 · 어머니가 이미 있는데 또 아버지를 적으면 저장하지 않고 알린다 — 적은 말은 그대로 남는다(세대주 기준의 말로 바뀌어 보이지 않는다)', r == [True, True, '아버지', '아버지', ['가상모이/어머니/여', '가상부이/아버지/남']], r)
    page.click('[data-act="cancel"]'); modal('버리기')

    section('자녀로 적힌 분의 카드에 배우자를 적으면 그분이 세대주가 된다 — 혼자 있던 가정은 그 자리에서, 부모와 한 가정이면 분가 + 부모 카드 (2026-12-20 교역자 원칙 2 · "배우자로 등록했는데 저장을 누르면 부모로 변경되네요")')
    a = ev("(async () => { " + F_MK + """ const h = nh(), p = mk(h, { name: '가상청일', rel: '자녀', sex: '남', birth: '1998-03-02', dept: '청년부' }); reindex(); await openHouse(h.id, p.id); return p.id; })()""")
    page.click('[data-act="edit"]'); f_new('가상배일', '배우자', sex='여')
    page.keyboard.press('Control+s')
    r = [toast('혼인한(했던) 분이라 장년부로 옮겼습니다'), f_info(a), f_rows(False), page.inner_text('#kinsum')]
    ok('부모 카드가 없는 가정에 "자녀"로 적힌 청년의 카드에 배우자: 묻지 않고 그분이 세대주, 적은 분이 배우자, 청년부 → 장년부(전에는 그 배우자가 청년의 어머니로 보였다)', r[0] and r[1]['me'][:2] == ['세대주', '장년부'] and r[1]['fam'] == ['가상청일/세대주/남/장년부', '가상배일/배우자/여/장년부'] and r[2] == ['가상배일/배우자/여'] and '배우자' in r[3] and '가상배일' in r[3], r)
    ev("(async o => { const p = IDX.person.get(o.k); S.side = 'e'; await openHouse(p.hid, p.id); })(%s)" % json.dumps(b))
    page.wait_for_function("id => S.mid === id && !S.editing", arg=b['k'])
    page.click('[data-act="edit"]'); f_new('가상사위', '배우자', sex='남')
    page.keyboard.press('Control+s'); page.wait_for_selector('#modal:not([hidden])')
    t = [modal_title(), page.inner_text('#modal .modal-body')]
    ok('부모 · 형제와 한 가정이면 분가를 한 번 묻는다: 새 가정 · 부모 카드 이음 · 청년부 → 장년부를 알려 준다', t[0] == '가상딸이님 — 새 가정으로 분가합니다' and '가상딸이(세대주) · 가상사위' in t[1] and '부모 카드(가상모이 · 가상부이)' in t[1] and '장년부로' in t[1], t)
    modal('계속 적기')
    ok('"계속 적기"면 그대로 고치던 화면 — 적은 말(배우자)과 다른 줄의 말이 그대로', ev('S.editing') and f_rows(False)[:2] == ['가상모이/어머니/여', '가상부이/아버지/남'] and '가상사위/배우자/남' in f_rows(False) and f_info(b['k'])['me'][0] == '딸', f_rows(False))
    page.keyboard.press('Control+s'); page.wait_for_selector('#modal:not([hidden])'); modal('분가하고 저장')
    r = [toast('새 가정으로 분가했습니다'), f_info(b['k']), f_rows(), f_info(b['m'])['fam']]
    ok('분가: 그분은 새 가정의 세대주(장년부)이고 아버지 · 어머니 카드가 이어진다 · 본가에는 나머지 식구가 그대로', r[0] and r[1]['me'] == ['세대주', '장년부', '가상부이', '가상모이'] and r[1]['fam'] == ['가상딸이/세대주/여/장년부', '가상사위/배우자/남/장년부'] and len(r[3]) == 5, r)

    section('카드에는 다른 가정의 직계 가족(부모 · 자녀)도 보인다 — 본가 · 분가, 돌아가신 분은 ✝ (2026-12-20 교역자 원칙 1)')
    ok('분가한 딸의 카드: 배우자 줄 아래에 본가의 아버지 · 어머니 줄(읽기만, "본가")', r[2] == ['가상사위/배우자/남', 'far:가상부이/아버지/남[본가]', 'far:가상모이/어머니/여[본가]', 'far:가상동생/자매/여[본가]', 'far:가상오빠/오빠/남[본가]'] and page.locator('.fam tbody tr').count() == 6, r[2])
    v = f_rows(False); page.click('[data-act="edit"]'); e = f_rows(False)
    en = [page.locator('.fam tbody tr').count(), ev("[...document.querySelectorAll('.fam tr.far input')].every(i => i.readOnly && i.tabIndex === -1)")]
    page.focus('.fam tbody tr[data-mid]:nth-child(1) [data-b$="|name"]')
    for _ in range(5): page.keyboard.press('Enter')
    f_at = lambda: ev("(() => { const tr = document.activeElement.closest('tr'), all = [...document.querySelectorAll('.fam tbody tr')]; return [!!tr.dataset.mid, all.indexOf(tr), all.length, all.slice(-2).every(x => x.dataset.far)]; })()")
    en.append(f_at()); page.keyboard.type('가상새줄'); page.keyboard.press('Enter'); en.append(f_at())
    ok('고칠 때도 본가 줄이 같은 자리에 보이고(줄 수 같음) 고칠 수 없다 · Enter로 내려가면 본가 줄로 넘어가지 않고 마지막 가족 줄에 머문다 · 그 줄에 적고 Enter를 치면 새 줄이 본가 줄 위에 생긴다', v == e and en[0] == 6 and en[1] and en[2] == [True, 1, 6, True] and en[3] == [True, 2, 7, True], (v, e, en))
    page.click('[data-act="cancel"]'); modal('버리기')
    page.click('.fam tr[data-far="%s"]' % b['m'])
    page.wait_for_function("id => S.mid === id", arg=b['m'])
    r = f_rows()
    ok('본가 줄을 누르면 그분의 카드가 열리고, 거기에는 분가한 딸이 "분가"로 보인다', r[-1] == 'far:가상딸이/딸/여[분가]' and len(r) == 5, r)
    pr = ev("o => { const h = String(cardPrintHTML(IDX.person.get(o.m).hid, o.m, false, false)); return [/<td class=\"b\">가상딸이<\\/td><td>딸<\\/td>/.test(h), h.includes('분가(가상딸이 가정)')]; }", b)
    ok('인쇄한 카드의 가족사항에도 분가한 자녀가 적힌다', pr == [True, True], pr)
    ev("o => { const p = IDX.person.get(o.m); p.status = '소천'; p.statusDate = '2026-11-01'; reindex(); renderCard(); }", b)
    r1 = f_rows()
    ev("(async o => { const p = IDX.person.get(o.k); await openHouse(p.hid, p.id); })(%s)" % json.dumps(b))
    page.wait_for_function("id => S.mid === id", arg=b['k'])
    r2 = f_rows()
    ok('어머니가 소천하셔도 그 카드에 자녀가 그대로 보이고, 분가한 딸의 카드에는 어머니가 "✝ 소천"으로 보인다', r1[-1] == 'far:가상딸이/딸/여[분가]' and r2[2] == 'far:가상모이/어머니/여[✝ 소천]', (r1, r2))

    section('가족 줄에 적은 분이 이미 다른 가정에 카드가 있으면 새로 만들지 않는다 — 잇기 · 옮겨 오기 · 다른 분 (2026-12-20 교역자: "아들 딸 이름들을 넣었는데 왼쪽에 있는 카드와 자동 연결이 안 되네요")')
    a = ev("(async () => { " + F_MK + """ const h1 = nh(), fa = mk(h1, { name: '가상갑', rel: '세대주', sex: '남', birth: '1932-04-11', dept: '장년부', office: '은퇴장로' });
      const h2 = nh(), s1 = mk(h2, { name: '가상을', rel: '세대주', sex: '남', birth: '1961-02-14', dept: '장년부' }), w1 = mk(h2, { name: '가상병', rel: '배우자', sex: '여', birth: '1964-09-23', dept: '장년부' }, 1), g1 = mk(h2, { name: '가상정', rel: '아들', sex: '남', birth: '1994-06-08', dept: '청년부' }, 2);
      const h3 = nh(), s2 = mk(h3, { name: '가상무', rel: '세대주', sex: '남', dept: '장년부' });
      const h4 = nh(), k = mk(h4, { name: '가상신', rel: '딸', sex: '여', birth: '1995', dept: '청년부' });
      reindex(); S.side = 'a'; go('card'); await openHouse(h1.id, fa.id); return { fa: fa.id, s1: s1.id, w1: w1.id, s2: s2.id, g1: g1.id, k: k.id, h1: h1.id, h2: h2.id, h3: h3.id, n: DB.people.length, nh: DB.houses.length }; })()""")
    page.click('[data-act="edit"]')
    f_new('가상기', '딸', sex='여', birth='720418'); f_new('가상무', '아들', sex='남'); f_new('가상을', '아들', sex='남')
    page.keyboard.press('Control+s'); page.wait_for_selector('#modal:not([hidden])')
    t = [modal_title(), f_sm()]
    ok('아버지 카드에 자녀 이름만 적어도 묻는다: 이름만 같은 카드는 미리 골라 두지 않는다(17차 발견 439) · 가족이 있는 세대주는 "옮겨 오기"가 없다(454) · 카드가 없는 딸은 묻지 않는다', t == ['이미 카드가 있는 분입니다', [['가상무', '', ',link,move,new'], ['가상을', '', ',link,new']]], t)
    ok('후보마다 함께 있는 가족이 보여 누구인지 가릴 수 있다', '가족 가상병(배우자) · 가상정(아들)' in page.inner_text('#modal .sm-t') and '혼자 있는 카드' in page.inner_text('#modal .sm-t'), page.inner_text('#modal .sm-t'))
    page.click('#sm-go')
    ok('고르지 않고 저장을 누르면 저장하지 않고 알린다', toast('줄마다 같은 분인지 골라 주세요') and page.locator('#modal').is_visible() and ev('DB.people.length') == a['n'])
    page.click('#sm-x')
    ok('"계속 적기"면 아무것도 바뀌지 않는다', ev('S.editing') and ev('DB.people.length') == a['n'] and page.locator('#modal').is_hidden())
    page.keyboard.press('Control+s'); page.wait_for_selector('#modal:not([hidden])'); f_pick('가상무', 'move'); f_pick('가상을', 'link'); page.click('#sm-go')
    r = [toast('저장했습니다.'), f_info(a['fa'])['fam'], f_info(a['s1']), ev('DB.people.length') - a['n'], ev("!IDX.house.get('%s')" % a['h3']), f_rows()]
    ok('저장: 새로 생긴 사람은 딸 한 명뿐 · 혼자 있던 아들은 이 가정으로 옮겨 오고(빈 가정은 사라짐) · 분가한 아들은 제 가정 그대로 아버지 카드와 이어진다', r[0] and r[1] == ['가상갑/세대주/남/장년부', '가상기/딸/여/장년부', '가상무/아들/남/장년부'] and r[2]['me'][2] == '가상갑' and len(r[2]['fam']) == 3 and r[3] == 1 and r[4], r)
    ok('아버지 카드: 함께 있는 자녀 아래에 분가한 아들이 "분가"로 보인다', r[5] == ['가상기/딸/여', '가상무/아들/남', 'far:가상을/아들/남[분가]'], r[5])
    ev("(async o => { const p = IDX.person.get(o.k); S.side = 'e'; await openHouse(p.hid, p.id); })(%s)" % json.dumps(a))
    page.wait_for_function("id => S.mid === id", arg=a['k'])
    page.click('[data-act="edit"]')
    f_new('가상임', '배우자'); f_new('가상을', '아버지'); f_new('가상병', '어머니'); f_new('가상정', '오빠')
    n0 = ev('DB.people.length')
    page.keyboard.press('Control+s'); page.wait_for_selector('#modal:not([hidden])')
    t = f_sm()
    ok('청년(자녀만 있는 가정)의 카드에 배우자 + 이미 카드가 있는 아버지 · 어머니 · 오빠: 세 분 모두 묻는다(이름만 적었으므로 골라 두지 않는다 · 배우자는 새 사람이라 묻지 않는다)', t == [['가상을', '', ',link,new'], ['가상병', '', ',link,new'], ['가상정', '', ',link,move,new']], t)
    f_pick('가상을', 'link'); f_pick('가상병', 'link'); f_pick('가상정', 'link'); page.click('#sm-go')
    r = [toast('혼인한(했던) 분이라 장년부로 옮겼습니다'), f_info(a['k']), ev('DB.people.length') - n0, len(f_info(a['s1'])['fam']), f_rows(), page.inner_text('#kinsum')]
    ok('저장: 새 사람은 배우자뿐 · 그분은 제 가정의 세대주(장년부)가 되고 아버지 · 어머니 카드와 이어진다 · 부모 가정은 그대로 · 오빠는 형제자매로 보인다', r[0] and r[1]['me'] == ['세대주', '장년부', '가상을', '가상병'] and r[1]['fam'] == ['가상신/세대주/여/장년부', '가상임/배우자/남/장년부'] and r[2] == 1 and r[3] == 3 and r[4] == ['가상임/배우자/남', 'far:가상을/아버지/남[본가]', 'far:가상병/어머니/여[본가]', 'far:가상정/오빠/남[본가]'] and '가상정' in r[5], r)

    section('장년부에서 새 카드로 또 등록할 때: 가족 줄까지 적었으면 "그 카드에 이어 적기"가 적던 것을 버리지 않고 그분을 데려온다 (2026-12-20 교역자: "장년부에서 카드를 등록했는데 청년부 카드에는 그대로 남아있네요")')
    c = ev("(async () => { " + F_MK + """ const h = nh(), fa = mk(h, { name: '가상인', rel: '세대주', sex: '남', birth: '1957-03-09', dept: '장년부' }), mo = mk(h, { name: '가상묘', rel: '배우자', sex: '여', birth: '1959-08-21', dept: '장년부' }, 1), k = mk(h, { name: '가상계', rel: '아들', sex: '남', birth: '1989-04-17', dept: '청년부', phone: '010-0000-2468' }, 2);
      reindex(); S.side = 'a'; S.fDept = ''; go('card'); return { fa: fa.id, mo: mo.id, k: k.id, h: h.id, n: DB.people.length }; })()""")
    page.click('[data-act="new-card"]'); page.wait_for_function('() => S.editing && S.draft.isNew')
    setv(own('name'), '가상계'); f_new('가상축', '배우자', sex='여', birth='1986')
    page.keyboard.press('Control+s'); page.wait_for_selector('#modal:not([hidden])')
    t = modal_title(); modal('그 카드에 이어 적기')
    r = [t, toast('혼인한(했던) 분이라 장년부로 옮겼습니다'), f_info(c['k']), ev('DB.people.length') - c['n'], ev("DB.people.filter(p => p.name === '가상계').length"), ev("IDX.person.get('%s').phone" % c['k']), f_info(c['fa'])['fam'], f_rows()]
    ok('같은 이름의 청년 카드(부모 집의 아들)를 이 카드의 주인으로 데려온다: 사람은 배우자만 늘고, 그분은 분가해 세대주 · 장년부 · 아버지와 어머니 카드 이음(적혀 있던 휴대폰도 그대로) — 카드가 두 장이 되지 않는다', r[0] == '같은 이름의 카드가 이미 있습니다' and r[1] and r[2]['me'] == ['세대주', '장년부', '가상인', '가상묘'] and r[2]['fam'] == ['가상계/세대주/남/장년부', '가상축/배우자/여/장년부'] and r[3] == 1 and r[4] == 1 and r[5] == '010-0000-2468' and r[6] == ['가상인/세대주/남/장년부', '가상묘/배우자/여/장년부'] and r[7] == ['가상축/배우자/여', 'far:가상인/아버지/남[본가]', 'far:가상묘/어머니/여[본가]'], r)

    section('배우자의 카드도 주인 기준: 시어머니 · 친정아버지')
    d = ev("(async () => { " + F_MK + """ const h = nh(), hu = mk(h, { name: '가상남', rel: '세대주', sex: '남', birth: '1970-03-12', dept: '장년부' }), wi = mk(h, { name: '가상처', rel: '배우자', sex: '여', birth: '1972-08-30', dept: '장년부' }, 1), k = mk(h, { name: '가상자', rel: '아들', sex: '남', birth: '2000-07-19', dept: '청년부' }, 2);
      reindex(); S.side = 'a'; go('card'); await openHouse(h.id, wi.id); return { hu: hu.id, wi: wi.id, k: k.id, h: h.id }; })()""")
    v = f_rows(False); page.click('[data-act="edit"]'); e = f_rows(False)
    f_new('가상시모', '시어머니'); f_new('가상친부', '아버지')
    page.keyboard.press('Control+s')
    r = [toast('저장했습니다.'), ev("hid => famOf(hid).map(p => [p.name, p.rel, p.sex].join('/'))", d['h']), f_rows(False)]
    ok('아내의 카드: 볼 때와 고칠 때가 같고, 시어머니 → 세대주의 "모", 친정아버지 → "장인"으로 저장된다 — 화면에는 적은 말 그대로', v == e and r[0] and '가상시모/모/여' in r[1] and '가상친부/장인/남' in r[1] and '가상시모/시어머니/여' in r[2] and '가상친부/아버지/남' in r[2], (v, e, r))

    section('주인 기준으로 적기의 안전장치: 어린 자녀의 카드 · 부서 계정')
    y = ev("(async () => { " + F_MK + """ const h = nh(), k = mk(h, { name: '가상초', rel: '자녀', sex: '남', birth: (YEAR() - 9) + '-03-02', dept: '초등부' }); reindex(); S.side = 'e'; go('card'); await openHouse(h.id, k.id); return { k: k.id, n: DB.people.length }; })()""")
    page.click('[data-act="edit"]'); rid = f_new('가상엄마', '배우자', sex='여')
    page.keyboard.press('Control+s')
    r = [toast('가상초님 기준으로 적습니다'), ev('S.editing'), ev('DB.people.length') - y['n'], page.input_value(f'[data-b="p|{rid}|rel"]')]
    ok('어린 자녀의 카드에 "배우자"라고 적으면(예전처럼 세대주 기준으로 적은 것) 세대주로 만들지 않고 "아버지 · 어머니로 적어 주세요"라고 알린다', r == [True, True, 0, '배우자'], r)
    setv(f'[data-b="p|{rid}|rel"]', '어머니'); page.keyboard.press('Control+s')
    r = [toast('저장했습니다.'), f_info(y['k']), f_rows(False)]
    ok('"어머니"로 고쳐 적으면: 부모 카드가 없던 가정에 어머니가 세대주로 들어가고 아이는 자녀 그대로 — 화면에는 어머니', r[0] and r[1]['me'][0] == '자녀' and sorted(r[1]['fam']) == sorted(['가상엄마/세대주/여/', '가상초/자녀/남/초등부']) and r[2] == ['가상엄마/어머니/여'], r)
    page.click('[data-act="edit"]'); rid = f_new('가상아빠', '아버지')
    r = ev("(() => { const was = ME.all; ME.all = false; let back; try { back = relPrep(S.draft); } finally { ME.all = was; } const t = document.querySelector('#toast').textContent; document.querySelector('#toast').className = ''; return [back === false, t.includes('전체 계정에서 가족 줄에 적습니다'), S.draft.fam.find(p => p.name === '가상아빠').rel]; })()")
    ok('부서 계정은 부모 · 조부모를 가족 줄에 적지 않는다(기타 칸에 적으라고 알린다 — 요약으로만 보이는 세대주 옆에 배우자로 잘못 들어가지 않게)', r == [True, True, '아버지'], r)
    page.click('[data-act="cancel"]'); modal('버리기')

    section('같은 분이 두 번 적힌 경우: 카드에서 손으로 합치기 · ☰ → 정리 → 가정 합치기 도우미가 찾아 준다 (2026-12-20 교역자 원칙 3 · "이렇게 겹치는 가정은 중복 정리 못하나요?")')
    f_cands = lambda: ev("mergeCands().map(x => x.twin ? 'twin:' + x.twin.map(id => IDX.person.get(id).name).join('=') + (x.sure ? '' : '?') : x.dup ? 'dup:' + houseName(x.to) + '<' + x.dup.pairs.map(p => IDX.person.get(p[0]).name).join('+') : 'mv')")
    c0 = [x for x in f_cands() if x != 'mv']
    g = ev("(async () => { " + F_MK + """ const h = nh(), hu = mk(h, { name: '가상길', rel: '세대주', sex: '남', birth: '1950-02-11', dept: '장년부' }), w1 = mk(h, { name: '가상순A', rel: '배우자', sex: '여', birth: '1952-06-14', office: '서리집사', dept: '장년부' }, 1), w2 = mk(h, { name: '가상순', rel: '배우자', sex: '여', office: '집사', phone: '010-0000-1111', dept: '장년부' }, 2), k = mk(h, { name: '가상들', rel: '아들', sex: '남', dept: '장년부' }, 3);
      const hx = nh(), x1 = mk(hx, { name: '가상쌍', rel: '세대주', sex: '남', birth: '1960-01-01', dept: '장년부' }), x2 = mk(hx, { name: '가상쌍', rel: '아들', sex: '남', birth: '1990-01-01', dept: '장년부' }, 1), x3 = mk(hx, { name: '가상겹', rel: '딸', sex: '여', dept: '장년부' }, 2), x4 = mk(hx, { name: '가상겹B', rel: '며느리', sex: '여', dept: '장년부' }, 3);   // 관계가 다르게 적힌 같은 이름(부모와 자녀로 이어진 두 줄은 내지 않는다 — 17차 발견 482)
      const h1 = nh(), a1 = mk(h1, { name: '가상현', rel: '배우자', sex: '여', birth: '1986', dept: '장년부' }), a2 = mk(h1, { name: '가상진', rel: '아들', sex: '남', birth: '1989-04-17', dept: '청년부', phone: '010-0000-1357' }, 1);
      const h2 = nh(), b1 = mk(h2, { name: '가상진', rel: '세대주', sex: '남', dept: '장년부' }), b2 = mk(h2, { name: '가상현', rel: '배우자', sex: '여', dept: '장년부' }, 1);
      DB.visits.push(Object.assign(V0(h1.id), { date: '2026-11-01', note: '가상 심방' }));
      reindex(); S.side = 'a'; go('card'); await openHouse(h.id, hu.id); return { h: h.id, hu: hu.id, w1: w1.id, w2: w2.id, hx: hx.id, h1: h1.id, h2: h2.id, n: DB.people.length }; })()""")
    c1 = [x for x in f_cands() if x not in c0 and x != 'mv']
    ok('도우미가 찾는 것: 한 가정의 두 줄(이름 끝의 A만 다름) · 관계가 다르게 적힌 같은 이름(근거 약함 ?) · 같은 부부가 두 가정에 — 생년월일이 어긋나는 같은 이름(아버지와 아들)은 내지 않는다', len(c1) == 3 and 'twin:가상순A=가상순' in c1 and ('twin:가상겹=가상겹B?' in c1 or 'twin:가상겹B=가상겹?' in c1) and 'dup:가상진<가상현+가상진' in c1, c1)
    page.get_by_role('button', name='정리').click(); page.get_by_text('가족 줄 합치기(같은 분이 두 줄)').click(); page.wait_for_selector('#tw-go')
    v = ev("[document.querySelector('#tw-a').selectedOptions[0].textContent, document.querySelector('#tw-b').selectedOptions[0].textContent]")
    page.select_option('#tw-b', g['w1']); page.click('#tw-go'); t1 = toast('서로 다른 두 줄을 골라 주세요.')
    page.select_option('#tw-b', g['w2']); page.click('#tw-go')
    r = [toast('한 줄로 합쳤습니다.'), ev("hid => famOf(hid).map(p => [p.name, p.rel, p.birth, p.office, p.phone].join('/'))", g['h'])]
    ok('카드 → 정리 ▾ → 가족 줄 합치기: 같은 분으로 보이는 두 줄이 미리 골라져 있고(생년월일이 적힌 줄을 남긴다), 같은 줄 둘을 고르면 받지 않는다 · 합치면 한 줄이 남고 빈 칸(휴대폰)이 채워진다', v[0].startswith('가상순A') and v[1].startswith('가상순 ') and t1 and r == [True, ['가상길/세대주/1950-02-11//', '가상순A/배우자/1952-06-14/서리집사/010-0000-1111', '가상들/아들///']], (v, t1, r))
    go_data(); page.click('[data-act="d-cands"]'); page.wait_for_selector('#pv-cands .cand')
    t = page.inner_text('#pv-cands')
    ok('가정 합치기 도우미 목록에 두 가지가 보인다: "같은 분이 두 줄"(근거가 약하면 그렇게 적는다) · "같은 식구가 두 가정에"(합치면 뒤의 가정은 없어진다)', '가상 가정에 같은 분이 두 줄' not in t and '에 같은 분이 두 줄: 가상겹' in t and '근거가 약합니다' in t and '같은 식구가 두 가정에 적혀 있습니다: 가상현 · 가상진' in t and '뒤의 가정은 없어집니다' in t, t[:600])
    page.locator('#pv-cands .cand', has_text='가상겹').locator('[data-act="d-twin-x"]').click()
    x1 = [toast('다른 사람으로 두었습니다'), any('가상겹' in x for x in f_cands())]
    page.locator('#pv-cands .cand', has_text='같은 식구가 두 가정에').locator('[data-act="d-dupjoin"]').click()
    r = [toast('한 장씩 합쳤습니다'), ev("o => ({ fam: famOf(o.h2).map(p => [p.name, p.rel, p.birth, p.phone, p.dept, p.pa || p.ma ? 'par' : ''].join('/')), gone: !IDX.house.get(o.h1) || !famOf(o.h1).length, vis: (IDX.vis.get(o.h2) || []).length, n: DB.people.length })", g), [x for x in f_cands() if x != 'mv' and x not in c0]]
    ok('"다른 사람"으로 두면 다시 권하지 않는다 · "한 가정으로 합치기": 겹치던 두 분이 한 장씩만 남고(빈 칸 채움) 빈 가정은 없어지며 심방 기록은 옮겨진다 — 부부를 부모 · 자녀로 잇지 않는다', x1 == [True, False] and r[0] and r[1] == {'fam': ['가상진/세대주/1989-04-17/010-0000-1357/장년부/', '가상현/배우자/1986//장년부/'], 'gone': True, 'vis': 1, 'n': g['n'] - 3} and r[2] == [], (x1, r))
    k = ev("(async () => { " + F_MK + """ const h1 = nh(), fa = mk(h1, { name: '가상본', rel: '세대주', sex: '남', birth: '1961-02-14', dept: '장년부' }), mo = mk(h1, { name: '가상내', rel: '배우자', sex: '여', birth: '1964-09-23', dept: '장년부' }, 1);
      const h2 = nh(), d = mk(h2, { name: '가상녀', rel: '딸', sex: '여', birth: '1995', dept: '청년부' }), f2 = mk(h2, { name: '가상본', rel: '아버지', sex: '남' }, 1), m2 = mk(h2, { name: '가상내', rel: '어머니', sex: '여' }, 2);
      reindex(); const x = mergeCands().find(c => c.dup && c.to === h1.id); const n = x ? await dupHouseJoin(x.dup) : -1; return { n, d: d.id, h1: h1.id, h2: h2.id }; })()""")
    r = [k['n'], f_info(k['d']), len(f_info(ev("hid => famOf(hid)[0].id", k['h1']))['fam'])]
    ok('청년의 카드에 손으로 적어 따로 생긴 "아버지 · 어머니" 줄(부모 가정과 겹침)을 합치면: 그 줄은 부모 가정의 카드로 합쳐지고, 혼자 남은 미혼 자녀는 부모 가정의 딸로 들어간다(부모 카드도 이어 둔다) — 빈 가정은 없어진다', r[0] == 2 and r[1]['me'] == ['딸', '청년부', '가상본', '가상내'] and r[1]['fam'] == ['가상본/세대주/남/장년부', '가상내/배우자/여/장년부', '가상녀/딸/여/청년부'] and r[2] == 3 and ev("!IDX.house.get('%s')" % k['h2']), r)
    j = ev("(async () => { " + F_MK + """ const h1 = nh(), fa = mk(h1, { name: '가상옹', rel: '세대주', sex: '남', birth: '1940-01-01', dept: '장년부' }), k1 = mk(h1, { name: '가상손', rel: '아들', sex: '남', dept: '장년부' }, 1);
      const h2 = nh(), k2 = mk(h2, { name: '가상손', rel: '세대주', sex: '남', birth: '1970-02-02', dept: '장년부' }), w2 = mk(h2, { name: '가상며', rel: '배우자', sex: '여', dept: '장년부' }, 1);
      reindex(); S.side = 'a'; go('card'); await openHouse(h1.id, k1.id); return { fa: fa.id, k1: k1.id, k2: k2.id, h1: h1.id, h2: h2.id, n: DB.people.length }; })()""")
    page.get_by_role('button', name='정리').click(); page.get_by_text('가상손 — 다른 가정의 같은 분 카드와 합치기').click(); page.wait_for_selector('#pk-q')
    page.fill('#pk-q', '가상손'); page.click('#pk-list [data-pk="%s"]' % j['k2']); page.wait_for_selector('#modal h2:has-text("같은 분으로 합칠까요")'); modal('합치기')
    r = [toast('같은 분으로 합쳤습니다'), ev('DB.people.length') - j['n'], f_info(j['k2']), f_rows(), ev('S.hid') == j['h1']]
    ok('카드 → 정리 ▾ → 다른 가정의 같은 분 카드와 합치기: 아버지 집에 따로 생긴 아들 줄이 없어지고, 자기 가정의 카드가 아버지 카드와 이어진다(아버지 카드에는 "분가"로 보인다)', r[0] and r[1] == -1 and r[2]['me'][:3] == ['세대주', '장년부', '가상옹'] and len(r[2]['fam']) == 2 and r[3] == ['far:가상손/아들/남[분가]'] and r[4], r)

    m3 = ev("(async () => { " + F_MK + """ const h = nh(), fa = mk(h, { name: '가상조', rel: '세대주', sex: '남', birth: '1945-01-01', dept: '장년부' }), mo = mk(h, { name: '가상비', rel: '배우자', sex: '여', birth: '1948-01-01', dept: '장년부' }, 1), so = mk(h, { name: '가상식', rel: '아들', sex: '남', birth: '1975-01-01', dept: '장년부' }, 2), dl = mk(h, { name: '가상느', rel: '며느리', sex: '여', birth: '1977-01-01', dept: '장년부' }, 3), gs = mk(h, { name: '가상손자', rel: '손자', sex: '남', birth: '2005-01-01', dept: '청년부' }, 4);
      gs.pa = so.id; reindex(); S.side = 'a'; go('card'); await openHouse(h.id, so.id); return { fa: fa.id, so: so.id, h: h.id, nh: DB.houses.length }; })()""")
    page.get_by_role('button', name='정리').click(); page.get_by_text('가상식 — 새 가정으로 분가').click(); page.wait_for_selector('#modal:not([hidden])')
    t = page.inner_text('#modal .modal-body'); modal('분가')
    r = [t, toast('분가했습니다'), f_info(m3['so']), f_info(m3['fa'])['fam'], f_rows(), ev('DB.houses.length') - m3['nh']]
    ok('정리 ▾ → 새 가정으로 분가: 며느리 · 손주로 적혀 있던 그분의 배우자 · 자녀가 함께 가고(새 가정에서는 배우자 · 아들), 아버지 · 어머니 카드가 이어진다 — 본가에는 부모만 남는다', '가상느 · 가상손자' in r[0] and '함께 옮깁니다' in r[0] and r[1] and r[2]['me'] == ['세대주', '장년부', '가상조', '가상비'] and r[2]['fam'] == ['가상식/세대주/남/장년부', '가상느/배우자/여/장년부', '가상손자/아들/남/청년부'] and r[3] == ['가상조/세대주/남/장년부', '가상비/배우자/여/장년부'] and r[4][-2:] == ['far:가상조/아버지/남[본가]', 'far:가상비/어머니/여[본가]'] and r[5] == 1, r)

    section('별세 → 소천 · 찾기 쉬운 자리에서 바꾸기 · 교육부 카드의 학교 · 직장 칸 (2026-12-20 교역자)')
    p = ev("(async () => { const p = DB.people.find(p => p.status === '재적' && p.rel === '세대주' && p.dept === '장년부' && famOf(p.hid).length > 1 && !p.name.startsWith('가상')); S.side = 'a'; go('card'); await openHouse(p.hid, p.id); return { id: p.id, name: p.name }; })()")
    page.get_by_role('button', name='정리').click(); page.get_by_text(p['name'] + ' — 소천', exact=True).click(); page.wait_for_selector('#so-date')
    setv('#so-date', '2026-02-30'); modal('소천으로 바꾸기'); bad = page.is_visible('#modal') and '없는 날짜' in page.inner_text('#so-hint')
    setv('#so-date', '2026-12-01'); modal('소천으로 바꾸기')
    r = [bad, toast('소천으로 바꿨습니다'), ev("(p => [p.status, p.statusDate])(IDX.person.get('%s'))" % p['id']), '✝' in page.inner_text('#card-title'), '✝ 소천 2026-12-01' in page.inner_text('#card-chips')]
    if page.is_visible('.hd-pick'): modal('그대로 두기')
    ok('카드 → 정리 ▾ → "○○○ — 소천": 없는 날짜는 받지 않고, 날짜를 적으면 상태 · 날짜가 바뀌며 이름 앞에 ✝', r == [True, True, ['소천', '2026-12-01'], True, True], r)
    r = ev("(p => { const d = personDoc(p), old = d.status, q = Object.assign(P0(), d, { id: 'zz-test', hid: p.hid }); DB.people.push(q); reindex(); const now = q.status; DB.people = DB.people.filter(x => x !== q); reindex(); return [old !== '소천' && old.length === 2, now, STATUSES.includes('소천'), STATUSES.includes(old), stIn(old), [...document.querySelectorAll('.kmng [data-b$=\"|status\"] option')].map(o => o.textContent).join()]; })(IDX.person.get('%s'))" % p['id'])
    ok('말은 "소천" — 고르는 목록에도 소천. 서버에 올리는 값은 전처럼 예전 말(열어 둔 옛 화면이 재적으로 되돌리지 않게)이고, 예전 말로 저장된 것(서버 · 옛 백업 · 엑셀)은 읽을 때 소천이 된다', r == [True, '소천', True, False, '소천', '재적,이명,전출,소천,제적,보관,비교인,타교인'], r)
    q = ev("(async () => { const p = DB.people.find(p => p.status === '재적' && p.rel === '배우자' && p.dept === '장년부' && !p.name.startsWith('가상')); await openHouse(p.hid, p.id); return { id: p.id }; })()")
    page.wait_for_function("id => S.mid === id", arg=q['id'])
    page.click('[data-act="edit"]'); setv(f'[data-b="p|{q["id"]}|statusNote"]', '소천')
    r = ev("id => [S.draft.fam.find(x => x.id === id).status, document.querySelector(`[data-b=\"p|${id}|status\"]`).value, !!S.draft.fam.find(x => x.id === id).statusDate, document.querySelector('#card-title').textContent.includes('✝')]", q['id'])
    ok('고칠 때 "사유" 칸에 소천이라고 적으면 교적 상태도 소천으로 바뀐다(전에는 사유에 적어도 변동이 없었다). 날짜는 비워 둔다', r == ['소천', '소천', False, True], r)
    page.click('[data-act="cancel"]'); modal('버리기')
    ev("(async () => { const p = DB.people.find(p => p.dept === '청년부' && p.status === '재적' && !p.name.startsWith('가상')); S.side = 'e'; go('card'); await openHouse(p.hid, p.id); })()")
    page.wait_for_selector('.kform .kwx')
    wq = "(() => { const R = s => document.querySelector(s).getBoundingClientRect(), sc = document.querySelector('.kform [data-b$=\"|school\"]').closest('.kv').getBoundingClientRect(), jb = document.querySelector('.kform [data-b$=\"|job\"]').closest('.kv').getBoundingClientRect(), ph = document.querySelector('.kform [data-b$=\"|phone\"]').closest('.kv').getBoundingClientRect(); return [Math.round(sc.width), Math.round(jb.width), Math.round(R('.kform > .kl').width) - Math.round(R('.kwx .kl').width), Math.round(jb.right) - Math.round(ph.right), Math.round(sc.height) - Math.round(ph.height), Math.round(sc.left), Math.round(jb.left)]; })()"
    w1 = ev(wq); page.click('[data-act="edit"]'); w2 = ev(wq); page.click('[data-act="cancel"]')
    ok('교육부 카드: 학교 칸과 직장 칸의 너비가 같다(이름표 칸 너비 · 줄의 오른쪽 끝 · 높이는 위 줄과 같다) — 볼 때와 고칠 때 같은 자리', abs(w1[0] - w1[1]) <= 1 and w1[0] > 150 and w1[2:5] == [0, 0, 0] and w1 == w2, (w1, w2))
    page.set_viewport_size({'width': 390, 'height': 800}); page.wait_for_timeout(200)
    m = ev("(() => { const a = document.querySelector('.kform [data-b$=\"|school\"]').closest('.kv').getBoundingClientRect(), b = document.querySelector('.kform [data-b$=\"|job\"]').closest('.kv').getBoundingClientRect(), n = document.querySelector('.kform [data-b$=\"|phone\"]').closest('.kv').getBoundingClientRect(); return [Math.round(a.left) === Math.round(n.left), Math.round(b.left) === Math.round(n.left), Math.round(a.width) === Math.round(n.width), b.top > a.top, document.documentElement.scrollWidth <= innerWidth]; })()")
    ok('휴대폰(좁은 화면)에서는 학교 · 직장이 다른 칸처럼 한 줄에 하나씩 편다', m == [True, True, True, True, True], m)
    page.set_viewport_size({'width': 1440, 'height': 900})
    ctx.close()

    # ══ 17차 검토(GPT) — 손으로 적는 흐름을 끝까지: 미리 골라 두지 않기 · 분가 뒤의 심방 · 관계 말 · 소천 (2026-12-21)
    # 새 체험판에서. GPT가 9e3d5b0를 실제로 써 보며 찾은 79건(438~516) 가운데 고친 것을 '저장 직전의 줄 → 저장 뒤 주인의 말 → 상대 카드 → 다시 읽은 값'까지 따라간다
    ctx = new_ctx()
    page = ctx.new_page()
    watch(page)
    ev = page.evaluate
    page.goto(BASE + '/?demo=1')
    page.wait_for_selector('#app:not([hidden])')
    f_last = lambda: ev("(() => { const e = document.querySelector('#toast'); return e.className.includes('show') ? e.textContent : ''; })()")
    f_open = lambda hid, pid: (ev("([h, p]) => openHouse(h, p)", [hid, pid]), page.wait_for_function("id => S.mid === id && !S.editing", arg=pid))
    f_fam = lambda hid: ev("hid => famOf(hid).map(p => [p.name, p.rel, p.sex, p.dept].join('/'))", hid)
    ev("S.side = 'a'; S.fDept = ''; go('card')")

    section('먼저 고칠 다섯 가지: 가족 줄 합치기의 기본 선택 · 이름만 같은 카드 · 분가 뒤 심방 · 본인 관계를 고친 저장 · 사유 칸의 "소천" (17차 발견 438~442)')
    a = ev("(async () => { " + F_MK + """ const h = nh(), p = mk(h, { name: '가상한', rel: '세대주', sex: '남', birth: '1960-01-01', dept: '장년부' }), w = mk(h, { name: '가상두', rel: '배우자', sex: '여', birth: '1962-02-02', dept: '장년부' }, 1); reindex(); await openHouse(h.id, p.id); return { h: h.id, p: p.id, w: w.id }; })()""")
    ev("([h, p]) => { twinMerge(h, p); }", [a['h'], a['p']]); page.wait_for_selector('#tw-go')
    r = [page.input_value('#tw-a') == a['p'], page.input_value('#tw-b')]
    page.click('#tw-go'); r.append(toast('없앨 줄을 골라 주세요'))
    page.select_option('#tw-b', a['w']); r.append(page.inner_text('#tw-hint')); page.click('#tw-x')
    ok('가족 줄 합치기: 같은 분으로 보이는 짝이 없으면 "없앨 줄"이 비어 있고(멀쩡한 부부가 골라져 있지 않다), 고르지 않으면 합치지 않는다 · 이름이 다른 두 줄을 고르면 알린다', r[0] and r[1] == '' and r[2] and '이름이 다릅니다' in r[3] and len(f_fam(a['h'])) == 2, r)
    b = ev("(async () => { " + F_MK + """ const h = nh(), fa = mk(h, { name: '가상세', rel: '세대주', sex: '남', birth: '1940-01-01', dept: '장년부' });
      const h2 = nh(), x = mk(h2, { name: '가상네', rel: '세대주', sex: '남', birth: '1968-03-03', dept: '장년부', phone: '010-0000-1357' }), xw = mk(h2, { name: '가상닷', rel: '배우자', sex: '여', dept: '장년부' }, 1);
      const h3 = nh(), y = mk(h3, { name: '가상엿', rel: '세대주', sex: '남', birth: '1971-05-05', dept: '장년부' }); const v = V0(h3.id); v.date = '2026-01-05'; v.text = '가상 심방'; DB.visits.push(v);
      reindex(); await openHouse(h.id, fa.id); return { h: h.id, fa: fa.id, x: x.id, y: y.id, h2: h2.id, h3: h3.id, n: DB.people.length }; })()""")
    page.click('[data-act="edit"]'); f_new('가상네', '아들', birth='1968-03-03'); f_new('가상엿', '아들', phone='010-0000-0000')
    page.keyboard.press('Control+s'); page.wait_for_selector('#sm-go')
    t = f_sm()
    ok('같은 분인지 묻는 창: 생년월일까지 같은 카드는 미리 골라 두고(가족이 있는 세대주 → 잇기), 이름만 같은 카드는 골라 두지 않는다', t == [['가상네', 'link', ',link,new'], ['가상엿', '', ',link,move,new']], t)
    f_pick('가상엿', 'new'); page.click('#sm-go')
    r = [toast('저장했습니다.'), ev('DB.people.length') - b['n'], f_info(b['x'])['me'][2], f_info(b['y'])['fam'], len(f_fam(b['h']))]
    ok('"다른 분"으로 고르면 이름만 같은 카드는 그대로(가정 · 심방이 옮겨지지 않는다) · 생년월일이 같은 아들은 아버지 카드와 이어진다', r == [True, 1, '가상세', ['가상엿/세대주/남/장년부'], 2] and ev("h => (IDX.vis.get(h) || []).length", b['h3']) == 1, r)
    c = ev("(async () => { " + F_MK + """ const h = nh({}), fa = mk(h, { name: '가상칠', rel: '세대주', sex: '남', birth: '1960-01-01', dept: '장년부' }), mo = mk(h, { name: '가상팔', rel: '배우자', sex: '여', birth: '1962-02-02', dept: '장년부' }, 1), k = mk(h, { name: '가상구', rel: '딸', sex: '여', birth: '1992-05-05', dept: '청년부' }, 2);
      const hv = V0(h.id); hv.date = '2025-03-03'; hv.text = '본가 심방'; DB.visits.push(hv);
      const h2 = nh(), s = mk(h2, { name: '가상열', rel: '세대주', sex: '남', birth: '1990-07-07', dept: '청년부' }); h2.address = '가상시 새봄로 9'; const v = V0(h2.id); v.date = '2026-02-02'; v.text = '혼자 살던 집 심방'; DB.visits.push(v);
      reindex(); await openHouse(h.id, k.id); return { h: h.id, fa: fa.id, k: k.id, s: s.id, h2: h2.id }; })()""")
    page.click('[data-act="edit"]'); setv(own('rel'), '자녀'); f_new('가상열', '배우자', birth='1990-07-07')
    page.keyboard.press('Control+s'); page.wait_for_selector('#sm-go')
    t = f_sm(); page.click('#sm-go'); page.wait_for_function("() => document.querySelector('#modal h2') && document.querySelector('#modal h2').textContent.includes('분가')")
    t2 = [modal_title(), page.inner_text('#modal .modal-body')]
    ok('본인의 "세대주와의 관계"를 딸 → 자녀로 고치면서 배우자를 적어도 배우자는 배우자다(전에는 부모로 저장됐다 — 441) · 혼자 살던 배우자는 "옮겨 오기"가 골라져 있고, 분가 창이 심방 기록의 갈 곳을 알려 준다', t == [['가상열', 'move', ',move,new']] and t2[0] == '가상구님 — 새 가정으로 분가합니다' and '부모 카드(가상칠 · 가상팔)' in t2[1] and '심방 기록은 가상칠 가정에 남습니다' in t2[1] and '가상열님 가정의 심방 기록 1건은 새 가정으로' in t2[1], (t, t2))
    modal('계속 적기')
    r = [ev('S.editing'), f_rows(False), ev("IDX.person.get('%s').hid === '%s'" % (c['s'], c['h2']))]
    ok('"계속 적기": 데려온 배우자 줄이 적은 말(배우자) 그대로 남고, 아직 아무것도 옮겨지지 않았다', r[0] and r[1][:2] == ['가상칠/아버지/남', '가상팔/어머니/여'] and '가상열/배우자/' in r[1] and r[2], r)
    page.keyboard.press('Control+s'); page.wait_for_function("() => document.querySelector('#modal h2') && document.querySelector('#modal h2').textContent.includes('분가')")
    t3 = modal_title(); modal('분가하고 저장')
    r = [toast('새 가정으로 분가했습니다 — 부모 카드(가상칠 · 가상팔)와 이어 두었습니다'), f_info(c['k']), f_fam(c['h']), ev("o => { const k = IDX.person.get(o.k); return [(IDX.vis.get(k.hid) || []).map(v => v.text), (IDX.vis.get(o.h) || []).map(v => v.text), !IDX.house.get(o.h2) || !famOf(o.h2).length]; }", c)]
    ok('다시 저장해도 분가 창이 또 나온다(전에는 사라지고 부모 집에 배우자가 둘이 됐다 — 453) · 분가: 새 가정에 부부, 본가에는 부모만', t3 == '가상구님 — 새 가정으로 분가합니다' and r[0] and r[1]['me'] == ['세대주', '장년부', '가상칠', '가상팔'] and r[1]['fam'] == ['가상구/세대주/여/장년부', '가상열/배우자/남/장년부'] and r[2] == ['가상칠/세대주/남/장년부', '가상팔/배우자/여/장년부'], r)
    ok('혼자 살던 배우자 가정의 심방 기록은 새 가정으로, 본가의 심방 기록은 본가에 그대로(전에는 배우자의 심방이 부모 집으로 갔다 — 440)', r[3] == [['혼자 살던 집 심방'], ['본가 심방'], True], r[3])
    d = ev("(async () => { " + F_MK + """ const h = nh(), p = mk(h, { name: '가상백', rel: '세대주', sex: '남', birth: '1950-01-01', dept: '장년부' }); reindex(); await openHouse(h.id, p.id); return { h: h.id, p: p.id }; })()""")
    page.click('[data-act="edit"]')
    st = lambda: [page.input_value(own('status')), page.input_value(own('statusDate'))]
    setv(own('statusNote'), '소천하신 아버지를 모심'); r = [st()]
    setv(own('statusNote'), '소천'); r.append(st())
    setv(own('statusNote'), '소천 예정'); r.append(st())
    today = ev('today()')
    ok('사유 칸: 글이 통째로 "소천"일 때만 교적 상태가 소천으로 바뀌고(날짜는 빈 채), 글을 고치면 저절로 바꾼 상태 · 날짜도 되돌아온다 — "소천하신 아버지를 모심" · "소천 예정"은 이분의 상태가 아니다(442)', r == [['재적', ''], ['소천', ''], ['재적', '']], r)
    page.keyboard.press('Control+s')
    r = [toast('변동일 · 사유는 교적 상태가 이명 · 전출 · 소천 · 제적일 때 적습니다'), ev('S.editing'), page.input_value(own('statusNote'))]
    ok('재적인 채로 사유를 적어 저장하면 저장하지 않고 알린다 — 적은 글은 그대로 남는다(전에는 "저장했습니다" 뒤에 사라졌다 — 485)', r == [True, True, '소천 예정'], r)
    page.click('[data-act="cancel"]'); modal('버리기')

    section('관계 말: 부모 줄이 없는 가정의 형제 · 배우자의 형제 · 한쪽 부모만 있는 가정의 조부모 · 성별과 어긋나는 말 (17차 발견 443~452)')
    e = ev("(async () => { " + F_MK + """ const h = nh(), k = mk(h, { name: '가상동', rel: '딸', sex: '여', birth: '2001-03-03', dept: '청년부' }); reindex(); S.side = 'e'; await openHouse(h.id, k.id); return { h: h.id, k: k.id }; })()""")
    page.click('[data-act="edit"]'); rid = f_new('가상서', '오빠', birth='1999-02-02'); save()
    r = [f_fam(e['h']), f_rows(False), page.inner_text('#kinsum')]
    x = ev("n => DB.people.find(p => p.name === n).id", '가상서'); f_open(e['h'], x); r.append(f_rows(False))
    ok('부모 줄이 없는 가정에 오빠를 적으면: 저장은 아들 · 딸(세대주 기준 자리), 두 카드에서 서로 오빠 · 여동생으로 보이고 가족 관계에도 나온다(전에는 "이어진 가족이 없습니다" — 443)', r[0] == ['가상서/아들/남/청년부', '가상동/딸/여/청년부'] and r[1] == ['가상서/오빠/남'] and '이어진 가족이 없습니다' not in r[2] and r[3] == ['가상동/여동생/여'], r)
    g = ev("(async () => { " + F_MK + """ const h = nh(), fa = mk(h, { name: '가상남', rel: '세대주', sex: '남', birth: '1970-01-01', dept: '장년부' }), w = mk(h, { name: '가상북', rel: '배우자', sex: '여', birth: '1972-02-02', dept: '장년부' }, 1); reindex(); S.side = 'a'; go('card'); await openHouse(h.id, w.id); return { h: h.id, fa: fa.id, w: w.id }; })()""")
    page.click('[data-act="edit"]'); f_new('가상중', '오빠', birth='1969-09-09'); f_new('가상앙', '아버지', birth='1940-04-04'); f_new('가상위', '시어머니', birth='1945-05-05'); save()
    r = [sorted(f_fam(g['h'])), f_rows(False)]
    f_open(g['h'], g['fa']); r.append(f_rows(False))
    ok('아내의 카드에 적은 오빠 · 아버지 · 시어머니: 세대주 기준으로 처남 · 장인 · 모로 저장되고(전에는 오빠가 남편의 형제로 셈됐다 — 444), 아내의 카드에는 오빠 · 아버지 · 시어머니, 남편의 카드에는 처남 · 장인 · 모로 보인다', r[0] == sorted(['가상남/세대주/남/장년부', '가상북/배우자/여/장년부', '가상중/처남/남/장년부', '가상앙/장인/남/장년부', '가상위/모/여/장년부']) and sorted(r[1]) == sorted(['가상남/배우자/남', '가상앙/아버지/남', '가상위/시어머니/여', '가상중/오빠/남']) and sorted(r[2]) == sorted(['가상북/배우자/여', '가상위/모/여', '가상앙/장인/남', '가상중/처남/남']), r)
    m = ev("(async () => { " + F_MK + """ const h = nh(), mo = mk(h, { name: '가상하', rel: '세대주', sex: '여', birth: '1975-01-01', dept: '장년부' }), k = mk(h, { name: '가상좌', rel: '아들', sex: '남', birth: '2003-03-03', dept: '청년부' }, 1); reindex(); S.side = 'e'; await openHouse(h.id, k.id); return { h: h.id, mo: mo.id, k: k.id }; })()""")
    page.click('[data-act="edit"]'); f_new('가상우', '할아버지', birth='1945-01-01'); f_new('가상전', '외할머니', birth='1948-08-08'); save()
    r = [sorted(f_fam(m['h'])), sorted(f_rows(False))]
    ok('어머니만 있는 가정의 아들 카드에 할아버지 · 외할머니: 세대주(어머니) 기준으로 시부 · 모로 저장되고 아들의 카드에는 할아버지 · 외할머니로 보인다(전에는 할아버지가 적은 말 그대로 남아 증조부모로 셈됐다 — 445)', r[0] == sorted(['가상하/세대주/여/장년부', '가상좌/아들/남/청년부', '가상우/시부/남/장년부', '가상전/모/여/장년부']) and r[1] == sorted(['가상하/어머니/여', '가상우/할아버지/남', '가상전/외할머니/여']), r)
    page.click('[data-act="edit"]'); f_new('가상삼', '삼촌', birth='1973-03-03'); f_new('가상이', '이모', birth='1978-08-08'); save()
    r = [sorted(x for x in f_fam(m['h']) if '가상삼' in x or '가상이' in x), sorted(x.split('(')[0].split('/')[0] + '/' + x.split('/')[1].split('(')[0] for x in f_rows(False) if '가상삼' in x or '가상이' in x)]
    x = ev("n => DB.people.find(p => p.name === n).id", '가상삼'); f_open(m['h'], x); r.append([y for y in f_rows(False) if y.startswith('가상좌/')])
    ok('아들의 카드에 적은 삼촌 · 이모: 세대주(어머니) 기준으로 배우자의 형제(아버지의 생년월일을 몰라 위아래를 정하지 않음 — 595) · 자매로 저장되고 아들의 카드에는 삼촌 · 이모, 삼촌의 카드에는 조카로 보인다(전에는 적은 말 그대로 남고 상대 카드에는 "아들"로 보였다 — 449)', r == [['가상삼/배우자의 형제/남/장년부', '가상이/자매/여/장년부'], ['가상삼/삼촌', '가상이/이모'], ['가상좌/조카/남']], r)
    n = ev("(async () => { " + F_MK + """ const h = nh(), mo = mk(h, { name: '가상후', rel: '배우자', sex: '여', birth: '1975-01-01', dept: '장년부' }), k = mk(h, { name: '가상내', rel: '딸', sex: '여', birth: '2003-03-03', dept: '청년부' }, 1); reindex(); await openHouse(h.id, k.id); return { h: h.id, k: k.id }; })()""")
    page.click('[data-act="edit"]'); rid = f_new('가상외', '어머니'); page.keyboard.press('Control+s')
    r = [toast('어머니가 두 분이 됩니다'), ev('S.editing')]
    setv(f'[data-b="p|{rid}|rel"]', '아버지'); setv(f'[data-b="p|{rid}|sex"]', '여'); page.keyboard.press('Control+s')
    r += [toast('관계 "아버지"와 성별 "여"이 맞지 않습니다'), ev('S.editing'), len(f_fam(n['h']))]
    ok('세대주 줄 없이 어머니(배우자 줄)만 있는 가정에 어머니를 또 적으면 저장하지 않는다(446) · 관계 말과 성별이 어긋나면(아버지 + 여) 저장하지 않고 알린다(447)', r == [True, True, True, True, 2], r)
    page.click('[data-act="cancel"]'); modal('버리기')

    section('결혼 · 분가 · 옮기기: 관계가 빈 카드 · 세대주의 형제자매 · 며느리 · 정리 분가 · 한 명씩 옮겨 되돌리기 · 재혼 · 미혼 한부모 (17차 발견 450~462)')
    a = ev("(async () => { " + F_MK + """ const h = nh(), p = mk(h, { name: '가상가', rel: '', sex: '남', birth: '1985-01-01', dept: '장년부' }); reindex(); S.side = 'a'; go('card'); await openHouse(h.id, p.id); return { h: h.id, p: p.id }; })()""")
    page.click('[data-act="edit"]'); f_new('가상나', '아내'); save()
    r = f_fam(a['h'])
    ok('관계가 빈 채 혼자 있던 카드에 아내를 적으면 그분이 세대주가 되고(455), 아내는 성별 여 · 장년부로 들어간다(전에는 성별 · 소속이 비었다 — 451)', r == ['가상가/세대주/남/장년부', '가상나/아내/여/장년부'], r)
    b = ev("(async () => { " + F_MK + """ const h = nh(), hd = mk(h, { name: '가상다', rel: '세대주', sex: '남', birth: '1960-01-01', dept: '장년부' }), fa = mk(h, { name: '가상라', rel: '부', sex: '남', birth: '1935-01-01', dept: '장년부' }, 1), br = mk(h, { name: '가상마', rel: '동생', sex: '남', birth: '1965-05-05', dept: '장년부' }, 2), gk = mk(h, { name: '가상바', rel: '손녀', sex: '여', birth: '2015-05-05', dept: '초등부' }, 3);
      reindex(); await openHouse(h.id, br.id); return { h: h.id, hd: hd.id, fa: fa.id, br: br.id, gk: gk.id }; })()""")
    page.click('[data-act="edit"]')
    hint = page.inner_text('.famfoot'); f_new('가상사', '배우자', sex='여')
    page.keyboard.press('Control+s'); page.wait_for_function("() => document.querySelector('#modal h2') && document.querySelector('#modal h2').textContent.includes('분가')")
    t = page.inner_text('#modal .modal-body'); modal('분가하고 저장')
    r = [toast('새 가정으로 분가했습니다 — 부모 카드(가상라)'), f_info(b['br']), sorted(f_fam(b['h']))]
    ok('세대주의 동생 카드에 배우자를 적으면 그분의 배우자다 → 분가(전에는 세대주의 배우자로 저장됐다 — 456): 안내 글 · 창 · 저장이 같다. 그 집의 부(父) 줄이 부모 카드로 이어진다', '배우자 · 자녀로 적는 줄은 가상마님 기준' in hint and '부모 카드(가상라)' in t and r[0] and r[1]['me'] == ['세대주', '장년부', '가상라', ''] and r[1]['fam'] == ['가상마/세대주/남/장년부', '가상사/배우자/여/장년부'] and r[2] == sorted(['가상다/세대주/남/장년부', '가상라/부/남/장년부', '가상바/손녀/여/초등부']), (hint, t, r))
    f_open(b['h'], b['gk']); page.click('[data-act="edit"]'); rid = f_new('가상아', '아들', sex='남'); page.keyboard.press('Control+s')
    r = [toast('만 18세가 되지 않아 배우자 · 자녀를 적을 수 없습니다'), ev('S.editing')]
    setv(f'[data-b="p|{rid}|rel"]', '외삼촌'); page.keyboard.press('Control+s'); r.append(toast('세대주 가상다님 카드에서 적어 주세요'))
    ok('손녀(초등부)의 카드에 아들을 적으면 저장하지 않는다 · 그 카드에서 정할 수 없는 말(친손녀의 외삼촌)은 세대주 카드에서 적으라고 알린다', r == [True, True, True], r)
    page.click('[data-act="cancel"]'); modal('버리기')
    c = ev("(async () => { " + F_MK + """ const h = nh(), hd = mk(h, { name: '가상자', rel: '세대주', sex: '남', birth: '1950-01-01', dept: '장년부' }), w = mk(h, { name: '가상차', rel: '배우자', sex: '여', birth: '1952-02-02', dept: '장년부' }, 1), s1 = mk(h, { name: '가상카', rel: '아들', sex: '남', birth: '1978-03-03', dept: '장년부' }, 2), s2 = mk(h, { name: '가상타', rel: '아들', sex: '남', birth: '1981-04-04', dept: '장년부' }, 3), dl = mk(h, { name: '가상파', rel: '며느리', sex: '여', birth: '1980-05-05', dept: '장년부' }, 4);
      const g1 = mk(h, { name: '가상거', rel: '손녀', sex: '여', birth: '2008-06-06', dept: '중고등부', pa: s1.id }, 5), g2 = mk(h, { name: '가상너', rel: '손자', sex: '남', birth: '2010-07-07', dept: '초등부', ma: dl.id }, 6);
      reindex(); await openHouse(h.id, s1.id); return { h: h.id, hd: hd.id, s1: s1.id, s2: s2.id, dl: dl.id, g1: g1.id, g2: g2.id }; })()""")
    r = [ev("o => kinGraph().mate.has(o.dl)", c)]
    page.click('[data-act="card-menu"]'); page.locator('.popmenu button, .menu button', has_text='새 가정으로 분가').first.click(); page.wait_for_selector('#modal:not([hidden])')
    t = page.inner_text('#modal .modal-body'); modal('분가')
    r += [toast('분가했습니다'), f_info(c['s1'])['fam'], ev("o => [kinGraph().mate.has(o.dl), IDX.person.get(o.dl).hid === o.h, IDX.person.get(o.g2).hid === o.h, kinOf(o.s2).some(x => x.p.id === o.dl && x.kind === 'mate')]", c)]
    ok('아들이 둘인 집의 며느리(짝이 적혀 있지 않음): 정리 → 분가에서 아버지가 이어진 손녀만 함께 가고, 며느리와 어머니 쪽만 이어진 손자는 그대로 둔다고 창이 알린다(459) · 분가 뒤에도 며느리가 남은 아들의 배우자로 정해지지 않는다(460)', r[0] is False and '가상거' in t and '며느리 가상파님은 누구의 배우자인지 적혀 있지 않아 그대로 둡니다' in t and r[1] and r[2] == ['가상카/세대주/남/장년부', '가상거/딸/여/중고등부'] and r[3] == [False, True, True, False], (t, r))
    f_open(c['h'], c['dl']); page.click('[data-act="edit"]'); f_new('가상더', '딸', birth='2012-08-08'); save()
    r = ev("n => { const p = DB.people.find(x => x.name === n); return [p.rel, p.sex, p.ma && IDX.person.get(p.ma).name, p.pa]; }", '가상더')
    ok('며느리의 카드에 딸을 적으면 세대주의 손녀로 저장되고 어머니 카드(며느리)가 이어진다(전에는 세대주의 딸로 저장됐다 — 456)', r == ['손녀', '여', '가상파', ''], r)
    d = ev("o => { const s1 = IDX.person.get(o.s1), nhid = s1.hid, g1 = IDX.person.get(o.g1); const w = P0(); Object.assign(w, { hid: nhid, name: '가상러', rel: '배우자', sex: '여', birth: '1979-09-09', dept: '장년부', ord: 1 }); DB.people.push(w); reindex(); return { nh: nhid, w: w.id }; }", c)
    ev("([a, to]) => { movePerson(a, to); }", [c['s1'], c['h']]); ev("([a, to]) => { movePerson(a, to); }", [d['w'], c['h']]); ev("([a, to]) => { movePerson(a, to); }", [c['g1'], c['h']])
    r = ev("o => [IDX.person.get(o.s1).rel, IDX.person.get(o.w).rel, IDX.person.get(o.g1).rel, famOf(o.h).filter(p => REL_SPOUSE.includes(p.rel)).length, kinOf(o.s1).some(x => x.p.id === o.w && x.kind === 'mate')]", { **c, **d })
    ok('분가를 되돌리려 한 명씩 "다른 가정으로 옮기기": 아들 → 아들, 그 배우자 → 며느리(전에는 세대주의 배우자가 둘이 됐다 — 458), 딸 → 손녀. 부부 사이도 그대로다', r == ['아들', '며느리', '손녀', 1, True], r)
    e = ev("(async () => { " + F_MK + """ const h = nh(), fa = mk(h, { name: '가상머', rel: '세대주', sex: '남', birth: '1945-01-01', dept: '장년부' }), st = mk(h, { name: '가상버', rel: '배우자', sex: '여', birth: '1951-02-02', dept: '장년부', note: '재혼' }, 1), k = mk(h, { name: '가상서이', rel: '아들', sex: '남', birth: '1968-03-03', dept: '장년부' }, 2);
      reindex(); await openHouse(h.id, k.id); return { h: h.id, fa: fa.id, st: st.id, k: k.id }; })()""")
    v = f_rows(False); page.click('[data-act="edit"]'); f_new('가상어', '아내')
    page.keyboard.press('Control+s'); page.wait_for_function("() => document.querySelector('#modal h2') && document.querySelector('#modal h2').textContent.includes('분가')")
    t = page.inner_text('#modal .modal-body'); modal('분가하고 저장'); toast('새 가정으로 분가했습니다')
    r = [v, f_info(e['k'])['me']]
    ok('기타에 "재혼"이 적힌 아버지의 지금 배우자는 친어머니로 단정하지 않는다: 분가해도 어머니 카드로 굳지 않고(461), 창이 "친부모인지 확인되지 않아 잇지 않습니다"라고 알린다', '부모 카드(가상머)' in t and '가상버님은 친부모인지 확인되지 않아 잇지 않습니다' in t and r[1] == ['세대주', '장년부', '가상머', ''] and r[0] == ['가상머/아버지/남', '가상버/어머니?/여'], (t, r))
    g = ev("(async () => { " + F_MK + """ const h = nh(), p = mk(h, { name: '가상저', rel: '세대주', sex: '여', birth: '1998-01-01', dept: '청년부', note: '미혼' }); reindex(); S.side = 'e'; await openHouse(h.id, p.id); return { h: h.id, p: p.id }; })()""")
    page.click('[data-act="edit"]'); f_new('가상처', '딸', birth='2020-02-02'); save()
    r = [f_info(g['p'])['me'][:2], ev("id => seemsMarried(IDX.person.get(id), famOf(IDX.person.get(id).hid))", g['p'])]
    ok('기타에 "미혼"이라 적힌 한부모: 자녀를 적어도 혼인한 분으로 보지 않는다 — 청년부에 그대로(전에는 장년부로 옮기고 서리집사까지 골라 두었다 — 462)', r == [['세대주', '청년부'], False], r)
    ev("S.side = 'a'; go('card')")

    section('이미 카드가 있는 분: 한 카드를 두 줄에 · 관계 말과 성별 · 이을 수 없는 잇기 · 같은 가정에 또 적기 · 이름 끝의 A · 새 카드의 동명이인 (17차 발견 466~474)')
    a = ev("(async () => { " + F_MK + """ const h = nh(), fa = mk(h, { name: '가상고', rel: '세대주', sex: '남', birth: '1960-01-01', dept: '장년부' }), k0 = mk(h, { name: '가상노', rel: '아들', sex: '남', birth: '1990-01-01', dept: '청년부' }, 1);
      const h2 = nh(), x = mk(h2, { name: '가상도', rel: '세대주', sex: '남', birth: '1988-08-08', dept: '장년부' });
      const h3 = nh(), y = mk(h3, { name: '가상로', rel: '세대주', sex: '여', birth: '1991-01-01', dept: '청년부' });
      const h4 = nh(), z = mk(h4, { name: '가상모A', rel: '세대주', sex: '남', birth: '1993-03-03', dept: '청년부' });
      const h5 = nh(), o = mk(h5, { name: '가상보', rel: '세대주', sex: '남', birth: '1950-01-01', dept: '장년부' }), ow = mk(h5, { name: '가상소', rel: '배우자', sex: '여', dept: '장년부' }, 1), q = mk(h5, { name: '가상오', rel: '아들', sex: '남', birth: '1980-01-01', dept: '장년부' }, 2);
      reindex(); S.side = 'a'; go('card'); await openHouse(h.id, fa.id); return { h: h.id, fa: fa.id, k0: k0.id, x: x.id, y: y.id, z: z.id, o: o.id, q: q.id, h2: h2.id, n: DB.people.length }; })()""")
    page.click('[data-act="edit"]'); r1 = f_new('가상도', '아들'); r2 = f_new('가상도', '아들', phone='010-0000-2222')
    page.keyboard.press('Control+s'); page.wait_for_selector('#sm-go')
    f_pick('가상도', 'move'); ev("(() => { const s = [...document.querySelectorAll('#modal [data-sm]')][1]; s.value = [...s.options].find(o => o.value.startsWith('move|')).value; })()"); page.click('#sm-go')
    r = [toast('카드를 두 줄에 골랐습니다'), page.locator('#modal').is_visible(), ev('DB.people.length') - a['n']]
    ok('두 줄이 같은 카드를 고르면 저장하지 않고 알린다(전에는 한 사람이 두 번 저장됐다 — 466)', r == [True, True, 0], r)
    page.click('#sm-x'); page.click('[data-act="cancel"]'); modal('버리기'); f_open(a['h'], a['fa'])
    page.click('[data-act="edit"]'); f_new('가상로', '아들'); f_new('가상모', '아들', birth='1993-03-03'); f_new('가상노', '아들', birth='1990-01-01'); f_new('가상오', '아들', birth='1980-01-01')
    page.keyboard.press('Control+s'); page.wait_for_selector('#sm-go')
    t = f_sm()
    ok('후보: "아들"로 적은 줄에 여자 카드는 나오지 않는다(470) · 이름 끝의 A만 다른 카드는 생년월일까지 같을 때 후보로만(골라 두지 않음 — 474) · 이 가정에 이미 있는 아들을 또 적으면 "이미 이 가정에 적혀 있음"(473)', t == [['가상모', '', ',link,move,new'], ['가상노', 'have', ',have,new'], ['가상오', '', ',link,move,new']], t)
    f_pick('가상모', 'new'); f_pick('가상오', 'link'); page.click('#sm-go')
    r = [toast('이미 아버지(가상보)가 있습니다') or f_last(), ev('S.editing'), ev('DB.people.length') - a['n'], any(x.startswith('가상오/아들') for x in f_rows(False))]
    ok('잇기를 골랐는데 이을 수 없으면(다른 아버지의 아들로 적혀 있음) 줄을 없애지 않고 까닭을 알린다(전에는 "저장했습니다" 뒤에 줄만 사라졌다 — 471)', r[0] is True and r[1] and r[2] == 0 and r[3], r)
    page.click('[data-act="cancel"]'); modal('버리기'); f_open(a['h'], a['fa'])
    page.click('[data-act="edit"]'); f_new('가상도', '아들', birth='1988-08-08'); page.keyboard.press('Control+s'); page.wait_for_selector('#sm-go')
    t = f_sm(); f_pick('가상도', 'link'); page.click('#sm-go')
    r = [toast('저장했습니다.'), f_info(a['x'])['me'][2]]
    setup = ev("(async () => { " + F_MK + """ const h = nh(), o = mk(h, { name: '가상포', rel: '딸', sex: '여', birth: '2000-01-01', dept: '청년부' }); const h2 = nh(), b = mk(h2, { name: '가상호', rel: '세대주', sex: '남', birth: '1934-01-01', dept: '장년부' });
      const h3 = nh(), pa = mk(h3, { name: '가상구이', rel: '세대주', sex: '남', birth: '1940-01-01', dept: '장년부' }); o.pa = pa.id; reindex(); S.side = 'e'; await openHouse(h.id, o.id); return { h: h.id, o: o.id, b: b.id }; })()""")
    page.click('[data-act="edit"]'); f_new('가상호', '오빠', birth='1934-01-01'); page.keyboard.press('Control+s'); page.wait_for_selector('#sm-go')
    f_pick('가상호', 'link'); page.click('#sm-go')
    r += [toast('나이 차이가 열다섯 살이 안 되어'), ev("id => IDX.person.get(id).pa", setup['b'])]
    ok('생년월일이 같은 혼자 사는 아들은 "옮겨 오기"가 골라져 있어도 "잇기"로 바꿔 저장할 수 있고 아버지 카드가 이어진다 · 따로 사는 오빠가 내 부모보다 나이가 많으면 같은 부모로 잇지 않고 알린다(472)', t == [['가상도', 'move', ',link,move,new']] and r == [True, '가상고', True, ''], (t, r))
    page.click('[data-act="cancel"]'); modal('버리기'); ev("S.side = 'a'; go('card')")
    b = ev("(async () => { " + F_MK + """ const h1 = nh(), x1 = mk(h1, { name: '가상초', rel: '세대주', sex: '남', birth: '1968-01-01', dept: '장년부' }), w1 = mk(h1, { name: '가상코', rel: '배우자', sex: '여', dept: '장년부' }, 1);
      const h2 = nh(), x2 = mk(h2, { name: '가상초', rel: '세대주', sex: '남', birth: '1968-01-01', dept: '장년부' }); h2.address = '가상시 한빛로 7'; h2.tel = '02-000-0007'; const v = V0(h2.id); v.date = '2026-03-03'; v.text = '가상 심방 둘'; DB.visits.push(v);
      const h3 = nh(), x3 = mk(h3, { name: '가상초', rel: '세대주', sex: '여', birth: '1968-01-01', dept: '장년부' });
      reindex(); S.side = 'a'; go('card'); return { x1: x1.id, x2: x2.id, x3: x3.id, h2: h2.id, n: DB.people.length }; })()""")
    page.click('[data-act="new-card"]'); page.wait_for_function('() => S.editing && S.draft.isNew')
    setv(own('name'), '가상초'); setv(own('sex'), '남'); setv(own('birth'), '1968-01-01'); f_new('가상토', '딸', birth='1999-01-01')
    page.keyboard.press('Control+s'); page.wait_for_selector('#modal:not([hidden])')
    t = [modal_title(), page.inner_text('#modal .modal-body'), page.locator('#modal .own-list button').evaluate_all('L => L.map(b => b.getAttribute("aria-label"))') + page.locator('#modal .modal-btns button').all_inner_texts()]
    ok('새 카드: 이름 · 생년월일이 같은 카드가 둘이면 먼저 저장된 쪽으로 정하지 않고 고르게 한다 — 함께 있는 가족이 보이고, 성별이 다른 카드는 나오지 않는다(468)', t[0] == '이미 있는 분입니다' and '카드가 2장' in t[1] and '가상코(배우자)' in t[1] and '혼자 있는 카드' in t[1] and t[2] == ['1번 카드에 이어 적기', '2번 카드에 이어 적기', '따로 새로 저장', '취소'], t)
    modal('2번 카드에 이어 적기')
    r = [toast('저장했습니다.'), ev("o => { const p = IDX.person.get(o.x2), h = IDX.house.get(p.hid); return [famOf(p.hid).map(q => q.name + '/' + q.rel).join(), h.address, h.tel, (IDX.vis.get(p.hid) || []).map(v => v.text).join(), DB.people.length - o.n, IDX.person.get(o.x1) && famOf(IDX.person.get(o.x1).hid).length]; }", b)]
    ok('고른 카드(혼자 있던 세대주)에 이어 적으면 그분이 새 줄의 아버지가 되고, 그 가정의 주소 · 집전화 · 심방 기록이 그대로 따라온다(전에는 주소와 집전화가 사라졌다 — 467) · 다른 동명이인은 그대로', r == [True, ['가상초/세대주,가상토/딸', '가상시 한빛로 7', '02-000-0007', '가상 심방 둘', 1, 2]], r)
    c = ev("(async () => { " + F_MK + """ const h = nh(), fa = mk(h, { name: '가상표', rel: '세대주', sex: '남', birth: '1960-01-01', dept: '장년부' }), k = mk(h, { name: '가상효', rel: '딸', sex: '여', birth: '1995-01-01', dept: '청년부' }, 1); reindex(); await openHouse(h.id, k.id); return { h: h.id, k: k.id }; })()""")
    page.click('[data-act="edit"]'); setv(own('rel'), '세대주'); page.keyboard.press('Control+s')
    r = [toast('세대주는 한 가정에 한 분입니다'), ev('S.editing'), f_fam(c['h'])]
    ok('본인의 관계를 세대주로 바꿔 한 가정에 세대주가 둘이 되면 저장하지 않는다(469)', r == [True, True, ['가상표/세대주/남/장년부', '가상효/딸/여/청년부']], r)
    page.click('[data-act="cancel"]'); modal('버리기')

    section('합치기: 분가한 쪽에서 시작 · 출석과 보고서 사유 · 기도제목 · 부모 후보가 둘 · 도우미의 안내와 남길 가정 (17차 발견 475~484)')
    a = ev("(async () => { " + F_MK + """ const h = nh(), fa = mk(h, { name: '가상강', rel: '세대주', sex: '남', birth: '1940-01-01', dept: '장년부' }), k = mk(h, { name: '가상낭', rel: '아들', sex: '남', birth: '1968-01-01', dept: '장년부' }, 1);
      const h2 = nh(), o = mk(h2, { name: '가상낭', rel: '세대주', sex: '남', birth: '1968-01-01', dept: '장년부' }), w = mk(h2, { name: '가상당', rel: '배우자', sex: '여', dept: '장년부' }, 1), g = mk(h2, { name: '가상랑', rel: '아들', sex: '남', birth: '1998-01-01', dept: '청년부' }, 2);
      reindex(); S.side = 'a'; go('card'); await openHouse(h2.id, o.id); return { h: h.id, h2: h2.id, fa: fa.id, k: k.id, o: o.id, w: w.id, g: g.id }; })()""")
    page.click('[data-act="card-menu"]'); page.locator('.popmenu button, .menu button', has_text='다른 가정의 같은 분 카드와 합치기').first.click(); page.wait_for_selector('#pk-q')
    page.fill('#pk-q', '가상낭'); page.locator('#pk-list [data-pk="%s"]' % a['k']).click(); page.wait_for_function("() => document.querySelector('#modal h2') && document.querySelector('#modal h2').textContent.includes('같은 분으로 합칠까요')")
    t = page.inner_text('#modal .modal-body'); modal('합치기')
    r = [toast('같은 분으로 합쳤습니다'), f_info(a['o']), ev("o => [!!IDX.person.get(o.k), famOf(o.h).length]", a), f_info(a['g'])['me'][2]]
    ok('분가한 세대주의 카드에서 "다른 가정의 같은 분 카드와 합치기"로 본가의 아들 줄을 골라도, 없어지는 것은 본가의 아들 줄이고 분가한 가정은 그대로다(전에는 분가한 집에 세대주가 없어졌다 — 475) · 부모 카드가 이어진다', '가상강 가정의 아들) 줄을 없애고' in t and r[0] and r[1]['me'] == ['세대주', '장년부', '가상강', ''] and r[1]['fam'] == ['가상낭/세대주/남/장년부', '가상당/배우자/여/장년부', '가상랑/아들/남/청년부'] and r[2] == [False, 1], (t, r))
    b = ev("(async () => { " + F_MK + """ const h = nh(), fa = mk(h, { name: '가상망', rel: '세대주', sex: '남', dept: '장년부' }), x = mk(h, { name: '가상방', rel: '아들', sex: '남', birth: '2014-01-01', dept: '초등부', prayY: '새해 첫째', prayYr: '2026', pray: '상시 하나' }, 1), z = mk(h, { name: '가상방A', rel: '아들', sex: '남', dept: '초등부', prayY: '새해 둘째', prayYr: '2026', pray: '상시 둘', prayT: '26.12.01 때마다 글' }, 2);
      attDoc('초등부', '2026-12-13', true).m[z.id] = 1; const d2 = attDoc('초등부', '2026-12-20', true); d2.m[z.id] = 0; d2.m[x.id] = 1;
      const rp = { id: 'r17a', kind: 'sun', dept: '초등부', date: '2026-12-20', why: { [z.id]: '가상 가족여행' }, lng: {}, auto: { cls: [{ g: '', gone: [{ pid: z.id, n: '가상방A' }] }], lng: [] } }; DB.reports.push(rp);
      reindex(); await openHouse(h.id, x.id); return { h: h.id, x: x.id, z: z.id }; })()""")
    ev("([h, x]) => { twinMerge(h, x); }", [b['h'], b['x']]); page.wait_for_selector('#tw-go')
    r0 = [page.input_value('#tw-a') == b['x'], page.input_value('#tw-b') == b['z']]; page.click('#tw-go'); toast('한 줄로 합쳤습니다')
    r = ev("o => { const p = IDX.person.get(o.x), rp = DB.reports.find(r => r.id === 'r17a'); return [['2026-12-13', '2026-12-20'].map(dt => { const d = attDoc('초등부', dt); return [dt, d.m[o.x], o.z in d.m]; }), rp.why[o.x], o.z in rp.why, rp.auto.cls[0].gone[0].pid === o.x, prayYAll(p)['2026'], p.pray, p.prayT, !!IDX.person.get(o.z)]; }", b)
    ok('같은 분이 두 줄(이름 끝의 A): 짝이 미리 골라져 있고, 합치면 출석(두 줄 모두 적힌 날은 출석)과 주일 보고서의 결석 사유가 남는 카드로 옮겨진다(전에는 지운 카드에 남았다 — 476)', r0 == [True, True] and r[0] == [['2026-12-13', 1, False], ['2026-12-20', 1, False]] and r[1] == '가상 가족여행' and r[2] is False and r[3] and r[7] is False, (r0, r))
    ok('합친 뒤 기도제목: 같은 해의 다른 새해 기도제목 · 상시가 둘 다 남고(남기는 카드 것이 위), 한쪽에만 있던 때마다 글도 남는다(483)', r[4] == '새해 첫째\n새해 둘째' and r[5] == '상시 하나\n상시 둘' and r[6] == '26.12.01 때마다 글', r[4:7])
    c = ev("(async () => { " + F_MK + """ const h1 = nh(), A = mk(h1, { name: '가상상', rel: '세대주', sex: '남', dept: '장년부' }), a1 = mk(h1, { name: '가상앙이', rel: '아들', sex: '남', dept: '청년부' }, 1), a2 = mk(h1, { name: '가상장', rel: '아들', sex: '남', dept: '청년부' }, 2);
      const h2 = nh(), J = mk(h2, { name: '가상창', rel: '세대주', sex: '남', dept: '장년부' }), j1 = mk(h2, { name: '가상앙이', rel: '아들', sex: '남', dept: '청년부' }, 1), j2 = mk(h2, { name: '가상장', rel: '아들', sex: '남', dept: '청년부' }, 2);
      reindex(); return { A: A.id, J: J.id, a1: a1.id, j1: j1.id, h1: h1.id, h2: h2.id }; })()""")
    r = [any('가상상' in x or '가상창' in x for x in f_cands())]
    ev("o => kinJoin(o.j1, o.a1)", c); page.wait_for_function("id => !IDX.person.get(id)", arg=c['j1'])
    r += ev("o => { const p = IDX.person.get(o.a1); return [p.pa, (p.links || []).filter(v => v.startsWith('pc~')).length, /아버지 후보/.test(p.note || '')]; }", c)
    ok('세대주가 다른 두 가정의 이름만 같은 아들들(생년월일 없음 — 사촌일 수 있다): 도우미가 같은 식구라고 내지 않는다(477) · 손으로 합쳐 아버지 후보가 둘이 되면 어느 한 분으로 정하지 않고 "확인 필요"로 둔다(전에는 지운 쪽 아버지가 이어졌다 — 478)', r == [False, '', 2, True], r)
    d = ev("(async () => { " + F_MK + """ const h1 = nh(), p1 = mk(h1, { name: '가상캉', rel: '세대주', sex: '남', dept: '청년부', phone: '010-0000-3141' }), w1 = mk(h1, { name: '가상탕', rel: '배우자', sex: '여', dept: '청년부' }, 1); h1.address = '가상시 가상로 1';
      const h2 = nh(), p2 = mk(h2, { name: '가상캉', rel: '세대주', sex: '남', dept: '장년부' }), w2 = mk(h2, { name: '가상탕', rel: '배우자', sex: '여', dept: '장년부' }, 1), k2 = mk(h2, { name: '가상팡', rel: '딸', sex: '여', dept: '초등부' }, 2); h2.address = '가상시 가상로 2'; const v = V0(h2.id); v.date = '2026-04-04'; v.text = '둘째 집 심방'; DB.visits.push(v);
      reindex(); return { h1: h1.id, h2: h2.id, p1: p1.id, p2: p2.id, k2: k2.id }; })()""")
    go_data(); page.click('[data-act="d-cands"]'); page.wait_for_selector('#pv-cands .cand')
    cand = lambda: page.locator('#pv-cands .cand', has_text='가상캉')
    t1 = cand().inner_text(); cand().locator('[data-act="d-dupswap"]').click(); t2 = cand().inner_text()
    ok('같은 부부가 두 가정에: 두 가정의 소속 · 주소가 보이고, 뒤의 가정에 남는 자녀도 함께 옮기고 그 가정은 없어진다는 것 · 심방 건수를 미리 알린다(479) · "남길 가정 바꾸기"로 장년부 쪽을 남길 수 있다(480)', '청년부 · 가상시 가상로 1' in t1 and '장년부 · 초등부 · 가상시 가상로 2' in t1 and '가상팡님도 앞의 가정으로 옮기고' in t1 and '심방 기록 1건도 옮깁니다' in t1 and t2.index('가상로 2') < t2.index('가상로 1') and '뒤의 가정은 없어집니다' in t2, (t1, t2))
    cand().locator('[data-act="d-dupjoin"]').click()
    r = [toast('한 장씩 합쳤습니다'), ev("o => { const p = IDX.person.get(o.p2); return [famOf(o.h2).map(q => [q.name, q.rel, q.dept].join('/')), IDX.house.get(o.h2).address, !!IDX.person.get(o.p1), p.phone, (IDX.vis.get(o.h2) || []).length]; }", d)]
    ok('남길 가정을 바꿔 합치면: 장년부 쪽 카드 · 주소가 남고 청년부 쪽 카드에만 있던 휴대폰은 빈 칸으로 옮겨진다', r == [True, [['가상캉/세대주/장년부', '가상탕/배우자/장년부', '가상팡/딸/초등부'], '가상시 가상로 2', False, '010-0000-3141', 1]], r)
    ev("S.side = 'a'; go('card')")

    section('소천 · 교적 상태: 모르는 날 · 맞지 않는 날 · 잘못 누른 소천 · 보관을 거친 복적 · 가족 관계 창의 향년 · 엑셀 머리글 (17차 발견 485~492 · 512)')
    a = ev("(async () => { " + F_MK + """ const h = nh(), p = mk(h, { name: '가상항', rel: '세대주', sex: '남', birth: '1940-01-01', dept: '장년부' }), k = mk(h, { name: '가상겅', rel: '아들', sex: '남', birth: '1970-01-01', dept: '장년부' }, 1); reindex(); S.side = 'a'; go('card'); await openHouse(h.id, p.id); return { h: h.id, p: p.id, k: k.id }; })()""")
    page.click('[data-act="edit"]'); page.select_option(own('status'), '소천'); r = [page.input_value(own('statusDate')) == ev('today()')]
    setv(own('statusDate'), '1939-12-31'); page.keyboard.press('Control+s'); r.append(toast('생년월일보다 앞섭니다'))
    setv(own('statusDate'), ev('addDays(today(), 10)')); page.keyboard.press('Control+s'); r.append(toast('오늘보다 뒤입니다'))
    setv(own('statusDate'), ''); r.append(save()); page.wait_for_selector('.hd-pick'); modal('그대로 두기')
    r.append(ev("id => { const p = IDX.person.get(id); return [p.status, p.statusDate]; }", a['p']))
    ok('교적 상태를 소천으로 골라도 날짜는 비어 있고, 태어나기 전 · 오늘보다 뒤의 날짜는 저장하지 않는다(487) · 날짜를 지우고 저장하면 모르는 날로 빈 채 남는다(전에는 오늘 날짜가 저장됐다 — 486)', r == [False, True, True, True, ['소천', '']], r)
    f_open(a['h'], a['k']); page.click('[data-act="kin-pane"]'); page.wait_for_selector('.kp-row')
    t = page.locator('.kp-row', has_text='가상항').first.inner_text()
    ok('가족 관계 창: 소천하신 분의 나이가 해마다 늘지 않는다(소천일을 모르면 나이를 적지 않는다 — 489)', '만 8' not in t and '소천' in t, t)
    page.keyboard.press('Escape'); ev("document.querySelector('.kp-x, [data-kp=\"x\"]') && document.querySelector('.kp-x, [data-kp=\"x\"]').click()")
    f_open(a['h'], a['p']); page.click('[data-act="card-menu"]'); page.locator('.popmenu button, .menu button', has_text='소천 표시 취소').first.click(); page.wait_for_selector('#modal:not([hidden])'); modal('소천 표시 취소')
    r = [toast('소천 표시를 취소했습니다'), ev("id => { const p = IDX.person.get(id); return [p.status, p.statusDate, /복적/.test(p.note || '')]; }", a['p'])]
    ok('잘못 누른 소천은 정리 ▾ → "소천 표시 취소"로 되돌린다 — 복적 기록을 남기지 않는다(488)', r == [True, ['재적', '', False]], r)
    r = ev("id => { const p = IDX.person.get(id); setStanding([p], 'out', '2019-04-01', '가상 이사'); setStanding([p], 'keep'); setStanding([p], 'in'); return [p.status, p.note]; }", a['p'])
    ok('보관을 거쳐 복적하면 기록이 "제적 2019-04-01, 보관 경유"로 남는다(전에는 제적한 날이 보관한 날처럼 적혔다 — 512)', r[0] == '재적' and '(제적 2019-04-01, 보관 경유, 가상 이사)' in r[1], r)
    r = ev("(() => { const b = buildSheet([['성명', '성별', '생년월일', '교적 상태', '변동일'], ['가상헝', '남', '1950-01-01', '소천', '2020-01-01'], ['가상컹', '여', '1951-01-01', '별세', '']], false); return b.people ? b.people.map(p => p.status) : Object.keys(b); })()")
    ok('엑셀 머리글 "교적 상태"도 상태 칸으로 읽는다 — 소천 · 별세가 재적으로 들어오지 않는다(491)', r == ['소천', '소천'], r)

    section('부서 계정: 배우자 등록 · 부모 · 이미 있는 카드 (17차 발견 494~497)')
    a = ev("(async () => { " + F_MK + """ const h = nh(), p = mk(h, { name: '가상넝', rel: '세대주', sex: '남', birth: '2000-01-01', dept: '청년부' }); const h2 = nh(), q = mk(h2, { name: '가상덩', rel: '딸', sex: '여', birth: '2001-01-01', dept: '청년부' });
      reindex(); ME.all = false; ME.depts = ['청년부']; ME.dept = '청년부'; S.side = 'e'; go('card'); await openHouse(h.id, p.id); return { h: h.id, p: p.id, q: q.id, n: DB.people.length }; })()""")
    page.click('[data-act="edit"]'); rid = f_new('가상렁', '배우자', sex='여'); page.keyboard.press('Control+s')
    r = [toast('전체 담당자에게 "가상넝 카드에 배우자 가상렁 등록"을 요청해 주세요'), ev('S.editing'), f_info(a['p'])['me'][:2]]
    setv(f'[data-b="p|{rid}|rel"]', '어머니'); page.keyboard.press('Control+s'); r.append(toast('부모 · 조부모는 전체 계정에서 가족 줄에 적습니다'))
    setv(f'[data-b="p|{rid}|name"]', '가상덩'); setv(f'[data-b="p|{rid}|rel"]', '누나'); page.keyboard.press('Control+s'); page.wait_for_selector('#sm-go')
    t = f_sm(); f_pick('가상덩', 'skip'); page.click('#sm-go')
    r += [toast('저장했습니다.'), ev('DB.people.length') - a['n'], f_fam(a['h'])]
    ev("ME.all = true; ME.depts = []; S.side = 'a'; go('card')")
    ok('부서 계정: 혼자 사는 청년의 카드에 배우자를 적으면 저장하지 않고 누구에게 무엇을 부탁할지 알린다(전에는 본인만 장년부로 넘어갔다 — 494 · 497) · 세대주의 카드에서도 어머니를 새로 적을 수 없다(495) · 볼 수 있는 같은 이름의 카드는 알려 주고 "이 줄은 넣지 않음"을 고를 수 있다(전에는 또 만들어졌다 — 496)', r[:4] == [True, True, ['세대주', '청년부'], True] and t == [['가상덩', '', ',skip,new']] and r[4:] == [True, 0, ['가상넝/세대주/남/청년부']], (t, r))

    section('출석부 · 월별 보고서 · 기도제목 엑셀 · 그 밖 (17차 발견 464 · 501~513)')
    b = ev("(async () => { " + F_MK + """ const h = nh(), s = mk(h, { name: '가상멍', rel: '아들', sex: '남', birth: '2012-01-01', dept: '중고등부' }), s2 = mk(h, { name: '가상벙', rel: '딸', sex: '여', birth: '2011-01-01', dept: '중고등부' }, 1); reindex();
      const d = attDoc('초등부', '2026-12-13', true); d.m[s.id] = 1; const M = { dept: '중고등부' }, rows = [{ p: s }, { p: s2 }], draw0 = window.drawAtt; window.drawAtt = () => {}; try { attFill(M, '2026-12-13', rows, '', null); } finally { window.drawAtt = draw0; } const m = attDoc('중고등부', '2026-12-13').m; return { s: s.id, s2: s2.id, got: [m[s.id] == null, m[s2.id]], t: document.querySelector('#toast').textContent }; })()""")
    ok('진급한 뒤 새 부서 출석부에서 지난 주일의 날짜 단추를 눌러도, 그날 다른 부서 출석부에 적힌 학생은 채우지 않고 알린다(전에는 두 부서에 출석으로 남았다 — 504)', b['got'] == [True, 1] and '다른 부서 출석부에 적힌 1명은 채우지 않았습니다' in b['t'], b)
    r = ev("""(() => { const C1 = monCalc({ ym: '2026-12', w: [{ g: '1000', t: '10' }, {}, {}, {}, { g: '3000', t: '30', r: '70' }], acc: [{ amt: '5,000' }, { amt: '이천원' }], bud: '100000', prev: '', gap: '2026-11' }), C2 = monCalc({ ym: '2026-12', w: [], acc: [], bud: '100000', prev: '80000', gap: '2026-11' });
      return [C1.sg, C1.st, C1.bad, C1.gap, C1.brem, C1.rate, C1.drem, C2.gap, C2.brem]; })()""")
    ok('월별 보고서: 그 달에 없는 다섯째 주에 적힌 숫자는 셈하지 않고(507), 숫자로 읽지 못한 금액 줄 수를 알리며(508), 지난달 보고서가 없으면 전월 잔액을 적기 전에는 잔액 · 집행률 · 찬조금 잔액을 비운다(전에는 예산이 전액 남은 것으로 보였다 — 506)', r == ['1,000', '10', 1, '11월 보고서 없음 · 전월 잔액을 적으면 셈합니다', '', '', '', '', '80,000'], r)
    r = ev("""(() => { const P = prayInRead([['이름', '생년월일', '소속', '휴대폰', '새해 기도제목'], ['가상멍', '1980-12-31', '장년부', '010-0000-9999', '다른 분 기도'], ['가상벙', '2011-01-01', '중고등부', '', '(2026) 겨울의 기도']]); return P.map(x => [x.name, x.st, !!x.pid, x.pray]); })()""")
    ok('기도제목 엑셀: 이름이 하나뿐이어도 적힌 생년월일 · 소속 · 휴대폰이 그 카드와 다르면 넣지 않고 고르게 한다(501) · 명단에서 받은 글의 "(2026) " 표기는 떼고 넣는다(503)', r == [['가상멍', 'amb', False, '다른 분 기도'], ['가상벙', 'ok', True, '겨울의 기도']], r)
    r = ev("[isDeacon('집사 후보'), isDeacon('집사 예정'), isDeacon('서리집사(24)'), isChristian('기독교(장로교)'), isChristian('개신교'), isChristian('불교'), !!matcher('6543').p({ phone: '', note: '65목장 43셀' }), !!matcher('7333').p({ phone: '', note: '이전 번호 010-0000-7333' })]")
    ok('"집사 후보 · 예정"은 임명이 아니고(510), 가족 줄의 종교 "기독교(장로교)" · "개신교"는 교인이며(511), 전화 끝자리 찾기는 기타 칸의 "65목장 43셀"을 6543으로 붙여 읽지 않는다(513)', r == [False, False, True, True, True, False, False, True], r)
    c = ev("(async () => { " + F_MK + """ const h = nh(), fa = mk(h, { name: '가상성', rel: '세대주', sex: '남', birth: '1975-01-01', dept: '장년부' }), k = mk(h, { name: '가상엉', rel: '딸', sex: '여', birth: '2015-01-01', dept: '초등부', school: '가상안개초' }, 1); reindex(); S.side = 'a'; go('card'); await openHouse(h.id, fa.id); return { h: h.id, fa: fa.id, k: k.id }; })()""")
    v = page.input_value(f'[data-b="p|{c["k"]}|school"]'); page.click('[data-act="edit"]'); setv(f'[data-b="p|{c["k"]}|school"]', '가상별빛초'); save()
    r = [v, ev("id => { const p = IDX.person.get(id); return [p.school, p.job]; }", c['k'])]
    ok('부모 카드의 가족사항에서 자녀의 학교를 고치면 학교가 바뀐다(전에는 고친 글이 직장에 들어갔다 — 509)', r == ['가상안개초', ['가상별빛초', '']], r)
    d = ev("(async () => { " + F_MK + """ const h = nh(), p = mk(h, { name: '가상정이', rel: '세대주', sex: '남', birth: '1995-01-01', dept: '장년부', office: '집사' }), w = mk(h, { name: '가상청', rel: '배우자', sex: '여', birth: '1996-01-01', dept: '장년부' }, 1); const h2 = nh(), s = mk(h2, { name: '가상컹이', rel: '세대주', sex: '남', birth: '1997-01-01', dept: '장년부' });
      reindex(); S.view = 'roster'; render(); S.r.picked.clear(); [p.id, s.id].forEach(id => S.r.picked.add(id)); renderRoster(); return { p: p.id, s: s.id }; })()""")
    page.select_option('#bk-key', 'dept'); ev("(() => { const v = document.querySelector('#bk-val'); v.value = '청년부'; v.dispatchEvent(new Event('input', { bubbles: true })); v.dispatchEvent(new Event('change', { bubbles: true })); })()")
    page.click('[data-act="r-bulk"]'); page.wait_for_selector('#modal:not([hidden])'); t = page.inner_text('#modal'); modal('바꾸기')
    r = [toast('1명을 청년부(으)로 옮겼습니다'), ev("o => [IDX.person.get(o.p).dept, IDX.person.get(o.s).dept]", d)]
    ok('명단에서 한꺼번에 청년부로 옮길 때 혼인한 집사는 옮기지 않고 까닭을 알린다(전에는 기혼 집사가 청년부에 남았다 — 464)', '가상정이님은 혼인한(했던) 분이거나 집사 임명을 받은 분이라 옮기지 않습니다' in t and r == [True, ['장년부', '청년부']], (t, r))
    r = ev("""(() => { prayInOpen(); PIN.over = true; const y = document.querySelector('#pin-year'); y.selectedIndex = 0; y.dispatchEvent(new Event('change')); const v = PIN.over; closeModal(null); return v; })()""")
    ok('새해 기도제목 넣기: 해를 바꾸면 "이미 있는 분도 새 글로 바꾸기"가 풀린다(502)', r is False, r)
    r = ev("""(() => { const b = bk(), c = b.mon, keep = [c.ed, c.d, b.dept], ss = monSuns('2026-12'); b.dept = '중고등부'; const w = monPull('중고등부', '2026-12'); w[0].x = '손으로 쓴 특이사항'; w[0].xa = '새친구 가상이'; w[1].x = '새친구 가상삼'; w[1].xa = '새친구 가상삼'; c.ed = true; c.d = Object.assign(MON0(), { dept: '중고등부', ym: '2026-12', w });
      const keepR = window.repKeep; window.repKeep = f => {}; try { ACT['b-mrep-pull'](); } finally { window.repKeep = keepR; } const out = [c.d.w[0].x.startsWith('손으로 쓴 특이사항'), /새친구 가상이/.test(c.d.w[0].x), c.d.w[1].x === (c.d.w[1].xa || '')]; c.ed = keep[0]; c.d = keep[1]; b.dept = keep[2]; return out; })()""")
    ok('월별 보고서 "주일 보고서에서 다시 가져오기": 손으로 쓴 특이사항은 남고, 프로그램이 넣었던 새친구 이름은 지금 주일 보고서에 있는 것으로만 다시 쓴다(505)', r == [True, False, True], r)
    ev("S.view = 'card'; S.side = 'a'; render()")

    section('그 밖: 도우미의 되돌리기 · 나이 경계 · 부모로 이어진 배우자 · 며느리를 적은 뒤의 안내 (17차 발견 450 · 465 · 481 · 484)')
    ev("S.side = 'a'; S.fDept = ''; go('card')")
    a = ev("(async () => { " + F_MK + """ const h = nh(), p = mk(h, { name: '가상쌍', rel: '세대주', sex: '남', dept: '장년부' }), x = mk(h, { name: '가상겹', rel: '딸', sex: '여', dept: '장년부' }, 1), y = mk(h, { name: '가상겹B', rel: '며느리', sex: '여', dept: '장년부' }, 2); reindex(); return { h: h.id, x: x.id, y: y.id }; })()""")
    go_data(); page.click('[data-act="d-cands"]'); page.wait_for_selector('#pv-cands .cand')
    ev("[...document.querySelectorAll('#pv-cands .cand')].find(c => c.textContent.includes('가상겹')).querySelector('[data-act=\"d-twin-x\"]').click()")
    page.wait_for_function("() => document.querySelector('#toast').textContent.includes('다른 사람으로 두었습니다')"); r = [True, any('가상겹' in x for x in f_cands())]
    page.wait_for_selector('#toast .toast-b'); ev("document.querySelector('#toast .toast-b').click()"); page.wait_for_timeout(300)
    r += [any('가상겹' in x for x in f_cands()), ev("o => (IDX.person.get(o.x).links || []).length", a)]
    ok('가정 합치기 도우미에서 "다른 사람"으로 둔 짝은 알림의 되돌리기로 그 자리에서 물릴 수 있다 — 다시 후보로 나온다(484)', r[1] is False and r[2] is True and r[3] == 0, r)
    ev("S.side = 'e'; go('card')")
    ev("() => { const D = Date; window.__D = D; const o = new D(new D().getFullYear(), 5, 15, 12) - D.now(); window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + o); } static now() { return D.now() + o; } }; }")   # 말일(12월 31일 …)에는 생년만으로도 만 18세가 확실하다 — 한 해의 가운데로 두고 본다
    b = ev("(async () => { " + F_MK + """ const h = nh(), fa = mk(h, { name: '가상긴', rel: '세대주', sex: '남', birth: '1970-01-01', dept: '장년부' }), k = mk(h, { name: '가상짧', rel: '딸', sex: '여', birth: String(YEAR() - 18), dept: '중고등부' }, 1), mo = mk(h, { name: '가상옛', rel: '배우자', sex: '여', birth: '1972-01-01', dept: '장년부' }, 2); k.ma = mo.id; reindex(); await openHouse(h.id, k.id); return { h: h.id, k: k.id, mo: mo.id }; })()""")
    page.click('[data-act="edit"]'); rid = f_new('가상신랑', '배우자'); page.keyboard.press('Control+s')
    r = [toast('생년월일을 일까지 적어 주세요') or f_last()]
    ok('생년만 적혀 만 18세가 되었는지 알 수 없는 분의 카드에 배우자를 적으면 생년월일을 일까지 적으라고 알린다(450)', r[0] is True, r)
    ev("() => { window.Date = window.__D; }")
    page.click('[data-act="cancel"]'); modal('버리기')
    ev("S.side = 'a'; go('card')")
    c = ev("(async () => { " + F_MK + """ const h = nh(), fa = mk(h, { name: '가상본', rel: '세대주', sex: '남', birth: '1950-01-01', dept: '장년부' }), k = mk(h, { name: '가상큰', rel: '아들', sex: '남', birth: '1980-01-01', dept: '장년부' }, 1), w = mk(h, { name: '가상처', rel: '배우자', sex: '여', birth: '1981-01-01', dept: '장년부' }, 2); k.ma = w.id; reindex(); await openHouse(h.id, k.id); return { h: h.id, k: k.id, w: w.id }; })()""")
    page.click('[data-act="edit"]'); setv(f'[data-b="p|{c["w"]}|rel"]', '배우자'); page.keyboard.press('Control+s')
    page.wait_for_function("() => document.querySelector('#modal h2') && document.querySelector('#modal h2').textContent.includes('부모 카드로 이어져')")
    r = ['어머니 카드로 이어져 있습니다' in page.inner_text('#modal .modal-body')]; modal('계속 적기'); r += [ev('S.editing'), ev("o => IDX.person.get(o.k).ma === o.w", c)]
    ok('배우자로 고쳐 적은 분이 주인의 어머니 카드로 이어져 있으면(예전 자료) 몰래 끊지 않고 그 자리에서 묻는다 — "계속 적기"면 그대로(481 · 18차: 고치는 중에는 가족 관계의 끊기를 누를 수 없었다)', r == [True, True, True], r)
    page.keyboard.press('Control+s'); page.wait_for_function("() => document.querySelector('#modal h2') && document.querySelector('#modal h2').textContent.includes('부모 카드로 이어져')"); modal('끊고 저장')
    page.wait_for_function("() => document.querySelector('#modal h2') && document.querySelector('#modal h2').textContent.includes('분가')"); modal('분가하고 저장'); toast('분가했습니다')
    r = ev("o => { const k = IDX.person.get(o.k), w = IDX.person.get(o.w); return [k.ma, k.rel, w.rel, w.hid === k.hid, k.hid !== o.h]; }", c)
    ok('"끊고 저장": 어머니 카드 연결을 끊고 배우자로 분가한다 — 적던 것을 버리지 않는다', r == ['', '세대주', '배우자', True, True], r)
    d = ev("(async () => { " + F_MK + """ const h = nh(), fa = mk(h, { name: '가상헤', rel: '세대주', sex: '남', birth: '1950-01-01', dept: '장년부' }), k = mk(h, { name: '가상들', rel: '아들', sex: '남', birth: '1980-01-01', dept: '장년부' }, 1); reindex(); await openHouse(h.id, fa.id); return { h: h.id }; })()""")
    page.click('[data-act="edit"]'); f_new('가상며', '며느리', birth='1982-02-02'); page.keyboard.press('Control+s')
    r = [toast('정리 ▾ → 분가') or f_last()]
    ok('세대주 카드에 며느리를 새로 적으면 결혼한 자녀를 분가시키는 길을 알림에 적는다(465)', r[0] is True, r)
    ctx.close()

    # ══ 18차 검토(GPT) — 사람을 잘못 바꾸지 않기 · 다른 가족의 자료 지키기 · 마지막에 적은 대로 저장 (2026-12-21)
    # GPT가 dd24556을 실제로 써 보며 찾은 새 발견 56건(517~572)과 17차에서 남은 20건 가운데 고친 것. 이름은 모두 가상('모의…')
    ctx = new_ctx()
    page = ctx.new_page()
    watch(page)
    ev = page.evaluate
    page.goto(BASE + '/?demo=1')
    page.wait_for_selector('#app:not([hidden])')
    f_last = lambda: ev("(() => { const e = document.querySelector('#toast'); return e.className.includes('show') ? e.textContent : ''; })()")
    f_open = lambda hid, pid: (ev("([h, p]) => openHouse(h, p)", [hid, pid]), page.wait_for_function("id => S.mid === id && !S.editing", arg=pid))
    f_fam = lambda hid: ev("hid => famOf(hid).map(p => [p.name, p.rel, p.sex, p.dept].join('/'))", hid)
    f_title = lambda t: page.wait_for_function("t => document.querySelector('#modal h2') && document.querySelector('#modal h2').textContent.includes(t)", arg=t)
    ev("ME.all = true; ME.depts = []; S.side = 'a'; S.fDept = ''; go('card')")

    section('먼저 고칠 다섯 장면: 어머니가 배우자로 옮겨지지 않는다 · 고친 줄은 다시 묻는다 · 집 전화로 골라 두지 않는다 · 남길 가정을 바꿔도 3대 · 손자 카드부터 적기 (18차 발견 517~521)')
    a = ev("(async () => { " + F_MK + """ const h = nh(), fa = mk(h, { name: '모의갑', rel: '세대주', sex: '남', birth: '1950-01-01', dept: '장년부' }), mo = mk(h, { name: '모의을', rel: '배우자', sex: '여', birth: '1952-02-02', dept: '장년부', phone: '010-0000-1122' }, 1), s = mk(h, { name: '모의병', rel: '아들', sex: '남', birth: '1975-03-03', dept: '장년부' }, 2), dd = mk(h, { name: '모의정', rel: '딸', sex: '여', birth: '1978-04-04', dept: '장년부' }, 3);
      reindex(); await openHouse(h.id, s.id); return { h: h.id, fa: fa.id, mo: mo.id, s: s.id, d: dd.id, n: DB.people.length }; })()""")
    page.click('[data-act="edit"]'); f_new('모의을', '배우자', phone='010-0000-1122'); page.keyboard.press('Control+s'); f_title('분가')
    t = modal_title(); modal('분가하고 저장'); toast('분가했습니다')
    r = ev("o => { const mo = IDX.person.get(o.mo), s = IDX.person.get(o.s), w = famOf(s.hid).find(x => x !== s); return [DB.people.length - o.n, mo.hid === o.h, mo.rel, s.pa === o.fa, s.ma === o.mo, w && w.id !== o.mo, w && w.rel, famOf(o.h).length]; }", a)
    ok('아들 카드에 어머니와 이름 · 전화가 같은 배우자를 적어도 어머니 카드는 그대로다 — "이미 이 가정에 적혀 있음"으로 골라져 어머니가 아들의 배우자로 옮겨지던 것(517). 같은 분 창 없이 분가 창으로, 배우자만 한 장 늘고 양친 연결이 남는다', t == '모의병님 — 새 가정으로 분가합니다' and r == [1, True, '배우자', True, True, True, '배우자', 3], (t, r))
    b = ev("(async () => { " + F_MK + """ const h = nh(), fa = mk(h, { name: '모의무', rel: '세대주', sex: '남', birth: '1950-01-01', dept: '장년부' }), s = mk(h, { name: '모의기', rel: '아들', sex: '남', birth: '1990-03-03', dept: '청년부' }, 1);
      const h2 = nh(), w = mk(h2, { name: '모의경', rel: '세대주', sex: '여', birth: '1991-01-01', dept: '청년부' }), h3 = nh(), z = mk(h3, { name: '모의신', rel: '세대주', sex: '여', birth: '1992-02-02', dept: '청년부' });
      [[h2, '경의 집 심방'], [h3, '신의 집 심방']].forEach(([x, t]) => { const v = V0(x.id); v.date = '2026-01-02'; v.text = t; DB.visits.push(v); });
      reindex(); await openHouse(h.id, s.id); return { h: h.id, s: s.id, w: w.id, z: z.id, h2: h2.id, h3: h3.id }; })()""")
    page.click('[data-act="edit"]'); rid = f_new('모의경', '배우자', birth='1991-01-01'); page.keyboard.press('Control+s'); page.wait_for_selector('#sm-go')
    t = f_sm(); page.click('#sm-go'); f_title('분가'); modal('계속 적기')
    r = [ev("o => S.draft.fam.some(p => p.id === o.w)", b), ev("id => !!S.draft.fam.find(p => p.id === id)", rid), f_rows(False)]
    ok('"계속 적기"로 돌아가면 데려오던 카드는 풀리고 적은 줄이 적은 그대로 남는다(전에는 그 카드가 줄에 들어와 있어, 이름을 고치면 그 카드가 개명됐다 — 518)', t == [['모의경', 'move', ',move,new']] and r[0] is False and r[1] is True and '모의경/배우자/' in ' '.join(r[2]), (t, r))
    page.keyboard.press('Control+s'); f_title('분가'); r0 = page.locator('#sm-go').count(); modal('계속 적기')
    setv(f'[data-b="p|{rid}|name"]', '모의신'); setv(f'[data-b="p|{rid}|birth"]', '1992-02-02'); page.keyboard.press('Control+s'); page.wait_for_selector('#sm-go')
    t = f_sm(); page.click('#sm-go'); f_title('분가'); modal('분가하고 저장'); toast('분가했습니다')
    r = ev("o => { const w = IDX.person.get(o.w), z = IDX.person.get(o.z), s = IDX.person.get(o.s); return [w.name, w.hid === o.h2, (IDX.vis.get(o.h2) || []).map(v => v.text), z.hid === s.hid, z.rel, (IDX.vis.get(s.hid) || []).map(v => v.text), DB.people.filter(p => p.name === '모의신').length]; }", b)
    ok('그대로인 줄은 다시 묻지 않고(분가 창으로 바로), 이름을 다른 분으로 고친 줄은 앞의 답을 버리고 다시 묻는다 — 처음 고른 분은 이름 · 가정 · 심방이 그대로, 새로 고른 분만 옮겨 온다(518)', r0 == 0 and t == [['모의신', 'move', ',move,new']] and r == ['모의경', True, ['경의 집 심방'], True, '배우자', ['신의 집 심방'], 1], (r0, t, r))
    c = ev("(async () => { " + F_MK + """ const h1 = nh(), g = mk(h1, { name: '모의임', rel: '세대주', sex: '남', birth: '1940-01-01', dept: '장년부', phone: '010-0000-1133' }), h2 = nh(), f = mk(h2, { name: '모의계', rel: '세대주', sex: '남', birth: '1968-01-01', dept: '장년부', phone: '010-0000-1133' }), h3 = nh(), k = mk(h3, { name: '모의임', rel: '세대주', sex: '남', birth: '1998-01-01', dept: '청년부' });
      f.pa = g.id; k.pa = f.id; const v = V0(h1.id); v.date = '2026-01-03'; v.text = '조부 심방'; DB.visits.push(v); reindex(); await openHouse(h2.id, f.id); return { h1: h1.id, h2: h2.id, h3: h3.id, g: g.id, f: f.id, k: k.id }; })()""")
    page.click('[data-act="edit"]'); f_new('모의임', '아들', phone='010-0000-1133'); page.keyboard.press('Control+s'); page.wait_for_selector('#sm-go')
    t = f_sm(); f_pick('모의임', 'move', 0); page.click('#sm-go')
    r = [toast('윗대(부모 · 조부모)입니다') or f_last(), ev("o => [IDX.person.get(o.g).hid === o.h1, (IDX.vis.get(o.h1) || []).length, DB.houses.filter(h => [o.h1, o.h2, o.h3].includes(h.id)).length]", c), ev('S.editing')]
    ok('온 가족이 함께 쓰는 전화번호만으로는 미리 골라 두지 않고, 할아버지를 아들 자리로 "옮겨 오기"는 잇기와 같은 잣대로 막는다 — 세 집 · 심방이 그대로(519)', t[0][1] == '' and r[0] is True and r[1] == [True, 1, 3] and r[2], (t, r))
    page.click('[data-act="cancel"]'); modal('버리기')
    d = ev("(async () => { " + F_MK + """ const h = nh(), g = mk(h, { name: '모의자', rel: '세대주', sex: '남', birth: '1945-01-01', dept: '장년부' }), gm = mk(h, { name: '모의축', rel: '배우자', sex: '여', birth: '1947-01-01', dept: '장년부' }, 1), s1 = mk(h, { name: '모의인', rel: '아들', sex: '남', birth: '1970-01-01', dept: '장년부' }, 2), w1 = mk(h, { name: '모의묘', rel: '며느리', sex: '여', birth: '1972-01-01', dept: '장년부' }, 3);
      const h2 = nh(), s2 = mk(h2, { name: '모의인', rel: '세대주', sex: '남', birth: '1970-01-01', dept: '장년부' }), w2 = mk(h2, { name: '모의묘', rel: '배우자', sex: '여', birth: '1972-01-01', dept: '장년부' }, 1), k = mk(h2, { name: '모의진', rel: '아들', sex: '남', birth: '2000-01-01', dept: '청년부' }, 2); reindex();
      const x = dupHouses().find(q => [q.keep, q.drop].includes(h.id) && [q.keep, q.drop].includes(h2.id)), sw = x.keep === h.id ? x : { keep: x.drop, drop: x.keep, pairs: x.pairs.map(p => [p[1], p[0]]) };
      const def = x.keep === h2.id; await dupHouseJoin(sw); reindex(); KINC.key = ''; const K = IDX.person.get(k.id), t = kinOf(g.id).find(q => q.p.id === k.id), t2 = kinOf(k.id);
      return { def, fam: famOf(h.id).map(p => p.name + '/' + p.rel), rel: K.rel, pa: K.pa === s1.id, ma: K.ma === w1.id, term: t && t.term, mine: t2.filter(q => ['모의자', '모의인'].includes(q.p.name)).map(q => q.p.name + ':' + q.term).sort(), gone: !famOf(h2.id).length }; })()""")
    ok('가정 합치기 도우미에서 남길 가정을 본가로 바꿔 합쳐도 3대가 그대로: 손자는 손자로 옮겨 오고 부모 카드가 이어진다(전에는 조부모의 아들이 되고 친아버지가 형으로 보였다 — 520)', d['def'] and d['rel'] == '손자' and d['pa'] and d['ma'] and d['term'] == '손자' and d['mine'] == ['모의인:아버지', '모의자:할아버지'] and d['gone'], d)
    e = ev("(async () => { " + F_MK + """ const h = nh(), k = mk(h, { name: '모의사', rel: '손자', sex: '남', birth: '2001-01-01', dept: '청년부' }); reindex(); await openHouse(h.id, k.id); return { h: h.id, k: k.id }; })()""")
    page.click('[data-act="edit"]'); f_new('모의오', '세대주', birth='1945-05-05', sex='남'); f_new('모의미', '손녀', birth='2003-03-03'); r = [save()]
    r.append(sorted(f_fam(e['h'])))
    ok('손자 카드부터 적기 시작해도 세대주 · 손녀 줄이 적은 그대로 저장된다 — 아직 없는 세대주 카드에서 적으라고 막지 않는다(521)', r[0] and r[1] == sorted(['모의오/세대주/남/장년부', '모의사/손자/남/청년부', '모의미/손녀/여/청년부']), r)

    section('관계 말 · 나이 · 부서 계정 (18차 발견 522~527 · 17차 449 · 456의 남은 부분)')
    r = ev("(() => { " + F_MK + """ const h = nh(), x = mk(h, { name: '모의신A', rel: '아들', sex: '남', birth: '1990-01-01', dept: '청년부' }), y = mk(h, { name: '모의유', rel: '딸', sex: '여', birth: '1992-01-01', dept: '청년부' }, 1); reindex(); KINC.key = '';
      const t = kinOf(x.id).find(q => q.p.id === y.id), a = [t && t.term, t && t.sure]; y.links = ['sb~' + x.id]; DB.changed = (DB.changed || 0) + 1; KINC.key = ''; const t2 = kinOf(x.id).find(q => q.p.id === y.id); return [a, [t2 && t2.term, t2 && t2.sure]]; })()""")
    ok('부모 줄 없이 아들 · 딸로만 적힌 옛 두 줄은 형제자매 "확인 필요"로 두고(사촌일 수 있다), 주인이 직접 오빠 · 동생으로 적은 사이(sb~ 표시)만 확정한다(522)', r[0][1] == 'ask' and r[1] == ['여동생', 'ok'], r)
    g = ev("(async () => { " + F_MK + """ const h = nh(), fa = mk(h, { name: '모의술', rel: '세대주', sex: '남', birth: '1940-01-01', dept: '장년부' }), mo = mk(h, { name: '모의해', rel: '배우자', sex: '여', birth: '1943-01-01', dept: '장년부' }, 1), k = mk(h, { name: '모의천', rel: '딸', sex: '여', birth: '1970-01-01', dept: '장년부' }, 2), b2 = mk(h, { name: '모의지', rel: '아들', sex: '남', birth: '1968-01-01', dept: '장년부' }, 3); reindex(); S.side = 'a'; go('card'); await openHouse(h.id, k.id); return { h: h.id, k: k.id, b: b2.id }; })()""")
    page.click('[data-act="edit"]'); f_new('모의현', '이모', birth='1950-01-01'); f_new('모의황', '올케', birth='1970-05-05'); f_new('모의우', '조카', sex='남', birth='1995-01-01'); save()
    r = ev("o => famOf(o.h).filter(p => ['모의현', '모의황', '모의우'].includes(p.name)).map(p => [p.name, p.rel, p.sex, (p.links || []).join(',')].join('/')).sort()", g)
    ok('딸 카드에 적은 이모(어머니보다 어림) → 처제, 올케 → 며느리(오빠가 한 분이면 그분의 배우자로), 조카 → 손자: 세대주 기준의 말로 저장된다(523 · 449)', r == sorted(['모의현/처제/여/', '모의황/며느리/여/s~' + g['b'], '모의우/손자/남/']), r)
    f_open(g['h'], ev("DB.people.find(p => p.name === '모의우').id")); v0 = f_rows(False); page.click('[data-act="edit"]'); v1 = f_rows(False); page.click('[data-act="cancel"]')
    ok('손자의 카드: "수정"을 눌러도 손대지 않은 줄의 관계는 볼 때와 같은 말로 보인다(전에는 세대주 기준의 말로 바뀌었다 — 456)', v0 == v1 and len(v0) >= 3, (v0, v1))
    ev("() => { const D = Date; window.__D = D; const o = new D(new D().getFullYear(), 5, 15, 12) - D.now(); window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + o); } static now() { return D.now() + o; } }; }")   # 말일(12월 31일 …)에는 생년만으로도 만 18세가 확실하다 — 한 해의 가운데로 두고 본다
    h1 = ev("(async () => { " + F_MK + """ const h = nh(), fa = mk(h, { name: '모의주', rel: '세대주', sex: '남', birth: '1975-01-01', dept: '장년부' }), k = mk(h, { name: '모의홍', rel: '딸', sex: '여', birth: (YEAR() - 18) + '-' + today().slice(5, 7), dept: '중고등부' }, 1), k2 = mk(h, { name: '모의황B', rel: '딸', sex: '여', birth: (YEAR() - 15) + '-01-01', dept: '중고등부' }, 2); reindex(); S.side = 'e'; go('card'); await openHouse(h.id, k.id); return { h: h.id, k: k.id, k2: k2.id }; })()""")
    page.click('[data-act="edit"]'); f_new('모의랑', '배우자'); page.keyboard.press('Control+s'); r = [toast('생년월일을 일까지 적어 주세요') or f_last()]
    page.click('[data-act="cancel"]'); modal('버리기'); f_open(h1['h'], h1['k2'])
    page.click('[data-act="edit"]'); setv(own('rel'), '동생'); f_new('모의랑', '남편'); page.keyboard.press('Control+s'); r.append(toast('만 18세가 되지 않아') or f_last())
    page.click('[data-act="cancel"]'); modal('버리기')
    ok('생년월일을 월까지만 적어 만 18세가 되었는지 알 수 없으면 일까지 묻고(525), 본인의 관계를 다른 자리로 고치면서 배우자를 적어도 어린 주인은 막는다(526)', r == [True, True], r)
    ev("() => { window.Date = window.__D; }")
    r = ev("(async () => { " + F_MK + """ const h = nh(), p = mk(h, { name: '모의류', rel: '', sex: '남', birth: '1998-01-01', dept: '청년부' }), h2 = nh(), q = mk(h2, { name: '모의희', rel: '남동생', sex: '남', birth: '1999-01-01', dept: '청년부' }); reindex();
      ME.all = false; ME.depts = ['청년부']; ME.dept = '청년부'; S.side = 'e'; go('card'); const out = [];
      for (const [hh, pp, rel] of [[h, p, '아들'], [h2, q, '아내'], [h2, q, '아들']]) { await openHouse(hh.id, pp.id); startEdit(); const row = S.draft.fam.find(x => x.id !== pp.id && !x.name); row.name = '모의새'; row.rel = rel; ownOf(S.draft).touched[row.id] = true; const back = relPrep(S.draft); out.push(back === false && document.querySelector('#toast').textContent.includes('전체 계정에서 합니다')); if (back) back(); await cancelEdit(true); }
      ME.all = true; ME.depts = []; S.side = 'a'; go('card'); return out; })()""")
    ok('부서 계정: 관계가 빈 주인의 카드 · 세대주가 없는 가정의 카드에서도 새 배우자 · 자녀는 저장하지 않고 전체 담당자에게 요청하게 한다(527)', r == [True, True, True], r)

    section('같은 분 창과 이어 적기 (18차 발견 529~534)')
    j = ev("(async () => { " + F_MK + """ const h = nh(), fa = mk(h, { name: '모의나', rel: '세대주', sex: '남', birth: '1945-01-01', dept: '장년부' });
      const h2 = nh(), hu = mk(h2, { name: '모의다', rel: '세대주', sex: '남', birth: '1968-01-01', dept: '장년부' }), w = mk(h2, { name: '모의라', rel: '배우자', sex: '여', birth: '1970-01-01', dept: '장년부' }, 1), k = mk(h2, { name: '모의마', rel: '아들', sex: '남', birth: '1998-01-01', dept: '청년부' }, 2);
      reindex(); await openHouse(h.id, fa.id); return { h: h.id, fa: fa.id, h2: h2.id, w: w.id, k: k.id }; })()""")
    page.click('[data-act="edit"]'); f_new('모의라', '딸', birth='1970-01-01'); page.keyboard.press('Control+s'); page.wait_for_selector('#sm-go')
    t = f_sm(); page.click('#sm-go'); toast('저장했습니다')
    r = ev("o => { const w = IDX.person.get(o.w), k = IDX.person.get(o.k); KINC.key = ''; return [w.hid === o.h2, w.rel, w.pa === o.fa, kinOf(k.id).filter(x => x.p.id === o.w).map(x => x.term)]; }", j)
    ok('아들이 있는 집의 배우자를 딸로 적으면 "옮겨 오기"는 내지 않고 잇기만 — 그 집의 아들이 어머니를 잃지 않는다(529)', t == [['모의라', 'link', ',link,new']] and r == [True, '배우자', True, ['어머니']], (t, r))
    r = ev("(async () => { " + F_MK + """ const h = nh(), x = mk(h, { name: '모의바', rel: '세대주', sex: '여', birth: '1972-01-01', dept: '장년부' }), h2 = nh(), y = mk(h2, { name: '모의아', rel: '세대주', sex: '남', birth: '1968-01-01', dept: '장년부' }); reindex(); const out = [];
      await ACT['new-card'](); let me = S.draft.fam[0]; me.name = '모의바'; me.sex = '남'; me.birth = '1972-01-01'; S.dirty = true; ACT['dup-open'](null, null, x.id); out.push(S.draft.isNew, document.querySelector('#toast').textContent.includes('성별이 다릅니다')); drawHint(); out.push(document.querySelector('#k-hint').textContent.includes('이어 적기'));
      me.name = '모의아'; me.sex = '남'; me.birth = '1968-01-01'; me.lunar = true; ACT['dup-open'](null, null, y.id); out.push(S.draft.isNew, document.querySelector('#toast').textContent.includes('음 · 양')); me.birth = '1968'; me.lunar = false; ACT['dup-open'](null, null, y.id); const o = S.draft.fam.find(p => p.id === y.id); out.push(!S.draft.isNew, o.birth, o.lunar); await cancelEdit(true); return out; })()""")
    ok('새 카드를 이미 있는 카드에 이어 적기: 성별이 다른 카드에는 잇지 않고(위의 "같은 이름" 띠에도 권하지 않는다 — 530), 날짜가 같아도 음 · 양이 다르면 잇지 않으며, 이으면 있던 생년월일을 둔다(531)', r == [True, True, False, True, True, True, '1968-01-01', False], r)
    k5 = ev("(async () => { " + F_MK + """ const ids = []; for (let i = 0; i < 5; i++) { const h = nh(); ids.push(mk(h, { name: '모의자B', rel: '세대주', sex: '남', birth: '1968-01-01', dept: '장년부', phone: '010-0000-201' + i }).id); } reindex();
      await ACT['new-card'](); const me = S.draft.fam[0]; me.name = '모의자B'; me.sex = '남'; me.birth = '1968-01-01'; const k = S.draft.fam[1]; k.name = '모의딸'; k.rel = '딸'; S.dirty = true; renderCard(); return ids; })()""")
    page.keyboard.press('Control+s'); f_title('이미 있는 분입니다')
    r = [page.locator('#modal .btn').count(), page.inner_text('#modal .modal-body').count('휴대폰 끝 201'), page.locator('#modal').get_by_role('button', name='5번 카드에 이어 적기', exact=True).count()]
    modal('취소'); page.click('[data-act="cancel"]'); modal('버리기')
    ok('이름 · 생년월일이 같은 카드가 다섯 장이면 다섯 장 모두 고를 수 있고, 휴대폰 끝자리로 가릴 수 있다(532)', r == [7, 5, 1], r)

    section('옮기기 · 재혼 · 분가의 주소 · 며느리의 짝 (18차 발견 536~541 · 17차 458 · 464)')
    r = ev("(async () => { " + F_MK + """ const mkF = () => { const h = nh(), g = mk(h, { name: '모의차', rel: '세대주', sex: '남', birth: '1945-01-01', dept: '장년부' }), gm = mk(h, { name: '모의카', rel: '배우자', sex: '여', birth: '1947-01-01', dept: '장년부' }, 1), b0 = mk(h, { name: '모의타', rel: '아들', sex: '남', birth: '1972-01-01', dept: '장년부' }, 2);
        const h2 = nh(), s = mk(h2, { name: '모의파', rel: '세대주', sex: '남', birth: '1975-01-01', dept: '장년부' }), w = mk(h2, { name: '모의하', rel: '배우자', sex: '여', birth: '1977-01-01', dept: '장년부' }, 1), k = mk(h2, { name: '모의별', rel: '딸', sex: '여', birth: '2020-01-01', dept: '영유치부' }, 2); s.pa = g.id; s.ma = gm.id; reindex(); return { h, g, s, w, k }; };
      const out = []; for (const ord of ['swk', 'wsk']) { const F = mkF(); for (const c of ord) { await movePerson(F[c].id, F.h.id); reindex(); } KINC.key = ''; const G = kinGraph(); out.push([F.s.rel, F.w.rel, F.k.rel, F.k.pa === F.s.id, F.k.ma === F.w.id, G.mate.get(F.s.id) === F.w.id, (kinOf(F.k.id).find(x => x.p.id === F.s.id) || {}).term]); } return out; })()""")
    ok('분가한 가정을 본가로 되돌릴 때 부모부터 옮겨도, 며느리부터 옮겨도 같다: 아들 · 며느리 · 손녀, 손녀의 부모 카드가 남고 부부가 이어진다(전에는 손녀가 조부모의 딸이 되고 아버지가 오빠로 보였다 — 536 · 458)', r == [['아들', '며느리', '손녀', True, True, True, '아버지']] * 2, r)
    r = ev("(async () => { " + F_MK + """ const h = nh(), g = mk(h, { name: '모의거', rel: '세대주', sex: '남', birth: '1945-01-01', dept: '장년부' }), s1 = mk(h, { name: '모의너', rel: '아들', sex: '남', birth: '1968-01-01', dept: '장년부' }, 1), s2 = mk(h, { name: '모의더', rel: '아들', sex: '남', birth: '1971-01-01', dept: '장년부' }, 2), w = mk(h, { name: '모의러', rel: '며느리', sex: '여', birth: '1970-01-01', dept: '장년부' }, 3);
      const hx = nh(), o = mk(hx, { name: '모의머', rel: '세대주', sex: '남', birth: '1960-01-01', dept: '장년부' }); reindex(); KINC.key = '';
      const ask0 = kinOf(g.id).filter(x => x.p.id === w.id).map(x => x.term + ':' + x.sure); await movePerson(s1.id, hx.id); reindex(); KINC.key = '';
      const a = [(w.links || []).join(','), kinGraph().mate.has(w.id), s1.rel]; const nh2 = splitPerson(s2.id, []); reindex(); await movePerson(w.id, nh2, { as: 'sp' }); reindex(); KINC.key = '';
      return [ask0, a, [w.rel, (w.links || []).join(','), kinGraph().mate.get(s2.id) === w.id]]; })()""")
    ok('아들이 둘인 집의 며느리: 가족 관계에서 빠지지 않고 "확인 필요"로 보인다(541) · 아들 하나가 다른 가정으로 옮겨 가도 남은 아들의 배우자로 정해지지 않고(540) 옛집의 "아들"을 남의 집으로 가져가지 않는다(536) · 분가한 아들 집으로 "배우자로" 옮기면 부부가 된다(539)', r == [['며느리:ask'], ['s~?', False, ''], ['배우자', '', True]], r)
    m = ev("(async () => { " + F_MK + """ const h = nh({}), fa = mk(h, { name: '모의버', rel: '세대주', sex: '남', birth: '1940-01-01', dept: '장년부' }), mo = mk(h, { name: '모의서', rel: '배우자', sex: '여', birth: '1951-01-01', dept: '장년부' }, 1), s = mk(h, { name: '모의어', rel: '아들', sex: '남', birth: '1968-01-01', dept: '장년부' }, 2); h.address = '가상시 본가길 1';
      const h2 = nh({}), w = mk(h2, { name: '모의저', rel: '세대주', sex: '여', birth: '1970-01-01', dept: '장년부' }); h2.address = '가상시 분가길 2'; h2.tel = '02-000-3456'; reindex(); S.side = 'a'; go('card'); await openHouse(h.id, s.id); return { h: h.id, fa: fa.id, mo: mo.id, s: s.id, w: w.id }; })()""")
    page.click('[data-act="edit"]'); setv(f'[data-b="p|{m["mo"]}|note"]', '재혼'); f_new('모의저', '배우자', birth='1970-01-01'); page.keyboard.press('Control+s'); page.wait_for_selector('#sm-go'); page.click('#sm-go'); f_title('분가')
    t = page.inner_text('#modal .modal-body'); v = [page.input_value('#sp-addr'), page.locator('#sp-addr option').count()]; modal('분가하고 저장'); toast('분가했습니다')
    r = ev("o => { const s = IDX.person.get(o.s), nh2 = IDX.house.get(s.hid), hh = IDX.house.get(o.h); return [s.pa === o.fa, s.ma, nh2.address, nh2.tel, hh.address, hh.tel || '']; }", m)
    ok('같은 수정 화면에서 재혼과 배우자를 함께 적어도 새어머니를 친모로 잇지 않는다(537) · 혼자 살던 배우자의 주소가 본가 주소와 다르면 새 가정의 주소를 고르고(기본은 배우자의 주소 · 집전화도 그 주소와 함께), 본가 주소에 남의 집전화가 붙지 않는다(538)', '모의서님은 친부모인지 확인되지 않아 잇지 않습니다' in t and v == ['sp', 2] and r == [True, '', '가상시 분가길 2', '02-000-3456', '가상시 본가길 1', ''], (t, v, r))
    r = ev("(async () => { " + F_MK + """ const h = nh(), g = mk(h, { name: '모의처', rel: '세대주', sex: '남', birth: '1945-01-01', dept: '장년부' }), s = mk(h, { name: '모의커', rel: '아들', sex: '남', birth: '1998-01-01', dept: '청년부' }, 1), w = mk(h, { name: '모의터', rel: '며느리', sex: '여', birth: '1999-01-01', dept: '청년부' }, 2); reindex(); KINC.key = ''; splitPerson(s.id, splitWith(s).map(q => q.id)); return [s.rel, s.dept, w.rel, w.dept, SPLIT_TOLD.length]; })()""")
    ok('정리 ▾ → 분가로 배우자와 함께 나간 청년은 카드에서 배우자를 적을 때와 같이 장년부로 옮긴다(464)', r == ['세대주', '장년부', '배우자', '장년부', 2], r)

    section('합치기 · 출석 · 도우미 (18차 발견 545~548 · 17차 483 · 484)')
    r = ev("(async () => { " + F_MK + """ const h = nh(), x = mk(h, { name: '모의퍼', rel: '아들', sex: '남', birth: '2014-01-01', dept: '초등부' }), z = mk(h, { name: '모의퍼A', rel: '아들', sex: '남', dept: '중고등부' }, 1); reindex();
      attDoc('초등부', '2026-12-20', true).m[x.id] = 1; attDoc('중고등부', '2026-12-20', true).m[z.id] = 1; attDoc('중고등부', '2026-12-13', true).m[z.id] = 1;
      const rp = { id: 'sun|t18', kind: 'sun', dept: '초등부', date: '2026-12-20', why: { [x.id]: '가상 감기', [z.id]: '가상 가족여행' } }; DB.reports.push(rp);
      x.prayY = '아버지 회복'; x.prayYr = '2026'; z.prayY = '회복'; z.prayYr = '2026';
      await mergePeople(x.id, [z.id]); const a = attDoc('초등부', '2026-12-20'), b = DB.att.find(q => q.id === attId('중고등부', '2026-12-20')), c = attDoc('중고등부', '2026-12-13'); DB.reports = DB.reports.filter(q => q !== rp);
      return [a && a.m[x.id], !!(b && b.m[x.id] != null), c && c.m[x.id], rp.why[x.id], z.id in rp.why, prayYAll(x)['2026']]; })()""")
    ok('두 장을 합칠 때: 같은 주일에 두 부서 출석부에 적힌 표시는 남는 카드의 부서 한 곳에만(다른 날짜는 그대로 — 546), 서로 다른 결석 사유는 둘 다 남고(545), 기도제목은 한 줄 전체가 같을 때만 한 번(483)', r == [1, False, 1, '가상 감기 / 가상 가족여행', False, '아버지 회복\n회복'], r)
    r = ev("(() => { " + F_MK + """ const h = nh(), a = mk(h, { name: '모의허', rel: '세대주', sex: '남', dept: '장년부' }), b = mk(h, { name: '모의허A', rel: '배우자', dept: '장년부' }, 1);
      const h1 = nh(), f1 = mk(h1, { name: '모의고', rel: '세대주', sex: '남', dept: '장년부' }), k1 = mk(h1, { name: '모의노', rel: '아들', sex: '남', birth: '1980-02-02' }, 1), k2 = mk(h1, { name: '모의도', rel: '아들', sex: '남' }, 2);
      const h2 = nh(), f2 = mk(h2, { name: '모의로', rel: '세대주', sex: '남', dept: '장년부' }), k3 = mk(h2, { name: '모의노', rel: '아들', sex: '남', birth: '1980-02-02' }, 1), k4 = mk(h2, { name: '모의도', rel: '아들', sex: '남' }, 2); reindex(); KINC.key = '';
      const tw = famTwins().some(t => t.a.hid === h.id), x = dupHouses().find(q => [q.keep, q.drop].includes(h1.id) && [q.keep, q.drop].includes(h2.id)), nm = L => L.map(p => IDX.person.get(p[0]).name).join(',');
      [a, b].forEach(p => { p.links = ['x' + (p === a ? b : a).id]; }); const ap = apartList().P.some(([p, q]) => [p.id, q.id].includes(a.id)); return [tw, x && nm(x.pairs), x && nm(x.weak), ap]; })()""")
    ok('세대주와 배우자로 적힌 동명 두 줄은 생년월일까지 같지 않으면 같은 분 후보로 내지 않고(547), 부모가 다른 두 집의 이름만 같은 자녀는 합치지 않는다(548) · "다른 사람"으로 둔 짝은 도우미 아래 목록에서 되돌릴 수 있다(484)', r == [False, '모의노', '모의도', True], r)

    section('상태와 변동일 (17차 442 · 485 · 18차 발견 551~555)')
    n1 = ev("(async () => { " + F_MK + """ const h = nh(), p = mk(h, { name: '모의모', rel: '세대주', sex: '남', birth: '1940-01-01', dept: '장년부' }), k = mk(h, { name: '모의보', rel: '딸', sex: '여', birth: '1970-01-01', dept: '장년부' }, 1); k.statusDate = '2020-11-03'; k.statusNote = '가상 사유'; reindex(); S.side = 'a'; go('card'); await openHouse(h.id, p.id); return { h: h.id, p: p.id, k: k.id }; })()""")
    page.click('[data-act="edit"]'); st = lambda: [page.input_value(own('status')), page.input_value(own('statusDate'))]
    setv(own('statusNote'), '소천'); setv(own('statusDate'), '2020-11-03'); setv(own('statusNote'), '소천 예정'); r = [st()]
    setv(own('statusNote'), ''); setv(own('statusDate'), '2019-05-05'); setv(own('statusNote'), '소천'); setv(own('statusNote'), '소천 예정'); r.append(st())
    page.select_option(own('status'), '이명'); r.append(st()); page.select_option(own('status'), '재적'); setv(own('statusNote'), ''); setv(own('job'), '가상일터'); r.append(save())
    r.append(ev("o => { const k = IDX.person.get(o.k); return [k.statusDate, k.statusNote]; }", n1))
    ok('사유에 "소천"을 적어 저절로 바뀐 상태는 날짜를 손으로 고친 뒤에도 사유를 바로잡으면 재적으로 돌아오고(442), 손으로 적은 날짜는 칸에 남아 다음에 고른 상태에 쓰인다(552) · 아버지의 직장만 고쳐 저장해도 딸에게 전부터 적혀 있던 변동일 · 사유는 그대로(485)', r == [['재적', '2020-11-03'], ['재적', '2019-05-05'], ['이명', '2019-05-05'], True, ['2020-11-03', '가상 사유']], r)
    n2 = ev("(async () => { " + F_MK + """ const h = nh(), p = mk(h, { name: '모의소', rel: '세대주', sex: '남', birth: '1940-01-01', dept: '장년부' }), k = mk(h, { name: '모의오B', rel: '딸', sex: '여', birth: '1970-01-01', dept: '장년부' }, 1); p.status = '이명'; p.statusDate = '2024-03-01'; k.statusDate = '2020-02-31'; reindex(); await openHouse(h.id, p.id); return { h: h.id, p: p.id }; })()""")
    page.click('[data-act="edit"]'); setv(own('statusDate'), '1930-11-03'); page.select_option(own('status'), '재적'); page.keyboard.press('Control+s'); r = [toast('복적 기록에 남길') or f_last()]
    page.select_option(own('status'), '이명'); setv(own('statusDate'), ''); page.select_option(own('status'), '재적'); r.append(save()); r.append(ev("o => IDX.person.get(o.p).note", n2))
    ok('복적: 태어나기 전 날짜로 고친 이명일은 복적 기록에 남기지 않고 알리며, 지운 날짜는 지운 대로(옛 날짜를 다시 쓰지 않는다 — 553) · 다른 가족에게 적혀 있던 잘못된 변동일(가져온 자료)은 이 카드의 저장을 막지 않는다(555)', r[0] is True and r[1] is True and '복적' in r[2] and '2024-03-01' not in r[2] and '1930' not in r[2], r)
    r = ev("""(async () => { const pr = askOut('시험', '<b>모의</b>님을', '1940-01-01'); const el = document.querySelector('#so-date'); el.value = '1939-12-31'; document.querySelector('#modal .modal-btns .primary').click(); const h1 = document.querySelector('#so-hint').textContent; el.value = '2999-01-01'; document.querySelector('#modal .modal-btns .primary').click(); const h2 = document.querySelector('#so-hint').textContent; closeModal(null); await pr;
      const bd = buildSheet([['이름', '세대주', '관계', '생년월일', '상태', '교적 상태', '변동일'], ['모의조', '모의조', '세대주', '1940-01-01', '소천', '소천', '2999-12-31'], ['모의초', '모의조', '배우자', '1942-01-01', '\\uBCC4\\uC138', '\\uBCC4\\uC138', '']], false), ps = bd.people;
      return [h1.includes('생년월일보다 앞섭니다'), h2.includes('없는 날짜') || h2.includes('오늘보다 뒤'), ps.map(p => [p.name, p.status, p.statusDate, /변동일 2999-12-31\\(확인 필요\\)/.test(p.statusNote)].join('/')), (bd.notes || []).some(n => n.includes('변동일이 달력에 없거나'))]; })()""")
    ok('정리 ▾ → 제적도 카드와 같은 잣대로 태어나기 전 · 오늘보다 뒤인 날을 받지 않고(554), 엑셀의 "상태" · "교적 상태" 두 칸에 모두 소천을 적어도 소천으로 들어오며(551) 맞지 않는 변동일은 사유 칸으로 옮겨 알린다(554 · 555)', r[0] and r[1] and r[2] == ['모의조/소천//true', '모의초/소천//false'] and r[3], r)

    section('기도제목 · 출석 · 월별 (18차 발견 556~563 · 17차 503)')
    r = ev("""(() => { const P = prayInRead([['이름', '2026 새해 기도제목'], ['모의가', '(2025)여름부터'], ['모의나', '(2026)'], ['모의다', '(2026) 겨울의 기도']]); return [P.fileYr, P.map(x => [x.pray, x.yr])]; })()""")
    ok('기도제목 엑셀: 본문일 수 있는 "(2025)여름부터" · "(2026)"은 그대로 두고 "(2026) 글"만 해 표기로 읽는다(557) · 칸 이름에 적힌 해를 읽어 다른 해에는 넣지 않는다(503)', r == ['2026', [['(2025)여름부터', ''], ['(2026)', ''], ['겨울의 기도', '2026']]], r)
    r = ev("""(() => { const out = [numOf('8만원'), numOf('2천원'), numOf('1만5천'), numOf('칠백'), numOf('5,000')];
      const C = monCalc({ ym: '2026-12', w: [{ g: '5,000' }, { g: '오천' }], acc: [], bud: '100000', prev: '칠백', dprev: '칠백' }); out.push(C.sg, C.brem, C.drem, /전월 잔액/.test(C.badT) && /2주 헌금/.test(C.badT) && /찬조금 전월 이월/.test(C.badT));
      const dept = '모의부'; DB.reports.push({ id: monId(dept, '2026-09'), kind: 'mon', dept, ym: '2026-09', bud: '100000', prev: '', dprev: '700', w: [], acc: [{ k: '정규예산', amt: '20000' }] }, { id: monId(dept, '2026-11'), kind: 'mon', dept, ym: '2026-11', bud: '100000', prev: '', dprev: '', gap: '2026-10', w: [], acc: [] });
      const d12 = monNew(dept, '2026-12'), C12 = monCalc(d12); out.push([d12.gap, d12.gapk, C12.brem, C12.drem, C12.gap.includes('11월 보고서의 잔액이 비어')]);
      DB.reports.push({ id: monId(dept, '2026-10'), kind: 'mon', dept, ym: '2026-10', bud: '100000', prev: '80000', dprev: '700', w: [], acc: [] }); const C11 = monCalc(monFind(dept, '2026-11')); out.push(C11.gap.includes('10월 보고서가 생겼습니다'));
      DB.reports = DB.reports.filter(x => x.dept !== dept); return out; })()""")
    ok('월별 보고서: "8만원" · "2천원"은 읽고 "칠백" · "오천"은 0으로 치지 않고 어느 칸인지 알린다(563) · 지난달 잔액이 비어 있었으면 이달도 셈하지 않는다(전에는 예산 전액 · 찬조금 0원으로 돌아왔다 — 561) · 빠졌던 달을 뒤늦게 적으면 그렇게 알린다(562)', r == [80000, 2000, 15000, None, 5000, '', '', '', True, ['2026-11', 'blank', '', '', True], True], r)

    section('직업 · 직분 · 이름 · 소속 · 생일 (18차 발견 564~572)')
    r = ev("""(() => [isDeacon('교육목사'), isDeacon('교육부 집사'), isDeacon('집사 아님'), isDeacon('집사 미임명'), isDeacon('집사 교육 중'), isChristian('비기독교'), isChristian('기독교 아님'), isChristian('기독교(장로교)'), normDate('20161311'), dateOdd(normDate('20161311')), normDate('20160007'), normDate('20160230')])()""")
    ok('"교육목사" · "교육부 집사"는 직분이고 "집사 아님" · "집사 미임명"은 아니다(565) · "비기독교" · "기독교 아님"은 기독교가 아니다(566) · 숫자로 붙여 쓴 13월 · 0월은 없는 날짜로 걸린다(570)', r == [True, True, False, False, False, False, False, True, '2016-13-11', True, '2016-00-07', '2016-02-30'], r)
    r = ev("(() => { " + F_MK + """ const h = nh(), a = mk(h, { name: '모의푸', rel: '세대주', sex: '남', birth: '1970-01-01', dept: '장년부' }), h2 = nh(), b = mk(h2, { name: '모의푸B', rel: '세대주', sex: '남', birth: '1972-01-01', dept: '장년부' }), h3 = nh(), k = mk(h3, { name: '모의미B', rel: '세대주', sex: '여', birth: '2001-01-01', dept: '청년부' }); k.note = '부: 모의푸B'; reindex(); KINC.key = '';
      const s = kinSuggest(k).map(o => o.parent.name); k.note = '부: 모의푸C'; DB.changed = (DB.changed || 0) + 1; KINC.key = ''; return [s, kinSuggest(k).length]; })()""")
    ok('기타의 "부: 모의푸B"는 이름 끝의 구분 글자까지 읽어 그 카드만 권하고, 그런 카드가 없으면 글자를 뗀 다른 카드를 권하지 않는다(567)', r == [['모의푸B'], 0], r)
    ev("ACT['new-card']()"); page.wait_for_function("() => S.editing && S.draft && S.draft.isNew")
    page.fill(own('name'), '모의생'); setv(own('birth'), '2016-01-01'); d1 = page.input_value(own('dept')); setv(own('birth'), '1980-01-01'); d2 = page.input_value(own('dept'))
    setv(own('birth'), str(int(ev('YEAR()')) + 1) + '-01-01'); page.keyboard.press('Control+s'); r = [d1, d2, toast('오늘보다 뒤입니다') or f_last()]
    setv(own('birth'), '2014-01-31'); ev("S.draft.fam[0].lunar = true"); page.keyboard.press('Control+s'); r.append(toast('음력에는 31일이 없습니다') or f_last())
    page.click('[data-act="cancel"]'); modal('버리기')
    ok('새 카드: 생년월일 오타를 바로잡으면 프로그램이 짐작한 소속도 다시 짐작한다(569) · 오늘보다 뒤인 생년월일(572) · 음력 31일(571)은 저장하지 않는다', r == ['초등부', '장년부', True, True], r)
    q = ev("(async () => { " + F_MK + """ const h = nh(), fa = mk(h, { name: '모의직', rel: '세대주', sex: '남', birth: '1975-01-01', dept: '장년부' }), k = mk(h, { name: '모의학', rel: '딸', sex: '여', birth: '2015-01-01', dept: '초등부' }, 1); k.school = '가상별빛초'; reindex(); await openHouse(h.id, fa.id); return { h: h.id, k: k.id }; })()""")
    page.click('[data-act="edit"]'); sel = f'[data-b="p|{q["k"]}|school"]'; r = [page.locator(sel).count(), page.get_attribute(sel, 'placeholder')]
    setv(sel, ''); ev("keepScroll(renderCard)"); r.append(page.locator(sel).count()); page.click('[data-act="cancel"]'); modal('버리기')
    ok('가족 줄의 직업 칸: 학교로 저장되는 줄은 칸에 "학교"라고 알리고, 고치는 동안 학교를 지워도 직장 칸으로 바뀌지 않는다(564)', r == [1, '학교', 1], r)
    ctx.close()

    # ══ 19차 검토(GPT) — 새 발견 573~632와 18차에서 남은 부분 (2026-12-22)
    ctx = new_ctx(); page = ctx.new_page(); watch(page); ev = page.evaluate; page.goto(BASE + '/?demo=1'); page.wait_for_selector('#app:not([hidden])')
    section('같은 분 창 — 다른 사람을 잘못 바꾸지 않기 (19차 발견 573~586)')
    EDIT = lambda h, m: (f_open(h, m), page.click('[data-act="edit"]'))
    def f_new9(n, rel, **kw): page.click('[data-act="add-person"]'); return f_new(n, rel, **kw)   # 빈 줄이 모자라면 새 줄을 만들고
    def wait_sm(): page.keyboard.press('Control+s'); page.wait_for_selector('#sm-go')
    def drop_edit():
        if page.locator('#modal:not([hidden])').count(): ev("closeModal(null)")
        ev("cancelEdit(true)"); page.wait_for_function('() => !S.editing')
    g = ev("(async () => { " + F_MK + """ const h = nh(), a = mk(h, { name: '시늉가', rel: '세대주', sex: '여', birth: '1970-01-01', dept: '장년부' }), gf = mk(h, { name: '시늉나', rel: '부', sex: '남', birth: '1940-01-01', dept: '장년부' }, 1), k = mk(h, { name: '시늉다', rel: '손녀', sex: '여', birth: '1996-01-01', dept: '청년부' }, 2); reindex(); return { h: h.id, k: k.id, gf: gf.id }; })()""")
    EDIT(g['h'], g['k']); f_new9('시늉나', '남편', birth='1940-01-01'); page.keyboard.press('Control+s'); page.wait_for_selector('#modal:not([hidden])')
    r = [modal_title(), page.locator('#sm-go').count()]; ev('closeModal(null)'); page.wait_for_timeout(100); drop_edit()
    ok('같은 집의 할아버지(부)와 이름 · 생년월일이 같은 남편을 손녀의 카드에 적어도 할아버지를 "이미 적힌 같은 분"으로 고르지 않는다(573)', r == ['시늉다님 — 새 가정으로 분가합니다', 0], r)

    g = ev("(async () => { " + F_MK + """ const h = nh(), a = mk(h, { name: '시늉라', rel: '세대주', sex: '남', birth: '1970-01-01', dept: '장년부' }), h2 = nh(), x = mk(h2, { name: '시늉마', rel: '세대주', sex: '여', birth: '1996-02-02', dept: '청년부' }), h3 = nh(); mk(h3, { name: '시늉바', rel: '세대주', sex: '남', birth: '1950-01-01', dept: '장년부' }); reindex(); return { h: h.id, a: a.id, x: x.id, h3: h3.id }; })()""")
    EDIT(g['h'], g['a']); f_new9('시늉마', '딸', birth='1996-02-02'); wait_sm(); f_pick('시늉마', 'link')
    ev("o => { const x = IDX.person.get(o.x); x.birth = '1995-05-05'; reindex(); }", g); page.click('#sm-go')
    r = [toast('다른 분이 방금 고쳤거나 지웠습니다'), ev("o => [S.editing, S.draft.fam.some(p => p.name === '시늉마'), IDX.person.get(o.x).pa]", g)]
    ok('같은 분 창을 열어 둔 사이 그 카드가 고쳐졌으면 고른 것을 쓰지 않고 다시 묻는다 — 적은 줄은 그대로(580)', r == [True, [True, True, '']], r)
    ev("o => { const x = IDX.person.get(o.x); x.birth = '1996-02-02'; reindex(); }", g)
    wait_sm(); f_pick('시늉마', 'link')
    ev("o => { DB.people = DB.people.filter(p => p.id !== o.x); reindex(); }", g); page.click('#sm-go')
    r = [toast('다른 분이 방금 고쳤거나 지웠습니다'), ev("S.editing && S.draft.fam.some(p => p.name === '시늉마')")]
    ok('그 사이 지워진 카드를 고르고 저장해도 새 카드를 말없이 만들지 않는다(579 · 580)', r == [True, True], r); drop_edit()

    g = ev("(async () => { " + F_MK + """ const h = nh(), a = mk(h, { name: '시늉사', rel: '세대주', sex: '남', birth: '1970-01-01', dept: '장년부' }), k = mk(h, { name: '시늉아', rel: '아들', sex: '남', birth: '1999-01-01', dept: '청년부', phone: '010-0000-1901' }, 1), h2 = nh(), hh = mk(h2, { name: '시늉자', rel: '세대주', sex: '남', birth: '1950-01-01', dept: '장년부' }), y = mk(h2, { name: '시늉차', rel: '아들', sex: '남', birth: '1998', lunar: true, dept: '청년부' }, 1); reindex(); return { h: h.id, a: a.id, k: k.id, h2: h2.id, hh: hh.id, y: y.id }; })()""")
    EDIT(g['h'], g['a']); f_new9('시늉아', '아들', birth='2001-07-07', phone='010-0000-1901'); wait_sm(); r = f_sm(); drop_edit()
    ok('이름과 휴대폰이 같아도 생년월일이 다르면 "이미 적힌 같은 분"을 미리 고르지 않는다(581)', r == [['시늉아', '', ',have,new']], r)
    EDIT(g['h2'], g['hh']); f_new9('시늉차', '아들', birth='1998-03-03'); wait_sm(); t = page.inner_text('#modal'); f_pick('시늉차', 'have'); page.click('#sm-go'); toast('저장했습니다')
    r = ['음 · 양' in t, ev("o => { const y = IDX.person.get(o.y); return [y.birth, y.lunar, famOf(o.h2).length]; }", g)]
    ok('음력으로 해만 적힌 줄에 양력 날짜를 넣지 않는다 — 다르다고 알리고 있던 값을 둔다(583)', r == [True, ['1998', True, 2]], r)

    g = ev("(async () => { " + F_MK + """ const h = nh(), f = mk(h, { name: '시늉카', rel: '세대주', sex: '남', birth: '1970-01-01', dept: '장년부' }), k = mk(h, { name: '시늉타', rel: '딸', sex: '여', birth: '1999-01-01', dept: '청년부' }, 1), h2 = nh(), m = mk(h2, { name: '시늉파', rel: '세대주', sex: '남', birth: '1968-01-01', dept: '장년부' }), h3 = nh(), w = mk(h3, { name: '시늉하', rel: '세대주', sex: '여', birth: '1971-01-01', dept: '장년부' }); reindex(); return { h: h.id, f: f.id, k: k.id, h2: h2.id, m: m.id, h3: h3.id, w: w.id }; })()""")
    EDIT(g['h2'], g['m']); f_new9('시늉타', '딸', birth='1999-01-01'); wait_sm(); f_pick('시늉타', 'move'); page.click('#sm-go')
    r = [toast('이미 아버지(시늉카'), ev("o => IDX.person.get(o.k).hid === o.h", g)]; drop_edit()
    ok('다른 집에 아버지가 있는 딸을 이 집 세대주의 딸로 옮겨 와 아버지가 바뀌지 않는다(582)', r == [True, True], r)
    EDIT(g['h3'], g['w']); f_new9('시늉타', '딸', birth='1999-01-01'); wait_sm(); f_pick('시늉타', 'move'); page.click('#sm-go'); toast('저장했습니다')
    r = ev("o => { const k = IDX.person.get(o.k); KINC.key = ''; return [k.hid === o.h3, k.pa === o.f, kinOf(k.id).filter(x => x.p.id === o.w).map(x => x.term)]; }", g)
    ok('아버지 집의 딸을 어머니 집으로 옮겨 오면 아버지는 부모 카드로 남는다(582)', r == [True, True, ['어머니']], r)

    g = ev("(async () => { " + F_MK + """ const h = nh(), a = mk(h, { name: '시늉거', rel: '세대주', sex: '남', birth: '1970-01-01', dept: '장년부' }), h2 = nh(), b = mk(h2, { name: '시늉너', rel: '세대주', sex: '남', birth: '1968-01-01', dept: '장년부' }), w = mk(h2, { name: '시늉더', rel: '배우자', sex: '여', birth: '1971-01-01', dept: '장년부' }, 1); reindex(); return { h: h.id, a: a.id }; })()""")
    EDIT(g['h'], g['a']); f_new9('시늉더', '배우자', birth='1971-01-01'); wait_sm(); t = page.inner_text('#modal'); b0 = page.locator('#sm-go').bounding_box()['y']; drop_edit()
    ok('다른 집의 배우자를 배우자로 적으면 "두 세대주를 합치라"고 하지 않고 그 집의 배우자라고 알린다(584)', '가정의 배우자로 적혀 있어' in t and '다른 가정을 이 가정에 합치기' not in t, t[-400:])

    g = ev("(async () => { " + F_MK + """ for (let i = 0; i < 8; i++) { const h = nh(); mk(h, { name: '시늉러', rel: '세대주', sex: '남', birth: '1968-01-01', dept: '장년부', phone: '010-0000-192' + i }); } reindex(); await ACT['new-card'](); const me = S.draft.fam[0]; me.name = '시늉러'; me.sex = '남'; me.birth = '1968-01-01'; const k = S.draft.fam[1]; k.name = '시늉머'; k.rel = '딸'; S.dirty = true; renderCard(); })()""")
    page.set_viewport_size({'width': 390, 'height': 700}); page.keyboard.press('Control+s'); page.wait_for_selector('#own-new')
    r = [page.locator('#modal [data-own]').count(), page.locator('#own-new').bounding_box()['y'] + page.locator('#own-new').bounding_box()['height'] <= 700, page.locator('#own-x').bounding_box()['y'] < 700]
    ok('이어 적을 후보가 여덟 장이어도 휴대폰에서 "따로 새로 저장 · 취소"가 늘 보인다(585)', r == [8, True, True], r); page.click('#own-x'); page.set_viewport_size({'width': 1440, 'height': 900}); drop_edit()

    g = ev("(async () => { " + F_MK + """ const h = nh(), x = mk(h, { name: '시늉버', rel: '세대주', sex: '남', birth: '1968-01-01', dept: '장년부' }); reindex(); await ACT['new-card'](); const me = S.draft.fam[0]; me.name = '시늉버'; me.sex = '남'; me.birth = '1968-01-01'; const k = S.draft.fam[1]; k.name = '시늉서'; k.rel = '딸'; S.dirty = true; renderCard(); return { x: x.id, n: DB.people.length }; })()""")
    page.keyboard.press('Control+s'); page.wait_for_selector('#modal:not([hidden])'); ev("o => { IDX.person.get(o.x).birth = '1960-01-01'; reindex(); }", g); modal('그 카드에 이어 적기')
    r = [toast('방금 고쳤거나 지웠습니다'), ev("o => [S.editing, DB.people.length === o.n]", g)]; drop_edit()
    ok('이어 적기 창을 열어 둔 사이 그 카드가 고쳐졌으면 이어 적지 않고 다시 묻는다(578)', r == [True, [True, True]], r)

    section('주인 기준 관계 — 같은 뜻의 말 · 어린 주인 · 세대주 없는 가정 (19차 발견 576 · 577 · 590~595)')
    g = ev("(async () => { " + F_MK + """ const h = nh(), a = mk(h, { name: '시늉어', rel: '세대주', sex: '남', birth: '1970-01-01', dept: '장년부' }), w = mk(h, { name: '시늉저', rel: '배우자', sex: '여', birth: '1972-01-01', dept: '장년부' }, 1), k = mk(h, { name: '시늉처', rel: '딸', sex: '여', birth: '1999-01-01', dept: '청년부' }, 2), br = mk(h, { name: '시늉커', rel: '동생', sex: '여', birth: '1975-01-01', dept: '장년부' }, 3); reindex(); return { h: h.id, a: a.id, w: w.id, k: k.id, br: br.id }; })()""")
    EDIT(g['h'], g['k']); setv(f'[data-b="p|{g["w"]}|rel"]', '모'); r = [save(), ev("o => IDX.person.get(o.w).rel", g)]
    ok('딸의 카드에서 "어머니"를 "모"로 고쳐 적어도 같은 뜻이면 저장된 관계(배우자)가 그대로다(576)', r == [True, '배우자'], r)
    EDIT(g['h'], g['br']); setv(own('rel'), '여동생'); f_new9('시늉터', '남편', birth='1973-01-01'); page.keyboard.press('Control+s'); page.wait_for_selector('#modal:not([hidden])')
    r = [modal_title()]; modal('분가하고 저장'); toast('저장했습니다'); r.append(ev("o => { const b = IDX.person.get(o.br); return [b.rel, famOf(b.hid).map(p => p.name + '/' + p.rel).join()]; }", g))
    ok('동생을 여동생으로 고치면서 남편을 적어도 남편은 그분의 배우자로(세대주의 배우자가 아니라) 저장된다(592)', r == ['시늉커님 — 새 가정으로 분가합니다', ['세대주', '시늉커/세대주,시늉터/배우자']], r)
    ev("(async () => { await ACT['new-card'](); })()"); page.wait_for_function('() => S.editing && S.draft.isNew'); setv(own('name'), '시늉퍼'); setv(own('sex'), '여'); setv(own('birth'), ev("(YEAR() - 14) + '-01-01'")); f_new9('시늉허', '남편')
    page.keyboard.press('Control+s'); r = [toast('만 18세가 되지 않아'), ev('S.editing')]; drop_edit()
    ok('세대주로 시작한 새 카드도 어린 주인에게 배우자 · 자녀를 적으면 막는다(593)', r == [True, True], r)
    g = ev("(async () => { " + F_MK + """ const h = nh(), k = mk(h, { name: '시늉고', rel: '손녀', sex: '여', birth: '1999-01-01', dept: '청년부' }), h2 = nh(), y = mk(h2, { name: '시늉노', rel: '손녀', sex: '여', birth: (YEAR() - 12) + '-01-01', dept: '초등부' }); reindex(); return { h: h.id, k: k.id, h2: h2.id, y: y.id }; })()""")
    EDIT(g['h'], g['k']); f_new9('시늉도', '남동생', birth='2003-01-01'); r = [save(), sorted(f_fam(g['h'])), f_rows(False)]
    ok('세대주 없는 손녀의 카드에 남동생: 손자로 저장되고 두 분은 형제자매로 이어진다(594)', r[0] and r[1] == sorted(['시늉고/손녀/여/청년부', '시늉도/손자/남/청년부']) and r[2] and r[2][0].split('/')[1] in ('남동생', '동생'), r)
    EDIT(g['h2'], g['y']); f_new9('시늉로', '남편'); page.keyboard.press('Control+s'); r = [toast('만 18세가 되지 않아'), ev('S.editing')]; drop_edit()
    ok('세대주 없는 손녀의 카드도 어린 주인에게 배우자를 적으면 막는다(594)', r == [True, True], r)
    g = ev("(async () => { " + F_MK + """ const h = nh(), a = mk(h, { name: '시늉모', rel: '세대주', sex: '남', birth: '1970-01-01', dept: '장년부' }), w = mk(h, { name: '시늉보', rel: '배우자', sex: '여', birth: '1972-06-01', dept: '장년부' }, 1), b = mk(h, { name: '시늉소', rel: '아들', sex: '남', birth: '1996-01-01', dept: '청년부' }, 2), k = mk(h, { name: '시늉오', rel: '딸', sex: '여', birth: '1999-01-01', dept: '청년부' }, 3); reindex(); return { h: h.id, k: k.id, b: b.id }; })()""")
    EDIT(g['h'], g['k']); f_new9('시늉조', '형수', birth='1996-01-01'); f_new9('시늉초', '올케', birth='1997-01-01'); f_new9('시늉코', '이모'); rid = f_new9('시늉토', '이모', birth='1972-04-25'); ev("id => { S.draft.fam.find(p => p.id === id).lunar = true; }", rid)
    r = [save(), ev("o => { const f = famOf(o.h), l = n => (f.find(p => p.name === n).links || []).join(); return [l('시늉조') === 's~' + o.b, l('시늉초'), f.find(p => p.name === '시늉코').rel, f.find(p => p.name === '시늉토').rel]; }", g), [x for x in f_rows(False) if '이모' in x]]
    ok('한 오빠에게 형수 · 올케가 둘이면 둘째는 "짝 미정"(590) · 이모의 위아래를 모르면(생일 없음 · 음 · 양이 다른 같은 해) "배우자의 자매"로 두고 딸에게는 이모로 보인다(595)', r[0] and r[1] == [True, 's~?', '배우자의 자매', '배우자의 자매'] and len(r[2]) == 2, r)
    EDIT(g['h'], g['k']); f_new9('시늉포', '형부', sex='여'); page.keyboard.press('Control+s'); r = toast('맞지 않습니다'); drop_edit()
    ok('형부 + 여처럼 관계 말과 성별이 어긋나면 알린다(591)', r)
    g = ev("(async () => { " + F_MK + """ const h = nh(), p = mk(h, { name: '시늉호', rel: '형제', sex: '남', birth: '1999-01-01', dept: '청년부' }), q = mk(h, { name: '시늉구', rel: '', sex: '여', birth: '2000-01-01', dept: '청년부' }, 1); reindex(); ME.all = false; ME.depts = ['청년부']; ME.dept = '청년부'; S.side = 'e'; go('card'); await openHouse(h.id, p.id); return { h: h.id, q: q.id }; })()""")
    page.click('[data-act="edit"]'); setv(f'[data-b="p|{g["q"]}|rel"]', '배우자'); page.keyboard.press('Control+s'); r = [toast('전체 계정에서 합니다'), ev("o => IDX.person.get(o.q).rel", g)]; drop_edit(); ev("ME.all = true; ME.depts = []; ME.dept = ''; go('card')")
    ok('부서 계정이 이미 있던 줄을 배우자로 바꿔 적어도 저장하지 않는다(577)', r == [True, ''], r)

    section('분가 창 · 두 집 합치기 · 옮기기 (19차 발견 575 · 587 · 597~603 · 18차 536 · 538)')
    g = ev("(async () => { " + F_MK + """ const h = nh(), a = mk(h, { name: '시늉누', rel: '세대주', sex: '남', birth: '1965-01-01', dept: '장년부' }), k = mk(h, { name: '시늉두', rel: '아들', sex: '남', birth: '1995-01-01', dept: '청년부' }, 1), h2 = nh(), w = mk(h2, { name: '시늉루', rel: '세대주', sex: '여', birth: '1996-01-01', dept: '청년부' }); h.address = '가상시 한빛로 11'; h2.address = '가상시 새봄로 22'; h2.tel = '02-000-3456'; reindex(); return { h: h.id, k: k.id, h2: h2.id, w: w.id }; })()""")
    EDIT(g['h'], g['k']); f_new9('시늉루', '아내', birth='1996-01-01'); wait_sm(); f_pick('시늉루', 'move'); page.click('#sm-go'); page.wait_for_selector('#sp-addr')
    page.select_option('#sp-addr', 'home'); y0 = page.locator('#modal .modal-btns .primary').bounding_box()['y']; modal('계속 적기'); page.wait_for_function("() => document.querySelector('#modal').hidden"); page.wait_for_timeout(150)
    page.keyboard.press('Control+s'); page.wait_for_selector('#sp-addr'); r = [page.input_value('#sp-addr')]
    ev("o => { IDX.person.get(o.w).job = '시늉회사'; IDX.house.get(o.h2).updated = 'zz'; reindex(); }", g); modal('분가하고 저장'); toast('저장했습니다')
    r.append(ev("o => { const w = IDX.person.get(o.w); return [w.job, w.rel, w.note.includes('새봄로 22'), w.note.includes('02-000-3456'), IDX.house.get(w.hid).address]; }", g))
    ok('분가 창에서 고른 주소는 "계속 적기"로 다녀와도 그대로이고(597), 창을 열어 둔 사이 다른 담당자가 적은 직장은 옛 값으로 덮이지 않는다(575)', r == ['home', ['시늉회사', '배우자', True, True, '가상시 한빛로 11']], r)
    g = ev("(async () => { " + F_MK + """ const h = nh(), a = mk(h, { name: '시늉무', rel: '세대주', sex: '남', birth: '1965-01-01', dept: '장년부' }), h2 = nh(), w = mk(h2, { name: '시늉부', rel: '세대주', sex: '여', birth: '1966-01-01', dept: '장년부' }), h3 = nh(), c = mk(h3, { name: '시늉수', rel: '세대주', sex: '남', birth: '1960-01-01', dept: '장년부' }), h4 = nh(), e = mk(h4, { name: '시늉우', rel: '세대주', sex: '여', birth: '1961-01-01', dept: '장년부' }); h.address = '가상시 한빛로 1'; h2.address = '가상시 새봄로 2'; h2.tel = '02-000-3456'; h3.address = '가상시 한빛로 3'; h4.tel = '02-000-3456'; reindex(); return { h: h.id, a: a.id, w: w.id, h3: h3.id, c: c.id, e: e.id }; })()""")
    for (hh, mm, nn, bb) in ((g['h'], g['a'], '시늉부', '1966-01-01'), (g['h3'], g['c'], '시늉우', '1961-01-01')):
        EDIT(hh, mm); f_new9(nn, '배우자', birth=bb); wait_sm(); f_pick(nn, 'move'); page.click('#sm-go'); toast('저장했습니다')
    r = ev("o => [IDX.person.get(o.w).note, IDX.house.get(o.h).tel, IDX.person.get(o.e).note, IDX.house.get(o.h3).tel]", g)
    ok('함께 살게 되어 옛집이 없어질 때 옛 주소 · 전화를 기타에 남기고(598), 주소 없이 전화만 있던 집의 번호를 새 주소에 붙이지 않는다(538)', '새봄로 2' in r[0] and '02-000-3456' in r[0] and r[1] == '' and '02-000-3456' in r[2] and r[3] == '', r)
    r = ev("(async () => { " + F_MK + """ const h = nh(), a = mk(h, { name: '시늉주', rel: '세대주', sex: '남', birth: '1970-01-01', dept: '장년부' }), ak = mk(h, { name: '시늉추', rel: '딸', sex: '여', birth: '2005-01-01', dept: '중고등부' }, 1), h2 = nh(), b = mk(h2, { name: '시늉쿠', rel: '세대주', sex: '여', birth: '1972-01-01', dept: '청년부' }), bk2 = mk(h2, { name: '시늉투', rel: '아들', sex: '남', birth: '2006-01-01', dept: '중고등부' }, 1); reindex();
      const why = wedBad(b, a); await joinHouses(h.id, [h2.id], { [h2.id]: 'sp' }); KINC.key = ''; const G = kinGraph(), P = id => [...(G.par.get(id) || [])];
      return [why, b.rel, b.dept, ak.pa === a.id, P(ak.id).includes(b.id), bk2.ma === b.id, P(bk2.id).includes(a.id), kinOf(ak.id).filter(x => x.p.id === b.id).map(x => x.sure)[0], kinOf(bk2.id).filter(x => x.p.id === a.id).map(x => x.sure)[0]]; })()""")
    ok('자녀가 있는 두 집을 부부로 합치면 양쪽 자녀 모두 친부모는 남고 새 배우자는 "확인 필요"(599), 배우자가 된 분은 장년부로(602)', r == ['', '배우자', '장년부', True, False, True, False, 'ask', 'ask'], r)
    r = ev("(async () => { " + F_MK + """ const h = nh(), a = mk(h, { name: '시늉푸', rel: '세대주', sex: '남', birth: '1945-01-01', dept: '장년부' }), h2 = nh(), b = mk(h2, { name: '시늉후', rel: '세대주', sex: '여', birth: '1972-01-01', dept: '장년부' }), h3 = nh(), c = mk(h3, { name: '시늉그', rel: '세대주', sex: '여', birth: (YEAR() - 15) + '-01-01', dept: '중고등부' }), h4 = nh(), e = mk(h4, { name: '시늉느', rel: '세대주', sex: '남', birth: '1950-01-01', dept: '장년부' }), w = mk(h4, { name: '시늉드', rel: '배우자', sex: '여', birth: '1951-01-01', dept: '장년부' }, 1); b.pa = a.id; reindex(); return [wedBad(b, a), wedBad(c, a), wedBad(b, e)]; })()""")
    ok('합칠 때 배우자로 고를 수 없는 사이와 까닭: 부모 · 자녀 · 만 18세 미만(601), 이미 배우자가 있음(600)', '부모 · 자녀' in r[0] and '만 18세' in r[1] and '이미 배우자(시늉드)' in r[2], r)
    g = ev("(async () => { " + F_MK + """ const h = nh(), e = mk(h, { name: '시늉르', rel: '세대주', sex: '남', birth: '1950-01-01', dept: '장년부' }), w = mk(h, { name: '시늉므', rel: '배우자', sex: '여', birth: '1951-01-01', dept: '장년부' }, 1), h2 = nh(), b = mk(h2, { name: '시늉브', rel: '세대주', sex: '여', birth: '1955-01-01', dept: '장년부' }); reindex(); await openHouse(h.id, e.id); return { h2: h2.id }; })()""")
    page.click('[data-act="card-menu"]'); page.get_by_text('다른 가정을 이 가정에 합치기').click(); page.fill('#pk-q', '시늉브'); page.click(f'[data-pk="{g["h2"]}"]'); page.wait_for_selector('#modal .modal-btns')
    r = [page.locator('#modal').get_by_role('button', name='배우자', exact=True).count(), '배우자는 고를 수 없습니다' in page.inner_text('#modal')]; modal('취소')
    ok('정리의 합치기 창: 이미 배우자가 있으면 배우자 단추가 없고 까닭이 보인다(600)', r == [0, True], r)
    r = ev("(async () => { " + F_MK + """ const h = nh(), a = mk(h, { name: '시늉스', rel: '세대주', sex: '남', birth: '1950-01-01', dept: '장년부' }), s1 = mk(h, { name: '시늉으', rel: '아들', sex: '남', birth: '1980-01-01', dept: '장년부' }, 1), s2 = mk(h, { name: '시늉즈', rel: '아들', sex: '남', birth: '1982-01-01', dept: '장년부' }, 2), w1 = mk(h, { name: '시늉츠', rel: '며느리', sex: '여', dept: '장년부' }, 3), w2 = mk(h, { name: '시늉크', rel: '며느리', sex: '여', dept: '장년부' }, 4); w1.links = ['s~' + s1.id]; reindex(); KINC.key = ''; const G = kinGraph(), m = [G.mate.get(s1.id) === w1.id, G.mate.has(s2.id)]; await openHouse(h.id, a.id); document.querySelector('[data-act="kin-tree"]').click(); return m; })()"""); page.wait_for_selector('#modal:not([hidden])'); t = page.inner_text('#modal'); ev('closeModal(null)')
    ok('며느리 한 분의 짝을 정해도 남은 아들 · 며느리가 저절로 부부가 되지 않고(603), 가계도에는 "배우자 확인 필요"로 보인다(541)', r == [True, False] and '시늉크' in t and '배우자 확인 필요' in t, (r, t[:300]))
    r = ev("(async () => { " + F_MK + """ const h = nh(), a = mk(h, { name: '시늉트', rel: '딸', sex: '여', birth: '1999-01-01', dept: '청년부' }), b = mk(h, { name: '시늉프', rel: '아들', sex: '남', birth: '2001-01-01', dept: '청년부' }, 1), h2 = nh(), b2 = mk(h2, { name: '시늉프', rel: '세대주', sex: '남', birth: '2001-01-01', dept: '청년부' }); a.links = ['sb~' + b2.id]; b.links = []; reindex(); await mergePeople(b.id, [b2.id], { stay: true }); KINC.key = ''; return [a.links.join() === 'sb~' + b.id, kinOf(a.id).filter(x => x.p.id === b.id).map(x => x.sure)[0]]; })()""")
    ok('형제로 이어 둔 카드를 합치면 표시가 남는 카드로 옮겨져 형제 관계가 남는다(587)', r[0] and r[1] == 'ok', r)
    r = ev("(async () => { " + F_MK + """ const h = nh(), a = mk(h, { name: '시늉흐', rel: '세대주', sex: '남', birth: '1965-01-01', dept: '장년부' }), w = mk(h, { name: '시늉기', rel: '배우자', sex: '여', birth: '1967-01-01', dept: '장년부' }, 1), k = mk(h, { name: '시늉니', rel: '딸', sex: '여', birth: '1995-01-01', dept: '장년부' }, 2), h2 = nh(), z = mk(h2, { name: '시늉디', rel: '세대주', sex: '남', birth: '1990-01-01', dept: '장년부' }); reindex(); await movePerson(k.id, h2.id); return [k.pa === a.id, k.ma === w.id]; })()""")
    ok('딸이 먼저 떠나도 아버지 · 어머니 두 분과의 선이 남는다(536)', r == [True, True], r)

    section('합칠 만한 가정 · 출석 기록 · 표시한 짝 (19차 발견 612~621)')
    r = ev("(async () => { " + F_MK + """ const two = (o1, o2) => { const h = nh(), h2 = nh(); return [h, h2, ...o1.map((o, i) => mk(h, o, i)), ...o2.map((o, i) => mk(h2, o, i))]; };
      const A = two([{ name: '시늉리', rel: '세대주', sex: '남', birth: '1960-01-01' }, { name: '시늉미', rel: '배우자', sex: '여', birth: '1962-01-01' }, { name: '시늉비', rel: '아들', sex: '남' }], [{ name: '시늉리', rel: '세대주', sex: '남', birth: '1960-01-01' }, { name: '시늉시', rel: '배우자', sex: '여', birth: '1965-01-01' }, { name: '시늉비', rel: '아들', sex: '남' }]);
      const B = two([{ name: '시늉이', rel: '세대주', sex: '남' }, { name: '시늉지', rel: '딸', sex: '여', birth: '1990-01-01' }], [{ name: '시늉치', rel: '세대주', sex: '남' }, { name: '시늉지', rel: '딸', sex: '여', birth: '1990-01-01', lunar: true }, { name: '시늉키', rel: '아들', sex: '남' }]); mk(B[0], { name: '시늉키', rel: '아들', sex: '남' }, 3);
      reindex(); const D = dupHouses(), a = D.find(d => [d.keep, d.drop].includes(A[0].id)), b = D.find(d => [d.keep, d.drop].includes(B[0].id)); return [a && a.pairs.length, a && a.weak.length, b ? b.pairs.length : 'none']; })()""")
    ok('세대주가 같아도 배우자가 다르면 이름만 같은 자녀는 합칠 짝에서 뺀다(615) · 음 · 양이 다른 같은 날짜는 같은 생일로 보지 않는다(616)', r[0] == 1 and r[1] == 1 and r[2] in (0, 'none'), r)
    r = ev("""(() => { const mkd = (dept, date, m) => ({ id: dept + date, dept, date, m }), keep = DB.att; const a = DB.people[0], b = DB.people[1], d0 = a.dept; DB.att = [mkd('초등부', '2026-03-01', { [a.id]: 0 }), mkd('중고등부', '2026-03-01', { [b.id]: 1 }), mkd('초등부', '2026-03-08', { [a.id]: 1 }), mkd('중고등부', '2026-03-08', { [b.id]: 1 }), mkd('초등부', '2026-02-01', { [a.id]: 1 }), mkd('중고등부', '2026-02-01', { [a.id]: 1 })];
      const R0 = DB.reports; DB.reports = [{ kind: 'sun', why: { [a.id]: '감기 / 여행', [b.id]: '감기' }, auto: { cls: [{ gone: [{ pid: a.id, n: 'x' }, { pid: b.id, n: 'x' }] }], lng: [] } }];
      bookMove(b.id, a.id); const out = [DB.att.map(d => d.dept.slice(0, 2) + d.date.slice(5) + ':' + JSON.stringify(Object.values(d.m))).join(' '), DB.reports[0].why[a.id], DB.reports[0].auto.cls[0].gone.length]; DB.att = keep; DB.reports = R0; return out; })()""")
    ok('카드를 합칠 때 출석한 부서의 기록을 지키고, 둘 다 출석이면 남는 카드가 출석한 부서, 전부터 겹치던 다른 날짜는 그대로(617) · 결석 사유는 되풀이하지 않는다(545)', r == ['중고03-01:[1] 초등03-08:[1] 초등02-01:[1] 중고02-01:[1]', '감기 / 여행', 1], r)
    r = ev("(async () => { " + F_MK + """ const h = nh(), a = mk(h, { id: 'hzz1', name: '시늉티', rel: '세대주', sex: '남' }), h2 = nh(), b = mk(h2, { id: 'hzz2', name: '시늉티', rel: '세대주', sex: '남' }); a.links = ['xhzz2']; b.links = ['xhzz1']; reindex(); return apartList().P.some(p => p[0].name === '시늉티'); })()""")
    ok('카드 번호가 h로 시작해도 "다른 사람" 목록에 나온다(618)', r is True, r)
    r = ev("(async () => { " + F_MK + """ const h = nh(), a = mk(h, { name: '시늉피', rel: '세대주', sex: '남', birth: '1970-01-01', dept: '장년부' }), k = mk(h, { name: '시늉히', rel: '아들', sex: '남', birth: '1999-01-01', dept: '청년부' }, 1), h2 = nh(), f = mk(h2, { name: '시늉개', rel: '세대주', sex: '남', birth: '1968-01-01', dept: '장년부' }); k.pa = f.id; reindex(); await openHouse(h.id, a.id); return [...document.querySelectorAll('.fam tbody tr[data-mid] input')].slice(0, 2).map(i => i.value); })()""")
    ok('다른 집의 아버지가 이어진 아들은 세대주의 카드에 "아들?"로 보인다(621)', r == ['시늉히', '아들?'], r)
    r = ev("(async () => { " + F_MK + """ const h = nh(), a = mk(h, { name: '시늉내', rel: '세대주', sex: '남', birth: '1950-01-01', dept: '장년부' }), s = mk(h, { name: '시늉대', rel: '아들', birth: '1980-01-01', dept: '장년부' }, 1), h2 = nh(), s2 = mk(h2, { name: '시늉대', rel: '세대주', birth: '1980-01-01', dept: '장년부' }), g1 = mk(h2, { name: '시늉래', rel: '아들', sex: '남', birth: '2010-01-01', dept: '중고등부' }, 1); s2.sex = ''; s.sex = ''; s.rel = '자녀'; reindex(); await dupHouseJoin({ keep: h.id, drop: h2.id, pairs: [[s.id, s2.id]], weak: [] }); return [g1.hid === h.id, g1.rel]; })()""")
    ok('성별이 빈 두 카드를 합쳐도 손자가 조부의 아들로 되지 않는다(613)', r == [True, '손자'], r)

    section('날짜 · 직분 · 종교 · 복적 (19차 발견 604~609 · 18차 555)')
    r = ev("[normDate('261311'), normDate('2016년13월11일'), normDate('20280101'.replace('2028', String(YEAR() + 2))), normDate('201603'), normDate('260311'), normDate('650312')].map((v, i) => (i === 2 ? !dateOK(v) : v))")
    ok('없는 날짜는 날짜 꼴로 풀려 저장할 때 걸리고, 바른 날짜는 그대로 읽는다(606)', r == ['2026-13-11', '2016-13-11', True, '2016-03', '2026-03-11', '1965-03-12'], r)
    r = ev("[['집사 교육', '집사 교육 수료', '집사 미 임명', '집사 임명 안 받음'].map(isDeacon), ['교육목사', '집사', '권사(20)', '교육부 집사'].map(isDeacon), ['기독교(장로교 아님)', '기독교', '불교에서 기독교로 개종'].map(isChristian), ['기독교에서 불교로 개종', '기독교 아님', '비기독교'].map(isChristian)]")
    ok('집사 교육 · 미 임명 · 안 받음은 임명이 아니다(607) · "장로교 아님"은 기독교, "불교로 개종"은 비교인(609)', r == [[False] * 4, [True] * 4, [True] * 3, [False] * 3], r)
    g = ev("(async () => { " + F_MK + """ const h = nh(), a = mk(h, { name: '시늉매', rel: '세대주', sex: '남', birth: '1970-01-01', dept: '장년부', status: '이명', statusDate: '2010-01-01' }), b = mk(h, { name: '시늉배', rel: '배우자', sex: '여', birth: '1972-01-01', dept: '장년부', status: '이명', statusDate: '20161311' }, 1); reindex(); return { h: h.id, a: a.id, b: b.id }; })()""")
    EDIT(g['h'], g['a']); page.select_option(own('status'), '재적'); setv(own('statusDate'), '2012-02-02'); r = [save(), ev("o => [IDX.person.get(o.a).note, IDX.person.get(o.a).statusDate, IDX.person.get(o.b).statusDate]", g)]
    ok('재적을 먼저 고른 뒤 적은 날짜가 복적 기록에 남고(604), 손대지 않은 배우자의 옛 변동일은 저장을 막지 않고 적힌 그대로다(555)', r[0] and '이명 2012-02-02' in r[1][0] and r[1][1:] == ['', '20161311'], r)
    g = ev("(async () => { " + F_MK + """ const h = nh(), a = mk(h, { name: '시늉새', rel: '세대주', sex: '남', birth: '1970-01-01', dept: '장년부', status: '이명', statusDate: '1960-01-01' }); reindex(); return { h: h.id, a: a.id }; })()""")
    EDIT(g['h'], g['a']); page.select_option(own('status'), '재적'); page.keyboard.press('Control+s'); r = [toast('생년월일보다 앞섭니다'), ev('S.editing')]; drop_edit()
    ok('태어나기 전의 옛 이명일은 복적 기록으로 남기지 않고 알린다(605)', r == [True, True], r)

    section('월별 보고서 · 기도제목 · 엑셀 (19차 발견 610 · 611 · 622~632)')
    r = ev("[['1만5천', '3만2천5백', '1만5000', '8만원', '2천'].map(numOf), ['2원5천원', '1만2만', '5천1만'].map(numOf), gsum({ g: ['8만원', '20,000', '', ''] }), gsum({ g: ['몰라', '1', '', ''] })]")
    ok("'8만원'은 80,000 · 자리가 겹친 '1만2만' · '2원5천원'은 읽지 않는다(626) · 주일 헌금도 같게 읽는다(625)", r == [[15000, 32500, 15000, 80000, 2000], [None, None, None], '100,000', '확인 필요'], r)
    r = ev("""(() => { const m = Object.assign(MON0(), { id: 'zz', dept: '초등부', ym: '2026-05', bud: '100000', prev: '80000', dprev: '10000', acc: [{ item: '간식', amt: '10000' }, { item: '교재', amt: '몰라' }, {}] }), C = monCalc(m), m2 = Object.assign({}, m, { acc: [{ k: '찬조금 지출', item: '간식', amt: '몰라' }] }), C2 = monCalc(m2); return [C.brem, C.rate, C.drem, C2.brem, C2.drem]; })()""")
    ok('읽지 못한 지출이 있으면 그 재원의 잔액만 비워 둔다(627)', r == ['', '', '10,000', '80,000', ''], r)
    r = ev("""(() => { const R0 = DB.reports; DB.reports = R0.filter(x => x.dept !== '초등부'); const p = Object.assign(MON0(), { id: monId('초등부', '2026-04'), dept: '초등부', ym: '2026-04', bud: '100000', acc: [{ item: '가', amt: '몰라' }] }); DB.reports.push(p); const n = monNew('초등부', '2026-05'), a = [n.gapk, monCalc(n).brem]; p.acc[0].amt = '1000'; const g = monCalc(n).gap; DB.reports = R0; return [...a, g.includes('잔액이 채워졌습니다')]; })()""")
    ok('지난달에 읽지 못한 지출이 있으면 이달 잔액도 비워 두고(627), 지난달을 고치면 다시 가져오라고 알린다(624)', r == ['blank', '', True], r)
    r = ev("""(() => { const R0 = DB.reports, dept = '초등부', ym = '2026-05', ss = monSuns(ym); DB.reports = R0.filter(x => x.dept !== dept); const sr = Object.assign(SUN0(), { id: sunId(dept, ss[0]), dept, date: ss[0], g: ['1000', '', '', ''], newc: [{ k: '새친구', n: '가나' }] }); DB.reports.push(sr);
      S.side = 'e'; const b = bk(); b.dept = dept; b.kind = 'mon'; const d = monNew(dept, ym); Object.assign(b.mon, { ed: true, d, id: null }); S.view = 'rep'; renderRep(); d.w[0].x = '새친구 가나다'; d.w[1].g = '7000'; d.w[1].n = '2'; sr.newc.push({ k: '새친구', n: '라마' }); ACT['b-mrep-pull'](); const out = [d.w[0].x, d.w[1].g, d.w[1].n, d.w[0].g]; b.mon.ed = false; b.mon.d = null; b.mon.dirty = false; DB.reports = R0; S.side = 'a'; go('card'); return out; })()""")
    ok('이름을 고쳐 적은 뒤 새 이름이 더해지면 그 이름만 덧붙이고(622), 주일 보고서가 없는 주의 손으로 적은 헌금 · 새친구는 남긴다(623)', r == ['새친구 가나다 · 새친구 라마', '7000', '2', '1,000'], r)
    r = ev("""(() => { const y = YEAR(), n = DB.people.find(p => p.status === '재적' && DB.people.filter(q => q.name === p.name).length === 1).name, t = rows => { PIN.rows = prayInRead(rows); PIN.fileYr = PIN.rows.fileYr || ''; return prayInPlan(String(y)); };
      const a = t([['이름', y + ' 새해 기도제목'], [n, `(${y - 1}) 기도 하나`]]), b = t([['이름', y + ' 새해 기도제목'], [n, `(${y}) 기도 둘`]]); PIN.rows = []; PIN.fileYr = ''; return [a.put.length, a.offYr.length, b.put.length]; })()""")
    ok('칸 이름의 해와 줄의 해가 다르면 넣지 않는다(629)', r == [0, 1, 1], r)
    r = ev("""(() => { const H = ['이름', '세대주', '관계', '생년월일', '음양', '상태', '교적 상태'], rows = [H, ['시늉해', '시늉해', '세대주', '1970-13-01', '', '소천', '이명'], ['시늉애', '시늉해', '배우자', '1972-01-31', '음', '', ''], ['시늉재', '시늉해', '아들', (YEAR() + 1) + '-01-01', '', '', '']]; return [false, true].map(l => { const b = buildSheet(rows, l); return [b.people.map(p => [p.name, p.birth, p.status, p.note.includes('확인 필요')].join('/')), b.notes.some(n => n.includes('어느 쪽인지 정하지 않고')), b.notes.some(n => n.includes('음력 31일'))]; }); })()""")
    ok('엑셀: 상태가 소천 · 이명으로 어긋나면 보관에 두고 알리며(610), 없는 생년월일은 믿을 수 있는 데까지만 넣고 기타에 남긴다(611) — 오래된 명단도 같다', all(x == [['시늉해/1970/보관/true', '시늉애/1972-01/재적/true', '시늉재//재적/true'], True, True] for x in r), r)
    g = ev("(async () => { " + F_MK + """ const h = nh(), a = mk(h, { name: '시늉채', rel: '세대주', sex: '남', birth: '1970-01-01', dept: '장년부', guide: '시늉캐(B)', note: '부: 시늉태 (B) / 모: 시늉패 B' }), h2 = nh(), b = mk(h2, { name: '시늉캐B', rel: '세대주', sex: '남', birth: '1960-01-01', dept: '장년부' }), h3 = nh(), f = mk(h3, { name: '시늉태B', rel: '세대주', sex: '남', birth: '1940-01-01', dept: '장년부' }), h4 = nh(), m = mk(h4, { name: '시늉패B', rel: '세대주', sex: '여', birth: '1942-01-01', dept: '장년부' }); reindex(); await openHouse(h.id, a.id); const s = kinSuggest(a).map(x => x.k + x.parent.name).sort().join(); document.querySelector('[data-act="open-guide"]').click(); return { s, b: b.id }; })()"""); page.wait_for_timeout(200)
    r = [g['s'], ev('S.mid') == g['b']]
    ok('기타의 "부: 이름 (B)" · "이름 B"(588)와 인도자 "이름(B)"(589)도 그 카드를 찾는다', r == ['ma시늉패B,pa시늉태B', True], r)
    EDIT(ev("IDX.person.get(S.mid).hid"), g['b']); a0 = page.inner_text('#vis-n'); page.click('[data-act="add-visit"]'); page.fill('.vis textarea >> nth=0', '시늉 심방'); page.dispatch_event('.vis textarea >> nth=0', 'change'); r = [a0, page.inner_text('#vis-n')]; drop_edit()
    ok('심방 기록을 적는 동안 건수가 바로 바뀐다(514)', r == ['', '1건'], r)

    r = ev("(async () => { " + F_MK + """ const h = nh(), a = mk(h, { name: '시늉강', rel: '세대주', sex: '남', birth: '1950-01-01' }), k = mk(h, { name: '시늉낭', rel: '아들', sex: '남' }, 1), h2 = nh(), a2 = mk(h2, { name: '시늉강', rel: '세대주', sex: '남', birth: '1950-01-01' }), w = mk(h2, { name: '시늉당', rel: '아들', sex: '남', birth: '1980-01-01' }, 1), k2 = mk(h2, { name: '시늉낭', rel: '아들', sex: '남' }, 2); k.pa = a2.id; reindex(); await dupHouseJoin({ keep: h.id, drop: h2.id, pairs: [[a.id, a2.id]], weak: [[k.id, k2.id]] }); reindex(); KINC.key = ''; const t = famTwins().find(t => [t.a.id, t.b.id].includes(k2.id)); return [k2.hid === h.id, t ? t.sure : 'none']; })()""")
    ok('이름만 같아 합치지 않은 두 줄은 한 집이 된 뒤에도 약한 후보로만 남는다(614)', r == [True, False], r)
    r = ev("(async () => { " + F_MK + """ const h = nh(), p1 = mk(h, { name: '시늉랑', rel: '세대주', sex: '남', birth: '1950-01-01' }), h2 = nh(), q = mk(h2, { name: '시늉랑', rel: '세대주', sex: '남', birth: '1950-01-01' }), c = mk(h2, { name: '시늉망', rel: '아들', sex: '남', birth: '1980-01-01' }, 1); p1.pa = c.id; reindex(); KINC.key = ''; const n = await dupHouseJoin({ keep: h.id, drop: h2.id, pairs: [[p1.id, q.id]], weak: [] }); return [n, c.pa]; })()""")
    ok('합치지 못한 짝이면 미리 이어 둔 부모 카드도 되돌린다(612)', r == [0, ''], r)
    g = ev("(async () => { " + F_MK + """ const h = nh(), a = mk(h, { name: '시늉방', rel: '세대주', sex: '남', birth: '1940-01-01', dept: '장년부' }), w = mk(h, { name: '시늉상', rel: '배우자', sex: '여', birth: '1942-01-01', dept: '장년부' }, 1); for (let i = 0; i < 3; i++) { const h2 = nh(), s = mk(h2, { name: '시늉아들' + '가나다'[i], rel: '세대주', sex: '남', birth: (1965 + i) + '-01-01', dept: '장년부' }), d = mk(h2, { name: '시늉며늘' + '가나다'[i], rel: '배우자', sex: '여', birth: (1966 + i) + '-01-01', dept: '장년부' }, 1); s.pa = a.id; s.ma = w.id; for (let j = 0; j < 3; j++) { const c = mk(h2, { name: '시늉손주' + i + j, rel: '아들', sex: '남', birth: '199' + j + '-01-01', dept: '장년부' }, 2 + j); } } reindex(); await openHouse(h.id, a.id); const cut = [...document.querySelectorAll('#kinsum .ks-g')].slice(0, 2).map(e => e.scrollWidth <= e.clientWidth + 1); return [document.querySelector('#kinsum').innerText, cut]; })()""")
    ok('요약 줄: 배우자 · 자녀의 이름은 줄어들지 않고 며느리 · 손주는 수로 보인다(596)', '시늉상' in g[0] and '시늉아들다' in g[0] and '9명' in g[0] and g[1] == [True, True], g)
    page.set_viewport_size({'width': 1280, 'height': 860}); ys = []
    for n in (1, 3):
        ev("async n => { const p = ask('높이 시험', '<p>' + '긴 글입니다. '.repeat(n * 40) + '</p>', [{ label: '저장', cls: 'primary', val: 1 }], 'fit still'); }", n); page.wait_for_timeout(50); ys.append(round(page.locator('#modal .primary').bounding_box()['y'])); ev('closeModal(null)')
    page.set_viewport_size({'width': 1440, 'height': 900})
    ok('넓은 화면에서도 글의 길고 짧음에 따라 창의 단추가 움직이지 않는다(543 · 586)', ys[0] == ys[1], ys)
    r = ev("""(() => { const y = YEAR(), one = DB.people.filter(p => p.status === '재적' && DB.people.filter(q => q.name === p.name).length === 1).slice(0, 2).map(p => p.name); prayInOpen(); const st = rows => { PIN.rows = prayInRead(rows); PIN.fileYr = PIN.rows.fileYr || ''; PIN.file = 'x'; prayInPreview(); return document.querySelector('#pin-pv').innerText; };
      document.querySelector('#pin-year').value = String(y); const a = st([['이름', '새해 기도제목'], [one[0], `(${y - 7}) 기도 하나`]]); PIN.rows = [{ line: 2, name: 'x', pray: 'y', yr: '', cands: [IDX.person.values().next().value.id], pid: IDX.person.values().next().value.id, st: 'amb' }]; PIN.fileYr = ''; prayInPreview(); const b = document.querySelector('#pin-pv').innerText; closeModal(null); PIN.rows = []; return [a.includes('년만 넣을 수 있습니다'), a.includes('파일의 해로 바꾸면'), b.includes('모두 골랐습니다')]; })()""")
    ok('고를 수 없는 해이면 "바꾸면 넣습니다"라고 하지 않고(631), 이미 고른 줄은 "고르지 못한" 수에서 뺀다(632)', r == [True, False, True], r)
    r = ev("""()=>{const H=['이름','세대주','관계','성별','생년월일','교적 상태','주소'],y=YEAR(),A='가상시 무지개길 1';
const P=[['시늉부','시늉부','세대주','남','1965-01-01','재적',A],['시늉모','시늉부','배우자','여','1967-01-01','재적',A],['시늉자','시늉부','아들','남',(y-30)+'-01-01','재적',A]],Q=[['시늉자','시늉자','세대주','남',(y-30)+'-01-01','재적',A],['시늉처','시늉자','배우자','여',(y-29)+'-01-01','재적',A],['시늉딸','시늉자','딸','여',(y-3)+'-01-01','재적',A]];
return [[...P,...Q],[...Q,...P]].map(R=>{const b=buildSheet([H,...R],false);return b.people.map(p=>[p.name,p.rel,p.dept,b.houses.findIndex(h=>h.id===p.hid),(p.links||[]).join(),p.pa?1:0].join('/'));});}""")
    ok('부모 집의 아들 줄과 자기 집의 세대주 줄이 한 엑셀에 함께 있어도 혼인한 분은 두 줄 모두 장년부(463)', all([x.split('/')[2] for x in L if x.startswith('시늉자/')] == ['장년부', '장년부'] for L in r), r)
    g = ev("(async () => { " + F_MK + """ const h = nh(), a = mk(h, { name: '시늉앙', rel: '세대주', sex: '남', birth: '1970-01-01', dept: '장년부' }), k = mk(h, { name: '시늉장', rel: '딸', sex: '여', birth: (YEAR() - 14) + '-01-01', dept: '중고등부', school: '가상별빛중' }, 1); reindex(); return { h: h.id, a: a.id, k: k.id }; })()""")
    EDIT(g['h'], g['a']); bt = f'[data-act="job-kind"][data-mid="{g["k"]}"]'; r = [page.inner_text(bt)]; page.click(bt); r.append(page.inner_text(bt)); setv(f'[data-b="p|{g["k"]}|job"]', '가상일터'); r += [save(), ev("o => { const k = IDX.person.get(o.k); return [k.job, k.school]; }", g)]
    ok('가족 줄의 직업 칸: 학교인지 직장인지 늘 보이고 그 자리에서 바꿀 수 있다(564)', r == ['학교', '직장', True, ['가상일터', '']], r)
    section('결혼한 자녀는 무조건 분가 — 카드로는 따로, 주소는 같게 (2026-12-22 교역자 결정, 463)')
    r = ev("""() => { const H = ['이름', '세대주', '관계', '성별', '생년월일', '주소', '결혼'], A = '가상시 무지개길 1', K0 = DB, out = {};
      const R = (n, h, rel, s, b, w) => [n, h, rel, s, b, A, w || ''], P = [R('늘봄부', '늘봄부', '세대주', '남', '1960-01-01'), R('늘봄모', '늘봄부', '배우자', '여', '1962-01-01')];
      const Q = [R('늘봄자', '늘봄자', '세대주', '남', '1990-01-01'), R('늘봄처', '늘봄자', '배우자', '여', '1991-01-01'), R('늘봄손', '늘봄자', '아들', '남', '2018-01-01')], S = R('늘봄자', '늘봄부', '아들', '남', '1990-01-01');
      const U = [...P, S, R('늘봄처', '늘봄부', '며느리', '여', '1991-01-01'), R('늘봄손', '늘봄부', '손자', '남', '2018-01-01')], D = [...P, R('늘봄녀', '늘봄부', '딸', '여', '1988-01-01', '이혼')], N = [...P, R('늘봄막', '늘봄부', '아들', '남', '1996-01-01')];
      const see = () => { reindex(); KINC.key = ''; return DB.houses.map(h => famOf(h.id).filter(p => p.name.startsWith('늘봄')).map(p => p.name.slice(2) + ':' + p.rel + (p.pa ? '(' + IDX.person.get(p.pa).name.slice(2) + ')' : '')).join(' ') + '|' + h.address).filter(s => s[0] !== '|').sort(); };
      const run = (files, lite) => { const s0 = JSON.stringify([DB.people, DB.houses, DB.visits]); files.forEach(f => { applyBundle(buildSheet([H, ...f], !!lite)); reindex(); }); const v = see(), c = mergeCands().filter(x => famOf(x.from).concat(famOf(x.to)).some(p => p.name.startsWith('늘봄'))).length; const z = JSON.parse(s0); DB.people = z[0]; DB.houses = z[1]; DB.visits = z[2]; reindex(); return [v, c]; };
      out.a = [[P.concat([S], Q)], [Q.concat(P, [S])], [P.concat([S]), Q], [Q, P.concat([S])], [U], [U, U], [P.concat([S]), Q, P.concat([S]), Q]].map(f => run(f)); out.lite = run([P.concat([S], Q)], true); out.liteU = run([U, U], true); out.d = run([D, D]); out.n = run([N]); return out; }""")
    A9 = '가상시 무지개길 1'; two = sorted(['부:세대주 모:배우자|' + A9, '자:세대주(부) 처:배우자 손:아들(자)|' + A9]); two0 = sorted(['부:세대주 모:배우자|' + A9, '자:세대주(부) 처:배우자 손:아들|' + A9])
    ok('엑셀: 부모와 주소가 같은 결혼한 아들은 한 파일 · 두 파일 · 거꾸로 · 부모 밑에 며느리 · 손자로 적힌 꼴 · 되풀이해 넣기 모두 따로 한 가정(주소는 같게, 부모 카드는 이음)이고, 도우미가 도로 합치라고 하지 않는다', all(x[0] in (two, two0) and x[1] == 0 for x in r['a']), r['a'])
    ok('… 오래된 명단 방식도 같고, 결혼 칸이 "이혼"인 딸도 까닭을 묻지 않고 분가 · 미혼인 아들은 부모 집에 그대로', len(r['lite'][0]) == 2 and len(r['liteU'][0]) == 2 and r['d'][0] == sorted(['부:세대주 모:배우자|' + A9, '녀:세대주(부)|' + A9]) and r['n'][0] == ['부:세대주 모:배우자 막:아들|' + A9], (r['lite'], r['liteU'], r['d'], r['n']))
    section('카드 주인 · 부모 · 동시에 고친 줄 · 옛 연락처 (20차 발견 633~647)')
    EDIT = lambda h, m: (f_open(h, m), page.click('[data-act="edit"]'))
    def f_nw(n, rel, **kw): page.click('[data-act="add-person"]'); return f_new(n, rel, **kw)
    def wait_sm(): page.keyboard.press('Control+s'); page.wait_for_selector('#sm-go')
    def wait_t(t): page.keyboard.press('Control+s'); page.wait_for_function("t => document.querySelector('#modal') && !document.querySelector('#modal').hidden && document.querySelector('#modal').innerText.includes(t)", arg=t)
    def drop_edit():
        if page.locator('#modal:not([hidden])').count(): ev("closeModal(null)")
        ev("cancelEdit(true)"); page.wait_for_function('() => !S.editing')
    KIN = "const ks = id => { KINC.key = ''; return kinOf(id).map(x => x.p.name + '/' + x.term + (x.sure === 'ask' ? '?' : '')).sort(); };"
    fam20 = lambda js: ev("(async () => { " + F_MK + KIN + js + " })()")
    look = lambda js, g: ev("o => { " + KIN + " const P = id => IDX.person.get(id); " + js + " }", g)

    g = fam20("""const h = nh(), a = mk(h, { name: '누리가', rel: '세대주', sex: '남', birth: '1940-01-01', dept: '장년부' }), w = mk(h, { name: '누리나', rel: '배우자', sex: '여', dept: '장년부' }, 1), k = mk(h, { name: '누리다', rel: '딸', sex: '여', birth: '1975-01-01', dept: '장년부' }, 2), i = mk(h, { name: '누리라', rel: '배우자의 자매', sex: '여', birth: '1960-01-01', dept: '장년부' }, 3); reindex(); return { h: h.id, a: a.id, w: w.id, k: k.id, i: i.id };""")
    EDIT(g['h'], g['i']); f_nw('누리마', '딸', birth='2000-01-01'); page.keyboard.press('Control+s'); page.wait_for_selector('#modal:not([hidden])'); r = [modal_title()]; modal('분가하고 저장'); toast('저장했습니다')
    r.append(look("const c = DB.people.find(p => p.name === '누리마'); return [c.hid === P(o.i).hid && c.hid !== o.h, ks(c.id).filter(t => /어머니|아버지/.test(t))];", g))
    ok('이모(배우자의 자매)의 카드에 적은 딸은 이모의 딸로 — 원래 세대주 부부의 딸이 되지 않는다(633)', r == ['누리라님 — 새 가정으로 분가합니다', [True, ['누리라/어머니']]], r)

    g = fam20("""const h = nh(), l = mk(h, { name: '누리바', rel: '세대주', sex: '남', birth: '1968-01-01', phone: '010-0000-2301', dept: '장년부' }), p = mk(h, { name: '누리사', rel: '아들', sex: '남', birth: '1998-01-01', dept: '청년부' }, 1), h2 = nh(), d = mk(h2, { name: '누리바', rel: '세대주', sex: '남', birth: '1960-01-01', phone: '010-0000-2302', dept: '장년부' }); reindex(); return { h: h.id, l: l.id, p: p.id, h2: h2.id, d: d.id };""")
    EDIT(g['h2'], g['d']); f_nw('누리사', '아들', birth='1998-01-01'); wait_sm(); f_pick('누리사', 'move'); page.click('#sm-go')
    r = [toast('이름이 같은 다른 카드'), look("return [P(o.p).hid === o.h, ks(o.p)];", g)]; drop_edit()
    ok('이름만 같은 다른 아버지에게 아들이 넘어가지 않는다(634)', r == [True, [True, ['누리바/아버지']]], r)
    g = fam20("""const h = nh(), l = mk(h, { name: '누리아', rel: '세대주', birth: '1968-01-01', dept: '장년부' }), y = mk(h, { name: '누리자', rel: '배우자', sex: '여', birth: '1970-01-01', dept: '장년부' }, 1), p = mk(h, { name: '누리차', rel: '아들', sex: '남', birth: '1998-01-01', dept: '청년부' }, 2), h2 = nh(), d = mk(h2, { name: '누리카', rel: '세대주', sex: '남', birth: '1960-01-01', dept: '장년부' }), h3 = nh(), q = mk(h3, { name: '누리타', rel: '세대주', birth: '1961-01-01', dept: '장년부' }), h4 = nh(), l4 = mk(h4, { name: '누리파', rel: '세대주', sex: '남', birth: '1966-01-01', dept: '장년부' }), p4 = mk(h4, { name: '누리하', rel: '아들', sex: '남', birth: '1997-01-01', dept: '청년부' }, 1); reindex(); return { h: h.id, l: l.id, p: p.id, h2: h2.id, d: d.id, h3: h3.id, q: q.id, h4: h4.id, p4: p4.id };""")
    EDIT(g['h2'], g['d']); f_nw('누리차', '아들', birth='1998-01-01'); wait_sm(); f_pick('누리차', 'move'); page.click('#sm-go'); r = [toast('성별이 비어 있어'), look("return P(o.p).hid === o.h", g)]; drop_edit()
    EDIT(g['h3'], g['q']); f_nw('누리하', '아들', birth='1997-01-01'); wait_sm(); f_pick('누리하', 'move'); page.click('#sm-go'); r += [toast('성별이 비어 있어'), look("return P(o.p4).hid === o.h4", g)]; drop_edit()
    ok('어느 한쪽 부모의 성별이 비어 있으면 부모를 바꾸거나 셋으로 늘리지 않고 성별을 먼저 적게 한다(635)', r == [True] * 4, r)

    r = []
    for rel in ('손녀', '조카'):
        g = fam20("const h = nh(), k = mk(h, { name: '누리거" + rel[0] + "', rel: '" + rel + "', sex: '여', birth: '1998-01-01', dept: '청년부' }); reindex(); return { h: h.id, k: k.id };")
        EDIT(g['h'], g['k']); f_nw('누리너' + rel[0], '남동생', birth='2000-01-01'); f_nw('누리더' + rel[0], '여동생', birth='2002-01-01'); s1 = save()
        page.click('[data-act="edit"]'); f_nw('누리러' + rel[0], '세대주', sex='남', birth='1940-01-01'); s2 = save()
        r.append([s1, s2, look("const H = DB.people.find(p => p.hid === o.h && p.rel === '세대주'); return [ks(o.k).map(t => t.split('/')[1]), ks(H.id).map(t => t.split('/')[1]).sort()];", g)])
    ok('손녀 · 조카의 카드에 동생을 적고 뒤에 세대주를 적어도 동생은 동생이다 — 조카의 동생이 세대주의 동생이 되지 않는다(636)', r[0] == [True, True, [['남동생', '여동생', '할아버지'], ['손녀', '손녀', '손자']]] and r[1] == [True, True, [['남동생', '여동생'], []]], r)
    g['tree'] = look("return kinTrees(o.k).length", g)

    r = []
    for rel in ('딸', '손녀'):
        ev("(async () => { await ACT['new-card'](); })()"); page.wait_for_function('() => S.editing && S.draft.isNew'); setv(own('name'), '누리머' + rel[0]); setv(own('sex'), '여'); setv(own('birth'), '1980-01-01'); setv(own('rel'), rel); f_nw('누리버' + rel[0], '남편'); s = save()
        r.append([s, sorted(ev("famOf(S.hid).map(p => p.name + '/' + p.rel)"))])
    ev("(async () => { await ACT['new-card'](); })()"); page.wait_for_function('() => S.editing && S.draft.isNew'); setv(own('name'), '누리서'); setv(own('sex'), '여'); setv(own('birth'), '2014-01-01'); setv(own('rel'), '손녀'); f_nw('누리어', '남편'); page.keyboard.press('Control+s'); r.append([toast('만 18세가 되지 않아'), own('rel') and ev('S.editing')]); drop_edit()
    ok('새 카드의 주인을 딸 · 손녀로 적어도 남편은 주인의 남편이다 · 어린 주인은 막는다(637)', r == [[True, sorted(['누리머딸/세대주', '누리버딸/배우자'])], [True, sorted(['누리머손/세대주', '누리버손/배우자'])], [True, True]], r)

    g = fam20("""const h = nh(), a = mk(h, { name: '누리저', rel: '세대주', sex: '남', birth: '1985-01-01', dept: '장년부' }), k = mk(h, { name: '누리처', rel: '동생', sex: '여', birth: '1990-01-01', dept: '장년부' }, 1), m = mk(h, { name: '누리커', rel: '', sex: '남', birth: '1988-01-01', dept: '장년부' }, 2); reindex(); return { h: h.id, a: a.id, k: k.id, m: m.id };""")
    EDIT(g['h'], g['k']); setv(f'[data-b="p|{g["m"]}|rel"]', '남편'); page.keyboard.press('Control+s'); page.wait_for_selector('#modal:not([hidden])'); r = [modal_title()]; modal('분가하고 저장'); toast('저장했습니다'); r.append(look("return [P(o.m).hid === P(o.k).hid, P(o.m).hid !== o.h, ks(o.k), ks(o.a).filter(t => /배우자$/.test(t.split('/')[1]) && t.split('/')[1] === '배우자')];", g))
    ok('여동생의 카드에서 이미 있던 줄을 남편으로 고쳐도 여동생의 남편이 되어 분가한다(638)', r == ['누리처님 — 새 가정으로 분가합니다', [True, True, r[1][2], []]] and '누리커/배우자' in r[1][2], r)

    GK = lambda r0, krel='손자': fam20("const h = nh(), a = mk(h, { name: '누리할', rel: '세대주', sex: '여', birth: '1955-01-01', dept: '장년부' }), k = mk(h, { name: '누리손', rel: '" + krel + "', sex: '남', birth: '2018-01-01', dept: '영유치부' }, 1), m = mk(h, { name: '누리엄', rel: '" + r0 + "', sex: '여', birth: '1988-01-01', dept: '장년부', status: '타교인' }, 2); reindex(); return { h: h.id, a: a.id, k: k.id, m: m.id };")
    GV = "const T = i => kinOf(o.k).find(x => x.id === i || (x.p && x.p.id === i)); return [P(o.m).rel, P(o.k).ma === o.m, P(o.k).rel, ks(o.k).map(t => t.split('/')[1]).sort()];"; r = []
    for r0, kr in (('어머니', '손자'), ('', '손자'), ('며느리', '손자'), ('딸', '손자'), ('', '외손자')):
        g = GK(r0, kr); EDIT(g['h'], g['k']); setv(f'[data-b="p|{g["m"]}|rel"]', '어머니'); r.append([save(), look(GV, g), ev("i => [...document.querySelectorAll('.fam tr[data-mid]')].find(t => t.dataset.mid === i).querySelector('[data-b$=\"|rel\"]').value", g['m'])])
    ok('할머니가 세대주인 손자의 카드에서 이미 있던 줄을 어머니로 고치면 손자의 어머니가 된다(증조할머니로 잘못 저장된 분도 다시 적으면 바로잡힌다). 딸 · 며느리로 적혀 있었으면 그 자리 그대로(2026-12-30 교역자)', [x[1][:3] for x in r] == [['며느리', True, '손자'], ['며느리', True, '손자'], ['며느리', True, '손자'], ['딸', True, '손자'], ['딸', True, '외손자']] and all(x[0] and x[2] == '어머니' and '어머니' in x[1][3] and not any('증조' in t for t in x[1][3]) for x in r), r)
    g = GK('며느리'); EDIT(g['h'], g['k']); setv(f'[data-b="p|{g["m"]}|rel"]', '어머니'); f_nw('누리압', '아버지', birth='1985-01-01'); f_nw('누리형', '형', birth='2015-01-01'); f_nw('누리곰', '고모', birth='1990-01-01'); r = [save(), look("const q = n => DB.people.find(p => p.name === n && p.hid === o.h), f = q('누리압'), b = q('누리형'); return [f.rel, b.rel, q('누리곰').rel, P(o.k).pa === f.id, P(o.k).ma === o.m, b.pa === f.id, b.ma === o.m, ks(o.k).map(t => t.split('/')[1]).sort(), ks(o.m).map(t => t.split('/')[1]).sort()];", g)]
    ok('… 아버지 · 형 · 고모를 새로 적어도 손자 기준으로 읽는다: 그 집의 아들 · 손자 · 딸, 부모가 이어지고 부모끼리는 부부', r[0] and r[1][:7] == ['아들', '손자', '딸', True, True, True, True] and r[1][7] == sorted(['어머니', '아버지', '형', '고모', '할머니']) and '남편' in ' '.join(r[1][8]) + ('남편' if '배우자' in r[1][8] else ''), r)
    g = GK(''); EDIT(g['h'], g['k']); setv(f'[data-b="p|{g["m"]}|rel"]', '어머니'); setv(f'[data-b="p|{g["m"]}|birth"]', '1930-01-01'); page.keyboard.press('Control+s'); r = [toast('열다섯 살 이상 많아'), ev("i => S.draft.fam.find(p => p.id === i).rel", g['m'])]; drop_edit()
    ok('… 세대주보다 훨씬 나이 많은 분은 어머니로 넣지 않고 알린다. 적은 말은 그대로 남는다', r == [True, '어머니'], r)

    g = fam20("""const h = nh(), a = mk(h, { name: '누리터', rel: '세대주', sex: '남', birth: '1945-01-01', dept: '장년부' }), k = mk(h, { name: '누리퍼', rel: '아들', sex: '남', birth: '2014-01-01', dept: '초등부' }, 1); reindex(); return { h: h.id, a: a.id, k: k.id };""")
    EDIT(g['h'], g['a']); f_nw('누리허', '며느리', birth='1970-01-01'); r = [save(), look("return [ks(o.k).filter(t => /배우자/.test(t)), P(o.k).dept];", g)]
    ok('초등부 아들 하나뿐인 집에 며느리를 적어도 그 아이의 배우자가 되지 않는다(639)', r == [True, [[], '초등부']], r)

    g = fam20("""const h = nh(), a = mk(h, { name: '누리고', rel: '세대주', sex: '남', birth: '1970-01-01', dept: '장년부' }), h2 = nh(), b = mk(h2, { name: '누리고B', rel: '세대주', sex: '남', birth: '1972-01-01', dept: '장년부' }); const ks2 = ['부: 누리고  B', '부: 누리고B집사', '부: 누리고 B님', '부: 누리고(B 집사)', '부: 누리고 52세'].map((n, i) => { const x = nh(); return mk(x, { name: '누리노' + i, rel: '세대주', sex: '여', birth: '2001-01-01', dept: '청년부', note: n }).id; }); reindex(); const G = kinSuggest(); return ks2.map(id => G.filter(x => x.p.id === id).map(x => x.parent.name).join());""")
    ok('기타의 "부: 이름B"는 띄어쓰기 수 · 뒤에 붙은 직분과 상관없이 B를 권한다(640)', g == ['누리고B'] * 4 + ['누리고'], g)

    g = fam20("""const h = nh(), s = mk(h, { name: '누리도', rel: '세대주', sex: '남', birth: '1965-01-01', dept: '장년부' }), k = mk(h, { name: '누리로', rel: '아들', sex: '남', birth: '1995-01-01', dept: '청년부' }, 1), h2 = nh(), w = mk(h2, { name: '누리모', rel: '세대주', sex: '여', birth: '1999-01-01', phone: '010-0000-2121', dept: '청년부' }), h3 = nh(), t = mk(h3, { name: '누리보', rel: '세대주', sex: '여', birth: '2019-01-01', dept: '영유치부' }), h4 = nh(), z = mk(h4, { name: '누리소', rel: '세대주', sex: '남', birth: '1970-01-01', dept: '장년부' }); reindex(); return { h: h.id, k: k.id, w: w.id, t: t.id, h2: h2.id, h4: h4.id };""")
    EDIT(g['h'], g['k']); f_nw('누리모', '배우자', birth='1999-01-01', phone='010-0000-2222'); f_nw('누리보', '딸', birth='2019-01-01'); wait_sm(); f_pick('누리모', 'new'); f_pick('누리보', 'move'); page.click('#sm-go'); page.wait_for_function("() => document.querySelector('#modal h2').innerText.includes('분가')")
    ev("o => { const t = IDX.person.get(o.t); t.hid = o.h4; t.rel = '딸'; reindex(); }", g); modal('분가하고 저장'); r = [toast('방금 고쳤습니다')]; wait_sm(); r.append([[x[0], x[1]] for x in f_sm()]); drop_edit()
    ok('분가 창을 띄운 사이 딸의 카드만 바뀌면 딸의 답만 다시 묻는다 — 배우자에 답한 "다른 분"은 그대로(641)', r[0] and ['누리모', 'new'] in r[1] and [x for x in r[1] if x[0] == '누리보'][0][1] != 'new', r)

    g = fam20("""const h = nh(), f = mk(h, { name: '누리초', rel: '세대주', sex: '남', birth: '1965-01-01', dept: '장년부' }), k = mk(h, { name: '누리오', rel: '아들', sex: '남', birth: '1995-01-01', dept: '청년부' }, 1), h2 = nh(), w = mk(h2, { name: '누리조', rel: '세대주', sex: '여', phone: '010-0000-2131', dept: '청년부' }), h3 = nh(), q = mk(h3, { name: '누리조', rel: '세대주', sex: '여', phone: '010-0000-7666', dept: '청년부' }); reindex(); return { h: h.id, k: k.id, w: w.id, q: q.id };""")
    EDIT(g['h'], g['k']); f_nw('누리조', '배우자', phone='010-0000-2131'); wait_sm(); r = [ev("o => document.querySelector('#modal [data-sm]').value === 'move|' + o.w", g)]; page.click('#sm-go'); page.wait_for_function("() => document.querySelector('#modal h2').innerText.includes('분가')"); modal('계속 적기')
    ev("o => { IDX.person.get(o.w).phone = '010-0000-9999'; IDX.person.get(o.q).phone = '010-0000-2131'; reindex(); }", g); wait_sm(); r.append(ev("o => document.querySelector('#modal [data-sm]').value === 'move|' + o.q", g)); drop_edit()
    ok('휴대폰이 같아 고른 분의 번호가 그 사이 다른 분에게 옮겨 갔으면 다시 묻고, 지금 그 번호를 쓰는 분을 보인다(642)', r == [True, True], r)

    FAM = lambda pre, zex='', kex='', zh='', hh="address: '가상시 본가길 1', tel: '010-0000-1122'": fam20("const h = nh(), f = mk(h, { name: '" + pre + "부', rel: '세대주', sex: '남', birth: '1970-01-01', dept: '장년부' }), k = mk(h, { name: '" + pre + "딸', rel: '딸', sex: '여', birth: '2001-01-01', dept: '청년부' }, 1), h2 = nh(), z = mk(h2, { name: '" + pre + "남', rel: '세대주', sex: '남', birth: '1999-03-01', dept: '청년부', phone: '010-0000-9898', " + zex + " }); Object.assign(h, { " + hh + " }); Object.assign(h2, { address: '가상시 분가길 2', tel: '010-0000-3456', " + zh + " }); reindex(); return { h: h.id, f: f.id, k: k.id, h2: h2.id, z: z.id };")
    def split_to(g, name, **kw):
        EDIT(g['h'], g['k']); f_nw(name, '남편', birth='1999-03-01', **kw); wait_sm(); f_pick(name, 'move'); page.click('#sm-go'); page.wait_for_function("() => document.querySelector('#modal h2').innerText.includes('분가')")
    g = FAM('마루가'); split_to(g, '마루가남'); ev("o => { const z = IDX.person.get(o.z); z.pa = o.f; reindex(); IDX.house.get(o.h2).updated = nowISO(); }", g); modal('분가하고 저장')
    r = [toast('배우자로 저장하지 않았습니다'), ev("o => [S.editing, IDX.person.get(o.z).hid === o.h2, IDX.person.get(o.k).hid === o.h]", g)]; drop_edit()
    ok('분가 창을 띄운 사이 두 분이 같은 아버지로 이어졌으면 부부로 저장하지 않는다(643)', r == [True, [True, True, True]], r)

    g = FAM('마루나', "note: '가상메모'"); split_to(g, '마루나남'); ev("o => { IDX.person.get(o.z).note = '가상최신'; reindex(); }", g); page.select_option('#sp-addr', 'home'); modal('분가하고 저장'); r = [toast('저장했습니다'), ev("o => { const z = IDX.person.get(o.z), h = IDX.house.get(z.hid); return [z.note, h.address, z.hid !== o.h]; }", g)]
    ok('본가 주소를 골라도 그 사이 동료가 고친 기타가 남고, 옛 주소 · 집전화는 그 뒤에 한 번 붙는다(644)', r == [True, ['가상최신 / 이전 주소 가상시 분가길 2 ☎ 010-0000-3456', '가상시 본가길 1', True]], r)
    g = FAM('마루다'); EDIT(g['h'], g['k']); rid = f_nw('마루다남', '남편', birth='1999-03-01'); ev("id => { S.draft.fam.find(p => p.id === id).note = '가상직접'; S.draft.fam.find(p => p.id === id).office = '가상직분'; }", rid); wait_sm(); f_pick('마루다남', 'move'); page.click('#sm-go'); page.wait_for_function("() => document.querySelector('#modal h2').innerText.includes('분가')")
    ev("o => { const z = IDX.person.get(o.z); z.note = '가상최신'; reindex(); }", g); modal('분가하고 저장'); r = [toast('저장했습니다'), ev("o => IDX.person.get(o.z).note", g)]
    g = FAM('마루라'); EDIT(g['h'], g['k']); f_nw('마루라남', '남편', birth='1999-03-01', job='가상일터') if False else None; rid = f_nw('마루라남', '남편', birth='1999-03-01'); ev("id => { S.draft.fam.find(p => p.id === id).job = '가상일터'; }", rid); wait_sm(); f_pick('마루라남', 'move'); page.click('#sm-go'); page.wait_for_function("() => document.querySelector('#modal h2').innerText.includes('분가')")
    ev("o => { const z = IDX.person.get(o.z); z.job = '가상새일터'; reindex(); }", g); modal('분가하고 저장'); r += [toast('다른 분이 방금 적었습니다'), ev("S.editing")]; page.keyboard.press('Control+s'); page.wait_for_selector('#modal:not([hidden])')
    if page.locator('#sm-go').count(): f_pick('마루라남', 'move'); page.click('#sm-go'); page.wait_for_function("() => document.querySelector('#modal h2').innerText.includes('분가')")
    modal('분가하고 저장'); r += [toast('저장했습니다'), ev("o => IDX.person.get(o.z).job", g)]
    ok('두 분이 같은 빈칸을 채웠으면: 기타는 두 글을 다 남기고, 한 값만 둘 수 있는 칸은 알린 뒤 그분의 값을 둔다(644)', r == [True, '가상최신 / 가상직접', True, True, True, '가상새일터'], r)
    g = FAM('마루마'); split_to(g, '마루마남'); ev("o => { const h = IDX.house.get(o.h2); h.address = '가상시 최신길 7'; h.tel = '010-0000-7511'; h.updated = nowISO(); reindex(); }", g); modal('분가하고 저장'); r = [toast('저장했습니다'), ev("o => { const z = IDX.person.get(o.z), h = IDX.house.get(z.hid); return [h.address, h.tel, z.note || '']; }", g)]
    ok('분가 창을 띄운 사이 배우자 집의 주소가 고쳐졌으면 새 가정에는 최신 주소가(옛 주소로 되돌리지 않는다 · 645)', r == [True, ['가상시 최신길 7', '010-0000-7511', '']], r)

    g = fam20("""const h = nh(), x = mk(h, { name: '마루바', rel: '세대주', sex: '남', birth: '1998-01-01', dept: '청년부' }); Object.assign(h, { address: '가상시 본가길 1', tel: '010-0000-1122' }); reindex(); await ACT['new-card'](); const me = S.draft.fam[0]; me.name = '마루바'; me.sex = '남'; me.birth = '1998-01-01'; const k = S.draft.fam[1]; k.name = '마루사'; k.rel = '배우자'; k.sex = '여'; k.birth = '1997-01-01'; S.draft.h.address = '가상시 새길 2'; S.dirty = true; renderCard(); return { x: x.id };""")
    page.keyboard.press('Control+s'); page.wait_for_selector('#modal:not([hidden])'); modal('그 카드에 이어 적기'); r = [toast('저장했습니다'), ev("o => { const x = IDX.person.get(o.x), h = IDX.house.get(x.hid); return [h.address, h.tel || '', x.note]; }", g)]
    ok('새 카드에 다른 주소를 적고 이어 적으면 옛집 전화가 새 주소에 붙지 않고 옛 주소와 함께 기타에 남는다(646)', r == [True, ['가상시 새길 2', '', '이전 주소 가상시 본가길 1 ☎ 010-0000-1122']], r)

    r = []
    for i, n in enumerate(['가상시 분가길 20', '이전 주소 가상시 분가길2']):
        g = fam20("const h = nh(), k = mk(h, { name: '마루아" + str(i) + "', rel: '세대주', sex: '남', birth: '1998-01-01', dept: '장년부' }), h2 = nh(), z = mk(h2, { name: '마루자" + str(i) + "', rel: '세대주', sex: '여', birth: '1999-03-01', dept: '장년부', note: '" + n + "' }); Object.assign(h, { address: '가상시 본가길 1', tel: '010-0000-1122' }); Object.assign(h2, { address: '가상시 분가길 2', tel: '010-0000-3456' }); reindex(); return { h: h.id, k: k.id, z: z.id };")
        EDIT(g['h'], g['k']); f_nw('마루자' + str(i), '배우자', birth='1999-03-01'); wait_sm(); f_pick('마루자' + str(i), 'move'); page.click('#sm-go'); toast('저장했습니다'); r.append(ev("o => IDX.person.get(o.z).note", g))
    ok('기타에 20번지가 있어도 2번지 옛 주소를 남기고, 띄어쓰기만 다른 같은 주소는 두 번 적지 않는다(647)', r == ['가상시 분가길 20 / 이전 주소 가상시 분가길 2 ☎ 010-0000-3456', '이전 주소 가상시 분가길2 / 이전 집전화 010-0000-3456'], r)
    section('정리 · 합치기 · 가져오기 · 보고서 (20차 발견 648~686)')
    r = fam20("""const h = nh(), l = mk(h, { name: '다온가', rel: '세대주', sex: '남', birth: '1968-01-01', dept: '장년부' }), p = mk(h, { name: '다온나', rel: '아들', sex: '남', birth: '1998-01-01', dept: '청년부' }, 1), h2 = nh(), w = mk(h2, { name: '다온다', rel: '세대주', sex: '여', birth: '1970-01-01', dept: '장년부', note: '재혼' }), q = mk(h2, { name: '다온라', rel: '딸', sex: '여', birth: '2000-01-01', dept: '청년부' }, 1); reindex(); await joinHouses(h.id, [h2.id], { [h2.id]: 'sp' }); await splitPerson(q.id); const g = IDX.person.get(q.id); return [g.ma === w.id, g.pa, ks(q.id)];""")
    ok('두 집을 합쳤다가 딸을 분가시켜도 확인하지 않은 새아버지가 아버지로 굳지 않는다(648)', r[0] is True and r[1] == '' and '다온가/아버지' not in r[2] and '다온나/오빠' not in r[2], r)
    r = fam20("""const x = nh(), o = mk(x, { name: '다온마', rel: '세대주', sex: '남', birth: '1966-01-01', dept: '장년부' }), h = nh(), l = mk(h, { name: '다온바', rel: '세대주', sex: '남', birth: '1968-01-01', dept: '장년부' }), p = mk(h, { name: '다온사', rel: '아들', sex: '남', birth: '1998-01-01', dept: '청년부', pa: o.id }, 1), h2 = nh(), w = mk(h2, { name: '다온아', rel: '세대주', sex: '여', birth: '1970-01-01', dept: '장년부' }), q = mk(h2, { name: '다온자', rel: '딸', sex: '여', birth: '2000-01-01', dept: '청년부', note: '모: 다온차' }, 1); reindex(); await joinHouses(h.id, [h2.id], { [h2.id]: 'sp' }); const P = IDX.person.get(p.id), Q = IDX.person.get(q.id); return [P.pa === o.id, P.ma, Q.ma, Q.pa, ks(p.id), ks(q.id)];""")
    ok('다른 부모가 적힌 자녀는 두 집을 부부로 합쳐도 새 배우자 · 이 집 세대주를 부모로 새로 적지 않는다(649)', r[:4] == [True, '', '', ''] and not [t for t in r[4] + r[5] if t.split('/')[1] in ('어머니', '여동생', '오빠') or t == '다온바/아버지'], r)
    r = fam20("""const out = []; for (const how of ['join', 'move', 'blank']) { const h = nh(), a = mk(h, { name: '다온카' + how, rel: '세대주', sex: '남', birth: '1998-01-01', dept: '장년부' }), h2 = nh(), b = mk(h2, { name: '다온타' + how, rel: '세대주', sex: '여', birth: '1999-01-01', dept: '장년부' }); Object.assign(h, { address: '가상시 본가길 1', tel: how === 'blank' ? '' : '010-0000-1122' }); Object.assign(h2, { address: '가상시 분가길 2', tel: '010-0000-3456' }); reindex(); if (how === 'move') await movePerson(b.id, h.id); else await joinHouses(h.id, [h2.id], { [h2.id]: 'sp' }); const H = IDX.house.get(h.id); out.push([H.address, H.tel, IDX.person.get(b.id).note]); } return out;""")
    N20 = '이전 주소 가상시 분가길 2 ☎ 010-0000-3456'
    ok('정리에서 합치거나 마지막 사람을 옮겨도 옛 주소 · 집전화가 그분의 기타에 남고 다른 주소의 전화가 섞이지 않는다(650)', r == [['가상시 본가길 1', '010-0000-1122', N20]] * 2 + [['가상시 본가길 1', '', N20]], r)
    g = fam20("""const h = nh(), a = mk(h, { name: '다온파', rel: '세대주', sex: '남', birth: '1960-01-01', status: '이명', statusDate: '2024-03-01', statusNote: '가상 사유' }), h2 = nh(), b = mk(h2, { name: '다온하', rel: '세대주', sex: '남', birth: '1960-01-01', status: '이명', statusDate: '2024-03-01' }); reindex(); return { h: h.id, a: a.id, h2: h2.id, b: b.id };""")
    EDIT(g['h'], g['a']); st = lambda v: (page.select_option(own('status'), v), page.dispatch_event(own('status'), 'change')); st('재적'); st('이명'); d1 = page.input_value(own('statusDate')); st('재적'); r = [d1, save(), ev("o => IDX.person.get(o.a).note", g)]
    EDIT(g['h2'], g['b']); st('재적'); setv(own('statusDate'), '2020-06-05'); setv(own('statusDate'), ''); r += [save(), ev("o => IDX.person.get(o.b).note", g)]
    ok('이명 → 재적 → 이명 → 재적으로 오가도 옛 이명일이 남고, 직접 지운 날은 되살아나지 않는다(651)', r[0] == '2024-03-01' and r[1] and '이명 2024-03-01' in r[2] and r[3] and '2024-03-01' not in r[4] and '복적' in r[4], r)
    r = fam20("""const mk2 = (a, b) => { const h = nh(), H = mk(h, { name: '다온거', rel: '세대주', sex: '남', birth: '1950-01-01', dept: '장년부' }); return [h, H, ...a.map((x, i) => mk(h, Object.assign({ rel: '아들', sex: '남', dept: '청년부' }, x), i + 1))]; };
    const A = mk2([{ name: '다온너', birth: '1998-02-02' }, { name: '다온더', birth: '' }, { name: '다온더B', birth: '', phone: '010-0000-1234' }]), B = mk2([{ name: '다온너', birth: '1998-02-02', lunar: true }, { name: '다온더B', birth: '', phone: '010-0000-1234' }]); reindex(); const D = dupHouses().filter(x => [x.keep, x.drop].includes(A[0].id)); const nm = id => IDX.person.get(id).name; return D.map(x => x.pairs.map(p => p.map(nm).join('=')).sort());""")
    ok('가정 합치기 후보: 음 · 양이 다른 아들은 빼고, 구분 글자까지 같은 카드끼리 짝짓는다(670 · 672)', r == [['다온거=다온거', '다온더B=다온더B']], r)
    r = fam20("""const h = nh(); mk(h, { name: '다온러', rel: '세대주', sex: '남', birth: '1950-01-01', dept: '장년부' }); mk(h, { name: '다온머', rel: '아들', sex: '남', birth: '1998-02-02', dept: '청년부' }, 1); mk(h, { name: '다온머', rel: '아들', sex: '남', birth: '1998-02-02', lunar: true, dept: '청년부' }, 2); mk(h, { name: '다온버', rel: '아들', sex: '남', dept: '청년부' }, 3); mk(h, { name: '다온버', rel: '아들', sex: '남', dept: '청년부' }, 4); reindex(); return famTwins().filter(t => t.a.hid === h.id).map(t => t.sure);""")
    ok('한 집의 음 · 양이 다른 두 줄 · 생년월일이 모두 없는 두 줄은 없앨 줄을 미리 고르지 않는다(671)', r == [False, False], r)
    r = ev("""(() => { const H = ['이름', '세대주', '관계', '성별', '생년월일', '음양', '직분', '주소', '핸드폰'], b = buildSheet([H, ['다온서', '다온서', '세대주', '남', '1960-01-01', '', '', '가상시 1길 1', ''], ['다온어', '다온서', '아들', '남', '1998-01-01', '', '', '가상시 1길 1', '010-0000-3101'], ['다온저', '다온저', '세대주', '남', '1960-01-01', '', '', '가상시 2길 1', ''], ['다온어', '다온저', '아들', '남', '1998-01-01', '', '집사', '가상시 2길 1', '010-0000-3102']], false), c = buildSheet([['이름', '생년월일', '음양', '상태', '교적 상태'], ['다온처', '2014-13-31', '음', '소천', '보관'], ['다온커', '2016-02-30', '', '소천', '이명']], true); return [b.people.filter(p => p.name === '다온어').map(p => p.dept), c.people.map(p => [p.birth, p.status, p.note])]; })()""")
    ok('엑셀: 두 집의 동명 아들은 서로의 소속을 따르지 않고(673), 한쪽이 보관이어도 두 상태가 남고(675), 달까지 틀린 생일은 해만 · 날만 틀리면 달까지(676)', r[0] == ['청년부', '장년부'] and r[1][0][:2] == ['2014', '보관'] and '소천 · 보관' in r[1][0][2] and r[1][1][0] == '2016-02' and '소천 · 이명' in r[1][1][2], r)
    r = ev("""[backNote('보관', '2024-03-01', '가상 / 교적 상태 소천 · 이명(확인 필요)'), backNote('보관', '', '', '교적 상태 소천 · 이명(확인 필요)'), backNote('보관', '2019-04-01', ''), hwpDate('261311'), hwpOdd('261311'), hwpDate('2016. 2. 30'), hwpDate('2015.03.07'), hwpOdd('2015.03.07'), hwpDate('2015.OO.OO'), hwpOdd('2015.OO.OO')]""")
    ok('상태가 엇갈려 보관했던 분의 복적 기록에 없던 제적이 생기지 않는다(674) · 한글 표의 없는 날짜는 믿을 수 있는 데까지만(677)', '제적' not in r[0] + r[1] and '제적 2019-04-01' in r[2] and r[3:] == ['2026', True, '2016-02', '2015-03-07', False, '2015', False], r)
    r = fam20("""const h = nh(), a = mk(h, { name: '다온터', rel: '세대주', sex: '남', dept: '장년부' }); reindex(); const rd = (t, L) => { PIN.rows = prayInRead([['이름', t], ...L.map(x => ['다온터', x])]); PIN.fileYr = PIN.rows.fileYr; PIN.over = false; return [PIN.fileYr, prayInPlan('2026').put.map(r => r.pray), prayInPlan('2026').offYr.length]; }; const o = [rd('새해 기도제목 (2026)', ['(2025) 이사']), rd('새해 기도제목', ['가상먼저', '가상나중'])]; PIN.rows = []; PIN.fileYr = ''; return o;""")
    ok('기도제목 엑셀: 칸 이름 뒤에 적은 해도 읽고(678), 한 분에게 두 줄이면 두 글을 함께 넣는다(679)', r == [['2026', [], 1], ['', ['가상먼저\n가상나중'], 0]], r)
    r = ev("""(() => { const s0 = DB.reports; DB.reports = [{ kind: 'sun', why: {}, lng: { 다X: { why: '사유가', act: '조치가', who: '담당가' }, 다Z: { why: '사유나', act: '조치나', who: '담당가' } }, auto: { cls: [{ gone: [{ pid: '다X', why: '감기' }] }, { gone: [{ pid: '다Z', why: '여행' }] }], lng: [] } }]; bookMove('다Z', '다X'); const r = DB.reports[0]; DB.reports = s0; return [r.lng, r.auto.cls.map(c => c.gone.length)]; })()""")
    ok('두 카드를 합치면 장기결석의 사유 · 조치 · 담당이 모두 남고(681), 다른 반의 결석 줄은 하나만 남는다(545)', r == [{'다X': {'why': '사유가 / 사유나', 'act': '조치가 / 조치나', 'who': '담당가'}}, [1, 0]], r)
    r = ev("""[gsum({ g: ['0', '', '', ''] }), gsum({ g: ['', '', '', ''] }), gsum({ g: ['8만원', '', '', ''] }), won('8만원'), won('칠백'), won(''), (C => [C.reg, C.dout, C.spend])(monCalc({ w: [], acc: [{ k: '정규예산', amt: '2천만원전' }, { k: '정규예산', amt: '200' }] }))]""")
    ok('헌금 0원은 빈칸이 아니고(684), 칸마다도 합계와 같게 읽으며(685), 읽지 못한 지출이 있는 합계는 "확인 필요"(686)', r[:6] == ['0', '', '80,000', '80,000', '칠백', ''] and r[6][0] == '확인 필요' and r[6][2] == '', r)
    r = ev("""[['집사 임명받지 않음', '집사 미임직', '집사 임명취소', '집사', '교육목사'].map(isDeacon), ['무교 → 기독교', '무교에서 기독교로 개종', '기독교(무교 아님)', '기독교에서 불교로 개종', '불교에서 기독교로 개종', '무교', '불교'].map(isChristian)]""")
    ok('"임명받지 않음 · 미임직 · 임명취소"는 임명이 아니고(665), 개종은 뒤의 종교로 본다(666)', r == [[False, False, False, True, True], [True, True, True, False, True, False, False]], r)
    g = fam20("""const h = nh(), a = mk(h, { name: '다온퍼', rel: '세대주', sex: '남', birth: '1960-01-01', dept: '장년부' }), k = mk(h, { name: '다온허', rel: '딸', sex: '여', birth: '261311', dept: '초등부' }, 1), h2 = nh(), t = mk(h2, { name: '다온고', rel: '세대주', sex: '여', birth: '1980-01-01', dept: '초등부' }); reindex(); return { h: h.id, a: a.id, k: k.id, h2: h2.id, t: t.id };""")
    EDIT(g['h'], g['a']); setv(own('job'), '가상일터'); r = [save(), ev("o => [IDX.person.get(o.a).job, IDX.person.get(o.k).birth]", g)]
    EDIT(g['h'], g['a']); setv(own('birth'), '1960.04.05 (음력)'); r += [save(), ev("o => [IDX.person.get(o.a).birth, IDX.person.get(o.a).lunar]", g)]
    EDIT(g['h2'], g['t']); f_nw('다온노', '남편', birth='1979-01-01'); r += [save(expect='장년부로 옮겼습니다'), ev("o => IDX.person.get(o.t).dept", g)]
    ok('다른 가족의 옛 생일이 이 카드의 저장을 막지 않고(667), "(음력)"을 붙여 적은 생일도 읽으며(664), 교회학교 소속 교사도 배우자를 적으면 장년부로(653)', r == [True, ['가상일터', '261311'], True, ['1960-04-05', True], True, '장년부'], r)

    section('함께 적은 줄 · 창을 연 사이 · 이어 적기 (21차 발견 687~715)')
    KD = "return ks(o.k).map(t => t.split('/')[1])"
    r = []
    for i, (rel, sib) in enumerate((('손녀', '여동생'), ('조카', '남동생'), ('딸', '여동생'))):
        ev("(async () => { await ACT['new-card'](); })()"); page.wait_for_function('() => S.editing && S.draft.isNew'); setv(own('name'), '솔잎가' + '일둘셋'[i]); setv(own('sex'), '여'); setv(own('birth'), '1998-01-01'); setv(own('rel'), rel); f_nw('솔잎나' + '일둘셋'[i], sib, birth='2002-01-01'); s = save()
        g = ev("(() => ({ h: S.hid, k: S.mid }))()"); EDIT(g['h'], g['k']); f_nw('솔잎다' + '일둘셋'[i], '세대주', sex='남', birth='1940-01-01'); r.append([s, save(), look("return ks(o.k).find(t => t.startsWith('솔잎나')).split('/')[1]", g)])
    ok('세대주 없는 새 카드의 첫 저장에 동생을 함께 적어도 그분의 동생이고, 뒤에 세대주를 적어도 그대로다(687)', [x[2] for x in r] == ['여동생', '남동생', '여동생'] and all(x[0] and x[1] for x in r), r)
    g = fam20("""const h = nh(), k = mk(h, { name: '솔잎라', rel: '', sex: '여', birth: '1998-01-01', dept: '청년부' }); reindex(); return { h: h.id, k: k.id };""")
    EDIT(g['h'], g['k']); f_nw('솔잎마', '남동생', birth='2001-01-01'); r = [save(), look("return [(DB.people.find(p => p.name === '솔잎마').links || []).includes('sb~' + o.k), ks(o.k)]", g)]
    ok('관계를 비운 주인에게 적은 동생도 직접 적은 형제자매로 남는다(594)', r == [True, [True, ['솔잎마/남동생']]], r)

    g = fam20("""const h = nh(), a = mk(h, { name: '솔잎바', rel: '세대주', sex: '남', birth: '1945-01-01', dept: '장년부' }), w = mk(h, { name: '솔잎사', rel: '며느리', sex: '여', birth: '1975-01-01', dept: '장년부' }, 1), c = mk(h, { name: '솔잎아', rel: '', sex: '남', birth: '2005-01-01', dept: '청년부' }, 2); reindex(); return { h: h.id, a: a.id, w: w.id, k: c.id };""")
    EDIT(g['h'], g['w']); setv(f'[data-b="p|{g["k"]}|rel"]', '아들'); page.keyboard.press('Control+s'); page.wait_for_timeout(400)
    if page.locator('#modal:not([hidden])').count(): modal('분가하고 저장')
    toast('저장했습니다'); r = look("return [ks(o.k), ks(o.w)]", g)
    ok('며느리의 카드에서 이미 있던 줄을 아들로 고치면 며느리의 아들이다 — 시아버지의 아들 · 며느리의 남편이 되지 않는다(688)', '솔잎사/어머니' in r[0] and '솔잎아/아들' in r[1] and not [t for t in r[0] if t == '솔잎바/아버지'], r)
    g = fam20("""const h = nh(), a = mk(h, { name: '솔잎자', rel: '세대주', sex: '남', birth: '1970-01-01', dept: '장년부' }), d = mk(h, { name: '솔잎차', rel: '딸', sex: '여', birth: '1998-01-01', dept: '청년부' }, 1), k = mk(h, { name: '솔잎카', rel: '아들', sex: '남', birth: '2014-01-01', dept: '초등부' }, 2); reindex(); return { h: h.id, d: d.id, k: k.id };""")
    EDIT(g['h'], g['d']); f_nw('솔잎타', '올케', birth='1990-01-01'); r = [save(), look("return [ks(o.k).filter(t => /배우자|아내/.test(t)), (DB.people.find(p => p.name === '솔잎타').links || []).filter(v => v === 's~' + o.k)]", g)]
    ok('딸이 적은 올케가 초등부 남동생의 배우자로 정해지지 않는다(689)', r == [True, [[], []]], r)
    g = fam20("""const h = nh(), a = mk(h, { name: '솔잎파', rel: '세대주', sex: '남', birth: '1970-01-01', dept: '장년부' }), d = mk(h, { name: '솔잎하', rel: '딸', sex: '여', birth: '1980-01-01', dept: '장년부' }, 1), k = mk(h, { name: '솔잎거', rel: '', sex: '남', birth: '1979-01-01', dept: '장년부' }, 2); reindex(); return { h: h.id, a: a.id, d: d.id, k: k.id };""")
    EDIT(g['h'], g['d']); setv(own('rel'), '동생'); setv(f'[data-b="p|{g["k"]}|rel"]', '남편'); page.keyboard.press('Control+s'); page.wait_for_timeout(500); r = [ev('S.editing'), look("return [P(o.k).rel, P(o.d).rel]", g)]; drop_edit()
    ok('본인 관계와 이미 있던 줄의 남편을 한 번에 고치면 저장하지 않고 관계부터 저장하게 한다(690)', r == [True, ['', '딸']], r)

    g = fam20("""const mk1 = (nm, note, x) => { const h = nh(); return mk(h, Object.assign({ name: nm, rel: '아들', sex: '남', birth: '2014-01-01', dept: '초등부', note }, x)); }; const other = mk(nh(), { name: '솔잎너', rel: '세대주', sex: '남', birth: '1970-01-01', dept: '장년부' }); const a = mk1('솔잎더', '부: 솔잎러'), b = mk1('솔잎머', '부: 솔잎러B'), c = mk1('솔잎버', '부: 솔잎러', { pa: other.id }), m = mk(IDX.house.get(a.hid) || DB.houses.find(h => h.id === a.hid), { name: '솔잎서', rel: '아들', sex: '남', dept: '초등부', note: '부: 솔잎어' }, 1); reindex(); return kidsOf('솔잎러', new Set(), '남').map(p => p.name).concat('|', kidMates([IDX.person.get(a.id)], '솔잎러', '남').map(p => p.name), '|', kidsOf('솔잎러B', new Set(), '남').map(p => p.name)).flat();""")
    ok('"가족사항으로 데려오기"는 구분 글자까지 같은 부모의 자녀만 — 다른 아버지가 이어졌거나 적힌 아이는 데려오지 않는다(691)', g == ['솔잎더', '|', '|', '솔잎머'], g)

    def newc(n, **kw):
        ev("(async () => { await ACT['new-card'](); })()"); page.wait_for_function('() => S.editing && S.draft.isNew'); setv(own('name'), n)
        for k, v in kw.items(): setv(own(k), v)
    def newh(a, t): setv('[data-b^="h|"][data-b$="|address"]', a); setv('[data-b^="h|"][data-b$="|tel"]', t)
    g = fam20("""const h = nh(), a = mk(h, { name: '솔잎저', rel: '세대주', sex: '남', birth: '1965-01-01', dept: '장년부' }), k = mk(h, { name: '솔잎처', rel: '아들', sex: '남', birth: '1995-01-01', dept: '청년부' }, 1), h2 = nh(), s = mk(h2, { name: '솔잎커', rel: '세대주', sex: '남', birth: '1996-01-01', dept: '청년부' }); h.address = '가상시 본가길 1'; h2.address = '가상시 옛길 2'; h2.tel = '010-0000-4400'; reindex(); return { h: h.id, k: k.id, h2: h2.id, s: s.id };""")
    newc('솔잎처', sex='남', birth='1995-01-01'); newh('가상시 새길 9', '010-0000-4401'); f_nw('솔잎터', '배우자', birth='1996-01-01'); ev("o => ACT['dup-open'](null, null, o.k)", g); page.keyboard.press('Control+s'); page.wait_for_selector('#modal:not([hidden])'); r = [modal_title()]; modal('분가하고 저장'); toast('저장했습니다')
    r += look("const H = IDX.house; return [[H.get(o.h).address, H.get(o.h).tel || ''], [H.get(P(o.k).hid).address, H.get(P(o.k).hid).tel], P(o.k).hid !== o.h]", g)
    newc('솔잎커', sex='남', birth='1996-01-01'); newh('가상시 새길 10', '010-0000-4402'); ev("o => ACT['dup-open'](null, null, o.s)", g); r += [save(), look("const h = IDX.house.get(o.h2); return [h.address, h.tel, P(o.s).note]", g)]
    ok('"이 카드에 이어 적기": 새집 주소 · 전화가 본가에 섞이지 않고 분가한 새 가정으로, 혼자 있던 분은 새 주소로 바뀌고 옛 주소가 기타에 남는다(692)', r[1:] == [['가상시 본가길 1', ''], ['가상시 새길 9', '010-0000-4401'], True, True, ['가상시 새길 10', '010-0000-4402', '이전 주소 가상시 옛길 2 ☎ 010-0000-4400']], r)

    g = fam20("""const h = nh(), a = mk(h, { name: '솔잎퍼', rel: '세대주', sex: '남', birth: '1960-01-01', dept: '장년부' }), h2 = nh(), w = mk(h2, { name: '솔잎허', rel: '세대주', sex: '여', phone: '010-0000-4500', dept: '장년부' }), h3 = nh(), o = mk(h3, { name: '솔잎허', rel: '세대주', sex: '여', dept: '장년부' }); reindex(); return { h: h.id, a: a.id, h2: h2.id, w: w.id, o: o.id };""")
    EDIT(g['h'], g['a']); rid = f_nw('솔잎허', '배우자'); ev("n => { const p = S.draft.fam.find(q => q.name === n); p.phone = '010-0000-4500'; }", '솔잎허'); wait_sm(); f_pick('솔잎허', 'move')
    ev("o => { IDX.person.get(o.w).phone = ''; IDX.person.get(o.o).phone = '010-0000-4500'; reindex(); }", g); page.click('#sm-go'); page.wait_for_timeout(700); r = [look("return P(o.w).hid === o.h2", g), ev('S.editing')]; drop_edit()
    ok('같은 분을 고르는 창이 열린 사이 휴대폰이 다른 분에게 옮겨 가면 그대로 옮겨 오지 않고 다시 묻는다(693)', r == [True, True], r)

    g = fam20("""const f = mk(nh(), { name: '솔잎고', rel: '세대주', sex: '남', birth: '1945-01-01', dept: '장년부' }), h = nh(), a = mk(h, { name: '솔잎노', rel: '세대주', sex: '여', birth: '1975-01-01', dept: '장년부', pa: f.id }), b = mk(h, { name: '솔잎도', rel: '오빠', sex: '남', birth: '1972-01-01', dept: '장년부', pa: f.id }, 1); reindex(); return { h: h.id, a: a.id, b: b.id };""")
    EDIT(g['h'], g['a']); setv(f'[data-b="p|{g["b"]}|rel"]', '남편'); page.keyboard.press('Control+s'); r = [toast('같은 부모 카드로 이어져'), look("return P(o.b).rel", g)]; drop_edit()
    ok('이미 있던 오빠 줄을 남편으로 고쳐도 같은 부모 카드가 이어져 있으면 부부로 저장하지 않는다(694)', r == [True, '오빠'], r)

    g = fam20("""const h = nh(), a = mk(h, { name: '솔잎로', rel: '세대주', sex: '남', birth: '1960-01-01', dept: '장년부' }), h2 = nh(), w = mk(h2, { name: '솔잎모', rel: '세대주', sex: '여', birth: '1962-01-01', dept: '장년부', note: '병원 심방' }); reindex(); return { h: h.id, a: a.id, w: w.id };""")
    EDIT(g['h'], g['a']); f_nw('솔잎모', '배우자', birth='1962-01-01'); ev("S.draft.fam.find(q => q.name === '솔잎모').note = '새벽 봉사'"); wait_sm(); f_pick('솔잎모', 'move'); page.click('#sm-go'); toast('저장했습니다'); r = [look("return [P(o.w).hid === o.h, P(o.w).note]", g), ev("[noteBoth('', '병원 심방', '병원 심방 취소'), addNote('가 / 나', '나')]")]
    ok('옮겨 온 분의 기타가 이미 있어도 가족 줄에 새로 적은 메모가 함께 남고(695), "심방"과 "심방 취소"는 둘 다 남는다(698)', r == [[True, '병원 심방 / 새벽 봉사'], ['병원 심방 취소 / 병원 심방', '가 / 나']], r)

    g = fam20("""const h = nh(), a = mk(h, { name: '솔잎보', rel: '세대주', sex: '남', birth: '1960-01-01', dept: '장년부' }), k = mk(h, { name: '솔잎소', rel: '딸', sex: '여', birth: '2016.04.05 (양력)', lunar: true, dept: '초등부' }, 1); reindex(); return { h: h.id, a: a.id, k: k.id };""")
    EDIT(g['h'], g['a']); setv(own('job'), '가상일'); r = [save(), look("return [P(o.k).lunar, P(o.k).birth]", g)]
    EDIT(g['h'], g['a']); setv(own('birth'), '1960-04-05 (음력)'); r += [save(), look("return [P(o.a).birth, P(o.a).lunar]", g)]
    ok('아버지의 직장만 고치면 딸의 음 · 양이 뒤집히지 않고(696), 붙임표로 적은 "(음력)"도 읽는다(699)', r == [True, [True, '2016.04.05 (양력)'], True, ['1960-04-05', True]], r)

    g = fam20("""const h = nh(), a = mk(h, { name: '솔잎오', rel: '세대주', sex: '남', birth: '1960-01-01', status: '이명', statusDate: '2024-03-01', dept: '장년부' }); reindex(); return { h: h.id, a: a.id };""")
    EDIT(g['h'], g['a']); st = lambda v: (page.select_option(own('status'), v), page.dispatch_event(own('status'), 'change')); [st(v) for v in ('재적', '제적', '재적')]; r = [save(), look("return P(o.a).note", g)]
    ok('이명 → 재적 → 제적 → 재적으로 바꿔도 옛 이명일이 오늘로 바뀌지 않는다(700)', r[0] and '이명 2024-03-01' in r[1], r)
    r = ev("""[isDeacon('집사 임명 받지는 않음'), isDeacon('집사'), ['아니오', 'X', '미 혼', '미혼(청년)', '없음', '2001-05-05', '기혼', '사별', '이혼', 'O'].map(wedWord), ['결혼: 아니오', '결혼: 2001.5.5'].map(n => !!marriedNote({ note: n }))]""")
    ok('"받지는 않음"은 임명이 아니고(702), 결혼 칸의 "아니오 · X · 미혼(청년)"은 혼인으로 보지 않는다(708)', r == [False, True, [False] * 5 + [True] * 5, [False, True]], r)

    r = fam20("""const h = nh(), A = mk(h, { name: '솔잎조', rel: '세대주', sex: '남', birth: '1950-01-01', dept: '장년부' }), h2 = nh(), B = mk(h2, { name: '솔잎조', rel: '세대주', sex: '남', birth: '1950-01-01', dept: '장년부' }); Object.assign(h, { address: '가상시 남는길 1', tel: '' }); Object.assign(h2, { address: '가상시 지난길 2', tel: '010-0000-4600' }); reindex(); await mergePeople(A.id, [B.id]); const H = IDX.house.get(IDX.person.get(A.id).hid); return [H.address, H.tel || '', IDX.person.get(A.id).note, lunOdd({ birth: '1998', lunar: true }, { birth: '1998-02-02' }), lunOdd({ birth: '', lunar: true }, { birth: '1998' })];""")
    ok('두 카드를 합칠 때도 다른 주소의 전화를 섞지 않고 옛 주소 · 전화를 기타에 남긴다(705) · 해만 적힌 생일도 음 · 양을 견준다(706)', r == ['가상시 남는길 1', '', '이전 주소 가상시 지난길 2 ☎ 010-0000-4600', True, False], r)
    r = fam20("""const h = nh(), a = mk(h, { name: '솔잎초', rel: '세대주', sex: '남', birth: '1945-01-01', dept: '장년부' }), k = mk(h, { name: '솔잎코', rel: '아들', sex: '남', birth: '1975-01-01', dept: '장년부' }, 1), w1 = mk(h, { name: '솔잎토', rel: '며느리', sex: '여', birth: '1976-01-01', dept: '장년부' }, 2), w2 = mk(h, { name: '솔잎포', rel: '며느리', sex: '여', birth: '1977-01-01', dept: '장년부' }, 3), h2 = nh(), a2 = mk(h2, { name: '솔잎호', rel: '세대주', sex: '남', birth: '1945-01-01', dept: '장년부' }), k2 = mk(h2, { name: '솔잎구', rel: '아들', sex: '남', birth: '1975-01-01', dept: '장년부', note: '미혼' }, 1), w3 = mk(h2, { name: '솔잎누', rel: '며느리', sex: '여', birth: '1976-01-01', dept: '장년부' }, 2); reindex(); return [ks(k.id), ks(k2.id)].map(L => L.filter(t => t.endsWith('/배우자')));""")
    ok('아들 한 분에 며느리가 둘이거나 아들이 미혼이면 부부로 정하지 않는다(709)', r == [[], []], r)
    r = ev("""(() => { const H = ['이름', '세대주', '관계', '성별', '생년월일', '주소', '배우자'], b = buildSheet([H, ['솔잎두', '솔잎두', '세대주', '남', '1945-01-01', '가상시 1길 1', ''], ['솔잎루', '솔잎두', '아들', '남', '1975-01-01', '가상시 1길 1', ''], ['솔잎무', '솔잎두', '아들', '남', '1977-01-01', '가상시 1길 1', '솔잎부'], ['솔잎부', '솔잎두', '며느리', '여', '1978-01-01', '가상시 1길 1', '']], false), P = n => b.people.find(p => p.name === n); return [b.people.length, P('솔잎부')._spOf === P('솔잎무').id]; })()""")
    ok('배우자 칸의 이름과 며느리 줄이 함께 있으면 어느 아들의 배우자인지 남는다(710)', r == [4, True], r)
    r = ev("""(() => { const y = t => prayInRead([['이름', t], ['솔잎없음', '글']]).fileYr; return [y('2025 명단 2026 새해 기도제목'), y('2025~2026 명단 기도'), y('기도제목(2026)')]; })()""")
    ok('머리글에 해가 둘이면 기도제목 바로 앞의 해로 보고, 가릴 수 없으면 정하지 않는다(714)', r[0] == '2026' and r[1] not in ('2025', '2026') and r[2] == '2026', r)
    r = ev("""(() => { const s0 = DB.reports; DB.reports = [{ kind: 'sun', why: {}, lng: {}, auto: { cls: [{ gone: [{ pid: '솔Z', name: '지운이름', cls: '가반' }] }, { gone: [{ pid: '솔X', name: '남긴이름', cls: '나반' }] }], lng: [] } }]; bookMove('솔Z', '솔X'); const r = DB.reports[0]; DB.reports = s0; return r.auto.cls.map(c => c.gone.map(g => [g.name, g._mv || 0])); })()""")
    ok('두 카드를 합친 결석 줄에는 남긴 카드의 이름 · 반이 남는다(715)', r == [[], [['남긴이름', 0]]], r)
    g = fam20("""const h = nh(), a = mk(h, { name: '솔잎주', rel: '세대주', sex: '여', birth: '1985-01-01', dept: '초등부' }), b = mk(h, { name: '솔잎추', rel: '', sex: '남', birth: '1984-01-01', dept: '중고등부' }, 1); reindex(); return { h: h.id, a: a.id, b: b.id };""")
    EDIT(g['h'], g['a']); setv(f'[data-b="p|{g["b"]}|rel"]', '남편'); page.keyboard.press('Control+s'); r = [toast('장년부로 옮겼습니다'), look("return [P(o.a).dept, P(o.b).dept, REL_SPOUSE.includes(P(o.b).rel)]", g)]
    ok('이미 있던 줄을 남편으로 고친 교사 부부도 두 분 모두 장년부로(701)', r == [True, ['장년부', '장년부', True]], r)

    section('첫 저장에 세 세대 · 새집 연락처와 심방 · 저장 직전 대조 (22차 발견 716~736)')
    g = fam20("""const h = nh(), a = mk(h, { name: '여울가', rel: '세대주', sex: '남', birth: '1999-01-01', dept: '장년부' }), b = mk(h, { name: '여울나', rel: '배우자', sex: '여', birth: '2001-01-01', dept: '장년부', note: '부: 여울다' }, 1); DB.visits.push({ id: uid(), hid: h.id, date: '2026-01-01', note: '가상' }); reindex(); return { h: h.id, a: a.id, k: b.id };""")
    newc('여울다', sex='남', birth='1970-01-01'); page.wait_for_selector('#k-hint [data-act="adopt-kids"]'); r = [page.inner_text('#k-hint [data-act="adopt-kids"]')]; page.click('#k-hint [data-act="adopt-kids"]'); r += [toast('가정은 그대로'), save(), look("const f = DB.people.find(p => p.name === '여울다'); return [P(o.k).hid === o.h, P(o.k).rel, P(o.k).pa === f.id, ks(o.k), (IDX.vis.get(o.h) || []).length]", g)]
    ok('남편과 사는 딸은 아버지 카드의 띠에서 집을 옮기지 않고 부모 카드만 잇는다(716)', r == ['부모 카드로 잇기', True, True, [True, '배우자', True, ['여울가/배우자', '여울다/아버지'], 1]], r)

    g = fam20("""const h = nh(), a = mk(h, { name: '여울라', rel: '세대주', sex: '남', birth: '1940-01-01', dept: '장년부' }), s = mk(h, { name: '여울마', rel: '아들', sex: '남', birth: '1969-01-01', dept: '장년부' }, 1), w = mk(h, { name: '여울바', rel: '며느리', sex: '여', birth: '1970-01-01', dept: '장년부' }, 2), k = mk(h, { name: '여울사', rel: '동거인', sex: '여', birth: '1977-01-01', dept: '장년부' }, 3), e = mk(h, { name: '여울아', rel: '딸', sex: '여', birth: '1972-01-01', dept: '장년부' }, 4), y = mk(h, { name: '여울자', rel: '동거인', sex: '여', birth: '1990-01-01', dept: '장년부' }, 5); reindex(); return { h: h.id, a: a.id, w: w.id, k: k.id, e: e.id, y: y.id };""")
    EDIT(g['h'], g['w']); setv(f'[data-b="p|{g["k"]}|rel"]', '딸'); page.keyboard.press('Control+s'); r = [toast('열다섯 살이 안 됩니다'), look("return P(o.k).rel", g)]; drop_edit()
    EDIT(g['h'], g['w']); setv(f'[data-b="p|{g["k"]}|rel"]', '시누이'); setv(f'[data-b="p|{g["e"]}|rel"]', '시누이'); r += [save(), look("return [P(o.k).rel, P(o.k).ma || '', P(o.e).rel, ks(o.w).filter(t => /여울[사아]/.test(t)), ks(o.a).filter(t => /여울[사아]/.test(t))]", g)]
    EDIT(g['h'], g['w']); setv(f'[data-b="p|{g["y"]}|rel"]', '딸'); page.keyboard.press('Control+s'); r += [toast('자녀로 적었습니다'), look("return [P(o.y).rel, P(o.y).ma === o.w]", g)]
    EDIT(g['h'], g['a']); setv(f'[data-b="p|{g["y"]}|rel"]', '딸'); r += [save(), look("return [P(o.y).rel, P(o.y).pa || '', P(o.y).ma || '', ks(o.y).includes('여울라/아버지')]", g)]
    ok('며느리의 카드: 나이가 맞지 않는 "딸"은 막고(717), 시누이는 세대주의 딸로(718), 잘못 적은 손녀는 세대주 카드에서 한 번에 바로잡는다', r[:3] == [True, '동거인', True] and r[3][:3] == ['딸', '', '딸'] and len(r[3][4]) == 2 and all(t.endswith('/딸') for t in r[3][4]) and not [t for t in r[3][3] if '이모' in t] and r[4:] == [True, ['손녀', True], True, ['딸', '', '', True]], r)

    newc('여울차', sex='여', birth='1998-01-01', rel='손녀'); f_nw('여울카', '여동생', birth='2000-01-01'); f_nw('여울타', '세대주', sex='여', birth='1943-01-01'); s = save(); g = ev("({ h: S.hid, k: S.mid })")
    r = [s, look("return [ks(o.k), ks(DB.people.find(p => p.name === '여울타').id)]", g)]
    ok('손녀의 새 카드에 여동생과 세대주 할머니를 한 번에 적어도 여동생이다(719)', r == [True, [['여울카/여동생', '여울타/할머니'], ['여울차/손녀', '여울카/손녀']]], r)
    r = []
    for i, w in enumerate(('시어머니', '세대주')):
        t = '가나'[i]; newc('여울파' + t, sex='여', birth='1983-01-01', rel='며느리'); f_nw('여울하' + t, '아들', birth='2010-01-01'); f_nw('여울거' + t, '아들', birth='2013-01-01'); f_nw('여울너' + t, w, sex='여', birth='1950-01-01'); s = save(); g = ev("({ h: S.hid, k: S.mid })")
        r.append([s, look("const m = DB.people.find(p => p.hid === o.h && p.rel === '세대주'), a = DB.people.filter(p => p.hid === o.h && p.rel === '손자'); return [m && m.name.slice(0, 3), a.length, a.every(p => p.ma === o.k), ks(a[0].id).map(t => t.split('/')[1]), ks(o.k).filter(t => /아들/.test(t)).length]", g)])
    ok('며느리의 새 카드에 아들 둘과 시어머니(세대주)를 한 번에 적으면 아들은 며느리의 아들, 시어머니는 세대주다(719)', all(x[0] and x[1][:3] == ['여울너', 2, True] and '어머니' in x[1][3] and '형제자매 또는 사촌' not in x[1][3] and x[1][4] == 2 for x in r), r)
    newc('여울더', sex='여', birth='2012-01-01', rel='딸'); f_nw('여울러', '세대주', sex='남', birth='1975-01-01'); f_nw('여울머', '배우자', birth='1977-01-01'); f_nw('여울버', '아들', birth='2010-01-01'); s = save(); g = ev("({ h: S.hid, k: S.mid })"); r = [s, look("return ks(o.k)", g)]
    ok('세대주 기준으로 적은 새 카드(세대주 · 배우자 · 아들)는 전처럼 그대로 받는다(521 · 719)', r == [True, ['여울러/아버지', '여울머/어머니', '여울버/오빠']], r)

    r = ev("""(() => { const y = +today().slice(0, 4) - 18; if (today().slice(5) === '12-31') return [true, true, tooYoung({ birth: String(y - 1) }), tooYoung({ birth: '1980' })];   /* 12월 31일에는 생년만으로도 확실하다 */ return [tooYoung({ birth: y + '-12' }), tooYoung({ birth: String(y) }), tooYoung({ birth: String(y - 1) }), tooYoung({ birth: '1980' })]; })()""")
    ok('해 · 달만 적혀 만 18세가 되었는지 알 수 없으면 짝으로 정하지 않는다(720)', r == [True, True, False, False], r)

    g = fam20("""const h = nh(), a = mk(h, { name: '여울서', rel: '세대주', sex: '남', birth: '1965-01-01', dept: '장년부' }), k = mk(h, { name: '여울어', rel: '아들', sex: '남', birth: '1995-01-01', dept: '청년부' }, 1); h.address = '가상시 본가길 1'; DB.visits.push({ id: uid(), hid: h.id, date: '2026-01-01', note: '본가' }); reindex(); return { h: h.id, k: k.id };""")
    newc('여울어', sex='남', birth='1995-01-01'); ev("o => { S.draft.visits.push({ id: uid(), hid: S.draft.h.id, date: '2026-02-01', note: '새집가상심방' }); ACT['dup-open'](null, null, o.k); }", g); newh('가상시 새길 2', '010-0000-7777'); f_nw('여울저', '배우자', birth='1996-01-01'); page.keyboard.press('Control+s'); page.wait_for_selector('#modal:not([hidden])'); t = page.inner_text('#modal'); modal('분가하고 저장'); toast('저장했습니다')
    r = ['가상시 새길 2 ☎ 010-0000-7777' in t, look("const H = IDX.house, v = h => (IDX.vis.get(h) || []).map(x => x.note); return [[H.get(o.h).address, H.get(o.h).tel || ''], [H.get(P(o.k).hid).address, H.get(P(o.k).hid).tel], v(o.h), v(P(o.k).hid)]", g)]
    ok('이름부터 적고 이어 적은 뒤 새집 주소 · 전화를 적어도 본가는 그대로이고(721), 새 카드에 적은 심방은 새 가정으로(722)', r == [True, [['가상시 본가길 1', ''], ['가상시 새길 2', '010-0000-7777'], ['본가'], ['새집가상심방']]], r)
    g = fam20("""const h = nh(), a = mk(h, { name: '여울처', rel: '세대주', sex: '남', birth: '1965-01-01', dept: '장년부' }), k = mk(h, { name: '여울커', rel: '아들', sex: '남', birth: '1995-01-01', dept: '청년부' }, 1); h.address = '가상시 본가길 3'; h.tel = '010-0000-1111'; reindex(); return { h: h.id, k: k.id };""")
    newc('여울커', sex='남', birth='1995-01-01'); newh('가상시 새길 2', '010-0000-7777'); f_nw('여울터', '배우자', birth='1996-01-01'); ev("o => ACT['dup-open'](null, null, o.k)", g); r = [page.input_value('[data-b^="h|"][data-b$="|address"]')]; newh('가상시 새길 3', '010-0000-8888'); page.keyboard.press('Control+s'); page.wait_for_selector('#modal:not([hidden])'); modal('계속 적기'); r.append(page.input_value('[data-b^="h|"][data-b$="|address"]')); page.keyboard.press('Control+s'); page.wait_for_selector('#modal:not([hidden])'); modal('분가하고 저장'); toast('저장했습니다')
    r.append(look("const H = IDX.house; return [[H.get(o.h).address, H.get(o.h).tel], [H.get(P(o.k).hid).address, H.get(P(o.k).hid).tel]]", g))
    ok('이어 적은 뒤 새집 주소를 고치거나 "계속 적기"로 돌아와도 마지막에 적은 값이 새 가정에만 남는다(721)', r == ['가상시 새길 2', '가상시 새길 3', [['가상시 본가길 3', '010-0000-1111'], ['가상시 새길 3', '010-0000-8888']]], r)

    g = fam20("""const h = nh(), a = mk(h, { name: '여울퍼', rel: '세대주', sex: '남', birth: '1998-01-01', dept: '장년부' }), h2 = nh(), w = mk(h2, { name: '여울허', rel: '세대주', sex: '여', birth: '1999-01-01', phone: '010-0000-2121', dept: '장년부' }), h3 = nh(), o = mk(h3, { name: '여울허', rel: '세대주', sex: '여', birth: '1999-01-01', phone: '010-0000-7666', dept: '장년부' }); reindex(); return { h: h.id, a: a.id, h2: h2.id, w: w.id, o: o.id };""")
    EDIT(g['h'], g['a']); f_nw('여울허', '배우자'); wait_sm(); f_pick('여울허', 'move'); ev("o => { IDX.person.get(o.w).phone = '010-0000-9999'; IDX.person.get(o.o).phone = '010-0000-2121'; reindex(); }", g); page.click('#sm-go'); page.wait_for_timeout(700); r = [look("return P(o.w).hid === o.h2", g), ev('S.editing')]; drop_edit()
    ok('이름 · 생년월일이 같은 두 분을 휴대폰 끝자리로 골랐으면, 그 번호가 바뀐 뒤에는 다시 묻는다(723)', r == [True, True], r)

    g = fam20("""const f = mk(nh(), { name: '여울고', rel: '세대주', sex: '남', birth: '1945-01-01', dept: '장년부' }), h = nh(), a = mk(h, { name: '여울노', rel: '세대주', sex: '여', birth: '1975-01-01', dept: '장년부', pa: f.id }), b = mk(h, { name: '여울도', rel: '오빠', sex: '남', birth: '1972-01-01', dept: '장년부', pa: f.id }, 1), k = mk(h, { name: '여울로', rel: '딸', sex: '여', birth: '2000-01-01', dept: '청년부' }, 2); reindex(); return { h: h.id, a: a.id, b: b.id, k: k.id };""")
    EDIT(g['h'], g['b']); setv(own('rel'), '배우자'); page.keyboard.press('Control+s'); r = [toast('같은 부모 카드로 이어져'), look("return P(o.b).rel", g)]; drop_edit()
    EDIT(g['h'], g['k']); setv(f'[data-b="p|{g["b"]}|rel"]', '아버지'); page.keyboard.press('Control+s'); r += [toast('같은 부모 카드로 이어져'), look("return P(o.b).rel", g)]; drop_edit()
    ok('본인 카드나 딸의 카드에서 고쳐도 같은 부모 카드로 이어진 두 분은 부부로 저장하지 않는다(724)', r == [True, '오빠', True, '오빠'], r)

    g = fam20("""const h = nh(), a = mk(h, { name: '여울모', rel: '세대주', sex: '남', birth: '1960-01-01', dept: '장년부' }), k = mk(h, { name: '여울보', rel: '딸', sex: '여', birth: '2016-04-05 (음력) ', lunar: false, dept: '초등부' }, 1); reindex(); return { h: h.id, a: a.id, k: k.id };""")
    EDIT(g['h'], g['a']); setv(own('job'), '가상일'); r = [save(), look("return P(o.k).lunar", g)]
    newc('여울소', sex='남'); setv(own('birth'), '2016-04-05 (양력)'); page.click('#pane-card [data-act="lunar"]'); setv(own('birth'), '2016-04-06 (양력)'); r += [save(), ev("(p => [p.birth, p.lunar])(IDX.person.get(S.mid))")]
    newc('여울오', sex='남', birth='2016-04-05 (음력)생'); r += [save(), ev("(p => [p.birth, p.lunar])(IDX.person.get(S.mid))")]
    ok('끝 공백이 있는 옛 생일도 음 · 양이 그대로이고(725), 날짜만 고치면 단추로 고른 음력이 남고(729), "(음력)생"도 읽는다(730)', r == [True, False, True, ['2016-04-06', True], True, ['2016-04-05', True]], r)
    g = fam20("""const h = nh(), a = mk(h, { name: '여울조', rel: '세대주', sex: '남', birth: '1960-01-01', status: '이명', statusDate: '2024-03-01', dept: '장년부' }); reindex(); return { h: h.id, a: a.id };""")
    EDIT(g['h'], g['a']); setv(own('statusDate'), '2020-06-05'); [st(v) for v in ('제적', '재적')]; r = [save(), look("return P(o.a).note", g)]
    ok('이명일을 고친 뒤 제적을 거쳐 재적으로 바꾸면 고친 날이 남는다(731)', r[0] and '이명 2020-06-05' in r[1], r)
    r = fam20("""const a = mk(nh(), { name: '여울주', rel: '세대주', sex: '여', birth: '1990-01-01', dept: '장년부' }), b = mk(nh(), { name: '여울추', rel: '세대주', sex: '여', birth: '1995-01-01', dept: '장년부', links: ['sb~' + a.id] }); reindex(); return [ks(a.id), ks(b.id), kinTrees(a.id).length > 0];""")
    ok('직접 적은 자매는 분가해 다른 집에 있어도 서로 보인다(726)', r == [['여울추/여동생'], ['여울주/언니'], True], r)
    r = ev("""['유배우자', '기혼(일자 모름)', '배우자 있음', '기혼', '결혼 안 했음', '결혼 X', '배우자 없음', '미혼(청년)', '결혼 여부 모름', '이혼', '2001.5.5'].map(wedWord)""")
    ok('결혼 칸: 날짜를 모르는 기혼은 혼인, "안 했음 · X · 없음"은 아니다(733)', r == [True] * 4 + [False] * 5 + [True] * 2, r)
    r = ev("""(() => { const H = ['이름', '세대주', '관계', '성별', '생년월일', '주소', '배우자', '결혼'], R = L => buildSheet([H, ...L], true), a = R([['여울구', '여울구', '세대주', '남', '1945-01-01', '', '', ''], ['여울누', '여울구', '아들', '남', '1975-01-01', '', '', '미혼'], ['여울두', '여울구', '아들', '남', '1977-01-01', '', '여울루', ''], ['여울루', '여울구', '며느리', '여', '1978-01-01', '', '', ''], ['여울무', '여울구', '아들', '남', '2016-01-01', '', '여울루', '']]), P = n => a.people.find(p => p.name === n); return [!!P('여울누')._single, P('여울루')._spOf === P('여울두').id, !!P('여울무')._wed]; })()""")
    ok('오래된 명단에서도 미혼 표시와 배우자 칸의 짝을 분가 판단에 쓰고(734), 어린 자녀의 배우자 칸으로는 혼인을 정하지 않는다(735)', r == [True, True, False], r)
    r = ev("""(() => { const s0 = DB.reports; DB.reports = [{ kind: 'sun', why: {}, lng: {}, auto: { cls: [], lng: [{ pid: '울X', name: '지운이름' }, { pid: '울Z', name: '남긴이름' }] } }]; bookMove('울X', '울Z'); const r = DB.reports[0]; DB.reports = s0; return r.auto.lng.map(g => [g.name, g._mv || 0]); })()""")
    ok('합친 장기결석 줄에도 남긴 카드의 이름이 남는다(736)', r == [['남긴이름', 0]], r)

    section('잇기 다시 대조 · 생일 없는 줄 · 분가를 그만둘 때 (23차 발견 737~750)')
    g = fam20("""const h = nh(), a = mk(h, { name: '물결가', rel: '세대주', sex: '남', birth: '1999-01-01', dept: '장년부' }), b = mk(h, { name: '물결나', rel: '배우자', sex: '여', birth: '2001-01-01', dept: '장년부', note: '부: 물결다' }, 1); reindex(); return { h: h.id, k: b.id };""")
    newc('물결다', sex='남', birth='1970-01-01'); page.wait_for_selector('#k-hint [data-act="adopt-kids"]'); page.click('#k-hint [data-act="adopt-kids"]'); setv(own('name'), '물결다B'); page.keyboard.press('Control+s'); r = [toast('달라 잇지 않았습니다'), look("return P(o.k).pa || ''", g)]
    ok('부모 카드로 잇기를 누른 뒤 이름에 B를 붙이면 잇지 않고 알린다(737)', r == [True, ''], r)

    g = fam20("""const h = nh(), a = mk(h, { name: '물결라', rel: '세대주', sex: '남', birth: '1940-01-01', dept: '장년부' }), w = mk(h, { name: '물결마', rel: '며느리', sex: '여', birth: '1970-01-01', dept: '장년부' }, 1), k = mk(h, { name: '물결바', rel: '', sex: '남', birth: '1990-01-01', dept: '청년부' }, 2); reindex(); return { h: h.id, a: a.id, w: w.id, k: k.id };""")
    EDIT(g['h'], g['w']); setv(f'[data-b="p|{g["k"]}|rel"]', '시동생'); r = [save(), look("return [P(o.k).rel, P(o.k).dept, ks(o.w).filter(t => t.endsWith('/배우자')), ks(o.a).includes('물결바/아들')]", g)]
    ok('며느리가 적은 시동생은 세대주의 아들이고, 며느리의 배우자나 장년부가 되지 않는다(738)', r == [True, ['아들', '청년부', [], True]], r)
    g = fam20("""const h = nh(), a = mk(h, { name: '물결사', rel: '세대주', sex: '남', birth: '1940-01-01', dept: '장년부' }), s = mk(h, { name: '물결아', rel: '아들', sex: '남', birth: '1968-01-01', dept: '장년부' }, 1), w = mk(h, { name: '물결자', rel: '며느리', sex: '여', birth: '1970-01-01', dept: '장년부' }, 2); reindex(); return { h: h.id, a: a.id, s: s.id, w: w.id };""")
    EDIT(g['h'], g['w']); f_nw('물결차', '시동생', birth='1975-01-01'); r = [save(), look("return [ks(o.w).filter(t => /물결[아차]/.test(t)), ks(o.s).includes('물결자/배우자')]", g)]
    ok('남편이 이미 있는 며느리가 시동생을 더 적어도 남편은 그대로다(738)', r[0] and '물결아/배우자' in r[1][0] and r[1][1] and '물결차/배우자' not in r[1][0], r)

    newc('물결카', sex='여', birth='1983-01-01', rel='며느리'); f_nw('물결타', '세대주', sex='여', birth='1950-01-01'); f_nw('물결파', '아들'); page.keyboard.press('Control+s'); s = toast('물결카님의 자녀로 적었습니다'); g = ev("({ h: S.hid, k: S.mid })"); r = [s, look("return [ks(o.k), DB.people.find(p => p.name === '물결파').rel]", g)]
    newc('물결하', sex='여', birth='1983-01-01', rel='며느리'); f_nw('물결거', '세대주', sex='여', birth='1950-01-01'); f_nw('물결너', '남편'); f_nw('물결더', '시누이', birth='1985-01-01'); f_nw('물결러', '아들', birth='2010-01-01'); s = save(); g = ev("({ h: S.hid, k: S.mid })"); r += [s, look("return ks(o.k)", g)]
    ok('며느리의 새 카드에 세대주와 함께 적은 생일 없는 아들 · 남편도 며느리의 아들 · 남편이다(739)', r[:2] == [True, [['물결타/시어머니?', '물결파/아들'], '손자']] and r[2] and '물결너/배우자' in r[3] and '물결러/아들' in r[3] and '물결거/시어머니' in r[3], r)
    newc('물결머', sex='여', birth='1983-01-01', rel='딸'); f_nw('물결버', '세대주', sex='남', birth='1950-01-01'); f_nw('물결서', '배우자', sex='여', birth='1957-01-01'); f_nw('물결어', '아들', birth='2000-01-01'); s = save(); g = ev("({ h: S.hid, k: S.mid })"); r = [s, look("return ks(o.k)", g)]
    ok('세대주 · 배우자 · 아들로 적은 카드는 터울이 커도 남동생으로 읽고 막지 않는다(744)', r == [True, ['물결버/아버지', '물결서/어머니', '물결어/남동생']], r)
    newc('물결저', sex='여', birth='2010-01-01', rel='며느리'); f_nw('물결처', '시어머니', birth='1970-01-01'); f_nw('물결커', '남편', birth='2000-01-01'); page.keyboard.press('Control+s'); r = [toast('만 18세가 되지 않아'), ev('S.editing')]; drop_edit()
    ok('어린 며느리의 카드에도 남편을 저장하지 않는다(745)', r == [True, True], r)

    HM = lambda t: fam20("const h = nh(), a = mk(h, { name: '물결터" + t + "', rel: '세대주', sex: '남', birth: '1965-01-01', dept: '장년부' }), k = mk(h, { name: '물결퍼" + t + "', rel: '아들', sex: '남', birth: '1995-01-01', dept: '청년부' }, 1); h.address = '가상시 본가길 1'; h.tel = '010-0000-1111'; reindex(); return { h: h.id, k: k.id };")
    def drop_sp(n): ev("n => { const p = S.draft.fam.find(q => q.name === n); S.draft.fam = S.draft.fam.filter(q => q !== p); S.dirty = true; renderCard(); }", n)
    r = []
    for t in '가나':
        g = HM(t); newc('물결퍼' + t, sex='남', birth='1995-01-01')
        if t == '가': newh('가상시 새길 2', '010-0000-7777'); f_nw('물결허' + t, '배우자', birth='1996-01-01'); ev("o => ACT['dup-open'](null, null, o.k)", g); setv('[data-b^="h|"][data-b$="|tel"]', '010-0000-8888')
        else: ev("o => ACT['dup-open'](null, null, o.k)", g); newh('가상시 새길 2', '010-0000-7777'); f_nw('물결허' + t, '배우자', birth='1996-01-01')
        drop_sp('물결허' + t); page.keyboard.press('Control+s'); r.append([toast('그대로 두었습니다'), look("const h = IDX.house.get(o.h); return [h.address, h.tel]", g)])
    ok('이어 적다가 배우자를 지워 분가를 그만두면 새집 주소 · 전화를 본가에 쓰지 않는다(740)', r == [[True, ['가상시 본가길 1', '010-0000-1111']]] * 2, r)
    g = HM('다'); newc('물결퍼다', sex='남', birth='1995-01-01'); newh('가상시 새길 2', '010-0000-7777'); f_nw('물결허다', '배우자', birth='1996-01-01'); ev("o => ACT['dup-open'](null, null, o.k)", g); setv('[data-b^="h|"][data-b$="|tel"]', ''); page.click('[data-act="add-visit"]'); vid = ev("S.draft.visits[S.draft.visits.length - 1].id"); setv(f'[data-b="v|{vid}|date"]', '2026-03-01'); page.keyboard.press('Control+s'); page.wait_for_selector('#modal:not([hidden])'); t = page.inner_text('#modal'); modal('분가하고 저장'); toast('저장했습니다')
    r = ['심방 1건은 새 가정' in t, look("const H = IDX.house, v = h => (IDX.vis.get(h) || []).map(x => x.date); return [H.get(P(o.k).hid).address, H.get(P(o.k).hid).tel || '', H.get(o.h).tel, v(o.h), v(P(o.k).hid)]", g)]
    ok('이어 적은 뒤에 쓴 심방도 새 가정으로 가고(741), 지운 새집 전화는 되살아나지 않는다(743)', r == [True, ['가상시 새길 2', '', '010-0000-1111', [], ['2026-03-01']]], r)

    g = fam20("""const h = nh(), a = mk(h, { name: '물결고', rel: '세대주', sex: '남', birth: '1998-01-01', dept: '장년부' }), h2 = nh(), w = mk(h2, { name: '물결노A', rel: '세대주', sex: '여', birth: '1999-01-01', phone: '010-0000-2121', dept: '장년부' }), o = mk(nh(), { name: '물결노B', rel: '세대주', sex: '여', birth: '1999-01-01', phone: '010-0000-7666', dept: '장년부' }); reindex(); return { h: h.id, a: a.id, h2: h2.id, w: w.id, o: o.id };""")
    EDIT(g['h'], g['a']); f_nw('물결노', '배우자', birth='1999-01-01'); wait_sm(); f_pick('물결노', 'move'); ev("o => { IDX.person.get(o.w).phone = '010-0000-9999'; IDX.person.get(o.o).phone = '010-0000-2121'; reindex(); }", g); page.click('#sm-go'); page.wait_for_timeout(700); r = [look("return P(o.w).hid === o.h2", g), ev('S.editing')]; drop_edit()
    ok('이름 끝의 A · B로 나눈 두 분도 고를 때 본 번호가 바뀌면 다시 묻는다(742)', r == [True, True], r)

    r = fam20("""const f = mk(nh(), { name: '물결도', rel: '세대주', sex: '남', birth: '1945-01-01', dept: '장년부' }), h = nh(), a = mk(h, { name: '물결로', rel: '세대주', sex: '남', birth: '1970-01-01', dept: '장년부' }), b = mk(h, { name: '물결모', rel: '배우자', sex: '여', birth: '1972-01-01', dept: '장년부', pa: f.id }, 1), s1 = mk(nh(), { name: '물결보', rel: '세대주', sex: '여', birth: '1990-01-01', dept: '장년부' }), s2 = mk(nh(), { name: '물결소', rel: '세대주', sex: '여', birth: '1995-01-01', dept: '장년부', links: ['sb~' + s1.id] }); reindex(); KINC.key = ''; const r = linkParent(a, 'pa', f, true); KINC.key = ''; return [r.mate || '', a.pa || '', kinWhy(s1.id, kinOf(s1.id).find(x => x.p.id === s2.id))];""")
    ok('배우자의 아버지를 주인의 아버지로 또 잇지 않고(747), 다른 집 자매를 "같은 가정"이라고 하지 않는다(746)', r == ['물결모', '', '카드에 직접 형제자매로 적었습니다'], r)
    newc('물결오', sex='남'); setv(own('birth'), '2016-04-05 (양력)'); page.click('#pane-card [data-act="lunar"]'); setv(own('birth'), ''); setv(own('birth'), '2016-04-06 (음력)'); r = [page.inner_text('#pane-card [data-act="lunar"]')]; setv(own('birth'), '2016-04-06 (양력)'); r += [page.inner_text('#pane-card [data-act="lunar"]'), save(), ev("IDX.person.get(S.mid).lunar")]
    ok('생일을 다시 적으면 글의 음 · 양이 단추에도 바로 보인다(748)', r == ['음', '양', True, False], r)
    XL = lambda rows, lite: ev("""async ([L, lite]) => { const H = ['이름', '세대주', '관계', '성별', '생년월일', '배우자', '결혼'], out = []; for (let i = 0; i < 3; i++) { await applyBundle(buildSheet([H, ...L], lite)); KINC.key = ''; reindex(); const P = DB.people.filter(p => L.some(r => r[0] === p.name)); out.push([P.length, new Set(P.map(p => p.hid)).size]); } return out; }""", [rows, lite])
    r = [XL([['물결조' + t, '물결조' + t, '세대주', '남', '1965-01-01', '', ''], ['물결초' + t, '물결조' + t, '배우자', '여', '1967-01-01', '', ''], ['물결코' + t, '물결조' + t, '아들', '남', '1998-01-01', '', '미혼'], ['물결토' + t, '물결조' + t, '며느리', '여', '1999-01-01', '', '']], l) for t, l in (('가', True), ('나', False))]
    y18 = ev("(d => `${+d.slice(0, 4) - 18}-01-01`)(today())")
    r += [XL([['물결포' + t, '물결포' + t, '세대주', '남', '1965-01-01', '', ''], ['물결호' + t, '물결포' + t, '배우자', '여', '1967-01-01', '', ''], ['물결구' + t, '물결포' + t, '아들', '남', y18, '물결누' + t, ''], ['물결두' + t, '물결포' + t, '아들', '남', '1998-01-01', '물결루' + t, ''], ['물결누' + t, '물결포' + t, '며느리', '여', '2006-01-01', '', ''], ['물결루' + t, '물결포' + t, '며느리', '여', '1999-01-01', '', '']], l) for t, l in (('가', True), ('나', False))]
    ok('같은 엑셀을 세 번 넣어도 미혼 아들은 분가하지 않고(749), 만 18세 부부가 늘지 않는다(750)', r == [[[4, 1]] * 3] * 2 + [[[6, 3]] * 3] * 2, r)

    section('전도회: 해가 바뀌면 자동으로 · 직접 고친 것은 그대로 (2026-12-22 교역자)')
    g = fam20("""const Y = YEAR(), h = nh(), mk2 = (n, x, i) => mk(h, Object.assign({ name: n, sex: '남', dept: '장년부' }, x), i), a = mk2('바람가', { rel: '세대주', birth: (Y - 60) + '-05-01', society: '샬롬' }, 0), b = mk2('바람나', { rel: '형제', birth: (Y - 71) + '-05-01', society: '스데반' }, 1), c = mk2('바람다', { rel: '형제', birth: (Y - 60) + '-05-01', society: '1남전도회' }, 2), e = mk2('바람라', { rel: '형제', birth: (Y - 30) + '-05-01', society: '' }, 3); reindex(); return { h: h.id, a: a.id, b: b.id, c: c.id, e: e.id };""")
    EDIT(g['h'], g['b']); setv(own('society'), '샬롬'); r = [save(), look("return [P(o.b).society, P(o.b).socBy]", g)]
    r.append(ev("""async o => { const Y = YEAR(), P = id => IDX.person.get(id), out = []; DB.soc = { on: false, y: Y - 1, n: 0 }; await socAuto(); out.push(P(o.a).society); DB.soc.on = true; await socAuto(); out.push(P(o.a).society, P(o.b).society, P(o.c).society, P(o.e).society, DB.soc.y === Y); P(o.a).society = '샬롬'; await socAuto(); out.push(P(o.a).society); P(o.a).society = '스데반'; return out; }""", g))
    ok('새해에 처음 들어오면 표의 전도회를 한 번 다시 정하고, 직접 고친 분 · 표에 없는 이름 · 기혼인지 모르는 분은 그대로 둔다. 꺼 두면 바꾸지 않는다', r == [True, ['샬롬', 'hand'], ['샬롬', '스데반', '샬롬', '1남전도회', '', True, '샬롬']], r)
    EDIT(g['h'], g['b']); setv(own('society'), '바울'); r = [save(), look("return [P(o.b).society, P(o.b).socBy]", g)]
    EDIT(g['h'], g['b']); setv(own('society'), ''); r += [save(), look("return [P(o.b).society, P(o.b).socBy]", g)]
    ok('표와 같은 이름으로 적으면 다시 자동을 따르고, 직접 비운 것도 직접 고친 것으로 남는다', r == [True, ['바울', ''], True, ['', 'hand']], r)
    ev("DB.soc = null"); go_data(); page.select_option('#soc-year', str(ev('YEAR()'))); page.click('[data-act="d-soc"]')
    r = [page.is_checked('#soc-auto'), '직접 고친 분이라 꺼 둠' in page.inner_text('#pv-soc'), ev("[...document.querySelectorAll('#pv-soc li')].filter(l => l.textContent.includes('바람나')).map(l => l.querySelector('input').checked)")]
    page.click('[data-act="d-soc-go"]'); r += [toast('전도회를'), ev("[DB.soc.on, DB.soc.y === YEAR()]"), '처음 들어올 때 다시 정합니다' in page.inner_text('#soc-st')]
    page.uncheck('#soc-auto'); r += [toast('바꾸지 않습니다'), ev('DB.soc.on'), ev("JSON.stringify(metaDoc().soc) === JSON.stringify(DB.soc) && JSON.stringify(fixDB(clone(DB)).soc) === JSON.stringify(DB.soc) && 'socBy' in personDoc(DB.people[0])")]
    ok('전도회 정하기: 한 번 넣으면 자동으로 켜지고 끌 수 있으며, 설정이 서버 · 백업에 함께 남는다', r == [True, True, [False], True, [True, True], True, True, False, True], r)

    section('데려오는 자녀 다시 대조 · 처 · 주소를 나중에 (24차 발견 751~759)')
    def kid24(t): return fam20("const h = nh(), k = mk(h, { name: '들꽃가" + t + "', rel: '딸', sex: '여', birth: '2014-01-01', dept: '초등부', note: '부: 들꽃나" + t + "' }); h.address = '가상시 어린길 1'; h.tel = '010-0000-1155'; DB.visits.push({ id: uid(), hid: h.id, date: '2026-04-01', note: '가상' }); reindex(); return { h: h.id, k: k.id };")
    r = []
    for t in '가나':
        g = kid24(t); newc('들꽃나' + t, sex='남', birth='1970-01-01'); page.wait_for_selector('#k-hint [data-act="adopt-kids"]'); page.click('#k-hint [data-act="adopt-kids"]')
        if t == '가': setv(own('name'), '들꽃나가B')
        page.keyboard.press('Control+s'); m = toast('달라 잇지 않았습니다' if t == '가' else '저장했습니다'); page.wait_for_timeout(300); r.append([m, look("return [P(o.k).hid === o.h, (IDX.vis.get(o.h) || []).length, ks(o.k).map(t => t.split('/')[1])]", g)])
    ok('데려오기를 누른 뒤 부친 이름에 B를 붙이면 학생의 집 · 심방은 그대로이고, 그대로 저장하면 옮겨 온다(751)', r == [[True, [True, 1, []]], [True, [False, 0, ['아버지']]]], r)
    r = []
    for i, w in enumerate(('처', '아내', '부인')):
        t = '가나다'[i]; newc('들꽃다' + t, sex='여', birth='1983-01-01', rel='며느리'); f_nw('들꽃라' + t, '세대주', sex='남', birth='1950-01-01'); f_nw('들꽃마' + t, w); f_nw('들꽃바' + t, '아들', sex='남'); s = save(); g = ev("({ h: S.hid, k: S.mid })")
        r.append([s, look("const H = famOf(o.h).find(p => p.rel === '세대주'), b = famOf(o.h).find(p => p.name.startsWith('들꽃바')); return [ks(H.id).map(t => t.replace(/^들꽃(.)./, '$1')), b.pa || '', b.ma || '', ks(o.k).filter(t => /배우자$/.test(t))]", g)])
    ok('며느리 카드에 "세대주 · 처 · 아들"을 적으면 처는 세대주의 배우자이고 며느리는 짝 미정이다(752)', r == [[True, [['다/며느리?', '마/배우자', '바/아들'], '', '', []]]] * 3, r)
    newc('들꽃사', sex='여', birth='2009-01-01', rel='며느리'); f_nw('들꽃아', '세대주', sex='여', birth='1950-01-01'); f_nw('들꽃자', '남편', birth='2007-01-01'); page.keyboard.press('Control+s'); r = [toast('만 18세가 되지 않아'), ev('S.editing')]; drop_edit()
    ok('어린 며느리의 남편을 시어머니의 배우자로 돌리지 않고 멈춘다(752)', r == [True, True], r)
    g = HM('라'); newc('물결퍼라', sex='남', birth='1995-01-01'); f_nw('물결허라', '배우자', birth='1996-01-01'); ev("o => ACT['dup-open'](null, null, o.k)", g); newh('가상시 새길 2', '010-0000-7777'); drop_sp('물결허라'); page.keyboard.press('Control+s'); r = [toast('그대로 두었습니다'), look("const h = IDX.house.get(o.h); return [h.address, h.tel]", g)]
    ok('배우자만 먼저 적고 이어 적은 뒤 주소를 쓰다 분가를 그만두어도 본가는 그대로다(753)', r == [True, ['가상시 본가길 1', '010-0000-1111']], r)
    newc('들꽃차', sex='여', birth='1996-01-01', rel='며느리'); f_nw('들꽃카', '세대주', sex='여', birth='1950-01-01'); f_nw('들꽃타', '남편', birth='1995-01-01'); f_nw('들꽃파', '시동생', birth='1998-01-01'); s = save(); g = ev("({ h: S.hid, k: S.mid })"); r = [s, look("return ['들꽃타', '들꽃파'].map(n => DB.people.find(p => p.name === n).dept)", g)]
    ok('남편과 시동생을 함께 적으면 남편만 장년부다(755)', r == [True, ['장년부', '청년부']], r)
    g = fam20("""const h = nh(), a = mk(h, { name: '들꽃하', rel: '세대주', sex: '남', birth: '1945-01-01', dept: '장년부' }), b = mk(h, { name: '들꽃거', rel: '딸', sex: '여', birth: '1975-01-01', dept: '장년부' }, 1), c = mk(h, { name: '들꽃너', rel: '사위', sex: '남', birth: '1974-01-01', dept: '장년부' }, 2), h2 = nh(), x = mk(h2, { name: '들꽃더', rel: '세대주', sex: '남', birth: '1990-01-01', dept: '장년부', note: '부: 들꽃러' }), y = mk(h2, { name: '들꽃머', rel: '배우자', sex: '여', birth: '1991-01-01', dept: '장년부', note: '부: 들꽃러' }, 1); reindex(); const r = linkParent(c, 'pa', a, true); return { r: r.mate || '', x: x.id, y: y.id };""")
    newc('들꽃러', sex='남', birth='1960-01-01'); page.wait_for_selector('#k-hint [data-act="adopt-kids"]'); page.click('#k-hint [data-act="adopt-kids"]'); page.keyboard.press('Control+s'); r = [g['r'], toast('한꺼번에 잇지 않았습니다'), look("return [P(o.x).pa || '', P(o.y).pa || '']", g)]
    ok('장인을 사위의 아버지로, 한 분을 부부 두 분의 아버지로 함께 잇지 않는다(758)', r == ['들꽃거', True, ['', '']], r)
    r = fam20("""const h = nh(), A = mk(h, { name: '들꽃버', rel: '세대주', sex: '남', birth: '1950-01-01', dept: '장년부' }), B = mk(h, { name: '들꽃버', rel: '', sex: '남', birth: '1950-01-01', dept: '장년부' }, 1), k = mk(h, { name: '들꽃서', rel: '', sex: '남', birth: '1980-01-01', dept: '장년부', pa: B.id }, 2); reindex(); await mergePeople(A.id, [B.id]); return [IDX.person.get(k.id).pa === A.id, IDX.person.get(k.id).rel];""")
    ok('카드를 합친 뒤 부모 카드가 이어진 자녀의 빈 관계를 채운다(704)', r == [True, '아들'], r)
    openH = ev("DB.people[0].hid"); f_open(openH, ev("DB.people[0].id")); page.click('[data-act="edit"]'); x1 = ev("document.querySelector('.card-actions .btn').getBoundingClientRect().x"); drop_edit(); newc('들꽃어'); x2 = ev("document.querySelector('.card-actions .btn').getBoundingClientRect().x"); drop_edit()
    ok('저장 단추의 자리가 새 카드에서도 같다(759)', abs(x1 - x2) < 1, [x1, x2])

    section('새 카드를 저장하면 전도회도 채운다 (2026-12-22 교역자)')
    ev("DB.soc = null"); Y = ev("socNow()")
    newc('구름가', sex='남', birth=f'{Y - 50}-01-01'); f_nw('구름나', '배우자', birth=f'{Y - 44}-01-01'); f_nw('구름다', '아들', birth=f'{Y - 10}-01-01'); s = save(); g = ev("({ h: S.hid, k: S.mid })")
    r = [s, look("return famOf(o.h).map(p => [p.society, p.socBy])", g), ev("[DB.soc.on, DB.soc.y]")]
    newc('구름라', sex='남', birth=f'{Y - 50}-01-01'); setv(own('society'), '1남전도회'); r += [save(), ev("(p => [p.society, p.socBy])(IDX.person.get(S.mid))")]
    newc('구름마', sex='여', birth=f'{Y - 44}-01-01'); r += [save(), ev("(p => [p.dept, p.society])(IDX.person.get(S.mid))")]
    ok('새 카드를 저장하면 표대로 전도회가 채워지고(자녀는 비움), 직접 적은 것 · 기혼인지 모르는 분은 그대로다', r == [True, [['샬롬', ''], ['루디아', ''], ['', '']], [True, Y], True, ['1남전도회', 'hand'], True, ['장년부', '']], r)
    g = fam20("const h = nh(), Y = socNow(), a = mk(h, { name: '구름바', rel: '세대주', sex: '남', birth: (Y - 62) + '-01-01', dept: '장년부' }), b = mk(h, { name: '구름사', rel: '배우자', sex: '여', birth: (Y - 61) + '-01-01', dept: '장년부' }, 1); reindex(); return { h: h.id, a: a.id, b: b.id };")
    EDIT(g['h'], g['a']); setv(own('job'), '가상일'); r = [save(), look("return [P(o.a).society, P(o.b).society]", g)]
    EDIT(g['h'], g['a']); setv(own('society'), ''); r += [save(), look("return [P(o.a).society, P(o.a).socBy]", g)]; EDIT(g['h'], g['a']); setv(own('job'), '가상일2'); r += [save(), look("return P(o.a).society", g)]
    ok('이미 있던 카드는 저장한 주인의 빈 전도회만 채우고, 직접 비운 것은 다시 채우지 않는다', r == [True, ['스데반', ''], True, ['', 'hand'], True, ''], r)
    r = ev("""() => { const h = H0(), mk = (n, o) => { const p = Object.assign(P0(), { hid: h.id, name: n, rel: '세대주', status: '재적', dept: '장년부' }, o); DB.people.push(p); return p; }; DB.houses.push(h); const a = mk('쑥전가', { sex: '남' }), b = mk('쑥전나', { sex: '남', birth: '1960-01-01', socBy: 'hand', rel: '기타' }), c = mk('쑥전다', { sex: '여', birth: '1995-01-01', rel: '기타' }); reindex(); const t = setCell(a, 'birth', `${socNow() - 52}-08-29`), n = socFill([a, b, c]).length, out = [a.society, a.socBy || '', t.note, n, b.society, c.society]; DB.people = DB.people.filter(p => p.hid !== h.id); DB.houses = DB.houses.filter(x => x !== h); reindex(); return out; }"""); ok('명단에서 생년월일을 적어도 빈 전도회가 채워진다. 직접 비운 분 · 기혼인지 모르는 분은 그대로', r[:2] == ['샬롬', ''] and '쑥전가 샬롬' in r[2] and r[3:] == [0, '', ''], r)

    section('데려온 자녀 한 분씩 다시 대조 · 한 분은 한 집에 · 짝을 단정하지 않기 (25차 발견 760~769)')
    ROW = lambda id, k: f'#pane-card [data-b="p|{id}|{k}"]'
    def kid25(t, bro=False): return fam20("const h = nh(), k = mk(h, { name: '햇살가" + t + "', rel: '딸', sex: '여', birth: '2014-01-01', dept: '초등부', note: '부: 햇살나" + t + "' })" + (", b = mk(h, { name: '햇살다" + t + "', rel: '아들', sex: '남', birth: '2016-01-01', dept: '초등부' }, 1)" if bro else ", b = k") + "; h.address = '가상시 어린길 1'; h.tel = '010-0000-1155'; DB.visits.push({ id: uid(), hid: h.id, date: '2026-04-01', note: '가상' }); reindex(); return { h: h.id, k: k.id, b: b.id };")
    def take(t, y='1970'): newc('햇살나' + t, sex='남', birth=y + '-01-01'); page.wait_for_selector('#k-hint [data-act="adopt-kids"]'); page.click('#k-hint [data-act="adopt-kids"]')
    WH = "return [P(o.k).hid === o.h, P(o.b).hid === o.h, (IDX.vis.get(o.h) || []).length]"
    r = []
    g = kid25('가'); take('가'); setv(ROW(g['k'], 'note'), '부: 햇살나가B'); page.keyboard.press('Control+s'); r.append([toast('달라 잇지 않았습니다'), look(WH, g)])
    g = kid25('나', True); take('나'); setv(ROW(g['b'], 'note'), '부: 햇살나나B'); page.keyboard.press('Control+s'); r.append([toast('달라 잇지 않았습니다'), look(WH, g)])
    g = kid25('다', True); take('다'); ev("o => { IDX.person.get(o.b).note = '부: 햇살나다B'; }", g); page.keyboard.press('Control+s'); r.append([toast('달라 잇지 않았습니다'), look(WH, g)])
    g = kid25('라'); take('라'); setv(own('birth'), '2004-01-01'); page.keyboard.press('Control+s'); r.append([toast('열다섯 살이 안 되어'), look(WH, g)])
    g = kid25('마', True); take('마'); page.keyboard.press('Control+s'); r.append([toast('저장했습니다'), look(WH, g)])
    ok('데려온 줄의 기타 · 부친의 생년을 고치거나 다른 담당자가 동생의 기타를 고치면, 어긋난 분만 원래 집에 남는다(760)', r == [[True, [True, True, 1]], [True, [False, True, 1]], [True, [False, True, 1]], [True, [True, True, 1]], [True, [False, False, 0]]], r)
    r = []
    for bro in (False, True):
        t = '사' if bro else '바'; g = kid25(t, bro); f = fam20("const h = nh(), a = mk(h, { name: '햇살나" + t + "', rel: '세대주', sex: '남', birth: '1970-01-01', dept: '장년부' }); h.address = '가상시 행운길 1'; reindex(); return { f: h.id, a: a.id };"); g.update(f)
        take(t); ev("o => ACT['dup-open'](null, null, o.a)", g); page.wait_for_function("() => !S.draft.isNew"); s = save()
        X = "return [DB.people.filter(p => p.id === o.k || p.id === o.b || p.id === o.a).length, P(o.k).hid === o.f, P(o.b).hid === o.f, (IDX.vis.get(o.f) || []).length, (IDX.vis.get(o.h) || []).length, !!IDX.house.get(o.h) && famOf(o.h).length]"
        a = look(X, g); EDIT(g['f'], g['a']); setv(own('job'), '가상일'); save(); EDIT(g['f'], g['k']); setv(own('hobby'), '가상') if page.locator(own('hobby')).count() else None; save(); r.append([s, a, look(X, g) == a])
    ok('데려온 다음 이어 적어도 학생은 한 집에만 있고 심방은 한 번 옮긴다(761)', all(x[0] and x[2] and x[1][1:5] == [True, True, 1, 0] for x in r) and [x[1][0] for x in r] == [2, 3], r)
    r = []
    for t, me, hs, sp, kd in (('가', ('여', '며느리'), '남', '처', ('아들', '남')), ('나', ('남', '사위'), '여', '남편', ('딸', '여'))):
        newc('햇살라' + t, sex=me[0], birth='1983-01-01', rel=me[1]); f_nw('햇살마' + t, '세대주', sex=hs, birth='1950-01-01'); f_nw('햇살바' + t, sp); f_nw('햇살사' + t, kd[0], birth='1992-01-01'); page.keyboard.press('Control+s'); s = toast('누구의 배우자인지 정하기'); g = ev("({ h: S.hid, k: S.mid })")
        for q in ev("o => famOf(o.h).map(p => p.id)", g): EDIT(g['h'], q); setv(own('job'), '가상일'); save()   # 네 장을 모두 다시 저장해도 같은지
        r.append([s, look("const n = c => famOf(o.h).find(p => p.name.startsWith('햇살' + c)); return [P(o.k).links, n('사').dept, n('사').society, ks(o.k).filter(x => /배우자$/.test(x)).length, ks(n('마').id).filter(x => /배우자$/.test(x)).length]", g)])
    ok('며느리(사위) 카드의 "세대주 · 처 · 아들"은 아들의 생일이 있어도 짝을 정하지 않고, 정하는 곳을 알린다(762)', r == [[True, [['s~?'], '청년부', '', 0, 1]]] * 2, r)
    r = []
    for hb, sb in (('', '2007-01-01'), ('1950-01-01', ''), ('', '')):
        newc('햇살아', sex='여', birth='2009-01-01', rel='며느리'); f_nw('햇살자', '세대주', sex='여', birth=hb); f_nw('햇살차', '남편', birth=sb); page.keyboard.press('Control+s'); r.append([toast('만 18세가 되지 않아'), ev('S.editing')]); drop_edit()
    g = fam20("const h = nh(), a = mk(h, { name: '햇살카', rel: '세대주', sex: '여', birth: '1950-01-01', dept: '장년부' }), b = mk(h, { name: '햇살타', rel: '아들', sex: '남', birth: '2007-01-01' }, 1), c = mk(h, { name: '햇살파', rel: '며느리', sex: '여', birth: '2009-01-01' }, 2); reindex(); return { c: c.id };"); r.append(look("return ks(o.c).filter(x => /배우자$/.test(x))", g))
    ok('어른 쪽 생일이 비어 있어도 어린 며느리의 남편을 세대주의 배우자로 돌리지 않는다(763)', r == [[True, True]] * 3 + [[]], r)
    newc('햇살하', sex='여', birth='1990-01-01', rel='며느리'); f_nw('햇살거', '세대주', sex='여', birth='1950-01-01'); f_nw('햇살너', '시동생', birth='1998-01-01'); r = [save()]; g = ev("({ h: S.hid, k: S.mid })"); EDIT(g['h'], g['k']); f_nw('햇살더', '시동생', birth='1999-01-01'); r += [save(), look("return P(o.k).links.filter(v => v.startsWith('n~')).length", g)]
    ok('시동생을 나눠 적어도 먼저 적은 분의 "배우자 아님"이 남는다(764)', r == [True, True, 2], r)
    E18 = ev("(d => `${d.getFullYear() - 18}-${String(d.getMonth() + 1).padStart(2, '0')}-01`)(new Date())"); r = []
    for t, ob, sb in (('가', '1990-01-01', ''), ('나', E18, E18)):
        newc('햇살러' + t, sex='여', birth=ob, rel='며느리'); f_nw('햇살머' + t, '세대주', sex='여', birth='1950-01-01'); f_nw('햇살버' + t, '남편', birth=sb); s = save(); g = ev("({ h: S.hid, k: S.mid })"); r.append([s, look("const b = famOf(o.h).find(p => p.name.startsWith('햇살버')); return [P(o.k).dept, b.dept, b.society]", g)])
    ok('배우자로 직접 적은 두 분은 생일이 비었거나 만 18세여도 장년부다(765)', r == [[True, ['장년부', '장년부', '']], [True, ['장년부', '장년부', '디모데']]], r)
    newc('햇살서', rel='사위'); f_nw('햇살어', '세대주'); f_nw('햇살저', '남편'); f_nw('햇살처', '딸'); s = save(); g = ev("({ h: S.hid, k: S.mid })"); r = [s, look("return ks(o.k).filter(x => /햇살[어저]/.test(x)).map(x => x.split('/')[1])", g)]
    ok('성별을 모르는 세대주 부부는 "배우자의 부모?"로 보인다(766)', r[0] and '배우자의 부모?' in r[1] and r[1].count('장인?') < 2, r)
    ev("DB.soc = null"); go_data(); page.uncheck('#soc-auto'); page.wait_for_function("() => DB.soc && DB.soc.on === false"); newc('햇살커', sex='남', birth='1968-01-01'); r = [save(), ev("[DB.soc.on, DB.soc.y === socNow() && DB.soc.y > 0]")]; ev("DB.soc = null"); go_data(); r.append(page.is_checked('#soc-auto'))
    ok('첫 카드 전에 끈 "해가 바뀌면 자동으로"는 카드를 저장해도 꺼진 채다(767)', r == [True, [False, True], True], r)
    Y = ev("socNow()"); newc('햇살터', sex='남', birth=f'{Y - 58}-01-01'); page.keyboard.press('Control+s'); r = [toast(f'전도회({Y}년 기준): 햇살터 샬롬')]; g = ev("({ h: S.hid, k: S.mid })"); L = "return [P(o.k).society, P(o.k).socBy]"
    EDIT(g['h'], g['k']); setv(own('birth'), f'{Y - 72}-01-01'); page.keyboard.press('Control+s'); r += [toast('햇살터 샬롬 → 바울'), look(L, g)]
    EDIT(g['h'], g['k']); setv(own('society'), '스데반'); save(); r.append(look(L, g)); EDIT(g['h'], g['k']); setv(own('birth'), f'{Y - 65}-01-01'); save(); r.append(look(L, g))
    EDIT(g['h'], g['k']); setv(own('society'), ''); setv(own('society'), '스데반'); save(); r.append(look(L, g))
    ok('생년을 바로잡으면 표를 따르던 전도회도 옮기고 알리며, 직접 고친 것은 두고, 표와 같은 이름을 다시 적으면 자동으로 돌아온다(768 · 769)', r == [True, True, ['바울', ''], ['스데반', 'hand'], ['스데반', 'hand'], ['스데반', '']], r)

    section('명단에서 바로 고치기 · 칸 한꺼번에 비우기 (2026-12-22 교역자)')
    g = fam20("""const h = nh(), a = mk(h, { name: '새벽가', rel: '세대주', sex: '남', birth: '1970-01-01', dept: '장년부', office: '집사' }), k = mk(h, { name: '새벽나', rel: '딸', sex: '여', birth: '2012-01-01', dept: '초등부', group: '5학년', office: '성도' }, 1), m = mk(h, { name: '새벽다', rel: '아들', sex: '남', birth: '2013-01-01', dept: '초등부', office: '성도' }, 2), h2 = nh(), t = mk(h2, { name: '새벽라', rel: '세대주', sex: '남', birth: '1995-01-01', dept: '청년부', office: '전도사' }); reindex(); return { a: a.id, k: k.id, m: m.id, t: t.id };""")
    CE = lambda id, c: f'#r-table tr[data-id="{id}"] td[data-c="{c}"]'
    def ros(q='새벽', dept=''):
        page.click('.tab[data-view="roster"]'); ev("setPreset('all')"); ev("S.r.f.dept = ''"); ev("renderRoster()"); page.fill('#r-filters [data-f="q"]', q); page.wait_for_timeout(150)
    ros(); BOX = "[...document.querySelectorAll('#r-table th, #r-table tbody tr, .page-head .btn:not(.r-undo), #r-foot')].map(e => { const b = e.getBoundingClientRect(); return [b.x, b.y, b.width, b.height].map(Math.round).join(); }).join('|')"
    b0 = ev(BOX); page.click('[data-act="r-edit"]'); b1 = ev(BOX); page.click(CE(g['k'], 'name')); b2 = ev(BOX)
    ok('수정을 켜고 칸을 열어도 명단의 자리와 크기가 그대로다', b0 == b1 == b2, [b0[:300], b1[:300], b2[:300]])
    page.fill('.ce', '새 벽 마'); page.keyboard.press('Enter'); r = [toast('새벽마 — 이름 칸을 저장했습니다'), look("return P(o.k).name", g), page.locator(CE(g['m'], 'name') + '.on').count()]; page.keyboard.press('Escape')
    page.click(CE(g['k'], 'dept')); page.select_option('.ce', '중고등부'); r += [toast('소속 칸을 저장했습니다'), look("return [P(o.k).dept, P(o.k).group]", g), page.locator(f'#r-table tr[data-id="{g["k"]}"]').count()]
    ok('이름 · 소속을 명단에서 고치면 바로 저장되고, Enter는 아래 줄로 가며 줄은 제자리에 있다', r == [True, '새벽마', 1, True, ['중고등부', ''], 1], r)
    r = []
    for c, v, t in (('name', '', '비울 수 없습니다'), ('birth', '2013-13-40', '날짜로 읽을 수 없습니다'), ('birth', str(ev('YEAR()') + 1) + '-01-01', '오늘보다 뒤입니다'), ('phone', '01000001234', '휴대폰 칸을 저장했습니다'), ('birth', '1212', '날짜로')):
        page.click(CE(g['m'], c)); page.fill('.ce', v); page.keyboard.press('Enter'); r.append(toast(t)); page.keyboard.press('Escape')
    r.append(look("return [P(o.m).name, P(o.m).birth, P(o.m).phone]", g)); page.click(CE(g['a'], 'dept')); page.select_option('.ce', '청년부'); r += [toast('청년부로 옮기지 않습니다'), look("return P(o.a).dept", g)]
    ok('명단에서도 카드와 같은 규칙으로 막거나 다듬는다(빈 이름 · 없는 날짜 · 혼인한 분의 청년부)', r == [True] * 5 + [['새벽다', '2013-01-01', '010-0000-1234'], True, '장년부'], r)
    page.click(CE(g['a'], 'name')); page.fill('.ce', '버릴이름'); page.keyboard.press('Escape'); page.click(CE(g['a'], 'phone')); ev("o => { IDX.person.get(o.a).phone = '010-0000-9999'; }", g); page.fill('.ce', '010-0000-1111'); page.keyboard.press('Tab'); r = [toast('다른 분이 방금 고쳤습니다'), look("return [P(o.a).name, P(o.a).phone]", g)]; page.keyboard.press('Escape')
    ok('Esc는 그만두기이고, 적는 사이 다른 분이 고친 칸은 덮어쓰지 않는다', r == [True, ['새벽가', '010-0000-9999']], r)
    page.click('#r-table th[data-k="office"]'); page.click('#pop-menu button:has-text("비우기")'); r = [ev("[...document.querySelectorAll('#modal .clr-list label')].map(l => [l.querySelector('b').textContent, l.querySelector('input').checked]).sort()")]
    modal('표시한 것 비우기'); r += [toast('2명의 직분 칸을 비웠습니다'), look("return [P(o.a).office, P(o.k).office, P(o.m).office, P(o.t).office]", g)]; page.click('#r-undo'); r += [toast('되돌렸습니다'), look("return [P(o.k).office, P(o.m).office]", g)]
    ok('직분 칸 제목을 눌러 한꺼번에 비운다 — 교육부의 직분만 미리 골라 두고 전도사는 남기며, 되돌릴 수 있다', r == [[['성도', True], ['전도사', False], ['집사', False]], True, ['집사', '', '', '전도사'], True, ['성도', '성도']], r)
    page.click('#r-table th[data-k="mok"]'); page.click('#pop-menu button:has-text("바꾸기")'); r = [ev("[S.r.picked.size, document.querySelector('#bk-key').value]")]; page.click('[data-act="r-unpick"]')
    page.click('[data-act="r-edit"]'); page.click(f'#r-table tr[data-id="{g["a"]}"] .lk'); r += [ev("[S.view, S.mid]") == ['card', g['a']]]
    ok('칸 제목에서 한 값으로 바꾸기로 이어지고, 수정을 끝내면 이름이 다시 카드로 간다', r == [[4, 'mok'], True], r)

    section('타교인 가족은 카드를 만들지 않는다 · 찾던 이름으로 새 카드 · 같은 분 창에서 관계 고르기 (2026-12-22 교역자)')
    newc('이슬가', sex='여', birth='1940-01-01'); f_nw('이슬나', '아들', sex='남', office='목사', note='타교인'); f_nw('이슬다', '딸', birth='1970-01-01'); page.keyboard.press('Control+s'); r = [toast('이슬나님은 타교인이라 교적 카드를 만들지 않고')]; g = ev("({ h: S.hid, k: S.mid })"); g['n'] = ev("DB.people.find(p => p.name === '이슬나').id")
    r += [look("return [P(o.n).status, P(o.n).dept, P(o.n).society || '', ks(o.k).includes('이슬나/아들')]", g)]
    page.click(f'.fam tr[data-mid="{g["n"]}"]'); r += [toast('타교인이라 교적 카드가 없습니다'), ev("S.mid") == g['k'], page.inner_text(f'.fam tr[data-mid="{g["n"]}"] .tag')]
    page.fill('#q', '이슬나'); page.wait_for_timeout(200); page.click('#list-body .li >> nth=0'); r += [ev("S.mid") == g['k']]; page.click('#seg-mode [data-mode="person"]'); page.wait_for_timeout(100); r += [page.locator('#list-body .li').count()]; page.click('#seg-mode [data-mode="house"]'); page.fill('#q', '')
    ok('기타에 "타교인"이라 적은 가족은 카드 · 목록에 없고 가족사항에만 보인다', r == [True, ['타교인', '', '', True], True, True, '타교인', True, 0], r)
    EDIT(g['h'], g['k']); setv(f'#pane-card [data-b="p|{ev("DB.people.find(p => p.name === '이슬다').id")}|note"]', '타교인'); r = [save(), ev("(p => [p.status, p.dept])(DB.people.find(p => p.name === '이슬다'))")]
    EDIT(g['h'], g['k']); setv(f'#pane-card [data-b="p|{g["n"]}|note"]', ''); r += [save(), look("return [P(o.n).status, P(o.n).dept]", g)]
    ok('이미 저장한 가족도 "타교인"을 적으면 카드에서 빠지고, 지우면 다시 교인 카드가 된다', r[:2] == [True, ['타교인', '']] and r[2] and r[3][0] == '재적', r)
    r = []
    for q in ('이슬라', '이슬마 집사', '이슬가', '010-0000'):
        page.fill('#q', q); page.wait_for_timeout(150); page.click('.list-foot [data-act="new-card"]'); page.wait_for_function('() => S.editing && S.draft.isNew'); r.append(page.input_value(own('name'))); drop_edit()
    page.fill('#q', ''); ok('찾는 사람이 없을 때 "+ 새 카드"를 누르면 찾던 이름이 적혀 있다(있는 이름 · 전화번호는 넣지 않는다)', r == ['이슬라', '이슬마', '', ''], r)
    g = fam20("const h = nh(), a = mk(h, { name: '이슬바', rel: '세대주', sex: '남', birth: '1980-01-01', dept: '장년부' }), b = mk(h, { name: '이슬사', rel: '배우자', sex: '여', birth: '1984-07-07', dept: '장년부' }, 1), h2 = nh(), c = mk(h2, { name: '이슬아', rel: '세대주', sex: '남', birth: '1993-06-21', dept: '청년부' }); reindex(); return { b: b.id, c: c.id, h: h.id, h2: h2.id };")
    newc('이슬자', sex='남', birth='1955-01-01'); f_nw('이슬사', ''); f_nw('이슬아', ''); wait_sm(); r = [ev("[...document.querySelectorAll('[data-smrel]')].map(s => [...s.options].slice(1, 4).map(o => o.textContent).join())")]
    page.select_option('[data-smrel] >> nth=0', '딸'); page.wait_for_function("() => document.querySelectorAll('[data-smrel]').length === 1 && document.querySelector('[data-sm=\"0\"] option[value^=\"link|\"]')"); page.select_option('[data-sm="0"]', 'link|' + g['b'])
    page.select_option('[data-smrel]', '아들'); page.wait_for_function("() => document.querySelector('#sm-go') && !document.querySelector('[data-smrel]')"); r.append(page.input_value('[data-sm="0"]') == 'link|' + g['b']); page.select_option('[data-sm="1"]', 'link|' + g['c']); page.click('#sm-go'); r += [toast('저장했습니다')]; g['k'] = ev("S.mid")
    r += [look("return [P(o.b).pa === o.k, P(o.b).hid === o.h, P(o.c).pa === o.k, P(o.c).hid === o.h2, famOf(P(o.k).hid).length]", g)]
    ok('관계를 비운 줄도 같은 분 창에서 관계를 고르면 잇기 · 옮겨 오기가 나오고, 고른 대로 이어진다', r == [['배우자,딸,어머니', '아들,아버지,형'], True, True, [True, True, True, True, 1]] or (r[1:] == [True, True, [True, True, True, True, 1]] and r[0][0].startswith('배우자,딸')), r)
    newc('이슬차', sex='여', birth='1990-01-01'); f_nw('이슬아', ''); wait_sm(); page.select_option('[data-smrel]', '남동생'); page.wait_for_function("() => document.querySelector('[data-sm=\"0\"] option[value^=\"link|\"]')"); page.select_option('[data-sm="0"]', 'link|' + g['c']); page.click('#sm-go'); r = [toast('저장했습니다')]; g['s'] = ev("S.mid"); r += [look("return [P(o.c).hid === o.h2, ks(o.s).filter(x => x.startsWith('이슬아')), ks(o.c).filter(x => x.startsWith('이슬차'))]", g)]
    ok('세대주의 형제자매도 부모 카드 없이 그 가정에 둔 채 잇는다', r == [True, [True, ['이슬아/남동생'], ['이슬차/누나']]], r)

    section('세대주 줄의 관계를 가족의 카드에서 고치기 (2026-12-22 교역자)')
    def hd(t, rel='부', sp=False): return fam20("const h = nh(), a = mk(h, { name: '노을가" + t + "', rel: '세대주', sex: '여', birth: '1981-05-21', dept: '장년부' }), b = mk(h, { name: '노을나" + t + "', rel: '" + rel + "', sex: '남', birth: '1972-12-24', dept: '장년부' }, 1), c = mk(h, { name: '노을다" + t + "', rel: '딸', sex: '여', birth: '2014-05-12', dept: '초등부' }, 2), e = " + ("mk(h, { name: '노을라" + t + "', rel: '배우자', sex: '남', birth: '1980-01-01', dept: '장년부' }, 3)" if sp else "c") + "; reindex(); return { h: h.id, a: a.id, b: b.id, c: c.id };")
    RL = lambda id: f'#pane-card [data-b="p|{id}|rel"]'
    g = hd('가'); EDIT(g['h'], g['b']); r = [page.input_value(RL(g['a'])), page.get_attribute(RL(g['a']), 'readonly')]; setv(RL(g['a']), '배우자'); r += [save(), look("return [P(o.a).rel, P(o.b).rel, P(o.c).rel, ks(o.b), ks(o.c).map(x => x.split('/')[1]).sort()]", g)]
    EDIT(g['h'], g['b']); r += [page.input_value(RL(g['a'])), page.input_value(RL(g['c']))]; r.append(save()); EDIT(g['h'], g['a']); r += [save(), look("return [P(o.a).rel, P(o.b).rel, P(o.c).rel]", g)]
    ok('남편이 세대주의 "부"로 잘못 적힌 집: 남편의 카드에서 세대주를 "배우자"로 고치면 부부와 자녀로 바로잡힌다', r == ['딸?', None, True, ['세대주', '배우자', '딸', ['노을가가/배우자', '노을다가/딸'], ['아버지', '어머니']], '배우자', '딸', True, True, ['세대주', '배우자', '딸']], r)
    g = hd('나'); EDIT(g['h'], g['b']); setv(RL(g['a']), '배우자'); setv(RL(g['c']), '딸'); r = [save(), look("return [P(o.b).rel, P(o.c).rel]", g)]
    g = hd('다', sp=True); EDIT(g['h'], g['b']); setv(RL(g['a']), '배우자'); page.keyboard.press('Control+s'); r += [toast('배우자로 이미 노을라다님이'), page.input_value(RL(g['a'])), look("return [P(o.a).rel, P(o.b).rel]", g)]; drop_edit()
    g = hd('라'); EDIT(g['h'], g['b']); setv(RL(g['a']), '어머니'); page.keyboard.press('Control+s'); r += [toast('열다섯 살이 안 되어')]; drop_edit(); EDIT(g['h'], g['b']); setv(RL(g['a']), '여동생'); r += [save(), look("return [P(o.a).rel, P(o.b).rel, ks(o.b).filter(x => x.startsWith('노을가'))]", g)]
    ok('자녀 줄을 함께 고쳐도 같고, 맞지 않으면 까닭을 알리고 적은 말을 그대로 둔다', r == [True, ['배우자', '딸'], True, '배우자', ['세대주', '부'], True, True, ['세대주', '형제', ['노을가라/여동생']]], r)
    g = hd('마'); EDIT(g['h'], g['c']); page.click(RL(g['a'])); r = [page.get_attribute(RL(g['a']), 'readonly') is not None, toast('아래 "세대주와의 관계" 칸에서')]; drop_edit()
    ok('고칠 수 없는 관계 칸을 누르면 어디서 고치는지 알린다', r == [True, True], r)

    section('분가한 형제자매 카드 잇기 (2026-12-22 교역자)')
    def sb(t, extra=''): return fam20("const one = (n, y, s, x) => { const h = nh(), p = mk(h, Object.assign({ name: n + '" + t + "', rel: '세대주', sex: s, birth: y + '-01-01', dept: '장년부' }, x)); return p.id; }; const a = one('안개가', 1970, '남'), b = one('안개나', 1973, '여'), c = one('안개다', 1976, '남'); const k = mk(IDX.house.get(IDX.person.get(b) ? IDX.person.get(b).hid : '') || DB.houses.find(h => h.id === DB.people.find(p => p.id === b).hid), { name: '안개라" + t + "', rel: '아들', sex: '남', birth: '2005-01-01', dept: '청년부' }, 1); let m = ''; " + extra + " reindex(); return { a, b, c, m, k: k.id, h: IDX.person.get(a).hid, hb: IDX.person.get(b).hid };")
    def tie(n):
        page.click('.kinblk [data-act="kin-join"]'); page.click('#pop-menu button:has-text("형제자매 카드 잇기")'); page.fill('#pk-q', n); page.click('#pk-list [data-pk] >> nth=0')
    g = sb('가'); f_open(g['h'], g['a']); tie('안개나가'); r = [toast('형제자매로 이었습니다')]; tie('안개다가'); r += [toast('형제자매로 이었습니다'), look("const f = id => ks(id).filter(x => x.startsWith('안개')); return [f(o.a), f(o.b), P(o.b).hid === o.hb, P(o.a).hid === o.h]", g), '안개나가' in page.inner_text('#kinsum')]
    ok('카드의 "형제자매 카드 잇기"로 분가한 형제자매를 잇는다 — 셋이면 서로 모두 형제자매이고 가정은 그대로다', r[:2] == [True, True] and r[2] == [['안개나가/여동생', '안개다가/남동생', '안개라가/조카'], ['안개가가/오빠', '안개다가/남동생', '안개라가/아들'], True, True] and r[3], r)
    tie('안개나가'); r = [toast('이미 안개가가님의 형제자매로')]; page.locator('.kinblk [data-act="kin-unsib"]').first.click(); r += [toast('연결을 끊었습니다'), page.locator('.kinblk [data-act="kin-unsib"]').count()]
    ok('이미 이은 분은 또 잇지 않고, 끊을 수 있다', r == [True, True, 1], r)
    P_ = "const hm = nh(); m = mk(hm, { name: '안개마', rel: '세대주', sex: '여', birth: '1945-01-01', dept: '장년부' }).id; DB.people.find(p => p.id === a).ma = m;"
    g = sb('나', P_); f_open(g['h'], g['a']); tie('안개나나'); page.wait_for_selector('#modal .modal-btns'); modal('부모 카드도 함께 잇기'); r = [toast('부모 카드 안개마도 함께'), look("return [P(o.b).ma === o.m, ks(o.b).filter(x => /안개(가나|마)/.test(x)), (P(o.a).links || []).length]", g)]
    tie('안개마'); r += [toast('윗대')]
    ok('한쪽에만 부모 카드가 있으면 물어보고 함께 이으며, 부모를 형제로 잇지는 않는다', r == [True, [True, ['안개가나/오빠', '안개마/어머니'], 0], True], r)
    newc('안개바', sex='남', birth='1998-01-01', rel='아들'); f_nw('안개다가', '형'); wait_sm(); page.select_option('[data-sm="0"]', index=1); page.click('#sm-go'); r = [toast('저장했습니다'), ev("(() => { " + KIN + " return ks(S.mid); })()")]
    ok('부모 카드가 없는 자녀의 카드에서도 가족 줄에 적은 형을 이을 수 있다', r[0] and '안개다가/형' in r[1], r)
    f_open(g['h'], g['a']); x1 = ev("document.querySelector('.kinblk').getBoundingClientRect().height"); page.click('[data-act="edit"]'); x2 = ev("document.querySelector('.kinblk').getBoundingClientRect().height"); drop_edit()
    ok('가족 관계 칸의 높이는 볼 때와 고칠 때가 같다', x1 == x2, [x1, x2])

    section('장년부 목장별 명단의 전도회 (2026-12-29 교역자)')
    r = ev("""(() => { closeModal(null); const go = s => { setSide(s, true); S.view = 'roster'; setPreset('mok'); render(); return [...document.querySelectorAll('#main thead th')].map(t => t.textContent.trim()).join(); }; const a = go('a'), i = S.r.cols.indexOf('society'), p = rosterRows().find(p => p.society), all = document.querySelector('#main').textContent.includes(p.society), e = go('e'); setSide('a', true); return [/직분[^,]*,전도회/.test(a), i, all, /전도회/.test(e)]; })()""")
    ok('장년부의 "목장별"에는 직분 옆에 전도회 칸이 나오고, 교육부에는 나오지 않는다', r == [True, 8, True, False], r)

    section('정리 ▾ → 보관을 한 번에 (2026-12-29 교역자)')
    g = fam20("const mk1 = n => mk(nh(), { name: n, rel: '세대주', sex: '남', birth: '1960-01-01', dept: '장년부' }); const a = mk1('곧보관'), b = mk1('곧취소'); reindex(); return { a: a.id, ah: a.hid, b: b.id, bh: b.hid };")
    ST = lambda i: ev("i => { const p = IDX.person.get(i); return [p.status, p.statusDate, p.statusNote]; }", i)
    f_open(g['ah'], g['a']); page.click('[data-act="card-menu"]'); page.locator('#pop-menu button', has_text='곧보관 — 보관').click(); page.fill('#so-date', '240301'); page.fill('#so-why', '오래 나오지 않음'); modal('보관')
    r = [toast('보관으로 옮겼습니다'), ST(g['a'])]; page.click('[data-act="card-menu"]'); r += [ev("[...document.querySelectorAll('#pop-menu button')].slice(0, 2).map(b => b.textContent)")]; page.click('#card-title')
    f_open(g['bh'], g['b']); page.click('[data-act="card-menu"]'); page.locator('#pop-menu button', has_text='곧취소 — 보관').click(); modal('취소'); r += [ST(g['b'])]
    ok('재적인 분을 제적을 거치지 않고 바로 보관한다: 날짜 · 까닭도 그 창에서 적고, 취소하면 그대로 재적이다', r == [True, ['보관', '2024-03-01', '오래 나오지 않음'], ['곧보관 — 복적(다시 재적으로)', '곧보관 — 제적 명단으로 되돌리기'], ['재적', '', '']], r)

    section('전도회 표를 직접 고친다 · 빈 칸만 채우기 (2026-12-29 교역자)')
    soc0 = ev("JSON.stringify(DB.soc)"); ev("DB.soc = { on: true, y: 2027, n: 0 }")
    g = fam20("const one = (n, y, s, x) => mk(nh(), Object.assign({ name: n, rel: '세대주', sex: s, birth: y + '-01-01', dept: '장년부' }, x)).id; const o = { a: one('표가', 1944, '여', { society: '마리아' }), b: one('표나', 1950, '여'), c: one('표다', 1951, '여', { socBy: 'hand' }), d: one('표라', 1930, '여') }; reindex(); return o;")
    SO = lambda: ev("o => ['a', 'b', 'c', 'd'].map(k => IDX.person.get(o[k]).society)", g); RW = lambda n: f'.soct tr:has(input[value="{n}"])'
    go_data(); page.select_option('#soc-year', '2027')
    r = [ev("[...document.querySelectorAll('.soct2 > div:last-child tbody tr')].slice(0, 2).map(t => [t.querySelector('[data-k=n]').value, t.querySelector('.yr span').textContent, t.querySelector('[data-k=y]').value, t.querySelector('.ag').textContent].join('|'))"), page.is_disabled('[data-act="d-soct-save"]')]
    page.click('[data-act="d-soc-fill"]'); r += [toast('채웠습니다'), SO()]
    ok('표에는 태어난 해가 보이고(사랑방 ~1944), "빈 칸만 채우기"는 빈 분만 채운다 — 이미 적힌 분 · 직접 비운 분은 그대로', r == [['사랑방|~|1944|83세부터', '마리아|1945 ~|1951|76~82세'], True, True, ['마리아', '마리아', '', '사랑방']], r)
    page.fill(RW('마리아') + ' [data-k="y"]', '1949'); r = [page.inner_text(RW('요게벳') + ' .yr span'), page.inner_text(RW('마리아') + ' .ag')]; page.click('[data-act="d-soc"]'); r += [toast('표를 먼저 저장')]
    page.fill(RW('마리아') + ' [data-k="n"]', '새마리아'); page.click('[data-act="d-soct-add"][data-s="여"]'); page.click('[data-act="d-soct-save"]'); r += [toast('이름이 빈 전도회')]; page.fill('.soct tr[data-i="13"] [data-k="n"]', '백합'); page.fill('.soct tr[data-i="13"] [data-k="y"]', '194'); page.click('[data-act="d-soct-save"]'); r += [toast('네 자리로')]; page.fill('.soct tr[data-i="13"] [data-k="y"]', '1944'); page.click('[data-act="d-soct-save"]'); r += [toast('두 번 있습니다')]; page.fill('.soct tr[data-i="13"] [data-k="y"]', '1935'); page.click('[data-act="d-soct-save"]')
    r += [toast('전도회 표를 저장했습니다'), SO(), ev("[...document.querySelectorAll('#pv-soc li')].map(l => l.textContent).filter(t => /표[가-라] /.test(t)).map(t => t.split('→').pop().trim().split(' ')[0]).sort().join()")]
    ok('표를 고치면 윗줄 · 아랫줄의 해가 따라 바뀌고, 잘못 적은 표는 저장하지 않으며, 저장해도 카드는 바뀔 분을 보고 나서 바꾼다', r == ['1950 ~', '78~82세', True, True, True, True, True, ['마리아', '마리아', '', '사랑방'], '백합,사랑방,요게벳,요게벳'], r)
    page.click('[data-act="d-soc-go"]'); r = [toast('명의 전도회를'), SO(), ev("JSON.stringify(socSet(clone(metaDoc().soc)).t) === JSON.stringify(DB.soc.t) && DB.soc.t.length === 14 && JSON.stringify(fixDB(clone(DB)).soc) === JSON.stringify(DB.soc)"), ev("(() => { const p = { sex: '여', birth: '1945-01-01', rel: '', note: '' }; return [socByAge(p, 2027, [p]).name, socByAge(p, 2028, [p]).name, socKnown().has('마리아')]; })()")]
    page.click('[data-act="d-soct-first"]'); modal('처음 표로'); r += [toast('전도회 표를 저장했습니다'), ev("[!DB.soc.t, DB.soc.old, DB.soc.y]")]
    ok('고친 표는 서버 · 백업에 남고, 해가 바뀌면 경계가 한 해 옮겨지며, 처음 표로 돌릴 수 있다. 표에서 뺀 이름도 표를 따르던 이름으로 기억한다', r == [True, ['사랑방', '요게벳', '', '백합'], True, ['새마리아', '사랑방', True], True, [True, ['백합', '새마리아'], 2027]], r)
    ev("([j, ids]) => { DB.soc = JSON.parse(j); const hs = new Set(ids.map(i => IDX.person.get(i).hid)); DB.people = DB.people.filter(p => !hs.has(p.hid)); DB.houses = DB.houses.filter(h => !hs.has(h.id)); reindex(); return commit(); }", [soc0, list(g.values())])

    section('교적 상태: 전출 (2026-12-29 교역자)')
    g = fam20("const p = mk(nh(), { name: '전출가', rel: '세대주', sex: '남', birth: '1970-01-01', dept: '장년부' }); reindex(); return { p: p.id, h: p.hid };")
    f_open(g['h'], g['p']); page.click('[data-act="edit"]'); r = [ev("[...document.querySelectorAll('.kmng select[data-b$=\"|status\"] option')].map(o => o.value).join()")]; page.select_option(own('status'), '전출'); setv(own('statusDate'), ev("today()")); setv(own('statusNote'), '지방으로 이사'); r += [save(), ev("i => { const p = IDX.person.get(i); return [p.status, p.statusDate === today(), p.statusNote]; }", g['p'])]
    r += [ev("i => { setSide('a', true); S.view = 'roster'; setPreset('gone'); render(); const a = rosterRows().some(p => p.id === i); setPreset('all'); const b = rosterRows().some(p => p.id === i), n = statsData().gone.find(x => x[0] === '전출')[1]; return [a, b, n]; }", g['p'])]
    f_open(g['h'], g['p']); page.click('[data-act="card-menu"]'); page.locator('#pop-menu button', has_text='전출가 — 복적').click(); r += ['전출한 날과' in page.inner_text('#modal')]; modal('복적'); r += [toast('복적했습니다'), ev("i => { const p = IDX.person.get(i); return [p.status, /복적 .*전출 .*지방으로 이사/.test(p.note)]; }", g['p'])]
    ok('전출을 고르고 날 · 사유를 적으면 재적에서 빠져 "이명·전출·소천" 명단과 현황의 떠난 분에 들어가고, 복적하면 전출 기록이 기타에 남는다', r == ['재적,이명,전출,소천,제적,보관,비교인,타교인', True, ['전출', True, '지방으로 이사'], [True, False, 1], True, True, ['재적', True]], r)

    g = fam20("const h = nh(), p = mk(h, { name: '줄전출가', rel: '세대주', sex: '남', birth: '1970-01-01', dept: '장년부' }), a = mk(h, { name: '줄전출나', rel: '배우자', sex: '여', birth: '1972-01-01', status: '타교인', statusNote: '가상교회' }, 1), b = mk(h, { name: '줄전출다', rel: '아들', sex: '남', birth: '1999-01-01', status: '비교인' }, 2); reindex(); return { h: h.id, p: p.id, a: a.id, b: b.id };")
    f_open(g['h'], g['p']); page.click('[data-act="edit"]'); r = []
    for k2, w in (('a', '전출로'), ('b', '이명으로')):
        page.click(f'.stb[data-mid="{g[k2]}"]'); r += [ev("[...document.querySelectorAll('#pop-menu button')].map(b => b.textContent).join()")]; page.locator('#pop-menu button', has_text=w).click()
    r += [ev("[...document.querySelectorAll('.stb')].map(b => b.textContent).join()"), save(), ev("o => ['a', 'b'].map(k => IDX.person.get(o[k])).map(p => p.status + '|' + p.statusNote)", g), ev("[...document.querySelectorAll('.fam .tag')].map(t => t.textContent).join()")]
    ok('가족사항 줄 끝의 상태 메뉴에도 이명 · 전출이 있고, 골라 저장하면 그대로 남는다(적어 둔 교회는 사유에 남음)', r == ['재적으로,비교인으로,이명으로,전출로,소천으로,이 줄 지우기', '재적으로,타교인으로,이명으로,전출로,소천으로,이 줄 지우기', '전출,이명', True, ['전출|가상교회', '이명|'], '전출,이명'], r)

    section('예전 엑셀의 그룹직책: 전출 · 소천을 교적 상태로 (2026-12-29 교역자)')
    ok('그룹직책 읽기: 전출 · 소천 · 별세 · 이명 · 제적과 뒤에 붙은 글만 알아듣고, 전출입 담당 같은 말은 직책으로 둔다', ev("['전출', '소천', '별세(2020.3)', '전출 (부산)', '이명', '전출입담당', '구역장', '', '제적/연락 안 됨'].map(v => { const r = roleSt(v); return r ? r.s + '|' + r.why : ''; }).join(';')") == '전출|;소천|;소천|2020.3;전출|부산;이명|;;;;제적|연락 안 됨')
    g = fam20("const o = {}, one = (k, n, y, s, x) => { const h = nh(); h.address = '가상시 직책로 ' + y; return o[k] = mk(h, Object.assign({ name: n, rel: '세대주', sex: s, birth: y + '-02-20', dept: '장년부' }, x)).id; }; one('a', '직책가', 1956, '남'); const w = mk(IDX.house.get(DB.people.find(p => p.id === o.a).hid) || DB.houses.find(h => h.id === DB.people.find(p => p.id === o.a).hid), { name: '직책짝', rel: '배우자', sex: '여', birth: '1958-01-01', dept: '장년부' }, 1); one('b', '직책나', 1940, '여'); one('c', '직책다', 1960, '남', { parish: '1목장', group: '1셀' }); one('d', '직책라', 1961, '남', { status: '이명', statusDate: '2020-01-01' }); reindex(); return o;")
    OH = ['그룹', '그룹직책', '이름', '성별', '생년', '월', '일', '양/음', '나이', '교회직분', '신앙세대주', '세대주와의관계', '전화번호', '이메일', '핸드폰', '지번 주소']
    RL = lambda name, y, sex, role: [{'그룹': '3구역', '그룹직책': role, '이름': name, '성별': sex, '생년': str(y), '월': '2', '일': '20', '신앙세대주': name, '세대주와의관계': '본인', '지번 주소': f'가상시 직책로 {y}'}.get(h, '') for h in OH]
    ST5 = lambda: ev("o => ['a', 'b', 'c', 'd'].map(k => IDX.person.get(o[k])).map(p => p.status + (p.statusNote ? '|' + p.statusNote : '')).join()", g)
    def rl(rows):
        go_data(); page.click('.di[data-k="xls"] details summary') if not ev("document.querySelector('.di[data-k=xls] details').open") else None
        page.check('#d-xls-lite'); page.fill('#d-paste', ''); page.fill('#d-paste', '\n'.join('\t'.join(r) for r in [OH] + rows)); page.wait_for_selector('#pv-xls [data-go]')
    RS = [RL('직책가', 1956, '남', '전출(지방)'), RL('직책나', 1940, '여', '소천'), RL('직책다', 1960, '남', '전출'), RL('직책라', 1961, '남', '소천'), RL('직책마', 1970, '남', '전출'), RL('직책바', 1971, '남', '구역장')]
    rl(RS); n0 = ev('DB.people.length'); r = [ev("[...document.querySelectorAll('.pv-st li')].map(l => l.querySelector('b').textContent + l.querySelector('input').checked).join()"), '지금 목장(반)이 적혀 있음' in page.inner_text('.pv-st')]
    page.click('.pv-st [data-stgo]'); r += [toast('2명의 교적 상태를 바꿨습니다'), ST5(), ev('DB.people.length') == n0, '직책가' in page.inner_text('#pv-xls') and '세대주 바꾸기' in page.inner_text('#pv-xls'), ev("UNDO[UNDO.length - 1].label")]
    ok('미리 보기에 바뀔 분이 나오고(지금 목장이 적힌 분은 꺼 둠) "상태만 바꾸기"는 상태만 바꾼다 — 재적이 아닌 분은 그대로, 새 사람은 넣지 않고, 세대주였던 분을 알려 준다', r == ['직책가true,직책나true,직책다false', True, True, '전출|지방,소천,재적,이명', True, True, '상태 바꾸기 2명'], r)
    rl(RS); r = [page.locator('.pv-st li').count()]; page.check('.pv-st [data-stp]'); page.click('#pv-xls [data-go]'); r += [toast('가져왔습니다'), ST5(), ev("['직책마', '직책바'].map(n => DB.people.filter(p => p.name === n).map(p => p.status).join()).join('/')"), ev("DB.people.some(p => /직책[가-바]/.test(p.name) && /전출|소천/.test(p.service))")]
    ok('켜고 "가져오기"를 누르면 함께 바뀌고, 새로 넣는 분은 처음부터 그 상태로 들어간다', r == [1, True, '전출|지방,소천,전출,이명', '전출/재적', False], r)
    ev("() => { const hs = new Set(DB.people.filter(p => /^직책[가-바짝]$/.test(p.name)).map(p => p.hid)); DB.people = DB.people.filter(p => !hs.has(p.hid)); DB.houses = DB.houses.filter(h => !hs.has(h.id)); UNDO.length = 0; reindex(); return commit(); }"); go_data(); page.uncheck('#d-xls-lite')

    section('자녀 카드 잇기 (2026-12-26 교역자)')
    g = fam20("const one = (n, y, s, x) => { const h = nh(); return mk(h, Object.assign({ name: n, rel: '세대주', sex: s, birth: y + '-01-01', dept: '장년부' }, x)); }; const a = one('무지개부', 1950, '남'), w = mk(IDX.house.get(a.hid) || DB.houses.find(h => h.id === a.hid), { name: '무지개모', rel: '배우자', sex: '여', birth: '1953-01-01', dept: '장년부' }, 1), c = one('무지개녀', 1980, '여'), d = one('무지개남', 1983, '남'), y = one('무지개벗', 1960, '남'), z = one('무지개칸', 1950, ''); reindex(); return { a: a.id, w: w.id, c: c.id, d: d.id, y: y.id, z: z.id, h: a.hid };")
    def kid(n):
        page.click('.kinblk [data-act="kin-join"]'); page.click('#pop-menu button:has-text("자녀 카드 잇기")'); page.fill('#pk-q', n); page.click('#pk-list [data-pk] >> nth=0')
    PM = lambda k: ev("i => { const p = IDX.person.get(i); return [p.pa, p.ma]; }", g[k])
    f_open(g['h'], g['a']); page.click('.kinblk [data-act="kin-join"]'); r = [ev("[...document.querySelectorAll('#pop-menu button')].map(b => b.textContent)")]; page.click('#card-title'); kid('무지개녀'); page.wait_for_selector('#modal .modal-btns'); modal('무지개모님도 함께 잇기'); r += [toast('자녀로 이었습니다'), PM('c') == [g['a'], g['w']], ev("o => IDX.person.get(o.c).hid !== o.h", g), '무지개녀' in page.inner_text('.card')]
    ok('카드 잇기 ▾ → "자녀 카드 잇기": 고른 분에게 이 카드가 아버지로, 배우자는 물어보고 어머니로 이어진다. 가정은 그대로이고 부모 카드에 자녀가 보인다', r == [['아버지 카드 잇기', '어머니 카드 잇기', '형제자매 카드 잇기', '자녀 카드 잇기'], True, True, True, True], r)
    kid('무지개남'); page.wait_for_selector('#modal .modal-btns'); modal('무지개부님만 잇기'); r = [toast('무지개남님을 무지개부님의 자녀로'), PM('d') == [g['a'], '']]; kid('무지개남'); r += [toast('이미 무지개부님의 자녀')]; kid('무지개벗'); r += [toast('열다섯 살이 안 되어'), PM('y')]
    ok('한 분만 이을 수도 있다. 이미 이은 분 · 나이가 맞지 않는 분은 잇지 않고 알린다', r == [True, True, True, True, ['', '']], r)
    f_open(ev("i => IDX.person.get(i).hid", g['c']), g['c']); kid('무지개부'); r = [toast('나이 차이')]; f_open(ev("i => IDX.person.get(i).hid", g['z']), g['z']); page.click('.kinblk [data-act="kin-join"]'); page.click('#pop-menu button:has-text("자녀 카드 잇기")'); r += [toast('성별을 먼저')]
    ev("i => { IDX.person.get(i).sex = '남'; reindex(); renderCard(); }", g['z']); kid('무지개녀'); page.wait_for_selector('#modal .modal-btns'); r += ['무지개부' in page.inner_text('#modal')]; modal('취소'); r += [PM('c') == [g['a'], g['w']]]
    ok('부모를 자녀로 잇지 않고, 성별이 비었으면 먼저 적게 하며, 다른 아버지가 이어져 있으면 묻고 나서만 바꾼다', r == [True, True, True, True], r)

    section('명부 — 세례교인 · 유아세례교인 · 학습 (2026-12-22 교역자)')
    LC = lambda no, c: f'#lg-t tr[data-no="{no}"] td[data-c="{c}"]'
    def lw(no, c, v): page.click(LC(no, c)); page.fill('.ce', v); page.keyboard.press('Enter'); page.keyboard.press('Escape')
    (page.click('#more'), page.click('.tab[data-view="reg"]')); r = []
    for k in 'bil': page.click(f'[data-act="lg-tab"][data-k="{k}"]'); r.append(ev("[document.querySelectorAll('#lg-pg button').length, document.querySelector('#lg-pg button:last-child').textContent, document.querySelectorAll('#lg-t tbody tr').length, [...document.querySelectorAll('#lg-t th')].map(t => t.textContent).join()]"))
    page.click('#lg-pg button:last-child'); r.append(ev("[...document.querySelectorAll('#lg-t tbody tr')].map(t => t.dataset.no).join()")); page.click('#lg-pg button:first-child'); r.append(page.locator('[data-act="lg-photo"]').count())
    ok('번호가 미리 들어 있고 백 개씩 나누어 보인다: 세례 1~1471 · 유아세례 1~314 · 학습 1~1207, 종이와 같은 칸. 사진 보며 적기는 없다', r == [[15, '1401~1471', 100, '번호,이름,성별,나이(세례 때),생년월일,학습일,세례일,입교일,주례자,비고'], [4, '301~314', 100, '번호,이름,성별,나이(세례 때),생년월일,아버지 이름,어머니 이름,아버지 교적,어머니 교적,유아세례일,주례자,비고'], [13, '1201~1207', 100, '번호,이름,성별,나이(학습 때),생일,학습받은 날,주례자,비고'], '1201,1202,1203,1204,1205,1206,1207', 0], r)
    page.click('[data-act="lg-tab"][data-k="b"]'); B0 = ev("JSON.stringify([...document.querySelectorAll('#lg-t th')].map(t => t.getBoundingClientRect().x | 0))"); page.click('[data-act="lg-next"]'); page.keyboard.type('새싹가'); page.keyboard.press('Tab'); page.keyboard.type('ㅇ'); page.keyboard.press('Tab'); page.keyboard.type('19400510'); page.keyboard.press('Tab'); page.keyboard.press('Tab'); page.keyboard.type('1958.4.6'); page.click(LC(1, 'note')); page.keyboard.type('세례'); page.keyboard.press('Tab')
    r = [ev("JSON.stringify(DB.reg.b['1'])"), page.inner_text(LC(1, 'age')), page.locator(LC(2, 'name') + '.on').count(), B0 == ev("JSON.stringify([...document.querySelectorAll('#lg-t th')].map(t => t.getBoundingClientRect().x | 0))")]; page.keyboard.press('Escape')
    ok('"이어 적기"로 첫 빈 번호부터 Tab으로 적으면 바로 저장되고, 나이는 세례받은 날 기준으로 셈하며, 같은 줄의 다른 칸을 눌러도 이어진다', json.loads(r[0]) == {'name': '새싹가', 'sex': '여', 'birth': '1940-05-10', 'bdate': '1958-04-06', 'note': '세례'} and r[1:] == ['17', 1, True], r)
    page.click(LC(1, 'age')); r = [toast('나이는 생년월일과 세례받은 날로 셈합니다')]; lw(2, 'name', '새싹나'); lw(2, 'age', '23'); lw(2, 'bdate', '1961년 부활절'); r += [toast('날짜로 읽을 수 없어'), page.inner_text(LC(2, 'age')), page.inner_text(LC(2, 'bdate'))]
    page.click('[data-act="lg-tab"][data-k="i"]'); lw(3, 'birth', '20200110'); lw(3, 'bdate', '20200820'); r += [page.inner_text(LC(3, 'age'))]
    ok('날짜가 다 있지 않으면 적은 나이를 두고, 읽을 수 없는 날짜도 적은 그대로 둔다. 돌 전 유아세례는 개월 수로', r == [True, True, '23', '1961년 부활절', '7개월'], r)
    PASTE = "([s, t]) => { const e = document.querySelector(s), d = new DataTransfer(); d.setData('text/plain', t); e.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }"
    page.click('[data-act="lg-tab"][data-k="l"]'); page.click(LC(1, 'name')); ev(PASTE, ['.ce', '번호\t이름\t성별\t나이\t생일\t직분\t학습받은날\n1200\t새싹다\t남\t\t1950-03-01\t\t1970-03-02\n1201\t새싹라\t여\t30\t\t성도\t\n']); r = [toast('2개 번호에 붙여 넣었습니다'), ev("[DB.reg.l['1200'], DB.reg.l['1201'], DB.reg.l['1'] || null]"), page.click('#lg-pg button:nth-child(12)') or page.inner_text(LC(1200, 'age'))]
    page.click(LC(1200, 'name')); ev(PASTE, ['.ce', '새싹마\t남\n새싹바\t남']); page.wait_for_function("() => document.querySelector('#modal h2') && document.querySelector('#modal h2').textContent.includes('이미 적힌')"); modal('바꾸며 붙여 넣기'); r += [toast('2개 번호에'), ev("[DB.reg.l['1200'].name, DB.reg.l['1201'].sex]")]; page.click('#lg-undo'); r += [toast('되돌렸습니다'), ev("[DB.reg.l['1200'].name, DB.reg.l['1201'].sex]")]
    ok('표를 붙여 넣는다: 번호가 있으면 그 번호의 줄에, 이미 적힌 칸은 묻고, 되돌릴 수 있다', r == [True, [{'name': '새싹다', 'sex': '남', 'birth': '1950-03-01', 'ldate': '1970-03-02'}, {'name': '새싹라', 'sex': '여', 'age': '30'}, None], '20', True, ['새싹마', '남'], True, ['새싹다', '여']], r)
    page.fill('#lg-q', '새싹라'); r = [ev("[...document.querySelectorAll('#lg-t tbody tr')].map(t => t.dataset.no)")]; page.fill('#lg-q', '77'); r += [ev("[...document.querySelectorAll('#lg-t tbody tr')].map(t => t.dataset.no)")]; page.fill('#lg-q', ''); page.click('[data-act="lg-add"]'); r += [ev("document.querySelector('td.on').parentElement.dataset.no")]; page.keyboard.press('Escape')
    r += [ev("(() => { const d = document.createElement('div'); d.innerHTML = lgPrintHTML(); return [d.querySelector('.pt').textContent, d.querySelectorAll('tbody tr').length]; })()"), ev("(() => { const f = fixDB(clone(DB)); return JSON.stringify(f.reg) === JSON.stringify(regSet(DB.reg)) && regCount(f.reg); })()")]
    ok('이름 · 번호로 찾고, 번호를 더하고, 적은 줄만 인쇄하며, 백업에 들어간다', r == [['1201'], ['77'], '1208', ['학습 명부', 2], 5], r)
    ev("DB.reg = regSet(null); LocalStore.push(); LGS.undo = []"); page.click('[data-act="lg-tab"][data-k="b"]'); page.click('#lg-pg button:first-child'); page.click(LC(100, 'name')); page.keyboard.press('Enter'); r = [ev("document.querySelector('td.on').parentElement.dataset.no"), page.inner_text('#lg-pg .on')]; page.keyboard.press('Shift+Enter'); r += [ev("document.querySelector('td.on').parentElement.dataset.no")]; page.keyboard.press('Escape')
    ok('백 개의 끝에서 Enter를 누르면 다음 백 개로 이어진다', r == ['101', '101~200', '100'], r)

    section('명부와 교적 맞추기 · 동명이인 (2026-12-22 교역자)')
    g = fam20("""const one = (n, x) => mk(nh(), Object.assign({ name: n, rel: '세대주', dept: '장년부' }, x)).id;
      const o = { a: one('이끼가', { birth: '1940-05-10' }), b: one('이끼나', { sex: '남', birth: '1950-01-02', faith: '학습(1970)' }), c: one('이끼다', { sex: '여', birth: '1960-03-03', faith: '세례(1980)' }), d1: one('이끼라', { sex: '남', birth: '1945-01-01' }), d2: one('이끼라', { sex: '남', birth: '1975-01-01' }), e: one('이끼마', { sex: '여', birth: '1955' }) }; reindex(); lgSnap(); return o;""")
    RB = lambda no: ev(f"(() => {{ const r = Object.assign({{}}, DB.reg.b['{no}']); Object.keys(r).forEach(k => {{ if (!r[k]) delete r[k]; }}); return r; }})()")
    (page.click('#more'), page.click('.tab[data-view="reg"]')); lw(1, 'name', '이끼가'); lw(1, 'sex', '여'); lw(1, 'birth', '19400510'); lw(1, 'bdate', '19580406'); r = [toast('1번 이끼가님을 교적 카드와 이었습니다'), look("return [P(o.a).sex, P(o.a).faith]", g), RB(1)['pid'] == g['a'], page.locator('#lg-t tr[data-no="1"] .mk.ok').count()]
    ok('이름과 생년월일이 같은 카드가 있으면 줄을 떠날 때 저절로 이어, 카드의 빈 성별 · 신급을 채운다', r == [True, ['여', '세례(1958)'], True, 1], r)
    lw(1, 'bdate', '19590329'); lw(1, 'birth', '19400511'); page.wait_for_timeout(1300); r = [look("return [P(o.a).birth, P(o.a).faith]", g)]; page.click('#lg-undo'); page.wait_for_timeout(300); r += [look("return [P(o.a).birth, P(o.a).faith]", g) + [RB(1)['birth']]]; page.click('#lg-undo'); page.wait_for_timeout(300); r += [RB(1)['bdate']]
    ev("(id => { const p = IDX.person.get(id); p.birth = '1940-05-12'; p.sex = '남'; return commit(); })('" + g['a'] + "')"); r += [[RB(1)['birth'], RB(1)['sex']]]
    ok('이은 뒤에는 명부에서 고치면 카드가, 카드에서 고치면 명부가 따라 바뀐다', r == [['1940-05-11', '세례(1959)'], ['1940-05-10', '세례(1958)', '1940-05-10'], '1958-04-06', ['1940-05-12', '남']], r)
    page.click(LC(2, 'name')); ev(PASTE, ['.ce', '번호\t이름\t성별\t나이\t생년월일\t직분\t학습받은날\t세례받은날\n2\t이끼나\t\t\t1950-01-02\t\t\t1971-04-01\n3\t이끼다\t여\t\t1960-03-03\t\t\t1985-04-01\n4\t이끼라\t남\t\t1945-02-01\t\t\t1960-04-01\n5\t이끼라\t남\t\t1999-02-01\t\t\t2015-04-01\n6\t이끼마\t여\t\t\t\t\t1980-04-01\n7\t이끼바\t여\t\t1970-01-01\n']); toast('개 번호에 붙여 넣었습니다'); page.wait_for_timeout(700)
    r = [page.inner_text('#lg-sync'), ev("[2,3,4,5,6,7].map(n => { const i = document.querySelector(`#lg-t tr[data-no=\"${n}\"] td.no .mk`); return i ? i.className.replace('mk ', '') : ''; }).join()")]
    page.click('#lg-sync'); page.wait_for_selector('#modal [data-ld]'); page.select_option('[data-ld="0"]', g['d1']); page.select_option('[data-ld="1"]', 'no'); page.select_option('[data-ld="2"]', g['e']); page.select_option('[data-lf="0"]', 'a'); modal('맞추기'); page.wait_for_function("() => document.querySelector('#modal [data-lf]') && !document.querySelector('#modal [data-ld]')"); r += [page.inner_text('#modal')]; page.select_option('[data-lf="0"]', 'b'); modal('맞추기'); page.wait_for_function("() => document.querySelector('#modal').hidden"); page.wait_for_timeout(300)
    r += [look("return [P(o.b).faith, P(o.c).faith, P(o.d1).faith, P(o.d1).birth, P(o.d2).faith, P(o.e).faith]", g), [RB(2).get('sex'), RB(4).get('birth'), RB(6).get('birth'), 'pid' in RB(5), 'pid' in RB(7)], page.inner_text('#lg-sync')]
    ok('"교적과 맞추기": 빈 칸 채우기 · 이름만 같으면 동명이인 고르기 · 다르게 적힌 칸은 어느 쪽이 맞는지 고르기', r[0] == '교적과 맞추기 4' and r[1] == 'ok,d,q,q,q,' and '이끼라' in r[2] and r[3:] == [['세례(1971)', '세례(1985)', '세례(1960)', '1945-01-01', '', '세례(1980)'], ['남', '1945-01-01', '1955', False, False], '교적과 맞추기'], r)
    page.click('#lg-t tr[data-no="4"] td.no'); page.click('#pop-menu button:has-text("이음 끊기")'); r = [toast('이음을 끊었습니다'), 'pid' in RB(4)]; page.click('#lg-t tr[data-no="3"] td.no'); page.click('#pop-menu button:has-text("교적 카드 열기")'); page.wait_for_function("() => S.view === 'card'"); r += [ev("S.mid") == g['c'], ev("JSON.stringify(regSet(DB.reg)) === JSON.stringify(fixDB(clone(DB)).reg)")]
    ok('번호를 누르면 그분의 카드를 열거나 이음을 끊는다', r == [True, False, True, True], r)
    ev("DB.reg = regSet(null); LocalStore.push()")

    g = fam20("const o = {}; ['가', '나'].forEach((n, i) => { o['p' + i] = mk(nh(), { name: '쑥연' + n, rel: '세대주', sex: '남', birth: `2001-11-1${i}`, dept: '청년부' }).id; }); reindex(); lgSnap(); DB.reg = regSet(null); LGS.undo = []; S.view = 'reg'; LGS.k = 'l'; LGS.pg.l = 0; render(); return o;")
    page.click(LC(1, 'name')); ev(PASTE, ['.ce', '쑥연가\t남\t\t2001-11-10\t2026-05-03']); page.wait_for_timeout(1200); r = [look("return P(o.p0).faith", g), page.locator('#lg-t tr[data-no="1"] .mk.ok').count()]; page.click('#lg-undo'); page.wait_for_timeout(300); r += [look("return P(o.p0).faith", g), ev("lgRow('l', 1).name || ''")]
    ev("DB.reg = regSet({ l: { 2: { name: '쑥연나', birth: '2001-11-11', ldate: '2026-05-03' } } }); LGS.undo = []; drawLg()"); r += [page.locator('#lg-t tr[data-no="2"] .mk.w').count()]; page.click('#lg-t tr[data-no="2"] td.no'); page.click('#pop-menu button:has-text("빈 칸 채우기")'); page.wait_for_timeout(300); r += [look("return P(o.p1).faith", g), page.locator('#lg-t tr[data-no="2"] .mk.ok').count()]
    ok('붙여 넣은 줄도 저절로 교적의 신급까지 맞추고, 되돌리기 한 번에 함께 돌아온다. 아직 채우지 않은 줄은 표시가 다르고 번호를 눌러 채운다', r == ['학습(2026)', 1, '', '', 1, '학습(2026)', 1], r)
    ev("DB.reg = regSet(null); LGS.undo = []; LGS.k = 'b'; DB.people = DB.people.filter(p => !p.name.startsWith('쑥연')); reindex(); LocalStore.push(); render()")
    section('목장편성표(엑셀)로 목장 · 셀 채우기 (2026-12-22 교역자)')
    g = fam20("""const one = (n, x) => { const h = nh(), p = mk(h, Object.assign({ name: n, rel: '세대주', sex: '남', birth: '1970-01-01', dept: '장년부' }, x)); return p.id; };
      const o = { h: one('파도가', { office: '시무장로' }), s: one('파도나', { office: '서리집사' }), l: one('파도다'), m: one('파도라', { parish: '3목장', group: '3-2' }), x1: one('파도마', { office: '시무권사', sex: '여' }), x2: one('파도마', { office: '서리집사' }), y1: one('파도바', { birth: '1961-01-01' }), y2: one('파도바', { birth: '1975-01-01' }), z1: one('파도사'), z2: one('파도사', { birth: '1980-01-01' }), e: one('파도아', { dept: '초등부', birth: '2015-01-01' }), g: one('파도자', { status: '이명' }), r: one('파도차', { parish: '7목장', group: '7-7' }), t: one('파도카') }; reindex(); return o;""")
    MKX = """async two => { const X = await loadXLSX(), D = (m, d) => new Date(2026, m - 1, d), mkS = (rows, mg) => { const ws = X.utils.aoa_to_sheet(rows, { cellDates: true }); ws['!merges'] = mg; return ws; };
      const wb = X.utils.book_new(), A = [['목장', '', '', '', '셀 원'], ['목장장', '총무', '셀', '셀 리더', ''], ['1목장', '파도나 집사', D(1, 1), '파도다', '파도라 파도마 권사, 없는이름'], ['파도가 장로', '', '1-2', '', '파도바(75) 파도사'], ['', '', D(1, 3), '', '파도아 파도자 파도카'], ['2목장', '', '2-1', '', '파도카'], ['', '', '2-2', '', '???']];
      const M = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 3 } }, { s: { r: 0, c: 4 }, e: { r: 1, c: 4 } }, { s: { r: 3, c: 0 }, e: { r: 4, c: 0 } }, { s: { r: 2, c: 1 }, e: { r: 4, c: 1 } }]; X.utils.book_append_sheet(wb, mkS(A, M), '2027'); if (two) X.utils.book_append_sheet(wb, mkS([['목장장', '총무', '셀', '셀 리더', '셀 원'], ['1목장', '', '1-1', '파도가', '']], []), '2026');
      const b = X.write(wb, { bookType: 'xlsx', type: 'base64' }); return b; }"""
    def mok(two=False):
        go_data(); page.set_input_files('#d-mok', {'name': '가상 편성표.xlsx', 'mimeType': 'application/octet-stream', 'buffer': __import__('base64').b64decode(ev(MKX, two))}); page.wait_for_selector('#pv-mok [data-act="mk-go"]'); ev("document.querySelectorAll('[data-mkm]').forEach(c => { c.checked = false; })")
    mok(); txt = page.inner_text('#pv-mok'); r = ['2개 목장 · 5개 셀' in txt, ev("MK.res.rows.map(r => r.p.name + ':' + r.to.join('/')).sort()"), ev("MK.res.pick.map(x => x.name + ':' + x.cell + ':' + x.c.length)"), ev("MK.res.none.map(x => x.name).sort()"), ev("MK.res.make.map(x => x.name)") == ['없는이름'] and all(t in txt for t in ('새 카드 만들기', '재적이 아님(이명)', '교육부 소속(초등부)', '???', '3목장 2셀 → 1목장 1셀'))]
    ok('편성표를 읽어 바뀔 분을 보여 준다: 합친 칸 · 날짜로 바뀐 1-1 · 직분과 태어난 해로 동명 가리기 · 못 찾은 이름', r == [True, ['파도가:1목장/', '파도나:1목장/', '파도다:1목장/1셀', '파도라:1목장/1셀', '파도마:1목장/1셀', '파도바:1목장/2셀'], ['파도사:1-2:2', '파도카:1-3:1', '파도카:2-1:1'], ['파도아', '파도자'], True], r)
    page.select_option('[data-mk="0"]', g['z2']); page.select_option('[data-mk="1"]', g['t']); page.select_option('[data-mk="2"]', g['t']); page.click('[data-act="mk-go"]'); r = [toast('파도카님을 두 셀에 골랐습니다')]; page.select_option('[data-mk="1"]', ''); page.click('[data-act="mk-go"]')
    Q = "return ['h','s','l','m','x1','x2','y1','y2','z1','z2','e','r','t'].map(k => [P(o[k]).parish, P(o[k]).group].join('/')).join(' ')"
    r += [toast('8명의 목장 · 셀을 채웠습니다'), look(Q, g)]
    ok('채우기를 누르면 고른 분까지 목장 · 셀이 들어가고, 나머지는 그대로다', r == [True, True, '1목장/ 1목장/ 1목장/1셀 1목장/1셀 1목장/1셀 / / 1목장/2셀 / 1목장/2셀 / 7목장/7셀 2목장/1셀'], r)
    mok(); r = [ev("[MK.res.rows.length, MK.res.same]"), ev("MK.res.rest.some(p => p.name === '파도차')")]; page.check('#mk-rest'); page.select_option('[data-mk="1"]', g['t']); page.click('[data-act="mk-go"]'); modal('채우고 비우기'); r += [toast('명은 비움'), look("return [P(o.r).parish, P(o.r).group, P(o.t).group]", g)]
    page.click('.tab[data-view="roster"]'); page.click('#r-undo'); r += [toast('되돌렸습니다'), look("return [P(o.r).group, P(o.t).group]", g)]
    ok('다시 넣으면 바뀔 분이 없고, 원하면 편성표에 없는 분을 비우며, 명단에서 되돌린다', r == [[0, 6], True, True, ['', '', '3셀'], True, ['7셀', '1셀']], r)
    mok(True); r = [page.locator('#mk-sheet option').all_inner_texts()]; page.select_option('#mk-sheet', '1'); r += [ev("MK.res.rows.map(r => r.p.name + r.to.join('/'))")]; page.click('[data-act="mk-x"]'); r += [page.inner_html('#pv-mok')]
    ok('같은 셀이 두 시트에 있으면(지난해 · 올해) 어느 시트인지 고른다', r == [['2027', '2026'], ['파도가1목장/1셀'], ''], r)

    g2 = fam20("const h = nh(), p = mk(h, { name: '모래가', rel: '세대주', sex: '남', birth: '1970-01-01', dept: '장년부' }), q = mk(nh(), { name: '모래진희', rel: '세대주', sex: '여', birth: '1971-01-01', dept: '장년부' }); reindex(); return { p: p.id, q: q.id, n: DB.people.length };")
    def mok2(txt):
        go_data(); page.set_input_files('#d-mok', {'name': '가상.csv', 'mimeType': 'text/csv', 'buffer': txt.encode()}); page.wait_for_selector('#pv-mok [data-act="mk-go"]')
    CSV2 = '목장장,총무,셀,셀 리더,셀 원\n1목장,,1-1,모래나,모래가 모래나 모래다 권사\n모래라 장로,,1-2,,모래라 모래진회 모래마\n2목장,,2-1,,모래마\n'
    mok2(CSV2); r = [ev("MK.res.make.map(x => [x.name, x.cell, x.near.length, x.dbl])"), ev("[...document.querySelectorAll('[data-mkm]')].map(c => c.checked)")]; page.select_option('[data-mkn]', g2['q']); page.click('[data-act="mk-go"]'); page.wait_for_function("() => document.querySelector('#modal h2') && document.querySelector('#modal h2').textContent.includes('새 카드 3장')"); modal('만들고 채우기')
    r += [toast('새 카드 3장을 만들었습니다'), ev("[S.view, S.r.edit, [...document.querySelectorAll('#r-table tbody tr')].map(t => IDX.person.get(t.dataset.id)).map(p => [p.name, p.dept, p.status, p.rel, p.parish, p.group, p.office].join('/'))]"), look("return [P(o.p).group, P(o.q).group]", g2)]
    ok('카드가 없는 이름은 새 카드를 만들어 목장 · 셀을 넣고, 만든 분들만 명단에 모아 바로 채우게 한다. 한 글자만 다른 이름 · 두 곳에 적힌 이름은 미리 고르지 않는다', r == [[['모래나', '1-1', 0, False], ['모래다', '1-1', 0, False], ['모래라', '1-2', 0, False], ['모래진회', '1-2', 1, False], ['모래마', '1-2', 0, True], ['모래마', '2-1', 0, True]], [True, True, True, False, False], True, ['roster', True, ['모래나/장년부/재적/세대주/1목장/1셀/', '모래다/장년부/재적/세대주/1목장/1셀/권사', '모래라/장년부/재적/세대주/1목장/2셀/']], ['1셀', '2셀']], r)
    page.click('#r-undo'); r = [toast('되돌렸습니다'), look("return [DB.people.length === o.n, P(o.p).group, DB.houses.every(h => famOf(h.id).length)]", g2)]; mok2(CSV2); r += [ev("MK.res.make.length")]; page.click('[data-act="mk-go"]'); modal('만들고 채우기'); toast('새 카드 3장'); mok2(CSV2); r += [ev("[MK.res.make.map(x => x.name).join(), MK.res.rows.length]")]
    ok('되돌리면 만든 카드도 지워지고, 같은 편성표를 다시 불러와도 카드가 또 생기지 않는다', r == [True, [True, '', True], 6, ['모래진회,모래마,모래마', 0]], r)

    section('임직 명부 · 원로와 은퇴 (2026-12-29 교역자)')
    g = fam_o = ev('''async () => { DB.reg = regSet(null); LGS.undo = []; const mk = (name, sex, birth, office) => { const h = { id: uid(), address: '', tel: '', housing: '', updated: nowISO() }, p = Object.assign(P0(), { hid: h.id, name, sex, birth, office, rel: '세대주', dept: '장년부', status: '재적' }); DB.houses.push(h); DB.people.push(p); return p.id; }, Y = YEAR(), o = {};
      o.a = mk('들가', '남', `${Y - 71}-03-01`, '시무장로'); o.b = mk('들나', '남', `${Y - 73}-03-01`, '시무장로(10)'); o.c = mk('들다', '남', `${Y - 71}-05-01`, '시무장로'); o.d = mk('들라', '여', `${Y - 71}-12-31`, '시무권사'); o.e = mk('들마', '여', `${Y - 72}-01-01`, '집사'); o.f = mk('들바', '남', `${Y - 75}-01-01`, '집사'); o.g = mk('들사', '남', `${Y - 60}-01-01`, '장로(95)'); o.h = mk('들아', '남', `${Y - 50}-01-01`, ''); o.i = mk('들자', '여', `${Y - 70}-01-01`, '시무권사'); reindex(); setSide('a'); await commit(); return o; }''')
    (page.click('#more'), page.click('.tab[data-view="reg"]')); page.click('[data-act="lg-tab"][data-k="o"]'); OF = lambda k: ev("i => IDX.person.get(i).office", g[k])
    r = [ev("$$('#lg-t th').map(t => t.textContent)"), page.is_visible('#lg-pg'), page.locator('#lg-t tbody tr:first-child td').count()]
    page.click(LC(1, 'name')); ev(PASTE, ['.ce', f"번호\t직분\t이름\t성별\t생년월일\t임직일\t비고\n7\t장로\t들가\t\t{ev('YEAR() - 71')}0301\t1998-05-03\t\n8\t안수집사\t들아\t\t{ev('YEAR() - 50')}0101\t2015.4.5\t\n"]); page.wait_for_function("i => IDX.person.get(i).office === '안수집사(15)'", arg=g['h']); r += [ev("DB.reg.o['1']"), OF('a'), OF('h'), ev("$$('#lg-t td.no .mk.ok').length")]; r[3].pop('pid', None)
    ok('임직 명부: 번호(몇 차) · 이름 · 성별 · 생년월일 · 직분 · 임직일 · 비고. 표를 붙이면 "장로"는 시무장로로 들어가고, 교적 카드와 이어져 직분과 받은 해를 채운다', r[0] == ['번호', '이름', '성별', '생년월일', '직분', '임직일', '은퇴일', '비고'] and r[1:3] == [False, 8] and r[3] == {'num': '7', 'name': '들가', 'sex': '남', 'birth': f"{ev('YEAR() - 71')}-03-01", 'odate': '1998-05-03', 'office': '시무장로'} and r[4:] == ['시무장로(98)', '안수집사(15)', 2], r)
    RW = lambda n: ev("n => [...document.querySelectorAll(`#lg-t tr[data-no='${n}'] td`)].map(t => t.textContent).join('|').replace(/[?≠=]/g, '')", n)
    lw(5, 'num', '제7차'); lw(5, 'name', '들타'); r = [RW(5), ev("DB.reg.o['5']")]; lw(6, 'name', '들파'); lw(6, 'odate', '2015-04-05'); r += [RW(6)]; lw(7, 'num', '9'); lw(7, 'name', '들하'); r += [RW(7)]; lw(8, 'num', '9회'); lw(8, 'name', '들거'); lw(8, 'odate', '20200503'); r += [RW(7)]
    page.fill('#lg-q', '7차'); r += [ev("[...document.querySelectorAll('#lg-t tbody tr')].map(t => +t.dataset.no)")]; page.fill('#lg-q', ''); page.click(LC(1, 'num') + ' .mk'); page.wait_for_timeout(100); r += [ev("!!document.querySelector('#pop-menu') && !document.querySelector('#lg-t td.on')")]; page.keyboard.press('Escape'); page.click(LC(1, 'num'), position={'x': 50, 'y': 15}); r += [page.input_value('.ce')]; page.keyboard.press('Tab'); r += [ev("document.querySelector('td.on').dataset.c")]; page.keyboard.press('Escape'); r += [ev("(() => { const d = document.createElement('div'); d.innerHTML = lgPrintHTML(); return [d.querySelector('th').textContent, d.querySelector('tbody td').textContent]; })()")]
    ev("lgPut('o', [5, 6, 7, 8].map(n => [n, { num: '', name: '', odate: '' }]), 'x')"); page.wait_for_timeout(200)
    ok('번호는 임직식의 차수: 같은 번호는 임직일을 한 번만 적어도 다 나오고, 날짜만 적어도 번호가 나온다. "제7차"로 적어도 7. 번호로 찾고, 왼쪽 표시를 누르면 교적 메뉴', r == ['7|들타||||1998-05-03||', {'num': '7', 'name': '들타'}, '8|들파||||2015-04-05||', '9|들하||||||', '9|들하||||2020-05-03||', [1, 5], True, '7', 'name', ['번호', '7']], r)
    lw(9, 'name', '들너'); lw(9, 'office', '권사'); ev("lgPut('o', [[10, { name: '들더', note: '장로' }], [11, { name: '들러', note: '권사' }]], 'x')"); page.wait_for_timeout(150); r = [RW(9), RW(10)]; page.click(LC(9, 'office')); r += [ev("[...document.querySelectorAll('#lg-dl option')].map(o => o.value)")]; page.keyboard.press('Escape'); lw(10, 'note', '취임'); lw(11, 'office', '안수집사'); r += [ev("[DB.reg.o['10'], DB.reg.o['11']].map(x => [x.office, x.note])")]; ev("lgPut('o', [9, 10, 11].map(n => [n, { name: '', office: '', note: '' }]), 'x')"); page.wait_for_timeout(150)
    ok('직분은 시무장로 · 안수집사 · 권사 · 시무권사 · 임명권사 · 명예권사에서 고른다("권사"는 그대로). 어제 비고에 적은 직분은 직분 칸에 보이고, 그 줄을 고칠 때 옮겨진다', r == ['|들너|||권사|||', '|들더|||시무장로|||', ['시무장로', '안수집사', '권사', '시무권사', '임명권사', '명예권사'], [['시무장로', '취임'], ['안수집사', '']]], r)
    r = ev('''() => { const T = (row, office) => { const card = {}, d = []; offCard(row, { office }, card, (f, t, x, y) => d.push(x)); return card.office || (d.length ? '?' + d[0] : '-'); }, E = (rdate, odate = '2000-05-01') => ({ office: '시무장로', odate, rdate }), G = (office, odate, rdate) => ({ office, odate, rdate });
      return [T(E('2020-04-30'), '시무장로(00)'), T(E('2020-05-01'), '시무장로(00)'), T(E('2020-05-01'), ''), T(E('2020-05-01', ''), '시무장로(00)'), T(E('2999-01-01'), '시무장로(00)'), T(E('2020-05-01'), '은퇴장로'), T(E('2020-05-01'), '원로장로(20)'), T(G('시무권사', '2001', '2019-12-01'), '시무권사(01)'), T(G('명예권사', '2015', ''), '집사'), T(G('임명권사', '2015', ''), '권사'), T(G('권사', '2015', ''), '시무권사'), T(G('시무권사', '2018', ''), '임명권사(15)'), T(G('임명권사', '2015', ''), '시무권사(18)'), T(G('안수집사', '2005', '2020'), '안수집사')]; }''')
    ok('은퇴일을 적으면 20년이 꽉 찼는지 날짜로 셈해 원로 · 은퇴로, 권사는 은퇴권사로. 임직일을 모르는 장로 · 앞날의 은퇴일은 그대로. 권사 · 시무권사 · 임명권사 · 명예권사를 가려 적는다', r == ['은퇴장로(20)', '원로장로(20)', '원로장로(20)', '-', '-', '?원로장로(20)', '-', '은퇴권사(19)', '명예권사(15)', '임명권사(15)', '시무권사(15)', '?시무권사(18)', '-', '안수집사(05)'], r)
    lw(12, 'name', '들사'); lw(12, 'birth', f"{ev('YEAR() - 60')}0101"); lw(12, 'office', '장로'); lw(12, 'odate', '19950101'); page.wait_for_timeout(700); r = [ev("i => IDX.person.get(i).office", g['g'])]; lw(12, 'rdate', '20150601'); page.wait_for_timeout(900); r += [ev("i => IDX.person.get(i).office", g['g'])]; lw(12, 'rdate', '20140601'); page.wait_for_timeout(900); r += [ev("i => IDX.person.get(i).office", g['g'])]; page.click(LC(12, 'rdate')); page.fill('.ce', ''); page.keyboard.press('Tab'); page.keyboard.press('Escape'); page.wait_for_timeout(900); r += [ev("i => IDX.person.get(i).office", g['g'])]
    ev("lgPut('o', [[12, { name: '', birth: '', sex: '', office: '', odate: '', rdate: '', pid: '' }]], 'x')"); ev("i => { IDX.person.get(i).office = '장로(95)'; reindex(); }", g['g']); page.wait_for_timeout(150)
    ok('은퇴일을 적으면 교적의 직분이 바로 바뀌고, 고치면 따라 고쳐지고, 지우면 시무로 돌아온다', r == ['장로(95)', '원로장로(15)', '은퇴장로(14)', '시무장로(95)'], r)
    lw(3, 'name', '들사'); lw(3, 'birth', f"{ev('YEAR() - 60')}0101"); lw(3, 'note', '장로'); lw(3, 'odate', '19950101'); page.wait_for_timeout(700); page.click('#lg-off'); page.wait_for_selector('#of-l'); page.select_option('#of-y', str(ev('YEAR()'))); NM = "$$('#of-l li').filter(l => /들[가-힣]/.test(l.textContent)).map(l => l.querySelector('b').textContent + (l.querySelector('input').checked ? '+' : '-') + l.querySelectorAll('b')[1].textContent)"; r = [ev(NM), ev("offPlan(YEAR()).men.some(p => p.name === '들바') && $('#of-l').textContent.includes('남자 집사')")]; yy = str(ev('YEAR()'))[2:]; y2 = str(ev('YEAR() - 1'))[2:]; y3 = str(ev('YEAR() - 2'))[2:]
    modal('정하기'); toast('직분을 바꿨습니다'); r += [[OF(k) for k in 'abcdefgi'], ev("i => IDX.person.get(i).note", g['b']), ev("[DB.soc.of.on, DB.soc.of.y === YEAR(), DB.lists.offices.includes('명예권사')]"), ev("socSet(clone(DB.soc)).of.y === YEAR()")]
    ok('만 71세가 되는 해: 임직 20년 이상은 원로장로, 아래는 은퇴장로, 시무권사는 은퇴권사, 여자 집사는 명예권사. 임직한 해를 모르는 장로는 꺼 두고, 젊은 장로 · 남자 집사 · 만 70세는 그대로. 카드에만 있던 받은 해는 기타에 남는다', r[0] == [f'들가+원로장로({yy})', f'들나+은퇴장로({y3})', f'들다-은퇴장로({yy})', f'들라+은퇴권사({yy})', f'들마+명예권사({y2})'] and r[1] and r[2] == [f'원로장로({yy})', f'은퇴장로({y3})', '시무장로', f'은퇴권사({yy})', f'명예권사({y2})', '집사', '장로(95)', '시무권사'] and r[3] == '장로 임직 2010년' and r[4:] == [[True, True, True], True], r)
    r = ev('''async g => { const Y = YEAR(), y0 = window.YEAR; const P = i => IDX.person.get(i); const out = [offPlan(Y + 1).L.filter(x => x.R > Y && /^들/.test(x.p.name)).map(x => x.p.name + x.to)]; DB.soc.of.y = Y - 1; P(g.d).office = '시무권사'; P(g.e).office = '집사'; reindex(); await offAuto(); out.push(P(g.d).office.slice(0, 4), P(g.e).office, P(g.c).office, DB.soc.of.y === Y); DB.people = DB.people.filter(p => !/^들[가-힣]$/.test(p.name)); DB.reg = regSet(null); DB.soc.of = undefined; LGS.undo = []; reindex(); await commit(); return out; }''', g); page.click('[data-act="lg-tab"][data-k="b"]')
    ok('해가 바뀌면 그해 만 71세가 되는 분만 저절로 바꾼다. 전에 그대로 둔 분과 임직한 해를 모르는 장로는 바꾸지 않는다', r == [['들자은퇴권사'], '은퇴권사', '집사', '시무장로', True], r)

    section('명부 — 같은 날 세례받은 분들의 날짜 한 번만 적기 (2026-12-22 교역자)')
    g = fam20("const p = mk(nh(), { name: '버섯다', rel: '세대주', sex: '남', birth: '1980-01-01', dept: '장년부' }); reindex(); lgSnap(); return { p: p.id };")
    (page.click('#more'), page.click('.tab[data-view="reg"]')); page.click('[data-act="lg-tab"][data-k="b"]'); page.click('#lg-pg button:first-child')
    for i, n in enumerate(['버섯가', '버섯나', '버섯다', '버섯라', '버섯마']): lw(i + 1, 'name', n)
    lw(3, 'birth', '19800101'); page.wait_for_timeout(1200); lw(1, 'bdate', '20231105'); r = [page.inner_text(LC(2, 'bdate'))]; lw(4, 'bdate', '20241103'); r += [toast('2번 ~ 3번 2명을 2023-11-05로'), [page.inner_text(LC(i, 'bdate')) for i in range(1, 6)], page.inner_text(LC(3, 'age'))]; page.wait_for_timeout(1200); r += [look("return P(o.p).faith", g)]
    ok('다음 날짜를 적으면 그 사이의 빈 날짜는 위의 날짜로 보이고, 나이 · 교적의 신급도 따라간다. 마지막 날짜 아래는 비워 둔다', r == ['', True, ['2023-11-05', '2023-11-05', '2023-11-05', '2024-11-03', ''], '43', '세례(2023)'], r)
    lw(1, 'bdate', '20221106'); page.wait_for_timeout(1200); r = [page.inner_text(LC(3, 'bdate')), look("return P(o.p).faith", g), ev("[DB.reg.b['3'].bdate || '', lgPrintHTML().split('2022-11-06').length - 1]")]; lw(2, 'bdate', '모름'); r += [page.inner_text(LC(2, 'bdate')), page.inner_text(LC(3, 'bdate'))]
    ok('위의 날짜를 고치면 함께 바뀌고, 인쇄에도 나온다. "모름"이라고 적으면 거기서 끊긴다', r == ['2022-11-06', '세례(2022)', ['', 3], '모름', ''], r)
    ev("DB.reg = regSet({ l: { 7: { name: '버섯바', birth: '1950-01-01', ldate: '1970-03-01' }, 8: { name: '버섯사', birth: '1951-01-01' }, 9: { name: '버섯아', birth: '1952-01-01', ldate: '1970-09-01' } }, b: { 1: { name: '버섯바', birth: '1950-01-01' }, 2: { name: '버섯사', birth: '1951-01-01' }, 3: { name: '버섯아', birth: '1960-01-01' }, 4: { name: '버섯바', birth: '1950-01-01', ldate: '유아세례' } } }); drawLg()")
    r = [[page.inner_text(LC(i, 'ldate')) for i in range(1, 5)], ev("lgPrintHTML().split('1970-03-01').length - 1"), ev("DB.reg.b['1'].ldate || ''")]
    ok('학습 명부에도 있는 분은 세례교인 명부의 빈 학습받은 날이 저절로 보인다(같은 날 묶음까지). 이름만 같은 분 · 적어 둔 것은 그대로', r == [['1970-03-01', '1970-03-01', '', '유아세례'], 2, ''], r)
    ev("""() => { DB.reg = regSet({ i: { 1: { name: '버섯자', birth: '1950-01-01', bdate: '1950-12-25' }, 2: { name: '버섯차', birth: '1951-02-02' }, 3: { name: '버섯카', birth: '1952-01-01', bdate: '1952-12-25' }, 4: { name: '버섯타', birth: '1953-01-01', bdate: '1953-12-25' } }, l: { 1: { name: '버섯파', birth: '1940-01-01', ldate: '1957-04-01' } },
      b: { 1: { name: '버섯자', birth: '1950-01-01', bdate: '1968-04-14', note: '입교' }, 2: { name: '버섯차', birth: '1951-02-02', note: '입교' }, 3: { name: '버섯파', birth: '1940-01-01', note: '세례' }, 4: { name: '버섯카', birth: '1952-01-01', note: '세례' }, 5: { name: '버섯타', birth: '1953-01-01', bdate: '1971-04-11' }, 6: { name: '버섯하', birth: '1954-01-01', bdate: '1972-04-02', note: '입교' } } }); LGS.undo = []; drawLg(); }""")
    D3 = lambda n: [page.inner_text(LC(n, c)) for c in ('ldate', 'bdate', 'cdate', 'age')]; r = [D3(i) for i in range(1, 7)] + [ev("[1, 3, 5].map(n => lgFaith('b', lgR('b', n)))")]
    ok('세례교인 명부: 비고가 입교면 전에 적은 날짜가 입교일에, 유아세례교인 명부의 날짜는 세례일에, 학습 명부의 날짜는 학습일에 저절로. 같은 날 묶음은 세례 · 입교가 섞여도 이어진다', r == [['', '1950-12-25', '1968-04-14', '18'], ['', '1950-12-25', '1968-04-14', '17'], ['1957-04-01', '1968-04-14', '', '28'], ['', '1968-04-14', '', '16'], ['', '1971-04-11', '', '18'], ['', '', '1972-04-02', '18'], ['입교(1968)', '세례(1968)', '세례(1971)']], r)
    lw(6, 'bdate', '19541225'); r = [D3(6), RB(6)]; page.click('#lg-undo'); page.wait_for_timeout(200); r += [D3(6), RB(6).get('bdate')]; lw(6, 'cdate', '19720403'); r += [D3(6), RB(6).get('bdate', '')]; lw(7, 'name', '버섯거'); lw(7, 'note', '입교'); lw(7, 'bdate', '19601225'); r += [D3(7)]; lw(7, 'cdate', '19780326'); r += [D3(7)]
    page.click(LC(20, 'name')); ev(PASTE, ['.ce', '버섯너\t남\t\t1960-01-01\t\t1980-04-06\t가상목사\t입교\n버섯더\t남\t\t1961-01-01\t\t\t가상목사\t세례']); page.wait_for_timeout(200); q = [D3(20), page.inner_text(LC(20, 'by')), page.inner_text(LC(21, 'by')), page.inner_text(LC(21, 'note'))]; ok('입교일 칸이 없던 때의 표를 붙여도 칸이 밀리지 않고, 입교하신 분의 날짜는 입교일로', q == [['', '', '1980-04-06', '20'], '가상목사', '가상목사', '세례'], q)
    ok('입교한 분의 세례일을 따로 적으면 입교일은 그대로이고, 되돌리면 처음으로. 새로 적는 줄은 적은 칸 그대로', [r[0], r[1]['bdate'], r[1]['cdate']] == [['', '1954-12-25', '1972-04-02', '18'], '1954-12-25', '1972-04-02'] and r[2:] == [['', '', '1972-04-02', '18'], '1972-04-02', ['', '', '1972-04-03', '18'], '', ['', '1960-12-25', '', ''], ['', '1960-12-25', '1978-03-26', '']], r)
    ev("DB.reg = regSet(null); LGS.undo = []; LocalStore.push()")

    section('환우 — 명단의 단추 · 엑셀 · 한글 · 워드의 표 불러오기 (2026-12-22 교역자)')
    g = fam20("""const one = (n, x) => mk(nh(), Object.assign({ name: n, rel: '세대주', sex: '남', birth: '1950-01-01', dept: '장년부' }, x)).id;
      const o = { a: one('솔방가', { parish: '1목장', group: '1-1' }), b: one('솔방나', { office: '시무권사' }), c1: one('솔방다', { group: '1-2', parish: '1목장' }), c2: one('솔방다', { group: '2-1', parish: '2목장' }), d: one('솔방라'), e1: one('솔방마'), e2: one('솔방마', { birth: '1960-01-01' }), h: one('솔방바'), z: one('솔방사', { sick: '전부터' }), k: one('솔방아', { dept: '초등부', birth: '2017-01-01' }), t: one('솔방자', { status: '이명' }) }; reindex(); return o;""")
    import zipfile, io as _io
    def zp(files):
        b = _io.BytesIO(); z = zipfile.ZipFile(b, 'w', zipfile.ZIP_DEFLATED); [z.writestr(k, v) for k, v in files.items()]; z.close(); return b.getvalue()
    # (글, 가로 합침, 세로 합침)
    SKT = [[('목장', 1, 1), ('총무', 1, 1), ('셀', 1, 1), ('리더', 1, 1), ('환우', 1, 1), ('내용', 1, 1), ('전 화 번 호', 1, 1)], [('1', 1, 3), ('솔방바', 1, 3), ('1-1', 1, 1), ('솔방라', 1, 1), ('솔방가', 1, 1), ('무릎 수술', 1, 1), ('010-0000-7001', 1, 1)], [('1-1', 1, 1), ('솔방라', 1, 1), ('솔방나 권사', 1, 1), ('고혈압, 은평 성모병원 302호 입원', 1, 1), ('', 1, 1)], [('1-2', 1, 1), ('', 1, 1), ('솔방다\n솔방마', 1, 1), ('요양원\n자택에서 요양', 1, 1), ('', 1, 1)], [('2', 1, 1), ('', 1, 1), ('2-1', 1, 1), ('', 1, 1), ('솔골절', 1, 1), ('골절', 1, 1), ('010-0000-7002', 1, 1)], [('2', 1, 1), ('', 1, 1), ('2-1', 1, 1), ('', 1, 1), ('솔방자', 1, 1), ('암', 1, 1), ('', 1, 1)]]
    def docx():
        W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'; tc = lambda t, x='': f'<w:tc><w:tcPr>{x}</w:tcPr>' + ''.join(f'<w:p><w:r><w:t>{q}</w:t></w:r></w:p>' for q in t.split('\n')) + '</w:tc>'; out = ''
        for i, r in enumerate(SKT): out += '<w:tr>' + (tc('', '<w:vMerge/>') * 2 if i in (2, 3) else '') + ''.join(tc(t, '<w:vMerge w:val="restart"/>' if rs > 1 else '') for t, cs, rs in r) + '</w:tr>'
        return zp({'[Content_Types].xml': '<Types/>', 'word/document.xml': f'<w:document {W}><w:body><w:p><w:r><w:t>환우 명단</w:t></w:r></w:p><w:tbl>{out}</w:tbl></w:body></w:document>'})
    def hwpx():
        out = ''
        for i, r in enumerate(SKT):
            out += '<hp:tr>'; c = 2 if i in (2, 3) else 0
            for t, cs, rs in r: out += '<hp:tc><hp:subList>' + ''.join(f'<hp:p><hp:run><hp:t>{q}</hp:t></hp:run></hp:p>' for q in t.split('\n')) + f'</hp:subList><hp:cellAddr colAddr="{c}" rowAddr="{i}"/><hp:cellSpan colSpan="{cs}" rowSpan="{rs}"/></hp:tc>'; c += cs
            out += '</hp:tr>'
        return zp({'mimetype': 'application/hwp+zip', 'Contents/section0.xml': f'<hs:sec xmlns:hs="s" xmlns:hp="p"><hp:p><hp:run><hp:tbl>{out}</hp:tbl></hp:run></hp:p></hs:sec>'})
    def sk(name, data):
        with page.expect_file_chooser() as fc: page.click('[data-act="sk-in"]')
        fc.value.set_files({'name': name, 'mimeType': 'application/octet-stream', 'buffer': data}); page.wait_for_selector('#modal .pv-from'); return ev("[[...document.querySelectorAll('#modal [data-skp]')].map(c => c.parentElement.innerText.replace(/\\s+/g, ' ').trim()), [...document.querySelectorAll('#modal [data-skc], #modal [data-skm], #modal [data-skn]')].map(c => c.getAttribute('aria-label') || c.parentElement.innerText.trim()), document.querySelector('#modal').innerText]")
    page.click('.tab[data-view="roster"]'); page.click('[data-act="r-preset"][data-k="sick"]'); r = [ev("[...document.querySelectorAll('#r-table tbody tr')].map(t => IDX.person.get(t.dataset.id).name).join()")]
    A = sk('가상 환우.docx', docx()); modal('취소'); B = sk('가상 환우.hwpx', hwpx()); r += [A[:2] == B[:2], B[0], B[1], '솔방자(이명)' in B[2] and '2명은 환우로 넣지 않습니다' in B[2]]
    page.select_option('[data-skc="0"]', g['e1']); modal('환우로 넣기'); r += [toast('환우 5명을 넣었습니다'), look("return ['a', 'b', 'c1', 'c2', 'd', 'e1', 'e2', 'h', 'z'].map(k => [P(o[k]).sick, P(o[k]).sickAt].filter(Boolean).join('@'))", g), look("const n = DB.people.find(p => p.name === '솔골절'); return [P(o.a).phone, n.parish, n.group, n.sick, n.phone, n.dept]", g), ev("[S.r.edit, [...document.querySelectorAll('#r-table tbody tr')].map(t => IDX.person.get(t.dataset.id).name).join(), S.r.cols.includes('birth')]")]
    ok('한글 · 워드의 환우 표(목장 · 총무 · 셀 · 리더 · 환우 · 내용 · 전화번호)를 읽는다: 장소를 따로 떼고, 카드가 없는 분은 새 카드를 만들어 바로 채우게 한다', r == ['솔방사', True, ['솔방가 1목장 1셀 — 무릎 수술 010-0000-7001', '솔방나 시무권사 — 고혈압, 입원 은평 성모병원 302호', '솔방다 1목장 2셀 요양원'], ['솔방마', '솔골절 2목장 1셀 — 골절 010-0000-7002'], True, True, ['무릎 수술', '고혈압, 입원@은평 성모병원 302호', '환우@요양원', '', '', '요양@자택', '', '', '전부터'], ['010-0000-7001', '2목장', '1셀', '골절', '010-0000-7002', '장년부'], [True, '솔골절', True]], r)
    r = ev("['골절', '골절로 세브란스 병원 입원', '요양병원', '집사 직분 회복', '암 수술 후 자택', '무릎 통증 (서울요양병원)', '병원 치료 중', '중환자실', '폐렴 병원입원'].map(v => { const q = skPlace(v); return q.t + '@' + q.at; })")
    ok('내용에서 병원 · 요양원 · 자택을 장소로 떼어 낸다', r == ['골절@', '골절로 입원@세브란스 병원', '@요양병원', '집사 직분 회복@', '암 수술 후@자택', '무릎 통증@서울요양병원', '치료 중@병원', '@중환자실', '폐렴 입원@병원'], r)
    page.click('[data-act="r-edit"]'); r = [ev("[...document.querySelectorAll('#r-table tbody tr')].length")]; CS = '번호,성명,생년월일,병명,비고\n1,솔방마,1960-01-01,당뇨,통원\n'.encode(); A = sk('가상.csv', CS); page.check('#sk-rest'); modal('환우로 넣기'); r += [A[0], toast('환우 1명을 넣었습니다'), look("return [P(o.a).sick, P(o.b).sickAt, P(o.z).sick, P(o.e2).sick]", g), ev("[...document.querySelectorAll('#r-table tbody tr')].length")]; page.click('#r-undo'); toast('되돌렸습니다'); page.wait_for_timeout(200); r += [look("return [P(o.a).sick, P(o.b).sickAt, P(o.e2).sick]", g)]; page.click('#r-undo'); page.wait_for_timeout(300); r += [look("return [P(o.a).sick, P(o.a).phone, DB.people.some(p => p.name === '솔골절')]", g)]
    ok('이름 · 병명 칸이 있는 표도 읽고, 표에 없는 분을 빼며, 되돌리면 만든 카드도 지워진다', r == [6, ['솔방마 — 당뇨 · 통원'], True, ['', '', '', '당뇨 · 통원'], 1, ['무릎 수술', '은평 성모병원 302호', ''], ['', '', False]], r)
    page.click('[data-act="sk-add"]'); page.fill('#pk-q', '솔방라'); page.click('#pk-list .li'); page.fill('#sk-note', '요양병원에서 회복 중'); modal('환우로 넣기'); r = [toast('솔방라님을 환우로'), look("return P(o.d).sick + '@' + P(o.d).sickAt", g)]; page.click('[data-act="r-edit"]'); page.click(f'#r-table tr[data-id="{g["d"]}"] td[data-c="sick"]'); page.fill('.ce', ''); page.keyboard.press('Enter'); page.keyboard.press('Escape'); page.wait_for_timeout(300); r += [look("return P(o.d).sick + P(o.d).sickAt", g)]; page.click('[data-act="r-edit"]'); r += [ev("[...document.querySelectorAll('#r-table tbody tr')].some(t => IDX.person.get(t.dataset.id).name === '솔방라')")]
    ok('한 분씩 더하고, 수정에서 환우 칸을 비우면 명단에서 빠진다', r == [True, '회복 중@요양병원', '', False], r)
    go_data()
    with page.expect_file_chooser() as fc: page.click('.di[data-k="sick"] [data-act="sk-in"]')
    fc.value.set_files({'name': '가상.csv', 'mimeType': 'text/csv', 'buffer': '환우,내용\n솔방라,골절 병원\n'.encode()}); page.wait_for_selector('#modal .pv-from'); modal('환우로 넣기'); r = [toast('환우 1명을 넣었습니다'), look("return P(o.d).sickAt", g), ev("[S.view, S.r.preset]"), page.locator('.tab[data-view="roster"].on').count()]
    ok('☰ → 불러오기에서도 환우 명단을 불러오고, 넣으면 명단의 환우가 열린다', r == [True, '병원', ['roster', 'sick'], 1], r)
    r = []
    for nm, d in (('편성.docx', docx()), ('편성.hwpx', hwpx())): go_data(); page.set_input_files('#d-mok', {'name': nm, 'mimeType': 'application/octet-stream', 'buffer': d}); page.wait_for_selector('#pv-mok [data-act="mk-go"]'); r.append(page.inner_text('#pv-mok').split('\n')[1].split(' — ')[0]); page.click('[data-act="mk-x"]')
    ok('목장편성표도 한글 · 워드 파일로 넣을 수 있다', r == ['2개 목장 · 3개 셀'] * 2, r)

    section('목장 · 셀을 한 가지 꼴로 — 5목장 2셀 (2026-12-22 교역자)')
    r = ev("""[['2목장', '2-1'], ['2', '1'], ['2구역', '1셀'], ['5', '2'], ['', '2-3'], ['2-3', ''], ['2목장 3셀', ''], ['2목장', '3-1'], ['믿음 목장', '1셀'], ['2교구', '7구역'], ['12', '10'], ['02', '01'], ['', ''], ['', '3구역']].map(([a, b]) => { const p = unitFix({ dept: '장년부', parish: a, group: b }); return p.parish + '|' + p.group; })""")
    ok('숫자로 적은 목장 · 셀은 어떻게 적어도 "2목장" · "1셀"로. 이름으로 된 목장, 어긋난 번호는 적은 그대로', r == ['2목장|1셀', '2목장|1셀', '2목장|1셀', '5목장|2셀', '2목장|3셀', '2목장|3셀', '2목장|3셀', '2목장|3-1', '믿음 목장|1셀', '2교구|7구역', '12목장|10셀', '2목장|1셀', '|', '|3구역'], r)
    g = fam20("const p = mk(nh(), { name: '은행나', rel: '세대주', sex: '여', birth: '1960-05-03', dept: '장년부', parish: '2목장', group: '2-3' }), q = mk(nh(), { name: '은행다', rel: '세대주', sex: '남', birth: '2015-01-01', dept: '초등부', group: '4' }); reindex(); return { p: p.id, q: q.id };")
    page.click('.tab[data-view="card"]'); page.fill('#q', '은행나'); r = [page.inner_text('#list-body .li'), look("return [P(o.p).parish, P(o.p).group, P(o.q).group]", g)]; page.fill('#q', '2-3'); r += ['은행나' in page.inner_text('#list-body')]; page.fill('#q', '은행나'); page.click('#list-body .li'); page.click('[data-act="edit"]')
    setv(own('parish'), '5'); r += [page.input_value(own('parish'))]; setv(own('group'), '2'); r += [page.input_value(own('group'))]; save(); r += ['5목장 2셀' in page.inner_text('#list-body .li'), page.input_value(own('parish')) + ' ' + page.input_value(own('group')) if page.locator(own('parish')).count() else '', look("return P(o.p).parish + ' ' + P(o.p).group", g)]; page.fill('#q', '')
    ok('전에 "2-3"으로 적힌 카드도 왼쪽 목록과 카드에 "2목장 3셀"로 보이고, 5와 2를 적으면 "5목장 2셀"이 된다. 교육부의 반은 그대로', '2목장 3셀' in r[0] and r[1] == ['2목장', '3셀', '4'] and r[2] and r[3:6] == ['5목장', '2셀', True] and r[7] == '5목장 2셀', r)

    section('출석부: 주별 적기 · 모두 지우기 · 반 편성 · 보고서와 이어지기 (2026-12-22 교역자)')
    g = fam20("const o = {}; ['단풍가', '단풍나', '단풍다'].forEach((n, i) => { o['p' + i] = mk(nh(), { name: n, rel: '세대주', sex: i % 2 ? '여' : '남', birth: '2016-01-0' + (i + 1), dept: '초등부', group: i < 2 ? '단풍반' : '' }).id; }); DB.att = DB.att.filter(d => d.dept !== '초등부'); DB.reports = DB.reports.filter(r => r.dept !== '초등부'); reindex(); LocalStore.push(); setSide('e'); return o;")
    page.click('.tab[data-view="att"]'); page.click('[data-bksel="dept"] [data-v="초등부"]'); page.click('[data-act="b-mode"][data-k="week"]'); LS = ev("lastSunday()"); W = lambda i, v: WB(g['p' + str(i)], v); AT = lambda: ev("([d, g]) => { const x = attDoc('초등부', d); return [0, 1, 2].map(i => (x ? x.m[g['p' + i]] : null) ?? null); }", [LS, g])
    W(0, 1); r = [AT()]; W(0, 1); W(1, 0); r += [AT()]; WALL('1'); r += [toast('출석으로 적었습니다'), AT()]; WALL(''); r += [toast('명을 지웠습니다'), AT()]; page.keyboard.press('Control+z'); r += [toast('되살렸습니다'), AT()]
    WALL('', '단풍반'); r += [toast('단풍반'), AT()]; W(0, 1); WALL('0'); toast('결석으로'); r += [AT()]
    ok('주별 적기: [출석] [결석] 단추 · 나머지 출석 · 나머지 결석 · 모두 지우기(되돌리기) · 반마다 지우기', r == [[1, None, None], [None, 0, None], True, [1, 0, 1], True, [None, None, None], True, [1, 0, 1], True, [None, None, 1], [1, 0, 1]], r)
    page.click('[data-act="b-mode"][data-k="month"]'); page.click(f'[data-act="b-fill"][data-date="{LS}"]'); r = [page.locator('#pop-menu button').all_inner_texts()]; page.click('#pop-menu button >> nth=2'); r += [toast('명을 지웠습니다'), AT()]; page.keyboard.press('Control+z'); toast('되살렸습니다'); r += [AT(), ev("[$('.tab[data-view=\"card\"]').textContent.trim(), bkDepts().join()]")]
    ok('한 달 보기에서도 날짜를 누르면 모두 출석 · 모두 결석 · 모두 지우기를 고른다', r == [['빈 칸 모두 출석', '빈 칸 모두 결석', '적은 것 모두 지우기'], True, [None, None, None], [1, 0, 1], ['교적', '영유치부,초등부,중고등부,청년부']], r)
    page.click('[data-act="b-mode"][data-k="cls"]'); page.click('.cl-new'); page.fill('#cl-n', '은행반'); page.fill('#cl-t', '가상 교사'); modal('만들기'); r = [toast('은행반을(를) 만들었습니다')]; page.click(f'.cl-p[data-pid="{g["p2"]}"]'); page.click(f'.cl-p[data-pid="{g["p1"]}"]'); page.click('[data-act="b-cl-to"][data-g="은행반"]'); r += [toast('2명을 은행반(으)로 옮겼습니다'), look("return [0, 1, 2].map(i => P(o['p' + i]).group)", g)]
    page.click('.tab[data-view="rep"]'); page.click('[data-bksel="sdept"] [data-v="초등부"]'); ev("d => ACT['b-sun-open']({ dataset: { date: d } })", LS); page.wait_for_selector('[data-bk="tch|은행반"]'); r += [page.input_value('[data-bk="tch|은행반"]'), page.locator('.bk-btns [data-act="b-rep-print"]').count()]; page.click('.bk-btns [data-act="b-rep-print"]'); r += ['은행반' in page.inner_html('#print')]; ev("window.dispatchEvent(new Event('afterprint'))"); page.keyboard.press('Control+s'); r += [toast('저장했습니다')]
    ok('반 편성: 새 반 · 담임 · 여러 명 옮기기가 교적 카드와 주일 보고서의 반 · 담임에 그대로 들어간다. 적는 중에도 인쇄 단추가 있다', r == [True, True, ['단풍반', '은행반', '은행반'], '가상 교사', 1, True, True], r)
    page.click('.tab[data-view="att"]'); page.click('[data-act="b-mode"][data-k="cls"]'); i = ev("clsAll('초등부').findIndex(x => x.n === '은행반')"); setv(f'[data-cln="{i}"]', '참나무반'); page.wait_for_function("() => DB.people.filter(p => p.group === '참나무반').length === 2"); r = [toast('은행반 → 참나무반')]; page.set_viewport_size({'width': 1440, 'height': 3000}); page.drag_and_drop(f'.cl-p[data-pid="{g["p0"]}"]', '.cl-card[data-g="참나무반"]'); page.set_viewport_size({'width': 1440, 'height': 900}); r += [toast('단풍가님을 참나무반'), look("return P(o.p0).group", g)]
    page.click('.tab[data-view="rep"]'); page.wait_for_selector('.bsheet'); r += ['반 편성이 바뀌었습니다' in page.inner_text('.bk-hint')]; page.click('[data-act="b-sun-regrp"]'); r += [toast('저장했습니다'), ev("d => { const r = sunFind('초등부', d); return [r.auto.cls.find(c => c.g === '참나무반').here.length, r.auto.cls.some(c => c.g === '단풍반' || c.g === '은행반'), r.tch['참나무반'], r.auto.a[2] === sunAuto('초등부', d).a[2]]; }", LS), '반 편성이' in page.inner_text('.bk-hint')]
    ok('반 이름을 바꾸거나 끌어다 옮기면 보고서에 "새 편성으로 바꾸기"가 나오고, 누르면 출석 수는 그대로 반만 바뀐다', r == [True, True, '참나무반', True, True, [2, False, '가상 교사', True], False], r)
    page.click('.tab[data-view="att"]'); page.click('[data-act="b-mode"][data-k="cls"]'); page.click('[data-act="b-cl-up"]:not([disabled]) >> nth=-1'); o1 = ev("clsAll('초등부').map(x => x.n)"); page.click(f'[data-act="b-cl-del"][data-i="{o1.index("참나무반")}"]'); modal('지우기'); r = [toast('참나무반을(를) 지웠습니다'), look("return [0, 1, 2].map(i => P(o['p' + i]).group)", g), ev("attModel().groups.slice(-1)[0]"), ev("DB.reports.filter(r => r.kind === 'cls').length")]
    ok('반을 지우면 학생은 "반 없음"으로', r == [True, ['', '', ''], '', 1], r); page.click('[data-act="b-mode"][data-k="month"]'); go_side('a') if 'go_side' in dir() else ev("setSide('a')")

    section('현황을 눌러서 다룬다 (2026-12-22 교역자)')
    g = fam20("const o = {}; o.a = mk(nh(), { name: '억새가', rel: '세대주', sex: '남', birth: '1950-01-01', dept: '장년부', parish: '9목장', group: '1셀', phone: '010-0000-8001', faith: '세례(1970)' }).id; o.b = mk(nh(), { name: '억새나', rel: '세대주', sex: '여', birth: '1955-01-01', dept: '장년부', parish: '9목장', group: '2셀' }).id; o.c = mk(nh(), { name: '억새다', rel: '세대주', sex: '여', birth: '', dept: '장년부' }).id; o.k = mk(nh(), { name: '억새라', rel: '세대주', sex: '여', birth: '2016-01-01', dept: '초등부', group: '억새반' }).id; attDoc('초등부', lastSunday(), true).m[o.k] = 0; reindex(); LocalStore.push(); return o;")
    ev("setSide('a')"); page.click('.tab[data-view="stats"]'); SN = "[...document.querySelectorAll('#st-side .st-p b')].map(b => b.textContent)"; H2 = "[...document.querySelectorAll('.st-page .panel h2')].map(h => h.textContent).join()"
    r = [ev(H2)]; page.click('.st-k[data-k="mok"][data-v="9목장"]'); r += [ev(SN), page.locator('#st-side h3').all_inner_texts()]; page.click('.st-n[data-k="mok"][data-v="9목장"][data-s="여"]'); r += [ev(SN), page.inner_text('#st-side h2')]; page.click('.st-n[data-k="mok"][data-v="9목장"][data-s="여"]'); r += [page.locator('#st-side .st-hint').count()]
    ok('장년부 현황: 목장 · 나이대 · 직분 · 전도회 · 신급. 막대와 남 · 여를 누르면 이름이(목장은 셀별로) 나오고, 다시 누르면 닫힌다', r == ['챙길 것,목장별,나이대별(만 나이),직분별,전도회별,신급별', ['억새가', '억새나'], ['1셀 1', '2셀 1'], ['억새나'], '9목장 · 여 1명', 1], r)
    page.click('.st-c[data-v="nobirth"]'); r = ['억새다' in ev(SN)]; page.click('[data-act="s-list"][data-ed]'); r += [ev("[S.view, S.r.edit, S.r.cols[S.r.cols.indexOf('name') + 1], rosterRows().every(p => p.birth.length < 10)]"), '생년월일 없음' in page.inner_text('.r-ids')]; page.click(f'#r-table tr[data-id="{g["c"]}"] td[data-c="birth"]'); page.fill('.ce', '19600203'); page.keyboard.press('Tab'); page.keyboard.press('Escape'); page.wait_for_timeout(300); r += [look("return P(o.c).birth", g)]; page.click('.r-ids button'); r += [page.locator('.r-ids').count(), ev("S.r.preset")]; page.click('[data-act="r-edit"]') if ev("S.r.edit") else None
    page.click('.tab[data-view="stats"]'); r += ['억새다' in ev(SN) if page.locator('#st-side .st-p').count() else False]
    ok('"챙길 것"을 누르고 "빈 칸 채우기"를 누르면 그분들만 명단에 모여 바로 고칠 수 있다', r == [True, ['roster', True, 'birth', True], True, '1960-02-03', 0, 'all', False], r)
    page.click('.st-t[data-k="reg"]'); page.click('.st-k[data-k="mok"][data-v="9목장"]'); page.click('#st-side .st-p:has-text("억새가")'); r = [ev("[S.view, IDX.person.get(S.mid).name]")]
    ev("setSide('e')"); page.click('.tab[data-view="stats"]'); LS = ev("lastSunday()"); r += [ev(H2), page.locator('#st-side .st-hint').count()]; page.click(f'.st-n.x[data-v="초등부"][data-d="{LS}"]'); r += ['억새라' in ev(SN)]; page.click('[data-act="s-att"]'); r += [ev("[S.view, bk().dept, bk().wk]")]; ev("setSide('a')")
    ok('교육부 현황: 최근 출석 · 부서 · 반 · 신급. 결석 수를 누르면 이름이 나오고 그 주의 출석부로 간다', r == [['card', '억새가'], '챙길 것,최근 출석,부서별,반(목장)별,신급별', 1, True, ['att', '초등부', LS]], r)

    section('한 주를 비우면 현황에도 남지 않는다 (2026-12-23 교역자)')
    g = fam20("const o = {}, w = lastSunday(); o.a = mk(nh(), { name: '메밀가', rel: '세대주', sex: '남', birth: '2016-01-01', dept: '초등부', group: '메밀반' }).id; o.b = mk(nh(), { name: '메밀나', rel: '세대주', sex: '여', birth: '2013-01-01', dept: '중고등부' }).id; const d = attDoc('초등부', w, true); d.m = { [o.a]: 1, [o.b]: 1, 'gone-card': 1 }; reindex(); LocalStore.push(); return o;")
    ev("setSide('e')"); WK = ev("lastSunday()"); STN = "() => { const r = statAtt().rows.find(x => x.d === '초등부').v[7]; return r && r[0]; }"; r = [ev(STN)]
    page.click('.tab[data-view="att"]'); page.click('[data-bksel="dept"] [data-v="초등부"]'); page.click('[data-act="b-mode"][data-k="week"]'); ev("w => { bk().wk = w; bk().grp = ''; drawAtt(); }", WK)
    WALL('', '메밀반'); r += [ev(STN)]; WALL(''); r += [ev(STN), ev("w => !attDoc('초등부', w)", WK)]
    page.click('.tab[data-view="stats"]'); r += [page.locator(f'.st-att [data-v="초등부"][data-d="{WK}"]').count()]; page.click('.tab[data-view="att"]'); page.keyboard.press('Control+z'); page.wait_for_timeout(200); r += [ev(STN)]; ev("setSide('a')")
    ok('"모두 지우기"는 옮긴 분 · 카드가 지워진 분에게 적힌 것도 비운다. 한 반만 지우면 그 반만. 현황은 카드가 있는 분만 세고, 되돌리기도 된다', r == [2, 1, None, True, 0, 1], r)

    section('출석부 · 보고서 검토(26차 발견 770~790)')
    ev("setSide('e')"); ev("(() => { DB.att = DB.att.filter(d => d.dept !== '초등부'); DB.reports = DB.reports.filter(r => r.dept !== '초등부'); DB.people.filter(p => p.dept === '초등부').forEach(p => { p.status = '이명'; p.group = '옛반'; }); S.bk = null; reindex(); })()")
    g = fam20("const o = {}; [['보리가','남','들반'],['보리나','여','들반'],['보리다','남','꽃반'],['보리라','여','꽃반']].forEach(([n, s, k], i) => { o['p' + i] = mk(nh(), { name: n, rel: '세대주', sex: s, birth: '2016-01-0' + (i + 1), dept: '초등부', group: k }).id; }); o.old = mk(nh(), { name: '보리옛', rel: '세대주', sex: '남', birth: '2012-01-01', dept: '초등부', group: '들반', status: '보관' }).id; reindex(); LocalStore.push(); return o;")
    LS = ev("lastSunday()"); W = lambda k: ev("k => addDays(lastSunday(), -7 * k)", k); P4 = [g['p%d' % i] for i in range(4)]
    SETA = lambda w, vs: ev("([w, ids, vs]) => { const d = attDoc('초등부', w, true); d.m = {}; ids.forEach((id, i) => { if (vs[i] != null) d.m[id] = vs[i]; }); attClean(d); reindex(); LocalStore.push(); }", [w, P4, vs])
    GETA = lambda w: ev("([w, ids]) => { const d = attDoc('초등부', w); return ids.map(id => d && d.m[id] != null ? d.m[id] : null); }", [w, P4])
    def wk26(w):
        ev("w => { const b = bk(); b.dept = '초등부'; b.mode = 'week'; b.wk = w; b.grp = ''; b.only = ''; S.view = 'att'; render(); }", w)
    def drop26(): ev("() => { DB.reports = DB.reports.filter(r => r.dept !== '초등부' || r.kind === 'cls'); Object.assign(bk().sun, { id: null, ed: false, d: null, dirty: false, date: '', year: 0 }); Object.assign(bk().mon, { id: null, ed: false, d: null, dirty: false }); bk().kind = 'sun'; }")
    HINT = lambda: page.inner_text('#bk-main .bk-hint'); SUM = lambda: ev("[...document.querySelectorAll('#bk-main .btwo table:last-child tbody tr')].map(t => t.innerText.replace(/\\s+/g, ' ').trim())")
    SETA(W(1), [1, 1, 1, 1]); wk26(W(1)); page.click('[data-act="b-go-rep"]'); page.fill('[data-bk="title"]', '지난 주일'); page.keyboard.press('Control+s'); toast('저장했습니다'); SETA(LS, [1, 0, 1, None]); wk26(LS)
    r = [page.inner_text('[data-act="b-go-rep"]')]; page.click('.tab[data-view="rep"]'); r += [page.inner_text('.bk-none')[:60], page.locator('.bsheet').count()]; page.click('#bk-main [data-act="b-sun-open"]'); r += [ev("bk().sun.d.date"), page.input_value('[data-bk="title"]')]
    ok('770: 출석을 마친 주일의 보고서로 바로 간다 — 출석부의 단추 · 보고서 탭 모두 그 주일, 없으면 쓰기 단추. 지난주 보고서가 열리지 않는다', r[0].endswith('보고서 쓰기') and '아직 없습니다' in r[1] and '안 적음 1명' in r[1] + page.inner_text('body') and r[2:] == [0, LS, ''], r)
    page.fill('[data-bk="title"]', '이번 주일'); page.keyboard.press('Control+s'); toast('저장했습니다'); st = "() => [...document.querySelectorAll('#bk-list .bk-sub .bk-row')].find(b => b.textContent.startsWith('초등부')).textContent"; r = [ev(st), '4. 반별 출석 출석부에 안 적음 1명' in page.inner_text('.bsheet >> nth=0')]
    drop26(); SETA(LS, [None] * 4); wk26(LS); page.click('[data-act="b-go-rep"]'); page.fill('[data-bk="title"]', '제목만'); page.click('.bk-hint [data-act="b-go-att"]'); modal('저장'); page.wait_for_selector('.wk-sum'); r += [ev("sunState(sunFind('초등부', lastSunday()))")]; WALL('1'); page.click('.tab[data-view="rep"]'); r += ['출석 없음 → 4' in HINT()]; page.click('[data-act="b-rep-edit"]'); page.fill('[data-bk="preacher"]', '가상'); r += [SUM()[1]]; page.keyboard.press('Control+s'); toast('저장했습니다'); r += [ev("sunFind('초등부', lastSunday()).auto.a"), ev(st)]
    ok('771: 저장된 보고서에 무엇이 남았는지 보인다(안 적음 · 출석 없음). 제목을 먼저 저장하고 출석을 적어도 이어 적으면 출석이 들어온다', r == ['초등부안 적음 1명', True, '출석 없음', True, '출석 2 2 4 4', [2, 2, 4], '초등부저장됨'], r)
    drop26(); SETA(LS, [1, 1, 0, 1]); YM = LS[:7]; WI = ev("([ym, w]) => monSuns(ym).indexOf(w)", [YM, LS]); ev("ym => { bk().dept = '초등부'; bk().kind = 'mon'; S.view = 'rep'; render(); return ACT['b-mrep-open']({ dataset: { ym } }); }", YM); MW = lambda: ev("i => { const w = bk().mon.d.w[i]; return [w.m, w.f, w.t, w.r]; }", WI)
    r = [MW()]; SETA(LS, [None] * 4); page.click('[data-act="b-mrep-pull"]'); r += [MW()]; page.fill(f'[data-bk="w|{WI}|t"]', '4'); page.fill(f'[data-bk="w|{WI}|r"]', '4'); SETA(LS, [1, None, None, None]); page.click('[data-act="b-mrep-pull"]'); r += [MW()[2:], '직접 적으신 수를 그대로' in page.inner_text('#toast')]
    ok('772: 출석부를 비우고 다시 가져오면 월별에서도 비고, 직접 적은 출석 수는 다 적지 않은 출석부가 덮지 않는다', r == [['1', '2', '3', '4'], ['', '', '', ''], ['4', '4'], True], r)
    page.fill(f'[data-bk="w|{WI}|n"]', '1명'); r = [ev("monCalc(bk().mon.d).sn")]; page.fill(f'[data-bk="w|{WI}|m"]', '3'); page.fill(f'[data-bk="w|{WI}|f"]', '3'); page.fill(f'[data-bk="w|{WI}|r"]', '6'); r += ['합계보다 많습니다' in page.inner_text('#mon-chk')]; ev("() => { bk().mon.dirty = false; ACT['b-rep-cancel'](); }"); drop26()
    wk26(LS); ev("ACT['b-go-rep']({ dataset: { date: lastSunday() } })"); page.wait_for_selector('[data-bk="tr"]'); [page.fill(f'[data-bk="{k}"]', v) for k, v in [('tr', '5'), ('ta', '4'), ('tb', '3'), ('newc|0|n', '보리새')]]; r += [page.inner_text('#sun-tc'), page.inner_text('#sun-nc')]; ev("ACT['b-rep-print']()"); page.wait_for_timeout(150); r += [ev("getComputedStyle(document.querySelector('#print .chk')).display") if False else page.locator('#print .chk').count() > 0]; page.fill('[data-bk="tb"]', '1'); r += [page.inner_text('#sun-tc')]
    ok('785: "1명"도 셈에 들어가고, 서로 맞지 않는 인원 · 구분을 고르지 않은 새친구를 그 자리에서 알린다', r == ['1', True, '확인: 재적 5명 · 출석과 결석을 더하면 7명', '확인: 구분을 고르지 않은 1명은 세지 않았습니다', True, ''], r); ev("() => { document.querySelector('#print').innerHTML = ''; bk().sun.dirty = false; ACT['b-rep-cancel'](); }")
    ev("() => { bk().mode = 'cls'; S.view = 'att'; render(); }"); GR = "o => [o.p0, o.p1, o.old].map(id => IDX.person.get(id).group)"; setv('[data-cln="%d"]' % ev("clsAll('초등부').findIndex(x => x.n === '들반')"), '산반'); toast('들반 → 산반'); r = [ev(GR, g)]; page.click('[data-act="b-cl-del"][data-i="%d"]' % ev("clsAll('초등부').findIndex(x => x.n === '산반')")); r += ['2명' in page.inner_text('#modal')]; modal('지우기'); toast('지웠습니다'); r += [ev(GR, g)]
    ok('773: 반 이름을 바꾸거나 지워도 편성 화면에 없는 분(보관 · 이명)의 교적은 그대로', r == [['산반', '산반', '들반'], True, ['', '', '들반']], r)
    ev("o => { IDX.person.get(o.p0).group = IDX.person.get(o.p1).group = '들반'; clsPut('초등부', [{ n: '들반', t: '가이전' }, { n: '꽃반', t: '' }]); reindex(); }", g); drop26(); [SETA(W(k), [0, 1, 1, 1]) for k in (3, 2, 1)]; SETA(W(4), [1, 1, 1, 1]); SETA(LS, [0, 1, 1, 1]); OPEN = lambda w: (wk26(w), page.click('[data-act="b-go-rep"]'), page.wait_for_selector('.bsheet'))
    OPEN(LS); page.fill(f'[data-bk="lng|{g["p0"]}|act"]', '보호자 통화'); page.keyboard.press('Control+s'); toast('저장했습니다'); r = [ev("sunFind('초등부', lastSunday()).auto.lng.map(x => x.weeks)")]; SETA(W(1), [1, 1, 1, 1]); ev("renderRep()"); r += ['장기결석자 1명 → 0명' in HINT()]; page.click('.bk-hint [data-act="b-sun-redo"]'); toast('저장했습니다'); r += [ev("(() => { const r = sunFind('초등부', lastSunday()); return [r.auto.lng.length, r.care.map(x => [x.n, x.act])]; })()"), '바뀌었습니다' in HINT()]
    ok('774: 앞 주의 출석을 뒤늦게 바로잡으면 장기결석자도 고칠 수 있다(보는 중에 한 번에). 적어 둔 조치는 "심방 · 연락 필요"로 남는다', r == [[4], True, [0, [['보리가', '보호자 통화']]], False], r)
    drop26(); OPEN(W(1)); page.keyboard.press('Control+s'); toast('저장했습니다'); ev("clsPut('초등부', [{ n: '들반', t: '가새봄' }, { n: '꽃반', t: '' }])"); OPEN(LS); r = [page.input_value('[data-bk="tch|들반"]'), ev("sunFind('초등부', addDays(lastSunday(), -7)).tch['들반']")]
    ev("() => { const r = sunFind('초등부', addDays(lastSunday(), -7)); r.pray = '보리기도'; r.nx = ['', '', '', '']; }"); page.click('[data-act="b-sun-copy"]'); r += [page.input_value('[data-bk="pray"]')]
    ok('775 · 786: 새 보고서의 담임은 지금 편성의 담임(낸 보고서는 그대로). 지난주 가져오기에 기도인도도 들어온다', r == ['가새봄', '가이전', '보리기도'], r)
    page.fill('[data-bk="title"]', '적는 중'); before = SUM()[1]; SETA(LS, [0, 0, 1, 1]); ev("bookRefresh()"); r = [before == SUM()[1], '적는 동안' in HINT() and '출석 3 → 2' in HINT(), page.input_value('[data-bk="title"]')]; ev("ACT['b-rep-print']()"); page.wait_for_timeout(150); r += [ev("[...document.querySelectorAll('#print .btwo table:last-child tbody tr')][1].textContent.replace(/\\s+/g, '')") == before.replace(' ', '')]; ev("document.querySelector('#print').innerHTML = ''"); page.keyboard.press('Control+s'); toast('저장했습니다'); r += [ev("sunFind('초등부', lastSunday()).auto.a[2]")]; page.click('.bk-hint [data-act="b-sun-redo"]'); toast('저장했습니다'); r += [ev("sunFind('초등부', lastSunday()).auto.a[2]")]
    ok('778: 적는 동안 출석이 바뀌면 알리고, 화면 · 인쇄 · 저장의 숫자는 늘 같다', r == [True, True, '적는 중', True, 3, 2], r)
    page.click('[data-act="b-rep-edit"]'); page.fill('[data-bk="title"]', '되살릴까'); ev("DB.reports = DB.reports.filter(r => !(r.kind === 'sun' && r.dept === '초등부' && r.date === lastSunday()))"); page.keyboard.press('Control+s'); page.wait_for_selector('#modal:not([hidden])'); r = [page.inner_text('#modal h2')]; modal('다시 만들기'); r += [toast('저장했습니다')]; page.click('[data-act="b-rep-edit"]'); ev("() => { const r = sunFind('초등부', lastSunday()), n = clone(r); n.upAt = '2099-01-01T00:00:00.000Z'; n.upBy = '가상 동료'; DB.reports = [...DB.reports.filter(x => x.id !== r.id), n]; }"); page.click('[data-act="b-rep-del"]'); page.wait_for_selector('#modal:not([hidden])'); r += ['가상 동료' in page.inner_text('#modal')]; modal('취소'); r += [ev("!!sunFind('초등부', lastSunday())")]; page.click('[data-act="b-rep-cancel"]')
    ok('779: 다른 분이 지운 보고서를 모르고 되살리지 않고, 다른 분이 고친 보고서를 지울 때 알린다', r == ['다른 분이 지운 보고서입니다', True, True, True], r)
    drop26(); SETA(LS, [None] * 4); wk26(LS); ev("() => { window.__p = LocalStore.push; LocalStore.push = () => Promise.reject(new Error('x')); }"); WALL('1'); r = [toast('저장하지 못해 되돌렸습니다'), GETA(LS)]; WB(P4[0], 1); page.wait_for_timeout(300); r += [GETA(LS)[0]]; ev("() => { LocalStore.push = window.__p; }"); WB(P4[0], 1); r += [GETA(LS)[0]]
    ok('776: 저장하지 못한 출석은 되돌리고 알린다(저장되지 않은 숫자가 보고서 · 인쇄에 섞이지 않는다)', r == [True, [None] * 4, None, 1], r)
    WALL('1'); page.wait_for_timeout(200); ev("([w, id]) => { attDoc('초등부', w).m[id] = 0; }", [LS, P4[1]]); page.keyboard.press('Control+z'); page.wait_for_timeout(200); r = [GETA(LS), '바뀐 1명은 그대로' in page.inner_text('#toast')]; WALL('1'); page.click('[data-act="b-mon"][data-d="-1"]'); page.keyboard.press('Control+z'); page.wait_for_timeout(150); r += [GETA(LS)]
    ok('777: 되돌리기는 그 사이 다른 분이 고친 칸을 지우지 않고, 다른 주로 옮기면 끝난다', r == [[1, 0, None, None], True, [1, 0, 1, 1]], r)
    SETA(W(2), [1, 1, 1, 1]); SETA(W(1), [0, 1, 1, 1]); SETA(LS, [0, 1, 1, 1]); wk26(W(2)); T1 = page.inner_text('#att-table'); wk26(LS); r = ['주째' in T1, '2주째' in page.inner_text('#att-table')]; page.click('.tab[data-view="stats"]'); r += ['3주 이상 결석' in page.inner_text('.st-todo')]
    ok('780: 연속 결석은 고른 주일까지만 세고, 현황의 말은 "3주 이상 결석"', r == [False, True, True], r)
    ev("o => { IDX.person.get(o.p3).dept = '중고등부'; reindex(); }", g); wk26(LS); BAR = lambda: page.inner_text('.wk-sum').replace('\n', ' '); r = ['모두 4명' in BAR() and '옮긴 분 1명 포함' in BAR()]; ev("o => { o.ids.slice(0, 3).forEach(id => { IDX.person.get(id).status = '이명'; }); reindex(); drawAtt(); }", {'ids': P4}); r += [page.locator('.wk-sum').count(), page.locator('.wk-p').count()]; ev("o => { o.ids.forEach(id => { const p = IDX.person.get(id); p.status = '재적'; p.dept = '초등부'; }); reindex(); drawAtt(); }", {'ids': P4})
    ok('781: 맨 위의 숫자는 옮긴 분까지("모두 지우기"가 지우는 범위와 같다). 재적이 0명이어도 그 주의 기록이 보인다', r == [True, 1, 4], r)
    ev("() => { DB.att = DB.att.filter(d => d.dept !== '초등부'); }"); SETA(W(3), [1, 1, 1, None]); SETA(W(2), [1, None, None, None]); SETA(LS, [1, 1, 1, 0]); wk26(W(2)); WALL('0'); page.wait_for_selector('#modal:not([hidden])'); r = [page.inner_text('#modal .late')]; modal('비워 두기'); page.wait_for_timeout(200); r = [GETA(W(2)), r[0] == '보리라']
    ok('782: 뒤늦게 등록한 학생은 지난 주의 "나머지 결석"에 넣을지 묻는다', r == [[1, 0, 0, None], True], r)
    wk26(LS); page.click('#att-grps [data-g="들반"]'); ev("() => { ACT['b-att-print'](); }"); page.wait_for_timeout(150); r = ['초등부 들반 출석부' in page.inner_text('#print')]; ev("document.querySelector('#print').innerHTML = ''"); page.click('[data-act="b-mode"][data-k="cls"]'); ev("() => { ACT['b-att-print'](); }"); page.wait_for_timeout(150); t = page.inner_text('#print'); r += ['반 편성표' in t and all(n in t for n in ['보리가', '보리나', '보리다', '보리라'])]; ev("document.querySelector('#print').innerHTML = ''")
    ok('783: 한 반만 골라 인쇄하면 제목에 그 반이 적히고, 반 편성에서는 편성표가 모든 반으로 나온다', r == [True, True], r)
    ev("o => { const p = IDX.person.get(o.p1); p.name = '보리가'; p.birth = '2015-03-03'; reindex(); }", g); wk26(LS); r = [ev("[...document.querySelectorAll('.wk-p b')].map(b => b.textContent)"), ev("sunAuto('초등부', lastSunday()).cls.find(c => c.g === '들반').here")]
    ok('784: 이름이 같은 두 분에게만 태어난 해를 붙인다', sorted(r[0]) == ['보리가(15년생)', '보리가(16년생)', '보리다', '보리라'] and r[1] == ['보리가(16년생)', '보리가(15년생)'] or sorted(r[1]) == ['보리가(15년생)', '보리가(16년생)'], r)
    SETA(LS, [0, 1, 1, None]); wk26(LS); r = [page.locator('.wk-p.n').count()]; WB(P4[3], 1); r += [page.inner_text('.wk-do b')]; r += [page.locator('.wk-p.x').count()]; page.click('[data-act="b-go-rep"]'); page.fill(f'[data-bk="why|{P4[0]}"]', '감기'); page.click(f'[data-act="b-care"][data-pid="{P4[0]}"]'); page.fill(f'[data-bk="why|{P4[0]}"]', '독감'); r += [ev("bk().sun.d.care.map(x => [x.c, x.why])")]; page.click(f'[data-act="b-care"][data-pid="{P4[0]}"]'); r += [ev("bk().sun.d.care.map(x => x.n || '')")]
    ok('안 적은 분만 · 결석한 분만 모아 보고, 결석한 분을 "연락"으로 심방 · 연락 표에 담는다(이름 · 반 · 사유만, 사유를 고치면 함께)', r == [1, '모두 적었습니다.', 1, [['들반', '독감']], ['']], r); ev("() => { bk().sun.dirty = false; ACT['b-rep-cancel'](); }")
    page.set_viewport_size({'width': 390, 'height': 844}); wk26(LS); page.click('[data-act="b-go-rep"]'); page.keyboard.press('Control+s'); toast('저장했습니다'); page.click('[data-act="b-rep-edit"]'); IN = "() => [...document.querySelectorAll('.bk-btns .btn')].filter(b => b.offsetWidth).map(b => [b.textContent, b.getBoundingClientRect().right <= innerWidth])"; r = [ev(IN), ev("Math.max(...[...document.querySelectorAll('.bsheet')].map(x => x.getBoundingClientRect().right)) <= innerWidth")]; ev("document.querySelector('.bk-wrap').scrollTop = 1500"); r += [ev("(() => { const b = document.querySelector('[data-act=\"b-rep-save\"]').getBoundingClientRect(); return b.top >= 0 && b.bottom < innerHeight; })()")]; page.click('[data-act="b-more"]'); r += [page.locator('#pop-menu button').all_inner_texts()]; page.click('#pop-menu button:has-text("취소")'); page.set_viewport_size({'width': 1440, 'height': 900})
    ok('787: 휴대폰에서 저장 · 인쇄가 늘 보이고, 종이를 옆으로 밀지 않고 적는다. 나머지 단추는 더보기', r == [[['인쇄', True], ['저장', True], ['더보기', True]], True, True, ['지난주에서 가져오기', '지우기', '취소']], r)
    ev("document.querySelector('#print').innerHTML = '<div class=bprint><span class=gw>x</span></div>'"); page.emulate_media(media='print'); WS = ev("getComputedStyle(document.querySelector('#print .gw')).whiteSpace"); page.emulate_media(media='screen'); ev("document.querySelector('#print').innerHTML = ''")
    r = [ev("$$('.bft').some(x => /\\d \\/ \\d/.test(x.textContent))"), WS == 'normal', ev("(() => { S.view = 'att'; bk().mode = 'month'; bk().grp = ''; const t = attPrintHTML(); bk().mode = 'week'; return (t.match(/<thead>/g) || []).length; })()") == 2]
    ok('788 · 789: 긴 사유는 인쇄에서 줄을 바꾸고, 화면의 고정된 쪽수를 없앴다. 출석부는 반마다 표의 머리가 되풀이된다', r == [False, True, True], r)
    ev("() => { const h = newHouse(); DB.houses.push(h); for (let i = 0; i < 40; i++) DB.people.push(Object.assign(P0(), { id: 'bori' + i, hid: h.id, name: '보리줄' + String(i).padStart(2, '0'), rel: '아들', dept: '초등부', group: '줄반', sex: '남' })); reindex(); }"); wk26(LS); page.click('[data-act="b-mode"][data-k="month"]'); page.click('#att-table .lk[data-mid="bori37"]'); page.wait_for_function("() => S.view === 'card'"); page.click('.tab[data-view="att"]'); page.wait_for_timeout(200); r = ev("(() => { const t = document.querySelector('#att-table .lk[data-mid=\"bori37\"]').getBoundingClientRect(), w = document.querySelector('#att-sheet').getBoundingClientRect(); return [document.activeElement.dataset.mid, t.top >= w.top && t.bottom <= w.bottom]; })()")
    ok('790: 이름을 눌러 교적을 보고 돌아오면 그 학생의 줄로', r == ['bori37', True], r); ev("setSide('a')")

    section('출석부 이름 칸 · 결석 사유 · 보고서 (2026-12-24 · 12-26 교역자)')
    ev("() => { DB.people = DB.people.filter(p => !p.id.startsWith('bori')); S.bk = null; setSide('e'); reindex(); }")
    g = fam20("const h = nh(), o = {}; ['가', '나', '다'].forEach((n, i) => { o['p' + i] = mk(h, { name: '귀리' + n, rel: '아들', sex: i ? '여' : '남', dept: '초등부', group: '귀리반' }, i).id; }); DB.att = DB.att.filter(d => d.dept !== '초등부'); DB.reports = DB.reports.filter(r => r.dept !== '초등부'); const ls = lastSunday(); [4, 3, 2, 1].forEach(k => DB.att.push({ id: attId('초등부', addDays(ls, -7 * k)), dept: '초등부', date: addDays(ls, -7 * k), m: { [o.p1]: 0, [o.p2]: 1 } })); DB.reports.push(Object.assign(SUN0(), { id: sunId('초등부', addDays(ls, -7)), dept: '초등부', date: addDays(ls, -7), writer: '가상 전도사', mc: '가상 인도', preacher: '가상 설교', notice: '가상 광고', nx: ['다음 설교', '', '다음 기도', ''], upAt: 'x' })); reindex(); bk().dept = '초등부'; bk().mode = 'week'; bk().grp = '귀리반'; S.view = 'att'; render(); return o;")
    TL = lambda i: f'.wk-p[data-pid="{g["p" + str(i)]}"]'; CL = lambda i: ev("s => document.querySelector(s).className", TL(i)); AT3 = lambda: ev("o => { const d = attDoc('초등부', lastSunday()); return ['p0', 'p1', 'p2'].map(k => (d ? d.m[o[k]] : null) ?? null); }", g)
    page.click('.wk-do [data-act="b-wk-all"]'); r = [AT3()]; page.click(TL(1)); r += [AT3(), CL(1), page.inner_text('.wk-abs h3'), '5주째' in page.inner_text('.ab')]; page.click(TL(0)); page.click(TL(0)); r += [AT3()]; page.click(TL(0)); page.click(TL(0)); r += [AT3(), '1/3' in page.inner_text('.att-tab.on')]
    ok('주별 적기: "모두 출석" 뒤에 빠진 분만 누른다. 누를 때마다 ○ → 결석 → 빈칸, 3주를 넘겨 빠진 분은 오른쪽 맨 위에', r == [[1, 1, 1], [1, 0, 1], 'wk-p x', '먼저 연락할 분 · 3주 넘게 결석', True, [None, 0, 1], [0, 0, 1], True], r)
    page.fill(f'[data-attw="{g["p0"]}"]', '여행'); page.click(TL(2)); page.wait_for_timeout(500); r = [AT3(), ev("o => attWhy('초등부', lastSunday(), o.p0)", g), ev("o => JSON.parse(localStorage.getItem(LocalStore.KEY)).att.find(d => d.dept === '초등부' && d.date === lastSunday()).w[o.p0]", g)]; ev("() => { LocalStore.push0 = LocalStore.push; LocalStore.push = () => Promise.reject(new Error('x')); }"); page.fill(f'[data-attw="{g["p1"]}"]', '아픔'); page.keyboard.press('Tab'); r += [toast('결석 사유를 저장하지 못했습니다'), ev("o => attWhy('초등부', lastSunday(), o.p1)", g)]; ev("() => { LocalStore.push = LocalStore.push0; }"); page.click(TL(2)); page.click(TL(2))
    ok('결석 사유는 출석부에서 바로 적고, 적자마자 다른 이름을 눌러도 그 누름이 먹는다. 저장하지 못하면 되돌리고 알린다', r == [[0, 0, 0], '여행', '여행', True, ''], r)
    r = ev("(() => { const q = document.querySelector('.wk-g'), h = q.querySelector('header').getBoundingClientRect(), p = q.querySelector('.wk-p').getBoundingClientRect(), b = q.getBoundingClientRect(); return [getComputedStyle(q).borderTopWidth, h.height, p.height, p.left >= b.left && p.right <= b.right, q.querySelector('.wk-n').textContent, document.querySelectorAll('.wk-g').length]; })()")
    ok('반마다 테두리 있는 상자 하나: 머리에 출석 수, 이름은 한 줄에 한 분(PC에서 32px)', r[0] == '1px' and r[1] <= 40 and r[2] == 32 and r[3] and r[4] == '1/3' and r[5] == 1, r)
    page.click('[data-act="b-go-rep"]'); page.wait_for_selector('.bsheet'); V = lambda k: page.input_value(f'.bsheet [data-bk="{k}"]'); r = [V('preacher'), V('mc'), V('pray'), V('notice'), V('title'), V(f'why|{g["p0"]}'), ev("[...document.querySelectorAll('.bk-btns .btn')].map(b => b.textContent).filter(t => t !== '더보기').join('|')"), ev("!!sunFind('초등부', lastSunday())"), page.locator('.fm').count()]
    ok('새 보고서는 종이 양식 하나로 열린다("쉽게 적기" 없음). 지난주에서 가져온 칸과 출석부의 사유가 들어 있고, 저장을 눌러야 남는다', r == ['다음 설교', '가상 인도', '다음 기도', '가상 광고', '', '여행', '지난주에서 가져오기|인쇄|취소|저장', False, 0], r)
    r = [ev("[...document.querySelectorAll('.bsheet h2, .bsheet h3')].length > 0 && [...document.querySelectorAll('.bsheet th')].filter(t => t.textContent === '사회자').length"), page.get_attribute('.bsheet [data-bk="nx|1"]', 'aria-label'), ev("document.querySelector('.bsheet [data-bk=\"nx|1\"]').closest('td').previousElementSibling.textContent")]
    ok('"10. 다음 주 준비"의 사회자 칸은 인도자', r == [0, '다음 주 인도자', '인도자'], r)
    page.fill('.bsheet [data-bk="title"]', '가상 제목'); page.fill(f'.bsheet [data-bk="why|{g["p1"]}"]', '학업'); page.click('.bk-btns [data-act="b-rep-save"]'); r = [toast('저장했습니다'), ev("o => { const r = sunFind('초등부', lastSunday()); return [r.title, r.why[o.p1], attWhy('초등부', lastSunday(), o.p1)]; }", g)]
    ev("o => { attWhySet('초등부', lastSunday(), o.p0, '가족 여행'); renderSun(); }", g); r += ['결석 사유 1건' in page.inner_text('.bk-hint')]; page.click('[data-act="b-sun-why"]'); page.wait_for_timeout(300); r += [ev("o => sunFind('초등부', lastSunday()).why[o.p0]", g)]
    ok('보고서에서 고친 사유는 출석부에도, 저장한 뒤 출석부에서 고친 사유는 알리고 가져온다', r == [True, ['가상 제목', '학업', '학업'], True, '가족 여행'], r)
    ev("() => { const r = sunFind('초등부', lastSunday()); r.draft = 1; r.ts = ['강솔빛']; r.tx = {}; r.tr = '1'; r.tin = '강솔빛'; renderSun(); }"); r = [page.inner_text('[data-act="b-rep-edit"]')]; page.click('[data-act="b-rep-edit"]'); r += [V('tin')]; page.click('.bk-btns [data-act="b-rep-save"]'); r += [toast('저장했습니다'), ev("sunFind('초등부', lastSunday()).draft || 0"), ev("sunState(sunFind('초등부', lastSunday())) !== '쓰는 중'")]
    ok('전에 "쉽게 적기"로 쓰다 만 보고서도 종이로 이어서 쓰고, 저장하면 마친 것이 된다', r == ['이어서 쓰기', '강솔빛', True, 0, True], r)
    ev("() => { DB.reports = DB.reports.filter(r => r.dept !== '초등부'); DB.att = DB.att.filter(d => d.dept !== '초등부'); DB.people = DB.people.filter(p => !p.name.startsWith('귀리')); S.bk = null; bk().mode = 'week'; reindex(); LocalStore.push(); setSide('a'); render(); }")

    section('세대주가 소천하면 다음 세대주를 묻는다 (2026-12-25 교역자)')
    ev("""window.HD = (rows) => { const h = H0(), m = {}; DB.houses.push(h); rows.forEach(([n, rel, sex, b, x], i) => { const p = Object.assign(P0(), { hid: h.id, name: n, rel, sex, birth: b, ord: i, status: '재적', dept: ADULT, society: '-' }, x || {}); m[n] = p.id; DB.people.push(p); }); reindex(); KINC.key = ''; return Object.assign({ h: h.id }, m); };
      window.HP = h => { KINC.key = ''; const f = famOf(h), o = {}; f.forEach(a => f.forEach(b => { if (a !== b) { const x = kinOf(a.id).find(q => q.p.id === b.id); o[a.id + b.id] = x ? x.term + x.sure.replace('calc', 'ok') : '-'; } })); return o; }; window.HR = h => famOf(h).map(p => p.name + ':' + p.rel).join(' ');""")
    HB = "[['가상갑','세대주','남','1950-01-01'],['가상을','배우자','여','1953-01-01'],['가상병','아들','남','1978-01-01'],['가상정','딸','여','1981-01-01']]"
    def hd_open(v, h, i): ev("a => { closeModal(null); setSide('a'); S.view = 'card'; S.hid = a[0]; S.mid = a[1]; render(); }", [h, i]); page.wait_for_timeout(120)
    a = ev(f"HD({HB})"); hd_open(0, a['h'], a['가상갑']); page.click('[data-act="card-menu"]'); page.wait_for_timeout(100); page.locator('.menu button', has_text='— 소천').first.click(); page.wait_for_selector('#so-date'); modal('소천으로 바꾸기'); page.wait_for_selector('.hd-pick')
    r = [ev("[...document.querySelectorAll('.hd-pick label')].map(l => l.querySelector('b').textContent + (l.querySelector('input').checked ? '*' : ''))")]; modal('세대주 바꾸기'); r += [toast('이제 가상을님이 세대주입니다'), ev("h => HR(h)", a['h']), ev("h => houseName(h)", a['h']), ev("i => IDX.person.get(i).status", a['가상갑'])]
    ok('정리 ▾ → 소천: 배우자가 미리 골라져 있고, 바꾸면 아내가 세대주 · 남편은 ✝ 배우자로 남는다', r == [['가상을*', '가상병', '가상정'], True, '가상을:세대주 가상갑:배우자 가상병:아들 가상정:딸', '가상을', '소천'], r)
    a = ev(f"HD({HB})"); hd_open(0, a['h'], a['가상갑']); page.click('[data-act="edit"]'); page.select_option(f'[data-b="p|{a["가상갑"]}|status"]', '소천'); page.click('[data-act="save"]'); page.wait_for_selector('.hd-pick'); modal('그대로 두기'); page.wait_for_timeout(200)
    r = [ev("h => HR(h)", a['h']), ev('S.editing')]; page.click('[data-act="card-menu"]'); page.wait_for_timeout(100); page.locator('.menu button', has_text='세대주 바꾸기').click(); page.wait_for_selector('.hd-pick'); page.locator('.hd-pick label', has_text='가상병').click(); modal('세대주 바꾸기'); page.wait_for_timeout(300); r += [ev("h => HR(h)", a['h'])]
    ok('카드에서 고쳐 저장해도 묻고, "그대로 두기"는 아무것도 바꾸지 않는다. 나중에 정리 ▾ → "세대주 바꾸기"에서 아들을 고를 수 있다', r == ['가상갑:세대주 가상을:배우자 가상병:아들 가상정:딸', False, '가상병:세대주 가상갑:부 가상을:모 가상정:자매'], r)
    a = ev(f"HD({HB})"); ev("a => { S.view = 'roster'; render(); S.r.picked.clear(); S.r.picked.add(a['가상갑']); drawRoster(); }", a)
    page.evaluate("() => { $('#bk-key').value = 'status'; $('#bk-key').dispatchEvent(new Event('change', { bubbles: true })); const v = $('#bk-val'); v.value = '소천'; v.dispatchEvent(new Event('change', { bubbles: true })); window.hdP = ACT['r-bulk'](); }"); page.wait_for_selector('#modal:not([hidden])'); modal('바꾸기'); page.wait_for_selector('.hd-pick'); modal('세대주 바꾸기'); page.wait_for_timeout(300)
    r = [ev("h => HR(h)", a['h'])]; page.click('#r-undo'); page.wait_for_timeout(300); r += [ev("h => HR(h)", a['h'])]
    ok('명단에서 한꺼번에 소천으로 바꿔도 묻고, "되돌리기"로 관계까지 돌아온다', r == ['가상을:세대주 가상갑:배우자 가상병:아들 가상정:딸', '가상갑:세대주 가상을:배우자 가상병:아들 가상정:딸'], r)
    r = ev("""(() => { const B = [['ㄱ남편','세대주','남','1950-01-01'],['ㄱ아내','배우자','여','1953-01-01'],['ㄱ큰아','아들','남','1978-01-01'],['ㄱ작은','딸','여','1981-01-01'],['ㄱ며늘','며느리','여','1980-01-01'],['ㄱ손주','손자','남','2008-01-01'],['ㄱ시엄','모','여','1925-01-01'],['ㄱ장모','장모','여','1928-01-01'],['ㄱ시동','형제','남','1955-01-01'],['ㄱ처제','처제','여','1956-01-01']];
      return ['ㄱ아내', 'ㄱ큰아', 'ㄱ작은'].map(who => { const m = HD(B); IDX.person.get(m['ㄱ며늘']).links = ['s~' + m['ㄱ큰아']]; IDX.person.get(m['ㄱ손주']).pa = m['ㄱ큰아']; reindex(); const b = HP(m.h), z = headSwap(m.h, m[who]), c = HP(m.h); return [Object.keys(b).filter(k => b[k] !== c[k]).length, z.odd.length, HR(m.h)]; }); })()""")
    ok('시어머니 · 장모 · 시동생 · 며느리 · 손주까지 있는 집: 아내 · 아들 · 딸 누가 세대주가 되어도 서로의 사이는 하나도 달라지지 않는다', all(x[:2] == [0, 0] for x in r) and 'ㄱ시엄:시모 ㄱ장모:모 ㄱ시동:배우자의형제 ㄱ처제:자매' in r[0][2] and 'ㄱ며늘:배우자' in r[1][2] and 'ㄱ손주:아들' in r[1][2], r)
    r = ev("""(() => { const m = HD([['ㄴ부','세대주','남','1950-01-01'],['ㄴ큰','아들','남','1978-01-01'],['ㄴ작','딸','여','1981-01-01'],['ㄴ손','손녀','여','2009-01-01']]), z = headSwap(m.h, m['ㄴ큰']), g = IDX.person.get(m['ㄴ손']); const k = HD([['ㄷ부','세대주','남','1980-01-01'],['ㄷ모','배우자','여','1981-01-01', { status: '비교인' }],['ㄷ자','아들','남','2015-01-01']]); const p = IDX.person.get(k['ㄷ부']); p.status = '소천'; const n = headCan(k.h).length, q = headGone(p), all = ME.all, m2 = HD([['ㄹ부','세대주','남','1950-01-01', { status: '소천' }],['ㄹ모','배우자','여','1953-01-01']]); ME.all = false; const d = headGone(IDX.person.get(m2['ㄹ부'])); ME.all = all; return [g.rel, g.note, z.odd.map(x => x.name), n, q, d, headGone(IDX.person.get(m2['ㄹ부']))]; })()""")
    ok('부모를 모르는 손주는 짐작하지 않고 비운 뒤 기타에 남기고 · 비교인과 미성년자만 남은 집은 묻지 않고 · 부서 계정에는 묻지 않는다', r == ['', 'ㄴ부님의 손녀', ['ㄴ손'], 0, False, False, True], r)
    ev("(() => { const hs = new Set(DB.people.filter(p => /^(가상[갑을병정]|[ㄱㄴㄷㄹ].)/.test(p.name)).map(p => p.hid)); DB.people = DB.people.filter(p => !hs.has(p.hid)); DB.houses = DB.houses.filter(h => !hs.has(h.id)); if (S.r) S.r.picked.clear(); S.hid = S.mid = null; reindex(); S.view = 'card'; render(); return commit(); })()")
    section('휴대폰의 뒤로가기 (2026-12-25 교역자: "뒤로가기 버튼을 누르니까 앱이 꺼져요")')
    page.set_viewport_size({'width': 390, 'height': 844}); ev("() => { setSide('a'); S.r = null; return goHome(); }"); page.wait_for_timeout(200); BK = lambda: (ev("() => { history.back(); }"), page.wait_for_timeout(350)); AT = lambda: ev("[S.view, !!S.hid, $('#app').hidden]"); L0 = page.url
    page.click('#list-body .li >> nth=2'); page.wait_for_timeout(200); r = [AT()]; BK(); r += [AT(), page.locator('.split.has-card').count()]; BK(); r += [AT(), page.inner_text('#toast'), ev("NAV.h")]
    ok('카드를 열고 뒤로가기를 누르면 목록으로, 첫 화면에서는 한 번 더 누르면 닫힌다고 알린다', r == [['card', True, False], ['card', False, False], 0, ['card', False, False], '한 번 더 누르면 교적부를 닫습니다.', 0], r)
    page.click('.tab[data-view="roster"]'); page.wait_for_selector('#r-table tbody tr'); ev("document.querySelector('.sheet').scrollTop = 0"); page.click('#r-table [data-act="r-open"] >> nth=3'); page.wait_for_function("() => S.view === 'card' && S.hid"); page.wait_for_timeout(200); r = [ev("NAV.a.length")]; BK(); r += [AT()[0]]; page.click('.tab[data-view="stats"]'); page.wait_for_timeout(200); BK(); r += [AT()[0]]; BK(); r += [AT()[:2]]
    ok('명단에서 연 카드는 명단으로, 다른 탭은 바로 앞 탭으로, 마지막은 첫 화면', r == [3, 'roster', 'roster', ['card', False]], r)
    page.click('#list-body .li >> nth=2'); page.wait_for_timeout(200); ev("() => { confirmBox('시험', '<p>창</p>', '네'); }"); BK(); r = [page.locator('#modal:not([hidden])').count(), AT()[:2]]; ev("ACT.edit()"); page.wait_for_timeout(150); BK(); r += [ev("S.editing"), AT()[:2]]; ev("ACT.edit()"); page.wait_for_timeout(150); ev("() => { S.dirty = true; history.back(); }"); page.wait_for_selector('#modal:not([hidden])'); modal('계속 적기'); page.wait_for_timeout(300); r += [ev("S.editing")]; ev("() => { history.back(); }"); page.wait_for_selector('#modal:not([hidden])'); modal('버리기'); page.wait_for_timeout(300); r += [ev("S.editing"), AT()[:2]]; BK(); r += [AT()[:2]]
    ok('열린 창은 창만 닫고, 고치던 카드는 고치기만 그만둔다(적은 것이 있으면 먼저 묻는다). 그 뒤의 뒤로가기도 그대로 듣는다', r == [0, ['card', True], False, ['card', True], True, False, ['card', True], ['card', False]], r)
    page.click('#list-body .li >> nth=2'); page.wait_for_timeout(200); page.click('[data-act="back"]'); page.wait_for_timeout(200); BK(); r = [AT()[:2], '한 번 더' in page.inner_text('#toast'), ev("NAV.h"), page.url == L0, ev("JSON.stringify(history.state)")]
    ok('"‹ 목록"으로 돌아온 뒤에는 닫았던 카드가 다시 열리지 않고 바로 닫을지 알린다. 주소 · 기록에는 숫자뿐', r[:4] == [['card', False], True, 0, True] and r[4] in ('null', None, '{"n":0}'), r); page.set_viewport_size({'width': 1440, 'height': 900})

    section('휴대폰의 카드 · 명단을 간추린다 (2026-12-25 교역자: "모바일로 보니까 되게 난잡하네요")')
    page.set_viewport_size({'width': 390, 'height': 844}); ev("() => { S.r = null; const p = DB.people.find(p => p.dept === '장년부' && p.rel === '세대주' && p.status === '재적' && famOf(p.hid).length >= 3); return openHouse(p.hid, p.id); }"); page.wait_for_timeout(300)
    GEO = "() => { const t = s => Math.round(document.querySelector(s).getBoundingClientRect().top - document.querySelector('.kform').getBoundingClientRect().top), all = [...document.querySelectorAll('.kform>*,.kform .kwx>*,.kmng>*')].filter(x => !x.classList.contains('kwx')).map(x => x.getBoundingClientRect()); let hit = 0; all.forEach((a, i) => all.forEach((b, j) => { if (i < j && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2) hit++; })); return [hit, t('.kmng'), t('.kfam'), t('.kinblk'), document.documentElement.scrollWidth <= innerWidth, Math.round(document.querySelector('.blk-head h2').getBoundingClientRect().height) < 30]; }"
    g1 = ev(GEO); page.click('[data-act="edit"]'); page.wait_for_timeout(200); g2 = ev(GEO); page.click('[data-act="cancel"]'); ev("() => { const p = DB.people.find(p => p.dept === '중고등부' && p.status === '재적' && !noCard(p)); return openHouse(p.hid, p.id); }"); page.wait_for_timeout(300); g3 = ev(GEO)
    ok('카드: 칸이 서로 겹치지 않고, 볼 때 · 고칠 때 자리가 같으며, 제목은 한 줄(교육부 카드의 학교 · 직장 두 칸도)', g1 == g2 and g1[0] == 0 and g1[4:] == [True, True] and g3[0] == 0 and g3[4:] == [True, True], [g1, g2, g3])
    BX = lambda: ev("[...document.querySelectorAll('.card-actions .btn')].map(b => [b.textContent, Math.round(b.getBoundingClientRect().left)])"); b1 = BX(); page.click('[data-act="edit"]'); page.wait_for_timeout(100); b2 = BX(); page.click('[data-act="cancel"]')
    ok('카드의 단추 차례: 인쇄 · 수정 · 정리, 고칠 때는 수정 자리에 저장 · 정리 자리에 취소', [x[0] for x in b1] == ['인쇄', '수정', '정리 ▾'] and [x[0] for x in b2][1:] == ['저장', '취소'] and [x[1] for x in b1] == [x[1] for x in b2], [b1, b2])
    page.click('.tab[data-view="roster"]'); page.wait_for_selector('#r-table tbody tr'); VIS = lambda: ev("[...document.querySelectorAll('#r-filters>*')].filter(x => x.offsetWidth).length"); r = [VIS(), ev("[...document.querySelectorAll('.page-head .btn')].filter(x => x.offsetWidth && x.id !== 'r-undo').map(x => x.textContent)")]; page.click('.r-fx'); r += [VIS()]; page.select_option('#r-filters [data-f="sex"]', '여'); r += [page.inner_text('.r-fx')]; page.click('.r-fx'); page.click('.r-more'); r += [VIS(), page.locator('#pop-menu button').all_inner_texts()]; page.keyboard.press('Escape'); ev("() => { S.r = null; return goHome(); }"); page.set_viewport_size({'width': 1440, 'height': 900})
    ok('명단: 이름 찾기 · 소속 · "거르기 · 정렬"만 보이고 누르면 펴진다. 인쇄 · 엑셀은 "더 보기"에', r == [3, ['수정', '더 보기'], 12, '거르기 · 정렬 (1) ▴', 3, ['교적 카드로 인쇄', '명단 인쇄', '엑셀로 받기', '엑셀로 받는 꼴 고르기']], r)

    section('반 편성: 점선 상자를 눌러 · 끌어다 놓아 (2026-12-23 교역자)')
    g = fam20("const o = {}; ['가','나','다','라'].forEach((c, i) => { o['p' + i] = mk(nh(), { name: '도토리' + c, rel: '세대주', sex: '남', birth: '2016-01-0' + (i + 1), dept: '초등부', group: '' }).id; }); clsPut('초등부', [...clsOf('초등부').filter(x => x.n !== '빈반'), { n: '빈반', t: '' }]); reindex(); LocalStore.push(); return o;")
    ev("setSide('e')"); page.set_viewport_size({'width': 1440, 'height': 3000}); ev("() => { const b = bk(); b.dept = '초등부'; b.mode = 'cls'; b.pick.clear(); S.view = 'att'; render(); }"); GRPS = "o => [o.p0, o.p1, o.p2, o.p3].map(id => IDX.person.get(id).group)"; Z = '.cl-card[data-g="빈반"] .cl-zone'
    r = ['눌러서 고르세요' in page.inner_text(Z)]; page.click(Z); page.wait_for_selector('#modal .cl-dlg'); page.click(f'#modal .cl-l:has(input[value="{g["p0"]}"])'); modal('넣기'); page.wait_for_timeout(200); r += [ev(GRPS, g), page.inner_text(Z)]
    page.click(f'#cl-none .cl-p[data-pid="{g["p1"]}"]'); r += [page.inner_text(Z)]; page.click(Z); page.wait_for_timeout(200); r += [ev(GRPS, g)]
    page.drag_and_drop(f'#cl-none .cl-p[data-pid="{g["p2"]}"]', '.cl-new'); page.wait_for_selector('#cl-n'); page.fill('#cl-n', '도토리반'); modal('만들기'); page.wait_for_timeout(200); page.click(f'.cl-p[data-pid="{g["p0"]}"]'); page.click('.cl-left .cl-zone'); page.wait_for_timeout(200); r += [ev(GRPS, g)]; page.set_viewport_size({'width': 1440, 'height': 900})
    ok('점선 상자: 누르면 학생을 고르는 창, 이름을 고른 뒤 누르면 그리로, 큰 점선 상자에 끌어다 놓으면 그 학생으로 새 반, 왼쪽 점선 상자는 반에서 빼기', r == [True, ['빈반', '', '', ''], '+ 학생 넣기', '고른 1명 여기로', ['빈반', '빈반', '', ''], ['', '빈반', '도토리반', '']], r)
    SETX = ev("([w, a]) => { DB.att = DB.att.filter(d => !(d.dept === '초등부' && d.date === w)); window.__p = LocalStore.push; let k = 0; LocalStore.push = () => new Promise((_, no) => setTimeout(() => no(new Error('x')), 80 + 60 * k++)); Object.assign(bk(), { mode: 'week', wk: w, grp: '', only: '' }); render(); }", [ev("lastSunday()"), g['p0']])
    [WB(g['p0'], 1) for _ in range(3)]; page.wait_for_timeout(700); r = ev("([w, a]) => { LocalStore.push = window.__p; const d = attDoc('초등부', w); return [d ? d.m[a] ?? null : null, attPend.size]; }", [ev("lastSunday()"), g['p0']]); ok('같은 칸을 잇달아 누르다 모두 저장에 실패하면 맨 처음 저장되어 있던 값으로', r == [None, 0], r); ev("setSide('a')")

    section('이미 저장한 보고서를 바로잡을 때(27차 발견 791~810)')
    ev("setSide('e')"); ev("(() => { DB.att = DB.att.filter(d => d.dept !== '초등부'); DB.reports = DB.reports.filter(r => r.dept !== '초등부'); DB.people.filter(p => p.dept === '초등부').forEach(p => { p.status = '이명'; p.group = '옛반'; }); S.bk = null; reindex(); })()")
    g = fam20("const o = {}; [['수수가','남','들반'],['수수나','여','들반'],['수수다','남','꽃반'],['수수라','여','꽃반']].forEach(([n, s, k], i) => { o['p' + i] = mk(nh(), { name: n, rel: '세대주', sex: s, birth: '2016-01-0' + (i + 1), dept: '초등부', group: k }).id; }); reindex(); LocalStore.push(); return o;"); P4 = [g['p%d' % i] for i in range(4)]
    SETA = lambda w, vs, ids=None: ev("([w, ids, vs]) => { const d = attDoc('초등부', w, true); d.m = {}; ids.forEach((id, i) => { if (vs[i] != null) d.m[id] = vs[i]; }); attClean(d); reindex(); LocalStore.push(); }", [w, ids or P4, vs]); REP = lambda w, js: ev("([w, js]) => (new Function('r', 'return ' + js))(sunFind('초등부', w))" if False else "([w, k]) => { const r = sunFind('초등부', w); return r && k.split('.').reduce((x, y) => x == null ? x : x[y], r); }", [w, js]); SV = lambda: (page.keyboard.press('Control+s'), toast('저장했습니다'))
    SETA(W(1), [0, 1, 1, 1]); OPEN(W(1)); SV(); r = [REP(W(1), 'auto.r'), ev("w => sunFind('초등부', w).auto.cls.map(c => [c.g, c.reg])", W(1))]
    g['n'] = ev("() => { const h = newHouse(); DB.houses.push(h); const p = Object.assign(P0(), { id: uid(), hid: h.id, name: '수수새', rel: '세대주', sex: '남', birth: '2016-05-05', dept: '초등부', group: '꽃반' }); DB.people.push(p); reindex(); return p.id; }"); ev("o => { IDX.person.get(o.p3).group = '들반'; reindex(); }", g); SETA(LS, [1, 1, 1, 1, 1], P4 + [g['n']]); SETA(W(1), [1, 1, 1, 1]); OPEN(W(1)); r += ['출석 3 → 4' in HINT(), page.locator('.bk-hint button').inner_text()]; page.click('.bk-hint [data-act="b-sun-redo"]'); toast('저장했습니다'); r += [REP(W(1), 'auto.r'), REP(W(1), 'auto.a'), ev("w => sunFind('초등부', w).auto.cls.map(c => [c.g, c.reg])", W(1))]
    ok('791: 지난 출석을 고쳐도 그 주의 재적과 반은 그때 그대로 — 나중에 온 학생 · 옮긴 반이 섞이지 않는다', r == [[2, 2, 4], [['꽃반', 2], ['들반', 2]], True, '새 숫자로 바꿔 저장', [2, 2, 4], [2, 2, 4], [['꽃반', 2], ['들반', 2]]], r)
    drop26(); [SETA(W(k), [0, 1, 1, 1]) for k in (3, 2, 1)]; SETA(W(4), [1, 1, 1, 1]); SETA(LS, [0, 1, 1, 1]); OPEN(LS); K = g['p0']; page.fill(f'[data-bk="why|{K}"]', '여행'); page.click(f'[data-act="b-care"][data-pid="{K}"]'); page.fill('[data-bk="care|0|act"]', '문자발송'); [page.fill(f'[data-bk="lng|{K}|{k}"]', v) for k, v in [('why', '안부확인'), ('act', '가정방문'), ('who', '가담당')]]; SV(); SETA(W(1), [1, 1, 1, 1]); OPEN(LS); page.click('.bk-hint [data-act="b-sun-redo"]'); toast('저장했습니다'); r = [ev("sunFind('초등부', lastSunday()).care.map(x => [x.n, x.why, x.act])")]
    ok('792: 장기결석이 풀려도 따로 적은 연락과 조치가 둘 다 남는다', r == [[['수수가', '여행', '문자발송'], ['수수가', '안부확인', '가정방문']]], r)
    drop26(); OPEN(LS); page.fill(f'[data-bk="why|{K}"]', '감기'); page.click(f'[data-act="b-care"][data-pid="{K}"]'); page.fill('[data-bk="care|0|n"]', '수수나'); r = [page.get_attribute(f'[data-act="b-care"][data-pid="{K}"]', 'aria-pressed')]; page.fill(f'[data-bk="why|{K}"]', '가족행사'); r += [ev("bk().sun.d.care.map(x => [x.n, x.why, x.pid || ''])")]
    ok('793: 연락 표의 이름을 직접 고치면 앞 학생의 사유가 따라오지 않는다', r == ['false', [['수수나', '감기', '']]], r); ev("() => { bk().sun.dirty = false; ACT['b-rep-cancel'](); }")
    drop26(); SETA(LS, [1, 1, 0, 1]); ev("ym => { bk().kind = 'mon'; S.view = 'rep'; render(); return ACT['b-mrep-open']({ dataset: { ym } }); }", LS[:7]); WI = ev("([ym, w]) => monSuns(ym).indexOf(w)", [LS[:7], LS]); MW = lambda: ev("i => { const w = bk().mon.d.w[i]; return [w.m, w.f, w.t]; }", WI); r = [MW()]; page.fill(f'[data-bk="w|{WI}|f"]', '1'); SETA(LS, [1, 0, 0, 0]); page.click('[data-act="b-mrep-pull"]'); r += [MW()]; page.click('[data-act="b-mrep-pull"]'); r += [MW()]
    ok('794: 월별에서 한 칸만 고치면 그 칸만 남고 나머지는 출석부를 따른다. 두 번 가져와도 같다', r == [['1', '2', '3'], ['1', '1', '1'], ['1', '1', '1']], r)
    page.set_viewport_size({'width': 390, 'height': 844}); page.locator('[data-act="b-row"][data-k="acc"][data-d="1"]').scroll_into_view_if_needed(); t0 = ev("$('.bk-wrap').scrollTop"); page.click('[data-act="b-row"][data-k="acc"][data-d="1"]'); page.fill('[data-bk="acc|0|item"]', '간식'); page.fill('[data-bk="acc|0|amt"]', '1000'); r = [t0 > 500 and abs(ev("$('.bk-wrap').scrollTop") - t0) < 900, ev("$$('#mon-sub td')[0].dataset.l")]; page.click('.bk-open'); r += [page.inner_text('.bk-open'), page.is_visible('.bk-open')]; page.set_viewport_size({'width': 1440, 'height': 900})
    ok('804 · 805 · 810: 휴대폰에서 줄을 더해도 그 자리, 소계의 칸 이름이 남고, 펼친 목록은 다시 접을 수 있다', r == [True, '구분', '목록 접기', True], r)
    [page.fill(f'[data-bk="w|0|{k}"]', v) for k, v in [('m', '10'), ('t', '6')]]; page.fill('[data-bk="w|1|n"]', '4원'); page.fill('[data-bk="acc|0|amt"]', '5명'); r = [page.inner_text('#mon-chk').split('\n'), ev("[monCalc(bk().mon.d).sn, monCalc(bk().mon.d).bad]")]
    ok('803 · 806: 맞지 않는 주를 한 줄씩 모두 보인다. 사람 수에는 "명", 금액에는 "원"만', len(r[0]) >= 2 and '1주' in r[0][0] and '2주 새친구' in r[0][1] and r[1] == ['0', 1], r); ev("() => { bk().mon.dirty = false; ACT['b-rep-cancel'](); }")
    drop26(); SETA(W(1), [1, 1, 1, 1]); SETA(LS, [1, 1, 1, 1]); OPEN(W(1)); SV(); OPEN(LS); SV(); SETA(W(1), [1, 1, 1, 0]); OPEN(W(1)); page.click('.bk-hint [data-act="b-sun-redo"]'); toast('저장했습니다'); OPEN(LS); r = ['지난주 출석 4 → 3' in HINT(), REP(LS, 'auto.pv.a')]; page.click('.bk-hint [data-act="b-sun-redo"]'); toast('저장했습니다'); r += [REP(LS, 'auto.pv.a')]
    SETA(LS, [1, 1, 1, 0]); ev("ym => { bk().kind = 'mon'; S.view = 'rep'; render(); return ACT['b-mrep-open']({ dataset: { ym } }); }", LS[:7]); r += ['주일 보고서 4명 · 출석부 3명' in HINT()]; page.click('.bk-hint [data-act="b-sun-open"]'); r += [ev("[bk().kind, repOf(bk().sun.id).date]")]
    drop26(); SETA(W(1), [None] * 4); OPEN(W(1)); page.fill('[data-bk="title"]', '제목만'); SV(); r += [ev("sunPrev('초등부', lastSunday()).a")]
    ok('800 · 801 · 802: 지난주 숫자만 달라져도 고칠 수 있고, 안 적은 지난주는 0명이 아니라 빈칸. 월별에서 출석부와 다른 주일 보고서로 바로 간다', r == [True, 4, 3, True, ['sun', LS], ''], r)
    drop26(); ev("() => { DB.att = DB.att.filter(d => d.dept !== '초등부'); DB.people.find(p => p.name === '수수새').status = '이명'; reindex(); }"); SETA(W(1), [1, 1, 0, None]); SETA(LS, [1, 1, 1, 0]); wk26(W(1)); WALL('0'); page.wait_for_selector('#modal .late'); r = [page.inner_text('#modal .late')]; modal('비워 두기'); page.wait_for_timeout(150); SETA(W(3), [1, None, None, None]); SETA(W(1), [None] * 4); wk26(W(2)); WALL('0'); page.wait_for_timeout(200); r += [page.locator('#modal .late:visible').count(), GETA(W(2))]
    ok('795: 뒤에 온 학생인지 모를 때만 묻고, 거꾸로 몰아 적을 때 기존 학생을 빼지 않는다', r == ['수수라', 0, [0, 0, 0, 0]], r)
    SETA(LS, [None] * 4); wk26(LS); ev("() => { window.__p = LocalStore.push; LocalStore.push = () => new Promise((_, no) => { window.__no = no; }); }"); WALL('1'); page.click('[data-act="b-go-rep"]'); page.fill('[data-bk="title"]', '늦은 실패'); r = [SUM()[1]]; ev("() => { LocalStore.push = window.__p; window.__no(new Error('x')); }"); page.wait_for_timeout(300); r += [SUM()[1], page.input_value('[data-bk="title"]'), ev("document.activeElement.dataset.bk")]
    ok('796: 출석 저장이 늦게 실패하면 쓰던 보고서의 숫자도 거두고, 적던 글은 그대로', r[0].startswith('출석 2 2 4') and not r[1].startswith('출석 2') and r[2:] == ['늦은 실패', 'title'], r)
    SV(); page.click('[data-act="b-rep-edit"]'); page.click('[data-act="b-rep-del"]'); page.wait_for_selector('#modal:not([hidden])'); ev("() => { const r = sunFind('초등부', lastSunday()), n = clone(r); n.title = '동료 재정정'; n.upAt = '2099-02-02T00:00:00.000Z'; DB.reports = [...DB.reports.filter(x => x.id !== r.id), n]; }"); modal('지우기'); r = [toast('또 고쳤습니다'), REP(LS, 'title')]
    ev("() => { bk().sun.dirty = false; ACT['b-rep-cancel'](); }"); page.click('[data-act="b-rep-edit"]'); ev("() => { let k = 0; const p = window.__p; LocalStore.push = function () { return k++ ? p.call(LocalStore) : Promise.reject(new Error('x')); }; }"); page.click('[data-act="b-rep-del"]'); modal('지우기'); r += [toast('지우지 못했습니다'), REP(LS, 'title'), page.locator('.bsheet').count()]; ev("() => { LocalStore.push = window.__p; }")
    ok('798 · 799: 확인 창을 읽는 사이 고쳐진 보고서는 지우지 않고, 지우기에 실패하면 보고서가 그대로 있다', r == [True, '동료 재정정', True, '동료 재정정', 2], r); ev("() => { bk().sun.dirty = false; if (bk().sun.ed) ACT['b-rep-cancel'](); }")
    SETA(W(2), [1, 1, 1, 1]); SETA(W(1), [0, 1, 1, 1]); SETA(LS, [0, 1, 1, 1]); r = []; ev("w => { S.view = 'att'; bk().mode = 'week'; bk().wk = w; render(); }", W(1)); r += [ev("attPrintHTML()") == ev("w => { bk().wk = w; drawAtt(); return attPrintHTML(); }", LS)]
    ev("o => { IDX.person.get(o.p1).name = '수수가'; IDX.person.get(o.p1).birth = '2016-03-03'; IDX.person.get(o.p2).status = IDX.person.get(o.p3).status = '이명'; const d = attDoc('초등부', lastSunday()); delete d.m[o.p3]; reindex(); bk().mode = 'cls'; render(); }", g); r += [sorted(t for t in page.locator('.cl-p').all_inner_texts() if '수수' in t)]; wk26(LS); r += [page.locator('.wk-p').count()]
    ok('807 · 808 · 809: 월 인쇄의 메모는 어느 주를 보고 있었든 같다. 반 편성에서도 이름이 같은 두 분을 구별한다. 옮긴 분은 그 주에 적힌 분만', r[0] and len(r[1]) == 2 and '16.1.1' in r[1][0] and '16.3.3' in r[1][1] and r[2] == 3, r); ev("setSide('a')")

    section('다른 학생과 섞이지 않게 · 그때 명단 끝까지(28차 발견 811~832)')
    ev("setSide('e')"); page.set_viewport_size({'width': 1440, 'height': 900}); ev("(() => { DB.att = DB.att.filter(d => d.dept !== '초등부'); DB.reports = DB.reports.filter(r => r.dept !== '초등부'); DB.people.filter(p => p.dept === '초등부').forEach(p => { p.status = '이명'; p.group = '옛반'; }); S.bk = null; reindex(); })()")
    g = fam20("const o = {}; [['기장가','남','1반',''],['기장가','여','2반',''],['기장다','남','1반','2016-01-03'],['기장라','여','2반','2016-01-04']].forEach(([n, s, k, b], i) => { o['p' + i] = mk(nh(), { name: n, rel: '세대주', sex: s, birth: b, dept: '초등부', group: k }).id; }); clsPut('초등부', [{ n: '1반', t: '' }, { n: '2반', t: '가상별' }]); reindex(); LocalStore.push(); return o;"); P4 = [g['p%d' % i] for i in range(4)]; K = P4[0]
    CARE = lambda: ev("sunFind('초등부', lastSunday()).care.map(x => [x.n, x.c, x.why || '', x.act || '', x.who || ''])"); DATE = lambda w: ev("w => { const r = sunFind('초등부', w); return r && [r.auto.a[2], r.auto.r[2], r.auto.cls.map(c => [c.g, c.reg])]; }", w); REDO = lambda: (page.click('.bk-hint [data-act="b-sun-redo"]'), toast('저장했습니다'))
    [SETA(W(k), [0, 1, 1, 1]) for k in (3, 2, 1)]; SETA(W(4), [1, 1, 1, 1]); SETA(LS, [0, 1, 1, 1]); OPEN(LS); [page.fill(f'[data-bk="care|0|{k}"]', v) for k, v in [('n', '기장가'), ('c', '2반'), ('act', '별도문자')]]; [page.fill(f'[data-bk="lng|{K}|{k}"]', v) for k, v in [('why', '안부확인'), ('who', '가담당')]]; SV(); SETA(W(1), [1, 1, 1, 1]); OPEN(LS); REDO(); r = [CARE()]
    page.click('[data-act="b-rep-edit"]'); page.fill(f'[data-bk="why|{K}"]', '감기'); page.click(f'[data-act="b-care"][data-pid="{K}"]'); r += [ev("bk().sun.d.care.map(x => [x.c, x.why || '', x.pid ? 1 : 0])")]; ev("() => { bk().sun.dirty = false; ACT['b-rep-cancel'](); }")
    ok('811: 다른 반에 이름이 같은 학생이 있어도 연락 기록이 섞이지 않는다', r == [[['기장가', '2반', '', '별도문자', ''], ['기장가', '1반', '안부확인', '', '가담당']], [['2반', '', 0], ['1반', '안부확인', 1]]], r)
    drop26(); SETA(LS, [1, 1, 0, None]); OPEN(LS); SV(); keep = ev("o => { const p = IDX.person.get(o.p3); DB.people = DB.people.filter(x => x !== p); window.__q = p; reindex(); return p.name; }", g); SETA(LS, [1, 1, 1, None]); OPEN(LS); r = [HINT()]; REDO(); r += [DATE(LS), page.locator('.bk-hint [data-act="b-sun-redo"]').count()]; ev("() => { DB.people.push(window.__q); reindex(); }")
    ok('812: 카드를 더는 볼 수 없는 학생도 그때 재적에 남는다', '출석 2 → 3' in r[0] and r[1] == [3, 4, [['1반', 2], ['2반', 2]]] and r[2] == 0, r)
    g['n'] = ev("() => { const h = newHouse(); DB.houses.push(h); const p = Object.assign(P0(), { id: uid(), hid: h.id, name: '기장새', rel: '세대주', sex: '남', birth: '2016-05-05', dept: '초등부', group: '1반' }); DB.people.push(p); reindex(); return p.id; }"); SETA(LS, [None] * 4); OPEN(LS); REDO(); SETA(LS, [1, 1, 1, 1]); OPEN(LS); REDO(); r = [DATE(LS)]; ev("o => { IDX.person.get(o.n).status = '이명'; reindex(); }", g)
    ev("() => { const p = [...IDX.person.values()].filter(x => x.name === '기장가'); p[0].birth = '2015-02-02'; p[1].birth = '2016-02-02'; const r = sunFind('초등부', lastSunday()); r.auto = sunTake('초등부', lastSunday()); ['who', 'pn', 'fix'].forEach(k => delete r.auto[k]); }"); SETA(LS, [1, 1, 1, 0]); OPEN(LS); REDO(); r += [DATE(LS)]
    ok('813 · 814: 출석을 모두 지웠다 다시 적어도 그때 명단, 명단이 없는 예전 보고서도 이름이 같은 두 분의 반을 바르게 되짚는다', r == [[4, 4, [['1반', 2], ['2반', 2]]], [3, 4, [['1반', 2], ['2반', 2]]]], r)
    drop26(); ev("() => { DB.att = DB.att.filter(d => d.dept !== '초등부'); }"); SETA(W(1), [1, 0, None, None]); SETA(LS, [1, 1, 1, 1]); OPEN(W(1)); SV(); r = [DATE(W(1))[:2], ev("w => sunState(sunFind('초등부', w))", W(1))]; SETA(W(1), [1, 1, 1, None]); wk26(W(1)); WALL('0'); modal('비워 두기'); r += [toast('1명은 비워 두었습니다')]
    ok('815 · 816: 지난주 보고서를 처음 쓸 때 안 적은 학생을 빼지 않고, "비워 두기"는 비워 두었다고 알린다', r == [[1, 4], '안 적음 2명', True], r)
    drop26(); SETA(LS, [None] * 4); wk26(LS); ev("() => { window.__p = LocalStore.push; LocalStore.push = function () { LocalStore.push = window.__p; return new Promise((_, no) => { window.__no = no; }); }; }"); WALL('1'); page.click('[data-act="b-go-rep"]'); page.fill('[data-bk="title"]', '먼저 저장'); page.keyboard.press('Control+s'); page.wait_for_timeout(200); r = [ev("!!sunFind('초등부', lastSunday())")]; ev("window.__no(new Error('x'))"); page.wait_for_function("() => !!sunFind('초등부', lastSunday())"); r += [ev("(r => [r.title, r.auto.rec])(sunFind('초등부', lastSunday()))")]
    ok('818: 출석 저장이 끝나기를 기다렸다가 보고서를 저장한다 — 실패한 출석이 보고서에 남지 않는다', r == [False, ['먼저 저장', False]], r)
    r = []; B0 = K
    for seq, want in (('nyy', 1), ('nyn', 0), ('ynn', 1), ('nnn', None)):
        SETA(LS, [None] * 4); wk26(LS); ev("s => { let k = 0; const p = window.__p; LocalStore.push = () => { const c = s[k++]; return new Promise((y, n) => setTimeout(() => (c === 'y' ? y() : n(new Error('x'))), 60 + 50 * k)); }; }", seq); WB(B0, 1); WB(B0, 0); WB(B0, 1); page.wait_for_timeout(500); ev("() => { LocalStore.push = window.__p; }"); r += [GETA(LS)[0] == want]
    ok('819: 같은 학생을 잇달아 고친 저장이 섞여 실패해도, 가장 나중에 성공한 값이 남는다', r == [True] * 4, r)
    drop26(); SETA(W(1), [1, 1, 1, 1]); SETA(LS, [1, 1, 1, 1]); OPEN(LS); page.fill('[data-bk="title"]', '이십일'); SV(); page.click('[data-act="b-rep-edit"]'); page.fill('[data-bk="title"]', '이십일 고침'); ev("() => { LocalStore.push = function () { LocalStore.push = window.__p; return new Promise((_, no) => { window.__no = no; }); }; }"); page.keyboard.press('Control+s'); page.wait_for_timeout(100); page.click(f'#bk-grid [data-date="{W(1)}"]'); page.fill('[data-bk="title"]', '다른 주 글'); ev("window.__no(new Error('x'))"); page.wait_for_timeout(300); r = [page.input_value('[data-bk="title"]'), REP(LS, 'title')]; SV(); page.click(f'#bk-grid [data-date="{LS}"]'); r += [page.input_value('[data-bk="title"]')]; SV(); r += [REP(LS, 'title'), REP(W(1), 'title')]
    ok('820: 늦게 실패한 저장이 다른 주에 쓰던 글을 없애지 않고, 실패한 글은 그 보고서를 열면 이어 적는다', r == ['다른 주 글', '이십일', '이십일 고침', '이십일 고침', '다른 주 글'], r)
    drop26(); SETA(LS, [1, 1, 1, 1]); ev("() => DB.att.filter(d => d.dept === '초등부' && d.date !== lastSunday()).forEach(d => { DB.att = DB.att.filter(x => x !== d); })"); ev("o => { IDX.person.get(o.p3).status = '이명'; reindex(); }", g); wk26(LS); X = f'.wk-p[data-pid="{P4[3]}"]'; WB(P4[3], 1); r = [page.locator(X).count()]; WB(P4[3], 1); r += [GETA(LS)[3]]; ev("o => { IDX.person.get(o.p3).status = '재적'; reindex(); }", g)
    ok('821: 옮긴 분의 마지막 표시를 잘못 지워도 줄이 남아 다시 누를 수 있다', r == [1, 1], r)
    drop26(); SETA(W(1), [None] * 4); OPEN(W(1)); page.fill('[data-bk="title"]', '제목만'); SV(); SETA(LS, [1, 1, 1, 1]); OPEN(LS); SV(); SETA(W(1), [1, 1, 1, 1]); OPEN(LS); r = ['지난주 출석 없음 → 4' in HINT()]; SETA(LS, [1, 1, 1, 0]); OPEN(LS); REDO(); SETA(LS, [1, 0, 1, 1]); MON = lambda: ev("ym => { bk().kind = 'mon'; S.view = 'rep'; render(); return ACT['b-mrep-open']({ dataset: { ym } }); }", LS[:7]); SETA(LS, [0, 1, 1, 1]); MON(); r += ['남 2 · 여 1, 출석부 남 1 · 여 2' in HINT()]; ev("() => { bk().mon.dirty = false; ACT['b-rep-cancel'](); }")
    drop26(); SETA(LS, [1, None, None, None]); MON(); WI = ev("([ym, w]) => monSuns(ym).indexOf(w)", [LS[:7], LS]); page.fill(f'[data-bk="w|{WI}|t"]', '4'); r += [f'{WI + 1}주 합계 칸은 직접 적으신 수입니다' in page.inner_text('#mon-chk')]; r += [ev("[numP('3원명'), numP('3명'), numP('3원'), numOf('3원'), numOf('3명')]")]; ev("() => { bk().mon.dirty = false; ACT['b-rep-cancel'](); }")
    ok('822 ~ 825: 비어 있던 지난주가 채워진 것 · 남녀만 바뀐 것 · 직접 적은 칸을 알리고, "3원명"은 읽지 않는다', r == [True, True, True, [None, 3, None, 3, None]], r)
    ev("() => { bk().mode = 'cls'; S.view = 'att'; render(); }"); page.click('[data-clt="0"]'); page.fill('[data-clt="0"]', '가정정'); ev("() => { const gs = clsAll('초등부'); [gs[0], gs[1]] = [gs[1], gs[0]]; clsPut('초등부', gs); bookRefresh(); }"); page.keyboard.press('Tab'); page.wait_for_timeout(200); r = [ev("Object.fromEntries(clsOf('초등부').map(x => [x.n, x.t]))")]
    ev("o => { IDX.person.get(o.p0).group = ''; IDX.person.get(o.p1).group = ''; reindex(); drawAtt(); }", g); page.click('.cl-card[data-g="1반"] .cl-zone'); [page.click(f'#modal .cl-l:has(input[value="{i}"])') for i in P4[:2]]; ev("o => { IDX.person.get(o.p0).group = '2반'; reindex(); }", g); modal('넣기'); r += [toast('1명은 그 사이 다른 분이 바꾸어'), ev("o => [o.p0, o.p1].map(i => IDX.person.get(i).group)", g)]
    ev("o => { IDX.person.get(o.p1).group = '2반'; reindex(); }", g); ev("document.querySelector('#toast .toast-b').click()"); r += [toast('되돌릴 학생이 없습니다')]
    ev("o => { IDX.person.get(o.p0).group = ''; reindex(); drawAtt(); LocalStore.push = function () { LocalStore.push = window.__p; return Promise.reject(new Error('x')); }; }", g); page.click(f'#cl-none .cl-p[data-pid="{P4[0]}"]'); page.click('.cl-card[data-g="1반"] .cl-zone'); r += [toast('반 편성을 저장하지 못해 되돌렸습니다'), ev("o => IDX.person.get(o.p0).group", g)]
    page.click(f'#cl-none .cl-p[data-pid="{P4[0]}"]'); page.click('.cl-card[data-g="1반"] .cl-zone'); page.wait_for_timeout(150); page.keyboard.press('Control+z'); page.wait_for_timeout(150); r += [ev("o => IDX.person.get(o.p0).group", g)]
    ok('826 ~ 828 · 832: 함께 편성해도 다른 반의 담임 · 학생을 덮지 않고, 실패한 이동은 되돌리고, 되돌린 인원을 바르게 알린다(Ctrl+Z도)', r == [{'2반': '가상별', '1반': '가정정'}, True, ['2반', '1반'], True, True, '', ''], r)
    page.set_viewport_size({'width': 1366, 'height': 768}); page.wait_for_timeout(100); r = [ev("(t => { t.value = '가나다'; return t.scrollWidth <= t.clientWidth; })($('.cl-card input.t'))"), '이미 저장한 보고서는 그대로' in page.inner_text('#att-hint')]; page.set_viewport_size({'width': 1440, 'height': 900})
    drop26(); ev("o => { IDX.person.get(o.p0).group = '1반'; clsPut('초등부', [{ n: '1반', t: '' }, { n: '2반', t: '가상별' }]); reindex(); }", g); SETA(LS, [1, 1, 1, 0]); OPEN(LS); SV(); ev("clsPut('초등부', [{ n: '1반', t: '가새봄' }, { n: '2반', t: '가상별' }])"); SETA(LS, [1, 1, 1, 1]); OPEN(LS); REDO(); r += [ev("sunFind('초등부', lastSunday()).tch['1반'] || ''")]
    ok('829 ~ 831: 담임 세 글자가 보이고, 저장한 보고서는 따로라고 안내하며, 숫자만 고칠 때 지난 보고서의 빈 담임 칸을 채우지 않는다', r == [True, True, ''], r); ev("setSide('a')")

    section('명단의 이름 찾기는 맨 왼쪽(2026-12-23 교역자)')
    ev("() => { setSide('a'); S.r = null; S.view = 'roster'; render(); }"); nm = ev("DB.people.find(p => p.dept === '장년부' && p.status === '재적').name"); page.fill('.r-find', nm); page.wait_for_timeout(100)
    ok('찾기 칸이 거르는 칸들의 맨 앞에 있고, 이름을 적으면 그분이 나온다', ev("document.querySelector('#r-filters').firstElementChild.matches('.r-find')") and nm in page.inner_text('#r-table') and page.locator('#r-table tbody tr').count() < 10); page.fill('.r-find', '')

    section('해마다의 소속 · 학년 · 반 · 진급자(2026-12-23 교역자)')
    g = fam20("const o = {}; [['갈가',2014,'초등부','6학년'],['갈나',2014,'초등부','사랑반'],['갈라',2008,'중고등부','고3'],['갈마',2020,'영유치부','기쁨반'],['갈바',1987,'청년부','1목장'],['갈사',2013,'초등부',''],['갈아',2016,'초등부','5학년'],['갈자',2011,'중고등부','고1반']].forEach(([n, y, d, c], i) => { o[n] = mk(nh(), { name: n, rel: '세대주', sex: i % 2 ? '여' : '남', birth: y + '-03-02', dept: d, group: c, school: n === '갈아' ? '가상초 4학년' : '' }).id; }); reindex(); return o;")
    ev("() => { DB.people.filter(p => isSchool(p) && !p.name.startsWith('갈')).forEach(p => p.status = '이명'); DB.reports = DB.reports.filter(r => !/^cls/.test(r.id)); const b = bk(); b.dept = '중고등부'; b.mode = 'cls'; b.clsY = 0; clsPut('중고등부', [{ n: '중1반', t: '가교사' }, { n: '고1반', t: '' }]); setSide('e'); S.r = null; S.view = 'roster'; render(); }")
    page.click('[data-act="r-preset"][data-k="up"]'); UR = lambda: ev("() => [...document.querySelectorAll('#r-table tbody tr')].map(t => [t.children[3].textContent, t.children[1].textContent, t.children[2].textContent].join('/'))"); r = [UR()]; page.select_option('.r-upto', '중고등부'); r += [len(UR()), ev("[rosterTitle(), PRESET_ORD.e.slice(0, 3).join()]")]
    ok('진급자: 2027년에 부서가 바뀌는 분만 새 학년과 함께 나오고, 올라갈 부서로 추린다. 전부터 나이와 다른 부서에 있던 분은 "확인"으로만', r == [['갈마/초등부/초1', '갈가/중고등부/중1', '갈나/중고등부/중1', '갈자/고등부/고1', '갈라/청년부/', '갈바/장년부/', '갈사/확인(중고등부 나이)/중2'], 3, ['2027년 진급자 — 중고등부로', 'all,mok,up']], r)
    page.click(f'[data-pick="{g["갈나"]}"]'); page.click('[data-act="r-up"][data-op="hold"]'); r = [toast('올라가지 않습니다'), ev("o => [gradeOf(IDX.person.get(o['갈나']), 2027), yrMove(IDX.person.get(o['갈나']), 2027)]", g)]; page.select_option('.r-upto', ''); r += [ev("(rosterPrint().html.match(/pt n\">[^<]*/g) || []).length"), '갈나/진급 안 함/초6' in UR()]
    ok('"진급하지 않음"을 고르면 학년도 한 해 늦춰지고, 인쇄는 올라갈 부서마다 한 장씩', r == [True, ['초6', ''], 7, True], r)
    PG = lambda: page.select_option('.r-upto', '고등부') and [UR(), ev("() => [rosterTitle(), (rosterPrint().html.match(/pt n.>[^<]*/) || [''])[0].slice(6)]")]
    r = PG(); page.click(f'[data-pick="{g["갈자"]}"]'); page.click('[data-act="r-up"][data-op="hold"]'); page.wait_for_timeout(150); HG = lambda: ev("o => { const p = IDX.person.get(o['갈자']); return [gradeOf(p, 2027), p.dept, p.group, upText(p), p.gAdj || '', !!p.upW]; }", g); r += [UR(), HG()]
    page.select_option('.r-upto', ''); page.click(f'[data-pick="{g["갈자"]}"]'); page.click('[data-act="r-up"][data-op="go"]'); page.wait_for_timeout(150); r += [HG()]
    ok('중3에서 고1로 올라가는 학생도 "고등부로" 나온다(부서 · 반은 그대로). 진급하지 않음과 되돌리기도 된다(2027-01-02 교역자)', r == [['갈자/고등부/고1'], ['2027년 진급자 — 고등부로', '2027년 진급자 — 고등부로'], ['갈자/진급 안 함/중3'], ['중3', '중고등부', '고1반', '진급 안 함', '-1', True], ['고1', '중고등부', '고1반', '고등부', '', False]], r)
    r = ev("""() => { const y = YEAR(), p = Object.assign(P0(), { id: 'zz', name: '갈되돌', status: '재적', dept: '중고등부', birth: (y - 19) + '-03-02' }), f = () => (upOf(p, y) || {}).k || ''; upMove(p, '청년부', y); const a = f(); p.birth = (y - 17) + '-03-02'; p.dept = '중고등부'; return [a, f(), gradeOf(p, y)]; }""")
    ok('생년을 잘못 적어 올라간 학생: 생년과 부서를 바로잡으면 진급자에서 빠진다(2027-01-02 교역자)', r == ['go', '', '고2'], r)
    page.select_option('.r-upto', ''); ev("""() => { const y = YEAR(), h = DB.houses[0].id, mk = (id, n, b, d) => DB.people.push(Object.assign(P0(), { id, hid: h, name: n, status: '재적', rel: '딸', birth: b + '-03-02', dept: d })); mk('zh1', '손바꿈일', 2020, '초등부'); mk('zh2', '손바꿈이', 2014, '중고등부'); mk('zh3', '손바꿈삼', 2008, '청년부'); mk('zh4', '손바꿈사', 2019, '초등부'); mk('zh5', '손바꿈오', 1987, '장년부'); reindex(); drawRoster(); }""")
    r = [[x for x in UR() if '손바꿈' in x], ev("['zh1', 'zh2', 'zh3'].map(i => COLS.upFr[1](IDX.person.get(i)))")]
    r += [ev("""() => { const D = Date; window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(2027, 0, 20, 12); } static now() { return +new D(2027, 0, 20, 12); } }; try { return [YEAR(), ...['zh1', 'zh4', 'zh5'].map(i => upText(IDX.person.get(i)))]; } finally { window.Date = D; } }""")]
    page.click('[data-pick="zh1"]'); page.click('[data-act="r-up"][data-op="hold"]'); page.wait_for_timeout(150); r += [ev("[upText(IDX.person.get('zh1')), stageOf(IDX.person.get('zh1'), 2027)]")]; ev("() => { DB.people = DB.people.filter(p => !/^zh\\d$/.test(p.id)); S.r.picked.clear(); reindex(); drawRoster(); }")
    ok('카드에서 손으로 먼저 윗부서로 바꾼 학생도 그해에 올라갈 나이면 진급자에 나온다(2027-01-02 교역자)', r == [['손바꿈일/초등부/초1', '손바꿈이/중고등부/중1', '손바꿈삼/청년부/'], ['영유치부', '초등부', '중고등부'], [2027, '초등부', '', ''], ['진급 안 함', '영유치부']], r)
    r = []; page.click('[data-act="r-up-add"]'); page.fill('#ua-q', '갈자'); page.keyboard.press('Enter'); page.select_option('#ua-to', '청년부'); page.click('.ua [data-w="검정고시"]'); page.click('#ua-ok'); r += [toast('갈자 학생을 2027년 청년부 진급자에')]; WH = lambda n: ev("([o, n]) => { const p = IDX.person.get(o[n]); return [yrMove(p, 2027), gradeOf(p, 2026), gradeOf(p, 2027), COLS.upWhy[1](p), p.dept]; }", [g, n]); r += [WH('갈자'), '검정고시' in ev("rosterPrint().html")]
    page.click('[data-act="r-up-add"]'); page.fill('#ua-q', '갈아'); page.locator('#ua-list [data-p]').first.click(); page.select_option('#ua-to', '중고등부'); page.fill('#ua-w', '월반'); page.keyboard.press('Enter'); page.wait_for_timeout(150); r += [WH('갈아'), ev("o => [2028, 2029, 2030].map(y => gradeOf(IDX.person.get(o['갈아']), y))", g), ev("o => 'upW' in personDoc(IDX.person.get(o['갈아']))", g)]
    page.click(f'[data-pick="{g["갈아"]}"]'); r += [page.inner_text('[data-act="r-up"]')]; page.click('[data-act="r-up"][data-op="hold"]'); page.wait_for_timeout(150); r += [WH('갈아'), ev("o => { const p = IDX.person.get(o['갈아']); return [p.plan, p.upW, p.gAdj]; }", g)]
    page.click(f'[data-pick="{g["갈나"]}"]'); page.click('[data-act="r-up-why"]'); page.click('.ua [data-w="유학"]'); page.click('#ua-ok'); page.wait_for_timeout(150); r += [WH('갈나')]
    ok('진급자를 손으로 더한다: 조기졸업 · 검정고시 같은 사유와 함께 명단 · 인쇄에 나오고 학년도 새 부서에 맞춘다. 빼면 넣기 전으로. 이미 있는 분에게도 사유를 적는다', r == [True, ['청년부', '중3', '', '검정고시', '중고등부'], True, ['중고등부', '초4', '중1', '월반', '초등부'], ['중2', '중3', '고1'], True, '진급자에서 빼기', ['', '초4', '초5', '', '초등부'], [None, None, ''], ['', '초6', '초6', '유학', '초등부']], r)
    page.click(f'[data-pick="{g["갈자"]}"]'); page.click('[data-act="r-up"][data-op="hold"]'); page.wait_for_timeout(150)   # 뒤의 시험을 위해 제자리로
    page.click('[data-act="r-up-cls"]'); ev("() => { bk().dept = '중고등부'; drawAtt(); }"); r = [ev("[cy(), cuPs('중고등부').map(p => p.name + ':' + cuG(p)).sort()]")]; page.click(f'#cl-none .cl-p[data-pid="{g["갈가"]}"]'); page.click('.cl-card[data-g="중1반"] .cl-zone'); page.wait_for_timeout(150); r += [ev("o => (p => [p.dept, p.group, p.plan['2027'].g, bkPeople('초등부').includes(p)])(IDX.person.get(o['갈가']))", g), '윗부서로 가는 1명' in page.inner_text('#att-foot')]
    ok('2026년 12월의 편성은 2027년 것: 올라올 학생이 윗부서 편성에 나오고, 오늘의 소속 · 출석부는 그대로 두고 새 반만 미리 적는다', r == [[2027, ['갈가:', '갈자:고1반']], ['초등부', '6학년', '중1반', True], True], r)
    AT = lambda t: (page.clock.set_fixed_time(t), page.reload(), page.wait_for_selector('#app:not([hidden])'), page.wait_for_timeout(500)); PS27 = lambda: ev("o => Object.fromEntries(Object.entries(o).map(([k, id]) => [k, (p => [p.dept, p.group, gradeOf(p)].join('/'))(IDX.person.get(id))]))", g)
    AT('2027-01-01T12:00:00+09:00'); r = [PS27(), '4명을 윗부서로' in page.inner_text('#toast'), ev("o => IDX.person.get(o['갈아']).school", g)]; u = ev("o => JSON.stringify(Object.values(o).map(id => IDX.person.get(id)))", g); page.reload(); page.wait_for_selector('#app:not([hidden])'); page.wait_for_timeout(400); r += [u == ev("o => JSON.stringify(Object.values(o).map(id => IDX.person.get(id)))", g)]
    ok('2027년 새해: 저절로 윗부서 · 미리 짠 반으로. 이미 2027년 것인 반은 그대로, 학년은 한 해 올라간다. 다시 열어도 두 번 바뀌지 않는다', r == [{'갈가': '중고등부/중1반/중1', '갈나': '초등부/사랑반/초6', '갈라': '청년부//', '갈마': '초등부//초1', '갈바': '장년부//', '갈사': '초등부//중2', '갈아': '초등부/5학년/초5', '갈자': '중고등부/고1반/고1'}, True, '가상초 5학년', True], r)
    AT('2027-11-05T08:00:00+09:00'); ev("() => { setSide('e'); const b = bk(); b.dept = '초등부'; b.mode = 'cls'; S.view = 'att'; render(); }"); page.click('[data-act="b-cl-year"][data-y="2028"]'); r = [ev("cuPs('초등부').map(p => p.name + ':' + cuG(p)).sort()")]; ev("o => clsMove([o['갈아']], '')", g); page.wait_for_timeout(150); page.click('.cl-new'); page.fill('#cl-n', '새해반'); modal('만들기'); page.wait_for_timeout(200); r += [ev("o => [IDX.person.get(o['갈아']).group, clsOf('초등부').length, clsRec('초등부', 2028).gs.map(x => x.n).join()]", g)]
    AT('2028-01-02T08:00:00+09:00'); r += [PS27(), ev("DB.reports.filter(r => r.dept === '중고등부' && /^cls/.test(r.id)).map(r => [r.kind, r.y]).sort()"), ev("[clsOf('초등부').map(x => x.n).join(), clsOf('중고등부')[0].t]")]
    ok('2027년 10월부터 2028년 편성을 따로 짠다(지금 편성은 그대로). 2028년이 되면 그 편성으로 바뀌고 2027년 것은 남는다. 학년으로 적은 반은 한 해 올라간다', r[0] == ['갈마:', '갈사:', '갈아:6학년'] and r[1] == ['5학년', 0, '새해반'] and r[2]['갈아'] == '초등부//초6' and r[2]['갈가'] == '중고등부/중2반/중2' and r[2]['갈나'] == '중고등부//중1' and r[2]['갈자'] == '중고등부/고2반/고2' and r[3] == [['cls', 2028], ['clsY', 2027]] and r[4] == ['새해반', '가교사'], r)

    section('부부는 같은 목장 · 메뉴(2026-12-23 교역자)')
    g = fam20("const h = nh(), a = mk(h, { name: '갈남', rel: '세대주', sex: '남', birth: '1960-01-01', dept: '장년부' }), b = mk(h, { name: '갈처', rel: '배우자', sex: '여', birth: '1962-01-01', dept: '장년부', parish: '2목장', group: '3셀' }, 1); reindex(); return { a: a.id, b: b.id };"); MU = lambda: ev("o => ['a', 'b'].map(k => (p => p.parish + p.group)(IDX.person.get(o[k])))", g)
    r = [MU()]; ev("o => { IDX.person.get(o.b).parish = '4목장'; reindex(); }", g); r += [MU()]; ev("o => { IDX.person.get(o.a).parish = '7목장'; reindex(); IDX.person.get(o.b).parish = '5목장'; reindex(); }", g); r += [MU()]; ev("o => { const p = IDX.person.get(o.a); p.parish = ''; p.group = ''; reindex(); }", g); r += [MU()]
    ok('한 분만 목장이 적혀 있으면 다른 분도 같은 목장 · 셀로. 바뀌면 함께 바뀌고, 손으로 다르게 적으면 그대로 둔다', r == [['2목장3셀', '2목장3셀'], ['4목장3셀', '4목장3셀'], ['7목장3셀', '5목장3셀'], ['5목장3셀', '5목장3셀']], r)
    r = [page.locator('.tabs .tab:visible').count(), page.locator('.tabs [data-view="reg"], .tabs [data-view="set"]').count(), page.is_visible('#more-pop')]; page.click('#more'); r += [page.locator('#more-pop .tab:visible').all_inner_texts()]; page.click('#more-pop [data-view="reg"]'); page.wait_for_timeout(100); r += [ev("S.view"), page.is_visible('#more-pop'), ev("$('#more').classList.contains('on')")]
    ok('명부 · 설정은 오른쪽 위 메뉴(☰)에', r[1:] == [0, False, ['명부', '전도회', '불러오기', '정리', '백업', '설정'], 'reg', False, True], r)

    section('가족사항의 목장/셀(2026-12-29 교역자)')
    g = fam20("const h = nh(), a = mk(h, { name: '갈가장', rel: '세대주', sex: '남', birth: '1970-01-01', dept: '장년부', parish: '2목장', group: '3셀' }), b = mk(h, { name: '갈아내', rel: '배우자', sex: '여', birth: '1972-01-01', dept: '장년부', parish: '2목장', group: '3셀' }, 1), c = mk(h, { name: '갈아이', rel: '아들', sex: '남', birth: '2015-01-01', dept: '초등부', group: '5학년1반' }, 2); reindex(); return { h: a.hid, a: a.id, b: b.id, c: c.id };")
    f_open(g['h'], g['a']); FC = "$$('.fam tr[data-mid]').map(t => [t.querySelector('.f').value, t.querySelector('.fcell').value, t.querySelector('.fcell').readOnly])"; r = [ev(FC), page.inner_text(f'.fam tr[data-mid="{g["c"]}"] td.x').strip()]; ok('가족사항의 마지막 칸은 휴대폰', ev("$$('.fam thead th').pop().textContent === '휴대폰' && $$('.fam tbody tr').every(t => t.children.length === 12)")); page.click('[data-act="edit"]'); r += [ev(FC)[:2]]; page.click('[data-act="cancel"]')
    ok('가족 줄에 장년의 목장/셀이 보이고, 교육부 가족은 비워 두고 같은 칸의 "교육부" 꼬리표로 알린다. 맨 끝 칸은 없다', r == [[['갈아내', '2목장 3셀', True], ['갈아이', '', True]], '교육부', [['갈아내', '2목장 3셀', True], ['갈아이', '', True]]], r)

    section('메뉴의 화면들(2026-12-29 교역자: "실무자에게 편한 방법으로 구성해 보세요")')
    MN = lambda v: (page.click('#more'), page.click(f'#more-pop [data-view="{v}"]'), page.wait_for_timeout(60)); r = []
    for v in ('soc', 'load', 'tidy', 'bak', 'set'): MN(v); r += [ev("[S.view, $('#main h1').textContent, $$('#main .di h3').map(x => x.textContent), $$('#more-pop .tab.on').map(x => x.dataset.view).join(), $('#more').classList.contains('on'), $$('.subtab').length]")]
    ok('☰ → 전도회 · 불러오기 · 정리 · 백업 · 설정이 저마다 한 화면이고, 설정 안의 "일반 | 자료"는 없다', r == [['soc', '전도회', ['전도회 채우기'], 'soc', True, 0], ['load', '불러오기', ['목장편성표', '환우 명단', '실물 카드 스캔', '교적 명단 (엑셀)', '주일학교 학생 명단 (한글)'], 'load', True, 0], ['tidy', '정리', ['수정 요청', '관계가 비었거나 맞지 않는 가족', '나이와 부서가 맞지 않는 분', '카드가 두 장으로 보이는 분', '교인이 아닌 분이 세대주인 가정', '가정 합치기', '가져온 자료 다듬기'], 'tidy', True, 0], ['bak', '백업', ['백업 받기', '백업 불러오기', '모두 지우기'], 'bak', True, 0], ['set', '설정', [], 'set', True, 0]], r)
    MN('soc'); r = [page.is_visible('#soc-tb table') or page.is_visible('#soc-tb input'), page.is_visible('[data-act="d-soc-fill"]')]; page.locator('#soc-tb input').first.fill('갈전도회'); page.locator('#soc-tb input').first.press('Tab'); MN('tidy'); page.click('[data-act="d-cands"]'); page.wait_for_timeout(150); r += [ev("$('#pv-cands').textContent.length > 0")]; page.click('[data-act="d-tidy"]'); page.wait_for_timeout(150); r += [ev("$('#pv-tidy').textContent.length > 0")]; MN('soc'); r += [page.locator('#soc-tb input').first.input_value()]; ev("S.data.soct = null; render()"); page.click('[data-act="d-soc"]'); page.wait_for_timeout(100); r += [ev("$('#pv-soc').textContent.length > 0")]
    ok('전도회 표는 펴진 채로 바로 보이고, 고치다 다른 화면에 다녀와도 남는다. 저마다의 화면에서 단추가 된다', r == [True, True, True, True, '갈전도회', True], r)
    MN('bak'); 
    with page.expect_download() as d: page.click('[data-act="d-backup"]')
    page.wait_for_timeout(150); r = [ev("S.view"), '없음' not in page.inner_text('.di[data-k="bk"]')]; MN('load'); page.locator('.di[data-k="xls"] summary').click(); page.fill('#d-paste', '이름\t생년월일\n갈붙임\t1970-01-01'); page.wait_for_timeout(400); r += [ev("$('#pv-xls').textContent.length > 0")]; ev("renderData.call(null, S.view = 'card', render())"); r += [ev("!!$('#pane-card')")]
    ok('백업을 받으면 그 화면에 날짜가 바뀌고, 다른 화면에 가 있으면 늦게 끝난 일이 그 화면을 덮지 않는다', r == ['bak', True, True, True], r)

    page.clock.set_fixed_time(NOW()); page.reload(); page.wait_for_selector('#app:not([hidden])')

    section('함께 편성 · 실패 · 불러오기(29차 발견 833~861)')
    def YB(js=''):
        g = fam20("const o = {}; for (let i = 0; i < 8; i++) o['p' + i] = mk(nh(), { name: '억새' + '가나다라마바사아'[i], rel: '세대주', sex: i % 2 ? '여' : '남', birth: (1996 + i) + '-02-01', dept: '청년부', group: i < 3 ? '1목장' : i < 6 ? '2목장' : '' }).id; reindex(); return o;")
        ev("o => { DB.people.filter(p => isSchool(p) && !Object.values(o).includes(p.id)).forEach(p => { p.status = '이명'; }); DB.reports = DB.reports.filter(r => r.dept !== '청년부' && !/^cls/.test(r.id)); DB.att = DB.att.filter(d => d.dept !== '청년부'); clsPut('청년부', ['1목장', '2목장'].map(n => ({ n, t: '' }))); setSide('e'); reindex(); const b = bk(); b.dept = '청년부'; b.mode = 'cls'; b.clsY = 0; b.pick.clear(); CLH.back = []; CLH.fwd = []; clsPend.clear(); S.view = 'att'; render(); " + js + " }", g); return g
    G29 = lambda g: ev("o => Object.values(o).map(id => (p => p ? p.group : '-')(IDX.person.get(id)))", g); FAIL = lambda n: ev("n => { const p = LocalStore.push; let k = n; LocalStore.push = function () { if (--k <= 0) LocalStore.push = p; return new Promise((_, r) => setTimeout(() => r(new Error('x')), 20)); }; }", n); RL = lambda: ev("() => clsAll('청년부').map(g => [g.n, g.t.slice(2), ((IDX.person.get(g.s) || {}).name || '').slice(2)].join('/'))")
    r = [ev("""() => { const b = { gs: [{ n: 'A', t: '' }, { n: 'B', t: '' }], posts: { 회장: '1' }, keep: ['9'] }, m = { gs: [{ n: 'A', t: '가', l: '1' }, { n: 'B', t: '' }], posts: { 회장: '1', 총무: '3' }, keep: [] }, t = { gs: [{ n: 'A', t: '', m: '비고' }, { n: 'B', t: '', s: '2' }, { n: 'C', t: '' }], posts: { 회장: '5' }, keep: ['9', '8'], memo: { 7: '글' } }, x = recMerge(b, m, t); return [x.gs.map(g => [g.n, g.l || '', g.s || '', g.m || ''].join()), x.posts, x.keep, x.memo]; }"""), ev("""() => recMerge({ gs: [{ n: 'A', t: '가', l: '1' }, { n: 'B', t: '' }] }, { gs: [{ n: '해', t: '가', l: '1' }, { n: 'B', t: '' }] }, { gs: [{ n: 'A', t: '가', l: '1', s: '4' }, { n: 'B', t: '' }] }).gs.map(g => [g.n, g.l || '', g.s || ''].join())""")]
    ok('836: 두 분이 다른 칸을 고치면 두 가지가 모두 남는다(목장 · 임원 · 보관함 · 메모 · 이름 바꾸기)', r == [[['A,1,,비고', 'B,,2,', 'C,,,'], {'회장': '5', '총무': '3'}, ['8'], {'7': '글'}], ['해,1,4', 'B,,']], r)
    g = YB(); ev("o => clsMove([o.p0], '')", g); page.wait_for_timeout(80); ev("o => { const p = IDX.person.get(o.p0); p.dept = '중고등부'; reindex(); }", g); page.click('[data-act="b-cl-undo"]'); page.wait_for_timeout(80); r = [ev("o => (p => [p.dept, p.group])(IDX.person.get(o.p0))", g)]
    g = YB(); ev("o => clsMove([o.p0], '2목장')", g); page.wait_for_timeout(80); ev("() => clsRename('1목장', '해목장')"); page.wait_for_timeout(120); ev("() => { CLH.back.pop(); }"); page.click('[data-act="b-cl-undo"]'); page.wait_for_timeout(80); r += [RL(), G29(g)[0]]
    g = YB(); ev("o => clsPlace([o.p0], { g: '1목장', r: 'l' })", g); page.wait_for_timeout(80); ev("o => { clsRecSet('청년부', recMerge({ gs: clsAll('청년부') }, { gs: clsAll('청년부').map(x => x.n === '2목장' ? Object.assign({}, x, { s: o.p4 }) : x) }, clsRec('청년부'))); drawCls(); }", g); page.click('[data-act="b-cl-undo"]'); page.wait_for_timeout(80); r += [RL()]
    ok('837 · 847: 되돌리기는 그 부서를 떠난 분과 이름이 바뀐 반을 건드리지 않고, 내가 바꾼 칸만 되돌린다', r == [['중고등부', ''], ['해목장//', '2목장//'], '2목장', ['1목장//', '2목장//마']], r)
    g = YB(); ev("o => { clsMove([o.p0], '2목장'); }", g); page.wait_for_timeout(80); ev("o => { clsMove([o.p1], '2목장'); }", g); page.wait_for_timeout(80); FAIL(1); page.click('[data-act="b-cl-undo"]'); page.wait_for_timeout(150); r = [G29(g)[:2]]; page.click('[data-act="b-cl-undo"]'); page.wait_for_timeout(100); r += [G29(g)[:2]]
    FAIL(2); ev("o => { clsMove([o.p6], '1목장'); clsMove([o.p6], '2목장'); }", g); page.wait_for_timeout(200); r += [G29(g)[6]]
    ok('848 · 849: 되돌리기 저장에 실패하면 그것부터 다시 되돌리고, 잇단 이동이 모두 실패하면 처음 반으로', r == [['2목장', '2목장'], ['2목장', '1목장'], ''], r)
    g = YB(); page.click(f'#cl-box .cl-p[data-pid="{g["p0"]}"]'); ev("o => { IDX.person.get(o.p0).group = '2목장'; reindex(); drawCls(); }", g); page.click('.cl-left .cl-zone.out'); page.wait_for_timeout(80); r = [G29(g)[0], toast('그 사이 다른 분이')]
    page.click('[data-drop="l:1목장"] .cl-zone'); page.click(f'#modal .cl-l:has(input[value="{g["p1"]}"])'); ev("o => { clsPlace([o.p2], { g: '1목장', r: 'l' }); }", g); modal('정하기'); page.wait_for_timeout(100); r += [RL()[0]]; page.click('[data-drop="p:회장"] .cl-zone'); page.click(f'#modal .cl-l:has(input[value="{g["p5"]}"])'); ev("o => { IDX.person.get(o.p5).status = '이명'; reindex(); }", g); modal('정하기'); page.wait_for_timeout(100); r += [ev("!!(clsRec('청년부').posts || {}).회장")]
    ok('845 · 846: 이름을 고르거나 창을 연 사이 다른 분이 바꾼 학생 · 칸은 덮지 않는다', r == ['2목장', True, '1목장/다/', False], r)
    r = [ev("o => { const p = IDX.person.get(o.p2); p.group = '2목장'; clsLeave([p.id]); reindex(); p.group = '1목장'; reindex(); return clsOf('청년부')[0].t; }", g)]; ev("o => { const w = addDays(lastSunday(), -7); DB.reports.push(Object.assign(SUN0(), { kind: 'sun', id: sunId('청년부', w), dept: '청년부', date: w, tch: { '1목장': '억새마', '2목장': '바깥분' } })); }", g); r += [ev("tchKeep('청년부', { '1목장': '억새마', '2목장': '바깥분' })")]
    ok('851 · 852: 옮겨 간 리더가 새 보고서나 원래 목장에서 되살아나지 않는다', r == ['', {'2목장': '바깥분'}], r)
    g = YB(); r = [ev("""async o => { const id = sunId('청년부', lastSunday()), mk1 = t => Object.assign(SUN0(), { kind: 'sun', id, dept: '청년부', date: lastSunday(), title: t }), c = bk().sun, P = LocalStore.push; let n = 0; LocalStore.push = function () { const k = ++n; return new Promise((ok, no) => setTimeout(() => (k === 1 ? no(new Error('x')) : ok()), k === 1 ? 60 : 20)); };
      const go = t => { const d = mk1(t), cur = repOf(id); d.upAt = cur ? cur.upAt : ''; Object.assign(c, { id, ed: true, d, dirty: true }); return repPut(c, {}, '시험'); }; const a = go('수정한번'); await new Promise(r => setTimeout(r, 5)); const b = go('수정두번'); await Promise.all([a, b]); LocalStore.push = P; return [repOf(id).title, c.ed]; }""", g)]
    ok('842: 같은 보고서를 잇달아 저장할 때 앞의 실패가 뒤에 성공한 글을 가리지 않는다', r == [['수정두번', False]], r)
    r = [ev("""() => { const A = { rec: 1, who: { a: '1반', b: '2반' }, pn: { a: ['보리가', '남'], b: ['보리가', '여'] }, cls: [{ g: '1반', here: ['보리가'], gone: [] }, { g: '2반', here: [], gone: [] }] }, R = c => ({ auto: A, care: [Object.assign({ n: '보리가', act: '별도문자' }, c)] }); return [careHand(R({}), '보리가', '1반').length, careHand(R({ c: '2반' }), '보리가', '1반').length, careHand(R({ c: '1반' }), '보리가', '1반').length]; }""")]
    ok('833: 출석을 안 적은 동명이인이 있으면 반을 비운 연락 줄을 다른 학생에게 잇지 않는다', r == [[0, 0, 1]], r)
    g = YB("clsPut('청년부', [{ n: '1목장', t: '바깥분' }, { n: '2목장', t: '' }], { keep: [o.p7], memo: { [o.p7]: '가상학업,가상상담', [o.p0]: '봄 입대' }, posts: { 총무: o.p1 } }); drawCls();"); r = [ev("clsText()")]; page.click('.egg-in'); EG = page.frame_locator('#egg'); EG.locator('#v3').wait_for(); page.wait_for_timeout(300); EF = [f for f in page.frames if '/egg/' in f.url][0]; EF.evaluate("window.print = () => {}")
    def EP(memo):
        EG.locator('[data-act="print"]').click(); EG.locator('#p-memo').set_checked(memo); EG.locator('[data-go-print]').click(); page.wait_for_timeout(120); return EF.evaluate("document.querySelector('#print-area').textContent")
    a, b = EP(False), EP(True); EG.locator('[data-act="copy"]').click(); t = EG.locator('#c-text').input_value(); EG.locator('[data-x]').click(); r += ['가상' in a or '봄 입대' in a, '억새아' in a and '바깥분' in a, '가상상담' in b, '바깥분' in t and '총무 억새나' in t]
    ok('834 · 854 · 860: 메모를 끄면 보관 명단에도 메모가 나오지 않고, 이름만 적은 리더 · 임원이 인쇄와 글에 들어간다', '총무 억새나' in r[0] and '아직 목장이 없는 분 2명' in r[0] and r[1:] == [False, True, True, True], r)
    EG.locator('.mok-name').nth(1).fill('가을'); EG.locator('.mok-name').nth(1).press('Enter'); EG.locator('[data-delg]').first.click(); EG.locator('[data-yes]').click(); page.wait_for_timeout(100); EG.locator('.mok-add').click(); page.wait_for_timeout(150); r = [ev("clsAll('청년부').map(x => x.n + bkPeople('청년부').filter(p => p.group === x.n).length)"), EG.locator('.mok').count()]
    ok('835: 이름을 바꾼 뒤 옛 이름의 목장을 새로 만들어도 사람이 옮겨지지 않는다', r == [['가을3', '2목장0'], 2], r)
    ev("o => { document.querySelector('#egg').contentWindow; }", g); A = EG.locator(f'.chip[data-id="{g["p6"]}"]').bounding_box(); Z = EG.locator('.mok-field').nth(1).bounding_box(); page.mouse.move(A['x'] + 12, A['y'] + 12); page.mouse.down(); page.mouse.move(A['x'] + 40, A['y'] + 30)
    ev("o => { clsPlace([o.p4], { g: '가을', r: 'l' }); }", g); page.wait_for_timeout(60); ev("o => { clsPost('회장', o.p3); }", g); page.wait_for_timeout(80); page.mouse.move(Z['x'] + 60, Z['y'] + 60, steps=3); page.mouse.up(); page.wait_for_timeout(200); r = [RL(), ev("o => [clsRec('청년부').posts.회장 === o.p3, IDX.person.get(o.p6).group]", g)]
    ok('840: 끄는 동안 들어온 다른 분의 리더 · 임원이 놓은 뒤에도 남는다', r == [['가을/마/', '2목장//'], [True, '2목장']], r)
    IMP = lambda d: (EG.locator('#file').set_input_files({'name': 'm.json', 'mimeType': 'application/json', 'buffer': json.dumps(d).encode()}), page.wait_for_timeout(200)); b0 = G29(g)
    IMP({'groups': [{'id': 'g1', 'name': 'ㄱ'}], 'people': [{'id': 1, 'name': '억새가', 'year': '96', 'groupId': 'g9'}]}); IMP({'groups': [{'id': 'g1', 'name': 'ㄱ'}, {'id': 'g1', 'name': 'ㄴ'}], 'people': []}); IMP({'groups': [None], 'people': []}); r = [G29(g) == b0, EG.locator('.ov').count()]
    ev("o => { const p = IDX.person.get(o.p1); p.name = '억새가'; reindex(); refreshView(); }", g); page.wait_for_timeout(100); IMP({'groups': [{'id': 'g1', 'name': '2목장'}], 'people': [{'id': 1, 'name': '억새가', 'year': '96', 'groupId': 'g1', 'isLeader': True}, {'id': 2, 'name': '억새가', 'year': '', 'groupId': 'g1', 'post': '총무'}]}); EG.locator('[data-yes]').click(); page.wait_for_timeout(200); r += [ev("o => [IDX.person.get(o.p0).group, IDX.person.get(o.p1).group, (clsRec('청년부').posts || {}).총무 === o.p1, IDX.person.get(o.p3).group]", g)]; EG.locator('[data-act="home"]').click()
    ok('839 · 841 · 858: 맞지 않는 파일은 넣지 않고, 누구인지 모르는 사람은 지금 자리에 둔다', r == [True, 0, ['2목장', '', True, '가을']], r)

    section('30차 발견 862~905: 함께 쓰기 · 새해 · 보고서')
    g = YB(); r = [ev("o => { const R = (l, s) => ({ gs: [{ n: 'A', t: '', ...(l ? { l } : {}), ...(s ? { s } : {}) }] }); const a = recMerge(R('갑'), R(''), R('을'), true).gs[0].l, b = recMerge(R('갑'), R(''), R('갑'), true).gs[0].l || '', p = recMerge({ gs: [], posts: { 회장: '1' } }, { gs: [], posts: {} }, { gs: [], posts: { 회장: '2' } }, true).posts; return [a, b, p]; }", g)]
    ev("o => clsPlace([o.p0], { g: '1목장', r: 'l' })", g); page.wait_for_timeout(80); ev("o => { clsRecSet('청년부', Object.assign({}, clsRec('청년부'), { gs: clsRec('청년부').gs.map(x => (x.n === '1목장' ? { ...x, l: o.p1, t: IDX.person.get(o.p1).name } : x)) })); IDX.person.get(o.p1).group = '1목장'; reindex(); clsStep(-1); }", g); page.wait_for_timeout(120); r += [ev("o => clsRec('청년부').gs.find(x => x.n === '1목장').l === o.p1", g)]
    r += [ev("""o => { clsPut('청년부', clsAll('청년부').map(x => ({ n: x.n }))); reindex(); const sn = clsSnap([o.p2]); sn.hold = clsHold(); clsRecSet('청년부', Object.assign({}, clsRec('청년부'), { gs: clsRec('청년부').gs.map(x => (x.n === '1목장' ? { ...x, l: o.p1, t: 'x' } : x)) })); clsDrop([o.p2], 'l:1목장', sn); return [clsRec('청년부').gs.find(x => x.n === '1목장').l === o.p1, $('#toast').textContent.includes('다른 분이 이 칸을')]; }""", g)]
    ok('887: 되돌리기 · 끌어다 놓기가 그 사이 다른 분이 정한 같은 칸을 지우지 않는다', r == [['을', '', {'회장': '2'}], True, [True, True]] or r[0] == ['을', '', {'회장': '2'}] and r[1:] == [True, [True, True]], r)
    r = ev("""() => { const A = (n, id, b) => { const p = Object.assign(P0(), { id, hid: 'z' + id, name: n, birth: b, dept: '초등부', group: id === 'q1' ? '1반' : '2반', status: '재적' }); DB.houses.push({ id: 'z' + id, address: '', tel: '', housing: '', updated: '' }); DB.people.push(p); }; A('보리가', 'q1', '2016'); A('보리가', 'q2', '2016'); reindex(); const R = who => ({ dept: '초등부', date: '2026-12-20', auto: { who: { q1: '1반', q2: '2반' }, pn: {}, cls: [] }, care: [{ n: '보리가(16년생)', c: who, why: '별도' }] });
      const a = careHand(R(''), '보리가(16년생)', '1반').length, b = careHand(R('1반'), '보리가(16년생)', '1반').length, c = careHand(R('2반'), '보리가(16년생)', '1반').length; DB.people = DB.people.filter(p => !/^q[12]$/.test(p.id)); reindex(); return [a, b, c]; }""")
    ok('880: 이름과 태어난 해까지 같은 두 학생의 연락 줄은 반을 적었을 때만 잇는다', r == [0, 1, 0], r)
    r = ev("""() => { const M = (o) => { const h = { id: uid(), address: '', tel: '', housing: '', updated: '' }, p = Object.assign(P0(), { id: uid(), hid: h.id, rel: '세대주', status: '재적', dept: '초등부', birth: '2014-03-01', name: '새해가', group: '6학년' }, o); DB.houses.push(h); DB.people.push(p); reindex(); return p; }, Y = upYear();
      const p = M({}); adjNew(p, 2027, -1); const a = [2026, 2027, 2028].map(y => gradeOf(p, y)); adjNew(p, 2028, adjAt(p, 2028) - 1); const b = [2027, 2028, 2029].map(y => gradeOf(p, y)); const o = adjGet(p); p.uy = '2028'; const c = [rollP(p, 2027).n, p.uy]; DB.people = DB.people.filter(x => x !== p); reindex(); return [a, b, o, c]; }""")
    ok('900 · 898: 두 해 잇달아 늦추면 학년도 두 해 늦고, 느린 컴퓨터가 넘긴 해를 되돌리지 않는다', r == [['초6', '초6', '중1'], ['초6', '초6', '중1'], ['-2', '2028', '-1'], [0, '2028']], r)
    r = ev("""async () => { const h = { id: uid(), address: '', tel: '', housing: '', updated: '' }, p = Object.assign(P0(), { id: uid(), hid: h.id, rel: '세대주', status: '재적', dept: '초등부', birth: (upYear() - 13) + '-03-01', name: '새해나', group: '6학년', plan: { [upYear()]: { g: '중1반' } } }); DB.houses.push(h); DB.people.push(p); reindex(); setSide('e'); S.r = null; S.view = 'roster'; render(); setPreset('up'); const go = async op => { S.r.picked.add(p.id); await ACT['r-up']({ dataset: { op } }); const q = IDX.person.get(p.id); return [(q.plan || {})[upYear()] || null, upOf(q).k, q.gAdj || '']; }; const a = await go('hold'), b = await go('go'); DB.people = DB.people.filter(x => x.id !== p.id); await commit(); return [a, b]; }""")
    ok('899: "진급하지 않음"을 했다가 되돌려도 미리 짠 반이 남는다', r == [[None, 'hold', '-1'], [{'g': '중1반'}, 'go', '']], r)
    r = ev("""() => { const h = { id: uid(), address: '', tel: '', housing: '', updated: '' }, a = Object.assign(P0(), { id: uid(), hid: h.id, rel: '세대주', status: '재적', dept: '장년부', sex: '남', name: '새해다' }), b = Object.assign(P0(), { id: uid(), hid: h.id, rel: '배우자', status: '재적', dept: '장년부', sex: '여', name: '새해라', parish: '4목장', group: '1셀' }); DB.houses.push(h); DB.people.push(a, b); reindex(); const n = setCell(a, 'mok', '').note || ''; const mk = mkMates([[b, ['3목장', '1셀']]]).map(p => p.name); setCell(b, 'mok', ''); reindex(); const e = [a.parish, a.group, b.parish, b.group]; DB.people = DB.people.filter(p => p !== a && p !== b); reindex(); return [n.includes('새해라님의 목장'), mk, e]; }""")
    ok('903 · 904: 편성표에서 함께 바뀌는 배우자를 세고, 목장을 지우면 셀도 비우며, 배우자를 따라 다시 채워지면 알린다', r == [True, ['새해다'], ['', '', '', '']], r)

    section('교적 상태 "타교인"(2026-12-23 교역자: "자녀가 타교회 출석하는 상황을 알아보기 힘듭니다")')
    g = fam20("const h = nh(), o = {}; o.a = mk(h, { name: '쑥국가', rel: '세대주', sex: '남', birth: '1960-01-01', dept: '장년부' }).id; o.b = mk(h, { name: '쑥국나', rel: '딸', sex: '여', birth: '1990-01-01', dept: '장년부', parish: '1목장' }, 1).id; setSide('a'); reindex(); return o;")
    n0 = ev("statsData().n"); ev("i => openHouse(IDX.person.get(i).hid, i)", g['b']); page.wait_for_timeout(120); page.click('[data-act="edit"]'); page.select_option(f'[data-b="p|{g["b"]}|status"]', '타교인'); page.fill(f'[data-b="p|{g["b"]}|statusNote"]', '가상교회 출석'); page.keyboard.press('Control+s'); page.wait_for_timeout(300)
    TX = f'tr[data-mid="{g["b"]}"]'; r = [toast('이제 쑥국가님 카드의 가족사항에'), ev("i => { const p = IDX.person.get(i); return [p.status, p.note, p.statusNote, p.statusDate]; }", g['b']), ev("statsData().n") - n0, ev("S.mid") == g['a'], page.inner_text(f'.kchip[data-mid="{g["b"]}"] .oc'), page.inner_text(TX + ' .tag'), '가상교회 출석' in ev("i => cardPrintHTML(IDX.person.get(i).hid, i, false, false)", g['a'])]
    page.click(TX + ' .nm'); r += [toast('타교인이라 교적 카드가 없습니다'), ev("S.mid") == g['a']]; ev("() => { S.r = null; S.view = 'roster'; render(); setPreset('out'); render(); }"); page.wait_for_timeout(100); r += ['쑥국나' in page.inner_text('#r-table'), page.input_value('[data-f="status"]')]
    ok('교적 상태에서 타교인을 고르면 재적에서 빠지고 카드가 없어지며, 다니는 교회는 기타로 옮겨 가족 줄 · 가족 관계 · 인쇄 · 명단에 보인다. 눌러도 열리지 않고 알린다', r == [True, ['타교인', '가상교회 출석', '', ''], -1, True, '타교인', '타교인', True, True, True, True, '@non'], r)
    ev("i => openHouse(IDX.person.get(i).hid, i)", g['a']); page.wait_for_timeout(120); H = ev(f"$('.fam {TX}').offsetHeight"); page.click('[data-act="edit"]'); q = [ev(f"$('.fam {TX}').offsetHeight") == H, ev(f"(e => e.scrollWidth <= e.clientWidth)($('.fam {TX} td.x'))")]; page.click(TX + ' .stb'); page.click('#pop-menu button:has-text("재적")'); q += [page.inner_text(TX + ' .stb')]; page.keyboard.press('Control+s'); page.wait_for_timeout(300); q += [ev("i => [IDX.person.get(i).status, IDX.person.get(i).dept]", g['b'])]; page.click(TX + ' .nm'); page.wait_for_timeout(100); q += [ev("S.mid") == g['b']]
    ok('부모의 카드에서 "수정"을 누르고 가족 줄의 "타교인"을 누르면 상태를 바꾼다. 재적이 되면 카드가 다시 열린다', q == [True, True, '재적', ['재적', '장년부'], True], q)
    ev("async i => { DB.people = DB.people.filter(p => p.id !== i); const o = DB.people.find(p => p.name === '쑥국나'); o.status = '비교인'; o.rel = '세대주'; await commit(); openHouse(o.hid, o.id); }", g['a']); page.wait_for_timeout(120); r = [ev("IDX.person.get(S.mid).name")]
    g = fam20("const h = nh(), h2 = nh(), o = {}; o.f = mk(h, { name: '쑥집부', rel: '세대주', sex: '남', birth: '1960-01-01', dept: '장년부' }).id; o.y = mk(h, { name: '쑥집둘', rel: '딸', sex: '여', birth: '1995-01-01', dept: '장년부' }, 1).id; o.x = mk(h2, { name: '쑥집큰', rel: '세대주', sex: '여', birth: '1990-01-01', dept: '장년부', pa: o.f }).id; reindex(); return o;")
    FR = lambda k: (ev("i => openHouse(IDX.person.get(i).hid, i)", g[k]), page.wait_for_timeout(120), ev("[...$$('.fam tr[data-far]')].map(t => [...t.querySelectorAll('input')].slice(0, 2).map(i => i.value).concat(t.querySelector('.tag').textContent).join('/'))"))[2]
    r += [FR('f'), FR('y'), FR('x'), '쑥집큰' in ev("i => cardPrintHTML(IDX.person.get(i).hid, i, false, false)", g['y'])]
    ok('가정에 비교인 한 분뿐이면 카드가 열린다. 분가한 형제자매도 서로의 가족사항 아래에 나온다(본가 · 분가)', r == ['쑥국나', ['쑥집큰/딸/분가'], ['쑥집큰/언니/분가'], ['쑥집부/아버지/본가', '쑥집둘/여동생/본가'], True], r)

    section('떠난 날은 비워 두고 사람이 적는다 · 교육부 명단의 단추(2026-12-23 교역자)')
    g = fam20("const o = {}; ['가', '나', '다'].forEach((n, i) => { o['p' + i] = mk(nh(), { name: '쑥길' + n, rel: '세대주', sex: '남', birth: '1960-01-01', dept: '장년부' }).id; }); setSide('a'); reindex(); return o;")
    n0 = ev("statsData().gone.reduce((a, x) => a + x[1], 0)"); ev("i => openHouse(IDX.person.get(i).hid, i)", g['p0']); page.wait_for_timeout(120); page.click('[data-act="edit"]'); page.select_option(f'[data-b="p|{g["p0"]}|status"]', '이명'); page.keyboard.press('Control+s'); page.wait_for_timeout(300)
    ev("o => { S.r = null; S.view = 'roster'; render(); S.r.picked = new Set([o.p1, o.p2]); drawRoster(); }", g); page.click('[data-act="r-stand"][data-op="out"]'); r = [page.input_value('#so-date')]; page.locator('#modal .modal-btns .primary').click(); page.wait_for_timeout(200)
    r += [ev("o => [o.p0, o.p1, o.p2].map(i => [IDX.person.get(i).status, IDX.person.get(i).statusDate])", g), ev("statsData().gone.reduce((a, x) => a + x[1], 0)") - n0]
    ev("() => { S.view = 'stats'; render(); }"); page.click('[data-act="s-pick"][data-k="gone"][data-v="-"]'); r += ['쑥길가' in page.inner_text('#st-side')]; page.click('[data-act="s-list"][data-ed="1"]')
    CE = lambda i, k: f'#r-table tr[data-id="{g[i]}"] td[data-c="{k}"]'; page.click(CE('p1', 'statusDate')); page.fill('.ce', '2019'); page.keyboard.press('Enter'); page.wait_for_timeout(100); page.keyboard.press('Escape'); page.click(CE('p2', 'statusDate')); page.fill('.ce', ev("(YEAR() + 1) + '-12-31'")); page.keyboard.press('Enter'); r += [toast('오늘보다 뒤')]; page.keyboard.press('Escape'); r += [ev("o => [o.p1, o.p2].map(i => IDX.person.get(i).statusDate)", g)]
    ev("setSide('e'); S.view = 'roster'; render()"); r += [ev("[...$$('.chips-row .chip')].map(c => c.textContent).filter(t => ['환우', '직분자', '전도회별', '이명·전출·소천'].includes(t)).length")]; ev("setSide('a'); render()"); r += [ev("[...$$('.chips-row .chip')].map(c => c.textContent).filter(t => ['환우', '직분자', '전도회별', '이명·전출·소천'].includes(t)).length")]
    ok('이명 · 제적으로 바꿔도 떠난 날은 비어 있고 올해 떠난 분으로 세지 않는다. 현황에서 날짜 없는 분을 모아 명단에서 바로 적는다. 교육부 명단에는 네 단추가 없다', r == ['', [['이명', ''], ['제적', ''], ['제적', '']], 0, True, True, ['2019', ''], 0, 4], r)

    section('지난 기록: 해마다 연말의 모습을 남기고, 카드 · 현황에서 본다(2026-12-24 교역자)')
    ev("() => { window.__keep = JSON.stringify(DB); DB.reports = DB.reports.filter(r => r.kind !== 'snap'); reindex(); }")
    g = fam20("const o = {}, a = nh(), b = nh(); o.a = mk(a, { name: '쑥해가', rel: '세대주', sex: '남', birth: '1960-06-01', dept: '장년부', parish: '44목장', group: '2셀', office: '집사', faith: '세례' }).id; o.b = mk(b, { name: '쑥해나', rel: '세대주', sex: '여', birth: '2015-03-01', dept: '초등부', group: '햇살반', uy: '2027' }).id; reindex(); return o;")
    page.clock.set_fixed_time('2028-01-02T10:00:00+09:00')
    r = ev("""async o => { ROLL.y = 0; await yearRoll(); const p = IDX.person.get(o.a), q = IDX.person.get(o.b); p.parish = '77목장'; p.group = '1셀'; p.office = '권사'; reindex(); await commit(); const n = snaps(2027).length; ROLL.y = 0; await yearRoll(); return [q.dept, pastUnits(p), pastUnits(q).filter(x => x[0] === 2027), n === snaps(2027).length && n === DB.lists.depts.length, snapPs(2027).find(x => x.id === o.a).office]; }""", g)
    ok('새해에 카드를 바로 고쳐도 지난해의 목장 · 셀이 남고, 한 번 남긴 것은 다시 쓰지 않는다. 올라간 학생도 지난해 부서 · 반으로', r == ['중고등부', [[2027, '장년부 44목장 2셀']], [[2027, '초등부 햇살반']], True, '집사'], r)
    ev("i => { setSide('a'); openHouse(IDX.person.get(i).hid, i); }", g['a']); page.wait_for_timeout(120); r = [page.inner_text('.pastu')]
    page.click('.tab[data-view="stats"]'); r += [page.locator('.st-todo').count(), ev("statsData().n")]; page.select_option('#st-y', '2027'); page.wait_for_timeout(100); r[2] = r[2] == ev("statsData().n"); r += [page.locator('.st-todo').count(), '2027년 말 기준' in page.inner_text('.page-head'), '2027년 떠난 분' in page.inner_text('.tiles')]
    page.click('.st-k[data-v="44목장"]'); r += [page.inner_text('#st-side').split('쑥해가')[1].strip().split()[0], page.locator('[data-act="s-list"]').count(), '2027년 말 기준' in ev("statsPrintHTML()")]; ev("S.st = { side: 'a', k: 'mok', v: '77목장', s: '', d: '' }"); r += [ev("statPick(S.st).ps.length")]; page.select_option('#st-y', ''); r += [ev("statPick({ k: 'mok', v: '77목장' }).ps.map(p => p.name)"), page.locator('.st-todo').count()]
    ok('카드에는 "지난 소속", 현황에서는 해를 골라 그해 연말의 숫자와 이름(그때 나이)을 본다. 지난해를 볼 때는 챙길 것 · 고치기가 없다', r == ['지난 소속\n2027년 장년부 44목장 2셀', 1, True, 0, True, True, '67세', 0, True, 0, ['쑥해가'], 1], r)
    page.clock.set_fixed_time(NOW()); ev("async () => { DB = fixDB(JSON.parse(window.__keep)); S.r = null; S.sy = 0; ROLL.y = 0; reindex(); await commit(); setSide('a'); render(); }")

    section('명단을 출석부 틀의 엑셀로(2026-12-23 교역자)')
    g = fam20("const o = {}; [['달래가',2002,'남','청년부','1목장'],['달래나',2001,'여','청년부',''],['달래다',2008,'여','중고등부','고3']].forEach(([n, y, x, d, c]) => { o[n] = mk(nh(), { name: n, rel: '세대주', sex: x, birth: y + '-03-02', dept: d, group: c, phone: '010-0000-0001', note: n === '달래가' ? '5월 입대\\n<확인>' : '' }).id; }); reindex(); return o;")
    ev("o => { setSide('e'); S.r = null; S.view = 'roster'; render(); S.r.f.dept = '청년부'; DB.people.forEach(p => { if (p.dept === '청년부' && !p.name.startsWith('달래')) p.status = '이명'; if (p.dept === '중고등부' && yrMove(p, 2027) && !p.name.startsWith('달래')) p.status = '이명'; }); S.r.cols.push('note'); DB.att.push({ id: '청년부|2027-01-03', dept: '청년부', date: '2027-01-03', m: { [o['달래가']]: 1, [o['달래나']]: 0 } }); reindex(); renderRoster(); }", g)
    page.click('[data-act="r-xlsx"]'); mt = page.inner_text('#modal'); 
    with page.expect_download() as d: page.click('#modal .primary')
    import openpyxl as oxl; ws = oxl.load_workbook(__import__('io').BytesIO(open(d.value.path(), 'rb').read())).active; HD = [c.value for c in ws[1]]; sun = [c.value for c in ws[2]][7:-1]; mg = {str(m) for m in ws.merged_cells.ranges}
    r = [d.value.suggested_filename, '1명이 올라옵니다' in mt.replace('\n', ''), HD[:8], HD[-1], len(sun), sun[:6], {'A1:A2', 'H1:L1', 'M1:P1', 'BH1:BH2'} <= mg, [[c.value for c in ws[i]][1:8] for i in (3, 4, 5, 6)], ws['A54'].value, [ws['B%d' % i].value for i in (55, 56, 57)], [ws['A%d' % i].value for i in (58, 59, 60)], ws['H55'].value, ws['BH3'].value, ws['A1'].fill.fgColor.rgb, ws['B3'].border.left.style, ws['A1'].font.name]
    ok('청년부 명단을 받으면 보내 주신 틀 그대로: 머리글 · 달 · 2027년의 주일 · 52줄 · 남/여/합계 · 교역자/부장/부감. 새해에 올라올 분을 더할 수 있고, 적어 둔 출석이 들어간다',
       r == ['2027청년부출석부.xlsx', True, ['연번', '이름', '생년월일', '성별', '연락처', '특이사항', '목장', '1월'], '합계', 52, [3, 10, 17, 24, 31, 7], True, [['달래가', '2002-03-02', '남', '010-0000-0001', '5월 입대 / <확인>', '1목장', 1], ['달래나', '2001-03-02', '여', '010-0000-0001', None, None, None], ['달래다', '2008-03-02', '여', '010-0000-0001', None, None, None], [None] * 7], 52, ['남', '여', '합계'], ['교역자', '부장', '부감'], '=SUMIF($D$3:$D$54,"남",H$3:H$54)', '=SUM(H3:BG3)', 'FFFBE4D5', 'medium', '맑은 고딕'], r)
    page.click('[data-act="r-preset"][data-k="addr"]')
    with page.expect_download() as d: page.click('[data-act="r-xlsx"]')
    r = [d.value.suggested_filename.startswith('교적부 '), ev("[yearSundays(2028).length, yearSundays(2028)[0], yearSundays(2027).length]")]; ok('주소록 같은 명단은 보이는 칸 그대로 받는다', r == [True, [53, '2028-01-02', 52]], r); ev("() => { DB.att = DB.att.filter(x => x.date !== '2027-01-03'); }")

    section('실물 카드 스캔 — 그 자리에서 바꿔 보기 · 한꺼번에 넣기(2026-12-23 교역자)')
    import base64 as b64m
    def WF(js, *a):   # CSP 때문에 wait_for_function은 되풀이해 물을 수 없다
        for _ in range(160):
            if ev(js, *a): return
            page.wait_for_timeout(50)
        raise Exception('기다림: ' + js)
    IMG = lambda n, w=2600, h=1800: {'name': n, 'mimeType': 'image/png', 'buffer': b64m.b64decode(ev("([w, h]) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.fillStyle = '#a00'; x.fillRect(0, 0, 300, 200); return c.toDataURL('image/png').split(',')[1]; }", [w, h]))}
    def PDF(n):
        kids = ' '.join(f'{3 + i} 0 R' for i in range(n)); objs = ['<</Type/Catalog/Pages 2 0 R>>', f'<</Type/Pages/Count {n}/Kids[{kids}]>>'] + ['<</Type/Page/Parent 2 0 R/MediaBox[0 0 600 400]>>'] * n; b = b'%PDF-1.4\n'; at = []
        for i, o in enumerate(objs): at.append(len(b)); b += f'{i + 1} 0 obj{o}endobj\n'.encode()
        x = len(b); return b + (f'xref\n0 {len(objs) + 1}\n0000000000 65535 f \n' + ''.join(f'{a:010d} 00000 n \n' for a in at) + f'trailer<</Size {len(objs) + 1}/Root 1 0 R>>\nstartxref\n{x}\n%%EOF').encode()
    g = fam20("const h = nh(), a = mk(h, { name: '메꽃가', rel: '세대주', sex: '남', dept: '장년부' }), b = mk(h, { name: '메꽃나', rel: '배우자', sex: '여', dept: '장년부' }, 1), c = mk(nh(), { name: '메꽃다', rel: '세대주', dept: '장년부' }), d = mk(nh(), { name: '메꽃라', rel: '세대주', dept: '장년부' }), e = mk(nh(), { name: '메꽃라', rel: '세대주', dept: '장년부' }); setSide('a'); reindex(); return { a: a.id, b: b.id, c: c.id, d: d.id, e: e.id };")
    OPN = lambda k: (ev("i => openHouse(IDX.person.get(i).hid, i)", g[k]), page.wait_for_timeout(120)); SC = lambda k: ev("i => (IDX.person.get(i).scan || []).map(x => x.r)", g[k]); OPN('a'); page.click('[data-act="scan-pane"]'); page.set_input_files('#sc-file', [IMG('b2.png'), IMG('b1.png', 1000, 700)]); page.wait_for_selector('#sc-img'); page.wait_for_timeout(200)
    r = [SC('a'), ev("[...$$('#sc-tabs button')].map(b => b.textContent)"), ev("[$('#sc-img').naturalWidth, $('#sc-img').naturalHeight]")]; page.click('[data-sc="tab"][data-i="1"]'); page.wait_for_timeout(200); r += [ev("[$('#sc-img').naturalWidth, $('#sc-img').naturalHeight]")]; page.click('[data-sc="rot"]'); page.wait_for_timeout(250); r += [ev("[$('#sc-img').naturalWidth, $('#sc-img').naturalHeight]"), SC('a')]; page.click('[data-sc="swap"]'); page.wait_for_timeout(200); r += [SC('a')]
    ok('카드 자리에 스캔을 넣는다: 파일 이름 차례로 앞면 · 뒷면, 큰 그림은 긴 쪽 2000점으로, 돌리기 · 앞뒤 바꾸기', r == [[0, 0], ['앞면', '뒷면'], [1000, 700], [2000, 1385], [1385, 2000], [0, 1], [1, 0]], r)
    OPN('d'); page.click('[data-act="scan-pane"]'); T4 = lambda: ev("[$$('#sc-tabs button').map(b => b.textContent + (b.classList.contains('on') ? '*' : '') + (b.disabled ? '-' : '')).join(), $('#sc-add').textContent, $('#sc-shot').textContent, !!$('.sc-empty')]"); FIT = lambda: ev("(() => { const v = $('#sc-view'), r = $('#sc-img').getBoundingClientRect(), b = v.getBoundingClientRect(); return [r.top >= b.top - 1 && r.bottom <= b.bottom + 1 && r.left >= b.left - 1 && r.right <= b.right + 1, v.scrollHeight > v.clientHeight + 1]; })()"); r = [T4()]; page.set_input_files('#sc-file', [IMG('t1.png', 900, 1300)]); page.wait_for_selector('#sc-img'); page.wait_for_timeout(250); r += [T4(), FIT()]
    page.click('[data-sc="fit"]'); r += [FIT()[1]]; page.click('[data-sc="fit"]'); r += [FIT()]; page.set_viewport_size({'width': 1100, 'height': 640}); page.wait_for_timeout(150); r += [FIT()]; page.set_viewport_size({'width': 1440, 'height': 900}); page.click('#sc-tabs [data-i="1"]'); r += [T4(), page.is_visible('.sc-empty label[for="sc-file"]'), page.is_disabled('[data-sc="del"]'), page.is_visible('.sc-empty .sc-cam')]
    ev("window.__el = $('.sc-empty')"); ev("render1()"); r += [ev("window.__el === $('.sc-empty') && $('#sc-cam').getAttribute('capture')")]; page.set_input_files('#sc-cam', [IMG('image.jpg', 1300, 900)]); page.wait_for_selector('#sc-img'); page.wait_for_timeout(250); r += [T4(), SC('d'), FIT()]
    page.click('[data-sc="del"]'); modal('지우기'); page.wait_for_timeout(250); I2 = IMG('세로.png', 900, 1300); page.set_input_files('#sc-file', [I2]); page.wait_for_selector('#sc-img'); page.wait_for_timeout(300); q0 = ev("(() => { const im = $('#sc-img'), c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const x = c.getContext('2d'); x.drawImage(im, 0, 0); const red = (a, b) => x.getImageData(a, b, 1, 1).data[1] < 80; return [im.naturalWidth > im.naturalHeight, red(20, c.height - 20) && !red(20, 20), document.body.innerText.includes('가로로 돌렸습니다')]; })()")
    ok('세로로 찍힌 사진은 넣을 때 시계 반대 방향으로 90° 돌려 가로로 넣는다', q0 == [True, True, True], q0)
    NV = lambda: ev("[$('[data-sc=\"prev\"]').hidden, $('[data-sc=\"next\"]').hidden, SCAN.i]"); W3 = lambda: page.wait_for_timeout(350); q1 = [NV()]; page.click('[data-sc="prev"]'); W3(); q1 += [NV()]; page.click('[data-sc="next"]'); W3(); q1 += [NV()]; page.focus('#sc-view'); page.keyboard.press('ArrowLeft'); W3(); q1 += [NV()]; page.focus('#sc-view'); page.keyboard.press('ArrowRight'); W3(); q1 += [NV(), ev("(() => { const v = $('#sc-view').getBoundingClientRect(), b = $('.sc-nav.l').getBoundingClientRect(); return b.left >= v.left && b.top > v.top && b.bottom < v.bottom; })()")]
    ok('사진 좌우의 ‹ ›로 앞면 · 뒷면을 오간다. 맨 앞 · 맨 뒤에서는 그쪽 단추가 없고, 키보드 ← →도 된다', q1 == [[False, True, 1], [True, False, 0], [False, True, 1], [True, False, 0], [False, True, 1], True], q1)
    GR = lambda: ev("(() => { const v = $('#sc-view').getBoundingClientRect(), r = $('#sc-img').getBoundingClientRect(); return [Math.abs(v.height - Math.min(r.height, 1e4)) < 2, Math.abs(r.width - v.width) < 2, Math.round(v.height)]; })()"); page.set_viewport_size({'width': 390, 'height': 800}); page.wait_for_timeout(200); q = [GR()]
    for _ in range(6): page.click('[data-sc="in"]')
    q += [GR()]; page.click('[data-sc="fit"]'); q += [GR()]; page.click('#sc-tabs [data-i="0"]'); page.wait_for_timeout(300); q += [GR(), FIT()]; page.set_viewport_size({'width': 1440, 'height': 900}); page.wait_for_timeout(200); page.click('#sc-tabs [data-i="1"]'); page.wait_for_timeout(300)
    ok('휴대폰에서는 보는 자리의 높이가 사진에 꼭 맞아 위아래에 회색이 없다. 크게 하면 화면이 닿는 데까지 커지고, 맞춤이면 돌아온다', q[0][:2] == [True, True] and not q[1][0] and q[0][2] < q[1][2] <= 480 and q[2] == q[0] and q[3][0] and q[4][0], q)
    for _ in range(2): page.click('[data-sc="del"]'); modal('지우기'); page.wait_for_timeout(250)
    r += [SC('d')]
    ok('실물 카드는 처음부터 창에 맞춰 통째로 보이고(창 크기를 바꿔도), 앞면만 있으면 "+ 뒷면" 탭과 "뒷면 올리기 · 찍기" 단추가 나온다. 찍는 칸은 뒤쪽 카메라를 열고, 그 사이 화면이 다시 그려져도 그대로', r == [['+ 앞면*,+ 뒷면-', '앞면 올리기', '앞면 찍기', True], ['앞면*,+ 뒷면', '뒷면 올리기', '뒷면 찍기', False], [True, False], True, [True, False], [True, False], ['앞면,+ 뒷면*', '뒷면 올리기', '뒷면 찍기', True], True, True, False, 'environment', ['앞면,뒷면*', '쪽 더하기', '쪽 찍기', False], [0, 0], [True, False], []], r)
    LS = lambda: ev("[$('#list-count').textContent, $$('#list-body .li').map(b => b.dataset.hid)]"); ev("(async () => { if (S.editing) return; go('card'); })()"); page.wait_for_selector('#f-scan'); n0 = LS(); page.check('#f-scan'); a1 = LS(); H = ev("$$('#list-body .li').every(b => famOf(b.dataset.hid).some(q => scanOf(q).length))"); page.click('#seg-mode [data-mode="person"]'); a2 = LS(); page.fill('#q', '없는이름가나'); a3 = page.inner_text('#list-body'); page.fill('#q', ''); page.click('#seg-mode [data-mode="house"]'); page.uncheck('#f-scan'); a4 = LS()
    ok('교적 목록의 "실물 카드 있음"을 켜면 스캔을 넣어 둔 가정만 나온다(사람으로 볼 때는 그 가정의 분들). 끄면 돌아온다', H and 0 < len(a1[1]) < len(n0[1]) and a1[0] == f'{len(a1[1])}가정' and len(a2[1]) >= len(a1[1]) and '실물 카드가 있는 가정에서는' in a3 and a4 == n0, [n0[0], a1[0], a2[0], a3[:40], a4[0]])
    OPN('a'); page.click('[data-act="scan-pane"]'); page.wait_for_selector('#sc-img')
    HB = f'[data-b="p|{g["a"]}|hobby"]'; PB = '[data-act="scan-pane"]'; BX = lambda: ev("(r => [r.x, r.y, r.width].map(Math.round))($('.scan-b').getBoundingClientRect())"); r = [page.is_visible('.kform'), page.inner_text(PB)]; x1 = BX(); page.keyboard.press('Escape'); r += [page.locator('#scanpane').count(), page.is_visible('.kform'), page.inner_text(PB), BX() == x1]
    page.click(PB); page.wait_for_selector('#sc-img'); page.click('[data-act="edit"]'); r += [page.is_visible(HB)]; page.fill(HB, '낚시'); page.click(PB); page.wait_for_selector('#sc-img'); r += [page.is_visible(HB)]; page.click('[data-sc="rot"]'); page.wait_for_timeout(150); page.click(PB); r += [page.input_value(HB), ev("S.editing")]; page.click(PB); page.keyboard.press('Control+s'); WF('!S.editing'); r += [SC('a'), ev("i => IDX.person.get(i).hobby", g['a']), page.is_visible('.kform')]
    ok('실물 카드를 누르면 교인기록카드 자리가 스캔으로 바뀌고, 같은 단추나 Esc로 돌아온다. 단추 자리는 그대로이고, 고치던 것은 남으며, 저장하면 전산 카드로 돌아온다', r == [False, '전산 카드', 0, True, '실물 카드', True, True, False, '낚시', True, [2, 0], '낚시', True], r)
    page.click(PB); page.wait_for_selector('#sc-img'); ev("window.__pd = printDoc; printDoc = h => { window.__ph = h; }"); page.click('[data-act="print-card"]'); page.wait_for_timeout(500); r = [ev("(__ph.match(/sc-pg/g) || []).length")]; ev("printDoc = window.__pd"); OPN('b'); r += [page.is_visible('.kform'), page.locator('#scanpane').count()]; page.click(PB); page.wait_for_selector('#sc-img'); r += [page.inner_text('#sc-who')]; OPN('c'); page.click(PB); r += [page.is_visible('.sc-empty')]; page.click('#more'); page.click('#more-pop [data-view="set"]'); r += [page.locator('#scanpane').count(), ev("document.body.classList.contains('sc-open')")]
    ok('스캔을 보는 동안의 인쇄는 스캔을 인쇄한다. 다른 분을 열면 전산 카드부터, 배우자는 같은 가정의 것을 보이고, 없는 분은 넣는 칸을 보이며, 다른 화면으로 가면 닫힌다', r == [2, True, 0, '메꽃가님의 카드(같은 가정)', True, 0, False], r)
    go_data(); page.set_input_files('#d-scan', [IMG('메꽃다_앞.png', 900, 600), IMG('메꽃다_뒤.png', 900, 600), IMG('메꽃라.png', 900, 600), {'name': '묶음.pdf', 'mimeType': 'application/pdf', 'buffer': PDF(3)}]); page.wait_for_selector('.modal.si'); page.wait_for_selector('#si-imgs img')
    N = lambda: page.inner_text('#si-n'); SV = '[data-si="save"]'; r = [N(), page.input_value('#si-q'), page.is_enabled(SV), page.inner_text('#si-auto')]; page.click('#si-auto'); WF("SI.at === 2 && !SI.busy"); r += [SC('c'), N(), page.input_value('#si-q'), page.locator('#si-list [data-pick]').count(), page.is_enabled(SV)]
    RDY = lambda: WF("SI.ready && !SI.busy"); RDY(); page.locator(f'#si-list [data-pick="{g["e"]}"]').click(); page.keyboard.press('Enter'); WF("SI.at === 3 && !SI.busy"); r += [SC('d'), SC('e'), N()]
    ok('한꺼번에 넣기: 파일 이름의 교인을 찾아 두고, 같은 이름이 둘이면 고르게 한다', r == ['2 / 6쪽 · 넣은 분 0명', '메꽃다', True, '파일 이름으로 찾은 1명(2쪽) 한꺼번에 넣기', [0, 0], '3 / 6쪽 · 넣은 분 1명', '메꽃라', 2, False, [], [0], '5 / 6쪽 · 넣은 분 2명'], r)
    page.wait_for_selector('#si-imgs img'); page.fill('#si-q', '메꽃마'); page.click('[data-si="new"]'); WF("SI.at === 5 && !SI.busy"); r = [ev("DB.people.filter(p => p.name === '메꽃마').map(p => [p.dept, p.rel, p.status, p.scan.length])")]; page.keyboard.press('Escape'); r += [page.is_visible('.modal.si')]; page.click('[data-si="undo"]'); WF("SI.at === 3 && !SI.busy"); r += [ev("DB.people.filter(p => p.name === '메꽃마').length")]
    page.click('[data-si="more"]'); page.fill('#si-q', '메꽃나'); RDY(); page.keyboard.press('Enter'); WF("SI.at === 6 && !SI.busy"); r += [SC('b'), page.is_enabled(SV)]; page.click('[data-si="end"]'); r += ['3가정' in page.inner_text('.di[data-k="scan"]') or page.inner_text('.di[data-k="scan"]')[:60]]
    ok('PDF 한 묶음도 두 쪽씩 나누어 보고, 카드가 없는 분은 새로 만들어 넣으며(되돌리면 새 카드도 없어진다), 쪽 수를 늘릴 수 있다', r[:5] == [[['장년부', '세대주', '재적', 2]], True, 0, [0, 0, 0], False], r)
    r = ev("""async o => { const A = IDX.person.get(o.d), k = scanOf(IDX.person.get(o.e))[0].k; const j = { scan: scanOf(IDX.person.get(o.e)), doc: 'scan' in personDoc(IDX.person.get(o.e)) }; return [j.scan.length, !j.doc && !!(await Store.scanGet(k)), j.scan[0].k === k]; }""", g); OPN('e'); page.click('[data-act="scan-pane"]'); page.click('[data-sc="del"]'); modal('지우기'); page.wait_for_selector('.sc-empty'); r += [SC('e')]; page.keyboard.press('Escape'); r += [page.locator('#scanpane').count()]
    page.keyboard.press('Escape'); ev("() => { DB.people.forEach(p => { delete p.scan; }); return commit(); }"); go_data(); page.set_input_files('#d-scan', [{'name': '01.pdf', 'mimeType': 'application/pdf', 'buffer': PDF(3)}, {'name': '02.pdf', 'mimeType': 'application/pdf', 'buffer': PDF(2)}, IMG('메꽃가_메꽃다.png', 900, 600)]); page.wait_for_selector('.modal.si'); q = [ev("SI.pages.map(p => p.nm)"), ev("siTake()")]
    RDY(); page.fill('#si-q', '메꽃가'); page.keyboard.down('Enter'); page.keyboard.down('Enter'); page.wait_for_timeout(60); page.keyboard.up('Enter'); WF("SI.at === 2 && !SI.busy"); q += [ev("siTake()")]; RDY(); page.fill('#si-q', '메꽃다'); page.keyboard.press('Enter'); WF("SI.at === 3 && !SI.busy"); q += [ev("siTake()"), SC('a'), SC('c')]
    RDY(); page.fill('#si-q', '메꽃바'); page.click('[data-si="new"]'); WF("SI.at === 5 && !SI.busy"); ev("async () => { const p = DB.people.find(p => p.name === '메꽃바'); p.office = '집사'; await commit(); }"); page.click('[data-si="undo"]'); WF("SI.at === 3 && !SI.busy"); q += [ev("DB.people.filter(p => p.name === '메꽃바').map(p => [p.office, (p.scan || []).length])")]
    page.fill('#si-q', '메꽃다'); RDY(); ev("i => { IDX.person.get(i).name = '메꽃사'; reindex(); }", g['c']); page.keyboard.press('Enter'); page.wait_for_timeout(150); q += [toast('다시 골라'), SC('c')]; ev("i => { IDX.person.get(i).name = '메꽃다'; reindex(); }", g['c']); page.click('[data-si="end"]')
    ok('862 · 863 · 865 ~ 867: 두 이름이 든 파일은 고르지 않고, PDF가 끝나면 묶음도 끊고, Enter를 잇달아 눌러도 한 분만, 그 사이 적은 새 카드는 되돌려도 남고, 고른 뒤 바뀐 분은 다시 고르게 한다', q == [['', '', '', '', '', ''], 2, 1, 2, [0, 0], [0], [['집사', 0]], True, [0]], q)
    ev("() => { DB.people.forEach(p => { delete p.scan; }); return commit(); }"); go_data(); page.set_input_files('#d-scan', [IMG('메꽃가.png', 1100, 760), IMG('메꽃나.png', 900, 600), IMG('메꽃다.png', 900, 600), {'name': '메꽃차.png', 'mimeType': 'image/png', 'buffer': b'broken'}]); page.wait_for_selector('.modal.si'); RDY(); page.click('[data-rot="0"]'); q = [ev("document.activeElement.id")]; RDY(); page.click('#si-auto'); WF("SI.at === 3 && !SI.busy"); q += [ev("async i => { const im = await scanImg(await scanData(IDX.person.get(i).scan[0].k)); return im.naturalWidth < im.naturalHeight; }", g['a'])]
    page.click('[data-si="undo"]'); WF("SI.at === 2 && !SI.busy"); page.click('[data-si="undo"]'); WF("SI.at === 1 && !SI.busy"); q += [page.input_value('#si-q'), SC('a'), SC('b'), SC('c')]; page.click('[data-si="skip"]'); page.click('[data-si="skip"]'); page.fill('#si-q', '메꽃차'); page.click('[data-si="new"]'); page.wait_for_timeout(300); q += [ev("DB.people.filter(p => p.name === '메꽃차').length"), toast('읽지 못했습니다')]; page.click('[data-si="end"]')
    ok('872 ~ 874: 돌려 놓은 방향은 한꺼번에 넣을 때도 그대로, 되돌리면 마지막에 넣은 분부터 다시 나오고, 읽지 못한 그림으로 빈 카드를 만들지 않는다', q == ['si-q', True, '메꽃나', [0], [], [], 0, True], q)
    OPN('b'); page.click(PB); page.wait_for_selector('#sc-img'); q = [page.inner_text('#sc-add'), page.inner_text('#sc-own')]; page.set_input_files('#sc-file3', IMG('x.png', 500, 900)); WF("i => (IDX.person.get(i).scan || []).length === 1", g['b']); page.wait_for_timeout(200); q += [SC('a'), page.inner_text('#sc-who'), page.is_visible('#sc-own')]; page.set_input_files('#sc-file', IMG('y.png', 1400, 1000)); WF("i => IDX.person.get(i).scan.length === 2", g['b']); page.wait_for_timeout(300); ev("() => { window.print = () => {}; }"); page.click('[data-act="print-card"]'); WF("document.querySelectorAll('#print .sc-pg').length === 2"); page.emulate_media(media='print'); pdf = page.pdf(prefer_css_page_size=True); page.emulate_media(media='screen'); q += [len(__import__('re').findall(rb'/Type\s*/Page[^s]', pdf)), ev("$('#print').innerHTML = ''") or 0]
    ok('875 · 876: 배우자의 카드에서는 누구에게 더하는지 적고 따로 넣을 수 있다. 스캔 한 쪽은 종이 한 장으로(가로 · 세로)', q == ['메꽃가님 뒷면 올리기', '메꽃나님 카드로 따로 넣기', [0], '', False, 2, 0], q); page.keyboard.press('Escape')
    q = ev("""async i => { const old = localStorage.setItem.bind(localStorage), S0 = Storage.prototype.setItem; const was = localStorage.getItem(Store.CKEY); Storage.prototype.setItem = function (k, v) { if (k === Store.CKEY) throw new Error('quota'); return S0.call(this, k, v); }; const r = await scanAdd(i, ['data:image/jpeg;base64,AA']); Storage.prototype.setItem = S0; return [r, localStorage.getItem(Store.CKEY) === was, scanOf(IDX.person.get(i)).length]; }""", g['b']); q += [toast('이 브라우저의 작은 자리')]
    ok('878: 체험판의 자리가 모자라면 넣지 못했다고 알리고, 넣어 둔 것은 지우지 않는다', q == [None, True, 2, True], q)
    ok('쪽을 지우면 다시 넣는 칸이 나온다', r == [1, True, True, [], 0], r)

    section('31차 검토(GPT) 906 ~ 935 — 체험판에서')
    r = ev("""async () => { const mk = (n, o) => { const h = { id: uid(), address: '', tel: '', housing: '', updated: '' }, p = Object.assign(P0(), { id: uid(), hid: h.id, rel: '세대주', status: '재적', name: n, sex: '남' }, o); DB.houses.push(h); DB.people.push(p); return p.id; }, Y = upYear(), G = i => IDX.person.get(i);
      const a = mk('쑥부가', { dept: '초등부', birth: (Y - 11) + '-03-01', group: '햇살반', plan: { [Y]: { g: '보라반' } } }), b = mk('쑥부나', { dept: '초등부', birth: (Y - 13) + '-03-01', group: '6학년' }), c = mk('쑥부다', { dept: '중고등부', birth: (Y - 19) + '-03-01', group: '고3' }); reindex(); setSide('e'); S.r = null; S.view = 'roster'; render(); setPreset('up');
      const up = async (op, ...L) => { L.forEach(i => S.r.picked.add(i)); await ACT['r-up']({ dataset: { op } }); }, V = i => { const p = G(i); return [p.dept, p.group || '', p.plan ? JSON.stringify(p.plan[Y] || null) : null, (upOf(p) || {}).k || '', p.gAdj || '', upWhy(p).w || '']; };
      upPut(G(a), '중고등부', Y, '월반'); await commit(); const r1 = [V(a)]; upPut(G(a), '청년부', Y, '검정고시'); await up('hold', a); r1.push(V(a));
      await up('hold', b); upWhySet(G(b), Y, Object.assign({}, upWhy(G(b)), { w: '유학' })); const h0 = JSON.stringify([V(b), G(b).gAdjY]); upPut(G(b), '중고등부', Y, '조기졸업'); await up('hold', b); const same = JSON.stringify([V(b), G(b).gAdjY]) === h0;
      upPut(G(a), '중고등부', Y, '월반'); await up('hold', a, c); return [r1, same, V(b)[3], V(a)[2], V(c)[3], $('#toast').textContent, a, b, c]; }""")
    q = r[6:]; r = r[:6]
    ok('914 · 918: 손으로 넣은 진급자를 빼면 짜 둔 반 · 유급과 사유가 넣기 직전으로 돌아오고, 함께 뺀 결과를 나누어 알린다', r[0][0][0] == '초등부' and r[0][0][5] == '월반' and r[0][1] == ['초등부', '햇살반', '{"g":"보라반"}', '', '', ''] and r[1:5] == [True, 'hold', '{"g":"보라반"}', 'hold'] and '1명은 진급자에서 뺐고, 1명은' in r[5], r)
    page.clock.set_fixed_time('2028-01-09T10:00:00+09:00')
    r = ev("""i => { const p = IDX.person.get(i), Y = upYear(), o = JSON.stringify([p.dept, p.group, p.parish, adjGet(p), p.upY || '']); p.plan = undefined; delete p.plan; upPut(p, '중고등부', Y, '월반'); upPut(p, '청년부', Y, '검정고시'); const m = [Y, p.dept, p.upF]; upBack(p, Y); return [m, JSON.stringify([p.dept, p.group, p.parish, adjGet(p), p.upY || '']) === o, p.upW ? Object.keys(p.upW) : null]; }""", q[0])
    ok('914: 새해에 바로 올렸다가 목적지를 고친 뒤 빼도 처음의 부서 · 반으로', r == [[2028, '청년부', '초등부'], True, None], r)
    page.clock.set_fixed_time(NOW()); ev("async ids => { DB.people = DB.people.filter(p => !ids.includes(p.id)); S.r = null; await commit(); render(); }", q)
    ev("() => { const h = { id: uid(), address: '', tel: '', housing: '', updated: '' }; ['쑥갓가', '쑥갓나'].forEach((n, i) => DB.people.push(Object.assign(P0(), { id: 'sg' + i, hid: h.id, rel: i ? '자녀' : '세대주', name: n, dept: '초등부', status: '재적', birth: '2017-01-01', upW: i ? undefined : { [upYear()]: { w: '월반' } } }))); DB.houses.push(h); reindex(); upAdd(); }"); page.fill('#ua-q', '쑥갓'); page.click('#ua-list [data-p="sg0"]'); r = [page.input_value('#ua-w')]; page.click('#ua-list [data-p="sg1"]'); r += [page.input_value('#ua-w')]; page.click('#ua-no'); ok('915: 다른 학생을 고르면 앞 학생의 사유가 따라오지 않는다', r == ['월반', ''], r)
    page.clock.set_fixed_time('2027-11-10T10:00:00+09:00'); r = ev("""() => { const p = IDX.person.get('sg0'), q = IDX.person.get('sg1'); p.dept = q.dept = '장년부'; q.rel = '배우자'; p.sex = '남'; reindex(); MK.y = 2028; return [mkY(), mkMates([[p, ['3목장', '1셀']]]).map(x => x.name)]; }"""); ev('MK.y = 0'); page.clock.set_fixed_time(NOW()); ok('919: 빈 목장의 배우자도 함께 바뀔 분으로 센다', r == [2028, ['쑥갓나']], r)
    ev("async () => { DB.people = DB.people.filter(p => !/^sg/.test(p.id)); await commit(); }")
    r = ev("""() => { const m = (b, x, t) => recMerge(b, x, t).gs.map(g => g.n + ':' + (g.t || '')); return m(null, { gs: [{ n: '1반', t: '' }, { n: '2반', t: '을' }] }, { gs: [{ n: '1반', t: '갑' }, { n: '2반', t: '' }] }); }"""); ok('908: 편성표를 처음 쓰는 두 분의 담임이 모두 남는다', r == ['1반:갑', '2반:을'], r)
    r = ev("""() => { const D = '초등부', mk = (n, b, g) => { const h = { id: uid(), address: '', tel: '', housing: '', updated: '' }, p = Object.assign(P0(), { id: uid(), hid: h.id, rel: '세대주', status: '재적', dept: D, sex: '남', name: n, birth: b, group: g }); DB.houses.push(h); DB.people.push(p); return p; }; const a = mk('쑥대가', '2016-01-01', '쑥1반'), b = mk('쑥대가', '2016-01-02', '쑥2반'); reindex(); const w = lastSunday(), A0 = DB.att; DB.att = [{ id: D + '|' + w, dept: D, date: w, m: { [a.id]: 0, [b.id]: 1 } }]; const x = sunAuto(D, w), lab = x.pn[b.id][2]; b.birth = '2017-05-05'; DB.people = DB.people.filter(p => p !== b); reindex(); const y = sunAuto(D, w, { who: x.who, pn: x.pn }), r = Object.assign(SUN0(), { dept: D, date: w, auto: x, care: [{ n: lab, c: '', a: '문자' }] }); const gone = y.cls.find(c => c.g === '쑥1반').gone[0].n, out = [lab !== '쑥대가', gone === x.pn[a.id][2], careHand(r, lab, '쑥1반').length, careHand(r, x.pn[a.id][2], '쑥1반').length];
      const l = mk('쑥대나', '2015-01-01', '쑥3반'); reindex(); const X = { pn: { [l.id]: ['쑥대나', '남', '쑥대나'] } }; l.status = '이명'; reindex(); out.push(tchKeep(D, { 쑥3반: '쑥대나', 쑥4반: '바깥교사' }, X)); DB.att = A0; DB.people = DB.people.filter(p => p !== a && p !== l); reindex(); return out; }""")
    ok('909 · 911: 지난 보고서의 구별 표시는 그때 것 그대로, 떠난 담임은 새 보고서로 이어지지 않는다(바깥 교사는 이어진다)', r == [True, True, 1, 0, {'쑥4반': '바깥교사'}], r)
    # 스캔: 두 이름 · 동명이인 · 되돌리기 · 인쇄
    r = ev("""() => { const mk = (n, b) => { const h = { id: uid(), address: '', tel: '', housing: '', updated: '' }, p = Object.assign(P0(), { id: uid(), hid: h.id, rel: '세대주', status: '재적', dept: '장년부', name: n, birth: b || '' }); DB.houses.push(h); DB.people.push(p); return p.id; }; const o = { a: mk('쑥잎가'), b: mk('쑥잎나'), c: mk('쑥잎다', '1960-01-01'), d: mk('쑥잎다', '1990-01-01') }; reindex(); return [o, ['쑥잎가_쑥잎나앞.png', '쑥잎가_쑥잎나_앞.png', '쑥잎가_쑥잎나카드.jpg', '쑥잎가-쑥잎나님.jpg', '쑥잎가앞.png', '쑥잎가님 카드 뒷면.png', '쑥잎가_2.png', '쑥잎가_가나쑥잎나.png', '쑥잎가 권사.jpg'].map(scanFileName)]; }"""); g = r[0]
    ok('930: 두 사람 이름이 든 파일은 붙여 쓴 "앞" · "카드" · "님"과 관계없이 저절로 넣지 않는다. 한 분의 이름이면 찾는다', r[1] == ['', '', '', '', '쑥잎가', '쑥잎가', '쑥잎가', '', '쑥잎가'], r[1])
    go_data(); page.set_input_files('#d-scan', [{'name': '쑥잎다_1960.pdf', 'mimeType': 'application/pdf', 'buffer': PDF(1)}, {'name': '쑥잎다_1990.pdf', 'mimeType': 'application/pdf', 'buffer': PDF(1)}, IMG('쑥잎다_앞.png', 900, 600), IMG('쑥잎다_뒤.png', 900, 600)]); page.wait_for_selector('.modal.si'); RDY = lambda: WF("SI.ready && !SI.busy"); SC = lambda k: ev("i => (IDX.person.get(i).scan || []).map(x => x.r)", g[k]); r = [ev("[SI.pages.map(p => p.name), siTake()]")]
    for k in ('c', 'd'): RDY(); page.locator(f'#si-list [data-pick="{g[k]}"]').click(); n = ev("SI.at + siTake()"); page.click('[data-si="save"]'); WF("n => SI.at === n && !SI.busy", n)
    r += [len(SC('c')), len(SC('d')), ev("siTake()")]; page.click('[data-si="end"]'); ok('931: 이름이 같은 분이 둘이면 파일마다 따로 고른다(앞 · 뒤 파일은 한 분 것)', r[1:] == [1, 1, 2] and r[0][1] == 1, r)
    page.set_input_files('#d-scan', [IMG('x1.png', 900, 600)]); page.wait_for_selector('.modal.si'); RDY(); page.fill('#si-q', '쑥잎마'); page.click('[data-si="new"]'); WF("SI.at === 1 && !SI.busy"); ev("async () => { await scanAdd(DB.people.find(p => p.name === '쑥잎마').id, ['data:image/jpeg;base64,AA']); }"); page.click('[data-si="undo"]'); WF("SI.at === 0 && !SI.busy"); r = [ev("DB.people.filter(p => p.name === '쑥잎마').map(p => (p.scan || []).length)")]; page.click('[data-si="end"]'); ok('932: 새 카드에 그 사이 다른 스캔이 들어왔으면 되돌려도 카드와 그 스캔은 남는다', r == [[1]], r)
    r = ev("""async i => { const S0 = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === Store.KEY) throw new Error('quota'); return S0.call(this, k, v); }; const r = await scanAdd(i, ['data:image/jpeg;base64,AA']); Storage.prototype.setItem = S0; return [r, scanOf(IDX.person.get(i)).length, $('#toast').textContent.includes('작은 자리')]; }""", g['a']); ok('933: 그림만 들어가고 카드가 저장되지 않으면 넣지 못했다고 알린다', r == [None, 0, True], r)
    ev("async i => { const c = document.createElement('canvas'); c.width = 60; c.height = 40; const u = c.toDataURL('image/png'); await scanAdd(i, [u, u, u]); const k = scanOf(IDX.person.get(i))[1].k; SCAN.cache.delete(k); delete Store.scans()[k]; openHouse(IDX.person.get(i).hid, i); }", g['a']); page.click('[data-act="scan-pane"]'); page.wait_for_selector('#sc-img'); ev("window.__pd = printDoc; printDoc = h => { window.__ph = h; }"); page.click('[data-act="print-card"]'); WF("window.__ph"); r = [ev("[(__ph.match(/sc-pg/g) || []).length, __ph.includes('2쪽 그림 없음')]"), toast('2쪽은 그림이 없습니다')]; ev("printDoc = window.__pd"); page.keyboard.press('Escape'); ok('934: 빠진 쪽은 인쇄에 자리를 남기고 알린다', r == [[3, True], True], r)
    ev("async () => { DB.people = DB.people.filter(p => !p.name.startsWith('쑥잎')); await commit(); }")
    # 출석부 엑셀
    g = fam20("const o = {}, h = nh(); o.f = mk(h, { name: '쑥빛부', rel: '세대주', sex: '남', dept: '장년부', birth: '1975-01-01', note: '상담' }).id; o.k = mk(h, { name: '쑥빛가', rel: '자녀', sex: '남', dept: '초등부', birth: '2017-01-01', lunar: true, note: '상담 비밀' }, 1).id; reindex(); return o;")
    ev("o => { setSide('e'); S.r = null; S.view = 'roster'; render(); DB.people.forEach(p => { if (isSchool(p) && !p.name.startsWith('쑥빛')) p.status = '이명'; }); S.r.f.dept = '초등부'; S.r.f.house = '1'; window.__att = DB.att; DB.att = [{ id: '초등부|2027-01-03', dept: '초등부', date: '2027-01-03', m: { [o.k]: 0 } }, { id: '중고등부|2027-01-03', dept: '중고등부', date: '2027-01-03', m: { [o.k]: 1 } }]; reindex(); window.__ab = attBook; attBook = async (rows, y, name, st) => { window.__got = [rows.map(r => [r.name, r.birth, r.memo, r.att.size, r.mok]), y, name, st.length]; return true; }; }", g)
    r = [ev("async () => { await rosterAtt(); return __got; }"), ev("async () => { S.r.f.dept = ''; S.r.cols.push('note'); await rosterAtt(); return [__got[0].filter(x => x[0].startsWith('쑥빛')).map(x => x[2]), __got[2]]; }")]
    ok('922 · 923 · 924 · 927: 특이사항은 기타 칸을 켰을 때만, 가정별로 받아도 고른 부서만, 그 부서의 출석만, 음력 표시도', r == [[[['쑥빛가', '2017-01-01 (음)', '', 0, '']], 2027, '2027초등부출석부', 3], [['상담', '상담 비밀'], '2027교회전체출석부']], r)
    page.clock.set_fixed_time('2027-11-10T10:00:00+09:00'); ev("o => { const p = IDX.person.get(o.k); p.plan = { 2028: { g: '새해반' } }; S.r.f.dept = '초등부'; S.r.f.house = ''; S.r.f.q = ''; S.r.cols = S.r.cols.filter(c => c !== 'note'); reindex(); window.__w = rosterAtt(); }", g); page.wait_for_selector('#modal:not([hidden])'); r = [page.inner_text('#modal h2')]; page.locator('#modal .primary').click(); r += [ev("async () => { await __w; return [__got[1], __got[0][0][4]]; }")]
    ev("o => { const p = IDX.person.get(o.k); p.dept = '영유치부'; p.birth = '2021-01-01'; p.plan = undefined; delete p.plan; reindex(); window.__w = rosterAtt(); }", g); page.wait_for_selector('#modal:not([hidden])'); page.locator('#modal .primary').click(); r += [ev("async () => { await __w; return [__got[1], __got[0].map(x => x[0])]; }")]
    ok('925 · 926: 2027년 말에는 2028년 명단으로 받을 수 있고, 올해 사람이 없는 부서도 올라올 분만으로 받는다', r == ['2028년 명단으로 받을까요?', [2028, '새해반'], [2028, ['쑥빛가']]], r)
    page.clock.set_fixed_time(NOW()); ev("() => { attBook = window.__ab; DB.att = window.__att; S.r = null; DB.people = DB.people.filter(p => !p.name.startsWith('쑥빛')); reindex(); render(); }")

    r = ev("""(() => { const h = newHouse(), Y = upYear(); DB.houses.push(h); const p = Object.assign(P0(), { id: uid(), hid: h.id, name: '빈사유', rel: '아들', sex: '남', birth: (Y - 11) + '-03-01', dept: '초등부', status: '재적' }); DB.people.push(p); reindex(); upPut(p, '중고등부', Y, ''); reindex(); const a = [upOf(p).k, COLS.upWhy[1](p)]; upPut(p, '중고등부', Y, '월반'); a.push(COLS.upWhy[1](p)); DB.people = DB.people.filter(x => x !== p); DB.houses = DB.houses.filter(x => x !== h); reindex(); return a; })()""")
    ok('진급자를 직접 넣고 사유를 적지 않으면 사유 칸은 빈칸이다(2026-12-29 교역자)', r == ['go', '', '월반'], r)

    section('교육부 실무자의 피드백: 사람만 · 아이 기준의 관계 · 두 장 막기 · 수정 요청 · 정리 (2026-12-31 교역자)')
    VP = page.viewport_size; page.set_viewport_size({'width': 1300, 'height': 900})
    EY = ev('YEAR()'); G0 = None
    g = ev("""async y => { const nh = () => { const h = newHouse(); DB.houses.push(h); return h.id; }, mk = (hid, o) => { const p = Object.assign(P0(), { id: uid(), hid, status: '재적' }, o); DB.people.push(p); return p.id; }, a = nh(), b = nh(), c = nh();
      const o = { a, b, dad: mk(a, { name: '실무부', rel: '세대주', sex: '남', birth: '1985-01-01', dept: '장년부', status: '비교인' }), mom: mk(a, { name: '실무모', rel: '배우자', sex: '여', birth: '1986-01-01', dept: '장년부' }), k: mk(a, { name: '실무아', rel: '아들', sex: '남', birth: (y - 10) + '-03-02', dept: '초등부' }), k2: mk(a, { name: '실무둘', rel: '아들', sex: '남', birth: (y - 8) + '-03-02', dept: '초등부' }), big: mk(a, { name: '실무큰', rel: '아들', sex: '남', birth: (y - 14) + '-03-02', dept: '중고등부' }), sm: mk(a, { name: '실무막', rel: '딸', sex: '여', birth: (y - 5) + '-03-02', dept: '영유치부' }),
        o1: mk(b, { name: '옆집부', rel: '세대주', sex: '남', birth: '1985-01-01', dept: '장년부' }), odd: mk(b, { name: '옆집아', rel: '아들', sex: '남', birth: (y - 9) + '-05-05', dept: '영유치부' }), up: mk(b, { name: '옆집새', rel: '아들', sex: '남', birth: (y - 6) + '-05-05', dept: '영유치부' }), non: mk(b, { name: '옆집비', rel: '아들', sex: '남', birth: (y - 8) + '-05-05', dept: '초등부', status: '비교인' }), two: mk(c, { name: '옆집아', rel: '세대주', sex: '남', birth: (y - 9) + '-05-05', dept: '초등부' }) };
      reindex(); await commit(); return o; }""", EY)
    r = ev("""o => { const D = dirMake('초등부'), t = D.t[o.k] || {}, js = JSON.stringify(D); return [[o.dad, o.mom, o.big, o.sm].map(i => (t[i] || [])[0]), D.h[dirKey(IDX.person.get(o.up))], D.h[dirKey(IDX.person.get(o.odd))], /실무|옆집/.test(js), /\\d{4}-\\d\\d-\\d\\d/.test(js), dirMake('초등부').h[dirKey(IDX.person.get(o.k))] === undefined]; }""", g)
    ok('길잡이: 부모 · 다른 부서 형제가 이 아이에게 누구인지와, 다른 부서에 이미 있는 아이 · 새해에 올라올 아이. 이름과 생년월일은 들어 있지 않다', r == [['아버지', '어머니', '형', '여동생'], ['영유치부', 1], ['영유치부', 0], False, False, True], r)
    DEPT = """dir => { window.__sv = { all: DB.people, sh: DB.shadows, me: Object.assign({}, ME), side: S.side, mode: S.mode, dir: DB.dir }; const D = JSON.parse(JSON.stringify(dirMake('초등부'))); ME.all = false; ME.depts = ['초등부']; ME.dept = '초등부'; S.side = 'e'; DB.dir = dir ? { 초등부: D } : {};
      DB.shadows = DB.people.filter(p => p.dept !== '초등부').map(p => ({ id: p.id, hid: p.hid, ord: p.ord, name: p.name, rel: p.rel, phone: p.phone, dept: p.dept, status: p.status, shadow: true })); DB.people = DB.people.filter(p => p.dept === '초등부'); reindex(); KINC.g = null; }"""
    FULL = "() => { const v = window.__sv, add = DB.people.filter(p => !v.all.includes(p)); DB.people = [...v.all, ...add]; DB.shadows = v.sh; Object.assign(ME, v.me); S.side = v.side; S.mode = v.mode; DB.dir = v.dir; S.editing = false; S.dirty = false; S.draft = null; KINC.g = null; reindex(); }"
    FR = "[...document.querySelectorAll('.fam tbody tr[data-mid]')].map(tr => [...tr.querySelectorAll('input')].slice(0, 2).map(i => i.value).join(' ')).filter(t => t.trim())"
    ev(DEPT, False); ev("o => go('card').then(() => openHouse(o.a, o.k))", g); page.wait_for_timeout(200)
    r = [page.locator('#seg-mode').count(), ev(FR)]
    ok('교육부 계정은 가정 단추 없이 사람만. 길잡이가 아직 없어도 세대주 기준의 말(세대주 · 아들 · 2촌쯤)이 나오지 않는다', r == [0, ['실무부 부모', '실무모 부모', '실무둘 남동생', '실무큰 형제', '실무막 형제자매']] or (r[0] == 0 and not any(w in ' '.join(r[1]) for w in ('세대주', '배우자', '아들', '촌'))), r)
    ev(FULL); ev(DEPT, True); ev("o => { S.mid = o.k; renderCard(); }", g)
    r = ev(FR); ok('길잡이가 있으면 아버지 · 어머니 · 형 · 여동생으로', sorted(r) == sorted(['실무부 아버지', '실무모 어머니', '실무둘 남동생', '실무큰 형', '실무막 여동생']), r)
    page.fill('#q', '실무'); page.wait_for_timeout(250); a = page.inner_text('#list-body'); page.fill('#q', '옆집비'); page.wait_for_timeout(250); b = page.inner_text('#list-body'); page.fill('#q', ''); page.wait_for_timeout(200)
    ok('형제가 한 줄씩 저마다 나오고, 타교인 · 비교인 아이도 상태와 함께 찾아진다', '실무아' in a and '실무둘' in a and '실무큰' not in a and '옆집비' in b and '비교인' in b, [a[:80], b[:120]])
    def nk(n, b):
        ev("() => { S.editing = false; S.dirty = false; S.draft = null; }"); new_card(); setv(own('name'), n); setv(own('birth'), b); page.keyboard.press('Control+s'); page.wait_for_selector('#modal:not([hidden])'); return page.inner_text('#modal')
    a = nk('실무막', f'{EY - 5}-03-02'); page.click('#modal .btn.ghost'); page.wait_for_timeout(150)
    b = nk('옆집새', f'{EY - 6}-05-05'); page.click('#modal .btn.primary'); page.wait_for_timeout(150)
    ok('다른 부서에 이미 있는 아이는 저장을 멈추고 어느 부서인지만 알린다. 새해에 올라올 아이면 그렇다고', '영유치부에 있습니다' in a and '요청' in a and '초등부로 올라옵니다' in b and '새로 만들지 마시고' in b and ev("DB.people.filter(p => ['실무막', '옆집새'].includes(p.name)).length") == 0, [a, b])
    nk('실무막', f'{EY - 5}-03-02'); page.click('#modal .btn.primary'); t1 = toast('요청을 보냈습니다'); r = ev("[S.editing, reqNew().length, reqNew()[0].nm, reqNew()[0].f.dept, reqNew()[0].dept]")
    ok('"옮겨 달라고 요청"을 누르면 새 카드를 만들지 않고 요청만 보낸다', t1 and r == [False, 1, '실무막', '초등부', '초등부'], r)
    ev("o => openHouse(o.a, o.k)", g); page.wait_for_timeout(150); page.click('[data-act="req-new"]'); page.select_option('#rq-who', g['mom']); page.fill('#rq-phone', '010-0000-7788'); page.fill('#rq-birth', '아무거나'); modal('보내기'); a = page.is_visible('#modal'); page.fill('#rq-birth', '1986-02-03'); modal('보내기'); page.wait_for_timeout(200)
    page.click('[data-act="req-new"]'); page.select_option('#rq-who', '+'); page.fill('#rq-name', '실무새'); modal('보내기'); b = page.is_visible('#modal'); page.fill('#rq-rel', '동생'); page.fill('#rq-memo', '새로 태어남'); modal('보내기'); page.wait_for_timeout(200)
    ok('수정 요청: 가족의 칸만 적어 보내고, 맞지 않는 날짜 · 빠진 관계는 그 자리에서 알린다. 카드는 바뀌지 않는다', a and b and ev("reqNew().length") == 3 and ev("o => window.__sv.all.find(p => p.id === o.mom).phone", g) != '010-0000-7788')
    ev(FULL); ev("go('tidy')"); page.wait_for_selector('#pv-req .ed-l'); a = page.inner_text('#pv-req')
    ok('전체 계정: ☰에 점이 붙고, 정리에 지금 값 → 요청한 값이 보인다', '010-0000-7788' in a and '실무아의 동생' in a and '새로 태어남' in a and ev("(markSetTab(), document.querySelector('.tab[data-view=\"tidy\"]').classList.contains('dot') && document.querySelector('#more').getAttribute('aria-label').includes('수정 요청 3건'))"), a[:300])
    page.click('#pv-req li:has-text("7788") [data-act="req-ok"]'); t1 = toast('반영했습니다'); page.click('#pv-req li:has-text("실무막") [data-act="req-ok"]'); page.wait_for_timeout(200); page.click('#pv-req li:has-text("실무새") [data-act="req-no"]'); page.wait_for_timeout(200)
    r = ev("o => [IDX.person.get(o.mom).phone, IDX.person.get(o.mom).birth, IDX.person.get(o.sm).dept, reqNew().length, reqAll().map(q => q.st).sort().join()]", g)
    ok('누를 때 카드에 들어가고, 끝난 요청은 목록에서 빠진다', t1 and r == ['010-0000-7788', '1986-02-03', '초등부', 0, 'done,done,no'], r)
    ag = page.inner_text('#pv-age'); tw = page.inner_text('#pv-two'); nh_ = page.inner_text('#pv-nonh')
    ok('확인할 것: 나이와 부서가 맞지 않는 아이 · 두 장으로 보이는 아이 · 비교인이 세대주인 가정', '옆집아' in ag and '옆집새' not in ag and '실무아' not in ag and '옆집아' in tw and '실무부' in nh_ and '실무모' in nh_, [ag[:200], tw[:200], nh_[:200]])
    ev("o => { document.querySelector(`#pv-age [data-age=\"${o.odd}\"]`).checked = true; }", g); page.click('[data-act="age-go"]'); t1 = toast('1명을 옮겼습니다'); r = [ev("o => IDX.person.get(o.odd).dept", g)]
    page.click('#pv-nonh li:has-text("실무부") [data-act="nonh-go"]'); modal('세대주 바꾸기'); page.wait_for_timeout(300); r += ev("o => [IDX.person.get(o.mom).rel, IDX.person.get(o.dad).rel, IDX.person.get(o.dad).status]", g)
    ok('고른 분만 부서를 옮기고, 세대주도 묻고 바꾼다', t1 and r == ['초등부', '세대주', '배우자', '비교인'], r)
    r = ev("""() => { const mk = (fc, mc) => { const g = [['이름', '아이', '성별', '남'], ['생년월일', '2017.03.04', '주소', '가상시 1'], ['가족사항', '이름', '관계', '교회/직분'], ['', '아빠', '부', fc], ['', '엄마', '모', mc]], cells = []; g.forEach((row, r) => row.forEach((text, c) => { if (r > 2 && !c) return; cells.push({ row: r, col: c, rs: r === 2 && !c ? 3 : 1, cs: 1, text, imgs: [] }); }));
      return buildHwp([{ name: '초등부', loose: ['초등부 학생 명단'], tables: [{ cells }] }], '초등부').people.map(p => p.name + ' ' + p.rel + ' ' + p.status).join(); }; return [mk('', '집사'), mk('집사', ''), mk('', ''), mk('집사', '권사')]; }""")
    ok('학생 명단(한글)을 불러올 때 어머니만 교인이면 어머니가 세대주', r == ['엄마 세대주 재적,아빠 배우자 비교인,아이 아들 재적', '아빠 세대주 재적,엄마 배우자 비교인,아이 아들 재적', '아빠 세대주 비교인,엄마 배우자 비교인,아이 아들 재적', '아빠 세대주 재적,엄마 배우자 재적,아이 아들 재적'], r)
    page.click('#pv-two li:has-text("옆집아") [data-act="two-go"]'); page.wait_for_selector('#modal:not([hidden])'); page.locator('#modal [data-mv]').first.click(); page.wait_for_function("() => S.view === 'tidy'"); r = ev("[DB.people.filter(p => p.name === '옆집아').length, S.view]")
    ok('두 장을 한 장으로 합치고 정리 화면으로 돌아온다', r == [1, 'tidy'], r)
    # ── 32차 검토(GPT)와 교역자의 "관계가 물음표로" (2026-12-31) ──
    g = ev("""async y => { const h = newHouse(); DB.houses.push(h); const mk = o => { const p = Object.assign(P0(), { id: uid(), hid: h.id, status: '재적' }, o); DB.people.push(p); return p.id; };
      const o = { h: h.id, m: mk({ name: '빈칸모', rel: '세대주', sex: '여', birth: '1985-06-10', dept: '장년부' }), f: mk({ name: '빈칸부', rel: '배우자', sex: '남', birth: '1987-10-17', dept: '장년부' }), a: mk({ name: '빈칸큰', rel: '딸', sex: '여', birth: (y - 9) + '-08-18', dept: '초등부' }), c: mk({ name: '빈칸막', rel: '', sex: '여', birth: (y - 1) + '-02-06', dept: '영유치부' }) }; reindex(); await commit(); await go('card'); await openHouse(o.h, o.c); return o; }""", EY)
    page.wait_for_timeout(150); r = [ev(FR), page.is_visible('.relno')]; RL = "h => DB.people.filter(p => p.hid === h).map(p => p.name + ' ' + p.rel).sort().join()"
    page.click('[data-act="edit"]'); setv(f'[data-b="p|{g["f"]}|rel"]', '아버지'); page.keyboard.press('Control+s'); r += [toast('저장했습니다'), ev(RL, g['h']), sorted(ev(FR))]
    ok('본인의 관계가 빈 아이의 카드: "딸?" · "세대주" 대신 적어 달라고 알리고, 아버지로 적으면 세대주의 배우자로(아이는 딸로) 저장한다', r == [['빈칸모', '빈칸부', '빈칸큰'], True, True, '빈칸막 딸,빈칸모 세대주,빈칸부 배우자,빈칸큰 딸', ['빈칸모 어머니', '빈칸부 아버지', '빈칸큰 언니']] or ([x.strip() for x in r[0]] == ['빈칸모', '빈칸부', '빈칸큰'] and r[1:] == [True, True, '빈칸막 딸,빈칸모 세대주,빈칸부 배우자,빈칸큰 딸', ['빈칸모 어머니', '빈칸부 아버지', '빈칸큰 언니']]), r)
    ev("o => { IDX.person.get(o.f).rel = '아버지'; IDX.person.get(o.c).rel = ''; reindex(); go('tidy'); }", g); page.wait_for_selector('#pv-rel li'); a = page.inner_text('#pv-rel'); n = ev("relOdd().length")
    ev("o => { [o.f, o.c].forEach(i => { document.querySelector(`#pv-rel [data-relp=\"${i}\"]`).checked = true; }); }", g); page.click('[data-act="rel-go"]'); r = [toast('2명의 관계를 바꿨습니다'), ev(RL, g['h']), n - ev("relOdd().length")]
    ok('정리: 관계가 비었거나 맞지 않는 가족을 찾아, 권하는 말을 보고 고른 분만 바꾼다', '빈칸부' in a and '빈칸막' in a and r == [True, '빈칸막 딸,빈칸모 세대주,빈칸부 배우자,빈칸큰 딸', 2], [a[:200], r])
    ev(DEPT, True)
    def nk2(n, b, rows=(), **kw):
        ev("() => { S.editing = false; S.dirty = false; S.draft = null; return go('card'); }"); new_card(); setv(own('name'), n); setv(own('birth'), b)
        for k, v in kw.items(): page.select_option(own(k), v) if k == 'status' else setv(own(k), v)
        for i, (nm, rel, bd) in enumerate(rows):
            for k, v in (('name', nm), ('rel', rel), ('birth', bd)):
                if v: e = page.locator(f'.fam tbody tr[data-mid]').nth(i).locator(f'[data-b$="|{k}"]'); e.fill(v); e.press('Tab')
        page.keyboard.press('Control+s')
    nk2('동생새', f'{EY - 9}-07-07', [('실무큰', '형', f'{EY - 14}-03-02')]); page.wait_for_selector('#modal:not([hidden])'); a = page.inner_text('#modal'); page.click('#modal .btn.primary'); r = [toast('가족으로 이어 달라고 요청했습니다'), ev("[DB.people.filter(p => p.name === '동생새').length, DB.people.filter(p => p.name === '실무큰').length, reqNew()[0].link, reqNew()[0].from, reqNew()[0].rel, JSON.stringify(reqNew()[0].f)]")]
    ok('가족 줄에 다른 부서 형을 적으면 아이만 저장하고 "가족 잇기"를 요청한다 — 형의 부서를 옮기지 않는다(938)', '부서는 바뀌지 않습니다' in a and r == [True, [1, 0, 1, '동생새', '형', '{}']], [a, r])
    nk2('동생둘', f'{EY - 9}-07-08', [('실무큰', '형', '')]); page.wait_for_selector('#modal:not([hidden])'); a = page.inner_text('#modal'); page.click('#modal .btn.ghost')
    ok('생년월일을 비워 적어도 같은 이름의 아이가 다른 부서에 있으면 묻는다', '이름이 같은 아이' in a and '중고등부' in a, a)
    nk2('실무큰', f'{EY - 14}-03-02', phone='01000005151', school='가상중'); page.wait_for_selector('#modal:not([hidden])'); page.click('#modal .btn.primary'); r = [toast('적은 내용도 함께 보냈습니다'), ev("JSON.stringify(reqNew()[0].add)")]
    nk2('실무큰', f'{EY - 14}-03-02', phone='01000005151', school='가상중'); page.wait_for_selector('#modal:not([hidden])'); page.click('#modal .btn.primary'); page.wait_for_timeout(200); r += [ev("reqNew().filter(q => q.nm === '실무큰' && !q.link).length")]
    ok('옮겨 달라고 요청하면 적던 전화 · 학교도 함께 가고(939), 같은 요청은 두 번 보내지 않는다(959)', r == [True, '{"phone":"010-0000-5151","school":"가상중"}', 1], r)
    nk2('비교아이', f'{EY - 9}-09-09', status='비교인'); r = [toast('저장했습니다'), ev("DB.people.find(p => p.name === '비교아이').status")]
    ok('교육부 계정에서 새 아이를 비교인으로 고르면 비교인으로 저장된다(937)', r == [True, '비교인'], r)
    ev("() => { S.editing = false; S.dirty = false; S.draft = null; const x = DB.shadows.find(p => p.name === '실무부'); x.phone = '010-0000-6262'; return go('card'); }")
    def ls(q): page.fill('#q', q); page.wait_for_timeout(250); return [page.inner_text('#list-count'), page.inner_text('#list-body')]
    a = ls('실무부'); b = ls('6262'); c = ls('옆집비'); ls('실무부'); page.click('#main [data-act="new-card"]'); page.wait_for_selector('.card.edit'); r = [page.input_value(own('name'))]; ev("() => { S.editing = false; S.dirty = false; S.draft = null; S.q = ''; return go('card'); }")
    ok('부모 이름 · 전화로도 우리 아이를 찾고(누구를 보고 찾았는지 보인다), 그 이름을 새 카드에 옮겨 적지 않는다(941). 재적이 아닌 아이는 "그 밖 1명"으로(944)', '실무아' in a[1] and '실무둘' in a[1] and '아버지 실무부' in a[1] and '실무아' in b[1] and r == [''] and c[0] == '재적 0명 · 그 밖 1명' and '재적 중에는 없습니다' in c[1], [a, b, c, r])
    r = ev("o => COLS.fam[1](IDX.person.get(o.k))", ev("({ k: DB.people.find(p => p.name === '실무아').id })")); ok('명단의 가족 칸도 아이 기준으로(946)', '실무부(아버지)' in r and '세대주' not in r and '아들' not in r, r)
    ev("() => { S.r = null; return go('roster'); }"); page.wait_for_selector('#r-table tbody tr'); setv('.r-find', '실무둘'); page.wait_for_timeout(300); ev("() => { window.__pd = printDoc; window.__ph = ''; printDoc = h => { window.__ph = h; }; }"); ev("() => { ACT['r-cards'](); }"); page.wait_for_selector('#modal:not([hidden])'); modal('앞면만 인쇄'); page.wait_for_function("() => window.__ph"); r = ev("(() => { const d = document.createElement('div'); d.innerHTML = window.__ph; printDoc = window.__pd; return [d.querySelectorAll('section.pg').length, d.querySelector('.kc-t b').textContent]; })()")
    ok('둘째만 찾아 인쇄하면 둘째의 카드가 나온다(980)', r == [1, '실무둘'], r)
    ev("() => { S.r.f.q = ''; return go('card').then(() => openHouse(DB.people.find(p => p.name === '실무아').hid, DB.people.find(p => p.name === '실무아').id)); }"); page.wait_for_timeout(200); ev("() => { window.__pu = LocalStore.push; LocalStore.push = () => Promise.reject(new Error('x')); }"); page.click('[data-act="req-new"]'); page.select_option('#rq-who', label='실무부 (아버지)'); page.fill('#rq-phone', '010-0000-9191'); page.fill('#rq-memo', '주소도 바뀜'); modal('보내기'); t1 = toast('적은 것은 그대로 있으니'); ev("() => { LocalStore.push = window.__pu; }"); page.click('[data-act="req-new"]'); r = [t1, page.input_value('#rq-phone'), page.input_value('#rq-memo')]; modal('보내기'); r += [toast('요청을 보냈습니다')]
    ok('보내지 못하면 적은 것을 다시 채워 둔다(966)', r == [True, '010-0000-9191', '주소도 바뀜', True], r)
    ev("() => { DB.reports = DB.reports.filter(r => r.kind !== 'req' || r.nm === '실무큰' || r.memo === '주소도 바뀜'); }")
    nk2('막둥이', f'{EY - 8}-10-10', [('실무아', '형', f'{EY - 10}-03-02')]); page.wait_for_selector('#modal:not([hidden])'); a = page.inner_text('#modal'); page.click('#sm-go'); r = [toast('가족으로 이어 달라고 요청했습니다'), ev("(x => [x.from, x.nm, x.rel])(reqNew().find(q => q.from === '막둥이') || {})"), ev("DB.people.filter(p => p.name === '실무아').length")]
    ok('새 카드에 같은 부서 형을 적으면 줄은 빼고 저장한 뒤 가족 잇기를 요청한다(942)', '가족 잇기 요청' in a and r == [True, ['막둥이', '실무아', '형'], 1], [a[:200], r])
    nk2('어린이', f'{EY - 8}-10-11', [('보호자님', '', '')]); r = [toast('관계를 적어 주세요')]; nk2('겹친이', f'{EY - 8}-10-12', [('겹동생', '동생', f'{EY - 7}-01-05'), ('겹동생', '동생', f'{EY - 7}-01-05')]); r += [toast('두 줄에 적혀 있습니다'), ev("DB.people.filter(p => ['보호자님', '겹동생', '어린이', '겹친이'].includes(p.name)).length")]
    ok('가족 줄의 관계를 비우거나(943) 같은 아이를 두 줄에 적으면(951) 저장하지 않고 알린다', r == [True, True, 0], r)
    ev("() => { S.editing = false; S.dirty = false; S.draft = null; const p = DB.people.find(q => q.name === '막둥이'); return openHouse(p.hid, p.id); }"); page.wait_for_timeout(150); page.click('[data-act="edit"]'); setv(own('name'), '실무큰'); setv(own('birth'), f'{EY - 14}-03-02'); page.keyboard.press('Control+s'); page.wait_for_selector('#modal:not([hidden])'); a = page.inner_text('#modal'); page.click('#modal .btn.ghost'); ev("() => { S.editing = false; S.dirty = false; S.draft = null; renderCard(); }")
    ok('이미 있던 카드의 이름 · 생년월일을 고쳐 다른 부서의 아이와 같아지면 알린다(950)', '카드가 또 있습니다' in a and '중고등부' in a, a)
    ev("() => { const p = DB.people.find(q => q.name === '실무아'); return openHouse(p.hid, p.id); }"); page.wait_for_timeout(150); page.click('[data-act="edit"]'); setv('#pane-card [data-b="h|address"]', '가상시 새길 1'); page.keyboard.press('Control+s')
    ok('주소를 고치면 가족에게 함께 바뀌었다고 알린다(945)', toast('함께 바뀌었습니다'))
    r = ev("p => { const x = parTel(IDX.person.get(p)); return x && [x[0], x[2]]; }", ev("DB.people.find(p => p.name === '실무아').id")); ok('결석자에게 휴대폰이 없으면 부모의 번호로 건다(974)', r in (['어머니 실무모', '모'], ['아버지 실무부', '부']), r)
    ev("() => { go('roster'); }"); r = ev("(q => [...q.options].map(o => o.textContent))(document.querySelector('[data-f=\"dept\"]'))"); ok('한 부서만 보는 분의 명단에는 다른 부서를 고르는 칸이 없다(971 · 979)', r == ['초등부'], r)
    ev(FULL); ev("o => { IDX.person.get(o.big).school = '있던학교'; reindex(); return go('tidy'); }", ev("({ big: DB.people.find(p => p.name === '실무큰').id })")); page.wait_for_selector('#pv-req li'); page.click('#pv-req li:has-text("빈 칸에만") [data-act="req-ok"]'); page.wait_for_timeout(300)
    r = ev("(p => [p.dept, p.phone, p.school])(DB.people.find(p => p.name === '실무큰'))"); ok('반영하면 빈 칸에만 들어가고 이미 있던 칸은 그대로', r == ['초등부', '010-0000-5151', '있던학교'], r)
    L9 = '#pv-req li:has-text("주소도 바뀜")'; page.click(L9 + ' [data-act="req-ok"]'); r = [toast('남은 부탁'), page.locator(L9).count(), page.locator(L9 + ' [data-act="req-ok"]').count(), ev("DB.people.find(p => p.name === '실무부').phone")]
    ev("() => { go('roster'); }"); page.click('#r-undo'); page.wait_for_timeout(300); r += [ev("DB.people.find(p => p.name === '실무부').phone"), ev("(x => [x.st, !!x.fd])(reqAll().find(q => q.memo === '주소도 바뀜'))")]
    ev("() => { go('tidy'); }"); page.wait_for_selector(L9 + ' [data-act="req-ok"]'); page.click(L9 + ' [data-act="req-ok"]'); page.wait_for_timeout(300); page.click(L9 + ' [data-act="req-done"]'); page.wait_for_timeout(300); r += [page.locator(L9).count(), ev("(x => [x.st, !!x.fd])(reqAll().find(q => q.memo === '주소도 바뀜'))")]
    ok('글로 적은 부탁이 남으면 목록에 남고(957), 되돌리면 요청도 다시 기다리는 것으로(958), 끝냄을 눌러야 끝난다', r == [True, 1, 0, '010-0000-9191', '', ['', False], 0, ['done', True]], r)
    r = ev("""y => { const mk = (n, o) => { const h = newHouse(); DB.houses.push(h); const p = Object.assign(P0(), { id: uid(), hid: h.id, name: n, rel: '세대주', sex: '남', dept: '초등부', status: '재적' }, o); DB.people.push(p); return p; }, a = mk('올라온', { upY: String(y), upF: '영유치부', birth: (y - 7) + '-01-01' }), b = mk('다니던', { birth: (y - 9) + '-01-01' }); reindex(); const d0 = `${y - 1}-12-27`, d1 = `${y}-06-06`; const s = d => sunAuto('초등부', d).cls.flatMap(c => c.here.concat(c.gone.map(g => g.n))).length, n = d => sunAuto('초등부', d).r[2]; const x = [notYet(a, '초등부', d0), notYet(a, '초등부', d1), notYet(b, '초등부', d0), n(d1) - n(d0)]; DB.people = DB.people.filter(p => p !== a && p !== b); reindex(); return x; }""", EY)
    ok('새해에 올라온 아이는 지난해 주일의 재적 · 출석에 들어가지 않는다(940)', r[:3] == [True, False, False], r)
    r = ev("""async () => { const mk = b => { const h = newHouse(); DB.houses.push(h); const p = Object.assign(P0(), { id: uid(), hid: h.id, name: '합칠이', rel: '세대주', sex: '남', birth: '2015-01-01', dept: '초등부', status: '재적' }, b); DB.people.push(p); return p; }, a = mk(), b = mk({ status: '전출' }); DB.reports.push({ id: 'req|m', kind: 'req', dept: '초등부', pid: b.id, card: b.id, nm: '합칠이', bd: '', f: { phone: '010-0000-1' }, was: { phone: '010-0000-9' }, at: nowISO(), st: '' }, { id: 'req|o', kind: 'req', dept: '초등부', pid: '', nm: '옛', f: {}, memo: 'x', at: '2020-01-01', st: 'done', dat: '2020-01-01' });
      reindex(); await go('tidy'); eduDraw(); const t = document.querySelector('#pv-req').textContent, o = reqAll().some(x => x.id === 'req|o'); await mergePeople(a.id, [b.id]); const x = DB.reports.find(q => q.id === 'req|m'); const out = [t.includes('지금 전출입니다'), t.includes('요청한 뒤에 바뀌었습니다'), o, x.pid === a.id && x.card === a.id]; DB.reports = DB.reports.filter(q => !['req|m', 'req|o'].includes(q.id)); DB.people = DB.people.filter(q => q.name !== '합칠이'); reindex(); await commit(); return out; }""")
    ok('정리: 떠난 상태(952) · 요청한 뒤 바뀐 칸(963)을 알리고, 90일 지난 요청은 보이지 않으며(967), 카드를 합치면 요청도 따라간다(962)', r == [True, True, False, True], r)
    r = ev("""() => { const id = 'zz', r = { kind: 'sun', dept: '초등부', date: lastSunday(), why: { zz: '감기' }, wa: { zz: '감기' }, lng: {}, care: [{}], auto: { cls: [{ gone: [{ pid: 'zz', n: '가' }] }], lng: [] } }, q = Object.assign({}, r, { why: { zz: '감기, 어머니와 통화' } }), n = [sunWhyNew(r).length, sunWhyNew(q).length]; sunWhyPull(r); return [...n, r.why.zz]; }""")
    ok('출석부에서 지운 결석 사유는 보고서에서도 지운다. 보고서에서 덧붙인 글은 그대로(972)', r == [1, 0, ''], r)
    ev("""async () => { setSide('e', true); const b = bk(), d = lastSunday(); b.kind = 'sun'; b.dept = '초등부'; window.__r0 = DB.reports; DB.reports = DB.reports.filter(r => !(r.kind === 'sun' && r.dept === '초등부' && r.date === d)); const r = Object.assign(SUN0(), { dept: '초등부', date: d, newc: [{ k: '새친구', n: '새로온이', s: '여', sc: '가상초', g: '3학년', by: '실무아', memo: '모 010-0000-3131' }, { k: '방문', n: '실무둘' }] }); DB.reports = [...DB.reports, r]; b.sun = Object.assign({}, b.sun, { ed: false, id: r.id }); await go('rep'); }"""); page.wait_for_selector('.nc-go')
    a = page.inner_text('.nc-go'); page.click('[data-act="b-newc"] >> nth=0'); page.wait_for_selector('.card.edit'); r = [page.input_value(own(k)) for k in ('name', 'school', 'guide', 'note')] + [ev("(p => [p.sex, p.dept])(S.draft.fam.find(p => p.id === S.mid))")]
    page.keyboard.press('Control+s'); r += [toast('저장했습니다'), ev("DB.people.filter(p => p.name === '새로온이' && p.dept === '초등부').length")]; ev("go('rep')"); page.wait_for_selector('.nc-go'); b = page.inner_text('.nc-go')
    ok('주일 보고서의 새친구에서 새 교적카드 만들기: 적은 것을 채워 열고, 만든 뒤에는 카드 열기가 보인다(2026-12-31 교역자)', a.count('새 교적카드 만들기') == 2 and a.count('카드 열기') >= 1 and r[:3] == ['새로온이', '가상초', '실무아'] and '새친구 · 3학년 · 모 010-0000-3131' in r[3] and r[4:] == [['여', '초등부'], True, 1] and b.count('카드 열기') == a.count('카드 열기') + 1, [a, r, b])
    ev("() => { DB.people = DB.people.filter(p => p.name !== '새로온이'); DB.reports = window.__r0; reindex(); return commit(); }")
    page.set_viewport_size({'width': 390, 'height': 800}); ev("() => { go('roster'); }"); page.click('[data-act="r-more"]:visible'); page.click('#pop-menu button:has-text("꼴 고르기")'); page.wait_for_timeout(150)
    ok('휴대폰: "엑셀로 받는 꼴 고르기"를 누르면 고르는 메뉴가 남는다(977)', page.locator('#pop-menu button').all_inner_texts() == ['출석부 틀로 받기', '지금 보이는 칸 그대로 받기'], page.locator('#pop-menu button').all_inner_texts()); page.keyboard.press('Escape'); ev('closeMenu()')
    page.set_viewport_size(VP)

    section('목장 편성 · 끌어다 놓기 · 이스터에그 편성기(2026-12-23 교역자)')
    g = fam20("const o = {}; for (let i = 0; i < 16; i++) o['p' + i] = mk(nh(), { name: '갈대' + '가나다라마바사아자차카타파하거너'[i], rel: '세대주', sex: i % 2 ? '여' : '남', birth: (i < 12 ? 1996 + i % 9 : 2008) + '-02-01', dept: '청년부', group: i < 3 ? '1목장' : '' }).id; reindex(); return o;")
    ev("() => { setSide('e'); DB.people.filter(p => isSchool(p) && !p.name.startsWith('갈대')).forEach(p => p.status = '이명'); DB.reports = DB.reports.filter(r => r.dept !== '청년부'); clsPut('청년부', ['1목장', '2목장', '3목장'].map(n => ({ n, t: '' }))); reindex(); const b = bk(); b.dept = '청년부'; b.mode = 'cls'; b.pick.clear(); CLH.back = []; CLH.fwd = []; S.view = 'att'; render(); }"); page.set_viewport_size({'width': 1366, 'height': 900})
    PP = lambda i: f'#cl-box .cl-p[data-pid="{g["p%d" % i]}"]'; EP = lambda i: f'.chip[data-id="{g["p%d" % i]}"]'; EG = page.frame_locator('#egg')
    ST = lambda: ev("() => clsAll('청년부').map(g => [g.n, g.t.slice(2), ((IDX.person.get(g.s) || {}).name || '').slice(2), bkPeople('청년부').filter(p => p.group === g.n).length].join('/'))")
    def DD(R, a, b):
        A = R.locator(a).first; B = R.locator(b).first; A.scroll_into_view_if_needed(); x = A.bounding_box(); y = B.bounding_box(); page.mouse.move(x['x'] + 15, x['y'] + 15); page.mouse.down(); page.mouse.move(x['x'] + 40, x['y'] + 30); page.mouse.move(y['x'] + y['width'] / 2, y['y'] + min(y['height'] / 2, 60), steps=4); page.mouse.up(); page.wait_for_timeout(150)
    DD(page, PP(0), '[data-drop="l:1목장"]'); DD(page, PP(1), '[data-drop="s:1목장"]'); r = [ST()[0]]; DD(page, PP(1), '[data-drop="l:1목장"]'); r += [ST()[0]]; DD(page, PP(5), '[data-drop="l:2목장"]'); DD(page, PP(10), '[data-drop="l:2목장"]'); r += [ST()[1]]
    ok('리더 · 부리더: 끌어다 놓아 정하고, 서로의 칸에 놓으면 자리를 바꾸고, 다른 분이 있던 칸이면 그분은 목원으로', r == ['1목장/가/나/3', '1목장/나/가/3', '2목장/카//2'], r)
    [page.click(PP(i)) for i in (6, 7, 8)]; DD(page, PP(7), '[data-drop="g:2목장"] .cl-ps'); r = [ST()[1]]; DD(page, PP(9), '.cl-keep'); DD(page, PP(5), '[data-drop="p:회장"]'); r += [ev("o => { const c = clsRec('청년부'); return [c.keep.length, c.keep[0] === o.p9, c.posts.회장 === o.p5, IDX.person.get(o.p9).status]; }", g), page.locator('#cl-none ' + PP(9).split(' ')[1]).count()]
    ok('여럿을 골라 한 번에 끌고, 보관함 · 임원 칸에도 놓는다. 보관함은 카드의 재적을 바꾸지 않는다', r == ['2목장/카//5', [1, True, True, '재적'], 0], r)
    DD(page, PP(1), '[data-drop="g:3목장"] .cl-ps'); r = [ST()]; page.keyboard.press('Control+z'); page.wait_for_timeout(100); r += [ST()]; page.keyboard.press('Control+y'); page.wait_for_timeout(100); r += [ST()]; page.click('[data-act="b-cl-undo"]'); page.click('[data-act="b-cl-undo"]'); page.click('[data-act="b-cl-undo"]'); page.wait_for_timeout(100); r += [ev("() => { const c = clsRec('청년부'); return [!!c.keep, !!c.posts]; }")]; page.click('[data-act="b-cl-redo"]'); page.click('[data-act="b-cl-redo"]'); page.wait_for_timeout(100)
    ok('목장을 옮긴 리더는 그 자리에서 빠지고, 되돌리기 · 다시 하기는 여러 단계이며 리더 · 보관함 · 임원까지 돌아온다', r[0] == ['1목장//가/2', '2목장/카//5', '3목장///1'] and r[1] == ['1목장/나/가/3', '2목장/카//5', '3목장///0'] and r[2] == r[0] and r[3] == [False, False], r)
    setv('[data-clm="0"]', '화요일 저녁'); page.wait_for_timeout(100); page.fill('#cl-q', '갈대라'); r = [page.locator('#cl-none .cl-p:visible').count()]; page.fill('#cl-q', ''); page.click(PP(3)); page.click('[data-act="b-cl-memo"]'); page.fill('#cl-mm', '봄에 입대'); modal('저장'); page.wait_for_timeout(100); r += [page.locator(PP(3) + ' em').inner_text()]; h = ev("clsPrintHTML()"); t = ev("clsText()"); r += ['부리더' in h and '화요일 저녁' in h and '회장 갈대바' in h, '리더: 갈대나, 부리더: 갈대가' in t and '※ 화요일 저녁' in t, ev("clsSheet(clsRows()).filter(x => x[2] === '리더').length")]
    page.click('[data-drop="s:2목장"] .cl-zone'); page.click(f'#modal .cl-l:has(input[value="{g["p6"]}"])'); modal('정하기'); page.wait_for_timeout(100); r += [ST()[1]]
    ok('비고 · 메모 · 찾기 · 인쇄 · 글로 복사 · 엑셀에 리더/부리더가 들어가고, 칸을 눌러서도 정한다', r == [1, '봄에 입대', True, True, 2, '2목장/카/사/5'], r)
    TC = """([a, b]) => new Promise(done => { const A = document.querySelector(a), B = document.querySelector(b); A.scrollIntoView({ block: 'center' }); B.scrollIntoView({ block: 'nearest' }); const c = e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + Math.min(r.height / 2, 60)]; }, ev = (n, [x, y]) => { const t = new Touch({ identifier: 1, target: A, clientX: x, clientY: y }), end = n === 'touchend'; A.dispatchEvent(new TouchEvent(n, { bubbles: true, cancelable: true, touches: end ? [] : [t], changedTouches: [t] })); }; ev('touchstart', c(A)); setTimeout(() => { ev('touchmove', c(B)); ev('touchend', c(B)); setTimeout(done, 200); }, 400); })"""
    ev(TC, [PP(11), '[data-drop="g:3목장"] .cl-ps']); r = [ST()[2]]; page.click('.egg-in'); EG.locator('#v3').wait_for(); page.wait_for_timeout(300); EF = [f for f in page.frames if '/egg/' in f.url][0]; r += [EG.locator('#v1').inner_text(), EG.locator('.slot .chip').count()]; EF.evaluate(TC, [EP(13), '.mok-field']); r += [ST()[0]]
    ok('휴대폰: 꾹 눌러 끌기(두 화면 모두). 양을 누르면 편성기가 교적부의 명단 · 편성으로 열린다', r == ['3목장///1', '전체 16 (기존 11, 신입 4, 보관 1)', 4, '1목장/나/가/4'], r)
    DD(EG, EP(9), '.mok-field >> nth=2'); r = [ST()[2], ev("!!clsRec('청년부').keep")]; EG.locator('.mok-name').nth(2).fill('다윗목장'); EG.locator('.mok-name').nth(2).press('Enter'); page.wait_for_timeout(200); r += [ST()[2]]; EG.locator('.mok-name').nth(2).fill('1목장'); EG.locator('.mok-name').nth(2).press('Enter'); page.wait_for_timeout(200); r += [ST()[2]]; EG.locator('#b-undo').click(); EG.locator('#b-undo').click(); page.wait_for_timeout(200); r += [ST()[2], ev("!!clsRec('청년부').keep")]
    ok('편성기에서 옮기고 · 이름을 바꾸고 · 되돌린 것이 교적 카드의 목장에 바로 들어간다. 이미 있는 목장 이름은 받지 않는다', r == ['3목장///2', False, '다윗목장///2', '다윗목장///2', '3목장///1', True], r)
    ev("o => { IDX.person.get(o.p14).group = '1목장'; reindex(); refreshView(); }", g); page.wait_for_timeout(200); r = [EG.locator('.mok >> nth=0').locator(EP(14)).count()]; ev("() => { const p = LocalStore.push; LocalStore.push = function () { LocalStore.push = p; return Promise.reject(new Error('x')); }; }"); DD(EG, EP(12), '.mok-field >> nth=0'); page.wait_for_timeout(300); r += [ST()[0], EG.locator('#pool').locator(EP(12)).count(), EG.locator('#saved').inner_text()]
    ok('다른 분이 바꾸면 편성기도 따라 바뀌고, 저장하지 못하면 되돌리고 알린다', r == [1, '1목장/나/가/5', 1, '저장하지 못했어요'], r)
    EG.locator('#file').set_input_files({'name': 'm.json', 'mimeType': 'application/json', 'buffer': json.dumps({'title': '새 편성표', 'groups': [{'id': 'g1', 'name': '요셉', 'note': '본당'}, {'id': 'g2', 'name': '다니엘', 'note': ''}], 'people': [{'id': 1, 'name': '갈대가', 'year': '96', 'status': 'J', 'groupId': 'g1', 'isLeader': True}, {'id': 2, 'name': '갈대나', 'year': '55', 'status': 'J', 'groupId': 'g1'}, {'id': 3, 'name': '갈대다', 'year': '98', 'status': 'N', 'groupId': 'g2', 'isSub': True, 'post': '총무', 'memo': '<b>글</b>'}, {'id': 4, 'name': '갈대없음', 'year': '01', 'groupId': 'g2'}]}).encode()}); EG.locator('[data-yes]').wait_for(); r = ['2명' in EG.locator('.ov').inner_text()]; EG.locator('[data-yes]').click(); page.wait_for_timeout(300); r += [ST(), ev("o => [clsTitle('청년부'), IDX.person.get(o.p1).group, clsRec('청년부').memo[o.p2], bkPeople('청년부').length]", g), EG.locator('.chip .memo b').count()]
    ok('전에 쓰던 편성기의 파일: 이름과 년생이 같은 카드에만 배치를 넣고, 카드는 만들지 않는다', r[0] and '요셉/가//1' in r[1] and '다니엘//다/1' in r[1] and '1목장/나//3' in r[1] and r[2:] == [['새 편성표', '1목장', '<b>글</b>', 16], 0], r)
    EF = [f for f in page.frames if '/egg/' in f.url][0]; LD = lambda o: EG.locator('#file').set_input_files({'name': 'm.json', 'mimeType': 'application/json', 'buffer': json.dumps(o).encode()})
    LD({'app': 'mokjang', 'title': '옛', 'groups': [{'id': 'g1', 'name': '요셉'}], 'people': [{'id': 'zz9oldcard', 'name': '갈대라', 'year': ev("o => IDX.person.get(o.p3).birth.slice(2, 4)", g), 'groupId': 'g1', 'isLeader': True, 'memo': '옛 메모'}]}); page.wait_for_timeout(200); r = [EG.locator('.ov').count(), ev("o => (clsRec('청년부').memo || {})[o.p3] || ''", g)]
    ev("o => { const gs = clsAll('청년부'), x = gs.find(q => q.n === '다니엘'); x.t = '바깥리더'; x.l = ''; x.m = '비고 그대로'; clsPut('청년부', gs); reindex(); refreshView(); }", g); page.wait_for_timeout(200); LD({'app': 'mokjang', 'from': 'gyojeok', 'title': '새 편성표', 'groups': [{'id': 'g1', 'name': '다니엘'}], 'people': [{'id': g['p3'], 'name': '갈대라', 'year': ev("o => IDX.person.get(o.p3).birth.slice(2, 4)", g), 'groupId': 'g1'}]}); EG.locator('[data-yes]').click(); page.wait_for_timeout(300); r += [ev("o => { const x = clsAll('청년부').find(q => q.n === '다니엘'); return [x.t, x.m, IDX.person.get(o.p3).group]; }", g)]
    ok('912 · 913: 카드 번호가 하나도 맞지 않는 옛 편성 파일은 넣지 않고, 파일에 없는 바깥 리더 · 비고는 그대로', r == [0, '봄에 입대', ['바깥리더', '비고 그대로', '다니엘']], r)
    EG.locator('[data-act="home"]').click(); r = [page.locator('#egg').count(), page.locator('.cl-card[data-g="요셉"]').count()]; ev("() => { bk().dept = '초등부'; drawAtt(); eggOpen(); }"); r += [page.locator('.egg-in,.cl-slot,#egg').count()]; r += [ev("fetch('egg/egg.js').then(r => r.text()).then(t => /SEED|localStorage|sessionStorage/.test(t))")]; ev("() => { bk().dept = '청년부'; drawAtt(); eggOpen(); }"); ev("logout('')"); page.wait_for_timeout(300); r += [page.locator('#egg').count()]
    ok('편성기는 청년부에서만 열리고, 파일에 명단이 없고 이 브라우저에 남기지 않으며, 로그아웃하면 닫힌다', r == [0, 1, 0, False, 0], r)
    p2 = ctx.new_page(); p2.goto(page.url.split('?')[0].rsplit('/', 1)[0] + '/egg/'); r = [p2.inner_text('body').strip(), p2.locator('.chip').count()]; p2.close(); ok('편성기 주소만 따로 열면 아무 이름도 보이지 않는다', '교적부에서 열어' in r[0] and r[1] == 0, r)

    ctx.close()

    # ══════════════ 2부: 로그인 + 서버 저장(가짜 Firebase) ══════════════
    section('로그인 · 서버 저장 (가짜 Firebase)')
    ctx = new_ctx()
    ctx.route('https://www.gstatic.com/firebasejs/**', lambda r: r.fulfill(path=str(HERE / 'fake' / r.request.url.rsplit('/', 1)[1].split('?')[0]), content_type='text/javascript', headers={'access-control-allow-origin': '*'}))
    seed = {'member/main/houses/oldh': {'address': '가상시 옛구 첫판로 3', 'tel': '', 'housing': '', 'updated': '2026-12-16T08:00:00.000Z', 'people': [{'id': 'oldp', 'name': '첫판사람', 'rel': '세대주', 'dept': '장년부', 'status': '재적', 'phone': '010-0000-3333'}], 'visits': [{'id': 'oldv', 'date': '2026-12-01', 'text': '첫판 심방'}]},
            'depts/kinder/students/s1': {'name': '서버막내', 'sex': '여', 'birth': '2020-03-04', 'classId': '기쁨반', 'father': '서버아빠'},
            'depts/elem/students/s2': {'name': '서버첫째', 'sex': '남', 'birth': '2015-06-07', 'classId': '4학년', 'siblings': ['서버막내']}}
    ctx.add_init_script("if (!localStorage.getItem('fake-fs')) localStorage.setItem('fake-fs', %s);" % json.dumps(json.dumps(seed, ensure_ascii=False)))
    ctx.add_init_script("try { if (!localStorage.getItem('cbcs-xls')) localStorage.setItem('cbcs-xls', 'all'); } catch (e) {}")
    ctx.add_init_script("try { } catch (e) {}")
    ctx.add_init_script("addEventListener('DOMContentLoaded', () => { window.dirSoon = () => {}; });")   # 길잡이는 시험에서 손으로 올린다(몇 초 뒤에 저절로 올라가면 '몇 문서가 올라갔나'를 셀 수 없다)
    ctx.add_init_script("setInterval(() => { try { LOCK.seen = Date.now(); } catch (e) {} }, 500);")   # 이 부분은 잠금 없이(따로 시험한다)
    page = ctx.new_page()
    watch(page)
    ev = page.evaluate
    P, H, V, PH = 'member/main/people/', 'member/main/houses/', 'member/main/visits/', 'member/main/photos/'
    paths = lambda pre: ev("p => __fake.paths(p)", pre)
    get = lambda path: ev("p => __fake.get(p)", path)
    pid_of = lambda name: ev("n => (DB.people.find(p => p.name === n) || {}).id", name)

    # 부서만 보는 분은 구글 계정으로 승인한다(부서 공용 계정은 없앴다): 가짜 서버의 승인 명단에 한 줄을 두고 구글 단추로 들어간다
    DEPT_STAFF = {'youth': ('edu.youth@example.com', '가상 초등부 전도사', ['초등부']), 'teen': ('edu.teen@example.com', '가상 중고등부 전도사', ['중고등부'])}

    def login(uid, pw='correct-horse', keep=False):
        page.wait_for_selector('#login-google:not([disabled])')
        if uid in DEPT_STAFF:
            em, nm, ds = DEPT_STAFF[uid]
            page.evaluate("([em, nm, ds]) => { __fake.remoteSet('member/main/staff/' + em, {name: nm, all: false, depts: ds, admin: false}); window.__fakeGoogle = {email: em, name: nm}; }", [em, nm, ds])
            if keep:
                page.check('#login-keep')
            page.click('#login-google')
            return
        page.evaluate("document.querySelector('#login-old').open = true")
        page.wait_for_selector('#login-pw:not([disabled])')
        page.fill('#login-id', uid)
        page.fill('#login-pw', pw)
        if keep:
            page.check('#login-keep')
        page.click('#login-go')

    def card(no, name, birth='', addr='', extra=None):
        new_card()
        if no:
            setv(own('no'), no)
        setv(own('name'), name)
        if birth:
            setv(own('birth'), birth)
        if addr:
            setv('#pane-card [data-b="h|address"]', addr)
        if extra:
            extra()
        page.keyboard.press('Control+s')
        return toast('저장했습니다.')

    page.goto(BASE + '/')
    page.wait_for_selector('#login-google:not([disabled])')
    ok('로그인 전에는 화면이 비어 있다', page.is_visible('#login') and not page.is_visible('#app') and page.inner_html('#main') == '')
    ok('처음에는 구글 로그인 단추가 앞에 있고, 공용 계정은 접혀 있다', page.is_visible('#login-google') and not page.is_visible('#login-id') and not page.is_visible('#login-inapp'))
    page.evaluate("document.querySelector('#login-old').open = true")
    page.click('#login-go')
    ok('ID를 비우면 알려 준다', 'ID를 적어 주세요' in page.inner_text('#login-msg'))
    login('nobody', 'x')
    page.wait_for_function("() => document.querySelector('#login-msg').textContent.includes('없는 ID')")
    ok('없는 ID', page.inner_text('#login-msg') == '없는 ID입니다.')
    login('bible', 'wrong-password')
    page.wait_for_function("() => document.querySelector('#login-msg').textContent.includes('맞지 않습니다')")
    ok('틀린 비밀번호', page.inner_text('#login-msg') == 'ID나 비밀번호가 맞지 않습니다.' and not page.is_visible('#app'))
    ev('__fake.deny = true')
    login('bible')
    page.wait_for_function("() => document.querySelector('#login-msg').textContent.includes('권한')")
    ok('규칙을 아직 올리지 않았으면 그렇다고 알려 준다', '자료를 읽을 권한이 없습니다' in page.inner_text('#login-msg') and not page.is_visible('#app') and ev('!__fakeAuthState.user'))
    ev('__fake.deny = false')
    login('bible')
    page.wait_for_selector('#app:not([hidden])')
    ok('ID와 비밀번호로 들어간다(전체 계정)', ev("__fakeAuthState.user.email") == 'bible@centralbible.net' and page.is_visible('#logout') and not page.is_visible('#demo-bar') and page.inner_text('#who') == '전체')
    ok('서버로 들어온 화면: 장년부 쪽에는 출석부 · 보고서 탭이 없고, 그 화면으로 가라고 해도 교적 카드에 머문다', ev("$$('.tab').filter(b => !b.hidden).map(b => b.dataset.view).join()") == 'card,roster,stats,reg,soc,load,tidy,bak,set' and ev("(S.view = 'att', render(), S.view)") == 'card')
    ok('로그인 유지를 고르지 않으면 이 창에서만', ev("!!sessionStorage.getItem('fake-auth') && !localStorage.getItem('fake-auth')"))
    page.wait_for_function("() => !!__fake.get('member/main/people/oldp')")
    oh = get(H + 'oldh')
    ok('첫 판의 짜임으로 저장돼 있던 가정은 들어올 때 새 짜임으로 옮겨진다', top_all() == '재적 1명 · 1가정' and get(P + 'oldp')['name'] == '첫판사람' and get(P + 'oldp')['hid'] == 'oldh' and 'people' not in oh and 'visits' not in oh and oh['depts'] == ['장년부'] and get(V + 'oldh')['items'][0]['text'] == '첫판 심방', oh)
    ev("id => openHouse(id)", 'oldh')
    page.wait_for_selector('.card.ro')
    menu('이 가정 모두 지우기')
    modal('가정 지우기')
    ok('처음에는 비어 있다', toast('지웠습니다') and '카드가 없습니다' in page.inner_text('#pane-card') and top_all() == '재적 0명 · 0가정' and not paths(P) and not paths(H) and not paths(V))

    ok('카드를 저장하면 서버에 올라간다', card('1', '서버하나', '700101', '가상시 서버구 서버로 1') and len(paths(P)) == 1 and len(paths(H)) == 1)
    pid1 = pid_of('서버하나')
    hid1 = ev("DB.people.find(p => p.name === '서버하나').hid")
    pd, hd = get(P + pid1), get(H + hid1)
    ok('사람 한 명이 문서 하나', [pd['name'], pd['birth'], pd['hid'], pd['dept'], pd['rel']] == ['서버하나', '1970-01-01', hid1, '장년부', '세대주'] and 'id' not in pd and 'shadow' not in pd, pd)
    ok('가정 문서: 주소 + 가족 요약(이름 · 관계 · 휴대폰 · 소속) + 그 집의 소속', hd['address'] == '가상시 서버구 서버로 1' and hd['depts'] == ['장년부'] and [(f['id'], f['name'], f['rel'], f['dept']) for f in hd['fam']] == [(pid1, '서버하나', '세대주', '장년부')] and 'birth' not in hd['fam'][0], hd)
    ok('고르는 목록은 member/main에', ev("__fake.get('member/main').lists.depts.length") == 5)
    ok('둘째 카드', card('2', '서버두리', '750202'))
    w0 = ev('__fake.writes')
    ev("id => openHouse(id)", hid1)
    page.wait_for_selector('.card.ro')
    page.click('[data-act="edit"]')
    setv(own('hobby'), '바둑')
    page.keyboard.press('Control+s')
    ok('한 사람을 고치면 그 사람 문서와 그 집 문서만 다시 올린다', toast('저장했습니다.') and ev('__fake.writes') == w0 + 2 and get(P + pid1)['hobby'] == '바둑', ev('__fake.writes') - w0)

    # 명부: 심방카드와 같은 자리(전체 계정만)에 쉰 번호씩, 바뀐 칸만 덧쓴다
    (page.click('#more'), page.click('.tab[data-view="reg"]')); page.click('#lg-t tr[data-no="1"] td[data-c="name"]'); page.keyboard.type('서버명부'); page.keyboard.press('Tab'); page.keyboard.press('Escape')
    page.wait_for_function("() => (__fake.get('member/main/visits/reg~b~0') || {}).rows")
    ev("(() => { const p = 'member/main/visits/reg~b~0', d = __fake.get(p); d.rows['2'] = { name: '남이적음' }; __fake.remoteSet(p, d); })()"); page.wait_for_function("() => document.querySelector('#lg-t tr[data-no=\"2\"] td[data-c=\"name\"]').textContent === '남이적음'")
    page.click('#lg-t tr[data-no="1"] td[data-c="sex"]'); page.keyboard.type('여'); page.keyboard.press('Enter'); page.keyboard.press('Escape'); page.wait_for_function("() => __fake.get('member/main/visits/reg~b~0').rows['1'].sex")
    rg = get('member/main/visits/reg~b~0'); page.click('.tab[data-view="card"]'); ev("commit()"); page.wait_for_timeout(200)
    ok('명부를 적으면 서버에 바로 올라가고, 다른 분이 적은 줄은 그대로다(교적 카드를 저장해도 지워지지 않는다)', rg['rows'] == {'1': {'name': '서버명부', 'sex': '여'}, '2': {'name': '남이적음'}} and rg['reg'] == 'b' and bool(get('member/main/visits/reg~b~0')) and ev("DB.visits.length") == 0, rg)
    ok('서버에서도 교적과 명부가 서로 맞춰진다: 명부의 세례일 → 카드의 신급, 카드에서 고친 생년월일 → 명부', ev("(async () => { const p = DB.people.find(x => !x.shadow && x.status === '재적'), o = { b: p.birth, f: p.faith }; p.birth = '1951-02-03'; p.faith = ''; await commit(); await lgPut('b', [[3, { name: p.name, birth: '1951-02-03', bdate: '1970-03-01' }]], 't'); LGS.old = new Map([['b~3', {}]]); await lgSettle(); await new Promise(r => setTimeout(r, 300)); const q = () => IDX.person.get(p.id), a = [q().faith, __fake.get('member/main/people/' + p.id).faith]; q().birth = '1951-02-04'; await commit(); await new Promise(r => setTimeout(r, 300)); const d = __fake.get('member/main/visits/reg~b~0').rows['3']; Object.assign(q(), { birth: o.b, faith: o.f }); LGS.mute = true; await commit(); LGS.mute = false; await lgPut('b', [[3, { name: '', birth: '', bdate: '', sex: '', pid: '' }]], 't'); return a.concat(d.birth, d.pid === p.id); })()") == ['세례(1970)', '세례(1970)', '1951-02-04', True])
    ev("Store.regAll(regSet({ l: { 60: { name: '되살림' } } }))"); page.wait_for_timeout(200)
    ok('백업으로 바꾸면 명부를 통째로 되살린다', get('member/main/visits/reg~b~0') is None and get('member/main/visits/reg~l~1')['rows'] == {'60': {'name': '되살림'}} and ev("DB.reg.l['60'].name") == '되살림')
    ev("Store.regAll(regSet(null))"); page.wait_for_timeout(100)

    remote = """([pid, k, v]) => { const pp = 'member/main/people/' + pid, d = __fake.get(pp); d[k] = v; __fake.remoteSet(pp, d);
        const hp = 'member/main/houses/' + d.hid, h = __fake.get(hp); h.updated = new Date(Date.now() + 1000).toISOString(); h.fam.forEach(f => { if (f.id === pid && k in f) f[k] = v; }); __fake.remoteSet(hp, h); }"""
    ev(remote, [pid1, 'phone', '010-0000-9999'])
    page.wait_for_function("() => document.querySelector('#pane-card .tel') && document.querySelector('#pane-card .tel').textContent === '010-0000-9999'")
    ok('다른 사람이 고치면 내 화면도 바로 바뀐다', ev("DB.people.find(p => p.name === '서버하나').phone") == '010-0000-9999')
    ev("""() => { __fake.remoteSet('member/main/houses/remote1', {address: '가상시 먼구 먼길 9', tel: '', housing: '', updated: '2026-12-16T00:00:00.000Z', depts: ['장년부'], fam: [{id: 'rp1', ord: 0, name: '먼데서온', rel: '세대주', phone: '', dept: '장년부', status: '재적'}]});
        __fake.remoteSet('member/main/people/rp1', {hid: 'remote1', ord: 0, name: '먼데서온', rel: '세대주', status: '재적', sex: '여', birth: '1988-08-08', dept: '장년부'});
        __fake.remoteSet('member/main/visits/remote1', {items: [{id: 'rv1', date: '2026-01-02', text: '원격 심방'}]}); }""")
    page.wait_for_function("() => document.querySelector('#list-body').textContent.includes('먼데서온') && (IDX.vis.get('remote1') || []).length === 1")
    ok('다른 사람이 만든 카드가 목록에 나타난다(빠진 칸은 기본값으로)', top_all() == '재적 3명 · 3가정' and ev("(p => p.pos === '' && p.lunar === false && p.hid === 'remote1' && p.photo === '')(IDX.person.get('rp1')) && IDX.vis.get('remote1')[0].by === ''"))

    page.click('[data-act="edit"]')
    setv(own('hobby'), '로컬')
    ev(remote, [pid1, 'guide', '원격'])
    page.wait_for_function("() => DB.people.find(p => p.name === '서버하나').guide === '원격'")
    ok('고치는 중에는 화면이 바뀌지 않는다', ev('S.editing') and page.input_value(own('hobby')) == '로컬' and page.input_value(own('guide')) == '')
    page.keyboard.press('Control+s')
    page.wait_for_selector('#modal:not([hidden])')
    ok('그 사이 다른 사람이 고쳤으면 저장할 때 묻는다', page.locator('#modal h2').inner_text() == '다른 분이 방금 이 카드를 고쳤습니다')
    modal('내 수정 버리고 새로 보기')
    ok('"내 수정 버리고 새로 보기"', ev("(p => !S.editing && p.guide === '원격' && p.hobby === '바둑')(DB.people.find(p => p.name === '서버하나'))") and get(P + pid1)['hobby'] == '바둑')
    page.click('[data-act="edit"]')
    setv(own('hobby'), '로컬')
    ev(remote, [pid1, 'guide', '원격2'])
    page.wait_for_function("() => DB.people.find(p => p.name === '서버하나').guide === '원격2'")
    page.keyboard.press('Control+s')
    page.wait_for_selector('#modal:not([hidden])')
    modal('내 것으로 덮어쓰기')
    ok('"내 것으로 덮어쓰기"', toast('저장했습니다.') and (lambda d: d['hobby'] == '로컬' and d['guide'] == '원격')(get(P + pid1)))

    ev('__fake.deny = true')
    page.click('[data-act="edit"]')
    setv(own('hobby'), '거절')
    page.keyboard.press('Control+s')
    ok('서버가 거절하면 저장했다고 하지 않고 알려 준다', toast('권한 없음'))
    page.wait_for_function("() => DB.people.find(p => p.name === '서버하나').hobby === '로컬'")
    ok('거절된 내용은 화면에서도 되돌아간다', page.input_value(own('hobby')) == '로컬' and get(P + pid1)['hobby'] == '로컬')
    ev('__fake.deny = false')

    go_data()
    ok('서버 모드의 자료 화면 — "교육부 명단 옮겨 오기" 칸 · 서버에서 바로 가져오기 단추는 없다', '서버' not in page.inner_text('.page-head') and page.locator('[data-act="d-legacy"], #d-cbcs').count() == 0 and '교육부 명단 옮겨 오기' not in page.inner_text('#main') and '서버에서' not in page.inner_text('#main'))
    (TMP / 'old-cbcs.json').write_text(json.dumps({'depts': {'kinder': {'students': [{'name': '서버막내', 'sex': '여', 'birth': '2020-03-04', 'classId': '기쁨반', 'father': '서버아빠'}]}, 'elem': {'students': [{'name': '서버첫째', 'sex': '남', 'birth': '2015-06-07', 'classId': '4학년', 'siblings': ['서버막내']}]}}}, ensure_ascii=False), encoding='utf-8')
    cbcs_load(ev, TMP / 'old-cbcs.json')
    page.wait_for_selector('#pv-cbcs [data-go]')
    ok('예전 교육부 명단을 읽는 함수로 넣어도 서버의 예전 자료(depts/…)는 읽지 않는다', '1가정 · 2명' in page.inner_text('#pv-cbcs') and not ev("[...__fake.served].some(p => p.startsWith('depts/'))"), page.inner_text('#pv-cbcs')[:120])
    page.click('#pv-cbcs [data-go]')
    ok('가져오면 서버에 올라간다', toast('가져왔습니다') and len(paths(H)) == 4 and len(paths(P)) == 5 and len(paths('depts/')) == 2 and ev("(p => p.dept === '영유치부' && p.note.includes('부: 서버아빠'))(DB.people.find(p => p.name === '서버막내'))"))
    ok('가정 문서에 그 집 사람들의 소속이 모인다', sorted(get(H + ev("DB.people.find(p => p.name === '서버막내').hid"))['depts']) == ['영유치부', '초등부'])
    go_data()
    b0 = ev('__fake.batches')
    big = '이름\t주소\t생년월일\n' + '\n'.join(f'많은{i:03d}\t가상시 많은구 많은로 {i}번길 {i}\t19{60 + i % 30}0101' for i in range(650))
    ev("t => { const e = document.querySelector('#d-paste'); e.value = t; e.dispatchEvent(new Event('input', {bubbles: true})); }", big)
    page.wait_for_selector('#pv-xls [data-go]')
    page.click('#pv-xls [data-go]')
    ok('한꺼번에 650가정을 가져와도 나눠서 모두 올라간다', toast('가져왔습니다') and len(paths(H)) == 654 and len(paths(P)) == 655 and ev('__fake.batches') - b0 >= 7 and top_all() == '재적 655명 · 654가정', (len(paths(H)), len(paths(P)), ev('__fake.batches') - b0, page.inner_text('#top-info')))

    section('부서 계정 시험에 쓸 가정 만들기 (전체 계정)')
    page.click('.tab[data-view="card"]')
    row = '.fam tbody tr:nth-child(%d) [data-b$="|%s"]'

    def family():
        setv(own('phone'), '01000001100')
        for i, (nm, rel, birth, ph) in enumerate([('부서엄마', '배우자', '820202', '01000002200'), ('부서초등', '아들', '20160303', ''), ('부서중등', '딸', '20120505', '01000004400')], 1):
            page.fill(row % (i, 'name'), nm)
            setv(row % (i, 'rel'), rel)
            setv(row % (i, 'birth'), birth)
            if ph:
                setv(row % (i, 'phone'), ph)
            page.focus(row % (i, 'name'))
            page.keyboard.press('Enter')
        setv('.vis tbody tr:nth-child(1) [data-b$="|date"]', '20260301')
        page.locator('.vis tbody tr').nth(0).locator('[data-b$="|text"]').fill('부서 가정 심방')

    ok('부모와 자녀가 있는 가정', card('10', '부서아빠', '800101', '가상시 부서구 부서로 1', family))
    fam_hid = ev('S.hid')
    ids = {n: pid_of(n) for n in ('부서아빠', '부서엄마', '부서초등', '부서중등', '서버첫째', '서버막내', '서버하나')}
    ok('자녀는 나이로 소속이 갈린다', [get(P + ids[n])['dept'] for n in ('부서아빠', '부서엄마', '부서초등', '부서중등')] == ['장년부', '장년부', '초등부', '중고등부'])
    ok('심방카드는 따로 저장된다', get(V + fam_hid)['items'][0]['text'] == '부서 가정 심방' and 'visits' not in get(H + fam_hid))

    def add_photo(name, g):
        ev("id => { const p = IDX.person.get(id); return openHouse(p.hid, p.id); }", pid_of(name))
        page.wait_for_selector('.card.ro')
        with page.expect_file_chooser() as fc:
            page.click('#k-photo')
        fc.value.set_files({'name': 'p.png', 'mimeType': 'image/png', 'buffer': png(300, 400, g)})
        page.wait_for_selector('#ped-cv')
        page.click('#ped-save')
        return toast('사진을 저장했습니다')

    w0 = ev('__fake.writes')
    ok('사진 저장(전체 계정)', add_photo('부서아빠', 20) and add_photo('부서초등', 200))
    ph = get(PH + ids['부서초등'])
    ok('사진은 photos/{사람}에 따로, 소속과 함께 저장된다', ph['dept'] == '초등부' and ph['data'].startswith('data:image/jpeg') and get(PH + ids['부서아빠'])['dept'] == '장년부' and ev('__fake.writes') - w0 == 4, ev('__fake.writes') - w0)
    ok('사람 문서에는 사진이 들어 있지 않다(판 번호만)', len(json.dumps(get(P + ids['부서초등']))) < 1500 and bool(get(P + ids['부서초등'])['photo']))
    ok('혼자 등록된 초등부 학생', card('', '초등혼자', '20170909', '가상시 부서구 혼자로 2'))
    ok('청년부 한 명', card('', '청년하나', '20000101'))
    ids['초등혼자'], ids['청년하나'] = pid_of('초등혼자'), pid_of('청년하나')
    with page.expect_download() as d:
        go_data()
        page.click('[data-act="d-backup"]')
    d.value.save_as(str(TMP / 'server-backup.json'))
    sb = json.loads((TMP / 'server-backup.json').read_text(encoding='utf-8'))
    ok('백업: 날짜가 서버에 적히고, 사진까지 들어 있다', toast('백업 파일을 받았습니다') and ev("dayOf('%s')" % get('member/main')['backupAt']) == ev('today()') and set(sb['photos']) == {ids['부서아빠'], ids['부서초등']} and len(sb['db']['people']) == len(paths(P)))
    page.reload()
    page.wait_for_selector('#app:not([hidden])')
    ok('새로고침하면 서버에서 다시 받아 그대로', top_all() == '재적 661명 · 657가정' and ev("DB.people.find(p => p.name === '서버하나').hobby") == '로컬', page.inner_text('#top-info'))
    page.click('.tab[data-view="roster"]')
    page.wait_for_selector('#r-table tbody tr')
    page.locator('#r-table [data-pick]').nth(0).check()
    page.select_option('#bk-key', 'office')
    page.select_option('#bk-val', '집사')
    w0 = ev('__fake.writes')
    page.click('[data-act="r-bulk"]')
    modal('바꾸기')
    ok('명단에서 바꾼 것도 그 사람과 그 집만 올라간다', toast('1명을 바꿨습니다') and ev('__fake.writes') == w0 + 2)
    n0 = ev('__fake.writes'); ev('Store.dirPut()'); n1 = ev('__fake.writes'); ev('Store.dirPut()'); dd = get(PH + 'dir~초등부')
    ok('길잡이는 부서마다 한 장(장년부는 없다)이고, 달라진 것이 없으면 다시 올리지 않는다. 이름은 들어 있지 않다', ev('__fake.writes') == n1 and dd['k'] == 'dir' and dd['dept'] == '초등부' and not get(PH + 'dir~장년부') and '부서' not in dd['json'].replace('초등부', '').replace('중고등부', '') and [x[0] for x in json.loads(dd['json'])['t'][ids['부서초등']].values()][:2] == ['부모', '부모'], (n0, n1, dd['json'][:300]))
    snap = {k: json.dumps(get(k), sort_keys=True) for k in (P + ids['부서아빠'], P + ids['부서엄마'], P + ids['부서중등'], V + fam_hid, PH + ids['부서아빠'])}
    ev("() => { document.querySelector('#logout').click(); }")
    page.wait_for_selector('#login:not([hidden])')
    ok('로그아웃하면 화면에서 자료가 사라진다', page.inner_html('#main') == '' and ev('DB.people.length === 0 && !__fakeAuthState.user') and not page.is_visible('#app'))
    page.reload()
    page.wait_for_selector('#login-google:not([disabled])')
    ok('로그아웃 뒤에는 새로고침해도 로그인 화면', page.is_visible('#login') and not page.is_visible('#app'))

    section('부서 계정(초등부): 자기 부서 사람만 — 서버가 내주는 것부터 다르다')
    ev('__fake.served.clear()')
    login('youth')
    page.wait_for_selector('#app:not([hidden])')
    page.wait_for_selector('.empty-card')
    ok('9차 발견 179: 월간 계획이 어느 쪽도 연결되지 않았으면 부서 계정의 처음 화면에도 그 상태를 한 줄로 알린다(설정 안내는 없다)', page.inner_text('.home-calhint').strip().startswith('월간 계획은 아직 연결되지 않았습니다.') and '교역자' in page.inner_text('.home-calhint') and '설정' not in page.inner_text('.home-calhint') and not page.query_selector('#mcal'), page.inner_text('.empty-card')[-120:])
    served = ev("[...__fake.served]")
    sp = [x for x in served if x.startswith(P)]
    ok('서버가 내준 사람은 초등부 3명뿐', sorted(sp) == sorted(P + ids[n] for n in ('부서초등', '초등혼자', '서버첫째')), sp)
    ok('서버가 내준 가정은 초등부 학생이 있는 3집뿐', len([x for x in served if x.startswith(H)]) == 3 and all('초등부' in get(x)['depts'] for x in served if x.startswith(H)))
    ok('심방카드 · 사진 · 예전 명단은 하나도 내려오지 않는다(자기 부서의 길잡이 한 장만)', [x for x in served if '/dir~' in x] == [PH + 'dir~초등부'] and not [x for x in served if x.startswith(V) or (x.startswith(PH) and '/dir~' not in x) or x.startswith('depts/')], [x for x in served if not x.startswith(P) and not x.startswith(H)])
    ok('부서 계정에는 장년부 | 교육부 단추가 없고 늘 주황이다(다른 쪽이 있다는 표시가 없다)', page.is_hidden('#side') and ev("[S.side, document.body.classList.contains('side-e'), getComputedStyle(document.body).getPropertyValue('--accent').trim(), !!document.querySelector('#f-sub'), document.querySelectorAll('.fam .tag.side, .xside').length]") == ['e', True, '#a8521a', False, 0] and '장년부' not in page.inner_text('.top'), page.inner_text('.top'))
    ok('위쪽에 어느 계정인지 보이고, 자료 메뉴는 없다', page.inner_text('#who') == '초등부' and not page.is_visible('.tab[data-view="set"]') and not page.is_visible('.tab[data-view="reg"]') and page.inner_text('#top-info') == '재적 3명 · 3가정', page.inner_text('#top-info'))
    ok('화면의 사람도 초등부뿐', ev("DB.people.map(p => p.name).sort().join()") == '부서초등,서버첫째,초등혼자' and ev('DB.visits.length') == 0)
    page.fill('#q', '부서')
    ok('가정 단추 없이 아이마다 한 줄(2026-12-31 교역자)', page.locator('#seg-mode').count() == 0 and '부서초등' in page.inner_text('#list-body') and '부서아빠' not in page.inner_text('#list-body'), page.inner_text('#list-body'))
    page.click('#list-body .li')
    page.wait_for_selector('.card.ro')
    rows = ev("[...document.querySelectorAll('.fam tbody tr[data-mid]')].map(tr => [...tr.querySelectorAll('input')].map(i => i.value))")
    ok('카드의 주인은 내 부서 학생', page.inner_text('#card-title') == '부서초등' and units() == '부서,목장')
    ok('부모 · 다른 부서 형제자매도 모두 보인다 — 이름 · 관계 · 소속 · 휴대폰만(생년월일 같은 카드의 칸은 안 보인다)', [r[0] for r in rows] == ['부서아빠', '부서엄마', '부서중등'] and rows[0] == ['부서아빠', '부모', '', '', '', '', '', '', '장년부', '', '010-0000-1100'] and rows[2] == ['부서중등', '누나', '', '', '', '', '', '', '중고등부', '', '010-0000-4400'], rows)
    page.click('[data-act="card-menu"]')
    mt = page.inner_text('#pop-menu')
    page.evaluate('closeMenu()')
    ok('심방카드가 없고, "정리"에는 제적만 있다(분가 · 가정 합치기 · 지우기는 없다)', '심방카드' not in page.inner_text('#pane-card') and '부서초등 — 제적' in mt and '분가' not in mt and '합치기' not in mt and '지우기' not in mt and page.locator('[data-act="add-visit"]').count() == 0, mt)
    page.click('.fam tbody tr:nth-child(1)')
    ok('부모 줄을 눌러도 카드가 열리지 않는다', toast('전체 계정에서만') and page.inner_text('#card-title') == '부서초등')
    # 부서 계정의 가족 관계: 자기에게 내려온 사람들 안에서만 — 장년 가족 · 심방 · 주소는 창에도, 거꾸로 찾기에도 나오지 않는다
    kq = ev("[!!kinQuery('부서아빠 자녀'), !!kinQuery('부서초등 부모'), (kinQuery('부서초등 가족') || {groups: [{list: []}]}).groups[0].list.map(x => x.p.name)]")
    page.fill('#q', '부서초등 부모')
    kqt = page.inner_text('#list-body')
    page.fill('#q', '')
    ok('부서 계정의 거꾸로 찾기: 0명으로만 보이지 않게, 맡은 부서의 카드 안에서만 찾는다는 것과 가족은 가족사항에 보인다는 것을 알린다', '부모 · 0명' in kqt and '맡은 부서의 카드 안에서만 찾습니다' in kqt and '가족사항' in kqt, kqt[:200])
    ok('… 가족 요약 줄도 "이어진 가족이 없습니다" 대신 가족사항을 가리킨다', '가족은 아래 가족사항에 보입니다' in page.inner_text('#kinsum'), page.inner_text('#kinsum'))
    ev("openKinPane(S.mid)")
    page.wait_for_selector('#kinpane .kp-home')
    kt = page.inner_text('#kinpane')
    krows = ev("[...document.querySelectorAll('#kinpane .kp-row b')].map(b => b.textContent)")
    page.click('#kinpane [data-kp="close"]')
    ok('부서 계정의 가족 관계 보기 · 거꾸로 찾기는 자기에게 내려온 사람들 안에서만: 장년 가족의 관계 · 심방 건수 · 주소는 나오지 않는다', kq == [False, True, []] and krows == ['부서초등'] and '부서중등' not in kt and '심방' not in kt and '가상시' not in kt and not page.query_selector('#kinpane'), (kq, krows, kt[:200]))
    ok('내 부서 학생의 사진은 보인다', (photo_state() or {}).get('w') == 360 and [x for x in ev("[...__fake.served]") if x.startswith(PH) and '/dir~' not in x] == [PH + ids['부서초등']])
    tries = ev("""async ids => { const f = FireStore.f, out = {}, t = async (k, fn) => { try { await fn(); out[k] = 'ok'; } catch (e) { out[k] = e.code; } };
        await t('장년 사람', () => f.getDoc(FireStore.ref('people', ids.dad)));
        await t('다른 부서 사람', () => f.getDoc(FireStore.ref('people', ids.teen)));
        await t('사람 전체', () => f.getDocs(FireStore.col('people')));
        await t('장년부로 물어보기', () => f.getDocs(f.query(FireStore.col('people'), f.where('dept', '==', '장년부'))));
        await t('가정 전체', () => f.getDocs(FireStore.col('houses')));
        await t('심방카드', () => f.getDoc(FireStore.ref('visits', ids.hid)));
        await t('장년 사진', () => f.getDoc(FireStore.ref('photos', ids.dad)));
        await t('예전 명단', () => f.getDocs(f.collection(FireStore.db, 'depts', 'elem', 'students')));
        await t('장년 사람 고치기', () => { const b = f.writeBatch(FireStore.db); b.set(FireStore.ref('people', ids.dad), {name: 'x', dept: '초등부'}); return b.commit(); });
        await t('사람 지우기', () => { const b = f.writeBatch(FireStore.db); b.delete(FireStore.ref('people', ids.kid)); return b.commit(); });
        await t('목록 고치기', () => { const b = f.writeBatch(FireStore.db); b.set(f.doc(FireStore.db, 'member', 'main'), {lists: {}}); return b.commit(); });
        return out; }""", {'dad': ids['부서아빠'], 'teen': ids['부서중등'], 'kid': ids['부서초등'], 'hid': fam_hid})
    ok('화면을 거치지 않고 직접 달라고 해도 서버가 거절한다', set(tries.values()) == {'permission-denied'}, tries)
    page.wait_for_timeout(120)
    ok('거절된 시도 뒤에도 장년 · 심방 · 사진 자료는 그대로', all(json.dumps(get(k), sort_keys=True) == v for k, v in snap.items()))

    page.click('[data-act="edit"]')
    ok('고칠 때 부모 줄은 잠겨 있다', ev("[...document.querySelectorAll('.fam tr.shadow input')].every(i => i.readOnly) && document.querySelectorAll('.fam tr.shadow').length === 3 && !document.querySelector('.fam tr.shadow .xbtn')"))
    setv(own('phone'), '01000001212')
    setv('#pane-card [data-b="h|address"]', '가상시 부서구 새집로 7')
    page.keyboard.press('Control+s')
    ok('내 부서 학생은 고칠 수 있다', toast('저장했습니다.') and get(P + ids['부서초등'])['phone'] == '010-0000-1212')
    hd = get(H + fam_hid)
    ok('가정 문서: 주소가 바뀌고 부모 요약 · 소속은 그대로 남는다', hd['address'] == '가상시 부서구 새집로 7' and [(f['name'], f['phone']) for f in hd['fam']] == [('부서아빠', '010-0000-1100'), ('부서엄마', '010-0000-2200'), ('부서초등', '010-0000-1212'), ('부서중등', '010-0000-4400')] and hd['depts'] == ['장년부', '중고등부', '초등부'], hd)
    ok('부모 · 형제 · 심방 · 사진 문서는 건드리지 않는다', all(json.dumps(get(k), sort_keys=True) == v for k, v in snap.items()))

    ok('가정 문서의 가족 요약에는 제적 · 전출 같은 상태를 싣지 않는다(936)', ev("[stFam('제적'), stFam('전출'), stFam('비교인'), stFam('소천') === stOut('소천')]") == ['재적', '재적', '재적', True] and all(f['status'] == '재적' for f in hd['fam']))
    page.fill('#q', '')
    new_card()
    ok('새 카드는 내 부서로 고정된다', units() == '부서,목장' and page.input_value('#k-units select') == '초등부' and page.is_disabled('#k-units select') and page.is_disabled('.blk select[data-b$="|dept"]'))
    setv(own('name'), '초등새친구')
    setv(own('birth'), '19900101')
    page.fill(row % (1, 'name'), '초등동생')
    setv(row % (1, 'rel'), '동생')
    setv(row % (1, 'religion'), '불교')
    page.keyboard.press('Control+s')
    ok('부서 계정이 새 카드를 저장', toast('저장했습니다.'))
    nid, sid = pid_of('초등새친구'), pid_of('초등동생')
    ok('새로 적은 사람은 모두 그 부서 사람으로 저장된다', [get(P + nid)['dept'], get(P + sid)['dept'], get(P + sid)['status'], get(H + get(P + nid)['hid'])['depts']] == ['초등부', '초등부', '재적', ['초등부']])
    ok('사진도 넣을 수 있다(자기 부서 사람)', add_photo('초등혼자', 90) and get(PH + ids['초등혼자'])['dept'] == '초등부')
    ev("i => { const p = IDX.person.get(i); return reqSend({ pid: p.id, nm: p.name, card: p.id, from: p.name, f: { school: '' }, memo: '확인 부탁' }); }", ids['초등혼자'])
    rq = [k for k in paths(PH) if '/rep~req' in k]
    ok('수정 요청은 서버에서 자기 부서의 자리에 올라간다(규칙을 새로 올리지 않아도 된다)', len(rq) == 1 and get(rq[0])['dept'] == '초등부' and '확인 부탁' in get(rq[0])['json'], rq)
    page.click('[data-act="edit"]')
    page.select_option('#k-units select', '중고등부')
    page.keyboard.press('Control+s')
    ok('다른 부서로 보내기(진급) — 보낸 곳을 알린다(15차 발견 401)', toast('중고등부(으)로 보냈습니다.') and get(P + ids['초등혼자'])['dept'] == '중고등부')
    page.wait_for_function("() => !DB.people.some(p => p.name === '초등혼자')")
    ok('보낸 사람은 내 화면에서 사라지고, 사진의 소속도 따라간다', get(PH + ids['초등혼자'])['dept'] == '중고등부' and '초등혼자' not in page.inner_text('#list-body') and page.inner_text('#top-info') == '재적 4명 · 3가정', page.inner_text('#top-info'))
    page.click('.tab[data-view="roster"]')
    page.wait_for_selector('#r-table tbody tr')
    ok('명단 · 현황도 내 부서뿐', page.inner_text('#r-foot').startswith('4명') and ev("[...document.querySelectorAll('#r-table .lk')].map(b => b.textContent).sort().join()") == '부서초등,서버첫째,초등동생,초등새친구')
    page.click('.tab[data-view="stats"]')
    ok('현황', page.locator('.tile b').first.inner_text() == '4')
    ev("() => { document.querySelector('#logout').click(); }")
    page.wait_for_selector('#login:not([hidden])')
    ok('부서 계정이 쓰던 컴퓨터는 로그인 화면도 주황이다(마지막에 쓴 쪽의 색)', ev("[document.body.classList.contains('side-e'), getComputedStyle(document.querySelector('#login .btn.primary, #login button[type=submit]')).backgroundColor]") == [True, 'rgb(168, 82, 26)'], ev("getComputedStyle(document.querySelector('#login .btn.primary, #login button[type=submit]')).backgroundColor"))

    section('다른 부서 계정 · 다시 전체 계정')
    ev('__fake.served.clear()')
    login('teen')
    page.wait_for_selector('#app:not([hidden])')
    ok('중고등부 계정에는 중고등부만', ev("DB.people.map(p => p.name).sort().join()") == '부서중등,초등혼자' and page.inner_text('#who') == '중고등부' and all(get(x)['dept'] == '중고등부' for x in ev("[...__fake.served]") if x.startswith(P)))
    ev("id => { const p = IDX.person.get(id); return openHouse(p.hid, p.id); }", ids['초등혼자'])
    page.wait_for_selector('.card.ro')
    ok('진급해 온 학생의 사진이 보인다', (photo_state() or {}).get('w') == 360)
    ev("() => { document.querySelector('#logout').click(); }")
    page.wait_for_selector('#login:not([hidden])')

    section('구글 계정 · 승인: 승인된 분만 · 여러 부서 · 승인을 지우면 나간다 · 공용 계정 닫기')
    page.wait_for_selector('#login-google:not([disabled])')
    ev("() => { __fake.remoteDel('member/main/staff/edu.youth@example.com'); __fake.remoteDel('member/main/staff/edu.teen@example.com'); }")
    page.evaluate("document.querySelector('#login-old').open = true")
    page.fill('#login-id', 'teen')
    page.fill('#login-pw', 'correct-horse')
    page.click('#login-go')
    page.wait_for_function("() => document.querySelector('#login-msg').textContent.includes('없는 ID')")
    ok('부서 공용 계정(teen 등)은 없앴다 — 로그인 화면에서 "없는 ID"', not ev('__fakeAuthState.user'))
    att = ev('''async () => { await FireStore.f.signInWithEmailAndPassword(FireStore.auth, 'teen@centralbible.net', 'correct-horse');
        const f = FireStore.f; let r; try { await f.getDocs(f.query(FireStore.col('people'), f.where('dept', '==', '중고등부'))); r = 'ok'; } catch (e) { r = e.code; } await FireStore.logout(); return r; }''')
    ok('그 주소로 비밀번호 계정을 만들어 직접 달라고 해도 서버가 거절한다', att == 'permission-denied', att)
    page.reload()
    page.wait_for_selector('#login-google:not([disabled])')
    ev("window.__fakeGoogle = null")
    page.click('#login-google')
    page.wait_for_selector('#login-google:not([disabled])')
    ok('구글 창을 그냥 닫으면 아무 말 없이 처음 화면', page.inner_text('#login-msg') == '' and not ev('__fakeAuthState.user'))
    ev("window.__fakeGoogle = {error: 'auth/admin-restricted-operation'}")
    page.click('#login-google')
    page.wait_for_function("() => document.querySelector('#login-msg').textContent.includes('만들기(가입)')")
    ok('Firebase에서 가입이 꺼져 있으면 무엇을 켜야 하는지 알려 준다', 'Authentication' in page.inner_text('#login-msg') and not ev('__fakeAuthState.user'))
    ev('__fake.served.clear()')
    ctx.route('https://lh3.googleusercontent.com/**', lambda r: r.fulfill(body=__import__('base64').b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='), content_type='image/png'))
    ev("window.__fakeGoogle = {email: 'edu.two@example.com', name: '가상 두부서', photo: 'https://lh3.googleusercontent.com/a/fake-photo'}")
    page.click('#login-google')
    page.wait_for_selector('#login-wait:not([hidden])')
    page.wait_for_function("() => !!__fake.get('member/main/ask/edu.two@example.com')")
    aq = get('member/main/ask/edu.two@example.com')
    ok('승인 전: 기다리는 화면에 이름 · 이메일이 보이고, 요청이 하나 남는다(이름 · 시각만) · 계정은 늘 고르게 한다', '가상 두부서' in page.inner_text('#login-wait') and 'edu.two@example.com' in page.inner_text('#login-wait') and sorted(aq.keys()) == ['at', 'name'] and aq['name'] == '가상 두부서' and ev('window.__fakePopup.prompt') == 'select_account' and page.is_hidden('#login-google') and page.is_hidden('#login-old'), aq)
    ok('승인 전에는 교적 자료가 하나도 내려오지 않는다', not [x for x in ev("[...__fake.served]") if x.startswith('member/main') and '/staff/' not in x and '/ask/' not in x] and page.is_hidden('#app'), ev("[...__fake.served]"))
    tries = ev('''async () => { const f = FireStore.f, out = {}, t = async (k, fn) => { try { await fn(); out[k] = 'ok'; } catch (e) { out[k] = e.code; } };
        await t('사람', () => f.getDocs(f.query(FireStore.col('people'), f.where('dept', '==', '초등부'))));
        await t('고르는 목록', () => f.getDoc(f.doc(FireStore.db, 'member', 'main')));
        await t('스스로 승인', () => f.setDoc(FireStore.ref('staff', 'edu.two@example.com'), {all: true, admin: true}));
        await t('남의 이름으로 요청', () => f.setDoc(FireStore.ref('ask', 'other@example.com'), {name: 'x', at: 'y'}));
        await t('요청 목록', () => f.getDocs(FireStore.col('ask')));
        await t('승인 명단', () => f.getDocs(FireStore.col('staff')));
        return out; }''')
    ok('승인 전에 직접 달라고 하거나 스스로 승인해도 서버가 거절한다', set(tries.values()) == {'permission-denied'}, tries)
    ev("() => { __fake.remoteSet('member/main/staff/edu.two@example.com', {name: '가상 두부서', all: false, depts: ['중고등부', '초등부'], admin: false, by: '시험', at: '2026-12-18T00:00:00.000Z'}); __fake.remoteDel('member/main/ask/edu.two@example.com'); }")
    page.wait_for_selector('#app:not([hidden])')
    page.wait_for_function("() => DB.people.length > 0")
    served = ev("[...__fake.served]")
    sp = [get(x)['dept'] for x in served if x.startswith(P) and get(x)]
    ok('관리자가 승인하면 기다리던 화면이 저절로 넘어가고, 맡은 두 부서 사람만 내려온다', sorted(set(sp)) == ['중고등부', '초등부'] and page.inner_text('#who') == '중고등부 · 초등부' and not [x for x in served if x.startswith(V)] and sorted(ev("__fake.asked.slice(-6)")) == ['houses:중고등부', 'houses:초등부', 'people:중고등부', 'people:초등부', 'photos:중고등부', 'photos:초등부'], (sorted(set(sp)), page.inner_text('#who'), ev("__fake.asked.slice(-6)")))
    page.wait_for_function("() => { const i = document.querySelector('#me img.me-av'); return i && i.complete && i.naturalWidth > 0; }")
    ok('구글로 들어오면 오른쪽 위에 프로필(구글 사진 · 이름), 로그아웃은 그 안에(2026-12-25 교역자)', page.is_visible('#me') and page.is_hidden('#logout') and ev("document.querySelector('#me-pop').contains(document.querySelector('#logout'))") and page.inner_text('#me') == '가상 두부서' and 'googleusercontent' in page.get_attribute('#me img.me-av', 'src') and page.is_hidden('#me-pop'))
    page.click('#me')
    pop = page.inner_text('#me-pop')
    ok('프로필을 누르면 이름 · 이메일 · 볼 수 있는 범위가 보인다', page.is_visible('#me-pop') and page.is_visible('#logout') and 'edu.two@example.com' in pop and '중고등부 · 초등부' in pop and '구글 계정으로 로그인했습니다' in pop and page.get_attribute('#me', 'aria-expanded') == 'true', pop)
    page.click('#top-info')
    ok('다른 곳을 누르면 닫힌다', page.is_hidden('#me-pop'))
    page.click('#me')
    page.keyboard.press('Escape')
    ok('Esc로도 닫힌다', page.is_hidden('#me-pop') and page.get_attribute('#me', 'aria-expanded') == 'false')
    for wd in (390, 320):
        page.set_viewport_size({'width': wd, 'height': 800})
        page.wait_for_timeout(80)
        ok(f'휴대폰 너비({wd})에서도 위쪽 줄이 넘치지 않는다(로그아웃은 프로필 안에 · 범위 꼬리표 대신 프로필 사진만)', ev("(t => t.scrollWidth <= t.clientWidth)(document.querySelector('.top'))") and page.is_hidden('#logout') and page.is_hidden('#who') and page.is_visible('#me .me-av') and page.is_hidden('#me .me-nm'))
    page.set_viewport_size({'width': 1440, 'height': 900})
    page.wait_for_timeout(80)
    ok('두 부서를 맡으면 목록 위에 그 두 부서 단추가 있고, 설정 · 자료 메뉴는 없다', page.locator('#f-sub button').all_inner_texts() == ['전체', '중고등부', '초등부'] and not page.is_visible('.tab[data-view="set"]') and not page.is_visible('.tab[data-view="set"]') and page.is_hidden('#side'), page.locator('#f-sub button').all_inner_texts())
    page.click('#f-sub button[data-d="초등부"]')
    ok('부서 단추로 한 부서만 본다', '부서중등' not in page.inner_text('#list-body') and '초등새친구' in page.inner_text('#list-body'), page.inner_text('#list-body')[:200])
    page.click('#f-sub button[data-d=""]')
    new_card()
    ok('새 카드의 부서는 맡은 두 부서 가운데서 고른다(첫 부서가 기본)', page.input_value('#k-units select') == '중고등부' and page.is_enabled('#k-units select') and page.locator('#k-units select option').all_inner_texts() == ['', '중고등부', '초등부'], page.locator('#k-units select option').all_inner_texts())
    page.click('[data-act="cancel"]')
    if page.is_visible('#modal'):
        modal('버리기')
    ev("id => { const p = IDX.person.get(id); return openHouse(p.hid, p.id); }", pid_of('초등새친구'))
    page.wait_for_selector('.card.ro')
    page.click('[data-act="edit"]')
    setv(own('hobby'), '구글로 고침')
    page.keyboard.press('Control+s')
    ok('저장하면 누가 · 언제 저장했는지 함께 남는다', toast('저장했습니다.') and (lambda d: d['hobby'] == '구글로 고침' and d['upBy'] == '가상 두부서' and d['upAt'][:4] == '2026')(get(P + pid_of('초등새친구'))))
    page.wait_for_function("() => document.querySelector('#pane-card').textContent.includes('마지막 저장 가상 두부서')")
    ok('카드 보기에 "마지막 저장 ○○ 날짜"가 보인다', '마지막 저장 가상 두부서 20' in page.inner_text('#pane-card'))
    cho_id = pid_of('초등새친구')
    page.click('[data-act="edit"]')
    setv(own('hobby'), '저장하지 않은 글')   # 고치는 중에 범위가 줄어든다(14차 발견 341)
    ev("() => __fake.remoteSet('member/main/staff/edu.two@example.com', {name: '가상 두부서', all: false, depts: ['중고등부'], admin: false})")
    page.wait_for_function("() => document.querySelector('#who').textContent === '중고등부' && DB.people.length > 0 && DB.people.every(p => p.dept === '중고등부')")
    ok('관리자가 범위를 줄이면 저절로 다시 불러와 그 부서만 보인다', page.locator('#f-sub button').count() == 0)
    ok('발견 341: 고치는 중에 범위가 줄어도 기다리지 않고 곧바로 다시 불러온다 — 빠진 부서의 카드 · 인쇄 원고가 남지 않고, 고치던 글은 저장하지 않았다고 알린다',
       toast('고치던 내용은 저장하지 않았습니다') and ev("!S.editing && !DB.people.some(p => p.name === '초등새친구') && !document.querySelector('#print').innerHTML.includes('초등새친구')") and get(P + cho_id)['hobby'] == '구글로 고침')
    ev("() => __fake.remoteDel('member/main/staff/edu.two@example.com')")
    page.wait_for_selector('#login:not([hidden])')
    ok('관리자가 승인을 지우면 열어 둔 화면도 로그아웃되고 자료가 사라진다(프로필도)', '승인이 지워져' in page.inner_text('#login-msg') and page.inner_html('#main') == '' and ev('DB.people.length === 0 && !__fakeAuthState.user') and page.is_hidden('#me') and ev("document.querySelector('#me').innerHTML") == '')
    ev("window.__fakeGoogle = {email: 'edu.two@example.com', name: '가상 두부서'}")
    page.click('#login-google')
    page.wait_for_selector('#login-wait:not([hidden])')
    ok('지워진 뒤 다시 들어오면 다시 기다리는 화면(자료 없음)', ev('DB.people.length') == 0 and page.is_hidden('#app'))
    page.click('#login-other')
    page.wait_for_selector('#login-google:not([disabled])')
    ok('"다른 계정으로 로그인"', not ev('__fakeAuthState.user') and page.is_visible('#login-google'))

    ev("() => { __fake.remoteSet('member/main/staff/boss@example.com', {name: '가상 관리자', all: true, admin: true}); __fake.remoteDel('member/main/ask/edu.two@example.com'); }")
    ev("window.__fakeGoogle = {email: 'boss@example.com', name: '가상 관리자'}")
    page.click('#login-google')
    page.wait_for_selector('#app:not([hidden])')
    (page.click('#more'), page.click('.tab[data-view="set"]'))
    page.wait_for_selector('#p-staff .srow')
    st = page.inner_text('#p-staff')
    ok('사진이 없는 구글 계정은 이름 첫 글자로 보인다 · 범위는 "전체(장년부까지) · 관리자"', page.inner_text('#me .me-av') == '가' and page.locator('#me img').count() == 0 and ev("document.querySelector('#me-pop').textContent.includes('전체(장년부까지) · 관리자')"))
    ok('구글 관리자: 설정에서 승인 명단을 보고, 내 줄에는 바꾸기 · 지우기가 없다 · 관리자가 한 분뿐이면 알린다', page.inner_text('#who') == '전체' and 'boss@example.com' in st and '한 분뿐' in st and page.locator('#p-staff [data-act="u-del"]').count() == 0 and page.locator('#p-staff [data-act="u-close"]').is_enabled(), st[:300])
    ev("() => __fake.remoteSet('member/main/ask/new.f@example.com', {name: '새 가상 전도사', at: '2026-12-18T01:00:00.000Z'})")
    page.wait_for_selector('#p-staff .srow.ask')
    ok('누가 승인을 요청하면 바로 보이고 설정 탭에 점이 찍힌다', '새 가상 전도사' in page.inner_text('#p-staff') and ev("document.querySelector('.tab[data-view=\"set\"]').classList.contains('dot')"))
    page.check('#p-staff .scope[data-key="new.f@example.com"] input[value="청년부"]')
    page.click('#p-staff [data-act="u-ok"]')
    page.wait_for_function("() => !__fake.get('member/main/ask/new.f@example.com')")
    sd = get('member/main/staff/new.f@example.com')
    ok('승인하면 서버의 승인 명단에 한 줄이 생기고 요청은 지워진다', bool(sd) and sd['depts'] == ['청년부'] and sd['all'] is False and sd['admin'] is False and sd['by'] == '가상 관리자' and sd['name'] == '새 가상 전도사', sd)
    page.click('#p-staff [data-act="u-close"]')
    modal('공용 계정 닫기')
    page.wait_for_function("() => !!__fake.get('member/main/staff/_off')")
    page.wait_for_function("() => document.querySelector('#p-staff').textContent.includes('닫혔습니다')")
    ok('공용 계정 닫기는 서버에 표시를 남기고, 명단에는 사람으로 나오지 않는다', '_off' not in page.inner_text('#p-staff'))
    ev("() => { document.querySelector('#logout').click(); }")
    page.wait_for_selector('#login:not([hidden])')
    login('bible')
    page.wait_for_function("() => document.querySelector('#login-msg').textContent.includes('공용 계정이 닫혔으면')")
    ok('닫은 뒤에는 공용 계정(bible)으로 들어와도 자료를 받지 못한다', page.is_hidden('#app') and not ev('__fakeAuthState.user'))
    ev("() => { __fake.remoteDel('member/main/staff/_off'); __fake.remoteDel('member/main/staff/boss@example.com'); __fake.remoteDel('member/main/staff/new.f@example.com'); window.__fakeGoogle = null; }")   # 아래 시험은 공용 계정으로 계속한다
    login('bible', keep=True)
    page.wait_for_selector('#app:not([hidden])')
    ev("() => __fake.remoteSet('member/main/staff/_off', {by: '가상 관리자', at: '2026-12-18T02:00:00.000Z'})")   # 다른 창에서 관리자가 공용 계정을 닫는다(14차 발견 342)
    page.wait_for_selector('#login:not([hidden])')
    ok('발견 342: 공용 계정을 닫으면 이미 열어 둔 공용 계정 창도 곧바로 자료 · 인쇄 원고를 비우고 로그아웃한다', '공용 계정이 닫혀' in page.inner_text('#login-msg') and ev("DB.people.length === 0 && document.querySelector('#print').innerHTML === '' && document.querySelector('#main').innerHTML === ''"))
    ev("() => __fake.remoteDel('member/main/staff/_off')"); ev('__fake.served.clear()')
    login('edu'); page.wait_for_selector('#app:not([hidden])')
    r = [page.inner_text('#who'), ev("[ME.all, ME.admin, ME.depts.join()]"), ev("[...new Set(DB.people.map(p => p.dept))].sort().join()"), ev("[...__fake.served].filter(x => x.includes('/visits/')).length"), page.is_visible('.tab[data-view="set"]'), page.locator('#seg-mode').count(), page.is_hidden('#side')]
    ok('교육부 공용 계정 edu: 교육부 네 부서만 보고, 장년 · 심방 · 설정은 없다', r[0] == '교육부' and r[1] == [False, False, '영유치부,초등부,중고등부,청년부'] and '장년부' not in r[2] and '초등부' in r[2] and r[3:] == [0, False, 0, True], r)
    ev("() => __fake.remoteSet('member/main/staff/_offedu', {by: '가상 관리자', at: '2026-12-31T02:00:00.000Z'})"); page.wait_for_selector('#login:not([hidden])'); r = [page.inner_text('#login-msg')]
    login('edu'); page.wait_for_function("() => document.querySelector('#login-msg').textContent.includes('공용 계정이 닫혔으면')"); r += [page.is_hidden('#app')]
    login('bible'); page.wait_for_selector('#app:not([hidden])'); ev("go('set')"); page.wait_for_selector('[data-act="u-edu"]'); r += [page.inner_text('[data-act="u-edu"]')]; page.click('[data-act="u-edu"]'); page.wait_for_function("() => !__fake.get('member/main/staff/_offedu')"); r += [page.inner_text('[data-act="u-edu"]')]
    r2 = ev("""async P => { const Y = YEAR() + 1, h = newHouse(), id = uid(); DB.houses.push(h); DB.people.push(Object.assign(P0(), { id, hid: h.id, name: '사진올라', rel: '세대주', sex: '남', birth: (Y - 7) + '-03-03', dept: '영유치부', status: '재적', photo: '1', uy: String(Y - 1) })); reindex(); await commit(); __fake.remoteSet(P + 'photos/' + id, { data: 'x', dept: '영유치부', at: '' }); await new Promise(z => setTimeout(z, 200));
      await Store.yearPut(Y, [id], new Map(), []); const x = [__fake.get(P + 'people/' + id).dept, __fake.get(P + 'photos/' + id).dept]; await new Promise(z => setTimeout(z, 200)); DB.people = DB.people.filter(p => p.id !== id); DB.houses = DB.houses.filter(q => q.id !== h.id); reindex(); await commit(); return x; }""", 'member/main/')
    ok('새해에 윗부서로 올라간 아이의 사진도 새 부서의 것이 된다(968)', r2 == ['초등부', '초등부'], r2)
    ok('관리자가 교육부 계정만 따로 닫고(열어 둔 화면도 나간다) 다시 연다. bible은 그대로', '닫혀' in r[0] and r[1:] == [True, '다시 열기', '교육부 계정 닫기'], r)
    ev("() => { document.querySelector('#logout').click(); }"); page.wait_for_selector('#login:not([hidden])')
    ev("() => __fake.remoteDel('member/main/staff/_off')")
    login('bible', keep=True)
    page.wait_for_selector('#app:not([hidden])')
    ok('"이 컴퓨터에서 로그인 유지"를 고르면 창을 닫아도 남는다', ev("!!localStorage.getItem('fake-auth')"))
    ok('공용 계정(bible)에는 프로필이 없다(구글로 들어온 분만)', page.is_hidden('#me') and page.is_visible('#who'))
    ok('전체 계정은 부서 계정이 고친 것까지 모두 본다', top_all() == '재적 663명 · 658가정' and ev("DB.people.find(p => p.name === '부서초등').phone") == '010-0000-1212' and ev("(IDX.vis.get('%s') || []).length" % fam_hid) == 1 and ev('DB.shadows.length') == 0, page.inner_text('#top-info'))
    ev("id => openHouse(id)", fam_hid)
    page.wait_for_selector('.card.ro')
    ok('전체 계정의 카드에는 가족의 모든 칸과 심방카드가 있다', ev("[...document.querySelectorAll('.fam tbody tr[data-mid]')].map(tr => tr.querySelectorAll('input')[3].value).join()") == '1982-02-02,2012-05-05,2016-03-03' and '부서 가정 심방' in ev("[...document.querySelectorAll('.vis textarea')].map(t => t.value).join()") and (photo_state() or {}).get('w') == 360)
    menu('이 가정 모두 지우기')
    modal('가정 지우기')
    ok('가정을 지우면 사람 · 심방 · 사진 문서가 함께 지워진다', toast('지웠습니다') and not get(H + fam_hid) and not get(V + fam_hid) and not get(P + ids['부서아빠']) and not get(PH + ids['부서아빠']) and not get(PH + ids['부서초등']))
    go_data()
    page.set_input_files('#d-restore', str(TMP / 'server-backup.json'))
    page.wait_for_selector('#rs-go')
    ok('백업 미리 보기에 사진 수', '사진 2장' in page.inner_text('#pv-restore'), page.inner_text('#pv-restore')[:120])
    page.click('#rs-go')
    modal('그냥 바꾸기')
    ok('백업으로 되돌리면 서버의 사람 · 심방 · 사진이 백업 때로 돌아간다', toast('백업 내용으로 바꿨습니다') and len(paths(P)) == len(sb['db']['people']) and get(P + ids['부서초등'])['phone'] == '' and get(V + fam_hid)['items'][0]['text'] == '부서 가정 심방' and sorted(x for x in paths(PH) if '/dir~' not in x and '/rep~req' not in x) == sorted(PH + ids[n] for n in ('부서아빠', '부서초등')) and not get(P + nid), (len(paths(P)), paths(PH)))
    section('월간 계획: 구글 캘린더 연결 (장년부 화면에는 장년부 캘린더, 교육부 화면과 교육부서 계정에는 교육부 캘린더만)')
    import re
    import urllib.parse
    CAL, LONG = 'https://script.google.com/macros/s/TEST_id-123/exec', '아주 긴 제목의 일정 — 교육부서 연합 겨울 성경학교 준비 모임과 교사 기도회를 함께 갖습니다'
    CALE = 'https://script.google.com/macros/s/TEST_edu-456/exec'   # 교육부 캘린더만 내주는 새 웹 앱(지어낸 주소)
    cal_mode, cal_calls, edu_mode, edu_calls = ['ok'], [], ['ok'], []

    def cal_route(route):   # 구글의 웹 앱 흉내: 물어 온 달의 15일에 일정 여덟 건, 사흘짜리 일정, 휴일, 못 쓸 것 둘
        q = dict(urllib.parse.parse_qsl(urllib.parse.urlsplit(route.request.url).query))
        send = lambda body, ct='application/json': route.fulfill(status=200, content_type=ct, headers={'access-control-allow-origin': '*'}, body=body)
        js = lambda o: send(json.dumps(o, ensure_ascii=False))
        if 'TEST_edu-456' in route.request.url:   # 새 코드의 웹 앱: CALENDARS = [], EDU_CALENDARS = ['가상 교육부 캘린더']
            edu_calls.append(q)
            d = datetime.date.fromisoformat(q['from'])
            while d.day != 1:
                d += datetime.timedelta(days=1)
            day = lambda n: (d + datetime.timedelta(days=n - 1)).isoformat()
            if edu_mode[0] == 'bad':
                return send('{"ok":false,"error":"x"}')
            if edu_mode[0] == 'old':     # 예전 코드처럼: cal=edu를 모르고 장년부 일정을 표시 없이 내준다
                return js({'ok': True, 'events': [{'d': day(15), 'e': day(15), 't': '09:00', 'title': '장년부 일정이 새어 나옴', 'c': '교회'}], 'missing': []})
            if q.get('cal') != 'edu' or edu_mode[0] == 'none':
                return js({'ok': False, 'error': 'none', 'cal': 'edu' if q.get('cal') == 'edu' else 'main'})
            if edu_mode[0] == 'missing':
                return js({'ok': True, 'cal': 'edu', 'events': [], 'missing': ['가상 교육부 캘린더']})
            if edu_mode[0] == 'empty':
                return js({'ok': True, 'cal': 'edu', 'events': [], 'missing': []})
            return js({'ok': True, 'cal': 'edu', 'missing': [], 'events': [
                {'d': day(15), 'e': day(15), 't': '10:00', 'title': '교육부 교사 모임', 'c': '가상 교육부 캘린더'}, {'d': day(15), 'e': day(15), 't': '', 'title': '교육부 종일 일정', 'c': '가상 교육부 캘린더'},
                {'d': day(8), 'e': day(10), 't': '', 'title': '교육부 사흘 수련회', 'c': '가상 교육부 캘린더'}]})
        cal_calls.append(q)
        if cal_mode[0] == 'html':
            return send('<html><body>로그인이 필요합니다</body></html>', 'text/html')
        if cal_mode[0] == 'bad':
            return send('{"ok":false,"error":"x"}')
        if cal_mode[0] == 'missing':
            return send(json.dumps({'ok': True, 'events': [], 'missing': ['없는 캘린더']}, ensure_ascii=False))
        if cal_mode[0] == 'dup':      # 같은 이름의 캘린더가 둘이라 웹 앱이 읽기를 멈춘 답(9차 발견 176)
            return send(json.dumps({'ok': False, 'error': 'dup', 'dup': ['가상 겹친 캘린더'], 'cal': 'main'}, ensure_ascii=False))
        if cal_mode[0] == 'broken':   # 일정이 모두 깨진 답(날짜 없음 — 9차 발견 177)
            return send(json.dumps({'ok': True, 'events': [{'title': '날짜 없는 것'}, {'d': '날짜아님', 'title': '둘'}], 'missing': []}, ensure_ascii=False))
        d = datetime.date.fromisoformat(q['from'])
        while d.day != 1:
            d += datetime.timedelta(days=1)
        day = lambda n: (d + datetime.timedelta(days=n - 1)).isoformat()
        evs = [{'d': day(15), 'e': day(15), 't': '%02d:00' % h, 'title': '모임 %d시' % h, 'c': '교회'} for h in (16, 7, 14, 9, 11)]
        evs += [{'d': day(15), 'e': day(15), 't': '19:30', 'title': LONG, 'c': '교회'}, {'d': day(15), 'e': day(15), 't': '', 'title': '종일 <b>굵게</b>', 'c': '교회'}, {'d': day(15), 'e': day(15), 't': '', 'title': '종일 둘', 'c': '교회'},
                {'d': day(20), 'e': day(22), 't': '', 'title': '사흘 수련회', 'c': '교회'}, {'d': day(25), 'e': day(25), 't': '', 'title': '쉬는 날', 'c': '대한민국의 휴일'},
                {'d': '날짜아님', 't': '', 'title': '버려질 것'}, {'d': day(27), 'e': day(27), 't': '25시', 'title': '시각이 이상한 것'}]
        send(json.dumps({'ok': True, 'events': evs, 'missing': []}, ensure_ascii=False))
    ctx.route('https://script.google.com/**', cal_route)
    META = 'member/main'
    page.click('.tab[data-view="card"]')
    page.click('#side [data-side="a"]')
    page.wait_for_selector('.empty-card')
    ok('연결하기 전에는 달력이 없고, 전체 계정에게 아직 연결되지 않았다는 것과 어디서 연결하는지 알려 준다', not page.query_selector('#mcal') and '아직 연결되지 않았습니다' in page.inner_text('.home-calhint') and '설정 → 월간 계획' in page.inner_text('.home-calhint'))
    (page.click('#more'), page.click('.tab[data-view="set"]'))
    page.evaluate("document.querySelector('#p-cal .how').open = true")   # 연결하는 일은 접혀 있다
    page.fill('#cal-url', 'https://example.com/macros/s/abc/exec')
    page.evaluate("document.querySelector('#p-cal .how').open = true")   # 연결하는 일은 접혀 있다
    page.click('[data-act="d-cal-save"]')
    ok('웹 앱 주소가 아닌 것은 받지 않는다(어디에도 물어보지 않는다)', '웹 앱 주소가 아닙니다' in page.inner_text('#pv-cal') and not cal_calls and not (get(META) or {}).get('cal'))
    page.evaluate("document.querySelector('#p-cal .how').open = true")   # 연결하는 일은 접혀 있다
    page.fill('#cal-url', CAL)
    cal_mode[0] = 'html'
    page.evaluate("document.querySelector('#p-cal .how').open = true")   # 연결하는 일은 접혀 있다
    page.click('[data-act="d-cal-save"]')
    page.wait_for_function("() => /읽지 못했습니다/.test(document.querySelector('#pv-cal').textContent)")
    cal_mode[0] = 'missing'
    page.evaluate("document.querySelector('#p-cal .how').open = true")   # 연결하는 일은 접혀 있다
    page.click('[data-act="d-cal-save"]')
    page.wait_for_function("() => /찾지 못했습니다/.test(document.querySelector('#pv-cal').textContent)")
    ok('일정이 읽히지 않거나 캘린더 이름이 틀리면 까닭을 알려 주고 저장하지 않는다', '없는 캘린더' in page.inner_text('#pv-cal') and not (get(META) or {}).get('cal') and page.inner_text('#cal-state') == '연결 안 됨')
    cal_mode[0] = 'dup'
    page.evaluate("document.querySelector('#p-cal .how').open = true")
    page.click('[data-act="d-cal-save"]')
    page.wait_for_function("() => /둘 이상/.test(document.querySelector('#pv-cal').textContent)")
    t_dup = page.inner_text('#pv-cal')
    cal_mode[0] = 'broken'
    page.evaluate("document.querySelector('#p-cal .how').open = true")
    page.click('[data-act="d-cal-save"]')
    page.wait_for_function("() => /날짜를 알 수 없습니다/.test(document.querySelector('#pv-cal').textContent)")
    ok('9차 발견 176 · 177: 같은 이름의 캘린더가 둘이라 웹 앱이 멈췄거나 받은 일정이 모두 깨져 있으면 까닭을 알려 주고 저장하지 않는다', '가상 겹친 캘린더' in t_dup and '이름을 서로 다르게' in t_dup and not (get(META) or {}).get('cal') and page.inner_text('#cal-state') == '연결 안 됨', t_dup)
    cal_mode[0] = 'ok'
    page.evaluate("document.querySelector('#p-cal .how').open = true")   # 연결하는 일은 접혀 있다
    page.click('[data-act="d-cal-save"]')
    ok('일정이 읽히면 주소를 서버의 설정에 저장한다', toast('월간 계획을 연결했습니다') and get(META)['cal'] == CAL and page.inner_text('#cal-state') == '연결됨' and '일정 11건' in page.inner_text('#pv-cal'), page.inner_text('#pv-cal'))
    ok('10차 발견 228: 연결할 때도 넣지 못한 일정(날짜 없음)과 시각 없이 적은 일정이 몇 건인지 알린다', '날짜를 알 수 없어 넣지 못한 일정이 1건' in page.inner_text('#pv-cal') and '시각 없이 적은 일정이 1건' in page.inner_text('#pv-cal'), page.inner_text('#pv-cal'))
    ok('구글에는 날짜 두 개만 보낸다(교인 자료는 보내지 않는다)', all(sorted(q) == ['from', 'to'] and all(re.fullmatch(r'\d{4}-\d{2}-\d{2}', v) for v in q.values()) for q in cal_calls) and len(cal_calls) >= 3, cal_calls[-1:])
    page.click('.tab[data-view="card"]')
    page.wait_for_selector('#mcal .mcal-t')
    d15 = ev("iso(new Date(new Date().getFullYear(), new Date().getMonth(), 15))")
    look = """d => { const t = document.querySelector('#mcal .mcal-t'), td = t.querySelector(`td[data-d="${d}"]`), es = [...td.querySelectorAll('.ev')], long = es.find(e => e.textContent.includes('아주 긴')), has = s => [...t.querySelectorAll('td')].filter(x => x.textContent.includes(s));
        return { texts: es.map(e => e.textContent.trim()), clipped: td.scrollHeight > td.clientHeight + 1 || es.some(e => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().height < 10), lines: Math.round(long.getBoundingClientRect().height / 16.8), tags: td.querySelectorAll('.ev b').length,
          tdw: td.getBoundingClientRect().width - t.querySelector('thead th').getBoundingClientRect().width, days3: has('사흘 수련회').map(x => x.dataset.d.slice(8)).join(), hol: has('쉬는 날').map(x => x.className + '/' + x.querySelector('.ev').className).join(), junk: has('버려질 것').length, odd: has('시각이 이상한 것').map(x => x.querySelector('.ev').className).join() }; }"""
    got = ev(look, d15)
    ok('하루에 여덟 건이어도 모두 보인다: 종일 일정 먼저, 그다음 시각 순서', got['texts'] == ['종일 <b>굵게</b>', '종일 둘', '07:00 모임 7시', '09:00 모임 9시', '11:00 모임 11시', '14:00 모임 14시', '16:00 모임 16시', '19:30 ' + LONG] and not got['clipped'], got)
    ok('긴 제목은 자르지 않고 줄을 바꾼다(칸의 너비는 그대로), 제목은 글자로만 넣는다', got['lines'] >= 3 and abs(got['tdw']) < 1.5 and got['tags'] == 6, got)
    ok('여러 날 일정은 날마다, 휴일 캘린더는 붉게, 못 쓸 것은 버린다', got['days3'] == '20,21,22' and 'sun' in got['hol'] and 'hol' in got['hol'] and got['junk'] == 0 and got['odd'] == 'ev all', got)
    # 9차 발견 176 · 177: 처음 화면의 달력 — 깨진 줄이 섞여 있으면 수를 알리고, 웹 앱이 멈췄거나 모두 깨졌으면 빈 달이 아니라 까닭을 보여 준다
    part = '보여 주지 못한 일정이 1건' in page.inner_text('#mcal')
    cal_mode[0] = 'dup'
    page.click('#mcal [data-cal="r"]')
    page.wait_for_selector('#mcal .mcal-err[data-kind="dup"]')
    e_dup = page.inner_text('#mcal .mcal-err')
    cal_mode[0] = 'broken'
    page.click('#mcal [data-cal="r"]')
    page.wait_for_selector('#mcal .mcal-err[data-kind="data"]')
    e_brk = page.inner_text('#mcal .mcal-err')
    empty_shown = page.locator('#mcal .mcal-empty').count()
    # 10차 발견 226: 다시 읽기에 실패한 뒤 다른 쪽을 보고 돌아와도, 전에 읽어 둔 일정이 방금 읽은 것처럼 보이지 않는다(다시 읽거나 오류를 그대로 보인다)
    page.click('#side [data-side="e"]')
    page.wait_for_function("() => (document.querySelector('#mcal') || { dataset: {} }).dataset.side === 'e'")
    page.click('#side [data-side="a"]')
    page.wait_for_function("() => { const m = document.querySelector('#mcal'); return !!m && m.dataset.side === 'a' && !document.querySelector('#home-cal.busy') && (!!m.querySelector('.mcal-err') || !!m.querySelector('.mcal-t')); }")
    ok('10차 발견 226: 다시 읽기에 실패한 달은 다른 쪽을 보고 돌아와도 옛 일정을 보여 주지 않는다 — 오류가 그대로 보인다', page.locator('#mcal .mcal-err').count() == 1 and '모임 9시' not in page.inner_text('#mcal'), page.inner_text('#mcal')[:160])
    cal_mode[0] = 'ok'
    page.click('#mcal [data-cal="r"]')
    page.wait_for_selector('#mcal .mcal-t')
    ok('9차 발견 176 · 177: 달력에 날짜를 알 수 없는 줄이 섞여 있으면 몇 건인지 알리고, 같은 이름의 캘린더가 둘이거나 일정이 모두 깨졌으면 "일정이 없습니다"가 아니라 까닭을 보여 준다(다시 읽으면 돌아온다)',
       part and '가상 겹친 캘린더' in e_dup and '둘 이상' in e_dup and '날짜를 알 수 없어' in e_brk and empty_shown == 0 and '모임 9시' in page.inner_text('#mcal'), (part, e_dup, e_brk))
    # ── 교육부 캘린더: 교육부 화면과 교육부서 계정에는 이것만 ──
    SEE = "() => { const m = document.querySelector('#mcal'); return { side: m.dataset.side, off: m.classList.contains('mcal-off'), grid: !!m.querySelector('.mcal-t'), err: (m.querySelector('.mcal-err') || {dataset: {}}).dataset.kind || '', empty: !!m.querySelector('.mcal-empty'), title: m.querySelector('h2').textContent, hint: (m.querySelector('.hint') || {textContent: ''}).textContent, text: m.innerText, evs: [...new Set([...m.querySelectorAll('.ev')].map(e => e.textContent.trim()))] }; }"
    side_is = lambda sd, grid=True: page.wait_for_function("([sd, grid]) => { const m = document.querySelector('#mcal'); return !!m && m.dataset.side === sd && (!grid || !!m.querySelector('.mcal-t')) && !document.querySelector('#home-cal.busy'); }", arg=[sd, grid])
    opn = "document.querySelector('#p-cal .how').open = true"
    no_edu = lambda v: not any(x in v['text'] for x in ('교육부 교사 모임', '교육부 사흘 수련회', '교육부 종일 일정'))   # 장년부 화면에 교육부 캘린더의 일정이 없다
    page.click('#side [data-side="e"]')
    side_is('e', False)
    off = ev(SEE)
    ok('미연결: 장년부만 연결돼 있으면 교육부 화면에는 "아직 연결되지 않았습니다"만 보인다 — 장년부 일정을 대신 보여 주지 않고, 구글에 묻지도 않는다', off['off'] and not off['grid'] and '교육부 월간 계획은 아직 연결되지 않았습니다' in off['text'] and '설정 → 월간 계획' in off['text'] and '모임' not in off['text'] and not edu_calls and all('cal' not in q for q in cal_calls), off['text'])
    (page.click('#more'), page.click('.tab[data-view="set"]'))
    ok('설정: 장년부 · 교육부를 따로 보여 준다(장년부는 연결됨, 교육부는 연결 안 됨)', page.inner_text('#cal-state') == '연결됨' and page.inner_text('#cal-state-e') == '연결 안 됨' and page.input_value('#cal-url') == CAL and page.input_value('#cal-url-e') == '')
    page.evaluate(opn)
    page.fill('#cal-url-e', CAL)   # 전에 장년부로 연결해 둔 예전 웹 앱의 주소를 교육부 칸에
    page.click('[data-act="d-cal-save"][data-side="e"]')
    page.wait_for_function("() => /교육부 캘린더를 내주지 않습니다/.test(document.querySelector('#pv-cal').textContent)")
    ok('예전 코드의 웹 앱(교육부 것을 물어도 장년부 일정을 내줌)은 교육부 칸에 연결되지 않는다', get(META)['cal'] == CAL and page.inner_text('#cal-state-e') == '연결 안 됨' and cal_calls[-1].get('cal') == 'edu', page.inner_text('#pv-cal'))
    page.evaluate(opn)
    page.fill('#cal-url-e', CALE)
    edu_mode[0] = 'missing'
    page.click('[data-act="d-cal-save"][data-side="e"]')
    page.wait_for_function("() => /찾지 못했습니다/.test(document.querySelector('#pv-cal').textContent)")
    t1 = page.inner_text('#pv-cal')
    edu_mode[0] = 'none'
    page.evaluate(opn)
    page.click('[data-act="d-cal-save"][data-side="e"]')
    page.wait_for_function("() => /내주지 않습니다/.test(document.querySelector('#pv-cal').textContent)")
    ok('권한 오류(그 구글 계정에서 교육부 캘린더가 보이지 않음)와 "교육부 묶음이 비어 있음"을 따로 알리고, 저장하지 않는다', '가상 교육부 캘린더' in t1 and '공유되어 있는지' in t1 and 'EDU_CALENDARS' in page.inner_text('#pv-cal') and get(META)['cal'] == CAL, (t1, page.inner_text('#pv-cal')))
    edu_mode[0] = 'ok'
    page.evaluate(opn)
    page.click('[data-act="d-cal-save"][data-side="e"]')
    ok('교육부 캘린더가 읽히면 저장한다 — 장년부 주소는 그대로 맨 앞에, 교육부 주소는 그 뒤에(예전 화면은 앞의 장년부 주소만 읽는다)', toast('교육부 월간 계획을 연결했습니다') and get(META)['cal'] == CAL + '#edu=' + CALE and ev('calAddr(DB.cal)') == CAL and page.inner_text('#cal-state') == '연결됨' and page.inner_text('#cal-state-e') == '연결됨' and '일정 3건' in page.inner_text('#pv-cal'), get(META)['cal'])
    ok('교육부 것을 물을 때는 날짜 두 개와 "교육부 것"이라는 표시만 보낸다(캘린더 이름 · 교인 자료는 보내지 않는다)', all(sorted(q) == ['cal', 'from', 'to'] and q['cal'] == 'edu' for q in edu_calls) and len(edu_calls) >= 3, edu_calls[-1:])
    page.click('.tab[data-view="card"]')
    side_is('e')
    e1 = ev(SEE)
    ok('교육부 화면에는 교육부 캘린더의 일정만 보인다', e1['evs'] == ['교육부 사흘 수련회', '교육부 종일 일정', '10:00 교육부 교사 모임'] and '교육부 3건' in e1['hint'], (e1['evs'], e1['hint']))
    d3 = ev("() => [...document.querySelectorAll('#mcal td')].filter(td => td.textContent.includes('교육부 사흘 수련회')).map(td => td.dataset.d.slice(8) + ':' + [...td.querySelectorAll('.ev')].find(e => e.textContent.includes('수련회')).className)")
    ok('여러 날 일정은 날마다, 둘째 날부터는 이어지는 표시', d3 == ['08:ev all', '09:ev all cont', '10:ev all cont'], d3)
    page.click('#mcal [data-cal="1"]')
    side_is('e')
    nxt_e = ev(SEE)
    page.click('#side [data-side="a"]')
    side_is('a')
    nxt_a = ev(SEE)
    ok('쪽을 바꿔도 같은 달이다(다음 달로 넘긴 채 장년부로) — 장년부에는 전에 연결한 캘린더가 그대로, 교육부 일정은 없다', nxt_a['title'] == nxt_e['title'] != e1['title'] and '모임 9시' in nxt_a['text'] and no_edu(nxt_a) and '장년부' in nxt_a['hint'] and '교육부 사흘 수련회' in nxt_e['evs'], (nxt_a['title'], nxt_a['evs'][:3]))
    page.click('#mcal [data-cal="0"]')
    side_is('a')
    # 빠른 전환: 읽어 둔 것을 비우고, 구글의 답이 늦게 오게 한 다음 장년부 → 교육부 → 장년부로 잇달아 누른다
    ev("""() => { window.__calDelay = { a: 0, e: 0 }; if (!window.__calFetch0) { window.__calFetch0 = window.fetch; window.fetch = (u, o) => { const s = String(u); if (!s.startsWith('https://script.google.com/')) return window.__calFetch0(u, o); const ms = /[?&]cal=edu/.test(s) ? window.__calDelay.e : window.__calDelay.a; return new Promise(r => setTimeout(r, ms)).then(() => window.__calFetch0(u, o)); }; } }""")
    ev("() => { Cal.reset(); window.__calDelay = { a: 900, e: 300 }; }")
    n_a, n_e = len(cal_calls), len(edu_calls)
    page.click('#side [data-side="e"]')
    page.click('#side [data-side="a"]')
    page.click('#side [data-side="e"]')
    page.click('#side [data-side="a"]')
    mid = ev("() => { const m = document.querySelector('#home-cal .mcal'); return [m.dataset.side, !!m.querySelector('.mcal-t'), m.innerText.includes('교육부 교사 모임')]; }")
    page.wait_for_timeout(600)    # 교육부의 답(0.3초)은 이미 왔다 — 지금 보는 쪽은 장년부
    half = ev("() => { const m = document.querySelector('#home-cal .mcal'); return [m.dataset.side, m.innerText.includes('교육부 교사 모임'), m.innerText.includes('교육부 사흘 수련회')]; }")
    side_is('a')
    fin = ev(SEE)
    ok('빠른 전환(장년부 → 교육부 → 장년부 → 교육부 → 장년부): 먼저 온 교육부의 답을 장년부 화면에 그리지 않는다', mid[0] == 'a' and not mid[2] and half == ['a', False, False] and fin['side'] == 'a' and '모임 9시' in fin['text'] and no_edu(fin), (mid, half, fin['evs'][:3]))
    ok('… 같은 달을 여러 번 묻지 않는다(쪽마다 한 번씩)', len(cal_calls) - n_a == 1 and len(edu_calls) - n_e == 1, (len(cal_calls) - n_a, len(edu_calls) - n_e))
    ev("() => { Cal.reset(); window.__calDelay = { a: 900, e: 200 }; }")
    page.click('#side [data-side="e"]')
    page.click('#side [data-side="a"]')
    page.click('#side [data-side="e"]')
    side_is('e')
    page.wait_for_timeout(1100)   # 늦게 오는 장년부의 답(0.9초)을 기다린다
    late = ev(SEE)
    ok('늦은 응답: 교육부 화면이 그려진 뒤에 도착한 장년부의 답이 교육부 화면을 덮지 않는다', late['side'] == 'e' and late['evs'] == ['교육부 사흘 수련회', '교육부 종일 일정', '10:00 교육부 교사 모임'], late['evs'])
    page.click('#side [data-side="a"]')
    side_is('a')
    ok('… 그 답은 장년부 것으로 읽어 두어, 장년부로 돌아가면 다시 묻지 않고 바로 보인다', '모임 9시' in ev(SEE)['text'] and len(cal_calls) - n_a == 2, len(cal_calls) - n_a)
    ev("() => { window.__calDelay = { a: 0, e: 0 }; }")
    # 부서 계정: 교육부 캘린더만
    ev("() => { document.querySelector('#logout').click(); }")
    page.wait_for_selector('#login:not([hidden])')
    n_a = len(cal_calls)
    login('youth')
    side_is('e')
    dv = ev(SEE)
    ok('교육부서 계정의 처음 화면에는 교육부 캘린더만 보인다(장년부 캘린더에는 묻지도 않는다. "장년부 · 교육부"라는 말도 없다)', dv['evs'] == ['교육부 사흘 수련회', '교육부 종일 일정', '10:00 교육부 교사 모임'] and len(cal_calls) == n_a and '교육부' not in dv['hint'] and '장년부' not in dv['hint'] and page.is_hidden('.tab[data-view="set"]') and page.is_hidden('.tab[data-view="set"]') and page.inner_text('#who') == '초등부', (dv['evs'], dv['hint']))
    seen = {}
    for mode in ('missing', 'bad', 'old', 'empty'):
        edu_mode[0] = mode
        page.click('#mcal [data-cal="r"]')
        page.wait_for_function("k => { const m = document.querySelector('#mcal'); return !document.querySelector('#home-cal.busy') && (k === 'empty' ? !!m.querySelector('.mcal-empty') : (m.querySelector('.mcal-err') || {dataset: {}}).dataset.kind === k); }", arg={'missing': 'perm', 'bad': 'net', 'old': 'old', 'empty': 'empty'}[mode])
        seen[mode] = ev(SEE)
    rows = page.locator('#list-body [data-hid]').count()
    ok('권한 오류 · 읽지 못함 · 예전 연결 · 빈 달을 서로 다르게 알린다', '볼 수 없습니다' in seen['missing']['text'] and '가상 교육부 캘린더' in seen['missing']['text'] and '읽어 오지 못했습니다' in seen['bad']['text'] and '내주지 않습니다' in seen['old']['text']
       and seen['empty']['grid'] and seen['empty']['empty'] and not seen['empty']['evs'] and '이 달에는 캘린더에 적힌 일정이 없습니다' in seen['empty']['text'] and not any(seen[m]['grid'] for m in ('missing', 'bad', 'old')), {m: seen[m]['text'][-80:] for m in seen})
    ok('예전 연결(교육부 것을 물었는데 표시 없는 답)이 내준 장년부 일정은 화면에 그리지 않는다', '새어 나옴' not in seen['old']['text'] and not seen['old']['evs'])
    edu_mode[0] = 'ok'
    page.click('#mcal [data-cal="r"]')
    side_is('e')
    ok('일정을 읽지 못하면 그 자리에만 알리고(교적부는 그대로 쓴다), "다시 읽기"로 되살린다', rows > 0 and ev(SEE)['evs'] == dv['evs'])
    ev("() => { document.querySelector('#logout').click(); }")
    page.wait_for_selector('#login:not([hidden])')
    login('bible')
    page.wait_for_selector('#mcal')
    (page.click('#more'), page.click('.tab[data-view="set"]'))
    ok('연결한 주소는 연결 칸에 남아 있다(장년부 · 교육부 따로)', page.input_value('#cal-url') == CAL and page.input_value('#cal-url-e') == CALE)
    page.click('[data-act="d-cal-off"][data-side="a"]')
    ok('장년부만 끊으면 교육부 연결은 그대로 남는다', toast('장년부 월간 계획 연결을 끊었습니다') and get(META)['cal'] == '#edu=' + CALE and page.inner_text('#cal-state') == '연결 안 됨' and page.inner_text('#cal-state-e') == '연결됨', get(META)['cal'])
    page.click('.tab[data-view="card"]')
    page.click('#side [data-side="a"]')
    side_is('a', False)
    a_off = ev(SEE)
    page.click('#side [data-side="e"]')
    side_is('e')
    ok('… 장년부 화면에는 "장년부 월간 계획은 아직 연결되지 않았습니다", 교육부 화면에는 교육부 달력', a_off['off'] and '장년부 월간 계획은 아직 연결되지 않았습니다' in a_off['text'] and '교육부 교사 모임' not in a_off['text'] and ev(SEE)['evs'] == dv['evs'], a_off['text'])
    page.click('#side [data-side="a"]')
    (page.click('#more'), page.click('.tab[data-view="set"]'))
    page.evaluate(opn)
    page.fill('#cal-url', CALE)   # 교육부만 내주는 웹 앱을 장년부 칸에
    page.click('[data-act="d-cal-save"][data-side="a"]')
    page.wait_for_function("() => /장년부 캘린더를 내주지 않습니다/.test(document.querySelector('#pv-cal').textContent)")
    ok('교육부만 내주는 웹 앱은 장년부 칸에 연결되지 않는다', get(META)['cal'] == '#edu=' + CALE)
    page.evaluate(opn)
    page.fill('#cal-url', CAL)
    page.click('[data-act="d-cal-save"][data-side="a"]')
    ok('장년부를 다시 연결해도 교육부 연결은 그대로', toast('장년부 월간 계획을 연결했습니다') and get(META)['cal'] == CAL + '#edu=' + CALE)
    page.click('[data-act="d-cal-off"][data-side="e"]')
    ok('교육부만 끊으면 장년부 연결은 예전 그대로(주소 하나)', toast('교육부 월간 계획 연결을 끊었습니다') and get(META)['cal'] == CAL and page.inner_text('#cal-state') == '연결됨' and page.inner_text('#cal-state-e') == '연결 안 됨')
    page.click('[data-act="d-cal-off"][data-side="a"]')
    ok('연결 끊기', toast('월간 계획 연결을 끊었습니다') and get(META)['cal'] == '' and page.inner_text('#cal-state') == '연결 안 됨')
    page.click('.tab[data-view="card"]')
    page.wait_for_selector('.empty-card')
    ok('끊으면 처음 화면의 달력이 사라진다', not page.query_selector('#mcal'))
    (page.click('#more'), page.click('.tab[data-view="set"]'))
    page.evaluate("document.querySelector('#p-cal .how').open = true")   # 연결하는 일은 접혀 있다
    page.click('[data-act="d-cal-code"]')
    page.wait_for_selector('#cal-code')
    ok('붙여넣을 코드를 화면에서 바로 볼 수 있다', 'function doGet' in page.input_value('#cal-code') and 'CALENDARS' in page.input_value('#cal-code') and 'EDU_CALENDARS' in page.input_value('#cal-code'))
    import subprocess
    try:   # 웹 앱 코드는 구글에서 도는 것이라 화면에서 돌리지 않고, node로 따로 돌려 본다(tests/bridge_check.js — 지어낸 캘린더)
        gs = json.loads(subprocess.run(['node', str(HERE / 'bridge_check.js')], capture_output=True, text=True, timeout=60).stdout)
    except Exception as e:
        gs = {k: [{'ok': False, 'error': str(e), 'events': [], 'missing': []}, []] for k in ('main', 'edu', 'other', 'none', 'hidden', 'dup', 'byId', 'idGone', 'sameName', 'holId', 'bothRun')}
        gs['idLeak'] = True
        gs['sameLeak'] = True
        gs['bothLeak'] = True
        gs['changed'] = False
    ok('웹 앱 코드(지어낸 캘린더로 돌려 봄): 표시 없이 물으면 장년부 묶음만, cal=edu로 물으면 교육부 묶음만 읽어서 어느 묶음인지 적어 준다',
       gs['main'][0]['ok'] and gs['main'][0].get('cal') == 'main' and [e['title'] for e in gs['main'][0]['events']] == ['장년부 가상 일정'] and gs['main'][1] == ['중앙성서교회']
       and gs['edu'][0]['ok'] and gs['edu'][0].get('cal') == 'edu' and sorted(e['title'] for e in gs['edu'][0]['events']) == ['교육부 가상 모임', '교육부 가상 사흘'] and gs['edu'][1] == ['중앙성서교회 교육부'], (gs['main'], gs['edu']))
    ev3 = [e for e in gs['edu'][0]['events'] if e['title'] == '교육부 가상 사흘']
    ok('… 사흘짜리 종일 일정은 첫날과 마지막 날로 내준다(14일 ~ 16일)', ev3 and [ev3[0]['d'], ev3[0]['e'], ev3[0]['t']] == ['2027-01-14', '2027-01-16', ''], ev3)
    ok('… 캘린더 이름을 밖에서 정할 수 없다(다른 값으로 물으면 아무 캘린더도 읽지 않는다). 교육부 묶음이 비어 있으면 "내주지 않음", 그 계정에서 안 보이면 "찾지 못함"으로 답한다',
       gs['other'][0] == {'ok': False, 'error': 'cal'} and gs['other'][1] == [] and gs['changed'] and gs['none'][0] == {'ok': False, 'error': 'none', 'cal': 'edu'} and gs['none'][1] == []
       and gs['hidden'][0]['ok'] and gs['hidden'][0]['events'] == [] and gs['hidden'][0]['missing'] == ['중앙성서교회 교육부'], (gs['other'], gs['none'], gs['hidden']))
    ok('9차 발견 176 — 웹 앱 코드: 같은 이름의 캘린더가 그 계정에 둘이면 두 곳의 일정을 섞지 않고 멈춘다(error: dup). 이름 대신 캘린더 ID로 적을 수 있고, ID는 답에 넣지 않는다',
       gs.get('dup', [{}])[0] == {'ok': False, 'error': 'dup', 'dup': ['중앙성서교회'], 'cal': 'main'} and gs['byId'][0]['ok'] and [e['title'] + '|' + e['c'] for e in gs['byId'][0]['events']] == ['장년부 가상 일정|가상 ID 캘린더'] and gs['byId'][1] == ['id']
       and gs['idLeak'] is False and gs['idGone'][0]['missing'] == ['1번째 캘린더(ID)'], (gs.get('dup'), gs.get('byId'), gs.get('idGone')))
    ok('10차 발견 223 · 224: 캘린더의 표시 이름이 ID와 같아도 답에 ID가 실리지 않고(순번으로 적는다), 휴일 캘린더인지는 표시(h)로 넘긴다. 한 캘린더를 이름과 ID로 함께 적어도 일정은 한 번만 읽는다',
       gs['sameLeak'] is False and gs['bothLeak'] is False and [e['c'] for e in gs['sameName'][0]['events']] == ['1번째 캘린더(ID)'] and [e.get('h') for e in gs['holId'][0]['events']] == [1] and len(gs['bothRun'][0]['events']) == 1 and gs['bothRun'][0].get('twice') == ['2번째 캘린더(ID)'], (gs.get('sameName'), gs.get('bothRun')))
    ctx.close()

    section('자리를 비우면 잠금(한 시간 · 한 번 눌러 풂) · 이 기기로 풀기 · 기록 · 공용 계정의 승인 제한 — 쓰는 분에게 일을 더 시키지 않는다')
    ctx = new_ctx()
    ctx.route('https://www.gstatic.com/firebasejs/**', lambda r: r.fulfill(path=str(HERE / 'fake' / r.request.url.rsplit('/', 1)[1].split('?')[0]), content_type='text/javascript', headers={'access-control-allow-origin': '*'}))
    sseed = {'member/main/staff/boss@example.com': {'name': '가상 관리자', 'all': True, 'admin': True}, 'member/main/staff/two@example.com': {'name': '가상 둘째', 'all': True, 'admin': True},
             'member/main/staff/edu.y@example.com': {'name': '가상 초등부', 'all': False, 'depts': ['초등부'], 'admin': False},
             'member/main/people/sp1': {'hid': 'sh1', 'ord': 0, 'name': '잠금하나', 'rel': '세대주', 'dept': '장년부', 'status': '재적'},
             'member/main/people/sp2': {'hid': 'sh1', 'ord': 1, 'name': '잠금둘', 'rel': '아들', 'dept': '초등부', 'status': '재적'},
             'member/main/houses/sh1': {'address': '가상시 잠금로 1', 'tel': '', 'housing': '', 'updated': '2026-12-16T08:00:00.000Z', 'depts': ['장년부', '초등부'], 'fam': []}}
    ctx.add_init_script("if (!localStorage.getItem('fake-fs')) localStorage.setItem('fake-fs', %s);" % json.dumps(json.dumps(sseed, ensure_ascii=False)))
    page = ctx.new_page()
    watch(page)
    ev = page.evaluate
    cdp = ctx.new_cdp_session(page)
    cdp.send('WebAuthn.enable', {'enableUI': False})
    vauth = cdp.send('WebAuthn.addVirtualAuthenticator', {'options': {'protocol': 'ctap2', 'transport': 'internal', 'hasResidentKey': True, 'hasUserVerification': True, 'isUserVerified': True, 'automaticPresenceSimulation': True}})
    page.goto(BASE + '/')
    page.wait_for_selector('#login-google:not([disabled])')
    ev("window.__fakeGoogle = {email: 'boss@example.com', name: '가상 관리자'}")
    page.check('#login-keep')
    page.click('#login-google')
    page.wait_for_selector('#app:not([hidden])')
    page.wait_for_function("() => !!__fake.get('member/main/staff/_lock')")
    logs = lambda: ev("__fake.paths('member/main/log/').map(p => __fake.get(p)).sort((a, b) => a.at.localeCompare(b.at)).map(x => x.act + '|' + x.n + '|' + x.who)")
    ok('구글 관리자가 두 분이면 공용 계정은 승인하지 못하게 표시가 남는다(staff/_lock) · 로그인은 기록에 남기지 않는다', ev("__fake.get('member/main/staff/_lock').by") == '가상 관리자' and logs() == [], logs())
    stale = "() => { localStorage.setItem('cbcs-seen', String(Date.now() - 61 * 60000)); LOCK.seen = 0; lockCheck(); }"
    ev("(p => openHouse(p.hid, p.id))(DB.people.find(p => p.name === '잠금하나'))")
    page.wait_for_selector('.card.ro')
    page.click('[data-act="edit"]')
    page.wait_for_selector('.card.edit')
    setv(own('note'), '잠그기 전에 적던 가상 메모')
    ev(stale)
    page.wait_for_selector('#lock:not([hidden])')
    ok('한 시간 동안 쓰지 않으면 고치는 중에도 화면을 가린다 — 화면의 자료는 보이지도 · 눌리지도 · 인쇄되지도 않는다', ev("[document.body.classList.contains('locked'), getComputedStyle(document.querySelector('#app')).display, getComputedStyle(document.querySelector('#print')).display, document.querySelector('#app').inert]") == [True, 'none', 'none', True] and '적던 내용은 그대로 있습니다' in page.inner_text('#lock') and 'boss@example.com' in page.inner_text('#lock'), page.inner_text('#lock'))
    ev("window.__fakeGoogle = {email: 'two@example.com', name: '가상 둘째'}")
    page.click('#lk-g')
    page.wait_for_function("() => document.querySelector('#lk-msg').textContent.includes('다른 구글 계정')")
    ok('… 다른 구글 계정으로는 풀리지 않는다', page.is_visible('#lock') and ev("FireStore.user().email") == 'boss@example.com')
    ev("window.__fakeGoogle = {email: 'boss@example.com', name: '가상 관리자'}")
    page.click('#lk-g')
    page.wait_for_selector('#lock', state='hidden')
    ok('… 같은 계정으로 한 번 눌러 풀면 적던 내용 그대로 이어서 쓴다(다른 것을 묻지 않는다)', not page.is_visible('#modal') and ev("S.editing") and page.input_value(own('note')) == '잠그기 전에 적던 가상 메모' and page.is_visible('.card.edit'))
    page.wait_for_timeout(300)
    if page.is_visible('#modal'):
        page.click('#modal .btn.ghost')   # 구글 창으로 푼 뒤 묻는 "다음부터 이 기기로 풀까요?" — 여기서는 다음에
    page.keyboard.press('Control+s')
    page.wait_for_function("() => !S.editing")
    ev(stale)
    page.wait_for_selector('#lock:not([hidden])')
    page.reload()
    page.wait_for_selector('#lock:not([hidden])')
    ok('잠긴 창을 새로 고치면 자료를 받기 전에 잠긴 화면이 나온다', ev("[DB ? DB.people.length : 0, document.querySelector('#main').innerHTML]") == [0, ''] and '잠긴 채 새로 고친 창입니다' in page.inner_text('#lock'))
    p2 = ctx.new_page()
    watch(p2)
    p2.goto(BASE + '/')
    p2.wait_for_selector('#app:not([hidden])')
    ok('… 창을 새로 열면 전처럼 바로 들어간다(오래 쓰지 않았어도 잠그지 않는다)', not p2.is_visible('#lock') and p2.evaluate("DB.people.length") == 2)
    p2.evaluate(stale)
    p2.wait_for_selector('#lock:not([hidden])')
    ev("window.__fakeGoogle = {email: 'boss@example.com', name: '가상 관리자'}")   # 새로 고친 창(구글 창에서 고를 계정)
    page.click('#lk-g')
    page.wait_for_selector('#app:not([hidden])')
    p2.wait_for_selector('#lock', state='hidden')
    ok('… 한 창에서 풀면 같은 브라우저의 다른 창도 함께 풀린다', page.evaluate("DB.people.length") == 2 and p2.evaluate("DB.people.length") == 2 and not p2.is_visible('#lock'))
    p2.close()
    page.wait_for_timeout(300)
    if page.is_visible('#modal'):
        page.click('#modal .btn.ghost')
    page.click('#me')
    page.wait_for_selector('#me-dev-on')
    page.click('#me-dev-on')
    modal('켜기')
    page.wait_for_function("() => Object.keys(JSON.parse(localStorage.getItem('cbcs-dev') || '{}')).length === 1")
    ok('프로필에서 "이 기기로 풀기"를 켠다 — 이 브라우저에는 열쇠의 번호만 남는다(이메일은 남지 않는다)', 'boss' not in ev("localStorage.getItem('cbcs-dev')") and ev("Object.values(JSON.parse(localStorage.getItem('cbcs-dev'))).every(v => /^[A-Za-z0-9_-]{16,}$/.test(v))"))
    ev("window.__fakeReauth = 0")
    ev(stale)
    page.wait_for_selector('#lk-dev')
    page.click('#lk-dev')
    page.wait_for_selector('#lock', state='hidden')
    ok('… 잠기면 지문 · 얼굴 · PIN으로 푼다(구글 창 없이)', ev("window.__fakeReauth") == 0 and not page.is_visible('#lock'))
    cdp.send('WebAuthn.setUserVerified', {'authenticatorId': vauth['authenticatorId'], 'isUserVerified': False})
    ev(stale)
    page.wait_for_selector('#lk-dev')
    page.click('#lk-dev')
    page.wait_for_function("() => document.querySelector('#lk-msg').textContent.includes('기기에서 확인하지 못했습니다')")
    ok('… 기기가 사람 확인(지문 · PIN)을 하지 않았으면 풀리지 않는다', page.is_visible('#lock'))
    cdp.send('WebAuthn.setUserVerified', {'authenticatorId': vauth['authenticatorId'], 'isUserVerified': True})
    page.click('#lk-dev')
    page.wait_for_selector('#lock', state='hidden')
    page.click('.tab[data-view="roster"]')
    page.wait_for_selector('#r-table tbody tr')
    with page.expect_download() as d:
        page.click('[data-act="r-xlsx"]')
    ok('명단 엑셀은 묻는 것 없이 바로 받고, 기록에 남기지 않는다(2026-12-18 — 백업만 남긴다)', not page.is_visible('#modal') and d.value.suggested_filename.endswith('.xlsx') and logs() == [], logs())
    go_data()
    page.click('[data-act="d-wipe"]')
    ok('모두 지우기는 전처럼 확인 글자만(본인 확인 창은 없다)', page.is_visible('#wipe-in'))
    page.click('#wipe-x')
    with page.expect_download() as d:
        page.click('[data-act="d-backup"]')
    page.wait_for_function("() => __fake.paths('member/main/log/').length === 1")
    ok('백업 파일을 받으면 누가 받았는지 기록에 남는다(기록은 이것뿐)', [x.split('|')[0] + '|' + x.split('|')[2] for x in logs()] == ['백업 받기|boss@example.com'], logs())
    (page.click('#more'), page.click('.tab[data-view="set"]'))
    page.wait_for_selector('[data-act="u-log"]')
    lg0 = ev("(() => { const b = document.querySelector('[data-act=\"u-log-clear\"]').getBoundingClientRect(); return [Math.round(b.left), Math.round(b.width)]; })()")
    page.click('[data-act="u-log"]')
    page.wait_for_selector('table.slog')
    ok('설정 → 사용자 승인에서 관리자는 이번 달 · 지난달 기록을 본다(누가 · 무엇을 · 몇 명) — 안내는 "백업 파일"만 말한다', '백업 받기' in page.inner_text('table.slog') and '가상 관리자' in page.inner_text('table.slog') and '공용 계정으로는 사용자 승인을 할 수 없습니다' in page.inner_text('#p-staff') and '명단 엑셀 · 많은 인쇄' not in page.inner_text('#p-staff') and '백업 파일' in page.inner_text('#p-staff'))
    rule = ev("""async () => { const f = FireStore.f, put = (id, d) => f.setDoc(FireStore.ref('log', id), d).then(() => 'ok', e => e.code), base = { name: '가상', act: '가상', n: 1, at: nowISO(), ym: today().slice(0, 7) };
        const r = [await put('x1', Object.assign({ who: 'other@example.com' }, base)), await put('x2', Object.assign({ who: 'boss@example.com', extra: 1 }, base)), await put('x3', Object.assign({ who: 'boss@example.com' }, base))];
        r.push(await f.setDoc(FireStore.ref('log', 'x3'), Object.assign({ who: 'boss@example.com' }, base, { act: '고침' })).then(() => 'ok', e => e.code)); return r; }""")
    ok('기록은 자기 이름으로 새로 쓰기만 된다 — 남의 이름 · 다른 칸 · 고치기는 서버가 막는다', rule == ['permission-denied', 'permission-denied', 'ok', 'permission-denied'], rule)
    page.click('[data-act="u-log-clear"]')
    page.wait_for_selector('#modal h2')
    ok('기록 초기화는 한 번 묻는다(되돌릴 수 없다고 알린다)', '기록을 모두 지울까요' in page.inner_text('#modal h2') and '되돌릴 수 없습니다' in page.inner_text('#modal'))
    page.click('#modal .btn.danger')
    page.wait_for_function("() => __fake.paths('member/main/log/').length === 0")
    lg1 = ev("(() => { const b = document.querySelector('[data-act=\"u-log-clear\"]').getBoundingClientRect(); return [Math.round(b.left), Math.round(b.width)]; })()")
    ok('기록 초기화(관리자): 남은 기록을 모두 지우고 알린다 · 단추는 같은 크기', logs() == [] and toast('기록 2건을 지웠습니다') and '기록이 없습니다' in page.inner_text('#p-staff') and lg0[1] == lg1[1], (logs(), lg0, lg1))
    ev("logout('')")
    page.wait_for_selector('#login-google:not([disabled])')
    ev("window.__fakeGoogle = {email: 'edu.y@example.com', name: '가상 초등부'}")
    page.click('#login-google')
    page.wait_for_selector('#app:not([hidden])')
    dr = ev("async () => { const f = FireStore.f; try { await f.getDocs(f.query(FireStore.col('log'), f.where('ym', '==', today().slice(0, 7)))); return 'read'; } catch (e) { return e.code; } }")
    dd = ev("async () => { const f = FireStore.f, d = { who: 'edu.y@example.com', name: '가상', act: '백업 받기', n: 1, at: nowISO(), ym: today().slice(0, 7) }; const a = await f.setDoc(FireStore.ref('log', 'y1'), d).then(() => 'ok', e => e.code); const b = await f.deleteDoc(FireStore.ref('log', 'y1')).then(() => 'ok', e => e.code); return [a, b]; }")
    ok('부서만 보는 분의 로그인은 기록에 남지 않고, 그분은 기록을 읽지도 지우지도 못한다', '로그인|0|edu.y@example.com' not in logs() and dr == 'permission-denied' and dd == ['ok', 'permission-denied'], (logs(), dr, dd))
    ev("logout('')")
    page.wait_for_selector('#login-google:not([disabled])')
    page.evaluate("document.querySelector('#login-old').open = true")
    page.fill('#login-id', 'bible')
    page.fill('#login-pw', 'correct-horse')
    page.click('#login-go')
    page.wait_for_selector('#app:not([hidden])')
    bw = ev("async () => { try { await FireStore.staffPut('new.x@example.com', { name: 'x', all: true, admin: true }); return 'ok'; } catch (e) { return e.code; } }")
    (page.click('#more'), page.click('.tab[data-view="set"]'))
    page.wait_for_selector('#p-staff')
    ok('구글 관리자가 두 분이 된 뒤 공용 계정은 사용자 승인을 하지 못한다(화면에도 서버에서도)', ev("ME.admin") is False and bw == 'permission-denied' and '교적부를 쓸 분을 승인하는 일은 관리자가 합니다' in page.inner_text('#p-staff'), bw)
    ev(stale)
    page.wait_for_selector('#lk-pw')
    page.fill('#lk-pw', 'wrong-horse')
    page.click('#lk-pwf button')
    page.wait_for_function("() => document.querySelector('#lk-msg').textContent.includes('비밀번호가 맞지 않습니다')")
    page.fill('#lk-pw', 'correct-horse')
    page.click('#lk-pwf button')
    page.wait_for_selector('#lock', state='hidden')
    ok('공용 계정은 비밀번호로 푼다(틀리면 그대로 잠겨 있다)', not page.is_visible('#lock'))
    ctx.close()

    section('교육부 출석부 · 보고서 — 서버에 함께 쓰기 (2026-12-22 교역자: "교육부에 출석부와 보고서를 넣으세요")')
    ctx = new_ctx()
    ctx.route('https://www.gstatic.com/firebasejs/**', lambda r: r.fulfill(path=str(HERE / 'fake' / r.request.url.rsplit('/', 1)[1].split('?')[0]), content_type='text/javascript', headers={'access-control-allow-origin': '*'}))
    seed = {'member/main': {'church': '중앙성서교회'}, 'member/main/photos/k1': {'dept': '초등부', 'data': 'data:image/jpeg;base64,AAAA', 'at': ''}}
    for i, (n, sx, dp) in enumerate([('책갈가', '남', '초등부'), ('책갈나', '여', '초등부'), ('책갈다', '남', '초등부'), ('책갈라', '여', '중고등부')]):
        seed[f'member/main/people/k{i + 1}'] = {'hid': f'h{i + 1}', 'ord': 0, 'name': n, 'rel': '세대주', 'status': '재적', 'sex': sx, 'birth': '2015-01-01', 'dept': dp, 'parish': '1반', 'photo': 'x' if i == 0 else ''}
        seed[f'member/main/houses/h{i + 1}'] = {'address': '', 'tel': '', 'housing': '', 'updated': '', 'depts': [dp], 'fam': [{'id': f'k{i + 1}', 'ord': 0, 'name': n, 'rel': '세대주', 'phone': '', 'dept': dp, 'status': '재적'}]}
    ctx.add_init_script("if (!localStorage.getItem('fake-fs')) localStorage.setItem('fake-fs', %s);" % json.dumps(json.dumps(seed, ensure_ascii=False)))
    ctx.add_init_script("setInterval(() => { try { LOCK.seen = Date.now(); } catch (e) {} }, 500);")
    page = ctx.new_page(); watch(page); ev = page.evaluate; page.goto(BASE + '/'); login('bible'); page.wait_for_selector('#app:not([hidden])')
    page.click('#side-tg [data-side="e"]') if page.locator('#side-tg [data-side="e"]').count() else ev("setSide('e')")
    SUN = ev("sundaysIn(+today().slice(0, 4), +today().slice(5, 7))[0]"); DOC = f'member/main/photos/att~초등부~{SUN}'; get = lambda p: ev("p => __fake.get(p)", p); fakeset = lambda p, js: ev("([p, js]) => { const d = __fake.get(p); (new Function('d', js))(d); __fake.remoteSet(p, d); }", [p, js])
    C = lambda i: f'#att-table [data-act="b-att"][data-pid="k{i}"][data-date="{SUN}"]'
    tabs = ev("$$('.tab').filter(b => !b.hidden).map(b => b.dataset.view).join()"); page.click('.tab[data-view="att"]'); page.click('[data-bksel="dept"] [data-v="초등부"]'); page.click(C(1)); page.wait_for_function("p => __fake.get(p)", arg=DOC)
    fakeset(DOC, "d.m.k2 = 0; d.n.k2 = ['책갈나', '여'];"); page.wait_for_function("s => document.querySelector(s).textContent === '×'", arg=C(2)); page.click(C(3)); page.wait_for_function("p => __fake.get(p).m.k3 === 1", arg=DOC); d = get(DOC); page.click(C(1)); page.click(C(1)); page.wait_for_function("p => __fake.get(p).m.k1 == null", arg=DOC); page.wait_for_timeout(200)
    r = [tabs, d['m'], d['dept'], d['n']['k1'], get(DOC)['m'], page.inner_text(C(1)), page.inner_text(C(2)), ev("DB.att.length"), get('member/main/photos/k1')['data'][:10]]
    ok('교육부 쪽에 출석부 · 보고서 탭이 있고, 출석을 누르면 바로 서버에 남으며 다른 분이 적은 칸은 그대로다. 비운 칸도 저장된다', r == ['card,roster,att,rep,stats,reg,soc,load,tidy,bak,set', {'k1': 1, 'k2': 0, 'k3': 1}, '초등부', ['책갈가', '남'], {'k1': None, 'k2': 0, 'k3': 1}, '', '×', 1, 'data:image'], r)
    page.click('.tab[data-view="rep"]'); page.click('[data-bksel="sdept"] [data-v="초등부"]'); ev("d => ACT['b-sun-open']({ dataset: { date: d } })", SUN); page.wait_for_selector('[data-bk="title"]'); page.fill('[data-bk="title"]', '가상 제목'); page.keyboard.press('Control+s'); RP = f'member/main/photos/rep~sun|초등부|{SUN}'
    r = [toast('주일 보고서를 저장했습니다'), json.loads(get(RP)['json'])['title'], get(RP)['dept'], json.loads(get(RP)['json'])['auto']['a']]
    page.click('[data-act="b-rep-edit"]'); page.fill('[data-bk="title"]', '내가 고친 제목'); fakeset(RP, "const r = JSON.parse(d.json); r.title = '남이 고친 제목'; r.upBy = '가상 전도사'; r.upAt = '2099-01-01T00:00:00.000Z'; d.json = JSON.stringify(r);"); page.wait_for_function("() => DB.reports[0].title === '남이 고친 제목'"); r += [page.input_value('[data-bk="title"]')]; page.keyboard.press('Control+s'); page.wait_for_selector('#modal:not([hidden])'); r += [page.inner_text('#modal h2'), '가상 전도사' in page.inner_text('#modal')]; modal('취소'); r += [json.loads(get(RP)['json'])['title']]; page.keyboard.press('Control+s'); page.wait_for_selector('#modal:not([hidden])'); modal('내 것으로 저장'); r += [toast('저장했습니다'), json.loads(get(RP)['json'])['title']]
    ok('보고서도 서버에 남고, 적는 사이에 다른 분이 저장했으면 먼저 묻는다', r == [True, '가상 제목', '초등부', [1, 0, 1], '내가 고친 제목', '다른 분이 먼저 저장했습니다', True, '남이 고친 제목', True, '내가 고친 제목'], r)
    page.click('[data-act="b-rep-edit"]'); page.fill('[data-bk="title"]', '거절될 제목'); ev('__fake.deny = true'); page.keyboard.press('Control+s'); r = [toast('권한 없음'), page.input_value('[data-bk="title"]'), ev("bk().sun.ed")]; ev('__fake.deny = false'); page.keyboard.press('Control+s'); modal('내 것으로 저장') if page.locator('#modal:not([hidden])').count() else None; r += [toast('저장했습니다'), json.loads(get(RP)['json'])['title']]
    ok('서버가 받지 못하면 적던 보고서를 잃지 않고, 다시 저장할 수 있다', r == [True, '거절될 제목', True, True, '거절될 제목'], r)
    # 결석 사유(2026-12-24): 출석 문서의 w 칸에만, 서로의 것을 지우지 않고
    ev("async () => { attDoc('초등부', '%s').m.k3 = 0; attWhySet('초등부', '%s', 'k3', '여행'); await commit(); }" % (SUN, SUN)); d = get(DOC); r = [d['m'], d.get('w'), d['n'].get('k1')]; fakeset(DOC, "d.w.k2 = '아픔';"); page.wait_for_function("d => attWhy('초등부', d, 'k2') === '아픔'", arg=SUN); ev("async d => { attWhySet('초등부', d, 'k3', '시험'); await commit(); }", SUN); r += [get(DOC)['w'], get(DOC)['m']]; ev("async d => { attWhySet('초등부', d, 'k3', ''); await commit(); }", SUN); r += [get(DOC)['w'].get('k3'), ev("d => attWhy('초등부', d, 'k3')", SUN)]
    ok('결석 사유도 바뀐 칸만 서버로 간다 — 다른 분이 적은 사유 · 출석 · 이름은 그대로', r == [{'k1': None, 'k2': 0, 'k3': 0}, {'k3': '여행'}, ['책갈가', '남'], {'k3': '시험', 'k2': '아픔'}, {'k1': None, 'k2': 0, 'k3': 0}, None, ''], r)
    ev("async d => { attDoc('초등부', d).m.k3 = 1; await commit(); }", SUN)
    # 반 편성: 두 분이 다른 칸을 함께(836) · 실패한 뒤 같은 것을 다시(838)
    CP = 'member/main/photos/rep~cls|초등부'; ev("async () => { const b = bk(); b.dept = '초등부'; b.mode = 'cls'; b.clsY = 0; S.view = 'att'; clsPut('초등부', [{ n: '1반', t: '' }, { n: '2반', t: '' }]); await commit(); render(); }"); page.wait_for_timeout(100)
    ev("p => { const d = __fake.docs.get(p), r = JSON.parse(d.json); r.gs[0].t = '먼저교사'; d.json = JSON.stringify(r); }", CP); ev("clsLead('2반', '', '나중교사')"); page.wait_for_timeout(150); r = [[[g['n'], g['t']] for g in json.loads(get(CP)['json'])['gs']], ev("clsOf('초등부').map(g => g.t)")]
    ev('__fake.deny = true'); ev("clsMove(['k1'], '1반')"); page.wait_for_timeout(150); r += [ev("IDX.person.get('k1').group"), get('member/main/people/k1').get('group') or '']; ev('__fake.deny = false'); ev("clsMove(['k1'], '1반')"); page.wait_for_timeout(150); r += [get('member/main/people/k1').get('group')]; ev("async () => { IDX.person.get('k1').group = ''; clsRecSet('초등부', null); await commit(); CLH.back = []; S.view = 'rep'; render(); }"); page.wait_for_timeout(100)
    ok('반 편성: 두 분이 다른 칸을 함께 저장해도 둘 다 남고, 저장에 실패한 이동을 다시 하면 다시 보낸다', r == [[['1반', '먼저교사'], ['2반', '나중교사']], ['먼저교사', '나중교사'], '', '', '1반'], r)
    # 진급: 책갈다는 중고등부로. 중고등부 출석도 하나
    ev("(async () => { attDoc('중고등부', '" + SUN + "', true).m.k4 = 1; IDX.person.get('k3').dept = '중고등부'; await commit(); })()"); page.wait_for_timeout(300)
    with page.expect_download() as dl: go_data() or page.click('[data-act="d-backup"]'); page.wait_for_timeout(300); page.locator('#modal .modal-btns .primary').click() if page.locator('#modal:not([hidden])').count() else None
    ev("() => { document.querySelector('#logout').click(); }"); page.wait_for_selector('#login:not([hidden])'); ev("__fake.served.clear()"); login('youth'); page.wait_for_selector('#app:not([hidden])'); r = [ev("$$('.tab').filter(b => !b.hidden).map(b => b.dataset.view).join()"), ev("[...__fake.served].filter(p => p.includes('/photos/')).sort()"), ev("[DB.att.length, DB.reports.length]")]
    page.click('.tab[data-view="att"]'); page.wait_for_selector('#att-table tbody tr'); r += [page.inner_text(C(3)), '책갈다' in page.inner_text('#att-table'), '책갈라' in page.inner_text('#att-table')]; page.click(C(2)); page.wait_for_function("p => __fake.get(p).m.k2 == null", arg=DOC); r += [get(DOC)['m']['k3']]
    page.click('.tab[data-view="rep"]'); page.click(f'#bk-grid [data-date="{SUN}"]'); page.wait_for_selector('.bsheet'); r += [ev("bkDepts()"), page.locator('[data-bksel="sdept"]').count()]
    ok('부서만 보는 분은 자기 부서의 출석부 · 보고서만 받는다(다른 부서 것은 서버가 내주지 않는다). 진급해 간 학생의 지난 출석은 이름과 함께 남는다', r == ['card,roster,att,rep,stats', [DOC, RP], [1, 1], '○', True, False, 1, ['초등부'], 0], r)
    # 실물 카드: 그림은 따로 · 전체를 보는 분만 · 사람을 지우면 함께(2026-12-23)
    if page.locator('#login:not([hidden])').count() == 0: ev("() => { document.querySelector('#logout').click(); }"); page.wait_for_selector('#login:not([hidden])')
    login('bible'); page.wait_for_selector('#app:not([hidden])'); SK = lambda: ev("[...__fake.docs.keys()].filter(k => k.includes('photos/scan~')).length")
    r = [ev("async () => { const d = 'data:image/jpeg;base64,BBBB'; return (await scanAdd('k2', [d, d])).length; }"), SK(), ev("[...__fake.docs].filter(([k]) => k.includes('photos/scan~')).map(([, d]) => d.dept)"), ev("__fake.docs.get('member/main/visits/scan~k2').scan.length")]
    r += [ev("async () => { __fake.served.clear(); const a = await Store.photoAll(); return [Object.keys(a), [...__fake.served].filter(k => k.includes('photos/scan~')).length]; }")]; ev('__fake.deny = true'); r += [ev("async () => await scanAdd('k2', ['data:image/jpeg;base64,CC'])"), ev("scanOf(IDX.person.get('k2')).length")]; ev('__fake.deny = false'); r += [SK()]
    k = ev("scanOf(IDX.person.get('k2'))[0].k"); ev("() => { document.querySelector('#logout').click(); }"); page.wait_for_selector('#login:not([hidden])'); ev("__fake.served.clear()"); login('youth'); page.wait_for_selector('#app:not([hidden])'); ev("openHouse('h2', 'k2')"); page.wait_for_timeout(200)
    r += [ev("[...__fake.served].filter(k => k.includes('photos/scan~')).length"), page.locator('[data-act="scan-pane"]').count(), ev("async k => { try { await Store.scanGet(k); return 'read'; } catch (e) { return e.code; } }", k)]; ev("async () => { IDX.person.get('k2').hobby = '그림'; await commit(); }"); r += [ev("[__fake.docs.get('member/main/visits/scan~k2').scan.length, 'scan' in __fake.docs.get('member/main/people/k2'), [...__fake.served].some(k => k.includes('visits/scan~'))]"), SK()]
    ev("() => { document.querySelector('#logout').click(); }"); page.wait_for_selector('#login:not([hidden])'); login('bible'); page.wait_for_selector('#app:not([hidden])'); r += [ev("async () => { await scanCut('k2', [scanOf(IDX.person.get('k2'))[0].k]); }"), SK()]; ev("async () => { DB.people = DB.people.filter(p => p.id !== 'k2'); await commit(); }"); r += [SK()]
    ok('실물 카드의 그림은 전체를 보는 분에게만 서버가 내주고, 백업의 사진에 섞이지 않으며, 못 올리면 카드에 적지 않고, 쪽이나 사람을 지우면 그림도 지워진다', r == [2, 2, ['', ''], 2, [['k1'], 0], None, 2, 2, 0, 0, 'permission-denied', [2, False, False], 2, None, 1, 0], r)
    # 868: 두 분이 함께 · 옛 자리에서 옮기기 · 로그아웃 뒤에 온 그림(877)
    r = [ev("""async () => { const P = DB.people[0].id, D = 'data:image/jpeg;base64,'; await scanAdd(P, [D + 'AA']); const k0 = scanOf(IDX.person.get(P))[0].k, other = { scan: [{ k: k0, r: 0 }, { k: 'other001', r: 1 }] }; await new Promise(r => setTimeout(r, 60)); __fake.docs.set('member/main/visits/scan~' + P, other); __fake.docs.set('member/main/photos/scan~other001', { data: D + 'OO', dept: '' });   // 알림이 오기 전
      await scanAdd(P, [D + 'BB']); const a = __fake.docs.get('member/main/visits/scan~' + P).scan; IDX.person.get(P).hobby = '바둑'; await commit(); const b = __fake.docs.get('member/main/visits/scan~' + P).scan.length; await new Promise(r => setTimeout(r, 60)); await scanCut(P, [k0]); const c = __fake.docs.get('member/main/visits/scan~' + P).scan.map(x => x.k); window.__P = P; return [a.length, a[1].k, a[1].r, b, c.length, c.includes(k0), __fake.docs.has('member/main/photos/scan~' + k0), __fake.docs.has('member/main/photos/scan~other001')]; }""")]
    r += [ev("""async () => { const P = DB.people[1].id, d = __fake.get('member/main/people/' + P); d.scan = [{ k: 'legacy01', r: 0 }]; __fake.remoteSet('member/main/people/' + P, d); await new Promise(r => setTimeout(r, 900)); return [(__fake.get('member/main/visits/scan~' + P) || {}).scan, 'scan' in __fake.get('member/main/people/' + P), scanOf(IDX.person.get(P)).length]; }""")]
    r += [ev("""async () => { const g0 = Store.scanGet; let go; Store.scanGet = () => new Promise(r => { go = r; }); const w = scanData('late0001'); SCAN.ses++; go('data:x'); const d = await w; Store.scanGet = g0; return [d, SCAN.cache.has('late0001')]; }""")]
    ok('868 · 869 · 877: 두 분이 같은 분에게 함께 넣어도 모두 남고, 카드를 저장해도 빠지지 않으며, 옛 자리의 목록은 새 자리로 옮기고, 로그아웃 뒤에 온 그림은 버린다', r == [[3, 'other001', 1, 3, 2, False, False, True], [[{'k': 'legacy01', 'r': 0}], False, 1], [None, False]], r)
    # 886 · 888: 편성 기록이 없던 부서의 첫 저장 · 사람과 편성은 한 묶음
    ev("() => { document.querySelector('#logout').click(); }"); page.wait_for_selector('#login:not([hidden])'); login('youth'); page.wait_for_selector('#app:not([hidden])')
    r = [ev("""async () => { const D = ME.depts[0], K = 'member/main/photos/rep~cls|' + D, ps = DB.people.filter(p => p.dept === D && !p.shadow); __fake.docs.delete(K); DB.reports = DB.reports.filter(x => x.kind !== 'cls'); Store.syncB.delete('rep~cls|' + D); const mk = gs => ({ id: 'cls|' + D, kind: 'cls', dept: D, y: uYear(), gs, upBy: '', upAt: nowISO() });
      __fake.docs.set(K, { bk: 1, k: 'rep', dept: D, json: JSON.stringify(mk([{ n: '1반', t: '먼저' }])) });   // 다른 분이 막 만들었는데 알림은 아직
      DB.reports.push(mk([{ n: '2반', t: '나중' }])); await commit(); const j = JSON.parse(__fake.docs.get(K).json).gs.map(g => g.n + g.t).sort(); await new Promise(r => setTimeout(r, 60));
      const p = DB.people.find(q => q.dept === D && !q.shadow), was = p.group, r0 = clsRec(D); p.group = '새반'; DB.reports = DB.reports.map(x => (x === r0 ? Object.assign({}, x, { gs: [...x.gs, { n: '새반', t: '', l: p.id }] }) : x)); const b0 = __fake.batches; __fake.deny = true; const ok = await commit(); __fake.deny = false; const d = __fake.docs.get('member/main/people/' + p.id).group || ''; p.group = '새반'; const ok2 = await commit(); return [j, ok, d === was, __fake.docs.get('member/main/people/' + p.id).group, JSON.parse(__fake.docs.get(K).json).gs.some(g => g.n === '새반'), ok2, __fake.batches === b0]; }""")]
    ok('886 · 888: 편성 기록이 없던 부서에서 두 분이 처음 저장해도 모두 남고, 사람의 반과 편성은 함께 저장되거나 함께 취소된다', r == [[['1반먼저', '2반나중'], False, True, '새반', True, True, True]], r)
    # 31차 906 · 907 · 928 · 929: 바뀐 칸만 · 함께 바뀐 것은 한 묶음
    ev("() => { document.querySelector('#logout').click(); }"); page.wait_for_selector('#login:not([hidden])'); login('bible'); page.wait_for_selector('#app:not([hidden])')
    r = [ev("""async () => { const R = 'member/main/', w = () => new Promise(r => setTimeout(r, 80)), D = '초등부', h = 'zh1', add = (id, o) => DB.people.push(Object.assign(P0(), { id, hid: h, rel: '자녀', status: '재적', dept: D, group: '1반' }, o)); DB.houses.push({ id: h, address: '옛 주소', tel: '', housing: '', updated: '' }); add('zp1', { name: '쑥가', rel: '세대주' }); add('zp2', { name: '쑥나', ord: 1 }); reindex(); await commit(); await w();
      const S = (p, o) => __fake.docs.set(R + p, Object.assign(__fake.get(R + p), o)), G = p => __fake.get(R + p);   // S = 알림이 오기 전에 다른 분이 저장한 것
      S('people/zp1', { phone: '010-0000-0009', note: '동료 메모' }); { const f = G('houses/zh1').fam; f[0].phone = '010-0000-0009'; S('houses/zh1', { address: '새 주소', fam: f }); }
      const b = bk(); setSide('e'); b.dept = D; b.mode = 'cls'; b.clsY = 0; S0 = window.S; IDX.person.get('zp1').group = '2반'; IDX.person.get('zp2').name = '쑥다'; touchH(IDX.person.get('zp1')); clsPut(D, [{ n: '1반', t: '' }, { n: '2반', t: '', l: 'zp1' }]); const ok1 = await commit(), p = G('people/zp1'), q = G('houses/zh1'); await w();
      return [ok1, p.group, p.phone, p.note, q.address, q.fam.map(x => x.name + x.phone)]; }""".replace(' S0 = window.S;', ''))]
    r += [ev("""async () => { const R = 'member/main/', w = () => new Promise(r => setTimeout(r, 80)), G = p => __fake.get(R + p); const p = IDX.person.get('zp1'); p.plan = { 2028: { g: '새반' } }; await commit(); await w(); const a = G('people/zp1').plan; delete IDX.person.get('zp1').plan; IDX.person.get('zp1').hobby = '낚시'; await commit(); const b = G('people/zp1'); await w();
      DB.visits.push({ id: 'v1', hid: 'zh1', date: '2026-01-01', by: '', bible: '', hymn: '', text: '하나', pray: '' }); reindex(); await commit(); await w(); const v = G('visits/zh1'); v.items.push({ id: 'v9', date: '2026-02-02', text: '동료' }); __fake.docs.set(R + 'visits/zh1', v); DB.visits.push({ id: 'v2', hid: 'zh1', date: '2026-03-03', by: '', bible: '', hymn: '', text: '둘', pray: '' }); reindex(); await commit(); const c = G('visits/zh1').items.map(x => x.text); await w();
      __fake.docs.delete(R + 'people/zp2'); IDX.person.get('zp2').hobby = '글'; const d = await commit(), t = $('#toast').textContent; __fake.remoteSet(R + 'people/zp2', { hid: 'zh1', ord: 1, name: '쑥다', rel: '자녀', status: '재적', dept: '초등부' }); await w(); return [a, 'plan' in b, b.hobby, c, d, t.includes('지운 카드')]; }""")]
    ok('906: 반을 바꿔도 동료가 방금 저장한 전화 · 기타 · 주소가 남고, 심방카드도 서로의 것이 남으며, 지워진 카드를 되살리지 않는다', r == [[True, '2반', '010-0000-0009', '동료 메모', '새 주소', ['쑥가010-0000-0009', '쑥다']], [{'2028': {'g': '새반'}}, False, '낚시', ['하나', '둘', '동료'], False, True]], r)
    r = ev("""async () => { const R = 'member/main/', w = n => new Promise(r => setTimeout(r, n || 80)), D = '초등부', C = R + 'photos/rep~cls|' + D, ps = []; for (let i = 0; i < 520; i++) { const h = { id: 'yh' + i, address: '', tel: '', housing: '', updated: '' }; DB.houses.push(h); DB.people.push(Object.assign(P0(), { id: 'yp' + i, hid: h.id, name: '쑥' + i, rel: '세대주', status: '재적', dept: D, group: '1반' })); } reindex(); await commit(); await w(300);
      let n = 0; __fake.failTx = L => { n++; return L.some(p => p.includes('rep~cls')); }; __fake.lastN = 0; const run = async k => { n = 0; const b = bk(); b.dept = D; b.clsY = 0; b.mode = 'cls'; for (let i = 0; i < k; i++) IDX.person.get('yp' + i).group = ''; clsPut(D, clsAll(D).map(g => Object.assign({}, g, { m: 'x' + k }))); const ok = await commit(); return [ok, !!commit.part, n]; };
      const a = await run(200); const back = __fake.get(R + 'people/yp0').group; __fake.failTx = null; Store.rebuild(); await w(); __fake.failTx = L => L.some(p => p.includes('rep~cls')); const ok = await clsDo(() => { DB.people.filter(p => /^yp/.test(p.id)).forEach(p => { p.group = '3반'; touchH(p); }); clsPut(D, [...clsAll(D), { n: '3반', t: '' }]); }); await w(400); __fake.failTx = null; const srv = [...__fake.docs].filter(([k, d]) => /people\/yp/.test(k) && d.group === '3반').length, scr = DB.people.filter(p => /^yp/.test(p.id) && p.group === '3반').length; const t = $('#toast').textContent; DB.people = DB.people.filter(p => !/^yp/.test(p.id)); await commit(); await w(200); return [a, back, ok, srv > 0 && srv < 520, srv === scr, t.includes('일부만 저장')]; }""")
    ok('907: 200명(400건)까지는 한 묶음이라 모두 취소되고, 더 많아 일부만 저장되면 저장된 대로 다시 보여 준다', r == [[False, False, 1], '1반', False, True, True, True], r)
    r = ev("""async () => { const R = 'member/main/', w = n => new Promise(r => setTimeout(r, n || 80)), G = p => __fake.get(R + p), D = 'data:image/jpeg;base64,AA'; await scanAdd('zp1', [D]); await scanAdd('zp2', [D, D]); await w(); const B = IDX.person.get('zp2'), A = IDX.person.get('zp1'), n0 = __fake.paths(R + 'photos/scan~').length; __fake.failTx = L => L.some(p => p.includes('scan~zp1')); A.scan = scanOf(A).concat(scanOf(B)); DB.people = DB.people.filter(p => p !== B); const ok = await commit(); __fake.failTx = null; const a = [ok, !!G('people/zp2'), G('visits/scan~zp1').scan.length, G('visits/scan~zp2').scan.length, __fake.paths(R + 'photos/scan~').length === n0]; const ok2 = await commit(); await w(); const b = [ok2, !!G('people/zp2'), G('visits/scan~zp1').scan.length, G('visits/scan~zp2'), __fake.paths(R + 'photos/scan~').length === n0];
      /* 옛 자리 → 새 자리: 벌써 옮겨져 한 쪽이 지워졌으면 되살리지 않는다. 실패하면 옛 자리 그대로 */
      const d = G('people/zp1'); await scanCut('zp1', scanOf(IDX.person.get('zp1')).map(x => x.k)); await w(); __fake.docs.delete(R + 'visits/scan~zp1'); Store.rawV.delete('scan~zp1'); __fake.failTx = () => true; __fake.remoteSet(R + 'people/zp1', Object.assign(d, { scan: [{ k: 'oldpage1', r: 1 }, { k: 'oldpage2', r: 0 }] })); Store.moved = false; await w(700); const c = [(G('people/zp1').scan || []).length, G('visits/scan~zp1')]; __fake.failTx = null; __fake.docs.set(R + 'visits/scan~zp1', { scan: [{ k: 'oldpage2', r: 0 }] }); Object.assign(d, { note: '부서가 적음' }); __fake.docs.set(R + 'people/zp1', d); Store.moved = false; Store.rebuild(); await w(700); return [a, b, c, (G('visits/scan~zp1').scan || []).map(x => x.k), 'scan' in G('people/zp1'), G('people/zp1').note]; }""")
    ok('928 · 929: 카드를 합칠 때 사람과 스캔 목록은 함께 저장되거나 함께 취소되고, 옛 목록 옮기기는 실패해도 원본이 남으며 지운 쪽을 되살리지 않는다', r == [[False, True, 1, 2, True], [True, False, 3, None, True], [2, None], ['oldpage2'], False, '부서가 적음'], r)
    # 새해: 서버의 시각이 아직 지난해이면 그대로, 새해이면 저절로 진급(js/year.js)
    c2 = new_ctx(); c2.route('https://www.gstatic.com/firebasejs/**', lambda r: r.fulfill(path=str(HERE / 'fake' / r.request.url.rsplit('/', 1)[1].split('?')[0]), content_type='text/javascript', headers={'access-control-allow-origin': '*'})); c2.add_init_script("if (!localStorage.getItem('fake-fs')) localStorage.setItem('fake-fs', %s);" % json.dumps(json.dumps({**seed, 'member/main/people/up1': {**seed['member/main/people/k1'], 'name': '갈대오름', 'birth': '2014-05-05', 'dept': '초등부', 'hid': 'h1', 'plan': {'2027': {'g': '중1반'}}}}, ensure_ascii=False))); hdr = {'d': 'Thu, 31 Dec 2026 10:00:00 GMT'}
    p3 = c2.new_page(); watch(p3); p3.route('**/index.html', lambda r: r.fulfill(status=200, headers={'date': hdr['d']}, body='') if r.request.method == 'HEAD' else r.continue_()); p3.clock.set_fixed_time('2027-01-02T09:00:00+09:00'); keep = (page, ev); page = p3; ev = p3.evaluate; page.goto(BASE + '/'); login('bible'); page.wait_for_selector('#app:not([hidden])'); page.wait_for_timeout(300)
    UPD = lambda: (lambda d: [d['dept'], d.get('group') or '', d.get('uy', '')])(ev("__fake.get('member/main/people/up1')")); r = [UPD()]; hdr['d'] = 'Fri, 01 Jan 2027 00:00:00 GMT'; ev("yearRoll()"); page.wait_for_timeout(400); r += [UPD(), ev("(__fake.get('member/main/people/up1').plan || null)"), '윗부서로 옮겼습니다' in page.inner_text('#toast')]; w = ev('__fake.writes'); page.reload(); page.wait_for_selector('#app:not([hidden])'); page.wait_for_timeout(400); r += [ev('__fake.writes') == 0 or ev('__fake.writes') == w]
    q = ev("""async () => { const K = 'member/main/people/up1', put = o => { __fake.remoteSet(K, Object.assign(__fake.get(K), o)); return new Promise(r => setTimeout(r, 60)); }; await put({ dept: '초등부', group: '6학년', uy: '2026', plan: { 2027: { g: '중1반' } }, upY: '', upF: '' }); ROLL.y = 0; __fake.deny = true; await yearRoll(); const a = [ROLL.y, IDX.person.get('up1').dept]; __fake.deny = false;
      __fake.docs.set(K, Object.assign(__fake.get(K), { dept: '중고등부', group: '동행반', uy: '2027' })); await yearRoll(); const b = __fake.get(K); return [a, ROLL.y, b.group]; }"""); ok('896 · 897: 다른 분이 먼저 새해로 넘기고 고친 반을 늦게 온 처리가 되돌리지 않고, 저장에 실패하면 다음에 다시 한다', q == [[0, '초등부'], 2027, '동행반'], q)
    q = ev("""async () => { const R = 'member/main/', w = n => new Promise(r => setTimeout(r, n || 80)), G = p => __fake.get(R + p), fam = L => L.map(([id, dept, phone]) => ({ id, ord: 0, name: id, rel: '자녀', phone: phone || '', dept, status: '재적' })); for (let i = 0; i < 205; i++) __fake.docs.set(R + 'people/w' + i, Object.assign(P0(), { hid: i === 0 || i === 150 ? 'wh' : 'w' + i, name: 'w' + i, rel: '자녀', status: '재적', dept: '초등부', birth: '2014-03-03', group: '6학년', uy: '2026' })); for (let i = 0; i < 205; i++) if (i && i !== 150) __fake.docs.set(R + 'houses/w' + i, { address: '', depts: ['초등부'], fam: fam([['w' + i, '초등부']]) }); __fake.docs.set(R + 'houses/wh', { address: '', depts: ['초등부'], fam: fam([['w0', '초등부'], ['w150', '초등부']]) });
      const C = R + 'photos/rep~cls|초등부', rec = (id, k, y, t) => ({ bk: 1, k: 'rep', dept: '초등부', json: JSON.stringify({ id, kind: k, dept: '초등부', y, gs: [{ n: '1반', t }] }) }); __fake.remoteSet(C, rec('cls|초등부', 'cls', 2026, '올해담임')); __fake.remoteSet(R + 'photos/rep~cls|초등부|2027', rec('cls|초등부|2027', 'clsY', 2027, '전담임')); __fake.remoteSet(R + 'houses/wh', G('houses/wh')); [...__fake.docs.keys()].filter(k => /\\/(people|houses)\\/w/.test(k)).forEach(k => __fake.remoteSet(k, __fake.get(k))); await w(400);
      let n = 0; __fake.failTx = L => L.some(p => p.includes('/people/')) && ++n === 2; while (ROLL.busy || !IDX.person.has("w204") || !DB.reports.some(r => r.kind === "clsY")) await w(50); await w(300); ROLL.y = 0; await yearRoll(); const A = [...__fake.docs].filter(([k, d]) => /people\\/w/.test(k) && d.dept === '중고등부').length, H = G('houses/wh'), bad = [...__fake.docs].filter(([k, h]) => /houses\\/w/.test(k) && h.fam.some(x => G('people/' + x.id).dept !== x.dept)).length; const a = [A > 0 && A < 205, bad, H.fam.map(x => x.dept).join() === [0, 150].map(i => G('people/w' + i).dept).join()]; __fake.failTx = null; await w(300);
      __fake.docs.set(R + 'photos/rep~cls|초등부|2027', rec('cls|초등부|2027', 'clsY', 2027, '바뀐담임')); { const f = G('houses/w204'); f.fam[0].phone = '010-0000-0004'; __fake.docs.set(R + 'houses/w204', f); } await yearRoll(); await w(300); const t = $('#toast').textContent, j = JSON.parse(G('photos/rep~cls|초등부').json); return [a, j.y, j.gs[0].t, G('houses/w204').fam[0], t.includes(`${205 - A}명을`), [...__fake.docs].filter(([k, h]) => /houses\\/w/.test(k) && h.fam.some(x => G('people/' + x.id).dept !== x.dept)).length]; }""")
    ok('916 · 917 · 921: 새해 처리가 중간에 끊겨도 카드와 가정 요약이 어긋나지 않고, 방금 바꾼 담임 · 전화가 남으며, 이번에 옮긴 수만 알린다', q[0] == [True, 0, True] and q[1:3] == [2027, '바뀐담임'] and [q[3]['dept'], q[3]['phone']] == ['중고등부', '010-0000-0004'] and q[4:] == [True, 0], q)
    p3.clock.set_fixed_time('2028-01-02T09:00:00+09:00'); hdr['d'] = 'Sun, 02 Jan 2028 00:00:00 GMT'
    q = ev("""async () => { const R = 'member/main/', w = n => new Promise(r => setTimeout(r, n || 80)), G = p => __fake.get(R + p), K = d => 'photos/rep~snap|' + d + '|2027', D = d => JSON.parse(G(K(d)).json); while (ROLL.busy) await w(50); const up0 = DB.people.filter(p => p.uy === '2028').length;
      __fake.failTx = L => L.some(p => p.includes('snap|')); ROLL.y = 0; await yearRoll(); const a = [ROLL.y, DB.people.filter(p => p.uy === '2028').length, !!G(K('초등부'))]; __fake.failTx = null;
      __fake.docs.set(R + K('영유치부'), { bk: 1, k: 'rep', dept: '영유치부', json: JSON.stringify(snapRec('영유치부', 2027, [], '먼저')) }); await yearRoll(); await w(500); const b = [ROLL.y, D('영유치부').at, D('중고등부').ps.some(x => x[0] === 'w5' && x[6] === '중고등부'), G(K('장년부')).dept, snapYears()];
      const all = ME.all; ME.all = false; await Store.snapPut([snapRec('초등부', 2026, [], 'x')]); ME.all = all; return [up0, a, b, JSON.parse(G('photos/rep~snap|초등부|2026').json).at]; }""")
    ok('지난해의 모습은 새해로 넘기기 전에 서버에 부서마다 한 장씩: 남기지 못하면 넘기지도 않고, 먼저 남긴 분의 것을 덮지 않는다', q == [0, [0, 0, False], [2028, '먼저', True, '장년부', [2027]], 'x'], q)
    ok('새해 자동 진급은 서버의 시각까지 새해일 때 한 번만', r == [['초등부', '', ''], ['중고등부', '중1반', '2027'], None, True, True], r); c2.close(); page, ev = keep
    ctx.close()

    section('카카오톡 · 밴드 같은 앱 안의 브라우저: 구글 로그인 대신 바깥 브라우저로 열라고 안내')
    ctx = browser.new_context(viewport={'width': 390, 'height': 800}, user_agent='Mozilla/5.0 (Linux; Android 14; SM-S911N Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0 Mobile Safari/537.36 KAKAOTALK 10.4.5')
    ctx.route('**/fonts.googleapis.com/**', lambda r: r.fulfill(body='', content_type='text/css'))
    ctx.route('**/fonts.gstatic.com/**', lambda r: r.abort())
    ctx.route('https://www.gstatic.com/firebasejs/**', lambda r: r.fulfill(path=str(HERE / 'fake' / r.request.url.rsplit('/', 1)[1].split('?')[0]), content_type='text/javascript', headers={'access-control-allow-origin': '*'}))
    page = ctx.new_page()
    watch(page)
    page.goto(BASE + '/')
    page.wait_for_selector('#login-inapp:not([hidden]) a.btn')
    page.wait_for_function("() => document.activeElement && document.activeElement.matches('#login-inapp a.btn')")
    href = page.get_attribute('#login-inapp a.btn', 'href') or ''
    ok('카카오톡 안에서 열면 안내가 보이고, 바깥 브라우저로 여는 단추가 있다', page.is_visible('#login-inapp') and '카카오톡' in page.inner_text('#login-inapp') and href.startswith('kakaotalk://web/openExternal?url=') and page.is_visible('#login-copy'), href)
    ok('앱 안에서는 되지 않는 구글 단추를 숨기고 "크롬 · 사파리로 열기"에 먼저 초점 · 같은 안내를 되풀이하지 않는다(15차 발견 374)', not page.is_visible('#login-google') and page.evaluate("document.activeElement.matches('#login-inapp a.btn')") and '크롬이나 사파리' not in page.inner_text('#login-msg') and page.evaluate('window.__fakePopup === undefined && !(window.__fakeAuthState || {}).user'))
    ctx.close()
    browser.close()


with sync_playwright() as pw:
    try:
        run(pw)
    except Exception as e:   # 시험이 중간에 멈춘 경우
        FAILS.append('시험이 중간에 멈춤')
        print('  ✗ 시험이 중간에 멈춤:', str(e)[:1500])
ok('브라우저 오류가 없다', not ERRORS, ERRORS[:5])
print(f'\n{COUNT[0] - len(FAILS)} / {COUNT[0]} 통과' + ('' if FAILS else ' — ALL OK'))
sys.exit(1 if FAILS else 0)
