# ACMS Mobile — Stage 3 UI Shell

Native Expo Router client scaffold targeted at Android.

## Implemented
- Login route with three languages and safe disabled-auth state
- Tab navigation shell: Home, Services, Cases, Profile
- Shared Screen, Card, Button, EmptyState components
- SecureStore token helper, API client and typed DTO placeholders
- No fake service listings, invoices, appointment slots or citizen records

## Current boundaries
- Native auth is deliberately disabled until server token endpoints exist.
- Services registry is not hard-coded; it must come from backend.
- The tabs are UI shells and are not yet authenticated or data-connected.
- Local biometric lock is not yet wired to login/session security.

## Run
1. `npm install`
2. `cp .env.example .env` and set `EXPO_PUBLIC_ACMS_API_URL` to the real HTTPS API origin.
3. `npm run typecheck`
4. `npm start`

Build/test commands have not been executed in this workspace. Treat this as a development scaffold, not a production release.

## Stage 5: backend-aligned screens
The Services screen reads `GET /api/services` from the existing ACMS server (no hardcoded service catalog). The Cases screen can query the existing request-specific progress route using a request ID. The backend does not currently expose a verified citizen case-list route in the audited source, and the native app has no approved bearer-token bridge to the web cookie session; request submission and authenticated case list remain intentionally disabled until that is implemented.


## Stage 11 account adapter

`src/lib/api/account.ts` exposes typed `getMyAccount`, `updateMyProfile`, and `getMyMessages` helpers based on the inspected citizen `/api/account` route. The backend currently authenticates this route with the web session; bearer-token mobile authentication is not yet implemented, so these helpers are not described as production-connected.


## Stage 29
Payment API responses are now validated by a dedicated runtime contract module (`src/lib/api/paymentContract.mjs`). Invoice lists, payment configuration, line items, and payment-start redirect responses are checked before use. Run the complete Node test suite with `npm run test:all`.

## Stage 34 — Android build profiles

EAS build profiles are defined in `eas.json`:
- `development`: development client APK for internal use
- `preview`: installable APK for internal device testing
- `production`: Android App Bundle (AAB) for store release

Commands:
- `npm run build:android:preview`
- `npm run build:android:production`
- `npm run test:build-config`

Cloud builds require EAS CLI login and Android signing setup. These profiles configure builds; they do not mean a binary has already been built.

## Stage 51 — Build & release checklist (run on your machine)
1. `npm install` then `npm run install:fix` (aligns Expo SDK 54 package versions) and `npm run doctor`.
2. `cp .env.example .env`, set `EXPO_PUBLIC_ACMS_API_URL` (HTTPS). For EAS cloud builds also run:
   `eas env:create --name EXPO_PUBLIC_ACMS_API_URL --value https://YOUR-HOST --environment preview --visibility plaintext` (repeat for `production`), because `.env` is not uploaded.
3. `npm run verify` (typecheck + tests), `npm run check:android:readiness`.
4. `npx eas login`, `npm run build:android:preview` → installable APK. Production: `npm run build:android:production` → AAB (needs a keystore; EAS can generate one).
5. Device test order: login (needs backend routes) → services → case progress → logout → confirm refresh token is revoked server-side.

### Mobile session security endpoints (Stage 64.6)

The native API layer now exposes `getMobileMe`, `listMobileDevices`, `revokeMobileDevice`, and `logoutAllMobileSessions` in `src/lib/api/mobileSecurity.ts`. These use the existing Bearer-authenticated API client. The server endpoints return minimal profile/device data, and device revocation invalidates sessions tied to that device. The native UI wiring and end-to-end verification are still pending.
