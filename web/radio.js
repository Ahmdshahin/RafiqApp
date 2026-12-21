'use strict';
/*
 * رفيق — إذاعات القرآن الكريم
 * - إذاعات الدول: قائمة ثابتة تحققنا من تشغيلها (روابط https فقط، فالصفحة الآمنة لا تشغّل http).
 * - إذاعات القرّاء: من mp3quran.net (يسمح بالطلب من المتصفح)، وتُحفظ القائمة على الجهاز.
 * - مشغّل واحد يستمر عند الخروج من الأداة، ويتوقف إذا بدأت تلاوة المصحف (والعكس).
 * - بث HLS (‎.m3u8) عبر hls.js يُحمَّل عند الحاجة فقط، والمدمج في المتصفح احتياطاً.
 * يعتمد على: tools.js و app.js (esc, toast, view, render).
 */
// name: البلد (والمدينة إن تعددت إذاعاته أو اشتهرت بها)، sub: اسم الإذاعة وترددها
const RD_STATIONS = [
  { id: 'eg', name: 'مصر · القاهرة', sub: 'إذاعة القرآن الكريم', url: 'https://stream.radiojar.com/8s5u5tpdtwzuv' },
  { id: 'sa', name: 'السعودية · مكة المكرمة', sub: 'إذاعة القرآن الكريم', url: 'https://stream.radiojar.com/4wqre23fytzuv' },
  { id: 'ae', name: 'الإمارات · الشارقة', sub: 'إذاعة القرآن الكريم', url: 'https://l3.itworkscdn.net/smcquranlive/quranradiolive/icecast.audio' },
  { id: 'qa', name: 'قطر', sub: 'إذاعة القرآن الكريم', url: 'https://live.kwikmotion.com/qmcquranradiolive/quranradio/playlist.m3u8' },
  { id: 'kw', name: 'الكويت', sub: 'راديو القرآن', url: 'https://radio.mp3islam.com/listen/quran_radio/radio.mp3' },
  { id: 'bh', name: 'البحرين', sub: 'إذاعة القرآن الكريم · 106.1', url: 'https://5c7b683162943.streamlock.net/live/ngrp:radio-106-1_all/playlist.m3u8' },
  { id: 'om', name: 'سلطنة عُمان', sub: 'إذاعة القرآن الكريم', url: 'https://partwota.cdn.mgmlcdn.com/quranrdoorg/quranrdo.stream_aac/chunklist.m3u8' },
  { id: 'jo', name: 'الأردن', sub: 'إذاعة القرآن الكريم', url: 'https://jrtv-live.ercdn.net/jrradio/quranradio.m3u8' },
  { id: 'lb', name: 'لبنان', sub: 'إذاعة القرآن الكريم · 93.3', url: 'https://audio.osina.cloud:7987/stream' },
  { id: 'ly1', name: 'ليبيا · طرابلس', sub: 'إذاعة المنير', url: 'https://live.munir.ly/proxy/almunirtip/stream' },
  { id: 'ly2', name: 'ليبيا · بنغازي', sub: 'إذاعة المنير', url: 'https://live.munir.ly/proxy/almunir/stream' },
  { id: 'dz', name: 'الجزائر', sub: 'إذاعة القرآن الكريم', url: 'https://webradio1.tda.dz:8001/Coran_64K.mp3' },
];
const RD_LIST_KEY = 'rafiq.radioReciters.v3', RD_LAST_KEY = 'rafiq.radioLast';
const RD_API = 'https://mp3quran.net/api/v3/radios?language=ar';
const rdState = { tab: 'countries', q: '', loading: false, error: false };
const rdPlay = { audio: null, hls: null, st: null, status: 'idle' };   // idle | loading | playing | paused | error
const rdOpen = () => view === 'tools' && toolState.open === 'radio';

function rdReciters() { try { return JSON.parse(localStorage.getItem(RD_LIST_KEY)) || []; } catch (e) { return []; } }
function rdLoadReciters(force) {
  if (rdState.loading || (!force && rdReciters().length && rdState.fresh)) return;
  rdState.loading = true; rdState.error = false;
  fetch(RD_API).then(r => (r.ok ? r.json() : Promise.reject(r.status)))
    .then(d => {
      const list = (d.radios || []).filter(r => /^https:\/\//.test(r.url)).map(r => ({ id: 'r' + r.id, name: String(r.name).trim(), url: r.url, sub: rdVariant(r.url) }))
        .sort((a, b) => a.name.localeCompare(b.name, 'ar'));
      // القارئ ذو الإذاعات المتعددة: التي بلا وصف هي المرتّلة (حفص)
      const n = {}; list.forEach(r => { n[r.name] = (n[r.name] || 0) + 1; });
      list.forEach(r => { if (!r.sub && n[r.name] > 1 && !/ترجمة/.test(r.name)) r.sub = 'مرتّل'; });
      // ما بقي بنفس الاسم والوصف (إذاعة جديدة لا نعرف رابطها): نرقّمها حتى لا تبدو مكررة
      const seen = {};
      list.forEach(r => { const key = r.name + '|' + r.sub; seen[key] = (seen[key] || 0) + 1; if (seen[key] > 1) r.sub = [r.sub, `إذاعة ${AR_NUM(seen[key])}`].filter(Boolean).join(' · '); });
      if (list.length) localStorage.setItem(RD_LIST_KEY, JSON.stringify(list));
      rdState.fresh = true;
    })
    .catch(() => { rdState.error = true; })
    .finally(() => { rdState.loading = false; if (rdOpen() && rdState.tab === 'reciters') rdRefresh(); });
}
// القارئ الواحد قد يكون له أكثر من إذاعة: نميّزها بالرواية أو الأداء من رابطها
// الأخص أولاً (الدوري عن أبي عمرو قبل الدوري)، والترجمات بصوت القارئ المصاحب
const RD_VARIANTS = [[/mojawwad/, 'مجوّد'], [/warsh/, 'رواية ورش'], [/khalaf/, 'رواية خلف'], [/assosi|alsosi/, 'رواية السوسي'],
  [/bizi/, 'رواية البزي'], [/dori_an_abi_amr/, 'رواية الدوري عن أبي عمرو'], [/dor[ia]/, 'رواية الدوري'],
  [/sds_shur/, 'مع تلاوة السديس والشريم'], [/_minsh$/, 'مع تلاوة المنشاوي'], [/english_basit/, 'مع تلاوة عبدالباسط'], [/bsfr/, 'مع تلاوة عبدالله بصفر'], [/thakwan/, 'رواية ابن ذكوان'], [/asbahani/, 'رواية الأصبهاني'], [/qalon|qaloon/, 'رواية قالون']];
function rdVariant(url) { const slug = String(url).split('/').pop(); const v = RD_VARIANTS.find(([re]) => re.test(slug)); return v ? v[1] : ''; }
const rdFind = id => RD_STATIONS.find(s => s.id === id) || rdReciters().find(s => s.id === id);

/* ---------- المشغّل ---------- */
function rdAudioEl() {
  if (rdPlay.audio) return rdPlay.audio;
  const a = new Audio();
  a.preload = 'none';
  a.addEventListener('playing', () => { rdPlay.retried = false; rdSet('playing'); });
  a.addEventListener('waiting', () => { if (rdPlay.status === 'playing') rdSet('loading'); });
  a.addEventListener('pause', () => { if (rdPlay.status !== 'idle' && rdPlay.status !== 'error') rdSet('paused'); });
  a.addEventListener('error', () => { if (rdPlay.st && a.getAttribute('src')) rdFail(); });
  rdPlay.audio = a;
  return a;
}
function rdFail() {
  // انقطاع لحظي عند بدء البث شائع: نعيد المحاولة مرة واحدة قبل إظهار الخطأ
  if (rdPlay.st && !rdPlay.retried) { const id = rdPlay.st.id; rdTeardown(); rdPlay.retried = true; setTimeout(() => { if (rdPlay.st && rdPlay.st.id === id) rdStart(id, true); }, 1200); return; }
  rdTeardown();
  rdSet('error');
  toast(navigator.onLine === false ? 'الإذاعة تحتاج اتصالاً بالإنترنت' : 'تعذّر تشغيل هذه الإذاعة الآن — جرّب إذاعة أخرى');
}
function rdTeardown() {
  if (rdPlay.hls) { try { rdPlay.hls.destroy(); } catch (e) { /* لا شيء */ } rdPlay.hls = null; }
  const a = rdPlay.audio;
  if (a) { a.pause(); a.removeAttribute('src'); a.load(); }
}
let rdHlsLib = null;
function rdLoadHls() {
  if (window.Hls) return Promise.resolve(window.Hls);
  if (!rdHlsLib) rdHlsLib = new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.light.min.js';
    s.onload = () => (window.Hls ? ok(window.Hls) : no());
    s.onerror = () => { rdHlsLib = null; no(); };
    document.head.appendChild(s);
  });
  return rdHlsLib;
}
function rdStart(id, retry) {
  const st = rdFind(id);
  if (!st) return;
  rdPlay.retried = !!retry;
  AudioFocus.claim('radio', rdStop);   // صوت واحد: يوقف التلاوة أو غيرها (infra/audio.js)
  rdTeardown();
  rdPlay.st = st;
  localStorage.setItem(RD_LAST_KEY, id);
  rdSet('loading');
  const a = rdAudioEl();
  const go = () => a.play().catch(err => { if (err && err.name === 'NotAllowedError') rdSet('paused'); });
  // بث HLS: hls.js أولاً (دعم Chrome المدمج لـ m3u8 لا يعمل مع كل الإذاعات)، والمدمج في المتصفح احتياطاً
  const native = () => { a.src = st.url; go(); };
  if (/\.m3u8(\?|$)/.test(st.url)) {
    rdLoadHls().then(Hls => {
      if (rdPlay.st !== st) return;
      if (!Hls.isSupported()) { if (a.canPlayType('application/vnd.apple.mpegurl')) native(); else rdFail(); return; }
      const h = new Hls({ lowLatencyMode: false });
      rdPlay.hls = h;
      h.on(Hls.Events.ERROR, (_, d) => { if (d.fatal && rdPlay.hls === h) rdFail(); });
      h.loadSource(st.url); h.attachMedia(a);
      h.on(Hls.Events.MANIFEST_PARSED, go);
    }).catch(() => { if (rdPlay.st === st && a.canPlayType('application/vnd.apple.mpegurl')) native(); else rdFail(); });
  } else {
    a.src = st.url;
    go();
  }
  rdMediaSession();
}
function rdToggle() {
  if (!rdPlay.st) return;
  const a = rdAudioEl();
  if (rdPlay.status === 'playing' || rdPlay.status === 'loading') { a.pause(); rdSet('paused'); }
  else if (rdPlay.status === 'error' || !a.getAttribute('src') && !rdPlay.hls) rdStart(rdPlay.st.id);
  else { rdSet('loading'); a.play().catch(() => rdStart(rdPlay.st.id)); }   // البث المتوقف طويلاً يُعاد فتحه
}
function rdStop() {
  if (!rdPlay.st) return;
  rdTeardown();
  rdPlay.st = null;
  AudioFocus.release('radio');
  rdSet('idle');
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = null;
}
function rdMediaSession() {
  if (!('mediaSession' in navigator) || !window.MediaMetadata || !rdPlay.st) return;
  navigator.mediaSession.metadata = new MediaMetadata({ title: rdPlay.st.name, artist: rdPlay.st.sub || 'إذاعات القرآن الكريم', album: 'رفيق', artwork: [{ src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' }] });
  try {
    navigator.mediaSession.setActionHandler('play', () => rdToggle());
    navigator.mediaSession.setActionHandler('pause', () => rdToggle());
    navigator.mediaSession.setActionHandler('stop', () => rdStop());
  } catch (e) { /* لا شيء */ }
}
function rdSet(status) {
  rdPlay.status = status;
  if ('mediaSession' in navigator) navigator.mediaSession.playbackState = status === 'playing' || status === 'loading' ? 'playing' : status === 'paused' ? 'paused' : 'none';
  document.querySelectorAll('[data-rd-id]').forEach(b => {
    const on = rdPlay.st && b.dataset.rdId === rdPlay.st.id;
    b.classList.toggle('on', !!on);
    b.setAttribute('aria-pressed', on && (status === 'playing' || status === 'loading') ? 'true' : 'false');
    const s = b.querySelector('.rd-state'); if (s) s.innerHTML = on ? rdStateIcon(status) : RD_IC.play;
  });
  const bar = document.getElementById('rdNow'); if (bar) bar.outerHTML = rdNowHTML();
  const card = document.getElementById('tlRadioNow'); if (card) card.textContent = rdNowText();
}
const rdNowText = () => (rdPlay.st && /^(playing|loading|paused)$/.test(rdPlay.status) ? `${rdPlay.status === 'paused' ? 'متوقفة' : 'تعمل الآن'}: ${rdPlay.st.name}` : 'إذاعات الدول العربية وإذاعات القرّاء');

/* ---------- الشاشة ---------- */
const RD_IC = {
  play: PLAY_IC,   // ui/common.js
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14"/></svg>',
  stop: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="6.5" width="11" height="11" rx="2"/></svg>',
  wave: '<span class="rd-wave" aria-hidden="true"><i></i><i></i><i></i></span>',
  load: '<span class="rd-spin" aria-hidden="true"></span>',
  err: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 8v4.5M12 16h.01"/></svg>',
};
const rdStateIcon = s => (s === 'playing' ? RD_IC.wave : s === 'loading' ? RD_IC.load : s === 'error' ? RD_IC.err : RD_IC.play);

function rdNowHTML() {
  const st = rdPlay.st, s = rdPlay.status;
  if (!st || s === 'idle') return '<div id="rdNow" hidden></div>';
  const label = s === 'loading' ? 'جارٍ الاتصال…' : s === 'paused' ? 'متوقفة مؤقتاً' : s === 'error' ? 'تعذّر التشغيل' : 'تعمل الآن';
  return `<div id="rdNow" class="rd-now" role="region" aria-label="الإذاعة الحالية">
    <span class="rd-now-ic">${s === 'playing' ? RD_IC.wave : s === 'loading' ? RD_IC.load : toolIcon('radio')}</span>
    <span class="rd-now-text"><small>${label}${st.sub ? ` · ${esc(st.sub)}` : ''}</small><b>${esc(st.name)}</b></span>
    <button class="rd-btn" data-rd-toggle aria-label="${s === 'playing' || s === 'loading' ? 'إيقاف مؤقت' : 'تشغيل'}">${s === 'playing' || s === 'loading' ? RD_IC.pause : RD_IC.play}</button>
    <button class="rd-btn ghost" data-rd-stop aria-label="إيقاف الإذاعة">${RD_IC.stop}</button>
  </div>`;
}
function rdRow(st, sub) {
  const on = rdPlay.st && rdPlay.st.id === st.id;
  const playing = on && (rdPlay.status === 'playing' || rdPlay.status === 'loading');
  return `<button class="rd-row${on ? ' on' : ''}" data-rd-id="${st.id}" aria-pressed="${playing}" aria-label="${esc(st.name)}${sub ? ' — ' + esc(sub) : ''}">
    <span class="rd-state">${on ? rdStateIcon(rdPlay.status) : RD_IC.play}</span>
    <span class="rd-row-text"><b>${esc(st.name)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span>
  </button>`;
}
const rdNorm = s => String(s).replace(/[ً-ْٰـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').toLowerCase();
function rdListHTML() {
  if (rdState.tab === 'countries') {
    return `<div class="dk-list rd-list">${RD_STATIONS.map(s => rdRow(s, s.sub)).join('')}</div>
      <p class="footnote">بث مباشر من إذاعات القرآن الكريم في الدول العربية. قد تتوقف إحداها مؤقتاً من مصدرها.</p>`;
  }
  const all = rdReciters();
  if (!all.length) {
    return rdState.loading ? '<p class="footnote">جارٍ تحميل إذاعات القرّاء…</p>'
      : `<p class="footnote">تعذّر تحميل إذاعات القرّاء — تحقق من الاتصال.</p><button class="btn-outline" data-rd-retry>إعادة المحاولة</button>`;
  }
  const q = rdNorm(rdState.q.trim());
  const list = q ? all.filter(s => rdNorm(s.name).includes(q)) : all;
  return `<p class="rd-count">${list.length} إذاعة · بث متواصل لتلاوة كل قارئ</p>
    ${list.length ? `<div class="dk-list rd-list">${list.map(s => rdRow(s, s.sub)).join('')}</div>` : '<p class="footnote">لا يوجد قارئ بهذا الاسم</p>'}
    <p class="footnote">إذاعات القرّاء من موقع mp3quran.net.</p>`;
}
function rdRefresh() {
  const el = document.getElementById('rdList'); if (el) el.innerHTML = rdListHTML();
}
function renderRadio() {
  if (rdState.tab === 'reciters') rdLoadReciters();
  return `<div class="topbar"><button class="circle-btn" data-tool-back aria-label="رجوع لأدوات الرحلة">›</button><span></span><span style="width:44px"></span></div>
  <h1 class="large-title">إذاعات القرآن الكريم</h1>
  ${rdNowHTML()}
  <div class="seg two rd-tabs" role="group" aria-label="نوع الإذاعات">
    <button data-rd-tab="countries" aria-pressed="${rdState.tab === 'countries'}">إذاعات الدول</button>
    <button data-rd-tab="reciters" aria-pressed="${rdState.tab === 'reciters'}">إذاعات القرّاء</button>
  </div>
  <label class="nm-search rd-search"${rdState.tab === 'reciters' ? '' : ' hidden'}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></svg>
    <input type="search" id="rdSearch" placeholder="ابحث عن قارئ" value="${esc(rdState.q)}" aria-label="ابحث عن قارئ"></label>
  <div id="rdList">${rdListHTML()}</div>`;
}

document.addEventListener('click', e => {
  const t = e.target.closest('[data-rd-id],[data-rd-toggle],[data-rd-stop],[data-rd-tab],[data-rd-retry]');
  if (!t) return;
  if (t.dataset.rdId) {
    const on = rdPlay.st && rdPlay.st.id === t.dataset.rdId;
    if (on) rdToggle(); else rdStart(t.dataset.rdId);
  } else if (t.hasAttribute('data-rd-toggle')) rdToggle();
  else if (t.hasAttribute('data-rd-stop')) rdStop();
  else if (t.dataset.rdTab) {
    rdState.tab = t.dataset.rdTab;
    document.querySelectorAll('[data-rd-tab]').forEach(b => b.setAttribute('aria-pressed', b === t ? 'true' : 'false'));
    const s = document.querySelector('.rd-search'); if (s) s.hidden = rdState.tab !== 'reciters';
    if (rdState.tab === 'reciters') rdLoadReciters();
    rdRefresh();
  } else if (t.hasAttribute('data-rd-retry')) { rdLoadReciters(true); rdRefresh(); }
});
document.addEventListener('input', e => {
  if (!rdOpen() || e.target.id !== 'rdSearch') return;
  rdState.q = e.target.value;
  rdRefresh();
});

Object.assign(TOOLS_BY_ID.radio, {
  ready: true,
  render: renderRadio,
  onRender: open => { if (!open) rdState.q = ''; },
});
