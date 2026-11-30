import test from 'node:test';
import assert from 'node:assert/strict';
import { requiresVerifiedPaymentBeforeStep, requiresDedicatedStatusFlow, isFinanceWorkflowStep, isWorkflowStartableStatus, requiresDocumentApprovalBeforeLeavingStep } from '../lib/workflow-gates-core';
import { validateSteps, performActionWith, type StepDef } from '../lib/workflow-engine-core';

const step = (x: Partial<StepDef> = {}): StepDef => ({ order: 1, code: 'CASE_REVIEW', name: 'بررسی کنسولی', requiredPermission: 'case.review', ...x });

test('گام مالی از گیت پرداخت عبور نمی‌کند، اما گام بررسی کنسولی پرداخت تأییدشده می‌خواهد', () => {
  assert.equal(isFinanceWorkflowStep(step({ code: 'FINANCE_REVIEW', requiredPermission: 'finance.approve', approverRole: 'FINANCE' })), true);
  assert.equal(requiresVerifiedPaymentBeforeStep(step({ code: 'FINANCE_REVIEW', requiredPermission: 'finance.approve', approverRole: 'FINANCE' })), false);
  assert.equal(requiresVerifiedPaymentBeforeStep(step()), true);
  assert.equal(requiresVerifiedPaymentBeforeStep(step({ code: 'PROCESSING', requiredPermission: 'case.process' })), true);
});

test('گیت مدارک با نام سفارشی گام نیز از روی مجوز یا وضعیت مقصد اعمال می‌شود', () => {
  assert.equal(requiresDocumentApprovalBeforeLeavingStep(step({ code: 'CUSTOM_CHECK', requiredPermission: 'case.review' })), true);
  assert.equal(requiresDocumentApprovalBeforeLeavingStep(step({ code: 'CUSTOM_STEP', requiredPermission: 'document.verify' })), true);
  assert.equal(requiresDocumentApprovalBeforeLeavingStep(step({ code: 'CUSTOM_STEP', requiredPermission: 'req.custom', mapsToStatus: 'UNDER_REVIEW' })), true);
  assert.equal(requiresDocumentApprovalBeforeLeavingStep(step({ code: 'FINANCE_REVIEW', requiredPermission: 'finance.approve', approverRole: 'FINANCE' })), false);
});

test('برای پروندهٔ بایگانی‌شده، صادرشده، آمادهٔ تحویل یا بسته Workflow جدید شروع نمی‌شود', () => {
  for (const status of ['ARCHIVED', 'ISSUED', 'READY_FOR_PICKUP', 'COMPLETED', 'REJECTED', 'CANCELLED', 'UNKNOWN']) assert.equal(isWorkflowStartableStatus(status), false, status);
  for (const status of ['SUBMITTED', 'UNDER_REVIEW', 'NEEDS_CORRECTION', 'IN_PROGRESS']) assert.equal(isWorkflowStartableStatus(status), true, status);
});

test('وضعیت‌های بایگانی، صدور و نهایی از Workflow عمومی قابل نگاشت نیستند', () => {
  for (const status of ['ARCHIVED', 'ISSUED', 'READY_FOR_PICKUP', 'COMPLETED']) assert.equal(requiresDedicatedStatusFlow(status), true, status);
  assert.equal(requiresDedicatedStatusFlow('UNDER_REVIEW'), false);
  const invalid = validateSteps([step({ mapsToStatus: 'COMPLETED' })]);
  assert.deepEqual(invalid, ['DEDICATED_STATUS_FLOW_REQUIRED:CASE_REVIEW']);
});

function fakeWorkflowDb(request: any, tariffs: any[] = []) {
  const log = { instanceWrites: 0, actionWrites: 0, requestWrites: 0 };
  const tx = {
    workflowInstance: {
      findUnique: async () => ({ id: 'wi1', requestId: 'r1', versionId: 'v1', status: 'ACTIVE', currentStepOrder: 1, rev: 0 }),
      updateMany: async () => { log.instanceWrites++; return { count: 1 }; },
    },
    workflowAction: {
      findUnique: async () => null,
      findMany: async () => [],
      create: async () => { log.actionWrites++; return {}; },
    },
    workflowStep: { findMany: async () => [
      { order: 1, code: 'FINANCE_REVIEW', name: 'مالی', requiredPermission: 'finance.approve', approverRole: 'FINANCE', requireDistinctApprover: false, mapsToStatus: null },
      { order: 2, code: 'CASE_REVIEW', name: 'بررسی کنسولی', requiredPermission: 'case.review', approverRole: null, requireDistinctApprover: false, mapsToStatus: 'UNDER_REVIEW' },
    ] },
    consularRequest: {
      findUnique: async () => request,
      updateMany: async () => { log.requestWrites++; return { count: 1 }; },
    },
    requestEvent: { create: async () => ({}) },
    tariff: { findMany: async () => tariffs },
  };
  return { db: { $transaction: async (fn: any) => fn(tx) }, log };
}

const baseRequest = {
  id: 'r1', serviceId: 'svc1', applicantName: 'متقاضی', phone: '000', nationalId: null, trackingCode: 'ACMS-1',
  createdAt: new Date('2026-01-01T00:00:00Z'), consulateId: 'c1', formData: '{}', paymentStatus: 'UNPAID',
  user: { applicantProfile: null }, service: { code: 'PASSPORT', fee: 100 }, invoices: [], payments: [], status: 'SUBMITTED',
};

test('Workflow اجازهٔ ورود به بررسی کنسولی بدون فاکتور را نمی‌دهد و هیچ تغییری نمی‌نویسد', async () => {
  const { db, log } = fakeWorkflowDb(baseRequest);
  const result = await performActionWith({ db, retry: f => f(), canMove: () => true }, {
    instanceId: 'wi1', action: 'APPROVE', actor: { id: 'fin1', role: 'FINANCE', permissions: ['finance.approve'] }, idempotencyKey: 'key-no-invoice-1',
  });
  assert.deepEqual(result, { ok: false, code: 'INVOICE_NOT_ISSUED' });
  assert.deepEqual(log, { instanceWrites: 0, actionWrites: 0, requestWrites: 0 });
});

test('گام سفارشی با mapsToStatus=UNDER_REVIEW نمی‌تواند گیت مدارک را دور بزند', async () => {
  const log = { writes: 0 };
  const tx: any = {
    workflowInstance: { findUnique: async () => ({ id: 'wi1', requestId: 'r1', versionId: 'v1', status: 'ACTIVE', currentStepOrder: 1, rev: 0 }), updateMany: async () => { log.writes++; return { count: 1 }; } },
    workflowAction: { findUnique: async () => null, findMany: async () => [], create: async () => { log.writes++; } },
    workflowStep: { findMany: async () => [
      { order: 1, code: 'CUSTOM_STEP', name: 'گام سفارشی', requiredPermission: 'req.custom', mapsToStatus: 'UNDER_REVIEW' },
      { order: 2, code: 'PROCESSING', name: 'پردازش', requiredPermission: 'req.process', mapsToStatus: 'IN_PROGRESS' },
    ] },
    consularRequest: { findUnique: async () => baseRequest, updateMany: async () => { log.writes++; return { count: 1 }; } },
    document: { findMany: async () => [] },
  };
  const result = await performActionWith({ db: { $transaction: async (fn: any) => fn(tx) }, retry: f => f(), canMove: () => true }, {
    instanceId: 'wi1', action: 'APPROVE', actor: { id: 'reviewer', role: 'OFFICER', permissions: ['req.custom'] }, idempotencyKey: 'custom-step-doc-gate',
  });
  assert.equal(result.ok, false);
  assert.match((result as any).code, /^DOCUMENTS_NOT_APPROVED:/);
  assert.equal(log.writes, 0);
});

test('Workflow فقط با فاکتور پرداخت‌شده و پرداخت تأییدشده وارد بررسی کنسولی می‌شود', async () => {
  const request = { ...baseRequest, paymentStatus: 'PAID', invoices: [{ id: 'iv1', status: 'PAID' }], payments: [{ id: 'p1', status: 'APPROVED', invoiceId: 'iv1' }] };
  const { db, log } = fakeWorkflowDb(request);
  const result = await performActionWith({ db, retry: f => f(), canMove: (from, to) => from === 'SUBMITTED' && to === 'UNDER_REVIEW' }, {
    instanceId: 'wi1', action: 'APPROVE', actor: { id: 'fin1', role: 'FINANCE', permissions: ['finance.approve'] }, idempotencyKey: 'key-paid-case-1',
  });
  assert.deepEqual(result, { ok: true, replay: false, status: 'ACTIVE', currentStepOrder: 2 });
  assert.deepEqual(log, { instanceWrites: 1, actionWrites: 1, requestWrites: 1 });
});

test('شروع Workflow بررسی کنسولی برای پروندهٔ دارای تعرفه بدون فاکتور مسدود می‌شود', async () => {
  const { startInstanceWith } = await import('../lib/workflow-admin-core');
  const log = { created: 0 };
  const tx = {
    workflowDefinition: { findUnique: async () => ({ id: 'def1', serviceCode: 'PASSPORT', consulateId: null, code: 'PASSPORT-WF' }) },
    consularRequest: { findUnique: async () => ({ id: 'r1', consulateId: 'c1', status: 'SUBMITTED', paymentStatus: 'UNPAID', service: { code: 'PASSPORT', fee: 100 }, invoices: [], payments: [] }) },
    workflowVersion: { findFirst: async () => ({ id: 'v1', version: 1, steps: [{ order: 1, code: 'REVIEW', requiredPermission: 'case.review', slaHours: 8 }] }) },
    workflowInstance: { findFirst: async () => null, create: async () => { log.created++; return { id: 'wi1' }; } },
    tariff: { findMany: async () => [] },
  };
  const db = { $transaction: async (fn: any) => fn(tx) };
  const result = await startInstanceWith({ db, retry: f => f() }, { id: 'admin1', isSuper: true, consulateId: null }, { requestId: 'r1', definitionId: 'def1' });
  assert.deepEqual(result, { ok: false, code: 'INVOICE_NOT_ISSUED' });
  assert.equal(log.created, 0);
});

test('Workflow مخصوص یک خدمت برای درخواست خدمت دیگر قابل شروع نیست', async () => {
  const { startInstanceWith } = await import('../lib/workflow-admin-core');
  let versionLookups = 0;
  const tx = {
    workflowDefinition: { findUnique: async () => ({ id: 'def1', serviceCode: 'PASSPORT', consulateId: null, code: 'PASSPORT-WF' }) },
    consularRequest: { findUnique: async () => ({ id: 'r1', consulateId: 'c1', status: 'SUBMITTED', service: { code: 'VISA', fee: 0 }, invoices: [], payments: [] }) },
    workflowVersion: { findFirst: async () => { versionLookups++; return null; } },
    tariff: { findMany: async () => [] },
  };
  const db = { $transaction: async (fn: any) => fn(tx) };
  const result = await startInstanceWith({ db, retry: f => f() }, { id: 'admin1', isSuper: true, consulateId: null }, { requestId: 'r1', definitionId: 'def1' });
  assert.deepEqual(result, { ok: false, code: 'SERVICE_MISMATCH' });
  assert.equal(versionLookups, 0);
});

test('کلید idempotency متعلق به کاربر/عملیات دیگر پاسخ replay موفق نمی‌سازد', async () => {
  const tx = {
    workflowInstance: { findUnique: async () => ({ id: 'wi1', requestId: 'r1', versionId: 'v1', status: 'ACTIVE', currentStepOrder: 2, rev: 1 }) },
    workflowAction: { findUnique: async () => ({ actorId: 'another-user', action: 'APPROVE' }) },
  };
  const db = { $transaction: async (fn: any) => fn(tx) };
  const result = await performActionWith({ db, retry: f => f(), canMove: () => true }, {
    instanceId: 'wi1', action: 'APPROVE', actor: { id: 'user-2', role: 'OFFICER', permissions: [] }, idempotencyKey: 'same-key-from-other',
  });
  assert.deepEqual(result, { ok: false, code: 'IDEMPOTENCY_KEY_CONFLICT' });
});

test('رقابت کلید idempotency با P2002 نیز مالکیت عامل را بررسی می‌کند', async () => {
  const unique = Object.assign(new Error('unique'), { code: 'P2002' });
  const txDb = { $transaction: async () => { throw unique; } };
  const db = {
    ...txDb,
    workflowAction: { findUnique: async () => ({ actorId: 'original-actor', action: 'APPROVE' }) },
    workflowInstance: { findUnique: async () => ({ status: 'ACTIVE', currentStepOrder: 2 }) },
  };
  const result = await performActionWith({ db, retry: f => f(), canMove: () => true }, {
    instanceId: 'wi1', action: 'APPROVE', actor: { id: 'attacker', role: 'OFFICER', permissions: [] }, idempotencyKey: 'racing-key-0001',
  });
  assert.deepEqual(result, { ok: false, code: 'IDEMPOTENCY_KEY_CONFLICT' });
});

test('تعرفهٔ فعال حتی با service.fee صفر، بدون فاکتور اجازهٔ شروع بررسی نمی‌دهد', async () => {
  const { startInstanceWith } = await import('../lib/workflow-admin-core');
  const tx = {
    workflowDefinition: { findUnique: async () => ({ id: 'def1', serviceCode: 'PASSPORT', consulateId: null, code: 'PASSPORT-WF' }) },
    consularRequest: { findUnique: async () => ({ id: 'r1', serviceId: 'svc1', consulateId: 'c1', status: 'SUBMITTED', paymentStatus: 'UNPAID', service: { code: 'PASSPORT', fee: 0 }, invoices: [], payments: [] }) },
    workflowVersion: { findFirst: async () => ({ id: 'v1', version: 1, steps: [{ order: 1, code: 'REVIEW', requiredPermission: 'case.review', slaHours: 8 }] }) },
    workflowInstance: { findFirst: async () => null, create: async () => { throw new Error('must not create'); } },
    tariff: { findMany: async () => [{ id: 't1', serviceId: 'svc1', consulateId: null, priceUsdCents: 500, startsAt: new Date('2026-01-01'), endsAt: null }] },
  };
  const db = { $transaction: async (fn: any) => fn(tx) };
  const result = await startInstanceWith({ db, retry: f => f(), now: () => new Date('2026-11-27T00:00:00Z') }, { id: 'admin1', isSuper: true, consulateId: null }, { requestId: 'r1', definitionId: 'def1' });
  assert.deepEqual(result, { ok: false, code: 'INVOICE_NOT_ISSUED' });
});

test('گیت اقدام Workflow تعرفهٔ فعال را نیز در محاسبهٔ تعهد مالی لحاظ می‌کند', async () => {
  const tariff = [{ id: 't1', serviceId: 'svc1', consulateId: null, priceUsdCents: 500, startsAt: new Date('2026-01-01'), endsAt: null }];
  const { db, log } = fakeWorkflowDb({ ...baseRequest, service: { code: 'PASSPORT', fee: 0 } }, tariff);
  const result = await performActionWith({ db, retry: f => f(), canMove: () => true }, {
    instanceId: 'wi1', action: 'APPROVE', actor: { id: 'fin1', role: 'FINANCE', permissions: ['finance.approve'] }, idempotencyKey: 'key-tariff-no-invoice',
  });
  assert.deepEqual(result, { ok: false, code: 'INVOICE_NOT_ISSUED' });
  assert.deepEqual(log, { instanceWrites: 0, actionWrites: 0, requestWrites: 0 });
});

test('شروع گردش کار برای وضعیت‌های نهایی از مسیر مستقیم API نیز مسدود است', async () => {
  const { startInstanceWith } = await import('../lib/workflow-admin-core');
  for (const status of ['ARCHIVED', 'ISSUED', 'READY_FOR_PICKUP', 'COMPLETED', 'REJECTED']) {
    let versionLookups = 0;
    const tx = {
      workflowDefinition: { findUnique: async () => ({ id: 'def1', serviceCode: 'PASSPORT', consulateId: null, code: 'PASSPORT-WF' }) },
      consularRequest: { findUnique: async () => ({ id: 'r1', consulateId: 'c1', status, paymentStatus: 'PAID', service: { code: 'PASSPORT', fee: 0 }, invoices: [], payments: [] }) },
      workflowVersion: { findFirst: async () => { versionLookups++; return { id: 'v1', version: 1, steps: [{ order: 1, code: 'REVIEW', requiredPermission: 'case.review' }] }; } },
      workflowInstance: { findFirst: async () => null, create: async () => { throw new Error('must not create'); } },
      tariff: { findMany: async () => [] },
    };
    const result = await startInstanceWith({ db: { $transaction: async (fn: any) => fn(tx) }, retry: f => f() }, { id: 'admin1', isSuper: true, consulateId: null }, { requestId: 'r1', definitionId: 'def1' });
    assert.deepEqual(result, { ok: false, code: 'CLOSED' }, status);
    assert.equal(versionLookups, 0, status);
  }
});
