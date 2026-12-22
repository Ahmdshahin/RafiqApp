'use strict';
/*
 * رفيق — «خطة الأسبوع»: كارت الخطوة في المؤشرات، ونافذة البدء، وعلامتها على البند في «اليوم»، وسطرها في التذكير.
 * - الاختيار في core/focus.js، والمتابعة والنصوص المشتركة مع الخادم في core/step.js. لا تغيّر النسبة ولا تسجّل شيئاً.
 * - تُحفظ في الإعدادات فتتزامن: S.settings.step (الخطوة)، و stepOff (لا اقتراح قبل هذا اليوم).
 *   الإلغاء بوضع null لا بالحذف: دمج الإعدادات يُبقي المفتاح الناقص (core/merge.js).
 * يعتمد على: app.js (S, view, render, esc, scoringCtx, statsPeriod, pk) و infra/store.js (save) و ui/common.js (drawSheet)
 *           و screens/stats.js (countWord, W_DAYS) و notify.js (maybeAskNotify, notifMutedText).
 */
const stUI = { open: false, list: [], pick: 0, goal: 1, remind: true, mode: '' };
const stNow = () => Step.clean(S.settings.step);
const stProgress = s => Step.progress(s, S.days, todayKey(), k => excuseInfo(k).on);
// acc: في موضع النصب («يومين»)
const stDaysOf = (n, acc) => (n === 1 ? (acc ? 'يوماً واحداً' : 'يوم واحد') : n === 2 && !acc ? 'يومان' : AR_NUM(countWord(n, W_DAYS)));
const stSet = patch => { S.settings = { ...S.settings, ...patch }; save(); };

/* ---------- الكارت في المؤشرات (الأسبوع الحالي) ---------- */
const stOf = x => Step.of(scoringCtx(), BY_ID[x.id]);
function stReason(x) {
  const n = Step.num(x.n);
  if (x.why === 'none') return `لم تُسجَّل ${stDaysOf(x.bad, true)} من ${n}`;
  if (x.why === 'qada') return `قضاءً ${stDaysOf(x.bad, true)} من ${n}`;
  return `${x.had ? `${stDaysOf(x.had)} من ${n}` : 'لم يُسجَّل في أي يوم'}${x.why === 'drop' ? `، وكانت ${Step.num(x.was)}` : ''}`;
}
const ST_CELL = { on: ['✓', 'تمّ'], off: ['–', 'لم يتم'], now: ['', 'اليوم'], up: ['', 'قادم'], out: ['×', 'خارج الحساب'] };
function stWeekHTML(p) {
  return `<div class="st-week" role="group" aria-label="أيام الخطوة">${p.cells.map(c => {
    const [mark, label] = ST_CELL[c.state], today = c.k === todayKey();
    return `<div><i class="${c.state}${today ? ' today' : ''}" role="img" aria-label="${WD_LONG[dateOf(c.k).getDay()]}: ${label}">${mark}</i>${WD_SHORT[dateOf(c.k).getDay()]}</div>`;
  }).join('')}</div>`;
}
function stepCardHTML() {
  const card = inner => `<div class="panel st-card" id="stepCard">${inner}</div>`;
  const s = stNow();
  if (!s) {
    if (S.settings.stepOff && todayKey() < S.settings.stepOff) return '';
    const list = Focus.suggest(scoringCtx()), x = list[0];
    if (!x) return '';
    const st = stOf(x);
    return card(`<h3>خطوة لأسبوعك</h3><p class="note">الأسبوع الماضي: ${stReason(x)}.</p>
      <div class="st-goal">${esc(st.name)}، ${stDaysOf(x.goal, true)} من ${Step.num(Step.span(st))}</div>
      <p class="note">${x.had ? `كانت ${Step.num(x.had)}، ونزيدها ${stDaysOf(x.goal - x.had, true)} فقط.` : 'بداية صغيرة، والقليل الدائم خير.'}</p>
      <button class="primary" data-st="open">ابدأ الخطوة</button>
      <div class="st-links">${list.length > 1 ? '<button class="link-btn" data-st="open">اقتراح آخر</button>' : ''}<button class="link-btn quiet" data-st="skip">ليس هذا الأسبوع</button></div>
      <p class="note">الاقتراح يُحسب على جهازك من سجلّك أنت.</p>`);
  }
  const p = stProgress(s);
  if (!p.ended) {
    return card(`<h3>خطوتك هذا الأسبوع</h3><div class="st-goal">${esc(s.name)}</div>
      <p class="note">${!p.goal ? 'أيام عذر، لا تُحسب.' : `${p.have ? `<b class="st-n">${Step.num(p.have)}</b> من ${Step.num(p.goal)}` : `الهدف ${stDaysOf(p.goal)}`}${p.done ? ' · أتممتها، تقبّل الله منك' : p.left ? ` · باقٍ ${stDaysOf(p.left)}` : ''}`}</p>
      ${stWeekHTML(p)}
      <div class="st-links"><button class="link-btn" data-st="edit">تعديل</button><button class="link-btn quiet" data-st="stop">إنهاء الخطوة</button></div>`);
  }
  if (!p.goal) return card(`<h3>خطوتك</h3><p class="note">كانت أيام عذر، فلم تُحسب «${esc(s.name)}».</p>
    <div class="st-links"><button class="link-btn" data-st="again">ابدأها الآن</button><button class="link-btn quiet" data-st="enough">يكفي الآن</button></div>`);
  const more = p.have - s.had;
  return card(`<h3>${p.done ? 'أتممت خطوتك' : 'خطوة الأسبوع الماضي'}</h3><div class="st-goal">${esc(s.name)}: ${stDaysOf(p.have)} من ${Step.num(p.done ? p.avail : p.goal)}</div>
    <p class="note">${p.done ? `${more > 0 ? `الأسبوع الذي قبله كانت ${Step.num(s.had)}. ` : ''}تقبّل الله منك.` : `${more > 0 ? `${stDaysOf(more)} أكثر من الأسبوع الذي قبله. ` : ''}القليل الدائم خير.`}</p>
    ${stWeekHTML(p)}
    <button class="primary" data-st="again">${p.done ? 'ثبّتها أسبوعاً آخر' : 'نعيدها هذا الأسبوع'}</button>
    <div class="st-links"><button class="link-btn" data-st="${p.done ? 'next' : 'light'}">${p.done ? 'خطوة جديدة' : 'خطوة أخفّ'}</button><button class="link-btn quiet" data-st="enough">يكفي الآن</button></div>`);
}

/* ---------- علامة على البند في «اليوم» ---------- */
function stepTagHTML(id, k) {
  const s = stNow();
  if (!s || s.id !== id || k < s.from || k > Step.end(s)) return '';
  const p = stProgress(s);
  return p.goal ? `<span class="st-tag" data-st="go">${p.have ? `خطوتك · ${Step.num(p.have)} من ${Step.num(p.goal)}` : 'خطوتك هذا الأسبوع'}</span>` : '';
}

/* ---------- نافذة البدء والتعديل ---------- */
// mode: '' اقتراحات | 'edit' تعديل الجارية | 'light' البند نفسه بهدف أقل
function stOpen(mode) {
  const s = stNow();
  if (mode && s) {
    const have = stProgress(s).have;
    Object.assign(stUI, { open: true, mode, list: [], remind: s.remind, goal: mode === 'light' ? Math.max(1, Math.min(have, s.goal - 1)) : s.goal });
  } else {
    // بعد خطوة منتهية: اقتراح غيرها (وللبند نفسه «ثبّتها»)، ولا تُمسح نتيجتها قبل أن يبدأ أخرى
    const list = Focus.suggest(scoringCtx()).filter(x => !s || x.id !== s.id);
    if (!list.length) { toast('لا شيء يحتاج خطوة الآن، ثبّتك الله'); return; }
    Object.assign(stUI, { open: true, mode: '', list, pick: 0, goal: list[0].goal, remind: true });
  }
  stDraw();
}
function stClose() { if (stUI.open) { stUI.open = false; stDraw(); } }
const stChosen = () => (stUI.mode ? stNow() : stOf(stUI.list[stUI.pick]));
function stDraw() { drawSheet('stHost', 'step', stUI.open ? stSheetHTML() : '', { cls: 'st-sheet', labelledby: 'stT', close: 'data-st="close"' }); }
function stSheetHTML() {
  const s = stChosen(), from = stUI.mode === 'edit' ? s.from : todayKey(), max = Step.span(s), can = Step.canRemind(s);
  const range = `من ${WD_LONG[dateOf(from).getDay()]} ${fmt(FMT_SHORT, from)} إلى ${WD_LONG[dateOf(Step.end({ from })).getDay()]} ${fmt(FMT_SHORT, Step.end({ from }))}`;
  const muted = stUI.remind ? notifMutedText() : '';
  return `<h3 id="stT">${stUI.mode ? esc(s.name) : 'خطوتك لسبعة أيام'}</h3>
    ${stUI.mode ? '' : `<div role="radiogroup" aria-label="الخطوة">${stUI.list.map((x, i) => `<button class="st-opt" role="radio" aria-checked="${i === stUI.pick}" data-st="pick" data-i="${i}">
      <i aria-hidden="true"></i><span>${esc(stOf(x).name)}<small>${stReason(x)}</small></span></button>`).join('')}</div>`}
    <div class="field-row"><span>كم يوماً؟<small>${AR_NUM(range)}</small></span>
      <div class="stepper"><output>${Step.num(stUI.goal)}</output><div class="pill"><button data-st="n" data-n="-1" aria-label="أقل" ${stUI.goal <= 1 ? 'disabled' : ''}>−</button><button data-st="n" data-n="1" aria-label="أكثر" ${stUI.goal >= max ? 'disabled' : ''}>+</button></div></div></div>
    ${can ? `<label class="check-row"><span>ذكّرني<small>${Step.remindText(s)}${muted ? `. ${muted}` : ''}</small></span>
      <span class="switch"><input type="checkbox" id="stRemind" ${stUI.remind ? 'checked' : ''}><i></i></span></label>` : ''}
    <button class="primary" data-st="save">${stUI.mode === 'edit' ? 'حفظ' : 'ابدأ'}</button><button class="btn-ghost" data-st="close">إلغاء</button>`;
}
function stSave() {
  const s = stChosen();
  if (!s) { stClose(); return; }
  const edit = stUI.mode === 'edit', had = edit ? s.had : stUI.mode ? stProgress(s).have : stUI.list[stUI.pick].had, remind = stUI.remind && Step.canRemind(s);
  stSet({ step: { ...s, goal: stUI.goal, had, from: edit ? s.from : todayKey(), remind }, stepOff: null });
  toast(edit ? 'حُفظ التعديل' : 'بدأت خطوتك، أعانك الله');
  stClose(); render();
  if (remind) maybeAskNotify();
}

/* ---------- التفاعل ---------- */
function stAct(el) {
  const s = stNow(), next = shiftPeriod('week', periodStart('week', todayKey()), 1);
  switch (el.dataset.st) {
    case 'open': stOpen(''); return;
    case 'edit': stOpen('edit'); return;
    case 'close': stClose(); return;
    case 'save': stSave(); return;
    case 'pick': stUI.pick = +el.dataset.i; stUI.goal = stUI.list[stUI.pick].goal; stDraw(); return;
    case 'n': stUI.goal = Math.max(1, Math.min(Step.span(stChosen()), stUI.goal + +el.dataset.n)); stDraw(); return;
    case 'skip': stSet({ stepOff: next }); toast('نقترح عليك من السبت القادم'); break;
    case 'stop': if (!confirm('إنهاء الخطوة؟ سجلّك في «اليوم» لا يتغيّر.')) return; stSet({ step: null, stepOff: next }); break;
    case 'enough': stSet({ step: null, stepOff: next }); break;
    case 'again': if (s) { const p = stProgress(s); stSet({ step: { ...s, had: p.goal ? p.have : s.had, from: todayKey() } }); toast('بدأت خطوتك، أعانك الله'); } break;
    case 'next': stOpen(''); return;
    case 'light': stOpen('light'); return;
    case 'go':
      view = 'stats'; statsPeriod = 'week'; pk = periodStart('week', todayKey());
      render(); { const c = document.getElementById('stepCard'); if (c) c.scrollIntoView({ block: 'center' }); }
      return;
    default: return;
  }
  render();
}
// في مرحلة الالتقاط: العلامة داخل زر البند، فلا تسجّله الضغطة عليها
document.addEventListener('click', e => {
  const el = e.target.closest && e.target.closest('[data-st]');
  if (!el) return;
  if (el.dataset.st === 'go') { e.stopPropagation(); e.preventDefault(); }
  stAct(el);
}, true);
document.addEventListener('change', e => { if (e.target.id === 'stRemind') { stUI.remind = e.target.checked; stDraw(); } });
document.addEventListener('keydown', e => { if (e.key === 'Escape') stClose(); });

/* ---------- التذكير والتطبيق مفتوح ---------- */
// { id: التذكير الذي يحمل الخطوة اليوم، line: سطرها، slot/own: تذكيرها الخاص } أو null
function stepReminder() {
  const s = stNow(), p = s && stProgress(s), k = todayKey(), it = s && BY_ID[s.id];
  const id = it && counts(it, k, getDay(k)) && Step.carrier(s, p);
  return id ? { id, line: Step.line(p), slot: s.slot, own: Step.own(s, p) } : null;
}
