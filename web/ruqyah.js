'use strict';
/*
 * رفيق — الرقية الشرعية
 * - من القرآن: الفاتحة، آية الكرسي، خواتيم البقرة، الإخلاص، الفلق، الناس — نص مشروع تنزيل العثماني كما هو
 *   (البسملة في السور القصيرة سطر مستقل فوق السورة، دون تغيير أي حرف).
 * - من السنة: أدعية الرقية والتحصين من «حصن المسلم» كما هي.
 * - العدّاد والتقدم مثل الأذكار (على الجهاز، ليوم واحد)، وحجم الخط مشترك مع الأذكار.
 * يعتمد على: adhkar.js (FONT_SIZES, adhkarFont, FONT_KEY) و tools.js و app.js (S, render, esc, todayKey, view).
 */
const RUQYAH_LABEL = {
  124: 'عند الألم في الجسد', 49: 'رقية المريض', 48: 'تعويذ الأطفال', 125: 'من العين',
  45: 'لطرد الشيطان ووساوسه', 128: 'لرد كيد مردة الشياطين', 40: 'من الوسوسة في الإيمان',
  42: 'من الوسوسة في الصلاة والقراءة', 126: 'عند الفزع', 30: 'من الفزع في النوم والوحشة',
  34: 'من الهم والحزن', 35: 'عند الكرب',
};
const RUQYAH_ORDER = ['124', '49', '48', '125', '45', '128', '40', '42', '126', '30', '34', '35'];

let ruqyahData = null, ruqyahLoading = null, ruqyahError = false;
function loadRuqyah() {
  if (ruqyahData) return Promise.resolve(ruqyahData);
  if (ruqyahLoading) return ruqyahLoading;
  ruqyahLoading = fetch('data/ruqyah.json?v=2').then(r => (r.ok ? r.json() : Promise.reject(r.status)))
    .then(d => { ruqyahData = d; return d; })
    .catch(e => { ruqyahLoading = null; throw e; });
  return ruqyahLoading;
}

/* ---------- التقدم (على الجهاز فقط، ليوم واحد) ---------- */
const ruqyahKey = () => 'rafiq.ruqyah.' + (S.session ? S.session.user.id : 'anon');
function ruqyahProgress() {
  let p = null;
  try { p = JSON.parse(localStorage.getItem(ruqyahKey())); } catch (e) { p = null; }
  if (!p || p.day !== todayKey()) p = { day: todayKey(), done: {} };
  return p;
}
function saveRuqyahProgress(p) {
  try { localStorage.setItem(ruqyahKey(), JSON.stringify(p)); } catch (e) { /* لا شيء */ }
}
// كل بند: آيات القرآن مرة واحدة، والأدعية بعدد التكرار في المصدر
function ruqyahUnits() {
  const units = ruqyahData.quran.map(q => ({ key: 'q:' + q.id, repeat: 1 }));
  RUQYAH_ORDER.forEach(sid => ruqyahData.hisn[sid].items.forEach(it => units.push({ key: 'h:' + it.id, repeat: it.repeat })));
  return units;
}
const ruqyahLeft = (unit, p) => (typeof p.done[unit.key] === 'number' ? p.done[unit.key] : unit.repeat);

/* ---------- العرض ---------- */
const AR_DIGITS = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);

function quranCardHTML(q, left) {
  const fin = left === 0;
  const verses = q.ayahs.map(a => `${esc(a.text)} <span class="qn" aria-label="آية ${a.n}">${AR_DIGITS(a.n)}</span>`).join(' ');
  return `<div class="dk-card rq-quran${fin ? ' fin' : ''}" data-rq="q:${q.id}" role="button" tabindex="0" aria-label="${q.title}${fin ? '، قُرئت' : ''}">
    <div class="rq-head"><b>${q.title}</b><small>سورة ${q.surah}</small></div>
    ${q.basmala ? `<p class="rq-basmala">${esc(ruqyahData.basmala)}</p>` : ''}
    <p class="dk-text rq-text">${verses}</p>
    <div class="dk-foot">
      <span class="dk-count">${fin ? 'قُرئت' : 'اضغط بعد القراءة'}</span>
      <span class="dk-check" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M3.5 8.5l3 3 6-7"/></svg></span>
    </div>
  </div>`;
}

function duaCardHTML(it, left) {
  const fin = left === 0;
  return `<div class="dk-card${fin ? ' fin' : ''}" data-rq="h:${it.id}" role="button" tabindex="0" aria-label="دعاء، المتبقي ${left} من ${it.repeat}">
    <p class="dk-text">${quranInlineHTML(it.text, it.q)}</p>
    <div class="dk-foot">
      <span class="dk-count"><b>${left}</b>${it.repeat > 1 ? ` / ${it.repeat}` : ''}</span>
      <span class="dk-check" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M3.5 8.5l3 3 6-7"/></svg></span>
    </div>
  </div>`;
}

const rqPager = { page: 0 };
pagerReset.ruqyah = () => { rqPager.page = 0; };
function renderRuqyah() {
  const top = `<div class="topbar">
    <button class="circle-btn" data-tool-back aria-label="رجوع لأدوات الرحلة">›</button>
    ${ruqyahData ? `<div class="dk-font" role="group" aria-label="أدوات القراءة">${readModeHTML()}
      <button class="circle-btn sm" data-rq-font="-1" aria-label="تصغير الخط">ـأ</button>
      <button class="circle-btn sm" data-rq-font="1" aria-label="تكبير الخط">أ+</button></div>` : '<span style="width:44px"></span>'}
  </div>`;
  if (!ruqyahData) {
    loadRuqyah().then(() => { if (view === 'tools' && toolState.open === 'ruqyah') render(); })
      .catch(() => { ruqyahError = true; if (view === 'tools' && toolState.open === 'ruqyah') render(); });
    return `${top}<h1 class="large-title">الرقية الشرعية</h1>
      <p class="subtitle">${ruqyahError ? 'تعذّر تحميل الرقية الآن. تحقق من الاتصال وحاول مرة أخرى.' : 'جارٍ التحميل…'}</p>`;
  }
  const p = ruqyahProgress(), units = ruqyahUnits();
  const done = units.filter(u => ruqyahLeft(u, p) === 0).length;
  const fs = FONT_SIZES[adhkarFont()];
  const quran = ruqyahData.quran.map(q => quranCardHTML(q, ruqyahLeft({ key: 'q:' + q.id, repeat: 1 }, p))).join('');
  const sunnah = RUQYAH_ORDER.map(sid => {
    const sec = ruqyahData.hisn[sid];
    return `<h3 class="rq-sub">${esc(RUQYAH_LABEL[sid] || sec.title)}</h3>
      ${sec.items.map(it => duaCardHTML(it, ruqyahLeft({ key: 'h:' + it.id, repeat: it.repeat }, p))).join('')}`;
  }).join('');
  const s = ruqyahData.source;
  return `${top}
  <h1 class="large-title">الرقية الشرعية</h1>
  <p class="subtitle">من القرآن الكريم والسنة النبوية</p>
  <div class="rq-note">الرقية سبب للشفاء بإذن الله، ولا تغني عن مراجعة الطبيب.</div>
  <div class="dk-progress">
    <div class="meter"><i id="rqBar" style="width:${Math.round(done / units.length * 100)}%"></i></div>
    <span id="rqCount">${done} / ${units.length}</span>
    <button class="link-btn" data-rq-reset>إعادة</button>
  </div>
  ${readMode() === 'pages' ? pagerHTML([
    ...ruqyahData.quran.map((q, i) => ({ html: quranCardHTML(q, ruqyahLeft({ key: 'q:' + q.id, repeat: 1 }, p)), label: i === 0 ? 'من القرآن الكريم' : '' })),
    ...RUQYAH_ORDER.flatMap(sid => {
      const sec = ruqyahData.hisn[sid];
      return sec.items.map((it, j) => ({ html: duaCardHTML(it, ruqyahLeft({ key: 'h:' + it.id, repeat: it.repeat }, p)), label: j === 0 ? (RUQYAH_LABEL[sid] || sec.title) : '' }));
    }),
  ], { fs: fs + 3 }) : `<div class="dk-items" style="--dk-fs:${fs}px">
    <h2 class="dk-sec">من القرآن الكريم</h2>
    ${quran}
    <h2 class="dk-sec">من السنة النبوية</h2>
    ${sunnah}
  </div>`}
  <p class="footnote">${esc(s.quran)} — <a href="${s.quranLink}" target="_blank" rel="noopener">qurancomplex.gov.sa</a><br>
    الأدعية من كتاب «${esc(s.hisn)}».</p>`;
}

/* ---------- التفاعل (تحديث البطاقة في مكانها بلا render) ---------- */
function rqUpdateProgress() {
  const p = ruqyahProgress(), units = ruqyahUnits();
  const done = units.filter(u => ruqyahLeft(u, p) === 0).length;
  const bar = document.getElementById('rqBar'), cnt = document.getElementById('rqCount');
  if (bar) bar.style.width = `${Math.round(done / units.length * 100)}%`;
  if (cnt) cnt.textContent = `${done} / ${units.length}`;
}
function rqTap(key) {
  const unit = ruqyahUnits().find(u => u.key === key);
  if (!unit) return;
  const p = ruqyahProgress(), left = ruqyahLeft(unit, p);
  if (left === 0) return;
  p.done[key] = left - 1;
  saveRuqyahProgress(p);
  const card = document.querySelector(`.dk-card[data-rq="${key}"]`);
  if (card) {
    if (key.startsWith('q:')) card.outerHTML = quranCardHTML(ruqyahData.quran.find(q => 'q:' + q.id === key), left - 1);
    else {
      const id = Number(key.slice(2));
      const it = RUQYAH_ORDER.flatMap(sid => ruqyahData.hisn[sid].items).find(x => x.id === id);
      card.outerHTML = duaCardHTML(it, left - 1);
    }
  }
  rqUpdateProgress();
  const canVibrate = navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive);
  if (canVibrate) navigator.vibrate(left - 1 === 0 ? 40 : 10);
}

document.addEventListener('click', e => {
  if (!(view === 'tools' && toolState.open === 'ruqyah') || !ruqyahData) return;
  const t = e.target;
  const fontBtn = t.closest('[data-rq-font]');
  if (fontBtn) {
    const i = Math.max(0, Math.min(FONT_SIZES.length - 1, adhkarFont() + Number(fontBtn.dataset.rqFont)));
    try { localStorage.setItem(FONT_KEY, String(i)); } catch (err) { /* لا شيء */ }
    const box = document.querySelector('.dk-items');
    if (box) box.style.setProperty('--dk-fs', FONT_SIZES[i] + 'px');
    const pg = pgEl(); if (pg) pg.style.setProperty('--dk-fs', FONT_SIZES[i] + 3 + 'px');
    return;
  }
  if (t.closest('[data-rq-reset]')) { const p = ruqyahProgress(); p.done = {}; saveRuqyahProgress(p); rqPager.page = 0; render(); return; }
  if (t.closest('a')) return;
  const card = t.closest('.dk-card[data-rq]');
  if (card) rqTap(card.dataset.rq);
});
document.addEventListener('keydown', e => {
  if (!(view === 'tools' && toolState.open === 'ruqyah') || (e.key !== 'Enter' && e.key !== ' ')) return;
  const card = e.target.closest && e.target.closest('.dk-card[data-rq]');
  if (card) { e.preventDefault(); rqTap(card.dataset.rq); }
});

// تفعيل الأداة
Object.assign(TOOLS_BY_ID.ruqyah, {
  ready: true,
  render: renderRuqyah,
  onRender: open => { if (!open) { ruqyahError = false; rqPager.page = 0; return; } pagerMount(rqPager); },
});
