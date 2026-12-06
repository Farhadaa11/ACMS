/**
 * Normalized mobile error model. Every failure — HTTP, network, timeout, upload, parse —
 * is mapped to one category + a user-safe Persian message. Backend codes/requestId are
 * preserved for support/debugging; stack traces and raw server text never reach the UI.
 */
/** @typedef {{category:string, code:string, status:number, message:string, requestId?:string, retryable:boolean}} NormalizedApiError */
export const ERROR_CATEGORY = Object.freeze({
  NETWORK_ERROR: 'NETWORK_ERROR',
  TIMEOUT: 'TIMEOUT',
  AUTHENTICATION_ERROR: 'AUTHENTICATION_ERROR',
  AUTHORIZATION_ERROR: 'AUTHORIZATION_ERROR',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  NOT_FOUND: 'NOT_FOUND',
  RATE_LIMITED: 'RATE_LIMITED',
  SERVER_ERROR: 'SERVER_ERROR',
  FILE_UPLOAD_ERROR: 'FILE_UPLOAD_ERROR',
  UNKNOWN_ERROR: 'UNKNOWN_ERROR',
});

const MESSAGES = {
  NETWORK_ERROR: 'اتصال به سرور برقرار نشد. اینترنت خود را بررسی کنید.',
  TIMEOUT: 'زمان پاسخ سرور به پایان رسید. دوباره تلاش کنید.',
  AUTHENTICATION_ERROR: 'نشست شما معتبر نیست. دوباره وارد شوید.',
  AUTHORIZATION_ERROR: 'اجازه دسترسی به این بخش را ندارید.',
  VALIDATION_ERROR: 'اطلاعات ارسال‌شده قابل قبول نیست. موارد را بررسی کنید.',
  NOT_FOUND: 'اطلاعات مورد نظر پیدا نشد.',
  RATE_LIMITED: 'تعداد درخواست‌ها زیاد است. کمی بعد دوباره تلاش کنید.',
  SERVER_ERROR: 'سرور موقتاً در دسترس نیست. بعداً دوباره تلاش کنید.',
  FILE_UPLOAD_ERROR: 'بارگذاری فایل انجام نشد. فایل را بررسی و دوباره تلاش کنید.',
  UNKNOWN_ERROR: 'خطای غیرمنتظره رخ داد. دوباره تلاش کنید.',
};
const UPLOAD_CODES = new Set(['UPLOAD_SIZE_INVALID', 'UPLOAD_CONTENT_MISMATCH', 'UPLOAD_TYPE_INVALID']);
const RETRYABLE = new Set(['NETWORK_ERROR', 'TIMEOUT', 'SERVER_ERROR', 'RATE_LIMITED']);

export function categoryForStatus(status) {
  if (status === 401) return ERROR_CATEGORY.AUTHENTICATION_ERROR;
  if (status === 403) return ERROR_CATEGORY.AUTHORIZATION_ERROR;
  if (status === 404) return ERROR_CATEGORY.NOT_FOUND;
  if (status === 408) return ERROR_CATEGORY.TIMEOUT;
  if (status === 429) return ERROR_CATEGORY.RATE_LIMITED;
  if (status === 400 || status === 409 || status === 413 || status === 415 || status === 422) return ERROR_CATEGORY.VALIDATION_ERROR;
  if (status >= 500) return ERROR_CATEGORY.SERVER_ERROR;
  return ERROR_CATEGORY.UNKNOWN_ERROR;
}

/** A backend message is shown only for 4xx and only if it looks like short human text (no stack/paths/markup). */
export function isSafeServerMessage(text) {
  if (typeof text !== 'string') return false;
  const t = text.trim();
  if (t.length < 2 || t.length > 160) return false;
  if (/[\n\r<>{}]|\bat\s+\S+:\d+|\bError:|\.(js|ts|mjs|tsx):\d+|node_modules|\/opt\/|SELECT |prisma/i.test(t)) return false;
  return true;
}

/** @returns {{category:string, code:string, status:number, message:string, requestId?:string, retryable:boolean}} */
export function normalizeApiError(error) {
  const status = typeof error?.status === 'number' ? error.status : 0;
  const payload = error?.payload && typeof error.payload === 'object' ? error.payload : {};
  const code = typeof payload.code === 'string' ? payload.code : typeof error?.code === 'string' ? error.code : '';
  const requestId = typeof payload.requestId === 'string' ? payload.requestId : undefined;
  let category;
  if (error?.name === 'AbortError' || code === 'TIMEOUT') category = ERROR_CATEGORY.TIMEOUT;
  else if (UPLOAD_CODES.has(error?.message) || UPLOAD_CODES.has(code)) category = ERROR_CATEGORY.FILE_UPLOAD_ERROR;
  else if (status > 0) category = categoryForStatus(status);
  else if (code === 'NETWORK' || error instanceof TypeError) category = ERROR_CATEGORY.NETWORK_ERROR;
  else category = ERROR_CATEGORY.UNKNOWN_ERROR;
  if (category === ERROR_CATEGORY.UNKNOWN_ERROR && status === 0 && code === 'NOT_SIGNED_IN') category = ERROR_CATEGORY.AUTHENTICATION_ERROR;
  let message = MESSAGES[category];
  if (status >= 400 && status < 500 && category !== ERROR_CATEGORY.AUTHENTICATION_ERROR && isSafeServerMessage(payload.error)) message = payload.error.trim();
  return { category, code: code || (status ? `HTTP_${status}` : category), status, message, requestId, retryable: RETRYABLE.has(category) };
}

export const userMessage = (error) => normalizeApiError(error).message;

/** Only idempotent reads are retried automatically; writes/uploads never are (no duplicate submissions/payments). */
export function shouldRetry({ method = 'GET', category, attempt, maxRetries = 2 }) {
  const m = String(method).toUpperCase();
  if (m !== 'GET' && m !== 'HEAD') return false;
  if (attempt >= maxRetries) return false;
  return category === ERROR_CATEGORY.NETWORK_ERROR || category === ERROR_CATEGORY.TIMEOUT || category === ERROR_CATEGORY.SERVER_ERROR;
}
/** Exponential backoff with cap; honours Retry-After seconds (clamped) for 429/503. */
export function retryDelayMs(attempt, retryAfterHeader) {
  const ra = Number(retryAfterHeader);
  if (Number.isFinite(ra) && ra > 0) return Math.min(ra * 1000, 5000);
  return Math.min(400 * 2 ** attempt, 3000);
}
