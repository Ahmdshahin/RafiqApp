// مولَّد من web/core/reminders.js بـ tools/sync-shared.mjs — لا تعدّله هنا؛ عدّل المصدر ثم شغّل الأداة.
'use strict';
/*
 * رفيق — قواعد التذكيرات ونصوصها (مصدر واحد للتطبيق والخادم)
 * - التطبيق يحمّله سكربتاً عادياً (web/notify.js والمواقيت)، ودالة الخادم supabase/functions/push-reminders
 *   تستورد نسخته المولَّدة reminders.js — لا تعدّل النسخة المولَّدة؛ عدّل هنا ثم: node tools/sync-shared.mjs
 *   (اختبار tests/unit/push.test.js يفشل إن اختلفت النسختان).
 * - هنا ما يجب أن يتطابق في الجهتين: المواعيد، والقيم الافتراضية، والوسوم، والأزرار، والنصوص، وساعات الهدوء.
 *   أما «متى يُفحص وما الذي سُجّل» فيبقى في كل جهة: التطبيق يقرأ اليوم من الجهاز، والخادم من قاعدة البيانات.
 * - دوال خالصة: لا DOM ولا تخزين ولا Date.now — الوقت والبيانات تُمرَّر إليها.
 */
const Reminders = (() => {
  const MIN = 60000;
  const PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
  const LABEL = { fajr: 'الفجر', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء' };
  const ORDINAL = ['الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة'];
  const CALLS = ['حيّ على الصلاة', 'حيّ على الفلاح', 'الصلاة نور'];   // تتبدّل بين الأيام حتى لا تصبح مألوفة

  // المواعيد بالدقائق
  const AT = {
    logAfter: 25,            // «هل صلّيت؟» بعد الأذان
    jumuahLogAfter: 75,      // «هل صلّيت الجمعة؟» بعد الصلاة لا أثناء الخطبة
    fajrEndBefore: 20,       // «أدرك الفجر» قبل الشروق
    iqamaBefore: 5,          // «الإقامة بعد ٥ دقائق»
    iqamaMinGap: 2,          // لا تنبيه إقامة إن كانت بعد الأذان بأقل من iqamaBefore + ٢
    duhaAfterSunrise: 20,    // بداية وقت الضحى
    duhaNotifyAfter: 30,     // تذكير الضحى بعد دخول وقته
    duhaBeforeDhuhr: 15,
    morningAfterSunrise: 20,
    eveningAfterAsr: 30,
    nightAfterIsha: 90,      // الوتر أو قيام الليل
    reflectAfterIsha: 120,
  };
  const DEFAULT_CAP = 6;     // الحد الأقصى اليومي الافتراضي
  // أزرار تسجيل الصلاة من الإشعار (أندرويد والكمبيوتر؛ آيفون يتجاهلها) — قيمها من PRAYER_OPTS
  const LOG_ACTIONS = [{ action: 'jamaa', title: 'صلّيتها في جماعة' }, { action: 'alone', title: 'صلّيتها فرادى' }];
  const JUMUAH_LOG_ACTIONS = [{ action: 'first', title: 'صلّيتها مع الخطبة' }, { action: 'alone', title: 'صلّيتها ظهراً' }];

  // الإقامة: دقائق بعد الأذان لكل فريضة (يضبطها المستخدم حسب مسجده)
  const IQAMA_DEFAULT = { fajr: 25, dhuhr: 12, asr: 12, maghrib: 7, isha: 12 };
  const IQAMA_MAX = 60;
  function iqamaMin(map, pid) {
    const v = Number((map || {})[pid]);
    return Number.isFinite(v) && v >= 0 && v <= IQAMA_MAX ? v : IQAMA_DEFAULT[pid];
  }
  // موعد «قبل الإقامة» أو null إن كانت الإقامة قريبة جداً من الأذان
  function iqamaReminderAt(adhan, minutes) {
    if (minutes - AT.iqamaBefore < AT.iqamaMinGap) return null;
    return new Date(adhan.getTime() + (minutes - AT.iqamaBefore) * MIN);
  }

  const num = n => Number(n).toLocaleString('ar-EG');
  // مدة بالعربية: «٤٠ دقيقة»، «ساعتان و٥ دقائق»، «٣ ساعات و٨ دقائق»
  function duration(ms) {
    const total = Math.max(1, Math.round(ms / MIN)), h = Math.floor(total / 60), m = total % 60;
    const hours = h === 1 ? 'ساعة' : h === 2 ? 'ساعتان' : h <= 10 ? `${num(h)} ساعات` : `${num(h)} ساعة`;
    const mins = m === 1 ? 'دقيقة' : m === 2 ? 'دقيقتان' : m <= 10 ? `${num(m)} دقائق` : `${num(m)} دقيقة`;
    if (!h) return mins;
    return m ? `${hours} و${mins}` : hours;
  }
  // نداء اليوم (YYYY-MM-DD) — يتبدّل يومياً
  function callFor(day) {
    const [y, m, d] = day.split('-').map(Number);
    return CALLS[Math.floor(Date.UTC(y, m - 1, d) / 864e5) % CALLS.length];
  }

  // ساعات الهدوء: من الساعة المختارة حتى الفجر.
  // quietFrom: ٢١ أو ٢٢ أو ٢٣، أو ٠ (من منتصف الليل حتى الفجر)، أو null/'' (بدون). hour: ساعة now في منطقة المستخدم
  function isQuiet(now, fajr, hour, quietFrom) {
    if (quietFrom === null || quietFrom === undefined || quietFrom === '') return false;
    if (now < fajr) return true;           // بعد منتصف الليل وقبل فجر اليوم
    const from = Number(quietFrom);
    if (from < 12) return false;           // «منتصف الليل»: حتى الفجر فقط
    return hour >= from;                   // من الساعة المختارة حتى منتصف الليل
  }

  // النصوص. ya: « يا فلان» أو ''. label(pid): اسم الصلاة في اليوم («الجمعة» بدل «الظهر» لمن تلزمه)
  const text = {
    prayerTimeTitle: (label, clock) => `${label} · ${clock}`,
    // done: أسماء ما سُجّل قبلها اليوم
    prayerTimeBody(i, call, ya, done, jumuah) {
      if (i === 0) return `${call}${ya}، أول صلوات يومك.`;
      if (jumuah) return `${call}${ya}. أنصت للخطبة، وأكثر من الصلاة على النبي ﷺ.`;
      const before = done.map(l => `${l} ✓`).join(' ');
      return `${call}${ya}. ${before ? before + ' — ' : ''}هذه ${ORDINAL[i]} من خمس اليوم.`;
    },
    logTitle: label => `هل صلّيت ${label}؟`,
    // until: «الشروق» أو اسم الصلاة التالية، أو null للعشاء
    logBody: (until, leftMs) => (until ? `باقٍ على ${until} ${duration(leftMs)}. اضغط لتسجّلها.` : 'سجّلها بضغطة قبل أن تنام.'),
    fajrEndingTitle: 'أدرك الفجر قبل الشروق',
    fajrEndingBody: (leftMs, ya) => `باقٍ ${duration(leftMs)} على الشروق${ya}. صلِّ الفجر، ثم سجّلها بضغطة.`,
    iqamaTitle: label => `إقامة ${label} بعد ٥ دقائق`,
    iqamaBody: (clock, ya) => `الإقامة الساعة ${clock}${ya}، أدرك تكبيرة الإحرام.`,
    morningTitle: ya => `صباح الخير${ya}`,
    morningBody: 'أذكار الصباح في انتظارك، دقائق يسيرة تحفظ يومك بإذن الله.',
    eveningTitle: 'أذكار المساء',
    eveningBody: ya => `قبل المغرب، خذ دقائق لأذكار المساء${ya}.`,
    duhaTitle: 'صلاة الضحى',
    duhaBody: 'دخل وقت الضحى، وركعتان تكفيان صدقةً عن مفاصلك كلها.',
    witrTitle: 'الوتر قبل النوم',
    witrBody: ya => `اختم يومك بركعة وتر${ya}، فإن الله وترٌ يحب الوتر.`,
    qiyamTitle: 'قيام الليل',
    qiyamBody: ya => `ركعتان في جوف الليل${ya}، ولو قليلاً.`,
    reflectTitle: 'محاسبة الليل',
    // n: عدد الصلوات المسجّلة اليوم
    reflectBody(n, ya) {
      const lead = n === 5 ? 'صلّيت الخمس اليوم، الحمد لله. ' : n ? `صلّيت ${num(n)} من ٥ اليوم. ` : '';
      return `${lead}دقيقة قبل النوم${ya}: ما أكثر ما تحمد الله عليه؟`;
    },
    missedTitle: ya => `يوم جديد${ya}`,
    missedBody: 'كل يوم بداية جديدة. وإن كنت صليت أمس ولم تسجّل، فيمكنك تسجيله الآن.',
  };

  return {
    MIN, PRAYERS, LABEL, AT, DEFAULT_CAP, LOG_ACTIONS, JUMUAH_LOG_ACTIONS,
    IQAMA_DEFAULT, IQAMA_MAX, iqamaMin, iqamaReminderAt,
    num, duration, callFor, isQuiet, text,
  };
})();
if (typeof module !== 'undefined') module.exports = Reminders;
export default Reminders;
