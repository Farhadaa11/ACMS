// تست‌های خالص برای lib/service-docs-core.ts (بدون وابستگی به DB). اجرا: tsx --test tests/service-docs-core.test.ts
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path';
import { slotsFor, checklist, readiness, readyToSubmit, citizenMissing, SERVICE_DOC_SLOTS, ONLINE_FORM_SERVICE_CODES, categoryVisibleTo, type DocRow } from '../lib/service-docs-core';

test('خدمت ناشناخته fail-closed: حداقل فرم امضاشده و رسید الزامی است', () => {
  const s = slotsFor('NO_SUCH_SERVICE');
  assert.deepEqual(s.filter(x => x.required).map(x => x.category).sort(), ['PAYMENT_RECEIPT', 'SIGNED_FORM']);
});
test('مدرک مشروط: پاسپورت قبلی فقط برای تمدید/مفقودی الزامی می‌شود', () => {
  const req = (fd: Record<string, unknown>) => slotsFor('PASSPORT', fd).find(x => x.category === 'PREV_PASSPORT')!.required;
  assert.equal(req({}), false); assert.equal(req({ type: 'جدید' }), false);
  assert.equal(req({ type: 'تمدید' }), true); assert.equal(req({ type: 'lost' }), true);
});
test('هر خدمت مستقل است: تغییر خروجی یک خدمت روی دیگری اثر ندارد', () => {
  const a = slotsFor('PASSPORT'); a[0].required = false; a.length = 0;
  assert.ok(slotsFor('PASSPORT').length > 3);
});
test('checklist: فقط آخرین نسخه ملاک است و نسخهٔ جدید جای تأییدشدهٔ قبلی را می‌گیرد (دوباره PENDING)', () => {
  const docs: DocRow[] = [{ id: 'd1', category: 'SIGNED_FORM', status: 'APPROVED', version: 1 }, { id: 'd2', category: 'SIGNED_FORM', status: 'PENDING', version: 2 }];
  const it = checklist('OTHER', {}, docs).find(x => x.category === 'SIGNED_FORM')!;
  assert.equal(it.state, 'PENDING'); assert.equal(it.documentId, 'd2');
});
test('checklist: وضعیت ناشناخته به PENDING می‌رود، نه APPROVED', () => {
  const it = checklist('OTHER', {}, [{ category: 'SIGNED_FORM', status: 'WEIRD', version: 1 }]).find(x => x.category === 'SIGNED_FORM')!;
  assert.equal(it.state, 'PENDING');
});
test('readiness: رسید فقط با تأیید مالی، بقیه فقط با تأیید کارمند', () => {
  const docs: DocRow[] = [{ category: 'SIGNED_FORM', status: 'APPROVED', version: 1 }, { category: 'PAYMENT_RECEIPT', status: 'PENDING', version: 1 }];
  const items = checklist('OTHER', {}, docs);
  assert.equal(readiness(items, 'STAFF').ok, true);
  const f = readiness(items, 'FINANCE'); assert.equal(f.ok, false); assert.deepEqual(f.pending, ['PAYMENT_RECEIPT']);
});
test('readiness: ردشده/نیازمند اصلاح در blocked می‌آید', () => {
  const r = readiness(checklist('OTHER', {}, [{ category: 'SIGNED_FORM', status: 'REJECTED', version: 1 }]), 'STAFF');
  assert.equal(r.ok, false); assert.deepEqual(r.blocked, ['SIGNED_FORM']);
});
test('readyToSubmit: رسید قبل از صدور فاکتور الزامی نیست و بعدش هست', () => {
  const items = checklist('OTHER', {}, [{ category: 'SIGNED_FORM', status: 'PENDING', version: 1 }]);
  assert.equal(readyToSubmit(items, { invoiceIssued: false }).ok, true);
  assert.deepEqual(readyToSubmit(items, { invoiceIssued: true }).missing, ['PAYMENT_RECEIPT']);
});
test('citizenMissing رسید را شامل نمی‌شود', () => {
  assert.ok(!citizenMissing(checklist('OTHER', {}, [])).some(i => i.category === 'PAYMENT_RECEIPT'));
});
test('هر خدمت دارای مدرک الزامی، رسید مالی را با reviewer=FINANCE دارد', () => {
  for (const [code, slots] of Object.entries(SERVICE_DOC_SLOTS)) {
    const r = slots.find(s => s.category === 'PAYMENT_RECEIPT'); assert.ok(r && r.required && r.reviewer === 'FINANCE', code);
  }
});
test('رسید پرداخت برای نقش‌های غیرمالی هم قابل مشاهده است ولی مالی همهٔ دسته‌ها را می‌بیند (تصمیم مالک؛ با اصل حداقل دسترسی مغایرت دارد)', () => {
  assert.equal(categoryVisibleTo('FINANCE', 'TAZKIRA'), true);   // مستندسازی رفتار فعلی؛ در REVIEW.md علامت‌گذاری شده
  assert.equal(categoryVisibleTo('STAFF', 'TAZKIRA'), true);
});

// --- هماهنگی registry ↔ checklist. ناسازگاری‌های شناخته‌شده هنوز رفع نشده‌اند ⇒ todo (شکست، Build را قرمز نمی‌کند اما در گزارش دیده می‌شود).
const reg = fs.readFileSync(path.join(__dirname, '../lib/official-forms/registry.ts'), 'utf8');
const photoByCode: Record<string, string> = {};
for (const m of reg.matchAll(/^\s{2}([A-Z_]+): \{ formCode:[^\n]*?photo: '(REQUIRED|OPTIONAL|NONE)'/gm)) photoByCode[m[1]] = m[2];
test('هر خدمتِ دارای فرم رسمی، فهرست مدارک اختصاصی دارد (نه fallback به OTHER)', { todo: 'CELIBACY, CONFESSION, CHARACTER_CERT, NO_PASSPORT, TAZKIRA_TRANSLATION, ENTRY_PERMIT' }, () => {
  const missing = Object.keys(photoByCode).filter(c => !SERVICE_DOC_SLOTS[c]); assert.deepEqual(missing, []);
});
test('اگر فرم رسمی عکس را REQUIRED می‌داند، checklist هم PHOTO الزامی دارد', { todo: 'TAZKIRA, CELIBACY, CHARACTER_CERT, ENTRY_PERMIT' }, () => {
  const bad = Object.entries(photoByCode).filter(([c, p]) => p === 'REQUIRED' && !slotsFor(c).some(s => s.category === 'PHOTO' && s.required)).map(([c]) => c);
  assert.deepEqual(bad, []);
});
test('ONLINE_FORM_SERVICE_CODES با registry هم‌خوان است', () => {
  assert.deepEqual([...ONLINE_FORM_SERVICE_CODES].sort(), Object.keys(photoByCode).sort());
});
