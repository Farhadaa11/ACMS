# ACMS Complete Technical Dossier

## Executive Summary
ACMS is a Next.js + Prisma (SQLite/PostgreSQL) consular management system with document encryption, ClamAV scanning, RBAC, appointments, payments, and Android app. Evidence: package.json, lib/*.ts, prisma/schema.prisma.

## System Architecture
Next.js app router (app/), API routes (app/api), lib business logic, Prisma ORM, storage/documents, storage/media.

## Technology Stack
Next.js, TypeScript, Prisma, SQLite/PostgreSQL, Docker, Tailwind, Android (android-app).

## Module-by-Module
- Auth: lib/auth.ts, lib/guard.ts
- Documents: lib/docs.ts (AES-256-GCM, ClamAV scan)
- Media: lib/media.ts
- Storage abstraction: lib/storage.ts (local/s3)
- RBAC: lib/admin-access-core.ts

## Database
Prisma schema: prisma/schema.prisma, prisma/schema.postgres.prisma.

## API
app/api/* routes.

## Security
AES-256-GCM docs.ts, ClamAV scan, RBAC.

## Mobile
android-app/.

## Testing
tests/*.test.ts, npm test.

## Deployment
Dockerfile, compose.yaml.

## Known Limitations
Neon bucket creation done; full pipeline unverified; free plan 512MB likely insufficient for ClamAV.

## Recommendations
Use managed Postgres, separate ClamAV, object storage.

## Glossary
RBAC, IDOR, AES-GCM, ClamAV, S3.
