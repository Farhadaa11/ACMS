# ACMS Android — Integration Test Report (2026-11-30)

## Environment
Sandbox without network: `npm ci` for `android-app` timed out → no `node_modules`, no Expo, no tsc project typecheck, no Gradle/EAS, no emulator, no live ACMS server or credentials.

## Tests run
| Suite | Command | Result |
|---|---|---|
| Mobile (node:test) | `cd android-app && node --test tests/*.test.cjs` | **194 / 194 pass** (baseline was 162/163; 31 new) |
| Staged mobile-auth backend | `npm run test:mobile:backend` | **18 / 18 pass** |
| TS/TSX syntax parse | TypeScript `transpileModule` over `app/` + `src/` | 46 files, 0 syntax errors (**not** a typecheck) |
| Web `npm test`, core-engines | not run | needs root `node_modules` (no network) |

New tests: `error-model` (categories, safe messages, retry rules/backoff), `applications-contract` (shape, dropped rows, tones, enum parity with web, counters), `query-cache` (de-dup, staleness, invalidation, late-response safety, clear), `service-discovery`, `architecture-guard` (no fetch/URLs in screens, single base-URL reader, fetch allow-list, no token logging, cache cleared on session end, tab/screen parity, i18n key parity).
Pre-existing failure fixed: `Android Expo plugins are present` (missing `expo-screen-capture`).

## Not covered (requested but not possible here)
Live API tests (base URL against server, header capture, refresh race with real tokens), UI render tests (no RN test renderer installed), end-to-end login → services → submit → upload → track, web/mobile data-consistency check, RTL on device, Android build.

## Build status
**BLOCKED.** `npm ci` offline; `expo prebuild`/EAS/Gradle cannot run. Run `cd android-app && npm ci && npm run verify && npx expo-doctor`, then `npm run build:android:preview`. Expect possible TypeScript errors to fix on first typecheck — none has been type-checked.

## Quality gate
| Item | Status | Evidence / note |
|---|---|---|
| Android API calls centralized | PASS | architecture-guard; documented exceptions (auth POSTs, upload) |
| No scattered hardcoded base URLs | PASS | guard: one reader of `EXPO_PUBLIC_ACMS_API_URL`; no localhost outside deny-lists/dev guard |
| Android connects to real backend | BLOCKED | no server; mobile auth routes not wired |
| Web and Android share business logic | PARTIAL | same routes; Bearer bridge not wired |
| Authentication works | BLOCKED | backend wiring + staging needed |
| Tokens stored securely | PARTIAL | SecureStore + contract tests; not device-tested |
| API errors normalized | PARTIAL | unit-tested model in client; some feature modules still throw plain validation `Error`s |
| Services use real backend data | PARTIAL | `/api/services`; unrun against server |
| Applications use real backend data | PARTIAL | `/api/my/applications`; unrun |
| Documents use real backend storage | PARTIAL | existing code; unrun |
| Payments use real backend status | PARTIAL | existing code; screen not redesigned/unrun |
| Dashboard uses real data | PARTIAL | counters from parsed rows (tested); unrun |
| UI design consistent | PARTIAL | Home/Services/Applications/Messages/Account done; Payments/Appointments/Login/Upload not restyled |
| RTL tested | PARTIAL | implemented; no device test |
| Navigation works | PARTIAL | static route/tab parity only |
| No dead buttons | PARTIAL | no submit button offered where API is missing; not exhaustively exercised |
| No fake production data | PARTIAL | none introduced; older screens not re-audited |
| Tests executed | PASS | 194 + 18 |
| Build attempted | BLOCKED | attempted (`npm ci`), failed offline |
| Remaining issues documented | PASS | this file |

## Known issues / blockers
1. Wire `/api/mobile/auth/*` + Bearer `getSession()` bridge (DESIGN.md checklist) — prerequisite for any live test.
2. No mobile application-submit API verified (web `POST /api/requests` is cookie/CSRF-oriented); form review never claims submission.
3. No notification read-state, preferences, push, support/FAQ endpoints in backend.
4. Typecheck/build/emulator/RTL/TalkBack verification outstanding.
5. Payments, Appointments, Login, Upload screens need the new design system.
