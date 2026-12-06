# ACMS Phase 4J — Android Passkey Compatibility Assessment

**Status:** READ-ONLY assessment. No implementation, package installation, native changes, or infrastructure changes.

---

## 1. Project inspection summary
- Android app: `android-app/` (Expo managed/CNG). `package.json`: `expo ~54.0.0`, `react-native 0.81.5`, `expo-router ~6.0.0`, `expo-secure-store ~15.0.0`, `expo-local-authentication ~17.0.0`, `expo-crypto ~15.0.0`.
- `app.json`: package `af.gov.acms.mobile`, `newArchEnabled: true`, plugins include expo-router, secure-store, local-authentication, image-picker, build-properties. `usesCleartextTraffic: false` (HTTPS required).
- `eas.json`: development/preview/production profiles; production uses app-bundle.
- No native Android project files in repo (CNG/prebuild generates them). No existing Credential Manager dependency.

## 2. Credential Manager compatibility
- `expo-credential-manager` (npm, published 2026-02-11, v0.15.0 per listing): peer deps `expo >=50.0.0`, `expo-modules-core >=1.11.0`, `react >=18.0.0` → compatible with declared ranges for Expo SDK 54 / RN 0.81.5.
- Supports passkey creation and authentication via WebAuthn JSON; requires dev build (not Expo Go); requires Digital Asset Links; iOS is stub.
- **Status: CONDITIONALLY_COMPATIBLE** — peer range permits, but runtime verification against this project's New Architecture and build pipeline is unverified. Compatibility must be confirmed in a dev build.

## 3. WebAuthn / Android app association
- RP ID must equal registrable domain of HTTPS origin serving WebAuthn endpoints. Android Credential Manager requires `assetlinks.json` at `https://<rp-id>/.well-known/assetlinks.json` with `get_login_creds` relation, using app package `af.gov.acms.mobile` and SHA-256 signing fingerprint.
- Debug vs release signing fingerprints differ; both must be registered for dev/staging/prod.
- localhost RP ID cannot support Android passkey testing (Credential Manager requires HTTPS origin and Digital Asset Links on a real domain). Dev Android passkey testing requires a real HTTPS domain with valid assetlinks.json.

## 4. Authentication architecture impact
- Android currently uses opaque-token mobile sessions via `WebAuthPort.verifyCredentials` and `sessions.create`. Passkey would add a `WEBAUTHN_OK` status and mobile webauthn routes, then face check, then token issuance. MFA and face policies preserved.
- SecureStore used for token storage; local biometrics (`expo-local-authentication`) separate from WebAuthn UV.

## Conclusion
Android Passkey integration is conditionally compatible pending verified dev-build testing. D-03 remains the approval gate. No implementation performed. Not production-ready.
