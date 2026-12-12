'use strict';
/*
 * رفيق — صوت واحد في كل مرة.
 * كل مصدر صوت (التلاوة، الإذاعة، والأذان لاحقاً) يطلب «التركيز» قبل التشغيل بدالة إيقافه،
 * فيتوقف المصدر السابق تلقائياً، ولا يحتاج أي مصدر أن يعرف غيره.
 *   AudioFocus.claim('quran', qStop)   — قبل التشغيل
 *   AudioFocus.release('quran')        — عند الإيقاف
 */
const AudioFocus = (() => {
  let cur = null;   // { owner, stop }
  return {
    claim(owner, stop) {
      if (cur && cur.owner !== owner) {
        const prev = cur;
        cur = null;
        try { prev.stop(); } catch (e) { /* المصدر السابق توقف بالفعل */ }
      }
      cur = { owner, stop };
    },
    release(owner) { if (cur && cur.owner === owner) cur = null; },
    owner: () => (cur ? cur.owner : null),
  };
})();
