# استقرار ACMS پشت Cloudflare (رایگان) — Docker + Cloudflare Tunnel

## چرا این روش و نه «Workers Builds»؟
ACMS یک برنامهٔ Node.js کامل است (Prisma/PostgreSQL، `sharp`، ClamAV روی TCP، فایل‌سیستم، پردازش PDF/چهره). Cloudflare Workers هیچ‌کدام را بدون بازنویسی پشتیبانی نمی‌کند. خطای شما (`DATABASE_URL`) فقط اولین مانع بود؛ حتی با رفع همه، اپ روی Worker اجرا نمی‌شد. Dockerfile پروژه از قبل برای همین مسیر آماده است (مقادیر «فقط برای بیلد» دارد). در این روش Cloudflare جلوی سرور شما می‌نشیند: HTTPS، CDN، WAF و بدون باز کردن هیچ پورت ورودی.

```
گوشی/مرورگر ─HTTPS─► Cloudflare ─Tunnel─► cloudflared ─► app:3000 ─► PostgreSQL(TLS) + ClamAV
```

## پیش‌نیاز
1. یک سرور لینوکس با Docker Compose v2 و حداقل ۴ گیگ رم (ClamAV و Next سنگین‌اند). رایگان: Oracle Cloud «Always Free» (ماشین ARM)، یا رایانهٔ شخصی.
2. یک دامنه در حساب Cloudflare شما (پلن رایگان کافی است). بدون دامنه فقط «Quick Tunnel» با آدرس تصادفی ممکن است که با هر راه‌اندازی عوض می‌شود و `APP_URL` را خراب می‌کند؛ فقط برای آزمایش کوتاه.

## مراحل
**۱. غیرفعال‌کردن Workers Builds:** در Cloudflare → Workers & Pages → `acms-unified` → Settings → Build → Disconnect (یا خود Worker را حذف کنید). این سرویس هر Push را بیلد می‌کند و همین خطای قرمز را تکرار می‌کند.

**۲. پروژه را روی سرور بگذارید** (فایل ZIP را باز کنید یا Git clone).

**۳. ساخت رمزها** (تصادفی، مستقل و ۰۶۰۰؛ چیزی در ترمینال چاپ نمی‌شود):
```
node scripts/generate-secrets.mjs --app-url https://دامنهٔ-شما
```
`.env.production` و `.env` ساخته می‌شوند. هرگز آن‌ها را در Git یا چت نگذارید.

**۴. ساخت Tunnel:** Cloudflare Zero Trust → Networks → Tunnels → Create (نوع Cloudflared) → توکن را کپی و در `.env` جلوی `TUNNEL_TOKEN=` بگذارید. در Public Hostname: دامنهٔ شما ← Service: `http://app:3000`.

**۵. اجرا:**
```
docker compose -f compose.yaml -f compose.cloudflare.yaml up -d --build
```
بار اول چند دقیقه طول می‌کشد (بیلد + دانلود پایگاه ClamAV).

**۶. مهاجرت دیتابیس** (طبق runbook پروژه هرگز خودکار نیست):
```
docker compose -f compose.yaml -f compose.cloudflare.yaml --profile tools run --rm migrate
```

**۷. ساخت اولین مدیر.** seed دمو در production عمداً غیرفعال است، پس این اسکریپت لازم است. رمز را با `-e` بدهید تا در فایل نماند:
```
docker compose -f compose.yaml -f compose.cloudflare.yaml --profile tools run --rm \
  -e ADMIN_USERNAME=نام-دلخواه -e ADMIN_PASSWORD='رمز-قوی-۱۴+نویسه' -e ADMIN_FULL_NAME='نام کامل' admin
```
فقط وقتی هیچ SUPER_ADMIN وجود ندارد کار می‌کند و رمز موقت است (باید در اولین ورود عوض شود).

**۸. بررسی:** `https://دامنهٔ-شما/api/health` باید پاسخ سالم بدهد.

## ساخت APK
در `android-app/.env`: `EXPO_PUBLIC_ACMS_API_URL=https://دامنهٔ-شما` سپس `npm ci && npm run build:android:preview` (نیاز به حساب رایگان Expo/EAS؛ سقف بیلد رایگان ماهانه دارد).

## چه چیزی تست شده و چه چیزی نه
- تست‌شده (خودکار): تولیدکنندهٔ رمز؛ خروجی آن از **اعتبارسنج واقعی** پروژه بدون تغییر رد می‌شود؛ اعتبارسنجی ورودی اسکریپت مدیر اول؛ ساختار compose.
- **اجرا نشده**: Docker/Compose، Tunnel، مهاجرت، ساخت مدیر روی دیتابیس واقعی (این محیط Docker و اینترنت ندارد). اگر مرحله‌ای خطا داد، متن خطا را بفرستید.
- **ورود از اپ اندروید هنوز کار نمی‌کند**: مسیرهای `/api/mobile/auth/*` در `integration-staging/` هستند و به وب وصل نشده‌اند. وب‌سایت و پنل‌ها کار می‌کنند، اندروید تا اتصال آن‌ها (مهاجرت جدول‌ها + پل `getSession()` طبق `DESIGN.md`) به سرور وصل نمی‌شود.
