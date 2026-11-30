# Stage 64 Web/Android Integration Audit — Preliminary

Status: IN PROGRESS.


## Architecture/inventory
- Backend API routes are in `app/api/`.
- Android/Expo source is in `android-app/` and uses shared backend routes.
- The mobile app contains API contracts and query/state helpers; Web and mobile are intended to share authoritative backend data.

## Fixes
- Added the ESM declaration `android-app/src/lib/api/applicationsContract.d.mts` and removed the mismatched `.d.ts` so TypeScript can resolve `ApplicationItem`/`ApplicationsPage` from the `.mjs` module.
- The isolated typecheck of a consumer using that exact module path passed.

## Not verified
- Full Android typecheck/build because Expo/React Native dependencies are absent.
- EAS build.
- Live login Web↔Android, request visibility, document upload, payment, appointment, notification, and session revocation flows.
