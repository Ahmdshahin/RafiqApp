// مولَّد من web/infra/overpass.js بـ tools/sync-shared.mjs — لا تعدّله هنا؛ عدّل المصدر ثم شغّل الأداة.
'use strict';
/*
 * رفيق — سؤال خوادم Overpass العامة (OpenStreetMap)
 * - الخوادم كثيراً ما تكون مزدحمة: إن لم يرد الخادم خلال hedge نسأل التالي معه، ونأخذ أول رد صحيح ونلغي الباقي.
 * - جولتان: الخادم المشغول يرد سريعاً بـ502/504 فنجرّب التالي فوراً. وللخوادم كلها معاً budget، فلا يطول الانتظار مهما تعطلت.
 * - خادم يرفض لكثرة الطلبات (429) أو لم يرد حتى نفدت المهلة لا نعيد إليه في هذا الطلب، وخادم يحظرنا (403 أو خطأ في JSON)
 *   نتركه طوال فتح التطبيق (احتراماً لسياسة الاستخدام).
 * - بعض الخوادم ترد 200 ومعها خطأ (حظر في JSON، أو صفحة HTML لقاعدة بيانات معطلة): لا نعدّ الرد ناجحاً إلا إن كان JSON فيه
 *   قائمة elements وبلا خطأ. و whole: القائمة الجزئية (runtime error ومعها نتائج) مرفوضة أيضاً.
 * - دالة الخادم supabase/functions/mosque-cells تستورد نسخته المولَّدة: عدّل هنا ثم node tools/sync-shared.mjs
 */
const Overpass = (() => {
  // الخوادم العامة المدرجة في ويكي OpenStreetMap (الأساسي ثم البدائل)
  const ENDPOINTS = [
    'https://overpass-api.de/api/interpreter',
    'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
    'https://overpass.private.coffee/api/interpreter',
  ];
  const skip = new Set();   // في الذاكرة فقط: خوادم حظرتنا
  let first = 0;            // آخر خادم نجح نبدأ به في الطلب التالي

  async function ask(ep, q, signal, refused, opt) {
    const res = await fetch(ep, {
      method: 'POST', signal,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', ...opt.headers },
      body: 'data=' + encodeURIComponent(q),
    });
    if (res.status === 429) { refused.add(ep); throw new Error('http 429'); }
    if (res.status === 403) { skip.add(ep); throw new Error('http 403'); }
    if (!res.ok) throw new Error('http ' + res.status);
    let data;
    try { data = await res.json(); } catch (e) { throw new Error('not json'); }
    if (data && data.error) { skip.add(ep); throw new Error('refused: ' + data.error); }
    if (!data || !Array.isArray(data.elements)) throw new Error('no elements');
    if (/runtime error/i.test(data.remark || '') && (opt.whole || !data.elements.length)) throw new Error('remark: ' + data.remark);
    return data;
  }
  // يسأل الخوادم بالترتيب: التالي عند فشل السابق أو بعد hedge من انتظاره؛ أول رد صحيح يفوز ويُلغى الباقي
  function hedged(eps, q, refused, deadline, opt) {
    return new Promise((resolve, reject) => {
      const ctls = [];
      let next = 0, left = eps.length, done = false, hedge = 0, lastErr = null;
      const finish = () => { done = true; clearTimeout(hedge); ctls.forEach(c => c.abort()); };
      const launch = () => {
        if (done || next >= eps.length) return;
        const ep = eps[next++], ctl = new AbortController();
        ctls.push(ctl);
        const timer = setTimeout(() => { refused.add(ep); ctl.abort(); }, Math.max(500, deadline - Date.now()));
        clearTimeout(hedge); hedge = setTimeout(launch, opt.hedge);
        ask(ep, q, ctl.signal, refused, opt).then(data => {
          if (done) return;
          first = ENDPOINTS.indexOf(ep);
          finish(); resolve(data);
        }).catch(e => {
          if (done) return;
          lastErr = e;
          if (--left === 0) { finish(); reject(lastErr); } else launch();
        }).finally(() => clearTimeout(timer));
      };
      launch();
    });
  }
  async function run(q, options) {
    const opt = { hedge: 4000, budget: 20000, whole: false, headers: {}, ...options };
    let lastErr = null;
    const n = ENDPOINTS.length, refused = new Set(), deadline = Date.now() + opt.budget;
    if (ENDPOINTS.every(ep => skip.has(ep))) skip.clear();   // لا نترك زر «حاول مرة أخرى» بلا أثر
    for (let pass = 0; pass < 2; pass++) {
      if (pass && Date.now() + 8000 > deadline) break;   // لا وقت لجولة ثانية
      if (pass) await new Promise(r => setTimeout(r, 2500));
      const eps = Array.from({ length: n }, (_, k) => ENDPOINTS[(first + k) % n]).filter(ep => !skip.has(ep) && !refused.has(ep));
      if (!eps.length) continue;
      try { return await hedged(eps, q, refused, deadline, opt); } catch (e) { lastErr = e; }
    }
    throw lastErr || new Error('overpass');
  }
  return { run };
})();
if (typeof module !== 'undefined') module.exports = Overpass;
export default Overpass;
