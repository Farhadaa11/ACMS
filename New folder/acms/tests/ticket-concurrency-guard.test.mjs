import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const route = await readFile(new URL('../app/api/admin/tickets/[id]/route.ts', import.meta.url), 'utf8');

test('ticket PATCH uses the read snapshot version to reject concurrent writes', () => {
  assert.match(route, /where:\s*\{\s*id,\s*status:\s*ticket\.status,\s*updatedAt:\s*ticket\.updatedAt\s*\}/);
  assert.match(route, /r\.count !== 1/);
  assert.match(route, /تیکت هم‌زمان تغییر کرده است/);
});

test('ticket updates and revocation of open document grants remain in one transaction', () => {
  assert.match(route, /db\.\$transaction\(async \(tx\)/);
  assert.match(route, /documentAccessGrant\.updateMany/);
  assert.match(route, /writeAuditTx\(tx/);
});
