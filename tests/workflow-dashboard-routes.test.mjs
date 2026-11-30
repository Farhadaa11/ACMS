import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = p => readFileSync(new URL(p, `file://${process.cwd()}/`), 'utf8');

test('فهرست گردش‌های فعال از relation تعریف‌نشده استفاده نمی‌کند و دامنهٔ شعبه را روی درخواست اعمال می‌کند', () => {
  const s = read('app/api/admin/workflows/active/route.ts');
  assert.match(s, /workflowInstance\.findMany/);
  assert.match(s, /consularRequest\.findMany/);
  assert.match(s, /where:\s*sc\.where/);
  assert.match(s, /requestId:\s*\{\s*in:\s*requestIds/);
  assert.ok(s.indexOf('where: sc.where') < s.indexOf('workflowInstance.findMany')); 
  assert.match(s, /requireRole\(STAFF\)/);
  assert.match(s, /report\.view/);
  assert.doesNotMatch(s, /request:\s*sc\.where/);
});

test('صف شروع گردش‌کار فقط پرونده‌های بدون نمونهٔ فعال و غیرنهایی را در دامنهٔ مجاز می‌آورد', () => {
  const s = read('app/api/admin/workflows/queue/route.ts');
  assert.match(s, /workflow\.manage/);
  assert.match(s, /status:\s*'ACTIVE'/);
  assert.match(s, /notIn:\s*\['COMPLETED',\s*'READY_FOR_PICKUP',\s*'REJECTED',\s*'ARCHIVED',\s*'ISSUED',\s*'CANCELLED'\]/);
  assert.match(s, /take: 1000/);
  assert.match(s, /slice\(0, 200\)/);
  assert.match(s, /AND:\s*\[sc\.where/);
  assert.match(s, /requestId:\s*\{\s*in:\s*candidates\.map/);
  assert.match(s, /paymentReady/);
});

test('مدیر شعبه گردش‌کارهای سراسری و اختصاصی شعبهٔ خود را می‌بیند', () => {
  const s = read('app/api/admin/workflows/route.ts');
  assert.match(s, /OR:\s*\[\{\s*consulateId:/);
  assert.match(s, /consulateId:\s*null/);
});

test('پنل مدیریت صف شروع، همهٔ پرونده‌های فعال و پرونده‌های معوق را نمایش می‌دهد', () => {
  const s = read('components/super/WorkflowSlaPanel.tsx');
  assert.match(s, /\/api\/admin\/workflows\/queue/);
  assert.match(s, /\/api\/admin\/workflows\/active/);
  assert.match(s, /\/api\/admin\/sla\/overdue/);
  assert.match(s, /kind:'start'/);
  assert.match(s, /همهٔ پرونده‌های در حال گردش/);
});
