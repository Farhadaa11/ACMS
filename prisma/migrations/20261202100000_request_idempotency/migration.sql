ALTER TABLE "ConsularRequest" ADD COLUMN "clientSubmissionId" TEXT;
CREATE UNIQUE INDEX "ConsularRequest_userId_clientSubmissionId_key"
ON "ConsularRequest"("userId", "clientSubmissionId");
