# تفعيل الدخول بـ Google وMicrosoft وApple

الكود جاهز: بمجرد تفعيل أي مزوّد في Supabase يعمل زرّه في التطبيق تلقائياً.

**رابط الرجوع (Callback URL)** — ستحتاجه في الثلاثة، انسخه كما هو:

```
https://itdpksgjslpipjnzflto.supabase.co/auth/v1/callback
```

**مكان التفعيل في Supabase:** Authentication ← Sign In / Providers ← اختر المزوّد ← Enable ← الصق المفاتيح ← Save.

**روابط العودة إلى التطبيق (مرة واحدة لكل المزوّدين):** Authentication ← **URL Configuration**:
- **Site URL:** رابط التطبيق المنشور (مثل `https://your-domain`).
- **Redirect URLs:** أضف `http://localhost:5500/**` ورابط التطبيق المنشور متبوعاً بـ `/**`.

بدون هذه الخطوة يرجع المستخدم بعد اختيار حسابه في Google إلى Site URL بدل الصفحة التي بدأ منها، أو يفشل الدخول.

> المفاتيح السرية (Client Secret) تُلصق في Supabase فقط. لا تُرسلها في محادثة ولا تضعها في كود التطبيق.

---

## 1) Google — مجاني، الأسهل (ابدأ به)

1. افتح https://console.cloud.google.com وأنشئ مشروعاً جديداً باسم «Rafiq».
2. من القائمة: **Google Auth Platform** (أو APIs & Services ← OAuth consent screen):
   - **Branding:** اسم التطبيق «رفيق»، بريد الدعم، ويمكن رفع الشعار `brand/logo` لاحقاً.
   - **Audience:** External. أثناء التجربة أضف بريدك في **Test users**. لكي يدخل أي مستخدم وليس المختبرين فقط: **Publish app** (طلب الاسم والبريد فقط لا يحتاج مراجعة من Google).
3. **Clients ← Create client ← Web application:**
   - **Authorized JavaScript origins:** `http://localhost:5500` ورابط التطبيق المنشور.
   - **Authorized redirect URIs:** رابط الرجوع أعلاه.
4. انسخ **Client ID** و**Client Secret** ← الصقهما في Supabase ← Google ← Save.

## 2) Microsoft — مجاني

1. افتح https://portal.azure.com ← **Microsoft Entra ID** ← **App registrations** ← **New registration**:
   - الاسم: «رفيق».
   - **Supported account types:** «Accounts in any organizational directory and personal Microsoft accounts» (ليعمل مع Outlook/Hotmail الشخصي).
   - **Redirect URI:** النوع **Web**، والقيمة رابط الرجوع أعلاه.
2. من **Overview** انسخ **Application (client) ID**.
3. **Certificates & secrets ← New client secret** ← انسخ **Value** (ليس Secret ID). صلاحيته محدودة (حتى 24 شهراً) — جدّده قبل انتهائه.
4. في Supabase ← **Azure**: الصق Client ID وSecret، واترك **Azure Tenant URL** فارغاً ← Save.

## 3) Apple — يحتاج عضوية Apple Developer (99 دولاراً سنوياً)

1. https://developer.apple.com/account ← **Certificates, Identifiers & Profiles**:
   - **Identifiers ← App IDs:** معرّف مثل `com.rafiq.app` مع تفعيل **Sign in with Apple**.
   - **Identifiers ← Services IDs:** معرّف مثل `com.rafiq.web` ← فعّل **Sign in with Apple** ← **Configure**:
     - Primary App ID: المعرّف السابق.
     - **Domains:** `itdpksgjslpipjnzflto.supabase.co`
     - **Return URLs:** رابط الرجوع أعلاه.
   - **Keys ← +** ← فعّل **Sign in with Apple** ← نزّل ملف `.p8` (يُنزَّل مرة واحدة فقط — احفظه) ودوّن **Key ID**، و**Team ID** من أعلى الصفحة.
2. في Supabase ← **Apple**:
   - **Client IDs:** معرّف الـ Services ID (`com.rafiq.web`).
   - **Secret Key:** يُولَّد من ملف `.p8` وKey ID وTeam ID (أداة التوليد موجودة في توثيق Supabase لصفحة Apple). صلاحيته 6 أشهر — جدّده.
3. ملاحظة: Apple ترسل الاسم في أول دخول فقط، ويكمل التطبيق الاسم ونوع الحساب من شاشة «أكمل ملفك».

---

## بعد التفعيل
- أعد فتح التطبيق: يختفي «غير مفعّل بعد» عن الزر المفعّل.
- أول دخول بأي مزوّد يفتح شاشة «أكمل ملفك» (الاسم الأول، اسم العائلة، نوع الحساب) مرة واحدة.
- عند نشر تطبيق iOS لاحقاً: متجر Apple يشترط وجود «الدخول بـ Apple» ما دام التطبيق يقدّم الدخول بـ Google أو Microsoft.
