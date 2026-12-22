'use strict';
/*
 * رفيق — الدعاء: «بِمَ تشعر؟» — شرائح وبحث بالحال أعلى صفحة الدعاء
 * الكلمات والمراجع في core/moods.js، والبطاقات نفسها من dua.js. البحث يحدّث النتائج فقط (لا render) حتى لا يفقد الحقل التركيز.
 * يعتمد على: core/moods.js و dua.js (duaData, duaState, DUA_BY_ID, verseCardHTML, hisnCardHTML, duaHisnLabel) و app.js (esc).
 */
const moodState = { q: '', id: null };
const moodOn = () => !!(moodState.id || moodState.q.trim());
function moodReset() { moodState.q = ''; moodState.id = null; }

// مراجع الأحوال ← بطاقات بلا تكرار (النص الواحد قد يرد في بابين)
function moodCards(moods) {
  const seen = new Set(), out = [];
  const verse = k => { if (!seen.has(k) && duaData.verses[k]) { seen.add(k); out.push(verseCardHTML(k)); } };
  const hisn = sid => duaData.hisn[String(sid)].items.filter(it => !seen.has(it.text)).forEach((it, i) => {
    seen.add(it.text);
    out.push(`${i ? '' : `<p class="du-mood-src">حصن المسلم · ${esc(duaHisnLabel(sid))}</p>`}${hisnCardHTML(it)}`);   // اسم الباب مرة واحدة فوقه
  });
  for (const ref of moods.flatMap(m => m.items)) {
    const type = ref[0], id = ref.slice(2);
    if (type === 'v') verse(id);
    else if (type === 's') hisn(id);
    else { const c = DUA_BY_ID[id]; if (c.group) duaData.groups[c.group].forEach(verse); else c.hisn.forEach(hisn); }
  }
  return out;
}
function moodResultsHTML() {
  if (!moodOn()) return '';
  const r = moodState.id ? { urgent: false, moods: [Moods.BY_ID[moodState.id]] } : Moods.find(moodState.q);
  const cards = moodCards(r.moods.slice(0, 3));
  if (!cards.length) return `<div class="rq-note" role="status">لم نجد ما يطابق. اكتب كلمة واحدة مثل «قلق» أو «دين»، أو اختر من الشرائح.</div>`;
  return `${r.urgent ? `<div class="rq-note du-urgent" role="alert">سلامتك تهمّنا. إن كنت تفكّر في إيذاء نفسك فلا تبقَ وحدك: كلّم الآن شخصاً تثق به، أو اتصل بالطوارئ في بلدك، أو اذهب إلى أقرب مستشفى.</div>` : ''}
    <div class="dk-items" style="--dk-fs:${FONT_SIZES[adhkarFont()]}px">${cards.join('')}</div>
    <div class="rq-note">هذه أدعية مختارة من نصوص التطبيق نفسها. وفي المرض أو الضيق الشديد اطلب المساعدة أيضاً من طبيب أو شخص تثق به، وللفتوى اسأل أهل العلم.</div>`;
}
function moodSearchHTML() {
  return `<h2 class="dk-sec">بِمَ تشعر؟</h2>
  <label class="nm-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></svg>
    <input type="search" id="duMood" maxlength="80" autocomplete="off" placeholder="قلقان، مديون، عندي امتحان…" value="${esc(moodState.q)}" aria-label="ابحث عن دعاء بحالك"></label>
  <div class="ts-chips du-mood" role="group" aria-label="اختر حالك">${Moods.LIST.filter(m => m.chip).map(m =>
    `<button class="chip" data-du-mood="${m.id}" aria-pressed="${moodState.id === m.id}">${m.title}</button>`).join('')}</div>
  <div id="duMoodList" aria-live="polite">${moodResultsHTML()}</div>`;
}
function moodRefresh() {
  const list = document.getElementById('duMoodList'), browse = document.getElementById('duBrowse');
  if (!list || !browse) return;
  list.innerHTML = moodResultsHTML(); browse.hidden = moodOn();
  document.querySelectorAll('[data-du-mood]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.duMood === moodState.id)));
}
// ضغطة على شريحة: تختارها، والثانية تعيد الأبواب
function moodClick(t) {
  const b = t.closest('[data-du-mood]');
  if (!b) return false;
  moodState.id = moodState.id === b.dataset.duMood ? null : b.dataset.duMood;
  moodState.q = '';
  const inp = document.getElementById('duMood'); if (inp) inp.value = '';
  moodRefresh();
  return true;
}
document.addEventListener('input', e => {
  if (e.target.id !== 'duMood' || !duaData) return;
  moodState.q = e.target.value; moodState.id = null;
  moodRefresh();
});
