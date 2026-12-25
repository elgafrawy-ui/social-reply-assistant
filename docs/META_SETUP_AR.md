# دليل ربط فيسبوك وواتساب بيزنس ومفتاح الذكاء الاصطناعي

هذا الدليل يشرح خطوة بخطوة إزاي تحوّل المشروع من **الوضع التجريبي (Demo Mode)** إلى **الربط الحقيقي الرسمي** مع Meta بدون ما تعرّض صفحتك أو رقمك للحظر.

---

## 1. المتطلبات الأساسية
- حساب فيسبوك مسجل عليه دور **Admin** لصفحة فيسبوك اللي عايز تتابعها.
- رقم واتساب مخصص للـ **WhatsApp Business Cloud API** (يفضّل رقم مش متفعل على تطبيق واتساب العادي أو تحوّله للـ Cloud API).
- مفتاح ذكاء اصطناعي: **Google Gemini API Key** (من Google AI Studio) أو **OpenAI API Key**.
- استضافة HTTPS عامة للسيرفر الخلفي `backend/` (زي Railway / Render / Fly.io / VPS مع Nginx)، أو أثناء التجربة على جهازك استخدم **ngrok**.

---

## 2. إنشاء تطبيق على Meta Developers
1. افتح: https://developers.facebook.com/apps/
2. اضغط **Create App** ← اختر **Business** (أو **Other → Business**).
3. سمّي التطبيق (مثلاً: `My Social Reply Assistant`) واربطه بـ **Meta Business Portfolio**.
4. من **App Settings → Basic**:
   - انسخ **App Secret** وضعه في `META_APP_SECRET` داخل ملف `backend/.env`. (ده اللي بيحمي الـ Webhook بتوقيع `HMAC-SHA256`).

---

## 3. ربط صفحة فيسبوك (الكومنتات + ماسنجر)
1. من داخل التطبيق في Meta Developers، أضف منتج **Messenger** وفعّل **Facebook Login / Webhooks**.
2. في قسم **Messenger → Access Tokens**:
   - اربط صفحتك واضغط **Generate Token**.
   - الصلاحيات المطلوبة (للاستخدام على صفحتك كـ Admin/Dev، وللعامة تحتاج App Review):
     - `pages_show_list`
     - `pages_messaging`
     - `pages_read_engagement`
     - `pages_manage_engagement`
     - `pages_manage_metadata`
3. انسخ:
   - `FB_PAGE_ID` ← رقم الصفحة (Page ID).
   - `FB_PAGE_ACCESS_TOKEN` ← الـ Token (لإنتاج مستمر استبدله بـ **Long-Lived Page Access Token** أو **System User Token**).
4. في قسم **Webhooks** واجهة **Page**:
   - اضغط **Subscribe to this object**.
   - **Callback URL:** `https://YOUR_DOMAIN/webhooks/meta`
   - **Verify Token:** نفس القيمة الموجودة في `META_WEBHOOK_VERIFY_TOKEN` داخل `backend/.env`.
   - اشترك في الحقول التالية:
     - `messages` (لرسايل ماسنجر)
     - `feed` (لكومنتات البوستات)

> ملاحظة: بالنسبة للرد على كومنت فيسبوك برسالة خاصة (**Private Reply**)، السيرفر بيستخدم endpoint الرسمي `/{page-id}/messages` مع `recipient: { comment_id }`.

---

## 4. ربط WhatsApp Cloud API
1. من داخل نفس التطبيق في Meta Developers، أضف منتج **WhatsApp**.
2. من **WhatsApp → API Setup**:
   - انسخ `Phone number ID` وضعه في `WA_PHONE_NUMBER_ID`.
   - انسخ `WhatsApp Business Account ID` وضعه في `WA_BUSINESS_ACCOUNT_ID`.
   - أضف رقمك الحقيقي أو استخدم الرقم التجريبي مبدئياً.
   - أنشئ **Permanent System User Token** من Business Settings بصلاحيات `whatsapp_business_messaging` و `whatsapp_business_management` وضعه في `WA_ACCESS_TOKEN`.
3. من **WhatsApp → Configuration → Webhook**:
   - **Callback URL:** `https://YOUR_DOMAIN/webhooks/meta`
   - **Verify Token:** نفس `META_WEBHOOK_VERIFY_TOKEN`.
   - اشترك في الحقل: `messages`.

---

## 5. تفعيل الذكاء الاصطناعي (اللهجة المصرية)
في ملف `backend/.env`:
- لو هتستخدم **Gemini** (ممتاز وسريع في العامية المصرية):
  ```env
  GEMINI_API_KEY=AIza...
  GEMINI_MODEL=gemini-2.5-flash
  ```
- أو لو هتستخدم **OpenAI**:
  ```env
  OPENAI_API_KEY=sk-...
  OPENAI_MODEL=gpt-4o-mini
  ```
- واضبط:
  ```env
  DEMO_MODE=false
  APP_API_KEY=حط_مفتاح_سري_طويل_هنا
  ```

---

## 6. سياسات Meta المهمة (عشان الصفحة والرقم يفضلوا في أمان)
- **نافذة الـ 24 ساعة:** في Messenger و WhatsApp تقدر ترد مجاناً وبشكل حر خلال 24 ساعة من آخر رسالة للعميل.
- **الرد الخاص على الكومنت:** Meta بتسمح برسالة خاصة واحدة رد على كل كومنت خلال 7 أيام من الكومنت، وبعدها لو العميل رد بتتفتح نافذة الـ 24 ساعة.
- **الـ Webhook Verification:** دايماً سيب `META_APP_SECRET` مضبوط في الإنتاج عشان السيرفر يرفض أي طلب مزيف.
- **الحماية:** فعّل `APP_API_KEY` عشان محدش غير تطبيق الموبايل الخاص بيك يقدر يقرأ محادثاتك أو يغيّر إعدادات البوت.

---

## 7. التوسع لأكتر من صفحة أو رقم مستقبلاً
قاعدة البيانات مصممة بجدول `channels` جاهز لأي عدد من صفحات فيسبوك وأرقام واتساب. من تبويب **القنوات** في تطبيق الموبايل اضغط **إضافة قناة** وسجّل الـ `Page ID` أو `Phone Number ID` الجديد.
