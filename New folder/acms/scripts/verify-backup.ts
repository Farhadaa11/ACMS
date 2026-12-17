import { loadAcmsEnv } from './env-bootstrap.mjs';loadAcmsEnv();
import { readFileSync, statSync } from 'node:fs';
import { decryptBackup } from '../lib/backup-core';

const [, , input] = process.argv;
const key = process.env.BACKUP_ENC_KEY || '';

if (!input || key.length < 16) {
  console.error('usage: BACKUP_ENC_KEY=(dedicated key, min 16 chars) tsx scripts/verify-backup.ts <backup-file>');
  process.exit(1);
}

try {
  const st = statSync(input);
  if (!st.isFile() || st.size < 49) throw new Error('فایل پشتیبان خالی یا ناقص است.');
  const plain = decryptBackup(readFileSync(input), key);
  if (!plain.length) throw new Error('دادهٔ رمزگشایی‌شده خالی است.');
  console.log(`OK backup=${input} encryptedBytes=${st.size} payloadBytes=${plain.length}`);
} catch (e) {
  console.error('BACKUP_VERIFY_FAILED:', e instanceof Error ? e.message : String(e));
  process.exit(1);
}
