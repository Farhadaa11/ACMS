# Stage 35 — Mobile Authentication Integration Readiness (Android)

## Changes
- Added automated contract checks for the mobile authentication blocker.
- Asserted that mobile login fails closed while a reviewed server token API is absent.
- Asserted that the UI does not represent login as available before backend integration.
- Asserted secure token-pair validation and cleanup-on-write-failure behavior.

## Known blocker (not represented as complete)
The backend currently has cookie-oriented web authentication and no verified native-mobile access/refresh-token endpoint contract. A mobile login request must not be guessed or sent to a web login endpoint. To implement the actual login flow, the backend must provide reviewed endpoints for credential login, refresh, logout/revocation, token expiry, and device/session policy.

## Verification
Run `node --test tests/*.test.cjs`. These tests verify local contracts only; they do not authenticate against a live backend, install/build an APK, or test Android hardware.
