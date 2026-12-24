"""
رفيق — طي أقسام «اليوم» بنقرات حقيقية (وضع التجربة ?demo=1، بلا خادم)

    python tests/fold_test.py            # SHOTS=مجلد لحفظ لقطات الشاشات
"""
import sys, os
sys.stdout.reconfigure(encoding='utf-8')
from webserver import serve
from playwright.sync_api import sync_playwright

WEB = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web')
port = serve(WEB); SHOTS = os.environ.get('SHOTS')
results = []
def check(name, ok, detail=''):
    results.append(bool(ok)); print(f"{'✓' if ok else '✗'} {name}{(' — ' + str(detail)) if detail != '' and not ok else ''}")
SEED = """o => { document.querySelectorAll('.wn-sheet,.wn-dim').forEach(x => x.remove()); S.startDate = '2026-12-01';
  S.settings = { ...S.settings, gender: 'male', locationSet: true, openAll: false, targets: {}, location: { lat: 30.0444, lng: 31.2357, label: 'القاهرة', city: 'cairo' } }; S.settings.notify.level = 'off';
  const full = it => it.type === 'prayer' ? 'jamaa' : it.type === 'counter' ? { d: 1 } : it.type === 'count' ? it.full || it.max : it.type === 'pages' ? 9 : 1;
  const k = o.k || todayKey(); S.days[k] = { v: {} };
  for (const it of DAILY) if ((o.all || (o.secs || []).includes(it.section.id)) && !(o.skip || []).includes(it.id) && visibleOn(it, k)) S.days[k].v[it.id] = full(it);
  localStorage.removeItem('rafiq.todayFold'); foldLeave(); view = 'today'; cur = k; toolState.open = null; render(); scrollTo(0, 0); }"""

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, locale='ar', timezone_id='Africa/Cairo', service_workers='block')
    ctx.route('**/*', lambda r: r.abort() if 'supabase.co/' in r.request.url and '/npm/' not in r.request.url else r.continue_())
    pg = ctx.new_page(); pg.set_default_timeout(4000); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.clock.install(time='2026-12-24T15:20:00+02:00')
    pg.goto(f'http://127.0.0.1:{port}/?demo=1'); pg.clock.run_for(1500); pg.wait_for_timeout(1200)
    ev = pg.evaluate
    def at(when, **o): pg.clock.set_fixed_time(when); ev(SEED, o); pg.wait_for_timeout(120)
    def tap(sel): pg.locator(sel).first.click(); pg.wait_for_timeout(150)
    def leave(): tap('.tabbar [data-view="stats"]'); tap('.tabbar [data-view="today"]')
    modes = lambda: ev("Object.entries(foldUI.seen).map(([a, m]) => a + ':' + m).join(' ')")
    row = lambda i: pg.inner_text(f'.fd[data-td="{i}"]').replace('\n', ' | ')
    has = lambda i: pg.locator(f'#card-{i}').count() == 1
    def shot(n):
        if SHOTS: pg.wait_for_timeout(250); pg.screenshot(path=os.path.join(SHOTS, f'fd-{n}.png'), full_page=True)
    BASE = dict(secs=['fajr', 'dhuhr'], skip=['fajr_sunnah', 'morning'])

    # ١) العصر: المفتوح والمطوي
    at('2026-12-24T15:20:00+02:00', **BASE); prog = ev("JSON.stringify(dayProgress(todayKey()))"); h = ev("document.querySelector('#main').scrollHeight")
    check('حالات الأقسام', modes() == 'fajr:part duha:part dhuhr:ok asr:open maghrib:up isha:up night:up general:open good:extra', modes())
    check('ما بقي بالاسم، والمكتمل بنوعه، والقادم بموعده', 'باقٍ: سنة الفجر، أذكار الصباح' in row('fajr') and '3 / 5' in row('fajr') and 'اكتملت · جماعة' in row('dhuhr') and '5:01 م' in row('maghrib') and '3 بنود' in row('maghrib') and 'بعد العشاء' in row('night'), [row(x) for x in ('fajr', 'dhuhr', 'maghrib', 'night')])
    check('«الآن» على العصر وحده', pg.locator('.now-tag').count() == 1 and 'العصر' in pg.inner_text('.now-sec h2'))
    check('محاسبة الليل سطر نهاراً', 'محاسبة الليل' in row('reflect') and not has('reflect')); shot('1-asr')

    # ٢) لا طي تحت الإصبع
    tap('#card-asr [data-val="jamaa"]'); tap('#card-asr_after'); tap('#card-evening')
    check('اكتمل القسم ويبقى مفتوحاً', has('asr') and has('evening') and ev("getDay(todayKey()).v.asr") == 'jamaa')
    leave(); check('ويُطوى حين يعود للصفحة', 'اكتملت' in row('asr') and not has('asr'), modes())

    # ٣) الفتح والطي باليد
    tap('.fd[data-td="fajr"]'); check('السطر يفتح القسم كله', has('fajr_sunnah') and has('fajr'))
    tap('#card-morning'); leave(); check('وما فتحه يبقى بعد العودة', has('morning'))
    tap('.fd-head[data-td="fajr"] .fd-ch'); check('وسهم العنوان يطويه', not has('fajr') and 'باقٍ: سنة الفجر' in row('fajr'), row('fajr'))
    check('ولا يمسّ طي لوحات الإعدادات', ev("localStorage.getItem('rafiq.settingsOpen') === null && !document.querySelector('#main .folded')"))
    tap('.fd[data-td="reflect"]'); check('محاسبة الليل تُفتح', has('reflect'))
    tap('[data-td-all]'); check('فتح الكل', pg.locator('.fd').count() == 0 and pg.inner_text('[data-td-all]') == 'طي الأقسام' and has('sadaqa'), pg.locator('.fd').count())
    tap('[data-td-all]'); check('ثم طي الأقسام', pg.locator('.fd').count() >= 6 and not has('maghrib'))
    tap('.fd[data-td="good"]'); tap('#card-sadaqa [data-delta="1"]'); tap('.fd-head[data-td="good"] .fd-ch')
    check('أعمال الخير تذكر ما سُجّل', 'سجّلت 1' in row('good'), row('good'))

    # ٤) القفز من الشريط العلوي ومن التنبيه
    tap('.pd[data-id="maghrib"]'); check('الشريط العلوي يفتح القسم', has('maghrib'))
    ev("openFromNotice({ card: 'dhuhr' })"); pg.wait_for_timeout(200); check('والتنبيه كذلك', has('dhuhr'))
    ev("openFromNotice({ card: 'reflect' })"); pg.wait_for_timeout(200); check('وتنبيه محاسبة الليل', has('reflect'))

    # ٥) فائت، وليل، وفجر
    at('2026-12-24T15:20:00+02:00', secs=['fajr'])
    check('الظهر الفائت: أزرار الصلاة وحدها', has('dhuhr') and not has('dhuhr_pre') and 'باقي بنود الظهر: 3' in pg.inner_text('[data-td="dhuhr"]'), modes()); shot('2-missed')
    tap('#card-dhuhr [data-val="alone"]'); check('تسجيلها لا يخفيها', has('dhuhr')); tap('.fd-rest[data-td="dhuhr"]'); check('وباقي بنودها بضغطة', has('dhuhr_pre'))
    at('2026-12-24T21:30:00+02:00'); check('ليلاً: الصلوات الخمس ظاهرة', all(has(x) for x in ('fajr', 'dhuhr', 'asr', 'maghrib', 'isha')) and has('witr') and has('reflect') and not has('fajr_sunnah'), modes()); shot('3-night')
    at('2026-12-24T05:40:00+02:00'); check('وقت الفجر', modes().startswith('fajr:open duha:up dhuhr:up'), modes())
    at('2026-12-24T01:30:00+02:00'); check('بعد منتصف الليل: قيام الليل مفتوح', has('witr') and has('fajr'), modes())
    at('2026-12-24T16:58:00+02:00', **BASE); pg.clock.set_fixed_time('2026-12-24T17:02:00+02:00'); pg.clock.run_for(61000); pg.wait_for_timeout(200)
    check('دخل المغرب والصفحة مفتوحة: يُفتح، والعصر لا يُطوى', has('maghrib') and has('asr') and 'المغرب' in pg.inner_text('.now-sec h2'), modes())

    # ٦) تامّ، ويوم سابق، وسفر، وعذر
    at('2026-12-24T21:30:00+02:00', all=True); check('يوم تام: كل الأقسام أسطر', pg.locator('.fd.ok').count() == 8, modes()); shot('4-full')
    at('2026-12-24T15:20:00+02:00', all=True, k='2026-12-23', skip=['asr_after']); check('يوم سابق: الناقص مفتوح والتام مطوي', has('asr') and not has('fajr') and pg.locator('.now-tag').count() == 0 and has('reflect'), modes())
    at('2026-12-24T15:20:00+02:00', **BASE); ev("S.days[todayKey()].travel = true; foldLeave(); render()"); check('السفر: بلا خطأ، والباقي بلا السنن المرفوعة', 'اكتملت' in row('dhuhr'), row('dhuhr'))
    at('2026-12-24T15:20:00+02:00'); ev("S.settings.gender = 'female'; S.days[todayKey()] = { v: {}, excuse: true }; foldLeave(); render()"); check('العذر: لا صلوات، والأذكار باقية', not has('asr') and pg.locator('#main').inner_text().count('أيام العذر') > 0, modes())
    at('2026-12-25T12:30:00+02:00'); check('الجمعة: سننها مفتوحة', has('fri_kahf'), modes())

    # ٧) الإعداد، والنسبة، والمقاسات
    at('2026-12-24T15:20:00+02:00', **BASE); check('النسبة لا تتغيّر', ev("JSON.stringify(dayProgress(todayKey()))") == prog)
    ev("view = 'settings'; render()"); ev("(() => { const e = document.querySelector('[data-set=openAll]'); e.checked = true; e.dispatchEvent(new Event('change', { bubbles: true })) })()"); ev("view = 'today'; render()")
    h2 = ev("document.querySelector('#main').scrollHeight"); check('«مفتوحة دائماً»: الشكل القديم', pg.locator('.fd, .fd-all, .now-tag, .fd-head').count() == 0 and has('sadaqa') and has('reflect'))
    check('الطي يقصّر الصفحة أكثر من الثلث', h < h2 * .66, (h, h2)); ev("S.settings.openAll = false")
    for w in (320, 768, 844):
        pg.set_viewport_size({'width': w, 'height': 640}); ev("foldLeave(); render()"); pg.wait_for_timeout(150)
        bad = ev("[...document.querySelectorAll('.fd, .fd *, .fd-head *, .fd-rest')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.left < -1 || r.right > innerWidth + 1); }).length + (document.documentElement.scrollWidth > innerWidth ? 1 : 0)")
        check(f'عرض {w}: داخل الشاشة', bad == 0, bad)
    pg.set_viewport_size({'width': 390, 'height': 844})
    pg.focus('.fd[data-td="maghrib"]'); pg.keyboard.press('Enter'); pg.wait_for_timeout(150); check('لوحة المفاتيح تفتح ويبقى التركيز', has('maghrib') and ev("document.activeElement.getAttribute('aria-expanded')") == 'true')
    pg.emulate_media(color_scheme='dark'); ev("S.settings.theme = 'auto'; applyTheme()"); shot('5-dark')
    check('لا أخطاء JavaScript', not errs, errs[:3])
    b.close()
print(f'\n{sum(results)}/{len(results)} نجح')
sys.exit(0 if all(results) else 1)
