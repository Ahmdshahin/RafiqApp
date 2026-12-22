'use strict';
/*
 * رفيق — «خطة الأسبوع»: خطوة واحدة لسبعة أيام من يوم البدء: متابعتها وتذكيرها ونصوصه (دوال خالصة).
 * - الخطوة في S.settings.step: { id, name, m, need, goal, had, from, remind, slot, ex, tr, nf }
 *     id: البند في catalog.js — m: 'time' (فريضة في وقتها، لا قضاء) | 'count' (العدد ≥ need) | 'd' (عدّاد) | 'check'
 *     had: ما كان قبلها — ex/tr/nf: يخرج البند في العذر / السفر / الجمعة (نافلة قبل الجمعة)
 * - لا تسجيل خاصاً بها: تُقرأ من سجل الأيام. والأيام التي خرج فيها البند لا تُحسب، ويقلّ الهدف بنسبتها.
 * - تذكيرها هو تذكير البند الموجود (CARRIER) مع سطر، وما ليس له تذكير يأخذ واحداً بعد صلاته بساعة.
 * يعتمد على core/dates.js (و core/scoring.js و core/habits.js في of و remindText، وهما للتطبيق وحده). نسخة الخادم مولَّدة: tools/sync-shared.mjs.
 */
const Step = (() => {
  const DAYS = 7;
  const SLOTS = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
  const CARRIER = { fajr: 'fajr-ending', dhuhr: 'log-dhuhr', asr: 'log-asr', maghrib: 'log-maghrib', isha: 'log-isha',
    morning: 'adhkar-morning', evening: 'adhkar-evening', duha: 'duha', witr: 'witr', qiyam: 'qiyam' };
  const WHEN = { fajr: 'قبل الشروق بـ٢٠ دقيقة', dhuhr: 'بعد الأذان بـ٢٥ دقيقة', morning: 'بعد الشروق', evening: 'بعد العصر', duha: 'في وقت الضحى', witr: 'بعد العشاء', qiyam: 'بعد العشاء' };
  const OWN = 'step';   // معرّف تذكيرها الخاص
  const num = arNum;

  // وصف بند من الكتالوج: ما يلزم لمتابعته، في التطبيق والخادم
  function of(ctx, it) {
    const sec = it.section ? it.section.id : '';
    return {
      id: it.id, name: it.type === 'prayer' ? `${Habits.SLOT_LABEL[it.id]} في وقته` : (it.label || it.name),
      m: it.type === 'prayer' ? 'time' : it.type === 'counter' ? 'd' : it.type === 'check' ? 'check' : 'count',
      need: it.type === 'pages' ? Math.max(1, ctx.settings.quranTarget) : it.full || it.min || 1,
      slot: it.id === 'wake' ? '' : SLOTS.includes(sec) ? sec : sec === 'night' ? 'isha' : 'maghrib',
      ex: !!it.ex || (it.id === 'quran' && ctx.settings.excuseQuran === true), tr: !!it.tr,
      nf: ctx.settings.gender === 'male' && Scoring.JUMUAH_OUT.includes(it.id),
    };
  }
  // من الإعدادات المتزامنة: خطوة سليمة أو null
  function clean(s) {
    if (!s || typeof s !== 'object' || !/^[a-z_0-9]{2,20}$/.test(s.id) || !/^\d{4}-\d{2}-\d{2}$/.test(s.from)) return null;
    const goal = Math.round(Number(s.goal));
    return goal >= 1 && goal <= DAYS ? { ...s, goal, name: String(s.name || ''), slot: SLOTS.includes(s.slot) ? s.slot : '' } : null;
  }
  const span = s => (s.nf ? DAYS - 1 : DAYS);   // أيامها المعتادة
  function met(s, v) {
    if (!v) return false;
    if (s.m === 'time') return v !== 'qada';
    if (s.m === 'd') return !!v.d;
    return s.m === 'count' ? Number(v) >= s.need : true;
  }
  const end = s => addDays(s.from, DAYS - 1);
  const outOn = (s, day, k, excused) => (s.ex && excused(k)) || (s.tr && !!day.travel) || (s.nf && dateOf(k).getDay() === 5 && !day.travel);

  /* days: { يوم: { v, travel } } — excused(k): هل هو يوم عذر
   * cells: [{ k, state }] — on تمّ | off لم يتم | now اليوم | up قادم | out خارج الحساب */
  function progress(s, days, today, excused = _k => false) {
    const cells = [];
    let have = 0, avail = 0, left = 0;
    for (let i = 0; i < DAYS; i++) {
      const k = addDays(s.from, i), day = days[k] || { v: {} }, on = met(s, (day.v || {})[s.id]);
      const out = !on && outOn(s, day, k, excused);
      if (on) have++;
      if (!out) { avail++; if (!on && k >= today) left++; }
      cells.push({ k, state: on ? 'on' : out ? 'out' : k > today ? 'up' : k === today ? 'now' : 'off' });
    }
    const goal = avail >= span(s) ? s.goal : avail ? Math.max(1, Math.round(s.goal * avail / span(s))) : 0;
    return { cells, have, goal, avail, left, ended: today > end(s), done: goal > 0 && have >= goal, today: cells.find(c => c.k === today) || null };
  }

  /* ---------- التذكير ---------- */
  const line = p => `خطوتك هذا الأسبوع: ${num(p.have)} من ${num(p.goal)}.`;
  const canRemind = s => !!CARRIER[s.id] || !!s.slot;
  const remindText = s => (CARRIER[s.id] ? WHEN[s.id] || WHEN.dhuhr : `بعد ${Habits.SLOT_LABEL[s.slot]} بساعة`) + ' إن لم تسجّلها، لمدة الخطوة فقط';
  // أي تذكير يحملها اليوم: معرّفه، أو null (بلا تذكير، أو تمّت اليوم، أو اكتمل الهدف، أو يوم خارج الحساب)
  function carrier(s, p) {
    if (!s || !s.remind || !canRemind(s) || !p.today || p.today.state !== 'now' || p.done) return null;
    return CARRIER[s.id] || OWN;
  }
  const own = (s, p) => ({ id: OWN, tag: OWN, card: s.id, title: `خطوتك: ${s.name}`, body: `لم تسجّلها اليوم بعد. أنجزت ${num(p.have)} من ${num(p.goal)} حتى الآن.` });

  return { DAYS, OWN, num, of, clean, span, met, end, progress, line, canRemind, remindText, carrier, own };
})();
