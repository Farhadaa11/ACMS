# Stage 52 — MFA client flow, app lock, contract v2, Android hardening config
- Fixed: `src/lib/api/origin.ts` used `safeApiPath` without importing it (every API call, incl. login, would throw ReferenceError).
- `authFlow.mjs`: status/code mapping (ROLE_NOT_ALLOWED, MFA_*), login response parser (tokens XOR MFA challenge, ambiguity ⇒ invalid), MFA code format.
- `mobileAuth.ts`: `mobileLogin` returns `{kind:'signed-in'|'mfa'}`; new `mobileMfaVerify`; tokens saved only after validation.
- `login.tsx`: MFA step (3 languages).
- `AppLockGate` + `lockPolicy.mjs`: lock after 60 s in background, sign out (server revoke) after 15 min or when the device has no usable lock.
- `expo-build-properties`: cleartext off, R8/shrink in release (version `~1.0.9` unverified; run `npm run install:fix`).
- Contract v2 (mfa/verify, logout-all, devices, error codes). Tests: 159 passing.
## Not done / unverified
Backend routes, Bearer in getSession, Play Integrity, cert pinning, E2E, tsc/expo-doctor/EAS build, real-device run.
