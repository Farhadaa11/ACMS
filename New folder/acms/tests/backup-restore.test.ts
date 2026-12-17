import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, statSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { encryptBackup } from '../lib/backup-core';
import { restoreBackupToNewFile } from '../lib/backup-restore';

const key = 'dedicated-test-backup-secret';

test('restore creates a private new file and preserves payload', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'acms-restore-'));
  try {
    const input = path.join(dir, 'backup.db.enc');
    const output = path.join(dir, 'restored.db');
    const payload = Buffer.from('SQLite format 3\0test-payload');
    writeFileSync(input, encryptBackup(payload, key));
    assert.equal(restoreBackupToNewFile(input, output, key), payload.length);
    assert.deepEqual(readFileSync(output), payload);
    // POSIX mode bits are not meaningful on Windows (needs ACL protection instead).
    if (process.platform !== 'win32') assert.equal(statSync(output).mode & 0o777, 0o600);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('restore refuses to overwrite an existing target', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'acms-restore-'));
  try {
    const input = path.join(dir, 'backup.db.enc');
    const output = path.join(dir, 'important.db');
    const original = Buffer.from('do-not-overwrite');
    writeFileSync(input, encryptBackup(Buffer.from('restored-data'), key));
    writeFileSync(output, original);
    assert.throws(() => restoreBackupToNewFile(input, output, key), /RESTORE_TARGET_EXISTS/);
    assert.deepEqual(readFileSync(output), original);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('restore rejects a wrong key and leaves no output behind', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'acms-restore-'));
  try {
    const input = path.join(dir, 'backup.db.enc');
    const output = path.join(dir, 'restored.db');
    writeFileSync(input, encryptBackup(Buffer.from('payload'), key));
    assert.throws(() => restoreBackupToNewFile(input, output, 'incorrect-backup-key'));
    assert.equal(existsSync(output), false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
