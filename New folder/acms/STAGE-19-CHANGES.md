# ACMS Stage 19 — PostgreSQL + Production Architecture

- PostgreSQL schema is now a first-class production target.
- Prisma generation selects SQLite for local development and PostgreSQL for production.
- Production build validates critical environment settings before building.
- Added explicit PostgreSQL validate/generate/migrate/status commands.
- Added production PostgreSQL runbook.
- Added indexes for service/status/date, consulate/status/date, and payment status/update queries.
- Existing SQLite demo path remains available; existing features are not removed.
- SQLite → PostgreSQL migration tooling remains dry-run by default.
