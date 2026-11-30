'use strict';
/*
 * رفيق — أسماء الله الحسنى
 * - السرد برواية الترمذي (الرحمن … الصبور)، مع معنى مختصر لكل اسم على منهج أهل السنة (إثبات بلا تأويل).
 * - بحث بالاسم، وبطاقات بخط عربي كبير.
 * يعتمد على: tools.js و app.js (render, esc, view).
 */
let namesData = null, namesLoading = null, namesError = false;
function loadNames() {
  if (namesData) return Promise.resolve(namesData);
  if (namesLoading) return namesLoading;
  namesLoading = fetch('data/names.json?v=1').then(r => (r.ok ? r.json() : Promise.reject(r.status)))
    .then(d => { namesData = d; return d; })
    .catch(e => { namesLoading = null; throw e; });
  return namesLoading;
}
const namesState = { q: '' };
const AR_N = n => String(n).replace(/\d/g, x => '٠١٢٣٤٥٦٧٨٩'[x]);
// للبحث: نتجاهل التشكيل وصور الهمزة و«ال» في أول الكلمة
const normAr = s => String(s).replace(/[ً-ٰٟـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').trim();
const stripAl = s => s.replace(/^ال/, '');

function nameCardHTML(x) {
  return `<div class="nm-card">
    <span class="nm-n">${AR_N(x.n)}</span>
    <b class="nm-name">${esc(x.name)}</b>
    <p class="nm-mean">${esc(x.meaning)}</p>
  </div>`;
}
function namesGridHTML() {
  const q = stripAl(normAr(namesState.q));
  const list = q ? namesData.names.filter(x => stripAl(normAr(x.name)).includes(q) || normAr(x.meaning).includes(normAr(namesState.q))) : namesData.names;
  return list.length ? list.map(nameCardHTML).join('') : '<p class="m-msg">لا يوجد اسم يطابق البحث.</p>';
}

function renderNames() {
  const top = `<div class="topbar"><button class="circle-btn" data-tool-back aria-label="رجوع لأدوات الرحلة">›</button><span></span><span style="width:44px"></span></div>`;
  if (!namesData) {
    loadNames().then(() => { if (view === 'tools' && toolState.open === 'names') render(); })
      .catch(() => { namesError = true; if (view === 'tools' && toolState.open === 'names') render(); });
    return `${top}<h1 class="large-title">أسماء الله الحسنى</h1>
      <p class="subtitle">${namesError ? 'تعذّر التحميل الآن. تحقق من الاتصال وحاول مرة أخرى.' : 'جارٍ التحميل…'}</p>`;
  }
  const s = namesData.source;
  return `${top}
  <h1 class="large-title">أسماء الله الحسنى</h1>
  <p class="subtitle">تسعة وتسعون اسماً مع معنى مختصر لكل اسم</p>
  <label class="nm-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></svg>
    <input type="search" id="nmSearch" placeholder="ابحث عن اسم أو معنى" value="${esc(namesState.q)}" aria-label="ابحث في الأسماء الحسنى"></label>
  <div class="nm-grid" id="nmGrid">${namesGridHTML()}</div>
  <div class="rq-note nm-note">${esc(s.note)}</div>
  <p class="footnote">${esc(s.list)}. ${esc(s.meanings)}</p>`;
}

// البحث يحدّث الشبكة فقط (لا render حتى لا يفقد الحقل التركيز)
document.addEventListener('input', e => {
  if (e.target.id !== 'nmSearch' || !namesData) return;
  namesState.q = e.target.value;
  const grid = document.getElementById('nmGrid');
  if (grid) grid.innerHTML = namesGridHTML();
});

// تفعيل الأداة
Object.assign(TOOLS_BY_ID.names, {
  ready: true,
  render: renderNames,
  onRender: open => { if (!open) { namesError = false; namesState.q = ''; } },
});
