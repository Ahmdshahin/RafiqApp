"""
رفيق — فحص الأدوات كلها بنقرات حقيقية (وضع التجربة ?demo=1: تخزين في الذاكرة، بلا خادم ولا حساب)

    python tests/tools_test.py

جزءان:
  ١) جولة: يفتح كل أداة ويضغط كل زر ظاهر فيها مرة (وما يظهر بعده من صفحات فرعية وأوراق)،
     ويرجع للخلف حين تنتهي الأزرار الجديدة — ويفشل عند أي خطأ JavaScript.
     لا يضغط: النسخ والمشاركة (الحافظة وورقة النظام)، والروابط الخارجية، وأزرار الصوت (شبكة)،
     وأقرب مسجد (خوادم حقيقية — في device_test.py).
  ٢) نتائج: لكل أداة وظيفتها الأساسية بقيمة معروفة (الزكاة، التحويل الهجري، القبلة، المواقيت…).
"""
import sys, os, re, functools, http.server, threading, socket
sys.stdout.reconfigure(encoding='utf-8')
from playwright.sync_api import sync_playwright

WEB = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web')
with socket.socket() as s:
    s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer.request_queue_size = 128   # نحو ٦٠ ملفاً دفعة واحدة: الطابور الافتراضي (٥) يرفض بعضها
srv = http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(Q, directory=WEB))
threading.Thread(target=srv.serve_forever, daemon=True).start()

results = []
def check(name, ok, detail=''):
    results.append(bool(ok)); print(f"{'✓' if ok else '✗'} {name}{(' — ' + str(detail)) if detail != '' else ''}")
AR = str.maketrans('٠١٢٣٤٥٦٧٨٩', '0123456789')
digits = lambda t: re.sub(r'[٬,\s]', '', (t or '').translate(AR))

# الجولة داخل الصفحة: توقيع كل زر = أداته + خصائص data + أول نصه؛ نضغط أول زر ظاهر لم نضغطه،
# وإن لم يبق جديد نضغط زر رجوع (data-*-back / data-lib-home) ثم نكمل.
EXPLORE = r"""async ([tool, max]) => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const SKIP = '[data-tool-back],[data-act="tab"],a[href],[data-nw-copy],[data-du-copy],[data-mn-copy],[data-nf-copy],[data-copy-key],'
    + '[data-du-share],[data-dk-share],[data-q-share],[data-share],[data-dk-play],[data-dk-playall],.q-playbtn,[data-q-play],[data-q-pause],'
    + '[data-rd-id],[data-locate],[data-act="locate-me"],[data-qibla="live"],[type="file"]';
  const BACK = '[data-nw-back],[data-du-back],[data-mn-back],[data-nf-back],[data-lib-home],[data-adhkar-back],[data-iq-close],[data-ts-add-close],[data-ts-mine-close],.sheet-close,[data-close]';
  const visible = el => el.getClientRects().length && !el.disabled && getComputedStyle(el).visibility !== 'hidden';
  const sig = el => [...el.attributes].filter(a => a.name.startsWith('data-')).map(a => a.name + '=' + a.value).join('&') + '|' + el.textContent.trim().slice(0, 16);
  const open = async () => { if (view !== 'tools' || toolState.open !== tool) { view = 'tools'; toolState.open = tool; render(); await wait(350); } };
  const done = new Set(); let clicks = 0, backs = 0;
  await open();
  for (let i = 0; i < max; i++) {
    await open();
    const all = [...document.querySelectorAll('#main button, #main [role="button"], .sheet button, [role="dialog"] button, .ts-menu button')]
      .filter(el => visible(el) && !el.closest('nav') && !el.matches(SKIP));
    const fresh = all.find(el => !done.has(sig(el)) && !el.matches(BACK));
    if (fresh) { done.add(sig(fresh)); fresh.click(); clicks++; await wait(120); continue; }
    const back = all.find(el => el.matches(BACK)) || [...document.querySelectorAll(BACK)].find(visible);
    if (!back || backs > 60) break;
    back.click(); backs++; await wait(150);
  }
  return { clicks, backs, distinct: done.size };
}"""

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, locale='ar', permissions=[])
    # لا خادم حقيقي: نحظر Supabase وخوادم المساجد، والصوت (لا نشغّله في هذا الفحص)
    BLOCK = ('supabase.co/', 'overpass', 'nominatim', 'mp3quran', 'qurango', 'everyayah', 'hisnmuslim.com/audio')
    ctx.route('**/*', lambda r: r.abort() if any(x in r.request.url for x in BLOCK) and '/npm/' not in r.request.url else r.continue_())
    pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.on('dialog', lambda d: d.accept())
    pg.goto(f'http://127.0.0.1:{port}/?demo=1'); pg.wait_for_timeout(1800)
    assert pg.evaluate("RAFIQ_DEMO && Auth.client === null && S.session.user.id === 'demo'"), 'not demo'

    tools = pg.evaluate("Object.keys(TOOLS_BY_ID)")
    # ---------- ١) الجولة ----------
    print('— الجولة على كل زر —')
    for t in tools:
        if t == 'mosque': continue
        e0 = len(errs)
        r = pg.evaluate(EXPLORE, [t, 160])
        # الأسماء الحسنى (بحث فقط) والقبلة (زر البوصلة الحية خارج الفحص) بلا أزرار أخرى
        check(f'جولة «{t}»: كل الأزرار بلا أخطاء', len(errs) == e0 and (r['clicks'] > 0 or t in ('names', 'qibla')),
              f"{r['clicks']} ضغطة على {r['distinct']} زراً" + (f" — {errs[e0:][:2]}" if len(errs) > e0 else ''))
        pg.evaluate("toolState.open = null; view = 'tools'; render()")

    # ---------- ٢) النتائج ----------
    print('— النتائج —')
    def openTool(t, ms=600): pg.evaluate(f"view='tools'; toolState.open='{t}'; render()"); pg.wait_for_timeout(ms)
    main = lambda: pg.inner_text('#main')

    # الأذكار: الضغط على الذكر ينقص عدّه
    pg.evaluate("localStorage.setItem(READ_KEY, 'scroll')"); openTool('adhkar')   # الجولة قد تتركها على وضع الصفحات
    pg.evaluate("adhkarState.cat = null; render()"); pg.click('[data-adhkar-cat="morning"]'); pg.wait_for_timeout(500)
    cnt = lambda: pg.evaluate("remainingFor('morning', catItems(CAT_BY_ID.morning).find(x => x.id === 94), adhkarProgress())")
    c0 = cnt(); pg.click('.dk-card[data-dk="94"]'); pg.wait_for_timeout(200)
    check('الأذكار: الضغط على «سبحان الله وبحمده» ينقص العدّ', cnt() == c0 - 1, f'{c0} → {cnt()}')

    # المسبحة: الضغط يزيد العدّ
    openTool('tasbeeh')
    n0 = pg.evaluate("tsLoad().count || 0"); pg.click('#tsTap'); pg.click('#tsTap'); pg.wait_for_timeout(200)
    check('المسبحة: ضغطتان تزيدان العدّ ٢', pg.evaluate("tsLoad().count || 0") == n0 + 2)

    # الزكاة: سعر ذهب عيار ٢١ = ٤٠٠٠ → النصاب (٨٥ جم خالص) ≈ ٣٨٨٬٥٧١؛ نقد ٥٠٠٬٠٠٠ فوقه والزكاة ١٢٬٥٠٠
    pg.evaluate("zkState.v = {}; localStorage.removeItem(ZK_PREFS_KEY)"); openTool('zakat')
    pg.click('[data-zk-basis="gold"]'); pg.wait_for_timeout(200)   # الجولة قد تتركه على نصاب الفضة
    pg.fill('#zkGold', '4000'); pg.dispatch_event('#zkGold', 'input')
    pg.fill('#zk-cash', '500000'); pg.dispatch_event('#zk-cash', 'input'); pg.wait_for_timeout(300)
    z = pg.evaluate("zkCalc()"); out = digits(pg.inner_text('#zkResult'))
    check('الزكاة: ٥٠٠٬٠٠٠ فوق النصاب، والواجب ١٢٬٥٠٠', z['due'] and '12500' in out and 388000 < z['nisab'] < 389000, f"due={z['due']} net={z['net']} | {pg.inner_text('#zkResult')[:80]!r}")
    pg.fill('#zk-cash', '1000'); pg.dispatch_event('#zk-cash', 'input'); pg.wait_for_timeout(200)
    check('الزكاة: ١٬٠٠٠ دون النصاب لا زكاة', not pg.evaluate("zkCalc().due"))

    # التقويم الهجري: ٢١ ديسمبر ٢٠٢٦ = ١٢ رجب ١٤٤٨ (أم القرى)
    openTool('hijri')
    pg.evaluate("hjState.conv = 'g2h'; render()"); pg.wait_for_timeout(300)
    pg.fill('#hjG', '2026-12-21'); pg.dispatch_event('#hjG', 'change'); pg.dispatch_event('#hjG', 'input'); pg.wait_for_timeout(300)
    hj = pg.inner_text('#hjOut')
    check('الهجري: ٢١ ديسمبر ٢٠٢٦ ← ١٢ رجب ١٤٤٨', '12' in digits(hj) and 'رجب' in hj and '1448' in digits(hj), hj.strip()[:60])

    # أسماء الله الحسنى: ٩٩ اسماً، والبحث يصفّي
    openTool('names', 900)
    total = pg.locator('#main .nm-card').count()
    pg.fill('#nmSearch', 'الرحيم'); pg.dispatch_event('#nmSearch', 'input'); pg.wait_for_timeout(300)
    found = pg.locator('#main .nm-card').count()
    check('الأسماء الحسنى: ٩٩ اسماً، والبحث عن «الرحيم» يصفّيها', total == 99 and 1 <= found < 10, f'{total} → {found}')
    pg.fill('#nmSearch', ''); pg.dispatch_event('#nmSearch', 'input')

    # القبلة من القاهرة ≈ ١٣٦°
    openTool('qibla')
    qb = pg.evaluate("qiblaBearing(30.0444, 31.2357)")
    check('القبلة: من القاهرة ١٣٦° تقريباً', 135 < qb < 137.5, f'{qb:.1f}°')

    # المواقيت: الصلوات الخمس بالترتيب، واليوم التالي، والإقامة تُحفظ
    openTool('times', 800)
    pt = pg.evaluate("(() => { const t = prayerTimesFor(todayKey()); return ['fajr','sunrise','dhuhr','asr','maghrib','isha'].map(k => +t[k]) })()")
    check('المواقيت: الفجر < الشروق < الظهر < العصر < المغرب < العشاء', all(pt[i] < pt[i + 1] for i in range(5)))
    lab0 = pg.inner_text('.pt-daynav .label'); pg.click('.pt-daynav [data-delta="1"], .pt-daynav [data-times-day="1"]'); pg.wait_for_timeout(300)
    check('المواقيت: «اليوم التالي» يغيّر التاريخ', pg.inner_text('.pt-daynav .label') != lab0)
    iq0 = pg.evaluate("iqamaMin('dhuhr')")
    pg.click('[data-times-iqama]'); pg.wait_for_timeout(300)
    step = pg.locator('[data-iq-step="dhuhr"][data-delta="1"]').first
    if step.count():
        step.click(); pg.click('[data-iq-save]'); pg.wait_for_timeout(300)
        iq1 = pg.evaluate("iqamaMin('dhuhr')")
        check('المواقيت: تعديل دقائق إقامة الظهر يُحفظ', iq1 != iq0, f'{iq0} → {iq1}')
    else:
        check('المواقيت: ورقة الإقامة فيها أزرار الدقائق', False, pg.evaluate("[...document.querySelectorAll('[data-iq-step]')].slice(0,3).map(b => b.outerHTML.slice(0,90))"))

    # الأربعون النووية: الحديث الأول
    openTool('nawawi', 900); pg.locator('[data-nw-open]').first.click(); pg.wait_for_timeout(400)
    check('النووية: الحديث الأول «إنما الأعمال بالنيات»', 'الأعمال' in main() and 'بالنيات' in re.sub('[\u064B-\u0652\u0670]', '', main()))

    # الدعاء: فئة تفتح أدعيتها
    openTool('dua', 900); pg.locator('[data-du-cat]').first.click(); pg.wait_for_timeout(400)
    check('الدعاء: الفئة الأولى تفتح أدعيتها', pg.locator('#main [data-du-copy], #main .du-card, #main .dk-card').count() > 0)

    # المكتبة: كتاب ثم فصل
    openTool('library', 900); pg.locator('[data-lib-book]').first.click(); pg.wait_for_timeout(600)
    has_ch = pg.locator('[data-lib-ch]').count()
    if has_ch: pg.locator('[data-lib-ch]').first.click(); pg.wait_for_timeout(600)
    check('المكتبة: كتاب ثم فصل يُعرض نصه', has_ch > 0 and len(main()) > 400, f'{has_ch} فصلاً، {len(main())} حرف')

    # العمرة والحج: مسار ثم خطواته
    openTool('manasik', 900); pg.locator('[data-mn-path]').first.click(); pg.wait_for_timeout(400)
    check('العمرة والحج: المسار يعرض خطواته', pg.locator('[data-mn-step]').count() > 1, pg.locator('[data-mn-step]').count())

    # النوافل والرقية
    openTool('nawafil', 900); pg.locator('[data-nf-open]').first.click(); pg.wait_for_timeout(400)
    check('النوافل: تفتح صفحة النافلة', pg.locator('[data-nf-back]').count() > 0)
    openTool('ruqyah', 900)
    check('الرقية: آياتها وأدعيتها معروضة', pg.locator('#main [data-rq]').count() > 3, pg.locator('#main [data-rq]').count())

    # القرآن: الفاتحة ٧ آيات، والصفحة الأولى تُعرض
    openTool('quran', 900); pg.evaluate("loadQuran()"); pg.wait_for_timeout(1500)
    check('القرآن: الفاتحة ٧ آيات والبقرة ٢٨٦', pg.evaluate("qSurah(1).count === 7 && qSurah(2).count === 286"))

    # الإذاعة: القائمة معروضة بلا تشغيل
    pg.evaluate("rdState.tab = 'countries'"); openTool('radio', 600)   # إذاعات الدول مدمجة؛ القرّاء من الشبكة
    check('الإذاعة: القائمة معروضة', pg.locator('#main [data-rd-id]').count() > 3, pg.locator('#main [data-rd-id]').count())

    check('لا أخطاء JavaScript في الفحص كله', not errs, errs[:3])
    b.close()

ok = sum(results)
print(f'\n{ok}/{len(results)} نجح')
sys.exit(0 if ok == len(results) else 1)
