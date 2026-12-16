'use strict';
/*
 * رفيق — ركن الطقس في كارت «اليوم»: أيقونة، والحرارة الآن، وكلمة واحدة.
 * - يوم عادي: حال السماء بالأبيض («مشمس»). يوم فيه ظرف صعب خلال ١٥ ساعة: التحذير بالذهبي («رياح شديدة»).
 * - يقرأ التوقع المحفوظ على الجهاز (infra/weather.js) — نفس طلب تحذيرات التنبيهات، مرة كل ٣ ساعات على الأكثر.
 * - لا شيء إن لم يصل الطقس بعد، أو لغير اليوم الحالي.
 * يعتمد على: core/reminders.js، infra/weather.js، app/prayertimes.js (userLocation، prayerTimesFor)، app.js (render، view، cur).
 */
const WX_ICONS = {
  clear: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  night: '<path d="M15.5 4.5a7.5 7.5 0 1 0 4 12.8A6 6 0 0 1 15.5 4.5Z"/>',
  partly: '<path d="M8 3.5v1.5M3.5 8H5M4.8 4.8l1 1M11.2 4.8l-1 1"/><path d="M5.6 10.4A3 3 0 0 1 10.9 7"/><path d="M8 19h9a3.5 3.5 0 0 0 0-7 5 5 0 0 0-9.6 1.4A2.8 2.8 0 0 0 8 19Z"/>',
  cloud: '<path d="M7 18h10a4 4 0 0 0 0-8 5.5 5.5 0 0 0-10.6 1.6A3.2 3.2 0 0 0 7 18Z"/>',
  fog: '<path d="M4 9h16M3 13h18M5 17h14"/>',
  drizzle: '<path d="M7 14h10a4 4 0 0 0 0-8 5.5 5.5 0 0 0-10.6 1.6A3.2 3.2 0 0 0 7 14Z"/><path d="M9 17.5v1M13 17.5v1M17 17.5v1"/>',
  rain: '<path d="M7 13h10a4 4 0 0 0 0-8 5.5 5.5 0 0 0-10.6 1.6A3.2 3.2 0 0 0 7 13Z"/><path d="M8.5 16l-1 3M12.5 16l-1 3M16.5 16l-1 3"/>',
  snow: '<path d="M7 13h10a4 4 0 0 0 0-8 5.5 5.5 0 0 0-10.6 1.6A3.2 3.2 0 0 0 7 13Z"/><path d="M9 17h.01M12 19h.01M15 17h.01"/>',
  storm: '<path d="M7 13h10a4 4 0 0 0 0-8 5.5 5.5 0 0 0-10.6 1.6A3.2 3.2 0 0 0 7 13Z"/><path d="M12.5 14 10 18h3.5L11 22"/>',
  wind: '<path d="M3 8h10a3 3 0 1 0-3-3"/><path d="M3 12h15a3 3 0 1 1-3 3"/><path d="M3 16h7"/>',
  heat: '<path d="M12 14.5V4.5a2 2 0 1 1 4 0"/><circle cx="12" cy="17.5" r="3"/><path d="M12 14.5V9"/>',
  dust: '<path d="M4 9h11M3 13h17M6 17h9"/><circle cx="18.5" cy="8.5" r="1"/><circle cx="17.5" cy="17" r="1"/>',
};

function weatherHeroHTML(k) {
  if (k !== todayKey()) return '';
  const loc = userLocation(), now = new Date();
  Weather.refresh(loc, () => { if (view === 'today' && cur === todayKey()) render(); });
  const w = Weather.cached(loc), cur0 = Reminders.weatherNow(w, now);
  if (!cur0) return '';
  const al = Reminders.weatherAlert(w, now), pt = prayerTimesFor(k);
  const day = !pt || !pt.sunrise || (now >= pt.sunrise && now < pt.maghrib);
  const icon = al ? ({ storm: 'storm', rain: 'rain', wind: 'wind', heat: 'heat', cold: cur0.sky, fog: 'fog', dust: 'dust' })[al.kind]
    : cur0.sky === 'clear' && !day ? 'night' : cur0.sky;
  const word = al ? Reminders.text.alertLabel(al.kind) : Reminders.text.skyLabel(cur0.sky, day);
  const deg = `${Math.round(cur0.temp)}°`;   // أرقام الكارت نفسها («26»، «6:17»)
  return `<div class="hero-wx" role="img" aria-label="الطقس الآن ${deg}، ${word}">
    <svg viewBox="0 0 24 24" aria-hidden="true">${WX_ICONS[icon] || WX_ICONS.cloud}</svg><b dir="ltr">${deg}</b><small${al ? ' class="warn"' : ''}>${word}</small></div>`;
}
