"""
رفيق — زر الرجوع والنوافذ والتأكيد (وضع التجربة ?demo=1، بلا خادم)

    python tests/back_test.py

الرجوع يُغلق النافذة، ثم يعود خطوة في الأداة، ثم إلى «اليوم»، ثم يخرج بضغطة واحدة. والنوافذ لا تُقصّ على هاتف بالعرض.
"""
import sys, os
sys.stdout.reconfigure(encoding='utf-8')
from webserver import serve
from playwright.sync_api import sync_playwright

WEB = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web')
port = serve(WEB)
results = []
def check(name, ok, detail=''):
    results.append(bool(ok)); print(f"{'✓' if ok else '✗'} {name}{(' — ' + str(detail)) if detail != '' and not ok else ''}")

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, locale='ar', timezone_id='Africa/Cairo', service_workers='block')
    ctx.route('**/*', lambda r: r.abort() if 'supabase.co/' in r.request.url and '/npm/' not in r.request.url else r.continue_())
    pg = ctx.new_page(); pg.set_default_timeout(5000); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto(f'http://127.0.0.1:{port}/terms.html'); pg.goto(f'http://127.0.0.1:{port}/?demo=1'); pg.wait_for_timeout(1300)
    ev = pg.evaluate
    def tap(sel): pg.locator(sel).first.click(); pg.wait_for_timeout(700)
    def back(): ev('history.back()'); pg.wait_for_timeout(500)
    at = lambda: ev("[view, toolState.open, backNav.armed, !!topSheetDim()]")
    HOME = ['today', None, False, False]
    check('البداية: لا مدخل زائد', at() == HOME, at())

    # النوافذ
    tap('[data-act="cal-open"]'); check('فتح التقويم', at()[3]); back(); check('الرجوع يُغلق التقويم ولا يخرج', at() == HOME, at())
    tap('[data-act="cal-open"]'); pg.keyboard.press('Escape'); pg.wait_for_timeout(500); check('وEscape يغلقه، ولا يبقى مدخل', at() == HOME, at())

    # الأدوات: خطوة خطوة
    tap('.tabbar [data-view="tools"]'); tap('[data-tool="quran"]'); ev("qGo(2, 3)"); pg.wait_for_timeout(700)
    check('داخل المصحف', at()[1] == 'quran' and ev("qState.screen") == 'read', at())
    pg.locator('.qa').first.click(); pg.wait_for_timeout(400)
    back(); check('الرجوع: يغلق خيارات الآية', ev("qState.sel") is None and ev("qState.screen") == 'read')
    back(); check('ثم الفهرس', ev("[toolState.open, qState.screen]") == ['quran', 'index'], at())
    back(); check('ثم الأدوات', at()[:2] == ['tools', None], at())
    back(); check('ثم «اليوم»', at() == HOME, at())
    for t in ev("Object.keys(TOOLS_BY_ID)"):
        ev("t => { view = 'tools'; openTool(t); }", t); pg.wait_for_timeout(650); n = 0
        while at()[:2] != ['tools', None] and n < 5: back(); n += 1
        if n > 3 or at()[:2] != ['tools', None]: check(f'الرجوع من {t}', False, (n, at()))
    check('كل أداة تعود إلى الأدوات', at()[:2] == ['tools', None], at()); back()

    # الإعدادات والملف، ثم الإغلاق من الشاشة نفسها لا يترك ضغطة ضائعة
    tap('.tabbar [data-view="settings"]'); back(); check('من الإعدادات إلى «اليوم»', at() == HOME, at())
    tap('.tabbar [data-view="tools"]'); tap('[data-tool="names"]'); tap('[data-tool-back]'); tap('.tabbar [data-view="today"]')
    check('العودة بأزرار الشاشة تزيل المدخل', at() == HOME, at())

    # التأكيد داخل التطبيق
    tap('.tabbar [data-view="profile"]'); n0 = ev("Object.keys(S.days).length")
    tap('[data-act="reset"]'); check('المسح يسأل بنافذة التطبيق', 'مسح كل البيانات' in pg.inner_text('.ask-sheet') and ev("document.querySelector('.ask-sheet').contains(document.activeElement)"))
    back(); check('الرجوع = إلغاء: لم يُمسح شيء', pg.locator('.ask-sheet').count() == 0 and ev("Object.keys(S.days).length") == n0 and ev('view') == 'profile')
    tap('[data-act="reset"]'); tap('.ask-sheet .btn-ghost'); check('و«إلغاء» كذلك', ev("Object.keys(S.days).length") == n0)
    ev("window._r = null; askConfirm('أ', 'ب', 'نعم').then(v => { window._r = v }); 0"); pg.wait_for_timeout(200); tap('[data-ask="1"]'); check('والموافقة تصل', ev('window._r') is True)
    tap('.tabbar [data-view="today"]')

    # هاتف بالعرض: كل نافذة داخل الشاشة، وما زاد يُمرَّر
    for w, h in ((844, 390), (568, 320)):
        pg.set_viewport_size({'width': w, 'height': h})
        for name, js in (('التقويم', "view='today'; render(); openCalendar()"), ('المسبحة', "view='tools'; toolState.open='tasbeeh'; tsAdd.open=true; render(); tsDrawSheet()"),
                         ('أيام العذر', "document.body.insertAdjacentHTML('beforeend', '<div id=xx>' + excuseSheetHTML(todayKey(), { n: 3 }) + '</div>')"), ('التأكيد', "askConfirm('عنوان', 'نص '.repeat(60), 'نعم')")):
            ev("s => { eval(s); }", js); pg.wait_for_timeout(450)
            r = ev("(() => { const e = [...document.querySelectorAll('[role=dialog]')].filter(x => x.offsetHeight).pop(), r = e.getBoundingClientRect(), i = e.querySelector('button'); e.scrollTop = 0; return [r.top >= 0, r.bottom <= innerHeight + 1, e.scrollHeight <= e.clientHeight + 1 || getComputedStyle(e).overflowY === 'auto', i.getBoundingClientRect().top >= 0] })()")
            check(f'{name} على {w}×{h}: لا قصّ', all(r), r)
            ev("document.getElementById('xx')?.remove(); if (askDone) askClose(false); if (calState.open) closeCalendar(); tsAdd.open = false; tsDrawSheet()"); pg.wait_for_timeout(250)
    pg.set_viewport_size({'width': 390, 'height': 844}); ev("view='today'; toolState.open=null; render()"); pg.wait_for_timeout(600)

    # من «اليوم»: ضغطة واحدة تخرج
    check('عند الخروج: لا نافذة ولا مدخل زائد', at() == HOME, at()); back()
    check('ضغطة واحدة تخرج', 'terms.html' in pg.url, pg.url)

    # أول فتح: «تخطي» إلى حساب جديد، والرجوع بين الشرائح
    q = ctx.new_page(); q.goto(f'http://127.0.0.1:{port}/'); q.wait_for_timeout(900)
    q.click('[data-act="intro-next"]'); q.wait_for_timeout(600); q.evaluate('history.back()'); q.wait_for_timeout(500)
    check('الترحيب: الرجوع شريحة', q.evaluate('introState.step') == 0 and q.locator('.intro').count() == 1)
    q.click('[data-act="intro-skip"]'); q.wait_for_timeout(300); check('«تخطي» إلى حساب جديد', q.evaluate('authState.mode') == 'signup')
    check('لا أخطاء JavaScript', not errs, errs[:3])
    b.close()
print(f'\n{sum(results)}/{len(results)} نجح')
sys.exit(0 if all(results) else 1)
