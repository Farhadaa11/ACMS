# ACMS Android — API Architecture

Scope: `android-app/` (Expo 54 / React Native 0.81 / expo-router). The app already had a central client; this work **kept and hardened it** rather than replacing it. No new runtime dependencies were added (the sandbox has no network, and none were needed).

## 1. Architecture

```
Screens (app/)  ──►  state hooks (src/lib/state/queries.ts → useResource + queryCache)
                      │
                      ▼
              API modules (src/lib/api/*.ts)  ──► contracts (*.mjs: parse/validate, no fabricated fields)
                      │
                      ▼
              client.ts  (apiRequest / authorizedFetch)  ── origin.ts (only reader of EXPO_PUBLIC_ACMS_API_URL)
                      │  HTTPS, Bearer from SecureStore, X-ACMS-Channel: mobile
                      ▼
              ACMS Next.js API (/api/*)  ──► shared business logic ──► Prisma/PostgreSQL
```
The Android app contains no business logic that the web backend owns (prices, ownership, status transitions, authorization). Server is authoritative.

## 2. Endpoint inventory (what the app calls)
| Module | Method + path | Used by | Backend route exists? |
|---|---|---|---|
| auth | `POST /api/mobile/auth/{login,refresh,logout,mfa/verify}` | login, client refresh | **Staged only** (`integration-staging/mobile-auth-backend`), **not wired** into `app/api` |
| account | `GET/PATCH /api/account` | Home, Notifications, Profile | Yes |
| services | `GET /api/services` | Services | Yes |
| applications (new) | `GET /api/my/applications?page&pageSize&q&status&pay` | Home, Applications | Yes (`app/api/my/applications/route.ts`) |
| cases | `GET /api/requests/progress?id=` | Application detail | Yes |
| documents | `GET /api/documents?requestId=`, `POST /api/documents` (multipart) | Detail, Upload | Yes |
| payments | `GET/POST /api/pay`, `GET /api/invoices?trackingCode=` | Payments | Yes |
| appointments | `GET /api/appointments/{slots,recommend}`, `GET/POST /api/appointments` | Appointments | Yes |

Not available in the backend (so **not built, not faked**): notification read/unread + preferences, push registration, support/FAQ/tickets, application draft/submit for mobile, document delete/replace, `GET /me`. Notifications are the `messages` array inside `GET /api/account`.

## 3. Audit findings (before → after)
- Single base URL, no localhost, no `fetch` in screens: **already true**; now enforced by `tests/architecture-guard.test.cjs`.
- **Fixed:** `app.json` missing `expo-screen-capture` plugin (one pre-existing failing test) and Persian permission strings were double-encoded (mojibake) → repaired.
- **Fixed:** errors surfaced as raw/mixed `Error` text → one normalized model.
- **Fixed:** "My cases" required typing a request id although `/api/my/applications` exists → real owner-scoped list.
- **Fixed:** no cache → duplicate/loading-flash requests → keyed cache with de-dup, staleness, invalidation.
- **Fixed:** hardcoded Persian strings in tabs/dashboard → translation keys (dari/pashto/en).
- Documented exceptions to "client only": `mobileAuth.ts` (unauthenticated auth POSTs, no bearer) and `documents.ts` (reads local file bytes for magic-byte check before multipart upload via `authorizedFetch`).

## 4. Client design (`client.ts`)
One base URL; HTTPS enforced (http only for localhost under `__DEV__`); safe-path guard; `Accept`, `X-ACMS-Channel`; Authorization set only from SecureStore (callers cannot override); 15 s default timeout (range 1–60 s); caller `AbortSignal` linked to the timeout controller; `credentials: 'omit'`; dev-only logging of `METHOD path -> outcome` (no query, headers, bodies, tokens).
Retries: **GET/HEAD only**, max 2, exponential backoff 400 ms→3 s, `Retry-After` honoured (≤5 s), only for network/timeout/5xx. POST/PATCH/uploads are never auto-retried (no duplicate submissions or payments).

## 5. Authentication
Tokens in `expo-secure-store` (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`), pair-validated, fail-closed. On 401: one **single-flight** refresh (`refreshSession`), one retry of the original request; refresh failure → `clearTokens()` + cache cleared. Logout clears cache, then tokens. MFA challenge flow implemented in the client; roles are never trusted from the device.
**Blocker:** the backend `/api/mobile/auth/*` routes and the Bearer bridge for `getSession()` (`session-bridge.md`) are not wired in this repo, so every mobile call currently fails closed with 401/404. Wiring needs a Prisma migration and staging verification (`DESIGN.md` checklist) and was deliberately not done blind.

## 6. Error handling (`errorModel.mjs`)
Categories: NETWORK_ERROR, TIMEOUT, AUTHENTICATION_ERROR, AUTHORIZATION_ERROR, VALIDATION_ERROR, NOT_FOUND, RATE_LIMITED, SERVER_ERROR, FILE_UPLOAD_ERROR, UNKNOWN_ERROR. Each → one Persian message; backend `code`/`requestId` preserved on `ACMSApiError.info`. A backend message is shown only for 4xx and only if short and free of stack/path/markup patterns; 5xx and 401 always use the standard text.

## 7. Data models
`applicationsContract.mjs` (new) validates the real `/api/my/applications` shape; malformed rows are dropped and counted (UI shows a note), unknown status → neutral tone (never success), unknown `nextAction` → `NONE`. A test cross-checks every status/next-action enum against `lib/my-applications-core.ts`. Existing contracts for documents, payments, appointments, case progress and service schemas are unchanged.

## 8. Cache / state (`queryCache.mjs`, `useResource.ts`)
States: initial / loading / refreshing / success / empty / error (+ `offline` flag when NETWORK_ERROR with stale data shown). In-flight de-duplication; 30 s stale (services 5 min); prefix invalidation; late responses after invalidation are discarded. `invalidateAfterApplicationChange()` refreshes applications, account and payments (called after a document upload). `clear()` on logout/session loss.

## 9. Security summary
HTTPS enforced; no secrets in repo; no tokens in logs; cache wiped at logout; uploads magic-byte verified and never auto-retried; backend remains authoritative for roles, ownership and amounts (client never sends amounts).

## 10. Web/mobile integration
Same Next.js routes and database. `integration-staging/` holds the mobile-auth backend (18 tests pass in isolation). Remaining work to make Android live: wire it (migration, `deps.ts` → real web credential check, shared rate limiter, Bearer in `getSession()`, role guard on staff routes), set `EXPO_PUBLIC_ACMS_API_URL`, then run the integration tests below against staging.
