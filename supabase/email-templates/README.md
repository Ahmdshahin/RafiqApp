# قوالب رسائل رفيق (Supabase Auth)

## تأكيد التسجيل — `confirm-signup.html`

1. Supabase ← **Authentication ← Emails ← Templates ← Confirm signup**
2. **Subject:** `أكّد بريدك لتبدأ مع رفيق`
3. **Message body:** الصق محتوى `confirm-signup.html` كاملاً، ثم **Save**.

## استرجاع كلمة المرور — `reset-password.html`

1. Supabase ← **Authentication ← Emails ← Templates ← Reset password**
2. **Subject:** `إعادة تعيين كلمة المرور — رفيق`
3. **Message body:** الصق محتوى `reset-password.html` كاملاً، ثم **Save**.

### المتغيرات المستخدمة (في القالبين)
| المتغير | المعنى |
|---|---|
| `{{ .ConfirmationURL }}` | رابط التأكيد (الزر والرابط البديل) |
| `{{ .SiteURL }}` | رابط التطبيق من URL Configuration — يُستخدم لصورة الشعار |
| `{{ .Email }}` | بريد المستخدم |
| `{{ .Data.last_name }}` | اسم العائلة من بيانات التسجيل (يُخفى إن لم يوجد) |

### ملاحظات
- الشعار يُحمَّل من `{{ .SiteURL }}/icons/icon-192.png`، لذا يجب ضبط **Site URL** على رابط Vercel وإلا لن تظهر الصورة.
- خدمة البريد الافتراضية في Supabase محدودة (عدد قليل من الرسائل في الساعة) واسم المرسل فيها «Supabase Auth».
  لاسم مرسل «رفيق» وحدود أعلى: **Authentication ← Emails ← SMTP Settings** مع مزوّد مثل Resend أو Brevo.
