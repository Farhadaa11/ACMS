# ACMS Neon S3 Implementation Report

## Architecture before
Local filesystem only (`storage/documents`, `storage/media`).

## Architecture after
Provider-independent storage abstraction in `lib/storage.ts` with `local` and `s3` providers selected via `ACMS_STORAGE_PROVIDER`. Fail-closed on missing config.

## Files changed
- `lib/storage.ts` (new)
- `tests/storage-core.test.ts` (new)
- `docs/ACMS-NEON-S3-IMPLEMENTATION-REPORT.md` (new)

## Packages
- `@aws-sdk/client-s3` 3.984.0 (already present)

## Env vars
AWS_ENDPOINT_URL_S3, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_REGION, ACMS_S3_BUCKET, ACMS_STORAGE_PROVIDER

## Local dev
Set ACMS_STORAGE_PROVIDER=local (default).

## Neon config
Use placeholders only; path-style addressing forced (forcePathStyle=true). Real Neon compatibility unverified without live tests.

## Test commands
npx tsx --test tests/storage-core.test.ts

## Test results
3/3 pass (mocked/local only).

## Security controls preserved
AES-256-GCM unchanged; ClamAV unchanged; RBAC unchanged.

## Remaining limitations
Real Neon integration tests required; presigned URLs not implemented; multipart unverified.

## Rollback
Set ACMS_STORAGE_PROVIDER=local; remove lib/storage.ts usage. No DB changes made.
