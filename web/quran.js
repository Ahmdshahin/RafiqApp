'use strict';
/*
 * رفيق — القرآن الكريم
 * - المصحف كاملاً داخل التطبيق (نص مجمع الملك فهد بخطه KFGQPC Hafs، الرسم العثماني) — يعمل بلا إنترنت.
 *   النص مرمّز لخط المجمع (fonts/kfgqpc-hafs.woff2)، فلا يُعرض بخط آخر؛ والأرقام بعد الآية يرسمها الخط زخرفةً.
 * - فهرس السور والأجزاء، وبحث في القرآن (بالنص الإملائي المجرد)، والانتقال برقم «سورة:آية».
 * - القارئ: نص متصل مقسّم على صفحات المصحف، تكبير الخط، اختيار آية ← استماع/تفسير/نسخ/علامة.
 * - وضع التفسير: التفسير الميسر تحت كل آية (يُحمّل عند أول طلب ثم يُحفظ).
 * - التلاوة: لكل آية من everyayah.com مع تتبّع الآية الجارية، ويمكن تنزيل السورة للاستماع بلا إنترنت.
 * - الورد والختمة: مربوط ببند «الورد القرآني» في جدول اليوم وهدفه من الإعدادات.
 * - موضع القراءة والعلامة والختمة على هذا الجهاز فقط.
 * يعتمد على: app.js (S, render, esc, toast, view, todayKey, getDay, setVal, isTargeted, BY_ID)
 *           و tools.js و adhkar.js (FONT_SIZES) و dua.js (AR_NUM, COPY_ICON).
 */
let qData = null, qLoading = null, qError = false, qLines = null;
let qTafsir = null, qTafsirLoading = null;
let qSearchText = null, qSearchLoading = null;
const qFetch = url => fetch(url).then(r => (r.ok ? r.json() : Promise.reject(r.status)));
function loadQuran() {
  if (qData) return Promise.resolve(qData);
  if (!qLoading) {
    qLoading = Promise.all([qFetch('data/quran.json?v=2'), qFetch('data/quran-lines.json?v=1')])
      .then(([d, l]) => { qLines = l; qData = d; qIndex(); return d; })
      .catch(e => { qLoading = null; throw e; });
  }
  return qLoading;
}
function loadTafsir() {
  if (qTafsir) return Promise.resolve(qTafsir);
  if (!qTafsirLoading) {
    qTafsirLoading = qFetch('data/tafsir.json?v=1').then(d => { qTafsir = d; return d; })
      .catch(e => { qTafsirLoading = null; throw e; });
  }
  return qTafsirLoading;
}
function loadSearch() {
  if (qSearchText) return Promise.resolve(qSearchText);
  if (!qSearchLoading) {
    qSearchLoading = qFetch('data/quran-search.json?v=1')
      .then(d => { qSearchText = d.text.map(s => s.map(qNorm)); return qSearchText; })
      .catch(e => { qSearchLoading = null; throw e; });
  }
  return qSearchLoading;
}

/* ---------- فهارس محسوبة ---------- */
const qIdx = { pageFirst: [], juzFirst: [], hizbFirst: [], cum: [] };
function qIndex() {
  let g = 0;
  qData.surahs.forEach((su, s) => {
    qIdx.cum[s + 1] = g;   // رقم الآية العام = cum[s] + a
    g += su.count;
    qData.page[s].forEach((p, i) => { if (!qIdx.pageFirst[p]) qIdx.pageFirst[p] = [s + 1, i + 1]; });
    qData.juz[s].forEach((j, i) => { if (!qIdx.juzFirst[j]) qIdx.juzFirst[j] = [s + 1, i + 1]; });
    // hq = ربع الحزب (١–٢٤٠)؛ الحزب h يبدأ مع الربع 4h−3
    qData.hq[s].forEach((q, i) => { const h = (q + 3) / 4; if (Number.isInteger(h) && !qIdx.hizbFirst[h]) qIdx.hizbFirst[h] = [s + 1, i + 1]; });
  });
}
const qSurah = s => qData.surahs[s - 1];
const qPageOf = (s, a) => qData.page[s - 1][a - 1];
const qJuzOf = (s, a) => qData.juz[s - 1][a - 1];
// آخر آية في صفحة p
function qPageLast(p) {
  if (p >= 604) return [114, 6];
  const [s, a] = qIdx.pageFirst[p + 1];
  return a > 1 ? [s, a - 1] : [s - 1, qSurah(s - 1).count];
}
const qBefore = (x, y) => x[0] < y[0] || (x[0] === y[0] && x[1] < y[1]);

/* ---------- التخزين على الجهاز ---------- */
const qKey = () => 'rafiq.quran.' + (S.session ? S.session.user.id : 'anon');
function qStore() {
  let o = null;
  try { o = JSON.parse(localStorage.getItem(qKey())); } catch (e) { o = null; }
  o = o && typeof o === 'object' ? o : {};
  const pos = x => (x && Number.isInteger(x.s) && x.s >= 1 && x.s <= 114 && Number.isInteger(x.a) && x.a >= 1 ? x : null);
  const kh = o.kh && typeof o.kh === 'object' ? o.kh : {};
  // العلامات: { k: 'p', p } صفحة، أو { k: 'a', s, a } آية؛ t وقت الحفظ
  let marks = Array.isArray(o.marks) ? o.marks.filter(m => m && Number.isFinite(m.t) && (m.k === 'p'
    ? Number.isInteger(m.p) && m.p >= 1 && m.p <= 604 : m.k === 'a' && pos(m))) : [];
  if (!Array.isArray(o.marks) && pos(o.mark)) marks = [{ k: 'a', s: o.mark.s, a: o.mark.a, t: Date.now() }];
  return {
    last: pos(o.last), marks,
    hifz: Array.isArray(o.hifz) ? [...new Set(o.hifz.filter(s => Number.isInteger(s) && s >= 1 && s <= 114))] : [],
    kh: { page: Number.isInteger(kh.page) && kh.page >= 1 && kh.page <= 604 ? kh.page : 1, done: Number.isInteger(kh.done) && kh.done > 0 ? kh.done : 0 },
    reciter: QR_RECITERS.some(r => r.id === o.reciter) ? o.reciter : QR_RECITERS[0].id,
  };
}
function qSave(o) { try { localStorage.setItem(qKey(), JSON.stringify(o)); } catch (e) { /* لا شيء */ } }
const qUpdate = fn => { const o = qStore(); fn(o); qSave(o); return o; };

/* ---------- التلاوة ---------- */
const QR_RECITERS = [
  { id: 'ar.alafasy', name: 'مشاري راشد العفاسي', ea: 'Alafasy_128kbps' },
  { id: 'ar.husary', name: 'محمود خليل الحصري', ea: 'Husary_128kbps' },
  { id: 'ar.minshawi', name: 'محمد صديق المنشاوي', ea: 'Minshawy_Murattal_128kbps' },
  { id: 'ar.abdulbasitmurattal', name: 'عبد الباسط عبد الصمد', ea: 'Abdul_Basit_Murattal_64kbps' },
  { id: 'ar.mahermuaiqly', name: 'ماهر المعيقلي', ea: 'MaherAlMuaiqly128kbps' },
  { id: 'ar.abdurrahmaansudais', name: 'عبد الرحمن السديس', ea: 'Abdurrahmaan_As-Sudais_64kbps' },
  { id: 'ar.saoodshuraym', name: 'سعود الشريم', ea: 'Saood_ash-Shuraym_64kbps' },
];
const qPlay = { on: false, paused: false, s: 0, a: 0, basmala: false, audio: null };
// تلاوة الآية من everyayah.com (يسمح بالحفظ على الجهاز؛ عامل الخدمة يقدّم المحفوظ أولاً)
const qReciter = id => QR_RECITERS.find(x => x.id === (id || qStore().reciter)) || QR_RECITERS[0];
function qAudioURL(s, a, rid) {
  const p3 = n => String(n).padStart(3, '0');
  return `https://everyayah.com/data/${qReciter(rid).ea}/${p3(s)}${p3(a)}.mp3`;
}
function qAudioEl() {
  if (qPlay.audio) return qPlay.audio;
  const a = new Audio();
  a.preload = 'auto';
  a.addEventListener('ended', qNextAyah);
  a.addEventListener('error', () => { if (qPlay.on) { qStop(); toast(qDlHas(qPlay.s) ? 'تعذّر تشغيل التلاوة' : 'تعذّر تشغيل التلاوة — تحقق من الاتصال، أو نزّل السورة للاستماع بلا إنترنت'); } });
  qPlay.audio = a;
  return a;
}
function qStart(s, a) {
  if (typeof rdStop === 'function') rdStop();   // لا تلاوتان معاً: توقف الإذاعة
  qPlay.on = true; qPlay.paused = false; qPlay.s = s; qPlay.a = a;
  qPlay.basmala = a === 1 && s !== 1 && s !== 9;     // البسملة قبل أول السورة (تسجيل بسملة الفاتحة)
  qPlayCurrent();
}
function qPlayCurrent() {
  const el = qAudioEl();
  el.src = qPlay.basmala ? qAudioURL(1, 1) : qAudioURL(qPlay.s, qPlay.a);
  el.play().catch(() => { /* يُعالج في error أو بعد تفاعل المستخدم */ });
  qSyncPlaying();
}
function qNextAyah() {
  if (!qPlay.on) return;
  if (qPlay.basmala) qPlay.basmala = false;
  else if (qPlay.a < qSurah(qPlay.s).count) qPlay.a++;
  else if (qPlay.s < 114) { qPlay.s++; qPlay.a = 1; qPlay.basmala = qPlay.s !== 9; }
  else { qStop(); return; }
  qPlayCurrent();
}
function qPauseToggle() {
  const el = qAudioEl();
  if (qPlay.paused) { el.play().catch(() => {}); qPlay.paused = false; } else { el.pause(); qPlay.paused = true; }
  qSyncPlaying();
}
function qStop() {
  if (qPlay.audio) { qPlay.audio.pause(); qPlay.audio.removeAttribute('src'); qPlay.audio.load(); }
  qPlay.on = false; qPlay.paused = false;
  qSyncPlaying();
}
// تحديث الآية المضيئة وشريط التشغيل في مكانهما
function qSyncPlaying(follow = true) {
  document.querySelectorAll('.qa.playing').forEach(x => x.classList.remove('playing'));
  if (qPlay.on && qState.screen === 'read' && (qState.s === qPlay.s || pgEl()) && !qPlay.basmala) {
    if (pgEl() && follow && !qPlay.paused && !document.querySelector(qaSel(qPlay.s, qPlay.a))) { qSetSurah(qPlay.s); qRewindow(qPageOf(qPlay.s, qPlay.a)); }
    const parts = document.querySelectorAll(qaSel(qPlay.s, qPlay.a)), el = parts[0];
    if (el) {
      parts.forEach(x => x.classList.add('playing'));
      if (follow && !qPlay.paused) {
        if (pgEl()) { const i = pgPageOf(el); if (i >= 0 && i !== pgIndex()) pgGo(i); }
        else el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    }
  }
  const bar = document.getElementById('qPlayer');
  if (bar) bar.outerHTML = qPlayerHTML();
  if ('mediaSession' in navigator && qPlay.on) {
    try {
      const r = QR_RECITERS.find(x => x.id === qStore().reciter);
      navigator.mediaSession.metadata = new MediaMetadata({ title: `سورة ${qSurah(qPlay.s).name} — الآية ${qPlay.a}`, artist: r ? r.name : '', album: 'القرآن الكريم' });
      navigator.mediaSession.setActionHandler('play', () => { if (qPlay.paused) qPauseToggle(); });
      navigator.mediaSession.setActionHandler('pause', () => { if (!qPlay.paused) qPauseToggle(); });
      navigator.mediaSession.setActionHandler('nexttrack', qNextAyah);
    } catch (e) { /* غير مدعوم */ }
  }
}
function qPlayerHTML() {
  if (!qPlay.on) return '<div id="qPlayer" hidden></div>';
  const st = qStore();
  return `<div id="qPlayer" class="q-player" role="region" aria-label="مشغّل التلاوة">
    <button class="q-pbtn" data-q-pause aria-label="${qPlay.paused ? 'متابعة' : 'إيقاف مؤقت'}">${qPlay.paused
      ? '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z"/></svg>'
      : '<svg viewBox="0 0 24 24"><path d="M8 5h3v14H8zM13 5h3v14h-3z"/></svg>'}</button>
    <div class="q-pinfo">
      <button data-q-goto="${qPlay.s}:${qPlay.a}">سورة ${qSurah(qPlay.s).name} · ${qPlay.basmala ? 'البسملة' : `الآية ${AR_NUM(qPlay.a)}`}</button>
      <button class="q-rc" data-q-rc aria-haspopup="listbox" aria-expanded="${!!qState.rcOpen}">${(QR_RECITERS.find(r => r.id === st.reciter) || QR_RECITERS[0]).name}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg></button>
    </div>
    ${qState.rcOpen ? `<div class="q-rc-menu" role="listbox" aria-label="اختر القارئ"><small>القارئ</small>${QR_RECITERS.map(r => `
      <button role="option" aria-selected="${r.id === st.reciter}" data-q-rc-pick="${r.id}"><span>${r.name}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></button>`).join('')}</div>` : ''}
    <button class="q-pbtn ghost" data-q-stop aria-label="إيقاف التلاوة"><svg viewBox="0 0 24 24"><path d="M7 7h10v10H7z"/></svg></button>
  </div>`;
}

/* ---------- البحث ---------- */
const qNorm = s => String(s).replace(/[ً-ٰٟۖ-ۭـ]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim();
const qDigits = s => String(s).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
function qSearchHTML() {
  const raw = qState.q.trim();
  if (!raw) return '';
  const ref = /^(\d{1,3})\s*[:\-/ ]\s*(\d{1,3})$/.exec(qDigits(raw));
  if (ref) {
    const s = +ref[1], a = +ref[2];
    if (s >= 1 && s <= 114 && a >= 1 && a <= qSurah(s).count) return `<div class="dk-list">${qResultRow(s, a)}</div>`;
    return '<p class="m-msg">لا توجد آية بهذا الرقم.</p>';
  }
  const nq = qNorm(raw), bare = x => qNorm(x).replace(/^ال/, '');
  const surahs = qData.surahs.filter(su => bare(su.name).includes(bare(nq)) || String(su.n) === qDigits(raw));
  const sRows = surahs.slice(0, 6).map(qSurahRow).join('');
  if (nq.length < 2) return sRows ? `<div class="dk-list">${sRows}</div>` : '';
  if (!qSearchText) {
    loadSearch().then(() => { const el = document.getElementById('qList'); if (el && qState.q) el.innerHTML = qSearchHTML(); })
      .catch(() => { const el = document.getElementById('qList'); if (el) el.innerHTML = '<p class="m-msg">تعذّر تحميل البحث الآن.</p>'; });
    return `${sRows ? `<div class="dk-list">${sRows}</div>` : ''}<p class="m-msg">جارٍ البحث…</p>`;
  }
  const hits = [];
  qSearchText.forEach((ay, s) => ay.forEach((t, i) => { if (t.includes(nq)) hits.push([s + 1, i + 1]); }));
  const head = `<h2 class="dk-sec">${hits.length ? `${AR_NUM(hits.length)} ${hits.length === 1 ? 'آية' : hits.length === 2 ? 'آيتان' : hits.length <= 10 ? 'آيات' : 'آية'}${hits.length > 60 ? ' — أول ٦٠' : ''}` : 'لا توجد نتائج'}</h2>`;
  return `${sRows ? `<h2 class="dk-sec">السور</h2><div class="dk-list">${sRows}</div>` : ''}${head}
    ${hits.length ? `<div class="dk-list">${hits.slice(0, 60).map(([s, a]) => qResultRow(s, a)).join('')}</div>` : ''}`;
}
function qResultRow(s, a) {
  return `<button class="dk-cat q-res" data-q-goto="${s}:${a}">
    <span class="dk-cat-text"><small>سورة ${qSurah(s).name} · الآية ${AR_NUM(a)}</small><b class="q-res-text">${esc(qData.text[s - 1][a - 1])}</b></span></button>`;
}

/* ---------- الفهرس ---------- */
const qState = { screen: 'index', tab: 'surahs', s: 1, mode: 'read', sel: null, q: '', jump: null, wird: null, sheet: null, mp: null };
// الآية في الصفحة تُعرف بسورتها ورقمها (صفحة المصحف قد تضم أكثر من سورة)
// زخرفة رأس السورة: خط رفيع على كل جانب ينتهي بنجمة ثمانية من الخارج ونقطة من الداخل (رسم خاص برفيق)
const QM_ORN = (() => {
  let d = '';
  for (let i = 0; i < 16; i++) { const a = Math.PI / 8 * i, r = i % 2 ? 3.2 : 7; d += (i ? 'L' : 'M') + (8 + r * Math.cos(a)).toFixed(2) + ' ' + (8 + r * Math.sin(a)).toFixed(2); }
  return `<svg class="mh-orn" viewBox="0 0 120 16" preserveAspectRatio="xMaxYMid meet" aria-hidden="true"><path d="${d}Z"/><path class="ln" d="M19 8H108"/><circle cx="114" cy="8" r="2.2"/></svg>`;
})();
const qaSel = (s, a) => `.qa[data-s="${s}"][data-a="${a}"]`;
function qSurahRow(su) {
  const hz = (qHifzNow || qHifzSet()).has(su.n);
  return `<button class="dk-cat q-row" data-q-goto="${su.n}:1" aria-label="سورة ${su.name}${hz ? '، محفوظة' : ''}">
    <span class="nw-n${hz ? ' done' : ''}">${hz ? '✓' : AR_NUM(su.n)}</span>
    <span class="dk-cat-text"><b>${su.name}</b><small>${su.type === 'm' ? 'مكية' : 'مدنية'} · ${AR_NUM(su.count)} آية · صفحة ${AR_NUM(qPageOf(su.n, 1))}</small></span>
    <span class="tl-chev" aria-hidden="true">‹</span></button>`;
}
function qJuzRow(j) {
  const [s, a] = qIdx.juzFirst[j];
  return `<button class="dk-cat q-row" data-q-goto="${s}:${a}">
    <span class="nw-n">${AR_NUM(j)}</span>
    <span class="dk-cat-text"><b>الجزء ${AR_NUM(j)}</b><small>يبدأ من سورة ${qSurah(s).name} · الآية ${AR_NUM(a)} · صفحة ${AR_NUM(qPageOf(s, a))}</small></span>
    <span class="tl-chev" aria-hidden="true">‹</span></button>`;
}
function qHizbRow(h) {
  const [s, a] = qIdx.hizbFirst[h];
  return `<button class="dk-cat q-row" data-q-goto="${s}:${a}">
    <span class="nw-n">${AR_NUM(h)}</span>
    <span class="dk-cat-text"><b>الحزب ${AR_NUM(h)}</b><small>الجزء ${AR_NUM(Math.ceil(h / 2))} · يبدأ من سورة ${qSurah(s).name} · الآية ${AR_NUM(a)} · صفحة ${AR_NUM(qPageOf(s, a))}</small></span>
    <span class="tl-chev" aria-hidden="true">‹</span></button>`;
}
// الصفحات: شبكة أرقام مقسّمة على الأجزاء، وتحت كل رقم سورة أول آية فيه
function qPagesGridHTML() {
  let h = '', j = 0;
  for (let p = 1; p <= 604; p++) {
    const [s, a] = qIdx.pageFirst[p], pj = qJuzOf(s, a);
    if (pj !== j) { h += `${j ? '</div>' : ''}<h3 class="q-pg-juz">الجزء ${AR_NUM(pj)}</h3><div class="q-pg-grid">`; j = pj; }
    h += `<button class="q-pg-tile" data-q-goto="${s}:${a}" aria-label="صفحة ${p}، سورة ${qSurah(s).name}"><b>${AR_NUM(p)}</b><small>${qSurah(s).name}</small></button>`;
  }
  return h + '</div>';
}
function qListHTML() {
  if (qState.q.trim()) return qSearchHTML();
  if (qState.tab === 'pages') return `<div class="q-pages-list">${qPagesGridHTML()}</div>`;
  qHifzNow = qHifzSet();
  return `<div class="dk-list">${qState.tab === 'juz'
    ? Array.from({ length: 30 }, (_, i) => qJuzRow(i + 1)).join('')
    : qState.tab === 'hizb' ? Array.from({ length: 60 }, (_, i) => qHizbRow(i + 1)).join('')
    : qData.surahs.map(qSurahRow).join('')}</div>`;
}

function qWird() {
  const st = qStore(), goal = Math.max(1, Math.min(604, parseInt(S.settings.quranTarget, 10) || 1));
  const from = st.kh.page, to = Math.min(604, from + goal - 1);
  return { st, goal, from, to, start: qIdx.pageFirst[from], end: qPageLast(to), today: Number(getDay(todayKey()).v.quran) || 0 };
}
function qWirdHTML() {
  const w = qWird(), pct = Math.round((w.from - 1) / 604 * 100), done = w.today >= w.goal;
  const pages = w.from === w.to ? `صفحة ${AR_NUM(w.from)}` : `الصفحات ${AR_NUM(w.from)}–${AR_NUM(w.to)}`;
  return `<div class="q-wird">
    <div class="q-wird-head"><b>الورد اليومي</b><small>${w.st.kh.done ? `الختمة ${AR_NUM(w.st.kh.done + 1)} · ` : ''}قرأت اليوم ${AR_NUM(w.today)} من ${AR_NUM(w.goal)} ${w.goal >= 3 && w.goal <= 10 ? 'صفحات' : 'صفحة'}</small></div>
    <div class="meter q-meter"><i style="width:${pct}%"></i></div>
    <p class="q-wird-range">${done ? '<span class="q-ok">✓ أتممت ورد اليوم — زادك الله · </span>' : ''}الورد${done ? ' التالي' : ''}: ${pages}<br>
      <small>من سورة ${qSurah(w.start[0]).name} (${AR_NUM(w.start[1])}) إلى سورة ${qSurah(w.end[0]).name} (${AR_NUM(w.end[1])}) · الختمة ${AR_NUM(pct)}٪</small></p>
    <div class="q-wird-btns">
      <button class="btn-soft-row q-btn" data-q-wird-read>اقرأ الورد</button>
      <button class="btn-soft-row q-btn ok" data-q-wird-done>أتممته ✓</button>
    </div>
    <details class="q-wird-set"><summary>تعديل موضع الختمة</summary>
      <label>أبدأ الورد القادم من صفحة <input type="number" id="qKhPage" min="1" max="604" inputmode="numeric" value="${w.from}"></label>
      <button class="link-btn" data-q-kh-save>حفظ</button>
      <small>الهدف اليومي (${AR_NUM(w.goal)} ${w.goal > 2 && w.goal <= 10 ? 'صفحات' : 'صفحة'}) يُغيَّر من الإعدادات ← الورد القرآني.</small>
    </details>
  </div>`;
}

function renderQuranIndex() {
  const st = qStore();
  const posRow = (x, label, icon) => `<button class="dk-cat q-row" data-q-goto="${x.s}:${x.a}">
      <span class="tl-ic">${icon}</span>
      <span class="dk-cat-text"><small>${label}</small><b>سورة ${qSurah(x.s).name} · الآية ${AR_NUM(x.a)}</b></span>
      <span class="tl-chev" aria-hidden="true">‹</span></button>`;
  const rows = [
    st.last ? posRow(st.last, `تابع القراءة · صفحة ${AR_NUM(qPageOf(st.last.s, st.last.a))}`, '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6.5C10 5 7 4.5 4 5v14c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5Z"/><path d="M12 6.5v14"/></svg>') : '',
  ].join('');
  return `<div class="topbar"><button class="circle-btn" data-tool-back aria-label="رجوع لأدوات الرحلة">›</button><span></span><span style="width:44px"></span></div>
  <h1 class="large-title">القرآن الكريم</h1>
  <label class="nm-search q-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></svg>
    <input type="search" id="qSearch" placeholder="ابحث عن سورة أو كلمة أو 2:255" value="${esc(qState.q)}" aria-label="ابحث في القرآن الكريم"></label>
  <div id="qHome"${qState.q.trim() ? ' hidden' : ''}>
    ${rows ? `<div class="dk-list q-pos">${rows}</div>` : ''}
    ${qMarksHTML()}
    ${qWirdHTML()}
    <div class="seg q-tabs" role="group" aria-label="الفهرس">
      <button data-q-tab="surahs" aria-pressed="${qState.tab === 'surahs'}">السور</button>
      <button data-q-tab="juz" aria-pressed="${qState.tab === 'juz'}">الأجزاء</button>
      <button data-q-tab="hizb" aria-pressed="${qState.tab === 'hizb'}">الأحزاب</button>
      <button data-q-tab="pages" aria-pressed="${qState.tab === 'pages'}">الصفحات</button>
    </div>
  </div>
  <div id="qList">${qListHTML()}</div>
  ${qPlayerHTML()}
  <p class="footnote">${esc(qData.source.text)} — <a href="${qData.source.link}" target="_blank" rel="noopener">qurancomplex.gov.sa</a><br>
    التفسير الميسر من مجمع الملك فهد لطباعة المصحف الشريف · التلاوات من everyayah.com</p>`;
}

/* ---------- القارئ ---------- */
function qAyahHTML(s, a) {
  const sel = qState.sel === a ? ' sel' : '', pl = qPlay.on && qPlay.s === s && qPlay.a === a && !qPlay.basmala ? ' playing' : '';
  const txt = `<span class="qa${sel}${pl}" data-s="${s}" data-a="${a}" role="button" tabindex="0">${esc(qData.text[s - 1][a - 1])} <span class="qn">${AR_NUM(a)}</span></span>`;
  const w = qState.wird;
  const end = w && w.end[0] === s && w.end[1] === a
    ? '<button class="q-wird-end" data-q-wird-done>نهاية ورد اليوم — أتممته ✓</button>' : '';
  return txt + end;
}
function qReadBody(s) {
  const su = qSurah(s);
  if (qState.mode === 'tafsir') {
    if (!qTafsir) {
      loadTafsir().then(() => { if (qOpen() && qState.screen === 'read') render(); })
        .catch(() => { toast('تعذّر تحميل التفسير — تحقق من الاتصال'); qState.mode = 'read'; if (qOpen()) render(); });
      return '<p class="subtitle q-loading">جارٍ تحميل التفسير الميسر… (مرة واحدة فقط)</p>';
    }
    let out = '';
    for (let a = 1; a <= su.count; a++) {
      out += `<div class="q-tf"><p class="q-text">${qAyahHTML(s, a)}</p><p class="q-tf-text">${esc(qTafsir.text[s - 1][a - 1])}</p></div>`;
    }
    return out;
  }
  let out = '', a = 1;
  while (a <= su.count) {
    const p = qPageOf(s, a);
    let spans = '', juz = 0;
    for (; a <= su.count && qPageOf(s, a) === p; a++) {
      const jf = qIdx.juzFirst[qJuzOf(s, a)];
      if (jf[0] === s && jf[1] === a) juz = qJuzOf(s, a);   // يبدأ جزء في هذه الصفحة
      spans += qAyahHTML(s, a) + ' ';
    }
    out += `<section class="q-page" data-p="${p}">
      ${juz ? `<div class="q-juz">الجزء ${AR_NUM(juz)}</div>` : ''}
      <p class="q-text">${spans}</p>
      <div class="q-pno"><span>${AR_NUM(p)}</span></div>
    </section>`;
  }
  return out;
}
// وضع الصفحات: المصحف كله صفحةً صفحة كما طُبع (data/quran-lines.json)، بلا فاصل بين السور.
// نرسم نافذة من الصفحات حول الصفحة الحالية، وتتحرك النافذة عند الاقتراب من طرفها؛ والشريط العلوي يتبع سورة الصفحة الظاهرة.
const qTokC = {};
const qTok = (s, a) => qTokC[s * 1000 + a] || (qTokC[s * 1000 + a] = qData.text[s - 1][a - 1].split(' '));
const QW = 3;   // صفحات على كل جانب (أقل رسماً عند الفتح؛ النافذة تتحرك مع التقليب)
let qWinT = 0;
function qMushafLineHTML(L) {
  if (!L) return '<div class="ml"></div>';
  if (L[0] === 'h') return `<div class="ml mh">${QM_ORN}<b>سورة ${qSurah(L[1]).name}</b>${QM_ORN}</div>`;
  if (L[0] === 'b') return `<div class="ml mb">${esc(qData.basmala)}</div>`;
  let h = '';
  for (const [s, a, w0, w1] of L) {
    const toks = qTok(s, a);
    const cls = `qa${qState.s === s && qState.sel === a ? ' sel' : ''}${qPlay.on && qPlay.s === s && qPlay.a === a && !qPlay.basmala ? ' playing' : ''}`;
    for (let k = w0; k <= w1; k++) {
      // مسافة بعد كل كلمة: يتجاهلها ترتيب السطر المطبوع (flex)، وتلزم حين ينساب النص فقرةً في الخط الكبير
      h += `<span class="${cls}" data-s="${s}" data-a="${a}"${k === 0 ? ' role="button" tabindex="0"' : ''}>${k < toks.length ? esc(toks[k]) : `<i class="qn">${AR_NUM(a)}</i>`}</span> `;
    }
  }
  return `<div class="ml">${h}</div>`;
}
// سور الصفحة بترتيبها (من رؤوس السور والآيات)
function qPageSurahs(p) {
  const ss = [];
  for (const L of qLines.pages[p - 1]) {
    if (!L) continue;
    if (L[0] === 'h') { if (!ss.includes(L[1])) ss.push(L[1]); continue; }
    if (L[0] === 'b') continue;
    for (const r of L) if (!ss.includes(r[0])) ss.push(r[0]);
  }
  return ss;
}
function qPagesHTML() {
  let p = qState.mp;
  if (!p || !qPageSurahs(p).includes(qState.s)) p = qState.mp = qPageOf(qState.s, 1);
  const p0 = Math.max(1, p - QW), p1 = Math.min(604, p + QW), w = qState.wird;
  const wEnd = w ? qPageOf(w.end[0], w.end[1]) : 0;
  const pages = [], ids = [];
  for (let q = p0; q <= p1; q++) {
    const lines = qLines.pages[q - 1], first = lines.find(L => L && Array.isArray(L[0]))[0];
    pages.push({ html: `<i class="q-pgmeta" data-j="${qJuzOf(first[0], first[1])}" data-p="${q}" data-ss="${qPageSurahs(q).join(',')}" hidden></i>
      <div class="mp${q <= 2 ? ' mp-open' : ''}" data-mp="${q}">${lines.map(qMushafLineHTML).join('')}</div>`, cls: 'q-pg q-mp' });
    ids.push(q);
    if (q === wEnd) { pages.push({ html: '<button class="q-wird-end" data-q-wird-done>نهاية ورد اليوم — أتممته ✓</button>', cls: 'pg-end' }); ids.push('w'); }
  }
  qState.win = [p0, p1];
  qState.winPages = ids;
  qState.page = ids.indexOf(p);
  qState.posLabel = i => (ids[i] === 'w' ? 'نهاية الورد' : `صفحة ${AR_NUM(ids[i])} من ${AR_NUM(604)}`);
  return pagerHTML(pages, { cls: 'q-pager q-mushaf' });
}
// تحريك النافذة حول الصفحة الحالية في مكانها (بلا إعادة رسم الشاشة)
function qRewindow(target) {
  const pg = pgEl();
  if (!pg || !pg.classList.contains('q-mushaf') || !qOpen()) return;
  const cur = qState.winPages && qState.winPages[pgIndex()];
  if (target) qState.mp = target; else if (typeof cur === 'number') qState.mp = cur;
  const tmp = document.createElement('div');
  tmp.innerHTML = qPagesHTML();
  pg.replaceChildren(...tmp.querySelector('[data-pager]').children);
  qFitMushaf();
  pgGo(qState.page, false);
  // نفس رقم الموضع في النافذة الجديدة لا يُطلق حدث تمرير: نحدّث الشريطين يدوياً
  const pos = pg.parentElement && pg.parentElement.querySelector('[data-pg-pos]');
  if (pos) pos.textContent = qState.posLabel(qState.page);
  if (qState.syncHead) qState.syncHead(qState.page);
}
// تغيّر سورة الشريط العلوي (عند التقليب إلى سورة أخرى أو الضغط على آية منها)
function qSetSurah(s) {
  if (!s || s === qState.s) return;
  if (qState.sel) { document.querySelectorAll('.qa.sel').forEach(x => x.classList.remove('sel')); qState.sel = null; qState.sheet = null; qRedrawSheet(); }
  qState.s = s;
  const su = qSurah(s), name = document.querySelector('.qh-name'), small = document.querySelector('.qh-side small');
  if (name) name.textContent = `سورة ${su.name}`;
  if (small) {
    const pn = document.getElementById('qhPage');
    small.innerHTML = `${su.type === 'm' ? 'مكية' : 'مدنية'} · ${AR_NUM(su.count)} آية · صفحة <span id="qhPage">${pn ? pn.textContent : AR_NUM(qPageOf(s, 1))}</span>`;
  }
}
// حجم الخط: أطول سطر يملأ العرض، والسطور الخمسة عشر تملأ الارتفاع. السطر القصير (آخر سورة) يُوسَّط ولا يُمطّ.
// عرض كل سطر يُقاس مرة بخط المصحف على canvas ويُحفظ لكل صفحة.
const qMeasure = document.createElement('canvas').getContext('2d');
const qLineW = {};
const QM_FONT = '20px "KFGQPC Hafs"';
// عرض السطر المعتاد بهذا الخط عند 20px (النسبة ٩٠٪ من سطور المصحف كلها، قيس مرة): حجم واحد لكل السور
const QM_REF = 370;
// حجم خط المصحف في التقليب: ١ = الحجم الذي يُظهر الصفحة كاملة في الشاشة.
// الأصغر يصغّر الصفحة بسطورها، والأكبر يلفّ كل سطر على أكثر من سطر وتُمرَّر الصفحة لأسفل (الآيات نفسها لا تتغير)
const QM_SCALES = [0.85, 1, 1.15, 1.3, 1.5, 1.75, 2];
const QM_SCALE_KEY = 'rafiq.mushafScale';
function qmScale() {
  let v;
  try { v = Number(localStorage.getItem(QM_SCALE_KEY)); } catch (e) { v = 1; }
  return QM_SCALES.includes(v) ? v : 1;
}
function qFitMushaf() {
  const pg = pgEl();
  if (!pg || !pg.classList.contains('q-mushaf')) return;
  pgFit();
  pg.classList.remove('q-big');   // القياس دائماً على الصفحة بحجمها العادي (لا الممتدة بالخط الكبير)
  const mps = [...pg.querySelectorAll('.mp')];
  // الصفحات خارج الشاشة لا تُرسم (content-visibility)، فالقياس من الصفحة الظاهرة
  const vis = (pg.children[pgIndex()] || pg.children[qState.page || 0] || pg).querySelector('.mp') || mps[0];
  if (!mps.length || !vis || !vis.clientHeight) return;
  const ready = !document.fonts || document.fonts.check(QM_FONT);
  qMeasure.font = QM_FONT;
  for (const mp of mps) {
    const p = Number(mp.dataset.mp);
    const ws = qLineW[p] || [...mp.children].map(l => (l.classList.contains('mh') || l.classList.contains('mb') ? 0
      : qMeasure.measureText([...l.children].map(x => x.textContent).join(' ')).width));
    if (ready) qLineW[p] = ws;
    mp._ws = ws;
  }
  // عرض السطور بخط الحاسوب يتفاوت عن المطبوع: الحجم مضبوط على السطر المعتاد، والأعرض منه يُصغَّر وحده
  const W = vis.clientWidth * .985, lineH = vis.clientHeight / 15;
  const sc = qmScale(), big = sc > 1;
  const fs = Math.min(lineH / 1.55, 20 * W / QM_REF) * sc;
  pg.classList.toggle('q-big', big);
  pg.style.setProperty('--mfs', fs.toFixed(2) + 'px');
  pg.style.setProperty('--mlh', (big ? fs * 2.1 : lineH * Math.min(1, sc)).toFixed(2) + 'px');
  for (const mp of mps) {
    const p = Number(mp.dataset.mp);
    [...mp.children].forEach((l, i) => {
      const w = mp._ws[i] * fs / 20;
      l.style.fontSize = !big && w > W ? (fs * W / w).toFixed(2) + 'px' : '';
      l.classList.toggle('c', p <= 2 || (mp._ws[i] > 0 && mp._ws[i] < QM_REF * .55));   // سطر قصير في آخر سورة
    });
  }
}
let qResizeT = 0;
window.addEventListener('resize', () => { clearTimeout(qResizeT); qResizeT = setTimeout(qFitMushaf, 120); });

function qSheetHTML() {
  const s = qState.s, a = qState.sel;
  if (!a) return '<div id="qSheet" hidden></div>';
  const marked = qMarkAt('a', s, a) >= 0;
  const tf = qState.sheet === 'tafsir'
    ? `<div class="q-sheet-tf">${qTafsir ? esc(qTafsir.text[s - 1][a - 1]) : 'جارٍ تحميل التفسير…'}</div>` : '';
  return `<div id="qSheet" class="q-sheet" role="dialog" aria-label="خيارات الآية">
    <div class="q-sheet-head"><b>سورة ${qSurah(s).name} · الآية ${AR_NUM(a)}</b>
      <button class="circle-btn sm" data-q-unsel aria-label="إغلاق">✕</button></div>
    ${tf}
    <div class="q-sheet-btns">
      <button data-q-act="play"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z"/></svg>استمع من هنا</button>
      <button data-q-act="tafsir"${qState.sheet === 'tafsir' ? ' aria-pressed="true"' : ''}><svg viewBox="0 0 24 24"><path d="M5 4h11l3 3v13H5z"/><path d="M8 10h8M8 14h8M8 18h5"/></svg>التفسير</button>
      <button data-q-act="copy">${COPY_ICON}نسخ</button>
      <button data-q-act="mark"${marked ? ' aria-pressed="true"' : ''}><svg viewBox="0 0 24 24"><path d="M7 4h10v16l-5-3.5L7 20z"/></svg>${marked ? 'محفوظة' : 'ضع علامة'}</button>
    </div>
  </div>`;
}
// شريط القارئ على الهاتف الضيق: زر واحد للتبديل بين التمرير والتقليب (يعرض الطريقة التي ينقلك إليها)
function qReadModeBtn() {
  const to = readMode() === 'pages' ? 'scroll' : 'pages';
  return `<button class="circle-btn sm q-rm" data-read-mode="${to}" aria-label="${to === 'pages' ? 'التبديل إلى تقليب الصفحات' : 'التبديل إلى التمرير'}">${READ_IC[to]}</button>`;
}
function renderQuranRead() {
  qState.mode = 'read';   // وضع «مع التفسير» أُزيل؛ التفسير متاح لكل آية من لوحتها
  const s = qState.s, su = qSurah(s), fs = FONT_SIZES[qFont()];
  const prev = s > 1 ? qSurah(s - 1) : null, next = s < 114 ? qSurah(s + 1) : null;
  return `<div class="topbar">
    <button class="circle-btn" data-q-back aria-label="رجوع للفهرس">›</button>
    <div class="dk-font" role="group" aria-label="أدوات القراءة">
      ${qReadModeBtn()}
      <span class="q-pop-wrap"><button class="circle-btn sm q-aa" data-q-aa aria-label="حجم الخط" aria-expanded="${!!qState.aaOpen}">Aa</button>${qState.aaOpen ? (readMode() === 'pages'
        ? `<span class="q-aa-menu" role="group" aria-label="حجم خط المصحف">
        <button class="circle-btn sm" data-q-mscale="-1" aria-label="تصغير الخط">ـأ</button><button class="circle-btn sm q-mfit" data-q-mscale="0" aria-label="الصفحة كاملة في الشاشة" aria-pressed="${qmScale() === 1}">${READ_IC.pages}</button><button class="circle-btn sm" data-q-mscale="1" aria-label="تكبير الخط">أ+</button></span>`
        : `<span class="q-aa-menu" role="group" aria-label="حجم الخط">
        <button class="circle-btn sm" data-q-font="-1" aria-label="تصغير الخط">ـأ</button><button class="circle-btn sm" data-q-font="1" aria-label="تكبير الخط">أ+</button></span>`) : ''}</span>
      <button class="circle-btn sm q-hz" data-q-hifz aria-label="وضع الحفظ: إخفاء الآيات" aria-pressed="${!!qState.hifz}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12s3.3-6 9-6 9 6 9 6-3.3 6-9 6-9-6-9-6Z"/><circle cx="12" cy="12" r="2.6"/><path d="M4 4l16 16"/></svg></button>
      <span class="q-dl-wrap"><button class="circle-btn sm q-dl" data-q-dl aria-label="تنزيل السورة للاستماع بلا إنترنت"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11"/><path d="m7.5 10.5 4.5 4.5 4.5-4.5"/><path d="M5 19.5h14"/></svg></button></span>
      <button class="circle-btn sm q-bm" data-q-bm aria-label="علامة" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4h10v16l-5-3.5L7 20z"/></svg></button>
      <button class="circle-btn sm q-playbtn" data-q-playsurah aria-label="استمع للسورة"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z"/></svg></button>
    </div>
  </div>
  <div class="qh">
    <h1 class="qh-name">سورة ${su.name}</h1>
    <span class="qh-side">
      <small>${su.type === 'm' ? 'مكية' : 'مدنية'} · ${AR_NUM(su.count)} آية · صفحة <span id="qhPage">${AR_NUM(qPageOf(s, 1))}</span></small>
      <span class="qh-juz">الجزء <span id="qhJuz">${AR_NUM(qJuzOf(s, 1))}</span></span>
    </span>
  </div>
  ${qrBadgeHTML()}
  ${qState.hifz ? qHifzBarHTML() : ''}
  ${qState.mode === 'read' && readMode() === 'pages' ? qPagesHTML() : `<div class="q-body" style="--q-fs:${fs + 5}px">
    ${s !== 1 && s !== 9 ? `<p class="q-basmala">${esc(qData.basmala)}</p>` : ''}
    ${qReadBody(s)}
  </div>
  <div class="nw-nav">
    ${next ? `<button class="nw-step" data-q-goto="${next.n}:1"><small>السورة التالية</small><b>${next.name}</b></button>` : '<span></span>'}
    ${prev ? `<button class="nw-step prev" data-q-goto="${prev.n}:1"><small>السورة السابقة</small><b>${prev.name}</b></button>` : '<span></span>'}
  </div>
  <p class="footnote">اضغط على أي آية للاستماع أو التفسير أو النسخ أو وضع علامة.</p>`}
  ${qSheetHTML()}
  ${qPlayerHTML()}`;
}

const QF_KEY = 'rafiq.quranFont';
function qFont() {
  let i;
  try { i = Number(localStorage.getItem(QF_KEY) ?? 1); } catch (e) { i = 1; }
  return Number.isInteger(i) && i >= 0 && i < FONT_SIZES.length ? i : 1;
}

function renderQuran() {
  if (!qData) {
    loadQuran().then(() => { if (qOpen()) render(); })
      .catch(() => { qError = true; if (qOpen()) render(); });
    return `<div class="topbar"><button class="circle-btn" data-tool-back aria-label="رجوع لأدوات الرحلة">›</button></div>
      <h1 class="large-title">القرآن الكريم</h1>
      <p class="subtitle">${qError ? 'تعذّر تحميل المصحف الآن. تحقق من الاتصال وحاول مرة أخرى.' : 'جارٍ تحميل المصحف…'}</p>`;
  }
  return qState.screen === 'read' ? renderQuranRead() : renderQuranIndex();
}

/* ---------- تنزيل التلاوة للاستماع بلا إنترنت ---------- */
// الملفات في ذاكرة 'rafiq-audio' (لا يمسحها تحديث التطبيق)، وقائمة المنزَّل على الجهاز: { قارئ: [سور] }
const QA_CACHE = 'rafiq-audio', QA_KEY = 'rafiq.audioDl';
let qDl = null;   // تنزيل جارٍ: { s, rid, done, total, failed }
function qDlList() {
  let o;
  try { o = JSON.parse(localStorage.getItem(QA_KEY)); } catch (e) { o = null; }
  return o && typeof o === 'object' ? o : {};
}
function qDlSave(o) { try { localStorage.setItem(QA_KEY, JSON.stringify(o)); } catch (e) { /* لا شيء */ } }
const qDlHas = (s, rid) => (qDlList()[rid || qStore().reciter] || []).includes(s);
// ملفات السورة: آياتها، والبسملة (ملف الفاتحة ١) قبل كل سورة إلا التوبة
function qDlURLs(s, rid) {
  const urls = [];
  if (s !== 9) urls.push(qAudioURL(1, 1, rid));
  for (let a = 1; a <= qSurah(s).count; a++) if (!(s === 1 && a === 1)) urls.push(qAudioURL(s, a, rid));
  return urls;
}
async function qDlStart(s) {
  if (!('caches' in window)) { toast('التنزيل غير متاح في هذا المتصفح'); return; }
  if (qDl) { toast('ينتظر انتهاء التنزيل الجاري'); return; }
  const rid = qStore().reciter, urls = qDlURLs(s, rid);
  qDl = { s, rid, done: 0, total: urls.length, failed: 0 };
  qSyncDlBtn();
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* لا شيء */ }
  const cache = await caches.open(QA_CACHE);
  let i = 0;
  const worker = async () => {
    while (i < urls.length) {
      const u = urls[i++];
      let ok = !!(await cache.match(u));
      for (let tries = 0; !ok && tries < 3; tries++) {
        try { const res = await fetch(u, { mode: 'cors' }); if (res.ok) { await cache.put(u, res); ok = true; } } catch (e) { /* نعيد المحاولة */ }
      }
      if (!ok) qDl.failed++;
      qDl.done++;
      qSyncDlBtn();
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  const { failed } = qDl;
  qDl = null;
  if (!failed) {
    const o = qDlList(); o[rid] = [...new Set([...(o[rid] || []), s])].sort((x, y) => x - y); qDlSave(o);
    toast(`نُزّلت سورة ${qSurah(s).name} بصوت ${qReciter(rid).name} — تعمل بلا إنترنت`);
  } else toast(`تعذّر تنزيل ${AR_NUM(failed)} من ملفات السورة — تحقق من الاتصال وحاول مرة أخرى`);
  qSyncDlBtn();
}
async function qDlDelete(s) {
  const rid = qStore().reciter, cache = await caches.open(QA_CACHE);
  // البسملة مشتركة بين السور: تبقى ما دامت سورة أخرى منزّلة لنفس القارئ
  const keepBasmala = (qDlList()[rid] || []).some(x => x !== s && x !== 9);
  await Promise.all(qDlURLs(s, rid).filter(u => !(keepBasmala && u === qAudioURL(1, 1, rid))).map(u => cache.delete(u)));
  const o = qDlList(); o[rid] = (o[rid] || []).filter(x => x !== s); qDlSave(o);
  qState.dlMenu = false;
  toast(`حُذف تنزيل سورة ${qSurah(s).name}`);
  qSyncDlBtn();
}
function qDlTap() {
  if (qDl) { toast(`جارٍ تنزيل سورة ${qSurah(qDl.s).name}: ${AR_NUM(qDl.done)} من ${AR_NUM(qDl.total)}`); return; }
  if (qDlHas(qState.s)) { qState.dlMenu = !qState.dlMenu; qSyncDlBtn(); return; }
  qDlStart(qState.s);
}
// زر التنزيل: سهم، أو حلقة تقدّم، أو علامة ✓ مع قائمة الحذف
function qSyncDlBtn() {
  const btn = document.querySelector('[data-q-dl]');
  if (!btn) return;
  const s = qState.s, busy = qDl && qDl.s === s, has = !busy && qDlHas(s);
  btn.classList.toggle('busy', !!busy);
  btn.classList.toggle('on', has);
  btn.setAttribute('aria-label', busy ? `جارٍ التنزيل ${qDl.done} من ${qDl.total}` : has ? 'السورة منزّلة — خيارات' : 'تنزيل السورة للاستماع بلا إنترنت');
  btn.innerHTML = busy
    ? `<svg viewBox="0 0 24 24" class="q-dl-ring" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="8.5" pathLength="100" style="stroke-dasharray:${Math.round(qDl.done / qDl.total * 100)} 100"/></svg>`
    : has ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5.5 12.5 4 4 9-9"/></svg>'
    : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11"/><path d="m7.5 10.5 4.5 4.5 4.5-4.5"/><path d="M5 19.5h14"/></svg>';
  const wrap = btn.parentElement, menu = wrap.querySelector('.q-dl-menu');
  if (menu) menu.remove();
  if (has && qState.dlMenu) wrap.insertAdjacentHTML('beforeend', `<div class="q-dl-menu" role="dialog" aria-label="تنزيل السورة">
    <small>سورة ${qSurah(s).name} محفوظة على جهازك بصوت ${qReciter().name}، وتعمل بلا إنترنت.</small>
    <button data-q-dl-del>حذف التنزيل</button></div>`);
}

/* ---------- وضع الحفظ ---------- */
// يخفي نص الآيات (تبقى أرقامها) ويُظهر الآية بالضغط عليها؛ والسور التي حفظتها تُعلَّم في الفهرس
const qHifzSet = () => new Set(qStore().hifz);
let qHifzNow = null;   // يُحسب مرة لكل رسم للقائمة
function qHifzBarHTML() {
  const done = qStore().hifz.includes(qState.s), n = qStore().hifz.length;
  return `<div class="q-hz-bar" role="group" aria-label="وضع الحفظ">
    <small>اضغط على الآية لإظهارها${n ? ` · محفوظاتك ${AR_NUM(n)} ${n === 1 ? 'سورة' : n === 2 ? 'سورتان' : n <= 10 ? 'سور' : 'سورة'}` : ''}</small>
    <button class="link-btn" data-q-hifz-all>إظهار الكل</button>
    <button class="q-hz-done" data-q-hifz-done aria-pressed="${done}">${done ? '✓ محفوظة' : 'حفظتُ السورة'}</button>
  </div>`;
}

/* ---------- العلامات ---------- */
// علامة صفحة (زر أعلى القارئ في وضع الصفحات) أو آية (لوحة الآية، والزر في وضع التمرير)
function qMarkAt(k, s, a) {
  return qStore().marks.findIndex(m => m.k === k && (k === 'p' ? m.p === s : m.s === s && m.a === a));
}
function qToggleMark(k, s, a) {
  const i = qMarkAt(k, s, a);
  qUpdate(o => {
    if (i >= 0) o.marks.splice(i, 1);
    else o.marks.unshift(k === 'p' ? { k, p: s, t: Date.now() } : { k, s, a, t: Date.now() });
  });
  toast(i >= 0 ? 'أُزيلت العلامة' : k === 'p' ? `حُفظت صفحة ${AR_NUM(s)} في العلامات` : `حُفظت الآية ${AR_NUM(a)} من سورة ${qSurah(s).name} في العلامات`);
  qSyncMarkBtn();
  return i < 0;
}
// الصفحة الظاهرة (وضع الصفحات)، أو أول آية ظاهرة (وضع التمرير)
function qMarkHere() {
  if (pgEl()) { if (qState.mp) qToggleMark('p', qState.mp); return; }
  const first = [...document.querySelectorAll('.q-body .qa')].find(x => x.getBoundingClientRect().bottom > 90);
  if (first) qToggleMark('a', Number(first.dataset.s), Number(first.dataset.a));
}
// زر العلامة والشريط على الصفحة الظاهرة
function qSyncMarkBtn() {
  const btn = document.querySelector('[data-q-bm]');
  const pg = pgEl(), on = !!(pg && qState.mp && qMarkAt('p', qState.mp) >= 0);
  if (btn) btn.setAttribute('aria-pressed', String(on));
  if (pg) pg.querySelectorAll('.mp').forEach(mp => {
    const want = qMarkAt('p', Number(mp.dataset.mp)) >= 0, has = mp.parentElement.querySelector('.q-ribbon');
    if (want && !has) mp.insertAdjacentHTML('beforebegin', '<i class="q-ribbon" aria-hidden="true"></i>');
    else if (!want && has) has.remove();
  });
}
function qWhen(t) {
  const d = new Date(t), now = new Date(), day = 86400000;
  const days = Math.round((new Date(now.toDateString()) - new Date(d.toDateString())) / day);
  if (days <= 0) return 'اليوم';
  if (days === 1) return 'أمس';
  if (days < 7) return `قبل ${AR_NUM(days)} ${days === 2 ? 'يومين' : 'أيام'}`.replace('قبل ٢ يومين', 'قبل يومين');
  return d.toLocaleDateString('ar-SA-u-nu-arab-ca-gregory', { day: 'numeric', month: 'long' });
}
function qMarksHTML() {
  const marks = qStore().marks;
  if (!marks.length) return '<div id="qMarks"></div>';
  const rows = marks.map((m, i) => {
    const [s, a] = m.k === 'p' ? qIdx.pageFirst[m.p] : [m.s, m.a];
    const p = m.k === 'p' ? m.p : qPageOf(s, a);
    const title = m.k === 'p' ? `صفحة ${AR_NUM(p)} · سورة ${qSurah(s).name}` : `سورة ${qSurah(s).name} · الآية ${AR_NUM(a)}`;
    const sub = `${m.k === 'p' ? '' : `صفحة ${AR_NUM(p)} · `}الجزء ${AR_NUM(qJuzOf(s, a))} · ${qWhen(m.t)}`;
    return `<div class="dk-cat q-row q-mk" data-q-goto="${s}:${a}" role="button" tabindex="0" aria-label="${title}">
      <span class="tl-ic q-mk-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4h10v16l-5-3.5L7 20z"/></svg></span>
      <span class="dk-cat-text"><b>${title}</b><small>${sub}</small></span>
      <button class="q-unmark" data-q-unmark="${i}" aria-label="حذف العلامة">×</button></div>`;
  }).join('');
  return `<div id="qMarks"><div class="q-mk-head"><b>العلامات</b><small>${AR_NUM(marks.length)} ${marks.length === 1 ? 'علامة' : marks.length === 2 ? 'علامتان' : marks.length <= 10 ? 'علامات' : 'علامة'}</small></div>
    <div class="dk-list q-pos">${rows}</div></div>`;
}

/* ---------- التفاعل ---------- */
pagerReset.quran = () => {
  qState.page = 0;
  const l = qStore().last;
  if (qState.screen === 'read' && l && l.s === qState.s && l.a > 1) qState.jump = l.a;
  qState.mp = l && l.s === qState.s ? qPageOf(l.s, l.a) : qPageOf(qState.s, 1);
};
const qOpen = () => view === 'tools' && toolState.open === 'quran';
function qGo(s, a, opts) {
  qState.screen = 'read'; qState.s = s; qState.sel = null; qState.sheet = null; qState.mp = qPageOf(s, a || 1);
  qState.jump = a > 1 || (opts && opts.flash) ? a : null;
  qState.page = 0;
  if (!(opts && opts.wird)) qState.wird = null;
  qUpdate(o => { o.last = { s, a }; });
  render();
  if (!qState.jump) window.scrollTo(0, 0);
}
function qRedrawPlayer() { const el = document.getElementById('qPlayer'); if (el) el.outerHTML = qPlayerHTML(); }
function qRedrawSheet() { const el = document.getElementById('qSheet'); if (el) el.outerHTML = qSheetHTML(); }
function qSelect(a) {
  document.querySelectorAll('.qa.sel').forEach(x => x.classList.remove('sel'));
  qState.sel = qState.sel === a ? null : a; qState.sheet = null;
  if (qState.sel) document.querySelectorAll(qaSel(qState.s, a)).forEach(x => x.classList.add('sel'));
  qRedrawSheet();
}
function qWirdDone() {
  const w = qWird();
  // صفحات الورد التي لم تُحسب تلقائياً فقط (لا تُحسب الصفحة مرتين)
  const read = qrLoad(), fresh = [];
  for (let p = w.from; p <= w.to; p++) if (!read.p.includes(p)) fresh.push(p);
  const pages = fresh.length;
  if (pages) { read.p.push(...fresh); qrSave(read); }
  let finished = false;
  qUpdate(o => {
    o.kh.page = w.to + 1;
    if (o.kh.page > 604) { o.kh.page = 1; o.kh.done = (o.kh.done || 0) + 1; finished = true; }
  });
  if (isTargeted(BY_ID.quran) && pages) addCount(todayKey(), 'quran', pages, 'المصحف');
  qState.wird = null;
  toast(finished ? 'ختمت القرآن الكريم — تقبّل الله منك وجعله حجة لك'
    : isTargeted(BY_ID.quran) && !pages ? 'صفحات الورد محسوبة في جدول اليوم — تقبّل الله منك'
    : isTargeted(BY_ID.quran) ? `أُضيفت ${pages} ${pages === 1 ? 'صفحة' : pages === 2 ? 'صفحتان' : pages <= 10 ? 'صفحات' : 'صفحة'} إلى جدول اليوم — تقبّل الله` : 'تقبّل الله منك');
  if (qState.screen === 'read') { qState.screen = 'index'; render(); window.scrollTo(0, 0); } else render();
}
function qCopy(s, a) {
  const text = `${qData.text[s - 1][a - 1]} ﴿${AR_NUM(a)}﴾ [${qSurah(s).name}]`;
  const done = () => toast('نُسخت الآية');
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done).catch(() => toast('تعذّر النسخ'));
  else toast('النسخ غير متاح في هذا المتصفح');
}

document.addEventListener('click', e => {
  const t = e.target;
  // بطاقة «الآن» في صفحة الأدوات (سورة الكهف يوم الجمعة)
  const hs = t.closest('[data-quran-surah]');
  if (hs && view === 'tools') {
    e.stopImmediatePropagation();
    const n = Number(hs.dataset.quranSurah);
    loadQuran().then(() => { qState.q = ''; qGo(n, 1); });
    if (toolState.open !== 'quran') openTool('quran');
    return;
  }
  if (!qOpen() || !qData) return;
  const um = t.closest('[data-q-unmark]');
  if (um) {
    const i = Number(um.dataset.qUnmark);
    qUpdate(o => { o.marks.splice(i, 1); });
    const box = document.getElementById('qMarks'); if (box) box.outerHTML = qMarksHTML();
    toast('حُذفت العلامة'); return;
  }
  const go = t.closest('[data-q-goto]');
  if (go && !t.closest('select')) { const [s, a] = go.dataset.qGoto.split(':').map(Number); qGo(s, a, { flash: a > 1 }); return; }
  if (t.closest('[data-q-back]')) { qState.screen = 'index'; qState.sel = null; qState.wird = null; render(); window.scrollTo(0, 0); return; }
  const tab = t.closest('[data-q-tab]');
  if (tab) { qState.tab = tab.dataset.qTab; document.querySelectorAll('[data-q-tab]').forEach(b => b.setAttribute('aria-pressed', String(b === tab))); document.getElementById('qList').innerHTML = qListHTML(); return; }
  const md = t.closest('[data-q-mode]');
  if (md) { if (md.dataset.qMode !== qState.mode) { qState.mode = md.dataset.qMode; qState.sel = null; render(); } return; }
  const f = t.closest('[data-q-font]');
  if (f) {
    const i = Math.max(0, Math.min(FONT_SIZES.length - 1, qFont() + Number(f.dataset.qFont)));
    try { localStorage.setItem(QF_KEY, String(i)); } catch (err) { /* لا شيء */ }
    const b = document.querySelector('.q-body'); if (b) b.style.setProperty('--q-fs', FONT_SIZES[i] + 5 + 'px');
    return;
  }
  if (t.closest('[data-q-wird-read]')) { const w = qWird(); qState.wird = { end: w.end }; qGo(w.start[0], w.start[1], { wird: true, flash: true }); return; }
  if (t.closest('[data-q-wird-done]')) { qWirdDone(); return; }
  if (t.closest('[data-q-kh-save]')) {
    const v = parseInt(qDigits((document.getElementById('qKhPage') || {}).value), 10);
    if (!(v >= 1 && v <= 604)) { toast('اكتب رقم صفحة من ١ إلى ٦٠٤'); return; }
    qUpdate(o => { o.kh.page = v; }); toast('تم حفظ موضع الختمة'); render(); return;
  }
  if (qState.rcOpen && !t.closest('.q-rc-menu') && !t.closest('[data-q-rc]')) { qState.rcOpen = false; qRedrawPlayer(); }
  if (t.closest('[data-q-rc]')) { qState.rcOpen = !qState.rcOpen; qRedrawPlayer(); return; }
  const pick = t.closest('[data-q-rc-pick]');
  if (pick) {
    const id = pick.dataset.qRcPick, changed = id !== qStore().reciter;
    qUpdate(o => { o.reciter = id; });
    qState.rcOpen = false;
    if (changed && qPlay.on) qPlayCurrent(); else qRedrawPlayer();
    return;
  }
  if (t.closest('[data-q-playsurah]')) { qStart(qState.s, 1); return; }
  if (t.closest('[data-q-bm]')) { qMarkHere(); return; }
  if (qState.dlMenu && !t.closest('.q-dl-menu') && !t.closest('[data-q-dl]')) { qState.dlMenu = false; qSyncDlBtn(); }
  if (t.closest('[data-q-dl]')) { qDlTap(); return; }
  if (t.closest('[data-q-dl-del]')) { qDlDelete(qState.s); return; }
  if (t.closest('[data-q-pause]')) { qPauseToggle(); return; }
  if (t.closest('[data-q-stop]')) { qStop(); return; }
  if (t.closest('[data-q-unsel]')) { qSelect(qState.sel); return; }
  const act = t.closest('[data-q-act]');
  if (act && qState.sel) {
    const s = qState.s, a = qState.sel;
    if (act.dataset.qAct === 'play') { qStart(s, a); qSelect(a); }
    else if (act.dataset.qAct === 'copy') qCopy(s, a);
    else if (act.dataset.qAct === 'mark') { qToggleMark('a', s, a); qRedrawSheet(); }
    else if (act.dataset.qAct === 'tafsir') {
      qState.sheet = qState.sheet === 'tafsir' ? null : 'tafsir'; qRedrawSheet();
      if (qState.sheet && !qTafsir) loadTafsir().then(qRedrawSheet).catch(() => toast('تعذّر تحميل التفسير — تحقق من الاتصال'));
    }
    return;
  }
  const ms = t.closest('[data-q-mscale]');
  if (ms) {
    const d = Number(ms.dataset.qMscale), i = QM_SCALES.indexOf(qmScale());
    const next = d === 0 ? 1 : QM_SCALES[Math.max(0, Math.min(QM_SCALES.length - 1, i + d))];
    try { localStorage.setItem(QM_SCALE_KEY, String(next)); } catch (err) { /* لا شيء */ }
    qFitMushaf();
    const sec = pgEl() && pgEl().children[pgIndex()], body = sec && sec.querySelector('.dkp-body'); if (body) body.scrollTop = 0;
    const fit = document.querySelector('.q-mfit'); if (fit) fit.setAttribute('aria-pressed', String(next === 1));
    toast(next === 1 ? 'الصفحة كاملة في الشاشة' : `حجم الخط ${Math.round(next * 100)}٪`, 1200);
    return;
  }
  if (t.closest('[data-q-aa]')) { qState.aaOpen = !qState.aaOpen; render(); return; }
  if (qState.aaOpen && !t.closest('.q-aa-menu')) { qState.aaOpen = false; const m = document.querySelector('.q-aa-menu'); if (m) m.remove(); const b = document.querySelector('[data-q-aa]'); if (b) b.setAttribute('aria-expanded', 'false'); }
  if (t.closest('[data-q-hifz]')) { qState.hifz = !qState.hifz; qState.sel = null; render(); return; }
  if (t.closest('[data-q-hifz-all]')) {
    const show = !document.querySelector('.qa.shown');
    document.querySelectorAll('.qa').forEach(x => x.classList.toggle('shown', show));
    t.closest('[data-q-hifz-all]').textContent = show ? 'إخفاء الكل' : 'إظهار الكل';
    return;
  }
  if (t.closest('[data-q-hifz-done]')) {
    const s = qState.s, was = qStore().hifz.includes(s);
    qUpdate(o => { o.hifz = was ? o.hifz.filter(x => x !== s) : [...o.hifz, s]; });
    toast(was ? `أُزيلت سورة ${qSurah(s).name} من محفوظاتك` : `بارك الله فيك — سورة ${qSurah(s).name} في محفوظاتك`);
    const bar = document.querySelector('.q-hz-bar'); if (bar) bar.outerHTML = qHifzBarHTML();
    return;
  }
  const ay = t.closest('.qa');
  if (ay && qState.screen === 'read' && qState.hifz) {
    document.querySelectorAll(qaSel(ay.dataset.s, ay.dataset.a)).forEach(x => x.classList.toggle('shown'));
    return;
  }
  if (ay && qState.screen === 'read') { qSetSurah(Number(ay.dataset.s)); qSelect(Number(ay.dataset.a)); }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && qState.rcOpen) { qState.rcOpen = false; qRedrawPlayer(); return; }
  if (!qOpen() || (e.key !== 'Enter' && e.key !== ' ')) return;
  const ay = e.target.closest && e.target.closest('.qa');
  if (ay) { e.preventDefault(); qSetSurah(Number(ay.dataset.s)); qSelect(Number(ay.dataset.a)); }
});
document.addEventListener('input', e => {
  if (!qOpen() || !qData || e.target.id !== 'qSearch') return;
  qState.q = e.target.value;
  const home = document.getElementById('qHome'); if (home) home.hidden = !!qState.q.trim();
  const list = document.getElementById('qList'); if (list) list.innerHTML = qListHTML();
});
document.addEventListener('change', e => {
  if (!qOpen() || !e.target.matches('[data-q-reciter]')) return;
  qUpdate(o => { o.reciter = e.target.value; });
  if (qPlay.on) qPlayCurrent();
});
// حفظ موضع القراءة: أول آية ظاهرة أعلى الشاشة
/* ---------- حساب الصفحات المقروءة تلقائياً ----------
 * الصفحة التي يبقى عليها القارئ 20 ثانية تُحسب مقروءة، مرة واحدة في اليوم، وتُضاف لبند الورد في جدول اليوم.
 * وضع الصفحات: الصفحة الظاهرة. وضع التمرير: صفحة الآية التي في منتصف الشاشة. لا يُحسب والتطبيق في الخلفية.
 */
const QR_KEY = 'rafiq.qRead', QR_SECS = 20;
function qrLoad() {
  try { const o = JSON.parse(localStorage.getItem(QR_KEY)); if (o && o.k === todayKey() && Array.isArray(o.p)) return o; } catch (e) { /* لا شيء */ }
  return { k: todayKey(), p: [] };
}
function qrSave(o) { try { localStorage.setItem(QR_KEY, JSON.stringify(o)); } catch (e) { /* لا شيء */ } }
const qrOn = () => autoLogOn() && isTargeted(BY_ID.quran);
function qrBadgeHTML() {
  if (!qrOn()) return '';
  const n = Number(getDay(todayKey()).v.quran) || 0, t = Math.max(1, S.settings.quranTarget);
  return `<span class="q-read${n >= t ? ' full' : ''}" id="qRead" title="يُحسب تلقائياً: الصفحة التي تبقى عليها ٢٠ ثانية">✓ قرأت اليوم ${AR_NUM(n)} من ${AR_NUM(t)}</span>`;
}
const qr = { page: 0, secs: 0 };
function qrCurrentPage() {
  if (!qOpen() || qState.screen !== 'read' || !qData) return 0;
  if (pgEl()) return qState.mp || 0;
  const y = innerHeight * 0.45;
  const el = [...document.querySelectorAll('.q-body .qa')].find(x => x.getBoundingClientRect().bottom > y);
  return el ? qPageOf(Number(el.dataset.s), Number(el.dataset.a)) : 0;
}
function qrTick() {
  if (document.hidden || !qrOn()) return;
  const p = qrCurrentPage();
  if (p !== qr.page) { qr.page = p; qr.secs = 0; return; }
  if (!p || ++qr.secs !== QR_SECS) return;
  const o = qrLoad();
  if (o.p.includes(p)) return;
  o.p.push(p); qrSave(o);
  addCount(todayKey(), 'quran', 1, 'المصحف');
  const n = Number(getDay(todayKey()).v.quran) || 0, t = Math.max(1, S.settings.quranTarget);
  const b = document.getElementById('qRead');
  if (b) { b.outerHTML = qrBadgeHTML(); const nb = document.getElementById('qRead'); if (nb) { nb.classList.add('pop'); setTimeout(() => nb.classList.remove('pop'), 900); } }
  if (o.p.length === 1) toast('تُحسب الصفحات التي تقرؤها في جدول اليوم تلقائياً');
  else if (n === t) toast(`أتممت وردك اليوم: ${AR_NUM(t)} ${t === 1 ? 'صفحة' : t === 2 ? 'صفحتان' : t <= 10 ? 'صفحات' : 'صفحة'} — تقبّل الله منك`);
}
setInterval(qrTick, 1000);

let qScrollT = 0;
window.addEventListener('scroll', () => {
  if (!qOpen() || qState.screen !== 'read' || qScrollT) return;
  qScrollT = setTimeout(() => {
    qScrollT = 0;
    if (!qOpen() || qState.screen !== 'read') return;
    const first = [...document.querySelectorAll('.qa')].find(x => x.getBoundingClientRect().bottom > 90);
    if (first) { const a = Number(first.dataset.a), s = qState.s; qUpdate(o => { o.last = { s, a }; }); }
  }, 700);
}, { passive: true });

// تفعيل الأداة
Object.assign(TOOLS_BY_ID.quran, {
  ready: true,
  render: renderQuran,
  onRender: open => {
    if (!open) {
      if (qPlay.on) qStop();
      qError = false; qState.screen = 'index'; qState.q = ''; qState.sel = null; qState.wird = null; qState.hifz = false;
      document.body.classList.remove('q-hifz-on');
      return;
    }
    document.body.classList.toggle('q-hifz-on', qState.screen === 'read' && !!qState.hifz);
    if (qState.screen === 'read' && pgEl()) {
      qFitMushaf();
      setTimeout(qFitMushaf, 560);   // بعد حركة دخول الشاشة
      if (document.fonts && !document.fonts.check(QM_FONT)) document.fonts.load(QM_FONT).then(qFitMushaf);
    }
    if (qState.jump && qState.screen === 'read') {
      const el = document.querySelector(qaSel(qState.s, qState.jump));
      qState.jump = null;
      if (el) {
        if (pgEl()) qState.page = Math.max(0, pgPageOf(el));
        else el.scrollIntoView({ block: 'center' });
        const parts = document.querySelectorAll(qaSel(qState.s, el.dataset.a));
        parts.forEach(x => x.classList.add('flash')); setTimeout(() => parts.forEach(x => x.classList.remove('flash')), 1800);
      }
    }
    // التقليب: حفظ موضع القراءة = أول آية في الصفحة الظاهرة
    if (qState.screen === 'read') {
      // الشريط العلوي يعرض جزء الصفحة الظاهرة ورقمها
      const syncHead = i => {
        const pg = pgEl(), sec = pg && pg.children[i], meta = sec && sec.querySelector('.q-pgmeta');
        if (!meta) return;
        const ss = meta.dataset.ss.split(',').map(Number);
        if (!ss.includes(qState.s)) qSetSurah(ss[0]);
        qState.mp = Number(meta.dataset.p);
        const j = document.getElementById('qhJuz'), pn = document.getElementById('qhPage');
        if (j) j.textContent = AR_NUM(Number(meta.dataset.j));
        if (pn) pn.textContent = AR_NUM(Number(meta.dataset.p));
        qSyncMarkBtn();
        qSyncDlBtn();
      };
      qState.syncHead = syncHead;
      pagerMount(qState, i => {
        syncHead(i);
        const pg = pgEl(), first = pg && pg.children[i] && pg.children[i].querySelector(`.qa[data-s="${qState.s}"]`);
        if (first) { const a = Number(first.dataset.a), s = qState.s; qUpdate(o => { o.last = { s, a }; }); }
        if (pg && qState.win && ((i <= 1 && qState.win[0] > 1) || (i >= pg.children.length - 2 && qState.win[1] < 604))) {
          clearTimeout(qWinT); qWinT = setTimeout(() => { if (pgIndex() === i) qRewindow(); }, 350);
        }
      });
      if (pgEl()) syncHead(qState.page || 0);
    }
    if (qPlay.on) qSyncPlaying(false);
  },
});
