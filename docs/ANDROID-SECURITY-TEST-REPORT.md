# ACMS Android Security Test Report

**Status:** Development-only. No physical-device or browser integration tests performed.

## Verified
- TypeScript typecheck (android-app): pass.
- Web passkey typecheck and unit/concurrency tests: pass.
- No Android source changes beyond dependency/plugin/prebuild.

## Not tested
- Android passkey registration/authentication on device.
- MFA/face enforcement on Android.
- Replay/concurrency on Android.
- Physical-device security.

## Blockers
- No Java/JDK for APK build.
- No browser automation framework.
- No Android Credential Manager runtime verification.
