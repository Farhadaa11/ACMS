// SLA: مهلت رسیدگی بر پایهٔ روز کاری. تعطیلات آخر هفته و رسمی باید صریحاً پیکربندی شوند (حدس زده نمی‌شود).
// calendar = { weekend: number[] (0=یکشنبه … 6=شنبه، UTC روی تاریخ ISO), holidays: string[] ISO }.
const parse = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); if (!m) return null; const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])); return d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? d : null; };
const fmt = (d) => d.toISOString().slice(0, 10);
function checkCalendar(c) {
  if (!c || !Array.isArray(c.weekend) || !c.weekend.every((x) => Number.isInteger(x) && x >= 0 && x <= 6)) throw new Error('CALENDAR_WEEKEND_REQUIRED');
  if (c.weekend.length >= 7) throw new Error('CALENDAR_NO_WORKING_DAY');
  if (c.holidays && !Array.isArray(c.holidays)) throw new Error('CALENDAR_HOLIDAYS_INVALID');
}
export function isWorkingDay(iso, calendar) {
  checkCalendar(calendar); const d = parse(iso); if (!d) throw new Error('DATE_INVALID');
  return !calendar.weekend.includes(d.getUTCDay()) && !(calendar.holidays || []).includes(iso);
}
/** تاریخ سررسید = n روز کاریِ بعد از تاریخ ارسال. اگر ارسال در روز غیرکاری باشد، شمارش از روز کاری بعدی شروع می‌شود (روز ارسال شمرده نمی‌شود). */
export function addBusinessDays(startIso, n, calendar) {
  checkCalendar(calendar); const d = parse(startIso);
  if (!d) throw new Error('DATE_INVALID'); if (!Number.isInteger(n) || n < 0) throw new Error('DAYS_INVALID');
  let left = n, guard = 0;
  while (left > 0) { d.setUTCDate(d.getUTCDate() + 1); if (++guard > 3660) throw new Error('CALENDAR_NO_WORKING_DAY'); if (isWorkingDay(fmt(d), calendar)) left--; }
  return fmt(d);
}
export const SLA_DEFAULT_WORKING_DAYS = 2; // دستور مالک سامانه (۲۰۲۶-۱۱-۲۹)
export const dueDateFor = (submittedIso, calendar, days = SLA_DEFAULT_WORKING_DAYS) => addBusinessDays(submittedIso, days, calendar);
export const isOverdue = (dueIso, todayIso) => !!parse(dueIso) && !!parse(todayIso) && todayIso > dueIso;
