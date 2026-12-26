'use strict';
/*
 * رفيق — أدوات الرحلة: زاد المسلم في رحلته (الأذكار، الدعاء، القرآن، القبلة، أقرب مسجد، الرقية، المكتبة...)
 * هذه الصفحة هي المدخل؛ كل أداة تُبنى لاحقاً وتُفعَّل بوضع ready: true وتعريف open().
 * يعتمد على من app.js: S, render, toast, esc, view, fmt, hijriText, FMT_TIME, todayKey, addDays,
 * prayerTimeline, prayerTimesFor, PRAYERS, userLocation.
 */
const TOOL_ICONS = {
  adhkar: '<path d="M15.5 4.5a7.5 7.5 0 1 0 4 12.8A6 6 0 0 1 15.5 4.5Z"/><path d="M18.5 4v2.4M17.3 5.2h2.4"/>',
  dua: '<path d="M7 21v-3.5L4.5 14V8.5a1.4 1.4 0 0 1 2.8 0V12"/><path d="M17 21v-3.5l2.5-3.5V8.5a1.4 1.4 0 0 0-2.8 0V12"/><path d="M7.3 12 10 5.6a1.3 1.3 0 0 1 2.4 1L11 12"/><path d="M16.7 12 14 5.6"/>',
  quran: '<path d="M12 6.5C10 5 7 4.5 4 5v14c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5Z"/><path d="M12 6.5v14"/>',
  // سجادة صلاة بمحراب
  // مذياع
  radio: '<rect x="3.5" y="9" width="17" height="11" rx="2.5"/><path d="M7 9 16.5 4"/><circle cx="15.5" cy="14.5" r="2.5"/><path d="M7 13h3M7 16.5h3"/>',
  nawafil: '<path d="M6 21V8.5a6 6 0 0 1 12 0V21z"/><path d="M9.5 21v-7a2.5 2.5 0 0 1 5 0v7"/><path d="M4 21h16"/>',
  tasbeeh: '<circle cx="12" cy="9.5" r="5.5"/><path d="M12 15v3"/><circle cx="12" cy="20" r="1.4"/><circle cx="12" cy="4" r=".6" fill="currentColor"/>',
  qibla: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
  mosque: '<path d="M3 21h18"/><path d="M6 21v-6.5a6 6 0 0 1 12 0V21"/><path d="M12 3.5v4"/><path d="M10 21v-3a2 2 0 0 1 4 0v3"/>',
  times: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
  ruqyah: '<path d="M12 3 19 6v5.5c0 4.6-3 7.8-7 9.5-4-1.7-7-4.9-7-9.5V6z"/><path d="m9 12 2 2 4-4"/>',
  noorania: '<path d="M4 14.5c0 3 3.4 4.5 8 4.5s8-1.7 8-5.5"/><path d="M12 4.5 8.5 6.7"/><path d="M12 22.6h.01"/>',
  library: '<rect x="4" y="4" width="4" height="16" rx="1"/><rect x="10" y="4" width="4" height="16" rx="1"/><path d="m15.8 5.4 3.4-.9 2.9 14.7-3.4.9z"/>',
  // نجمة إسلامية ثمانية (مربعان متداخلان) — زخرفة مألوفة في الفن الإسلامي
  names: '<rect x="6" y="6" width="12" height="12" rx="1"/><rect x="6" y="6" width="12" height="12" rx="1" transform="rotate(45 12 12)"/><circle cx="12" cy="12" r="2.3"/>',
  nawawi: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 7.5h6M9 11.5h6M9 15.5h4"/>',
  manasik: '<path d="M12 3 20 7.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5 12 12l8-4.5M12 12v9"/><path d="M4 10.5l8 4.5 8-4.5"/>',
  ramadan: '<path d="M12 2.5v3M9 5.5h6l1.5 3h-9z"/><path d="M7.5 8.5h9V17l-2 3.5h-5l-2-3.5z"/><path d="M12 11.5v5"/>',
  hijri: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M8 3v4M16 3v4M4 10h16"/><path d="M13.6 12.8a2.7 2.7 0 1 0 1.4 4.9 2.2 2.2 0 0 1-1.4-4.9Z"/>',
  zakat: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8.5 7h7"/><path d="M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01"/>',
};

// المجموعات والأدوات — ready: false تعني «قريباً»
const TOOL_GROUPS = [
  { name: 'العبادة اليومية', tools: [
    { id: 'ramadan', name: 'رمضان' },
    { id: 'adhkar', name: 'الأذكار' },
    { id: 'dua', name: 'الدعاء' },
    { id: 'quran', name: 'القرآن الكريم' },
    { id: 'tasbeeh', name: 'المسبحة' },
    { id: 'nawafil', name: 'النوافل' },
    { id: 'radio', name: 'إذاعات القرآن' },
  ]},
  { name: 'الصلاة والمكان', tools: [
    { id: 'qibla', name: 'القبلة' },
    { id: 'mosque', name: 'أقرب مسجد' },
    { id: 'times', name: 'مواقيت الصلاة' },
  ]},
  { name: 'الحج والعمرة', tools: [
    { id: 'manasik', name: 'العمرة والحج' },
  ]},
  { name: 'التحصين', tools: [
    { id: 'ruqyah', name: 'الرقية الشرعية' },
  ]},
  { name: 'العلم والسيرة', tools: [
    { id: 'noorania', name: 'القاعدة النورانية' },   // مخفية حتى يكتمل صوتها (noorania.js: NOORANIA_LIVE)
    { id: 'library', name: 'مكتبة السيرة والصحابة' },
    { id: 'names', name: 'أسماء الله الحسنى' },
    { id: 'nawawi', name: 'الأربعون النووية' },
  ]},
  { name: 'أدوات مساعدة', tools: [
    { id: 'hijri', name: 'التقويم الهجري' },
    { id: 'zakat', name: 'حاسبة الزكاة' },
  ]},
];
const TOOLS_BY_ID = Object.fromEntries(TOOL_GROUPS.flatMap(g => g.tools).map(t => [t.id, t]));

/* ---------- فتح الأداة: شاشة داخل تبويب الأدوات ----------
 * الأداة الجاهزة تعرّف: ready: true، و render() لشاشتها، و onRender(open) اختيارياً
 * (مثلاً لتشغيل الحساسات وإيقافها). الضغط على أي تبويب يُغلق الأداة المفتوحة.
 */
const toolState = { open: null };
// عدد مرات فتح كل أداة على هذا الجهاز: يرتّب اختصارات «أدواتك» في شاشة اليوم
const TOOL_USE_KEY = 'rafiq.toolUse';
const TOOL_DEFAULT_ORDER = ['adhkar', 'quran', 'tasbeeh', 'qibla', 'dua', 'times', 'nawafil', 'radio', 'manasik', 'ruqyah', 'mosque', 'nawawi', 'names', 'library', 'hijri', 'zakat', 'ramadan'];
function toolUse() { try { return JSON.parse(localStorage.getItem(TOOL_USE_KEY)) || {}; } catch (e) { return {}; } }
function topTools(n) {
  const use = toolUse();
  return TOOL_DEFAULT_ORDER.filter(id => TOOLS_BY_ID[id] && TOOLS_BY_ID[id].ready)
    .sort((a, b) => (use[b] || 0) - (use[a] || 0) || TOOL_DEFAULT_ORDER.indexOf(a) - TOOL_DEFAULT_ORDER.indexOf(b))
    .slice(0, n);
}
// أدوات تقرأ بياناتها من ملف: ننتظر البيانات قبل فتح الصفحة (من الذاكرة المؤقتة تكفي أجزاء من الثانية)
// حتى تظهر كاملة مرة واحدة، بدل صفحة «جارٍ التحميل» قصيرة ثم قفزة المحتوى
const TOOL_DATA = { adhkar: 'loadAdhkar', dua: 'loadDuas', quran: 'loadQuran', nawafil: 'loadNawafil', manasik: 'loadManasik',
  ruqyah: 'loadRuqyah', library: 'loadSeerah', names: 'loadNames', nawawi: 'loadNawawi', ramadan: 'loadDuas', noorania: 'loadNoorania' };
const TOOL_WAIT_MS = 350;   // بعدها تُفتح الصفحة بحال التحميل كما كانت
function openTool(id) {
  try { const u = toolUse(); u[id] = (u[id] || 0) + 1; localStorage.setItem(TOOL_USE_KEY, JSON.stringify(u)); } catch (e) { /* لا شيء */ }
  const token = openTool.token = {};
  const show = () => {
    if (openTool.token !== token || view !== 'tools') return;   // تنقّل المستخدم إلى غيرها أثناء الانتظار
    toolState.open = id;
    render();
    window.scrollTo(0, 0);
  };
  const load = typeof window[TOOL_DATA[id]] === 'function' ? window[TOOL_DATA[id]] : null;
  if (!load) { show(); return; }
  Promise.race([Promise.resolve().then(load).catch(() => {}), new Promise(r => setTimeout(r, TOOL_WAIT_MS))]).then(show);
}
function closeTool() {
  toolState.open = null;
  render();
  window.scrollTo(0, 0);
}

/* ---------- نقطة «جديد» على الأيقونة حتى أول زيارة (على هذا الجهاز) ---------- */
const TOOLS_SEEN_KEY = 'rafiq.toolsSeen';
function toolsSeen() {
  try { return localStorage.getItem(TOOLS_SEEN_KEY) === '1'; } catch (e) { return true; }
}
function markToolsSeen() {
  try { localStorage.setItem(TOOLS_SEEN_KEY, '1'); } catch (e) { /* لا شيء */ }
}
// يُستدعى بعد كل render(): نقطة «جديد»، وتشغيل/إيقاف ما تحتاجه الأداة المفتوحة
function syncToolsDot() {
  const tab = document.querySelector('.tab[data-view="tools"]');
  if (tab) {
    if (view === 'tools') markToolsSeen();
    tab.classList.toggle('has-dot', !toolsSeen());
  }
  for (const t of Object.values(TOOLS_BY_ID)) {
    if (typeof t.onRender === 'function') t.onRender(!!S.session && view === 'tools' && toolState.open === t.id);
  }
}

/* ---------- الصفحة ---------- */
const TOOL_DESC = {
  adhkar: 'الصباح والمساء والنوم وبعد الصلاة',
  dua: 'أدعية من القرآن والسنة',
  quran: 'المصحف كاملاً، وتابع وردك',
  tasbeeh: 'عدّاد للتسبيح والاستغفار',
  radio: 'إذاعات الدول العربية وإذاعات القرّاء',
  nawafil: 'الرواتب والضحى وقيام الليل والوتر',
  mosque: 'المساجد القريبة منك',
  manasik: 'المناسك خطوة بخطوة بالرسم والدليل',
  ruqyah: 'آيات وأدعية الرقية من القرآن والسنة',
  library: 'سيرة النبي ﷺ وقصص الصحابة',
  names: 'تسعة وتسعون اسماً بمعانيها',
  nawawi: 'اثنان وأربعون حديثاً جامعاً',
  zakat: 'احسب زكاة مالك وذهبك',
};
const toolIcon = id => `<svg viewBox="0 0 24 24" aria-hidden="true">${TOOL_ICONS[id] || ''}</svg>`;
const soonTag = t => (t.ready ? '' : '<small class="tl-soon">قريباً</small>');
const ariaOf = t => `${t.name}${t.ready ? '' : ' — قريباً'}`;

// اتجاه القبلة من موقع المستخدم (درجات من الشمال باتجاه عقارب الساعة)
function qiblaBearing(lat, lng) {
  const rad = d => d * Math.PI / 180, K = { lat: 21.4225, lng: 39.8262 };
  const dl = rad(K.lng - lng), p1 = rad(lat), p2 = rad(K.lat);
  const b = Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl));
  return (b * 180 / Math.PI + 360) % 360;
}
const COMPASS_NAMES = ['الشمال', 'الشمال الشرقي', 'الشرق', 'الجنوب الشرقي', 'الجنوب', 'الجنوب الغربي', 'الغرب', 'الشمال الغربي'];

// الصلاة القادمة ووقتها
function nextPrayerInfo() {
  const k = todayKey(), tl = prayerTimeline(k);
  const names = { ...PRAYER_NAMES, dhuhr: prayerName('dhuhr', k) };
  const nx = (tl.rail || PRAYERS).find(pid => pid !== 'duha' && (tl.state[pid] === 'up' || tl.state[pid] === 'next'));
  if (nx && tl.times[nx]) return { name: names[nx], time: prayerClock(tl.times[nx]) };
  const tm = prayerTimesFor(addDays(k, 1));
  return tm ? { name: 'الفجر غداً', time: prayerClock(tm.fajr) } : null;
}

// بطاقة «الآن»: ما يناسب هذا الوقت من اليوم، ما لم يُسجَّل بعد في جدول اليوم
// (أذكار المساء مثلاً تختفي بعد إتمامها من أداة الأذكار أو تسجيلها يدوياً، ويحلّ محلها ما بعدها)
function toolsMoment() {
  const now = new Date(), k = todayKey(), pt = prayerTimesFor(k), v = getDay(k).v;
  const done = id => {
    const it = BY_ID[id];
    if (!it || !visibleOn(it, k)) return false;
    if (it.type === 'pages') return (Number(v[id]) || 0) >= (Number(S.settings.quranTarget) || 1);
    return !!v[id];
  };
  const picks = [];
  if (now.getDay() === 5 && (!pt || now < pt.maghrib)) {
    picks.push({ tool: 'quran', surah: 18, icon: 'quran', kicker: 'يوم الجمعة', title: 'سورة الكهف', body: 'ونور ما بين الجمعتين، والإكثار من الصلاة على النبي ﷺ.' });
  }
  if (pt && now >= pt.fajr && now < pt.dhuhr && !done('morning')) {
    picks.push({ tool: 'adhkar', cat: 'morning', icon: 'adhkar', kicker: 'الآن', title: 'أذكار الصباح', body: 'خمس دقائق تحفظ يومك بإذن الله.' });
  }
  if (pt && now >= pt.asr && now < pt.maghrib && !done('evening')) {
    picks.push({ tool: 'adhkar', cat: 'evening', icon: 'adhkar', kicker: 'الآن', title: 'أذكار المساء', body: 'قبل غروب الشمس، حصّن مساءك.' });
  }
  if (pt && (now >= pt.isha || now < pt.fajr) && !done('sleep')) {
    picks.push({ tool: 'adhkar', cat: 'sleep', icon: 'adhkar', kicker: 'قبل النوم', title: 'أذكار النوم', body: 'واختم ليلتك بسورة الملك.' });
  }
  if (!done('quran')) picks.push({ tool: 'quran', icon: 'quran', kicker: 'وقت مبارك', title: 'وردك من القرآن', body: 'صفحتان تقرّبك، ولو قليلاً كل يوم.' });
  picks.push({ tool: 'tasbeeh', icon: 'tasbeeh', kicker: 'وقت مبارك', title: 'سبّح الله', body: 'ألا بذكر الله تطمئن القلوب.' });
  return picks[0];
}

function renderTools() {
  const T = TOOLS_BY_ID;
  const opened = toolState.open && T[toolState.open];
  if (opened && typeof opened.render === 'function') return opened.render();
  toolState.open = null;
  const m = toolsMoment();

  // القبلة
  const loc = userLocation();
  const qb = qiblaBearing(loc.lat, loc.lng);
  const qDir = COMPASS_NAMES[Math.round(qb / 45) % 8];
  const np = nextPrayerInfo();

  const card = (id, extra = '') => {
    const t = T[id];
    return `<button class="tl-card" data-tool="${id}" aria-label="${ariaOf(t)}">
      <span class="tl-ic">${toolIcon(id)}</span>${soonTag(t)}
      <b class="tl-name">${t.name}</b>
      <span class="tl-desc">${extra || TOOL_DESC[id] || ''}</span></button>`;
  };
  const row = id => {
    const t = T[id];
    return `<button class="tl-row" data-tool="${id}" aria-label="${ariaOf(t)}">
      <span class="tl-ic sm">${toolIcon(id)}</span>
      <span class="tl-row-text"><b>${t.name}</b><small>${TOOL_DESC[id] || ''}</small></span>
      ${t.ready ? '<span class="tl-chev" aria-hidden="true">‹</span>' : '<small class="tl-soon inline">قريباً</small>'}</button>`;
  };

  return `
  <h1 class="page-title">أدوات الرحلة</h1>
  <p class="subtitle tools-sub">زادك في رحلتك إلى الله</p>

  <button class="tl-hero" data-tool="${m.tool}"${m.cat ? ` data-adhkar-open="${m.cat}"` : ''}${m.surah ? ` data-quran-surah="${m.surah}"` : ''} aria-label="${m.title}">
    <span class="tl-hero-ic">${toolIcon(m.icon)}</span>
    <span class="tl-hero-text"><small>${m.kicker}</small><b>${m.title}</b><span>${m.body}</span></span>
    <span class="tl-hero-go">ابدأ</span>
  </button>

  <section class="tools-group"><h2>العبادة اليومية</h2>
    ${ramadanToolCard()}
    <div class="tl-quad">${card('adhkar')}${card('dua')}${card('quran')}${card('tasbeeh')}${card('nawafil')}${card('radio', `<span id="tlRadioNow">${typeof rdNowText === 'function' ? esc(rdNowText()) : TOOL_DESC.radio}</span>`)}</div>
  </section>

  <section class="tools-group"><h2>الصلاة والمكان</h2>
    <button class="tl-wide tl-qibla" data-tool="qibla" aria-label="${ariaOf(T.qibla)}: ${Math.round(qb)} درجة">
      <span class="tl-compass" aria-hidden="true">
        <svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="29" class="c-ring"/>
          <text x="32" y="12" class="c-n">ش</text>
          <g transform="rotate(${qb.toFixed(1)} 32 32)"><path d="M32 10 37 32H27z" class="c-needle"/><path d="M32 54 37 32H27z" class="c-tail"/></g>
          <circle cx="32" cy="32" r="3.2" class="c-hub"/></svg>
      </span>
      <span class="tl-wide-text">${soonTag(T.qibla)}<b>القبلة</b>
        <span class="tl-big">${Math.round(qb)}°</span>
        <small>نحو ${qDir} · من ${esc(loc.label)}</small></span>
    </button>
    <div class="tl-pair">
      ${card('mosque')}
      ${card('times', np ? `القادمة: <b>${np.name}</b> ${np.time}` : 'حسب موقعك')}
    </div>
  </section>

  <section class="tools-group"><h2>الحج والعمرة</h2>
    <button class="tl-wide" data-tool="manasik" aria-label="${ariaOf(T.manasik)}">
      <span class="tl-ic lg">${toolIcon('manasik')}</span>
      <span class="tl-wide-text">${soonTag(T.manasik)}<b>العمرة والحج</b><small>${TOOL_DESC.manasik}</small></span>
    </button>
  </section>

  <section class="tools-group"><h2>التحصين</h2>
    <button class="tl-wide" data-tool="ruqyah" aria-label="${ariaOf(T.ruqyah)}">
      <span class="tl-ic lg">${toolIcon('ruqyah')}</span>
      <span class="tl-wide-text">${soonTag(T.ruqyah)}<b>الرقية الشرعية</b><small>${TOOL_DESC.ruqyah}</small></span>
    </button>
  </section>

  <section class="tools-group"><h2>العلم والسيرة</h2>
    <div class="tl-list">${nooraniaRow()}${row('library')}${row('names')}${row('nawawi')}</div>
  </section>

  <section class="tools-group"><h2>أدوات مساعدة</h2>
    <div class="tl-pair">
      ${card('hijri', esc(hijriText(todayKey())))}
      ${card('zakat')}
    </div>
  </section>

  <p class="footnote">الأدوات تُضاف تباعاً بإذن الله.</p>`;
}

document.addEventListener('click', e => {
  if (e.target.closest('[data-tool-back]')) { closeTool(); return; }
  const tile = e.target.closest('[data-tool]');
  if (!tile) return;
  const t = TOOLS_BY_ID[tile.dataset.tool];
  if (!t) return;
  if (t.ready && typeof t.render === 'function') { openTool(t.id); return; }
  toast(`${t.name} — قريباً بإذن الله`);
});

// النقطة تظهر من أول تحميل
syncToolsDot();

/* ---------- موجّه النقرات للأدوات ----------
 * كل أداة تسجّل معالج نقراتها: onToolClick('dua', e => {...})، فيُستدعى فقط والأداة مفتوحة،
 * بدل أن يستمع كل ملف للصفحة كلها ويفحص بنفسه أي شاشة ظاهرة.
 * المستمع الواحد يُسجَّل بعد تحميل كل السكربتات، فيبقى ترتيب التنفيذ كما كان (بعد المستمعين العامين).
 */
const TOOL_CLICK = {};
function onToolClick(id, fn) { (TOOL_CLICK[id] || (TOOL_CLICK[id] = [])).push(fn); }
function toolClickRoute(e) {
  if (view !== 'tools' || !toolState.open) return;
  for (const fn of TOOL_CLICK[toolState.open] || []) fn(e);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => document.addEventListener('click', toolClickRoute), { once: true });
else document.addEventListener('click', toolClickRoute);
