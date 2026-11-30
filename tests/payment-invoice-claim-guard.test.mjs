import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const gateway = await readFile(new URL('../app/api/pay/route.ts', import.meta.url), 'utf8');
const manual = await readFile(new URL('../app/api/pay/manual/route.ts', import.meta.url), 'utf8');

test('gateway payment atomically claims only a still-issued, unexpired invoice', () => {
  assert.match(gateway, /tx\.invoice\.updateMany\(\{where:\{id:inv\.id,requestId:r\.id,status:'ISSUED',validUntil:\{gt:now\}\},data:\{status:'PENDING_APPROVAL'\}\}\)/);
  assert.match(gateway, /if\(invoiceReserved\.count!==1\)throw new PayError\('INVOICE_NO_LONGER_PAYABLE'/);
  const claim = gateway.indexOf('const invoiceReserved=');
  const create = gateway.indexOf('const created=await tx.payment.create');
  assert.ok(claim >= 0 && create > claim, 'invoice claim must precede payment creation');
  assert.doesNotMatch(gateway, /tx\.invoice\.update\(\{where:\{id:inv\.id\}/);
});

test('manual receipt atomically claims only a still-issued, unexpired invoice and cleans up on conflict', () => {
  assert.match(manual, /tx\.invoice\.updateMany\(\{where:\{id:inv\.id,requestId:r\.id,status:'ISSUED',validUntil:\{gt:now\}\},data:\{status:'PENDING_APPROVAL'\}\}\)/);
  assert.match(manual, /if\(invoiceReserved\.count!==1\)throw new Error\('INVOICE_NO_LONGER_PAYABLE'\)/);
  assert.match(manual, /if\(e\?\.message==='INVOICE_NO_LONGER_PAYABLE'\)return err\(/);
  assert.match(manual, /if\(stored\)await removeStored\(stored\)/);
  const claim = manual.indexOf('const invoiceReserved=');
  const create = manual.indexOf('const created=await tx.payment.create');
  assert.ok(claim >= 0 && create > claim, 'invoice claim must precede payment creation');
});
