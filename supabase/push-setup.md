# الإشعارات من الخادم (تصل والتطبيق مغلق)

**الحالة: مفعّلة منذ 10 ديسمبر 2026.** هذا الملف يشرح ما أُعدّ وكيف تعيده أو توقفه. لا تضع المفتاح الخاص أو كلمة مرور قاعدة البيانات أو مفتاح service_role في الكود أو في أي محادثة.

## ما هو مُعدّ الآن
| الجزء | أين |
|---|---|
| الجداول `push_subscriptions` و `push_sent` | من `supabase/push.sql` |
| مفاتيح VAPID | العام في `web/notify.js` (`PUSH_PUBLIC_KEY`). الخاص خارج المستودع فقط (عند المالك) وفي أسرار الدالة |
| أسرار الدالة | Supabase ← Edge Functions ← Secrets: `VAPID_PUBLIC_KEY` و `VAPID_PRIVATE_KEY` و `VAPID_SUBJECT` (= رابط الموقع) |
| الدالة `push-reminders` | منشورة من محرر لوحة Supabase بمحتوى `supabase/functions/push-reminders/index.ts`، ومعه `reminders.js` و `khatma.js` و `habits.js` و `step.js` و `hilal.js` و `digits.js`، مع Verify JWT **مغلق** (الدالة تتحقق بنفسها) |
| الجدولة | `pg_cron` + `pg_net`، مهمة باسم `rafiq-push` كل ٥ دقائق، من `supabase/push-cron.sql` |
| التنظيف | الدالة تمسح من `push_sent` ما مضى عليه أسبوع (`rafiq_push_cleanup`). ومهمة `rafiq-cleanup` يومياً 03:17 UTC تمسح من `cron.job_run_details` ما مضى عليه أسبوع (٢٨٨ صفاً يومياً لولاها) |

المهمة ترسل سراً عشوائياً في ترويسة `x-rafiq-cron`. ولّده `push-cron.sql` داخل Vault، فلا يظهر ولا يُنسخ. والدالة تسأل القاعدة (`rafiq_cron_ok`) إن كان صحيحاً، وترد 401 لأي استدعاء آخر. وتقرأ الجداول بالمفتاح السري الجديد (`SUPABASE_SECRET_KEYS`) الذي يوفّره Supabase لها تلقائياً.

## الانتقال من المفاتيح القديمة (مرة واحدة، قبل نهاية 2026، بالترتيب)
مفاتيح `anon` و `service_role` القديمة تعمل حتى نهاية 2026 حسب توثيق Supabase. بهذا الترتيب لا تنقطع الإشعارات:
1. **تأكد من المفاتيح الجديدة:** Settings ← API Keys ← تبويب Publishable and secret: فيه مفتاح سري باسم `default`. (إن لم يوجد: Create new API keys.)
2. **الجدولة:** SQL Editor ← الصق `supabase/push-cron.sql` ← Run. الدالة القديمة تظل تعمل بعده كما كانت: بعد ٥ دقائق شغّل الاستعلام الأول في «فحص سريع» وتأكد أن آخر رد 200 قبل أن تكمل.
3. **الدالة:** Edge Functions ← `push-reminders` ← Code: حدّث `index.ts` و `reminders.js`، وأضف `khatma.js` ← Deploy updates.
4. **أغلق Verify JWT:** Edge Functions ← `push-reminders` ← Details.
5. **تأكد بعد ١٠ دقائق:** شغّل الاستعلام الأول في «فحص سريع». آخر الردود يجب أن تكون 200. إن ظهر 401 فالخطوة ٢ لم تُنفَّذ.
6. **احذف المفتاح القديم من المهمة**، ثم أعد فحص الخطوة ٥:
   ```sql
   select cron.alter_job(jobid, command := regexp_replace(command, '''Bearer [^'']+''', 'NULL')) from cron.job where jobname = 'rafiq-push';
   ```
لا تنشر الدالة الجديدة قبل الخطوة ٢: سترفض كل استدعاء وتتوقف الإشعارات.

## إعادة الإعداد من الصفر (مشروع جديد أو مفاتيح جديدة)
1. **المفاتيح:**
   ```powershell
   node -e "const c=require('crypto');let e,p;do{e=c.createECDH('prime256v1');e.generateKeys();p=e.getPrivateKey()}while(p.length!==32);console.log('Public:  '+e.getPublicKey().toString('base64url'));console.log('Private: '+p.toString('base64url'))"
   ```
2. **الجداول:** SQL Editor ← الصق `supabase/push.sql` ← Run.
3. **الأسرار:** Edge Functions ← Secrets: الأسرار الثلاثة أعلاه.
4. **الدالة:** Edge Functions ← Deploy a new function ← Via Editor، الاسم `push-reminders`، وفيها `index.ts` و `reminders.js` و `khatma.js` و `habits.js` و `step.js` و `hilal.js` و `digits.js` ← Deploy، ثم أغلق Verify JWT.
   (أو بأداة CLI: `supabase functions deploy push-reminders --no-verify-jwt`.)
5. **الجدولة:** بدّل `PROJECT_REF` في `supabase/push-cron.sql`، ثم الصقه في SQL Editor ← Run.
6. **التطبيق:** ضع المفتاح **العام** في `PUSH_PUBLIC_KEY` داخل `web/notify.js`، وارفع رقم `?v=` و `CACHE`.

لو غيّرت المفاتيح: كل الأجهزة المشتركة تحتاج اشتراكاً جديداً. التطبيق لا يعيد الاشتراك وحده إن تغيّر المفتاح، فاحذف صفوف `push_subscriptions` القديمة.

## فحص سريع
```sql
select status_code, error_msg, created from net._http_response order by created desc limit 5;   -- رد الدالة (200)
select jobid, jobname, schedule, active from cron.job;                       -- المهمة
select status, return_message, start_time from cron.job_run_details
  order by start_time desc limit 5;                                           -- آخر التشغيلات
select count(*) from public.push_subscriptions;                               -- الأجهزة المشتركة
```
وسجل الدالة: Edge Functions ← push-reminders ← Logs.

## ملاحظات
- يصل الإشعار: دخول الوقت، و«هل صلّيت؟» (يحلّ محل إشعار دخول الوقت لنفس الصلاة، ومعه زرّا «صلّيتها في جماعة/فرادى» على أندرويد)، والثلث الأخير، ومحاسبة الليل، والمواسم والصيام، وموعد الزكاة (قبله بأسبوع وفي يومه)، و«عاداتي» (بعد الصلاة التي يختارها صاحب العادة)، و«خطة الأسبوع» (سطر في تذكير البند، أو تذكير بعد صلاته بساعة).
- نصوص الإشعارات في مكانين يجب أن يتطابقا: دالة الخادم `index.ts`، و `web/notify.js` (والتطبيق مفتوح). بعد تعديل الدالة: انشرها من جديد (Edge Functions ← push-reminders ← Code ← Deploy updates).
- آيفون: تعمل الإشعارات بعد إضافة رفيق للشاشة الرئيسية (iOS 16.4 فأحدث).
- الخادم يقرأ سجل اليوم (وآخر ٣١ يوماً عند الحاجة) ليعرف هل سُجّلت الصلاة أو العادة أو كُتبت محاسبة الليل، ولا يرسل محتواها في الإشعار. ومن «عاداتي» (`tool_state`، المفتاح `habits`) يقرأ العادات في موعد تذكيرها، ويرسل اسم العادة إلا إن أخفاه صاحبها.
- لإيقاف الكل: `select cron.unschedule('rafiq-push'); select cron.unschedule('rafiq-cleanup');`
