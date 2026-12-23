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
import sys, os, re
sys.stdout.reconfigure(encoding='utf-8')
from webserver import serve
from playwright.sync_api import sync_playwright

WEB = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web')
port = serve(WEB)
PART = sys.argv[1] if len(sys.argv) > 1 else ''   # results، أو tour، أو جزء من الجولة: tour:1/2 — لتعمل الأجزاء معاً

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
    # لا خادم حقيقي: نحظر Supabase وخوادم المساجد، والصوت (لا نشغّله في هذا الفحص)
    BLOCK = ('supabase.co/', 'overpass', 'nominatim', 'mp3quran', 'qurango', 'everyayah', 'hisnmuslim.com/audio', 'xaus.com')
    errs = []; pg = ctx = None
    def fresh():   # صفحة جديدة: جولة كل الأدوات في صفحة واحدة تملأ الذاكرة فينهار المتصفح على جهاز مشغول
        global pg, ctx
        if ctx: ctx.close()
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, locale='ar', permissions=[])
        ctx.route('**/*', lambda r: r.abort() if any(x in r.request.url for x in BLOCK) and '/npm/' not in r.request.url else r.continue_())
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
        pg.on('dialog', lambda d: d.accept())
        pg.goto(f'http://127.0.0.1:{port}/?demo=1'); pg.wait_for_function("document.readyState === 'complete'"); pg.wait_for_timeout(700)
        assert pg.evaluate("RAFIQ_DEMO && Auth.client === null && S.session.user.id === 'demo'"), 'not demo'
    fresh()

    tools = pg.evaluate("Object.keys(TOOLS_BY_ID)") if PART != 'results' else []
    if PART[:4] == 'tour' and PART[5:]: n, of = map(int, PART[5:].split('/')); tools = tools[n - 1::of]
    # ---------- ١) الجولة ----------
    print('— الجولة على كل زر —')
    for t in tools:
        if t == 'mosque': continue
        fresh(); e0 = len(errs)
        r = pg.evaluate(EXPLORE, [t, 160])
        # الأسماء الحسنى (بحث فقط) والقبلة (زر البوصلة الحية خارج الفحص) بلا أزرار أخرى
        check(f'جولة «{t}»: كل الأزرار بلا أخطاء', len(errs) == e0 and (r['clicks'] > 0 or t in ('names', 'qibla')),
              f"{r['clicks']} ضغطة على {r['distinct']} زراً" + (f" — {errs[e0:][:2]}" if len(errs) > e0 else ''))

    if PART[:4] == 'tour': b.close(); print(f'\n{sum(results)}/{len(results)} نجح'); sys.exit(0 if all(results) else 1)
    fresh()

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

    # سعر السوق: رد ثابت (٦٠٠٠ للجرام الخالص) → عيار ٢١ = ٥٢٥٠، والفضة ٣١٫١٠٣ دولار للأوقية × ٥٠ = ٥٠
    PRICE = {'xau': {'price': 6000, 'currency': 'EGP', 'unit': 'gram'}, 'silver_usd_oz': 31.1034768, 'fx_rate': 50, 'price_as_of': '2026-12-22T19:06:06Z', 'data_state': {'status': 'fresh'}}
    asked = []
    cors = {'access-control-allow-origin': '*'}
    ctx.route('**/xaus.com/**', lambda r: (asked.append(r.request.url), r.fulfill(json=PRICE, headers=cors)))
    check('الزكاة: رمز العملة يظهر لـ«عملة أخرى» فقط', not pg.is_visible('#zkCur'))
    check('الزكاة: السعر المكتوب باليد لا يتغيّر', pg.evaluate("zkFetchPrice().then(() => zkPrefs().goldPrice)") == '4000' and not asked)
    pg.click('[data-zk-auto]'); pg.wait_for_timeout(500)
    check('الزكاة: سعر السوق يملأ الذهب بعياره والفضة', [pg.input_value('#zkGold'), pg.input_value('#zkSilver')] == ['5250', '50'] and len(asked) == 1 and asked[0].endswith('currency=EGP&unit=gram&compact=1'), asked)
    pg.select_option('[data-zk-pref="goldK"]', '24'); pg.wait_for_timeout(200)
    check('الزكاة: تغيير العيار يغيّر السعر', pg.input_value('#zkGold') == '6000')
    ctx.route('**/xaus.com/**', lambda r: r.abort())
    pg.select_option('#zkCode', 'SAR'); pg.wait_for_timeout(500)
    check('الزكاة: بلا شبكة لا يبقى سعر عملة أخرى، ويُطلب كتابته', pg.input_value('#zkGold') == '' and 'تعذّر' in pg.inner_text('#zkPrice'))
    check('الزكاة: رد بعملة أخرى أو غير متاح يُرفض', pg.evaluate("p => zkParsePrice(p, 'SAR') === null && zkParsePrice({ ...p, data_state: { status: 'unavailable' } }, 'EGP') === null && zkParsePrice({}, 'EGP') === null", PRICE))
    # الحول: سنة هجرية (لا ميلادية)، ويوم ٣٠ في شهر من ٢٩، والحذف
    pg.fill('#zkStart', '2026-03-10'); pg.dispatch_event('#zkStart', 'change'); pg.wait_for_timeout(300)
    hw = pg.evaluate("(() => { const dn = zkNextDue('2026-03-10', zkDn('2026-03-10')), a = hjOf(zkDn('2026-03-10')), b = hjOf(dn); return [b.y - a.y, b.m === a.m && b.d === a.d, dn - zkDn('2026-03-10'), zakatDueKey() === zkKey(dn)]; })()")
    check('الحول: بعد سنة هجرية بنفس اليوم والشهر (٣٥٤–٣٥٥ يوماً)', hw[0] == 1 and hw[1] and hw[2] in (354, 355) and hw[3], hw)
    check('الحول: لا يضيع موعد في أي يوم من ٦ سنوات', pg.evaluate("(() => { const t = zkDn('2026-01-01'); for (let i = 0; i < 2200; i++) { const s = zkKey(t - i), n = zkNextDue(s, t); if (n === null || n < t || n - t > 356) return s; } return true; })()") is True)
    check('الحول: في يومه يبقى اليوم، وبعده ينتقل للسنة التالية', pg.evaluate("(() => { const s = '2024-05-05', d = zkNextDue(s, zkDn('2026-01-01')); return zkNextDue(s, d) === d && zkNextDue(s, d + 1) > d + 350; })()"))
    pg.evaluate("document.getElementById('zkRemind').click()"); pg.wait_for_timeout(200)
    check('الحول: إيقاف التذكير لا يرسل موعداً', pg.evaluate("zakatDueKey() === '' && !!zkHawl()"))
    pg.click('[data-zk-hawl-clear]'); pg.wait_for_timeout(200)
    check('الحول: الحذف يبقى محذوفاً بعد الدمج مع جهاز آخر', pg.evaluate("S.settings.zakat === null && Merge.settings({ zakat: { start: '2026-01-01' } }, 1, JSON.parse(JSON.stringify(S.settings)), 2).settings.zakat === null && !document.getElementById('zkDue')"))
    pg.evaluate("toolState.open = null; view = 'today'; render(); openFromNotice({ card: 'zakat' })"); pg.wait_for_timeout(200)
    check('تنبيه الزكاة يفتح الحاسبة من صفحة اليوم', pg.evaluate("view === 'tools' && toolState.open === 'zakat' && !!document.getElementById('zkGold')"))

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
    # بحث بالحال
    openTool('dua', 900); pg.fill('#duMood', 'أنا قلقان'); pg.wait_for_timeout(200)
    check('بِمَ تشعر؟: «أنا قلقان» يعرض أدعية الهم، والحقل يحتفظ بالتركيز', 'الهم والحزن' in pg.inner_text('#duMoodList') and pg.evaluate("document.activeElement.id === 'duMood' && duBrowse.hidden"))
    pg.fill('#duMood', 'عايز أموت'); pg.wait_for_timeout(200)
    check('بِمَ تشعر؟: كلام إيذاء النفس يطلب المساعدة أولاً', pg.locator('#duMoodList > :first-child.du-urgent').count() == 1)
    pg.evaluate("window.__copied = ''; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: t => { window.__copied = t; return Promise.resolve(); } } })")
    pg.click('[data-du-mood="fear"]'); pg.wait_for_timeout(200); e0 = len(errs)
    pg.locator('#duMoodList [data-du-copy="h:128"]').click(); pg.wait_for_timeout(300)
    check('بِمَ تشعر؟: نسخ من النتائج', pg.evaluate("__copied === duaData.hisn['36'].items.find(x => x.id === 128).text"), pg.evaluate("__copied"))
    for sel, what in (('[data-du-share="h:128"]', 'حصن المسلم'), ('[data-du-share^="v:"]', 'آية')):
        openTool('dua', 500); pg.evaluate("moodReset(); moodState.id = 'fear'; render()"); pg.locator('#duMoodList ' + sel).first.click(); pg.wait_for_timeout(900)
        check(f'بِمَ تشعر؟: مشاركة {what} من النتائج تفتح الورقة', pg.evaluate("!!shState && (shState.kind === 'dhikr' ? !!shState.text : shState.s === 28 && shState.a === 21) && !JSON.stringify(shState).includes('undefined')") and pg.is_visible('#shCanvas') and len(errs) == e0, errs[e0:] or pg.evaluate("JSON.stringify(shState).slice(0, 160)"))
        pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    openTool('dua', 500); pg.fill('#duMood', 'قققق'); pg.wait_for_timeout(200)
    check('بِمَ تشعر؟: لا نتيجة = رسالة واضحة', 'لم نجد' in pg.inner_text('#duMoodList'))
    bad = pg.evaluate("Moods.LIST.filter(m => !moodCards([m]).length || moodCards([m]).join('').includes('undefined')).map(m => m.id)")
    check('بِمَ تشعر؟: كل حال يعرض بطاقات', bad == [], bad)
    pg.click('[data-du-mood="debt"]'); pg.wait_for_timeout(200); pg.click('[data-du-mood="debt"]'); pg.wait_for_timeout(200)
    check('بِمَ تشعر؟: الضغطة الثانية على الشريحة تعيد الأبواب', pg.evaluate("!duBrowse.hidden && !duMoodList.innerHTML.trim()"))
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

    # أصغر الشاشات: أزرار المصحف كلها داخل العرض
    pg.evaluate("qGo(2, 255)"); pg.wait_for_timeout(700); bad = []
    for w in (320, 340, 360):
        pg.set_viewport_size({'width': w, 'height': 640}); pg.wait_for_timeout(150)
        bad += pg.evaluate("w => [...document.querySelectorAll('#main .topbar button')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.left < 0 || r.right > w); }).map(e => w + ': ' + e.getAttribute('aria-label'))", w)
    pg.set_viewport_size({'width': 390, 'height': 844})
    check('أزرار المصحف داخل الشاشة على ٣٢٠ و٣٤٠ و٣٦٠', not bad, bad)

    # الإذاعة: القائمة معروضة بلا تشغيل
    pg.evaluate("rdState.tab = 'countries'"); openTool('radio', 600)   # إذاعات الدول مدمجة؛ القرّاء من الشبكة
    check('الإذاعة: القائمة معروضة', pg.locator('#main [data-rd-id]').count() > 3, pg.locator('#main [data-rd-id]').count())

    check('لا أخطاء JavaScript في الفحص كله', not errs, errs[:3])
    b.close()

ok = sum(results)
print(f'\n{ok}/{len(results)} نجح')
sys.exit(0 if ok == len(results) else 1)
