'use strict';
/*
 * رفيق — نموذج المرحلة الأولى: «محاسبة النفس»
 * جدول المحاسبة اليومي + مؤشرات الأداء الأسبوعية + الإعدادات.
 * البيانات محفوظة على هذا الجهاز فقط (localStorage). لا نقاط ولا منافسة في هذه المرحلة.
 */

const STORE_KEY = 'rafiq.v1';

/* ============================================================
 * البنود
 * type: prayer | check | count | pages | counter | times
 * ex: يُستثنى من النسبة في أيام العذر
 * tr: يُستثنى من النسبة في السفر
 * after: من أذكار بعد الصلاة (للتأشير الجماعي)
 * ============================================================ */
const SECTIONS = [
  { id: 'ramadan', name: 'رمضان', ram: true, items: [
    { id: 'fast_ramadan', name: 'صيام رمضان', type: 'check', ex: 1, tr: 1 },
    { id: 'taraweeh', name: 'صلاة التراويح', type: 'count', min: 2, max: 20, step: 2, ex: 1 },
  ]},
  // العشر الأواخر: تظهر من ٢٠ رمضان، ولا تدخل في النسبة (انظر ui/seasons.js)
  { id: 'last10', name: 'العشر الأواخر', ram: true, l10: true, good: true, items: [
    { id: 'qadr_dua', name: 'دعاء ليلة القدر', type: 'check' },
    { id: 'itikaf', name: 'الاعتكاف', type: 'check' },
  ]},
  { id: 'fajr', name: 'الفجر', items: [
    { id: 'wake', name: 'أذكار الاستيقاظ', type: 'check' },
    { id: 'fajr_sunnah', name: 'سنة الفجر', type: 'count', min: 2, max: 2, step: 2, ex: 1 },
    { id: 'fajr', name: 'صلاة الفجر', type: 'prayer', ex: 1 },
    { id: 'fajr_after', name: 'أذكار بعد الصلاة', type: 'check', after: 1, ex: 1 },
    { id: 'morning', name: 'أذكار الصباح', type: 'check' },
  ]},
  { id: 'duha', name: 'الضحى', items: [
    { id: 'duha', name: 'صلاة الضحى', type: 'count', min: 2, max: 12, step: 2, ex: 1 },
  ]},
  { id: 'dhuhr', name: 'الظهر', items: [
    { id: 'dhuhr_pre', name: 'السنة القبلية', type: 'count', min: 2, max: 4, full: 4, step: 2, ex: 1, tr: 1 },
    { id: 'dhuhr', name: 'صلاة الظهر', type: 'prayer', ex: 1 },
    { id: 'dhuhr_post', name: 'السنة البعدية', type: 'count', min: 2, max: 4, step: 2, ex: 1, tr: 1 },
    { id: 'dhuhr_after', name: 'أذكار بعد الصلاة', type: 'check', after: 1, ex: 1 },
  ]},
  // سنن الجمعة: تظهر يوم الجمعة فقط ولا تدخل في النسبة؛ «الغسل والتبكير» لمن تلزمه الجمعة (jm) — انظر Scoring.isJumuah
  { id: 'friday', name: 'سنن الجمعة', good: true, fri: true, items: [
    { id: 'fri_ghusl', name: 'الغسل والتبكير', type: 'check', jm: 1, sub: 'والإنصات للخطبة' },
    { id: 'fri_kahf', name: 'سورة الكهف', type: 'check', sub: 'نورٌ ما بين الجمعتين' },
    { id: 'fri_dua', name: 'دعاء ساعة الإجابة', type: 'check', sub: 'آخر ساعة بعد العصر' },
  ]},
  { id: 'asr', name: 'العصر', items: [
    { id: 'asr', name: 'صلاة العصر', type: 'prayer', ex: 1 },
    { id: 'asr_after', name: 'أذكار بعد الصلاة', type: 'check', after: 1, ex: 1 },
    { id: 'evening', name: 'أذكار المساء', type: 'check' },
  ]},
  { id: 'maghrib', name: 'المغرب', items: [
    { id: 'maghrib', name: 'صلاة المغرب', type: 'prayer', ex: 1 },
    { id: 'maghrib_post', name: 'السنة البعدية', type: 'count', min: 2, max: 2, step: 2, ex: 1, tr: 1 },
    { id: 'maghrib_after', name: 'أذكار بعد الصلاة', type: 'check', after: 1, ex: 1 },
  ]},
  { id: 'isha', name: 'العشاء', items: [
    { id: 'isha', name: 'صلاة العشاء', type: 'prayer', ex: 1 },
    { id: 'isha_post', name: 'السنة البعدية', type: 'count', min: 2, max: 2, step: 2, ex: 1, tr: 1 },
    { id: 'isha_after', name: 'أذكار بعد الصلاة', type: 'check', after: 1, ex: 1 },
  ]},
  { id: 'night', name: 'قيام الليل والوتر', items: [
    { id: 'qiyam', name: 'قيام الليل', type: 'check', ex: 1 },
    { id: 'witr', name: 'الوتر', type: 'count', min: 1, max: 11, step: 2, ex: 1 },
    { id: 'sleep', name: 'أذكار النوم', type: 'check' },
  ]},
  { id: 'general', name: 'أعمال اليوم العامة', items: [
    { id: 'quran', name: 'الورد القرآني', type: 'pages' },
    { id: 'dhikr', name: 'الذكر والتسبيح', type: 'counter' },
    { id: 'istighfar', name: 'الاستغفار', type: 'counter' },
    { id: 'salawat', name: 'الصلاة على النبي ﷺ', type: 'counter' },
  ]},
  // قضاء رمضان: يظهر ما دام عليك أيام قضاء (أو سجّلت قضاءً في هذا اليوم)، ولا يدخل في النسبة
  { id: 'qada', name: 'قضاء رمضان', good: true, items: [
    { id: 'fast_qada', name: 'صيام قضاء', type: 'check', ex: 1 },
  ]},
  { id: 'good', name: 'أعمال الخير', good: true, items: [
    { id: 'sadaqa', name: 'الصدقة', type: 'times' },
    { id: 'rahim', name: 'صلة الرحم', type: 'times' },
    { id: 'birr', name: 'بر الوالدين', type: 'times' },
    { id: 'ihsan', name: 'الإحسان', type: 'times' },
    { id: 'sick', name: 'زيارة مريض', type: 'times' },
    { id: 'fast_vol', name: 'صيام تطوع', type: 'check' },
  ]},
];

const ITEMS = [];
const BY_ID = {};
for (const sec of SECTIONS) {
  for (const it of sec.items) {
    it.section = sec;
    it.good = !!sec.good;
    it.ram = !!sec.ram;
    it.l10 = !!sec.l10;
    it.fri = !!sec.fri;
    const generic = ['أذكار بعد الصلاة', 'السنة القبلية', 'السنة البعدية'].includes(it.name);
    it.label = generic ? `${it.name} (${sec.name})` : it.name;
    ITEMS.push(it);
    BY_ID[it.id] = it;
  }
}
const DAILY = ITEMS.filter(i => !i.good);
const PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const PRAYER_OPTS = [
  ['first', 'جماعة أولى'],
  ['jamaa', 'جماعة'],
  ['alone', 'فرادى'],
  ['qada', 'قضاء'],
];

/* ============================================================
 * التواريخ (مفاتيح محلية YYYY-MM-DD، والأسبوع من السبت للجمعة)
 * ============================================================ */
// دوال مفاتيح الأيام والفترات في core/dates.js

function makeFmt(locale, opts) {
  try { return new Intl.DateTimeFormat(locale, opts); } catch (e) { return null; }
}
const FMT_DAY = makeFmt('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' });
const FMT_WEEKDAY = makeFmt('ar-EG-u-nu-latn', { weekday: 'long' });
const FMT_SHORT = makeFmt('ar-EG-u-nu-latn', { day: 'numeric', month: 'long' });
const FMT_HIJRI = makeFmt('ar-SA-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' });
const FMT_HPARTS = makeFmt('en-u-ca-islamic-umalqura', { day: 'numeric', month: 'numeric', year: 'numeric' });
const FMT_HMONTH_NAME = makeFmt('ar-SA-u-ca-islamic-umalqura-nu-latn', { month: 'long', year: 'numeric' });

const fmt = (f, k) => (f ? f.format(dateOf(k)) : k);
// التاريخ الهجري (أم القرى) لمفتاح يوم: { y, m, d } — مصدر واحد للقواعد والمواسم
const hijriCache = new Map();
function hijriOf(k) {
  let h = hijriCache.get(k);
  if (!h) {
    h = { y: 0, m: 0, d: 0 };
    if (FMT_HPARTS) {
      for (const x of FMT_HPARTS.formatToParts(dateOf(k))) {
        if (x.type === 'year') h.y = parseInt(x.value, 10) || 0;
        else if (x.type === 'month') h.m = parseInt(x.value, 10) || 0;
        else if (x.type === 'day') h.d = parseInt(x.value, 10) || 0;
      }
    }
    hijriCache.set(k, h);
  }
  return h;
}
const hijriMonth = k => hijriOf(k).m;

/* ============================================================
 * التخزين
 * ============================================================ */
// كل حساب له مخزن مستقل على الجهاز؛ و«rafiq.v1» لما قبل تسجيل الدخول
const ANON_KEY = STORE_KEY;
const LAST_USER_KEY = 'rafiq.lastUser';
const userKey = id => 'rafiq.u.' + id;
let storeKey = ANON_KEY;

function readKey(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; }
}
function writeKey(key, data) {
  try { localStorage.setItem(key, JSON.stringify(data)); return true; } catch (e) { return false; }
}
function readAnon() {
  const anon = readKey(ANON_KEY) || {};
  anon.session = null; // الجلسة تُحفظ في مخزن الحساب فقط
  return anon;
}

function load() {
  let last = null;
  try { last = localStorage.getItem(LAST_USER_KEY); } catch (e) { last = null; }
  if (last) {
    const u = readKey(userKey(last));
    if (u && u.session && u.session.user) { storeKey = userKey(last); return normalize(u); }
  }
  storeKey = ANON_KEY;
  return normalize(readAnon());
}

// عند الدخول: ننتقل لمخزن الحساب. أول دخول على هذا الجهاز يتبنّى سجلات ما قبل الدخول
function switchToUser(user) {
  const key = userKey(user.id);
  let data = readKey(key);
  if (!data) {
    const anon = readAnon();
    const days = anon.days && typeof anon.days === 'object' ? anon.days : {};
    data = { settings: anon.settings, startDate: anon.startDate, days, pending: {}, settingsU: 1, pendingSettings: true };
    // u = 1 حتى تفوز نسخة الخادم إن وُجدت لنفس اليوم
    for (const k of Object.keys(days)) { days[k].u = 1; data.pending[k] = 1; }
    if (Object.keys(days).length) { anon.days = {}; delete anon.startDate; writeKey(ANON_KEY, anon); }
  }
  storeKey = key;
  S = normalize(data);
  try { localStorage.setItem(LAST_USER_KEY, user.id); } catch (e) { /* ignore */ }
}

function switchToAnon() {
  storeKey = ANON_KEY;
  S = normalize(readAnon());
  try { localStorage.removeItem(LAST_USER_KEY); } catch (e) { /* ignore */ }
}
function normalize(s) {
  if (!s || typeof s !== 'object') s = {};
  s.settings = Object.assign({
    targets: {},
    quranTarget: 2,
    charityTarget: 2,
    ramadanAuto: true,
    qada: null,   // قضاء رمضان: { n, since } — انظر core/seasons.js
    fitr: 0,      // آخر سنة هجرية أُخرجت فيها زكاة الفطر
    gender: null, // 'male' | 'female' — يُختار عند أول تشغيل
    theme: 'auto',
    palette: 'sakina',
  }, s.settings || {});
  // التذكيرات: التفضيلات تُزامَن مع الحساب (سجل ما أُرسل يبقى على الجهاز — انظر notify.js)
  s.settings.notify = Object.assign({ level: 'balanced', quietFrom: 23, cap: 6 }, s.settings.notify || {});
  s.settings.notify.types = Object.assign(
    { prayerTime: false, prayerLog: true, adhkar: true, nawafil: false, missed: true },
    s.settings.notify.types || {});
  s.days = s.days && typeof s.days === 'object' ? s.days : {};
  s.session = s.session && s.session.user ? s.session : null;
  if (!s.startDate) s.startDate = todayKey();
  // المزامنة: الأيام بانتظار الرفع، ووقت آخر تعديل للإعدادات
  s.pending = s.pending && typeof s.pending === 'object' ? s.pending : {};
  s.settingsU = Number(s.settingsU) || 0;
  s.pendingSettings = !!s.pendingSettings;
  s._sh = JSON.stringify([s.settings, s.startDate]);
  return s;
}
let S = load();

const settingsHash = () => JSON.stringify([S.settings, S.startDate]);

function save() {
  const h = settingsHash();
  if (h !== S._sh) {
    S._sh = h;
    if (S.session) { S.settingsU = Date.now(); S.pendingSettings = true; }
  }
  if (!writeKey(storeKey, S)) toast('تعذّر الحفظ على هذا الجهاز');
  if (S.session && typeof Sync !== 'undefined' && (S.pendingSettings || Object.keys(S.pending).length)
      && !['setup', 'offline', 'error'].includes(Sync.state.status)) {
    Sync.schedule();
  }
}

// يعلّم اليوم «بانتظار الرفع» (للحسابات المسجّلة فقط)
function markDirty(k) {
  EX_MEMO.clear();
  if (!S.session) return;
  if (S.days[k]) S.days[k].u = Date.now();
  S.pending[k] = 1;
}

const EMPTY_DAY = Object.freeze({ v: Object.freeze({}) });
const getDay = k => S.days[k] || EMPTY_DAY;
function editDay(k) {
  if (!S.days[k]) S.days[k] = { v: {} };
  if (k < S.startDate) S.startDate = k;
  return S.days[k];
}
function setVal(k, id, val) {
  const day = editDay(k);
  if (val === null || val === undefined || val === 0 || val === false || val === '') delete day.v[id];
  else day.v[id] = val;
  markDirty(k);
  cleanup(k);
  save();
}
/* ---------- التسجيل التلقائي من الأدوات (المسبحة، الأذكار، المصحف) ----------
 * العدد التلقائي يُضاف إلى ما في جدول اليوم ولا يستبدله، وما يكتبه المستخدم يدوياً يصبح عدد اليوم.
 * مصدر كل تسجيل (المسبحة، المصحف، يدوي، ووقت الأذكار) يُحفظ على هذا الجهاز لعرضه تحت البند فقط.
 */
const autoLogOn = () => S.settings.autoLog !== false;
const SRC_KEY = 'rafiq.autoSrc';
function srcAll() { try { return JSON.parse(localStorage.getItem(SRC_KEY)) || {}; } catch (e) { return {}; } }
function srcOf(k, id) { const o = srcAll(); return (o[k] && o[k][id]) || null; }
function noteSrc(k, id, from, at) {
  const o = srcAll();
  for (const d of Object.keys(o)) if (d < addDays(todayKey(), -7)) delete o[d];   // أسبوع يكفي
  const day = o[k] || (o[k] = {}), cur = day[id] || { s: [] };
  if (from === null) delete day[id];
  else {
    if (from && !cur.s.includes(from)) cur.s.push(from);
    if (at) cur.t = at;
    day[id] = cur;
  }
  try { localStorage.setItem(SRC_KEY, JSON.stringify(o)); } catch (e) { /* لا شيء */ }
}
// يضيف n (قد يكون سالباً للتراجع) إلى بند عدّاد أو صفحات. يعيد true إن سُجّل.
function addCount(k, id, n, from) {
  const it = BY_ID[id], day = getDay(k);
  if (!it || !n || !visibleOn(it, k)) return false;
  const v = day.v[id];
  if (it.type === 'counter') {
    const next = Math.max(0, ((v && v.n) || 0) + n);
    setVal(k, id, next ? { d: 1, n: next } : null);
  } else if (it.type === 'pages') {
    setVal(k, id, Math.max(0, Math.min(604, (Number(v) || 0) + n)));
  } else return false;
  if (n > 0) noteSrc(k, id, from);
  return true;
}
// رسالة سفلية بزر (مثل «تراجع»)؛ تختفي وحدها
function toastAction(msg, label, fn, ms = 5000) {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(msg)}</span><button type="button" class="toast-btn">${esc(label)}</button>`;
  el.classList.add('show', 'has-btn');
  el.querySelector('.toast-btn').onclick = () => { el.classList.remove('show'); fn(); };
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('show'), ms);
}
function cleanup(k) {
  if (S.session) return; // نُبقي اليوم الفارغ ليُرفع مسحه للخادم
  const d = S.days[k];
  if (d && !Object.keys(d.v).length && !d.excuse && !d.excuseOff && !d.travel && !d.r) delete S.days[k];
}

/* ============================================================
 * قواعد الحساب
 * ============================================================ */
// القواعد والمقاييس في core/scoring.js — هنا أغلفة رفيعة تمرّر لها حالة الحساب الحالية
const CATALOG = { DAILY, BY_ID, SECTIONS, PRAYERS };
// يُقرأ S عند كل استدعاء (يتبدّل عند تغيير الحساب)
// ذاكرة حال العذر لكل يوم (مسح ٣٠ يوماً لكل بند يُبطئ المؤشرات): تُفرَّغ مع كل تعديل وبعد كل مهمة
const EX_MEMO = new Map();
let exMemoQueued = false;
function exMemo() {
  if (!exMemoQueued) { exMemoQueued = true; queueMicrotask(() => { EX_MEMO.clear(); exMemoQueued = false; }); }
  return EX_MEMO;
}
const scoringCtx = () => ({ settings: S.settings, startDate: S.startDate, today: todayKey(), getDay, hijriMonth, hijri: hijriOf, catalog: CATALOG, excuseMemo: exMemo() });
const isTargeted = it => Scoring.isTargeted(scoringCtx(), it);
const isRamadan = k => Scoring.isRamadan(scoringCtx(), k);
const isFemale = () => Scoring.isFemale(scoringCtx());
// مع k: حال العذر الفعلية (تستمر وحدها من يوم لآخر حتى تُنهى) — انظر Scoring.excuseInfo
const hasExcuse = (day, k) => Scoring.hasExcuse(scoringCtx(), day, k);
const excuseInfo = k => Scoring.excuseInfo(scoringCtx(), k);
const excusedOut = (it, day, k) => Scoring.excusedOut(scoringCtx(), it, day, k);
const applicable = (it, day, k) => Scoring.applicable(scoringCtx(), it, day, k);
const visibleOn = (it, k) => Scoring.visibleOn(scoringCtx(), it, k);
const counts = (it, k, day) => Scoring.counts(scoringCtx(), it, k, day);
/* يوم الجمعة (للرجل غير المسافر): تتغيّر الأسماء والخيارات فقط، والبنود المخزّنة كما هي — انظر Scoring.isJumuah */
const isJumuah = (k, day) => Scoring.isJumuah(scoringCtx(), k, day);
const PRAYER_NAMES = { fajr: 'الفجر', duha: 'الضحى', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء' };
const prayerName = (pid, k = todayKey()) => pid === 'dhuhr' && isJumuah(k) ? 'الجمعة' : PRAYER_NAMES[pid];
const JUMUAH_NAMES = { dhuhr: 'صلاة الجمعة', dhuhr_pre: 'نافلة قبل الجمعة', dhuhr_post: 'سنة الجمعة البعدية' };
const JUMUAH_SUBS = { dhuhr_pre: 'ما تيسّر · لا تدخل في النسبة', dhuhr_post: 'أربع في المسجد، أو ركعتان في البيت' };
// قيم الخيارات هي نفسها (first/jamaa/alone/qada) فتبقى المؤشرات صحيحة؛ «صلّيتها ظهراً» لمن فاتته الجمعة
const JUMUAH_OPTS = { first: 'مع الخطبة', jamaa: 'أدركت الصلاة', alone: 'صلّيتها ظهراً', qada: 'قضاء' };
const itemName = (it, k) => (isJumuah(k) && JUMUAH_NAMES[it.id]) || it.name;
const secName = (sec, k) => sec.id === 'dhuhr' && isJumuah(k) ? 'الجمعة' : sec.name;
const isDone = (it, v) => Scoring.isDone(scoringCtx(), it, v);
const dayProgress = k => Scoring.dayProgress(scoringCtx(), k);
const inRange = k => Scoring.inRange(scoringCtx(), k);
const activeKeys = keys => Scoring.activeKeys(scoringCtx(), keys);
const itemRate = (it, keys) => Scoring.itemRate(scoringCtx(), it, keys);
const overallRate = keys => Scoring.overallRate(scoringCtx(), keys);
const prayerStats = keys => Scoring.prayerStats(scoringCtx(), keys);
const sumTimes = (id, keys) => Scoring.sumTimes(scoringCtx(), id, keys);
const quranStats = keys => Scoring.quranStats(scoringCtx(), keys);
const loggedDays = keys => Scoring.loggedDays(scoringCtx(), keys);
const sectionRates = keys => Scoring.sectionRates(scoringCtx(), keys);
const weekdayRates = keys => Scoring.weekdayRates(scoringCtx(), keys);

/* ---------- الفترات: يوم / أسبوع / شهر (ميلادي) — أسماء العرض؛ الحساب في core/dates.js ---------- */
const PERIODS = {
  day: { name: 'يوم', prevName: 'اليوم السابق', thisName: 'هذا اليوم', current: 'اليوم', history: 7 },
  week: { name: 'أسبوع', prevName: 'الأسبوع السابق', thisName: 'هذا الأسبوع', current: 'الأسبوع الحالي', history: 4 },
  month: { name: 'شهر', prevName: 'الشهر السابق', thisName: 'هذا الشهر', current: 'الشهر الحالي', history: 6 },
};

/* ============================================================
 * الحالة والعرض
 * ============================================================ */
let view = 'today';
// authLost: انقطع ربط الحساب بالخادم (لا خروج من التطبيق)؛ manualSignOut: الخروج بزر المستخدم وحده
let authLost = false, manualSignOut = false;
let cur = todayKey();
let statsPeriod = 'week';                 // فترة المؤشرات: day | week | month
let pk = weekStart(todayKey());           // بداية الفترة المعروضة

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// إخفاء النسب لمن يريد (الإعدادات ← الأوضاع): تبقى الأشرطة وتختفي الأرقام
const hidePct = () => !!S.settings.hidePct;
const pct = r => (hidePct() ? '' : r === null ? '—' : Math.round(r * 100) + '%');
const TICK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"/></svg>';

function render() {
  EX_MEMO.clear();
  document.querySelectorAll('.tab').forEach(b => {
    if (b.dataset.view === (view === 'about' || view === 'changes' ? 'settings' : view)) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  const main = $('#main');
  const onboarding = !S.session || !S.settings.gender || !S.settings.locationSet;
  document.body.classList.toggle('onboarding', onboarding);
  if (!S.session && !introState.seen && authState.step !== 'recover') { document.body.classList.add('onboarding'); main.innerHTML = renderIntro(); return; }
  if (!S.session || authState.step === 'recover' || (authState.reauth && authLost)) { document.body.classList.add('onboarding'); main.innerHTML = renderAuth(); afterAuthRender(); return; }
  if (!S.settings.gender) { main.innerHTML = renderWelcome(); return; }
  if (!S.settings.locationSet) { main.innerHTML = renderLocationStep(); return; }
  main.innerHTML = honorifics(view === 'today' ? renderToday() : view === 'stats' ? renderStats() : view === 'profile' ? renderProfile()
    : view === 'about' && typeof renderAboutApp === 'function' ? renderAboutApp() : view === 'changes' && typeof renderChanges === 'function' ? renderChanges()
    : view === 'tools' && typeof renderTools === 'function' ? renderTools() : renderSettings());
  if (view === 'settings') foldPanels(main);
  if (typeof syncToolsDot === 'function') syncToolsDot();
  if (typeof maybeWhatsNew === 'function') maybeWhatsNew();
}

// يلفّ رموز التعظيم (ﷺ ﷻ...) في النصوص فقط — لا داخل الوسوم أو الخصائص — ليظهر بخط يدعمها
const honorifics = html => html.replace(/>([^<]*)</g, (m, t) => '>' + t.replace(/([ﷰ-﷿])/g, '<span class="saw">$1</span>') + '<');

// الآية بنص مجمع الملك فهد (data/quran.json، المطففين 26 — الجزء بعد علامة الوقف)، وتُعرض بخطه
const MOTTO_AYAH = 'وَفِي ذَٰلِكَ فَلۡيَتَنَافَسِ ٱلۡمُتَنَٰفِسُونَ';

// رمز رفيق (من دليل الهوية brand/rafiq-mark.js): الرفيق بلون الحبر، وأنت واليدان بالذهبي
const BRAND_SYMBOL = `<svg viewBox="0 0 120 120" role="img" aria-label="رفيق">
  <circle cx="80" cy="52" r="10.5" fill="currentColor"/>
  <path d="M80 71 V110" stroke="currentColor" stroke-width="15" stroke-linecap="round"/>
  <path d="M87.5 76 C99 56 93 31 60 10" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round"/>
  <circle cx="40" cy="60" r="9" fill="#C9A227"/>
  <path d="M40 77 V110" stroke="#C9A227" stroke-width="13" stroke-linecap="round"/>
  <path d="M33.5 81 C21 57 27 31 60 10" fill="none" stroke="#C9A227" stroke-width="7" stroke-linecap="round"/>
  <circle cx="60" cy="10" r="6.5" fill="#C9A227"/></svg>`;

/* ---------- تسجيل الدخول ---------- */
const PROVIDER_NAMES = { apple: 'Apple', google: 'Google', azure: 'Microsoft', email: 'البريد الإلكتروني', phone: 'رقم الهاتف' };
const COUNTRIES = [
  ['+20', 'مصر'], ['+966', 'السعودية'], ['+971', 'الإمارات'], ['+965', 'الكويت'], ['+974', 'قطر'],
  ['+973', 'البحرين'], ['+968', 'عُمان'], ['+962', 'الأردن'], ['+961', 'لبنان'], ['+964', 'العراق'],
  ['+970', 'فلسطين'], ['+963', 'سوريا'], ['+967', 'اليمن'], ['+249', 'السودان'], ['+218', 'ليبيا'],
  ['+212', 'المغرب'], ['+213', 'الجزائر'], ['+216', 'تونس'], ['+90', 'تركيا'], ['+60', 'ماليزيا'],
  ['+62', 'إندونيسيا'], ['+92', 'باكستان'], ['+44', 'المملكة المتحدة'], ['+49', 'ألمانيا'],
  ['+33', 'فرنسا'], ['+1', 'أمريكا / كندا'],
];
const ICONS = {
  apple: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"/></svg>',
  google: '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>',
  azure: '<svg viewBox="0 0 21 21" aria-hidden="true"><rect x="1" y="1" width="9" height="9" fill="#F25022"/><rect x="11" y="1" width="9" height="9" fill="#7FBA00"/><rect x="1" y="11" width="9" height="9" fill="#00A4EF"/><rect x="11" y="11" width="9" height="9" fill="#FFB900"/></svg>',
};

const authState = { tab: 'email', mode: 'signin', step: 'form', email: '', cc: '+20', phone: '', error: '', busy: '', resendAt: 0, signupGender: '', signupFirst: '', signupLast: '' };

/* ---------- شاشات الترحيب (أول تشغيل فقط) ---------- */
const INTRO_KEY = 'rafiq.introSeen';
const introState = { step: 0, dir: 'next', seen: (() => { try { return localStorage.getItem(INTRO_KEY) === '1'; } catch (e) { return false; } })() };

function finishIntro(mode) {
  introState.seen = true;
  try { localStorage.setItem(INTRO_KEY, '1'); } catch (e) { /* تكفي الجلسة الحالية */ }
  Object.assign(authState, { tab: 'email', mode: mode || 'signin', step: 'form', error: '' });
  render();
  window.scrollTo(0, 0);
}

// رسومات الشرائح: مصغّرات من واجهة التطبيق نفسه بألوان اللوحة الحالية
const INTRO_ART = [
  // ١) جدول اليوم
  `<div class="ia-card">
     <div class="ia-row"><span>صلاة الفجر</span><i class="on"></i></div>
     <div class="ia-row"><span>أذكار الصباح</span><i class="on"></i></div>
     <div class="ia-row"><span>سنة الظهر</span><i class="on"></i></div>
     <div class="ia-row"><span>الورد القرآني</span><i></i></div>
   </div>`,
  // ٢) مؤشرات الأسبوع
  `<div class="ia-hero">
     <svg viewBox="0 0 60 60" class="ia-ring"><circle cx="30" cy="30" r="24" class="t"/><circle cx="30" cy="30" r="24" class="b" stroke-dasharray="150.8" stroke-dashoffset="40"/></svg>
     <div><b>الالتزام 74%</b><span>↑ 12 عن الأسبوع الماضي</span></div>
   </div>
   <div class="ia-bars">${[46, 62, 38, 80, 70, 88, 74].map((h, i) => `<i style="height:${h}%"${i === 6 ? ' class="on"' : ''}></i>`).join('')}</div>`,
  // ٣) الرفيق — الرمز يُرسم: الشخصان، ثم الذراعان ترتفعان وتلتقيان، ثم تنبض اليدان
  `<div class="ia-symbol"><svg viewBox="0 0 120 120" role="img" aria-label="رفيق">
     <g class="fig fig-a"><circle cx="80" cy="52" r="10.5" fill="currentColor"/><path d="M80 71 V110" stroke="currentColor" stroke-width="15" stroke-linecap="round"/></g>
     <g class="fig fig-b"><circle cx="40" cy="60" r="9" fill="#C9A227"/><path d="M40 77 V110" stroke="#C9A227" stroke-width="13" stroke-linecap="round"/></g>
     <path class="arm arm-a" pathLength="1" d="M87.5 76 C99 56 93 31 60 10" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round"/>
     <path class="arm arm-b" pathLength="1" d="M33.5 81 C21 57 27 31 60 10" fill="none" stroke="#C9A227" stroke-width="7" stroke-linecap="round"/>
     <circle class="hands" cx="60" cy="10" r="6.5" fill="#C9A227"/></svg></div>`,
];
const INTRO_SLIDES = [
  ['حاسِب نفسك كل يوم', 'سجّل عباداتك بضغطة واحدة، بثقة كاملة وبلا رقابة — بينك وبين الله.'],
  ['اعرف نفسك كل أسبوع', 'مؤشرات واضحة تريك ما تحسّن وما تراجع، وعلى ماذا تركّز — برفقٍ وبلا لوم.'],
  ['رفيقٌ يأخذ بيدك', 'يراعي أعذارك وسفرك ورمضان، ويحفظ خصوصيتك كاملة: مؤشراتك لك وحدك.'],
];

function renderIntro() {
  const i = introState.step, last = i === INTRO_SLIDES.length - 1;
  const [title, text] = INTRO_SLIDES[i];
  return `
  <section class="intro" aria-roledescription="شاشات الترحيب">
    <div class="intro-top">
      <span class="intro-count">${i + 1} / ${INTRO_SLIDES.length}</span>
      <button class="link-btn" data-act="intro-skip">تخطي</button>
    </div>
    <div class="intro-slide" id="introSlide" data-dir="${introState.dir}" data-step="${i}" aria-live="polite">
      <div class="intro-art">${INTRO_ART[i]}</div>
      <h1 class="large-title">${title}</h1>
      <p class="subtitle">${text}</p>
    </div>
    <div class="intro-dots" role="tablist" aria-label="الشرائح">
      ${INTRO_SLIDES.map((_, k) => `<button class="${k === i ? 'on' : ''}" data-act="intro-go" data-i="${k}" role="tab" aria-selected="${k === i}" aria-label="الشريحة ${k + 1}"></button>`).join('')}
    </div>
    <div class="intro-actions">
      <button class="primary" data-act="${last ? 'intro-start' : 'intro-next'}">${last ? 'ابدأ الآن' : 'التالي'}</button>
      <button class="intro-secondary" data-act="intro-signin">لديك حساب؟ <b>تسجيل الدخول</b></button>
    </div>
  </section>`;
}

// السحب بين الشرائح (في الواجهة العربية: السحب يميناً = التالي)
(() => {
  let x0 = null, y0 = null;
  document.addEventListener('touchstart', e => {
    if (!e.target.closest('.intro')) return;
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
  }, { passive: true });
  document.addEventListener('touchend', e => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    x0 = null;
    if (Math.abs(dx) < 45 || Math.abs(dx) < Math.abs(dy)) return;
    const n = INTRO_SLIDES.length, to = Math.max(0, Math.min(n - 1, introState.step + (dx > 0 ? 1 : -1)));
    if (to === introState.step) return;
    introState.dir = to > introState.step ? 'next' : 'prev';
    introState.step = to;
    render();
  }, { passive: true });
})();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function renderAuth() {
  const a = authState;
  const busy = !!a.busy;
  const dis = busy ? 'disabled' : '';
  const err = a.error ? `<div class="form-error" role="alert">${esc(a.error)}</div>` : '';
  const demo = Auth.demo
    ? `<p class="demo-note">نسخة تجريبية: لا يتم التحقق من أي حساب فعلي بعد.${a.tab === 'phone' ? ' أي رمز من 6 أرقام يعمل.' : ''}</p>`
    : '';

  if (a.step === 'confirm') {
    return `
    <section class="auth">
      <div class="welcome-mark" aria-hidden="true">${BRAND_SYMBOL}</div>
      <h1 class="large-title">تحقق من بريدك</h1>
      <p class="subtitle">أرسلنا رابط تأكيد إلى <span dir="ltr">${esc(a.email)}</span>. افتح الرابط من هذا الجهاز وسيُفتح رفيق وأنت مسجّل الدخول.</p>
      <div class="panel">
        ${err}
        <button class="primary" type="button" data-act="confirm-resend" ${dis}>${a.busy === 'resend' ? 'جارٍ الإرسال…' : 'إعادة إرسال الرابط'}</button>
        <div class="auth-links"><button type="button" class="link-btn" data-act="otp-back" ${dis}>العودة لتسجيل الدخول</button></div>
      </div>
      <p class="terms">لم تجد الرسالة؟ راجع مجلد الرسائل غير المرغوب فيها.</p>
    </section>`;
  }

  if (a.step === 'recover') {
    return `
    <section class="auth">
      <div class="welcome-mark" aria-hidden="true">${BRAND_SYMBOL}</div>
      <h1 class="large-title">كلمة مرور جديدة</h1>
      <p class="subtitle">اختر كلمة مرور جديدة لحسابك.</p>
      <form class="panel" data-form="recover" novalidate>
        ${err}
        <label class="field"><span>كلمة المرور الجديدة</span>
          <input class="text-input" id="newPass" type="password" dir="ltr" autocomplete="new-password" placeholder="8 أحرف على الأقل" ${dis}></label>
        <label class="field"><span>تأكيد كلمة المرور</span>
          <input class="text-input" id="newPass2" type="password" dir="ltr" autocomplete="new-password" placeholder="أعد كتابة كلمة المرور" ${dis}></label>
        <button class="primary" type="submit" ${dis}>${a.busy === 'recover' ? 'جارٍ الحفظ…' : 'حفظ كلمة المرور'}</button>
      </form>
    </section>`;
  }

  if (a.step === 'otp') {
    const wait = Math.max(0, Math.ceil((a.resendAt - Date.now()) / 1000));
    return `
    <section class="auth">
      <div class="welcome-mark" aria-hidden="true">${BRAND_SYMBOL}</div>
      <h1 class="large-title">أدخل الرمز</h1>
      <p class="subtitle">أرسلنا رمزاً من 6 أرقام إلى <span dir="ltr">${esc(a.cc + ' ' + a.phone)}</span></p>
      <form class="panel" data-form="otp" novalidate>
        ${err}
        <input class="text-input otp-input" id="otp" type="text" inputmode="numeric" autocomplete="one-time-code"
          maxlength="6" placeholder="••••••" aria-label="رمز التحقق" ${dis}>
        <button class="primary" type="submit" ${dis}>${a.busy === 'otp' ? 'جارٍ التحقق…' : 'تأكيد'}</button>
        <div class="auth-links">
          <button type="button" class="link-btn" data-act="otp-back">تغيير الرقم</button>
          <button type="button" class="link-btn" id="resendBtn" data-act="otp-resend" ${wait || busy ? 'disabled' : ''}>${wait ? `إعادة الإرسال بعد ${wait} ث` : 'إعادة إرسال الرمز'}</button>
        </div>
      </form>
      ${demo}
    </section>`;
  }

  // Apple مستبعد من الاختيارات ما دام غير مفعّل في Supabase (يحتاج عضوية Apple Developer المدفوعة)، ويظهر وحده عند تفعيله
  const providers = [['apple', 'المتابعة باستخدام Apple'], ['google', 'المتابعة باستخدام Google'], ['azure', 'المتابعة باستخدام Microsoft']]
    .filter(([id]) => id !== 'apple' || Auth.enabled.apple)
    .map(([id, label]) => {
      // لا نقول «غير مفعّل بعد» قبل أن نعرف حالته فعلاً (أول فتح، قبل رد الخادم)
      const off = Auth.known && !Auth.enabled[id];
      return `<button class="oauth-btn ${id}${off ? ' soon' : ''}" data-act="auth-provider" data-val="${id}" ${dis}>
        ${ICONS[id]}<span>${a.busy === id ? 'جارٍ الاتصال…' : label}</span>${off ? '<small>غير مفعّل بعد</small>' : ''}</button>`;
    }).join('');

  const AF_IC = {
    mail: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path d="m4.5 7 7.5 6 7.5-6"/></svg>',
    lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="9.5" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg>',
    eye: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/></svg>',
    phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/></svg>',
  };
  const passField = (id, label, auto, ph, extra = '') => `<div class="field af">
      <span class="af-label"><label for="${id}">${label}</label>${extra}</span>
      <span class="af-input">${AF_IC.lock}
        <input class="text-input" id="${id}" type="password" dir="ltr" autocomplete="${auto}" placeholder="${ph}" value="${id === 'authPass' ? esc(authPassDraft) : ''}" ${dis}>
        <button type="button" class="af-eye" data-act="auth-eye" data-val="${id}" aria-label="إظهار كلمة المرور" aria-pressed="false">${AF_IC.eye}</button>
      </span></div>`;
  // الدخول برقم الهاتف موقوف حالياً: البريد فقط (الكود باقٍ لإعادته لاحقاً بإظهار الرابط)
  const PHONE_LOGIN = false;
  if (!PHONE_LOGIN) a.tab = 'email';
  const methodSwitch = !PHONE_LOGIN ? '' : a.tab === 'email'
    ? `<button type="button" class="auth-switch" data-act="auth-tab" data-val="phone" ${dis}>${AF_IC.phone}الدخول برقم الهاتف</button>`
    : `<button type="button" class="auth-switch" data-act="auth-tab" data-val="email" ${dis}>${AF_IC.mail}الدخول بالبريد الإلكتروني</button>`;

  let form;
  if (a.tab === 'email') {
    const signup = a.mode === 'signup';
    form = `
    <form class="panel auth-card" data-form="email" novalidate>
      <div class="auth-modes" role="tablist" aria-label="نوع العملية">
        <button type="button" role="tab" data-act="auth-mode" data-val="signin" aria-selected="${!signup}" aria-pressed="${!signup}" ${dis}>تسجيل الدخول</button>
        <button type="button" role="tab" data-act="auth-mode" data-val="signup" aria-selected="${signup}" aria-pressed="${signup}" ${dis}>حساب جديد</button>
      </div>
      ${err}
      ${signup ? `<label class="field"><span>اسمك</span>
        <input class="text-input" id="authName" type="text" autocomplete="name" maxlength="40" placeholder="مثال: أحمد" value="${esc([a.signupFirst, a.signupLast].filter(Boolean).join(' '))}" ${dis}></label>` : ''}
      <div class="field af">
        <span class="af-label"><label for="authEmail">البريد الإلكتروني</label></span>
        <span class="af-input">${AF_IC.mail}
          <input class="text-input" id="authEmail" type="email" dir="ltr" autocomplete="email" inputmode="email"
            placeholder="اكتب بريدك الإلكتروني" value="${esc(a.email)}" ${dis}></span></div>
      ${passField('authPass', 'كلمة المرور', signup ? 'new-password' : 'current-password', signup ? '8 أحرف على الأقل' : 'اكتب كلمة المرور',
        signup ? '' : `<button type="button" class="link-btn af-forgot" data-act="auth-forgot" ${dis}>نسيت كلمة المرور؟</button>`)}
      <button class="primary auth-submit" type="submit" ${dis}>${a.busy === 'email' ? 'لحظة…' : signup ? 'إنشاء الحساب' : 'تسجيل الدخول'}</button>
      ${methodSwitch}
    </form>`;
  } else {
    form = `
    <form class="panel auth-card" data-form="phone" novalidate>
      <div class="auth-modes single"><button type="button" aria-pressed="true" tabindex="-1">الدخول برقم الهاتف</button></div>
      ${err}
      <label class="field"><span>رقم الهاتف</span>
        <span class="phone-row" dir="ltr">
          <select id="authCc" aria-label="رمز الدولة" ${dis}>
            ${COUNTRIES.map(([c, n]) => `<option value="${c}" ${a.cc === c ? 'selected' : ''}>${c} ${n}</option>`).join('')}
          </select>
          <input class="text-input" id="authPhone" type="tel" inputmode="tel" autocomplete="tel-national"
            placeholder="10 1234 5678" value="${esc(a.phone)}" ${dis}>
        </span></label>
      <button class="primary" type="submit" ${dis || (Auth.enabled.phone ? '' : 'disabled')}>${a.busy === 'phone' ? 'جارٍ الإرسال…' : 'إرسال رمز التحقق'}</button>
      <p class="note" style="margin-top:10px">${Auth.enabled.phone ? 'سنرسل رسالة نصية فيها رمز من 6 أرقام.' : 'الدخول برقم الهاتف غير مفعّل بعد. استخدم البريد الإلكتروني حالياً.'}</p>
      ${methodSwitch}
    </form>`;
  }

  return `
  <section class="auth">
    <div class="welcome-mark" aria-hidden="true">${BRAND_SYMBOL}</div>
    <h1 class="large-title">أهلاً بك في رفيق</h1>
    <p class="subtitle">${authState.reauth && authLost ? 'أعد إدخال كلمة المرور لاستئناف المزامنة. سجلاتك محفوظة على هذا الجهاز.' : 'رفيقك في محاسبة النفس كل يوم. سجّل دخولك أو أنشئ حساباً جديداً.'}</p>
    ${authState.reauth && authLost ? '<p style="text-align:center;margin:-4px 0 12px"><button class="link-btn" type="button" data-act="reauth-cancel">رجوع إلى التطبيق</button></p>' : ''}
    <p class="ayah" lang="ar">﴿${MOTTO_AYAH}﴾<span class="ref">سورة المطففين: ٢٦</span></p>
    ${form}
    <div class="divider"><span>أو</span></div>
    <div class="oauth">${providers}</div>
    <p class="terms">بالمتابعة فإنك توافق على <a href="terms.html">شروط الاستخدام</a> و<a href="privacy.html">سياسة الخصوصية</a>.</p>
    ${demo}
  </section>`;
}

// عدّاد «إعادة الإرسال» في شاشة الرمز
function afterAuthRender() {
  clearInterval(afterAuthRender._t);
  if (authState.step !== 'otp') return;
  afterAuthRender._t = setInterval(() => {
    const btn = document.getElementById('resendBtn');
    if (!btn) { clearInterval(afterAuthRender._t); return; }
    const wait = Math.max(0, Math.ceil((authState.resendAt - Date.now()) / 1000));
    btn.disabled = wait > 0 || !!authState.busy;
    btn.textContent = wait ? `إعادة الإرسال بعد ${wait} ث` : 'إعادة إرسال الرمز';
    if (!wait) clearInterval(afterAuthRender._t);
  }, 1000);
}

// كلمة المرور المكتوبة تبقى في الذاكرة فقط بين رسائل الخطأ (لا تُحفظ)، حتى لا يعيد المستخدم كتابتها
let authPassDraft = '';
function authFail(msg) {
  authState.busy = '';
  authState.error = msg;
  render();
}

function signedIn(user) {
  authPassDraft = '';
  authLost = false;
  authState.reauth = false;
  if (storeKey !== userKey(user.id)) switchToUser(user);
  const prev = S.session && S.session.user && S.session.user.id === user.id ? S.session.user : null;
  S.session = { user: { ...user, name: user.name || (prev && prev.name) || '' }, at: Date.now() };
  if (user.gender && !S.settings.gender) S.settings.gender = user.gender;
  save();
  Object.assign(authState, { step: 'form', error: '', busy: '' });
  view = 'today';
  cur = todayKey();
  render();
  window.scrollTo(0, 0);
  Sync.start();
}

const AUTH_ERRORS = {
  invalid_credentials: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
  email_not_confirmed: 'أكّد بريدك الإلكتروني أولاً من الرابط الذي أرسلناه لك.',
  user_exists: 'هذا البريد مسجّل بالفعل. سجّل الدخول أو استخدم «نسيت كلمة المرور».',
  weak_password: 'كلمة المرور ضعيفة. اختر كلمة أطول تجمع حروفاً وأرقاماً.',
  email_not_authorized: 'لا يمكن الإرسال لهذا البريد حالياً: خدمة البريد الافتراضية في Supabase ترسل لأعضاء المشروع فقط.',
  invalid_otp: 'الرمز غير صحيح أو انتهت صلاحيته. حاول مرة أخرى.',
  not_enabled: 'هذه الطريقة غير مفعّلة بعد. استخدم البريد الإلكتروني حالياً.',
  rate_limit: 'محاولات كثيرة في وقت قصير. انتظر قليلاً ثم حاول مرة أخرى.',
  network: 'تعذّر الاتصال بالخادم. تأكد من الإنترنت وحاول مرة أخرى.',
  unknown: 'تعذّر إتمام العملية. حاول مرة أخرى.',
};

async function runAuth(kind, fn) {
  authState.busy = kind;
  authState.error = '';
  render();
  try {
    await fn();
  } catch (err) {
    authFail(AUTH_ERRORS[err && err.message] || AUTH_ERRORS.unknown);
  }
}

document.addEventListener('submit', e => {
  const form = e.target.closest('[data-form]');
  if (!form) return;
  e.preventDefault();
  const a = authState;
  if (a.busy) return;

  if (form.dataset.form === 'email') {
    const email = $('#authEmail').value.trim();
    const pass = $('#authPass').value;
    authPassDraft = pass;
    a.email = email;
    if (!EMAIL_RE.test(email)) return authFail('اكتب بريداً إلكترونياً صحيحاً.');
    if (a.mode === 'signup') {
      if (pass.length < 8) return authFail('كلمة المرور يجب أن تكون 8 أحرف على الأقل.');
      const parts = ($('#authName').value || '').trim().split(/\s+/).filter(Boolean);
      a.signupFirst = (parts[0] || '').slice(0, 24); a.signupLast = parts.slice(1).join(' ').slice(0, 24);
      if (a.signupFirst.length < 2) { authFail('اكتب اسمك (حرفان على الأقل).'); const n = $('#authName'); if (n) n.focus(); return; }
      if (Auth.setRemember) Auth.setRemember(true);
      return runAuth('email', async () => {
        const res = await Auth.signUpEmail(email, pass, { firstName: a.signupFirst, lastName: a.signupLast });
        if (res.user) return signedIn(res.user);
        Object.assign(a, { step: 'confirm', busy: '' });
        render();
      });
    }
    if (!pass) return authFail('اكتب كلمة المرور.');
    return runAuth('email', async () => signedIn(await Auth.signInEmail(email, pass)));
  }

  if (form.dataset.form === 'phone') {
    a.cc = $('#authCc').value;
    a.phone = $('#authPhone').value.replace(/[^\d]/g, '').replace(/^0+/, '');
    if (a.phone.length < 7 || a.phone.length > 13) return authFail('اكتب رقم هاتف صحيحاً بدون رمز الدولة.');
    return runAuth('phone', async () => {
      await Auth.sendPhoneOtp(a.cc + a.phone);
      Object.assign(a, { step: 'otp', busy: '', resendAt: Date.now() + 30000 });
      render();
      const otp = $('#otp');
      if (otp) otp.focus();
    });
  }

  if (form.dataset.form === 'recover') {
    const pass = $('#newPass').value;
    if (pass.length < 8) return authFail('كلمة المرور يجب أن تكون 8 أحرف على الأقل.');
    if (pass !== $('#newPass2').value) return authFail('كلمتا المرور غير متطابقتين.');
    return runAuth('recover', async () => {
      await Auth.updatePassword(pass);
      Object.assign(a, { step: 'form', busy: '', error: '' });
      render();
      toast('تم تغيير كلمة المرور');
    });
  }

  if (form.dataset.form === 'otp') {
    const token = $('#otp').value.replace(/\D/g, '');
    if (token.length !== 6) return authFail('الرمز مكوّن من 6 أرقام.');
    return runAuth('otp', async () => signedIn(await Auth.verifyPhoneOtp(a.cc + a.phone, token)));
  }
});

/* ---------- إكمال الملف (أول تشغيل) ---------- */
function renderWelcome() {
  return `
  <section class="welcome">
    <div class="welcome-mark" aria-hidden="true">${BRAND_SYMBOL}</div>
    <h1 class="large-title">أكمل ملفك</h1>
    <p class="subtitle">خطوة واحدة ونبدأ.</p>
    <div class="panel">
      <h3>الاسم</h3>
      ${nameFields('welcome', nameParts(S.session.user).first, nameParts(S.session.user).last)}
    </div>
    <div class="panel">
      <h3>نوع الحساب</h3>
      <p class="note">لنُظهر لك البنود والخيارات المناسبة. يمكنك تغييره لاحقاً من الإعدادات، ولا يراه أحد.</p>
      <div class="welcome-choices">
        <button class="choice" data-act="gender" data-val="male">ذكر</button>
        <button class="choice" data-act="gender" data-val="female">أنثى</button>
      </div>
    </div>
  </section>`;
}

/* ---------- اليوم ---------- */
function renderToday() {
  const k = cur, t = todayKey(), day = getDay(k);
  const p = dayProgress(k);
  const ratio = p.total ? p.done / p.total : 0;
  const C = 2 * Math.PI * 30;
  const rel = k === t ? 'اليوم' : k === addDays(t, -1) ? 'أمس' : '';
  const ram = isRamadan(k);


  const ex = excuseInfo(k);
  let modeNote = '';
  if (ex.on) modeNote = '';   // شريط أيام العذر أعلى الصفحة يغني عن الملاحظة
  else if (day.travel) modeNote = 'السفر: السنن الرواتب خارج النسبة اليوم (عدا سنة الفجر، والوتر باقٍ).';

  const sections = SECTIONS.map(sec => {
    // في أيام العذر ما رُفع عنها لا يظهر أصلاً (لا يُمسح ما سُجّل فيه، ويعود بانتهاء العذر)
    const items = sec.items.filter(it => visibleOn(it, k) && !excusedOut(it, day, k) && (sec.id !== 'qada' || (typeof qadaShown === 'function' && qadaShown(k, day))));
    if (!items.length) return '';
    let head;
    if (sec.good) {
      head = `<h2>${secName(sec, k)}<span class="hint">لا تدخل في النسبة</span></h2>`;
    } else {
      const c = items.filter(it => counts(it, k, day));
      const d = c.filter(it => isDone(it, day.v[it.id])).length;
      head = `<h2>${secName(sec, k)}</h2><span>${c.length ? `${d} / ${c.length}` : ''}</span>`;
    }
    return `<section class="section"><div class="section-head">${head}</div>
      <div class="cards">${items.map(it => cardHTML(it, day, k)).join('')}</div></section>`;
  }).join('');

  const weekday = FMT_WEEKDAY ? FMT_WEEKDAY.format(dateOf(k)) : k;
  const dateLabel = `${rel ? rel + ' · ' : ''}${weekday} ${fmt(FMT_SHORT, k)}`;
  const who = S.session ? addressName(S.session.user) : '';
  const pct = Math.round(ratio * 100);

  // جملة تشجيع هادئة حسب الإنجاز — بلا لوم
  let cheer;
  if (ex.on) cheer = p.total ? `من أذكارك وأعمالك اليوم. ${p.done ? 'تقبّل الله منكِ.' : 'الذكر لا ينقطع، والقليل الدائم خير.'}` : 'لا بنود محسوبة اليوم، ويبقى لكِ الذكر والدعاء.';
  else if (!p.total) cheer = 'لا توجد بنود مستهدفة اليوم';
  else if (p.done === 0) cheer = k === t ? 'ابدأ يومك بما تيسّر، والقليل الدائم خير.' : 'لم يُسجَّل شيء لهذا اليوم بعد.';
  else if (ratio < 0.5) cheer = 'خطوة بخطوة، ولكل عملٍ أجره.';
  else if (ratio < 1) cheer = 'أحسنت، أوشكت على إتمام يومك.';
  else cheer = 'أتممت يومك — تقبّل الله منك.';

  // الصلوات الخمس في نظرة واحدة
  const PRAYER_SHORT = { ...PRAYER_NAMES, dhuhr: prayerName('dhuhr', k) };
  const excused = ex.on;
  const prayed = PRAYERS.filter(pid => day.v[pid]).length;
  // خط الصلوات: المنقضية بلون، والتي عليها الدور مميّزة، والقادمة باهتة — والمسجّلة ذهبية
  const tl = prayerTimeline(k);
  if (k === t) lastCurrentPrayer = tl.current;
  const idxOf = pid => PRAYERS.indexOf(pid);
  // مقاطع بين الأيقونات فقط، كل مقطع يمتلئ بالوقت المنقضي بين الصلاتين
  const fills = segmentFills(k, tl);
  const slot = 100 / tl.rail.length;
  const segments = fills.map((f, i) => `<span class="hp-seg" style="inset-inline-start:calc(${((i + 0.5) * slot).toFixed(3)}% + var(--pd) / 2 + 3px)" aria-hidden="true"><i style="width:${(f * 100).toFixed(1)}%"></i></span>`).join('');
  const prayerDots = tl.rail.map(pid => {
    const v = day.v[pid];
    const isDuha = pid === 'duha';
    const timeState = tl.state[pid] || 'none';
    const done = isDuha ? isDone(BY_ID.duha, v) : !!v;
    const rec = excused ? 'off' : v === 'qada' ? 'qada' : done ? 'on' : '';
    const tm = tl.times[pid] && FMT_TIME ? FMT_TIME.format(tl.times[pid]) : '';
    const timeTxt = { past: 'انتهى وقتها', now: 'حان وقتها الآن', next: 'أقرب صلاة قادمة', up: 'لم يحن وقتها' }[timeState] || '';
    const recTxt = excused ? 'معذور' : v === 'qada' ? 'قضاء' : isDuha ? (v ? `${v} ركعات` : 'لم تُسجّل') : v ? 'سُجّلت' : 'لم تُسجّل';
    return `<button class="pd t-${timeState} ${rec}" ${excused ? 'tabindex="-1"' : `data-act="jump-card" data-id="${pid}"`} aria-label="${PRAYER_SHORT[pid]}${tm ? ' ' + tm : ''}: ${[timeTxt, recTxt].filter(Boolean).join('، ')}">
      <i>${prayerIcon(pid)}</i><span>${PRAYER_SHORT[pid]}</span>${tm ? `<small>${tm}</small>` : ''}</button>`;
  }).join('');
  return `
  ${authLost && k === t ? `<button class="reauth-bar" data-act="reauth"><b>المزامنة متوقفة</b><span>سجلاتك محفوظة على الجهاز — اضغط لإعادة ربط حسابك</span></button>` : ''}
  <header class="day-head">
    <div class="topbar">
      <button class="circle-btn" data-act="day" data-delta="-1" aria-label="اليوم السابق">›</button>
      <button class="date-pill${k !== t ? ' past' : ''}" data-act="cal-open" aria-haspopup="dialog" aria-label="اختيار التاريخ: ${esc(dateLabel)}">
        <span>${rel ? `${esc(rel)} · <i class="dp-wd">${esc(weekday)} </i>` : `${esc(weekday)} `}${esc(fmt(FMT_SHORT, k))}</span>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>
      </button>
      <button class="circle-btn" data-act="day" data-delta="1" aria-label="اليوم التالي" ${k >= t ? 'disabled' : ''}>‹</button>
    </div>
    <h1 class="large-title greet-title">السلام عليكم${who ? `، <span class="who">${esc(who)}</span>` : ''}</h1>
    <p class="subtitle">${esc(fmt(FMT_HIJRI, k))}</p>
    ${excuseBarHTML(k, ex)}

    <div class="hero">
      <div class="hero-top">
        <div class="ring${hidePct() ? ' no-pct' : ''}" role="img" aria-label="${hidePct() ? 'تقدم اليوم' : `تقدم اليوم ${pct}%`}">
          <svg viewBox="0 0 72 72"><circle class="track" cx="36" cy="36" r="30"/>
            <circle class="bar" cx="36" cy="36" r="30" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - ratio)}"/></svg>
          <b>${!p.total ? '—' : hidePct() ? (pct >= 100 ? '✓' : '') : `${pct}%`}</b>
        </div>
        <div class="hero-text">
          <strong>${hidePct() ? 'يومك مع الله' : p.total ? `${ex.on ? 'أنجزتِ' : 'أنجزت'} ${p.done} من ${p.total}` : ex.on ? 'أيام العذر' : 'تقدم اليوم'}</strong>
          <span>${cheer}</span>
        </div>
      </div>
      <div class="hero-prayers">
        <div class="hp-head"><span>الصلوات</span><b>${excused ? 'أيام عذر' : `${prayed} / 5`}</b></div>
        <div class="hp-track${tl.rail.length > 5 ? ' six' : ''}" style="--n:${tl.rail.length}">${segments}
          <div class="hp-dots">${prayerDots}</div></div>
      </div>
    </div>

    <div class="quick-head"><span>أدواتك</span><small>حسب استخدامك</small></div>
    <div class="quick" role="group" aria-label="أدواتك وأوضاع اليوم">${(() => {
      const excuse = isFemale() ? `<button class="qk mode" data-act="mode" data-mode="excuse" aria-pressed="${ex.on}">أيام العذر</button>` : '';
      const travel = `<button class="qk mode" data-act="mode" data-mode="travel" aria-pressed="${!!day.travel}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 13.5 21 6l-4.5 15-4-6.5z"/><path d="m12.5 14.5 8.5-8.5"/></svg><span>مسافر</span></button>`;
      const tools = typeof topTools === 'function' ? topTools(6).map(id => `<button class="qk" data-act="quick-tool" data-val="${id}">${toolIcon(id)}<span>${TOOLS_BY_ID[id].name.replace('القرآن الكريم', 'القرآن').replace('مواقيت الصلاة', 'المواقيت')}</span></button>`).join('') : '';
      // الوضع المفعّل أول الشريط ليُرى دون سحب، وغير المفعّل آخره
      const on = (ex.on ? excuse : '') + (day.travel ? travel : ''), off = (ex.on ? '' : excuse) + (day.travel ? '' : travel);
      return on + (ram ? '<span class="qk static">رمضان</span>' : '') + tools + off;
    })()}
    </div>
    ${modeNote ? `<p class="mode-note">${modeNote}</p>` : ''}
  </header>
  ${weeklyHTML(k)}${intentHTML(k)}
  ${typeof seasonHTML === 'function' ? seasonHTML(k) : ''}
  ${sections}
  ${reflectHTML(k)}
  ${k !== t ? '<button class="today-fab" data-act="go-today">العودة لليوم</button>' : ''}
  ${excuseSheet === k && ex.on ? excuseSheetHTML(k, ex) : ''}`;
}

/* ---------- أيام العذر: شريط أعلى اليوم، ونافذة الإنهاء ---------- */
let excuseSheet = null;   // مفتاح اليوم الذي فُتحت له نافذة الإنهاء (تُغلق بتغيّر اليوم أو الصفحة)
const EX_ORD = ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن', 'التاسع', 'العاشر',
  'الحادي عشر', 'الثاني عشر', 'الثالث عشر', 'الرابع عشر', 'الخامس عشر'];
function excuseBarHTML(k, ex) {
  if (ex.on) return `<div class="excuse-bar"><span class="ex-dot" aria-hidden="true">✿</span>
    <div><b>أيام العذر · اليوم ${EX_ORD[ex.n - 1] || ex.n}</b><small>الصلوات وسننها مرفوعة عنكِ، ويبقى لكِ الذكر والدعاء</small></div>
    <button data-act="excuse-end">انتهت</button></div>`;
  if (ex.capped) return `<div class="excuse-bar ask">
    <div><b>هل ما زلتِ في أيام العذر؟</b><small>مرّ ${Scoring.EXCUSE_MAX} يوماً فتوقف الوضع وحده، وعادت الصلوات وتنبيهاتها</small></div>
    <button data-act="excuse-yes">نعم</button><button class="ghost" data-act="excuse-no">لا</button></div>`;
  return '';
}
function excuseSheetHTML(k, ex) {
  const today = k === todayKey();
  return `<div class="cal-backdrop" data-act="excuse-close"></div>
  <div class="cal-sheet ex-sheet" role="dialog" aria-modal="true" aria-label="إنهاء أيام العذر">
    <div class="cal-grip" aria-hidden="true"></div>
    <h2>انتهت أيام العذر؟</h2>
    <p>تعود الصلوات إلى جدولكِ وتصلكِ تنبيهاتها.${ex.n > 1 ? `<br>${today ? 'طهُرتِ اليوم أم أمس؟' : 'في هذا اليوم أم الذي قبله؟'}` : ''}</p>
    <button class="ex-opt main" data-act="excuse-stop" data-back="0">${today ? 'انتهت اليوم' : 'انتهت في هذا اليوم'}</button>
    ${ex.n > 1 ? `<button class="ex-opt" data-act="excuse-stop" data-back="1">${today ? 'انتهت أمس' : 'انتهت في اليوم السابق'}<small>(يعود ${today ? 'أمس' : 'ذلك اليوم'} يوماً عادياً)</small></button>` : ''}
    <button class="ex-opt plain" data-act="excuse-close">ما زالت مستمرة</button>
  </div>`;
}
/* ============================================================
 * محاسبة الليل والملخص الأسبوعي
 * - كل يوم: سؤالان قبل النوم (ما أحمد الله عليه، وما أريد تحسينه غداً) يُحفظان في سجل اليوم (day.r)
 *   ويُزامَنان مع حسابك فقط. نية الأمس تظهر صباح اليوم التالي.
 * - يوم الجمعة: ملخص هادئ للأسبوع الماضي (السبعة أيام قبل اليوم)، يُغلق ولا يعود حتى الجمعة القادمة.
 * ============================================================ */
// نص الحديث من صحيح مسلم (٧٨٣) كما في مكتبة hadith-api حرفاً بحرف
const DAWAM_HADITH = 'أَحَبُّ الأَعْمَالِ إِلَى اللَّهِ تَعَالَى أَدْوَمُهَا وَإِنْ قَلَّ';
const REFLECT_Q = { g: 'ما أكثر ما تحمد الله عليه اليوم؟', i: 'ما الذي تريد تحسينه غداً؟' };
const reflectT = {};   // مؤقّت لكل سؤال حتى لا يضيع أحدهما عند الانتقال للآخر
function setReflect(k, f, val) {
  const day = editDay(k), r = { ...(day.r || {}) };
  const v = String(val || '').slice(0, 500);
  if (v.trim()) r[f] = v; else delete r[f];
  if (Object.keys(r).length) day.r = r; else delete day.r;
  markDirty(k);
  save();
}
function reflectHTML(k) {
  if (k > todayKey()) return '';
  const r = getDay(k).r || {}, done = r.g && r.i;
  const field = f => `<label class="rf-q"><span>${REFLECT_Q[f]}</span>
      <textarea rows="2" maxlength="500" data-reflect="${f}" placeholder="${f === 'g' ? 'نعمة، أو لحظة، أو عمل يسّره الله لك…' : 'عادة واحدة صغيرة تبدأ بها غداً…'}">${esc(r[f] || '')}</textarea></label>`;
  return `<section class="reflect${done ? ' done' : ''}" id="card-reflect" aria-label="محاسبة الليل">
    <div class="rf-head"><b>محاسبة الليل</b><small>${done ? '✓ كتبتها — تقبّل الله' : 'دقيقة قبل النوم، بينك وبين الله'}</small></div>
    ${field('g')}${field('i')}
    <p class="rf-note">تُحفظ تلقائياً، ولا يراها غيرك.</p>
  </section>`;
}
// صباحاً: ما نويت تحسينه أمس
function intentHTML(k) {
  if (k !== todayKey()) return '';
  const y = getDay(addDays(k, -1)).r;
  if (!y || !y.i) return '';
  return `<div class="rf-intent"><small>نيّتك لهذا اليوم</small><p>${esc(y.i)}</p><span>اللهم أعنّا على ذكرك وشكرك وحسن عبادتك</span></div>`;
}
// الجمعة: ملخص الأيام السبعة الماضية
const WEEKLY_KEY = 'rafiq.weekly';
function weeklyHTML(k) {
  if (k !== todayKey() || dateOf(k).getDay() !== 5) return '';
  try { if (localStorage.getItem(WEEKLY_KEY) === k) return ''; } catch (e) { /* لا شيء */ }
  let prayed = 0, possible = 0, jamaa = 0, pages = 0, adhkarDays = 0, nightDays = 0, active = 0;
  const thanks = [];
  for (let i = 7; i >= 1; i--) {
    const dk = addDays(k, -i);
    if (dk < S.startDate) continue;
    const day = getDay(dk);
    if (Object.keys(day.v || {}).length) active++;
    PRAYERS.forEach(pid => {
      const it = BY_ID[pid];
      if (!counts(it, dk, day)) return;
      possible++;
      const v = day.v[pid];
      if (v && v !== 'missed') prayed++;
      if (v === 'first' || v === 'jamaa') jamaa++;
    });
    pages += Number(day.v.quran) || 0;
    if (day.v.morning && day.v.evening) adhkarDays++;
    if (day.v.qiyam || day.v.witr) nightDays++;
    if (day.r && day.r.g) thanks.push(day.r.g);
  }
  if (!active) return '';
  const line = (ok, txt) => (ok ? `<li>${txt}</li>` : '');
  return `<section class="weekly" aria-label="ملخص الأسبوع">
    <div class="wk-head"><b>أسبوعك مع الله</b><button class="link-btn" data-act="weekly-close" aria-label="إغلاق الملخص">إغلاق</button></div>
    <ul>
      ${line(possible, `صلّيت <b>${prayed}</b> من <b>${possible}</b> فريضة${jamaa ? `، منها <b>${jamaa}</b> في جماعة` : ''}`)}
      ${line(pages, `قرأت <b>${pages}</b> ${pages <= 10 && pages > 2 ? 'صفحات' : 'صفحة'} من القرآن`)}
      ${line(adhkarDays, `حافظت على أذكار الصباح والمساء <b>${adhkarDays}</b> ${adhkarDays <= 10 && adhkarDays > 2 ? 'أيام' : 'يوماً'}`)}
      ${line(nightDays, `قمت من الليل أو أوترت <b>${nightDays}</b> ${nightDays <= 10 && nightDays > 2 ? 'ليالٍ' : 'ليلة'}`)}
    </ul>
    ${thanks.length ? `<div class="wk-thanks"><small>مما حمدت الله عليه هذا الأسبوع</small>${thanks.slice(-3).map(t => `<p>«${esc(t)}»</p>`).join('')}</div>` : ''}
    <p class="wk-hadith">قال رسول الله ﷺ: «${DAWAM_HADITH}» <small>رواه مسلم (٧٨٣)</small></p>
  </section>`;
}
document.addEventListener('input', e => {
  const ta = e.target.closest && e.target.closest('[data-reflect]');
  if (!ta || view !== 'today') return;
  const k = cur, f = ta.dataset.reflect, val = ta.value;
  clearTimeout(reflectT[f]);
  reflectT[f] = setTimeout(() => {
    setReflect(k, f, val);
    const sec = ta.closest('.reflect'), r = getDay(k).r || {};
    if (sec) { sec.classList.toggle('done', !!(r.g && r.i)); const sm = sec.querySelector('.rf-head small'); if (sm) sm.textContent = r.g && r.i ? '✓ كتبتها — تقبّل الله' : 'دقيقة قبل النوم، بينك وبين الله'; }
  }, 500);
});


function cardHTML(it, day, k = cur) {
  const v = day.v[it.id];
  const app = applicable(it, day, k);
  const jm = isJumuah(k, day);
  // نافلة قبل الجمعة «ما تيسّر»: ركعتان تكفي لتمامها
  const done = jm && it.id === 'dhuhr_pre' ? (v || 0) >= it.min : isDone(it, v);
  const cls = `card${done ? ' done' : ''}${!app ? ' muted' : ''}`;
  const off = !app ? `<span class="sub">${excusedOut(it, day, k) ? 'خارج النسبة (عذر)' : 'خارج النسبة (سفر)'}</span>` : '';
  const name = itemName(it, k);
  const sub = (jm && JUMUAH_SUBS[it.id]) || it.sub;
  const subHTML = sub ? `<span class="sub">${sub}</span>` : '';

  switch (it.type) {
    case 'check':
      return `<button class="${cls}" id="card-${it.id}" data-act="check" data-id="${it.id}" aria-pressed="${done}">
        <span class="name">${name}${off || srcSub(it, v) || subHTML}</span><span class="tick">${TICK}</span></button>`;

    case 'prayer':
      return `<div class="${cls} prayer" id="card-${it.id}"><span class="name">${name}${off}</span>
        <div class="seg" role="group" aria-label="${name}">
          ${PRAYER_OPTS.map(([val, lab]) => `<button class="${val}" data-act="prayer" data-id="${it.id}" data-val="${val}" aria-pressed="${v === val}">${jm && it.id === 'dhuhr' ? JUMUAH_OPTS[val] : lab}</button>`).join('')}
        </div></div>`;

    case 'count': {
      const n = v || 0;
      const need = it.full || it.min;
      const minTxt = need === 1 ? 'ركعة' : need === 2 ? 'ركعتين' : need === 4 ? 'أربع ركعات' : `${need} ركعات`;
      const note = off || subHTML || `<span class="sub">مكتمل من ${minTxt}</span>`;
      return `<div class="${cls}" id="card-${it.id}"><span class="name">${name}${note}</span>${stepper(it, n, 'ركعات')}</div>`;
    }

    case 'pages': {
      const n = v || 0;
      const src = srcSub(it, v);
      return `<div class="${cls}" id="card-${it.id}"><span class="name">${it.name}${src}<span class="sub">الهدف: ${S.settings.quranTarget} صفحة يومياً</span></span>${stepper(it, n, 'صفحة', true)}</div>`;
    }

    case 'counter': {
      const on = !!(v && v.d);
      const n = v && v.n ? v.n : '';
      return `<div class="${cls}" id="card-${it.id}"><span class="name">${it.name}${srcSub(it, v)}</span>
        <span class="counter-row">
          <input type="number" inputmode="numeric" min="0" placeholder="العدد" value="${n}" data-act="counter-n" data-id="${it.id}" aria-label="عدد ${it.name} (اختياري)">
          <button class="tick${on ? ' on' : ''}" data-act="counter" data-id="${it.id}" aria-pressed="${on}" aria-label="${it.name}">${TICK}</button>
        </span></div>`;
    }

    case 'times': {
      const n = v || 0;
      return `<div class="${cls}" id="card-${it.id}"><span class="name">${it.name}</span>${stepper(it, n, 'مرة')}</div>`;
    }
  }
  return '';
}

// مصدر التسجيل تحت البند: من المسبحة، من المصحف، يدوي، تلقائياً · الوقت
const SRC_TEXT = { 'المسبحة': 'من المسبحة', 'المصحف': 'من المصحف', 'يدوي': 'يدوي', 'تلقائياً': 'تلقائياً' };
function srcSub(it, v) {
  if (!v) return '';
  const r = srcOf(cur, it.id);
  if (!r || !r.s || !r.s.length || (r.s.length === 1 && r.s[0] === 'يدوي')) return '';   // اليدوي وحده لا يحتاج وصفاً
  const txt = r.s.map(x => SRC_TEXT[x] || x).join(' + ') + (r.t ? ` · ${r.t}` : '');
  return `<span class="sub src"><i aria-hidden="true"></i>${esc(txt)}</span>`;
}

function stepper(it, n, unit, editable) {
  return `<span class="stepper">
    ${editable ? `<label class="step-in"><input type="number" inputmode="numeric" min="0" max="604" value="${n || ''}" placeholder="0" data-act="pages-n" data-id="${it.id}" aria-label="عدد صفحات ${it.name}"><small>${unit}</small></label>`
      : `<output aria-live="polite">${n}<small>${unit}</small></output>`}
    <span class="pill">
      <button data-act="step" data-id="${it.id}" data-delta="1" aria-label="زيادة ${it.name}">+</button>
      <button data-act="step" data-id="${it.id}" data-delta="-1" aria-label="إنقاص ${it.name}" ${n ? '' : 'disabled'}>−</button>
    </span>
  </span>`;
}

function stepValue(it, n, delta) {
  if (it.type === 'count') {
    if (delta > 0) return n === 0 ? it.min : Math.min(it.max, n + it.step);
    return n <= it.min ? 0 : n - it.step;
  }
  const max = it.type === 'pages' ? 604 : 50;
  return Math.max(0, Math.min(max, n + delta));
}

/* ---------- المؤشرات ---------- */
function deltaHTML(r, prev, show) {
  if (hidePct()) return '';
  if (!show || r === null || r === undefined || prev === null || prev === undefined) return '<span class="delta none">—</span>';
  const d = Math.round((r - prev) * 100);
  if (d >= 5) return `<span class="delta up">↑ ${d}</span>`;
  if (d <= -5) return `<span class="delta down">↓ ${Math.abs(d)}</span>`;
  return '<span class="delta flat">→ ثابت</span>';
}
// فرق في العدد (صفحات، مرات...)
// lowerIsBetter: مثل صلوات القضاء — النقص تحسّن
function countDeltaHTML(a, b, show, lowerIsBetter) {
  if (!show) return '<span class="delta none">—</span>';
  const d = a - b;
  const good = lowerIsBetter ? 'down' : 'up', bad = lowerIsBetter ? 'up' : 'down';
  if (d > 0) return `<span class="delta ${good === 'up' ? 'up' : 'down'}">↑ ${d}</span>`;
  if (d < 0) return `<span class="delta ${bad === 'down' ? 'down' : 'up'}">↓ ${Math.abs(d)}</span>`;
  return '<span class="delta flat">→ ثابت</span>';
}

// العدد مع تمييزه: يوم واحد / يومان / 3 أيام / 11 يوماً
function countWord(n, [one, two, few, many]) {
  if (n === 1) return one;
  if (n === 2) return two;
  return `${n} ${n >= 3 && n <= 10 ? few : many}`;
}
const W_DAYS = ['يوم واحد', 'يومين', 'أيام', 'يوماً'];
const W_TIMES = ['مرة واحدة', 'مرتين', 'مرات', 'مرة'];

const WD_SHORT = ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];
const WD_LONG = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const FMT_MONTH = makeFmt('ar-EG-u-nu-latn', { month: 'long', year: 'numeric' });
const FMT_MONTH_SHORT = makeFmt('ar-EG-u-nu-latn', { month: 'short' });

function periodLabel(kind, s) {
  if (kind === 'day') return fmt(FMT_DAY, s);
  if (kind === 'week') return `${fmt(FMT_SHORT, s)} — ${fmt(FMT_SHORT, periodEnd(kind, s))}`;
  return fmt(FMT_MONTH, s);
}
function barLabel(kind, s) {
  if (kind === 'day') return WD_SHORT[dateOf(s).getDay()];
  if (kind === 'week') { const d = dateOf(s); return `${d.getDate()}/${d.getMonth() + 1}`; }
  return FMT_MONTH_SHORT ? FMT_MONTH_SHORT.format(dateOf(s)) : s.slice(5, 7);
}

function renderStats() {
  const t = todayKey();
  const kind = statsPeriod, P = PERIODS[kind];
  const s = pk, e = periodEnd(kind, s);
  const keys = periodKeys(kind, s);
  const prevS = shiftPeriod(kind, s, -1);
  const isCurrent = s === periodStart(kind, t);
  const canNext = shiftPeriod(kind, s, 1) <= t;
  // فترة جارية تُقارن بنفس عدد الأيام من بداية الفترة السابقة (حتى تكون المقارنة عادلة)
  const elapsed = keys.filter(k => k <= t).length;
  const inProgress = kind !== 'day' && elapsed < keys.length;
  const prevKeysAll = periodKeys(kind, prevS);
  const prevKeys = inProgress ? prevKeysAll.slice(0, elapsed) : prevKeysAll;
  // لا مقارنة إلا إن كان في الجزء المقابل من الفترة السابقة أيام بعد بداية التسجيل
  const compare = activeKeys(prevKeys).length > 0;
  const cmpNote = !compare ? ''
    : inProgress ? `مقارنة بأول ${countWord(elapsed, W_DAYS)} من ${P.prevName}.`
    : `مقارنة ب${P.prevName}.`;

  const kinds = Object.entries(PERIODS).map(([k, p]) =>
    `<button type="button" data-act="period-kind" data-val="${k}" aria-pressed="${kind === k}">${p.name}</button>`).join('');

  const nav = `
  <h1 class="page-title">مؤشرات الأداء</h1>
  <div class="seg wide period-seg" role="group" aria-label="الفترة">${kinds}</div>
  <div class="week-nav">
    <button class="circle-btn" data-act="period" data-delta="-1" aria-label="${P.prevName}">›</button>
    <div class="label">${esc(periodLabel(kind, s))}
      <small>${isCurrent ? P.current : esc(kind === 'day' ? fmt(FMT_HIJRI, s) : fmt(FMT_HMONTH_NAME, s))}</small></div>
    <button class="circle-btn" data-act="period" data-delta="1" aria-label="الفترة التالية" ${canNext ? '' : 'disabled'}>‹</button>
  </div>`;

  if (e < S.startDate) {
    return nav + `<div class="panel empty-state">هذه الفترة قبل بداية تسجيلك في رفيق.<br>يمكنك تعبئة الأيام الفائتة من شاشة «اليوم».</div>`;
  }

  const overall = overallRate(keys);
  const overallPrev = compare ? overallRate(prevKeys) : null;

  // ---- الاتجاه: آخر N فترات
  const hist = [];
  for (let i = P.history - 1; i >= 0; i--) {
    const hs = shiftPeriod(kind, s, -i);
    const hr = periodEnd(kind, hs) < S.startDate ? null : overallRate(periodKeys(kind, hs));
    hist.push({ s: hs, r: hr });
  }
  const past = hist.slice(0, -1).filter(h => h.r !== null);
  const avg = past.length ? past.reduce((a, h) => a + h.r, 0) / past.length : null;
  const trendBars = hist.map(h => {
    const on = h.s === s;
    const hpct = h.r === null ? 0 : Math.round(h.r * 100);
    return `<button class="tb${on ? ' on' : ''}${h.r === null ? ' empty' : ''}" data-act="period-go" data-val="${h.s}"
        aria-label="${esc(periodLabel(kind, h.s))}: ${h.r === null ? 'لا بيانات' : hpct + '%'}">
      <span class="tb-val">${h.r === null ? '' : hpct + '%'}</span>
      <span class="tb-col"><i style="height:${h.r === null ? 0 : Math.max(4, hpct)}%"></i></span>
      <span class="tb-lab">${esc(barLabel(kind, h.s))}</span></button>`;
  }).join('');
  const avgLine = avg !== null ? `<span class="tb-avg" style="bottom:calc(20px + (100% - 38px) * ${avg.toFixed(3)})" aria-hidden="true"></span>` : '';
  const histName = { day: 'آخر 7 أيام', week: 'آخر 4 أسابيع', month: 'آخر 6 أشهر' }[kind];
  const trend = `<div class="panel"><div class="trend-head"><h3>الاتجاه — ${histName}</h3>
      <div class="trend-arrows">
        <button class="mini-arrow" data-act="period" data-delta="-1" aria-label="${P.prevName}">›</button>
        <button class="mini-arrow" data-act="period" data-delta="1" aria-label="الفترة التالية" ${canNext ? '' : 'disabled'}>‹</button>
      </div></div>
    <div class="trend"><div class="tb-plot">${avgLine}${trendBars}</div></div>
    <p class="note trend-note">${avg !== null
      ? `متوسطك في الفترات السابقة <b>${pct(avg)}</b>${overall !== null ? ` — ${P.thisName} ${overall >= avg ? 'أعلى من المتوسط' : 'أقل من المتوسط'}` : ''}. اضغط أي عمود لفتح فترته.`
      : 'سيظهر متوسطك بعد أن تكتمل فترات أكثر.'}</p></div>`;

  // ---- مقارنة جنباً إلى جنب
  const ps = prayerStats(keys), psPrev = compare ? prayerStats(prevKeys) : null;
  const q = quranStats(keys), qPrev = compare ? quranStats(prevKeys) : null;
  const goodItems = SECTIONS.find(x => x.id === 'good').items;
  const goodSum = ks => goodItems.reduce((n, it) => n + sumTimes(it.id, ks), 0);
  const charity = sumTimes('sadaqa', keys), charityPrev = compare ? sumTimes('sadaqa', prevKeys) : 0;
  const deeds = goodSum(keys), deedsPrev = compare ? goodSum(prevKeys) : 0;
  const logged = loggedDays(keys), loggedPrev = compare ? loggedDays(prevKeys) : 0;
  const cmpRows = [
    ['الالتزام العام', pct(overall), compare ? pct(overallPrev) : '—', deltaHTML(overall, overallPrev, compare)],
    ps.app ? ['الصلوات المؤداة', pct(ps.commit), compare ? pct(psPrev.commit) : '—', deltaHTML(ps.commit, psPrev && psPrev.commit, compare)] : null,
    ps.performed ? ['الصلاة في المسجد', pct(ps.mosque), compare ? pct(psPrev.mosque) : '—', deltaHTML(ps.mosque, psPrev && psPrev.mosque, compare)] : null,
    isTargeted(BY_ID.quran) ? ['صفحات الورد', q.pages, compare ? qPrev.pages : '—', countDeltaHTML(q.pages, qPrev ? qPrev.pages : 0, compare)] : null,
    ['مرات الصدقة', charity, compare ? charityPrev : '—', countDeltaHTML(charity, charityPrev, compare)],
    ['أعمال الخير', deeds, compare ? deedsPrev : '—', countDeltaHTML(deeds, deedsPrev, compare)],
    kind !== 'day' ? ['أيام فيها تسجيل', `${logged}/${activeKeys(keys).length}`, compare ? `${loggedPrev}/${activeKeys(prevKeys).length}` : '—', countDeltaHTML(logged, loggedPrev, compare)] : null,
  ].filter(Boolean);
  const comparison = `<div class="panel"><h3>المقارنة</h3>
    <div class="cmp" role="table">
      <div class="cmp-row cmp-head" role="row"><span role="columnheader"></span><span role="columnheader">${P.thisName}</span><span role="columnheader">${P.prevName}</span><span role="columnheader">التغير</span></div>
      ${cmpRows.map(r => `<div class="cmp-row" role="row"><span role="rowheader">${r[0]}</span><b role="cell">${r[1]}</b><span role="cell" class="cmp-prev">${r[2]}</span><span role="cell">${r[3]}</span></div>`).join('')}
    </div>
    <p class="note">${compare ? cmpNote + ' النسب بالنقاط المئوية، والأعداد بالفرق.' : (periodEnd(kind, prevS) >= S.startDate ? `لا توجد أيام مسجّلة في الجزء المقابل من ${P.prevName} للمقارنة.` : `هذا أول ${P.name} لك في رفيق — المقارنة تبدأ من ${P.name === 'يوم' ? 'الغد' : 'الفترة القادمة'}.`)}</p></div>`;

  // ---- البنود: معدل كل بند + تاريخ آخر 4 فترات
  const rows = [];
  for (const it of DAILY) {
    const r = itemRate(it, keys);
    if (r === null) continue;
    const prev = compare ? itemRate(it, prevKeys) : null;
    const h4 = [3, 2, 1, 0].map(i => itemRate(it, periodKeys(kind, shiftPeriod(kind, s, -i))));
    rows.push({ it, r, prev, h4 });
  }

  // ---- الخلاصة
  let summary = '';
  if (kind === 'day') {
    // يوم: ما أنجزته اليوم ولم تنجزه في اليوم السابق، والعكس
    if (compare) {
      const gained = rows.filter(x => x.r === 1 && x.prev === 0);
      const lost = rows.filter(x => x.r === 0 && x.prev === 1);
      const li = (arr, cls) => arr.length
        ? arr.slice(0, 6).map(x => `<li><span>${x.it.label}</span><span class="delta ${cls}">${cls === 'up' ? '✓' : '✗'}</span></li>`).join('') + (arr.length > 6 ? `<li><span class="delta none">و${arr.length - 6} غيرها</span></li>` : '')
        : '<li><span class="delta none">لا شيء</span></li>';
      summary = `<div class="panel"><h3>مقارنة ب${P.prevName}</h3>
        <div class="lists">
          <div><h4>أنجزته هذا اليوم فقط</h4><ul>${li(gained, 'up')}</ul></div>
          <div><h4>فاتك وكنت أنجزته</h4><ul>${li(lost, 'down')}</ul></div>
        </div></div>`;
    }
  } else if (compare) {
    const withD = rows.filter(x => x.prev !== null).map(x => ({ ...x, d: Math.round((x.r - x.prev) * 100) }));
    const ups = withD.filter(x => x.d >= 5).sort((a, b) => b.d - a.d).slice(0, 3);
    const downs = withD.filter(x => x.d <= -5).sort((a, b) => a.d - b.d).slice(0, 3);
    const li = (arr, cls) => arr.length
      ? arr.map(x => `<li><span>${x.it.label}</span><span class="delta ${cls}">${cls === 'up' ? '↑' : '↓'} ${Math.abs(x.d)}</span></li>`).join('')
      : '<li><span class="delta none">لا شيء</span></li>';
    let focus;
    if (downs.length) focus = `<b>ركّز على:</b> ${downs.map(x => x.it.label).join('، ')}`;
    else {
      const low = rows.filter(x => x.r < 0.7).sort((a, b) => a.r - b.r).slice(0, 3);
      focus = low.length
        ? `<b>ركّز على:</b> ${low.map(x => x.it.label).join('، ')} — أقل البنود التزاماً في ${P.thisName}.`
        : `لا تراجع في ${P.thisName} — ثبّتك الله وزادك.`;
    }
    let best = '';
    if (kind === 'month') {
      const wr = weekdayRates(keys);
      if (wr.length >= 3) {
        const hi = wr.reduce((a, b) => (b.rate > a.rate ? b : a)), lo = wr.reduce((a, b) => (b.rate < a.rate ? b : a));
        if (hi.w !== lo.w) best = `<p class="insight">أفضل أيامك هذا الشهر <b>${WD_LONG[hi.w]}</b> (${pct(hi.rate)})، وأضعفها <b>${WD_LONG[lo.w]}</b> (${pct(lo.rate)}).</p>`;
      }
    }
    summary = `<div class="panel"><h3>خلاصة ${P.thisName.replace('هذا ', '')}</h3>
      <div class="lists">
        <div><h4>الأكثر تحسناً</h4><ul>${li(ups, 'up')}</ul></div>
        <div><h4>الأكثر تراجعاً</h4><ul>${li(downs, 'down')}</ul></div>
      </div>
      <div class="focus">${focus}</div>${best}</div>`;
  }

  // ---- الصلوات: الإجمالي + كل صلاة
  const PNAME = { fajr: 'الفجر', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء' };
  const perPrayer = kind === 'day' ? '' : `<div class="hbars">${PRAYERS.filter(pid => ps.per[pid] !== null).map(pid => `
      <div class="hbar"><span>${PNAME[pid]}</span><span class="meter"><i style="width:${Math.round(ps.per[pid] * 100)}%"></i></span><b>${pct(ps.per[pid])}</b>${deltaHTML(ps.per[pid], psPrev && psPrev.per[pid], compare)}</div>`).join('')}</div>`;
  const prayers = ps.app ? `<div class="panel"><h3>الصلوات</h3>
    <div class="kpis">
      <div class="kpi"><b>${pct(ps.commit)}</b><span>الالتزام</span><br>${deltaHTML(ps.commit, psPrev && psPrev.commit, compare)}</div>
      <div class="kpi"><b>${pct(ps.mosque)}</b><span>في المسجد</span><br>${deltaHTML(ps.mosque, psPrev && psPrev.mosque, compare)}</div>
      <div class="kpi"><b>${ps.qada}</b><span>صلوات قضاء</span><br>${countDeltaHTML(ps.qada, psPrev ? psPrev.qada : 0, compare, true)}</div>
    </div>${perPrayer}</div>` : '';

  // ---- أقسام اليوم
  const secs = sectionRates(keys);
  const secPrev = compare ? Object.fromEntries(sectionRates(prevKeys).map(x => [x.sec.id, x.rate])) : {};
  const sections = secs.length > 1 ? `<div class="panel"><h3>أقسام اليوم</h3><div class="hbars">${secs.map(x => `
      <div class="hbar"><span>${x.sec.name}</span><span class="meter"><i style="width:${Math.round(x.rate * 100)}%"></i></span><b>${pct(x.rate)}</b>${deltaHTML(x.rate, secPrev[x.sec.id] ?? null, compare)}</div>`).join('')}</div></div>` : '';

  // ---- الأهداف الشخصية (الصدقة هدفها أسبوعي: يُقسَّم على أيام الفترة)
  const days = activeKeys(keys).length;
  const cGoal = Math.max(1, Math.round(Math.max(1, S.settings.charityTarget) * days / 7));
  const goalRow = (name, rate, detail) => `<div class="goal">
    <div class="goal-top"><strong>${name}</strong><span>${detail}</span></div>
    <div class="meter"><i style="width:${Math.round((rate || 0) * 100)}%"></i></div></div>`;
  const goalsInner = [
    isTargeted(BY_ID.quran) && q.goal ? goalRow('الورد القرآني', q.rate, `${q.pages} من ${q.goal} صفحة · ${pct(q.rate)}`) : '',
    kind !== 'day' ? goalRow('الصدقة', Math.min(1, charity / cGoal), `${charity} من الهدف (${countWord(cGoal, W_TIMES)}) · ${pct(Math.min(1, charity / cGoal))}`) : '',
  ].join('');
  const goals = goalsInner ? `<div class="panel"><h3>الأهداف الشخصية</h3>${goalsInner}</div>` : '';

  // ---- جدول البنود
  let lastSec = null;
  const histWord = { day: 'آخر 4 أيام', week: 'آخر 4 أسابيع', month: 'آخر 4 أشهر' }[kind];
  const rowsHTML = rows.map(x => {
    let g = '';
    if (x.it.section !== lastSec) { lastSec = x.it.section; g = `<div class="group-label">${lastSec.name}</div>`; }
    const spark = x.h4.map(h => h === null ? '<i class="empty"></i>' : `<i style="height:${Math.max(8, Math.round(h * 100))}%"></i>`).join('');
    const val = kind === 'day' ? (x.r === 1 ? '<span class="done-mark">✓</span>' : '<span class="miss-mark">—</span>') : pct(x.r);
    return g + `<div class="row"><span class="nm" title="${x.it.label}">${x.it.name}</span>
      <span class="spark" aria-label="${histWord}">${spark}</span>
      <span class="pct">${val}</span>
      ${deltaHTML(x.r, x.prev, compare)}</div>`;
  }).join('');

  // ---- أعمال الخير: هذه الفترة مقابل السابقة
  const deedsHTML = goodItems.map(it => {
    const n = sumTimes(it.id, keys), np = compare ? sumTimes(it.id, prevKeys) : 0;
    return `<div class="deed"><b>${n}</b>${it.name}<span>${compare ? `${np} في ${P.prevName} ${countDeltaHTML(n, np, true)}` : '&nbsp;'}</span></div>`;
  }).join('');

  return nav + `
  <div class="panel hero">
    <h3>الالتزام العام — ${P.thisName}</h3>
    <div class="big"><b>${pct(overall)}</b>${compare ? deltaHTML(overall, overallPrev, true) : periodEnd(kind, prevS) >= S.startDate ? '' : `<span class="badge">${P.name} أساس</span>`}</div>
    <p class="note">${compare ? cmpNote : periodEnd(kind, prevS) >= S.startDate ? `لا توجد أيام مسجّلة في الجزء المقابل من ${P.prevName} للمقارنة.` : `أول ${P.name} لك في رفيق — هو الأساس، والمقارنة تبدأ بعده.`}</p>
  </div>
  ${trend}
  ${comparison}
  ${summary}
  ${prayers}
  ${sections}
  ${goals}
  <div class="panel"><h3>الالتزام بكل بند</h3>
    ${rows.length ? `<div class="row row-head"><span>البند</span><span>${histWord}</span><span class="pct">${kind === 'day' ? 'اليوم' : kind === 'week' ? 'الأسبوع' : 'الشهر'}</span><span>التغير</span></div>
    <div class="rows">${rowsHTML}</div>` : '<p class="note">لا توجد بنود مستهدفة في هذه الفترة بعد.</p>'}
  </div>
  <div class="panel"><h3>أعمال الخير</h3><div class="deeds">${deedsHTML}</div></div>
  <p class="footnote">مؤشراتك شخصية بالكامل ولا يراها أحد غيرك.</p>`;
}

// الاسم الأول واسم العائلة للمستخدم، مع تقسيم الاسم الكامل للحسابات القديمة
function nameParts(u) {
  if (u.firstName || u.lastName) return { first: u.firstName || '', last: u.lastName || '' };
  const w = String(u.name || '').trim().split(/\s+/).filter(Boolean);
  return { first: w[0] || '', last: w.slice(1).join(' ') };
}
// نخاطب المستخدم باسم العائلة بلا ألقاب: «شاهين»
function addressName(u) {
  const { first, last } = nameParts(u || {});
  return last || first;
}
// الحرف في دائرة الحساب: أول حرف من اسم العائلة
function initialOf(u) {
  const { first, last } = nameParts(u || {});
  return (last || first || 'ر').trim().charAt(0);
}
// حقلا «الاسم الأول» و«اسم العائلة» جنباً إلى جنب
function nameFields(prefix, first, last, dis = '') {
  return `<div class="name-row">
    <label class="field"><span>الاسم الأول</span>
      <input class="text-input" id="${prefix}First" type="text" autocomplete="given-name" maxlength="24" value="${esc(first || '')}" ${dis}></label>
    <label class="field"><span>اسم العائلة <small>(اختياري)</small></span>
      <input class="text-input" id="${prefix}Last" type="text" autocomplete="family-name" maxlength="24" value="${esc(last || '')}" ${dis}></label>
  </div>`;
}
// يقرأ الحقلين ويتحقق منهما؛ يُرجع { first, last, error }
function readName(prefix) {
  const first = ($('#' + prefix + 'First').value || '').trim().slice(0, 24);
  const last = ($('#' + prefix + 'Last').value || '').trim().slice(0, 24);
  if (first.length < 2) return { error: 'اكتب اسمك الأول (حرفان على الأقل).', focus: prefix + 'First' };
  if (last.length === 1) return { error: 'اسم العائلة حرفان على الأقل، أو اتركه فارغاً.', focus: prefix + 'Last' };
  return { first, last };
}

/* ---------- الملف الشخصي ---------- */
// كل البيانات قابلة للتعديل ما عدا البريد الإلكتروني
const profileState = { open: '', busy: '', error: '', notice: '', gender: null };   // open: '' | 'password'

// يفصل رقم التليفون المحفوظ (+20101...) إلى رمز الدولة والرقم
function splitPhone(full) {
  if (!full) return { cc: '+20', num: '' };
  const cc = COUNTRIES.map(c => c[0]).sort((a, b) => b.length - a.length).find(c => full.startsWith(c));
  return cc ? { cc, num: full.slice(cc.length) } : { cc: '+20', num: full.replace(/^\+/, '') };
}

// هل في النموذج تغييرات لم تُحفظ؟ (نقارن بالقيم الأصلية في الحقول نفسها)
function profileDirty() {
  const form = document.querySelector('[data-form="profile-info"]');
  const g = profileState.gender && profileState.gender !== S.settings.gender;
  if (!form) return !!g;
  const changed = [...form.querySelectorAll('input')].some(i => i.value !== i.defaultValue)
    || [...form.querySelectorAll('select')].some(sel => sel.selectedOptions[0] && !sel.selectedOptions[0].defaultSelected);
  return changed || !!g;
}
function syncProfileSave() {
  const btn = document.getElementById('pfSave');
  if (btn && !profileState.busy) btn.disabled = !profileDirty();
  const cc = document.getElementById('profCc'), ccl = document.getElementById('pfCcLabel');
  if (cc && ccl) ccl.textContent = cc.value;
  const hint = document.getElementById('pfGenderHint');
  if (hint) hint.hidden = (profileState.gender || S.settings.gender) !== 'female';
}
document.addEventListener('input', e => { if (e.target.closest && e.target.closest('[data-form="profile-info"]')) syncProfileSave(); });
document.addEventListener('change', e => { if (e.target.closest && e.target.closest('[data-form="profile-info"]')) syncProfileSave(); });

function renderProfile() {
  const u = S.session.user, p = profileState, busy = !!p.busy, dis = busy ? 'disabled' : '';
  const name = u.name || '';
  const initial = esc(initialOf(u));
  const emailUser = u.provider === 'email';
  const gender = p.gender || S.settings.gender;
  const ph = splitPhone(u.phoneNumber);
  const err = p.error ? `<div class="form-error" role="alert">${esc(p.error)}</div>` : '';
  const notice = p.notice ? `<div class="form-notice" role="status">${esc(p.notice)}</div>` : '';

  const passBlock = p.open === 'password' ? `
    <form class="profile-form" data-form="profile-pass" novalidate>
      <label class="field"><span>كلمة المرور الجديدة</span>
        <input class="text-input" id="profPass" type="password" dir="ltr" autocomplete="new-password" placeholder="8 أحرف على الأقل" ${dis}></label>
      <label class="field"><span>تأكيد كلمة المرور</span>
        <input class="text-input" id="profPass2" type="password" dir="ltr" autocomplete="new-password" placeholder="أعد كتابة كلمة المرور" ${dis}></label>
      <div class="profile-actions">
        <button class="primary" type="submit" ${dis}>${p.busy === 'password' ? 'جارٍ الحفظ…' : 'حفظ كلمة المرور'}</button>
        <button class="btn-ghost" type="button" data-act="profile-close" ${dis}>إلغاء</button>
      </div>
    </form>` : '';

  return `
  <div class="topbar">
    <span style="width:44px"></span>
    <span></span><span style="width:44px"></span>
  </div>
  <div class="pf-card">
    <div class="pf-avatar" aria-hidden="true">${initial}</div>
    <h1 class="pf-name">${esc(name || 'مستخدم رفيق')}</h1>
    ${u.nickname ? `<p class="pf-nick">@${esc(u.nickname)}</p>` : ''}
    ${u.email || u.phone ? `<p class="pf-contact" dir="ltr">${esc(u.email || u.phone)}</p>` : ''}
    <div class="pf-chips">
      <span>معك في رفيق منذ ${esc(fmt(FMT_SHORT, S.startDate))}</span>
      ${u.provider ? `<span>الدخول عبر ${esc(PROVIDER_NAMES[u.provider] || u.provider)}</span>` : ''}
    </div>
  </div>
  ${err}${notice}

  <form class="pf-form" data-form="profile-info" novalidate>
    <h2 class="dk-sec">البيانات الشخصية</h2>
    <div class="pf-group">
      <label class="pf-row"><span>الاسم الأول</span>
        <input id="profFirst" type="text" autocomplete="given-name" maxlength="24" value="${esc(nameParts(u).first || '')}" ${dis}></label>
      <label class="pf-row"><span>اسم العائلة</span>
        <input id="profLast" type="text" autocomplete="family-name" maxlength="24" value="${esc(nameParts(u).last || '')}" ${dis}></label>
      <label class="pf-row"><span>الاسم المستعار</span>
        <input id="profNick" type="text" autocomplete="nickname" maxlength="24" placeholder="اختياري" value="${esc(u.nickname || '')}" ${dis}></label>
    </div>
    <p class="pf-hint">الاسم المستعار يظهر بدل اسمك الحقيقي عند المنافسة، مثل «ساعي الخير».</p>

    <h2 class="dk-sec">التواصل</h2>
    <div class="pf-group">
      <div class="pf-row"><label for="profPhone">التليفون</label>
        <span class="pf-phone" dir="ltr">
          <span class="pf-cc"><b id="pfCcLabel">${esc(ph.cc)}</b>
            <select id="profCc" aria-label="رمز الدولة" ${dis}>
              ${COUNTRIES.map(([c, n]) => `<option value="${c}" ${ph.cc === c ? 'selected' : ''}>${n} ${c}</option>`).join('')}
            </select></span>
          <input id="profPhone" type="tel" inputmode="tel" autocomplete="tel-national" placeholder="اختياري" value="${esc(ph.num)}" ${dis}>
        </span></div>
    </div>

    <h2 class="dk-sec">نوع الحساب</h2>
    <div class="seg two pf-gender" role="radiogroup" aria-label="نوع الحساب">
      ${[['male', 'ذكر'], ['female', 'أنثى']].map(([v, l]) => `<button type="button" role="radio" data-act="profile-gender" data-val="${v}" aria-pressed="${gender === v}" aria-checked="${gender === v}" ${dis}>${l}</button>`).join('')}
    </div>
    <p class="pf-hint" id="pfGenderHint"${gender === 'female' ? '' : ' hidden'}>يظهر لكِ زر «أيام العذر» في شاشة اليوم.</p>

    <button class="primary pf-save" id="pfSave" type="submit" ${busy || !(profileState.gender && profileState.gender !== S.settings.gender) ? 'disabled' : ''}>${p.busy === 'info' ? 'جارٍ الحفظ…' : 'حفظ التغييرات'}</button>
  </form>

  <div class="panel"><h3>الحساب</h3>
    <div class="set-group">
      ${u.email ? `<div class="field-row"><span>البريد الإلكتروني<small dir="ltr" style="text-align:start">${esc(u.email)}</small></span>
        <span class="locked" title="لا يمكن تغيير البريد الإلكتروني"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>ثابت</span></div>` : ''}
      ${u.phone ? `<div class="field-row"><span>رقم الدخول<small dir="ltr" style="text-align:start">${esc(u.phone)}</small></span></div>` : ''}
      ${emailUser ? `<div class="field-row"><span>كلمة المرور<small>••••••••</small></span>
        ${p.open !== 'password' ? `<button class="link-btn" data-act="profile-open" data-val="password" ${dis}>تغيير</button>` : ''}</div>` : ''}
      ${passBlock}
    </div>
  </div>

  ${appearancePanel()}

  ${syncCardHTML()}

  <div class="panel"><h3>بياناتي</h3>
    <p class="note">سجلاتك محفوظة في حسابك ومتزامنة بين أجهزتك. ويمكنك أخذ نسخة منها على جهازك.</p>
    <div class="btns">
      <button class="btn" data-act="export">تصدير نسخة احتياطية</button>
      <button class="btn" data-act="import">استيراد نسخة</button>
      <button class="btn danger" data-act="reset">مسح كل البيانات</button>
    </div>
  </div>

  <div class="panel">
    <button class="signout-row" data-act="signout">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 16l-4-4 4-4"/><path d="M6 12h10"/></svg>
      تسجيل الخروج
    </button>
  </div>`;
}

// يعيد الرسم مع الإبقاء على ما كتبه المستخدم في نموذج البيانات (عند خطأ أو أثناء الحفظ)
function renderKeepingProfile(keep = true) {
  const ids = ['profFirst', 'profLast', 'profNick', 'profPhone', 'profCc'];
  const vals = keep ? ids.map(id => { const el = document.getElementById(id); return el ? el.value : null; }) : [];
  render();
  if (keep) ids.forEach((id, i) => { const el = document.getElementById(id); if (el && vals[i] != null) el.value = vals[i]; });
  syncProfileSave();
}
async function runProfile(kind, fn) {
  Object.assign(profileState, { busy: kind, error: '', notice: '' });
  renderKeepingProfile();
  let ok = true;
  try { await fn(); }
  catch (err) { ok = false; profileState.error = AUTH_ERRORS[err && err.message] || AUTH_ERRORS.unknown; }
  profileState.busy = '';
  renderKeepingProfile(!ok);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

const profileFail = msg => { Object.assign(profileState, { error: msg, notice: '' }); renderKeepingProfile(); window.scrollTo({ top: 0, behavior: 'smooth' }); };

document.addEventListener('submit', e => {
  const form = e.target.closest('[data-form^="profile-"]');
  if (!form || !S.session) return;
  e.preventDefault();
  if (profileState.busy) return;

  if (form.dataset.form === 'profile-info') {
    const nm = readName('prof');
    const nickname = ($('#profNick').value || '').trim().replace(/^@/, '').slice(0, 24);
    const num = ($('#profPhone').value || '').replace(/[^\d]/g, '').replace(/^0+/, '');
    const phoneNumber = num ? $('#profCc').value + num : '';
    const gender = profileState.gender || S.settings.gender;
    if (nm.error) return profileFail(nm.error);
    if (nickname && nickname.length < 2) return profileFail('الاسم المستعار حرفان على الأقل، أو اتركه فارغاً.');
    if (num && (num.length < 7 || num.length > 13)) return profileFail('اكتب رقم تليفون صحيحاً بدون رمز الدولة، أو اتركه فارغاً.');
    if (!gender) return profileFail('اختر نوع الحساب.');
    return runProfile('info', async () => {
      await Auth.saveProfile({ firstName: nm.first, lastName: nm.last, nickname, phoneNumber, gender });
      Object.assign(S.session.user, { firstName: nm.first, lastName: nm.last, name: nm.first + ' ' + nm.last, nickname, phoneNumber });
      S.settings.gender = gender;
      profileState.gender = null;
      save();
      profileState.notice = 'تم حفظ التغييرات';
    });
  }
  if (form.dataset.form === 'profile-pass') {
    const pass = $('#profPass').value;
    if (pass.length < 8) return profileFail('كلمة المرور يجب أن تكون 8 أحرف على الأقل.');
    if (pass !== $('#profPass2').value) return profileFail('كلمتا المرور غير متطابقتين.');
    return runProfile('password', async () => {
      await Auth.updatePassword(pass);
      profileState.open = '';
      profileState.notice = 'تم تغيير كلمة المرور';
    });
  }
});

/* ---------- الإعدادات ---------- */
// لوحات الألوان: [المعرّف، الاسم، 60%، 30%، 10%] — الأولى هي الافتراضية
const PALETTES = [
  ['sakina', 'سكينة', '#F6F1E7', '#0F4C5C', '#C9A227'],
  ['rawda', 'روضة', '#F2F4EE', '#1F4D36', '#D49A3A'],
  ['fajr', 'فجر', '#EFF3F7', '#22305A', '#E2845A'],
  ['layl', 'ليل', '#F1F0F6', '#2E2A5C', '#E2B65C'],
  ['sahara', 'صحراء', '#F7F2EC', '#6B4428', '#3C9A80'],
  ['andalus', 'أندلس', '#F5F1EF', '#7E2A35', '#D4A24C'],
  ['ward', 'ورد', '#FAF3F2', '#553350', '#E0849A'],
  ['graphite', 'جرافيت', '#F2F2F7', '#2C2C2E', '#30B66A'],
];
const DEFAULT_PALETTE = PALETTES[0][0];

const sw = (attrs, checked) => `<span class="switch"><input type="checkbox" ${attrs} ${checked ? 'checked' : ''}><i></i></span>`;

/* ---------- البنود المستهدفة: أقسام تُفتح وتُقفل ---------- */
// وصف قصير تحت كل بند يساعد المبتدئ يعرف هو بيختار إيه
const ITEM_DESC = {
  fajr: 'فرض', dhuhr: 'فرض', asr: 'فرض', maghrib: 'فرض', isha: 'فرض',
  fajr_sunnah: 'ركعتان قبل الفرض', dhuhr_pre: 'أربع ركعات قبل الفرض', dhuhr_post: 'ركعتان بعد الفرض',
  maghrib_post: 'ركعتان بعد الفرض', isha_post: 'ركعتان بعد الفرض',
  duha: 'من ركعتين', witr: 'من ركعة', taraweeh: 'من ركعتين', fast_ramadan: 'كل يوم في رمضان',
  wake: 'عند الاستيقاظ من النوم', morning: 'من الفجر حتى الشروق', evening: 'من العصر حتى المغرب',
  sleep: 'قبل النوم', qiyam: 'ولو ركعتين',
  fajr_after: 'بعد السلام من الفرض', dhuhr_after: 'بعد السلام من الفرض', asr_after: 'بعد السلام من الفرض',
  maghrib_after: 'بعد السلام من الفرض', isha_after: 'بعد السلام من الفرض',
  dhikr: 'تأشيرة يومية، والعدد اختياري', istighfar: 'تأشيرة يومية، والعدد اختياري', salawat: 'تأشيرة يومية، والعدد اختياري',
};
const itemDesc = it => (it.id === 'quran' ? `هدفك ${S.settings.quranTarget} صفحة يومياً` : ITEM_DESC[it.id] || '');
const targetsOpen = new Set();   // الأقسام المفتوحة (في الذاكرة فقط)
const isOn = it => S.settings.targets[it.id] !== false;
const CHEVRON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>';

function targetsPanel() {
  const secs = SECTIONS.filter(s => !s.good);
  // الملخص يحسب بنود يومك المعتاد (رمضان يُحسب فقط وهو قائم)
  const inDay = secs.filter(s => !s.ram || isRamadan(todayKey())).flatMap(s => s.items);
  const onCount = inDay.filter(isOn).length;
  const rows = secs.map(sec => {
    const n = sec.items.filter(isOn).length, N = sec.items.length;
    const state = n === N ? 'on' : n === 0 ? '' : 'part';
    const open = targetsOpen.has(sec.id);
    const items = open ? `<div class="tsec-items" id="tsec-${sec.id}">${sec.items.map(it => `
        <label class="check-row${isOn(it) ? '' : ' off'}"><span>${it.name}${itemDesc(it) ? `<small>${itemDesc(it)}</small>` : ''}</span>
          ${sw(`data-target="${it.id}" aria-label="${it.name}"`, isOn(it))}</label>`).join('')}</div>` : '';
    return `<div class="tsec${open ? ' open' : ''}">
      <div class="tsec-head">
        <button class="tsec-title" data-act="tsec-toggle" data-val="${sec.id}" aria-expanded="${open}" aria-controls="tsec-${sec.id}">
          ${CHEVRON}<span>${sec.name}${sec.ram ? '<small>في رمضان فقط</small>' : ''}</span></button>
        <span class="tsec-count${n === N ? ' full' : ''}">${n} / ${N}</span>
        <button class="sec-switch ${state}" role="switch" aria-checked="${state === 'on' ? 'true' : state === 'part' ? 'mixed' : 'false'}"
          data-act="tsec-switch" data-val="${sec.id}" aria-label="تشغيل قسم ${sec.name} كله"></button>
      </div>${items}</div>`;
  }).join('');
  return `<div class="panel"><h3>البنود المستهدفة</h3>
    <div class="targets-sum"><span>يومك فيه <b>${onCount}</b> من ${inDay.length} بنداً</span></div>
    <div class="meter targets-meter"><i style="width:${inDay.length ? Math.round(onCount / inDay.length * 100) : 0}%"></i></div>
    <div class="tsecs">${rows}</div>
    <p class="note" style="margin-top:10px">اضغط على القسم لفتحه، والمفتاح يشغّل القسم كله أو يقفله. البنود المقفولة تختفي من يومك ولا تدخل في النسبة.</p>
  </div>`;
}

// بطاقة المزامنة: أيقونة وعنوان حسب الحالة + آخر مزامنة + زر — تُحدَّث في مكانها من sync.js
const SYNC_IC = {
  synced: '<path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 8.5a4 4 0 0 1-.5 9.5H7Z"/><path d="m9.5 13 2 2 3.5-3.5"/>',
  syncing: '<path d="M20 12a8 8 0 0 1-14.3 4.9"/><path d="M4 12a8 8 0 0 1 14.3-4.9"/><path d="M18.5 3v4.2h-4.2M5.5 21v-4.2h4.2"/>',
  offline: '<path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 8.5a4 4 0 0 1-.5 9.5H7Z"/><path d="M4 4l16 16"/>',
  error: '<path d="M12 4 2.8 19.5h18.4Z"/><path d="M12 10v4.2M12 17h.01"/>',
  idle: '<path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 8.5a4 4 0 0 1-.5 9.5H7Z"/>',
};
function syncCardHTML() {
  if (authLost) return `<div class="panel sync-card" id="syncCard" data-state="error"><h3>المزامنة</h3>
    <p class="note">انقطع ربط حسابك بالخادم. أنت ما زلت داخل التطبيق وسجلاتك محفوظة على هذا الجهاز، والمزامنة متوقفة حتى تعيد إدخال كلمة المرور.</p>
    <button class="primary" data-act="reauth">إعادة الربط</button></div>`;
  const st = Sync.state.status, n = Object.keys(S.pending || {}).length;
  const hm = t => `${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
  const waiting = n ? `بانتظار رفع ${n === 1 ? 'يوم واحد' : n === 2 ? 'يومين' : n <= 10 ? `${n} أيام` : `${n} يوماً`}` : '';
  const [title, detail] = {
    syncing: ['جارٍ المزامنة…', 'نرفع سجلاتك ونجلب الجديد من أجهزتك الأخرى'],
    synced: ['متزامن', Sync.state.at ? `آخر مزامنة ${hm(new Date(Sync.state.at))}` : ''],
    offline: ['بلا اتصال', 'ستتم المزامنة تلقائياً عند عودة الإنترنت'],
    error: ['تعذّرت المزامنة', 'ستُعاد المحاولة تلقائياً'],
    setup: ['قاعدة البيانات غير جاهزة', 'شغّل ملف supabase/schema.sql في Supabase'],
  }[st] || ['لم تتم المزامنة بعد', 'سجلاتك محفوظة على هذا الجهاز'];
  const kind = st === 'setup' ? 'error' : SYNC_IC[st] ? st : 'idle';
  return `<div class="panel sync-card" id="syncCard" data-state="${kind}"><h3>المزامنة</h3>
    <div class="sync-row">
      <span class="sync-ic" aria-hidden="true"><svg viewBox="0 0 24 24">${SYNC_IC[kind]}</svg></span>
      <span class="sync-text" role="status"><b>${title}</b><small id="syncStatus">${esc([detail, waiting].filter(Boolean).join(' · '))}</small></span>
      <button class="sync-btn" data-act="sync-now" ${st === 'syncing' ? 'disabled' : ''}>${st === 'syncing' ? 'جارٍ…' : 'مزامنة الآن'}</button>
    </div>
    <p class="sync-note">سجلاتك محفوظة في حسابك ومتزامنة بين أجهزتك.</p>
  </div>`;
}

// المظهر والألوان (في صفحة «حسابي»)
function appearancePanel() {
  const st = S.settings;
  // معاينة مصغّرة لشاشة اليوم بألوان كل لوحة
  const palettes = PALETTES.map(([id, name, p, s, a]) => `
    <button class="pal2" data-act="palette" data-val="${id}" aria-pressed="${st.palette === id}" aria-label="لوحة ${name}${id === DEFAULT_PALETTE ? ' (الافتراضية)' : ''}">
      <span class="pm" style="--mp:${p};--ms:${s};--ma:${a}" aria-hidden="true">
        <i class="pm-hero"><b class="pm-ring"></b><i class="pm-lines"><u></u><u class="s"></u></i></i>
        <i class="pm-row"><u></u><b></b></i>
        <i class="pm-row"><u class="s"></u><b class="on"></b></i>
        <i class="pm-tab"><u></u><u class="on"></u><u></u></i>
        <i class="pm-check">✓</i>
      </span>
      <span class="pal2-name">${name}</span>
      ${id === DEFAULT_PALETTE ? '<span class="pal2-def">الافتراضية</span>' : ''}
    </button>`).join('');

  const THEME_IC = {
    auto: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16Z" fill="currentColor"/>',
    light: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
    dark: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z"/>',
  };
  const THEME_HINT = { auto: 'يتبع إعداد جهازك: فاتح نهاراً وداكن ليلاً.', light: 'ألوان فاتحة طوال الوقت.', dark: 'ألوان داكنة مريحة للعين ليلاً.' };
  const theme = THEME_HINT[st.theme] ? st.theme : 'auto';
  const themes = [['auto', 'تلقائي'], ['light', 'فاتح'], ['dark', 'داكن']].map(([v, l]) =>
    `<button data-act="theme" data-val="${v}" aria-pressed="${theme === v}"><svg viewBox="0 0 24 24" aria-hidden="true">${THEME_IC[v]}</svg>${l}</button>`).join('');
  const palName = (PALETTES.find(p => p[0] === st.palette) || PALETTES[0])[1];

  return `
  <div class="panel"><h3>المظهر والألوان</h3>
    <div class="ap-seg" role="group" aria-label="المظهر">${themes}</div>
    <p class="ap-hint">${THEME_HINT[theme]}</p>
    <div class="ap-sub"><b>لوحة الألوان</b><small>${palName}</small></div>
    <div class="pal2-grid pv-${theme}">${palettes}</div>
  </div>
  `;
}

function renderSettings() {
  const st = S.settings;
  const t = todayKey();

  return `
  <h1 class="page-title">الإعدادات</h1>

  ${prayerSettingsPanel()}

  ${typeof notifySettingsPanel === 'function' ? notifySettingsPanel() : ''}

  ${targetsPanel()}

  <div class="panel"><h3>الأهداف الشخصية</h3>
    <div class="set-group">
      <label class="field-row"><span>الورد القرآني<small>صفحات يومياً</small></span>
        <input type="number" min="1" max="604" inputmode="numeric" data-set="quranTarget" value="${st.quranTarget}"></label>
      <label class="field-row"><span>الصدقة<small>مرات أسبوعياً</small></span>
        <input type="number" min="1" max="50" inputmode="numeric" data-set="charityTarget" value="${st.charityTarget}"></label>
    </div>
  </div>

  <div class="panel"><h3>الأوضاع</h3>
    <div class="set-group">
      <label class="check-row"><span>وضع رمضان تلقائياً<small>بتقويم أم القرى — الشهر الحالي: ${esc(fmt(FMT_HMONTH_NAME, t))}</small></span>
        ${sw('data-set="ramadanAuto" aria-label="وضع رمضان تلقائياً"', st.ramadanAuto)}</label>
      <label class="check-row"><span>إخفاء النسب المئوية<small>تبقى الأشرطة وتختفي الأرقام، لمن يحب ألا تتحول عبادته إلى أرقام</small></span>
        ${sw('data-set="hidePct" aria-label="إخفاء النسب المئوية"', st.hidePct)}</label>
      <label class="check-row"><span>التسجيل التلقائي من الأدوات<small>ما تسبّحه في المسبحة، وما تتمّه من الأذكار، وما تقرؤه في المصحف يُسجَّل في جدول اليوم وحده</small></span>
        ${sw('data-set="autoLog" aria-label="التسجيل التلقائي من الأدوات"', st.autoLog !== false)}</label>
      <label class="check-row"><span>«تقبّل الله» عند التسجيل<small>كلمة خفيفة تظهر على البند ثم تختفي</small></span>
        ${sw('data-set="bless" aria-label="رسالة تقبل الله عند التسجيل"', st.bless !== false)}</label>
      <label class="check-row"><span>اهتزاز خفيف عند التسجيل<small>نبضة قصيرة في الهاتف عند تعليم بند (أندرويد)</small></span>
        ${sw('data-set="haptic" aria-label="اهتزاز خفيف عند التسجيل"', st.haptic === true)}</label>
      ${isFemale() ? `<label class="check-row"><span>استثناء الورد القرآني في أيام العذر<small>يخرج الورد من نسبة اليوم ويختفي من الجدول في أيام العذر</small></span>
        ${sw('data-set="excuseQuran" aria-label="استثناء الورد القرآني في أيام العذر"', st.excuseQuran === true)}</label>` : ''}
    </div>
  </div>

  ${typeof aboutPanel === 'function' ? aboutPanel() : ''}

  <p class="footnote">رفيق — تطبيق مجاني بلا إعلانات لمحاسبة النفس.<br><a href="privacy.html">سياسة الخصوصية</a> · <a href="terms.html">شروط الاستخدام</a></p>`;
}

// أقسام الإعدادات تُطوى وتُفتح بالضغط على عنوانها. مطويّة افتراضياً، ونتذكّر المفتوح منها على هذا الجهاز
const FOLD_KEY = 'rafiq.settingsOpen';
const foldOpen = () => { try { const a = JSON.parse(localStorage.getItem(FOLD_KEY)); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
function foldPanels(root) {
  const open = foldOpen();
  root.querySelectorAll(':scope > .panel').forEach((p, i) => {
    const h = p.querySelector(':scope > h3');
    if (!h) return;
    const key = h.textContent.trim(), on = open.includes(key), id = 'fold' + i;
    p.classList.add('fold');
    p.classList.toggle('folded', !on);
    h.dataset.fold = key;
    h.setAttribute('role', 'button');
    h.tabIndex = 0;
    h.setAttribute('aria-expanded', on);
    [...p.children].forEach(c => { if (c !== h) c.hidden = !on; });
    h.setAttribute('aria-controls', id); p.id = p.id || id;
  });
}
function toggleFold(h) {
  const p = h.parentElement, on = p.classList.contains('folded');
  p.classList.toggle('folded', !on);
  h.setAttribute('aria-expanded', on);
  [...p.children].forEach(c => { if (c !== h) c.hidden = !on; });
  const key = h.dataset.fold, open = foldOpen().filter(k => k !== key);
  if (on) open.push(key);
  try { localStorage.setItem(FOLD_KEY, JSON.stringify(open)); } catch (e) { /* لا شيء */ }
}
document.addEventListener('click', e => { const h = e.target.closest('[data-fold]'); if (h) toggleFold(h); });
document.addEventListener('keydown', e => {
  const h = e.target.closest && e.target.closest('[data-fold]');
  if (h && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggleFold(h); }
});

/* ============================================================
 * التفاعل
 * ============================================================ */
function toast(msg, ms) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.remove('has-btn');
  el.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('show'), ms || Math.max(2200, msg.length * 55));
}

function applyTheme() {
  const root = document.documentElement;
  const t = S.settings.theme;
  if (t === 'light' || t === 'dark') root.dataset.theme = t;
  else delete root.dataset.theme;
  const pal = PALETTES.find(p => p[0] === S.settings.palette) || PALETTES[0];
  root.dataset.palette = pal[0];
  syncThemeColor();
  setTimeout(syncThemeColor, 320);   // بعد انتهاء انتقال لون الخلفية
}

// شريط الحالة/المتصفح أعلى الشاشة بنفس لون خلفية الصفحة — بلا شريط ملوّن مختلف
function syncThemeColor() {
  // نقرأ لون الخلفية من عنصر مخفي بلا انتقال (فلا نلتقط لوناً في منتصف التحوّل)،
  // ونترك المتصفح يحوّله إلى #RRGGBB عبر canvas مهما كانت صيغته (rgb / oklab / color()).
  let probe = document.getElementById('bgProbe');
  if (!probe) {
    probe = document.createElement('i');
    probe.id = 'bgProbe';
    probe.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;background:var(--bg);transition:none';
    document.body.appendChild(probe);
  }
  const raw = getComputedStyle(probe).backgroundColor;
  let bg = raw;
  try {
    const cx = (syncThemeColor._cx ||= document.createElement('canvas').getContext('2d'));
    cx.fillStyle = '#000'; cx.fillStyle = raw;
    cx.fillRect(0, 0, 1, 1);
    const [r, g, b] = cx.getImageData(0, 0, 1, 1).data;
    bg = '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
  } catch (e) { /* نُبقي الصيغة الأصلية */ }
  document.querySelectorAll('meta[name="theme-color"]').forEach(m => { m.removeAttribute('media'); m.content = bg; });
}
try { window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => setTimeout(syncThemeColor, 50)); } catch (e) { /* متصفحات قديمة */ }

document.addEventListener('click', e => {
  if (e.target.id === 'jump' && e.target.showPicker) { try { e.target.showPicker(); } catch (err) { /* يفتح افتراضياً */ } }
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const act = el.dataset.act;
  const id = el.dataset.id;
  const it = id ? BY_ID[id] : null;
  const k = cur;
  if (['check', 'prayer', 'step', 'counter', 'bulk-after', 'mode'].includes(act)) haptic();
  const wasDone = it && ['check', 'prayer', 'step', 'counter'].includes(act) ? isDone(it, getDay(k).v[id]) : null;

  switch (act) {
    case 'tab':
      view = el.dataset.view;
      if (typeof toolState !== 'undefined') toolState.open = null;   // أي تبويب يُغلق الأداة المفتوحة
      if (view === 'profile') Object.assign(profileState, { open: '', error: '', notice: '', gender: null });
      if (view === 'stats') pk = periodStart(statsPeriod, cur);
      render();
      window.scrollTo(0, 0);
      return;
    case 'day': goDay(+el.dataset.delta); return;
    case 'cal-open': openCalendar(); return;
    case 'locate-me': locateMe(); return;
    case 'loc-step-gps': locateMe(); return;
    case 'loc-step-city':
      if ((cityPick.place && setPlace(cityPick.place)) || setCity(($('#locCity') || {}).value)) { render(); window.scrollTo(0, 0); toast(`المواقيت حسب ${userLocation().label}`); }
      return;
    case 'cal-close': closeCalendar(); return;
    case 'cal-month': {
      const next = addMonths(calState.month, +el.dataset.delta);
      if (next <= monthStart(todayKey())) { calState.month = next; drawCalendar(); }
      return;
    }
    case 'cal-pick': haptic(); pickDate(el.dataset.k); return;
    case 'cal-today': pickDate(todayKey()); return;
    case 'jump-card': {
      const card = document.getElementById('card-' + id);
      if (card) { card.scrollIntoView({ behavior: 'smooth', block: 'center' }); card.classList.add('flash'); setTimeout(() => card.classList.remove('flash'), 1200); }
      return;
    }
    case 'go-today': cur = todayKey(); render(); swapAnim('next'); window.scrollTo(0, 0); return;
    case 'period': goPeriod(+el.dataset.delta); return;
    case 'period-kind': {
      const nk = el.dataset.val;
      if (!PERIODS[nk] || nk === statsPeriod) return;
      // نبقى على نفس الموضع الزمني: اليوم/الأسبوع/الشهر الذي يحتوي آخر يوم في الفترة الحالية
      const anchor = periodEnd(statsPeriod, pk) > todayKey() ? todayKey() : periodEnd(statsPeriod, pk);
      statsPeriod = nk;
      pk = periodStart(nk, anchor);
      render();
      return;
    }
    case 'period-go': {
      const ns = el.dataset.val;
      if (!ns || ns === pk) return;
      const dir = ns > pk ? 'next' : 'prev';
      pk = ns;
      render();
      swapAnim(dir);
      return;
    }
    case 'check':
      setVal(k, id, getDay(k).v[id] ? null : 1);
      noteSrc(k, id, getDay(k).v[id] ? 'يدوي' : null);
      break;
    case 'prayer': {
      const v = el.dataset.val;
      setVal(k, id, getDay(k).v[id] === v ? null : v);
      if (getDay(k).v[id] && typeof maybeAskNotify === 'function') setTimeout(maybeAskNotify, 700);
      break;
    }
    case 'step': {
      const n = getDay(k).v[id] || 0;
      setVal(k, id, stepValue(it, n, +el.dataset.delta));
      if (it.type === 'pages') noteSrc(k, id, getDay(k).v[id] ? 'يدوي' : null);
      break;
    }
    case 'counter': {
      const v = getDay(k).v[id];
      setVal(k, id, v && v.d ? null : { d: 1, ...(v && v.n ? { n: v.n } : {}) });
      noteSrc(k, id, getDay(k).v[id] ? 'يدوي' : null);
      break;
    }
    case 'mode': {
      const m = el.dataset.mode;
      // أيام العذر مفعّلة (ولو موروثة من أمس): الزر يفتح نافذة الإنهاء
      if (m === 'excuse' && excuseInfo(k).on) { excuseSheet = k; break; }
      const day = editDay(k);
      day[m] = !day[m];
      if (!day[m]) delete day[m];
      if (m === 'excuse' && day.excuse) delete day.excuseOff;   // العذر والسفر يجتمعان
      markDirty(k);
      cleanup(k);
      save();
      break;
    }
    case 'excuse-end': excuseSheet = k; break;
    case 'excuse-close': excuseSheet = null; break;
    case 'excuse-yes': case 'excuse-no': case 'excuse-stop': {
      excuseSheet = null;
      const yes = act === 'excuse-yes';
      // «انتهت»: علامة انتهاء في اليوم (أو الذي قبله) فلا يرث ما بعده العذر
      const at = act === 'excuse-stop' && el.dataset.back === '1' ? addDays(k, -1) : k;
      const day = editDay(at);
      if (yes) { day.excuse = true; delete day.excuseOff; }
      else { delete day.excuse; day.excuseOff = true; }
      markDirty(at);
      if (at !== k) { const d2 = editDay(k); if (d2.excuse) { delete d2.excuse; markDirty(k); } }
      save();
      if (!yes) toast('عادت الصلوات إلى جدولكِ · تقبّل الله');
      break;
    }
    case 'bulk-after': {
      const day = getDay(k);
      const list = DAILY.filter(i => i.after && visibleOn(i, k) && applicable(i, day, k));
      const all = list.every(i => day.v[i.id]);
      list.forEach(i => setVal(k, i.id, all ? null : 1));
      break;
    }
    case 'palette':
      S.settings.palette = el.dataset.val;
      save();
      applyTheme();
      if (view === 'profile') { renderKeepingProfile(); return; }   // لا نمسح ما يكتبه في نموذج البيانات
      break;
    case 'gender': {
      if ($('#welcomeFirst')) {
        const nm = readName('welcome');
        if (nm.error) { toast(nm.error); $('#' + nm.focus).focus(); return; }
        if (S.session) Object.assign(S.session.user, { firstName: nm.first, lastName: nm.last, name: nm.first + ' ' + nm.last });
      }
      S.settings.gender = el.dataset.val === 'female' ? 'female' : 'male';
      save();
      if (S.session) Auth.saveProfile({ firstName: S.session.user.firstName, lastName: S.session.user.lastName, gender: S.settings.gender }).catch(() => {});
      break;
    }
    case 'auth-provider': {
      if (authState.busy) return;
      const prov = el.dataset.val;
      if (!Auth.enabled[prov]) { authFail(`تسجيل الدخول عبر ${PROVIDER_NAMES[prov]} غير مفعّل بعد. استخدم البريد الإلكتروني حالياً.`); return; }
      runAuth(prov, async () => {
        const user = await Auth.signInWithProvider(prov);
        if (user) signedIn(user);
      });
      return;
    }
    case 'intro-next':
      introState.dir = 'next';
      introState.step = Math.min(INTRO_SLIDES.length - 1, introState.step + 1);
      break;
    case 'intro-go': {
      const to = +el.dataset.i;
      if (to === introState.step) return;
      introState.dir = to > introState.step ? 'next' : 'prev';
      introState.step = to;
      break;
    }
    case 'intro-skip':
    case 'intro-signin':
      finishIntro('signin');
      return;
    case 'intro-start':
      finishIntro('signup');
      return;
    case 'profile-open':
      Object.assign(profileState, { open: el.dataset.val, error: '', notice: '' });
      render();
      { const f = $('#profPass'); if (f) f.focus(); }
      return;
    case 'profile-gender':
      // بدون إعادة رسم حتى لا تضيع التعديلات المكتوبة في الحقول
      profileState.gender = el.dataset.val === 'female' ? 'female' : 'male';
      el.parentElement.querySelectorAll('button').forEach(btn => {
        const on = btn === el;
        btn.setAttribute('aria-pressed', on); btn.setAttribute('aria-checked', on);
      });
      haptic();
      syncProfileSave();
      return;
    case 'profile-close':
      Object.assign(profileState, { open: '', error: '' });
      break;
    case 'signup-gender':
      authState.signupGender = el.dataset.val === 'female' ? 'female' : 'male';
      el.parentElement.querySelectorAll('button').forEach(b => {
        const on = b === el;
        b.setAttribute('aria-pressed', on); b.setAttribute('aria-checked', on);
      });
      haptic();
      return;
    case 'auth-eye': {
      const inp = document.getElementById(el.dataset.val);
      if (inp) {
        const show = inp.type === 'password';
        inp.type = show ? 'text' : 'password';
        el.setAttribute('aria-pressed', String(show));
        el.setAttribute('aria-label', show ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور');
      }
      return;
    }
    case 'auth-tab': {
      const em = $('#authEmail');
      if (em) authState.email = em.value.trim();
      Object.assign(authState, { tab: el.dataset.val, error: '' });
      break;
    }
    case 'auth-mode': {
      const em = $('#authEmail');
      if (em) authState.email = em.value.trim();
      Object.assign(authState, { mode: el.dataset.val, error: '' });
      break;
    }
    case 'auth-forgot': {
      const email = ($('#authEmail').value || '').trim();
      authState.email = email;
      if (!EMAIL_RE.test(email)) { authFail('اكتب بريدك الإلكتروني أولاً، ثم اضغط «نسيت كلمة المرور».'); return; }
      runAuth('email', async () => {
        await Auth.resetPassword(email);
        authState.busy = '';
        render();
        toast('أرسلنا رابط إعادة تعيين كلمة المرور إلى بريدك');
      });
      return;
    }
    case 'confirm-resend':
      runAuth('resend', async () => {
        await Auth.resendConfirmation(authState.email);
        authState.busy = '';
        render();
        toast('أعدنا إرسال رابط التأكيد');
      });
      return;
    case 'otp-back':
      Object.assign(authState, { step: 'form', error: '' });
      break;
    case 'otp-resend':
      runAuth('resend', async () => {
        await Auth.sendPhoneOtp(authState.cc + authState.phone);
        Object.assign(authState, { busy: '', resendAt: Date.now() + 30000 });
        render();
        toast('أعدنا إرسال الرمز');
      });
      return;
    case 'quick-tool':
      view = 'tools';
      openTool(el.dataset.val);
      return;
    case 'reauth':
      Object.assign(authState, { reauth: true, mode: 'signin', tab: 'email', step: 'form', error: '', busy: '', email: (S.session && S.session.user.email) || authState.email });
      render(); window.scrollTo(0, 0);
      return;
    case 'reauth-cancel':
      authState.reauth = false; render(); window.scrollTo(0, 0);
      return;
    case 'signout':
      if (!confirm('تسجيل الخروج من هذا الجهاز؟ سجلاتك محفوظة في حسابك.')) return;
      (async () => {
        manualSignOut = true;
        await Sync.flush();
        Sync.stop();
        await Auth.signOut().catch(() => {});
        authLost = false;
        switchToAnon();
        applyTheme();
        Object.assign(authState, { step: 'form', error: '', busy: '' });
        render();
        window.scrollTo(0, 0);
      })();
      return;
    case 'sync-now':
      Sync.now();
      return;
    case 'tsec-toggle': {
      const id = el.dataset.val;
      targetsOpen.has(id) ? targetsOpen.delete(id) : targetsOpen.add(id);
      break;
    }
    case 'tsec-switch': {
      const sec = SECTIONS.find(s => s.id === el.dataset.val);
      if (!sec) return;
      const allOn = sec.items.every(isOn);
      for (const it of sec.items) S.settings.targets[it.id] = !allOn;
      save();
      break;
    }
    case 'notify-level':
      setNotifyLevel(el.dataset.val);
      break;
    case 'notify-enable':
      enableNotifyFromSettings();
      return;
    case 'notify-test':
      testNotify();
      return;
    case 'asr-school':
      S.settings.asrSchool = el.dataset.val === 'hanafi' ? 'hanafi' : 'std';
      save();
      toast(asrHanafi() ? 'وقت العصر على المذهب الحنفي' : 'وقت العصر على قول الجمهور');
      break;
    case 'weekly-close':
      try { localStorage.setItem(WEEKLY_KEY, todayKey()); } catch (err) { /* لا شيء */ }
      break;
    case 'clock':
      S.settings.clock = el.dataset.val === '24' ? '24' : '12';
      save();
      break;
    case 'theme':
      S.settings.theme = el.dataset.val;
      save();
      applyTheme();
      if (view === 'profile') { renderKeepingProfile(); return; }   // لا نمسح ما يكتبه في نموذج البيانات
      break;
    case 'export': exportData(); return;
    case 'import': $('#importFile').click(); return;
    case 'reset': {
      const signed = !!S.session;
      const msg = signed
        ? 'سيتم مسح كل تسجيلاتك وإعداداتك من هذا الجهاز ومن حسابك نهائياً، ولا يمكن التراجع. هل أنت متأكد؟'
        : 'سيتم مسح كل تسجيلاتك وإعداداتك من هذا الجهاز نهائياً. هل أنت متأكد؟';
      if (!confirm(msg)) return;
      if (signed) {
        (async () => {
          try { await Sync.wipeRemote(); }
          catch (err) { toast('تعذّر المسح من حسابك. تحقق من الاتصال وحاول مرة أخرى.'); return; }
          S = normalize({ session: S.session });
          save();
          cur = todayKey();
          applyTheme();
          render();
          toast('تم مسح البيانات');
        })();
        return;
      }
      try { localStorage.removeItem(ANON_KEY); } catch (err) { /* ignore */ }
      S = normalize(null);
      cur = todayKey();
      applyTheme();
      toast('تم مسح البيانات');
      break;
    }
    default: return;
  }
  render();
  if (wasDone === false && isDone(it, getDay(k).v[id])) blessItem(id, it);
});

// كلمة خفيفة على البند الذي سجّلته للتو، ثم تختفي (لا تُحفظ ولا تتكرر للبند نفسه حتى يُلغى ويُعاد)
const BLESS = { prayer: 'تقبّل الله صلاتك', sadaqa: 'تقبّل الله صدقتك', fast_vol: 'تقبّل الله صيامك', fast_ramadan: 'تقبّل الله صيامك' };
function blessItem(id, it) {
  if (S.settings.bless === false) return;
  const card = document.getElementById('card-' + id);
  if (!card) return;
  const b = document.createElement('span');
  b.className = 'bless';
  b.setAttribute('role', 'status');
  b.textContent = BLESS[id] || BLESS[it.type] || 'تقبّل الله';
  card.appendChild(b);
  setTimeout(() => b.remove(), 1700);
}

document.addEventListener('change', e => {
  const el = e.target;
  if (el.id === 'jump') {
    if (el.value && el.value <= todayKey()) { cur = el.value; render(); }
    return;
  }
  if (el.dataset.act === 'counter-n') {
    const n = Math.max(0, parseInt(el.value, 10) || 0);
    setVal(cur, el.dataset.id, n ? { d: 1, n } : null);
    noteSrc(cur, el.dataset.id, n ? 'يدوي' : null);
    render();
    return;
  }
  if (el.dataset.act === 'pages-n') {
    const n = Math.max(0, Math.min(604, parseInt(el.value, 10) || 0));
    setVal(cur, el.dataset.id, n);
    noteSrc(cur, el.dataset.id, n ? 'يدوي' : null);
    render();
    return;
  }
  if (el.dataset.target) {
    S.settings.targets[el.dataset.target] = el.checked;
    save();
    render();   // تحديث عدد القسم والملخص
    return;
  }
  if (el.dataset.set) {
    const key = el.dataset.set;
    let val;
    if (el.type === 'checkbox') val = el.checked;
    else if (el.type === 'number') val = Math.max(1, Math.min(+el.max || 999, parseInt(el.value, 10) || 1));
    else val = el.value;
    S.settings[key] = val;
    save();
    applyTheme();
    render();
    return;
  }
  if (el.id === 'importFile' && el.files && el.files[0]) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        if (!data || typeof data.days !== 'object') throw new Error('bad');
        if (!confirm('سيتم استبدال بياناتك الحالية بالنسخة المستوردة. متابعة؟')) return;
        data.session = S.session;
        delete data.pending; delete data._sh;
        S = normalize(data);
        if (S.session) {
          const now = Date.now();
          for (const k of Object.keys(S.days)) { S.days[k].u = now; S.pending[k] = 1; }
          S.settingsU = now;
          S.pendingSettings = true;
        }
        save();
        applyTheme();
        render();
        toast('تم الاستيراد');
      } catch (err) {
        toast('الملف غير صالح');
      }
    };
    reader.readAsText(el.files[0]);
    el.value = '';
  }
});

function exportData() {
  const blob = new Blob([JSON.stringify({ ...S, session: undefined, pending: undefined, pendingSettings: undefined, settingsU: undefined, _sh: undefined }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `rafiq-backup-${todayKey()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// تحديث «اليوم» إذا بقي التطبيق مفتوحاً بعد منتصف الليل
let lastToday = todayKey();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  const t = todayKey();
  if (t !== lastToday) {
    if (cur === lastToday) cur = t;
    lastToday = t;
    render();
  }
});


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
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  // نسجّل فوراً إن كانت الصفحة حُمّلت بالفعل، وإلا عند اكتمال التحميل
  // مع إعادة المحاولة: الاتصال البطيء قد يُفشل المحاولة الأولى
  const registerSW = (tries = 0) => navigator.serviceWorker.register('sw.js').catch(err => {
    console.warn('SW:', err);
    if (tries < 4) setTimeout(() => registerSW(tries + 1), 4000 * (tries + 1));
  });
  if (document.readyState === 'complete') registerSW();
  else window.addEventListener('load', () => registerSW(), { once: true });
}

/* ============================================================
 * تقويم رفيق — لوحة تصعد من الأسفل بدل تقويم المتصفح
 * عربي، يبدأ بالسبت (كأسبوع المؤشرات)، الهجري تحت الميلادي،
 * ونقطة تحت كل يوم فيه تسجيل.
 * ============================================================ */
const FMT_HDAY = makeFmt('en-u-ca-islamic-umalqura', { day: 'numeric' });
const FMT_MONTH_AR = makeFmt('ar-EG-u-nu-latn', { month: 'long', year: 'numeric' });
const CAL_WEEKDAYS = ['سبت', 'أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة'];
const calState = { open: false, month: null };   // month = مفتاح أول يوم في الشهر المعروض

const monthStart = k => k.slice(0, 8) + '01';
function addMonths(mk, n) {
  const d = dateOf(mk); d.setDate(1); d.setMonth(d.getMonth() + n);
  return keyOf(d);
}

function renderCalendar() {
  const t = todayKey(), mk = calState.month, first = dateOf(mk);
  const lastDay = new Date(first.getFullYear(), first.getMonth() + 1, 0);
  const lastKey = keyOf(lastDay);
  const lead = (first.getDay() + 1) % 7;               // خانات فارغة قبل اليوم الأول (الأسبوع يبدأ بالسبت)
  const hStart = fmt(FMT_HMONTH_NAME, mk), hEnd = fmt(FMT_HMONTH_NAME, lastKey);
  const hijriLabel = hStart === hEnd ? hStart : `${hStart.replace(/\s*\d+.*$/, '')} – ${hEnd}`;
  const canNext = addMonths(mk, 1) <= monthStart(t);

  let cells = '';
  for (let i = 0; i < lead; i++) cells += '<span class="cal-empty"></span>';
  for (let d = 1; d <= lastDay.getDate(); d++) {
    const k = `${mk.slice(0, 8)}${pad(d)}`;
    const future = k > t;
    const p = !future && S.days[k] ? dayProgress(k) : null;
    const r = p && p.total ? p.done / p.total : 0;
    const exDay = !future && isFemale() && excuseInfo(k).on;
    const mark = exDay ? 'ex' : r >= 1 ? 'full' : r > 0 ? 'part' : '';
    const cls = ['cal-day', k === cur ? 'sel' : '', k === t ? 'today' : '', mark].filter(Boolean).join(' ');
    const hd = FMT_HDAY ? FMT_HDAY.format(dateOf(k)) : '';
    const label = `${fmt(FMT_DAY, k)}${mark === 'full' ? '، يوم مكتمل' : mark === 'part' ? '، فيه تسجيل' : mark === 'ex' ? '، من أيام العذر' : ''}`;
    cells += `<button class="${cls}" data-act="cal-pick" data-k="${k}" ${future ? 'disabled' : ''} aria-label="${esc(label)}" ${k === cur ? 'aria-current="date"' : ''}>
      <b>${d}</b><small>${hd}</small><i></i></button>`;
  }

  return `
  <div class="cal-backdrop" data-act="cal-close"></div>
  <div class="cal-sheet" role="dialog" aria-modal="true" aria-label="اختيار التاريخ">
    <div class="cal-grip" aria-hidden="true"></div>
    <div class="cal-head">
      <button class="circle-btn" data-act="cal-month" data-delta="-1" aria-label="الشهر السابق">›</button>
      <div class="cal-title"><strong>${esc(fmt(FMT_MONTH_AR, mk))}</strong><span>${esc(hijriLabel)}</span></div>
      <button class="circle-btn" data-act="cal-month" data-delta="1" aria-label="الشهر التالي" ${canNext ? '' : 'disabled'}>‹</button>
    </div>
    <div class="cal-week">${CAL_WEEKDAYS.map(w => `<span>${w}</span>`).join('')}</div>
    <div class="cal-grid">${cells}</div>
    <div class="cal-foot">
      <span class="cal-legend"><i class="full"></i>يوم مكتمل <i class="part"></i>فيه تسجيل${isFemale() ? ' <i class="ex"></i>أيام العذر' : ''}</span>
      <button class="link-btn" data-act="cal-today">اليوم</button>
    </div>
  </div>`;
}

function drawCalendar() {
  let host = document.getElementById('calHost');
  if (!calState.open) { if (host) host.remove(); document.body.classList.remove('cal-open'); return; }
  if (!host) { host = document.createElement('div'); host.id = 'calHost'; document.body.appendChild(host); }
  host.innerHTML = renderCalendar();
  document.body.classList.add('cal-open');
}

function openCalendar() {
  calState.open = true;
  calState.month = monthStart(cur);
  drawCalendar();
  const sel = document.querySelector('.cal-day.sel') || document.querySelector('.cal-day.today');
  if (sel) sel.focus({ preventScroll: true });
}
function closeCalendar() {
  const host = document.getElementById('calHost');
  if (!host) { calState.open = false; return; }
  host.classList.add('closing');
  setTimeout(() => { calState.open = false; drawCalendar(); }, 180);
}
function pickDate(k) {
  if (!k || k > todayKey()) return;
  const dir = k > cur ? 'next' : 'prev';
  const changed = k !== cur;
  cur = k;
  closeCalendar();
  render();
  if (changed) swapAnim(dir);
  window.scrollTo(0, 0);
}

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && calState.open) closeCalendar();
  // أسهم لوحة المفاتيح في المؤشرات: اليمين للسابق واليسار للتالي (اتجاه القراءة العربية)
  if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !calState.open && !e.altKey && !e.ctrlKey && !e.metaKey) {
    const tag = document.activeElement && document.activeElement.tagName;
    if (/INPUT|TEXTAREA|SELECT/.test(tag || '') || !S.session || view !== 'stats') return;
    if (document.body.classList.contains('onboarding')) return;
    e.preventDefault();
    goPeriod(e.key === 'ArrowRight' ? -1 : 1);
  }
});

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
const FMT_TIME12 = makeFmt('ar-EG-u-nu-latn', { hour: 'numeric', minute: '2-digit', hour12: true });
const FMT_TIME24 = makeFmt('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const clock24 = () => S.settings.clock === '24';
const FMT_TIME = { format: d => { const f = clock24() ? FMT_TIME24 : FMT_TIME12; return f ? f.format(d) : ''; } };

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

// يجلب شهراً من Aladhan ويحفظه (مرة واحدة لكل مفتاح، ولا يكرر الطلب أثناء انتظاره)
function fetchMonthTimes(k) {
  const key = timesCacheKey(k);
  if (timesPending[key] || !navigator.onLine) return;
  if (timesFailedAt[key] && Date.now() - timesFailedAt[key] < TIMES_RETRY_MS) return;
  const loc = userLocation(), [y, m] = k.split('-');
  const url = `https://api.aladhan.com/v1/calendar/${y}/${+m}?latitude=${loc.lat}&longitude=${loc.lng}&method=${ALADHAN_METHOD[prayerMethod()] || 5}&school=${asrHanafi() ? 1 : 0}&iso8601=true`;
  timesPending[key] = fetch(url).then(r => r.ok ? r.json() : Promise.reject(r.status)).then(json => {
    if (json.code !== 200 || !Array.isArray(json.data)) throw new Error('bad');
    const days = {};
    for (const d of json.data) {
      const g = d.date.gregorian, dk = `${g.year}-${pad(g.month.number)}-${pad(+g.day)}`, tt = d.timings;
      days[dk] = { fajr: tt.Fajr, sunrise: tt.Sunrise, dhuhr: tt.Dhuhr, asr: tt.Asr, maghrib: tt.Maghrib, isha: tt.Isha };
    }
    delete timesFailedAt[key];
    const cache = timesCache();
    cache[key] = { at: Date.now(), days };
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
const DUHA_AFTER_SUNRISE_MIN = 20;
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
      لحساب المواقيت تُرسَل إحداثيات مدينتك أو موقعك إلى Aladhan، وعند البحث عن مدينة ليست في القائمة تُرسَل كلمة البحث إلى OpenStreetMap، وعند فتح خريطة القبلة أو البحث عن أقرب مسجد تُرسَل منطقتك إلى OpenStreetMap لعرض الخريطة وإيجاد المساجد. لا يُرسَل أي شيء آخر.</p>
  </div>`;
}

document.addEventListener('change', e => {
  const el = e.target.closest('[data-act-change]');
  if (!el) return;
  if (el.dataset.actChange === 'city' && el.value) { setCity(el.value); render(); toast(`المواقيت حسب ${userLocation().label}`); }
  if (el.dataset.actChange === 'method') { S.settings.prayerMethod = el.value; save(); render(); toast('تم تغيير طريقة الحساب'); }
});

applyTheme();
render();

// استعادة جلسة Supabase ومتابعة تغيّراتها (دخول عبر رابط بريد، تحديث الرمز، خروج...)
Auth.init((event, user) => {
  if (event === 'PASSWORD_RECOVERY') {
    Object.assign(authState, { step: 'recover', error: '', busy: '' });
    if (user) {
      if (storeKey !== userKey(user.id)) switchToUser(user);
      S.session = { user: { ...user, name: user.name || (S.session && S.session.user.name) || '' }, at: Date.now() };
      save();
    }
    render();
    return;
  }
  if (event === 'SIGNED_IN' && user && (!S.session || S.session.user.id !== user.id)) { signedIn(user); return; }
  if (event === 'USER_UPDATED' && user && S.session && S.session.user.id === user.id) {
    S.session.user = { ...S.session.user, email: user.email, phone: user.phone, name: user.name || S.session.user.name, firstName: user.firstName, lastName: user.lastName, nickname: user.nickname, phoneNumber: user.phoneNumber };
    save(); render(); return;
  }
  // عادت الجلسة (تجديد الرمز أو دخول جديد بنفس الحساب): نستأنف المزامنة
  if ((event === 'TOKEN_REFRESHED' || event === 'SIGNED_IN') && user && S.session && S.session.user.id === user.id && authLost) {
    authLost = false; Object.assign(authState, { reauth: false, step: 'form', error: '', busy: '' }); Sync.start(); render(); return;
  }
  if (event === 'SIGNED_OUT' && S.session) {
    if (manualSignOut) { manualSignOut = false; Sync.stop(); switchToAnon(); applyTheme(); render(); return; }
    markAuthLost();   // خروج لم يطلبه المستخدم (انتهاء الرمز...): يبقى داخل التطبيق وبياناته أمامه
  }
}).then(user => {
  if (user) {
    if (!S.session || S.session.user.id !== user.id) signedIn(user);
    else Sync.start();
  } else if (S.session && authState.step !== 'recover') {
    // لا جلسة من الخادم: لا نُخرج المستخدم أبداً. بلا إنترنت ننتظر عودته ونعيد الفحص، ومع الإنترنت نطلب إعادة الربط للمزامنة فقط
    if (navigator.onLine) markAuthLost(); else window.addEventListener('online', recheckAuth, { once: true });
  }
  render();
}).catch(() => render());

/* ---------- البقاء داخل التطبيق حتى «تسجيل الخروج» ----------
 * الحالة المحلية (S.session وسجلاتك) لا تُمسح إلا بالخروج اليدوي. إن انقطع ربط الحساب بالخادم
 * يعمل التطبيق كالمعتاد، وتتوقف المزامنة فقط حتى يعيد المستخدم إدخال كلمة المرور. */
async function recheckAuth() {
  const u = await Auth.current();
  if (u && S.session && u.id === S.session.user.id) { authLost = false; Sync.start(); render(); }
  else if (S.session && navigator.onLine) markAuthLost();
}
function markAuthLost() {
  if (!S.session) return;
  authLost = true;
  Sync.stop();
  render();
}
