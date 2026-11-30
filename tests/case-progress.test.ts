import test from 'node:test'; import assert from 'node:assert/strict';
import { buildProgress } from '../lib/case-progress-core';
const base = { status: 'SUBMITTED', paymentStatus: 'UNPAID', invoiceIssued: false, docsMissingForCitizen: 0, receiptUploaded: false, archived: false, issued: false, departmentTitle: 'مدیریت پاسپورت' };
test('مدرک ناقص: مرحلهٔ جاری تکمیل مدارک و دست متقاضی است', () => {
  const p = buildProgress({ ...base, docsMissingForCitizen: 2 });
  assert.equal(p.currentKey, 'docs'); assert.equal(p.stages[0].owner.kind, 'CITIZEN'); assert.match(p.stages[0].note!, /2/);
});
test('بعد از پرداخت و تأیید مالی: دست بخش و کارمند مشخص', () => {
  const p = buildProgress({ ...base, invoiceIssued: true, receiptUploaded: true, paymentStatus: 'PAID', status: 'UNDER_REVIEW', assigneeName: 'کریم', financeApproverName: 'سارا' });
  assert.equal(p.currentKey, 'review');
  const s = p.stages.find(x => x.key === 'review')!; assert.equal(s.owner.department, 'مدیریت پاسپورت'); assert.equal(s.owner.employee, 'کریم');
  assert.equal(p.stages.find(x => x.key === 'finance')!.state, 'DONE');
});
test('بدون تخصیص: در صف بخش', () => {
  const p = buildProgress({ ...base, invoiceIssued: true, receiptUploaded: true, paymentStatus: 'PAID', status: 'UNDER_REVIEW' });
  assert.match(p.stages.find(x => x.key === 'review')!.note!, /صف/);
});
test('قفل ترتیب: وضعیت پیشرفته بدون PAID مرحلهٔ بخش را انجام‌شده نشان نمی‌دهد', () => {
  const p = buildProgress({ ...base, invoiceIssued: true, status: 'MANAGER_APPROVED', paymentStatus: 'PENDING_APPROVAL', receiptUploaded: true });
  assert.equal(p.currentKey, 'finance'); assert.equal(p.stages.find(x => x.key === 'review')!.state, 'TODO');
});
test('نقص مدارک پس از ارجاع: BLOCKED و رد پایان‌یافته', () => {
  const p = buildProgress({ ...base, invoiceIssued: true, receiptUploaded: true, paymentStatus: 'PAID', status: 'NEEDS_CORRECTION' });
  assert.equal(p.stages.find(x => x.key === 'review')!.state, 'BLOCKED');
  assert.equal(buildProgress({ ...base, status: 'REJECTED' }).rejected, true);
});
test('پایان: صدور و تحویل 100٪', () => {
  const p = buildProgress({ ...base, invoiceIssued: true, receiptUploaded: true, paymentStatus: 'PAID', status: 'COMPLETED', archived: true, issued: true });
  assert.equal(p.percent, 100); assert.equal(p.currentKey, null);
});
import { readFileSync } from 'node:fs';
import path from 'node:path';
test('سیم‌کشی: قفل پرداخت، مسیر پیشرفت و صفحه به هم وصل‌اند', () => {
  const rd = (p: string) => readFileSync(path.resolve(process.cwd(), p), 'utf8');
  assert.ok(rd('app/api/pay/manual/route.ts').includes('DOCS_INCOMPLETE') && rd('app/api/pay/manual/route.ts').includes('citizenMissing'));
  assert.ok(rd('app/api/requests/progress/route.ts').includes('accessibleRequestForDocs') && rd('app/api/requests/progress/route.ts').includes('buildProgress'));
  assert.ok(rd('app/documents/[requestId]/page.tsx').includes('<CaseProgress'));
  assert.ok(rd('components/CaseProgress.tsx').includes('/api/requests/progress'));
});
