'use strict';
/*
 * رفيق — أقرب مسجد
 * - المساجد من جدولنا أولاً (مربعات من OpenStreetMap على الخادم — supabase/mosques.sql): نرسل أرقام المربعات فقط، لا الموقع.
 *   مربع ناقص أو قديم نطلب من الخادم ملأه في الخلفية، ومربع ناقص يعني بحثاً مباشراً الآن في OpenStreetMap (infra/overpass.js).
 * - آخر نتائج لكل موقع تُحفظ على الجهاز ٣٠ يوماً (MOSQUE_KEY) فتظهر فوراً عند الفتح التالي — والمساجد نادراً ما تتغير.
 * - توسيع النطاق تدريجياً إن قلّت النتائج.
 * - الضغط على مسجد (على الخريطة أو القائمة) يحدده، مع أزرار الاتجاهات في خرائط جوجل.
 * يعتمد على: core/mosques.js و infra/overpass.js و auth.js (SUPABASE_URL, SUPABASE_KEY) و qibla.js (loadLeaflet) و tools.js (TOOLS_BY_ID, toolState) و app.js (userLocation, render, esc, GEO_OK, view, locateMe).
 */
const MOSQUE_RADII = [1500, 4000, 10000];   // متر
const MOSQUE_MAX = 30;
const MOSQUE_TABLE_MS = 3000;               // جدولنا سريع أو نتركه: لا يؤخّر البحث المباشر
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
const fmtDist = m => (m < 1000 ? `${Math.round(m / 10) * 10} م` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} كم`);
function walkText(m) {
  const min = Math.max(1, Math.round(m / 80));   // ~4.8 كم/ساعة
  if (min > 90) return '';
  return `${min} ${min === 1 ? 'دقيقة' : min === 2 ? 'دقيقتان' : min <= 10 ? 'دقائق' : 'دقيقة'} مشياً`;
}
const gmapsDir = (m, mode) => `https://www.google.com/maps/dir/?api=1&destination=${m.lat},${m.lng}&travelmode=${mode}`;

/* ---------- الاستعلام ---------- */
const DIRS8 = ['شمالاً', 'شمال شرقي', 'شرقاً', 'جنوب شرقي', 'جنوباً', 'جنوب غربي', 'غرباً', 'شمال غربي'];
function dirWord(lat1, lng1, lat2, lng2) {
  const r = d => d * Math.PI / 180;
  const y = Math.sin(r(lng2 - lng1)) * Math.cos(r(lat2));
  const x = Math.cos(r(lat1)) * Math.sin(r(lat2)) - Math.sin(r(lat1)) * Math.cos(r(lat2)) * Math.cos(r(lng2 - lng1));
  const b = (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
  return DIRS8[Math.round(b / 45) % 8];
}
// مصادر الأسماء التي ليست في OpenStreetMap (public.mosque_names)
const NAME_SRC = { wikidata: 'Wikidata', overture: 'Overture Maps' };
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

// صفوف { id, lat, lng, name, street } ← الأقرب فالأقرب، بالمسافة والاتجاه من الموقع
function rankMosques(rows, lat, lng, r) {
  return rows.map(m => ({ ...m, dir: dirWord(lat, lng, m.lat, m.lng), d: Mosques.distM(lat, lng, m.lat, m.lng) }))
    .filter(m => !r || m.d <= r).sort((a, b) => a.d - b.d).slice(0, MOSQUE_MAX);
}
const parseMosques = (data, lat, lng) => rankMosques(Mosques.parse(data), lat, lng);

// بالمفتاح العام وحده بلا جلسة المستخدم: لا يرتبط البحث بحساب
function mosqueServer(path, body, ms) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), ms);
  return fetch(SUPABASE_URL + path, {
    method: 'POST', signal: ctl.signal,
    headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  }).then(r => { if (!r.ok) throw new Error('http ' + r.status); return r.json(); }).finally(() => clearTimeout(timer));
}
// من جدولنا، أو null إن كان مربع قريب لم يُملأ بعد (أو الجدول غير متاح)
async function mosquesFromTable(lat, lng) {
  if (window.RAFIQ_DEMO) return null;
  let list = [], radius = 0;
  for (const r of MOSQUE_RADII) {
    const cells = Mosques.cellsNear(lat, lng, r);
    const got = await mosqueServer('/rest/v1/rpc/mosques_in_cells', { p_cells: cells }, MOSQUE_TABLE_MS);
    const have = new Map(got.cells.map(c => [c.cell, c.stale]));
    const fill = cells.filter(c => have.get(c) !== false);   // ناقص أو قديم
    if (fill.length) mosqueServer('/functions/v1/mosque-cells', { cells: fill }, 10000).catch(() => { /* في الخلفية */ });
    if (cells.some(c => !have.has(c))) return null;
    list = rankMosques(got.mosques.map(([id, la, ln, name, street, src]) => ({ id, lat: la, lng: ln, name, street, ...(src ? { src } : {}) })), lat, lng, r);
    radius = r;
    if (list.length >= 5) break;
  }
  return { list, radius };
}
async function findMosques(lat, lng) {
  const saved = await mosquesFromTable(lat, lng).catch(() => null);
  if (saved) return saved;
  let list = [], radius = 0;
  for (const r of MOSQUE_RADII) {
    let found;
    try { found = parseMosques(await Overpass.run(Mosques.nearQuery(lat, lng, r)), lat, lng); }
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
      mMap.map = L.map(mMap.node, { zoomControl: false, scrollWheelZoom: false, attributionControl: true });
      L.control.zoom({ zoomInTitle: 'تكبير الخريطة', zoomOutTitle: 'تصغير الخريطة' }).addTo(mMap.map);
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
        ${!m.name ? `<small class="m-noname">${nearPending.has(m.id) ? 'جارٍ البحث عن أقرب شارع…' : 'لا يوجد اسم لهذا المسجد على OpenStreetMap.'}</small>` : m.src ? `<small class="m-noname">الاسم من ${NAME_SRC[m.src] || 'مصدر آخر'}، وقد لا يكون دقيقاً.</small>` : ''}</span></div>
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
  <p class="q-map-src">بيانات المساجد والخريطة من OpenStreetMap (رخصة ODbL)، وبعض الأسماء من Wikidata و© Overture Maps Foundation. وقد لا تكون كل المساجد مسجّلة أو لها اسم — ويمكن لأي أحد إضافة اسم المسجد على <a href="https://www.openstreetmap.org" target="_blank" rel="noopener">openstreetmap.org</a> لينتفع غيره. للبحث تُرسَل إحداثيات موقعك إلى خدمة Overpass التابعة لـOpenStreetMap (وإن تعطلت فإلى خدمة Nominatim التابعة لها أيضاً)، وعند اختيار مسجد بلا اسم نسأل Nominatim عن أقرب شارع إليه، ولا يُحفظ شيء على جهازك.</p>`;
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
