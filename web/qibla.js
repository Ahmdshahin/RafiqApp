'use strict';
/*
 * رفيق — أداة القبلة
 * - الاتجاه يُحسب من موقع المستخدم بدقة (qiblaBearing في tools.js: درجات من الشمال الجغرافي).
 * - على الموبايل: بوصلة حيّة من حساس الاتجاه، القرص يدور مع الموبايل وعلامة الكعبة تشير للقبلة.
 *   · آيفون: webkitCompassHeading بعد إذن DeviceOrientationEvent.requestPermission() من ضغطة.
 *   · أندرويد: deviceorientationabsolute فقط (الاتجاه = 360 − alpha). الحدث العادي غير المطلق ليس بوصلة.
 * - البوصلة الحية تقريبية: الحساس يقيس الشمال المغناطيسي، والفرق عن الجغرافي بضع درجات حسب المكان.
 * - بلا حساس (كمبيوتر) أو برفض الإذن: قرص ثابت والشمال لأعلى، مع الزاوية واسم الاتجاه.
 * يعتمد على: tools.js (TOOLS_BY_ID, qiblaBearing, COMPASS_NAMES, toolState) و app.js (userLocation, render, esc, GEO_OK, view).
 */
const KAABA = { lat: 21.4225, lng: 39.8262 };
const ALIGN_TOL = 5;   // درجات: «أنت في اتجاه القبلة»

function distanceToKaabaKm(lat, lng) {
  const rad = d => d * Math.PI / 180, R = 6371;
  const dLat = rad(KAABA.lat - lat), dLng = rad(KAABA.lng - lng);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat)) * Math.cos(rad(KAABA.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/* ---------- دوال خالصة ---------- */
function screenAngle() {
  if (screen.orientation && typeof screen.orientation.angle === 'number') return screen.orientation.angle;
  return typeof window.orientation === 'number' ? window.orientation : 0;
}
// اتجاه أعلى الشاشة من الشمال (درجات)، أو null إن لم يكن الحدث بوصلة حقيقية
function headingFromEvent(e, scr) {
  let h = null;
  if (typeof e.webkitCompassHeading === 'number' && !isNaN(e.webkitCompassHeading)) h = e.webkitCompassHeading;
  else if (e.absolute === true && typeof e.alpha === 'number') h = 360 - e.alpha;
  if (h === null) return null;
  return ((h + (scr || 0)) % 360 + 360) % 360;
}
// أقصر فرق بين زاويتين (−180..180): موجب = الهدف باتجاه عقارب الساعة (يميناً)
const angleDiff = (a, b) => ((a - b + 540) % 360) - 180;

/* ---------- الحساس ---------- */
// mode: waiting | live | static | need-permission | denied
const compass = { mode: 'waiting', listening: false, heading: null, smooth: null, aligned: false, raf: 0, timer: 0, permAsked: false };
const compassNeedsPermission = () => typeof window.DeviceOrientationEvent !== 'undefined'
  && typeof DeviceOrientationEvent.requestPermission === 'function';

function onOrient(e) {
  const h = headingFromEvent(e, screenAngle());
  if (h === null) return;
  compass.heading = h;
  if (compass.mode !== 'live') {
    compass.mode = 'live';
    clearTimeout(compass.timer);
    render();            // تحويل الشاشة من «جارٍ التشغيل» إلى البوصلة الحية
    return;
  }
  schedulePaint();
}

function startCompass() {
  if (compass.listening) { paintCompass(); return; }
  if (typeof window.DeviceOrientationEvent === 'undefined') { compass.mode = 'static'; return; }
  compass.listening = true;
  window.addEventListener('deviceorientationabsolute', onOrient);
  window.addEventListener('deviceorientation', onOrient);
  if (compass.mode === 'waiting') {
    clearTimeout(compass.timer);
    // لا قراءات خلال ثانية ونصف: آيفون يحتاج إذناً، وغيره لا يملك بوصلة
    compass.timer = setTimeout(() => {
      if (compass.mode !== 'waiting') return;
      // يحتاج إذناً ولم نطلبه بعد ← زر التفعيل؛ وإلا (أو بعد الإذن بلا قراءات) فالجهاز بلا بوصلة
      compass.mode = compassNeedsPermission() && !compass.permAsked ? 'need-permission' : 'static';
      render();
    }, 1500);
  }
  paintCompass();
}

function stopCompass() {
  if (!compass.listening) return;
  window.removeEventListener('deviceorientationabsolute', onOrient);
  window.removeEventListener('deviceorientation', onOrient);
  cancelAnimationFrame(compass.raf);
  clearTimeout(compass.timer);
  compass.raf = 0;
  compass.listening = false;
  compass.aligned = false;
  if (compass.mode === 'live' || compass.mode === 'static') compass.mode = 'waiting';
}

function schedulePaint() {
  if (!compass.raf) compass.raf = requestAnimationFrame(paintCompass);
}

// يرسم بلا render(): نجد العناصر بالمعرّف كل مرة لأن الشاشة قد تُعاد رسمها
function paintCompass() {
  compass.raf = 0;
  const dial = document.getElementById('qDial');
  if (!dial) return;
  const loc = userLocation(), qb = qiblaBearing(loc.lat, loc.lng);
  const arrow = document.getElementById('qMeArrow');
  if (compass.mode !== 'live' || compass.heading === null) {
    dial.style.transform = 'rotate(0deg)';
    // بلا بوصلة: السهم على الخريطة يشير لاتجاه القبلة (لا نختلق اتجاهاً للموبايل)
    if (arrow) { arrow.style.transform = `rotate(${qb.toFixed(1)}deg)`; arrow.className = 'q-me-arrow qibla'; }
    return;
  }
  compass.smooth = compass.smooth === null ? compass.heading
    : ((compass.smooth + angleDiff(compass.heading, compass.smooth) * 0.25) % 360 + 360) % 360;
  dial.style.transform = `rotate(${(-compass.smooth).toFixed(1)}deg)`;
  const diff = angleDiff(qb, compass.smooth);
  const aligned = Math.abs(diff) <= ALIGN_TOL;
  // اهتزاز خفيف عند الوصول للقبلة (المتصفح يسمح به فقط بعد أن يلمس المستخدم الصفحة)
  const canVibrate = navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive);
  if (aligned && !compass.aligned && canVibrate) navigator.vibrate(60);
  compass.aligned = aligned;
  const wrap = document.getElementById('qWrap');
  if (wrap) wrap.classList.toggle('aligned', aligned);
  const st = document.getElementById('qState');
  if (st) st.textContent = aligned ? 'أنت في اتجاه القبلة' : `استدر ${diff > 0 ? 'يميناً' : 'يساراً'} ${Math.round(Math.abs(diff))}°`;
  // السهم على الخريطة = اتجاه أعلى الموبايل، متزامن مع البوصلة
  if (arrow) { arrow.style.transform = `rotate(${compass.smooth.toFixed(1)}deg)`; arrow.className = 'q-me-arrow' + (aligned ? ' aligned' : ''); }
  if (Math.abs(angleDiff(compass.heading, compass.smooth)) > 0.5) schedulePaint();   // نكمل التنعيم
}

function enableCompass() {
  if (!compassNeedsPermission()) return;
  DeviceOrientationEvent.requestPermission().then(state => {
    compass.permAsked = true;
    if (state === 'granted') { stopCompass(); compass.mode = 'waiting'; startCompass(); }
    else compass.mode = 'denied';
    render();
  }).catch(() => { compass.mode = 'denied'; render(); });
}

/* ---------- خريطة القبلة (OpenStreetMap عبر Leaflet) ----------
 * تُحمَّل المكتبة فقط عند فتح القبلة. المسار دائرة عظمى (أقصر طريق على سطح الأرض)،
 * وهو نفس المسار الذي تتبعه زاوية البوصلة، لا خطاً مستقيماً على الخريطة المسطّحة.
 * سياسة OpenStreetMap: عرض تفاعلي عادي مع إظهار الإسناد، بلا تحميل جماعي أو حفظ للاستخدام بلا إنترنت.
 */
const LEAFLET_JS = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js';
const LEAFLET_CSS = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css';
let leafletLoading = null;
function loadLeaflet() {
  if (window.L && window.L.map) return Promise.resolve(window.L);
  if (leafletLoading) return leafletLoading;
  leafletLoading = new Promise((resolve, reject) => {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = LEAFLET_CSS;
    document.head.appendChild(css);
    const js = document.createElement('script');
    js.src = LEAFLET_JS;
    js.onload = () => (window.L && window.L.map ? resolve(window.L) : reject(new Error('leaflet')));
    js.onerror = () => { leafletLoading = null; reject(new Error('leaflet')); };
    document.head.appendChild(js);
  });
  return leafletLoading;
}

// نقاط الدائرة العظمى بين نقطتين، مع فك خط الطول حتى لا يقفز المسار عبر خط 180°
function greatCirclePoints(lat1, lng1, lat2, lng2, n = 64) {
  const r = d => d * Math.PI / 180, g = x => x * 180 / Math.PI;
  const p1 = r(lat1), l1 = r(lng1), p2 = r(lat2), l2 = r(lng2);
  const d = 2 * Math.asin(Math.sqrt(Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin((l2 - l1) / 2) ** 2));
  if (d < 1e-9) return [[lat1, lng1]];
  const out = [];
  for (let i = 0; i <= n; i++) {
    const f = i / n, A = Math.sin((1 - f) * d) / Math.sin(d), B = Math.sin(f * d) / Math.sin(d);
    const x = A * Math.cos(p1) * Math.cos(l1) + B * Math.cos(p2) * Math.cos(l2);
    const y = A * Math.cos(p1) * Math.sin(l1) + B * Math.cos(p2) * Math.sin(l2);
    const z = A * Math.sin(p1) + B * Math.sin(p2);
    let lat = g(Math.atan2(z, Math.sqrt(x * x + y * y))), lng = g(Math.atan2(y, x));
    if (out.length) {
      const prev = out[out.length - 1][1];
      while (lng - prev > 180) lng -= 360;
      while (lng - prev < -180) lng += 360;
    }
    out.push([lat, lng]);
  }
  return out;
}

// خريطة واحدة نعيد تركيبها بعد كل render() بدل إنشائها من جديد
const qMap = { node: null, map: null, me: null, kaaba: null, path: null, key: '' };

function mountQiblaMap() {
  const box = document.getElementById('qMapBox');
  if (!box) return;
  loadLeaflet().then(L => {
    const host = document.getElementById('qMapBox');   // قد تكون الشاشة أُعيد رسمها أثناء التحميل
    if (!host) return;
    if (!qMap.node) {
      qMap.node = document.createElement('div');
      qMap.node.className = 'q-map';
      qMap.node.setAttribute('dir', 'ltr');
      qMap.node.setAttribute('aria-hidden', 'true');
    }
    host.innerHTML = '';
    host.appendChild(qMap.node);
    host.classList.add('ready');
    if (!qMap.map) {
      qMap.map = L.map(qMap.node, {
        zoomControl: false, dragging: false, scrollWheelZoom: false, doubleClickZoom: false,
        touchZoom: false, boxZoom: false, keyboard: false, tap: false, attributionControl: true,
      });
      qMap.map.attributionControl.setPrefix(false);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
      }).addTo(qMap.map);
    }
    const loc = userLocation();
    drawQiblaMap(L, loc.lat, loc.lng);
    qMap.map.invalidateSize();
    paintCompass();   // ضبط اتجاه السهم فوراً
  }).catch(() => {
    const host = document.getElementById('qMapBox');
    if (host) { host.classList.add('failed'); host.innerHTML = '<p class="q-map-msg">تعذّر تحميل الخريطة الآن — البوصلة والاتجاه يعملان كالمعتاد.</p>'; }
  });
}

function drawQiblaMap(L, lat, lng) {
  const key = `${lat.toFixed(4)},${lng.toFixed(4)}`;
  if (qMap.key === key) return;            // نفس الموقع: لا داعي لإعادة الرسم
  qMap.key = key;
  [qMap.me, qMap.kaaba, qMap.path].forEach(layer => layer && layer.remove());
  const pts = greatCirclePoints(lat, lng, KAABA.lat, KAABA.lng);
  qMap.path = L.polyline(pts, { className: 'q-path', weight: 3, dashArray: '6 7', interactive: false }).addTo(qMap.map);
  const end = pts[pts.length - 1];
  qMap.kaaba = L.marker(end, {
    interactive: false, keyboard: false,
    icon: L.divIcon({ className: 'q-kaaba-mk', iconSize: [30, 30], iconAnchor: [15, 15],
      html: '<span class="q-mk-cube"><i></i></span>' }),
  }).addTo(qMap.map);
  qMap.me = L.marker([lat, lng], {
    interactive: false, keyboard: false,
    // السهم عنصر داخلي حتى لا يتعارض دورانه مع تموضع Leaflet للعلامة
    icon: L.divIcon({ className: 'q-me-mk', iconSize: [46, 46], iconAnchor: [23, 23],
      html: '<span class="q-me-arrow" id="qMeArrow"></span><span class="q-me-dot"></span>' }),
  }).addTo(qMap.map);
  qMap.map.fitBounds(L.latLngBounds(pts), { padding: [34, 34], maxZoom: 12 });
}

/* ---------- الشاشة ---------- */
function qiblaDialSVG(qb) {
  // القرص 300×300 بمركز (150،150)؛ علامة الكعبة خارج الحلقة حتى لا تغطي الحروف
  const C = 150, pt = (r, d) => [C + r * Math.sin(d * Math.PI / 180), C - r * Math.cos(d * Math.PI / 180)];
  const f = n => n.toFixed(1);
  let ticks = '', nums = '';
  for (let d = 0; d < 360; d += 5) {
    const major = d % 30 === 0, [x1, y1] = pt(major ? 113 : 119, d), [x2, y2] = pt(125, d);
    ticks += `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" class="${d === 0 ? 'q-tick-n' : major ? 'q-tick-l' : 'q-tick'}"/>`;
    if (major && d % 90 !== 0) { const [x, y] = pt(102, d); nums += `<text x="${f(x)}" y="${f(y + 3.5)}" class="q-num">${d}</text>`; }
  }
  const card = (txt, d, cls) => { const [x, y] = pt(74, d); return `<text x="${f(x)}" y="${f(y + 6.5)}" class="q-card${cls ? ' ' + cls : ''}">${txt}</text>`; };
  return `
    <circle cx="${C}" cy="${C}" r="129" class="q-bezel"/>
    ${ticks}${nums}
    <circle cx="${C}" cy="${C}" r="91" class="q-inner"/>
    <g class="q-star">
      <rect x="${C - 34}" y="${C - 34}" width="68" height="68" rx="4"/>
      <rect x="${C - 34}" y="${C - 34}" width="68" height="68" rx="4" transform="rotate(45 ${C} ${C})"/>
      <circle cx="${C}" cy="${C}" r="22"/>
    </g>
    <g transform="rotate(${f(qb)} ${C} ${C})">
      <path d="M${C} 36 L${C + 7.5} ${C} H${C - 7.5} Z" class="q-needle"/>
      <path d="M${C - 7.5} ${C} L${C} ${C + 30} L${C + 7.5} ${C} Z" class="q-tail"/>
    </g>
    ${card('ش', 0, 'q-north')}${card('ق', 90)}${card('ج', 180)}${card('غ', 270)}
    <g transform="rotate(${f(qb)} ${C} ${C})">
      <g class="q-kaaba">
        <circle cx="${C}" cy="3" r="18" class="q-pin"/>
        <rect x="${C - 9}" y="-6" width="18" height="18" rx="2.5" class="q-cube"/>
        <path d="M${C - 9} -1.5h18" class="q-band"/>
        <rect x="${C + 1.5}" y="4" width="4" height="8" rx="1" class="q-door"/>
      </g>
    </g>
    <circle cx="${C}" cy="${C}" r="11" class="q-hub"/>
    <circle cx="${C}" cy="${C}" r="3.8" class="q-hub-dot"/>`;
}

function renderQibla() {
  const loc = userLocation(), qb = qiblaBearing(loc.lat, loc.lng);
  const deg = Math.round(qb), dir = COMPASS_NAMES[Math.round(qb / 45) % 8];
  const km = Math.round(distanceToKaabaKm(loc.lat, loc.lng));
  const m = compass.mode;
  const stateText = {
    live: '',
    waiting: 'جارٍ تشغيل البوصلة…',
    static: `اتجه نحو ${dir}، بزاوية ${deg}° من الشمال.`,
    'need-permission': 'البوصلة تحتاج إذنك لاستخدام حساس الاتجاه.',
    denied: 'رفضتَ إذن البوصلة — استخدم الاتجاه بالدرجات.',
  }[m] || '';
  const help = {
    live: 'أمسك الموبايل مستوياً بعيداً عن المعادن. لو الاتجاه غير ثابت، حرّكه في الهواء على شكل رقم 8 لمعايرة البوصلة.',
    static: 'البوصلة الحية تعمل على الموبايل. على الكمبيوتر: الشمال لأعلى القرص، وعلامة الكعبة تشير لاتجاه القبلة.',
    denied: 'لتفعيلها اسمح بـ«الحركة والاتجاه» من إعدادات المتصفح (على آيفون: الإعدادات ← Safari)، ثم افتح القبلة من جديد.',
  }[m] || '';
  return `
  <div class="topbar">
    <button class="circle-btn" data-tool-back aria-label="رجوع لأدوات الرحلة">›</button>
    <span></span><span style="width:44px"></span>
  </div>
  <h1 class="large-title">القبلة</h1>
  <p class="subtitle">${m === 'live' ? 'وجّه أعلى الموبايل حتى تصبح الكعبة أمامك' : 'اتجاه الكعبة المشرّفة من موقعك'}</p>

  <div class="q-wrap q-${m}" id="qWrap">
    ${m === 'live' ? '<span class="q-pointer" aria-hidden="true"></span>' : ''}
    <svg class="q-dial" id="qDial" viewBox="-16 -16 332 332" role="img" aria-label="بوصلة القبلة: ${deg} درجة من الشمال، نحو ${dir}">${qiblaDialSVG(qb)}</svg>
  </div>
  <p class="q-state" id="qState" role="status" aria-live="polite">${esc(stateText)}</p>
  ${m === 'need-permission' ? '<button class="primary q-enable" data-qibla="enable">تفعيل البوصلة</button>' : ''}

  <div class="panel q-info">
    <div class="q-stat"><small>الاتجاه</small><b>${deg}°</b><span>نحو ${dir}</span></div>
    <div class="q-stat"><small>المسافة إلى الكعبة</small><b>${km.toLocaleString('en-US')}</b><span>كيلومتر</span></div>
  </div>
  <div class="panel q-loc">
    <div class="field-row"><span>الموقع<small>${esc(loc.label)}</small></span>
      ${GEO_OK ? '<button class="link-btn" data-act="locate-me">تحديث موقعي</button>' : ''}</div>
    <div class="q-map-box" id="qMapBox"><p class="q-map-msg">جارٍ تحميل الخريطة…</p></div>
    <p class="q-map-legend">${m === 'live'
      ? '<span class="lg-arrow"></span>اتجاه موبايلك — طابِقه مع الخط المنقّط نحو الكعبة'
      : '<span class="lg-arrow qibla"></span>اتجاه القبلة من موقعك، والخط المنقّط أقصر طريق إلى الكعبة'}</p>
    <p class="q-map-src">الخريطة من OpenStreetMap؛ لعرضها تُطلب صور منطقتك من خوادمهم.</p>
  </div>
  <p class="note q-note">${help ? esc(help) + ' ' : ''}الاتجاه بالدرجات محسوب بدقة من موقعك. أما البوصلة الحية فتقريبية: الموبايل يقيس الشمال المغناطيسي، وقد يختلف عن الجغرافي بضع درجات.</p>`;
}

document.addEventListener('click', e => {
  if (e.target.closest('[data-qibla="enable"]')) enableCompass();
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') stopCompass();
  else if (view === 'tools' && toolState.open === 'qibla') startCompass();
});

// تفعيل الأداة
Object.assign(TOOLS_BY_ID.qibla, {
  ready: true,
  render: renderQibla,
  onRender: open => {
    if (!open) { stopCompass(); return; }
    startCompass();
    mountQiblaMap();
  },
});
