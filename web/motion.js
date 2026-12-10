'use strict';
/*
 * رفيق — طبقة الحركة
 * التطبيق يعيد رسم #main كاملاً مع كل تفاعل، لذا نميّز بين حالتين:
 *  ١) الانتقال إلى شاشة أخرى (تبويب، فتح أداة، شاشة فرعية، رجوع):
 *     دخول الشاشة بانزلاق خفيف حسب الاتجاه، وظهور متتابع للبطاقات والصفوف،
 *     وامتلاء الأشرطة والحلقات من الصفر، وعدّ الأرقام.
 *  ٢) تفاعل داخل الشاشة نفسها (تأشير بند، عدّاد…):
 *     الحلقات والأشرطة تنتقل من قيمتها السابقة إلى الجديدة، ونبضة خفيفة على البطاقة التي تغيّرت.
 * كل ذلك يتوقف تماماً مع «تقليل الحركة» في إعدادات الجهاز.
 * تُحمَّل بعد app.js وقبل بقية الأدوات، وتلف render().
 */
(() => {
  const reduce = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  const main = document.getElementById('main');
  if (!main || typeof render !== 'function') return;

  // اتجاه الانتقال: يُستنتج من آخر ضغطة قبل الرسم
  let hint = 'fwd';
  document.addEventListener('click', e => {
    const t = e.target;
    if (!t || !t.closest) return;
    if (t.closest('[data-act="tab"]')) hint = 'tab';
    else if (t.closest('[data-tool-back], [aria-label^="رجوع"], [data-act="back"]')) hint = 'back';
    else hint = 'fwd';
  }, true);

  const screenKey = () => {
    const h = main.querySelector('h1, .page-title');
    const tool = typeof toolState !== 'undefined' ? toolState.open || '' : '';
    return `${view}|${tool}|${h ? h.textContent.trim() : ''}`;
  };

  /* ---------- لقطة قبل الرسم ---------- */
  const MORPH = [
    ['.ring .bar', 'dash'],
    ['.meter > i, .hp-seg > i, .hp-fill', 'width'],
  ];
  function snapshot() {
    const vals = MORPH.map(([sel, kind]) => [...main.querySelectorAll(sel)].map(el =>
      kind === 'dash' ? getComputedStyle(el).strokeDashoffset : el.style.width || getComputedStyle(el).width));
    const nums = [...main.querySelectorAll('.ring b')].map(el => el.textContent);
    const cards = new Map();
    main.querySelectorAll('[id^="card-"]').forEach(el => cards.set(el.id, el.className + '|' + el.textContent));
    return { vals, nums, cards };
  }

  /* ---------- انتقال القيم داخل الشاشة نفسها ---------- */
  function morph(snap) {
    MORPH.forEach(([sel, kind], gi) => {
      const old = snap.vals[gi];
      main.querySelectorAll(sel).forEach((el, i) => {
        if (old[i] == null) return;
        if (kind === 'dash') {
          const target = el.getAttribute('stroke-dashoffset');
          el.style.transition = 'none'; el.style.strokeDashoffset = old[i];
          void el.getBoundingClientRect();
          el.style.transition = ''; el.style.strokeDashoffset = target;
        } else {
          const target = el.style.width;
          if (!target || target === old[i]) return;
          el.style.transition = 'none'; el.style.width = old[i];
          void el.offsetWidth;
          el.style.transition = 'width .55s var(--ease-out)'; el.style.width = target;
        }
      });
    });
    main.querySelectorAll('.ring b').forEach((el, i) => countUp(el, snap.nums[i], 450));
    // نبضة على البطاقة التي تغيّرت (إن كان التغيير محدوداً — تبديل اليوم يغيّر الكل فنتجاهله)
    const changed = [];
    main.querySelectorAll('[id^="card-"]').forEach(el => {
      const was = snap.cards.get(el.id);
      if (was !== undefined && was !== el.className + '|' + el.textContent) changed.push(el);
    });
    // لا نبضة على البطاقة: انكماشها وعودتها كانا يظهران «هزة» عند تعليم البند؛ فقط علامة ✓ على البند الذي تغيّر
    if (changed.length && changed.length <= 2) changed.forEach(el => el.classList.add('m-ticked'));
  }

  /* ---------- دخول شاشة جديدة ---------- */
  const STAGGER = '.dk-list, .tl-list, .tl-quad, .tl-pair, .nm-grid, .lib-people, .lib-cards, .lib-tl, .m-list, .dk-items, .du-prophets, .hbars, .kpis, .q-pos';
  function enter(dir) {
    main.classList.remove('nav-fwd', 'nav-back', 'nav-tab');
    void main.offsetWidth;
    main.classList.add('nav-' + dir);
    // ظهور متتابع: أقسام الصفحة، ثم أول عناصر كل قائمة
    [...main.children].slice(0, 14).forEach((el, i) => el.style.setProperty('--mi', i));
    main.querySelectorAll(STAGGER).forEach(box => {
      [...box.children].slice(0, 12).forEach((el, i) => { el.classList.add('m-item'); el.style.setProperty('--mj', i); });
    });
    // الحلقة من الصفر
    main.querySelectorAll('.ring .bar').forEach(el => {
      const target = el.getAttribute('stroke-dashoffset'), full = el.getAttribute('stroke-dasharray');
      el.style.transition = 'none'; el.style.strokeDashoffset = full;
      void el.getBoundingClientRect();
      el.style.transition = 'stroke-dashoffset .9s var(--ease-out) .12s'; el.style.strokeDashoffset = target;
    });
    // العدّ من الصفر للحلقة فقط (رقمها في مربع ثابت)؛ أرقام المؤشرات تظهر بقيمتها: تغيّر عرضها أثناء العدّ كان يحرّك ما حولها
    main.querySelectorAll('.ring b').forEach(el => countUp(el, '0', 800));
    clearTimeout(enter.t);
    enter.t = setTimeout(() => main.classList.remove('nav-fwd', 'nav-back', 'nav-tab'), 900);
  }

  /* ---------- مساعدات ---------- */
  const AR = '٠١٢٣٤٥٦٧٨٩';
  const toWest = s => String(s).replace(/[٠-٩]/g, d => AR.indexOf(d));
  // عدّ رقم من قيمة إلى أخرى مع الحفاظ على بقية النص (٪، الأرقام العربية…)
  function countUp(el, fromText, dur) {
    const text = el.textContent, m = /\d+|[٠-٩]+/.exec(text);
    if (!m) return;
    const arabic = /[٠-٩]/.test(m[0]);
    const to = parseInt(toWest(m[0]), 10), fm = /\d+|[٠-٩]+/.exec(fromText || '');
    const from = fm ? parseInt(toWest(fm[0]), 10) : 0;
    if (from === to || !Number.isFinite(to) || to > 100000) return;
    const pre = text.slice(0, m.index), post = text.slice(m.index + m[0].length), t0 = performance.now();
    const fmtN = n => (arabic ? String(n).replace(/\d/g, d => AR[d]) : String(n));
    const step = now => {
      if (!el.isConnected) return;
      const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      el.textContent = pre + fmtN(Math.round(from + (to - from) * e)) + post;
      if (p < 1) requestAnimationFrame(step);
    };
    el.textContent = pre + fmtN(from) + post;
    requestAnimationFrame(step);
  }
  function replay(el, cls) {
    el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
    setTimeout(() => el.classList.remove(cls), 600);
  }

  /* ---------- لف render ---------- */
  const baseRender = render;
  let lastKey = '';
  render = function () {
    if (reduce.matches) { baseRender.apply(this, arguments); lastKey = screenKey(); return; }
    const snap = main.firstElementChild ? snapshot() : null;
    baseRender.apply(this, arguments);
    const key = screenKey();
    const onboarding = document.body.classList.contains('onboarding');
    if (!onboarding && key !== lastKey && lastKey) enter(hint);
    else if (snap && key === lastKey) morph(snap);
    lastKey = key;
    hint = 'fwd';
  };
})();
