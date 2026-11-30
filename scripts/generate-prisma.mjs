import { runBin } from './run-bin.mjs';
import { existsSync } from 'node:fs';
import { loadAcmsEnv } from './env-bootstrap.mjs';
import { resolveDbProvider } from './db-provider.mjs';

loadAcmsEnv();
const cliProvider = process.argv.find((arg) => arg.startsWith('--provider='))?.slice('--provider='.length);
const { provider, schema, source } = resolveDbProvider({ cli: cliProvider, env: process.env });
if (!existsSync(schema)) throw new Error(`Prisma schema not found: ${schema}`);
const prismaBin = `node_modules/.bin/${process.platform === 'win32' ? 'prisma.cmd' : 'prisma'}`;
if (!existsSync(prismaBin)) throw new Error('Local Prisma CLI is not installed. Run npm install/npm ci first.');
if (provider === 'postgresql') process.env.DIRECT_URL ||= process.env.DATABASE_URL;
console.log(`Prisma generate: provider=${provider} (from ${source}), schema=${schema}`);
runBin('prisma', ['generate', '--schema', schema], { stdio: 'inherit', env: process.env });
