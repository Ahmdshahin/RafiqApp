# جدول المساجد (أقرب مسجد أسرع)

المساجد منسوخة من OpenStreetMap في جدولنا، مقسومة مربعات ضلعها ٠٫٢ درجة (حوالي ٢٠ كم). التطبيق يرسل أرقام المربعات فقط.
وإن لم يُعدّ شيء من هذا، أو تعطّل، يبحث التطبيق في OpenStreetMap مباشرة كما كان.

## الإعداد (مرة واحدة، بالترتيب)
1. **الجداول:** SQL Editor ← الصق `supabase/mosques.sql` ← Run.
2. **الدالة:** Edge Functions ← Deploy a new function ← Via Editor، الاسم `mosque-cells`، وفيها ثلاثة ملفات من `supabase/functions/mosque-cells/`: ‏`index.ts` و `mosques.js` و `overpass.js` ← Deploy.
3. **أغلق Verify JWT** للدالة (Details ← Verify JWT). التطبيق يستدعيها بالمفتاح العام الجديد (`sb_publishable_…`) وهو ليس JWT. لا خطر: لا تقبل إلا أرقام مربعات، والحدود في `mosque_cell_claim`.
4. **مصر:** SQL Editor ← الصق `supabase/seed/mosques-egypt.sql` ← Run. (اختياري: بدونه تُملأ المناطق مع أول بحث فيها.)
5. **أسماء ناقصة في مصر:** SQL Editor ← الصق `supabase/seed/mosque-names-egypt.sql` ← Run، بعد الخطوة ٤.

## كيف يتحدّث
| الحالة | ما يحدث |
|---|---|
| مربع مملوء منذ أقل من ٣٠ يوماً | يُعرض من الجدول |
| أقدم من ٣٠ يوماً | يُعرض كما هو، والدالة تحدّثه في الخلفية |
| غير موجود (أي دولة) | بحث مباشر الآن، والدالة تملؤه للمرة القادمة |
| مسجد غاب عن OpenStreetMap تحديثين متتاليين | يُخفى ولا يُحذف |
| اختفى رقمه وظهر آخر بالاسم نفسه أقرب من ٥٠ متراً | يُخفى القديم ويُربط بالجديد (`replaced_by`) |
| رد ناقص، أو نقص العدد أكثر من ٣٠٪ | لا يتغيّر شيء، ونحاول لاحقاً |

الحدود: محاولة واحدة للمربع في الساعة، و٥٠٠ محاولة في اليوم للكل.

## فحص
```sql
select count(*) filter (where fetched_at is not null) as filled, count(*) filter (where fetched_at is null) as failed from public.mosque_cells;
select count(*) as mosques, count(*) filter (where hidden) as hidden, pg_size_pretty(pg_total_relation_size('public.mosques')) as size from public.mosques;
-- مربع يُرفض تحديثه دائماً لأن عدد مساجده نقص فعلاً: تجاوز الفحص بإخفاء صفوفه، وما زال موجوداً يعود مع التحديث التالي
-- update public.mosques set missing = 2 where cell = 'رقم_المربع'; update public.mosque_cells set fetched_at = null, attempted_at = null where cell = 'رقم_المربع';
```
السجل في Edge Functions ← `mosque-cells` ← Logs: سطر لكل مربع (`+جديد أو معدَّل -غائب ~مستبدَل`).

## الأسماء من مصادر أخرى
كثير من مساجد OpenStreetMap بلا اسم. الجدول `mosque_names` يكمّلها من Wikidata (رخصة CC0) و Overture Maps (بيانات Meta و Microsoft، رخصة CDLA Permissive 2.0) بمطابقة المكان (`tools/mosques-names.py`). اسم OpenStreetMap أولى دائماً، والتطبيق يذكر المصدر عند اختيار المسجد.

مساجد مصر في Wikidata رُفعت دفعة واحدة في فبراير 2026، والمصدر المذكور لها «أطلس الأوقاف» لم نتأكد منه. إن ظهرت مشكلة: `delete from public.mosque_names where source = 'wikidata';`

## تجهيز دولة أخرى
أضف حدودها في `REGIONS` داخل `tools/mosques-seed.mjs`، ثم `node tools/mosques-seed.mjs <الاسم>`.

البيانات © مساهمو OpenStreetMap، برخصة ODbL.
