// اختبارات وحدة لطبقة infra (web/infra) التي لا تحتاج متصفحاً: node --test "tests/unit/*.test.js"
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const load = (file, extra = {}) => {
  const ctx = vm.createContext({ ...extra });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../../web', file), 'utf8'), ctx, { filename: file });
  return ctx;
};

test('صوت واحد: تشغيل مصدر جديد يوقف السابق', () => {
  const AudioFocus = vm.runInContext('AudioFocus', load('infra/audio.js'));
  const log = [];
  AudioFocus.claim('radio', () => log.push('radio stopped'));
  assert.equal(AudioFocus.owner(), 'radio');
  AudioFocus.claim('quran', () => log.push('quran stopped'));
  assert.deepEqual(log, ['radio stopped']);
  assert.equal(AudioFocus.owner(), 'quran');
});

test('صوت واحد: نفس المصدر لا يوقف نفسه (تغيير الآية أو المحطة)', () => {
  const AudioFocus = vm.runInContext('AudioFocus', load('infra/audio.js'));
  let stops = 0;
  AudioFocus.claim('radio', () => stops++);
  AudioFocus.claim('radio', () => stops++);
  assert.equal(stops, 0);
});

test('صوت واحد: الإيقاف يحرّر التركيز، والإيقاف من مصدر آخر لا يحرّره', () => {
  const AudioFocus = vm.runInContext('AudioFocus', load('infra/audio.js'));
  AudioFocus.claim('quran', () => {});
  AudioFocus.release('radio');
  assert.equal(AudioFocus.owner(), 'quran');
  AudioFocus.release('quran');
  assert.equal(AudioFocus.owner(), null);
});

test('صوت واحد: دالة الإيقاف التي تستدعي release أثناء الإيقاف لا تُفسد الحالة', () => {
  const AudioFocus = vm.runInContext('AudioFocus', load('infra/audio.js'));
  AudioFocus.claim('quran', () => AudioFocus.release('quran'));   // مثل qStop الحقيقية
  AudioFocus.claim('radio', () => {});
  assert.equal(AudioFocus.owner(), 'radio');
});

/* ---------- مزامنة تقدّم الأدوات (infra/toolsync.js) بخادم وهمي ---------- */
function memStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), _m: m };
}
function fakeDb(rows = []) {
  const db = { rows: rows.map(r => ({ ...r })), upserts: [] };
  db.from = () => ({
    select: () => ({ eq: async () => ({ data: db.rows.map(r => ({ ...r })), error: null }) }),
    upsert: async up => { db.upserts.push(...up); for (const u of up) { db.rows = db.rows.filter(r => r.key !== u.key); db.rows.push(u); } return { error: null }; },
    delete: () => ({ eq: async () => { db.rows = []; return { error: null }; } }),
  });
  return db;
}
function loadToolSync(storage) {
  const ctx = load('core/merge.js', { localStorage: storage, console, S: { session: { user: { id: 'u1' } } } });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../../web/infra/toolsync.js'), 'utf8'), ctx, { filename: 'toolsync.js' });
  return vm.runInContext('ToolSync', ctx);
}

test('تقدّم الأدوات: جهاز جديد بلا تقدّم يأخذ الختمة من الخادم ولا يرفع شيئاً', async () => {
  const st = memStorage(), db = fakeDb([{ key: 'quran', data: { kh: { page: 300, done: 1 } }, client_updated_at: 5000 }]);
  const TS = loadToolSync(st);
  assert.equal(await TS.sync(db), true);
  assert.deepEqual(JSON.parse(st.getItem('rafiq.quran.u1')), { kh: { page: 300, done: 1 } });
  assert.equal(db.upserts.length, 0);
});

test('تقدّم الأدوات: تقدّم قديم على الجهاز (قبل الميزة) يُرفع إن كان الخادم فارغاً، ولا يمحو نسخة الخادم', async () => {
  const st = memStorage({ 'rafiq.quran.u1': JSON.stringify({ kh: { page: 50 } }), 'rafiq.nawawi.u1': '[1,2]' });
  const db = fakeDb([{ key: 'nawawi', data: [1, 2, 3], client_updated_at: 9000 }]);
  const TS = loadToolSync(st);
  await TS.sync(db);
  assert.deepEqual(db.upserts.map(u => u.key), ['quran']);         // الخادم فارغ للمصحف: يُرفع
  assert.equal(st.getItem('rafiq.nawawi.u1'), '[1,2,3]');           // نسخة الخادم أحدث من التقدّم القديم
});

test('تقدّم الأدوات: تعديل على الجهاز بعد آخر مزامنة يُرفع ويحلّ محل نسخة الخادم', async () => {
  const st = memStorage({ 'rafiq.library.u1': JSON.stringify({ shamail: 4 }) });
  const db = fakeDb([{ key: 'library', data: { shamail: 2 }, client_updated_at: 1000 }]);
  const TS = loadToolSync(st);
  TS.touch('library');
  await TS.sync(db);
  assert.deepEqual(JSON.parse(JSON.stringify(db.rows.find(r => r.key === 'library').data)), { shamail: 4 });
});

test('تقدّم الأدوات: خطأ من الخادم (جدول غير موجود) لا يرمي', async () => {
  const st = memStorage();
  const db = { from: () => ({ select: () => ({ eq: async () => ({ data: null, error: { code: '42P01', message: 'relation does not exist' } }) }) }) };
  const TS = loadToolSync(st);
  const warn = console.warn; console.warn = () => {};
  try { assert.equal(await TS.sync(db), false); } finally { console.warn = warn; }
});
