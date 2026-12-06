# ACMS Phase 4B — Security Decisions

**Status:** DESIGN DECISIONS (pre-implementation).  
**Scope:** All passkey/WebAuthn security decisions requiring owner approval, with recommended options, alternatives, trade-offs, and dependency impact.  
**Constraints:** Design only. No source code, schema, package, environment, or infrastructure changes.

---

## Decision Register

Each decision is marked `OWNER_APPROVAL_REQUIRED` until explicitly approved. The project owner must decide security policy; this document does not decide on behalf of the owner.

---

## D-01: WebAuthn Server Verification Library

**Status:** OWNER_APPROVAL_REQUIRED  
**Affects:** Database, Web, Environment  
**Phase:** C (Web implementation)

### Recommended option
Install `@simplewebauthn/server` — maintained, standards-compliant WebAuthn server library that handles attestation/assertion verification, COSE key parsing, counter management, and origin/RP ID validation.

### Alternative option
Implement WebAuthn verification using only `node:crypto` standard library (`crypto.verify`, `crypto.subtle` equivalents). Phase 4 constraints permit `node:crypto` but prohibit custom cryptographic algorithms.

### Trade-offs

| Option | Pros | Cons |
|--------|------|------|
| `@simplewebauthn/server` | Standards-compliant, maintained, handles COSE/attestation formats, less custom code risk | Requires package install approval; new dependency to audit and update |
| `node:crypto` only | No new dependency, Phase 4-compliant without approval | Custom attestation parsing, COSE key handling, and format support must be implemented correctly; higher risk of implementation errors |

### Security implications
- `@simplewebauthn/server`: Reduces risk of cryptographic implementation errors but introduces supply-chain dependency risk
- `node:crypto`: No supply-chain risk but higher risk of incorrect WebAuthn protocol implementation (attestation formats, clientDataJSON parsing, authenticatorData structure)

### Required if approved
- `package.json` (main) dependency addition
- `package-lock.json` update
- New lib module (e.g., `lib/webauthn/core.ts`)

---

## D-02: WebAuthn Client Library for Browser

**Status:** OWNER_APPROVAL_REQUIRED  
**Affects:** Web, Environment  
**Phase:** C (Web implementation)

### Recommended option
Install `@simplewebauthn/browser` — maintained client library for `navigator.credentials.create()`/`get()` wrapper, option encoding/decoding, and browser compatibility.

### Alternative option
Bundle a minimal client implementation using native `navigator.credentials` API directly, without external library.

### Trade-offs

| Option | Pros | Cons |
|--------|------|------|
| `@simplewebauthn/browser` | Standard-compliant, handles base64url encoding, browser compatibility shims | Requires package install approval; CSP may need adjustment if loaded from CDN |
| Minimal native bundle | No new dependency, full control over client code | More client code to maintain, browser compatibility handled manually |

### Security implications
- `@simplewebauthn/browser`: Reduces client-side encoding errors but introduces dependency
- Minimal bundle: No dependency risk but client implementation errors could weaken security

### Required if approved
- `package.json` (main) dependency addition
- Possible CSP `script-src`/`connect-src` adjustment if CDN-loaded

---

## D-03: Android Credential Manager Native Module

**Status:** OWNER_APPROVAL_REQUIRED  
**Affects:** Android, Infrastructure, Environment  
**Phase:** D (Android implementation)

### Recommended option
Add `expo-credential-manager` native module with EAS development build, `AndroidManifest.xml` changes, `build.gradle` configuration, and Digital Asset Links setup.

### Alternative option
Defer Android passkey support. Android users continue with password + OTP + face authentication. Web passkey support proceeds independently.

### Trade-offs

| Option | Pros | Cons |
|--------|------|------|
| Add `expo-credential-manager` | Native Android passkey support via Credential Manager, phishing-resistant auth on Android | Requires native module approval, development build (not Expo Go), `AndroidManifest.xml`/`build.gradle` changes, Digital Asset Links, Expo SDK 54 compatibility unverified |
| Defer Android | No native changes, faster web rollout, lower risk | Android users lack passkey option; inconsistent security posture across platforms |

### Security implications
- `expo-credential-manager`: Enables hardware-backed key storage on Android but requires native code review and build pipeline changes
- Defer: No new native attack surface but Android remains on password-based auth

### Required if approved
- `android-app/package.json` dependency
- `app.json`/`app.config.js` config plugin
- `AndroidManifest.xml` permissions and service
- `build.gradle` dependency
- EAS build profile for development
- `assetlinks.json` hosting
- App signing certificate fingerprint

### Compatibility note
`expo-credential-manager` compatibility with Expo SDK 54 / React Native 0.81.5 is **UNVERIFIED**. Must be confirmed before approval.

---

## D-04: Prisma Schema Migration

**Status:** OWNER_APPROVAL_REQUIRED  
**Affects:** Database  
**Phase:** E (Database migration)

### Recommended option
Add `WebAuthnCredential` (1:many from `User`) and `WebAuthnChallenge` models as specified in `PHASE-4B-PASSKEY-SYSTEM-ARCHITECTURE.md` Section 5.

### Alternative option
Defer schema changes; implement passkey verification without persistent credential storage (not recommended — credentials cannot be registered or reused across sessions).

### Trade-offs

| Option | Pros | Cons |
|--------|------|------|
| Add models | Persistent credential storage, multi-credential support, replay protection via challenges | Requires migration approval, backup before migration, rollback testing |
| Defer | No schema risk | Passkey cannot function (no credential storage, no challenge state) |

### Required if approved
- `prisma/schema.prisma` edit
- `prisma migrate` execution
- Backup before migration
- Rollback plan tested

---

## D-05: Environment Variables

**Status:** OWNER_APPROVAL_REQUIRED  
**Affects:** Environment  
**Phase:** C (Web implementation)

### Recommended option
Add `WEBAUTHN_RP_ID`, `WEBAUTHN_RP_NAME`, `WEBAUTHN_ORIGIN` environment variables.

- `WEBAUTHN_RP_ID`: Registrable domain in production (e.g., `acms.example.com`), `localhost` in development
- `WEBAUTHN_RP_NAME`: Human-readable relying party name (e.g., "ACMS")
- `WEBAUTHN_ORIGIN`: Derived from `APP_URL` (already configured as `http://localhost:3000`)

### Trade-offs

| Option | Pros | Cons |
|--------|------|------|
| Add env vars | Configurable RP ID per environment, follows 12-factor app practice | Requires secret/env change approval |
| Hard-code RP ID | No env change | Inflexible, production/staging/dev divergence, security risk if wrong RP ID baked in |

### Required if approved
- `.env` update (development)
- Production secret management update
- Code reads from `process.env`

---

## D-06: Passkey MFA Interaction

**Status:** OWNER_APPROVAL_REQUIRED  
**Affects:** Web, Android, Database  
**Phase:** C/D (implementation)

### Recommended option
Passkey sits **alongside** MFA (TOTP). Staff with `mfaEnabledAt` must complete both passkey (if registered) and TOTP per policy ordering. Passkey does not satisfy `mfaRequirement` (`lib/mfa.ts:30-34`).

### Alternative option
Passkey **replaces** TOTP for staff. A registered passkey satisfies MFA requirement; `mfaEnabledAt` logic extended or replaced by `webauthnEnabled` check.

### Trade-offs

| Option | Pros | Cons |
|--------|------|------|
| Alongside | Defense-in-depth (two factors), no change to existing MFA logic | More friction for staff users |
| Replaces TOTP | Less friction, passkey is stronger than TOTP | Requires MFA logic changes, TOTP becomes redundant for passkey users, migration complexity |

### Security implications
- Alongside: Stronger assurance but higher friction may lead to user resistance
- Replaces: Better UX but single factor (passkey) replaces two factors (password + TOTP) if password also removed

---

## D-07: Face Policy Interaction

**Status:** OWNER_APPROVAL_REQUIRED  
**Affects:** Web, Android  
**Phase:** C/D (implementation)

### Recommended option
WebAuthn **does not replace** face verification. `FACE_LOGIN_MODE=required` still requires face after passkey success. Passkey is an additional factor, not a substitute for ACMS face identity matching.

### Alternative option
WebAuthn **satisfies** face requirement when `FACE_LOGIN_MODE=optional` or `required`. A verified passkey assertion substitutes for face match.

### Trade-offs

| Option | Pros | Cons |
|--------|------|------|
| Face still required | Defense-in-depth, ACMS face match provides identity binding separate from key possession | More friction, face and passkey are different security properties |
| WebAuthn replaces face | Less friction, passkey is phishing-resistant | Loses ACMS face identity binding and liveness/PAD guarantees; passkey UV ≠ face match |

### Security implications
- Face still required: Maintains existing face-based identity verification; passkey adds key possession
- WebAuthn replaces face: Removes ACMS liveness and presentation-attack detection from login flow; passkey user verification is cryptographic but not biometric identity matching

### Design note (from Phase A Part 2, Section 4.2)
Face challenges and WebAuthn challenges are cryptographically and protocol-incompatible — separate challenge storage required regardless of this decision.

---

## D-08: Last-Factor Protection

**Status:** OWNER_APPROVAL_REQUIRED  
**Affects:** Web, Android, Database  
**Phase:** C/D (implementation)

### Recommended option
**Block removal** of the last remaining authentication factor. A user must retain at least one of: password, verified OTP contact, MFA, face profile, or non-revoked passkey. Removal of final passkey blocked unless another factor exists.

### Alternative option
**Allow removal with warning.** User can remove their only passkey but receives warning and email/SMS notification. Recovery via password + OTP + face remains available.

### Trade-offs

| Option | Pros | Cons |
|--------|------|------|
| Block removal | Prevents accidental lockout, guarantees at least one factor | More restrictive, may frustrate users who want to remove all passkeys |
| Allow with warning | User autonomy, recovery paths exist | Risk of lockout if user removes passkey and loses access to other factors |

### Security implications
- Block: Stronger account availability guarantee
- Allow: Respects user choice but requires robust recovery (password + OTP + face must all work)

---

## D-09: Password Recovery and Passkeys

**Status:** OWNER_APPROVAL_REQUIRED  
**Affects:** Web, Android, Database  
**Phase:** C (Web implementation)

### Recommended option
**Leave passkeys valid** after password recovery but **flag for re-verification**. Password recovery resets password + revokes mobile sessions + bumps `sessionVersion` (existing behavior at `app/api/auth/password-recovery/reset/route.ts:27-28`) but does not touch passkey credentials. On next login, passkey use triggers step-up or re-enrollment prompt.

### Alternative option
**Invalidate all passkeys** on password recovery. Remove or revoke all `WebAuthnCredential` rows for the user during recovery reset.

### Trade-offs

| Option | Pros | Cons |
|--------|------|------|
| Leave valid + flag | No disruption if password compromise didn't include passkey registration; user can continue | Attacker who registered passkey before compromise retains access (Phase A gap G7) |
| Invalidate all | Attacker passkey removed on recovery | Legitimate user loses all passkeys on password recovery; must re-register; more friction |

### Security implications
- Leave valid: Documented risk (G7) — passkey persists after password reset
- Invalidate: Stronger post-recovery security but higher user friction

---

## D-10: Challenge TTL

**Status:** OWNER_APPROVAL_REQUIRED (minor)  
**Affects:** Web, Android  
**Phase:** C (Web implementation)

### Recommended option
Align with face challenge TTL: **5 minutes** (`FACE_TTL_MS=5min` at `lib/face/challenge-session.ts:10`).

### Alternative option
Shorter TTL: **1-3 minutes** for WebAuthn challenges (typical WebAuthn recommendation).

### Trade-offs

| Option | Pros | Cons |
|--------|------|------|
| 5 minutes (align with face) | Consistent with existing challenge pattern, simpler configuration | Longer window for challenge reuse attacks |
| 1-3 minutes | Shorter attack window, WebAuthn best practice | Different from face pattern, may cause UX issues on slow networks |

---

## Summary of Approval Gates

| Gate | Decision(s) | Phase | Blocker if not approved |
|------|-------------|-------|------------------------|
| G-1 | D-01, D-02, D-04, D-05 | C | Web passkey implementation |
| G-2 | D-03 | D | Android passkey implementation |
| G-3 | D-04 | E | Database migration |
| G-4 | D-06, D-07, D-08, D-09, D-10 | C/D | Policy finalization |

**Final status: READY_FOR_OWNER_REVIEW**

No source code, schema, package, environment, or infrastructure was changed. No unapproved dependency was installed. Implementation must not begin until owner approvals above are obtained.
