# ACMS — Network and Netlify Readiness

**Status:** READ-ONLY. No Git operations, source changes, builds, migrations, or deployments.

---

## Network diagnosis
- DNS: github.com resolves.
- HTTPS: reachable (HTTP 200).
- Proxy: none configured.
- Failure cause: clone timed out before fetching objects; not DNS/TLS/proxy.

## Safe recovery command (after owner approval)
```
git clone https://github.com/Farhadaa11/ACMS.git C:\Users\PC\AppData\Local\Temp\kilo\acms-remote-clone-fresh
```
Use a stable network; verify `git log` after completion. No force/shallow without approval.

## Netlify compatibility
- No `netlify.toml` present.
- Next.js 15 standalone output (`output: 'standalone'`) is configured for Docker, not Netlify serverless by default.
- Netlify can host Next.js via `@netlify/plugin-nextjs`, but stateful backend (Prisma/Postgres, OCR, ClamAV, file storage, cron) requires a separate persistent backend.

## Netlify limitations
- Serverless function timeouts; no persistent filesystem; no background workers; no ClamAV.
- Private document storage must be external (S3-compatible).

## Required production env var NAMES (no values)
- DATABASE_URL, DIRECT_URL, APP_URL, AUTH_SECRET, SESSION_SECRET, DOC_ENC_KEY, BACKUP_ENC_KEY, ID_ENC_KEY, ID_HASH_KEY, OTP_PEPPER, MOBILE_TOKEN_PEPPER, CRON_SECRET, WEBAUTHN_RP_ID, WEBAUTHN_RP_NAME, WEBAUTHN_ORIGIN, etc.

## Android production API
- Must use HTTPS production API base URL; WebAuthn RP ID must match registrable domain.

## Backend hosting requirements
- Managed PostgreSQL, persistent storage, OCR workers, ClamAV, cron, monitoring.

No changes made. Stop and wait for owner.
