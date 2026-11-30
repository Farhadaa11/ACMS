// تحویل پستی کار آماده + رسید خدمت. پول همیشه عدد صحیح؛ تعرفه از پیکربندی می‌آید، نه از UI.
const digits = (s) => String(s ?? '').replace(/[۰-۹]/g, (c) => c.charCodeAt(0) - 0x06f0).replace(/[٠-٩]/g, (c) => c.charCodeAt(0) - 0x0660);
export const tomanToRial = (t) => { if (!Number.isInteger(t) || t < 0) throw new Error('AMOUNT_INVALID'); return t * 10; };
/** پیکربندی تعرفهٔ پست — مقدار از دستور مالک؛ باید در تنظیمات رسمی خدمت ثبت و تأیید شود. */
export const POSTAL_FEE_CONFIG = Object.freeze({ code: 'POSTAL_DELIVERY', amountToman: 150000, status: 'ACTIVE', source: 'owner-instruction-2026-11-29' });
export function postalFee(config = POSTAL_FEE_CONFIG) {
  if (!config || config.status !== 'ACTIVE' || !Number.isInteger(config.amountToman)) throw new Error('POSTAL_FEE_NOT_CONFIGURED');
  return { code: config.code, amountToman: config.amountToman, amountRial: tomanToRial(config.amountToman), source: config.source };
}
/** فقط قالب ۱۰ رقمی بررسی می‌شود (ارقام فارسی/عربی نرمال می‌شوند). قاعدهٔ دقیق‌تر کد پستی هر کشور نیازمند تأیید است. */
export function validatePostalCode(raw) {
  const s = digits(raw).trim();
  return /^\d{10}$/.test(s) ? { ok: true, value: s } : { ok: false, code: 'POSTAL_CODE_FORMAT' };
}
export function validateDeliveryAddress({ address, postalCode } = {}) {
  const a = String(address ?? '').trim(), errors = [];
  if (a.length < 10) errors.push('ADDRESS_TOO_SHORT');
  if (a.length > 500) errors.push('ADDRESS_TOO_LONG');
  const p = validatePostalCode(postalCode); if (!p.ok) errors.push(p.code);
  return errors.length ? { ok: false, errors } : { ok: true, address: a, postalCode: p.value };
}
/** هزینهٔ پست فقط برای تحویل پستی اضافه می‌شود؛ تحویل حضوری رایگان از این بابت. */
export function deliveryCharges({ method, config } = {}) {
  if (method === 'PICKUP') return { lines: [], totalToman: 0, totalRial: 0 };
  if (method !== 'POST') throw new Error('DELIVERY_METHOD_INVALID');
  const f = postalFee(config); return { lines: [f], totalToman: f.amountToman, totalRial: f.amountRial };
}
/** آیا می‌شود کار را پست کرد؟ همه‌چیز باید از سرور بیاید (نه کلاینت). */
export function canDispatch({ status, method, address, postalCode, postalFeePaid, issuedByOfficerId, finalApproved, config } = {}) {
  const blockers = [];
  if (method !== 'POST') blockers.push('NOT_POSTAL_DELIVERY');
  if (status !== 'READY') blockers.push('STATUS_NOT_READY');
  if (!finalApproved) blockers.push('NOT_FINALLY_APPROVED');
  if (!issuedByOfficerId) blockers.push('NO_RESPONSIBLE_OFFICER');
  const v = validateDeliveryAddress({ address, postalCode }); if (!v.ok) blockers.push(...v.errors);
  try { postalFee(config); } catch { blockers.push('POSTAL_FEE_NOT_CONFIGURED'); }
  if (!postalFeePaid) blockers.push('POSTAL_FEE_UNPAID');
  return blockers.length ? { ok: false, blockers } : { ok: true, destination: { address: v.address, postalCode: v.postalCode } };
}
/** رسید خدمت: بدون داده‌ی هویتی حساس (قابل نمایش در اعلان/پنل). */
export function buildServiceReceipt({ trackingCode, serviceCode, officerId, issuedAtIso, dueDateIso, delivery }) {
  if (!trackingCode || !serviceCode || !officerId || !issuedAtIso) throw new Error('RECEIPT_FIELDS_REQUIRED');
  return { trackingCode, serviceCode, issuedByOfficerId: officerId, issuedAt: issuedAtIso, dueDate: dueDateIso ?? null,
    delivery: delivery ? { method: delivery.method, postalCode: delivery.postalCode ?? null, feeRial: delivery.feeRial ?? 0 } : null };
}

/** هزینهٔ سرویس پیامکی — مقدار از دستور مالک (۳۰٬۰۰۰ تومان)؛ باید در تنظیمات رسمی تعرفه ثبت و تأیید شود. */
export const SMS_FEE_CONFIG = Object.freeze({ code: 'SMS_NOTIFICATION', amountToman: 30000, mandatory: true, status: 'ACTIVE', source: 'owner-instruction-2026-11-29' });
function feeLine(config, errCode) {
  if (!config || config.status !== 'ACTIVE' || !Number.isInteger(config.amountToman) || config.amountToman < 0) throw new Error(errCode);
  return { code: config.code, amountToman: config.amountToman, amountRial: tomanToRial(config.amountToman), source: config.source };
}
export const smsFee = (config = SMS_FEE_CONFIG) => feeLine(config, 'SMS_FEE_NOT_CONFIGURED');
/** جمع هزینه‌های جانبی یک درخواست (غیر از تعرفهٔ خود خدمت): پست (فقط تحویل پستی) + پیامک (اجباری طبق تنظیمات تعرفه؛ در غیر این صورت فقط اگر متقاضی فعال کرده). هر مورد یک‌بار برای هر درخواست. */
export function requestCharges({ deliveryMethod, smsNotification = false, postalConfig = POSTAL_FEE_CONFIG, smsConfig = SMS_FEE_CONFIG } = {}) {
  const lines = [];
  if (deliveryMethod === 'POST') lines.push(feeLine(postalConfig, 'POSTAL_FEE_NOT_CONFIGURED'));
  else if (deliveryMethod !== 'PICKUP') throw new Error('DELIVERY_METHOD_INVALID');
  if (smsConfig?.mandatory === true || smsNotification === true) lines.push(smsFee(smsConfig)); // اجباری بودن از تنظیمات تعرفه می‌آید
  const totalToman = lines.reduce((s, l) => s + l.amountToman, 0);
  return { lines, totalToman, totalRial: tomanToRial(totalToman) };
}
