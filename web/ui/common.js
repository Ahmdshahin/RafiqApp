'use strict';
/*
 * رفيق — أدوات واجهة مشتركة بين الشاشات والأدوات (كانت موزّعة في adhkar.js و dua.js).
 * - الأرقام العربية والأيقونات الصغيرة (نسخ، مشاركة، تشغيل).
 * - شريط التشغيل السفلي (تلاوة المصحف وصوت الأذكار).
 * - تفضيلات القراءة على الجهاز: حجم الخط، وطريقة القراءة (تمرير أو تقليب صفحات).
 * - النسخ للحافظة برسالة موحّدة.
 * يعتمد على: app.js (toast) — وقت الاستدعاء فقط.
 * يُحمَّل قبل app.js، فلا يستعمل شيئاً منها عند التحميل.
 */

/* ---------- الأرقام والأيقونات ---------- */
const AR_NUM = n => String(n).replace(/\d/g, x => '٠١٢٣٤٥٦٧٨٩'[x]);
const appUrl = () => location.origin + location.pathname;   // رابط التطبيق بلا وسائط: للرجوع بعد الدخول ولروابط الدعوة
const SHARE_IC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V4"/><path d="m7.5 8.5 4.5-4.5 4.5 4.5"/><path d="M5 13v6.5h14V13"/></svg>';
const PLAY_IC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z"/></svg>';
const PAUSE_IC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5h3v14H8zM13 5h3v14h-3z"/></svg>';
const STOP_IC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7h10v10H7z"/></svg>';
const COPY_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>';

/* ---------- شريط التشغيل السفلي: إيقاف مؤقت، والعنوان، وإيقاف ----------
 * id: معرّف العنصر (يُستبدل في مكانه عند التحديث). pause/stop: خاصية data-… لكل زر.
 * info: محتوى العنوان (HTML جاهز)، و extra يُضاف بعده (مثل قائمة القارئ في المصحف). */
function playerBarHTML({ id, label, paused, pause, stop, stopLabel, info, extra = '' }) {
  return `<div id="${id}" class="q-player" role="region" aria-label="${label}">
    <button class="q-pbtn" ${pause} aria-label="${paused ? 'متابعة' : 'إيقاف مؤقت'}">${paused ? PLAY_IC : PAUSE_IC}</button>
    <div class="q-pinfo">${info}</div>${extra}
    <button class="q-pbtn ghost" ${stop} aria-label="${stopLabel}">${STOP_IC}</button>
  </div>`;
}

/* ---------- نافذة سفلية (.ts-sheet) خارج #main، فلا يمسحها render ----------
 * key: الشاشة المفتوحة داخلها (يبقى موضع التمرير ما دامت هي). close: خاصية data-… لإغلاقها بالضغط خارجها. html فارغ = أغلقها */
function drawSheet(hostId, key, html, { cls = '', labelledby, close }) {
  let host = document.getElementById(hostId);
  if (!host) { if (!html) return; host = document.createElement('div'); host.id = hostId; document.body.appendChild(host); }
  const old = host.querySelector('.ts-sheet'), top = old && old.dataset.s === key ? old.scrollTop : 0;
  host.innerHTML = html ? `<div class="ts-dim" ${close}></div>
    <div class="ts-sheet tall ${cls}" data-s="${key}" role="dialog" aria-modal="true" aria-labelledby="${labelledby}"><span class="ts-grab" aria-hidden="true"></span>${html}</div>` : '';
  const el = host.querySelector('.ts-sheet');
  if (el) { if (old) el.style.animation = 'none'; el.scrollTop = top; }
}

// تأكيد بشكل التطبيق بدل نافذة المتصفح: وعد بـ true/false. danger: للحذف والمسح
let askDone = null;
function askConfirm(title, text, ok, danger = false) {
  if (askDone) askClose(false);
  return new Promise(resolve => {
    askDone = resolve;
    drawSheet('askHost', 'ask', `<h3 id="askT">${esc(title)}</h3><p>${esc(text)}</p>
      <button class="primary${danger ? ' danger' : ''}" data-ask="1">${esc(ok)}</button><button class="btn-ghost" data-ask="0">إلغاء</button>`,
    { cls: 'ask-sheet', labelledby: 'askT', close: 'data-ask="0"' });
  });
}
function askClose(yes) {
  const done = askDone, host = document.getElementById('askHost');
  askDone = null;
  if (host) host.remove();   // يُنشأ من جديد كل مرة، فيظهر فوق أي نافذة مفتوحة
  if (done) done(yes);
}
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-ask]'); if (b) askClose(b.dataset.ask === '1'); });

/* ---------- النسخ للحافظة ---------- */
function copyText(text, done = 'نُسخ النص') {
  if (!text) return;
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(() => toast(done)).catch(() => toast('تعذّر النسخ'));
  else toast('النسخ غير متاح في هذا المتصفح');
}

/* ---------- حجم الخط (تفضيل على الجهاز) ---------- */
const FONT_KEY = 'rafiq.adhkarFont';
const FONT_SIZES = [17, 19, 21, 24, 27];
function adhkarFont() {
  let i = 1;
  try { i = Number(localStorage.getItem(FONT_KEY)); } catch (e) { i = 1; }
  return Number.isInteger(i) && i >= 0 && i < FONT_SIZES.length ? i : 1;
}

/* ---------- طريقة القراءة: تمرير لأعلى وأسفل، أو تقليب صفحات يميناً ويساراً (على هذا الجهاز) ---------- */
const READ_KEY = 'rafiq.readMode';
function readMode() {
  let m;
  try { m = localStorage.getItem(READ_KEY); } catch (e) { m = null; }
  return m === 'pages' ? 'pages' : 'scroll';
}
const READ_IC = {
  scroll: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 6h14M5 12h14M5 18h14"/></svg>',
  pages: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="4" width="10" height="16" rx="2"/><path d="M3.5 9v6M20.5 9v6"/></svg>',
};
const readModeHTML = () => `<span class="rd-mode" role="group" aria-label="طريقة القراءة">
  ${['scroll', 'pages'].map(m => `<button data-read-mode="${m}" aria-pressed="${readMode() === m}" aria-label="${m === 'scroll' ? 'تمرير لأعلى وأسفل' : 'تقليب الصفحات'}">${READ_IC[m]}</button>`).join('')}</span>`;

// ارتفاع منطقة الصفحات = ما تبقّى من الشاشة فوق شريط التنقل
// أعلى الشريط السفلي العائم من موضعه الثابت (bottom) لا من مكانه المرئي، لأن حركة الشاشة قد تزيحه مؤقتاً
function tabbarTop() {
  const bar = document.querySelector('.tabbar');
  if (!bar || !bar.offsetHeight) return window.innerHeight - 10;
  return window.innerHeight - (parseFloat(getComputedStyle(bar).bottom) || 0) - bar.offsetHeight;
}
