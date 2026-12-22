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
    zakatAfterDhuhr: 60,     // تذكير موعد الزكاة
    suhoorBefore: 45,        // تذكير السحور في رمضان قبل الفجر، لمن اختاره
    stepAfterPrayer: 60,     // تذكير «خطة الأسبوع» لما ليس له تذكير (نصّه في core/step.js)
    habitAfterPrayer: 45,    // تذكير «عاداتي» بعد الصلاة المختارة (نصّه في core/habits.js)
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

  // الطقس: تحذير واحد (الأخطر) يُضاف سطراً في آخر تنبيهات الفجر وأذكار الصباح والظهر — لا تنبيه مستقل،
  // ولا شيء في الأيام العادية. البيانات من Open-Meteo (مجاني لغير التجاري، CC BY 4.0)، والأتربة من خدمة
  // جودة الهواء عندهم (بيانات CAMS). الفشل صامت: التنبيه يصل بلا السطر.
  const WX = {
    hours: 15,                  // ما نحذّر منه: من وقت التنبيه إلى ١٥ ساعة بعده
    rainProb: 60, rainMm: 4,    // مطر غزير: احتمال ٦٠٪+ مع ٤ مم/ساعة+، أو رمز «غزير»
    gustKmh: 50, hotC: 40, coldC: 5,
    dust: 300,                  // ميكروغرام/م³ قرب سطح الأرض
  };
  const WX_ORDER = ['storm', 'rain', 'wind', 'heat', 'cold', 'fog', 'dust'];   // الأخطر أولاً
  const WX_STORM = [95, 96, 97, 99], WX_HEAVY_RAIN = [65, 67, 82], WX_FOG = [45, 48];   // رموز WMO
  // الإحداثيات مقرّبة (~١١ كم): لا نرسل الموقع الدقيق، وتشترك المدينة الواحدة في طلب واحد
  const round1 = x => Math.round(Number(x) * 10) / 10;
  function weatherUrls(lat, lng) {
    const q = `latitude=${round1(lat)}&longitude=${round1(lng)}&timeformat=unixtime&forecast_days=2`;
    return [
      `https://api.open-meteo.com/v1/forecast?${q}&hourly=weather_code,precipitation_probability,precipitation,wind_gusts_10m,temperature_2m`,
      `https://air-quality-api.open-meteo.com/v1/air-quality?${q}&hourly=dust`,
    ];
  }
  // الردّان ← جدول ساعات مختصر يُحفظ: { t (ثوانٍ UTC)، code، prob، mm، gust، temp، dust }
  function weatherParse(fc, aq) {
    const h = (fc && fc.hourly) || {};
    if (!Array.isArray(h.time) || !h.time.length) return null;
    const ah = (aq && aq.hourly) || {}, dust = {};
    (ah.time || []).forEach((t, i) => { dust[t] = (ah.dust || [])[i]; });
    return {
      t: h.time, code: h.weather_code || [], prob: h.precipitation_probability || [], mm: h.precipitation || [],
      gust: h.wind_gusts_10m || [], temp: h.temperature_2m || [], dust: h.time.map(t => (dust[t] == null ? null : dust[t])),
    };
  }
  // fetchFn: fetch المتصفح أو الخادم (يُمرَّر حتى يبقى هذا الملف بلا اتصال بنفسه). الأتربة اختيارية
  async function weatherLoad(lat, lng, fetchFn) {
    const get = u => Promise.resolve().then(() => fetchFn(u)).then(r => (r && r.ok ? r.json() : null)).catch(() => null);
    const [fc, aq] = await Promise.all(weatherUrls(lat, lng).map(get));
    return weatherParse(fc, aq);
  }
  // أخطر ظرف من «from» إلى WX.hours بعده: { kind، at، now (بدأ أو يبدأ خلال ساعة)، value } أو null
  function weatherAlert(w, from) {
    if (!w || !Array.isArray(w.t)) return null;
    const a = from.getTime() / 1000, b = a + WX.hours * 3600, hit = {};
    const mark = (kind, t, value, better) => {
      const h = hit[kind];
      if (!h) hit[kind] = { t, value };
      else if (better && better(value, h.value)) h.value = value;
    };
    w.t.forEach((t, i) => {
      if (t < a || t > b) return;
      const code = w.code[i], temp = w.temp[i];
      if (WX_STORM.includes(code)) mark('storm', t);
      if (WX_HEAVY_RAIN.includes(code) || (w.prob[i] >= WX.rainProb && w.mm[i] >= WX.rainMm)) mark('rain', t);
      if (w.gust[i] >= WX.gustKmh) mark('wind', t);
      if (temp >= WX.hotC) mark('heat', t, temp, (x, y) => x > y);
      if (temp != null && temp <= WX.coldC) mark('cold', t, temp, (x, y) => x < y);
      if (WX_FOG.includes(code)) mark('fog', t);
      if (w.dust[i] >= WX.dust) mark('dust', t);
    });
    const kind = WX_ORDER.find(k => hit[k]);
    if (!kind) return null;
    const t = hit[kind].t * 1000;
    return { kind, at: new Date(t), now: t <= from.getTime() + 3600e3, value: hit[kind].value };
  }

  // الطقس الآن (لكارت «اليوم»): ساعة التوقع الحالية ← { sky، temp } — sky: clear/partly/cloud/fog/drizzle/rain/snow/storm
  function weatherSky(code) {
    if (WX_STORM.includes(code)) return 'storm';
    if (WX_FOG.includes(code)) return 'fog';
    if (code >= 71 && code <= 77 || code === 85 || code === 86) return 'snow';
    if (code >= 61 && code <= 67 || code >= 80 && code <= 82) return 'rain';
    if (code >= 51 && code <= 57) return 'drizzle';
    if (code === 3) return 'cloud';
    if (code === 2) return 'partly';
    return 'clear';
  }
  function weatherNow(w, now) {
    if (!w || !Array.isArray(w.t)) return null;
    const s = now.getTime() / 1000;
    let i = -1;
    w.t.forEach((t, j) => { if (t <= s && s - t < 3600) i = j; });
    if (i < 0 || w.temp[i] == null) return null;
    return { sky: weatherSky(w.code[i]), temp: w.temp[i] };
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
    // رمضان: سطر في تنبيه المغرب لمن يصوم، وتذكير السحور
    iftarLine: 'تقبّل الله صيامك. دعاء الإفطار في شاشة رمضان.',
    suhoorTitle: 'السحور',
    suhoorBody: fajr => `باقٍ ${duration(AT.suhoorBefore * MIN)} على أذان الفجر (${fajr}).`,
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
    zakatTitle: soon => (soon ? 'زكاتك بعد أسبوع' : 'اليوم موعد زكاتك'),
    zakatBody: (soon, ya) => (soon ? `يحول الحول على مالك بعد ٧ أيام${ya}. احسب زكاتك من الآن في رفيق.`
      : `حال الحول على مالك${ya}. إن كان بالغاً النصاب فأخرج زكاته، والحاسبة في رفيق تساعدك.`),
    missedTitle: ya => `يوم جديد${ya}`,
    missedBody: 'كل يوم بداية جديدة. وإن كنت صليت أمس ولم تسجّل، فيمكنك تسجيله الآن.',
    // كلمة كارت «اليوم»: حال السماء، أو التحذير إن وُجد (بالذهبي)
    skyLabel: (sky, day) => ({ clear: day ? 'مشمس' : 'صافٍ', partly: 'غائم جزئياً', cloud: 'غائم', fog: 'شبورة',
      drizzle: 'رذاذ', rain: 'أمطار', snow: 'ثلج', storm: 'عواصف' })[sky] || '',
    alertLabel: kind => ({ storm: 'عواصف رعدية', rain: 'أمطار غزيرة', wind: 'رياح شديدة', heat: 'حر شديد',
      cold: 'برد شديد', fog: 'شبورة كثيفة', dust: 'أتربة' })[kind] || '',
    // سطر التحذير (أو '' بلا تحذير). clock: وقت al.at منسّقاً («١١:٠٠ ص»)، والدقائق الصفرية تُحذف
    weatherLine(al, clock) {
      if (!al) return '';
      const from = `من ${String(clock || '').replace(/[:٫]٠٠/, '')}`, deg = `${num(Math.round(al.value))}°`;
      switch (al.kind) {
        case 'storm': return al.now ? '⛈ عواصف رعدية الآن، خلّي بالك في طريقك.' : `⛈ متوقع عواصف رعدية ${from}، خلّي بالك في طريقك.`;
        case 'rain': return al.now ? '🌧 أمطار غزيرة الآن، خذ احتياطك.' : `🌧 متوقع أمطار غزيرة ${from}، خذ احتياطك.`;
        case 'wind': return al.now ? '💨 رياح شديدة الآن، انتبه وأنت خارج.' : `💨 رياح شديدة متوقعة ${from}، انتبه وأنت خارج.`;
        case 'heat': return `🔥 حر شديد يصل ${deg}، اشرب مياه كتير وتجنّب الشمس وقت الظهر.`;
        case 'cold': return `❄ برد شديد يصل ${deg}، تدفّأ كويس.`;
        case 'fog': return al.now ? '🌫 شبورة كثيفة الآن، انتبه لو هتسوق.' : `🌫 شبورة كثيفة متوقعة ${from}، انتبه لو هتسوق.`;
        case 'dust': return al.now ? '🟤 أتربة في الجو الآن، لو عندك حساسية خلّي بالك.' : `🟤 أتربة متوقعة ${from}، لو عندك حساسية خلّي بالك.`;
        default: return '';
      }
    },
  };
  // التنبيهات التي يُضاف لها سطر الطقس: كل تنبيهات الفجر والظهر (تحلّ محل بعضها بنفس الوسم) وأذكار الصباح
  const weatherCarrier = r => r.tag === 'prayer-fajr' || r.tag === 'prayer-dhuhr' || r.id === 'adhkar-morning';

  return {
    MIN, PRAYERS, LABEL, AT, DEFAULT_CAP, LOG_ACTIONS, JUMUAH_LOG_ACTIONS,
    IQAMA_DEFAULT, IQAMA_MAX, iqamaMin, iqamaReminderAt,
    num, duration, callFor, isQuiet, text,
    WX, round1, weatherUrls, weatherParse, weatherLoad, weatherAlert, weatherCarrier, weatherSky, weatherNow,
  };
})();
if (typeof module !== 'undefined') module.exports = Reminders;
export default Reminders;
