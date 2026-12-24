'use strict';
/*
 * رفيق — الرجوع والنوافذ: سلوك واحد لكل الشاشات
 * - زر الرجوع في الجهاز (وإيماءته) وEscape: يُغلق النافذة العليا. وزر الرجوع وحده يكمل: يعود خطوة داخل الأداة، ثم إلى «اليوم»، ثم يخرج.
 * - لا تعرف هذه الوحدة الشاشات: تضغط ما يضغطه المستخدم نفسه — خلفية النافذة (‎-dim / cal-backdrop) أو زر «رجوع» أعلى الشاشة.
 *   فأي نافذة أو أداة جديدة بهما تعمل هنا بلا كود إضافي.
 * - في سجل المتصفح مدخل واحد إضافي ما دام هناك ما يُرجع إليه، ويُزال حين نعود إلى «اليوم»، فلا تحتاج ضغطتين للخروج.
 * يعتمد على app.js (view, cur, render, todayKey, authState, introState). يستدعيه render، ونفحص بعد كل ضغطة.
 */
const backNav = { armed: !!(history.state && history.state.rafiqBack), leaving: false, dialog: false };
try { history.scrollRestoration = 'manual'; } catch (e) { /* متصفح قديم */ }   // موضع التمرير نضبطه نحن

const backShown = el => el.getClientRects().length > 0 && !el.closest('.closing');
// خلفية النافذة العليا، أو null
function topSheetDim() {
  const all = [...document.querySelectorAll('.cal-backdrop, .pk-dim, .ts-dim')].filter(backShown);
  const z = el => Number(getComputedStyle(el).zIndex) || 0;
  return all.reduce((top, el) => (!top || z(el) >= z(top) ? el : top), null);
}
// ما الذي يفعله الرجوع الآن؟ دالة، أو null إن كنا في البداية
function backStep() {
  const dim = topSheetDim();
  if (dim) return () => dim.click();
  if (document.body.classList.contains('onboarding')) {
    const prev = document.querySelector('.intro') && introState.step > 0 && document.querySelector(`.intro-dots [data-i="${introState.step - 1}"]`);
    return prev ? () => prev.click() : null;
  }
  const btn = [...document.querySelectorAll('#main .q-sheet [data-q-unsel], #main .circle-btn[aria-label^="رجوع"]')].filter(backShown).sort((a, b) => (b.closest('.q-sheet') ? 1 : 0) - (a.closest('.q-sheet') ? 1 : 0))[0];
  if (btn) return () => btn.click();
  if (view !== 'today' || cur !== todayKey()) return () => { view = 'today'; cur = todayKey(); render(); window.scrollTo(0, 0); };
  return null;
}
function backSync() {
  // نافذة فُتحت للتو: ينتقل إليها التركيز ليقرأها قارئ الشاشة وتعمل لوحة المفاتيح داخلها
  const dlg = [...document.querySelectorAll('[role="dialog"][aria-modal="true"]')].filter(backShown).pop();
  if (dlg && !backNav.dialog && !dlg.contains(document.activeElement)) { dlg.tabIndex = -1; dlg.focus({ preventScroll: true }); }
  backNav.dialog = !!dlg;
  if (backNav.leaving) return;
  const more = !!backStep();
  if (more && !backNav.armed) { backNav.armed = true; history.pushState({ rafiqBack: 1 }, ''); }
  else if (!more && backNav.armed) { backNav.leaving = true; history.back(); }
}
window.addEventListener('popstate', () => {
  const ours = backNav.leaving;   // أزلنا المدخل بأنفسنا: المستخدم لم يضغط رجوع
  backNav.leaving = false;
  backNav.armed = !!(history.state && history.state.rafiqBack);
  if (!ours && !backNav.armed) { const step = backStep(); if (step) step(); }
  setTimeout(backSync, 0);
});
document.addEventListener('keydown', e => {
  const dim = e.key === 'Escape' && topSheetDim();
  if (dim) dim.click();
});
// بعد الضغطة مباشرة، ثم بعد ما قد يتأخر فتحه (بيانات الأداة، وإغلاق النافذة بحركة)
document.addEventListener('click', () => { setTimeout(backSync, 0); setTimeout(backSync, 500); });
setTimeout(backSync, 0);
