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
