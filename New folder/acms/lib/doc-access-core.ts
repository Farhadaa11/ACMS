// هستهٔ خالص سیاست «دسترسی موقت IT/پشتیبانی به مدرک» (بند ۱۹ سند) و تیکت‌های فنی. بدون دیتابیس.
// اصول: دلیل مکتوب، دو نفره (درخواست‌کننده ≠ تأییدکننده)، محدود به یک مدرکِ پروندهٔ تیکت، محدود به زمان و تعداد نمایش،
// دانلود فقط با تصریح تأییدکننده، و هر مرحله در Audit ثبت می‌شود (توسط مسیرها).

export const TICKET_STATUSES = ['OPEN', 'IN_PROGRESS', 'REFERRED', 'RESOLVED', 'CLOSED'] as const;
export type TicketStatus = typeof TICKET_STATUSES[number];
export const TICKET_PRIORITIES = ['LOW', 'NORMAL', 'HIGH'] as const;

const TICKET_FLOW: Record<TicketStatus, readonly TicketStatus[]> = {
  OPEN: ['IN_PROGRESS', 'REFERRED', 'CLOSED'],
  IN_PROGRESS: ['REFERRED', 'RESOLVED', 'CLOSED'],
  REFERRED: ['IN_PROGRESS', 'RESOLVED', 'CLOSED'],
  RESOLVED: ['CLOSED', 'IN_PROGRESS'], // بازگشایی مجاز؛ پس از CLOSED تغییری نیست
  CLOSED: [],
};
export const canTransitionTicket = (from: string, to: string): boolean =>
  (TICKET_FLOW[from as TicketStatus] ?? []).includes(to as TicketStatus);

export const MIN_RESOLUTION_LENGTH = 10;
export const MIN_REASON_LENGTH = 20;
export const MAX_TEXT_LENGTH = 1000;

export const normalizeText = (s: unknown, max = MAX_TEXT_LENGTH): string =>
  String(s ?? '').normalize('NFKC').replace(/\s+/g, ' ').trim().slice(0, max);

/** برای RESOLVED باید نتیجهٔ رفع مشکل ثبت شود (سند: «ثبت نتیجه رفع مشکل»). */
export const resolutionRequired = (to: string) => to === 'RESOLVED';

// ---- دسترسی موقت به مدرک ----
export const GRANT_STATUSES = ['PENDING', 'APPROVED', 'DENIED', 'REVOKED'] as const;
export type GrantStatus = typeof GRANT_STATUSES[number];

export const GRANT_LIMITS = {
  defaultMinutes: 30,
  maxMinutes: 60,
  minMinutes: 5,
  defaultViews: 3,
  maxViews: 5,
  /** درخواست تأییدنشده پس از این مدت دیگر قابل تأیید نیست (باید دوباره درخواست شود). */
  pendingTtlMs: 24 * 3_600_000,
} as const;

export const reasonOk = (reason: string): boolean => normalizeText(reason).length >= MIN_REASON_LENGTH;

const clampInt = (v: unknown, min: number, max: number, fallback: number): number => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.trunc(n))) : fallback;
};
export const clampMinutes = (v: unknown) => clampInt(v, GRANT_LIMITS.minMinutes, GRANT_LIMITS.maxMinutes, GRANT_LIMITS.defaultMinutes);
export const clampViews = (v: unknown) => clampInt(v, 1, GRANT_LIMITS.maxViews, GRANT_LIMITS.defaultViews);

export type GrantRow = {
  status: string;
  createdAt: Date;
  expiresAt: Date | null;
  maxViews: number;
  viewCount: number;
};
export type GrantState = 'PENDING' | 'PENDING_EXPIRED' | 'ACTIVE' | 'EXPIRED' | 'EXHAUSTED' | 'DENIED' | 'REVOKED';

/** وضعیت مؤثر (از زمان و تعداد نمایش محاسبه می‌شود؛ نیازی به job پاک‌سازی نیست). */
export function grantState(g: GrantRow, now = new Date()): GrantState {
  if (g.status === 'DENIED') return 'DENIED';
  if (g.status === 'REVOKED') return 'REVOKED';
  if (g.status === 'PENDING') return now.getTime() - g.createdAt.getTime() > GRANT_LIMITS.pendingTtlMs ? 'PENDING_EXPIRED' : 'PENDING';
  if (g.status !== 'APPROVED' || !g.expiresAt) return 'DENIED'; // وضعیت ناشناخته = بسته (fail-closed)
  if (g.expiresAt.getTime() <= now.getTime()) return 'EXPIRED';
  if (g.viewCount >= g.maxViews) return 'EXHAUSTED';
  return 'ACTIVE';
}

export const canView = (g: GrantRow, now = new Date()) => grantState(g, now) === 'ACTIVE';
export const canDecide = (g: GrantRow, now = new Date()) => grantState(g, now) === 'PENDING';
export const canRevoke = (g: GrantRow, now = new Date()) => {
  const s = grantState(g, now);
  return s === 'ACTIVE' || s === 'PENDING';
};

export type DecisionActor = {id: string; role: string};
/**
 * آیا این فرد می‌تواند این درخواست را تأیید/رد کند؟ (دامنهٔ پرونده جداگانه با accessibleRequest بررسی می‌شود.)
 * درخواست‌کننده هرگز تأییدکنندهٔ درخواست خودش نیست و نقش‌های فنی/مالی/پشتیبانی تأییدکنندهٔ مدرک نیستند.
 */
export function canDecideAs(actor: DecisionActor, requesterId: string, hasApprovePerm: boolean): boolean {
  if (actor.id === requesterId) return false;
  if (actor.role === 'IT_ADMIN' || actor.role === 'FINANCE' || actor.role === 'SUPPORT_OFFICER' || actor.role === 'CITIZEN') return false;
  return hasApprovePerm;
}

/** فقط مدرکِ پروندهٔ مرتبط با تیکت قابل درخواست است؛ تیکت بسته‌شده درخواست جدید نمی‌پذیرد. */
export function grantRequestError(t: {status: string; requestId: string | null}, doc: {requestId: string}): string | null {
  if (t.status === 'CLOSED' || t.status === 'RESOLVED') return 'تیکت بسته یا حل‌شده است.';
  if (!t.requestId) return 'برای درخواست دسترسی به مدرک، تیکت باید به یک پرونده مرتبط باشد.';
  if (t.requestId !== doc.requestId) return 'این مدرک به پروندهٔ تیکت تعلق ندارد.';
  return null;
}

/** حداکثر درخواست‌های دسترسی به مدرک برای هر کارمند در ساعت (جلوگیری از جمع‌آوری انبوه). */
export const REQUESTS_PER_HOUR = 10;
