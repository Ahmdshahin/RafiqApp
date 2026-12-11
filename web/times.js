'use strict';
/*
 * رفيق — مواقيت الصلاة
 * - الصلاة القادمة مع عدّ تنازلي حي، ومواقيت اليوم (مع الشروق وبداية الضحى)،
 *   وأوقات الليل (منتصف الليل وبداية الثلث الأخير) لمن يقوم الليل.
 * - التنقل بين الأيام، وجدول الشهر كاملاً.
 * - المواقيت من prayerTimesFor في app.js (Aladhan، وإلا حساب محلي)، والموقع وطريقة الحساب من الإعدادات (لا تظهر في هذه الصفحة).
 * يعتمد على: app.js (prayerTimesFor, prayerTimeline, userLocation, prayerMethod, PRAYER_METHODS,
 * prayerSettingsPanel, timesInfo, FMT_TIME, FMT_HIJRI, FMT_DAY, fmt, todayKey, addDays, dateOf, keyOf,
 * DUHA_AFTER_SUNRISE_MIN, render, esc, view) و tools.js (TOOLS_BY_ID, toolState).
 */
const TIMES_ROWS = [
  ['fajr', 'الفجر'], ['sunrise', 'الشروق'], ['duha', 'الضحى'], ['dhuhr', 'الظهر'],
  ['asr', 'العصر'], ['maghrib', 'المغرب'], ['isha', 'العشاء'],
];
const FARD = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const FARD_NAME = { fajr: 'الفجر', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء' };
const timesState = { day: null, month: false, timer: 0 };

// مواقيت يوم كاملة مع الضحى وأوقات الليل (حتى فجر اليوم التالي)
function dayTimes(k) {
  const pt = prayerTimesFor(k);
  if (!pt) return null;
  const next = prayerTimesFor(addDays(k, 1));
  const t = { ...pt, duha: new Date(pt.sunrise.getTime() + DUHA_AFTER_SUNRISE_MIN * 60000) };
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
const tm = d => (d && FMT_TIME ? FMT_TIME.format(d) : '—');
const FMT_HM = makeFmt('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
// للجدول: بلا ص/م في نظام ١٢ ساعة، و 17:40 في نظام ٢٤ ساعة
const tmShort = d => (!d ? '—' : clock24() ? FMT_TIME.format(d) : FMT_HM ? FMT_HM.format(d).replace(/\s?[AP]M$/i, '') : '—');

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
    const nx = nextFard(new Date());
    if (nx) {
      hero = `<div class="pt-hero">
        <small>${nx.tomorrow ? 'الصلاة القادمة — غداً' : 'الصلاة القادمة'}</small>
        <b>${nx.pid === 'dhuhr' ? prayerName('dhuhr', nx.tomorrow ? addDays(k, 1) : k) : FARD_NAME[nx.pid]}</b>
        <span class="pt-at">${tm(nx.at)}</span>
        <span class="pt-cd">بعد <span id="ptCountdown" data-at="${nx.at.getTime()}">${countdownText(nx.at - new Date())}</span></span>
      </div>`;
    }
  }

  // حالة كل وقت اليوم: منقضٍ / الحالي
  const tl = isToday ? prayerTimeline(k) : null;
  const now = new Date();
  const rows = TIMES_ROWS.map(([id, name]) => {
    const at = t[id];
    const fard = FARD.includes(id);
    const past = isToday && at && at <= now;
    const current = isToday && tl && tl.current === id;
    return `<div class="pt-row${fard ? '' : ' minor'}${past ? ' past' : ''}${current ? ' now' : ''}">
      <span class="pt-name">${id === 'dhuhr' ? prayerName(id, k) : name}${id === 'duha' ? '<small>بدايته</small>' : ''}</span>
      ${current ? '<em class="pt-badge">الآن</em>' : ''}
      <span class="pt-time">${tm(at)}</span></div>`;
  }).join('');
  const night = t.midnight ? `
    <h2 class="dk-sec">أوقات الليل</h2>
    <div class="pt-list">
      <div class="pt-row minor"><span class="pt-name">منتصف الليل<small>نهاية وقت العشاء المختار</small></span><span class="pt-time">${tm(t.midnight)}</span></div>
      <div class="pt-row minor"><span class="pt-name">الثلث الأخير<small>أفضل وقت لقيام الليل</small></span><span class="pt-time">${tm(t.lastThird)}</span></div>
    </div>` : '';

  const dayNav = `<div class="week-nav pt-daynav">
    <button class="circle-btn" data-times-day="-1" aria-label="اليوم السابق">›</button>
    <div class="label">${isToday ? 'اليوم' : esc(fmt(FMT_DAY, k))}<small>${esc(fmt(FMT_HIJRI, k))}</small></div>
    <button class="circle-btn" data-times-day="1" aria-label="اليوم التالي">‹</button>
  </div>
  ${isToday ? '' : '<div class="pt-today"><button class="link-btn" data-times-today>العودة لليوم</button></div>'}`;

  const month = timesState.month ? monthTableHTML(k) : '';
  return `${top}
  ${hero}
  ${dayNav}
  <div class="pt-list">${rows}</div>
  ${night}
  <button class="btn-soft-row" data-times-month aria-expanded="${timesState.month}">${timesState.month ? 'إخفاء جدول الشهر' : 'جدول الشهر كاملاً'}</button>
  ${month}`;   // الموقع وطريقة الحساب في تبويب الإعدادات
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

document.addEventListener('click', e => {
  if (!(view === 'tools' && toolState.open === 'times')) return;
  const t = e.target;
  const nav = t.closest('[data-times-day]');
  if (nav) { timesState.day = addDays(timesState.day || todayKey(), Number(nav.dataset.timesDay)); render(); return; }
  if (t.closest('[data-times-today]')) { timesState.day = null; render(); return; }
  if (t.closest('[data-times-month]')) { timesState.month = !timesState.month; render(); }
});

// تفعيل الأداة
Object.assign(TOOLS_BY_ID.times, {
  ready: true,
  render: renderTimes,
  onRender: open => {
    if (open) startTimesTicker();
    else { stopTimesTicker(); timesState.day = null; timesState.month = false; }
  },
});
