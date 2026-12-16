// قواعد التذكيرات المشتركة (web/core/reminders.js): نسخة الخادم مولَّدة منها، وساعات الهدوء تعمل كما يجب
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const R = require('../../web/core/reminders.js');

const root = path.join(__dirname, '../..');

test('نسخة الخادم من reminders.js مطابقة للمصدر (شغّل node tools/sync-shared.mjs إن فشل)', async () => {
  const { SHARED, generate } = await import(pathToFileURL(path.join(root, 'tools/sync-shared.mjs')).href);
  for (const f of SHARED) {
    const onDisk = fs.readFileSync(path.join(root, f.out), 'utf8').replace(/\r\n/g, '\n');
    assert.equal(onDisk, generate(f), f.out);
  }
});

test('الخادم لا يكرّر ما في الملف المشترك', () => {
  const server = fs.readFileSync(path.join(root, 'supabase/functions/push-reminders/index.ts'), 'utf8');
  assert.match(server, /import Reminders from '\.\/reminders\.js'/);
  for (const dup of ['أدرك تكبيرة الإحرام', 'أول صلوات يومك', 'function duration(', 'function isQuiet(', 'IQAMA_DEFAULT ='])
    assert.ok(!server.includes(dup), `نص مكرّر في الخادم: ${dup}`);
});

const at = (h, m) => new Date(2026, 5, 15, h, m);   // يوم واحد بالتوقيت المحلي
const quiet = (now, fajr, q) => R.isQuiet(now, fajr, now.getHours(), q);

test('ساعات الهدوء: من الساعة المختارة حتى الفجر', () => {
  const fajr = at(5, 0);
  assert.equal(quiet(at(22, 30), fajr, 22), true);
  assert.equal(quiet(at(21, 59), fajr, 22), false);
  assert.equal(quiet(at(4, 0), fajr, 22), true);     // بعد منتصف الليل وقبل الفجر
  assert.equal(quiet(at(5, 30), fajr, 22), false);
  for (const q of [null, undefined, '']) assert.equal(quiet(at(2, 0), fajr, q), false, `بدون: ${q}`);
});

test('«منتصف الليل» لا يُسكت النهار (الخطأ القديم: كل اليوم صامت)', () => {
  const fajr = at(5, 0);
  assert.equal(quiet(at(15, 30), fajr, 0), false);   // العصر
  assert.equal(quiet(at(2, 0), fajr, 0), true);      // بعد منتصف الليل
});

test('تذكير الفجر في الصيف لا يُحجب بعد الفجر ولو قبل الرابعة', () => {
  assert.equal(quiet(at(3, 40), at(3, 15), 22), false);
});

test('الإقامة: دقائق صالحة وإلا الافتراضي، ولا تنبيه إن كانت الإقامة قريبة جداً من الأذان', () => {
  assert.equal(R.iqamaMin({ fajr: 30 }, 'fajr'), 30);
  assert.equal(R.iqamaMin({ fajr: 99 }, 'fajr'), R.IQAMA_DEFAULT.fajr);
  assert.equal(R.iqamaMin(null, 'maghrib'), R.IQAMA_DEFAULT.maghrib);
  const adhan = at(12, 0);
  assert.equal(R.iqamaReminderAt(adhan, 12).getTime(), at(12, 7).getTime());
  assert.equal(R.iqamaReminderAt(adhan, 7).getTime(), at(12, 2).getTime());
  assert.equal(R.iqamaReminderAt(adhan, 6), null);
});

test('المدة بالعربية', () => {
  assert.equal(R.duration(40 * 60000), '٤٠ دقيقة');
  assert.equal(R.duration(125 * 60000), 'ساعتان و٥ دقائق');
  assert.equal(R.duration(60 * 60000), 'ساعة');
});

// تحذير الطقس: جدول ساعات صناعي (t بالثواني) — كل الساعات عادية إلا ما يُضبط
const wxDay = (over = {}) => {
  const t0 = Date.UTC(2026, 11, 14, 0) / 1000, n = 48, w = { t: [], code: [], prob: [], mm: [], gust: [], temp: [], dust: [] };
  for (let i = 0; i < n; i++) {
    const h = { code: 0, prob: 0, mm: 0, gust: 10, temp: 20, dust: 20, ...(over[i] || {}) };
    w.t.push(t0 + i * 3600); for (const k of ['code', 'prob', 'mm', 'gust', 'temp', 'dust']) w[k].push(h[k]);
  }
  return w;
};
const utc = h => new Date(Date.UTC(2026, 11, 14, h));

test('الطقس: يوم عادي بلا تحذير، وبلا بيانات بلا تحذير', () => {
  assert.equal(R.weatherAlert(wxDay(), utc(3)), null);
  assert.equal(R.weatherAlert(null, utc(3)), null);
  assert.equal(R.text.weatherLine(null, ''), '');
});

test('الطقس: الأخطر أولاً، ووقت أول ساعة، و«الآن» خلال ساعة', () => {
  const al = R.weatherAlert(wxDay({ 13: { code: 95 }, 9: { gust: 70 } }), utc(3));
  assert.equal(al.kind, 'storm');
  assert.equal(al.at.getTime(), utc(13).getTime());
  assert.equal(al.now, false);
  assert.equal(R.weatherAlert(wxDay({ 4: { code: 65 } }), utc(3)).now, true);
});

test('الطقس: المطر الغزير يحتاج احتمالاً وكمية، والرذاذ لا يُحذَّر منه', () => {
  assert.equal(R.weatherAlert(wxDay({ 10: { prob: 90, mm: 1 } }), utc(3)), null);
  assert.equal(R.weatherAlert(wxDay({ 10: { prob: 70, mm: 5 } }), utc(3)).kind, 'rain');
});

test('الطقس: الحر والبرد بأقصى قيمة، وخارج النافذة (١٥ ساعة) لا يُحسب', () => {
  const heat = R.weatherAlert(wxDay({ 11: { temp: 41 }, 12: { temp: 44 } }), utc(3));
  assert.deepEqual([heat.kind, heat.value], ['heat', 44]);
  assert.equal(R.weatherAlert(wxDay({ 20: { code: 95 } }), utc(3)), null);   // بعد ١٧ ساعة
  assert.equal(R.text.weatherLine(heat, ''), '🔥 حر شديد يصل ٤٤°، اشرب مياه كتير وتجنّب الشمس وقت الظهر.');
});

test('الطقس: سطر بوقت بلا دقائق صفرية، والتنبيهات الحاملة له فقط', () => {
  const al = { kind: 'wind', now: false, at: utc(14) };
  assert.equal(R.text.weatherLine(al, '٤:٠٠ م'), '💨 رياح شديدة متوقعة من ٤ م، انتبه وأنت خارج.');
  assert.ok(R.weatherCarrier({ tag: 'prayer-fajr' }) && R.weatherCarrier({ tag: 'prayer-dhuhr' }) && R.weatherCarrier({ id: 'adhkar-morning' }));
  assert.ok(!R.weatherCarrier({ id: 'adhkar-evening', tag: 'adhkar-evening' }) && !R.weatherCarrier({ tag: 'prayer-asr' }));
});

test('الطقس: الإحداثيات مقرّبة في الطلب، والأتربة من خدمة جودة الهواء', () => {
  const [fc, aq] = R.weatherUrls(30.04441, 31.23571);
  assert.match(fc, /latitude=30&longitude=31\.2&timeformat=unixtime/);
  assert.match(aq, /^https:\/\/air-quality-api\.open-meteo\.com\/.*hourly=dust/);
  const w = R.weatherParse({ hourly: { time: [1, 2], weather_code: [0, 95] } }, { hourly: { time: [2], dust: [400] } });
  assert.deepEqual(w.dust, [null, 400]);
  assert.equal(R.weatherParse(null, null), null);
});

test('الطقس الآن (كارت اليوم): ساعة التوقع الحالية وحال السماء', () => {
  const w = wxDay({ 5: { code: 3, temp: 17.6 }, 6: { code: 95 } });
  assert.deepEqual(R.weatherNow(w, new Date(Date.UTC(2026, 11, 14, 5, 40))), { sky: 'cloud', temp: 17.6 });
  assert.equal(R.weatherNow(w, new Date(Date.UTC(2026, 11, 14, 6, 10))).sky, 'storm');
  assert.equal(R.weatherNow(w, new Date(Date.UTC(2026, 11, 20))), null);   // خارج التوقع
  assert.equal(R.weatherNow(null, utc(3)), null);
  assert.deepEqual([45, 61, 81, 53, 73, 2, 0].map(R.weatherSky), ['fog', 'rain', 'rain', 'drizzle', 'snow', 'partly', 'clear']);
  assert.equal(R.text.skyLabel('clear', false), 'صافٍ');
  assert.equal(R.text.alertLabel('wind'), 'رياح شديدة');
});
