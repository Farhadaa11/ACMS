# ACMS Final Production Readiness Report

Generated: 2026-11-16T16:58:53.722Z

## Automated checks
- PASS checks: 79
- Errors: 0
- Warnings: 3

### Pass
- Present: package.json
- Present: prisma/schema.prisma
- Present: prisma/schema.postgres.prisma
- Present: scripts/validate-production-env.mjs
- Present: scripts/db-production.mjs
- Present: scripts/env-bootstrap.mjs
- Present: scripts/postgres-migration-preflight.mjs
- Present: scripts/pgdump-core.mjs
- Present: scripts/compare-postgres-core.mjs
- Present: scripts/compare-postgres-databases.mjs
- Present: scripts/build-acms.mjs
- Present: scripts/sqlite-db-push.mjs
- Present: scripts/backup-postgres.ts
- Present: scripts/clamd-health-core.mjs
- Present: scripts/check-clamd.mjs
- Present: scripts/audit-rechain-guard.mjs
- Present: scripts/backfill-audit-chain.ts
- Present: lib/backup-stream.mjs
- Present: lib/family-access-core.ts
- Present: lib/ssrf-core.ts
- Present: lib/media-image-core.ts
- Present: middleware.ts
- Present: .env.example
- Present: .env.development.example
- Present: .env.test.example
- Present: .env.staging.example
- Present: .env.production.example
- Present: app/api/health/route.ts
- Present: scripts/verify-backup.ts
- Present: scripts/restore-postgres-backup.ts
- Present: docs/OPERATIONS-RUNBOOK.md
- Present: docs/POSTGRESQL_PORTABILITY_FA.md
- Present: docs/PRISMA_MIGRATIONS_FA.md
- Present: docs/STAGE-23.16-SECURITY-DATA-INTEGRITY-REPORT_FA.md
- Present: docs/STAGE-23.16-VALIDATION-RUNBOOK_FA.md
- Present: docs/STAGE-23.17-SECURITY-HARDENING-REVIEW_FA.md
- Script verified: build
- Script verified: db:generate:pg
- Script verified: db:generate:sqlite-source
- Script verified: dev:pg
- Script verified: db:check:pg
- Script verified: db:preflight:pg
- Script verified: db:migration:create
- Script verified: db:compare:pg
- Script verified: db:migrate:pg
- Script verified: db:status:pg
- Script verified: backup:pg
- Script verified: backup:restore:pg
- Script verified: backup:verify:pg
- Script verified: db:audit:rechain:staging
- Script verified: check:antivirus
- Environment key documented: DATABASE_URL
- Environment key documented: DIRECT_URL
- Environment key documented: AUTH_SECRET
- Environment key documented: SESSION_SECRET
- Environment key documented: DEMO_MODE
- Environment key documented: DOC_ENC_KEY
- Environment key documented: ID_ENC_KEY
- Environment key documented: ID_HASH_KEY
- Environment key documented: BACKUP_ENC_KEY
- Environment key documented: APP_URL
- Environment key documented: REQUIRE_AV
- Environment key documented: CLAMD_HOST
- Environment key documented: CLAMD_PORT
- PostgreSQL Prisma schema separates runtime and direct CLI connection URLs.
- API route inventory: 82 route handlers
- Cron route inventory: 4
- Sensitive-route auth marker scan found no obvious unguarded handlers.
- No local .env file is included in the project archive.
- Runtime and schema use environment-provided PostgreSQL connection strings; no provider hostname is configured in the application code.
- Production antivirus is fail-closed and requires a configured ClamAV daemon.
- Audit chain uses a PostgreSQL transaction-scoped advisory lock for multi-instance append serialization.
- Identity, family and biometric-evidence review endpoints apply branch/department ownership checks.
- Applicant request creation shares the PostgreSQL user-row lock with identity and biometric review.
- Remote media and SEO HEAD requests pin validated public DNS answers and reject redirects.
- Media uploads require successful Sharp decode/re-encode; no raw-image fallback is permitted.
- SQLite-to-PostgreSQL copy is one target transaction and requires fully applied migrations.
- Prisma schema parity: complete datamodel matches across 51 models (provider difference only).
- Test files referenced by npm test: 43

### Errors
- None

### Warnings / manual review
- package-lock.json is not present; npm ci cannot provide a reproducible clean install until a reviewed lockfile is generated.
- No Prisma migration history (prisma/migrations/*/migration.sql) exists; db:migrate:pg deploy cannot establish the PostgreSQL schema until a reviewed baseline migration is created on disposable staging.
- node_modules is absent; npm test, Prisma CLI validation, and Next.js build are not executable in this workspace until dependencies are installed.

## Release gates
- Do not deploy until all Errors are resolved.
- Run `npm ci` in a clean environment.
- Run `npm test` and `npm run build` with production-like environment variables.
- Validate PostgreSQL connectivity and migrations before first production start.
- Verify backup + restore, TLS, secrets management, monitoring, and incident response separately.
- Verify `/api/health` returns HTTP 200 after deployment and verify at least one recent encrypted backup before release.
- Perform an independent security assessment before processing real citizen identity documents.
