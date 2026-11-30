# ACMS Stage 64.15 — Mobile Message Feed API Integration

## Changes
- Added `GET /api/mobile/messages`, requiring a valid mobile bearer session and `CITIZEN` role.
- Query is strictly owner-scoped by authenticated user ID; response selects only `id`, `requestId`, `body`, and `createdAt` (maximum 50 newest records).
- Added Android API contract/parser `src/lib/api/messages.ts` and `getCitizenMessages`.
- Added resource query key and `useCitizenMessages` hook.
- Replaced notification screen dependency on the broad `/api/account` snapshot with the dedicated mobile message feed. Refresh and retry remain supported.
- No read/unread state is fabricated; existing message schema does not include that state.

## Verification
- Source review only; TypeScript, unit tests, Prisma, route integration, Android build, and end-to-end tests are intentionally deferred to the agreed final test pass.
