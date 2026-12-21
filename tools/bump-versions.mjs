// يرفع ?v= في web/index.html لكل ملف تغيّر عن آخر commit (مرة واحدة لكل ملف)، ويرفع CACHE في sw.js مرة واحدة.
// الاستخدام: node tools/bump-versions.mjs   — أو بـ --force لرفع كل ملف متغيّر رقماً جديداً (أثناء التجربة، لتجاوز ذاكرة المتصفح)
import { readFileSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
const git = c => execSync(`git ${c}`, { cwd: new URL('..', import.meta.url) }).toString();
const changed = new Set(git('status --porcelain -- web').split('\n').filter(Boolean).map(l => l.slice(3).trim().replace(/^web\//, '')));
const headIdx = git('show HEAD:web/index.html');
// " قبل الاسم: حتى لا يطابق times.js داخل app/prayertimes.js
const headV = f => { const m = headIdx.match(new RegExp(`"${f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\?v=(\\d+)`)); return m ? Number(m[1]) : 0; };
const p = new URL('../web/index.html', import.meta.url);
let idx = readFileSync(p, 'utf8'); const out = [];
idx = idx.replace(/(src|href)="([^"?:]+\.(?:js|css))\?v=(\d+)"/g, (all, attr, f, v) => {
  if (!changed.has(f) && ![...changed].some(c => c.endsWith('/') && f.startsWith(c))) return all;
  const force = process.argv.includes('--force');
  const want = force ? Math.max(headV(f), Number(v)) + 1 : headV(f) + 1;
  if (!force && Number(v) >= want) return all;
  out.push(`${f}: ${v} -> ${want}`); return `${attr}="${f}?v=${want}"`;
});
writeFileSync(p, idx);
const swp = new URL('../web/sw.js', import.meta.url);
let sw = readFileSync(swp, 'utf8');
const headC = Number((git('show HEAD:web/sw.js').match(/rafiq-v(\d+)/) || [])[1]);
sw = sw.replace(/rafiq-v(\d+)/, (a, n) => (Number(n) > headC ? a : (out.push(`CACHE: ${n} -> ${headC + 1}`), `rafiq-v${headC + 1}`)));
writeFileSync(swp, sw);
console.log(out.join('\n') || 'nothing to bump');
