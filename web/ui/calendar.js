'use strict';
// رفيق — تقويم رفيق (لوحة اختيار التاريخ). جزء من app.js (سكربت عادي يشارك المتغيرات العامة؛ يُحمَّل بعده بالترتيب في index.html).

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
