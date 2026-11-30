// Stage 47 — هزینهٔ عکس و کپی به ریال (محاسبهٔ خالص، عدد صحیح، بدون وابستگی).
// ۱ تومان = ۱۰ ریال؛ تبدیل فقط یک‌بار و فقط از مقدار «تومان» انجام می‌شود (هرگز روی مقدار ریالی دوباره اعمال نمی‌شود).
export const RIAL_PER_TOMAN = 10;
export const PHOTO_FEE_TOMAN = 200_000;      // = ۲٬۰۰۰٬۰۰۰ ریال
export const COPY_FEE_PER_PAGE_TOMAN = 150_000; // = ۱٬۵۰۰٬۰۰۰ ریال برای هر برگ
export const MAX_COPIES = 100;

export class FeeError extends Error {}
const nonNegInt = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;

export function tomanToRial(toman: number): number {
  if (!nonNegInt(toman)) throw new FeeError('مبلغ تومان نامعتبر است.');
  const r = toman * RIAL_PER_TOMAN;
  if (!Number.isSafeInteger(r)) throw new FeeError('سرریز در تبدیل تومان به ریال.');
  return r;
}

export type RialLine = { code: 'PHOTO_FEE' | 'COPY_FEE'; title: string; quantity: number; unitRial: number; amountRial: number };

export type PhotoCopyInput = {
  photoSelected: boolean;      // عکس واقعاً برای این درخواست انتخاب شده
  photoFeeApplies: boolean;    // طبق قواعد خدمت هزینهٔ عکس قابل دریافت است
  copies: number;              // تعداد برگ کپی
  photoFeeToman?: number;      // از تنظیمات معتبر؛ پیش‌فرض ثابت
  copyFeePerPageToman?: number;
};

/** فقط اقلام عکس و کپی (تعرفهٔ اصلی خدمت جداگانه است). هر کد حداکثر یک‌بار؛ تعداد صفر → بدون ردیف. */
export function photoCopyLines(i: PhotoCopyInput): { lines: RialLine[]; totalRial: number } {
  if (!nonNegInt(i.copies) || i.copies > MAX_COPIES) throw new FeeError('تعداد کپی نامعتبر است.');
  const photoUnit = tomanToRial(i.photoFeeToman ?? PHOTO_FEE_TOMAN);
  const copyUnit = tomanToRial(i.copyFeePerPageToman ?? COPY_FEE_PER_PAGE_TOMAN);
  const lines: RialLine[] = [];
  if (i.photoSelected && i.photoFeeApplies) lines.push({ code: 'PHOTO_FEE', title: 'هزینهٔ عکس پرسنلی', quantity: 1, unitRial: photoUnit, amountRial: photoUnit });
  if (i.copies > 0) lines.push({ code: 'COPY_FEE', title: 'هزینهٔ کپی (هر برگ)', quantity: i.copies, unitRial: copyUnit, amountRial: i.copies * copyUnit });
  return { lines, totalRial: lines.reduce((s, l) => s + l.amountRial, 0) };
}

export type RialInvoice = { lines: { code: string; title: string; quantity: number; unitRial: number; amountRial: number }[]; totalRial: number; paidRial: number; remainingRial: number };
/** فاکتور ریالی: تعرفهٔ خدمت (ریال) + عکس/کپی − تخفیف؛ مانده = جمع − پرداخت‌شده (هرگز منفی). */
export function buildRialInvoice(i: PhotoCopyInput & { serviceFeeRial: number; discountRial?: number; paidRial?: number }): RialInvoice {
  if (!nonNegInt(i.serviceFeeRial)) throw new FeeError('تعرفهٔ خدمت نامعتبر است.');
  const disc = i.discountRial ?? 0, paid = i.paidRial ?? 0;
  if (!nonNegInt(disc) || !nonNegInt(paid)) throw new FeeError('تخفیف/پرداخت نامعتبر است.');
  const pc = photoCopyLines(i);
  const lines = [{ code: 'SERVICE_FEE', title: 'تعرفهٔ خدمت', quantity: 1, unitRial: i.serviceFeeRial, amountRial: i.serviceFeeRial }, ...pc.lines];
  const gross = lines.reduce((s, l) => s + l.amountRial, 0);
  if (disc > gross) throw new FeeError('تخفیف نمی‌تواند از جمع بیشتر باشد.');
  const totalRial = gross - disc;
  return { lines, totalRial, paidRial: paid, remainingRial: Math.max(0, totalRial - paid) };
}

/** مبلغ فاکتور را بدون حدس به ریال نرمال می‌کند؛ IRT در رکوردهای قدیمی به تومان و IRR به ریال است. */
export function invoiceAmountRial(amount: number, currency: string): number {
  if (!Number.isSafeInteger(amount) || amount < 0) throw new FeeError('مبلغ فاکتور نامعتبر است.');
  if (currency === 'IRR') return amount;
  if (currency === 'IRT') return tomanToRial(amount);
  throw new FeeError('واحد پول فاکتور پشتیبانی نمی‌شود.');
}
