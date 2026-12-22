'use strict';
/*
 * رفيق — الختمة الجماعية: شاشاتها داخل أداة القرآن (qState.screen === 'khatma')، وبطاقة «ختماتي» في فهرس المصحف.
 * - المنطق والنصوص في core/khatma.js، والحكم في القاعدة (supabase/khatma.sql). هنا العرض والتفاعل فقط.
 * - آخر ما وصل من الخادم يُحفظ على الجهاز، فتظهر الختمات بلا إنترنت؛ والحجز والدعوات تحتاج اتصالاً.
 * - القراءة في المصحف نفسه (quran.js) مع شريط صغير، والصفحات تُحسب في الورد كالمعتاد (qrTick).
 * - رابط الدعوة (?k=…): من ليس عنده حساب يرى الختمة أولاً، ثم يعود إليها بعد الدخول.
 * - قبل تشغيل khatma.sql على الخادم تختفي البطاقة وحدها.
 * يعتمد على: app.js (S, view, render, esc, toast, fmt) و auth.js و tools.js (toolState) و quran.js
 *           و ui/common.js (AR_NUM, copyText, SHARE_IC, COPY_ICON) و share.js (shOpen) و screens/onboarding.js (finishIntro).
 */
const kg = { home: null, at: 0, off: false, err: '', busy: false, scr: '', id: '', k: null, pick: 0, q: '', found: null, form: null, peek: null, peekErr: '', token: '', landed: false, asked: '' };

/* ---------- الخادم والنسخة المحفوظة ---------- */
const kgKey = () => 'rafiq.khatma.' + (S.session ? S.session.user.id : 'anon');
function kgDisk() { try { return JSON.parse(localStorage.getItem(kgKey())) || {}; } catch (e) { return {}; } }
function kgDiskPut(patch) { try { localStorage.setItem(kgKey(), JSON.stringify({ ...kgDisk(), ...patch })); } catch (e) { /* المساحة ممتلئة */ } }
async function kgCall(fn, args) {
  if (!Auth.client) throw new Error('signin');
  const { data, error } = await Auth.client.rpc('khatma_' + fn, args);
  if (error) throw error;
  return data;
}
function kgSetHome(h) { kg.home = h; kg.at = Date.now(); kg.err = ''; kg.uid = S.session.user.id; kgDiskPut({ home: h }); }
function kgSetK(k) {
  kg.k = k; kg.id = k.id;
  kgDiskPut({ ks: { ...(kgDisk().ks || {}), [k.id]: k } });
  if (kg.home) {   // بطاقة «ختماتي» تتبع الشاشة بلا طلب جديد
    const i = kg.home.khatmas.findIndex(x => x.id === k.id), b = { ...k };
    for (const f of ['parts', 'people', 'invites', 'prefs', 'token']) delete b[f];
    if (i < 0) kg.home.khatmas.unshift(b); else kg.home.khatmas[i] = b;
    kg.home.invites = kg.home.invites.filter(x => x.id !== k.id);
  }
}
// حساب آخر على الجهاز نفسه: لا نعرض ختمات غيره
function kgHomeNow() {
  if (!S.session) return null;
  if (kg.uid !== S.session.user.id) Object.assign(kg, { uid: S.session.user.id, home: kgDisk().home || null, at: 0, k: null, off: false });
  return kg.home;
}
let kgLoading = null;
function kgRefresh(force) {
  if (!S.session || !Auth.client || kgLoading || (!force && kg.uid === S.session.user.id && Date.now() - kg.at < 60000)) return kgLoading || Promise.resolve();
  kgHomeNow();
  kg.at = Date.now();
  kgLoading = kgCall('home').then(kgSetHome).catch(e => { kg.err = Khatma.errorCode(e); kg.off = kg.err === 'setup'; })
    .finally(() => { kgLoading = null; kgRedrawHome(); });
  return kgLoading;
}
async function kgLoadK(id) {
  try { kgSetK(await kgCall('get', { p_id: id })); kg.err = ''; }
  catch (e) {
    kg.err = Khatma.errorCode(e);
    if (kg.err === 'gone') { const ks = kgDisk().ks || {}; delete ks[id]; kgDiskPut({ ks }); kg.k = null; toast(Khatma.ERRORS.gone); kg.at = 0; kgHomeScreen(); return; }
  }
  if (kg.id === id && document.activeElement.id !== 'kgFind') kgRedraw();   // لا نقطع الكتابة في البحث
}
// كل فعل يمر من هنا: زر واحد في المرة، والخطأ رسالة بالعربية. يعيد الناتج أو null
async function kgRun(fn, args, then) {
  if (kg.busy) return null;
  kg.busy = true;
  document.querySelectorAll('[data-kg]').forEach(b => { if (b.tagName === 'BUTTON') b.disabled = true; });
  let out = null, code = '';
  try { out = await kgCall(fn, args); } catch (e) { code = Khatma.errorCode(e); }
  kg.busy = false;
  if (code) {
    toast(Khatma.ERRORS[code], 4000);
    if (['taken', 'gone', 'finished', 'not_yours'].includes(code) && kg.scr === 'k') kgLoadK(kg.id);
    kgRedraw(); kgRedrawHome();
    return null;
  }
  if (then) then(out);
  return out;
}

/* ---------- الأجزاء في المصحف ---------- */
function kgPart(split, n) {
  const first = split === 60 ? qIdx.hizbFirst : qIdx.juzFirst, start = first[n], end = n < split ? qPrevAyah(first[n + 1]) : [114, 6];
  return { split, n, start, end, from: qPageOf(...start), to: qPageOf(...end) };
}
const kgPos = () => kgDisk().pos || {};   // أبعد صفحة وصلها في كل جزء، على هذا الجهاز
function kgRead(split, n) {
  const p = kgPart(split, n), at = kgPos()[split + '|' + n];
  qState.part = p; kg.asked = '';
  const [s, a] = at > p.from && at <= p.to ? qIdx.pageFirst[at] : p.start;
  qGo(s, a, { flash: true });
}
const kgInPart = (p, s, a) => { const g = (x, y) => qIdx.cum[x] + y; return g(s, a) >= g(...p.start) && g(s, a) <= g(...p.end); };
// ختماتي النشطة التي حجزت فيها هذا الجزء
const kgWithPart = p => ((kgHomeNow() || {}).khatmas || []).filter(k => !k.finishedAt && k.split === p.split && k.mine.includes(p.n));
function kgRibbonHTML() {
  const p = qState.part;
  if (!p) return '';
  const ks = kgWithPart(p), total = p.to - p.from + 1, at = Math.min(p.to, Math.max(p.from, qState.mp || p.from));
  return `<div class="kg-ribbon" id="kgRibbon"><span>${ks.length === 1 ? esc(ks[0].name) + ' · ' : ''}${Khatma.partName(p.split, p.n)}${ks.length > 1 ? ` · في ${AR_NUM(ks.length)} ختمات`.replace('٢ ختمات', 'ختمتين') : ''}</span>
    <span id="kgPos">صفحة ${AR_NUM(at - p.from + 1)} من ${AR_NUM(total)}</span>
    ${ks.length ? '<button data-kg="ask-done">أتممته ✓</button>' : ''}</div>`;
}
const kgDwell = { page: 0, secs: 0 };
setInterval(() => {
  const p = qState.part;
  if (!p || document.hidden) return;
  const at = qrCurrentPage(), el = document.getElementById('kgPos');
  if (!el || at < p.from || at > p.to) return;
  el.textContent = `صفحة ${AR_NUM(at - p.from + 1)} من ${AR_NUM(p.to - p.from + 1)}`;
  const pos = kgPos(), key = p.split + '|' + p.n;
  if (!(pos[key] >= at)) kgDiskPut({ pos: { ...pos, [key]: at } });
  // آخر صفحة: نسأل مرة واحدة، بعد وقت يكفي لقراءتها
  if (kgDwell.page !== at) Object.assign(kgDwell, { page: at, secs: 0 });
  if (++kgDwell.secs === QR_SECS && at === p.to && kg.asked !== key && kgWithPart(p).length && !document.getElementById('kgHost')) { kg.asked = key; kgAskDone(p); }
}, 1000);

/* ---------- لوحة سفلية (بشكل لوحة التقويم) ---------- */
function kgSheet(html, label) {
  let host = document.getElementById('kgHost');
  if (!host) { host = document.createElement('div'); host.id = 'kgHost'; document.body.appendChild(host); }
  host.innerHTML = `<div class="cal-backdrop" data-kg="close"></div><div class="cal-sheet kg-sheet" role="dialog" aria-modal="true" aria-label="${label}"><div class="cal-grip" aria-hidden="true"></div>${html}</div>`;
  document.body.classList.add('cal-open');
}
function kgClose() { const h = document.getElementById('kgHost'); if (h) { h.remove(); document.body.classList.remove('cal-open'); } }
function kgAskDone(p) {
  const ks = kgWithPart(p);
  if (!ks.length) return;
  kg.donePart = p;
  kgSheet(`<h2>أتممت ${Khatma.partName(p.split, p.n)}؟</h2>
    ${ks.length > 1 ? `<div class="set-group">${ks.map(k => `<label class="check-row"><span>${esc(k.name)}</span><span class="switch"><input type="checkbox" checked data-kg-done="${k.id}" aria-label="${esc(k.name)}"><i></i></span></label>`).join('')}</div>`
      : `<input type="checkbox" checked hidden data-kg-done="${ks[0].id}">`}
    <p class="kg-note">سيظهر منتهياً لأعضاء ${ks.length > 1 ? 'كل ختمة تختارها' : `«${esc(ks[0].name)}»`}.</p>
    <div class="kg-two"><button class="btn-soft-row q-btn" data-kg="close">ليس بعد</button><button class="primary" data-kg="done">نعم، أتممته</button></div>`, 'إتمام الجزء');
}
function kgConfirm(title, text, label, act, ref) {
  kgSheet(`<h2>${title}</h2><p class="kg-note">${text}</p>
    <div class="kg-two"><button class="btn-soft-row q-btn" data-kg="close">إلغاء</button><button class="primary kg-danger" data-kg="${act}"${ref ? ` data-ref="${ref}"` : ''}>${label}</button></div>`, title);
}

/* ---------- بطاقة «ختماتي» في فهرس المصحف ---------- */
const kgAv = name => `<span class="kg-av" aria-hidden="true">${esc(String(name || '؟').replace(/^ختمة\s+/, '').charAt(0))}</span>`;
const kgRow = (act, id, name, sub, end = '<span class="tl-chev" aria-hidden="true">‹</span>') => `<button class="kg-row" data-kg="${act}" data-id="${id}">${kgAv(name)}<span class="dk-cat-text"><b>${esc(name)}</b><small>${sub}</small></span>${end}</button>`;
const kgBar = k => `<div class="meter"><i style="width:${Math.round(k.done / k.split * 100)}%"></i></div>`;
function kgHomeHTML() {
  const h = kgHomeNow();
  if (kg.off) return '<div id="kgHome" hidden></div>';
  if (!Auth.client) return `<div id="kgHome" class="q-wird"><div class="q-wird-head"><b>الختمة الجماعية</b></div><p class="kg-note">اقتسموا القرآن مع الأهل والأصدقاء، كلٌّ يقرأ جزءاً. تحتاج حساباً واتصالاً بالإنترنت.</p></div>`;
  const live = h ? h.khatmas.filter(k => !k.finishedAt) : [], past = h ? h.khatmas.filter(k => k.finishedAt) : [], inv = h ? h.invites : [];
  return `<div id="kgHome" class="q-wird">
    <div class="q-wird-head"><b>الختمة الجماعية</b>${live.length ? `<small>${AR_NUM(live.length)} من ${AR_NUM(Khatma.MAX_ACTIVE)} ختمات نشطة</small>` : ''}</div>
    ${inv.map(k => kgRow('offer', k.id, k.name, `دعوة من ${esc(k.from)} · ${Khatma.people(k.members)}`, '<span class="kg-badge">دعوة</span>')).join('')}
    ${live.map(k => kgRow('open', k.id, k.name, `${Khatma.mineText(k.split, k.mine)} · ${Khatma.progress(k)}${k.isOwner ? ' · أنت صاحبها' : ''}`)).join('')}
    ${past.length ? `<details class="q-wird-set"><summary>ختمات تمّت (${AR_NUM(past.length)})</summary>${past.map(k => kgRow('open', k.id, k.name, `تمّت · ${Khatma.people(k.members)}`)).join('')}</details>` : ''}
    ${!live.length && !inv.length ? `<p class="kg-note">${h ? 'اقتسموا القرآن مع الأهل والأصدقاء: كلٌّ يأخذ جزءاً ويقرؤه من هنا.' : kg.err ? Khatma.ERRORS[kg.err] : 'جارٍ التحميل…'}</p>` : ''}
    <div class="q-wird-btns"><button class="btn-soft-row q-btn ok" data-kg="new">+ ختمة جديدة</button><button class="btn-soft-row q-btn" data-kg="paste">لديّ رابط دعوة</button></div>
  </div>`;
}
function kgRedrawHome() {
  const el = document.getElementById('kgHome'); if (el) el.outerHTML = kgHomeHTML();
  const me = document.getElementById('kgMe'); if (me) { me.outerHTML = kgSettingsHTML(); foldPanels(document.getElementById('main')); }
  // الملف الشخصي: لا نمسّ ما يكتبه المستخدم الآن
  const row = document.getElementById('kgUserRow');
  if (row && (row.hidden || document.getElementById('profUser').value === '')) {
    row.outerHTML = kgUserRowHTML(''); document.getElementById('kgUserHint').outerHTML = kgUserHintHTML(); document.getElementById('kgNick').outerHTML = kgNickHTML();
  }
  if (kgOpen() && kg.scr === 'offer') kgRedraw();
}

/* ---------- الشاشات ---------- */
const kgOpen = () => view === 'tools' && toolState.open === 'quran' && qState.screen === 'khatma';
function kgGo(scr, patch) {
  kgClose();
  Object.assign(kg, { scr, pick: 0 }, patch);
  Object.assign(qState, { screen: 'khatma', part: null, wird: null, sel: null });
  view = 'tools'; toolState.open = 'quran';
  render(); window.scrollTo(0, 0);
}
function kgRedraw() { if (kgOpen()) render(); }
function kgHomeScreen() { kgClose(); qState.screen = 'index'; view = 'tools'; toolState.open = 'quran'; render(); window.scrollTo(0, 0); }
// شاشات الختمة: آخر نسخة فوراً، ثم الأحدث من الخادم (انضم أحد، أو ردّ على دعوة)
function kgOpenK(id, scr = 'k', patch) { if (!kg.k || kg.k.id !== id) kg.k = (kgDisk().ks || {})[id] || null; kgGo(scr, { id, ...patch }); kgLoadK(id); }
// من إشعار: ختمة أنا فيها، أو دعوة تنتظرني
async function kgOpenFromNotice(id) {
  await Promise.all([loadQuran(), kgRefresh(true)]);
  const h = kgHomeNow() || { invites: [] };
  if (h.invites.some(x => x.id === id)) kgGo('offer', { id }); else kgOpenK(id);
}
const kgTop = (title, back, extra = '') => `<div class="topbar"><button class="circle-btn" data-kg="${back}" aria-label="رجوع">›</button><span></span>${extra || '<span style="width:44px"></span>'}</div><h1 class="large-title kg-title">${esc(title)}</h1>`;
const kgChips = (name, vals, cur, label) => `<div class="kg-chips" role="group" aria-label="${name}">${vals.map(v => `<button class="chip" data-kg="set" data-f="${name}" data-v="${v === null ? '' : v}" aria-pressed="${cur === v}">${label(v)}</button>`).join('')}</div>`;
const kgDue = k => (k.due ? `${fmt(FMT_SHORT, k.due)} · ${fmt(FMT_HIJRI, k.due)}` : 'بلا موعد');

function renderKhatma() {
  const f = { new: kgNewHTML, k: kgViewHTML, invite: kgInviteHTML, opts: kgOptsHTML, offer: kgOfferHTML, join: kgJoinHTML }[kg.scr];
  return f ? f() : '';
}
function kgWait(back) { return `${kgTop('ختمة جماعية', back)}<p class="m-msg">${kg.err ? Khatma.ERRORS[kg.err] : 'جارٍ التحميل…'}</p>`; }

function kgNewHTML() {
  const f = kg.form;
  return `${kgTop(f.copy ? 'ختمة جديدة بنفس الأعضاء' : 'ختمة جماعية جديدة', 'home')}
  <div class="q-wird kg-form">
    <label class="field"><span>اسم الختمة</span><input class="text-input" id="kgName" maxlength="40" placeholder="ختمة العيلة" value="${esc(f.name)}"></label>
    <label class="field"><span>نختم قبل (اختياري)</span><input class="text-input" id="kgDue" type="date" min="${todayKey()}" value="${f.due || ''}"></label>
    <p class="kg-note" id="kgDueH">${f.due ? fmt(FMT_HIJRI, f.due) : ''}</p>
    <div class="field"><span>التقسيم</span>${kgChips('split', Khatma.SPLITS, f.split, v => (v === 60 ? '٦٠ حزباً' : '٣٠ جزءاً'))}</div>
    <div class="field"><span>الجزء المحجوز يعود متاحاً بعد</span>${kgChips('ret', Khatma.RETURN_DAYS, f.ret, v => (v === null ? 'لا يعود' : v === 7 ? 'أسبوع' : `${AR_NUM(v)} أيام`))}</div>
    <div class="field"><span>أقصى عدد للمشاركين</span>${kgChips('max', Khatma.SIZES, f.max, AR_NUM)}</div>
    ${f.copy ? '<p class="kg-note">تصل الأعضاء السابقين دعوة يقبلونها أو يرفضونها.</p>' : ''}
    <button class="primary" data-kg="create">أنشئ الختمة</button>
  </div>`;
}

function kgPickHTML(k) {
  const c = Khatma.cells(k)[kg.pick - 1];
  if (!c) return `<p class="kg-note">اضغط على ${k.split === 60 ? 'حزب' : 'جزء'} متاح لتأخذه، أو محجوز لتعرف من أخذه.</p>`;
  const p = kgPart(k.split, c.n), pages = p.to - p.from + 1, words = qTok(...p.start).filter(w => !w.includes('۞')).slice(0, 4).join(' ');
  const btn = (act, label, cls = 'btn-soft-row q-btn') => `<button class="${cls}" data-kg="${act}">${label}</button>`;
  const left = c.st === 'mine' ? Khatma.daysLeft(c.at, k.returnDays, Date.now()) : null;
  const who = c.st === 'done' ? `قرأه ${c.me ? 'أنت' : esc(c.name || 'عضو سابق')}`.replace('قرأه أنت', 'قرأتَه أنت') : c.st === 'taken' ? `محجوز لـ${esc(c.name || 'عضو سابق')}`
    : c.st === 'mine' ? `محجوز لك${left === null ? '' : ` · ${left <= 1 ? 'بقي يوم أو أقل' : `بقي ${Khatma.count(left, 'يوم', 'يومان', 'أيام', 'يوماً')}`} قبل أن يعود متاحاً`}` : `متاح · ${Khatma.returnText(k.returnDays)}`;
  const acts = k.finishedAt ? '' : c.st === 'free' ? btn('take', k.split === 60 ? 'خذ هذا الحزب' : 'خذ هذا الجزء', 'primary')
    : c.st === 'mine' ? `${btn('read', 'اقرأ الآن', 'primary')}<div class="kg-two">${btn('drop', 'أرجِعه متاحاً')}${btn('ask-done-k', 'أتممته ✓', 'btn-soft-row q-btn ok')}</div>`
    : c.st === 'done' && c.me ? btn('undo', 'تراجع: لم أتمّه بعد') : c.st === 'taken' && k.isOwner ? btn('drop', 'أرجِعه متاحاً') : '';
  return `<div class="kg-pick"><b>${Khatma.partName(k.split, c.n)}</b>
    <small>من <span class="kg-ay">${esc(words)}</span> (${qSurah(p.start[0]).name} ${AR_NUM(p.start[1])}) · ${Khatma.count(pages, 'صفحة', 'صفحتان', 'صفحات', 'صفحة')} · قرابة ${AR_NUM(pages * 2)} دقيقة</small>
    <small>${who}</small>${acts}</div>`;
}
function kgPeopleHTML(k) {
  return `<h2 class="dk-sec">المشاركون (${AR_NUM(k.members)})</h2><div class="q-wird kg-list">${k.people.map(m => `<div class="kg-row">${kgAv(m.name)}<span class="dk-cat-text"><b>${m.me ? 'أنت' : esc(m.name)}</b>
    <small>${[kgAt(m.username), m.owner ? 'صاحب الختمة' : '', m.parts.length ? `${k.split === 60 ? 'الأحزاب' : 'الأجزاء'} ${m.parts.map(AR_NUM).join(' و')}` : '', m.done ? `قرأ: ${Khatma.partsCount(k.split, m.done)}` : ''].filter(Boolean).join(' · ')}</small></span></div>`).join('')}</div>`;
}
function kgViewHTML() {
  const k = kg.k;
  if (!k || !k.parts) return kgWait('home');
  const top = kgTop(k.name, 'home', `<button class="circle-btn" data-kg="opts" aria-label="خيارات الختمة">⋯</button>`);
  if (k.finishedAt) {
    const by = [...k.people].filter(m => m.done).sort((a, b) => b.done - a.done);
    return `${top}<div class="q-wird kg-end"><span class="kg-star" aria-hidden="true">۞</span><h2>تمّت الختمة</h2>
      <p>${Khatma.progress(k)} · ${fmt(FMT_HIJRI, k.finishedAt.slice(0, 10))}</p><p><b>تقبّل الله منكم</b></p></div>
      <h2 class="dk-sec">من قرأ</h2><div class="q-wird kg-list">${by.map(m => `<div class="kg-row">${kgAv(m.name)}<span class="dk-cat-text"><b>${m.me ? 'أنت' : esc(m.name)}</b></span><small>${Khatma.partsCount(k.split, m.done)}</small></div>`).join('')}</div>
      <div class="kg-stack">${k.isOwner ? '<button class="primary" data-kg="again">ختمة جديدة بنفس الأعضاء</button>' : ''}<button class="btn-soft-row q-btn" data-kg="share-end">مشاركة صورة الختام</button></div>`;
  }
  const cells = Khatma.cells(k), ST = { done: 'انتهى', mine: 'محجوز لك', taken: 'محجوز', free: 'متاح' };
  return `${top}
  <div class="q-wird"><div class="q-wird-head"><b>${Khatma.progress(k)}</b><small>${[Khatma.people(k.members), Khatma.dueText(k.due, todayKey())].filter(Boolean).join(' · ')}</small></div>${kgBar(k)}
    <div class="kg-grid${k.split === 60 ? ' s60' : ''}">${cells.map(c => `<button class="kg-c ${c.st}" data-kg="pick" data-n="${c.n}" aria-pressed="${kg.pick === c.n}" aria-label="${Khatma.partName(k.split, c.n)}، ${ST[c.st]}">${AR_NUM(c.n)}</button>`).join('')}</div>
    <div class="kg-legend"><span><i class="done"></i>انتهى</span><span><i class="mine"></i>لك</span><span><i class="taken"></i>محجوز</span><span><i class="free"></i>متاح</span></div>
    ${kgPickHTML(k)}</div>
  ${k.isOwner || k.token ? '<div class="kg-stack"><button class="btn-soft-row q-btn" data-kg="invite">ادعُ الناس للختمة</button></div>' : ''}
  ${kgPeopleHTML(k)}`;
}

const kgBase = () => location.origin + location.pathname;
const INV_ST = { pending: 'بانتظار الرد', accepted: 'قبِل ✓', declined: 'لم يقبل' };
function kgInviteHTML() {
  const k = kg.k;
  if (!k) return kgWait('home');
  return `${kgTop('ادعُ الناس للختمة', 'back-k')}
  <h2 class="dk-sec">برابط</h2><div class="q-wird">${k.token ? `<div class="kg-link-row"><p class="kg-link" dir="ltr">${esc(Khatma.link(kgBase(), k.token))}</p>
      <button class="circle-btn" data-kg="share-link" aria-label="مشاركة الرابط">${SHARE_IC}</button><button class="circle-btn" data-kg="copy-link" aria-label="نسخ الرابط">${COPY_ICON}</button></div>
    <p class="kg-note">كل من معه الرابط يستطيع الانضمام.</p>` : '<p class="kg-note">رابط الدعوة موقوف. صاحب الختمة يشغّله من خيارات الختمة.</p>'}</div>
  ${k.isOwner ? `<h2 class="dk-sec">باسم المستخدم</h2><div class="q-wird">
    <label class="nm-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></svg>
      <input type="search" id="kgFind" dir="auto" autocapitalize="none" autocomplete="off" placeholder="@ahmed_shahin" value="${esc(kg.q)}" aria-label="ابحث باسم المستخدم"></label>
    <div id="kgFound">${kgFoundHTML()}</div>
    <p class="kg-note">يظهر هنا من سمح بإيجاده من إعداداته. وتجد اسم المستخدم في الملف الشخصي.</p></div>
    ${k.invites && k.invites.length ? `<h2 class="dk-sec">دعوات أرسلتها</h2><div class="q-wird kg-list">${k.invites.map(i => `<div class="kg-row">${kgAv(i.name)}<span class="dk-cat-text"><b>${esc(i.name)}</b><small>${i.username ? kgAt(i.username) + ' · ' : ''}${INV_ST[i.status]}</small></span>${i.status === 'pending' ? `<button class="link-btn" data-kg="cancel" data-ref="${i.id}">إلغاء</button>` : ''}</div>`).join('')}</div>` : ''}` : ''}`;
}
function kgFoundHTML() {
  if (!kg.found) return '';
  const sent = new Set((kg.k.invites || []).filter(i => i.status !== 'cancelled').map(i => i.username));
  return kg.found.length ? kg.found.map(u => `<div class="kg-row">${kgAv(u.name)}<span class="dk-cat-text"><b>${esc(u.name)}</b><small>${kgAt(u.username)}</small></span>
    ${sent.has(u.username) ? '<small>أُرسلت</small>' : `<button class="btn-soft-row q-btn ok kg-sm" data-kg="send" data-u="${esc(u.username)}">دعوة</button>`}</div>`).join('') : '<p class="kg-note">لا أحد بهذا الاسم.</p>';
}

function kgOptsHTML() {
  const k = kg.k;
  if (!k || !k.prefs) return kgWait('home');
  const sw = (key, label) => `<label class="check-row"><span>${label}</span><span class="switch"><input type="checkbox" data-kg-pref="${key}" ${k.prefs[key] ? 'checked' : ''} aria-label="${label}"><i></i></span></label>`;
  return `${kgTop('خيارات الختمة', 'back-k')}
  <h2 class="dk-sec">${esc(k.name)}</h2><div class="q-wird"><small>الختام: ${kgDue(k)}</small><small>الجزء المحجوز ${Khatma.returnText(k.returnDays)}</small></div>
  <h2 class="dk-sec">إشعاراتي في هذه الختمة</h2><div class="q-wird"><div class="set-group">${sw('done', 'عند إتمام أي جزء')}${sw('late', 'تذكير بجزئي قبل أن يعود متاحاً')}${sw('end', 'عند الختام')}</div>
    <p class="kg-note">تصل إن كانت التنبيهات مفعّلة على جهازك.</p></div>
  ${k.isOwner ? `<h2 class="dk-sec">الأعضاء</h2><div class="q-wird kg-list">${k.people.map(m => `<div class="kg-row">${kgAv(m.name)}<span class="dk-cat-text"><b>${m.me ? 'أنت' : esc(m.name)}</b><small>${m.owner ? 'صاحب الختمة' : `انضم ${m.via === 'link' ? 'بالرابط' : 'بدعوة'} · ${fmt(FMT_SHORT, m.joined.slice(0, 10))}`}</small></span>${m.owner ? '' : `<button class="link-btn" data-kg="ask-remove" data-ref="${m.id}">إخراج</button>`}</div>`).join('')}</div>
    <h2 class="dk-sec">رابط الدعوة</h2><div class="q-wird"><p class="kg-note">${k.token ? 'الرابط يعمل. تغييره يوقف الرابط القديم.' : 'الرابط موقوف.'}</p>
      <div class="q-wird-btns"><button class="btn-soft-row q-btn" data-kg="new-link">${k.token ? 'تغيير الرابط' : 'تشغيل رابط جديد'}</button>${k.token ? '<button class="btn-soft-row q-btn" data-kg="stop-link">إيقاف الرابط</button>' : ''}</div></div>
    <div class="kg-stack"><button class="btn-soft-row q-btn kg-warn" data-kg="ask-delete">إنهاء الختمة وحذفها</button></div>`
    : '<div class="kg-stack"><button class="btn-soft-row q-btn kg-warn" data-kg="ask-leave">الخروج من الختمة</button></div>'}`;
}

const kgFacts = k => `<div class="q-wird"><div class="set-group">
  <div class="field-row"><span>نختم قبل</span><small>${kgDue(k)}</small></div>
  <div class="field-row"><span>المشاركون</span><small>${AR_NUM(k.members)}</small></div>
  <div class="field-row"><span>المتاح</span><small>${Khatma.partsCount(k.split, k.free)} من ${AR_NUM(k.split)}</small></div></div></div>
  <p class="kg-note kg-priv">إن انضممت يرى أعضاء الختمة اسمك الأول واسم المستخدم والأجزاء التي تأخذها فقط. لا يرى أحد صلاتك ولا أذكارك ولا أي شيء آخر.</p>`;
function kgOfferHTML() {
  const k = ((kgHomeNow() || {}).invites || []).find(x => x.id === kg.id);
  if (!k) return `${kgTop('دعوة لختمة', 'home')}<p class="m-msg">${kgLoading ? 'جارٍ التحميل…' : 'هذه الدعوة لم تعد قائمة.'}</p>`;
  return `${kgTop(k.name, 'home')}<p class="subtitle">دعوة من ${esc(k.from)} ${kgAt(k.fromUser)}</p>${kgFacts(k)}
  <div class="kg-stack"><button class="primary" data-kg="accept">قبول والانضمام</button><button class="btn-soft-row q-btn" data-kg="decline">رفض</button>
    <button class="btn-ghost" data-kg="ask-block">رفض وحظر الدعوات من ${esc(k.from)}</button></div>`;
}
function kgJoinHTML() {
  const k = kg.peek;
  if (!k) return `${kgTop('دعوة لختمة', 'drop-link')}<p class="m-msg">${kg.peekErr ? Khatma.ERRORS[kg.peekErr] : 'جارٍ التحميل…'}</p>`;
  return `${kgTop(k.name, 'drop-link')}<p class="subtitle">${k.ownerName ? `دعوة من ${esc(k.ownerName)}` : 'ختمة جماعية'}</p>${kgFacts(k)}
  <div class="kg-stack">${k.finishedAt ? `<p class="m-msg">${Khatma.ERRORS.finished}</p>` : '<button class="primary" data-kg="join">الانضمام</button>'}<button class="btn-soft-row q-btn" data-kg="drop-link">ليس الآن</button></div>`;
}

/* ---------- رابط الدعوة (?k=…) ---------- */
const KG_LINK = 'rafiq.khatmaInvite', KG_LINK_TTL = 86400000;   // يبقى يوماً: الدخول أو تأكيد البريد قد يعيد فتح الصفحة
function kgSetToken(t) {
  Object.assign(kg, { token: t, peek: null, peekErr: '', landed: false });
  try { if (t) localStorage.setItem(KG_LINK, JSON.stringify({ t, at: Date.now() })); else localStorage.removeItem(KG_LINK); } catch (e) { /* تكفي الذاكرة */ }
  if (t) kgCall('peek', { p_token: t }).then(k => { kg.peek = k; }).catch(e => { kg.peekErr = Khatma.errorCode(e); if (kg.peekErr === 'link' && !S.session) kgSetToken(''); }).finally(render);
}
(function kgFromUrl() {
  if (window.RAFIQ_DEMO) return;
  const t = Khatma.tokenOf(location.search);
  if (t) { history.replaceState(null, '', location.pathname + location.hash); kgSetToken(t); return; }
  try { const o = JSON.parse(localStorage.getItem(KG_LINK)); if (o && Date.now() - o.at < KG_LINK_TTL) kgSetToken(Khatma.tokenOf(o.t)); } catch (e) { /* لا دعوة */ }
})();
// بلا حساب: الختمة أولاً، ثم الدخول. '' إن لم تكن دعوة
function kgLandingHTML() {
  const k = kg.peek;
  if (!kg.token || kg.landed || kg.signing || !k) return '';
  return `<div class="kg-land"><div class="kg-land-mark">${BRAND_SYMBOL}</div>
    <p>${k.ownerName ? `${esc(k.ownerName)} يدعوك إلى` : 'دعوة إلى'}</p><h1>${esc(k.name)}</h1>
    <div class="q-wird">${kgBar(k)}<small>انتهى ${Khatma.progress(k)} · ${Khatma.people(k.members)}</small></div>
    <p class="kg-note">سجّل الدخول ليُحفظ جزؤك باسمك وتكمل القراءة من أي جهاز. لا يظهر للآخرين غير اسمك الأول واسم المستخدم.</p>
    <div class="kg-stack"><button class="primary" data-kg="land-up">إنشاء حساب والانضمام</button><button class="btn-soft-row q-btn" data-kg="land-in">لديّ حساب: تسجيل الدخول</button></div>
    <p class="kg-note">بعد الدخول تعود لهذه الختمة مباشرة.</p></div>`;
}
// بعد كل رسم لشاشات التطبيق (من render): دعوة تنتظر، وتحديث البطاقة
function kgAfterRender() {
  if (kg.token && !kg.landed && Auth.client && (kg.peek || kg.peekErr)) {
    kg.landed = true;
    if (kg.peek && kg.peek.member) { const id = kg.peek.id; kgSetToken(''); setTimeout(() => loadQuran().then(() => kgOpenK(id)), 0); }
    else setTimeout(() => loadQuran().then(() => kgGo('join')), 0);
    return;
  }
  if (view === 'settings' || view === 'profile' || (view === 'tools' && toolState.open === 'quran' && qState.screen === 'index')) kgRefresh();
}

/* ---------- الملف الشخصي: اسم المستخدم (screens/profile.js) ---------- */
const kgAt = u => (u ? `<bdi dir="ltr">@${esc(u)}</bdi>` : '');
const kgMyName = () => { const h = kgHomeNow(); return h && !kg.off ? h.me.username : ''; };
const kgNickHTML = () => `<p class="pf-nick" id="kgNick"${kgMyName() ? '' : ' hidden'}>${kgAt(kgMyName())}</p>`;
function kgUserRowHTML(dis) {
  const u = kgMyName(), wait = u && kg.home.me.nextChange;
  return `<label class="pf-row" id="kgUserRow"${u ? '' : ' hidden'}><span>اسم المستخدم</span>
    <input id="profUser" type="text" dir="ltr" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="21" value="${u ? '@' + esc(u) : ''}" ${wait ? 'disabled' : dis}></label>`;
}
function kgUserHintHTML() {
  const u = kgMyName(), wait = u && kg.home.me.nextChange;
  const left = wait ? Math.ceil((Date.parse(wait) - Date.now()) / 86400000) : 0;
  return `<p class="pf-hint" id="kgUserHint"${u ? '' : ' hidden'}>${wait ? `اسم المستخدم: يمكنك تغييره بعد ${Khatma.count(left, 'يوم', 'يومين', 'أيام', 'يوماً')}.`
    : 'اسم المستخدم بالإنجليزية بلا مسافات، ويُسمح بالأرقام و _ و . و -. إن غيّرته فالتغيير التالي بعد ٦٠ يوماً.'}</p>`;
}
// يُحفظ مع بقية البيانات الشخصية. الخطأ يحمل نصه (runProfile)
async function kgSaveUsername() {
  const el = document.getElementById('profUser');
  if (!el || !kgMyName()) return;
  const u = Khatma.cleanName(el.value);
  if (u === kgMyName()) return;
  const fail = code => { throw Object.assign(new Error(code), { text: Khatma.ERRORS[code] }); };
  if (!Khatma.validName(u)) fail('username');
  try { kgSetHome(await kgCall('username', { p_username: u })); } catch (e) { fail(Khatma.errorCode(e)); }
}

/* ---------- الإعدادات: الظهور في البحث، والمحظورون ---------- */
function kgSettingsHTML() {
  const h = kgHomeNow();
  if (!h || kg.off || !Auth.client) return '<div id="kgMe" hidden></div>';
  const m = h.me;
  return `<div class="panel" id="kgMe"><h3>الختمات الجماعية</h3>
    <label class="check-row"><span>يمكن للآخرين إيجادي ودعوتي<small>يجدونك باسم المستخدم ${kgAt(m.username)}، ويظهر لهم اسمك الأول. إن أوقفته لا تصلك دعوة إلا برابط</small></span>
      <span class="switch"><input type="checkbox" id="kgFindable" ${m.findable ? 'checked' : ''} aria-label="يمكن للآخرين إيجادي ودعوتي"><i></i></span></label>
    ${m.blocked.length ? `<div class="sub-head">محظورون</div>${m.blocked.map(b => `<div class="field-row"><span>${esc(b.name)}</span><button class="link-btn" data-kg="unblock" data-ref="${b.id}">رفع الحظر</button></div>`).join('')}` : ''}
  </div>`;
}

/* ---------- التفاعل ---------- */
const kgManage = (action, ref, msg) => kgRun('manage', { p_id: kg.id, p_action: action, ...(ref ? { p_ref: Number(ref) } : {}) }, k => { kgClose(); kgSetK(k); toast(msg); kgRedraw(); });
const kgPartDo = (n, action, msg) => kgRun('part', { p_id: kg.id, p_n: n, p_action: action }, k => { kgSetK(k); toast(msg); kgRedraw(); });
function kgAnswer(accept, block) {
  return kgRun('answer', { p_id: kg.id, p_accept: accept, p_block: !!block }, r => {
    if (accept) { kgSetK(r); kgGo('k'); toast('انضممت إلى الختمة — خذ جزءاً'); }
    else { kgSetHome(r); kgHomeScreen(); toast(block ? 'رُفضت الدعوة، ولن تصلك منه دعوات' : 'رُفضت الدعوة'); }
  });
}
function kgForm(patch) {
  const name = document.getElementById('kgName'), due = document.getElementById('kgDue');
  if (name) kg.form.name = name.value;
  if (due) kg.form.due = due.value;
  Object.assign(kg.form, patch);
}
async function kgMarkDone() {
  const p = kg.donePart, ids = [...document.querySelectorAll('[data-kg-done]')].filter(x => x.checked).map(x => x.dataset.kgDone);
  if (!ids.length) { kgClose(); return; }
  let last = null;
  for (const id of ids) { const k = await kgRun('part', { p_id: id, p_n: p.n, p_action: 'done' }); if (k) { kgSetK(k); last = k; } }
  if (!last) return;
  const pos = kgPos(); delete pos[p.split + '|' + p.n]; kgDiskPut({ pos });
  kgGo('k', { id: last.id });
  toast(last.finishedAt ? 'تمّت الختمة — تقبّل الله منكم' : `تقبّل الله — ${last.free ? `المتاح الآن: ${Khatma.partsCount(last.split, last.free)}` : 'كل الأجزاء محجوزة'}`, 4000);
}
const KG_ACT = {
  close: kgClose, home: kgHomeScreen, 'back-k': () => kgOpenK(kg.id),
  open: b => kgOpenK(b.dataset.id), offer: b => kgGo('offer', { id: b.dataset.id }),
  new: () => kgGo('new', { form: { name: '', due: addDays(todayKey(), 30), split: 30, ret: 5, max: 30, copy: null } }),
  again: () => kgGo('new', { form: { name: kg.k.name, due: addDays(todayKey(), 30), split: kg.k.split, ret: kg.k.returnDays, max: kg.k.max, copy: kg.k.id } }),
  set: b => { kgForm({ [b.dataset.f]: b.dataset.v === '' ? null : Number(b.dataset.v) }); kgRedraw(); },
  create: () => {
    kgForm(); const f = kg.form;
    if (f.name.trim().length < 2) { toast(Khatma.ERRORS.name); return; }
    kgRun('create', { p_name: f.name.trim(), p_split: f.split, p_due: f.due || null, p_return_days: f.ret, p_max: f.max, ...(f.copy ? { p_copy: f.copy } : {}) }, k => { kgSetK(k); kgGo('invite', { q: '', found: null }); });
  },
  paste: () => kgSheet(`<h2>لديّ رابط دعوة</h2><label class="field"><span>الصق الرابط هنا</span><input class="text-input" id="kgPaste" dir="ltr" autocomplete="off"></label><button class="primary" data-kg="paste-go">افتح الدعوة</button>`, 'رابط دعوة'),
  'paste-go': () => { const t = Khatma.tokenOf(document.getElementById('kgPaste').value); if (!t) { toast('هذا ليس رابط دعوة'); return; } kgSetToken(t); kg.landed = true; kgGo('join'); },
  pick: b => { const n = Number(b.dataset.n); kg.pick = kg.pick === n ? 0 : n; kgRedraw(); },
  take: () => kgPartDo(kg.pick, 'take', `${Khatma.partName(kg.k.split, kg.pick)} لك — أعانك الله`),
  drop: () => kgPartDo(kg.pick, 'drop', 'عاد متاحاً للجميع'),
  undo: () => kgPartDo(kg.pick, 'undo', 'عاد محجوزاً لك'),
  read: () => kgRead(kg.k.split, kg.pick),
  'ask-done': () => kgAskDone(qState.part), 'ask-done-k': () => kgAskDone(kgPart(kg.k.split, kg.pick)), done: kgMarkDone,
  invite: () => kgOpenK(kg.id, 'invite', { q: '', found: null }), opts: () => kgOpenK(kg.id, 'opts'),
  'copy-link': () => copyText(Khatma.link(kgBase(), kg.k.token), 'نُسخ رابط الدعوة'),
  'share-link': () => {
    const url = Khatma.link(kgBase(), kg.k.token), text = `«${kg.k.name}» — انضم إلينا في ختمة القرآن على رفيق`;
    if (navigator.share) navigator.share({ text, url }).catch(() => { /* أُلغيت */ }); else copyText(`${text}\n${url}`, 'نُسخ رابط الدعوة');
  },
  send: b => kgRun('invite', { p_id: kg.id, p_username: b.dataset.u }, k => { kgSetK(k); toast('أُرسلت الدعوة'); kgRedraw(); }),
  cancel: b => kgManage('cancel', b.dataset.ref, 'أُلغيت الدعوة'),
  accept: () => kgAnswer(true), decline: () => kgAnswer(false), block: () => kgAnswer(false, true),
  'ask-block': () => kgConfirm('رفض وحظر؟', 'لن يستطيع دعوتك ولا إيجادك. ترفع الحظر من الإعدادات في أي وقت.', 'رفض وحظر', 'block'),
  join: () => kgRun('join', { p_token: kg.token }, k => { kgSetToken(''); kgSetK(k); kgGo('k'); toast('انضممت إلى الختمة — خذ جزءاً'); }),
  'drop-link': () => { kgSetToken(''); kgHomeScreen(); },
  'ask-remove': b => { const m = kg.k.people.find(x => x.id === Number(b.dataset.ref));
    kgSheet(`<h2>إخراج ${esc(m.name)}؟</h2><p class="kg-note">أجزاؤه المحجوزة تعود متاحة، وما قرأه يبقى. لا يصله إشعار.</p>
      <div class="kg-stack"><button class="primary kg-danger" data-kg="remove" data-ref="${m.id}">إخراجه من الختمة</button><button class="btn-soft-row q-btn kg-warn" data-kg="ban" data-ref="${m.id}">إخراجه ومنعه من العودة بالرابط</button><button class="btn-ghost" data-kg="close">إلغاء</button></div>`, 'إخراج عضو'); },
  remove: b => kgManage('remove', b.dataset.ref, 'أُخرج من الختمة'), ban: b => kgManage('ban', b.dataset.ref, 'أُخرج ومُنع من العودة'),
  'new-link': () => kgManage('new_link', null, 'الرابط الجديد جاهز'), 'stop-link': () => kgManage('stop_link', null, 'أُوقف الرابط'),
  'ask-delete': () => kgConfirm('حذف الختمة؟', 'تُحذف عند كل الأعضاء ولا يمكن استرجاعها.', 'حذف الختمة', 'delete'),
  delete: () => kgRun('manage', { p_id: kg.id, p_action: 'delete' }, h => { kgSetHome(h); kgHomeScreen(); toast('حُذفت الختمة'); }),
  'ask-leave': () => kgConfirm('الخروج من الختمة؟', 'ما حجزته يعود متاحاً، وما قرأته يبقى.', 'الخروج', 'leave'),
  leave: () => kgRun('leave', { p_id: kg.id }, h => { kgSetHome(h); kgHomeScreen(); toast('خرجت من الختمة'); }),
  'share-end': () => shOpen({ kind: 'dhikr', head: 'مشاركة صورة الختام', title: kg.k.name, text: 'تمّت بحمد الله ختمة القرآن الكريم، تقبّل الله منّا ومنكم', src: `${Khatma.partsCount(kg.k.split, kg.k.split)} · ${Khatma.people(kg.k.members)}`, ref: kg.k.name }),
  'land-up': () => { kg.signing = true; finishIntro('signup'); }, 'land-in': () => { kg.signing = true; finishIntro('signin'); },
  unblock: b => kgRun('unblock', { p_ref: Number(b.dataset.ref) }, h => { kgSetHome(h); toast('رُفع الحظر'); kgRedrawHome(); }),
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-kg]');
  if (!b || !KG_ACT[b.dataset.kg]) return;
  e.stopImmediatePropagation();
  KG_ACT[b.dataset.kg](b);
}, true);
let kgFindT = 0;
document.addEventListener('input', e => {
  if (e.target.id !== 'kgFind') return;
  kg.q = e.target.value;
  clearTimeout(kgFindT);
  const q = kg.q.trim();
  kgFindT = setTimeout(async () => {
    let list = null;
    if (q.length >= 3) try { list = await kgCall('find', { p_q: q }); } catch (err) { toast(Khatma.ERRORS[Khatma.errorCode(err)]); }
    if (kg.q.trim() !== q) return;
    kg.found = list;
    const el = document.getElementById('kgFound'); if (el) el.innerHTML = kgFoundHTML();
  }, 350);
});
document.addEventListener('change', e => {
  if (e.target.id === 'kgFindable') { kgRun('me', { p_findable: e.target.checked }, h => { kgSetHome(h); toast('تم الحفظ'); kgRedrawHome(); }); return; }
  if (e.target.id === 'kgDue') { const h = document.getElementById('kgDueH'); if (h) h.textContent = e.target.value ? fmt(FMT_HIJRI, e.target.value) : ''; return; }
  const key = e.target.dataset && e.target.dataset.kgPref;
  if (!key || !kg.k) return;
  const p = kg.k.prefs = { ...kg.k.prefs, [key]: e.target.checked };
  kgCall('prefs', { p_id: kg.k.id, p_done: p.done, p_late: p.late, p_end: p.end }).catch(err => { p[key] = !p[key]; toast(Khatma.ERRORS[Khatma.errorCode(err)]); kgRedraw(); });
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') kgClose(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && kgOpen() && kg.scr === 'k' && kg.id && !kg.busy) kgLoadK(kg.id); });
