# ACMS Phase 4A Passkey Pre-Implementation Review — Part 3

**Status:** IN PROGRESS (Part 3 of Phase A; not complete).  
**Scope:** Password change/reset (1), Login policy & failed auth (2), Biometric access control (3), Account recovery & credential lifecycle (4).  
**Constraints observed:** Read-only. No file edits except this report. No installs, migrations, builds, deploys, or secret changes.

---

## 1. Password Change and Password Reset

### 1.1 Password change — `app/api/account/password/route.ts:1-6`

| Finding | Detail |
|---------|--------|
| **Status** | IMPLEMENTED |
| **File/lines** | `app/api/account/password/route.ts:1-6` |
| **Actual behavior** | Requires session (`getSession`). Rate limit 5/15min per user. Validates current password via bcrypt. On success: updates `passwordHash`, increments `sessionVersion`, clears temp password fields (`clearTempFields`), revokes all mobile sessions (`mobileSession.updateMany` revokedAt, reason `PASSWORD_CHANGE`), creates new session via `createSession`, audits `PASSWORD_CHANGED`. |
| **Security risk/limitation** | Password change requires current password + valid session — good. Session invalidation is comprehensive (web JWT via sessionVersion bump + mobile sessions revoked). No gap for passkey here since passkey credentials are separate from password. |
| **Recommended integration point** | Passkey credential removal/replacement should require the same level of re-authentication (password + session) as password change. If a user removes their last passkey, they should not be left without a fallback. |
| **Required changes** | Code (new passkey routes mirror this pattern). No database change at this layer. |

### 1.2 Password recovery start — `app/api/auth/password-recovery/start/route.ts:19-44`

| Finding | Detail |
|---------|--------|
| **Status** | IMPLEMENTED |
| **File/lines** | `app/api/auth/password-recovery/start/route.ts:19-44` |
| **Actual behavior** | Rate limit by IP (10/15min) and by identifier hash (5/15min). Generic response always returned (user enumeration prevention). Requires `PASSWORD_RECOVERY_PEPPER` or `OTP_PEPPER` (>=32 bytes). Finds active CITIZEN user by username/email. Sends recovery OTP via verified email or verified phone only. Revokes prior unconsumed recovery OTPs for same user/channel. Creates `oTPVerification` row with purpose `PASSWORD_RECOVERY`, TTL 5min, max 5 attempts. Audits `PASSWORD_RECOVERY_REQUESTED`. |
| **Security risk/limitation** | Recovery is CITIZEN-only (`role:'CITIZEN'` at line 30). Staff cannot use this path. Generic response prevents enumeration. No passkey involvement — recovery is password-only. |
| **Recommended integration point** | Passkey recovery cannot use this path directly. If a user loses all passkeys, password recovery remains the fallback (password + OTP + email/phone). Passkey credential removal should require re-authentication, not just recovery. |
| **Required changes** | Code (new passkey recovery route, if needed). No database change. |

### 1.3 Password recovery verify — `app/api/auth/password-recovery/verify/route.ts:1-30`

| Finding | Detail |
|---------|--------|
| **Status** | IMPLEMENTED |
| **File/lines** | `app/api/auth/password-recovery/verify/route.ts:1-30` |
| **Actual behavior** | Rate limit 20/15min per IP. Validates challengeId + 6-digit code. Checks `oTPVerification` row: purpose, channel, userId, not consumed, not expired, attempts < max. Increments attempts atomically. Verifies code hash. On success: consumes OTP, creates `RESET_TOKEN` (`PASSWORD_RECOVERY_RESET_TOKEN` purpose, `RESET_TOKEN` channel), TTL 10min. Returns reset token to client. |
| **Security risk/limitation** | Reset token is returned in plaintext in the response — intended for email/SMS delivery flow. Single-use, atomic consumption. |
| **Recommended integration point** | Passkey recovery (if implemented) should follow similar pattern: verified contact channel → time-limited recovery token → re-authentication → credential reset. |
| **Required changes** | Code. No database change. |

### 1.4 Password recovery reset — `app/api/auth/password-recovery/reset/route.ts:1-34`

| Finding | Detail |
|---------|--------|
| **Status** | IMPLEMENTED |
| **File/lines** | `app/api/auth/password-recovery/reset/route.ts:1-34` |
| **Actual behavior** | Rate limit 10/15min per IP. Validates reset token + new password (min 10, complexity). Atomic transaction: consumes reset token, updates `passwordHash`, increments `sessionVersion`, clears `failedLogins`/`lockedUntil`/`mustChangePassword`/`tempPasswordExpiresAt`, revokes all mobile sessions (reason `PASSWORD_RECOVERY`), consumes all pending recovery OTPs. Audits `PASSWORD_RECOVERY_COMPLETED`. |
| **Security risk/limitation** | Recovery completely resets the password and invalidates all sessions — comprehensive session invalidation. If passkeys exist, they are NOT invalidated by password recovery (separate credential store). A passkey could remain valid after password reset — this is acceptable (passkey is independent factor) but should be documented. |
| **Recommended integration point** | Passkey credential lifecycle operations (add/remove) should require recent authentication (session + password or passkey assertion), not just recovery token. |
| **Required changes** | Code (new passkey routes). No database change at this layer. |

### 1.5 MFA disable — `app/api/account/mfa/disable/route.ts:1-37`

| Finding | Detail |
|---------|--------|
| **Status** | IMPLEMENTED |
| **File/lines** | `app\api\account\mfa\disable/route.ts:1-37` |
| **Actual behavior** | Requires session. If `MFA_STAFF_MODE=required`, disabled (403). Requires `password` + current MFA `code` (both must match). Calls `resetMfa(user.id)` which clears `mfaSecret`, `mfaEnabledAt`, `mfaLastStep`, `mfaRecovery` and increments `sessionVersion`. Audits `MFA_DISABLED`. |
| **Security risk/limitation` | MFA disable requires password + current MFA code — strong re-authentication. In `required` mode, users cannot self-disable. |
| **Recommended integration point** | Passkey disable/removal should follow same pattern: session + password + (current passkey assertion or password) before removal. In a future `required` passkey mode, self-removal should be blocked. |
| **Required changes** | Code (new passkey disable route). No database change. |

### 1.6 Biometric consent withdrawal — `app/api/account/biometric/route.ts:1-13`

| Finding | Detail |
|---------|--------|
| **Status** | IMPLEMENTED |
| **File/lines** | `app/api/account/biometric/route.ts:1-13` |
| **Actual behavior** | Requires session, CITIZEN only (staff cannot self-remove; must go through SUPER_ADMIN). Deletes `biometricEvidence` and `faceProfile`, removes stored photo, audits `BIOMETRIC_CONSENT_WITHDRAWN`. Warns if `FACE_LOGIN_MODE=required`. |
| **Security risk/limitation` | Biometric removal is self-service for citizens but requires valid session. If `FACE_LOGIN_MODE=required`, next login blocked until face re-enrolled — prevents face bypass. |
| **Recommended integration point** | Passkey removal should similarly warn if it would leave the user without a viable factor (e.g., no password, no face, no OTP). |
| **Required changes** | Code (new passkey routes). No database change. |

---

## 2. Login Policy and Failed Authentication

### 2.1 Login policy — `lib/login-policy.ts:1-19`

| Finding | Detail |
|---------|--------|
| **Status** | IMPLEMENTED |
| **File/lines** | `lib/login-policy.ts:1-19` |
| **Actual behavior** | `MAX_FAILED_LOGINS=5`, `LOCK_MS=15min`. `isLocked(u, now)` returns true if `lockedUntil` in future. `afterFailure(u, now)` increments `failedLogins` (resets to 0 if prior lock expired), locks for 15min when `failedLogins >= 5`. Pure function, no DB access. |
| **Security risk/limitation` | Policy applies to password failures via `recordLoginFailure`. Does not apply to MFA failures directly (those use `checkMfaCode` which has its own step counter). Does not apply to face failures directly (face has its own `FACE_MAX_ATTEMPTS=5`). Passkey failures would need their own failure tracking or integration into existing lockout. |
| **Recommended integration point** | Passkey assertion failures should either increment `failedLogins` (shared lockout) or have a separate counter. Shared lockout is simpler and prevents bypass via switching factors. |
| **Required changes** | Code (passkey auth failure → `recordLoginFailure` or separate counter). No database change. |

### 2.2 Login failure tracking — `lib/login-failure.ts:1-20`

| Finding | Detail |
|---------|--------|
| **Status** | IMPLEMENTED |
| **File/lines** | `lib/login-failure.ts:1-20` |
| **Actual behavior** | `recordLoginFailure(db, userId, now)`: atomically increments `failedLogins` in DB (UPDATE ... SET failedLogins = failedLogins + 1), resets if lock expired, locks for `LOCK_MS` when threshold reached. Designed to prevent race-condition bypass. Used in web login (`app/api/auth/login/route.ts:38`) and mobile `deps.ts` (`verifyCredentials` line 47). |
| **Security risk/limitation` | Atomic DB increment prevents parallel-request bypass. Only called on password mismatch — not on MFA failure (MFA uses `checkMfaCode` with `mfaLastStep`), not on face failure (face uses `attempts`/`softFails`), not on passkey failure (not yet implemented). |
| **Recommended integration point` | Passkey assertion failure → call `recordLoginFailure` to share the lockout counter with password failures, preventing factor-switching bypass. |
| **Required changes` | Code (passkey auth route). No database change. |

### 2.3 MFA reset — `lib/mfa.ts:136-138`

| Finding | Detail |
|---------|--------|
| **Status** | IMPLEMENTED |
| **File/lines** | `lib/mfa.ts:136-138` |
| **Actual behavior** | `resetMfa(userId)`: clears `mfaSecret`, `mfaEnabledAt`, `mfaLastStep`, `mfaRecovery` and increments `sessionVersion`. Used by MFA disable route and admin reset. |
| **Security risk/limitation` | MFA reset revokes all sessions via `sessionVersion` bump. No direct mobile session revocation (unlike password change which also revokes mobile sessions). |
| **Recommended integration point` | Passkey credential removal should similarly increment `sessionVersion` (web) and revoke mobile sessions. |
| **Required changes` | Code. No database change. |

### 2.4 Face verification policy — `lib/login-flow.ts:14-19`, `lib/face-review-core.ts:9`

| Finding | Detail |
|---------|--------|
| **Status** | IMPLEMENTED |
| **File/lines** | `lib/login-flow.ts:14-19`, `lib/face-review-core.ts:9` |
| **Actual behavior** | `faceRequirement(user)`: `FACE_LOGIN_MODE=off` → NONE; `optional` → VERIFY if face profile exists; `required` → VERIFY if face exists, BLOCK if no face (except SUPER_ADMIN). `canDeferRole(role)`: only CITIZEN can defer to staff review; staff never defer. Face REVIEW for citizens → login allowed but requests flagged PENDING. Face REVIEW for staff → 403, no login. |
| **Security risk/limitation` | Face is a strong gate for citizens. `required` mode blocks login entirely without face. Passkey cannot bypass face — `afterFactors` calls `faceRequirement` after MFA. |
| **Recommended integration point` | Passkey auth success → still invoke `faceRequirement` → if VERIFY, require face before session. Passkey never replaces face. |
| **Required changes` | Code (passkey auth route calls `faceRequirement`). No database change. |

### 2.5 Alternative login path bypass — `app/api/auth/login/route.ts:43-57`, `lib/mobile/deps.ts:55-75`

| Finding | Detail |
|---------|--------|
| **Status** | IMPLEMENTED |
| **File/lines** | `app/api/auth/login/route.ts:43-57`, `lib/mobile/deps.ts:55-75` |
| **Actual behavior** | After password OK: `otpRequirement(user)` → if OTP required → OTP challenge, no session yet. If OTP not required → `afterFactors` → MFA → face → session. No path skips OTP when required. Mobile `deps.ts` `verifyCredentials` enforces same OTP policy. |
| **Security risk/limitation` | All auth paths go through `afterFactors` (web) or `complete()` (mobile) which enforce face. No bypass via alternative routes. |
| **Recommended integration point` | Passkey must be inserted into this chain, not as a parallel path. `verifyCredentials` returns `WEBAUTHN_OK` → face → `complete()`/`finishLogin`. |
| **Required changes` | Code. No database change. |

---

## 3. Biometric Access Control

### 3.1 Biometric access core — `lib/biometric-access-core.ts:1-44`

| Finding | Detail |
|---------|--------|
| **Status** | IMPLEMENTED |
| **File/lines** | `lib/biometric-access-core.ts:1-44` |
| **Actual behavior** | `SECRET_KEYS` list for `stripSecrets()` defense-in-depth. `canViewStaffBiometricPhoto(actor, targetUserId)`: self or SUPER_ADMIN only. `canReviewBiometricEvidence(actor)`: SUPER_ADMIN or CONSULAR_ADMIN with `case.review` permission. `tempPasswordStatus()`: OK/MUST_CHANGE/EXPIRED. `clearTempFields`, `tempPasswordFields()`. |
| **Security risk/limitation` | Permission separation is clear: staff biometric photo viewable only by self/SUPER_ADMIN; evidence reviewable by SUPER_ADMIN or CONSULAR_ADMIN+case.review. Temp password is separate from face/MFA/passkey. |
| **Recommended integration point` | Passkey credential management permissions should follow similar separation: users manage own passkeys; admins can remove passkeys only with elevated privileges (not via CONSULAR_ADMIN case.review alone). |
| **Required changes` | Code (passkey admin routes). No database change at this layer. |

### 3.2 Face profile deletion — `app/api/account/biometric/route.ts:6-13`

| Finding | Detail |
|---------|--------|
| **Status** | IMPLEMENTED |
| **File/lines** | `app/api/account/biometric/route.ts:6-13` |
| **Actual behavior` | CITIZEN self-service face deletion. Staff cannot self-delete face — must go through SUPER_ADMIN. Transaction deletes `biometricEvidence` + `faceProfile`, removes stored photo, audits. |
| **Security risk/limitation` | Staff face removal is admin-only, preventing staff from bypassing face login. Citizen face removal warns if `FACE_LOGIN_MODE=required`. |
| **Recommended integration point` | Passkey removal: citizen self-service with warning if last factor; admin removal for staff with SUPER_AUTHORIZATION. |
| **Required changes` | Code. No database change. |

---

## 4. Account Recovery and Credential Lifecycle

### 4.1 Logout and session revocation — `app/api/auth/logout/route.ts:1-28`

| Finding | Detail |
|---------|--------|
| **Status** | IMPLEMENTED |
| **File/lines** | `app/api/auth/logout/route.ts:1-28` |
| **Actual behavior` | Deletes `acms_session` cookie. If `LOGOUT_REVOKES_ALL_SESSIONS !== '0'`: bumps `sessionVersion` (invalidates all JWTs), audits `LOGOUT`. Cookie deletion always happens even if server revocation fails. |
| **Security risk/limitation` | Logout invalidates all web sessions via `sessionVersion`. Mobile sessions are NOT revoked by web logout (separate channel). Passkey web sessions invalidated via `sessionVersion`; passkey mobile sessions invalidated via mobile logout-all. |
| **Recommended integration point` | Passkey credential removal should bump `sessionVersion` (web) and revoke mobile sessions (mobile) — same as password change. |
| **Required changes` | Code. No database change. |

### 4.2 Mobile session revocation — `lib/mobile/session-core.ts:96-104`, `app/api/mobile/auth/logout-all/route.ts:9-17`

| Finding | Detail |
|---------|--------|
| **Status` | IMPLEMENTED |
| **File/lines` | `lib/mobile/session-core.ts:96-104`, `app/api/mobile/auth/logout-all/route.ts:9-17` |
| **Actual behavior` | `logout(refreshToken)`: revokes family. `logoutAll(userId)`: revokes all sessions for user (via `getSession` mobile channel). Mobile logout-all requires mobile session + CITIZEN role. |
| **Security risk/limitation` | Mobile sessions revocable per-device (logout) or all-devices (logout-all). Passkey mobile sessions covered by same revocation. |
| **Recommended integration point` | Passkey credential removal should trigger mobile session revocation (device-bound passkey no longer valid on removed device). |
| **Required changes` | Code (passkey remove route calls `logoutAll` or session revocation). No database change. |

### 4.3 Lost-device recovery — no dedicated route found

| Finding | Detail |
|---------|--------|
| **Status` | NOT IMPLEMENTED |
| **File/lines` | N/A |
| **Actual behavior` | No dedicated "lost device" or "remove all passkeys" recovery route. Password recovery resets password + revokes mobile sessions but does not touch passkey credentials (separate store). Face withdrawal removes face but not passkeys. MFA disable removes MFA but not passkeys. |
| **Security risk/limitation` | If a user loses their only passkey device and has no password fallback (e.g., password was removed or recovery unavailable), they could be locked out. Conversely, if a stolen device has a passkey, the passkey remains valid until explicitly removed — no automatic revocation on password change/recovery. |
| **Recommended integration point` | Add "remove all passkeys" endpoint requiring password + session (or recovery flow). Password recovery should optionally revoke passkeys or at least flag them for review. |
| **Required changes` | Code + database migration (`WebAuthnCredential` table). No package/native change at this layer. |

### 4.4 Account takeover risks — analysis across routes

| Risk | Current mitigation | Gap for passkeys |
|------|-------------------|------------------|
| Password change without current password | Blocked (requires current password) | N/A |
| MFA disable without password+code | Blocked | Passkey remove needs same protection |
| Face withdrawal without session | Blocked (requires session) | Passkey remove needs same |
| Password recovery → session invalidation | `sessionVersion` bump + mobile revoke | Passkeys not invalidated by recovery |
| Stolen device with passkey | No auto-revocation | Need explicit passkey removal |
| Factor-switching bypass | OTP/MFA/face all enforced in chain | Passkey must join chain, not bypass it |

### 4.5 Credential management permissions — `app/api/account/mfa/disable/route.ts:16-19`, `app/api/account/biometric/route.ts:8`

| Finding | Detail |
|---------|--------|
| **Status` | PARTIAL |
| **File/lines` | `app/api/account/mfa/disable/route.ts:16-19`, `app/api/account/biometric/route.ts:8` |
| **Actual behavior` | MFA disable: blocked if `MFA_STAFF_MODE=required`. Face removal: CITIZEN self-service; staff removal requires SUPER_ADMIN. |
| **Security risk/limitation` | No passkey credential management exists. Permissions model not yet defined for passkey add/remove/replace. |
| **Recommended integration point` | Passkey add: self-service with session. Passkey remove: self-service with password re-auth (if not last factor) or SUPER_ADMIN (if last factor or staff account). |
| **Required changes` | Code + database migration. No package/native change. |

---

## Confirmed Credential Lifecycle Controls

| Control | Implementation | Location |
|---------|---------------|----------|
| Password change requires current password | bcrypt compare | `app/api/account/password/route.ts:4` |
| Password change invalidates all sessions | `sessionVersion` increment + mobile session revoke | `app/api/account/password/route.ts:5` |
| MFA disable requires password + current MFA code | bcrypt + `checkMfaCode` | `app/api/account/mfa/disable/route.ts:28-29` |
| MFA reset invalidates sessions | `sessionVersion` increment | `lib/mfa.ts:137` |
| Face withdrawal requires session + CITIZEN | `getSession()` + role check | `app/api/account/biometric/route.ts:7-8` |
| Face removal: staff cannot self-delete | SUPER_ADMIN only | `app/api/account/biometric/route.ts:8` |
| Logout invalidates web sessions | `sessionVersion` bump | `app/api/auth/logout/route.ts:20` |
| Mobile logout-all revokes all device sessions | `sessions.logoutAll` | `app/api/mobile/auth/logout-all/route.ts:14` |
| Password recovery invalidates sessions | `sessionVersion` increment + mobile revoke | `app/api/auth/password-recovery/reset/route.ts:27-28` |
| Lockout after 5 failures | `MAX_FAILED_LOGINS=5`, `LOCK_MS=15min` | `lib/login-policy.ts:2-3` |
| Generic recovery response (no enumeration) | Always returns generic message | `app/api/auth/password-recovery/start/route.ts:27` |

## Recovery and Account Takeover Risks

1. **Passkey not invalidated by password recovery:** `app/api/auth/password-recovery/reset/route.ts:27-28` resets password and revokes mobile sessions but does not touch passkey credentials. A passkey registered before recovery remains valid after recovery. **Risk:** Attacker who registered a passkey on compromised account retains access even after password reset.

2. **No "lost device" passkey recovery:** No route exists to remove all passkeys via recovery flow. If user loses passkey device, they must use password + session to remove passkeys — but if they also lost password access, they're locked out (password recovery doesn't remove passkeys).

3. **Stolen device passkey persistence:** No automatic revocation of passkeys on password change/recovery/logout. A passkey on a stolen device remains usable until explicitly removed.

4. **Factor-switching bypass:** If passkey is added as an alternative to MFA/face without going through `afterFactors`, it could bypass required factors. Must integrate into `afterFactors` chain.

5. **Staff passkey self-removal:** If `required` passkey mode is introduced, staff could lock themselves out by removing their only passkey (similar to MFA `required` mode blocking self-disable).

## Missing Security Controls

1. **Passkey credential model:** No `WebAuthnCredential` or `WebAuthnChallenge` Prisma models (database migration needed).
2. **Passkey routes:** No registration, authentication, removal, or listing routes.
3. **Passkey rate limiting:** No `webauthn:*` buckets in `rateLimitShared`.
4. **Passkey security events:** No `WEBAUTHN_*` types in `SECURITY_TYPES` (`lib/security-core.ts:4`).
5. **Passkey re-authentication requirement:** No enforcement that passkey add/remove requires recent authentication (password + session).
6. **Passkey recovery integration:** Password recovery does not invalidate or flag passkey credentials.
7. **Last-factor protection:** No check preventing removal of the only remaining authentication factor.

## Remaining Phase A Review Sections

Phase A Part 3 is complete. Remaining:

- **Phase A completion:** Consolidate Parts 1-3 into a single findings summary, confirm all unresolved questions from Part 1 and Part 2 are addressed or documented, and produce final Phase A review output.
- **Next:** Begin Phase B (architecture design) — WebAuthn registration/auth flows, `afterFactors` integration, session issuance, credential model schema proposal.
