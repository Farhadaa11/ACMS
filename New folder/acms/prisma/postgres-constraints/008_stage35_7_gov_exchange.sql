-- Stage 35.7: GovExchange (idempotent). اجرا روی PostgreSQL پس از prisma migrate/db push.
CREATE TABLE IF NOT EXISTS "GovExchange" (
 "id" TEXT PRIMARY KEY,"system" TEXT NOT NULL,"kind" TEXT NOT NULL,"requestId" TEXT NOT NULL,
 "idempotencyKey" TEXT NOT NULL,"status" TEXT NOT NULL DEFAULT 'PENDING',"attempts" INTEGER NOT NULL DEFAULT 0,
 "trackingId" TEXT,"httpStatus" INTEGER,"errorCode" TEXT,"requestedById" TEXT,"lastAttemptAt" TIMESTAMP(3),
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE UNIQUE INDEX IF NOT EXISTS "GovExchange_idempotencyKey_key" ON "GovExchange"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "GovExchange_requestId_idx" ON "GovExchange"("requestId");
CREATE INDEX IF NOT EXISTS "GovExchange_system_status_idx" ON "GovExchange"("system","status");
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='GovExchange_status_check') THEN
 ALTER TABLE "GovExchange" ADD CONSTRAINT "GovExchange_status_check" CHECK ("status" IN ('PENDING','CONFIRMED','REJECTED','UNCONFIRMED','ERROR')); END IF; END $$;
