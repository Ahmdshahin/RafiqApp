'use strict';
/*
 * رفيق — نموذج المرحلة الأولى: «محاسبة النفس»
 * جدول المحاسبة اليومي + مؤشرات الأداء الأسبوعية + الإعدادات.
 * البيانات محفوظة على هذا الجهاز فقط (localStorage). لا نقاط ولا منافسة في هذه المرحلة.
 */


// كتالوج البنود (SECTIONS, ITEMS, BY_ID, DAILY, PRAYERS, PRAYER_OPTS) في core/catalog.js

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
// التاريخ الهجري (أم القرى) لمفتاح يوم: { y, m, d }
const hijriCache = new Map();
function hijriBase(k) {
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
// مع ضبط المستخدم لأول رمضان وآخره (core/hilal.js) — مصدر واحد للقواعد والمواسم والعرض
const hijriOf = k => Hilal.adjust(hijriBase, k, S.settings.hilal);
function hijriText(k) {
  const h = hijriOf(k);
  return h === hijriBase(k) ? fmt(FMT_HIJRI, k) : `${h.d} ${HJ_MONTHS[h.m - 1]} ${h.y} هـ`;
}
function hijriMonthText(k) {
  const h = hijriOf(k);
  return h === hijriBase(k) ? fmt(FMT_HMONTH_NAME, k) : `${HJ_MONTHS[h.m - 1]} ${h.y} هـ`;
}
const hijriMonth = k => hijriOf(k).m;

// التخزين وحالة الحساب S (load, save, getDay, editDay, setVal...) في infra/store.js

// التسجيل التلقائي من الأدوات (addCount, noteSrc, autoLogOn...) في app/log.js
// رسالة سفلية بزر (مثل «تراجع»)؛ تختفي وحدها
function toastAction(msg, label, fn, ms = 5000) {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(msg)}</span><button type="button" class="toast-btn">${esc(label)}</button>`;
  el.classList.add('show', 'has-btn');
  el.querySelector('.toast-btn').onclick = () => { el.classList.remove('show'); fn(); };
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('show'), ms);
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
// notYet: صلاة اليوم التي لم يدخل وقتها (لا تُعدّ فائتة في المؤشرات) — من خط الصلوات في app/prayertimes.js
const nyMemo = { at: '', state: {} };   // خط الصلوات مرة لكل دقيقة (يُسأل لكل بند)
function notYetToday(secId) {
  const at = todayKey() + Math.floor(Date.now() / 60000);
  if (nyMemo.at !== at) Object.assign(nyMemo, { at, state: prayerTimeline(todayKey()).state });
  const st = nyMemo.state[secId];
  return st === 'up' || st === 'next';
}
const scoringCtx = () => ({ settings: S.settings, startDate: S.startDate, today: todayKey(), getDay, hijriMonth, hijri: hijriOf, catalog: CATALOG, excuseMemo: exMemo(), notYet: notYetToday });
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
  if (view !== 'today') foldLeave();
  const main = $('#main');
  const onboarding = !S.session || !S.settings.gender || !S.settings.locationSet;
  document.body.classList.toggle('onboarding', onboarding);
  const invite = !S.session && authState.step !== 'recover' && typeof kgLandingHTML === 'function' ? kgLandingHTML() : '';
  if (invite) { document.body.classList.add('onboarding'); main.innerHTML = invite; return; }
  if (!S.session && !introState.seen && authState.step !== 'recover') { document.body.classList.add('onboarding'); main.innerHTML = renderIntro(); return; }
  if (!S.session || authState.step === 'recover' || (authState.reauth && authLost)) { document.body.classList.add('onboarding'); main.innerHTML = renderAuth(); afterAuthRender(); return; }
  if (!S.settings.gender) { main.innerHTML = renderWelcome(); return; }
  if (!S.settings.locationSet) { main.innerHTML = renderLocationStep(); return; }
  main.innerHTML = honorifics(view === 'today' ? renderToday() : view === 'stats' ? renderStats() : view === 'profile' ? renderProfile()
    : view === 'about' && typeof renderAboutApp === 'function' ? renderAboutApp() : view === 'changes' && typeof renderChanges === 'function' ? renderChanges()
    : view === 'tools' && typeof renderTools === 'function' ? renderTools() : renderSettings());
  digitsIn(main);   // شكل الأرقام (ui/digits.js) قبل أن تقيس motion.js ما تغيّر
  if (view === 'settings') foldPanels(main);
  if (typeof syncToolsDot === 'function') syncToolsDot();
  if (typeof maybeWhatsNew === 'function') maybeWhatsNew();
  if (typeof kgAfterRender === 'function') kgAfterRender();
  if (typeof backSync === 'function') backSync();   // زر الرجوع (ui/back.js)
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

// بقية التطبيق مقسّمة حسب الشاشة (تُحمَّل بعد هذا الملف بالترتيب في index.html):
// screens/onboarding.js، screens/today.js، screens/stats.js، screens/profile.js، screens/settings.js،
// app/interact.js، ui/touch.js، ui/calendar.js، app/prayertimes.js، ثم app/boot.js (التشغيل) آخرها.
