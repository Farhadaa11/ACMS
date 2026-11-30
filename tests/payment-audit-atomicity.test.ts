// Source-level guard (NOT a DB test): financial state changes and their audit rows share one DB transaction.
// Runtime proof on PostgreSQL (forced audit failure => rollback; callback retry => idempotent) is still NOT RUN.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.env.ACMS_GUARD_ROOT || path.resolve(__dirname, '..');
const read = (f: string) => fs.readFileSync(path.join(root, f), 'utf8');
const cb = read('app/api/pay/callback/route.ts');
const start = read('app/api/pay/route.ts');

test('callback: PAYMENT_VERIFIED is written in the same transaction as the PENDING -> VERIFIED update', () => {
  const m = /db\.\$transaction\(async tx=>\{([\s\S]*?)return r\}\)/.exec(cb);
  assert.ok(m, 'verification is not inside a $transaction');
  assert.match(m![1], /tx\.payment\.updateMany\(\{where:\{id:pay\.id,status:'PENDING'\}/);
  assert.match(m![1], /writeAuditTx\(tx,undefined,'PAYMENT_VERIFIED'/);
});
test('callback: audit failure is not swallowed after a financial state change', () => {
  assert.doesNotMatch(cb, /audit\([^)]*\)\.catch\(\(\)=>\{\}\)/);
  assert.doesNotMatch(cb, /await audit\(/);
});
test('callback: unique-constraint (P2002) handling for gatewayTxId is preserved', () => {
  assert.match(cb, /\.code==='P2002'/);
  assert.match(cb, /else if\(uniqueTxConflict\)/);
});
test('pay/start: PAYMENT_STARTED is audited inside the reservation transaction, before it returns', () => {
  const i = start.indexOf("writeAuditTx(tx,ses?.id,'PAYMENT_STARTED'");
  assert.ok(i > 0);
  assert.ok(i > start.indexOf('tx.payment.create(') && i < start.indexOf('return created'));
  assert.doesNotMatch(start, /await audit\(/);
});
test('releaseFailed: optional in-transaction audit hook runs only after the conditional transition', () => {
  const p = read('lib/payment.ts');
  assert.match(p, /onTransitioned\?:\(tx:any\)=>Promise<void>/);
  assert.ok(p.indexOf('if(transitioned.count!==1)return false') < p.indexOf('await onTransitioned(tx)'));
  assert.doesNotMatch(p, /from '\.\/auth'/); // keeps the PG integration harness free of Next-only imports
});
