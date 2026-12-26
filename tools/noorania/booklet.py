"""
رفيق — كراسة التسجيل للقارئ (PDF) من محتوى التطبيق نفسه web/data/noorania.json

    python -X utf8 tools/noorania/booklet.py      ← docs/noorania/recording-booklet.pdf

عدّل النصوص في noorania.json (بترتيبها: رقم المقطع هو اسم ملف صوته)، ثم أعد تشغيله.
"""
import json, pathlib

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / 'docs/noorania'; OUT.mkdir(parents=True, exist_ok=True)
d = json.loads((ROOT / 'web/data/noorania.json').read_text('utf8'))
COLS = {'letter': 6, 'q': 4, 'word': 4, 'aya': 1}
COLS_OF = {'01': 5, '02': 5, '08': 5, '09': 5}
S = [dict(x, cols=COLS_OF.get(x['file'], COLS[x['kind']]), items=[dict(t=i[0], s=i[1] if len(i) > 1 else None) for i in x['items']]) for x in d['sections']]
tot=sum(len(x['items']) for x in S); wd=sum(len(x['items']) for x in S if x['file'] in('10','11','12','13','14','15','16')); mins=round(((tot-wd-8)*3.2+wd*10+8*10)/60); print('files',len(S),'items',tot,'min',mins,[(x['file'],len(x['items'])) for x in S])
def table(x):
    n=0; o=[]
    for i in x['items']:
        n+=1; o.append(f'<div class="it {x["kind"]}"><i>{n}</i><b>{i["t"]}</b>{"<small>"+i["s"]+"</small>" if i.get("s") else ""}</div>')
    return f'<section class="{"sp" if len(x["items"])>40 else ""}"><div class="hd"><span class="f">{x["file"]}</span><div><h2>{x["title"]}</h2><p>{x["note"]}</p></div><span class="m">{x["lesson"]}<br>{len(x["items"])} مقطعاً</span></div><div class="g" style="grid-template-columns:repeat({x["cols"]},1fr)">{"".join(o)}</div></section>'
idx=''.join(f'<tr><td>{x["file"]}</td><td>{x["title"]}</td><td>{x["lesson"]}</td><td>{len(x["items"])}</td><td class="ck"></td></tr>' for x in S)
html=f'''<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>كراسة تسجيل القاعدة النورانية</title><style>
@font-face{{font-family:Hafs;src:url("../../web/fonts/kfgqpc-hafs.woff2")}}@font-face{{font-family:Naskh;src:url("../../web/fonts/ui/NotoNaskhArabic-400-arabic.woff2")}}@font-face{{font-family:Alexandria;src:url("../../web/fonts/ui/Alexandria-500-arabic.woff2")}}@font-face{{font-family:Plex;src:url("../../web/fonts/ui/IBMPlexSansArabic-400-arabic.woff2")}}@font-face{{font-family:Plex;font-weight:600 700;src:url("../../web/fonts/ui/IBMPlexSansArabic-600-arabic.woff2")}}
@page{{size:A4;margin:14mm 13mm 15mm}}*{{box-sizing:border-box}}body{{margin:0;font:13.5px/1.8 Plex,sans-serif;color:#1c1c1e;-webkit-print-color-adjust:exact}}h1{{font:26px Alexandria;color:#0F4C5C;margin:0 0 4px}}h2{{font:17px Alexandria;color:#0F4C5C;margin:0}}h3{{font:15px Alexandria;color:#0F4C5C;margin:14px 0 4px}}p{{margin:0}}ul,ol{{margin:0;padding-inline-start:20px}}
.hd{{display:flex;align-items:center;gap:12px;border-bottom:2px solid #C9A227;padding-bottom:6px;margin-bottom:9px;break-after:avoid}}.hd div{{flex:1}}.hd p{{color:#555;font-size:12.5px}}.f{{background:#0F4C5C;color:#fff;border-radius:10px;font:20px Alexandria;padding:6px 12px}}.m{{font-size:11.5px;color:#666;text-align:left}}
section{{margin:0 0 20px}}section:not(.sp){{break-inside:avoid}}.g{{display:grid;gap:6px}}.it{{position:relative;border:1px solid #d9d2c2;border-radius:9px;text-align:center;padding:4px 4px 5px;break-inside:avoid;min-height:62px;display:grid;align-content:center}}.it i{{position:absolute;top:3px;inset-inline-start:7px;font:normal 10.5px Plex;color:#9a7b16}}.it b{{font:400 31px/1.75 Naskh,serif}}.it small{{color:#777;font-size:10.5px}}.it.letter small{{font:15px Naskh}}.it.q b,.it.aya b{{font:400 29px/1.9 Hafs}}.it.word b{{font-size:24px}}
table{{width:100%;border-collapse:collapse;font-size:12.5px}}td,th{{border-bottom:1px solid #ddd6c6;padding:3px 8px;text-align:right}}.ck::after{{content:"";display:inline-block;width:13px;height:13px;border:1.5px solid #888;border-radius:3px;vertical-align:middle}}.box{{background:#f6f1e7;border-radius:12px;padding:10px 16px;margin:8px 0}}.br{{break-before:page}}.ln{{display:grid;grid-template-columns:150px 1fr;gap:12px;margin:15px 0}}.ln span:last-child{{border-bottom:1px solid #777}}</style></head><body>
<h1>كراسة تسجيل القاعدة النورانية</h1><p>لتطبيق «رفيق»: تطبيق مجاني بلا إعلانات. {len(S)} ملفاً، {tot} مقطعاً. نحو {mins} دقيقة من التسجيل الصافي، ومع الإعادة والراحة نحو ساعة ونصف، ويمكن تقسيمها على أيام.</p>
<div class="box"><h3 style="margin-top:0">قبل أن تبدأ</h3><ol><li><b>راجع المحتوى أولاً.</b> إن رأيت مقطعاً لا يناسب درسه فاكتب رقم الملف ورقم المقطع والبديل.</li><li><b>سجّل الملف 01 وحده وأرسله.</b> نتأكد من الصوت، ثم تكمل الباقي.</li></ol></div>
<h3>طريقة التسجيل</h3><ul><li>ملف صوتي لكل قسم، واسمه رقم القسم: 01، 02… أي مسجّل هاتف حديث يكفي.</li><li>اقرأ المقاطع <b>بترتيب أرقامها</b>، واسكت <b>ثانيتين</b> بين كل مقطع والذي يليه. لا تقل الرقم.</li><li>أخطأت؟ صفّق مرة واحدة، ثم أعد المقطع نفسه وأكمل. سنحذف الخطأ.</li><li>غرفة هادئة فيها فرش، والهاتف على بُعد شبر من الفم قليلاً إلى الجانب، والمكان والمسافة نفسهما في كل الملفات.</li><li>بسرعة وطبقة واحدة، وبلا صدى أو مؤثرات. واترك 5 ثوانٍ صمتاً في آخر كل ملف.</li><li>رواية حفص عن عاصم. وفي الكلمات تُنطق الحركة أو التنوين الأخير كما هو مكتوب، بلا وقف.</li></ul>
<h3>الملفات</h3><table><tr><th>الملف</th><th>القسم</th><th>الدرس</th><th>المقاطع</th><th>تم</th></tr>{idx}</table>
<div class="br"></div>{"".join(table(x) for x in S)}
<div class="br"></div><h1>موافقة على استعمال التسجيل</h1><p>صيغة مبسّطة، يمكن تعديلها.</p><div class="box"><ul><li>سجّلت بصوتي مقاطع القاعدة النورانية الواردة في هذه الكراسة.</li><li>أوافق على استعمالها ونشرها داخل تطبيق «رفيق» المجاني، وتقطيعها وتنقية صوتها دون تغيير القراءة.</li><li>لا تُباع، ولا تُستعمل في إعلان، ولا يُولَّد منها صوت آلي.</li><li>لا تُعطى لتطبيق أو جهة أخرى إلا بموافقتي.</li></ul></div>
<div class="ln"><span>الاسم</span><span></span></div><div class="ln"><span>الإجازة وعمّن</span><span></span></div><div class="ln"><span>ذكر اسمي في التطبيق</span><span style="border:0">☐ نعم، بهذا الشكل: ____________________ &nbsp; ☐ لا</span></div><div class="ln"><span>التاريخ</span><span></span></div><div class="ln"><span>التوقيع</span><span></span></div>
<p style="color:#777;font-size:11.5px;margin-top:22px">كلمات الدروس وآياتها من نص المصحف في التطبيق ({d["source"]}). وترتيب الدروس للشيخ نور محمد حقاني.</p></body></html>'''
(OUT / 'recording-booklet.html').write_text(html, 'utf8')
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(); pg.goto((OUT / 'recording-booklet.html').as_uri()); pg.wait_for_timeout(900)
    pg.pdf(path=str(OUT / 'recording-booklet.pdf'),prefer_css_page_size=True,print_background=True,display_header_footer=True,header_template='<span></span>',footer_template='<div style="font-size:8px;width:100%;text-align:center;color:#888"><span class="pageNumber"></span> / <span class="totalPages"></span></div>'); b.close()
