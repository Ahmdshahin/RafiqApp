'use strict';
/*
 * رفيق — العمرة والحج: شرح المناسك خطوة بخطوة، مع رسم توضيحي لكل خطوة، وعدّاد للأشواط والحصيات.
 * - النصوص (الأحاديث بنصها من hadith-api، والآيات من مصحف المجمع) في data/manasik.json، والشرح مختصر للتعريف.
 * - الرسوم مخططات من أعلى (الشمال لأعلى) بـ SVG داخل الملف، وألوانها من متغيرات السمة.
 *   تنبيه: لا تُطبَّق عليها أي قاعدة CSS تعكس الاتجاه، فاتجاه الطواف جزء من المعنى.
 * - العدّاد محفوظ على هذا الجهاز فقط (localStorage)، ولا يُزامَن.
 * يعتمد على: adhkar.js (FONT_SIZES, adhkarFont, FONT_KEY) و dua.js (COPY_ICON, AR_NUM) و tools.js و app.js.
 */
let mnData = null, mnLoading = null, mnError = false;
function loadManasik() {
  if (mnData) return Promise.resolve(mnData);
  if (mnLoading) return mnLoading;
  mnLoading = fetch('data/manasik.json?v=1').then(r => (r.ok ? r.json() : Promise.reject(r.status)))
    .then(d => { mnData = d; return d; })
    .catch(e => { mnLoading = null; throw e; });
  return mnLoading;
}
const mnState = { path: 'umrah', step: null };
const mnOpen = () => view === 'tools' && toolState.open === 'manasik';
const mnPath = () => mnData.paths.find(p => p.id === mnState.path) || mnData.paths[0];
const mnFemale = () => S.settings && S.settings.gender === 'female';

/* ---------- العدّاد (أشواط الطواف والسعي، وحصيات الرمي) ---------- */
const MN_KEY = 'rafiq.manasik';
function mnCounts() { try { return JSON.parse(localStorage.getItem(MN_KEY)) || {}; } catch (e) { return {}; } }
function mnSetCount(key, n) {
  const c = mnCounts(); c[key] = n;
  try { localStorage.setItem(MN_KEY, JSON.stringify(c)); } catch (e) { /* لا شيء */ }
}
const JAMARAT_NAMES = ['الصغرى', 'الوسطى', 'العقبة'];
function mnCounterHTML(c) {
  const n = Math.min(mnCounts()[c.key] || 0, c.n), done = n >= c.n;
  const dots = i => `<i class="${i < n ? 'on' : ''}${i === n && !done ? ' next' : ''}"></i>`;
  let rows;
  if (c.group) {
    rows = JAMARAT_NAMES.map((name, g) => `<div class="mn-dots-row"><small>${name}</small><span class="mn-dots">${
      Array.from({ length: c.group }, (_, i) => dots(g * c.group + i)).join('')}</span></div>`).join('');
  } else rows = `<span class="mn-dots">${Array.from({ length: c.n }, (_, i) => dots(i)).join('')}</span>`;
  const label = c.group
    ? (done ? 'أتممت رمي الجمرات الثلاث' : `${JAMARAT_NAMES[Math.floor(n / c.group)]}: الحصاة ${AR_NUM(n % c.group + 1)} من ${AR_NUM(c.group)}`)
    : (done ? `أتممت ${AR_NUM(c.n)} ${c.unit === 'شوط' ? 'أشواط' : 'حصيات'}` : `${c.unit === 'شوط' ? 'الشوط' : 'الحصاة'} ${AR_NUM(n + 1)} من ${AR_NUM(c.n)}`);
  return `<div class="mn-counter${done ? ' done' : ''}" id="mnCounter" data-key="${c.key}">
    <div class="mn-counter-head"><b>${done ? '✓ ' : ''}${label}</b><small>عدّاد على جهازك يساعدك ألا تنسى العدد</small></div>
    ${rows}
    <div class="mn-counter-actions">
      <button class="mn-tap" data-mn-count="1" ${done ? 'disabled' : ''}>${done ? 'تقبّل الله' : `أتممت ${c.unit === 'شوط' ? 'الشوط' : 'الحصاة'}`}</button>
      <button class="mn-undo" data-mn-count="-1" ${n ? '' : 'disabled'} aria-label="تراجع">تراجع</button>
      <button class="mn-undo" data-mn-count="0" ${n ? '' : 'disabled'} aria-label="من جديد">من جديد</button>
    </div>
  </div>`;
}

/* ---------- الرسوم التوضيحية ---------- */
// الكعبة من أعلى: أركانها نحو الجهات تقريباً — الحجر الأسود شرقاً، والعراقي شمالاً، والشامي غرباً، واليماني جنوباً
function mnKaaba(cx, cy, r, opt = {}) {
  const E = [cx + r, cy], N = [cx, cy - r], W = [cx - r, cy], Sx = [cx, cy + r];
  const pt = p => p.join(',');
  // حِجر إسماعيل: نصف دائرة خارج الضلع الشمالي الغربي (بين الركنين العراقي والشامي)
  const a = [cx - r * .12, cy - r * .88], b = [cx - r * .88, cy - r * .12];
  return `<path class="mf-hijr" d="M${pt(a)} A${r * .54} ${r * .54} 0 0 0 ${pt(b)}"/>
    <polygon class="mf-kaaba" points="${pt(E)} ${pt(N)} ${pt(W)} ${pt(Sx)}"/>
    <polyline class="mf-band" points="${cx + r * .78},${cy - r * .22} ${cx + r * .22},${cy - r * .78}"/>
    <circle class="mf-stone" cx="${E[0] - 2}" cy="${E[1]}" r="${Math.max(3, r * .1)}"/>
    ${opt.maqam ? `<circle class="mf-maqam" cx="${cx + r * .9}" cy="${cy - r * .9}" r="${Math.max(3.5, r * .12)}"/>` : ''}`;
}
const mnArrow = id => `<defs><marker id="${id}" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
  <path d="M0 0 10 5 0 10z" class="mf-arrow"/></marker></defs>`;
const mnNorth = (x, y) => `<g class="mf-north"><path d="M${x} ${y + 12}V${y}m-4 5 4-5 4 5"/><text x="${x}" y="${y + 24}">ش</text></g>`;

function figTawaf(wada) {
  const cx = 160, cy = 104, r = 34, rx = 96, ry = 74;
  const P = { E: [cx + rx, cy], N: [cx, cy - ry], W: [cx - rx, cy], S: [cx, cy + ry] };
  // عكس عقارب الساعة كما يُرى من أعلى: من الشرق (الحجر الأسود) إلى الشمال ثم الغرب ثم الجنوب
  const arc = (p, q) => `<path class="mf-path" marker-end="url(#mnA1)" d="M${p} A${rx} ${ry} 0 0 0 ${q}"/>`;
  return `<svg viewBox="0 0 320 210" class="mf" role="img" aria-label="مخطط الطواف: سبعة أشواط عكس عقارب الساعة، تبدأ وتنتهي عند الحجر الأسود والكعبة عن يسارك">
    ${mnArrow('mnA1')}
    <ellipse class="mf-ring" cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"/>
    ${arc(P.E, P.N)}${arc(P.N, P.W)}${arc(P.W, P.S)}${arc(P.S, P.E)}
    <line class="mf-start" x1="${cx + r}" y1="${cy}" x2="${cx + rx + 14}" y2="${cy}"/>
    ${mnKaaba(cx, cy, r, { maqam: true })}
    <text class="mf-lbl acc" x="${cx + rx - 6}" y="${cy + 18}" text-anchor="middle">الحجر الأسود</text>
    <text class="mf-sub" x="${cx + rx - 6}" y="${cy + 31}" text-anchor="middle">بداية الشوط ونهايته</text>
    <text class="mf-sub" x="${cx + 14}" y="${cy + r + 18}" text-anchor="start">الركن اليماني</text>
    <text class="mf-sub" x="${cx - r - 22}" y="${cy - r - 4}" text-anchor="end">حِجر إسماعيل</text>
    <text class="mf-sub" x="${cx + r + 18}" y="${cy - r - 2}" text-anchor="start">مقام إبراهيم</text>
    <text class="mf-lbl" x="${cx}" y="${cy + ry + 22}" text-anchor="middle">${wada ? 'آخر عهدك بالبيت · ٧ أشواط' : '٧ أشواط · الكعبة عن يسارك'}</text>
    ${mnNorth(18, 8)}
  </svg>`;
}
function figMaqam() {
  return `<svg viewBox="0 0 320 200" class="mf" role="img" aria-label="ركعتا الطواف: المقام بينك وبين الكعبة إن تيسّر">
    ${mnKaaba(96, 120, 40, {})}
    <line class="mf-dash" x1="124" y1="92" x2="222" y2="34"/>
    <circle class="mf-maqam" cx="160" cy="71" r="9"/>
    <text class="mf-lbl" x="172" y="92" text-anchor="start">مقام إبراهيم</text>
    <g class="mf-person"><circle cx="214" cy="39" r="6"/><path d="M204 58q10-12 20 0"/></g>
    <text class="mf-lbl acc" x="232" y="36" text-anchor="start">صلِّ ركعتين</text>
    <text class="mf-sub" x="232" y="50" text-anchor="start">خلف المقام إن تيسّر</text>
    <text class="mf-sub" x="96" y="182" text-anchor="middle">وإلا ففي أي مكان من المسجد</text>
    <g class="mf-cup" transform="translate(246 116)"><path d="M0 0h26l-3 32H3z"/><path d="M2 10h22" class="mf-water"/></g>
    <text class="mf-lbl" x="259" y="168" text-anchor="middle">ماء زمزم</text>
  </svg>`;
}
function figSaee() {
  const L = 52, R = 268, top = 46, gap = 19;
  const lanes = Array.from({ length: 7 }, (_, i) => {
    const y = top + i * gap, toMarwa = i % 2 === 0;
    const [x1, x2] = toMarwa ? [R - 6, L + 8] : [L + 6, R - 8];
    return `<line class="mf-path" marker-end="url(#mnA2)" x1="${x1}" y1="${y}" x2="${x2}" y2="${y}"/>
      <text class="mf-num" x="${toMarwa ? R + 14 : L - 14}" y="${y + 4}" text-anchor="middle">${AR_NUM(i + 1)}</text>`;
  }).join('');
  return `<svg viewBox="0 0 320 200" class="mf" role="img" aria-label="مخطط السعي: سبعة أشواط تبدأ بالصفا وتنتهي بالمروة">
    ${mnArrow('mnA2')}
    <rect class="mf-green" x="180" y="${top - 12}" width="30" height="${gap * 6 + 24}" rx="6"/>
    <rect class="mf-hill" x="${R}" y="${top - 16}" width="22" height="${gap * 6 + 32}" rx="8"/>
    <rect class="mf-hill" x="${L - 22}" y="${top - 16}" width="22" height="${gap * 6 + 32}" rx="8"/>
    ${lanes}
    <text class="mf-lbl acc" x="${R + 11}" y="24" text-anchor="middle">الصفا</text>
    <text class="mf-lbl" x="${L - 11}" y="24" text-anchor="middle">المروة</text>
    <text class="mf-sub" x="195" y="24" text-anchor="middle">العلمان الأخضران</text>
    <text class="mf-sub" x="160" y="186" text-anchor="middle">البداية من الصفا · النهاية عند المروة · يُسرع الرجل بين العلمين</text>
  </svg>`;
}
function figMawaqit() {
  const c = [160, 104];
  const P = [
    ['ذو الحليفة', 'أهل المدينة', 160, 22, 'middle', 0, -8],
    ['الجحفة (رابغ)', 'الشام ومصر والمغرب', 70, 56, 'middle', 0, -10],
    ['ذات عرق', 'العراق والمشرق', 250, 50, 'middle', 0, -10],
    ['قرن المنازل', 'نجد والطائف', 268, 118, 'middle', 0, 18],
    ['يلملم', 'اليمن', 198, 178, 'start', 10, 4],
  ];
  return `<svg viewBox="0 0 320 200" class="mf" role="img" aria-label="المواقيت الخمسة حول مكة">
    <circle class="mf-ring" cx="${c[0]}" cy="${c[1]}" r="58"/>
    ${P.map(([n, s, x, y, anc, dx, dy]) => `<line class="mf-dash" x1="${c[0]}" y1="${c[1]}" x2="${x}" y2="${y}"/>
      <circle class="mf-dot" cx="${x}" cy="${y}" r="5"/>
      <text class="mf-lbl" x="${x + dx}" y="${y + dy}" text-anchor="${anc}">${n}</text>
      <text class="mf-sub" x="${x + dx}" y="${y + dy + 13}" text-anchor="${anc}">${s}</text>`).join('')}
    ${mnKaaba(c[0], c[1], 12, {})}
    <text class="mf-lbl acc" x="${c[0] - 18}" y="${c[1] + 26}" text-anchor="middle">مكة</text>
    ${mnNorth(18, 8)}
  </svg>`;
}
// أيقونات محظورات الإحرام
const MF_ICONS = {
  scissors: '<circle cx="-7" cy="8" r="4.5"/><circle cx="7" cy="8" r="4.5"/><path d="M-4 4 8-12M4 4-8-12"/>',
  perfume: '<rect x="-8" y="-4" width="16" height="16" rx="4"/><path d="M-3-4v-5h6v5M-1-9v-4h2"/>',
  cap: '<path d="M-12 6q0-16 12-16t12 16z"/><path d="M-14 6h28"/>',
  shirt: '<path d="M-6-12-14-7-11 0-7-2V12H7V-2l4 2 3-7-8-5q-2 4-6 4t-6-4z"/>',
  glove: '<path d="M-8 12V-2l-4-5 2-2 4 4V-11h3v8-10h3v10-9h3v9-6h3V4q0 8-6 8z"/>',
  bird: '<ellipse cx="-2" cy="3" rx="10" ry="6"/><circle cx="8" cy="-5" r="4.5"/><path d="M12-5h4l-3 2M-12 3l-5-4v8zM-4 9v4M2 9v4"/>',
  rings: '<circle cx="-5" cy="2" r="7"/><circle cx="5" cy="2" r="7"/>',
};
function figMahzurat() {
  const items = [['scissors', 'الشعر والأظافر'], ['perfume', 'الطيب'], ['cap', 'تغطية الرأس', 'للرجل'], ['shirt', 'المخيط', 'للرجل'],
    ['glove', 'النقاب والقفازان', 'للمرأة'], ['bird', 'الصيد'], ['rings', 'النكاح والجماع']];
  const pos = (i) => (i < 4 ? [280 - i * 80, 52] : [240 - (i - 4) * 80, 140]);
  return `<svg viewBox="0 0 320 200" class="mf" role="img" aria-label="محظورات الإحرام">
    ${items.map(([ic, name, sub], i) => {
    const [x, y] = pos(i);
    return `<g transform="translate(${x} ${y})"><circle class="mf-tile" r="24"/><g class="mf-ic">${MF_ICONS[ic]}</g>
        <path class="mf-no" d="M-17 17 17-17"/></g>
      <text class="mf-lbl" x="${x}" y="${y + 40}" text-anchor="middle">${name}</text>
      ${sub ? `<text class="mf-sub" x="${x}" y="${y + 53}" text-anchor="middle">${sub}</text>` : ''}`;
  }).join('')}
  </svg>`;
}
function figHalq() {
  return `<svg viewBox="0 0 320 200" class="mf" role="img" aria-label="الحلق أو التقصير">
    <rect class="mf-tile sq" x="170" y="20" width="132" height="140" rx="18"/>
    <rect class="mf-tile sq" x="18" y="20" width="132" height="140" rx="18"/>
    <g class="mf-ic big" transform="translate(236 78)"><path d="M-28-8h34q6 0 6 6v6h-40z"/><path d="M-28 4h40"/><path d="M12-2l18 18"/></g>
    <text class="mf-lbl acc" x="236" y="128" text-anchor="middle">الرجل: الحلق أفضل</text>
    <text class="mf-sub" x="236" y="143" text-anchor="middle">أو التقصير من جميع الشعر</text>
    <g class="mf-ic big" transform="translate(84 72)"><path d="M-14-24q-6 22 4 46M-4-24q-4 22 4 46M6-24q-2 22 4 46"/>
      <path class="mf-cut" d="M-22 14h40"/><path d="M-22 22h40" class="mf-dash"/></g>
    <text class="mf-lbl acc" x="84" y="128" text-anchor="middle">المرأة: قدر أنملة</text>
    <text class="mf-sub" x="84" y="143" text-anchor="middle">من أطراف شعرها، ولا تحلق</text>
    <text class="mf-sub" x="160" y="186" text-anchor="middle">وبه تتم العمرة ويحل كل ما حرُم بالإحرام</text>
  </svg>`;
}
function figTypes() {
  // الزمن من اليمين إلى اليسار: الوصول ← ٨ ذو الحجة ← ١٠ ذو الحجة
  const rows = [
    ['التمتع', [[300, 222, 'عمرة', 'u'], [222, 160, 'حلال', 'g'], [160, 70, 'حج', 'h']], true],
    ['القِران', [[300, 70, 'عمرة وحج بإحرام واحد', 'h']], true],
    ['الإفراد', [[300, 70, 'حج', 'h']], false],
  ];
  return `<svg viewBox="0 0 320 200" class="mf" role="img" aria-label="أنواع النسك الثلاثة">
    ${rows.map(([name, bars, hady], i) => {
    const y = 34 + i * 50;
    return `<text class="mf-lbl" x="314" y="${y - 8}" text-anchor="end">${name}</text>
      ${bars.map(([x1, x2, t, k]) => `<rect class="mf-bar ${k}" x="${x2}" y="${y}" width="${x1 - x2}" height="20" rx="6"/>
        <text class="mf-bar-t ${k}" x="${(x1 + x2) / 2}" y="${y + 14}" text-anchor="middle">${t}</text>`).join('')}
      <text class="mf-sub" x="64" y="${y + 14}" text-anchor="end">${hady ? 'عليه هدي' : 'لا هدي'}</text>`;
  }).join('')}
    <line class="mf-axis" x1="300" y1="182" x2="70" y2="182" marker-end="url(#mnA3)"/>${mnArrow('mnA3')}
    <text class="mf-sub" x="296" y="196" text-anchor="end">الوصول</text>
    <text class="mf-sub" x="160" y="196" text-anchor="middle">٨ ذو الحجة</text>
    <text class="mf-sub" x="72" y="196" text-anchor="start">١٠ ذو الحجة</text>
  </svg>`;
}
// المشاعر من الغرب إلى الشرق: مكة ثم منى ثم مزدلفة ثم عرفة (الشمال لأعلى)
function figMap(at) {
  const P = { makkah: [42, 'مكة', 'المسجد الحرام'], mina: [122, 'منى', '٨ و١١ إلى ١٣'], muzdalifah: [200, 'مزدلفة', 'ليلة ١٠'], arafah: [278, 'عرفة', '٩ ذو الحجة'] };
  const from = { mina: 'makkah', arafah: 'mina', muzdalifah: 'arafah' }[at];
  const y = 104;
  return `<svg viewBox="0 0 320 200" class="mf" role="img" aria-label="المشاعر: مكة ثم منى ثم مزدلفة ثم عرفة">
    ${mnArrow('mnA4')}
    <line class="mf-road" x1="42" y1="${y}" x2="278" y2="${y}"/>
    ${from ? `<path class="mf-go" marker-end="url(#mnA4)" d="M${P[from][0]} ${y - 22} Q${(P[from][0] + P[at][0]) / 2} ${y - 52} ${P[at][0]} ${y - 22}"/>` : ''}
    ${Object.entries(P).map(([k, [x, name, sub]]) => `<circle class="mf-site${k === at ? ' on' : ''}" cx="${x}" cy="${y}" r="${k === at ? 15 : 10}"/>
      <text class="mf-lbl${k === at ? ' acc' : ''}" x="${x}" y="${y + 34}" text-anchor="middle">${name}</text>
      <text class="mf-sub" x="${x}" y="${y + 48}" text-anchor="middle">${sub}</text>`).join('')}
    ${mnKaaba(42, y, 6, {})}
    <text class="mf-sub" x="160" y="186" text-anchor="middle">مخطط تقريبي غير مطابق للمسافات</text>
    ${mnNorth(18, 8)}
  </svg>`;
}
// الجمرات: العقبة في طرف منى من جهة مكة، والصغرى من جهة مسجد الخيف
function figJamarat(mode) {
  const J = [[64, 'جمرة العقبة', 'الكبرى'], [160, 'الجمرة الوسطى', ''], [256, 'الجمرة الصغرى', 'الأولى']];
  const order = { 0: 3, 1: 2, 2: 1 };
  return `<svg viewBox="0 0 320 200" class="mf" role="img" aria-label="${mode === 'aqaba' ? 'يوم النحر: رمي جمرة العقبة وحدها' : 'أيام التشريق: الصغرى ثم الوسطى ثم العقبة'}">
    ${mnArrow('mnA5')}
    <line class="mf-road" x1="20" y1="96" x2="300" y2="96"/>
    ${J.map(([x, name, sub], i) => {
    const on = mode === 'all' || i === 0;
    return `<g class="mf-jamra${on ? ' on' : ''}"><ellipse cx="${x}" cy="96" rx="30" ry="15"/><rect x="${x - 15}" y="92" width="30" height="8" rx="3"/></g>
      ${mode === 'all' ? `<circle class="mf-badge" cx="${x}" cy="58" r="11"/><text class="mf-badge-t" x="${x}" y="62" text-anchor="middle">${AR_NUM(order[i])}</text>` : ''}
      <text class="mf-lbl${on ? ' acc' : ''}" x="${x}" y="134" text-anchor="middle">${name}</text>
      <text class="mf-sub" x="${x}" y="148" text-anchor="middle">${on ? '٧ حصيات' : (sub || '')}</text>
      ${mode === 'all' && i > 0 ? `<text class="mf-sub" x="${x - 48}" y="62" text-anchor="middle">قف وادعُ</text>` : ''}`;
  }).join('')}
    ${mode === 'all' ? '<path class="mf-go" marker-end="url(#mnA5)" d="M240 40 Q160 20 80 40"/>' : ''}
    ${mode === 'aqaba' ? '<text class="mf-lbl acc" x="160" y="44" text-anchor="middle">يوم النحر: جمرة العقبة وحدها</text>' : ''}
    <line class="mf-axis" x1="96" y1="176" x2="24" y2="176" marker-end="url(#mnA6)"/>
    <line class="mf-axis" x1="224" y1="176" x2="296" y2="176" marker-end="url(#mnA6)"/>${mnArrow('mnA6')}
    <text class="mf-sub" x="24" y="192" text-anchor="start">نحو مكة</text>
    <text class="mf-sub" x="296" y="192" text-anchor="end">نحو مسجد الخيف</text>
  </svg>`;
}
function mnFig(kind) {
  const [k, arg] = String(kind).split(':');
  switch (k) {
    case 'tawaf': return figTawaf(false);
    case 'wada': return figTawaf(true);
    case 'maqam': return figMaqam();
    case 'saee': return figSaee();
    case 'mawaqit': return figMawaqit();
    case 'mahzurat': return figMahzurat();
    case 'halq': return figHalq();
    case 'types': return figTypes();
    case 'map': return figMap(arg);
    case 'jamarat': return figJamarat(arg);
    default: return '';
  }
}

/* ---------- الشاشات ---------- */
function mnTop(back, font) {
  return `<div class="topbar">
    <button class="circle-btn" ${back} aria-label="رجوع">›</button>
    ${font ? `<div class="dk-font" role="group" aria-label="حجم الخط">
      <button class="circle-btn sm" data-mn-font="-1" aria-label="تصغير الخط">ـأ</button>
      <button class="circle-btn sm" data-mn-font="1" aria-label="تكبير الخط">أ+</button></div>` : '<span></span><span style="width:44px"></span>'}
  </div>`;
}
const mnEvHTML = e => (e.type === 'ayah'
  ? `<div class="dk-card du-card mn-ayah"><p class="dk-text">﴿${esc(e.text)}﴾</p>
      <div class="dk-foot nf-ref"><span>${esc(e.ref)}</span>
      <button class="link-btn du-copy" data-mn-copy="﴿${esc(e.text)}﴾ [${esc(e.ref)}]">${COPY_ICON}نسخ</button></div></div>`
  : `<div class="dk-card du-card nf-hadith"><p class="dk-text">${esc(e.text)}</p>
      <div class="dk-foot nf-ref"><span>${esc(e.by)} · ${esc(e.ref)}</span>
      <button class="link-btn du-copy" data-mn-copy="${esc(e.text)} — ${esc(e.ref)}">${COPY_ICON}نسخ</button></div></div>`);

function renderManasikList() {
  const p = mnPath(), intro = p.intro[0];
  const rows = p.steps.map((s, i) => {
    const c = s.counter && Math.min(mnCounts()[s.counter.key] || 0, s.counter.n);
    return `<button class="dk-cat nw-row mn-row" data-mn-step="${s.id}" aria-label="${esc(s.title)}">
      <span class="nw-n">${AR_NUM(i + 1)}</span>
      <span class="dk-cat-text"><b>${esc(s.title)}</b><small>${s.day ? `<em>${esc(s.day)}</em> · ` : ''}${esc(s.short)}</small></span>
      ${c ? `<i class="mn-prog">${AR_NUM(c)}/${AR_NUM(s.counter.n)}</i>` : ''}
      <span class="tl-chev" aria-hidden="true">‹</span></button>`;
  }).join('');
  return `${mnTop('data-tool-back', false)}
  <h1 class="large-title">العمرة والحج</h1>
  <p class="subtitle">المناسك خطوة بخطوة، بالرسم والدليل</p>
  <div class="seg two mn-tabs" role="group" aria-label="النسك">
    ${mnData.paths.map(x => `<button data-mn-path="${x.id}" aria-pressed="${x.id === p.id}">${esc(x.name)}</button>`).join('')}
  </div>
  <div class="mn-summary">
    <small>${esc(p.sub)}</small>
    <div class="mn-chain">${p.summary.map((t, i) => `<span>${esc(t)}</span>${i < p.summary.length - 1 ? '<i aria-hidden="true">‹</i>' : ''}`).join('')}</div>
  </div>
  <div class="nf-intro${intro.type === 'ayah' ? ' mn-ayah' : ''}">
    <small>${p.id === 'hajj' ? 'فريضة الحج' : 'فضل العمرة'}</small>
    <p class="dk-text">${intro.type === 'ayah' ? `﴿${esc(intro.text)}﴾` : esc(intro.text)}</p>
    <span class="nf-intro-ref">${intro.type === 'ayah' ? esc(intro.ref) : `${esc(intro.by)} · ${esc(intro.ref)}`}</span>
  </div>
  <div class="dk-list">${rows}</div>
  <p class="footnote">${esc(mnData.source.note)}<br>${esc(mnData.source.from)} — <a href="${mnData.source.link}" target="_blank" rel="noopener">hadith-api</a></p>`;
}

function renderManasikStep(id) {
  const p = mnPath(), list = p.steps, i = list.findIndex(x => x.id === id), s = list[i];
  const prev = list[i - 1], next = list[i + 1];
  const women = s.women ? `<div class="mn-women${mnFemale() ? ' me' : ''}"><small>للمرأة</small><p>${esc(s.women)}</p></div>` : '';
  return `${mnTop('data-mn-back', true)}
  <p class="nw-kicker">${esc(p.name)} · الخطوة ${AR_NUM(i + 1)} من ${AR_NUM(list.length)}</p>
  <h1 class="large-title">${esc(s.title)}</h1>
  <div class="mn-tags"><span class="mn-tag hukm">${esc(s.hukm)}</span>${s.day ? `<span class="mn-tag">${esc(s.day)}</span>` : ''}</div>
  <figure class="mn-fig">${mnFig(s.fig)}</figure>
  <p class="nf-how">${esc(s.body)}</p>
  ${mnFemale() ? women : ''}
  <h2 class="nf-h">${s.id === 'mahzurat' ? 'المحظورات' : s.id === 'types' ? 'الأنواع' : 'كيف تؤديها'}</h2>
  <ol class="mn-how">${s.how.map(t => `<li>${esc(t)}</li>`).join('')}</ol>
  ${s.places ? `<h2 class="nf-h">المواقيت</h2><div class="mn-places">${s.places.map(([n, w]) => `<div><b>${esc(n)}</b><small>${esc(w)}</small></div>`).join('')}</div>` : ''}
  ${mnFemale() ? '' : women}
  ${s.counter ? mnCounterHTML(s.counter) : ''}
  <h2 class="nf-h">الدليل</h2>
  <div class="dk-items" style="--dk-fs:${FONT_SIZES[adhkarFont()]}px">${s.ev.map(mnEvHTML).join('')}</div>
  <div class="nw-nav">
    ${next ? `<button class="nw-step" data-mn-step="${next.id}"><small>التالي</small><b>${esc(next.title)}</b></button>` : '<span></span>'}
    ${prev ? `<button class="nw-step prev" data-mn-step="${prev.id}"><small>السابق</small><b>${esc(prev.title)}</b></button>` : '<span></span>'}
  </div>
  <p class="footnote">${esc(mnData.source.note)}</p>`;
}

function renderManasik() {
  if (!mnData) {
    loadManasik().then(() => { if (mnOpen()) render(); })
      .catch(() => { mnError = true; if (mnOpen()) render(); });
    return `${mnTop('data-tool-back', false)}<h1 class="large-title">العمرة والحج</h1>
      <p class="subtitle">${mnError ? 'تعذّر التحميل الآن. تحقق من الاتصال وحاول مرة أخرى.' : 'جارٍ التحميل…'}</p>`;
  }
  const p = mnPath();
  return mnState.step && p.steps.some(x => x.id === mnState.step) ? renderManasikStep(mnState.step) : renderManasikList();
}

/* ---------- التفاعل ---------- */
document.addEventListener('click', e => {
  if (!mnOpen() || !mnData) return;
  const t = e.target;
  const pa = t.closest('[data-mn-path]');
  if (pa) { mnState.path = pa.dataset.mnPath; render(); return; }
  const st = t.closest('[data-mn-step]');
  if (st) { mnState.step = st.dataset.mnStep; render(); window.scrollTo(0, 0); return; }
  if (t.closest('[data-mn-back]')) { mnState.step = null; render(); window.scrollTo(0, 0); return; }
  const cn = t.closest('[data-mn-count]');
  if (cn) {
    const box = cn.closest('#mnCounter'), key = box.dataset.key;
    const step = mnPath().steps.find(x => x.counter && x.counter.key === key);
    if (!step) return;
    const d = Number(cn.dataset.mnCount), cur = mnCounts()[key] || 0;
    const n = d === 0 ? 0 : Math.max(0, Math.min(step.counter.n, cur + d));
    mnSetCount(key, n);
    if (d === 1 && navigator.vibrate) navigator.vibrate(n >= step.counter.n ? [20, 60, 20] : 12);
    box.outerHTML = mnCounterHTML(step.counter);
    return;
  }
  const f = t.closest('[data-mn-font]');
  if (f) {
    const i = Math.max(0, Math.min(FONT_SIZES.length - 1, adhkarFont() + Number(f.dataset.mnFont)));
    try { localStorage.setItem(FONT_KEY, String(i)); } catch (err) { /* لا شيء */ }
    const box = document.querySelector('.dk-items');
    if (box) box.style.setProperty('--dk-fs', FONT_SIZES[i] + 'px');
    return;
  }
  const c = t.closest('[data-mn-copy]');
  if (c) {
    const done = () => toast('نُسخ النص');
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(c.dataset.mnCopy).then(done).catch(() => toast('تعذّر النسخ'));
    else toast('النسخ غير متاح في هذا المتصفح');
  }
});

Object.assign(TOOLS_BY_ID.manasik, {
  ready: true,
  render: renderManasik,
  onRender: open => { if (!open) { mnError = false; mnState.step = null; } },
});
