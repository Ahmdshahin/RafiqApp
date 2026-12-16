'use strict';
// رفيق — التشغيل: السمة، أول عرض، وربط الحساب — يُحمَّل آخر أجزاء app.js. جزء من app.js (سكربت عادي يشارك المتغيرات العامة؛ يُحمَّل بعده بالترتيب في index.html).

applyTheme();
render();

// استعادة جلسة Supabase ومتابعة تغيّراتها (دخول عبر رابط بريد، تحديث الرمز، خروج...)
Auth.init((event, user) => {
  if (event === 'PASSWORD_RECOVERY') {
    Object.assign(authState, { step: 'recover', error: '', busy: '' });
    if (user) {
      if (storeKey !== userKey(user.id)) switchToUser(user);
      S.session = { user: { ...user, name: user.name || (S.session && S.session.user.name) || '' }, at: Date.now() };
      save();
    }
    render();
    return;
  }
  if (event === 'SIGNED_IN' && user && (!S.session || S.session.user.id !== user.id)) { signedIn(user); return; }
  if (event === 'USER_UPDATED' && user && S.session && S.session.user.id === user.id) {
    S.session.user = { ...S.session.user, email: user.email, phone: user.phone, name: user.name || S.session.user.name, firstName: user.firstName, lastName: user.lastName, nickname: user.nickname, phoneNumber: user.phoneNumber };
    save(); render(); return;
  }
  // عادت الجلسة (تجديد الرمز أو دخول جديد بنفس الحساب): نستأنف المزامنة
  if ((event === 'TOKEN_REFRESHED' || event === 'SIGNED_IN') && user && S.session && S.session.user.id === user.id && authLost) {
    authLost = false; Object.assign(authState, { reauth: false, step: 'form', error: '', busy: '' }); Sync.start(); render(); return;
  }
  if (event === 'SIGNED_OUT' && S.session) {
    if (manualSignOut) { manualSignOut = false; Sync.stop(); switchToAnon(); applyTheme(); render(); return; }
    markAuthLost();   // خروج لم يطلبه المستخدم (انتهاء الرمز...): يبقى داخل التطبيق وبياناته أمامه
  }
}).then(user => {
  if (user) {
    if (!S.session || S.session.user.id !== user.id) signedIn(user);
    else Sync.start();
  } else if (S.session && authState.step !== 'recover' && !window.RAFIQ_DEMO) {
    // لا جلسة من الخادم: لا نُخرج المستخدم أبداً. بلا إنترنت ننتظر عودته ونعيد الفحص، ومع الإنترنت نطلب إعادة الربط للمزامنة فقط
    if (navigator.onLine) markAuthLost(); else window.addEventListener('online', recheckAuth, { once: true });
  }
  render();
}).catch(() => render());

/* ---------- البقاء داخل التطبيق حتى «تسجيل الخروج» ----------
 * الحالة المحلية (S.session وسجلاتك) لا تُمسح إلا بالخروج اليدوي. إن انقطع ربط الحساب بالخادم
 * يعمل التطبيق كالمعتاد، وتتوقف المزامنة فقط حتى يعيد المستخدم إدخال كلمة المرور. */
async function recheckAuth() {
  const u = await Auth.current();
  if (u && S.session && u.id === S.session.user.id) { authLost = false; Sync.start(); render(); }
  else if (S.session && navigator.onLine) markAuthLost();
}
function markAuthLost() {
  if (!S.session) return;
  authLost = true;
  Sync.stop();
  render();
}
