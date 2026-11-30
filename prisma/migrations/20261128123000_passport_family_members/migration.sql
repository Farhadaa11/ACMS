CREATE TABLE "PassportFamilyMemberApplication" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "requestId" TEXT NOT NULL,
  "fullName" TEXT NOT NULL,
  "relationship" TEXT NOT NULL,
  "fatherName" TEXT,
  "grandfatherName" TEXT,
  "dateOfBirth" TEXT,
  "residenceDocumentType" TEXT,
  "residenceDocumentNumber" TEXT,
  "residenceValidUntil" TEXT,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "reviewNote" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL,
  CONSTRAINT "PassportFamilyMemberApplication_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "ConsularRequest" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "PassportFamilyMemberApplication_requestId_status_idx" ON "PassportFamilyMemberApplication"("requestId", "status");
