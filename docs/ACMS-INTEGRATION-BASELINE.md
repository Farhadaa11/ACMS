# ACMS Integration Baseline — Phase 1 Audit

- **Workspace:** `ACMS-STAGE64.28` (repo root; session started in a chat folder, real tree found on Desktop)
- **Date of audit:** 2026-12-12
- **Scope:** Phase 1 only. No application architecture, schema, or Android source was modified to produce this report.
- **Safety:** `.env*` values were never read. Only variable *names* from `*.example` files are listed. The working tree was dirty before the audit and was left untouched.

## 1. Working-tree state (preserve before anything else)

`git status --porcelain` = **74 entries** on `master` (HEAD `f73494f`).

- **Deletions (uncommitted):** `lib/biometric-provider.ts`, `app/api/v1/biometric/challenges/**` (4 routes).
  At HEAD, `biometric-provider.ts` is a fail-closed stub (`PendingBiometricProvider` → `pending_provider`, empty nonce) — never a fake success. Its deletion plus the challenge routes is presumably intentional replacement work; **do not restore blindly, do not commit blindly** — decide in Phase 3.
- **Untracked new work (uncommitted):** `app/api/account/verification-video/`, `app/portal/verification-video/`, `components/face/VideoVerification.tsx`, `components/face/FaceLoginResume.tsx`, `components/super/FaceReviewPanel.tsx`, `app/face-login/`, `android-app/app/face-verified.tsx`, 2 new tests, 6 new docs, and a nested `New folder/` tree (a full second copy of the repo inside the repo — exclusion/ignore risk, see §7).
- **Modified:** ~57 files across web, API, `lib/face/*`, `lib/identity/ocr.ts`, Prisma schemas, Android Expo app, tests.

> Implication: any Phase 2+ work must start from a verified backup/branch of this dirty state. Nothing may be overwritten.

## 2. Current architecture

| Layer | Reality |
|---|---|
| Web | Next.js 15.5.29 / React 18, `app/` App Router. Page groups: public (`/`, visa, exchange, history), auth (`login`, `register`, `signup`, `face-login`*), citizen (`account`, `dashboard`, `documents/[requestId]`, `pay`, `portal/*`), staff (`super`, `messenger`). `*` = untracked. |
| API | **153 `route.ts` files** under `app/api/` (152 tracked − 4 deleted + untracked). Groups: `admin/` 61, `auth/` 21, `account/` 17, `mobile/` 10, `requests/` 6, `cron/` 5, `appointments/` 5, `pay/` 3, misc. |
| AuthN/Z | Middleware (`middleware.ts`) does **no auth** — CSRF (`lib/csrf-core.ts`), CSP nonce (`lib/csp-core.ts`, Report-Only unless enforced), security headers, `noindex`, SEO redirects. Authorization is per-route: web `jose` HS256 cookie `acms_session` 8h (`lib/auth.ts`, `sessionVersion` revocation, role re-read from DB); RBAC 13 roles / ~31 permissions (`lib/rbac-core.ts`), scopes GLOBAL/BRANCH/DEPARTMENT. Mobile: opaque 256-bit access/refresh, HMAC-hashed (`MOBILE_TOKEN_PEPPER`), rotation + reuse-detection (`lib/mobile/session-core.ts`); bearer is authoritative over cookie and CITIZEN-only (`lib/auth.ts:getSession`). `tests/api-route-guards.test.ts` statically enforces guard presence. |
| DB | Prisma 5.22. **Three live schemas kept in exact parity** by `tests/schema-parity-all.test.mjs`: `prisma/schema.prisma` (SQLite), `schema.postgres.prisma`, `schema.sqlite-source.prisma` (generated). Plus a legacy unused `prisma/postgresql/schema.prisma`. No Prisma enums — role/status are `String`. Provider selected by `scripts/db-provider.mjs` (no silent default). |
| Storage | Sensitive files: AES-256-GCM encrypted (scrypt key from `DOC_ENC_KEY`) under `storage/documents/`, random hex names, 0600, outside `public/`, served only via authenticated grant-scoped APIs (`lib/docs.ts`). ClamAV scan (`REQUIRE_AV`, `CLAMD_*`). Public plaintext path exists only for gallery media (`app/api/media/[id]/route.ts`) — must never serve identity files. Orphaned `lib/storage.ts` (S3 provider) imports `@aws-sdk/client-s3`, **absent from package.json**, no known caller. |
| Tests | `node:test` via `tsx` (no jest/vitest). **160 test files** in `tests/`, 30 in `android-app/tests/`, 4 at repo root (duplicated names also in `tests/`). Root `npm test` is one long explicit file list — new tests must be added to it or they silently don't run. |
| i18n | `fa` Dari (RTL), `ps` Pashto (RTL, marked draft/needs native review), `en` (LTR) — `lib/i18n/`. |

## 3. Citizen journey: exists / partial / missing

| # | Step | Status | Evidence |
|---|---|---|---|
| 1 | Register / sign in | **Exists** | `app/signup/page.tsx`, `app/login/`, `app/api/auth/register/route.ts`; mobile `/api/mobile/auth/*` |
| 2 | Document-type selection | **Exists** | `lib/identity/flow-core.ts` (`TAZKIRA/PASSPORT/AMAYESH`), `app/signup/page.tsx` radios. Spec types *passport / paper Tazkira / e-Tazkira* map imperfectly — `AMAYESH` is an extra track; paper-vs-electronic Tazkira split is **not explicit**. |
| 3 | Document upload/capture | **Exists (web)** | `components/face/DocumentUploader.tsx`, `DocumentScan.tsx`, `PhotoField.tsx` (camera/gallery/PDF, 5 MB) |
| 4 | OCR | **Partial — fail-closed** | `lib/identity/ocr.ts`: optional self-hosted `ACMS_OCR_URL` (+Bearer), HTTPS-only in prod, 20 s timeout, 64 KB cap, field allowlist, passport TD3 MRZ checksums (`lib/identity/mrz.ts`). Unconfigured → `MANUAL_REQUIRED`. **No field-level confidence, no provider/model/version returned, binary EXTRACTED/MANUAL only.** Dead duplicate stack: `ocr-foundation.ts`/`ocr-adapters.ts` throw "runtime unavailable" (tests only). |
| 5 | Face capture/compare | **Exists (web), heuristic** | `lib/face/core.ts` 128-d descriptors, 3-band decision ACCEPT≤0.50 / GRAY≤0.65→human REVIEW / REJECT; server re-analysis of 68-pt yaw/pitch traces (`liveness.ts`), anti-spoofing heuristics (`anti-spoofing.ts`). Code states limitations: descriptors client-computed, anti-spoofing **not certified**. No external provider; distance is not a calibrated probability (correctly not presented as one). |
| 6 | Service catalogue + forms | **Exists** | `lib/forms.ts`, `Service.formSchema`, `app/api/services/route.ts`, `app/api/requests/form/route.ts`, `app/dashboard/service/[code]/` |
| 7 | Video 10–25 s + liveness | **Partial, non-conforming** | Untracked: `components/face/VideoVerification.tsx` + `app/api/account/verification-video/route.ts` enforce **3–60 s** (client `MIN_SEC=3/MAX_SEC=60`; server `durationSec` 3–60, *client-declared*). `lib/identity/video-verification.ts:validateDuration` says **15–20 s** — three conflicting ranges, none is the required 10–25 s. Route returns `liveness:'REQUIRES_LIVE_CHALLENGE'` with format/size/duration/scan checks only — honest, but **no liveness analysis of the video exists**. Video ref is stored inside `AuditLog.detail` JSON (`storedName,mime,size,sha256,durationSec,status`); there is **no VideoEvidence model** despite the interface in `video-verification.ts`. |
| 8 | Invoice | **Exists** | `Invoice` model (number, USD cents, FX snapshot, IRT/IRR converted amount, line items JSON, validUntil); `lib/finance-core.ts`, `lib/consular-fees-core.ts` |
| 9 | Payment | **Exists** | `app/api/pay/{route,manual,callback}` — GATEWAY/MANUAL/DEMO (DEMO forced OFF in production), receipt OCR cross-check (`lib/payment-receipt-ocr-core.ts`), finance approve/reject queue |
| 10 | Submit application | **Exists** | `app/api/requests/route.ts` with `Idempotency-Key` → `@@unique([userId, clientSubmissionId])` |
| 11 | Staff review | **Exists (partial)** | `app/api/staff/review{,/decide}` (APPROVE/REJECT/REQUEST_RECAPTURE/ESCALATE + reason + `writeAuditTx`), untracked `components/super/FaceReviewPanel.tsx`, `lib/biometric-access-core.ts` (role/scope/consent checks), `AuditLog` hash-chain (`lib/audit-chain.ts`) |

## 4. Database gaps (against Phase 10 target)

Present: `User`, `ApplicantProfile`, `ApplicantIdentityDocument`/`FamilyIdentityDocument` (`extractedData` JSON, `ocrStatus`, review fields), `VerificationSession` (consentAt/Version — good), `FaceCheck`/`VoiceCheck`, `FaceProfile` (descriptorEnc, consentAt), `FaceChallenge` (stages, evidenceEnc), `BiometricEvidence` (retainUntil), `ConsularRequest`, `Invoice`, `Payment` (receipt OCR fields), `AuditLog` (hash-chained), `MobileSession/Device`.

Gaps:
1. **No video-evidence / liveness-result model** — video provenance lives in `AuditLog.detail`.
2. **No face-comparison result model** with named `face_match_score/threshold/status`, `face_quality_status`, provider + model version (Phase 5 naming). Scores currently ride on `FaceChallenge`/`FamilyMember.faceMatchDistance` with different semantics.
3. **No structured OCR result** (per-field value+confidence, provider, warnings) — a JSON blob + status string only.
4. No explicit consent record per processing purpose/version beyond scattered `consentAt` fields.
5. SQLite `db:push` vs PG migrations (`prisma/postgresql/migrations` has only `init`; PG-only constraints live in `prisma/postgres-constraints/001–013*.sql`) — real drift surface; parity test covers model bodies only.

## 5. Android: two apps, neither complete

### 5a. Existing `android-app/` (Expo / React Native — the *more complete* app)
- Expo ~54, RN 0.81.5, React 19, `applicationId af.gov.acms.mobile`, `allowBackup:false`, cleartext off. Configurable base URL: `EXPO_PUBLIC_ACMS_API_URL` only, HTTPS enforced (dev loopback exception), single-flight refresh, tokens in SecureStore (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`).
- Screens: welcome, login, password-recovery, face-verify, upload-document, tabs (home/services/cases/messages/profile), hidden appointments/payments. API modules for account, applications, documents, payments, messages, appointments. **30 node:test files.**
- **Missing:** native face capture (no `expo-camera`; opens web `/face-login` then polls `face-complete`), **no video recording at all**, document "camera" is image-picker only.

### 5b. GitHub `Farhadaa11/acms-app` (Kotlin/Compose — a *skeleton*, inspected via API/raw files, not cloned)
- Public, default branch `main`, Kotlin-only (206 KB). Gradle 9.3.1, AGP 9.1.1, Kotlin 2.4.21, Compose BOM 2024.09.00, Retrofit 2.12, OkHttp 4.10, Moshi 1.15.2, KSP 2.3.14; `compileSdk/targetSdk 36`, `minSdk 24`.
- `namespace = "com.example"`, **`applicationId = "com.aistudio.applet.kyluqn"`** — a generated template ID, not `af.gov.acms.mobile`.
- Structure: `MainActivity` + `auth/` (Retrofit service, repository, AndroidKeyStore-encrypted session store) + login UI. **4 navigation routes only:** welcome, login, forgot-password, portal.
- Retrofit `AuthApiService`: `POST auth/login|forgot-password|register`, snake_case DTOs, hardcoded `BuildConfig.ACMS_API_BASE_URL = "https://acms-api.mfa.gov.af/v1/"` (compile-time, not per-environment). No refresh rotation, no MFA/face endpoints.
- **Absent:** CameraX (deps present but commented out), face capture, document capture/OCR, video, services/forms, invoices/payments, tracking. No `.jks`/keystore in tree (names referenced only); a prebuilt 20 MB `assets/ACMS-Citizen.apk` is committed — not evidence of integration.
- Contract mismatch vs backend: `/v1/auth/*` snake_case here vs `/api/mobile/auth/*` camelCase + MFA/face locally.

### 5c. Consequence for Phase 2
The directive says to make the Kotlin app canonical — but as inspected, it implements ~auth-login only, while the Expo app already implements payments, appointments, service catalogue, secure token handling and 30 tests against the real API. **Blind replacement would delete working functionality.** Recommended (Phase 2, after backup): stage the Kotlin clone in `integration-staging/kotlin-app/`, adopt its stack (Compose/MVVM/Retrofit/EncryptedSessionStore are sound), port the Expo app's API modules/screens into it, reconcile the contract (§6), and keep the Expo source preserved until the Kotlin build passes the same acceptance tests. The committed APK binary must not be treated as integration.

## 6. API contract mismatches

- **Two divergent OpenAPI files:** `contracts/openapi.yaml` (8,587 B, "ACMS API", servers `/api` + `/v1`, bearerAuth, ErrorEnvelope, Idempotency-Key) vs `docs/openapi.yaml` (1,944 B, "ACMS Unified API", paths already prefixed `/api/...`). Neither is generated from the 153 routes; admin/mobile/staff/video endpoints largely undocumented.
- No `/api/v1` namespace in code (the deleted challenges routes were the only `v1` paths). Kotlin app assumes `/v1/` + snake_case — incompatible with every live mobile route.
- Error envelope, request-ID, and pagination conventions exist only partially: most lists use hard `take:` caps (200–5000; `take:200_000` in `admin/audit-verify`; unbounded `findMany` in `app/api/account/route.ts`) instead of cursor pagination. Proper paging only in `my/applications` and capped `staff/review`.
- Rate limiting is broad (DB-backed `RateBucket`) but falls back to per-instance in-memory on DB error, and several authenticated GET/admin routes have no limiter. Idempotency is strong on requests/workflow/payments, absent on video upload and invoice/passport creation.

## 7. Duplicated / conflicting implementations

1. Triple OCR stacks (live lib vs dead foundation/adapters vs receipt variant).
2. Triple video-duration rules (3–60 route/component; 15–20 `video-verification.ts`; required 10–25) + duplicate `canGenerateInvoice` (`workflow-gate.ts` vs `video-verification.ts`).
3. Quadruple Prisma schemas (3 live parity-locked + 1 legacy unused) and a nested full repo copy under `New folder/` inside the tree.
4. `integration-staging/mobile-auth-backend/` and `integration-reference/` contain patches/templates duplicating `lib/mobile/*` — reference only, not wired.
5. Root-level test files duplicated under `tests/`; `node_modules.bak/`, `node_modules.locked/`, `dev.db.invalid.bak`, live `.env*` files on disk (never print/commit).

## 8. Security risks (ordered)

1. **Client-computed face descriptors** are the trust root for face match; anti-spoofing is heuristic and uncertified (documented in code). Any "provider-backed" claim must not be made from this alone.
2. **Video evidence has no liveness analysis and trusts client-declared `durationSec`**; standardising to server-measured duration/codec/MIME validation is required (Phase 6).
3. **Face-defer path** (`app/api/auth/face/defer/route.ts`): correct-password citizen may skip definitive face and receive a PENDING-flagged session — by design, but must stay flagged, staff-reviewed, and never available to staff roles.
4. Public immutable-cached media route (`/api/media/[id]`) is one reuse-mistake away from exposing identity media; orphaned plaintext-capable `lib/storage.ts` should be removed/quarantined in a later phase.
5. Pashto strings are draft-quality; CSP may be Report-Only; in-memory rate-limit fallback weakens limits under DB failure. (An existing `ACMS-SECURITY-AUDIT-EN.md` + risk register at repo root should be reconciled, not duplicated.)

## 9. External providers required (decisions, not assumptions)

| Capability | Current state | Decision needed |
|---|---|---|
| OCR (Dari/Pashto/Arabic-script + English, MRZ) | Optional self-hosted `ACMS_OCR_URL`; confidence not returned | Is the self-hosted endpoint real and script-capable? If not, select a provider (documented data-transfer terms) or keep MANUAL_REVIEW as the honest default. |
| Face comparison (provider-backed, calibrated threshold, model version) | In-house face-api descriptors only | Buy/self-host a real provider, or formally accept in-house + human gray-zone review as the documented mode. Never relabel distance as probability. |
| Liveness (incl. video-based) | Head-motion challenge + heuristics; video unanalysed | Provider selection required if passive/active video liveness is mandated; until then `pending_provider`/`REQUIRES_LIVE_CHALLENGE`, never `passed`. |
| Payment gateway | GATEWAY/MANUAL/DEMO-mode code exists | Confirm production gateway credentials/flow outside the repo (names only in env). |
| Email/OTP, ClamAV, SMS recovery | Resend / `CLAMD_*` / `SMS_RECOVERY_*` env names present | Confirm each is provisioned in staging/production. |

## 10. Recommended implementation sequence (proposed file changes)

1. **Freeze & back up** the dirty tree (branch/tag + `android-app` copy) — no overwrites. Decide fate of deleted `v1/biometric/challenges/**` + `lib/biometric-provider.ts` (restore fail-closed stub vs formal removal) and of untracked video files (adopt as the Phase 6 base).
2. **Phase 3 contract first:** single source of truth — regenerate/reconcile one OpenAPI (`contracts/openapi.yaml`), define versioned mobile contract (`/api/mobile/*` camelCase is the live one; Kotlin DTOs adapt to *it*, not vice versa), error envelope + request IDs, pagination standard.
3. **Phase 2 Android:** clone Kotlin repo into `integration-staging/kotlin-app/`; set `applicationId af.gov.acms.mobile`; per-environment `ACMS_API_BASE_URL` (debug/staging/release build types); port Expo API modules/screens (payments, services, appointments, documents) + refresh rotation + MFA/face-complete; add CameraX capture + 10–25 s video; keep Expo app intact until parity tests pass.
4. **Phases 4–6 backend:** structured OCR result (per-field confidence+provider) behind the existing fail-closed adapter; named face-match result model + configurable threshold; `VideoEvidence` model replacing `AuditLog.detail` storage; server-side media probing (duration/codec/MIME) unifying the range to **10–25 s**; explicit consent record; liveness stays `pending_provider` until a provider is configured.
5. **Phase 9 staff UI:** extend `FaceReviewPanel` (untracked) into the full review screen (document, OCR fields+confidence, quality warnings, face score vs threshold, video playback via authenticated grant, invoice/payment, audit history) with mandatory-reason actions.
6. **Phase 10 DB:** additive models only, applied to all three parity schemas together, migrations documented before running; nothing against production without approval.
7. **Phases 11–12:** run existing suites per phase (`npm test` file list updated for new tests; `android-app` `test:all`; Kotlin `test`/debug build), then typecheck/lint/production build. No signing with debug keys, no APK publish, no VPS deploy without explicit approval.

**Proposed new/changed files (Phase 2+ only, none touched in Phase 1):** this baseline; `docs/ACMS-API-CONTRACT.md`, `docs/ACMS-ANDROID-MIGRATION-REPORT.md`, `docs/ACMS-BIOMETRIC-WORKFLOW.md`, `docs/ACMS-STAFF-REVIEW-GUIDE.md`, `docs/ACMS-SECURITY-AND-RETENTION.md`, `docs/ACMS-FINAL-ACCEPTANCE-REPORT.md`; `integration-staging/kotlin-app/` (clone target); additive Prisma models; unified `contracts/openapi.yaml`.

## 11. What Phase 1 did not do

No tests were run (audit-only phase; suites are inventoried above for Phase 11). No Kotlin clone was made (staged for Phase 2). No schema, route, or Android file was modified. The dirty working tree is exactly as found, plus this report.
