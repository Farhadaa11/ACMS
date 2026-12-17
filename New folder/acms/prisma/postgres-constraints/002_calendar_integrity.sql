-- ACMS — پشتوانهٔ دیتابیسی برای رزرو نوبت (PostgreSQL فقط). افزایشی و تکرارپذیر؛ هیچ دادهای حذف نمی‌کند.
-- اجرا: فقط روی Staging، پس از baseline و 001_calendar_uniqueness.sql:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/postgres-constraints/002_calendar_integrity.sql
-- وضعیت آزمون: این فایل هنوز روی PostgreSQL واقعی اجرا و آزمایش نشده است (فاز B).
--
-- سه لایه (لایهٔ برنامه، یعنی تراکنش Serializable در lib/appointments-book.ts، حفظ می‌شود و این‌ها فقط پشتوانه‌اند):
--  1) یک کاربر برای یک بازه فقط یک رزرو فعال داشته باشد.
--  2) جمع رزروهای فعال یک بازه هرگز از capacity بیشتر نشود (قفل ردیف بازه + شمارش).
--  3) ساخت بازهٔ جدید در روز تعطیل (سراسری یا همان شعبه) رد شود.
-- سیاست موجود حفظ شده است: ثبت تعطیلی، نوبت‌ها و بازه‌های قبلی را لغو یا مسدود نمی‌کند (app/api/admin/holidays/route.ts).
-- مسابقهٔ «ساخت بازه» و «ثبت تعطیلی» هم‌زمان، همان وضعیت «تعطیلی پس از بازه» است که از قبل مجاز بود؛ پس قفل اضافه لازم نیست.

BEGIN;

-- 0) پیش‌بررسی داده: اگر داده‌ٔ ناسازگار باشد با پیام روشن متوقف می‌شود و چیزی تغییر نمی‌کند.
DO $$
DECLARE n_dup int; n_over int;
BEGIN
  SELECT count(*) INTO n_dup FROM (
    SELECT 1 FROM "Appointment" WHERE status = 'BOOKED' GROUP BY "slotId", "userId" HAVING count(*) > 1
  ) t;
  SELECT count(*) INTO n_over FROM (
    SELECT 1 FROM "Appointment" a JOIN "AppointmentSlot" s ON s.id = a."slotId"
    WHERE a.status = 'BOOKED' GROUP BY s.id, s.capacity HAVING count(*) > s.capacity
  ) t;
  IF n_dup + n_over > 0 THEN
    RAISE EXCEPTION 'داده ناسازگار: رزرو-تکراری-کاربر=%, بازه-بیش-از-ظرفیت=% — ابتدا دستی بررسی کنید.', n_dup, n_over;
  END IF;
END $$;

-- 1) یک رزرو فعال برای هر (بازه، کاربر).
CREATE UNIQUE INDEX IF NOT EXISTS "Appointment_booked_slot_user_key"
  ON "Appointment" ("slotId", "userId") WHERE status = 'BOOKED';

-- 2) سقف ظرفیت. قفل ردیف بازه، رزروهای هم‌زمان همان بازه را پشت‌سرهم می‌کند.
--    زیر Serializable، تداخل به‌صورت خطای 40001 برمی‌گردد و withSerializableRetry آن را تکرار می‌کند.
CREATE OR REPLACE FUNCTION acms_enforce_slot_capacity() RETURNS trigger AS $fn$
DECLARE cap int; booked int;
BEGIN
  IF NEW.status <> 'BOOKED' THEN RETURN NEW; END IF;
  SELECT capacity INTO cap FROM "AppointmentSlot" WHERE id = NEW."slotId" FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'بازهٔ نوبت یافت نشد' USING ERRCODE = '23503';
  END IF;
  SELECT count(*) INTO booked FROM "Appointment"
    WHERE "slotId" = NEW."slotId" AND status = 'BOOKED' AND id <> NEW.id;
  IF booked >= cap THEN
    RAISE EXCEPTION 'ظرفیت بازهٔ نوبت تکمیل است' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$fn$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS acms_appointment_capacity ON "Appointment";
CREATE TRIGGER acms_appointment_capacity
  BEFORE INSERT OR UPDATE OF status, "slotId" ON "Appointment"
  FOR EACH ROW EXECUTE FUNCTION acms_enforce_slot_capacity();

-- 3) ساخت بازه در روز تعطیل رد شود (تعطیلی = بازهٔ [startsAt, endsAt) در UTC؛ همان منطق isHolidayAt).
CREATE OR REPLACE FUNCTION acms_reject_slot_on_holiday() RETURNS trigger AS $fn$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "ConsulateHoliday" h
    WHERE (h."consulateId" IS NULL OR h."consulateId" = NEW."consulateId")
      AND h."startsAt" <= NEW."startsAt" AND h."endsAt" > NEW."startsAt"
  ) THEN
    RAISE EXCEPTION 'ساخت بازهٔ نوبت در روز تعطیل مجاز نیست' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END
$fn$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS acms_slot_not_on_holiday ON "AppointmentSlot";
CREATE TRIGGER acms_slot_not_on_holiday
  BEFORE INSERT ON "AppointmentSlot"
  FOR EACH ROW EXECUTE FUNCTION acms_reject_slot_on_holiday();

COMMIT;
