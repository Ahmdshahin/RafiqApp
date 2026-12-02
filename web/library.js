'use strict';
/*
 * رفيق — مكتبة السيرة والصحابة
 * - «السيرة في سطور»: خط زمني مختصر من المولد إلى الوفاة.
 * - «أعلام الصحابة»: نبذ قصيرة مجمّعة (مكتوبة للتعريف — تحتاج مراجعة).
 * - كتب السيرة الأصلية كاملة (OpenITI، CC BY-NC-SA): فهرس، قراءة بالفصول، بحث داخل الكتاب، ومتابعة آخر فصل.
 * الكتب تُحمّل عند أول فتح ثم تبقى محفوظة للقراءة بلا إنترنت.
 * يعتمد على: app.js (S, render, esc, view, toast) و tools.js و adhkar.js (FONT_SIZES) و dua.js (AR_NUM).
 */
const LIB_BOOKS = [
  { id: 'shamail', title: 'الشمائل المحمدية', author: 'الإمام الترمذي', unit: 'حديث' },
  { id: 'fusul', title: 'الفصول في سيرة الرسول ﷺ', author: 'الحافظ ابن كثير', unit: 'فقرة' },
];
let libSeerah = null, libSeerahLoading = null, libSeerahError = false;
const libBooks = {}, libBookLoading = {}, libBookError = {};
function loadSeerah() {
  if (libSeerah) return Promise.resolve(libSeerah);
  if (!libSeerahLoading) {
    libSeerahLoading = fetch('data/seerah.json?v=1').then(r => (r.ok ? r.json() : Promise.reject(r.status)))
      .then(d => { libSeerah = d; return d; }).catch(e => { libSeerahLoading = null; throw e; });
  }
  return libSeerahLoading;
}
function loadBook(id) {
  if (libBooks[id]) return Promise.resolve(libBooks[id]);
  if (!libBookLoading[id]) {
    libBookLoading[id] = fetch(`data/book-${id}.json?v=1`).then(r => (r.ok ? r.json() : Promise.reject(r.status)))
      .then(d => { libBooks[id] = d; return d; }).catch(e => { libBookLoading[id] = null; throw e; });
  }
  return libBookLoading[id];
}

const libState = { screen: 'home', person: null, book: null, ch: 0, q: '', jump: null, page: 0 };
pagerReset.library = () => { libState.page = 0; };
const libOpen = () => view === 'tools' && toolState.open === 'library';
const libRerender = () => { if (libOpen()) render(); };

/* ---------- التقدّم (على الجهاز فقط) ---------- */
const libKey = () => 'rafiq.library.' + (S.session ? S.session.user.id : 'anon');
function libProgress() {
  let o = null;
  try { o = JSON.parse(localStorage.getItem(libKey())); } catch (e) { o = null; }
  return o && typeof o === 'object' ? o : {};
}
function libSaveProgress(book, ch) {
  const o = libProgress(); o[book] = ch;
  try { localStorage.setItem(libKey(), JSON.stringify(o)); } catch (e) { /* لا شيء */ }
}
const LIB_FONT_KEY = 'rafiq.libFont';
function libFont() {
  let i;
  try { i = Number(localStorage.getItem(LIB_FONT_KEY) ?? 1); } catch (e) { i = 1; }
  return Number.isInteger(i) && i >= 0 && i < FONT_SIZES.length ? i : 1;
}

/* ---------- مساعدات ---------- */
const libNorm = s => String(s).replace(/[ً-ٰٟـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
const libCount = (n, unit) => {
  if (unit === 'حديث') return n === 1 ? 'حديث واحد' : n === 2 ? 'حديثان' : n <= 10 ? `${AR_NUM(n)} أحاديث` : `${AR_NUM(n)} حديثاً`;
  return n === 1 ? 'فقرة واحدة' : n === 2 ? 'فقرتان' : n <= 10 ? `${AR_NUM(n)} فقرات` : `${AR_NUM(n)} فقرة`;
};
const libTop = (back, font) => `<div class="topbar">
  <button class="circle-btn" ${back} aria-label="رجوع">›</button>
  ${font ? `<div class="dk-font" role="group" aria-label="أدوات القراءة">${font === 'read' ? readModeHTML() : ''}
    <button class="circle-btn sm" data-lib-font="-1" aria-label="تصغير الخط">ـأ</button>
    <button class="circle-btn sm" data-lib-font="1" aria-label="تكبير الخط">أ+</button></div>` : '<span></span><span style="width:44px"></span>'}
</div>`;
const LIB_IC = {
  timeline: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3v18"/><circle cx="6" cy="7" r="2"/><circle cx="6" cy="17" r="2"/><path d="M10 7h9M10 17h7M10 12h5"/></svg>',
  people: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.7-3.2 2.9-5 5.5-5s4.8 1.8 5.5 5"/><circle cx="17" cy="9" r="2.4"/><path d="M15.8 14.2c2.2.2 3.9 1.8 4.6 4.3"/></svg>',
  book: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h10"/></svg>',
};

/* ---------- الشاشات ---------- */
function renderLibHome() {
  const prog = libProgress();
  const books = LIB_BOOKS.map(b => {
    const ch = prog[b.id];
    return `<button class="dk-cat lib-row" data-lib-book="${b.id}">
      <span class="tl-ic">${LIB_IC.book}</span>
      <span class="dk-cat-text"><b>${b.title}</b><small>${b.author}${Number.isInteger(ch) ? ' · تابع القراءة' : ''}</small></span>
      <span class="tl-chev" aria-hidden="true">‹</span></button>`;
  }).join('');
  const nEv = libSeerah.timeline.reduce((n, e) => n + e.items.length, 0);
  return `${libTop('data-tool-back')}
  <h1 class="large-title">مكتبة السيرة</h1>
  <p class="subtitle">سيرة النبي ﷺ وأعلام صحابته الكرام</p>
  <div class="lib-cards">
    <button class="lib-card" data-lib-go="timeline"><span class="tl-ic lg">${LIB_IC.timeline}</span><b>السيرة في سطور</b><small>${AR_NUM(nEv)} محطة من المولد إلى الوفاة</small></button>
    <button class="lib-card" data-lib-go="people"><span class="tl-ic lg">${LIB_IC.people}</span><b>أعلام الصحابة</b><small>${AR_NUM(libSeerah.companions.length)} صحابياً وصحابية</small></button>
  </div>
  <h2 class="dk-sec">كتب السيرة</h2>
  <div class="dk-list">${books}</div>
  <p class="footnote">الكتب بنصها الكامل من مجموعة <a href="https://github.com/OpenITI" target="_blank" rel="noopener">OpenITI</a> المفتوحة (<bdi dir="ltr">CC BY-NC-SA 4.0</bdi>)، وتُحفظ على جهازك بعد أول فتح.</p>`;
}

function renderLibTimeline() {
  const eras = libSeerah.timeline.map(e => `<h2 class="dk-sec">${esc(e.era)}</h2>
    <ol class="lib-tl">${e.items.map(it => `<li><span class="lib-tl-dot" aria-hidden="true"></span>
      <small>${esc(it.when)}</small><b>${esc(it.title)}</b><p>${esc(it.text)}</p></li>`).join('')}</ol>`).join('');
  return `${libTop('data-lib-home')}
  <h1 class="large-title">السيرة في سطور</h1>
  <p class="subtitle">محطات من حياة النبي ﷺ</p>
  ${eras}
  <div class="rq-note">${esc(libSeerah.note)} للتفصيل: كتاب «الفصول في سيرة الرسول ﷺ» في المكتبة.</div>`;
}

function renderLibPeople() {
  const groups = libSeerah.groups.map(g => `<h2 class="dk-sec">${esc(g)}</h2>
    <div class="lib-people">${libSeerah.companions.filter(c => c.group === g).map(c => `<button class="lib-person" data-lib-person="${c.id}">
      <b>${esc(c.name)}</b><small>${esc(c.title)}</small></button>`).join('')}</div>`).join('');
  return `${libTop('data-lib-home')}
  <h1 class="large-title">أعلام الصحابة</h1>
  <p class="subtitle">رضي الله عنهم أجمعين</p>
  ${groups}
  <p class="footnote">${esc(libSeerah.note)}</p>`;
}

function renderLibPerson() {
  const list = libSeerah.companions, i = list.findIndex(c => c.id === libState.person), c = list[i];
  const prev = list[i - 1], next = list[i + 1];
  return `${libTop('data-lib-go="people"', true)}
  <p class="nw-kicker">${esc(c.group)}</p>
  <h1 class="large-title">${esc(c.name)}</h1>
  <p class="subtitle">${esc(c.title)} · ${/^تُوفيت|^استُشهدت/.test(c.death) ? 'رضي الله عنها' : 'رضي الله عنه'}</p>
  <div class="dk-items" style="--dk-fs:${FONT_SIZES[libFont()]}px">
    <div class="dk-card du-card lib-bio"><p class="lib-text">${esc(c.bio)}</p>
      <div class="dk-foot"><span class="dk-count">${esc(c.death)}</span></div></div>
  </div>
  <div class="nw-nav">
    ${next ? `<button class="nw-step" data-lib-person="${next.id}"><small>التالي</small><b>${esc(next.name)}</b></button>` : '<span></span>'}
    ${prev ? `<button class="nw-step prev" data-lib-person="${prev.id}"><small>السابق</small><b>${esc(prev.name)}</b></button>` : '<span></span>'}
  </div>
  <p class="footnote">نبذة مختصرة للتعريف على المشهور عند أهل السير.</p>`;
}

function libLoadingScreen(title, err, back) {
  return `${libTop(back)}<h1 class="large-title">${title}</h1>
    <p class="subtitle">${err ? 'تعذّر التحميل الآن. تحقق من الاتصال وحاول مرة أخرى.' : 'جارٍ تحميل الكتاب… (مرة واحدة فقط)'}</p>`;
}
function libSearchHTML(b) {
  const q = libNorm(libState.q.trim());
  if (q.length < 2) return '';
  const hits = [];
  b.chapters.forEach((ch, ci) => ch.paras.forEach((p, pi) => { if (libNorm(p.t).includes(q)) hits.push([ci, pi, p]); }));
  const head = `<h2 class="dk-sec">${hits.length ? `${hits.length === 1 ? 'نتيجة واحدة' : hits.length === 2 ? 'نتيجتان' : `${AR_NUM(hits.length)} ${hits.length <= 10 ? 'نتائج' : 'نتيجة'}`}${hits.length > 50 ? ' — أول ٥٠' : ''}` : 'لا توجد نتائج'}</h2>`;
  return head + (hits.length ? `<div class="dk-list">${hits.slice(0, 50).map(([ci, pi, p]) => `<button class="dk-cat lib-hit" data-lib-ch="${ci}" data-lib-p="${pi}">
    <span class="dk-cat-text"><small>${esc(b.chapters[ci].title)}${p.n ? ` · ${AR_NUM(p.n)}` : ''}</small><b>${esc(p.t.slice(0, 180))}${p.t.length > 180 ? '…' : ''}</b></span></button>`).join('')}</div>` : '');
}
function libTocHTML(b, meta) {
  let i = 0;
  return b.chapters.map((ch, ci) => {
    if (ch.part) return `</div><h2 class="dk-sec">${esc(ch.title)}</h2><div class="dk-list">`;
    i++;
    return `<button class="dk-cat lib-row" data-lib-ch="${ci}">
      <span class="nw-n">${AR_NUM(i)}</span>
      <span class="dk-cat-text"><b>${esc(ch.title)}</b><small>${libCount(ch.paras.length, meta.unit)}</small></span>
      <span class="tl-chev" aria-hidden="true">‹</span></button>`;
  }).join('');
}
function renderLibBook() {
  const meta = LIB_BOOKS.find(x => x.id === libState.book), b = libBooks[libState.book];
  if (!b) {
    loadBook(meta.id).then(libRerender).catch(() => { libBookError[meta.id] = true; libRerender(); });
    return libLoadingScreen(meta.title, libBookError[meta.id], 'data-lib-home');
  }
  const ch = libProgress()[meta.id];
  const cont = Number.isInteger(ch) && b.chapters[ch] ? `<button class="dk-cat lib-row lib-cont" data-lib-ch="${ch}">
      <span class="tl-ic">${LIB_IC.book}</span><span class="dk-cat-text"><small>تابع القراءة</small><b>${esc(b.chapters[ch].title)}</b></span>
      <span class="tl-chev" aria-hidden="true">‹</span></button>` : '';
  return `${libTop('data-lib-home')}
  <h1 class="large-title">${esc(b.title)}</h1>
  <p class="subtitle">${esc(b.author)}</p>
  <p class="lib-about">${esc(b.about)}</p>
  <label class="nm-search lib-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></svg>
    <input type="search" id="libSearch" placeholder="ابحث في الكتاب" value="${esc(libState.q)}" aria-label="ابحث في الكتاب"></label>
  <div id="libResults">${libSearchHTML(b)}</div>
  <div id="libToc"${libState.q.trim().length >= 2 ? ' hidden' : ''}>
    ${cont ? `<div class="dk-list q-pos">${cont}</div>` : ''}
    <div class="dk-list">${libTocHTML(b, meta)}</div>
  </div>
  <p class="footnote">${esc(b.edition)}.<br>${esc(b.license)} — <a href="${b.link}" target="_blank" rel="noopener">OpenITI</a></p>`.replace(/<div class="dk-list"><\/div>/g, '');
}
function renderLibChapter() {
  const b = libBooks[libState.book];
  if (!b) { libState.screen = 'book'; return renderLibBook(); }
  const chs = b.chapters, ch = chs[libState.ch];
  const realIdx = i => { for (let j = i; j >= 0 && j < chs.length; j += (i > libState.ch ? 1 : -1)) if (!chs[j].part) return j; return -1; };
  const prevI = realIdx(libState.ch - 1), nextI = realIdx(libState.ch + 1);
  const paras = ch.paras.map((p, pi) => `<p class="lib-text lib-p" data-lib-pi="${pi}">${p.n ? `<span class="lib-n">${AR_NUM(p.n)}</span>` : ''}${esc(p.t)}</p>`).join('');
  // وضع الصفحات: فقرة في كل صفحة، والصفحة الأخيرة للانتقال للفصل التالي
  const pagesView = readMode() === 'pages' ? pagerHTML([
    ...ch.paras.map((p, pi) => ({ html: `<p class="lib-text lib-p" data-lib-pi="${pi}">${p.n ? `<span class="lib-n">${AR_NUM(p.n)}</span>` : ''}${esc(p.t)}</p>` })),
    ...(nextI >= 0 ? [{ html: `<div class="dk-finish"><b>انتهى الفصل</b><span>${esc(ch.title)}</span></div><button class="nw-step pg-next" data-lib-ch="${nextI}"><small>الفصل التالي</small><b>${esc(chs[nextI].title)}</b></button>`, cls: 'pg-end' }] : []),
  ], { fs: FONT_SIZES[libFont()] + 1 }) : '';
  return `${libTop('data-lib-book="' + b.id + '"', 'read')}
  <p class="nw-kicker">${esc(b.title)}</p>
  <h1 class="lib-ch-title${pagesView ? ' pg-title' : ''}">${esc(ch.title)}</h1>
  ${pagesView || `<div class="lib-page" style="--dk-fs:${FONT_SIZES[libFont()]}px">${paras}</div>`}
  <div class="nw-nav">
    ${nextI >= 0 ? `<button class="nw-step" data-lib-ch="${nextI}"><small>الفصل التالي</small><b>${esc(chs[nextI].title)}</b></button>` : '<span></span>'}
    ${prevI >= 0 ? `<button class="nw-step prev" data-lib-ch="${prevI}"><small>الفصل السابق</small><b>${esc(chs[prevI].title)}</b></button>` : '<span></span>'}
  </div>
  <p class="footnote">${esc(b.license)}</p>`;
}

function renderLibrary() {
  if (!libSeerah) {
    loadSeerah().then(libRerender).catch(() => { libSeerahError = true; libRerender(); });
    return `${libTop('data-tool-back')}<h1 class="large-title">مكتبة السيرة</h1>
      <p class="subtitle">${libSeerahError ? 'تعذّر التحميل الآن. تحقق من الاتصال وحاول مرة أخرى.' : 'جارٍ التحميل…'}</p>`;
  }
  switch (libState.screen) {
    case 'timeline': return renderLibTimeline();
    case 'people': return renderLibPeople();
    case 'person': return renderLibPerson();
    case 'book': return renderLibBook();
    case 'chapter': return renderLibChapter();
    default: return renderLibHome();
  }
}

/* ---------- التفاعل ---------- */
function libShow(screen, patch) {
  Object.assign(libState, { screen }, patch || {});
  render();
  if (libState.jump == null) window.scrollTo(0, 0);
}
document.addEventListener('click', e => {
  if (!libOpen() || !libSeerah) return;
  const t = e.target;
  if (t.closest('[data-lib-home]')) { libShow('home', { q: '' }); return; }
  const go = t.closest('[data-lib-go]');
  if (go) { libShow(go.dataset.libGo); return; }
  const pe = t.closest('[data-lib-person]');
  if (pe) { libShow('person', { person: pe.dataset.libPerson }); return; }
  const bk = t.closest('[data-lib-book]');
  if (bk) { const id = bk.dataset.libBook; libShow('book', { book: id, q: libState.book === id ? libState.q : '' }); return; }
  const ch = t.closest('[data-lib-ch]');
  if (ch && libBooks[libState.book]) {
    const ci = Number(ch.dataset.libCh), pi = ch.dataset.libP;
    libSaveProgress(libState.book, ci);
    libShow('chapter', { ch: ci, jump: pi != null ? Number(pi) : null, page: pi != null ? Number(pi) : 0 });
    return;
  }
  const f = t.closest('[data-lib-font]');
  if (f) {
    const i = Math.max(0, Math.min(FONT_SIZES.length - 1, libFont() + Number(f.dataset.libFont)));
    try { localStorage.setItem(LIB_FONT_KEY, String(i)); } catch (err) { /* لا شيء */ }
    document.querySelectorAll('.lib-page, .dk-items').forEach(x => x.style.setProperty('--dk-fs', FONT_SIZES[i] + 'px'));
    const pg = pgEl(); if (pg) pg.style.setProperty('--dk-fs', FONT_SIZES[i] + 1 + 'px');
  }
});
document.addEventListener('input', e => {
  if (!libOpen() || e.target.id !== 'libSearch') return;
  const b = libBooks[libState.book];
  if (!b) return;
  libState.q = e.target.value;
  const res = document.getElementById('libResults'); if (res) res.innerHTML = libSearchHTML(b);
  const toc = document.getElementById('libToc'); if (toc) toc.hidden = libState.q.trim().length >= 2;
});

// تفعيل الأداة
Object.assign(TOOLS_BY_ID.library, {
  ready: true,
  render: renderLibrary,
  onRender: open => {
    if (!open) { libState.screen = 'home'; libState.q = ''; libSeerahError = false; return; }
    if (libState.screen === 'chapter') pagerMount(libState);
    if (libState.jump != null && libState.screen === 'chapter') {
      const el = document.querySelector(`.lib-p[data-lib-pi="${libState.jump}"]`);
      libState.jump = null;
      if (el) { if (!pgEl()) el.scrollIntoView({ block: 'center' }); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1800); }
    }
  },
});
