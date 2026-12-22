// مولَّد من web/core/dates.js و web/core/hilal.js بـ tools/sync-shared.mjs — لا تعدّله هنا؛ عدّل المصدر ثم شغّل الأداة.
'use strict';
/*
 * طبقة النواة (core) — التواريخ والفترات
 * دوال خالصة: لا DOM ولا تخزين ولا حالة عامة. مفتاح اليوم نص محلي YYYY-MM-DD،
 * والأسبوع من السبت إلى الجمعة. الفترة تُمثَّل بتاريخ بدايتها.
 * تُحمَّل قبل app.js كسكربت عادي، وتُختبر في Node (tests/unit).
 */
const pad = n => String(n).padStart(2, '0');
const keyOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dateOf = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const arNum = n => Number(n).toLocaleString('ar-EG');   // رقم بالأرقام العربية، للنصوص المشتركة مع الخادم
const addDays = (k, n) => { const d = dateOf(k); d.setDate(d.getDate() + n); return keyOf(d); };
const todayKey = () => keyOf(new Date());
const weekStart = k => addDays(k, -((dateOf(k).getDay() + 1) % 7));
const weekDays = ws => Array.from({ length: 7 }, (_, i) => addDays(ws, i));

/* ---------- الفترات: يوم / أسبوع / شهر (ميلادي) ---------- */
function periodStart(kind, k) {
  if (kind === 'week') return weekStart(k);
  if (kind === 'month') return k.slice(0, 8) + '01';
  return k;
}
function periodEnd(kind, s) {
  if (kind === 'week') return addDays(s, 6);
  if (kind === 'month') { const d = dateOf(s); return keyOf(new Date(d.getFullYear(), d.getMonth() + 1, 0)); }
  return s;
}
function shiftPeriod(kind, s, n) {
  if (kind === 'week') return addDays(s, 7 * n);
  if (kind === 'month') { const d = dateOf(s); return keyOf(new Date(d.getFullYear(), d.getMonth() + n, 1)); }
  return addDays(s, n);
}
function periodKeys(kind, s) {
  const out = [], e = periodEnd(kind, s);
  for (let k = s; k <= e; k = addDays(k, 1)) out.push(k);
  return out;
}

if (typeof module !== 'undefined') {
  module.exports = { arNum, pad, keyOf, dateOf, addDays, todayKey, weekStart, weekDays, periodStart, periodEnd, shiftPeriod, periodKeys };
}

'use strict';
/*
 * رفيق — ضبط أول رمضان وآخره حسب بلد المستخدم (دوال خالصة).
 * الأصل تقويم أم القرى، وقد تختلف الرؤية يوماً: S.settings.hilal = { السنة: { s, n } }
 *   s: أول رمضان قبل التقويم بيوم (-1) أو مثله (0) أو بعده بيوم (1) — n: طوله ٢٩ أو ٣٠، أو null (حسب التقويم)
 * لا يخرج الشهر عن ٢٩ أو ٣٠ يوماً أبداً. وتبقى السنوات الماضية محفوظة (منها حصاد كل رمضان).
 * base(k) → { y, m, d } بأم القرى. يعتمد على core/dates.js. نسخة الخادم مولَّدة: tools/sync-shared.mjs.
 */
const Hilal = (() => {
  const memo = new Map();
  const gap = (a, b) => Math.round((dateOf(b) - dateOf(a)) / 864e5);
  function entry(map, y) {
    const e = map && typeof map === 'object' ? map[y] : null;
    if (!e || typeof e !== 'object') return null;
    const s = e.s === 1 || e.s === -1 ? e.s : 0, n = e.n === 29 || e.n === 30 ? e.n : null;
    return s || n ? { s, n } : null;
  }
  // رمضان السنة نفسها بالتقويم: { from, len } — k في شعبان أو رمضان أو شوال
  function calendar(base, k) {
    const y = base(k).y;
    if (memo.has(y)) return memo.get(y);
    let from = k;
    while (base(from).m >= 9) from = addDays(from, -1);
    while (base(from).m !== 9) from = addDays(from, 1);
    let len = 29;
    while (base(addDays(from, len)).m === 9) len++;
    const r = { from, len };
    memo.set(y, r);
    return r;
  }
  function adjust(base, k, map) {
    const b = base(k), e = b.m >= 8 && b.m <= 10 ? entry(map, b.y) : null;
    if (!e) return b;
    const c = calendar(base, k), from = addDays(c.from, e.s), n = e.n || Math.min(30, Math.max(29, c.len - e.s));
    const i = gap(from, k);
    if (i < 0) return { y: b.y, m: 8, d: Math.min(30, b.m === 8 ? b.d : base(addDays(c.from, -1)).d + gap(c.from, k) + 1) };
    if (i < n) return { y: b.y, m: 9, d: i + 1 };
    return { y: b.y, m: 10, d: Math.min(30, i - n + 1) };
  }
  // ضبط سنة: يحذف الضبط إن رجع للتقويم
  function set(map, y, patch) {
    const next = { ...(map || {}) }, e = entry({ [y]: { ...(next[y] || {}), ...patch } }, y);
    if (e) next[y] = e; else delete next[y];
    return next;
  }
  return { entry, calendar, adjust, set };
})();
export default Hilal;
