'use strict';
// رفيق — شاشة «اليوم»، وأيام العذر، ومحاسبة الليل والملخص الأسبوعي. جزء من app.js (سكربت عادي يشارك المتغيرات العامة؛ يُحمَّل بعده بالترتيب في index.html).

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

  const fold = !S.settings.openAll, tlFold = prayerTimeline(k);
  if (fold) foldEnter(k);
  // { html } مفتوح، أو { row } سطر مطوي (today-fold.js)
  const sectionPart = sec => {
    // في أيام العذر ما رُفع عنها لا يظهر أصلاً (لا يُمسح ما سُجّل فيه، ويعود بانتهاء العذر)
    const items = sec.items.filter(it => visibleOn(it, k) && !excusedOut(it, day, k) && (sec.id !== 'qada' || (typeof qadaShown === 'function' && qadaShown(k, day))));
    if (!items.length) return null;
    let head;
    if (sec.good) {
      head = `<h2>${secName(sec, k)}<span class="hint">لا تدخل في النسبة</span></h2>`;
    } else {
      const c = items.filter(it => counts(it, k, day));
      const d = c.filter(it => isDone(it, day.v[it.id])).length;
      head = `<h2>${secName(sec, k)}</h2><span>${c.length ? `${d} / ${c.length}` : ''}</span>`;
    }
    const cards = list => list.map(it => cardHTML(it, day, k)).join('');
    if (fold) return foldSection(sec, items, day, k, tlFold, head, cards);
    return { html: `<section class="section"><div class="section-head">${head}</div>
      <div class="cards">${cards(items)}</div></section>` };
  };
  // «عاداتي» (habits.js) قبل أعمال الخير
  const parts = SECTIONS.flatMap(sec => [sec.id === 'good' && typeof habitsHTML === 'function' ? { html: habitsHTML(k) } : null, sectionPart(sec)]);
  parts.push((fold && foldReflect(k, day, tlFold)) || { html: reflectHTML(k) });
  const sections = fold ? foldJoin(parts) : parts.map(p => (p ? p.html : '')).join('');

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
  const tl = tlFold;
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
    const tm = tl.times[pid] ? prayerClock(tl.times[pid]) : '';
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
    <p class="subtitle">${esc(hijriText(k))}</p>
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
        ${weatherHeroHTML(k)}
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
      return on + (ram ? '<button class="qk" data-rm-open>رمضان</button>' : '') + tools + off;
    })()}
    </div>
    ${modeNote ? `<p class="mode-note">${modeNote}</p>` : ''}
  </header>
  ${weeklyHTML(k)}${intentHTML(k)}
  ${typeof seasonHTML === 'function' ? seasonHTML(k) : ''}
  ${sections}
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
    if (Object.keys(day.v || {}).some(id => BY_ID[id])) active++;   // «عاداتي» وحدها ليست ملخص عبادة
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
  const tag = typeof stepTagHTML === 'function' ? stepTagHTML(it.id, k) : '';   // «خطوتك» (step.js)
  const sub = (jm && JUMUAH_SUBS[it.id]) || it.sub;
  const subHTML = sub ? `<span class="sub">${sub}</span>` : '';

  switch (it.type) {
    case 'check':
      return `<button class="${cls}" id="card-${it.id}" data-act="check" data-id="${it.id}" aria-pressed="${done}">
        <span class="name">${name}${tag}${off || srcSub(it, v) || subHTML}</span><span class="tick">${TICK}</span></button>`;

    case 'prayer':
      return `<div class="${cls} prayer" id="card-${it.id}"><span class="name">${name}${tag}${off}</span>
        <div class="seg" role="group" aria-label="${name}">
          ${PRAYER_OPTS.map(([val, lab]) => `<button class="${val}" data-act="prayer" data-id="${it.id}" data-val="${val}" aria-pressed="${v === val}">${jm && it.id === 'dhuhr' ? JUMUAH_OPTS[val] : lab}</button>`).join('')}
        </div></div>`;

    case 'count': {
      const n = v || 0;
      const need = it.full || it.min;
      const minTxt = need === 1 ? 'ركعة' : need === 2 ? 'ركعتين' : need === 4 ? 'أربع ركعات' : `${need} ركعات`;
      const note = off || subHTML || `<span class="sub">مكتمل من ${minTxt}</span>`;
      return `<div class="${cls}" id="card-${it.id}"><span class="name">${name}${tag}${note}</span>${stepper(it, n, 'ركعات')}</div>`;
    }

    case 'pages': {
      const n = v || 0;
      const src = srcSub(it, v);
      return `<div class="${cls}" id="card-${it.id}"><span class="name">${it.name}${tag}${src}<span class="sub">الهدف: ${S.settings.quranTarget} صفحة يومياً</span></span>${stepper(it, n, 'صفحة', true)}</div>`;
    }

    case 'counter': {
      const on = !!(v && v.d);
      const n = v && v.n ? v.n : '';
      return `<div class="${cls}" id="card-${it.id}"><span class="name">${it.name}${tag}${srcSub(it, v)}</span>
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
