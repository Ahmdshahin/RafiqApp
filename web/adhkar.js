'use strict';
/*
 * رفيق — أداة الأذكار
 * النصوص من «حصن المسلم» (data/adhkar.json) كما هي حرفاً بحرف؛ لا يغيّر الكود أي حرف منها.
 *   الآيات بين ﴿ ﴾ تُعرض بنص مجمع الملك فهد وخطه (الحقل q في البيانات) — نفس الكلمات بالرسم العثماني.
 * - الصباح والمساء قائمة واحدة في الكتاب؛ نفصلهما عند العرض فقط بجدول يدوي بالمعرّفات،
 *   وملاحظة «[وإذا أمسى قال: ...]» تُعرض كما هي (مبرزة في المساء).
 * - العدّاد: ضغطة على البطاقة تُنقص العدد؛ والتقدم يُحفظ على هذا الجهاز ليوم واحد.
 * - إتمام الأذكار المتتبَّعة (الصباح، المساء، الاستيقاظ، النوم، بعد الصلاة) يعرض زراً لتسجيلها
 *   في جدول اليوم — بضغطة من المستخدم، لا تلقائياً.
 * يعتمد على: tools.js (TOOLS_BY_ID, toolState, openTool) و app.js (S, render, esc, toast, todayKey,
 * addDays, getDay, setVal, BY_ID, counts, isDone, prayerTimesFor, prayerTimeline, view).
 */

/* ---------- الفئات ---------- */
const MORNING_ONLY = new Set([93, 94, 95, 96]);  // «إذا أصبح»، والاستغفار مائة مرة في اليوم
const EVENING_ONLY = new Set([97]);              // «إذا أمسى»
const SECTION_LABEL = {
  16: 'دعاء الاستفتاح', 17: 'الركوع', 18: 'الرفع من الركوع', 19: 'السجود', 20: 'الجلسة بين السجدتين',
  22: 'التشهد', 23: 'الصلاة على النبي ﷺ بعد التشهد', 24: 'قبل السلام',
  6: 'عند دخول الخلاء', 7: 'عند الخروج من الخلاء', 8: 'قبل الوضوء', 9: 'بعد الوضوء',
  2: 'عند لبس الثوب', 3: 'عند لبس الثوب الجديد', 10: 'عند الخروج من المنزل', 11: 'عند دخول المنزل',
};
const ADHKAR_CATS = [
  { id: 'morning', title: 'أذكار الصباح', hint: 'بعد الفجر حتى الشروق وما بعده', sections: ['27'], only: 'morning', track: 'morning' },
  { id: 'evening', title: 'أذكار المساء', hint: 'بعد العصر حتى المغرب', sections: ['27'], only: 'evening', track: 'evening' },
  { id: 'wake', title: 'أذكار الاستيقاظ', hint: 'عند القيام من النوم', sections: ['1'], track: 'wake' },
  { id: 'sleep', title: 'أذكار النوم', hint: 'قبل النوم', sections: ['28'], track: 'sleep' },
  { id: 'prayer', title: 'أذكار الصلاة', hint: 'الاستفتاح والركوع والسجود والتشهد', sections: ['16', '17', '18', '19', '20', '22', '23', '24'], ref: true },
  { id: 'after', title: 'أذكار بعد الصلاة', hint: 'بعد السلام من الفريضة', sections: ['25'], track: 'after' },
  { id: 'khala', title: 'أذكار الخلاء', hint: 'الدخول والخروج', sections: ['6', '7'], ref: true },
  { id: 'wudu', title: 'أذكار الوضوء', hint: 'قبله وبعده', sections: ['8', '9'], ref: true },
  { id: 'clothes', title: 'أذكار لبس الثوب', hint: 'الثوب والثوب الجديد', sections: ['2', '3'], ref: true },
  { id: 'home', title: 'أذكار المنزل', hint: 'الخروج والدخول', sections: ['10', '11'], ref: true },
];
const CAT_BY_ID = Object.fromEntries(ADHKAR_CATS.map(c => [c.id, c]));
const CAT_ICON = {
  morning: '<circle cx="12" cy="13" r="3.6"/><path d="M3 19h18M12 5v2M5.6 7.6l1.4 1.4M18.4 7.6 17 9M3 13h2M19 13h2"/>',
  evening: '<path d="M3 18h18"/><path d="M7 18a5 5 0 0 1 10 0"/><path d="M12 8v4M9.8 10.5 12 12.6l2.2-2.1"/>',
  wake: '<path d="M4 18h16"/><path d="M7.5 18a4.5 4.5 0 0 1 9 0"/><path d="M12 6v3M7 9.2l1.5 1.5M17 9.2l-1.5 1.5"/>',
  sleep: '<path d="M15.5 4.5a7.5 7.5 0 1 0 4 12.8A6 6 0 0 1 15.5 4.5Z"/><path d="M18.5 4v2.4M17.3 5.2h2.4"/>',
  prayer: '<path d="M12 4v3"/><path d="M8 10c0-2 1.8-3 4-3s4 1 4 3v8H8z"/><path d="M5 20h14"/>',
  after: '<circle cx="12" cy="9.5" r="5.5"/><path d="M12 15v3"/><circle cx="12" cy="20" r="1.4"/>',
  khala: '<path d="M8 3h8v6H8z"/><path d="M6 9h12l-1.5 8h-9z"/><path d="M9 21h6"/>',
  wudu: '<path d="M12 3s-5.5 6.2-5.5 10.2a5.5 5.5 0 0 0 11 0C17.5 9.2 12 3 12 3Z"/>',
  clothes: '<path d="M9 3 4 6l2 4 2-1v12h8V9l2 1 2-4-5-3c0 1.7-1.3 3-3 3S9 4.7 9 3Z"/>',
  home: '<path d="M4 11 12 4l8 7"/><path d="M6 10v10h12V10"/><path d="M10 20v-5h4v5"/>',
};

/* ---------- البيانات ---------- */
let adhkarData = null, adhkarLoading = null;
function loadAdhkar() {
  if (adhkarData) return Promise.resolve(adhkarData);
  if (adhkarLoading) return adhkarLoading;
  adhkarLoading = fetch('data/adhkar.json?v=3').then(r => (r.ok ? r.json() : Promise.reject(r.status)))
    .then(d => { adhkarData = d; return d; })
    .catch(e => { adhkarLoading = null; throw e; });
  return adhkarLoading;
}

// بنود الفئة مجمّعة حسب القسم، مع تطبيق فصل الصباح/المساء
function catGroups(cat) {
  return cat.sections.map(sid => {
    const sec = adhkarData.sections[sid];
    let items = sec.items;
    if (cat.only === 'morning') items = items.filter(it => !EVENING_ONLY.has(it.id));
    if (cat.only === 'evening') items = items.filter(it => !MORNING_ONLY.has(it.id));
    return { sid, label: cat.sections.length > 1 ? (SECTION_LABEL[sid] || sec.title) : '', items };
  });
}
const catItems = cat => catGroups(cat).flatMap(g => g.items);

/* ---------- التقدم (على الجهاز فقط، ليوم واحد) ---------- */
const adhkarKey = () => 'rafiq.adhkar.' + (S.session ? S.session.user.id : 'anon');
function adhkarProgress() {
  let p = null;
  try { p = JSON.parse(localStorage.getItem(adhkarKey())); } catch (e) { p = null; }
  if (!p || p.day !== todayKey()) p = { day: todayKey(), cats: {} };
  return p;
}
function saveAdhkarProgress(p) {
  try { localStorage.setItem(adhkarKey(), JSON.stringify(p)); } catch (e) { /* لا شيء */ }
}
// المتبقي لكل بند في الفئة
function remainingFor(catId, it, p) {
  const c = p.cats[catId];
  return c && typeof c[it.id] === 'number' ? c[it.id] : it.repeat;
}

/* ---------- حجم الخط (تفضيل على الجهاز) ---------- */
const FONT_KEY = 'rafiq.adhkarFont';
const FONT_SIZES = [17, 19, 21, 24, 27];
function adhkarFont() {
  let i = 1;
  try { i = Number(localStorage.getItem(FONT_KEY)); } catch (e) { i = 1; }
  return Number.isInteger(i) && i >= 0 && i < FONT_SIZES.length ? i : 1;
}

/* ---------- الربط بجدول اليوم ---------- */
// أذكار النوم بعد منتصف الليل وقبل الفجر تُحسب لليوم السابق
function trackDay(cat) {
  const k = todayKey();
  if (cat.track !== 'sleep') return k;
  const pt = prayerTimesFor(k);
  return pt && new Date() < pt.fajr ? addDays(k, -1) : k;
}
const AFTER_IDS = { fajr: 'fajr_after', dhuhr: 'dhuhr_after', asr: 'asr_after', maghrib: 'maghrib_after', isha: 'isha_after' };
const PRAYER_NAME = { fajr: 'الفجر', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء' };
// هل يمكن تسجيل البند؟ (مستهدف، ومطبَّق اليوم، ولم يُسجَّل)
function trackable(itemId, k) {
  const it = BY_ID[itemId];
  if (!it) return false;
  const day = getDay(k);
  return counts(it, k, day) && !isDone(it, day.v[itemId]);
}
// صلاة «بعد الصلاة» المقترحة: آخر فريضة دخل وقتها اليوم
function suggestedPrayer() {
  const tl = prayerTimeline(todayKey());
  const passed = PRAYERS.filter(pid => tl.state[pid] === 'past' || tl.state[pid] === 'now');
  return passed.length ? passed[passed.length - 1] : null;
}

/* ---------- التسجيل التلقائي عند الإتمام ----------
 * عند إتمام آخر ذكر تُسجَّل الأذكار وحدها في جدول اليوم، مع «تراجع». أذكار بعد الصلاة تُسجَّل لآخر فريضة دخل وقتها
 * ولم تُسجَّل، ويمكن نقلها لصلاة أخرى من شريط الإتمام.
 */
const dkAuto = {};   // { [cat.id]: { k, id, undone } } — ما سُجّل تلقائياً في هذه الجلسة
const afterPid = id => Object.keys(AFTER_IDS).find(p => AFTER_IDS[p] === id);
function dkAutoLog(cat) {
  if (!autoLogOn() || cat.ref || !cat.track) return;
  const k = trackDay(cat), prev = dkAuto[cat.id];
  if (prev && prev.k === k) return;   // سُجّلت (أو تراجع عنها المستخدم) في هذه المرة
  let id = null;
  if (cat.track === 'after') {
    const tl = prayerTimeline(k);
    const passed = PRAYERS.filter(pid => tl.state[pid] === 'past' || tl.state[pid] === 'now').reverse();
    const pid = passed.find(p => trackable(AFTER_IDS[p], k));
    id = pid ? AFTER_IDS[pid] : null;
  } else if (trackable(cat.track, k)) id = cat.track;
  if (!id) return;
  setVal(k, id, 1);
  noteSrc(k, id, 'تلقائياً', FMT_TIME.format(new Date()));
  dkAuto[cat.id] = { k, id };
  toastAction(cat.track === 'after' ? `سُجّلت أذكار بعد ${PRAYER_NAME[afterPid(id)]} — تقبّل الله منك` : 'سُجّلت في جدول اليوم — تقبّل الله منك', 'تراجع', () => {
    const r = dkAuto[cat.id];
    if (!r) return;
    setVal(r.k, r.id, null); noteSrc(r.k, r.id, null); r.undone = true;
    const fin = document.getElementById('dkFinish'); if (fin) fin.innerHTML = finishHTML(cat, true);
  });
}
// شريط الإتمام بعد التسجيل التلقائي: ختم «سُجّلت» وتغيير الصلاة لأذكار بعد الصلاة
function dkAutoStamp(cat) {
  const r = dkAuto[cat.id];
  if (!r || r.undone || r.k !== trackDay(cat) || !BY_ID[r.id] || !isDone(BY_ID[r.id], getDay(r.k).v[r.id])) return '';
  if (cat.track !== 'after') return `<div class="dk-finish"><b>ما شاء الله، أتممت ${cat.title}</b><span>تقبّل الله منك.</span>
    <span class="dk-stamp">✓ سُجّلت في جدول اليوم</span></div>`;
  const alts = PRAYERS.filter(p => AFTER_IDS[p] !== r.id && trackable(AFTER_IDS[p], r.k));
  return `<div class="dk-finish"><b>تقبّل الله منك</b><span>أتممت أذكار بعد الصلاة.</span>
    <span class="dk-stamp">✓ سُجّلت لصلاة ${PRAYER_NAME[afterPid(r.id)]}</span>
    ${alts.length ? `<div class="dk-alt"><small>ليست ${PRAYER_NAME[afterPid(r.id)]}؟</small>${alts.map(p => `<button class="btn-soft" data-adhkar-move="${AFTER_IDS[p]}">${PRAYER_NAME[p]}</button>`).join('')}</div>` : ''}</div>`;
}

/* ---------- الحالة ---------- */
const adhkarState = { cat: null, loadError: false, page: 0 };

/* ---------- طريقة القراءة: تمرير لأعلى وأسفل، أو تقليب صفحات يميناً ويساراً (على هذا الجهاز) ---------- */
const READ_KEY = 'rafiq.readMode';
function readMode() {
  let m;
  try { m = localStorage.getItem(READ_KEY); } catch (e) { m = null; }
  return m === 'pages' ? 'pages' : 'scroll';
}
const READ_IC = {
  scroll: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 6h14M5 12h14M5 18h14"/></svg>',
  pages: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="4" width="10" height="16" rx="2"/><path d="M3.5 9v6M20.5 9v6"/></svg>',
};
const readModeHTML = () => `<span class="rd-mode" role="group" aria-label="طريقة القراءة">
  ${['scroll', 'pages'].map(m => `<button data-read-mode="${m}" aria-pressed="${readMode() === m}" aria-label="${m === 'scroll' ? 'تمرير لأعلى وأسفل' : 'تقليب الصفحات'}">${READ_IC[m]}</button>`).join('')}</span>`;

/* ---------- العرض ---------- */
// النص كما هو؛ نلفّ ملاحظة المساء في عنصر للتنسيق فقط (لا يتغير أي حرف)
// أذكار الصباح والمساء: في المساء تُعرض صيغة المساء كاملة (الحقل evening المبني من ملاحظات حصن المسلم)،
// وتُحذف ملاحظات «وإذا أمسى قال…» من النص في الحالتين بدل عرضها كحاشية
const EVE_NOTE = /\s*\[\s*وإذا أمسى[^\]]*\]/g;
// الآيات داخل نص الذكر: كل ﴿…﴾ له في البيانات (it.q) نص مجمع الملك فهد، فيُعرض بخط المصحف وأرقامه
// (null = ذكرٌ لاسم سورة مثل ﴿الم﴾ فيبقى كما كُتب)
function quranInlineHTML(text, q) {
  if (!q || !q.length) return esc(text);
  let k = 0;
  return text.split(/(﴿[^﴾]*﴾)/).map(part => {
    if (!part.startsWith('﴿')) return esc(part);
    const seg = q[k++];
    if (!seg) return esc(part);
    return `<span class="q-inline">${seg.t.map((t, i) => `${esc(t)} <span class="qn">${String(seg.a + i).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d])}</span>`).join(' ')}</span>`;
  }).join('');
}
function dhikrTextHTML(it, cat) {
  if (!cat || !cat.sections.includes('27')) return quranInlineHTML(it.text, it.q);
  if (cat.only === 'evening' && it.evening) return esc(it.evening);
  return quranInlineHTML(it.text.replace(EVE_NOTE, '').trimEnd(), it.q);
}

function renderAdhkar() {
  if (!adhkarData) {
    loadAdhkar().then(() => { if (view === 'tools' && toolState.open === 'adhkar') render(); })
      .catch(() => { adhkarState.loadError = true; if (view === 'tools' && toolState.open === 'adhkar') render(); });
    return `
    <div class="topbar"><button class="circle-btn" data-tool-back aria-label="رجوع لأدوات الرحلة">›</button><span></span><span style="width:44px"></span></div>
    <h1 class="large-title">الأذكار</h1>
    <p class="subtitle">${adhkarState.loadError ? 'تعذّر تحميل الأذكار الآن. تحقق من الاتصال وحاول مرة أخرى.' : 'جارٍ التحميل…'}</p>`;
  }
  const cat = adhkarState.cat && CAT_BY_ID[adhkarState.cat];
  return cat ? renderAdhkarCat(cat) : renderAdhkarHome();
}

function renderAdhkarHome() {
  const p = adhkarProgress();
  const cards = ADHKAR_CATS.map(c => {
    const items = catItems(c);
    const left = items.filter(it => remainingFor(c.id, it, p) > 0).length;
    const started = !!p.cats[c.id];
    const doneToday = c.track && c.track !== 'after' && BY_ID[c.track] && isDone(BY_ID[c.track], getDay(trackDay(c)).v[c.track]);
    const status = doneToday ? '<small class="dk-badge done">سُجّلت اليوم</small>'
      : started && left ? `<small class="dk-badge">باقي ${left}</small>`
      : started ? '<small class="dk-badge done">أتممتها</small>' : '';
    return `<button class="dk-cat" data-adhkar-cat="${c.id}" aria-label="${c.title}">
      <span class="tl-ic"><svg viewBox="0 0 24 24" aria-hidden="true">${CAT_ICON[c.id]}</svg></span>
      <span class="dk-cat-text"><b>${c.title}</b><small>${c.hint} · ${items.length} ${items.length > 10 ? 'ذكراً' : items.length > 2 ? 'أذكار' : items.length === 2 ? 'ذكران' : 'ذكر'}</small></span>
      ${status}<span class="tl-chev" aria-hidden="true">‹</span></button>`;
  }).join('');
  const s = adhkarData.source;
  return `
  <div class="topbar"><button class="circle-btn" data-tool-back aria-label="رجوع لأدوات الرحلة">›</button><span></span><span style="width:44px"></span></div>
  <h1 class="large-title">الأذكار</h1>
  <p class="subtitle">حصّن يومك بذكر الله</p>
  <div class="dk-list">${cards}</div>
  <p class="footnote">المصدر: كتاب «${esc(s.book)}» — ${esc(s.author)}.</p>`;
}

function adhkarCatTop() {
  return `<div class="topbar">
    <button class="circle-btn" data-adhkar-back aria-label="رجوع لقائمة الأذكار">›</button>
    <div class="dk-font" role="group" aria-label="أدوات القراءة">
      ${readModeHTML()}
      <button class="circle-btn sm" data-adhkar-font="-1" aria-label="تصغير الخط">ـأ</button>
      <button class="circle-btn sm" data-adhkar-font="1" aria-label="تكبير الخط">أ+</button>
    </div>
  </div>`;
}

/* ---------- وضع الصفحات: ذكر في كل صفحة، عدّاد دائري، وانتقال تلقائي عند الإتمام ---------- */
const DKP_R = 41, DKP_C = 2 * Math.PI * DKP_R;
function dkpCountHTML(it, left) {
  const done = it.repeat - left;
  return `<span class="dkp-ring"><svg viewBox="0 0 88 88" aria-hidden="true"><circle class="t" cx="44" cy="44" r="${DKP_R}"/>
      <circle class="b" cx="44" cy="44" r="${DKP_R}" stroke-dasharray="${DKP_C}" stroke-dashoffset="${DKP_C * (1 - done / it.repeat)}"/></svg>
    <b>${left === 0 ? '✓' : left}</b></span>`;
}
function dkpPageHTML(cat, it, left, i, label) {
  return `<section class="dkp-page${left === 0 ? ' fin' : ''}" data-dkp="${i}" data-dk="${it.id}">
    ${label ? `<small class="dkp-label">${esc(label)}</small>` : ''}
    <div class="dkp-body"><p class="dk-text">${dhikrTextHTML(it, cat)}</p></div>
    <div class="dkp-tap">
      <button class="dkp-count" data-dk-tap="${it.id}" aria-label="عدّ الذكر، المتبقي ${left} من ${it.repeat}">${dkpCountHTML(it, left)}</button>
      <small>${left === 0 ? 'أتممته — قلّب للذكر التالي' : it.repeat > 1 ? `اضغط للعدّ · ${it.repeat} مرات` : 'اضغط عند الإتمام'}</small>
      ${it.repeat >= 10 && left > 0 ? `<button class="link-btn dk-all" data-dk-all="${it.id}">إتمام</button>` : ''}
    </div>
  </section>`;
}
function renderAdhkarPages(cat) {
  const p = adhkarProgress(), groups = catGroups(cat);
  const all = groups.flatMap(g => g.items), done = all.filter(it => remainingFor(cat.id, it, p) === 0).length;
  let i = 0;
  const pages = groups.flatMap(g => g.items.map((it, j) => dkpPageHTML(cat, it, remainingFor(cat.id, it, p), i++, j === 0 ? g.label : ''))).join('');
  const endMsg = done === all.length
    ? '<div class="dk-finish"><b>تقبّل الله منك</b><span>أتممت الأذكار كلها.</span></div>'
    : '<div class="dk-finish"><b>بقي بعض الأذكار</b><span>قلّب للخلف لإكمال ما بقي، أو اضغط «إعادة» للبدء من جديد.</span></div>';
  return `${adhkarCatTop()}
  <div class="dkp-head"><b>${cat.title}</b><span id="dkCount">${done} / ${all.length}</span><button class="link-btn" data-adhkar-reset>إعادة</button></div>
  <div class="dkp-bar"><i id="dkBar" style="width:${all.length ? Math.round(done / all.length * 100) : 0}%"></i></div>
  <div class="dkp-pages" id="dkPages" style="--dk-fs:${FONT_SIZES[adhkarFont()] + 3}px">${pages}
    <section class="dkp-page dkp-end" data-dkp="${i}"><div class="dkp-body"><div id="dkFinish">${finishHTML(cat, done === all.length) || endMsg}</div></div></section>
  </div>
  <div class="dkp-foot"><button class="circle-btn sm" data-dkp-go="-1" aria-label="الذكر السابق">›</button><span id="dkpPos"></span><button class="circle-btn sm" data-dkp-go="1" aria-label="الذكر التالي">‹</button></div>`;
}
const dkpEl = () => document.getElementById('dkPages');
const dkpIndex = () => { const el = dkpEl(); return el ? Math.round(Math.abs(el.scrollLeft) / Math.max(1, el.clientWidth)) : 0; };
function dkpGo(i, smooth = true) {
  const el = dkpEl(); if (!el) return;
  i = Math.max(0, Math.min(el.children.length - 1, i));
  el.scrollTo({ left: -i * el.clientWidth, behavior: smooth ? 'smooth' : 'auto' });   // الاتجاه من اليمين لليسار
}
function dkpSync() {
  const el = dkpEl(), pos = document.getElementById('dkpPos'); if (!el || !pos) return;
  const i = dkpIndex(), n = el.children.length - 1;
  adhkarState.page = i;
  pos.textContent = i < n ? `${i + 1} من ${n}` : 'الختام';
}
// ارتفاع منطقة الصفحات = ما تبقّى من الشاشة فوق شريط التنقل
// أعلى الشريط السفلي العائم من موضعه الثابت (bottom) لا من مكانه المرئي، لأن حركة الشاشة قد تزيحه مؤقتاً
function tabbarTop() {
  const bar = document.querySelector('.tabbar');
  if (!bar || !bar.offsetHeight) return window.innerHeight - 10;
  return window.innerHeight - (parseFloat(getComputedStyle(bar).bottom) || 0) - bar.offsetHeight;
}
function dkpFit() {
  const el = dkpEl(); if (!el) return;
  const foot = document.querySelector('.dkp-foot');
  const limit = tabbarTop() - 10;   // الشريط السفلي عائم
  let top = 0;   // الموضع بلا أثر حركة الدخول (transform) حتى لا يُقاس الارتفاع خطأً أثناءها
  for (let n = el; n; n = n.offsetParent) top += n.offsetTop;
  el.style.height = Math.max(300, limit - (top - window.scrollY) - (foot ? foot.offsetHeight : 44)) + 'px';
}
window.addEventListener('resize', () => { if (view === 'tools' && toolState.open === 'adhkar') dkpFit(); });

function renderAdhkarCat(cat) {
  if (readMode() === 'pages') return renderAdhkarPages(cat);
  const p = adhkarProgress();
  const groups = catGroups(cat);
  const all = groups.flatMap(g => g.items);
  const done = all.filter(it => remainingFor(cat.id, it, p) === 0).length;
  const fs = FONT_SIZES[adhkarFont()];
  const body = groups.map(g => `
    ${g.label ? `<h2 class="dk-sec">${esc(g.label)}</h2>` : ''}
    ${g.items.map(it => adhkarCardHTML(cat, it, remainingFor(cat.id, it, p))).join('')}`).join('');
  return `
  ${adhkarCatTop()}
  <h1 class="large-title">${cat.title}</h1>
  <p class="subtitle">${cat.hint}${cat.ref ? ' · اختر ما تيسّر منها' : ''}</p>
  <div class="dk-progress" aria-hidden="${cat.ref ? 'true' : 'false'}">
    <div class="meter"><i id="dkBar" style="width:${all.length ? Math.round(done / all.length * 100) : 0}%"></i></div>
    <span id="dkCount">${done} / ${all.length}</span>
    <button class="link-btn" data-adhkar-reset>إعادة</button>
  </div>
  <div class="dk-items" style="--dk-fs:${fs}px">${body}</div>
  <div id="dkFinish">${finishHTML(cat, done === all.length)}</div>
  <p class="footnote">المصدر: كتاب «${esc(adhkarData.source.book)}». اضغط على الذكر لعدّه.</p>`;
}

function adhkarCardHTML(cat, it, left) {
  const fin = left === 0;
  return `<div class="dk-card${fin ? ' fin' : ''}" data-dk="${it.id}" role="button" tabindex="0"
      aria-label="ذكر، المتبقي ${left} من ${it.repeat}">
    <p class="dk-text">${dhikrTextHTML(it, cat)}</p>
    <div class="dk-foot">
      <span class="dk-count"><b>${left}</b>${it.repeat > 1 ? ` / ${it.repeat}` : ''}</span>
      ${it.repeat >= 10 && !fin ? `<button class="link-btn dk-all" data-dk-all="${it.id}">إتمام</button>` : ''}
      <span class="dk-check" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M3.5 8.5l3 3 6-7"/></svg></span>
    </div>
  </div>`;
}

// شريط الإتمام: للأذكار المتتبَّعة زر تسجيل في جدول اليوم
function finishHTML(cat, complete) {
  if (!complete || cat.ref) return '';
  const stamp = dkAutoStamp(cat);
  if (stamp) return stamp;
  if (cat.track === 'after') {
    const k = todayKey(), sug = suggestedPrayer();
    const opts = PRAYERS.filter(pid => trackable(AFTER_IDS[pid], k));
    if (!opts.length) return `<div class="dk-finish"><b>تقبّل الله منك</b><span>أتممت أذكار بعد الصلاة.</span></div>`;
    return `<div class="dk-finish"><b>تقبّل الله منك</b><span>بعد أي صلاة كانت؟ نسجّلها في جدول اليوم:</span>
      <div class="dk-prayers">${opts.map(pid => `<button class="${pid === sug ? 'primary' : 'btn-soft'}" data-adhkar-track="${AFTER_IDS[pid]}">${PRAYER_NAME[pid]}</button>`).join('')}</div></div>`;
  }
  const k = trackDay(cat);
  if (!trackable(cat.track, k)) return `<div class="dk-finish"><b>ما شاء الله، أتممت ${cat.title}</b><span>تقبّل الله منك.</span></div>`;
  return `<div class="dk-finish"><b>ما شاء الله، أتممت ${cat.title}</b>
    <span>${k !== todayKey() ? 'تُحسب لليوم السابق لأنها قبل الفجر.' : 'سجّلها في جدول اليوم بضغطة.'}</span>
    <button class="primary" data-adhkar-track="${cat.track}">سجّل في جدول اليوم</button></div>`;
}

/* ---------- التفاعل ---------- */
function updateCatProgress(cat) {
  const p = adhkarProgress(), all = catItems(cat);
  const done = all.filter(it => remainingFor(cat.id, it, p) === 0).length;
  const bar = document.getElementById('dkBar'), cnt = document.getElementById('dkCount'), fin = document.getElementById('dkFinish');
  if (bar) bar.style.width = `${all.length ? Math.round(done / all.length * 100) : 0}%`;
  if (cnt) cnt.textContent = `${done} / ${all.length}`;
  if (all.length && done === all.length) dkAutoLog(cat);
  if (fin) fin.innerHTML = finishHTML(cat, done === all.length);
}

// تحديث البطاقة في مكانها بلا render()
function setRemaining(cat, itemId, value) {
  const p = adhkarProgress();
  (p.cats[cat.id] || (p.cats[cat.id] = {}))[itemId] = value;
  saveAdhkarProgress(p);
  const it = catItems(cat).find(x => x.id === itemId);
  const card = document.querySelector(`.dk-card[data-dk="${itemId}"]`);
  if (card && it) card.outerHTML = adhkarCardHTML(cat, it, value);
  const page = document.querySelector(`.dkp-page[data-dk="${itemId}"]`);
  if (page && it) {
    const label = page.querySelector('.dkp-label'), idx = Number(page.dataset.dkp);
    page.outerHTML = dkpPageHTML(cat, it, value, idx, label ? label.textContent : '');
    if (value === 0) setTimeout(() => { if (dkpIndex() === idx) dkpGo(idx + 1); }, 480);
  }
  updateCatProgress(cat);
}

function tapDhikr(cat, itemId) {
  const it = catItems(cat).find(x => x.id === itemId);
  if (!it) return;
  const left = remainingFor(cat.id, it, adhkarProgress());
  if (left === 0) return;
  setRemaining(cat, itemId, left - 1);
  const canVibrate = navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive);
  if (canVibrate) navigator.vibrate(left - 1 === 0 ? 40 : 10);
}

document.addEventListener('click', e => {
  if (!(view === 'tools' && toolState.open === 'adhkar')) {
    // بطاقة «الآن» في صفحة الأدوات تفتح الفئة مباشرة
    const hero = e.target.closest('[data-adhkar-open]');
    if (hero) { e.stopImmediatePropagation(); adhkarState.cat = hero.dataset.adhkarOpen; openTool('adhkar'); }
    return;
  }
  const cat = adhkarState.cat && CAT_BY_ID[adhkarState.cat];
  const t = e.target;
  if (t.closest('[data-adhkar-cat]')) { adhkarState.cat = t.closest('[data-adhkar-cat]').dataset.adhkarCat; adhkarState.page = 0; render(); window.scrollTo(0, 0); return; }
  if (t.closest('[data-adhkar-back]')) { adhkarState.cat = null; render(); window.scrollTo(0, 0); return; }
  if (!cat) return;
  const rm = t.closest('[data-read-mode]');
  if (rm) {
    if (rm.dataset.readMode !== readMode()) {
      try { localStorage.setItem(READ_KEY, rm.dataset.readMode); } catch (err) { /* لا شيء */ }
      adhkarState.page = 0; render(); window.scrollTo(0, 0);
    }
    return;
  }
  const go = t.closest('[data-dkp-go]');
  if (go) { dkpGo(dkpIndex() + Number(go.dataset.dkpGo)); return; }
  const pg = t.closest('.dkp-page:not(.dkp-end)');
  if (pg && (t.closest('[data-dk-tap]') || !t.closest('button, a'))) { tapDhikr(cat, Number(pg.dataset.dk)); return; }
  const fontBtn = t.closest('[data-adhkar-font]');
  if (fontBtn) {
    const i = Math.max(0, Math.min(FONT_SIZES.length - 1, adhkarFont() + Number(fontBtn.dataset.adhkarFont)));
    try { localStorage.setItem(FONT_KEY, String(i)); } catch (err) { /* لا شيء */ }
    const box = document.querySelector('.dk-items');
    if (box) box.style.setProperty('--dk-fs', FONT_SIZES[i] + 'px');
    const pagesEl = dkpEl();
    if (pagesEl) pagesEl.style.setProperty('--dk-fs', FONT_SIZES[i] + 3 + 'px');
    return;
  }
  if (t.closest('[data-adhkar-reset]')) {
    adhkarState.page = 0;
    const p = adhkarProgress(); delete p.cats[cat.id]; saveAdhkarProgress(p);
    render(); return;
  }
  const all = t.closest('[data-dk-all]');
  if (all) { e.stopPropagation(); setRemaining(cat, Number(all.dataset.dkAll), 0); return; }
  const move = t.closest('[data-adhkar-move]');
  if (move) {
    const r = dkAuto[cat.id];
    if (r && !r.undone && trackable(move.dataset.adhkarMove, r.k)) {
      setVal(r.k, r.id, null); noteSrc(r.k, r.id, null);
      r.id = move.dataset.adhkarMove;
      setVal(r.k, r.id, 1); noteSrc(r.k, r.id, 'تلقائياً', FMT_TIME.format(new Date()));
      toast(`نُقلت إلى أذكار بعد ${PRAYER_NAME[afterPid(r.id)]}`);
    }
    updateCatProgress(cat);
    return;
  }
  const track = t.closest('[data-adhkar-track]');
  if (track) {
    const id = track.dataset.adhkarTrack, k = cat.track === 'sleep' ? trackDay(cat) : todayKey();
    if (trackable(id, k)) { setVal(k, id, 1); toast('سُجّلت في جدول اليوم — تقبّل الله منك'); }
    updateCatProgress(cat);
    return;
  }
  const card = t.closest('.dk-card');
  if (card) tapDhikr(cat, Number(card.dataset.dk));
}, true);

document.addEventListener('keydown', e => {
  if (view === 'tools' && toolState.open === 'adhkar' && dkpEl() && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
    e.preventDefault(); dkpGo(dkpIndex() + (e.key === 'ArrowLeft' ? 1 : -1)); return;
  }
  if (!(view === 'tools' && toolState.open === 'adhkar') || (e.key !== 'Enter' && e.key !== ' ')) return;
  const card = e.target.closest && e.target.closest('.dk-card');
  const cat = adhkarState.cat && CAT_BY_ID[adhkarState.cat];
  if (card && cat) { e.preventDefault(); tapDhikr(cat, Number(card.dataset.dk)); }
});

// تفعيل الأداة
Object.assign(TOOLS_BY_ID.adhkar, {
  ready: true,
  render: renderAdhkar,
  // ترك الأداة يعيدها لقائمة الفئات في المرة القادمة
  onRender: open => {
    if (!open) { adhkarState.loadError = false; adhkarState.cat = null; adhkarState.page = 0; return; }
    const el = dkpEl();
    if (el && !el.dataset.bound) {
      el.dataset.bound = '1';
      dkpFit();
      setTimeout(dkpFit, 520);   // بعد انتهاء حركة دخول الشاشة (تُزيح العناصر مؤقتاً)
      if (document.fonts) document.fonts.ready.then(dkpFit);   // خط المصحف للآيات قد يصل متأخراً
      dkpGo(adhkarState.page || 0, false);
      dkpSync();
      el.addEventListener('scroll', () => requestAnimationFrame(dkpSync), { passive: true });
    }
  },
});
