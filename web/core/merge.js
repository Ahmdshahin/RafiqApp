'use strict';
/*
 * رفيق — قواعد دمج المزامنة (دوال خالصة، بلا شبكة ولا حالة عامة).
 * القاعدة في كل شيء: الأحدث يفوز حسب وقت آخر تعديل على الجهاز (client_updated_at بالملّي ثانية).
 * تستعملها sync.js للأيام والإعدادات وتقدّم الأدوات، وتُختبر في tests/unit/merge.test.js.
 */
const Merge = (() => {
  // يوم من الخادم ← شكل اليوم على الجهاز
  function dayFromRow(data, u) {
    const d = data || {};
    const day = { v: d.v || {}, u };
    if (d.excuse) day.excuse = true;
    if (d.excuseOff) day.excuseOff = true;
    if (d.travel) day.travel = true;
    if (d.r && typeof d.r === 'object') day.r = d.r;
    return day;
  }
  // يوم على الجهاز ← بيانات الصف على الخادم
  function dayToData(d) {
    const day = d || { v: {} };
    const data = { v: day.v || {} };
    if (day.excuse) data.excuse = true;
    if (day.excuseOff) data.excuseOff = true;   // انتهاء أيام العذر في هذا اليوم
    if (day.travel) data.travel = true;
    if (day.r) data.r = day.r;   // محاسبة الليل
    return data;
  }
  /*
   * دمج يوم واحد قادم من الخادم مع نسخة الجهاز.
   * يعيد: { take: يومٌ يحلّ محل نسخة الجهاز } | { same: true } (متطابقان، لا شيء بانتظار الرفع) | { keep: true } (نسخة الجهاز أحدث)
   */
  function day(local, remoteData, remoteU) {
    const lu = local ? (local.u || 0) : 0;
    const ru = Number(remoteU) || 0;
    if (ru > lu) return { take: dayFromRow(remoteData, ru) };
    if (ru === lu) return { same: true };
    return { keep: true };
  }
  /*
   * دمج الإعدادات: يعيد الإعدادات الجديدة ووقتها إن كانت نسخة الخادم أحدث، وإلا null.
   * الحقول المحلية غير الموجودة على الخادم تبقى (Object.assign).
   */
  function settings(localSettings, localU, remoteSettings, remoteU) {
    if ((remoteU || 0) > (localU || 0)) return { settings: Object.assign({}, localSettings, remoteSettings || {}), u: remoteU };
    return null;
  }
  /*
   * تقدّم أداة (المصحف، المسبحة...): نسخة كاملة لكل أداة، والأحدث يفوز.
   * جهاز لم يستعمل الأداة بعد (localU = 0) يأخذ نسخة الخادم دائماً ولا يمسحها.
   * يعيد: 'take' (خذ نسخة الخادم) | 'push' (ارفع نسخة الجهاز) | 'same'
   */
  function tool(localU, remoteU) {
    const lu = Number(localU) || 0, ru = Number(remoteU) || 0;
    if (ru > lu) return 'take';
    if (lu > ru) return 'push';
    return 'same';
  }
  return { day, dayFromRow, dayToData, settings, tool };
})();
