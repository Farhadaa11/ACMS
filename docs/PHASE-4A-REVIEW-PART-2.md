# ACMS Phase 4A Passkey Pre-Implementation Review — Part 2

**Status:** IN PROGRESS (Part 2 of Phase A; not complete).  
**Scope:** Middleware/route protection (1), Mobile auth routes (2), Rate limiting & security events (3), Biometric challenge (4).  
**Constraints observed:** Read-only. No file edits except this report. No installs, migrations, builds, deploys, or secret changes.

---

## 1. Middleware and API Route Protection

### 1.1 Middleware — `middleware.ts:1-28`

| Finding | Detail |
|---------|--------|
| **Status** | IMPLEMENTED |
| **File/lines** | `middleware.ts:1-28` |
| **Actual behavior** | For every request matching `/((?!_next/static|_next/image|favicon.ico).*)` (line 28): (a) CSRF origin check on all `/api/*` paths except cron-with-Bearer (lines 8-10); (b) managed DB redirects for public GET paths (lines 11-17); (c) CSP nonce headers (lines 18-25); (d) security headers + `X-Robots-Tag` on private paths (lines 22-26). |
| **Security risk/limitation** | CSRF protection (line 9-10) covers **all** `/api/*` paths including any future `/api/auth/webauthn/*` routes — no bypass possible via middleware. However, origin check allows origin-less clients (curl/non-browser) per `csrf-core.ts:9` — acceptable for API clients but means WebAuthn registration/auth from non-browser clients would skip origin validation (expected, since WebAuthn is browser-bound anyway). |
| **Recommended integration point** | No middleware change needed; `/api/auth/webauthn/*` inherits CSRF, CSP, and security headers automatically. Verify no custom route opts out of middleware. |
| **Required changes** | None (code/package/database/native/environment). |

### 1.2 CSRF — `lib/csrf-core.ts:1-13`

| Finding | Detail |
|---------|--------|
| **Status** | IMPLEMENTED |
| **File/lines** | `lib/csrf-core.ts:1-13` |
| **Actual behavior** | `originAllowed()`: safe methods (GET/HEAD/OPTIONS) always allowed; `secFetchSite === 'cross-site'` rejected; Origin required for same-site non-safe requests; origin-less clients (curl) allowed; `origin === 'null'` rejected; host compared against `req.headers.get('host')`, `x-forwarded-host`, and `APP_URL` host. |
| **Security risk/limitation** | WebAuthn `navigator.credentials.create()`/`get()` calls are browser-originated and include `Origin` header — covered. Non-browser WebAuthn clients would be origin-less but WebAuthn is inherently browser-bound, so this is not a practical gap. |
| **Recommended integration point** | New `/api/auth/webauthn/*` routes inherit middleware CSRF check. No additional CSRF token needed (SameSite=Lax cookie + origin check is defense-in-depth). |
| **Required changes** | None. |

### 1.3 Security headers — `lib/security-headers-core.ts:1-19`, `lib/csp-core.ts:1-53`

| Finding | Detail |
|---------|--------|
| **Status** | IMPLEMENTED |
| **File/lines** | `lib/security-headers-core.ts:1-19`, `lib/csp-core.ts:1-53` |
| **Actual behavior** | `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` (SAMEORIGIN preview), `Referrer-Policy: strict-origin-when-cross-origin`, `Cross-Origin-Opener-Policy: same-origin`, HSTS in production, `Cache-Control: private, no-store` on private paths. CSP nonce-based, `wasm-unsafe-eval` for face model, Report-Only by default, enforce with `CSP_ENFORCE=1`. |
| **Security risk/limitation** | No gaps for WebAuthn. `connect-src 'self'` means WebAuthn client library (if loaded from CDN) would need CSP adjustment; if self-hosted/bundled, no change. |
| **Recommended integration point** | If `@simplewebauthn/browser` is bundled (not CDN), no CSP change. If loaded from CDN, add `script-src`/`connect-src` entry — environment/config change. |
| **Required changes** | Possibly environment/CSP config if CDN loading is used. |

### 1.4 Routes that could bypass normal auth/session flow

| Finding | Detail |
|---------|--------|
| **Status** | IMPLEMENTED (no bypass found) |
| **File/lines** | `middleware.ts:1-28`, `app/api/auth/login/route.ts`, `app/api/mobile/auth/*` |
| **Actual behavior** | All `/api/*` paths pass through middleware CSRF. Auth routes (`/api/auth/login`, `/api/auth/register`, `/api/auth/mfa/*`, `/api/auth/otp/*`, `/api/auth/face/*`, `/api/auth/password/*`, `/api/auth/logout`) all require session or credential validation. No unauthenticated state-changing `/api/*` route found that creates sessions without credential checks. `/api/auth/register` creates a user but sets `active:false` until email verification (line 54 of register route). |
| **Security risk/limitation** | None identified. Every session-issuing path goes through `createSession` (web) or `sessions.create` (mobile) after credential verification. |
| **Recommended integration point** | New WebAuthn routes must follow same pattern: verify credential assertion → issue session via existing functions only. No direct cookie/token minting outside `auth.ts` or `session-core.ts`. |
| **Required changes** | None for existing routes. New WebAuthn routes must be added under middleware coverage (automatic). |

---

## 2. Mobile Authentication Routes

### 2.1 Mobile login route — `app/api/mobile/auth/login/route.ts:1-5`

| Finding | Detail |
|---------|--------|
| **Status** | IMPLEMENTED |
| **File/lines** | `app/api/mobile/auth/login/route.ts:1-5`, `lib/mobile/login-core.ts:78-119` |
| **Actual behavior** | Delegates to `runMobileRoute` → `handleLogin`. Flow: validate body (4KB max, JSON required) → rate limit by IP/account/device → `web.verifyCredentials` (web password policy via `deps.ts`) → MFA challenge (`MFA_REQUIRED`) → face check (`FACE_LOGIN_MODE`) → `complete()` issues opaque access/refresh tokens via `session-core.ts`. |
| **Security risk/limitation** | No passkey entry point exists. `WebAuthPort.verifyCredentials` returns statuses `OK`, `MFA_REQUIRED`, `MFA_SETUP_REQUIRED`, `MFA_RATE_LIMITED`, `MFA_DELIVERY_FAILED`, `INVALID`, `LOCKED` — no `WEBAUTHN_OK`. |
| **Recommended integration point** | Add `WEBAUTHN_OK` status to `WebAuthPort.verifyCredentials` result (or a separate `handleWebAuthnLogin`). After assertion verification, must still run face check (`faceRequirement`) and `complete()` (device binding + token issuance). Cannot skip MFA if `otpRequirement` returns `OTP`/`BLOCK`. |
| **Required changes** | Code (login-core.ts, deps.ts WebAuthPort). No package/native/database change at this layer; backend schema migration needed for credential storage (covered in Part 1). |

### 2.2 Mobile MFA verify — `app/api/mobile/auth/mfa/verify/route.ts:1-5`, `lib/mobile/login-core.ts:121-158`

| Finding | Detail |
|---------|--------|
| **Status** | IMPLEMENTED |
| **File/lines** | `app/api/mobile/auth/mfa/verify/route.ts:1-5`, `lib/mobile/login-core.ts:121-158` |
| **Actual behavior** | Validates challengeId + code → rate limit → `challenges.get` → `isUserAllowed` → `web.verifyMfa` (verifies OTP challenge via `verifyOtpChallenge`) → face check → `complete()` issues tokens. |
| **Security risk/limitation** | MFA verify is a separate endpoint after password login. Passkey cannot be verified here; it would need its own assertion endpoint or be folded into `verifyCredentials`. |
| **Recommended integration point** | Passkey assertion should happen at login (factor 1 or 2), not at MFA verify. If WebAuthn replaces OTP for mobile, the flow branches at `verifyCredentials`: if user has passkey credential → challenge assertion → `WEBAUTHN_OK` → face → `complete()`. |
| **Required changes** | Code. No package/native/database change here. |

### 2.3 Mobile face complete — `app/api/mobile/auth/face-complete/route.ts:1-5`, `lib/mobile/face-complete.ts:26-90`

| Finding | Detail |
|---------|--------|
| **Status** | IMPLEMENTED |
| **File/lines** | `app/api/mobile/auth/face-complete/route.ts:1-5`, `lib/mobile/face-complete.ts:26-90` |
| **Actual behavior** | Validates challengeId → `prismaStore.get` → checks purpose=`LOGIN`, `stage===STAGES.length`, not consumed, not expired → user active/not locked → `loadTemplate` → `runFinal` → if ACCEPT, extract `deviceId` from challenge progress → `d.sessions.create()` issues tokens. If REVIEW → sets `faceReviewStatus: PENDING`, no tokens. |
| **Security risk/limitation** | Face complete is a mandatory gate for mobile login when `FACE_LOGIN_MODE` requires it. Passkey auth cannot bypass this: `login-core.ts:104-116` and `144-155` both call `faceRequirement` before `complete()`. `face-complete.ts:42-45` re-validates user active/locked state. |
| **Recommended integration point** | After passkey assertion succeeds, still invoke `faceRequirement` → if VERIFY, return `faceRequired:true` with challengeId → client completes face → `face-complete` issues tokens. Passkey never directly issues tokens. |
| **Required changes** | Code (login-core.ts branching). No package/native/database change here. |

### 2.4 Mobile refresh — `app/api/mobile/auth/refresh/route.ts:1-5`, `lib/mobile/session-core.ts:64-83`

| Finding | Detail |
|---------|--------|
| **Status** | IMPLEMENTED |
| **File/lines** | `app/api/mobile/auth/refresh/route.ts:1-5`, `lib/mobile/session-core.ts:64-83` |
| **Actual behavior** | Refresh token → `findByRefreshHash` → check not revoked, not rotated (reuse detection) → idle/absolute expiry → `userGate` + `deviceGate` → `rotateCas` atomic rotation → mint new tokens. Reuse detection → family revocation (`REUSE_DETECTED`). |
| **Security risk/limitation** | Passkey-authenticated sessions use the same `sessions.create` path, so refresh/revoke/reuse-detection apply identically. No bypass possible. |
| **Recommended integration point** | None — existing refresh logic applies to passkey-issued sessions. |
| **Required changes** | None. |

### 2.5 Mobile logout / logout-all — `app/api/mobile/auth/logout/route.ts`, `logout-all/route.ts`, `lib/mobile/session-core.ts:96-104`

| Finding | Detail |
|---------|--------|
| **Status** | IMPLEMENTED |
| **File/lines** | `app/api/mobile/auth/logout/route.ts:1-5`, `app/api/mobile/auth/logout-all/route.ts:9-17`, `lib/mobile/session-core.ts:96-104` |
| **Actual behavior** | Logout: revoke family by refresh token. Logout-all: `getSession()` (mobile channel) → `sessions.logoutAll(userId)` → revokes all sessions for user. `session-core.ts:100` revokes family on logout. |
| **Security risk/limitation** | Passkey-issued sessions are revocable via same logout/logout-all. `sessionVersion` (web JWT revocation) is separate from mobile opaque token revocation — both apply to their respective channels. |
| **Recommended integration point** | None. Existing revocation covers passkey sessions. |
| **Required changes** | None. |

### 2.6 Mobile deps / WebAuthPort — `lib/mobile/deps.ts:37-89`

| Finding | Detail |
|---------|--------|
| **Status** | PARTIAL |
| **File/lines** | `lib/mobile/deps.ts:37-89` |
| **Actual behavior** | `WebAuthPort.verifyCredentials` reuses web password policy: bcrypt compare, lock check, temp password status, OTP requirement. Returns `OK`/`MFA_REQUIRED`/`MFA_SETUP_REQUIRED`/`MFA_RATE_LIMITED`/`MFA_DELIVERY_FAILED`/`INVALID`/`LOCKED`. No WebAuthn status. `isUserAllowed` checks active/role=CITIZEN/not locked. `deviceGate` checks `MobileDevice.revokedAt === null`. |
| **Security risk/limitation** | No passkey assertion support. Adding WebAuthn to mobile requires a new status or parallel path that still enforces OTP (if required) and face before token issuance. |
| **Recommended integration point** | Add `WEBAUTHN_OK` to `verifyCredentials` return type. If user has a registered passkey credential, `verifyCredentials` can return `WEBAUTHN_OK` instead of `OK`, and login-core branches to face check then `complete()`. OTP requirement must still be checked before WebAuthn (WebAuthn is factor 2, not factor 1 replacement for password). |
| **Required changes** | Code (deps.ts WebAuthPort, login-core.ts branching). No package/native/database change at this layer. |

---

## 3. Rate Limiting and Security Events

### 3.1 Rate limiting — `lib/ratelimit-shared.ts:1-79`, `lib/ratelimit.ts:1-9`

| Finding | Detail |
|---------|--------|
| **Status** | IMPLEMENTED (for existing routes) |
| **File/lines** | `lib/ratelimit-shared.ts:1-79`, `lib/ratelimit.ts:1-9` |
| **Actual behavior** | `rateLimitShared(key, max, windowMs)`: DB-backed via `RateBucket` model (`schema.prisma:1007-1012`). Atomic `updateMany` increment; expired-window reset; unique-key create with conflict fallback; falls back to in-memory `rateLimit` on DB error. `rateLimit` (in-memory): `Map` with fixed window, 5000-entry cap. Used in web login (`app/api/auth/login/route.ts:21,30`) and mobile limiter (`deps.ts:110-113`). |
| **Security risk/limitation** | No rate limiting exists yet for WebAuthn endpoints (registration, authentication, challenge issuance, failed assertions, credential removal). Without dedicated buckets, WebAuthn endpoints could be abused for assertion brute-force or challenge exhaustion. |
| **Recommended integration point** | Add rate-limit buckets in new WebAuthn routes: `rateLimitShared('webauthn:reg:'+ip, ...)`, `rateLimitShared('webauthn:auth:'+ip+':'+username, ...)`, `rateLimitShared('webauthn:challenge:'+ip, ...)`, `rateLimitShared('webauthn:remove:'+ip+':'+userId, ...)`. |
| **Required changes** | Code (new routes call `rateLimitShared`). `RateBucket` model already exists — no database migration needed. |

### 3.2 Security events — `lib/security-events.ts:1-9`, `lib/security-core.ts:1-37`

| Finding | Detail |
|---------|--------|
| **Status** | PARTIAL |
| **File/lines** | `lib/security-events.ts:1-9`, `lib/security-core.ts:1-37` |
| **Actual behavior** | `recordSecurityEvent(type, {req, ip, userId, path, detail})`: writes to `SecurityEvent` table (`schema.prisma:990-1004`), never throws. Severity map: `LOGIN_FAILED: LOW`, `LOGIN_BLOCKED: MEDIUM`, `RATE_LIMITED: LOW`, `ACCESS_DENIED: MEDIUM`, `FACE_FAILED: MEDIUM`, etc. `deviceHash` = SHA-256 of UA+language (truncated to 16 chars). `indicators()` detects BRUTE_FORCE (5 LOGIN_FAILED/15min/IP), FLOOD (10 RATE_LIMITED/10min/IP), PROBING (3 ACCESS_DENIED/15min/userId). |
| **Security risk/limitation** | `SECURITY_TYPES` (`security-core.ts:4`) does not include WebAuthn-specific types (e.g., `WEBAUTHN_FAILED`, `WEBAUTHN_REGISTRATION`, `WEBAUTHN_CREDENTIAL_REMOVED`). Failed assertions and credential removals would not be categorized. |
| **Recommended integration point** | Add `WEBAUTHN_FAILED`, `WEBAUTHN_REGISTERED`, `WEBAUTHN_CREDENTIAL_REMOVED` to `SECURITY_TYPES` with appropriate severity. Call `recordSecurityEvent` in new WebAuthn routes for: failed assertion, successful registration, credential removal, challenge issuance (optional). |
| **Required changes** | Code (security-core.ts add types, security-events.ts no change — generic). No database change (`SecurityEvent` model already accepts any `type` string). |

### 3.3 Audit chain — `lib/auth.ts:111-128` (via `writeAuditTx`)

| Finding | Detail |
|---------|--------|
| **Status** | IMPLEMENTED |
| **File/lines** | `lib/auth.ts:111-128`, `lib/audit-chain.ts` (referenced) |
| **Actual behavior** | `audit(userId, action, target, detail)`: appends to `AuditLog` table via `writeAuditTx` in a transaction, with `prevHash`/`hash` chaining. `detail` redacted via `redactLog`. |
| **Security risk/limitation** | WebAuthn events (registration, authentication, removal) should be audited via same `audit()` call so they appear in the hash-chained audit log. |
| **Recommended integration point** | Call `audit(userId, 'WEBAUTHN_REGISTER', ...)` / `audit(userId, 'WEBAUTHN_AUTHENTICATE', ...)` / `audit(userId, 'WEBAUTHN_REMOVE', ...)` in new routes. |
| **Required changes** | Code (new routes). No database change. |

---

## 4. Biometric Challenge — Face Challenge Session vs WebAuthn Challenge

### 4.1 Face challenge session — `lib/face/challenge-session.ts:1-164`, `lib/face/session-store.ts:1-16`

| Finding | Detail |
|---------|--------|
| **Status** | IMPLEMENTED (for face) |
| **File/lines** | `lib/face/challenge-session.ts:1-164`, `lib/face/session-store.ts:1-16` |
| **Actual behavior** | `FaceChallenge` model (`schema.prisma:837-860`): `userId`, `purpose` (LOGIN|REGISTER|FAMILY_VERIFY), `steps` (JSON), `voiceCode`, `method`, `ipAddress`, `attempts`, `softFails`, `stage` (0-3), `expiresAt` (5min TTL, `FACE_TTL_MS`), `consumedAt`, `busyUntil`, `progress` (JSON), `evidenceEnc` (encrypted), `outcome`, `riskScore`. Store: `claim()` = atomic CAS (busyUntil lock, stage match, attempts < max, not consumed, not expired); `save()` updates; `consume()` = single-use mark. Multi-stage liveness (FACE → YAW → PITCH) with server-side timing, consent, anti-spoofing heuristics. |
| **Security risk/limitation** | Face challenges are designed for multi-stage liveness verification with camera frames, descriptors, voice code, and consent. They are NOT suitable for WebAuthn: WebAuthn challenges are random 16+ byte server-generated nonces used in `PublicKeyCredentialCreationOptions`/`PublicKeyCredentialRequestOptions`, verified against the authenticator's signature over `clientDataJSON` + `authenticatorData`. Reusing `FaceChallenge` would conflate unrelated protocol data and expose face-specific fields (steps, voiceCode, evidenceEnc) to WebAuthn flows. |
| **Recommended integration point** | Separate `WebAuthnChallenge` model (per Part 1 recommendation): `challenge` (base64url random), `userId?`, `type` (registration|authentication), `origin`, `rpId`, `userHandle`, `expiresAt`, `consumedAt`. Single-use consumption like `OTPVerification`. |
| **Required changes** | Database migration (new `WebAuthnChallenge` model). Code (new routes). No reuse of `FaceChallenge`. |

### 4.2 Cryptographic and protocol differences (Face vs WebAuthn)

| Aspect | Face Challenge (`FaceChallenge`) | WebAuthn Challenge |
|--------|----------------------------------|--------------------|
| **Purpose** | Multi-stage liveness verification (camera frames, face match, voice code, consent) | Phishing-resistant public-key credential creation/assertion |
| **Challenge data** | JSON steps + voice code + descriptors (application-specific) | Random 16+ byte nonce (cryptographically random, base64url) |
| **Verification** | Server evaluates frames/descriptors against template; `runFinal` decides ACCEPT/REVIEW/REJECT | Server verifies authenticator signature over `clientDataJSON` + `authenticatorData` using stored public key (`node:crypto.verify` or WebAuthn lib) |
| **Origin binding** | `ipAddress` only | RP ID + origin bound in `clientDataJSON` (must match `APP_URL` host) |
| **Single-use** | `consumedAt` via `store.consume()` | `consumedAt` on challenge row |
| **Replay prevention** | `stage` + `attempts` + `busyUntil` CAS | `consumedAt` + challenge uniqueness + origin/RP ID check |
| **Credential storage** | `FaceProfile` (1:1 with user, encrypted descriptor) | `WebAuthnCredential` (1:many, public key + credential ID + counter) |

**Conclusion:** Face challenges cannot be reused for WebAuthn. Separate challenge model and validation logic required.

---

## Confirmed Integration Points

1. **Web session issuance:** WebAuthn authentication success → `createSession` / `finishLogin` in `lib/auth.ts:29-45` / `lib/otp-login.ts:50-53`. Same JWT, same sessionVersion revocation, same cookie attributes.
2. **Web flow insertion point:** `afterFactors` in `lib/login-flow.ts:39-49` — WebAuthn can be a factor between MFA and face (or alternative to MFA for citizens), gated by `WebAuthnCredential` existence.
3. **Mobile session issuance:** WebAuthn assertion success → `sessions.create` in `lib/mobile/session-core.ts:48-57` (via `login-core.ts:71-76` `complete()`). Same opaque tokens, same refresh/reuse/revocation.
4. **Mobile flow insertion point:** `WebAuthPort.verifyCredentials` in `lib/mobile/deps.ts:37-89` — add `WEBAUTHN_OK` status; `login-core.ts:91-101` branches to face check then `complete()`.
5. **CSRF:** Middleware `middleware.ts:8-10` covers all `/api/*` including new `/api/auth/webauthn/*`.
6. **Rate limiting:** `rateLimitShared` (`lib/ratelimit-shared.ts:20-78`) + `RateBucket` model (`schema.prisma:1007-1012`) — new buckets for WebAuthn endpoints, no migration needed.
7. **Audit/security events:** `audit()` (`lib/auth.ts:111-115`) + `recordSecurityEvent` (`lib/security-events.ts:4-8`) — WebAuthn events logged via existing generic mechanisms; new `SecurityType` values needed.
8. **Mobile revocation:** `logout`/`logout-all` (`app/api/mobile/auth/logout/route.ts`, `logout-all/route.ts`) + `session-core.ts:96-104` — passkey sessions revocable identically.

## Security Blockers

1. **No WebAuthn library installed:** `@simplewebauthn/server` and `@simplewebauthn/browser` absent from `package.json` (main) and `android-app/package.json`. Phase 4 constraint prohibits install without approval. Alternative: implement verification using only `node:crypto` (permitted standard library).
2. **No Android Credential Manager library:** `expo-credential-manager` absent from `android-app/package.json`. `expo-local-authentication` (~17.0.0) provides local biometrics only, not WebAuthn credential creation/assertion. Native module addition requires approval per Phase 4 constraint.
3. **No WebAuthn Prisma models:** No `WebAuthnCredential` or `WebAuthnChallenge` in `prisma/schema.prisma`. Schema migration required.
4. **No WebAuthn security event types:** `SECURITY_TYPES` (`lib/security-core.ts:4`) lacks WebAuthn types; failed assertions/credential removals would be uncategorized.
5. **Face challenges not reusable:** `FaceChallenge` is liveness-specific; WebAuthn needs a separate challenge model with cryptographic nonce, origin/RP ID binding, and public-key signature verification.

## Questions Requiring Investigation

1. **WebAuthn server library:** Request approval to install `@simplewebauthn/server`, or implement WebAuthn verification using only `node:crypto` (`crypto.verify`)?
2. **WebAuthn client library for web:** Request approval to install `@simplewebauthn/browser`, or bundle a minimal client implementation?
3. **Android Credential Manager:** Request approval to add `expo-credential-manager` (native module) and configure `AndroidManifest.xml`/`build.gradle`? Or defer Android passkey support?
4. **Credential model fields:** Store full WebAuthn credential data (`credentialID`, `publicKey` (COSE), `counter`, `transports`, `aaguid`, `credentialType`, `backedUp`) or minimal subset?
5. **User field vs credential table:** Pure one-to-many `WebAuthnCredential.userId` (recommended for multi-credential), or add `webauthnEnabledAt` to User?
6. **MFA interaction:** Does WebAuthn replace TOTP for staff, or sit alongside it? Does WebAuthn satisfy `mfaRequirement` (`lib/mfa.ts:30-34`)?
7. **Face policy interaction:** Does successful WebAuthn auth still require face verification under `FACE_LOGIN_MODE=required`?
8. **Relying Party ID:** `APP_URL=http://localhost:3000` → RP ID `localhost` for dev; production RP ID TBD (must be registrable domain, not IP).
9. **Challenge TTL:** Face TTL is 5min (`FACE_TTL_MS`). WebAuthn challenge TTL recommendation (typically 1-5 min) — align or separate?
10. **Credential removal recovery:** If user loses all passkeys, what fallback auth path? Password + OTP + face remains — need to confirm no lockout scenario.

## Next Smallest Review Section

**Phase A Part 3:** Inspect `app/api/account/password/route.ts` (password change with session revocation), `lib/login-policy.ts`, `lib/login-failure.ts`, `lib/biometric-access-core.ts`, and `app/api/auth/logout/route.ts` to confirm session revocation and account recovery paths that passkey credential removal must integrate with. Then produce `docs/PHASE-4A-REVIEW-PART-3.md` and complete Phase A.
