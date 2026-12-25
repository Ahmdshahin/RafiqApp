'use strict';
/*
 * رفيق — شاشة رمضان: أداة تتبدّل مع الوقت (استعداد قبله، نهاره وليله، ثم الحصاد)، وكارتها في «اليوم» (ui/seasons.js).
 * - تجمع الموجود: البنود من cardHTML (today.js) فهي تسجيل «اليوم» نفسه، والبطاقات من ui/seasons.js، والعدّاد من times.js.
 * - الحساب في core/seasons.js (clock, month, past)، وضبط أول الشهر في core/hilal.js.
 * - تُحفظ في الإعدادات فتتزامن: hilal (ضبط الشهر)، ramKhatma (عدد الختمات)، suhoor (تذكير السحور؛ نصّه في core/reminders.js).
 */
const rmUI = { page: '', year: 0, goal: false };   // '' الرئيسية | 'month' الشهر | 'past' حصاد سنة
const rmSet = patch => { S.settings = { ...S.settings, ...patch }; save(); render(); setTimeout(pushSync, 300); };   // الخادم يحتاج السحور وضبط الشهر فوراً
const rmSeg = (act, cur, opts, label) => `<div class="seg wide" role="group" aria-label="${label}" style="grid-template-columns:repeat(${opts.length},1fr)">${opts.map(([v, t]) =>
  `<button data-rm="${act}" data-v="${v}" aria-pressed="${v === cur}">${t}</button>`).join('')}</div>`;
const rmBack = act => `<div class="topbar"><button class="circle-btn" ${act} aria-label="رجوع">›</button><span></span><span style="width:44px"></span></div>`;
const rmNights = n => (n === 1 ? 'ليلة واحدة' : n === 2 ? 'ليلتان' : n <= 10 ? `${n} ليالٍ` : `${n} ليلة`);

/* ---------- أجزاء الشاشة ---------- */
function rmHero(c, info, k) {
  if (excuseInfo(k).on) return `<div class="pt-hero"><small>رمضان · اليوم ${info.d}</small><b>أيام العذر</b><span class="pt-at">لكِ الذكر والدعاء، والقضاء بعد رمضان</span></div>`;
  if (!c) return `<div class="pt-hero"><small>رمضان</small><b>اليوم ${info.d}</b></div>`;
  if (c.to === 'eid') return '<div class="pt-hero"><small>انقضى رمضان</small><b>الليلة ليلة العيد</b><span class="pt-at">تقبّل الله منك</span></div>';
  if (c.night > Seasons.LAST10_FROM) return `<div class="pt-hero"><small>${c.night % 2 ? 'من الليالي الوترية' : 'العشر الأواخر'}</small><b>الليلة: ليلة ${c.night}</b>
    ${c.at ? `<span class="pt-at">ينتهي الليل بأذان الفجر ${tm(c.at)}</span><span class="pt-cd">باقٍ <span id="ptCountdown" data-at="${c.at.getTime()}">${countdownText(c.at - Date.now())}</span></span>` : ''}</div>`;
  const pc = c.at ? Math.min(100, Math.max(0, (Date.now() - c.from) / (c.at - c.from) * 100)) : 0;
  const ends = c.to === 'maghrib' ? ['الفجر', 'المغرب'] : ['المغرب', 'الفجر'];
  return `<div class="pt-hero rm-hero"><small>${c.to === 'maghrib' ? 'باقٍ على الإفطار' : 'باقٍ على نهاية السحور'}</small>
    ${c.at ? `<b><span id="ptCountdown" data-at="${c.at.getTime()}">${countdownText(c.at - Date.now())}</span></b>
    <div class="ss-bar" aria-hidden="true" data-from="${c.from.getTime()}"><i style="width:${pc.toFixed(1)}%"></i></div>
    <div class="rm-ends"><span>${ends[0]} ${tm(c.from)}</span><span>${ends[1]} ${tm(c.at)}</span></div>` : ''}</div>`;
}
// بنود «اليوم» نفسها؛ day: اليوم الذي تُسجَّل فيه (بعد منتصف الليل: الليلة لليوم السابق)
const rmIsha = day => { const p = prayerTimesFor(day); return p ? `بعد العشاء ${tm(p.isha)}` : ''; };
const RM_AS = {   // عنوان البند وسطره في الشاشة؛ التسجيل هو نفسه
  fast_ramadan: () => ({ name: 'صيام اليوم' }),
  taraweeh: day => { const n = getDay(addDays(day, -1)).v.taraweeh, sub = n ? `أمس ${n} ${n <= 10 ? 'ركعات' : 'ركعة'}` : rmIsha(day); return n === 2 ? { sub: 'أمس ركعتان' } : sub ? { sub } : {}; },
  witr: () => ({ sub: 'بعد التراويح أو آخر الليل' }),
};
function rmRows(ids, day) {
  const d = getDay(day), items = ids.map(id => BY_ID[id]).filter(it => visibleOn(it, day) && !excusedOut(it, d, day));
  if (!items.length) return '';
  return `<section class="section" data-rm-day="${day}">${day !== todayKey() ? `<div class="section-head"><h2>تُسجَّل ليوم ${esc(fmt(FMT_WEEKDAY, day))}، فالليلة ليلته</h2></div>` : ''}
    <div class="cards">${items.map(it => cardHTML({ ...it, ...(RM_AS[it.id] ? RM_AS[it.id](day) : {}) }, d, day)).join('')}</div></section>`;
}
function rmIftarDua() {
  const t = duaData && duaData.hisn['68'].items[0].text;
  return t ? `<section class="season rm-iftar"><div class="ss-head"><b>دعاء الإفطار</b></div><div class="ss-dua"><p>${esc(t.replace(/^\(\(|\)\)\.?$/g, ''))}</p></div>
    <button class="link-btn" data-rm="duas">حصن المسلم · باقي الأدعية</button></section>` : '';
}
const rmGoal = () => rmSeg('goal', Seasons.khatmaGoal(S.settings), [[1, 'واحدة'], [2, 'اثنتان'], [3, 'ثلاث']], 'عدد الختمات');
function rmSuhoor() {
  const f = prayerTimesFor(addDays(todayKey(), 1)), at = f && isRamadan(addDays(todayKey(), 1)) ? ` · ${tm(new Date(f.fajr.getTime() - Reminders.AT.suhoorBefore * 60000))}` : '';
  const muted = !S.settings.suhoor ? '' : S.settings.ramadanAuto ? notifMutedText() : 'وضع رمضان متوقف من الإعدادات.';
  return `<div class="panel rm-sw"><label class="check-row"><span>ذكّرني بالسحور<small>قبل الفجر بـ${AR_NUM(Reminders.AT.suhoorBefore)} دقيقة في رمضان${at}. إشعار عادي، وليس منبّهاً${muted ? `. ${muted}` : ''}</small></span>
    <span class="switch"><input type="checkbox" id="rmSuhoor" ${S.settings.suhoor ? 'checked' : ''}><i></i></span></label></div>`;
}
// ضبط أول رمضان حسب البلد
function rmStart(k) {
  const y = hijriOf(k).y, base = Hilal.calendar(hijriBase, k).from, e = Hilal.entry(S.settings.hilal, y) || { s: 0 };
  return `<div class="panel"><h3>متى ${k < base ? 'يبدأ' : 'بدأ'} رمضان في بلدك؟</h3>${rmSeg('start', e.s, [[-1, 'قبله بيوم'], [0, esc(fmt(FMT_SHORT, base))], [1, 'بعده بيوم']], 'أول رمضان')}
    <p class="note rm-note">التقويم أم القرى، وقد تختلف الرؤية. يضبط الأيام والعشر والعيد.</p></div>`;
}
function rmEnd(k, ask) {
  const y = hijriOf(k).y, e = Hilal.entry(S.settings.hilal, y) || { n: null };
  if (ask && e.n) return '';
  return `<div class="panel"><h3>${ask ? 'هل غداً العيد في بلدك؟' : 'كم يوماً كان رمضان؟'}</h3>${rmSeg('len', e.n, [[29, ask ? 'نعم، العيد' : '29 يوماً'], [30, ask ? 'رمضان 30 يوماً' : '30 يوماً']], 'طول رمضان')}
    <p class="note rm-note">${e.n ? '<button class="link-btn" data-rm="len" data-v="0">حسب التقويم</button>' : 'إن لم تُجب نتبع التقويم.'}</p></div>`;
}

/* ---------- الشاشات ---------- */
const rmTitle = (t, s) => `<h1 class="large-title">${t}</h1><p class="subtitle">${s}</p>`;
function rmMain(k, info) {
  const c = rmNow(), on = c && c.to !== 'maghrib', early = c && c.day !== k, m = Seasons.month(seasonCtx(), k, k);
  const pt = prayerTimesFor(k), after = pt ? Date.now() - pt.maghrib : -1;
  const l10 = info.last10 && c && c.to !== 'eid' && !(early && info.d === Seasons.LAST10_FROM), day = c ? c.day : k;
  const rows = early ? rmRows(['taraweeh', 'witr'], day)
    : rmRows(c && c.to === 'eid' ? ['fast_ramadan', 'witr'] : on ? ['fast_ramadan', 'taraweeh', 'witr'] : ['fast_ramadan', 'taraweeh'], k);
  return `${rmBack('data-tool-back')}${rmTitle(l10 ? 'العشر الأواخر' : `رمضان ${info.y}`, `${c && c.night ? `ليلة ${c.night}` : `اليوم ${info.d}`} · ${esc(fmt(FMT_DAY, k))}`)}
  ${rmHero(c, info, k)}
  ${after >= 0 && after < 30 * 60000 ? rmIftarDua() : ''}
  ${l10 && c.night ? last10Card(k, c.night) + rmRows(['qadr_dua', 'qiyam', 'itikaf'], day) : ''}
  ${info.fitr ? fitrCard(info) : ''}
  ${info.d === 29 ? rmEnd(k, true) : ''}
  ${rows}
  ${l10 && !c.night ? last10Card(k, 0) + rmRows(['qadr_dua', 'qiyam', 'itikaf'], day) : ''}
  ${khatmaCard(k, rmUI.goal ? rmGoal() : '')}
  <button class="panel rm-link" data-rm="month"><span><b>الشهر</b><small>صمت ${ssDays(m.fasted, true)} · تراويح ${rmNights(m.nights)}</small></span><i>عرض ‹</i></button>
  ${rmSuhoor()}`;
}
function rmPrep(k, toR) {
  const h = hijriOf(k), near = h.m === 8 && h.d >= 28;
  const per = Math.ceil(Seasons.khatmaGoal(S.settings) * Seasons.MUSHAF_PAGES / 29);
  return `${rmBack('data-tool-back')}${rmTitle('استعداد لرمضان', esc(hijriText(k)))}
  <div class="pt-hero"><small>باقٍ على رمضان تقريباً</small><b>${ssDays(toR)}</b><span class="pt-at">${esc(fmt(FMT_DAY, addDays(k, toR)))}</span></div>
  ${near ? rmStart(k) : ''}
  <section class="season"><div class="ss-head"><b>قضاء رمضان الماضي</b></div>${qadaBlock(k)}</section>
  <div class="panel"><h3>كم ختمة تنوي؟</h3>${rmGoal()}<p class="note rm-note">نحو ${per} صفحة كل يوم، أي ${Math.round(per / 5)} تقريباً مع كل صلاة.</p></div>
  ${rmSuhoor()}${rmPastList(k)}`;
}
const RM_STATE = { fast: 'صيام', ex: 'عذر أو سفر', none: 'لم يُسجَّل', now: 'اليوم', up: 'قادم' };
function rmMonthGrid(m) {
  const pad = (dateOf(m.from).getDay() + 1) % 7;
  return `<div class="rm-cal"><small>${['سبت', 'أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة'].join('</small><small>')}</small>${'<span></span>'.repeat(pad)}${m.days.map(x =>
    `<button class="${x.state}${x.k === todayKey() ? ' today' : ''}" data-rm="day" data-v="${x.k}" ${x.state === 'up' ? 'disabled' : ''} aria-label="${x.d} رمضان، ${esc(fmt(FMT_SHORT, x.k))}: ${RM_STATE[x.state]}">${x.d}</button>`).join('')}</div>
    <div class="rm-key"><span><i class="fast"></i>صيام</span><span><i class="ex"></i>عذر أو سفر</span><span><i class="none"></i>لم يُسجَّل</span></div>`;
}
function rmMonth(k) {
  const m = Seasons.month(seasonCtx(), k, k);
  return `${rmBack('data-rm="home"')}${rmTitle('الشهر', `${esc(fmt(FMT_SHORT, m.from))} إلى ${esc(fmt(FMT_SHORT, addDays(m.from, m.len - 1)))} تقريباً`)}
  <div class="panel">${rmMonthGrid(m)}</div>
  <div class="panel"><p class="note">صمت ${ssDays(m.fasted, true)}${m.missed ? ` · أفطرت ${ssDays(m.missed, true)} في سفر أو عذر` : ''}<br>تراويح ${rmNights(m.nights)} · قرأت ${m.pages} صفحة</p></div>
  ${rmStart(k)}${hijriOf(k).d >= 29 ? rmEnd(k) : ''}`;
}
function rmHarvest(m, k, back) {
  const tile = (n, t) => `<div class="panel"><b>${n}</b><small>${t}</small></div>`;
  const kh = Math.floor(m.pages / Seasons.MUSHAF_PAGES), rest = m.pages % Seasons.MUSHAF_PAGES;
  const latest = m.y === Seasons.lastRamadanYear(seasonCtx(), k), shawwal = hijriOf(k).m === 10 && hijriOf(k).y === m.y;
  return `${rmBack(back)}${rmTitle(`رمضان ${m.y}`, 'تقبّل الله منك')}
  ${shawwal && hijriOf(k).d === 1 && S.settings.ramadanAuto ? fitrCard(Seasons.info(seasonCtx(), k)) : ''}
  <div class="rm-tiles">${tile(m.fasted, m.fasted > 2 && m.fasted <= 10 ? 'أيام صيام' : 'يوم صيام')}${tile(m.nights, m.nights > 2 && m.nights <= 10 ? 'ليالي تراويح' : 'ليلة تراويح')}${kh ? tile(kh, `ختمة${rest ? `، و${rest} صفحة` : ''}`) : tile(rest, 'صفحة من القرآن')}${tile(m.nights10, 'ليالي قيام في العشر')}</div>
  <div class="panel">${rmMonthGrid(m)}</div>
  ${latest ? `<section class="season"><div class="ss-head"><b>القضاء</b></div>${qadaBlock(k)}</section>` : ''}
  ${shawwal ? rmStart(k) + rmEnd(k) : ''}
  ${back === 'data-tool-back' ? rmPastList(k, m.y) : ''}<p class="footnote">الأرقام من سجلّك وحده.</p>`;
}
function rmPastList(k, except) {
  return Seasons.past(seasonCtx(), k).filter(m => m.y !== except).map(m =>
    `<button class="panel rm-link" data-rm="past" data-v="${m.y}"><span><b>رمضان ${m.y}</b><small>صمت ${ssDays(m.fasted, true)}</small></span><i>عرض ‹</i></button>`).join('');
}
function renderRamadan() {
  const k = todayKey(), c = seasonCtx(), info = Seasons.info(c, k), ram = info.m === 9;
  if (rmUI.page === 'month' && ram) return rmMonth(k);
  const all = Seasons.past(c, k), one = rmUI.page === 'past' && all.find(m => m.y === rmUI.year);
  if (one) return rmHarvest(one, k, 'data-rm="home"');
  if (ram) return rmMain(k, info);
  const toR = Seasons.daysToRamadan(c, k);
  if (toR) return rmPrep(k, toR);
  if (all.length) return rmHarvest(all[0], k, 'data-tool-back');
  return `${rmBack('data-tool-back')}${rmTitle('رمضان', 'تظهر هنا شاشة رمضان حين يقترب، ثم حصاده بعد العيد.')}${info.m === 10 ? rmStart(k) : ''}`;
}
Object.assign(TOOLS_BY_ID.ramadan, { ready: true, render: renderRamadan, onRender: open => { if (!open) Object.assign(rmUI, { page: '', goal: false }); } });   // العدّاد: times.js

/* ---------- بطاقته في صفحة الأدوات: كم بقي على رمضان، وفيه على الإفطار أو السحور ---------- */
function ramadanToolCard() {
  const k = todayKey(), c = seasonCtx(), ram = c.hijri(k).m === 9, now = ram && !excuseInfo(k).on ? rmNow() : null;
  let sub = 'العدّاد والختمة والشهر وحصاده', big = '', unit = '';
  if (now && now.at) { sub = now.to === 'maghrib' ? 'باقٍ على الإفطار' : 'باقٍ على نهاية السحور'; big = `<b class="rm-mini" data-at="${now.at.getTime()}">${rmLeft(now.at - Date.now())}</b>`; }
  else if (ram) sub = `اليوم ${c.hijri(k).d}`;
  else {
    const n = Seasons.daysToRamadan(c, k, 385);
    if (n) { sub = `باقٍ عليه تقريباً · ${esc(fmt(FMT_SHORT, addDays(k, n)))}`; big = `<b>${n === 1 ? 'غداً' : n === 2 ? 'يومان' : n}</b>`; unit = n > 2 ? (n <= 10 ? 'أيام' : 'يوماً') : ''; }
  }
  return `<button class="tl-wide tl-ram" data-tool="ramadan"><span class="tl-ic lg">${toolIcon('ramadan')}</span>
    <span class="tl-wide-text"><b>رمضان</b><small>${sub}</small></span>${big ? `<span class="tl-count">${big}${unit ? `<small>${unit}</small>` : ''}</span>` : ''}</button>`;
}

/* ---------- التفاعل ---------- */
const rmHilal = patch => rmSet({ hilal: Hilal.set(S.settings.hilal, hijriOf(todayKey()).y, patch) });
onToolClick('ramadan', e => {
  const b = e.target.closest('[data-rm]');
  if (!b) return;
  const v = b.dataset.v;
  switch (b.dataset.rm) {
    case 'home': rmUI.page = ''; break;
    case 'month': rmUI.page = 'month'; break;
    case 'past': rmUI.page = 'past'; rmUI.year = +v; break;
    case 'goal-open': rmUI.goal = !rmUI.goal; render(); return;
    case 'goal': rmSet({ ramKhatma: +v }); return;
    case 'start': rmHilal({ s: +v, n: null }); return;
    case 'len': rmHilal({ n: +v || null }); return;
    case 'quran': openTool('quran'); return;
    case 'duas': duaState.cat = 'iftar'; openTool('dua'); return;
    case 'day': toolState.open = null; view = 'today'; cur = v; break;
    default: return;
  }
  render(); window.scrollTo(0, 0);
});
document.addEventListener('change', e => { if (e.target.id === 'rmSuhoor') { rmSet({ suhoor: e.target.checked }); if (e.target.checked) maybeAskNotify(); } });
// كارت «اليوم»، وتسجيل البنود من الشاشة في يومها هي لا في اليوم المفتوح في «اليوم»
function rmPin(e) {   // ضغطة أو عدد مكتوب
  const box = e.target.closest && e.target.closest('[data-rm-day]');
  if (!box || cur === box.dataset.rmDay) return;
  const was = cur;
  cur = box.dataset.rmDay;
  setTimeout(() => { cur = was; }, 0);
}
document.addEventListener('click', e => {
  if (e.target.closest && e.target.closest('[data-rm-open]')) { view = 'tools'; openTool('ramadan'); return; }
  rmPin(e);
}, true);
document.addEventListener('change', rmPin, true);
setInterval(() => {
  const bar = document.querySelector('.rm-hero .ss-bar'), at = document.getElementById('ptCountdown');
  if (bar && at) bar.firstElementChild.style.width = `${Math.min(100, (Date.now() - bar.dataset.from) / (at.dataset.at - bar.dataset.from) * 100).toFixed(1)}%`;
  const dua = document.querySelector('.rm-iftar'), pt = dua && prayerTimesFor(todayKey());
  if (pt && Date.now() - pt.maghrib >= 30 * 60000) dua.remove();   // انقضت نصف الساعة والشاشة مفتوحة
  const el = document.querySelector('.rm-mini');
  if (!el) return;
  const left = el.dataset.at - Date.now();
  if (left > 0) el.textContent = rmLeft(left); else if ((view === 'today' || (view === 'tools' && !toolState.open)) && !/INPUT|TEXTAREA/.test((document.activeElement || {}).tagName)) render();
}, 20000);
