# ACMS Android Kotlin — API Integration Plan (Phase 2: Inspection)

- **Status:** Inspection/planning only. No Kotlin, Expo, or backend source was modified in this phase; no APK was built or deployed.
- **Kotlin source inspected:** `https://github.com/Farhadaa11/acms-app.git` @ `94817c9`, cloned to a temporary inspection folder **outside** the workspace (`…\Temp\kilo\acms-kotlin-inspect`). The workspace Android apps and the committed `assets/ACMS-Citizen.apk` (20,868,110 bytes) were not touched.
- **Backend of truth:** existing Next.js routes in `ACMS-STAGE64.28/app/api/**`. No new endpoints are proposed; every Kotlin call below maps to a route that already exists.
- **Companion:** `docs/ACMS-INTEGRATION-BASELINE.md` (Phase 1).

## 1. Current Kotlin architecture (as inspected)

| Area | Reality |
|---|---|
| Stack | Kotlin 2.4.21, AGP 9.1.1, Gradle 9.3.1, Compose BOM 2024.09.00, Material 3, Navigation Compose 2.8.9, Retrofit 2.12.0, OkHttp 4.10.0, Moshi 1.15.2 (+KSP codegen 2.3.14), DataStore Preferences 1.1.7. `compileSdk/targetSdk 36`, `minSdk 24`, Java 11 source compat (CI uses JDK 21). |
| Identity | `namespace = "com.example"`, **`applicationId = "com.aistudio.applet.kyluqn"`**, `versionCode 1`. Differs from Expo `af.gov.acms.mobile` — cannot coexist/update cleanly until changed. |
| Structure | Single module. `auth/` (`AuthApiService.kt` — service+DTOs+`NetworkClientFactory`, `AuthRepository.kt`, `EncryptedSessionStore.kt`, `InputValidator.kt`), `ui/login/` (`LoginViewModel`, screens, `SecondaryScreens.kt` = forgot + portal), `ui/components|theme|assets`, `localization/AcmsLocalization.kt` (Dari `fa-AF` RTL / Pashto `ps-AF` / English, strings hardcoded in Kotlin, not resources). |
| Navigation | 4 routes: `welcome → login ⇄ forgot_password → portal` (`MainActivity.kt`). Session presence drives navigation via `LaunchedEffect`. `PortalHomeScreen` is a stub: greeting with display name + logout only. No dashboard, services, forms, documents, payments, tracking. |
| Networking | `NetworkClientFactory.createAuthApiService(baseUrl)` — HTTPS-only (loopback HTTP only behind an explicit test flag, unused by `MainActivity`), `MODERN_TLS+COMPATIBLE_TLS`, redirects off, timeouts 12/15/15 s, system trust anchors (no custom/pinning), **no logging interceptor despite the dependency**, `SecurityHeadersInterceptor` adds only `Accept: application/json` + `Cache-Control: no-store`. **No `Authorization` interceptor exists at all.** Moshi via `KotlinJsonAdapterFactory` (reflective) although `@JsonClass(generateAdapter=true)` + KSP codegen are also present. |
| Base URL | Single compile-time `BuildConfig.ACMS_API_BASE_URL = "https://acms-api.mfa.gov.af/v1/"` (`app/build.gradle.kts:23`). No debug/staging/release flavors. Host and `/v1/` prefix do not match the existing backend (see §2). |
| Token storage | `EncryptedSessionStore`: AndroidKeyStore AES-256-GCM blob (`accessToken\|expiry\|displayName`, fields Base64) in private SharedPreferences; UI prefs (language, remember-me identifier) in DataStore. Passwords never persisted. Keystore failure → in-memory ephemeral session only (never plaintext to disk — good). **No refresh token, no deviceId stored.** |
| Session logic | `AuthRepository`: mutex `tryLock` → `DuplicateIgnored`; outcomes `Success/InvalidCredentials(401,403)/RateLimited(429)/NetworkUnavailable(IOException)/ServerUnavailable(other)`; blank token or `expiresIn<=0` → `ServerUnavailable`. `restoreValidSession()` = local expiry check only. **`logout()` only clears local storage — no server revocation call.** No refresh, no 401 handling, no `Retry-After` handling, error bodies never parsed. |
| Validation | `InputValidator`: identifier = email **or** phone regex; password 8–128; document `^[A-Za-z0-9\-/]{5,32}$`. Backend login identifier is a *username* (`^[a-z0-9_.]{3,40}$` lowercased) and registration password is 10–128 with letter+digit — both stricter/different (§2). |
| Manifest | `INTERNET` only; `usesCleartextTraffic=false`, `allowBackup=false`, `supportsRtl=true`; system-only `network_security_config`. No `CAMERA`, `RECORD_AUDIO`, `USE_BIOMETRIC`, no FileProvider. |
| Build/signing | Release signing from env `KEYSTORE_PATH/STORE_PASSWORD/KEY_PASSWORD` or `my-upload-key.jks` (absent from repo); debug from `debug.keystore` (absent from repo; CI optionally decodes `debug.keystore.base64`). Release `isMinifyEnabled=false`. Secrets Gradle plugin reads `.env` (`.env.example` contains only a commented Gemini placeholder). |
| CI | `.github/workflows/build-apk.yml`: JDK 21 → `assembleDebug` → **renames the debug APK to `ACMS-Citizen.apk` and publishes it as a GitHub Release**. Flagged in §6; must not be used for any real release. |
| Tests | 4 JVM/Robolectric tests (`AcmsLoginScreenRobolectricTest`, `AcmsSecurityAndAssetTest`, `ExampleRobolectricTest`, `ExampleUnitTest`) + 1 instrumented. No API/contract tests, no MockWebServer. |
| Commented-out catalog deps | CameraX 1.5.0 (camera2/core/lifecycle/view), Coil, Room, accompanist-permissions, Firebase, credentials — present in `libs.versions.toml`, disabled in `build.gradle.kts`. |

## 2. Backend endpoint compatibility matrix

Backend facts that drive every row: mobile-auth routes are wrapped by `runMobileRoute` (`Cache-Control: no-store`, `X-Request-Id`, JSON ≤4096 B, error envelope `{error, code, requestId}`); authenticated non-mobile-auth routes use `getSession()` — if `Authorization` is present it **must** be `Bearer <32–128 url-safe chars>` **and** header `x-acms-channel: mobile`, CITIZEN-only, with **no cookie fallback** (`lib/auth.ts:51-88`). Access-token TTL default **600 s** (refresh is therefore mandatory, not optional). There is **no inbound `/v1` API**. Success bodies are bare objects (no `{data}` wrapper); casing is **camelCase everywhere**.

| # | Kotlin call (current) | Backend truth (existing route) | Verdict |
|---|---|---|---|
| 1 | `POST auth/login` on base `…/v1/` → `POST /v1/auth/login` | `POST /api/mobile/auth/login` `{username(3–64), password(8–128), deviceId(22–64, ^[A-Za-z0-9_-]{22,64}$), deviceLabel?, platform?, appVersion?}` → `{accessToken, refreshToken, expiresIn, requestId}` **or** `{mfaRequired:true, challengeId, requestId}` **or** `{faceRequired:true, challengeId, steps, voiceCode, expiresAt, requestId}`. Errors `{error,code,requestId}`: 401 `INVALID_CREDENTIALS`, 403 `ROLE_NOT_ALLOWED`/`MFA_SETUP_REQUIRED`/`FACE_ENROLL_REQUIRED`, 429 `RATE_LIMITED`+`Retry-After`, 503 `MFA_DELIVERY_FAILED` | ❌ **Incompatible** — wrong prefix/path, snake_case DTO, missing required `deviceId`, expects `access_token/expires_in/citizen_name` (absent → parse failure → `ServerUnavailable`), no MFA/face outcomes |
| 2 | `POST auth/register` `{full_name, document_number, identifier, password}` | `POST /api/auth/register` camelCase, ~18 required fields: `fullName, fatherName, phone, dateOfBirth, gender, nationality, residenceCountry, residenceCity, address, postalCode, identityDocumentType(TAZKIRA\|PASSPORT\|AMAYESH), identityDocumentNumber, track(AFghan\|NON_AFGHAN), username(^[a-z0-9_.]{3,40}$), password(10–128, letter+digit), consent:true, photoFeeConsent:true, photo(data-URL ≤1.5MB), photoDescriptor, challengeId(completed REGISTER live-face challenge)`; email/confirmPassword iff either present. 201 `{ok,status:'pending_email'\|'pending_review',challengeId?,maskedEmail?,redirect?}`; 400 `{error,fields}`, 409 duplicate | ❌ **Incompatible** — every field name wrong, most required fields missing, native live-face challenge + photo descriptor are prerequisites the Kotlin app cannot supply today |
| 3 | `POST auth/forgot-password` `{identifier}` → `{status,message}` | No such route. Three-step public flow: `POST /api/auth/password-recovery/start {identifier(3–128), channel:'EMAIL'\|'SMS'}` → `{ok,message,challengeId}` (always generic; fake id if undelivered); `…/verify {challengeId, code(6 digits)}` → `{ok, resetToken, expiresInSeconds:600}`; `…/reset {resetToken, password, confirmPassword}` (policy: 10–128, lower+upper+digit+symbol) → `{ok,message}` (revokes mobile sessions). Errors `{error}` Fa, no `code`; 429 IP limits | ❌ **Incompatible** — endpoint, payload (channel missing), and flow (1-step vs 3-step) all differ |
| 4 | *(no refresh call)* | `POST /api/mobile/auth/refresh {refreshToken}` → rotated `{accessToken,refreshToken,expiresIn,requestId}`; 401 `INVALID_TOKEN`, 429. Single-use rotation with reuse detection | ❌ **Missing** — with 600 s access TTL the Kotlin app would expire in 10 minutes |
| 5 | *(no authenticated calls; no auth interceptor)* | `GET /api/mobile/auth/me` → `{user:{id,username,fullName,role,active}}` (401 `{error:'UNAUTHORIZED'}`); `POST /api/mobile/auth/logout {refreshToken}` → always `{ok:true,requestId}`; `POST /api/mobile/auth/logout-all` (Bearer) → `{ok:true}`; `POST /api/mobile/auth/mfa/verify {challengeId(32–128), code(4–16)}` → tokens or face outcome; `POST /api/mobile/auth/face-complete {challengeId}` → tokens or `{ok:true,review:true,role}` (no tokens) | ❌ **Missing** — plus `Authorization` + `x-acms-channel: mobile` headers required by `getSession()` |
| 6 | *(no other services)* | Services: `GET /api/services` (public, bare array + pricing/presentation fields), `GET /api/tariffs`. Requests: `POST /api/requests` (**`Idempotency-Key` header required**, `{serviceId, formData, notes?}` → 201 `{trackingCode,requestId,fee,identityReview}`), `GET /api/my/applications` (paged/filterable), `GET /api/requests/progress?id=`, `GET /api/track?code=` (public). Appointments: `GET /api/appointments`, `GET …/slots`, `GET …/recommend`, `POST …`, `DELETE/PATCH /api/appointments/[id]`. Documents: `POST /api/documents` multipart `{requestId,category,file}` → `{id,version}`; `GET /api/documents?requestId=`; identity docs `POST/GET/DELETE /api/account/identity-docs[/[id]]`. Invoice/payment: `GET /api/invoices?trackingCode=`, `POST /api/invoices`, `GET /api/pay` `{mode,bank,gatewayAvailable}`, `POST /api/pay {trackingCode,receiptRef?,paymentMethod?}` → `{reference,amount,status:'PENDING',currency:'IRR',invoice,redirectUrl?}`, `GET/POST /api/pay/manual` (multipart receipt). Messages/devices/account: `GET /api/mobile/messages`, `GET/DELETE /api/mobile/devices`, `GET/PATCH /api/account`, phone-verification routes | ❌ **Missing entirely** — all to be added against these existing routes (§4–§5) |
| 7 | *(no health check)* | `GET /api/mobile/health` → `{ok:true}` / 503 `{ok:false}` | ⚠️ Optional; useful for startup diagnostics |

**Authentication assumptions to retire:** (a) credentials are `identifier`+password only → backend needs `username`+`deviceId`; (b) one token, client-derived expiry, local logout → backend issues rotating pair, server-side revocation, idle/absolute expiry; (c) any HTTP error ⇒ invalid/server → backend uses coded errors (`RATE_LIMITED`, `MFA_*`, `FACE_ENROLL_REQUIRED`, `ROLE_NOT_ALLOWED`, lockout mapped to `INVALID_CREDENTIALS` in current prod deps) that must drive distinct UX; (d) registration is a 4-field form → backend registration is a full profile + consents + photo + live-face challenge.

## 3. Authentication & session integration plan

Backend stays source of truth; Kotlin adapts. No backend changes in this phase.

1. **Base URL:** replace the single hardcoded `/v1/` URL with per-build-type `BuildConfig.ACMS_API_BASE_URL` (debug/staging/release flavors), pointing at the same origin the Expo app uses (`EXPO_PUBLIC_ACMS_API_URL` value per environment — values are deployment config, not secrets, and must be supplied by the integrator, never committed credentials). Keep HTTPS-only enforcement; keep the loopback test flag test-only.
2. **DTOs:** rewrite `AuthApiService` DTOs to camelCase backend shapes with Moshi `@Json` names identical to wire names; add `LoginOutcome` sealed type: `Tokens(accessToken, refreshToken, expiresIn, requestId)`, `MfaRequired(challengeId)`, `FaceRequired(challengeId, steps, voiceCode, expiresAt)`. Parse error envelope `{error, code, requestId}` into typed outcomes mirroring Expo's `classifyAuthFailure` (429→rate-limited with `Retry-After`, 403 codes distinguished, 401→invalid credentials, 404/405/501→auth-API-unavailable fail-closed).
3. **Device identity:** generate a 128-bit deviceId (32 hex chars), persist in the encrypted store (Expo parity: SecureStore `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`); send `deviceId, platform="android", appVersion` on login. Username = lowercased trimmed input validated `^[a-z0-9_.]{3,40}$`; password 8–128 for login (registration stricter — §5).
4. **Network layer:** one OkHttp client factory for all services: `Authorization: Bearer` interceptor reading the session store, `x-acms-channel: mobile` + `Accept` + `Cache-Control: no-store` headers, an `Authenticator` performing **single-flight** refresh (`POST /api/mobile/auth/refresh`) on 401 with token-pair rotation persisted atomically, bounded retry (writes/uploads never auto-retried — Expo parity). Login/refresh/mfa/logout calls themselves carry no `Authorization`.
5. **Session store:** extend the encrypted blob to `{accessToken, refreshToken, expiresAtEpochSec, deviceId, displayName}` (keep AES-256-GCM AndroidKeyStore; in-memory-only fallback unchanged). Validate pair shape (non-empty, ≤8192 chars, access≠refresh) before saving; clear both on any failure. `restoreValidSession` stays local-expiry-only for instant start, then revalidate with `GET /api/mobile/auth/me` (401 → refresh-or-clear → login).
6. **Login flow:** `username/password/deviceId` → handle three outcomes: tokens → portal; `mfaRequired` → new MFA code screen (6–8 digit input) → `POST …/mfa/verify` (may itself return `faceRequired`); `faceRequired` → §5 handoff → `POST …/face-complete {challengeId}` → tokens, or `review:true` (no tokens → “under review” state, **not** logged in).
7. **Logout:** `POST /api/mobile/auth/logout {refreshToken}` then clear local store regardless; surface `serverRevoked=false` to the user if the call failed (Expo parity). `logout-all` + device list/revoke screens in the security section (§4).
8. **Password recovery:** implement the real 3-step flow (`start{identifier,channel}` → `verify{challengeId,code}` → `reset{resetToken,password,confirm}`) with the backend password policy; note reset revokes all mobile sessions server-side, so return to login.
9. **Registration (interim):** Kotlin's 4-field form cannot satisfy `POST /api/auth/register`. Until native registration (which needs the §5 face-challenge work) is feasible, follow the existing Expo pattern: open the backend web signup (`${base}/signup`) in the system browser, then return to login. Do **not** invent a slim registration endpoint.
10. **App lock (parity, later step):** `USE_BIOMETRIC` + `BiometricPrompt`: grace 60 s → lock on resume; idle 15 min → server logout (Expo `AppLockGate` semantics). Local biometric is never identity proof.

## 4. Feature-parity matrix — Kotlin today vs Expo app (target)

| Capability | Kotlin today | Expo today (backend-backed) | Plan |
|---|---|---|---|
| Welcome / language (fa/ps/en, RTL) | ✅ equivalent screens/strings | ✅ | Keep; extend string table per screen (triple-checked) |
| Login (username+password) | ⚠️ wrong contract (§2.1) | ✅ `mobile/auth/login` | Rewrite per §3 |
| MFA step | ❌ | ✅ code entry | New screen + outcome (`mfaRequired`) |
| Face-required login | ❌ | ⚠️ opens web `/face-login`, polls `face-complete` | Same handoff interim (§5); native later |
| Registration | ⚠️ 4-field, incompatible | ⚠️ web signup handoff (`/signup`) | Web handoff interim (§3.9) |
| Forgot/reset password | ⚠️ 1-step stub call | ✅ full 3-step (EMAIL/SMS) | Real 3-step flow (§3.8) |
| Session persistence/refresh/logout | ⚠️ access-only, local logout | ✅ pair+rotation+server revoke, `deviceId` | §3.4–3.7 |
| Citizen dashboard/home | ❌ portal stub | ✅ `GET /api/account` + my-applications + messages | New portal content on existing routes |
| Service catalogue | ❌ | ✅ `GET /api/services` (+formSchema parse) | Port schema parser rules (≤40 fields etc.) |
| Dynamic service forms + drafts | ❌ | ✅ server-schema forms, SecureStore drafts ≤12KB, client validation parity | Port validation rules; drafts in encrypted store |
| Application submission | ❌ | ✅ `POST /api/requests` + `Idempotency-Key` | Generate/persist key per submission attempt |
| My applications / tracking | ❌ | ✅ `GET /api/my/applications`, `GET /api/requests/progress`, public `GET /api/track` | Read-only lists/detail/timeline |
| Appointments | ❌ | ✅ slots/recommend/book/cancel/reschedule | Port; consulateId from build config (Expo uses env var) |
| Document upload (request docs) | ❌ | ✅ camera/library → `POST /api/documents` multipart (5MB, magic-byte sniff client-side) | §5 capture plan |
| Identity documents (passport/tazkira) | ❌ | ❌ (Expo uploads only request docs; no OCR UI) | New: `…/account/identity-docs` (§5) |
| OCR results/correction | ❌ | ❌ (server `ocrStatus` on identity-doc response only) | §5; citizen sees status/matches, staff correction stays staff-side |
| Invoices | ❌ | ✅ `GET /api/invoices?trackingCode=` (+issue via `POST /api/invoices`) | Invoice screen on existing routes |
| Payments (gateway + manual receipt) | ❌ | ✅ `GET/POST /api/pay`, `…/pay/manual` multipart; gateway URL strictly validated then opened externally; **client never sends amount** | Port `safeGatewayUrl` deny-list rules exactly |
| Messages | ❌ | ✅ `GET /api/mobile/messages` (15 s poll) | Poll while visible |
| Profile edit / phone verification | ❌ | ✅ `GET/PATCH /api/account` (`expectedUpdatedAt` 409 handling), phone-verify routes | Port |
| Devices / security (`me`, list/revoke, logout-all) | ❌ | ✅ | Port (§3.7) |
| Local biometric app-lock | ❌ | ✅ grace/idle policy | §3.10 |
| Push notifications | ❌ | ❌ (none; polling only) | Out of scope — no invented endpoint |
| Video verification / liveness | ❌ | ❌ | §5 (backend route untracked; duration conflict unresolved) |

Expo test suite to mirror (30 files): auth-flow, mobile-auth-blocker, lock-policy, token-contract, device-id-contract, api-path-guard, error-model, document/upload/checklist policies, service-form schema+validation, application idempotency, appointment/payment/case-progress contracts, profile-edit, mobile-security API, architecture guard. Kotlin equivalents are specified in §7.

## 5. Separate plan — capture, OCR, face, video, liveness (no backend invention)

Prerequisite decisions (backend Phase 3/6, already flagged in the baseline): document-type taxonomy mapping (backend `TAZKIRA|PASSPORT|AMAYESH` vs spec passport/paper-Tazkira/e-Tazkira), video duration unification (client 10–25 s spec vs route 3–60 s vs lib 15–20 s — **unresolved**), and the per-stage face payload fields (backend forwards stage payloads raw to `runStage`; exact field names must be extracted from `lib/face/*` during implementation — they are not assumed here).

1. **Camera foundation:** uncomment CameraX 1.5.0 deps; permissions `CAMERA` (+`RECORD_AUDIO` only for video) via runtime request with rationale; `usesCleartextTraffic` unchanged; capture to app-private cache, never public storage. Gallery import via `ActivityResultContracts` (no broad storage permission).
2. **Document capture/upload:** type-selection screen (passport / paper Tazkira / electronic Tazkira, mapped to backend types per decision) → capture or gallery → client checks mirroring Expo policy (≤5 MB, JPEG/PNG magic-byte sniff vs declared MIME, aspect hints per kind) → multipart upload:
   - identity document: `POST /api/account/identity-docs {documentType, side=FRONT|BACK|VISA_PAGE, file}` (Bearer+channel) → show returned `ocrStatus` + `matches{}`; `MANUAL_REQUIRED` → “manual review” message, never a fabricated extraction. Extracted OCR fields are not returned to citizens by this route today — if citizen-facing OCR review is required, that is a **backend contract decision for a later phase**, not a client invention.
   - request document: `POST /api/documents {requestId, category, file}` → `{id,version}`; handle 409 cap/duplicate and 422/503 scan outcomes with retry-safe (non-auto-retried) upload + manual retry button.
3. **Face verification:** interim parity with Expo — on `faceRequired`, open `${base}/face-login?challengeId=…&steps=…` in the **system browser** (no WebView token handling), then `POST /api/mobile/auth/face-complete`. Native later: CameraX front-camera frames implementing FACE→YAW→PITCH(/VOICE) stages against `POST /api/auth/face/step` + `/verify` semantics, which requires (a) extracting exact stage payloads, (b) choosing a landmarks/descriptor library (none in current Kotlin deps; ML Kit Face Detection is a candidate requiring a dependency decision), (c) server re-analysis already exists backend-side. A photo alone is never proof; gray-zone → staff review (`review:true`), never tokens.
4. **Video verification:** consent screen (purpose + version) → CameraX `VideoCapture` recording with on-screen progress, **10–25 s UI enforcement with retake**, stop-at-limit → upload `POST /api/account/verification-video` multipart `{video, durationSec}` (route is currently **untracked/unmerged backend work** enforcing 3–60 s and trusting client-declared duration — Kotlin must not ship against it until the backend phase unifies duration and adds server-side media probing). Response `liveness:'REQUIRES_LIVE_CHALLENGE'` must be shown honestly; video receipt ≠ liveness pass.
5. **Liveness:** no provider configured backend-side today. Kotlin displays provider status verbatim (`pending_provider`/`REQUIRES_LIVE_CHALLENGE`); when a provider is adopted (later phase), its score/threshold/status fields flow through the backend contract — the app never computes or claims a liveness verdict locally.

## 6. Security risks

1. **Release pipeline publishes a debug-signed APK** (CI renames `assembleDebug` output; debug keystore passwords are public Android defaults). Any “release” built this way is installable/spoofable — must be replaced before anything ships. Release signing currently depends on env vars/`my-upload-key.jks` absent from the repo; no production APK in this plan.
2. **Template applicationId/namespace** (`com.aistudio.applet.kyluqn`/`com.example`) — wrong identity, update collisions with the Expo app, Play/enterprise enrolment impossible. Change to `af.gov.acms.mobile` (namespace/package rename is a separate, mechanical step — §7 order step 1).
3. **No server-side logout today** — a copied access token stays valid until expiry/revocation; with correct pairing this is mitigated by refresh-token revocation on logout/reset.
4. **Access TTL is only ~600 s** — without the refresh authenticator the temptation is to stretch client expiry; expiry must remain server-issued (`expiresIn`) and refresh single-flight.
5. **Secrets plugin** could embed `.env` values into the APK as BuildConfig fields — audit `.env` handling so only the non-secret base URL is a build field; never put tokens/keys in `BuildConfig`, resources, or the repo.
6. **Hardcoded origin** `acms-api.mfa.gov.af` is unverified (DNS/TLS/ownership unknown). The integration origin must be the existing deployment origin already used by Expo/web, supplied per build type.
7. **Error-body ignorance** currently collapses distinct backend codes (rate-limit, MFA setup, face enrolment) into “invalid credentials/server unavailable” — usability risk and potential lockout amplification; fixed by §3.2 parsing. Conversely, never render raw server `error` text/stack data in UI (Expo normalizes; do same).
8. **No certificate pinning** (system anchors only) — acceptable baseline matching Expo; pinning is a deployment decision (requires knowing the production cert/host), not assumed here.
9. **Redirects disabled + HTTPS-only client** is correct for auth; multipart uploads must reuse the same client (no cleartext fallback, dev loopback flag stays test-only).
10. Staff/biometric data guardrails carry over: the citizen app must never receive other users' data, extracted identity fields beyond what the citizen routes return, or staff-review endpoints (non-CITIZEN bearer is rejected server-side).

## 7. Required source files to change (future implementation phase — not touched now)

| File (Kotlin repo) | Change |
|---|---|
| `app/build.gradle.kts` | `applicationId af.gov.acms.mobile`; per-build-type `ACMS_API_BASE_URL`; enable CameraX when §5 starts; `minify` decision for release; secrets-plugin audit; remove debug-APK-as-release assumption |
| `gradle/libs.versions.toml` | (CameraX already catalogued; add face-landmarks lib only after §5 decision) |
| `app/src/main/AndroidManifest.xml` | Add `USE_BIOMETRIC` (§3.10), then `CAMERA`/`RECORD_AUDIO` + FileProvider in §5 step |
| `auth/AuthApiService.kt` | Backend-true DTOs/outcomes (§2–§3); split into `AuthApiService` + generic `AcmsApiService` (services/requests/appointments/documents/payments/messages/account/devices) sharing one OkHttp client |
| `auth/AuthRepository.kt` | Login/phone outcomes incl. MFA/face; server logout; recovery 3-step; registration handoff |
| `auth/EncryptedSessionStore.kt` | Store refreshToken + deviceId; pair validation; atomic rotation updates |
| `auth/InputValidator.kt` | Username/password rules aligned to backend (login vs register vs reset policies kept distinct) |
| `auth/network/` *(new)* | Auth interceptor, channel header, single-flight `Authenticator`, error-envelope parser, `X-Request-Id` capture for support |
| `ui/login/LoginViewModel.kt` + screens | MFA screen state, face-required state, recovery steps 2–3, review-state (no-token) handling |
| `ui/portal/` *(new)* | Dashboard, services+forms, applications/tracking, appointments, documents, invoice/payment, messages, profile/devices/security — §4 rows |
| `localization/AcmsLocalization.kt` | Triple-language strings for every new screen/state |
| `MainActivity.kt` | Route graph extension (portal sub-graph), session-restore → `/me` revalidation, app-lock gate |
| `app/src/test/**` | Contract tests per §8 (recorded fixtures from backend handlers; no live server, no secrets) |
| `.github/workflows/build-apk.yml` | Stop publishing debug APK as release (separate release workflow decision; no publish without approval) |

Backend files: **none** in the Kotlin integration steps above. (Unifying video duration, exposing citizen OCR fields, or native registration are backend-phase decisions — §5.)

## 8. Test plan & acceptance criteria

**Unit/contract (JVM, MockWebServer + recorded fixtures — no network, no secrets):**
- DTO decode: tokens / `mfaRequired` / `faceRequired` login bodies; error envelope `{error,code,requestId}` for 401/403-codes/429/503; refresh rotation body; recovery 3-step bodies; `POST /api/requests` 201 + idempotency-conflict mapping; invoice/payment shapes; multipart field names for documents/receipt/video.
- Repository: outcome mapping per code (incl. `Retry-After`), duplicate-submit guard preserved, refresh single-flight under concurrent 401s, logout always clears locally and reports `serverRevoked`, recovery/reset policy stored nowhere.
- Session store: pair validation, expiry, corrupted-blob → cleared, keystore-unavailable → ephemeral only.
- Robolectric/UI: welcome/login/MFA/recovery/portal states, RTL layouts for fa/ps, no-token review state renders “under review”, error messages never contain raw server text or tokens.
- Parity ports of Expo's 30 node tests mapped to Kotlin equivalents (auth-flow, token/device contracts, path guard, error model, upload policy, form schema/validation, idempotency, appointment/payment/progress contracts, architecture guard: single base-URL source, no URLs in UI layer, no token logging).

**Acceptance criteria (all must hold before canonical-client status is claimed):**
1. Login succeeds against a staging backend for the tokens, MFA-required, and face-required outcomes; wrong-password/lockout/rate-limit show the correct distinct messages.
2. Refresh rotates silently (single-flight) and reuse/expiry forces login; logout revokes server-side.
3. Password recovery completes all 3 steps; after reset the old session is dead.
4. Catalogue → dynamic form (schema-driven validation parity) → `POST /api/requests` with `Idempotency-Key` → tracking code; my-applications/progress/track render server truth.
5. Appointments book/cancel/reschedule against existing routes.
6. Document upload (identity + request) with size/MIME/sniff checks and honest OCR-status display; no fabricated fields.
7. Invoice lookup by tracking code; gateway deep-link passes the strict URL deny-list; manual receipt multipart includes OCR-status handling; client sends no amount.
8. Face handoff completes via web + `face-complete`; review outcome yields **no** tokens.
9. Debug build + full unit/Robolectric suite pass; typecheck-equivalent (Kotlin compile) clean; **no release signing, no APK publish** without separate approval.
10. Expo app and backend remain byte-untouched by the Kotlin work (verified by git status in both trees) until a later, separately approved cut-over.

## 9. Recommended implementation order

1. **Identity/build plumbing:** staging clone of the Kotlin repo into the workspace (`integration-staging/`), `applicationId`/namespace → `af.gov.acms.mobile`, per-build-type base URLs, CI debug-publish neutralised. *Verify: `git status` clean except intended files; Expo untouched.*
2. **Contract layer:** DTOs + error envelope + outcome types with fixture tests (§8). *Verify: unit tests green.*
3. **Network/session:** interceptors, authenticator refresh, session-store extension, deviceId. *Verify: repository tests; login→refresh→logout against staging.*
4. **Auth UX:** login outcomes, MFA screen, face handoff, 3-step recovery, registration web handoff, `/me` revalidation, review-state. *Verify: Robolectric flows + staging smoke.*
5. **Portal read paths:** dashboard, services catalogue, my-applications, progress/track, messages, profile/devices. *Verify: contract tests vs recorded shapes.*
6. **Writes:** service forms+drafts+idempotent submit, appointments, document uploads. *Verify: parity validation tests; staging round-trips.*
7. **Money:** invoices + gateway/manual payments with URL deny-list. *Verify: payment contract tests (Expo set ported).*
8. **§5 capture/biometrics:** CameraX document capture → OCR-status UX; native face stages (after payload extraction + library decision); video recorder (after backend duration unification). *Each sub-step gated on its backend decision; liveness remains honest-pending until a provider exists.*
9. **Parity & acceptance run:** port the Expo test expectations, run §8 criteria on staging, produce `docs/ACMS-ANDROID-MIGRATION-REPORT.md` update. Cut-over (replacing Expo) only after acceptance + explicit approval; Expo source preserved until then.

*End of Phase 2 plan. Awaiting approval before any implementation.*
