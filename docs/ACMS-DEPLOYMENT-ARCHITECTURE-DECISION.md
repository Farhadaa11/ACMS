# ACMS — Deployment Architecture Decision

## Assessment
- `lib/docs.ts` and `lib/media.ts` depend on local filesystem (`storage/documents`, `storage/media`) and ClamAV via TCP (CLAMD_HOST).
- Netlify serverless cannot reliably retain local files across instances or provide ClamAV.
- Netlify + Neon can support database, but persistent document/media storage and AV scanning require external services.

## Options
- A. Netlify + Neon + external private object storage + external ClamAV:
  - Code changes: replace fs storage with S3-compatible client; keep AES-256-GCM encryption; external ClamAV API; signed URLs; DB metadata.
  - Complexity: High.
- B. Docker on server + Neon:
  - Preserves existing fs storage and ClamAV with minimal code changes.
  - Complexity: Low-Medium.
- C. Other: not justified for demo.

## Recommendation
- Tomorrow demo: Use local/Docker with SQLite or existing server; do not rely on Netlify for full document features.
- Production: Docker on suitable server + Neon (or external storage + AV if Netlify required).
- Do not weaken ClamAV, encryption, auth.

## Blockers for Netlify production
- Local filesystem persistence.
- ClamAV network dependency.
- Next.js standalone may be incompatible.
- No secrets configured.

Stop and wait for owner approval.
