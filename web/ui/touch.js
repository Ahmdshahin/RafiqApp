'use strict';
// رفيق — اللمس: الاهتزاز، والسحب بين الأيام، واسحب للمزامنة. جزء من app.js (سكربت عادي يشارك المتغيرات العامة؛ يُحمَّل بعده بالترتيب في index.html).

/* ============================================================
 * اللمس: اهتزاز خفيف، والسحب بين الأيام والأسابيع، واسحب للأسفل للمزامنة
 * ============================================================ */
// اهتزاز خفيف عند التأشير (أندرويد؛ متصفح iOS لا يدعمه)
// نحمّل خطوط الصفحات الأخرى في الخلفية بعد فتح التطبيق، حتى لا يتبدّل شكل النص (ويقفز السطر)
// لحظة فتح صفحة تستخدم خطاً لم يُستعمل بعد: العناوين، والأذكار، والآيات
(window.requestIdleCallback || (f => setTimeout(f, 1200)))(() => {
  if (!document.fonts || !document.fonts.load) return;
  ['500 16px Alexandria', '700 16px Alexandria', '400 16px "Noto Naskh Arabic"', '500 16px "Noto Naskh Arabic"', '700 16px "Noto Naskh Arabic"',
   '400 16px Amiri', '700 16px Amiri', '16px "KFGQPC Hafs"'].forEach(f => document.fonts.load(f, 'بسم الله').catch(() => {}));
});

// اهتزاز الهاتف عند التسجيل: مطفأ افتراضياً (أندرويد فقط؛ آيفون لا يدعمه في المتصفح)
function haptic(ms = 8) {
  if (S.settings.haptic !== true) return;
  try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* غير مدعوم */ }
}

// حركة تبديل اليوم/الأسبوع: «التالي» يدخل من اليسار في العربية
function swapAnim(dir) {
  const main = $('#main');
  main.classList.remove('swap-next', 'swap-prev');
  void main.offsetWidth;
  main.classList.add(dir === 'next' ? 'swap-next' : 'swap-prev');
}

function goDay(delta) {
  const next = addDays(cur, delta);
  if (next > todayKey()) return false;
  cur = next;
  render();
  swapAnim(delta > 0 ? 'next' : 'prev');
  return true;
}
function goPeriod(delta) {
  const next = shiftPeriod(statsPeriod, pk, delta);
  if (next > todayKey()) return false;
  pk = next;
  render();
  swapAnim(delta > 0 ? 'next' : 'prev');
  return true;
}

(() => {
  // عناصر لها حركتها الأفقية الخاصة أو تُكتب فيها — لا نعتبر السحب عليها تنقلاً
  const IGNORE = '.seg, .stepper, input, select, textarea, .intro, .leaflet-container, .ts-tap, .ts-chips, .dkp-pages';
  let sx = null, sy = null, st = 0, pulling = false, pull = 0;
  const ptr = document.createElement('div');
  ptr.className = 'ptr';
  ptr.innerHTML = '<span class="ptr-dot"></span><span class="ptr-text">اسحب للمزامنة</span>';
  document.body.appendChild(ptr);

  const canPull = () => S.session && typeof Sync !== 'undefined' && !document.body.classList.contains('onboarding');

  document.addEventListener('touchstart', e => {
    if (e.touches.length !== 1) { sx = null; return; }
    sx = e.touches[0].clientX; sy = e.touches[0].clientY; st = Date.now();
    pulling = window.scrollY <= 0 && canPull() && !e.target.closest(IGNORE);
    pull = 0;
  }, { passive: true });

  document.addEventListener('touchmove', e => {
    if (sx === null || !pulling) return;
    const dy = e.touches[0].clientY - sy, dx = e.touches[0].clientX - sx;
    if (dy <= 0 || Math.abs(dx) > dy) { pull = 0; ptr.style.transform = ''; ptr.classList.remove('show', 'ready'); return; }
    pull = Math.min(110, dy * 0.55);
    ptr.classList.add('show');
    ptr.classList.toggle('ready', pull > 64);
    ptr.querySelector('.ptr-text').textContent = pull > 64 ? 'أفلت للمزامنة' : 'اسحب للمزامنة';
    ptr.style.transform = `translate(-50%, ${pull}px)`;
  }, { passive: true });

  document.addEventListener('touchend', e => {
    if (sx === null) return;
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    const fromIgnored = e.target.closest(IGNORE);
    sx = null;

    // اسحب للأسفل للمزامنة
    if (pulling && pull > 64) {
      ptr.classList.add('busy');
      ptr.querySelector('.ptr-text').textContent = 'جارٍ المزامنة…';
      haptic(12);
      Promise.resolve(Sync.now()).finally(() => {
        ptr.classList.remove('show', 'ready', 'busy');
        ptr.style.transform = '';
        toast(Sync.statusText());
      });
      pulling = false;
      return;
    }
    ptr.classList.remove('show', 'ready');
    ptr.style.transform = '';
    pulling = false;

    // السحب الأفقي: في العربية السحب يميناً = التالي (الأحدث)، ويساراً = السابق
    if (fromIgnored || !S.session || document.body.classList.contains('onboarding')) return;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.6 || Date.now() - st > 700) return;
    const delta = dx > 0 ? 1 : -1;
    const moved = view === 'today' ? goDay(delta) : view === 'stats' ? goPeriod(delta) : false;
    if (moved) haptic(6);
  }, { passive: true });
})();

// تثبيت التطبيق على الموبايل والعمل بلا إنترنت
if (!window.RAFIQ_DEMO && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  // نسجّل فوراً إن كانت الصفحة حُمّلت بالفعل، وإلا عند اكتمال التحميل
  // مع إعادة المحاولة: الاتصال البطيء قد يُفشل المحاولة الأولى
  const registerSW = (tries = 0) => navigator.serviceWorker.register('sw.js').catch(err => {
    console.warn('SW:', err);
    if (tries < 4) setTimeout(() => registerSW(tries + 1), 4000 * (tries + 1));
  });
  if (document.readyState === 'complete') registerSW();
  else window.addEventListener('load', () => registerSW(), { once: true });
}
