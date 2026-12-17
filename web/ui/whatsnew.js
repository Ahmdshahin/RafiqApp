/*
 * «ما الجديد» و«عن رفيق»
 * - مجموعتا «عن التطبيق» (aboutPanel) و«عن المطور» (devPanel) في الإعدادات، ونقطة ذهبية على «ما الجديد» حتى يُفتح.
 * - شاشتان من الإعدادات: سجلّ الإصدارات (view = 'changes') وعن رفيق (view = 'about').
 * - ورقة «الجديد في رفيق» تظهر مرة واحدة بعد تحديث فيه highlights (maybeWhatsNew).
 *
 * يُحفظ على الجهاز آخر إصدار رآه المستخدم (rafiq.seenVersion).
 * المستخدم الجديد لا يرى الورقة: يُسجَّل له الإصدار الحالي كأنه رآه.
 * يُحمَّل قبل app.js، ويعتمد على CHANGELOG وAPP_VERSION من ui/changelog.js.
 */
const WN_KEY = 'rafiq.seenVersion';
const wnState = { sheet: false, from: 'settings' };

const wnCmp = (a, b) => {
  const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; }
  return 0;
};
function wnSeen() { if (window.RAFIQ_DEMO) return APP_VERSION; try { return localStorage.getItem(WN_KEY); } catch (e) { return APP_VERSION; } }
function wnMarkSeen() { try { localStorage.setItem(WN_KEY, APP_VERSION); } catch (e) { /* تكفي الجلسة */ } }
const wnUnseen = () => { const s = wnSeen(); return !!s && wnCmp(APP_VERSION, s) > 0; };

const WN_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const wnDate = (k, year) => { const [y, m, d] = k.split('-').map(Number); return `${d} ${WN_MONTHS[m - 1]}${year ? ' ' + y : ''}`; };
const WN_TAGS = { new: ['جديد', 't-new'], imp: ['تحسين', 't-imp'], fix: ['إصلاح', 't-fix'] };
const WN_ICONS = {
  user: '<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>',
  fb: '<path d="M14 8.5h2.5V5H14a3.5 3.5 0 0 0-3.5 3.5V11H8v3.5h2.5V21H14v-6.5h2.5L17 11h-3V9a.5.5 0 0 1 .5-.5Z"/>',
  mail: '<rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path d="m4.5 7.5 7.5 6 7.5-6"/>',
  chat: '<path d="M4 20l1.3-3.9A8 8 0 1 1 8 19z"/><path d="M9 10.5c.4 1.8 2.1 3.6 4 4l1.3-1.2 1.7.8"/>',
  share: '<path d="M12 15V4"/><path d="m7.5 8.5 4.5-4.5 4.5 4.5"/><path d="M5 13v6.5h14V13"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z"/>',
  cal: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M8 3v4M16 3v4M4 10h16M9 15l2 2 4-4"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15Z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  phone: '<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/>',
  star: '<path d="m12 3 2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7Z"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  share: '<path d="M12 4v11M8 8l4-4 4 4"/><path d="M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/>',
};
const wnIcon = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${WN_ICONS[n] || WN_ICONS.star}</svg>`;

/* ---------- مجموعة «عن التطبيق» في الإعدادات ---------- */
function aboutPanel() {
  const cur = CHANGELOG[0];
  const share = typeof navigator !== 'undefined' && navigator.share;
  return `<div class="panel"><h3>عن التطبيق</h3>
    <div class="set-group wn-links">
      <button class="wn-row" data-wn="changes"><span class="wn-ic">${wnIcon('star')}</span>
        <span class="wn-tx">ما الجديد<small>الإصدار ${cur.v} · ${wnDate(cur.date)}</small></span>
        ${wnUnseen() ? '<span class="wn-dot" aria-label="جديد"></span>' : ''}<span class="chev" aria-hidden="true">‹</span></button>
      <button class="wn-row" data-wn="about"><span class="wn-ic">${wnIcon('info')}</span>
        <span class="wn-tx">عن رفيق</span><span class="chev" aria-hidden="true">‹</span></button>
      ${share ? `<button class="wn-row" data-wn="share"><span class="wn-ic">${wnIcon('share')}</span>
        <span class="wn-tx">شارك رفيق مع من تحب</span><span class="chev" aria-hidden="true">‹</span></button>` : ''}
    </div>
  </div>`;
}

/* ---------- مجموعة «عن المطور» في الإعدادات (تحت «عن التطبيق») ---------- */
function devPanel() {
  return `<div class="panel"><h3>عن المطور</h3>
    <div class="set-group wn-links">
      <div class="wn-row static"><span class="wn-ic">${wnIcon('user')}</span>
        <span class="wn-tx">${esc(DEV.name)}<small>صمّم رفيق وطوّره</small></span></div>
      ${DEV.links().map(l => `<a class="wn-row" href="${esc(l.href)}" target="_blank" rel="noopener"><span class="wn-ic">${wnIcon(l.icon)}</span>
        <span class="wn-tx">${l.label}<small>${esc(l.hint)}</small></span><span class="chev" aria-hidden="true">‹</span></a>`).join('')}
    </div>
    <p class="wn-dua">إن نفعك رفيق، فلا تنسَ صاحبه ووالديه من دعائك.</p>
  </div>`;
}

/* ---------- سجلّ الإصدارات ---------- */
function renderChanges() {
  wnMarkSeen();
  const vers = CHANGELOG.map((r, i) => `<section class="wn-ver${i === 0 ? ' cur' : ''}" aria-label="الإصدار ${r.v}">
    <div class="wn-vh"><b>الإصدار ${r.v}</b>${i === 0 ? '<span class="wn-badge">الحالي</span>' : ''}<small>${wnDate(r.date, i === 0)}</small></div>
    <ul>${r.items.map(([t, x]) => `<li><span class="wn-tag ${WN_TAGS[t][1]}">${WN_TAGS[t][0]}</span><span>${esc(x)}</span></li>`).join('')}</ul>
  </section>`).join('');
  return `<button class="circle-btn wn-back" data-wn="back" aria-label="رجوع">›</button>
  <h1 class="large-title">ما الجديد</h1>
  ${vers}`;
}

/* ---------- عن رفيق ---------- */
// عن المطور: وسائل التواصل تظهر فقط إن كانت مكتوبة هنا
const DEV = {
  name: 'أحمد شاهين',
  facebook: 'https://www.facebook.com/profile.php?id=61597318986966',
  email: 'ahmd.shahinn@gmail.com',
  whatsapp: '201000478762',   // بالصيغة الدولية بلا + ولا مسافات
  links() {
    const out = [];
    if (this.facebook) out.push({ icon: 'fb', label: 'صفحة رفيق على فيسبوك', hint: 'آخر الأخبار، وراسلنا من هناك', href: this.facebook });
    if (this.email) out.push({ icon: 'mail', label: 'البريد الإلكتروني', hint: this.email, href: `mailto:${this.email}?subject=${encodeURIComponent('رفيق')}` });
    if (this.whatsapp) out.push({ icon: 'chat', label: 'واتساب', hint: 'لاقتراح أو للإبلاغ عن مشكلة', href: `https://wa.me/${this.whatsapp}` });
    return out;
  },
};
function renderAboutApp() {
  const cur = CHANGELOG[0];
  return `<button class="circle-btn wn-back" data-wn="back" aria-label="رجوع">›</button>
  <div class="wn-hero">
    <span class="wn-logo">${BRAND_SYMBOL}</span>
    <h1>رفيق</h1>
    <small>الإصدار ${cur.v} · ${wnDate(cur.date, true)}</small>
  </div>
  <div class="panel"><p class="wn-blurb">رفيقك في العبادة ومحاسبة النفس — برفقٍ وبلا لوم، بينك وبين الله. مجاني بالكامل، بلا إعلانات ولا بيع للبيانات.</p></div>
  <div class="panel"><h3>المصادر</h3>
    <div class="set-group wn-src">
      <div class="wn-row static"><span class="wn-tx">المصحف وخطه<small>مجمع الملك فهد لطباعة المصحف الشريف</small></span></div>
      <div class="wn-row static"><span class="wn-tx">الأحاديث والأذكار<small>من كتب السنة، وكل نص بمصدره</small></span></div>
      <div class="wn-row static"><span class="wn-tx">المواقيت والتقويم<small>حساب على جهازك، وAladhan، وتقويم أم القرى</small></span></div>
    </div>
  </div>
  <div class="panel">
    <div class="set-group wn-links">
      <button class="wn-row" data-wn="changes"><span class="wn-tx">ما الجديد</span><span class="chev" aria-hidden="true">‹</span></button>
      <a class="wn-row" href="privacy.html"><span class="wn-tx">سياسة الخصوصية</span><span class="chev" aria-hidden="true">‹</span></a>
      <a class="wn-row" href="terms.html"><span class="wn-tx">شروط الاستخدام</span><span class="chev" aria-hidden="true">‹</span></a>
    </div>
  </div>`;
}

/* ---------- ورقة «الجديد في رفيق» ---------- */
// تُستدعى بعد كل رسم: تقرر مرة واحدة هل تظهر الورقة
function maybeWhatsNew() {
  if (wnState.sheet || typeof S === 'undefined' || !S.session || !S.settings.gender || !S.settings.locationSet || view !== 'today') return;
  const seen = wnSeen();
  if (!seen) {
    // أول مرة يعمل فيها هذا الكود على الجهاز: المستخدم القديم يرى جديد هذا الإصدار، والجديد لا يرى شيئاً
    const old = S.startDate && S.startDate < todayKey();
    try { localStorage.setItem(WN_KEY, old ? CHANGELOG[1].v : APP_VERSION); } catch (e) { return; }
    if (!old) return;
  }
  const fresh = CHANGELOG.filter(r => wnCmp(r.v, wnSeen()) > 0);
  const hl = fresh.flatMap(r => r.highlights || []).slice(0, 3);
  if (!hl.length) return;
  if (document.body.classList.contains('sheet-open')) return;
  wnState.sheet = true;
  drawWnSheet(fresh[0], hl);
}

function drawWnSheet(rel, hl) {
  let host = document.getElementById('wnSheet');
  if (!wnState.sheet) { if (host) host.remove(); document.body.classList.remove('sheet-open'); return; }
  if (!host) { host = document.createElement('div'); host.id = 'wnSheet'; document.body.appendChild(host); }
  host.innerHTML = `<div class="pk-dim" data-wn="sheet-close"></div>
    <div class="pk-sheet wn-sheet" tabindex="-1" role="dialog" aria-modal="true" aria-labelledby="wnT">
      <span class="pk-grab" aria-hidden="true"></span>
      <div class="wn-sh-top"><span class="wn-badge">الإصدار ${rel.v}</span><h3 id="wnT">الجديد في رفيق</h3>${rel.lead ? `<p>${esc(rel.lead)}</p>` : ''}</div>
      ${hl.map(h => `<div class="wn-feat"><span class="wn-ic">${wnIcon(h.icon)}</span>
        <span class="wn-tx"><b>${esc(h.title)}</b><small>${esc(h.text)}</small></span>
        ${h.go ? `<button class="link-btn" data-wn="go" data-go="${esc(h.go)}">جرّبها ‹</button>` : ''}</div>`).join('')}
      <button class="primary" data-wn="sheet-close">تمام</button>
      <button class="link-btn wn-all" data-wn="sheet-all">كل التغييرات</button>
    </div>`;
  document.body.classList.add('sheet-open');
  const dlg = host.querySelector('.wn-sheet'); if (dlg) dlg.focus({ preventScroll: true });
}

function wnCloseSheet() { wnState.sheet = false; wnMarkSeen(); drawWnSheet(); }
function wnOpen(v) { view = v; render(); window.scrollTo(0, 0); }

document.addEventListener('click', e => {
  const b = e.target.closest('[data-wn]');
  if (!b) return;
  const a = b.dataset.wn;
  if (a === 'changes' || a === 'about') { wnState.from = view === 'about' ? 'about' : 'settings'; wnOpen(a); return; }
  if (a === 'back') { wnOpen(view === 'changes' ? wnState.from || 'settings' : 'settings'); return; }
  if (a === 'share') {
    navigator.share({ title: 'رفيق', text: 'رفيق — رفيقك في العبادة ومحاسبة النفس، مجاني وبلا إعلانات', url: location.origin + location.pathname }).catch(() => {});
    return;
  }
  if (a === 'sheet-close') { wnCloseSheet(); return; }
  if (a === 'sheet-all') { wnCloseSheet(); wnOpen('changes'); return; }
  if (a === 'go') {
    const [kind, id] = (b.dataset.go || '').split(':');
    wnCloseSheet();
    if (kind === 'tool' && typeof toolState !== 'undefined') { toolState.open = id; wnOpen('tools'); }
    else if (kind === 'view') wnOpen(id);
  }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && wnState.sheet) wnCloseSheet(); });
