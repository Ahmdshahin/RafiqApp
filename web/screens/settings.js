'use strict';
// رفيق — شاشة «الإعدادات» والبنود المستهدفة. جزء من app.js (سكربت عادي يشارك المتغيرات العامة؛ يُحمَّل بعده بالترتيب في index.html).

/* ---------- الإعدادات ---------- */
// لوحات الألوان: [المعرّف، الاسم، 60%، 30%، 10%] — الأولى هي الافتراضية
const PALETTES = [
  ['sakina', 'سكينة', '#F6F1E7', '#0F4C5C', '#C9A227'],
  ['rawda', 'روضة', '#F2F4EE', '#1F4D36', '#D49A3A'],
  ['fajr', 'فجر', '#EFF3F7', '#22305A', '#E2845A'],
  ['layl', 'ليل', '#F1F0F6', '#2E2A5C', '#E2B65C'],
  ['sahara', 'صحراء', '#F7F2EC', '#6B4428', '#3C9A80'],
  ['andalus', 'أندلس', '#F5F1EF', '#7E2A35', '#D4A24C'],
  ['ward', 'ورد', '#FAF3F2', '#553350', '#E0849A'],
  ['graphite', 'جرافيت', '#F2F2F7', '#2C2C2E', '#30B66A'],
];
const DEFAULT_PALETTE = PALETTES[0][0];

const sw = (attrs, checked) => `<span class="switch"><input type="checkbox" ${attrs} ${checked ? 'checked' : ''}><i></i></span>`;

/* ---------- البنود المستهدفة: أقسام تُفتح وتُقفل ---------- */
// وصف قصير تحت كل بند يساعد المبتدئ يعرف هو بيختار إيه
const ITEM_DESC = {
  fajr: 'فرض', dhuhr: 'فرض', asr: 'فرض', maghrib: 'فرض', isha: 'فرض',
  fajr_sunnah: 'ركعتان قبل الفرض', dhuhr_pre: 'أربع ركعات قبل الفرض', dhuhr_post: 'ركعتان بعد الفرض',
  maghrib_post: 'ركعتان بعد الفرض', isha_post: 'ركعتان بعد الفرض',
  duha: 'من ركعتين', witr: 'من ركعة', taraweeh: 'من ركعتين', fast_ramadan: 'كل يوم في رمضان',
  wake: 'عند الاستيقاظ من النوم', morning: 'من الفجر حتى الشروق', evening: 'من العصر حتى المغرب',
  sleep: 'قبل النوم', qiyam: 'ولو ركعتين',
  fajr_after: 'بعد السلام من الفرض', dhuhr_after: 'بعد السلام من الفرض', asr_after: 'بعد السلام من الفرض',
  maghrib_after: 'بعد السلام من الفرض', isha_after: 'بعد السلام من الفرض',
  dhikr: 'تأشيرة يومية، والعدد اختياري', istighfar: 'تأشيرة يومية، والعدد اختياري', salawat: 'تأشيرة يومية، والعدد اختياري',
};
const itemDesc = it => (it.id === 'quran' ? `هدفك ${S.settings.quranTarget} صفحة يومياً` : ITEM_DESC[it.id] || '');
const targetsOpen = new Set();   // الأقسام المفتوحة (في الذاكرة فقط)
const isOn = it => S.settings.targets[it.id] !== false;
const CHEVRON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>';

function targetsPanel() {
  const secs = SECTIONS.filter(s => !s.good);
  // الملخص يحسب بنود يومك المعتاد (رمضان يُحسب فقط وهو قائم)
  const inDay = secs.filter(s => !s.ram || isRamadan(todayKey())).flatMap(s => s.items);
  const onCount = inDay.filter(isOn).length;
  const rows = secs.map(sec => {
    const n = sec.items.filter(isOn).length, N = sec.items.length;
    const state = n === N ? 'on' : n === 0 ? '' : 'part';
    const open = targetsOpen.has(sec.id);
    const items = open ? `<div class="tsec-items" id="tsec-${sec.id}">${sec.items.map(it => `
        <label class="check-row${isOn(it) ? '' : ' off'}"><span>${it.name}${itemDesc(it) ? `<small>${itemDesc(it)}</small>` : ''}</span>
          ${sw(`data-target="${it.id}" aria-label="${it.name}"`, isOn(it))}</label>`).join('')}</div>` : '';
    return `<div class="tsec${open ? ' open' : ''}">
      <div class="tsec-head">
        <button class="tsec-title" data-act="tsec-toggle" data-val="${sec.id}" aria-expanded="${open}" aria-controls="tsec-${sec.id}">
          ${CHEVRON}<span>${sec.name}${sec.ram ? '<small>في رمضان فقط</small>' : ''}</span></button>
        <span class="tsec-count${n === N ? ' full' : ''}">${n} / ${N}</span>
        <button class="sec-switch ${state}" role="switch" aria-checked="${state === 'on' ? 'true' : state === 'part' ? 'mixed' : 'false'}"
          data-act="tsec-switch" data-val="${sec.id}" aria-label="تشغيل قسم ${sec.name} كله"></button>
      </div>${items}</div>`;
  }).join('');
  return `<div class="panel"><h3>البنود المستهدفة</h3>
    <div class="targets-sum"><span>يومك فيه <b>${onCount}</b> من ${inDay.length} بنداً</span></div>
    <div class="meter targets-meter"><i style="width:${inDay.length ? Math.round(onCount / inDay.length * 100) : 0}%"></i></div>
    <div class="tsecs">${rows}</div>
    ${typeof habitsSettingsRow === 'function' ? habitsSettingsRow() : ''}
    <p class="note" style="margin-top:10px">اضغط على القسم لفتحه، والمفتاح يشغّل القسم كله أو يقفله. البنود المقفولة تختفي من يومك ولا تدخل في النسبة.</p>
  </div>`;
}

// بطاقة المزامنة: أيقونة وعنوان حسب الحالة + آخر مزامنة + زر — تُحدَّث في مكانها من sync.js
const SYNC_IC = {
  synced: '<path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 8.5a4 4 0 0 1-.5 9.5H7Z"/><path d="m9.5 13 2 2 3.5-3.5"/>',
  syncing: '<path d="M20 12a8 8 0 0 1-14.3 4.9"/><path d="M4 12a8 8 0 0 1 14.3-4.9"/><path d="M18.5 3v4.2h-4.2M5.5 21v-4.2h4.2"/>',
  offline: '<path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 8.5a4 4 0 0 1-.5 9.5H7Z"/><path d="M4 4l16 16"/>',
  error: '<path d="M12 4 2.8 19.5h18.4Z"/><path d="M12 10v4.2M12 17h.01"/>',
  idle: '<path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 8.5a4 4 0 0 1-.5 9.5H7Z"/>',
};
function syncCardHTML() {
  if (authLost) return `<div class="panel sync-card" id="syncCard" data-state="error"><h3>المزامنة</h3>
    <p class="note">انقطع ربط حسابك بالخادم. أنت ما زلت داخل التطبيق وسجلاتك محفوظة على هذا الجهاز، والمزامنة متوقفة حتى تعيد إدخال كلمة المرور.</p>
    <button class="primary" data-act="reauth">إعادة الربط</button></div>`;
  const st = Sync.state.status, n = Object.keys(S.pending || {}).length;
  const hm = t => `${pad(t.getHours())}:${pad(t.getMinutes())}`;
  const waiting = n ? `بانتظار رفع ${n === 1 ? 'يوم واحد' : n === 2 ? 'يومين' : n <= 10 ? `${n} أيام` : `${n} يوماً`}` : '';
  const [title, detail] = {
    syncing: ['جارٍ المزامنة…', 'نرفع سجلاتك ونجلب الجديد من أجهزتك الأخرى'],
    synced: ['متزامن', Sync.state.at ? `آخر مزامنة ${hm(new Date(Sync.state.at))}` : ''],
    offline: ['بلا اتصال', 'ستتم المزامنة تلقائياً عند عودة الإنترنت'],
    error: ['تعذّرت المزامنة', 'ستُعاد المحاولة تلقائياً'],
    setup: ['المزامنة متوقفة مؤقتاً', 'سجلاتك محفوظة على هذا الجهاز. حاول مرة أخرى لاحقاً'],   // الخادم بلا جداول: supabase/schema.sql
  }[st] || ['لم تتم المزامنة بعد', 'سجلاتك محفوظة على هذا الجهاز'];
  const kind = st === 'setup' ? 'error' : SYNC_IC[st] ? st : 'idle';
  return `<div class="panel sync-card" id="syncCard" data-state="${kind}"><h3>المزامنة</h3>
    <div class="sync-row">
      <span class="sync-ic" aria-hidden="true"><svg viewBox="0 0 24 24">${SYNC_IC[kind]}</svg></span>
      <span class="sync-text" role="status"><b>${title}</b><small id="syncStatus">${esc([detail, waiting].filter(Boolean).join(' · '))}</small></span>
      <button class="sync-btn" data-act="sync-now" ${st === 'syncing' ? 'disabled' : ''}>${st === 'syncing' ? 'جارٍ…' : 'مزامنة الآن'}</button>
    </div>
    <p class="sync-note">سجلاتك محفوظة في حسابك ومتزامنة بين أجهزتك.</p>
  </div>`;
}

// المظهر والألوان (في صفحة «حسابي»)
function appearancePanel() {
  const st = S.settings;
  // معاينة مصغّرة لشاشة اليوم بألوان كل لوحة
  const palettes = PALETTES.map(([id, name, p, s, a]) => `
    <button class="pal2" data-act="palette" data-val="${id}" aria-pressed="${st.palette === id}" aria-label="لوحة ${name}${id === DEFAULT_PALETTE ? ' (الافتراضية)' : ''}">
      <span class="pm" style="--mp:${p};--ms:${s};--ma:${a}" aria-hidden="true">
        <i class="pm-hero"><b class="pm-ring"></b><i class="pm-lines"><u></u><u class="s"></u></i></i>
        <i class="pm-row"><u></u><b></b></i>
        <i class="pm-row"><u class="s"></u><b class="on"></b></i>
        <i class="pm-tab"><u></u><u class="on"></u><u></u></i>
        <i class="pm-check">✓</i>
      </span>
      <span class="pal2-name">${name}</span>
      ${id === DEFAULT_PALETTE ? '<span class="pal2-def">الافتراضية</span>' : ''}
    </button>`).join('');

  const THEME_IC = {
    auto: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16Z" fill="currentColor"/>',
    light: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
    dark: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z"/>',
  };
  const THEME_HINT = { auto: 'يتبع إعداد جهازك: فاتح نهاراً وداكن ليلاً.', light: 'ألوان فاتحة طوال الوقت.', dark: 'ألوان داكنة مريحة للعين ليلاً.' };
  const theme = THEME_HINT[st.theme] ? st.theme : 'auto';
  const themes = [['auto', 'تلقائي'], ['light', 'فاتح'], ['dark', 'داكن']].map(([v, l]) =>
    `<button data-act="theme" data-val="${v}" aria-pressed="${theme === v}"><svg viewBox="0 0 24 24" aria-hidden="true">${THEME_IC[v]}</svg>${l}</button>`).join('');
  const palName = (PALETTES.find(p => p[0] === st.palette) || PALETTES[0])[1];

  return `
  <div class="panel"><h3>المظهر والألوان</h3>
    <div class="ap-seg" role="group" aria-label="المظهر">${themes}</div>
    <p class="ap-hint">${THEME_HINT[theme]}</p>
    <div class="ap-sub"><b>لوحة الألوان</b><small>${palName}</small></div>
    <div class="pal2-grid pv-${theme}">${palettes}</div>
  </div>
  `;
}

function renderSettings() {
  const st = S.settings;
  const t = todayKey();

  return `
  <h1 class="page-title">الإعدادات</h1>

  ${prayerSettingsPanel()}

  ${typeof notifySettingsPanel === 'function' ? notifySettingsPanel() : ''}

  ${targetsPanel()}

  <div class="panel"><h3>الأهداف الشخصية</h3>
    <div class="set-group">
      <label class="field-row"><span>الورد القرآني<small>صفحات يومياً</small></span>
        <input type="number" min="1" max="604" inputmode="numeric" data-set="quranTarget" value="${st.quranTarget}"></label>
      <label class="field-row"><span>الصدقة<small>مرات أسبوعياً</small></span>
        <input type="number" min="1" max="50" inputmode="numeric" data-set="charityTarget" value="${st.charityTarget}"></label>
    </div>
  </div>

  <div class="panel"><h3>الأوضاع</h3>
    <div class="set-group">
      <label class="check-row"><span>وضع رمضان تلقائياً<small>بتقويم أم القرى — الشهر الحالي: ${esc(hijriMonthText(t))}</small></span>
        ${sw('data-set="ramadanAuto" aria-label="وضع رمضان تلقائياً"', st.ramadanAuto)}</label>
      <div class="field-row"><span>شكل الأرقام<small>في كل الشاشات والإشعارات. أرقام الآيات كما في المصحف</small></span>
        <div class="seg two clock-seg" role="group" aria-label="شكل الأرقام" data-raw>
          <button data-act="digits" data-val="la" aria-pressed="${st.digits !== 'ar'}">123</button>
          <button data-act="digits" data-val="ar" aria-pressed="${st.digits === 'ar'}">١٢٣</button>
        </div></div>
      <label class="check-row"><span>كل أقسام «اليوم» مفتوحة دائماً<small>بلا طي ما اكتمل وما لم يأتِ وقته</small></span>
        ${sw('data-set="openAll" aria-label="كل أقسام اليوم مفتوحة دائماً"', st.openAll === true)}</label>
      <label class="check-row"><span>إخفاء النسب المئوية<small>تبقى الأشرطة وتختفي الأرقام، لمن يحب ألا تتحول عبادته إلى أرقام</small></span>
        ${sw('data-set="hidePct" aria-label="إخفاء النسب المئوية"', st.hidePct)}</label>
      <label class="check-row"><span>التسجيل التلقائي من الأدوات<small>ما تسبّحه في المسبحة، وما تتمّه من الأذكار، وما تقرؤه في المصحف يُسجَّل في جدول اليوم وحده</small></span>
        ${sw('data-set="autoLog" aria-label="التسجيل التلقائي من الأدوات"', st.autoLog !== false)}</label>
      <label class="check-row"><span>«تقبّل الله» عند التسجيل<small>كلمة خفيفة تظهر على البند ثم تختفي</small></span>
        ${sw('data-set="bless" aria-label="رسالة تقبل الله عند التسجيل"', st.bless !== false)}</label>
      <label class="check-row"><span>اهتزاز خفيف عند التسجيل<small>نبضة قصيرة في الهاتف عند تعليم بند (أندرويد)</small></span>
        ${sw('data-set="haptic" aria-label="اهتزاز خفيف عند التسجيل"', st.haptic === true)}</label>
      ${isFemale() ? `<label class="check-row"><span>استثناء الورد القرآني في أيام العذر<small>يخرج الورد من نسبة اليوم ويختفي من الجدول في أيام العذر</small></span>
        ${sw('data-set="excuseQuran" aria-label="استثناء الورد القرآني في أيام العذر"', st.excuseQuran === true)}</label>` : ''}
    </div>
  </div>

  ${typeof kgSettingsHTML === 'function' ? kgSettingsHTML() : ''}

  ${typeof aboutPanel === 'function' ? aboutPanel() : ''}
  ${typeof devPanel === 'function' ? devPanel() : ''}

  <p class="footnote">رفيق — تطبيق مجاني بلا إعلانات لمحاسبة النفس.<br><a href="privacy.html">سياسة الخصوصية</a> · <a href="terms.html">شروط الاستخدام</a></p>`;
}

// أقسام الإعدادات تُطوى وتُفتح بالضغط على عنوانها. مطويّة افتراضياً، ونتذكّر المفتوح منها على هذا الجهاز
const FOLD_KEY = 'rafiq.settingsOpen';
const foldOpen = () => { try { const a = JSON.parse(localStorage.getItem(FOLD_KEY)); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
function foldPanels(root) {
  const open = foldOpen();
  root.querySelectorAll(':scope > .panel').forEach((p, i) => {
    const h = p.querySelector(':scope > h3');
    if (!h) return;
    const key = h.textContent.trim(), on = open.includes(key), id = 'fold' + i;
    p.classList.add('fold');
    p.classList.toggle('folded', !on);
    h.dataset.fold = key;
    h.setAttribute('role', 'button');
    h.tabIndex = 0;
    h.setAttribute('aria-expanded', on);
    [...p.children].forEach(c => { if (c !== h) c.hidden = !on; });
    h.setAttribute('aria-controls', id); p.id = p.id || id;
  });
}
function toggleFold(h) {
  const p = h.parentElement, on = p.classList.contains('folded');
  p.classList.toggle('folded', !on);
  h.setAttribute('aria-expanded', on);
  [...p.children].forEach(c => { if (c !== h) c.hidden = !on; });
  const key = h.dataset.fold, open = foldOpen().filter(k => k !== key);
  if (on) open.push(key);
  try { localStorage.setItem(FOLD_KEY, JSON.stringify(open)); } catch (e) { /* لا شيء */ }
}
document.addEventListener('click', e => { const h = e.target.closest('[data-fold]'); if (h) toggleFold(h); });
document.addEventListener('keydown', e => {
  const h = e.target.closest && e.target.closest('[data-fold]');
  if (h && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggleFold(h); }
});
