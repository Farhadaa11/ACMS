// استفاده: BACKUP_ENC_KEY=... npx tsx scripts/restore-backup.ts storage/backups/acms-....db.enc out.db
// فایل مقصد باید جدید باشد؛ این ابزار هرگز فایل موجود را بازنویسی نمی‌کند.
import { loadAcmsEnv } from './env-bootstrap.mjs';loadAcmsEnv();
import { restoreBackupToNewFile } from '../lib/backup-restore';

const [,, input, output] = process.argv;
const key = process.env.BACKUP_ENC_KEY || '';
if (!input || !output || key.length < 16) {
  console.error('usage: BACKUP_ENC_KEY=(dedicated key, min 16 chars) tsx scripts/restore-backup.ts <in.db.enc> <new-output-file>');
  process.exit(1);
}

try {
  const bytes = restoreBackupToNewFile(input, output, key);
  console.log(`OK restoredBytes=${bytes} -> ${output}`);
} catch (error) {
  console.error('BACKUP_RESTORE_FAILED:', error instanceof Error ? error.message : String(error));
  process.exit(1);
}
