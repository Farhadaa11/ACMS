// منطق خالص «ادامه با بررسی کارمند» (بدون دیتابیس؛ قابل آزمون).
// اگر تأیید خودکار چهره به‌دلیل مشکل فنی (گیرکردن، پایان زمان، قطع دوربین) یا نتیجهٔ REVIEW قطعی نشود،
// شهروند وارد پنل می‌شود ولی درخواست‌هایش «مشکوک / در حال بررسی» علامت می‌خورد تا کارمند هویت را تأیید کند.
export const DEFER_REASONS = ['STALLED', 'TIMEOUT', 'CAMERA', 'REVIEW'] as const;
export type DeferReason = (typeof DEFER_REASONS)[number];
export const isDeferReason = (v: unknown): v is DeferReason => typeof v === 'string' && (DEFER_REASONS as readonly string[]).includes(v);

/** فقط شهروند؛ کارکنان هرگز با این مسیر وارد نمی‌شوند. */
export const canDeferRole = (role: string) => role === 'CITIZEN';

/** عدم تطابق/رد صریح (attempts>0) «مشکل فنی» نیست و نباید به بررسی دستی منتقل شود. */
export const canDeferChallenge = (c: { purpose: string; userId: string | null; consumedAt: Date | null; expiresAt: Date; attempts: number }, now = new Date()) =>
  c.purpose === 'LOGIN' && !!c.userId && !c.consumedAt && c.expiresAt.getTime() > now.getTime() && c.attempts === 0;

/** تا تأیید هویت توسط کارمند، پرونده به این وضعیت‌ها نمی‌رود. */
export const BLOCKED_WHILE_IDENTITY_PENDING = ['DOCUMENTS_COMPLETED', 'EXPERT_APPROVED', 'MANAGER_APPROVED', 'IN_PROGRESS', 'READY_FOR_PICKUP', 'COMPLETED'] as const;
export const blockedByIdentityReview = (identityReview: string, to: string) =>
  identityReview === 'PENDING' && (BLOCKED_WHILE_IDENTITY_PENDING as readonly string[]).includes(to);

export const IDENTITY_PENDING_MESSAGE = 'تأیید چهره قطعی نشد؛ درخواست «مشکوک / در حال بررسی» است و پس از تأیید هویت توسط کارمند ادامه می‌یابد.';
