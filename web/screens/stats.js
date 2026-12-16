'use strict';
// رفيق — شاشة «المؤشرات». جزء من app.js (سكربت عادي يشارك المتغيرات العامة؛ يُحمَّل بعده بالترتيب في index.html).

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
