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
