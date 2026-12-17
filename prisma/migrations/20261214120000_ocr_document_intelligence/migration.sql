-- Document intelligence (PaddleOCR): additive only.
-- New nullable columns + one defaulted status column; existing rows and
-- documents are untouched. Document.ocrData stores sealed JSON (field-crypto
-- CTX.documentOcr); enhancedStoredName references a separate encrypted blob.

ALTER TABLE "Document" ADD COLUMN IF NOT EXISTS "ocrStatus" TEXT NOT NULL DEFAULT 'PENDING';
ALTER TABLE "Document" ADD COLUMN IF NOT EXISTS "ocrData" TEXT;
ALTER TABLE "Document" ADD COLUMN IF NOT EXISTS "enhancedStoredName" TEXT;
ALTER TABLE "Document" ADD COLUMN IF NOT EXISTS "ocrEngine" TEXT;
ALTER TABLE "Document" ADD COLUMN IF NOT EXISTS "ocrProcessedAt" TIMESTAMP(3);

ALTER TABLE "ApplicantIdentityDocument" ADD COLUMN IF NOT EXISTS "enhancedStoredName" TEXT;
ALTER TABLE "ApplicantIdentityDocument" ADD COLUMN IF NOT EXISTS "ocrEngine" TEXT;
ALTER TABLE "ApplicantIdentityDocument" ADD COLUMN IF NOT EXISTS "ocrProcessedAt" TIMESTAMP(3);

ALTER TABLE "FamilyIdentityDocument" ADD COLUMN IF NOT EXISTS "enhancedStoredName" TEXT;
ALTER TABLE "FamilyIdentityDocument" ADD COLUMN IF NOT EXISTS "ocrEngine" TEXT;
ALTER TABLE "FamilyIdentityDocument" ADD COLUMN IF NOT EXISTS "ocrProcessedAt" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "Document_ocrStatus_ocrProcessedAt_idx" ON "Document"("ocrStatus", "ocrProcessedAt");
