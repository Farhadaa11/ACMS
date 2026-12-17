#!/bin/sh
# Apply the supplementary PostgreSQL constraint files (prisma/postgres-constraints/001-013)
# after `prisma migrate deploy`. These files are idempotent (verified) and intentionally
# diverge from the Prisma datamodel in a few objects (dropped FKs / partial unique index);
# do not run `prisma migrate dev` against a database that has them applied without review.
#
# Run inside a PostgreSQL 16 client container attached to the compose network, e.g. on the VPS:
#   docker run --rm --network acms_acms-internal \
#     -v "$PWD/prisma/postgres-constraints:/constraints:ro" \
#     -v "$PWD/docker/postgres/apply-constraints.sh:/apply-constraints.sh:ro" \
#     -e PGPASSWORD="$POSTGRES_PASSWORD" \
#     public.ecr.aws/docker/library/postgres:16-bookworm \
#     sh /apply-constraints.sh
# Defaults target the compose db service; override with PGHOST/PGUSER/PGDATABASE/PGPORT.
set -eu

HOST="${PGHOST:-db}"
PORT="${PGPORT:-5432}"
USER_NAME="${PGUSER:-acms_user}"
DB_NAME="${PGDATABASE:-acms_production}"
DIR="${CONSTRAINTS_DIR:-/constraints}"

if [ -z "${PGPASSWORD:-}" ]; then
  echo "PGPASSWORD is not set; refusing to run." >&2
  exit 1
fi

# Sorted 0NN_*.sql files only (the mobile-auth/ subdirectory is a pre-baseline legacy
# artifact whose tables are already created by the canonical baseline migration).
found=0
for file in "$DIR"/0*.sql; do
  [ -e "$file" ] || continue
  found=1
  echo "applying $(basename "$file")"
  psql -h "$HOST" -p "$PORT" -U "$USER_NAME" -d "$DB_NAME" -v ON_ERROR_STOP=1 -q -f "$file"
done

if [ "$found" -ne 1 ]; then
  echo "No constraint files found in $DIR" >&2
  exit 1
fi
echo "All PostgreSQL constraint files applied."
