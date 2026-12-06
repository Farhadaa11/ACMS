# ACMS Phase 4B — Passkey System Architecture

**Status:** ARCHITECTURE DESIGN (pre-implementation).  
**Scope:** Unified passkey/WebAuthn/FIDO2 authentication for ACMS Web + Android, integrated with existing auth system.  
**Constraints:** Design only. No source code, schema, package, environment, or infrastructure changes.  
**Source of truth:** Phase A Parts 1–3 and Final Readiness reports (verified against source code).

---

## 1. Architecture Overview

ACMS adopts a **single, centralized passkey system** that plugs into the existing authentication flow as an additional factor — not a parallel authentication system. Passkeys are integrated at the `afterFactors` orchestration point (web) and `WebAuthPort.verifyCredentials` (mobile), so all existing security controls (CSRF, rate limiting, audit, sessionVersion revocation, MFA, face verification) continue to apply.

### Guiding principles

1. **No second authentication system.** WebAuthn is a factor within the existing login chain, not a replacement for it.
2. **Passkey never bypasses mandatory MFA or face verification.** It sits alongside them in policy-defined positions.
3. **Server never trusts client-provided identity.** User ID, role, consulate, and credential ownership are always resolved server-side from the session or credential store.
4. **Separate security properties.** Passkey user verification (WebAuthn UV), device-local biometrics (Expo `expo-local-authentication`), and ACMS face identity matching/liveness are distinct and non-interchangeable.
5. **Multiple credentials per account.** One-to-many `WebAuthnCredential.userId` relation.
6. **No private keys or biometric templates stored.** Only public-key credential material and non-biometric metadata.

### Component diagram

```
+----------------+      HTTPS/WSS      +---------------------------+
|   Web Browser  | <-------------------> |   Next.js API Routes      |
| (Passkey UI)   |   /api/auth/webauthn/ |   /api/account/webauthn/  |
+----------------+      HTTPS          +---------------------------+
                                                  |
                                                  v
+----------------+      HTTPS/WSS      +---------------------------+
|  Android App   | <-------------------> |   Next.js API Routes      |
| (Credential    |   /api/mobile/auth/   |   /api/mobile/auth/webauthn/
|  Manager)      |   /api/mobile/auth/   |   /api/mobile/auth/webauthn/
+----------------+      HTTPS          +---------------------------+
                                                  |
                                                  v
+---------------------------------------------------------------+
|  ACMS WebAuthn Verification Service (new lib module)          |
|  - Challenge generation (crypto.randomBytes)                  |
|  - Challenge storage: WebAuthnChallenge (Prisma)              |
|  - Attestation/assertion verification (node:crypto or lib)    |
|  - RP ID / origin / challenge / counter validation            |
+---------------------------------------------------------------+
                                                  |
                                                  v
+---------------------------------------------------------------+
|  Existing Auth Services                                       |
|  - afterFactors (lib/login-flow.ts) - web factor orchestration|
|  - WebAuthPort.verifyCredentials (lib/mobile/deps.ts) - mobile|
|  - createSession / getSession (lib/auth.ts) - web JWT sessions|
|  - sessions.create / refresh (lib/mobile/session-core.ts)     |
|  - MFA (lib/mfa.ts), OTP (lib/otp-login.ts)                   |
|  - Face verification (lib/face/*)                             |
+---------------------------------------------------------------+
                                                  |
                                                  v
+---------------------------------------------------------------+
|  Security Infrastructure (existing, reused)                   |
|  - CSRF origin validation (middleware.ts, csrf-core.ts)       |
|  - Rate limiting (ratelimit-shared.ts, RateBucket model)      |
|  - Security events (security-events.ts, security-core.ts)     |
|  - Audit chain (lib/auth.ts writeAuditTx, AuditLog model)     |
|  - Login failure tracking / lockout (login-failure.ts)        |
+---------------------------------------------------------------+
                                                  |
                                                  v
+---------------------------------------------------------------+
|  Data Layer                                                   |
|  - Prisma / SQLite (dev) / PostgreSQL (prod schema exists)    |
|  - User, WebAuthnCredential (new), WebAuthnChallenge (new)    |
+---------------------------------------------------------------+
```

### Trust boundaries

| Boundary | Direction | Trust Level | Enforcement |
|----------|-----------|-------------|-------------|
| Browser → API | Inbound | Untrusted | CSRF origin check, input validation, session auth |
| Android → API | Inbound | Untrusted | Bearer token auth, input validation, rate limiting |
| API → WebAuthn Service | Internal | Trusted | Same process, no network boundary |
| WebAuthn Service → DB | Outbound | Trusted | Prisma parameterized queries |
| API → External (email/SMS) | Outbound | Partially trusted | Notification service, no credential data |
| Client authenticator → API | Inbound | Untrusted | Signature verification over clientDataJSON + authenticatorData |

**Trusted components:** Next.js API routes, WebAuthn verification service, existing auth services (afterFactors, createSession, session-core), Prisma/DB, security middleware.

**Untrusted components:** Web browser, Android app, client authenticator, client-provided user IDs/roles/consulate IDs/verification status.

---

## 2. Trust Boundaries and Server-Side Identity Resolution

The server must never trust:
- Client-provided `userId`, `username`, `role`, `consulateId`, `departmentId`
- Client-provided verification status (face passed, MFA verified, etc.)
- Client-provided credential ownership (credential ID → user mapping)
- Client-provided authentication results (assertion "valid" flag)

**Server-side identity resolution points:**

| Operation | Identity Source | File |
|-----------|----------------|------|
| Web session validation | JWT `sub` + DB re-fetch, `sessionVersion` check | `lib/auth.ts:51-89` |
| Mobile session validation | Bearer token → `sessions.authenticate` → DB user lookup | `lib/auth.ts:56-72`, `lib/mobile/session-core.ts:84-95` |
| Credential ownership | `WebAuthnCredential.userId` resolved from DB by `credentialID` | New service |
| Challenge ownership | `WebAuthnChallenge.userId` resolved from DB by challenge ID | New service |
| MFA/face status | DB re-fetch (not from token or client) | `lib/auth.ts:79-84`, `lib/login-flow.ts:16` |

---

## 3. Web Authentication Flow

### 3.1 Login (passkey as factor in existing chain)

```
Client → POST /api/auth/login {username, password}
  → rate limit (IP + IP:username)
  → bcrypt verify (dummy hash for unknown users)
  → OTP requirement check (otpRequirement)
    → if OTP required: issue OTP challenge, return otpRequired (no session yet)
  → afterFactors(user, ip, 'PASSWORD')
    → MFA requirement check (mfaRequirement)
      → if MFA required: return mfaRequired (no session yet)
    → WebAuthn requirement check (NEW: webauthnRequirement)
      → if user has WebAuthn credential AND policy requires/prompts:
          → generate WebAuthn challenge, store WebAuthnChallenge
          → return webauthnRequired with challengeId
      → elif no WebAuthn credential and policy optional:
          → skip (continue to face)
    → Face requirement check (faceRequirement)
      → if face required: issue face challenge, return faceRequired
      → else: finishLogin → createSession → return session
```

**New `webauthnRequirement` function** inserted between MFA and face in `afterFactors` (`lib/login-flow.ts:39-49`). Returns `WEBAUTHN_REQUIRED` if user has at least one `WebAuthnCredential` and policy mandates or offers passkey as a factor.

### 3.2 Registration flow

```
User authenticated (session required)
  → re-authenticate (password + session, per REG-02)
  → MFA/face policy check (if required, must be satisfied first)
  → POST /api/auth/webauthn/register/start
    → rate limit (webauthn:reg:ip, webauthn:reg:user)
    → generate challenge (crypto.randomBytes, 32 bytes)
    → store WebAuthnChallenge {userId, type:'registration', origin, rpId, expiresAt}
    → return PublicKeyCredentialCreationOptions (challenge, rpId, user, excludeCredentials)
  → Client: navigator.credentials.create(options)
  → POST /api/auth/webauthn/register/finish {credential, challengeId}
    → rate limit
    → load WebAuthnChallenge by challengeId (not consumed, not expired)
    → verify userId matches session user
    → verify origin, rpId, challenge match
    → verify attestation signature (node:crypto or WebAuthn lib)
    → reject duplicate credentialID
    → store WebAuthnCredential {userId, credentialID, publicKey, counter, transports, aaguid, backedUp, deviceLabel}
    → consume WebAuthnChallenge (atomic consumedAt)
    → audit('WEBAUTHN_REGISTER'), recordSecurityEvent('WEBAUTHN_REGISTERED')
    → notify account owner (approved channel)
```

### 3.3 Authentication flow (passkey as login factor)

```
POST /api/auth/webauthn/authenticate/start {username?}
  → rate limit (webauthn:auth:ip, webauthn:auth:ip:username)
  → if username provided: resolve userId server-side (DB lookup)
  → if usernameless (policy permits): generate challenge without user binding
  → store WebAuthnChallenge {userId?, type:'authentication', origin, rpId, expiresAt}
  → return PublicKeyCredentialRequestOptions (challenge, allowCredentials, userVerification)

POST /api/auth/webauthn/authenticate/finish {assertion, challengeId}
  → rate limit
  → load WebAuthnChallenge by challengeId (not consumed, not expired)
  → verify origin, rpId, challenge match clientDataJSON
  → if userId bound: verify credential belongs to that user
  → if usernameless: resolve userId from credentialID → WebAuthnCredential.userId
  → verify assertion signature (node:crypto or WebAuthn lib)
  → verify signature counter (risk-based, not hard-reject for synced passkeys)
  → consume WebAuthnChallenge (atomic consumedAt)
  → recordLoginFailure on failure (shared lockout)
  → on success: proceed through afterFactors chain (MFA → face → session)
  → createSession / finishLogin → return session
```

---

## 4. Android Authentication Flow

### 4.1 Architecture

Android uses the existing opaque-token mobile session system. Passkey assertion on Android flows through `WebAuthPort.verifyCredentials` with a new `WEBAUTHN_OK` status, then continues through face check and `complete()` → `sessions.create`.

```
Android App → POST /api/mobile/auth/login {username, password, deviceId, ...}
  → runMobileRoute → handleLogin
  → rate limit (IP, account, device)
  → WebAuthPort.verifyCredentials (web password policy via deps.ts)
    → if password valid AND user has WebAuthn credential AND policy requires/prompts:
        → return WEBAUTHN_OK (no tokens yet)
    → if password valid AND no WebAuthn / policy NONE:
        → return OK → OTP check → face → complete() → tokens
  → if WEBAUTHN_OK:
    → POST /api/mobile/auth/webauthn/start {challengeId}
      → generate WebAuthnChallenge, return options
    → Android: CredentialManager.getPublicKeyCredential(options)
    → POST /api/mobile/auth/webauthn/finish {assertion, challengeId}
      → verify assertion → userId resolved
      → faceRequirement check (FACE_LOGIN_MODE still applies)
      → if face required: return faceRequired (challengeId)
      → else: complete() → sessions.create → return tokens
  → Mobile face-complete (face-complete.ts:26-90) issues tokens after face ACCEPT
```

### 4.2 Native module requirements

| Requirement | Detail | Approval |
|-------------|--------|----------|
| `expo-credential-manager` | Android Credential Manager passkey creation/assertion | OWNER_APPROVAL_REQUIRED |
| Expo config plugin | `expo-credential-manager` plugin in `app.json`/`app.config.js` | OWNER_APPROVAL_REQUIRED |
| `AndroidManifest.xml` | Credential Manager service declaration, `android.permission.CREDENTIAL_MANAGER` | OWNER_APPROVAL_REQUIRED |
| `build.gradle` | Dependency configuration for Credential Manager library | OWNER_APPROVAL_REQUIRED |
| App signing certificate fingerprint | SHA-256 of signing cert for Digital Asset Links | OWNER_APPROVAL_REQUIRED |
| Digital Asset Links (`assetlinks.json`) | `https://<rp-id>/.well-known/assetlinks.json` pointing to app package + fingerprint | OWNER_APPROVAL_REQUIRED |
| Development build | EAS build with native changes (not Expo Go) | OWNER_APPROVAL_REQUIRED |

**Expo SDK 54 / React Native 0.81.5 compatibility:** NOT VERIFIED. `expo-credential-manager` compatibility with Expo SDK 54 must be confirmed before design sign-off. If incompatible, Android passkey support is deferred.

### 4.3 RP ID and HTTPS origin

- RP ID = registrable domain of `APP_URL` (e.g., `acms.example.com` in prod, `localhost` in dev)
- Android app must use HTTPS origins matching RP ID
- Credential Manager requires `assetlinks.json` at `https://<rp-id>/.well-known/assetlinks.json`
- WebAuthn `allowCredentials` filtered by transports including `internal` (platform authenticator)

### 4.4 Cancellation and failure handling

- User cancels Credential Manager dialog → return to password/OTP fallback
- Credential not found on device → fall back to password + OTP + face
- Network error during assertion → retry or fall back
- No passkey registered → normal password flow

---

## 5. Database Design Proposal (Prisma)

**Do not edit `schema.prisma` or generate migrations.** This is a design proposal only.

### 5.1 `WebAuthnCredential` model

| Field | Type | Purpose | Sensitivity | Uniqueness | Index | Retention | Essential? |
|-------|------|---------|-------------|------------|-------|-----------|------------|
| `id` | `String @id @default(cuid())` | Primary key | Low | Yes (PK) | PK | Lifetime of credential | Yes |
| `userId` | `String` | Credential owner | Medium (links credential to account) | No (1:many) | `@@index([userId])` | Lifetime of credential | Yes |
| `credentialID` | `String @unique` | Credential identifier | Low | Yes | `@@unique` | Lifetime of credential | Yes |
| `publicKey` | `String` | COSE public key (base64url) | Medium (auth material) | No | None | Lifetime of credential | Yes |
| `counter` | `Int @default(0)` | Signature counter for replay detection | Low | No | None | Lifetime of credential | Yes |
| `transports` | `String?` | JSON: usb, nfc, ble, internal, hybrid | Low | No | None | Lifetime of credential | Optional |
| `aaguid` | `String?` | Authenticator attachment GUID | Low | No | None | Lifetime of credential | Optional |
| `credentialType` | `String @default("public-key")` | Credential type | Low | No | None | Lifetime of credential | Yes |
| `backedUp` | `Boolean @default(false)` | Synced/backup credential flag | Low | No | None | Lifetime of credential | Yes |
| `deviceLabel` | `String?` | User-visible device name | Low | No | None | Lifetime of credential | Optional |
| `createdAt` | `DateTime @default(now())` | Registration timestamp | Low | No | None | Lifetime of credential | Yes |
| `lastUsedAt` | `DateTime?` | Last successful authentication | Medium (usage pattern) | No | `@@index([lastUsedAt])` | Lifetime of credential | Yes |
| `revokedAt` | `DateTime?` | Revocation timestamp | Low | No | None | Lifetime of credential | Yes |
| `revokedReason` | `String?` | Reason for revocation | Low | No | None | Lifetime of credential | Yes |

Relation: `user User @relation(fields: [userId], references: [id], onDelete: Cascade)`

### 5.2 `WebAuthnChallenge` model

| Field | Type | Purpose | Sensitivity | Uniqueness | Index | Retention | Essential? |
|-------|------|---------|-------------|------------|-------|-----------|------------|
| `id` | `String @id @default(cuid())` | Primary key | Low | Yes (PK) | PK | Until consumed/expired | Yes |
| `userId` | `String?` | Bound user (nullable for usernameless auth start) | Medium | No | `@@index([userId])` | Until consumed/expired | Yes |
| `type` | `String` | `registration` or `authentication` | Low | No | None | Until consumed/expired | Yes |
| `challenge` | `String` | Base64url random nonce (32 bytes) | High (one-time secret) | Yes | `@@unique` | Until consumed/expired | Yes |
| `origin` | `String` | Expected origin (APP_URL host) | Low | No | None | Until consumed/expired | Yes |
| `rpId` | `String` | Expected relying party ID | Low | No | None | Until consumed/expired | Yes |
| `userHandle` | `String?` | User handle for authentication | Medium | No | None | Until consumed/expired | Optional |
| `credentialIds` | `String?` | JSON array of allowed credential IDs (auth) | Low | No | None | Until consumed/expired | Optional |
| `expiresAt` | `DateTime` | TTL (1-5 minutes) | Low | No | `@@index([expiresAt])` | Until consumed/expired | Yes |
| `consumedAt` | `DateTime?` | Atomic single-use consumption | Low | No | None | Until consumed/expired | Yes |
| `attempts` | `Int @default(0)` | Failed attempt counter | Low | No | None | Until consumed/expired | Yes |
| `ipAddress` | `String?` | Client IP for audit | Medium | No | None | Until consumed/expired | Optional |
| `createdAt` | `DateTime @default(now())` | Creation timestamp | Low | No | None | Until consumed/expired | Yes |

### 5.3 Migration risks and rollback

- **Additive only:** New models do not modify existing tables → zero impact on existing data/sessions
- **Rollback:** `prisma migrate delete` or down-migration drops new tables only; no data loss in existing tables
- **Backup:** Standard DB backup before migration; new tables are empty at creation
- **Compatibility:** Existing `User`, `MobileSession`, `MobileDevice` models untouched; existing sessions continue to work
- **Provider:** SQLite (dev) and PostgreSQL (prod schema) both support `@@index`, `@@unique`, `DateTime?`, `String?`

### 5.4 What is NOT stored

- No private keys
- No biometric templates, face descriptors, or voice prints
- No raw challenge secrets after consumption
- No authentication tokens or session secrets
- No user passwords or MFA secrets (those remain in existing models)

---

## 6. MFA and Face Verification Policy

### 6.1 Authentication assurance policies

| Scenario | Password | OTP | MFA (TOTP) | Passkey | Face | Policy Basis |
|----------|----------|-----|------------|---------|------|--------------|
| Citizen login (standard) | Required | If `OTP_LOGIN_MODE` required | N/A (citizens) | Optional factor | If `FACE_LOGIN_MODE` required | `otpRequirement`, `faceRequirement` |
| Citizen login (sensitive ops) | Required | If required | N/A | Optional | If required | Same + step-up |
| Staff login | Required | If required | Required if `MFA_STAFF_MODE` | Optional | If required | `mfaRequirement` |
| Consular officer login | Required | If required | Required if `MFA_STAFF_MODE` | Optional | If required | Same as staff |
| Administrator login | Required | If required | Required if `MFA_STAFF_MODE` | Optional | If required (SUPER_ADMIN exempt if no face) | `faceRequirement` BLOCK exception |
| Passkey registration | Required (re-auth) | N/A | N/A | N/A (being registered) | If required | REG-02, REG-01 |
| Passkey deletion | Required (re-auth) | N/A | N/A | N/A | If required | Mirrors MFA disable |
| Account recovery | Recovery OTP | Required | N/A | Not invalidated by recovery | N/A | Password recovery routes |
| Lost-device recovery | Password + session | N/A | N/A | Remove all credentials | N/A | New endpoint |

### 6.2 Passkey does not bypass mandatory factors

- **MFA:** `mfaRequirement` (`lib/mfa.ts:30-34`) still evaluated before WebAuthn branch. Staff with `mfaEnabledAt` must complete TOTP before/after passkey depending on policy ordering.
- **Face:** `faceRequirement` (`lib/login-flow.ts:14-19`) still evaluated after WebAuthn success. `FACE_LOGIN_MODE=required` blocks login without face regardless of passkey.
- **OTP:** `otpRequirement` (`lib/otp-login.ts:12-17`) still evaluated before WebAuthn branch.

### 6.3 Separation of security properties

| Property | Mechanism | Purpose | Interchangeable? |
|----------|-----------|---------|------------------|
| Passkey user verification | WebAuthn `userVerification` (`required`/`preferred`) | Cryptographic user presence + key authorization | NO |
| Device-local biometrics | Expo `expo-local-authentication` `authenticateAsync()` | Local device unlock / SecureStore access | NO |
| ACMS face identity matching | `lib/face/*` template matching (`decideMatchBanded`) | Identity binding to enrolled 3x4 photo | NO |
| ACMS liveness / PAD | `lib/face/challenge-session.ts` FACE→YAW→PITCH + anti-spoofing | Presentation attack detection | NO |

Passkey UV ≠ device biometrics ≠ ACMS face match ≠ ACMS liveness. Each provides a different security guarantee and must be policy-evaluated independently.

---

## 7. Credential Lifecycle and Account Recovery

### 7.1 Lifecycle operations

| Operation | Auth Required | Re-auth | Last-Factor Protection | Audit Event |
|-----------|---------------|---------|----------------------|-------------|
| Register additional passkey | Session + password | Yes (REG-02) | N/A (additive) | `WEBAUTHN_REGISTERED` |
| Remove one passkey (not last) | Session + password | Yes | N/A | `WEBAUTHN_CREDENTIAL_REMOVED` |
| Remove final passkey | Session + password | Yes | BLOCK (unless alternative factor exists) | `WEBAUTHN_CREDENTIAL_REMOVED` |
| Replace lost device | Session + password | Yes | N/A | `WEBAUTHN_CREDENTIAL_REMOVED` + `WEBAUTHN_REGISTERED` |
| Report stolen device | Session + password OR recovery | Yes | N/A | `WEBAUTHN_CREDENTIAL_REVOKED` |
| Revoke credential (admin) | SUPER_ADMIN session | Yes | N/A | `WEBAUTHN_CREDENTIAL_REVOKED` |
| Password reset | Recovery token | N/A | Passkeys NOT auto-invalidated (documented gap) | `PASSWORD_RECOVERY_COMPLETED` |
| MFA reset | SUPER_ADMIN or self + password+code | Yes | N/A | `MFA_DISABLED` |
| Face withdrawal | Session (CITIZEN self, SUPER_ADMIN for staff) | Yes | N/A | `BIOMETRIC_CONSENT_WITHDRAWN` |
| Account recovery | Recovery OTP | N/A | N/A | `PASSWORD_RECOVERY_COMPLETED` |
| Administrative recovery | SUPER_ADMIN | Yes | N/A | Admin audit event |

### 7.2 Last-authentication-factor protection

A user must always retain at least one usable authentication factor. Factors counted:
1. Password (`passwordHash` exists)
2. OTP contact (verified email or phone)
3. MFA (`mfaEnabledAt` set)
4. Face (`FaceProfile` exists)
5. Passkey (≥1 non-revoked `WebAuthnCredential`)

**Rule:** Removal of a passkey is blocked if it would leave the user with zero factors. Staff accounts in `required` passkey mode (future) cannot self-remove their only passkey — SUPER_ADMIN required.

### 7.3 Stolen device / revocation

- User reports stolen device → credential marked `revokedAt`, `revokedReason='STOLEN_DEVICE'`
- All sessions for user invalidated: `sessionVersion` increment (web) + `logoutAll` (mobile)
- User can register new passkey after re-authentication
- Administrator can revoke any credential (SUPER_ADMIN only)

### 7.4 Administrator restrictions

- Administrator may NOT silently create or replace a user's passkey
- Administrator may revoke credentials (with audit)
- Administrator may reset MFA/face (with audit, sessionVersion bump)
- All admin actions audited via `audit()` + `recordSecurityEvent()`

### 7.5 Account recovery interactions

- Password recovery (`app/api/auth/password-recovery/reset/route.ts`) resets password + revokes mobile sessions + bumps `sessionVersion` but does **not** invalidate passkeys (Phase A gap G7). Documented risk: passkey registered before compromise remains valid after password reset.
- **Recommended:** Password recovery should optionally flag passkeys for re-verification or require passkey re-enrollment after recovery. This is a policy decision (OWNER_APPROVAL_REQUIRED).

---

## 8. Security Events and Rate Limiting

### 8.1 Security event catalog

| Event | Severity | Trigger | File |
|-------|----------|---------|------|
| `WEBAUTHN_REGISTRATION_STARTED` | LOW | Challenge issued for registration | `lib/security-events.ts` |
| `WEBAUTHN_REGISTERED` | MEDIUM | Credential stored successfully | `lib/security-events.ts` |
| `WEBAUTHN_AUTHENTICATION_FAILED` | MEDIUM | Assertion verification failed | `lib/security-events.ts` |
| `WEBAUTHN_AUTHENTICATION_SUCCEEDED` | LOW | Assertion verified, session issued | `lib/security-events.ts` |
| `WEBAUTHN_CREDENTIAL_REMOVED` | MEDIUM | User removed a credential | `lib/security-events.ts` |
| `WEBAUTHN_CREDENTIAL_REVOKED` | HIGH | Credential revoked (stolen/admin) | `lib/security-events.ts` |
| `WEBAUTHN_RECOVERY_STARTED` | MEDIUM | Recovery flow initiated | `lib/security-events.ts` |
| `WEBAUTHN_RECOVERY_COMPLETED` | MEDIUM | Recovery flow completed | `lib/security-events.ts` |
| `WEBAUTHN_SUSPICIOUS_ACTIVITY` | HIGH | Anomalous pattern (multiple failed origins, etc.) | `lib/security-events.ts` |

New types must be added to `SECURITY_TYPES` in `lib/security-core.ts:4` (OWNER_APPROVAL_REQUIRED for code change, but no schema change — `SecurityEvent.type` accepts any string).

### 8.2 Rate-limit policy

| Bucket | Key | Max | Window | Purpose |
|--------|-----|-----|--------|---------|
| Registration by IP | `webauthn:reg:{ip}` | 5 | 15 min | Prevent registration flooding |
| Registration by user | `webauthn:reg:user:{userId}` | 3 | 15 min | Per-user registration cap |
| Authentication by IP | `webauthn:auth:{ip}` | 20 | 15 min | Assertion brute-force |
| Authentication by IP+user | `webauthn:auth:{ip}:{userId}` | 10 | 15 min | Targeted assertion brute-force |
| Challenge issuance by IP | `webauthn:challenge:{ip}` | 30 | 15 min | Challenge exhaustion |
| Credential removal by IP+user | `webauthn:remove:{ip}:{userId}` | 5 | 15 min | Mass credential removal |
| Recovery by IP | `webauthn:recovery:{ip}` | 5 | 15 min | Recovery flow abuse |

`RateBucket` model already exists (`prisma/schema.prisma:1007-1012`) — no migration needed.

### 8.3 Logging restrictions

**Never log:**
- Private keys
- Raw challenge secrets (after consumption)
- Authentication tokens / session JWTs
- Sensitive biometric data (face descriptors, voice prints)
- Credential private material

**May log (redacted):**
- Credential ID (prefix/suffix only)
- Challenge ID (not the challenge value)
- User ID (hashed or redacted per `redactLog`)
- IP address (truncated per `security-core.ts:6`)
- Event type and outcome (success/failure only)

---

## 9. Consulate Isolation and Authorization

Passkey authentication establishes **account control only**; it does not grant authorization.

| Authorization Domain | Existing Enforcement | Passkey Impact |
|---------------------|---------------------|----------------|
| RBAC roles | `requireRole` (`lib/auth.ts:92-96`), `getSession` role from DB | Unchanged — role from DB, not token |
| Consulate isolation | `user.consulateId` relation, per-request consulate checks | Unchanged — passkey doesn't alter consulate scope |
| Department scope | `user.departmentId` | Unchanged |
| Resource ownership | `userId` foreign keys on requests, documents, etc. | Unchanged |
| Finance restriction | `Finance` role + consulate checks (Phase 3C verified) | Unchanged |

### 9.1 Explicit tests required

- Citizen cannot authenticate as another citizen (credentialID → userId resolved server-side, never from client)
- Staff cannot cross consulate boundaries (consulateId from DB, not client)
- Finance remains restricted to designated consulate (Phase 3C IDOR fixes)
- Passkey credential IDs cannot enumerate accounts (no endpoint returns credential list by credentialID without session)
- Client-supplied user IDs and consulate IDs cannot override server-side identity (all identity from session/DB)

---

## 10. Security Standards Mapping

| Standard | Relevant Requirement | ACMS Design Position | Compliance Claim |
|----------|---------------------|---------------------|------------------|
| W3C WebAuthn Level 3 | Credential creation/assertion, clientDataJSON, authenticatorData, RP ID, origin binding | Designed to comply | No claim without evidence |
| FIDO2 / CTAP2 | Authenticator interface, platform authenticator (Android Credential Manager) | Android path via Credential Manager | No claim without evidence |
| NIST SP 800-63-4 | AAL2/AAL3 phishing-resistant authentication | Passkey strengthens AAL; existing TOTP partially aligns | No claim without evidence |
| OWASP Authentication | MFA, credential storage, session management | Reuses existing controls + adds passkey factor | No claim without evidence |
| OWASP Session Management | Session timeout, revocation, rotation | `sessionVersion` + mobile opaque token rotation | No claim without evidence |
| OWASP ASVS | Authentication verification requirements (V2) | Designed toward ASVS L2/L3 | No claim without evidence |
| OWASP API Top 10 | Broken authentication, broken access control | CSRF, rate limiting, server-side identity resolution | No claim without evidence |

**No certification or compliance is claimed.** Independent audit required for any compliance statement.

---

## 11. Testing and Acceptance Plan

| Test | Type | Mocked? | Exercises Route Handler? | Exercises DB? | Status |
|------|------|---------|-------------------------|---------------|--------|
| Successful registration | Unit | No | Yes | Yes | NOT_IMPLEMENTED |
| Invalid registration signature | Unit | No | Yes | Yes | NOT_IMPLEMENTED |
| Wrong origin | Unit | No | Yes | No | NOT_IMPLEMENTED |
| Wrong RP ID | Unit | No | Yes | No | NOT_IMPLEMENTED |
| Expired challenge | Unit | No | Yes | Yes | NOT_IMPLEMENTED |
| Replayed challenge | Unit | No | Yes | Yes | NOT_IMPLEMENTED |
| Challenge account mismatch | Unit | No | Yes | Yes | NOT_IMPLEMENTED |
| Duplicate credential | Unit | No | Yes | Yes | NOT_IMPLEMENTED |
| Successful authentication | Unit | No | Yes | Yes | NOT_IMPLEMENTED |
| Invalid assertion signature | Unit | No | Yes | Yes | NOT_IMPLEMENTED |
| Unknown credential | Unit | No | Yes | Yes | NOT_IMPLEMENTED |
| Revoked credential | Unit | No | Yes | Yes | NOT_IMPLEMENTED |
| Multiple credentials | Unit | No | Yes | Yes | NOT_IMPLEMENTED |
| Synchronized Passkey behavior | Unit | No | Yes | Yes | NOT_IMPLEMENTED |
| User verification policy | Unit | No | Yes | Yes | NOT_IMPLEMENTED |
| Rate-limit enforcement | Unit | No | Yes | Yes | NOT_IMPLEMENTED |
| Account recovery | Integration | No | Yes | Yes | NOT_IMPLEMENTED |
| Lost-device revocation | Integration | No | Yes | Yes | NOT_IMPLEMENTED |
| Last-factor protection | Unit | No | Yes | Yes | NOT_IMPLEMENTED |
| Cross-account access | Integration | No | Yes | Yes | NOT_IMPLEMENTED |
| Cross-consulate access | Integration | No | Yes | Yes | NOT_IMPLEMENTED |
| Session revocation | Integration | No | Yes | Yes | NOT_IMPLEMENTED |
| Android cancellation/failure | Device | N/A | N/A | N/A | NOT_IMPLEMENTED |
| Real browser integration | Browser | N/A | Yes | Yes | NOT_IMPLEMENTED |
| Real Android device integration | Device | N/A | Yes | Yes | NOT_IMPLEMENTED |

**Test runner:** `node --test` for `.cjs`, `tsx --test` for `.ts` (NOT Jest — confirmed from project).

**Critical caveat:** Prior verification notes indicate some tests did not exercise actual route handlers. Passkey tests must execute against real route handlers and database behavior, not mocked units.

---

## 12. Failure Handling

| Failure | Detection | Response | Recovery |
|---------|-----------|----------|----------|
| Challenge expired | `expiresAt < now` | Return 409, challenge invalid | Re-issue challenge |
| Challenge already consumed | `consumedAt !== null` | Return 409, reject | Re-issue challenge |
| Origin mismatch | `clientDataJSON.origin !== expected` | Return 403, security event | Re-authenticate |
| RP ID mismatch | `clientDataJSON.rpId !== expected` | Return 403, security event | Re-authenticate |
| Signature verification fails | `crypto.verify` returns false | Return 401, `recordLoginFailure` | Retry or fallback to password |
| Counter regression | Stored counter > assertion counter | Risk flag (not hard reject for synced passkeys) | Step-up auth |
| Credential not found | No `WebAuthnCredential` by ID | Return 401 | Fallback to password |
| Rate limit exceeded | `rateLimitShared` returns false | Return 429 with Retry-After | Wait for window |
| DB error during verification | Prisma error | Return 503, no credential data exposed | Retry or fallback |
| Android user cancellation | CredentialManager returns cancel | Return to password/OTP flow | Normal login |

---

## 13. Deployment and Android Requirements

### Web deployment
- No new infrastructure (existing Next.js API, Prisma, DB)
- New routes under `/api/auth/webauthn/` and `/api/account/webauthn/`
- Covered by existing middleware (CSRF, CSP, security headers)
- Environment: `WEBAUTHN_RP_ID`, `WEBAUTHN_RP_NAME`, `WEBAUTHN_ORIGIN` (OWNER_APPROVAL_REQUIRED)

### Android deployment
- EAS development build required (native module changes not supported in Expo Go)
- `expo-credential-manager` native module (OWNER_APPROVAL_REQUIRED)
- `app.json`/`app.config.js` config plugin
- `AndroidManifest.xml` permissions and service declaration
- `build.gradle` dependency
- `assetlinks.json` hosted at `https://<rp-id>/.well-known/assetlinks.json`
- App signing certificate fingerprint registered with Digital Asset Links
- Compatibility with Expo SDK 54 / RN 0.81.5 NOT VERIFIED — must be confirmed

---

## 14. Unresolved Technical Questions

1. WebAuthn server library: `@simplewebauthn/server` vs `node:crypto` only — approval decision needed
2. WebAuthn client library for browser: `@simplewebauthn/browser` vs minimal bundle — approval decision needed
3. Android `expo-credential-manager` compatibility with Expo SDK 54 / RN 0.81.5 — unverified
4. `WEBAUTHN_RP_ID` production value — must be registrable domain, not localhost/IP
5. Passkey MFA interaction: replace TOTP for staff or sit alongside — policy decision
6. Face policy: does WebAuthn satisfy `FACE_LOGIN_MODE` or is face still required — policy decision
7. Password recovery and passkeys: invalidate passkeys on recovery or leave valid + flag — policy decision
8. Last-factor protection enforcement: block removal or warn — policy decision
9. Challenge TTL: 1-5 minutes — align with face `FACE_TTL_MS=5min` or separate
10. Synchronized passkey counter handling: risk-based vs hard reject — design decision

---

## 15. Decisions Requiring Owner Approval

| # | Decision | Options | Affects |
|---|----------|---------|---------|
| 1 | WebAuthn server library | `@simplewebauthn/server` OR `node:crypto` only | Database, Web, Environment |
| 2 | WebAuthn client library | `@simplewebauthn/browser` OR minimal bundle | Web, Environment |
| 3 | Android Credential Manager | Add `expo-credential-manager` OR defer Android | Android, Infrastructure, Environment |
| 4 | Prisma schema migration | Add `WebAuthnCredential` + `WebAuthnChallenge` | Database |
| 5 | Environment variables | `WEBAUTHN_RP_ID`, `WEBAUTHN_RP_NAME`, `WEBAUTHN_ORIGIN` | Environment |
| 6 | Passkey MFA interaction | Replace TOTP OR sit alongside | Web, Android, Database |
| 7 | Face policy interaction | WebAuthn still requires face OR WebAuthn replaces face | Web, Android |
| 8 | Last-factor protection | Block removal of last factor OR allow with warning | Web, Android, Database |
| 9 | Password recovery & passkeys | Invalidate passkeys on recovery OR leave valid + flag | Web, Android, Database |
| 10 | Challenge TTL | Align with face (5min) OR separate (1-3min) | Web, Android |

**Final status: READY_FOR_OWNER_REVIEW**

No source code, schema, package, environment, or infrastructure was changed. No unapproved dependency was installed. Implementation must not begin until owner approvals above are obtained.
