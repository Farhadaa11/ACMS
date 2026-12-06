ALTER TABLE "ConsularRequest"
  ADD COLUMN IF NOT EXISTS "clientSubmissionId" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "ConsularRequest_userId_clientSubmissionId_key"
  ON "ConsularRequest"("userId", "clientSubmissionId");
