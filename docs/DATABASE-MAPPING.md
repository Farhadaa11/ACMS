# ACMS Laravel Backend — Database Mapping (Prisma → Laravel)

**Source**: `prisma/schema.prisma` (45 models, SQLite/PostgreSQL)
**Target**: `laravel-backend/database/migrations/` (PostgreSQL)
**Purpose**: Map existing Prisma models to Laravel migrations without modifying the existing database.

---

## Mapping Principles

1. **Separate database**: Laravel uses its own local PostgreSQL database. The existing Next.js/Prisma database is NOT touched.
2. **cuid → UUID/BigInteger**: Prisma uses `cuid()` string IDs. Laravel migrations use `bigIncrements` or `uuid` primary keys for compatibility.
3. **String @default(cuid()) → `id` column**: Laravel uses `id` as primary key by default.
4. **`@default(now())` → `timestamps()`**: Laravel's `$table->timestamps()` provides `created_at` and `updated_at`.
5. **`@updatedAt` → `updated_at`**: Covered by `timestamps()`.
6. **Relations**: Prisma `@relation` → Laravel foreign keys with `constrained()`.
7. **Enum-like String fields → Laravel Enum or String with validation**: Status fields mapped to string with validation rules.
8. **JSON fields → `json` column type**: `formData`, `ocrData`, `mfaRecovery`, `receiptOcrData`, `lineItems`.
9. **Optional fields → `nullable()`**: All `String?` fields mapped to nullable columns.
10. **Indexes → Index methods**: `@@index` → `$table->index()`, `@@unique` → `$table->unique()`.

---

## Complete Model Mapping

| Prisma Model | Laravel Migration | Primary Key | Key Fields | Relationships |
|-------------|------------------|-------------|------------|---------------|
| User | `users` | id (bigIncrements) | username, passwordHash, fullName, role, active, email, permissions, sessionVersion, mfaSecret, etc. | hasMany: requests, devices, sessions, auditLogs, faceChecks, voiceChecks, appointments, etc. |
| Service | `services` | id | code, title, description, fee, estimatedDays, active, requirements, departmentId | hasMany: requests, verificationSessions, consulateServices |
| ConsularRequest | `consular_requests` | id | trackingCode, applicantName, phone, nationalId, status, paymentStatus, serviceId, userId, formData | belongsTo: Service, User; hasMany: documents, payments, invoices, etc. |
| PassportFamilyMemberApplication | `passport_family_member_applications` | id | requestId, fullName, relationship, status | belongsTo: ConsularRequest |
| Document | `documents` | id | requestId, originalName, storedName, mimeType, size, category, status, ocrStatus, ocrData | belongsTo: ConsularRequest |
| RequestEvent | `request_events` | id | requestId, status, fromStatus, message, actor | belongsTo: ConsularRequest |
| VerificationSession | `verification_sessions` | id | userId, requestId, serviceId, status, consentAt, expiresAt | belongsTo: User, Service; hasMany: faceChecks, voiceChecks |
| FaceCheck | `face_checks` | id | sessionId, userId, challengeHash, status, score, mediaRef | belongsTo: VerificationSession, User |
| VoiceCheck | `voice_checks` | id | sessionId, userId, challengeHash, status, score, mediaRef | belongsTo: VerificationSession, User |
| Payment | `payments` | id | requestId, amount, reference, status, method, invoiceId, currency, gatewayRef, gatewayTxId | belongsTo: ConsularRequest; belongsTo: Invoice |
| Announcement | `announcements` | id | title, body, published | — |
| Complaint | `complaints` | id | trackingCode, subject, message | — |
| AuditLog | `audit_logs` | id | userId, action, details, ipAddress, createdAt | belongsTo: User |
| Consulate | `consulates` | id | name, code, address, phone, active | hasMany: users, services |
| ApplicantProfile | `applicant_profiles` | id | userId, nationalId, fatherName, dateOfBirth, placeOfBirth, gender, maritalStatus, address, province, district, village | belongsTo: User |
| FamilyMember | `family_members` | id | userId, fullName, relationship, nationalId, dateOfBirth | belongsTo: User |
| ApplicantIdentityDocument | `applicant_identity_documents` | id | userId, documentType, documentNumber, issueDate, expiryDate, issuingAuthority | belongsTo: User |
| FamilyIdentityDocument | `family_identity_documents` | id | familyMemberId, documentType, documentNumber | belongsTo: FamilyMember |
| ConsulateJurisdiction | `consulate_jurisdictions` | id | consulateId, province, district | belongsTo: Consulate |
| ConsulateService | `consulate_services` | id | consulateId, serviceId, active, price | belongsTo: Consulate, Service |
| AppointmentSlot | `appointment_slots` | id | consulateId, serviceId, startTime, endTime, capacity, booked, active, date | belongsTo: Consulate, Service |
| Appointment | `appointments` | id | userId, slotId, serviceId, status, bookedAt, attendedAt | belongsTo: User, Service; belongsTo: AppointmentSlot |
| OTPVerification | `otp_verifications` | id | userId, channel, phoneHash, codeHash, purpose, expiresAt, consumedAt, attempts | belongsTo: User |
| Notification | `notifications` | id | userId, phone, channel, language, templateKey, payload, status, sentAt, dedupeKey | belongsTo: User |
| AssignmentHistory | `assignment_histories` | id | userId, fromConsulateId, toConsulateId, reason, assignedById | belongsTo: User |
| Message | `messages` | id | userId, requestId, body | belongsTo: User |
| Department | `departments` | id | code, title, titlePs, titleEn | — |
| ExchangeRate | `exchange_rates` | id | baseCurrency, targetCurrency, rate, source, status, isManual, expiresAt, createdBy | — |
| ExchangeRateLog | `exchange_rate_logs` | id | exchangeRateId, previousRate, newRate, source, changedBy, note | belongsTo: ExchangeRate |
| ExchangeRateFetchLog | `exchange_rate_fetch_logs` | id | ok, message, httpStatus, durationMs, trigger | — |
| RateSetting | `rate_settings` | id (string default) | autoFetch, staleAfterMinutes, maxAgeMinutes, maxJumpPercent, roundingUnit, invoiceValidHours | — |
| Tariff | `tariffs` | id | serviceId, consulateId, priceUsdCents, startsAt, endsAt, reason, previousId, createdBy | belongsTo: Service, Consulate |
| Invoice | `invoices` | id | number, requestId, tariffId, originalAmount, originalCurrency, discountAmount, exchangeRate, convertedAmount, lineItems, status, issuedAt, validUntil, issuedById | belongsTo: ConsularRequest; hasMany: payments |
| ThemeConfig | `theme_configs` | id | version, status, name, config, note, createdBy, publishedBy, publishedAt | — |
| Media | `media` | id | storedName, mimeType, size, width, height, alt, createdBy | — |
| SeoSetting | `seo_settings` | id (string default) | siteName, siteUrl, defaultLang, twitterHandle, defaultOgMediaId, robotsExtra, updatedBy | — |
| SeoPage | `seo_pages` | id | page, title, description, mediaId, updatedBy | — |
| Redirect | `redirects` | id | source, target, statusCode, active, createdBy | — |
| HistoryPeriod | `history_periods` | id | name, startDate, endDate, isActive | — |
| HistoryItem | `history_items` | id | periodId, title, content, date, order, active | belongsTo: HistoryPeriod |
| MessengerLink | `messenger_links` | id | userId, platform, link, active, createdAt, expiresAt | belongsTo: User |
| MessengerLinkCode | `messenger_link_codes` | id | linkId, code, phoneHash, consumedAt, expiresAt, attempts | belongsTo: MessengerLink |
| BotSetting | `bot_settings` | id | key, value, description, updatedBy | — |
| FaceProfile | `face_profiles` | id | userId, templateHash, quality, enrolledAt, updatedAt, active | belongsTo: User |
| FaceChallenge | `face_challenges` | id | userId, type, challenge, origin, rpId, userHandle, credentialIds, expiresAt, consumedAt, attempts, ipAddress | belongsTo: User |
| BiometricEvidence | `biometric_evidence` | id | userId, type, mediaRef, status, score, createdAt, reviewedBy, reviewedAt, reviewNote | belongsTo: User |
| UsedAudioHash | `used_audio_hashes` | id | hash, expiresAt | — |
| Partner | `partners` | id | name, type, contactPerson, phone, email, address, active, contractStart, contractEnd | — |
| FxRate | `fx_rates` | id | baseCurrency, targetCurrency, rate, source, isManual, createdBy, expiresAt | — |
| Transfer | `transfers` | id | reference, amount, currency, status, sourceAccount, destinationAccount, gatewayRef, gatewayTxId, failureCode, verifiedAt, createdBy | — |
| TransferEvent | `transfer_events` | id | transferId, status, message, actor, createdAt | belongsTo: Transfer |
| RequestApproval | `request_approvals` | id | requestId, step, status, approverId, reason, approvedAt | belongsTo: ConsularRequest |
| Attendance | `attendance` | id | userId, date, checkIn, checkOut, status, notes | belongsTo: User |
| SecurityEvent | `security_events` | id | userId, eventType, severity, description, ipAddress, userAgent, createdAt | belongsTo: User |
| RateBucket | `rate_buckets` | id | key, count, windowStart, windowEnd, resetAt | — |
| SupportTicket | `support_tickets` | id | userId, subject, message, status, priority, assignedTo, createdAt, resolvedAt | belongsTo: User |
| DocumentAccessGrant | `document_access_grants` | id | documentId, grantedToUserId, grantedBy, grantedAt, expiresAt, accessType | belongsTo: Document, User |
| ConsulateHoliday | `consulate_holidays` | id | consulateId, date, name, isRecurring | belongsTo: Consulate |
| WorkflowDefinition | `workflow_definitions` | id | code, name, description, active, version | — |
| WorkflowVersion | `workflow_versions` | id | definitionId, version, isPublished, createdAt, createdBy | belongsTo: WorkflowDefinition |
| WorkflowStep | `workflow_steps` | id | versionId, stepCode, stepName, order, approverRole, slaHours, isRequired | belongsTo: WorkflowVersion |
| WorkflowInstance | `workflow_instances` | id | versionId, requestId, currentStepId, status, startedAt, completedAt | belongsTo: WorkflowVersion, ConsularRequest |
| WorkflowAction | `workflow_actions` | id | instanceId, stepId, actorId, action, comment, createdAt | belongsTo: WorkflowInstance, WorkflowStep, User |
| RequestAssignment | `request_assignments` | id | requestId, assignedToUserId, assignedByUserId, assignedAt, status, notes | belongsTo: ConsularRequest, User |
| SlaEvent | `sla_events` | id | requestId, eventType, triggeredAt, resolvedAt, slaHours | belongsTo: ConsularRequest |
| SlaExtension | `sla_extensions` | id | requestId, requestedBy, reason, hours, approved, approvedBy, approvedAt | belongsTo: ConsularRequest, User |
| GovExchange | `gov_exchanges` | id | exchangeType, requestId, payload, response, status, createdAt | — |
| BiometricDevice | `biometric_devices` | id | serialNumber, name, type, location, status, lastSyncAt, registeredBy | — |
| ArchiveRecord | `archive_records` | id | requestId, archiveNumber, archivedById, archivedAt, note | belongsTo: ConsularRequest, User |
| IssuanceRecord | `issuance_records` | id | requestId, docType, documentNumber, issuedById, issuedAt, fileDocumentId, note | belongsTo: ConsularRequest, User |
| MobileDevice | `mobile_devices` | id (string) | userId, label, platform, appVersion, firstSeenAt, lastSeenAt, revokedAt | belongsTo: User |
| MobileSession | `mobile_sessions` | id (uuid) | userId, deviceId, familyId, refreshHash, accessHash, accessExpiresAt, idleExpiresAt, absoluteExpiresAt, rotatedAt, revokedAt, revokedReason, ipHash, userAgent | belongsTo: User |
| MobileMfaChallenge | `mobile_mfa_challenges` | idHash (string) | userId, deviceId, deviceLabel, platform, appVersion, ipHash, expiresAt, attempts | belongsTo: User |
| WebAuthnCredential | `webauthn_credentials` | id | userId, credentialID, publicKey, counter, transports, aaguid, credentialType, backedUp, deviceLabel, lastUsedAt, revokedAt, revokedReason | belongsTo: User |
| WebAuthnChallenge | `webauthn_challenges` | id | userId, type, challenge, origin, rpId, userHandle, credentialIds, expiresAt, consumedAt, attempts, ipAddress | belongsTo: User |

---

## New Models for Educational Video Platform (Phase 4 / Stage 7)

These models do NOT exist in the Prisma schema. They are new Laravel-only models:

| Laravel Model | Migration Table | Primary Key | Description |
|--------------|----------------|-------------|-------------|
| CourseCategory | `course_categories` | id | Categories for educational courses |
| Course | `courses` | id | Educational courses |
| EducationalVideo | `educational_videos` | id | Video content within courses |
| VideoSubtitle | `video_subtitles` | id | Subtitle files per language |
| CourseEnrollment | `course_enrollments` | id | User enrollment in courses |
| VideoProgress | `video_progress` | id | User watch progress per video |
| CourseCompletion | `course_completions` | id | Course completion records |

---

## Column Type Mapping

| Prisma Type | Laravel Migration Type | Notes |
|-------------|----------------------|-------|
| String | `string` or `text` | cuid fields use `string`, long text uses `text` |
| String @unique | `string()->unique()` | Unique constraint |
| String? | `string()->nullable()` | Nullable |
| Int | `integer` | Default 0 if specified |
| Int? | `integer()->nullable()` | Nullable |
| Boolean | `boolean` | Default as specified |
| DateTime | `timestamp` or `dateTime` | `nullable()` if optional |
| DateTime? | `timestamp()->nullable()` | Nullable |
| Float | `decimal(10,2)` | For scores |
| JSON | `json` | For formData, ocrData, etc. |
| @default(cuid()) | `string` with PHP uniqid() or Laravel Str::uuid() | Generated in model |
| @default(uuid()) | `string()->unique()` | UUID as string |
| @@index([cols]) | `$table->index(cols)` | Composite index |
| @@unique([cols]) | `$table->unique(cols)` | Composite unique |

---

## Database Configuration

Laravel uses a **separate local PostgreSQL database** for development. The existing Prisma/Next.js database is never modified.

- **Host**: `localhost` (or Docker service name `laravel-db`)
- **Port**: `5432`
- **Database**: `acms_laravel_dev`
- **Username**: `acms_laravel`
- **Password**: Generated locally (never production secrets)

---

## Files Created

- `docs/DATABASE-MAPPING.md` — This document
- `laravel-backend/database/migrations/` — Laravel migration files
- `laravel-backend/database/factories/` — Model factories for testing
- `laravel-backend/database/seeders/` — Database seeders
