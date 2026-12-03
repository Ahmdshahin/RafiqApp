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
  nfLoading = fetch('data/nawafil.json?v=1').then(r => (r.ok ? r.json() : Promise.reject(r.status)))
    .then(d => { nfData = d; return d; })
    .catch(e => { nfLoading = null; throw e; });
  return nfLoading;
}
const nfState = { id: null };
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
      <span class="dk-cat-text"><b>${esc(it.name)}</b><small>${esc(it.rakat)} · ${esc(it.short)}</small></span>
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
