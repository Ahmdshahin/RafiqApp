'use strict';
/*
 * رفيق — شكل واحد للأرقام في كل الشاشات، مهما كتبها الكود (core/digits.js).
 * - نحوّل ما يُكتب في الصفحة قبل أن يظهر: بعد render مباشرة، وما عداه (النوافذ، العدّاد، الرسائل) بمراقب واحد. فلا تحتاج أي شاشة جديدة إلى شيء.
 * - لا يُمسّ النص الشرعي (ما كُتب بخط المصحف أو خط الأحاديث والأذكار، وأرقام الآيات منه)، ولا [data-raw]، ولا ما يكتبه المستخدم في الخانات.
 * يعتمد على app.js (S).
 */
const DIGITS_SKIP = 'script, style, textarea, canvas, [data-raw]';
const digitsStyle = () => (typeof S !== 'undefined' && S && S.settings && S.settings.digits === 'ar' ? 'ar' : 'la');
const digitsSacred = el => /^["']?(KFGQPC|Noto Naskh|Amiri)/.test(getComputedStyle(el).fontFamily);

function digitsText(node, style) {
  const text = node.nodeValue, next = Digits.apply(text, style), el = node.parentElement;
  if (next !== text && el && !el.closest(DIGITS_SKIP) && !digitsSacred(el)) node.nodeValue = next;
}
function digitsIn(root) {
  const style = digitsStyle();
  if (root.nodeType === Node.TEXT_NODE) { digitsText(root, style); return; }
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) digitsText(walk.currentNode, style);
  for (const el of root.querySelectorAll('[placeholder]')) { const p = el.getAttribute('placeholder'), next = Digits.apply(p, style); if (next !== p) el.setAttribute('placeholder', next); }
}
new MutationObserver(list => {
  for (const m of list) { if (m.type === 'characterData') digitsIn(m.target); else m.addedNodes.forEach(digitsIn); }
}).observe(document.body, { childList: true, characterData: true, subtree: true });
