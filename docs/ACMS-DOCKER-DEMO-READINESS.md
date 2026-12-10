# ACMS — Docker Demo Readiness

## Docker readiness
- Docker Desktop / CLI available (v29.8.1, Compose v5.5.1).
- No compose.yaml or compose.cloudflare.yaml found in project.
- No Dockerfile found in project root.

## Required services
- Next.js app (node/npm).
- PostgreSQL (SQLite fallback for local demo).
- ClamAV (clamd on 3310) — mandatory for uploads.
- Persistent volumes: storage/documents, storage/media.

## Blockers
- No compose file or Dockerfile; owner must create or use existing external setup.
- No .env file tracked; owner must provide secrets locally (not committed).
- ClamAV not running by default; must be started separately.

## Local database
- SQLite dev database likely present; safe for demo without migrations.
- Do not reset or migrate.

## Required owner actions
1. Provide local .env with required vars (DOC_ENC_KEY, etc.).
2. Start ClamAV container: `docker run -d -p 3310:3310 clamav/clamav:latest` (or similar).
3. Start app: `npm run dev` or `npm run build && npm start`.
4. Ensure storage dirs exist and writable.

## Safe startup commands (do not execute without approval)
- `npm run dev`
- `docker run -d --name clamav -p 3310:3310 clamav/clamav:latest`

## Demo sequence
1. Start app + ClamAV.
2. Login demo accounts.
3. Dashboard, services, application creation, case status.
4. Language switch (fa/ps/en).
5. Document upload (synthetic sample) with ClamAV scan.
6. Logout.

## Recovery
- If ClamAV unavailable: uploads blocked (expected). Skip document demo.
- If DB issue: use SQLite backup.

Stop and wait for owner approval.
