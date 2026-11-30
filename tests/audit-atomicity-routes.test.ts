// Source-level guard (NOT a DB test): sensitive mutations and their audit row share one DB transaction.
// Runtime proof (rollback when audit insert fails) needs PostgreSQL and is listed in ACMS_REMAINING_WORK.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.env.ACMS_GUARD_ROOT || path.resolve(__dirname, '..');
const read = (f: string) => fs.readFileSync(path.join(root, f), 'utf8');

const CASES: Array<{ file: string; action: RegExp; mutation: RegExp }> = [
  { file: 'app/api/admin/user-access/mfa-reset/route.ts', action: /MFA_RESET_BY_ADMIN/, mutation: /resetMfa\(target\.id,\s*tx\)/ },
  { file: 'app/api/admin/tariffs/route.ts', action: /TARIFF_CHANGED/, mutation: /tx\.tariff\.create\(/ },
  { file: 'app/api/admin/tariffs/route.ts', action: /TARIFF_ENDED/, mutation: /tx\.tariff\.update\(/ },
  { file: 'app/api/admin/branches/route.ts', action: /BRANCH_CREATED/, mutation: /tx\.consulate\.create\(/ },
  { file: 'app/api/admin/branches/route.ts', action: /BRANCH_UPDATED/, mutation: /tx\.consulate\.update\(/ },
  { file: 'app/api/pay/manual/route.ts', action: /BANK_RECEIPT_SUBMITTED/, mutation: /tx\.payment\.create\(/ },
  { file: 'app/api/admin/requests/approvals/route.ts', action: /REQUEST_APPROVAL_APPROVED/, mutation: /tx\.requestApproval\.updateMany\(/ },
];

for (const c of CASES) {
  test(`${c.file}: ${c.action.source} audited in same transaction as its mutation`, () => {
    const s = read(c.file);
    assert.match(s, c.mutation, 'mutation is not executed through the transaction client');
    const a = s.search(c.action);
    assert.ok(a >= 0, 'audit action missing');
    // the audit call must be a writeAuditTx(tx, ...) call
    const around = s.slice(Math.max(0, a - 120), a + 10);
    assert.match(around, /writeAuditTx\(tx,/, 'audit is not written with writeAuditTx(tx, ...)');
  });
}
for (const f of [...new Set(CASES.map(c => c.file))]) {
  test(`${f}: no standalone non-transactional audit() call`, () => {
    assert.doesNotMatch(read(f), /(^|[^A-Za-z])await audit\(/m);
  });
}
test('lib/mfa.resetMfa accepts a transaction client and defaults to db', () => {
  assert.match(read('lib/mfa.ts'), /resetMfa\(userId: string, client: any = db\)/);
});
test('pay/manual: audit is written before the transaction callback returns', () => {
  const s = read('app/api/pay/manual/route.ts');
  assert.ok(s.indexOf("writeAuditTx(tx,s.id,'BANK_RECEIPT_SUBMITTED'") < s.indexOf('return created;'));
});
