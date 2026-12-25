'use strict';
// رفيق — التفاعل: معالجات النقر والتغيير على مستوى الصفحة. جزء من app.js (سكربت عادي يشارك المتغيرات العامة؛ يُحمَّل بعده بالترتيب في index.html).

/* ============================================================
 * التفاعل
 * ============================================================ */
function toast(msg, ms) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.remove('has-btn');
  el.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('show'), ms || Math.max(2200, msg.length * 55));
}

function applyTheme() {
  const root = document.documentElement;
  const t = S.settings.theme;
  if (t === 'light' || t === 'dark') root.dataset.theme = t;
  else delete root.dataset.theme;
  const pal = PALETTES.find(p => p[0] === S.settings.palette) || PALETTES[0];
  root.dataset.palette = pal[0];
  syncThemeColor();
  setTimeout(syncThemeColor, 320);   // بعد انتهاء انتقال لون الخلفية
}

// شريط الحالة/المتصفح أعلى الشاشة بنفس لون خلفية الصفحة — بلا شريط ملوّن مختلف
function syncThemeColor() {
  // نقرأ لون الخلفية من عنصر مخفي بلا انتقال (فلا نلتقط لوناً في منتصف التحوّل)،
  // ونترك المتصفح يحوّله إلى #RRGGBB عبر canvas مهما كانت صيغته (rgb / oklab / color()).
  let probe = document.getElementById('bgProbe');
  if (!probe) {
    probe = document.createElement('i');
    probe.id = 'bgProbe';
    probe.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;background:var(--bg);transition:none';
    document.body.appendChild(probe);
  }
  const raw = getComputedStyle(probe).backgroundColor;
  let bg = raw;
  try {
    const cx = (syncThemeColor._cx ||= document.createElement('canvas').getContext('2d'));
    cx.fillStyle = '#000'; cx.fillStyle = raw;
    cx.fillRect(0, 0, 1, 1);
    const [r, g, b] = cx.getImageData(0, 0, 1, 1).data;
    bg = '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
  } catch (e) { /* نُبقي الصيغة الأصلية */ }
  document.querySelectorAll('meta[name="theme-color"]').forEach(m => { m.removeAttribute('media'); m.content = bg; });
}
try { window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => setTimeout(syncThemeColor, 50)); } catch (e) { /* متصفحات قديمة */ }

document.addEventListener('click', e => {
  if (e.target.id === 'jump' && e.target.showPicker) { try { e.target.showPicker(); } catch (err) { /* يفتح افتراضياً */ } }
  const el = e.target.closest('[data-act]');
  if (!el || el.disabled) return;
  const act = el.dataset.act;
  const id = el.dataset.id;
  const it = id ? BY_ID[id] : null;
  const k = cur;
  if (['check', 'prayer', 'step', 'counter', 'bulk-after', 'mode'].includes(act)) haptic();
  const wasDone = it && ['check', 'prayer', 'step', 'counter'].includes(act) ? isDone(it, getDay(k).v[id]) : null;

  switch (act) {
    case 'tab':
      view = el.dataset.view;
      if (typeof toolState !== 'undefined') toolState.open = null;   // أي تبويب يُغلق الأداة المفتوحة
      if (view === 'profile') Object.assign(profileState, { open: '', error: '', notice: '', gender: null });
      if (view === 'stats') pk = periodStart(statsPeriod, cur);
      render();
      window.scrollTo(0, 0);
      return;
    case 'day': goDay(+el.dataset.delta); return;
    case 'cal-open': openCalendar(); return;
    case 'locate-me': locateMe(); return;
    case 'loc-step-gps': locateMe(); return;
    case 'loc-step-city':
      if ((cityPick.place && setPlace(cityPick.place)) || setCity(($('#locCity') || {}).value)) { render(); window.scrollTo(0, 0); toast(`المواقيت حسب ${userLocation().label}`); }
      return;
    case 'cal-close': closeCalendar(); return;
    case 'cal-month': {
      const next = addMonths(calState.month, +el.dataset.delta);
      if (next <= monthStart(todayKey())) { calState.month = next; drawCalendar(); }
      return;
    }
    case 'cal-pick': haptic(); pickDate(el.dataset.k); return;
    case 'cal-today': pickDate(todayKey()); return;
    case 'jump-card': {
      if (!document.getElementById('card-' + id)) { foldReveal(id); render(); }
      const card = document.getElementById('card-' + id);
      if (card) { card.scrollIntoView({ behavior: 'smooth', block: 'center' }); card.classList.add('flash'); setTimeout(() => card.classList.remove('flash'), 1200); }
      return;
    }
    case 'go-today': cur = todayKey(); render(); swapAnim('next'); window.scrollTo(0, 0); return;
    case 'period': goPeriod(+el.dataset.delta); return;
    case 'period-kind': {
      const nk = el.dataset.val;
      if (!PERIODS[nk] || nk === statsPeriod) return;
      // نبقى على نفس الموضع الزمني: اليوم/الأسبوع/الشهر الذي يحتوي آخر يوم في الفترة الحالية
      const anchor = periodEnd(statsPeriod, pk) > todayKey() ? todayKey() : periodEnd(statsPeriod, pk);
      statsPeriod = nk;
      pk = periodStart(nk, anchor);
      render();
      return;
    }
    case 'period-go': {
      const ns = el.dataset.val;
      if (!ns || ns === pk) return;
      const dir = ns > pk ? 'next' : 'prev';
      pk = ns;
      render();
      swapAnim(dir);
      return;
    }
    case 'check':
      setVal(k, id, getDay(k).v[id] ? null : 1);
      noteSrc(k, id, getDay(k).v[id] ? 'يدوي' : null);
      break;
    case 'prayer': {
      const v = el.dataset.val;
      if (!getDay(k).v[id] && earlyPrayer(k, id)) return;
      setVal(k, id, getDay(k).v[id] === v ? null : v);
      if (getDay(k).v[id] && typeof maybeAskNotify === 'function') setTimeout(maybeAskNotify, 700);
      break;
    }
    case 'step': {
      const n = getDay(k).v[id] || 0;
      setVal(k, id, stepValue(it, n, +el.dataset.delta));
      if (it.type === 'pages') noteSrc(k, id, getDay(k).v[id] ? 'يدوي' : null);
      break;
    }
    case 'counter': {
      const v = getDay(k).v[id];
      setVal(k, id, v && v.d ? null : { d: 1, ...(v && v.n ? { n: v.n } : {}) });
      noteSrc(k, id, getDay(k).v[id] ? 'يدوي' : null);
      break;
    }
    case 'mode': {
      const m = el.dataset.mode;
      // أيام العذر مفعّلة (ولو موروثة من أمس): الزر يفتح نافذة الإنهاء
      if (m === 'excuse' && excuseInfo(k).on) { excuseSheet = k; break; }
      const day = editDay(k);
      day[m] = !day[m];
      if (!day[m]) delete day[m];
      if (m === 'excuse' && day.excuse) delete day.excuseOff;   // العذر والسفر يجتمعان
      markDirty(k);
      cleanup(k);
      save();
      break;
    }
    case 'excuse-end': excuseSheet = k; break;
    case 'excuse-close': excuseSheet = null; break;
    case 'excuse-yes': case 'excuse-no': case 'excuse-stop': {
      excuseSheet = null;
      const yes = act === 'excuse-yes';
      // «انتهت»: علامة انتهاء في اليوم (أو الذي قبله) فلا يرث ما بعده العذر
      const at = act === 'excuse-stop' && el.dataset.back === '1' ? addDays(k, -1) : k;
      const day = editDay(at);
      if (yes) { day.excuse = true; delete day.excuseOff; }
      else { delete day.excuse; day.excuseOff = true; }
      markDirty(at);
      if (at !== k) { const d2 = editDay(k); if (d2.excuse) { delete d2.excuse; markDirty(k); } }
      save();
      if (!yes) toast('عادت الصلوات إلى جدولكِ · تقبّل الله');
      break;
    }
    case 'bulk-after': {
      const day = getDay(k);
      const list = DAILY.filter(i => i.after && visibleOn(i, k) && applicable(i, day, k));
      const all = list.every(i => day.v[i.id]);
      list.forEach(i => setVal(k, i.id, all ? null : 1));
      break;
    }
    case 'palette':
      S.settings.palette = el.dataset.val;
      save();
      applyTheme();
      if (view === 'profile') { renderKeepingProfile(); return; }   // لا نمسح ما يكتبه في نموذج البيانات
      break;
    case 'gender': {
      if ($('#welcomeFirst')) {
        const nm = readName('welcome');
        if (nm.error) { toast(nm.error); $('#' + nm.focus).focus(); return; }
        if (S.session) Object.assign(S.session.user, { firstName: nm.first, lastName: nm.last, name: nm.first + ' ' + nm.last });
      }
      S.settings.gender = el.dataset.val === 'female' ? 'female' : 'male';
      save();
      if (S.session) Auth.saveProfile({ firstName: S.session.user.firstName, lastName: S.session.user.lastName, gender: S.settings.gender }).catch(() => {});
      break;
    }
    case 'auth-provider': {
      if (authState.busy) return;
      const prov = el.dataset.val;
      if (!Auth.enabled[prov]) { authFail(`تسجيل الدخول عبر ${PROVIDER_NAMES[prov]} غير مفعّل بعد. استخدم البريد الإلكتروني حالياً.`); return; }
      runAuth(prov, async () => {
        const user = await Auth.signInWithProvider(prov);
        if (user) signedIn(user);
      });
      return;
    }
    case 'intro-next':
      introState.dir = 'next';
      introState.step = Math.min(INTRO_SLIDES.length - 1, introState.step + 1);
      break;
    case 'intro-go': {
      const to = +el.dataset.i;
      if (to === introState.step) return;
      introState.dir = to > introState.step ? 'next' : 'prev';
      introState.step = to;
      break;
    }
    case 'intro-signin':
      finishIntro('signin');
      return;
    case 'intro-skip':   // من تخطّى الترحيب جديد غالباً، ومن له حساب عنده زر «تسجيل الدخول»
    case 'intro-start':
      finishIntro('signup');
      return;
    case 'profile-open':
      Object.assign(profileState, { open: el.dataset.val, error: '', notice: '' });
      render();
      { const f = $('#profPass'); if (f) f.focus(); }
      return;
    case 'profile-gender':
      // بدون إعادة رسم حتى لا تضيع التعديلات المكتوبة في الحقول
      profileState.gender = el.dataset.val === 'female' ? 'female' : 'male';
      el.parentElement.querySelectorAll('button').forEach(btn => {
        const on = btn === el;
        btn.setAttribute('aria-pressed', on); btn.setAttribute('aria-checked', on);
      });
      haptic();
      syncProfileSave();
      return;
    case 'profile-close':
      Object.assign(profileState, { open: '', error: '' });
      break;
    case 'signup-gender':
      authState.signupGender = el.dataset.val === 'female' ? 'female' : 'male';
      el.parentElement.querySelectorAll('button').forEach(b => {
        const on = b === el;
        b.setAttribute('aria-pressed', on); b.setAttribute('aria-checked', on);
      });
      haptic();
      return;
    case 'auth-eye': {
      const inp = document.getElementById(el.dataset.val);
      if (inp) {
        const show = inp.type === 'password';
        inp.type = show ? 'text' : 'password';
        el.setAttribute('aria-pressed', String(show));
        el.setAttribute('aria-label', show ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور');
      }
      return;
    }
    case 'auth-tab': {
      const em = $('#authEmail');
      if (em) authState.email = em.value.trim();
      Object.assign(authState, { tab: el.dataset.val, error: '' });
      break;
    }
    case 'auth-mode': {
      const em = $('#authEmail');
      if (em) authState.email = em.value.trim();
      Object.assign(authState, { mode: el.dataset.val, error: '' });
      break;
    }
    case 'auth-forgot': {
      const email = ($('#authEmail').value || '').trim();
      authState.email = email;
      if (!EMAIL_RE.test(email)) { authFail('اكتب بريدك الإلكتروني أولاً، ثم اضغط «نسيت كلمة المرور».'); return; }
      runAuth('email', async () => {
        await Auth.resetPassword(email);
        authState.busy = '';
        render();
        toast('أرسلنا رابط إعادة تعيين كلمة المرور إلى بريدك');
      });
      return;
    }
    case 'confirm-resend':
      runAuth('resend', async () => {
        await Auth.resendConfirmation(authState.email);
        authState.busy = '';
        render();
        toast('أعدنا إرسال رابط التأكيد');
      });
      return;
    case 'otp-back':
      Object.assign(authState, { step: 'form', error: '' });
      break;
    case 'otp-resend':
      runAuth('resend', async () => {
        await Auth.sendPhoneOtp(authState.cc + authState.phone);
        Object.assign(authState, { busy: '', resendAt: Date.now() + 30000 });
        render();
        toast('أعدنا إرسال الرمز');
      });
      return;
    case 'quick-tool':
      view = 'tools';
      openTool(el.dataset.val);
      return;
    case 'reauth':
      Object.assign(authState, { reauth: true, mode: 'signin', tab: 'email', step: 'form', error: '', busy: '', email: (S.session && S.session.user.email) || authState.email });
      render(); window.scrollTo(0, 0);
      return;
    case 'reauth-cancel':
      authState.reauth = false; render(); window.scrollTo(0, 0);
      return;
    case 'signout':
      (async () => {
        if (!await askConfirm('تسجيل الخروج من هذا الجهاز؟', 'سجلاتك محفوظة في حسابك.', 'تسجيل الخروج')) return;
        manualSignOut = true;
        await Sync.flush();
        Sync.stop();
        await Auth.signOut().catch(() => {});
        authLost = false;
        switchToAnon();
        applyTheme();
        Object.assign(authState, { step: 'form', error: '', busy: '' });
        render();
        window.scrollTo(0, 0);
      })();
      return;
    case 'sync-now':
      Sync.now();
      return;
    case 'tsec-toggle': {
      const id = el.dataset.val;
      targetsOpen.has(id) ? targetsOpen.delete(id) : targetsOpen.add(id);
      break;
    }
    case 'tsec-switch': {
      const sec = SECTIONS.find(s => s.id === el.dataset.val);
      if (!sec) return;
      const allOn = sec.items.every(isOn);
      for (const it of sec.items) S.settings.targets[it.id] = !allOn;
      save();
      break;
    }
    case 'notify-level':
      setNotifyLevel(el.dataset.val);
      break;
    case 'notify-enable':
      enableNotifyFromSettings();
      return;
    case 'notify-test':
      testNotify();
      return;
    case 'asr-school':
      S.settings.asrSchool = el.dataset.val === 'hanafi' ? 'hanafi' : 'std';
      save();
      toast(asrHanafi() ? 'وقت العصر على المذهب الحنفي' : 'وقت العصر على قول الجمهور');
      break;
    case 'weekly-close':
      try { localStorage.setItem(WEEKLY_KEY, todayKey()); } catch (err) { /* لا شيء */ }
      break;
    case 'digits':
      S.settings.digits = el.dataset.val === 'ar' ? 'ar' : 'la';
      save(); setTimeout(pushSync, 300);   // نص الإشعارات من الخادم
      render(); digitsIn(document.body);   // وما هو خارج الصفحة (شريط التنبيه وغيره)
      return;
    case 'clock':
      S.settings.clock = el.dataset.val === '24' ? '24' : '12';
      save();
      break;
    case 'theme':
      S.settings.theme = el.dataset.val;
      save();
      applyTheme();
      if (view === 'profile') { renderKeepingProfile(); return; }   // لا نمسح ما يكتبه في نموذج البيانات
      break;
    case 'export': exportData(); return;
    case 'import': $('#importFile').click(); return;
    case 'reset':
      askConfirm('مسح كل البيانات؟', S.session ? 'تُمسح كل تسجيلاتك وإعداداتك من هذا الجهاز ومن حسابك نهائياً، ولا يمكن التراجع.'
        : 'تُمسح كل تسجيلاتك وإعداداتك من هذا الجهاز نهائياً، ولا يمكن التراجع.', 'مسح الكل', true).then(ok => { if (ok) resetAll(); });
      return;
    default: return;
  }
  render();
  if (wasDone === false && isDone(it, getDay(k).v[id])) blessItem(id, it);
});

// كلمة خفيفة على البند الذي سجّلته للتو، ثم تختفي (لا تُحفظ ولا تتكرر للبند نفسه حتى يُلغى ويُعاد)
const BLESS = { prayer: 'تقبّل الله صلاتك', sadaqa: 'تقبّل الله صدقتك', fast_vol: 'تقبّل الله صيامك', fast_ramadan: 'تقبّل الله صيامك' };
// تسجيل صلاة اليوم قبل دخول وقتها: تنبيه أولاً، وضغطة ثانية خلال ٥ ثوانٍ تسجّلها (قد تكون المواقيت مختلفة عن مسجده)
const early = { id: '', at: 0 };
function earlyPrayer(k, id) {
  if (k !== todayKey() || !notYetToday(id)) return false;
  if (early.id === id && Date.now() - early.at < 5000) { early.id = ''; return false; }
  Object.assign(early, { id, at: Date.now() });
  const at = prayerTimeline(k).times[id];
  toast(`لم يدخل وقت ${prayerName(id, k)} بعد${at ? ` — يُؤذَّن ${prayerClock(at)}` : ''}. اضغط مرة أخرى لتسجيلها`, 4500);
  return true;
}

function blessItem(id, it) {
  if (S.settings.bless === false) return;
  const card = document.getElementById('card-' + id);
  if (!card) return;
  const b = document.createElement('span');
  b.className = 'bless';
  b.setAttribute('role', 'status');
  b.textContent = BLESS[id] || BLESS[it.type] || 'تقبّل الله';
  card.appendChild(b);
  setTimeout(() => b.remove(), 1700);
}

async function resetAll() {
  if (S.session) {
    try { await Sync.wipeRemote(); }
    catch (err) { toast('تعذّر المسح من حسابك. تحقق من الاتصال وحاول مرة أخرى.'); return; }
    ToolSync.drop('habits');
    S = normalize({ session: S.session });
    save();
  } else {
    try { localStorage.removeItem(ANON_KEY); } catch (err) { /* ignore */ }
    S = normalize(null);
  }
  cur = todayKey();
  applyTheme();
  render();
  toast('تم مسح البيانات');
}
function importData(data) {
  data.session = S.session;
  delete data.pending; delete data._sh;
  S = normalize(data);
  if (S.session) {
    const now = Date.now();
    for (const k of Object.keys(S.days)) { S.days[k].u = now; S.pending[k] = 1; }
    S.settingsU = now;
    S.pendingSettings = true;
  }
  save();
  applyTheme();
  render();
  toast('تم الاستيراد');
}

document.addEventListener('change', e => {
  const el = e.target;
  if (el.id === 'jump') {
    if (el.value && el.value <= todayKey()) { cur = el.value; render(); }
    return;
  }
  if (el.dataset.act === 'counter-n') {
    const n = Math.max(0, parseInt(el.value, 10) || 0);
    setVal(cur, el.dataset.id, n ? { d: 1, n } : null);
    noteSrc(cur, el.dataset.id, n ? 'يدوي' : null);
    render();
    return;
  }
  if (el.dataset.act === 'pages-n') {
    const n = Math.max(0, Math.min(604, parseInt(el.value, 10) || 0));
    setVal(cur, el.dataset.id, n);
    noteSrc(cur, el.dataset.id, n ? 'يدوي' : null);
    render();
    return;
  }
  if (el.dataset.target) {
    S.settings.targets[el.dataset.target] = el.checked;
    save();
    render();   // تحديث عدد القسم والملخص
    return;
  }
  if (el.dataset.set) {
    const key = el.dataset.set;
    let val;
    if (el.type === 'checkbox') val = el.checked;
    else if (el.type === 'number') val = Math.max(1, Math.min(+el.max || 999, parseInt(el.value, 10) || 1));
    else val = el.value;
    S.settings[key] = val;
    save();
    applyTheme();
    render();
    return;
  }
  if (el.id === 'importFile' && el.files && el.files[0]) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        if (!data || typeof data.days !== 'object') throw new Error('bad');
        askConfirm('استيراد النسخة؟', 'ستحلّ محل بياناتك الحالية.', 'استيراد', true).then(ok => { if (ok) importData(data); }).catch(() => toast('الملف غير صالح'));
      } catch (err) {
        toast('الملف غير صالح');
      }
    };
    reader.readAsText(el.files[0]);
    el.value = '';
  }
});

function exportData() {
  const blob = new Blob([JSON.stringify({ ...S, habits: Habits.live(hbDoc()), session: undefined, pending: undefined, pendingSettings: undefined, settingsU: undefined, _sh: undefined }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `rafiq-backup-${todayKey()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// تحديث «اليوم» إذا بقي التطبيق مفتوحاً بعد منتصف الليل
let lastToday = todayKey();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  const t = todayKey();
  if (t !== lastToday) {
    if (cur === lastToday) cur = t;
    lastToday = t;
    render();
  }
});
