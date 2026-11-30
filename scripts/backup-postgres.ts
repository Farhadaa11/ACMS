import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, chmodSync, statSync, openSync, readSync, closeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { loadPostgresEnv } from './env-bootstrap.mjs';
import { pgDumpInvocation } from './pgdump-core.mjs';
import { encryptBackupFile } from '../lib/backup-stream.mjs';
import { getPostgresTargetIdentity } from './migration-safety-core.mjs';

function readMagic(file: string): string { const fd=openSync(file,'r');const b=Buffer.alloc(5);try{readSync(fd,b,0,5,0);return b.toString('ascii')}finally{closeSync(fd)} }

loadPostgresEnv();
const targetUrl = process.env.DIRECT_URL || process.env.DATABASE_URL || '';
const key = process.env.BACKUP_ENC_KEY || '';
if (!targetUrl || key.length < 16) throw new Error('Set DATABASE_URL (or DIRECT_URL) and a dedicated BACKUP_ENC_KEY of at least 16 bytes in the local secret environment.');
const identity = getPostgresTargetIdentity(targetUrl);
const dumpBin = process.env.PG_DUMP_BIN || 'pg_dump';
const restoreBin = process.env.PG_RESTORE_BIN || 'pg_restore';
const outDir = path.resolve(process.env.ACMS_BACKUP_DIR || 'storage/backups');
mkdirSync(outDir, { recursive: true, mode: 0o700 });
try { chmodSync(outDir, 0o700); } catch {}
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const output = path.join(outDir, `acms-postgres-${stamp}-${randomBytes(3).toString('hex')}.pg.enc`);
const work = mkdtempSync(path.join(tmpdir(), 'acms-pg-backup-'));
try {
  chmodSync(work, 0o700);
  const dump = path.join(work, 'database.dump');
  const invocation = pgDumpInvocation(targetUrl);
  execFileSync(dumpBin, [...invocation.args, '--file', dump], { stdio: ['ignore', 'ignore', 'pipe'], env: { ...process.env, ...invocation.env } });
  const header = readMagic(dump);
  if (header !== 'PGDMP' || statSync(dump).size < 100) throw new Error('pg_dump output is not a valid PostgreSQL custom-format archive.');
  const listing = execFileSync(restoreBin, ['--list', dump], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const entries = listing.split(/\r?\n/).filter((line) => /^\s*\d+;/.test(line)).length;
  if (!entries) throw new Error('PostgreSQL archive has no restorable entries.');
  await encryptBackupFile(dump, output, key);
  console.log(`PASS PostgreSQL backup encrypted; target=${identity}; archiveEntries=${entries}; file=${output}`);
  console.log('No database objects or records were modified. Keep BACKUP_ENC_KEY separately from this backup file.');
} catch (error) {
  console.error('POSTGRES_BACKUP_FAILED:', error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally { rmSync(work, { recursive: true, force: true }); }
