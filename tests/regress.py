#!/usr/bin/env python3
"""중앙성서교회 교적부 회귀 시험 — 브라우저를 띄워 실제로 눌러 본다.

    python -m http.server 8765 &          # 저장소 맨 위에서
    python tests/regress.py http://localhost:8765

1부  체험 모드(?demo=1, 가상 자료): 카드 적기 · 중복 알림 · 가정 정리 · 명단 · 현황 · 백업 · 가져오기
2부  로그인 + 서버 저장: 진짜 Firebase 대신 tests/fake/ 의 흉내를 끼워, 로그인 · 저장 · 다른 사람이 고친 것 받기 · 거절을 본다.
     (실제 서버에는 닿지 않는다. 이름 · 주소 · 전화는 모두 지어낸 것이다.)

환경 변수(없어도 됨)
    CBCS_CHROME  쓸 크롬 실행 파일.  없으면 playwright가 깐 chromium
    CBCS_XLSX    xlsx.full.min.js 의 로컬 사본.  없으면 인터넷(cdnjs)에서 받는다
"""
import base64, json, os, pathlib, struct, sys, tempfile
from playwright.sync_api import sync_playwright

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


# ───────────── 청지기(dBase III) 파일을 지어내기 ─────────────
def dbf(path, fields, rows):
    """fields: [(이름, 길이)], rows: [dict]. 글자는 CP949."""
    hl, rl = 32 + 32 * len(fields) + 1, 1 + sum(n for _, n in fields)
    out = bytearray(struct.pack('<BBBBIHH20x', 0x03, 105, 12, 1, len(rows), hl, rl))
    for nm, n in fields:
        out += nm.encode('ascii').ljust(11, b'\0') + b'C' + b'\0' * 4 + bytes([n, 0]) + b'\0' * 14
    out += b'\r'
    for r in rows:
        out += b' '
        for nm, n in fields:
            out += str(r.get(nm, '')).encode('cp949')[:n].ljust(n, b' ')
    out += b'\x1a'
    path.write_bytes(bytes(out))
    return str(path)


def make_cc4():
    sed = dbf(TMP / 'sed._DB', [('DNUM', 6), ('SNAME', 10), ('ADD', 60), ('HTEL', 14), ('SM', 40)], [
        {'DNUM': '1', 'SNAME': '청지하나', 'ADD': '가상시 청지구 청지로 1', 'HTEL': '02-555-0001', 'SM': '세대 메모'},
        {'DNUM': '2', 'SNAME': '청지넷', 'ADD': '가상시 청지구 청지로 2'}])
    F = [('DNUM', 6), ('NAME', 10), ('GOAN', 8), ('SEX', 2), ('BIRTH', 8), ('SUN', 2), ('D_DAY', 8), ('SDAY', 8), ('JIGB1', 10), ('JIGB2', 12), ('SIN01', 14),
         ('GV', 8), ('GU', 10), ('SIN', 4), ('QINDO', 10), ('JIG', 12), ('GIGOAN', 14), ('S_CH', 14), ('JCH', 14), ('M1', 30), ('BAI', 10)]
    sindo = dbf(TMP / 'sindo._DB', F, [
        {'DNUM': '1', 'NAME': '청지하나', 'GOAN': '세대주', 'SEX': '남', 'BIRTH': '58.03.12', 'SUN': '음', 'D_DAY': '99.05.02', 'SDAY': '80.04.06', 'JIGB1': '장로', 'JIGB2': '재정부',
         'SIN01': '010-0000-1111', 'GV': '1교구', 'GU': '3구역', 'SIN': '세례', 'QINDO': '김인도', 'JIG': '회사원', 'GIGOAN': '남전도회', 'S_CH': '옛교회', 'JCH': '먼교회', 'M1': '메모', 'BAI': '청지두리'},
        {'DNUM': '1', 'NAME': '청지두리', 'GOAN': '배우자', 'SEX': '여', 'BIRTH': '60.07.08', 'JIGB1': '권사', 'SIN': '세례', 'GIGOAN': '여전도회'},
        {'DNUM': '1', 'NAME': '청지세나', 'GOAN': '자', 'SEX': '여', 'BIRTH': '03.05.06', 'SIN': '유아', 'GIGOAN': '초등부'},
        {'DNUM': '2', 'NAME': '청지넷', 'GOAN': '세대주', 'SEX': '남', 'BIRTH': '20.01.01', 'JIGB1': '집사'}])
    sinbaq = dbf(TMP / 'sinbaq._DB', [('DNUM', 6), ('SBDATE', 8), ('SBMAN', 10), ('SBWHY', 10), ('SMEMO', 40), ('SBBIBL', 12), ('SBSONG', 6)], [
        {'DNUM': '1', 'SBDATE': '04.03.10', 'SBMAN': '담임목사', 'SBWHY': '대심방', 'SMEMO': '가정 예배', 'SBBIBL': '시 23', 'SBSONG': '301'}])
    return [sed, sindo, sinbaq]


OLD_HEAD = ['그룹', '그룹직책', '이름', '성별', '생년', '월', '일', '양/음', '나이', '교회직분', '신앙세대주', '세대주와의관계', '전화번호', '이메일', '핸드폰', '지번 주소', '우편번호', '신급', '집례일', '인도자',
            '최근심방일', '가족관계(나이,전체)', '배우자', '배우자연락처', '배우자직분', '배우자 교인구분', '부(연락처)', '모(연락처)', '최근연간메모', '특이사항', '최초입력일', '최종수정일']


def old_rows(a):
    """교회가 예전에 쓰던 교적 엑셀의 칸 이름 그대로. a = 이름 앞 글자(겹치지 않게)."""
    R = lambda **k: [k.get(h, '') for h in OLD_HEAD]
    return [
        R(**{'그룹': '3구역', '그룹직책': '구역장', '이름': a + '하나', '성별': '남', '생년': '1960', '월': '3', '일': '5', '양/음': '양', '나이': '66', '교회직분': '장로', '신앙세대주': a + '하나', '세대주와의관계': '본인',
             '전화번호': '233334444', '이메일': 'a@example.com', '핸드폰': '1012345678', '지번 주소': '가상시 엑셀구 엑셀로 10', '우편번호': '12345', '신급': '세례', '집례일': '1980-04-06', '인도자': '김인도',
             '최근심방일': '2021-05-06', '가족관계(나이,전체)': '처(64) 자(30)', '배우자': a + '두리', '배우자연락처': '01022223333', '배우자직분': '권사', '배우자 교인구분': '교인', '최근연간메모': '메모A', '특이사항': '특이A',
             '최초입력일': '2015-01-02', '최종수정일': '2021-06-07'}),
        R(**{'그룹': '3구역', '이름': a + '두리', '성별': '여', '생년': '1962', '월': '7', '일': '8', '양/음': '음', '교회직분': '권사', '신앙세대주': a + '하나', '세대주와의관계': '처', '핸드폰': '01022223333',
             '지번 주소': '가상시 엑셀구 엑셀로 10', '신급': '세례'}),
        R(**{'그룹': '청년1부', '그룹직책': '회장', '이름': a + '세나', '성별': '여', '생년': '1996', '월': '1', '일': '2', '양/음': '양', '교회직분': '성도', '신앙세대주': a + '하나', '세대주와의관계': '자', '핸드폰': '01033334444',
             '부(연락처)': a + '하나 010-1111-2222', '모(연락처)': a + '두리'}),
        R(**{'그룹': '5구역', '이름': a + '네모', '성별': '남', '생년': '1975', '교회직분': '집사', '신앙세대주': a + '네모', '세대주와의관계': '본인', '핸드폰': '01044445555', '지번 주소': '가상시 엑셀구 다른로 3', '신급': '학습',
             '배우자': a + '배우', '배우자연락처': '01055556666', '배우자 교인구분': '비교인'}),
        R(**{'그룹': '중고등부', '이름': a + '다섯', '성별': '남', '생년': '2010', '월': '4', '일': '4', '지번 주소': '가상시 엑셀구 학생로 9', '부(연락처)': a + '아빠 01066667777', '모(연락처)': '010-7777-8888'}),
    ]


def run(pw):
    kw = {'args': ['--no-sandbox']}
    if os.environ.get('CBCS_CHROME'):
        kw['executable_path'] = os.environ['CBCS_CHROME']
    browser = pw.chromium.launch(**kw)

    def new_ctx():
        ctx = browser.new_context(viewport={'width': 1440, 'height': 900}, accept_downloads=True)
        ctx.add_init_script('window.print = () => { window.__printed = (window.__printed || 0) + 1; };')
        ctx.route('**/fonts.googleapis.com/**', lambda r: r.fulfill(body='', content_type='text/css'))
        ctx.route('**/fonts.gstatic.com/**', lambda r: r.abort())
        if os.environ.get('CBCS_XLSX'):
            ctx.route('**/xlsx.full.min.js', lambda r: r.fulfill(path=os.environ['CBCS_XLSX'], content_type='text/javascript'))
        return ctx

    def watch(page):
        page.on('pageerror', lambda e: ERRORS.append('pageerror: ' + str(e)))
        page.on('console', lambda m: ERRORS.append('console: ' + m.text) if m.type == 'error' and 'fonts.' not in m.text and 'ERR_FAILED' not in m.text else None)

    # ══════════════ 1부: 체험 모드 ══════════════
    ctx = new_ctx()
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
    ok('이름은 "중앙성서교회 교적부"', page.title() == '중앙성서교회 교적부' and page.inner_text('.brand').split() == ['중앙성서교회', '교적부'], page.title())
    ok('체험판 띠가 보이고 로그아웃 단추는 숨는다', page.is_visible('#demo-bar') and not page.is_visible('#logout'))
    ok('위쪽에 재적 · 가정 수가 보인다', page.inner_text('#top-info') == f"재적 {c0['a']}명 · {c0['h']}가정", page.inner_text('#top-info'))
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
    ok('종이 카드의 칸이 순서대로 있다', ev("[...document.querySelectorAll('.paper .kc > span')].map(s => s.firstChild.textContent).join(',')")
       == '번호,작성일,교구,구역(속),이름,한문,성별,생년월일,휴대폰,주거환경,신급,직분,전화(집),E-mail,봉사기관,주소,신앙경력,직장,☎,취미,학력,인도자')
    ok('가족사항 칸이 종이와 같다', ev("[...document.querySelectorAll('.fam thead th')].map(s => s.textContent).filter(Boolean).join(',')") == '이름,관계,성별,생년월일,음양,신급,직분,직업,학력,종교,휴대폰,기타')
    page.fill('#q', '')

    section('새 카드: 종이 카드를 보고 자판으로만 옮겨 적기')
    new_card()
    ok('새 카드를 열면 번호 칸에 깜빡이가 있다', fkey() == 'no', fkey())
    seq = [('no', '9001'), ('made', '100307'), ('parish', '2교구'), ('group', '7구역'), ('name', '가나다'), ('hanja', ''), ('sex', 'ㄴ'), ('birth', '650312'), ('phone', '01012345678'), ('housing', '자가'),
           ('faith', '세례'), ('office', '집사'), ('tel', '023334444'), ('email', 'test@example.com'), ('service', '찬양대'), ('address', '가상시 시험구 시험로 1'), ('career', '세례 1990'),
           ('job', '회사원'), ('jobTel', ''), ('hobby', '등산'), ('edu', '대졸'), ('guide', '나인도')]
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
    ok('전화번호에 줄표가 들어간다', page.input_value(own('phone')) == '010-1234-5678' and page.input_value('#pane-card [data-b="h|tel"]') == '02-333-4444')
    ok('생년월일을 적으면 소속이 짐작된다', page.input_value(own('dept')) == '장년부', page.input_value(own('dept')))
    ok('인도자 다음은 가족사항 첫 줄', fkey() == 'name' and ev("!!document.activeElement.closest('.fam')"))
    row = '.fam tbody tr:nth-child(%d) [data-b$="|%s"]'
    page.keyboard.type('라마바')
    for k, v in [('rel', '배우자'), ('sex', 'ㅇ'), ('birth', '680505'), ('religion', '불교'), ('phone', '01087654321')]:
        setv(row % (1, k), v)
    ok('가족 줄도 ㅇ → 여, 날짜 맞춤', page.input_value(row % (1, 'sex')) == '여' and page.input_value(row % (1, 'birth')) == '1968-05-05')
    page.focus(row % (1, 'name'))
    page.keyboard.press('Enter')
    ok('마지막 가족 줄에서 Enter를 치면 새 줄이 생긴다', page.locator('.fam tbody tr').count() == 2 and ev("document.activeElement.closest('tr') === document.querySelectorAll('.fam tbody tr')[1]"))
    page.keyboard.type('가아들')
    setv(row % (2, 'rel'), '아들')
    setv(row % (2, 'birth'), '20150909')
    ok('새 카드에는 심방카드 빈 줄이 미리 있다', page.locator('.vis tbody tr').count() == 1)
    vis = '.vis tbody tr:nth-child(%d) [data-b$="|%s"]'
    for k, v in [('date', '20240310'), ('by', '김목사'), ('bible', '시 23'), ('hymn', '301'), ('text', '가정 예배를 드림'), ('pray', '자녀의 믿음')]:
        setv(vis % (1, k), v)
    ok('Ctrl+S로 저장', save())
    r = ev("""(() => { const p = DB.people.find(x => x.no === '9001'); if (!p) return null; const h = IDX.house.get(p.hid);
        return {p, h, fam: famOf(p.hid).map(x => [x.name, x.rel, x.sex, x.birth, x.status, x.dept, x.religion, x.phone]), vis: IDX.vis.get(p.hid) || [], editing: S.editing}; })()""")
    ok('저장된 카드가 있다', bool(r))
    if r:
        p = r['p']
        ok('카드 주인의 칸이 그대로 저장된다', [p['made'], p['parish'], p['group'], p['name'], p['sex'], p['birth'], p['phone'], p['faith'], p['office'], p['email'], p['service'], p['career'], p['job'], p['hobby'], p['edu'], p['guide'], p['rel'], p['dept'], p['status']]
           == ['2010-03-07', '2교구', '7구역', '가나다', '남', '1965-03-12', '010-1234-5678', '세례', '집사', 'test@example.com', '찬양대', '세례 1990', '회사원', '등산', '대졸', '나인도', '세대주', '장년부', '재적'], p)
        ok('주소 · 집 전화 · 주거환경은 가정에 저장된다', [r['h']['address'], r['h']['tel'], r['h']['housing']] == ['가상시 시험구 시험로 1', '02-333-4444', '자가'], r['h'])
        ok('종교가 다른 가족은 비교인으로 들어간다', r['fam'][1] == ['라마바', '배우자', '여', '1968-05-05', '비교인', '', '불교', '010-8765-4321'], r['fam'])
        ok('자녀는 나이로 소속이 정해진다', r['fam'][2][:2] == ['가아들', '아들'] and r['fam'][2][5] == '초등부', r['fam'])
        ok('심방카드 줄이 저장된다', len(r['vis']) == 1 and [r['vis'][0][k] for k in ('date', 'by', 'bible', 'hymn', 'text', 'pray')] == ['2024-03-10', '김목사', '시 23', '301', '가정 예배를 드림', '자녀의 믿음'], r['vis'])
        ok('저장하면 읽기 화면으로 돌아온다', not r['editing'] and page.locator('.card.ro').count() == 1)
    c1 = counts()
    ok('재적은 2명(비교인 빼고), 가정은 1 늘었다', c1['a'] == c0['a'] + 2 and c1['h'] == c0['h'] + 1 and c1['p'] == c0['p'] + 3, (c0, c1))
    ok('위쪽 숫자도 따라 바뀐다', page.inner_text('#top-info') == f"재적 {c1['a']}명 · {c1['h']}가정")
    page.reload()
    page.wait_for_selector('#app:not([hidden])')
    ok('새로고침해도 남아 있다(체험: 이 브라우저)', ev("DB.people.some(p => p.no === '9001')"))

    section('저장하고 다음 카드 · 번호 겹침 · 버리기')
    new_card()
    ok('다음 번호를 알려 준다', page.get_attribute(own('no'), 'placeholder') == '다음 9002')
    page.keyboard.type('9002')
    setv(own('name'), '다음사람')
    page.keyboard.press('Control+Enter')
    ok('Ctrl+Enter: 저장하고 바로 새 카드', toast('저장했습니다.') and ev("S.editing && S.draft.isNew && !S.dirty") and fkey() == 'no' and ev("DB.people.some(p => p.no === '9002' && p.name === '다음사람')"))
    page.keyboard.type('9001')
    setv(own('name'), '번호겹침')
    page.keyboard.press('Control+s')
    ok('이미 쓰는 번호는 막는다', toast('번호 9001') and ev('S.editing'))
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

    section('교육부 명단의 자녀: 부모 카드를 적을 때 가족사항으로 데려오기')
    k = ev("(() => { const p = DB.people.find(p => /모: /.test(p.note)); return {hid: p.hid, mom: p.note.match(/모: (\\S+)/)[1], n: famOf(p.hid).length}; })()")
    cB = counts()
    new_card()
    page.focus(own('name'))
    page.keyboard.type(k['mom'])   # 이름을 치고 곧바로 띠의 단추를 누른다(다른 칸을 거치지 않고)
    page.wait_for_selector('[data-act="adopt-kids"]')
    ok('부모 이름을 적으면 자녀가 있다고 알려 준다', '교육부 명단에 자녀로' in page.inner_text('#k-hint'))
    page.click('[data-act="adopt-kids"]')
    ok('자녀가 가족사항 줄로 들어온다(맨 아래 빈 줄은 그대로)', page.locator('.fam tbody tr').count() == k['n'] + 1 and page.input_value('.fam tbody tr:last-child [data-b$="|name"]') == '')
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
    setv(row % (1, 'rel'), '아들')
    page.keyboard.press('Control+s')
    page.wait_for_selector('#modal:not([hidden])')
    ok('가족 줄에 이미 있는 사람을 적으면 묻는다', modal_title() == '가족 가운데 이미 있는 사람이 있습니다')
    modal('이 가정으로 옮겨 오기')
    ok('옮겨 오면 저장된다', toast('저장했습니다.'))
    cC2 = counts()
    ok('한 사람이 두 번 생기지 않는다', cC2['p'] == cC['p'] + 1 and ev("(p => p.hid === S.hid && p.rel === '아들')(IDX.person.get('%s'))" % y['id']) and ev("DB.people.filter(p => p.name === '%s' && p.birth === '%s').length" % (y['name'], y['birth'])) == 1, (cC, cC2))

    section('고치기 · 다른 곳으로 갈 때 묻기 · 심방 기록')
    open_person(ev("DB.people.find(p => p.no === '9001').id"))
    ok('수정을 누르기 전에는 고칠 수 없다', ev("document.querySelector('.card [data-b$=\"|hobby\"]').readOnly"))
    page.click('[data-act="edit"]')
    ok('고칠 때 가족사항 맨 아래에 빈 줄이 하나 있다', page.locator('.fam tbody tr').count() == 3 and page.input_value('.fam tbody tr:last-child [data-b$="|name"]') == '')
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
    r = ev("(() => { const p = DB.people.find(x => x.no === '9001'); return {hobby: p.hobby, n: famOf(p.hid).length, vis: (IDX.vis.get(p.hid) || []).map(v => [v.date, v.text, 'auto' in v])}; })()")
    ok('고친 것이 저장되고 빈 가족 줄은 사라진다', r['hobby'] == '탁구' and r['n'] == 3, r)
    ok('심방: 내용이 있는 줄 · 날짜만 적은 줄은 남고, 오래된 것부터 놓인다', r['vis'] == [['2024-03-10', '가정 예배를 드림', False], ['2025-06-01', '', False], [ev('today()'), '전화 심방', False]], r['vis'])
    page.click('[data-act="edit"]')
    page.click('[data-act="add-visit"]')
    page.keyboard.press('Control+s')
    toast('저장했습니다.')
    ok('오늘 날짜만 들어간 빈 심방 줄은 저장되지 않는다', ev("(IDX.vis.get(S.hid) || []).length") == 3)
    page.click('.fam tbody tr:nth-child(2)')
    ok('가족 줄을 누르면 그 사람의 카드가 된다', page.inner_text('#card-title') == '가아들' and ev("[...document.querySelectorAll('.fam tbody [data-b$=\"|name\"]')].map(e => e.value).join()") == '가나다,라마바')

    section('인쇄')
    page.click('[data-act="print-card"]')
    page.wait_for_function('() => window.__printed >= 1')
    html = page.inner_html('#print')
    ok('교인기록카드 + 심방카드가 인쇄 꼴로 만들어진다', '교인기록카드' in html and '심방카드' in html and '가아들' in html and '가정 예배를 드림' in html)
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
    modal('합치기')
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
    ok('전체 명단은 재적만', page.inner_text('#r-foot').startswith(f"{c['a']}명"), page.inner_text('#r-foot'))
    page.click('[data-act="r-preset"][data-k="todo"]')
    n_todo = ev("DB.people.filter(p => p.status === '재적' && !p.no).length")
    ok('"번호 없는 카드" = 종이 카드와 아직 맞추지 않은 사람', page.inner_text('#r-foot').startswith(f'{n_todo}명') and n_todo > 0, page.inner_text('#r-foot'))
    page.click('[data-act="r-preset"][data-k="out"]')
    ok('"비교인 가족"에 방금 넣은 배우자가 있다', '라마바' in page.inner_text('#r-table'))
    page.click('[data-act="r-preset"][data-k="gone"]')
    ok('"이명·별세·제적"', page.locator('#r-table tbody tr').count() == ev("DB.people.filter(p => GONE.includes(p.status)).length"))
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
    page.select_option('#bk-key', 'group')
    page.fill('#bk-val', '시험 목장')
    page.click('[data-act="r-bulk"]')
    modal('바꾸기')
    ok('한꺼번에 바꾸기', toast('2명을 바꿨습니다') and ev("DB.people.filter(p => p.group === '시험 목장').length") == 2)
    page.click('[data-act="r-print"]')
    page.wait_for_function("() => document.querySelector('#print').innerHTML.includes('plist')")
    ok('명단 인쇄', '전체 명단 (청년부)' in page.inner_text('#print') or '전체 명단 (청년부)' in page.inner_html('#print'))
    ev("window.dispatchEvent(new Event('afterprint'))")
    with page.expect_download() as d:
        page.click('[data-act="r-xlsx"]')
    fn = d.value.suggested_filename
    ok('엑셀로 받기', fn.startswith('교적부 전체 명단 (청년부)') and fn.endswith(('.xlsx', '.csv')), fn)
    print(f'    (받은 파일: {fn})')
    page.click('[data-act="r-cards"]')
    if page.is_visible('#modal'):
        modal('인쇄')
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
    ok('재적 · 가정 · 세례교인 수', tiles[:3] == [str(c['a']), str(ev("new Set(DB.people.filter(p => p.status === '재적').map(p => p.hid)).size")), str(ev("DB.people.filter(p => p.status === '재적' && BAPTIZED.includes(p.faith)).length"))], tiles)
    ok('소속별 합계가 재적과 같다', ev("statsData().dept.reduce((s, r) => s + r.n, 0)") == c['a'])
    page.click('[data-act="s-print"]')
    page.wait_for_function("() => document.querySelector('#print').innerHTML.includes('교세 현황')")
    ok('현황 인쇄', True)
    ev("window.dispatchEvent(new Event('afterprint'))")

    section('자료: 백업 · 목록 · 모두 지우기 · 불러오기')
    page.click('.tab[data-view="data"]')
    page.fill('#ls-depts', ev("DB.lists.depts.join(', ')") + ', 새가족부')
    page.click('[data-act="d-lists"]')
    ok('고르는 목록 고치기', toast('목록을 저장했습니다') and ev("DB.lists.depts.includes('새가족부')"))
    with page.expect_download() as d:
        page.click('[data-act="d-backup"]')
    bpath = TMP / 'backup.json'
    d.value.save_as(str(bpath))
    b = json.loads(bpath.read_text(encoding='utf-8'))
    c = counts()
    ok('백업 파일에 모두 들어 있다', b.get('kind') == 'cbcs-gyojeok-backup' and b.get('v') == 2 and [len(b['db'][k]) for k in ('houses', 'people', 'visits')] == [c['h'], c['p'], c['v']] and '새가족부' in b['db']['lists']['depts'])
    ok('백업 파일 이름', d.value.suggested_filename == f"중앙성서교회 교적부 백업 {ev('today()')}.json", d.value.suggested_filename)
    ok('마지막 백업 날짜가 보인다', ev('today()') in page.inner_text('.panels .panel:first-child'))
    page.click('[data-act="d-wipe"]')
    ok('모두 지우기는 글자를 적어야 눌린다', page.is_disabled('#wipe-go'))
    page.fill('#wipe-in', '모두 지우기')
    page.click('#wipe-go')
    ok('모두 지우기', toast('모두 지웠습니다') and counts() == {'h': 0, 'p': 0, 'a': 0, 'v': 0})
    page.click('.tab[data-view="card"]')
    ok('빈 교적부는 무엇을 할지 알려 준다', '아직 카드가 없습니다' in page.inner_text('#pane-card'))
    v1 = {'kind': 'cbcs-gyojeok-backup', 'v': 1, 'saved': '2026-12-16T00:00:00.000Z', 'db': {
        'houses': [{'id': 'h1', 'no': '12', 'made': '2001-02-03', 'address': '가상시 옛구 옛길 1', 'tel': '', 'note': '가정 메모'}],
        'people': [{'id': 'p1', 'hid': 'h1', 'ord': 0, 'rel': '세대주', 'name': '옛사람', 'sex': '남', 'birth': '1950-01-01', 'regDate': '2001-02-03', 'bapDate': '1970-04-05', 'bapChurch': '옛교회', 'status': '재적'}],
        'visits': [{'id': 'v1', 'hid': 'h1', 'date': '2020-01-01', 'kind': '대심방', 'text': '내용'}], 'lists': {}}}
    (TMP / 'v1.json').write_text(json.dumps(v1, ensure_ascii=False), encoding='utf-8')
    page.click('.tab[data-view="data"]')
    page.set_input_files('#d-restore', str(TMP / 'v1.json'))
    page.wait_for_selector('#rs-go')
    page.click('#rs-go')
    modal('바꾸기')
    ok('첫 시제품의 백업도 지금 짜임으로 바꿔 넣는다', toast('백업 내용으로 바꿨습니다') and ev("(p => p.no === '12' && p.made === '2001-02-03' && p.career.includes('세례 1970-04-05 옛교회') && p.note.includes('가정 메모') && DB.visits[0].text === '[대심방] 내용')(DB.people[0])"), ev('DB.people[0]'))
    page.set_input_files('#d-restore', str(bpath))
    page.wait_for_selector('#rs-go')
    ok('불러오기 전에 몇 가정 · 몇 명인지 보여 준다', f"{c['h']}가정 · {c['p']}명" in page.inner_text('#pv-restore'))
    page.click('#rs-go')
    ok('지금 자료가 있으면 먼저 백업 받을지 묻는다', page.locator('#modal').get_by_role('button', name='지금 것을 백업 받고 바꾸기', exact=True).count() == 1)
    modal('그냥 바꾸기')
    ok('백업으로 되돌리기', toast('백업 내용으로 바꿨습니다') and counts() == c and ev("DB.people.some(p => p.no === '9001') && DB.lists.depts.includes('새가족부')"), counts())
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
    ok('본인 → 세대주, 생년/월/일 → 생년월일, 교회직분 · 그룹 · 그룹직책', [a['rel'], a['birth'], a['office'], a['group'], a['service'], a['dept'], a['faith'], a['guide'], a['made'], a['email']]
       == ['세대주', '1960-03-05', '장로', '3구역', '구역장', '장년부', '세례', '김인도', '2015-01-02', 'a@example.com'], a)
    ok('엑셀이 앞의 0을 떼어 버린 전화번호를 되살린다(핸드폰 · 집 전화)', a['phone'] == '010-1234-5678' and g['h1']['tel'] == '02-3333-4444' and g['h1']['address'] == '가상시 엑셀구 엑셀로 10', (a['phone'], g['h1']))
    ok('집례일 → 신앙경력, 메모 · 특이사항 · 가족관계 → 기타', a['career'] == '세례 1980-04-06' and all(t in a['note'] for t in ('메모A', '특이A', '가족관계: 처(64) 자(30)')), (a['career'], a['note']))
    ok('최근심방일 → 심방카드 한 줄', g['vis'] == ['2021-05-06'], g['vis'])
    ok('양/음', o['엑셀두리']['lunar'] is True and a['lunar'] is False)
    ok('청년 그룹은 청년부, 부 · 모가 이미 가족이면 따로 만들지 않는다', o['엑셀세나']['dept'] == '청년부' and o['엑셀세나']['service'] == '회장' and '부:' not in o['엑셀세나']['note'], o['엑셀세나'])
    b2 = o['엑셀배우']
    ok('배우자 칸에만 있는 사람은 가족사항 줄(비교인)로', g['fam4'] == ['엑셀네모', '엑셀배우'] and [b2['rel'], b2['sex'], b2['status'], b2['phone'], b2['dept']] == ['배우자', '여', '비교인', '010-5555-6666', ''], b2)
    ok('태어난 해만 있어도 받는다', o['엑셀네모']['birth'] == '1975' and o['엑셀네모']['dept'] == '장년부', o['엑셀네모'])
    d5, pa = o['엑셀다섯'], o['엑셀아빠']
    ok('부(연락처) → 가족사항 줄, 이름 없는 모 연락처 → 기타', g['fam5'] == ['엑셀다섯', '엑셀아빠'] and [pa['rel'], pa['sex'], pa['status'], pa['phone']] == ['부', '남', '비교인', '010-6666-7777'] and '모: 010-7777-8888' in d5['note'] and d5['dept'] == '중고등부', (d5, pa))
    page.click('.tab[data-view="data"]')
    page.fill('#d-paste', tsv)
    page.wait_for_selector('#pv-xls [data-go]')
    page.click('#pv-xls [data-go]')
    toast('가져왔습니다')
    ok('같은 명단을 또 가져와도 생년월일까지 같은 사람은 늘지 않는다', ev("['엑셀하나', '엑셀두리', '엑셀세나', '엑셀다섯'].every(n => DB.people.filter(p => p.name === n).length === 1)"))
    page.click('.tab[data-view="data"]')
    page.fill('#d-paste', '성명 없음\t주소\n가\t나')
    page.wait_for_selector('#pv-xls .pv.w')
    ok('이름 칸이 없으면 알려 준다', '"이름" 칸을 찾지 못했습니다' in page.inner_text('#pv-xls'))
    page.fill('#d-paste', '')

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
        page.click('#pv-xls [data-go]')
        toast('가져왔습니다')
        a = ev("(() => { const p = DB.people.find(p => p.name === '파일하나'); return {p, tel: IDX.house.get(p.hid).tel, vis: (IDX.vis.get(p.hid) || []).map(v => v.date)}; })()")
        ok('숫자 · 날짜로 들어 있는 칸도 맞게 읽는다', [a['p']['birth'], a['p']['phone'], a['tel'], a['p']['career'], a['p']['made'], a['vis']] == ['1960-03-05', '010-1234-5678', '02-3333-4444', '세례 1980-04-06', '2015-01-02', ['2021-05-06']], a)
        with page.expect_download() as d:
            page.click('.tab[data-view="data"]')
            page.click('[data-act="d-template"]')
        ok('빈 양식 받기', d.value.suggested_filename == '교적부 명단 양식.xlsx', d.value.suggested_filename)

    section('청지기 파일 가져오기')
    page.click('.tab[data-view="data"]')
    c = counts()
    page.set_input_files('#d-cc4', make_cc4())
    page.wait_for_selector('#pv-cc4 [data-go]')
    pv = page.inner_text('#pv-cc4')
    ok('미리 보기: 2가정 · 4명 · 심방 1건, 두 자리 연도 짐작을 알려 준다', '2가정 · 4명' in pv and '심방 기록 1건' in pv and '1900년대로 짐작한 사람이 1명' in pv, pv[:300])
    page.click('#pv-cc4 [data-go]')
    toast('가져왔습니다')
    g = ev("""(() => { const P = n => DB.people.find(p => p.name === n), a = P('청지하나'); return {a, b: P('청지두리'), k: P('청지세나'), d: P('청지넷'), h: IDX.house.get(a.hid), vis: IDX.vis.get(a.hid) || [], fam: famOf(a.hid).map(p => p.name)}; })()""")
    a = g['a']
    ok('한글이 깨지지 않고 가족이 묶인다', g['fam'] == ['청지하나', '청지두리', '청지세나'] and g['h']['address'] == '가상시 청지구 청지로 1' and g['h']['tel'] == '02-555-0001', (g['fam'], g['h']))
    ok('두 자리 날짜 · 음력 · 직분 · 교구 · 구역', [a['birth'], a['lunar'], a['made'], a['office'], a['parish'], a['group'], a['faith'], a['guide'], a['phone'], a['dept']] == ['1958-03-12', True, '1999-05-02', '장로', '1교구', '3구역', '세례', '김인도', '010-0000-1111', '장년부'], a)
    ok('세례일 · 전 교회는 신앙경력, 봉사기관', '세례 1980-04-06 옛교회' in a['career'] and '전 교회 먼교회' in a['career'] and '남전도회' in a['service'] and '재정부' in a['service'], (a['career'], a['service']))
    ok('가족인 배우자 이름은 기타에서 뺀다, 세대 메모는 붙인다', '배우자' not in a['note'] and '메모' in a['note'] and '세대 메모' in a['note'], a['note'])
    ok('자녀: 03 → 2003년, 유아 → 유아세례, 초등부', [g['k']['birth'], g['k']['faith'], g['k']['dept']] == ['2003-05-06', '유아세례', '초등부'], g['k'])
    ok('세대주: 20 → 1920년(자료에 적힌 마지막 해보다 뒤에 태어날 수는 없다)', g['d']['birth'] == '1920-01-01', g['d']['birth'])
    ok('심방 기록', len(g['vis']) == 1 and [g['vis'][0][k] for k in ('date', 'by', 'bible', 'hymn', 'text')] == ['2004-03-10', '담임목사', '시 23', '301', '[대심방] 가정 예배'], g['vis'])
    ok('가정 2 · 사람 4', counts()['h'] == c['h'] + 2 and counts()['p'] == c['p'] + 4)

    section('교육부 명단(예전 CBCS 백업 파일) 옮겨 오기 · 가정 합치기 도우미')
    legacy = {'depts': {
        'kinder': {'students': [{'name': '옮김막내', 'sex': '여', 'birth': '2021-02-03', 'classId': '사랑반', 'mother': '옮김엄마', 'siblings': ['옮김첫째'], 'guardianPhone': '01000001234', 'guardianRel': '모'}]},
        'elem': {'students': [{'name': '옮김첫째', 'sex': '남', 'birth': '2016-05-06', 'classId': '3학년', 'address': '가상시 옮김구 옮김로 5', 'mother': '옮김엄마', 'faith': '유아세례', 'school': '새봄초등학교'},
                              {'name': '옮김진급', 'sex': '남', 'birth': '2013-01-01', 'classId': '6학년', 'status': 'left', 'leftKind': '진급'}]},
        'youth': {'students': [{'name': '옮김진급', 'sex': '남', 'birth': '2013-01-01', 'classId': '중1'}]},
        'young': {'students': [{'name': '옮김청년', 'sex': '여', 'birth': '1999-09-09', 'classId': '믿음 목장', 'phone': '01000005678', 'faith': '세례', 'faithYear': 2015}]}}}
    (TMP / 'legacy.txt').write_text(json.dumps(legacy, ensure_ascii=False), encoding='utf-8')
    c = counts()
    page.set_input_files('#d-cbcs', str(TMP / 'legacy.txt'))
    page.wait_for_selector('#pv-cbcs [data-go]')
    pv = page.inner_text('#pv-cbcs')
    ok('미리 보기: 3가정 · 4명, 두 부서에 있던 사람은 한 번만', '3가정 · 4명' in pv and '1명은 한 번만' in pv and '심방 카드' in pv, pv[:300])
    page.click('#pv-cbcs [data-go]')
    toast('가져왔습니다')
    g = ev("""(() => { const P = n => DB.people.find(p => p.name === n); return {a: P('옮김첫째'), b: P('옮김막내'), j: P('옮김진급'), y: P('옮김청년'), same: P('옮김첫째').hid === P('옮김막내').hid, addr: IDX.house.get(P('옮김막내').hid).address}; })()""")
    ok('형제자매는 한 가정, 부모 이름은 기타', g['same'] and g['addr'] == '가상시 옮김구 옮김로 5' and '모: 옮김엄마' in g['a']['note'] and '보호자 010-0000-1234 (모)' in g['b']['note'], g)
    ok('반 · 소속 · 관계 · 학교', [g['a']['dept'], g['a']['group'], g['a']['rel'], g['a']['job'], g['a']['faith'], g['b']['dept'], g['b']['rel']] == ['초등부', '3학년', '아들', '새봄초등학교', '유아세례', '영유치부', '딸'], (g['a'], g['b']))
    ok('진급한 학생은 지금 부서로 한 번만, 청년은 세대주', g['j']['dept'] == '중고등부' and g['j']['status'] == '재적' and [g['y']['dept'], g['y']['rel'], g['y']['career'], g['y']['phone']] == ['청년부', '세대주', '세례 2015', '010-0000-5678'], (g['j'], g['y']))
    page.click('.tab[data-view="card"]')
    new_card()
    setv(own('name'), '옮김엄마')
    setv(own('birth'), '850505')
    ok('부모 카드를 따로 저장(데려오지 않고)', save())
    page.click('.tab[data-view="data"]')
    page.click('[data-act="d-cands"]')
    ok('합치기 도우미가 자녀 가정 → 부모 가정을 찾아 준다', '옮김첫째 가정' in page.inner_text('#pv-cands') and '옮김엄마 가정' in page.inner_text('#pv-cands'), page.inner_text('#pv-cands')[:200])
    page.locator('#pv-cands .cand', has_text='옮김엄마 가정').locator('[data-act="d-merge"]').click()
    ok('합치기', toast('합쳤습니다') and ev("famOf(DB.people.find(p => p.name === '옮김엄마').hid).map(p => p.name).join()") == '옮김엄마,옮김첫째,옮김막내')

    section('체험 자료 되돌리기')
    page.click('#demo-reset')
    modal('처음으로')
    ok('처음으로 되돌리기', toast('처음으로 되돌렸습니다') and counts() == c0, counts())
    ctx.close()

    # ══════════════ 2부: 로그인 + 서버 저장(가짜 Firebase) ══════════════
    section('로그인 · 서버 저장 (가짜 Firebase)')
    ctx = new_ctx()
    ctx.route('https://www.gstatic.com/firebasejs/**', lambda r: r.fulfill(path=str(HERE / 'fake' / r.request.url.rsplit('/', 1)[1].split('?')[0]), content_type='text/javascript', headers={'access-control-allow-origin': '*'}))
    seed = {'depts/kinder/students/s1': {'name': '서버막내', 'sex': '여', 'birth': '2020-03-04', 'classId': '기쁨반', 'father': '서버아빠'},
            'depts/elem/students/s2': {'name': '서버첫째', 'sex': '남', 'birth': '2015-06-07', 'classId': '4학년', 'siblings': ['서버막내']}}
    ctx.add_init_script("if (!localStorage.getItem('fake-fs')) localStorage.setItem('fake-fs', %s);" % json.dumps(json.dumps(seed, ensure_ascii=False)))
    page = ctx.new_page()
    watch(page)
    ev = page.evaluate
    page.goto(BASE + '/')
    page.wait_for_selector('#login-pw:not([disabled])')
    ok('로그인 전에는 화면이 비어 있다', page.is_visible('#login') and not page.is_visible('#app') and page.inner_html('#main') == '')
    page.click('#login-go')
    ok('비밀번호를 비우면 알려 준다', '비밀번호를 적어 주세요' in page.inner_text('#login-msg'))
    page.fill('#login-pw', 'wrong-password')
    page.click('#login-go')
    page.wait_for_function("() => document.querySelector('#login-msg').textContent.includes('맞지 않습니다')")
    ok('틀린 비밀번호', page.inner_text('#login-msg') == '비밀번호가 맞지 않습니다.' and not page.is_visible('#app'))
    ev('__fake.deny = true')
    page.fill('#login-pw', 'correct-horse')
    page.click('#login-go')
    page.wait_for_function("() => document.querySelector('#login-msg').textContent.includes('권한')")
    ok('규칙을 아직 올리지 않았으면 그렇다고 알려 준다', '자료를 읽을 권한이 없습니다' in page.inner_text('#login-msg') and not page.is_visible('#app') and ev('!__fakeAuthState.user'))
    ev('__fake.deny = false')
    page.fill('#login-pw', 'correct-horse')
    page.keyboard.press('Enter')
    page.wait_for_selector('#app:not([hidden])')
    ok('맞는 비밀번호로 들어간다(공용 계정)', ev("__fakeAuthState.user.email") == 'gyojeok@centralbible.net' and page.is_visible('#logout') and not page.is_visible('#demo-bar'))
    ok('로그인 유지를 고르지 않으면 이 창에서만', ev("!!sessionStorage.getItem('fake-auth') && !localStorage.getItem('fake-auth')"))
    ok('처음에는 비어 있다', '아직 카드가 없습니다' in page.inner_text('#pane-card') and page.inner_text('#top-info') == '재적 0명 · 0가정')

    def toast(text):
        try:
            page.wait_for_function("t => { const e = document.querySelector('#toast'); return e.className.includes('show') && e.textContent.includes(t); }", arg=text, timeout=5000)
            ev("document.querySelector('#toast').className = ''")   # 본 알림은 지워서 다음 확인을 통과시키지 못하게
            return True
        except Exception:
            return False

    def modal(label):
        page.locator('#modal').get_by_role('button', name=label, exact=True).click()

    def own(k):
        return f'#pane-card [data-b="p|{ev("S.mid")}|{k}"]'

    def setv(sel, v):
        page.fill(sel, v)
        page.dispatch_event(sel, 'change')

    def card(no, name, birth='', addr=''):
        page.click('#main [data-act="new-card"]')
        page.wait_for_selector('.card.edit')
        setv(own('no'), no)
        setv(own('name'), name)
        if birth:
            setv(own('birth'), birth)
        if addr:
            setv('#pane-card [data-b="h|address"]', addr)
        page.keyboard.press('Control+s')
        return toast('저장했습니다.')

    houses = lambda: ev("__fake.paths('gyojeok/main/houses/')")
    ok('카드를 저장하면 서버에 올라간다', card('1', '서버하나', '700101', '가상시 서버구 서버로 1') and len(houses()) == 1)
    doc = ev("__fake.get(__fake.paths('gyojeok/main/houses/')[0])")
    ok('가정 한 집이 문서 하나(가족 · 심방이 그 안에)', doc['address'] == '가상시 서버구 서버로 1' and doc['people'][0]['name'] == '서버하나' and doc['people'][0]['birth'] == '1970-01-01' and doc['visits'] == [] and 'hid' not in doc['people'][0], doc)
    ok('고르는 목록은 gyojeok/main에', ev("__fake.get('gyojeok/main').lists.depts.length") == 5)
    ok('둘째 카드', card('2', '서버두리', '750202'))
    w0 = ev('__fake.writes')
    hid1 = ev("DB.people.find(p => p.name === '서버하나').hid")
    ev("id => openHouse(id)", hid1)
    page.wait_for_selector('.card.ro')
    page.click('[data-act="edit"]')
    setv(own('hobby'), '바둑')
    page.keyboard.press('Control+s')
    ok('한 가정을 고치면 그 문서 하나만 다시 올린다', toast('저장했습니다.') and ev('__fake.writes') == w0 + 1 and ev("id => __fake.get('gyojeok/main/houses/' + id).people[0].hobby", hid1) == '바둑', ev('__fake.writes') - w0)

    path1 = 'gyojeok/main/houses/' + hid1
    remote = "([path, k, v]) => { const d = __fake.get(path); d.people[0][k] = v; d.updated = new Date(Date.now() + 1000).toISOString(); __fake.remoteSet(path, d); }"
    ev(remote, [path1, 'phone', '010-9999-0000'])
    page.wait_for_function("() => document.querySelector('#pane-card .tel') && document.querySelector('#pane-card .tel').textContent === '010-9999-0000'")
    ok('다른 사람이 고치면 내 화면도 바로 바뀐다', ev("DB.people.find(p => p.name === '서버하나').phone") == '010-9999-0000')
    ev("([p, d]) => __fake.remoteSet(p, d)", ['gyojeok/main/houses/remote1', {'address': '가상시 먼구 먼길 9', 'tel': '', 'housing': '', 'updated': '2026-12-16T00:00:00.000Z', 'people': [{'id': 'rp1', 'name': '먼데서온', 'rel': '세대주', 'status': '재적', 'sex': '여', 'birth': '1988-08-08'}], 'visits': [{'id': 'rv1', 'date': '2026-01-02', 'text': '원격 심방'}]}])
    page.wait_for_function("() => document.querySelector('#list-body').textContent.includes('먼데서온')")
    ok('다른 사람이 만든 카드가 목록에 나타난다(빠진 칸은 기본값으로)', page.inner_text('#top-info') == '재적 3명 · 3가정' and ev("(p => p.dept === '' && p.lunar === false && p.hid === 'remote1')(IDX.person.get('rp1')) && IDX.vis.get('remote1')[0].by === ''"))

    page.click('[data-act="edit"]')
    setv(own('hobby'), '로컬')
    ev(remote, [path1, 'edu', '원격'])
    page.wait_for_function("() => DB.people.find(p => p.name === '서버하나').edu === '원격'")
    ok('고치는 중에는 화면이 바뀌지 않는다', ev('S.editing') and page.input_value(own('hobby')) == '로컬' and page.input_value(own('edu')) == '')
    page.keyboard.press('Control+s')
    page.wait_for_selector('#modal:not([hidden])')
    ok('그 사이 다른 사람이 고쳤으면 저장할 때 묻는다', page.locator('#modal h2').inner_text() == '다른 분이 방금 이 카드를 고쳤습니다')
    modal('내 수정 버리고 새로 보기')
    ok('"내 수정 버리고 새로 보기"', ev("(p => !S.editing && p.edu === '원격' && p.hobby === '바둑')(DB.people.find(p => p.name === '서버하나'))") and ev("p => __fake.get(p).people[0].hobby", path1) == '바둑')
    page.click('[data-act="edit"]')
    setv(own('hobby'), '로컬')
    ev(remote, [path1, 'edu', '원격2'])
    page.wait_for_function("() => DB.people.find(p => p.name === '서버하나').edu === '원격2'")
    page.keyboard.press('Control+s')
    page.wait_for_selector('#modal:not([hidden])')
    modal('내 것으로 덮어쓰기')
    ok('"내 것으로 덮어쓰기"', toast('저장했습니다.') and ev("p => (d => d.people[0].hobby === '로컬' && d.people[0].edu === '원격')(__fake.get(p))", path1))

    ev('__fake.deny = true')
    page.click('[data-act="edit"]')
    setv(own('hobby'), '거절')
    page.keyboard.press('Control+s')
    ok('서버가 거절하면 저장했다고 하지 않고 알려 준다', toast('권한 없음'))
    page.wait_for_function("() => DB.people.find(p => p.name === '서버하나').hobby === '로컬'")
    ok('거절된 내용은 화면에서도 되돌아간다', page.input_value(own('hobby')) == '로컬' and ev("p => __fake.get(p).people[0].hobby", path1) == '로컬')
    ev('__fake.deny = false')

    page.click('.tab[data-view="data"]')
    ok('서버 모드의 자료 화면', '교회 전용 서버' in page.inner_text('.page-head') and page.locator('[data-act="d-legacy"]').count() == 1)
    page.click('[data-act="d-legacy"]')
    page.wait_for_selector('#pv-cbcs [data-go]')
    ok('예전 교육부 명단을 서버에서 바로 읽는다(읽기만)', '1가정 · 2명' in page.inner_text('#pv-cbcs'), page.inner_text('#pv-cbcs')[:120])
    page.click('#pv-cbcs [data-go]')
    ok('가져오면 서버에 올라간다', toast('가져왔습니다') and len(houses()) == 4 and ev("__fake.paths('depts/').length") == 2 and ev("(p => p.dept === '영유치부' && p.note.includes('부: 서버아빠'))(DB.people.find(p => p.name === '서버막내'))"))
    page.click('.tab[data-view="data"]')
    b0 = ev('__fake.batches')
    big = '이름\t주소\t생년월일\n' + '\n'.join(f'많은{i:03d}\t가상시 많은구 많은로 {i}번길 {i}\t19{60 + i % 30}0101' for i in range(650))
    ev("t => { const e = document.querySelector('#d-paste'); e.value = t; e.dispatchEvent(new Event('input', {bubbles: true})); }", big)
    page.wait_for_selector('#pv-xls [data-go]')
    page.click('#pv-xls [data-go]')
    ok('한꺼번에 650가정을 가져와도 나눠서 모두 올라간다', toast('가져왔습니다') and len(houses()) == 654 and ev('__fake.batches') - b0 == 3 and page.inner_text('#top-info') == '재적 655명 · 654가정', (len(houses()), ev('__fake.batches') - b0, page.inner_text('#top-info')))
    with page.expect_download() as d:
        page.click('.tab[data-view="data"]')
        page.click('[data-act="d-backup"]')
    ok('백업 날짜가 서버에도 적힌다', toast('백업 파일을 받았습니다') and ev("__fake.get('gyojeok/main').backupAt.slice(0, 10)") == ev('today()'))

    page.reload()
    page.wait_for_selector('#app:not([hidden])')
    ok('새로고침하면 서버에서 다시 받아 그대로', page.inner_text('#top-info') == '재적 655명 · 654가정' and ev("DB.people.find(p => p.name === '서버하나').hobby") == '로컬')
    page.click('.tab[data-view="roster"]')
    page.wait_for_selector('#r-table tbody tr')
    page.locator('#r-table [data-pick]').nth(0).check()
    page.select_option('#bk-key', 'office')
    page.select_option('#bk-val', '집사')
    w0 = ev('__fake.writes')
    page.click('[data-act="r-bulk"]')
    modal('바꾸기')
    ok('명단에서 바꾼 것도 그 가정만 올라간다', toast('1명을 바꿨습니다') and ev('__fake.writes') == w0 + 1)
    page.click('#logout')
    page.wait_for_selector('#login:not([hidden])')
    ok('로그아웃하면 화면에서 자료가 사라진다', page.inner_html('#main') == '' and ev('DB.people.length === 0 && !__fakeAuthState.user') and not page.is_visible('#app'))
    page.reload()
    page.wait_for_selector('#login-pw:not([disabled])')
    ok('로그아웃 뒤에는 새로고침해도 로그인 화면', page.is_visible('#login') and not page.is_visible('#app'))
    page.check('#login-keep')
    page.fill('#login-pw', 'correct-horse')
    page.click('#login-go')
    page.wait_for_selector('#app:not([hidden])')
    ok('"이 컴퓨터에서 로그인 유지"를 고르면 창을 닫아도 남는다', ev("!!localStorage.getItem('fake-auth')"))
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
