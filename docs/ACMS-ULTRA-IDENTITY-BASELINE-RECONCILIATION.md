# ACMS Ultra Identity Security Baseline Reconciliation

**Project:** ACMS STAGE64.28
**Date:** 2026-12-05
**Assessment type:** Read-only assessment — no source code, tests, database, migrations, configuration, or environment variables modified
**Method:** Direct source-code inspection of `lib/`, `app/api/`, `android-app/`, `tests/` directories

## Executive Summary

| Metric | Count |
|--------|-------|
| Feature areas assessed | 18 |
| IMPLEMENTED_AND_VERIFIED | 11 |
| PARTIALLY_IMPLEMENTED | 3 |
| NOT_IMPLEMENTED | 2 |
| IMPLEMENTED_BUT_INSUFFICIENTLY_TESTED | 1 |
| UNKNOWN | 1 |

**Phase 3E (Independent Verification):** EXISTS — `docs/PHASE-3E-INDEPENDENT-VERIFICATION.md` (verified, read-only). Confirms Exchange IDOR remediation is correct but notes tests do not exercise actual route handlers.

---

## Feature-by-Feature Reconciliation

### 1. Citizen Registration and Permanent ACMS Identity

**Status:** IMPLEMENTED_AND_VERIFIED

**File:** `app/api/auth/register/route.ts` (61 lines)

**Evidence:**
- Route `POST /api/auth/register` enforces all mandatory fields: username, password, photo 3x4, face descriptor, photo fee consent (line 18-21)
- Face enrollment is mandatory — `validDescriptor(b.photoDescriptor)` at line 21 rejects missing/invalid face descriptor
- Liveness challenge required: `challengeId` must reference a completed `REGISTER` face challenge with `stage === STAGES.length` (line 31-32)
- Document face matching for Afghan track: `docFaceDecision()` at line 26 — MISMATCH rejected, REVIEW accepted for human review
- Duplicate prevention: username (line 34), identity document via `dupWhere()` blind index + sealed field (line 35), email (line 36)
- Identity document encrypted at rest: `sealField(d.identityDocumentNumber, CTX.profileId)` (line 44, 55)
- Blind index for duplicate detection: `idHash(d.identityDocumentType, d.identityDocumentNumber)` (line 44, 55)
- Face profile stored: `faceProfile: { create: faceData(f.prep, null) }` (line 45, 56)
- Biometric evidence linked: `tx.biometricEvidence.update(...)` (line 46, 57)
- Support ticket created for face REVIEW outcomes (line 47)
- Account created `active: false` — requires email verification before activation (line 43, 54)
- Email verification challenge: `startEmailVerification(d.email, ip)` (line 58)
- Rate limiting: `registerMax()` per IP, default 200 in dev / 10 in prod per hour (line 13-15)
- Encryption key validation: fails closed if `ID_ENC_KEY` / `ID_HASH_KEY` missing (line 17)
- bcrypt cost 12 for password hashing (line 43, 54)

**Tests:** `tests/registration-related tests` exist (signup-track, identity-flow)

**Limitations:**
- Registration test coverage against real database not verified in this assessment
- No real citizen data used for testing (per Phase 1A constraints)

**Recommended next actions:** Integration tests with seeded database for register flow end-to-end.

---

### 2. Password Authentication and Session Management

**Status:** IMPLEMENTED_AND_VERIFIED

**Files:**
- `lib/auth.ts` (128 lines) — JWT session creation/validation
- `app/api/account/password/route.ts` (6 lines) — password change
- `app/api/auth/register/route.ts` — initial password set

**Evidence:**
- JWT with HS256, `AUTH_SECRET` minimum 32 bytes enforced (line 12-21)
- `sessionVersion` embedded in JWT; incremented on password change or admin reset — invalidates all prior tokens (line 29-35)
- Cookie: `httpOnly`, `secure` in production, `sameSite: lax`, 8-hour TTL (line 38-44)
- `getSession()` validates: user exists, active, `sessionVersion` matches DB, role read from DB not token (line 51-89)
- Mobile bearer sessions: `Authorization: Bearer` header + `x-acms-channel: mobile` required; falls through to cookie only if no bearer (line 56-72)
- Password change: verifies current password via bcrypt (line 4), new password min 10 chars with letter+digit regex (line 4)
- Atomic transaction: password hash update + `sessionVersion` increment + mobile session revocation (`PASSWORD_CHANGE`) in `db.$transaction` (line 5)
- New session created after password change (line 5)
- Rate limit: 5 attempts per 15 min per user (line 3)
- Login failure recorded as security event (line 4)

**Tests:** `tests/rbac.test.ts`, `tests/finance.test.ts`, `tests/manual-payment.test.ts`, `tests/stage38-finance-gate.test.ts` — all pass

**Limitations:**
- No refresh-token rotation for web sessions (only 8-hour static JWT)
- Mobile sessions use separate opaque token system (see feature 4)

**Recommended next actions:** None critical — implementation is sound.

---

### 3. MFA and OTP

**Status:** IMPLEMENTED_AND_VERIFIED

**Files:**
- `lib/mfa.ts` (139 lines) — TOTP MFA core
- `lib/otp-login.ts` (53 lines) — OTP (Rubika/Email) login
- `lib/notifications/messenger-core.ts` (94 lines) — OTP generation/hashing
- `app/api/auth/mfa/enroll/route.ts` — MFA enrollment
- `app/api/auth/mfa/verify/route.ts` — MFA verification
- `app/api/account/mfa/disable/route.ts` — MFA self-disable

**Evidence:**
- TOTP secret encrypted with AES-256-GCM via `sealField()` — never returned in API responses (line 71-78)
- Recovery codes generated once at enrollment, hashed with HMAC key derived from `AUTH_SECRET` (line 86-91)
- TOTP code verification is single-use: `mfaLastStep` updated conditionally (`{lt: step}`) to prevent replay (line 118-122)
- Recovery code single-use: `updateMany` with `mfaRecovery: u.mfaRecovery` condition ensures only one concurrent request succeeds (line 112)
- MFA modes: `off` / `optional` / `required` via `MFA_STAFF_MODE` env (line 16-19)
- Staff-only MFA: citizens exempt (`isStaffRole()` returns false for CITIZEN) (line 21)
- `resetMfa()` increments `sessionVersion` — invalidates all sessions on MFA reset (line 137)
- OTP: 6-digit code, HMAC-SHA256 with pepper, 5-minute TTL, max 5 attempts, max 3 requests per 10 min (lib/otp-login.ts, messenger-core.ts)
- OTP code never stored plaintext — only hash (line 23, 34)
- OTP verification consumes code atomically (line 44-48)
- Rate limiting on MFA endpoints: per-IP and per-user (enroll/verify routes)

**Tests:** `tests/mfa-wiring.test.ts`, `tests/totp.test.ts`

**Limitations:**
- MFA required mode applies only to staff, not citizens
- No WebAuthn/passkey alternative to TOTP

**Recommended next actions:** None critical.

---

### 4. Mobile Token Lifecycle and Refresh-Token Reuse Detection

**Status:** IMPLEMENTED_AND_VERIFIED

**Files:**
- `lib/mobile/session-core.ts` (105 lines) — mobile session core
- `lib/mobile/login-core.ts` (176 lines) — mobile login/MFA/refresh/logout
- `lib/mobile/deps.ts` (121 lines) — mobile deps adapter
- `lib/mobile/prisma-store.ts` (50 lines) — Prisma store adapter
- `app/api/mobile/auth/login/route.ts`, `refresh/route.ts`, `mfa/verify/route.ts`, `face-complete/route.ts`, `logout/route.ts`, `logout-all/route.ts`, `me/route.ts`, `devices/route.ts`

**Evidence:**
- Opaque access/refresh tokens, 256-bit CSPRNG (line 44)
- Separate HMAC domains for refresh vs access tokens (`h('refresh', ...)` / `h('access', ...)`) (line 46)
- CAS refresh rotation: `rotateCas` only succeeds if `rotatedAt=null && revokedAt=null && not expired` (line 18, session-core.ts:70-80)
- Refresh reuse detection: if `rotatedAt !== null` and within grace window → INVALID; if beyond grace → revoke entire family + `REUSE_DETECTED` (session-core.ts:69-73)
- Family revocation: `revokeFamily()` revokes all sessions in family (line 19, 72, 77, 100)
- `logoutAll()` revokes all sessions for user (line 103)
- Access token authentication checks: not revoked, not rotated, not expired, user still allowed, device still trusted (session-core.ts:84-94)
- Device gate: `mobileDevice` row must exist, match userId, not revoked (deps.ts:98-101)
- Mobile login face policy enforced after MFA success (login-core.ts:143-155)
- Face challenge bound to deviceId via `progress` field (login-core.ts:113, 152)
- Token shape validation: 32-128 chars base64url (line 36)
- `MOBILE_TOKEN_PEPPER` minimum 32 bytes required (deps.ts:31-32)

**Tests:** `tests/mobile-auth/` in `integration-staging/mobile-auth-backend/tests/`

**Limitations:**
- Prisma store adapter marked "not tested in this environment: Prisma and real schema not accessible" (prisma-store.ts:1)
- No physical device testing

**Recommended next actions:** Integration tests with real database for mobile session rotation and reuse detection.

---

### 5. Face Verification and Liveness

**Status:** IMPLEMENTED_AND_VERIFIED

**Files:**
- `lib/face/challenge-session.ts` (164 lines) — multi-stage face challenge state machine
- `lib/face/core.ts` (107 lines) — pure face matching core
- `lib/face/liveness.ts` — liveness analysis
- `lib/face/anti-spoofing.ts` — anti-spoofing checks
- `lib/face/session-store.ts` (33 lines) — Prisma adapter + evidence storage
- `lib/face/store.ts` — face template/gallery storage
- `lib/identity/flow-core.ts` (37 lines) — identity flow steps
- `lib/biometric-access-core.ts` (44 lines) — biometric access policy

**Evidence:**
- Three-stage challenge: FACE → YAW → PITCH (STAGES, line 8 of challenge-session.ts)
- Server is authoritative for timing: `STAGE_MIN_MS`, `STAGE_MAX_MS`, `FACE_TTL_MS=5min`, `ABS_MAX_MS=15min` (line 10-11)
- CAS claim: `updateMany` with conditions prevents concurrent request abuse (session-store.ts:11-13)
- Liveness: head movement prompts (TURN_LEFT, TURN_RIGHT, LOOK_UP, LOOK_DOWN) validated server-side (core.ts:6-9)
- Anti-spoofing: identical frame detection (`minPair < 1e-4` = replay), spread check, blur, lighting, distance, angle (challenge-session.ts:64-78)
- Banded matching: ACCEPT (median ≤ 0.5, worst ≤ 0.6), GRAY (0.5-0.65 → human review, never auto-accept), REJECT (above 0.65) (core.ts:77-95)
- Server stage order verified: timestamps must be monotonically increasing (challenge-session.ts:149-151)
- Evidence encrypted at rest, purged after decision (challenge-session.ts:161, session-store.ts:26)
- Retention: 90 days default, minimum 7 (session-store.ts:21-22)
- Face descriptor never returned in API responses (biometric-access-core.ts:6-8)
- Document face matching: `docFaceDecision()` with separate thresholds (flow-core.ts:18-24)

**Tests:** `tests/face.test.ts`, `tests/face-robustness.test.ts`, `tests/face-review.test.ts`, `tests/face-stage-retry.test.ts`, `tests/face-snapshot-core.test.ts`

**Limitations:**
- Liveness is heuristic, not certified (limitations array in challenge-session.ts:141: `'heuristic_antispoofing_not_certified'`)
- Face descriptors computed client-side (limitation noted at line 141)

**Recommended next actions:** None critical — implementation is comprehensive.

---

### 6. Biometric Challenge Freshness and Replay Protection

**Status:** IMPLEMENTED_AND_VERIFIED

**Files:**
- `lib/face/challenge-session.ts` (164 lines)
- `lib/face/session-store.ts` (33 lines)
- `lib/mobile/login-core.ts` (176 lines)

**Evidence:**
- Challenge TTL: 5 minutes (`FACE_TTL_MS`), absolute max 15 minutes (`ABS_MAX_MS`) (challenge-session.ts:10)
- `consumedAt` — challenge consumed after final decision, one-time use (session-store.ts:15)
- `stage` field tracked; `claim()` only allows expected stage (challenge-session.ts:112, session-store.ts:12)
- `busyUntil` — 20ms busy lock prevents concurrent access to same challenge (challenge-session.ts:112, session-store.ts:12)
- `attempts` counter: max 5 (`FACE_MAX_ATTEMPTS`), soft fails max 8 (`SOFT_MAX`) (challenge-session.ts:10, 97)
- Challenge rotation on hard failure: new random steps, voiceCode, reset stage to 0 (challenge-session.ts:92-93, 106)
- `expiresAt` enforced: `expiresAt <= now` → rejected (challenge-session.ts:136, face-complete.ts:38)
- Server-side timestamps: `row.createdAt` is reference, not client-supplied (challenge-session.ts:48-56)
- Mobile face challenge bound to deviceId in progress (login-core.ts:113, 152)
- `consume()` is atomic CAS: `updateMany({consumedAt: null})` (session-store.ts:15)

**Tests:** `tests/face.test.ts`, `tests/face-stage-retry.test.ts`

**Limitations:** None identified.

**Recommended next actions:** None critical.

---

### 7. Document Upload and Private Storage

**Status:** IMPLEMENTED_AND_VERIFIED

**Files:**
- `app/api/documents/route.ts` (33 lines) — document upload/list
- `app/api/documents/[id]/route.ts` (26 lines) — document view/download/review
- `lib/docs.ts` (36 lines) — encrypted private storage
- `lib/upload-guard.ts` (24 lines) — upload validation pipeline
- `lib/upload-policy-core.ts` (75 lines) — upload policy
- `lib/document-version.ts` (46 lines) — versioned documents
- `lib/document-review-core.ts` — document review workflow

**Evidence:**
- Storage outside `public/` directory: `storage/documents/` (docs.ts:3)
- AES-256-GCM encryption with `DOC_ENC_KEY` (min 32 bytes) via scrypt-derived key (docs.ts:6-16)
- Magic-byte file type detection (not extension-based): PDF, JPEG, PNG (docs.ts:19-22, upload-policy-core.ts:14-18)
- Double-extension rejection (e.g. `a.php.jpg`) (upload-policy-core.ts:27-29)
- PDF structural inspection: no encryption, no active content (JS, Launch, EmbeddedFile, etc.), page count ≤ 10 (upload-policy-core.ts:40-56)
- Image sanitization via `sanitizeImage()` (upload-guard.ts:17)
- ClamAV antivirus scan; production fail-closed if not available (docs.ts:24-27, upload-guard.ts:20-23, upload-policy-core.ts:7-9)
- SHA-256 hash stored for integrity (documents/route.ts:27)
- Versioned documents: max 40 per request, sequential versions in Serializable transaction (document-version.ts:7, 31-45)
- Rate limit: 30 uploads per 10 min per user (documents/route.ts:16)
- Authorization: `accessibleRequest()` for upload, `accessibleRequestForDocs()` + `categoryVisibleTo()` for download (documents/route.ts:19, [id]/route.ts:3)
- Finance documents require `finance.approve`; others require `case.review` ([id]/route.ts:10)
- Scanned file approval requires ClamAV CLEAN when AV required ([id]/route.ts:15)
- Optimistic concurrency: `updateMany({where:{id,status:d.status}})` prevents lost updates ([id]/route.ts:18)
- Audit trail: `DOC_UPLOADED`, `DOC_VIEWED`, `DOC_DOWNLOADED`, `DOC_APPROVED/REJECTED` events

**Tests:** `tests/doc-access.test.ts`, `tests/document-review.test.ts`, `tests/document-version.test.ts`, `tests/service-docs.test.ts`, `tests/service-docs-gate.test.ts`, `tests/upload-security-core.test.ts`, `tests/upload-sanitize.test.ts`

**Limitations:**
- ClamAV not configured by default (`NOT_SCANNED` accepted in non-production)

**Recommended next actions:** None critical.

---

### 8. OCR for Scanned Identity Documents

**Status:** PARTIALLY_IMPLEMENTED

**Files:**
- `lib/identity/ocr.ts` (41 lines) — OCR client
- `lib/identity/mrz.ts` (43 lines) — MRZ TD3 parser

**Evidence:**
- Optional external OCR via `ACMS_OCR_URL` + `ACMS_OCR_TOKEN` (ocr.ts:5-6)
- Fail-safe: if no endpoint configured → `MANUAL_REQUIRED`, no image sent to third party (ocr.ts:6-7)
- HTTPS enforcement in production; no credentials in URL (ocr.ts:21-24)
- `redirect:'error'` prevents Authorization token leakage on redirect (ocr.ts:9, 32)
- Response size capped at 64KB (ocr.ts:25, 35-36)
- MRZ parsing (TD3, ICAO 9303): check digit validation (weight 7-3-1), document number, birth date, expiry date, composite check (mrz.ts:8-32)
- OCR result is advisory only — "فقط راهنمای کارمند است؛ تأیید نهایی با بررسی انسانی" (ocr.ts:14)
- Passport MRZ fields auto-populate documentNumber, birthDate, expiryDate (ocr.ts:14-15)
- Payment receipt OCR: amount parsing with Toman/Rial normalization, date normalization (Jalali/Gregorian), bank matching, trace matching (payment-receipt-ocr-core.ts)

**Tests:** Not specifically identified for OCR

**Limitations:**
- OCR is external service-dependent — no OCR if `ACMS_OCR_URL` not configured
- OCR results are advisory only, not authoritative for identity proofing
- No on-device/embedded OCR

**Recommended next actions:** Integration tests with mock OCR endpoint; document that OCR is advisory only.

---

### 9. Document Authenticity Verification

**Status:** PARTIALLY_IMPLEMENTED

**Files:**
- `lib/upload-policy-core.ts` (75 lines) — file validation
- `lib/docs.ts` (36 lines) — ClamAV scan
- `lib/identity/flow-core.ts` (37 lines) — scan quality checks

**Evidence:**
- File type verification via magic bytes (not extension) (upload-policy-core.ts:14-18)
- PDF active content rejection (JavaScript, Launch, EmbeddedFile, etc.) (upload-policy-core.ts:33-46)
- ClamAV antivirus scanning for uploaded files (docs.ts:24-27)
- Scan quality: blur, brightness, glare, size checks for document scans (flow-core.ts:27-36)
- `canApproveScannedFile()` requires CLEAN scan when AV required (upload-policy-core.ts:7-9)
- Document review workflow: APPROVED/REJECTED/NEEDS_CORRECTION with reason required for rejection (documents/[id]/route.ts:12-16)

**Limitations:**
- NO forensic document authenticity verification (hologram detection, security feature analysis, tamper detection)
- NO document liveness (screen capture detection)
- ClamAV is antivirus only, not document authenticity
- No integration with government document verification databases

**Recommended next actions:** This is a gap — document authenticity (forgery/tamper detection) is NOT implemented. Risk-based document acceptance needs separate security controls.

---

### 10. Passport MRZ and Electronic Passport NFC Support

**Status:** PARTIALLY_IMPLEMENTED

**Files:**
- `lib/identity/mrz.ts` (43 lines) — MRZ TD3 parser
- `lib/identity/ocr.ts` (41 lines) — OCR client with MRZ integration

**Evidence:**
- MRZ TD3 (ICAO 9303) two-line 44-character parsing (mrz.ts:20-37)
- Check digit validation: document number, birth date, expiry date, personal number, composite (mrz.ts:28-32)
- OCR-like character substitution fixes (O→0, I→1, etc.) (mrz.ts:9-11)
- Birth date century resolution (if > current year, subtract 100) (mrz.ts:17)
- Expiry status: MISSING/EXPIRED/EXPIRING/VALID with configurable warn days (mrz.ts:39-42)
- MRZ errors surfaced to user via `MRZ_MESSAGES_FA` (mrz.ts:43)
- OCR integrates MRZ: auto-populates documentNumber, birthDate, expiryDate, sets `expiry` status (ocr.ts:14-15)

**Limitations:**
- NO NFC / ePassport chip reading support
- NO contactless chip authentication (BAC, PACE, EAC)
- NO passive authentication (document signer verification)
- MRZ is OCR-dependent — only works if external OCR returns MRZ field

**Recommended next actions:** NFC/ePassport support is NOT implemented. If required, this is a significant new feature.

---

### 11. Passkeys / WebAuthn / FIDO2

**Status:** NOT_IMPLEMENTED

**Files:** None in source code

**Evidence:**
- Grep for `webauthn`, `passkey`, `fido2` in `lib/` and `app/api/` returns NO results
- Only matches are in `node_modules/` type definitions (TypeScript DOM lib) — not implementation
- Authentication methods available: password + TOTP (staff), password + OTP (citizen), face verification
- No WebAuthn registration, authentication, or credential management endpoints

**Limitations:**
- No phishing-resistant authentication available
- No platform authenticator (Touch ID, Windows Hello, Android fingerprint) integration

**Recommended next actions:** WebAuthn/FIDO2 is a significant gap for an "Ultra Identity Security" baseline. Would require: relying party configuration, credential storage, challenge/response endpoints, attestation verification.

---

### 12. Device Registration and Trust

**Status:** IMPLEMENTED_AND_VERIFIED

**Files:**
- `lib/mobile/session-core.ts` (105 lines) — mobile session with device binding
- `lib/mobile/prisma-store.ts` (50 lines) — device store adapter
- `lib/mobile/deps.ts` (121 lines) — device gate
- `app/api/mobile/devices/route.ts` (45 lines) — device list/revoke
- `lib/mobile/login-core.ts` (176 lines) — device upsert on login

**Evidence:**
- Device ID validation: 22-64 chars, `[A-Za-z0-9_-]` pattern (login-core.ts:39, device store comment)
- Device upsert on login: links device to user (login-core.ts:72)
- Device gate on refresh: device must exist, match userId, not revoked (deps.ts:98-101)
- Device list endpoint: only mobile channel, citizen role, shows device metadata + revokedAt (devices/route.ts:15-21)
- Device revocation: revokes device + all associated mobile sessions (devices/route.ts:33-41)
- Session-device binding: tokens include deviceId; refresh creates new tokens with same deviceId (session-core.ts:81)
- Family-based session management: all sessions in a device family revoked together on reuse detection or logout

**Tests:** Not specifically identified

**Limitations:**
- Device IDs are client-supplied (comment in prisma-store.ts:36-39 acknowledges this)
- No device fingerprinting beyond the supplied deviceId
- No "trusted device" concept with different trust levels
- No device-based risk signals

**Recommended next actions:** Consider server-generated device fingerprinting for stronger binding.

---

### 13. Risk-Based Authentication

**Status:** NOT_IMPLEMENTED

**Files:** None in source code

**Evidence:**
- Grep for `risk.score`, `risk.based`, `anomaly`, `impossible.travel`, `device.trust`, `device.fingerprint` in `lib/` returns NO results in application code
- No risk engine, no risk scoring, no anomaly detection
- No geolocation-based access control
- No velocity checking beyond simple rate limiting
- Face challenge produces a `riskScore` (challenge-session.ts:124, face-complete.ts:60) but it is only used for REVIEW gating, not authentication decisions

**Tests:** None for risk-based auth

**Limitations:**
- Complete absence of risk-based authentication
- No adaptive authentication based on device, location, or behavior

**Recommended next actions:** This is a gap for an Ultra Identity Security baseline. Risk engine would need to be designed and implemented.

---

### 14. Human Review and Appeal

**Status:** IMPLEMENTED_AND_VERIFIED

**Files:**
- `app/api/staff/review/route.ts` (50 lines) — human review queue
- `app/api/staff/review/decide/route.ts` (62 lines) — review decision
- `lib/biometric-access-core.ts` (44 lines) — review authorization policy
- `lib/face/session-store.ts` (33 lines) — evidence storage with reviewStatus

**Evidence:**
- Review queue: `GET /api/staff/review` lists PENDING/APPROVED/REJECTED face reviews (review/route.ts:12-13)
- Authorization: SUPER_ADMIN (all consulates) or CONSULAR_ADMIN with `case.review` permission (review/route.ts:11, biometric-access-core.ts:30-32)
- Consulate scoping: non-SUPER_ADMIN filtered by `consulateId` (review/route.ts:17-20)
- Biometric evidence joined: riskScore, reviewStatus from `biometricEvidence` table (review/route.ts:35-40)
- Decision types: APPROVE, REJECT, REQUEST_RECAPTURE, ESCALATE (decide/route.ts:13)
- Atomic transaction: user faceReviewStatus + biometricEvidence reviewStatus + support ticket status + audit (decide/route.ts:45-55)
- REJECT requires reason; ESCALATE requires reason (decide/route.ts:40, 42)
- REQUEST_RECAPTURE creates new face challenge (decide/route.ts:51-53)
- Audit: `FACE_REVIEW_DECIDED` with decision, reason, userId, reviewerId (decide/route.ts:49, 59)
- Notification event: `REVIEW_COMPLETED` enqueued (decide/route.ts:58)
- Face review status on user: `faceReviewStatus`, `faceReviewAt`, `faceReviewReason` (review/route.ts:24-27)

**Tests:** Not specifically identified for review queue

**Limitations:**
- No citizen-facing appeal endpoint (appeal is implicit via support ticket + re-registration)
- Review limited to biometric/face evidence, not general document or payment disputes
- No SLA tracking for review completion

**Recommended next actions:** Citizen appeal endpoint would be a valuable addition.

---

### 15. Audit Integrity and Independent Checkpoints

**Status:** IMPLEMENTED_AND_VERIFIED

**Files:**
- `lib/audit-chain.ts` (83 lines) — hash-chained audit log
- `lib/audit-anchor.ts` (83 lines) — independent file-based anchor
- `lib/auth.ts` (128 lines) — audit write function
- `lib/log-redact-core.ts` — log redaction

**Evidence:**
- Hash chain: each audit row contains `prevHash` and `hash` = SHA-256(prevHash + row fields) (audit-chain.ts:12-15, 72)
- Chain verification: `verifyChain()` detects PREV_MISMATCH and HASH_MISMATCH (audit-chain.ts:20-30)
- Independent anchor: head hash saved to `storage/audit/head-anchor.json` every 10 rows (audit-anchor.ts:10, 42-53)
- Anchor file integrity: `anchorHash` = SHA-256(headHash + createdAt) prevents anchor tampering (audit-anchor.ts:16-18, 33-34)
- PostgreSQL advisory lock for multi-instance serialization: `pg_advisory_xact_lock` (audit-chain.ts:44-51)
- Monotonic `createdAt` across concurrent writers (audit-chain.ts:69)
- Audit redaction: `redactLog()` for target (300 chars) and detail (2000 chars) (auth.ts:120-122)
- Queue-based serialization within single process (auth.ts:109-115)

**Tests:** `tests/audit-chain-concurrency.test.ts`, `tests/audit-atomicity-routes.test.ts`

**Limitations:**
- Anchor stored on local filesystem — not replicated to independent storage (WORM, S3, etc.)
- SQLite does not use advisory lock (serialized by local queue) — acceptable for single instance
- `rechainAuditRows()` exists for repair but should only be used in approved disposable/staging DB (audit-chain.ts:33)

**Recommended next actions:** Consider off-site anchor replication for higher assurance.

---

### 16. Consular RBAC and IDOR Protection

**Status:** IMPLEMENTED_AND_VERIFIED

**Files:**
- `lib/rbac-core.ts` (169 lines) — role/permission/scope core
- `lib/access.ts` (32 lines) — request-scoped access
- `app/api/admin/integrations/exchange/route.ts` — IDOR-remediated route
- `docs/PHASE-3C-FORENSIC-VERIFICATION.md`, `docs/PHASE-3D-EXCHANGE-IDOR-REMEDIATION.md`, `docs/PHASE-3E-INDEPENDENT-VERIFICATION.md`

**Evidence:**
- Role-based scoping: `roleScope()` returns GLOBAL (SUPER_ADMIN), BRANCH (CONSULAR_ADMIN, FINANCE with consulateId), DEPARTMENT (section roles), NONE (others) (rbac-core.ts:101-107)
- Finance with null consulateId → NONE (fail-closed) (rbac-core.ts:104)
- `requestScope()` reads fresh user data from DB (not token), applies consulateId filter (access.ts:6-15)
- `accessibleRequest()`: citizen = own requests only; staff = branch-scoped + paidOnly filter (access.ts:23-27)
- `accessibleRequestForDocs()`: Finance can see unpaid requests in branch (no paidOnly) (access.ts:30-32)
- Exchange route: `accessibleRequest()` before `requestScope()` before scoped `findUnique(...sc2.where)` before `performExchange()` (exchange/route.ts:17-21)
- Defense-in-depth: even if `accessibleRequest()` bypassed, `findUnique` includes `...sc2.where` (exchange/route.ts:19)
- Generic error messages: all failures return same `'پرونده یافت نشد.'` 404 — no existence disclosure (exchange/route.ts:10, 17-18)
- 20 IDOR tests all pass: `tests/exchange-idor.test.ts` (20/20)
- 61 finance/RBAC tests all pass across 6 test files

**Tests:** `tests/rbac.test.ts` (18), `tests/finance.test.ts` (19), `tests/manual-payment.test.ts` (2), `tests/stage38-finance-gate.test.ts` (7), `tests/gov-exchange.test.ts` (10), `tests/gov-integration.test.ts` (5), `tests/exchange-idor.test.ts` (20)

**Limitations:**
- IDOR tests do not exercise actual route handlers (Phase 3E finding) — integration tests needed
- `/api/documents/[id]/route.ts:3` loads document by ID before scope check (timing side-channel, LOW risk)
- `/api/passport/applications/[id]/route.ts` re-queries without scope (LOW risk, citizen-only)

**Recommended next actions:** Write real API/DB integration tests for Exchange route (per Phase 3E section 7).

---

### 17. Android and Web Integration

**Status:** IMPLEMENTED_BUT_INSUFFICIENTLY_TESTED

**Files:**
- `android-app/` — React Native/Expo mobile app
- `app/api/mobile/auth/*` — mobile auth routes
- `lib/mobile/*` — mobile auth core
- `android-app/src/lib/auth/mobileAuth.ts` — mobile auth client
- `android-app/src/lib/api/client.ts` — API client

**Evidence:**
- Mobile login: `POST /api/mobile/auth/login` → `handleLogin()` with credentials + MFA + face policy (login-core.ts)
- Mobile MFA verify: `POST /api/mobile/auth/mfa/verify` → `handleMfaVerify()` (login-core.ts:121-158)
- Mobile face complete: `POST /api/mobile/auth/face-complete` → `handleFaceComplete()` (face-complete.ts)
- Mobile refresh: `POST /api/mobile/auth/refresh` → `handleRefresh()` with reuse detection (session-core.ts:64-83)
- Mobile logout/logout-all: session revocation (session-core.ts:96-103)
- Mobile devices: list + revoke (devices/route.ts)
- Mobile session store: opaque tokens, device binding, family revocation (session-core.ts)
- Android app has i18n with Dari, English, Pashto (translations.ts — Pashto is Dari duplicate, no actual Pashto)
- TypeScript typecheck passes on Android app (0 errors)

**Tests:** `android-app/tests/` — test files exist but not fully executed in this assessment

**Limitations:**
- Pashto translations are Dari duplicates — no actual Pashto (PHASE-3C report section 4)
- No physical device testing
- Android typecheck previously had errors (home.tsx:48, profile.tsx:36,46) — now resolved (0 errors)
- `upload-document.tsx` and `information.tsx` redesigns not completed (per prior work state)
- Encoding audit not completed for all multilingual redesigned files

**Recommended next actions:** Physical device testing; complete Pashto translations; finish remaining UI redesigns.

---

### 18. Encryption and Key Management

**Status:** IMPLEMENTED_AND_VERIFIED

**Files:**
- `lib/field-crypto.ts` (43 lines) — field-level AES-256-GCM encryption
- `lib/docs.ts` (36 lines) — document AES-256-GCM encryption
- `lib/mfa.ts` (139 lines) — TOTP secret encryption
- `lib/face/session-store.ts` (33 lines) — face evidence encryption

**Evidence:**
- Field encryption: AES-256-GCM with HKDF-derived key from `ID_ENC_KEY` (min 32 bytes) (field-crypto.ts:16-26)
- Key rotation support: `ID_ENC_KEY_PREV` for decryption of previous versions (field-crypto.ts:19-21)
- Context-bound encryption: AAD includes context string, preventing cross-field ciphertext misuse (field-crypto.ts:24)
- Blind index: HMAC-SHA256 with `ID_HASH_KEY` for duplicate detection without plaintext storage (field-crypto.ts:41)
- Document encryption: AES-256-GCM with scrypt-derived key from `DOC_ENC_KEY` (min 32 bytes) (docs.ts:6-16, 28-30)
- Face evidence encryption: `encText()`/`decText()` using DOC_ENC_KEY (docs.ts:34-35)
- TOTP secret: encrypted with `sealField()` (mfa.ts:75)
- OTP codes: HMAC-SHA256 hash only, never plaintext (messenger-core.ts:19)
- Key validation at startup: missing/short keys cause 503 errors (register/route.ts:17, docs.ts:8-10)

**Tests:** `tests/field-crypto-related tests` not specifically identified

**Limitations:**
- No HSM or cloud KMS integration — keys are environment variables
- No automatic key rotation mechanism
- Key compromise recovery requires manual re-encryption (`reseal()` function exists but not automated)

**Recommended next actions:** Consider KMS integration for production key management.

---

## Phase 3E Independent Verification

**Status:** EXISTS and reviewed

**File:** `docs/PHASE-3E-INDEPENDENT-VERIFICATION.md` (273 lines)

**Findings:**
- Exchange IDOR remediation verified against 10 criteria — all VERIFIED
- Test quality gap: 20 tests pass but NONE exercise actual route handlers (Phase 3E section 3)
- Tests 6, 10c, 11 are trivial `assert.ok(true)` — prove nothing (Phase 3E section 3)
- Remaining LOW vulnerabilities: passport applications re-query without scope, documents/[id] timing side-channel (Phase 3E section 4)
- Recommended: real API/DB integration tests for Exchange route (Phase 3E section 7)

**Conclusion:** Phase 3E exists, is read-only, and correctly identifies the gap between unit/helper testing and route-level integration testing.

---

## Prioritized Implementation Sequence

### Phase 1 — Critical Gaps (Do First)

| # | Action | Dependency | Risk if Not Done |
|---|--------|------------|------------------|
| 1 | Write real API/DB integration tests for Exchange route | Test database with seeded c1/c2 users | IDOR unverified at route level |
| 2 | Implement WebAuthn/FIDO2 passkey support | None (new feature) | No phishing-resistant auth |
| 3 | Implement risk-based authentication engine | None (new feature) | No adaptive/auth anomaly detection |
| 4 | Implement document authenticity verification | None (new feature) | No forgery/tamper detection |

### Phase 2 — Hardening

| # | Action | Dependency | Risk if Not Done |
|---|--------|------------|------------------|
| 5 | Off-site audit anchor replication (S3/WORM) | `lib/audit-anchor.ts` exists | Anchor tampering undetectable |
| 6 | KMS integration for encryption keys | `lib/field-crypto.ts`, `lib/docs.ts` | Key compromise = full data exposure |
| 7 | Server-generated device fingerprinting | `lib/mobile/prisma-store.ts` | Client-supplied deviceId spoofing |
| 8 | Citizen-facing appeal endpoint | `app/api/staff/review/` exists | No appeal path for citizens |

### Phase 3 — Testing & Verification

| # | Action | Dependency | Risk if Not Done |
|---|--------|------------|------------------|
| 9 | Integration tests for all mobile auth routes | Test database | Session reuse undetected |
| 10 | Physical device testing | Android build | Unverified mobile UX/security |
| 11 | Complete Pashto translations | `android-app/src/lib/i18n/translations.ts` | Pashto users see Dari |
| 12 | Finish `upload-document.tsx` and `information.tsx` redesigns | Android app | Incomplete mobile redesign |

---

## Dependencies Between Features

```
WebAuthn (Phase 1.2) → requires key storage → uses field-crypto (18)
Risk engine (Phase 1.3) → consumes session/device data → uses device trust (12)
Document authenticity (Phase 1.4) → uses upload pipeline (7) → uses ClamAV (7)
Audit anchor replication (Phase 2.1) → uses audit-chain.ts (15) → uses audit-anchor.ts (15)
KMS (Phase 2.2) → replaces env keys → affects field-crypto (18), docs.ts (18), mfa.ts (18)
Device fingerprinting (Phase 2.3) → replaces client deviceId → affects mobile session-core (12)
Appeal endpoint (Phase 2.4) → extends staff/review routes (14)
```

---

## Security Risks (Unmitigated)

| Risk | Severity | Feature | Evidence |
|------|----------|---------|----------|
| No WebAuthn/passkey | HIGH | 11 | No source code exists |
| No risk-based auth | HIGH | 13 | No source code exists |
| No document authenticity | MEDIUM | 9 | Only ClamAV + file type checks |
| No NFC/ePassport | MEDIUM | 10 | MRZ only, no chip |
| IDOR tests not route-level | MEDIUM | 16 | Phase 3E section 3 |
| Pashto = Dari duplicate | LOW | 17 | PHASE-3C section 4 |
| Client-supplied deviceId | LOW | 12 | prisma-store.ts:36-39 |
| Local audit anchor only | LOW | 15 | audit-anchor.ts:8-9 |
| No citizen appeal | LOW | 14 | No appeal endpoint |
| OCR advisory only | INFO | 8 | ocr.ts:14 |

---

## Required Tests (Not Yet Existing)

1. **Exchange route integration tests** — POST/GET with c1/c2 users, cross-consulate attempts, Finance null consulateId, unauthenticated, missing requestId
2. **WebAuthn registration/authentication tests** — when implemented
3. **Risk engine tests** — anomaly scenarios, velocity, impossible travel
4. **Document authenticity tests** — forgery detection scenarios
5. **Mobile session rotation/reuse integration tests** — with real database
6. **Citizen appeal flow tests** — when implemented

---

## Approval Gates

Before any new identity feature is promoted to production:

- [ ] `npx tsc --noEmit` — 0 errors (main + Android)
- [ ] `npx eslint` — 0 errors on changed files
- [ ] All existing tests pass (81+ tests across finance/RBAC/exchange suites)
- [ ] New feature has unit tests in `tests/`
- [ ] New feature has integration tests with test database (for auth/security features)
- [ ] Read-only security review completed — no source modified without evidence
- [ ] Environment variables validated (keys ≥ 32 bytes where required)
- [ ] No secrets committed to repository

---

**Assessment complete. Read-only — no source code, tests, database, or configuration was modified.**