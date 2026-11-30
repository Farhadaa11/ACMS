// کمک‌های مشترک routeهای Workflow/Assignment/SLA: نگاشت کد خطا به HTTP و محدودیت نرخ.
import { NextRequest, NextResponse } from 'next/server';
import { clientIp } from './ratelimit';
import { rateLimitShared } from './ratelimit-shared';

export const STAFF = ['SUPER_ADMIN', 'CONSULAR_ADMIN', 'DEPT_MANAGER', 'OFFICER', 'PASSPORT_OFFICER', 'MEDIA_OFFICER', 'MARRIAGE_OFFICER', 'STUDENT_OFFICER', 'DOCUMENTS_OFFICER'];
export const json = (b: object, status = 200) => NextResponse.json(b, { status });
export const denied = () => json({ error: 'دسترسی مجاز نیست.' }, 403);
export const invalid = () => json({ error: 'اطلاعات نامعتبر است.' }, 400);

const MSG: Record<string, string> = {
  NOT_FOUND: 'مورد یافت نشد.', CONFLICT: 'هم‌زمان توسط دیگری تغییر کرد؛ دوباره تلاش کنید.', NOT_ACTIVE: 'گردش‌کار فعال نیست.',
  FORBIDDEN: 'مجوز این مرحله را ندارید.', FORBIDDEN_SCOPE: 'خارج از محدودهٔ دسترسی شما است.', ROLE_MISMATCH: 'نقش شما برای این مرحله مجاز نیست.',
  SAME_APPROVER: 'تأییدکنندهٔ این مرحله باید با تأییدکنندگان مراحل قبل متفاوت باشد.', REASON_REQUIRED: 'دلیل الزامی است.',
  VERSION_IMMUTABLE: 'نسخهٔ منتشرشده قابل ویرایش نیست.', ALREADY_PUBLISHED: 'این نسخه قبلاً منتشر شده است.', ALREADY_ACTIVE: 'برای این پرونده گردش‌کار فعال وجود دارد.',
  NO_PUBLISHED_VERSION: 'نسخهٔ منتشرشده‌ای وجود ندارد.', CODE_EXISTS: 'این کد قبلاً استفاده شده است.', NO_ELIGIBLE: 'کارمند واجد شرایطی پیدا نشد.',
  INELIGIBLE: 'کارمند انتخاب‌شده واجد شرایط نیست.', UNCHANGED: 'مسئول فعلی همان کارمند است.', CLOSED: 'پرونده بسته است.',
  REQUEST_TRANSITION_FORBIDDEN: 'این تغییر وضعیت برای پرونده مجاز نیست.', INVALID_STEPS: 'گام‌های گردش‌کار نامعتبر است.', DRAFT_EXISTS: 'پیش‌نویس باز وجود دارد.',
  SERVICE_MISMATCH: 'این گردش‌کار برای نوع خدمت این پرونده تعریف نشده است.', INVOICE_NOT_ISSUED: 'پیش از شروع بررسی باید فاکتور صادر شود.',
  INVOICE_NOT_PAID: 'فاکتور هنوز پرداخت‌شده نیست.', PAYMENT_NOT_VERIFIED: 'پرداخت پرونده هنوز توسط امور مالی تأیید نشده است.',
  IDEMPOTENCY_KEY_CONFLICT: 'کلید تکراری متعلق به عملیات یا کاربر دیگری است.', IDEMPOTENCY_KEY_REQUIRED: 'کلید جلوگیری از ثبت تکراری نامعتبر است.',
  REQUEST_STATUS_REQUIRES_DEDICATED_FLOW: 'این وضعیت فقط از مسیر اختصاصی بایگانی، صدور یا تأیید نهایی قابل ثبت است.',
  DEFINITION_SCOPE_MISMATCH: 'این گردش‌کار برای شعبهٔ این پرونده تعریف نشده است.', DOCUMENTS_NOT_APPROVED: 'مدارک الزامی هنوز تأیید نشده‌اند.', OFFICIAL_FORM_INCOMPLETE: 'فرم رسمی، عکس یا امضای پرونده کامل یا معتبر نیست.',
  NO_STEP: 'مرحلهٔ فعلی گردش‌کار معتبر نیست.', CANNOT_RETURN: 'از مرحلهٔ فعلی امکان بازگشت وجود ندارد.', REQUEST_MISSING: 'پروندهٔ متصل به گردش‌کار پیدا نشد.',
};
const STATUS: Record<string, number> = { NOT_FOUND: 404, CONFLICT: 409, NOT_ACTIVE: 409, ALREADY_ACTIVE: 409, ALREADY_PUBLISHED: 409, VERSION_IMMUTABLE: 409, CODE_EXISTS: 409, DRAFT_EXISTS: 409, UNCHANGED: 409, CLOSED: 409, NO_ELIGIBLE: 409, REQUEST_TRANSITION_FORBIDDEN: 409,
  FORBIDDEN: 403, FORBIDDEN_SCOPE: 403, ROLE_MISMATCH: 403, SAME_APPROVER: 403, INELIGIBLE: 422, REASON_REQUIRED: 422, INVALID_STEPS: 422, NO_PUBLISHED_VERSION: 422 };
/** خطای داخلی/جزئیات فنی به کاربر نمی‌رسد؛ فقط کد و پیام عمومی. */
// فقط برای INVALID_STEPS، فهرست کدهای اعتبارسنجی (مثل UNKNOWN_PERMISSION:CODE) برگردانده می‌شود تا فرم بتواند خطا را نشان دهد؛ این کدها از ورودی کاربر و مجموعه‌های ثابت ساخته می‌شوند و داده داخلی نیستند.
const SAFE_DETAIL = /^[A-Z0-9_:,-]{1,400}$/;
export const fromResult = (r: { ok: false; code: string; detail?: string }) => { const key = r.code.split(':', 1)[0]; return json({ error: MSG[key] ?? 'درخواست انجام نشد.', code: r.code, ...(key === 'INVALID_STEPS' && r.detail && SAFE_DETAIL.test(r.detail) ? { detail: r.detail } : {}) }, STATUS[key] ?? 400); };

export async function limited(req: NextRequest, userId: string, scope: string, max = 30) {
  const rl = await rateLimitShared(`${scope}:${userId}:${clientIp(req)}`, max, 60_000);
  return rl.ok ? null : NextResponse.json({ error: 'تعداد درخواست‌ها زیاد است. کمی بعد تلاش کنید.' }, { status: 429, headers: { 'retry-after': String(rl.retryAfter) } });
}
