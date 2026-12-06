# ACMS — GitHub-to-Hosting Readiness

**Status:** READ-ONLY. No commits, pushes, builds, migrations or deployments performed.

---

## Git status
- Not a Git repository (no `.git` directory). No branch, remote, or commit history available.
- Expected GitHub repo `Farhadaa11/ACMS` is not configured locally.

## Security risks before pushing
- No Git tracking; sensitive files (`.env`, `*.db`, `storage/`, backups, keystores) must never be committed.
- `.gitignore` already excludes `.env`, `*.db`, `storage/`, `node_modules`, `.next`, vendor, tsbuildinfo.
- Verify no secrets already tracked: N/A (no git repo).

## Files that must be excluded
- `.env*` (except examples), `*.db`, `storage/`, `node_modules/`, `.next/`, `public/vendor/`, `*.tsbuildinfo`, backups, keystores, private docs/scans.

## Exposed-secret risk
- None detected in tracked files (no git). Local `.env` exists; must not be committed.

## Required GitHub preparation
- Initialize git, add remote `Farhadaa11/ACMS`, verify .gitignore, initial commit after review, set visibility.

## Deployment architecture recommendation
- Frontend: Netlify possible for static/SSR Next.js, but backend state (Prisma/Postgres, OCR, antivirus, file storage) should run on a persistent server/container platform (VPS/Docker/Kubernetes) with managed PostgreSQL and object storage.
- Netlify limitations: serverless function timeouts, no persistent filesystem, no background workers, no ClamAV. Not suitable for full ACMS backend as-is.

## Backend/database/storage hosting requirements
- PostgreSQL (managed), persistent file storage (S3-compatible), OCR workers, ClamAV service, cron jobs.

## Android API configuration
- Android app must point to production HTTPS API base URL (not localhost). WebAuthn RP ID must match production domain.

## Exact safe deployment sequence
1. Initialize git + verify .gitignore.
2. Create private GitHub repo.
3. Push source (no secrets).
4. Provision DB/storage/workers.
5. Configure env vars in host.
6. Run migrations.
7. Deploy backend.
8. Deploy frontend (Netlify optional) pointing to backend.
9. Configure Android API base URL.
10. Verify.

## Blockers requiring owner decisions
- No GitHub repo configured.
- Production domain/RP ID unknown.
- Release signing keys not configured.
- Netlify suitability for backend (recommend separate backend host).
- OCR/antivirus infrastructure availability.

No commits, pushes, builds, migrations or deployments performed.
