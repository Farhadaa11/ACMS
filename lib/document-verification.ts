/**
 * بررسی سمت‌سرور نوع مدرک بارگذاری‌شده با سرویس داخلی تشخیص سند
 * (services/document-recognition). مرجع تصمیم امنیت، همین لایه است؛
 * اعتبارسنجی مرورگر/اپ هرگز جای آن را نمی‌گیرد.
 *
 * قرارداد پاسخ برای مشتریان (Web و Android هر دو):
 *  - 422 { code: 'DOCUMENT_KIND_MISMATCH' }  مدرک قطعاً از نوع دیگری است.
 *  - 422 { code: 'IMAGE_QUALITY_FAILED' }    تصویر تار/ناقص/تیره است.
 *  - 503 { code: 'DOCUMENT_RECOGNITION_UNAVAILABLE' } سرویس تنظیم شده ولی در دسترس نیست (fail-closed).
 *  - در حالت NEEDS_REVIEW مدرک مثل قبل با وضعیت PENDING ذخیره و به کارمند ارجاع می‌شود؛
 *    هیچ مدرکی با این بررسی «تأییدشده» حساب نمی‌شود.
 * متن OCR هرگز در پاسخ یا لاگ برنمی‌گردد.
 */
export type DocRecState =
  | 'MATCH' | 'WRONG_DOCUMENT' | 'NEEDS_REVIEW' | 'IMAGE_QUALITY_FAILED' | 'PROCESSING_FAILED'
  | 'NOT_CONFIGURED' | 'NOT_APPLICABLE';

export interface DocVerification {
  state: DocRecState;
  expectedType: string | null;
  detectedType?: string;
  confidence?: number;
  reasons?: string[];
}

export interface CategoryExpectation {
  /** نوع اصلی مورد انتظار که به سرویس ارسال می‌شود. */
  expected: string;
  /** انواعی که برای این دسته پذیرفته‌اند (مثلاً دستهٔ TAZKIRA طبق راهنمای خدمت، پاسپورت هم می‌پذیرد). */
  accepted: readonly string[];
  /** فقط در حالت strict تشخیص قطعی «نوع دیگر» آپلود را رد می‌کند. */
  strict: boolean;
}

const expOf = (expected: string, accepted: readonly string[], strict = true): CategoryExpectation => ({ expected, accepted, strict });

/** نگاشتِ Document.category (منبع حقیقت: lib/service-docs-core) به نوع مورد انتظار سرویس. */
export function expectationForCategory(category: string): CategoryExpectation | null {
  switch (category) {
    case 'PASSPORT':
    case 'PREV_PASSPORT':
      return expOf('PASSPORT', ['PASSPORT']);
    case 'TAZKIRA':
    case 'RELATIVE_ID':
    case 'WITNESS_ID':
      return expOf('TAZKIRA', ['TAZKIRA', 'TAZKIRA_ELECTRONIC', 'PASSPORT', 'ID_CARD']);
    case 'AMAYESH':
    case 'RESIDENCE_DOC':
      return expOf('RESIDENCE_DOC', ['RESIDENCE_DOC']);
    case 'BIRTH_CERT':
      return expOf('BIRTH_CERT', ['BIRTH_CERT']);
    case 'MARRIAGE_CERT':
      return expOf('MARRIAGE_CERT', ['MARRIAGE_CERT']);
    case 'PHOTO':
      return expOf('PHOTO', ['PHOTO']);
    case 'STUDENT_CARD':
      return expOf('ID_CARD', ['ID_CARD'], false);
    default:
      return null; // PAYMENT_RECEIPT/SIGNED_FORM/DOCUMENT/OTHER/POA_DOC/...: بررسی نوع سخت‌گیرانه ندارد
  }
}

interface ServiceResult {
  state?: string;
  detectedType?: string;
  confidence?: number;
  reasons?: string[];
}

/** تصمیم نهایی سمت سرور از نتیجهٔ خام سرویس؛ detected/acceptance اینجاست، نه اعتماد کور به state سرویس. */
export function decideVerification(
  category: string,
  service: ServiceResult,
): DocVerification {
  const exp = expectationForCategory(category);
  if (!exp) return { state: 'NOT_APPLICABLE', expectedType: null };
  const detected = typeof service.detectedType === 'string' ? service.detectedType : undefined;
  const confidence = typeof service.confidence === 'number' && Number.isFinite(service.confidence) ? service.confidence : undefined;
  const base = { expectedType: exp.expected, detectedType: detected, confidence, reasons: service.reasons };
  if (service.state === 'IMAGE_QUALITY_FAILED') return { ...base, state: 'IMAGE_QUALITY_FAILED' };
  if (service.state === 'PROCESSING_FAILED') return { ...base, state: 'PROCESSING_FAILED' };
  if (detected && confidence !== undefined && exp.accepted.includes(detected) && confidence >= 0.65) {
    return { ...base, state: 'MATCH' };
  }
  if (detected && detected !== 'UNKNOWN' && confidence !== undefined && confidence >= 0.75 && !exp.accepted.includes(detected)) {
    return { ...base, state: exp.strict ? 'WRONG_DOCUMENT' : 'NEEDS_REVIEW' };
  }
  return { ...base, state: 'NEEDS_REVIEW' };
}

export const DOCREC_WRONG_MESSAGES_FA: Record<string, string> = {
  PASSPORT: 'مدرک بارگذاری‌شده پاسپورت به نظر نمی‌رسد؛ تصویر صفحهٔ مشخصات پاسپورت را بارگذاری کنید.',
  TAZKIRA: 'مدرک بارگذاری‌شده تذکره یا پاسپورت به نظر نمی‌رسد؛ تصویر واضح تذکره را بارگذاری کنید.',
  RESIDENCE_DOC: 'مدرک بارگذاری‌شده کارت اقامت/آمایش به نظر نمی‌رسد؛ مدرک اقامت معتبر را بارگذاری کنید.',
  BIRTH_CERT: 'مدرک بارگذاری‌شده سند تولد به نظر نمی‌رسد؛ سند تولد را بارگذاری کنید.',
  MARRIAGE_CERT: 'مدرک بارگذاری‌شده سند ازدواج به نظر نمی‌رسد؛ سند ازدواج را بارگذاری کنید.',
  PHOTO: 'تصویر بارگذاری‌شده عکس پرسنلی به نظر نمی‌رسد؛ عکس ۴×۵ با پس‌زمینهٔ سفید بارگذاری کنید.',
};
export const DOCREC_QUALITY_MESSAGE_FA = 'کیفیت تصویر مناسب نیست؛ مدرک را صاف، کامل، با نور کافی و بدون تاری دوباره بارگذاری کنید.';
export const DOCREC_UNAVAILABLE_MESSAGE_FA = 'بررسی خودکار نوع مدرک موقتاً در دسترس نیست؛ کمی بعد دوباره تلاش کنید یا با پشتیبانی تماس بگیرید.';

export function wrongDocumentMessageFa(category: string): string {
  return DOCREC_WRONG_MESSAGES_FA[category] || 'نوع مدرک بارگذاری‌شده با دستهٔ انتخاب‌شده نمی‌خواند؛ مدرک درست را بارگذاری کنید.';
}

type FetchFn = typeof fetch;

export interface VerifyDeps {
  fetchFn?: FetchFn;
  env?: Record<string, string | undefined>;
  timeoutMs?: number;
}

/**
 * سرویس تشخیص را صدا می‌زند. اگر ACMS_DOCREC_URL تنظیم نشده باشد رفتار فعلی سامانه
 * (ذخیره و بررسی دستی کارمند) حفظ می‌شود و NOT_CONFIGURED برمی‌گردد.
 */
export async function verifyUploadedDocument(
  bytes: Buffer,
  mime: string,
  category: string,
  deps: VerifyDeps = {},
): Promise<DocVerification> {
  const exp = expectationForCategory(category);
  if (!exp) return { state: 'NOT_APPLICABLE', expectedType: null };
  const env = deps.env ?? process.env;
  const baseUrl = (env.ACMS_DOCREC_URL || '').trim().replace(/\/+$/, '');
  if (!baseUrl) return { state: 'NOT_CONFIGURED', expectedType: exp.expected };
  const fetchFn = deps.fetchFn ?? fetch;
  const form = new FormData();
  form.append('expectedType', exp.expected);
  form.append('file', new Blob([new Uint8Array(bytes)], { type: mime }), 'document');
  const headers: Record<string, string> = {};
  const secret = (env.ACMS_DOCREC_SECRET || '').trim();
  if (secret) headers.authorization = `Bearer ${secret}`;
  let raw: ServiceResult;
  try {
    const res = await fetchFn(`${baseUrl}/v1/recognize`, {
      method: 'POST',
      body: form,
      headers,
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(deps.timeoutMs ?? 30_000),
    });
    if (!res.ok) return { state: 'PROCESSING_FAILED', expectedType: exp.expected, reasons: ['service_http_error'] };
    const declared = Number(res.headers.get('content-length') || 0);
    if (declared > 64 * 1024) return { state: 'PROCESSING_FAILED', expectedType: exp.expected, reasons: ['service_response_too_large'] };
    raw = (await res.json()) as ServiceResult;
    if (!raw || typeof raw !== 'object') return { state: 'PROCESSING_FAILED', expectedType: exp.expected, reasons: ['service_bad_json'] };
  } catch {
    return { state: 'PROCESSING_FAILED', expectedType: exp.expected, reasons: ['service_unreachable'] };
  }
  return decideVerification(category, raw);
}
