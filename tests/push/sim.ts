// محاكاة يوم كامل لدالة الإشعارات (supabase/functions/push-reminders) بقاعدة بيانات وإرسال وهميين — لا خادم ولا مستخدم حقيقي
//   deno run -A tests/push/sim.ts
// تنسخ الدالة إلى ملف مؤقت وتستبدل عميل Supabase و web-push بنسخ وهمية (fake.ts)، ثم تستدعيها كل ٥ دقائق مثل pg_cron.
import { DB, SENT } from './fake.ts';
const here = new URL('.', import.meta.url);
let src = await Deno.readTextFile(new URL('../../supabase/functions/push-reminders/index.ts', here));
src = src.replace(/\r\n/g, '\n')
  .replace(/import \{ createClient \}[^\n]*\nimport webpush[^\n]*\n/, `import { fakeSupa, fakePush } from '${new URL('fake.ts', here).href}';\n`)
  .replace(/const supa = createClient[\s\S]*?VAPID_PRIVATE_KEY'\)!\);/, 'const supa: any = fakeSupa; const webpush: any = fakePush;')
  .replace('Deno.serve(async () => {\n  const now = new Date();', 'export async function handler(now: Date) {');
src = src.replace("from './reminders.js'", `from '${new URL('../../supabase/functions/push-reminders/reminders.js', here).href}'`);
src = src.trimEnd().replace(/\}\);$/, '}\n');
const tmp = await Deno.makeTempFile({ suffix: '.ts' });
await Deno.writeTextFile(tmp, src);
const { handler } = await import('file:///' + tmp.replace(/\\/g, '/'));

const day = '2026-12-14', yday = '2026-12-13';   // الاثنين، القاهرة
const base = { id: 's1', user_id: 'u1', endpoint: 'e', p256dh: 'p', auth: 'a', tz: 'Africa/Cairo', lat: 30.0444, lng: 31.2357, method: 'Egyptian', asr_school: 'std', name: 'أحمد' };
function reset(types: any, recs: Record<string, any>, settings: any = {}, start = '2026-12-01', quiet: number | null = null) {
  DB.push_subscriptions = [{ ...base, types, quiet_from: quiet }];
  DB.day_records = Object.entries(recs).map(([d, data]) => ({ user_id: 'u1', day: d, data }));
  DB.user_settings = [{ user_id: 'u1', settings, start_date: start }];
  DB.push_sent = []; SENT.length = 0;
}
// كل ما أُرسل في كل سيناريو بنصّه الكامل — يُقارَن بـ snapshot.json (UPDATE=1 لكتابته من جديد)
const SNAP: Record<string, any[]> = {};
let label = '';
async function sentIds(t0 = Date.UTC(2026, 11, 13, 22, 0)) {   // منتصف ليل القاهرة
  for (let m = 0; m < 24 * 60; m += 5) await handler(new Date(t0 + m * 60000));
  SNAP[label] = SENT.map(x => ({ ...x }));
  return DB.push_sent.map(k => k.key.split('|')[1]);
}
let failed = 0;
async function expect(lb: string, got: Promise<string[]>, want: string[]) {
  label = lb;
  const g = await got, ok = JSON.stringify(g) === JSON.stringify(want);
  if (!ok) failed++;
  console.log(`${ok ? '✓' : '✗'} ${lb}${ok ? '' : `\n    got:  ${g.join(', ')}\n    want: ${want.join(', ')}`}`);
}
const T = { prayerTime: false, prayerLog: false, adhkar: true, nawafil: true, missed: true, reflect: false };
reset(T, {});
await expect('لا شيء مسجّل', sentIds(), ['adhkar-morning', 'duha', 'missed-2026-12-13', 'adhkar-evening', 'witr']);
reset(T, { [yday]: { v: { fajr: 'jamaa' } }, [day]: { v: { duha: 4, witr: 3, morning: 1 } } });
await expect('ما سُجّل لا يُذكَّر به، وبعد الوتر قيام الليل', sentIds(), ['adhkar-evening', 'qiyam']);
reset(T, { [yday]: { v: { fajr: 'jamaa' } }, [day]: { v: { witr: 1 } } }, { targets: { duha: false } });
await expect('الضحى ليس من بنوده', sentIds(), ['adhkar-morning', 'adhkar-evening', 'qiyam']);
reset(T, { [yday]: { v: {}, excuse: true } });
await expect('أيام العذر: لا نوافل ولا رسالة أمس', sentIds(), ['adhkar-morning', 'adhkar-evening']);
reset(T, { [yday]: { v: {}, travel: true } });
await expect('أمس مسافر: لا رسالة أمس', sentIds(), ['adhkar-morning', 'duha', 'adhkar-evening', 'witr']);
reset(T, {}, {}, day);
await expect('أول يوم استعمال: لا رسالة أمس', sentIds(), ['adhkar-morning', 'duha', 'adhkar-evening', 'witr']);
reset({ ...T, prayerTime: true, prayerLog: true, reflect: true, cap: 3 }, { [yday]: { v: { fajr: 'jamaa' } } });
await expect('الحد اليومي ٣', sentIds(), ['time-fajr', 'log-fajr', 'fajr-ending']);
reset({ ...T, prayerTime: true, prayerLog: true, reflect: true }, { [yday]: { v: { fajr: 'jamaa' } } }, {}, '2026-12-01', 0);
await expect('الحد الافتراضي ٦، وهدوء منتصف الليل لا يسكت النهار', sentIds(), ['time-fajr', 'log-fajr', 'fajr-ending', 'adhkar-morning', 'duha', 'time-dhuhr']);
reset({ ...T, prayerLog: true }, { [yday]: { v: { fajr: 'jamaa' } }, [day]: { v: { fajr: 'alone' } } });
await expect('الفجر مسجّل: لا «أدرك الفجر» ولا «هل صلّيت الفجر؟»', (async () => (await sentIds()).filter(x => x.startsWith('fajr') || x === 'log-fajr'))(), []);
reset({ ...T, prayerLog: true, fajrEnding: false }, { [yday]: { v: { fajr: 'jamaa' } } });
await expect('«أدرك الفجر» مُطفأ وحده', (async () => (await sentIds()).filter(x => x.startsWith('fajr') || x === 'log-fajr'))(), ['log-fajr']);
reset({ ...T, prayerLog: true }, { [yday]: { v: { fajr: 'jamaa' } } });
await expect('«أدرك الفجر» يتبع تسجيل الصلاة لاشتراك قديم', (async () => (await sentIds()).filter(x => x.startsWith('fajr') || x === 'log-fajr'))(), ['log-fajr', 'fajr-ending']);
const iqOnly = async () => (await sentIds()).filter(x => x.startsWith('iqama-'));
reset({ ...T, iqama: true }, { [yday]: { v: { fajr: 'jamaa' } } });
await expect('قبل الإقامة: الفروض الخمس بالدقائق الافتراضية', iqOnly(), ['iqama-fajr', 'iqama-dhuhr', 'iqama-asr', 'iqama-maghrib', 'iqama-isha']);
reset({ ...T, iqama: true, iqamaMin: { fajr: 30, dhuhr: 15, asr: 15, maghrib: 5, isha: 15 } }, { [yday]: { v: { fajr: 'jamaa' } }, [day]: { v: { asr: 'jamaa' } } });
await expect('قبل الإقامة: ما سُجّل يُتخطّى، والمغرب ٥ دقائق أقصر من التنبيه', iqOnly(), ['iqama-fajr', 'iqama-dhuhr', 'iqama-isha']);
reset({ ...T, prayerTime: true, prayerLog: true, iqama: true, cap: 3 }, { [yday]: { v: { fajr: 'jamaa' } } });
await expect('قبل الإقامة خارج الحد اليومي', (async () => { const ids = await sentIds(); return [ids.filter(x => !x.startsWith('iqama-')).length + '', ids.filter(x => x.startsWith('iqama-')).length + '']; })(), ['3', '5']);
reset({ ...T, iqama: false }, {});
await expect('قبل الإقامة مُطفأ', iqOnly(), []);
// الجمعة (١٨ ديسمبر) لرجل غير مسافر: «الجمعة» بدل الظهر، ولا «قبل الإقامة» للجمعة
const fri = Date.UTC(2026, 11, 17, 22, 0);
reset({ ...T, prayerTime: true, prayerLog: true, iqama: true, cap: 20 }, { '2026-12-17': { v: { fajr: 'jamaa' } } }, { gender: 'male' });
await expect('الجمعة: لا إقامة للظهر، و«هل صلّيت الجمعة؟» بعد ٧٥ دقيقة', (async () => (await sentIds(fri)).filter(x => /dhuhr/.test(x)))(), ['time-dhuhr', 'log-dhuhr']);
reset({ ...T, prayerTime: true, prayerLog: true, iqama: true, cap: 20 }, { '2026-12-17': { v: { fajr: 'jamaa' } } }, { gender: 'female' });
await expect('الجمعة لامرأة: الظهر كالمعتاد وله إقامة', (async () => (await sentIds(fri)).filter(x => /dhuhr/.test(x)))(), ['time-dhuhr', 'iqama-dhuhr', 'log-dhuhr']);

const snapFile = new URL('snapshot.json', here);
const snapNow = JSON.stringify(SNAP, null, 1);
if (Deno.env.get('UPDATE')) { await Deno.writeTextFile(snapFile, snapNow); console.log('\nكُتب snapshot.json'); }
else {
  let old = '';
  try { old = await Deno.readTextFile(snapFile); } catch { old = ''; }
  if (!old) console.log('\n(لا يوجد snapshot.json بعد — شغّل UPDATE=1)');
  else if (old !== snapNow) {
    failed++;
    const a = JSON.parse(old), b = SNAP;
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) console.log(`✗ نصوص مختلفة عن snapshot.json: ${k}`);
  } else console.log('\n✓ كل النصوص مطابقة لـ snapshot.json');
}
await Deno.remove(tmp);
if (failed) { console.log(`\n${failed} failed`); Deno.exit(1); }
console.log('\nكل السيناريوهات نجحت');
