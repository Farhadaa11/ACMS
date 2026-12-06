# ACMS Phase 4A — Passkey Architecture Requirements

**Status:** REQUIREMENTS SPECIFICATION (pre-implementation).  
**Scope:** WebAuthn registration/authentication, challenge management, credential storage, session issuance, Android Credential Manager, security controls, standards mapping, test readiness, implementation dependencies.  
**Constraints:** Read-only specification. No implementation, no package installation, no migrations, no builds, no production operations.

---

## 1. WebAuthn Registration Requirements

### 1.1 Registration Flow

| Requirement | ID | Status | Details |
|-------------|----|--------|---------|
| User must be authenticated before registering a passkey | REG-01 | NOT_IMPLEMENTED | Requires valid web session (`getSession`) or mobile session. No anonymous passkey registration. |
| Re-authentication required for registration | REG-02 | NOT_IMPLEMENTED | Password + session required (mirrors `app/api/account/password/route.ts:4` current-password check). |
| Rate limiting on registration endpoint | REG-03 | NOT_IMPLEMENTED | `rateLimitShared('webauthn:reg:'+ip, ...)` per IP; `rateLimitShared('webauthn:reg:user:'+userId, ...)` per user. |
| Challenge issued server-side before client call | REG-04 | NOT_IMPLEMENTED | Server generates random 16+ byte nonce, stores in `WebAuthnChallenge`, returns to client. |
| Challenge bound to user and RP ID | REG-05 | NOT_IMPLEMENTED | Challenge row includes `userId`, `rpId`, `origin`, `type='registration'`. |
| One-time challenge consumption | REG-06 | NOT_IMPLEMENTED | `consumedAt` set on successful registration; challenge cannot be reused. |
| Challenge expiration | REG-07 | NOT_IMPLEMENTED | TTL recommended 1-5 minutes (face uses `FACE_TTL_MS=5min` at `lib/face/challenge-session.ts:10`). |
| Multiple credentials per account supported | REG-08 | NOT_IMPLEMENTED | `WebAuthnCredential` one-to-many from `User` (no `userId @unique` constraint). |
| Credential storage: credential ID, public key, counter | REG-09 | NOT_IMPLEMENTED | `WebAuthnCredential` stores `credentialID`, `publicKey` (COSE), `counter`, `transports`, `aaguid`, `backedUp`. |
| Audit log on registration | REG-10 | NOT_IMPLEMENTED | `audit(userId, 'WEBAUTHN_REGISTER', ...)` via `lib/auth.ts:111-115`. |
| Security event on registration | REG-11 | NOT_IMPLEMENTED | `recordSecurityEvent('WEBAUTHN_REGISTERED', ...)` via `lib/security-events.ts:4-8`. |
| No passkey registration during sign-up (initial) | REG-12 | NOT_IMPLEMENTED | Registration offered post-login in account settings only; not during `/api/auth/register`. |

### 1.2 Registration Endpoints

| Endpoint | Method | Auth Required | File (new) |
|----------|--------|---------------|------------|
| `/api/auth/webauthn/register/start` | POST | Session | Issues challenge, returns `PublicKeyCredentialCreationOptions` |
| `/api/auth/webauthn/register/finish` | POST | Session + challenge | Verifies attestation, stores credential, returns success |
| `/api/account/webauthn/list` | GET | Session | Lists user's registered credentials (metadata only, no private keys) |
| `/api/account/webauthn/remove` | POST | Session + password | Removes a credential by ID |

---

## 2. WebAuthn Authentication Requirements

### 2.1 Authentication Flow

| Requirement | ID | Status | Details |
|-------------|----|--------|---------|
| WebAuthn as factor in `afterFactors` chain | AUTH-01 | NOT_IMPLEMENTED | Inserted between MFA and face in `lib/login-flow.ts:39-49`; gated by `WebAuthnCredential` existence. |
| WebAuthn cannot bypass face verification | AUTH-02 | NOT_IMPLEMENTED | `faceRequirement` (`lib/login-flow.ts:14-19`) still enforced after WebAuthn success. |
| WebAuthn cannot bypass MFA when required | AUTH-03 | NOT_IMPLEMENTED | `mfaRequirement` (`lib/mfa.ts:30-34`) still enforced; WebAuthn is orthogonal to TOTP `mfaEnabledAt`. |
| WebAuthn cannot bypass OTP when required | AUTH-04 | NOT_IMPLEMENTED | `otpRequirement` (`lib/otp-login.ts:12-17`) still enforced before WebAuthn branch. |
| Challenge issued server-side before assertion | AUTH-05 | NOT_IMPLEMENTED | Server generates nonce, stores in `WebAuthnChallenge` with `type='authentication'`. |
| Challenge bound to user, RP ID, origin | AUTH-06 | NOT_IMPLEMENTED | Challenge row includes `userId`, `rpId`, `origin`, `userHandle`. |
| One-time challenge consumption | AUTH-07 | NOT_IMPLEMENTED | `consumedAt` set on successful assertion. |
| Challenge expiration | AUTH-08 | NOT_IMPLEMENTED | TTL recommended 1-5 minutes. |
| Origin validation on assertion | AUTH-09 | NOT_IMPLEMENTED | `clientDataJSON.origin` must match `APP_URL` host; middleware CSRF (`middleware.ts:8-10`) covers `/api/*`. |
| RP ID validation | AUTH-10 | NOT_IMPLEMENTED | `clientDataJSON` RP ID must match configured `WEBAUTHN_RP_ID`. |
| Public-key signature verification | AUTH-11 | NOT_IMPLEMENTED | Verify authenticator signature over `clientDataJSON` + `authenticatorData` using stored public key (`node:crypto.verify` or WebAuthn library). |
| Counter replay detection | AUTH-12 | NOT_IMPLEMENTED | Stored `counter` must be >= previous value (anti-clone/rollback). |
| Session issuance on success | AUTH-13 | NOT_IMPLEMENTED | Web: `createSession` / `finishLogin` (`lib/auth.ts:29-45`, `lib/otp-login.ts:50-53`). Mobile: `sessions.create` (`lib/mobile/session-core.ts:48-57`). |
| Audit log on authentication | AUTH-14 | NOT_IMPLEMENTED | `audit(userId, 'WEBAUTHN_AUTHENTICATE', ...)`. |
| Security event on failed assertion | AUTH-15 | NOT_IMPLEMENTED | `recordSecurityEvent('WEBAUTHN_FAILED', ...)` + `recordLoginFailure` for shared lockout. |
| Rate limiting on authentication | AUTH-16 | NOT_IMPLEMENTED | `rateLimitShared('webauthn:auth:'+ip+':'+username, ...)`. |

### 2.2 Authentication Endpoints

| Endpoint | Method | Auth Required | File (new) |
|----------|--------|---------------|------------|
| `/api/auth/webauthn/authenticate/start` | POST | None (pre-auth) | Issues challenge, returns `PublicKeyCredentialRequestOptions` |
| `/api/auth/webauthn/authenticate/finish` | POST | Assertion verified | Verifies assertion, issues session via `createSession`/`sessions.create` |
| `/api/mobile/auth/webauthn/start` | POST | None (pre-auth) | Mobile variant of challenge issuance |
| `/api/mobile/auth/webauthn/finish` | POST | Assertion verified | Mobile variant: returns opaque tokens via `session-core.ts` |

---

## 3. Challenge Management

### 3.1 Separate Challenges for Registration vs Authentication

| Aspect | Registration Challenge | Authentication Challenge |
|--------|----------------------|------------------------|
| Purpose | `type='registration'` | `type='authentication'` |
| userHandle | Optional (user not yet bound) | Required (bound to existing user) |
| Allowed credentials | Empty list (new credential) | List of user's existing credential IDs |
| Challenge storage | `WebAuthnChallenge` table | `WebAuthnChallenge` table |
| Consumption | One-time on registration success | One-time on assertion success |
| Expiration | TTL 1-5 min | TTL 1-5 min |

### 3.2 Challenge Model (Proposed)

| Field | Type | Notes |
|-------|------|-------|
| `id` | `String @id @default(cuid())` | Primary key |
| `userId` | `String?` | Nullable for registration pre-auth |
| `type` | `String` | `registration` or `authentication` |
| `challenge` | `String` | Base64url random nonce (16+ bytes) |
| `origin` | `String` | Expected origin (`APP_URL` host) |
| `rpId` | `String` | Expected relying party ID |
| `userHandle` | `String?` | User handle for authentication |
| `credentialIds` | `String?` | JSON array for authentication allowedCredentials |
| `expiresAt` | `DateTime` | TTL 1-5 minutes |
| `consumedAt` | `DateTime?` | Single-use consumption |
| `attempts` | `Int @default(0)` | Failed attempt counter |
| `ipAddress` | `String?` | Client IP for audit |
| `createdAt` | `DateTime @default(now())` | Creation timestamp |

Indexes: `[userId, type, createdAt]`, `[expiresAt]`, `[id]` (unique lookup).

### 3.3 Challenge Lifecycle

1. **Issue:** Server generates random nonce, stores row with `expiresAt`, `consumedAt=null`, `attempts=0`.
2. **Client receives:** Challenge returned in `PublicKeyCredentialCreationOptions`/`PublicKeyCredentialRequestOptions`.
3. **Client responds:** Client sends attestation/assertion response with `clientDataJSON` containing the challenge.
4. **Verify:** Server looks up challenge by ID, checks not consumed, not expired, origin/RP ID match.
5. **Consume:** Atomic `updateMany` sets `consumedAt=now()` where `consumedAt=null` — single-use guarantee.
6. **Cleanup:** Expired challenges cleaned by cron (pattern from `lib/face/session-store.ts:28-33`).

---

## 4. RP ID and Origin Validation

| Requirement | ID | Status | Details |
|-------------|----|--------|---------|
| RP ID configured via env | RP-01 | NOT_IMPLEMENTED | `WEBAUTHN_RP_ID` environment variable. Dev: `localhost`. Production: registrable domain (not IP). |
| Origin validated via APP_URL | RP-02 | NOT_IMPLEMENTED | `APP_URL` already set (`http://localhost:3000` at `.env`). |
| Middleware CSRF covers WebAuthn endpoints | RP-03 | IMPLEMENTED | `middleware.ts:8-10` covers all `/api/*`. |
| Origin header checked on registration/auth | RP-04 | NOT_IMPLEMENTED | New routes validate `Origin` header against `APP_URL` host. |
| clientDataJSON.origin matches RP | RP-05 | NOT_IMPLEMENTED | Server-side verification in registration/auth finish routes. |

---

## 5. Public-Key Credential Storage

### 5.1 Credential Model (Proposed)

| Field | Type | Notes |
|-------|------|-------|
| `id` | `String @id @default(cuid())` | Primary key |
| `userId` | `String` | Relation to `User` (one-to-many) |
| `credentialID` | `String @unique` | Base64url credential ID |
| `publicKey` | `String` | Base64url COSE public key |
| `counter` | `Int @default(0)` | Signature counter for replay detection |
| `transports` | `String?` | JSON: `usb`, `nfc`, `ble`, `internal`, `hybrid` |
| `aaguid` | `String?` | Authenticator attachment GUID |
| `credentialType` | `String @default("public-key")` | `public-key` |
| `backedUp` | `Boolean @default(false)` | Whether credential is backed up/synced |
| `deviceLabel` | `String?` | User-visible device name |
| `createdAt` | `DateTime @default(now())` | Registration timestamp |
| `lastUsedAt` | `DateTime?` | Last successful authentication |

Indexes: `[userId]`, `[credentialID]` (unique), `[lastUsedAt]`.

### 5.2 Multiple Credentials Per Account

- `WebAuthnCredential.userId` is NOT unique — one user can have many credentials.
- No `userId @unique` constraint (unlike `FaceProfile.userId @unique` at `prisma/schema.prisma:824`).
- Credential list endpoint returns metadata only (no private keys, no credential IDs in plaintext to unauthorized callers).

### 5.3 Credential Verification Logic

1. Look up credential by `credentialID`.
2. Verify `userId` matches authenticated user.
3. Verify authenticator signature using stored `publicKey` (`node:crypto.verify` with COSE key conversion, or WebAuthn library).
4. Check `counter` >= stored counter; update counter on success.
5. Issue session via existing `createSession` / `sessions.create`.

---

## 6. Credential Revocation, Replacement, Recovery, and Last-Factor Protection

### 6.1 Revocation

| Requirement | ID | Status | Details |
|-------------|----|--------|---------|
| User can remove own credential | REV-01 | NOT_IMPLEMENTED | `/api/account/webauthn/remove` requires session + password re-auth. |
| Admin can remove credential (staff accounts) | REV-02 | NOT_IMPLEMENTED | SUPER_ADMIN only; mirrors `app/api/account/biometric/route.ts:8` staff restriction. |
| Credential removal invalidates sessions | REV-03 | NOT_IMPLEMENTED | `sessionVersion` increment (web) + mobile session revoke (mobile) — mirrors `app/api/account/password/route.ts:5`. |
| Credential removal audited | REV-04 | NOT_IMPLEMENTED | `audit(userId, 'WEBAUTHN_REMOVE', ...)`. |
| Security event on removal | REV-05 | NOT_IMPLEMENTED | `recordSecurityEvent('WEBAUTHN_CREDENTIAL_REMOVED', ...)`. |

### 6.2 Replacement

| Requirement | ID | Status | Details |
|-------------|----|--------|---------|
| User can add new credential while old exists | REP-01 | NOT_IMPLEMENTED | Multiple credentials supported (REG-08). |
| Replacement requires authentication | REP-02 | NOT_IMPLEMENTED | Session + password required (same as REG-02). |

### 6.3 Recovery

| Requirement | ID | Status | Details |
|-------------|----|--------|---------|
| Lost-device passkey recovery | REC-01 | NOT_IMPLEMENTED | Endpoint to remove all passkeys via password + session (or recovery flow). |
| Password recovery does not auto-remove passkeys | REC-02 | NOT_IMPLEMENTED | `app/api/auth/password-recovery/reset/route.ts:27-28` does not touch passkeys — documented gap (G7). |
| Recovery flow can flag passkeys for review | REC-03 | NOT_IMPLEMENTED | Optional: recovery completion flags passkeys for re-verification. |
| No lockout if only passkey lost | REC-04 | NOT_IMPLEMENTED | Password + OTP + face remain as fallback factors. |

### 6.4 Last-Factor Protection

| Requirement | ID | Status | Details |
|-------------|----|--------|---------|
| Prevent removal of only remaining factor | LFP-01 | NOT_IMPLEMENTED | Check: user has password + at least one of {face, OTP, passkey}. If passkey is last factor, block removal. |
| `required` passkey mode self-removal blocked | LFP-02 | NOT_IMPLEMENTED | If `WEBAUTHN_MODE=required`, block self-removal (mirrors `MFA_STAFF_MODE=required` at `app/api/account/mfa/disable/route.ts:19`). |

---

## 7. Session Issuance Through Existing Systems

### 7.1 Web Session

| Requirement | ID | Status | Details |
|-------------|----|--------|---------|
| WebAuthn success → `createSession` | SESS-01 | NOT_IMPLEMENTED | `lib/auth.ts:29-45` — HS256 JWT, 8h TTL, `sessionVersion` embedded, `acms_session` cookie. |
| Same cookie attributes | SESS-02 | NOT_IMPLEMENTED | httpOnly, SameSite=Lax, secure in prod (`lib/auth.ts:38-44`). |
| sessionVersion revocation applies | SESS-03 | NOT_IMPLEMENTED | `getSession` checks `sessionVersion` match (`lib/auth.ts:84`). |
| Logout invalidates via sessionVersion | SESS-04 | NOT_IMPLEMENTED | `app/api/auth/logout/route.ts:20`. |

### 7.2 Mobile Session

| Requirement | ID | Status | Details |
|-------------|----|--------|---------|
| WebAuthn success → `sessions.create` | SESS-05 | NOT_IMPLEMENTED | `lib/mobile/session-core.ts:48-57` — opaque access/refresh tokens, device-bound, family-scoped. |
| Same refresh/rotate/revoke logic | SESS-06 | NOT_IMPLEMENTED | `rotateCas` atomic rotation, reuse detection → family revocation (`lib/mobile/session-core.ts:64-83`). |
| Mobile logout-all revokes passkey sessions | SESS-07 | NOT_IMPLEMENTED | `app/api/mobile/auth/logout-all/route.ts:9-17`. |
| Face gate still applies after WebAuthn | SESS-08 | NOT_IMPLEMENTED | `lib/mobile/face-complete.ts:26-90` — face required before token issuance when `FACE_LOGIN_MODE` requires. |

---

## 8. Android Credential Manager Compatibility

### 8.1 Current State (Verified)

| Component | Version | Status | WebAuthn Capable? |
|-----------|---------|--------|-------------------|
| Expo SDK | ~54.0.0 | IMPLEMENTED | Depends on library availability |
| React Native | 0.81.5 | IMPLEMENTED | N/A |
| `expo-local-authentication` | ~17.0.0 | PARTIAL | NO — local biometrics only, not server-facing WebAuthn |
| `expo-secure-store` | ~15.0.0 | IMPLEMENTED | N/A |
| `expo-crypto` | ~15.0.0 | IMPLEMENTED | N/A (hashing/random only) |
| `expo-credential-manager` | NOT INSTALLED | NOT_IMPLEMENTED | Would enable Android Credential Manager passkeys |
| `@simplewebauthn/browser` | NOT INSTALLED | NOT_IMPLEMENTED | Would enable WebAuthn in webview/browser |

### 8.2 Native Integration Requirements (Not Yet Approved)

| Requirement | ID | Status | Details |
|-------------|----|--------|---------|
| Add `expo-credential-manager` | AND-01 | NOT_IMPLEMENTED | Native module for Android Credential Manager passkey creation/assertion. |
| `AndroidManifest.xml` changes | AND-02 | NOT_IMPLEMENTED | Credential Manager service declaration, permissions. |
| `build.gradle` changes | AND-03 | NOT_IMPLEMENTED | Dependency configuration. |
| Backend route for mobile passkey auth | AND-04 | NOT_IMPLEMENTED | `/api/mobile/auth/webauthn/*` variants. |
| `WEBAUTHN_OK` status in `WebAuthPort` | AND-05 | NOT_IMPLEMENTED | `lib/mobile/deps.ts:37-89` — add status, branch to face → `complete()`. |

### 8.3 Android Constraint (Phase 4)

> "Android — do not introduce unreviewed native dependencies; document requirement and request approval if native changes needed."

Android passkey support is **deferred pending approval** for `expo-credential-manager` native module.

---

## 9. Security Event Logging and Rate Limits

### 9.1 Security Events

| Event | Type | Severity | File | Status |
|-------|------|----------|------|--------|
| WebAuthn registration success | `WEBAUTHN_REGISTERED` | MEDIUM | `lib/security-core.ts:4` (needs addition) | NOT_IMPLEMENTED |
| WebAuthn authentication success | `WEBAUTHN_AUTHENTICATED` | LOW | `lib/security-core.ts:4` (needs addition) | NOT_IMPLEMENTED |
| WebAuthn assertion failure | `WEBAUTHN_FAILED` | MEDIUM | `lib/security-core.ts:4` (needs addition) | NOT_IMPLEMENTED |
| WebAuthn credential removed | `WEBAUTHN_CREDENTIAL_REMOVED` | MEDIUM | `lib/security-core.ts:4` (needs addition) | NOT_IMPLEMENTED |
| WebAuthn challenge issued | `WEBAUTHN_CHALLENGE` | LOW | `lib/security-core.ts:4` (needs addition) | NOT_IMPLEMENTED |

`recordSecurityEvent` (`lib/security-events.ts:4-8`) is generic — accepts any `type` string, never throws, writes to `SecurityEvent` table (`prisma/schema.prisma:990-1004`).

### 9.2 Rate Limits

| Bucket | Key Pattern | Max | Window | File | Status |
|--------|-------------|-----|--------|------|--------|
| WebAuthn registration by IP | `webauthn:reg:{ip}` | TBD | TBD | `lib/ratelimit-shared.ts:20-78` | NOT_IMPLEMENTED |
| WebAuthn registration by user | `webauthn:reg:user:{userId}` | TBD | TBD | `lib/ratelimit-shared.ts:20-78` | NOT_IMPLEMENTED |
| WebAuthn authentication by IP+user | `webauthn:auth:{ip}:{user}` | TBD | TBD | `lib/ratelimit-shared.ts:20-78` | NOT_IMPLEMENTED |
| WebAuthn challenge issuance by IP | `webauthn:challenge:{ip}` | TBD | TBD | `lib/ratelimit-shared.ts:20-78` | NOT_IMPLEMENTED |
| WebAuthn credential removal by IP+user | `webauthn:remove:{ip}:{userId}` | TBD | TBD | `lib/ratelimit-shared.ts:20-78` | NOT_IMPLEMENTED |

`RateBucket` model already exists (`prisma/schema.prisma:1007-1012`) — no migration needed for rate limiting.

### 9.3 Account Lockout

| Requirement | ID | Status | Details |
|-------------|----|--------|---------|
| Passkey failures share `failedLogins` lockout | LOCK-01 | NOT_IMPLEMENTED | Call `recordLoginFailure` (`lib/login-failure.ts:11-20`) on assertion failure — prevents factor-switching bypass. |
| Lockout: 5 failures → 15 min | LOCK-02 | IMPLEMENTED | `lib/login-policy.ts:2-3`. |

---

## 10. Standards Mapping (Informational Only — No Compliance Claim)

| Standard | Relevant Requirement | ACMS Current Position | Gap |
|----------|---------------------|----------------------|-----|
| W3C WebAuthn Level 3 | Public-key credential creation/assertion, `clientDataJSON`, `authenticatorData`, RP ID, origin binding | Not implemented | Full WebAuthn server + client needed |
| FIDO2 | CTAP2 authenticator interface, WebAuthn client | Not implemented | Android Credential Manager needed for CTAP2 |
| NIST SP 800-63-4 | Authentication Assurance Level (AAL2/AAL3), phishing-resistant | Existing MFA (TOTP) partially aligns | Passkeys would strengthen to phishing-resistant |
| OWASP Authentication | Session management, CSRF, rate limiting, MFA | Existing controls align (`middleware.ts`, `ratelimit-shared.ts`, `auth.ts`) | Passkey extends MFA options |

**No compliance or certification is claimed or implied.** This mapping identifies where passkeys would strengthen ACMS relative to published standards.

---

## 11. Test Readiness Matrix

| Requirement | Unit Tests | API Integration Tests | Real Browser Tests | Real Android Device Tests | Negative Security Tests | Status |
|-------------|------------|----------------------|-------------------|-------------------------|------------------------|--------|
| Existing auth (login, MFA, face, session) | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | UNKNOWN | Verify against actual route handlers, not mocks |
| Existing mobile auth | UNKNOWN | UNKNOWN | N/A | UNKNOWN | UNKNOWN | `node --test tests/*.test.cjs` |
| WebAuthn registration | NONE | NONE | NONE | N/A | NONE | NOT_IMPLEMENTED |
| WebAuthn authentication | NONE | NONE | NONE | N/A | NONE | NOT_IMPLEMENTED |
| Android Credential Manager | N/A | N/A | N/A | NONE | NONE | NOT_IMPLEMENTED |
| Passkey removal/recovery | NONE | NONE | NONE | NONE | NONE | NOT_IMPLEMENTED |
| Passkey rate limiting | NONE | NONE | N/A | N/A | NONE | NOT_IMPLEMENTED |
| Passkey lockout integration | NONE | NONE | N/A | N/A | NONE | NOT_IMPLEMENTED |

**Test runner:** `node --test` for `.cjs`, `tsx --test` for `.ts` (NOT Jest — confirmed from project context).

**Critical caveat:** Prior verification (`docs/PHASE-3E-INDEPENDENT-VERIFICATION.md`, referenced in Phase A context) notes that IDOR tests did not exercise actual route handlers. Test coverage claims for passkey must be validated against actual route handler execution and database behavior, not mocked units.

---

## 12. Implementation Dependencies

### 12.1 Source Code Changes (No Approval Required for Design)

| Change | File | Phase |
|--------|------|-------|
| WebAuthn registration routes | `app/api/auth/webauthn/register/start/route.ts`, `finish/route.ts` | C |
| WebAuthn authentication routes | `app/api/auth/webauthn/authenticate/start/route.ts`, `finish/route.ts` | C |
| WebAuthn account routes | `app/api/account/webauthn/list/route.ts`, `remove/route.ts` | C |
| Mobile WebAuthn routes | `app/api/mobile/auth/webauthn/start/route.ts`, `finish/route.ts` | D |
| `afterFactors` WebAuthn branching | `lib/login-flow.ts` | C |
| `WebAuthPort` `WEBAUTHN_OK` status | `lib/mobile/deps.ts`, `lib/mobile/login-core.ts` | D |
| Passkey rate-limit buckets | New routes call `rateLimitShared` | C/D |
| Passkey security event types | `lib/security-core.ts` | C |
| Passkey audit calls | `lib/auth.ts` `audit()` | C/D |
| Passkey verification logic | New lib module (e.g., `lib/webauthn/core.ts`) | C |

### 12.2 New Packages/Dependencies (Approval Required — Phase 4 Constraint)

| Package | Purpose | Approval |
|---------|---------|----------|
| `@simplewebauthn/server` | WebAuthn server-side verification | Owner approval required |
| `@simplewebauthn/browser` | WebAuthn client-side API | Owner approval required |
| `expo-credential-manager` | Android Credential Manager passkeys | Owner approval required |

**Alternative (no approval needed):** `node:crypto` standard library (`crypto.verify`) for WebAuthn signature verification — explicitly permitted by Phase 4 constraints ("can use `node:crypto` standard library ... but not custom crypto").

### 12.3 Prisma Schema and Migration (Approval Required)

| Model | Purpose | Approval |
|-------|---------|----------|
| `WebAuthnCredential` | Store public keys, credential IDs, counters (1:many from User) | Owner approval required |
| `WebAuthnChallenge` | Store registration/authentication challenges | Owner approval required |

### 12.4 Android Native Module/Configuration (Approval Required)

| Change | File | Approval |
|--------|------|----------|
| Add `expo-credential-manager` | `android-app/package.json` | Owner approval required |
| AndroidManifest.xml | Credential Manager service declaration | Owner approval required |
| build.gradle | Dependency configuration | Owner approval required |

### 12.5 Environment Variables/Secrets (Approval Required)

| Variable | Purpose | Value Source |
|----------|---------|--------------|
| `WEBAUTHN_RP_ID` | Relying party ID | Owner to define (registrable domain in prod, `localhost` in dev) |
| `WEBAUTHN_RP_NAME` | Relying party display name | Owner to define |
| `WEBAUTHN_ORIGIN` | Expected origin | Derived from `APP_URL` (already set) |

`APP_URL` already configured (`http://localhost:3000` at `.env`) — no new approval needed for this variable.

### 12.6 Infrastructure/External Services

| Item | Required? | Notes |
|------|-----------|-------|
| WebAuthn CA/metadata service | No | Optional for AAGUID validation |
| TPM/hardware security module | No | Server-side key storage in DB is acceptable |
| External WebAuthn provider | No | Self-hosted implementation preferred |

---

## 13. Confirmed Vulnerabilities and Design Gaps (Summary)

| ID | Gap | Severity | Required Before Implementation |
|----|-----|----------|-------------------------------|
| G1 | No `WebAuthnCredential` model | HIGH | Schema migration |
| G2 | No `WebAuthnChallenge` model | HIGH | Schema migration |
| G3 | No WebAuthn server library | HIGH | Package install approval OR `node:crypto` approach |
| G4 | No WebAuthn client library | HIGH | Package install approval OR minimal client bundle |
| G5 | No Android Credential Manager | MEDIUM | Native module approval OR defer Android |
| G6 | No passkey routes | HIGH | New routes |
| G7 | Passkey not invalidated by password recovery | HIGH | Recovery integration or documentation |
| G8 | No lost-device passkey recovery | HIGH | Recovery endpoint |
| G9 | No automatic passkey revocation on stolen device | MEDIUM | Explicit removal flow |
| G10 | No last-factor protection | MEDIUM | Removal guard |
| G11 | No passkey rate-limit buckets | MEDIUM | New `webauthn:*` buckets |
| G12 | No passkey security event types | LOW | New `WEBAUTHN_*` types |
| G13 | Face challenges not reusable | HIGH | Separate challenge model |

---

## 14. Recommended Implementation Phases

| Phase | Goal | Dependencies | Approval Needed |
|-------|------|-------------|-----------------|
| B | Architecture design (design docs only) | None | No |
| C | Web implementation (routes, verification, integration) | G1, G2, G3, G4 | Yes (packages + schema) |
| D | Android implementation (Credential Manager) | G5 | Yes (native module) |
| E | Database migration | G1, G2 | Yes (schema) |
| F | Testing and security review | All above | No |

---

## 15. Decisions Requiring Owner Approval (Final List)

| # | Decision | Options |
|---|----------|---------|
| 1 | WebAuthn server library | Install `@simplewebauthn/server` OR `node:crypto` only |
| 2 | WebAuthn client library | Install `@simplewebauthn/browser` OR bundle minimal client |
| 3 | Android Credential Manager | Add `expo-credential-manager` + native config OR defer Android |
| 4 | Prisma schema migration | Add `WebAuthnCredential` + `WebAuthnChallenge` models |
| 5 | Environment variables | Add `WEBAUTHN_RP_ID`, `WEBAUTHN_RP_NAME`, `WEBAUTHN_ORIGIN` |
| 6 | Passkey MFA interaction | Replace TOTP for staff OR sit alongside TOTP |
| 7 | Face policy interaction | WebAuthn still requires face under `FACE_LOGIN_MODE=required` OR WebAuthn replaces face |
| 8 | Last-factor protection | Block removal of only remaining factor OR allow with warning |
| 9 | Password recovery & passkeys | Invalidate passkeys on recovery OR leave valid + flag for review |

---

**Phase A is complete.** This requirements specification is ready for Phase B architecture design, pending the owner approvals listed above.
