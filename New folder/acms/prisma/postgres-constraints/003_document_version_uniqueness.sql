-- ACMS — یکتایی نسخهٔ مدرک (PostgreSQL فقط)، پشتیبان ACMS-004. افزایشی و تکرارپذیر؛ هیچ داده‌ای حذف یا بازنویسی نمی‌کند.
-- اجرا: فقط روی Staging، بعد از اعمال baseline:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/postgres-constraints/003_document_version_uniqueness.sql
-- اگر داده‌ٔ تکراری وجود داشته باشد، پیش از ساخت ایندکس با پیام روشن متوقف می‌شود (چیزی تغییر نمی‌کند).
-- کد برنامه (lib/document-version.ts) بدون این قید هم با تراکنش Serializable امن است؛ این قید لایهٔ دوم دفاع است.
-- این قید عمداً در schema.prisma نیامده: روی دادهٔ موجود ممکن است شکست بخورد و باید پس از بررسی دستی اعمال شود.

BEGIN;

DO $$
DECLARE n_dup int;
BEGIN
  SELECT count(*) INTO n_dup FROM (
    SELECT 1 FROM "Document" GROUP BY "requestId", "category", "version" HAVING count(*) > 1
  ) t;
  IF n_dup > 0 THEN
    RAISE EXCEPTION 'نسخهٔ تکراری مدرک: % گروه (requestId, category, version) — ابتدا دستی بررسی و یکی‌سازی کنید.', n_dup;
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "Document_requestId_category_version_key"
  ON "Document" ("requestId", "category", "version");

COMMIT;
