"""
رفيق — الختمة الجماعية كاملة في المتصفح: ثلاثة مستخدمين وزائر، على قاعدة محلية من supabase/khatma.sql نفسه (db.ts)

    python tests/khatma/browser_test.py [مجلد_للصور]

لا يتصل بـ Supabase: نداءات khatma_* تُحوَّل إلى القاعدة المحلية بهوية كل متصفح، وكل ما عداها محجوب.
"""
import sys, os, json, functools, http.server, threading, socket, subprocess, urllib.request, urllib.error, urllib.parse
sys.stdout.reconfigure(encoding='utf-8')
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__)); WEB = os.path.join(HERE, '..', '..', 'web')
SHOTS = sys.argv[1] if len(sys.argv) > 1 else None
def free_port():
    with socket.socket() as s: s.bind(('127.0.0.1', 0)); return s.getsockname()[1]
port, dbport = free_port(), free_port()
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
class Srv(http.server.ThreadingHTTPServer): request_queue_size = 128   # ٦٠ ملفاً دفعة واحدة
srv = Srv(('127.0.0.1', port), functools.partial(Q, directory=WEB))
threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f'http://127.0.0.1:{port}/'
dbp = subprocess.Popen(['deno', 'run', '-A', os.path.join(HERE, 'db.ts'), str(dbport)], stdout=subprocess.PIPE, text=True)
assert 'ready' in dbp.stdout.readline()
uid = lambda n: f'00000000-0000-4000-8000-{n:012d}'
def rpc(fn, body, who=''):
    r = urllib.request.Request(f'http://127.0.0.1:{dbport}/{fn}', json.dumps(body).encode(), {'x-uid': who, 'content-type': 'application/json'})
    try: return 200, urllib.request.urlopen(r).read()
    except urllib.error.HTTPError as e: return e.code, e.read()
sql = lambda q: rpc('sql', {'q': q})

results = []
def check(name, ok, detail=''):
    results.append(bool(ok)); print(f"{'✓' if ok else '✗'} {name}{(' — ' + str(detail)) if not ok and detail != '' else ''}")
CORS = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*'}

CDN = {}   # مكتبات jsDelivr تُجلب مرة واحدة لكل المتصفحات
def device(b, n, name=''):
    """متصفح مستقل. n=0: زائر بلا حساب"""
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, locale='ar', service_workers='block', device_scale_factor=2)
    d = {'uid': uid(n) if n else '', 'offline': False, 'missing': False}
    def route(r):
        url, req = r.request.url, r.request
        if '/npm/' in url:
            if url not in CDN: CDN[url] = r.fetch()
            return r.fulfill(response=CDN[url], body=CDN[url].body())
        if url.startswith(base): return r.continue_()
        if '/rpc/khatma_' in url:
            if req.method == 'OPTIONS': return r.fulfill(status=204, headers=CORS)
            if d['offline']: return r.abort()
            if d['missing']: return r.fulfill(status=404, headers=CORS, json={'code': 'PGRST202', 'message': 'Could not find the function'})
            code, body = rpc(url.split('/rpc/')[1].split('?')[0], json.loads(req.post_data or '{}'), d['uid'])
            return r.fulfill(status=code, headers={**CORS, 'content-type': 'application/json'}, body=body)
        return r.abort()
    ctx.route('**/*', route)
    pg = ctx.new_page(); pg.set_default_timeout(6000); pg.errs = []; pg.d = d
    pg.on('pageerror', lambda e: pg.errs.append(str(e)[:300]))
    pg.goto(base)
    if n: login(pg, n, name)
    return pg
def login(pg, n, name):
    pg.d['uid'] = uid(n)
    pg.evaluate("""([id, name]) => { localStorage.setItem('rafiq.lastUser', id); localStorage.setItem('rafiq.introSeen', '1'); localStorage.setItem('rafiq.seenVersion', '99');
      localStorage.setItem('rafiq.u.' + id, JSON.stringify({ session: { user: { id, email: 't@example.invalid', name, firstName: name }, at: Date.now() },
        settings: { gender: 'male', locationSet: true, location: { lat: 30.0444, lng: 31.2357, label: 'القاهرة', city: 'cairo' } }, days: {}, pending: {} })); }""", [uid(n), name])
    pg.reload(); pg.wait_for_function("typeof KG_ACT === 'object'"); pg.wait_for_timeout(500)
    assert pg.evaluate("S.session && S.session.user.id") == uid(n)
def quran(pg):
    pg.evaluate("qState.screen = 'index'; view = 'tools'; toolState.open = 'quran'; render()"); pg.wait_for_selector('#kgHome'); pg.evaluate('kgRefresh(true)'); pg.wait_for_timeout(500)
def act(pg, a, extra=''): pg.locator(f'[data-kg="{a}"]{extra}').first.click(); pg.wait_for_timeout(450)
def text(pg, sel='#main'): return pg.locator(sel).first.inner_text()
def shot(pg, name):
    if SHOTS: pg.evaluate("document.querySelector('#toast').classList.remove('show')"); pg.wait_for_timeout(350); pg.screenshot(path=os.path.join(SHOTS, name + '.png'))
def toast(pg): return text(pg, '#toast')

try:
  with sync_playwright() as p:
    b = p.chromium.launch()
    A = device(b, 1, 'أحمد'); quran(A)
    check('البطاقة في فهرس المصحف', '+ ختمة جديدة' in text(A, '#kgHome'))
    # إنشاء
    act(A, 'new'); act(A, 'create')
    check('لا ختمة بلا اسم', 'حرفين' in toast(A))
    A.fill('#kgName', 'ختمة العيلة <b>'); act(A, 'set', '[data-f=ret][data-v="3"]')
    check('الاختيارات لا تمسح الاسم المكتوب', A.input_value('#kgName') == 'ختمة العيلة <b>'); shot(A, '02-create')
    act(A, 'create')
    link = text(A, '.kg-link').strip()
    check('بعد الإنشاء: شاشة الدعوة وفيها الرابط', '?k=' in link and link.startswith(base), link)
    box = A.evaluate("[...document.querySelectorAll('.kg-link-row > *')].map(e => { const r = e.getBoundingClientRect(); return [r.left, r.right, r.top + r.height / 2]; })")
    check('الرابط وزرارا المشاركة والنسخ في سطر واحد داخل الشاشة', len(box) == 3 and all(l >= 0 and r <= 390 for l, r, _ in box) and max(b[2] for b in box) - min(b[2] for b in box) < 3, box)
    act(A, 'copy-link'); act(A, 'back-k')
    check('اسم فيه وسوم يظهر نصاً', '<b>' in text(A, '.kg-title') and A.locator('.kg-c.free').count() == 30)

    # زائر يفتح الرابط
    V = device(b, 0); V.goto(link); V.wait_for_selector('.kg-land')
    check('بلا حساب: الختمة أولاً', 'أحمد يدعوك إلى' in text(V) and 'لا يظهر للآخرين غير اسمك' in text(V)); shot(V, '07-landing')
    check('الرمز لا يبقى في العنوان', '?k=' not in V.url)
    act(V, 'land-in')
    check('ثم شاشة الدخول', V.locator('.kg-land').count() == 0 and V.locator('input[type=email]').count() == 1)
    login(V, 2, 'منى')
    V.wait_for_selector('[data-kg=join]')
    check('بعد الدخول يعود للدعوة نفسها', 'المتاح' in text(V)); act(V, 'join')
    check('الانضمام بالرابط', V.locator('.kg-grid').count() == 1 and 'انضممت' in toast(V))
    V.reload(); V.wait_for_timeout(1500)
    check('والدعوة لا تتكرر بعد ذلك', V.evaluate("view") == 'today' and V.evaluate("localStorage.getItem('rafiq.khatmaInvite')") is None)

    # الحجز، والسباق على الجزء نفسه
    quran(V); act(V, 'open'); act(V, 'pick', '[data-n="19"]')
    check('تفاصيل الجزء: البداية والصفحات', 'الفرقان' in text(V, '.kg-pick') and '٢٠ صفحة' in text(V, '.kg-pick'), text(V, '.kg-pick')); shot(V, '09-pick')
    act(V, 'take'); check('الحجز', V.locator('.kg-c.mine').inner_text() == '١٩')
    act(A, 'pick', '[data-n="19"]'); act(A, 'take')
    check('سبقه غيره: رسالة، والشبكة تتحدّث', 'سبقك' in toast(A) and A.locator('.kg-c.taken').count() == 1, toast(A))
    check('ويعرف من حجزه، ويستطيع صاحبها إرجاعه', 'محجوز لـمنى' in text(A, '.kg-pick') and A.locator('[data-kg=drop]').count() == 1)

    # القراءة والإتمام
    act(V, 'read'); V.wait_for_timeout(600)
    check('القراءة: المصحف وشريط الختمة', 'الجزء ١٩' in text(V, '#kgRibbon') and 'صفحة ١ من ٢٠' in text(V, '#kgRibbon'), text(V, '#kgRibbon')); shot(V, '10-read')
    V.evaluate("qGo(1, 1)"); check('الخروج من الجزء يخفي الشريط', V.locator('#kgRibbon').count() == 0)
    V.evaluate("kgRead(30, 19)"); V.evaluate("(() => { const p = qState.part, [s, a] = qIdx.pageFirst[p.to]; qGo(s, a); })()"); V.wait_for_timeout(1500)
    check('آخر صفحة ضمن الجزء', 'صفحة ٢٠ من ٢٠' in text(V, '#kgRibbon'), text(V, '#kgRibbon'))
    check('الجزء ينتهي عند أول الجزء التالي بالضبط', V.evaluate("JSON.stringify(kgPart(30, 19).end) + JSON.stringify(qPrevAyah(qIdx.juzFirst[20]))") == '[27,55][27,55]')
    check('السؤال لا يظهر من مجرد فتح الصفحة', V.locator('#kgHost').count() == 0)
    V.evaluate("kgDwell.secs = QR_SECS - 1"); V.wait_for_selector('.kg-sheet', timeout=3000)
    check('ويظهر بعد وقت القراءة', 'أتممت الجزء ١٩؟' in text(V, '#kgHost')); shot(V, '11-done')
    act(V, 'done')
    check('الإتمام', V.locator('.kg-c.done').count() == 1 and 'تقبّل الله' in toast(V)); shot(V, '09-grid')
    act(V, 'pick', '[data-n="19"]'); act(V, 'undo'); check('التراجع', V.locator('.kg-c.mine').count() == 1)
    act(V, 'ask-done-k'); act(V, 'done')

    # القفز إلى آية من قائمة متمرّرة: وضع التقليب يبدأ من أعلى الشاشة، ووضع التمرير يصل إلى الآية
    for mode in ('pages', 'scroll'):
        V.evaluate("m => { localStorage.setItem(READ_KEY, m); qState.screen = 'index'; render(); window.scrollTo(0, 900); }", mode); V.wait_for_timeout(200)
        V.evaluate("qGo(2, 100)"); V.wait_for_timeout(900); y = V.evaluate('scrollY')
        box = V.evaluate("(() => { const r = document.querySelector(qaSel(2, 100)).getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.left < innerWidth && r.right > 0; })()")
        check(f'القفز إلى آية ({mode})', box and (y == 0 if mode == 'pages' else y > 900), (y, box))
    V.evaluate("localStorage.removeItem(READ_KEY); kgOpenK(kg.id)"); V.wait_for_timeout(500)

    # وضع التقليب: العدّاد يتبع الصفحة، والعودة تكمل من آخر صفحة
    act(V, 'pick', '[data-n="4"]'); act(V, 'take'); V.evaluate("localStorage.setItem(READ_KEY, 'pages')"); act(V, 'read'); V.wait_for_timeout(900)
    first = text(V, '#kgPos'); V.evaluate("pgGo(pgIndex() + 2, false)"); V.wait_for_timeout(1600)
    check('التقليب: الشريط يتبع الصفحة', 'صفحة ١ من' in first and 'صفحة ٣ من' in text(V, '#kgPos'), (first, text(V, '#kgPos'))); shot(V, '10-pages')
    V.locator('[data-q-back]').first.click(); V.wait_for_timeout(500); check('الرجوع من القراءة إلى الختمة', V.locator('.kg-grid').count() == 1)
    act(V, 'read'); V.wait_for_timeout(1500); check('والمتابعة من حيث وقف', 'صفحة ٣ من' in text(V, '#kgPos'), text(V, '#kgPos'))
    V.evaluate("localStorage.removeItem(READ_KEY)"); V.locator('[data-q-back]').first.click(); act(V, 'drop')

    # اسم المستخدم في الملف الشخصي
    C = device(b, 3, 'خالد'); C.evaluate("Auth.saveProfile = async () => {}; view = 'profile'; render()"); C.wait_for_selector('#profUser:visible')
    check('اسم المستخدم جاهز وحده', C.input_value('#profUser') == '@khaled' and '@khaled' in text(C, '.pf-card') and 'المستعار' not in text(C)); shot(C, '08-profile')
    check('بلا تغيير: الحفظ مقفول', C.is_disabled('#pfSave'))
    C.fill('#profUser', '@khaled.n'); check('تغيير اسم المستخدم وحده يفتح الحفظ', C.is_enabled('#pfSave')); C.fill('#profUser', '@khaled'); check('والرجوع عنه يقفله', C.is_disabled('#pfSave'))
    C.fill('#profLast', 'النجار')
    def save(name): C.fill('#profUser', name); C.locator('#pfSave').click(); C.wait_for_timeout(700)
    save('خالد نجار'); check('اسم غير صالح: رسالة، وما كتبه يبقى', 'بالإنجليزية بلا مسافات' in text(C) and C.input_value('#profUser') == 'خالد نجار', text(C)[:200])
    save('@Khaled.N'); check('التغيير يُحفظ ويُقفل الحقل', C.input_value('#profUser') == '@khaled.n' and C.is_disabled('#profUser') and 'بعد ٦٠ يوماً' in text(C, '#kgUserHint'), text(C, '#kgUserHint')); shot(C, '08-locked')

    # الظهور في البحث (الإعدادات) والدعوة باسم المستخدم
    C.evaluate("view = 'settings'; render()"); C.wait_for_selector('#kgMe h3'); C.wait_for_timeout(500); C.locator('#kgMe h3').click()
    check('الإعدادات: مغلق افتراضياً', not C.is_checked('#kgFindable') and '@khaled.n' in text(C, '#kgMe'))
    C.d['offline'] = True; C.locator('#kgFindable').check(force=True); C.wait_for_timeout(500)
    check('فشل الحفظ: يعود المفتاح كما كان والقسم مفتوح', not C.is_checked('#kgFindable') and C.locator('#kgMe .check-row').is_visible()); C.d['offline'] = False
    C.locator('#kgFindable').check(force=True); C.wait_for_timeout(500)
    check('التفعيل يُحفظ وحده', C.is_checked('#kgFindable') and 'تم الحفظ' in toast(C)); C.locator('#kgMe').scroll_into_view_if_needed(); shot(C, '08-settings')
    act(A, 'invite'); A.fill('#kgFind', '@kha'); A.wait_for_selector('[data-kg=send]')
    check('الكتابة لا تفقد التركيز', A.evaluate("document.activeElement.id") == 'kgFind'); act(A, 'send')
    check('الدعوة بانتظار الرد', 'بانتظار الرد' in text(A) and 'أُرسلت' in text(A, '#kgFound')); shot(A, '04-invite')
    note = {'card': 'khatma:' + A.evaluate('kg.id'), 'day': None, 'log': None}   # كما يبنيها notificationclick في sw.js
    C.goto(base + '?n=' + urllib.parse.quote(json.dumps(note))); C.wait_for_selector('[data-kg=accept]')
    check('الضغط على الإشعار يفتح الدعوة', 'دعوة من أحمد' in text(C)); shot(C, '06-offer')
    quran(C); check('والدعوة في البطاقة', 'دعوة من أحمد' in text(C, '#kgHome')); act(C, 'offer'); act(C, 'accept')
    check('القبول', C.locator('.kg-grid').count() == 1 and 'المشاركون (٣)' in text(C))

    # جزء محجوز في ختمتين
    act(C, 'pick', '[data-n="30"]'); act(C, 'take'); quran(C); act(C, 'new'); C.fill('#kgName', 'أصحاب المسجد'); act(C, 'create'); act(C, 'back-k')
    act(C, 'pick', '[data-n="30"]'); act(C, 'take'); act(C, 'read'); C.wait_for_timeout(400)
    check('ختمتان في الشريط', 'في ختمتين' in text(C, '#kgRibbon'), text(C, '#kgRibbon'))
    act(C, 'ask-done'); check('الإتمام في كلتيهما مختار مسبقاً', C.locator('[data-kg-done]:checked').count() == 2); shot(C, '11-two'); act(C, 'done')
    quran(C); check('البطاقة: ختمتان وعددهما', '٢ من ١٠' in text(C, '#kgHome') and text(C, '#kgHome').count('لم تأخذ جزءاً') == 2, text(C, '#kgHome')); shot(C, '01-home')

    # الخيارات والإدارة
    act(V, 'opts'); V.locator('[data-kg-pref=done]').check(force=True); V.wait_for_timeout(300); V.reload(); V.wait_for_timeout(1000); quran(V); act(V, 'open'); act(V, 'opts')
    check('إشعاراتي تُحفظ، والعضو لا يرى الإدارة', V.is_checked('[data-kg-pref=done]') and V.locator('[data-kg=ask-remove]').count() == 0 and V.locator('[data-kg=ask-leave]').count() == 1); shot(V, '15-prefs')
    act(A, 'back-k'); act(A, 'opts'); shot(A, '13-manage'); act(A, 'ask-remove', ' >> nth=1'); shot(A, '14-remove'); act(A, 'ban')
    check('الإخراج مع المنع', 'الأعضاء' in text(A) and A.locator('[data-kg=ask-remove]').count() == 1, toast(A))
    act(A, 'new-link'); act(A, 'back-k')
    X = device(b, 0); X.goto(link); X.wait_for_timeout(1500)
    check('الرابط القديم: لا يعلق الزائر، بل يرى الترحيب', X.locator('.kg-land').count() == 0 and len(text(X)) > 20)

    # بلا إنترنت، وقبل إعداد الخادم
    V.d['offline'] = True; quran(V)
    check('بلا إنترنت: الختمات تظهر من الجهاز', 'ختمة العيلة' in text(V, '#kgHome')); act(V, 'open'); act(V, 'pick', '[data-n="2"]'); act(V, 'take')
    check('والحجز يقول إنه يحتاج إنترنت', 'لا يوجد اتصال' in toast(V), toast(V)); V.d['offline'] = False
    N = device(b, 5, 'سعد'); N.d['missing'] = True; N.evaluate("qState.screen = 'index'; view = 'tools'; toolState.open = 'quran'; render()"); N.wait_for_timeout(1500)
    check('قبل تشغيل khatma.sql: البطاقة مخفية وبقية المصحف يعمل', not N.locator('#kgHome').is_visible() and N.locator('.q-tabs').is_visible())

    # الختام
    kid = A.evaluate('kg.id')
    sql(f"insert into public.khatma_parts (khatma_id, n, user_id, done_at) select '{kid}', g, '{uid(1)}', now() from generate_series(1, 28) g on conflict (khatma_id, n) do update set done_at = now()")
    A.evaluate('kgLoadK(kg.id)'); A.wait_for_timeout(500)
    act(A, 'pick', '[data-n="29"]'); act(A, 'take'); act(A, 'ask-done-k'); act(A, 'done')
    check('شاشة الختام ومن قرأ كم', 'تمّت الختمة' in text(A) and 'منى' in text(A), text(A)[:200]); shot(A, '16-end')
    act(A, 'share-end'); A.wait_for_timeout(1200); check('صورة الختام', A.locator('#shHost canvas, #shHost img').count() > 0 and 'صورة الختام' in text(A, '#shHost')); shot(A, '16-share')
    A.evaluate("document.querySelector('#shHost').remove(); document.body.classList.remove('cal-open')")
    act(A, 'again'); act(A, 'create'); check('ختمة جديدة بنفس الأعضاء: دعوات', text(A).count('بانتظار الرد') == 1)
    act(A, 'back-k'); act(A, 'opts'); act(A, 'ask-delete'); act(A, 'delete'); check('الحذف', 'حُذفت' in toast(A) and 'ختمات تمّت' in text(A, '#kgHome'))

    # حساب آخر على الجهاز نفسه، ووضع التجربة
    login(A, 6, 'عمر'); quran(A); check('حساب آخر على الجهاز لا يرى ختمات غيره', 'ختمة العيلة' not in text(A, '#kgHome'))
    D = device(b, 0); D.goto(base + '?demo=1&k=' + 'a' * 16); D.wait_for_timeout(1500); D.evaluate("view = 'tools'; toolState.open = 'quran'; render()"); D.wait_for_selector('#kgHome')
    check('وضع التجربة: شرح فقط', 'تحتاج حساباً' in text(D, '#kgHome') and D.locator('#kgHome button').count() == 0)
    if SHOTS:
        A.evaluate("document.documentElement.dataset.theme = 'dark'"); C.evaluate("document.documentElement.dataset.theme = 'dark'"); act(C, 'open'); act(C, 'pick', '[data-n="4"]'); shot(C, '17-dark')
    for n, pg in (('A', A), ('V', V), ('C', C), ('X', X), ('N', N), ('D', D)): check(f'لا أخطاء جافاسكربت ({n})', not pg.errs, pg.errs)
    wide = [n for n, pg in (('A', A), ('V', V), ('C', C)) if pg.evaluate('document.documentElement.scrollWidth > innerWidth')]
    check('لا تمرير أفقي', not wide, wide)
    b.close()
finally:
    dbp.kill()
print(f"\n{sum(results)}/{len(results)}"); sys.exit(0 if results and all(results) else 1)
