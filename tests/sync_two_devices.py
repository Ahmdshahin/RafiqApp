"""
رفيق — مزامنة جهازين عبر خادم Supabase وهمي

    python tests/sync_two_devices.py

جهازان = سياقا متصفح منفصلان (لكلٍّ تخزينه)، والحساب نفسه. طلبات Supabase (REST) تُعترض وتُخدم من
قاعدة بيانات في الذاكرة بنفس سلوك PostgREST الذي يستعمله التطبيق (select/eq/order/offset/limit/upsert/delete).
لا اتصال بالخادم الحقيقي ولا حساب حقيقي. يتحقق من:
  • يوم مسجّل وختمة وعلامة على جهاز ← تظهر على الجهاز الآخر.
  • تعديل على الجهاز الثاني (الأربعين النووية، موضع المكتبة) ← يرجع للأول.
  • جهاز قديم عنده تقدّم محفوظ قبل الميزة لا يمسح نسخة الخادم الأحدث.
  • جهاز جديد فارغ لا يمسح شيئاً.
"""
import sys, os, json, functools, http.server, threading, socket, re
from urllib.parse import urlparse, parse_qs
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

UID = 'sync-test-user'
DB = {'user_settings': [], 'day_records': [], 'tool_state': []}
KEYS = {'user_settings': ['user_id'], 'day_records': ['user_id', 'day'], 'tool_state': ['user_id', 'key']}
log = []

def match(row, q):
    for k, vs in q.items():
        if k in ('select', 'order', 'offset', 'limit', 'on_conflict', 'columns'): continue
        v = vs[0]
        op, _, val = v.partition('.')
        if op == 'eq' and str(row.get(k)) != val: return False
    return True

def fake_rest(route):
    req = route.request
    u = urlparse(req.url); m = re.match(r'/rest/v1/(\w+)', u.path)
    if not m: return route.fulfill(status=404, body='{}')
    t = m.group(1); q = parse_qs(u.query)
    if t not in DB: return route.fulfill(status=404, content_type='application/json', body=json.dumps({'code': '42P01', 'message': 'relation does not exist'}))
    if req.method == 'GET':
        rows = [r for r in DB[t] if match(r, q)]
        if 'order' in q:
            col, _, d = q['order'][0].partition('.')
            rows.sort(key=lambda r: r.get(col), reverse=d.startswith('desc'))
        off = int(q.get('offset', ['0'])[0]); lim = int(q['limit'][0]) if 'limit' in q else None
        rows = rows[off: off + lim if lim is not None else None]
        if 'select' in q and q['select'][0] != '*':
            cols = q['select'][0].split(','); rows = [{c: r.get(c) for c in cols} for r in rows]
        log.append(f'GET {t} → {len(rows)}')
        if 'vnd.pgrst.object' in (req.headers.get('accept') or ''):
            if not rows: return route.fulfill(status=406, content_type='application/json', body=json.dumps({'code': 'PGRST116', 'message': 'no rows'}))
            return route.fulfill(status=200, content_type='application/json', body=json.dumps(rows[0]))
        return route.fulfill(status=200, content_type='application/json', body=json.dumps(rows))
    if req.method == 'POST':
        body = json.loads(req.post_data or '[]'); body = body if isinstance(body, list) else [body]
        for row in body:
            key = tuple(row[k] for k in KEYS[t])
            DB[t] = [r for r in DB[t] if tuple(r[k] for k in KEYS[t]) != key] + [row]
        log.append(f'UPSERT {t} × {len(body)}')
        return route.fulfill(status=201, content_type='application/json', body='[]')
    if req.method == 'DELETE':
        DB[t] = [r for r in DB[t] if not match(r, q)]
        return route.fulfill(status=204, body='')
    return route.fulfill(status=405, body='{}')

def device(b, name, seed_extra=''):
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block')
    def handle(route):
        url = route.request.url
        if 'supabase.co/rest/v1/' in url: return fake_rest(route)
        if 'supabase.co/' in url and '/npm/' not in url: return route.abort()   # الدخول والوظائف: محجوبة
        return route.continue_()
    ctx.route('**/*', handle)
    pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto(base)
    pg.evaluate(f"""() => {{ localStorage.setItem('rafiq.lastUser', '{UID}'); localStorage.setItem('rafiq.introSeen', '1'); localStorage.setItem('rafiq.seenVersion', '99');
      localStorage.setItem('rafiq.u.{UID}', JSON.stringify({{ session: {{ user: {{ id: '{UID}', email: 't@example.invalid', name: 'تجربة', firstName: 'تجربة' }}, at: Date.now() }},
        settings: {{ gender: 'male', locationSet: true, location: {{ lat: 30.0444, lng: 31.2357, label: 'القاهرة', city: 'cairo' }} }}, days: {{}}, pending: {{}} }})); {seed_extra} }}""")
    pg.reload(); pg.wait_for_timeout(2500)
    assert pg.evaluate(f"S.session.user.id === '{UID}'")
    pg.errs = errs; pg.name = name
    return pg

def sync(pg):
    # الدخول الحقيقي محجوب: نعيد ربط الحساب يدوياً ونشغّل المزامنة كما بعد فتح التطبيق
    pg.evaluate("authLost = false"); pg.evaluate("Sync.now()"); pg.wait_for_timeout(1500)
    return pg.evaluate("Sync.state.status")

results = []
def check(name, ok, detail=''):
    results.append(ok); print(f"{'✓' if ok else '✗'} {name}{(' — ' + detail) if detail else ''}")

with sync_playwright() as p:
    b = p.chromium.launch()
    A = device(b, 'A')
    k = A.evaluate("todayKey()")
    A.evaluate(f"setVal('{k}', 'fajr', 'jamaa'); setVal('{k}', 'quran', 3)")
    A.evaluate("loadQuran().then(() => qUpdate(o => { o.kh.page = 120; o.marks.push({ k: 'a', s: 18, a: 10, t: Date.now() }); o.last = { s: 18, a: 10 }; }))")
    A.wait_for_timeout(500)
    check('الجهاز A يزامن', sync(A) == 'synced', A.evaluate("Sync.state.status + ' ' + Sync.state.error"))
    check('الخادم استلم الختمة من A', any(r['key'] == 'quran' and r['data']['kh']['page'] == 120 for r in DB['tool_state']))

    B = device(b, 'B')   # جهاز جديد فارغ
    check('الجهاز B يزامن', sync(B) == 'synced', B.evaluate("Sync.state.status + ' ' + Sync.state.error"))
    v = B.evaluate(f"getDay('{k}').v")
    check('اليوم المسجّل على A ظهر على B', v.get('fajr') == 'jamaa' and v.get('quran') == 3, json.dumps(v))
    qb = B.evaluate("qStore()")
    check('الختمة والعلامة وموضع القراءة على B', qb['kh']['page'] == 120 and any(m.get('s') == 18 and m.get('a') == 10 for m in qb['marks']) and qb['last'] == {'s': 18, 'a': 10}, json.dumps(qb['kh']))
    check('الجهاز الجديد لم يرفع نسخة فارغة', [r for r in DB['tool_state'] if r['key'] == 'quran'][0]['data']['kh']['page'] == 120)

    B.evaluate("nwSaveMemorized(new Set([1, 2, 3])); libSaveProgress('shamail', 7)")
    sync(B)
    sync(A)
    check('المحفوظ من الأربعين النووية رجع لـ A', A.evaluate("[...nwMemorized()].join(',')") == '1,2,3')
    check('موضع المكتبة رجع لـ A', A.evaluate("libProgress().shamail") == 7)

    # جهاز قديم: تقدّم محفوظ قبل الميزة (بلا وقت تعديل) والخادم عنده الأحدث
    old = json.dumps({'kh': {'page': 40, 'done': 0}, 'marks': [], 'hifz': []})
    C = device(b, 'C', f"localStorage.setItem('rafiq.quran.{UID}', JSON.stringify({old}));")
    sync(C)
    srv_page = [r for r in DB['tool_state'] if r['key'] == 'quran'][0]['data']['kh']['page']
    check('الجهاز القديم لم يمسح ختمة الخادم', srv_page == 120, f'الخادم: {srv_page}')
    check('الجهاز القديم أخذ الختمة الأحدث', C.evaluate("qStore().kh.page") == 120)

    # تعديل جديد على الجهاز القديم يفوز بعد ذلك
    C.evaluate("qUpdate(o => { o.kh.page = 150; })"); sync(C); sync(A)
    check('أحدث تعديل يفوز (من C إلى A)', A.evaluate("qStore().kh.page") == 150)

    # عاداتي: كل جهاز أضاف عادة قبل أن يصله ما عند الآخر — لا تضيع واحدة، والتسجيل يتزامن، والمحذوف لا يعود
    names = lambda pg: pg.evaluate("Habits.live(hbDoc()).map(h => h.name).sort().join('|')")
    add = lambda pg, i, n: pg.evaluate(f"hbPut(Habits.clean({{list: [{{id: '{i}', name: '{n}', f: 'day', from: todayKey()}}]}}).list[0])")
    add(A, 'habita', 'أ'); add(B, 'habitb', 'ب'); A.evaluate("hbLog('habita', todayKey())")
    sync(A); sync(B); sync(A)
    check('عادتان من جهازين تجتمعان على الاثنين', names(A) == names(B) == 'أ|ب', names(A) + ' / ' + names(B))
    check('تسجيل العادة وصل للجهاز الآخر', B.evaluate("Habits.logged(hbFind('habita'), S.days, todayKey())"))
    n0 = len([1 for r in log if 'UPSERT tool_state' in r])
    sync(A); sync(B); sync(A)
    check('لا رفع متكرر بلا تغيير', len([1 for r in log if 'UPSERT tool_state' in r]) == n0)
    B.evaluate("hbDelete('habita')"); sync(B); sync(A)
    check('الحذف يصل، ومعه السجل، ولا تعود العادة', names(A) == names(B) == 'ب' and not A.evaluate("Object.keys(getDay(todayKey()).v).includes('h:habita')"), names(A))
    check('الفريضة المسجّلة في اليوم نفسه لم تتأثر', A.evaluate("getDay(todayKey()).v.fajr") == 'jamaa')

    # خطوة الأسبوع: تصل للجهاز الآخر مع الإعدادات، وإنهاؤها لا تُرجعه نسخة قديمة
    step = lambda pg: pg.evaluate("[(stNow() || {}).id, S.settings.stepOff || null]")
    A.evaluate("stSet({ step: { ...Step.of(scoringCtx(), BY_ID.witr), goal: 4, had: 2, from: todayKey(), remind: true }, stepOff: null })")
    sync(A); sync(B)
    check('الخطوة وصلت للجهاز الآخر', step(B) == ['witr', None], str(step(B)))
    A.evaluate("S.settings.hilal = Hilal.set(null, 1448, { s: 1 }); S.settings.suhoor = true; save()"); sync(A); sync(B)
    check('ضبط رمضان وتذكير السحور يصلان', B.evaluate("[hijriOf('2027-02-08').m, hijriOf('2027-02-09').d, S.settings.suhoor]") == [8, 1, True])
    B.evaluate("stSet({ step: null, stepOff: '2030-01-05' })"); sync(B); sync(A); sync(B)
    check('إنهاؤها يصل ولا تعود', step(A) == step(B) == [None, '2030-01-05'], str(step(A)))

    for pg in (A, B, C): check(f'لا أخطاء JavaScript على {pg.name}', not pg.errs, '; '.join(pg.errs[:2]))
    b.close()

print(f"\n{sum(results)}/{len(results)} نجح")
sys.exit(0 if all(results) else 1)
