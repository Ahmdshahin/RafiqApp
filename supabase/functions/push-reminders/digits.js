// مولَّد من web/core/digits.js بـ tools/sync-shared.mjs — لا تعدّله هنا؛ عدّل المصدر ثم شغّل الأداة.
'use strict';
/*
 * رفيق — شكل الأرقام في نص: 123 (الأساسي) أو ١٢٣ (S.settings.digits = 'ar'). دالة خالصة، تعمل في التطبيق وفي دالة الإشعارات.
 * في ١٢٣ تبقى الكلمات اللاتينية كما هي: بريد، ورابط، واسم مستخدم، ورقم دولي (+20).
 * نسخة الخادم مولَّدة: tools/sync-shared.mjs. وتطبيقها على الشاشة في ui/digits.js.
 */
const Digits = (() => {
  const AR = '٠١٢٣٤٥٦٧٨٩';
  const latin = t => t.replace(/[٠-٩]/g, d => AR.indexOf(d)).replace(/(\d)٪/g, '$1%').replace(/(\d)٫(?=\d)/g, '$1.').replace(/(\d)٬(?=\d)/g, '$1,');
  const arabic = t => t.replace(/\S+/g, w => (/[A-Za-z@]|^\+/.test(w) ? w
    : w.replace(/(\d)\.(?=\d)/g, '$1٫').replace(/(\d),(?=\d{3})/g, '$1٬').replace(/(\d)%/g, '$1٪').replace(/\d/g, d => AR[d])));
  const apply = (text, style) => (style === 'ar' ? (/\d/.test(text) ? arabic(text) : text) : /[٠-٩]/.test(text) ? latin(text) : text);
  return { apply };
})();
export default Digits;
