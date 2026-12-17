import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const payment = await readFile(new URL('../lib/payment.ts', import.meta.url), 'utf8');
const callback = await readFile(new URL('../app/api/pay/callback/route.ts', import.meta.url), 'utf8');

test('failed payment releases request and invoice only after conditional PENDING -> FAILED succeeds', () => {
  assert.match(payment, /db\.\$transaction\(async tx\s*=>/);
  assert.match(payment, /where:\s*\{\s*id:paymentId,requestId,status:'PENDING'\s*\}/);
  assert.match(payment, /if\(transitioned\.count!==1\)return false/);
  const guard = payment.indexOf('if(transitioned.count!==1)return false');
  const requestRelease = payment.indexOf('tx.consularRequest.updateMany');
  const invoiceRelease = payment.indexOf('tx.invoice.updateMany');
  assert.ok(guard >= 0 && requestRelease > guard && invoiceRelease > requestRelease);
  assert.match(payment, /requestId,status:'PENDING_APPROVAL'/);
  assert.match(payment, /invoiceId,requestId,status:'PENDING_APPROVAL'/);
});

test('callback reports persisted status after a concurrent failure/success race', () => {
  assert.match(callback, /await releaseFailed\(pay\.id,pay\.requestId,pay\.invoiceId,d\.code,tx=>writeAuditTx\(tx,undefined,'PAYMENT_FAILED'/);
  assert.match(callback, /status=\(await db\.payment\.findUnique\(\{where:\{id:pay\.id\},select:\{status:true\}\}\)\)\?\.status\?\?pay\.status/);
  // Stage 5: PAYMENT_FAILED audit is written inside releaseFailed's transaction (only when the PENDING -> FAILED transition happened).
  assert.doesNotMatch(callback, /await audit\(/);
  assert.match(payment, /if\(onTransitioned\)await onTransitioned\(tx\)/);
  assert.ok(payment.indexOf('if(transitioned.count!==1)return false') < payment.indexOf('onTransitioned(tx)'));
});
