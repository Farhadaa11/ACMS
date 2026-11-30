import test from 'node:test'; import assert from 'node:assert/strict';
import { slotsFor, checklist, readiness, readyToSubmit, SERVICE_DOC_SLOTS, DOC_LABEL_FA } from '../lib/service-docs-core.ts';
test('هر خدمت فهرست مستقل دارد و همهٔ categoryها برچسب فارسی دارند', () => {
  for (const [code, slots] of Object.entries(SERVICE_DOC_SLOTS)) for (const s of slots) assert.ok(DOC_LABEL_FA[s.category], code + ':' + s.category);
  assert.notDeepEqual(slotsFor('PASSPORT').map(s => s.category), slotsFor('BIRTH').map(s => s.category));
});
test('پاسپورت قبلی فقط برای تمدید الزامی است', () => {
  const req = (t: string) => slotsFor('PASSPORT', { type: t }).find(s => s.category === 'PREV_PASSPORT')!.required;
  assert.equal(req('تمدید'), true); assert.equal(req('صدور جدید'), false);
});
test('خدمت ناشناخته fail-closed: فرم امضاشده و رسید', () => {
  assert.deepEqual(slotsFor('NOPE').filter(s => s.required).map(s => s.category), ['SIGNED_FORM', 'PAYMENT_RECEIPT']);
});
test('آخرین نسخه ملاک است و مالی فقط رسید را می‌بیند', () => {
  const docs = [{ category: 'PAYMENT_RECEIPT', status: 'REJECTED', version: 1 }, { category: 'PAYMENT_RECEIPT', status: 'APPROVED', version: 2 }];
  const c = checklist('BIRTH', {}, docs);
  assert.equal(readiness(c, 'FINANCE').ok, true);
  const st = readiness(c, 'STAFF'); assert.equal(st.ok, false); assert.ok(st.missing.includes('BIRTH_CERT'));
});
test('ردشده یا نیازمند اصلاح مانع می‌شود', () => {
  const c = checklist('BIRTH', {}, [{ category: 'PAYMENT_RECEIPT', status: 'NEEDS_CORRECTION', version: 1 }]);
  assert.deepEqual(readiness(c, 'FINANCE').blocked, ['PAYMENT_RECEIPT']);
});
test('رسید قبل از صدور فاکتور برای ارسال لازم نیست', () => {
  const c = checklist('OTHER', {}, [{ category: 'SIGNED_FORM', status: 'PENDING', version: 1 }]);
  assert.equal(readyToSubmit(c, { invoiceIssued: false }).ok, true);
  assert.deepEqual(readyToSubmit(c, { invoiceIssued: true }).missing, ['PAYMENT_RECEIPT']);
});
import { citizenMissing } from '../lib/service-docs-core';
import { renderInvoiceSheet, parseLineItems } from '../lib/service-form-core';
test('citizenMissing: رسید حساب نمی‌شود و ردشده جزو ناقص است', () => {
  const c = checklist('BIRTH', {}, [{ category: 'SIGNED_FORM', status: 'APPROVED', version: 1 }, { category: 'PHOTO', status: 'REJECTED', version: 1 }]);
  assert.deepEqual(citizenMissing(c).map(i => i.category).sort(), ['BIRTH_CERT', 'RELATIVE_ID', 'TAZKIRA']);
});
test('فاکتور: ریز اقلام نامعتبر فهرست خالی است و XSS escape می‌شود', () => {
  assert.deepEqual(parseLineItems('{bad'), []); assert.deepEqual(parseLineItems('[{"title":1}]'), []);
  const h = renderInvoiceSheet({ number: 'INV-1', trackingCode: 'ACMS-1', applicantName: '<b>x</b>', serviceTitle: 's', issuedAt: new Date(0), validUntil: new Date(0), generatedAt: new Date(0), items: parseLineItems('[{"title":"خدمت","quantity":1,"unitAmount":10,"amount":10}]'), total: 10, currency: 'IRT', discount: 0, status: 'ISSUED', paymentStatus: 'UNPAID' });
  assert.ok(h.includes('خدمت') && !h.includes('<b>x</b>'));
});
