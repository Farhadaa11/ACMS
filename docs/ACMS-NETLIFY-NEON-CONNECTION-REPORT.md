# ACMS — Netlify + Neon Connection Report

**Status:** PREPARATION ONLY. No deployment, migration, database modification, or secret configuration performed.

---

## Netlify connection status
- GitHub repo: `Farhadaa11/ACMS`, commit `0147a73`.
- Netlify project not connected by this process (owner must connect via dashboard).
- Recommended build command: `npm run build` (Next.js 15).
- Publish directory: `.next` (with Netlify Next.js plugin) or standalone output.
- Set `ACMS_CLOUDFLARE_BUILD` unset for Netlify.

## Neon staging branch status
- Owner must create/use `acms-staging` branch in Neon dashboard.
- Do not unarchive or modify production branch.
- Do not run migrations yet.

## Required environment variable NAMES (values entered by owner in Netlify dashboard)
- `NODE_ENV=production`
- `ACMS_ENVIRONMENT=production` (or staging)
- `ACMS_DB_PROVIDER=postgresql`
- `DATABASE_URL` (pooled Neon URL)
- `DIRECT_URL` (direct Neon URL for migrations)
- `APP_URL`
- `AUTH_SECRET`, `SESSION_SECRET`
- `DOC_ENC_KEY`, `BACKUP_ENC_KEY`, `ID_ENC_KEY`, `ID_HASH_KEY`
- `CRON_SECRET`, `MOBILE_TOKEN_PEPPER`, `OTP_PEPPER`
- `OTP_LOGIN_MODE`, `MFA_STAFF_MODE`
- `WEBAUTHN_RP_ID`, `WEBAUTHN_RP_NAME`, `WEBAUTHN_ORIGIN`
- `RESEND_API_KEY`, `OTP_EMAIL_FROM` (if email OTP)

## Prisma configuration
- Runtime uses `DATABASE_URL` (pooled).
- Migrations use `DIRECT_URL` (direct).
- Generate client with `--provider=postgresql`.

## Blockers
- Neon staging branch not created by this process.
- Postgres WebAuthn models missing (must be added with approved migration).
- No production domain/RP ID confirmed.
- No secrets configured.

## Owner next steps
1. Create Neon `acms-staging` branch (no prod changes).
2. Connect Netlify to GitHub repo (do not deploy until env vars set).
3. Enter all env var names/values in Netlify dashboard (never commit).
4. Run `prisma migrate deploy` on staging only after migration review.
5. Verify staging, then plan production.

No deployment or migration performed. Stop and wait for owner.
