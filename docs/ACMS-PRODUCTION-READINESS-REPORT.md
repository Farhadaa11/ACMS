# ACMS Production Readiness Report (A–H)

Date: 2026-12-13 · Scope: backend VPS production readiness of `ACMS-STAGE64.28` (no VPS access,
no deployment, no commit/push). Method: code inspection + disposable-container proofs + local
Docker Compose validation. Companion audits: `docs/ACMS-WEB-KOTLIN-UNIFIED-BACKEND-COMPATIBILITY-AUDIT.md`
(long-term Kotlin dependency), `docs/VPS-PRODUCTION-DEPLOYMENT.md`,
`docs/POSTGRESQL-MIGRATION-AND-RECOVERY.md`, `docs/PRODUCTION-BACKUP-RESTORE.md`,
`docs/PRODUCTION-SECURITY-CHECKLIST.md`.

> **Evidence marking:** ✔ verified by execution · ◐ verified by inspection · ✘ verified absent/gap ·
> ? not executed / not verified (see §H). Nothing below claims a VPS has been touched.

---

## A. Decision

**NOT READY — BLOCKERS REMAIN** — with exactly one evidence blocker:

> The production image `acms-app:prod` could not be built to completion on this workstation
> (attempt 1 interrupted at 15 m10 s by a client timeout; attempt 2 deliberately stopped at
> 92 m17 s with cache actively growing but no finished image). Consequently the §B.3 runtime
> smoke test is **NOT RUN**. Everything else in this report is green; this single missing proof
> gates the decision. Remediation: rebuild on VPS/CI-class hardware (8 vCPU) — or first confirm
> whether build-time access to the builder's dummy PostgreSQL URL (`127.0.0.1:5432`, nothing
> listening, no `connect_timeout`) is adding repeated timeouts, which would slow the build on
> any host. The prior dev-image build on this host took 86 minutes (with a reachable SQLite
> URL), so host slowness alone may explain it — but that is unverified, and readiness must be
> evidence-based. Once the build + smoke test pass, this decision upgrades to
> **READY FOR STAGING DEPLOYMENT** under the §H.3 conditions, without further code changes.

## B. Backend VPS readiness

### B.1 Stack & configuration — ✔
- `compose.yaml`: `db` (TLS+SCRAM healthcheck proving a real query, 60 s grace), `clamav`
  (ping healthcheck), `app` (loopback-only `127.0.0.1:3000`, `cap_drop: [ALL]`,
  `no-new-privileges`, `init: true`, 30 s grace, log rotation 10 MB×5, depends on healthy db+clamav).
- Overlays: `compose.reverse-proxy.yaml` (Caddy, `${ACMS_DOMAIN:?}` mandatory, profiles-gated)
  and `compose.cloudflare.yaml` (`cloudflared:2025.1.0` pinned, `TUNNEL_TOKEN` mandatory).
- `docker compose config -q` exits 0 for base, cloudflare (dummy token), and reverse-proxy
  (`ACMS_DOMAIN=localhost.test`) overlays — verified 2026-12-13, twice (identical result).
- `.dockerignore` excludes `New folder/` (~3.3 GB), `android-app/`, `node_modules/`, `.next/`,
  tests/docs/tools from the build context — **auto-inspected**; builds use local context `.`
  (the git URL shown by buildx is provenance metadata, not the context).

### B.2 Image build — db/clamav ✔ · app ✘ NOT COMPLETED (see §B.3)
- `acms-postgres:16-tls` ✔ built; `acms-clamav:debian` ✔ built (local, this host). Both images
  were removed during end-of-run cleanup (standard prod tags; rebuild is one documented command) —
  nothing else was pruned; the shared build cache was intentionally retained.
- `acms-app:prod`: multi-stage (deps → builder with build-only dummy env, incl. `CRON_SECRET`/
  `MOBILE_TOKEN_PEPPER` placeholders that never enter the runner) → runner (non-root `node`,
  only validator+bootstrap scripts, standalone output).
  - Attempt 1: buildx `Error` after 15 m10 s (client timeout killed it; no image).
  - Attempt 2 (warm cache): still `Running` at 89 min with cache actively growing
    (3.0→7.6 GB; newest layer writes minutes before the stop) — deliberately stopped at
    **92 m17 s**, recorded `Error`, no image. A parallel unrelated build
    (`services/document-recognition`, not this run's) competed for most of that window.
  - Hypotheses (undistinguished): (a) workstation slowness — the dev image previously needed
    86 min here; (b) build-time stalls against the builder's unreachable dummy PG URL
    (`127.0.0.1:5432`, no `connect_timeout` set) if any build step opens DB connections.
    Remediation is environmental first (VPS/CI hardware), plus optionally adding
    `connect_timeout=5` to the builder dummy URL under a separate scoped approval.
    **No build error was ever emitted; the Dockerfile is unproven, not proven broken.**

### B.3 Runtime smoke test (compose project `acmsprodtest`, dummy secrets) — **NOT RUN**
No `acms-app:prod` image exists (see §B.2), so `up`/health/SIGTERM were never executed.
Outstanding evidence checklist for the retry: `up -d` → db TLS cert generation, ClamAV first-run
`freshclam` → healthy, app entrypoint env-validation, **expected** health degradation until §C
migrations are applied externally (the image cannot self-migrate — §C.2), anonymous vs
`CRON_SECRET`-bearer `/api/health`, graceful `stop app` within the 30 s grace.

### B.4 Environment hardening — ✔ (inspected + validator execution in tests)
- `scripts/validate-production-env.mjs` fails closed on placeholders, <32-byte pepper,
  <24-byte cron secret, demo modes, invalid `PAYMENT_MODE`, legacy-anon-payment, and
  WebAuthn origin/RP mismatch vs `APP_URL` (`lib/webauthn/core.ts` derives both from `APP_URL`).
- `.env.production.example` ships placeholders only and documents the self-signed-TLS limitation.
- Unit evidence: `tests/production-env.test.mjs` 22/22 pass (in full suite, §B.5).

### B.5 Test & static gates — ✔ executed 2026-12-13
- `npm test` (DATABASE_URL=file:./dev.db): **1022 tests · 1021 pass · 0 fail · 1 skipped** (42 s).
- `prisma validate`: ✔ `prisma/schema.prisma`; ✔ `prisma/schema.postgres.prisma` (needs both `DATABASE_URL`+`DIRECT_URL`, P1012 otherwise).
- Scoped lint (earlier): 0 errors / 45 warnings on canonical dirs. Full-repo `eslint .` previously timed out — **?**.
- `npx tsc --noEmit`: only errors under the nested legacy `New folder/acms/` tree; canonical code clean — ◐.
- `scripts/final-readiness.mjs`: schema parity 75/75 ✔, 1 PG migration ✔, 138 test files ✔;
  **4 errors** (hygiene, §H.2); 0 warnings.

## C. Data layer

### C.1 Migration baseline — ✔ disposable-proven
Canonical `prisma/migrations/20261213101335_init` (75 tables, lock `postgresql`) applied on a
fresh disposable PG16 via the guarded `db:migrate:pg`; `db:status:pg` up-to-date; `db:check:pg`
read-only PASS. SQLite history preserved in `prisma/sqlite-migrations/` (dev-only). The alternate
`prisma/postgresql/migrations/20250101000000_init` is non-canonical (missing two defaults) — do not use.

### C.2 In-image migration gap — ✘ (documented, operator workaround exists)
Runner image contains no `prisma/` and no migrate tooling; entrypoint only validates env.
Procedure (one-off maintenance container) is documented and was the method used for the
disposable proof. Recommended future fix: ship guarded deploy in-image. **Not a staging blocker;
a production-runbook item.**

### C.3 Constraints — ✔
`prisma/postgres-constraints/001…013.sql` applied idempotently via
`docker/postgres/apply-constraints.sh` (password-mandatory, `ON_ERROR_STOP=1`) on the restored
test DB; intentional divergence from Prisma schema is documented in the migration runbook.

### C.4 Backup & restore — ✔ disposable-proven
`pg_dump` (custom format, magic-checked) → `lib/backup-stream.mjs` encryption → restore into
scratch DB (76 tables, `_prisma_migrations`=1) → constraints re-applied; wrong-key and
tamper cases rejected. Host lacks local `pg_dump`, hence the documented maintenance-container
procedure. Storage-volume backup is a **separate, manual** duty (§H.2).

## D. Security & RBAC

- **FINANCE minimisation (D-02) — ✔ inspected + regression-tested:** `FINANCE_VISIBLE_CATEGORIES=['PAYMENT_RECEIPT']`
  (`lib/service-docs-core.ts:94`); finance-case whitelist (no identity docs/photos/forms/face/video/
  full-form/phone/national-ID/notes/events); receipts-only FINANCE upload; print excludes FINANCE.
  Suite: `tests/finance-rbac-d02.test.ts` green inside the full run.
- **Uploads fail-closed:** encrypted storage, AV (`INFECTED`→422, `ERROR`/`NOT_SCANNED`→503 when
  required) — verification-video aligned this phase. ClamAV live-ping wired into `/api/health` detailed mode.
- **Mobile session hardening — ✔:** rotating opaque tokens, reuse-detection family revocation,
  device gate, CITIZEN-only, timing-padded failures, `{error,code,requestId}` envelope, no cookie fallback.
- **WebAuthn** origin/RP derive from `APP_URL` (localhost dev fallback only) — ✔ inspected.
- **Public-by-design surfaces** to re-confirm at go-live: `GET /api/track` (masked, rate-limited),
  `GET /api/pay/manual` bank info (mode-gated). ◐

## E. Outstanding backend gaps (G1–G3)

| # | Gap | Evidence | Severity for launch |
|---|---|---|---|
| **G1** | Verification-video duration is **client-declared** (integer 3–60 s trusted; response reports `duration:'PASS'` on the declared value). No ffprobe anywhere; runner image has no ffprobe. Target (D-05): server-probed **10–25 s inclusive**. | `app/api/account/verification-video/route.ts:54-57,81`; grep: zero ffprobe in `lib/` | **Blocker for accepting videos as evidence**; does not block staging/web launch. Fix = image + probe + tests (scoped change, approval-gated) |
| **G2** | No general-application server draft/resume. Server `DRAFT` exists only for passport applications; general requests submit immediately (Idempotency-Key gives safe retry, not resume). | `app/api/passport/applications*` vs `app/api/requests/route.ts:17-41` | Product decision **D-10**; web parity unaffected today |
| **G3** | Session-route error envelope lacks stable `code`s (mostly Persian `{error}`); mobile-auth routes have `{error,code,requestId}`. | route inspection | Kotlin P2/P3 needs per-route mapping until added (additive fix) |

## F. Kotlin incompatibilities (B1–B12) — long-term dependency, not a VPS blocker

Full matrix: `docs/ACMS-WEB-KOTLIN-UNIFIED-BACKEND-COMPATIBILITY-AUDIT.md`. Summary: the Kotlin
client @`94817c9` targets a nonexistent `/v1/` snake_case API (B1 base URL, B2 login DTO/no
`deviceId`, B3 response DTO, B4 no refresh flow, B5 no auth headers, B6 MFA branch, B7 face
branch/camera, B8 local-only restore, B9 local-only logout, B10 status-only error mapping,
B11 register fiction, B12 1-step recovery fiction). The backend already exposes the correct
contract for every citizen feature; integration is a Kotlin-side rebuild (plan P0–P5 in the
audit) plus G1/G3. **This deployment neither needs nor ships the Android app**; the local
`android-app/` (Expo) tree was untouched throughout.

## G. External provider blockers

| Provider | State 2026-12-13 | Behaviour today (honest) | Needed for |
|---|---|---|---|
| OCR (`ACMS_OCR_URL`/`ACMS_OCR_TOKEN`) | **unset** everywhere | `MANUAL_REQUIRED` on identity + receipt OCR; staff-in-the-loop by design (`lib/identity/ocr.ts:6,31`) | throughput, not correctness; Dari/Pashto capability of any chosen endpoint is unverified |
| Face matching / liveness | in-house anti-spoofing (FACE/YAW/PITCH), no external vendor | gray-zone ⇒ REVIEW queue with evidence; no fabricated ACCEPT | staffing the review queue; vendor procurement still open (D-04) |
| Payment gateway | credentials/flow unconfirmed; `PAYMENT_MODE=MANUAL` recommended | manual bank transfer + receipt OCR-compare (manual when OCR absent) | `GATEWAY/BOTH` modes |
| Email delivery | `RESEND_API_KEY` set ✔ | OTP/verification mail flows callable | confirm sender domain (`OTP_EMAIL_FROM`) before go-live |
| Media probing (`ffprobe`) | absent locally and in runner image | G1 cannot be closed without it | §E/G1 |
| Push notifications | none (in-app messages only) | — | decision D-08/D-12 (post-launch acceptable) |

## H. Not executed / not verified, hygiene errors, and next steps

### H.1 Explicitly NOT done in this run
- No VPS connection, deployment, DNS, or TLS issuance. No commit/push/merge/branch switch/reset/clean/stash.
- No Android (Kotlin or Expo) changes. No API behaviour changes (G1–G3 documented, not implemented).
- `npm audit`, dependency CVE triage, backup **scheduling** automation, restore **drill on the VPS**,
  load/pen testing, Cloudflare/Caddy live provisioning — all **?**.

### H.2 Known hygiene errors (`scripts/final-readiness.mjs`, pre-existing)
1. Missing `.env.development.example`, `.env.test.example`, `.env.staging.example` → create from `.env.example` (trivial, approval-gated trivial change).
2. Populated local `.env` present in the working tree (expected on a dev host; must not ship in any archive — ensure `.env.*` exclusions when packaging for the VPS).
3. Pre-existing worktree state at inspection: branch `master` @ `f73494f`, 113 entries (69 M / 11 D / 33 untracked). The 11 deletions = 6 SQLite migrations (moved to `prisma/sqlite-migrations/`, preserved + backed up) + 5 legacy `app/api/v1/biometric/*`/`lib/biometric-provider.ts` deletions that pre-date this work. *(Note: an earlier session summary recorded a different baseline — `feat/mobile-app-backend`@`dc1f1cb`, 381 entries — which does not exist in this repo; flagged here as an unverified discrepancy, no action taken.)*
4. Backups of this phase's edits: `C:\Users\PC\AppData\Local\Temp\kilo\acms-backups\20261213-124130` (incl. original SQLite migrations).

### H.3 Conditions attached to the §A decision
1. §B.3 gating item: `acms-app:prod` build completes and the smoke test passes (on VPS/CI-class
   hardware or after the builder-URL timeout question in §B.2 is resolved). Until then the §A
   decision stands at NOT READY on evidence grounds alone.
2. Real domain + `.env.production` secrets provisioned on the VPS; proxy overlay chosen (§B.1).
3. Migrations applied via the §C.2 operator procedure **before** first app traffic; pre-launch backup taken.
4. Manual-review staffing confirmed for OCR/face queues (§G); G1 fixed before videos are treated as evidence.
5. Hygiene errors H.2.1–H.2.2 cleared for the shipped archive.

### H.4 Recommended next steps (in order)
1. Finish/observe the `acms-app:prod` build + smoke test; record evidence in `docs/VPS-PRODUCTION-DEPLOYMENT.md` §9.
2. Owner approvals: D-07…D-12, G1 implementation scope, `.env.*.example` creation.
3. Stage on the VPS (staging domain), run §B.3 checks against the real host, take+verify first backup, restore-drill into scratch.
4. Production: domain/secrets, proxy overlay, go-live checklist (`docs/PRODUCTION-SECURITY-CHECKLIST.md`), independent security assessment before real citizen documents.
5. Kotlin track per audit plan P0–P5 (separate approval; backend contract already stable for it).
