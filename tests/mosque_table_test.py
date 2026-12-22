"""
رفيق — أقرب مسجد من جدولنا أولاً (web/mosque.js)، بخادم وهمي: لا Supabase ولا OpenStreetMap حقيقي

    python tests/mosque_table_test.py

يتحقق من: المربع المملوء يُعرض بلا بحث مباشر، والقديم يُعرض ويُطلب تحديثه، والناقص يُبحث عنه مباشرة ويُطلب ملؤه،
وتعطّل الخادم أو بطؤه لا يمنع النتائج، ولا يُرسل إلى خادمنا إلا أرقام مربعات بلا جلسة، ووضع التجربة لا يتصل به.
"""
import sys, os, json, functools, http.server, threading, socket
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
base = f'http://127.0.0.1:{port}/'
SEED = """() => { const id = 'local-mosque-test'; localStorage.setItem('rafiq.lastUser', id); localStorage.setItem('rafiq.introSeen', '1');
  localStorage.setItem('rafiq.seenVersion', '99');
  localStorage.setItem('rafiq.u.' + id, JSON.stringify({ session: { user: { id, email: 't@example.invalid', name: 'تجربة', firstName: 'تجربة' }, at: Date.now() },
    settings: { gender: 'male', locationSet: true, location: { lat: 30.0444, lng: 31.2357, label: 'القاهرة', city: 'cairo' } }, days: {}, pending: {} })); }"""

results = []
def check(name, ok, detail=''):
    results.append(bool(ok)); print(f"{'✓' if ok else '✗'} {name}{(' — ' + str(detail)) if detail != '' else ''}")

CORS = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*'}
table, log, osm = {'mode': 'down'}, [], []
def route(r):
    url, req = r.request.url, r.request
    if '/npm/' in url or url.startswith(base): return r.continue_()
    if 'supabase.co/' in url:
        if req.method == 'OPTIONS': return r.fulfill(status=204, headers=CORS)
        if 'mosques_in_cells' not in url and 'mosque-cells' not in url: return r.abort()
        body = json.loads(req.post_data); log.append((url, body, req.headers))
        if 'mosque-cells' in url: return r.fulfill(status=202, headers=CORS, json={'queued': 1})
        if table['mode'] == 'down': return r.fulfill(status=404, headers=CORS, json={})
        if table['mode'] == 'hang': return   # لا رد
        cells = [] if table['mode'] == 'missing' else [{'cell': c, 'stale': table['mode'] == 'stale'} for c in body['p_cells']]
        rows = [[f'node/{i}', 30.0444 + i / 1000, 31.2357, f'مسجد الجدول {i}', '', 'wikidata' if i == 2 else ''] for i in range(1, 8)] if cells else []
        return r.fulfill(headers=CORS, json={'cells': cells, 'mosques': rows})
    if 'interpreter' in url:
        osm.append(url)
        return r.fulfill(headers=CORS, json={'elements': [{'type': 'node', 'id': 100 + i, 'lat': 30.0444 + i / 1000, 'lon': 31.2357, 'tags': {'name': f'مسجد مباشر {i}'}} for i in range(1, 7)]})
    return r.abort()

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, locale='ar', service_workers='block')
    ctx.route('**/*', route)
    pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto(base); pg.evaluate(SEED); pg.reload(); pg.wait_for_timeout(1500)
    assert pg.evaluate("S.session && S.session.user.id === 'local-mosque-test'"), 'not the local test account'
    pg.evaluate("Sync.schedule = () => {}")

    def search(mode, wait=6000):
        table['mode'] = mode; log.clear(); osm.clear()
        pg.evaluate("localStorage.removeItem('rafiq.mosques'); for (const k in mosqueMem) delete mosqueMem[k]; mosqueState.status = 'idle'; mosqueState.key = ''; view = 'tools'; toolState.open = 'mosque'; render()")
        pg.wait_for_function("mosqueState.status !== 'loading' && document.querySelector('.m-row[data-mosque]')", timeout=wait)
        pg.wait_for_timeout(200)
        return pg.locator('.m-row[data-mosque]').first.inner_text(), [x for x in log if 'mosque-cells' in x[0]]

    text, fills = search('fresh')
    check('مربع مملوء: من الجدول مرتباً بالقرب، بلا بحث مباشر ولا طلب ملء', 'مسجد الجدول 1' in text and not osm and not fills, text.replace('\n', ' '))
    note = lambda i: (pg.evaluate(f"selectMosque('node/{i}', 'list')"), pg.wait_for_timeout(300), pg.locator('#mSel').inner_text())[2]
    from_wd, from_osm = note(2), note(1)
    check('اسم من مصدر آخر: يُذكر مصدره، واسم OpenStreetMap بلا ملاحظة', 'الاسم من Wikidata' in from_wd and 'الاسم من' not in from_osm, '' if 'الاسم من Wikidata' in from_wd else from_wd)
    if os.environ.get('SHOT'): note(2); pg.locator('#mSel').screenshot(path=os.environ['SHOT'])
    keys = pg.evaluate("Object.keys(mosqueMem[Object.keys(mosqueMem)[0]].list[0]).sort().join()")
    check('أول نطاق كفى: طلب واحد', len(log) == 1, len(log))
    sent = json.dumps([x[1] for x in log])
    check('لا يُرسل إلا أرقام المربعات', all(set(x[1]) <= {'p_cells', 'cells'} for x in log) and '30.0' not in sent and '31.2' not in sent, sent)
    check('بلا جلسة المستخدم', all('authorization' not in x[2] for x in log))
    text, fills = search('stale')
    check('مربع قديم: يُعرض فوراً ويُطلب تحديثه', 'مسجد الجدول' in text and not osm and len(fills) == 1)
    text, fills = search('missing')
    check('مربع ناقص: بحث مباشر الآن، ويُطلب ملؤه', 'مسجد مباشر' in text and len(osm) >= 1 and len(fills) == 1)
    check('شكل المسجد واحد من المصدرين', keys == pg.evaluate("Object.keys(mosqueMem[Object.keys(mosqueMem)[0]].list[0]).sort().join()"), keys)
    text, fills = search('down')
    check('الجدول غير موجود: البحث المباشر كما كان', 'مسجد مباشر' in text and not fills)
    text, _ = search('hang')
    check('الجدول لا يرد: ننتقل إلى البحث المباشر بعد ٣ ثوانٍ', 'مسجد مباشر' in text)

    log.clear()
    pg.goto(base + '?demo=1'); pg.wait_for_timeout(1500)
    pg.evaluate("view = 'tools'; toolState.open = 'mosque'; render()")
    pg.wait_for_selector('.m-row[data-mosque]', timeout=6000)
    check('وضع التجربة لا يتصل بخادمنا', not log, len(log))
    check('لا أخطاء JavaScript', not errs, errs or '')
    ctx.unroute_all(behavior='ignoreErrors')   # الطلب المعلَّق عمداً
    b.close()
print(f"\n{sum(results)}/{len(results)}")
sys.exit(0 if all(results) else 1)
