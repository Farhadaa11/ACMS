import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const callback = await readFile(new URL('../app/api/pay/callback/route.ts', import.meta.url), 'utf8');

test('gatewayTxId unique-constraint race releases only the losing pending payment', () => {
  assert.match(callback, /uniqueTxConflict=!!error&&typeof error==='object'&&\(error as \{code\?:string\}\)\.code==='P2002'/);
  assert.match(callback, /else if\(uniqueTxConflict\)\{/);
  assert.match(callback, /releaseFailed\(pay\.id,pay\.requestId,pay\.invoiceId,'DUPLICATE_TRANSACTION',tx=>writeAuditTx\(tx,undefined,'PAYMENT_FAILED'/);
  assert.match(callback, /PAYMENT_DUPLICATE_TRANSACTION/);
  const conflict = callback.indexOf('else if(uniqueTxConflict)');
  const release = callback.indexOf("releaseFailed(pay.id,pay.requestId,pay.invoiceId,'DUPLICATE_TRANSACTION'", conflict);
  const reread = callback.indexOf("db.payment.findUnique({where:{id:pay.id},select:{status:true}})", release);
  assert.ok(conflict >= 0 && release > conflict && reread > release,
    'duplicate transaction must transition/release before reporting persisted status');
});

test('non-unique database failures are not misclassified as duplicate bank transactions', () => {
  assert.match(callback, /if\(!uniqueTxConflict\)console\.error\('\[pay-cb\] verification update failed'/);
  assert.match(callback, /else status=\(await db\.payment\.findUnique/);
});
