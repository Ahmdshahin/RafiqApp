# لقطة لنتائج قواعد الحساب على بيانات مولّدة — تُشغَّل قبل نقل الكود وبعده ثم تُقارن
# python tests/snapshot_scoring.py out.json  (متصفح معزول: لا شبكة خارجية، والمزامنة والحفظ معطّلان)
import sys, os, json, functools, http.server, threading, socket
sys.stdout.reconfigure(encoding='utf-8')
# الوسيط الثاني (اختياري): مجلد web آخر، مثل نسخة من HEAD للمقارنة
WEB = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web')
OUT = sys.argv[1]
with socket.socket() as s:
    s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
http.server.ThreadingHTTPServer.request_queue_size = 128   # نحو ٦٠ ملفاً دفعة واحدة: الطابور الافتراضي (٥) يرفض بعضها
srv = http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(Q, directory=WEB))
threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f'http://127.0.0.1:{port}/'
SEED = """() => { const id = 'local-test-user'; localStorage.setItem('rafiq.lastUser', id);
  localStorage.setItem('rafiq.u.' + id, JSON.stringify({ session: { user: { id, email: 't@example.invalid', name: 'تجربة', firstName: 'تجربة' }, at: Date.now() }, settings: { gender: 'male', locationSet: true }, days: {}, pending: {} })); }"""
COMPUTE = r"""() => {
  Sync.schedule = () => {}; save = () => {};
  // مولّد لكل (يوم، بند) على حدة: إضافة بند جديد لا تغيّر قيم البنود الأخرى
  let seed = 1;
  const reseed = str => { seed = 2166136261; for (const ch of str) seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619) >>> 0; seed %= 2147483648; };
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const pick = a => a[Math.floor(rnd() * a.length)];
  // أيام ثابتة (لا تعتمد على تاريخ اليوم) — نثبّت «اليوم» على 2026-03-31 ليقع رمضان 1447 داخل المدى
  const FIX = todayKey(); const N = 320; // يشمل رمضان 1447
  const days = {};
  for (let i = 0; i < N; i++) {
    const k = addDays(FIX, -i); reseed(k); if (rnd() < 0.1) continue;
    const v = {};
    for (const it of ITEMS) {
      reseed(k + '|' + it.id);
      if (rnd() < 0.35) continue;
      switch (it.type) {
        case 'prayer': v[it.id] = pick(['first', 'jamaa', 'alone', 'qada']); break;
        case 'count': v[it.id] = Math.floor(rnd() * 40); break;
        case 'pages': v[it.id] = Math.floor(rnd() * 12); break;
        case 'counter': v[it.id] = { n: Math.floor(rnd() * 100), d: rnd() < 0.5 }; break;
        case 'times': v[it.id] = Math.floor(rnd() * 4); break;
        default: v[it.id] = true;
      }
    }
    const d = { v };
    reseed(k + '|mode');
    if (rnd() < 0.12) d.excuse = true;
    if (rnd() < 0.1) d.travel = true;
    days[k] = d;
  }
  S.days = days; S.startDate = addDays(FIX, -300);
  const someIds = DAILY.map(i => i.id);
  const variants = [
    { gender: 'male', ramadanAuto: false, quranTarget: 1, targets: {} },
    { gender: 'female', ramadanAuto: true, quranTarget: 4, targets: {} },
    { gender: 'female', ramadanAuto: true, quranTarget: 2, targets: { [someIds[3]]: false, [someIds[7]]: false, [someIds[12]]: false } },
    { gender: 'male', ramadanAuto: true, quranTarget: 0, targets: { [someIds[1]]: false } },
  ];
  const r4 = x => x === null ? null : Math.round(x * 1e6) / 1e6;
  const out = [];
  for (const vs of variants) {
    Object.assign(S.settings, vs);
    const o = { variant: vs, days: {}, periods: {} };
    for (let i = 0; i < N; i++) {
      const k = addDays(FIX, -i), day = getDay(k);
      o.days[k] = { p: dayProgress(k), r: isRamadan(k), in: inRange(k),
        c: DAILY.filter(it => counts(it, k, day)).map(it => it.id).join(','),
        d: DAILY.filter(it => isDone(it, day.v[it.id])).map(it => it.id).join(','),
        vis: ITEMS.filter(it => visibleOn(it, k)).length, app: ITEMS.filter(it => applicable(it, day)).length };
    }
    for (const kind of ['day', 'week', 'month']) {
      let s = periodStart(kind, FIX);
      for (let j = 0; j < (kind === 'month' ? 11 : 6); j++) {
        const keys = periodKeys(kind, s);
        o.periods[kind + ':' + s] = {
          end: periodEnd(kind, s), active: activeKeys(keys).length, logged: loggedDays(keys),
          overall: r4(overallRate(keys)),
          items: Object.fromEntries(ITEMS.map(it => [it.id, r4(itemRate(it, keys))])),
          prayer: JSON.parse(JSON.stringify(prayerStats(keys), (kk, v) => typeof v === 'number' ? r4(v) : v)),
          quran: quranStats(keys), sadaqa: sumTimes('sadaqa', keys),
          sections: sectionRates(keys).map(x => [x.sec.name, r4(x.rate)]),
          weekday: weekdayRates(keys).map(x => [x.w, r4(x.rate)]),
        };
        s = shiftPeriod(kind, s, -1);
      }
    }
    out.push(o);
  }
  return out;
}"""
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch()
    c = b.new_context(service_workers='block', locale='ar')
    c.route('**/*', lambda rt: rt.continue_() if rt.request.url.startswith(base) else rt.abort())
    pg = c.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(base); pg.evaluate(SEED); pg.reload(); pg.wait_for_timeout(1500)
    res = pg.evaluate(COMPUTE)
    json.dump(res, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1, sort_keys=True)
    print('errors:', errs, '| variants:', len(res), '| bytes:', os.path.getsize(OUT))
    b.close()
srv.shutdown()
