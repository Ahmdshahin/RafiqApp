"""
رفيق — فحص مزايا الجهاز في متصفح (بدل موبايل حقيقي)

    python tests/device_test.py

متصفح Chromium فارغ على منفذ عشوائي، وحساب تجريبي محلي فقط، وطلبات Supabase محجوبة (لا يلمس أي حساب حقيقي).
يحاكي ما لا يتوفر في المتصفح المكتبي:
  • أزرار تسجيل الصلاة في الإشعار (أندرويد): حدث notificationclick داخل عامل الخدمة نفسه (إشعار بديل بنفس البيانات؛ Chromium بلا واجهة لا يعرض إشعارات) ← رسالة للتطبيق ← تسجيل الصلاة.
  • البوصلة: أحداث deviceorientationabsolute مثل أندرويد.
  • أقرب مسجد: خوادم OpenStreetMap الحقيقية (Overpass) لموقع القاهرة.
  • الصوت: تلاوة من everyayah.com والإذاعة، وأن صوتاً واحداً فقط يعمل.
  • بلا إنترنت: بعد التحميل الأول يُقطع الاتصال ويُعاد فتح التطبيق والمصحف.
يخرج برمز 1 إن فشل أي فحص.
"""
import sys, os, json, functools, http.server, threading, socket, time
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

SEED = """() => { const id = 'local-device-test'; localStorage.setItem('rafiq.lastUser', id); localStorage.setItem('rafiq.introSeen', '1');
  localStorage.setItem('rafiq.seenVersion', '99');
  localStorage.setItem('rafiq.u.' + id, JSON.stringify({ session: { user: { id, email: 't@example.invalid', name: 'تجربة', firstName: 'تجربة' }, at: Date.now() },
    settings: { gender: 'male', locationSet: true, location: { lat: 30.0444, lng: 31.2357, label: 'القاهرة', city: 'cairo' } }, days: {}, pending: {} })); }"""
results = []
def check(name, ok, detail=''):
    results.append(ok)
    print(f"{'✓' if ok else '✗'} {name}{(' — ' + detail) if detail else ''}")

with sync_playwright() as p:
    b = p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, locale='ar', permissions=['notifications', 'geolocation'],
                        geolocation={'latitude': 30.0444, 'longitude': 31.2357})
    # لا حساب حقيقي: نحجب Supabase نفسه (المكتبة من jsDelivr مسموحة)
    ctx.route('**/*', lambda r: r.abort() if 'supabase.co/' in r.request.url and '/npm/' not in r.request.url else r.continue_())
    pg = ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:200]))
    pg.goto(base); pg.evaluate(SEED); pg.reload(); pg.wait_for_timeout(2500)
    assert pg.evaluate("S.session && S.session.user.id === 'local-device-test'"), 'not the local test account'
    pg.evaluate("Sync.schedule = () => {}")   # لا مزامنة

    # ---------- ١) زر «صلّيتها في جماعة» في الإشعار (أندرويد) ----------
    sw = None
    for _ in range(40):
        if ctx.service_workers: sw = ctx.service_workers[0]; break
        pg.wait_for_timeout(250)
    pg.wait_for_function("navigator.serviceWorker.controller !== null || true")
    pg.reload(); pg.wait_for_timeout(2000)   # الصفحة تحت تحكم عامل الخدمة
    pg.evaluate("Sync.schedule = () => {}")
    controlled = pg.evaluate("!!navigator.serviceWorker.controller")
    check('عامل الخدمة يتحكم في الصفحة', controlled)
    sw = ctx.service_workers[0] if ctx.service_workers else None
    if sw:
        k = pg.evaluate("todayKey()")
        r = sw.evaluate(f"""async () => {{
          const e = new ExtendableEvent('notificationclick');
          Object.defineProperty(e, 'notification', {{ value: {{ close() {{}}, data: {{ card: 'asr', day: '{k}' }} }} }});
          Object.defineProperty(e, 'action', {{ value: 'jamaa' }});
          self.dispatchEvent(e);
          return 'clicked';
        }}""")
        pg.wait_for_timeout(1500)
        v = pg.evaluate(f"getDay('{k}').v.asr || null")
        check('زر «صلّيتها في جماعة» يسجّل العصر', v == 'jamaa', f'{r}، القيمة: {v}')
        # الجمعة: زر «صلّيتها مع الخطبة» = جماعة أولى للظهر
        r2 = sw.evaluate(f"""async () => {{
          const e = new ExtendableEvent('notificationclick');
          Object.defineProperty(e, 'notification', {{ value: {{ close() {{}}, data: {{ card: 'dhuhr', day: '{k}' }} }} }});
          Object.defineProperty(e, 'action', {{ value: 'first' }});
          self.dispatchEvent(e);
          return 'clicked';
        }}""")
        pg.wait_for_timeout(1500)
        v2 = pg.evaluate(f"getDay('{k}').v.dhuhr || null")
        check('زر «صلّيتها مع الخطبة» يسجّل الظهر جماعة أولى', v2 == 'first', f'القيمة: {v2}')
        # الضغط على الإشعار نفسه (بلا زر) يفتح البند ولا يسجّل شيئاً
        r3 = sw.evaluate(f"""async () => {{
          const e = new ExtendableEvent('notificationclick');
          Object.defineProperty(e, 'notification', {{ value: {{ close() {{}}, data: {{ card: 'maghrib', day: '{k}' }} }} }});
          Object.defineProperty(e, 'action', {{ value: '' }});
          self.dispatchEvent(e);
          return 'clicked';
        }}""")
        pg.wait_for_timeout(1500)
        v3 = pg.evaluate(f"getDay('{k}').v.maghrib || null")
        check('الضغط على الإشعار بلا زر لا يسجّل الصلاة', v3 is None, f'القيمة: {v3}')
        pg.evaluate(f"setVal('{k}','asr',null); setVal('{k}','dhuhr',null)")

    # ---------- ٢) البوصلة (أندرويد: deviceorientationabsolute) ----------
    pg.evaluate("view='tools'; toolState.open='qibla'; render()"); pg.wait_for_timeout(1500)
    pg.evaluate("for (const a of [10, 40, 80]) window.dispatchEvent(new DeviceOrientationEvent('deviceorientationabsolute', { alpha: a, beta: 0, gamma: 0, absolute: true }))")
    pg.wait_for_timeout(900)
    st = pg.evaluate("({ mode: compass.mode, heading: compass.heading && Math.round(compass.heading) })")
    check('البوصلة تقرأ الاتجاه من الحساس', st['mode'] == 'live' and st['heading'] == 280, json.dumps(st))
    pg.evaluate("window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 120, beta: 0, gamma: 0, absolute: false }))")
    pg.wait_for_timeout(300)
    st2 = pg.evaluate("Math.round(compass.heading)")
    check('حدث غير مطلق لا يُعامل كبوصلة', st2 == 280, f'الاتجاه بعده: {st2}')

    # ---------- ٣) أقرب مسجد (خوادم OpenStreetMap الحقيقية) ----------
    pg.evaluate("view='tools'; toolState.open='mosque'; render()")
    n = 0
    for _ in range(60):
        pg.wait_for_timeout(500)
        n = pg.evaluate("document.querySelectorAll('.m-row[data-mosque]').length")
        if n: break
    check('أقرب مسجد يعرض مساجد القاهرة', n > 0, f'{n} مسجد')
    if n:
        pg.locator('.m-row[data-mosque]').first.click(); pg.wait_for_timeout(800)
        sel = pg.evaluate("mosqueState.selected")
        check('الضغط على مسجد يحدده', bool(sel))

    # ---------- ٤) الصوت: تلاوة، ثم إذاعة، وصوت واحد فقط ----------
    pg.evaluate("view='tools'; toolState.open='quran'; render()")
    pg.evaluate("loadQuran().then(() => qStart(1, 1))")
    playing = False
    for _ in range(30):
        pg.wait_for_timeout(500)
        a = pg.evaluate("qPlay.audio ? { t: qPlay.audio.currentTime, paused: qPlay.audio.paused, err: qPlay.audio.error && qPlay.audio.error.code } : null")
        if a and a['t'] > 0.3 and not a['paused']: playing = True; break
    check('التلاوة تعمل (everyayah.com)', playing, json.dumps(a))
    pg.evaluate("rdStart(RD_STATIONS[0].id)")
    radio = False
    for _ in range(30):
        pg.wait_for_timeout(500)
        r = pg.evaluate("({ state: rdPlay.status, t: rdPlay.audio ? Math.round(rdPlay.audio.currentTime * 10) / 10 : 0, q: qPlay.on, owner: AudioFocus.owner() })")
        if r['state'] == 'playing' and r['t'] > 0.3: radio = True; break
    check('الإذاعة تعمل', radio, json.dumps(r))
    check('تشغيل الإذاعة أوقف التلاوة', not r['q'] and r['owner'] == 'radio', json.dumps(r))
    pg.evaluate("qStart(1, 2)"); pg.wait_for_timeout(1500)
    r = pg.evaluate("({ radio: rdPlay.st ? rdPlay.st.id : null, q: qPlay.on, owner: AudioFocus.owner() })")
    check('تشغيل التلاوة أوقف الإذاعة', r['radio'] is None and r['q'] and r['owner'] == 'quran', json.dumps(r))
    pg.evaluate("qStop()")

    # ---------- ٥) بلا إنترنت ----------
    ctx.set_offline(True)
    pg.reload(); pg.wait_for_timeout(3000)
    txt = pg.evaluate("document.getElementById('main') ? document.getElementById('main').innerText.length : 0")
    check('التطبيق يفتح بلا إنترنت', txt > 100, f'{txt} حرف')
    pg.evaluate("view='today'; render()")
    k = pg.evaluate("todayKey()")
    pg.evaluate(f"setVal('{k}','isha','alone')")
    check('التسجيل يعمل بلا إنترنت', pg.evaluate(f"getDay('{k}').v.isha") == 'alone')
    ok = pg.evaluate("loadQuran().then(() => qData.text.length === 114 && !!qLines).catch(e => String(e))")
    check('المصحف يفتح بلا إنترنت', ok is True, str(ok))
    ctx.set_offline(False)

    check('لا أخطاء JavaScript', not errs, '; '.join(errs[:3]))
    b.close()

print(f"\n{sum(results)}/{len(results)} نجح")
sys.exit(0 if all(results) else 1)
