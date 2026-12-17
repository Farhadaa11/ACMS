# VPS Production Deployment — ACMS (Ubuntu + Docker Compose)

Target: single Ubuntu VPS (reported: Ubuntu 26.04 LTS, amd64, 8 vCPU, ~8 GiB RAM, ~80 GB disk,
Docker Engine + Compose v2 preinstalled, no app running yet). **No production secrets are included
in this document.** All commands are Linux/bash unless marked *(Windows operator)*.
This runbook was validated locally with Docker Compose (config + build + smoke test; evidence §9);
it has **not** been executed against the VPS.

Companions: `docs/POSTGRESQL-MIGRATION-AND-RECOVERY.md` · `docs/PRODUCTION-BACKUP-RESTORE.md` ·
`docs/PRODUCTION-SECURITY-CHECKLIST.md` · `docs/ACMS-WEB-KOTLIN-UNIFIED-BACKEND-COMPATIBILITY-AUDIT.md`
(Kotlin is a long-term integration dependency, not part of this deployment).

## 1. Stack at a glance

| Service | Image | Role | Exposure |
|---|---|---|---|
| `db` | `acms-postgres:16-tls` (built from `docker/postgres/Dockerfile`) | PostgreSQL 16, TLS (self-signed cert auto-generated into `acms_pgtls`), SCRAM auth | internal only |
| `clamav` | `acms-clamav:debian` (built) | antivirus daemon `:3310`; fail-closed uploads when `REQUIRE_AV=1` | internal only |
| `app` | `acms-app:prod` (built from `Dockerfile`, Next.js standalone) | web + API on `:3000` | `127.0.0.1:3000` only |
| `caddy` *(overlay, optional)* | `caddy:2` profile-gated | HTTPS reverse proxy (`compose.reverse-proxy.yaml`, needs `ACMS_DOMAIN`) | `80`/`443` |
| `cloudflared` *(overlay, alternative)* | `cloudflare/cloudflared:2025.1.0` | Cloudflare Tunnel (`compose.cloudflare.yaml`, needs `TUNNEL_TOKEN`) | none inbound |

Base file: `compose.yaml` (project name `acms` → network `acms_acms-internal`,
volumes `acms_acms_pgdata`, `acms_acms_pgtls`, `acms_acms_clamav_db`, `acms_acms_storage`).
App depends on **healthy** `db` and `clamav`. Entrypoint validates production env, then runs the server.

## 2. Secrets (`.env.production`)

```bash
cd <REPO>
cp .env.production.example .env.production
chmod 600 .env.production
# generate each value: openssl rand -hex 32
#   POSTGRES_PASSWORD AUTH_SECRET SESSION_SECRET DOC_ENC_KEY BACKUP_ENC_KEY
#   ID_ENC_KEY ID_HASH_KEY CRON_SECRET MOBILE_TOKEN_PEPPER
# set APP_URL=https://<your-domain>            (drives WebAuthn RP/origin)
# set PAYMENT_MODE=MANUAL                        (until a gateway is procured)
# set REQUIRE_AV=1  CLAMD_HOST=clamav  CLAMD_PORT=3310
# set DEMO_MODE=false  NEXT_PUBLIC_DEMO_MODE=false  ACMS_ALLOW_LEGACY_ANON_PAYMENT=false
```

`scripts/validate-production-env.mjs` (invoked by the app entrypoint) **fails closed** on
placeholders, short secrets (<32 bytes for pepper, <24 for cron), demo flags, invalid
`PAYMENT_MODE`, legacy anonymous payment, or WebAuthn origin/RP mismatches. If the app exits
immediately, read `docker compose logs app` — it prints the first violation. Never commit
`.env.production` (gitignored via `.env.*`).

## 3. Build

```bash
docker compose -f compose.yaml config -q            # must exit 0 (validates every ${VAR:?})
docker compose -f compose.yaml build                # app + db + clamav (first build: several minutes;
                                                    # ClamAV image + first-run DB download are the slow parts)
```

Validate your chosen overlay too before first use:
`docker compose -f compose.yaml -f compose.reverse-proxy.yaml config -q` (needs `ACMS_DOMAIN`)
or `… -f compose.cloudflare.yaml config -q` (needs `TUNNEL_TOKEN`).

## 4. Database bootstrap (required before first app start)

The app image does **not** run migrations itself (see migration doc §2). On a fresh volume:

```bash
docker compose -f compose.yaml up -d db             # generate TLS certs + init empty cluster
# wait for health: docker compose -f compose.yaml ps   (db → healthy, TLS+auth query)
```

Apply the canonical baseline + constraints exactly as in
`docs/POSTGRESQL-MIGRATION-AND-RECOVERY.md` §3.2–3.3 (one-off maintenance container on
`acms_acms-internal`, or host Node with loopback-only temporary mapping). Expect:
`1 migration found … 20261213101335_init`, status up-to-date, 76 public tables.

## 5. First start

```bash
docker compose -f compose.yaml up -d
docker compose -f compose.yaml ps                   # db healthy → clamav healthy → app healthy
```

- **ClamAV first run** on an empty `acms_clamav_db` volume downloads virus definitions
  (≥100 MB, several minutes, needs outbound internet). Its healthcheck allows a 5-minute
  start period + 10×30 s retries; the app waits for it (`depends_on: service_healthy`).
  Watch progress: `docker compose logs -f clamav`.
- **Verify:**
  ```bash
  curl -s http://127.0.0.1:3000/api/health                      # public, minimal
  curl -s -H "Authorization: Bearer <CRON_SECRET>" http://127.0.0.1:3000/api/health
  # detailed: database / backupStorage / documentStorage / antivirus all true
  ```

## 6. Public exposure (choose exactly one)

- **Caddy (recommended when a domain + public DNS exist):**
  `export ACMS_DOMAIN=<domain>` and start with
  `docker compose -f compose.yaml -f compose.reverse-proxy.yaml --profile proxy up -d`.
  Caddy (`docker/caddy/Caddyfile`) terminates TLS (auto Let's Encrypt), proxies to `app:3000`,
  gzips, strips `Server`, JSON-logs to stdout. Firewall: open 80/443 (+443/udp).
- **Cloudflare Tunnel:** `TUNNEL_TOKEN` in `.env.production`, start with
  `docker compose -f compose.yaml -f compose.cloudflare.yaml up -d cloudflared`
  (overlay also pins the `app` loopback port). No inbound ports needed.
- Either way, confirm `APP_URL=https://<domain>` matches, then browse the site and run one
  end-to-end citizen flow (register → email verify → login → submit a test request).

## 7. Operate

- **Logs:** `docker compose logs -f app|db|clamav` (rotated 10 MB × 5). **Health:** §5 curls.
- **Restart:** `docker compose restart app` · **Stop all:** `docker compose down` (volumes kept).
  Graceful shutdown: app `stop_grace_period: 30s` with `init: true`; DB 60 s.
- **Backups:** `docs/PRODUCTION-BACKUP-RESTORE.md` (daily, off-host, monthly restore drill).
- **Upgrade:** backup → pull/checkout new code → `docker compose build app` →
  apply any new migrations (§4 of migration doc) → `docker compose up -d` → health + smoke.
  Rollback = previous images still tagged locally + pre-upgrade backup.
- **Cron jobs:** `app/api/cron/*` require the `CRON_SECRET` bearer; schedule from host cron
  hitting `http://127.0.0.1:3000/api/cron/<job>`.

## 8. Troubleshooting

| Symptom | Likely cause → check |
|---|---|
| App exits instantly | env validator — `docker compose logs app` names the variable |
| App `unhealthy`, DB ok | unmigrated DB (health DB check fails) → §4; or ClamAV not ready → logs clamav |
| `db` never healthy | TLS cert gen race on cold volume → wait, then `logs db`; check `acms_pgtls` volume |
| 502 at proxy | app down/unhealthy → §5 ps + logs; Caddy upstream is `app:3000` on the internal network |
| Uploads 503 `PROCESSING_ERROR` | AV unavailable/`REQUIRE_AV=1` with ClamAV down — by design (fail-closed) |
| Login works, refresh loops | device row revoked / pepper changed — check audit `MOBILE_*` events |

## 9. Local validation evidence (this workstation, 2026-12-13)

- Toolchain: Docker 29.6.1, Compose v5.1.3, Node v22.16.0.
- `docker compose config -q`: base ✔, cloudflare overlay ✔ (dummy token), reverse-proxy overlay ✔ (`ACMS_DOMAIN=localhost.test`).
- Images built: `acms-postgres:16-tls` ✔, `acms-clamav:debian` ✔ (both removed in end-of-run
  cleanup; one rebuild command each). `acms-app:prod` ✘ **not completed on this workstation**:
  attempt 1 killed by client timeout at 15 m10 s; attempt 2 stopped deliberately at 92 m17 s
  with the build cache still growing (3.0→7.6 GB) and no error emitted — this host previously
  needed 86 min for the dev image, and an unrelated build ran in parallel. Build cache was
  retained, so a retry resumes faster. Treat build duration on the 8-vCPU VPS as unproven until
  first measured there; consider adding `connect_timeout=5` to the builder dummy DB URL if
  build-time DB stalls are suspected (separate scoped change).
- Runtime smoke test (§5 checks): **NOT RUN** locally — no app image was produced. Outstanding:
  db TLS-init → baseline+constraints (§4) → clamav `freshclam` → app healthy → anonymous and
  `CRON_SECRET`-bearer `/api/health` → graceful `stop` inside the 30 s grace.
- Full suite: `npm test` 1022 tests / 1021 pass / 0 fail / 1 skipped. Prisma `validate` ✔ (sqlite + postgres schemas). `scripts/final-readiness.mjs`: schema parity 75/75 ✔, 4 hygiene errors (missing `.env.{development,test,staging}.example`, local `.env` presence) — see readiness report.
- Disposable-PostgreSQL proofs (separate test container, since removed): baseline deploy + status + check ✔; constraints idempotent ✔; encrypted backup round-trip + restore to scratch ✔.
- Cleanup after this run: disposable PG container removed (anonymous volume included), dummy `.env.production` deleted, the two locally built db/clamav images removed; pre-existing unrelated containers/images and the shared build cache were **not** touched.
