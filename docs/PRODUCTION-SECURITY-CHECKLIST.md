# Production Security Checklist — ACMS VPS (Ubuntu + Docker)

Companion to `docs/VPS-PRODUCTION-DEPLOYMENT.md`. Every item is verifiable from the host shell;
items marked **auto** are enforced by code/config, the rest are operator duties.

## 1. Secrets & environment

- [ ] `.env.production` created from `.env.production.example` on the VPS only; every
      `CHANGE_ME_*` replaced with ≥32-byte random values (`openssl rand -hex 32`):
      `POSTGRES_PASSWORD`, `AUTH_SECRET`, `SESSION_SECRET`, `DOC_ENC_KEY`, `BACKUP_ENC_KEY`,
      `ID_ENC_KEY`, `ID_HASH_KEY`, `CRON_SECRET`, `MOBILE_TOKEN_PEPPER`. **auto**: validator
      (`scripts/validate-production-env.mjs`, run by the app entrypoint) refuses placeholders,
      short secrets, demo modes, `PAYMENT_MODE` tampering, and `ACMS_ALLOW_LEGACY_ANON_PAYMENT=true`.
- [ ] `.env.production` is gitignored (`.gitignore:7` `.env.*`) — **never** commit, paste into
      tickets/chat, or copy into the image. File mode `600`, owned by the deploy user.
- [ ] `BACKUP_ENC_KEY` stored **separately** from the backups it decrypts.
- [ ] Rotation plan written for: DB password (requires URL rebuild in compose env), session/auth
      secrets (invalidates sessions), encryption keys (requires data re-encryption — plan before first use).

## 2. Network & TLS

- [ ] App port bound to loopback only: `127.0.0.1:3000:3000` (compose.yaml) — **auto**.
- [ ] Public traffic terminates at **one** of:
  - `compose.reverse-proxy.yaml` (Caddy profile, `ACMS_DOMAIN` mandatory): automatic Let's Encrypt;
    or
  - `compose.cloudflare.yaml` (Cloudflare Tunnel, `TUNNEL_TOKEN` mandatory): no inbound ports.
  Pick one; do not expose port 3000/5432/3310 publicly. UFW: allow only 22/80/443 as applicable.
- [ ] Database TLS: internal `sslmode=require` with the service cert (**auto**); note the bundled
      self-signed cert provides encryption without identity verification — prefer a CA-issued
      cert mounted into `acms_pgtls` when a domain is available.
- [ ] SSH: key-only auth, password auth disabled, fail2ban (or equivalent) installed; no root password login.
- [ ] `APP_URL` = the real public origin (drives WebAuthn RP ID/origin derivation — **auto** in
      `lib/webauthn/core.ts`); mismatched explicit `WEBAUTHN_ORIGIN`/`WEBAUTHN_RP_ID` is rejected
      by the validator.

## 3. Container hardening

- [ ] `cap_drop: [ALL]` on app, `no-new-privileges` on all services — **auto** (compose.yaml).
- [ ] Containers run as non-root (`node` user in image) — **auto**.
- [ ] Log rotation `json-file 10m × 5` on all services — **auto**; monitor for auth-failure spikes.
- [ ] Images pinned by tag (`acms-app:prod`, `acms-postgres:16-tls`, `acms-clamav:debian`,
      `cloudflared:2025.1.0`); base `node:22-bookworm-slim` is tag-pinned (digest pinning is a
      worthwhile follow-up). Rebuild + restart is the patch path; subscribe to Node/Postgres CVEs.
- [ ] `.dockerignore` excludes `node_modules`, `.next`, `.git`, `android-app/`, `tests/`,
      nested archives and local DBs from the build context — **auto**; verify no `.env*`
      (except examples) can enter the context.

## 4. Application controls (verify, don't re-implement)

- [ ] `REQUIRE_AV=1` + ClamAV healthy before enabling uploads — **auto**: production uploads
      fail closed (`NOT_SCANNED` rejected) when AV is required.
- [ ] `PAYMENT_MODE` deliberately set (`MANUAL` until a gateway is procured); demo payment off — **auto** validator.
- [ ] FINANCE minimisation (D-02): FINANCE sees only invoices/payment data/receipts — never identity
      documents, photos, signed forms, face/video evidence, full form, phone or national ID
      (`lib/service-docs-core.ts:94`, regression suite `tests/finance-rbac-d02.test.ts`). Re-run
      that suite after any RBAC-touching change.
- [ ] OTP/MFA posture reviewed: `OTP_LOGIN_MODE`, `EMAIL_OTP_ENABLED`, `MFA_STAFF_MODE` set
      intentionally; staff MFA enforced per policy.
- [ ] Cron endpoints require `CRON_SECRET` bearer (≥24 bytes, validator-enforced); rotate if leaked.
- [ ] `GET /api/track` and `GET /api/pay/manual` are public by design (masked name / mode-gated
      bank info) — re-confirm acceptable at go-live review.

## 5. Data protection duties

- [ ] Encrypted backups scheduled + verified + copied off-host (`docs/PRODUCTION-BACKUP-RESTORE.md`).
- [ ] Storage volume backed up **with** the env secrets' custody plan (§1).
- [ ] Monthly restore drill; pre-migration backup always.
- [ ] Independent security assessment before processing real citizen identity documents
      (also a `scripts/final-readiness.mjs` release gate).

## 6. Known pre-production items (not blockers for staging, blockers for real citizens)

- Backend gap **G1**: verification-video duration is client-declared (3–60 s), not server-probed
  10–25 s — fix before accepting videos as evidence.
- No external OCR/face/liveness provider configured (`ACMS_OCR_URL` unset ⇒ honest
  `MANUAL_REQUIRED`/REVIEW queues must be staffed).
- `ffprobe` absent from the runtime image (needed for G1).
- Missing `.env.development|test|staging.example` files flagged by `final-readiness.mjs` (hygiene).
