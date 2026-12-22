'use strict';
/*
 * رفيق — بطاقات المواسم في شاشة اليوم: رجب، شعبان، رمضان (العشر الأواخر، الختم، زكاة الفطر)، وقضاء رمضان
 * الحساب في core/seasons.js، والنصوص في ui/seasons-texts.js (مولّدة من المصدر حرفاً بحرف).
 * تظهر البطاقات لليوم الحالي فقط. بطاقتا رجب وشعبان تُغلقان حتى الشهر القادم.
 * يُحمَّل قبل app.js (ليجده أول رسم) ويستدعي منه وقت التشغيل فقط: (S, getDay, setVal, save, render, esc, todayKey, hijriOf, cur, view, TICK).
 */
const seasonCtx = () => ({ hijri: hijriOf, getDay, settings: S.settings, startDate: S.startDate });

/* ---------- البطاقات المغلقة (على الجهاز فقط) ---------- */
const SEASON_KEY = 'rafiq.season';
function seasonClosed(id, stamp) {
  try { return (JSON.parse(localStorage.getItem(SEASON_KEY) || '{}'))[id] === stamp; } catch (e) { return false; }
}
function closeSeason(id, stamp) {
  try {
    const o = JSON.parse(localStorage.getItem(SEASON_KEY) || '{}');
    o[id] = stamp;
    localStorage.setItem(SEASON_KEY, JSON.stringify(o));
  } catch (e) { /* لا شيء */ }
}

/* ---------- أدوات العرض ---------- */
// الأرقام بالأرقام اللاتينية كبقية شاشة اليوم
// acc: للنصب والجر (يوماً واحداً، يومين)
const ssDays = (n, acc) => (n === 1 ? (acc ? 'يوماً واحداً' : 'يوم واحد') : n === 2 ? (acc ? 'يومين' : 'يومان') : n <= 10 ? `${n} أيام` : `${n} يوماً`);
const ssAyah = t => `<p class="ss-ayah">﴿${esc(t.text)}﴾ <small>[${esc(t.ref)}]</small></p>`;
const ssHadith = t => `<p class="ss-hadith">${t.by ? `<span class="ss-by">${esc(t.by)}:</span> ` : ''}«${esc(t.text)}» <small>${esc(t.ref)}</small></p>`;
const ssClose = (id, stamp) => `<button class="link-btn ss-x" data-ssn="close" data-id="${id}" data-stamp="${stamp}" aria-label="إغلاق البطاقة حتى الشهر القادم">إغلاق</button>`;

// قضاء رمضان: هل يظهر بند «صيام قضاء» في هذا اليوم؟
function qadaShown(k, day) {
  return !!day.v.fast_qada || Seasons.qadaLeft(seasonCtx(), k) > 0;
}

// محرّر عدد أيام القضاء (− العدد +)
function qadaEditor(left) {
  return `<span class="ss-qada-ed" role="group" aria-label="أيام القضاء المتبقية">
    <button data-ssn="qada" data-delta="1" aria-label="زيادة يوم" ${left >= 30 ? 'disabled' : ''}>+</button>
    <output aria-live="polite">${left}</output>
    <button data-ssn="qada" data-delta="-1" aria-label="إنقاص يوم" ${left ? '' : 'disabled'}>−</button></span>`;
}

// كتلة القضاء: الباقي، أو سؤال مع اقتراح من أيام العذر والسفر في رمضان الماضي
function qadaBlock(k) {
  const c = seasonCtx(), left = Seasons.qadaLeft(c, k);
  const y = Seasons.lastRamadanYear(c, k), set = Seasons.qadaFor(c, y);
  const sug = Seasons.lastRamadanMissed(c, k);
  // الاقتراح فقط قبل أن يكتب المستخدم عدداً لرمضان تلك السنة
  const hint = !set && !left && sug && sug.y === y && sug.missed
    ? `<p class="ss-note">رمضان ${sug.y}: ${ssDays(sug.missed)} سجّلت ${['فيه سفراً أو عذراً ولم تصمه', 'فيهما سفراً أو عذراً ولم تصمهما'][sug.missed - 1] || 'فيها سفراً أو عذراً ولم تصمها'}.
        <button class="link-btn" data-ssn="qada-set" data-n="${sug.missed}" data-y="${sug.y}">${['أضفه', 'أضفهما'][sug.missed - 1] || 'أضفها'} إلى القضاء</button></p>` : '';
  const label = left ? `بقي عليك <b>${ssDays(left)}</b> من قضاء رمضان`
    : set ? `أتممت قضاء رمضان ${y} — تقبّل الله` : 'هل بقي عليك أيام من رمضان الماضي؟';
  return `<div class="ss-qada">
    <div class="ss-row"><span>${label}</span>${qadaEditor(left)}</div>
    ${hint}
    ${left ? '<p class="ss-note">سجّل كل يوم تقضيه من بند «صيام قضاء» في قائمة اليوم، فينقص العدد وحده.</p>' : ''}
  </div>`;
}

/* ---------- البطاقات ---------- */
function rajabCard(info) {
  const stamp = `${info.y}-7`;
  if (seasonClosed('rajab', stamp)) return '';
  return `<section class="season" aria-label="شهر رجب">
    <div class="ss-head"><b>شهر رجب</b><small>من الأشهر الحرم</small>${ssClose('rajab', stamp)}</div>
    ${ssAyah(SEASON_TEXTS.sacred)}
    <!-- جملة التنبيه موقوفة حتى يراجعها الشيخ (ورقة المراجعة، البند ٢٥٠) -->
  </section>`;
}

function shabanCard(k, info) {
  const stamp = `${info.y}-8`;
  if (seasonClosed('shaban', stamp)) return '';
  const c = seasonCtx(), toR = Seasons.daysToRamadan(c, k), fasts = Seasons.shabanFasts(c, k);
  const fastedToday = !!getDay(k).v.fast_vol;
  return `<section class="season" aria-label="شهر شعبان">
    <div class="ss-head"><b>شهر شعبان</b><small>${toR ? `بقي على رمضان ${ssDays(toR)} تقريباً` : 'استعداد لرمضان'}</small>${ssClose('shaban', stamp)}</div>
    ${ssHadith(SEASON_TEXTS.shaban)}
    <div class="ss-row"><span>${fasts ? `صمت منه تطوعاً <b>${ssDays(fasts, true)}</b>` : 'صيام التطوع في شعبان'}</span>
      <button class="ss-btn${fastedToday ? ' on' : ''}" data-ssn="fast-vol" aria-pressed="${fastedToday}">${fastedToday ? `${TICK} صمت اليوم` : 'صمت اليوم'}</button></div>
    ${qadaBlock(k)}
    <button class="ss-btn wide" data-rm-open>استعدّ لرمضان</button>
  </section>`;
}

// بعد رمضان (شوال): تذكير بالقضاء إن سجّلت أيام عذر أو سفر ولم تكتب العدد بعد
function shawwalQadaCard(k, info) {
  if (Seasons.qadaFor(seasonCtx(), info.y)) return '';
  const sug = Seasons.lastRamadanMissed(seasonCtx(), k);
  if (!sug || !sug.missed) return '';
  const stamp = `${info.y}-10`;
  if (seasonClosed('qada', stamp)) return '';
  return `<section class="season" aria-label="قضاء رمضان">
    <div class="ss-head"><b>قضاء رمضان</b><small>تقبّل الله صيامك</small>${ssClose('qada', stamp)}</div>
    ${qadaBlock(k)}
  </section>`;
}

// أسبوعان بعد العيد: باب إلى حصاد رمضان في شاشته
function harvestCard(info) {
  const stamp = `${info.y}-10`;
  if (info.d > 15 || seasonClosed('harvest', stamp) || !Seasons.past(seasonCtx(), todayKey()).some(m => m.y === info.y)) return '';
  return `<section class="season" aria-label="حصاد رمضان"><div class="ss-head"><b>حصاد رمضان</b><small>تقبّل الله منك</small>${ssClose('harvest', stamp)}</div>
    <button class="ss-btn wide" data-rm-open>اعرضه</button></section>`;
}

// goal: اختيار عدد الختمات مفتوح (ramadan.js)
function khatmaCard(k, goal = '') {
  const p = Seasons.khatma(seasonCtx(), k);
  if (!p) return '';
  const pct = Math.min(100, Math.round((p.read / p.total) * 100)), today = Number(getDay(k).v.quran) || 0;
  const line = p.done ? `${p.goal > 1 ? 'أتممت ما نويت من الختمات' : 'ختمت القرآن في هذا الشهر'} — تقبّل الله منك.`
    : `${p.read} من ${p.total} صفحة · وردك اليوم ${p.perDay}${today ? `، قرأت منها ${today}` : ''}`;
  return `<section class="season ss-khatma" aria-label="ختمتي في رمضان"><div class="ss-head"><b>ختمتي</b></div>
    <div class="ss-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${p.total}" aria-valuenow="${p.read}" aria-label="صفحات رمضان"><i style="width:${pct}%"></i></div>
    <p class="ss-note">${line}</p>
    <div class="rm-two"><button class="ss-btn on" data-rm="quran">أكمل القراءة</button><button class="ss-btn" data-rm="goal-open" aria-expanded="${!!goal}">تعديل الهدف</button></div>${goal}
  </section>`;
}

// العشر الأواخر: الدعاء، وشريط الليالي (night: الليلة الآن)، والأدلة
function last10Card(k, night) {
  const m = Seasons.month(seasonCtx(), k, k), strip = [];
  for (let n = Seasons.LAST10_FROM + 1; n <= m.len; n++) {
    const v = getDay(addDays(m.from, n - 2)).v, on = v.taraweeh || v.qiyam;   // ليلة ٢١ مساء اليوم العشرين
    strip.push(`<span class="${on ? 'on' : ''}${n === night ? ' now' : ''}" aria-label="ليلة ${n}${on ? '، فيها قيام' : ''}">${n}</span>`);
  }
  return `<section class="season ss-last10" aria-label="العشر الأواخر">
    <div class="ss-dua"><small>دعاء ليلة القدر</small><p>${esc(SEASON_TEXTS.qadr.dua)}</p><small>${esc(SEASON_TEXTS.qadr.ref)}</small></div>
    <div class="rm-nights" style="grid-template-columns:repeat(${strip.length},1fr)">${strip.join('')}</div>
    <details class="ss-more"><summary>الدليل والاعتكاف</summary>
      ${ssHadith(SEASON_TEXTS.last10)}
      ${ssAyah(SEASON_TEXTS.qadrAyah)}
      ${ssHadith(SEASON_TEXTS.qadr)}
      ${ssHadith(SEASON_TEXTS.itikaf)}
    </details>
  </section>`;
}

function fitrCard(info) {
  if (S.settings.fitr === info.fitrYear) {
    return `<p class="ss-done">${TICK}<span>أخرجت زكاة الفطر لهذا العام — تقبّل الله</span><button class="link-btn" data-ssn="fitr-undo">تراجع</button></p>`;
  }
  return `<section class="season ss-fitr" aria-label="زكاة الفطر">
    <div class="ss-head"><b>زكاة الفطر</b><small>${info.m === 10 ? 'قبل صلاة العيد' : 'قبل العيد'}</small></div>
    ${ssHadith(SEASON_TEXTS.fitr)}
    <p class="ss-note">«${esc(SEASON_TEXTS.fitrEarly.text.replace(/\.$/, ''))}» — ${esc(SEASON_TEXTS.fitrEarly.ref)}.</p>
    <button class="ss-btn wide" data-ssn="fitr">أخرجتها</button>
  </section>`;
}

/* ---------- كارت «اليوم» (بدل بطاقات رمضان المتفرقة)، والشاشة في ramadan.js ---------- */
// أين نحن الآن: قبل الفجر أو نهاراً أو بعد المغرب، والعدّاد
const rmNow = (now = new Date(), k = todayKey()) => Seasons.clock(seasonCtx(), k, now, prayerTimesFor(k), prayerTimesFor(addDays(k, 1)));
const rmLeft = ms => { const m = Math.max(0, Math.ceil(ms / 60000)); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
function ramadanTodayCard(k, info) {
  const c = k === todayKey() ? rmNow() : null, out = excuseInfo(k).on;   // يوم فائت مفتوح: بلا عدّاد
  let head = `رمضان · اليوم ${info.d}`, big = '';
  if (c && c.at && !out) { head = c.to === 'maghrib' ? 'باقٍ على الإفطار' : 'باقٍ على نهاية السحور'; big = `<b class="rm-mini" data-at="${c.at.getTime()}">${rmLeft(c.at - Date.now())}</b>`; }
  else if (c && c.to === 'eid') head = 'الليلة ليلة العيد';
  const night = c && c.night >= Seasons.LAST10_FROM + 1 ? `ليلة ${c.night} من العشر الأواخر` : info.last10 ? 'العشر الأواخر' : '';
  const fitr = info.fitr && S.settings.fitr !== info.fitrYear ? 'زكاة الفطر قبل العيد' : '';
  const sub = [night, fitr].filter(Boolean).join(' · ');
  return `<button class="rm-card" data-rm-open aria-label="شاشة رمضان"><span><small>${head}</small>${big}${sub ? `<small>${sub}</small>` : ''}</span><i>شاشة رمضان ‹</i></button>`;
}

// كل بطاقات اليوم بالترتيب: زكاة الفطر، العشر الأواخر، الختم، رجب/شعبان، القضاء بعد رمضان
function seasonHTML(k) {
  if (k !== todayKey() || typeof Seasons === 'undefined' || typeof SEASON_TEXTS === 'undefined') return '';
  const info = Seasons.info(seasonCtx(), k);
  let out = '';
  if (info.ramadan) out += ramadanTodayCard(k, info);   // رمضان كله في شاشته (ramadan.js)
  else if (info.fitr) out += fitrCard(info);            // صباح العيد
  if (info.rajab) out += rajabCard(info);
  if (info.shaban) out += shabanCard(k, info);
  if (info.m === 10 && info.d >= 2) out += harvestCard(info) + shawwalQadaCard(k, info);
  return out;
}

/* ---------- التفاعل ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-ssn]');
  const inTool = view === 'tools' && toolState.open === 'ramadan';
  if (!b || (view !== 'today' && !inTool)) return;
  const k = inTool ? todayKey() : cur, act = b.dataset.ssn, t = todayKey();
  if (act === 'close') {
    closeSeason(b.dataset.id, b.dataset.stamp);
  } else if (act === 'fast-vol') {
    setVal(k, 'fast_vol', getDay(k).v.fast_vol ? null : true);
  } else if (act === 'qada' || act === 'qada-set') {
    const c = seasonCtx(), left = Seasons.qadaLeft(c, t);
    const n = act === 'qada' ? left + Number(b.dataset.delta) : Number(b.dataset.n);
    S.settings.qada = Seasons.setQada(c, n, t, Number(b.dataset.y) || 0);
    save();
  } else if (act === 'fitr') {
    S.settings.fitr = Seasons.info(seasonCtx(), k).fitrYear;
    save();
  } else if (act === 'fitr-undo') {
    S.settings.fitr = 0;
    save();
  } else return;
  render();
});
