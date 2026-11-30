# Stage 64 Deployment Guide — Preliminary
Status: NOT RELEASE-READY.


## Current limitations
- Dependencies are not installed in the audit workspace.
- Web production build, Prisma client generation/validation, DB migration, SQLite/PostgreSQL runtime, Android build, and EAS build have not been verified.
- The `.env.sqlite.example` manual-payment settings are local demo examples only. Do not use sample bank data or placeholder secrets in deployment.
- `.env.example` explicitly disables legacy anonymous payment by default.

## Before deployment
1. Install exact lockfile dependencies in a controlled environment (`npm ci`).
2. Generate real, unique secrets and validate production environment.
3. Configure HTTPS and approved storage/antivirus services.
4. Provision and verify PostgreSQL; check migration history and constraints.
5. Back up and verify restore before migration or release.
6. Run full tests, production build, Android build, and integration scenarios.
7. Verify government/payment adapters are real and authorized or clearly mock.
8. Review logs, retention, access controls, and monitoring.
9. Deploy to staging and perform smoke/regression tests before production.
