"""
رفيق — فحص «شاشة رمضان» بنقرات حقيقية (وضع التجربة ?demo=1: تخزين في الذاكرة، بلا خادم)

    python tests/ramadan_test.py            # SHOTS=مجلد لحفظ لقطات الشاشات
"""
import sys, os
sys.stdout.reconfigure(encoding='utf-8')
from webserver import serve
from playwright.sync_api import sync_playwright

WEB = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web')
port = serve(WEB)

results = []
def check(name, ok, detail=''):
    results.append(bool(ok)); print(f"{'✓' if ok else '✗'} {name}{(' — ' + str(detail)) if detail else ''}")
SHOTS = os.environ.get('SHOTS')

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, locale='ar', timezone_id='Africa/Cairo')
    ctx.route('**/*', lambda r: r.abort() if 'supabase.co/' in r.request.url and '/npm/' not in r.request.url else r.continue_())
    pg = ctx.new_page(); pg.set_default_timeout(4000); pg.set_default_navigation_timeout(20000); errs = []; dialogs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.on('dialog', lambda d: (dialogs.append(d.message), d.accept()))
    pg.clock.install(time='2027-02-14T15:30:00+02:00')   # ٧ رمضان ١٤٤٨، الأحد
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
        pg.screenshot(path=os.path.join(SHOTS, f'rm-{n}.png'))
    T = lambda sel='#main': pg.inner_text(sel) if pg.locator(sel).count() else ''
    def at(when, setup=''):   # ساعة أخرى: نضبطها ثم نعيد الرسم
        pg.clock.set_fixed_time(when); ev("s => { eval(s); toolState.open = null; view = 'today'; cur = todayKey(); render(); }", setup); wait()
    def ramadan(): ev("view='tools'; openTool('ramadan')"); pg.wait_for_timeout(450)
    pg.clock.set_fixed_time('2027-02-14T15:30:00+02:00')
    ev("""() => { S.startDate = '2026-12-01'; S.settings = { ...S.settings, gender: 'male', locationSet: true, location: { lat: 30.0444, lng: 31.2357, label: 'القاهرة', city: 'cairo' }, targets: {} }; S.days = {};
      for (let i = 0; i < 6; i++) S.days[addDays('2027-02-08', i)] = i === 3 ? { v: { quran: 20 }, travel: true } : { v: { fast_ramadan: 1, taraweeh: 8, quran: 22 } }; render(); }""")

    # ١) كارت «اليوم»
    check('كارت واحد في «اليوم» بدل بطاقات رمضان', pg.locator('.rm-card').count() == 1 and pg.locator('.ss-khatma').count() == 0 and pg.locator('#card-fast_ramadan').count() == 1)
    check('العدّاد إلى المغرب ٥:٤٣', T('.rm-card').split('\n')[:2] == ['باقٍ على الإفطار', '2:13'] or '2:1' in T('.rm-card'), T('.rm-card'))
    shot('1-today', '.rm-card')
    p0 = ev("dayProgress(todayKey()).total")
    click('.rm-card'); pg.wait_for_timeout(400)

    # ٢) النهار
    m = T()
    check('شاشة النهار', all(x in m for x in ['رمضان 1448', 'اليوم 7 · ', 'باقٍ على الإفطار', '130 من 604', 'وردك اليوم 21', 'أمس 8 ركعات', 'صيام اليوم', 'صمت 5 أيام', 'تراويح 5 ليالٍ']), m[:400])
    check('لا دعاء إفطار نهاراً ولا عشر', 'دعاء الإفطار' not in m and 'ليلة القدر' not in m)
    click('#card-fast_ramadan'); check('الصيام يُسجَّل لليوم ويبقى في الشاشة', ev("!!getDay('2027-02-14').v.fast_ramadan && toolState.open === 'ramadan'"))
    check('النسبة لم يتغيّر مجموعها', ev("dayProgress(todayKey()).total") == p0)
    click('[data-rm="goal-open"]'); click('[data-rm="goal"][data-v="2"]')
    check('ختمتان: ١٢٠٨ صفحات', 'من 1208 صفحة' in T()); shot('2-day', '.pt-hero')
    ev("S.settings.ramKhatma = 1; render()")
    ev("window._real = pushSync; window._push = null; window.pushSync = () => { window._push = pushTypes(S.settings.notify); }"); pg.click('.rm-sw .switch'); pg.wait_for_timeout(450)
    check('ويصل للخادم فوراً مع الاشتراك', ev("_push && _push.ramadan.suhoor") is True, ev('_push'))
    check('تذكير السحور يُحفظ', ev("S.settings.suhoor") is True)
    ev("cur = '2027-02-10'; view='tools'; render()"); click('[data-id="taraweeh"][data-delta="1"]'); pg.wait_for_timeout(50)
    check('التسجيل ليوم الشاشة لا لليوم المفتوح في «اليوم»', ev("[getDay('2027-02-14').v.taraweeh, getDay('2027-02-10').v.taraweeh, cur]") == [2, 8, '2027-02-10'], ev("[getDay('2027-02-14').v.taraweeh, getDay('2027-02-10').v.taraweeh, cur]"))

    # ٣) الشهر وضبط أوله
    click('[data-rm="month"]')
    check('الشهر: ٢٩ يوماً، والسفر مميّز', pg.locator('.rm-cal button').count() == 29 and pg.locator('.rm-cal .ex').count() == 1 and pg.locator('.rm-cal .fast').count() == 6)
    shot('3-month')
    click('[data-rm="start"][data-v="1"]')
    check('بعده بيوم: اليوم ٦، والشهر ٢٩', ev("[hijriOf(todayKey()).d, Seasons.monthLength(seasonCtx(), todayKey())]") == [6, 29])
    check('والتقويم المنبثق يتبعه', ev("calState.month='2027-02-01'; const d=document.createElement('div'); d.innerHTML=renderCalendar(); d.querySelector('[data-k=\"2027-02-09\"] small').textContent") == '1')
    pg.wait_for_timeout(350); check('وضبط الشهر يصل للخادم', ev("JSON.stringify(_push.ramadan.hilal)") == '{"1448":{"s":1,"n":null}}', ev('_push'))
    ev("toolState.open=null; view='today'; cur=todayKey(); render()")
    check('وتاريخ «اليوم» يتبعه', '6 رمضان 1448' in T('.greet-title + .subtitle'), T('.greet-title + .subtitle'))
    ramadan(); click('[data-rm="month"]'); click('[data-rm="start"][data-v="0"]')
    check('الرجوع للتقويم يحذف الضبط', ev("JSON.stringify(S.settings.hilal)") == '{}')
    click('[data-rm="day"][data-v="2027-02-11"]')
    check('الضغط على يوم يفتحه في «اليوم»', ev("[view, cur]") == ['today', '2027-02-11'])

    # ٤) الليل: بعد المغرب، وبعد منتصف الليل
    at('2027-02-14T17:50:00+02:00'); ramadan(); m = T()
    check('بعد المغرب: ليلة ٨، ودعاء الإفطار، والوتر', all(x in m for x in ['ليلة 8 · ', 'باقٍ على نهاية السحور', 'دعاء الإفطار']) and ev("duaData.hisn['68'].items[0].text.includes(document.querySelector('.ss-dua p').textContent)") and pg.locator('#card-witr').count() == 1 and '((' not in T('.ss-dua'), m[:300])
    shot('4-night')
    at('2027-02-14T19:30:00+02:00'); ramadan(); check('وبعد نصف ساعة يختفي الدعاء', 'دعاء الإفطار' not in T())
    at('2027-02-15T02:00:00+02:00'); ramadan()
    check('٢ صباحاً: ما زالت ليلة ٨، والتراويح لأمس، ولا صيام', 'ليلة 8 ·' in T() and 'تُسجَّل ليوم الأحد' in T() and pg.locator('#card-fast_ramadan').count() == 0, T()[:300])
    click('[data-id="taraweeh"][data-delta="1"]'); pg.wait_for_timeout(50)
    ev("{ const i = document.createElement('input'); i.dataset.act = 'counter-n'; i.dataset.id = 'istighfar'; i.value = 5; document.querySelector('[data-rm-day]').appendChild(i); i.dispatchEvent(new Event('change', { bubbles: true })) }"); pg.wait_for_timeout(50)
    check('والعدد المكتوب لأمس أيضاً', ev("!!getDay('2027-02-14').v.istighfar && !getDay('2027-02-15').v.istighfar"))
    check('وتُحفظ لأمس', ev("[getDay('2027-02-14').v.taraweeh, getDay('2027-02-15').v.taraweeh || 0, cur]") == [4, 0, '2027-02-15'])

    # ٥) التذكير والتطبيق مفتوح
    due = lambda when: (pg.clock.set_fixed_time(when), ev("(() => { S.settings.notify.level='custom'; const t = S.settings.notify.types; S.settings.notify.types = { prayerTime: true }; const r = dueReminders(new Date(), {}, notifyTimes(todayKey()), true, null).map(x => [x.id, x.body]); S.settings.notify.types = t; S.settings.notify.level='off'; return r })()"))[1]
    r = due('2027-02-15T04:30:00+02:00')
    check('السحور قبل الفجر بـ٤٥ دقيقة', [x[0] for x in r] == ['suhoor'] and '٤٥ دقيقة' in r[0][1] and '٥:٠٨' in r[0][1], r)
    check('لا قبله', due('2027-02-15T04:10:00+02:00') == [])
    check('سطر الإفطار في تنبيه المغرب', any(x[0] == 'time-maghrib' and 'دعاء الإفطار' in x[1] for x in due('2027-02-15T17:46:00+02:00')))
    ev("S.days['2027-02-14'].travel = true"); check('لا سحور في السفر', due('2027-02-15T04:30:00+02:00') == []); ev("delete S.days['2027-02-14'].travel")
    ev("openFromNotice({ card: 'ramadan' })"); pg.wait_for_timeout(450); check('الضغط على التنبيه يفتح الشاشة', ev("toolState.open") == 'ramadan')

    # تتبدّل وحدها والشاشة مفتوحة (بلا رسم منّا)
    at('2027-02-14T17:42:50+02:00'); ramadan(); a = T(); pg.clock.set_fixed_time('2027-02-14T17:43:30+02:00'); pg.clock.run_for(2500); pg.wait_for_timeout(100)
    check('المغرب: من النهار إلى الليل وحدها', 'باقٍ على الإفطار' in a and 'ليلة 8' in T() and 'دعاء الإفطار' in T(), [a[:120], T()[:200]])
    pg.clock.set_fixed_time('2027-02-14T18:20:00+02:00'); pg.clock.run_for(21000); pg.wait_for_timeout(100); check('والدعاء يختفي بعد نصف ساعة وحده', pg.locator('.rm-iftar').count() == 0 and 'ليلة 8' in T())
    at('2027-02-15T05:07:50+02:00'); ramadan(); a = T(); pg.clock.set_fixed_time('2027-02-15T05:08:30+02:00'); pg.clock.run_for(2500); pg.wait_for_timeout(100)
    check('الفجر: من الليل إلى النهار وحدها', 'نهاية السحور' in a and 'باقٍ على الإفطار' in T() and 'اليوم 8' in T(), T()[:200])

    # ٦) العشر الأواخر، واليوم ٢٩، والعيد، والحصاد
    at('2027-02-27T18:30:00+02:00'); check('كارت «اليوم» يذكر الليلة', 'ليلة 21 من العشر' in T('.rm-card'), T('.rm-card')); ramadan()
    check('ليلة ٢١ وترية، بدعائها وبنودها', all(x in T() for x in ['العشر الأواخر', 'من الليالي الوترية', 'الليلة: ليلة 21', 'ابن ماجه', 'عَفُوٌّ']) and pg.locator('#card-itikaf').count() == 1, T()[:200]); shot('5-last10')
    at('2027-02-28T02:00:00+02:00'); ramadan(); check('٢ صباحاً: ما زالت ليلة ٢١', 'الليلة: ليلة 21' in T() and pg.locator('.rm-nights .now').inner_text() == '21' and pg.locator('.rm-nights span').count() == 9 and 'ليلة 22' not in T())
    at('2027-03-08T16:00:00+02:00'); ramadan()
    check('يوم ٢٩: زكاة الفطر وسؤال العيد', 'زكاة الفطر' in T() and 'هل غداً العيد في بلدك؟' in T()); shot('6-day29')
    click('[data-ssn="fitr"]'); check('زكاة الفطر تُسجَّل من الشاشة', ev("S.settings.fitr") == 1448)
    click('[data-rm="len"][data-v="30"]'); check('٣٠ يوماً: غداً من رمضان، والسؤال يختفي', ev("hijriOf('2027-03-09').d") == 30 and 'هل غداً' not in T())
    ev("S.settings.hilal = null"); at('2027-03-08T18:30:00+02:00'); ramadan()
    check('ليلة العيد: لا عدّاد ولا تراويح', 'الليلة ليلة العيد' in T() and pg.locator('#card-taraweeh').count() == 0 and pg.locator('#ptCountdown').count() == 0)
    at('2027-03-11T12:00:00+02:00'); check('«اليوم» بعد العيد: باب الحصاد', 'حصاد رمضان' in T()); click('.season [data-rm-open]'); pg.wait_for_timeout(450); m = T()
    check('الحصاد: الأرقام والقضاء', pg.locator('.rm-tiles .panel').count() == 4 and T('.rm-tiles').split()[0] == '6' and 'يوم واحد سجّلت فيه سفراً أو عذراً ولم تصمه' in m, m[:500]); shot('7-harvest')
    click('[data-ssn="qada-set"]'); check('القضاء يُضاف من الحصاد', ev("S.settings.qada.n") == 1 and ev("toolState.open") == 'ramadan')

    # ٧) قبل رمضان، وباقي السنة، وأيام العذر، ووضع رمضان متوقف
    at('2027-01-28T12:00:00+02:00'); check('بطاقة شعبان تفتح الاستعداد', pg.locator('.season [data-rm-open]').count() == 1); ramadan()
    check('الاستعداد: ١١ يوماً', '11 يوماً' in T() and 'كم ختمة تنوي' in T()); shot('8-prep')
    at('2027-07-01T12:00:00+03:00'); ramadan(); check('باقي السنة: الحصاد', 'رمضان 1448' in T() and pg.locator('.rm-tiles').count() == 1)
    ev("window._d = S.days; S.days = {}; render()"); check('بلا سجل: رسالة لا شاشة فارغة', 'حين يقترب' in T()); ev("S.days = window._d")
    at('2027-02-16T15:00:00+02:00', "S.settings.gender='female'; S.days['2027-02-15'] = { v: {}, excuse: true }"); check('العذر: كارت بلا عدّاد', pg.locator('.rm-mini').count() == 0 and pg.locator('.rm-card').count() == 1); ramadan()
    check('العذر: لا عدّاد ولا صيام ولا تراويح', 'أيام العذر' in T() and pg.locator('#card-fast_ramadan, #card-taraweeh, #ptCountdown').count() == 0, T()[:300]); shot('9-excuse')
    pg.clock.set_fixed_time('2027-02-16T17:46:00+02:00'); check('ولا «تقبّل الله صيامك»', 'صيامك' not in ev("prayerTimeBody('maghrib', getDay(todayKey()), '', todayKey())"))
    check('ولا سحور', due('2027-02-16T04:30:00+02:00') == [])
    at('2027-02-16T15:00:00+02:00', "S.settings.gender='male'; S.days = {}; S.settings.ramadanAuto = false"); check('وضع رمضان متوقف: لا كارت', pg.locator('.rm-card').count() == 0); ramadan(); check('والشاشة تفتح بلا خطأ', 'رمضان 1448' in T())
    # بطاقته في صفحة الأدوات
    def card(when): pg.clock.set_fixed_time(when); ev("S.settings.ramadanAuto = true; view = 'tools'; toolState.open = null; render()"); wait(); return T('.tl-ram').split('\n')
    r = card('2026-12-25T12:00:00+02:00'); check('الأدوات: كم بقي على رمضان، وأول المجموعات', '45' in r and 'يوماً' in r and ev("document.querySelector('.tools-group').contains(document.querySelector('.tl-ram')) && document.querySelectorAll('[data-tool=ramadan]').length === 1"), r)
    check('وقبله بيوم، وفي باقي السنة', 'غداً' in card('2027-02-07T12:00:00+02:00') and any(x.isdigit() and int(x) > 200 for x in card('2027-07-01T12:00:00+03:00')), T('.tl-ram'))
    r = card('2027-02-14T15:30:00+02:00'); check('وفي رمضان: عدّاد الإفطار', 'باقٍ على الإفطار' in r and '2:13' in r, r)
    ev("S.settings.ramadanAuto = true"); pg.emulate_media(color_scheme='dark'); pg.set_viewport_size({'width': 320, 'height': 640}); ev("rmUI.page='month'; render()"); wait()
    check('عرض ٣٢٠: لا خروج عن الشاشة', ev("document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('#main *')].every(e => { const r = e.getBoundingClientRect(); return !r.width || (r.left >= -1 && r.right <= innerWidth + 1) })"))
    shot('10-dark')
    check('لا أخطاء JavaScript', not errs, errs[:3])
    b.close()
print(f'\n{sum(results)}/{len(results)}')
sys.exit(0 if all(results) else 1)
