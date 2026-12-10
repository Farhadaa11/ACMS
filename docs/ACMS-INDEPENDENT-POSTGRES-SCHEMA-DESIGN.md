# ACMS Independent PostgreSQL Schema Design

## Model inventory
See prisma/schema.prisma for complete model list (User, ConsularRequest, Service, etc.).

## Type mapping
- SQLite TEXT -> PostgreSQL TEXT
- SQLite INTEGER -> PostgreSQL INTEGER
- SQLite DATETIME -> PostgreSQL TIMESTAMP(3)
- SQLite REAL -> PostgreSQL DOUBLE PRECISION
- JSON as TEXT -> PostgreSQL JSONB
- Boolean as INTEGER -> BOOLEAN

## Folder structure
- prisma/postgresql/schema.prisma
- prisma/postgresql/migrations/

## Baseline SQL strategy
Generate from PostgreSQL schema using prisma migrate diff --from-empty.

## Prisma client generation
Use --schema flag for PostgreSQL.

## Application compatibility
Import from @/lib/db which selects based on env.

## Test plan
Empty DB migration test, synthetic CRUD, backup/restore.

## Risks
- Dual schema maintenance.
- Raw SQL SQLite-specific.
- No production data migration.

Awaiting approval.
