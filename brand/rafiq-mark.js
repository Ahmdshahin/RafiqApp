/*
 * رفيق — مصدر الشعار الوحيد. كل الصفحات وملفات SVG تُبنى من هنا.
 *
 * الفكرة: رفيقان يرفعان يديهما فتلتقيان فوق رأسيهما في قمة قوس مدبّب —
 * صحبتهما نفسها هي التي ترسم المحراب. الرفيق بالتيل (أطول، يسند)، وأنت بالذهبي،
 * والنقطة الذهبية في القمة هي اليدان المتشابكتان.
 *
 * الشبكة: viewBox 0 0 120 120. الوحدة x = قطر رأس الرفيق (21) وتُستخدم للمسافات الآمنة.
 */
const RAFIQ = {
  colors: {
    ivory: '#F6F1E7',  // 60% — الأساس
    teal: '#0F4C5C',   // 30% — الأساسي
    gold: '#C9A227',   // 10% — أنت / الإنجاز
    ink: '#1E2A2C',    // النصوص
    muted: '#6E756F',  // النصوص الثانوية
    night: '#0B1D22',  // خلفية الوضع الداكن
  },
  tagline: 'رفيقك في العبادة ومحاسبة النفس',

  // الرمز. ink = لون الرفيق، gold = لونك واليدين
  symbol(ink, gold) {
    return `
    <circle cx="80" cy="52" r="10.5" fill="${ink}"/>
    <path d="M80 71 V110" stroke="${ink}" stroke-width="15" stroke-linecap="round"/>
    <path d="M87.5 76 C99 56 93 31 60 10" fill="none" stroke="${ink}" stroke-width="7" stroke-linecap="round"/>
    <circle cx="40" cy="60" r="9" fill="${gold}"/>
    <path d="M40 77 V110" stroke="${gold}" stroke-width="13" stroke-linecap="round"/>
    <path d="M33.5 81 C21 57 27 31 60 10" fill="none" stroke="${gold}" stroke-width="7" stroke-linecap="round"/>
    <circle cx="60" cy="10" r="6.5" fill="${gold}"/>`;
  },

  symbolSvg(ink, gold, size, attrs = '') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"${size ? ` width="${size}" height="${size}"` : ''} ${attrs}>${this.symbol(ink, gold)}</svg>`;
  },

  // الشعار الأفقي: الرمز يميناً ثم الكلمة (والشعار النصي اختياري)
  lockupSvg(ink, gold, textColor, { tagline = false, width } = {}) {
    const h = tagline ? 128 : 120, w = tagline ? 540 : 330;
    const tag = tagline ? `<text x="${w - 140}" y="121" text-anchor="start" direction="rtl" font-family="Alexandria, sans-serif" font-weight="500" font-size="20" fill="${textColor}" opacity=".78">${this.tagline}</text>` : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"${width ? ` width="${width}" height="${(width * h / w).toFixed(1)}"` : ''} role="img" aria-label="رفيق">
      <g transform="translate(${w - 120} ${tagline ? 4 : 0})">${this.symbol(ink, gold)}</g>
      <text x="${w - 140}" y="${tagline ? 74 : 86}" text-anchor="start" direction="rtl" font-family="Alexandria, sans-serif" font-weight="700" font-size="${tagline ? 72 : 82}" fill="${textColor}">رفيق</text>
      ${tag}
    </svg>`;
  },

  // الشعار الرأسي: الرمز فوق الكلمة
  stackedSvg(ink, gold, textColor, width) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 230"${width ? ` width="${width}" height="${(width * 230 / 200).toFixed(1)}"` : ''} role="img" aria-label="رفيق">
      <g transform="translate(40 0)">${this.symbol(ink, gold)}</g>
      <text x="100" y="208" text-anchor="middle" direction="rtl" font-family="Alexandria, sans-serif" font-weight="700" font-size="66" fill="${textColor}">رفيق</text>
    </svg>`;
  },

  // أيقونة التطبيق: الرمز على مربع مستدير
  appIconSvg(bg, ink, gold, size) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"${size ? ` width="${size}" height="${size}"` : ''}>
      <rect width="120" height="120" rx="27" fill="${bg}"/>
      <g transform="translate(17 15) scale(.72)">${this.symbol(ink, gold)}</g></svg>`;
  },

  /* ============================================================
   * النقوش (Patterns) — كلها مشتقة من الرمز:
   *  arches  : أقواس المحراب متتابعة صفوفاً متداخلة، وفي قمة بعضها نقطة ذهبية (اليدان المتشابكتان)
   *  lattice : شبكة مشربية من قوس المحراب ومقلوبه — هندسة إسلامية خالصة من شكلنا نحن
   *  pairs   : نقطتان متجاورتان (أنت ورفيقك) في صفوف متبادلة — النقش الأهدأ للخلفيات الكبيرة
   * كل نقش يُرجع محتوى <pattern> بمقاس بلاطته.
   * ============================================================ */
  patterns: {
    arches(line, gold, w = 1.6) {
      const arch = (x, y) => `<path d="M${x - 20} ${y + 40} V${y + 4} C${x - 20} ${y - 12} ${x - 10} ${y - 22} ${x} ${y - 30} C${x + 10} ${y - 22} ${x + 20} ${y - 12} ${x + 20} ${y + 4} V${y + 40}" fill="none" stroke="${line}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
      const dot = (x, y) => `<circle cx="${x}" cy="${y - 30}" r="2.6" fill="${gold}"/>`;
      // بلاطة 48×140: قوس كامل، وقوس متداخل في نصف الصف التالي (مع نسختيه على الحافتين)
      return { w: 48, h: 140, body:
        arch(24, 40) + dot(24, 40) +
        arch(0, 110) + arch(48, 110) + arch(0, -30) + arch(48, -30) };
    },
    lattice(line, gold, w = 1.4) {
      // قوس مدبّب ومقلوبه في بلاطة 40×56 يكوّنان شبكة مشربية، ونقطة ذهبية في كل عقدة رابعة
      return { w: 40, h: 56, body: `
        <path d="M0 56 C0 30 10 14 20 0 C30 14 40 30 40 56" fill="none" stroke="${line}" stroke-width="${w}"/>
        <path d="M0 0 C0 26 10 42 20 56 C30 42 40 26 40 0" fill="none" stroke="${line}" stroke-width="${w}"/>
        <circle cx="20" cy="28" r="2" fill="${gold}"/>` };
    },
    pairs(ink, gold, r = 2.6) {
      // نقطتان متجاورتان، والصف التالي مُزاح بنصف خطوة
      return { w: 44, h: 44, body: `
        <circle cx="8" cy="11" r="${r}" fill="${ink}"/><circle cx="16" cy="11" r="${r}" fill="${gold}"/>
        <circle cx="30" cy="33" r="${r}" fill="${ink}"/><circle cx="38" cy="33" r="${r}" fill="${gold}"/>` };
    },
  },

  // مستطيل مملوء بنقش. opts: { bg, opacity, scale }
  patternSvg(name, colors, width, height, opts = {}) {
    const p = this.patterns[name](...colors);
    const id = `rp-${name}-${Math.random().toString(36).slice(2, 7)}`;
    const sc = opts.scale || 1;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice">
      <defs><pattern id="${id}" width="${p.w}" height="${p.h}" patternUnits="userSpaceOnUse" patternTransform="scale(${sc})">${p.body}</pattern></defs>
      ${opts.bg ? `<rect width="100%" height="100%" fill="${opts.bg}"/>` : ''}
      <rect width="100%" height="100%" fill="url(#${id})" opacity="${opts.opacity ?? 1}"/></svg>`;
  },
};
if (typeof module !== 'undefined') module.exports = RAFIQ;
