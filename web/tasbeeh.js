'use strict';
/*
 * رفيق — المسبحة
 * - عدّاد كبير: ضغطة في أي مكان على الزر تعدّ، مع اهتزاز خفيف وحلقة تمتلئ نحو الهدف (33 / 99 / 100 / بلا حد).
 * - «تسبيح ختم الصلاة»: 33 تسبيحة ثم 33 تحميدة ثم 33 تكبيرة تنتقل تلقائياً، ثم يُعرض تمام المائة
 *   من «حصن المسلم» (الأذكار بعد الصلاة، البند 69) كما هو.
 * - مجموع اليوم لكل ذكر على هذا الجهاز، وزر لإضافة العدد إلى جدول اليوم (الاستغفار، الصلاة على النبي ﷺ، الذكر والتسبيح).
 * يعتمد على: adhkar.js (loadAdhkar) و tools.js و app.js (S, render, esc, toast, todayKey, getDay, setVal, BY_ID, counts, view).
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
  return { phrase: PHRASE_BY_ID[s.phrase] || TASBEEH_PHRASES[0], target: s.target, done: false };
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
  <div id="tsSide">${tsSideHTML(s)}</div>`;
}

// مجموع اليوم وزر التسجيل في جدول اليوم (يُحدَّث مع كل ضغطة دون إعادة رسم الزر)
function tsSideHTML(s) {
  const totals = TASBEEH_PHRASES.filter(p => s.totals[p.id]).map(p =>
    `<div class="ts-total"><span>${esc(p.text)}</span><b>${s.totals[p.id]}</b></div>`).join('');
  const pendingLog = tsPendingLog(s);
  const logBtn = pendingLog.length ? `<button class="btn-soft-row" data-ts-log>أضف إلى جدول اليوم (${pendingLog.map(x => `${x.label} ${x.n}`).join('، ')})</button>` : '';
  return `${totals ? `<h2 class="dk-sec">مجموع اليوم</h2><div class="ts-totals">${totals}</div>` : ''}${logBtn}`;
}

/* ---------- جدول اليوم ---------- */
const TRACK_LABEL = { dhikr: 'الذكر', istighfar: 'الاستغفار', salawat: 'الصلاة على النبي ﷺ' };
// ما لم يُضف بعد إلى جدول اليوم، مجمّعاً حسب بند الجدول
function tsPendingLog(s) {
  const k = todayKey(), day = getDay(k), by = {};
  for (const p of TASBEEH_PHRASES) {
    const n = (s.totals[p.id] || 0) - (s.logged[p.id] || 0);
    if (n <= 0) continue;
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
  for (const p of TASBEEH_PHRASES) {
    if (list.some(x => x.track === p.track)) s.logged[p.id] = s.totals[p.id] || 0;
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

document.addEventListener('click', e => {
  if (!(view === 'tools' && toolState.open === 'tasbeeh')) return;
  const t = e.target;
  if (t.closest('#tsTap')) { tsTap(); return; }
  const s = tsLoad();
  const ph = t.closest('[data-ts-phrase]');
  if (ph) { Object.assign(s, { mode: 'free', phrase: ph.dataset.tsPhrase, count: 0, step: 0 }); tsSave(s); render(); return; }
  if (t.closest('[data-ts-mode="prayer"]')) { Object.assign(s, { mode: 'prayer', count: 0, step: 0 }); tsSave(s); render(); return; }
  const tg = t.closest('[data-ts-target]');
  if (tg) { Object.assign(s, { target: Number(tg.dataset.tsTarget), count: 0 }); tsSave(s); render(); return; }
  if (t.closest('[data-ts-undo]')) {
    const cur = tsCurrent(s);
    if (s.count > 0 && cur.phrase) { s.count -= 1; s.totals[cur.phrase.id] = Math.max(0, (s.totals[cur.phrase.id] || 0) - 1); tsSave(s); render(); }
    return;
  }
  if (t.closest('[data-ts-reset]') || t.closest('[data-ts-restart]')) { Object.assign(s, { count: 0, step: 0 }); tsSave(s); render(); return; }
  if (t.closest('[data-ts-log]')) tsLogToday();
});
// على الكمبيوتر: المسافة أو Enter للتسبيح
document.addEventListener('keydown', e => {
  if (!(view === 'tools' && toolState.open === 'tasbeeh') || (e.key !== ' ' && e.key !== 'Enter')) return;
  const tag = document.activeElement && document.activeElement.tagName;
  if (/INPUT|TEXTAREA|SELECT/.test(tag || '')) return;
  if (document.activeElement && document.activeElement.closest && document.activeElement.closest('button:not(#tsTap)')) return;
  e.preventDefault();
  tsTap();
});

// تفعيل الأداة
Object.assign(TOOLS_BY_ID.tasbeeh, {
  ready: true,
  render: renderTasbeeh,
  onRender: open => { if (open) tsFillReference(); },
});
