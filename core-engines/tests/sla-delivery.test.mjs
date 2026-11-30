import test from 'node:test'; import assert from 'node:assert/strict';
import * as E from '../src/index.mjs';
const FRI = { weekend: [5], holidays: [] };            // فقط برای تست؛ تقویم رسمی باید تأیید شود
const FRISAT = { weekend: [5, 6], holidays: [] };
test('۲ روز کاری: چهارشنبه ← پنجشنبه(۱)، جمعه تعطیل، شنبه(۲)', () => {
  assert.equal(E.dueDateFor('2026-12-02', FRI), '2026-12-05');
});
test('تعطیلی رسمی روز را نمی‌شمارد', () => {
  assert.equal(E.dueDateFor('2026-12-02', { weekend: [5], holidays: ['2026-12-05'] }), '2026-12-06');
});
test('ارسال در روز غیرکاری: شمارش از روز کاری بعدی، روز ارسال شمرده نمی‌شود', () => {
  assert.equal(E.dueDateFor('2026-12-04', FRI), '2026-12-06'); // جمعه ← شنبه(۱)، یکشنبه(۲)
});
test('آخر هفتهٔ دوروزه (جمعه+شنبه)', () => {
  assert.equal(E.dueDateFor('2026-12-02', FRISAT), '2026-12-06');
});
test('تقویم صریح لازم است؛ حدس زده نمی‌شود', () => {
  assert.throws(() => E.dueDateFor('2026-12-02', undefined), /CALENDAR_WEEKEND_REQUIRED/);
  assert.throws(() => E.dueDateFor('2026-12-02', { holidays: [] }), /CALENDAR_WEEKEND_REQUIRED/);
  assert.throws(() => E.dueDateFor('2026-12-02', { weekend: [0,1,2,3,4,5,6] }), /CALENDAR_NO_WORKING_DAY/);
  assert.throws(() => E.dueDateFor('2026-02-30', FRI), /DATE_INVALID/);
});
test('overdue فقط بعد از سررسید', () => {
  assert.equal(E.isOverdue('2026-12-05', '2026-12-05'), false); assert.equal(E.isOverdue('2026-12-05', '2026-12-06'), true);
});
test('هزینهٔ پست ۱۵۰٬۰۰۰ تومان = ۱٬۵۰۰٬۰۰۰ ریال، عدد صحیح', () => {
  const f = E.postalFee(); assert.equal(f.amountToman, 150000); assert.equal(f.amountRial, 1500000);
  assert.deepEqual(E.deliveryCharges({ method: 'POST' }).totalToman, 150000);
  assert.equal(E.deliveryCharges({ method: 'PICKUP' }).totalToman, 0);
  assert.throws(() => E.deliveryCharges({ method: 'DRONE' }), /DELIVERY_METHOD_INVALID/);
});
test('تعرفهٔ غیرفعال/نامعتبر پست ⇒ خطا (fail-closed)', () => {
  assert.throws(() => E.postalFee({ ...E.POSTAL_FEE_CONFIG, status: 'DRAFT' }), /POSTAL_FEE_NOT_CONFIGURED/);
  assert.throws(() => E.postalFee({ ...E.POSTAL_FEE_CONFIG, amountToman: 1500.5 }), /POSTAL_FEE_NOT_CONFIGURED/);
});
test('کد پستی: ۱۰ رقم، ارقام فارسی نرمال می‌شود', () => {
  assert.deepEqual(E.validatePostalCode('۱۲۳۴۵۶۷۸۹۰'), { ok: true, value: '1234567890' });
  for (const bad of ['12345', '12345678901', '12345abcde', '', null]) assert.equal(E.validatePostalCode(bad).ok, false);
});
test('آدرس + کد پستی هر دو لازم‌اند', () => {
  assert.equal(E.validateDeliveryAddress({ address: 'تهران، خیابان آزادی، پلاک ۱۰', postalCode: '1234567890' }).ok, true);
  assert.deepEqual(E.validateDeliveryAddress({ address: 'کوتاه', postalCode: '1' }).errors.sort(), ['ADDRESS_TOO_SHORT', 'POSTAL_CODE_FORMAT']);
});
const ok = { status: 'READY', method: 'POST', address: 'تهران، خیابان آزادی، پلاک ۱۰', postalCode: '1234567890', postalFeePaid: true, issuedByOfficerId: 'off1', finalApproved: true };
test('ارسال پستی فقط وقتی همه شرط‌ها برقرار است', () => {
  assert.equal(E.canDispatch(ok).ok, true);
  assert.deepEqual(E.canDispatch({ ...ok, postalFeePaid: false }).blockers, ['POSTAL_FEE_UNPAID']);
  assert.deepEqual(E.canDispatch({ ...ok, status: 'PROCESSING' }).blockers, ['STATUS_NOT_READY']);
  assert.deepEqual(E.canDispatch({ ...ok, finalApproved: false }).blockers, ['NOT_FINALLY_APPROVED']);
  assert.deepEqual(E.canDispatch({ ...ok, issuedByOfficerId: null }).blockers, ['NO_RESPONSIBLE_OFFICER']);
  assert.ok(E.canDispatch({ ...ok, postalCode: '12' }).blockers.includes('POSTAL_CODE_FORMAT'));
  assert.ok(E.canDispatch({ ...ok, method: 'PICKUP' }).blockers.includes('NOT_POSTAL_DELIVERY'));
});
test('رسید خدمت بدون کارمند مسئول صادر نمی‌شود و نشانی کامل در آن نیست', () => {
  assert.throws(() => E.buildServiceReceipt({ trackingCode: 'T1', serviceCode: 'PASSPORT', issuedAtIso: '2026-12-05' }), /RECEIPT_FIELDS_REQUIRED/);
  const r = E.buildServiceReceipt({ trackingCode: 'T1', serviceCode: 'PASSPORT', officerId: 'off1', issuedAtIso: '2026-12-05', dueDateIso: '2026-12-05', delivery: { method: 'POST', postalCode: '1234567890', feeRial: 1500000, address: 'SECRET' } });
  assert.equal(JSON.stringify(r).includes('SECRET'), false); assert.equal(r.delivery.feeRial, 1500000);
});
test('پیامک ۳۰٬۰۰۰ تومان = ۳۰۰٬۰۰۰ ریال', () => {
  const f = E.smsFee(); assert.equal(f.amountToman, 30000); assert.equal(f.amountRial, 300000);
});
test('پیامک اجباری است: همیشه در هزینه‌ها هست، چه تحویل پستی چه حضوری', () => {
  assert.equal(E.requestCharges({ deliveryMethod: 'POST' }).totalToman, 180000);
  assert.equal(E.requestCharges({ deliveryMethod: 'POST' }).totalRial, 1800000);
  assert.equal(E.requestCharges({ deliveryMethod: 'PICKUP' }).totalToman, 30000);
  assert.deepEqual(E.requestCharges({ deliveryMethod: 'PICKUP' }).lines.map((l) => l.code), ['SMS_NOTIFICATION']);
});
test('اگر تعرفه اجباری نباشد، پیامک فقط با true دقیق فعال می‌شود', () => {
  const opt = { ...E.SMS_FEE_CONFIG, mandatory: false };
  assert.equal(E.requestCharges({ deliveryMethod: 'PICKUP', smsConfig: opt }).totalToman, 0);
  assert.equal(E.requestCharges({ deliveryMethod: 'PICKUP', smsConfig: opt, smsNotification: 'false' }).totalToman, 0);
  assert.equal(E.requestCharges({ deliveryMethod: 'PICKUP', smsConfig: opt, smsNotification: true }).totalToman, 30000);
});
test('تعرفهٔ پیامک غیرفعال ⇒ خطا، نه صفر', () => {
  assert.throws(() => E.requestCharges({ deliveryMethod: 'PICKUP', smsConfig: { ...E.SMS_FEE_CONFIG, status: 'DRAFT' } }), /SMS_FEE_NOT_CONFIGURED/);
  assert.throws(() => E.requestCharges({ deliveryMethod: 'DRONE' }), /DELIVERY_METHOD_INVALID/);
});
