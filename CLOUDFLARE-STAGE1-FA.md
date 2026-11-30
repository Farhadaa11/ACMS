# ACMS Cloudflare Stage 1 — Configuration Isolation

## Changes made
- Added `open-next.config.ts` using `defineCloudflareConfig()`.
- Added `wrangler.jsonc` targeting `.open-next/worker.js` and `.open-next/assets`.
- Added `scripts/cloudflare-command.mjs` as a cross-platform wrapper for the OpenNext Cloudflare CLI.
- Added npm scripts: `build:cf`, `preview:cf`, `deploy:cf`, and `test:cf-config`.
- Changed `next.config.mjs` so Docker's `output: 'standalone'` remains the default, while Cloudflare builds omit standalone output only when `ACMS_CLOUDFLARE_BUILD=1`.
- Added `.open-next`, `.wrangler`, and dev-vars ignores.
- Added static configuration tests.

## Validation performed in this environment
- `node --check next.config.mjs` — passed.
- `node --check scripts/cloudflare-command.mjs` — passed.
- `node --test tests/cloudflare-config.test.mjs` — 4 passed, 0 failed.
- Existing production/Docker scripts were not run.
- OpenNext build, Worker preview, deployment, DB integration, and full app runtime tests were not run. Dependencies were not installed in this review environment.

## Important runtime blockers / next stages
- ACMS currently initializes Prisma directly with the regular `PrismaClient`; its SQLite/PostgreSQL configuration is not a Cloudflare Workers-compatible database strategy by itself.
- The project uses filesystem, child-process, image processing, document/PDF, face-processing, and other Node-dependent features. Each route/service needs a compatibility audit and either a supported Worker implementation or an explicitly separated external service.
- Do not deploy production or connect live citizen data until database architecture, file storage, authentication/session behavior, and runtime compatibility have been validated.

## Local commands (after dependencies are installed)
- `npm run test:cf-config`
- `npm run build:cf`
- `npm run preview:cf`
- `npm run deploy:cf` (publishes; do not run until approved and configured)

Stage 1 only adds an isolated Cloudflare configuration path. It is not a claim that the application is ready for production Workers deployment.
