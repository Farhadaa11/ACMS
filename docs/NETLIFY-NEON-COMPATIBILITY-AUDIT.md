# ACMS — Netlify + Neon Compatibility Audit

**Status:** READ-ONLY audit. No source, schema, env, or infrastructure changes.

---

## Phase 1 — Project audit summary
- Next.js 15.5.29 App Router with many API routes.
- Prisma 5.22 with SQLite (dev) and PostgreSQL (prod) schemas; migrations present.
- Auth: password, OTP, MFA, face verification, passkeys (dev).
- RBAC/consulate isolation enforced server-side.
- Document upload/download with encrypted storage; OCR/PDF generation; ClamAV scanning.
- Background jobs/cron tasks; payment integrations; audit/rate limiting.
- Android Expo SDK 54 app uses central API client.

## Phase 2 — Netlify compatibility
- **Compatible:** Standard Next.js SSR/API routes, Prisma (with Neon pooled URL), JWT sessions, rate limiting via DB.
- **Requires adaptation:** File uploads (must use external storage, not local filesystem), cron (Netlify scheduled functions or external), long-running OCR/PDF (move to background worker/queue).
- **Requires external service:** ClamAV scanning, OCR workers, PDF generation (Chromium), background jobs, private document storage.
- **Not compatible:** Persistent local filesystem (`storage/`), server-side ClamAV daemon, long synchronous OCR/PDF on serverless.

## Phase 3 — Neon database
- PostgreSQL supported via Prisma; pooled `DATABASE_URL`, direct `DIRECT_URL` for migrations.
- WebAuthn models missing from Postgres schema (must be added with approved migration).
- No connection to Neon performed.

## Android
- Must use HTTPS production API URL; WebAuthn RP ID must match production domain.

## Required adaptations (owner-approved, not implemented)
- Move `storage/` to object storage (S3-compatible).
- Offload OCR/ClamAV/PDF to external worker service.
- Replace cron with scheduled functions/external scheduler.
- Add WebAuthn models to Postgres schema.
- Configure Neon pooled/direct URLs in production env (owner).

## Blockers
- Missing Postgres WebAuthn models.
- No production domain/RP ID.
- No production secrets configured.
- External worker/storage infrastructure not provisioned.

No changes made. Stop and wait for owner.
