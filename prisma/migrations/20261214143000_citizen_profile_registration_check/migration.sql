-- Citizen profile completion + registration-time identity check: additive only.
-- All new columns are nullable; existing profiles/documents are untouched.
-- registrationIdentityCheckStatus records the OCR comparison outcome at
-- registration time only (MATCHED | MISMATCH | MANUAL_REVIEW_REQUIRED);
-- it is NOT an identity approval and is never re-run per consular application.

ALTER TABLE "ApplicantProfile" ADD COLUMN IF NOT EXISTS "grandfatherName" TEXT;
ALTER TABLE "ApplicantProfile" ADD COLUMN IF NOT EXISTS "placeOfBirth" TEXT;
ALTER TABLE "ApplicantProfile" ADD COLUMN IF NOT EXISTS "secondaryPhone" TEXT;
ALTER TABLE "ApplicantProfile" ADD COLUMN IF NOT EXISTS "addressProvince" TEXT;
ALTER TABLE "ApplicantProfile" ADD COLUMN IF NOT EXISTS "addressDistrict" TEXT;
ALTER TABLE "ApplicantProfile" ADD COLUMN IF NOT EXISTS "addressNeighborhood" TEXT;
ALTER TABLE "ApplicantProfile" ADD COLUMN IF NOT EXISTS "addressStreet" TEXT;
ALTER TABLE "ApplicantProfile" ADD COLUMN IF NOT EXISTS "addressAlley" TEXT;
ALTER TABLE "ApplicantProfile" ADD COLUMN IF NOT EXISTS "addressHouseNumber" TEXT;
ALTER TABLE "ApplicantProfile" ADD COLUMN IF NOT EXISTS "deliveryInstructions" TEXT;
ALTER TABLE "ApplicantProfile" ADD COLUMN IF NOT EXISTS "deliveryAddress" TEXT;
ALTER TABLE "ApplicantProfile" ADD COLUMN IF NOT EXISTS "deliveryRecipientName" TEXT;
ALTER TABLE "ApplicantProfile" ADD COLUMN IF NOT EXISTS "deliveryRecipientPhone" TEXT;
ALTER TABLE "ApplicantProfile" ADD COLUMN IF NOT EXISTS "registrationIdentityCheckAt" TIMESTAMP(3);
ALTER TABLE "ApplicantProfile" ADD COLUMN IF NOT EXISTS "registrationIdentityCheckStatus" TEXT;
