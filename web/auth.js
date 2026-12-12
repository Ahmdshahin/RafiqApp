'use strict';
/*
 * طبقة المصادقة — مربوطة بـ Supabase.
 * المفتاح هنا «Publishable» وهو مخصص للاستخدام داخل التطبيق.
 * لا تضع هنا أبداً كلمة مرور قاعدة البيانات أو أي مفتاح سري (secret / service_role).
 *
 * كل دالة تُرجع وعداً، وعند الفشل ترمي Error برمز مختصر (انظر errorCode) تترجمه الواجهة.
 * المستخدم يُرجع بالشكل: { id, provider, email, phone, name }
 */
const SUPABASE_URL = 'https://itdpksgjslpipjnzflto.supabase.co';
const SUPABASE_KEY = 'sb_publishable_iKRlg3HWxIuHvTeo6_8KZQ_PtAbog7B';

const Auth = (() => {
  // الجلسة تبقى دائماً على الجهاز (localStorage) حتى يضغط المستخدم «تسجيل الخروج» — لا تنتهي بإغلاق التطبيق.
  // جلسة قديمة محفوظة في sessionStorage (من خيار «تذكّرني» السابق) تُنقل إلى localStorage عند أول قراءة.
  const REMEMBER_KEY = 'rafiq.remember';
  const remembered = () => true;
  const authStorage = {
    getItem: k => {
      try {
        const old = sessionStorage.getItem(k);
        if (old !== null) { localStorage.setItem(k, old); sessionStorage.removeItem(k); }
        return localStorage.getItem(k);
      } catch (e) { return null; }
    },
    setItem: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* التخزين غير متاح */ } },
    removeItem: k => { try { localStorage.removeItem(k); sessionStorage.removeItem(k); } catch (e) { /* لا شيء */ } },
  };
  // وضع التجربة (infra/demo.js): لا عميل ولا اتصال بالخادم إطلاقاً
  const sb = !window.RAFIQ_DEMO && window.supabase && window.supabase.createClient
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce', storage: authStorage },
      })
    : null;

  // الطرق المفعّلة في المشروع — تُقرأ من إعدادات Supabase عند البدء
  const enabled = { email: true, phone: false, google: false, azure: false, apple: false };
  // آخر ما عرفناه من طرق الدخول المفعّلة (على هذا الجهاز)، حتى لا تظهر «غير مفعّل بعد» لحظةً قبل رد الخادم
  const PROVIDERS_KEY = 'rafiq.authProviders';
  let known = false;
  try { const c = JSON.parse(localStorage.getItem(PROVIDERS_KEY)); if (c && typeof c === 'object') { for (const k of Object.keys(enabled)) if (k in c) enabled[k] = !!c[k]; known = true; } } catch (e) { /* لا شيء */ }
  const returnUrl = () => location.origin + location.pathname;

  function toUser(u) {
    if (!u) return null;
    const meta = u.user_metadata || {};
    return {
      id: u.id,
      provider: (u.app_metadata && u.app_metadata.provider) || 'email',
      email: u.email || null,
      phone: u.phone ? '+' + String(u.phone).replace(/^\+/, '') : null,
      name: meta.full_name || meta.name || [meta.first_name, meta.last_name].filter(Boolean).join(' '),
      // الاسم الأول واسم العائلة منفصلان؛ وللحسابات القديمة نستخرجهما من الاسم الكامل
      firstName: meta.first_name || String(meta.full_name || meta.name || '').trim().split(/\s+/)[0] || '',
      lastName: meta.last_name || String(meta.full_name || meta.name || '').trim().split(/\s+/).slice(1).join(' '),
      nickname: meta.nickname || '',
      phoneNumber: meta.phone_number || '',   // رقم للتواصل في الملف الشخصي (غير رقم الدخول)
      gender: meta.gender || null,
    };
  }

  function errorCode(error) {
    const msg = String((error && error.message) || '').toLowerCase();
    const code = String((error && error.code) || '').toLowerCase();
    const status = error && error.status;
    if (code === 'invalid_credentials' || msg.includes('invalid login credentials')) return 'invalid_credentials';
    if (code === 'email_not_confirmed' || msg.includes('email not confirmed')) return 'email_not_confirmed';
    if (code === 'user_already_exists' || msg.includes('already registered')) return 'user_exists';
    if (code === 'weak_password' || msg.includes('password should')) return 'weak_password';
    if (code === 'email_address_not_authorized' || msg.includes('not authorized')) return 'email_not_authorized';
    if (code === 'otp_expired' || msg.includes('token has expired') || msg.includes('invalid otp')) return 'invalid_otp';
    if (code.includes('provider_disabled') || msg.includes('provider is not enabled') || msg.includes('unsupported provider')) return 'not_enabled';
    if (status === 429 || code.includes('rate_limit') || msg.includes('rate limit')) return 'rate_limit';
    if (msg.includes('fetch') || msg.includes('network')) return 'network';
    return 'unknown';
  }
  const fail = error => { throw new Error(errorCode(error)); };
  const need = () => { if (!sb) throw new Error('network'); return sb; };

  return {
    demo: false,
    enabled,
    get known() { return known; },   // هل نعرف حالة طرق الدخول (من الخادم أو من آخر مرة)
    remembered,
    setRemember() { try { localStorage.removeItem(REMEMBER_KEY); } catch (e) { /* لا شيء */ } },   // لم يعد خياراً: الدخول يبقى دائماً
    get client() { return sb; },

    // يستعيد الجلسة الحالية ويشترك في تغيّراتها. onChange(event, user)
    async init(onChange) {
      if (!sb) return null;
      // إعدادات طرق الدخول واستعادة الجلسة معاً، لا واحدة بعد الأخرى (أسرع عند الفتح)
      const settings = fetch(SUPABASE_URL + '/auth/v1/settings', { headers: { apikey: SUPABASE_KEY } })
        .then(res => res.json())
        .then(j => {
          const ext = j.external || {};
          for (const k of Object.keys(enabled)) enabled[k] = !!ext[k];
          known = true;
          try { localStorage.setItem(PROVIDERS_KEY, JSON.stringify(enabled)); } catch (e) { /* لا شيء */ }
        })
        .catch(() => { /* نُبقي القيم الافتراضية */ });
      sb.auth.onAuthStateChange((event, session) => {
        setTimeout(() => onChange(event, session ? toUser(session.user) : null), 0);
      });
      const [{ data }] = await Promise.all([sb.auth.getSession(), settings]);
      return data && data.session ? toUser(data.session.user) : null;
    },

    async signInWithProvider(provider) {
      if (!enabled[provider]) throw new Error('not_enabled');
      const options = { redirectTo: returnUrl() };
      if (provider === 'azure') options.scopes = 'email';                        // مايكروسوفت لا يرسل البريد بدونها
      if (provider === 'google') options.queryParams = { prompt: 'select_account' }; // يتيح اختيار الحساب كل مرة
      const { error } = await need().auth.signInWithOAuth({ provider, options });
      if (error) fail(error);
      return null; // المتصفح ينتقل لصفحة المزوّد ثم يعود
    },

    // يُرجع { user, needsConfirm }
    // profile: { name, gender } — يُحفظ في بيانات المستخدم ويصل لأي جهاز يسجّل منه
    async signUpEmail(email, password, profile = {}) {
      const meta = {};
      if (profile.firstName) meta.first_name = profile.firstName;
      if (profile.lastName) meta.last_name = profile.lastName;
      const full = [profile.firstName, profile.lastName].filter(Boolean).join(' ') || profile.name;
      if (full) meta.full_name = full;
      if (profile.gender) meta.gender = profile.gender;
      const { data, error } = await need().auth.signUp({ email, password, options: { emailRedirectTo: returnUrl(), data: meta } });
      if (error) fail(error);
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) throw new Error('user_exists');
      return { user: data.session ? toUser(data.user) : null, needsConfirm: !data.session };
    },

    async resendConfirmation(email) {
      const { error } = await need().auth.resend({ type: 'signup', email, options: { emailRedirectTo: returnUrl() } });
      if (error) fail(error);
    },

    async signInEmail(email, password) {
      const { data, error } = await need().auth.signInWithPassword({ email, password });
      if (error) fail(error);
      return toUser(data.user);
    },

    async resetPassword(email) {
      const { error } = await need().auth.resetPasswordForEmail(email, { redirectTo: returnUrl() });
      if (error) fail(error);
    },

    async updatePassword(password) {
      const { error } = await need().auth.updateUser({ password });
      if (error) fail(error);
    },

    async sendPhoneOtp(phone) {
      if (!enabled.phone) throw new Error('not_enabled');
      const { error } = await need().auth.signInWithOtp({ phone });
      if (error) fail(error);
    },

    async verifyPhoneOtp(phone, token) {
      const { data, error } = await need().auth.verifyOtp({ phone, token, type: 'sms' });
      if (error) fail(error);
      return toUser(data.user);
    },

    // يحفظ الاسم ونوع الحساب في بيانات المستخدم على Supabase
    async saveProfile(profile) {
      if (!sb) return;
      const data = {};
      if (profile.firstName !== undefined) data.first_name = profile.firstName;
      if (profile.lastName !== undefined) data.last_name = profile.lastName;
      if (profile.firstName !== undefined || profile.lastName !== undefined) {
        data.full_name = [profile.firstName, profile.lastName].filter(Boolean).join(' ');
      } else if (profile.name !== undefined) data.full_name = profile.name;
      if (profile.nickname !== undefined) data.nickname = profile.nickname;
      if (profile.phoneNumber !== undefined) data.phone_number = profile.phoneNumber;
      if (profile.gender !== undefined) data.gender = profile.gender;
      const { error } = await sb.auth.updateUser({ data });
      if (error) fail(error);
    },

    async signOut() {
      if (sb) await sb.auth.signOut({ scope: 'local' }).catch(() => {});   // يعمل حتى بلا إنترنت
    },

    // الجلسة الحالية من التخزين (تُستعمل لإعادة الفحص عند عودة الإنترنت)
    async current() {
      if (!sb) return null;
      try { const { data } = await sb.auth.getSession(); return data && data.session ? toUser(data.session.user) : null; } catch (e) { return null; }
    },
  };
})();
