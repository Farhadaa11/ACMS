import { closeSync, existsSync, openSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { decryptBackup } from './backup-core';

/** Restore decrypted backup to a new file without ever replacing an existing target. */
export function restoreBackupToNewFile(inputPath: string, outputPath: string, secret: string): number {
  if (!inputPath || !outputPath) throw new Error('مسیر ورودی و خروجی الزامی است.');
  if (existsSync(outputPath)) throw new Error('RESTORE_TARGET_EXISTS: فایل مقصد از قبل وجود دارد؛ مسیر جدید انتخاب کنید.');

  const encrypted = readFileSync(inputPath);
  const plain = decryptBackup(encrypted, secret);
  if (!plain.length) throw new Error('RESTORE_EMPTY_PAYLOAD: دادهٔ پشتیبان خالی است.');

  // O_EXCL ('wx') closes the check/write race and prevents accidental overwrite.
  let fd: number | undefined;
  let created = false;
  try {
    fd = openSync(outputPath, 'wx', 0o600);
    created = true;
    writeFileSync(fd, plain);
    closeSync(fd);
    fd = undefined;
    return plain.length;
  } catch (error) {
    if (fd !== undefined) {
      try { closeSync(fd); } catch { /* preserve original error */ }
    }
    if (created) {
      try { unlinkSync(outputPath); } catch { /* preserve original error */ }
    }
    throw error;
  }
}
