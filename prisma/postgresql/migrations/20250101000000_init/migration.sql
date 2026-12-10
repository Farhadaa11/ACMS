-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "username" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'CITIZEN',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "failedLogins" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMP(3),
    "lastLoginAt" TIMESTAMP(3),
    "phone" TEXT,
    "phoneVerifiedAt" TIMESTAMP(3),
    "email" TEXT,
    "emailVerifiedAt" TIMESTAMP(3),
    "departmentId" TEXT,
    "employeeNo" TEXT,
    "jobTitle" TEXT,
    "consulateId" TEXT,
    "preferredLanguage" TEXT NOT NULL DEFAULT 'fa',
    "permissions" TEXT NOT NULL DEFAULT '',
    "sessionVersion" INTEGER NOT NULL DEFAULT 0,
    "faceReviewStatus" TEXT,
    "faceReviewAt" TIMESTAMP(3),
    "faceReviewReason" TEXT,
    "mustChangePassword" BOOLEAN NOT NULL DEFAULT false,
    "tempPasswordExpiresAt" TIMESTAMP(3),
    "mfaSecret" TEXT,
    "mfaEnabledAt" TIMESTAMP(3),
    "mfaLastStep" INTEGER,
    "maxActiveCases" INTEGER NOT NULL DEFAULT 25,
    "skills" TEXT NOT NULL DEFAULT '',
    "mfaRecovery" TEXT NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Service" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "fee" INTEGER NOT NULL DEFAULT 0,
    "estimatedDays" INTEGER NOT NULL DEFAULT 7,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "requirements" TEXT NOT NULL DEFAULT '',
    "departmentId" TEXT,
    "formSchema" TEXT NOT NULL DEFAULT '[]',
    "audience" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Service_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConsularRequest" (
    "id" TEXT NOT NULL,
    "trackingCode" TEXT NOT NULL,
    "applicantName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "nationalId" TEXT,
    "notes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'SUBMITTED',
    "paymentStatus" TEXT NOT NULL DEFAULT 'UNPAID',
    "paymentReference" TEXT,
    "serviceId" TEXT NOT NULL,
    "userId" TEXT,
    "clientSubmissionId" TEXT,
    "assignedOffice" TEXT NOT NULL DEFAULT 'تهران',
    "consulateId" TEXT,
    "formData" TEXT NOT NULL DEFAULT '{}',
    "identityReview" TEXT NOT NULL DEFAULT 'NONE',
    "identityReviewBy" TEXT,
    "identityReviewAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "slaAlertedAt" TIMESTAMP(3),

    CONSTRAINT "ConsularRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PassportFamilyMemberApplication" (
    "id" TEXT NOT NULL,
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
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PassportFamilyMemberApplication_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Document" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "storedName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'OTHER',
    "version" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "reviewNote" TEXT,
    "uploadedById" TEXT,
    "sha256" TEXT,
    "scan" TEXT NOT NULL DEFAULT 'NOT_SCANNED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Document_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RequestEvent" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "fromStatus" TEXT,
    "consulateId" TEXT,
    "message" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RequestEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VerificationSession" (
    "id" TEXT NOT NULL,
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

    CONSTRAINT "VerificationSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FaceCheck" (
    "id" TEXT NOT NULL,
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

    CONSTRAINT "FaceCheck_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VoiceCheck" (
    "id" TEXT NOT NULL,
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

    CONSTRAINT "VoiceCheck_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Payment" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "reference" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "method" TEXT NOT NULL DEFAULT 'DEMO',
    "approvedBy" TEXT,
    "invoiceId" TEXT,
    "currency" TEXT NOT NULL DEFAULT 'IRT',
    "gateway" TEXT,
    "gatewayRef" TEXT,
    "gatewayTxId" TEXT,
    "failureCode" TEXT,
    "verifiedAt" TIMESTAMP(3),
    "rejectReason" TEXT,
    "receiptDocumentId" TEXT,
    "bankPaidAt" TIMESTAMP(3),
    "bankTraceNumber" TEXT,
    "receiptOcrStatus" TEXT,
    "receiptDateMatch" BOOLEAN,
    "receiptAmountMatch" BOOLEAN,
    "receiptTraceMatch" BOOLEAN,
    "receiptBankMatch" BOOLEAN,
    "receiptOcrData" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Announcement" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "published" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Announcement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Complaint" (
    "id" TEXT NOT NULL,
    "trackingCode" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'RECEIVED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Complaint_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "action" TEXT NOT NULL,
    "target" TEXT,
    "ipAddress" TEXT,
    "detail" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "prevHash" TEXT,
    "hash" TEXT,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Consulate" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT,
    "type" TEXT NOT NULL DEFAULT 'CONSULATE',
    "namePs" TEXT,
    "nameEn" TEXT,
    "parentId" TEXT,
    "country" TEXT NOT NULL DEFAULT 'افغانستان',
    "city" TEXT NOT NULL,
    "timeZone" TEXT NOT NULL DEFAULT 'Asia/Tehran',
    "address" TEXT NOT NULL DEFAULT '',
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "email" TEXT,
    "phone" TEXT,
    "workingHours" TEXT NOT NULL DEFAULT '{}',
    "holidays" TEXT NOT NULL DEFAULT '[]',
    "dailyCapacity" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Consulate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApplicantProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "fatherName" TEXT,
    "nationality" TEXT,
    "residenceCountry" TEXT,
    "residenceCity" TEXT,
    "address" TEXT,
    "postalCode" TEXT,
    "dateOfBirth" TIMESTAMP(3),
    "gender" TEXT,
    "identityDocumentType" TEXT,
    "identityDocumentNumber" TEXT,
    "identityDocumentHash" TEXT,
    "householdType" TEXT,
    "passportNumber" TEXT,
    "photoDocumentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ApplicantProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FamilyMember" (
    "id" TEXT NOT NULL,
    "guardianId" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "fatherName" TEXT,
    "relationship" TEXT NOT NULL,
    "dateOfBirth" TEXT,
    "gender" TEXT,
    "identityDocumentType" TEXT NOT NULL,
    "identityDocumentNumber" TEXT NOT NULL,
    "identityDocumentHash" TEXT,
    "phone" TEXT,
    "faceStatus" TEXT NOT NULL DEFAULT 'NOT_STARTED',
    "documentStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "photoStoredName" TEXT,
    "photoMime" TEXT,
    "photoSha256" TEXT,
    "descriptorEnc" TEXT,
    "biometricConsentAt" TIMESTAMP(3),
    "faceMatchDistance" DOUBLE PRECISION,
    "faceVerifiedAt" TIMESTAMP(3),
    "faceReviewNote" TEXT,

    CONSTRAINT "FamilyMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApplicantIdentityDocument" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "documentType" TEXT NOT NULL,
    "side" TEXT NOT NULL DEFAULT 'FRONT',
    "originalName" TEXT NOT NULL,
    "storedName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "scan" TEXT NOT NULL DEFAULT 'NOT_SCANNED',
    "reviewStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "reviewNote" TEXT,
    "extractedData" TEXT NOT NULL DEFAULT '{}',
    "ocrStatus" TEXT NOT NULL DEFAULT 'MANUAL_REQUIRED',
    "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),
    "reviewedById" TEXT,

    CONSTRAINT "ApplicantIdentityDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FamilyIdentityDocument" (
    "id" TEXT NOT NULL,
    "familyMemberId" TEXT NOT NULL,
    "documentType" TEXT NOT NULL,
    "side" TEXT NOT NULL DEFAULT 'FRONT',
    "originalName" TEXT NOT NULL,
    "storedName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "scan" TEXT NOT NULL DEFAULT 'NOT_SCANNED',
    "reviewStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "reviewNote" TEXT,
    "extractedData" TEXT NOT NULL DEFAULT '{}',
    "ocrStatus" TEXT NOT NULL DEFAULT 'MANUAL_REQUIRED',
    "numberMatch" BOOLEAN,
    "nameMatch" BOOLEAN,
    "fatherNameMatch" BOOLEAN,
    "birthDateMatch" BOOLEAN,
    "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),
    "reviewedById" TEXT,

    CONSTRAINT "FamilyIdentityDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConsulateJurisdiction" (
    "id" TEXT NOT NULL,
    "consulateId" TEXT NOT NULL,
    "countryCode" TEXT NOT NULL,
    "region" TEXT,
    "priority" INTEGER NOT NULL DEFAULT 100,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "ConsulateJurisdiction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConsulateService" (
    "id" TEXT NOT NULL,
    "consulateId" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "dailyCapacity" INTEGER,
    "durationMinutes" INTEGER NOT NULL DEFAULT 30,

    CONSTRAINT "ConsulateService_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppointmentSlot" (
    "id" TEXT NOT NULL,
    "consulateId" TEXT NOT NULL,
    "serviceId" TEXT,
    "employeeId" TEXT,
    "deviceId" TEXT,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "capacity" INTEGER NOT NULL DEFAULT 1,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "AppointmentSlot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Appointment" (
    "id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "consulateId" TEXT NOT NULL,
    "requestId" TEXT,
    "slotId" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'BOOKED',
    "cancellationReason" TEXT,
    "outcomeById" TEXT,
    "outcomeAt" TIMESTAMP(3),
    "outcomeNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Appointment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OTPVerification" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "channel" TEXT,
    "ipAddress" TEXT,
    "phoneHash" TEXT NOT NULL DEFAULT '',
    "codeHash" TEXT NOT NULL,
    "purpose" TEXT NOT NULL DEFAULT 'LOGIN',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OTPVerification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "phone" TEXT,
    "channel" TEXT NOT NULL DEFAULT 'IN_APP',
    "language" TEXT NOT NULL DEFAULT 'fa',
    "templateKey" TEXT NOT NULL,
    "payload" TEXT NOT NULL DEFAULT '{}',
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "providerMessageId" TEXT,
    "errorCode" TEXT,
    "sentAt" TIMESTAMP(3),
    "requestId" TEXT,
    "dedupeKey" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssignmentHistory" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "fromConsulateId" TEXT,
    "toConsulateId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "assignedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AssignmentHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Message" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "requestId" TEXT,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Message_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Department" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "titlePs" TEXT,
    "titleEn" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Department_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExchangeRate" (
    "id" TEXT NOT NULL,
    "baseCurrency" TEXT NOT NULL DEFAULT 'USD',
    "targetCurrency" TEXT NOT NULL DEFAULT 'IRT',
    "rate" INTEGER NOT NULL,
    "source" TEXT NOT NULL,
    "fetchedAt" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'VALID',
    "isManual" BOOLEAN NOT NULL DEFAULT false,
    "reason" TEXT,
    "expiresAt" TIMESTAMP(3),
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExchangeRate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExchangeRateLog" (
    "id" TEXT NOT NULL,
    "exchangeRateId" TEXT,
    "previousRate" INTEGER,
    "newRate" INTEGER NOT NULL,
    "source" TEXT NOT NULL,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "changedBy" TEXT,
    "note" TEXT,

    CONSTRAINT "ExchangeRateLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExchangeRateFetchLog" (
    "id" TEXT NOT NULL,
    "ok" BOOLEAN NOT NULL,
    "message" TEXT NOT NULL,
    "httpStatus" INTEGER,
    "durationMs" INTEGER,
    "trigger" TEXT NOT NULL DEFAULT 'SCHEDULER',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExchangeRateFetchLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RateSetting" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "autoFetch" BOOLEAN NOT NULL DEFAULT true,
    "staleAfterMinutes" INTEGER NOT NULL DEFAULT 30,
    "maxAgeMinutes" INTEGER NOT NULL DEFAULT 1440,
    "maxJumpPercent" INTEGER NOT NULL DEFAULT 20,
    "roundingUnit" INTEGER NOT NULL DEFAULT 1,
    "invoiceValidHours" INTEGER NOT NULL DEFAULT 24,
    "lastAttemptAt" TIMESTAMP(3),
    "lastSuccessAt" TIMESTAMP(3),
    "updatedBy" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RateSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Tariff" (
    "id" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "consulateId" TEXT,
    "priceUsdCents" INTEGER NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endsAt" TIMESTAMP(3),
    "reason" TEXT NOT NULL,
    "previousId" TEXT,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Tariff_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Invoice" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "tariffId" TEXT,
    "originalAmount" INTEGER NOT NULL,
    "originalCurrency" TEXT NOT NULL DEFAULT 'USD',
    "discountAmount" INTEGER NOT NULL DEFAULT 0,
    "discountReason" TEXT,
    "discountBy" TEXT,
    "exchangeRate" INTEGER NOT NULL,
    "exchangeRateId" TEXT,
    "exchangeRateSource" TEXT NOT NULL,
    "exchangeRateIsManual" BOOLEAN NOT NULL DEFAULT false,
    "roundingUnit" INTEGER NOT NULL DEFAULT 1,
    "convertedAmount" INTEGER NOT NULL,
    "lineItems" TEXT NOT NULL DEFAULT '[]',
    "convertedCurrency" TEXT NOT NULL DEFAULT 'IRT',
    "status" TEXT NOT NULL DEFAULT 'ISSUED',
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "validUntil" TIMESTAMP(3) NOT NULL,
    "issuedById" TEXT,
    "voidedAt" TIMESTAMP(3),
    "voidReason" TEXT,

    CONSTRAINT "Invoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ThemeConfig" (
    "id" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT '',
    "config" TEXT NOT NULL,
    "note" TEXT,
    "createdBy" TEXT,
    "publishedBy" TEXT,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ThemeConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Media" (
    "id" TEXT NOT NULL,
    "storedName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "alt" TEXT NOT NULL DEFAULT '',
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Media_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeoSetting" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "siteName" TEXT NOT NULL DEFAULT 'ACMS',
    "siteUrl" TEXT,
    "defaultLang" TEXT NOT NULL DEFAULT 'fa',
    "twitterHandle" TEXT,
    "defaultOgMediaId" TEXT,
    "robotsExtra" TEXT NOT NULL DEFAULT '',
    "updatedBy" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeoSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SeoPage" (
    "id" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "title" TEXT NOT NULL DEFAULT '',
    "description" TEXT NOT NULL DEFAULT '',
    "keywords" TEXT,
    "canonical" TEXT,
    "ogTitle" TEXT,
    "ogDescription" TEXT,
    "ogMediaId" TEXT,
    "twitterCard" TEXT NOT NULL DEFAULT 'summary_large_image',
    "noindex" BOOLEAN NOT NULL DEFAULT false,
    "lang" TEXT NOT NULL DEFAULT 'fa',
    "alternates" TEXT NOT NULL DEFAULT '[]',
    "schemaJson" TEXT,
    "updatedBy" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SeoPage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Redirect" (
    "id" TEXT NOT NULL,
    "fromPath" TEXT NOT NULL,
    "toPath" TEXT NOT NULL,
    "statusCode" INTEGER NOT NULL DEFAULT 301,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "hits" INTEGER NOT NULL DEFAULT 0,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Redirect_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HistoryPeriod" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "yearLabel" TEXT NOT NULL DEFAULT '',
    "startYear" INTEGER,
    "endYear" INTEGER,
    "summary" TEXT NOT NULL DEFAULT '',
    "body" TEXT NOT NULL DEFAULT '',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HistoryPeriod_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HistoryItem" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'IMAGE',
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "periodId" TEXT,
    "approxDate" TEXT NOT NULL DEFAULT '',
    "mediaId" TEXT,
    "altText" TEXT NOT NULL DEFAULT '',
    "sourceName" TEXT NOT NULL DEFAULT '',
    "sourceUrl" TEXT NOT NULL DEFAULT '',
    "creator" TEXT NOT NULL DEFAULT '',
    "license" TEXT NOT NULL DEFAULT '',
    "licenseUrl" TEXT NOT NULL DEFAULT '',
    "attribution" TEXT NOT NULL DEFAULT '',
    "providerId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "rejectReason" TEXT,
    "createdById" TEXT,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HistoryItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MessengerLink" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'RUBIKA',
    "chatId" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "linkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "unlinkedAt" TIMESTAMP(3),

    CONSTRAINT "MessengerLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MessengerLinkCode" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'RUBIKA',
    "codeHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MessengerLinkCode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BotSetting" (
    "id" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "templates" TEXT NOT NULL DEFAULT '{}',
    "pollOffset" TEXT,
    "lastPollAt" TIMESTAMP(3),
    "lastPollOk" BOOLEAN,
    "lastError" TEXT,
    "updatedBy" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BotSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FaceProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "photoStoredName" TEXT NOT NULL,
    "photoSha256" TEXT NOT NULL,
    "photoMime" TEXT NOT NULL DEFAULT 'image/jpeg',
    "descriptorEnc" TEXT NOT NULL,
    "galleryEnc" TEXT,
    "modelVersion" TEXT NOT NULL DEFAULT 'face-api-v1',
    "consentAt" TIMESTAMP(3) NOT NULL,
    "enrolledBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FaceProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FaceChallenge" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "purpose" TEXT NOT NULL,
    "familyMemberId" TEXT,
    "steps" TEXT NOT NULL,
    "method" TEXT NOT NULL DEFAULT 'PASSWORD',
    "ipAddress" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "softFails" INTEGER NOT NULL DEFAULT 0,
    "voiceCode" TEXT NOT NULL DEFAULT '',
    "stage" INTEGER NOT NULL DEFAULT 0,
    "progress" TEXT NOT NULL DEFAULT '{}',
    "evidenceEnc" TEXT,
    "busyUntil" TIMESTAMP(3),
    "outcome" TEXT,
    "riskScore" DOUBLE PRECISION,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FaceChallenge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BiometricEvidence" (
    "id" TEXT NOT NULL,
    "challengeId" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "userId" TEXT,
    "familyMemberId" TEXT,
    "outcome" TEXT NOT NULL,
    "riskScore" DOUBLE PRECISION NOT NULL,
    "reportEnc" TEXT NOT NULL,
    "reviewStatus" TEXT NOT NULL DEFAULT 'NONE',
    "reviewedBy" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "reviewNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "retainUntil" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BiometricEvidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UsedAudioHash" (
    "hash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UsedAudioHash_pkey" PRIMARY KEY ("hash")
);

-- CreateTable
CREATE TABLE "Partner" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'EXCHANGE',
    "country" TEXT NOT NULL,
    "licenseNo" TEXT NOT NULL,
    "licenseExpiry" TIMESTAMP(3) NOT NULL,
    "adapter" TEXT NOT NULL DEFAULT 'mock',
    "legalCleared" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Partner_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FxRate" (
    "id" TEXT NOT NULL,
    "fromCur" TEXT NOT NULL,
    "toCur" TEXT NOT NULL,
    "rateE8" BIGINT NOT NULL,
    "source" TEXT NOT NULL,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FxRate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Transfer" (
    "id" TEXT NOT NULL,
    "ref" TEXT NOT NULL,
    "userId" TEXT,
    "requestId" TEXT,
    "partnerId" TEXT,
    "direction" TEXT NOT NULL,
    "sendCur" TEXT NOT NULL,
    "sendMinor" BIGINT NOT NULL,
    "receiveCur" TEXT NOT NULL,
    "receiveMinor" BIGINT NOT NULL,
    "rateE8" BIGINT NOT NULL,
    "feeMinor" BIGINT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING_SCREENING',
    "sender" TEXT NOT NULL,
    "receiver" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "screening" TEXT NOT NULL DEFAULT '{}',
    "screenedBy" TEXT,
    "approvedBy" TEXT,
    "externalRef" TEXT,
    "idemKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Transfer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TransferEvent" (
    "id" TEXT NOT NULL,
    "transferId" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "actor" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TransferEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RequestApproval" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "toStatus" TEXT NOT NULL,
    "note" TEXT,
    "requestedById" TEXT NOT NULL,
    "decidedById" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decidedAt" TIMESTAMP(3),

    CONSTRAINT "RequestApproval_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Attendance" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "consulateId" TEXT,
    "checkInAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "checkOutAt" TIMESTAMP(3),
    "checkInIp" TEXT,
    "checkOutIp" TEXT,
    "deviceHash" TEXT,
    "authMethod" TEXT NOT NULL DEFAULT 'PASSWORD',
    "faceVerified" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'OK',

    CONSTRAINT "Attendance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SecurityEvent" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "severity" TEXT NOT NULL DEFAULT 'LOW',
    "userId" TEXT,
    "ip" TEXT,
    "deviceHash" TEXT,
    "path" TEXT,
    "detail" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SecurityEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RateBucket" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "resetAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RateBucket_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "SupportTicket" (
    "id" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "priority" TEXT NOT NULL DEFAULT 'NORMAL',
    "reporterId" TEXT NOT NULL,
    "assigneeId" TEXT,
    "affectedUserId" TEXT,
    "requestId" TEXT,
    "resolution" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "SupportTicket_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DocumentAccessGrant" (
    "id" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "requesterId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "approverId" TEXT,
    "decisionNote" TEXT,
    "decidedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "maxViews" INTEGER NOT NULL DEFAULT 3,
    "viewCount" INTEGER NOT NULL DEFAULT 0,
    "allowDownload" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DocumentAccessGrant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConsulateHoliday" (
    "id" TEXT NOT NULL,
    "consulateId" TEXT,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "title" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConsulateHoliday_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkflowDefinition" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "serviceCode" TEXT,
    "consulateId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkflowDefinition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkflowVersion" (
    "id" TEXT NOT NULL,
    "definitionId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "publishedAt" TIMESTAMP(3),
    "publishedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkflowVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkflowStep" (
    "id" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "requiredPermission" TEXT NOT NULL,
    "approverRole" TEXT,
    "requireDistinctApprover" BOOLEAN NOT NULL DEFAULT true,
    "slaHours" INTEGER,
    "mapsToStatus" TEXT,

    CONSTRAINT "WorkflowStep_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkflowInstance" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "currentStepOrder" INTEGER NOT NULL DEFAULT 1,
    "rev" INTEGER NOT NULL DEFAULT 0,
    "stepEnteredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "stepDueAt" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "WorkflowInstance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkflowAction" (
    "id" TEXT NOT NULL,
    "instanceId" TEXT NOT NULL,
    "stepOrder" INTEGER NOT NULL,
    "action" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "reason" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkflowAction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RequestAssignment" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "assigneeId" TEXT NOT NULL,
    "assignedById" TEXT,
    "mode" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),

    CONSTRAINT "RequestAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SlaEvent" (
    "id" TEXT NOT NULL,
    "instanceId" TEXT NOT NULL,
    "stepOrder" INTEGER NOT NULL,
    "type" TEXT NOT NULL,
    "dedupeKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SlaEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SlaExtension" (
    "id" TEXT NOT NULL,
    "instanceId" TEXT NOT NULL,
    "stepOrder" INTEGER NOT NULL,
    "previousDueAt" TIMESTAMP(3) NOT NULL,
    "newDueAt" TIMESTAMP(3) NOT NULL,
    "reason" TEXT NOT NULL,
    "grantedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SlaExtension_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GovExchange" (
    "id" TEXT NOT NULL,
    "system" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "trackingId" TEXT,
    "httpStatus" INTEGER,
    "errorCode" TEXT,
    "requestedById" TEXT,
    "lastAttemptAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GovExchange_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BiometricDevice" (
    "id" TEXT NOT NULL,
    "consulateId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "serial" TEXT,
    "status" TEXT NOT NULL DEFAULT 'OPERATIONAL',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BiometricDevice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ArchiveRecord" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "archiveNumber" TEXT NOT NULL,
    "archivedById" TEXT NOT NULL,
    "archivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT,

    CONSTRAINT "ArchiveRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IssuanceRecord" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "docType" TEXT NOT NULL,
    "documentNumber" TEXT NOT NULL,
    "issuedById" TEXT NOT NULL,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fileDocumentId" TEXT,
    "note" TEXT,

    CONSTRAINT "IssuanceRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MobileDevice" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "label" TEXT NOT NULL DEFAULT '',
    "platform" TEXT NOT NULL DEFAULT '',
    "appVersion" TEXT NOT NULL DEFAULT '',
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "MobileDevice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MobileSession" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "familyId" TEXT NOT NULL,
    "refreshHash" TEXT NOT NULL,
    "accessHash" TEXT NOT NULL,
    "accessExpiresAt" TIMESTAMP(3) NOT NULL,
    "idleExpiresAt" TIMESTAMP(3) NOT NULL,
    "absoluteExpiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "rotatedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "revokedReason" TEXT,
    "ipHash" TEXT NOT NULL,
    "userAgent" TEXT NOT NULL,

    CONSTRAINT "MobileSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MobileMfaChallenge" (
    "idHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "deviceLabel" TEXT NOT NULL DEFAULT '',
    "platform" TEXT NOT NULL DEFAULT '',
    "appVersion" TEXT NOT NULL DEFAULT '',
    "ipHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "MobileMfaChallenge_pkey" PRIMARY KEY ("idHash")
);

-- CreateTable
CREATE TABLE "WebAuthnCredential" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "credentialID" TEXT NOT NULL,
    "publicKey" TEXT NOT NULL,
    "counter" INTEGER NOT NULL DEFAULT 0,
    "transports" TEXT,
    "aaguid" TEXT,
    "credentialType" TEXT NOT NULL DEFAULT 'public-key',
    "backedUp" BOOLEAN NOT NULL DEFAULT false,
    "deviceLabel" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "revokedReason" TEXT,

    CONSTRAINT "WebAuthnCredential_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WebAuthnChallenge" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "type" TEXT NOT NULL,
    "challenge" TEXT NOT NULL,
    "origin" TEXT NOT NULL,
    "rpId" TEXT NOT NULL,
    "userHandle" TEXT,
    "credentialIds" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "ipAddress" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WebAuthnChallenge_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "User_consulateId_idx" ON "User"("consulateId");

-- CreateIndex
CREATE INDEX "User_departmentId_idx" ON "User"("departmentId");

-- CreateIndex
CREATE UNIQUE INDEX "Service_code_key" ON "Service"("code");

-- CreateIndex
CREATE UNIQUE INDEX "ConsularRequest_trackingCode_key" ON "ConsularRequest"("trackingCode");

-- CreateIndex
CREATE INDEX "ConsularRequest_trackingCode_status_idx" ON "ConsularRequest"("trackingCode", "status");

-- CreateIndex
CREATE INDEX "ConsularRequest_createdAt_idx" ON "ConsularRequest"("createdAt");

-- CreateIndex
CREATE INDEX "ConsularRequest_serviceId_status_createdAt_idx" ON "ConsularRequest"("serviceId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "ConsularRequest_consulateId_status_createdAt_idx" ON "ConsularRequest"("consulateId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "ConsularRequest_paymentStatus_updatedAt_idx" ON "ConsularRequest"("paymentStatus", "updatedAt");

-- CreateIndex
CREATE INDEX "ConsularRequest_userId_createdAt_idx" ON "ConsularRequest"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ConsularRequest_userId_clientSubmissionId_key" ON "ConsularRequest"("userId", "clientSubmissionId");

-- CreateIndex
CREATE INDEX "PassportFamilyMemberApplication_requestId_status_idx" ON "PassportFamilyMemberApplication"("requestId", "status");

-- CreateIndex
CREATE INDEX "Document_requestId_idx" ON "Document"("requestId");

-- CreateIndex
CREATE INDEX "RequestEvent_requestId_createdAt_idx" ON "RequestEvent"("requestId", "createdAt");

-- CreateIndex
CREATE INDEX "VerificationSession_userId_status_expiresAt_idx" ON "VerificationSession"("userId", "status", "expiresAt");

-- CreateIndex
CREATE INDEX "VerificationSession_requestId_idx" ON "VerificationSession"("requestId");

-- CreateIndex
CREATE INDEX "VerificationSession_serviceId_idx" ON "VerificationSession"("serviceId");

-- CreateIndex
CREATE UNIQUE INDEX "FaceCheck_challengeHash_key" ON "FaceCheck"("challengeHash");

-- CreateIndex
CREATE INDEX "FaceCheck_sessionId_status_idx" ON "FaceCheck"("sessionId", "status");

-- CreateIndex
CREATE INDEX "FaceCheck_userId_createdAt_idx" ON "FaceCheck"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "FaceCheck_requestId_idx" ON "FaceCheck"("requestId");

-- CreateIndex
CREATE INDEX "FaceCheck_expiresAt_idx" ON "FaceCheck"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "VoiceCheck_challengeHash_key" ON "VoiceCheck"("challengeHash");

-- CreateIndex
CREATE INDEX "VoiceCheck_sessionId_status_idx" ON "VoiceCheck"("sessionId", "status");

-- CreateIndex
CREATE INDEX "VoiceCheck_userId_createdAt_idx" ON "VoiceCheck"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "VoiceCheck_requestId_idx" ON "VoiceCheck"("requestId");

-- CreateIndex
CREATE INDEX "VoiceCheck_expiresAt_idx" ON "VoiceCheck"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_reference_key" ON "Payment"("reference");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_gatewayRef_key" ON "Payment"("gatewayRef");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_gatewayTxId_key" ON "Payment"("gatewayTxId");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_bankTraceNumber_key" ON "Payment"("bankTraceNumber");

-- CreateIndex
CREATE INDEX "Payment_requestId_status_idx" ON "Payment"("requestId", "status");

-- CreateIndex
CREATE INDEX "Payment_invoiceId_idx" ON "Payment"("invoiceId");

-- CreateIndex
CREATE UNIQUE INDEX "Complaint_trackingCode_key" ON "Complaint"("trackingCode");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_userId_idx" ON "AuditLog"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Consulate_name_key" ON "Consulate"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Consulate_code_key" ON "Consulate"("code");

-- CreateIndex
CREATE INDEX "Consulate_parentId_idx" ON "Consulate"("parentId");

-- CreateIndex
CREATE UNIQUE INDEX "ApplicantProfile_userId_key" ON "ApplicantProfile"("userId");

-- CreateIndex
CREATE INDEX "ApplicantProfile_identityDocumentHash_idx" ON "ApplicantProfile"("identityDocumentHash");

-- CreateIndex
CREATE INDEX "FamilyMember_guardianId_createdAt_idx" ON "FamilyMember"("guardianId", "createdAt");

-- CreateIndex
CREATE INDEX "FamilyMember_identityDocumentType_identityDocumentNumber_idx" ON "FamilyMember"("identityDocumentType", "identityDocumentNumber");

-- CreateIndex
CREATE INDEX "FamilyMember_identityDocumentHash_idx" ON "FamilyMember"("identityDocumentHash");

-- CreateIndex
CREATE INDEX "ApplicantIdentityDocument_userId_documentType_side_idx" ON "ApplicantIdentityDocument"("userId", "documentType", "side");

-- CreateIndex
CREATE INDEX "ApplicantIdentityDocument_reviewStatus_uploadedAt_idx" ON "ApplicantIdentityDocument"("reviewStatus", "uploadedAt");

-- CreateIndex
CREATE INDEX "FamilyIdentityDocument_familyMemberId_documentType_side_idx" ON "FamilyIdentityDocument"("familyMemberId", "documentType", "side");

-- CreateIndex
CREATE INDEX "FamilyIdentityDocument_reviewStatus_uploadedAt_idx" ON "FamilyIdentityDocument"("reviewStatus", "uploadedAt");

-- CreateIndex
CREATE INDEX "ConsulateJurisdiction_countryCode_region_active_priority_idx" ON "ConsulateJurisdiction"("countryCode", "region", "active", "priority");

-- CreateIndex
CREATE INDEX "ConsulateJurisdiction_consulateId_idx" ON "ConsulateJurisdiction"("consulateId");

-- CreateIndex
CREATE INDEX "ConsulateService_serviceId_active_idx" ON "ConsulateService"("serviceId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "ConsulateService_consulateId_serviceId_key" ON "ConsulateService"("consulateId", "serviceId");

-- CreateIndex
CREATE INDEX "AppointmentSlot_consulateId_startsAt_active_idx" ON "AppointmentSlot"("consulateId", "startsAt", "active");

-- CreateIndex
CREATE INDEX "AppointmentSlot_serviceId_startsAt_idx" ON "AppointmentSlot"("serviceId", "startsAt");

-- CreateIndex
CREATE INDEX "AppointmentSlot_deviceId_startsAt_idx" ON "AppointmentSlot"("deviceId", "startsAt");

-- CreateIndex
CREATE INDEX "AppointmentSlot_employeeId_startsAt_idx" ON "AppointmentSlot"("employeeId", "startsAt");

-- CreateIndex
CREATE UNIQUE INDEX "Appointment_reference_key" ON "Appointment"("reference");

-- CreateIndex
CREATE INDEX "Appointment_consulateId_startsAt_status_idx" ON "Appointment"("consulateId", "startsAt", "status");

-- CreateIndex
CREATE INDEX "Appointment_userId_status_idx" ON "Appointment"("userId", "status");

-- CreateIndex
CREATE INDEX "Appointment_slotId_status_idx" ON "Appointment"("slotId", "status");

-- CreateIndex
CREATE INDEX "Appointment_requestId_idx" ON "Appointment"("requestId");

-- CreateIndex
CREATE INDEX "OTPVerification_phoneHash_purpose_expiresAt_idx" ON "OTPVerification"("phoneHash", "purpose", "expiresAt");

-- CreateIndex
CREATE INDEX "OTPVerification_userId_purpose_createdAt_idx" ON "OTPVerification"("userId", "purpose", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Notification_dedupeKey_key" ON "Notification"("dedupeKey");

-- CreateIndex
CREATE INDEX "Notification_userId_status_createdAt_idx" ON "Notification"("userId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "Notification_status_nextAttemptAt_idx" ON "Notification"("status", "nextAttemptAt");

-- CreateIndex
CREATE INDEX "Notification_status_createdAt_idx" ON "Notification"("status", "createdAt");

-- CreateIndex
CREATE INDEX "AssignmentHistory_userId_createdAt_idx" ON "AssignmentHistory"("userId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Department_code_key" ON "Department"("code");

-- CreateIndex
CREATE INDEX "ExchangeRate_status_fetchedAt_idx" ON "ExchangeRate"("status", "fetchedAt");

-- CreateIndex
CREATE INDEX "ExchangeRate_isManual_fetchedAt_idx" ON "ExchangeRate"("isManual", "fetchedAt");

-- CreateIndex
CREATE INDEX "ExchangeRateFetchLog_createdAt_idx" ON "ExchangeRateFetchLog"("createdAt");

-- CreateIndex
CREATE INDEX "Tariff_serviceId_consulateId_startsAt_idx" ON "Tariff"("serviceId", "consulateId", "startsAt");

-- CreateIndex
CREATE INDEX "Tariff_consulateId_idx" ON "Tariff"("consulateId");

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_number_key" ON "Invoice"("number");

-- CreateIndex
CREATE INDEX "Invoice_requestId_status_idx" ON "Invoice"("requestId", "status");

-- CreateIndex
CREATE INDEX "ThemeConfig_status_version_idx" ON "ThemeConfig"("status", "version");

-- CreateIndex
CREATE UNIQUE INDEX "Media_storedName_key" ON "Media"("storedName");

-- CreateIndex
CREATE UNIQUE INDEX "SeoPage_path_key" ON "SeoPage"("path");

-- CreateIndex
CREATE UNIQUE INDEX "Redirect_fromPath_key" ON "Redirect"("fromPath");

-- CreateIndex
CREATE UNIQUE INDEX "HistoryPeriod_slug_key" ON "HistoryPeriod"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "HistoryItem_slug_key" ON "HistoryItem"("slug");

-- CreateIndex
CREATE INDEX "HistoryItem_status_kind_idx" ON "HistoryItem"("status", "kind");

-- CreateIndex
CREATE INDEX "HistoryItem_periodId_idx" ON "HistoryItem"("periodId");

-- CreateIndex
CREATE INDEX "MessengerLink_userId_provider_active_idx" ON "MessengerLink"("userId", "provider", "active");

-- CreateIndex
CREATE UNIQUE INDEX "MessengerLink_provider_chatId_key" ON "MessengerLink"("provider", "chatId");

-- CreateIndex
CREATE UNIQUE INDEX "MessengerLinkCode_codeHash_key" ON "MessengerLinkCode"("codeHash");

-- CreateIndex
CREATE INDEX "MessengerLinkCode_userId_provider_createdAt_idx" ON "MessengerLinkCode"("userId", "provider", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "FaceProfile_userId_key" ON "FaceProfile"("userId");

-- CreateIndex
CREATE INDEX "FaceChallenge_userId_purpose_createdAt_idx" ON "FaceChallenge"("userId", "purpose", "createdAt");

-- CreateIndex
CREATE INDEX "FaceChallenge_familyMemberId_purpose_createdAt_idx" ON "FaceChallenge"("familyMemberId", "purpose", "createdAt");

-- CreateIndex
CREATE INDEX "FaceChallenge_expiresAt_idx" ON "FaceChallenge"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "BiometricEvidence_challengeId_key" ON "BiometricEvidence"("challengeId");

-- CreateIndex
CREATE INDEX "BiometricEvidence_userId_createdAt_idx" ON "BiometricEvidence"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "BiometricEvidence_outcome_reviewStatus_idx" ON "BiometricEvidence"("outcome", "reviewStatus");

-- CreateIndex
CREATE INDEX "BiometricEvidence_retainUntil_idx" ON "BiometricEvidence"("retainUntil");

-- CreateIndex
CREATE INDEX "BiometricEvidence_familyMemberId_idx" ON "BiometricEvidence"("familyMemberId");

-- CreateIndex
CREATE INDEX "UsedAudioHash_createdAt_idx" ON "UsedAudioHash"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Partner_name_key" ON "Partner"("name");

-- CreateIndex
CREATE INDEX "FxRate_fromCur_toCur_createdAt_idx" ON "FxRate"("fromCur", "toCur", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Transfer_ref_key" ON "Transfer"("ref");

-- CreateIndex
CREATE UNIQUE INDEX "Transfer_idemKey_key" ON "Transfer"("idemKey");

-- CreateIndex
CREATE INDEX "Transfer_status_createdAt_idx" ON "Transfer"("status", "createdAt");

-- CreateIndex
CREATE INDEX "Transfer_partnerId_idx" ON "Transfer"("partnerId");

-- CreateIndex
CREATE INDEX "TransferEvent_transferId_idx" ON "TransferEvent"("transferId");

-- CreateIndex
CREATE INDEX "RequestApproval_requestId_status_idx" ON "RequestApproval"("requestId", "status");

-- CreateIndex
CREATE INDEX "RequestApproval_status_createdAt_idx" ON "RequestApproval"("status", "createdAt");

-- CreateIndex
CREATE INDEX "Attendance_userId_checkOutAt_idx" ON "Attendance"("userId", "checkOutAt");

-- CreateIndex
CREATE INDEX "Attendance_consulateId_checkInAt_idx" ON "Attendance"("consulateId", "checkInAt");

-- CreateIndex
CREATE INDEX "Attendance_checkInAt_idx" ON "Attendance"("checkInAt");

-- CreateIndex
CREATE INDEX "SecurityEvent_createdAt_idx" ON "SecurityEvent"("createdAt");

-- CreateIndex
CREATE INDEX "SecurityEvent_type_createdAt_idx" ON "SecurityEvent"("type", "createdAt");

-- CreateIndex
CREATE INDEX "SecurityEvent_ip_createdAt_idx" ON "SecurityEvent"("ip", "createdAt");

-- CreateIndex
CREATE INDEX "SecurityEvent_userId_idx" ON "SecurityEvent"("userId");

-- CreateIndex
CREATE INDEX "RateBucket_resetAt_idx" ON "RateBucket"("resetAt");

-- CreateIndex
CREATE INDEX "SupportTicket_status_createdAt_idx" ON "SupportTicket"("status", "createdAt");

-- CreateIndex
CREATE INDEX "SupportTicket_reporterId_idx" ON "SupportTicket"("reporterId");

-- CreateIndex
CREATE INDEX "SupportTicket_assigneeId_idx" ON "SupportTicket"("assigneeId");

-- CreateIndex
CREATE INDEX "DocumentAccessGrant_ticketId_idx" ON "DocumentAccessGrant"("ticketId");

-- CreateIndex
CREATE INDEX "DocumentAccessGrant_documentId_idx" ON "DocumentAccessGrant"("documentId");

-- CreateIndex
CREATE INDEX "DocumentAccessGrant_requesterId_createdAt_idx" ON "DocumentAccessGrant"("requesterId", "createdAt");

-- CreateIndex
CREATE INDEX "DocumentAccessGrant_status_createdAt_idx" ON "DocumentAccessGrant"("status", "createdAt");

-- CreateIndex
CREATE INDEX "ConsulateHoliday_startsAt_endsAt_idx" ON "ConsulateHoliday"("startsAt", "endsAt");

-- CreateIndex
CREATE INDEX "ConsulateHoliday_consulateId_startsAt_idx" ON "ConsulateHoliday"("consulateId", "startsAt");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowDefinition_code_key" ON "WorkflowDefinition"("code");

-- CreateIndex
CREATE INDEX "WorkflowVersion_definitionId_status_idx" ON "WorkflowVersion"("definitionId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowVersion_definitionId_version_key" ON "WorkflowVersion"("definitionId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowStep_versionId_order_key" ON "WorkflowStep"("versionId", "order");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowStep_versionId_code_key" ON "WorkflowStep"("versionId", "code");

-- CreateIndex
CREATE INDEX "WorkflowInstance_requestId_status_idx" ON "WorkflowInstance"("requestId", "status");

-- CreateIndex
CREATE INDEX "WorkflowInstance_status_stepDueAt_idx" ON "WorkflowInstance"("status", "stepDueAt");

-- CreateIndex
CREATE INDEX "WorkflowAction_instanceId_createdAt_idx" ON "WorkflowAction"("instanceId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "WorkflowAction_instanceId_idempotencyKey_key" ON "WorkflowAction"("instanceId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "RequestAssignment_assigneeId_active_idx" ON "RequestAssignment"("assigneeId", "active");

-- CreateIndex
CREATE INDEX "RequestAssignment_requestId_createdAt_idx" ON "RequestAssignment"("requestId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SlaEvent_dedupeKey_key" ON "SlaEvent"("dedupeKey");

-- CreateIndex
CREATE INDEX "SlaEvent_instanceId_createdAt_idx" ON "SlaEvent"("instanceId", "createdAt");

-- CreateIndex
CREATE INDEX "SlaExtension_instanceId_createdAt_idx" ON "SlaExtension"("instanceId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "GovExchange_idempotencyKey_key" ON "GovExchange"("idempotencyKey");

-- CreateIndex
CREATE INDEX "GovExchange_requestId_idx" ON "GovExchange"("requestId");

-- CreateIndex
CREATE INDEX "GovExchange_system_status_idx" ON "GovExchange"("system", "status");

-- CreateIndex
CREATE INDEX "BiometricDevice_consulateId_status_idx" ON "BiometricDevice"("consulateId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "BiometricDevice_consulateId_name_key" ON "BiometricDevice"("consulateId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "ArchiveRecord_requestId_key" ON "ArchiveRecord"("requestId");

-- CreateIndex
CREATE UNIQUE INDEX "ArchiveRecord_archiveNumber_key" ON "ArchiveRecord"("archiveNumber");

-- CreateIndex
CREATE INDEX "ArchiveRecord_archivedAt_idx" ON "ArchiveRecord"("archivedAt");

-- CreateIndex
CREATE UNIQUE INDEX "IssuanceRecord_requestId_key" ON "IssuanceRecord"("requestId");

-- CreateIndex
CREATE INDEX "IssuanceRecord_issuedAt_idx" ON "IssuanceRecord"("issuedAt");

-- CreateIndex
CREATE UNIQUE INDEX "IssuanceRecord_docType_documentNumber_key" ON "IssuanceRecord"("docType", "documentNumber");

-- CreateIndex
CREATE INDEX "MobileDevice_userId_idx" ON "MobileDevice"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "MobileSession_refreshHash_key" ON "MobileSession"("refreshHash");

-- CreateIndex
CREATE UNIQUE INDEX "MobileSession_accessHash_key" ON "MobileSession"("accessHash");

-- CreateIndex
CREATE INDEX "MobileSession_userId_idx" ON "MobileSession"("userId");

-- CreateIndex
CREATE INDEX "MobileSession_familyId_idx" ON "MobileSession"("familyId");

-- CreateIndex
CREATE INDEX "MobileSession_absoluteExpiresAt_idx" ON "MobileSession"("absoluteExpiresAt");

-- CreateIndex
CREATE INDEX "MobileMfaChallenge_expiresAt_idx" ON "MobileMfaChallenge"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "WebAuthnCredential_credentialID_key" ON "WebAuthnCredential"("credentialID");

-- CreateIndex
CREATE INDEX "WebAuthnCredential_userId_idx" ON "WebAuthnCredential"("userId");

-- CreateIndex
CREATE INDEX "WebAuthnCredential_lastUsedAt_idx" ON "WebAuthnCredential"("lastUsedAt");

-- CreateIndex
CREATE UNIQUE INDEX "WebAuthnChallenge_challenge_key" ON "WebAuthnChallenge"("challenge");

-- CreateIndex
CREATE INDEX "WebAuthnChallenge_userId_idx" ON "WebAuthnChallenge"("userId");

-- CreateIndex
CREATE INDEX "WebAuthnChallenge_expiresAt_idx" ON "WebAuthnChallenge"("expiresAt");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_consulateId_fkey" FOREIGN KEY ("consulateId") REFERENCES "Consulate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsularRequest" ADD CONSTRAINT "ConsularRequest_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsularRequest" ADD CONSTRAINT "ConsularRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PassportFamilyMemberApplication" ADD CONSTRAINT "PassportFamilyMemberApplication_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "ConsularRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "ConsularRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RequestEvent" ADD CONSTRAINT "RequestEvent_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "ConsularRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VerificationSession" ADD CONSTRAINT "VerificationSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VerificationSession" ADD CONSTRAINT "VerificationSession_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "ConsularRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VerificationSession" ADD CONSTRAINT "VerificationSession_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FaceCheck" ADD CONSTRAINT "FaceCheck_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "VerificationSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FaceCheck" ADD CONSTRAINT "FaceCheck_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FaceCheck" ADD CONSTRAINT "FaceCheck_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "ConsularRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VoiceCheck" ADD CONSTRAINT "VoiceCheck_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "VerificationSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VoiceCheck" ADD CONSTRAINT "VoiceCheck_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VoiceCheck" ADD CONSTRAINT "VoiceCheck_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "ConsularRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "ConsularRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Consulate" ADD CONSTRAINT "Consulate_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Consulate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApplicantProfile" ADD CONSTRAINT "ApplicantProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FamilyMember" ADD CONSTRAINT "FamilyMember_guardianId_fkey" FOREIGN KEY ("guardianId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApplicantIdentityDocument" ADD CONSTRAINT "ApplicantIdentityDocument_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FamilyIdentityDocument" ADD CONSTRAINT "FamilyIdentityDocument_familyMemberId_fkey" FOREIGN KEY ("familyMemberId") REFERENCES "FamilyMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsulateJurisdiction" ADD CONSTRAINT "ConsulateJurisdiction_consulateId_fkey" FOREIGN KEY ("consulateId") REFERENCES "Consulate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsulateService" ADD CONSTRAINT "ConsulateService_consulateId_fkey" FOREIGN KEY ("consulateId") REFERENCES "Consulate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsulateService" ADD CONSTRAINT "ConsulateService_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppointmentSlot" ADD CONSTRAINT "AppointmentSlot_consulateId_fkey" FOREIGN KEY ("consulateId") REFERENCES "Consulate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_consulateId_fkey" FOREIGN KEY ("consulateId") REFERENCES "Consulate"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_slotId_fkey" FOREIGN KEY ("slotId") REFERENCES "AppointmentSlot"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "ConsularRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HistoryItem" ADD CONSTRAINT "HistoryItem_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "HistoryPeriod"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FaceProfile" ADD CONSTRAINT "FaceProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Transfer" ADD CONSTRAINT "Transfer_partnerId_fkey" FOREIGN KEY ("partnerId") REFERENCES "Partner"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransferEvent" ADD CONSTRAINT "TransferEvent_transferId_fkey" FOREIGN KEY ("transferId") REFERENCES "Transfer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RequestApproval" ADD CONSTRAINT "RequestApproval_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "ConsularRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentAccessGrant" ADD CONSTRAINT "DocumentAccessGrant_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "SupportTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentAccessGrant" ADD CONSTRAINT "DocumentAccessGrant_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsulateHoliday" ADD CONSTRAINT "ConsulateHoliday_consulateId_fkey" FOREIGN KEY ("consulateId") REFERENCES "Consulate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowVersion" ADD CONSTRAINT "WorkflowVersion_definitionId_fkey" FOREIGN KEY ("definitionId") REFERENCES "WorkflowDefinition"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowStep" ADD CONSTRAINT "WorkflowStep_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "WorkflowVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowInstance" ADD CONSTRAINT "WorkflowInstance_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "WorkflowVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowAction" ADD CONSTRAINT "WorkflowAction_instanceId_fkey" FOREIGN KEY ("instanceId") REFERENCES "WorkflowInstance"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RequestAssignment" ADD CONSTRAINT "RequestAssignment_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "ConsularRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SlaEvent" ADD CONSTRAINT "SlaEvent_instanceId_fkey" FOREIGN KEY ("instanceId") REFERENCES "WorkflowInstance"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SlaExtension" ADD CONSTRAINT "SlaExtension_instanceId_fkey" FOREIGN KEY ("instanceId") REFERENCES "WorkflowInstance"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArchiveRecord" ADD CONSTRAINT "ArchiveRecord_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "ConsularRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IssuanceRecord" ADD CONSTRAINT "IssuanceRecord_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "ConsularRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MobileDevice" ADD CONSTRAINT "MobileDevice_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MobileSession" ADD CONSTRAINT "MobileSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MobileMfaChallenge" ADD CONSTRAINT "MobileMfaChallenge_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WebAuthnCredential" ADD CONSTRAINT "WebAuthnCredential_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WebAuthnChallenge" ADD CONSTRAINT "WebAuthnChallenge_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

