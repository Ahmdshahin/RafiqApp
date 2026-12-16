// رفيق — دالة الإشعارات (Supabase Edge Function)
// تُستدعى كل ٥ دقائق (pg_cron)، فتحسب مواقيت كل مشترك في منطقته وترسل ما حان وقته:
//   • دخول وقت الصلاة (prayerTime)
//   • «هل صلّيت؟» بعد الأذان بـ٢٥ دقيقة إن لم تُسجَّل الصلاة (prayerLog) — يحلّ محل إشعار دخول الوقت (نفس الوسم)
//   • «أدرك الفجر قبل الشروق»: قبل الشروق بـ٢٠ دقيقة إن لم يُسجَّل الفجر (fajrEnding، ويتبع prayerLog إن لم يُختر)
//   • «إقامة … بعد ٥ دقائق» (iqama): دقائق الإقامة من types.iqamaMin، لا للجمعة ولا لما سُجّل، ولا يُحسب من الحد اليومي
//   • بداية الثلث الأخير من الليل (lastThird)
//   • محاسبة الليل بعد العشاء بساعتين إن لم تُكتب (reflect)
//   • أذكار الصباح بعد الشروق بـ٢٠ دقيقة، والمساء بعد العصر بـ٣٠ دقيقة، إن لم تُسجَّل وكانت من بنوده (adhkar)
//   • الضحى (بعد وقتها بنصف ساعة) والوتر أو قيام الليل (بعد العشاء بساعة ونصف) لمن يستهدفها ولم يسجّلها (nawafil)
//   • يوم لم يُسجَّل: رسالة واحدة صباح اليوم التالي بين ٨ و١ ظهراً (missed)
//   • الحد الأقصى اليومي (types.cap، الافتراضي ٦) لكل اشتراك — مثل التطبيق
//   • ساعات الهدوء: من الساعة المختارة حتى الفجر (أو من منتصف الليل حتى الفجر) — مثل quietHours في التطبيق
//   • في أيام العذر (تستمر وحدها حتى تُنهى) لا يُرسل شيء من الثلاثة الأولى
//   • يوم الجمعة للرجل غير المسافر: «الجمعة» بدل «الظهر»، و«هل صلّيت الجمعة؟» بعد الصلاة لا أثناء الخطبة
//   • المواسم (seasons): أول رجب وشعبان ورمضان، وليلة الاثنين والخميس والأيام البيض لمن ينوي الصيام
// تقرأ سجل اليوم من day_records لتعرف ما سُجّل (ولا ترسل محتواه، سوى عدد الصلوات المسجّلة).
// النصوص مطابقة لما في web/notify.js (التذكيرات والتطبيق مفتوح) — عدّل الاثنين معاً.
// الأسرار المطلوبة: VAPID_PUBLIC_KEY و VAPID_PRIVATE_KEY و VAPID_SUBJECT (انظر supabase/push-setup.md)
// SUPABASE_URL و SUPABASE_SERVICE_ROLE_KEY يوفّرهما Supabase تلقائياً.
import { createClient } from 'npm:@supabase/supabase-js@2.50.0';
import webpush from 'npm:web-push@3.6.7';
import * as adhan from 'npm:adhan@4.4.3';

const supa = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT') || 'mailto:noreply@example.com',
  Deno.env.get('VAPID_PUBLIC_KEY')!, Deno.env.get('VAPID_PRIVATE_KEY')!);

const LABEL: Record<string, string> = { fajr: 'الفجر', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء' };
const PRAYERS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
const ORDINAL = ['الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة'];
const CALLS = ['حيّ على الصلاة', 'حيّ على الفلاح', 'الصلاة نور'];   // تتبدّل بين الأيام حتى لا تصبح مألوفة
const FALLBACK: Record<string, string> = { Jordan: 'MuslimWorldLeague', Tunisia: 'MuslimWorldLeague', Algeria: 'MuslimWorldLeague', Gulf: 'UmmAlQura' };
const MIN = 60_000, WINDOW = 6 * MIN;   // ما حان في آخر ٦ دقائق (الاستدعاء كل ٥)
// أزرار تسجيل الصلاة من الإشعار (أندرويد والكمبيوتر؛ آيفون يتجاهلها) — قيمها من PRAYER_OPTS في التطبيق
const LOG_ACTIONS = [{ action: 'jamaa', title: 'صلّيتها في جماعة' }, { action: 'alone', title: 'صلّيتها فرادى' }];
const JUMUAH_LOG_ACTIONS = [{ action: 'first', title: 'صلّيتها مع الخطبة' }, { action: 'alone', title: 'صلّيتها ظهراً' }];
const LOG_AFTER_MIN = 25, JUMUAH_LOG_AFTER_MIN = 75;
const DUHA_AFTER_SUNRISE_MIN = 20;   // مثل web/app.js
const FAJR_END_BEFORE_MIN = 20;      // «أدرك الفجر» قبل الشروق — مثل web/notify.js
const DEFAULT_CAP = 6;               // الحد الأقصى اليومي الافتراضي — مثل الإعدادات في التطبيق
// يوم الجمعة يبدأ من JUMUAH_FROM — مطابق لـ Scoring.isJumuah في web/core/scoring.js؛ عدّل الاثنين معاً
const JUMUAH_FROM = '2026-12-11';

const num = (n: number) => n.toLocaleString('ar-EG');
// مدة بالعربية: «٤٠ دقيقة»، «ساعتان و٥ دقائق»، «٣ ساعات و٨ دقائق»
function duration(ms: number) {
  const total = Math.max(1, Math.round(ms / MIN)), h = Math.floor(total / 60), m = total % 60;
  const hours = h === 1 ? 'ساعة' : h === 2 ? 'ساعتان' : h <= 10 ? `${num(h)} ساعات` : `${num(h)} ساعة`;
  const mins = m === 1 ? 'دقيقة' : m === 2 ? 'دقيقتان' : m <= 10 ? `${num(m)} دقائق` : `${num(m)} دقيقة`;
  if (!h) return mins;
  return m ? `${hours} و${mins}` : hours;
}

// تاريخ اليوم وساعته في منطقة المشترك
function localParts(now: Date, tz: string) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });
  const p = Object.fromEntries(f.formatToParts(now).map(x => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
}
const noonUTC = (day: string) => { const [y, m, d] = day.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d, 12)); };
const nextDay = (day: string) => new Date(noonUTC(day).getTime() + 24 * 60 * MIN).toISOString().slice(0, 10);
const shiftDay = (day: string, n: number) => new Date(noonUTC(day).getTime() + n * 24 * 60 * MIN).toISOString().slice(0, 10);

// أيام العذر تستمر وحدها من يوم لآخر حتى تُنهى (excuseOff)، بحد أقصى ١٥ يوماً متصلة —
// مطابق لـ Scoring.excuseInfo في web/core/scoring.js؛ عدّل الاثنين معاً
const EXCUSE_MAX = 15, EXCUSE_SCAN = 30, EXCUSE_CARRY_FROM = '2026-12-10';
function excuseOn(recs: Record<string, any>, day: string) {
  let on = false, n = 0, mark = '';
  for (let i = EXCUSE_SCAN; i >= 0; i--) {
    const dk = shiftDay(day, -i), d = recs[dk] || {};
    if (d.excuseOff) { on = false; n = 0; }
    else if (d.excuse) { n = on ? n + 1 : 1; on = true; mark = dk; }
    else if (on && (mark < EXCUSE_CARRY_FROM || PRAYERS.some(p => d.v && d.v[p]))) { on = false; n = 0; }
    else if (on) { if (n >= EXCUSE_MAX) { on = false; n = 0; } else n++; }
  }
  return on;
}
// الهجري (أم القرى) واليوم من الأسبوع لتاريخ مدني — مثل التطبيق
const HFMT = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { timeZone: 'UTC', day: 'numeric', month: 'numeric', year: 'numeric' });
function hijri(day: string) {
  const p = Object.fromEntries(HFMT.formatToParts(noonUTC(day)).map(x => [x.type, x.value]));
  return { y: parseInt(p.year), m: parseInt(p.month), d: parseInt(p.day) };
}
const weekday = (day: string) => noonUTC(day).getUTCDay();   // 0 الأحد … 4 الخميس، 1 الاثنين

// مواقيت يوم (بتاريخ المنطقة) — مكتبة adhan نفسها التي يستعملها التطبيق بلا إنترنت
function times(sub: any, day: string) {
  const name = FALLBACK[sub.method] || sub.method;
  const params = ((adhan.CalculationMethod as any)[name] || adhan.CalculationMethod.Egyptian)();
  if (sub.asr_school === 'hanafi') params.madhab = adhan.Madhab.Hanafi;
  return new adhan.PrayerTimes(new adhan.Coordinates(sub.lat, sub.lng), noonUTC(day), params);
}

// ساعات الهدوء — مطابقة لـ inQuietHours في web/notify.js؛ عدّل الاثنين معاً.
// quietFrom: ٢١ أو ٢٢ أو ٢٣ (من تلك الساعة حتى الفجر)، أو ٠ (من منتصف الليل حتى الفجر)، أو null (بدون)
export function isQuiet(now: Date, fajr: Date, hour: number, quietFrom: number | null | undefined) {
  if (quietFrom === null || quietFrom === undefined) return false;
  if (now < fajr) return true;           // بعد منتصف الليل وقبل فجر اليوم
  if (quietFrom < 12) return false;      // «منتصف الليل»: حتى الفجر فقط
  return hour >= quietFrom;              // من الساعة المختارة حتى منتصف الليل
}

const IQAMA_BEFORE_MIN = 5;   // مطابق لـ web/notify.js
const IQAMA_DEFAULT: Record<string, number> = { fajr: 25, dhuhr: 12, asr: 12, maghrib: 7, isha: 12 };   // مطابق لـ web/infra/store.js

type Due = { nocap?: boolean; id: string; tag: string; at: Date; title: string; body: string; card: string | null; always?: boolean; excusable?: boolean; actions?: any[]; needTarget?: string; needRec?: (rec: any) => boolean; skipIf?: (rec: any) => Promise<boolean>; build?: (rec: any) => string };

Deno.serve(async () => {
  const now = new Date();
  const { data: subs, error } = await supa.from('push_subscriptions').select('*');
  if (error) return new Response(error.message, { status: 500 });
  let sent = 0;
  for (const sub of subs || []) {
    const types = sub.types || {};
    const { day, hour } = localParts(now, sub.tz);
    const pt = times(sub, day);
    const clock = (d: Date) => new Intl.DateTimeFormat('ar-EG', { timeZone: sub.tz, hour: 'numeric', minute: '2-digit' }).format(d);
    const ya = sub.name ? ` يا ${sub.name}` : '';
    const quiet = isQuiet(now, pt.fajr, hour, sub.quiet_from === null || sub.quiet_from === undefined ? null : Number(sub.quiet_from));
    const call = CALLS[Math.floor(noonUTC(day).getTime() / (24 * 60 * MIN)) % CALLS.length];
    const due: Due[] = [];
    let rec: any = null;
    const record = async () => {
      if (rec === null) {
        const { data } = await supa.from('day_records').select('data').eq('user_id', sub.user_id).eq('day', day).maybeSingle();
        rec = (data && data.data) || {};
      }
      return rec;
    };
    const logged = (r: any, pid: string) => !!(r.v && r.v[pid]);
    // في أيام العذر لا تنبيهات للصلاة ولا للثلث الأخير
    // سجلات آخر ٣١ يوماً (للعذر اليوم وأمس، ولليوم الفائت) — تُقرأ مرة واحدة عند الحاجة
    let recent: Record<string, any> | null = null;
    const recentRecs = async () => {
      if (recent === null) {
        const { data } = await supa.from('day_records').select('day,data').eq('user_id', sub.user_id)
          .gte('day', shiftDay(day, -EXCUSE_SCAN - 1)).lte('day', day);
        recent = Object.fromEntries((data || []).map((r: any) => [r.day, r.data || {}]));
      }
      return recent!;
    };
    const excusedOn = async (d: string) => excuseOn(await recentRecs(), d);
    const isExcused = () => excusedOn(day);

    // الجمعة: نقرأ نوع الحساب والسفر فقط يوم الجمعة وحين يقترب تنبيه صلاة بعد الظهر
    const inWin = (t: number) => now.getTime() >= t && now.getTime() - t <= WINDOW;
    const iqMin = (pid: string) => {
      const v = Number((types.iqamaMin || {})[pid]);
      return Number.isFinite(v) && v >= 0 && v <= 60 ? v : IQAMA_DEFAULT[pid];
    };
    let jumuah = false;
    if (weekday(day) === 5 && day >= JUMUAH_FROM
      && PRAYERS.slice(1).some(p => [0, LOG_AFTER_MIN, JUMUAH_LOG_AFTER_MIN, iqMin(p) - IQAMA_BEFORE_MIN].some(m => inWin(((pt as any)[p] as Date).getTime() + m * MIN)))) {
      const { data: st } = await supa.from('user_settings').select('settings').eq('user_id', sub.user_id).maybeSingle();
      jumuah = !!(st && st.settings && st.settings.gender === 'male') && !(await record()).travel;
    }
    const lab = (p: string) => p === 'dhuhr' && jumuah ? 'الجمعة' : LABEL[p];

    PRAYERS.forEach((pid, i) => {
      const at = (pt as any)[pid] as Date;
      const jm = pid === 'dhuhr' && jumuah;
      const end = pid === 'fajr' ? pt.sunrise : pid === 'isha' ? null : (pt as any)[PRAYERS[i + 1]] as Date;
      if (types.prayerTime) due.push({
        id: `time-${pid}`, tag: `prayer-${pid}`, at, card: pid, always: true, excusable: true,
        title: `${lab(pid)} · ${clock(at)}`,
        body: '',
        // ما سُجّل قبلها اليوم: «الفجر ✓ — هذه الثانية من خمس اليوم.»
        build: r => {
          if (jm) return `${call}${ya}. أنصت للخطبة، وأكثر من الصلاة على النبي ﷺ.`;
          const before = PRAYERS.slice(0, i).filter(p => logged(r, p)).map(p => `${lab(p)} ✓`).join(' ');
          return i === 0 ? `${call}${ya}، أول صلوات يومك.` : `${call}${ya}. ${before ? before + ' — ' : ''}هذه ${ORDINAL[i]} من خمس اليوم.`;
        },
      });
      const logAt = new Date(at.getTime() + (jm ? JUMUAH_LOG_AFTER_MIN : LOG_AFTER_MIN) * MIN);
      if (types.prayerLog && (!end || logAt < end)) {   // لا تذكير بعد خروج الوقت
        due.push({
          id: `log-${pid}`, tag: `prayer-${pid}`, at: logAt, card: pid, actions: jm ? JUMUAH_LOG_ACTIONS : LOG_ACTIONS, excusable: true,
          title: `هل صلّيت ${lab(pid)}؟`,
          body: end ? `باقٍ على ${pid === 'fajr' ? 'الشروق' : lab(PRAYERS[i + 1])} ${duration(end.getTime() - logAt.getTime())}. اضغط لتسجّلها.` : 'سجّلها بضغطة قبل أن تنام.',
          needRec: r => !logged(r, pid),
        });
      }
      // قبل الإقامة بـ٥ دقائق: لا للجمعة، ولا لما سُجّل
      const iq = iqMin(pid);
      if (types.iqama && !jm && iq - IQAMA_BEFORE_MIN >= 2) {
        const iqAt = new Date(at.getTime() + iq * MIN);
        due.push({ id: `iqama-${pid}`, tag: `prayer-${pid}`, at: new Date(iqAt.getTime() - IQAMA_BEFORE_MIN * MIN), card: pid, excusable: true, nocap: true,
          title: `إقامة ${lab(pid)} بعد ٥ دقائق`,
          body: `الإقامة الساعة ${clock(iqAt)}${ya}، أدرك تكبيرة الإحرام.`,
          needRec: r => !logged(r, pid) });
      }
    });

    // قبل خروج وقت الفجر: يحلّ محل «هل صلّيت الفجر؟» (نفس الوسم)، ولا يُرسل إن سُجّل الفجر
    const fajrEndAt = new Date(pt.sunrise.getTime() - FAJR_END_BEFORE_MIN * MIN);
    if ((types.fajrEnding ?? types.prayerLog) && fajrEndAt.getTime() > pt.fajr.getTime() + (LOG_AFTER_MIN + 5) * MIN) {
      due.push({ id: 'fajr-ending', tag: 'prayer-fajr', at: fajrEndAt, card: 'fajr', actions: LOG_ACTIONS, excusable: true,
        title: 'أدرك الفجر قبل الشروق',
        body: `باقٍ ${duration(pt.sunrise.getTime() - fajrEndAt.getTime())} على الشروق${ya}. صلِّ الفجر، ثم سجّلها بضغطة.`,
        needRec: r => !logged(r, 'fajr') });
    }

    // الثلث الأخير من الليل (من المغرب إلى الفجر). يقع غالباً بعد منتصف الليل، فنحسب ليلتين:
    // الليلة الماضية (مغرب أمس ← فجر اليوم) والقادمة (مغرب اليوم ← فجر الغد)، والنافذة تختار ما حان
    if (types.lastThird) {
      const prev = new Date(noonUTC(day).getTime() - 24 * 60 * MIN).toISOString().slice(0, 10);
      for (const [mg, fj, night] of [[times(sub, prev).maghrib, pt.fajr, day], [pt.maghrib, times(sub, nextDay(day)).fajr, nextDay(day)]] as [Date, Date, string][]) {
        const third = new Date(fj.getTime() - (fj.getTime() - mg.getTime()) / 3);
        due.push({ id: `last-third-${night}`, tag: 'last-third', at: third, card: 'qiyam', always: true, excusable: true,
          title: `بدأ الثلث الأخير · ${clock(third)}`,
          body: `«ينزل ربنا كل ليلة إلى السماء الدنيا…» — باقٍ على الفجر ${duration(fj.getTime() - third.getTime())}.` });
      }
    }

    // أذكار الصباح والمساء — نفس نصوص web/notify.js؛ لمن يستهدفها ولم يسجّلها اليوم
    let setts: { targets: Record<string, boolean>; start: string | null } | null = null;
    const userSettings = async () => {
      if (setts === null) {
        const { data: st } = await supa.from('user_settings').select('settings,start_date').eq('user_id', sub.user_id).maybeSingle();
        setts = { targets: (st && st.settings && st.settings.targets) || {}, start: (st && st.start_date) || null };
      }
      return setts!;
    };
    // البند من بنوده المستهدفة ما لم يُلغِه (targets[id] === false) — مثل Scoring.isTargeted
    const targeted = async (id: string) => (await userSettings()).targets[id] !== false;
    if (types.adhkar) {
      due.push({ id: 'adhkar-morning', tag: 'adhkar-morning', at: new Date(pt.sunrise.getTime() + 20 * MIN), card: 'morning',
        title: `صباح الخير${ya}`, body: 'أذكار الصباح في انتظارك، دقائق يسيرة تحفظ يومك بإذن الله.',
        needTarget: 'morning', needRec: r => !(r.v && r.v.morning) });
      due.push({ id: 'adhkar-evening', tag: 'adhkar-evening', at: new Date(pt.asr.getTime() + 30 * MIN), card: 'evening',
        title: 'أذكار المساء', body: `قبل المغرب، خذ دقائق لأذكار المساء${ya}.`,
        needTarget: 'evening', needRec: r => !(r.v && r.v.evening) });
    }

    // الضحى والوتر وقيام الليل — نفس نصوص web/notify.js، ولا تُرسل في أيام العذر
    if (types.nawafil) {
      const duha = new Date(pt.sunrise.getTime() + DUHA_AFTER_SUNRISE_MIN * MIN);
      if (duha.getTime() + 30 * MIN < pt.dhuhr.getTime() - 15 * MIN) due.push({ id: 'duha', tag: 'duha', at: new Date(duha.getTime() + 30 * MIN), card: 'duha', excusable: true,
        title: 'صلاة الضحى', body: 'دخل وقت الضحى، وركعتان تكفيان صدقةً عن مفاصلك كلها.',
        needTarget: 'duha', needRec: r => !(Number(r.v && r.v.duha) >= 2) });
      const nightAt = new Date(pt.isha.getTime() + 90 * MIN);
      // الوتر أولاً؛ وإن صلّاه (أو ليس من بنوده) فقيام الليل
      due.push({ id: 'witr', tag: 'witr', at: nightAt, card: 'witr', excusable: true,
        title: 'الوتر قبل النوم', body: `اختم يومك بركعة وتر${ya}، فإن الله وترٌ يحب الوتر.`,
        needTarget: 'witr', needRec: r => !(Number(r.v && r.v.witr) >= 1) });
      due.push({ id: 'qiyam', tag: 'qiyam', at: nightAt, card: 'qiyam', excusable: true,
        title: 'قيام الليل', body: `ركعتان في جوف الليل${ya}، ولو قليلاً.`,
        needTarget: 'qiyam', needRec: r => !(r.v && r.v.qiyam),
        skipIf: async r => (await targeted('witr')) && !(Number(r.v && r.v.witr) >= 1) });   // يُرسل الوتر بدلاً منه
    }

    // يوم لم يُسجَّل أمس: رسالة واحدة بين ٨ صباحاً و١ ظهراً (وبعد الفجر بساعة على الأقل)
    if (types.missed && hour >= 8 && hour < 13 && now.getTime() >= pt.fajr.getTime() + 60 * MIN) {
      const y = shiftDay(day, -1);
      due.push({ id: `missed-${y}`, tag: `missed-${y}`, at: now, card: null,
        title: `يوم جديد${ya}`, body: 'كل يوم بداية جديدة. وإن كنت صليت أمس ولم تسجّل، فيمكنك تسجيله الآن.',
        skipIf: async () => {
          const st = await userSettings(), recs = await recentRecs(), yd = recs[y] || {};
          if (!st.start || y < st.start) return true;                 // قبل بداية استعماله
          if (yd.travel || Object.keys(yd.v || {}).length) return true;   // سجّل شيئاً، أو كان مسافراً
          return await excusedOn(y);                                   // يوم عذر
        } });
    }

    if (types.reflect) due.push({ id: 'reflect', tag: 'reflect', at: new Date(pt.isha.getTime() + 120 * MIN), card: 'reflect',
      title: 'محاسبة الليل', body: '',
      needRec: r => !(r.r && r.r.g && r.r.i),
      build: r => {
        const n = PRAYERS.filter(p => logged(r, p)).length;
        const lead = n === 5 ? 'صلّيت الخمس اليوم، الحمد لله. ' : n ? `صلّيت ${num(n)} من ٥ اليوم. ` : '';
        return `${lead}دقيقة قبل النوم${ya}: ما أكثر ما تحمد الله عليه؟`;
      } });

    // المواسم
    if (types.seasons) {
      const h = hijri(day);
      const morning = new Date(pt.fajr.getTime() + 45 * MIN);
      const FIRST: Record<number, [string, string]> = {
        7: ['١ رجب — دخل شهر حرام', '﴿فَلَا تَظۡلِمُواْ فِيهِنَّ أَنفُسَكُمۡ﴾ — بطاقة رجب في رفيق.'],
        8: ['١ شعبان', 'شهر تُرفع فيه الأعمال، وكان النبي ﷺ يكثر فيه الصيام. بطاقة شعبان في رفيق.'],
        9: ['رمضان مبارك', 'أول أيام رمضان، تقبّل الله صيامك وقيامك. خطة ختم القرآن جاهزة في رفيق.'],
      };
      if (h.d === 1 && FIRST[h.m]) due.push({ id: `season-${h.m}`, tag: 'season', at: morning, card: null, always: true, title: FIRST[h.m][0], body: FIRST[h.m][1] });

      // ليلة الصيام: بعد العشاء بساعة، لمن ينوي صيام الغد
      const tmr = nextDay(day), th = hijri(tmr), wd = weekday(tmr);
      const noFast = th.m === 9 || (th.m === 10 && th.d === 1) || (th.m === 12 && th.d >= 10 && th.d <= 13);   // رمضان، العيدان، التشريق
      const evening = new Date(pt.isha.getTime() + 60 * MIN);
      const fajrT = `يؤذّن الفجر ${clock(times(sub, tmr).fajr)}، فتسحّر قبله.`;
      if (!noFast && th.d === 13) due.push({ id: 'season-white', tag: 'season', at: evening, card: null,
        title: 'غداً أول الأيام البيض', body: `صيام ١٣ و١٤ و١٥ من الشهر الهجري لمن ينوي. ${fajrT}` });
      else if (!noFast && (wd === 1 || wd === 4)) due.push({ id: 'season-mt', tag: 'season', at: evening, card: null,
        title: `غداً ${wd === 1 ? 'الاثنين' : 'الخميس'}`, body: `لمن ينوي الصيام: ${fajrT}` });
    }

    // الحد الأقصى اليومي: ما أُرسل اليوم لهذا الاشتراك (جدول push_sent) — يُقرأ مرة واحدة عند الحاجة
    const cap = Number(types.cap) > 0 ? Number(types.cap) : DEFAULT_CAP;
    let sentToday: number | null = null;
    const capReached = async () => {
      if (sentToday === null) {
        const { count } = await supa.from('push_sent').select('key', { count: 'exact', head: true }).eq('sub_id', sub.id).like('key', `${day}|%`).not('key', 'like', `${day}|iqama-%`);
        sentToday = count || 0;
      }
      return sentToday >= cap;
    };

    for (const r of due) {
      if (now < r.at || now.getTime() - r.at.getTime() > WINDOW) continue;
      if (quiet && !r.always) continue;
      if (r.excusable && await isExcused()) continue;   // أيام العذر
      if (r.needTarget && !(await targeted(r.needTarget))) continue;   // ليس من بنوده المستهدفة
      if (r.needRec && !r.needRec(await record())) continue;   // ما سُجّل لا يُذكَّر به
      if (r.skipIf && await r.skipIf(await record())) continue;
      if (!r.nocap && await capReached()) continue;   // بلغ الحد اليومي («قبل الإقامة» خارج الحد)
      const body = r.build ? r.build(await record()) : r.body;
      const key = `${day}|${r.id}`;
      const { error: dup } = await supa.from('push_sent').insert({ sub_id: sub.id, key });
      if (dup) continue;   // أُرسل من قبل
      if (!r.nocap) sentToday = (sentToday || 0) + 1;
      try {
        await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          JSON.stringify({ title: r.title, body, tag: r.tag, card: r.card, day, actions: r.actions || [] }), { TTL: 1800, urgency: 'high' });
        sent++;
      } catch (e: any) {
        if (e && (e.statusCode === 404 || e.statusCode === 410)) await supa.from('push_subscriptions').delete().eq('id', sub.id);   // اشتراك انتهى
      }
    }
  }
  await supa.rpc('rafiq_push_cleanup');
  return new Response(JSON.stringify({ subs: (subs || []).length, sent }), { headers: { 'content-type': 'application/json' } });
});
