"""
رفيق — فحص «خطة الأسبوع» بنقرات حقيقية (وضع التجربة ?demo=1: تخزين في الذاكرة، بلا خادم)

    python tests/step_test.py            # SHOTS=مجلد لحفظ لقطات الشاشات
"""
import sys, os, functools, http.server, threading, socket
sys.stdout.reconfigure(encoding='utf-8')
from playwright.sync_api import sync_playwright

WEB = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web')
with socket.socket() as s:
    s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer.request_queue_size = 128
srv = http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(Q, directory=WEB))
threading.Thread(target=srv.serve_forever, daemon=True).start()

results = []
def check(name, ok, detail=''):
    results.append(bool(ok)); print(f"{'✓' if ok else '✗'} {name}{(' — ' + str(detail)) if detail else ''}")
SHOTS = os.environ.get('SHOTS')

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, locale='ar')
    ctx.route('**/*', lambda r: r.abort() if 'supabase.co/' in r.request.url and '/npm/' not in r.request.url else r.continue_())
    pg = ctx.new_page(); pg.set_default_timeout(4000); errs = []; dialogs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.on('dialog', lambda d: (dialogs.append(d.message), d.accept()))
    pg.clock.install(time='2026-12-22T12:30:00')   # الثلاثاء
    pg.goto(f'http://127.0.0.1:{port}/?demo=1'); pg.clock.run_for(1500); pg.wait_for_timeout(1200)
    assert pg.evaluate("RAFIQ_DEMO && Auth.client === null"), 'not demo'
    pg.evaluate("document.querySelectorAll('.wn-sheet,.wn-dim').forEach(x => x.remove()); view='today'; cur=todayKey(); S.settings.notify.level='off'; render()")
    ev = pg.evaluate
    wait = lambda: pg.wait_for_timeout(120)
    def click(sel): pg.click(sel); wait()
    def shot(n, sel=None):
        if not SHOTS: return
        pg.wait_for_timeout(350)
        if sel: pg.eval_on_selector(sel, "e => e.scrollIntoView({block: 'center'})"); wait()
        pg.screenshot(path=os.path.join(SHOTS, f'st-{n}.png'))
    text = lambda sel='#stepCard': pg.inner_text(sel) if pg.locator(sel).count() else ''
    pct0 = lambda: ev("JSON.stringify([dayProgress(todayKey()), overallRate(periodKeys('week', pk))])")
    stats = lambda: (ev("view='stats'; statsPeriod='week'; pk=periodStart('week', todayKey()); render()"), wait())
    # أسبوعان كاملان: كل البنود تامة، إلا الفجر قضاء ٤ أيام، والصباح تراجع، والورد ناقص
    seed = """(o) => {
      S.startDate = '2026-12-01'; S.settings = { ...S.settings, gender: 'male', step: null, stepOff: null, targets: {} };
      const full = () => { const v = {}; for (const it of DAILY) v[it.id] = it.type === 'prayer' ? 'jamaa' : it.type === 'counter' ? { d: 1 } : it.type === 'count' ? it.full || it.max : it.type === 'pages' ? 50 : 1; return v; };
      S.days = {};
      for (let i = 5; i <= 18; i++) { const v = full(); if (i >= 12 && !o.perfect) { if (i < 16) v.fajr = 'qada'; if (i < 15) v.morning = 0; if (i < 18) v.quran = 0; } S.days['2026-12-' + String(i).padStart(2, '0')] = { v }; }
    }"""

    # ١) متى يظهر الاقتراح
    ev("S.days = {}; S.startDate = '2026-12-21'"); stats()
    check('مستخدم جديد: لا كارت', text() == '')
    ev(seed, {'perfect': True}); stats()
    check('أسبوع تام: لا كارت', text() == '')
    ev(seed, {}); stats(); p0 = pct0(); t0 = text()
    check('الاقتراح: الفجر قضاءً ٤ أيام من ٧، والهدف ٥', 'قضاءً ٤ أيام من ٧' in t0 and 'الفجر في وقته، ٥ أيام من ٧' in t0 and 'كانت ٣، ونزيدها يومين فقط' in t0, t0)
    shot('1-suggest', '#stepCard')
    ev("pk = shiftPeriod('week', pk, -1); render()")
    check('لا كارت في أسبوع سابق', text() == '')
    ev("statsPeriod='month'; pk = periodStart('month', todayKey()); render()")
    check('ولا في الشهر', text() == ''); stats()

    # ٢) النافذة: الاختيار والعدد والتذكير والإلغاء
    click('.st-links [data-st="open"]')
    check('ثلاثة اقتراحات بالترتيب', ev("stUI.list.map(x => x.id)") == ['fajr', 'quran', 'morning'], ev("stUI.list.map(x => x.id)"))
    check('التراجع يذكر ما كان', 'وكانت ٧' in text('.st-sheet'), text('.st-sheet'))
    shot('2-sheet')
    click('[data-st="pick"][data-i="1"]')
    check('اختيار آخر يغيّر الهدف', ev("stUI.goal") == 3)
    for _ in range(4): click('[data-st="n"][data-n="1"]')
    check('الحد الأعلى ٧', pg.locator('[data-st="n"][data-n="1"]').is_disabled())
    pg.keyboard.press('Escape'); wait()
    check('Escape يغلق بلا حفظ', pg.locator('.st-sheet').count() == 0 and ev("!S.settings.step"))
    click('#stepCard .primary'); click('[data-st="save"]')
    s = ev("S.settings.step")
    check('بدأت: الفجر، ٥ أيام، من اليوم، مع تذكير', [s['id'], s['goal'], s['had'], s['from'], s['remind']] == ['fajr', 5, 3, '2026-12-22', True], s)
    check('الكارت صار متابعة', 'خطوتك هذا الأسبوع' in text() and 'الهدف ٥ أيام' in text() and pg.locator('.st-week i').count() == 7, text())
    shot('3-active', '#stepCard')

    # ٣) العلامة في «اليوم»
    ev("view='today'; cur=todayKey(); render()")
    check('العلامة على الفجر وحده', pg.locator('.st-tag').count() == 1 and text('#card-fajr .st-tag') == 'خطوتك هذا الأسبوع')
    shot('4-today', '#card-fajr')
    click('#card-fajr [data-val="qada"]')
    check('القضاء لا يُحسب', text('#card-fajr .st-tag') == 'خطوتك هذا الأسبوع')
    click('#card-fajr [data-val="alone"]')
    check('وفي وقته يُحسب فوراً', '١ من ٥' in text('#card-fajr .st-tag'), text('#card-fajr .st-tag'))
    ev("cur=addDays(todayKey(), -1); render()")
    check('لا علامة في يوم قبل البدء', pg.locator('.st-tag').count() == 0)
    ev("cur=todayKey(); setVal(cur, 'fajr', ''); render()")
    pg.click('.st-tag'); wait()
    check('الضغط على العلامة يفتح الكارت ولا يسجّل', ev("view") == 'stats' and text() != '' and not ev("getDay(todayKey()).v.fajr"))
    check('النسب لم تتغيّر بالخطوة', pct0() == p0)
    ev("S.settings.step = { ...S.settings.step, ...Step.of(scoringCtx(), BY_ID.morning) }; view='today'; render()")
    pg.click('#card-morning .st-tag'); wait()
    check('والعلامة داخل زر: لا تسجّل البند', ev("view") == 'stats' and not ev("getDay(todayKey()).v.morning"))

    # ٤) التعديل، والتذكير والتطبيق مفتوح
    click('[data-st="edit"]'); click('[data-st="n"][data-n="-1"]')
    pg.click('.st-sheet .switch'); wait(); click('[data-st="save"]')
    check('التعديل يحفظ العدد والتذكير ولا يغيّر البدء', ev("[S.settings.step.goal, S.settings.step.remind, S.settings.step.from]") == [4, False, '2026-12-22'])
    due = lambda patch, at, types={}, slot='sunrise': ev("""([patch, at, types, slot]) => {
      S.settings.step = { ...S.settings.step, remind: true, goal: 5, ...patch, ...Step.of(scoringCtx(), BY_ID[patch.id]) };
      S.settings.notify = { ...S.settings.notify, level: 'custom', types };
      const d = new Date(2026, 11, 22), t = (h, m) => new Date(2026, 11, 22, h, m), pt = { fajr: t(5, 15), sunrise: t(6, 46), dhuhr: t(11, 54), asr: t(14, 42), maghrib: t(17, 1), isha: t(18, 24), duha: t(7, 6) };
      const r = dueReminders(new Date(pt[slot].getTime() + at * 60000), {}, pt, true, null).map(x => [x.id, x.body]);
      S.settings.notify = { ...S.settings.notify, level: 'off' }; return r; }""", [patch, at, types, slot])
    r = due({'id': 'fajr'}, -10)
    check('تذكير الفجر يحمل السطر ولو كان مطفأً', len(r) == 1 and r[0][0] == 'fajr-ending' and r[0][1].endswith('خطوتك هذا الأسبوع: ٠ من ٥.'), r)
    check('ولا يتكرر إن كان مفعّلاً', len([x for x in due({'id': 'fajr'}, -10, {'fajrEnding': True}) if 'fajr' in x[0]]) == 1)
    r = due({'id': 'quran'}, 65, {}, 'maghrib')
    check('الورد: تذكير بعد المغرب بساعة', [x[0] for x in r] == ['step'], r)
    r = due({'id': 'qiyam'}, 130, {'nawafil': True}, 'isha')
    check('القيام يسبق الوتر حين يكون هو الخطوة', [x[0] for x in r if x[0] in ('witr', 'qiyam')] == ['qiyam'], r)

    # ٥) النتيجة: ناقصة ثم تامة
    set_done = lambda n: ev("""n => { S.settings.step = { ...Step.of(scoringCtx(), BY_ID.fajr), goal: 5, had: 3, from: '2026-12-15', remind: true };
      for (let i = 0; i < 7; i++) setVal(addDays('2026-12-15', i), 'fajr', i < n ? 'alone' : 'qada'); }""", n)
    set_done(4); stats()
    check('ناقصة: بلا لوم', 'خطوة الأسبوع الماضي' in text() and '٤ أيام من ٥' in text() and 'القليل الدائم خير' in text() and 'نعيدها هذا الأسبوع' in text(), text())
    shot('5-partial', '#stepCard')
    click('[data-st="light"]')
    check('«خطوة أخفّ»: البند نفسه بهدف أقل، والنتيجة لا تُمسح', ev("[stUI.goal, S.settings.step.from]") == [4, '2026-12-15'] and 'الفجر في وقته' in text('.st-sheet'), ev("stUI.goal"))
    click('.st-sheet [data-st="close"]'); check('الإلغاء يُبقي النتيجة', 'خطوة الأسبوع الماضي' in text())
    click('[data-st="light"]'); click('[data-st="save"]')
    check('وتبدأ من اليوم', ev("[S.settings.step.id, S.settings.step.goal, S.settings.step.had, S.settings.step.from]") == ['fajr', 4, 4, '2026-12-22'])
    set_done(4); stats(); click('[data-st="again"]')
    check('«نعيدها» بنفس الهدف', ev("[S.settings.step.goal, S.settings.step.from]") == [5, '2026-12-22'])
    set_done(4); stats(); click('[data-st="enough"]')
    check('«يكفي الآن» ينهيها حتى السبت', ev("[S.settings.step, S.settings.stepOff]") == [None, '2026-12-26'] and text() == '')
    set_done(4); ev("view='today'; cur=todayKey(); render()")
    check('لا علامة بعد انتهائها', pg.locator('.st-tag').count() == 0)
    set_done(6); stats()
    check('تامة: تقبّل الله', 'أتممت خطوتك' in text() and 'تقبّل الله منك' in text() and '٦ أيام من ٧' in text() and 'الأسبوع الذي قبله كانت ٣' in text(), text())
    shot('6-done', '#stepCard')
    click('[data-st="next"]')
    check('«خطوة جديدة»: غير السابقة، والنتيجة باقية حتى يبدأ', 'fajr' not in ev("stUI.list.map(x => x.id)") and ev("S.settings.step.id") == 'fajr', ev("stUI.list.map(x => x.id)"))
    pg.keyboard.press('Escape'); wait()
    ev("window._d = S.days; window._s = S.settings.step"); ev(seed, {'perfect': True})
    ev("S.settings.step = window._s; for (let i = 4; i < 7; i++) S.days[addDays('2026-12-15', i)] = { v: { fajr: 'alone' } }; render()"); click('[data-st="next"]')
    check('ولا شيء يُقترح: الكارت لا يضيع', pg.locator('.st-sheet').count() == 0 and 'أتممت خطوتك' in text())
    ev("S.days = window._d; render()"); click('[data-st="again"]')
    check('«ثبّتها» تبدأ من اليوم', ev("[S.settings.step.from, S.settings.step.had]") == ['2026-12-22', 6])
    click('[data-st="stop"]')
    check('الإنهاء يسأل، ثم لا اقتراح حتى السبت', len(dialogs) == 1 and ev("[S.settings.step, S.settings.stepOff]") == [None, '2026-12-26'] and text() == '')
    ev(seed, {}); stats(); click('[data-st="skip"]')
    check('«ليس هذا الأسبوع» يخفيه', text() == '' and ev("S.settings.stepOff") == '2026-12-26')
    ev("S.settings.stepOff = todayKey(); render()")
    check('ويعود السبت', 'خطوة لأسبوعك' in text())

    # ٦) عذر، وخطوة تالفة، والوضع الداكن، وعرض ضيق
    ev("S.settings.gender='female'; S.settings.step = { ...Step.of(scoringCtx(), BY_ID.fajr), goal: 5, had: 3, from: '2026-12-15', remind: true }; for (let i = 0; i < 7; i++) S.days[addDays('2026-12-15', i)] = { v: {}, excuse: true }"); stats()
    check('كلها عذر: لا نتيجة ولا لوم', 'أيام عذر' in text() and '«' in text() and 'من ٥' not in text(), text())
    click('[data-st="again"]'); check('ويبدؤها الآن', ev("[S.settings.step.from, S.settings.step.had]") == ['2026-12-22', 3])
    ev("S.settings.step = { id: '<img>', goal: 3 }; render()")
    check('خطوة تالفة لا تكسر الشاشة', pg.locator('.page-title').count() == 1)
    ev(seed, {}); pg.emulate_media(color_scheme='dark'); pg.set_viewport_size({'width': 320, 'height': 640}); stats()
    click('#stepCard .primary')
    check('عرض ٣٢٠: لا خروج عن الشاشة', ev("document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.st-sheet *')].every(e => { const r = e.getBoundingClientRect(); return !r.width || (r.left >= -1 && r.right <= innerWidth + 1) })"))
    shot('7-dark')
    check('لا أخطاء جافاسكربت', not errs, errs)
    b.close()
srv.shutdown()
print(f'\n{sum(results)}/{len(results)}')
sys.exit(0 if all(results) else 1)
