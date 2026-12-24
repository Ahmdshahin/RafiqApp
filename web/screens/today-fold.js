'use strict';
/*
 * رفيق — طي أقسام «اليوم»: عرضها وتفاعلها. متى يُطوى القسم في core/fold.js.
 * - ما فتحه المستخدم أو طواه يبقى حتى نهاية اليوم على هذا الجهاز (rafiq.todayFold)، ولبقية الأيام حتى يغادرها.
 * - S.settings.openAll: كل الأقسام مفتوحة دائماً (الإعدادات ← الأوضاع).
 * يعتمد على app.js (S, cur, view, render, esc, TICK, counts, isDone, itemName, secName) و app/prayertimes.js (prayerTimeline, prayerClock).
 */
const TODAY_FOLD_KEY = 'rafiq.todayFold', FOLD_AWAY_MS = 5 * 60000;
const foldUI = { k: '', seen: {}, manual: {}, ids: [], away: 0 };
const FOLD_CHEV = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
const FOLD_CLOCK = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 8v4l2.5 2"/></svg>';
const FOLD_MOON = '<svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/></svg>';
const FOLD_PLUS = '<svg viewBox="0 0 24 24"><path d="M12 6v12M6 12h12"/></svg>';

const foldLeave = () => { foldUI.k = ''; };   // غادر الصفحة: تُحسب الأقسام من جديد حين يعود
function foldEnter(k) {
  foldUI.ids = [];
  if (foldUI.k === k) return;
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(TODAY_FOLD_KEY)); } catch (e) { /* لا شيء */ }
  Object.assign(foldUI, { k, seen: {}, manual: saved && saved.k === k && saved.m ? saved.m : {} });
}
function foldSave() {
  if (foldUI.k !== todayKey()) return;
  try { localStorage.setItem(TODAY_FOLD_KEY, JSON.stringify({ k: foldUI.k, m: foldUI.manual })); } catch (e) { /* تكفي الجلسة */ }
}

function foldTime(sec, tl) {
  if (tl.state[sec.id]) return tl.state[sec.id] === 'none' ? 'any' : tl.state[sec.id];
  if (sec.id !== 'night') return 'any';
  // قيام الليل والوتر: من العشاء، وما بين منتصف الليل والفجر من الليل أيضاً
  if (cur === todayKey() && tl.times.fajr && new Date() < tl.times.fajr) return 'now';
  return tl.state.isha === 'none' || !tl.state.isha ? 'any' : tl.state.isha;
}
const foldRow = (id, cls, icon, name, sub, n = '') => `<button class="fd ${cls}" data-td="${id}" aria-expanded="false">
  <span class="fd-ic" aria-hidden="true">${icon}</span><span class="fd-tx"><b>${name}</b><small>${sub}</small></span>${n ? `<span class="fd-n">${n}</span>` : ''}<span class="fd-ch">${FOLD_CHEV}</span></button>`;

// قسم واحد: { row } سطر مطوي، أو { html } قسم مفتوح. head: عنوانه كما كان، cards: دالة ترسم بنوداً
function foldSection(sec, items, day, k, tl, head, cards) {
  const c = items.filter(it => counts(it, k, day)), left = c.filter(it => !isDone(it, day.v[it.id]));
  const fard = c.find(it => it.type === 'prayer'), time = foldTime(sec, tl);
  const m = Fold.mode({ time, total: c.length, left: left.length, fard: !!fard, fardDone: !!fard && !!day.v[fard.id], extra: sec.id === 'good',
    pastDay: k < todayKey(), manual: foldUI.manual[sec.id], seen: foldUI.seen[sec.id] });
  foldUI.seen[sec.id] = m; foldUI.ids.push(sec.id);
  const name = secName(sec, k), n = `${c.length - left.length} / ${c.length}`;
  if (m === 'open') {
    const now = k === todayKey() && sec.id === tl.current;
    return { html: `<section class="section${now ? ' now-sec' : ''}"><div class="section-head fd-head" data-td="${sec.id}">${now ? head.replace('</h2>', '<i class="now-tag">الآن</i></h2>') : head}
      <button class="fd-ch up" aria-expanded="true" aria-label="طي ${name}">${FOLD_CHEV}</button></div><div class="cards">${cards(items)}</div></section>` };
  }
  // خطوة الأسبوع بين البنود المطوية: نذكرها (step.js)
  const hidden = m === 'fard' ? left.filter(it => it !== fard) : left;
  const mine = hidden.some(it => typeof stepTagHTML === 'function' && stepTagHTML(it.id, k)) ? 'فيه خطوتك · ' : '';
  if (m === 'fard') {
    const others = hidden.length;
    return { html: `<section class="section"><div class="section-head">${head}</div><div class="cards">${cards([fard])}${items.length > 1
      ? `<button class="fd-rest" data-td="${sec.id}" aria-expanded="false"><span>${mine}${others ? `باقي بنود ${name}: ${others}` : `كل بنود ${name}`}</span><span class="fd-ch">${FOLD_CHEV}</span></button>` : ''}</div></section>` };
  }
  if (m === 'ok') return { row: foldRow(sec.id, 'ok', TICK, name, fard ? `اكتملت · ${prayerOptLabel(fard.id, day.v[fard.id], k)}` : 'اكتملت', n) };
  if (m === 'up') return { row: foldRow(sec.id, 'up', FOLD_CLOCK, name, mine + (sec.id === 'night' ? 'بعد العشاء' : prayerClock(tl.times[sec.id])), left.length === c.length ? Fold.count(c.length) : n) };
  if (m === 'extra') {
    const did = items.filter(it => isDone(it, day.v[it.id])).length;
    return { row: foldRow(sec.id, did ? 'part' : 'up', did ? String(did) : FOLD_PLUS, name, did ? `سجّلت ${did} · لا تدخل في النسبة` : 'لا تدخل في النسبة') };
  }
  return { row: foldRow(sec.id, 'part', String(left.length), name, mine + Fold.rest(left.map(it => (it === fard ? 'الصلاة' : itemName(it, k)))), n) };
}
const prayerOptLabel = (id, v, k) => (id === 'dhuhr' && isJumuah(k) ? JUMUAH_OPTS[v] : (PRAYER_OPTS.find(o => o[0] === v) || [])[1]) || '';
// محاسبة الليل: سطر حتى العشاء، ما لم يكتب فيها أو يفتحها
function foldReflect(k, day, tl) {
  if (k !== todayKey() || tl.state.isha !== 'up' || (day.r && (day.r.g || day.r.i)) || foldUI.manual.reflect === 'open') return null;
  return { row: foldRow('reflect', 'up', FOLD_MOON, 'محاسبة الليل', 'دقيقة قبل النوم') };
}
// الأسطر المتجاورة في بطاقة واحدة
function foldJoin(parts) {
  let out = '', rows = '';
  const flush = () => { if (rows) out += `<div class="fd-group">${rows}</div>`; rows = ''; };
  for (const p of parts) { if (!p) continue; if (p.row) rows += p.row; else if (p.html) { flush(); out += p.html; } }
  flush();
  const all = foldUI.ids.every(id => foldUI.seen[id] === 'open');
  return foldUI.ids.length ? `<div class="fd-all"><span>أقسام اليوم</span><button class="link-btn" data-td-all="${all ? 0 : 1}">${all ? 'طي الأقسام' : 'فتح الكل'}</button></div>${out}` : out;
}

// يفتح قسم بند قبل القفز إليه (الشريط العلوي والتنبيهات)
function foldReveal(id, k = cur) {
  const sec = id === 'reflect' ? 'reflect' : BY_ID[id] && BY_ID[id].section.id;
  if (!sec || S.settings.openAll) return;
  foldEnter(k);
  foldUI.manual[sec] = 'open';
  foldSave();
}
document.addEventListener('click', e => {
  if (view !== 'today' || !e.target.closest) return;
  const all = e.target.closest('[data-td-all]'), one = !all && e.target.closest('[data-td]');
  if (all) {
    if (all.dataset.tdAll === '1') foldUI.manual = Object.fromEntries([...foldUI.ids, 'reflect'].map(id => [id, 'open']));
    else { foldUI.manual = {}; foldUI.seen = {}; }
  } else if (one) foldUI.manual[one.dataset.td] = one.classList.contains('fd-head') ? 'closed' : 'open';
  else return;
  foldSave();
  render();
  if (one && e.detail === 0) { const el = document.querySelector(`[data-td="${one.dataset.td}"]`), b = el && (el.matches('button') ? el : el.querySelector('button')); if (b) b.focus({ preventScroll: true }); }   // لوحة المفاتيح
});
// رجع إلى التطبيق بعد غياب: كأنه فتح الصفحة من جديد
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { foldUI.away = Date.now(); return; }
  if (view !== 'today' || !foldUI.away || Date.now() - foldUI.away < FOLD_AWAY_MS || /INPUT|TEXTAREA/.test((document.activeElement || {}).tagName)) return;
  foldLeave(); render();
});
