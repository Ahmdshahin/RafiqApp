// مولَّد من web/core/khatma.js بـ tools/sync-shared.mjs — لا تعدّله هنا؛ عدّل المصدر ثم شغّل الأداة.
'use strict';
/*
 * رفيق — منطق الختمة الجماعية (مصدر واحد للتطبيق والخادم)
 * - التقسيم (٣٠ جزءاً أو ٦٠ حزباً)، وحال كل جزء، والمواعيد، والرابط، واسم المستخدم، ونصوص الإشعارات ورسائل الخطأ.
 * - الحكم الأخير (من حجز، والحدود) في القاعدة: supabase/khatma.sql
 * - دالة الإشعارات supabase/functions/push-reminders تستورد نسخته المولَّدة: عدّل هنا ثم node tools/sync-shared.mjs
 * - دوال خالصة: لا DOM ولا تخزين ولا شبكة.
 */
const Khatma = (() => {
  const MAX_ACTIVE = 10, DAY = 86400000;
  const SPLITS = [30, 60], RETURN_DAYS = [3, 5, 7, null], SIZES = [10, 30, 60];
  const num = n => String(n).replace(/\d/g, x => '٠١٢٣٤٥٦٧٨٩'[x]);

  /* ---------- الأسماء والعدد ---------- */
  const partName = (split, n) => `${split === 60 ? 'الحزب' : 'الجزء'} ${num(n)}`;
  // «جزؤك ١٩» · «جزآك ٤ و٥» · «أجزاؤك ٤ و٥ و٦»
  function mineText(split, parts) {
    if (!parts.length) return split === 60 ? 'لم تأخذ حزباً بعد' : 'لم تأخذ جزءاً بعد';
    const w = split === 60 ? ['حزبك', 'حزباك', 'أحزابك'] : ['جزؤك', 'جزآك', 'أجزاؤك'];
    return `${w[Math.min(parts.length, 3) - 1]} ${parts.map(num).join(' و')}`;
  }
  const count = (n, one, two, few, many) => (n === 1 ? one : n === 2 ? two : `${num(n)} ${n >= 3 && n <= 10 ? few : many}`);
  const partsCount = (split, n) => (split === 60 ? count(n, 'حزب واحد', 'حزبان', 'أحزاب', 'حزباً') : count(n, 'جزء واحد', 'جزآن', 'أجزاء', 'جزءاً'));
  const people = n => count(n, 'مشارك واحد', 'مشاركان', 'مشاركين', 'مشاركاً');
  const progress = k => `${num(k.done)} من ${num(k.split)}`;

  /* ---------- الحال والمواعيد ---------- */
  // حال كل جزء بالترتيب: done | mine | taken | free
  function cells(k) {
    const out = Array.from({ length: k.split }, (_, i) => ({ n: i + 1, st: 'free' }));
    for (const p of k.parts) Object.assign(out[p.n - 1], p, { st: p.done ? 'done' : p.me ? 'mine' : 'taken' });
    return out;
  }
  // أيام كاملة بين يومين 'YYYY-MM-DD'
  const daysBetween = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / DAY);
  function dueText(due, today) {
    if (!due) return '';
    const d = daysBetween(today, due);
    return d < 0 ? 'مضى موعد الختام' : d === 0 ? 'الختام اليوم' : `بقي ${count(d, 'يوم واحد', 'يومان', 'أيام', 'يوماً')}`;
  }
  // كم يوماً بقي للجزء المحجوز قبل أن يعود متاحاً (null: لا يعود)
  const daysLeft = (takenAt, returnDays, now) => (returnDays ? Math.max(0, Math.ceil((Date.parse(takenAt) + returnDays * DAY - now) / DAY)) : null);
  const returnText = d => (d ? `يعود متاحاً بعد ${count(d, 'يوم', 'يومين', 'أيام', 'يوماً')} إن لم يُقرأ` : 'يبقى محجوزاً حتى يُقرأ');

  /* ---------- الرابط واسم المستخدم ---------- */
  const TOKEN = /^[A-Za-z0-9]{10,32}$/;
  const link = (base, token) => `${base}?k=${token}`;
  // من الرابط كاملاً أو الرمز وحده، أو '' إن لم يكن دعوة
  function tokenOf(text) {
    const t = String(text || '').trim(), m = /[?&]k=([A-Za-z0-9]+)/.exec(t), v = m ? m[1] : t;
    return TOKEN.test(v) ? v : '';
  }
  // اسم المستخدم بلا @ وبحروف صغيرة. الشرط نفسه في القاعدة (khatma_username)
  const cleanName = u => String(u || '').trim().replace(/^@+/, '').toLowerCase();
  const validName = u => /^[a-z][a-z0-9._-]{2,19}$/.test(u);

  /* ---------- رسائل الخطأ (رموز القاعدة) ---------- */
  const ERRORS = {
    signin: 'سجّل الدخول أولاً.',
    gone: 'هذه الختمة لم تعد موجودة.',
    link: 'رابط الدعوة لم يعد صالحاً. اطلب رابطاً جديداً من صاحب الختمة.',
    finished: 'تمّت هذه الختمة.',
    limit: `أنت في ${num(MAX_ACTIVE)} ختمات نشطة، وهو الحد الأقصى. أتمّ ختمة أو اخرج منها لتنضم لغيرها.`,
    full: 'اكتمل عدد المشاركين في هذه الختمة.',
    banned: 'لا يمكنك الانضمام إلى هذه الختمة.',
    taken: 'سبقك أحد إلى هذا الجزء. اختر غيره.',
    not_yours: 'هذا الجزء ليس محجوزاً باسمك الآن.',
    name: 'اكتب اسماً للختمة، من حرفين إلى ٤٠ حرفاً.',
    username: 'اسم المستخدم من ٣ إلى ٢٠ بالإنجليزية بلا مسافات: يبدأ بحرف، ويُسمح بالأرقام و _ و . و -',
    username_taken: 'اسم المستخدم هذا مأخوذ. جرّب غيره.',
    username_wait: 'غيّرت اسم المستخدم من قبل. يمكنك تغييره مرة كل ٦٠ يوماً.',
    user: 'لم نجد هذا المستخدم، أو أنه لا يستقبل الدعوات.',
    member: 'هذا الشخص في الختمة بالفعل.',
    declined: 'لم يقبل الدعوة. يمكنك إرسال الرابط له مباشرة.',
    invites: 'أرسلت دعوات كثيرة اليوم. جرّب غداً، أو شارك الرابط.',
    offline: 'لا يوجد اتصال. الحجز والدعوات تحتاج إنترنت.',
    setup: 'الختمة الجماعية لم تُفعَّل على الخادم بعد.',
    unknown: 'تعذّر ذلك الآن. حاول مرة أخرى.',
  };
  function errorCode(err) {
    const m = String((err && err.message) || ''), code = String((err && err.code) || '');
    if (Object.hasOwn(ERRORS, m)) return m;
    if (code === 'PGRST202' || code === '42883') return 'setup';
    if (code === '42501' || code === 'PGRST301' || /jwt/i.test(m)) return 'signin';
    if (/fetch|network|load failed/i.test(m)) return 'offline';
    return 'unknown';
  }

  /* ---------- الإشعارات ---------- */
  // d من القاعدة: { khatma, split, who?, n?, done? }
  const NOTICE = {
    invite: d => [`${d.who} يدعوك لختمة جماعية`, `«${d.khatma}» — افتح الدعوة لتقبلها أو ترفضها.`],
    late: d => [`${partName(d.split, d.n)} في «${d.khatma}» ينتظرك`, 'بقي يوم قبل أن يعود متاحاً لغيرك.'],
    done: d => [`${d.who} أتمّ ${partName(d.split, d.n)}`, `${d.khatma}: ${num(d.done)} من ${num(d.split)}.`],
    end: d => ['تمّت الختمة', `«${d.khatma}» — تقبّل الله منكم.`],
  };
  function notice(x) {
    const [title, body] = NOTICE[x.kind](x.data);
    return { title, body, tag: `khatma-${x.kind}-${x.khatma_id}`, card: `khatma:${x.khatma_id}` };
  }

  return { MAX_ACTIVE, SPLITS, RETURN_DAYS, SIZES, ERRORS, num, count, partName, mineText, partsCount, people, progress,
    cells, daysBetween, dueText, daysLeft, returnText, link, tokenOf, cleanName, validName, errorCode, notice };
})();
if (typeof module !== 'undefined') module.exports = Khatma;
export default Khatma;
