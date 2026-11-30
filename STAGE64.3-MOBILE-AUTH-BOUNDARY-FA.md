# Stage 64.3 — Mobile Authentication Request Boundary

## Scope
This stage hardens the request boundary of the staged mobile authentication endpoints. It does **not** enable mobile login or claim that credential verification is integrated.

## Changes
- Extracted pure request-body parsing into `integration-staging/mobile-auth-backend/lib/mobile/request-core.mjs`.
- Enforces JSON media type.
- Rejects malformed JSON and non-object JSON payloads.
- Enforces a 4 KiB UTF-8 byte limit (not a JavaScript character-count limit).
- Emits stable request-scoped error codes and a safe 503 response if the adapter/handler throws.
- Adds `Cache-Control: no-store, private`, `Pragma: no-cache`, `nosniff`, and `X-Request-Id` response headers to auth routes.
- Adds Node-native tests for the request boundary.

## Validation
`node --test integration-staging/mobile-auth-backend/tests/request-core.test.mjs` — 4/4 passed.
`node --test android-app/tests/*.test.cjs` — 196/196 passed.

## Known integration gate
`integration-staging/mobile-auth-backend/lib/mobile/deps.ts` still intentionally returns INVALID for credential verification. This is fail-closed. It must not be changed to active mobile auth until the existing web login policy (password verification, lockout, failure tracking, OTP/Rubika policy, MFA/recovery, session invalidation, and audit) can be invoked through a shared service without bypass or duplication. Existing mobile session routes remain staged and must not be considered production-ready.

## Environment limitations
No `node_modules` and no `tsx` executable are present in this workspace. The TypeScript mobile auth suite, Next production build, Prisma generation/validation, and database-backed integration checks were not run in this stage.
