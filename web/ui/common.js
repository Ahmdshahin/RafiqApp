'use strict';
/*
 * رفيق — أدوات واجهة مشتركة بين الشاشات والأدوات (كانت موزّعة في adhkar.js و dua.js).
 * - الأرقام العربية والأيقونات الصغيرة (نسخ، مشاركة).
 * - تفضيلات القراءة على الجهاز: حجم الخط، وطريقة القراءة (تمرير أو تقليب صفحات).
 * - النسخ للحافظة برسالة موحّدة.
 * يعتمد على: app.js (toast) — وقت الاستدعاء فقط.
 * يُحمَّل قبل app.js، فلا يستعمل شيئاً منها عند التحميل.
 */

/* ---------- الأرقام والأيقونات ---------- */
const AR_NUM = n => String(n).replace(/\d/g, x => '٠١٢٣٤٥٦٧٨٩'[x]);
const SHARE_IC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V4"/><path d="m7.5 8.5 4.5-4.5 4.5 4.5"/><path d="M5 13v6.5h14V13"/></svg>';
const COPY_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>';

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
