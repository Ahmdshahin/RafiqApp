/*
 * رفيق — عامل الخدمة: يجعل التطبيق يعمل بلا إنترنت (لتسجيل الفجر وقيام الليل مثلاً).
 * - الملفات ذات رقم النسخة (?v=): من الجهاز فوراً؛ رقم جديد في index.html = طلب جديد من الشبكة.
 * - الصفحة نفسها (index.html): الشبكة أولاً لتصلك آخر نسخة، والمحفوظ إن تأخرت الشبكة 3 ثوانٍ أو انقطعت.
 * - بقية ملفات التطبيق (الأيقونات...): المحفوظ فوراً مع تحديثه في الخلفية.
 * - الخطوط ومكتبة Supabase: من المحفوظ فوراً مع تحديثها في الخلفية.
 * - طلبات Supabase نفسها (الدخول والمزامنة): لا تُخزَّن أبداً.
 */
const CACHE = 'rafiq-v114';
const AUDIO = 'rafiq-audio';   // تلاوات نزّلها المستخدم — تبقى عبر التحديثات
const SHELL = [
  './', 'index.html', 'infra/demo.js', 'infra/audio.js', 'styles.css', 'core/dates.js', 'core/catalog.js', 'core/merge.js', 'infra/store.js', 'infra/weather.js', 'ui/weather.js', 'app/log.js', 'infra/toolsync.js', 'core/scoring.js', 'core/seasons.js', 'core/reminders.js', 'core/mosques.js', 'core/khatma.js', 'core/moods.js', 'core/habits.js', 'habits.js', 'core/step.js', 'core/focus.js', 'step.js', 'core/hilal.js', 'ramadan.js', 'khatma-group.js', 'infra/overpass.js', 'app.js', 'screens/onboarding.js', 'screens/today.js', 'screens/stats.js', 'screens/profile.js', 'screens/settings.js', 'app/interact.js', 'ui/touch.js', 'ui/back.js', 'core/digits.js', 'core/noorania.js', 'noorania-audio.js', 'noorania.js', 'ui/digits.js', 'core/fold.js', 'screens/today-fold.js', 'ui/calendar.js', 'app/prayertimes.js', 'app/boot.js', 'motion.js', 'auth.js', 'sync.js', 'notify.js', 'tools.js', 'qibla.js', 'adhkar.js', 'adhkar-audio.js', 'pager.js', 'data/adhkar.json', 'mosque.js', 'ruqyah.js', 'data/ruqyah.json', 'times.js', 'tasbeeh.js', 'dua.js', 'dua-mood.js', 'data/duas.json', 'names.js', 'data/names.json', 'nawawi.js', 'data/nawawi.json', 'nawafil.js', 'data/nawafil.json', 'hijri.js', 'zakat.js', 'zakat-plus.js', 'quran.js', 'data/quran.json', 'data/quran-lines.json', 'data/quran-search.json', 'data/tafsir.json', 'fonts/kfgqpc-hafs.woff2', 'library.js', 'radio.js', 'manasik.js', 'share.js', 'data/manasik.json', 'ui/seasons-texts.js', 'ui/seasons.js', 'ui/changelog.js', 'ui/whatsnew.js', 'ui/common.js', 'data/cities.json', 'data/seerah.json', 'data/book-shamail.json', 'data/book-fusul.json', 'manifest.webmanifest',
  'fonts/ui/fonts.css', 'fonts/ui/Alexandria-500-arabic.woff2', 'fonts/ui/Alexandria-500-latin.woff2', 'fonts/ui/Amiri-400-arabic.woff2', 'fonts/ui/Amiri-400-latin.woff2', 'fonts/ui/Amiri-700-arabic.woff2', 'fonts/ui/Amiri-700-latin.woff2', 'fonts/ui/IBMPlexSansArabic-400-arabic.woff2', 'fonts/ui/IBMPlexSansArabic-400-latin.woff2', 'fonts/ui/IBMPlexSansArabic-500-arabic.woff2', 'fonts/ui/IBMPlexSansArabic-500-latin.woff2', 'fonts/ui/IBMPlexSansArabic-600-arabic.woff2', 'fonts/ui/IBMPlexSansArabic-600-latin.woff2', 'fonts/ui/IBMPlexSansArabic-700-arabic.woff2', 'fonts/ui/IBMPlexSansArabic-700-latin.woff2', 'fonts/ui/NotoNaskhArabic-400-arabic.woff2', 'fonts/ui/NotoNaskhArabic-400-latin.woff2',
  'privacy.html', 'terms.html', 'about.html', 'legal.css',
  'icons/rafiq-symbol.svg', 'icons/rafiq-app-icon.svg', 'icons/pattern-arches.svg',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
];

// التثبيت لا يفشل إن تعذّر ملف واحد: نحفظ ما وصل، ويكتمل الباقي مع الاستخدام
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => Promise.allSettled(SHELL.map(u => c.add(u))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== AUDIO).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // الدخول والمزامنة: الشبكة فقط
  if (url.hostname.endsWith('supabase.co')) return;

  // التلاوة: السورة المنزّلة من الجهاز، وغيرها من الشبكة (لا تُحفظ تلقائياً)
  if (url.hostname === 'everyayah.com') {
    e.respondWith(caches.open(AUDIO).then(async c => (await c.match(req.url)) || fetch(req)));
    return;
  }

  // الخطوط ومكتبة Supabase من الـ CDN: المحفوظ فوراً + تحديث في الخلفية
  if (/(^|\.)fonts\.(googleapis|gstatic)\.com$/.test(url.hostname) || url.hostname === 'cdn.jsdelivr.net') {
    e.respondWith(caches.open(CACHE).then(async c => {
      const hit = await c.match(req);
      const net = fetch(req).then(res => { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }

  if (url.origin !== self.location.origin) return;
  const fromNet = c => fetch(req).then(res => { if (res.status === 200) c.put(req, res.clone()); return res; });   // جزء من ملف صوت (206) لا يُحفظ
  const fallback = async c => (await c.match(req, { ignoreSearch: true }))
    || (req.mode === 'navigate' ? c.match('index.html') : undefined)
    || Response.error();

  // الصفحة: الشبكة أولاً بمهلة، حتى لا تنتظر شبكة بطيئة
  if (req.mode === 'navigate') {
    e.respondWith(caches.open(CACHE).then(c => {
      const net = fromNet(c);
      // بعد 3 ثوانٍ: المحفوظ إن وُجد، وإلا ننتظر الشبكة (أول فتح)
      const slow = new Promise(resolve => setTimeout(resolve, 3000))
        .then(async () => (await c.match(req, { ignoreSearch: true })) || (await c.match('index.html')) || net);
      return Promise.race([net.catch(() => fallback(c)), slow]);
    }));
    return;
  }

  // ملف برقم نسخة: لا يتغير محتواه، فالمحفوظ أولاً بلا انتظار الشبكة
  if (url.searchParams.has('v')) {
    e.respondWith(caches.open(CACHE).then(async c => (await c.match(req)) || fromNet(c).catch(() => fallback(c))));
    return;
  }

  // البقية: المحفوظ فوراً + تحديث في الخلفية
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(req);
    const net = fromNet(c).catch(() => hit || fallback(c));
    return hit || net;
  }));
});

// إشعار من الخادم (Web Push): يصل والتطبيق مغلق
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { title: 'رفيق', body: e.data ? e.data.text() : '' }; }
  // نفس الوسم يحلّ محل السابق (دخول الوقت ← هل صلّيت؟)، و renotify ليُنبَّه المستخدم مع ذلك
  e.waitUntil(self.registration.showNotification(d.title || 'رفيق', {
    body: d.body || '', tag: d.tag || 'rafiq', renotify: !!d.tag, dir: 'rtl', lang: 'ar',
    icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', actions: Array.isArray(d.actions) ? d.actions : [],
    data: { card: d.card || null, day: d.day || null },
  }));
});

// الضغط على تنبيه: نفتح التطبيق (أو نُظهره إن كان مفتوحاً) ونقفز للبند المقصود
self.addEventListener('notificationclick', e => {
  e.notification.close();
  // زر من أزرار الإشعار (أندرويد/الكمبيوتر): «صلّيتها في جماعة/فرادى» — التطبيق يسجّلها عند فتحه
  const data = { ...(e.notification.data || {}), log: e.action || null };
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const win = list.find(w => 'focus' in w);
    if (win) {
      win.postMessage({ type: 'rafiq-notice', data });
      return win.focus();
    }
    return self.clients.openWindow('./?n=' + encodeURIComponent(JSON.stringify(data)));
  }));
});
