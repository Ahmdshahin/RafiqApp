'use strict';
/*
 * رفيق — المسبحة
 * - عدّاد كبير: ضغطة في أي مكان على الزر تعدّ، مع اهتزاز خفيف وحلقة تمتلئ نحو الهدف (33 / 99 / 100 / بلا حد).
 * - «تسبيح ختم الصلاة»: 33 تسبيحة ثم 33 تحميدة ثم 33 تكبيرة تنتقل تلقائياً، ثم يُعرض تمام المائة
 *   من «حصن المسلم» (الأذكار بعد الصلاة، البند 69) كما هو.
 * - مجموع اليوم لكل ذكر على هذا الجهاز. كل تسبيحة تُضاف لبندها في جدول اليوم تلقائياً (الاستغفار، الصلاة على النبي ﷺ،
 *   الذكر والتسبيح)، ومن أوقف التسجيل التلقائي يضيفها بزر. و«سبّحت خارج التطبيق؟» لإضافة عدد يدوياً.
 * - «أذكاري»: علامة + آخر الشريط تضيف ذكراً خاصاً (حتى ١٠)، بعدده والبند الذي يُحسب فيه. ضغطة مطوّلة عليه: تعديل، ترتيب، حذف.
 *   الأذكار الثابتة لا تُعدَّل ولا تُحذف ولا يتغيّر ترتيبها. الأذكار الخاصة تُحفظ مع الحساب (infra/toolsync.js).
 * يعتمد على: adhkar.js (loadAdhkar) و tools.js و app.js (S, render, esc, toast, todayKey, getDay, setVal, BY_ID, counts, view)
 *           و infra/toolsync.js (ToolSync).
 */
const TASBEEH_PHRASES = [
  { id: 'subhan', text: 'سُبْحَانَ اللَّهِ', track: 'dhikr' },
  { id: 'hamd', text: 'الْحَمْدُ لِلَّهِ', track: 'dhikr' },
  { id: 'akbar', text: 'اللَّهُ أَكْبَرُ', track: 'dhikr' },
  { id: 'tahlil', text: 'لَا إِلَهَ إِلَّا اللَّهُ', track: 'dhikr' },
  { id: 'istighfar', text: 'أَسْتَغْفِرُ اللَّهَ', track: 'istighfar' },
  { id: 'salawat', text: 'اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَى نَبِيِّنَا مُحَمَّدٍ', track: 'salawat' },
  { id: 'hawqala', text: 'لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ', track: 'dhikr' },
  { id: 'bihamdih', text: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ', track: 'dhikr' },
];
const PHRASE_BY_ID = Object.fromEntries(TASBEEH_PHRASES.map(p => [p.id, p]));
/* ---------- «أذكاري»: أذكار يضيفها المستخدم (rafiq.tasbeehMine.<id>، تُزامَن مع الحساب) ----------
 * [{ id: 'm…', text, target: 33|99|100|0, track: 'dhikr'|'istighfar'|'salawat'|'' }] — الترتيب = ترتيب الشريط */
const TS_MINE_MAX = 10, TS_MINE_LEN = 80;
const tsMineKey = () => 'rafiq.tasbeehMine.' + (S.session ? S.session.user.id : 'anon');
function tsMine() {
  let a = null;
  try { a = JSON.parse(localStorage.getItem(tsMineKey())); } catch (e) { a = null; }
  return Array.isArray(a) ? a.filter(m => m && typeof m.id === 'string' && typeof m.text === 'string' && m.text.trim())
    .map(m => ({ id: m.id, text: m.text.slice(0, TS_MINE_LEN), target: TASBEEH_TARGETS.includes(m.target) ? m.target : 100,
      track: ['dhikr', 'istighfar', 'salawat'].includes(m.track) ? m.track : '' })) : [];
}
function tsMineSave(list) {
  try { localStorage.setItem(tsMineKey(), JSON.stringify(list)); } catch (e) { toast('تعذّر الحفظ على هذا الجهاز'); return; }
  if (typeof ToolSync !== 'undefined') ToolSync.touch('tasbeehMine');
}
// كل الأذكار: الثابتة ثم أذكار المستخدم (track فارغ = لا يُحسب في جدول اليوم)
const tsMinePhrase = m => ({ id: m.id, text: m.text, track: m.track || null, target: m.target, mine: true });
const tsAllPhrases = () => [...TASBEEH_PHRASES, ...tsMine().map(tsMinePhrase)];
const tsPhrase = id => PHRASE_BY_ID[id] || tsAllPhrases().find(p => p.id === id) || null;
const PRAYER_SEQ = ['subhan', 'hamd', 'akbar'];   // 33 لكلٍّ ثم تمام المائة
const TASBEEH_TARGETS = [33, 99, 100, 0];          // 0 = بلا حد

/* ---------- الحالة (على هذا الجهاز، ليوم واحد) ---------- */
const tsKey = () => 'rafiq.tasbeeh.' + (S.session ? S.session.user.id : 'anon');
function tsLoad() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(tsKey())); } catch (e) { s = null; }
  const fresh = { day: todayKey(), mode: 'free', phrase: 'subhan', target: 33, count: 0, step: 0, totals: {}, logged: {} };
  if (!s || typeof s !== 'object') return fresh;
  if (s.day !== todayKey()) return { ...fresh, mode: s.mode || 'free', phrase: s.phrase || 'subhan', target: s.target ?? 33 };
  return { ...fresh, ...s, totals: s.totals || {}, logged: s.logged || {} };
}
function tsSave(s) {
  try { localStorage.setItem(tsKey(), JSON.stringify(s)); } catch (e) { /* لا شيء */ }
}

// الذكر والهدف الحاليان حسب الوضع
function tsCurrent(s) {
  if (s.mode === 'prayer') {
    if (s.step >= PRAYER_SEQ.length) return { phrase: null, target: 0, done: true };
    return { phrase: PHRASE_BY_ID[PRAYER_SEQ[s.step]], target: 33, done: false };
  }
  return { phrase: tsPhrase(s.phrase) || TASBEEH_PHRASES[0], target: s.target, done: false };
}

/* ---------- العرض ---------- */
const RING_C = 2 * Math.PI * 104;
// الحلقة تمتلئ داخل الدورة الحالية ثم تبدأ من جديد (بلا حد: كل 33)
function tsRingOffset(count, target) {
  const t = target || 33;
  const within = count ? ((count - 1) % t) + 1 : 0;
  return RING_C * (1 - within / t);
}
// رقم الدورة الحالية: 33 تُتم الأولى، و34 تبدأ الثانية
const tsRound = (count, target) => (target && count ? Math.floor((count - 1) / target) + 1 : 1);
const tsOfText = (count, target) => (target ? `من ${target}${tsRound(count, target) > 1 ? ` · الدورة ${tsRound(count, target)}` : ''}` : 'بلا حد');

function renderTasbeeh() {
  const s = tsLoad(), cur = tsCurrent(s);
  const free = s.mode === 'free';
  const chips = `<div class="ts-chips" role="group" aria-label="اختر الذكر">
    <button class="chip${!free ? ' on' : ''}" data-ts-mode="prayer" aria-pressed="${!free}">تسبيح ختم الصلاة</button>
    ${TASBEEH_PHRASES.map(p => `<button class="chip${free && s.phrase === p.id ? ' on' : ''}" data-ts-phrase="${p.id}" aria-pressed="${free && s.phrase === p.id}">${esc(p.text)}</button>`).join('')}
    ${tsMine().map(m => `<button class="chip mine${free && s.phrase === m.id ? ' on' : ''}" data-ts-phrase="${esc(m.id)}" data-ts-mine="${esc(m.id)}" aria-pressed="${free && s.phrase === m.id}" aria-label="${esc(m.text)} — ذكرك، اضغط مطوّلاً للتعديل">${esc(m.text)}</button>`).join('')}
    <button class="chip add" data-ts-mine-new aria-label="أضف ذكراً">+</button>
  </div>`;
  const targets = free ? `<div class="seg wide ts-targets" role="group" aria-label="الهدف">
    ${TASBEEH_TARGETS.map(t => `<button type="button" data-ts-target="${t}" aria-pressed="${s.target === t}">${t || 'بلا حد'}</button>`).join('')}
  </div>` : `<div class="ts-steps" aria-label="مراحل التسبيح">${PRAYER_SEQ.map((id, i) =>
    `<span class="ts-step${i < s.step ? ' done' : i === s.step ? ' on' : ''}">${esc(PHRASE_BY_ID[id].text)}<small>33</small></span>`).join('')}</div>`;

  let main;
  if (cur.done) {
    main = `<div class="ts-finish" id="tsFinish">
      <b>تقبّل الله منك</b>
      <span>أتممت التسبيح ثلاثاً وثلاثين لكلٍّ منها. وتمام المائة كما في «حصن المسلم»:</span>
      <p class="dk-text ts-ref" id="tsRef">…</p>
      <button class="primary" data-ts-restart>ابدأ من جديد</button>
    </div>`;
  } else {
    main = `<button class="ts-tap" id="tsTap" aria-label="اضغط للتسبيح: ${esc(cur.phrase.text)}، العدد ${s.count}">
      <svg class="ts-ring" viewBox="0 0 240 240" aria-hidden="true">
        <circle cx="120" cy="120" r="104" class="ts-track"/>
        <circle cx="120" cy="120" r="104" class="ts-bar" id="tsBar" stroke-dasharray="${RING_C.toFixed(1)}" stroke-dashoffset="${tsRingOffset(s.count, cur.target).toFixed(1)}"/>
      </svg>
      <span class="ts-inner">
        <span class="ts-phrase">${esc(cur.phrase.text)}</span>
        <b class="ts-count" id="tsCount">${s.count}</b>
        <small class="ts-of" id="tsOf">${tsOfText(s.count, cur.target)}</small>
      </span>
    </button>`;
  }


  return `
  <div class="topbar"><button class="circle-btn" data-tool-back aria-label="رجوع لأدوات الرحلة">›</button><span></span><span style="width:44px"></span></div>
  <h1 class="large-title">المسبحة</h1>
  <p class="subtitle">${free ? 'اختر الذكر واضغط على الدائرة' : 'سبحان الله، والحمد لله، والله أكبر — ثلاثاً وثلاثين'}</p>
  ${chips}
  ${targets}
  <div class="ts-stage">${main}</div>
  ${cur.done ? '' : `<div class="ts-actions">
    <button class="btn-soft-row sm" data-ts-undo ${s.count ? '' : 'disabled'}>تراجع</button>
    <button class="btn-soft-row sm" data-ts-reset ${s.count || s.step ? '' : 'disabled'}>تصفير</button>
  </div>`}
  <div id="tsSide">${tsSideHTML(s)}</div>
  <div id="tsSheetHost">${tsSheetHTML()}</div>`;
}

// مجموع اليوم وزر التسجيل في جدول اليوم (يُحدَّث مع كل ضغطة دون إعادة رسم الزر)
function tsSideHTML(s) {
  const totals = tsAllPhrases().filter(p => s.totals[p.id]).map(p =>
    `<div class="ts-total"><span>${esc(p.text)}</span><b>${s.totals[p.id]}</b></div>`).join('');
  const auto = autoLogOn();
  const pendingLog = auto ? [] : tsPendingLog(s);
  const logBtn = pendingLog.length ? `<button class="btn-soft-row" data-ts-log>أضف إلى جدول اليوم (${pendingLog.map(x => `${x.label} ${x.n}`).join('، ')})</button>` : '';
  const cur = tsCurrent(s), it = cur.phrase && BY_ID[cur.phrase.track];
  const live = auto && it && visibleOn(it, todayKey()) ? '<p class="ts-live"><i></i>يُسجَّل في جدول اليوم تلقائياً</p>' : '';
  return `${live}${totals ? `<h2 class="dk-sec">مجموع اليوم</h2><div class="ts-totals">${totals}</div>` : ''}${logBtn}
    <button class="ts-add-out" data-ts-add-open>＋ سبّحت خارج التطبيق؟ أضف عدداً</button>`;
}

/* ---------- جدول اليوم ---------- */
const TRACK_LABEL = { dhikr: 'الذكر', istighfar: 'الاستغفار', salawat: 'الصلاة على النبي ﷺ' };
// ما لم يُضف بعد إلى جدول اليوم، مجمّعاً حسب بند الجدول
function tsPendingLog(s) {
  const k = todayKey(), day = getDay(k), by = {};
  for (const p of tsAllPhrases()) {
    const n = (s.totals[p.id] || 0) - (s.logged[p.id] || 0);
    if (n <= 0 || !p.track) continue;
    const it = BY_ID[p.track];
    if (!it || !counts(it, k, day)) continue;   // غير مستهدف أو غير مطبَّق اليوم
    by[p.track] = (by[p.track] || 0) + n;
  }
  return Object.entries(by).map(([track, n]) => ({ track, n, label: TRACK_LABEL[track] }));
}
function tsLogToday() {
  const s = tsLoad(), k = todayKey(), list = tsPendingLog(s);
  if (!list.length) return;
  for (const { track, n } of list) {
    const v = getDay(k).v[track];
    const prev = v && typeof v === 'object' && v.n ? v.n : 0;
    setVal(k, track, { d: 1, n: prev + n });
  }
  for (const p of tsAllPhrases()) {
    if (p.track && list.some(x => x.track === p.track)) s.logged[p.id] = s.totals[p.id] || 0;
  }
  tsSave(s);
  toast('أُضيف العدد إلى جدول اليوم — تقبّل الله منك');
  render();
}

/* ---------- العدّ (تحديث في المكان بلا render، إلا عند الانتقال بين المراحل) ---------- */
function tsTap() {
  const s = tsLoad(), cur = tsCurrent(s);
  if (cur.done) return;
  s.count += 1;
  s.totals[cur.phrase.id] = (s.totals[cur.phrase.id] || 0) + 1;
  if (autoLogOn() && cur.phrase.track && addCount(todayKey(), cur.phrase.track, 1, 'المسبحة')) s.logged[cur.phrase.id] = (s.logged[cur.phrase.id] || 0) + 1;
  const reached = cur.target && s.count % cur.target === 0;
  const canVibrate = navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive);
  if (canVibrate) navigator.vibrate(reached ? [40, 60, 40] : 12);
  if (s.mode === 'prayer' && s.count >= 33) {   // انتقل للمرحلة التالية
    s.step += 1; s.count = 0;
    tsSave(s); render();
    return;
  }
  tsSave(s);
  const cnt = document.getElementById('tsCount'), bar = document.getElementById('tsBar'), of = document.getElementById('tsOf');
  if (cnt) cnt.textContent = s.count;
  if (bar) bar.setAttribute('stroke-dashoffset', tsRingOffset(s.count, cur.target).toFixed(1));
  if (of) of.textContent = tsOfText(s.count, cur.target);
  const tap = document.getElementById('tsTap');
  if (tap) { tap.classList.remove('pulse'); void tap.offsetWidth; tap.classList.add('pulse'); if (reached) tap.classList.add('reached'); }
  const side = document.getElementById('tsSide');
  if (side) side.innerHTML = honorifics(tsSideHTML(s));
  const undo = document.querySelector('[data-ts-undo]'), reset = document.querySelector('[data-ts-reset]');
  if (undo) undo.disabled = false;
  if (reset) reset.disabled = false;
}

// تمام المائة: نص البند 69 من الأذكار بعد الصلاة كما هو
function tsFillReference() {
  const el = document.getElementById('tsRef');
  if (!el || typeof loadAdhkar !== 'function') return;
  loadAdhkar().then(d => {
    const it = d.sections['25'] && d.sections['25'].items.find(x => x.id === 69);
    const target = document.getElementById('tsRef');
    if (target) target.textContent = it ? it.text : '';
  }).catch(() => { const t = document.getElementById('tsRef'); if (t) t.textContent = ''; });
}

onToolClick('tasbeeh', e => {
  const t = e.target;
  if (t.closest('#tsTap')) { tsTap(); return; }
  const s = tsLoad();
  if (tsMineUI.suppressClick) { tsMineUI.suppressClick = false; return; }   // الضغطة المطوّلة فتحت القائمة
  if (tsMineClick(t)) return;
  const ph = t.closest('[data-ts-phrase]');
  if (ph) {
    const p = tsPhrase(ph.dataset.tsPhrase);
    Object.assign(s, { mode: 'free', phrase: ph.dataset.tsPhrase, count: 0, step: 0 }, p && p.mine ? { target: p.target } : {});
    tsSave(s); tsStrip.center = 'smooth'; render(); return;
  }
  if (t.closest('[data-ts-mode="prayer"]')) { Object.assign(s, { mode: 'prayer', count: 0, step: 0 }); tsSave(s); tsStrip.center = 'smooth'; render(); return; }
  const tg = t.closest('[data-ts-target]');
  if (tg) { Object.assign(s, { target: Number(tg.dataset.tsTarget), count: 0 }); tsSave(s); render(); return; }
  if (t.closest('[data-ts-undo]')) {
    const cur = tsCurrent(s);
    if (s.count > 0 && cur.phrase) {
      const id = cur.phrase.id;
      s.count -= 1; s.totals[id] = Math.max(0, (s.totals[id] || 0) - 1);
      // التسبيحة المسجّلة تلقائياً تُنقص من جدول اليوم أيضاً
      if ((s.logged[id] || 0) > s.totals[id]) { s.logged[id] = s.totals[id]; if (cur.phrase.track) addCount(todayKey(), cur.phrase.track, -1); }
      tsSave(s); render();
    }
    return;
  }
  if (t.closest('[data-ts-reset]') || t.closest('[data-ts-restart]')) { Object.assign(s, { count: 0, step: 0 }); tsSave(s); render(); return; }
  if (t.closest('[data-ts-log]')) { tsLogToday(); return; }
  // إضافة عدد من خارج التطبيق
  if (t.closest('[data-ts-add-open]')) { tsAdd.open = true; tsAdd.track = (tsCurrent(s).phrase || TASBEEH_PHRASES[0]).track; tsAdd.n = 100; tsDrawSheet(); return; }
  if (t.closest('[data-ts-add-close]') || t.classList.contains('ts-dim')) { tsAdd.open = false; tsDrawSheet(); return; }
  const tr = t.closest('[data-ts-add-track]');
  if (tr) { tsAdd.track = tr.dataset.tsAddTrack; tsDrawSheet(); return; }
  const q = t.closest('[data-ts-add-n]');
  if (q) { tsAdd.n = Math.max(0, Math.min(100000, (q.dataset.tsAddN.startsWith('+') || q.dataset.tsAddN.startsWith('-') ? tsAdd.n : 0) + Number(q.dataset.tsAddN))); tsDrawSheet(); return; }
  if (t.closest('[data-ts-add-go]')) {
    const n = tsAdd.n;
    if (n > 0 && addCount(todayKey(), tsAdd.track, n, 'يدوي')) {
      tsAdd.open = false; tsDrawSheet();
      toast(`أُضيف ${n} إلى ${TRACK_LABEL[tsAdd.track]} في جدول اليوم — تقبّل الله منك`);
    } else if (n > 0) toast('هذا البند غير مفعّل في جدول اليوم — فعّله من الإعدادات');
  }
});
document.addEventListener('input', e => {
  if (e.target.id !== 'tsAddN') return;
  tsAdd.n = Math.max(0, Math.min(100000, parseInt(e.target.value, 10) || 0));
  const go = document.querySelector('[data-ts-add-go]');
  if (go) { go.textContent = tsAddGoText(); go.disabled = !tsAdd.n; }
});

/* ---------- ورقة «أضف عدداً سبّحته» ---------- */
const tsAdd = { open: false, track: 'dhikr', n: 100 };
const tsAddGoText = () => (tsAdd.n ? `أضف ${tsAdd.n} إلى جدول اليوم` : 'اكتب العدد');
function tsSheetHTML() {
  if (tsMineUI.mode) return tsMineSheetHTML();
  if (!tsAdd.open) return '';
  const k = todayKey();
  const tracks = Object.keys(TRACK_LABEL).filter(id => BY_ID[id] && visibleOn(BY_ID[id], k));
  if (!tracks.includes(tsAdd.track) && tracks.length) tsAdd.track = tracks[0];
  return `<div class="ts-dim"></div>
  <div class="ts-sheet" role="dialog" aria-modal="true" aria-labelledby="tsAddT">
    <span class="ts-grab" aria-hidden="true"></span>
    <h3 id="tsAddT">أضف عدداً سبّحته</h3>
    <p>يُضاف إلى ما سُجّل اليوم في جدولك</p>
    ${tracks.length ? `<div class="ts-chips" role="group" aria-label="الذكر">${tracks.map(id => `<button class="chip${tsAdd.track === id ? ' on' : ''}" data-ts-add-track="${id}" aria-pressed="${tsAdd.track === id}">${TRACK_LABEL[id]}</button>`).join('')}</div>
    <div class="ts-numin">
      <button data-ts-add-n="-1" aria-label="إنقاص">−</button>
      <input id="tsAddN" type="number" inputmode="numeric" min="0" value="${tsAdd.n || ''}" placeholder="0" aria-label="العدد">
      <button data-ts-add-n="+1" aria-label="زيادة">+</button>
    </div>
    <div class="ts-quick">${[33, 100, 500, 1000].map(n => `<button data-ts-add-n="${n}">${n}</button>`).join('')}</div>
    <button class="primary" data-ts-add-go ${tsAdd.n ? '' : 'disabled'}>${tsAddGoText()}</button>`
    : '<p>فعّل بنود الذكر أو الاستغفار أو الصلاة على النبي ﷺ في الإعدادات أولاً.</p>'}
    <button class="btn-ghost" data-ts-add-close>إلغاء</button>
  </div>`;
}
function tsDrawSheet() {
  let host = document.getElementById('tsSheetHost');
  if (!host) return;
  host.innerHTML = honorifics(tsSheetHTML());
}
// على الكمبيوتر: المسافة أو Enter للتسبيح
document.addEventListener('keydown', e => {
  if (!(view === 'tools' && toolState.open === 'tasbeeh') || (e.key !== ' ' && e.key !== 'Enter')) return;
  const tag = document.activeElement && document.activeElement.tagName;
  if (/INPUT|TEXTAREA|SELECT/.test(tag || '')) return;
  if (document.activeElement && document.activeElement.closest && document.activeElement.closest('button:not(#tsTap)')) return;
  e.preventDefault();
  tsTap();
});

/* ---------- شريط الأذكار: الذكر المختار يبقى أمامك ----------
 * الرسم يعيد بناء الشريط فيرجع لأوله؛ نحفظ موضعه ونعيده بعد كل رسم، وعند اختيار ذكر ينزلق المختار
 * إلى منتصف الشريط — حتى أول الأذكار وآخرها: فراغ في طرفي الشريط يسمح بتوسيطها. وعند فتح المسبحة يكون المختار في المنتصف.
 */
const tsStrip = { left: null, center: 'instant' };   // center: 'instant' | 'smooth' | null
document.addEventListener('scroll', e => {
  if (e.target && e.target.classList && e.target.classList.contains('ts-chips') && !e.target.closest('.ts-sheet')) tsStrip.left = e.target.scrollLeft;
}, true);
function tsPlaceStrip() {
  const strip = document.querySelector('#main .ts-chips');
  if (!strip) return;
  // فراغ الطرفين = نصف الشريط ناقص نصف أضيق ذكر، فيمكن توسيط أي ذكر (يُضبط قبل استعادة الموضع)
  const chips = [...strip.children];
  const minW = Math.min(...chips.map(c => c.offsetWidth));
  strip.style.paddingInline = Math.max(16, Math.ceil(strip.clientWidth / 2 - minW / 2)) + 'px';
  if (tsStrip.left !== null) strip.scrollLeft = tsStrip.left;
  const mode = tsStrip.center;
  tsStrip.center = null;
  const on = mode && strip.querySelector('[aria-pressed="true"]');
  if (!on) return;
  const sr = strip.getBoundingClientRect(), cr = on.getBoundingClientRect();
  const delta = (cr.left + cr.width / 2) - (sr.left + sr.width / 2);
  if (Math.abs(delta) < 2) return;
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  strip.scrollTo({ left: strip.scrollLeft + delta, behavior: mode === 'smooth' && !reduce ? 'smooth' : 'auto' });
}

/* ---------- «أذكاري»: إضافة، وتعديل، وترتيب، وحذف (للأذكار المضافة فقط) ----------
 * mode: null | 'edit' (إضافة أو تعديل) | 'menu' (بعد ضغطة مطوّلة) | 'order' (ترتيب بالسحب من ≡) */
const tsMineUI = { mode: null, id: null, text: '', target: 100, track: 'dhikr', at: null, suppressClick: false };
const TS_MINE_TRACKS = [['dhikr', 'الذكر'], ['istighfar', 'الاستغفار'], ['salawat', 'الصلاة على النبي ﷺ'], ['', 'لا يُحسب']];
function tsMineOpen(mode, id) {
  const m = id ? tsMine().find(x => x.id === id) : null;
  if (mode === 'edit' && !m && tsMine().length >= TS_MINE_MAX) { toast(`يمكنك إضافة ${TS_MINE_MAX} أذكار بحد أقصى`); return; }
  Object.assign(tsMineUI, { mode, id: m ? m.id : null, text: m ? m.text : '', target: m ? m.target : 100, track: m ? m.track : 'dhikr' });
  tsAdd.open = false;
  tsDrawSheet();
  if (mode === 'edit') { const el = document.getElementById('tsMineText'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }
}
function tsMineClose() { tsMineUI.mode = null; tsDrawSheet(); }
const tsMineValid = () => {
  const t = tsMineUI.text.trim();
  return t.length > 0 && t.length <= TS_MINE_LEN;
};
function tsMineSheetHTML() {
  const u = tsMineUI, list = tsMine();
  if (u.mode === 'menu') {
    const m = list.find(x => x.id === u.id);
    if (!m) return '';
    const top = u.at ? Math.round(u.at.bottom + 8) : 160, right = u.at ? Math.round(innerWidth - u.at.right) : 16;
    return `<div class="ts-dim ts-dim-clear" data-ts-mine-close></div>
    <div class="ts-menu" role="menu" aria-label="${esc(m.text)}" style="top:${top}px;right:${Math.max(8, right)}px">
      <button role="menuitem" data-ts-mine-edit="${esc(m.id)}">✎ تعديل الذكر</button>
      ${list.length > 1 ? '<button role="menuitem" data-ts-mine-order>↕ ترتيب أذكاري</button>' : ''}
      <button role="menuitem" class="danger" data-ts-mine-del="${esc(m.id)}">حذف الذكر</button>
    </div>`;
  }
  if (u.mode === 'order') {
    return `<div class="ts-dim" data-ts-mine-close></div>
    <div class="ts-sheet" role="dialog" aria-modal="true" aria-labelledby="tsOrderT">
      <span class="ts-grab" aria-hidden="true"></span>
      <h3 id="tsOrderT">ترتيب أذكاري</h3>
      <p>اسحب من ≡ لتغيير الترتيب. الأذكار الثابتة تبقى كما هي في أول الشريط.</p>
      <div class="ts-order" id="tsOrder">${list.map(m => `<div class="ts-order-row" data-id="${esc(m.id)}">
        <i aria-hidden="true"></i><span>${esc(m.text)}</span>
        <button class="ts-handle" data-ts-handle aria-label="نقل «${esc(m.text)}» — استعمل الأسهم لأعلى ولأسفل">≡</button></div>`).join('')}</div>
      <button class="primary" data-ts-mine-close>تم</button>
    </div>`;
  }
  // إضافة أو تعديل
  const k = todayKey();
  const tracks = TS_MINE_TRACKS.filter(([id]) => !id || (BY_ID[id] && visibleOn(BY_ID[id], k)));
  if (!tracks.some(([id]) => id === u.track)) u.track = tracks[0][0];
  return `<div class="ts-dim" data-ts-mine-close></div>
  <div class="ts-sheet" role="dialog" aria-modal="true" aria-labelledby="tsMineT">
    <span class="ts-grab" aria-hidden="true"></span>
    <h3 id="tsMineT">${u.id ? 'تعديل الذكر' : 'ذكر جديد'}</h3>
    <p>يظهر مع أذكار المسبحة، وعلى كل أجهزتك</p>
    <textarea id="tsMineText" class="text-input ts-mine-text" rows="2" maxlength="${TS_MINE_LEN}" placeholder="اكتب الذكر" aria-label="نص الذكر">${esc(u.text)}</textarea>
    <p class="ts-mine-hint" id="tsMineHint">${u.text.trim().length} / ${TS_MINE_LEN}</p>
    <p class="ts-mine-lb">العدد</p>
    <div class="seg wide ts-targets" role="group" aria-label="العدد">
      ${TASBEEH_TARGETS.map(t => `<button type="button" data-ts-mine-target="${t}" aria-pressed="${u.target === t}">${t || 'بلا حد'}</button>`).join('')}
    </div>
    <p class="ts-mine-lb">يُحسب في جدول اليوم ضمن</p>
    <div class="ts-chips ts-wrap" role="group" aria-label="البند">${tracks.map(([id, label]) => `<button class="chip${u.track === id ? ' on' : ''}" data-ts-mine-track="${id}" aria-pressed="${u.track === id}">${label}</button>`).join('')}</div>
    <button class="primary" data-ts-mine-save ${tsMineValid() ? '' : 'disabled'}>${u.id ? 'احفظ التعديل' : 'أضف الذكر'}</button>
    <button class="btn-ghost" data-ts-mine-close>إلغاء</button>
  </div>`;
}
function tsMineSaveSheet() {
  const u = tsMineUI, text = u.text.trim().replace(/\s+/g, ' ');
  if (!tsMineValid()) return;
  const list = tsMine();
  if (list.some(m => m.id !== u.id && m.text === text) || TASBEEH_PHRASES.some(p => p.text === text)) { toast('هذا الذكر موجود في المسبحة'); return; }
  const s = tsLoad();
  if (u.id) {
    const m = list.find(x => x.id === u.id);
    if (!m) { tsMineClose(); return; }
    Object.assign(m, { text, target: u.target, track: u.track });
    if (s.mode === 'free' && s.phrase === m.id) { s.target = m.target; tsSave(s); }
    tsMineSave(list);
    toast('حُفظ التعديل');
  } else {
    if (list.length >= TS_MINE_MAX) { toast(`يمكنك إضافة ${TS_MINE_MAX} أذكار بحد أقصى`); return; }
    const id = 'm' + Date.now().toString(36);
    list.push({ id, text, target: u.target, track: u.track });
    tsMineSave(list);
    Object.assign(s, { mode: 'free', phrase: id, target: u.target, count: 0, step: 0 });   // يبدأ التسبيح به
    tsSave(s);
    tsStrip.center = 'smooth';
    toast('أُضيف الذكر إلى المسبحة');
  }
  u.mode = null;
  render();
}
function tsMineDelete(id) {
  const m = tsMine().find(x => x.id === id);
  if (!m) return;
  tsMineUI.mode = null; tsDrawSheet();
  askConfirm(`حذف «${m.text}» من المسبحة؟`, 'ما سُجّل منه في جدول اليوم يبقى كما هو.', 'حذف', true).then(ok => { if (ok) tsMineRemove(id); });
}
function tsMineRemove(id) {
  tsMineSave(tsMine().filter(x => x.id !== id));
  const s = tsLoad();
  if (s.phrase === id) { Object.assign(s, { phrase: 'subhan', count: 0 }); tsSave(s); }
  toast('حُذف الذكر');
  render();
}
// نقرات أوراق «أذكاري» — يعيد true إن عالجها
function tsMineClick(t) {
  if (t.closest('[data-ts-mine-new]')) { tsMineOpen('edit', null); return true; }
  if (!tsMineUI.mode) return false;
  if (t.closest('[data-ts-mine-close]')) {
    if (tsMineUI.mode === 'order') { tsMineUI.mode = null; render(); } else tsMineClose();
    return true;
  }
  const ed = t.closest('[data-ts-mine-edit]');
  if (ed) { tsMineOpen('edit', ed.dataset.tsMineEdit); return true; }
  if (t.closest('[data-ts-mine-order]')) { tsMineOpen('order'); return true; }
  const del = t.closest('[data-ts-mine-del]');
  if (del) { tsMineDelete(del.dataset.tsMineDel); return true; }
  const tg = t.closest('[data-ts-mine-target]');
  if (tg) { tsMineUI.target = Number(tg.dataset.tsMineTarget); tsMineRefresh(); return true; }
  const tr = t.closest('[data-ts-mine-track]');
  if (tr) { tsMineUI.track = tr.dataset.tsMineTrack; tsMineRefresh(); return true; }
  if (t.closest('[data-ts-mine-save]')) { tsMineSaveSheet(); return true; }
  return !!t.closest('.ts-sheet, .ts-menu');   // نقرة داخل الورقة: لا تعدّ تسبيحة
}
// تحديث أزرار الورقة دون إعادة رسم مربع النص (حتى لا يفقد التركيز)
function tsMineRefresh() {
  document.querySelectorAll('[data-ts-mine-target]').forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.tsMineTarget) === tsMineUI.target)));
  document.querySelectorAll('[data-ts-mine-track]').forEach(b => { const on = b.dataset.tsMineTrack === tsMineUI.track; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
  const go = document.querySelector('[data-ts-mine-save]');
  if (go) go.disabled = !tsMineValid();
  const hint = document.getElementById('tsMineHint');
  if (hint) hint.textContent = `${tsMineUI.text.trim().length} / ${TS_MINE_LEN}`;
}
document.addEventListener('input', e => {
  if (e.target.id !== 'tsMineText') return;
  tsMineUI.text = e.target.value.slice(0, TS_MINE_LEN);
  tsMineRefresh();
});

/* الضغطة المطوّلة (أو الزر الأيمن على الكمبيوتر) على ذكر مضاف تفتح قائمته */
const tsPress = { timer: 0, x: 0, y: 0 };
function tsMineMenu(chip) {
  tsMineUI.suppressClick = true;
  setTimeout(() => { tsMineUI.suppressClick = false; }, 700);
  Object.assign(tsMineUI, { mode: 'menu', id: chip.dataset.tsMine, at: chip.getBoundingClientRect() });
  if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(15);
  tsDrawSheet();
}
document.addEventListener('pointerdown', e => {
  const chip = e.target.closest && e.target.closest('#main [data-ts-mine]');
  if (!chip) return;
  Object.assign(tsPress, { x: e.clientX, y: e.clientY });
  clearTimeout(tsPress.timer);
  tsPress.timer = setTimeout(() => tsMineMenu(chip), 500);
});
document.addEventListener('pointermove', e => { if (tsPress.timer && Math.hypot(e.clientX - tsPress.x, e.clientY - tsPress.y) > 10) { clearTimeout(tsPress.timer); tsPress.timer = 0; } });
['pointerup', 'pointercancel'].forEach(ev => document.addEventListener(ev, () => { clearTimeout(tsPress.timer); tsPress.timer = 0; }));
document.addEventListener('contextmenu', e => {
  const chip = e.target.closest && e.target.closest('#main [data-ts-mine]');
  if (!chip) return;
  e.preventDefault();
  tsMineMenu(chip);
});

/* الترتيب: سحب من ≡ (أو الأسهم على الكمبيوتر وقارئ الشاشة) */
const tsDrag = { row: null, y: 0 };
function tsOrderSave() {
  const ids = [...document.querySelectorAll('#tsOrder .ts-order-row')].map(r => r.dataset.id);
  const list = tsMine(), by = Object.fromEntries(list.map(m => [m.id, m]));
  const next = ids.map(id => by[id]).filter(Boolean);
  if (next.length === list.length && next.some((m, i) => m.id !== list[i].id)) tsMineSave(next);
}
document.addEventListener('pointerdown', e => {
  const h = e.target.closest && e.target.closest('#tsOrder [data-ts-handle]');
  if (!h) return;
  e.preventDefault();
  tsDrag.row = h.closest('.ts-order-row'); tsDrag.y = e.clientY;
  tsDrag.row.classList.add('lifted');
  h.setPointerCapture && h.setPointerCapture(e.pointerId);
});
document.addEventListener('pointermove', e => {
  const row = tsDrag.row;
  if (!row) return;
  const prev = row.previousElementSibling, next = row.nextElementSibling;
  if (prev && e.clientY < prev.getBoundingClientRect().top + prev.offsetHeight / 2) row.parentNode.insertBefore(row, prev);
  else if (next && e.clientY > next.getBoundingClientRect().top + next.offsetHeight / 2) row.parentNode.insertBefore(next, row);
});
['pointerup', 'pointercancel'].forEach(ev => document.addEventListener(ev, () => {
  if (!tsDrag.row) return;
  tsDrag.row.classList.remove('lifted'); tsDrag.row = null;
  tsOrderSave();
}));
document.addEventListener('keydown', e => {
  const h = e.target.closest && e.target.closest('#tsOrder [data-ts-handle]');
  if (!h || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
  e.preventDefault();
  const row = h.closest('.ts-order-row'), sib = e.key === 'ArrowUp' ? row.previousElementSibling : row.nextElementSibling;
  if (!sib) return;
  if (e.key === 'ArrowUp') row.parentNode.insertBefore(row, sib); else row.parentNode.insertBefore(sib, row);
  h.focus();
  tsOrderSave();
});

// تفعيل الأداة
Object.assign(TOOLS_BY_ID.tasbeeh, {
  ready: true,
  render: renderTasbeeh,
  onRender: open => {
    if (!open) { tsAdd.open = false; tsMineUI.mode = null; tsStrip.left = null; tsStrip.center = 'instant'; return; }   // الفتح القادم: المختار ظاهر من البداية
    tsFillReference();
    tsPlaceStrip();
  },
});
