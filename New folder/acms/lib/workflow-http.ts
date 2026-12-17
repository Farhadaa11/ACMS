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
};
const STATUS: Record<string, number> = { NOT_FOUND: 404, CONFLICT: 409, NOT_ACTIVE: 409, ALREADY_ACTIVE: 409, ALREADY_PUBLISHED: 409, VERSION_IMMUTABLE: 409, CODE_EXISTS: 409, DRAFT_EXISTS: 409, UNCHANGED: 409, CLOSED: 409, NO_ELIGIBLE: 409, REQUEST_TRANSITION_FORBIDDEN: 409,
  FORBIDDEN: 403, FORBIDDEN_SCOPE: 403, ROLE_MISMATCH: 403, SAME_APPROVER: 403, INELIGIBLE: 422, REASON_REQUIRED: 422, INVALID_STEPS: 422, NO_PUBLISHED_VERSION: 422 };
/** خطای داخلی/جزئیات فنی به کاربر نمی‌رسد؛ فقط کد و پیام عمومی. */
// فقط برای INVALID_STEPS، فهرست کدهای اعتبارسنجی (مثل UNKNOWN_PERMISSION:CODE) برگردانده می‌شود تا فرم بتواند خطا را نشان دهد؛ این کدها از ورودی کاربر و مجموعه‌های ثابت ساخته می‌شوند و داده داخلی نیستند.
const SAFE_DETAIL = /^[A-Z0-9_:,-]{1,400}$/;
export const fromResult = (r: { ok: false; code: string; detail?: string }) => json({ error: MSG[r.code] ?? 'درخواست انجام نشد.', code: r.code, ...(r.code === 'INVALID_STEPS' && r.detail && SAFE_DETAIL.test(r.detail) ? { detail: r.detail } : {}) }, STATUS[r.code] ?? 400);

export async function limited(req: NextRequest, userId: string, scope: string, max = 30) {
  const rl = await rateLimitShared(`${scope}:${userId}:${clientIp(req)}`, max, 60_000);
  return rl.ok ? null : NextResponse.json({ error: 'تعداد درخواست‌ها زیاد است. کمی بعد تلاش کنید.' }, { status: 429, headers: { 'retry-after': String(rl.retryAfter) } });
}
