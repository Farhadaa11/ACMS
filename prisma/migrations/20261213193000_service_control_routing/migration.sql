-- Service availability control, maintenance/scheduling and centralized routing.
-- Additive only: new columns with defaults; existing rows and applications are untouched.
-- Legacy ConsularRequest rows keep processingConsulateId = NULL (staff scope falls back to consulateId).

ALTER TABLE "Service" ADD COLUMN "unavailableMessage" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Service" ADD COLUMN "centralized" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Service" ADD COLUMN "centralConsulateId" TEXT;
ALTER TABLE "Service" ADD COLUMN "activateAt" TIMESTAMP(3);
ALTER TABLE "Service" ADD COLUMN "deactivateAt" TIMESTAMP(3);

ALTER TABLE "ConsularRequest" ADD COLUMN "processingConsulateId" TEXT;
CREATE INDEX "ConsularRequest_processingConsulateId_status_createdAt_idx" ON "ConsularRequest"("processingConsulateId", "status", "createdAt");

-- Initial centralized-routing configuration: Special Identity Confirmation is processed
-- centrally in Mashhad (matches lib/consular-units-core.ts DEFAULT_APPOINTMENT_ROUTES).
-- Config-driven: the destination is stored on the service row, never hardcoded in logic.
UPDATE "Service"
SET "centralized" = true,
    "centralConsulateId" = (SELECT "id" FROM "Consulate" WHERE "code" = 'MHD' LIMIT 1)
WHERE "code" = 'IDENTITY_VERIFY_SPECIAL'
  AND EXISTS (SELECT 1 FROM "Consulate" WHERE "code" = 'MHD');
