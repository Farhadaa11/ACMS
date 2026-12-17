import { runBin } from './run-bin.mjs';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadAcmsEnv } from './env-bootstrap.mjs';

loadAcmsEnv();
const environment = process.env.ACMS_ENVIRONMENT || process.env.NODE_ENV || 'development';
if (environment === 'production' || process.env.NODE_ENV === 'production') {
  throw new Error('Refusing prisma db push in production. PostgreSQL environments must use reviewed versioned migrations.');
}
if (!String(process.env.DATABASE_URL || '').startsWith('file:')) {
  throw new Error('This legacy db:push command is SQLite-only. Set DATABASE_URL=file:... or use PostgreSQL migrations.');
}
const prismaBin = resolve(process.cwd(), 'node_modules', '.bin', process.platform === 'win32' ? 'prisma.cmd' : 'prisma');
if (!existsSync(prismaBin)) throw new Error('Local Prisma CLI is not installed. Run npm install/npm ci first.');
runBin('prisma', ['db', 'push', '--schema', 'prisma/schema.prisma'], { stdio: 'inherit', env: process.env });
