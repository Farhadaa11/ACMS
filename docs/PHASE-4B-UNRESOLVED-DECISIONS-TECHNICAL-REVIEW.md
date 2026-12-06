# ACMS Phase 4B — Unresolved Decisions Technical Review

**Status:** READ-ONLY technical review. Recommendations are not approvals.  
**Scope:** Investigation only. No source code, schema, package, environment, native Android, or infrastructure changes.

---

## D-03: Expo SDK 54 Compatibility for Android Credential Manager

### Evidence and source references
- `android-app/package.json`: `expo: ~54.0.0`, `react-native: 0.81.5`, `expo-build-properties: ~1.0.9`, `newArchEnabled: true` (app.json).
- `android-app/app.json`: managed Expo CNG workflow with config plugins; package `af.gov.acms.mobile`; `usesCleartextTraffic: false`.
- npm package `expo-credential-manager` (published 2026-02-11, v0.15.0 per npm listing): peer deps `expo >=50.0.0`, `expo-modules-core >=1.11.0`, `react >=18.0.0`; Android API 21+ for passkeys (requires Google Play Services on older devices); requires dev build (not Expo Go); Digital Asset Links required; backend must provide WebAuthn JSON.
- Comparable modules: `@lobehub/expo-better-auth-passkey` explicitly supports Expo SDK 54 (and 55); Clerk `@clerk/expo-passkeys` peer dep `expo >=53 <57` includes SDK 54; Android min API 28 for that library's passkey path.
- AndroidX `androidx.credentials` latest stable 1.6.0 (release 2026-07-29), alpha 1.7.0-alpha03.

### Recommended option
Proceed with Android passkey support using an Expo module wrapping Android Credential Manager (`expo-credential-manager` or equivalent), but only after verifying the exact module version against Expo SDK 54 / RN 0.81.5 in a development build. Use EAS dev build (not Expo Go), Digital Asset Links, and app signing fingerprint.

### What remains uncertain
- `expo-credential-manager` itself has not been verified against this project's Expo SDK 54 / RN 0.81.5 / New Architecture combination; the package's stated peer range permits it but runtime behavior is unproven.
- Minimum Android API level for ACMS passkeys: 21 per `expo-credential-manager`, but Google Play Services 23.30+ required for passkey provider on many devices; emulators with stale Play Services may fail.
- New Architecture (`newArchEnabled: true`) autolinking behavior with the chosen module is unverified.

### Exact owner approval required
"I approve adding Android passkey support via an Expo Credential Manager module after verifying compatibility with Expo SDK 54 and React Native 0.81.5 in a development build, including all native, Digital Asset Links, and build changes."

### Blocks
- Android passkey implementation (Phase P-6). Does NOT block Web passkey development.

---

## D-05: Production WebAuthn RP ID and Origin

### Evidence and source references
- `.env.example`: `APP_URL="https://SET_REAL_DOMAIN"` (placeholder, no concrete domain).
- `docs/PHASE-4B-PASSKEY-SYSTEM-ARCHITECTURE.md` §4.3, §13: RP ID = registrable domain of `APP_URL`; Android requires HTTPS origins matching RP ID; `assetlinks.json` at `https://<rp-id>/.well-known/assetlinks.json`.
- `docs/PHASE-4B-IMPLEMENTATION-PLAN.md` §5: dev `localhost`, staging staging domain, production registrable domain; migration applied dev → staging → prod.
- `next.config.mjs`, deployment scripts reference Cloudflare/OpenNext; no Netlify config found in repo (no `netlify.toml`).

### Recommended option
Use a per-environment RP ID derived from `APP_URL`: `localhost` in dev, staging domain in staging, and the production registrable domain in production. Keep origin derived from `APP_URL`. Do not invent a production domain; owner must supply the actual registrable domain before production deployment.

### RP ID / origin / HTTPS / Android association relationship
- RP ID must equal the registrable domain of the HTTPS origin serving the WebAuthn endpoints.
- Android Credential Manager requires the app's signing certificate fingerprint registered in `assetlinks.json` hosted at `https://<rp-id>/.well-known/assetlinks.json`, with `get_login_creds` relation.
- Changing RP ID later invalidates all existing passkey credentials (credentials are bound to RP ID), requiring re-registration by all users. This is a hard migration limitation.

### Safe strategy
- Dev: `localhost` (already `APP_URL` host in local dev).
- Staging: staging domain (mirrors production).
- Production: actual registrable domain supplied by owner; never an IP address.

### What remains uncertain
- No production domain is defined in the repository; `.env.example` uses `SET_REAL_DOMAIN` placeholder. Owner must provide the real domain.
- Whether the chosen hosting (Cloudflare/OpenNext per repo scripts) will serve `/.well-known/assetlinks.json` correctly for Android association is unverified.

### Exact owner approval required
"I approve the per-environment RP ID strategy (localhost in dev, staging domain in staging, production registrable domain in production) and will provide the production registrable domain before deployment."

### Blocks
- Production release (Web + Android). Does not block dev/staging Web passkey development if `localhost` is used.

---

## D-09: G7 Residual-Risk Acceptance

### Exact definition of G7
- `docs/PHASE-4A-FINAL-READINESS.md` line 60: "G7 | Passkey not invalidated by password recovery/reset | NOT_IMPLEMENTED | `app/api/auth/password-recovery/reset/route.ts:27-28` — resets password, revokes mobile sessions, but does not touch passkey credentials | Attacker passkey persists after password reset."
- `docs/PHASE-4A-PASSKEY-ARCHITECTURE-REQUIREMENTS.md` line 190: "Password recovery does not auto-remove passkeys | REC-02 | NOT_IMPLEMENTED | ... documented gap (G7)."
- `docs/PHASE-4B-PASSKEY-SYSTEM-ARCHITECTURE.md` §7.5: recovery resets password + revokes mobile sessions + bumps `sessionVersion` but does not invalidate passkeys; documented risk that passkey registered before compromise remains valid after password reset.
- `docs/PHASE-4B-SECURITY-DECISIONS.md` D-09: Leave passkeys valid + flag for re-verification vs. invalidate all passkeys.

### Threat, likelihood, impact, mitigations, residual risk, detection/recovery
- **Threat:** Attacker who compromised an account and registered a passkey before the legitimate user recovers the password retains passkey-based access after recovery.
- **Likelihood:** Medium (requires account compromise + passkey registration prior to recovery).
- **Impact:** High (persistent unauthorized access).
- **Existing mitigations:** Password recovery already revokes mobile sessions and bumps `sessionVersion` (web); password reset requires recovery OTP.
- **Residual risk (recommended option):** Passkey persists; mitigated by flagging for re-verification/step-up on next use, but a window of access may remain until re-verification occurs.
- **Alternative (invalidate all):** Removes attacker passkey entirely but disrupts legitimate users who must re-register all passkeys.
- **Detection/recovery:** Security events (`WEBAUTHN_RECOVERY_STARTED/COMPLETED`), audit chain, session revocation, admin revocation of credentials, stolen-device reporting, last-factor protection.

### Recommended option
MITIGATE BEFORE RELEASE: implement flag-for-re-verification/step-up on next passkey use after password recovery, plus emit security events and notify account owner. Do not silently accept the residual risk; the owner must explicitly accept the remaining residual risk or choose full invalidation.

### What remains uncertain
- Whether step-up/re-enrollment prompt UX will be implemented correctly before release.
- Whether the owner accepts the residual risk window or prefers full invalidation (higher friction).

### Exact owner approval required
"I accept the residual risk that passkeys remain valid after password recovery with re-verification/step-up flagging (G7), and I do not require full passkey invalidation." OR "I require full invalidation of all passkeys on password recovery."

### Blocks
- Credential lifecycle phase (P-9) and production release. Does not block Web passkey core implementation.

---

## Summary

| Decision | Recommended Option | Blocks Web? | Blocks Android? | Blocks Production? |
|----------|-------------------|-------------|-----------------|-------------------|
| D-03 | Add Android passkey with verified compat | No | Yes | Yes (Android release) |
| D-05 | Per-environment RP ID from `APP_URL` | No (dev) | No (dev) | Yes |
| D-09 | Mitigate before release (flag + step-up) | No | No | Yes |

No source code, schema, package, environment, or infrastructure was changed. Implementation must not begin until the owner provides the exact approval sentence for each decision. Stop and wait for explicit owner approval.
