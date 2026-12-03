'use strict';
/*
 * رفيق — صفحات قابلة للتقليب لأدوات القراءة (الأدعية، الرقية، الأربعون، الكتب، القرآن)
 * - يعتمد على readMode / READ_KEY / readModeHTML من adhkar.js، وعلى أنماط dkp-* في styles.css.
 * - كل أداة تبني صفحاتها بـ pagerHTML وتنادي pagerMount(state) بعد الرسم؛ رقم الصفحة يُحفظ في state.page.
 * - الأذكار لها تنفيذها الخاص (عدّاد وانتقال تلقائي) ولا تستخدم هذا الملف.
 */
const pagerReset = {};   // أداة ← دالة تصفّر موضعها عند تبديل طريقة القراءة

// pages: [{ html, label?, cls? }]
function pagerHTML(pages, opts = {}) {
  return `<div class="dkp-pages pg-pages${opts.cls ? ' ' + opts.cls : ''}" data-pager style="--dk-fs:${opts.fs || 21}px;${opts.style || ''}">${pages.map((p, i) => `
    <section class="dkp-page pg-page${p.cls ? ' ' + p.cls : ''}" data-pg="${i}">
      ${p.label ? `<small class="dkp-label">${esc(p.label)}</small>` : ''}
      <div class="dkp-body">${p.html}</div>
    </section>`).join('')}</div>
  <div class="dkp-foot"><button class="circle-btn sm" data-pg-go="-1" aria-label="الصفحة السابقة">›</button><span data-pg-pos></span><button class="circle-btn sm" data-pg-go="1" aria-label="الصفحة التالية">‹</button></div>`;
}
const pgEl = () => document.querySelector('[data-pager]');
const pgIndex = () => { const el = pgEl(); return el ? Math.round(Math.abs(el.scrollLeft) / Math.max(1, el.clientWidth)) : 0; };
function pgGo(i, smooth = true) {
  const el = pgEl(); if (!el) return;
  i = Math.max(0, Math.min(el.children.length - 1, i));
  el.scrollTo({ left: -i * el.clientWidth, behavior: smooth ? 'smooth' : 'auto' });   // من اليمين لليسار
}
// صفحة العنصر (مثلاً آية أو فقرة) داخل التقليب
function pgPageOf(node) { const s = node && node.closest && node.closest('.pg-page'); return s ? Number(s.dataset.pg) : -1; }
function pgFit() {
  const el = pgEl(); if (!el) return;
  const foot = el.nextElementSibling;
  const limit = tabbarTop() - 10;
  // الموضع بلا أثر حركة الدخول (transform) حتى لا يُقاس الارتفاع خطأً أثناءها
  let top = 0;
  for (let n = el; n; n = n.offsetParent) top += n.offsetTop;
  el.style.height = Math.max(300, limit - (top - window.scrollY) - (foot ? foot.offsetHeight : 44)) + 'px';
}
// بعد كل رسم: ضبط الارتفاع، استعادة الصفحة، وتتبّع التقليب
function pagerMount(state, onChange) {
  const el = pgEl();
  if (!el || el.dataset.bound) return;
  el.dataset.bound = '1';
  pgFit();
  setTimeout(pgFit, 520);   // بعد حركة دخول الشاشة
  if (document.fonts) document.fonts.ready.then(pgFit);   // خط المصحف قد يصل متأخراً فيغيّر ارتفاع الرأس
  pgGo(state.page || 0, false);
  const sync = () => {
    const i = pgIndex(), pos = el.parentElement && el.parentElement.querySelector('[data-pg-pos]');
    const changed = state.page !== i;
    state.page = i;
    if (pos) pos.textContent = state.posLabel ? state.posLabel(i) : `${i + 1} من ${el.children.length}`;
    if (changed && onChange) onChange(i);
  };
  sync();
  el.addEventListener('scroll', () => requestAnimationFrame(sync), { passive: true });
}

document.addEventListener('click', e => {
  if (view !== 'tools' || !toolState.open || toolState.open === 'adhkar') return;
  const t = e.target;
  const rm = t.closest('[data-read-mode]');
  if (rm) {
    if (rm.dataset.readMode !== readMode()) {
      try { localStorage.setItem(READ_KEY, rm.dataset.readMode); } catch (err) { /* لا شيء */ }
      if (pagerReset[toolState.open]) pagerReset[toolState.open]();
      render(); window.scrollTo(0, 0);
    }
    return;
  }
  const go = t.closest('[data-pg-go]');
  if (go && pgEl()) pgGo(pgIndex() + Number(go.dataset.pgGo));
});
document.addEventListener('keydown', e => {
  if (!pgEl() || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
  const tag = document.activeElement && document.activeElement.tagName;
  if (/INPUT|TEXTAREA|SELECT/.test(tag || '')) return;
  e.preventDefault();
  pgGo(pgIndex() + (e.key === 'ArrowLeft' ? 1 : -1));
});
window.addEventListener('resize', () => { if (pgEl()) pgFit(); });
