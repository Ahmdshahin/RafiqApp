'use strict';
// رفيق — مواقيت الصلاة، والمدن، واختيار المدينة. جزء من app.js (سكربت عادي يشارك المتغيرات العامة؛ يُحمَّل بعده بالترتيب في index.html).

/* ============================================================
 * مواقيت الصلاة وخط الصلوات
 * المواقيت بمكتبة Adhan (رخصة MIT) — الطريقة الافتراضية: الهيئة المصرية العامة للمساحة.
 * الموقع: ما يحدده المستخدم، وإلا القاهرة.
 * ============================================================ */
// افتراضي ذكي من منطقة الجهاز الزمنية: المدينة وطريقة الحساب المعتمدة في البلد
const TZ_DEFAULTS = {
  'Africa/Cairo': { lat: 30.0444, lng: 31.2357, label: 'القاهرة', method: 'Egyptian' },
  'Asia/Riyadh': { lat: 24.7136, lng: 46.6753, label: 'الرياض', method: 'UmmAlQura' },
  'Asia/Dubai': { lat: 25.2048, lng: 55.2708, label: 'دبي', method: 'Dubai' },
  'Asia/Kuwait': { lat: 29.3759, lng: 47.9774, label: 'الكويت', method: 'Kuwait' },
  'Asia/Qatar': { lat: 25.2854, lng: 51.531, label: 'الدوحة', method: 'Qatar' },
  'Asia/Bahrain': { lat: 26.2235, lng: 50.5876, label: 'المنامة', method: 'UmmAlQura' },
  'Asia/Muscat': { lat: 23.588, lng: 58.3829, label: 'مسقط', method: 'Gulf' },
  'Asia/Amman': { lat: 31.9539, lng: 35.9106, label: 'عمّان', method: 'Jordan' },
  'Asia/Baghdad': { lat: 33.3152, lng: 44.3661, label: 'بغداد', method: 'MuslimWorldLeague' },
  'Africa/Casablanca': { lat: 33.5731, lng: -7.5898, label: 'الدار البيضاء', method: 'Morocco' },
  'Africa/Algiers': { lat: 36.7538, lng: 3.0588, label: 'الجزائر', method: 'Algeria' },
  'Africa/Tunis': { lat: 36.8065, lng: 10.1815, label: 'تونس', method: 'Tunisia' },
  'Europe/Istanbul': { lat: 41.0082, lng: 28.9784, label: 'إسطنبول', method: 'Turkey' },
};
const DEVICE_TZ = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { return ''; } })();
const DEFAULT_LOCATION = TZ_DEFAULTS[DEVICE_TZ] || TZ_DEFAULTS['Africa/Cairo'];
const prayerMethod = () => S.settings.prayerMethod || DEFAULT_LOCATION.method;
// نظام الوقت من الإعدادات: ١٢ ساعة (٥:٢٤ ص، الافتراضي) أو ٢٤ ساعة (05:24)
// tz اختياري: منطقة المدينة المختارة (placeTZ) لمواقيت الصلاة؛ بدونه توقيت الجهاز
const clock24 = () => S.settings.clock === '24';
const TIME_FMTS = {};
function timeFmt(locale, h24, tz) {
  const key = `${locale}|${h24}|${tz || ''}`;
  if (!(key in TIME_FMTS)) {
    const o = h24 ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } : { hour: 'numeric', minute: '2-digit', hour12: true };
    TIME_FMTS[key] = (tz && makeFmt(locale, { ...o, timeZone: tz })) || makeFmt(locale, o);   // منطقة غير معروفة: توقيت الجهاز
  }
  return TIME_FMTS[key];
}
const FMT_TIME = { format: (d, tz) => { const f = timeFmt('ar-EG-u-nu-latn', clock24(), tz); return f ? f.format(d) : ''; } };
// مواقيت الصلاة بساعة المدينة المختارة — ولو اختلفت منطقة الجهاز (مسافر، أو جهاز مضبوط على منطقة أخرى)
const prayerClock = d => FMT_TIME.format(d, placeTZ());

// أيقونات الصلوات (رسم خاص برفيق): الشمس تتحرك في السماء من الفجر إلى العشاء
const PRAYER_ICONS = {
  fajr: '<path d="M3 17h18"/><path d="M8 17a4 4 0 0 1 8 0"/><path d="M12 7v3M8.5 11.5 7 10M15.5 11.5 17 10"/><circle cx="18.5" cy="5.5" r=".6" fill="currentColor"/>',
  duha: '<path d="M3 18h18"/><circle cx="12" cy="12.5" r="3.2"/><path d="M12 5.5V7M6.8 7.6l1 1M17.2 7.6l-1 1M5 12.5h1.5M19 12.5h-1.5"/>',
  dhuhr: '<circle cx="12" cy="12" r="3.6"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>',
  asr: '<path d="M3 19h18"/><circle cx="15" cy="10" r="3.2"/><path d="M15 4v1.5M20.5 10H19M18.9 6.1l-1 1M11.1 6.1l1 1M9.5 10H11"/>',
  maghrib: '<path d="M3 16h18"/><path d="M7.5 16a4.5 4.5 0 0 1 9 0"/><path d="M12 6v4M10 8.5l2 2 2-2"/><path d="M6 20h12"/>',
  isha: '<path d="M15.5 4.5a7.5 7.5 0 1 0 4 12.8A6 6 0 0 1 15.5 4.5Z"/><path d="M18.5 4v2.4M17.3 5.2h2.4"/>',
};
const prayerIcon = pid => `<svg viewBox="0 0 24 24" aria-hidden="true">${PRAYER_ICONS[pid]}</svg>`;

const userLocation = () => (S.settings.location && typeof S.settings.location.lat === 'number') ? S.settings.location : DEFAULT_LOCATION;

// مواقيت يوم معيّن (أو null إن لم تتوفر المكتبة)
/*
 * المصدر الأساسي: Aladhan API (api.aladhan.com) — نطلب الشهر كاملاً مرة واحدة ونحفظه على الجهاز،
 * فيعمل التطبيق بلا إنترنت طوال الشهر. وعند تعذّر الوصول نحسب محلياً بمكتبة Adhan.
 */
const ALADHAN_METHOD = { Egyptian: 5, UmmAlQura: 4, MuslimWorldLeague: 3, Dubai: 16, Kuwait: 9, Qatar: 10, Morocco: 21,
  Turkey: 13, Karachi: 1, NorthAmerica: 2, Jordan: 23, Tunisia: 18, Algeria: 19, Gulf: 8 };
// طرق غير موجودة في مكتبة الحساب المحلي ← أقرب طريقة لها
const LOCAL_FALLBACK = { Jordan: 'MuslimWorldLeague', Tunisia: 'MuslimWorldLeague', Algeria: 'MuslimWorldLeague', Gulf: 'UmmAlQura' };
const TIMES_KEY = 'rafiq.times';
const timesPending = {};
const timesFailedAt = {};               // آخر فشل لكل شهر: لا نعيد المحاولة قبل ١٠ دقائق (Aladhan متوقف مثلاً)
const TIMES_RETRY_MS = 10 * 60 * 1000;

function timesCache() { try { return JSON.parse(localStorage.getItem(TIMES_KEY)) || {}; } catch (e) { return {}; } }
// وقت العصر: الجمهور (ظل الشيء مثله، الافتراضي) أو الحنفية (مثلاه) — school في Aladhan و madhab في الحساب المحلي
const asrHanafi = () => S.settings.asrSchool === 'hanafi';
function timesCacheKey(k) {
  const loc = userLocation();
  return `${loc.lat.toFixed(3)},${loc.lng.toFixed(3)}|${ALADHAN_METHOD[prayerMethod()] || 5}${asrHanafi() ? '|h' : ''}|${k.slice(0, 7)}`;
}
const timesInfo = { source: '', fetchedAt: 0 };
// المنطقة الزمنية للمدينة المختارة كما يعيدها Aladhan (meta.timezone)، وإلا '' (توقيت الجهاز)
function placeTZ() {
  const hit = timesCache()[timesCacheKey(todayKey())];
  return (hit && hit.tz) || '';
}

// يجلب شهراً من Aladhan ويحفظه (مرة واحدة لكل مفتاح، ولا يكرر الطلب أثناء انتظاره)
function fetchMonthTimes(k) {
  const key = timesCacheKey(k);
  if (timesPending[key] || !navigator.onLine) return;
  if (timesFailedAt[key] && Date.now() - timesFailedAt[key] < TIMES_RETRY_MS) return;
  const loc = userLocation(), [y, m] = k.split('-');
  const url = `https://api.aladhan.com/v1/calendar/${y}/${+m}?latitude=${loc.lat}&longitude=${loc.lng}&method=${ALADHAN_METHOD[prayerMethod()] || 5}&school=${asrHanafi() ? 1 : 0}&iso8601=true`;
  timesPending[key] = fetch(url).then(r => r.ok ? r.json() : Promise.reject(r.status)).then(json => {
    if (json.code !== 200 || !Array.isArray(json.data)) throw new Error('bad');
    const days = {}, tz = (json.data[0] && json.data[0].meta && json.data[0].meta.timezone) || '';
    for (const d of json.data) {
      const g = d.date.gregorian, dk = `${g.year}-${pad(g.month.number)}-${pad(+g.day)}`, tt = d.timings;
      days[dk] = { fajr: tt.Fajr, sunrise: tt.Sunrise, dhuhr: tt.Dhuhr, asr: tt.Asr, maghrib: tt.Maghrib, isha: tt.Isha };
    }
    delete timesFailedAt[key];
    const cache = timesCache();
    cache[key] = { at: Date.now(), days, ...(tz ? { tz } : {}) };
    const keys = Object.keys(cache).sort((a, b) => cache[b].at - cache[a].at);   // نحتفظ بآخر 6 أشهر فقط
    for (const old of keys.slice(6)) delete cache[old];
    try { localStorage.setItem(TIMES_KEY, JSON.stringify(cache)); } catch (e) { /* المساحة ممتلئة */ }
    if (S.session && (view === 'today' || (view === 'tools' && typeof toolState !== 'undefined' && toolState.open === 'times'))) render();
  }).catch(() => { timesFailedAt[key] = Date.now(); /* نبقى على الحساب المحلي */ }).finally(() => { delete timesPending[key]; });
}

// مواقيت يوم معيّن: من ذاكرة Aladhan، وإلا محلياً (وتبدأ جلب الشهر في الخلفية)
function prayerTimesFor(k) {
  const hit = timesCache()[timesCacheKey(k)];
  const day = hit && hit.days[k];
  // ذاكرة قديمة بلا منطقة زمنية: نعيد جلب الشهر مرة لنعرف ساعة المدينة (المواقيت نفسها صحيحة)
  if (day && !hit.tz) fetchMonthTimes(k);
  if (day) {
    Object.assign(timesInfo, { source: 'aladhan', fetchedAt: hit.at });
    const o = {};
    for (const f of ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha']) o[f] = new Date(day[f]);
    return o;
  }
  fetchMonthTimes(k);
  const A = window.adhan;
  if (!A) return null;
  try {
    const loc = userLocation(), mname = LOCAL_FALLBACK[prayerMethod()] || prayerMethod();
    const params = (A.CalculationMethod[mname] || A.CalculationMethod.Egyptian)();
    if (asrHanafi() && A.Madhab) params.madhab = A.Madhab.Hanafi;
    const pt = new A.PrayerTimes(new A.Coordinates(loc.lat, loc.lng), dateOf(k), params);
    Object.assign(timesInfo, { source: 'local', fetchedAt: 0 });
    return { fajr: pt.fajr, sunrise: pt.sunrise, dhuhr: pt.dhuhr, asr: pt.asr, maghrib: pt.maghrib, isha: pt.isha };
  } catch (e) { return null; }
}

// صلاة الضحى تظهر في خط الصلوات بين الفجر والظهر إن كانت من البنود المستهدفة
// يبدأ وقتها بعد الشروق بثلث ساعة تقريباً (ارتفاع الشمس قِيد رمح) ويمتد حتى قُبيل الظهر
const DUHA_AFTER_SUNRISE_MIN = Reminders.AT.duhaAfterSunrise;
const railFor = k => (visibleOn(BY_ID.duha, k) ? ['fajr', 'duha', 'dhuhr', 'asr', 'maghrib', 'isha'] : PRAYERS);

// حالة كل صلاة زمنياً: past | now | up (للأيام الماضية كلها past)
function prayerTimeline(k) {
  const t = todayKey();
  const rail = railFor(k);
  const pt = prayerTimesFor(k);
  const times = {};
  if (pt) {
    for (const pid of PRAYERS) times[pid] = pt[pid];
    if (pt.sunrise) times.duha = new Date(pt.sunrise.getTime() + DUHA_AFTER_SUNRISE_MIN * 60000);
  }
  if (k < t || !pt) return { rail, times, state: Object.fromEntries(rail.map(pid => [pid, k < t ? 'past' : 'none'])), current: null };
  const now = new Date();
  let current = null;
  for (const pid of rail) if (times[pid] && times[pid] <= now) current = pid;       // آخر صلاة دخل وقتها
  // بعد الشروق خرج وقت الفجر، فلا صلاة «عليها الدور» حتى يدخل الضحى (أو الظهر)
  if (current === 'fajr' && pt.sunrise <= now) current = null;
  const state = {};
  for (const pid of rail) {
    if (pid === current) state[pid] = 'now';
    else if (times[pid] && times[pid] <= now) state[pid] = 'past';
    else state[pid] = 'up';
  }
  // لا صلاة عليها الدور (بعد الشروق مباشرة): أقرب صلاة قادمة هي المميّزة
  if (!current) { const nx = rail.find(pid => state[pid] === 'up'); if (nx) state[nx] = 'next'; }
  return { rail, times, state, current };
}

// تحديث الشاشة حين يدخل وقت صلاة جديدة
let lastCurrentPrayer = null;
// نسبة امتلاء كل مقطع بين صلاتين متتاليتين: من وقت الصلاة إلى وقت التي تليها
function segmentFills(k, tl) {
  const t = todayKey();
  const rail = tl.rail || PRAYERS;
  if (k < t) return rail.slice(1).map(() => 1);
  if (k > t) return rail.slice(1).map(() => 0);
  const now = Date.now();
  return rail.slice(0, -1).map((pid, i) => {
    const a = tl.times[pid], b = tl.times[rail[i + 1]];
    if (!a || !b) return tl.state[rail[i + 1]] === 'past' || tl.state[rail[i + 1]] === 'now' ? 1 : 0;
    return Math.max(0, Math.min(1, (now - a) / (b - a)));
  });
}

setInterval(() => {
  if (view !== 'today' || cur !== todayKey() || !S.session) return;
  const tlNow = prayerTimeline(cur);
  const fills = segmentFills(cur, tlNow);
  document.querySelectorAll('.hp-seg > i').forEach((el, i) => { el.style.width = `${(fills[i] * 100).toFixed(1)}%`; });
  const c = tlNow.current;
  if (c !== lastCurrentPrayer) {
    lastCurrentPrayer = c;
    const typing = document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
    if (!typing) render();
  }
}, 60000);

// تحديد موقع المستخدم لمواقيت دقيقة (يُستخدم في خطوة التسجيل وفي الإعدادات)
// تحديد الموقع لا يعمل إلا على رابط آمن (HTTPS أو localhost) — قيد من المتصفحات نفسها
const GEO_OK = !!navigator.geolocation && window.isSecureContext;
const GEO_ERRORS = {
  1: 'رفضتَ إذن الموقع. اسمح به من إعدادات المتصفح للموقع، أو اختر مدينتك من القائمة.',
  2: 'تعذّر الوصول لموقعك. تأكد أن خدمة الموقع (GPS) مفعّلة في الموبايل، أو اختر مدينتك.',
  3: 'استغرق تحديد الموقع وقتاً طويلاً. حاول مرة أخرى في مكان مكشوف، أو اختر مدينتك.',
};

function locateMe(onDone) {
  if (!navigator.geolocation) { toast('المتصفح لا يدعم تحديد الموقع — اختر مدينتك من القائمة'); return; }
  if (!window.isSecureContext) { toast('تحديد الموقع يحتاج رابطاً آمناً (HTTPS) — اختر مدينتك من القائمة'); return; }
  toast('جارٍ تحديد موقعك…');
  navigator.geolocation.getCurrentPosition(pos => {
    S.settings.location = { lat: +pos.coords.latitude.toFixed(4), lng: +pos.coords.longitude.toFixed(4), label: 'موقعك الحالي' };
    if (!S.settings.prayerMethod) S.settings.prayerMethod = DEFAULT_LOCATION.method;
    S.settings.locationSet = true;
    save();
    render();
    toast('تم ضبط المواقيت على موقعك');
    if (onDone) onDone();
  }, err => toast(GEO_ERRORS[err && err.code] || 'لم نتمكن من تحديد موقعك — اختر مدينتك من القائمة', 5000),
  { enableHighAccuracy: false, timeout: 15000, maximumAge: 3600000 });
}

// المدن المتاحة للاختيار اليدوي، مع طريقة الحساب المعتمدة في كل بلد
const PRAYER_CITIES = [
  ['cairo', 'القاهرة', 30.0444, 31.2357, 'Egyptian'],
  ['alexandria', 'الإسكندرية', 31.2001, 29.9187, 'Egyptian'],
  ['makkah', 'مكة المكرمة', 21.3891, 39.8579, 'UmmAlQura'],
  ['madinah', 'المدينة المنورة', 24.5247, 39.5692, 'UmmAlQura'],
  ['riyadh', 'الرياض', 24.7136, 46.6753, 'UmmAlQura'],
  ['jeddah', 'جدة', 21.4858, 39.1925, 'UmmAlQura'],
  ['dammam', 'الدمام', 26.4207, 50.0888, 'UmmAlQura'],
  ['dubai', 'دبي', 25.2048, 55.2708, 'Dubai'],
  ['abudhabi', 'أبوظبي', 24.4539, 54.3773, 'Dubai'],
  ['kuwait', 'الكويت', 29.3759, 47.9774, 'Kuwait'],
  ['doha', 'الدوحة', 25.2854, 51.531, 'Qatar'],
  ['manama', 'المنامة', 26.2235, 50.5876, 'UmmAlQura'],
  ['muscat', 'مسقط', 23.588, 58.3829, 'Gulf'],
  ['amman', 'عمّان', 31.9539, 35.9106, 'Jordan'],
  ['baghdad', 'بغداد', 33.3152, 44.3661, 'MuslimWorldLeague'],
  ['casablanca', 'الدار البيضاء', 33.5731, -7.5898, 'Morocco'],
  ['algiers', 'الجزائر', 36.7538, 3.0588, 'Algeria'],
  ['tunis', 'تونس', 36.8065, 10.1815, 'Tunisia'],
  ['istanbul', 'إسطنبول', 41.0082, 28.9784, 'Turkey'],
];
const PRAYER_METHODS = [
  ['Egyptian', 'الهيئة المصرية العامة للمساحة'],
  ['UmmAlQura', 'أم القرى (مكة المكرمة)'],
  ['MuslimWorldLeague', 'رابطة العالم الإسلامي'],
  ['Dubai', 'دبي'],
  ['Kuwait', 'الكويت'],
  ['Qatar', 'قطر'],
  ['Morocco', 'المغرب'],
  ['Turkey', 'تركيا (ديانت)'],
  ['Jordan', 'وزارة الأوقاف الأردنية'],
  ['Tunisia', 'تونس'],
  ['Algeria', 'الجزائر'],
  ['Gulf', 'منطقة الخليج'],
  ['Karachi', 'جامعة العلوم الإسلامية بكراتشي'],
  ['NorthAmerica', 'أمريكا الشمالية (ISNA)'],
];

function setCity(id) {
  const c = cityById(id);
  if (!c) return false;
  return setPlace({ lat: c.lat, lng: c.lng, label: c.name, city: c.id, method: c.method });
}
// تعيين أي مكان (مدينة من القائمة أو نتيجة بحث الخريطة)
function setPlace(p) {
  S.settings.location = { lat: p.lat, lng: p.lng, label: p.label, ...(p.city ? { city: p.city } : {}) };
  if (p.method) S.settings.prayerMethod = p.method;
  S.settings.locationSet = true;
  save();
  return true;
}
const defaultCityId = () => (PRAYER_CITIES.find(c => c[1] === DEFAULT_LOCATION.label) || PRAYER_CITIES[0])[0];
/* ---------- المدن: data/cities.json (406 مدينة في 23 بلداً، من Wikidata) مع قائمة احتياطية مدمجة ----------
 * كل بلد بطريقة الحساب المعتمدة فيه. وما ليس في القائمة يُبحث عنه في OpenStreetMap عند الطلب فقط.
 */
let citiesData = null, citiesLoading = null;
function loadCities() {
  if (citiesData) return Promise.resolve(citiesData);
  if (!citiesLoading) citiesLoading = fetch('data/cities.json?v=1').then(r => (r.ok ? r.json() : Promise.reject(r.status)))
    .then(d => { citiesData = d.countries; return citiesData; }).catch(e => { citiesLoading = null; throw e; });
  return citiesLoading;
}
const CITY_COUNTRY = { cairo: 'مصر', alexandria: 'مصر', makkah: 'السعودية', madinah: 'السعودية', riyadh: 'السعودية', jeddah: 'السعودية', dammam: 'السعودية',
  dubai: 'الإمارات', abudhabi: 'الإمارات', kuwait: 'الكويت', doha: 'قطر', manama: 'البحرين', muscat: 'سلطنة عُمان', amman: 'الأردن', baghdad: 'العراق',
  casablanca: 'المغرب', algiers: 'الجزائر', tunis: 'تونس', istanbul: 'تركيا' };
// المجموعات: من الملف إن حُمّل، وإلا القائمة المدمجة
function cityGroups() {
  if (citiesData) return citiesData;
  const g = [];
  for (const [id, name, lat, lng, method] of PRAYER_CITIES) {
    const cn = CITY_COUNTRY[id] || '';
    let x = g.find(y => y.name === cn);
    if (!x) g.push(x = { name: cn, method, cities: [] });
    x.cities.push([id, name, lat, lng]);
  }
  return g;
}
function cityById(id) {
  if (!id) return null;
  for (const g of cityGroups()) {
    const c = g.cities.find(x => x[0] === id);
    if (c) return { id: c[0], name: c[1], lat: c[2], lng: c[3], method: g.method, country: g.name, cc: g.cc };
  }
  const o = PRAYER_CITIES.find(x => x[0] === id);
  return o ? { id: o[0], name: o[1], lat: o[2], lng: o[3], method: o[4], country: CITY_COUNTRY[o[0]] || '' } : null;
}
// طريقة الحساب لنتائج بحث الخريطة حسب رمز البلد
const COUNTRY_METHOD = { eg: 'Egyptian', sd: 'Egyptian', ly: 'Egyptian', sa: 'UmmAlQura', bh: 'UmmAlQura', ae: 'Dubai', kw: 'Kuwait', qa: 'Qatar', om: 'Gulf',
  jo: 'Jordan', tn: 'Tunisia', dz: 'Algeria', ma: 'Morocco', tr: 'Turkey', pk: 'Karachi', in: 'Karachi', bd: 'Karachi', af: 'Karachi', us: 'NorthAmerica', ca: 'NorthAmerica' };
const CITY_PIN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z"/><circle cx="12" cy="10" r="2.4"/></svg>';
const CITY_CHEV = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
const CITY_CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';

/* ---------- اختيار المدينة: زر يفتح ورقة بحث بالمدن مجمّعة حسب البلد ---------- */
const cityPick = { open: false, ctx: null, sel: null, q: '', osm: null, osmQ: '', osmLoading: false, osmError: false, place: null };
// ctx: 'step' (خطوة التسجيل: تُحفظ عند «متابعة») أو 'settings' (تُطبَّق فوراً)
function cityButtonHTML(ctx, sel, fallback, sub) {
  const c = cityById(sel);
  const label = c ? c.name : (fallback || 'اختر مدينتك');
  const small = c ? c.country : sub;
  return `<button type="button" class="city-btn${ctx === 'settings' ? ' sm' : ''}" data-city-open="${ctx}" data-sel="${sel || ''}" aria-haspopup="dialog">
    ${CITY_PIN}<span><b>${esc(label)}</b>${small && ctx === 'step' ? `<small>${esc(small)}</small>` : ''}</span>${CITY_CHEV}</button>`;
}
const cityNorm = s => String(s).replace(/[ً-ْٰـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').toLowerCase().trim();
function cityListHTML() {
  const q = cityNorm(cityPick.q);
  const groups = [];
  let n = 0;
  for (const g of cityGroups()) {
    const countryHit = q && cityNorm(g.name).includes(q);
    const items = g.cities.filter(c => !q || countryHit || cityNorm(c[1]).includes(q));
    if (items.length) { groups.push({ name: g.name, items }); n += items.length; }
  }
  const list = groups.map(g => `<div class="city-group"><small>${esc(g.name)}</small>${g.items.map(([id, name]) =>
    `<button type="button" class="city-opt" data-city-pick="${id}" role="option" aria-selected="${cityPick.sel === id}"><span>${esc(name)}</span>${CITY_CHECK}</button>`).join('')}</div>`).join('');
  return (q && !n ? '<p class="city-empty">لا توجد في القائمة.</p>' : list) + (cityPick.q.trim().length >= 2 ? cityOsmHTML() : (q ? '' : '<p class="city-more">لم تجد مدينتك؟ اكتب اسمها للبحث في الخريطة.</p>'));
}
// البحث في الخريطة (OpenStreetMap): بضغطة فقط، لا مع كل حرف
function cityOsmHTML() {
  const q = cityPick.q.trim();
  if (cityPick.osmLoading) return '<p class="city-empty">جارٍ البحث في الخريطة…</p>';
  if (cityPick.osm && cityPick.osmQ === q) {
    if (!cityPick.osm.length) return `<p class="city-empty">لم نجد «${esc(q)}» في الخريطة — جرّب كتابة الاسم بطريقة أخرى.</p>`;
    return `<div class="city-group"><small>من الخريطة</small>${cityPick.osm.map((r, i) =>
      `<button type="button" class="city-opt" data-city-osm="${i}"><span>${esc(r.name)}<small>${esc(r.where)}</small></span>${CITY_CHECK}</button>`).join('')}</div>`;
  }
  return `${cityPick.osmError ? '<p class="city-empty">تعذّر البحث — تحقق من الاتصال.</p>' : ''}
    <button type="button" class="city-osm" data-city-osm-go>${CITY_PIN}<span>ابحث عن «${esc(q)}» في الخريطة</span></button>`;
}
function citySearchOsm() {
  const q = cityPick.q.trim();
  if (q.length < 2 || cityPick.osmLoading) return;
  cityPick.osmLoading = true; cityPick.osmError = false; cityRedrawList();
  const url = 'https://nominatim.openstreetmap.org/search?' + new URLSearchParams({ q, format: 'jsonv2', addressdetails: '1', limit: '8', 'accept-language': 'ar' });
  fetch(url).then(r => (r.ok ? r.json() : Promise.reject(r.status))).then(list => {
    const OK = ['city', 'town', 'village', 'municipality', 'suburb', 'hamlet', 'county', 'state', 'district', 'borough', 'quarter', 'neighbourhood'];
    const seen = new Set();
    cityPick.osm = (list || []).filter(r => r.address && OK.includes(r.addresstype)).map(r => {
      const a = r.address, name = r.name || a.city || a.town || a.village || q;
      const where = [a.state || a.county, a.country].filter(Boolean).filter(x => x !== name).join('، ');
      return { name, where, lat: +r.lat, lng: +r.lon, cc: (a.country_code || '').toLowerCase() };
    }).filter(r => { const k = r.name + '|' + r.where; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 6);
    cityPick.osmQ = q;
  }).catch(() => { cityPick.osmError = true; cityPick.osm = null; })
    .finally(() => { cityPick.osmLoading = false; cityRedrawList(); });
}
function cityRedrawList() { const l = document.getElementById('cityList'); if (l) l.innerHTML = cityListHTML(); }
function drawCitySheet() {
  let host = document.getElementById('citySheet');
  if (!cityPick.open) { if (host) host.remove(); document.body.classList.remove('sheet-open'); return; }
  if (!host) { host = document.createElement('div'); host.id = 'citySheet'; document.body.appendChild(host); }
  host.innerHTML = `<div class="pk-dim" data-city-close></div>
    <div class="pk-sheet" role="dialog" aria-modal="true" aria-labelledby="cityT">
      <span class="pk-grab" aria-hidden="true"></span>
      <div class="pk-head"><h3 id="cityT">اختر مدينتك</h3><button type="button" class="link-btn" data-city-close>إلغاء</button></div>
      <label class="nm-search pk-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></svg>
        <input type="search" id="citySearch" placeholder="ابحث عن مدينة أو بلد" value="${esc(cityPick.q)}" aria-label="ابحث عن مدينة" enterkeyhint="search"></label>
      <div class="pk-list" id="cityList" role="listbox" aria-label="المدن">${cityListHTML()}</div>
    </div>`;
  document.body.classList.add('sheet-open');
  const sel = host.querySelector('[aria-selected="true"]');
  if (sel) sel.scrollIntoView({ block: 'center' });
}
// بعد الاختيار: في خطوة التسجيل يُحفظ عند «متابعة»، وفي الإعدادات فوراً
function cityChosen(place) {
  cityPick.open = false; drawCitySheet();
  if (cityPick.ctx === 'step') {
    cityPick.place = place;
    const inp = document.getElementById('locCity'); if (inp) inp.value = place.city || 'place';
    const btn = document.querySelector('[data-city-open="step"]'); if (btn) btn.outerHTML = cityButtonHTML('step', place.city, place.label, place.country);
  } else if (setPlace(place)) { render(); toast(`المواقيت حسب ${userLocation().label}`); }
}
document.addEventListener('click', e => {
  const open = e.target.closest('[data-city-open]');
  if (open) {
    Object.assign(cityPick, { open: true, ctx: open.dataset.cityOpen, sel: open.dataset.sel || null, q: '', osm: null, osmError: false });
    drawCitySheet();
    if (!citiesData) loadCities().then(() => { if (cityPick.open) { cityRedrawList(); const sel = document.querySelector('#cityList [aria-selected="true"]'); if (sel) sel.scrollIntoView({ block: 'center' }); } }).catch(() => {});
    return;
  }
  if (!cityPick.open) return;
  if (e.target.closest('[data-city-close]')) { cityPick.open = false; drawCitySheet(); return; }
  if (e.target.closest('[data-city-osm-go]')) { citySearchOsm(); return; }
  const osm = e.target.closest('[data-city-osm]');
  if (osm) {
    const r = cityPick.osm && cityPick.osm[+osm.dataset.cityOsm];
    if (r) cityChosen({ lat: r.lat, lng: r.lng, label: r.name, country: r.where, method: COUNTRY_METHOD[r.cc] || 'MuslimWorldLeague' });
    return;
  }
  const pick = e.target.closest('[data-city-pick]');
  if (!pick) return;
  const c = cityById(pick.dataset.cityPick);
  if (c) cityChosen({ lat: c.lat, lng: c.lng, label: c.name, city: c.id, method: c.method, country: c.country });
});
document.addEventListener('input', e => {
  if (e.target.id !== 'citySearch') return;
  cityPick.q = e.target.value; cityPick.osmError = false;
  cityRedrawList();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.id === 'citySearch') { e.preventDefault(); citySearchOsm(); }
  if (e.key === 'Escape' && cityPick.open) { cityPick.open = false; drawCitySheet(); }
});

// خطوة التسجيل: مواقيت الصلاة (مرة واحدة بعد أول دخول)
function renderLocationStep() {
  return `
  <section class="welcome">
    <div class="welcome-mark" aria-hidden="true">${BRAND_SYMBOL}</div>
    <h1 class="large-title">مواقيت الصلاة</h1>
    <p class="subtitle">نحسب المواقيت حسب مدينتك، ليظهر لك وقت كل صلاة وما عليه الدور.</p>
    <div class="panel">
      ${GEO_OK ? '' : '<p class="field-hint geo-note">تحديد الموقع التلقائي يعمل عند فتح التطبيق من رابط آمن (HTTPS). اختر مدينتك الآن، ويمكنك تحديد موقعك لاحقاً من الإعدادات.</p>'}
      <button class="primary loc-primary" data-act="loc-step-gps" ${GEO_OK ? '' : 'disabled'}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="7"/></svg>
        استخدام موقعي الحالي
      </button>
      <div class="divider"><span>أو اختر مدينتك</span></div>
      <div class="field"><span>المدينة</span>
        <input type="hidden" id="locCity" value="${defaultCityId()}">${cityButtonHTML('step', defaultCityId())}</div>
      <button class="btn-outline" data-act="loc-step-city">متابعة</button>
      <p class="field-hint" style="margin-top:10px">يمكنك تغييرها لاحقاً من الإعدادات ← مواقيت الصلاة.</p>
    </div>
  </section>`;
}

// قسم الإعدادات: مواقيت الصلاة
function prayerSettingsPanel() {
  const loc = userLocation(), method = prayerMethod();
  const cityId = S.settings.location && S.settings.location.city;
  return `
  <div class="panel"><h3>مواقيت الصلاة</h3>
    <div class="set-group">
      <div class="field-row"><span>الموقع<small>${esc(loc.label)}</small></span>
        ${GEO_OK ? '<button class="link-btn" data-act="locate-me">تحديد موقعي</button>' : '<small class="geo-off">يحتاج رابطاً آمناً</small>'}</div>
      <div class="field-row"><span>المدينة</span>${cityButtonHTML('settings', cityId, loc.label)}</div>
      <label class="field-row"><span>طريقة الحساب</span>
        <select class="text-input select-sm" data-act-change="method">
          ${PRAYER_METHODS.map(([id, name]) => `<option value="${id}" ${method === id ? 'selected' : ''}>${name}</option>`).join('')}
        </select></label>
      <div class="field-row"><span>وقت العصر<small>${asrHanafi() ? 'الحنفية: ظل الشيء مثلاه' : 'الجمهور: ظل الشيء مثله'}</small></span>
        <div class="seg two clock-seg" role="group" aria-label="مذهب حساب وقت العصر">
          <button data-act="asr-school" data-val="std" aria-pressed="${!asrHanafi()}">الجمهور</button>
          <button data-act="asr-school" data-val="hanafi" aria-pressed="${asrHanafi()}">الحنفي</button>
        </div></div>
      <div class="field-row"><span>نظام الوقت<small>${clock24() ? 'مثال: 17:40' : 'مثال: 5:40 م'}</small></span>
        <div class="seg two clock-seg" role="group" aria-label="نظام الوقت">
          <button data-act="clock" data-val="12" aria-pressed="${!clock24()}">١٢ ساعة</button>
          <button data-act="clock" data-val="24" aria-pressed="${clock24()}">٢٤ ساعة</button>
        </div></div>
    </div>
    <p class="note" style="margin-top:10px">${prayerTimesFor(todayKey()) && timesInfo.source === 'aladhan'
      ? `المصدر: Aladhan · حُفظت مواقيت الشهر على جهازك (${esc(fmt(FMT_SHORT, keyOf(new Date(timesInfo.fetchedAt))))})`
      : 'المصدر: حساب محلي على جهازك — ستُحدَّث من Aladhan عند الاتصال بالإنترنت'}.
      لحساب المواقيت تُرسَل إحداثيات مدينتك أو موقعك إلى Aladhan، وعند البحث عن مدينة ليست في القائمة تُرسَل كلمة البحث إلى OpenStreetMap، وعند فتح خريطة القبلة أو أقرب مسجد تُرسَل منطقتك إلى OpenStreetMap لعرض الخريطة، وإيجاد المساجد إن لم تكن منطقتك في قائمتنا. لا يُرسَل أي شيء آخر.</p>
  </div>`;
}

document.addEventListener('change', e => {
  const el = e.target.closest('[data-act-change]');
  if (!el) return;
  if (el.dataset.actChange === 'city' && el.value) { setCity(el.value); render(); toast(`المواقيت حسب ${userLocation().label}`); }
  if (el.dataset.actChange === 'method') { S.settings.prayerMethod = el.value; save(); render(); toast('تم تغيير طريقة الحساب'); }
});
