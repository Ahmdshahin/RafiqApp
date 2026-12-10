# SEO — ما تم وما يبقى

## تم
- `web/index.html`: عنوان ووصف، وسوم Open Graph وTwitter، بيانات منظَّمة `WebApplication`، ونص ثابت قبل التشغيل (`.pre-boot`) يقرؤه من لا يشغّل JavaScript.
- `web/about.html`: صفحة «عن رفيق» بالمزايا والأدوات، وأسئلة شائعة مع `FAQPage`. مرتبطة من ذيل الإعدادات ومن صفحتي الخصوصية والشروط.
- `web/icons/og-image.png`: صورة المشاركة 1200×630.
- `web/robots.txt`: يسمح بالزحف لكل الصفحات.

## الرابط المنشور: https://rafiqapp-rust.vercel.app
- `web/sitemap.xml` بالصفحات الأربع، وسطر Sitemap في `robots.txt`.
- `canonical` في الصفحات الأربع، و`og:url` و`og:image` برابط كامل، و`url` في بيانات `WebApplication`.
- Supabase: Site URL هو الرابط المنشور، وRedirect URLs فيها `https://rafiqapp-rust.vercel.app/**` و`http://localhost:5500/**`.

## يبقى
1. سجّل الموقع في Google Search Console وBing Webmaster Tools، وأرسل الـ sitemap (يحتاج دخول صاحب الحساب).
2. جرّب معاينة الرابط في واتساب وفي أداة Rich Results Test من Google.
3. إن انتقل التطبيق لدومين خاص: غيّر الرابط في كل ما سبق (ابحث عن `rafiqapp-rust.vercel.app`).
