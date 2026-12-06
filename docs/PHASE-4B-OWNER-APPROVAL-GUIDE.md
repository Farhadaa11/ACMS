# ACMS Phase 4B — Owner Approval Guide

**Status:** OWNER DECISION REQUIRED — no implementation may begin until all 10 decisions are approved.  
**Scope:** Concise per-decision approval report for project owner. Design only. No source code, schema, package, environment, or infrastructure changes.

---

## D-01: WebAuthn Server Verification Library

1. **Title:** WebAuthn server verification library.
2. **Simple language:** The server needs a component that checks passkey signatures, parses credential formats, and validates origins/RP IDs. Either use a maintained library or build it from Node's crypto primitives.
3. **Recommended option:** Install `@simplewebauthn/server`.
4. **Why safest for ACMS:** Standards-compliant, maintained, handles COSE key parsing, attestation/assertion formats, and counter management; reduces risk of cryptographic implementation errors in a security-critical path.
5. **Alternatives and disadvantages:** `node:crypto` only — no new dependency, but custom attestation/COSE parsing raises risk of protocol implementation errors.
6. **Cost/operational impact:** New npm dependency to audit and update; adds supply-chain risk.
7. **Requires:** Package install (`package.json` + `package-lock.json`), new lib module (`lib/webauthn/core.ts`).
8. **Affects accounts:** Neither citizen nor staff accounts directly; enables future passkey registration.
9. **Exact approval needed:** Approve installing `@simplewebauthn/server` as the server-side WebAuthn verification library.

---

## D-02: WebAuthn Client Library for Browser

1. **Title:** WebAuthn client library for browser.
2. **Simple language:** The browser needs code to talk to `navigator.credentials` and encode/decode options. Either use a maintained library or a minimal native bundle.
3. **Recommended option:** Install `@simplewebauthn/browser`.
4. **Why safest for ACMS:** Standard-compliant, handles base64url encoding and browser compatibility shims; reduces client-side encoding errors that could weaken security.
5. **Alternatives and disadvantages:** Minimal native bundle — no dependency, but more client code to maintain and manual browser compatibility handling.
6. **Cost/operational impact:** New npm dependency; possible CSP `script-src`/`connect-src` adjustment if CDN-loaded.
7. **Requires:** Package install (`package.json`); possible CSP config change.
8. **Affects accounts:** Neither directly.
9. **Exact approval needed:** Approve installing `@simplewebauthn/browser` as the browser-side WebAuthn client library.

---

## D-03: Android Credential Manager Native Module

1. **Title:** Android Credential Manager native module.
2. **Simple language:** Android passkeys require a native module, manifest/build changes, Digital Asset Links, and an EAS dev build. Alternatively, defer Android passkeys entirely.
3. **Recommended option:** Add `expo-credential-manager` with EAS development build, manifest/build.gradle changes, and Digital Asset Links setup.
4. **Why safest for ACMS:** Enables hardware-backed key storage on Android, phishing-resistant auth on mobile; consistent security posture across platforms.
5. **Alternatives and disadvantages:** Defer Android — no native changes or risk, but Android users remain on password-based auth with inconsistent security posture.
6. **Cost/operational impact:** Native module approval, EAS dev build pipeline, app signing certificate fingerprint, `assetlinks.json` hosting, ongoing native maintenance.
7. **Requires:** Package install (`android-app/package.json`), config plugin, `AndroidManifest.xml`, `build.gradle`, EAS build profile, `assetlinks.json` hosting, app signing fingerprint. **Compatibility with Expo SDK 54 / RN 0.81.5 is UNVERIFIED and must be confirmed before approval.**
8. **Affects accounts:** Neither directly; enables Android passkey option.
9. **Exact approval needed:** Approve (a) Android passkey support via `expo-credential-manager`, and (b) verification of Expo SDK 54 compatibility before implementation.

---

## D-04: Prisma Schema Migration

1. **Title:** Prisma schema migration (WebAuthnCredential + WebAuthnChallenge models).
2. **Simple language:** Two new database tables are needed to store passkey credentials and one-time challenges. Existing tables are untouched.
3. **Recommended option:** Add `WebAuthnCredential` (1:many from User) and `WebAuthnChallenge` models per architecture doc Section 5.
4. **Why safest for ACMS:** Persistent credential storage and replay protection via challenges are required for passkeys to function; additive-only change means zero impact on existing data/sessions; rollback drops only new tables.
5. **Alternatives and disadvantages:** Defer schema changes — no schema risk, but passkey cannot function (no credential storage, no challenge state).
6. **Cost/operational impact:** Full DB backup before migration; rollback SQL generated and tested; migration applied dev → staging → prod.
7. **Requires:** Database migration (`prisma/schema.prisma` edit, `prisma migrate` execution, backup, rollback test).
8. **Affects accounts:** No existing citizen or staff accounts affected (additive only).
9. **Exact approval needed:** Approve adding `WebAuthnCredential` and `WebAuthnChallenge` models and running the migration (with backup and tested rollback).

---

## D-05: Environment Variables

1. **Title:** WebAuthn environment variables.
2. **Simple language:** Three env vars configure the relying party identity (domain, name, origin) per environment. Alternatively hard-code the RP ID.
3. **Recommended option:** Add `WEBAUTHN_RP_ID`, `WEBAUTHN_RP_NAME`, `WEBAUTHN_ORIGIN` (origin derived from existing `APP_URL`).
4. **Why safest for ACMS:** Configurable RP ID per environment follows 12-factor practice; avoids baking a wrong RP ID into code, which would break passkeys across environments and create a security risk.
5. **Alternatives and disadvantages:** Hard-code RP ID — no env change, but inflexible and risks wrong RP ID in production/staging/dev.
6. **Cost/operational impact:** `.env` update (dev) and production secret management update.
7. **Requires:** Environment configuration (`.env` + production secrets).
8. **Affects accounts:** Neither directly.
9. **Exact approval needed:** Approve adding `WEBAUTHN_RP_ID`, `WEBAUTHN_RP_NAME`, `WEBAUTHN_ORIGIN` env vars, with production value set to the registrable domain (not localhost/IP).

---

## D-06: Passkey MFA Interaction

1. **Title:** Passkey interaction with MFA (TOTP).
2. **Simple language:** Should a passkey replace TOTP for staff, or sit alongside it as an extra factor?
3. **Recommended option:** Passkey sits **alongside** MFA. Staff with `mfaEnabledAt` must complete both passkey (if registered) and TOTP per policy ordering. Passkey does not satisfy `mfaRequirement`.
4. **Why safest for ACMS:** Defense-in-depth (two factors); no change to existing MFA logic; avoids single-factor replacement of password+TOTP.
5. **Alternatives and disadvantages:** Passkey replaces TOTP — less friction, but requires MFA logic changes, TOTP becomes redundant, and a passkey alone replaces two factors if password also removed.
6. **Cost/operational impact:** More friction for staff users; no logic changes required.
7. **Requires:** Web/Android flow integration (policy ordering in `afterFactors`).
8. **Affects accounts:** Staff accounts with MFA enabled retain TOTP requirement.
9. **Exact approval needed:** Approve that passkey does NOT satisfy `mfaRequirement` and sits alongside TOTP for staff.

---

## D-07: Face Policy Interaction

1. **Title:** Passkey interaction with face verification.
2. **Simple language:** Should a verified passkey substitute for ACMS face identity matching, or is face still required after passkey success?
3. **Recommended option:** WebAuthn does **not** replace face verification. `FACE_LOGIN_MODE=required` still requires face after passkey success. Passkey is an additional factor, not a substitute for ACMS face identity matching.
4. **Why safest for ACMS:** Preserves ACMS liveness/PAD and identity binding; passkey user verification is cryptographic, not biometric identity matching, so losing face match would weaken identity assurance.
5. **Alternatives and disadvantages:** WebAuthn replaces face — less friction, but removes ACMS liveness/PAD guarantees from login; passkey UV ≠ face match.
6. **Cost/operational impact:** More friction (face + passkey) but no loss of existing identity controls.
7. **Requires:** Web/Android flow integration.
8. **Affects accounts:** All accounts subject to `FACE_LOGIN_MODE` retain face requirement.
9. **Exact approval needed:** Approve that WebAuthn does not satisfy `FACE_LOGIN_MODE` and face remains required per existing policy.

---

## D-08: Last-Factor Protection

1. **Title:** Last-authentication-factor protection.
2. **Simple language:** When removing a passkey, should the system block removal if it would leave the user with zero authentication factors?
3. **Recommended option:** Block removal of the last remaining authentication factor. A user must retain at least one of: password, verified OTP contact, MFA, face profile, or non-revoked passkey.
4. **Why safest for ACMS:** Prevents accidental lockout; guarantees at least one usable factor remains.
5. **Alternatives and disadvantages:** Allow removal with warning — more user autonomy, but risks lockout if other factors are lost.
6. **Cost/operational impact:** More restrictive UX; may frustrate users wanting to remove all passkeys.
7. **Requires:** Database logic + Web/Android account routes.
8. **Affects accounts:** All accounts (passkey removal gated by factor count).
9. **Exact approval needed:** Approve blocking removal of a passkey when it would leave the user with zero authentication factors.

---

## D-09: Password Recovery and Passkeys

1. **Title:** Password recovery and passkey validity.
2. **Simple language:** After a password reset, should existing passkeys stay valid (flagged for re-verification) or be invalidated entirely?
3. **Recommended option:** Leave passkeys valid after password recovery but flag for re-verification. Password recovery resets password, revokes mobile sessions, bumps `sessionVersion` (existing behavior) but does not touch passkey credentials; on next login, passkey use triggers step-up or re-enrollment prompt.
4. **Why safest for ACMS:** Avoids disrupting legitimate users when password compromise did not include passkey registration; documented residual risk (G7) that an attacker who registered a passkey before compromise retains access.
5. **Alternatives and disadvantages:** Invalidate all passkeys on recovery — stronger post-recovery security, but legitimate user loses all passkeys and must re-register (higher friction).
6. **Cost/operational impact:** Requires re-verification prompt/step-up logic on next passkey use.
7. **Requires:** Web/Android recovery flow + database (credential flagging).
8. **Affects accounts:** Accounts undergoing password recovery.
9. **Exact approval needed:** Approve that password recovery leaves passkeys valid but flags them for re-verification/step-up (documenting residual G7 risk), rather than invalidating all passkeys.

---

## D-10: Challenge TTL

1. **Title:** WebAuthn challenge expiration (TTL).
2. **Simple language:** How long should a passkey challenge remain valid before expiring — align with existing 5-minute face challenge TTL, or use a shorter 1-3 minute WebAuthn-specific TTL?
3. **Recommended option:** Align with face challenge TTL: **5 minutes** (`FACE_TTL_MS=5min`).
4. **Why safest for ACMS:** Consistent with existing challenge pattern and simpler configuration; acceptable given challenge is single-use and bound to user/origin/RP ID.
5. **Alternatives and disadvantages:** 1-3 minutes — shorter attack window and WebAuthn best practice, but diverges from face pattern and may cause UX issues on slow networks.
6. **Cost/operational impact:** None beyond config; challenges auto-expire.
7. **Requires:** Web/Android challenge issuance logic (TTL constant).
8. **Affects accounts:** Neither directly.
9. **Exact approval needed:** Approve 5-minute WebAuthn challenge TTL aligned with `FACE_TTL_MS`.

---

## Summary of Approval Gates

| Gate | Decisions | Phase | Blocker if not approved |
|------|-----------|-------|------------------------|
| G-1 | D-01, D-02, D-04, D-05 | C | Web passkey implementation |
| G-2 | D-03 | D | Android passkey implementation |
| G-3 | D-04 | E | Database migration |
| G-4 | D-06, D-07, D-08, D-09, D-10 | C/D | Policy finalization |

No source code, schema, package, environment, or infrastructure was changed. Implementation must not begin until owner approvals above are obtained. Stop and wait for owner decisions.
