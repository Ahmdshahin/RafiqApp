# طلب إذن من everyayah.com

**فين تبعته:** نموذج «Submit a request» بتاع فريق Quran.com (هو اللي everyayah بيحوّل عليه في «Contact Us»):
https://quran.zendesk.com/hc/en-us/requests/new

**الحالة:** مسودة (١٢ ديسمبر ٢٠٢٦) — لسه متبعتتش.

---

**Subject:** Permission request: using EveryAyah recitations in a free, non-commercial Quran app (Rafiq)

Assalamu alaikum wa rahmatullahi wa barakatuh,

Jazakum Allahu khayran for EveryAyah — it has been a great help to many Muslims.

I am the developer of **Rafiq** (https://rafiqapp-rust.vercel.app), a free Arabic web app (PWA) that helps Muslims keep track of their daily worship: prayers, adhkar and Quran reading. Rafiq is completely **free, has no ads, no subscriptions and no paid features**, and will stay that way.

Rafiq already plays verse-by-verse recitations from everyayah.com inside its Mushaf reader, streamed directly from your servers, with an option for the user to save a surah on their own device for offline listening. Every recitation is credited to EveryAyah in the app.

I would like to ask for your permission for two things:

1. **Continued use** of the per-ayah recitation files as described above.
2. **A new feature:** letting users create a short video (up to about one minute) of a verse on their own phone, with the selected reciter's audio from EveryAyah, to share on social media (WhatsApp, Instagram, Facebook). The video would be generated entirely on the user's device; nothing would be re-hosted or redistributed by us. It would show the surah and verse number, the reciter's name, and credit EveryAyah.

For the second feature to work in the browser, the audio files need to be readable cross-origin (CORS, e.g. `Access-Control-Allow-Origin` on the `/data/` audio files). If that is not something you can enable, I would be grateful for any guidance on the preferred way to do this.

If you have any conditions (attribution wording, reciters that must not be used this way, request limits), I will follow them exactly.

Jazakum Allahu khayran,
[اسمك]
Rafiq — https://rafiqapp-rust.vercel.app

---

## الترجمة بالعربي (للمراجعة)

السلام عليكم ورحمة الله وبركاته،

جزاكم الله خيراً على موقع EveryAyah.

أنا مطوّر **رفيق**، تطبيق ويب عربي مجاني بيساعد المسلم يتابع عباداته اليومية: الصلاة والأذكار وقراءة القرآن. رفيق **مجاني تماماً، من غير إعلانات ولا اشتراكات**، وهيفضل كده.

رفيق بيشغّل دلوقتي تلاوة كل آية من everyayah.com جوّه المصحف، والمستخدم يقدر ينزّل السورة على جهازه عشان يسمعها من غير نت. والتطبيق بينسب التلاوات لـ EveryAyah.

بطلب إذنكم في حاجتين:
1. نكمّل استخدام ملفات التلاوة بالشكل ده.
2. ميزة جديدة: المستخدم يعمل فيديو قصير لآية (حوالي دقيقة بالكتير) على موبايله، بصوت القارئ اللي اختاره من EveryAyah، عشان يشاركه على السوشيال ميديا. الفيديو بيتعمل على جهاز المستخدم بس، ومش هنرفع الملفات أو نوزّعها من عندنا. وهيبان عليه اسم السورة ورقم الآية واسم القارئ ونسبة التلاوة لـ EveryAyah.

عشان الميزة التانية تشتغل في المتصفح، ملفات الصوت محتاجة تسمح بالقراءة من موقع تاني (CORS). ولو ده مش متاح، يا ريت توجّهونا للطريقة المناسبة.

ولو عندكم أي شروط (صيغة النسبة، قرّاء مينفعش يتستخدموا كده، حدود للطلبات) هنلتزم بيها.
