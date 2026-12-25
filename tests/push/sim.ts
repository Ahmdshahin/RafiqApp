// محاكاة يوم كامل لدالة الإشعارات (supabase/functions/push-reminders) بقاعدة بيانات وإرسال وهميين — لا خادم ولا مستخدم حقيقي
//   deno run -A tests/push/sim.ts
// تنسخ الدالة إلى ملف مؤقت وتستبدل عميل Supabase و web-push بنسخ وهمية (fake.ts)، ثم تستدعيها كل ٥ دقائق مثل pg_cron.
import { DB, SENT } from './fake.ts';
const here = new URL('.', import.meta.url);
let src = await Deno.readTextFile(new URL('../../supabase/functions/push-reminders/index.ts', here));
src = src.replace(/\r\n/g, '\n')
  .replace(/import \{ createClient \}[^\n]*\nimport webpush[^\n]*\n/, `import { fakeSupa, fakePush } from '${new URL('fake.ts', here).href}';\n`)
  .replace(/const supa = createClient[\s\S]*?VAPID_PRIVATE_KEY'\)!\);/, 'const supa: any = fakeSupa; const webpush: any = fakePush;')
  .replace('Deno.serve(async req =>', 'export const serve = (async (req: Request) =>')
  .replace('async function run(now: Date) {', 'export { run as handler };\nasync function run(now: Date) {');
src = src.replace("from './reminders.js'", `from '${new URL('../../supabase/functions/push-reminders/reminders.js', here).href}'`);
src = src.replace("from './khatma.js'", `from '${new URL('../../supabase/functions/push-reminders/khatma.js', here).href}'`);
src = src.replace("from './habits.js'", `from '${new URL('../../supabase/functions/push-reminders/habits.js', here).href}'`);
src = src.replace("from './step.js'", `from '${new URL('../../supabase/functions/push-reminders/step.js', here).href}'`);
src = src.replace("from './hilal.js'", `from '${new URL('../../supabase/functions/push-reminders/hilal.js', here).href}'`);
src = src.replace("from './digits.js'", `from '${new URL('../../supabase/functions/push-reminders/digits.js', here).href}'`);
src = src.replace('const WX_MEMO = new Map', 'export const WX_MEMO = new Map');
const tmp = await Deno.makeTempFile({ suffix: '.ts' });
await Deno.writeTextFile(tmp, src);
// الطقس: لا شبكة في المحاكاة. الافتراضي يوم عادي (لا تحذير)؛ والسيناريوهات تغيّر WEATHER
type Hour = { code?: number; temp?: number; gust?: number; prob?: number; mm?: number; dust?: number };
let WEATHER: ((hourUTC14: number) => Hour) | 'fail' = () => ({});
let wxCalls = 0;
(globalThis as any).fetch = async (u: string) => {
  wxCalls++;
  if (WEATHER === 'fail') throw new Error('offline');
  const f = WEATHER, t0 = Date.UTC(2026, 11, 13, 0) / 1000, time = Array.from({ length: 72 }, (_, i) => t0 + i * 3600);
  const H = time.map(t => ({ code: 0, temp: 20, gust: 10, prob: 0, mm: 0, dust: 20, ...f((t - Date.UTC(2026, 11, 14) / 1000) / 3600) }));   // الساعة من منتصف ليل ١٤ ديسمبر UTC
  const hourly = String(u).includes('air-quality') ? { time, dust: H.map(h => h.dust) }
    : { time, weather_code: H.map(h => h.code), temperature_2m: H.map(h => h.temp), wind_gusts_10m: H.map(h => h.gust), precipitation_probability: H.map(h => h.prob), precipitation: H.map(h => h.mm) };
  return { ok: true, json: async () => ({ hourly }) };
};
const { handler, serve, WX_MEMO } = await import('file:///' + tmp.replace(/\\/g, '/'));

const day = '2026-12-14', yday = '2026-12-13';   // الاثنين، القاهرة
const base = { id: 's1', user_id: 'u1', endpoint: 'e', p256dh: 'p', auth: 'a', tz: 'Africa/Cairo', lat: 30.0444, lng: 31.2357, method: 'Egyptian', asr_school: 'std', name: 'أحمد' };
function reset(types: any, recs: Record<string, any>, settings: any = {}, start = '2026-12-01', quiet: number | null = null) {
  WX_MEMO.clear(); WEATHER = () => ({}); wxCalls = 0;
  DB.push_subscriptions = [{ ...base, types, quiet_from: quiet }];
  DB.day_records = Object.entries(recs).map(([d, data]) => ({ user_id: 'u1', day: d, data }));
  DB.user_settings = [{ user_id: 'u1', settings, start_date: start }];
  DB.push_sent = []; DB.tool_state = []; SENT.length = 0;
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

// تحذير الطقس: سطر في آخر تنبيهات الفجر والصباح والظهر فقط، وفي يوم فيه ظرف صعب فقط
const bodies = () => Object.fromEntries(SENT.map((x: any) => [x.tag === 'season' ? x.title : (x.tag || x.title), x.body]));
const WT = { ...T, prayerTime: true, prayerLog: true, reflect: false, weather: true, cap: 20 };
reset(WT, { [yday]: { v: { fajr: 'jamaa' } } });
await expect('طقس عادي: لا سطر، وطلب واحد لليوم', (async () => { await sentIds(); return [String(Object.values(bodies()).some((b: any) => b.includes('\n'))), String(wxCalls)]; })(), ['false', '2']);
reset(WT, { [yday]: { v: { fajr: 'jamaa' } } });
WEATHER = h => (h === 13 ? { code: 95 } : {});   // عاصفة الساعة ٣ م بتوقيت القاهرة
await expect('عاصفة العصر: سطر في الفجر والصباح والظهر فقط', (async () => {
  await sentIds();
  return SENT.filter((x: any) => x.body.includes('⛈')).map((x: any) => x.tag).filter((t, i, a) => a.indexOf(t) === i);
})(), ['prayer-fajr', 'adhkar-morning', 'prayer-dhuhr']);
reset({ ...WT, weather: undefined }, { [yday]: { v: { fajr: 'jamaa' } } });
WEATHER = h => (h === 13 ? { code: 95 } : {});
await expect('اشتراك لم يحدّث التطبيق (بلا weather): لا طلب ولا سطر', (async () => { await sentIds(); return [String(wxCalls), String(SENT.some((x: any) => x.body.includes('⛈')))]; })(), ['0', 'false']);
reset(WT, { [yday]: { v: { fajr: 'jamaa' } } });
WEATHER = 'fail';
await expect('الطقس لا يصل: التنبيهات كاملة بلا سطر', (async () => (await sentIds()).filter(x => /fajr|dhuhr|morning/.test(x)))(), ['time-fajr', 'log-fajr', 'fajr-ending', 'adhkar-morning', 'time-dhuhr', 'log-dhuhr']);
reset(WT, { [yday]: { v: { fajr: 'jamaa' } } });
WEATHER = h => (h >= 10 && h <= 12 ? { temp: 42 } : h === 14 ? { gust: 60 } : {});
await expect('أكثر من ظرف: الأخطر أولاً (رياح قبل الحر)', (async () => { await sentIds(); return [bodies()['prayer-fajr'].split('\n')[1]]; })(), ['💨 رياح شديدة متوقعة من 4 م، انتبه وأنت خارج.']);

// ساعة المدينة: جهاز على الرياض ومدينته القاهرة — وقت النص بساعة القاهرة كالشاشة؛ وقيمة تالفة لا تُسقط الدالة
const fajrTitle = async (sub: any) => { reset({ ...T, prayerTime: true, cap: 20 }, { [yday]: { v: { fajr: 'jamaa' } } }); DB.push_subscriptions = [{ ...base, ...sub, types: { ...T, prayerTime: true, cap: 20, ...(sub.types || {}) } }]; await sentIds(); return (SENT.find((x: any) => x.tag === 'prayer-fajr') || {} as any).title; };
label = '';   // لا نكتب فوق نصوص آخر سيناريو في snapshot
const cairoTitle = await fajrTitle({});
await expect('جهاز على الرياض ومدينته القاهرة: وقت التنبيه بساعة القاهرة', (async () => [String(await fajrTitle({ tz: 'Asia/Riyadh', types: { placeTz: 'Africa/Cairo' } }) === cairoTitle)])(), ['true']);
await expect('بلا placeTz (تطبيق قديم): بساعة الجهاز كما كان', (async () => [String(await fajrTitle({ tz: 'Asia/Riyadh' }) !== cairoTitle)])(), ['true']);
await expect('placeTz تالفة: لا تسقط الدالة', (async () => [String(!!(await fajrTitle({ types: { placeTz: 'Not/AZone' } })))])(), ['true']);
// موعد الزكاة: قبله بأسبوع، وفي يومه، ولا شيء بينهما، وخارج الحد اليومي
const zk = async (due: string) => { reset({ zakatDue: due, cap: 1 }, { [yday]: { v: { fajr: 'jamaa' } } }); return (await sentIds()).filter(x => x === 'zakat'); };
const plus = (n: number) => new Date(Date.parse(day + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
await expect('الزكاة: قبلها بأسبوع', zk(plus(7)), ['zakat']);
await expect('الزكاة: في يومها', zk(day), ['zakat']);
for (const n of [-1, 1, 6, 8]) { await expect(`الزكاة: لا شيء (${n})`, zk(plus(n)), []); }
// عاداتي (الاثنين ١٤ ديسمبر): بعد الصلاة المختارة، مرة واحدة، لما لم يُسجَّل، وضمن الحد والهدوء
const HB = (o: any) => ({ id: 'hbaa', u: 1, name: 'أتصل بأمي', f: 'day', from: '2026-12-01', r: 'asr', ...o });
const hb = async (list: any[], recs: any = {}, o: any = {}, t0?: number) => {
  reset({ cap: o.cap }, { [yday]: { v: { fajr: 'jamaa' } }, ...recs }, {}, '2026-12-01', o.quiet ?? null);
  DB.tool_state = [{ user_id: o.user || 'u1', key: 'habits', data: { list } }, { user_id: 'u1', key: 'quran', data: {} }];
  return await sentIds(t0);
};
await expect('عاداتي: تذكير واحد بعد العصر', hb([HB({})]), ['habits-asr']);
await expect('عاداتي: عادتان لصلاة واحدة ← تنبيه واحد، والاسم المخفي لا يخرج', (async () => { const g = await hb([HB({}), HB({ id: 'hbbb', name: 'سرّ', hide: true })]); return [...g, SENT[0].card, String(JSON.stringify(SENT).includes('سرّ'))]; })(), ['habits-asr', 'habits', 'false']);
await expect('عاداتي: المسجّلة لا يُذكَّر بها', hb([HB({})], { [day]: { v: { 'h:hbaa': 1 } } }), []);
await expect('عاداتي: مرة في الأسبوع لا تُذكَّر الاثنين', hb([HB({ f: 'week', n: 1 })]), []);
await expect('عاداتي: مرة في الأسبوع تُذكَّر الجمعة', hb([HB({ f: 'week', n: 1 })], {}, {}, fri), ['habits-asr']);
await expect('عاداتي: تمّت السبت فلا تذكير الجمعة', hb([HB({ f: 'week', n: 1 })], { '2026-12-12': { v: { 'h:hbaa': 1 } } }, {}, fri), []);
await expect('عاداتي: موقوفة أو محذوفة أو لمستخدم آخر', (async () => [...await hb([HB({ off: [['2026-12-10', null]] })]), ...await hb([{ id: 'hbaa', u: 2, del: true }]), ...await hb([HB({})], {}, { user: 'u2' })])(), []);
await expect('عاداتي: بيانات تالفة لا تُسقط الدالة', hb([null, { id: 'x' }, HB({ r: 'evil', off: 'x' })]), []);
await expect('عاداتي: تصل قبل بدء الهدوء', hb([HB({ r: 'maghrib' })], {}, { quiet: 21 }), ['habits-maghrib']);
await expect('عاداتي: ولا تأتي بعد بدء الهدوء', hb([HB({ r: 'isha' })], {}, { quiet: 17 }), []);
// خطة الأسبوع: الخطوة تبدأ السبت ١٢، واليوم الاثنين ١٤؛ كل أنواع التنبيهات مطفأة إلا ما يُذكر
const stp = (o: any) => ({ id: 'fajr', name: 'الفجر في وقته', m: 'time', need: 1, goal: 5, had: 3, from: '2026-12-12', remind: true, slot: 'fajr', ex: true, tr: false, nf: false, ...o });
const st = async (o: any, recs: any = {}, types: any = {}, more: any = {}) => { reset({ prayerLog: false, ...types }, { [yday]: { v: { fajr: 'jamaa' } }, ...recs }, { step: stp(o), ...more }); return await sentIds(); };
await expect('الخطوة: «أدرك الفجر» يصل مع سطرها ولو كان مطفأً', (async () => [...await st({}), SENT[0].body.split('\n').pop()])(), ['fajr-ending', 'خطوتك هذا الأسبوع: 1 من 5.']);
await expect('الخطوة: لا تنبيهان إن كان مفعّلاً', st({}, {}, { fajrEnding: true }), ['fajr-ending']);
await expect('الخطوة: بلا تذكير، أو مسجّلة، أو منتهية، أو تالفة', (async () => [...await st({ remind: false }), ...await st({}, { [day]: { v: { fajr: 'alone' } } }), ...await st({ from: '2026-12-01' }), ...await st({ goal: 'x' })])(), []);
await expect('الخطوة: اكتمل الهدف فلا تذكير', st({ goal: 1 }), []);
await expect('الخطوة: يوم عذر', st({}, { [yday]: { v: {}, excuse: true } }), []);
await expect('الخطوة: أذكار الصباح وحدها، لا المساء', st({ id: 'morning', m: 'check', ex: false }), ['adhkar-morning']);
await expect('الخطوة: قيام الليل يسبق الوتر', st({ id: 'qiyam', m: 'check', slot: 'isha' }, {}, { nawafil: true }), ['duha', 'qiyam']);
await expect('الخطوة: بند بلا تذكير يأخذ واحداً بعد صلاته', (async () => [...await st({ id: 'quran', name: 'الورد القرآني', m: 'count', need: 2, slot: 'maghrib', ex: false }), SENT[0].title, SENT[0].body, SENT[0].card])(), ['step', 'خطوتك: الورد القرآني', 'لم تسجّلها اليوم بعد. أنجزت 0 من 5 حتى الآن.', 'quran']);
await expect('الخطوة: بند ألغاه من بنوده', st({ id: 'quran', m: 'count', need: 2, slot: 'maghrib' }, {}, {}, { targets: { quran: false } }), []);
// رمضان ١٤٤٨: ٨ فبراير ٢٠٢٧ بالتقويم. ساعات الهدوء الافتراضية ٢٣ لا توقف السحور
const rd = async (day0: string, ramadan: any, types: any = {}, recs: any = {}, settings: any = {}) => {
  reset({ ...types, ...(ramadan ? { ramadan } : {}) }, { '2027-02-06': { v: { fajr: 'jamaa' } }, ...recs }, settings, '2026-12-01', 23);
  return await sentIds(Date.parse(day0 + 'T00:00:00Z') - 2 * 3600e3);
};
await expect('السحور: قبل الفجر بـ٤٥ دقيقة رغم الهدوء', (async () => [...await rd('2027-02-14', { suhoor: true }), SENT[0].title, SENT[0].card])(), ['suhoor', 'السحور', 'ramadan']);
await expect('السحور: لم يختره، أو قبل رمضان، أو بعده', (async () => [...await rd('2027-02-14', { suhoor: false }), ...await rd('2027-02-14', null), ...await rd('2027-02-07', { suhoor: true }), ...await rd('2027-03-09', { suhoor: true })])(), []);
await expect('السحور: ضبط أول الشهر يوماً قبله وبعده', (async () => [String((await rd('2027-02-07', { suhoor: true, hilal: { 1448: { s: -1, n: null } } })).length), String((await rd('2027-02-08', { suhoor: true, hilal: { 1448: { s: 1, n: null } } })).length), String((await rd('2027-03-09', { suhoor: true, hilal: { 1448: { s: 0, n: 30 } } })).length)])(), ['1', '0', '1']);
await expect('السحور: لا في العذر ولا السفر', (async () => [...await rd('2027-02-14', { suhoor: true }, {}, { '2027-02-13': { v: {}, travel: true } }), ...await rd('2027-02-14', { suhoor: true }, {}, { '2027-02-13': { v: {}, excuse: true } })])(), []);
const mgh = () => SENT.filter(x => x.tag === 'prayer-maghrib').map(x => String(x.body.includes('دعاء الإفطار')));
await expect('المغرب: سطر الإفطار في رمضان وحده', (async () => { await rd('2027-02-14', { suhoor: false }, { prayerTime: true, cap: 20 }); const a = mgh(); await rd('2027-02-07', { suhoor: false }, { prayerTime: true, cap: 20 }); const b = mgh(); await rd('2027-02-14', { suhoor: false }, { prayerTime: true, cap: 20 }, { '2027-02-14': { v: {}, travel: true } }); return [...a, ...b, ...mgh()]; })(), ['true', 'false', 'false']);
await expect('المغرب: لا «تقبّل الله صيامك» في أيام العذر', (async () => { await rd('2027-02-14', { suhoor: false }, { prayerTime: true, cap: 20 }, { '2027-02-13': { v: {}, excuse: true } }); return SENT.filter(x => x.body.includes('صيامك')).map(x => x.tag); })(), []);
// شكل الأرقام: 123 للجميع، و١٢٣ لمن اختاره
const dg = async (digits?: string) => { await rd('2027-02-14', { suhoor: true }, digits ? { digits } : {}); return SENT[0].body; };
await expect('الأرقام: 123 أساساً، و١٢٣ لمن اختارها', (async () => [await dg(), await dg('ar')])(), ['باقٍ 45 دقيقة على أذان الفجر (5:09 ص).', 'باقٍ ٤٥ دقيقة على أذان الفجر (٥:٠٩ ص).']);
// الختمة الجماعية: لصاحبها وحده، مرة واحدة، بعد انتهاء الهدوء، وخارج الحد اليومي
reset({ ...T, adhkar: false, nawafil: false, missed: false, cap: 1 }, { [yday]: { v: { fajr: 'jamaa' } } }, {}, '2026-12-01', 23);
DB.khatma_notices_due = [{ id: 7, user_id: 'u1', khatma_id: 'kk', kind: 'invite', data: { khatma: 'ختمة العيلة', split: 30, who: 'منى' } }, { id: 8, user_id: 'u1', khatma_id: 'kk', kind: 'late', data: { khatma: 'ختمة العيلة', split: 30, n: 17 } }, { id: 9, user_id: 'u2', khatma_id: 'kk', kind: 'end', data: { khatma: 'ختمة العيلة' } }];
await expect('الختمة الجماعية: لصاحبها، مرة واحدة، وخارج الحد', sentIds(), ['7', '8']);
label = ''; SENT.length = 0; DB.push_sent = [];
for (let h = 0; h < 4; h++) await handler(new Date(Date.UTC(2026, 11, 13, 22, 0) + h * 3600000));
await expect('والهدوء يؤجّلها', (async () => [String(SENT.length)])(), ['0']);
delete DB.khatma_notices_due;
// من يستدعي الدالة: المهمة وحدها (rafiq_cron_ok في supabase/push-cron.sql)
const call = async (h: Record<string, string>, ok?: unknown) => { DB.rafiq_cron_ok = ok as any; const r = await serve(new Request('https://x.test', { headers: h })); delete DB.rafiq_cron_ok; return String(r.status); };
label = ''; DB.push_subscriptions = [];
await expect('الاستدعاء: بالسر الصحيح فقط', (async () => [await call({}), await call({ authorization: 'Bearer anon' }, true), await call({ 'x-rafiq-cron': 'bad' }, false), await call({ 'x-rafiq-cron': 'x' }), await call({ 'x-rafiq-cron': 'good' }, true)])(), ['401', '401', '401', '401', '200']);
for (const k of Object.keys(SNAP)) if (/الهدوء|الاستدعاء|ساعة|placeTz/.test(k) || k === '') delete SNAP[k];   // سيناريوهات الساعة لا تدخل snapshot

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
