// رفيق — دالة الإشعارات (Supabase Edge Function)
// تُستدعى كل ٥ دقائق (pg_cron)، فتحسب مواقيت كل مشترك في منطقته وترسل ما حان وقته:
//   • دخول وقت الصلاة (prayerTime)
//   • «هل صلّيت؟» بعد الأذان بـ٢٥ دقيقة إن لم تُسجَّل الصلاة (prayerLog) — تقرأ سجل اليوم من day_records
//   • بداية الثلث الأخير من الليل (lastThird)
//   • محاسبة الليل بعد العشاء بساعتين إن لم تُكتب (reflect)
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
const FALLBACK: Record<string, string> = { Jordan: 'MuslimWorldLeague', Tunisia: 'MuslimWorldLeague', Algeria: 'MuslimWorldLeague', Gulf: 'UmmAlQura' };
const MIN = 60_000, WINDOW = 6 * MIN;   // ما حان في آخر ٦ دقائق (الاستدعاء كل ٥)

// تاريخ اليوم وساعته في منطقة المشترك
function localParts(now: Date, tz: string) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });
  const p = Object.fromEntries(f.formatToParts(now).map(x => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
}
// مواقيت يوم (بتاريخ المنطقة) — مكتبة adhan نفسها التي يستعملها التطبيق بلا إنترنت
function times(sub: any, day: string) {
  const [y, m, d] = day.split('-').map(Number);
  const name = FALLBACK[sub.method] || sub.method;
  const params = ((adhan.CalculationMethod as any)[name] || adhan.CalculationMethod.Egyptian)();
  if (sub.asr_school === 'hanafi') params.madhab = adhan.Madhab.Hanafi;
  return new adhan.PrayerTimes(new adhan.Coordinates(sub.lat, sub.lng), new Date(Date.UTC(y, m - 1, d, 12)), params);
}

Deno.serve(async () => {
  const now = new Date();
  const { data: subs, error } = await supa.from('push_subscriptions').select('*');
  if (error) return new Response(error.message, { status: 500 });
  let sent = 0;
  for (const sub of subs || []) {
    const types = sub.types || {};
    const { day, hour } = localParts(now, sub.tz);
    const pt = times(sub, day);
    const ya = sub.name ? ` يا ${sub.name}` : '';
    const quiet = sub.quiet_from !== null && sub.quiet_from !== undefined && (hour >= sub.quiet_from || hour < 4);
    const due: { id: string; at: Date; title: string; body: string; card: string; always?: boolean }[] = [];
    let rec: any = null;
    const record = async () => {
      if (rec === null) {
        const { data } = await supa.from('day_records').select('data').eq('user_id', sub.user_id).eq('day', day).maybeSingle();
        rec = (data && data.data) || {};
      }
      return rec;
    };
    for (const pid of PRAYERS) {
      const at = (pt as any)[pid] as Date;
      if (types.prayerTime) due.push({ id: `time-${pid}`, at, title: `حان وقت ${LABEL[pid]}`, body: `حيّ على الصلاة${ya}، تقبّل الله منك.`, card: pid, always: true });
      if (types.prayerLog) due.push({ id: `log-${pid}`, at: new Date(at.getTime() + 25 * MIN), title: `هل صلّيت ${LABEL[pid]}؟`, body: 'سجّلها بضغطة واحدة ليكتمل يومك.', card: pid });
    }
    // الثلث الأخير: من المغرب إلى فجر الغد
    if (types.lastThird) {
      const [y, m, d] = day.split('-').map(Number);
      const next = new Date(Date.UTC(y, m - 1, d + 1, 12)).toISOString().slice(0, 10);
      const fajr2 = times(sub, next).fajr;
      const third = new Date(fajr2.getTime() - (fajr2.getTime() - pt.maghrib.getTime()) / 3);
      due.push({ id: 'last-third', at: third, title: 'الثلث الأخير من الليل', body: `ينزل ربنا كل ليلة إلى السماء الدنيا${ya}، فهل من داعٍ؟`, card: 'qiyam', always: true });
    }
    if (types.reflect) due.push({ id: 'reflect', at: new Date(pt.isha.getTime() + 120 * MIN), title: 'محاسبة الليل', body: `قبل أن تنام${ya}: ما أكثر ما تحمد الله عليه اليوم؟`, card: 'reflect' });

    for (const r of due) {
      if (now < r.at || now.getTime() - r.at.getTime() > WINDOW) continue;
      if (quiet && !r.always) continue;
      // ما سُجّل لا يُذكَّر به
      if (r.id.startsWith('log-') && (await record()).v?.[r.card]) continue;
      if (r.id === 'reflect') { const x = (await record()).r; if (x && x.g && x.i) continue; }
      const key = `${day}|${r.id}`;
      const { error: dup } = await supa.from('push_sent').insert({ sub_id: sub.id, key });
      if (dup) continue;   // أُرسل من قبل
      try {
        await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          JSON.stringify({ title: r.title, body: r.body, tag: r.id, card: r.card }), { TTL: 1800, urgency: 'high' });
        sent++;
      } catch (e: any) {
        if (e && (e.statusCode === 404 || e.statusCode === 410)) await supa.from('push_subscriptions').delete().eq('id', sub.id);   // اشتراك انتهى
      }
    }
  }
  await supa.rpc('rafiq_push_cleanup');
  return new Response(JSON.stringify({ subs: (subs || []).length, sent }), { headers: { 'content-type': 'application/json' } });
});
