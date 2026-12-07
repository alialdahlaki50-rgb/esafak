# إسعافك

منصة لطلب وحجز وتتبع سيارات الإسعاف، بأربع واجهات: **المواطن**، **المركز الصحي**، **طاقم الإسعاف**، و**الإدارة المركزية**. مبنية لتعمل كموقع ويب الآن، ثم كتطبيق Android و iOS من نفس الكود.

| الجزء | التقنية |
|---|---|
| الواجهة | React + TypeScript + Vite |
| قاعدة البيانات والتحديث اللحظي وتسجيل الدخول | Supabase (PostgreSQL + PostGIS + Realtime + Auth) |
| الخرائط والمسارات والبحث عن العناوين | Google Maps (Maps JavaScript, Routes, Places, Geocoding) |
| الاستضافة | Vercel |
| تطبيق الهاتف | Capacitor |

## كيف تعمل

1. **المواطن** يسجّل الدخول برمز يصله، يحدد موقعه (GPS أو البحث أو النقر على الخريطة)، يختار سيارة متاحة، ويرسل الطلب.
2. تُحجز السيارة فورًا، ويصل **إنذار صوتي** إلى المركز وإلى شاشة السيارة معًا.
3. **أول من يقبل** (المركز أو الطاقم) يُسجَّل، والثاني يرى «تم التعامل مع الطلب مسبقًا». هذا مضمون داخل قاعدة البيانات (قفل الصف في دالة `advance_request`) فلا يمكن حدوث قبول مزدوج أو حجز مزدوج حتى لو ضغط الطرفان في نفس اللحظة.
4. **الطاقم** يمر بالمراحل: استلام المهمة ← الانطلاق ← الوصول ← النقل للمستشفى ← الإنهاء، ويشارك هاتفه موقع السيارة الحقيقي (GPS) فيراه المواطن والمركز لحظيًا مع زمن الوصول من Google.
5. إذا لم يُقبل الطلب خلال المهلة (90 ثانية افتراضيًا) تنتهي صلاحيته وتُحرَّر السيارة، ويُصعَّد للإدارة بعد نصف المهلة.
6. بعد المهمة تبقى السيارة «بانتظار تأكيد الجاهزية» حتى يضغط الطاقم «السيارة جاهزة».

---

## خطوات الإعداد (مرة واحدة)

### 1) Supabase: قاعدة البيانات
1. أنشئ مشروعًا جديدًا في [supabase.com](https://supabase.com) (اختر منطقة قريبة مثل Frankfurt).
2. افتح **SQL Editor** ← New query، الصق محتوى الملف `supabase/migrations/20261207000001_init.sql` كاملاً، واضغط **Run**.
3. (اختياري للتجربة) شغّل بنفس الطريقة `supabase/seed.sql` لإضافة مراكز وسيارات تجريبية.
4. من **Project Settings ← API** انسخ: `Project URL` و `anon public key`. (لا تستخدم `service_role` في الواجهة أبدًا.)
5. من **Authentication ← URL Configuration**: ضع في Site URL رابط موقعك على Vercel (بعد الخطوة 3)، وأضفه أيضًا في Redirect URLs.
6. الدخول يعمل برسالة Supabase الافتراضية: يضغط المستخدم **الرابط** داخل الرسالة فيدخل مباشرة. تعديل القالب (رسالة عربية + رمز من 6 أرقام من `supabase/templates/magic_link.html`) متاح فقط بعد ربط SMTP خاص (الخطوة التالية).
   - **مهم:** مزود البريد الافتراضي في Supabase يرسل فقط إلى بريد أعضاء فريق المشروع، وبحد رسالتين في الساعة. للتجربة مع موظفين ومواطنين آخرين يجب ربط SMTP خاص.
7. (مستحسن) من **Database ← Extensions** فعّل `pg_cron` ثم شغّل `supabase/optional/cron.sql` لإنهاء مهلة الطلبات على الخادم حتى لو لم تكن أي لوحة مفتوحة.

#### ربط SMTP مجاني (Resend أو Brevo)
1. أنشئ حسابًا في [resend.com](https://resend.com) (مجاني حتى 3000 رسالة شهريًا) أو [brevo.com](https://www.brevo.com).
2. مع Resend تحتاج نطاقًا (دومين) خاصًا تتحقق منه؛ Brevo يسمح بالإرسال من بريد تتحقق منه بدون نطاق.
3. في Supabase ← **Authentication ← Emails ← SMTP Settings** فعّل Custom SMTP وضع بيانات المزود (Host, Port, User, Password, Sender email).
4. بعدها يصبح تعديل القالب متاحًا، والصق `supabase/templates/magic_link.html`.

### 2) Google Cloud: مفتاح الخرائط
1. في [console.cloud.google.com](https://console.cloud.google.com) أنشئ مشروعًا وفعّل الفوترة (يوجد رصيد مجاني شهري).
2. من **APIs & Services ← Library** فعّل:
   - Maps JavaScript API
   - Routes API (لحساب المسار وزمن الوصول)
   - Places API (New) (للبحث عن العناوين)
   - Geocoding API (لتحويل الموقع إلى عنوان مقروء)
3. من **Credentials ← Create credentials ← API key** أنشئ مفتاحًا، ثم **قيّده**:
   - Application restrictions: *Websites* وأضف `https://YOUR-SITE.vercel.app/*` و `http://localhost:5173/*`
   - API restrictions: الخدمات الأربع أعلاه فقط.
4. (اختياري) من **Map Management** أنشئ Map ID من نوع JavaScript/Vector. بدونه يُستخدم `DEMO_MAP_ID` وهو مناسب للتجربة.

### 3) Vercel: نشر المنصة
1. في [vercel.com](https://vercel.com) اختر **Add New ← Project** واستورد مستودع `esafak` من GitHub.
2. Framework: **Vite** (يُكتشف تلقائيًا). Build: `npm run build`، Output: `dist`.
3. في **Environment Variables** أضف (القيم من الخطوتين 1 و 2):

| الاسم | القيمة |
|---|---|
| `VITE_SUPABASE_URL` | Project URL من Supabase |
| `VITE_SUPABASE_ANON_KEY` | anon public key من Supabase |
| `VITE_GOOGLE_MAPS_API_KEY` | مفتاح Google |
| `VITE_GOOGLE_MAP_ID` | Map ID (أو اتركه) |

4. اضغط **Deploy**. بعد كل تعديل في المتغيرات أعد النشر (Redeploy).

> لا ترسل هذه المفاتيح في أي محادثة أو رسالة، ضعها فقط في إعدادات Vercel.

### 4) أول مدير وتوزيع الأدوار
1. افتح موقعك وسجّل الدخول ببريدك وأكمل اسمك.
2. في Supabase ← SQL Editor شغّل (بعد وضع بريدك):
   ```sql
   update public.profiles set role = 'admin' where email = 'بريدك@example.com';
   ```
3. حدّث الصفحة: تظهر لوحة الإدارة. من تبويب **المراكز والمستشفيات** أضف المواقع الحقيقية، ومن **السيارات** أضف السيارات.
4. كل موظف مركز أو مسعف يسجّل دخوله مرة، ثم تبحث عنه في تبويب **المستخدمون** وتعيّن دوره ومركزه أو سيارته.

---

## التشغيل على جهازك (للمطورين)

```bash
npm install
cp .env.example .env.local   # ضع القيم
npm run dev                  # http://localhost:5173
```

قاعدة بيانات محلية كاملة (تحتاج Docker):
```bash
npx supabase start           # يطبق migrations و seed تلقائيًا
# رسائل الدخول المحلية تظهر في http://127.0.0.1:54324
```

## تطبيق الهاتف (Android / iOS)

الكود جاهز للتغليف بـ Capacitor (`capacitor.config.ts`):
```bash
npm i @capacitor/android @capacitor/ios @capacitor/geolocation
npx cap add android          # يتطلب Android Studio
npx cap add ios              # يتطلب جهاز Mac و Xcode
npm run cap:android          # بناء وفتح المشروع في Android Studio
```
عند الانتقال للتطبيق نضيف: إشعارات Push للإنذار حتى والتطبيق مغلق، وتتبع GPS في الخلفية لهاتف الطاقم، وتقييد مفتاح Google لتطبيقي Android/iOS.

## قبل الإطلاق الفعلي
- [ ] موافقة الجهة الصحية وقائمة المراكز والسيارات والطواقم الحقيقية (واحذف البيانات التجريبية).
- [ ] مزود رسائل SMS للدخول برقم الهاتف: Supabase ← Authentication ← Providers ← Phone، ثم ضع `VITE_ENABLE_PHONE_OTP=true` في Vercel.
- [ ] مزود بريد SMTP خاص.
- [ ] اسم نطاق (دومين) وربطه في Vercel، وتحديثه في Supabase و قيود مفتاح Google.
- [ ] تفعيل `pg_cron` لمهلة الطلبات.
- [ ] خطة Supabase المدفوعة (نسخ احتياطي يومي) عند التشغيل الحقيقي.

## بنية المشروع
```
supabase/migrations/   مخطط قاعدة البيانات + الصلاحيات (RLS) + دوال الحجز والقبول الذري
supabase/seed.sql      بيانات تجريبية
supabase/templates/    قالب رسالة الدخول بالعربي
src/lib/               الاتصال بـ Supabase، التحديث اللحظي، الصلاحيات، الأنواع
src/maps/              مكونات خرائط Google، المسارات، البحث عن العناوين
src/pages/             واجهات المواطن والمركز والطاقم والإدارة
```

### الأمان باختصار
- كل الجداول محمية بـ Row Level Security: المواطن يرى طلباته فقط، المركز يرى طلبات مركزه، الطاقم يرى طلبات سيارته.
- لا يمكن تعديل حالة سيارة أو طلب مباشرة من المتصفح؛ كل تغيير يمر بدالة على الخادم تتحقق من الصلاحية والحالة.
- لا يستطيع المستخدم ترقية دوره بنفسه؛ الأدوار تعيّنها الإدارة فقط.
- حد أقصى 6 طلبات في الساعة لكل حساب، وطلب نشط واحد فقط في نفس الوقت.

> المنصة لا تغني عن رقم الطوارئ الرسمي **122**، وهو ظاهر في كل الصفحات.
