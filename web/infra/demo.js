'use strict';
/*
 * رفيق — وضع التجربة (للمطوّر فقط): افتح التطبيق بـ ?demo=1
 * - التخزين في الذاكرة فقط: لا يُقرأ ولا يُكتب أي شيء من بيانات الجهاز الحقيقية (localStorage/sessionStorage)،
 *   ويُبدأ كل تحميل بحساب تجريبي جديد.
 * - لا اتصال بـ Supabase: لا يُنشأ عميل الدخول (auth.js يقرأ RAFIQ_DEMO)، وأي طلب لـ supabase.co يُرفض.
 * - بلا تسجيل لعامل الخدمة أو إشعارات الخادم.
 * هذا الملف يُحمَّل أولاً قبل أي سكربت آخر. بدون ?demo=1 لا يفعل شيئاً.
 */
const RAFIQ_DEMO = (() => { try { return new URLSearchParams(location.search).has('demo'); } catch (e) { return false; } })();
window.RAFIQ_DEMO = RAFIQ_DEMO;

if (RAFIQ_DEMO) {
  // مخزن في الذاكرة بنفس واجهة Storage
  const memStorage = () => {
    const m = new Map();
    return {
      getItem: k => (m.has(String(k)) ? m.get(String(k)) : null),
      setItem: (k, v) => { m.set(String(k), String(v)); },
      removeItem: k => { m.delete(String(k)); },
      clear: () => m.clear(),
      key: i => [...m.keys()][i] ?? null,
      get length() { return m.size; },
    };
  };
  Object.defineProperty(window, 'localStorage', { value: memStorage(), configurable: true });
  Object.defineProperty(window, 'sessionStorage', { value: memStorage(), configurable: true });

  // لا شبكة لـ Supabase مهما حدث
  const realFetch = window.fetch.bind(window);
  window.fetch = (u, ...a) => (/supabase\.co/.test(String((u && u.url) || u))
    ? Promise.reject(new Error('demo: supabase blocked')) : realFetch(u, ...a));

  // حساب تجريبي: مستخدم وإعدادات وأسبوعان من السجلات
  const pad = n => String(n).padStart(2, '0');
  const keyOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const id = 'demo';
  const days = {};
  const P = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'], Q = ['first', 'jamaa', 'alone', 'jamaa', 'first'];
  for (let i = 14; i >= 1; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const v = {};
    P.forEach((p, j) => { if ((i + j) % 6) v[p] = Q[(i + j) % Q.length]; });
    if (i % 2) v.morning = 1;
    if (i % 3) v.evening = 1;
    v.quran = 1 + (i % 4);
    days[keyOf(d)] = { v, u: 1 };
  }
  const start = new Date(); start.setDate(start.getDate() - 14);
  localStorage.setItem('rafiq.lastUser', id);
  localStorage.setItem('rafiq.introSeen', '1');
  localStorage.setItem('rafiq.u.' + id, JSON.stringify({
    session: { user: { id, email: 'demo@example.invalid', name: 'ضيف تجريبي', firstName: 'ضيف', lastName: 'تجريبي', gender: 'male' }, at: Date.now() },
    settings: { gender: 'male', locationSet: true, location: { lat: 30.0444, lng: 31.2357, label: 'القاهرة', city: 'cairo' } },
    startDate: keyOf(start), days, pending: {},
  }));
  document.documentElement.dataset.demo = '1';
}
