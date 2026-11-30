import test from 'node:test'; import assert from 'node:assert/strict';
import { REQUEST_STATUSES } from '../lib/request-status.ts';
import { REQUEST_STATUS_FA, PAYMENT_STATUS_FA, nextAction, parseListQuery } from '../lib/my-applications-core.ts';
const future = new Date(Date.now() + 86400000), past = new Date(Date.now() - 86400000);
test('هر وضعیت واقعی پرونده برچسب فارسی دارد و وضعیت ساختگی نیست', () => {
  for (const s of REQUEST_STATUSES) assert.ok(REQUEST_STATUS_FA[s], s);
  assert.deepEqual(Object.keys(REQUEST_STATUS_FA).sort(), [...REQUEST_STATUSES].sort());
  assert.deepEqual(Object.keys(PAYMENT_STATUS_FA).sort(), ['PAID', 'PENDING_APPROVAL', 'UNPAID']);
});
test('پرداخت‌نشده با فاکتور معتبر ← ادامه پرداخت؛ منقضی/لغو ← صدور مجدد', () => {
  assert.equal(nextAction({ status: 'SUBMITTED', paymentStatus: 'UNPAID', fee: 10, invoice: { status: 'ISSUED', validUntil: future } }), 'CONTINUE_PAYMENT');
  assert.equal(nextAction({ status: 'SUBMITTED', paymentStatus: 'UNPAID', fee: 10, invoice: { status: 'ISSUED', validUntil: past } }), 'REISSUE_INVOICE');
  assert.equal(nextAction({ status: 'SUBMITTED', paymentStatus: 'UNPAID', fee: 10, invoice: { status: 'VOID', validUntil: future } }), 'REISSUE_INVOICE');
  assert.equal(nextAction({ status: 'SUBMITTED', paymentStatus: 'UNPAID', fee: 10, invoice: null }), 'CONTINUE_PAYMENT');
});
test('سایر اقدام‌ها: نقص مدارک، مالی، تحویل، پایان، رد', () => {
  assert.equal(nextAction({ status: 'NEEDS_CORRECTION', paymentStatus: 'UNPAID', fee: 10 }), 'FIX_DOCUMENTS');
  assert.equal(nextAction({ status: 'SUBMITTED', paymentStatus: 'PENDING_APPROVAL', fee: 10 }), 'WAIT_FINANCE');
  assert.equal(nextAction({ status: 'UNDER_REVIEW', paymentStatus: 'PAID', fee: 10 }), 'WAIT_REVIEW');
  assert.equal(nextAction({ status: 'READY_FOR_PICKUP', paymentStatus: 'PAID', fee: 10 }), 'PICKUP');
  assert.equal(nextAction({ status: 'COMPLETED', paymentStatus: 'PAID', fee: 10 }), 'DONE');
  assert.equal(nextAction({ status: 'REJECTED', paymentStatus: 'UNPAID', fee: 10 }), 'NONE');
  assert.equal(nextAction({ status: 'SUBMITTED', paymentStatus: 'UNPAID', fee: 0 }), 'WAIT_REVIEW');
});
test('پارامترهای فهرست محدود و پاک‌سازی می‌شوند', () => {
  const q = parseListQuery(new URLSearchParams({ page: '-5', pageSize: '9999', status: 'HACK', pay: 'PAID', q: " trk-1'; DROP", sort: 'x', service: 'PASS PORT!' }));
  assert.equal(q.page, 1); assert.equal(q.pageSize, 50); assert.equal(q.status, ''); assert.equal(q.pay, 'PAID');
  assert.equal(q.q, 'TRK-1DROP'); assert.equal(q.sort, 'new'); assert.equal(q.service, 'PASSPORT');
  assert.equal(parseListQuery(new URLSearchParams('')).pageSize, 10);
});
