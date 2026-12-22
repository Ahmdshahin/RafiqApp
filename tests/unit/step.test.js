// «خطة الأسبوع»: اختيار الخطوة (web/core/focus.js) ومتابعتها وتذكيرها (web/core/step.js)
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const core = f => fs.readFileSync(path.join(__dirname, '../../web/core', f), 'utf8');
const vctx = vm.createContext({});
for (const f of ['dates.js', 'catalog.js', 'scoring.js', 'habits.js', 'step.js', 'focus.js']) vm.runInContext(core(f), vctx, { filename: f });
const { Step, Focus, BY_ID, DAILY, SECTIONS, PRAYERS } = vm.runInContext('({ Step, Focus, BY_ID, DAILY, SECTIONS, PRAYERS })', vctx);
const plain = o => JSON.parse(JSON.stringify(o));

const TODAY = '2026-12-22';                                                     // الثلاثاء
const WEEK = ['12', '13', '14', '15', '16', '17', '18'].map(d => `2026-12-${d}`);   // آخر أسبوع كامل (سبت–جمعة)
const BEFORE = ['05', '06', '07', '08', '09', '10', '11'].map(d => `2026-12-${d}`);
const full = () => { const v = { quran: 604 }; for (const it of DAILY) if (it.id !== 'quran') v[it.id] = it.type === 'prayer' ? 'jamaa' : it.type === 'counter' ? { d: 1 } : it.type === 'count' ? it.full || it.max : 1; return v; };
const mk = (patch = {}, o = {}) => {
  const days = {};
  for (const k of [...BEFORE, ...WEEK]) days[k] = { v: full() };
  for (const [k, v] of Object.entries(patch)) days[k] = { ...days[k], ...v, v: { ...days[k].v, ...(v.v || {}) } };
  return { days, ctx: { settings: { gender: 'male', ramadanAuto: true, quranTarget: 2, targets: {}, ...o.settings }, startDate: o.start || '2026-12-01', today: TODAY,
    getDay: k => days[k] || { v: {} }, hijriMonth: () => 7, hijri: () => ({ y: 1448, m: 7, d: 1 }), catalog: { DAILY, BY_ID, SECTIONS, PRAYERS } } };
};
const each = (ks, v) => Object.fromEntries(ks.map(k => [k, { v }]));

test('أسبوع كامل بلا نقص: لا اقتراح', () => assert.equal(Focus.suggest(mk().ctx).length, 0));

test('الفجر قضاءً ٤ من ٧: الهدف ٥، ويوم واحد لا يكفي لاقتراح', () => {
  const s = Focus.suggest(mk(each(WEEK.slice(0, 4), { fajr: 'qada' })).ctx);
  assert.deepEqual(plain(s), [{ id: 'fajr', n: 7, had: 3, goal: 5, why: 'qada', bad: 4 }]);
  assert.equal(Focus.suggest(mk(each(WEEK.slice(0, 1), { fajr: 'qada' })).ctx).length, 0);
});

test('الترتيب: ما لم يُسجَّل، ثم القضاء، ثم غيرهما؛ وفريضتان بحد أقصى', () => {
  const p = {};
  WEEK.forEach((k, i) => { p[k] = { v: { fajr: 'qada', asr: i < 3 ? '' : 'alone', isha: i < 2 ? '' : 'alone', morning: i < 5 ? 0 : 1, sleep: 0 } }; });
  assert.deepEqual(plain(Focus.suggest(mk(p).ctx).map(x => [x.id, x.why])), [['asr', 'none'], ['isha', 'none'], ['morning', 'drop']]);
});

test('التراجع يُذكر معه ما كان، والبند غير المستهدف لا يُقترح', () => {
  const p = each(WEEK.slice(0, 3), { morning: 0 });
  const s = Focus.suggest(mk(p).ctx)[0];
  assert.deepEqual([s.id, s.why, s.had, s.was, s.goal], ['morning', 'drop', 4, 7, 6]);
  assert.equal(Focus.suggest(mk(p, { settings: { targets: { morning: false } } }).ctx).length, 0);
});

test('لا اقتراح قبل أول أسبوع كامل، ولا من أسبوع لم يُسجَّل فيه إلا قليلاً', () => {
  const p = each(WEEK.slice(0, 4), { fajr: 'qada' });
  assert.equal(Focus.suggest(mk(p, { start: '2026-12-13' }).ctx).length, 0);
  assert.equal(Focus.suggest(mk(p, { start: '2026-12-12' }).ctx).length, 1);
  const m = mk(); WEEK.slice(0, 4).forEach(k => { m.days[k] = { v: {} }; });
  assert.equal(Focus.suggest(m.ctx).length, 0);
});

const step = (id, o = {}) => { const { ctx } = mk({}, o); return Step.clean({ ...Step.of(ctx, BY_ID[id]), goal: 5, had: 3, from: '2026-12-19', remind: true, ...o.step }); };
const log = (id, v, ...ds) => Object.fromEntries(ds.map(d => [`2026-12-${d}`, { v: { [id]: v } }]));

test('المتابعة: القضاء لا يُحسب، واليوم لم ينتهِ', () => {
  const p = Step.progress(step('fajr'), { ...log('fajr', 'jamaa', 19, 21), ...log('fajr', 'qada', 20) }, TODAY);
  assert.deepEqual(plain(p.cells.map(c => c.state)), ['on', 'off', 'on', 'now', 'up', 'up', 'up']);
  assert.deepEqual([p.have, p.goal, p.left, p.ended, p.done], [2, 5, 4, false, false]);
  assert.equal(Step.progress(step('fajr'), log('fajr', 'alone', 19, 20, 21, 22, 23), '2026-12-26').done, true);
  assert.equal(Step.progress(step('fajr'), {}, '2026-12-26').ended, true);
});

test('أيام العذر والسفر والجمعة لا تُحسب، والهدف يقلّ بنسبتها', () => {
  const ex = k => k >= '2026-12-20' && k <= '2026-12-22';
  let p = Step.progress(step('fajr'), {}, TODAY, ex);
  assert.deepEqual([p.goal, p.today.state], [3, 'out']);
  p = Step.progress(step('fajr'), {}, '2026-12-26', () => true);
  assert.deepEqual([p.goal, p.done], [0, false]);
  assert.equal(Step.progress(step('morning'), {}, TODAY, ex).goal, 5);              // الذكر لا ينقطع
  const pre = step('dhuhr_pre');
  assert.equal(Step.span(pre), 6);
  p = Step.progress(pre, { '2026-12-20': { v: {}, travel: true } }, TODAY);
  assert.deepEqual([p.goal, p.cells[1].state, p.cells[6].state], [4, 'out', 'out']);
});

test('ما يُعدّ إنجازاً يطابق Scoring.isDone لغير الفرائض', () => {
  const { ctx } = mk(), Scoring = vm.runInContext('Scoring', vctx);
  for (const it of DAILY.filter(x => x.type !== 'prayer'))
    for (const v of [undefined, 0, 1, 2, 4, 8, 100, { d: 1 }, { n: 5 }]) assert.equal(Step.met(Step.of(ctx, it), v), Scoring.isDone(ctx, it, v), `${it.id} ${JSON.stringify(v)}`);
});

test('التذكير: يحمله تذكير البند، ويسكت بعد التسجيل أو اكتمال الهدف', () => {
  const c = (id, days = {}, o) => { const s = step(id, o); return Step.carrier(s, Step.progress(s, days, TODAY)); };
  assert.deepEqual(['fajr', 'asr', 'morning', 'witr', 'quran', 'wake'].map(id => c(id)), ['fajr-ending', 'log-asr', 'adhkar-morning', 'witr', 'step', null]);
  assert.equal(c('fajr', log('fajr', 'alone', 22)), null);
  assert.equal(c('fajr', log('fajr', 'alone', 19, 20), { step: { goal: 2 } }), null);
  assert.equal(c('fajr', {}, { step: { remind: false } }), null);
  assert.equal(c('fajr', {}, { step: { from: '2026-12-23' } }), null);
  assert.ok(DAILY.every(it => typeof Step.remindText(Step.of(mk().ctx, it)) === 'string'));
});

test('خطوة تالفة من المزامنة تُترك', () => {
  for (const s of [null, 5, {}, { id: 'fajr' }, { id: '"><b', from: TODAY, goal: 3 }, { id: 'fajr', from: TODAY, goal: 99 }]) assert.equal(Step.clean(s), null);
});

test('«ركّز على» في المؤشرات: ٥ نقاط فأكثر، وثلاثة بحد أقصى، والأقل من ٧٠٪', () => {
  const row = (id, r, prev) => ({ it: { id }, r, prev }), ids = a => a.map(x => x.it.id);
  const t = Focus.trends([row('a', 0.9, 0.85), row('b', 0.9, 0.86), row('c', 1, 0.5), row('d', 0.5, 0.55), row('e', 0.7, null), row('f', 0.69, null), row('g', 0.2, 0.9), row('h', 0.3, 0.6), row('i', 0.4, 0.6)]);
  assert.deepEqual([ids(t.ups), ids(t.downs), ids(t.low)], [['c', 'a'], ['g', 'h', 'i'], ['g', 'h', 'i']].map(x => x));
});

test('نسخة الخادم تعمل وحدها', async () => {
  const src = fs.readFileSync(path.join(__dirname, '../../supabase/functions/push-reminders/step.js'), 'utf8');
  const { default: Srv } = await import('data:text/javascript,' + encodeURIComponent(src));
  assert.equal(Srv.line(Srv.progress(step('fajr'), log('fajr', 'alone', 19, 21), TODAY)), 'خطوتك هذا الأسبوع: ٢ من ٥.');
});
