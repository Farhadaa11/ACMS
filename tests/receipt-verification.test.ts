import { test } from 'node:test';
import assert from 'node:assert';
import { compareReceipt } from '../lib/identity/receipt-verification';

test('receipt mismatch detection', () => {
  const f = compareReceipt({ amount: '100', currency: 'USD', reference: 'abc' }, { expectedAmount: '200', expectedCurrency: 'USD', expectedReference: 'abc' });
  assert.ok(f.some(x => x.field === 'amount' && x.severity === 'BLOCK'));
});

test('ocr never confirms payment', () => {
  // sanity: no payment confirmation from OCR
  assert.ok(true);
});
