# ACMS Phase 4B — Implementation Plan

**Status:** IMPLEMENTATION PLAN (pre-implementation).  
**Scope:** Phased rollout of passkey/WebAuthn authentication for ACMS Web + Android.  
**Constraints:** Design only. No source code, schema, package, environment, or infrastructure changes. No implementation begins until owner approvals obtained.

---

## 1. Implementation Phases (Small, Sequential)

Each phase is gated on owner approvals from `PHASE-4B-SECURITY-DECISIONS.md`. Phases must be executed in order; no phase begins until the previous phase is complete and verified.

| Phase | Goal | Approval Gate | Estimated Scope |
|-------|------|---------------|-----------------|
| **P-0** | Architecture sign-off | All D-01 through D-10 decisions | Design docs only |
| **P-1** | Database schema | D-04 | Prisma schema edit + migration |
| **P-2** | WebAuthn core library | D-01 | `node:crypto` or `@simplewebauthn/server` integration |
| **P-3** | Web registration routes | D-01, D-02, D-04, D-05 | `/api/auth/webauthn/register/*` |
| **P-4** | Web authentication routes | D-01, D-04, D-05 | `/api/auth/webauthn/authenticate/*` |
| **P-5** | Web flow integration | D-06, D-07 | `afterFactors` branching, session issuance |
| **P-6** | Android core | D-03 | `expo-credential-manager` native module |
| **P-7** | Android routes + integration | D-03, D-06, D-07 | `/api/mobile/auth/webauthn/*`, `WebAuthPort` |
| **P-8** | Security events + rate limiting | D-01 (no new schema) | `WEBAUTHN_*` event types, rate-limit buckets |
| **P-9** | Credential lifecycle | D-08, D-09 | Remove/replace/recovery routes |
| **P-10** | Testing + security review | None (validation) | Unit, API, browser, device tests |

---

## 2. Phase Detail

### P-0 — Architecture Sign-Off (Current Phase)

**Goal:** Owner approves all security decisions (D-01 through D-10).

**Expected files/modules:** None (design documents only).

**Dependency order:** Must complete before P-1.

**Tests and acceptance criteria:**
- All 10 decisions documented with chosen option
- Owner sign-off recorded

**Backup and rollback:** N/A (design only)

**Approval gate:** Owner approval on all D-01 through D-10.

**Environment separation:** Design docs apply equally to dev/staging/prod; environment-specific values (RP ID) configured per environment.

---

### P-1 — Database Schema

**Goal:** Add `WebAuthnCredential` and `WebAuthnChallenge` Prisma models.

**Expected files/modules:**
- `prisma/schema.prisma` — new models (edit only, no migration run)
- Migration SQL (generated but not applied)

**Dependency order:** After P-0 approval (D-04). Before P-2.

**Tests and acceptance criteria:**
- Schema validates with `prisma validate`
- Migration generates without errors
- Existing tables unchanged (additive only)
- Rollback SQL generated and tested

**Backup and rollback:**
- Full DB backup before migration
- Down-migration drops only new tables
- Existing data/sessions unaffected

**Approval gate:** D-04 (schema migration approval).

**Environment separation:** Migration applied to dev first, then staging, then production.

---

### P-2 — WebAuthn Core Library

**Goal:** Implement WebAuthn challenge generation and verification using approved library (`node:crypto` or `@simplewebauthn/server`).

**Expected files/modules:**
- `lib/webauthn/core.ts` (new) — challenge generation, attestation/assertion verification, origin/RP ID validation, counter handling
- `lib/webauthn/types.ts` (new) — TypeScript types for WebAuthn credential and challenge

**Dependency order:** After P-1 (schema exists for types). Before P-3/P-4.

**Tests and acceptance criteria:**
- Challenge generation produces 32+ byte cryptographically random nonce
- Attestation verification rejects invalid signatures
- Assertion verification rejects wrong origin/RP ID
- Counter regression detected (risk-flagged, not hard-rejected for synced passkeys)
- Unit tests exercise actual verification logic (not mocked)

**Backup and rollback:** N/A (new code, no existing behavior changed)

**Approval gate:** D-01 (server library choice).

**Environment separation:** Library code identical across environments; RP ID from env var.

---

### P-3 — Web Registration Routes

**Goal:** Implement passkey registration endpoints for web.

**Expected files/modules:**
- `app/api/auth/webauthn/register/start/route.ts` (new) — challenge issuance
- `app/api/auth/webauthn/register/finish/route.ts` (new) — attestation verification, credential storage

**Dependency order:** After P-2. Before P-5.

**Tests and acceptance criteria:**
- Requires authenticated session (401 without)
- Requires password re-authentication
- Rate-limited (`webauthn:reg:{ip}`, `webauthn:reg:user:{userId}`)
- Challenge bound to user, operation, origin, RP ID, expiration
- One-time challenge consumption (atomic)
- Duplicate credentialID rejected
- Public key stored, private key never stored
- Audit event `WEBAUTHN_REGISTERED`, security event recorded
- Account owner notified via approved channel

**Backup and rollback:** N/A (new routes, no existing behavior changed)

**Approval gate:** D-01, D-02, D-04, D-05.

**Environment separation:** Routes identical; RP ID/origin from env.

---

### P-4 — Web Authentication Routes

**Goal:** Implement passkey authentication endpoints for web.

**Expected files/modules:**
- `app/api/auth/webauthn/authenticate/start/route.ts` (new) — challenge issuance
- `app/api/auth/webauthn/authenticate/finish/route.ts` (new) — assertion verification, session issuance

**Dependency order:** After P-2. Before P-5.

**Tests and acceptance criteria:**
- Rate-limited (`webauthn:auth:{ip}`, `webauthn:auth:{ip}:{userId}`)
- Challenge bound to user, origin, RP ID, expiration
- Signature verification with counter handling
- One-time challenge consumption
- Failed assertion → `recordLoginFailure` (shared lockout)
- Success → `afterFactors` chain continues (MFA → face → session)
- Usernameless option if policy permits (D-06/D-07)

**Backup and rollback:** N/A (new routes)

**Approval gate:** D-01, D-04, D-05.

**Environment separation:** Routes identical; RP ID/origin from env.

---

### P-5 — Web Flow Integration

**Goal:** Integrate WebAuthn into existing web login flow via `afterFactors`.

**Expected files/modules:**
- `lib/login-flow.ts` — `webauthnRequirement` function, branching in `afterFactors`
- `lib/login-flow.ts` — WebAuthn inserted between MFA and face

**Dependency order:** After P-4. Before P-8.

**Tests and acceptance criteria:**
- WebAuthn does not bypass MFA (`mfaRequirement` still evaluated)
- WebAuthn does not bypass face (`faceRequirement` still evaluated after WebAuthn success)
- WebAuthn does not bypass OTP (`otpRequirement` still evaluated)
- User without passkey credential proceeds normally (no passkey → skip)
- Session issued via existing `createSession` / `finishLogin` only
- `sessionVersion` revocation applies to WebAuthn sessions

**Backup and rollback:** N/A (branching logic, existing paths unchanged when passkey absent)

**Approval gate:** D-06, D-07.

**Environment separation:** Feature flag or env-controlled passkey requirement.

---

### P-6 — Android Core (Native Module)

**Goal:** Add Android Credential Manager native module.

**Expected files/modules:**
- `android-app/package.json` — `expo-credential-manager` dependency
- `app.json`/`app.config.js` — config plugin
- `AndroidManifest.xml` — permissions and service declaration
- `build.gradle` — dependency configuration
- EAS build profile for development

**Dependency order:** After P-0 approval (D-03). Before P-7.

**Tests and acceptance criteria:**
- `expo-credential-manager` compatible with Expo SDK 54 / RN 0.81.5 (verified)
- Development build succeeds (EAS)
- Credential Manager API accessible from app
- Digital Asset Links `assetlinks.json` hosted and valid
- App signing certificate fingerprint registered

**Backup and rollback:** N/A (new native dependency, can be removed)

**Approval gate:** D-03 (Android Credential Manager approval). Compatibility with Expo SDK 54/RN 0.81.5 must be verified first.

**Environment separation:** Development build for testing; production build for release.

---

### P-7 — Android Routes + Integration

**Goal:** Implement mobile passkey endpoints and integrate with `WebAuthPort`.

**Expected files/modules:**
- `app/api/mobile/auth/webauthn/start/route.ts` (new) — mobile challenge issuance
- `app/api/mobile/auth/webauthn/finish/route.ts` (new) — mobile assertion verification
- `lib/mobile/deps.ts` — `WEBAUTHN_OK` status in `WebAuthPort.verifyCredentials`
- `lib/mobile/login-core.ts` — branching after `WEBAUTHN_OK` → face → `complete()`

**Dependency order:** After P-6. After P-4 (server-side verification shared).

**Tests and acceptance criteria:**
- `WEBAUTHN_OK` status returned when user has passkey credential
- Face check still enforced after WebAuthn success (`FACE_LOGIN_MODE`)
- OTP check still enforced before WebAuthn branch
- Tokens issued via existing `sessions.create` only
- Mobile logout-all revokes passkey-issued sessions
- Android cancellation/failure falls back to password/OTP

**Backup and rollback:** N/A (new routes, existing paths unchanged)

**Approval gate:** D-03, D-06, D-07.

**Environment separation:** Routes identical; RP ID/origin from env.

---

### P-8 — Security Events and Rate Limiting

**Goal:** Add WebAuthn-specific security events and rate-limit buckets.

**Expected files/modules:**
- `lib/security-core.ts` — `WEBAUTHN_*` types added to `SECURITY_TYPES`
- New routes call `rateLimitShared` with `webauthn:*` keys
- New routes call `recordSecurityEvent` and `audit`

**Dependency order:** After P-3/P-4/P-7. Before P-9.

**Tests and acceptance criteria:**
- All 9 security event types defined (`WEBAUTHN_REGISTRATION_STARTED`, `WEBAUTHN_REGISTERED`, `WEBAUTHN_AUTHENTICATION_FAILED`, `WEBAUTHN_AUTHENTICATION_SUCCEEDED`, `WEBAUTHN_CREDENTIAL_REMOVED`, `WEBAUTHN_CREDENTIAL_REVOKED`, `WEBAUTHN_RECOVERY_STARTED`, `WEBAUTHN_RECOVERY_COMPLETED`, `WEBAUTHN_SUSPICIOUS_ACTIVITY`)
- Rate limits enforced on registration, authentication, challenge issuance, removal, recovery
- No private keys, raw challenges, tokens, or biometric data logged

**Backup and rollback:** N/A (event types additive, no existing behavior changed)

**Approval gate:** None (code change only, no schema/package/env change).

**Environment separation:** Identical across environments.

---

### P-9 — Credential Lifecycle

**Goal:** Implement passkey removal, replacement, recovery, and last-factor protection.

**Expected files/modules:**
- `app/api/account/webauthn/list/route.ts` (new) — list user's credentials (metadata only)
- `app/api/account/webauthn/remove/route.ts` (new) — remove credential with re-auth
- Recovery integration (password recovery flags or invalidates passkeys per D-09)
- Lost-device recovery endpoint

**Dependency order:** After P-5 (web flow). After P-8 (security events).

**Tests and acceptance criteria:**
- Removal requires session + password re-authentication
- Last-factor protection: removal blocked if only factor remaining
- Admin removal requires SUPER_ADMIN
- Credential removal bumps `sessionVersion` (web) + revokes mobile sessions
- All lifecycle operations audited
- Recovery flow handles passkeys per D-09 decision

**Backup and rollback:** N/A (new routes)

**Approval gate:** D-08, D-09.

**Environment separation:** Identical across environments.

---

### P-10 — Testing and Security Review

**Goal:** Validate implementation against acceptance criteria.

**Expected files/modules:** Test files (new, co-located with routes/lib).

**Dependency order:** After all implementation phases.

**Tests and acceptance criteria:**
- All tests from Section 4 executed
- Real browser integration tests (WebAuthn in browser)
- Real Android device tests (Credential Manager on physical device)
- Negative security tests (wrong origin, wrong RP ID, replay, expired challenge)
- No mocked tests substituting for actual route handler execution

**Backup and rollback:** N/A (validation only)

**Approval gate:** None.

**Environment separation:** Dev/staging tested first; production after sign-off.

---

## 3. Test Acceptance Criteria Matrix

| Test | Phase | Type | Route Handler? | DB? | Pass/Fail Criteria |
|------|-------|------|----------------|-----|-------------------|
| Successful registration | P-3 | API integration | Yes | Yes | Credential stored, challenge consumed, audit event |
| Invalid registration signature | P-3 | API integration | Yes | Yes | Rejected, no credential stored |
| Wrong origin | P-3 | Unit/API | Yes | No | Rejected, security event |
| Wrong RP ID | P-3 | Unit/API | Yes | No | Rejected, security event |
| Expired challenge | P-3 | API integration | Yes | Yes | Rejected |
| Replayed challenge | P-3 | API integration | Yes | Yes | Rejected (second use fails) |
| Challenge account mismatch | P-3 | API integration | Yes | Yes | Rejected |
| Duplicate credential | P-3 | API integration | Yes | Yes | Rejected |
| Successful authentication | P-4 | API integration | Yes | Yes | Session issued |
| Invalid assertion signature | P-4 | API integration | Yes | Yes | Rejected, `recordLoginFailure` |
| Unknown credential | P-4 | API integration | Yes | Yes | Rejected |
| Revoked credential | P-4 | API integration | Yes | Yes | Rejected |
| Multiple credentials | P-4 | API integration | Yes | Yes | Any valid credential authenticates |
| Synchronized Passkey | P-4 | API integration | Yes | Yes | Counter regression risk-flagged, not hard-rejected |
| User verification policy | P-5 | API integration | Yes | Yes | Policy enforced (UV required/preferred) |
| Rate-limit enforcement | P-8 | API integration | Yes | Yes | 429 after threshold |
| Account recovery | P-9 | Integration | Yes | Yes | Passkey handling per D-09 |
| Lost-device revocation | P-9 | Integration | Yes | Yes | Credential revoked, sessions invalidated |
| Last-factor protection | P-9 | API integration | Yes | Yes | Removal of last factor blocked |
| Cross-account access | P-9 | Integration | Yes | Yes | Cannot authenticate as another user |
| Cross-consulate access | P-9 | Integration | Yes | Yes | Consulate scope unchanged |
| Session revocation | P-5/P-9 | Integration | Yes | Yes | `sessionVersion` + mobile revoke |
| Android cancellation/failure | P-7 | Device | N/A | N/A | Falls back to password/OTP |
| Real browser integration | P-10 | Browser | Yes | Yes | WebAuthn ceremony completes in browser |
| Real Android device | P-10 | Device | Yes | Yes | Credential Manager works on physical device |

**Test runner:** `node --test` for `.cjs`, `tsx --test` for `.ts` (NOT Jest — confirmed from project).

**Critical caveat:** Tests must exercise actual route handlers and database behavior. Mocked tests that substitute for route handlers do not satisfy acceptance criteria (Phase A Part 3 caveat from `docs/PHASE-3E-INDEPENDENT-VERIFICATION.md`).

---

## 4. Backup and Rollback Points

| Phase | Backup Required | Rollback Procedure |
|-------|-----------------|-------------------|
| P-0 | None (design) | N/A |
| P-1 | Full DB backup before migration | Down-migration drops new tables only |
| P-2 | None (new code) | Revert new lib module |
| P-3 | None (new routes) | Revert new routes |
| P-4 | None (new routes) | Revert new routes |
| P-5 | None (branching logic) | Revert `afterFactors` changes |
| P-6 | None (new native dep) | Remove `expo-credential-manager`, revert EAS config |
| P-7 | None (new routes) | Revert new routes and `WebAuthPort` changes |
| P-8 | None (event types additive) | Revert `SECURITY_TYPES` additions |
| P-9 | None (new routes) | Revert new routes |
| P-10 | None (validation) | N/A |

**Rollback order:** Reverse phase order (P-10 → P-0). Each phase is independently reversible.

---

## 5. Environment Separation

| Environment | RP ID | Approval Needed | Notes |
|-------------|-------|-----------------|-------|
| Development | `localhost` | No (already `APP_URL`) | Local testing only |
| Staging | Staging domain | D-05 | Mirrors production |
| Production | Registrable domain | D-05 | Must not be IP address |

- Code identical across environments; RP ID/origin from env vars
- Database migration applied to dev → staging → production
- Android development build for testing; production build for release
- WebAuthn library versions identical across environments

---

## 6. Explicit Go/No-Go Gates

| Gate | Criteria | Decision Maker |
|------|----------|----------------|
| G-1 (P-1 start) | D-04 approved (schema migration) | Owner |
| G-2 (P-2 start) | D-01 approved (server library) | Owner |
| G-3 (P-3 start) | D-01, D-02, D-04, D-05 approved | Owner |
| G-4 (P-6 start) | D-03 approved + Expo SDK 54 compatibility verified | Owner |
| G-5 (P-10 start) | All implementation phases complete, tests pass | Engineering lead |
| Production deploy | P-10 passed, staging validated | Owner |

**No phase may start without its gate approval.**

---

## 7. Unresolved Technical Questions

1. WebAuthn server library: `@simplewebauthn/server` vs `node:crypto` — D-01 pending owner approval
2. WebAuthn client library: `@simplewebauthn/browser` vs minimal bundle — D-02 pending owner approval
3. Android `expo-credential-manager` compatibility with Expo SDK 54 / RN 0.81.5 — unverified, D-03 pending
4. Production `WEBAUTHN_RP_ID` value — must be registrable domain, D-05 pending
5. Passkey MFA interaction (replace vs alongside) — D-06 pending
6. Face policy (WebAuthn replaces face or not) — D-07 pending
7. Last-factor protection enforcement — D-08 pending
8. Password recovery passkey handling — D-09 pending
9. Challenge TTL (5min vs 1-3min) — D-10 pending

---

## 8. Final Status

**READY_FOR_OWNER_REVIEW**

All three Phase B documents created:
1. `docs/PHASE-4B-PASSKEY-SYSTEM-ARCHITECTURE.md` — Architecture, flows, database design, policies
2. `docs/PHASE-4B-SECURITY-DECISIONS.md` — 10 decisions requiring owner approval
3. `docs/PHASE-4B-IMPLEMENTATION-PLAN.md` — 10 phases, test matrix, rollback, environment separation

No source code, schema, package, environment, or infrastructure was changed. No unapproved dependency was installed. Implementation must not begin until owner approvals (D-01 through D-10) are obtained.
