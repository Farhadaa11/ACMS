# ACMS Phase 4B — Final Owner Decision Sheet

**Status:** OWNER DECISION REQUIRED. Recommendations are technical advice, not authorization. No decision is approved until the owner provides the exact approval sentence for each.  
**Scope:** Read-only review and documentation only. No source code, schema, package, environment, or infrastructure changes made.  
**Standards basis:** W3C WebAuthn Level 3, FIDO2/CTAP2, NIST SP 800-63-4, OWASP Authentication/Session Management/ASVS. Compatibility assumptions: Expo SDK 54 / React Native 0.81.5 for `expo-credential-manager` is UNVERIFIED.

---

## Decision Dependencies

- D-01, D-02, D-04, D-05 must all be approved before Web passkey implementation (Gate G-1).
- D-04 (database migration) is also required for Android (Gate G-3).
- D-03 (Android) is independent of Web; can be deferred without blocking Web passkey development.
- D-06, D-07, D-08, D-09, D-10 are policy decisions that gate flow integration and lifecycle phases but do not block core library or route scaffolding.

---

## D-01: WebAuthn Server Verification Library

**Exact question:** Should ACMS verify WebAuthn attestations/assertions using `@simplewebauthn/server` or a custom `node:crypto`-only implementation?

**Recommended option:** `@simplewebauthn/server`.

**Why safest practical:** Standards-compliant, maintained library handling COSE key parsing, attestation/assertion formats, origin/RP ID validation, and counter management. Reduces risk of cryptographic protocol implementation errors in a security-critical authentication path.

**Alternatives and disadvantages:**
- `node:crypto` only: No supply-chain risk, but custom attestation parsing, COSE key handling, and clientDataJSON/authenticatorData structure parsing must be implemented correctly; higher risk of subtle protocol errors weakening authentication.

**Consequences:**
- Web: Required for registration and authentication route verification.
- Android: Same server library reused for mobile assertion verification.
- API: New verification service module.
- Database: None directly (depends on D-04 for persistence).
- Deployment: New npm dependency in main package.
- Existing users: No impact.

**Requires:** Package installation (`package.json`, `package-lock.json`), new lib module.

**Compatibility assumptions:** `@simplewebauthn/server` version must support WebAuthn Level 3; verify against current npm release at implementation time.

**Exact approval sentence:** "I approve installing `@simplewebauthn/server` as the server-side WebAuthn verification library for ACMS."

---

## D-02: WebAuthn Client Library for Browser

**Exact question:** Should the browser use `@simplewebauthn/browser` or a minimal native `navigator.credentials` bundle?

**Recommended option:** `@simplewebauthn/browser`.

**Why safest practical:** Handles base64url encoding/decoding and browser compatibility shims correctly; reduces client-side encoding errors that could cause verification failures or weaken security.

**Alternatives and disadvantages:**
- Minimal native bundle: No dependency, full control, but more client code to maintain and manual browser compatibility handling increases risk of encoding/origin errors.

**Consequences:**
- Web: Required for registration/authentication ceremonies in browser.
- Android: Not applicable (uses Credential Manager).
- API: None.
- Database: None.
- Deployment: New npm dependency; possible CSP `script-src`/`connect-src` adjustment.
- Existing users: No impact.

**Requires:** Package installation; possible CSP config change.

**Exact approval sentence:** "I approve installing `@simplewebauthn/browser` as the browser-side WebAuthn client library for ACMS."

---

## D-03: Android Credential Manager Native Module

**Exact question:** Should Android passkey support be added via `expo-credential-manager` (with native changes) or deferred?

**Recommended option:** Add `expo-credential-manager` with EAS development build, subject to verified Expo SDK 54 compatibility.

**Why safest practical:** Enables hardware-backed key storage and phishing-resistant authentication on Android, achieving consistent security posture across platforms.

**Alternatives and disadvantages:**
- Defer Android: No native risk or build pipeline changes, but Android users remain on password-based auth with inconsistent security posture across platforms.

**Consequences:**
- Web: None.
- Android: Native module, manifest permissions, build.gradle, EAS dev build, Digital Asset Links, app signing fingerprint.
- API: New mobile webauthn routes (shared verification).
- Database: Depends on D-04.
- Deployment: EAS build profile, `assetlinks.json` hosting.
- Existing users: No impact; Android users gain passkey option if approved.

**Requires:** Package install (`android-app/package.json`), config plugin, `AndroidManifest.xml`, `build.gradle`, EAS build, `assetlinks.json`, app signing fingerprint. **Compatibility with Expo SDK 54 / RN 0.81.5 is UNVERIFIED — must be confirmed before implementation.**

**Deferrable:** Yes — can be deferred without blocking Web passkey development.

**Exact approval sentence:** "I approve adding Android passkey support via `expo-credential-manager` after confirming compatibility with Expo SDK 54 and React Native 0.81.5, including all required native and Digital Asset Links changes."

---

## D-04: Prisma Schema Migration

**Exact question:** Should `WebAuthnCredential` and `WebAuthnChallenge` Prisma models be added?

**Recommended option:** Add both models per architecture doc Section 5.

**Why safest practical:** Persistent credential storage and one-time challenge state are required for passkeys to function; change is additive only (no existing tables modified), zero impact on existing data/sessions, and rollback drops only new tables.

**Alternatives and disadvantages:**
- Defer schema changes: No schema risk, but passkey cannot function (no credential storage, no replay protection).

**Consequences:**
- Web: Required for registration/authentication persistence.
- Android: Required for mobile passkey persistence.
- API: New routes depend on models.
- Database: New tables; backup before migration; rollback tested.
- Deployment: Migration applied dev → staging → prod.
- Existing users: No impact (additive only).

**Requires:** Database migration (`schema.prisma` edit, `prisma migrate`, backup, rollback test).

**Exact approval sentence:** "I approve adding `WebAuthnCredential` and `WebAuthnChallenge` Prisma models and running the migration with a verified backup and tested rollback."

---

## D-05: Environment Variables

**Exact question:** Should `WEBAUTHN_RP_ID`, `WEBAUTHN_RP_NAME`, and `WEBAUTHN_ORIGIN` environment variables be added?

**Recommended option:** Add all three; origin derived from existing `APP_URL`.

**Why safest practical:** Configurable RP ID per environment follows 12-factor practice; avoids baking an incorrect RP ID into code, which would break passkeys and create security risk across environments.

**Alternatives and disadvantages:**
- Hard-code RP ID: No env change, but inflexible and risks wrong RP ID in production.

**Consequences:**
- Web: RP ID/origin used in all ceremonies.
- Android: RP ID must match HTTPS origin; `assetlinks.json` depends on it.
- API: Routes read from `process.env`.
- Database: None.
- Deployment: `.env` (dev) + production secret management.
- Existing users: No impact.

**Requires:** Environment configuration.

**Exact approval sentence:** "I approve adding `WEBAUTHN_RP_ID`, `WEBAUTHN_RP_NAME`, and `WEBAUTHN_ORIGIN` environment variables, with production RP ID set to the registrable domain."

---

## D-06: Passkey MFA Interaction

**Exact question:** Should a registered passkey replace TOTP for staff, or sit alongside it?

**Recommended option:** Sit **alongside** MFA. Passkey does not satisfy `mfaRequirement`.

**Why safest practical:** Defense-in-depth (two factors); no change to existing MFA logic; avoids a single passkey replacing password+TOTP.

**Alternatives and disadvantages:**
- Replace TOTP: Less friction, but requires MFA logic changes, TOTP becomes redundant, and a passkey alone could replace two factors.

**Consequences:**
- Web: `mfaRequirement` still evaluated before/around WebAuthn branch.
- Android: Same policy ordering.
- API: No bypass of MFA.
- Database: No schema change.
- Deployment: None.
- Existing users: Staff with MFA keep TOTP requirement; passkey is additional.

**Requires:** Web/Android flow integration (policy ordering).

**Exact approval sentence:** "I approve that passkey sits alongside MFA and does not satisfy `mfaRequirement` for staff accounts."

---

## D-07: Face Policy Interaction

**Exact question:** Should a verified passkey satisfy `FACE_LOGIN_MODE`, or is face still required after passkey success?

**Recommended option:** WebAuthn does **not** replace face verification. Face still required when `FACE_LOGIN_MODE=required`.

**Why safest practical:** Preserves ACMS liveness/PAD and identity binding; passkey user verification is cryptographic, not biometric identity matching.

**Alternatives and disadvantages:**
- WebAuthn replaces face: Less friction, but removes ACMS liveness/PAD from login; passkey UV ≠ face match.

**Consequences:**
- Web: `faceRequirement` still evaluated after WebAuthn success.
- Android: Same.
- API: No bypass of face.
- Database: None.
- Deployment: None.
- Existing users: Face requirement unchanged.

**Requires:** Web/Android flow integration.

**Exact approval sentence:** "I approve that WebAuthn does not satisfy `FACE_LOGIN_MODE` and face verification remains required per existing policy."

---

## D-08: Last-Factor Protection

**Exact question:** Should removal of the last remaining authentication factor be blocked or allowed with warning?

**Recommended option:** Block removal of the last remaining factor.

**Why safest practical:** Prevents accidental lockout; guarantees at least one usable factor remains (password, verified OTP contact, MFA, face profile, or non-revoked passkey).

**Alternatives and disadvantages:**
- Allow with warning: More user autonomy, but risks lockout if other factors are lost.

**Consequences:**
- Web: Removal endpoint checks factor count.
- Android: Same.
- API: New account lifecycle routes.
- Database: Factor count logic.
- Deployment: None.
- Existing users: Removal gated by factor count; no account lockout from passkey removal.

**Requires:** Database logic + Web/Android account routes.

**Exact approval sentence:** "I approve blocking removal of a passkey when it would leave the user with zero authentication factors."

---

## D-09: Password Recovery and Passkeys

**Exact question:** After password recovery, should passkeys be left valid (flagged for re-verification) or invalidated entirely?

**Recommended option:** Leave passkeys valid but flag for re-verification/step-up.

**Why safest practical:** Avoids disrupting legitimate users when password compromise did not include passkey registration; documents residual risk (G7) that an attacker who registered a passkey before compromise retains access.

**Alternatives and disadvantages:**
- Invalidate all passkeys: Stronger post-recovery security, but legitimate user loses all passkeys and must re-register (higher friction).

**Consequences:**
- Web: Password recovery keeps passkeys; next passkey use triggers step-up/re-enrollment prompt.
- Android: Same.
- API: Recovery flow changes.
- Database: Credential flagging.
- Deployment: None.
- Existing users: Accounts undergoing recovery keep passkeys but face step-up.

**Requires:** Web/Android recovery flow + database.

**Exact approval sentence:** "I approve that password recovery leaves passkeys valid but flags them for re-verification/step-up, documenting the residual G7 risk, rather than invalidating all passkeys."

---

## D-10: Challenge TTL

**Exact question:** Should WebAuthn challenge TTL align with face challenge (5 minutes) or use a shorter 1-3 minute TTL?

**Recommended option:** Align with face challenge TTL: 5 minutes.

**Why safest practical:** Consistent with existing challenge pattern and simpler configuration; challenge is single-use, bound to user/origin/RP ID, with atomic consumption and replay prevention.

**Alternatives and disadvantages:**
- 1-3 minutes: Shorter attack window and WebAuthn best practice, but diverges from face pattern and may cause UX issues on slow networks.

**Consequences:**
- Web: Challenge `expiresAt` set to 5 minutes.
- Android: Same.
- API: Challenge issuance.
- Database: `WebAuthnChallenge.expiresAt` index.
- Deployment: None.
- Existing users: No impact.

**Requires:** Web/Android challenge issuance logic.

**Exact approval sentence:** "I approve a 5-minute WebAuthn challenge TTL aligned with `FACE_TTL_MS`."

---

## Security Invariants (Non-Negotiable, Not Subject to Approval)

- Passkeys never bypass mandatory MFA or face verification.
- No private keys or biometric templates stored on ACMS servers; only public-key credential material and non-biometric metadata.
- Existing password, MFA, face-verification, recovery, and session behavior preserved.
- Last-factor protection not weakened.
- Account recovery not weakened; G7 residual risk documented if D-09 approved as recommended.

---

## Summary

| ID | Decision | Recommended | Deferrable? |
|----|----------|-------------|-------------|
| D-01 | Server library | `@simplewebauthn/server` | No (blocks Web) |
| D-02 | Client library | `@simplewebauthn/browser` | No (blocks Web) |
| D-03 | Android Credential Manager | Add with verified compat | Yes |
| D-04 | DB migration | Add two models | No (blocks all) |
| D-05 | Env vars | Add 3 vars | No (blocks Web) |
| D-06 | MFA interaction | Alongside | No (blocks flow integration) |
| D-07 | Face interaction | Face still required | No (blocks flow integration) |
| D-08 | Last-factor protection | Block removal | No (blocks lifecycle) |
| D-09 | Recovery & passkeys | Leave valid + flag | No (blocks lifecycle) |
| D-10 | Challenge TTL | 5 minutes | No (blocks ceremonies) |

No source code, schema, package, environment, or infrastructure was changed. Implementation must not begin until the owner provides the exact approval sentence for each decision. Stop and wait for explicit owner approval.
