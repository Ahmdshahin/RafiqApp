'use strict';
/*
 * رفيق — التقويم الهجري
 * - تاريخ اليوم، وشبكة الشهر الهجري مع التاريخ الميلادي المقابل، والتنقل بين الشهور.
 * - المناسبات الشرعية القادمة مع عدد الأيام المتبقية.
 * - تحويل التاريخ: ميلادي ← هجري، وهجري ← ميلادي.
 * الحساب بتقويم أم القرى (Intl) — كل الحسابات بأرقام أيام UTC لتفادي فروق التوقيت الصيفي.
 * يعتمد على: app.js (makeFmt, esc, view, render, CAL_WEEKDAYS) و tools.js و dua.js (AR_NUM).
 */
const HJ_MONTHS = ['محرم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة',
  'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'];
const HJ_PARTS = makeFmt('en-u-ca-islamic-umalqura', { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC' });
const HJ_G_FULL = makeFmt('ar-EG', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const HJ_G_DM = makeFmt('ar-EG', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const HJ_G_MONTH = makeFmt('ar-EG', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const HJ_WD = makeFmt('ar-EG', { weekday: 'long', timeZone: 'UTC' });
const HJ_MIN_Y = 1356, HJ_MAX_Y = 1500;   // نطاق تقويم أم القرى المعتمد

// المناسبات: [شهر، يوم، الاسم، وصف قصير]
const HJ_EVENTS = [
  [1, 1, 'رأس السنة الهجرية', 'بداية عام هجري جديد'],
  [1, 9, 'تاسوعاء', 'يُستحب صيامه مع عاشوراء'],
  [1, 10, 'يوم عاشوراء', 'صيامه يكفّر السنة التي قبله'],
  [7, 1, 'بداية شهر رجب', 'من الأشهر الحرم'],
  [8, 1, 'بداية شهر شعبان', 'كان النبي ﷺ يكثر فيه الصيام'],
  [9, 1, 'بداية شهر رمضان', 'شهر الصيام والقرآن'],
  [9, 21, 'العشر الأواخر من رمضان', 'تُلتمس فيها ليلة القدر'],
  [10, 1, 'عيد الفطر', 'يوم فرح وشكر، ويحرم صومه'],
  [12, 1, 'عشر ذي الحجة', 'أفضل أيام الدنيا'],
  [12, 9, 'يوم عرفة', 'صيامه يكفّر سنتين لغير الحاج'],
  [12, 10, 'عيد الأضحى', 'يوم النحر، ويحرم صومه'],
  [12, 11, 'أيام التشريق', '١١–١٣ ذي الحجة · أيام أكل وشرب وذكر'],
];
const hjEventOf = (m, d) => HJ_EVENTS.find(e => e[0] === m && e[1] === d)
  || (m === 12 && (d === 12 || d === 13) ? [12, d, 'أيام التشريق', 'أيام أكل وشرب وذكر'] : null);
// الأيام البيض ١٣–١٥ (عدا ١٣ ذي الحجة فهو من أيام التشريق)
const hjWhite = (m, d) => d >= 13 && d <= 15 && !(m === 12 && d === 13);

/* ---------- أرقام الأيام ---------- */
const DAY_MS = 864e5;
const hjDateOf = dn => new Date(dn * DAY_MS + 12 * 36e5);
const hjToday = () => { const t = new Date(); return Math.floor(Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) / DAY_MS); };
const hjCache = new Map();
function hjOf(dn) {
  let r = hjCache.get(dn);
  if (!r) {
    const p = {};
    for (const x of HJ_PARTS.formatToParts(hjDateOf(dn))) if (x.type !== 'literal') p[x.type] = parseInt(x.value, 10);
    r = { y: p.year, m: p.month, d: p.day };
    hjCache.set(dn, r);
  }
  return r;
}
// تحويل هجري ← رقم اليوم (أو null إن كان اليوم غير موجود، كـ ٣٠ في شهر من ٢٩ يوماً)
function hjToDn(y, m, d) {
  let g = Math.round(Date.UTC(622, 6, 19) / DAY_MS + (y - 1) * 354.367 + (m - 1) * 29.53 + (d - 1));
  for (let i = 0; i < 12; i++) {
    const h = hjOf(g);
    if (h.y === y && h.m === m && h.d === d) return g;
    const delta = ((y - h.y) * 12 + (m - h.m)) * 29.53 + (d - h.d);
    g += Math.round(delta) || Math.sign(delta);
  }
  return null;
}
const hjMonthStart = (y, m) => hjToDn(y, m, 1);
const hjMonthLen = (y, m) => (m === 12 ? hjMonthStart(y + 1, 1) : hjMonthStart(y, m + 1)) - hjMonthStart(y, m);
const hjLabel = h => `${AR_NUM(h.d)} ${HJ_MONTHS[h.m - 1]} ${AR_NUM(h.y)} هـ`;
const hjDays = n => (n === 0 ? 'اليوم' : n === 1 ? 'غداً' : n === 2 ? 'بعد يومين'
  : `بعد ${AR_NUM(n)} ${n % 100 >= 3 && n % 100 <= 10 ? 'أيام' : 'يوماً'}`);

/* ---------- الحالة ---------- */
const hjState = { y: 0, m: 0, sel: null, conv: 'g2h' };
function hjResetView() { const h = hjOf(hjToday()); hjState.y = h.y; hjState.m = h.m; hjState.sel = null; }

/* ---------- شبكة الشهر ---------- */
function hjMonthHTML() {
  const { y, m } = hjState, start = hjMonthStart(y, m), len = hjMonthLen(y, m), today = hjToday();
  const lead = (hjDateOf(start).getUTCDay() + 1) % 7;   // السبت أول الأسبوع
  let cells = '<span></span>'.repeat(lead);
  for (let d = 1; d <= len; d++) {
    const dn = start + d - 1, g = hjDateOf(dn), ev = hjEventOf(m, d);
    const cls = ['cal-day', dn === today ? 'today' : '', dn === hjState.sel ? 'sel' : '', ev ? 'ev' : hjWhite(m, d) ? 'white' : ''].join(' ').trim();
    cells += `<button class="${cls}" data-hj-day="${dn}" aria-label="${hjLabel({ y, m, d })}${ev ? '، ' + ev[2] : ''}">
      <b>${AR_NUM(d)}</b><small>${AR_NUM(g.getUTCDate())}</small>${ev || hjWhite(m, d) ? '<i></i>' : ''}</button>`;
  }
  const gA = HJ_G_MONTH.format(hjDateOf(start)), gB = HJ_G_MONTH.format(hjDateOf(start + len - 1));
  const gRange = gA === gB ? gA : `${gA.replace(/\s*\S+$/, '')} – ${gB}`;
  const canPrev = !(y === HJ_MIN_Y && m === 1), canNext = !(y === HJ_MAX_Y && m === 12);
  const sel = hjState.sel != null ? hjOf(hjState.sel) : null, selEv = sel && hjEventOf(sel.m, sel.d);
  const detail = sel ? `<div class="hj-detail">
      <b>${HJ_WD.format(hjDateOf(hjState.sel))} ${hjLabel(sel)}</b>
      <span>${HJ_G_FULL.format(hjDateOf(hjState.sel))} م</span>
      ${selEv ? `<em>${selEv[2]} — ${selEv[3]}</em>` : hjWhite(sel.m, sel.d) ? '<em>من الأيام البيض — يُستحب صيامها</em>' : ''}
    </div>` : '';
  return `<div class="hj-box hj-month" id="hjMonth">
    <div class="cal-head">
      <button class="circle-btn" data-hj-month="-1" aria-label="الشهر السابق" ${canPrev ? '' : 'disabled'}>›</button>
      <div class="cal-title"><strong>${HJ_MONTHS[m - 1]} ${AR_NUM(y)}</strong><span>${esc(gRange)} · ${AR_NUM(len)} يوماً</span></div>
      <button class="circle-btn" data-hj-month="1" aria-label="الشهر التالي" ${canNext ? '' : 'disabled'}>‹</button>
    </div>
    <div class="cal-week">${CAL_WEEKDAYS.map(w => `<span>${w}</span>`).join('')}</div>
    <div class="cal-grid">${cells}</div>
    <div class="cal-foot">
      <span class="cal-legend hj-legend"><i class="ev"></i>مناسبة <i class="white"></i>الأيام البيض</span>
      <button class="link-btn" data-hj-today>اليوم</button>
    </div>
    ${detail}
  </div>`;
}

/* ---------- المناسبات القادمة ---------- */
function hjUpcoming(count) {
  const today = hjToday(), out = [];
  for (let dn = today; dn < today + 400 && out.length < count; dn++) {
    const h = hjOf(dn), ev = HJ_EVENTS.find(e => e[0] === h.m && e[1] === h.d);
    if (ev) out.push({ dn, h, ev });
  }
  return out;
}

/* ---------- التحويل ---------- */
function hjConvHTML() {
  const t = hjOf(hjToday());
  const opts = (a, b, cur, label) => Array.from({ length: b - a + 1 }, (_, i) => a + i)
    .map(v => `<option value="${v}"${v === cur ? ' selected' : ''}>${label ? label(v) : AR_NUM(v)}</option>`).join('');
  const body = hjState.conv === 'g2h'
    ? `<label class="hj-field"><span>التاريخ الميلادي</span><input type="date" id="hjG" value="${todayKey()}"></label>`
    : `<div class="hj-hsel">
        <label class="hj-field"><span>اليوم</span><select id="hjHd">${opts(1, 30, t.d)}</select></label>
        <label class="hj-field"><span>الشهر</span><select id="hjHm">${opts(1, 12, t.m, v => HJ_MONTHS[v - 1])}</select></label>
        <label class="hj-field"><span>السنة</span><select id="hjHy">${opts(HJ_MIN_Y, HJ_MAX_Y, t.y)}</select></label>
      </div>`;
  return `<div class="hj-box hj-conv" id="hjConv">
    <div class="seg hj-seg" role="group" aria-label="اتجاه التحويل">
      <button data-hj-conv="g2h" aria-pressed="${hjState.conv === 'g2h'}">ميلادي ← هجري</button>
      <button data-hj-conv="h2g" aria-pressed="${hjState.conv === 'h2g'}">هجري ← ميلادي</button>
    </div>
    ${body}
    <p class="hj-out" id="hjOut" aria-live="polite">${hjConvResult()}</p>
  </div>`;
}
function hjConvResult() {
  if (hjState.conv === 'g2h') {
    const el = document.getElementById('hjG');
    const v = el ? el.value : todayKey();
    const mt = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || '');
    if (!mt) return 'اختر تاريخاً.';
    const dn = Math.floor(Date.UTC(+mt[1], +mt[2] - 1, +mt[3]) / DAY_MS), h = hjOf(dn);
    if (!(h.y >= HJ_MIN_Y && h.y <= HJ_MAX_Y)) return 'التاريخ خارج النطاق المدعوم.';
    return `<small>${HJ_WD.format(hjDateOf(dn))}</small><b>${hjLabel(h)}</b>`;
  }
  const num = id => { const el = document.getElementById(id); return el ? parseInt(el.value, 10) : NaN; };
  const t = hjOf(hjToday());
  const y = num('hjHy') || t.y, m = num('hjHm') || t.m, d = num('hjHd') || t.d;
  const dn = hjToDn(y, m, d);
  if (dn == null) return `شهر ${HJ_MONTHS[m - 1]} ${AR_NUM(y)} تسعة وعشرون يوماً فقط.`;
  return `<small>${HJ_WD.format(hjDateOf(dn))}</small><b>${HJ_G_FULL.format(hjDateOf(dn))} م</b>`;
}

/* ---------- الشاشة ---------- */
function renderHijri() {
  if (!HJ_PARTS || !HJ_G_FULL) {
    return `<div class="topbar"><button class="circle-btn" data-tool-back aria-label="رجوع لأدوات الرحلة">›</button></div>
      <h1 class="large-title">التقويم الهجري</h1><p class="subtitle">هذا المتصفح لا يدعم التقويم الهجري.</p>`;
  }
  if (!hjState.y) hjResetView();
  const today = hjToday(), h = hjOf(today);
  const up = hjUpcoming(6).map(x => `<div class="hj-ev">
      <span class="hj-ev-day"><b>${AR_NUM(x.h.d)}</b><small>${HJ_MONTHS[x.h.m - 1]}</small></span>
      <span class="hj-ev-text"><b>${x.ev[2]}</b><small>${x.ev[3]} · ${HJ_G_DM.format(hjDateOf(x.dn))}</small></span>
      <span class="hj-ev-left${x.dn === today ? ' now' : ''}">${hjDays(x.dn - today)}</span>
    </div>`).join('');
  return `<div class="topbar"><button class="circle-btn" data-tool-back aria-label="رجوع لأدوات الرحلة">›</button><span></span><span style="width:44px"></span></div>
  <h1 class="large-title">التقويم الهجري</h1>
  <div class="hj-hero">
    <span class="hj-hero-wd">${HJ_WD.format(hjDateOf(today))}</span>
    <b class="hj-hero-day">${AR_NUM(h.d)}</b>
    <span class="hj-hero-m">${HJ_MONTHS[h.m - 1]} ${AR_NUM(h.y)} هـ</span>
    <small>${HJ_G_FULL.format(hjDateOf(today))} م</small>
  </div>
  ${hjMonthHTML()}
  <h2 class="dk-sec">المناسبات القادمة</h2>
  <div class="dk-list hj-evs">${up}</div>
  <h2 class="dk-sec">تحويل التاريخ</h2>
  ${hjConvHTML()}
  <p class="footnote">الحساب بتقويم أم القرى، وقد يختلف أول الشهر يوماً بحسب رؤية الهلال في بلدك. ولضبط أول رمضان: أداة «رمضان» من أدوات مساعدة.</p>`;
}

/* ---------- التفاعل ---------- */
const hjOpen = () => view === 'tools' && toolState.open === 'hijri';
function hjRedrawMonth() { const el = document.getElementById('hjMonth'); if (el) el.outerHTML = hjMonthHTML(); }
onToolClick('hijri', e => {
  const t = e.target;
  const mb = t.closest('[data-hj-month]');
  if (mb && !mb.disabled) {
    let m = hjState.m + Number(mb.dataset.hjMonth), y = hjState.y;
    if (m < 1) { m = 12; y--; } else if (m > 12) { m = 1; y++; }
    if (y < HJ_MIN_Y || y > HJ_MAX_Y) return;
    hjState.y = y; hjState.m = m; hjState.sel = null; hjRedrawMonth(); return;
  }
  const db = t.closest('[data-hj-day]');
  if (db) { const dn = Number(db.dataset.hjDay); hjState.sel = hjState.sel === dn ? null : dn; hjRedrawMonth(); return; }
  if (t.closest('[data-hj-today]')) { hjResetView(); hjRedrawMonth(); return; }
  const cv = t.closest('[data-hj-conv]');
  if (cv && cv.dataset.hjConv !== hjState.conv) {
    hjState.conv = cv.dataset.hjConv;
    const el = document.getElementById('hjConv'); if (el) el.outerHTML = hjConvHTML();
  }
});
const hjConvUpdate = e => {
  if (!hjOpen() || !/^hj(G|Hd|Hm|Hy)$/.test(e.target.id)) return;
  const out = document.getElementById('hjOut'); if (out) out.innerHTML = hjConvResult();
};
document.addEventListener('input', hjConvUpdate);
document.addEventListener('change', hjConvUpdate);

// تفعيل الأداة
Object.assign(TOOLS_BY_ID.hijri, {
  ready: true,
  render: renderHijri,
  onRender: open => { if (!open) { hjState.y = 0; hjState.conv = 'g2h'; } },
});
