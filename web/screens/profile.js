'use strict';
// رفيق — شاشة «الملف الشخصي». جزء من app.js (سكربت عادي يشارك المتغيرات العامة؛ يُحمَّل بعده بالترتيب في index.html).

/* ---------- الملف الشخصي ---------- */
// كل البيانات قابلة للتعديل ما عدا البريد الإلكتروني
const profileState = { open: '', busy: '', error: '', notice: '', gender: null };   // open: '' | 'password'

// يفصل رقم التليفون المحفوظ (+20101...) إلى رمز الدولة والرقم
function splitPhone(full) {
  if (!full) return { cc: '+20', num: '' };
  const cc = COUNTRIES.map(c => c[0]).sort((a, b) => b.length - a.length).find(c => full.startsWith(c));
  return cc ? { cc, num: full.slice(cc.length) } : { cc: '+20', num: full.replace(/^\+/, '') };
}

// هل في النموذج تغييرات لم تُحفظ؟ (نقارن بالقيم الأصلية في الحقول نفسها)
function profileDirty() {
  const form = document.querySelector('[data-form="profile-info"]');
  const g = profileState.gender && profileState.gender !== S.settings.gender;
  if (!form) return !!g;
  const changed = [...form.querySelectorAll('input')].some(i => i.value !== i.defaultValue)
    || [...form.querySelectorAll('select')].some(sel => sel.selectedOptions[0] && !sel.selectedOptions[0].defaultSelected);
  return changed || !!g;
}
function syncProfileSave() {
  const btn = document.getElementById('pfSave');
  if (btn && !profileState.busy) btn.disabled = !profileDirty();
  const cc = document.getElementById('profCc'), ccl = document.getElementById('pfCcLabel');
  if (cc && ccl) ccl.textContent = cc.value;
  const hint = document.getElementById('pfGenderHint');
  if (hint) hint.hidden = (profileState.gender || S.settings.gender) !== 'female';
}
document.addEventListener('input', e => { if (e.target.closest && e.target.closest('[data-form="profile-info"]')) syncProfileSave(); });
document.addEventListener('change', e => { if (e.target.closest && e.target.closest('[data-form="profile-info"]')) syncProfileSave(); });

function renderProfile() {
  const u = S.session.user, p = profileState, busy = !!p.busy, dis = busy ? 'disabled' : '';
  const name = u.name || '';
  const initial = esc(initialOf(u));
  const emailUser = u.provider === 'email';
  const gender = p.gender || S.settings.gender;
  const ph = splitPhone(u.phoneNumber);
  const err = p.error ? `<div class="form-error" role="alert">${esc(p.error)}</div>` : '';
  const notice = p.notice ? `<div class="form-notice" role="status">${esc(p.notice)}</div>` : '';

  const passBlock = p.open === 'password' ? `
    <form class="profile-form" data-form="profile-pass" novalidate>
      <label class="field"><span>كلمة المرور الجديدة</span>
        <input class="text-input" id="profPass" type="password" dir="ltr" autocomplete="new-password" placeholder="8 أحرف على الأقل" ${dis}></label>
      <label class="field"><span>تأكيد كلمة المرور</span>
        <input class="text-input" id="profPass2" type="password" dir="ltr" autocomplete="new-password" placeholder="أعد كتابة كلمة المرور" ${dis}></label>
      <div class="profile-actions">
        <button class="primary" type="submit" ${dis}>${p.busy === 'password' ? 'جارٍ الحفظ…' : 'حفظ كلمة المرور'}</button>
        <button class="btn-ghost" type="button" data-act="profile-close" ${dis}>إلغاء</button>
      </div>
    </form>` : '';

  return `
  <div class="topbar">
    <span style="width:44px"></span>
    <span></span><span style="width:44px"></span>
  </div>
  <div class="pf-card">
    <div class="pf-avatar" aria-hidden="true">${initial}</div>
    <h1 class="pf-name">${esc(name || 'مستخدم رفيق')}</h1>
    ${u.nickname ? `<p class="pf-nick">@${esc(u.nickname)}</p>` : ''}
    ${u.email || u.phone ? `<p class="pf-contact" dir="ltr">${esc(u.email || u.phone)}</p>` : ''}
    <div class="pf-chips">
      <span>معك في رفيق منذ ${esc(fmt(FMT_SHORT, S.startDate))}</span>
      ${u.provider ? `<span>الدخول عبر ${esc(PROVIDER_NAMES[u.provider] || u.provider)}</span>` : ''}
    </div>
  </div>
  ${err}${notice}

  <form class="pf-form" data-form="profile-info" novalidate>
    <h2 class="dk-sec">البيانات الشخصية</h2>
    <div class="pf-group">
      <label class="pf-row"><span>الاسم الأول</span>
        <input id="profFirst" type="text" autocomplete="given-name" maxlength="24" value="${esc(nameParts(u).first || '')}" ${dis}></label>
      <label class="pf-row"><span>اسم العائلة</span>
        <input id="profLast" type="text" autocomplete="family-name" maxlength="24" value="${esc(nameParts(u).last || '')}" ${dis}></label>
      <label class="pf-row"><span>الاسم المستعار</span>
        <input id="profNick" type="text" autocomplete="nickname" maxlength="24" placeholder="اختياري" value="${esc(u.nickname || '')}" ${dis}></label>
    </div>
    <p class="pf-hint">الاسم المستعار يظهر بدل اسمك الحقيقي عند المنافسة، مثل «ساعي الخير».</p>

    <h2 class="dk-sec">التواصل</h2>
    <div class="pf-group">
      <div class="pf-row"><label for="profPhone">التليفون</label>
        <span class="pf-phone" dir="ltr">
          <span class="pf-cc"><b id="pfCcLabel">${esc(ph.cc)}</b>
            <select id="profCc" aria-label="رمز الدولة" ${dis}>
              ${COUNTRIES.map(([c, n]) => `<option value="${c}" ${ph.cc === c ? 'selected' : ''}>${n} ${c}</option>`).join('')}
            </select></span>
          <input id="profPhone" type="tel" inputmode="tel" autocomplete="tel-national" placeholder="اختياري" value="${esc(ph.num)}" ${dis}>
        </span></div>
    </div>

    <h2 class="dk-sec">نوع الحساب</h2>
    <div class="seg two pf-gender" role="radiogroup" aria-label="نوع الحساب">
      ${[['male', 'ذكر'], ['female', 'أنثى']].map(([v, l]) => `<button type="button" role="radio" data-act="profile-gender" data-val="${v}" aria-pressed="${gender === v}" aria-checked="${gender === v}" ${dis}>${l}</button>`).join('')}
    </div>
    <p class="pf-hint" id="pfGenderHint"${gender === 'female' ? '' : ' hidden'}>يظهر لكِ زر «أيام العذر» في شاشة اليوم.</p>

    <button class="primary pf-save" id="pfSave" type="submit" ${busy || !(profileState.gender && profileState.gender !== S.settings.gender) ? 'disabled' : ''}>${p.busy === 'info' ? 'جارٍ الحفظ…' : 'حفظ التغييرات'}</button>
  </form>

  <div class="panel"><h3>الحساب</h3>
    <div class="set-group">
      ${u.email ? `<div class="field-row"><span>البريد الإلكتروني<small dir="ltr" style="text-align:start">${esc(u.email)}</small></span>
        <span class="locked" title="لا يمكن تغيير البريد الإلكتروني"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>ثابت</span></div>` : ''}
      ${u.phone ? `<div class="field-row"><span>رقم الدخول<small dir="ltr" style="text-align:start">${esc(u.phone)}</small></span></div>` : ''}
      ${emailUser ? `<div class="field-row"><span>كلمة المرور<small>••••••••</small></span>
        ${p.open !== 'password' ? `<button class="link-btn" data-act="profile-open" data-val="password" ${dis}>تغيير</button>` : ''}</div>` : ''}
      ${passBlock}
    </div>
  </div>

  ${appearancePanel()}

  ${syncCardHTML()}

  <div class="panel"><h3>بياناتي</h3>
    <p class="note">سجلاتك محفوظة في حسابك ومتزامنة بين أجهزتك. ويمكنك أخذ نسخة منها على جهازك.</p>
    <div class="btns">
      <button class="btn" data-act="export">تصدير نسخة احتياطية</button>
      <button class="btn" data-act="import">استيراد نسخة</button>
      <button class="btn danger" data-act="reset">مسح كل البيانات</button>
    </div>
  </div>

  <div class="panel">
    <button class="signout-row" data-act="signout">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 16l-4-4 4-4"/><path d="M6 12h10"/></svg>
      تسجيل الخروج
    </button>
  </div>`;
}

// يعيد الرسم مع الإبقاء على ما كتبه المستخدم في نموذج البيانات (عند خطأ أو أثناء الحفظ)
function renderKeepingProfile(keep = true) {
  const ids = ['profFirst', 'profLast', 'profNick', 'profPhone', 'profCc'];
  const vals = keep ? ids.map(id => { const el = document.getElementById(id); return el ? el.value : null; }) : [];
  render();
  if (keep) ids.forEach((id, i) => { const el = document.getElementById(id); if (el && vals[i] != null) el.value = vals[i]; });
  syncProfileSave();
}
async function runProfile(kind, fn) {
  Object.assign(profileState, { busy: kind, error: '', notice: '' });
  renderKeepingProfile();
  let ok = true;
  try { await fn(); }
  catch (err) { ok = false; profileState.error = AUTH_ERRORS[err && err.message] || AUTH_ERRORS.unknown; }
  profileState.busy = '';
  renderKeepingProfile(!ok);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

const profileFail = msg => { Object.assign(profileState, { error: msg, notice: '' }); renderKeepingProfile(); window.scrollTo({ top: 0, behavior: 'smooth' }); };

document.addEventListener('submit', e => {
  const form = e.target.closest('[data-form^="profile-"]');
  if (!form || !S.session) return;
  e.preventDefault();
  if (profileState.busy) return;

  if (form.dataset.form === 'profile-info') {
    const nm = readName('prof');
    const nickname = ($('#profNick').value || '').trim().replace(/^@/, '').slice(0, 24);
    const num = ($('#profPhone').value || '').replace(/[^\d]/g, '').replace(/^0+/, '');
    const phoneNumber = num ? $('#profCc').value + num : '';
    const gender = profileState.gender || S.settings.gender;
    if (nm.error) return profileFail(nm.error);
    if (nickname && nickname.length < 2) return profileFail('الاسم المستعار حرفان على الأقل، أو اتركه فارغاً.');
    if (num && (num.length < 7 || num.length > 13)) return profileFail('اكتب رقم تليفون صحيحاً بدون رمز الدولة، أو اتركه فارغاً.');
    if (!gender) return profileFail('اختر نوع الحساب.');
    return runProfile('info', async () => {
      await Auth.saveProfile({ firstName: nm.first, lastName: nm.last, nickname, phoneNumber, gender });
      Object.assign(S.session.user, { firstName: nm.first, lastName: nm.last, name: nm.first + ' ' + nm.last, nickname, phoneNumber });
      S.settings.gender = gender;
      profileState.gender = null;
      save();
      profileState.notice = 'تم حفظ التغييرات';
    });
  }
  if (form.dataset.form === 'profile-pass') {
    const pass = $('#profPass').value;
    if (pass.length < 8) return profileFail('كلمة المرور يجب أن تكون 8 أحرف على الأقل.');
    if (pass !== $('#profPass2').value) return profileFail('كلمتا المرور غير متطابقتين.');
    return runProfile('password', async () => {
      await Auth.updatePassword(pass);
      profileState.open = '';
      profileState.notice = 'تم تغيير كلمة المرور';
    });
  }
});
