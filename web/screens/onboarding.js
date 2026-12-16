'use strict';
// رفيق — تسجيل الدخول، وشاشات الترحيب، وإكمال الملف (أول تشغيل). جزء من app.js (سكربت عادي يشارك المتغيرات العامة؛ يُحمَّل بعده بالترتيب في index.html).

/* ---------- تسجيل الدخول ---------- */
const PROVIDER_NAMES = { apple: 'Apple', google: 'Google', azure: 'Microsoft', email: 'البريد الإلكتروني', phone: 'رقم الهاتف' };
const COUNTRIES = [
  ['+20', 'مصر'], ['+966', 'السعودية'], ['+971', 'الإمارات'], ['+965', 'الكويت'], ['+974', 'قطر'],
  ['+973', 'البحرين'], ['+968', 'عُمان'], ['+962', 'الأردن'], ['+961', 'لبنان'], ['+964', 'العراق'],
  ['+970', 'فلسطين'], ['+963', 'سوريا'], ['+967', 'اليمن'], ['+249', 'السودان'], ['+218', 'ليبيا'],
  ['+212', 'المغرب'], ['+213', 'الجزائر'], ['+216', 'تونس'], ['+90', 'تركيا'], ['+60', 'ماليزيا'],
  ['+62', 'إندونيسيا'], ['+92', 'باكستان'], ['+44', 'المملكة المتحدة'], ['+49', 'ألمانيا'],
  ['+33', 'فرنسا'], ['+1', 'أمريكا / كندا'],
];
const ICONS = {
  apple: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"/></svg>',
  google: '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>',
  azure: '<svg viewBox="0 0 21 21" aria-hidden="true"><rect x="1" y="1" width="9" height="9" fill="#F25022"/><rect x="11" y="1" width="9" height="9" fill="#7FBA00"/><rect x="1" y="11" width="9" height="9" fill="#00A4EF"/><rect x="11" y="11" width="9" height="9" fill="#FFB900"/></svg>',
};

const authState = { tab: 'email', mode: 'signin', step: 'form', email: '', cc: '+20', phone: '', error: '', busy: '', resendAt: 0, signupGender: '', signupFirst: '', signupLast: '' };

/* ---------- شاشات الترحيب (أول تشغيل فقط) ---------- */
const INTRO_KEY = 'rafiq.introSeen';
const introState = { step: 0, dir: 'next', seen: (() => { try { return localStorage.getItem(INTRO_KEY) === '1'; } catch (e) { return false; } })() };

function finishIntro(mode) {
  introState.seen = true;
  try { localStorage.setItem(INTRO_KEY, '1'); } catch (e) { /* تكفي الجلسة الحالية */ }
  Object.assign(authState, { tab: 'email', mode: mode || 'signin', step: 'form', error: '' });
  render();
  window.scrollTo(0, 0);
}

// رسومات الشرائح: مصغّرات من واجهة التطبيق نفسه بألوان اللوحة الحالية
const INTRO_ART = [
  // ١) جدول اليوم
  `<div class="ia-card">
     <div class="ia-row"><span>صلاة الفجر</span><i class="on"></i></div>
     <div class="ia-row"><span>أذكار الصباح</span><i class="on"></i></div>
     <div class="ia-row"><span>سنة الظهر</span><i class="on"></i></div>
     <div class="ia-row"><span>الورد القرآني</span><i></i></div>
   </div>`,
  // ٢) مؤشرات الأسبوع
  `<div class="ia-hero">
     <svg viewBox="0 0 60 60" class="ia-ring"><circle cx="30" cy="30" r="24" class="t"/><circle cx="30" cy="30" r="24" class="b" stroke-dasharray="150.8" stroke-dashoffset="40"/></svg>
     <div><b>الالتزام 74%</b><span>↑ 12 عن الأسبوع الماضي</span></div>
   </div>
   <div class="ia-bars">${[46, 62, 38, 80, 70, 88, 74].map((h, i) => `<i style="height:${h}%"${i === 6 ? ' class="on"' : ''}></i>`).join('')}</div>`,
  // ٣) الرفيق — الرمز يُرسم: الشخصان، ثم الذراعان ترتفعان وتلتقيان، ثم تنبض اليدان
  `<div class="ia-symbol"><svg viewBox="0 0 120 120" role="img" aria-label="رفيق">
     <g class="fig fig-a"><circle cx="80" cy="52" r="10.5" fill="currentColor"/><path d="M80 71 V110" stroke="currentColor" stroke-width="15" stroke-linecap="round"/></g>
     <g class="fig fig-b"><circle cx="40" cy="60" r="9" fill="#C9A227"/><path d="M40 77 V110" stroke="#C9A227" stroke-width="13" stroke-linecap="round"/></g>
     <path class="arm arm-a" pathLength="1" d="M87.5 76 C99 56 93 31 60 10" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round"/>
     <path class="arm arm-b" pathLength="1" d="M33.5 81 C21 57 27 31 60 10" fill="none" stroke="#C9A227" stroke-width="7" stroke-linecap="round"/>
     <circle class="hands" cx="60" cy="10" r="6.5" fill="#C9A227"/></svg></div>`,
];
const INTRO_SLIDES = [
  ['حاسِب نفسك كل يوم', 'سجّل عباداتك بضغطة واحدة، بثقة كاملة وبلا رقابة — بينك وبين الله.'],
  ['اعرف نفسك كل أسبوع', 'مؤشرات واضحة تريك ما تحسّن وما تراجع، وعلى ماذا تركّز — برفقٍ وبلا لوم.'],
  ['رفيقٌ يأخذ بيدك', 'يراعي أعذارك وسفرك ورمضان، ويحفظ خصوصيتك كاملة: مؤشراتك لك وحدك.'],
];

function renderIntro() {
  const i = introState.step, last = i === INTRO_SLIDES.length - 1;
  const [title, text] = INTRO_SLIDES[i];
  return `
  <section class="intro" aria-roledescription="شاشات الترحيب">
    <div class="intro-top">
      <span class="intro-count">${i + 1} / ${INTRO_SLIDES.length}</span>
      <button class="link-btn" data-act="intro-skip">تخطي</button>
    </div>
    <div class="intro-slide" id="introSlide" data-dir="${introState.dir}" data-step="${i}" aria-live="polite">
      <div class="intro-art">${INTRO_ART[i]}</div>
      <h1 class="large-title">${title}</h1>
      <p class="subtitle">${text}</p>
    </div>
    <div class="intro-dots" role="tablist" aria-label="الشرائح">
      ${INTRO_SLIDES.map((_, k) => `<button class="${k === i ? 'on' : ''}" data-act="intro-go" data-i="${k}" role="tab" aria-selected="${k === i}" aria-label="الشريحة ${k + 1}"></button>`).join('')}
    </div>
    <div class="intro-actions">
      <button class="primary" data-act="${last ? 'intro-start' : 'intro-next'}">${last ? 'ابدأ الآن' : 'التالي'}</button>
      <button class="intro-secondary" data-act="intro-signin">لديك حساب؟ <b>تسجيل الدخول</b></button>
    </div>
  </section>`;
}

// السحب بين الشرائح (في الواجهة العربية: السحب يميناً = التالي)
(() => {
  let x0 = null, y0 = null;
  document.addEventListener('touchstart', e => {
    if (!e.target.closest('.intro')) return;
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY;
  }, { passive: true });
  document.addEventListener('touchend', e => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    x0 = null;
    if (Math.abs(dx) < 45 || Math.abs(dx) < Math.abs(dy)) return;
    const n = INTRO_SLIDES.length, to = Math.max(0, Math.min(n - 1, introState.step + (dx > 0 ? 1 : -1)));
    if (to === introState.step) return;
    introState.dir = to > introState.step ? 'next' : 'prev';
    introState.step = to;
    render();
  }, { passive: true });
})();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function renderAuth() {
  const a = authState;
  const busy = !!a.busy;
  const dis = busy ? 'disabled' : '';
  const err = a.error ? `<div class="form-error" role="alert">${esc(a.error)}</div>` : '';
  const demo = Auth.demo
    ? `<p class="demo-note">نسخة تجريبية: لا يتم التحقق من أي حساب فعلي بعد.${a.tab === 'phone' ? ' أي رمز من 6 أرقام يعمل.' : ''}</p>`
    : '';

  if (a.step === 'confirm') {
    return `
    <section class="auth">
      <div class="welcome-mark" aria-hidden="true">${BRAND_SYMBOL}</div>
      <h1 class="large-title">تحقق من بريدك</h1>
      <p class="subtitle">أرسلنا رابط تأكيد إلى <span dir="ltr">${esc(a.email)}</span>. افتح الرابط من هذا الجهاز وسيُفتح رفيق وأنت مسجّل الدخول.</p>
      <div class="panel">
        ${err}
        <button class="primary" type="button" data-act="confirm-resend" ${dis}>${a.busy === 'resend' ? 'جارٍ الإرسال…' : 'إعادة إرسال الرابط'}</button>
        <div class="auth-links"><button type="button" class="link-btn" data-act="otp-back" ${dis}>العودة لتسجيل الدخول</button></div>
      </div>
      <p class="terms">لم تجد الرسالة؟ راجع مجلد الرسائل غير المرغوب فيها.</p>
    </section>`;
  }

  if (a.step === 'recover') {
    return `
    <section class="auth">
      <div class="welcome-mark" aria-hidden="true">${BRAND_SYMBOL}</div>
      <h1 class="large-title">كلمة مرور جديدة</h1>
      <p class="subtitle">اختر كلمة مرور جديدة لحسابك.</p>
      <form class="panel" data-form="recover" novalidate>
        ${err}
        <label class="field"><span>كلمة المرور الجديدة</span>
          <input class="text-input" id="newPass" type="password" dir="ltr" autocomplete="new-password" placeholder="8 أحرف على الأقل" ${dis}></label>
        <label class="field"><span>تأكيد كلمة المرور</span>
          <input class="text-input" id="newPass2" type="password" dir="ltr" autocomplete="new-password" placeholder="أعد كتابة كلمة المرور" ${dis}></label>
        <button class="primary" type="submit" ${dis}>${a.busy === 'recover' ? 'جارٍ الحفظ…' : 'حفظ كلمة المرور'}</button>
      </form>
    </section>`;
  }

  if (a.step === 'otp') {
    const wait = Math.max(0, Math.ceil((a.resendAt - Date.now()) / 1000));
    return `
    <section class="auth">
      <div class="welcome-mark" aria-hidden="true">${BRAND_SYMBOL}</div>
      <h1 class="large-title">أدخل الرمز</h1>
      <p class="subtitle">أرسلنا رمزاً من 6 أرقام إلى <span dir="ltr">${esc(a.cc + ' ' + a.phone)}</span></p>
      <form class="panel" data-form="otp" novalidate>
        ${err}
        <input class="text-input otp-input" id="otp" type="text" inputmode="numeric" autocomplete="one-time-code"
          maxlength="6" placeholder="••••••" aria-label="رمز التحقق" ${dis}>
        <button class="primary" type="submit" ${dis}>${a.busy === 'otp' ? 'جارٍ التحقق…' : 'تأكيد'}</button>
        <div class="auth-links">
          <button type="button" class="link-btn" data-act="otp-back">تغيير الرقم</button>
          <button type="button" class="link-btn" id="resendBtn" data-act="otp-resend" ${wait || busy ? 'disabled' : ''}>${wait ? `إعادة الإرسال بعد ${wait} ث` : 'إعادة إرسال الرمز'}</button>
        </div>
      </form>
      ${demo}
    </section>`;
  }

  // Apple مستبعد من الاختيارات ما دام غير مفعّل في Supabase (يحتاج عضوية Apple Developer المدفوعة)، ويظهر وحده عند تفعيله
  const providers = [['apple', 'المتابعة باستخدام Apple'], ['google', 'المتابعة باستخدام Google'], ['azure', 'المتابعة باستخدام Microsoft']]
    .filter(([id]) => id !== 'apple' || Auth.enabled.apple)
    .map(([id, label]) => {
      // لا نقول «غير مفعّل بعد» قبل أن نعرف حالته فعلاً (أول فتح، قبل رد الخادم)
      const off = Auth.known && !Auth.enabled[id];
      return `<button class="oauth-btn ${id}${off ? ' soon' : ''}" data-act="auth-provider" data-val="${id}" ${dis}>
        ${ICONS[id]}<span>${a.busy === id ? 'جارٍ الاتصال…' : label}</span>${off ? '<small>غير مفعّل بعد</small>' : ''}</button>`;
    }).join('');

  const AF_IC = {
    mail: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path d="m4.5 7 7.5 6 7.5-6"/></svg>',
    lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="9.5" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg>',
    eye: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/></svg>',
    phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/></svg>',
  };
  const passField = (id, label, auto, ph, extra = '') => `<div class="field af">
      <span class="af-label"><label for="${id}">${label}</label>${extra}</span>
      <span class="af-input">${AF_IC.lock}
        <input class="text-input" id="${id}" type="password" dir="ltr" autocomplete="${auto}" placeholder="${ph}" value="${id === 'authPass' ? esc(authPassDraft) : ''}" ${dis}>
        <button type="button" class="af-eye" data-act="auth-eye" data-val="${id}" aria-label="إظهار كلمة المرور" aria-pressed="false">${AF_IC.eye}</button>
      </span></div>`;
  // الدخول برقم الهاتف موقوف حالياً: البريد فقط (الكود باقٍ لإعادته لاحقاً بإظهار الرابط)
  const PHONE_LOGIN = false;
  if (!PHONE_LOGIN) a.tab = 'email';
  const methodSwitch = !PHONE_LOGIN ? '' : a.tab === 'email'
    ? `<button type="button" class="auth-switch" data-act="auth-tab" data-val="phone" ${dis}>${AF_IC.phone}الدخول برقم الهاتف</button>`
    : `<button type="button" class="auth-switch" data-act="auth-tab" data-val="email" ${dis}>${AF_IC.mail}الدخول بالبريد الإلكتروني</button>`;

  let form;
  if (a.tab === 'email') {
    const signup = a.mode === 'signup';
    form = `
    <form class="panel auth-card" data-form="email" novalidate>
      <div class="auth-modes" role="tablist" aria-label="نوع العملية">
        <button type="button" role="tab" data-act="auth-mode" data-val="signin" aria-selected="${!signup}" aria-pressed="${!signup}" ${dis}>تسجيل الدخول</button>
        <button type="button" role="tab" data-act="auth-mode" data-val="signup" aria-selected="${signup}" aria-pressed="${signup}" ${dis}>حساب جديد</button>
      </div>
      ${err}
      ${signup ? `<label class="field"><span>اسمك</span>
        <input class="text-input" id="authName" type="text" autocomplete="name" maxlength="40" placeholder="مثال: أحمد" value="${esc([a.signupFirst, a.signupLast].filter(Boolean).join(' '))}" ${dis}></label>` : ''}
      <div class="field af">
        <span class="af-label"><label for="authEmail">البريد الإلكتروني</label></span>
        <span class="af-input">${AF_IC.mail}
          <input class="text-input" id="authEmail" type="email" dir="ltr" autocomplete="email" inputmode="email"
            placeholder="اكتب بريدك الإلكتروني" value="${esc(a.email)}" ${dis}></span></div>
      ${passField('authPass', 'كلمة المرور', signup ? 'new-password' : 'current-password', signup ? '8 أحرف على الأقل' : 'اكتب كلمة المرور',
        signup ? '' : `<button type="button" class="link-btn af-forgot" data-act="auth-forgot" ${dis}>نسيت كلمة المرور؟</button>`)}
      <button class="primary auth-submit" type="submit" ${dis}>${a.busy === 'email' ? 'لحظة…' : signup ? 'إنشاء الحساب' : 'تسجيل الدخول'}</button>
      ${methodSwitch}
    </form>`;
  } else {
    form = `
    <form class="panel auth-card" data-form="phone" novalidate>
      <div class="auth-modes single"><button type="button" aria-pressed="true" tabindex="-1">الدخول برقم الهاتف</button></div>
      ${err}
      <label class="field"><span>رقم الهاتف</span>
        <span class="phone-row" dir="ltr">
          <select id="authCc" aria-label="رمز الدولة" ${dis}>
            ${COUNTRIES.map(([c, n]) => `<option value="${c}" ${a.cc === c ? 'selected' : ''}>${c} ${n}</option>`).join('')}
          </select>
          <input class="text-input" id="authPhone" type="tel" inputmode="tel" autocomplete="tel-national"
            placeholder="10 1234 5678" value="${esc(a.phone)}" ${dis}>
        </span></label>
      <button class="primary" type="submit" ${dis || (Auth.enabled.phone ? '' : 'disabled')}>${a.busy === 'phone' ? 'جارٍ الإرسال…' : 'إرسال رمز التحقق'}</button>
      <p class="note" style="margin-top:10px">${Auth.enabled.phone ? 'سنرسل رسالة نصية فيها رمز من 6 أرقام.' : 'الدخول برقم الهاتف غير مفعّل بعد. استخدم البريد الإلكتروني حالياً.'}</p>
      ${methodSwitch}
    </form>`;
  }

  return `
  <section class="auth">
    <div class="welcome-mark" aria-hidden="true">${BRAND_SYMBOL}</div>
    <h1 class="large-title">أهلاً بك في رفيق</h1>
    <p class="subtitle">${authState.reauth && authLost ? 'أعد إدخال كلمة المرور لاستئناف المزامنة. سجلاتك محفوظة على هذا الجهاز.' : 'رفيقك في محاسبة النفس كل يوم. سجّل دخولك أو أنشئ حساباً جديداً.'}</p>
    ${authState.reauth && authLost ? '<p style="text-align:center;margin:-4px 0 12px"><button class="link-btn" type="button" data-act="reauth-cancel">رجوع إلى التطبيق</button></p>' : ''}
    <p class="ayah" lang="ar">﴿${MOTTO_AYAH}﴾<span class="ref">سورة المطففين: ٢٦</span></p>
    ${form}
    <div class="divider"><span>أو</span></div>
    <div class="oauth">${providers}</div>
    <p class="terms">بالمتابعة فإنك توافق على <a href="terms.html">شروط الاستخدام</a> و<a href="privacy.html">سياسة الخصوصية</a>.</p>
    ${demo}
  </section>`;
}

// عدّاد «إعادة الإرسال» في شاشة الرمز
function afterAuthRender() {
  clearInterval(afterAuthRender._t);
  if (authState.step !== 'otp') return;
  afterAuthRender._t = setInterval(() => {
    const btn = document.getElementById('resendBtn');
    if (!btn) { clearInterval(afterAuthRender._t); return; }
    const wait = Math.max(0, Math.ceil((authState.resendAt - Date.now()) / 1000));
    btn.disabled = wait > 0 || !!authState.busy;
    btn.textContent = wait ? `إعادة الإرسال بعد ${wait} ث` : 'إعادة إرسال الرمز';
    if (!wait) clearInterval(afterAuthRender._t);
  }, 1000);
}

// كلمة المرور المكتوبة تبقى في الذاكرة فقط بين رسائل الخطأ (لا تُحفظ)، حتى لا يعيد المستخدم كتابتها
let authPassDraft = '';
function authFail(msg) {
  authState.busy = '';
  authState.error = msg;
  render();
}

function signedIn(user) {
  authPassDraft = '';
  authLost = false;
  authState.reauth = false;
  if (storeKey !== userKey(user.id)) switchToUser(user);
  const prev = S.session && S.session.user && S.session.user.id === user.id ? S.session.user : null;
  S.session = { user: { ...user, name: user.name || (prev && prev.name) || '' }, at: Date.now() };
  if (user.gender && !S.settings.gender) S.settings.gender = user.gender;
  save();
  Object.assign(authState, { step: 'form', error: '', busy: '' });
  view = 'today';
  cur = todayKey();
  render();
  window.scrollTo(0, 0);
  Sync.start();
}

const AUTH_ERRORS = {
  invalid_credentials: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
  email_not_confirmed: 'أكّد بريدك الإلكتروني أولاً من الرابط الذي أرسلناه لك.',
  user_exists: 'هذا البريد مسجّل بالفعل. سجّل الدخول أو استخدم «نسيت كلمة المرور».',
  weak_password: 'كلمة المرور ضعيفة. اختر كلمة أطول تجمع حروفاً وأرقاماً.',
  email_not_authorized: 'لا يمكن الإرسال لهذا البريد حالياً: خدمة البريد الافتراضية في Supabase ترسل لأعضاء المشروع فقط.',
  invalid_otp: 'الرمز غير صحيح أو انتهت صلاحيته. حاول مرة أخرى.',
  not_enabled: 'هذه الطريقة غير مفعّلة بعد. استخدم البريد الإلكتروني حالياً.',
  rate_limit: 'محاولات كثيرة في وقت قصير. انتظر قليلاً ثم حاول مرة أخرى.',
  network: 'تعذّر الاتصال بالخادم. تأكد من الإنترنت وحاول مرة أخرى.',
  unknown: 'تعذّر إتمام العملية. حاول مرة أخرى.',
};

async function runAuth(kind, fn) {
  authState.busy = kind;
  authState.error = '';
  render();
  try {
    await fn();
  } catch (err) {
    authFail(AUTH_ERRORS[err && err.message] || AUTH_ERRORS.unknown);
  }
}

document.addEventListener('submit', e => {
  const form = e.target.closest('[data-form]');
  if (!form) return;
  e.preventDefault();
  const a = authState;
  if (a.busy) return;

  if (form.dataset.form === 'email') {
    const email = $('#authEmail').value.trim();
    const pass = $('#authPass').value;
    authPassDraft = pass;
    a.email = email;
    if (!EMAIL_RE.test(email)) return authFail('اكتب بريداً إلكترونياً صحيحاً.');
    if (a.mode === 'signup') {
      if (pass.length < 8) return authFail('كلمة المرور يجب أن تكون 8 أحرف على الأقل.');
      const parts = ($('#authName').value || '').trim().split(/\s+/).filter(Boolean);
      a.signupFirst = (parts[0] || '').slice(0, 24); a.signupLast = parts.slice(1).join(' ').slice(0, 24);
      if (a.signupFirst.length < 2) { authFail('اكتب اسمك (حرفان على الأقل).'); const n = $('#authName'); if (n) n.focus(); return; }
      if (Auth.setRemember) Auth.setRemember(true);
      return runAuth('email', async () => {
        const res = await Auth.signUpEmail(email, pass, { firstName: a.signupFirst, lastName: a.signupLast });
        if (res.user) return signedIn(res.user);
        Object.assign(a, { step: 'confirm', busy: '' });
        render();
      });
    }
    if (!pass) return authFail('اكتب كلمة المرور.');
    return runAuth('email', async () => signedIn(await Auth.signInEmail(email, pass)));
  }

  if (form.dataset.form === 'phone') {
    a.cc = $('#authCc').value;
    a.phone = $('#authPhone').value.replace(/[^\d]/g, '').replace(/^0+/, '');
    if (a.phone.length < 7 || a.phone.length > 13) return authFail('اكتب رقم هاتف صحيحاً بدون رمز الدولة.');
    return runAuth('phone', async () => {
      await Auth.sendPhoneOtp(a.cc + a.phone);
      Object.assign(a, { step: 'otp', busy: '', resendAt: Date.now() + 30000 });
      render();
      const otp = $('#otp');
      if (otp) otp.focus();
    });
  }

  if (form.dataset.form === 'recover') {
    const pass = $('#newPass').value;
    if (pass.length < 8) return authFail('كلمة المرور يجب أن تكون 8 أحرف على الأقل.');
    if (pass !== $('#newPass2').value) return authFail('كلمتا المرور غير متطابقتين.');
    return runAuth('recover', async () => {
      await Auth.updatePassword(pass);
      Object.assign(a, { step: 'form', busy: '', error: '' });
      render();
      toast('تم تغيير كلمة المرور');
    });
  }

  if (form.dataset.form === 'otp') {
    const token = $('#otp').value.replace(/\D/g, '');
    if (token.length !== 6) return authFail('الرمز مكوّن من 6 أرقام.');
    return runAuth('otp', async () => signedIn(await Auth.verifyPhoneOtp(a.cc + a.phone, token)));
  }
});

/* ---------- إكمال الملف (أول تشغيل) ---------- */
function renderWelcome() {
  return `
  <section class="welcome">
    <div class="welcome-mark" aria-hidden="true">${BRAND_SYMBOL}</div>
    <h1 class="large-title">أكمل ملفك</h1>
    <p class="subtitle">خطوة واحدة ونبدأ.</p>
    <div class="panel">
      <h3>الاسم</h3>
      ${nameFields('welcome', nameParts(S.session.user).first, nameParts(S.session.user).last)}
    </div>
    <div class="panel">
      <h3>نوع الحساب</h3>
      <p class="note">لنُظهر لك البنود والخيارات المناسبة. يمكنك تغييره لاحقاً من الإعدادات، ولا يراه أحد.</p>
      <div class="welcome-choices">
        <button class="choice" data-act="gender" data-val="male">ذكر</button>
        <button class="choice" data-act="gender" data-val="female">أنثى</button>
      </div>
    </div>
  </section>`;
}
