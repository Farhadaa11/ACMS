import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'fs';
import path from 'path';
import {
  canTransitionTicket, resolutionRequired, reasonOk, clampMinutes, clampViews, grantState, canView, canDecide,
  canRevoke, canDecideAs, grantRequestError, GRANT_LIMITS, normalizeText,
} from '../lib/doc-access-core';

const T0 = new Date('2026-11-17T10:00:00Z');
const at = (ms: number) => new Date(T0.getTime() + ms);
const approved = (over: Partial<Parameters<typeof grantState>[0]> = {}) => ({
  status: 'APPROVED', createdAt: T0, expiresAt: at(30 * 60_000), maxViews: 3, viewCount: 0, ...over,
});

test('تیکت: گردش مجاز، CLOSED نهایی، RESOLVED بازگشایی‌پذیر', () => {
  assert.ok(canTransitionTicket('OPEN', 'IN_PROGRESS'));
  assert.ok(canTransitionTicket('IN_PROGRESS', 'RESOLVED'));
  assert.ok(canTransitionTicket('RESOLVED', 'IN_PROGRESS'));
  assert.ok(!canTransitionTicket('OPEN', 'RESOLVED'), 'بدون بررسی حل نمی‌شود');
  assert.ok(!canTransitionTicket('CLOSED', 'OPEN'));
  assert.ok(!canTransitionTicket('FOO', 'OPEN'));
  assert.ok(resolutionRequired('RESOLVED') && !resolutionRequired('CLOSED'));
});

test('دلیل: حداقل ۲۰ نویسهٔ واقعی (فاصله‌های اضافه حساب نمی‌شود)', () => {
  assert.ok(!reasonOk('کوتاه'));
  assert.ok(!reasonOk(' '.repeat(40)));
  assert.ok(reasonOk('کاربر گزارش داده تصویر مدرک بارگذاری نمی‌شود'));
  assert.equal(normalizeText('  a \n\n b  '), 'a b');
});

test('مدت و تعداد نمایش: سقف و کف اعمال می‌شود، ورودی نامعتبر = پیش‌فرض', () => {
  assert.equal(clampMinutes(9999), GRANT_LIMITS.maxMinutes);
  assert.equal(clampMinutes(1), GRANT_LIMITS.minMinutes);
  assert.equal(clampMinutes('abc'), GRANT_LIMITS.defaultMinutes);
  assert.equal(clampMinutes(undefined), GRANT_LIMITS.defaultMinutes);
  assert.equal(clampViews(100), GRANT_LIMITS.maxViews);
  assert.equal(clampViews(0), 1);
  assert.equal(clampViews(NaN), GRANT_LIMITS.defaultViews);
});

test('وضعیت مؤثر: فعال، منقضی، مصرف‌شده، لغو، رد، و در انتظار منقضی', () => {
  assert.equal(grantState(approved(), at(1000)), 'ACTIVE');
  assert.equal(grantState(approved(), at(30 * 60_000)), 'EXPIRED');
  assert.equal(grantState(approved({viewCount: 3}), at(1000)), 'EXHAUSTED');
  assert.equal(grantState(approved({status: 'REVOKED'}), at(1000)), 'REVOKED');
  assert.equal(grantState(approved({status: 'DENIED'}), at(1000)), 'DENIED');
  assert.equal(grantState({status: 'PENDING', createdAt: T0, expiresAt: null, maxViews: 3, viewCount: 0}, at(1000)), 'PENDING');
  assert.equal(grantState({status: 'PENDING', createdAt: T0, expiresAt: null, maxViews: 3, viewCount: 0}, at(GRANT_LIMITS.pendingTtlMs + 1)), 'PENDING_EXPIRED');
});

test('fail-closed: وضعیت ناشناخته یا تأییدِ بدون انقضا هرگز فعال نیست', () => {
  assert.ok(!canView({status: 'APPROVED', createdAt: T0, expiresAt: null, maxViews: 3, viewCount: 0}, at(1)));
  assert.ok(!canView(approved({status: 'WHATEVER'}), at(1)));
  assert.ok(!canView({status: 'PENDING', createdAt: T0, expiresAt: at(99999), maxViews: 3, viewCount: 0}, at(1)), 'PENDING با expiresAt هم دیدنی نیست');
});

test('تصمیم/لغو: فقط روی وضعیت مناسب', () => {
  const pending = {status: 'PENDING', createdAt: T0, expiresAt: null, maxViews: 3, viewCount: 0};
  assert.ok(canDecide(pending, at(1)));
  assert.ok(!canDecide(approved(), at(1)));
  assert.ok(canRevoke(approved(), at(1)) && canRevoke(pending, at(1)));
  assert.ok(!canRevoke(approved(), at(31 * 60_000)));
});

test('دو نفره: درخواست‌کننده و نقش‌های فنی/مالی/پشتیبانی تأییدکننده نیستند', () => {
  assert.ok(canDecideAs({id: 'm1', role: 'CONSULAR_ADMIN'}, 'it1', true));
  assert.ok(!canDecideAs({id: 'it1', role: 'CONSULAR_ADMIN'}, 'it1', true), 'خودتأییدی ممنوع');
  assert.ok(!canDecideAs({id: 'x', role: 'IT_ADMIN'}, 'it1', true));
  assert.ok(!canDecideAs({id: 'x', role: 'FINANCE'}, 'it1', true));
  assert.ok(!canDecideAs({id: 'x', role: 'SUPPORT_OFFICER'}, 'it1', true));
  assert.ok(!canDecideAs({id: 'x', role: 'CITIZEN'}, 'it1', true));
  assert.ok(!canDecideAs({id: 'm1', role: 'CONSULAR_ADMIN'}, 'it1', false), 'بدون case.approve ممنوع');
});

test('درخواست مدرک: فقط مدرک پروندهٔ تیکت و فقط تیکت باز', () => {
  assert.equal(grantRequestError({status: 'OPEN', requestId: 'r1'}, {requestId: 'r1'}), null);
  assert.ok(grantRequestError({status: 'OPEN', requestId: null}, {requestId: 'r1'}));
  assert.ok(grantRequestError({status: 'OPEN', requestId: 'r2'}, {requestId: 'r1'}));
  assert.ok(grantRequestError({status: 'CLOSED', requestId: 'r1'}, {requestId: 'r1'}));
  assert.ok(grantRequestError({status: 'RESOLVED', requestId: 'r1'}, {requestId: 'r1'}));
});

// ---- سیم‌کشی ایستا (بدون PG واقعی) ----
const read = (p: string) => readFileSync(path.resolve(__dirname, '..', p), 'utf8');

test('سیم‌کشی: مشاهده اتمیک، فقط درخواست‌کننده، دانلود مشروط، و ثبت در Audit', () => {
  const s = read('app/api/admin/doc-access/[id]/view/route.ts');
  assert.ok(s.includes('grant.requesterId !== a.id'));
  assert.ok(s.includes('viewCount: {lt: grant.maxViews}') && s.includes('expiresAt: {gt: now}'));
  assert.ok(s.includes('!grant.allowDownload'));
  assert.ok(s.indexOf('updateMany') < s.indexOf('await readDecrypted'), 'شمارنده پیش از خواندن فایل');
  assert.ok(s.includes("'DOC_ACCESS_VIEWED'") && s.includes("'DOC_ACCESS_DOWNLOADED'"));
  assert.ok(!s.includes('storedName') || s.includes('grant.document.storedName'));
});

test('سیم‌کشی: تأیید با شرط PENDING، دامنهٔ پرونده، و بدون خودتأییدی', () => {
  const s = read('app/api/admin/doc-access/[id]/route.ts');
  assert.ok(s.includes("where: {id, status: 'PENDING'}"));
  assert.ok(s.includes('accessibleRequest(') && s.includes('canDecideAs('));
  assert.ok(s.includes('DOC_ACCESS_APPROVED') && s.includes('DOC_ACCESS_DENIED') && s.includes('DOC_ACCESS_REVOKED'));
});

test('سیم‌کشی: درخواست دسترسی rate limit دارد و فهرست، storedName برنمی‌گرداند', () => {
  const s = read('app/api/admin/doc-access/route.ts');
  assert.ok(s.includes('rateLimitShared(') && s.includes('grantRequestError('));
  assert.ok(!s.includes('storedName'));
});

test('سیم‌کشی: بستن/حل تیکت دسترسی‌های باز را لغو می‌کند', () => {
  const s = read('app/api/admin/tickets/[id]/route.ts');
  assert.ok(s.includes('documentAccessGrant.updateMany') && s.includes("'TICKET_CLOSED'"));
});

test('سیم‌کشی: نقش‌های IT/پشتیبانی مجوز تأیید مدرک ندارند', async () => {
  const {effectivePermissions} = await import('../lib/rbac-core');
  for (const role of ['IT_ADMIN', 'SUPPORT_OFFICER', 'FINANCE']) assert.ok(!effectivePermissions(role, '').includes('case.approve'), role);
  assert.ok(effectivePermissions('IT_ADMIN', '').includes('ticket.manage'));
});
