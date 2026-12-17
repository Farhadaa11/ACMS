-- Stage 38: postal code, invoice line items and family OCR match flags.
ALTER TABLE "ApplicantProfile" ADD COLUMN IF NOT EXISTS "postalCode" TEXT;
ALTER TABLE "Invoice" ADD COLUMN IF NOT EXISTS "lineItems" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "FamilyIdentityDocument" ADD COLUMN IF NOT EXISTS "fatherNameMatch" BOOLEAN;
ALTER TABLE "FamilyIdentityDocument" ADD COLUMN IF NOT EXISTS "birthDateMatch" BOOLEAN;
