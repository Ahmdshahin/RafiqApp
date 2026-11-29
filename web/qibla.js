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
  if (compass.mode !== 'live' || compass.heading === null) { dial.style.transform = 'rotate(0deg)'; return; }
  const loc = userLocation(), qb = qiblaBearing(loc.lat, loc.lng);
  compass.smooth = compass.smooth === null ? compass.heading
    : ((compass.smooth + angleDiff(compass.heading, compass.smooth) * 0.25) % 360 + 360) % 360;
  dial.style.transform = `rotate(${(-compass.smooth).toFixed(1)}deg)`;
  const diff = angleDiff(qb, compass.smooth);
  const aligned = Math.abs(diff) <= ALIGN_TOL;
  if (aligned && !compass.aligned && navigator.vibrate) navigator.vibrate(60);
  compass.aligned = aligned;
  const wrap = document.getElementById('qWrap');
  if (wrap) wrap.classList.toggle('aligned', aligned);
  const st = document.getElementById('qState');
  if (st) st.textContent = aligned ? 'أنت في اتجاه القبلة' : `استدر ${diff > 0 ? 'يميناً' : 'يساراً'} ${Math.round(Math.abs(diff))}°`;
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

/* ---------- الشاشة ---------- */
function qiblaDialSVG(qb) {
  const C = 130, pt = (r, d) => [C + r * Math.sin(d * Math.PI / 180), C - r * Math.cos(d * Math.PI / 180)];
  let ticks = '';
  for (let d = 0; d < 360; d += 5) {
    const long = d % 30 === 0, [x1, y1] = pt(122 - (long ? 14 : 7), d), [x2, y2] = pt(121, d);
    ticks += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" class="${long ? 'q-tick-l' : 'q-tick'}"/>`;
  }
  const label = (txt, d, cls) => { const [x, y] = pt(94, d); return `<text x="${x.toFixed(1)}" y="${(y + 6).toFixed(1)}" class="${cls}">${txt}</text>`; };
  return `
    <circle cx="${C}" cy="${C}" r="124" class="q-face"/>
    ${ticks}
    ${label('ش', 0, 'q-card q-north')}${label('ق', 90, 'q-card')}${label('ج', 180, 'q-card')}${label('غ', 270, 'q-card')}
    <g transform="rotate(${qb.toFixed(1)} ${C} ${C})">
      <line x1="${C}" y1="${C}" x2="${C}" y2="52" class="q-line"/>
      <g class="q-kaaba"><rect x="${C - 13}" y="20" width="26" height="26" rx="3"/><path d="M${C - 13} 28h26"/></g>
    </g>
    <circle cx="${C}" cy="${C}" r="7" class="q-hub"/>`;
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
    <svg class="q-dial" id="qDial" viewBox="0 0 260 260" role="img" aria-label="بوصلة القبلة: ${deg} درجة من الشمال، نحو ${dir}">${qiblaDialSVG(qb)}</svg>
  </div>
  <p class="q-state" id="qState" role="status" aria-live="polite">${esc(stateText)}</p>
  ${m === 'need-permission' ? '<button class="primary q-enable" data-qibla="enable">تفعيل البوصلة</button>' : ''}

  <div class="panel q-info">
    <div class="q-stat"><small>الاتجاه</small><b>${deg}°</b><span>نحو ${dir}</span></div>
    <div class="q-stat"><small>المسافة إلى الكعبة</small><b>${km.toLocaleString('en-US')}</b><span>كيلومتر</span></div>
  </div>
  <div class="panel">
    <div class="field-row"><span>الموقع<small>${esc(loc.label)}</small></span>
      ${GEO_OK ? '<button class="link-btn" data-act="locate-me">تحديث موقعي</button>' : ''}</div>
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
  onRender: open => (open ? startCompass() : stopCompass()),
});
