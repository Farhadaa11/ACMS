# ACMS — Neon PostgreSQL + Neon S3-Compatible Storage Compatibility Audit

## Current architecture
- Prisma ORM; SQLite dev + Postgres prod schema.
- Document/media storage: local filesystem (`storage/documents`, `storage/media`) encrypted with AES-256-GCM (DOC_ENC_KEY).
- ClamAV mandatory scan via TCP (CLAMD_HOST/PORT).
- No AWS SDK or S3 client currently.
- Audit chain uses Postgres advisory locks.

## Compatibility gaps
- Local filesystem persistence incompatible with serverless/Render ephemeral storage.
- Need S3-compatible client (AWS SDK) with custom endpoint.
- Need bucket name env var (e.g. ACMS_S3_BUCKET).
- Path-style vs virtual-hosted unverified for Neon; mark unverified.
- Presigned URLs, multipart, retries unverified for Neon.

## Security risks
- Provided Neon S3 credentials must be treated as compromised and regenerated.
- Private objects only; server-side authorization; encryption at rest/in transit.
- ClamAV must remain mandatory; no bypass if scanner unavailable.

## Required changes (future, approved)
- Replace fs storage with S3 client using AWS_ENDPOINT_URL_S3 etc.
- Add bucket env var.
- Keep AES encryption before upload.
- Update upload/download/delete routes.
- Backup strategy needs DB + object storage.

## Deployment blockers
- No Render config or Dockerfile in repo.
- Neon staging not connected.
- Missing WebAuthn models in Postgres schema.
- Low RAM for Android builds (separate).

## Recommendation
- Demo: local Docker with SQLite + local storage + ClamAV.
- Production: Docker + Neon Postgres + Neon S3 (after credential rotation and verification).

Stop and wait for owner approval.
