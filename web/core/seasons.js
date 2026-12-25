'use strict';
/*
 * طبقة النواة (core) — المواسم: رجب، شعبان، رمضان
 * دوال خالصة. السياق ctx = {
 *   hijri(k) → { y, m, d }   // أم القرى مع ضبط المستخدم لأول رمضان (core/hilal.js)
 *   getDay(k), settings, startDate
 * }
 * تعتمد على core/dates.js (addDays).
 */
const Seasons = (() => {
  const MUSHAF_PAGES = 604;
  const LAST10_FROM = 20;   // ليلة الحادي والعشرين تبدأ بغروب شمس اليوم العشرين، والتسجيل باليوم
  const FITR_FROM = 28;     // «كانوا يعطون قبل الفطر بيوم أو يومين»: نذكّر من ٢٨ رمضان حتى صباح العيد

  // عدد أيام الشهر الهجري الذي يقع فيه اليوم k
  function monthLength(ctx, k) {
    const h = ctx.hijri(k);
    let last = k;
    for (let i = 0; i < 31; i++) {
      const n = addDays(last, 1);
      if (ctx.hijri(n).m !== h.m) break;
      last = n;
    }
    return ctx.hijri(last).d;
  }

  // أول يوم من الشهر الهجري الذي يقع فيه k
  const monthStart = (ctx, k) => addDays(k, 1 - ctx.hijri(k).d);

  // كم يوماً حتى أول رمضان القادم (null إن كان أبعد من max: شهرين إن لم يُذكر)
  function daysToRamadan(ctx, k, max = 62) {
    for (let i = 1; i <= max; i++) {
      const h = ctx.hijri(addDays(k, i));
      if (h.m === 9 && h.d === 1) return i;
    }
    return null;
  }

  function info(ctx, k) {
    const h = ctx.hijri(k);
    const ramadan = h.m === 9 && !!ctx.settings.ramadanAuto;
    return {
      ...h,
      rajab: h.m === 7,
      shaban: h.m === 8,
      ramadan,
      last10: ramadan && h.d >= LAST10_FROM,
      fitr: !!ctx.settings.ramadanAuto && ((h.m === 9 && h.d >= FITR_FROM) || (h.m === 10 && h.d === 1)),
      // سنة رمضان المقصودة بزكاة الفطر (في ١ شوال: رمضان الذي انتهى للتو — السنة نفسها)
      fitrYear: h.y,
    };
  }

  const khatmaGoal = settings => ([2, 3].includes(settings.ramKhatma) ? settings.ramKhatma : 1);

  // خطة ختم القرآن في رمضان: من أول الشهر حتى اليوم k (شاملاً)
  function khatma(ctx, k) {
    const h = ctx.hijri(k);
    if (h.m !== 9) return null;
    const len = monthLength(ctx, k);
    let read = 0;
    for (let d = monthStart(ctx, k); d <= k; d = addDays(d, 1)) read += Number(ctx.getDay(d).v.quran) || 0;
    const goal = khatmaGoal(ctx.settings), total = goal * MUSHAF_PAGES;   // عدد الختمات التي نواها
    const left = Math.max(0, total - read);
    const daysLeft = len - h.d;   // الأيام بعد اليوم
    const todayRead = Number(ctx.getDay(k).v.quran) || 0;
    // الوِرد المقترح لليوم: ما بقي (مع ما قُرئ اليوم) موزّعاً على اليوم وما بعده
    const perDay = Math.ceil((left + todayRead) / (daysLeft + 1));
    return { read, left, len, day: h.d, daysLeft, perDay, done: left === 0, total, goal };
  }

  /* ---------- قضاء رمضان ----------
   * settings.qada = { n, since, y }: العدد المحفوظ n يوم since، عن رمضان السنة y.
   * الباقي = n − أيام القضاء المسجّلة من since (شاملاً) حتى اليوم.
   * المستخدم يكتب «الباقي الآن»؛ فإن كان قد سجّل قضاء اليوم نفسه نحفظ العدد زائداً واحداً حتى لا يُخصم مرتين.
   */
  function qadaLeft(ctx, k) {
    const q = ctx.settings.qada;
    if (!q || !(q.n > 0) || !q.since) return 0;
    let n = q.n;
    for (let d = q.since; d <= k; d = addDays(d, 1)) if (ctx.getDay(d).v.fast_qada) n--;
    return Math.max(0, n);
  }
  // رمضان الذي يُقضى: آخر رمضان انتهى قبل اليوم k
  const lastRamadanYear = (ctx, k) => { const h = ctx.hijri(k); return h.m > 9 ? h.y : h.y - 1; };
  function setQada(ctx, left, today, y) {
    left = Math.min(30, Math.max(0, Math.round(left)));
    const yr = y || lastRamadanYear(ctx, today);
    return { n: left + (ctx.getDay(today).v.fast_qada ? 1 : 0), since: today, y: yr };
  }
  // هل كتب المستخدم العدد لرمضان هذه السنة؟ (حتى لو صار الباقي صفراً)
  const qadaFor = (ctx, y) => !!(ctx.settings.qada && ctx.settings.qada.y === y);

  // أيام العذر أو السفر في آخر رمضان قبل k، ولم يُسجَّل صومها — اقتراح لعدد أيام القضاء
  function lastRamadanMissed(ctx, k) {
    const female = ctx.settings.gender === 'female';
    let d = k, seen = false, missed = 0, total = 0, y = null;
    // نتجاوز رمضان الحالي إن كنا فيه
    while (ctx.hijri(d).m === 9) d = addDays(d, -1);
    for (let i = 0; i < 400 && d >= ctx.startDate; i++, d = addDays(d, -1)) {
      const h = ctx.hijri(d);
      if (h.m === 9) {
        seen = true; y = h.y; total++;
        const day = ctx.getDay(d);
        const excused = female && (typeof Scoring !== 'undefined' ? Scoring.excuseInfo(ctx, d).on : !!day.excuse);
        if ((excused || day.travel) && !day.v.fast_ramadan) missed++;
      } else if (seen) break;
    }
    return seen ? { y, missed, total } : null;
  }

  /* ---------- شاشة رمضان: الشهر والحصاد والعدّاد ---------- */
  // أيام رمضان الذي يقع فيه k، وما سُجّل فيها حتى today:
  // state: fast صام | ex عذر أو سفر بلا صيام | none لم يُسجَّل | now اليوم | up قادم
  // nights10: ليالٍ من العشر سُجّل فيها قيام أو تراويح (ليلة ٢١ مساء اليوم العشرين)
  function month(ctx, k, today) {
    const from = monthStart(ctx, k), len = monthLength(ctx, k), female = ctx.settings.gender === 'female';
    const r = { y: ctx.hijri(k).y, from, len, days: [], fasted: 0, nights: 0, pages: 0, missed: 0, nights10: 0, logged: 0 };
    for (let i = 0; i < len; i++) {
      const d = addDays(from, i), day = ctx.getDay(d), v = day.v;
      const out = day.travel || (female && Scoring.excuseInfo(ctx, d).on);
      const state = d > today ? 'up' : v.fast_ramadan ? 'fast' : out ? 'ex' : d === today ? 'now' : 'none';
      r.days.push({ k: d, d: i + 1, state });
      if (d > today) continue;
      if (state === 'fast') r.fasted++; else if (state === 'ex') r.missed++;
      if (v.taraweeh) r.nights++;
      if (i + 1 >= LAST10_FROM && i + 1 < len && (v.taraweeh || v.qiyam)) r.nights10++;
      r.pages += Number(v.quran) || 0;
      if (Object.keys(v).length) r.logged++;
    }
    return r;
  }
  // كل رمضان انتهى قبل today وفيه تسجيل، الأحدث أولاً
  function past(ctx, today) {
    const out = [];
    for (let d = today; d >= ctx.startDate;) {
      const h = ctx.hijri(d), start = addDays(d, -(Math.max(1, h.d) - 1));
      if (h.m === 9 && ctx.hijri(today).y + (ctx.hijri(today).m > 9 ? 1 : 0) > h.y) { const m = month(ctx, d, today); if (m.logged) out.push(m); }
      d = addDays(start, -1);
    }
    return out;
  }
  /* العدّاد الآن: { to: 'fajr'|'maghrib'|'eid', from, at, night, day }
   * night: رقم الليلة (بعد المغرب، أو قبل الفجر) — day: اليوم الذي تُسجَّل فيه صلاة الليل:
   * التراويح تُسجَّل في يومها، فبعد منتصف الليل وقبل الفجر هي لليوم السابق */
  function clock(ctx, k, now, pt, next) {
    const h = ctx.hijri(k);
    if (!pt || h.m !== 9) return null;
    if (now < pt.fajr) return { to: 'fajr', from: new Date(pt.maghrib - 864e5), at: pt.fajr, night: h.d, day: addDays(k, -1) };
    if (now < pt.maghrib) return { to: 'maghrib', from: pt.fajr, at: pt.maghrib, night: 0, day: k };
    if (h.d >= monthLength(ctx, k)) return { to: 'eid', from: null, at: null, night: 0, day: k };
    return { to: 'fajr', from: pt.maghrib, at: next ? next.fajr : null, night: h.d + 1, day: k };
  }

  // أيام صيام التطوع في شعبان الحالي حتى k
  function shabanFasts(ctx, k) {
    if (ctx.hijri(k).m !== 8) return 0;
    let n = 0;
    for (let d = monthStart(ctx, k); d <= k; d = addDays(d, 1)) if (ctx.getDay(d).v.fast_vol) n++;
    return n;
  }

  return { MUSHAF_PAGES, LAST10_FROM, FITR_FROM, monthLength, monthStart, daysToRamadan, info, khatma, khatmaGoal, month, past, clock, qadaLeft, lastRamadanYear, setQada, qadaFor, lastRamadanMissed, shabanFasts };
})();

if (typeof module !== 'undefined') module.exports = Seasons;
