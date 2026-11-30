# Stage 64.7 – Mobile session/device management integration

## Included changes
- `GET /api/mobile/auth/me`: minimal authenticated mobile-citizen profile.
- `POST /api/mobile/auth/logout-all`: revokes all mobile sessions for the authenticated citizen.
- `GET /api/mobile/devices`: returns owned device metadata only.
- `DELETE /api/mobile/devices?deviceId=...`: revokes an owned device and associated sessions.
- Bearer authentication bridge now imports the main `lib/mobile/deps` implementation instead of the integration-staging copy.
- Mobile access-token authentication and refresh now check the device row for ownership and revocation.
- Native app adapters: `android-app/src/lib/api/mobileSecurity.ts`.
- Contract coverage added in `android-app/tests/mobile-security-api-contract.test.cjs`.


## Not claimed as completed
- Login credential/OTP/MFA adapter is still fail-closed and needs shared auth extraction.
- Native screens for device management/session-wide logout are not yet wired to these adapters.
- No test/build execution in this stage. Final verification remains intentionally deferred.
