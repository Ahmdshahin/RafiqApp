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
//   • تحذير الطقس (types.weather === true): سطر في آخر تنبيهات الفجر والصباح والظهر لو متوقع ظرف صعب
//     (Open-Meteo، طلب واحد لكل مدينة في اليوم لكل نسخة دافئة من الدالة؛ الفشل صامت)
//   • رمضان (types.ramadan): السحور لمن اختاره قبل الفجر بـ٤٥ دقيقة، وسطر الإفطار في تنبيه المغرب؛ وضبط أول الشهر فيه (hilal)
//   • موعد الزكاة (types.zakatDue): قبله بأسبوع وفي يومه
//   • المواسم (seasons): أول رجب وشعبان ورمضان، وليلة الاثنين والخميس والأيام البيض لمن ينوي الصيام
// تقرأ سجل اليوم من day_records لتعرف ما سُجّل (ولا ترسل محتواه، سوى عدد الصلوات المسجّلة).
// المواعيد والنصوص وساعات الهدوء من reminders.js — مولَّد من web/core/reminders.js (مشترك مع التطبيق):
//   • الختمة الجماعية: دعوة، وجزء متأخر، وإتمام جزء (لمن اختاره)، والختام — من khatma_notices_due (supabase/khatma.sql)،
//     ونصوصها من khatma.js. خارج الحد اليومي، وتنتظر انتهاء ساعات الهدوء.
// khatma.js و reminders.js مولَّدان: عدّل المصدر ثم node tools/sync-shared.mjs، وانسخ الملفات الثلاثة عند النشر.
// الأسرار المطلوبة: VAPID_PUBLIC_KEY و VAPID_PRIVATE_KEY و VAPID_SUBJECT (انظر supabase/push-setup.md)
// SUPABASE_URL و SUPABASE_SECRET_KEYS يوفّرهما Supabase تلقائياً. و Verify JWT مغلق: الدالة تتحقق بنفسها من سرّ الجدولة
// (ترويسة x-rafiq-cron، من supabase/push-cron.sql)، فلا يستدعيها غير المهمة.
import { createClient } from 'npm:@supabase/supabase-js@2.50.0';
import webpush from 'npm:web-push@3.6.7';
import * as adhan from 'npm:adhan@4.4.3';
import Reminders from './reminders.js';
import Khatma from './khatma.js';
import Habits from './habits.js';
import Step from './step.js';
import Hilal from './hilal.js';
import Digits from './digits.js';

// المفتاح السري الجديد، أو service_role القديم إن لم يوجد (القديم يتوقف بنهاية ٢٠٢٦)
const key = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const supa = createClient(Deno.env.get('SUPABASE_URL')!, key);
webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT') || 'mailto:noreply@example.com',
  Deno.env.get('VAPID_PUBLIC_KEY')!, Deno.env.get('VAPID_PRIVATE_KEY')!);

const { AT, LOG_ACTIONS, JUMUAH_LOG_ACTIONS, text: T, duration } = Reminders;
const LABEL = Reminders.LABEL as Record<string, string>;
const PRAYERS = Reminders.PRAYERS as readonly string[];
const FALLBACK: Record<string, string> = { Jordan: 'MuslimWorldLeague', Tunisia: 'MuslimWorldLeague', Algeria: 'MuslimWorldLeague', Gulf: 'UmmAlQura' };
const MIN = Reminders.MIN, WINDOW = 6 * MIN;   // ما حان في آخر ٦ دقائق (الاستدعاء كل ٥)
// يوم الجمعة يبدأ من JUMUAH_FROM — مطابق لـ Scoring.isJumuah في web/core/scoring.js؛ عدّل الاثنين معاً
const JUMUAH_FROM = '2026-12-11';

// تاريخ اليوم وساعته في منطقة المشترك
// منطقة زمنية صالحة أو '' (قيمة قديمة أو تالفة لا تُسقط الدالة)
function validTz(tz: unknown): string {
  if (typeof tz !== 'string' || !tz) return '';
  try { new Intl.DateTimeFormat('en', { timeZone: tz }); return tz; } catch { return ''; }
}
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
function hijriBase(day: string) {
  const p = Object.fromEntries(HFMT.formatToParts(noonUTC(day)).map(x => [x.type, x.value]));
  return { y: parseInt(p.year), m: parseInt(p.month), d: parseInt(p.day) };
}
const hijri = (day: string, sub: any) => Hilal.adjust(hijriBase, day, sub.types && sub.types.ramadan && sub.types.ramadan.hilal);   // مع ضبط المستخدم
const weekday = (day: string) => noonUTC(day).getUTCDay();   // 0 الأحد … 4 الخميس، 1 الاثنين

// مواقيت يوم (بتاريخ المنطقة) — مكتبة adhan نفسها التي يستعملها التطبيق بلا إنترنت
function times(sub: any, day: string) {
  const name = FALLBACK[sub.method] || sub.method;
  const params = ((adhan.CalculationMethod as any)[name] || adhan.CalculationMethod.Egyptian)();
  if (sub.asr_school === 'hanafi') params.madhab = adhan.Madhab.Hanafi;
  return new adhan.PrayerTimes(new adhan.Coordinates(sub.lat, sub.lng), noonUTC(day), params);
}

// الطقس: مرة لكل مدينة (إحداثيات مقرّبة) في اليوم، ويُشارَك بين المشتركين. مهلة قصيرة لأن الإرسال متسلسل
const WX_MEMO = new Map<string, Promise<any>>();
const wxFetch = (u: string) => fetch(u, { signal: AbortSignal.timeout(3000) });
function weatherFor(sub: any, day: string) {
  const key = `${day}|${Reminders.round1(sub.lat)},${Reminders.round1(sub.lng)}`;
  if (!WX_MEMO.has(key)) {
    if (WX_MEMO.size > 500) WX_MEMO.clear();
    WX_MEMO.set(key, Reminders.weatherLoad(sub.lat, sub.lng, wxFetch).catch(() => null));
  }
  return WX_MEMO.get(key)!;
}

type Due = { nocap?: boolean; id: string; tag: string; at: Date; title: string; body: string; card: string | null; always?: boolean; excusable?: boolean; actions?: any[]; needTarget?: string; needRec?: (rec: any) => boolean; skipIf?: (rec: any) => Promise<boolean>; build?: (rec: any) => string };

Deno.serve(async req => {
  const secret = req.headers.get('x-rafiq-cron');
  if (!secret) return new Response('unauthorized', { status: 401 });
  const { data: ok, error } = await supa.rpc('rafiq_cron_ok', { p_secret: secret });
  if (error) console.error('rafiq_cron_ok:', error.message);   // شغّل supabase/push-cron.sql أولاً
  return ok === true ? await run(new Date()) : new Response('unauthorized', { status: 401 });
});

async function run(now: Date) {
  const { data: subs, error } = await supa.from('push_subscriptions').select('*');
  if (error) return new Response(error.message, { status: 500 });
  let sent = 0;
  const { data: notices } = await supa.rpc('khatma_notices_due');   // لا شيء إن لم يُشغَّل khatma.sql
  for (const sub of subs || []) {
    const types = sub.types || {};
    const { day, hour } = localParts(now, sub.tz);
    const pt = times(sub, day);
    // الوقت في نص التنبيه بساعة المدينة المختارة (types.placeTz، كشاشة التطبيق)، وإلا منطقة الجهاز.
    // بداية اليوم والهدوء يبقيان بمنطقة الجهاز (sub.tz): هي ساعة يوم المستخدم الفعلية.
    const clockTz = validTz(types.placeTz) || sub.tz;
    const clock = (d: Date) => new Intl.DateTimeFormat('ar-EG', { timeZone: clockTz, hour: 'numeric', minute: '2-digit' }).format(d);
    const ya = sub.name ? ` يا ${sub.name}` : '';
    const push = async (p: any, TTL: number) => {
      const payload = { ...p, title: Digits.apply(p.title || '', types.digits), body: Digits.apply(p.body || '', types.digits) };   // شكل الأرقام الذي اختاره
      try {
        await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify(payload), { TTL, urgency: 'high' });
        sent++;
      } catch (e: any) {
        if (e && (e.statusCode === 404 || e.statusCode === 410)) await supa.from('push_subscriptions').delete().eq('id', sub.id);   // اشتراك انتهى
      }
    };
    const quiet = Reminders.isQuiet(now, pt.fajr, hour, sub.quiet_from === null || sub.quiet_from === undefined ? null : Number(sub.quiet_from));
    const call = Reminders.callFor(day);
    const due: Due[] = [];
    const ram = types.ramadan && hijri(day, sub).m === 9 ? types.ramadan : null;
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
    const iqMin = (pid: string) => Reminders.iqamaMin(types.iqamaMin, pid);
    let jumuah = false;
    if (weekday(day) === 5 && day >= JUMUAH_FROM
      && PRAYERS.slice(1).some(p => [0, AT.logAfter, AT.jumuahLogAfter, iqMin(p) - AT.iqamaBefore].some(m => inWin(((pt as any)[p] as Date).getTime() + m * MIN)))) {
      const { data: st } = await supa.from('user_settings').select('settings').eq('user_id', sub.user_id).maybeSingle();
      jumuah = !!(st && st.settings && st.settings.gender === 'male') && !(await record()).travel;
    }
    const lab = (p: string) => p === 'dhuhr' && jumuah ? 'الجمعة' : LABEL[p];

    // إعدادات المستخدم — تُقرأ مرة واحدة عند الحاجة
    let setts: { targets: Record<string, boolean>; start: string | null; step: any } | null = null;
    const userSettings = async () => {
      if (setts === null) {
        const { data: st } = await supa.from('user_settings').select('settings,start_date').eq('user_id', sub.user_id).maybeSingle();
        const s = (st && st.settings) || {};
        setts = { targets: s.targets || {}, start: (st && st.start_date) || null, step: s.step };
      }
      return setts!;
    };
    // خطة الأسبوع: أي تذكير يحمل خطوته اليوم. لا نقرأها إلا حين يقترب موعد من مواعيدها
    const plus = (d: Date, m: number) => new Date(d.getTime() + m * MIN);
    const stepTimes = [plus(pt.sunrise, -AT.fajrEndBefore), plus(pt.sunrise, AT.morningAfterSunrise), plus(pt.sunrise, AT.duhaAfterSunrise + AT.duhaNotifyAfter),
      plus(pt.asr, AT.eveningAfterAsr), plus(pt.isha, AT.nightAfterIsha), plus(pt.dhuhr, AT.jumuahLogAfter),
      ...PRAYERS.flatMap(p => [AT.logAfter, AT.stepAfterPrayer].map(m => plus((pt as any)[p] as Date, m)))];
    let step: any = null, stepP: any = null, stepId: string | null = null;
    if (stepTimes.some(t => inWin(t.getTime()))) {
      step = Step.clean((await userSettings()).step);
      if (step && step.remind) {
        const recs = await recentRecs();
        stepP = Step.progress(step, recs, day, (k: string) => excuseOn(recs, k));
        stepId = Step.carrier(step, stepP);
      }
    }

    PRAYERS.forEach((pid, i) => {
      const at = (pt as any)[pid] as Date;
      const jm = pid === 'dhuhr' && jumuah;
      const end = pid === 'fajr' ? pt.sunrise : pid === 'isha' ? null : (pt as any)[PRAYERS[i + 1]] as Date;
      if (types.prayerTime) due.push({
        id: `time-${pid}`, tag: `prayer-${pid}`, at, card: pid, always: true, excusable: true,
        title: T.prayerTimeTitle(lab(pid), clock(at)),
        body: '',
        // ما سُجّل قبلها اليوم: «الفجر ✓ — هذه الثانية من خمس اليوم.»
        build: r => T.prayerTimeBody(i, call, ya, PRAYERS.slice(0, i).filter(p => logged(r, p)).map(lab), jm) + (ram && pid === 'maghrib' && !r.travel ? `\n${T.iftarLine}` : ''),
      });
      const logAt = new Date(at.getTime() + (jm ? AT.jumuahLogAfter : AT.logAfter) * MIN);
      if ((types.prayerLog || stepId === `log-${pid}`) && (!end || logAt < end)) {   // لا تذكير بعد خروج الوقت
        due.push({
          id: `log-${pid}`, tag: `prayer-${pid}`, at: logAt, card: pid, actions: jm ? JUMUAH_LOG_ACTIONS : LOG_ACTIONS, excusable: true,
          title: T.logTitle(lab(pid)),
          body: end ? T.logBody(pid === 'fajr' ? 'الشروق' : lab(PRAYERS[i + 1]), end.getTime() - logAt.getTime()) : T.logBody(null, 0),
          needRec: r => !logged(r, pid),
        });
      }
      // قبل الإقامة بـ٥ دقائق: لا للجمعة، ولا لما سُجّل
      const iq = iqMin(pid), remindAt = Reminders.iqamaReminderAt(at, iq);
      if (types.iqama && !jm && remindAt) {
        const iqAt = new Date(at.getTime() + iq * MIN);
        due.push({ id: `iqama-${pid}`, tag: `prayer-${pid}`, at: remindAt, card: pid, excusable: true, nocap: true,
          title: T.iqamaTitle(lab(pid)),
          body: T.iqamaBody(clock(iqAt), ya),
          needRec: r => !logged(r, pid) });
      }
    });

    // السحور: يختاره المستخدم، فلا توقفه ساعات الهدوء. لا في العذر ولا السفر (اليوم أو أمس: علامة اليوم لا تكون وُضعت بعد)
    if (ram && ram.suhoor) due.push({ id: 'suhoor', tag: 'suhoor', at: new Date(pt.fajr.getTime() - AT.suhoorBefore * MIN), card: 'ramadan', always: true, excusable: true,
      title: T.suhoorTitle, body: T.suhoorBody(clock(pt.fajr)),
      skipIf: async r => !!r.travel || !!((await recentRecs())[shiftDay(day, -1)] || {}).travel });

    // قبل خروج وقت الفجر: يحلّ محل «هل صلّيت الفجر؟» (نفس الوسم)، ولا يُرسل إن سُجّل الفجر
    const fajrEndAt = new Date(pt.sunrise.getTime() - AT.fajrEndBefore * MIN);
    if (((types.fajrEnding ?? types.prayerLog) || stepId === 'fajr-ending') && fajrEndAt.getTime() > pt.fajr.getTime() + (AT.logAfter + 5) * MIN) {
      due.push({ id: 'fajr-ending', tag: 'prayer-fajr', at: fajrEndAt, card: 'fajr', actions: LOG_ACTIONS, excusable: true,
        title: T.fajrEndingTitle,
        body: T.fajrEndingBody(pt.sunrise.getTime() - fajrEndAt.getTime(), ya),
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
    // البند من بنوده المستهدفة ما لم يُلغِه (targets[id] === false) — مثل Scoring.isTargeted
    const targeted = async (id: string) => (await userSettings()).targets[id] !== false;
    if (types.adhkar || stepId === 'adhkar-morning') {
      due.push({ id: 'adhkar-morning', tag: 'adhkar-morning', at: new Date(pt.sunrise.getTime() + AT.morningAfterSunrise * MIN), card: 'morning',
        title: T.morningTitle(ya), body: T.morningBody,
        needTarget: 'morning', needRec: r => !(r.v && r.v.morning) });
    }
    if (types.adhkar || stepId === 'adhkar-evening') {
      due.push({ id: 'adhkar-evening', tag: 'adhkar-evening', at: new Date(pt.asr.getTime() + AT.eveningAfterAsr * MIN), card: 'evening',
        title: T.eveningTitle, body: T.eveningBody(ya),
        needTarget: 'evening', needRec: r => !(r.v && r.v.evening) });
    }

    // الضحى والوتر وقيام الليل — نفس نصوص web/notify.js، ولا تُرسل في أيام العذر
    const naf = (id: string) => types.nawafil || stepId === id;
    if (naf('duha')) {
      const duha = new Date(pt.sunrise.getTime() + AT.duhaAfterSunrise * MIN), duhaAt = new Date(duha.getTime() + AT.duhaNotifyAfter * MIN);
      if (duhaAt.getTime() < pt.dhuhr.getTime() - AT.duhaBeforeDhuhr * MIN) due.push({ id: 'duha', tag: 'duha', at: duhaAt, card: 'duha', excusable: true,
        title: T.duhaTitle, body: T.duhaBody,
        needTarget: 'duha', needRec: r => !(Number(r.v && r.v.duha) >= 2) });
    }
    if (naf('witr') || naf('qiyam')) {
      const nightAt = new Date(pt.isha.getTime() + AT.nightAfterIsha * MIN);
      // الوتر أولاً؛ وإن صلّاه (أو ليس من بنوده) فقيام الليل. وإن كان القيام خطوته فهو الأول
      if (naf('witr') && stepId !== 'qiyam') due.push({ id: 'witr', tag: 'witr', at: nightAt, card: 'witr', excusable: true,
        title: T.witrTitle, body: T.witrBody(ya),
        needTarget: 'witr', needRec: r => !(Number(r.v && r.v.witr) >= 1) });
      if (naf('qiyam')) due.push({ id: 'qiyam', tag: 'qiyam', at: nightAt, card: 'qiyam', excusable: true,
        title: T.qiyamTitle, body: T.qiyamBody(ya),
        needTarget: 'qiyam', needRec: r => !(r.v && r.v.qiyam),
        skipIf: async r => stepId !== 'qiyam' && (await targeted('witr')) && !(Number(r.v && r.v.witr) >= 1) });   // يُرسل الوتر بدلاً منه
    }

    // يوم لم يُسجَّل أمس: رسالة واحدة بين ٨ صباحاً و١ ظهراً (وبعد الفجر بساعة على الأقل)
    if (types.missed && hour >= 8 && hour < 13 && now.getTime() >= pt.fajr.getTime() + 60 * MIN) {
      const y = shiftDay(day, -1);
      due.push({ id: `missed-${y}`, tag: `missed-${y}`, at: now, card: null,
        title: T.missedTitle(ya), body: T.missedBody,
        skipIf: async () => {
          const st = await userSettings(), recs = await recentRecs(), yd = recs[y] || {};
          if (!st.start || y < st.start) return true;                 // قبل بداية استعماله
          if (yd.travel || Object.keys(yd.v || {}).length) return true;   // سجّل شيئاً، أو كان مسافراً
          return await excusedOn(y);                                   // يوم عذر
        } });
    }

    if (types.reflect) due.push({ id: 'reflect', tag: 'reflect', at: new Date(pt.isha.getTime() + AT.reflectAfterIsha * MIN), card: 'reflect',
      title: T.reflectTitle, body: '',
      needRec: r => !(r.r && r.r.g && r.r.i),
      build: r => T.reflectBody(PRAYERS.filter(p => logged(r, p)).length, ya) });

    if (stepId === Step.OWN) due.push({ ...Step.own(step, stepP), at: plus((pt as any)[step.slot] as Date, AT.stepAfterPrayer), needTarget: step.id });

    // عاداتي: بعد الصلاة المختارة، لما لم يُسجَّل. لا نقرأ العادات إلا حين تقترب إحدى المواعيد الخمسة
    const habitAt = (p: string) => new Date(((pt as any)[p] as Date).getTime() + AT.habitAfterPrayer * MIN);
    if (Habits.SLOTS.some((p: string) => inWin(habitAt(p).getTime()))) {
      const { data: ts, error: te } = await supa.from('tool_state').select('data').eq('user_id', sub.user_id).eq('key', 'habits').maybeSingle();
      if (te) console.error('tool_state:', te.message);
      const doc = Habits.clean(ts && ts.data);
      for (const slot of Habits.slots(doc, day)) {
        if (!inWin(habitAt(slot).getTime())) continue;
        const n = Habits.notice(doc, await recentRecs(), day, slot);
        if (n) due.push({ ...n, at: habitAt(slot) });
      }
    }

    // موعد الزكاة: قبله بأسبوع وفي يومه. التاريخ يحسبه التطبيق (types.zakatDue، web/zakat-plus.js)
    if (types.zakatDue === day || types.zakatDue === shiftDay(day, 7)) {
      const soon = types.zakatDue !== day;
      due.push({ id: 'zakat', tag: 'zakat', at: new Date(pt.dhuhr.getTime() + AT.zakatAfterDhuhr * MIN), card: 'zakat', nocap: true, always: true,
        title: T.zakatTitle(soon), body: T.zakatBody(soon, ya) });
    }

    // المواسم
    if (types.seasons) {
      const h = hijri(day, sub);
      const morning = new Date(pt.fajr.getTime() + 45 * MIN);
      const FIRST: Record<number, [string, string]> = {
        7: ['١ رجب — دخل شهر حرام', '﴿فَلَا تَظۡلِمُواْ فِيهِنَّ أَنفُسَكُمۡ﴾ — بطاقة رجب في رفيق.'],
        8: ['١ شعبان', 'شهر تُرفع فيه الأعمال، وكان النبي ﷺ يكثر فيه الصيام. بطاقة شعبان في رفيق.'],
        9: ['رمضان مبارك', 'أول أيام رمضان، تقبّل الله صيامك وقيامك. خطة ختم القرآن جاهزة في رفيق.'],
      };
      if (h.d === 1 && FIRST[h.m]) due.push({ id: `season-${h.m}`, tag: 'season', at: morning, card: null, always: true, title: FIRST[h.m][0], body: FIRST[h.m][1] });

      // ليلة الصيام: بعد العشاء بساعة، لمن ينوي صيام الغد
      const tmr = nextDay(day), th = hijri(tmr, sub), wd = weekday(tmr);
      const noFast = th.m === 9 || (th.m === 10 && th.d === 1) || (th.m === 12 && th.d >= 10 && th.d <= 13);   // رمضان، العيدان، التشريق
      const evening = new Date(pt.isha.getTime() + 60 * MIN);
      const fajrT = `يؤذّن الفجر ${clock(times(sub, tmr).fajr)}، فتسحّر قبله.`;
      if (!noFast && th.d === 13) due.push({ id: 'season-white', tag: 'season', at: evening, card: null,
        title: 'غداً أول الأيام البيض', body: `صيام ١٣ و١٤ و١٥ من الشهر الهجري لمن ينوي. ${fajrT}` });
      else if (!noFast && (wd === 1 || wd === 4)) due.push({ id: 'season-mt', tag: 'season', at: evening, card: null,
        title: `غداً ${wd === 1 ? 'الاثنين' : 'الخميس'}`, body: `لمن ينوي الصيام: ${fajrT}` });
    }

    // الحد الأقصى اليومي: ما أُرسل اليوم لهذا الاشتراك (جدول push_sent) — يُقرأ مرة واحدة عند الحاجة
    const cap = Number(types.cap) > 0 ? Number(types.cap) : Reminders.DEFAULT_CAP;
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
      let body = r.build ? r.build(await record()) : r.body;
      if (r.id === stepId && stepId !== Step.OWN) body += `\n${Step.line(stepP)}`;
      const key = `${day}|${r.id}`;
      const { error: dup } = await supa.from('push_sent').insert({ sub_id: sub.id, key });
      if (dup) continue;   // أُرسل من قبل
      if (!r.nocap) sentToday = (sentToday || 0) + 1;
      if (types.weather === true && Reminders.weatherCarrier(r)) {   // بعد التأكد أنه سيُرسل، فلا نطلب الطقس بلا حاجة
        const al = Reminders.weatherAlert(await weatherFor(sub, day), now);
        if (al) body += `\n${T.weatherLine(al, clock(al.at))}`;
      }
      await push({ title: r.title, body, tag: r.tag, card: r.card, day, actions: r.actions || [] }, 1800);
    }

    for (const x of (notices || []) as any[]) {
      if (quiet || x.user_id !== sub.user_id) continue;
      const { error: dup } = await supa.from('push_sent').insert({ sub_id: sub.id, key: `khatma|${x.id}` });
      if (!dup) await push(Khatma.notice(x), 86400);
    }
  }
  await supa.rpc('rafiq_push_cleanup');
  return new Response(JSON.stringify({ subs: (subs || []).length, sent }), { headers: { 'content-type': 'application/json' } });
}
