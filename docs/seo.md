# SEO — ما تم وما يبقى

## تم
- `web/index.html`: عنوان ووصف، وسوم Open Graph وTwitter، بيانات منظَّمة `WebApplication`، ونص ثابت قبل التشغيل (`.pre-boot`) يقرؤه من لا يشغّل JavaScript.
- `web/about.html`: صفحة «عن رفيق» بالمزايا والأدوات، وأسئلة شائعة مع `FAQPage`. مرتبطة من ذيل الإعدادات ومن صفحتي الخصوصية والشروط.
- `web/icons/og-image.png`: صورة المشاركة 1200×630.
- `web/robots.txt`: يسمح بالزحف لكل الصفحات.

## يبقى (يحتاج رابط الموقع المنشور)
استبدل `https://DOMAIN` بالرابط الفعلي:

1. أنشئ `web/sitemap.xml`:
   ```xml
   <?xml version="1.0" encoding="UTF-8"?>
   <urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
     <url><loc>https://DOMAIN/</loc></url>
     <url><loc>https://DOMAIN/about.html</loc></url>
     <url><loc>https://DOMAIN/privacy.html</loc></url>
     <url><loc>https://DOMAIN/terms.html</loc></url>
   </urlset>
   ```
2. أضف إلى `web/robots.txt`: `Sitemap: https://DOMAIN/sitemap.xml`
3. في `index.html` و`about.html`:
   - `<link rel="canonical" href="https://DOMAIN/">` (و`/about.html` في صفحة التعريف).
   - اجعل `og:image` رابطاً كاملاً: `https://DOMAIN/icons/og-image.png`، وأضف `og:url`.
   - أضف `"url": "https://DOMAIN/"` إلى بيانات `WebApplication`.
4. سجّل الموقع في Google Search Console وBing Webmaster Tools، وأرسل الـ sitemap (يحتاج دخول صاحب الحساب).
5. جرّب معاينة الرابط في واتساب وفي أداة Rich Results Test من Google.

لا تضع canonical لرابط مؤقت أو خاطئ: يجعل محركات البحث تتجاهل الصفحات.
