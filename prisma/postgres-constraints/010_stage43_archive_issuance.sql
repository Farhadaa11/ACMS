-- Stage 43: بایگانی و صدور. مدل‌ها با prisma db push/migrate ساخته می‌شوند؛ این فایل قیود تکمیلی است.
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='ArchiveRecord_number_check') THEN
 ALTER TABLE "ArchiveRecord" ADD CONSTRAINT "ArchiveRecord_number_check" CHECK (length(btrim("archiveNumber")) >= 2); END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='IssuanceRecord_number_check') THEN
 ALTER TABLE "IssuanceRecord" ADD CONSTRAINT "IssuanceRecord_number_check" CHECK (length(btrim("documentNumber")) >= 2); END IF; END $$;
-- ISSUED بدون رکورد بایگانی ممنوع است (دفاع در عمق؛ منطق اصلی در lib/archive-issuance-core.ts).
CREATE OR REPLACE FUNCTION acms_issuance_requires_archive() RETURNS trigger AS $f$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "ArchiveRecord" WHERE "requestId" = NEW."requestId") THEN
    RAISE EXCEPTION 'ISSUANCE_REQUIRES_ARCHIVE';
  END IF;
  RETURN NEW;
END $f$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS "IssuanceRecord_requires_archive" ON "IssuanceRecord";
CREATE TRIGGER "IssuanceRecord_requires_archive" BEFORE INSERT ON "IssuanceRecord" FOR EACH ROW EXECUTE FUNCTION acms_issuance_requires_archive();
