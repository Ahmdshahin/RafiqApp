'use strict';
/*
 * رفيق — التذكيرات
 * - والتطبيق مفتوح: بانر داخله، أو تنبيه نظام إن كان في الخلفية والإذن مفعّلاً (هذا الملف).
 * - والتطبيق مغلق: إشعارات الخادم (Web Push) من دالة supabase/functions/push-reminders — آخر الملف.
 * - التفضيلات (المستوى، الأنواع، ساعات الهدوء، الحد اليومي) في S.settings.notify وتُزامَن مع الحساب.
 * - سجل ما أُرسل، وحالة «سألناك عن الإذن» تبقى على هذا الجهاز فقط (rafiq.notify.<id>) ولا تُرفع.
 * - المخطِّط dueReminders() دالة خالصة تقريباً: تأخذ الوقت والمواقيت والسجل وتُرجع ما حان،
 *   والمُرسِل tickNotify() يعرضه: بانر داخل التطبيق إن كان ظاهراً، وإلا تنبيه نظام إن سُمح به.
 *
 * يعتمد على: infra/store.js (S, save, getDay)، core/catalog.js (BY_ID, PRAYERS)، core/dates.js (todayKey, addDays)،
 * app.js (render, counts, isDone, prayerTimesFor, addressName, toast, esc, DUHA_AFTER_SUNRISE_MIN, view, cur)، sync.js (Sync).
 */
const MIN = 60000;

const NOTIFY_LEVELS = {
  quiet: { prayerTime: false, prayerLog: true, fajrEnding: true, iqama: false, adhkar: false, nawafil: false, reflect: false, missed: false },
  balanced: { prayerTime: false, prayerLog: true, fajrEnding: true, iqama: true, adhkar: true, nawafil: false, reflect: true, missed: true },
  close: { prayerTime: true, prayerLog: true, fajrEnding: true, iqama: true, adhkar: true, nawafil: true, reflect: true, missed: true },
  off: { prayerTime: false, prayerLog: false, fajrEnding: false, iqama: false, adhkar: false, nawafil: false, reflect: false, missed: false },
};
const NOTIFY_LEVEL_NAMES = [['quiet', 'هادئ'], ['balanced', 'متوازن'], ['close', 'رفيق قريب'], ['off', 'إيقاف']];
const NOTIFY_LEVEL_DESC = {
  quiet: 'تذكير بتسجيل الصلاة فقط.',
  balanced: 'تسجيل الصلاة، والأذكار، ورسالة لطيفة لو فاتك يوم.',
  close: 'كل التذكيرات: دخول وقت الصلاة، والتسجيل، والأذكار، والضحى والوتر.',
  off: 'لا تذكيرات.',
  custom: 'اختيارك الخاص.',
};
const NOTIFY_TYPES = [
  ['prayerTime', 'دخول وقت الصلاة', 'مع الأذان حسب موقعك'],
  ['prayerLog', 'تسجيل الصلاة', 'بعد الأذان بنحو ٢٥ دقيقة إن لم تسجّلها بعد'],
  ['fajrEnding', 'قبل خروج وقت الفجر', 'قبل الشروق بـ٢٠ دقيقة إن لم تسجّل الفجر'],
  ['iqama', 'قبل الإقامة', 'قبل إقامة الصلاة بـ٥ دقائق، حسب أوقات الإقامة في «المواقيت»'],
  ['adhkar', 'أذكار الصباح والمساء', 'بعد الشروق، وبعد العصر'],
  ['nawafil', 'الضحى والوتر', 'في وقتهما، لو من بنودك المستهدفة — حتى والتطبيق مغلق'],
  ['reflect', 'محاسبة الليل', 'بعد العشاء بساعتين، سؤالان لدقيقة'],
  ['lastThird', 'الثلث الأخير من الليل', 'يصل والتطبيق مغلق (إشعارات الخادم)', 'push'],
  ['seasons', 'المواسم والصيام', 'أول رجب وشعبان ورمضان، وليلة الاثنين والخميس والأيام البيض', 'push'],
  ['missed', 'يوم لم يُسجَّل', 'رسالة واحدة لطيفة صباح اليوم التالي'],
];
// اسم الصلاة في يوم k: يوم الجمعة «الجمعة» بدل «الظهر» لمن تلزمه (prayerName في app.js)
const prayerLabel = (pid, k) => prayerName(pid, k);

/* ---------- نصوص التذكيرات (مطابقة لدالة الخادم supabase/functions/push-reminders — عدّل الاثنين معاً) ---------- */
const PRAYER_ORDINAL = ['الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة'];
const PRAYER_CALLS = ['حيّ على الصلاة', 'حيّ على الفلاح', 'الصلاة نور'];   // تتبدّل بين الأيام
// أزرار تسجيل الصلاة من الإشعار (أندرويد والكمبيوتر؛ آيفون يتجاهلها) — قيمها من PRAYER_OPTS
const LOG_ACTIONS = [{ action: 'jamaa', title: 'صلّيتها في جماعة' }, { action: 'alone', title: 'صلّيتها فرادى' }];
// الجمعة: «هل صلّيت الجمعة؟» بعد الصلاة لا أثناء الخطبة، وأزرارها بقيم PRAYER_OPTS نفسها
const JUMUAH_LOG_ACTIONS = [{ action: 'first', title: 'صلّيتها مع الخطبة' }, { action: 'alone', title: 'صلّيتها ظهراً' }];
const LOG_AFTER_MIN = 25, JUMUAH_LOG_AFTER_MIN = 75;
const FAJR_END_BEFORE_MIN = 20;   // «أدرك الفجر» قبل الشروق — مطابق لدالة الخادم
const IQAMA_BEFORE_MIN = 5;       // «الإقامة بعد ٥ دقائق» — مطابق لدالة الخادم (لا يُرسل إن كانت الإقامة بعد الأذان بأقل من ٧ دقائق)
const numAr = n => Number(n).toLocaleString('ar-EG');
function durationAr(ms) {
  const total = Math.max(1, Math.round(ms / MIN)), h = Math.floor(total / 60), m = total % 60;
  const hours = h === 1 ? 'ساعة' : h === 2 ? 'ساعتان' : h <= 10 ? `${numAr(h)} ساعات` : `${numAr(h)} ساعة`;
  const mins = m === 1 ? 'دقيقة' : m === 2 ? 'دقيقتان' : m <= 10 ? `${numAr(m)} دقائق` : `${numAr(m)} دقيقة`;
  if (!h) return mins;
  return m ? `${hours} و${mins}` : hours;
}
const clockAr = d => new Intl.DateTimeFormat('ar-EG', { hour: 'numeric', minute: '2-digit' }).format(d);
const prayerCall = k => PRAYER_CALLS[Math.floor(Date.UTC(...k.split('-').map((x, i) => i === 1 ? x - 1 : +x)) / 864e5) % PRAYER_CALLS.length];
function prayerTimeBody(pid, day, ya, k) {
  const i = PRAYERS.indexOf(pid), call = prayerCall(k);
  if (i === 0) return `${call}${ya}، أول صلوات يومك.`;
  if (pid === 'dhuhr' && isJumuah(k, day)) return `${call}${ya}. أنصت للخطبة، وأكثر من الصلاة على النبي ﷺ.`;
  const before = PRAYERS.slice(0, i).filter(p => day.v[p]).map(p => `${prayerLabel(p, k)} ✓`).join(' ');
  return `${call}${ya}. ${before ? before + ' — ' : ''}هذه ${PRAYER_ORDINAL[i]} من خمس اليوم.`;
}
function prayerLogBody(pid, now, pt, k) {
  const i = PRAYERS.indexOf(pid);
  if (pid === 'isha') return 'سجّلها بضغطة قبل أن تنام.';
  const end = pid === 'fajr' ? pt.sunrise : pt[PRAYERS[i + 1]];
  return `باقٍ على ${pid === 'fajr' ? 'الشروق' : prayerLabel(PRAYERS[i + 1], k)} ${durationAr(end - now)}. اضغط لتسجّلها.`;
}
function reflectBody(day, ya) {
  const n = PRAYERS.filter(p => day.v[p]).length;
  const lead = n === 5 ? 'صلّيت الخمس اليوم، الحمد لله. ' : n ? `صلّيت ${numAr(n)} من ٥ اليوم. ` : '';
  return `${lead}دقيقة قبل النوم${ya}: ما أكثر ما تحمد الله عليه؟`;
}

/* ---------- إذن التنبيهات (مع فحص الدعم: آيفون بلا إضافة للشاشة الرئيسية لا يدعمها) ---------- */
function notifSupported() {
  return 'Notification' in window && 'serviceWorker' in navigator && window.isSecureContext;
}
function notifPermission() {
  return notifSupported() ? Notification.permission : 'unsupported';
}
function requestNotifPermission() {
  return Notification.requestPermission();
}

/* ---------- مخزن الجهاز: السجل وحالة السؤال ---------- */
const notifyKey = () => 'rafiq.notify.' + (S.session ? S.session.user.id : 'anon');
function notifyStore() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(notifyKey())); } catch (e) { s = null; }
  if (!s || typeof s !== 'object') s = {};
  s.log = s.log && typeof s.log === 'object' ? s.log : {};
  return s;
}
function saveNotifyStore(s) {
  const keep = new Set([todayKey(), addDays(todayKey(), -1)]);   // نحتفظ بسجل يومين فقط
  for (const k of Object.keys(s.log)) if (!keep.has(k)) delete s.log[k];
  try { localStorage.setItem(notifyKey(), JSON.stringify(s)); } catch (e) { /* المساحة ممتلئة */ }
}

/* ---------- المواقيت ---------- */
function notifyTimes(k) {
  const pt = prayerTimesFor(k);
  if (!pt || !pt.sunrise) return null;
  return { ...pt, duha: new Date(pt.sunrise.getTime() + DUHA_AFTER_SUNRISE_MIN * MIN) };
}

// ساعات الهدوء: من الساعة المختارة حتى الفجر (تعبر منتصف الليل)
function inQuietHours(now, pt, quietFrom) {
  if (quietFrom === null || quietFrom === '' || quietFrom === undefined) return false;
  if (now < pt.fajr) return true;
  const from = Number(quietFrom);
  if (from < 12) return false;          // من منتصف الليل (أو بعده) حتى الفجر فقط
  const start = new Date(now); start.setHours(from, 0, 0, 0);
  return now >= start;
}

/* ---------- المخطِّط: ما الذي حان الآن؟ ---------- */
// now: Date · log: سجل اليوم {id: وقت} · pt: مواقيت اليوم · synced: هل وصلت بيانات الحساب
function dueReminders(now, log, pt, synced) {
  const nset = S.settings.notify;
  if (!nset || nset.level === 'off' || !pt) return [];
  const types = nset.types || {};
  const k = todayKey(), day = getDay(k);
  const u = S.session ? S.session.user : null;
  const nm = u ? addressName(u) : '';
  const ya = nm ? ` يا ${nm}` : '';
  const t = ms => new Date(ms);
  const out = [];
  const add = (type, id, at, until, title, body, extra) => {
    if (!types[type] || log[id]) return;
    if (now < at || now > until) return;
    out.push({ id, type, at, title, body, ...extra });
  };

  PRAYERS.forEach((pid, i) => {
    const it = BY_ID[pid];
    if (!counts(it, k, day)) return;               // غير مستهدفة، أو يوم عذر
    const at = pt[pid];
    const next = PRAYERS[i + 1] ? pt[PRAYERS[i + 1]] : t(at.getTime() + 4 * 60 * MIN);
    const end = pid === 'fajr' ? pt.sunrise : next;
    // صلاة واحدة = إشعار واحد: «هل صلّيت؟» يحلّ محل «دخول الوقت» (نفس الوسم)
    const jm = pid === 'dhuhr' && isJumuah(k, day);
    add('prayerTime', `time-${pid}`, at, t(at.getTime() + 20 * MIN),
      `${prayerLabel(pid, k)} · ${clockAr(at)}`, prayerTimeBody(pid, day, ya, k), { card: pid, tag: `prayer-${pid}` });
    if (synced && !day.v[pid]) {
      add('prayerLog', `log-${pid}`, t(at.getTime() + (jm ? JUMUAH_LOG_AFTER_MIN : LOG_AFTER_MIN) * MIN), end,
        `هل صلّيت ${prayerLabel(pid, k)}؟`, prayerLogBody(pid, now, pt, k), { card: pid, action: 'سجّل', tag: `prayer-${pid}`, actions: jm ? JUMUAH_LOG_ACTIONS : LOG_ACTIONS });
    }
    // قبل الإقامة بـ٥ دقائق (لا للجمعة، ولا لما سُجّل)
    const iq = iqamaMin(pid);
    if (synced && !jm && !day.v[pid] && iq - IQAMA_BEFORE_MIN >= 2) {
      const iqAt = t(at.getTime() + iq * MIN);
      add('iqama', `iqama-${pid}`, t(iqAt.getTime() - IQAMA_BEFORE_MIN * MIN), iqAt,
        `إقامة ${prayerLabel(pid, k)} بعد ٥ دقائق`, `الإقامة الساعة ${clockAr(iqAt)}${ya}، أدرك تكبيرة الإحرام.`, { card: pid, tag: `prayer-${pid}` });
    }
  });

  // قبل خروج وقت الفجر: قبل الشروق بـ٢٠ دقيقة إن لم تُسجَّل (ويحلّ محل «هل صلّيت الفجر؟» — نفس الوسم)
  const fajrEndAt = t(pt.sunrise.getTime() - FAJR_END_BEFORE_MIN * MIN);
  if (synced && !day.v.fajr && counts(BY_ID.fajr, k, day) && fajrEndAt > t(pt.fajr.getTime() + (LOG_AFTER_MIN + 5) * MIN)) {
    add('fajrEnding', 'fajr-ending', fajrEndAt, pt.sunrise, 'أدرك الفجر قبل الشروق',
      `باقٍ ${durationAr(pt.sunrise - now)} على الشروق${ya}. صلِّ الفجر، ثم سجّلها بضغطة.`,
      { card: 'fajr', action: 'سجّل', tag: 'prayer-fajr', actions: LOG_ACTIONS });
  }

  if (synced) {
    const due = id => { const it = BY_ID[id]; return it && counts(it, k, day) && !isDone(it, day.v[id]); };
    if (due('morning')) add('adhkar', 'adhkar-morning', t(pt.sunrise.getTime() + 20 * MIN), pt.dhuhr,
      `صباح الخير${ya}`, 'أذكار الصباح في انتظارك، دقائق يسيرة تحفظ يومك بإذن الله.', { card: 'morning', action: 'افتح' });
    if (due('evening')) add('adhkar', 'adhkar-evening', t(pt.asr.getTime() + 30 * MIN), pt.maghrib,
      'أذكار المساء', `قبل المغرب، خذ دقائق لأذكار المساء${ya}.`, { card: 'evening', action: 'افتح' });
    if (due('duha')) add('nawafil', 'duha', t(pt.duha.getTime() + 30 * MIN), t(pt.dhuhr.getTime() - 15 * MIN),
      'صلاة الضحى', 'دخل وقت الضحى، وركعتان تكفيان صدقةً عن مفاصلك كلها.', { card: 'duha', action: 'افتح' });
    const nightAt = t(pt.isha.getTime() + 90 * MIN), nightEnd = t(pt.isha.getTime() + 5 * 60 * MIN);
    if (due('witr')) add('nawafil', 'witr', nightAt, nightEnd,
      'الوتر قبل النوم', `اختم يومك بركعة وتر${ya}، فإن الله وترٌ يحب الوتر.`, { card: 'witr', action: 'افتح' });
    else if (due('qiyam')) add('nawafil', 'qiyam', nightAt, nightEnd,
      'قيام الليل', `ركعتان في جوف الليل${ya}، ولو قليلاً.`, { card: 'qiyam', action: 'افتح' });

    if (!(day.r && day.r.g && day.r.i)) add('reflect', 'reflect', t(pt.isha.getTime() + 120 * MIN), t(pt.isha.getTime() + 5 * 60 * MIN),
      'محاسبة الليل', reflectBody(day, ya), { card: 'reflect', action: 'اكتب' });

    // يوم ما اتسجّلش: رسالة واحدة صباح اليوم التالي
    const y = addDays(k, -1), yd = getDay(y);
    if (y >= S.startDate && !Object.keys(yd.v || {}).length && !excuseInfo(y).on && !yd.travel) {
      const eight = new Date(now); eight.setHours(8, 0, 0, 0);
      const one = new Date(now); one.setHours(13, 0, 0, 0);   // رسالة صباحية فقط
      const at = new Date(Math.max(pt.fajr.getTime() + 60 * MIN, eight.getTime()));
      add('missed', `missed-${y}`, at, one,
        `يوم جديد${ya}`, 'كل يوم بداية جديدة. وإن كنت صليت أمس ولم تسجّل، فيمكنك تسجيله الآن.', { day: y, action: 'سجّل أمس' });
    }
  }

  return out.filter(r => !inQuietHours(now, pt, nset.quietFrom)).sort((a, b) => a.at - b.at);
}

/* ---------- المُرسِل ---------- */
let notifyLastTick = 0;
function tickNotify() {
  if (!S.session || document.body.classList.contains('onboarding')) return;
  const nset = S.settings.notify;
  if (!nset || nset.level === 'off') return;
  const now = new Date(), k = todayKey();
  const pt = notifyTimes(k);
  if (!pt) return;
  const store = notifyStore();
  const log = store.log[k] || (store.log[k] = {});
  // ننتظر أول مزامنة قبل التذكيرات المبنية على التسجيل (على جهاز جديد لم تصل البيانات بعد)
  const synced = Sync.state.at > 0 || ['offline', 'setup', 'error'].includes(Sync.state.status);
  let due = dueReminders(now, log, pt, synced);
  notifyLastTick = now.getTime();
  if (!due.length) return;
  // تذكير واحد في المرة (الأحدث)، والأقدم يُعتبر فائتاً بهدوء — لا سيل من التنبيهات عند الفتح أو العودة
  if (due.length > 1) { due.slice(0, -1).forEach(r => { log[r.id] = 'skip'; }); due = due.slice(-1); }
  // «قبل الإقامة» لا يُحسب من الحد اليومي (مثل الخادم)، حتى لا يحجب تذكيرات آخر اليوم
  let sent = Object.entries(log).filter(([id, v]) => v !== 'skip' && !id.startsWith('iqama-')).length;
  for (const r of due) {
    const capped = r.type !== 'iqama';
    if (capped && sent >= Number(nset.cap || 6)) { log[r.id] = 'skip'; continue; }
    if (deliverReminder(r)) { log[r.id] = Date.now(); if (capped) sent++; }
  }
  saveNotifyStore(store);
}

// يُرجع true إن عُرض التذكير؛ false إن لم يمكن الآن (التطبيق في الخلفية بلا إذن) فينتظر
// البانر فقط والتطبيق ظاهر وفي المقدّمة؛ غير ذلك تنبيه نظام إن سُمح به، وإلا ننتظر عودة المستخدم
function deliverReminder(r) {
  if (document.visibilityState === 'visible' && document.hasFocus()) { showNotice(r); return true; }
  if (notifPermission() !== 'granted') return false;
  systemNotify(r);
  return true;
}
function systemNotify(r) {
  return navigator.serviceWorker.ready.then(reg => reg.showNotification(r.title, {
    body: r.body, tag: r.tag || r.id, renotify: true, dir: 'rtl', lang: 'ar',
    icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', actions: r.actions || [],
    data: { card: r.card || null, day: r.day || todayKey() },
  })).catch(() => { /* لا شيء */ });
}

/* ---------- البانر داخل التطبيق (خارج #main حتى لا يمسحه render) ---------- */
function noticeEl() {
  let el = document.getElementById('notice');
  if (!el) {
    el = document.createElement('div');
    el.id = 'notice';
    el.className = 'notice';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-notice]');
      if (!b) return;
      if (b.dataset.notice === 'go') openFromNotice(el._data || {});
      hideNotice();
    });
  }
  return el;
}
function showNotice(r) {
  const el = noticeEl();
  el._data = { card: r.card || null, day: r.day || null };
  el.innerHTML = `
    <img class="notice-mark" src="icons/rafiq-app-icon.svg" alt="" aria-hidden="true">
    <div class="notice-body"><b>${esc(r.title)}</b><span>${esc(r.body)}</span></div>
    <div class="notice-actions">
      ${r.card || r.day ? `<button class="notice-go" data-notice="go">${esc(r.action || 'افتح')}</button>` : ''}
      <button class="notice-x" data-notice="close" aria-label="إغلاق">×</button>
    </div>`;
  el.classList.add('show');
  clearTimeout(showNotice._t);
  showNotice._t = setTimeout(hideNotice, 15000);
}
function hideNotice() {
  const el = document.getElementById('notice');
  if (el) el.classList.remove('show');
}
// يفتح اليوم المناسب ويقفز لكارت البند؛ ومع زر «صلّيتها…» من الإشعار يسجّل الصلاة أولاً
function openFromNotice(data) {
  if (data.log && PRAYERS.includes(data.card) && PRAYER_OPTS.some(o => o[0] === data.log)) {
    const k = data.day || todayKey();
    if (!getDay(k).v[data.card]) {
      setVal(k, data.card, data.log);
      const jm = data.card === 'dhuhr' && isJumuah(k);
      toast(`سُجّلت ${prayerLabel(data.card, k)} (${jm ? JUMUAH_OPTS[data.log] : PRAYER_OPTS.find(o => o[0] === data.log)[1]}) ✓`);
    }
  }
  view = 'today';
  cur = data.day || todayKey();
  render();
  window.scrollTo(0, 0);
  if (!data.card) return;
  setTimeout(() => {
    const card = document.getElementById('card-' + data.card);
    if (card) { card.scrollIntoView({ behavior: 'smooth', block: 'center' }); card.classList.add('flash'); setTimeout(() => card.classList.remove('flash'), 1200); }
  }, 60);
}

/* ---------- سؤال الإذن في وقته: بعد تسجيل صلاة ---------- */
function maybeAskNotify() {
  if (!S.session || notifPermission() !== 'default') return;
  const nset = S.settings.notify;
  if (nset && nset.level === 'off') return;
  const store = notifyStore();
  if (store.asked && (store.asked.state !== 'later' || Date.now() - store.asked.at < 7 * 24 * 60 * MIN)) return;
  let el = document.getElementById('notify-ask');
  if (!el) {
    el = document.createElement('div');
    el.id = 'notify-ask';
    el.className = 'notify-ask';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'تفعيل التذكيرات');
    document.body.appendChild(el);
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-ask]');
      if (!b) return;
      const st = notifyStore();
      if (b.dataset.ask === 'yes') {
        // الطلب داخل الضغطة نفسها (شرط المتصفحات)
        requestNotifPermission().then(p => {
          st.asked = { state: p, at: Date.now() };
          saveNotifyStore(st);
          toast(p === 'granted' ? 'تم، سنذكّرك بإذن الله.' : 'يمكنك تفعيل التذكيرات لاحقاً من الإعدادات.');
          if (view === 'settings') render();
        }).catch(() => {});
      } else {
        st.asked = { state: 'later', at: Date.now() };
        saveNotifyStore(st);
      }
      el.classList.remove('show');
    });
  }
  el.innerHTML = `
    <b>هل تحب أن نذكّرك بالصلاة القادمة؟</b>
    <p>نذكّرك بلطف بمواقيت الصلاة والأذكار، ويمكنك التحكم في ذلك كله من الإعدادات.</p>
    <div class="notify-ask-actions">
      <button class="primary" data-ask="yes">نعم، ذكّرني</button>
      <button class="btn-ghost" data-ask="later">ليس الآن</button>
    </div>`;
  el.classList.add('show');
}

/* ---------- قسم الإعدادات ---------- */
function notifyLevelOf(types) {
  for (const [lv, preset] of Object.entries(NOTIFY_LEVELS)) {
    if (Object.keys(preset).every(t => !!types[t] === preset[t])) return lv;
  }
  return 'custom';
}

function notifySettingsPanel() {
  const n = S.settings.notify;
  const perm = notifPermission();
  const status = {
    granted: ['on', 'مفعّلة على هذا الجهاز', ''],
    default: ['wait', 'تنبيهات النظام غير مفعّلة بعد', '<button class="link-btn" data-act="notify-enable">تفعيل</button>'],
    denied: ['off', 'مرفوضة من المتصفح — فعّلها من إعدادات الموقع في المتصفح', ''],
    unsupported: ['off', 'هذا المتصفح لا يدعم تنبيهات النظام — على آيفون أضف رفيق للشاشة الرئيسية أولاً. التذكيرات تظهر داخل التطبيق وهو مفتوح.', ''],
  }[perm];
  const levels = NOTIFY_LEVEL_NAMES.map(([v, l]) =>
    `<button type="button" data-act="notify-level" data-val="${v}" aria-pressed="${n.level === v}">${l}</button>`).join('');
  const types = n.level === 'off' ? '' : `<div class="set-group">${NOTIFY_TYPES.filter(t => t[3] !== 'push' || pushReady()).map(([id, name, desc]) => `
      <label class="check-row"><span>${name}<small>${desc}</small></span>
        <span class="switch"><input type="checkbox" data-notify-type="${id}" ${n.types[id] ? 'checked' : ''} aria-label="${name}"><i></i></span></label>`).join('')}
    </div>
    <div class="set-group">
      <label class="field-row"><span>ساعات الهدوء<small>لا تذكيرات من هذا الوقت حتى الفجر</small></span>
        <select class="text-input select-sm" data-notify="quietFrom">
          ${[['21', '9 مساءً'], ['22', '10 مساءً'], ['23', '11 مساءً'], ['0', '12 منتصف الليل'], ['', 'بدون']].map(([v, l]) =>
            `<option value="${v}" ${String(n.quietFrom ?? '') === v ? 'selected' : ''}>${l}</option>`).join('')}
        </select></label>
      <label class="field-row"><span>الحد الأقصى يومياً</span>
        <select class="text-input select-sm" data-notify="cap">
          ${[3, 6, 10].map(v => `<option value="${v}" ${Number(n.cap) === v ? 'selected' : ''}>${v} تذكيرات</option>`).join('')}
        </select></label>
    </div>
    <div class="btns"><button class="btn" data-act="notify-test">جرّب تنبيه</button></div>`;
  return `
  <div class="panel"><h3>التنبيهات</h3>
    <div class="notify-status ${status[0]}"><span class="dot" aria-hidden="true"></span><span>${status[1]}</span>${status[2]}</div>
    <div class="seg wide notify-levels" role="group" aria-label="مستوى التذكيرات">${levels}</div>
    <p class="note notify-desc">${NOTIFY_LEVEL_DESC[n.level] || NOTIFY_LEVEL_DESC.custom}</p>
    ${types}
    <p class="note" style="margin-top:10px">${pushReady() ? 'تصلك التذكيرات حتى والتطبيق مغلق، بعد تفعيل التنبيهات على هذا الجهاز.' : 'تصلك التذكيرات والتطبيق مفتوح.'}</p>
  </div>`;
}

function setNotifyLevel(level) {
  if (!NOTIFY_LEVELS[level]) return;
  S.settings.notify = { ...S.settings.notify, level, types: { ...NOTIFY_LEVELS[level] } };
  save();
  setTimeout(pushSync, 300);
}

function enableNotifyFromSettings() {
  if (notifPermission() !== 'default') return;
  requestNotifPermission().then(p => {
    const st = notifyStore();
    st.asked = { state: p, at: Date.now() };
    saveNotifyStore(st);
    toast(p === 'granted' ? 'تمام، التنبيهات مفعّلة على هذا الجهاز.' : 'لم تُفعَّل التنبيهات.');
    render();
  }).catch(() => {});
}

function testNotify() {
  const u = S.session ? S.session.user : null, nm = u ? addressName(u) : '';
  const r = { id: 'test', title: 'التنبيهات تعمل ✓',
    body: `ستصلك تذكيرات الصلاة في وقتها${nm ? ' يا ' + nm : ''}${pushReady() && notifPermission() === 'granted' ? '، حتى والتطبيق مغلق' : ''}.` };
  showNotice(r);
  // ومعه تنبيه نظام حقيقي إن كان الإذن مفعّلاً، لتتأكد أنه يصل على جهازك
  if (notifPermission() === 'granted') systemNotify(r);
}

document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.notifyType) {
    const types = { ...S.settings.notify.types, [el.dataset.notifyType]: el.checked };
    S.settings.notify = { ...S.settings.notify, types, level: notifyLevelOf(types) };
    save();
    render();
    setTimeout(pushSync, 300);
    return;
  }
  if (el.dataset.notify === 'quietFrom') {
    S.settings.notify = { ...S.settings.notify, quietFrom: el.value === '' ? null : Number(el.value) };
    save();
    setTimeout(pushSync, 300);
    return;
  }
  if (el.dataset.notify === 'cap') {
    S.settings.notify = { ...S.settings.notify, cap: Number(el.value) || 6 };
    save();
  }
});

/* ---------- التشغيل ---------- */
// فتح التطبيق من تنبيه النظام
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', e => {
    if (e.data && e.data.type === 'rafiq-notice' && S.session) openFromNotice(e.data.data || {});
  });
}
setInterval(tickNotify, 30000);
// التطبيق كان مغلقاً: عامل الخدمة يفتحه برابط فيه بيانات الإشعار (?n=…)، فننتظر الدخول ثم نفتح البند
(function noticeFromUrl() {
  let data = null;
  try { const q = new URLSearchParams(location.search).get('n'); data = q ? JSON.parse(q) : null; } catch (e) { data = null; }
  if (!data) return;
  history.replaceState(null, '', location.pathname + (window.RAFIQ_DEMO ? '?demo=1' : '') + location.hash);
  let tries = 0;
  const go = () => {
    if (S.session && !document.body.classList.contains('onboarding')) { openFromNotice(data); return; }
    if (++tries < 40) setTimeout(go, 250);
  };
  setTimeout(go, 300);
})();

/* ---------- إشعارات الخادم (Web Push): تصل والتطبيق مغلق ----------
 * مفعّلة: المفتاح العام أدناه، والخادم (دالة push-reminders + جدولة كل ٥ دقائق) معدّ — supabase/push-setup.md.
 * حين تُفعَّل: كل جهاز أذن بالتنبيهات يُشترك، ويُرسَل للخادم ما يلزم لحساب المواعيد فقط
 * (الموقع، طريقة الحساب، المنطقة الزمنية، أنواع التذكيرات، ساعة الهدوء، الاسم الأول للتحية). */
const PUSH_PUBLIC_KEY = 'BHcI0jS9uvt0YHrpL6mAPRMX9NS7XVvSL3rrQM3Cy21F6BftektNYB0yHCQLccGIgHQ91GXWxa1cvVnyJ9wkz3E';
const PUSH_KEY = 'rafiq.push';
const pushReady = () => !!PUSH_PUBLIC_KEY && 'PushManager' in window && 'serviceWorker' in navigator;
function b64ToBytes(b) {
  const s = atob((b + '='.repeat((4 - b.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, c => c.charCodeAt(0));
}
async function pushSync() {
  if (!pushReady() || !S.session || notifPermission() !== 'granted' || !Auth.client) return;
  try {
    const nset = S.settings.notify || {}, reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (nset.level === 'off') {
      if (sub) { await Auth.client.from('push_subscriptions').delete().eq('endpoint', sub.endpoint); await sub.unsubscribe(); }
      localStorage.removeItem(PUSH_KEY);
      return;
    }
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(PUSH_PUBLIC_KEY) });
    const j = sub.toJSON(), loc = userLocation(), u = S.session.user;
    const row = {
      endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth,
      tz: (Intl.DateTimeFormat().resolvedOptions().timeZone) || 'Africa/Cairo', lat: loc.lat, lng: loc.lng,
      method: prayerMethod(), asr_school: asrHanafi() ? 'hanafi' : 'std',
      types: { ...(nset.types || {}), cap: Number(nset.cap || 6), iqamaMin: { ...IQAMA_DEFAULT, ...(S.settings.iqama || {}) } },   // الحد اليومي ودقائق الإقامة يطبّقها الخادم أيضاً
      quiet_from: nset.quietFrom ?? null, name: (u.firstName || addressName(u) || '').slice(0, 30) || null,
    };
    const h = JSON.stringify(row);
    if (localStorage.getItem(PUSH_KEY) === h) return;
    const { error } = await Auth.client.from('push_subscriptions').upsert(row, { onConflict: 'endpoint' });
    if (!error) localStorage.setItem(PUSH_KEY, h);
  } catch (e) { /* نعيد المحاولة في الدورة القادمة */ }
}
// مزامنة الاشتراك عند الفتح، وكل ١٠ دقائق (تغيّر الموقع أو الإعدادات)
setTimeout(pushSync, 6000);
setInterval(pushSync, 10 * 60000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(tickNotify, 1500); });
window.addEventListener('focus', () => setTimeout(tickNotify, 800));
setTimeout(tickNotify, 4000);
