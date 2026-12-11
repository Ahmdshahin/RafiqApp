'use strict';
/*
 * رفيق — النوافل: صلوات التطوع (الرواتب، الضحى، قيام الليل، الوتر، تحية المسجد...)
 * - لكل نافلة: حكمها، وقتها، عدد ركعاتها، كيفيتها باختصار، وأحاديث فضلها بنصها من المصدر مع التخريج.
 * - نصوص الأحاديث منقولة كما هي من hadith-api (data/nawafil.json)؛ الشرح مختصر للتعريف.
 * يعتمد على: adhkar.js (FONT_SIZES, adhkarFont, FONT_KEY) و dua.js (COPY_ICON, AR_NUM) و tools.js و app.js.
 */
let nfData = null, nfLoading = null, nfError = false;
function loadNawafil() {
  if (nfData) return Promise.resolve(nfData);
  if (nfLoading) return nfLoading;
  nfLoading = fetch('data/nawafil.json?v=2').then(r => (r.ok ? r.json() : Promise.reject(r.status)))
    .then(d => { nfData = d; return d; })
    .catch(e => { nfLoading = null; throw e; });
  return nfLoading;
}
const nfState = { id: null };
// النوافل التي يتابعها جدول اليوم (معرّفات بنود app.js)
const NF_TRACK = {
  rawatib: ['fajr_sunnah', 'dhuhr_pre', 'dhuhr_post', 'maghrib_post', 'isha_post'],
  fajr: ['fajr_sunnah'], duha: ['duha'], layl: ['qiyam'], witr: ['witr'], ramadan: ['taraweeh'],
};
// بنود اليوم الظاهرة في جدولك لهذه النافلة، مع حالتها
function nfToday(id) {
  const k = todayKey(), day = getDay(k);
  // يوم الجمعة ليس قبلها سنة راتبة (نافلة قبل الجمعة خارج النسبة)
  return (NF_TRACK[id] || []).map(i => BY_ID[i]).filter(it => it && visibleOn(it, k) && applicable(it, day, k) && counts(it, k, day))
    .map(it => ({ it, done: isDone(it, day.v[it.id]) }));
}
const nfDoneToday = id => { const t = nfToday(id); return t.length > 0 && t.every(x => x.done); };
const nfOpen = () => view === 'tools' && toolState.open === 'nawafil';

const NF_IC = {
  time: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
  rakat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20h14"/><path d="M7 20v-6a5 5 0 0 1 10 0v6"/><path d="M12 4v3"/></svg>',
};

function nfTop(back, font) {
  return `<div class="topbar">
    <button class="circle-btn" ${back} aria-label="رجوع">›</button>
    ${font ? `<div class="dk-font" role="group" aria-label="حجم الخط">
      <button class="circle-btn sm" data-nf-font="-1" aria-label="تصغير الخط">ـأ</button>
      <button class="circle-btn sm" data-nf-font="1" aria-label="تكبير الخط">أ+</button></div>` : '<span></span><span style="width:44px"></span>'}
  </div>`;
}
// حديث: النص كما هو، ثم الراوي والتخريج
const nfHadithHTML = h => `<div class="dk-card du-card nf-hadith">
    <p class="dk-text">${esc(h.text)}</p>
    <div class="dk-foot nf-ref"><span>${esc(h.by)} · ${esc(h.ref)}</span>
      <button class="link-btn du-copy" data-nf-copy="${esc(h.text)} — ${esc(h.ref)}">${COPY_ICON}نسخ</button></div>
  </div>`;

function renderNawafilList() {
  const rows = nfData.items.map((it, i) => `<button class="dk-cat nw-row" data-nf-open="${it.id}" aria-label="${esc(it.name)}">
      <span class="nw-n">${AR_NUM(i + 1)}</span>
      <span class="dk-cat-text"><b>${esc(it.name)}${nfDoneToday(it.id) ? ' <i class="nf-done">✓ اليوم</i>' : ''}</b><small>${esc(it.rakat)} · ${esc(it.short)}</small></span>
      <span class="tl-chev" aria-hidden="true">‹</span></button>`).join('');
  const q = nfData.intro[0];
  return `${nfTop('data-tool-back', false)}
  <h1 class="large-title">النوافل</h1>
  <p class="subtitle">صلوات التطوع: أوقاتها وكيفيتها وفضلها</p>
  <div class="nf-intro">
    <small>لماذا النوافل؟</small>
    <p class="dk-text">${esc(q.text)}</p>
    <span class="nf-intro-ref">${esc(q.by)} · ${esc(q.ref)}</span>
  </div>
  <div class="dk-list">${rows}</div>
  <p class="footnote">${esc(nfData.source.note)}<br>${esc(nfData.source.from)} — <a href="${nfData.source.link}" target="_blank" rel="noopener">hadith-api</a></p>`;
}

// بطاقة «اليوم»: حالة النافلة في جدولك، والضغط يفتح بندها في شاشة اليوم
function nfTodayHTML(id) {
  if (!NF_TRACK[id]) return '';
  const rows = nfToday(id);
  if (!rows.length) return '';
  const all = rows.every(x => x.done);
  return `<div class="nf-today${all ? ' all' : ''}">
    <div class="nf-today-head"><b>${all ? '✓ أدّيتها اليوم — تقبّل الله' : 'في جدول اليوم'}</b><small>اضغط لتسجيلها في شاشة اليوم</small></div>
    ${rows.map(({ it, done }) => `<button class="nf-today-row${done ? ' done' : ''}" data-nf-track="${it.id}">
      <span class="nf-dot" aria-hidden="true">${done ? '✓' : ''}</span><span>${esc(itemName(it, todayKey()))}${(it.id.endsWith('_pre') || it.id.endsWith('_post')) && itemName(it, todayKey()) === it.name ? ` <small>(${esc(secName(SECTIONS.find(s => s.items.includes(it)), todayKey()))})</small>` : ''}</span>
      <small>${done ? 'أُدّيت' : 'لم تُسجّل'}</small><span class="tl-chev" aria-hidden="true">‹</span></button>`).join('')}
  </div>`;
}
function renderNawafilItem(id) {
  const list = nfData.items, i = list.findIndex(x => x.id === id), it = list[i];
  const prev = list[i - 1], next = list[i + 1];
  return `${nfTop('data-nf-back', true)}
  <p class="nw-kicker">${esc(it.hukm)}</p>
  <h1 class="large-title">${esc(it.name)}</h1>
  <div class="nf-facts">
    <div><span class="nf-ic">${NF_IC.time}</span><small>الوقت</small><b>${esc(it.time)}</b></div>
    <div><span class="nf-ic">${NF_IC.rakat}</span><small>عدد الركعات</small><b>${esc(it.rakat)}</b></div>
  </div>
  ${nfTodayHTML(it.id)}
  <h2 class="nf-h">كيفيتها</h2>
  <p class="nf-how">${esc(it.how)}</p>
  <h2 class="nf-h">فضلها</h2>
  <div class="dk-items" style="--dk-fs:${FONT_SIZES[adhkarFont()]}px">${it.hadith.map(nfHadithHTML).join('')}</div>
  <div class="nw-nav">
    ${next ? `<button class="nw-step" data-nf-open="${next.id}"><small>التالي</small><b>${esc(next.name)}</b></button>` : '<span></span>'}
    ${prev ? `<button class="nw-step prev" data-nf-open="${prev.id}"><small>السابق</small><b>${esc(prev.name)}</b></button>` : '<span></span>'}
  </div>
  <p class="footnote">${esc(nfData.source.note)}</p>`;
}

function renderNawafil() {
  if (!nfData) {
    loadNawafil().then(() => { if (nfOpen()) render(); })
      .catch(() => { nfError = true; if (nfOpen()) render(); });
    return `${nfTop('data-tool-back', false)}<h1 class="large-title">النوافل</h1>
      <p class="subtitle">${nfError ? 'تعذّر التحميل الآن. تحقق من الاتصال وحاول مرة أخرى.' : 'جارٍ التحميل…'}</p>`;
  }
  return nfState.id && nfData.items.some(x => x.id === nfState.id) ? renderNawafilItem(nfState.id) : renderNawafilList();
}

/* ---------- التفاعل ---------- */
document.addEventListener('click', e => {
  if (!nfOpen() || !nfData) return;
  const t = e.target;
  const o = t.closest('[data-nf-open]');
  if (o) { nfState.id = o.dataset.nfOpen; render(); window.scrollTo(0, 0); return; }
  if (t.closest('[data-nf-back]')) { nfState.id = null; render(); window.scrollTo(0, 0); return; }
  const tr = t.closest('[data-nf-track]');
  if (tr) { toolState.open = null; openFromNotice({ card: tr.dataset.nfTrack }); return; }
  const f = t.closest('[data-nf-font]');
  if (f) {
    const i = Math.max(0, Math.min(FONT_SIZES.length - 1, adhkarFont() + Number(f.dataset.nfFont)));
    try { localStorage.setItem(FONT_KEY, String(i)); } catch (err) { /* لا شيء */ }
    const box = document.querySelector('.dk-items');
    if (box) box.style.setProperty('--dk-fs', FONT_SIZES[i] + 'px');
    return;
  }
  const c = t.closest('[data-nf-copy]');
  if (c) {
    const done = () => toast('نُسخ الحديث');
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(c.dataset.nfCopy).then(done).catch(() => toast('تعذّر النسخ'));
    else toast('النسخ غير متاح في هذا المتصفح');
  }
});

Object.assign(TOOLS_BY_ID.nawafil, {
  ready: true,
  render: renderNawafil,
  onRender: open => { if (!open) { nfError = false; nfState.id = null; } },
});
