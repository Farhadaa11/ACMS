#!/bin/sh
# Development entrypoint: create/update the SQLite schema, seed demo data once, start Next.js dev server.
set -eu
mkdir -p /data
echo "[acms-dev] preparing SQLite database at ${DATABASE_URL}"
node scripts/sqlite-db-push.mjs
if [ ! -f /data/.seeded ]; then
  echo "[acms-dev] seeding demo data (admin / Demo@12345)"
  npx tsx prisma/seed.ts
  touch /data/.seeded
fi
echo "[acms-dev] starting Next.js on :3000 (first page load compiles and can take a minute)"
exec node scripts/run-next.mjs dev -H 0.0.0.0 -p 3000
