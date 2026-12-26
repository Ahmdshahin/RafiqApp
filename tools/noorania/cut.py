"""
رفيق — تقطيع تسجيل قارئ القاعدة النورانية إلى مقاطع التطبيق

    python -X utf8 tools/noorania/cut.py مجلد_التسجيلات [مجلد_الناتج] [--only 01,04]

- يقرأ 01.m4a، 02.mp3… (أي صيغة) بترتيب web/data/noorania.json، ويكتب <القسم-الرقم>.mp3 وindex.json في web/audio/noorania.
- الفاصل بين مقطعين سكوت أطول من ثانية. وفي كلمات الدروس: المقاطع مفصولة بسكتات قصيرة، ثم الكلمة متصلة (10-001-s1… ثم 10-001).
- تصفيقة قصيرة عالية = خطأ: يُحذف ما قبلها مباشرة.
- إن لم يطابق العدد لا يُكتب القسم، ويُطبع أين الخلل. يحتاج ffmpeg و numpy.
"""
import json, pathlib, subprocess, sys
import numpy as np

ROOT = pathlib.Path(__file__).resolve().parents[2]
RATE, HOP = 16000, 160            # 10 مللي ثانية
ITEM_GAP, SYL_GAP = 1.0, 0.12     # ثوانٍ
WORDS = {'10', '11', '12', '13', '14', '15', '16'}


def pcm(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32)


def runs(x, gap):
    """مواضع الكلام [(بداية، نهاية)] بالثواني؛ ما بينها سكوت أطول من gap"""
    n = len(x) // HOP
    db = 20 * np.log10(np.sqrt((x[:n * HOP].reshape(n, HOP) ** 2).mean(1)) + 1e-7)
    floor, top = np.percentile(db, 10), np.percentile(db, 97)
    on = np.flatnonzero(db > floor + max(8, (top - floor) * .28))
    if not len(on): return []
    cuts = np.flatnonzero(np.diff(on) > gap / .01)
    s, e = np.r_[on[0], on[cuts + 1]], np.r_[on[cuts], on[-1]] + 1
    return [(a * .01, b * .01) for a, b in zip(s, e)]


def drop_claps(x, parts):
    """التصفيقة: أقصر من 0.18 ثانية وأعلى من أغلب الكلام بمرة ونصف"""
    peak = lambda p: float(np.abs(x[int(p[0] * RATE):int(p[1] * RATE)]).max())
    if not parts: return parts, 0
    mid = np.median([peak(p) for p in parts]); out, claps = [], 0
    for p in parts:
        if p[1] - p[0] < .18 and peak(p) > mid * 1.5:
            claps += 1
            if out: out.pop()
        else: out.append(p)
    return out, claps


def export(src, a, b, dst):
    a = max(0, a - .06)
    d = b + .1 - a
    fx = f'highpass=f=70,loudnorm=I=-18:TP=-2:LRA=7,afade=t=in:d=0.02,afade=t=out:st={max(0, d - .05):.3f}:d=0.05'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', f'{a:.3f}', '-t', f'{d:.3f}', '-i', str(src), '-af', fx, '-ac', '1', '-ar', '44100', '-b:a', '64k', str(dst)], check=True)


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    only = next((a.split('=', 1)[1].split(',') for a in sys.argv if a.startswith('--only=')), None)
    src_dir, out = pathlib.Path(args[0]), pathlib.Path(args[1]) if len(args) > 1 else ROOT / 'web/audio/noorania'
    data = json.loads((ROOT / 'web/data/noorania.json').read_text('utf8'))
    syllables = json.loads(subprocess.run(['node', '-e', "const fs=require('fs'),vm=require('vm'),c=vm.createContext({});vm.runInContext(fs.readFileSync('web/core/noorania.js','utf8'),c);"
        "const N=vm.runInContext('Noorania',c),d=JSON.parse(fs.readFileSync('web/data/noorania.json'));console.log(JSON.stringify(Object.fromEntries(d.sections.map(s=>[s.file,s.items.map(i=>N.syllables(i[0]).length)]))))"],
        capture_output=True, check=True, cwd=ROOT, encoding='utf8').stdout)
    out.mkdir(parents=True, exist_ok=True)
    idx_file = out / 'index.json'
    clips = json.loads(idx_file.read_text('utf8'))['clips'] if idx_file.exists() else {}
    bad = 0
    for s in data['sections']:
        f, want = s['file'], len(s['items'])
        if only and f not in only: continue
        src = next((p for p in sorted(src_dir.iterdir()) if p.stem == f), None)
        if not src: print(f'– {f}: لا ملف'); continue
        x = pcm(src); parts, claps = drop_claps(x, runs(x, ITEM_GAP))
        if len(parts) != want:
            bad += 1; lens = [b - a for a, b in parts]
            print(f'✗ {f} {s["title"]}: وجدنا {len(parts)} والمطلوب {want}' + (f'. أطول مقطع رقم {int(np.argmax(lens)) + 1} ({max(lens):.1f} ث) عند {parts[int(np.argmax(lens))][0]:.0f} ث، وأقصرها رقم {int(np.argmin(lens)) + 1}' if lens else ''))
            continue
        loose = []
        for i, (a, b) in enumerate(parts):
            cid = f'{f}-{i + 1:03d}'; n = 1
            if f in WORDS:
                sub = [(a + p, a + q) for p, q in runs(x[int(a * RATE):int(b * RATE)], SYL_GAP)]; k = syllables[f][i]
                if len(sub) == k + 1 and k > 1:
                    for j, (p, q) in enumerate(sub[:-1]): export(src, p, q, out / f'{cid}-s{j + 1}.mp3')
                    a, b = sub[-1]; n = k
                else: loose.append(i + 1)   # تُشغَّل القراءتان معاً، ومقاطع الكلمة بلا ضغط
            export(src, a, b, out / f'{cid}.mp3'); clips[cid] = n
        print(f'✓ {f} {s["title"]}: {want} مقطعاً' + (f'، وحُذف {claps} خطأ' if claps else '') + (f'، بلا مقاطع منفصلة: {loose}' if loose else ''))
    idx_file.write_text(json.dumps({'v': 1, 'clips': dict(sorted(clips.items()))}, ensure_ascii=False), 'utf8')
    total = sum(len(s['items']) for s in data['sections'])
    print(f'{len(clips)} / {total} مقطعاً جاهزة')
    sys.exit(1 if bad else 0)


if __name__ == '__main__': main()
