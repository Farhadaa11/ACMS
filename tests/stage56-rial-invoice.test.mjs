import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../'+p, import.meta.url), 'utf8');

test('Stage 56: invoice issuance stores new totals and line items as IRR', () => {
  const s = read('lib/invoice.ts');
  assert.match(s, /convertedAmount:totalRial,convertedCurrency:'IRR'/);
  assert.match(s, /unitAmount:tomanToRial\(x\.unitAmount\),amount:tomanToRial\(x\.amount\)/);
  assert.match(s, /Number\.isSafeInteger\(totalRial\)/);
});

test('Stage 56: payment UI and bank transfer instructions show Rial only', () => {
  const page = read('app/pay/page.tsx');
  const bank = read('components/pay/BankDetails.tsx');
  assert.match(page, /fa\(inv\.convertedRial\)\} ریال/);
  assert.match(page, /مبلغ \(ریال\)/);
  assert.doesNotMatch(page, /convertedToman|تومان/);
  assert.match(bank, /amount\.toLocaleString\('fa-IR'\)\} ریال/);
});

test('Stage 56: both payment methods submit server-derived Rial amounts', () => {
  const gateway = read('app/api/pay/route.ts');
  const manual = read('app/api/pay/manual/route.ts');
  assert.match(gateway, /invoiceAmountRial\(inv\.convertedAmount,inv\.convertedCurrency\)/);
  assert.match(gateway, /currency='IRR'/);
  assert.match(manual, /compareReceiptOcr/);
  assert.match(manual, /amount:amountRial[^\n]*currency:'IRR'/);
  assert.match(manual, /amount:amountRial[^\n]*currency:'IRR'/);
});

test('Stage 56: finance reconciles new Rial payments and old Toman invoices safely', () => {
  const finance = read('lib/finance-core.ts');
  assert.match(finance, /expectedPaymentAmount/);
  assert.match(finance, /invoiceCurrency==='IRT'\?inv\.convertedAmount\*10/);
  assert.match(finance, /paymentCurrency==='IRR'/);
});
