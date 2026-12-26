'use strict';
/*
 * رفيق — القاعدة النورانية: دروسها ومقاطع كلماتها وتقدّم المتعلّم (دوال خالصة، بلا DOM ولا تخزين).
 * - المحتوى في data/noorania.json: 17 قسماً بترتيب كراسة التسجيل، وكل مقطع صوته «القسم-الرقم» مثل 04-012.
 * - الدرس يُبنى منها: مجموعات، ولكل مجموعة أشكالها v: [{ t النص، clip صوته، spell تهجّيه (أصوات متتابعة) }].
 * - التقدّم: { m: { 'درس-مجموعة': [1 أتقنه | 2 يحتاج مراجعة | 0، وقتها] }, at: [درس، مجموعة، وقته] } — والأحدث لكل مجموعة يفوز عند الدمج.
 */
const Noorania = (() => {
  const STAGES = ['الحروف', 'الحركات', 'المدّ', 'السكون والشدّة'];
  const LESSONS = [
    ['حروف الهجاء المفردة', 0, '29 حرفاً، كلٌّ باسمه'], ['الحروف المركّبة', 0, 'الحرف في أول الكلمة ووسطها وآخرها'], ['الحروف المقطّعة', 0, 'فواتح السور، حرفاً حرفاً'],
    ['الحركات', 1, 'الفتحة والكسرة والضمة'], ['التنوين', 1, 'الفتحتان والكسرتان والضمتان'], ['تدريبات على الحركات والتنوين', 1, 'كلمات من القرآن'],
    ['الألف والياء والواو الصغيرة', 2, 'علامات المدّ في رسم المصحف'], ['حروف المدّ واللين', 2, 'الألف والواو والياء'], ['تدريبات على ما سبق', 2, 'كلمات من القرآن'],
    ['السكون', 3, 'الحرف الساكن مع ما قبله'], ['تدريبات على السكون', 3, 'كلمات من القرآن'], ['الشدّة', 3, 'الحرف المضعّف'], ['تدريبات على الشدّة', 3, 'كلمات من القرآن'],
    ['الشدّة والسكون', 3, 'كلمات من القرآن'], ['شدّتان في كلمة', 3, 'كلمات من القرآن'], ['الشدّة بعد حرف مدّ', 3, 'كلمات من القرآن'], ['تدريبات عامة', 3, 'آيات قصيرة'],
  ].map(([name, stage, sub], i) => ({ n: i + 1, name, stage, sub, size: [29, 39, 14, 28, 28, 12, 28, 28, 12, 25, 12, 27, 12, 12, 12, 12, 8][i] }));   // size: مجموعاته، ليُحسب التقدّم قبل تحميل المحتوى
  const WORDS = { 6: '10', 9: '11', 11: '12', 13: '13', 14: '14', 15: '15', 16: '16' };   // درس ← قسم كلماته
  const HEAVY = 'خصضغطقظ', NO_JOIN = 'ادذرزو';
  const clip = (file, i) => `${file}-${String(i + 1).padStart(3, '0')}`;

  /* ---------- مقاطع الكلمة: جَنَّةٌ ← جَنْ · نَ · ةٌ ---------- */
  const STD = { '\u0657': '\u064b', '\u065e': '\u064c', '\u0656': '\u064d', '\u06e1': '\u0652' };   // رسم المصحف ← الرسم المعتاد
  function syllables(word) {
    const out = [];
    for (const [, c, raw] of word.matchAll(/([ء-يٱ])([^ء-يٱ]*)/g)) {
      const m = raw.replace(/[\u0656\u0657\u065e\u06e1]/g, x => STD[x]), shadda = m.includes('\u0651'), marks = m.replace('\u0651', '');
      if (shadda && out.length) out[out.length - 1] += c + '\u0652';
      if (/[\u064b-\u0650]/.test(marks) || !out.length) out.push(c + marks);
      else out[out.length - 1] += c + marks;
    }
    return out;
  }

  /* ---------- الدروس ---------- */
  function lessons(data) {
    const sec = Object.fromEntries(data.sections.map(s => [s.file, s.items]));
    const names = sec['01'], letters = names.map(x => x[0].replace('ـ', ''));
    const nameClip = c => clip('01', letters.indexOf(/[أإؤئء]/.test(c) ? 'ء' : c));
    const one = file => sec[file].map(([t, sub], i) => ({ g: t, sub, v: [{ t, clip: clip(file, i) }] }));
    const cons = [...'ءبتثجحخدذرزسشصضطظعغفقكلمنهوي'];   // ترتيب الأقسام 04–07 في الكراسة
    // per: كم شكلاً لكل حرف — term: رقم أول كلمة تهجٍّ (03) تُركّب معه، أو null
    const by = (file, per, term = null, form = null) => cons.map((c, i) => ({ g: c, name: names[letters.indexOf(c)][1], v: Array.from({ length: per }, (_, j) => {
      const at = i * per + j, id = clip(file, at);
      return { t: form ? form(c, j) : sec[file][at][0], clip: id, ...(term === null ? {} : { spell: [nameClip(c), clip('03', term + j), id], say: `${names[letters.indexOf(c)][1]} ${sec['03'][term + j][0]}` }) };
    }) }));
    const joined = c => (NO_JOIN.includes(c) ? [c, 'ـ' + c, 'ـ' + c] : [c + 'ـ', 'ـ' + c + 'ـ', 'ـ' + c]);
    const skeleton = w => w.replace(/[^ء-ي]/g, '');
    const words = file => sec[file].map(([t, sub], i) => ({ g: t, sub, quran: true, syl: syllables(t), v: [{ t, clip: clip(file, i) }] }));
    const small = (c, j) => c + ['\u064e\u0670', '\u0650\u06e6', '\u064f\u06e5'][j];
    const made = {
      1: () => names.map(([t, name], i) => ({ g: t, name, heavy: HEAVY.includes(t), v: [{ t, clip: clip('01', i) }] })),
      2: () => [...letters.filter(c => c !== 'ء').map(c => ({ g: c, name: names[letters.indexOf(c)][1], forms: joined(c), v: [{ t: c, clip: nameClip(c) }] })),
        ...sec['10'].map(([t]) => skeleton(t)).filter(w => !/[ةىا]/.test(w)).map(w => ({ g: w, name: [...w].map(c => names[letters.indexOf(/[أإؤئء]/.test(c) ? 'ء' : c)][1]).join('، '), v: [{ t: w, spell: [...w].map(nameClip) }] }))],
      3: () => one('02').map(g => ({ ...g, quran: true })),
      4: () => by('04', 3, 0), 5: () => by('05', 3, 3),
      7: () => by('06', 3, null, small).map(g => ({ ...g, quran: true })),
      8: () => { const lin = by('07', 2); return by('06', 3).map((g, i) => ({ ...g, v: [...g.v, ...lin[i].v] })); },
      10: () => one('08'), 12: () => one('09'), 17: () => one('17').map(g => ({ ...g, quran: true, aya: true })),
    };
    return LESSONS.map(l => ({ ...l, groups: WORDS[l.n] ? words(WORDS[l.n]) : made[l.n]() }));
  }
  // كل الأصوات المطلوبة (لفحص الاكتمال)
  const clips = data => data.sections.flatMap(s => s.items.map((_, i) => clip(s.file, i)));

  /* ---------- التقدّم ---------- */
  function clean(d) {
    const m = {};
    for (const [k, v] of Object.entries((d && typeof d === 'object' && d.m) || {})) if (/^\d{1,2}-\d{1,2}$/.test(k) && Array.isArray(v) && [0, 1, 2].includes(v[0]) && Number(v[1]) > 0) m[k] = [v[0], Number(v[1])];
    const a = d && d.at, at = Array.isArray(a) && a.length === 3 && a.every(Number.isInteger) && a[0] >= 1 && a[0] <= LESSONS.length && a[1] >= 0 ? a : null;
    return { m: Object.fromEntries(Object.keys(m).sort().map(k => [k, m[k]])), at };
  }
  function merge(a, b) {
    const x = clean(a), y = clean(b), m = { ...x.m };
    for (const [k, v] of Object.entries(y.m)) if (!m[k] || v[1] > m[k][1]) m[k] = v;
    return clean({ m, at: !x.at ? y.at : !y.at || x.at[2] >= y.at[2] ? x.at : y.at });
  }
  const mark = (d, lesson, group, state, now) => clean({ ...d, m: { ...d.m, [`${lesson}-${group}`]: [state, now] } });
  const state = (d, lesson, group) => (d.m[`${lesson}-${group}`] || [0])[0];
  function tally(d, l) {
    let done = 0, review = 0;
    for (let i = 0; i < l.size; i++) { const s = state(d, l.n, i); if (s === 1) done++; else if (s === 2) review++; }
    return { done, review, total: l.size, full: done === l.size };
  }

  // سؤال «اختبرني»: صوت وأربعة أشكال من الدرس نفسه. rnd: عشوائي 0..1
  function question(l, rnd) {
    const all = l.groups.flatMap((g, i) => g.v.filter(v => v.clip).map(v => ({ t: v.t, clip: v.clip, g: i, quran: !!g.quran })));
    const seen = new Set(), pool = all.filter(x => !seen.has(x.t) && seen.add(x.t));
    if (pool.length < 4) return null;
    const pick = () => pool.splice(Math.floor(rnd() * pool.length), 1)[0], right = pick(), opts = [right, pick(), pick(), pick()];
    for (let i = 3; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [opts[i], opts[j]] = [opts[j], opts[i]]; }
    return { right, opts };
  }
  return { STAGES, LESSONS, syllables, lessons, clips, clean, merge, mark, state, tally, question };
})();
