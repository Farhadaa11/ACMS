# STAGE 62 — Web, Android, Backend, and Database Integration Audit

**Assessment date:** 2026-12-02  
**Acceptance disposition:** **PARTIALLY IMPLEMENTED — NOT COMPLETE**

## Executive result

The Next.js web application and Expo Android client use the same Next.js API and Prisma database; no second backend or mobile database was added. This verification pass re-ran the route-level suite against a fresh, disposable SQLite database and demonstrated real cross-client reads/writes for applications, application status, profile data in both directions, and documents. It also checks duplicate submission behavior, a database-backed mobile OTP verification challenge, session rotation/expiry/logout, and document ownership. The suite seeds its fixture users directly and is not proof of registration.

The full Stage 62 milestone is **not accepted**. An interactive acceptance runner has been prepared for actual Android-entry registration, but it has not been run: no `adb` executable/device, OTP-provider credentials, or configured acceptance backend are available. No physical-device registration or SecureStore test was run. Offline write queues, tombstones, real-time push, PostgreSQL route persistence, and a production web build are also not verified or complete.

The Android entry point is wired to open the canonical `/signup` page on the configured API origin. That page submits to the central `/api/auth/register` route, which requires a completed server-side `REGISTER` liveness challenge. A new static contract test verifies this wiring, but it does not simulate or prove successful registration, account creation, or cross-client persistence.

Status labels below mean:

- **IMPLEMENTED AND VERIFIED** — exercised by a test at the stated scope.
- **IMPLEMENTED BUT NOT VERIFIED** — code exists, but the relevant runtime/data flow was not tested.
- **PARTIALLY IMPLEMENTED** — only part of the requirement is present or verified.
- **NOT IMPLEMENTED** — no implementation was found for the stated requirement.

## 1. Architecture and data flow

```text
Next.js web UI ──┐
                 ├── shared Next.js API routes ── auth/RBAC/business logic ── Prisma ── DATABASE_URL
Expo Android ────┘
```

- Web and Android communicate with the same server-side API handlers. Prisma is only used by the backend; the mobile client has no database credentials or direct database connection.
- SQLite and PostgreSQL Prisma schemas are present and schema-parity tests pass. The isolated integration database used SQLite and persisted records through the API. PostgreSQL schema validation passed previously. Docker is available (server version 29.8.1), but no PostgreSQL image/container or configured PostgreSQL URL was present; the Stage 62 HTTP integration harness explicitly accepts SQLite URLs only, so PostgreSQL migrations and route persistence were not run.
- The route-level integration test uses real HTTP requests and a disposable SQLite database, with fixture users created directly in that database. It does not mock route responses. It is not a UI/device automation test.
- `shared` Zod definitions and `docs/openapi.yaml` exist, but shared DTOs are not consistently consumed across server and clients. The API remains under `/api/...`; there is no versioned `/api/v1` namespace.

## 2. Client-to-backend route map and feature status

| Capability | Android → central API | Web/admin → central API | Models / status |
|---|---|---|---|
| Authentication | `POST /api/mobile/auth/login`, `/api/mobile/auth/mfa/verify`, refresh, logout; bearer requests use the mobile channel marker | `/api/auth/login` and canonical signup routes; cookie-authenticated requests | `User`, `MobileDevice`, `MobileSession`, `MobileMfaChallenge`, `OTPVerification`, and audit models. **PARTIALLY IMPLEMENTED** — web/mobile login, OTP verification, refresh rotation, expiry and logout were exercised against the shared database. Android opens the canonical web signup/liveness flow, but actual registration, provider OTP delivery and on-device SecureStore behavior remain unverified. |
| Account/profile | `GET/PATCH /api/account` through the central API | Same endpoint, cookie session | `User`, `ApplicantProfile`, `AuditLog`. **IMPLEMENTED AND VERIFIED (API-level)** — web update → Android read and Android PATCH → web read passed; stale versions from both clients were rejected. A physical-device UI test was not run. |
| Applications/status | `POST /api/requests`, `GET /api/my/applications` | Same user read endpoint; admin `PATCH /api/admin/requests` | `ConsularRequest`, `RequestEvent`, `Service`, `User`, messages/notifications. **IMPLEMENTED AND VERIFIED** for Android create → web read and admin status update → Android read against SQLite. |
| Documents | `GET/POST /api/documents`, `GET /api/documents/[id]` | Same routes and authorized download/view endpoint | `Document`, `ConsularRequest`, access-grant models and encrypted storage helpers. **IMPLEMENTED AND VERIFIED** for uploads/downloads in both directions and denial to a different citizen for the tested request. |
| Identity/biometrics | Android opens the canonical signup flow at the configured backend origin; it does not bypass liveness | Existing signup, identity-document and face/liveness routes | `ApplicantProfile`, identity-document and face-challenge models. **PARTIALLY IMPLEMENTED** — static route wiring and the server liveness gate are verified, but successful Android registration and cross-client biometric records were not tested. |
| Payments | Existing payment/invoice APIs | Existing payment and finance APIs | `Payment`, `Invoice`, `ConsularRequest`, `Document`. **IMPLEMENTED BUT NOT VERIFIED** for cross-client persistence in this milestone. |
| Notifications/activity | Mobile message read APIs and account response | Existing message/notification services and administrative flows | `Message`, `Notification`, `RequestEvent`, `AuditLog`. **PARTIALLY IMPLEMENTED** — polling-backed refresh is present; delivery of a status-change notification to the user was not asserted by the integration test. |
| Administrative actions/audit | Mobile is citizen-scoped; no mobile admin access | Existing admin workflow routes | Workflow, request-event and audit models. **PARTIALLY IMPLEMENTED** — admin status mutation and its mobile-visible result were verified; complete audit-log coverage was not. |

## 3. Synchronization, integrity, and API requirements

| Requirement | Status | Evidence / limitation |
|---|---|---|
| Shared backend/database source of truth | **IMPLEMENTED AND VERIFIED** | SQLite-backed HTTP tests confirmed persisted API data was read by the other client. |
| Initial and repeat synchronization | **PARTIALLY IMPLEMENTED** | Android refreshes account data about every 30 seconds and application/message data about every 15 seconds, with foreground refresh. No server delta cursor is used. |
| Android application → web/admin | **IMPLEMENTED AND VERIFIED** | Application created with mobile bearer auth appeared in the web user application list. |
| Web admin status → Android | **IMPLEMENTED AND VERIFIED** | Admin status mutation persisted and was returned from the mobile-authenticated applications endpoint. |
| Profile synchronization | **IMPLEMENTED AND VERIFIED (API-level)** | Web PATCH → Android GET and Android PATCH → web GET both passed. The new Android profile editor calls the central helper, captures the loaded profile version, and blocks saving after a 409 conflict. |
| Document exchange | **IMPLEMENTED AND VERIFIED** | Android upload → authorized web download and web upload → mobile list/download both passed against real routes. |
| Idempotent application writes | **IMPLEMENTED AND VERIFIED** | `Idempotency-Key` is required; same-key/same-payload retry returns the original request, a different payload returns 409, and concurrent duplicate requests resolve to one request. A missing key returns 400. |
| Version/conflict handling | **PARTIALLY IMPLEMENTED** | Profile PATCH uses an expected timestamp and conditional update; stale writes return 409. This is not a universal version contract for all models/mutations. |
| Network retry/offline recovery | **PARTIALLY IMPLEMENTED** | Replaying an application request with its stable key is safe. No durable offline write queue or simulated disconnect/reconnect acceptance test exists. |
| Deletion/archive propagation | **NOT IMPLEMENTED** | No general tombstone/archive synchronization contract was verified. |
| Real-time updates | **NOT IMPLEMENTED** | No SSE/WebSocket/push channel. Polling is the fallback. |
| Pagination/filtering | **PARTIALLY IMPLEMENTED** | Application list supports server-side pagination/filtering; not a consistent API-wide contract. |
| Shared DTOs, response/error format | **PARTIALLY IMPLEMENTED** | Zod/shared packages and structured error codes exist, but adoption/format is not uniform across all routes and clients. |
| API versioning/OpenAPI | **PARTIALLY IMPLEMENTED** | OpenAPI file covers only part of the API; no versioned route namespace or full route validation. |

## 4. Security and authorization verification

- **IMPLEMENTED AND VERIFIED (route-level):** web cookie login and mobile bearer login for the same account; expired access token rejection; refresh-token rotation; old refresh-token rejection; logout revocation.
- **IMPLEMENTED AND VERIFIED (tested data scope):** a second citizen receives 404 for the first citizen’s document listing and download. Document metadata and file bytes were retrieved only with an authorized account.
- **IMPLEMENTED AND VERIFIED (route-level OTP verification):** a database-seeded, hashed one-time code completed the mobile challenge through the real MFA verification route; the OTP was consumed, a mobile session was issued, and replay was rejected. Real Rubika/email delivery was not tested.
- **IMPLEMENTED BUT NOT VERIFIED on a device:** mobile token storage uses Expo SecureStore in the application code; no emulator or physical-device storage test was run.
- **IMPLEMENTED BUT NOT VERIFIED in production:** production cookie flags, deployment secret handling, encrypted file storage configuration, and distributed rate-limit behavior were not tested against a production-like deployment.
- **PARTIALLY IMPLEMENTED:** profile stale-write conflict handling and application idempotency are verified, but conflict/version enforcement is not universal.
- Admin role mutation was exercised using an authenticated admin test account. The test does not constitute a full audit of every route’s role and ownership policy.

## 5. Database-backed integration acceptance results

Commands for this verification pass:

```text
node scripts/generate-prisma.mjs --provider=sqlite
node scripts/sqlite-db-push.mjs
npm run dev -- --hostname 127.0.0.1 --port 31262
node --test tests/stage62-real-db.integration.test.mjs
```

The backend and test process used the same fresh `file:./stage62-repeat-20261202.db` database, with local development-only values loaded from `.env.sqlite.example`. The exact disposable database file was removed after the test.  
Result: **PASS — 1 test, 0 failures**, real Next.js HTTP routes and SQLite Prisma persistence. Its citizen accounts are seeded directly by the test and this result is **not registration proof**.

The interactive, actual-registration runner is [scripts/stage62-android-registration-acceptance.mjs](./scripts/stage62-android-registration-acceptance.mjs). `node --check` and `--help` passed. Its fail-closed preflight was also invoked with prerequisites unset and exited 1 with `BLOCKED/FAILED: STAGE62_TEST_BASE_URL is required.` It does not seed a citizen account. The full manual/device/provider acceptance was **not run**.

| Acceptance case | Result |
|---|---|
| Register through Android, retrieve through web | **NOT VERIFIED** — the seeded-user test is not registration proof. The interactive runner is prepared but not executed; no camera-capable Android device/`adb`, provider credentials, or configured acceptance backend were available. |
| Create application through Android, retrieve through web | **IMPLEMENTED AND VERIFIED** |
| Change application status through web admin, retrieve through Android | **IMPLEMENTED AND VERIFIED** |
| Update profile through web, retrieve through Android | **IMPLEMENTED AND VERIFIED** |
| Update profile through Android, retrieve through web | **IMPLEMENTED AND VERIFIED** — API-level PATCH/GET; version mismatch returns 409. |
| Upload/download documents in both directions | **IMPLEMENTED AND VERIFIED** |
| Shared login and session lifecycle | **IMPLEMENTED AND VERIFIED** for route-level web/mobile login, token expiry, refresh rotation and logout. |
| Verify mobile OTP challenge | **IMPLEMENTED AND VERIFIED (verification route)** — seeded OTP and mobile challenge rows were consumed through the real HTTP route; real provider delivery and password-login challenge creation were not exercised. |
| Prevent unauthorized document access | **IMPLEMENTED AND VERIFIED** for a second citizen’s list and download requests. |
| Prevent duplicate submissions | **IMPLEMENTED AND VERIFIED** for retries, payload mismatch, missing keys and concurrent duplicate requests. |
| Recover after a real network interruption | **PARTIALLY IMPLEMENTED** — idempotent replay is safe; offline queue/reconnect was not simulated or verified. |
| Persist data in central test database | **IMPLEMENTED AND VERIFIED** — records and document metadata were queried from the isolated SQLite database after route operations. |

## 6. Build and test results

| Command/check | Result |
|---|---|
| `node --test tests/stage62-real-db.integration.test.mjs` | **PASS — 1/1** against a fresh isolated SQLite database and running Next.js backend. Covers bidirectional profile/status/document flows, seeded OTP verification, authorization, idempotency, and session lifecycle. The test creates fixture users directly; it is not registration proof. |
| `node --check scripts/stage62-android-registration-acceptance.mjs` | **PASS** — runner syntax is valid. |
| `node scripts/stage62-android-registration-acceptance.mjs --help` | **PASS** — setup and manual acceptance instructions printed. |
| `node scripts/stage62-android-registration-acceptance.mjs` with required environment unset | **BLOCKED as expected — exit 1** at preflight (`STAGE62_TEST_BASE_URL is required`); no registration acceptance was claimed. |
| Root `npx tsc --noEmit` | **PASS** — rerun this verification pass. |
| `npm --prefix android-app run typecheck` | **PASS** — rerun this verification pass. |
| Android `npx expo install --check` | **Previous verification: PASS** — Expo SDK 54 dependency versions aligned; not rerun this pass. |
| Android `npx expo export --platform android` (run from `android-app`) | **Previous verification: PASS** — Android JS bundle and assets exported, including the profile editor route. This is not a native APK build; not rerun this pass. |
| Android build readiness | **Previous verification: PASS** — prerequisites reported READY; not rerun this pass. |
| `npm --prefix android-app run test:all` | **FAIL — 205 pass, 1 fail / 206**. The sole failure is `screens never call fetch/axios or construct API URLs`. This is a valid architecture-boundary failure, not a stale expectation: the owner-reverted `android-app/app/(tabs)/profile.tsx` contains a screen-local `phonePost` that directly calls `fetch(apiUrlForPath(...))`. The owner-reverted screen and guard were left untouched. |
| `node --test android-app/tests/architecture-guard.test.cjs` | **FAIL — 7 pass, 1 fail / 8**, isolated confirmation of the same direct-networking violation in the owner-reverted profile screen. |
| Android route/auth contract tests | **PASS — 7/7** via `node --test android-app/tests/mobile-security-api-contract.test.cjs android-app/tests/mobile-auth-contract-doc.test.cjs`. Includes static verification that Android opens canonical signup and that registration requires a completed `REGISTER` liveness challenge; not a device E2E. |
| `npm run test:mobile:backend` | **PASS — 26/26** (6 request-boundary tests and 20 mobile auth/session tests), rerun this pass; challenge binding and fail-closed MFA setup/delivery errors included. |
| Canonical signup/liveness tests | **Previous targeted result: PASS — 32/32** via `tsx --test tests/register-live-stage.test.ts tests/signup-track.test.ts tests/identity-flow.test.ts`; constituent tests also ran in the root suite this pass. |
| API route guard + schema parity + DB schema tests | **PASS — 23 tests** in the previous targeted run; root suite including these test files was rerun this pass. The stale Prisma model-count assertion was updated from 67 to 70. |
| Full root `npm test` | **PASS — 997 pass, 0 fail, 1 skipped out of 998** (rerun in this verification pass). The missing examples were a project configuration/documentation gap: README and SQLite setup docs instruct developers to copy `.env.sqlite.example`, `.gitignore` explicitly permits both example files, and `compose.dev.yaml` contains the corresponding local-demo settings. Added complete local SQLite and production templates; local values are explicitly development-only, while production secrets and host values remain blank/placeholders and must be replaced. |
| `tests/mobile-auth-schema-integration.test.mjs` | **Previous result: FAIL — 2 pass, 1 fail**. Its migration-string assertion reports “migration missing MobileDevice”; not rerun during this pass. |
| SQLite and PostgreSQL `prisma validate` | **Previous result: PASS**; not rerun during this pass. |
| Web `npm run build` | **BLOCKED** — face assets setup passed, then the production validator stopped because no PostgreSQL `DATABASE_URL` is configured. No placeholder production credentials or database were supplied. |
| Live PostgreSQL migration/integration | **NOT RUN** — `docker info` confirmed Docker server 29.8.1, but `docker image ls postgres` returned no image and no PostgreSQL test URL/container was configured. The Stage 62 HTTP suite rejects non-`file:` database URLs. A PostgreSQL run therefore needs a disposable test server/database, PostgreSQL Prisma client generation and reviewed migrations/constraints, plus a PostgreSQL-capable version of the Stage 62 harness; no production database should be used. |
| Device/provider/database environment probe | **BLOCKED for acceptance** — no `DATABASE_URL`, Stage 62 test URLs, Rubika/email OTP credentials, or `adb` executable were present. `ANDROID_HOME` was set, but `platform-tools\\adb.exe` was absent at that path and the standard local SDK path. |
| Native Android APK / EAS build | **NOT RUN** — Android JS bundle, SDK dependency check and readiness passed; native/EAS build was not executed. |

## 7. Remaining blockers and milestone disposition

1. Run the interactive registration acceptance against a fresh isolated SQLite backend. Configure the Android app to reach that backend over HTTPS, use a camera-capable device, open registration from the Android app, and complete the real canonical signup/liveness flow. The runner is manual/operator-assisted; it checks the resulting database account, accepted `REGISTER` evidence, active face profile, real Android OTP/session records, shared identity, and bidirectional profile persistence. It refuses to pass when OTP is bypassed. It is SQLite-only and has not yet been executed.
2. Provide real test-only Rubika provider access and `OTP_LOGIN_MODE=required`, `OTP_PEPPER`, and `MOBILE_TOKEN_PEPPER`; link the participant’s own Rubika account. The runner currently requires a real Rubika link and consumed Rubika OTP. Email OTP would require a separate runner update. Never put provider credentials in source control or use production secrets.
3. Run Android SecureStore, foreground refresh and session-expiry checks on a physical device/emulator. `ANDROID_HOME` is set, but `adb` is absent from PATH and both checked SDK locations; no device run was possible.
4. PostgreSQL acceptance requires a disposable PostgreSQL server/database, PostgreSQL Prisma client generation, reviewed PostgreSQL migrations/constraints, and extending the currently SQLite-only Stage 62 HTTP harness. Docker is available, but the PostgreSQL image/server and test URL are not configured. Do not point these tests at production.
5. The remaining Android test failure is a real architecture-policy violation in the owner-reverted profile screen: its phone-verification helper calls `fetch` directly from a screen. The test is not stale; preserve the owner-reverted file and do not weaken the guard. The owner must decide whether to restore the centralized API-layer pattern in a later authorized change.
6. The real registration entry point launches an external browser for canonical `/signup`; the operator must confirm the handoff on device, complete signup, return to Android, and log in. The interactive script performs subsequent cross-client checks through authenticated central API routes rather than automating the Web UI.
7. Root test suite passes; the production web build remains blocked until a real PostgreSQL build environment is supplied. No production credentials were substituted.
8. Offline durable write queues, deletion/tombstone propagation, real-time updates, broader shared DTO/error-format adoption, and API versioning/OpenAPI coverage remain incomplete or unverified.

**Final disposition:** the core tested cross-client data paths are real and database-backed, but Stage 62 Phase 1 remains **NOT COMPLETE**. The final acceptance criterion is demonstrated for applications, status, bidirectional profile updates, documents, and the OTP verification route only. It is not demonstrated for Android registration, shared-account persistence after actual signup, actual OTP delivery, or on-device authentication. No liveness or OTP security gate was bypassed.

## 8. Files changed in this implementation sequence

**Android:** `android-app/app.json`, `android-app/MOBILE_AUTH_BACKEND_CONTRACT.md`, `android-app/app/login.tsx`, `android-app/app/(tabs)/services.tsx`, `android-app/app/(tabs)/home.tsx`, `android-app/app/(tabs)/_layout.tsx`, `android-app/app/(tabs)/profile-edit.tsx`, `android-app/package.json`, `android-app/package-lock.json`, `android-app/src/lib/api/account.ts`, `android-app/src/lib/api/applications.ts`, `android-app/src/lib/api/errorModel.mjs`, `android-app/src/lib/api/origin.ts`, `android-app/src/lib/auth/authFlow.mjs`, `android-app/src/lib/auth/deviceIdContract.mjs`, `android-app/src/lib/auth/mobileAuth.ts`, `android-app/src/lib/i18n/translations.ts`, `android-app/src/lib/state/queries.ts`, `android-app/src/lib/state/useResource.ts`, `android-app/tests/android-build-config.test.cjs`, `android-app/tests/android-config.test.cjs`, `android-app/tests/application-idempotency.test.cjs`, `android-app/tests/auth-flow.test.cjs`, `android-app/tests/architecture-guard.test.cjs`, `android-app/tests/profile-edit-contract.test.cjs`, `android-app/tests/mobile-security-api-contract.test.cjs`, `android-app/tests/mobile-auth-contract-doc.test.cjs`.

**Web/backend/database:** `app/account/page.tsx`, `app/api/account/route.ts`, `app/api/documents/route.ts`, `app/api/requests/route.ts`, `app/passport/page.tsx`, `app/register/page.tsx`, `app/visa/page.tsx`, `lib/i18n/dict-messages.ts`, `lib/idempotency-key.ts`, `lib/mobile/deps.ts`, `lib/mobile/login-core.ts`, `lib/otp-login.ts`, `lib/mobile/session-core.ts`, `integration-staging/mobile-auth-backend/lib/mobile/login-core.ts`, `prisma/migrations/20261202100000_request_idempotency/migration.sql`, `prisma/postgres-constraints/012_request_idempotency.sql`, `prisma/postgres-constraints/013_user_email_otp.sql`, `prisma/schema.prisma`, `prisma/schema.postgres.prisma`, `prisma/schema.sqlite-source.prisma`, `tsconfig.json`.

**Tests/report/docs/config:** `STAGE62-AUDIT-REPORT.md`, `MOBILE-STAGE64.8-AUTH-ADAPTER.md`, `package.json`, `.env.example`, `.env.sqlite.example`, `scripts/stage62-android-registration-acceptance.mjs`, `tests/api-route-guards.test.ts`, `tests/db-schema-core.test.mjs`, `tests/stage62-real-db.integration.test.mjs`, `integration-staging/mobile-auth-backend/tests/mobile-auth.test.ts`.
