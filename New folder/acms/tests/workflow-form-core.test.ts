// Stage 35-2: منطق خالص فرم گردش‌کار (بدون مرورگر). رفتار React/DOM اینجا آزموده نمی‌شود (NOT VERIFIED).
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSteps, explainDetail, emptyStep, type StepRow } from '../lib/workflow-form-core.ts';
import { validateSteps } from '../lib/workflow-engine-core.ts';
import { PERMISSIONS, ROLES } from '../lib/rbac-core.ts';
import { REQUEST_STATUSES } from '../lib/request-status.ts';

const row = (o: Partial<StepRow> = {}): StepRow => ({ ...emptyStep(1), name: 'بررسی', ...o });

test('ردیف معتبر → بدنهٔ API با order پیوسته و null برای فیلدهای خالی', () => {
  const r = buildSteps([row({ code: 'REVIEW', slaHours: '8', mapsToStatus: 'UNDER_REVIEW' }), row({ code: 'FINAL', name: 'مدیر', approverRole: 'DEPT_MANAGER', requiredPermission: 'case.approve', requireDistinctApprover: false })]);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.steps, [
    { order: 1, code: 'REVIEW', name: 'بررسی', requiredPermission: 'case.review', approverRole: null, requireDistinctApprover: true, slaHours: 8, mapsToStatus: 'UNDER_REVIEW' },
    { order: 2, code: 'FINAL', name: 'مدیر', requiredPermission: 'case.approve', approverRole: 'DEPT_MANAGER', requireDistinctApprover: false, slaHours: null, mapsToStatus: null }]);
});
test('هر خروجی بدون خطای فرم، از validateSteps سرور (با مجموعه‌های مرجع) هم می‌گذرد', () => {
  const r = buildSteps([row({ code: 'A1' }), row({ code: 'B2', slaHours: '24', mapsToStatus: 'MANAGER_APPROVED', approverRole: 'CONSULAR_ADMIN' })]);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(validateSteps(r.steps, { permissions: PERMISSIONS, statuses: REQUEST_STATUSES, roles: ROLES.filter(x => x !== 'CITIZEN') }), []);
});
test('خطاها: کد، نام، تکراری، مجوز، نقش، وضعیت، مهلت', () => {
  const r = buildSteps([row({ code: 'bad code', name: 'x' }), row({ code: 'DUP' }), row({ code: 'DUP', requiredPermission: 'nope', approverRole: 'CITIZEN', mapsToStatus: 'DONE', slaHours: '0' }), row({ code: 'BIG', slaHours: '9000' })]);
  const t = r.errors.join('|');
  for (const frag of ['گام 1: کد باید', 'گام 1: نام باید', 'گام 3: کد تکراری', 'گام 3: مجوز لازم نامعتبر', 'گام 3: نقش تأییدکننده نامعتبر', 'گام 3: وضعیت پرونده نامعتبر', 'گام 3: مهلت', 'گام 4: مهلت']) assert.ok(t.includes(frag), frag);
});
test('بدون گام یا بیش از ۵۰ گام', () => {
  assert.ok(buildSteps([]).errors.some(e => e.includes('حداقل یک گام')));
  assert.ok(buildSteps(Array.from({ length: 51 }, (_, i) => row({ code: 'S' + String(i).padStart(2, '0') }))).errors.some(e => e.includes('۵۰')));
});
test('مهلت اعشاری/منفی/غیرعددی رد می‌شود و ۱ و ۸۷۶۰ مرز معتبرند', () => {
  for (const v of ['1.5', '-2', 'abc']) assert.ok(buildSteps([row({ slaHours: v })]).errors.length > 0, v);
  for (const v of ['1', '8760']) assert.deepEqual(buildSteps([row({ slaHours: v })]).errors, [], v);
  assert.ok(buildSteps([row({ slaHours: '8761' })]).errors.length > 0);
});
test('explainDetail: کدهای سرور به پیام فارسی؛ ناشناخته بدون نشت ساختار داخلی', () => {
  assert.equal(explainDetail('UNKNOWN_PERMISSION:REVIEW,BAD_SLA:X'), 'مجوز ناشناخته (REVIEW)؛ مهلت گام نامعتبر است (X)');
  assert.equal(explainDetail(undefined), '');
  assert.equal(explainDetail('SOMETHING'), 'SOMETHING');
});
