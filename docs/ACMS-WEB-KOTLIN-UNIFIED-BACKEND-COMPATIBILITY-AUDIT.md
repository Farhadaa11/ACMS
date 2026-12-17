# ACMS Web + Kotlin Android — Unified Backend Compatibility Audit (READ-ONLY)

Date: 2026-12-13 · Backend: `ACMS-STAGE64.28` @ branch `feat/mobile-app-backend` HEAD `dc1f1cb3` (dirty worktree preserved) ·
Android: `https://github.com/Farhadaa11/acms-app.git` @ `94817c9` (verified: remote HEAD == inspected HEAD, clone clean) ·
Scope: **audit only — no Android or backend source was modified.** The local `android-app/` (Expo) tree is out of scope per directive §13 and was not used.

Decisions referenced: D-01 (Kotlin canonical future), D-02 (FINANCE minimisation), D-04 (provider-down ⇒ manual review), D-05 (video 10–25 s server-validated). Open owner decisions: D-07 OCR correction surface, D-08 push scope, D-09 Kotlin module/DI + applicationId, D-10 general-draft reuse, D-12 notification channels.

---

## 1. Requirement compliance summary (§1–§14)

| § | Requirement | Backend today | Kotlin today | Verdict |
|---|---|---|---|---|
| 1–3 | Single source of truth; same APIs/DB/workflows; no separate Android backend | One Next.js + Prisma PG backend; mobile reuses web credential/lock/OTP policies (`lib/mobile/deps.ts:34-88`) | Assumes a different API (`/v1/`, snake_case) that does not exist | **Backend ✔ / Kotlin ✘ (must be rebuilt against real routes)** |
| 4 | Verify endpoints/methods/DTOs/auth/errors/permissions vs actual code | This report | — | Done (audit) |
| 5 | Compatibility matrix before implementation | — | — | §3–§5 below |
| 6 | Preserve mobile auth contract (deviceId, rotating tokens, camelCase, headers) | Implemented (`login-core.ts`, `session-core.ts`, `deps.ts:90-102`) | Violates every element (§4) | **Kotlin ✘** |
| 7 | No assumed `/v1/` | No `v1` route segment; no rewrites in `next.config.mjs` | Base URL `https://acms-api.mfa.gov.af/v1/` (`app/build.gradle.kts:23`) ⇒ 404 on every call | **Kotlin ✘ blocker B1** |
| 8 | Shared server drafts/resume (web⇄Android) | Server `DRAFT` exists **only for passport applications** (`POST/PATCH /api/passport/applications*`); general requests submit immediately with `Idempotency-Key` retry-dedupe (`app/api/requests/route.ts:17-18,40-41`) | No forms at all | **Partial — gap G2 (D-10)** |
| 9 | Identical server-side RBAC; client checks supplementary only | `getSession()` is the single gate for web cookie **and** mobile Bearer (`lib/auth.ts:51-71`); role always read from DB | No role logic (citizen-only app) — correct posture; must stay supplementary | **Backend ✔** |
| 10 | Identity docs/face/video never exposed to FINANCE | D-02 enforced: `FINANCE_VISIBLE_CATEGORIES=['PAYMENT_RECEIPT']` (`lib/service-docs-core.ts:94-95`), finance case whitelisting, receipts-only FINANCE upload (`app/api/documents/route.ts:20`), print route excludes FINANCE | No staff/finance UI exists | **Backend ✔ (server-side)** |
| 11 | No fabricated OCR/face/liveness success; manual review fallback | OCR unset ⇒ `MANUAL_REQUIRED` (`lib/identity/ocr.ts:6,31`); failure ⇒ `ERROR`; face REVIEW ⇒ staff queue + evidence; video ⇒ `liveness:'REQUIRES_LIVE_CHALLENGE'` (`verification-video/route.ts:82`) | No OCR/face/video features | **Backend ✔** |
| 12 | Video 10–25 s validated server-side from actual media | **Not implemented**: client-declared `durationSec` integer 3–60 trusted (`verification-video/route.ts:54-57`); no `ffprobe` anywhere in `lib/`; response even reports `duration:'PASS'` on the declared value (`:81`) | No recorder | **✘ gap G1 (backend fix required, D-05)** |
| 13 | `android-app/` out of scope; only GitHub Kotlin repo | — | Inspected temp clone of the specified repo only | ✔ |
| 14 | Preserve changes; no commit/push/merge/deploy without authorisation | Worktree untouched by this audit | Remote untouched | ✔ |

**Bottom line:** the backend already exposes everything a citizen Android app needs through correct, mobile-compatible contracts. The Kotlin client is currently a login-shell built against a fictitious API. Integration = rewrite the Kotlin network/auth layer to the real contract (§7), plus two small backend fixes (G1, optionally G2/G3).

---

## 2. Kotlin client — verified current state (94817c9)

Exactly **3 network calls** exist (`AuthApiService.kt:50-59`): `POST auth/login`, `POST auth/forgot-password`, `POST auth/register`. Routes: welcome / login(+register tab) / forgot-password / portal-stub (`MainActivity.kt:82-138`). Manifest: `INTERNET` only, cleartext off, backup off (`AndroidManifest.xml:4-16`).

| Aspect | Kotlin today | Evidence |
|---|---|---|
| Base URL | `https://acms-api.mfa.gov.af/v1/` | `app/build.gradle.kts:23` |
| applicationId / namespace | `com.aistudio.applet.kyluqn` / `com.example` | `build.gradle.kts:12,16` |
| Login request | `{identifier, password}` | `AuthApiService.kt:19-22` |
| Login response | `{access_token, expires_in, citizen_name}` (snake_case, **no refresh token**) | `AuthApiService.kt:25-29` |
| Register request | `{full_name, document_number, identifier, password}` | `AuthApiService.kt:37-42` |
| Forgot password | 1-step `{identifier}` → `auth/forgot-password` (nonexistent) | `AuthApiService.kt:32-34,54-55` |
| Auth headers | **None** — interceptor sets only `Accept` + `Cache-Control` (`AuthApiService.kt:108-116`) | no `Authorization`, no `x-acms-channel`, no `deviceId` anywhere |
| Token storage | Encrypted (AndroidKeyStore AES-256-GCM) `UserSession{accessToken, expiresAt, displayName}` — **no refresh token, no deviceId** | `EncryptedSessionStore.kt:28-32` |
| Session restore | Local expiry check only; **no server validation** (`/me`), no refresh | `AuthRepository.kt:155-156` |
| Logout | Local clear only; **server session/device never revoked** | `AuthRepository.kt:158-160` |
| Error mapping | 401/403→InvalidCredentials, 429→RateLimited, else ServerUnavailable | `AuthRepository.kt:84-96` |
| Camera/video | CameraX deps **commented out**; no `CAMERA` permission | `build.gradle.kts:91-94` |
| Strengths to keep | HTTPS-only enforced, platform TLS (no permissive TrustManager), no credential logging, no redirects, duplicate-submit mutex, passwords never persisted | `AuthApiService.kt:65-106`, `EncryptedSessionStore.kt:49-53` |

Signing (verified in `build.gradle.kts:28-58`): release uses env-provided upload keystore, debug uses bundled debug keystore. applicationId change (D-09) is an owner decision — changing it strands installed test devices; decide before P2.

---

## 3. Android-to-backend API matrix

Auth classes: **PUB** = public · **SES** = `getSession()` (web cookie *or* mobile Bearer+channel) · **MOB** = mobile channel required · **CRT** = CITIZEN only. All SES/MOB routes accept the mobile contract *iff* the client sends `Authorization: Bearer <accessToken>` **and** `x-acms-channel: mobile` (`lib/auth.ts:56-58`; a present-but-invalid Authorization never falls back to a cookie).

### 3.1 Authentication & account lifecycle

| Android feature | Backend endpoint(s) | Auth | Request DTO (exact) | Success response (top-level) | Errors |
|---|---|---|---|---|---|
| Password login | `POST /api/mobile/auth/login` (`login-core.ts:78`) | PUB | `{username(3-64), password(8-128), deviceId(22-64, [A-Za-z0-9_-]), deviceLabel?, platform?, appVersion?}` | tokens `{accessToken, refreshToken, expiresIn, requestId}` · or `{mfaRequired:true, challengeId, requestId}` · or `{faceRequired:true, challengeId, steps, voiceCode, expiresAt, requestId}` | `{error,code,requestId}`: 400 BAD_REQUEST · 401 INVALID_CREDENTIALS · 423 ACCOUNT_LOCKED · 403 ROLE_NOT_ALLOWED / MFA_SETUP_REQUIRED / FACE_ENROLL_REQUIRED · 429 RATE_LIMITED (+Retry-After) · 503 MFA_DELIVERY_FAILED |
| MFA verify | `POST /api/mobile/auth/mfa/verify` (`login-core.ts:121`) | PUB (challenge-bound) | `{challengeId, code(4-16)}` | tokens **or** faceRequired payload (face re-checked after MFA, `:143-155`) | 401 MFA_INVALID / MFA_CHALLENGE_EXPIRED · 423 ACCOUNT_LOCKED · 403 ROLE_NOT_ALLOWED · 429 |
| Face login completion | `POST /api/mobile/auth/face-complete` (`face-complete.ts:26`) after `POST /api/auth/face/challenge` + `POST /api/auth/face/step` ×3 stages `FACE→YAW→PITCH` (`challenge-session.ts:8`) | PUB (challenge-bound) | face-complete: `{challengeId}`; step: `{challengeId, stage, snapshot…}` | ACCEPT ⇒ tokens · REVIEW ⇒ `{ok:true, review:true, role}` (**no tokens** — staff queue) | `{error(Persian),code,soft,retry,remaining?,session?}`: 409 INVALID_OR_BUSY/CHALLENGE_EXPIRED · 422 soft · 401 · 423 · 403 NO_TEMPLATE/USER_INACTIVE_OR_LOCKED · 400 BAD_CHALLENGE_ID |
| Token refresh (rotation + reuse detection) | `POST /api/mobile/auth/refresh` (`login-core.ts:160`, `session-core.ts:64-83`) | PUB (refresh token) | `{refreshToken}` | new `{accessToken, refreshToken, expiresIn, requestId}`; old refresh token burnt atomically (CAS); reuse after grace ⇒ whole family revoked | 401 INVALID_TOKEN (reason never disclosed) · 429 |
| Logout (one device) | `POST /api/mobile/auth/logout` (`login-core.ts:171`) | PUB (refresh token) | `{refreshToken}` | `{ok:true, requestId}` idempotent | — |
| Logout everywhere | `POST /api/mobile/auth/logout-all` | MOB | — | revokes all user sessions | 401 |
| Current user | `GET /api/mobile/auth/me` | MOB+CRT | — | `{user:{id,username,fullName,role,active}}` | 401 `{error:'UNAUTHORIZED'}` |
| Devices list/revoke | `GET / DELETE /api/mobile/devices` (`devices/route.ts`) | MOB+CRT | DELETE `?deviceId=` (22-64) | `{devices:[…]}` · `{ok,revoked}` | 401/400 |
| Register | `POST /api/auth/register` (web contract, sessionless) | PUB | full profile via `validateSignup`+`validateProfile` (`profile.ts:39-60`): `track, fullName, fatherName, phone, username, password(≥10, letter+digit), email, confirmPassword, dateOfBirth, gender, nationality, residenceCountry, residenceCity, address, postalCode, identityDocumentType, identityDocumentNumber, consent:true` **+** `photoFeeConsent:true`, `photo` (3×4 dataURL JPEG/PNG ≤1.5 MB), `photoDescriptor`, `docDescriptor` (AFGHAN track), completed REGISTER challenge `challengeId` | 201 `{ok, status:'pending_email'\|'pending_review', challengeId?, maskedEmail?, redirect}` | Persian `{error, fields}`: 400 validation/photo/descriptor/live-face · 409 duplicate username/email/identity doc · 429 · 503 config |
| Email verification | `POST /api/auth/email/verify` `{challengeId,email,code}` · `POST /api/auth/email/resend` `{email}` | PUB | see left | `{ok,emailVerified:true,status:'email_verified',next:'biometric_enrollment',email}` | coded errors (RATE_LIMITED, EMAIL_VERIFY_INVALID, …) |
| Password recovery (3-step) | `POST /api/auth/password-recovery/start` `{identifier, channel:'EMAIL'\|'SMS'}` → `/verify` `{challengeId,code}` → `/reset` `{resetToken,password,confirmPassword}` | PUB | see left | start `{ok,message,challengeId}` · verify `{ok,resetToken,expiresInSeconds}` · reset `{ok,message}` | 400/429/503 |
| Phone verification (in-account) | `POST /api/auth/phone-verification/start\|verify` `{challengeId,code}` | SES+CRT | see left | `{ok,challengeId,maskedPhone,expiresInSeconds}` / `{ok:true, alreadyVerified:true}` | 401/429/400/503 |
| WebAuthn / password change / MFA enrol-disable | `app/api/auth/webauthn/*`, `app/api/account/password`, `app/api/account/mfa/disable` | SES | — | — | Out of Android scope initially (platform-bound; decide in P3)** |

### 3.2 Citizen features (all SES+CRT unless noted; all accept mobile Bearer+channel unchanged)

| Android feature | Backend endpoint(s) | Request DTO / notes | Success |
|---|---|---|---|
| Services catalog | `GET /api/services` (**PUB**, nationality-filtered when session present) | — | priced array incl. `formMode`, `officialFormAvailable` |
| Tariffs | `GET /api/tariffs` (PUB) | — | tariff list |
| Track application | `GET /api/track?code=` (PUB, rate-limited 30/min/IP) | code 6–40 | `{trackingCode, applicantName(masked), status, paymentStatus, service, events[]}` · 404/400/429 |
| Submit application | `POST /api/requests` + header `Idempotency-Key` (16–128, mandatory) | `{serviceId, formData, consulateId?}` — identity fields from client are **overridden from verified profile** for citizens (`route.ts:32-34`); nationality/docsGate/routing enforced server-side | 201/200 `{trackingCode, requestId, fee, identityReview}` · 400 `IDEMPOTENCY_KEY_REQUIRED` · 409 `IDEMPOTENCY_KEY_REUSED` / missingDocs gate · 401/403/404 |
| Passport draft + resume | `POST /api/passport/applications` (create DRAFT, incomplete allowed) · `PATCH /api/passport/applications/[id]` (edit merged `formData`; `{submit:true}` runs full gates) · `GET /api/passport/applications[/[id]]`, `GET /api/my/applications` | owner-only; non-DRAFT edit ⇒ 409 | draft/response incl. `missingDocuments`, `errors` |
| Request documents | `GET /api/documents?requestId=` · `POST /api/documents` multipart `{requestId, category, file}` | categories from server catalog; AV fail-closed | POST `{id, version}` |
| Identity documents (own) | `GET/POST /api/account/identity-docs`, `GET/DELETE …/[id]` | multipart `{documentType, side:FRONT\|BACK\|VISA_PAGE, file}`; type allowed-set from stored nationality; OCR result stored as `ocrStatus` (`MANUAL_REQUIRED\|EXTRACTED\|ERROR`) + match flags — **guidance only, staff decides** | 201 `{ok, document:{id,documentType,side,reviewStatus,ocrStatus,matches}}` · 409 dup/cap · 429 |
| Verification video | `GET/POST /api/account/verification-video` | multipart `{video, durationSec}` — ⚠ declared-only, 3–60 (G1) | 201 `{ok,status:'VIDEO_RECEIVED',mime,size,durationSec,checks,liveness:'REQUIRES_LIVE_CHALLENGE'}` · 400 format/size/duration · 503 AV-unavailable (`PROCESSING_ERROR`) |
| Face/biometric enrolment | `POST /api/account/biometric`, `GET /api/face/photo/[userId]` | challenge-based (FACE/YAW/PITCH) | staff-verifiable evidence |
| Profile / family / household | `GET/PATCH /api/account`, `…/family`, `…/household` | CITIZEN self-service | — |
| Invoices | `GET /api/invoices` | own invoices | — |
| Manual bank payment | `GET /api/pay/manual` (PUB: bank info, only when `PAYMENT_MODE∈{MANUAL,BOTH}`) · `POST /api/pay/manual` multipart `{trackingCode, receiptRef, paidAt(ISO), bankName, note?, receipt(file)}` | receipt OCR compared server-side (`compareReceiptOcr`); OCR absent ⇒ manual match (honest) | 401/400/429/503 `PAYMENT_DISABLED` |
| Gateway payment | `POST /api/pay`, callback `/api/pay/callback` | gated by `PAYMENT_MODE` (`OFF\|MANUAL\|GATEWAY\|BOTH`); gateway credentials unconfirmed | — provider decision pending |
| Messages | `GET /api/mobile/messages` (**MOB**) | own messages only, take 50 | `{items:[{id,requestId,trackingCode,body,createdAt}]}` |
| Complaints / transfers / messenger link | `GET/POST /api/complaints`, `GET/POST /api/transfers`, `POST /api/messenger/link` | SES citizen | — |
| Health (app diagnostics) | `GET /api/mobile/health` | PUB | liveness |

**Staff/finance/admin endpoints are out of Android scope** (citizen app). They are listed in §6 only for the RBAC report.

---

## 4. Authentication & session compatibility report

**Backend contract (verified in code):**
- Login `POST /api/mobile/auth/login`: `{username, password, deviceId, deviceLabel?, platform?, appVersion?}`. `deviceId` regex `^[A-Za-z0-9_-]{22,64}$` (`login-core.ts:39-69`), upserted server-side; refresh/authenticate re-check device ownership + revocation (`deps.ts:98-101`).
- Branching: credentials OK → `{mfaRequired,challengeId}` (5-min challenge, 5 attempts) **or** `{faceRequired,challengeId,steps,voiceCode,expiresAt}` **or** tokens. Face policy mirrors web (`FACE_LOGIN_MODE`): `BLOCK` ⇒ 403 FACE_ENROLL_REQUIRED, `VERIFY` ⇒ challenge before any token (`login-core.ts:103-116`).
- Tokens: opaque 256-bit CSPRNG, HMAC-hashed at rest (pepper ≥32 bytes, domain-separated access/refresh). TTLs (`deps.ts:92-95`): access **600 s** default, idle 14 d, absolute 30 d, reuse-grace 10 s. Rotation is atomic CAS with family-wide revocation on reuse (`session-core.ts:64-83`). **CITIZEN only** — staff password-correct login still gets 403 ROLE_NOT_ALLOWED (`login-core.ts:94`).
- Error envelope (mobile auth only): `{error, code, requestId}` + `Cache-Control: no-store` (`route-helper.ts:8-13`); codes in §3.1. Timing-pad on failures (≥300 ms) prevents user-enumeration oracles.
- Session use: `getSession()` — if `Authorization` present it **must** be `Bearer <32-128 chars>` + `x-acms-channel: mobile`, else null with **no cookie fallback** (`lib/auth.ts:56-58`). Role/active always re-read from DB.

**Kotlin incompatibilities (each independently fatal):**

| # | Kotlin behaviour | Backend reality | Effect |
|---|---|---|---|
| B1 | Base `…/v1/` + `auth/login` | No `/v1` routes/rewrites; real path `/api/mobile/auth/login` | 404 everywhere |
| B2 | Login body `{identifier,password}` | Requires `username` + valid `deviceId` | 400 BAD_REQUEST always |
| B3 | Expects `access_token/expires_in/citizen_name` | Returns camelCase `{accessToken,refreshToken,expiresIn,requestId}` | blank token ⇒ treated ServerUnavailable |
| B4 | Stores access token only; expiry ⇒ logged out | Access lives 600 s; **refresh rotation is the intended continuity** | forced re-login every 10 min; refresh family never used |
| B5 | No `Authorization`/`x-acms-channel` headers | Both mandatory on every SES/MOB route | 401 on all authenticated features |
| B6 | No MFA branch | 200 `{mfaRequired}` is a *success* response with no tokens | misread as success-with-blank-token |
| B7 | No face branch/camera | 200 `{faceRequired,…}` then challenge steps → face-complete; REVIEW returns **no tokens** | cannot complete login when face policy = VERIFY; REVIEW users stranded |
| B8 | `restoreValidSession()` = local expiry only | Server may have revoked (device revoke, lock, role change) | stale UI session; first API call 401s with no recovery path |
| B9 | Logout = local clear | Server family revocation exists (`logout`, `logout-all`, device DELETE) | stolen/backup-copied token valid until idle/absolute expiry |
| B10 | Error map: 403→InvalidCredentials, 423→ServerUnavailable | 403 = ROLE_NOT_ALLOWED/FACE_ENROLL_REQUIRED/MFA_SETUP_REQUIRED; 423 = ACCOUNT_LOCKED; 503 = MFA_DELIVERY_FAILED/SERVICE_UNAVAILABLE | wrong user messaging; lockout invisible |
| B11 | Register 4-field snake_case → `auth/register` | Full profile + photo + descriptors + live challenge (§3.1) | 400 always; WEB register contract is sessionless-PUB and reusable by Android as-is (no backend change needed) |
| B12 | Forgot = 1-step `auth/forgot-password` | 3-step recovery with `channel` + `resetToken` | 404; no recovery possible |

**Verdict:** session layer must be rebuilt in Kotlin (DTOs, deviceId generation+persistence, encrypted refresh-token storage, auth interceptor, single-flight refresh with rotation persistence, code-based error mapping, `/me` validation on restore, server logout). Backend needs **zero** changes for auth compatibility.

---

## 5. Feature parity matrix

| Citizen feature | Web | Backend mobile-ready? | Kotlin today | Gap owner |
|---|---|---|---|---|
| Login (password) | ✔ | ✔ `/api/mobile/auth/login` | ✘ wrong path/DTO/no deviceId | Kotlin P2 |
| MFA (OTP step-up) | ✔ | ✔ `mfa/verify` | ✘ | Kotlin P3 |
| Face login (challenge) | ✔ | ✔ challenge/step + `face-complete` | ✘ no camera | Kotlin P3 |
| Register + email verify | ✔ | ✔ `/api/auth/register` + email verify | ✘ 4-field fiction | Kotlin P3 |
| Password recovery | ✔ | ✔ 3-step | ✘ 1-step fiction | Kotlin P3 |
| Phone verification | ✔ | ✔ SES | ✘ | Kotlin P3 |
| Profile / family / household | ✔ | ✔ SES | ✘ | Kotlin P4 |
| Identity documents + OCR states | ✔ | ✔ honest MANUAL_REQUIRED | ✘ | Kotlin P4 (+D-07) |
| Face enrolment / biometric | ✔ | ✔ | ✘ | Kotlin P3/P4 |
| Verification video | ✔ (declared duration) | ⚠ **G1: no server probe** | ✘ no recorder | Backend P1 + Kotlin P4 |
| Services / tariffs / track | ✔ | ✔ PUB | ✘ | Kotlin P4 |
| General application submit | ✔ | ✔ (+Idempotency-Key) | ✘ | Kotlin P4 |
| Passport draft/resume | ✔ | ✔ server DRAFT | ✘ | Kotlin P4 |
| General draft/resume | — (immediate submit) | ✘ **G2** | ✘ | Decision D-10 → Backend P1? |
| Documents per request | ✔ | ✔ | ✘ | Kotlin P4 |
| Invoice view | ✔ | ✔ | ✘ | Kotlin P4 |
| Manual payment (receipt) | ✔ | ✔ mode-gated | ✘ | Kotlin P4 |
| Gateway payment | mode-dependent | ⚠ provider unconfirmed | ✘ | Owner/procurement |
| My applications / status | ✔ | ✔ | ✘ | Kotlin P4 |
| Messages (citizen inbox) | ✔ | ✔ `/api/mobile/messages` MOB | ✘ | Kotlin P4 |
| Complaints / transfers | ✔ | ✔ SES | ✘ | Kotlin P4 |
| Push notifications | partial (in-app) | ⚠ D-08 open | ✘ | Decision → P4/P5 |
| Staff review / finance / admin | ✔ RBAC | ✔ server-side | N/A citizen app | — |

---

## 6. Missing endpoints & DTO discrepancies

**Missing backend endpoints (for parity, not blockers):**
- **G1 — video duration probe (req 12/D-05):** `POST /api/account/verification-video` accepts client-declared `durationSec` 3–60 (`route.ts:54`) and reports `checks.duration:'PASS'` for it (`:81`). No `ffprobe` exists in `lib/`; `ffmpeg/ffprobe` also absent from the dev PATH (verified earlier). Fix: probe actual container duration server-side, enforce **10–25 s inclusive**, reject with a coded error; add ffprobe to the production image; align `lib/identity/video-verification.ts` (currently references 15–20 s).
- **G2 — general-application draft (req 8/R-01, D-10):** only passport applications have server DRAFT. General consular requests have no draft/resume (Idempotency-Key gives safe-retry, not resume). Either extend DRAFT to general requests or formally accept passport-only parity.
- **G3 — error-code envelope on session routes:** mobile-auth uses `{error,code,requestId}`; most SES routes return Persian `{error}` (+`fields`/`errors`) only. Mobile needs stable codes to localise/mapping — recommend adding `code` fields route-by-route in P1 (additive, web-compatible).

**DTO discrepancies (Kotlin → backend), exhaustive:**
1. Base path `/v1/` vs `/api/` (+ `mobile/` segment for auth) — B1.
2. `identifier` vs `username` (+ missing `deviceId/deviceLabel/platform/appVersion`) — B2.
3. `access_token/expires_in/citizen_name` vs `accessToken/refreshToken/expiresIn/requestId` (display name must come from `GET /api/mobile/auth/me` → `user.fullName`) — B3.
4. Register: 4 snake_case fields vs ~20 camelCase profile fields + `track`, `consent`, `photoFeeConsent`, `photo`, `photoDescriptor`, `docDescriptor`, `challengeId` — B11.
5. Forgot: `{identifier}`→`auth/forgot-password` vs `{identifier,channel}`→`password-recovery/start`, then `verify{challengeId,code}`, `reset{resetToken,password,confirmPassword}` — B12.
6. Missing request scaffolding on all future calls: `Authorization: Bearer`, `x-acms-channel: mobile`, `Idempotency-Key` (requests), multipart field names (`category/file`, `documentType/side/file`, `video/durationSec`, `trackingCode/receiptRef/paidAt/bankName/receipt`) — §3.2.
7. Error handling: status-only mapping vs code-based mapping table (§4/B10) incl. 200-branch payloads (`mfaRequired`, `faceRequired`, `{review:true}`) that Kotlin must treat as distinct states, not success/failure.

**No endpoint needs to be invented.** Every Android feature maps to an existing route; the only backend changes are G1 (+ decisions G2/G3).

---

## 7. Security & RBAC compatibility report

- **Single server gate:** `getSession()` (`lib/auth.ts:51-71`) serves web cookies and mobile Bearer through identical role/active/lock checks; role is **always re-read from DB**, never trusted from token/client. Mobile additionally requires CITIZEN + live device row (`deps.ts:85-102`). Client-side checks in Kotlin can only be UX — compliant with §9.
- **FINANCE (req 10, D-02) — enforced server-side:** `FINANCE_VISIBLE_CATEGORIES=['PAYMENT_RECEIPT']` (`service-docs-core.ts:94`); finance case endpoint returns whitelisted fields only (no identity docs, photos, signed forms, face captures, full form, phone, national ID, identity-review, notes, or event messages); FINANCE upload restricted to receipts; print endpoint excludes FINANCE. Regression suite: `tests/finance-rbac-d02.test.ts`. Kotlin citizen app has no finance surface — nothing to change, and it must never call staff endpoints.
- **Provider honesty (req 11, D-04):** OCR unset → `MANUAL_REQUIRED`, error → `ERROR`, never EXTRACTED-without-data (`ocr.ts:6-20,30-43`); identity-doc matches are guidance flags, decision stays with staff (`identity-docs/route.ts:31-44`); face gray-zone/mismatch → REVIEW queue with evidence, never silent ACCEPT; video upload alone ⇒ `REQUIRES_LIVE_CHALLENGE`. Kotlin must surface MANUAL/REVIEW states verbatim — no local "success" substitution.
- **Uploads:** encrypted at rest, AV fail-closed in production (`lib/upload-guard.ts`; `NOT_SCANNED` ⇒ 503 when `requireAv()`), magic-byte sniffing, size caps, per-user rate limits.
- **Kotlin hardening to retain:** HTTPS-only + platform TLS, no log of tokens/passwords, `followRedirects(false)`, AndroidKeyStore AES-GCM token storage, `allowBackup=false`, duplicate-submit mutex. **To fix:** never persist tokens in tests/plaintext fallback exists only in-memory (acceptable, keep); add refresh-token to the same encrypted blob; certificate pinning is *not* currently used — optional P5 decision once the production hostname is fixed (note: dev/self-signed server TLS is a VPS-env concern, not an app bug).
- **Public-surface notes:** `GET /api/track` (masked name, rate-limited) and `GET /api/pay/manual` (bank details when MANUAL enabled) are intentional public-by-design; both should be re-confirmed at production security review.
- **Rate limits are server-side per IP/account/device** (`login-core.ts:87`, `deps.ts:110-114`) — Kotlin must honour `Retry-After` and not retry-storm (esp. refresh: reuse ⇒ family revocation).

---

## 8. Ordered implementation plan (tests + acceptance criteria)

> No phase starts without explicit owner approval for its scope (req 14). Recommended order keeps the app shippable at each step.

**P0 — Owner decisions (no code).** D-09 applicationId/module style; production API hostname + scheme (replace `/v1/` fiction; Retrofit base `https://<host>/api/`); D-10 general drafts (G2 yes/no); D-07 OCR correction surface; D-08 push (defer acceptable); G1 approval (ffprobe in image).
*Acceptance:* written decisions recorded; hostname resolves to the real backend.

**P1 — Backend hardening (small, separately approved).** G1: ffprobe probe + 10–25 s inclusive enforcement + coded rejection + honest `checks` (remove declared-value PASS). G3: additive `code` fields on citizen SES routes. (G2 only if D-10 = yes.)
*Tests:* unit tests for duration boundaries (9.9 s reject / 10 s accept / 25 s accept / 25.1 s reject / corrupt file reject); existing suites stay green (`finance-rbac-d02`, `production-env`, mobile-auth integration, full `npm test`).
*Acceptance:* video with declared≠actual duration is judged by actual duration; no regression in web flows.

**P2 — Kotlin contract core.** Base URL; camelCase DTOs; persisted `deviceId` (UUID, generated once); encrypted store extended with refresh token; auth interceptor (`Bearer` + `x-acms-channel`); authenticator: single-flight refresh → persist rotated pair → retry once; 401-terminal ⇒ clear + login; code-based error mapping (§4); server logout (+logout-all in settings); `/me` validation on restore; biometric/deviceLabel/platform/appVersion populated.
*Tests (unit/Robolectric — harness already present):* DTO serialisation fixtures vs backend shapes; interceptor header presence; refresh rotation persists new pair & reuses-once semantics; reuse-detection ⇒ forced logout; error-code mapping table incl. 423/403-codes/503; logout calls server before clearing.
*Acceptance:* login→`/me`→logout round-trip against a local backend; 600 s access expiry transparently refreshed; killed-token ⇒ clean re-login (no stuck UI).

**P3 — Kotlin auth flows.** Login branches: tokens / MFA (`mfa/verify`) / face (CameraX: challenge→`face/step` FACE/YAW/PITCH→`face-complete`; REVIEW ⇒ "under review" state, BLOCK/NO_TEMPLATE ⇒ guided enrolment message) / locked / role-not-allowed states. Register: full profile form + track + consents + 3×4 photo + descriptors + REGISTER live challenge + email verification (`pending_email`/`pending_review` handling). Recovery: 3-step with channel picker. Phone verification in-account.
*Tests:* MockWebServer contract tests per branch payload; face-step sequencing against recorded fixtures; register validation mirroring `validateSignup` rules; recovery state machine (start→verify→reset, token expiry).
*Acceptance:* each backend branch reachable end-to-end on a physical device; REVIEW face login shows pending state and never fabricates success; register creates a `pending_email` account usable after email verification.

**P4 — Kotlin citizen features.** Services/tariffs/track (public); application submit with persisted `Idempotency-Key`; passport draft create/resume/patch+submit (shared IDs with web — req 8 evidence); documents upload; identity-docs upload with OCR-status display (MANUAL_REQUIRED shown as "staff will review"); verification-video record (10–25 s guide) + upload; invoices + manual-payment receipt upload (or gateway flow if procured); my-applications; messages inbox; complaints. Camera/gallery permissions + rationale; offline-safe drafts where server DRAFT exists.
*Tests:* per-feature contract tests (multipart field names, response parsing); idempotency retry test (same key ⇒ same trackingCode; different payload ⇒ 409 surfaced); draft-resume test (create on web fixture ⇒ resume in app and vice-versa, via API-level test); video duration client-guide vs server verdict.
*Acceptance:* a full citizen journey (register→verify→login→draft→documents→submit→track→pay→message) completes in-app against the shared backend with data visible in web admin; Finance-role checks unaffected.

**P5 — Parity & hardening (optional).** Push notifications per D-08/D-12; certificate pinning once hostname fixed; CI release signing (replace debug-signed publishing if present); accessibility/i18n parity pass (fa/ps/en strings from backend errors); pen-test checklist re-run.
*Acceptance:* release-signed build installs over P4 build; no debug artifacts published.

**Explicit non-goals:** staff/finance/admin UIs in Android; separate Android backend/DB; `/v1` gateway; client-side RBAC as security control; fabricated OCR/face/liveness outcomes.

---

## 9. Evidence index (spot-verifiable)

Backend: `lib/mobile/login-core.ts` (DTOs, branches, codes) · `lib/mobile/session-core.ts` (rotation/reuse) · `lib/mobile/deps.ts:90-102` (TTLs, device gate) · `lib/auth.ts:51-71` (Bearer+channel gate) · `lib/identity/ocr.ts:6,30-43` (honest OCR) · `app/api/account/verification-video/route.ts:54-57,81-83` (G1) · `app/api/requests/route.ts:17-41` (idempotency, profile override) · `app/api/passport/applications/{route.ts:18-29,[id]/route.ts:3}` (server DRAFT) · `lib/service-docs-core.ts:94-95` (D-02) · `app/api/mobile/{messages,devices}/route.ts` · `app/api/track/route.ts` · `app/api/pay/manual/route.ts:23-58` · `app/api/auth/register/route.ts` + `lib/validation/profile.ts:39-60` · `lib/face/challenge-session.ts:8` (STAGES).
Kotlin @94817c9: `auth/AuthApiService.kt` (3 calls, DTOs, interceptor) · `auth/AuthRepository.kt` (mapping, local-only logout/restore) · `auth/EncryptedSessionStore.kt` (token shape) · `app/build.gradle.kts:23` (base URL), `:91-94` (CameraX commented) · `AndroidManifest.xml` (permissions) · `ui/login/LoginViewModel.kt`, `MainActivity.kt:82-138` (routes).
External state (verified 2026-12-13): `ACMS_OCR_URL` unset ⇒ MANUAL_REQUIRED everywhere; no `ffprobe` on dev PATH; no `/v1` surface exists.
