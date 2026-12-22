"""
رفيق — أسماء لمساجد مصر التي بلا اسم في OpenStreetMap، من Wikidata (CC0) و Overture Maps (CDLA Permissive 2.0)

    pip install duckdb
    python tools/mosques-names.py       ←  supabase/seed/mosque-names-egypt.sql   (بعد node tools/mosques-seed.mjs egypt)

المطابقة بالمكان، ونأخذ الاسم فقط إن كان:
  - أقرب مسجد عندهم على بعد ٢٥ متراً أو أقل، وكل ما حوله (٣٧ متراً) بالاسم نفسه
  - وأقرب مسجد عندنا إلى ذلك المكان هو المسجد نفسه (فلا يأخذ اسم جاره)
  - واسماً عربياً لمسجد (لا «مسجد» وحدها، ولا مؤسسة أخرى)، ولم يختلف فيه المصدران
ويطبع نسبة الصحة: الطريقة نفسها على المساجد التي نعرف اسمها.
"""
import collections, difflib, json, math, os, re, sys, urllib.parse, urllib.request
sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SEED = os.path.join(ROOT, 'supabase', 'seed', 'mosques-egypt.sql')
OUT = os.path.join(ROOT, 'supabase', 'seed', 'mosque-names-egypt.sql')
OVERTURE = '2026-12-16.0'
NEAR, CLEAR = 25, 37.5   # متر
UA = {'User-Agent': 'mosque-cells/1.0', 'Accept': 'application/sparql-results+json'}
MOSQUE = r'(ال)?(مسجد|جامع|مصلى|مصلي|زاوية)'

def ours():
    row = re.compile(r"^\('([^']+)','[^']+',([-\d.]+),([-\d.]+),'((?:[^']|'')*)'", re.M)
    with open(SEED, encoding='utf-8') as f:
        return [(m[1], float(m[2]), float(m[3]), m[4].replace("''", "'")) for m in row.finditer(f.read())]

def wikidata():
    q = '''SELECT ?i ?ar ?c WHERE { ?i wdt:P31/wdt:P279* wd:Q32815; wdt:P17 wd:Q79; wdt:P625 ?c; rdfs:label ?ar. FILTER(lang(?ar) = "ar") }'''
    req = urllib.request.Request('https://query.wikidata.org/sparql', urllib.parse.urlencode({'query': q}).encode(), UA)
    out = {}
    for x in json.load(urllib.request.urlopen(req, timeout=90))['results']['bindings']:
        lng, lat = map(float, x['c']['value'][6:-1].split())
        out[x['i']['value'].rsplit('/', 1)[1]] = (lat, lng, x['ar']['value'])
    # من رفعها ميّز الأسماء المتكررة برقم («مسجد الرحمن 831»): نحذفه إن وُجد الاسم نفسه لغيره
    base = lambda n: re.sub(r'\s+\d+$', '', n.strip())
    seen = collections.Counter(base(v[2]) for v in out.values())
    return [(k, a, b, base(n) if seen[base(n)] > 1 else n.strip()) for k, (a, b, n) in out.items()]

def overture():
    import duckdb
    db = duckdb.connect()
    db.execute("install httpfs; load httpfs; set s3_region = 'us-west-2'")
    # بلا Foursquare: رخصته (Apache 2.0) تشترط إرفاق نصوصها، وهو قليل في مصر
    return db.execute(f"""select id, (bbox.ymin + bbox.ymax) / 2, (bbox.xmin + bbox.xmax) / 2, trim(names."primary")
      from read_parquet('s3://overturemaps-us-west-2/release/{OVERTURE}/theme=places/type=place/*')
      where bbox.xmin between 24.6 and 37 and bbox.ymin between 22 and 31.8 and addresses[1].country = 'EG'
        and names."primary" similar to '.*(مسجد|جامع|مصلى|مصلي|زاوية).*'
        and not list_contains(list_transform(sources, lambda s: s.dataset), 'Foursquare')""").fetchall()

def key(s):   # للمقارنة فقط
    s = re.sub('[ً-ْـ]', '', s)
    s = re.sub('[أإآ]', 'ا', s).replace('ى', 'ي').replace('ة', 'ه')
    s = re.sub(r'\d+|[٠-٩]+|[^\w\s]|_', ' ', s)
    return ' '.join(w for w in s.split() if w not in ('مسجد', 'جامع', 'المسجد', 'الجامع', 'مصلي', 'زاويه'))
def usable(n):
    return bool(re.match(MOSQUE + r'\b', n)) and len(n) <= 60 and key(n) not in ('', 'جديد', 'الجديد', 'صغير', 'قديم') \
        and not re.search(r'صفح|جمعي|صيدلي|مستشفى|معهد|مدرس|مكتب|دار |[|@#\n]|https?:', n)
def dist(a, b, c, d):
    return math.hypot((a - c) * 111320, (b - d) * 111320 * math.cos(math.radians(a)))

class Grid:
    def __init__(self, rows):
        self.g = collections.defaultdict(list)
        for r in rows: self.g[(int(r[1] * 200), int(r[2] * 200))].append(r)
    def near(self, lat, lng, m):
        i, j = int(lat * 200), int(lng * 200)
        got = [(dist(lat, lng, r[1], r[2]), r) for a in (-1, 0, 1) for b in (-1, 0, 1) for r in self.g[(i + a, j + b)]]
        return sorted((x for x in got if x[0] <= m), key=lambda x: x[0])

mosques = ours()
mine = Grid(mosques)
def match(src, r):
    around = src.near(r[1], r[2], CLEAR)
    if not around or around[0][0] > NEAR or len({key(x[1][3]) for x in around}) != 1: return None
    hit = around[0][1]
    return hit if mine.near(hit[1], hit[2], 100)[0][1][0] == r[0] and usable(hit[3]) else None

sources = {'wikidata': Grid(wikidata()), 'overture': Grid(overture())}
def find(r):
    hits = {s: h for s, g in sources.items() if (h := match(g, r))}
    if not hits or len({key(h[3]) for h in hits.values()}) > 1: return None
    s = next(iter(hits))
    return s, hits[s][0], re.sub(r'\s+', ' ', hits[s][3])

good = total = 0
for r in mosques:
    if not re.search('[ء-ي]', r[3]) or not key(r[3]) or not (f := find(r)): continue
    a, b = key(r[3]).replace(' ', ''), key(f[2]).replace(' ', '')
    total += 1; good += a in b or b in a or difflib.SequenceMatcher(None, a, b).ratio() >= .6
rows = [(r[0], f[2], f[0], f[1]) for r in mosques if not r[3] and (f := find(r))]
print(f'الصحة على المساجد المعروفة: {good} من {total} ({100 * good / max(1, total):.0f}%)')
print(f'أسماء جديدة: {len(rows)}', dict(collections.Counter(r[2] for r in rows)))

quote = lambda v: "'" + v.replace("'", "''") + "'"
with open(OUT, 'w', encoding='utf-8', newline='\n') as f:
    f.write(f"""-- مولَّد: python tools/mosques-names.py — شغّله بعد supabase/seed/mosques-egypt.sql. آمن لإعادة التشغيل.
-- {len(rows)} اسم لمساجد بلا اسم في OpenStreetMap: من Wikidata (CC0) و Overture Maps Foundation، overturemaps.org، إصدار {OVERTURE} (CDLA Permissive 2.0).
insert into public.mosque_names (mosque_id, name, source, source_id) values
""" + ',\n'.join('(' + ','.join(map(quote, r)) + ')' for r in rows)
        + "\non conflict (mosque_id) do update set name = excluded.name, source = excluded.source, source_id = excluded.source_id;\n")
