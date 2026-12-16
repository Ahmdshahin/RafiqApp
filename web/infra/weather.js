'use strict';
/*
 * رفيق — الطقس: تحذير في التنبيهات، وركن صغير في كارت «اليوم» (ui/weather.js)
 * - يُطلب من Open-Meteo بإحداثيات مدينة المواقيت مقرّبة (~١١ كم)، عند فتح «اليوم» وقرب تنبيهات الفجر والصباح والظهر،
 *   ومرة كل ٣ ساعات على الأكثر؛ ويُحفظ على هذا الجهاز (rafiq.weather) ولا يُزامَن.
 * - لا ننتظره أبداً: tickNotify يقرأ المحفوظ فوراً، والطلب في الخلفية. الفشل صامت (التنبيه يصل بلا سطر).
 * - القواعد والنصوص في core/reminders.js (مشتركة مع دالة الخادم).
 * يعتمد على: core/reminders.js (Reminders).
 */
const Weather = (() => {
  const KEY = 'rafiq.weather', FRESH = 3 * 3600e3, RETRY = 30 * 60e3, TIMEOUT = 5000;
  let pending = null;
  const locKey = loc => `${Reminders.round1(loc.lat)},${Reminders.round1(loc.lng)}`;
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } };
  const write = v => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* المساحة ممتلئة */ } };

  // المحفوظ لهذا الموقع إن كان حديثاً، وإلا null
  function cached(loc) {
    const c = read();
    return loc && c && c.loc === locKey(loc) && c.data && Date.now() - c.at < FRESH ? c.data : null;
  }
  // طلب في الخلفية إن لزم (لا شيء في وضع التجربة أو بلا إنترنت أو إن طُلب قريباً). onDone: بعد الحفظ
  function refresh(loc, onDone) {
    if (pending || window.RAFIQ_DEMO || !loc || navigator.onLine === false) return;
    const c = read(), key = locKey(loc);
    if (c && c.loc === key && Date.now() - c.at < (c.data ? FRESH : RETRY)) return;
    const get = u => fetch(u, typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? { signal: AbortSignal.timeout(TIMEOUT) } : {});
    pending = Reminders.weatherLoad(loc.lat, loc.lng, get)
      .then(data => write({ loc: key, at: Date.now(), data }))
      .catch(() => write({ loc: key, at: Date.now(), data: null }))
      .finally(() => { pending = null; if (onDone) try { onDone(); } catch (e) { /* لا شيء */ } });
  }
  return { cached, refresh };
})();
