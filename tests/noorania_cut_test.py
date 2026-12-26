"""
رفيق — فحص مقطّع تسجيل القارئ بأصوات مولّدة (ffmpeg و numpy، بلا شبكة)

    python tests/noorania_cut_test.py
"""
import json, os, pathlib, subprocess, sys, tempfile, wave
import numpy as np
sys.stdout.reconfigure(encoding='utf-8')
ROOT = pathlib.Path(__file__).resolve().parents[1]; R = 22050; rng = np.random.default_rng(3); results = []
def check(n, ok, d=''): results.append(bool(ok)); print(f"{'✓' if ok else '✗'} {n}{' — ' + str(d) if d != '' and not ok else ''}")
def tone(sec, f=220, a=.3): t = np.arange(int(sec * R)) / R; return a * np.sin(2 * np.pi * f * t) * np.minimum(1, np.minimum(t, sec - t) / .02)
gap = lambda s: np.zeros(int(s * R)); clap = lambda: rng.normal(0, .5, int(.06 * R)) * np.exp(-np.arange(int(.06 * R)) / 300)
def save(d, name, parts):
    x = np.concatenate([gap(.8), *parts, gap(5)]); x = np.clip(x + rng.normal(0, .003, len(x)), -1, 1)   # دوشة غرفة خفيفة
    with wave.open(str(d / name), 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(R); w.writeframes((x * 32000).astype('<i2').tobytes())
def cut(src, out, *a): return subprocess.run([sys.executable, '-X', 'utf8', str(ROOT / 'tools/noorania/cut.py'), str(src), str(out), *a], capture_output=True, text=True, encoding='utf8')
dur = lambda f: float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(f)], capture_output=True, text=True).stdout)
SYL = json.loads(subprocess.run(['node', '-e', "const fs=require('fs'),vm=require('vm'),c=vm.createContext({});vm.runInContext(fs.readFileSync('web/core/noorania.js','utf8'),c);const N=vm.runInContext('Noorania',c),d=JSON.parse(fs.readFileSync('web/data/noorania.json'));console.log(JSON.stringify(d.sections.find(s=>s.file==='10').items.map(i=>N.syllables(i[0]).length)))"], capture_output=True, encoding='utf8', cwd=ROOT).stdout)
with tempfile.TemporaryDirectory() as t:
    src, out = pathlib.Path(t) / 'in', pathlib.Path(t) / 'out'; src.mkdir()
    p = []
    for i in range(8):   # 03: ثماني كلمات، وخطأ عند الثالثة أُعيد بعد تصفيقة
        if i == 2: p += [tone(.9), gap(1.6), clap(), gap(1.6)]
        p += [tone(.35 + .05 * i, 180 + 20 * i, .15 + .03 * i), gap(2)]
    save(src, '03.wav', p)
    p = []
    for n in SYL: p += [x for _ in range(n) for x in (tone(.28), gap(.35))][:-1] + [gap(.6), tone(.7), gap(2)]
    save(src, '10.wav', p)
    r = cut(src, out); idx = json.loads((out / 'index.json').read_text('utf8'))['clips']
    check('ثمانية مقاطع، والخطأ محذوف', len([k for k in idx if k.startswith('03-')]) == 8 and 'حُذف 1 خطأ' in r.stdout and dur(out / '03-003.mp3') < .75, r.stdout + r.stderr[-300:])
    check('كلمات الدرس: مقاطعها ثم الكلمة متصلة', [idx.get(f'10-{i + 1:03d}') for i in range(12)] == SYL and (out / f'10-001-s{SYL[0]}.mp3').exists() and .7 < dur(out / '10-001.mp3') < 1.1, r.stdout)
    save(src, '02.wav', [x for _ in range(13) for x in (tone(.5), gap(2))]); r = cut(src, out, '--only=02')
    check('عدد ناقص: لا يُكتب القسم، ويُذكر الخلل', r.returncode == 1 and 'وجدنا 13 والمطلوب 14' in r.stdout and not list(out.glob('02-*')), r.stdout)
    check('والمقطّع سابقاً يبقى في الفهرس', len(json.loads((out / 'index.json').read_text('utf8'))['clips']) == 20)
print(f'\n{sum(results)}/{len(results)} نجح'); sys.exit(0 if all(results) else 1)
