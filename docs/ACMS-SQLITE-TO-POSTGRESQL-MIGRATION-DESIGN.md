# ACMS SQLite to PostgreSQL Migration Design

## Current state
- schema.prisma uses SQLite provider.
- 6 incremental migrations; no baseline.
- App uses Prisma ORM, likely compatible with PostgreSQL if provider changed.

## SQLite-specific features
- DATETIME, TEXT, INTEGER booleans.
- JSON stored as TEXT.
- No enums in DB (stored as TEXT).
- Raw SQL may use SQLite functions.

## PostgreSQL readiness
- Prisma supports provider switch via datasource block.
- Need to change provider to postgresql and regenerate migrations.
- Need to verify raw queries and date handling.

## Proposed phased plan
1. Create a separate PostgreSQL schema file (schema.postgres.prisma) already exists.
2. Generate baseline migration for PostgreSQL.
3. Test against empty temp DB.
4. Apply to acms_dev.
5. Update .env.local to use PostgreSQL.
6. Run tests.

## Risks
- JSON/boolean handling differences.
- Migration history mismatch.
- Existing SQLite dev data not migrated (acceptable for dev).

## Rollback
- Revert .env.local to SQLite; keep SQLite file.

No changes made. Awaiting approval.
