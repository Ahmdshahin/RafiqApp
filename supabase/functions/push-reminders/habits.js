// مولَّد من web/core/dates.js و web/core/habits.js بـ tools/sync-shared.mjs — لا تعدّله هنا؛ عدّل المصدر ثم شغّل الأداة.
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
 * رفيق — «عاداتي»: منطق التكرار والسجل والتذكير ونصوصه (دوال خالصة، بلا DOM ولا تخزين ولا Date.now).
 * - العادة: { id, u, name, f, d, n, r, hide, from, off }
 *     f: 'day' كل يوم | 'days' أيام محددة (d: 0 الأحد … 6 السبت) | 'week' n مرات في الأسبوع | 'month' n مرات في الشهر الميلادي
 *     r: '' بلا تذكير | اسم صلاة (بعدها) | 'end' (قرب نهاية الشهر) — hide: لا يظهر الاسم في التنبيه
 *     from: يوم إضافتها — off: فترات الإيقاف المؤقت [[من، إلى (غير داخل) أو null]] — u: وقت آخر تعديل
 *     المحذوفة: { id, u, del: true } حتى لا تعود من جهاز آخر
 * - التسجيل في سجل اليوم نفسه days[k].v['h:<id>'] = 1، فتتزامن معه؛ وليست من بنود catalog.js فلا تدخل في النسبة.
 * - المتأخر لا ينتقل لفترة أخرى. الأسبوع من السبت إلى الجمعة.
 * يعتمد على core/dates.js (ونسخة الخادم المولَّدة تضمّه معها: tools/sync-shared.mjs). تُختبر في tests/unit/habits.test.js.
 */
const Habits = (() => {
  const MAX = 10, NAME_LEN = 60, MAX_N = { week: 6, month: 15 };
  const SLOTS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
  const SLOT_LABEL = { fajr: 'الفجر', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء' };
  const WD = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const WD_ORDER = [6, 0, 1, 2, 3, 4, 5];   // عرض الأسبوع من السبت
  const END_BEFORE = 5;                     // تذكير الشهر قبل نهايته بخمسة أيام
  const GONE_MAX = 30;                      // ما نتذكّره من المحذوف
  const HISTORY = { day: 28, days: 12, week: 12, month: 12 };
  const DONE_ACTIONS = [{ action: 'done', title: 'تمّت ✓' }, { action: 'open', title: 'فتح' }];

  const num = arNum;
  const times = n => (n === 1 ? 'مرة' : n === 2 ? 'مرتان' : `${num(n)} ${n <= 10 ? 'مرات' : 'مرة'}`);
  const key = id => 'h:' + id;
  const isDay = k => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k);

  // البيانات قد تأتي من جهاز آخر أو نسخة أخرى: نأخذ ما نفهمه فقط، وبترتيب حقول ثابت (للمقارنة)
  function cleanOne(h) {
    if (!h || typeof h !== 'object' || !/^[a-z0-9]{4,24}$/.test(h.id)) return null;
    const u = Number(h.u) || 0;
    if (h.del) return { id: h.id, u, del: true };
    const name = String(h.name || '').trim().replace(/\s+/g, ' ').slice(0, NAME_LEN);
    let f = ['day', 'days', 'week', 'month'].includes(h.f) ? h.f : 'day';
    const d = WD_ORDER.filter(x => Array.isArray(h.d) && h.d.includes(x));
    if (f === 'days' && !d.length) f = 'day';
    if (!name || !isDay(h.from)) return null;
    const n = MAX_N[f] ? Math.min(MAX_N[f], Math.max(1, Math.round(Number(h.n)) || 1)) : 1;
    const r = f === 'month' ? (h.r === 'end' ? 'end' : '') : SLOTS.includes(h.r) ? h.r : '';
    const off = (Array.isArray(h.off) ? h.off : []).filter(p => Array.isArray(p) && isDay(p[0]) && (p[1] === null || isDay(p[1]))).map(p => [p[0], p[1]]);
    return { id: h.id, u, name, f, d: f === 'days' ? d : [], n, r, hide: !!h.hide, from: h.from, off };
  }
  const clean = doc => ({ list: ((doc && Array.isArray(doc.list) && doc.list) || []).map(cleanOne).filter(Boolean) });
  // دمج نسختين: لكل عادة الأحدث يفوز (فلا تضيع عادة أُضيفت على جهاز قبل أن يصله ما على الحساب)
  function merge(a, b) {
    const by = new Map();
    for (const h of [...clean(a).list, ...clean(b).list]) {
      const cur = by.get(h.id);
      if (!cur || h.u > cur.u) by.set(h.id, h);
    }
    const all = [...by.values()].sort((x, y) => (x.id < y.id ? -1 : 1));   // المعرّف يبدأ بوقت الإضافة
    const gone = all.filter(h => h.del).sort((x, y) => y.u - x.u).slice(0, GONE_MAX);
    return { list: all.filter(h => !h.del || gone.includes(h)) };
  }

  const live = doc => doc.list.filter(h => !h.del);
  const pausedOn = (h, k) => h.off.some(([a, b]) => k >= a && (b === null || k < b));
  const paused = h => h.off.some(p => p[1] === null);
  function pause(h, k) { return paused(h) ? h : { ...h, off: [...h.off, [k, null]] }; }
  function resume(h, k) {
    return { ...h, off: h.off.map(([a, b]) => [a, b === null ? k : b]).filter(([a, b]) => a < b) };
  }

  const logged = (h, days, k) => !!(days[k] && days[k].v && days[k].v[key(h.id)]);
  const periodic = h => h.f === 'week' || h.f === 'month';
  const activeOn = (h, k) => k >= h.from && !pausedOn(h, k);
  const scheduledOn = (h, k) => activeOn(h, k) && (h.f === 'day' || (h.f === 'days' && h.d.includes(dateOf(k).getDay())));
  const inPeriod = (h, days, k) => periodKeys(h.f, periodStart(h.f, k)).filter(x => logged(h, days, x));

  // عادات يوم: المطلوب فيه أولاً، ثم ما يمكن في أي يوم. وما سُجّل فيه يبقى ظاهراً
  function forDay(doc, days, k) {
    const hs = live(doc);
    return [...hs.filter(h => !periodic(h) && (scheduledOn(h, k) || logged(h, days, k))),
      ...hs.filter(h => periodic(h) && (activeOn(h, k) || logged(h, days, k)))];
  }
  // حال عادة في يوم: { logged: اليوم، have/need: في الفترة، last: آخر يوم سُجّلت فيه في الفترة، full }
  function state(h, days, k) {
    const on = logged(h, days, k);
    if (!periodic(h)) return { logged: on, have: on ? 1 : 0, need: 1, last: on ? k : null, full: on };
    const ks = inPeriod(h, days, k);
    return { logged: on, have: ks.length, need: h.n, last: ks[ks.length - 1] || null, full: ks.length >= h.n };
  }

  function freqText(h) {
    if (h.f === 'day') return 'كل يوم';
    if (h.f === 'days') return h.d.length === 7 ? 'كل يوم' : `كل ${h.d.map(x => WD[x]).join(' و')}`;
    return `${times(h.n)} في ${h.f === 'week' ? 'الأسبوع' : 'الشهر'}`;
  }
  function remindText(h) {
    if (!h.r) return 'بلا تذكير';
    if (h.f === 'month') return 'قبل نهاية الشهر بخمسة أيام، إن بقي منها شيء';
    const after = `بعد ${SLOT_LABEL[h.r]}`;
    if (h.f !== 'week') return `${after}، إن لم تُسجّل`;
    return h.n === 1 ? `الجمعة ${after}، إن لم تتم` : `${after}، في آخر أيام الأسبوع إن بقي منها شيء`;
  }

  /* ---------- السجل: مربع لكل فترة من الأقدم إلى الأحدث ----------
   * state: on تمّت | off لم تتم | now الفترة الحالية لم تنتهِ | pre قبل البداية | pause موقوفة
   * الفترة التي بدأت العادة في وسطها لا تُحسب إن لم تتم */
  function history(h, days, today) {
    const out = [];
    const cell = (s, met, isNow, e, have) => {
      const ks = []; for (let k = s; k <= e; k = addDays(k, 1)) ks.push(k);
      return { s, have, state: met ? 'on' : e < h.from || s < h.from ? 'pre' : ks.some(k => pausedOn(h, k)) ? 'pause' : isNow ? 'now' : 'off' };
    };
    if (periodic(h)) {
      let s = periodStart(h.f, today);
      for (let i = 0; i < HISTORY[h.f]; i++, s = shiftPeriod(h.f, s, -1)) {
        const have = inPeriod(h, days, s).length;
        out.unshift(cell(s, have >= h.n, i === 0, periodEnd(h.f, s), have));
      }
    } else {
      for (let k = today, i = 0; out.length < HISTORY[h.f] && i < 100; i++, k = addDays(k, -1)) {
        if (h.f === 'days' && !h.d.includes(dateOf(k).getDay()) && !logged(h, days, k)) continue;
        const on = logged(h, days, k);
        out.unshift(cell(k, on, k === today, k, on ? 1 : 0));
      }
    }
    const done = out.filter(c => c.state === 'on').length;
    return { cells: out, done, of: done + out.filter(c => c.state === 'off').length };
  }

  /* ---------- التذكير ----------
   * slots: صلوات اليوم التي قد يأتي بعدها تذكير (بلا قراءة السجل، فالخادم لا يسأل القاعدة بلا حاجة)
   * notice: التذكير نفسه أو null — تنبيه واحد للصلاة مهما كثرت عاداتها، ولا شيء إن سُجّلت */
  const daysLeft = (kind, k) => Math.round((Date.parse(periodEnd(kind, periodStart(kind, k))) - Date.parse(k)) / 864e5);   // بعد اليوم
  function slotOn(h, k) {
    if (!h.r || !activeOn(h, k)) return null;
    if (h.f === 'month') return daysLeft('month', k) === END_BEFORE ? 'asr' : null;
    if (h.f === 'week') return daysLeft('week', k) < h.n ? h.r : null;   // لم يبقَ إلا ما يكفي بالكاد
    return scheduledOn(h, k) ? h.r : null;
  }
  const slots = (doc, k) => SLOTS.filter(s => live(doc).some(h => slotOn(h, k) === s));
  function wants(h, days, k) {
    const st = state(h, days, k);
    if (st.logged || st.full) return false;
    return h.f !== 'week' || h.n - st.have > daysLeft('week', k);
  }
  function lineOf(h, days, k) {
    const left = h.n - state(h, days, k).have;
    if (h.f === 'month') return `باقٍ ${times(left)} من ${num(h.n)} هذا الشهر، وينتهي بعد ٥ أيام.`;
    if (h.f === 'week') return h.n === 1 ? 'آخر يوم في أسبوعك، ولم تسجّلها بعد.' : `باقٍ ${times(left)} من ${num(h.n)} قبل نهاية أسبوعك.`;
    return 'لم تسجّلها اليوم بعد.';
  }
  function notice(doc, days, k, slot) {
    const hs = live(doc).filter(h => slotOn(h, k) === slot && wants(h, days, k));
    if (!hs.length) return null;
    const base = { id: `habits-${slot}`, tag: `habits-${slot}` };
    if (hs.length === 1) {
      return { ...base, card: `habit:${hs[0].id}`, title: hs[0].hide ? 'عادة من عاداتك' : hs[0].name, body: lineOf(hs[0], days, k), actions: DONE_ACTIONS };
    }
    const names = hs.filter(h => !h.hide).map(h => h.name);
    return { ...base, card: 'habits', title: `عاداتك بعد ${SLOT_LABEL[slot]}`,
      body: names.length === hs.length ? `${names.join('، ')}.` : `${num(hs.length)} من عاداتك لم تُسجَّل بعد.`, actions: [] };
  }

  return { MAX, NAME_LEN, MAX_N, SLOTS, SLOT_LABEL, WD, WD_ORDER, num, times, key, clean, merge, live, periodic, paused, pause, resume,
    logged, forDay, state, freqText, remindText, history, slots, notice };
})();
export default Habits;
