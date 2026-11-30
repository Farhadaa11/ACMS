import test from 'node:test'; import assert from 'node:assert/strict';
import { performActionWith } from '../lib/workflow-engine-core';
const steps = [
  { order: 1, code: 'DOCUMENT_REVIEW', name: 'بازبینی مدارک', requiredPermission: 'case.review', requireDistinctApprover: false, mapsToStatus: null },
  { order: 2, code: 'FINAL', name: 'تأیید نهایی', requiredPermission: 'case.approve', mapsToStatus: null },
];
function fakeDb(serviceCode: string, docs: any[], formData = '{}') {
  const state = { updated: 0 };
  const tx: any = {
    workflowInstance: { findUnique: async () => ({ id: 'i1', requestId: 'r1', versionId: 'v1', status: 'ACTIVE', currentStepOrder: 1, rev: 1 }), updateMany: async () => { state.updated++; return { count: 1 }; } },
    workflowAction: { findUnique: async () => null, findMany: async () => [], create: async () => ({}) },
    workflowStep: { findMany: async () => steps },
    consularRequest: { findUnique: async () => ({ id: 'r1', status: 'IN_REVIEW', consulateId: null, formData, service: { code: serviceCode } }) },
    document: { findMany: async () => docs },
  };
  return { db: { $transaction: async (f: any) => f(tx) }, state };
}
const actor = { id: 'u1', role: 'EMPLOYEE', permissions: ['case.review'] };
const run = (db: any) => performActionWith({ db, retry: (f: any) => f(), canMove: () => true }, { instanceId: 'i1', action: 'APPROVE', actor, idempotencyKey: 'key-12345678' });
const ok = (c: string) => ({ category: c, status: 'APPROVED', version: 1 });
test('خدمت تولد: بدون سند تولد تأییدشده نمی‌گذرد', async () => {
  const { db, state } = fakeDb('BIRTH', [ok('SIGNED_FORM'), ok('PHOTO'), ok('TAZKIRA')]);
  const r: any = await run(db); assert.equal(r.ok, false); assert.match(r.code, /^DOCUMENTS_NOT_APPROVED:.*BIRTH_CERT/); assert.equal(state.updated, 0);
});
test('رسید پرداخت معلق مانع کارمند نیست (مسئولیت مالی است)', async () => {
  const { db } = fakeDb('VISA', [ok('SIGNED_FORM'), ok('PHOTO'), ok('PASSPORT'), { category: 'PAYMENT_RECEIPT', status: 'PENDING', version: 1 }]);
  assert.equal(((await run(db)) as any).ok, true);
});
test('مدرک ردشده در آخرین نسخه مانع عبور است', async () => {
  const { db } = fakeDb('VISA', [ok('SIGNED_FORM'), ok('PHOTO'), ok('PASSPORT'), { category: 'PHOTO', status: 'REJECTED', version: 2 }]);
  const r: any = await run(db); assert.equal(r.ok, false); assert.match(r.code, /PHOTO/);
});
