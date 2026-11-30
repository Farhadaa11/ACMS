# Stage 64.3 — Mobile Authentication Infrastructure Integration

## Implemented in this stage
- Added `MobileDevice`, `MobileSession`, and `MobileMfaChallenge` models with cascading User relations and indexes to SQLite and PostgreSQL schemas.
- Regenerated `schema.sqlite-source.prisma` from the primary SQLite schema.
- Added SQLite migration at `prisma/migrations/20261130100000_mobile_auth/migration.sql`.
- Added PostgreSQL migration SQL at `prisma/postgres-constraints/mobile-auth/migration.sql`.
- Replaced placeholder DB/session/challenge/device dependencies with Prisma adapters.
- Wired mobile limiter adapter to the existing shared DB-backed rate limiter.
- Wired mobile audit events to existing audit-chain entry point, recording request id and hashed IP only.
- Changed mobile route IP extraction to existing trusted-proxy-hop policy (`pickClientIp`, `trustedHops`).
- Made MFA challenge attempt increments conditional/capped by the configured maximum, instead of an unconditional increment.
- Added a static integration regression test for schema relations, token-hash persistence, migrations, and cascade FKs.

## Verification
- `node scripts/sync-sqlite-source.mjs --check`: PASS
- `node --test tests/schema-parity-all.test.mjs`: 9/9 PASS
- `node --test tests/mobile-auth-schema-integration.test.mjs`: run at packaging time; dependency-free test.
- Prisma validate/generate and runtime migration tests were not run because project dependencies are not installed in this environment.

## Explicit remaining blocker
Mobile credential verification remains fail-closed. It has not yet been refactored to reuse the web login's password/lock/OTP/MFA/face policy. The mobile staging endpoints are therefore not production-ready and must not be exposed as an operational login service until the shared authentication policy and route integration are completed and tested.
