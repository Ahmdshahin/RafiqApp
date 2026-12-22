'use strict';
/*
 * رفيق — «عاداتي»: قسمها في شاشة «اليوم»، ونوافذ الإضافة والسجل والقائمة، وتذكيرها والتطبيق مفتوح.
 * - المنطق والنصوص في core/habits.js. تعريف العادات يُحفظ في rafiq.habits.<id> ويُزامَن عبر infra/toolsync.js،
 *   وتسجيل كل يوم في سجل اليوم نفسه (setVal) فيتزامن معه. لا تدخل في نسبة اليوم.
 * - من أغلق القسم قبل أن يضيف شيئاً (S.settings.habitsOff) يجده في الإعدادات ← البنود المستهدفة.
 * يعتمد على: app.js (S, cur, view, render, esc, toast, haptic, fmt, TICK) و infra/store.js و infra/toolsync.js و sync.js
 *           و notify.js (maybeAskNotify, notifPermission) و ui/common.js (AR_NUM). النوافذ بأصناف .ts-sheet.
 */
const HB_IDEAS = [
  { name: 'أتصل بأمي', f: 'week', n: 1 }, { name: 'أزور جدّتي', f: 'month', n: 2 },
  { name: 'أمشي نصف ساعة', f: 'day' }, { name: 'أحفظ نصف صفحة', f: 'day' },
];
const HB_FREQ = [['day', 'كل يوم'], ['days', 'أيام محددة'], ['week', 'مرات في الأسبوع'], ['month', 'مرات في الشهر']];
const hbUI = { sheet: null, id: null, form: null };   // sheet: null | 'form' | 'one' | 'all'

/* ---------- الحفظ ---------- */
const hbKey = () => 'rafiq.habits.' + (S.session ? S.session.user.id : 'anon');
function hbDoc() { let d = null; try { d = JSON.parse(localStorage.getItem(hbKey())); } catch (e) { d = null; } return Habits.clean(d); }
const hbFind = id => Habits.live(hbDoc()).find(h => h.id === id) || null;
const hbActive = () => Habits.live(hbDoc()).filter(h => !Habits.paused(h)).length;
function hbPut(h) {
  const doc = hbDoc(), i = doc.list.findIndex(x => x.id === h.id), next = { ...h, u: Date.now() };
  if (i < 0) doc.list.push(next); else doc.list[i] = next;
  try { localStorage.setItem(hbKey(), JSON.stringify(Habits.clean(doc))); } catch (e) { toast('تعذّر الحفظ على هذا الجهاز'); return false; }
  ToolSync.touch('habits');
  if (S.session) Sync.schedule();   // التذكير يحسبه الخادم، فلا ننتظر المزامنة التالية
  return true;
}
function hbLog(id, k) {
  const key = Habits.key(id), on = !!getDay(k).v[key];
  setVal(k, key, on ? null : 1);
  return !on;
}
function hbDelete(id) {
  if (!hbPut({ id, del: true })) return;
  const key = Habits.key(id);
  for (const k of Object.keys(S.days)) if (S.days[k].v && S.days[k].v[key]) { delete S.days[k].v[key]; markDirty(k); }
  save();
}

/* ---------- قسم «اليوم» ---------- */
function hbSubText(h, st, k) {
  if (!Habits.periodic(h)) return Habits.freqText(h);
  const wk = h.f === 'week', now = k === todayKey();
  const when = wk ? (now ? 'هذا الأسبوع' : 'ذلك الأسبوع') : (now ? 'هذا الشهر' : 'ذلك الشهر');
  const last = st.last && st.last !== k ? ` · آخرها ${AR_NUM(fmt(FMT_SHORT, st.last))}` : '';
  if (h.n === 1) return st.full ? `تمّت ${when}${last}` : `${Habits.freqText(h)} · لم تتم بعد`;
  return `${when}: ${Habits.num(st.have)} من ${Habits.num(h.n)}${last}`;
}
function hbRowHTML(h, k) {
  const st = Habits.state(h, S.days, k), part = !st.logged && Habits.periodic(h) && st.have > 0;
  const pct = Math.min(100, Math.round(st.have / st.need * 100));
  return `<div class="card hb-row${st.logged ? ' done' : ''}" id="card-habit:${h.id}">
    <button class="hb-name" data-hb="one" data-id="${h.id}" aria-label="${esc(h.name)}: السجل"><span class="name">${esc(h.name)}<span class="sub">${hbSubText(h, st, k)}</span></span></button>
    <button class="hb-tick" data-hb="log" data-id="${h.id}" aria-pressed="${st.logged}" aria-label="تسجيل ${esc(h.name)}">${part
      ? `<span class="hb-part" style="--p:${pct}%"><i>${Habits.num(st.have)}</i></span>` : `<span class="tick">${TICK}</span>`}</button></div>`;
}
function habitsHTML(k) {
  const doc = hbDoc(), all = Habits.live(doc), today = k === todayKey();
  if (!all.length) {
    if (!today || S.settings.habitsOff) return '';
    return `<section class="section" id="card-habits"><div class="section-head"><h2>عاداتي</h2><button class="link-btn" data-hb="off">إغلاق</button></div>
      <div class="cards hb-first"><b>عادة تحب أن تداوم عليها؟</b>
        <p>أضف ما يخصّك أنت: كل يوم، أو يوماً في الأسبوع، أو مرات في الشهر. لا تدخل في نسبة يومك.</p>
        <div class="hb-ideas">${HB_IDEAS.map((x, i) => `<button class="chip" data-hb="idea" data-i="${i}">${x.name}</button>`).join('')}</div>
        <button class="link-btn" data-hb="new">+ عادة جديدة</button></div></section>`;
  }
  const hs = Habits.forDay(doc, S.days, k);
  if (!hs.length && !today) return '';
  return `<section class="section" id="card-habits"><div class="section-head"><h2>عاداتي<span class="hint">لا تدخل في النسبة</span></h2></div>
    <div class="cards">${hs.map(h => hbRowHTML(h, k)).join('')}
      <div class="card hb-foot"><button class="link-btn" data-hb="new">+ عادة جديدة</button><button class="link-btn" data-hb="all">كل العادات ‹</button></div></div></section>`;
}
// صف في الإعدادات ← البنود المستهدفة
function habitsSettingsRow() {
  const n = hbActive();
  return `<div class="set-group"><div class="field-row"><span>عاداتي<small>عادات تكتبها بنفسك، لا تدخل في النسبة</small></span>
    <button class="btn" data-hb="${Habits.live(hbDoc()).length ? 'all' : 'new'}">${n ? `${Habits.num(n)} · فتح` : 'إضافة'}</button></div></div>`;
}

/* ---------- النوافذ ---------- */
function hbOpen(sheet, id = null) { Object.assign(hbUI, { sheet, id }); hbDraw(); }
function hbClose() { if (!hbUI.sheet) return; Object.assign(hbUI, { sheet: null, id: null, form: null }); hbDraw(); }
function hbDraw() {
  let host = document.getElementById('hbHost');
  if (!host) { host = document.createElement('div'); host.id = 'hbHost'; document.body.appendChild(host); }
  const old = host.querySelector('.ts-sheet'), top = old && old.dataset.s === hbUI.sheet ? old.scrollTop : 0;
  const body = { form: hbFormHTML, one: hbOneHTML, all: hbAllHTML }[hbUI.sheet];
  const html = body ? body() : '';
  host.innerHTML = html ? `<div class="ts-dim" data-hb="close"></div>
    <div class="ts-sheet hb-sheet" data-s="${hbUI.sheet}" role="dialog" aria-modal="true" aria-labelledby="hbT"><span class="ts-grab" aria-hidden="true"></span>${html}</div>` : '';
  const el = host.querySelector('.ts-sheet');
  if (el) { if (old) el.style.animation = 'none'; el.scrollTop = top; }
}
const hbChips = (items, on, act) => items.map(([v, l]) => `<button class="chip" data-hb="${act}" data-val="${v}" aria-pressed="${on(v)}">${l}</button>`).join('');

function hbEdit(h, idea) {
  if (!h && hbActive() >= Habits.MAX) { toast(`حتى ${Habits.num(Habits.MAX)} عادات نشطة. أوقف واحدة أو احذفها أولاً`); return; }
  hbUI.form = h ? { ...h, d: [...h.d] } : { id: null, name: '', f: 'day', d: [], n: 1, r: '', hide: false, ...idea };
  hbOpen('form', h ? h.id : null);
  if (!h && !idea) { const el = document.getElementById('hbName'); if (el) el.focus(); }
}
const hbValid = () => !!hbUI.form.name.trim() && (hbUI.form.f !== 'days' || hbUI.form.d.length > 0);
function hbFormHTML() {
  const x = hbUI.form, month = x.f === 'month';
  const remind = [['', 'بلا تذكير'], ...(month ? [['end', 'قرب نهاية الشهر']] : Habits.SLOTS.map(s => [s, `بعد ${Habits.SLOT_LABEL[s]}`]))];
  const muted = S.settings.notify.level === 'off' ? 'التذكيرات متوقفة من الإعدادات ← التنبيهات.'
    : notifPermission() === 'denied' ? 'التنبيهات مرفوضة من المتصفح، فيظهر التذكير والتطبيق مفتوح فقط.' : '';
  const shape = { f: x.f, n: x.n, r: x.r, d: x.d };
  return `<h3 id="hbT">${x.id ? 'تعديل العادة' : 'عادة جديدة'}</h3>
    <p class="ts-mine-lb">العادة</p>
    <input id="hbName" class="text-input" maxlength="${Habits.NAME_LEN}" placeholder="مثل: أتصل بأمي" aria-label="اسم العادة" autocomplete="off" value="${esc(x.name)}">
    <p class="ts-mine-lb">كم مرة؟</p>
    <div class="ts-chips ts-wrap" role="group" aria-label="كم مرة">${hbChips(HB_FREQ, v => v === x.f, 'freq')}</div>
    ${x.f === 'days' ? `<div class="hb-days" role="group" aria-label="الأيام">${Habits.WD_ORDER.map(d => `<button data-hb="wd" data-val="${d}" aria-pressed="${x.d.includes(d)}">${Habits.WD[d].replace(/^ال/, '')}</button>`).join('')}</div>` : ''}
    ${Habits.MAX_N[x.f] ? `<div class="hb-n"><span>${Habits.freqText(shape)}${month ? ' الميلادي' : '، من السبت إلى الجمعة'}</span>
      <div class="stepper"><output>${Habits.num(x.n)}</output><div class="pill"><button data-hb="n" data-val="-1" aria-label="أقل" ${x.n <= 1 ? 'disabled' : ''}>−</button><button data-hb="n" data-val="1" aria-label="أكثر" ${x.n >= Habits.MAX_N[x.f] ? 'disabled' : ''}>+</button></div></div></div>` : ''}
    <p class="ts-mine-lb">ذكّرني</p>
    <div class="ts-chips ts-wrap" role="group" aria-label="التذكير">${hbChips(remind, v => v === x.r, 'remind')}</div>
    ${x.r ? `<p>${x.f === 'days' && !x.d.length ? '' : `${Habits.remindText(shape)}. `}${muted}</p>
      <label class="check-row hb-hide"><span>إخفاء الاسم في التنبيه<small>يظهر «عادة من عاداتك» على شاشة القفل</small></span>
        <span class="switch"><input type="checkbox" id="hbHide" ${x.hide ? 'checked' : ''}><i></i></span></label>` : ''}
    <button class="primary" data-hb="save" ${hbValid() ? '' : 'disabled'}>حفظ</button>
    <button class="btn-ghost" data-hb="close">إلغاء</button>`;
}
function hbSave() {
  const x = hbUI.form;
  if (!x || !hbValid()) return;
  const isNew = !x.id;
  const h = Habits.clean({ list: [{ off: [], from: todayKey(), ...x, id: x.id || Date.now().toString(36) + Math.random().toString(36).slice(2, 6).padEnd(4, '0') }] }).list[0];
  if (!h || !hbPut(h)) return;
  if (isNew && S.settings.habitsOff) { S.settings = { ...S.settings, habitsOff: null }; save(); }
  hbUI.form = null;
  if (isNew) hbClose(); else hbOpen('one', h.id);
  toast(isNew ? 'أُضيفت إلى عاداتك' : 'حُفظ التعديل');
  render();
  if (h.r) maybeAskNotify();
}

const HB_UNIT = { day: ['يوماً', 'الأيام'], days: ['مرة', 'الأيام'], week: ['أسبوعاً', 'الأسابيع'], month: ['شهراً', 'الشهور'] };
const HB_STATE = { on: ['✓', 'تمّت'], off: ['–', 'لم تتم'], now: ['الآن', 'لم ينتهِ بعد'], pre: ['', 'قبل أن تبدأ'], pause: ['‖', 'موقوفة'] };
function hbOneHTML() {
  const h = hbFind(hbUI.id);
  if (!h) return '';
  const r = Habits.history(h, S.days, todayKey()), stop = Habits.paused(h);
  const cells = r.cells.map(c => {
    const [mark, label] = HB_STATE[c.state], some = Habits.periodic(h) && c.have && c.state !== 'on';
    return `<span class="${c.state}" role="img" aria-label="${esc(fmt(FMT_SHORT, c.s))}: ${label}">${some ? Habits.num(c.have) : mark}</span>`;
  }).join('');
  return `<h3 id="hbT">${esc(h.name)}</h3>
    <p>${r.of ? `تمّت ${Habits.num(r.done)} من ${Habits.num(r.of)} · آخر ${Habits.num(r.cells.length)} ${HB_UNIT[h.f][0]}` : 'يظهر سجلّها هنا مع الأيام.'}</p>
    <div class="hb-hist${h.f === 'day' ? ' d7' : ''}" role="group" aria-label="${HB_UNIT[h.f][1]}">${cells}</div>
    <p class="hb-key">من الأقدم إلى الأحدث. المنقّط قبل أن تبدأ.</p>
    <div class="set-group">
      <div class="field-row"><span>التكرار<small>${Habits.freqText(h)}</small></span><button class="link-btn" data-hb="edit">تعديل</button></div>
      <div class="field-row"><span>التذكير<small>${Habits.remindText(h)}</small></span></div>
      <div class="field-row"><span>${stop ? 'موقوفة الآن' : 'إيقاف مؤقت'}<small>${stop ? 'لا تظهر في «اليوم»، وسجلّها محفوظ' : 'تختفي من «اليوم» ويبقى سجلّها'}</small></span><button class="link-btn" data-hb="pause">${stop ? 'استئناف' : 'إيقاف'}</button></div>
    </div>
    <button class="btn-ghost hb-del" data-hb="del">حذف العادة وسجلّها</button>
    <button class="btn-ghost" data-hb="close">إغلاق</button>`;
}
function hbAllHTML() {
  const hs = Habits.live(hbDoc());
  return `<h3 id="hbT">كل العادات</h3><p>${Habits.num(hbActive())} من ${Habits.num(Habits.MAX)} نشطة</p>
    <div class="set-group">${hs.map(h => `<button class="field-row hb-all" data-hb="one" data-id="${h.id}"><span>${esc(h.name)}<small>${Habits.freqText(h)}${Habits.paused(h) ? ' · موقوفة' : ''}</small></span><i aria-hidden="true">‹</i></button>`).join('')}</div>
    <button class="primary" data-hb="new">+ عادة جديدة</button><button class="btn-ghost" data-hb="close">إغلاق</button>`;
}

/* ---------- التفاعل ---------- */
function hbAct(el) {
  const x = hbUI.form, val = el.dataset.val, id = el.dataset.id;
  switch (el.dataset.hb) {
    case 'close': hbClose(); return;
    case 'off': S.settings = { ...S.settings, habitsOff: true }; save(); render(); toast('تجدها في الإعدادات ← البنود المستهدفة'); return;
    case 'new': hbEdit(null); return;
    case 'idea': hbEdit(null, HB_IDEAS[+el.dataset.i]); return;
    case 'edit': hbEdit(hbFind(hbUI.id)); return;
    case 'all': case 'one': hbOpen(el.dataset.hb, id || null); return;
    case 'log': hbLog(id, cur); haptic(); render(); return;
    case 'save': hbSave(); return;
    case 'freq':
      if ((val === 'month') !== (x.f === 'month')) x.r = '';   // تذكير الشهر غير تذكير الصلاة
      x.f = val; x.n = Math.min(x.n, Habits.MAX_N[val] || 1); break;
    case 'wd': x.d = x.d.includes(+val) ? x.d.filter(d => d !== +val) : Habits.WD_ORDER.filter(d => d === +val || x.d.includes(d)); break;
    case 'n': x.n = Math.max(1, Math.min(Habits.MAX_N[x.f], x.n + +val)); break;
    case 'remind': x.r = val; break;
    case 'pause': {
      const h = hbFind(hbUI.id);
      if (!h) return;
      const stop = Habits.paused(h);
      if (stop && hbActive() >= Habits.MAX) { toast(`حتى ${Habits.num(Habits.MAX)} عادات نشطة`); return; }
      if (hbPut(stop ? Habits.resume(h, todayKey()) : Habits.pause(h, todayKey()))) { toast(stop ? 'عادت إلى يومك' : 'أُوقفت مؤقتاً'); render(); }
      break;
    }
    case 'del': {
      const h = hbFind(hbUI.id);
      if (!h || !confirm(`حذف «${h.name}» وسجلّها كله؟ لا يمكن التراجع.`)) return;
      hbDelete(h.id); hbClose(); render(); toast('حُذفت العادة');
      return;
    }
    default: return;
  }
  hbDraw();
}
document.addEventListener('click', e => { const el = e.target.closest && e.target.closest('[data-hb]'); if (el) hbAct(el); });
document.addEventListener('input', e => {
  if (e.target.id !== 'hbName' || !hbUI.form) return;
  hbUI.form.name = e.target.value;
  document.querySelector('#hbHost [data-hb="save"]').disabled = !hbValid();
});
document.addEventListener('change', e => { if (e.target.id === 'hbHide' && hbUI.form) hbUI.form.hide = e.target.checked; });
document.addEventListener('keydown', e => { if (e.key === 'Escape') hbClose(); });

/* ---------- التذكير والتطبيق مفتوح، والضغط على التنبيه ---------- */
// ما قد يحين اليوم: [{ slot، ...نص التنبيه }] — المواعيد في notify.js
const hbNotices = k => { const doc = hbDoc(); return Habits.slots(doc, k).map(slot => { const n = Habits.notice(doc, S.days, k, slot); return n && { slot, ...n }; }).filter(Boolean); };
function hbFromNotice(data) {
  const h = hbFind(data.card.slice(6)), k = data.day || todayKey();
  hbClose();
  if (h && data.log === 'done' && !Habits.logged(h, S.days, k)) { hbLog(h.id, k); toast(`${h.name} ✓`); }
}
