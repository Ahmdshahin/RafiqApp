'use strict';
/*
 * رفيق — «ركّز على»: ماذا تحسّن وماذا تراجع، وأي خطوة صغيرة تناسب الأسبوع (دوال خالصة).
 * - trends: خلاصة المؤشرات (screens/stats.js). suggest: اقتراحات «خطة الأسبوع» (step.js) من آخر أسبوع كامل.
 * - ctx هو سياق core/scoring.js نفسه. يعتمد على core/dates.js و core/scoring.js و core/step.js. تُختبر في tests/unit/step.test.js.
 */
const Focus = (() => {
  const LOW = 0.7;            // أقل من هذا: بند يحتاج عناية
  const MIN_LOGGED = 4;       // أسبوع سُجّل فيه أقل من هذا لا نقترح منه
  const MIN_DAYS = 4;         // ولا من بند حُسب في أيام أقل
  const DROP = 2;             // تراجع بيومين فأكثر
  const ADD = 2;              // الهدف: ما كان + يومان
  const MAX = 3, MAX_FARD = 2;

  // rows: [{ it, r, prev }] ← الأكثر تحسناً وتراجعاً (٥ نقاط فأكثر)، والأقل التزاماً
  function trends(rows) {
    const withD = rows.filter(x => x.prev !== null).map(x => ({ ...x, d: Math.round((x.r - x.prev) * 100) }));
    return {
      ups: withD.filter(x => x.d >= 5).sort((a, b) => b.d - a.d).slice(0, 3),
      downs: withD.filter(x => x.d <= -5).sort((a, b) => a.d - b.d).slice(0, 3),
      low: rows.filter(x => x.r < LOW).sort((a, b) => a.r - b.r).slice(0, 3),
    };
  }

  // بند في أيام: n ما حُسب فيه، had ما تمّ، qada قضاءً، none بلا تسجيل
  function tally(ctx, it, keys) {
    const o = { n: 0, had: 0, qada: 0, none: 0 }, step = Step.of(ctx, it);
    for (const k of keys) {
      const day = ctx.getDay(k);
      if (!Scoring.inRange(ctx, k) || !Scoring.counts(ctx, it, k, day)) continue;
      const v = day.v[it.id];
      o.n++;
      if (Step.met(step, v)) o.had++; else if (v === 'qada') o.qada++; else o.none++;
    }
    return o;
  }
  /* اقتراحات من آخر أسبوع كامل بعد بداية الاستعمال، بالترتيب: فريضة لم تُسجَّل، ثم فريضة قضاء،
   * ثم سنة أو ذكر أو ورد أقل من ٧٠٪ أو تراجع (وما يفعله أحياناً قبل ما لم يفعله قط).
   * { id, why: 'none'|'qada'|'low'|'drop', bad, n, had, was, goal } */
  function suggest(ctx) {
    const ws = shiftPeriod('week', periodStart('week', ctx.today), -1), keys = periodKeys('week', ws);
    if (ws < ctx.startDate || Scoring.loggedDays(ctx, keys) < MIN_LOGGED) return [];
    const before = shiftPeriod('week', ws, -1), beforeKeys = before >= ctx.startDate ? periodKeys('week', before) : [];
    const fard = [], rest = [];
    for (const it of ctx.catalog.DAILY) {
      if (it.ram) continue;
      const t = tally(ctx, it, keys);
      if (t.n < MIN_DAYS) continue;
      const base = { id: it.id, n: t.n, had: t.had, goal: Math.min(Step.span(Step.of(ctx, it)), t.had + ADD) };
      if (it.type === 'prayer') {
        if (t.none + t.qada < 2) continue;
        fard.push({ ...base, why: t.none ? 'none' : 'qada', bad: t.none || t.qada });
        continue;
      }
      const p = beforeKeys.length ? tally(ctx, it, beforeKeys) : null, was = p && p.n === t.n ? p.had : null;
      const drop = was !== null && was - t.had >= DROP;
      if (t.had / t.n < LOW || drop) rest.push({ ...base, why: drop ? 'drop' : 'low', bad: t.n - t.had, was });
    }
    fard.sort((a, b) => (a.why === b.why ? b.bad - a.bad : a.why === 'none' ? -1 : 1));
    rest.sort((a, b) => (b.had > 0) - (a.had > 0) || (b.why === 'drop') - (a.why === 'drop') || a.had / a.n - b.had / b.n);
    return [...fard.slice(0, MAX_FARD), ...rest].slice(0, MAX);
  }
  return { LOW, trends, suggest };
})();
