ALTER TABLE "User" ADD COLUMN "email" TEXT;
ALTER TABLE "User" ADD COLUMN "emailVerifiedAt" DATETIME;
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
