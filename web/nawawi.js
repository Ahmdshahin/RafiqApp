'use strict';
/*
 * رفيق — الأربعون النووية
 * - ٤٢ حديثاً بنصها كما في المصدر (مع التخريج في آخر كل حديث).
 * - قائمة مرقّمة ← شاشة الحديث (تكبير الخط، نسخ، السابق/التالي، «حفظته»).
 * - علامات الحفظ على هذا الجهاز فقط.
 * يعتمد على: adhkar.js (FONT_SIZES, adhkarFont, FONT_KEY) و dua.js (COPY_ICON, AR_NUM) و tools.js و app.js.
 */
let nwData = null, nwLoading = null, nwError = false;
function loadNawawi() {
  if (nwData) return Promise.resolve(nwData);
  if (nwLoading) return nwLoading;
  nwLoading = fetch('data/nawawi.json?v=1').then(r => (r.ok ? r.json() : Promise.reject(r.status)))
    .then(d => { nwData = d; return d; })
    .catch(e => { nwLoading = null; throw e; });
  return nwLoading;
}
const nwState = { n: null };
const nwPager = { page: 0 };
pagerReset.nawawi = () => { if (nwState.n) nwPager.page = nwState.n - 1; };

/* ---------- الحفظ (على الجهاز فقط) ---------- */
const nwKey = () => 'rafiq.nawawi.' + (S.session ? S.session.user.id : 'anon');
function nwMemorized() {
  let a;
  try { a = JSON.parse(localStorage.getItem(nwKey())); } catch (e) { a = null; }
  return new Set(Array.isArray(a) ? a.filter(n => Number.isInteger(n) && n >= 1 && n <= 42) : []);
}
function nwSaveMemorized(set) {
  try { localStorage.setItem(nwKey(), JSON.stringify([...set].sort((a, b) => a - b))); } catch (e) { /* لا شيء */ }
}

/* ---------- مساعدات ---------- */
// الراوي: من «عن …» إلى «رضي الله عنه/عنهما/عنها» (للعرض في القائمة فقط)
function nwNarrator(text) {
  const m = text.match(/^عَنْ\s+(.+?)\s+رَضِ?يَ?/);
  if (!m) return '';
  return m[1].replace(/[،,]\s*$/, '');   // الطول يقصّه CSS بنقاط
}
const nwTextHTML = t => t.split('<br>').map(esc).join('<br>');
const nwPlain = t => t.split('<br>').join('\n');

/* ---------- الشاشات ---------- */
function nwTop(back, font) {
  return `<div class="topbar">
    <button class="circle-btn" ${back} aria-label="رجوع">›</button>
    ${font ? `<div class="dk-font" role="group" aria-label="أدوات القراءة">${readModeHTML()}
      <button class="circle-btn sm" data-nw-font="-1" aria-label="تصغير الخط">ـأ</button>
      <button class="circle-btn sm" data-nw-font="1" aria-label="تكبير الخط">أ+</button></div>` : '<span></span><span style="width:44px"></span>'}
  </div>`;
}

function renderNawawiList() {
  const mem = nwMemorized();
  const rows = nwData.hadiths.map(h => `<button class="dk-cat nw-row" data-nw-open="${h.n}" aria-label="الحديث ${h.n}: ${esc(h.title)}">
      <span class="nw-n${mem.has(h.n) ? ' done' : ''}">${mem.has(h.n) ? '✓' : AR_NUM(h.n)}</span>
      <span class="dk-cat-text"><b>${esc(h.title)}</b><small>${esc(nwNarrator(h.text))}</small></span>
      <span class="tl-chev" aria-hidden="true">‹</span></button>`).join('');
  const total = nwData.hadiths.length;
  return `${nwTop('data-tool-back', false)}
  <h1 class="large-title">الأربعون النووية</h1>
  <p class="subtitle">اثنان وأربعون حديثاً جامعاً من كلام النبي ﷺ، جمعها الإمام النووي</p>
  <div class="dk-progress">
    <div class="meter"><i style="width:${Math.round(mem.size / total * 100)}%"></i></div>
    <span>حفظت ${AR_NUM(mem.size)} من ${AR_NUM(total)}</span>
  </div>
  <div class="dk-list">${rows}</div>
  <p class="footnote">${esc(nwData.source.book)}.<br>${esc(nwData.source.from)} — <a href="${nwData.source.link}" target="_blank" rel="noopener">hadith-api</a></p>`;
}

// وضع الصفحات: الأحاديث كلها صفحات، تبدأ من الحديث المختار
function nwPageHTML(h, mem) {
  return `<p class="nw-kicker">الحديث ${AR_NUM(h.n)} من ${AR_NUM(nwData.hadiths.length)}</p>
    <h2 class="pg-h">${esc(h.title)}</h2>
    <div class="dk-card du-card nw-card">
      <p class="dk-text">${nwTextHTML(h.text)}</p>
      <div class="dk-foot">
        <button class="link-btn nw-mem${mem ? ' on' : ''}" data-nw-mem aria-pressed="${mem}">${mem ? '✓ حفظته' : 'حفظته'}</button>
        <button class="link-btn du-copy" data-nw-copy>${COPY_ICON}نسخ</button>
      </div>
    </div>`;
}
function renderNawawiHadith(n) {
  if (readMode() === 'pages') {
    const mem = nwMemorized();
    return `${nwTop('data-nw-back', true)}
    ${pagerHTML(nwData.hadiths.map(h => ({ html: nwPageHTML(h, mem.has(h.n)) })), { fs: FONT_SIZES[adhkarFont()] + 2 })}`;
  }
  const list = nwData.hadiths, i = list.findIndex(h => h.n === n), h = list[i];
  const mem = nwMemorized().has(n);
  const prev = list[i - 1], next = list[i + 1];
  return `${nwTop('data-nw-back', true)}
  <p class="nw-kicker">الحديث ${AR_NUM(h.n)} من ${AR_NUM(list.length)}</p>
  <h1 class="large-title">${esc(h.title)}</h1>
  <div class="dk-items" style="--dk-fs:${FONT_SIZES[adhkarFont()]}px">
    <div class="dk-card du-card nw-card">
      <p class="dk-text">${nwTextHTML(h.text)}</p>
      <div class="dk-foot">
        <button class="link-btn nw-mem${mem ? ' on' : ''}" data-nw-mem aria-pressed="${mem}">${mem ? '✓ حفظته' : 'حفظته'}</button>
        <button class="link-btn du-copy" data-nw-copy>${COPY_ICON}نسخ</button>
      </div>
    </div>
  </div>
  <div class="nw-nav">
    ${next ? `<button class="nw-step" data-nw-open="${next.n}"><small>التالي</small><b>${esc(next.title)}</b></button>` : '<span></span>'}
    ${prev ? `<button class="nw-step prev" data-nw-open="${prev.n}"><small>السابق</small><b>${esc(prev.title)}</b></button>` : '<span></span>'}
  </div>
  <p class="footnote">عناوين الأحاديث للتسهيل وليست من الكتاب. ${esc(nwData.source.from)}.</p>`;
}

function renderNawawi() {
  if (!nwData) {
    loadNawawi().then(() => { if (view === 'tools' && toolState.open === 'nawawi') render(); })
      .catch(() => { nwError = true; if (view === 'tools' && toolState.open === 'nawawi') render(); });
    return `${nwTop('data-tool-back', false)}<h1 class="large-title">الأربعون النووية</h1>
      <p class="subtitle">${nwError ? 'تعذّر التحميل الآن. تحقق من الاتصال وحاول مرة أخرى.' : 'جارٍ التحميل…'}</p>`;
  }
  return nwState.n ? renderNawawiHadith(nwState.n) : renderNawawiList();
}

/* ---------- التفاعل ---------- */
document.addEventListener('click', e => {
  if (!(view === 'tools' && toolState.open === 'nawawi') || !nwData) return;
  const t = e.target;
  const o = t.closest('[data-nw-open]');
  if (o) { nwState.n = Number(o.dataset.nwOpen); nwPager.page = nwState.n - 1; render(); window.scrollTo(0, 0); return; }
  if (t.closest('[data-nw-back]')) { nwState.n = null; render(); window.scrollTo(0, 0); return; }
  const f = t.closest('[data-nw-font]');
  if (f) {
    const i = Math.max(0, Math.min(FONT_SIZES.length - 1, adhkarFont() + Number(f.dataset.nwFont)));
    try { localStorage.setItem(FONT_KEY, String(i)); } catch (err) { /* لا شيء */ }
    const box = document.querySelector('.dk-items');
    if (box) box.style.setProperty('--dk-fs', FONT_SIZES[i] + 'px');
    const pg = pgEl(); if (pg) pg.style.setProperty('--dk-fs', FONT_SIZES[i] + 2 + 'px');
    return;
  }
  const h = nwState.n && nwData.hadiths.find(x => x.n === nwState.n);
  if (!h) return;
  const m = t.closest('[data-nw-mem]');
  if (m) {
    const set = nwMemorized();
    const on = !set.has(h.n);
    if (on) set.add(h.n); else set.delete(h.n);
    nwSaveMemorized(set);
    m.classList.toggle('on', on);
    m.setAttribute('aria-pressed', String(on));
    m.textContent = on ? '✓ حفظته' : 'حفظته';
    if (on) toast('بارك الله فيك');
    return;
  }
  if (t.closest('[data-nw-copy]')) {
    const text = `${nwPlain(h.text)}\n— الأربعون النووية (${h.n})`;
    const done = () => toast('نُسخ الحديث');
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done).catch(() => toast('تعذّر النسخ'));
    else toast('النسخ غير متاح في هذا المتصفح');
  }
});

// تفعيل الأداة
Object.assign(TOOLS_BY_ID.nawawi, {
  ready: true,
  render: renderNawawi,
  onRender: open => {
    if (!open) { nwError = false; nwState.n = null; return; }
    if (nwState.n) pagerMount(nwPager, i => { nwState.n = nwData.hadiths[i].n; });   // أزرار «حفظته» و«نسخ» تعمل على الصفحة الظاهرة
  },
});
