# ACMS Stage 64 — Integration Work Log

## Session: Mobile API client/session cleanup and Web-Mobile endpoint contract

### Root-cause finding and fix
- `android-app/src/lib/api/client.ts` implemented `dropSession()` by recursively calling itself (`await dropSession()`), causing infinite recursion whenever a request reached the terminal 401 cleanup path.
- Replaced recursion with `await clearTokens()` and placed `queryCache.clear()` in `finally`, so cached citizen data is cleared even if SecureStore cleanup throws. The token-store error remains observable; logout/session cleanup is not falsely marked successful.

### Regression coverage
- Added test asserting `dropSession()` calls `clearTokens()`, clears query cache, and does not recurse.
- Added Web-Mobile applications endpoint contract test: mobile calls `/api/my/applications`, the server route exists, server derives ownership from `session.id`, and the mobile client does not send `userId`.

### Verification performed
- `node --test android-app/tests/*.test.cjs`: **196/196 passed**.
- `npm --prefix core-engines test`: **55/55 passed**.
- ZIP integrity verified before extraction.

### Integration blockers discovered (not misrepresented as completed)
- Production route files are missing for `/api/mobile/auth/login`, `/api/mobile/auth/refresh`, `/api/mobile/auth/logout`, and `/api/mobile/auth/mfa/verify`.
- A staging scaffold exists under `integration-staging/mobile-auth-backend`, but `lib/mobile/deps.ts` still has TODO adapters for shared Web authentication, MFA verification, shared rate limiting, database wiring, and audit-chain integration. Its DESIGN.md explicitly labels route and Prisma wiring as untested/template code.
- Therefore these mobile-auth routes were **not** copied into production `app/api`: doing so without the missing adapters would create nonfunctional or unsafe auth endpoints.

### Files changed
- `android-app/src/lib/api/client.ts`
- `android-app/tests/mobile-auth-blocker.test.cjs`
- `android-app/tests/applications-contract.test.cjs`

