'use strict';
/*
 * رفيق — طي أقسام «اليوم»: أي قسم مفتوح وأيها سطر واحد (دوال خالصة، بلا DOM ولا تخزين).
 * القسم: { time, total, left, fard, fardDone, extra, pastDay, manual, seen }
 *   time: 'now' وقته | 'next' أقرب قادم | 'past' فات | 'up' لم يأتِ | 'any' بلا وقت
 *   total/left: بنوده المحسوبة وما بقي منها — fard/fardDone: فيه فريضة، وسُجّلت — extra: لا يدخل في النسبة ويُطوى
 *   manual: 'open' | 'closed' اختاره المستخدم اليوم — seen: حالته منذ فُتحت الصفحة
 * الحالة: 'open' مفتوح | 'fard' الفريضة وحدها ظاهرة | 'ok' اكتمل | 'part' فات وبقي منه | 'up' لم يأتِ | 'extra' إضافي
 */
const Fold = (() => {
  const full = x => x.total > 0 && !x.left;
  const row = x => (full(x) ? 'ok' : x.extra ? 'extra' : x.time === 'up' ? 'up' : 'part');
  function mode(x) {
    if (x.manual === 'open') return 'open';
    if (x.manual === 'closed') return row(x);
    const late = x.time === 'past' && !x.pastDay;
    const m = full(x) || x.extra || (x.total && !x.pastDay && x.time === 'up') ? row(x)
      : late && x.total ? (x.fard && !x.fardDone ? 'fard' : 'part') : 'open';
    // لا شيء يُطوى والمستخدم في الصفحة: ما ظهر مفتوحاً يبقى حتى يعود إليها
    if (x.seen === 'open') return 'open';
    return x.seen === 'fard' && m !== 'open' ? 'fard' : m;
  }
  // «باقٍ: سنة الفجر، أذكار الصباح و2 غيرها»
  const rest = names => (names.length ? `باقٍ: ${names.slice(0, 2).join('، ')}${names.length > 2 ? ` و${names.length - 2} غيرها` : ''}` : '');
  const count = n => (n === 1 ? 'بند واحد' : n === 2 ? 'بندان' : `${n} بنود`);
  return { mode, rest, count };
})();
