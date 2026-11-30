# Stage 64.6 – Mobile security/session API integration

- Integrated authenticated mobile profile endpoint: `GET /api/mobile/auth/me`.
- Integrated mobile session-wide revocation endpoint: `POST /api/mobile/auth/logout-all`.
- Integrated mobile device inventory/revocation endpoints: `GET` and `DELETE /api/mobile/devices`.
- Added native client adapters in `src/lib/api/mobileSecurity.ts`.
- Switched the main Bearer-session bridge to the main `lib/mobile/deps` module (not the integration-staging copy).
- Refresh and access-token validation now also gate against the device row: device must belong to the user and not be revoked.
- Device revocation marks the owned device and revokes sessions bound to it.
- No test/build results are claimed; final test run is intentionally deferred.
