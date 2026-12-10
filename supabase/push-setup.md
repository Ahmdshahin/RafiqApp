# الإشعارات من الخادم (تصل والتطبيق مغلق)

**الحالة: مفعّلة منذ 10 ديسمبر 2026.** هذا الملف يشرح ما أُعدّ وكيف تعيده أو توقفه. لا تضع المفتاح الخاص أو كلمة مرور قاعدة البيانات أو مفتاح service_role في الكود أو في أي محادثة.

## ما هو مُعدّ الآن
| الجزء | أين |
|---|---|
| الجداول `push_subscriptions` و `push_sent` | من `supabase/push.sql` |
| مفاتيح VAPID | العام في `web/notify.js` (`PUSH_PUBLIC_KEY`). الخاص خارج المستودع فقط (عند المالك) وفي أسرار الدالة |
| أسرار الدالة | Supabase ← Edge Functions ← Secrets: `VAPID_PUBLIC_KEY` و `VAPID_PRIVATE_KEY` و `VAPID_SUBJECT` (= رابط الموقع) |
| الدالة `push-reminders` | منشورة من محرر لوحة Supabase بمحتوى `supabase/functions/push-reminders/index.ts`، مع Verify JWT مفعّل |
| الجدولة | `pg_cron` + `pg_net`، مهمة باسم `rafiq-push` كل ٥ دقائق |
| التنظيف | الدالة تمسح من `push_sent` ما مضى عليه أسبوع (`rafiq_push_cleanup`). ومهمة `rafiq-cleanup` يومياً 03:17 UTC تمسح من `cron.job_run_details` ما مضى عليه أسبوع (٢٨٨ صفاً يومياً لولاها) |

الجدولة تستدعي الدالة بمفتاح **anon** القديم (Settings ← API Keys ← Legacy). هو مفتاح عام أصلاً، ويكفي لتجاوز فحص JWT. أما الدالة نفسها فتقرأ الجداول بمفتاح service_role الذي يوفّره Supabase لها تلقائياً، فلا حاجة لحفظه في Vault.

## إعادة الإعداد من الصفر (مشروع جديد أو مفاتيح جديدة)
1. **المفاتيح:**
   ```powershell
   node -e "const c=require('crypto');let e,p;do{e=c.createECDH('prime256v1');e.generateKeys();p=e.getPrivateKey()}while(p.length!==32);console.log('Public:  '+e.getPublicKey().toString('base64url'));console.log('Private: '+p.toString('base64url'))"
   ```
2. **الجداول:** SQL Editor ← الصق `supabase/push.sql` ← Run.
3. **الأسرار:** Edge Functions ← Secrets: الأسرار الثلاثة أعلاه.
4. **الدالة:** Edge Functions ← Deploy a new function ← Via Editor، الاسم `push-reminders`، الصق محتوى `index.ts` ← Deploy.
   (أو بأداة CLI: `supabase functions deploy push-reminders`.)
5. **الجدولة:** في SQL Editor (بدّل `PROJECT_REF` و `ANON_KEY`):
   ```sql
   create extension if not exists pg_cron;
   create extension if not exists pg_net;
   select cron.schedule('rafiq-push', '*/5 * * * *', $$
     select net.http_post(
       url := 'https://PROJECT_REF.supabase.co/functions/v1/push-reminders',
       headers := jsonb_build_object('Authorization', 'Bearer ANON_KEY'),
       timeout_milliseconds := 30000   -- الدالة قد تحتاج أكثر من ٥ ثوانٍ عند بدء تشغيلها
     );
   $$);
   select cron.schedule('rafiq-cleanup', '17 3 * * *',
     $$ delete from cron.job_run_details where end_time < now() - interval '7 days' $$);
   ```
6. **التطبيق:** ضع المفتاح **العام** في `PUSH_PUBLIC_KEY` داخل `web/notify.js`، وارفع رقم `?v=` و `CACHE`.

لو غيّرت المفاتيح: كل الأجهزة المشتركة تحتاج اشتراكاً جديداً. التطبيق لا يعيد الاشتراك وحده إن تغيّر المفتاح، فاحذف صفوف `push_subscriptions` القديمة.

## فحص سريع
```sql
select jobid, jobname, schedule, active from cron.job;                       -- المهمة
select status, return_message, start_time from cron.job_run_details
  order by start_time desc limit 5;                                           -- آخر التشغيلات
select count(*) from public.push_subscriptions;                               -- الأجهزة المشتركة
```
وسجل الدالة: Edge Functions ← push-reminders ← Logs.

## ملاحظات
- يصل الإشعار: دخول الوقت، و«هل صلّيت؟» (يحلّ محل إشعار دخول الوقت لنفس الصلاة، ومعه زرّا «صلّيتها في جماعة/فرادى» على أندرويد)، والثلث الأخير، ومحاسبة الليل، والمواسم والصيام.
- نصوص الإشعارات في مكانين يجب أن يتطابقا: دالة الخادم `index.ts`، و `web/notify.js` (والتطبيق مفتوح). بعد تعديل الدالة: انشرها من جديد (Edge Functions ← push-reminders ← Code ← Deploy updates).
- آيفون: تعمل الإشعارات بعد إضافة رفيق للشاشة الرئيسية (iOS 16.4 فأحدث).
- الخادم يقرأ سجل اليوم فقط ليعرف هل سُجّلت الصلاة أو كُتبت محاسبة الليل، ولا يرسل محتواها في الإشعار.
- لإيقاف الكل: `select cron.unschedule('rafiq-push'); select cron.unschedule('rafiq-cleanup');`
