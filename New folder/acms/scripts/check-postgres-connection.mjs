import { loadPostgresEnv } from './env-bootstrap.mjs';
loadPostgresEnv();
if (!process.env.DATABASE_URL || !/^postgres(?:ql)?:\/\//i.test(process.env.DATABASE_URL)) {
  throw new Error('DATABASE_URL must be a PostgreSQL connection string.');
}
const { PrismaClient } = await import('@prisma/client');
const runtime = new PrismaClient({ log: ['error'] });
let direct;
try {
  const runtimeRows = await runtime.$queryRawUnsafe("SELECT 1 AS ok, current_database() AS database_name, current_schema() AS schema_name, current_setting('server_version') AS server_version");
  if (!Array.isArray(runtimeRows) || Number(runtimeRows[0]?.ok) !== 1) throw new Error('Unexpected runtime SELECT 1 result');
  const directUrl = process.env.DIRECT_URL || process.env.DATABASE_URL;
  let directRows = runtimeRows;
  if (directUrl !== process.env.DATABASE_URL) {
    direct = new PrismaClient({ datasources: { db: { url: directUrl } }, log: ['error'] });
    directRows = await direct.$queryRawUnsafe("SELECT current_database() AS database_name, current_schema() AS schema_name, current_setting('server_version') AS server_version");
  }
  if (runtimeRows[0].database_name !== directRows[0].database_name || runtimeRows[0].schema_name !== directRows[0].schema_name || runtimeRows[0].server_version !== directRows[0].server_version) {
    throw new Error('DATABASE_URL and DIRECT_URL do not resolve to the same database/schema.');
  }
  console.log(`PostgreSQL runtime/direct connection checks passed (read-only); database=${runtimeRows[0].database_name}; schema=${runtimeRows[0].schema_name}; version=${runtimeRows[0].server_version}.`);
} catch (error) {
  const code = typeof error?.code === 'string' ? error.code : 'unknown';
  console.error(`PostgreSQL connection check failed (Prisma code: ${code}). Check DATABASE_URL/DIRECT_URL, database/schema alignment, TLS settings, server availability, and outbound network access. Connection details were suppressed.`);
  process.exitCode = 1;
} finally {
  if (direct) await direct.$disconnect();
  await runtime.$disconnect();
}
