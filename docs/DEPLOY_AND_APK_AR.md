# دليل رفع السيرفر على السحابة وربطه بتطبيق الأندرويد

---

## 1. رفع المشروع على GitHub
المشروع جاهز جوه مجلد `social-reply-assistant/` ومعاه `.gitignore` مظبوط (مبيرفعش `node_modules` ولا `.env` ولا ملفات البناء).
```bash
cd social-reply-assistant
git remote add origin https://github.com/YOUR_USERNAME/social-reply-assistant.git
git branch -M main
git push -u origin main
```

---

## 2. استضافة السيرفر (`backend/`) على Render (مجاناً / سريع)
المشروع فيه ملف `render.yaml` جاهز:
1. ادخل على [Render](https://render.com) وسجّل بحساب GitHub.
2. اضغط **New → Blueprint** واختر مستودع `social-reply-assistant`.
3. Render هيقرأ `render.yaml` تلقائياً ويشغّل السيرفر من `backend/Dockerfile`.
4. في **Environment Variables** ضيف القيم الحقيقية لما تكون جاهز للربط الفعلي:
   - `DEMO_MODE`: `false` (سيبها `true` في الأول للتجربة)
   - `GEMINI_API_KEY` أو `OPENAI_API_KEY`
   - `META_APP_SECRET`
   - `FB_PAGE_ID` و `FB_PAGE_ACCESS_TOKEN`
   - `WA_PHONE_NUMBER_ID` و `WA_ACCESS_TOKEN`
5. بعد الرفع هتاخد رابط HTTPS دائم زي:
   `https://social-reply-backend.onrender.com`
6. للتأكد إنه شغال افتح:
   `https://social-reply-backend.onrender.com/health`

*(لو عايز بيانات SQLite تستمر بعد إعادة التشغيل على Render، استخدم **Persistent Disk** مربوط بـ `/app/data` أو انقل لـ Railway / VPS بـ Docker volume.)*

---

## 3. ربط السيرفر بتطبيق الأندرويد بعد تثبيت الـ APK
1. ثبّت ملف `app-release.apk` على موبايلك (لو طلب إذن تثبيت من مصادر غير معروفة وافق عليه).
2. افتح التطبيق ← روح تبويب **القنوات**.
3. في خانة **عنوان السيرفر (URL)** حط رابط السيرفر بتاعك (بدون `/` في الآخر):
   `https://social-reply-backend.onrender.com`
4. لو فعّلت `APP_API_KEY` على السيرفر، حط نفس المفتاح في خانة `APP_API_KEY`.
5. اضغط **حفظ وإعادة الاتصال**.

---

## 4. ربط Meta Webhooks برابط السيرفر السحابي
في لوحة **Meta Developers**:
- **Callback URL:** `https://YOUR_DOMAIN/webhooks/meta`
- **Verify Token:** نفس قيمة `META_WEBHOOK_VERIFY_TOKEN` في إعدادات السيرفر.
- باقي الخطوات بالتفصيل في [META_SETUP_AR.md](./META_SETUP_AR.md).
