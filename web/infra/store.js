'use strict';
/*
 * رفيق — المخزن: حالة الحساب S وحفظها على الجهاز، وتعديل أيام الجدول.
 * - كل حساب له مخزن مستقل على الجهاز (rafiq.u.<id>)، و«rafiq.v1» لما قبل تسجيل الدخول.
 * - S تُستبدل عند تغيير الحساب (switchToUser / switchToAnon)، فلا تُلتقط مرة واحدة: تُقرأ عند كل استدعاء.
 * - مفاتيح التخزين وشكل اليوم والإعدادات ثابتة: بيانات المستخدمين وجداول Supabase تعتمد عليها.
 * يعتمد على: core/dates.js عند التحميل؛ وعند الاستدعاء فقط: app.js (toast، EX_MEMO) و sync.js (Sync).
 */
const STORE_KEY = 'rafiq.v1';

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
    digits: 'la',      // شكل الأرقام: 'la' = 123 | 'ar' = ١٢٣ (core/digits.js)
    openAll: false,    // «اليوم»: كل الأقسام مفتوحة دائماً، بلا طي
    hilal: null,       // ضبط أول رمضان وآخره لكل سنة — core/hilal.js
    ramKhatma: 1,      // عدد الختمات التي ينويها في رمضان
    suhoor: false,     // تذكير السحور
    qada: null,   // قضاء رمضان: { n, since } — انظر core/seasons.js
    fitr: 0,      // آخر سنة هجرية أُخرجت فيها زكاة الفطر
    gender: null, // 'male' | 'female' — يُختار عند أول تشغيل
    theme: 'auto',
    palette: 'sakina',
  }, s.settings || {});
  // التذكيرات: التفضيلات تُزامَن مع الحساب (سجل ما أُرسل يبقى على الجهاز — انظر notify.js)
  s.settings.notify = Object.assign({ level: 'balanced', quietFrom: 23, cap: 6 }, s.settings.notify || {});
  const storedTypes = s.settings.notify.types || {};
  s.settings.notify.types = Object.assign(
    { prayerTime: false, prayerLog: true, adhkar: true, nawafil: false, missed: true },
    storedTypes);
  // «قبل خروج وقت الفجر» (أُضيف لاحقاً): يتبع تذكير تسجيل الصلاة لمن لم يختره بعد
  if (!('fajrEnding' in storedTypes)) s.settings.notify.types.fajrEnding = s.settings.notify.types.prayerLog !== false;
  // «قبل الإقامة» (أُضيف لاحقاً): مفعّل افتراضياً إلا لمن اختار «هادئ» أو أوقف التذكيرات
  if (!('iqama' in storedTypes)) s.settings.notify.types.iqama = !['quiet', 'off'].includes(s.settings.notify.level);
  // «تحذيرات الطقس» (أُضيف لاحقاً): مفعّل افتراضياً — سطر في تنبيهات موجودة، لا تنبيه زائد
  if (!('weather' in storedTypes)) s.settings.notify.types.weather = s.settings.notify.level !== 'off';
  // دقائق الإقامة لكل فريضة (تُضبط من «المواقيت» حسب المسجد) — core/reminders.js
  s.settings.iqama = Object.assign({}, Reminders.IQAMA_DEFAULT, s.settings.iqama || {});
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

function cleanup(k) {
  if (S.session) return; // نُبقي اليوم الفارغ ليُرفع مسحه للخادم
  const d = S.days[k];
  if (d && !Object.keys(d.v).length && !d.excuse && !d.excuseOff && !d.travel && !d.r) delete S.days[k];
}

