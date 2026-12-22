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
 *     notYet(secId),       // اختياري: هل لم يدخل بعدُ وقت صلاة هذا القسم اليوم؟ (fajr…isha، duha)
 *   }
 * تعتمد على core/dates.js (dateOf). لا DOM ولا تخزين.
 */
const Scoring = (() => {
  const isFemale = ctx => ctx.settings.gender === 'female';
  const isTargeted = (ctx, it) => it.good || ctx.settings.targets[it.id] !== false;
  const isRamadan = (ctx, k) => !!ctx.settings.ramadanAuto && ctx.hijriMonth(k) === 9;
  /* أيام العذر (للإناث فقط) تستمر وحدها من يوم إلى يوم حتى تُنهى:
   *   day.excuse = true    بدأت (أو أُكّدت) في هذا اليوم
   *   day.excuseOff = true انتهت في هذا اليوم
   *   يوم بلا علامة يرث حال اليوم السابق، إلى EXCUSE_MAX يوماً متصلة، ثم يتوقف ويُسأل «هل ما زلتِ…؟» (capped)
   *   ويوم موروث سُجّلت فيه فريضة (من جهاز آخر أو إشعار) ينهي العذر — صلّت إذن
   * الحال تُحسب بمسح EXCUSE_SCAN يوماً قبل اليوم — مطابق لدالة الإشعارات في supabase/functions/push-reminders */
  // الوراثة تبدأ من EXCUSE_CARRY_FROM: قبله كانت العلامة تُوضع يوماً بيوم، فلا تمتد علامات قديمة إلى ما بعدها
  const EXCUSE_MAX = 15, EXCUSE_SCAN = 30, EXCUSE_ASK_DAYS = 7, EXCUSE_CARRY_FROM = '2026-12-10';
  const EX_PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
  function excuseInfo(ctx, k) {
    const memo = ctx.excuseMemo;
    if (memo && memo.has(k)) return memo.get(k);
    const res = { on: false, n: 0, capped: false };
    if (!isFemale(ctx)) return res;
    let on = false, n = 0, capAge = -1, mark = '';
    for (let i = EXCUSE_SCAN; i >= 0; i--) {
      const dk = addDays(k, -i), day = ctx.getDay(dk) || {};
      if (day.excuseOff) { on = false; n = 0; capAge = -1; }
      else if (day.excuse) { n = on ? n + 1 : 1; on = true; capAge = -1; mark = dk; }
      // علامة قبل بدء الوراثة لا تمتد، وفريضة مسجّلة في يوم موروث تنهي العذر
      else if (on && (mark < EXCUSE_CARRY_FROM || EX_PRAYERS.some(p => day.v && day.v[p]))) { on = false; n = 0; }
      else if (on) {
        if (n >= EXCUSE_MAX) { on = false; n = 0; capAge = 0; } else n++;
      } else if (capAge >= 0) capAge++;
    }
    res.on = on; res.n = n; res.capped = capAge >= 0 && capAge < EXCUSE_ASK_DAYS;
    if (memo) memo.set(k, res);
    return res;
  }
  // مع k تُحسب الحال الفعلية (بالوراثة)؛ بدونه علامة اليوم وحدها
  const hasExcuse = (ctx, day, k) => isFemale(ctx) && (k ? excuseInfo(ctx, k).on : !!day.excuse);
  // الورد القرآني (وسورة الكهف يوم الجمعة) يخرج في أيام العذر فقط إن اختارت ذلك من الإعدادات
  const excusedItem = (ctx, it) => !!it.ex || ((it.id === 'quran' || it.id === 'fri_kahf') && ctx.settings.excuseQuran === true);
  const excusedOut = (ctx, it, day, k) => excusedItem(ctx, it) && hasExcuse(ctx, day, k);
  const applicable = (ctx, it, day, k) => !excusedOut(ctx, it, day, k) && !(day.travel && it.tr);
  /* يوم الجمعة: للرجل غير المسافر يصير «الظهر» «الجمعة» — تتغيّر الأسماء فقط والبنود المخزّنة كما هي (dhuhr…)،
   * والسنة القبلية تصير «نافلة قبل الجمعة» خارج النسبة. يبدأ من JUMUAH_FROM حتى لا تتغيّر نسب الجمع الماضية.
   * سنن الجمعة (fri) تظهر للجميع يوم الجمعة، و«الغسل والتبكير» (jm) لمن تلزمه الجمعة فقط.
   * مطابق لدالة الإشعارات في supabase/functions/push-reminders — عدّل الاثنين معاً */
  const JUMUAH_FROM = '2026-12-11';
  const JUMUAH_OUT = ['dhuhr_pre'];
  const isFriday = k => k >= JUMUAH_FROM && dateOf(k).getDay() === 5;
  const isJumuah = (ctx, k, day) => ctx.settings.gender === 'male' && isFriday(k) && !(day || ctx.getDay(k) || {}).travel;
  // بنود العشر الأواخر (l10) تظهر من اليوم العشرين — انظر Seasons.LAST10_FROM
  const visibleOn = (ctx, it, k) => (!it.ram || isRamadan(ctx, k)) && (!it.l10 || ctx.hijri(k).d >= 20)
    && (!it.fri || isFriday(k)) && (!it.jm || isJumuah(ctx, k)) && isTargeted(ctx, it);
  // هل يدخل البند في نسبة هذا اليوم؟
  const counts = (ctx, it, k, day) => !it.good && visibleOn(ctx, it, k) && applicable(ctx, it, day, k)
    && !(JUMUAH_OUT.includes(it.id) && isJumuah(ctx, k, day));
  const inRange = (ctx, k) => k >= ctx.startDate && k <= ctx.today;
  /* المؤشرات: بند اليوم الجاري الذي لم يدخل وقت صلاته بعد (ولم يُسجَّل) ليس فائتاً، فلا يدخل في النسبة بعد.
   * قيام الليل والوتر وأذكار النوم تتبع العشاء؛ والأعمال العامة (الورد والذكر) طوال اليوم فتبقى. */
  const TIME_SEC = { night: 'isha' };
  const notYet = (ctx, it, k, day) => k === ctx.today && !!ctx.notYet && !day.v[it.id]
    && !!it.section && ctx.notYet(TIME_SEC[it.section.id] || it.section.id);
  const countsSoFar = (ctx, it, k, day) => counts(ctx, it, k, day) && !notYet(ctx, it, k, day);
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

  // soFar: للمؤشرات — بلا صلوات اليوم التي لم يدخل وقتها (شاشة «اليوم» تعرض اليوم كاملاً)
  function dayProgress(ctx, k, soFar) {
    const day = ctx.getDay(k);
    let done = 0, total = 0;
    for (const it of ctx.catalog.DAILY) {
      if (!(soFar ? countsSoFar : counts)(ctx, it, k, day)) continue;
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
      if (!countsSoFar(ctx, it, k, day)) continue;
      t++;
      if (isDone(ctx, it, day.v[it.id])) d++;
    }
    return t ? d / t : null;
  }

  function overallRate(ctx, keys) {
    let d = 0, t = 0;
    for (const k of keys) {
      if (!inRange(ctx, k)) continue;
      const p = dayProgress(ctx, k, true);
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
        if (!countsSoFar(ctx, BY_ID[pid], k, day)) continue;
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
  const loggedDays = (ctx, keys) => activeKeys(ctx, keys).filter(k => Object.keys(ctx.getDay(k).v || {}).some(id => ctx.catalog.BY_ID[id])).length;

  // التزام كل قسم من أقسام اليوم (الفجر، الضحى، ...)
  function sectionRates(ctx, keys) {
    return ctx.catalog.SECTIONS.filter(s => !s.good).map(sec => {
      let d = 0, t = 0;
      for (const k of keys) {
        if (!inRange(ctx, k)) continue;
        const day = ctx.getDay(k);
        for (const it of sec.items) {
          if (!countsSoFar(ctx, it, k, day)) continue;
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
      const p = dayProgress(ctx, k, true);
      const w = dateOf(k).getDay();
      acc[w].d += p.done; acc[w].t += p.total;
    }
    return acc.map((a, w) => ({ w, rate: a.t ? a.d / a.t : null })).filter(x => x.rate !== null);
  }

  return {
    isFemale, isTargeted, isRamadan, isFriday, isJumuah, JUMUAH_OUT, hasExcuse, excuseInfo, excusedOut, applicable, EXCUSE_MAX, visibleOn, counts, inRange, activeKeys,
    isDone, dayProgress, itemRate, overallRate, prayerStats, sumTimes, quranStats, loggedDays,
    sectionRates, weekdayRates,
  };
})();

if (typeof module !== 'undefined') module.exports = Scoring;
