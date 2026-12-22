'use strict';
/*
 * رفيق — المشاركة كصورة: آية (حتى ٥ آيات)، أو صفحة المصحف كاملة، أو ذكر.
 * الصورة تُرسم على الجهاز (canvas) بخط المصحف/الأذكار، ثم تُفتح قائمة المشاركة في الهاتف
 * (واتساب، فيسبوك، إنستجرام…). وإن لم يدعمها المتصفح: تُنزَّل الصورة.
 * لا يُرفع شيء لأي خادم. عليها اسم «رفيق» فقط.
 * يعتمد على: app.js (esc, toast) و dua.js (AR_NUM) و quran.js (qData, qLines, qSurah, qJuzOf, qTok, qPageSurahs)
 *           و adhkar.js (EVE_NOTE).
 */
const SH_THEMES = [
  { id: 'teal',   name: 'فيروزي', bg: ['#1d5a63', '#0a1d21'], radial: true, ink: '#ffffff', acc: '#f0d58c' },
  { id: 'paper',  name: 'ورقي',   bg: ['#f8f1e1', '#efe3c5'], ink: '#2a2416', acc: '#8a6b1f' },
  { id: 'gold',   name: 'بني ذهبي', bg: ['#3a2a12', '#1a1208'], ink: '#f7ecd2', acc: '#d4a838' },
  { id: 'navy',   name: 'كحلي',   bg: ['#26305a', '#0d1226'], radial: true, ink: '#eef1fb', acc: '#d8c27a' },
  { id: 'rose',   name: 'وردي',   bg: ['#f6e1d2', '#e2b39c'], ink: '#3a2219', acc: '#8c4a33' },
  { id: 'olive',  name: 'زيتي',   bg: ['#36553a', '#16241a'], radial: true, ink: '#f1f5ea', acc: '#dcc57e' },
  { id: 'night',  name: 'أسود',   bg: ['#1a1a1a', '#000000'], radial: true, ink: '#ffffff', acc: '#c8ad70' },
  { id: 'white',  name: 'أبيض',   bg: ['#ffffff', '#f2f4f4'], ink: '#1d2a2f', acc: '#14555f' },
];
const SH_SIZES = { post: [1080, 1080], story: [1080, 1920] };
const SH_MAX_AYAT = 5;
const SH_KEY = 'rafiq.shareStyle';
const SH_MUSHAF = '"KFGQPC Hafs"', SH_DHIKR = '"Noto Naskh Arabic", "Amiri", serif', SH_UI = '"Alexandria", "IBM Plex Sans Arabic", sans-serif';

// { kind: 'ayah', s, a, a2 } | { kind: 'page', p } | { kind: 'dhikr', text, title, src, ref, head? }
// src: سطر المصدر القصير على الصورة، ref: المصدر كاملاً مع النص
let shState = null;

function shStyle() {
  let o = null;
  try { o = JSON.parse(localStorage.getItem(SH_KEY)); } catch (e) { o = null; }
  o = o && typeof o === 'object' ? o : {};
  return { theme: SH_THEMES.some(t => t.id === o.theme) ? o.theme : SH_THEMES[0].id, size: o.size === 'story' ? 'story' : 'post' };
}
function shSaveStyle(st) { try { localStorage.setItem(SH_KEY, JSON.stringify(st)); } catch (e) { /* لا شيء */ } }

/* ---------- الرسم ---------- */
function shBackground(ctx, W, H, th) {
  let g;
  if (th.radial) { g = ctx.createRadialGradient(W / 2, H * 0.1, 0, W / 2, H * 0.1, Math.max(W, H) * 1.05); }
  else g = ctx.createLinearGradient(0, 0, W * 0.35, H);
  g.addColorStop(0, th.bg[0]); g.addColorStop(1, th.bg[1]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // إطار مزدوج رقيق
  const m = 38;
  ctx.strokeStyle = th.acc;
  ctx.globalAlpha = 0.5; ctx.lineWidth = 3; shRound(ctx, m, m, W - 2 * m, H - 2 * m, 34); ctx.stroke();
  ctx.globalAlpha = 0.25; ctx.lineWidth = 2; shRound(ctx, m + 14, m + 14, W - 2 * m - 28, H - 2 * m - 28, 24); ctx.stroke();
  ctx.globalAlpha = 1;
}
function shRound(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
// شارة صغيرة في الأعلى (اسم السورة أو الذكر)
function shChip(ctx, text, cx, y, th) {
  ctx.font = `600 34px ${SH_UI}`;
  ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 64;
  ctx.fillStyle = th.acc; ctx.globalAlpha = 0.16; shRound(ctx, cx - w / 2, y - 30, w, 60, 30); ctx.fill();
  ctx.globalAlpha = 1; ctx.fillStyle = th.acc; ctx.fillText(text, cx, y + 2);
}
function shBrand(ctx, W, H, th) {
  ctx.font = `700 34px ${SH_UI}`;
  ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = th.ink; ctx.globalAlpha = 0.6; ctx.fillText('رفيق', W / 2, H - 82); ctx.globalAlpha = 1;
}
// تقسيم الكلمات إلى سطور بعرض أقصى، ثم رسمها مضبوطة الطرفين (والسطر الأخير في الوسط)
function shWrap(ctx, words, maxW, gap) {
  const lines = []; let cur = [], w = 0;
  for (const word of words) {
    const ww = ctx.measureText(word).width;
    if (cur.length && w + gap + ww > maxW) { lines.push({ words: cur, w }); cur = []; w = 0; }
    w += (cur.length ? gap : 0) + ww; cur.push(word);
  }
  if (cur.length) lines.push({ words: cur, w });
  return lines;
}
function shDrawLines(ctx, lines, cx, maxW, y0, lh, gap, justifyLast) {
  ctx.direction = 'rtl'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  lines.forEach((L, i) => {
    const y = y0 + i * lh + lh / 2;
    const ws = L.words.map(w => ctx.measureText(w).width), sum = ws.reduce((a, b) => a + b, 0);
    const last = i === lines.length - 1;
    const justify = L.words.length > 1 && (!last || justifyLast) && L.w > maxW * 0.7;
    const g = justify ? (maxW - sum) / (L.words.length - 1) : gap;
    let x = justify ? cx + maxW / 2 : cx + (sum + g * (L.words.length - 1)) / 2;
    L.words.forEach((w, k) => { ctx.fillText(w, x, y); x -= ws[k] + g; });
  });
}
// أكبر خط يتسع فيه النص داخل الصندوق
function shFit(ctx, words, family, maxW, maxH, start, lhK, weight = '') {
  for (let fs = start; fs >= 18; fs -= 2) {
    ctx.font = `${weight} ${fs}px ${family}`.trim();
    const gap = fs * 0.28, lines = shWrap(ctx, words, maxW, gap);
    if (lines.length * fs * lhK <= maxH) return { fs, lines, gap, lh: fs * lhK };
  }
  const fs = 18; ctx.font = `${weight} ${fs}px ${family}`.trim();
  return { fs, lines: shWrap(ctx, words, maxW, fs * 0.28), gap: fs * 0.28, lh: fs * lhK };
}

function shDrawAyah(ctx, W, H, th) {
  const { s, a, a2 } = shState, su = qSurah(s);
  const words = [];
  for (let k = a; k <= a2; k++) words.push(...qTok(s, k), AR_NUM(k));   // رقم الآية بخط المصحف يُرسم زخرفة
  const top = H === 1080 ? 150 : 300, bottom = H === 1080 ? 200 : 330;
  shChip(ctx, `سورة ${su.name}`, W / 2, top - 20, th);
  const boxW = W - 220, boxH = H - top - bottom - 40;
  const f = shFit(ctx, words, SH_MUSHAF, boxW, boxH, H === 1080 ? 84 : 96, 1.9);
  ctx.fillStyle = th.ink;
  const y0 = top + 30 + (boxH - f.lines.length * f.lh) / 2;
  shDrawLines(ctx, f.lines, W / 2, boxW, y0, f.lh, f.gap, false);
  ctx.font = `400 32px ${SH_UI}`; ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = th.acc;
  ctx.fillText(a2 > a ? `الآيات ${AR_NUM(a)}–${AR_NUM(a2)}` : `الآية ${AR_NUM(a)}`, W / 2, H - bottom + 50);
}

function shDrawDhikr(ctx, W, H, th) {
  const { text, title } = shState;
  const top = H === 1080 ? 150 : 300, bottom = H === 1080 ? 200 : 330;
  shChip(ctx, title, W / 2, top - 20, th);
  const boxW = W - 220, boxH = H - top - bottom - 40;
  const f = shFit(ctx, text.split(/\s+/).filter(Boolean), SH_DHIKR, boxW, boxH, H === 1080 ? 72 : 84, 1.95, '500');
  ctx.fillStyle = th.ink;
  const y0 = top + 30 + (boxH - f.lines.length * f.lh) / 2;
  shDrawLines(ctx, f.lines, W / 2, boxW, y0, f.lh, f.gap, false);
  ctx.font = `400 32px ${SH_UI}`; ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = th.acc; ctx.globalAlpha = 0.9;
  ctx.fillText(shState.src, W / 2, H - bottom + 50); ctx.globalAlpha = 1;
}

// صفحة المصحف كما طُبعت: ١٥ سطراً من data/quran-lines.json
function shDrawPage(ctx, W, H, th) {
  const p = shState.p, lines = qLines.pages[p - 1];
  const story = H > W;
  const pad = story ? 110 : 96, top = story ? 250 : 120, bottom = story ? 280 : 150;
  const boxW = W - 2 * pad, boxH = H - top - bottom;
  // ورقة المصحف
  ctx.fillStyle = '#f8f1e1'; shRound(ctx, pad - 30, top - 30, boxW + 60, boxH + 96, 22); ctx.fill();
  ctx.strokeStyle = th.acc; ctx.lineWidth = 3; ctx.stroke();
  const lh = boxH / 15;
  // الحجم: أعرض سطر يملأ العرض
  ctx.font = `40px ${SH_MUSHAF}`;
  const toks = L => L.flatMap(([s, a, w0, w1]) => { const t = qTok(s, a), out = []; for (let k = w0; k <= w1; k++) out.push(k < t.length ? t[k] : AR_NUM(a)); return out; });
  let maxW = 0;
  for (const L of lines) if (L && Array.isArray(L[0])) maxW = Math.max(maxW, ctx.measureText(toks(L).join(' ')).width);
  const fs = Math.min(lh / 1.5, 40 * boxW / (maxW || boxW) * 0.97);
  ctx.fillStyle = '#1d1a12';
  lines.forEach((L, i) => {
    const y = top + i * lh;
    if (!L) return;
    ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (L[0] === 'h') {
      ctx.fillStyle = '#efe3c5'; shRound(ctx, pad, y + lh * 0.12, boxW, lh * 0.76, 14); ctx.fill();
      ctx.strokeStyle = '#b89a52'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#6b5520'; ctx.font = `${fs * 0.9}px ${SH_MUSHAF}`;
      ctx.fillText(`سورة ${qSurah(L[1]).name}`, W / 2, y + lh / 2);
      ctx.fillStyle = '#1d1a12';
      return;
    }
    ctx.font = `${fs}px ${SH_MUSHAF}`;
    if (L[0] === 'b') { ctx.fillText(qData.basmala, W / 2, y + lh / 2); return; }
    const words = toks(L), gap = fs * 0.25;
    const w = ctx.measureText(words.join(' ')).width;
    const short = p <= 2 || w < boxW * 0.55;
    shDrawLines(ctx, [{ words, w: short ? 0 : boxW }], W / 2, boxW, y, lh, gap, !short);
  });
  // الجزء ورقم الصفحة
  const first = lines.find(L => L && Array.isArray(L[0]))[0];
  ctx.font = `500 30px ${SH_DHIKR}`; ctx.fillStyle = '#8a7a55'; ctx.textBaseline = 'middle';
  ctx.direction = 'rtl'; ctx.textAlign = 'right'; ctx.fillText(`الجزء ${AR_NUM(qJuzOf(first[0], first[1]))}`, W - pad, top + boxH + 34);
  ctx.textAlign = 'left'; ctx.fillText(AR_NUM(p), pad, top + boxH + 34);
  if (story) shChip(ctx, qPageSurahs(p).map(s => `سورة ${qSurah(s).name}`).join(' · '), W / 2, top - 110, th);
}

function shDraw(canvas) {
  const st = shStyle(), th = SH_THEMES.find(t => t.id === st.theme);
  const [W, H] = SH_SIZES[shState.kind === 'page' && st.size === 'post' ? 'story' : st.size];
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  shBackground(ctx, W, H, th);
  if (shState.kind === 'ayah') shDrawAyah(ctx, W, H, th);
  else if (shState.kind === 'page') shDrawPage(ctx, W, H, th);
  else shDrawDhikr(ctx, W, H, th);
  shBrand(ctx, W, H, th);
}
function shFonts() {
  if (!document.fonts) return Promise.resolve();
  return Promise.all([`40px ${SH_MUSHAF}`, `500 40px "Noto Naskh Arabic"`, `400 32px "Alexandria"`, `600 34px "Alexandria"`, `700 34px "Alexandria"`]
    .map(f => document.fonts.load(f).catch(() => null)));
}

/* ---------- الواجهة ---------- */
function shText() {
  if (shState.kind === 'ayah') {
    const { s, a, a2 } = shState;
    const t = [];
    for (let k = a; k <= a2; k++) t.push(`${qData.text[s - 1][k - 1]} ﴿${AR_NUM(k)}﴾`);
    return `${t.join(' ')}\n[${qSurah(s).name}: ${AR_NUM(a)}${a2 > a ? '–' + AR_NUM(a2) : ''}]`;
  }
  if (shState.kind === 'dhikr') return `${shState.text}\n(${shState.ref})`;
  return '';
}
function shFileName() {
  if (shState.kind === 'ayah') return `rafiq-${shState.s}-${shState.a}${shState.a2 > shState.a ? '-' + shState.a2 : ''}.png`;
  if (shState.kind === 'page') return `rafiq-page-${shState.p}.png`;
  return 'rafiq-dhikr.png';
}
function shPanelHTML() {
  const st = shStyle(), k = shState.kind;
  const title = shState.head ? shState.head : k === 'ayah' ? 'مشاركة الآية' : k === 'page' ? `مشاركة الصفحة ${AR_NUM(shState.p)}` : 'مشاركة الذكر';
  const n = k === 'ayah' ? shState.a2 - shState.a + 1 : 0, max = k === 'ayah' ? qSurah(shState.s).count : 0;
  return `<div class="cal-backdrop" data-sh-close></div>
  <div class="cal-sheet sh-sheet" role="dialog" aria-label="${title}">
    <div class="cal-grip"></div>
    <div class="sh-head"><b>${title}</b><button class="circle-btn sm" data-sh-close aria-label="إغلاق">✕</button></div>
    <div class="sh-prev${k === 'page' || st.size === 'story' ? ' tall' : ''}"><canvas id="shCanvas" aria-label="معاينة الصورة"></canvas></div>
    <div class="sh-lb">الشكل</div>
    <div class="sh-themes" role="radiogroup" aria-label="الشكل">${SH_THEMES.map(t => `<button role="radio" aria-checked="${t.id === st.theme}" aria-label="${t.name}" data-sh-theme="${t.id}" style="background:linear-gradient(135deg,${t.bg[0]},${t.bg[1]});--acc:${t.acc}"></button>`).join('')}</div>
    <div class="sh-row">
      ${k === 'page' ? '' : `<div><div class="sh-lb">المقاس</div><div class="sh-seg" role="group" aria-label="المقاس">
        <button data-sh-size="post" aria-pressed="${st.size === 'post'}">منشور</button><button data-sh-size="story" aria-pressed="${st.size === 'story'}">ستوري</button></div></div>`}
      ${k === 'ayah' ? `<div><div class="sh-lb">الآيات (حتى ${AR_NUM(SH_MAX_AYAT)})</div><div class="sh-seg sh-step">
        <button data-sh-ayat="-1" aria-label="آية أقل"${n <= 1 ? ' disabled' : ''}>−</button><span>${AR_NUM(shState.a)}${n > 1 ? '–' + AR_NUM(shState.a2) : ''}</span><button data-sh-ayat="1" aria-label="آية أخرى"${n >= SH_MAX_AYAT || shState.a2 >= max ? ' disabled' : ''}>+</button></div></div>` : ''}
    </div>
    <div class="sh-acts">
      <button class="primary" data-sh-go="image">مشاركة الصورة</button>
      ${k === 'page' ? '' : '<button class="btn-soft" data-sh-go="text">مشاركة كنص</button>'}
    </div>
  </div>`;
}
function shRedraw() {
  const host = document.getElementById('shHost');
  if (!host) return;
  host.innerHTML = shPanelHTML();
  const c = document.getElementById('shCanvas');
  shFonts().then(() => { if (c.isConnected) shDraw(c); });
}
function shOpen(state) {
  shState = state;
  let host = document.getElementById('shHost');
  if (!host) { host = document.createElement('div'); host.id = 'shHost'; document.body.appendChild(host); }
  host.classList.remove('closing');
  document.body.classList.add('cal-open');
  shRedraw();
}
function shClose() {
  const host = document.getElementById('shHost');
  if (!host) return;
  host.classList.add('closing');
  setTimeout(() => { host.remove(); shState = null; if (!document.getElementById('calHost')) document.body.classList.remove('cal-open'); }, 180);
}
const shOpenAyah = (s, a) => shOpen({ kind: 'ayah', s, a, a2: a });
const shOpenPage = p => shOpen({ kind: 'page', p });
// ذكر أو دعاء: من حصن المسلم افتراضياً، أو بمرجعه (الأدعية المكتوبة يدوياً)
function shOpenDhikr(text, title, ref) {
  const src = ref ? (ref.split('—').pop().trim() || ref).slice(0, 48) : 'من حصن المسلم';
  shOpen({ kind: 'dhikr', text: text.replace(EVE_NOTE, '').trim(), title, src, ref: ref || `${title} — حصن المسلم` });
}

function shShareImage() {
  const c = document.getElementById('shCanvas');
  if (!c) return;
  c.toBlob(blob => {
    if (!blob) { toast('تعذّر تجهيز الصورة'); return; }
    const file = new File([blob], shFileName(), { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file] }).catch(err => { if (err && err.name !== 'AbortError') shDownload(blob); });
    } else shDownload(blob);
  }, 'image/png');
}
function shDownload(blob) {
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = shFileName();
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  toast('حُفظت الصورة على جهازك — شاركها من معرض الصور');
}
function shShareText() {
  const text = shText();
  if (navigator.share) { navigator.share({ text }).catch(() => { /* أُلغيت */ }); return; }
  copyText(text, 'نُسخ النص — الصقه حيث تريد');
}

document.addEventListener('click', e => {
  if (!shState) return;
  const t = e.target;
  if (!t.closest('#shHost')) return;
  if (t.closest('[data-sh-close]')) { shClose(); return; }
  const th = t.closest('[data-sh-theme]');
  if (th) { shSaveStyle({ ...shStyle(), theme: th.dataset.shTheme }); shRedraw(); return; }
  const sz = t.closest('[data-sh-size]');
  if (sz) { shSaveStyle({ ...shStyle(), size: sz.dataset.shSize }); shRedraw(); return; }
  const ay = t.closest('[data-sh-ayat]');
  if (ay && shState.kind === 'ayah') {
    const max = Math.min(qSurah(shState.s).count, shState.a + SH_MAX_AYAT - 1);
    shState.a2 = Math.max(shState.a, Math.min(max, shState.a2 + Number(ay.dataset.shAyat)));
    shRedraw(); return;
  }
  const go = t.closest('[data-sh-go]');
  if (go) { if (go.dataset.shGo === 'image') shShareImage(); else shShareText(); }
});
document.addEventListener('keydown', e => { if (shState && e.key === 'Escape') shClose(); });
