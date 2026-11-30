# شروع کار با ACMS یکپارچه

## ساختار
- وب اصلی: ریشه پروژه (`app/`, `lib/`, `prisma/`, `components/`)
- اپ Android: `android-app/`
- موتورهای مستقل: `core-engines/`
- احراز موبایل و الگوی آپلود: `integration-staging/`
- پچ قدیمی فرم رسمی و اسناد تاریخی: `integration-reference/`

## اجرای محلی وب با SQLite در Windows PowerShell
از ریشه پروژه:

```powershell
Copy-Item .env.sqlite.example .env
npm install
npm run setup:sqlite
npm run dev
```

سپس `http://localhost:3000` را باز کنید.

این حالت فقط برای توسعه/آزمایش است. از داده واقعی شهروندان استفاده نکنید. اگر `.env` موجود دارید، قبل از جایگزینی از آن پشتیبان بگیرید.

## اجرای تست‌های جداگانه
```powershell
# تست‌های وب اصلی
npm test

# تست‌های منطق اپ موبایل
npm run test:mobile:app

# تست هسته احراز موبایل (نیازمند وابستگی‌های ریشه)
npm run test:mobile:backend

# تست موتورهای مستقل
npm run test:core-engines
```

برای اجرای مجموعه یک‌جا:
```powershell
npm run test:workspace
```

این فرمان فقط وقتی قابل اتکاست که وابستگی‌های ریشه و اپ نصب شده باشند؛ شکست هر زیرمجموعه باید جداگانه بررسی شود.

## اجرای اپ Android
در ترمینال جدا:
```powershell
cd android-app
Copy-Item .env.example .env
# مقدار EXPO_PUBLIC_ACMS_API_URL را در .env روی آدرس سرور توسعه خود تنظیم کنید.
npm install
npm run typecheck
npm run test:all
npm start
```

اپ موبایل هنوز احراز هویت Bearer را به Backend وب متصل‌شده ندارد؛ تا تکمیل مراحل `INTEGRATION-STATUS-FA.md`، آن را برای حساب‌ها یا مدارک واقعی فعال نکنید.

## اسناد کلیدی
- `UNIFIED-ARCHITECTURE-FA.md` — معماری و مرز ماژول‌ها
- `INTEGRATION-STATUS-FA.md` — وضعیت واقعی و کارهای باقی‌مانده
- `STAGE-48-OFFICIAL-FORMS-INTEGRATION_FA.md` — وضعیت فرم رسمی
- `FACE-STUCK-FIX-FA.md` — اصلاح مرحله چهره
- `STAGE-51-REPORT_FA.md` — وضعیت مهاجرت PostgreSQL
