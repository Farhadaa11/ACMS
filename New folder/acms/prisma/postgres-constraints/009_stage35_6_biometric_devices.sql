-- Stage 35.6: BiometricDevice و ستون‌های منبع بازهٔ نوبت (idempotent). پس از prisma migrate/db push اجرا شود.
CREATE TABLE IF NOT EXISTS "BiometricDevice" ("id" TEXT PRIMARY KEY,"consulateId" TEXT NOT NULL,"name" TEXT NOT NULL,"serial" TEXT,
 "status" TEXT NOT NULL DEFAULT 'OPERATIONAL',"active" BOOLEAN NOT NULL DEFAULT true,"note" TEXT,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE UNIQUE INDEX IF NOT EXISTS "BiometricDevice_consulateId_name_key" ON "BiometricDevice"("consulateId","name");
CREATE INDEX IF NOT EXISTS "BiometricDevice_consulateId_status_idx" ON "BiometricDevice"("consulateId","status");
ALTER TABLE "AppointmentSlot" ADD COLUMN IF NOT EXISTS "deviceId" TEXT;
CREATE INDEX IF NOT EXISTS "AppointmentSlot_deviceId_startsAt_idx" ON "AppointmentSlot"("deviceId","startsAt");
CREATE INDEX IF NOT EXISTS "AppointmentSlot_employeeId_startsAt_idx" ON "AppointmentSlot"("employeeId","startsAt");
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='BiometricDevice_status_check') THEN
 ALTER TABLE "BiometricDevice" ADD CONSTRAINT "BiometricDevice_status_check" CHECK ("status" IN ('OPERATIONAL','MAINTENANCE','OUT_OF_SERVICE')); END IF; END $$;
