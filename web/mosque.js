'use strict';
/*
 * رفيق — أقرب مسجد
 * - المساجد من OpenStreetMap عبر Overpass. آخر نتائج لكل موقع تُحفظ على الجهاز ٣٠ يوماً (MOSQUE_KEY)،
 *   فتظهر فوراً عند الفتح التالي — والمساجد نادراً ما تتغير.
 * - الخوادم العامة كثيراً ما تكون مزدحمة: إن لم يرد الخادم خلال HEDGE_MS نسأل التالي معه،
 *   ونأخذ أول رد صحيح ونلغي الباقي. وتوسيع النطاق تدريجياً إن قلّت النتائج.
 * - الضغط على مسجد (على الخريطة أو القائمة) يحدده، مع أزرار الاتجاهات في خرائط جوجل.
 * يعتمد على: qibla.js (loadLeaflet) و tools.js (TOOLS_BY_ID, toolState) و app.js (userLocation, render, esc, GEO_OK, view, locateMe).
 */
// خوادم Overpass العامة المدرجة في ويكي OpenStreetMap (الأساسي ثم البدائل)
const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];
const MOSQUE_RADII = [1500, 4000, 10000];   // متر
const MOSQUE_MAX = 30;
// لا مهلة لكل خادم: التالي يُسأل بعد HEDGE_MS على أي حال، فلا نقطع خادماً بطيئاً يعمل (بعضها يرد بعد ١٥ ثانية وقت الزحام).
// للخوادم كلها معاً OVERPASS_BUDGET_MS، ثم ننتقل إلى البديل (Nominatim) — فلا يطول الانتظار مهما تعطلت.
const HEDGE_MS = 4000, OVERPASS_BUDGET_MS = 20000;
const MOSQUE_KEY = 'rafiq.mosques', MOSQUE_TTL = 30 * 86400000, MOSQUE_KEEP = 5;
function mosqueDisk() { try { return JSON.parse(localStorage.getItem(MOSQUE_KEY)) || {}; } catch (e) { return {}; } }
function mosqueDiskGet(key) { const h = mosqueDisk()[key]; return h && Date.now() - h.at < MOSQUE_TTL ? h : null; }
function mosqueDiskPut(key, res) {
  const all = mosqueDisk();
  all[key] = { at: Date.now(), list: res.list, radius: res.radius };
  for (const old of Object.keys(all).sort((a, b) => all[b].at - all[a].at).slice(MOSQUE_KEEP)) delete all[old];
  try { localStorage.setItem(MOSQUE_KEY, JSON.stringify(all)); } catch (e) { /* المساحة ممتلئة */ }
}

const mosqueState = { status: 'idle', list: [], radius: 0, key: '', selected: null, reqId: 0 };
const mosqueMem = {};   // في الذاكرة فقط: مفتاح الموقع ← { list, radius }

const mosqueKey = loc => `${loc.lat.toFixed(4)},${loc.lng.toFixed(4)}`;
function distM(lat1, lng1, lat2, lng2) {
  const r = d => d * Math.PI / 180, R = 6371000;
  const a = Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lng2 - lng1) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
const fmtDist = m => (m < 1000 ? `${Math.round(m / 10) * 10} م` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} كم`);
function walkText(m) {
  const min = Math.max(1, Math.round(m / 80));   // ~4.8 كم/ساعة
  if (min > 90) return '';
  return `${min} ${min === 1 ? 'دقيقة' : min === 2 ? 'دقيقتان' : min <= 10 ? 'دقائق' : 'دقيقة'} مشياً`;
}
const gmapsDir = (m, mode) => `https://www.google.com/maps/dir/?api=1&destination=${m.lat},${m.lng}&travelmode=${mode}`;

/* ---------- الاستعلام ---------- */
function mosqueQuery(lat, lng, r) {
  const a = `(around:${r},${lat},${lng})`;
  return `[out:json][timeout:25];(nwr["amenity"="place_of_worship"]["religion"="muslim"]${a};nwr["building"="mosque"]${a};);out center tags 120;`;
}
// جولتان على الخوادم: الخادم المشغول يرد سريعاً بـ502/504 فنجرّب التالي فوراً، والبطيء نسأل التالي معه بعد HEDGE_MS.
// خادم يرفض لكثرة الطلبات (429) أو لم يرد حتى نفدت المهلة لا نعيد إليه في هذا الطلب، وخادم يحظرنا (403 أو خطأ في JSON) نتركه طوال فتح التطبيق (احتراماً لسياسة الاستخدام).
// بعض الخوادم ترد 200 ومعها خطأ (حظر في JSON، أو صفحة HTML لقاعدة بيانات معطلة):
// لا نعدّ الرد ناجحاً إلا إن كان JSON فيه قائمة elements وبلا خطأ.
const overpassSkip = new Set();   // في الذاكرة فقط: خوادم حظرتنا أثناء فتح التطبيق
let overpassFirst = 0;            // آخر خادم نجح نبدأ به في الطلب التالي
async function askOverpass(ep, q, signal, refused) {
  const res = await fetch(ep, {
    method: 'POST', signal,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
    body: 'data=' + encodeURIComponent(q),
  });
  if (res.status === 429) { refused.add(ep); throw new Error('http 429'); }
  if (res.status === 403) { overpassSkip.add(ep); throw new Error('http 403'); }
  if (!res.ok) throw new Error('http ' + res.status);
  let data;
  try { data = await res.json(); } catch (e) { throw new Error('not json'); }
  if (data && data.error) { overpassSkip.add(ep); throw new Error('refused: ' + data.error); }
  if (!data || !Array.isArray(data.elements)) throw new Error('no elements');
  if (/runtime error/i.test(data.remark || '') && !data.elements.length) throw new Error('remark: ' + data.remark);
  return data;
}
// يسأل الخوادم بالترتيب: التالي عند فشل السابق أو بعد HEDGE_MS من انتظاره؛ أول رد صحيح يفوز ويُلغى الباقي
function hedgedOverpass(eps, q, refused, deadline) {
  return new Promise((resolve, reject) => {
    const ctls = [];
    let next = 0, left = eps.length, done = false, hedge = 0, lastErr = null;
    const finish = () => { done = true; clearTimeout(hedge); ctls.forEach(c => c.abort()); };
    const launch = () => {
      if (done || next >= eps.length) return;
      const ep = eps[next++], ctl = new AbortController();
      ctls.push(ctl);
      const timer = setTimeout(() => { refused.add(ep); ctl.abort(); }, Math.max(500, deadline - Date.now()));
      clearTimeout(hedge); hedge = setTimeout(launch, HEDGE_MS);
      askOverpass(ep, q, ctl.signal, refused).then(data => {
        if (done) return;
        overpassFirst = OVERPASS_ENDPOINTS.indexOf(ep);
        finish(); resolve(data);
      }).catch(e => {
        if (done) return;
        lastErr = e;
        if (--left === 0) { finish(); reject(lastErr); } else launch();
      }).finally(() => clearTimeout(timer));
    };
    launch();
  });
}
async function fetchOverpass(q) {
  let lastErr = null;
  const n = OVERPASS_ENDPOINTS.length, refused = new Set(), deadline = Date.now() + OVERPASS_BUDGET_MS;
  if (OVERPASS_ENDPOINTS.every(ep => overpassSkip.has(ep))) overpassSkip.clear();   // لا نترك زر «حاول مرة أخرى» بلا أثر
  for (let pass = 0; pass < 2; pass++) {
    if (pass && Date.now() + 8000 > deadline) break;   // لا وقت لجولة ثانية
    if (pass) await new Promise(r => setTimeout(r, 2500));
    const eps = Array.from({ length: n }, (_, k) => OVERPASS_ENDPOINTS[(overpassFirst + k) % n])
      .filter(ep => !overpassSkip.has(ep) && !refused.has(ep));
    if (!eps.length) continue;
    try { return await hedgedOverpass(eps, q, refused, deadline); } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error('overpass');
}
// الاسم: نجرب كل حقول الاسم في OpenStreetMap، ونتجاهل «الأسماء» التي هي أرقام فقط (أخطاء إدخال)
const NAME_KEYS = ['name:ar', 'name', 'official_name:ar', 'official_name', 'alt_name:ar', 'alt_name', 'old_name:ar', 'old_name', 'name:en'];
function mosqueName(t) {
  for (const k of NAME_KEYS) {
    const v = (t[k] || '').trim();
    if (v.length >= 2 && !/^[\d\s\-.#/٠-٩]+$/.test(v)) return v;
  }
  return '';
}
const DIRS8 = ['شمالاً', 'شمال شرقي', 'شرقاً', 'جنوب شرقي', 'جنوباً', 'جنوب غربي', 'غرباً', 'شمال غربي'];
function dirWord(lat1, lng1, lat2, lng2) {
  const r = d => d * Math.PI / 180;
  const y = Math.sin(r(lng2 - lng1)) * Math.cos(r(lat2));
  const x = Math.cos(r(lat1)) * Math.sin(r(lat2)) - Math.sin(r(lat1)) * Math.cos(r(lat2)) * Math.cos(r(lng2 - lng1));
  const b = (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
  return DIRS8[Math.round(b / 45) % 8];
}
// العنوان المعروض: الاسم، أو الشارع، أو وصف عام
const mosqueTitle = m => m.name || (m.street ? `مسجد · ${m.street}` : m.near ? `مسجد · ${m.near}` : 'مسجد بلا اسم مسجّل');
const mosqueMeta = m => [fmtDist(m.d), walkText(m.d), m.dir].filter(Boolean).join(' · ');

// للمسجد بلا اسم ولا شارع: نسأل Nominatim (OpenStreetMap) عن أقرب شارع عند اختياره فقط — في الذاكرة، لا يُحفظ
const nearPending = new Set();
async function lookupNear(m) {
  if (m.name || m.street || m.near !== undefined || nearPending.has(m.id)) return;
  nearPending.add(m.id);
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=17&accept-language=ar&lat=${m.lat.toFixed(6)}&lon=${m.lng.toFixed(6)}`);
    const j = res.ok ? await res.json() : null;
    const a = (j && j.address) || {};
    const road = a.road || a.pedestrian || a.footway || '', area = a.neighbourhood || a.quarter || a.suburb || '';
    m.near = road ? [road, area].filter(Boolean).join('، ') : area ? `منطقة ${area}` : '';
  } catch (e) { m.near = ''; }
  finally { nearPending.delete(m.id); }
  if (view === 'tools' && toolState.open === 'mosque' && m.near) {
    const row = document.querySelector(`.m-row[data-mosque="${CSS.escape(m.id)}"] .m-row-text b`);
    if (row) row.textContent = mosqueTitle(m);
    if (mosqueState.selected === m.id) { const card = document.getElementById('mSel'); if (card) card.outerHTML = selectedMosqueHTML(); }
  }
}

function parseMosques(data, lat, lng) {
  const seen = new Set(), out = [];
  for (const e of (data && data.elements) || []) {
    const id = `${e.type}/${e.id}`;
    const la = typeof e.lat === 'number' ? e.lat : e.center && e.center.lat;
    const ln = typeof e.lon === 'number' ? e.lon : e.center && e.center.lon;
    if (seen.has(id) || typeof la !== 'number' || typeof ln !== 'number') continue;
    seen.add(id);
    const t = e.tags || {};
    const street = (t['addr:street'] || '').trim();
    out.push({ id, lat: la, lng: ln, name: mosqueName(t), street, dir: dirWord(lat, lng, la, ln), d: distM(lat, lng, la, ln) });
  }
  return out.sort((a, b) => a.d - b.d).slice(0, MOSQUE_MAX);
}
async function findMosques(lat, lng) {
  let list = [], radius = 0;
  for (const r of MOSQUE_RADII) {
    let found;
    try { found = parseMosques(await fetchOverpass(mosqueQuery(lat, lng, r)), lat, lng); }
    catch (e) {
      if (list.length) break;                      // فشل التوسيع: نعرض ما وجدناه في النطاق الأصغر
      return findMosquesNominatim(lat, lng, e);    // كل خوادم Overpass معطلة: البديل الأخير
    }
    radius = r; list = found;
    if (list.length >= 5) break;
  }
  return { list, radius };
}

// بديل أخير حين تتعطل كل خوادم Overpass: بحث Nominatim (من OpenStreetMap أيضاً).
// نتائجه أقل (حتى 40 مرتبة بالأهمية لا بالقرب)، فنعلّمها «جزئية» ولا نحفظها في الذاكرة حتى نجرب Overpass في المرة التالية.
// طلبان على الأكثر بينهما ثانية (سياسة استخدام Nominatim)، ونُبقي المساجد فقط (لا الشوارع ولا دور العبادة الأخرى).
async function nominatimMosques(lat, lng, r) {
  const dLat = r / 111320, dLng = r / (111320 * Math.cos(lat * Math.PI / 180));
  const vb = [lng - dLng, lat + dLat, lng + dLng, lat - dLat].map(v => v.toFixed(5)).join(',');
  const res = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&q=mosque&limit=40&bounded=1&extratags=1&accept-language=ar&viewbox=${vb}`);
  if (!res.ok) throw new Error('nominatim ' + res.status);
  const arr = await res.json();
  if (!Array.isArray(arr)) throw new Error('nominatim');
  return arr.filter(e => (e.category === 'amenity' && e.type === 'place_of_worship' && (e.extratags || {}).religion === 'muslim')
      || (e.category === 'building' && e.type === 'mosque'))
    .map(e => ({ type: e.osm_type, id: e.osm_id, lat: +e.lat, lon: +e.lon, tags: { ...(e.extratags || {}), name: e.name || '' } }));
}
async function findMosquesNominatim(lat, lng, overpassErr) {
  const els = [];
  let radius = 0, list = [];
  for (const r of MOSQUE_RADII.slice(0, 2)) {
    if (radius) await new Promise(res => setTimeout(res, 1100));
    try { els.push(...await nominatimMosques(lat, lng, r)); } catch (e) { break; }
    radius = r;
    list = parseMosques({ elements: els }, lat, lng).filter(m => m.d <= r);
    if (list.length >= 5) break;
  }
  if (!list.length) throw overpassErr;   // لا نقول «لا مساجد» من مصدر جزئي: نعرض الخطأ وزر إعادة المحاولة
  return { list, radius, partial: true };
}

function ensureMosques(force) {
  const loc = userLocation(), key = mosqueKey(loc);
  if (!force && mosqueState.key === key && mosqueState.status !== 'idle') return;
  if (!force && !mosqueMem[key]) { const h = mosqueDiskGet(key); if (h) mosqueMem[key] = { list: h.list, radius: h.radius }; }
  if (!force && mosqueMem[key]) {
    Object.assign(mosqueState, { status: mosqueMem[key].list.length ? 'ready' : 'empty', key, ...mosqueMem[key], selected: null, partial: false });
    return;
  }
  const req = ++mosqueState.reqId;
  Object.assign(mosqueState, { status: 'loading', key, list: [], selected: null, partial: false });
  findMosques(loc.lat, loc.lng).then(res => {
    if (req !== mosqueState.reqId) return;
    if (!res.partial) { mosqueMem[key] = res; mosqueDiskPut(key, res); }
    Object.assign(mosqueState, { status: res.list.length ? 'ready' : 'empty', partial: false, ...res });
  }).catch(() => {
    if (req !== mosqueState.reqId) return;
    mosqueState.status = 'error';
  }).finally(() => {
    if (req === mosqueState.reqId && view === 'tools' && toolState.open === 'mosque') render();
  });
}

/* ---------- الخريطة (نسخة واحدة تُعاد إلى مكانها بعد كل render) ---------- */
const mMap = { node: null, map: null, layer: null, markers: {}, drawn: '' };

function mosquePinIcon(L, n, sel) {
  return L.divIcon({ className: 'm-pin-mk', iconSize: [30, 38], iconAnchor: [15, 36],
    html: `<span class="m-pin${sel ? ' sel' : ''}"><b>${n}</b></span>` });
}

function mountMosqueMap() {
  if (!document.getElementById('mMapBox')) return;
  loadLeaflet().then(L => {
    const host = document.getElementById('mMapBox');
    if (!host) return;
    if (!mMap.node) {
      mMap.node = document.createElement('div');
      mMap.node.className = 'm-map';
      mMap.node.setAttribute('dir', 'ltr');
    }
    host.innerHTML = '';
    host.appendChild(mMap.node);
    host.classList.add('ready');
    if (!mMap.map) {
      mMap.map = L.map(mMap.node, { zoomControl: true, scrollWheelZoom: false, attributionControl: true });
      mMap.map.attributionControl.setPrefix(false);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
      }).addTo(mMap.map);
      mMap.layer = L.layerGroup().addTo(mMap.map);
    }
    drawMosqueMap(L);
    mMap.map.invalidateSize();
  }).catch(() => {
    const host = document.getElementById('mMapBox');
    if (host) { host.classList.add('failed'); host.innerHTML = '<p class="q-map-msg">تعذّر تحميل الخريطة الآن — القائمة بالأسفل تعمل كالمعتاد.</p>'; }
  });
}

function drawMosqueMap(L) {
  const loc = userLocation();
  const sig = `${mosqueState.key}|${mosqueState.status}|${mosqueState.list.length}`;
  if (mMap.drawn !== sig) {
    mMap.drawn = sig;
    mMap.layer.clearLayers();
    mMap.markers = {};
    L.marker([loc.lat, loc.lng], { interactive: false, keyboard: false, zIndexOffset: 500,
      icon: L.divIcon({ className: 'q-me-mk', iconSize: [22, 22], iconAnchor: [11, 11], html: '<span class="q-me-dot"></span>' }) }).addTo(mMap.layer);
    mosqueState.list.forEach((m, i) => {
      const mk = L.marker([m.lat, m.lng], { title: mosqueTitle(m), icon: mosquePinIcon(L, i + 1, m.id === mosqueState.selected), riseOnHover: true });
      mk.on('click', () => selectMosque(m.id, 'map'));
      mk.addTo(mMap.layer);
      mMap.markers[m.id] = mk;
    });
    const pts = [[loc.lat, loc.lng], ...mosqueState.list.slice(0, 8).map(m => [m.lat, m.lng])];
    if (pts.length > 1) mMap.map.fitBounds(L.latLngBounds(pts), { padding: [36, 36], maxZoom: 16 });
    else mMap.map.setView([loc.lat, loc.lng], 15);
  } else {
    refreshPins(L);
  }
}
function refreshPins(L) {
  mosqueState.list.forEach((m, i) => {
    const mk = mMap.markers[m.id];
    if (mk) { mk.setIcon(mosquePinIcon(L, i + 1, m.id === mosqueState.selected)); mk.setZIndexOffset(m.id === mosqueState.selected ? 1000 : 0); }
  });
}

/* ---------- التحديد (بلا render: نحدّث العناصر في مكانها) ---------- */
function selectMosque(id, from) {
  mosqueState.selected = id;
  const i = mosqueState.list.findIndex(m => m.id === id);
  const m = mosqueState.list[i];
  if (!m) return;
  const card = document.getElementById('mSel');
  if (card) card.outerHTML = selectedMosqueHTML();
  lookupNear(m);
  document.querySelectorAll('.m-row').forEach(r => r.classList.toggle('sel', r.dataset.mosque === id));
  if (window.L && mMap.map) {
    refreshPins(window.L);
    if (from === 'list') mMap.map.setView([m.lat, m.lng], Math.max(mMap.map.getZoom(), 16), { animate: true });
  }
  if (from === 'list') { const box = document.getElementById('mMapBox'); if (box) box.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
  else { const row = document.querySelector(`.m-row[data-mosque="${CSS.escape(id)}"]`); if (row) row.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
}

function selectedMosqueHTML() {
  const i = mosqueState.list.findIndex(m => m.id === mosqueState.selected), m = mosqueState.list[i];
  if (!m) return '<div id="mSel" class="m-sel empty"><span>اضغط على أي مسجد على الخريطة أو في القائمة لعرض الاتجاهات.</span></div>';
  return `<div id="mSel" class="m-sel">
    <div class="m-sel-head"><span class="m-num">${i + 1}</span>
      <span class="m-sel-text"><b>${esc(mosqueTitle(m))}</b><small>${mosqueMeta(m)}</small>
        ${!m.name ? `<small class="m-noname">${nearPending.has(m.id) ? 'جارٍ البحث عن أقرب شارع…' : 'لا يوجد اسم لهذا المسجد على OpenStreetMap.'}</small>` : ''}</span></div>
    <div class="m-dirs">
      <a class="primary m-go" href="${gmapsDir(m, 'walking')}" target="_blank" rel="noopener">الاتجاهات مشياً</a>
      <a class="btn-ghost m-go alt" href="${gmapsDir(m, 'driving')}" target="_blank" rel="noopener">بالسيارة</a>
    </div>
    <small class="m-gm">تُفتح في خرائط جوجل</small>
  </div>`;
}

/* ---------- الشاشة ---------- */
function renderMosque() {
  const loc = userLocation(), st = mosqueState.status;
  let listHTML = '';
  if (st === 'loading' || st === 'idle') listHTML = '<p class="m-msg">جارٍ البحث عن المساجد القريبة…</p>';
  else if (st === 'error') listHTML = `<div class="m-msg"><p>تعذّر الوصول لخدمة المساجد الآن (قد تكون مشغولة).</p>
      <button class="primary m-retry" data-mosque-retry>حاول مرة أخرى</button></div>`;
  else if (st === 'empty') listHTML = `<div class="m-msg"><p>لم نجد مساجد مسجّلة على OpenStreetMap في نطاق ${MOSQUE_RADII[MOSQUE_RADII.length - 1] / 1000} كم من موقعك.</p>
      <a class="primary m-retry" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('مسجد')}" target="_blank" rel="noopener">ابحث في خرائط جوجل</a></div>`;
  else {
    listHTML = `<div class="m-list">${mosqueState.list.map((m, i) => `
      <button class="m-row${m.id === mosqueState.selected ? ' sel' : ''}" data-mosque="${esc(m.id)}">
        <span class="m-num">${i + 1}</span>
        <span class="m-row-text${m.name ? '' : ' noname'}"><b>${esc(mosqueTitle(m))}</b><small>${mosqueMeta(m)}</small></span>
        <span class="tl-chev" aria-hidden="true">‹</span>
      </button>`).join('')}</div>`;
  }
  const count = st === 'ready' ? `${mosqueState.list.length} ${mosqueState.list.length > 10 ? 'مسجداً' : mosqueState.list.length > 2 ? 'مساجد' : mosqueState.list.length === 2 ? 'مسجدان' : 'مسجد'} في نطاق ${fmtDist(mosqueState.radius)}` : '';
  return `
  <div class="topbar"><button class="circle-btn" data-tool-back aria-label="رجوع لأدوات الرحلة">›</button><span></span><span style="width:44px"></span></div>
  <h1 class="large-title">أقرب مسجد</h1>
  <p class="subtitle">${count || 'المساجد القريبة من موقعك'}</p>

  <div class="m-map-box" id="mMapBox"><p class="q-map-msg">جارٍ تحميل الخريطة…</p></div>
  ${st === 'ready' ? selectedMosqueHTML() : ''}

  <div class="panel m-loc">
    <div class="field-row"><span>موقعك<small>${esc(loc.label)}</small></span>
      ${GEO_OK ? '<button class="link-btn" data-act="locate-me">تحديث موقعي</button>' : ''}</div>
  </div>

  ${st === 'ready' ? '<h2 class="dk-sec">الأقرب إليك</h2>' : ''}
  ${st === 'ready' && mosqueState.partial ? `<div class="m-msg m-partial"><p>خدمة المساجد الرئيسية مشغولة الآن، فهذه نتائج من بحث بديل وقد تنقصها مساجد قريبة.</p>
      <button class="btn-ghost m-retry" data-mosque-retry>حاول مرة أخرى</button></div>` : ''}
  ${listHTML}
  <p class="q-map-src">بيانات المساجد والخريطة من OpenStreetMap (رخصة ODbL)، وقد لا تكون كل المساجد مسجّلة أو لها اسم — ويمكن لأي أحد إضافة اسم المسجد على <a href="https://www.openstreetmap.org" target="_blank" rel="noopener">openstreetmap.org</a> لينتفع غيره. للبحث تُرسَل إحداثيات موقعك إلى خدمة Overpass التابعة لـOpenStreetMap (وإن تعطلت فإلى خدمة Nominatim التابعة لها أيضاً)، وعند اختيار مسجد بلا اسم نسأل Nominatim عن أقرب شارع إليه، ولا يُحفظ شيء على جهازك.</p>`;
}

onToolClick('mosque', e => {
  const row = e.target.closest('[data-mosque]');
  if (row) { selectMosque(row.dataset.mosque, 'list'); return; }
  if (e.target.closest('[data-mosque-retry]')) { ensureMosques(true); render(); }
});

// تفعيل الأداة
Object.assign(TOOLS_BY_ID.mosque, {
  ready: true,
  render: renderMosque,
  onRender: open => {
    if (!open) return;
    ensureMosques(false);
    mountMosqueMap();
  },
});
