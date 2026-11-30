# اتصال به سامانه (app/api/documents/route.ts)

فایل route در بستهٔ شما نبود، پس آن را بازنویسی نکردم. در همان route، بعد از احراز هویت/مالکیت پرونده و **قبل از** `saveEncrypted`، این بلوک را اضافه کنید:

```ts
import { isIdentityCategory, guardIdentityUpload, decideIdentityUpload, IDENTITY_MAX_PIXELS } from '@/lib/identity-upload-guard';
// ...
const bytes = new Uint8Array(await file.arrayBuffer());
if (isIdentityCategory(category)) {
  const g = guardIdentityUpload({ bytes, declaredMime: file.type });
  if (!g.ok) return NextResponse.json({ error: g.message, code: g.code }, { status: 415 });
  // با sharp دوباره‌کدگذاری کنید (حذف EXIF/GPS و payload پنهان) با limitInputPixels: IDENTITY_MAX_PIXELS؛
  // از خروجی دوباره‌کدگذاری‌شده ذخیره کنید، نه فایل خام، و mimeType را برابر g.mime ثبت کنید.
  const v = await decideIdentityUpload(bytes, category /*, classifier OCR شما */);
  if (v.action === 'REJECT') return NextResponse.json({ error: 'نوع مدرک با دستهٔ انتخاب‌شده نمی‌خواند.', code: v.code }, { status: 422 });
  // ACCEPT_PENDING_REVIEW ⇒ status همان PENDING؛ تأیید فقط با کارمند.
}
```
- دسته‌های دیگر (PHOTO، SIGNED_FORM، PAYMENT_RECEIPT، …) عمداً دست‌نخورده‌اند: خدمت‌هایی مثل پاسپورت به `PHOTO` و رسید پرداخت نیاز دارند و ممنوع‌کردنشان کل جریان را می‌شکند.
- موتور تشخیص (`DocumentClassifier`) هنوز وجود ندارد؛ تا ساخته نشود همهٔ عکس‌ها به بررسی دستی کارمند می‌روند (رفتار پیش‌فرض ایمن).
- تست: `tsx --test tests/identity-upload-guard.test.ts`؛ نام آن را به اسکریپت `test` در package.json اضافه کنید.
