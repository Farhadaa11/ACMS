# Stage 36 — Mobile Authentication Backend Contract

- Added `MOBILE_AUTH_BACKEND_CONTRACT.md` describing the minimum backend routes and security behavior needed before native login can be implemented.
- Contract is explicitly marked proposed; routes are not asserted to exist.
- Added automated document regression tests for fail-closed status, refresh rotation, revocation, MFA/rate limits, HTTPS, and secure storage requirements.
- Confirmed Stage 35 baseline suite before changes: 95/95 passed.
- Stage 36 added 3 test cases. Re-run results: 98/98 passed, 0 failed, 0 skipped.
- Live backend integration, Android device, and APK build are not covered by these Node tests.
