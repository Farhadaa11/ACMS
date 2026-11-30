# Stage 30 — Native auth token contract hardening

- Added runtime validation for opaque access/refresh token pairs without assuming JWT format.
- Reject empty, control-character-containing, overlong, or identical tokens.
- Added validation for auth-result shape and expiry (`expiresIn` integer, positive, at most one year).
- `saveTokens` now validates the token pair before writing to SecureStore.
- Added 11 focused Node tests; `npm run test:all` passes 74 tests.

## Important limitation
The mobile login endpoint and refresh/revocation server contract are still not implemented or verified. This stage hardens token storage validation; it does not add authentication or claim a server integration.
