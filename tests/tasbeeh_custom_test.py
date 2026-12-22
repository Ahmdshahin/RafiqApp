"""
رفيق — فحص «أذكاري» في المسبحة بنقرات حقيقية (وضع التجربة ?demo=1: تخزين في الذاكرة، بلا خادم)

    python tests/tasbeeh_custom_test.py
"""
import sys, os, functools, http.server, threading, socket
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
    results.append(ok); print(f"{'✓' if ok else '✗'} {name}{(' — ' + detail) if detail else ''}")

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=False, locale='ar')
    ctx.route('**/*', lambda r: r.abort() if 'supabase.co/' in r.request.url and '/npm/' not in r.request.url else r.continue_())
    pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.on('dialog', lambda d: d.accept())   # تأكيد الحذف
    pg.goto(f'http://127.0.0.1:{port}/?demo=1'); pg.wait_for_timeout(1500)
    assert pg.evaluate("RAFIQ_DEMO && Auth.client === null"), 'not demo'
    pg.evaluate("view='tools'; toolState.open='tasbeeh'; render()"); pg.wait_for_timeout(600)
    fixed = pg.evaluate("[...document.querySelectorAll('#main [data-ts-phrase]')].map(b => b.textContent.trim())")
    k = pg.evaluate("todayKey()")
    ist0 = pg.evaluate(f"(getDay('{k}').v.istighfar || {{}}).n || 0")

    def add(text, target, track):
        pg.click('#main [data-ts-mine-new]'); pg.wait_for_timeout(300)
        pg.fill('#tsMineText', text)
        pg.click(f'[data-ts-mine-target="{target}"]')
        pg.click(f'[data-ts-mine-track="{track}"]')
        pg.click('[data-ts-mine-save]'); pg.wait_for_timeout(400)

    # ١) الإضافة تختاره وتضبط عدده
    add('يَا حَيُّ يَا قَيُّومُ بِرَحْمَتِكَ أَسْتَغِيثُ', 33, 'istighfar')
    st = pg.evaluate("(() => { const s = tsLoad(); return { phrase: tsCurrent(s).phrase.text, target: s.target, chips: tsMine().length } })()")
    check('إضافة ذكر: يظهر في الشريط ويبدأ التسبيح به بعدده', st['chips'] == 1 and st['phrase'].startswith('يَا حَيُّ') and st['target'] == 33, str(st))
    check('علامة + في آخر الشريط', pg.evaluate("document.querySelector('#main .ts-chips').lastElementChild.matches('[data-ts-mine-new]')"))

    # ٢) العدّ يُسجّل في البند المختار
    for _ in range(3): pg.click('#tsTap')
    ist = pg.evaluate(f"(getDay('{k}').v.istighfar || {{}}).n || 0")
    check('العدّ بالذكر الخاص يُحسب في «الاستغفار»', ist == ist0 + 3, f'{ist0} → {ist}')

    # ٣) ذكر «لا يُحسب» لا يغيّر جدول اليوم
    before = pg.evaluate(f"JSON.stringify(getDay('{k}').v)")
    add('حَسْبِيَ اللَّهُ', 100, '')
    for _ in range(2): pg.click('#tsTap')
    check('ذكر «لا يُحسب» لا يغيّر جدول اليوم', pg.evaluate(f"JSON.stringify(getDay('{k}').v)") == before)

    # ٤) الضغطة المطوّلة تفتح القائمة ولا تختار الذكر
    first = pg.locator('#main .chip.mine').first
    sel_before = pg.evaluate("tsLoad().phrase")
    first.scroll_into_view_if_needed(); box = first.bounding_box()
    pg.mouse.move(box['x'] + box['width'] / 2, box['y'] + box['height'] / 2); pg.mouse.down(); pg.wait_for_timeout(700); pg.mouse.up(); pg.wait_for_timeout(300)
    items = pg.evaluate("[...document.querySelectorAll('.ts-menu button')].map(b => b.textContent.trim())")
    check('الضغطة المطوّلة تفتح: تعديل، ترتيب، حذف', len(items) == 3 and 'تعديل' in items[0] and 'حذف' in items[-1], ' | '.join(items))
    check('الضغطة المطوّلة لا تختار الذكر', pg.evaluate("tsLoad().phrase") == sel_before)

    # ٥) الأذكار الثابتة بلا قائمة
    pg.click('.ts-dim'); pg.wait_for_timeout(200)
    fx = pg.locator('#main [data-ts-phrase="hamd"]'); fx.scroll_into_view_if_needed(); fb = fx.bounding_box()
    pg.mouse.move(fb['x'] + 10, fb['y'] + 10); pg.mouse.down(); pg.wait_for_timeout(700); pg.mouse.up(); pg.wait_for_timeout(300)
    check('الأذكار الثابتة بلا قائمة تعديل', pg.locator('.ts-menu').count() == 0)

    # ٦) التعديل
    first.scroll_into_view_if_needed(); box = first.bounding_box()
    pg.mouse.move(box['x'] + 10, box['y'] + 10); pg.mouse.down(); pg.wait_for_timeout(700); pg.mouse.up(); pg.wait_for_timeout(300)
    pg.click('[data-ts-mine-edit]'); pg.wait_for_timeout(300)
    check('التعديل يفتح الورقة بنص الذكر', pg.input_value('#tsMineText').startswith('يَا حَيُّ'))
    pg.fill('#tsMineText', 'يَا حَيُّ يَا قَيُّومُ'); pg.click('[data-ts-mine-save]'); pg.wait_for_timeout(400)
    check('حُفظ التعديل', pg.evaluate("tsMine()[0].text") == 'يَا حَيُّ يَا قَيُّومُ')

    # ٧) الترتيب بالسحب
    first = pg.locator('#main .chip.mine').first; first.scroll_into_view_if_needed(); box = first.bounding_box()
    pg.mouse.move(box['x'] + 10, box['y'] + 10); pg.mouse.down(); pg.wait_for_timeout(700); pg.mouse.up(); pg.wait_for_timeout(300)
    pg.click('[data-ts-mine-order]'); pg.wait_for_timeout(300)
    h = pg.locator('#tsOrder [data-ts-handle]').nth(1).bounding_box(); t0 = pg.locator('#tsOrder .ts-order-row').nth(0).bounding_box()
    pg.mouse.move(h['x'] + h['width'] / 2, h['y'] + h['height'] / 2); pg.mouse.down()
    pg.mouse.move(h['x'] + h['width'] / 2, t0['y'] + 4, steps=8); pg.mouse.up(); pg.wait_for_timeout(300)
    order = pg.evaluate("tsMine().map(m => m.text)")
    check('السحب من ≡ يغيّر الترتيب', order[0] == 'حَسْبِيَ اللَّهُ', ' ← '.join(order))
    pg.click('#tsSheetHost [data-ts-mine-close].primary'); pg.wait_for_timeout(300)
    chips = pg.evaluate("[...document.querySelectorAll('#main .chip.mine')].map(b => b.textContent.trim())")
    check('الشريط بالترتيب الجديد', chips == order, ' | '.join(chips))

    # ٨) الحذف بعد التأكيد، والذكر المختار يرجع لسبحان الله
    pg.evaluate("Object.assign(tsLoad(), {}); (s => { s.phrase = tsMine()[0].id; tsSave(s); })(tsLoad()); render()")
    first = pg.locator('#main .chip.mine').first; first.scroll_into_view_if_needed(); box = first.bounding_box()
    pg.mouse.move(box['x'] + 10, box['y'] + 10); pg.mouse.down(); pg.wait_for_timeout(700); pg.mouse.up(); pg.wait_for_timeout(300)
    pg.click('[data-ts-mine-del]'); pg.wait_for_timeout(500)
    check('الحذف بعد التأكيد', pg.evaluate("tsMine().length") == 1 and pg.evaluate("tsLoad().phrase") == 'subhan')
    check('ما سُجّل في جدول اليوم بقي', pg.evaluate(f"(getDay('{k}').v.istighfar || {{}}).n || 0") == ist0 + 3)

    # ٩) الحد ١٠
    for i in range(9): pg.evaluate(f"(l => {{ l.push({{ id: 'mx{i}', text: 'ذكر {i}', target: 100, track: 'dhikr' }}); tsMineSave(l); }})(tsMine())")
    pg.evaluate("render()"); pg.click('#main [data-ts-mine-new]'); pg.wait_for_timeout(300)
    check('لا أكثر من ١٠ أذكار', pg.locator('#tsMineText').count() == 0 and pg.evaluate("tsMine().length") == 10)

    # ١٠) نص فيه وسوم يُعرض نصاً
    pg.evaluate("(l => { l.pop(); l.push({ id: 'mxss', text: '<img src=x onerror=window.__x=1>', target: 100, track: '' }); tsMineSave(l); })(tsMine()); render()")
    pg.wait_for_timeout(300)
    check('النص لا يُنفَّذ كـ HTML', pg.evaluate("!window.__x && !document.querySelector('#main .chip.mine img')"))

    # ١١) الأذكار الثابتة كما هي، والمزامنة مُعلَّمة
    now_fixed = pg.evaluate("[...document.querySelectorAll('#main [data-ts-phrase]:not([data-ts-mine])')].map(b => b.textContent.trim())")
    check('الأذكار الثابتة كما هي وبنفس الترتيب', now_fixed == fixed)
    check('التعديلات مُعلَّمة للمزامنة مع الحساب', pg.evaluate("!!JSON.parse(localStorage.getItem('rafiq.toolsU.demo') || '{}').tasbeehMine"))
    check('لا أخطاء JavaScript', not errs, '; '.join(errs[:3]))
    b.close()

print(f"\n{sum(results)}/{len(results)} نجح")
sys.exit(0 if all(results) else 1)
