# تفعيل الإشعارات من الخادم (تصل والتطبيق مغلق)

الكود جاهز في المستودع، ويبقى معطّلاً حتى تكمل هذه الخطوات مرة واحدة. لا تضع المفتاح الخاص أو كلمة مرور قاعدة البيانات في الكود أو في أي محادثة.

## ١) المفتاحان (VAPID)
على جهازك:

```powershell
npx web-push generate-vapid-keys
```

يطبع مفتاحين: **Public Key** و **Private Key**.

## ٢) الجداول
Supabase ← SQL Editor ← New query: الصق محتوى `supabase/push.sql` ثم Run.

## ٣) الدالة والأسرار
بأداة Supabase CLI من مجلد المشروع (بعد `supabase login` و `supabase link`):

```powershell
supabase secrets set VAPID_PUBLIC_KEY="المفتاح العام" VAPID_PRIVATE_KEY="المفتاح الخاص" VAPID_SUBJECT="mailto:بريدك"
```

```powershell
supabase functions deploy push-reminders --no-verify-jwt
```

## ٤) التشغيل كل ٥ دقائق
Supabase ← Database ← Extensions: فعّل `pg_cron` و `pg_net`. ثم في SQL Editor (بدّل `PROJECT_REF` برمز مشروعك، واحفظ مفتاح service_role في Vault باسم `service_role_key`):

```sql
select cron.schedule('rafiq-push', '*/5 * * * *', $$
  select net.http_post(
    url := 'https://PROJECT_REF.supabase.co/functions/v1/push-reminders',
    headers := jsonb_build_object('Authorization', 'Bearer ' ||
      (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key'))
  );
$$);
```

## ٥) المفتاح العام في التطبيق
في `web/notify.js` ضع المفتاح **العام** فقط:

```js
const PUSH_PUBLIC_KEY = 'المفتاح العام';
```

ثم ارفع التحديث. من بعدها: كل من يفعّل التنبيهات يُشترك جهازه تلقائياً، وتصله التذكيرات التالية والتطبيق مغلق: دخول الوقت، و«هل صلّيت؟»، والثلث الأخير، ومحاسبة الليل.

## ملاحظات
- آيفون: تعمل الإشعارات بعد إضافة رفيق للشاشة الرئيسية (iOS 16.4 فأحدث).
- الخادم يقرأ سجل اليوم فقط ليعرف هل سُجّلت الصلاة أو كُتبت محاسبة الليل، ولا يرسل محتواها في الإشعار.
- لإيقاف الكل: `select cron.unschedule('rafiq-push');`
