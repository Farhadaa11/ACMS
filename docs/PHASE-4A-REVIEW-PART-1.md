# ACMS Phase 4A Passkey Pre-Implementation Review — Part 1

**Status:** IN PROGRESS (Part 1 of Phase A; not complete).  
**Scope:** Database/identity model (A), Web authentication (B), Android authentication (C).  
**Constraints observed:** No package installs, no file edits, no migrations, no secret changes.

---

## A. Database and Identity Model

### A.1 User model — `prisma/schema.prisma:10-59`

| Field | Type | Notes |
|-------|------|-------|
| `id` | `String @id @default(cuid())` | Primary key |
| `username` | `String @unique` | Login identifier |
| `passwordHash` | `String` | bcrypt |
| `email` | `String? @unique` | Optional, verified via `emailVerifiedAt` |
| `sessionVersion` | `Int @default(0)` | Revocation counter; incremented on password change / reset |
| `mfaSecret` | `String?` | AES-256-GCM encrypted TOTP secret (field-crypto) |
| `mfaEnabledAt` | `DateTime?` | Non-null ⇒ MFA required |
| `mfaLastStep` | `Int?` | TOTP counter / replay protection |
| `mfaRecovery` | `String @default("[]")` | JSON array of HMAC'd recovery codes |
| `active` | `Boolean @default(true)` | Account lock |
| `lockedUntil`, `failedLogins` | — | Brute-force lockout |
| `faceReviewStatus` | `String?` | Face enrollment status |

**Status:** IMPLEMENTED  
**Current behavior:** Single password credential per user (`passwordHash`), single MFA secret (`mfaSecret`), single face profile (`faceProfile` 1:1 via `FaceProfile.userId @unique` at schema.prisma:824).  
**Security implications:** No existing support for multiple authentication credentials per user. Adding passkeys requires a separate credential table (one-to-many from User).  
**Recommended integration point:** New `WebAuthnCredential` model with `userId` relation (one-to-many), plus a `WebAuthnChallenge` model for registration/auth challenges (mirrors existing `FaceChallenge` pattern at schema.prisma:837).  
**Requires:** Schema migration (new Prisma models). No package, no native config, no env change.

### A.2 Mobile device/session models — `prisma/schema.prisma:1236-1284`

- `MobileDevice` (1236): `userId` → User (cascade), `platform`, `appVersion`, `revokedAt`.
- `MobileSession` (1249): `userId`, `deviceId`, `familyId`, `refreshHash @unique`, `accessHash @unique`, access/idle/absolute expiry, reuse detection.
- `MobileMfaChallenge` (1272): `userId`, `deviceId`, `expiresAt`, `attempts`.

**Status:** IMPLEMENTED  
**Current behavior:** Opaque-token mobile sessions (not JWT), device-bound, family-scoped revocation, reuse detection.  
**Security implications:** Mobile auth is separate from web JWT sessions. Passkey registration on Android would need to bind to `MobileDevice`/`MobileSession`.  
**Recommended integration point:** Android passkey registration stores credential ID / public key in a new model keyed by `userId` + device; authentication returns `userId` → mobile session issuance via `session-core.ts`.  
**Requires:** Schema migration (credential storage). No package install yet (native dependency TBD).

### A.3 Existing challenge/evidence patterns (templates for WebAuthn)

- `FaceChallenge` (schema.prisma:837-860): `userId`, `purpose` (LOGIN|REGISTER|FAMILY_VERIFY), `steps`, `expiresAt`, `consumedAt`, `attempts`, `ipAddress`. Indexed by `[userId, purpose, createdAt]` and `[expiresAt]`.
- `FaceCheck` (schema.prisma:197-218): `challengeHash @unique`, `status`, `expiresAt`, `consumedAt`.
- `OTPVerification` (schema.prisma:511-525): `userId?`, `channel`, `codeHash`, `expiresAt`, `consumedAt`, `attempts`.

**Status:** IMPLEMENTED  
**Current behavior:** Challenge-based flows with single-use consumption and TTL.  
**Security implications:** These patterns are directly reusable for WebAuthn challenge storage (challenge bytes + origin + userHandle + expiry).  
**Recommended integration point:** `WebAuthnChallenge` model mirroring `FaceChallenge`, with `challenge` (base64url), `userId`, `type` (registration|authentication), `expiresAt`, `consumedAt`.  
**Requires:** Schema migration only.

---

## B. Web Authentication

### B.1 Web login route — `app/api/auth/login/route.ts:19-65`

Flow order:
1. Rate limit by IP (`rateLimitShared('login:'+ip, 20, 10min)`) and by IP+username (8/10min) (lines 21-31).
2. bcrypt compare against `user.passwordHash` (lines 34-41); dummy hash for unknown users (lines 16-17).
3. OTP requirement check via `otpRequirement(user)` (line 45); if required → OTP challenge, no session yet (lines 47-57).
4. `afterFactors(user, ip, 'PASSWORD')` (line 58) → MFA → face → `finishLogin` → `createSession`.

**Status:** IMPLEMENTED  
**Current behavior:** Password is factor 1; OTP is optional factor 2; MFA (TOTP) and face are handled in `afterFactors`; session (JWT cookie) issued only at `finishLogin`.  
**Security implications:** No WebAuthn/passkey step exists. Any WebAuthn integration must slot into `afterFactors` so that CSRF, rate limiting, audit, and sessionVersion revocation all still apply.  
**Recommended integration point:** Add a WebAuthn factor between MFA and face in `afterFactors` (or as an alternative to MFA for citizen users), gated by a `WebAuthnCredential` existence check. Session issued via existing `createSession` / `finishLogin`.  
**Requires:** New API routes under `/api/auth/webauthn/` (registration + authentication), schema migration. No package install yet (WebAuthn server lib TBD). No env change (`APP_URL` already set for relying-party ID/origin).

### B.2 Web registration route — `app/api/auth/register/route.ts:14-61`

- Mandatory face photo + live face verification; user created `active:false` until email verification (lines 43, 54).
- `passwordHash` bcrypt cost 12 (lines 44, 54).
- `faceReviewStatus: 'PENDING'` for review path (line 44).

**Status:** IMPLEMENTED  
**Current behavior:** No passkey registration during sign-up; face is the biometric factor.  
**Security implications:** Passkey registration could be offered post-registration (account settings) or during registration (optional). Must not bypass mandatory face/email steps.  
**Recommended integration point:** POST `/api/account/webauthn/register` (settings, after login) and/or optional step in registration after face/email.  
**Requires:** Schema migration, new route. No package install yet.

### B.3 Session issuance and validation — `lib/auth.ts`

- `createSession(user)` (lines 29-45): HS256 JWT, 8h TTL, embeds `sv` (sessionVersion), sets `acms_session` cookie (httpOnly, SameSite=Lax, secure in prod).
- `getSession()` (lines 51-89): verifies JWT, re-fetches user from DB, checks `active` and `sessionVersion` match (line 84); mobile Bearer path delegates to `mobile/session-core.ts`.
- `sessionVersion` incremented on password change (`lib/mfa.ts:137` `resetMfa`).

**Status:** IMPLEMENTED  
**Current behavior:** JWT sessions are the authoritative web session; sessionVersion provides revocation.  
**Security implications:** WebAuthn authentication must result in the same `createSession` call so sessionVersion revocation and cookie attributes apply uniformly. No separate passkey session.  
**Recommended integration point:** WebAuthn auth success → `finishLogin(user, 'WEBAUTHN')` (or direct `createSession`) after all factors verified.  
**Requires:** No changes to `auth.ts`; new routes call existing functions.

### B.4 MFA flow — `lib/mfa.ts`

- `mfaRequirement(user)` (lines 30-34): `VERIFY` if `mfaEnabledAt` set; `ENROLL` if staff mode required; `NONE` for citizens.
- `signStepToken(kind, userId, method)` (lines 49-56): short-lived signed step token (5min MFA / 10min enroll).
- `checkMfaCode(userId, codeInput)` (lines 99-123): TOTP or recovery code, atomic single-use via conditional update.
- `resetMfa` (lines 136-138): clears MFA data + increments `sessionVersion`.

**Status:** IMPLEMENTED  
**Current behavior:** MFA (TOTP) applies to staff roles only (`isStaffRole` = role !== 'CITIZEN'). Citizens use OTP + face.  
**Security implications:** Passkeys for citizens would be a new factor class; must not conflate with TOTP `mfaLastStep` / `mfaEnabledAt`.  
**Recommended integration point:** WebAuthn is orthogonal to MFA — track separately (e.g., `webauthnEnabledAt` on User or a credential count in `WebAuthnCredential`). `afterFactors` can branch: if user has passkey credential → WebAuthn challenge; elif MFA required → TOTP.  
**Requires:** Schema migration (User field or credential table). No package install yet.

### B.5 CSRF — `lib/csrf-core.ts:1-13`

- `originAllowed()`: rejects cross-site `secFetchSite`; requires Origin for same-site non-safe requests; allows origin-less clients (curl).
- Applied presumably in middleware; not shown in route files directly.

**Status:** IMPLEMENTED  
**Current behavior:** Origin-based CSRF defense on state-changing requests.  
**Security implications:** WebAuthn registration/auth endpoints are state-changing; must be covered by CSRF origin check (or same-site cookie).  
**Recommended integration point:** Ensure `/api/auth/webauthn/*` routes are behind CSRF/middleware origin check.  
**Requires:** No code change if middleware covers all `/api/auth/*`; verify middleware coverage. No package/schema/native/env change.

### B.6 Rate limiting — `lib/ratelimit-shared.ts` (via `RateBucket` model at schema.prisma:1007-1012)

- `rateLimitShared(key, max, windowMs)` used in login route (lines 21, 30).
- `RateBucket`: `key @id`, `count`, `resetAt`; DB-backed, shared across instances.

**Status:** IMPLEMENTED  
**Current behavior:** Login rate-limited by IP and IP+username.  
**Security implications:** WebAuthn endpoints need their own rate-limit buckets (registration and authentication separately) to prevent brute-force on assertion signatures and challenge exhaustion.  
**Recommended integration point:** `rateLimitShared('webauthn:reg:'+ip, ...)` and `rateLimitShared('webauthn:auth:'+ip:username, ...)` in new routes.  
**Requires:** No package/schema change (RateBucket already exists). New route code only.

---

## C. Android Authentication

### C.1 Expo / React Native versions — `android-app/package.json:31,49`

- `expo`: `~54.0.0` (SDK 54)
- `react-native`: `0.81.5`
- `react`: `19.1.0`

**Status:** IMPLEMENTED  
**Current behavior:** Expo SDK 54 (managed workflow), React Native 0.81.5.  
**Security implications:** SDK 54 is recent; Credential Manager support depends on Expo library availability.  
**Recommended integration point:** N/A (informational).  
**Requires:** None for review.

### C.2 Installed authentication-related Expo libraries — `android-app/package.json`

| Package | Version | Purpose |
|---------|---------|---------|
| `expo-local-authentication` | `~17.0.0` | Device biometrics (fingerprint/face) via `authenticateAsync()` — local only, NOT WebAuthn/passkeys |
| `expo-secure-store` | `~15.0.0` | Encrypted key-value storage |
| `expo-crypto` | `~15.0.0` | Hashing/random (WebPlatform crypto polyfill) |

**Status:** PARTIAL  
**Current behavior:** `expo-local-authentication` provides local device biometric unlock (e.g., unlock SecureStore), not server-facing WebAuthn credential creation/assertion. No `expo-credential-manager` (Android Credential Manager / passkeys) and no `@simplewebauthn/browser` or WebAuthn client library.  
**Security implications:** Android cannot currently create or assert WebAuthn credentials. Local biometrics alone does not provide phishing-resistant server auth.  
**Recommended integration point:** Add `expo-credential-manager` (or equivalent) for Android Credential Manager passkey support; add a WebAuthn client library for browser-based webview if needed.  
**Requires:** Native module/package installation (blocked pending approval), `android/app/build.gradle` config, possibly `AndroidManifest.xml` changes. No schema change on Android side; backend schema migration still needed.

### C.3 Mobile session core — `lib/mobile/session-core.ts:1-105`

- Opaque access/refresh tokens (256-bit CSPRNG), HMAC'd with `MOBILE_TOKEN_PEPPER` (min 32 chars).
- Atomic refresh rotation (`rotateCas`), reuse detection → family revocation.
- `userGate`/`deviceGate` dependency injection for revocation checks.

**Status:** IMPLEMENTED  
**Current behavior:** Mobile sessions are device-bound, family-scoped, with reuse detection. Issued via `complete()` in `login-core.ts:71-76` after password + MFA + face.  
**Security implications:** Passkey auth on Android must issue the same session type (opaque tokens) so existing refresh/revoke/logout logic applies.  
**Recommended integration point:** Android passkey assertion → server verifies → `sessions.create({userId, deviceId, ...})` → return access/refresh tokens.  
**Requires:** Backend route for mobile passkey auth; schema migration for credential storage. Native package install blocked pending approval.

### C.4 Mobile login core — `lib/mobile/login-core.ts:78-176`

- `handleLogin`: validate input → rate limit → `web.verifyCredentials` (WebAuthPort, delegates to web login policy) → MFA challenge → face check → `complete()` issues tokens.
- `handleMfaVerify`: verify MFA code → face check → `complete()`.
- `handleRefresh`/`handleLogout`: session-core operations.

**Status:** IMPLEMENTED  
**Current behavior:** Mobile login reuses web credential verification via `WebAuthPort`; MFA and face are sequential gates before token issuance.  
**Security implications:** WebAuthn on Android would need a new `WebAuthPort` status or a parallel path that still ends at `complete()`. Face policy (`FACE_LOGIN_MODE`) still applies after passkey auth.  
**Recommended integration point:** Add `WEBAUTHN_OK` status to `WebAuthPort.verifyCredentials` result, or a separate `handleWebAuthnLogin` that verifies the assertion then calls `complete()`.  
**Requires:** Native package (Credential Manager) blocked pending approval; backend route; schema migration.

### C.5 Mobile routes — `app/api/mobile/auth/`

- `login/route.ts`, `refresh/route.ts`, `mfa/verify/route.ts`, `face-complete/route.ts` (from prior context; not re-read in this run).
- Mobile auth is separate from web JWT; no shared session table.

**Status:** IMPLEMENTED (partial knowledge from prior context)  
**Current behavior:** Separate mobile auth stack with opaque tokens.  
**Security implications:** Passkey support must be added to both web (JWT) and mobile (opaque token) paths consistently.  
**Recommended integration point:** Web routes under `/api/auth/webauthn/`; mobile routes under `/api/api/mobile/auth/webauthn/` (or extend existing login route).  
**Requires:** Schema migration, new routes, native package for Android.

---

## Findings Summary

| Area | Status | Key Finding |
|------|--------|-------------|
| A.1 User/identity model | IMPLEMENTED (no WebAuthn) | Single password + single MFA secret per user; no multi-credential support. New `WebAuthnCredential` + `WebAuthnChallenge` models needed. |
| A.2 Mobile device/session | IMPLEMENTED | Opaque-token sessions, device-bound, family revocation. Passkey auth must issue same token type. |
| A.3 Challenge patterns | IMPLEMENTED | `FaceChallenge`/`OTPVerification` are direct templates for WebAuthn challenge storage. |
| B.1 Web login | IMPLEMENTED | Password → OTP → `afterFactors` (MFA → face → `finishLogin` → `createSession`). WebAuthn must slot into `afterFactors`. |
| B.2 Web registration | IMPLEMENTED | Mandatory face + email; user inactive until verified. Passkey = optional post-registration step. |
| B.3 Session (auth.ts) | IMPLEMENTED | HS256 JWT, 8h, sessionVersion revocation, `acms_session` cookie. WebAuthn success → same `createSession`. |
| B.4 MFA | IMPLEMENTED | TOTP for staff only; citizens use OTP+face. Passkey tracked separately from `mfaLastStep`. |
| B.5 CSRF | IMPLEMENTED | Origin-based; must cover new `/api/auth/webauthn/*` routes. |
| B.6 Rate limiting | IMPLEMENTED | `RateBucket` exists; new buckets needed for WebAuthn endpoints. |
| C.1 Expo/RN versions | IMPLEMENTED | SDK 54, RN 0.81.5. |
| C.2 Expo auth libs | PARTIAL | `expo-local-authentication` (local biometrics only), `expo-secure-store`, `expo-crypto`. No Credential Manager / passkeys library. |
| C.3 Mobile session-core | IMPLEMENTED | Opaque tokens, reuse detection, family revocation. |
| C.4 Mobile login-core | IMPLEMENTED | WebAuthPort delegates to web policy; face gate before tokens. |
| C.5 Mobile routes | IMPLEMENTED (prior context) | Separate from web JWT stack. |

**No WebAuthn credential model exists in Prisma schema.** **No WebAuthn/passkey library is installed** (server or client). **No Android Credential Manager package exists.** All three require schema migration and (for Android) native package installation pending approval.

---

## Unresolved Questions

1. **WebAuthn server library:** `@simplewebauthn/server` is not installed. Phase 4 constraint prohibits install without approval. Confirm whether to (a) request approval to install it, or (b) implement WebAuthn verification using only `node:crypto` (standard library, permitted).
2. **WebAuthn client library for web:** `@simplewebauthn/browser` not installed. Same approval question for the Next.js frontend.
3. **Android Credential Manager:** `expo-credential-manager` not installed; native module addition requires approval per Phase 4 constraint. Confirm whether to proceed or document as deferred.
4. **Credential model shape:** Should `WebAuthnCredential` store `credentialID`, `publicKey`, `counter`, `transports`, `aaguid`, `credentialType`, `backedUp`? Or a minimal subset?
5. **User field vs credential table:** Add `webauthnEnabledAt` to User model, or pure one-to-many `WebAuthnCredential.userId`? (Recommendation: pure table for multi-credential support.)
6. **MFA interaction:** Does WebAuthn replace TOTP for staff, or sit alongside it? Does it satisfy `mfaRequirement`?
7. **Face policy interaction:** Does successful WebAuthn auth still require face verification under `FACE_LOGIN_MODE=required`?
8. **Relying Party ID:** `APP_URL=http://localhost:3000` → RP ID `localhost`? Production RP ID TBD.

---

## Next Smallest Review Section

**Phase A Part 2:** Inspect middleware + route coverage (CSRF/auth middleware), the `app/api/mobile/auth/` route files, `lib/ratelimit-shared.ts`, `lib/security-events.ts`, and `lib/face/challenge-session.ts` to confirm middleware covers all `/api/auth/*` paths and to capture the exact challenge-session TTL/attempt pattern for reuse in WebAuthn challenge design. Then produce `docs/PHASE-4A-REVIEW-PART-2.md`.
