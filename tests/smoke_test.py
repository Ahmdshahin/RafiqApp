"""
رفيق — فحص سريع قبل الرفع (smoke test)

    python tests/smoke_test.py            # كل الفحوص
    python tests/smoke_test.py --headed   # مع إظهار المتصفح

يشغّل خادماً محلياً لمجلد web، ويفتح التطبيق في Chromium (Playwright) بمتصفح فارغ،
ويحجب أي طلب خارج localhost عدا مكتبتي Supabase وadhan من cdn.jsdelivr.net
(طلبات Supabase نفسها محجوبة، فلا يلمس أي حساب حقيقي)، ثم يتحقق من:
  • البيانات: المصحف ٦٢٣٦ آية، ترتيب السطور ٦٠٤ صفحة × ١٥ سطراً، وكل ملف JSON يُقرأ.
  • كل أداة تُرسم بلا أخطاء JavaScript، وتظهر عناصرها الأساسية.
  • لا خروج أفقي عن الشاشة على 320 و375 بكسل.
  • صفحة المصحف في وضع التقليب: ١٥ سطراً لا يخرج منها شيء.
يخرج برمز 1 إن فشل أي فحص.
"""
import contextlib, functools, http.server, json, socket, sys, threading, os
from pathlib import Path

WEB = Path(__file__).resolve().parent.parent / 'web'
FAIL = []


def check(ok, what):
    print(('  ✓ ' if ok else '  ✗ ') + what)
    if not ok:
        FAIL.append(what)


def data_checks():
    print('البيانات')
    for f in sorted((WEB / 'data').glob('*.json')):
        try:
            json.loads(f.read_text(encoding='utf-8'))
            ok = True
        except Exception as e:  # noqa: BLE001
            ok = False
        check(ok, f'{f.name} يُقرأ')
    q = json.loads((WEB / 'data/quran.json').read_text(encoding='utf-8'))
    check(sum(len(x) for x in q['text']) == 6236 and len(q['text']) == 114, 'المصحف ١١٤ سورة و٦٢٣٦ آية')
    check(all(len(q['text'][i]) == s['count'] for i, s in enumerate(q['surahs'])), 'عدد آيات كل سورة يطابق الفهرس')
    lines = json.loads((WEB / 'data/quran-lines.json').read_text(encoding='utf-8'))['pages']
    check(len(lines) == 604 and all(len(p) == 15 for p in lines), 'ترتيب السطور: ٦٠٤ صفحة × ١٥ سطراً')
    seen = set()
    for p in lines:
        for L in p:
            if isinstance(L, list) and L and isinstance(L[0], list):
                for s, a, _, _ in L:
                    seen.add((s, a))
    check(len(seen) == 6236, 'كل آية لها مكان في صفحات المصحف')


@contextlib.contextmanager
def serve():
    with socket.socket() as s:
        s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    http.server.ThreadingHTTPServer.request_queue_size = 128   # نحو ٦٠ ملفاً دفعة واحدة: الطابور الافتراضي (٥) يرفض بعضها
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(Quiet, directory=str(WEB)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    try:
        yield f'http://127.0.0.1:{port}/'
    finally:
        srv.shutdown()


# كل أداة: معرّفها، وتجهيز حالتها، ومحدِّد عنصر يجب أن يظهر
TOOLS = [
    ('adhkar', '', '[data-adhkar-cat], .dk-cat'),
    ('adhkar', "adhkarState.cat='morning';", '.dk-text'),
    ('dua', '', '[data-du-cat]'),
    ('dua', "duaState.cat='quran';", '.rq-text .qn'),
    ('quran', "qState.screen='index'; qState.tab='surahs';", '#qList .q-row'),
    ('quran', "qState.screen='index'; qState.tab='hizb';", '#qList .q-row'),
    ('quran', "qState.screen='index'; qState.tab='pages';", '.q-pg-tile'),
    ('quran', "localStorage.setItem('rafiq.readMode','scroll'); qState.screen='read'; qState.s=2; qState.mp=null;", '.q-body .qa'),
    ('quran', "localStorage.setItem('rafiq.readMode','pages'); qState.screen='read'; qState.s=2; qState.mp=3;", '.mp .ml'),
    ('quran', "qState.hifz=true;", '.q-hz-bar'),
    ('tasbeeh', '', 'main'),
    ('nawafil', "nfState.id=null;", '[data-nf-open]'),
    ('nawafil', "nfState.id='rawatib';", '.nf-hadith'),
    ('manasik', "mnState.path='umrah'; mnState.step=null;", '[data-mn-step]'),
    ('manasik', "mnState.path='hajj'; mnState.step='tashreeq';", '.mn-fig svg'),
    ('ruqyah', '', '.rq-quran'),
    ('nawawi', '', '[data-nw-open]'),
    ('names', '', 'main'),
    ('library', '', 'main'),
    ('hijri', '', 'main'),
    ('zakat', '', 'main'),
    ('times', '', '.pt-list'),
]


def ui_checks(base, headed):
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=not headed)
        for width in (375, 320):
            print(f'\nالواجهة على {width} بكسل')
            ctx = browser.new_context(viewport={'width': width, 'height': 740}, service_workers='block', locale='ar')
            # المسموح: التطبيق نفسه، ومكتبتا Supabase وadhan من cdn.jsdelivr.net (طلبات Supabase نفسها محجوبة)
            ctx.route('**/*', lambda r: r.continue_() if r.request.url.startswith((base, 'https://cdn.jsdelivr.net/npm/')) else r.abort())
            page = ctx.new_page()
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(base)
            page.wait_for_function('typeof render === "function" && typeof TOOLS_BY_ID === "object"')
            check(not errors, 'الشاشة الأولى بلا أخطاء' + (f': {errors[:1]}' if errors else ''))
            for tid, setup, sel in TOOLS:
                errors.clear()
                label = f'{tid} {setup[:38]}'.strip()
                try:
                    page.evaluate(f"""async () => {{
                      const T = TOOLS_BY_ID['{tid}'];
                      view = 'tools'; toolState.open = '{tid}'; {setup}
                      const main = document.getElementById('main');
                      const draw = () => {{ main.innerHTML = honorifics(T.render()); T.onRender && T.onRender(true); }};
                      draw();
                      for (let i = 0; i < 40 && /جارٍ/.test(main.textContent); i++) {{ await new Promise(r => setTimeout(r, 100)); draw(); }}
                      await new Promise(r => setTimeout(r, 650));
                    }}""")
                    found = page.locator(sel).count() > 0
                    over = page.evaluate('document.documentElement.scrollWidth - innerWidth')
                    check(found and not errors and over <= 0,
                          f'{label}' + ('' if found else ' — العنصر غير موجود') + (f' — خطأ: {errors[0][:80]}' if errors else '') + (f' — يخرج أفقياً {over}px' if over > 0 else ''))
                except Exception as e:  # noqa: BLE001
                    check(False, f'{label} — {str(e)[:100]}')
            # صفحة المصحف في التقليب: ١٥ سطراً لا يخرج منها شيء
            page.evaluate("""async () => { localStorage.setItem('rafiq.readMode','pages'); view='tools'; toolState.open='quran'; qState.screen='read'; qState.s=2; qState.mp=3; qState.hifz=false;
              const T = TOOLS_BY_ID.quran, main = document.getElementById('main'); main.innerHTML = honorifics(T.render()); T.onRender(true);
              await document.fonts.ready; await new Promise(r => setTimeout(r, 700)); }""")
            res = page.evaluate("""() => { const pg = pgEl(), sec = pg.children[pgIndex()], lines = [...sec.querySelectorAll('.ml')];
              return { n: lines.length, over: lines.filter(l => l.scrollWidth > l.clientWidth + 1).length }; }""")
            check(res['n'] == 15 and res['over'] == 0, f"صفحة المصحف: {res['n']} سطراً، ويخرج منها {res['over']}")
            ctx.close()
        # صفحتا الخصوصية والشروط
        ctx = browser.new_context(service_workers='block')
        ctx.route('**/*', lambda r: r.continue_() if r.request.url.startswith(base) else r.abort())
        page = ctx.new_page()
        for f in ('privacy.html', 'terms.html'):
            resp = page.goto(base + f)
            check(resp.ok and page.locator('h1').count() == 1 and page.locator('a[href="./"]').count() > 0, f'{f} تُفتح ولها رابط العودة')
        ctx.close()
        browser.close()


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    data_checks()
    with serve() as base:
        ui_checks(base, '--headed' in sys.argv)
    print(f"\n{'✓ كل الفحوص نجحت' if not FAIL else f'✗ فشل {len(FAIL)} فحص'}")
    sys.exit(1 if FAIL else 0)
