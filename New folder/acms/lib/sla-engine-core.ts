// موتور SLA مرحله‌ای (Stage 32) — هستهٔ خالص و بدون وابستگی به دیتابیس.
// ساعت SLA فقط در ساعت‌های «کاری» شمرده می‌شود: روزهای تعطیل هفته (پیش‌فرض جمعه) در منطقهٔ زمانی معتبر کنسولگری حذف می‌شوند.
const HOUR = 3_600_000;
export type SlaOpts = { tz?: string; weekend?: readonly number[] }; // weekend: ۰=یکشنبه … ۶=شنبه (مطابق Date.getDay)
export type SlaState = 'ON_TRACK' | 'AT_RISK' | 'BREACHED' | 'PAUSED' | 'DONE';
export const DEFAULT_TZ = 'Asia/Tehran';
const WD: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export function isValidTz(tz: string): boolean {
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; }
}
function weekdayIn(tz: string, t: number): number {
  const s = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short' }).format(new Date(t));
  return WD[s];
}
function mk(o: SlaOpts) {
  const tz = o.tz ?? DEFAULT_TZ;
  if (!isValidTz(tz)) throw new Error('INVALID_TIMEZONE');
  const weekend = o.weekend ?? [5];
  if (weekend.length >= 7) throw new Error('INVALID_WEEKEND');
  const cache = new Map<number, boolean>();
  // ساعتی که با شروع آن لحظه آغاز می‌شود «کاری» است؟ (به تفکیک روز محلی)
  const working = (t: number) => {
    const k = Math.floor(t / HOUR);
    let v = cache.get(k);
    if (v === undefined) { v = !weekend.includes(weekdayIn(tz, k * HOUR)); cache.set(k, v); }
    return v;
  };
  return { working };
}

/** مهلت = from + hours ساعتِ کاری. ساعت‌های تعطیل شمرده نمی‌شوند. */
export function addSlaHours(from: Date, hours: number, o: SlaOpts = {}): Date {
  if (!Number.isFinite(hours) || hours < 0 || hours > 24 * 365) throw new Error('INVALID_HOURS');
  const { working } = mk(o);
  let t = from.getTime(), left = Math.floor(hours * 60); // دقیقه
  while (left > 0) {
    const hourEnd = (Math.floor(t / HOUR) + 1) * HOUR;
    if (!working(t)) { t = hourEnd; continue; }
    const avail = Math.round((hourEnd - t) / 60000);
    const use = Math.min(avail, left);
    t += use * 60000; left -= use;
  }
  return new Date(t);
}

/** میلی‌ثانیهٔ کاریِ بین دو لحظه (منفی اگر b < a). */
export function workingMsBetween(a: Date, b: Date, o: SlaOpts = {}): number {
  if (b.getTime() < a.getTime()) return -workingMsBetween(b, a, o);
  const { working } = mk(o);
  let t = a.getTime(), sum = 0;
  const end = b.getTime();
  while (t < end) {
    const hourEnd = Math.min((Math.floor(t / HOUR) + 1) * HOUR, end);
    if (working(t)) sum += hourEnd - t;
    t = hourEnd;
  }
  return sum;
}

export function slaStatus(i: { enteredAt: Date; dueAt: Date; now: Date; paused?: boolean; done?: boolean; warnRatio?: number } & SlaOpts):
  { state: SlaState; remainingMs: number } {
  if (i.done) return { state: 'DONE', remainingMs: 0 };
  if (i.paused) return { state: 'PAUSED', remainingMs: 0 };
  const rem = workingMsBetween(i.now, i.dueAt, i);
  if (i.now.getTime() >= i.dueAt.getTime()) return { state: 'BREACHED', remainingMs: -workingMsBetween(i.dueAt, i.now, i) };
  const total = Math.max(1, workingMsBetween(i.enteredAt, i.dueAt, i));
  return { state: rem <= total * (i.warnRatio ?? 0.25) ? 'AT_RISK' : 'ON_TRACK', remainingMs: rem };
}

export type ExtensionIn = { currentDueAt: Date; newDueAt: Date; reason: string; canExtend: boolean; maxExtensionHours?: number; now: Date } & SlaOpts;
/** اعتبارسنجی تمدید: مجوز، دلیل، افزایشی بودن و سقف. خالی = مجاز. */
export function validateExtension(i: ExtensionIn): string[] {
  const e: string[] = [];
  if (!i.canExtend) e.push('FORBIDDEN');
  if (!i.reason || i.reason.trim().length < 5) e.push('REASON_REQUIRED');
  if (!(i.newDueAt.getTime() > i.currentDueAt.getTime())) e.push('MUST_EXTEND_FORWARD');
  if (i.now.getTime() > i.currentDueAt.getTime() + 30 * 24 * HOUR) e.push('TOO_LATE_TO_EXTEND');
  const cap = i.maxExtensionHours ?? 72;
  if (i.newDueAt.getTime() > i.currentDueAt.getTime() && workingMsBetween(i.currentDueAt, i.newDueAt, i) > cap * HOUR) e.push('EXCEEDS_MAX_EXTENSION');
  return e;
}

export type ScanRow = { instanceId: string; stepOrder: number; enteredAt: Date; dueAt: Date; paused?: boolean } & SlaOpts;
export type SlaEventOut = { instanceId: string; stepOrder: number; type: 'WARNED' | 'BREACHED'; dedupeKey: string };
/** رویدادهای لازم برای ثبت: هر (نمونه، مرحله، نوع، مهلتِ جاری) فقط یک‌بار (dedupeKey یکتا در DB). */
export function scanSla(rows: ScanRow[], now: Date, warnRatio = 0.25): SlaEventOut[] {
  const out: SlaEventOut[] = [];
  for (const r of rows) {
    const s = slaStatus({ ...r, now, warnRatio });
    if (s.state !== 'AT_RISK' && s.state !== 'BREACHED') continue;
    const type = s.state === 'AT_RISK' ? 'WARNED' : 'BREACHED';
    out.push({ instanceId: r.instanceId, stepOrder: r.stepOrder, type, dedupeKey: `${r.instanceId}:${r.stepOrder}:${type}:${r.dueAt.getTime()}` });
  }
  return out;
}
