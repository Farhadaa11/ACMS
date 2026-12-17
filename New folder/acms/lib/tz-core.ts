// منطقهٔ زمانی IANA برای هر مرکز (مثلاً Asia/Tehran). بدون اختلاف ساعت ثابت؛ محاسبه با Intl و پایگاه‌دادهٔ tz پلتفرم.
export const DEFAULT_CONSULATE_TZ = "Asia/Tehran";

export function isValidTimeZone(tz: string): boolean {
  if (typeof tz !== "string" || !tz || tz.length > 64) return false;
  try { new Intl.DateTimeFormat("en-US", {timeZone: tz}); return true; } catch { return false; }
}

/** اختلاف ساعت منطقه با UTC (دقیقه) در یک لحظهٔ مشخص. */
export function offsetMinutesAt(tz: string, at: Date): number {
  const p = new Intl.DateTimeFormat("en-US", {timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit"})
    .formatToParts(at).reduce<Record<string, number>>((o, x) => (x.type !== "literal" ? {...o, [x.type]: Number(x.value)} : o), {});
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - Math.floor(at.getTime() / 1000) * 1000) / 60_000);
}

/** زمان دیواری محلی (YYYY-MM-DD و دقیقهٔ روز) → لحظهٔ UTC در آن منطقه. تاریخ نامعتبر یا منطقهٔ نامعتبر → null. */
export function zonedToUtc(date: string, minutesOfDay: number, tz: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m || !isValidTimeZone(tz) || !Number.isInteger(minutesOfDay) || minutesOfDay < 0 || minutesOfDay > 1440) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const probe = new Date(Date.UTC(y, mo - 1, d));
  if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== mo - 1 || probe.getUTCDate() !== d) return null;
  const wall = probe.getTime() + minutesOfDay * 60_000;
  let guess = wall - offsetMinutesAt(tz, new Date(wall)) * 60_000;
  guess = wall - offsetMinutesAt(tz, new Date(guess)) * 60_000; // تصحیح دوم برای مرز DST
  return new Date(guess);
}

/** بازهٔ UTC یک روز تقویمیِ محلی؛ طول روز در مرز DST درست (۲۳/۲۵ ساعت) محاسبه می‌شود. */
export function zonedDayRange(date: string, tz: string): {startsAt: Date; endsAt: Date} | null {
  const s = zonedToUtc(date, 0, tz);
  if (!s) return null;
  const next = new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)) + 1));
  const e = zonedToUtc(next.toISOString().slice(0, 10), 0, tz);
  return e ? {startsAt: s, endsAt: e} : null;
}
