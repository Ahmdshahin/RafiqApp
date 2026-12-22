'use strict';
/*
 * رفيق — حاسبة الزكاة: سعر السوق وموعد الحول (الحساب نفسه في zakat.js)
 * - السعر من xaus.com (مجاني بلا مفتاح): نرسل رمز العملة فقط. سعر كتبه المستخدم بيده لا نغيّره أبداً حتى يطلب.
 * - العملات التي يبتعد سعرها الرسمي كثيراً عن سعر السوق في بلدها ليست في القائمة: يكتب صاحبها السعر.
 * - الحول: تاريخ بلوغ النصاب في S.settings.zakat { start, remind } ويُزامَن، وموعده التالي بالتقويم الهجري (hijri.js)
 *   يُرسل مع اشتراك الإشعارات (notify.js: zakatDue) ليذكّر به الخادم. المبالغ لا تُحفظ ولا تُرسل.
 * يعتمد على: zakat.js و hijri.js (hjOf, hjToDn, hjLabel, hjDays, HJ_G_FULL) و app.js (S, save, esc, toast) و notify.js (pushSync).
 */
const ZK_CURS = [['EGP', 'ج.م', 'جنيه مصري'], ['SAR', 'ر.س', 'ريال سعودي'], ['AED', 'د.إ', 'درهم إماراتي'], ['KWD', 'د.ك', 'دينار كويتي'],
  ['QAR', 'ر.ق', 'ريال قطري'], ['BHD', 'د.ب', 'دينار بحريني'], ['OMR', 'ر.ع', 'ريال عماني'], ['JOD', 'د.أ', 'دينار أردني'],
  ['MAD', 'د.م', 'درهم مغربي'], ['TND', 'د.ت', 'دينار تونسي'], ['TRY', '₺', 'ليرة تركية'], ['USD', '$', 'دولار أمريكي'], ['EUR', '€', 'يورو'], ['GBP', '£', 'جنيه إسترليني']];
const ZK_FRESH_MS = 6 * 3600e3, ZK_OZ = 31.1034768;
const zkMarket = { busy: false, error: false };

/* ---------- سعر السوق ---------- */
// رد الخدمة ← سعر جرام الذهب الخالص والفضة بالعملة، أو null إن لم يكن صالحاً
function zkParsePrice(j, code) {
  const gold = j && j.xau && j.xau.currency === code && j.xau.unit === 'gram' ? Number(j.xau.price) : 0;
  const silver = j ? Number(j.silver_usd_oz) * Number(j.fx_rate) / ZK_OZ : 0;
  if (!(gold > 0) || (j.data_state && j.data_state.status === 'unavailable')) return null;
  return { code, gold, silver: silver > 0 ? silver : 0, at: Date.parse(j.price_as_of || j.updated_at) || Date.now(), got: Date.now() };
}
const zkRound = n => (n ? String(n >= 100 ? Math.round(n) : Math.round(n * 1000) / 1000) : '');
function zkApplyMarket() {
  const p = zkPrefs(), m = p.market;
  if (!p.auto || !m || m.code !== p.code) return;
  p.goldPrice = zkRound(m.gold * p.goldK / 24); p.silverPrice = zkRound(m.silver);
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  set('zkGold', p.goldPrice); set('zkSilver', p.silverPrice);
}
async function zkFetchPrice() {
  const p = zkPrefs(), code = p.code;
  if (!p.auto || code === 'other' || zkMarket.busy) return;
  if (p.market && p.market.code === code && Date.now() - p.market.got < ZK_FRESH_MS) { zkMarketDraw(); return; }
  zkMarket.busy = true; zkMarket.error = false; zkMarketDraw();
  try {
    const r = await fetch(`https://xaus.com/api/v1/spot?currency=${code}&unit=gram&compact=1`, { signal: AbortSignal.timeout(9000), credentials: 'omit', referrerPolicy: 'no-referrer' });
    const m = r.ok ? zkParsePrice(await r.json(), code) : null;
    if (!m) throw new Error('price');
    p.market = m;
  } catch (e) { zkMarket.error = true; }
  zkMarket.busy = false;
  if (p.code !== code) { zkFetchPrice(); return; }   // غيّر العملة أثناء الطلب
  zkMarketDraw(); zkSavePrefs();
}
function zkMarketDraw() {
  zkApplyMarket();
  const el = document.getElementById('zkPrice'); if (el) el.innerHTML = zkPriceNote();
  zkRefresh();
}
function zkPriceNote() {
  const p = zkPrefs(), m = p.market && p.market.code === p.code ? p.market : null;
  if (p.code === 'other') return 'اكتب سعر الجرام في بلدك.';
  if (!p.auto) return 'كتبت السعر بنفسك. <button class="link-btn" data-zk-auto>استعمل سعر السوق</button>';
  if (zkMarket.busy) return 'جارٍ جلب سعر السوق…';
  const when = m ? `${makeFmt('ar-EG', { day: 'numeric', month: 'long', ...(placeTZ() ? { timeZone: placeTZ() } : {}) }).format(new Date(m.at))}، ${clockAr(new Date(m.at))}` : '';
  const err = zkMarket.error ? `تعذّر جلب السعر الآن${m ? `، وهذا آخر سعر (${when})` : ' — اكتبه بنفسك'}. <button class="link-btn" data-zk-auto>حاول مرة أخرى</button>` : '';
  return err || (m ? `سعر تقريبي من السوق العالمي (xaus.com)، ${when}. أسعار المحلات في بلدك قد تختلف، ويمكنك تعديله.` : '');
}
function zkCurHTML() {
  const p = zkPrefs();
  return `<label class="zk-row"><span>العملة</span><span class="zk-in wide"><select id="zkCode" data-zk-code aria-label="العملة">${ZK_CURS.map(([c, , n]) =>
    `<option value="${c}"${p.code === c ? ' selected' : ''}>${n}</option>`).join('')}<option value="other"${p.code === 'other' ? ' selected' : ''}>عملة أخرى</option></select></span></label>
    <label class="zk-row" id="zkCurRow"${p.code === 'other' ? '' : ' hidden'}><span>رمز العملة</span><span class="zk-in sm"><input id="zkCur" data-zk-pref="cur" maxlength="12" value="${esc(p.cur)}"></span></label>`;
}
// كتب المستخدم سعراً بيده: يبقى كما كتبه
function zkManual() { const p = zkPrefs(); if (p.auto) { p.auto = false; const el = document.getElementById('zkPrice'); if (el) el.innerHTML = zkPriceNote(); } }
function zkSetCode(code) {
  const p = zkPrefs(), c = ZK_CURS.find(x => x[0] === code);
  p.code = c ? code : 'other'; p.goldPrice = ''; p.silverPrice = ''; p.auto = !!c;
  if (c) p.cur = c[1];
  zkMarket.error = false; zkSavePrefs(); render(); zkFetchPrice();
}

/* ---------- الحول ---------- */
const zkDn = k => { const [y, m, d] = k.split('-').map(Number); return Math.floor(Date.UTC(y, m - 1, d) / DAY_MS); };
const zkKey = dn => hjDateOf(dn).toISOString().slice(0, 10);
const zkHawl = () => { const z = S.settings.zakat; return z && /^\d{4}-\d{2}-\d{2}$/.test(z.start || '') ? z : null; };
// موعد الزكاة القادم (رقم اليوم): أول ذكرى هجرية لبلوغ النصاب من اليوم فصاعداً. يوم ٣٠ في شهر من ٢٩ يوماً ← آخر الشهر
function zkNextDue(start, today = hjToday()) {
  const h = hjOf(zkDn(start));
  for (let y = Math.max(h.y + 1, hjOf(today).y); y <= HJ_MAX_Y; y++) {
    const dn = hjToDn(y, h.m, h.d) ?? hjToDn(y, h.m, 29);
    if (dn !== null && dn >= today) return dn;
  }
  return null;
}
// لاشتراك الإشعارات: 'YYYY-MM-DD' أو '' (بلا موعد أو بلا تذكير)
function zakatDueKey() {
  const z = zkHawl(), dn = z && z.remind !== false ? zkNextDue(z.start) : null;
  return dn === null ? '' : zkKey(dn);
}
function zkHawlHTML() {
  const z = zkHawl(), dn = z ? zkNextDue(z.start) : null;
  const perm = pushReady() && notifPermission() === 'granted' && S.settings.notify.level !== 'off';
  return `<div class="zk-box" id="zkHawl">
    <label class="zk-row"><span>بلغ مالي النصاب يوم</span><span class="zk-in wide"><input type="date" id="zkStart" min="2000-01-01" max="${todayKey()}" value="${z ? z.start : ''}"></span></label>
    ${dn === null ? '' : `<div class="zk-hawl" id="zkDue"><small>بلغ النصاب ${hjLabel(hjOf(zkDn(z.start)))}. موعد زكاتك القادم:</small>
      <b>${hjLabel(hjOf(dn))}</b><small>${HJ_G_FULL.format(hjDateOf(dn))} م · ${hjDays(dn - hjToday())}</small></div>
    <label class="check-row"><span>ذكّرني<small>قبله بأسبوع، وفي يومه${perm ? '' : ' — فعّل التنبيهات من الإعدادات أولاً ليصلك'}</small></span>
      <span class="switch"><input type="checkbox" id="zkRemind" ${z.remind !== false ? 'checked' : ''} aria-label="ذكّرني بموعد الزكاة"><i></i></span></label>
    <div class="zk-price"><button class="link-btn" data-zk-hawl-clear>حذف الموعد</button></div>`}
  </div>
  <div class="rq-note">يُحسب الحول بالسنة الهجرية (تقويم أم القرى)، وقد يختلف يوماً عن الرؤية في بلدك. وإن نقص مالك عن النصاب أثناء العام فالحول يبدأ من جديد عند جمهور العلماء، فغيّر التاريخ.</div>`;
}
function zkSetHawl(next) {
  S.settings.zakat = next;   // الحذف = null لا إزالة المفتاح: الدمج (core/merge.js) يُبقي مفتاحاً غاب عن الخادم
  save(); render(); setTimeout(pushSync, 300);
}

document.addEventListener('change', e => {
  if (!zkOpen()) return;
  const t = e.target;
  if (t.id === 'zkCode') zkSetCode(t.value);
  else if (t.id === 'zkStart') { if (!t.value) return; if (t.value > todayKey() || t.value < '2000-01-01') { toast('اختر تاريخاً مضى'); render(); } else zkSetHawl({ remind: true, ...(zkHawl() || {}), start: t.value }); }
  else if (t.id === 'zkRemind') zkSetHawl({ ...zkHawl(), remind: t.checked });
});
onToolClick('zakat', e => {
  if (e.target.closest('[data-zk-auto]')) { zkPrefs().auto = true; if (zkMarket.error) zkPrefs().market = null; zkFetchPrice(); zkSavePrefs(); }
  else if (e.target.closest('[data-zk-hawl-clear]')) { zkSetHawl(null); toast('حُذف الموعد'); }
});
