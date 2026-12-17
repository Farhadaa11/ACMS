import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { encryptBackupFile, decryptBackupFile } from '../lib/backup-stream.mjs';

const key = 'stage-23.16-dedicated-backup-key';

test('streaming backup encryption/decryption preserves bytes and creates private files', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'acms-backup-stream-'));
  try {
    const source = join(dir, 'source.dump'), encrypted = join(dir, 'backup.enc'), restored = join(dir, 'restored.dump');
    const payload = Buffer.concat([Buffer.from('PGDMP'), Buffer.alloc(2 * 1024 * 1024, 0x5a)]);
    writeFileSync(source, payload);
    await encryptBackupFile(source, encrypted, key);
    // POSIX mode bits are not meaningful on Windows (needs ACL protection instead).
    if (process.platform !== 'win32') assert.equal(statSync(encrypted).mode & 0o777, 0o600);
    await decryptBackupFile(encrypted, restored, key);
    assert.deepEqual(readFileSync(restored), payload);
    if (process.platform !== 'win32') assert.equal(statSync(restored).mode & 0o777, 0o600);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('streaming restore rejects tampering and removes partial plaintext', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'acms-backup-tamper-'));
  try {
    const source = join(dir, 'source.dump'), encrypted = join(dir, 'backup.enc'), restored = join(dir, 'restored.dump');
    writeFileSync(source, Buffer.from('PGDMP payload'));
    await encryptBackupFile(source, encrypted, key);
    const bytes = readFileSync(encrypted); bytes[bytes.length - 1] ^= 1; writeFileSync(encrypted, bytes);
    await assert.rejects(() => decryptBackupFile(encrypted, restored, key));
    assert.equal(existsSync(restored), false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('streaming backup never overwrites an existing artifact', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'acms-backup-exclusive-'));
  try {
    const source = join(dir, 'source.dump'), target = join(dir, 'backup.enc');
    writeFileSync(source, Buffer.from('PGDMP payload')); writeFileSync(target, Buffer.from('keep'));
    await assert.rejects(() => encryptBackupFile(source, target, key), /BACKUP_OUTPUT_EXISTS/);
    assert.equal(readFileSync(target).toString(), 'keep');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
