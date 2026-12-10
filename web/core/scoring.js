'use strict';
/*
 * طبقة النواة (core) — قواعد الحساب والمقاييس
 * دوال خالصة تأخذ كل ما تحتاجه في «سياق» ctx بدل قراءة الحالة العامة S:
 *   ctx = {
 *     settings,            // إعدادات الحساب: gender, ramadanAuto, quranTarget, targets
 *     startDate, today,    // مفاتيح أيام YYYY-MM-DD
 *     getDay(k),           // يعيد { v: {...}, excuse?, travel? }
 *     hijriMonth(k),       // رقم الشهر الهجري (9 = رمضان)
 *     hijri(k),            // { y, m, d } — لبنود العشر الأواخر (l10)
 *     catalog: { DAILY, BY_ID, SECTIONS, PRAYERS },
 *   }
 * تعتمد على core/dates.js (dateOf). لا DOM ولا تخزين.
 */
const Scoring = (() => {
  const isFemale = ctx => ctx.settings.gender === 'female';
  const isTargeted = (ctx, it) => it.good || ctx.settings.targets[it.id] !== false;
  const isRamadan = (ctx, k) => !!ctx.settings.ramadanAuto && ctx.hijriMonth(k) === 9;
  // أيام العذر لا تُطبَّق إلا على حسابات الإناث
  const hasExcuse = (ctx, day) => isFemale(ctx) && !!day.excuse;
  const applicable = (ctx, it, day) => !(hasExcuse(ctx, day) && it.ex) && !(day.travel && it.tr);
  // بنود العشر الأواخر (l10) تظهر من اليوم العشرين — انظر Seasons.LAST10_FROM
  const visibleOn = (ctx, it, k) => (!it.ram || isRamadan(ctx, k)) && (!it.l10 || ctx.hijri(k).d >= 20) && isTargeted(ctx, it);
  // هل يدخل البند في نسبة هذا اليوم؟
  const counts = (ctx, it, k, day) => !it.good && visibleOn(ctx, it, k) && applicable(ctx, it, day);
  const inRange = (ctx, k) => k >= ctx.startDate && k <= ctx.today;
  // أيام الفترة المسجَّلة فعلاً في الحساب (بعد تاريخ البداية وحتى اليوم)
  const activeKeys = (ctx, keys) => keys.filter(k => inRange(ctx, k));

  function isDone(ctx, it, v) {
    if (!v) return false;
    switch (it.type) {
      case 'count': return v >= (it.full || it.min);   // full: عدد الإكمال إن زاد عن أقل ما يُسجَّل
      case 'pages': return v >= Math.max(1, ctx.settings.quranTarget);
      case 'counter': return !!v.d;
      case 'times': return v > 0;
      default: return true;
    }
  }

  function dayProgress(ctx, k) {
    const day = ctx.getDay(k);
    let done = 0, total = 0;
    for (const it of ctx.catalog.DAILY) {
      if (!counts(ctx, it, k, day)) continue;
      total++;
      if (isDone(ctx, it, day.v[it.id])) done++;
    }
    return { done, total };
  }

  /* ---------- المقاييس — كلها تأخذ قائمة أيام ---------- */
  function itemRate(ctx, it, keys) {
    let d = 0, t = 0;
    for (const k of keys) {
      if (!inRange(ctx, k)) continue;
      const day = ctx.getDay(k);
      if (!counts(ctx, it, k, day)) continue;
      t++;
      if (isDone(ctx, it, day.v[it.id])) d++;
    }
    return t ? d / t : null;
  }

  function overallRate(ctx, keys) {
    let d = 0, t = 0;
    for (const k of keys) {
      if (!inRange(ctx, k)) continue;
      const p = dayProgress(ctx, k);
      d += p.done; t += p.total;
    }
    return t ? d / t : null;
  }

  function prayerStats(ctx, keys) {
    const { PRAYERS, BY_ID } = ctx.catalog;
    let app = 0, performed = 0, mosque = 0, qada = 0;
    const per = Object.fromEntries(PRAYERS.map(pid => [pid, { d: 0, t: 0 }]));
    for (const k of keys) {
      if (!inRange(ctx, k)) continue;
      const day = ctx.getDay(k);
      for (const pid of PRAYERS) {
        if (!counts(ctx, BY_ID[pid], k, day)) continue;
        app++; per[pid].t++;
        const v = day.v[pid];
        if (!v) continue;
        performed++; per[pid].d++;
        if (v === 'first' || v === 'jamaa') mosque++;
        if (v === 'qada') qada++;
      }
    }
    return {
      commit: app ? performed / app : null,
      mosque: performed ? mosque / performed : null,
      qada, performed, app,
      per: Object.fromEntries(PRAYERS.map(pid => [pid, per[pid].t ? per[pid].d / per[pid].t : null])),
    };
  }

  function sumTimes(ctx, id, keys) {
    let n = 0;
    for (const k of keys) {
      if (!inRange(ctx, k)) continue;
      const v = ctx.getDay(k).v[id];
      if (typeof v === 'number') n += v;
      else if (v) n += 1;
    }
    return n;
  }

  function quranStats(ctx, keys) {
    const it = ctx.catalog.BY_ID.quran;
    let pages = 0, days = 0;
    for (const k of keys) {
      if (!inRange(ctx, k)) continue;
      const day = ctx.getDay(k);
      pages += day.v.quran || 0;
      if (counts(ctx, it, k, day)) days++;
    }
    const goal = days * Math.max(1, ctx.settings.quranTarget);
    return { pages, goal, rate: goal ? Math.min(1, pages / goal) : null };
  }

  // أيام فيها أي تسجيل
  const loggedDays = (ctx, keys) => activeKeys(ctx, keys).filter(k => Object.keys(ctx.getDay(k).v || {}).length).length;

  // التزام كل قسم من أقسام اليوم (الفجر، الضحى، ...)
  function sectionRates(ctx, keys) {
    return ctx.catalog.SECTIONS.filter(s => !s.good).map(sec => {
      let d = 0, t = 0;
      for (const k of keys) {
        if (!inRange(ctx, k)) continue;
        const day = ctx.getDay(k);
        for (const it of sec.items) {
          if (!counts(ctx, it, k, day)) continue;
          t++;
          if (isDone(ctx, it, day.v[it.id])) d++;
        }
      }
      return { sec, rate: t ? d / t : null };
    }).filter(x => x.rate !== null);
  }

  // متوسط الالتزام حسب يوم الأسبوع (للشهر): أفضل يوم وأضعفه
  function weekdayRates(ctx, keys) {
    const acc = Array.from({ length: 7 }, () => ({ d: 0, t: 0 }));
    for (const k of activeKeys(ctx, keys)) {
      const p = dayProgress(ctx, k);
      const w = dateOf(k).getDay();
      acc[w].d += p.done; acc[w].t += p.total;
    }
    return acc.map((a, w) => ({ w, rate: a.t ? a.d / a.t : null })).filter(x => x.rate !== null);
  }

  return {
    isFemale, isTargeted, isRamadan, hasExcuse, applicable, visibleOn, counts, inRange, activeKeys,
    isDone, dayProgress, itemRate, overallRate, prayerStats, sumTimes, quranStats, loggedDays,
    sectionRates, weekdayRates,
  };
})();

if (typeof module !== 'undefined') module.exports = Scoring;
