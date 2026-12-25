"""
رفيق — شكل الأرقام واحد في كل الشاشات (وضع التجربة ?demo=1، بلا خادم)

    python tests/digits_test.py            # SHOTS=مجلد لحفظ لقطات الشاشات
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
# نصوص بالشكل الآخر، خارج النص الشرعي و[data-raw] والكلمات اللاتينية
ODD = """style => { const out = [], w = document.createTreeWalker(document.body, 4); while (w.nextNode()) { const n = w.currentNode, e = n.parentElement;
  if (!e || !n.nodeValue.trim() || e.closest('script, style, textarea, [data-raw]') || digitsSacred(e)) continue;
  if (Digits.apply(n.nodeValue, style) !== n.nodeValue) out.push(n.nodeValue.trim().slice(0, 40)); } return [...new Set(out)].slice(0, 5); }"""

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, locale='ar', timezone_id='Africa/Cairo', service_workers='block')
    ctx.route('**/*', lambda r: r.abort() if 'supabase.co/' in r.request.url and '/npm/' not in r.request.url else r.continue_())
    pg = ctx.new_page(); pg.set_default_timeout(5000); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto(f'http://127.0.0.1:{port}/?demo=1'); pg.wait_for_timeout(1200); ev = pg.evaluate
    ev("document.querySelectorAll('.wn-sheet,.wn-dim').forEach(x => x.remove()); S.settings.notify.level = 'off'")
    tools = ev("Object.keys(TOOLS_BY_ID)")
    def tour(style):
        bad = {}
        for v in ('today', 'stats', 'settings', 'profile', 'about', 'changes'):
            ev("v => { view = v; toolState.open = null; render() }", v); pg.wait_for_timeout(60); r = ev(ODD, style)
            if r: bad[v] = r
            if SHOTS and v in ('today', 'stats'): pg.screenshot(path=os.path.join(SHOTS, f'dg-{style}-{v}.png'))
        for t in tools:
            ev("t => { view = 'tools'; openTool(t) }", t); pg.wait_for_timeout(420); r = ev(ODD, style)
            if r: bad[t] = r
            if SHOTS and t in ('quran', 'hijri', 'times', 'zakat', 'tasbeeh'): pg.screenshot(path=os.path.join(SHOTS, f'dg-{style}-{t}.png'))
        ev("view = 'tools'; openTool('quran')"); pg.wait_for_timeout(300); ev("qGo(2, 3)"); pg.wait_for_timeout(700); r = ev(ODD, style)
        if r: bad['mushaf'] = r
        return bad
    bad = tour('la'); check('123: كل الشاشات بشكل واحد', not bad, bad)
    ayah = "(() => { const t = [...document.querySelectorAll('#main *')].filter(e => !e.children.length && digitsSacred(e)).map(e => e.textContent).join(' '); return [/[٠-٩]/.test(t), /[0-9]/.test(t)] })()"
    check('أرقام الآيات في المصحف كما هي', ev(ayah) == [True, False], ev(ayah))
    # المراقب: ما يُكتب بعد الرسم
    ev("toast('بقي ٥ من ٧')"); pg.wait_for_timeout(80); check('الرسائل', '5 من 7' in pg.inner_text('.toast'), pg.inner_text('.toast'))
    ev("askConfirm('حذف ٣؟', 'نص ٤', 'نعم'); 0"); pg.wait_for_timeout(120); check('النوافذ', '3' in pg.inner_text('.ask-sheet') and '4' in pg.inner_text('.ask-sheet')); ev("askClose(false)")
    ev("showNotice({ title: 'الأذان ٥:٠٢', body: 'بعد ٥ دقائق' })"); pg.wait_for_timeout(80); check('التنبيه داخل التطبيق', 'الأذان 5:02' in pg.inner_text('#notice'), pg.inner_text('#notice')); ev("hideNotice()")

    # الاختيار من الإعدادات
    ev("window._t = 0; window.pushSync = () => { window._t = pushTypes(S.settings.notify); }; view = 'settings'; toolState.open = null; render(); document.querySelector('[data-act=digits][data-val=ar]').click()"); pg.wait_for_timeout(500)
    check('يُحفظ ويصل للخادم', ev("S.settings.digits") == 'ar' and ev("_t.digits") == 'ar', ev('_t'))
    check('والزرّان يبقيان بشكليهما', ev("[...document.querySelectorAll('[data-act=digits]')].map(x => x.textContent).join()") == '123,١٢٣')
    bad = tour('ar'); check('١٢٣: كل الشاشات بشكل واحد', not bad, bad)
    ev("view = 'about'; toolState.open = null; render()"); check('رقم الإصدار يبقى 123', ev("document.querySelector('#main').textContent.includes(CHANGELOG[0].v)"))
    ev("view = 'profile'; render()"); check('البريد كما هو', 'demo@example.invalid' in pg.inner_text('#main'))
    ev("view = 'tools'; openTool('times')"); pg.wait_for_timeout(1500); check('العدّاد يتحرك بالشكل المختار', ev("/^[٠-٩:]+$/.test(document.querySelector('#ptCountdown').textContent)"), ev("document.querySelector('#ptCountdown').textContent"))
    ev("view = 'settings'; toolState.open = null; render(); document.querySelector('[data-act=digits][data-val=la]').click()"); pg.wait_for_timeout(100); check('والعودة إلى 123', ev("pushTypes(S.settings.notify).digits === undefined") and not ev(ODD, 'la'))
    # البحث والكتابة بالشكلين
    ev("view = 'tools'; openTool('zakat')"); pg.wait_for_timeout(300); pg.fill('#zk-cash', '٥٠٠٠٠٠'); pg.wait_for_timeout(100); check('الكتابة بأي شكل مقبولة، ولا نغيّر ما كتبه', ev("zkNum(document.querySelector('#zk-cash').value)") == 500000 and pg.input_value('#zk-cash') == '٥٠٠٠٠٠')
    ev("view = 'today'; toolState.open = null; render()")
    ms = ev("(() => { const t = performance.now(); for (let i = 0; i < 20; i++) digitsIn(document.querySelector('#main')); return (performance.now() - t) / 20 })()"); check('التحويل سريع (أقل من ٨ مللي ثانية للشاشة)', ms < 8, ms)
    check('لا أخطاء JavaScript', not errs, errs[:3])
    b.close()
print(f'\n{sum(results)}/{len(results)} نجح')
sys.exit(0 if all(results) else 1)
