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
 * المواعيد والنصوص وساعات الهدوء من core/reminders.js (Reminders) — مشتركة مع دالة الخادم.
 * تحذير الطقس سطرٌ في آخر تنبيهات الفجر والصباح والظهر (infra/weather.js يجلبه في الخلفية).
 * يعتمد على: infra/store.js (S, save, getDay)، core/catalog.js (BY_ID, PRAYERS)، core/dates.js (todayKey, addDays)،
 * app.js (render, counts, isDone, prayerTimesFor, addressName, toast, esc, view, cur)، times.js (iqamaMin, iqamaAt)، sync.js (Sync).
 */
const { MIN, AT: RAT, text: RT, LOG_ACTIONS, JUMUAH_LOG_ACTIONS } = Reminders;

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
  ['weather', 'تحذيرات الطقس', 'سطر في تنبيه الفجر والصباح والظهر لو متوقع مطر غزير أو رياح أو حر أو برد شديد'],
];
// اسم الصلاة في يوم k: يوم الجمعة «الجمعة» بدل «الظهر» لمن تلزمه (prayerName في app.js)
const prayerLabel = (pid, k) => prayerName(pid, k);

const clockAr = d => (timeFmt('ar-EG', false, placeTZ()) || { format: () => '' }).format(d);   // بأرقام عربية وساعة المدينة كالشاشة (app/prayertimes.js)
function prayerTimeBody(pid, day, ya, k) {
  const i = PRAYERS.indexOf(pid);
  const done = PRAYERS.slice(0, i).filter(p => day.v[p]).map(p => prayerLabel(p, k));
  const body = RT.prayerTimeBody(i, Reminders.callFor(k), ya, done, pid === 'dhuhr' && isJumuah(k, day));
  return pid === 'maghrib' && isRamadan(k) && !day.travel && !excuseInfo(k).on ? `${body}\n${RT.iftarLine}` : body;
}
function prayerLogBody(pid, now, pt, k) {
  const i = PRAYERS.indexOf(pid);
  if (pid === 'isha') return RT.logBody(null);
  const end = pid === 'fajr' ? pt.sunrise : pt[PRAYERS[i + 1]];
  return RT.logBody(pid === 'fajr' ? 'الشروق' : prayerLabel(PRAYERS[i + 1], k), end - now);
}

/* ---------- إذن التنبيهات (مع فحص الدعم: آيفون بلا إضافة للشاشة الرئيسية لا يدعمها) ---------- */
function notifSupported() {
  return 'Notification' in window && 'serviceWorker' in navigator && window.isSecureContext;
}
function notifPermission() {
  return notifSupported() ? Notification.permission : 'unsupported';
}
// لماذا لن يصل التذكير كما اختاره (أو '')
function notifMutedText() {
  if (S.settings.notify.level === 'off') return 'التذكيرات متوقفة من الإعدادات ← التنبيهات.';
  return notifPermission() === 'denied' ? 'التنبيهات مرفوضة من المتصفح، فيظهر التذكير والتطبيق مفتوح فقط.' : '';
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
  return { ...pt, duha: new Date(pt.sunrise.getTime() + RAT.duhaAfterSunrise * MIN) };
}

/* ---------- المخطِّط: ما الذي حان الآن؟ ---------- */
// now: Date · log: سجل اليوم {id: وقت} · pt: مواقيت اليوم · synced: هل وصلت بيانات الحساب
// wx: طقس محفوظ (Weather.cached) أو لا شيء — يضيف سطر التحذير إن وُجد ظرف صعب
function dueReminders(now, log, pt, synced, wx) {
  const nset = S.settings.notify;
  if (!nset || nset.level === 'off' || !pt) return [];
  const types = nset.types || {};
  const k = todayKey(), day = getDay(k);
  const u = S.session ? S.session.user : null;
  const nm = u ? addressName(u) : '';
  const ya = nm ? ` يا ${nm}` : '';
  const t = ms => new Date(ms);
  const out = [];
  // خطوة الأسبوع: تذكير بندها يصل ولو كان نوعه مطفأ، ومعه سطرها (step.js)
  const step = synced && typeof stepReminder === 'function' ? stepReminder() : null;
  const add = (type, id, at, until, title, body, extra) => {
    const mine = !!step && step.id === id;
    if ((!types[type] && !mine) || log[id]) return;
    if (now < at || now > until) return;
    out.push({ id, type, at, title, body: mine ? `${body}\n${step.line}` : body, ...extra });
  };

  const after = (d, m) => t(d.getTime() + m * MIN);
  PRAYERS.forEach((pid, i) => {
    const it = BY_ID[pid];
    if (!counts(it, k, day)) return;               // غير مستهدفة، أو يوم عذر
    const at = pt[pid];
    const next = PRAYERS[i + 1] ? pt[PRAYERS[i + 1]] : after(at, 4 * 60);
    const end = pid === 'fajr' ? pt.sunrise : next;
    const label = prayerLabel(pid, k);
    // صلاة واحدة = إشعار واحد: «هل صلّيت؟» و«قبل الإقامة» يحلّان محل «دخول الوقت» (نفس الوسم)
    const jm = pid === 'dhuhr' && isJumuah(k, day);
    add('prayerTime', `time-${pid}`, at, after(at, 20),
      RT.prayerTimeTitle(label, clockAr(at)), prayerTimeBody(pid, day, ya, k), { card: pid, tag: `prayer-${pid}` });
    if (synced && !day.v[pid]) {
      add('prayerLog', `log-${pid}`, after(at, jm ? RAT.jumuahLogAfter : RAT.logAfter), end,
        RT.logTitle(label), prayerLogBody(pid, now, pt, k), { card: pid, action: 'سجّل', tag: `prayer-${pid}`, actions: jm ? JUMUAH_LOG_ACTIONS : LOG_ACTIONS });
    }
    // قبل الإقامة (لا للجمعة، ولا لما سُجّل)
    const iqAt = iqamaAt(pt, pid, k), remindAt = iqAt && Reminders.iqamaReminderAt(at, iqamaMin(pid));
    if (synced && remindAt && !day.v[pid]) {
      add('iqama', `iqama-${pid}`, remindAt, iqAt, RT.iqamaTitle(label), RT.iqamaBody(clockAr(iqAt), ya), { card: pid, tag: `prayer-${pid}` });
    }
  });

  // السحور: لمن اختاره، في رمضان، لا في العذر ولا السفر (اليوم أو أمس: علامة اليوم لا تكون وُضعت بعد)
  if (S.settings.suhoor && synced && isRamadan(k) && !excuseInfo(k).on && !day.travel && !getDay(addDays(k, -1)).travel) {
    const at = after(pt.fajr, -RAT.suhoorBefore);
    if (!log.suhoor && now >= at && now < pt.fajr) out.push({ id: 'suhoor', type: 'suhoor', at, title: RT.suhoorTitle, body: RT.suhoorBody(clockAr(pt.fajr)), card: 'ramadan' });
  }

  // قبل خروج وقت الفجر (ويحلّ محل «هل صلّيت الفجر؟» — نفس الوسم)
  const fajrEndAt = after(pt.sunrise, -RAT.fajrEndBefore);
  if (synced && !day.v.fajr && counts(BY_ID.fajr, k, day) && fajrEndAt > after(pt.fajr, RAT.logAfter + 5)) {
    add('fajrEnding', 'fajr-ending', fajrEndAt, pt.sunrise, RT.fajrEndingTitle, RT.fajrEndingBody(pt.sunrise - now, ya),
      { card: 'fajr', action: 'سجّل', tag: 'prayer-fajr', actions: LOG_ACTIONS });
  }

  if (synced) {
    const due = id => { const it = BY_ID[id]; return it && counts(it, k, day) && !isDone(it, day.v[id]); };
    if (due('morning')) add('adhkar', 'adhkar-morning', after(pt.sunrise, RAT.morningAfterSunrise), pt.dhuhr,
      RT.morningTitle(ya), RT.morningBody, { card: 'morning', action: 'افتح' });
    if (due('evening')) add('adhkar', 'adhkar-evening', after(pt.asr, RAT.eveningAfterAsr), pt.maghrib,
      RT.eveningTitle, RT.eveningBody(ya), { card: 'evening', action: 'افتح' });
    if (due('duha')) add('nawafil', 'duha', after(pt.duha, RAT.duhaNotifyAfter), after(pt.dhuhr, -RAT.duhaBeforeDhuhr),
      RT.duhaTitle, RT.duhaBody, { card: 'duha', action: 'افتح' });
    const nightAt = after(pt.isha, RAT.nightAfterIsha), nightEnd = after(pt.isha, 5 * 60);
    if (due('witr') && !(step && step.id === 'qiyam')) add('nawafil', 'witr', nightAt, nightEnd, RT.witrTitle, RT.witrBody(ya), { card: 'witr', action: 'افتح' });
    else if (due('qiyam')) add('nawafil', 'qiyam', nightAt, nightEnd, RT.qiyamTitle, RT.qiyamBody(ya), { card: 'qiyam', action: 'افتح' });

    if (!(day.r && day.r.g && day.r.i)) add('reflect', 'reflect', after(pt.isha, RAT.reflectAfterIsha), nightEnd,
      RT.reflectTitle, RT.reflectBody(PRAYERS.filter(p => day.v[p]).length, ya), { card: 'reflect', action: 'اكتب' });

    if (step && step.id === Step.OWN && !log[Step.OWN]) {
      const at = after(pt[step.slot], RAT.stepAfterPrayer);
      if (now >= at && now <= after(at, 180)) out.push({ ...step.own, type: 'step', at });
    }

    // عاداتي: تذكير واحد بعد الصلاة المختارة، لما لم يُسجَّل (يختاره المستخدم في العادة نفسها)
    if (typeof hbNotices === 'function') for (const { slot, ...n } of hbNotices(k)) {
      const at = after(pt[slot], RAT.habitAfterPrayer);
      if (!log[n.id] && now >= at && now <= after(at, 180)) out.push({ ...n, type: 'habits', at });
    }

    // يوم ما اتسجّلش: رسالة واحدة صباح اليوم التالي
    const y = addDays(k, -1), yd = getDay(y);
    if (y >= S.startDate && !Object.keys(yd.v || {}).length && !excuseInfo(y).on && !yd.travel) {
      const eight = new Date(now); eight.setHours(8, 0, 0, 0);
      const one = new Date(now); one.setHours(13, 0, 0, 0);   // رسالة صباحية فقط
      const at = new Date(Math.max(after(pt.fajr, 60).getTime(), eight.getTime()));
      add('missed', `missed-${y}`, at, one, RT.missedTitle(ya), RT.missedBody, { day: y, action: 'سجّل أمس' });
    }
  }

  const al = wx && types.weather ? Reminders.weatherAlert(wx, now) : null;
  const line = al ? RT.weatherLine(al, clockAr(al.at)) : '';
  if (line) out.forEach(r => { if (Reminders.weatherCarrier(r)) r.body += `\n${line}`; });

  return out.filter(r => r.id === 'suhoor' || !Reminders.isQuiet(now, pt.fajr, now.getHours(), nset.quietFrom)).sort((a, b) => a.at - b.at);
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
  // الطقس: نطلبه في الخلفية من قبل الفجر بنصف ساعة حتى العصر، ونستعمل المحفوظ فوراً (لا ننتظر الشبكة)
  let wx = null;
  if (nset.types && nset.types.weather) {
    const loc = userLocation();
    if (now >= new Date(pt.fajr.getTime() - 30 * MIN) && now <= pt.asr) Weather.refresh(loc);
    wx = Weather.cached(loc);
  }
  let due = dueReminders(now, log, pt, synced, wx);
  notifyLastTick = now.getTime();
  if (!due.length) return;
  // تذكير واحد في المرة (الأحدث)، والأقدم يُعتبر فائتاً بهدوء — لا سيل من التنبيهات عند الفتح أو العودة
  if (due.length > 1) { due.slice(0, -1).forEach(r => { log[r.id] = 'skip'; }); due = due.slice(-1); }
  // «قبل الإقامة» لا يُحسب من الحد اليومي (مثل الخادم)، حتى لا يحجب تذكيرات آخر اليوم
  let sent = Object.entries(log).filter(([id, v]) => v !== 'skip' && !id.startsWith('iqama-')).length;
  for (const r of due) {
    const capped = r.type !== 'iqama';
    if (capped && sent >= Number(nset.cap || Reminders.DEFAULT_CAP)) { log[r.id] = 'skip'; continue; }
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
  return navigator.serviceWorker.ready.then(reg => reg.showNotification(Digits.apply(r.title, digitsStyle()), {
    body: Digits.apply(r.body, digitsStyle()), tag: r.tag || r.id, renotify: true, dir: 'rtl', lang: 'ar',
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
  if (String(data.card).startsWith('khatma:')) { kgOpenFromNotice(data.card.slice(7)); return; }
  if (data.card === 'zakat' || data.card === 'ramadan') { view = 'tools'; openTool(data.card); return; }
  if (String(data.card).startsWith('habit:')) hbFromNotice(data);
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
  if (data.card) foldReveal(data.card);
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
  // تحذيرات الطقس إضافة على التنبيهات لا نوع منها: تبقى كما اختارها عند تغيير المستوى
  S.settings.notify = { ...S.settings.notify, level, types: { ...NOTIFY_LEVELS[level], weather: S.settings.notify.types.weather !== false } };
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
// ما يحتاجه الخادم مع الاشتراك: الأنواع، والحد اليومي، ودقائق الإقامة، وموعد الزكاة، ورمضان
function pushTypes(nset) {
  return { ...(nset.types || {}), cap: Number(nset.cap || Reminders.DEFAULT_CAP), iqamaMin: { ...Reminders.IQAMA_DEFAULT, ...(S.settings.iqama || {}) },
    ...(typeof zakatDueKey === 'function' && zakatDueKey() ? { zakatDue: zakatDueKey() } : {}),   // موعد الزكاة القادم (zakat-plus.js)
    ...(S.settings.ramadanAuto ? { ramadan: { suhoor: !!S.settings.suhoor, hilal: S.settings.hilal || null } } : {}),   // تذكير السحور وضبط أول الشهر (ramadan.js)
    ...(digitsStyle() === 'ar' ? { digits: 'ar' } : {}),   // شكل الأرقام في نص الإشعار (core/digits.js)
    ...(placeTZ() ? { placeTz: placeTZ() } : {}) };   // ساعة المدينة لأوقات نص التنبيه، كالشاشة (app/prayertimes.js)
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
      types: pushTypes(nset),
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
