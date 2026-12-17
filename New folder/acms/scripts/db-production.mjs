import { runBin } from './run-bin.mjs';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadPostgresEnv } from './env-bootstrap.mjs';
import { inspectPostgresMigrationTarget, printPostgresPreflight } from './postgres-migration-preflight.mjs';

loadPostgresEnv();
const cmd = process.argv[2] || 'validate';
const prismaBin = resolve(process.cwd(), 'node_modules', '.bin', process.platform === 'win32' ? 'prisma.cmd' : 'prisma');
if (!existsSync(prismaBin)) throw new Error('Local Prisma CLI is not installed. Run npm install/npm ci first; ACMS will not download a CLI implicitly.');
const env = { ...process.env, ACMS_DB_PROVIDER: 'postgresql' };
const run = (args) => runBin('prisma', args, { stdio: 'inherit', env });

async function withTargetClient(enforceDestructive = false) {
  const { PrismaClient } = await import('@prisma/client');
  const targetUrl = process.env.DIRECT_URL || process.env.DATABASE_URL;
  if (!targetUrl) throw new Error('DATABASE_URL is required; set DIRECT_URL only when the server provides a separate unpooled endpoint.');
  const prisma = new PrismaClient({ datasources: { db: { url: targetUrl } }, log: ['error'] });
  try {
    const result = await inspectPostgresMigrationTarget({ root: process.cwd(), env: process.env, prisma, enforceDestructive });
    printPostgresPreflight(result);
    return result;
  } finally {
    await prisma.$disconnect();
  }
}

switch (cmd) {
  case 'validate':
    run(['validate', '--schema', 'prisma/schema.postgres.prisma']);
    break;
  case 'generate':
    run(['generate', '--schema', 'prisma/schema.postgres.prisma']);
    break;
  case 'preflight':
    await withTargetClient(false);
    break;
  case 'create': {
    const nameIndex = process.argv.indexOf('--name');
    const migrationName = nameIndex >= 0 ? process.argv[nameIndex + 1] : process.argv.find((arg) => arg.startsWith('--name='))?.slice('--name='.length);
    if (!migrationName || !/^[a-z][a-z0-9_-]{1,50}$/.test(migrationName)) throw new Error('Usage: npm run db:migration:create -- --name add_service_field (lowercase letters, digits, underscore, hyphen).');
    const environment = process.env.ACMS_ENVIRONMENT || process.env.NODE_ENV || 'development';
    if (environment !== 'development' || (process.env.NODE_ENV && process.env.NODE_ENV !== 'development')) throw new Error('Migration creation is restricted to development; use reviewed migration files with migrate deploy in staging/production.');
    if (process.env.ACMS_ALLOW_CREATE_PG_MIGRATION !== '1') throw new Error('Set ACMS_ALLOW_CREATE_PG_MIGRATION=1 to create a new migration file.');
    run(['migrate', 'dev', '--create-only', '--name', migrationName, '--schema', 'prisma/schema.postgres.prisma']);
    break;
  }
  case 'deploy':
    await withTargetClient(true);
    run(['migrate', 'deploy', '--schema', 'prisma/schema.postgres.prisma']);
    break;
  case 'status':
    await withTargetClient(false);
    run(['migrate', 'status', '--schema', 'prisma/schema.postgres.prisma']);
    break;
  default:
    throw new Error(`Unknown db-production command: ${cmd}`);
}
