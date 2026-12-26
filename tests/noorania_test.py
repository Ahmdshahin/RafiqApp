"""
رفيق — القاعدة النورانية بنقرات حقيقية، وصوت وميكروفون وهميين (وضع التجربة ?demo=1، بلا خادم)

    python tests/noorania_test.py            # SHOTS=مجلد لحفظ لقطات الشاشات
"""
import sys, os, io, json, wave, math, struct
sys.stdout.reconfigure(encoding='utf-8')
from webserver import serve
from playwright.sync_api import sync_playwright

WEB = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web')
port = serve(WEB); SHOTS = os.environ.get('SHOTS'); base = f'http://127.0.0.1:{port}/'
results = []
def check(name, ok, detail=''):
    results.append(bool(ok)); print(f"{'✓' if ok else '✗'} {name}{(' — ' + str(detail)) if detail != '' and not ok else ''}")
buf = io.BytesIO()
with wave.open(buf, 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(8000); w.writeframes(b''.join(struct.pack('<h', int(9000 * math.sin(i / 4))) for i in range(1600)))
data = json.load(open(os.path.join(WEB, 'data/noorania.json'), encoding='utf8'))
clips = {f"{s['file']}-{i + 1:03d}": (4 if s['file'] == '10' and i == 0 else 1) for s in data['sections'] for i in range(len(s['items']))}
heard = []; voice = {'on': False}
def route(r):
    u = r.request.url
    if 'supabase.co/' in u and '/npm/' not in u: return r.abort()
    if '/audio/noorania/index.json' in u: return r.fulfill(json={'v': 1, 'clips': clips}) if voice['on'] else r.fulfill(status=404, body='')
    if '/audio/noorania/' in u: heard.append(u.split('/')[-1][:-4]); return r.fulfill(body=buf.getvalue(), content_type='audio/wav')
    r.continue_()

with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'])
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, locale='ar', service_workers='block'); ctx.route('**/*', route); errs = []
    def new(url='?demo=1'):
        pg = ctx.new_page(); pg.set_default_timeout(5000); pg.set_default_navigation_timeout(20000); pg.on('pageerror', lambda e: errs.append(str(e)[:200])); pg.goto(base + url); pg.wait_for_timeout(1000); return pg
    pg = new(); ev = pg.evaluate; T = lambda: pg.inner_text('#main')
    def tap(sel, ms=200): pg.locator(sel).first.click(); pg.wait_for_timeout(ms)
    def shot(n):
        if SHOTS: pg.wait_for_timeout(700); pg.screenshot(path=os.path.join(SHOTS, f'nq-{n}.png'))
    doc = lambda: ev("nqDoc()")

    # ١) الوصول، وبلا صوت
    tap('.tabbar [data-view="tools"]'); check('صفّها أول «العلم والسيرة»', ev("document.querySelector('.tl-row').dataset.tool") == 'noorania'); tap('[data-tool="noorania"]', 700)
    check('الدروس الـ17 في أربع مراحل', pg.locator('.nq-row').count() == 17 and pg.locator('.tools-group').count() == 4 and 'ابدأ من هنا' in T(), T()[:200]); shot('1-home')
    tap('.nq-hero'); check('شبكة الحروف 29', pg.locator('.nq-cell').count() == 29 and pg.locator('.nq-seg').count() == 0); shot('2-letters')
    tap('.nq-cell[data-i="14"]'); check('شاشة الحرف: ض، ضَادْ، مفخّم', 'ض' in T() and 'ضَادْ' in T() and 'مفخّم' in T() and '15 من 29' in T(), T()); check('بلا صوت: يُقال ذلك', 'قيد التسجيل' in T())
    tap('[data-nq="play"]'); check('والزر لا يكسر شيئاً', 'قيد التسجيل' in pg.inner_text('.toast'))
    tap('[data-nq="mark"][data-s="1"]'); tap('[data-nq="step"][data-d="1"]'); tap('[data-nq="mark"][data-s="2"]')
    check('أتقنته ويحتاج مراجعة يُحفظان', {k: v[0] for k, v in doc()['m'].items()} == {'1-14': 1, '1-15': 2} and doc()['at'][:2] == [1, 15], doc())
    ev('history.back()'); pg.wait_for_timeout(500); check('الرجوع: الشبكة وعليها العلامات', pg.locator('.nq-cell.ok').count() == 1 and pg.locator('.nq-cell.rv').count() == 1)
    ev('history.back()'); pg.wait_for_timeout(500); check('ثم الدروس، والمتابعة من الحرف نفسه', 'تابع من حيث وقفت' in T()); tap('.nq-hero'); check('يعود إلى 16', '16 من 29' in T(), T()[:80])

    # ٢) بصوت القارئ
    voice['on'] = True; pg.close(); pg = new(); ev = pg.evaluate
    ev("view = 'tools'; openTool('noorania')"); pg.wait_for_timeout(800)
    tap('[data-nq="lesson"][data-n="4"]:not(.nq-hero)'); tap('.nq-cell[data-i="1"]'); shot('3-harakat')
    heard.clear(); tap('[data-nq="play"]', 900); check('استمع', heard == ['04-004'], heard)
    heard.clear(); tap('[data-nq="v"][data-i="2"]', 900); check('الضمة: صوتها', heard == ['04-006'] and 'بَاءْ ضَمَّة' in T(), heard)
    heard.clear(); tap('[data-nq="spell"]', 2200); check('التهجّي: اسم الحرف، ضمّة، بُ', heard == ['01-002', '03-003', '04-006'], heard)
    heard.clear(); tap('[data-nq="repeat"]', 4200); check('كرّر ثلاث مرات', len(heard) in (1, 2, 3) and ev("nqAudio.playing") == '', (heard, ev("nqAudio.playing")))
    heard.clear(); tap('[data-nq="repeat"]', 150); tap('[data-nq="step"][data-d="1"]', 900); check('الانتقال يوقف الصوت', ev("[nqAudio.playing, AudioFocus.owner()]") == ['', None])
    # التسجيل والمقارنة
    tap('[data-nq="record"]', 1300); check('يسجّل', ev("nqAudio.recording") and 'أوقف' in T()); tap('[data-nq="record"]', 1200)
    check('ثم يقارن، والميكروفون أُغلق', 'قارن' in T() and ev("[nqAudio.recording, nqAudio.rec, nqUI.peaks.m.length, nqUI.peaks.r.length]") == [False, None, 36, 36], T()[-200:]); shot('4-compare')
    tap('[data-nq="mine"]', 300); check('يسمع نفسه', ev("nqAudio.playing") in ('mine', '')); tap('[data-nq="step"][data-d="1"]'); check('التسجيل يُنسى بعد المقطع', ev("nqAudio.mineUrl") == '' and 'قارن' not in T())
    # كلمات ومقاطعها
    ev("nqGo({ lesson: 6, group: 0 })"); pg.wait_for_timeout(200); check('الكلمة ومقاطعها', ev("[...document.querySelectorAll('.nq-syl > *')].map(x => x.textContent).join('|')") == 'خَ|لَ|قَ|كَ' and pg.locator('.nq-syl button').count() == 4); shot('5-word')
    heard.clear(); tap('[data-nq="syl"][data-i="1"]', 700); check('الضغط على المقطع يشغّله وحده', heard == ['10-001-s2'], heard)
    ev("nqGo({ lesson: 2, group: 28 })"); pg.wait_for_timeout(200); heard.clear(); tap('[data-nq="play"]', 2600); check('المركّبة: أسماء الحروف بالتتابع', heard == ['01-007', '01-023', '01-021', '01-022'], heard)
    ev("nqGo({ lesson: 2, group: 17 })"); pg.wait_for_timeout(200); shot('6-forms')
    # اختبرني
    ev("nqGo({ lesson: 3, group: -1 })"); pg.wait_for_timeout(200); heard.clear(); tap('[data-nq="tab"][data-v="quiz"]', 700); check('اختبرني: صوت وأربعة', len(heard) == 1 and pg.locator('.nq-opts .nq-cell').count() == 4)
    wrong = ev("nqUI.quiz.opts.findIndex(o => o !== nqUI.quiz.right)"); g = ev("nqUI.quiz.right.g"); tap(f'[data-nq="answer"][data-i="{wrong}"]'); check('الخطأ: يُري الصحيح ويضيفه للمراجعة', pg.locator('.nq-opts .ok').count() == 1 and pg.locator('.nq-opts .no').count() == 1 and doc()['m'][f'3-{g}'][0] == 2); shot('7-quiz')
    tap('[data-nq="quiz-next"]'); check('التالي سؤال جديد', pg.locator('.nq-opts .ok').count() == 0)
    # نهاية الدرس
    ev("nqGo({ lesson: 3, group: 13 })"); pg.wait_for_timeout(150); tap('[data-nq="step"][data-d="1"]'); check('نهاية الدرس: المراجعة والدرس التالي', 'وصلت إلى آخر' in T() and 'راجع هذه' in T() and 'الحركات ‹' in T(), T()[:200])
    ev("(() => { let d = nqDoc(); for (let i = 0; i < 14; i++) d = Noorania.mark(d, 3, i, 1, Date.now() + 9); nqSave(d); render() })()"); check('وإن أتمّه: أتممت', 'أتممت درس' in T() and 'تقبّل الله منك' in T()); shot('8-end')
    ev("nqGo({ lesson: 0, group: -1 })"); pg.wait_for_timeout(100); check('الدرس التام عليه علامة', pg.locator('.nq-row .done').count() == 1); ev("toolState.open = null; render()"); check('وفي الأدوات: كم أتمّ', '1 / 17' in pg.inner_text('.tl-row[data-tool="noorania"]'))
    ev("view = 'tools'; openTool('quran')"); pg.wait_for_timeout(700); check('دعوة في فهرس المصحف', pg.locator('.nq-hint').count() == 1); tap('.nq-hint', 600); check('تفتحها', ev("toolState.open") == 'noorania')
    # النص، والمقاسات
    ev("S.settings.digits = 'la'; nqGo({ lesson: 17, group: -1 })"); check('الآيات كما في المصحف', ev("[...document.querySelectorAll('.nq-g')].map(x => x.textContent)[1]") == data['sections'][16]['items'][1][0])
    for w, h in ((320, 568), (768, 1024), (844, 390)):
        pg.set_viewport_size({'width': w, 'height': h}); bad = []
        for l, g in ((0, -1), (1, -1), (6, -1), (16, 7), (15, 11), (8, 5), (17, 7), (17, -1)):
            ev("a => nqGo({ lesson: a[0], group: a[1] })", [l, g]); pg.wait_for_timeout(120)
            r = ev("[...document.querySelectorAll('#main *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && !e.closest('svg') && (r.left < -1 || r.right > innerWidth + 1); }).map(e => e.className).slice(0, 3)")
            if r: bad.append((l, g, r))
        check(f'عرض {w}: داخل الشاشة', not bad, bad)
        if w == 320: shot('9-small')
    pg.set_viewport_size({'width': 390, 'height': 844}); pg.emulate_media(color_scheme='dark'); ev("S.settings.theme = 'auto'; applyTheme(); nqGo({ lesson: 4, group: 1 })"); shot('10-dark')

    # ٣) مخفية عن المستخدمين
    live = 'const NOORANIA_LIVE = true' in open(os.path.join(WEB, 'noorania.js'), encoding='utf8').read()
    q = new('terms.html'); q.evaluate("""() => { const id = 'local-x'; localStorage.setItem('rafiq.lastUser', id); localStorage.setItem('rafiq.introSeen', '1'); localStorage.setItem('rafiq.seenVersion', '99'); localStorage.setItem('rafiq.u.' + id, JSON.stringify({ session: { user: { id, email: 't@example.invalid', name: 'أ', firstName: 'أ' }, at: Date.now() }, settings: { gender: 'male', locationSet: true }, days: {}, pending: {} })) }""")
    q.goto(base); q.wait_for_timeout(1000); q.evaluate("view = 'tools'; render()"); check('للمستخدم: لا تظهر قبل الإطلاق', live or q.locator('[data-tool="noorania"]').count() == 0)
    check('لا أخطاء JavaScript', not errs, errs[:3])
    b.close()
print(f'\n{sum(results)}/{len(results)} نجح')
sys.exit(0 if all(results) else 1)
