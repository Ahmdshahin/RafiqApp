// يفحص أن كل اسم عام (const/let/class/function في أول السطر) معرّف في ملف واحد فقط بين سكربتات index.html.
// اسم مكرر يُسقط السكربت الثاني كاملاً في المتصفح (SyntaxError)، ولا يكشفه node --check.
import { readFileSync } from 'node:fs';
const W = new URL('../web/', import.meta.url);
const html = readFileSync(new URL('index.html', W), 'utf8');
const files = [...html.matchAll(/<script src="([^"?:]+)\?v=\d+"/g)].map(m => m[1]);
const seen = new Map(); let bad = 0;
for (const f of files) {
  const src = readFileSync(new URL(f, W), 'utf8');
  for (const m of src.matchAll(/^(?:async\s+)?(?:function\*?\s+([A-Za-z_$][\w$]*)|(?:const|let|class)\s+([A-Za-z_$][\w$]*))/gm)) {
    const n = m[1] || m[2];
    if (seen.has(n) && seen.get(n) !== f) { console.log(`duplicate: ${n} in ${seen.get(n)} and ${f}`); bad++; } else seen.set(n, f);
  }
}
console.log(bad ? `${bad} duplicate(s)` : `ok: ${files.length} scripts, ${seen.size} globals, no duplicates`);
process.exit(bad ? 1 : 0);
