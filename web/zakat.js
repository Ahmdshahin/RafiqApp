'use strict';
/*
 * رفيق — حاسبة الزكاة (زكاة المال والذهب والفضة وعروض التجارة)
 * - النصاب: ٨٥ جراماً من الذهب الخالص أو ٥٩٥ جراماً من الفضة (يختار المستخدم).
 * - الذهب بعياراته يُحوَّل إلى ما يعادله من الذهب الخالص (عيار ٢٤).
 * - المقدار: ربع العشر (٢٫٥٪) إذا بلغ المال النصاب وحال عليه الحول الهجري.
 * - سعر السوق وموعد الحول في zakat-plus.js.
 * - الأسعار والعملة تُحفظ على هذا الجهاز فقط، والمبالغ لا تُحفظ إطلاقاً.
 * يعتمد على: app.js (esc, view, render) و tools.js و dua.js (AR_NUM).
 */
const ZK_GOLD_NISAB = 85, ZK_SILVER_NISAB = 595, ZK_RATE = 0.025;
const ZK_PREFS_KEY = 'rafiq.zakatPrefs';
const ZK_FIELDS = {
  cash: 'النقود في اليد والحسابات البنكية',
  saved: 'الودائع والشهادات (أصل المبلغ)',
  receivable: 'ديون لك على الغير مرجوّة السداد',
  trade: 'عروض التجارة (قيمة البضاعة بسعر البيع)',
  stocks: 'الأسهم والصناديق المعدّة للتجارة (القيمة السوقية)',
  g24: 'ذهب عيار ٢٤', g21: 'ذهب عيار ٢١', g18: 'ذهب عيار ١٨',
  jewel24: 'عيار ٢٤', jewel21: 'عيار ٢١', jewel18: 'عيار ١٨',
  silver: 'الفضة',
  debts: 'ديون عليك حالّة (مستحقة الآن)',
};
const zkState = { v: {}, prefs: null };

function zkPrefs() {
  if (zkState.prefs) return zkState.prefs;
  let p = null;
  try { p = JSON.parse(localStorage.getItem(ZK_PREFS_KEY)); } catch (e) { p = null; }
  p = p && typeof p === 'object' ? p : {};
  zkState.prefs = {
    cur: typeof p.cur === 'string' && p.cur.length <= 12 ? p.cur : 'ج.م',
    code: p.code === 'other' || ZK_CURS.some(c => c[0] === p.code) ? p.code : !p.cur || p.cur === 'ج.م' ? 'EGP' : 'other',
    auto: typeof p.auto === 'boolean' ? p.auto : !p.goldPrice,   // من كتب سعراً من قبل يبقى سعره
    market: p.market && p.market.gold > 0 ? p.market : null,
    goldPrice: typeof p.goldPrice === 'string' ? p.goldPrice : '',
    goldK: [24, 21, 18].includes(p.goldK) ? p.goldK : 21,
    silverPrice: typeof p.silverPrice === 'string' ? p.silverPrice : '',
    basis: p.basis === 'silver' ? 'silver' : 'gold',
    jewel: p.jewel !== false,
  };
  return zkState.prefs;
}
function zkSavePrefs() { try { localStorage.setItem(ZK_PREFS_KEY, JSON.stringify(zkPrefs())); } catch (e) { /* لا شيء */ } }

// يقبل الأرقام العربية والفواصل
function zkNum(s) {
  if (s == null) return 0;
  const t = String(s).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
    .replace(/[٬,\s]/g, '').replace(/٫/g, '.');
  const n = parseFloat(t);
  return Number.isFinite(n) && n > 0 ? n : 0;
}
const ZK_MONEY = (() => { try { return new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 2 }); } catch (e) { return null; } })();
const zkMoney = n => `${ZK_MONEY ? ZK_MONEY.format(Math.round(n * 100) / 100) : n.toFixed(2)} ${esc(zkPrefs().cur)}`;
const zkGrams = n => `${ZK_MONEY ? ZK_MONEY.format(Math.round(n * 100) / 100) : n.toFixed(2)} جم`;

function zkCalc() {
  const p = zkPrefs(), v = k => zkNum(zkState.v[k]);
  const gold24 = zkNum(p.goldPrice) * 24 / p.goldK;   // سعر جرام الذهب الخالص
  const silverG = zkNum(p.silverPrice);
  const pureGold = v('g24') + v('g21') * 21 / 24 + v('g18') * 18 / 24;
  const pureJewel = p.jewel ? v('jewel24') + v('jewel21') * 21 / 24 + v('jewel18') * 18 / 24 : 0;
  const money = v('cash') + v('saved') + v('receivable') + v('trade') + v('stocks');
  const goldVal = (pureGold + pureJewel) * gold24, silverVal = v('silver') * silverG;
  const total = money + goldVal + silverVal, net = Math.max(0, total - v('debts'));
  const nisab = p.basis === 'gold' ? ZK_GOLD_NISAB * gold24 : ZK_SILVER_NISAB * silverG;
  return { gold24, silverG, pureGold: pureGold + pureJewel, money, goldVal, silverVal, total, debts: v('debts'), net, nisab, due: nisab > 0 && net >= nisab };
}

/* ---------- الواجهة ---------- */
function zkInput(k, unit) {
  return `<label class="zk-row"><span>${ZK_FIELDS[k]}</span>
    <span class="zk-in"><input id="zk-${k}" data-zk="${k}" inputmode="decimal" autocomplete="off" placeholder="٠" value="${esc(zkState.v[k] || '')}"><em>${unit === 'g' ? 'جم' : esc(zkPrefs().cur)}</em></span></label>`;
}
function zkResultHTML() {
  const r = zkCalc(), p = zkPrefs();
  const basisPrice = p.basis === 'gold' ? r.gold24 : r.silverG;
  if (!basisPrice) {
    return `<div class="zk-res empty"><b>أدخل سعر ${p.basis === 'gold' ? 'جرام الذهب' : 'جرام الفضة'} أولاً</b>
      <small>لحساب النصاب بعملتك. يمكنك معرفة السعر اليوم من محلات الصاغة أو مواقع الأسعار.</small></div>`;
  }
  const rows = [
    ['الأموال والتجارة', r.money], ['الذهب', r.goldVal], ['الفضة', r.silverVal],
  ].filter(x => x[1] > 0).map(x => `<span>${x[0]}</span><span>${zkMoney(x[1])}</span>`).join('');
  return `<div class="zk-res${r.due ? ' due' : ''}">
    <small>${r.due ? 'الزكاة الواجبة' : r.net > 0 ? 'لم يبلغ مالك النصاب' : 'أدخل أموالك لحساب الزكاة'}</small>
    <b class="zk-amount">${r.due ? zkMoney(r.net * ZK_RATE) : zkMoney(0)}</b>
    <div class="zk-break">
      ${rows}
      ${r.debts > 0 ? `<span>يُخصم: ديون حالّة</span><span>− ${zkMoney(r.debts)}</span>` : ''}
      <span class="zk-sum">صافي المال الزكوي</span><span class="zk-sum">${zkMoney(r.net)}</span>
      <span>النصاب (${p.basis === 'gold' ? `${AR_NUM(ZK_GOLD_NISAB)} جم ذهب` : `${AR_NUM(ZK_SILVER_NISAB)} جم فضة`})</span><span>${zkMoney(r.nisab)}</span>
      ${r.pureGold > 0 ? `<span>ذهبك بالخالص (عيار ٢٤)</span><span>${zkGrams(r.pureGold)}</span>` : ''}
    </div>
    ${r.due ? '<p class="zk-hint">تجب إذا حال على هذا المال عام هجري كامل وهو فوق النصاب.</p>' : ''}
  </div>`;
}

function renderZakat() {
  const p = zkPrefs();
  const kOpt = [24, 21, 18].map(k => `<option value="${k}"${p.goldK === k ? ' selected' : ''}>عيار ${AR_NUM(k)}</option>`).join('');
  return `<div class="topbar"><button class="circle-btn" data-tool-back aria-label="رجوع لأدوات الرحلة">›</button><span></span><span style="width:44px"></span></div>
  <h1 class="large-title">حاسبة الزكاة</h1>
  <p class="subtitle">زكاة المال والذهب والفضة وعروض التجارة · ربع العشر (٢٫٥٪)</p>

  <div id="zkResult" aria-live="polite">${zkResultHTML()}</div>

  <h2 class="dk-sec">الأسعار اليوم</h2>
  <div class="zk-box">
    ${zkCurHTML()}
    <div class="zk-row"><span>سعر جرام الذهب</span>
      <span class="zk-in"><input id="zkGold" aria-label="سعر جرام الذهب" data-zk-pref="goldPrice" inputmode="decimal" autocomplete="off" placeholder="٠" value="${esc(p.goldPrice)}">
      <select data-zk-pref="goldK" aria-label="عيار السعر">${kOpt}</select></span></div>
    <label class="zk-row"><span>سعر جرام الفضة</span><span class="zk-in"><input id="zkSilver" data-zk-pref="silverPrice" inputmode="decimal" autocomplete="off" placeholder="٠" value="${esc(p.silverPrice)}"><em>${esc(p.cur)}</em></span></label>
    <div class="zk-price" id="zkPrice" aria-live="polite">${zkPriceNote()}</div>
    <div class="zk-row col"><span>حساب النصاب على</span>
      <div class="seg zk-seg" role="group" aria-label="أساس النصاب">
        <button data-zk-basis="gold" aria-pressed="${p.basis === 'gold'}">الذهب · ${AR_NUM(ZK_GOLD_NISAB)} جم</button>
        <button data-zk-basis="silver" aria-pressed="${p.basis === 'silver'}">الفضة · ${AR_NUM(ZK_SILVER_NISAB)} جم</button>
      </div>
      <small class="zk-note">النصاب بالفضة أقل، فتجب به الزكاة على عدد أكبر من الناس وهو أنفع للفقراء، والنصاب بالذهب أقرب لقيمة المال اليوم عند كثير من العلماء.</small>
    </div>
  </div>

  <h2 class="dk-sec">موعد زكاتك (الحَوْل)</h2>
  ${zkHawlHTML()}

  <h2 class="dk-sec">الأموال</h2>
  <div class="zk-box">${['cash', 'saved', 'receivable', 'trade', 'stocks'].map(k => zkInput(k)).join('')}</div>

  <h2 class="dk-sec">الذهب والفضة المدّخرة (بالجرام)</h2>
  <div class="zk-box">${['g24', 'g21', 'g18', 'silver'].map(k => zkInput(k, 'g')).join('')}</div>

  <h2 class="dk-sec">حُليّ الزينة المستعملة (بالجرام)</h2>
  <div class="zk-box">
    <label class="zk-row zk-check"><span>احسب زكاة الحُليّ الملبوس<small>من العلماء من يوجبها وهو أحوط، ومنهم من لا يوجبها في الحُليّ المعدّ للاستعمال.</small></span>
      <input type="checkbox" data-zk-pref="jewel"${p.jewel ? ' checked' : ''}></label>
    <div id="zkJewel"${p.jewel ? '' : ' hidden'}>${['jewel24', 'jewel21', 'jewel18'].map(k => zkInput(k, 'g')).join('')}</div>
  </div>

  <h2 class="dk-sec">الخصومات</h2>
  <div class="zk-box">${zkInput('debts')}</div>

  <button class="link-btn zk-clear" data-zk-clear>مسح المبالغ</button>
  <div class="rq-note">تُخرج الزكاة عن المال الذي بلغ النصاب وحال عليه الحول الهجري. لا تدخل فيها الأشياء المعدّة للاستعمال الشخصي كالبيت والسيارة والأثاث.
    هذه الحاسبة تقريبية للزكاة النقدية فقط، وفي الحالات الخاصة (الشركات، الزروع، الأنعام، الديون المتعثرة) يُرجع إلى أهل العلم.</div>
  <p class="footnote">المبالغ لا تُحفظ ولا تُرسل إلى أي مكان. الأسعار والعملة تُحفظ على هذا الجهاز، وموعد الحول يُحفظ في حسابك للتذكير به.</p>`;
}

/* ---------- التفاعل (تحديث النتيجة في مكانها حتى لا يفقد الحقل التركيز) ---------- */
const zkOpen = () => view === 'tools' && toolState.open === 'zakat';
const zkRefresh = () => { const el = document.getElementById('zkResult'); if (el) el.innerHTML = zkResultHTML(); };
function zkOnInput(e) {
  if (!zkOpen()) return;
  const t = e.target;
  if (t.dataset.zk) { zkState.v[t.dataset.zk] = t.value; zkRefresh(); return; }
  const k = t.dataset.zkPref;
  if (!k) return;
  const p = zkPrefs();
  if (k === 'goldK') { p.goldK = Number(t.value); zkApplyMarket(); }
  else if (k === 'jewel') { p.jewel = t.checked; const j = document.getElementById('zkJewel'); if (j) j.hidden = !t.checked; }
  else if (k === 'cur') {
    p.cur = t.value.trim().slice(0, 12);
    document.querySelectorAll('.zk-in em').forEach(em => { if (em.textContent !== 'جم') em.textContent = p.cur; });
  } else { p[k] = t.value; zkManual(); }
  zkSavePrefs(); zkRefresh();
}
document.addEventListener('input', zkOnInput);
document.addEventListener('change', e => { if (e.target.matches('select[data-zk-pref], input[type=checkbox][data-zk-pref]')) zkOnInput(e); });
onToolClick('zakat', e => {
  const b = e.target.closest('[data-zk-basis]');
  if (b) {
    zkPrefs().basis = b.dataset.zkBasis; zkSavePrefs();
    document.querySelectorAll('[data-zk-basis]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    zkRefresh(); return;
  }
  if (e.target.closest('[data-zk-clear]')) {
    zkState.v = {};
    document.querySelectorAll('[data-zk]').forEach(i => { i.value = ''; });
    zkRefresh(); toast('مُسحت المبالغ');
  }
});

// تفعيل الأداة
Object.assign(TOOLS_BY_ID.zakat, {
  ready: true,
  render: renderZakat,
  onRender: open => { if (!open) { zkMarket.error = false; return; } if (!zkMarket.error) zkFetchPrice(); },
});
