# ACMS Phase 4B — Owner Decision Summary

**Status:** OWNER DECISION REQUIRED. Recommendations are technical advice, not authorization. Silence is not approval.  
**Scope:** Read-only documentation only. No source code, schema, package, environment, or infrastructure changes.

---

## D-01: WebAuthn Server Verification Library
- **Recommended:** Install `@simplewebauthn/server`.
- **Security reason (plain):** A maintained, standards-compliant library handles WebAuthn signature checks and credential formats correctly, reducing the risk of a custom crypto bug that could let attackers in.
- **Scope:** REQUIRED FOR WEB (and Android, shared).
- **Approval required:** Package install (`package.json` + lockfile), new lib module.
- **Exact approval sentence:** "I approve installing `@simplewebauthn/server` as the server-side WebAuthn verification library for ACMS."

## D-02: WebAuthn Client Library (Browser)
- **Recommended:** Install `@simplewebauthn/browser`.
- **Security reason (plain):** Handles browser encoding/decoding and compatibility correctly, preventing client-side mistakes that could break or weaken passkey checks.
- **Scope:** REQUIRED FOR WEB.
- **Approval required:** Package install; possible CSP adjustment.
- **Exact approval sentence:** "I approve installing `@simplewebauthn/browser` as the browser-side WebAuthn client library for ACMS."

## D-03: Android Credential Manager Native Module
- **Recommended:** Add `expo-credential-manager` with EAS dev build, pending verified Expo SDK 54 compatibility.
- **Security reason (plain):** Enables hardware-backed, phishing-resistant passkeys on Android for a consistent security posture; deferral keeps Android on weaker password auth.
- **Scope:** REQUIRED FOR ANDROID (deferrable).
- **Approval required:** Package install, native manifest/build.gradle, config plugin, EAS build, Digital Asset Links, app signing fingerprint. Compatibility with Expo SDK 54/RN 0.81.5 UNVERIFIED.
- **Exact approval sentence:** "I approve adding Android passkey support via `expo-credential-manager` after confirming compatibility with Expo SDK 54 and React Native 0.81.5, including all required native and Digital Asset Links changes."

## D-04: Prisma Schema Migration
- **Recommended:** Add `WebAuthnCredential` and `WebAuthnChallenge` models.
- **Security reason (plain):** Passkeys need stored credentials and one-time challenges for replay protection; change is additive, so existing accounts and sessions are untouched.
- **Scope:** REQUIRED FOR WEB (and Android).
- **Approval required:** Database migration with backup and tested rollback.
- **Exact approval sentence:** "I approve adding `WebAuthnCredential` and `WebAuthnChallenge` Prisma models and running the migration with a verified backup and tested rollback."

## D-05: Environment Variables
- **Recommended:** Add `WEBAUTHN_RP_ID`, `WEBAUTHN_RP_NAME`, `WEBAUTHN_ORIGIN`.
- **Security reason (plain):** Configuring the relying-party domain per environment prevents a wrong domain from being baked into code, which would break passkeys and risk security.
- **Scope:** REQUIRED FOR WEB (and Android).
- **Approval required:** Environment configuration (`.env` + production secrets).
- **Exact approval sentence:** "I approve adding `WEBAUTHN_RP_ID`, `WEBAUTHN_RP_NAME`, and `WEBAUTHN_ORIGIN` environment variables, with production RP ID set to the registrable domain."

## D-06: Passkey MFA Interaction
- **Recommended:** Passkey sits alongside MFA; does not satisfy `mfaRequirement`.
- **Security reason (plain):** Keeps two factors for staff instead of letting one passkey replace password+TOTP, preserving defense-in-depth.
- **Scope:** REQUIRED FOR WEB (and Android).
- **Approval required:** Flow integration (policy ordering); no package/migration.
- **Exact approval sentence:** "I approve that passkey sits alongside MFA and does not satisfy `mfaRequirement` for staff accounts."

## D-07: Face Policy Interaction
- **Recommended:** WebAuthn does not replace face verification; face still required when `FACE_LOGIN_MODE=required`.
- **Security reason (plain):** Passkey proves key possession, not identity; keeping ACMS face matching/liveness preserves identity assurance.
- **Scope:** REQUIRED FOR WEB (and Android).
- **Approval required:** Flow integration; no package/migration.
- **Exact approval sentence:** "I approve that WebAuthn does not satisfy `FACE_LOGIN_MODE` and face verification remains required per existing policy."

## D-08: Last-Factor Protection
- **Recommended:** Block removal of the last remaining authentication factor.
- **Security reason (plain):** Prevents users from accidentally locking themselves out by removing their only passkey.
- **Scope:** REQUIRED FOR WEB (and Android).
- **Approval required:** Account lifecycle routes + factor-count logic.
- **Exact approval sentence:** "I approve blocking removal of a passkey when it would leave the user with zero authentication factors."

## D-09: Password Recovery and Passkeys
- **Recommended:** Leave passkeys valid after recovery but flag for re-verification/step-up.
- **Security reason (plain):** Avoids disrupting legitimate users; documents residual risk that an attacker who registered a passkey before compromise keeps access (G7).
- **Scope:** REQUIRED FOR WEB (and Android).
- **Approval required:** Recovery flow changes + credential flagging.
- **Exact approval sentence:** "I approve that password recovery leaves passkeys valid but flags them for re-verification/step-up, documenting the residual G7 risk, rather than invalidating all passkeys."

## D-10: Challenge TTL
- **Recommended:** 5 minutes, aligned with `FACE_TTL_MS`.
- **Security reason (plain):** Consistent with existing challenge expiry; challenge is single-use and bound to user/origin/RP ID, limiting replay risk.
- **Scope:** REQUIRED FOR WEB (and Android).
- **Approval required:** Challenge issuance logic; no package/migration.
- **Exact approval sentence:** "I approve a 5-minute WebAuthn challenge TTL aligned with `FACE_TTL_MS`."

---

## Summary Table

| Decision ID | Recommended Option | Approval Required | Can Be Deferred? |
|-------------|-------------------|-------------------|------------------|
| D-01 | `@simplewebauthn/server` | Package + lib module | No |
| D-02 | `@simplewebauthn/browser` | Package + possible CSP | No |
| D-03 | `expo-credential-manager` (compat verified) | Package + native + infra | Yes |
| D-04 | Add `WebAuthnCredential` + `WebAuthnChallenge` models | DB migration + backup/rollback | No |
| D-05 | `WEBAUTHN_RP_ID`, `WEBAUTHN_RP_NAME`, `WEBAUTHN_ORIGIN` | Environment config | No |
| D-06 | Alongside MFA (not satisfying `mfaRequirement`) | Flow integration | No |
| D-07 | Face still required | Flow integration | No |
| D-08 | Block last-factor removal | Lifecycle routes | No |
| D-09 | Leave valid + flag re-verification | Recovery flow | No |
| D-10 | 5-minute TTL | Challenge logic | No |

---

## Unresolved Security Questions
1. `expo-credential-manager` compatibility with Expo SDK 54 / React Native 0.81.5 is UNVERIFIED — must be confirmed before D-03 can proceed.
2. Production `WEBAUTHN_RP_ID` value (registrable domain) is not yet determined (D-05).
3. Whether D-09's residual G7 risk (passkey persists after password recovery) is acceptable to the owner, or whether full invalidation is preferred.

No source code, schema, package, environment, or infrastructure was changed. Implementation must not begin until the owner provides the exact approval sentence for each decision. Stop and wait for explicit owner approval.
