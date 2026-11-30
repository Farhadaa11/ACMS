import test from 'node:test'; import assert from 'node:assert/strict';
import * as E from '../src/index.mjs';
const approved = [{ category: 'SIGNED_FORM', required: true, state: 'APPROVED' }, { category: 'TAZKIRA', required: true, state: 'APPROVED' }, { category: 'PAYMENT_RECEIPT', required: true, state: 'MISSING' }];
const base = { trackingCode: 'T1', serviceCode: 'PASSPORT', serviceFeeRial: 5000000, deliveryMethod: 'POST', docItems: approved, issuedAtIso: '2026-12-02' };
test('فاکتور با مدارک تأییدشده: تعرفه + پیامک (اجباری) + پست', () => {
  const r = E.buildInvoice(base); assert.equal(r.ok, true);
  assert.deepEqual(r.invoice.lines.map((l) => l.code), ['SERVICE_FEE', 'POSTAL_DELIVERY', 'SMS_NOTIFICATION']);
  assert.equal(r.invoice.totalRial, 5000000 + 300000 + 1500000); assert.equal(r.invoice.totalToman, 680000);
});
test('تحویل حضوری: پیامک هست، پست نیست', () => {
  const r = E.buildInvoice({ ...base, deliveryMethod: 'PICKUP' }); assert.deepEqual(r.invoice.lines.map((l) => l.code), ['SERVICE_FEE', 'SMS_NOTIFICATION']);
});
test('رسید پرداخت‌نشده مانع فاکتور نیست، ولی مدرک تأییدنشده مانع است', () => {
  assert.equal(E.buildInvoice(base).ok, true);
  for (const state of ['PENDING', 'MISSING', 'REJECTED', 'NEEDS_CORRECTION']) {
    const r = E.buildInvoice({ ...base, docItems: [{ category: 'TAZKIRA', required: true, state }] });
    assert.equal(r.ok, false); assert.equal(r.code, 'DOCUMENTS_NOT_APPROVED'); assert.deepEqual(r.open, ['TAZKIRA']);
  }
});
test('مدرک اختیاری تأییدنشده مانع نیست', () => {
  assert.equal(E.buildInvoice({ ...base, docItems: [...approved, { category: 'DOCUMENT', required: false, state: 'PENDING' }] }).ok, true);
});
test('تعرفهٔ خدمت اجباری است و حدس زده نمی‌شود', () => {
  assert.throws(() => E.buildInvoice({ ...base, serviceFeeRial: undefined }), /SERVICE_TARIFF_REQUIRED/);
  assert.throws(() => E.buildInvoice({ ...base, serviceFeeRial: 10.5 }), /SERVICE_TARIFF_REQUIRED/);
});
test('رسید پرداخت: ردیف‌های فاکتور (پیامک و پست) در رسید هم هست', () => {
  const inv = E.buildInvoice(base).invoice;
  const r = E.buildPaymentReceipt({ invoice: inv, paidRial: inv.totalRial, paymentRef: 'P1', paidAtIso: '2026-12-02' });
  assert.equal(r.ok, true); assert.deepEqual(r.receipt.lines.map((l) => l.code), ['SERVICE_FEE', 'POSTAL_DELIVERY', 'SMS_NOTIFICATION']);
  assert.equal(r.receipt.paidRial, 6800000);
});
test('رسید: مبلغ کم/زیاد، پرداخت تکراری و دست‌کاری فاکتور رد می‌شود', () => {
  const inv = E.buildInvoice(base).invoice, ok = { invoice: inv, paymentRef: 'P1', paidAtIso: '2026-12-02' };
  assert.equal(E.buildPaymentReceipt({ ...ok, paidRial: inv.totalRial - 1 }).code, 'AMOUNT_MISMATCH');
  assert.equal(E.buildPaymentReceipt({ ...ok, paidRial: inv.totalRial + 1 }).code, 'AMOUNT_MISMATCH');
  assert.equal(E.buildPaymentReceipt({ ...ok, paidRial: inv.totalRial, knownPaymentRefs: ['P1'] }).code, 'DUPLICATE_PAYMENT');
  const forged = { ...inv, lines: inv.lines.map((l) => (l.code === 'SMS_NOTIFICATION' ? { ...l, amountRial: 0 } : l)), totalRial: inv.totalRial - 300000 };
  assert.equal(E.buildPaymentReceipt({ ...ok, invoice: forged, paidRial: forged.totalRial }).code, 'INVOICE_TAMPERED');
});
