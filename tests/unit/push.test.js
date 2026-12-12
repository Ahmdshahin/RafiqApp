// ساعات الهدوء: دالة الخادم (supabase/functions/push-reminders) يجب أن تطابق التطبيق (web/notify.js)
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = f => fs.readFileSync(path.join(__dirname, '../..', f), 'utf8');
// نقتطع الدالتين من الملفين (الخادم TypeScript: نحذف الأنواع)
function extract(src, re) {
  const m = src.match(re);
  assert.ok(m, 'function not found: ' + re);
  return m[0];
}
const serverSrc = extract(read('supabase/functions/push-reminders/index.ts'), /export function isQuiet\([\s\S]*?\r?\n}\r?\n/)
  .replace('export ', '')
  .replace('(now: Date, fajr: Date, hour: number, quietFrom: number | null | undefined)', '(now, fajr, hour, quietFrom)');
const localSrc = extract(read('web/notify.js'), /function inQuietHours\([\s\S]*?\r?\n}\r?\n/);
// eslint-disable-next-line no-new-func
const { isQuiet, inQuietHours } = new Function(`${serverSrc}\n${localSrc}\nreturn { isQuiet, inQuietHours };`)();

const at = (h, m) => new Date(2026, 5, 15, h, m);   // يوم واحد بالتوقيت المحلي

for (const [season, fajr] of [['شتاء (الفجر ٥:٠٠)', at(5, 0)], ['صيف (الفجر ٣:١٥)', at(3, 15)]]) {
  test(`ساعات الهدوء في الخادم = التطبيق، كل ربع ساعة — ${season}`, () => {
    for (const q of [null, 21, 22, 23, 0]) {
      for (let min = 0; min < 24 * 60; min += 15) {
        const now = at(Math.floor(min / 60), min % 60);
        assert.equal(isQuiet(now, fajr, now.getHours(), q), inQuietHours(now, { fajr }, q),
          `quietFrom=${q} at ${now.toTimeString().slice(0, 5)}`);
      }
    }
  });
}

test('«منتصف الليل» لا يُسكت النهار (الخطأ القديم: كل اليوم صامت)', () => {
  const fajr = at(5, 0);
  assert.equal(isQuiet(at(15, 30), fajr, 15, 0), false);   // العصر
  assert.equal(isQuiet(at(2, 0), fajr, 2, 0), true);       // بعد منتصف الليل
});

test('تذكير الفجر في الصيف لا يُحجب بعد الفجر ولو قبل الرابعة', () => {
  assert.equal(isQuiet(at(3, 40), at(3, 15), 3, 22), false);
});
