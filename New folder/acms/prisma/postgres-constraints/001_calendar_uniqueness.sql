-- ACMS — قیدهای یکتایی تقویم/نوبت‌دهی (PostgreSQL فقط). افزایشی و تکرارپذیر؛ هیچ داده‌ای حذف نمی‌کند.
-- اجرا: فقط روی Staging، بعد از اعمال baseline:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/postgres-constraints/001_calendar_uniqueness.sql
-- اگر داده‌ٔ تکراری وجود داشته باشد، پیش از ساخت ایندکس با پیام روشن متوقف می‌شود (چیزی تغییر نمی‌کند).
-- Prisma این ایندکس‌های جزئی (partial) را در schema.prisma نمی‌تواند بیان کند؛ پس از اجرا `prisma migrate diff` ممکن است آن‌ها را «drift» نشان دهد.

BEGIN;

DO $$
DECLARE n_global int; n_branch int; n_slot int;
BEGIN
  SELECT count(*) INTO n_global FROM (SELECT 1 FROM "ConsulateHoliday" WHERE "consulateId" IS NULL GROUP BY "startsAt" HAVING count(*) > 1) t;
  SELECT count(*) INTO n_branch FROM (SELECT 1 FROM "ConsulateHoliday" WHERE "consulateId" IS NOT NULL GROUP BY "consulateId","startsAt" HAVING count(*) > 1) t;
  SELECT count(*) INTO n_slot FROM (SELECT 1 FROM "AppointmentSlot" GROUP BY "consulateId", COALESCE("serviceId",''), COALESCE("employeeId",''), "startsAt" HAVING count(*) > 1) t;
  IF n_global + n_branch + n_slot > 0 THEN
    RAISE EXCEPTION 'داده تکراری: holidays-global=%, holidays-branch=%, slots=% — ابتدا دستی بررسی و یکی‌سازی کنید.', n_global, n_branch, n_slot;
  END IF;
END $$;

-- تعطیلی سراسری (consulateId = NULL): در یکتایی معمولی NULLها متمایز حساب می‌شوند، پس ایندکس جزئی لازم است.
CREATE UNIQUE INDEX IF NOT EXISTS "ConsulateHoliday_global_startsAt_key"
  ON "ConsulateHoliday" ("startsAt") WHERE "consulateId" IS NULL;

-- تعطیلی شعبه‌ای.
CREATE UNIQUE INDEX IF NOT EXISTS "ConsulateHoliday_consulateId_startsAt_key"
  ON "ConsulateHoliday" ("consulateId", "startsAt") WHERE "consulateId" IS NOT NULL;

-- بازهٔ نوبت: شعبه + خدمت (NULL = عمومی) + کارمند (NULL = بدون کارمند) + شروع.
CREATE UNIQUE INDEX IF NOT EXISTS "AppointmentSlot_unique_window_key"
  ON "AppointmentSlot" ("consulateId", COALESCE("serviceId",''), COALESCE("employeeId",''), "startsAt");

COMMIT;
