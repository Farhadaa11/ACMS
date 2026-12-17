// Stage 35-2: اعتبارسنجی مرجع گام‌های گردش‌کار (مجوز/وضعیت/نقش ناشناخته رد می‌شود). منطق خالص + db درون‌حافظه.
import test from 'node:test';
import assert from 'node:assert/strict';
import { validateSteps, type StepDef } from '../lib/workflow-engine-core.ts';
import { createDefinitionWith, replaceDraftStepsWith, publishVersionWith } from '../lib/workflow-admin-core.ts';
import { PERMISSIONS, ROLES } from '../lib/rbac-core.ts';
import { REQUEST_STATUSES } from '../lib/request-status.ts';

const known = { permissions: PERMISSIONS, statuses: REQUEST_STATUSES, roles: ROLES.filter(r => r !== 'CITIZEN') };
const ok: StepDef[] = [
  { order: 1, code: 'REVIEW', name: 'بررسی', requiredPermission: 'case.review', mapsToStatus: 'UNDER_REVIEW', slaHours: 8 },
  { order: 2, code: 'MANAGER', name: 'مدیر', requiredPermission: 'case.approve', approverRole: 'DEPT_MANAGER', mapsToStatus: 'MANAGER_APPROVED' },
];

test('گام‌های معتبر با مجموعه‌های مرجع واقعی پروژه پذیرفته می‌شوند', () => {
  assert.deepEqual(validateSteps(ok, known), []);
});
test('مجوز/وضعیت/نقش ناشناخته رد می‌شود؛ بدون known رفتار قبلی حفظ است', () => {
  const bad = [{ ...ok[0], requiredPermission: 'case.reveiw' }, { ...ok[1], mapsToStatus: 'DONE', approverRole: 'CITIZEN' }];
  assert.deepEqual(validateSteps(bad, known), ['UNKNOWN_PERMISSION:REVIEW', 'UNKNOWN_STATUS:MANAGER', 'UNKNOWN_ROLE:MANAGER']);
  assert.deepEqual(validateSteps(bad), []); // سازگاری رو به عقب
});
test('mapsToStatus و approverRole اختیاری‌اند (خالی خطا نیست)', () => {
  assert.deepEqual(validateSteps([{ order: 1, code: 'A1', name: 'الف', requiredPermission: 'case.review', mapsToStatus: null, approverRole: null }], known), []);
});

// db که هر دسترسی به آن را ثبت می‌کند: اعتبارسنجی باید قبل از هر نوشتن/تراکنش رد کند.
const spyDb = () => { const s = { tx: 0 }; return { s, $transaction: async (f: any) => { s.tx++; return f(tx) } }; };
let tx: any;
const w = { id: 'u1', isSuper: true, consulateId: null };
test('create: گام نامعتبر قبل از شروع تراکنش با INVALID_STEPS رد می‌شود و جزئیات دارد', async () => {
  const db = spyDb();
  const r: any = await createDefinitionWith({ db, retry: f => f(), known }, w, { code: 'WF-1', name: 'تست', consulateId: null, steps: [{ ...ok[0], mapsToStatus: 'NOPE' }] });
  assert.equal(r.ok, false); assert.equal(r.code, 'INVALID_STEPS'); assert.equal(r.detail, 'UNKNOWN_STATUS:REVIEW');
  assert.equal(db.s.tx, 0);
});
test('replace-draft: همان اعتبارسنجی؛ بدون known همان رفتار قبلی', async () => {
  const db = spyDb();
  const r: any = await replaceDraftStepsWith({ db, retry: f => f(), known }, w, { versionId: 'v1', steps: [{ ...ok[0], requiredPermission: 'x.y' }] });
  assert.equal(r.code, 'INVALID_STEPS'); assert.equal(db.s.tx, 0);
});
test('publish: پیش‌نویس موجود با مجوز نامعتبر منتشر نمی‌شود و وضعیت نسخه تغییر نمی‌کند', async () => {
  const state = { status: 'DRAFT', updates: 0 };
  tx = { workflowVersion: {
    findUnique: async () => ({ id: 'v1', definitionId: 'd1', version: 1, status: state.status, definition: { code: 'WF', consulateId: null }, steps: [{ ...ok[0], requiredPermission: 'typo.perm' }] }),
    updateMany: async () => { state.updates++; return { count: 1 }; } } };
  const db = { $transaction: async (f: any) => f(tx) };
  const r: any = await publishVersionWith({ db, retry: f => f(), known }, w, { versionId: 'v1' });
  assert.equal(r.code, 'INVALID_STEPS'); assert.equal(state.updates, 0);
});
test('publish: نسخهٔ معتبر منتشر می‌شود (کنترل مثبت)', async () => {
  const state = { updates: [] as any[] };
  tx = { workflowVersion: {
    findUnique: async () => ({ id: 'v1', definitionId: 'd1', version: 1, status: 'DRAFT', definition: { code: 'WF', consulateId: null }, steps: ok }),
    updateMany: async (a: any) => { state.updates.push(a); return { count: 1 }; } } };
  const db = { $transaction: async (f: any) => f(tx) };
  const r: any = await publishVersionWith({ db, retry: f => f(), known }, w, { versionId: 'v1' });
  assert.equal(r.ok, true); assert.equal(state.updates.length, 2); // انتشار + بازنشستگی نسخهٔ قبلی
});
