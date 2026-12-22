'use strict';
/*
 * رفيق — الدعاء
 * - أبواب الأدعية: من القرآن (نص مجمع الملك فهد وخطه)، ومن السنة والمناسبات (حصن المسلم) — النصوص كما هي حرفاً بحرف.
 * - أدعية الأنبياء عليهم السلام من القرآن، تُعرض الآية كاملة كما في المصحف.
 * - دعاء ليلة القدر ليس في حصن المسلم: مكتوب يدوياً مع مرجعه (موضَّح في البطاقة).
 * - زر نسخ لكل دعاء، وحجم الخط مشترك مع الأذكار.
 * - «بِمَ تشعر؟» في أعلى الصفحة: dua-mood.js.
 * يعتمد على: adhkar.js (FONT_SIZES, adhkarFont, FONT_KEY) و tools.js و app.js (render, esc, toast, view).
 */
const DUA_CATS = [
  { id: 'quran', title: 'أدعية من القرآن', hint: 'ربنا آتنا في الدنيا حسنة…', group: 'quran' },
  { id: 'sunnah', title: 'أدعية من السنة', hint: 'الاستغفار والتوبة وجوامع الدعاء', hisn: [129, 44, 92, 46, 82, 83, 53, 106] },
  { id: 'worry', title: 'أدعية الهم والكرب', hint: 'عند القلق والحزن والضيق', hisn: [34, 35] },
  { id: 'fear', title: 'أدعية الخوف من الناس', hint: 'لمن خاف ظلماً أو عدواً', hisn: [36, 37, 39] },
  { id: 'sick', title: 'أدعية المريض', hint: 'للمريض ومن أحس وجعاً', hisn: [49, 51, 124] },
  { id: 'dead', title: 'أدعية الميت', hint: 'من الاحتضار إلى ما بعد الدفن', hisn: [52, 54, 55, 56, 57, 58, 59] },
  { id: 'taysir', title: 'أدعية التيسير', hint: 'لمن استصعب عليه أمر', hisn: [43] },
  { id: 'travel', title: 'دعاء السفر', hint: 'من الخروج حتى الرجوع', hisn: [96, 97, 102, 103, 104, 105, 100, 101] },
  { id: 'ride', title: 'أدعية الركوب', hint: 'عند الركوب وإذا تعثّرت الدابة', hisn: [95, 99] },
  { id: 'majlis', title: 'كفارة المجلس', hint: 'في المجلس وعند القيام منه', hisn: [85, 84] },
  { id: 'married', title: 'أدعية للمتزوج', hint: 'التهنئة والدعاء للزوجين', hisn: [79, 80, 81] },
  { id: 'debt', title: 'أدعية قضاء الدين', hint: 'لقضاء الدين ولمن أقرضك', hisn: [41, 91] },
  { id: 'graves', title: 'دعاء زيارة القبور', hint: 'السلام على أهل الديار', hisn: [60] },
  { id: 'rain', title: 'دعاء نزول المطر', hint: 'عند المطر وبعده والاستسقاء', hisn: [64, 65, 63, 66] },
  { id: 'wind', title: 'دعاء الريح', hint: 'الريح والرعد', hisn: [61, 62] },
  { id: 'iftar', title: 'دعاء إفطار الصائم', hint: 'عند الإفطار وعند أهل بيت', hisn: [68, 73, 74] },
  { id: 'sneeze', title: 'دعاء العطاس', hint: 'للعاطس ومن يشمّته', hisn: [77, 78] },
  { id: 'arafah', title: 'دعاء يوم عرفة', hint: 'خير الدعاء', hisn: [119] },
  { id: 'qadr', title: 'دعاء ليلة القدر', hint: 'اللهم إنك عفو تحب العفو', manual: ['qadr'] },
  { id: 'offspring', title: 'دعاء الذرية الصالحة', hint: 'من دعاء الأنبياء والصالحين', group: 'offspring' },
];
const PROPHET_CATS = [
  ['adam', 'آدم'], ['nuh', 'نوح'], ['ibrahim', 'إبراهيم'], ['hud', 'هود'], ['lut', 'لوط'], ['yusuf', 'يوسف'],
  ['shuayb', 'شعيب'], ['musa', 'موسى'], ['ayyub', 'أيوب'], ['sulayman', 'سليمان'], ['zakariya', 'زكريا'],
  ['yaqub', 'يعقوب'], ['yunus', 'يونس'],
].map(([id, name]) => ({ id: 'p-' + id, title: `دعاء ${name} عليه السلام`, short: name, prophet: id }));
const DUA_BY_ID = Object.fromEntries([...DUA_CATS, ...PROPHET_CATS].map(c => [c.id, c]));
const HISN_LABEL = {
  34: 'الهم والحزن', 35: 'الكرب', 36: 'لقاء العدو وذي السلطان', 37: 'من خاف ظلم السلطان', 39: 'من خاف قوماً',
  49: 'للمريض عند عيادته', 51: 'المريض الذي يئس من حياته', 124: 'من أحس وجعاً في جسده',
  52: 'تلقين المحتضر', 54: 'عند إغماض الميت', 55: 'للميت في الصلاة عليه', 56: 'للفرط في الصلاة عليه',
  57: 'التعزية', 58: 'عند إدخال الميت القبر', 59: 'بعد دفن الميت', 43: 'من استصعب عليه أمر',
  96: 'دعاء السفر', 97: 'دخول القرية أو البلدة', 102: 'التكبير والتسبيح في السير', 103: 'المسافر إذا أسحر',
  104: 'إذا نزل منزلاً', 105: 'الرجوع من السفر', 100: 'المسافر للمقيم', 101: 'المقيم للمسافر',
  95: 'عند الركوب', 99: 'إذا تعثّرت الدابة', 85: 'كفارة المجلس', 84: 'ما يقال في المجلس',
  79: 'الدعاء للمتزوج', 80: 'المتزوج وشراء الدابة', 81: 'قبل إتيان الزوجة', 41: 'قضاء الدين',
  91: 'لمن أقرضك عند القضاء', 60: 'زيارة القبور', 64: 'إذا نزل المطر', 65: 'بعد نزول المطر',
  63: 'الاستسقاء', 66: 'الاستصحاء', 61: 'الريح', 62: 'الرعد', 68: 'عند الإفطار', 73: 'إذا أفطر عند أهل بيت',
  74: 'الصائم إذا حضر الطعام ولم يفطر', 77: 'العطاس', 78: 'إذا عطس غير المسلم فحمد الله', 119: 'يوم عرفة',
  129: 'الاستغفار والتوبة', 44: 'من أذنب ذنباً', 92: 'الخوف من الشرك', 46: 'حين يقع ما لا يرضاه',
  82: 'عند الغضب', 83: 'من رأى مبتلى', 53: 'من أصيب بمصيبة', 106: 'من أتاه أمر يسره أو يكرهه',
};

let duaData = null, duaLoading = null, duaError = false;
function loadDuas() {
  if (duaData) return Promise.resolve(duaData);
  if (duaLoading) return duaLoading;
  duaLoading = fetch('data/duas.json?v=3').then(r => (r.ok ? r.json() : Promise.reject(r.status)))
    .then(d => { duaData = d; return d; })
    .catch(e => { duaLoading = null; throw e; });
  return duaLoading;
}
const duaState = { cat: null, page: 0 };
pagerReset.dua = () => { duaState.page = 0; };

/* ---------- البطاقات ---------- */

function verseCardHTML(key) {
  const v = duaData.verses[key];
  return `<div class="dk-card rq-quran du-card" data-copy-key="v:${key}">
    <div class="rq-head"><b>سورة ${esc(v.surah)}</b><small>الآية ${AR_NUM(v.n)}</small></div>
    <p class="dk-text rq-text">${esc(v.text)} <span class="qn" aria-label="آية ${v.n}">${AR_NUM(v.n)}</span></p>
    <div class="dk-foot"><button class="link-btn du-copy" data-du-copy="v:${key}">${COPY_ICON}نسخ</button><button class="link-btn du-share" data-du-share="v:${key}">${SHARE_IC}مشاركة</button></div>
  </div>`;
}
function hisnCardHTML(it) {
  return `<div class="dk-card du-card">
    <p class="dk-text">${quranInlineHTML(it.text, it.q)}</p>
    <div class="dk-foot">${it.repeat > 1 ? `<span class="dk-count">${AR_NUM(it.repeat)} مرات</span>` : ''}
      <button class="link-btn du-copy" data-du-copy="h:${it.id}">${COPY_ICON}نسخ</button><button class="link-btn du-share" data-du-share="h:${it.id}">${SHARE_IC}مشاركة</button></div>
  </div>`;
}
function manualCardHTML(id) {
  const m = duaData.manual[id];
  return `<div class="dk-card du-card">
    <p class="dk-text">${esc(m.text)}</p>
    <p class="du-ref">${esc(m.ref)}</p>
    <div class="dk-foot"><button class="link-btn du-copy" data-du-copy="m:${id}">${COPY_ICON}نسخ</button><button class="link-btn du-share" data-du-share="m:${id}">${SHARE_IC}مشاركة</button></div>
  </div>`;
}
function copyTextFor(key) {
  const [type, id] = [key.slice(0, 1), key.slice(2)];
  if (type === 'v') { const v = duaData.verses[id]; return v ? `${v.text} ﴿${AR_NUM(v.n)}﴾ [${v.surah}]` : ''; }
  if (type === 'm') return duaData.manual[id] ? duaData.manual[id].text : '';
  for (const sec of Object.values(duaData.hisn)) { const it = sec.items.find(x => String(x.id) === id); if (it) return it.text; }
  return '';
}

// مشاركة كصورة (share.js): آية الدعاء ببطاقة الآية في المصحف، وغيرها ببطاقة الذكر
const duaHisnLabel = sid => HISN_LABEL[sid] || duaData.hisn[String(sid)].title;
function duaShare(key) {
  const [type, id] = [key.slice(0, 1), key.slice(2)];
  const cat = duaState.cat && DUA_BY_ID[duaState.cat];
  const title = cat ? cat.title : 'دعاء';
  if (type === 'v') {
    const v = duaData.verses[id];
    if (v) loadQuran().then(() => shOpenAyah(v.s, v.n)).catch(() => toast('تعذّر تحميل المصحف — تحقق من الاتصال'));
    return;
  }
  if (type === 'm') { const m = duaData.manual[id]; if (m) shOpenDhikr(m.text, title, m.ref); return; }
  for (const [sid, sec] of Object.entries(duaData.hisn)) {
    const it = sec.items.find(x => String(x.id) === id);
    if (it) { shOpenDhikr(it.text, cat ? title : duaHisnLabel(sid)); return; }
  }
}

/* ---------- الشاشات ---------- */
function duaTop(back, reading) {
  return `<div class="topbar">
    <button class="circle-btn" ${back} aria-label="رجوع">›</button>
    ${duaData ? `<div class="dk-font" role="group" aria-label="أدوات القراءة">${reading ? readModeHTML() : ''}
      <button class="circle-btn sm" data-du-font="-1" aria-label="تصغير الخط">ـأ</button>
      <button class="circle-btn sm" data-du-font="1" aria-label="تكبير الخط">أ+</button></div>` : '<span style="width:44px"></span>'}
  </div>`;
}

function renderDua() {
  if (!duaData) {
    loadDuas().then(() => { if (view === 'tools' && toolState.open === 'dua') render(); })
      .catch(() => { duaError = true; if (view === 'tools' && toolState.open === 'dua') render(); });
    return `${duaTop('data-tool-back')}<h1 class="large-title">الدعاء</h1>
      <p class="subtitle">${duaError ? 'تعذّر تحميل الأدعية الآن. تحقق من الاتصال وحاول مرة أخرى.' : 'جارٍ التحميل…'}</p>`;
  }
  const cat = duaState.cat && DUA_BY_ID[duaState.cat];
  return cat ? renderDuaCat(cat) : renderDuaHome();
}

function renderDuaHome() {
  const row = c => `<button class="dk-cat" data-du-cat="${c.id}" aria-label="${c.title}">
      <span class="dk-cat-text"><b>${c.title}</b><small>${esc(c.hint || '')}</small></span>
      <span class="tl-chev" aria-hidden="true">‹</span></button>`;
  const prophets = PROPHET_CATS.map(c => {
    const n = duaData.groups.prophets[c.prophet].length;
    return `<button class="du-prophet" data-du-cat="${c.id}" aria-label="${c.title}">
      <b>${c.short}</b><small>عليه السلام</small><span>${n === 1 ? 'آية واحدة' : n === 2 ? 'آيتان' : `${AR_NUM(n)} آيات`}</span></button>`;
  }).join('');
  return `${duaTop('data-tool-back')}
  <h1 class="large-title">الدعاء</h1>
  <p class="subtitle">من القرآن الكريم والسنة النبوية</p>
  ${moodSearchHTML()}
  <div id="duBrowse"${moodOn() ? ' hidden' : ''}>
  <h2 class="dk-sec">أبواب الدعاء</h2>
  <div class="dk-list du-list">${DUA_CATS.map(row).join('')}</div>
  <h2 class="dk-sec">أدعية الأنبياء عليهم السلام</h2>
  <div class="du-prophets">${prophets}</div>
  </div>
  <p class="footnote">${esc(duaData.source.quran)} — <a href="${duaData.source.quranLink}" target="_blank" rel="noopener">qurancomplex.gov.sa</a><br>
    وأدعية السنة من كتاب «${esc(duaData.source.hisn)}».</p>`;
}

function renderDuaCat(cat) {
  const fs = FONT_SIZES[adhkarFont()];
  let body = '';
  if (cat.group) body = duaData.groups[cat.group].map(verseCardHTML).join('');
  else if (cat.prophet) body = duaData.groups.prophets[cat.prophet].map(verseCardHTML).join('');
  else if (cat.manual) body = cat.manual.map(manualCardHTML).join('');
  else body = cat.hisn.map(sid => {
    const sec = duaData.hisn[String(sid)];
    return `${cat.hisn.length > 1 ? `<h3 class="rq-sub">${esc(duaHisnLabel(sid))}</h3>` : ''}${sec.items.map(hisnCardHTML).join('')}`;
  }).join('');
  const src = cat.hisn ? `من كتاب «${esc(duaData.source.hisn)}».`
    : cat.manual ? 'هذا الدعاء ليس في «حصن المسلم»، ونصه مكتوب مع مرجعه.'
    : `${esc(duaData.source.quran)} — <a href="${duaData.source.quranLink}" target="_blank" rel="noopener">qurancomplex.gov.sa</a>`;
  // وضع الصفحات: كل دعاء في صفحة (مع اسم الباب أعلى أول دعاء منه)
  let pagesView = '';
  if (readMode() === 'pages') {
    let pages;
    if (cat.group) pages = duaData.groups[cat.group].map(k => ({ html: verseCardHTML(k) }));
    else if (cat.prophet) pages = duaData.groups.prophets[cat.prophet].map(k => ({ html: verseCardHTML(k) }));
    else if (cat.manual) pages = cat.manual.map(id => ({ html: manualCardHTML(id) }));
    else pages = cat.hisn.flatMap(sid => {
      const sec = duaData.hisn[String(sid)];
      return sec.items.map((it, j) => ({ html: hisnCardHTML(it), label: cat.hisn.length > 1 && j === 0 ? duaHisnLabel(sid) : '' }));
    });
    pagesView = pagerHTML(pages, { fs: fs + 3 });
  }
  return `${duaTop('data-du-back', true)}
  <h1 class="${pagesView ? 'pg-title' : 'large-title'}">${cat.title}</h1>
  ${pagesView ? '' : cat.prophet ? '<p class="subtitle">من القرآن الكريم — الآية كاملة كما في المصحف</p>' : `<p class="subtitle">${esc(cat.hint || '')}</p>`}
  ${pagesView || `<div class="dk-items" style="--dk-fs:${fs}px">${body}</div>`}
  <p class="footnote">${src}</p>`;
}

/* ---------- التفاعل ---------- */
onToolClick('dua', e => {
  if (!duaData) return;
  const t = e.target;
  if (moodClick(t)) return;
  const c = t.closest('[data-du-cat]');
  if (c) { duaState.cat = c.dataset.duCat; duaState.page = 0; render(); window.scrollTo(0, 0); return; }
  if (t.closest('[data-du-back]')) { duaState.cat = null; render(); window.scrollTo(0, 0); return; }
  const f = t.closest('[data-du-font]');
  if (f) {
    const i = Math.max(0, Math.min(FONT_SIZES.length - 1, adhkarFont() + Number(f.dataset.duFont)));
    try { localStorage.setItem(FONT_KEY, String(i)); } catch (err) { /* لا شيء */ }
    const box = document.querySelector('.dk-items');
    if (box) box.style.setProperty('--dk-fs', FONT_SIZES[i] + 'px');
    const pg = pgEl(); if (pg) pg.style.setProperty('--dk-fs', FONT_SIZES[i] + 3 + 'px');
    return;
  }
  const sh = t.closest('[data-du-share]');
  if (sh) { duaShare(sh.dataset.duShare); return; }
  const cp = t.closest('[data-du-copy]');
  if (cp) {
    const text = copyTextFor(cp.dataset.duCopy);
    if (!text) return;
    copyText(text, 'نُسخ الدعاء');
  }
});

// تفعيل الأداة
Object.assign(TOOLS_BY_ID.dua, {
  ready: true,
  render: renderDua,
  onRender: open => { if (!open) { duaError = false; moodReset(); duaState.cat = null; duaState.page = 0; return; } pagerMount(duaState); },
});
