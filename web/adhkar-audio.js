'use strict';
/*
 * رفيق — صوت الأذكار: تسجيلات موقع «حصن المسلم» الرسمي، بنفس أرقام الأذكار في data/adhkar.json.
 * - ▶ أعلى الفئة: يشغّل ما بقي من أذكارها بالترتيب.  ▶ على الذكر (جنب المشاركة): هذا الذكر وحده.
 * - كل تسجيل = الذكر مرة واحدة: عند انتهائه ينقص العدّاد واحداً (كاللمس)، ويُعاد حتى يصل صفراً، ثم التالي.
 * - لا زر لذكر بلا تسجيل مطابق: المضاف من خارج الكتاب (it.src)، والأذكار الستة ذات صيغة المساء (it.evening)
 *   في المساء — تسجيلها بلفظ الصباح فلا يطابق النص المعروض.
 * - صوت واحد في التطبيق (AudioFocus)، وشريط التشغيل نفسه الذي في المصحف (playerBarHTML).
 * يعتمد على: adhkar.js (adhkarState, CAT_BY_ID, catItems, remainingFor, adhkarProgress, tapDhikr, EVE_NOTE, dkpGo)،
 * ui/common.js (PLAY_IC, PAUSE_IC, AR_NUM, playerBarHTML)، infra/audio.js (AudioFocus)، app.js (esc, toast).
 */
const dkHasAudio = (cat, it) => !it.src && !(cat.only === 'evening' && it.evening);
const dkAudioURL = id => `https://www.hisnmuslim.com/audio/ar/${id}.mp3`;
const dkPlay = { on: false, paused: false, cat: null, queue: [], i: 0, el: null };
const dkCat = () => (dkPlay.cat && CAT_BY_ID[dkPlay.cat]) || null;
const dkItem = () => { const cat = dkCat(); return cat ? catItems(cat).find(x => x.id === dkPlay.queue[dkPlay.i]) : null; };
const dkPlayingId = () => (dkPlay.on && adhkarState.cat === dkPlay.cat ? dkPlay.queue[dkPlay.i] : null);

/* ---------- الأزرار وشريط التشغيل ---------- */
function dkPlayAllHTML(cat) {
  if (!catItems(cat).some(it => dkHasAudio(cat, it))) return '';
  const on = dkPlay.on && dkPlay.cat === cat.id && !dkPlay.paused;
  return `<button class="circle-btn sm q-playbtn" data-dk-playall aria-label="${on ? 'إيقاف مؤقت' : 'استمع للأذكار'}">${on ? PAUSE_IC : PLAY_IC}</button>`;
}
function dkPlayBtnHTML(cat, it) {
  if (!dkHasAudio(cat, it)) return '';
  const on = dkPlayingId() === it.id && !dkPlay.paused;
  return `<button class="circle-btn sm q-playbtn dk-play" data-dk-play="${it.id}" aria-label="${on ? 'إيقاف مؤقت' : 'استمع لهذا الذكر'}">${on ? PAUSE_IC : PLAY_IC}</button>`;
}
// أول كلمات الذكر كما يُعرض (صيغة المساء في المساء)
function dkTitle(cat, it) {
  const words = (cat.only === 'evening' && it.evening ? it.evening : it.text).replace(EVE_NOTE, '')
    .replace(/[()﴿﴾«»[\]]/g, ' ').trim().split(/\s+/);
  return words.slice(0, 4).join(' ') + (words.length > 4 ? '…' : '');
}
function dkPlayerHTML() {
  const cat = dkCat(), it = dkItem();
  if (!dkPlay.on || !it || adhkarState.cat !== dkPlay.cat) return '<div id="dkPlayer" hidden></div>';
  const left = remainingFor(cat.id, it, adhkarProgress());
  const sub = [
    dkPlay.queue.length > 1 ? `${AR_NUM(dkPlay.i + 1)} من ${AR_NUM(dkPlay.queue.length)}` : '',
    it.repeat > 1 && left > 0 ? `المرة ${AR_NUM(it.repeat - left + 1)} من ${AR_NUM(it.repeat)}` : '',
    'حصن المسلم',
  ].filter(Boolean).join(' · ');
  return playerBarHTML({
    id: 'dkPlayer', label: 'مشغّل الأذكار', paused: dkPlay.paused, pause: 'data-dk-pause', stop: 'data-dk-stop', stopLabel: 'إيقاف الصوت',
    info: `<button data-dk-goto="${it.id}">${esc(dkTitle(cat, it))}</button><small>${sub}</small>`,
  });
}
// تحديث الأزرار والذكر المضيء وشريط التشغيل في مكانها (follow: انتقل إلى الذكر الجاري)
function dkSync(follow) {
  const id = dkPlayingId();
  document.querySelectorAll('.dk-card.playing').forEach(x => x.classList.remove('playing'));
  document.querySelectorAll('[data-dk-play]').forEach(b => { b.outerHTML = dkPlayBtnHTML({ only: null }, { id: Number(b.dataset.dkPlay) }); });
  const top = document.querySelector('[data-dk-playall]'), cat = adhkarState.cat && CAT_BY_ID[adhkarState.cat];
  if (top && cat) top.outerHTML = dkPlayAllHTML(cat);
  const bar = document.getElementById('dkPlayer');
  if (bar) bar.outerHTML = dkPlayerHTML();
  if (!id) return;
  const card = document.querySelector(`.dk-card[data-dk="${id}"]`), page = document.querySelector(`.dkp-page[data-dk="${id}"]`);
  if (card) card.classList.add('playing');
  if (follow && card) card.scrollIntoView({ block: 'center', behavior: 'smooth' });
  if (follow && page) dkpGo(Number(page.dataset.dkp));
  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.metadata = new MediaMetadata({ title: dkTitle(dkCat(), dkItem()), artist: 'حصن المسلم', album: dkCat().title });
      navigator.mediaSession.setActionHandler('play', () => { if (dkPlay.paused) dkPauseToggle(); });
      navigator.mediaSession.setActionHandler('pause', () => { if (!dkPlay.paused) dkPauseToggle(); });
    } catch (e) { /* غير مدعوم */ }
  }
}

/* ---------- التشغيل ---------- */
function dkAudioEl() {
  if (dkPlay.el) return dkPlay.el;
  const a = new Audio();
  a.preload = 'auto';
  a.addEventListener('ended', dkEnded);
  a.addEventListener('error', () => { if (dkPlay.on && a.getAttribute('src')) { dkStop(); toast('تعذّر تشغيل الذكر — تحقق من الاتصال'); } });
  return (dkPlay.el = a);
}
function dkStart(cat, ids) {
  AudioFocus.claim('adhkar', dkStop);   // يوقف التلاوة أو الإذاعة (infra/audio.js)
  Object.assign(dkPlay, { on: true, paused: false, cat: cat.id, queue: ids, i: 0 });
  dkPlayCurrent(true);
}
function dkPlayCurrent(follow) {
  const el = dkAudioEl();
  el.src = dkAudioURL(dkPlay.queue[dkPlay.i]);
  el.play().catch(() => { /* يُعالج في error */ });
  dkSync(follow);
}
// انتهى التسجيل: مرة من العدّ، ثم إعادة حتى يكتمل، ثم الذكر التالي
function dkEnded() {
  const cat = dkCat(), it = dkItem();
  if (!dkPlay.on || !it) return;
  const left = remainingFor(cat.id, it, adhkarProgress());
  if (left > 0 && adhkarState.cat === cat.id) tapDhikr(cat, it.id);
  if (left > 1) { dkPlay.el.currentTime = 0; dkPlay.el.play().catch(() => {}); dkSync(false); return; }
  if (dkPlay.i < dkPlay.queue.length - 1) { dkPlay.i++; dkPlayCurrent(true); } else dkStop();
}
function dkPauseToggle() {
  const el = dkAudioEl();
  if (dkPlay.paused) { el.play().catch(() => {}); dkPlay.paused = false; } else { el.pause(); dkPlay.paused = true; }
  dkSync(false);
}
function dkStop() {
  if (dkPlay.el) { dkPlay.el.pause(); dkPlay.el.removeAttribute('src'); dkPlay.el.load(); }
  dkPlay.on = false; dkPlay.paused = false;
  AudioFocus.release('adhkar');
  dkSync(false);
}

// نقرات الصوت داخل فئة الأذكار — يستدعيها معالج adhkar.js قبل «عدّ الذكر»؛ تُرجع true إن عالجت النقرة
function dkAudioClick(t, cat) {
  if (t.closest('[data-dk-playall]')) {
    if (dkPlay.on && dkPlay.cat === cat.id) { dkPauseToggle(); return true; }
    const p = adhkarProgress(), ids = catItems(cat).filter(it => dkHasAudio(cat, it) && remainingFor(cat.id, it, p) > 0).map(it => it.id);
    if (ids.length) dkStart(cat, ids); else toast('أتممت الأذكار كلها — اضغط «إعادة» للبدء من جديد');
    return true;
  }
  const one = t.closest('[data-dk-play]');
  if (one) {
    const id = Number(one.dataset.dkPlay);
    if (dkPlayingId() === id) dkPauseToggle(); else dkStart(cat, [id]);
    return true;
  }
  if (t.closest('[data-dk-pause]')) { dkPauseToggle(); return true; }
  if (t.closest('[data-dk-stop]')) { dkStop(); return true; }
  if (t.closest('[data-dk-goto]')) { dkSync(true); return true; }
  return false;
}
