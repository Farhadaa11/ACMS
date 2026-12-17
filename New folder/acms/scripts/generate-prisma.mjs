import { runBin } from './run-bin.mjs';
import { existsSync } from 'node:fs';
import { loadAcmsEnv } from './env-bootstrap.mjs';

loadAcmsEnv();
const cliProvider = process.argv.find((arg) => arg.startsWith('--provider='))?.slice('--provider='.length);
const provider = (cliProvider || process.env.ACMS_DB_PROVIDER || 'postgresql').toLowerCase();
const schemas = {
  sqlite: 'prisma/schema.prisma',
  'sqlite-source': 'prisma/schema.sqlite-source.prisma',
  postgresql: 'prisma/schema.postgres.prisma',
  postgres: 'prisma/schema.postgres.prisma',
};
const schema = schemas[provider];
if (!schema || !existsSync(schema)) {
  throw new Error(`ACMS_DB_PROVIDER نامعتبر است: ${provider}. مقدار مجاز: sqlite یا postgresql`);
}
const prismaBin = `node_modules/.bin/${process.platform === 'win32' ? 'prisma.cmd' : 'prisma'}`;
if (!existsSync(prismaBin)) throw new Error('Local Prisma CLI is not installed. Run npm install/npm ci first.');
if (provider === 'sqlite-source') {
  if (!process.env.SQLITE_SOURCE_URL || !process.env.SQLITE_SOURCE_URL.startsWith('file:')) throw new Error('SQLITE_SOURCE_URL must identify the persistent SQLite source file.');
} else if (provider === 'postgresql' || provider === 'postgres') {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required for PostgreSQL Prisma Client generation.');
  process.env.DIRECT_URL ||= process.env.DATABASE_URL;
}
console.log(`Prisma generate: provider=${provider}, schema=${schema}`);
runBin('prisma', ['generate', '--schema', schema], { stdio: 'inherit', env: process.env });
