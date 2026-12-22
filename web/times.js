'use strict';
/*
 * رفيق — مواقيت الصلاة
 * - الصلاة القادمة مع عدّ تنازلي حي، ومواقيت اليوم (مع الشروق وبداية الضحى)،
 *   وأوقات الليل (منتصف الليل وبداية الثلث الأخير) لمن يقوم الليل.
 * - التنقل بين الأيام، وجدول الشهر كاملاً.
 * - الإقامة: عمود بجوار الأذان (دقائق يضبطها المستخدم لكل صلاة في S.settings.iqama)،
 *   وبين الأذان والإقامة يعدّ الكارت تنازلياً للإقامة. لا إقامة للجمعة.
 * - المواقيت من prayerTimesFor في app.js (Aladhan، وإلا حساب محلي)، والموقع وطريقة الحساب من الإعدادات (لا تظهر في هذه الصفحة).
 * يعتمد على: app.js (prayerTimesFor, prayerTimeline, userLocation, prayerMethod, PRAYER_METHODS,
 * prayerSettingsPanel, timesInfo, FMT_TIME, hijriText, FMT_DAY, fmt, todayKey, addDays, dateOf, keyOf,
 * render, esc, view)، core/reminders.js (Reminders) و tools.js (TOOLS_BY_ID, toolState).
 */
const TIMES_ROWS = [
  ['fajr', 'الفجر'], ['sunrise', 'الشروق'], ['duha', 'الضحى'], ['dhuhr', 'الظهر'],
  ['asr', 'العصر'], ['maghrib', 'المغرب'], ['isha', 'العشاء'],
];
const FARD = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const FARD_NAME = { fajr: 'الفجر', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء' };
const timesState = { day: null, month: false, timer: 0, iqSheet: null };

// دقائق الإقامة ووقتها لفريضة في يوم k (null للجمعة) — تستعملهما المواقيت والتذكيرات (notify.js)
const iqamaMin = pid => Reminders.iqamaMin(S.settings.iqama, pid);
function iqamaAt(t, pid, k) {
  if (!FARD.includes(pid) || !t[pid]) return null;
  if (pid === 'dhuhr' && isJumuah(k, getDay(k))) return null;
  return new Date(t[pid].getTime() + iqamaMin(pid) * 60000);
}
// بين الأذان والإقامة الآن؟
function iqamaPending(now) {
  const k = todayKey(), t = prayerTimesFor(k);
  if (!t) return null;
  for (const pid of FARD) {
    const iq = iqamaAt(t, pid, k);
    if (iq && t[pid] <= now && now < iq) return { pid, adhan: t[pid], at: iq };
  }
  return null;
}

// مواقيت يوم كاملة مع الضحى وأوقات الليل (حتى فجر اليوم التالي)
function dayTimes(k) {
  const pt = prayerTimesFor(k);
  if (!pt) return null;
  const next = prayerTimesFor(addDays(k, 1));
  const t = { ...pt, duha: new Date(pt.sunrise.getTime() + Reminders.AT.duhaAfterSunrise * 60000) };
  if (next && next.fajr) {
    const night = next.fajr - pt.maghrib;
    t.midnight = new Date(pt.maghrib.getTime() + night / 2);
    t.lastThird = new Date(pt.maghrib.getTime() + night * 2 / 3);
  }
  return t;
}

// الفريضة القادمة (ولو بعد العشاء ففجر الغد)
function nextFard(now) {
  const k = todayKey(), t = prayerTimesFor(k);
  if (t) for (const pid of FARD) if (t[pid] > now) return { pid, at: t[pid], tomorrow: false };
  const nt = prayerTimesFor(addDays(k, 1));
  return nt ? { pid: 'fajr', at: nt.fajr, tomorrow: true } : null;
}

const pad2 = n => String(n).padStart(2, '0');
function countdownText(ms) {
  const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60;
  return h ? `${h}:${pad2(m)}:${pad2(sec)}` : `${m}:${pad2(sec)}`;
}
const tm = d => (d ? prayerClock(d) : '—');
// للجدول: بلا ص/م في نظام ١٢ ساعة، و 17:40 في نظام ٢٤ ساعة
const tmShort = d => (!d ? '—' : clock24() ? prayerClock(d) : (timeFmt('en-US', false, placeTZ()) || { format: () => '—' }).format(d).replace(/\s?[AP]M$/i, ''));

/* ---------- الشاشة ---------- */
function renderTimes() {
  const t0 = todayKey();
  const k = timesState.day || t0;
  const isToday = k === t0;
  const t = dayTimes(k);
  const loc = userLocation();
  const method = (PRAYER_METHODS.find(m => m[0] === prayerMethod()) || [, ''])[1];
  const top = `<div class="topbar">
    <button class="circle-btn" data-tool-back aria-label="رجوع لأدوات الرحلة">›</button><span></span><span style="width:44px"></span></div>
  <h1 class="large-title">مواقيت الصلاة</h1>
  <p class="subtitle">${esc(loc.label)} · ${esc(method)}</p>`;
  if (!t) return top + '<p class="m-msg">تعذّر حساب المواقيت الآن.</p>';

  // الصلاة القادمة (لليوم فقط)
  let hero = '';
  if (isToday) {
    const iq = iqamaPending(new Date());
    const nx = iq ? null : nextFard(new Date());
    if (iq) {
      hero = `<div class="pt-hero">
        <small>أُذّن ل${FARD_NAME[iq.pid]} ${tm(iq.adhan)}</small>
        <b>الإقامة</b>
        <span class="pt-at">${tm(iq.at)}</span>
        <span class="pt-cd">بعد <span id="ptCountdown" data-at="${iq.at.getTime()}">${countdownText(iq.at - new Date())}</span></span>
      </div>`;
    } else if (nx) {
      const nk = nx.tomorrow ? addDays(k, 1) : k;
      const nIq = iqamaAt(nx.tomorrow ? (prayerTimesFor(nk) || {}) : t, nx.pid, nk);
      hero = `<div class="pt-hero">
        <small>${nx.tomorrow ? 'الصلاة القادمة — غداً' : 'الصلاة القادمة'}</small>
        <b>${nx.pid === 'dhuhr' ? prayerName('dhuhr', nk) : FARD_NAME[nx.pid]}</b>
        <span class="pt-at">الأذان ${tm(nx.at)}</span>
        <span class="pt-cd">بعد <span id="ptCountdown" data-at="${nx.at.getTime()}">${countdownText(nx.at - new Date())}</span></span>
        ${nIq ? `<span class="pt-iqline">الإقامة ${tm(nIq)}</span>` : ''}
      </div>`;
    }
  }

  // حالة كل وقت اليوم: منقضٍ / الحالي
  const tl = isToday ? prayerTimeline(k) : null;
  const iqCell = id => {
    const iq = iqamaAt(t, id, k);
    return `<span class="pt-iq">${iq ? `${tm(iq)}<small>بعد ${iqamaMin(id)} د</small>` : ''}</span>`;
  };
  const now = new Date();
  const rows = TIMES_ROWS.map(([id, name]) => {
    const at = t[id];
    const fard = FARD.includes(id);
    const past = isToday && at && at <= now;
    const current = isToday && tl && tl.current === id;
    return `<div class="pt-row${fard ? '' : ' minor'}${past ? ' past' : ''}${current ? ' now' : ''}">
      <span class="pt-name">${id === 'dhuhr' ? prayerName(id, k) : name}${id === 'duha' ? '<small>بدايته</small>' : ''}</span>
      ${current ? '<em class="pt-badge">الآن</em>' : ''}
      <span class="pt-cols"><span class="pt-time">${tm(at)}</span>${iqCell(id)}</span></div>`;
  }).join('');
  const night = t.midnight ? `
    <h2 class="dk-sec">أوقات الليل</h2>
    <div class="pt-list">
      <div class="pt-row minor"><span class="pt-name">منتصف الليل<small>نهاية وقت العشاء المختار</small></span><span class="pt-time">${tm(t.midnight)}</span></div>
      <div class="pt-row minor"><span class="pt-name">الثلث الأخير<small>أفضل وقت لقيام الليل</small></span><span class="pt-time">${tm(t.lastThird)}</span></div>
    </div>` : '';

  const dayNav = `<div class="week-nav pt-daynav">
    <button class="circle-btn" data-times-day="-1" aria-label="اليوم السابق">›</button>
    <div class="label">${isToday ? 'اليوم' : esc(fmt(FMT_DAY, k))}<small>${esc(hijriText(k))}</small></div>
    <button class="circle-btn" data-times-day="1" aria-label="اليوم التالي">‹</button>
  </div>
  ${isToday ? '' : '<div class="pt-today"><button class="link-btn" data-times-today>العودة لليوم</button></div>'}`;

  const month = timesState.month ? monthTableHTML(k) : '';
  return `${top}
  ${hero}
  ${dayNav}
  <div class="pt-head" aria-hidden="true"><span>الصلاة</span><span class="pt-cols"><i>الأذان</i><i>الإقامة</i></span></div>
  <div class="pt-list">${rows}</div>
  <button class="btn-soft-row" data-times-iqama>ضبط وقت الإقامة</button>
  ${night}
  <button class="btn-soft-row" data-times-month aria-expanded="${timesState.month}">${timesState.month ? 'إخفاء جدول الشهر' : 'جدول الشهر كاملاً'}</button>
  ${month}
  ${iqamaSheetHTML()}`;   // الموقع وطريقة الحساب في تبويب الإعدادات
}

/* ---------- ضبط وقت الإقامة ---------- */
function iqamaSheetHTML() {
  const d = timesState.iqSheet;
  if (!d) return '';
  const row = pid => `<div class="iq-row"><b>${FARD_NAME[pid]}</b>
    <span class="stepper"><output aria-live="polite">${d[pid]}<small>دقيقة</small></output>
      <span class="pill">
        <button data-iq-step="${pid}" data-delta="1" aria-label="زيادة دقائق إقامة ${FARD_NAME[pid]}" ${d[pid] >= Reminders.IQAMA_MAX ? 'disabled' : ''}>+</button>
        <button data-iq-step="${pid}" data-delta="-1" aria-label="إنقاص دقائق إقامة ${FARD_NAME[pid]}" ${d[pid] <= 0 ? 'disabled' : ''}>−</button>
      </span></span></div>`;
  return `<div class="ts-dim" data-iq-close></div>
  <div class="ts-sheet iq-sheet" role="dialog" aria-modal="true" aria-labelledby="iqT">
    <h3 id="iqT">وقت الإقامة</h3>
    <p>كم دقيقة بعد الأذان تُقام الصلاة في مسجدك؟</p>
    ${FARD.map(row).join('')}
    <p class="iq-note">يوم الجمعة يظهر الظهر «الجمعة» بلا وقت إقامة. وتنبيه «قبل الإقامة» من الإعدادات ← التنبيهات.</p>
    <button class="primary" data-iq-save>حفظ</button>
    <button class="btn-ghost" data-iq-reset>الأوقات الافتراضية</button>
  </div>`;
}

function monthTableHTML(k) {
  const d = dateOf(k), first = keyOf(new Date(d.getFullYear(), d.getMonth(), 1));
  const last = keyOf(new Date(d.getFullYear(), d.getMonth() + 1, 0)), t0 = todayKey();
  const FMT_M = makeFmt('ar-EG-u-nu-latn', { month: 'long', year: 'numeric' });
  let rows = '';
  for (let day = first; day <= last; day = addDays(day, 1)) {
    const pt = prayerTimesFor(day);
    const dd = dateOf(day);
    rows += `<tr class="${day === t0 ? 'today' : ''}${day === k ? ' sel' : ''}">
      <th scope="row">${dd.getDate()}<small>${['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'][dd.getDay()]}</small></th>
      ${pt ? ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'].map(f => `<td>${tmShort(pt[f])}</td>`).join('') : '<td colspan="6">—</td>'}
    </tr>`;
  }
  return `<div class="pt-month">
    <h2 class="dk-sec">${esc(FMT_M ? FMT_M.format(d) : k.slice(0, 7))}</h2>
    <div class="pt-table-wrap"><table class="pt-table">
      <thead><tr><th scope="col">اليوم</th><th scope="col">الفجر</th><th scope="col">الشروق</th><th scope="col">الظهر</th><th scope="col">العصر</th><th scope="col">المغرب</th><th scope="col">العشاء</th></tr></thead>
      <tbody>${rows}</tbody></table></div>
  </div>`;
}

/* ---------- العدّ التنازلي الحي ---------- */
function startTimesTicker() {
  if (timesState.timer) return;
  timesState.timer = setInterval(() => {
    const el = document.getElementById('ptCountdown');
    if (!el) return;
    const left = Number(el.dataset.at) - Date.now();
    if (left <= 0) { render(); return; }   // دخل الوقت: نعيد الرسم لتنتقل للصلاة التالية
    el.textContent = countdownText(left);
  }, 1000);
}
function stopTimesTicker() {
  clearInterval(timesState.timer);
  timesState.timer = 0;
}

onToolClick('times', e => {
  const t = e.target;
  const nav = t.closest('[data-times-day]');
  if (nav) { timesState.day = addDays(timesState.day || todayKey(), Number(nav.dataset.timesDay)); render(); return; }
  if (t.closest('[data-times-today]')) { timesState.day = null; render(); return; }
  if (t.closest('[data-times-month]')) { timesState.month = !timesState.month; render(); return; }
  if (t.closest('[data-times-iqama]')) { timesState.iqSheet = Object.fromEntries(FARD.map(p => [p, iqamaMin(p)])); render(); return; }
  const st = t.closest('[data-iq-step]');
  if (st && timesState.iqSheet) {
    const p = st.dataset.iqStep, d = timesState.iqSheet;
    d[p] = Math.max(0, Math.min(Reminders.IQAMA_MAX, d[p] + Number(st.dataset.delta)));
    render(); return;
  }
  if (t.closest('[data-iq-reset]') && timesState.iqSheet) { timesState.iqSheet = { ...Reminders.IQAMA_DEFAULT }; render(); return; }
  if (t.closest('[data-iq-save]') && timesState.iqSheet) {
    S.settings.iqama = { ...timesState.iqSheet };
    timesState.iqSheet = null;
    save();
    setTimeout(pushSync, 300);   // دقائق الإقامة يحتاجها الخادم لتنبيه «قبل الإقامة»
    toast('حُفظت أوقات الإقامة');
    render(); return;
  }
  if (t.closest('[data-iq-close]')) { timesState.iqSheet = null; render(); }
});

// تفعيل الأداة
Object.assign(TOOLS_BY_ID.times, {
  ready: true,
  render: renderTimes,
  onRender: open => {
    if (open || (view === 'tools' && toolState.open === 'ramadan')) startTimesTicker();   // وعدّاد شاشة رمضان (ramadan.js)
    else stopTimesTicker();
    if (!open) { timesState.day = null; timesState.month = false; timesState.iqSheet = null; }
  },
});
