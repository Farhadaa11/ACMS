import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, openSync, readSync, closeSync, writeFileSync, unlinkSync, statSync } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import { dirname, basename, join } from 'node:path';

const MAGIC = Buffer.from('ACMB1');
const HEADER_BYTES = 49;
const keyFor = (secret, salt) => {
  if (!secret || Buffer.byteLength(secret, 'utf8') < 16) throw new Error('BACKUP_ENC_KEY must contain at least 16 bytes.');
  return scryptSync(secret, salt, 32);
};
const safeRemove = (file) => { try { unlinkSync(file); } catch {} };

/** Stream-encrypt a large backup without buffering the database dump in RAM. Output is exclusive and mode 0600. */
export async function encryptBackupFile(inputPath, outputPath, secret) {
  if (!inputPath || !outputPath || existsSync(outputPath)) throw new Error('BACKUP_OUTPUT_EXISTS_OR_PATH_INVALID');
  const salt = randomBytes(16), iv = randomBytes(12);
  const cipherPath = join(dirname(outputPath), `.${basename(outputPath)}.${randomBytes(8).toString('hex')}.cipher.tmp`);
  const cipher = createCipheriv('aes-256-gcm', keyFor(secret, salt), iv);
  let outputCreated = false;
  try {
    await pipeline(createReadStream(inputPath), cipher, createWriteStream(cipherPath, { flags: 'wx', mode: 0o600 }));
    const tag = cipher.getAuthTag();
    writeFileSync(outputPath, Buffer.concat([MAGIC, salt, iv, tag]), { flag: 'wx', mode: 0o600 });
    outputCreated = true;
    await pipeline(createReadStream(cipherPath), createWriteStream(outputPath, { flags: 'a', mode: 0o600 }));
    return statSync(outputPath).size;
  } catch (error) {
    if (outputCreated) safeRemove(outputPath);
    throw error;
  } finally { safeRemove(cipherPath); }
}

/** Stream-decrypt and authenticate a backup to a new exclusive file. Partial plaintext is removed on any error. */
export async function decryptBackupFile(inputPath, outputPath, secret) {
  if (!inputPath || !outputPath || existsSync(outputPath)) throw new Error('RESTORE_OUTPUT_EXISTS_OR_PATH_INVALID');
  const size = statSync(inputPath).size;
  if (size <= HEADER_BYTES) throw new Error('BACKUP_FILE_TOO_SMALL');
  const fd = openSync(inputPath, 'r');
  const header = Buffer.alloc(HEADER_BYTES);
  try { if (readSync(fd, header, 0, HEADER_BYTES, 0) !== HEADER_BYTES) throw new Error('BACKUP_HEADER_TRUNCATED'); }
  finally { closeSync(fd); }
  if (!header.subarray(0, 5).equals(MAGIC)) throw new Error('BACKUP_MAGIC_INVALID');
  const decipher = createDecipheriv('aes-256-gcm', keyFor(secret, header.subarray(5, 21)), header.subarray(21, 33));
  decipher.setAuthTag(header.subarray(33, 49));
  let outputCreated = false;
  try {
    writeFileSync(outputPath, Buffer.alloc(0), { flag: 'wx', mode: 0o600 });
    outputCreated = true;
    await pipeline(createReadStream(inputPath, { start: HEADER_BYTES }), decipher, createWriteStream(outputPath, { flags: 'a', mode: 0o600 }));
    const plainSize = statSync(outputPath).size;
    if (!plainSize) throw new Error('BACKUP_PLAINTEXT_EMPTY');
    return plainSize;
  } catch (error) {
    if (outputCreated) safeRemove(outputPath);
    throw error;
  }
}
