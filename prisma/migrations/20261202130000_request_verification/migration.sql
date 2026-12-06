-- Cross-provider types: TIMESTAMP(3), TEXT, and DOUBLE PRECISION are accepted by PostgreSQL and SQLite.
CREATE TABLE "VerificationSession" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "requestId" TEXT,
  "serviceId" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'STARTED',
  "consentAt" TIMESTAMP(3) NOT NULL,
  "consentVersion" TEXT NOT NULL,
  "challengeVersion" INTEGER NOT NULL DEFAULT 0,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "consumedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "VerificationSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "VerificationSession_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "ConsularRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "VerificationSession_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "VerificationSession_userId_status_expiresAt_idx" ON "VerificationSession"("userId", "status", "expiresAt");
CREATE INDEX "VerificationSession_requestId_idx" ON "VerificationSession"("requestId");
CREATE INDEX "VerificationSession_serviceId_idx" ON "VerificationSession"("serviceId");

CREATE TABLE "FaceCheck" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "sessionId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "requestId" TEXT,
  "challengeHash" TEXT NOT NULL,
  "prompt" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "score" DOUBLE PRECISION,
  "providerName" TEXT,
  "mediaRef" TEXT,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "consumedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "FaceCheck_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "VerificationSession"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "FaceCheck_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "FaceCheck_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "ConsularRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "FaceCheck_challengeHash_key" ON "FaceCheck"("challengeHash");
CREATE INDEX "FaceCheck_sessionId_status_idx" ON "FaceCheck"("sessionId", "status");
CREATE INDEX "FaceCheck_userId_createdAt_idx" ON "FaceCheck"("userId", "createdAt");
CREATE INDEX "FaceCheck_requestId_idx" ON "FaceCheck"("requestId");
CREATE INDEX "FaceCheck_expiresAt_idx" ON "FaceCheck"("expiresAt");

CREATE TABLE "VoiceCheck" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "sessionId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "requestId" TEXT,
  "challengeHash" TEXT NOT NULL,
  "prompt" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "score" DOUBLE PRECISION,
  "providerName" TEXT,
  "mediaRef" TEXT,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "consumedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "VoiceCheck_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "VerificationSession"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "VoiceCheck_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "VoiceCheck_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "ConsularRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "VoiceCheck_challengeHash_key" ON "VoiceCheck"("challengeHash");
CREATE INDEX "VoiceCheck_sessionId_status_idx" ON "VoiceCheck"("sessionId", "status");
CREATE INDEX "VoiceCheck_userId_createdAt_idx" ON "VoiceCheck"("userId", "createdAt");
CREATE INDEX "VoiceCheck_requestId_idx" ON "VoiceCheck"("requestId");
CREATE INDEX "VoiceCheck_expiresAt_idx" ON "VoiceCheck"("expiresAt");
