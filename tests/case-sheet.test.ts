import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStamp, renderStamp, renderCaseSheet, esc, STAMP_TITLE } from '../lib/case-sheet-core';
import { generateSigningKeys, verifyToken } from '../lib/esign-core';

const at = new Date('2026-11-26T10:00:00Z');
const base = { kind: 'FINANCE_PAID' as const, caseRef: 'T-100', actorName: 'کارمند مالی', actorId: 'u1', at, department: 'امور مالی', fields: { 'شمارهٔ فاکتور': 'INV-1', 'مبلغ پرداخت‌شده': 500 } };

test('عنوان مهرها دقیقاً مطابق مشخصات است', () => {
  assert.equal(STAMP_TITLE.FINANCE_PAID, 'پرداخت شد - تأیید امور مالی');
  assert.equal(STAMP_TITLE.CASE_APPROVED, 'تأیید شد');
});
test('با کلید: امضا معتبر و شناسه ساخته می‌شود؛ دستکاری شناسایی می‌شود', () => {
  const k = generateSigningKeys() as any;
  const s = buildStamp(base, k.privateKey ?? k.privateKeyPem);
  assert.ok(s.token && s.code);
  const pub = k.publicKey ?? k.publicKeyPem;
  const r = verifyToken(s.token!, pub);
  assert.equal(r.ok, true);
  assert.equal((r as any).payload.ref, 'T-100');
  const bad = s.token!.slice(0, -2) + (s.token!.endsWith('AA') ? 'BB' : 'AA');
  assert.equal(verifyToken(bad, pub).ok, false);
});
test('بدون کلید: مهر بدون امضا و صریحاً همان نمایش داده می‌شود (نه جعل)', () => {
  const s = buildStamp(base, null);
  assert.equal(s.token, null);
  const h = renderStamp(s);
  assert.match(h, /بدون امضای الکترونیکی/); assert.match(h, /مهر رسمی سفارت نیست/);
});
test('HTML خروجی XSS-safe است و لوگو فقط با logoUrl درج می‌شود', () => {
  assert.equal(esc('<script>"x"</script>'), '&lt;script&gt;&quot;x&quot;&lt;/script&gt;');
  const evil = buildStamp({ ...base, actorName: '<img src=x onerror=1>' }, null);
  const m = { trackingCode: 'T-1', serviceTitle: '<b>x</b>', applicantName: 'a', status: 'ISSUED', createdAt: at, stamps: [evil], generatedAt: at };
  const h = renderCaseSheet(m);
  assert.ok(!h.includes('<img src=x')); assert.ok(!h.includes('<b>x</b>')); assert.ok(!h.includes('class="logo"'));
  assert.match(renderCaseSheet({ ...m, logoUrl: '/images/emblem-original.png' }), /class="logo"/);
  assert.match(h, /dir="rtl"/); assert.match(h, /size:A4/); assert.match(h, /سامانه مدیریت خدمات کنسولی ACMS/);
});
