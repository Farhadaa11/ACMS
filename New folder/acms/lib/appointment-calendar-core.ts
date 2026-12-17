// هستهٔ خالص تقویم تعطیلات و ثبت نتیجهٔ نوبت (حضور/عدم مراجعه) — بند ۱۴ سند. بدون دیتابیس.
// سیاست جریمه برای عدم مراجعه در سند تعریف نشده؛ پس اینجا فقط «ثبت و گزارش» است و هیچ محدودیت خودکاری روی شهروند اعمال نمی‌شود.

export const APPOINTMENT_STATUSES = ['BOOKED', 'CANCELLED', 'ATTENDED', 'NO_SHOW'] as const;
export type AppointmentStatus = typeof APPOINTMENT_STATUSES[number];
export type Outcome = 'ATTENDED' | 'NO_SHOW';

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
export const DEFAULT_TZ_OFFSET_MINUTES = 270; // کابل؛ مثل مسیر ساخت بازه‌ها (تهران ۲۱۰)

/** بازهٔ UTC یک روز تقویمیِ محلی (YYYY-MM-DD) با اختلاف ساعت محلی نسبت به UTC. تاریخ نامعتبر → null (مثل ۳۱ فوریه). */
export function dayRange(date: string, tzOffsetMinutes = DEFAULT_TZ_OFFSET_MINUTES): {startsAt: Date; endsAt: Date} | null {
  const m = DATE_RE.exec(date);
  if (!m || !Number.isInteger(tzOffsetMinutes) || Math.abs(tzOffsetMinutes) > 14 * 60) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const probe = new Date(Date.UTC(y, mo - 1, d));
  if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== mo - 1 || probe.getUTCDate() !== d) return null;
  const start = probe.getTime() - tzOffsetMinutes * 60_000;
  return {startsAt: new Date(start), endsAt: new Date(start + 86_400_000)};
}

export type HolidayRow = {consulateId: string | null; startsAt: Date; endsAt: Date};
/** آیا لحظهٔ شروع نوبت در تعطیلیِ آن شعبه (یا تعطیلی سراسری با consulateId=null) می‌افتد؟ */
export function isHoliday(at: Date, consulateId: string, holidays: HolidayRow[]): boolean {
  const t = at.getTime();
  return holidays.some((h) => (h.consulateId === null || h.consulateId === consulateId) && t >= h.startsAt.getTime() && t < h.endsAt.getTime());
}

// ---- نتیجهٔ نوبت ----
export const OUTCOME_RULES = {
  /** ثبت «حضور» از این مدت پیش از شروع نوبت مجاز است (مراجعهٔ زودتر). */
  attendedEarlyMs: 60 * 60_000,
  /** «عدم مراجعه» فقط پس از پایان نوبت + این مهلت ثبت می‌شود (تا شهروند دیررسیده به ناحق غایب نشود). */
  noShowGraceMs: 15 * 60_000,
  /** اصلاح اشتباهِ «عدم مراجعه» به «حضور» تا این مدت پس از ثبت مجاز است. */
  correctionWindowMs: 7 * 86_400_000,
} as const;

export type OutcomeInput = {status: string; startsAt: Date; endsAt: Date; outcomeAt?: Date | null};

/** null = مجاز؛ وگرنه کد خطای قابل نمایش. */
export function outcomeError(a: OutcomeInput, to: Outcome, now = new Date()): 'NOT_BOOKED' | 'TOO_EARLY' | 'TOO_LATE_TO_CORRECT' | 'SAME' | null {
  if (a.status === to) return 'SAME';
  if (a.status === 'NO_SHOW' && to === 'ATTENDED') {
    const at = a.outcomeAt?.getTime();
    return at !== undefined && now.getTime() - at <= OUTCOME_RULES.correctionWindowMs ? null : 'TOO_LATE_TO_CORRECT';
  }
  if (a.status !== 'BOOKED') return 'NOT_BOOKED';
  if (to === 'ATTENDED') return now.getTime() >= a.startsAt.getTime() - OUTCOME_RULES.attendedEarlyMs ? null : 'TOO_EARLY';
  return now.getTime() >= a.endsAt.getTime() + OUTCOME_RULES.noShowGraceMs ? null : 'TOO_EARLY';
}

/** اصلاح ثبت قبلی (NO_SHOW→ATTENDED) اختیار بیشتری از ثبت اولیه می‌خواهد. */
export const isCorrection = (status: string, to: Outcome) => status === 'NO_SHOW' && to === 'ATTENDED';

/** آمار برای گزارش مدیریتی: نرخ عدم مراجعه از نوبت‌های «نتیجه‌دار» (لغوها و نوبت‌های هنوز نیامده حساب نمی‌شوند). */
export function noShowRate(statuses: string[]): {attended: number; noShow: number; rate: number | null} {
  const attended = statuses.filter((s) => s === 'ATTENDED').length;
  const noShow = statuses.filter((s) => s === 'NO_SHOW').length;
  const total = attended + noShow;
  return {attended, noShow, rate: total === 0 ? null : noShow / total};
}
