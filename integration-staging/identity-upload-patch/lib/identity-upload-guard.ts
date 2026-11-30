// هستهٔ خالص «آپلود مدارک هویتی»: فقط عکس (JPEG/PNG) از تذکره، پاسپورت و کارت آمایش.
// بدون وابستگی به DB/Next تا مستقیم تست شود. اتصال به app/api/documents/route.ts در INTEGRATION.md آمده است.
export const IDENTITY_CATEGORIES = ['TAZKIRA', 'PASSPORT', 'AMAYESH'] as const;
export type IdentityCategory = (typeof IDENTITY_CATEGORIES)[number];
export const IDENTITY_MAX_BYTES = 5 * 1024 * 1024;
export const IDENTITY_MAX_PIXELS = 36_000_000; // سقف پیکسل پس از رمزگشایی (ضد decompression bomb)

export const isIdentityCategory = (c: unknown): c is IdentityCategory =>
  typeof c === 'string' && (IDENTITY_CATEGORIES as readonly string[]).includes(c);

/** نوع واقعی تصویر از بایت‌های ابتدایی فایل؛ نام و Content-Type هرگز معیار نیست. */
export function sniffImageMime(bytes: Uint8Array): 'image/jpeg' | 'image/png' | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length >= 8 && png.every((v, i) => bytes[i] === v)) return 'image/png';
  return null;
}

export type GuardCode = 'EMPTY' | 'TOO_LARGE' | 'NOT_AN_IMAGE' | 'MIME_MISMATCH';
export type GuardResult = { ok: true; mime: 'image/jpeg' | 'image/png' } | { ok: false; code: GuardCode; message: string };
const MSG: Record<GuardCode, string> = {
  EMPTY: 'فایل خالی است.', TOO_LARGE: 'حجم عکس باید کمتر از ۵ مگابایت باشد.',
  NOT_AN_IMAGE: 'برای این مدرک فقط عکس JPEG یا PNG پذیرفته می‌شود.', MIME_MISMATCH: 'نوع اعلام‌شدهٔ فایل با محتوای واقعی آن نمی‌خواند.',
};
const fail = (code: GuardCode): GuardResult => ({ ok: false, code, message: MSG[code] });

/** پیش از هر پردازش: فقط تصویر واقعی؛ PDF/HTML/ZIP و فایل‌های تغییرنام‌داده رد می‌شوند. */
export function guardIdentityUpload(input: { bytes: Uint8Array; declaredMime?: string | null }): GuardResult {
  if (!input.bytes.length) return fail('EMPTY');
  if (input.bytes.length > IDENTITY_MAX_BYTES) return fail('TOO_LARGE');
  const real = sniffImageMime(input.bytes);
  if (!real) return fail('NOT_AN_IMAGE');
  const declared = (input.declaredMime || '').toLowerCase().split(';')[0].trim();
  if (declared && declared !== real) return fail('MIME_MISMATCH');
  return { ok: true, mime: real };
}

/** نتیجهٔ تشخیص محتوا. MATCH=تطابق، MISMATCH=قطعاً نوع دیگر، UNSURE=نامطمئن ⇒ بررسی دستی کارمند. */
export type Classification = 'MATCH' | 'MISMATCH' | 'UNSURE';
export type DocumentClassifier = (image: Uint8Array, category: IdentityCategory) => Promise<Classification>;
/** پیش‌فرض صادقانه: بدون موتور OCR/تشخیص، هیچ عکسی خودکار تأیید نمی‌شود. */
export const defaultClassifier: DocumentClassifier = async () => 'UNSURE';

export type Verdict = { action: 'REJECT'; code: 'DOCUMENT_KIND_MISMATCH' } | { action: 'ACCEPT_PENDING_REVIEW' };
/** هرگز APPROVED برنمی‌گرداند؛ تأیید نهایی فقط با کارمند است. */
export async function decideIdentityUpload(image: Uint8Array, category: IdentityCategory, classify: DocumentClassifier = defaultClassifier): Promise<Verdict> {
  let c: Classification;
  try { c = await classify(image, category); } catch { c = 'UNSURE'; }
  return c === 'MISMATCH' ? { action: 'REJECT', code: 'DOCUMENT_KIND_MISMATCH' } : { action: 'ACCEPT_PENDING_REVIEW' };
}
