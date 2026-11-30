import { runBin } from './run-bin.mjs';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadAcmsEnv } from './env-bootstrap.mjs';
import { resolveDbProvider } from './db-provider.mjs';

const command = process.argv[2];
if (command === 'build' || command === 'start') process.env.NODE_ENV ||= 'production';
if (command === 'dev') process.env.NODE_ENV ||= 'development';
if (!['dev', 'build', 'start', 'lint'].includes(command)) {
  throw new Error('Usage: node scripts/run-next.mjs <dev|build|start|lint>');
}
loadAcmsEnv();
if (command !== 'lint') {
  // Use the SAME provider the Prisma Client was generated for; never force PostgreSQL here.
  const { provider } = resolveDbProvider({ env: process.env });
  process.env.ACMS_DB_PROVIDER = provider;
  if (provider === 'postgresql') process.env.DIRECT_URL ||= process.env.DATABASE_URL;
}
const nextBin = resolve(process.cwd(), 'node_modules', '.bin', process.platform === 'win32' ? 'next.cmd' : 'next');
if (!existsSync(nextBin)) throw new Error('Local Next.js CLI is not installed. Run npm install/npm ci first.');
runBin('next', [command, ...process.argv.slice(3)], { stdio: 'inherit', env: process.env });
