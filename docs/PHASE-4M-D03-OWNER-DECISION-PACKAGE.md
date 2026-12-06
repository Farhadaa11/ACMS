# ACMS Phase 4M — D-03 Owner Decision Package

**Status:** READ-ONLY decision package. No implementation performed.

---

## 1. Android Credential Manager implementation approach
- **Verified facts:** Android app uses Expo SDK 54, RN 0.81.5, CNG (no native files in repo), package `af.gov.acms.mobile`, HTTPS-only (`usesCleartextTraffic: false`).
- **Recommended:** Add an Expo module wrapping Android Credential Manager (e.g., `expo-credential-manager`) via config plugin, dev build only.
- **Alternatives:** Defer Android passkeys (Android stays on password auth). Disadvantage: inconsistent security posture.
- **Changes required:** package install (android), config plugin, manifest permissions, build.gradle, EAS dev build, assetlinks.json, signing fingerprints.
- **Security/privacy:** Hardware-backed keys; no biometric templates stored server-side.
- **Owner-supplied:** Signing fingerprints, domain.

## 2. Expo SDK 54 / RN 0.81.5 compatibility
- **Verified facts:** Peer range of `expo-credential-manager` permits Expo 54/RN 0.81.5; `newArchEnabled: true`.
- **Status:** CONDITIONALLY_COMPATIBLE; runtime unverified.
- **Approval:** Verify in dev build before implementation.

## 3. Development HTTPS hostname strategy
- **Verified facts:** localhost RP ID cannot support Android passkeys (HTTPS + assetlinks required).
- **Recommended:** Temporary HTTPS subdomain or tunnel for dev only, with isolated test accounts.
- **Owner-supplied:** Domain/tunnel endpoint.

## 4. RP ID and origin
- **Verified facts:** Web dev uses `localhost` RP ID/origin. Android requires real HTTPS domain.
- **Owner-supplied:** Staging/production registrable domain.

## 5. Debug signing and Digital Asset Links
- **Verified facts:** App package `af.gov.acms.mobile`. No signing fingerprints in repo.
- **Required:** Debug and release SHA-256 fingerprints registered in `assetlinks.json` with `get_login_creds`.
- **Owner-supplied:** Fingerprints.

## 6. Development-only isolation
- Separate dev DB, test accounts, and secrets. No production data in dev.

## 7. Physical-device testing
- Physical Android device with Google Play Services 23.30+, Android 9+.

## 8. Packages, native changes, build process
- Package install (android only), config plugin, manifest, build.gradle, EAS dev build.

## 9. Web passkey gaps (remain visible)
- Route-handler tests absent; browser integration blocked; concurrency not load-tested. Not production-ready.

## 10. Rollback and cleanup
- Remove native module, revert config, remove assetlinks, revert EAS config, remove test accounts.

---

## Exact owner approvals required (development-only D-03)
1. "I approve Android Passkey support via an Expo Credential Manager module after verifying compatibility with Expo SDK 54 and React Native 0.81.5 in a development build, including all required native, Digital Asset Links, and build changes."
2. "I approve a temporary HTTPS development domain or tunnel for Android Passkey testing, with isolated dev accounts and no production data."
3. "I approve registration of debug and release signing certificate fingerprints in Digital Asset Links for app package `af.gov.acms.mobile`."
4. "I will provide the staging registrable domain and HTTPS hosting before Android Passkey implementation begins."
5. "I approve EAS development builds for Android with Credential Manager native changes."

No implementation performed. Stop and wait for owner approval.
