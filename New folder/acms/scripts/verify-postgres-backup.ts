import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, chmodSync, openSync, readSync, closeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { decryptBackupFile } from '../lib/backup-stream.mjs';
import { loadAcmsEnv } from './env-bootstrap.mjs';loadAcmsEnv();
function readMagic(file: string): string { const fd=openSync(file,'r');const b=Buffer.alloc(5);try{readSync(fd,b,0,5,0);return b.toString('ascii')}finally{closeSync(fd)} }

const input = process.argv[2];
const key = process.env.BACKUP_ENC_KEY || '';
if (!input || key.length < 16) {
  console.error('usage: BACKUP_ENC_KEY=<dedicated-key> npm run backup:verify:pg -- <backup.pg.enc>');
  process.exit(1);
}
const tempDir = mkdtempSync(path.join(tmpdir(), 'acms-postgres-backup-verify-'));
chmodSync(tempDir, 0o700);
try {
  const archive = path.join(tempDir, 'acms.dump');
  await decryptBackupFile(input, archive, key);
  if (readMagic(archive) !== 'PGDMP') throw new Error('Backup payload is not a PostgreSQL custom-format archive.');
  const listing = execFileSync(process.env.PG_RESTORE_BIN || 'pg_restore', ['--list', archive], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const entries = listing.split(/\r?\n/).filter((line) => /^\s*\d+;/.test(line)).length;
  if (!entries) throw new Error('Archive contains no restorable entries.');
  console.log(`OK PostgreSQL backup decrypted and archive-listed; entries=${entries}. No database was contacted or modified.`);
} catch (error) {
  console.error('POSTGRES_BACKUP_VERIFY_FAILED:', error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
