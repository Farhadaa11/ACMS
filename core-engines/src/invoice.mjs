// فاکتور و رسید پرداخت. فاکتور فقط وقتی صادر می‌شود که همهٔ مدارک الزامی (غیر از رسید) تأیید شده باشد.
// مبلغ تعرفهٔ خدمت از تنظیمات رسمی می‌آید (ورودی)؛ اینجا هرگز حدس زده یا ثابت نیست. همهٔ مبالغ ریال و عدد صحیح‌اند.
import { createHash } from 'node:crypto';
import { requestCharges, tomanToRial } from './delivery.mjs';
const RIAL_OK = (n) => Number.isInteger(n) && n >= 0;
/** items: [{category, required, state}] — همان خروجی checklist وب. فقط APPROVED «اوکی» است. */
export function documentsReadyForInvoice(items) {
  const open = (items || []).filter((i) => i.required && i.category !== 'PAYMENT_RECEIPT' && i.state !== 'APPROVED').map((i) => i.category);
  return open.length ? { ok: false, open } : { ok: true, open: [] };
}
const hashLines = (lines, total) => createHash('sha256').update(JSON.stringify({ lines: lines.map((l) => [l.code, l.amountRial]), total })).digest('hex');
export function buildInvoice({ trackingCode, serviceCode, serviceFeeRial, deliveryMethod, docItems, issuedAtIso, dueDateIso, postalConfig, smsConfig } = {}) {
  if (!trackingCode || !serviceCode || !issuedAtIso) throw new Error('INVOICE_FIELDS_REQUIRED');
  if (!RIAL_OK(serviceFeeRial)) throw new Error('SERVICE_TARIFF_REQUIRED');
  const docs = documentsReadyForInvoice(docItems);
  if (!docs.ok) return { ok: false, code: 'DOCUMENTS_NOT_APPROVED', open: docs.open };
  const extra = requestCharges({ deliveryMethod, postalConfig, smsConfig });
  const lines = [{ code: 'SERVICE_FEE', serviceCode, amountRial: serviceFeeRial }, ...extra.lines.map((l) => ({ code: l.code, amountRial: l.amountRial }))];
  const totalRial = lines.reduce((s, l) => s + l.amountRial, 0);
  return { ok: true, invoice: { trackingCode, serviceCode, currency: 'IRR', lines, totalRial, totalToman: totalRial / 10, issuedAt: issuedAtIso, dueDate: dueDateIso ?? null, fingerprint: hashLines(lines, totalRial) } };
}
/** رسید پرداخت: مبلغ باید دقیقاً برابر جمع فاکتور باشد؛ شناسهٔ پرداخت تکراری رد می‌شود؛ ردیف‌ها از خود فاکتور کپی می‌شوند (نه از کلاینت). */
export function buildPaymentReceipt({ invoice, paidRial, paymentRef, paidAtIso, knownPaymentRefs = [] } = {}) {
  if (!invoice || !paymentRef || !paidAtIso) throw new Error('RECEIPT_FIELDS_REQUIRED');
  if (hashLines(invoice.lines, invoice.totalRial) !== invoice.fingerprint) return { ok: false, code: 'INVOICE_TAMPERED' };
  if (knownPaymentRefs.includes(paymentRef)) return { ok: false, code: 'DUPLICATE_PAYMENT' };
  if (!RIAL_OK(paidRial) || paidRial !== invoice.totalRial) return { ok: false, code: 'AMOUNT_MISMATCH', expectedRial: invoice.totalRial };
  return { ok: true, receipt: { trackingCode: invoice.trackingCode, paymentRef, paidAt: paidAtIso, paidRial, currency: invoice.currency, lines: invoice.lines.map((l) => ({ ...l })), invoiceFingerprint: invoice.fingerprint } };
}
export { tomanToRial };
