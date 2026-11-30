# اجرای هم‌زمان و استقرار

## توسعه: یک دستور
```
npm run dev
```
1. وب (`web/`، پورت ۳۰۰۰) بالا می‌آید و تا سالم‌شدن `/api/mobile/health` صبر می‌شود (اپ قبل از آن شروع نمی‌شود).
2. `adb reverse tcp:3000 tcp:3000` اجرا می‌شود تا اپ با `http://localhost:3000` به وب برسد (اپ http را فقط برای localhost می‌پذیرد؛ قانون HTTPS شل نشده است). گوشی واقعی: USB debugging روشن و وصل باشد.
3. Expo با `EXPO_PUBLIC_ACMS_API_URL=http://localhost:3000` روی اندروید شروع می‌شود.
4. `Ctrl+C` هر دو را (با همهٔ فرزندان) می‌بندد؛ اگر یکی بمیرد دیگری هم بسته می‌شود.
تنظیم: `ACMS_WEB_CMD`، `ACMS_APP_CMD`، `ACMS_WEB_PORT`، `ACMS_WEB_DIR`، `ACMS_APP_DIR`.

## سرور (production)
روی سرور فقط **سامانهٔ وب + دیتابیس + TLS** اجرا می‌شود. اپ اندروید روی گوشی کاربر نصب می‌شود و باید با آدرس همین سرور ساخته شود:
```
cp .env.example .env        # مقادیر را پر کنید (MOBILE_TOKEN_PEPPER ≥ ۳۲ نویسه)
npm run deploy:up           # db + web (migrate خودکار) + caddy (TLS خودکار)
npm run verify:deploy -- https://$ACMS_DOMAIN    # باید ALL OK بدهد
# سپس اپ:
cd android-app
eas env:create --name EXPO_PUBLIC_ACMS_API_URL --value https://$ACMS_DOMAIN --environment preview     # و production
eas build -p android --profile preview      # APK؛ برای انتشار: --profile production (AAB)
```
«هر دو اوکی» یعنی: `verify:deploy` سبز **و** اپِ ساخته‌شده با همان URL روی دستگاه واقعی وارد شود. بخش دوم را فقط خودتان با دستگاه می‌توانید ببینید.

## تست‌ها
`npm test` = تست اپ + تست ماژول بک‌اند + تست همین اسکریپت‌ها.

## تأییدنشده
- `web/` خالی است؛ سامانهٔ اصلی ACMS و ادغام ماژول (DESIGN.md) هنوز انجام نشده.
- `docker-compose.yml`/`Caddyfile` اجرا نشده‌اند (docker و دامنه در این محیط نبود). فرض شده `web/Dockerfile` با خروجی Next `standalone` دارید و `node server.js` ورودی است.
- `verify:deploy` مسیرهای موبایل، هدرها و رد Bearer ساختگی را می‌سنجد؛ ورود واقعی با حساب کاربر را نمی‌سنجد (به حساب تست نیاز دارد).
