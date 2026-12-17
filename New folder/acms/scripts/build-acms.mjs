import { execFileSync } from 'node:child_process';
import { runBin } from './run-bin.mjs';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadPostgresEnv } from './env-bootstrap.mjs';

process.env.NODE_ENV ||= 'production';
loadPostgresEnv();
const env = process.env;
execFileSync(process.execPath, ['scripts/validate-production-env.mjs', '--production'], { stdio: 'inherit', env });
execFileSync(process.execPath, ['scripts/generate-prisma.mjs', '--provider=postgresql'], { stdio: 'inherit', env });
const nextBin = resolve(process.cwd(), 'node_modules', '.bin', process.platform === 'win32' ? 'next.cmd' : 'next');
if (!existsSync(nextBin)) throw new Error('Local Next.js CLI is not installed. Run npm install/npm ci first.');
runBin('next', ['build'], { stdio: 'inherit', env });
