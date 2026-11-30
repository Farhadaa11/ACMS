CREATE TABLE "MobileDevice" (
  "id" TEXT PRIMARY KEY, "userId" TEXT NOT NULL, "label" TEXT NOT NULL DEFAULT '', "platform" TEXT NOT NULL DEFAULT '',
  "appVersion" TEXT NOT NULL DEFAULT '', "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "revokedAt" TIMESTAMP(3));
CREATE INDEX "MobileDevice_userId_idx" ON "MobileDevice"("userId");
CREATE TABLE "MobileSession" (
  "id" TEXT PRIMARY KEY, "userId" TEXT NOT NULL, "deviceId" TEXT NOT NULL, "familyId" TEXT NOT NULL,
  "refreshHash" TEXT NOT NULL, "accessHash" TEXT NOT NULL,
  "accessExpiresAt" TIMESTAMP(3) NOT NULL, "idleExpiresAt" TIMESTAMP(3) NOT NULL, "absoluteExpiresAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "lastUsedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "rotatedAt" TIMESTAMP(3), "revokedAt" TIMESTAMP(3), "revokedReason" TEXT, "ipHash" TEXT NOT NULL, "userAgent" TEXT NOT NULL);
CREATE UNIQUE INDEX "MobileSession_refreshHash_key" ON "MobileSession"("refreshHash");
CREATE UNIQUE INDEX "MobileSession_accessHash_key" ON "MobileSession"("accessHash");
CREATE INDEX "MobileSession_userId_idx" ON "MobileSession"("userId");
CREATE INDEX "MobileSession_familyId_idx" ON "MobileSession"("familyId");
CREATE INDEX "MobileSession_absoluteExpiresAt_idx" ON "MobileSession"("absoluteExpiresAt");
CREATE TABLE "MobileMfaChallenge" (
  "idHash" TEXT PRIMARY KEY, "userId" TEXT NOT NULL, "deviceId" TEXT NOT NULL, "deviceLabel" TEXT NOT NULL DEFAULT '',
  "platform" TEXT NOT NULL DEFAULT '', "appVersion" TEXT NOT NULL DEFAULT '', "ipHash" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL, "attempts" INTEGER NOT NULL DEFAULT 0);
CREATE INDEX "MobileMfaChallenge_expiresAt_idx" ON "MobileMfaChallenge"("expiresAt");
