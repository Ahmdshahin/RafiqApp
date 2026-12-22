"""
رفيق — فحص «عاداتي» بنقرات حقيقية (وضع التجربة ?demo=1: تخزين في الذاكرة، بلا خادم)

    python tests/habits_test.py            # SHOTS=مجلد لحفظ لقطات الشاشات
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
    pg = ctx.new_page(); errs = []; dialogs = []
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
        pg.screenshot(path=os.path.join(SHOTS, f'hb-{n}.png'))
    names = lambda: ev("[...document.querySelectorAll('#card-habits .hb-name .name')].map(e => e.firstChild.textContent)")
    base = ev("JSON.stringify(dayProgress(todayKey()))")

    # ١) أول مرة، والإغلاق، والرجوع من الإعدادات
    check('قسم أول مرة يظهر قبل «أعمال الخير»', ev("""(() => { const h = [...document.querySelectorAll('.section-head h2')].map(x => x.firstChild.textContent); return h.indexOf('عاداتي') === h.indexOf('أعمال الخير') - 1 && h.includes('عاداتي') })()"""))
    shot('1-first', '#card-habits')
    click('[data-hb="off"]')
    check('«إغلاق» يخفيه', pg.locator('#card-habits').count() == 0)
    ev("view='settings'; render()")
    ev("document.querySelector('[data-hb=\"new\"]').click()"); wait()
    check('ويُفتح من الإعدادات', pg.locator('#hbName').count() == 1)

    # ٢) إضافة: أيام محددة + تذكير
    check('الحفظ معطّل بلا اسم', pg.locator('[data-hb="save"]').is_disabled())
    pg.fill('#hbName', '  سورة الكهف <b>مع</b> أولادي ')
    click('[data-hb="freq"][data-val="days"]')
    check('أيام محددة بلا يوم: لا حفظ', pg.locator('[data-hb="save"]').is_disabled())
    click('[data-hb="wd"][data-val="5"]')
    ev("render()"); wait()   # مزامنة تنتهي أثناء الكتابة
    check('إعادة الرسم لا تمسح ما كُتب', 'الكهف' in pg.input_value('#hbName'))
    click('[data-hb="remind"][data-val="asr"]')
    shot('2-form')
    click('[data-hb="save"]')
    ev("view='today'; render()")
    check('عادة الجمعة لا تظهر الثلاثاء، والقسم رجع', names() == [] and pg.locator('#card-habits').count() == 1, names())
    check('الاسم يُعرض نصاً لا HTML', ev("Habits.live(hbDoc())[0].name") == 'سورة الكهف <b>مع</b> أولادي')

    # ٣) يومية وأسبوعية وشهرية
    def add(name, freq, n=1, rem=None):
        click('[data-hb="new"]'); pg.fill('#hbName', name); click(f'[data-hb="freq"][data-val="{freq}"]')
        for _ in range(n - 1): click('[data-hb="n"][data-val="1"]')
        if rem: click(f'[data-hb="remind"][data-val="{rem}"]')
        if freq == 'month': shot('3-month')
        click('[data-hb="save"]')
    add('أتصل بأمي', 'week', 1, 'asr'); add('أزور جدّتي', 'month', 2, 'end'); add('أحفظ نصف صفحة', 'day')
    check('الترتيب: المطلوب اليوم ثم أي يوم', names() == ['أحفظ نصف صفحة', 'أتصل بأمي', 'أزور جدّتي'], names())
    ids = ev("Object.fromEntries(Habits.live(hbDoc()).map(h => [h.name, h.id]))")
    mom, gran, page = ids['أتصل بأمي'], ids['أزور جدّتي'], ids['أحفظ نصف صفحة']
    log = lambda i: click(f'[data-hb="log"][data-id="{i}"]')

    # ٤) التسجيل والتراجع، والنسبة لا تتغير
    log(page); on = ev(f"getDay(todayKey()).v['h:{page}']"); log(page); off = ev(f"getDay(todayKey()).v['h:{page}']")
    check('ضغطة تسجّل والثانية تلغي', on == 1 and off is None)
    log(page)
    check('نسبة اليوم لا تتغير', ev("JSON.stringify(dayProgress(todayKey()))") == base)
    # المؤشرات (أسبوع وشهر) والملخص: كما هي قبل سجلات العادات وبعدها
    stats = lambda: ev("""(() => { const a = [statsPeriod, pk], out = ['week', 'month'].map(x => { statsPeriod = x; pk = periodStart(x, todayKey()); return renderStats(); }); [statsPeriod, pk] = a; return out.join('#') })()""")
    ev("S.startDate = '2026-10-20'")   # العادة لا تُسجَّل قبل إضافتها، فلا تغيّر بداية الاستعمال
    st0 = stats()
    ev(f"""(() => {{ const d = hbDoc(); d.list.forEach(h => h.from = '2026-10-20'); localStorage.setItem(hbKey(), JSON.stringify(d));
      ['2026-12-06', '2026-11-02', '2026-11-20'].forEach(k => setVal(k, 'h:{gran}', 1));
      ['2026-12-15', '2026-12-08', '2026-11-24', '2026-11-17', '2026-11-10'].forEach(k => setVal(k, 'h:{mom}', 1)); render(); }})()""")
    check('المؤشرات لا تتغير بسجلات العادات', st0 == stats() and len(st0) > 500)
    sub = lambda i: ev(f"document.getElementById('card-habit:{i}').querySelector('.sub').textContent")
    check('الشهرية: التقدّم وآخر مرة', sub(gran).startswith('هذا الشهر: ١ من ٢ · آخرها'), sub(gran))
    check('الأسبوعية لم تتم بعد', sub(mom) == 'مرة في الأسبوع · لم تتم بعد', sub(mom))
    shot('4-today', '#card-habits')
    ev("cur='2026-12-21'; render()"); log(mom); ev("cur=todayKey(); render()")
    check('تسجيل من يوم سابق يظهر في أسبوعه', sub(mom).startswith('تمّت هذا الأسبوع'), sub(mom))
    ev("cur='2026-12-21'; render()"); log(mom); ev("cur='2026-09-01'; render()")
    check('قبل بداية العادات لا يظهر القسم', pg.locator('#card-habits').count() == 0)
    ev("cur=todayKey(); render()")

    # ٥) السجل، والتعديل، والإيقاف
    click(f'[data-hb="one"][data-id="{mom}"]')
    st = ev("[...document.querySelectorAll('.hb-hist span')].map(x => x.className).join()")
    check('سجل الأسابيع', st.endswith('on,on,on,off,on,on,now') and st.startswith('pre'), st)
    shot('5-one')
    click('[data-hb="edit"]'); pg.fill('#hbName', 'أتصل بأمي وأبي'); click('[data-hb="save"]')
    check('التعديل يحفظ السجل', ev(f"hbFind('{mom}').name") == 'أتصل بأمي وأبي' and ev(f"getDay('2026-12-15').v['h:{mom}']") == 1)
    click('[data-hb="pause"]'); click('#hbHost .btn-ghost[data-hb="close"]')
    check('الموقوفة تختفي من اليوم', 'أتصل بأمي وأبي' not in names(), names())
    click('[data-hb="all"]')
    check('وتبقى في «كل العادات»', 'موقوفة' in pg.inner_text('#hbHost'))
    shot('6-all')
    click(f'#hbHost [data-hb="one"][data-id="{mom}"]'); click('[data-hb="pause"]'); pg.keyboard.press('Escape'); wait()
    check('الاستئناف يعيدها، وEscape يغلق', 'أتصل بأمي وأبي' in names() and pg.locator('.hb-sheet').count() == 0)

    # ٦) التذكير والتطبيق مفتوح
    due = lambda t, quiet='null': ev(f"""(() => {{ S.settings.notify = {{ level: 'custom', quietFrom: {quiet}, cap: 10, types: {{}} }};
      const now = new Date('{t}'); cur = todayKey(); return dueReminders(now, {{}}, notifyTimes(todayKey()), true, null).map(r => [r.title, r.body, r.card]) }})()""")
    pg.clock.set_fixed_time('2026-12-25T16:30:00'); ev("cur=todayKey(); render()")
    d = due('2026-12-25T16:30:00')
    check('الجمعة بعد العصر: تنبيه واحد لعادتين', len(d) == 1 and d[0][0] == 'عاداتك بعد العصر' and d[0][2] == 'habits', d)
    kahf = ev("Habits.live(hbDoc())[0].id"); log(kahf)
    d = due('2026-12-25T16:30:00')
    check('المسجّلة تخرج منه', len(d) == 1 and d[0][0] == 'أتصل بأمي وأبي' and d[0][1] == 'آخر يوم في أسبوعك، ولم تسجّلها بعد.', d)
    check('قبل موعده وبعده بساعات: لا شيء', due('2026-12-25T15:00:00') == [] and due('2026-12-25T20:30:00') == [])
    check('ساعات الهدوء', due('2026-12-25T16:30:00', '16') == [])
    ev(f"openFromNotice({{ card: 'habit:{mom}', day: '2026-12-25', log: 'done' }})"); wait()
    check('زر «تمّت ✓» يسجّلها', ev(f"getDay('2026-12-25').v['h:{mom}']") == 1 and due('2026-12-25T16:30:00') == [])
    ev(f"openFromNotice({{ card: 'habit:{mom}', day: '2026-12-25', log: 'done' }})"); wait()
    check('وضغطه مرتين لا يلغيها', ev(f"getDay('2026-12-25').v['h:{mom}']") == 1)
    ev("openFromNotice({ card: 'habit:zzzz\"]', day: '2026-12-25', log: 'done' })")

    # ٧) الحد الأقصى والحذف والمسح
    ev("for (let i = 0; i < 6; i++) hbPut(Habits.clean({ list: [{ id: 'fill' + i, name: 'ع' + i, f: 'day', from: todayKey() }] }).list[0]); render()")
    click('[data-hb="new"]')
    check('الحادية عشرة لا تُضاف', ev("hbActive()") == 10 and pg.locator('#hbName').count() == 0)
    fajr = ev("setVal('2026-12-15', 'fajr', 'jamaa'), getDay('2026-12-15').v.fajr")
    click(f'[data-hb="one"][data-id="{mom}"]'); click('[data-hb="del"]')
    check('الحذف بعد تأكيد: العادة وسجلها فقط', dialogs and 'أتصل بأمي وأبي' in dialogs[-1] and ev(f"!hbFind('{mom}') && Object.values(S.days).every(d => !d.v['h:{mom}'])") and ev("getDay('2026-12-15').v.fajr") == fajr)
    check('لا تمرير أفقي', ev("document.documentElement.scrollWidth <= innerWidth"))
    if SHOTS:
        ev("document.documentElement.dataset.theme='dark'; render()"); click(f'[data-hb="one"][data-id="{gran}"]'); shot('7-dark'); pg.keyboard.press('Escape')
    pg.set_viewport_size({'width': 320, 'height': 640}); click('[data-hb="all"]'); click(f'#hbHost [data-hb="one"][data-id="{gran}"]'); click('[data-hb="edit"]')
    check('شاشة ٣٢٠: النافذة لا تفيض', ev("(() => { const s = document.querySelector('.hb-sheet'); return s.scrollWidth <= s.clientWidth && s.getBoundingClientRect().top >= 0 })()"))
    shot('8-small'); pg.keyboard.press('Escape')
    ev("ToolSync.drop('habits')")
    check('مسح البيانات يحذف العادات', ev("Habits.live(hbDoc()).length") == 0)
    check('لا أخطاء JavaScript', not errs, '; '.join(errs[:3]))
    b.close()

print(f"\n{sum(results)}/{len(results)} نجح")
sys.exit(0 if all(results) else 1)
