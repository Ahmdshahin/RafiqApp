// مولَّد من web/core/mosques.js بـ tools/sync-shared.mjs — لا تعدّله هنا؛ عدّل المصدر ثم شغّل الأداة.
'use strict';
/*
 * رفيق — منطق المساجد (مصدر واحد للتطبيق والخادم)
 * - المربعات: الخريطة مقسومة مربعات ضلعها ٠٫٢ درجة (٢٢ كم تقريباً). التطبيق يرسل أرقام المربعات فقط، لا موقع المستخدم.
 * - قراءة ردود OpenStreetMap، واستعلاماتها، والمقارنة بين المخزّن عندنا والقائمة الجديدة.
 * - دالة الخادم supabase/functions/mosque-cells تستورد نسخته المولَّدة: عدّل هنا ثم node tools/sync-shared.mjs
 * - دوال خالصة: لا DOM ولا تخزين ولا شبكة.
 */
const Mosques = (() => {
  const PER_DEG = 5;                          // ٥ مربعات في الدرجة: القسمة على ٥ أدق من الضرب في ٠٫٢
  const LAT_MIN = -90 * PER_DEG, LAT_MAX = 90 * PER_DEG - 1, LNG_MIN = -180 * PER_DEG, LNG_SPAN = 360 * PER_DEG;
  const SAME_PLACE_M = 50;                    // مسجد اختفى رقمه وظهر آخر بالاسم نفسه أقرب من هذا: أُعيد رسمه
  const SHRINK_MIN = 10, SHRINK_KEEP = 0.7;   // قائمة فقدت أكثر من ٣٠٪ من مساجد المربع: ردّ مشكوك فيه نتجاهله

  /* ---------- المربعات ---------- */
  const wrapLng = x => ((x - LNG_MIN) % LNG_SPAN + LNG_SPAN) % LNG_SPAN + LNG_MIN;
  const cellOf = (lat, lng) => `${Math.min(LAT_MAX, Math.floor(lat * PER_DEG))}_${wrapLng(Math.floor(lng * PER_DEG))}`;
  // [جنوب، غرب، شمال، شرق] أو null لرقم غير صالح
  function cellBox(cell) {
    const m = /^(-?\d{1,3})_(-?\d{1,3})$/.exec(cell);
    if (!m) return null;
    const la = Number(m[1]), ln = Number(m[2]);
    if (`${la}_${ln}` !== cell || la < LAT_MIN || la > LAT_MAX || ln < LNG_MIN || ln >= LNG_MIN + LNG_SPAN) return null;
    return [la / PER_DEG, ln / PER_DEG, (la + 1) / PER_DEG, (ln + 1) / PER_DEG];
  }
  // كل المربعات التي تمسّ دائرة نصف قطرها r متراً حول النقطة
  function cellsNear(lat, lng, r) {
    const dLat = r / 111320, dLng = r / (111320 * Math.max(0.05, Math.cos(lat * Math.PI / 180)));
    const la0 = Math.max(LAT_MIN, Math.floor((lat - dLat) * PER_DEG)), la1 = Math.min(LAT_MAX, Math.floor((lat + dLat) * PER_DEG));
    const out = [];
    for (let la = la0; la <= la1; la++)
      for (let ln = Math.floor((lng - dLng) * PER_DEG); ln <= Math.floor((lng + dLng) * PER_DEG); ln++) out.push(`${la}_${wrapLng(ln)}`);
    return out;
  }

  /* ---------- OpenStreetMap ---------- */
  const query = (area, out, timeout) =>
    `[out:json][timeout:${timeout}];(nwr["amenity"="place_of_worship"]["religion"="muslim"]${area};nwr["building"="mosque"]${area};);out center tags${out};`;
  const nearQuery = (lat, lng, r) => query(`(around:${r},${lat},${lng})`, ' 120', 25);
  const boxQuery = (box, timeout) => query(`(${box.join(',')})`, '', timeout);   // بلا حدّ للعدد: القائمة كاملة

  // الاسم: نجرب كل حقول الاسم في OpenStreetMap، ونتجاهل «الأسماء» التي هي أرقام فقط (أخطاء إدخال)
  const NAME_KEYS = ['name:ar', 'name', 'official_name:ar', 'official_name', 'alt_name:ar', 'alt_name', 'old_name:ar', 'old_name', 'name:en'];
  function nameOf(t) {
    for (const k of NAME_KEYS) {
      const v = (t[k] || '').trim();
      if (v.length >= 2 && !/^[\d\s\-.#/٠-٩]+$/.test(v)) return v;
    }
    return '';
  }
  // رد Overpass ← [{ id, lat, lng, name, street }]
  function parse(data) {
    const seen = new Set(), out = [];
    for (const e of (data && data.elements) || []) {
      const id = `${e.type}/${e.id}`;
      const lat = typeof e.lat === 'number' ? e.lat : e.center && e.center.lat;
      const lng = typeof e.lon === 'number' ? e.lon : e.center && e.center.lon;
      if (seen.has(id) || typeof lat !== 'number' || typeof lng !== 'number') continue;
      seen.add(id);
      const t = e.tags || {};
      out.push({ id, lat, lng, name: nameOf(t), street: (t['addr:street'] || '').trim() });
    }
    return out;
  }

  function distM(lat1, lng1, lat2, lng2) {
    const r = d => d * Math.PI / 180, R = 6371000;
    const a = Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lng2 - lng1) / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
  }

  /* ---------- المقارنة ----------
   * old: صفوف المربع عندنا (ومعها missing و hidden و replaced_by)، fresh: القائمة الجديدة الكاملة للمربع نفسه.
   * لا نمسح مسجداً أبداً: المختفي يُعدّ (missing) ثم تخفيه القاعدة، ومعلوماته تبقى.
   * null: القائمة الجديدة ناقصة على الأرجح، فلا نغيّر شيئاً. */
  function diff(old, fresh) {
    const shown = old.filter(m => !m.hidden);
    if (shown.length >= SHRINK_MIN && fresh.length < shown.length * SHRINK_KEEP) return null;
    const known = new Map(old.map(m => [m.id, m])), now = new Set(fresh.map(m => m.id));
    const upsert = fresh.filter(f => {
      const o = known.get(f.id);
      return !o || o.missing > 0 || o.replaced_by || ['lat', 'lng', 'name', 'street'].some(k => o[k] !== f[k]);
    });
    const added = fresh.filter(f => !known.has(f.id)), missing = [], replaced = [];
    for (const o of shown) {
      if (now.has(o.id)) continue;
      const i = o.name ? added.findIndex(a => a.name === o.name && distM(o.lat, o.lng, a.lat, a.lng) < SAME_PLACE_M) : -1;
      if (i >= 0) replaced.push({ id: o.id, by: added.splice(i, 1)[0].id }); else missing.push(o.id);
    }
    return { upsert, missing, replaced };
  }

  return { cellOf, cellBox, cellsNear, nearQuery, boxQuery, parse, distM, diff };
})();
if (typeof module !== 'undefined') module.exports = Mosques;
export default Mosques;
