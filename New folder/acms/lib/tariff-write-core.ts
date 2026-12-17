// اعتبارسنجی خالص ثبت نسخهٔ جدید تعرفه (هماهنگ با قیدهای 006_tariff_integrity.sql).
export type TariffStartCheck = {ok: true} | {ok: false; code: 'INVALID_DATE' | 'NOT_AFTER_PREVIOUS'; message: string};
export function checkTariffStart(prevStartsAt: Date | null, starts: Date): TariffStartCheck {
  if (!(starts instanceof Date) || Number.isNaN(starts.getTime())) return {ok: false, code: 'INVALID_DATE', message: 'تاریخ شروع تعرفه نامعتبر است.'};
  if (prevStartsAt && starts.getTime() <= prevStartsAt.getTime()) return {ok: false, code: 'NOT_AFTER_PREVIOUS', message: 'تاریخ شروع باید پس از شروع نسخهٔ فعلی تعرفه باشد.'};
  return {ok: true};
}
/** نقض قید یکتایی (دو ثبت هم‌زمان برای یک خدمت/شعبه) — کد Prisma P2002. */
export function isUniqueViolation(e: unknown): boolean {
  return typeof e === 'object' && e !== null && (e as {code?: unknown}).code === 'P2002';
}
