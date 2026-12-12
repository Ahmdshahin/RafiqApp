'use strict';
/*
 * رفيق — التسجيل من الأدوات في جدول اليوم (حالة استخدام فوق المخزن infra/store.js).
 * المسبحة والأذكار والمصحف والتنبيهات تسجّل من هنا فقط، ولا تلمس S.days مباشرة.
 * يعتمد على: core/catalog.js (BY_ID)، infra/store.js (getDay, setVal)، core/dates.js،
 *            وعند الاستدعاء فقط: app.js (visibleOn).
 */
/* ---------- التسجيل التلقائي من الأدوات (المسبحة، الأذكار، المصحف) ----------
 * العدد التلقائي يُضاف إلى ما في جدول اليوم ولا يستبدله، وما يكتبه المستخدم يدوياً يصبح عدد اليوم.
 * مصدر كل تسجيل (المسبحة، المصحف، يدوي، ووقت الأذكار) يُحفظ على هذا الجهاز لعرضه تحت البند فقط.
 */
const autoLogOn = () => S.settings.autoLog !== false;
const SRC_KEY = 'rafiq.autoSrc';
function srcAll() { try { return JSON.parse(localStorage.getItem(SRC_KEY)) || {}; } catch (e) { return {}; } }
function srcOf(k, id) { const o = srcAll(); return (o[k] && o[k][id]) || null; }
function noteSrc(k, id, from, at) {
  const o = srcAll();
  for (const d of Object.keys(o)) if (d < addDays(todayKey(), -7)) delete o[d];   // أسبوع يكفي
  const day = o[k] || (o[k] = {}), cur = day[id] || { s: [] };
  if (from === null) delete day[id];
  else {
    if (from && !cur.s.includes(from)) cur.s.push(from);
    if (at) cur.t = at;
    day[id] = cur;
  }
  try { localStorage.setItem(SRC_KEY, JSON.stringify(o)); } catch (e) { /* لا شيء */ }
}
// يضيف n (قد يكون سالباً للتراجع) إلى بند عدّاد أو صفحات. يعيد true إن سُجّل.
function addCount(k, id, n, from) {
  const it = BY_ID[id], day = getDay(k);
  if (!it || !n || !visibleOn(it, k)) return false;
  const v = day.v[id];
  if (it.type === 'counter') {
    const next = Math.max(0, ((v && v.n) || 0) + n);
    setVal(k, id, next ? { d: 1, n: next } : null);
  } else if (it.type === 'pages') {
    setVal(k, id, Math.max(0, Math.min(604, (Number(v) || 0) + n)));
  } else return false;
  if (n > 0) noteSrc(k, id, from);
  return true;
}
