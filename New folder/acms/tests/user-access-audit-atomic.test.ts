// Source-level guard (NOT a DB test): role/permission change and its audit row must share one transaction.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const src = fs.readFileSync(path.resolve(__dirname, '..', 'app/api/admin/user-access/route.ts'), 'utf8');
const patch = src.slice(src.indexOf('export async function PATCH'));
test('role change: user.update and USER_ACCESS_CHANGED audit are inside one $transaction', () => {
  const m = /\$transaction\(async\s*\(tx\)\s*=>\s*\{([\s\S]*?)\n \}\);/.exec(patch);
  assert.ok(m, 'no $transaction block in PATCH');
  assert.match(m![1], /tx\.user\.update\(/);
  assert.match(m![1], /writeAuditTx\(tx,[^)]*'USER_ACCESS_CHANGED'/);
});
test('role change: no standalone non-transactional audit() after the mutation', () => {
  assert.doesNotMatch(patch, /await audit\(/);
});
test('role change: only SUPER_ADMIN, SUPER_ADMIN/CITIZEN/self targets rejected', () => {
  assert.match(patch, /u\.role!=='SUPER_ADMIN'/);
  assert.match(patch, /t\.role==='SUPER_ADMIN'\|\|t\.role==='CITIZEN'\|\|t\.id===u\.id/);
});
