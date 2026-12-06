# ACMS Phase 4A — Final Consolidation and Readiness Assessment (Passkey Architecture)

**Status:** PHASE A COMPLETE — Consolidated.  
**Scope:** Database/identity model (Part 1), Web authentication (Part 1), Android authentication (Part 1), Middleware/route protection (Part 2), Mobile auth routes (Part 2), Rate limiting & security events (Part 2), Biometric challenge (Part 2), Password change/reset & recovery (Part 3), Login policy & failed auth (Part 3), Biometric access control (Part 3), Account recovery & credential lifecycle (Part 3).  
**Constraints observed:** Read-only consolidation. No implementation, no package installation, no migrations, no builds, no production operations.

---

## Executive Summary

Phase A pre-implementation review of passkey/WebAuthn/FIDO2 authentication for ACMS is complete across three parts. The existing authentication architecture is well-structured with defense-in-depth: CSRF origin validation on all `/api/*` paths, DB-backed rate limiting, hash-chained audit logging, atomic login failure tracking, sessionVersion-based JWT revocation, mobile opaque-token sessions with reuse detection, and separate biometric access controls.

**No passkey/WebAuthn capability currently exists.** There is no `WebAuthnCredential` or `WebAuthnChallenge` model in the Prisma schema, no WebAuthn server or client library installed, no passkey routes, and no Android Credential Manager integration. All passkey functionality would be new.

**Go/no-go for Phase B: CONDITIONAL GO.** Phase B architecture design may proceed, subject to owner approval on five dependency items (listed in Section 12). Implementation cannot begin until those approvals are obtained, because Phase 4 constraints prohibit package installation, native module addition, and schema migration without explicit approval.

---

## 1. Verified Existing Protections

The following controls were verified against source code and are suitable for reuse by passkey flows:

| # | Control | Status | Evidence (file:lines) |
|---|---------|--------|----------------------|
| 1 | Web CSRF origin validation on all `/api/*` paths | IMPLEMENTED_AND_VERIFIED | `middleware.ts:8-10`, `lib/csrf-core.ts:1-13` |
| 2 | Web JWT session issuance (`createSession`, HS256, 8h TTL, `sessionVersion` embedded) | IMPLEMENTED_AND_VERIFIED | `lib/auth.ts:29-45` |
| 3 | Web session validation (`getSession`, re-fetches user, checks `sessionVersion` match) | IMPLEMENTED_AND_VERIFIED | `lib/auth.ts:51-89` |
| 4 | Web session revocation via `sessionVersion` increment | IMPLEMENTED_AND_VERIFIED | `lib/auth.ts:18-21` (logout), `app/api/account/password/route.ts:5` (password change), `app/api/auth/password-recovery/reset/route.ts:27` (recovery reset) |
| 5 | Web login flow: password → OTP → `afterFactors` (MFA → face → `finishLogin` → `createSession`) | IMPLEMENTED_AND_VERIFIED | `app/api/auth/login/route.ts:19-65`, `lib/login-flow.ts:39-49` |
| 6 | MFA (TOTP) for staff only; atomic single-use code verification | IMPLEMENTED_AND_VERIFIED | `lib/mfa.ts:30-34`, `lib/mfa.ts:99-123` |
| 7 | Face verification gate (`faceRequirement`) before session issuance | IMPLEMENTED_AND_VERIFIED | `lib/login-flow.ts:14-19`, `lib/face-review-core.ts:9` |
| 8 | Mobile opaque-token sessions with atomic refresh rotation and reuse detection | IMPLEMENTED_AND_VERIFIED | `lib/mobile/session-core.ts:1-105`, `lib/mobile/prisma-store.ts:12-23` |
| 9 | Mobile login reuses web credential policy via `WebAuthPort` | IMPLEMENTED_AND_VERIFIED | `lib/mobile/deps.ts:37-89`, `lib/mobile/login-core.ts:78-119` |
| 10 | Mobile face complete is mandatory gate before token issuance | IMPLEMENTED_AND_VERIFIED | `lib/mobile/face-complete.ts:26-90` |
| 11 | Mobile session revocation (logout/logout-all) | IMPLEMENTED_AND_VERIFIED | `app/api/mobile/auth/logout/route.ts`, `app/api/mobile/auth/logout-all/route.ts:9-17`, `lib/mobile/session-core.ts:96-104` |
| 12 | DB-backed rate limiting (`RateBucket`, atomic increment, shared across instances) | IMPLEMENTED_AND_VERIFIED | `lib/ratelimit-shared.ts:1-79`, `prisma/schema.prisma:1007-1012` |
| 13 | Atomic login failure tracking with lockout (5 failures → 15 min) | IMPLEMENTED_AND_VERIFIED | `lib/login-policy.ts:1-19`, `lib/login-failure.ts:1-20` |
| 14 | Hash-chained audit logging | IMPLEMENTED_AND_VERIFIED | `lib/auth.ts:111-128` |
| 15 | Security event recording (never throws, redacted) | IMPLEMENTED_AND_VERIFIED | `lib/security-events.ts:1-9`, `lib/security-core.ts:1-37` |
| 16 | Password change requires current password + session; invalidates all sessions | IMPLEMENTED_AND_VERIFIED | `app/api/account/password/route.ts:1-6` |
| 17 | Password recovery: CITIZEN-only, verified contact channel, generic responses (no enumeration), atomic token consumption | IMPLEMENTED_AND_VERIFIED | `app/api/auth/password-recovery/start/route.ts:19-44`, `verify/route.ts:1-30`, `reset/route.ts:1-34` |
| 18 | MFA disable requires password + current MFA code; blocked in `required` mode | IMPLEMENTED_AND_VERIFIED | `app/api/account/mfa/disable/route.ts:1-37` |
| 19 | Biometric (face) withdrawal requires session; CITIZEN self-service; staff removal via SUPER_ADMIN | IMPLEMENTED_AND_VERIFIED | `app/api/account/biometric/route.ts:1-13` |
| 20 | Biometric access control separation (self/SUPER_ADMIN for photo view; SUPER_ADMIN or CONSULAR_ADMIN+case.review for evidence) | IMPLEMENTED_AND_VERIFIED | `lib/biometric-access-core.ts:26-32` |

---

## 2. Confirmed Vulnerabilities and Design Gaps

The following gaps must be addressed before passkey implementation:

| # | Gap | Status | Evidence | Risk |
|---|-----|--------|----------|------|
| G1 | No `WebAuthnCredential` Prisma model (no multi-credential storage) | NOT_IMPLEMENTED | `prisma/schema.prisma` — no WebAuthn fields in User model (lines 10-59) | Cannot store public keys, credential IDs, or counters |
| G2 | No `WebAuthnChallenge` Prisma model (no WebAuthn challenge storage) | NOT_IMPLEMENTED | `prisma/schema.prisma` — no challenge model for WebAuthn | Cannot issue/consume WebAuthn challenges |
| G3 | No WebAuthn server library installed | NOT_IMPLEMENTED | `package.json` (main) — no `@simplewebauthn/server`; `android-app/package.json` — none | Cannot verify registration/authenticator assertions |
| G4 | No WebAuthn client library for web frontend | NOT_IMPLEMENTED | Next.js app — no `@simplewebauthn/browser` | Browser cannot create/assert WebAuthn credentials |
| G5 | No Android Credential Manager library | NOT_IMPLEMENTED | `android-app/package.json:41` — `expo-local-authentication` only (local biometrics, not WebAuthn); no `expo-credential-manager` | Android cannot create/assert passkeys via Credential Manager |
| G6 | No passkey routes (registration, authentication, removal, listing) | NOT_IMPLEMENTED | `app/api/auth/` — no `/webauthn/` routes; `app/api/mobile/auth/` — no `/webauthn/` routes | No API surface for passkey operations |
| G7 | Passkey not invalidated by password recovery/reset | NOT_IMPLEMENTED | `app/api/auth/password-recovery/reset/route.ts:27-28` — resets password, revokes mobile sessions, but does not touch passkey credentials | Attacker passkey persists after password reset |
| G8 | No "lost device" passkey recovery route | NOT_IMPLEMENTED | No route found for removing all passkeys via recovery flow | Lockout if user loses only passkey device |
| G9 | No automatic passkey revocation on stolen device | NOT_IMPLEMENTED | No passkey revocation on password change/recovery/logout | Stolen device passkey remains valid until explicit removal |
| G10 | No last-factor protection for passkey removal | NOT_IMPLEMENTED | No check preventing removal of only remaining authentication factor | User could remove last factor and lock out |
| G11 | No passkey rate-limit buckets | NOT_IMPLEMENTED | `lib/ratelimit-shared.ts` — no `webauthn:*` keys | Brute-force on assertions / challenge exhaustion |
| G12 | No passkey security event types | NOT_IMPLEMENTED | `lib/security-core.ts:4` — `SECURITY_TYPES` lacks `WEBAUTHN_*` | Failed assertions/credential removals uncategorized |
| G13 | Face challenges not reusable for WebAuthn (different protocol) | NOT_IMPLEMENTED | `lib/face/challenge-session.ts:1-164` — liveness-specific; WebAuthn needs random nonce + origin/RP ID binding | Cannot reuse `FaceChallenge` for WebAuthn |

---

## 3. Evidence with Exact File Paths and Line Numbers

### 3.1 Database and Identity Model

| Area | File | Lines | Key Detail |
|------|------|-------|------------|
| User model | `prisma/schema.prisma` | 10-59 | `passwordHash`, `mfaSecret`, `mfaEnabledAt`, `mfaLastStep`, `sessionVersion`; no WebAuthn fields |
| FaceProfile (1:1) | `prisma/schema.prisma` | 822-836 | `userId @unique` — single face profile per user |
| FaceChallenge | `prisma/schema.prisma` | 837-860 | Challenge pattern template; not reusable for WebAuthn |
| OTPVerification | `prisma/schema.prisma` | 511-525 | Challenge pattern with single-use consumption |
| MobileDevice | `prisma/schema.prisma` | 1236-1247 | Device registration for mobile sessions |
| MobileSession | `prisma/schema.prisma` | 1249-1270 | Opaque token session with reuse detection |
| MobileMfaChallenge | `prisma/schema.prisma` | 1272-1284 | Mobile MFA challenge storage |
| RateBucket | `prisma/schema.prisma` | 1007-1012 | DB-backed rate limiting |
| SecurityEvent | `prisma/schema.prisma` | 990-1004 | Security event logging |

### 3.2 Web Authentication

| Area | File | Lines | Key Detail |
|------|------|-------|------------|
| Web login | `app/api/auth/login/route.ts` | 19-65 | Password → OTP → `afterFactors` → `createSession` |
| Web registration | `app/api/auth/register/route.ts` | 14-61 | Mandatory face + email; `active:false` until verified |
| Session issuance | `lib/auth.ts` | 29-45 | `createSession` — HS256 JWT, 8h TTL, `acms_session` cookie |
| Session validation | `lib/auth.ts` | 51-89 | `getSession` — checks `active` + `sessionVersion` |
| Logout | `app/api/auth/logout/route.ts` | 1-28 | Cookie delete + optional `sessionVersion` bump |
| Password change | `app/api/account/password/route.ts` | 1-6 | Current password required; `sessionVersion` increment + mobile revoke |
| MFA flow | `lib/mfa.ts` | 1-139 | TOTP, step tokens, atomic code verification, `resetMfa` |
| MFA enroll | `app/api/auth/mfa/enroll/route.ts` | 1-69 | Staff MFA enrollment with recovery codes |
| MFA verify | `app/api/auth/mfa/verify/route.ts` | 1-53 | Step token + TOTP/recovery code verification |
| Login flow orchestration | `lib/login-flow.ts` | 39-49 | `afterFactors` — MFA → face → session |
| Face requirement | `lib/login-flow.ts` | 14-19 | `FACE_LOGIN_MODE` enforcement |
| OTP login | `lib/otp-login.ts` | 1-53 | OTP challenge + `finishLogin` |
| CSRF | `lib/csrf-core.ts` | 1-13 | Origin validation |
| Rate limiting | `lib/ratelimit-shared.ts` | 1-79 | DB-backed `RateBucket` |
| Security events | `lib/security-events.ts` | 1-9 | `recordSecurityEvent` (never throws) |
| Security types | `lib/security-core.ts` | 1-37 | `SECURITY_TYPES`, `SEVERITY`, `deviceHash` |
| Audit | `lib/auth.ts` | 111-128 | `audit`/`writeAuditTx` — hash-chained `AuditLog` |
| Login policy | `lib/login-policy.ts` | 1-19 | `MAX_FAILED_LOGINS=5`, `LOCK_MS=15min` |
| Login failure | `lib/login-failure.ts` | 1-20 | Atomic DB increment, lockout |
| Biometric access | `lib/biometric-access-core.ts` | 1-44 | Permission separation, temp password |
| Face challenge | `lib/face/challenge-session.ts` | 1-164 | Multi-stage liveness (FACE→YAW→PITCH) |
| Face session store | `lib/face/session-store.ts` | 1-33 | Prisma adapter for `FaceChallenge` |
| Face verify (web) | `app/api/auth/face/verify/route.ts` | 55-229 | Final face verification, `finishLogin` on ACCEPT |

### 3.3 Android Authentication

| Area | File | Lines | Key Detail |
|------|------|-------|------------|
| Android package.json | `android-app/package.json` | 1-58 | Expo SDK 54, RN 0.81.5, `expo-local-authentication`, `expo-secure-store`, `expo-crypto`; no Credential Manager |
| Mobile login route | `app/api/mobile/auth/login/route.ts` | 1-5 | Delegates to `handleLogin` |
| Mobile login core | `lib/mobile/login-core.ts` | 78-176 | `handleLogin`, `handleMfaVerify`, `handleRefresh`, `handleLogout` |
| Mobile deps / WebAuthPort | `lib/mobile/deps.ts` | 37-89 | `WebAuthPort.verifyCredentials` — web password policy delegation |
| Mobile session core | `lib/mobile/session-core.ts` | 1-105 | Opaque tokens, refresh rotation, reuse detection |
| Mobile prisma store | `lib/mobile/prisma-store.ts` | 1-50 | Session/challenge/device store adapters |
| Mobile face complete | `lib/mobile/face-complete.ts` | 26-90 | Face gate before mobile token issuance |
| Mobile route helper | `lib/mobile/route-helper.ts` | 1-42 | Request boundary (4KB max, JSON required) |
| Mobile logout-all | `app/api/mobile/auth/logout-all/route.ts` | 9-17 | Revokes all mobile sessions for user |
| Mobile me | `app/api/mobile/auth/me/route.ts` | 1-21 | Session-bound user profile |

---

## 4. Web and Android Integration Points

### 4.1 Web Integration Points

| Integration Point | File:Lines | How Passkey Integrates |
|-------------------|------------|------------------------|
| Web session issuance | `lib/auth.ts:29-45` | WebAuthn auth success → `createSession(user, channel:'web')` — same JWT, cookie, sessionVersion |
| Web flow insertion | `lib/login-flow.ts:39-49` | `afterFactors` — WebAuthn as factor between MFA and face (or MFA alternative for citizens), gated by `WebAuthnCredential` existence |
| Web login route | `app/api/auth/login/route.ts:58` | `afterFactors` call — branch point for WebAuthn |
| CSRF coverage | `middleware.ts:8-10` | All `/api/*` including `/api/auth/webauthn/*` covered automatically |
| Rate limiting | `lib/ratelimit-shared.ts:20-78` | New `webauthn:*` buckets in new routes |
| Audit logging | `lib/auth.ts:111-115` | `audit(userId, 'WEBAUTHN_REGISTER' / 'WEBAUTHN_AUTHENTICATE' / 'WEBAUTHN_REMOVE', ...)` |
| Security events | `lib/security-events.ts:4-8` | New `WEBAUTHN_*` types in `SECURITY_TYPES` |
| Password change revocation | `app/api/account/password/route.ts:5` | Pattern to mirror: `sessionVersion` increment + mobile session revoke |

### 4.2 Android Integration Points

| Integration Point | File:Lines | How Passkey Integrates |
|-------------------|------------|------------------------|
| Mobile session issuance | `lib/mobile/session-core.ts:48-57` | WebAuthn auth success → `sessions.create({userId, deviceId, ...})` — same opaque tokens |
| Mobile flow insertion | `lib/mobile/login-core.ts:78-119` | `WebAuthPort.verifyCredentials` — add `WEBAUTHN_OK` status → face → `complete()` |
| Mobile deps | `lib/mobile/deps.ts:37-89` | `WebAuthPort` implementation — passkey assertion verification |
| Mobile face complete | `lib/mobile/face-complete.ts:26-90` | Face gate remains mandatory after passkey assertion |
| Mobile logout-all | `app/api/mobile/auth/logout-all/route.ts:9-17` | Revokes passkey-issued mobile sessions |
| Android native | `android-app/package.json:41` | `expo-credential-manager` required (not installed) |

**Critical constraint:** Passkey must NOT bypass face verification. Both web (`afterFactors` line 46-48) and mobile (`login-core.ts:104-116`, `144-155`) enforce `faceRequirement` before token issuance. Passkey auth → face check → session.

---

## 5. Recovery and Account Takeover Threat Analysis

### 5.1 Identified Threats

| Threat | Current Mitigation | Passkey Gap | Severity |
|--------|-------------------|-------------|----------|
| Attacker registers passkey on compromised account | None (no passkey exists) | Passkey persists after password reset (`app/api/auth/password-recovery/reset/route.ts:27-28` does not touch passkeys) | HIGH |
| Stolen device with passkey | No auto-revocation | No passkey revocation on password change/recovery/logout | HIGH |
| User loses only passkey device | Password recovery available | No "remove all passkeys" recovery route; password recovery doesn't remove passkeys | HIGH |
| Factor-switching bypass | All factors enforced in `afterFactors`/`complete()` chain | Passkey must join chain, not be parallel path | HIGH |
| Last-factor removal lockout | MFA `required` mode blocks self-disable | No last-factor protection for passkey removal | MEDIUM |
| Staff passkey self-removal | MFA `required` blocks self-disable | No equivalent for passkey `required` mode | MEDIUM |

### 5.2 Required Protections (not yet implemented)

1. **Passkey invalidation on password recovery:** Password recovery reset should invalidate or flag passkey credentials (or at minimum require re-authentication before passkey use after recovery).
2. **Lost-device recovery:** Endpoint to remove all passkeys requiring password + session (or recovery flow with additional verification).
3. **Last-factor protection:** Prevent removal of the only remaining authentication factor (password, face, OTP, or passkey).
4. **Re-authentication for credential removal:** Passkey add/remove requires recent authentication (password + session), mirroring `app/api/account/mfa/disable/route.ts:28-29` and `app/api/account/password/route.ts:4`.
5. **Shared lockout:** Passkey assertion failures increment `failedLogins` via `recordLoginFailure` (`lib/login-failure.ts:11-20`) to prevent factor-switching bypass.

### 5.3 Account Takeover Path (if passkeys added without mitigations)

1. Attacker compromises user's password (phishing, breach).
2. Attacker registers a passkey on the account (if passkey registration is not gated behind strong re-authentication).
3. User resets password via recovery flow — passkey remains valid (gap G7).
4. Attacker authenticates via passkey on their device, bypassing password reset protection.

---

## 6. Test Coverage Matrix

| Requirement | Unit Tests | API Integration Tests | Real Browser Tests | Real Android Device Tests | Negative Security Tests | Notes |
|-------------|------------|----------------------|-------------------|-------------------------|------------------------|-------|
| Web login + session | UNKNOWN | UNKNOWN | UNKNOWN | N/A | UNKNOWN | Test approach: `node --test` for `.cjs`, `tsx --test` for `.ts` (NOT Jest) |
| MFA (TOTP) | UNKNOWN | UNKNOWN | UNKNOWN | N/A | UNKNOWN | |
| Face verification | UNKNOWN | UNKNOWN | UNKNOWN | N/A | UNKNOWN | |
| Mobile login | UNKNOWN | UNKNOWN | N/A | UNKNOWN | UNKNOWN | Android tests: `node --test tests/*.test.cjs` |
| Mobile session refresh/revoke | UNKNOWN | UNKNOWN | N/A | UNKNOWN | UNKNOWN | |
| Password change | UNKNOWN | UNKNOWN | UNKNOWN | N/A | UNKNOWN | |
| Password recovery | UNKNOWN | UNKNOWN | UNKNOWN | N/A | UNKNOWN | |
| CSRF protection | UNKNOWN | UNKNOWN | UNKNOWN | N/A | UNKNOWN | |
| Rate limiting | UNKNOWN | UNKNOWN | UNKNOWN | N/A | UNKNOWN | |
| Audit logging | UNKNOWN | UNKNOWN | UNKNOWN | N/A | UNKNOWN | |
| Login lockout | UNKNOWN | UNKNOWN | UNKNOWN | N/A | UNKNOWN | |
| **WebAuthn registration** | NOT_IMPLEMENTED | NOT_IMPLEMENTED | NOT_IMPLEMENTED | N/A | NOT_IMPLEMENTED | No passkey code exists |
| **WebAuthn authentication** | NOT_IMPLEMENTED | NOT_IMPLEMENTED | NOT_IMPLEMENTED | N/A | NOT_IMPLEMENTED | |
| **Android Credential Manager** | N/A | N/A | N/A | NOT_IMPLEMENTED | NOT_IMPLEMENTED | No native module |
| **Passkey removal/recovery** | NOT_IMPLEMENTED | NOT_IMPLEMENTED | NOT_IMPLEMENTED | NOT_IMPLEMENTED | NOT_IMPLEMENTED | |

**Critical observation:** Prior verification notes (from `docs/PHASE-3E-INDEPENDENT-VERIFICATION.md`, referenced in Phase A context) indicate that IDOR tests did not exercise actual route handlers. This pattern may apply to auth tests as well — test coverage claims must be validated against actual route handler execution, not mocked units.

**Test runner:** `node --test` for `.cjs`, `tsx --test` for `.ts`. No Jest configured.

---

## 7. Dependencies and Approval Requirements

### 7.1 Required Changes by Category

| Category | Change | Approval Required? | Phase 4 Constraint |
|----------|--------|-------------------|-------------------|
| Source code | New WebAuthn routes (`/api/auth/webauthn/register`, `/api/auth/webauthn/authenticate`, `/api/account/webauthn/*`) | No (implementation decision) | N/A |
| Source code | `afterFactors` WebAuthn branching (`lib/login-flow.ts`) | No | N/A |
| Source code | `WebAuthPort` `WEBAUTHN_OK` status (`lib/mobile/deps.ts`, `login-core.ts`) | No | N/A |
| Source code | Passkey rate-limit buckets (`lib/ratelimit-shared.ts` calls) | No | N/A |
| Source code | Passkey security event types (`lib/security-core.ts`) | No | N/A |
| Source code | Passkey audit calls (`lib/auth.ts` `audit()`) | No | N/A |
| New package | `@simplewebauthn/server` (WebAuthn server verification) | **YES** | Phase 4: "Do not install packages" without approval |
| New package | `@simplewebauthn/browser` (WebAuthn client) | **YES** | Phase 4: "Do not install packages" without approval |
| Alternative | `node:crypto` for WebAuthn verification (`crypto.verify`) | No (standard library) | Permitted by Phase 4 |
| Prisma schema | `WebAuthnCredential` model (1:many from User) | **YES** | Phase 4: migrations require approval |
| Prisma schema | `WebAuthnChallenge` model | **YES** | Phase 4: migrations require approval |
| Android native | `expo-credential-manager` | **YES** | Phase 4: "Do not introduce unreviewed native dependencies" |
| Android native | `AndroidManifest.xml`, `build.gradle` changes | **YES** | Phase 4: native configuration requires approval |
| Environment | `WEBAUTHN_RP_ID`, `WEBAUTHN_RP_NAME`, `WEBAUTHN_ORIGIN` | **YES** | Phase 4: secret/env changes require approval |
| Environment | `APP_URL` already set (`http://localhost:3000`) | No | Already configured |

### 7.2 Five Decisions Requiring Owner Approval

1. **WebAuthn server library:** Install `@simplewebauthn/server` OR implement verification using only `node:crypto` (permitted standard library).
2. **WebAuthn client library:** Install `@simplewebauthn/browser` for the Next.js frontend OR bundle a minimal client implementation.
3. **Android Credential Manager:** Add `expo-credential-manager` native module + `AndroidManifest.xml`/`build.gradle` configuration, OR defer Android passkey support.
4. **Prisma schema migration:** Add `WebAuthnCredential` and `WebAuthnChallenge` models (required for any passkey implementation).
5. **Environment variables:** Add `WEBAUTHN_RP_ID`, `WEBAUTHN_RP_NAME`, `WEBAUTHN_ORIGIN` (production RP ID must be a registrable domain, not localhost/IP).

---

## 8. Recommended Implementation Phases

### Phase B — Architecture Design (no implementation, design only)

- Define `WebAuthnCredential` and `WebAuthnChallenge` Prisma schema
- Define WebAuthn registration/auth flows integrated with `afterFactors` (web) and `WebAuthPort` (mobile)
- Define challenge TTL, one-time consumption, origin/RP ID validation
- Define passkey removal/recovery/last-factor protection logic
- Produce `docs/PHASE-4B-ARCHITECTURE-DESIGN.md`

### Phase C — Web Implementation (after approvals)

- Install `@simplewebauthn/server` (or `node:crypto` implementation)
- Create `/api/auth/webauthn/register` and `/api/auth/webauthn/authenticate` routes
- Integrate into `afterFactors` chain (after MFA, before face)
- Add rate-limit buckets, security events, audit logging
- WebAuthn client integration in frontend

### Phase D — Android Implementation (after approvals)

- Add `expo-credential-manager` native module
- Implement Android passkey registration/auth via Credential Manager
- `WEBAUTHN_OK` status in `WebAuthPort`
- Mobile routes for passkey operations

### Phase E — Database Migration

- Apply `WebAuthnCredential` and `WebAuthnChallenge` schema
- Backfill/migration scripts

### Phase F — Testing and Security Review

- Unit tests for WebAuthn verification logic
- API integration tests for new routes
- Negative security tests (replay, origin mismatch, challenge reuse)
- Real browser and Android device testing (post-implementation)

---

## 9. Standards Mapping (for information only — no compliance claim)

| Standard | Relevance | Current ACMS Position |
|----------|-----------|----------------------|
| W3C WebAuthn (Level 3) | Core passkey specification | Not implemented |
| FIDO2 | Client-to-authenticator protocol | Not implemented |
| NIST SP 800-63-4 | Authentication assurance levels | Existing MFA (TOTP) partially aligns; passkeys would strengthen AAL |
| OWASP Authentication & Session Management | Session handling, CSRF, rate limiting | Existing controls align; passkey extends them |

**No compliance or certification is claimed.** This assessment identifies gaps relative to standards but does not assert conformance.

---

## 10. Explicit Go/No-Go Decision for Phase B

**Decision: CONDITIONAL GO.**

Phase B (architecture design) may proceed immediately — it produces design documents only, no code changes, no package installs, no migrations.

**Phase B may NOT proceed to implementation** until all five owner approvals (Section 7.2) are obtained. Without those approvals, passkey implementation is blocked by Phase 4 constraints.

**Go/no-go gates for Phase C (implementation):**
- [ ] Approval for `@simplewebauthn/server` OR `node:crypto` verification approach
- [ ] Approval for `@simplewebauthn/browser` OR minimal client bundle
- [ ] Approval for `expo-credential-manager` (Android) OR decision to defer Android
- [ ] Approval for Prisma schema migration (`WebAuthnCredential` + `WebAuthnChallenge`)
- [ ] Approval for environment variables (`WEBAUTHN_RP_ID`, etc.)

---

## 11. Decisions Requiring Owner Approval (Final List)

The following decisions require explicit owner approval before any implementation work begins. The project owner must decide security policy; this document does not decide on behalf of the owner.

| # | Decision | Options | Default if not approved |
|---|----------|---------|------------------------|
| 1 | WebAuthn server library | Install `@simplewebauthn/server` OR use `node:crypto` only | `node:crypto` only (no install) |
| 2 | WebAuthn client library | Install `@simplewebauthn/browser` OR bundle minimal client | No client library (web passkey deferred) |
| 3 | Android Credential Manager | Add `expo-credential-manager` + native config OR defer Android | Android passkey deferred |
| 4 | Prisma schema migration | Add `WebAuthnCredential` + `WebAuthnChallenge` models | No passkey storage (implementation blocked) |
| 5 | Environment variables | Add `WEBAUTHN_RP_ID`, `WEBAUTHN_RP_NAME`, `WEBAUTHN_ORIGIN` | No passkey RP configuration |
| 6 | Passkey MFA interaction | Replace TOTP for staff OR sit alongside TOTP | Sit alongside (no `mfaEnabledAt` conflation) |
| 7 | Face policy interaction | WebAuthn still requires face under `FACE_LOGIN_MODE=required` OR WebAuthn replaces face | Face still required (conservative) |
| 8 | Last-factor protection | Block removal of only remaining factor OR allow with warning | Block removal (conservative) |
| 9 | Password recovery & passkeys | Invalidate passkeys on recovery OR leave valid + flag for review | Leave valid + flag (documented risk) |

---

## 12. Phase A Completion Statement

Phase A (pre-implementation review) is complete. All three parts have been consolidated:

- **Part 1:** Database/identity model, Web authentication, Android authentication — no WebAuthn models, libraries, or routes exist.
- **Part 2:** Middleware/route protection, mobile auth routes, rate limiting/security events, biometric challenge — existing protections verified; face challenges not reusable for WebAuthn.
- **Part 3:** Password change/reset, login policy, biometric access control, account recovery — credential lifecycle controls verified; passkey-specific gaps identified.

**Phase A does not authorize implementation.** Phase B architecture design may proceed conditionally, subject to the five owner approvals listed above.
