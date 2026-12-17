-- ACMS Stage 29 — کلید خارجی Payment.invoiceId → Invoice.id (PostgreSQL فقط). افزایشی و تکرارپذیر؛ هیچ داده‌ای حذف یا تغییر نمی‌کند.
-- پیش‌نیاز: جدول‌ها ساخته شده باشند. اگر `prisma db push` روی دیتابیس تازه اجرا شده باشد، این قید از قبل با همین نام وجود دارد و این فایل هیچ کاری نمی‌کند.
-- برای دیتابیس‌های موجود: قید با NOT VALID اضافه می‌شود (ردیف‌های قدیمی بررسی نمی‌شوند؛ ردیف‌های جدید بررسی می‌شوند).
-- ابتدا یتیم‌ها را بسنجید (باید ۰ باشد)، سپس VALIDATE را دستی اجرا کنید:
--   SELECT count(*) FROM "Payment" p WHERE p."invoiceId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "Invoice" i WHERE i."id" = p."invoiceId");
--   ALTER TABLE "Payment" VALIDATE CONSTRAINT "Payment_invoiceId_fkey";
-- اجرا فقط روی Staging:  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/postgres-constraints/005_payment_invoice_fk.sql
-- وضعیت: NOT VERIFIED — روی PostgreSQL واقعی اجرا نشده است.
BEGIN;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='Payment_invoiceId_fkey') THEN
    ALTER TABLE "Payment" ADD CONSTRAINT "Payment_invoiceId_fkey"
      FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE NOT VALID;
  END IF;
END $$;
COMMIT;
