// دسترسی دیتابیسی به تقویم تعطیلات (منطق خالص در appointment-calendar-core).
import type {PrismaClient} from '@prisma/client';
import {isHoliday} from './appointment-calendar-core';

type Db = Pick<PrismaClient, 'consulateHoliday'>;

/** تعطیلی‌های مؤثر بر یک شعبه که با بازهٔ [from, to) هم‌پوشانی دارند (شعبه + سراسری). */
export const holidaysBetween = (db: Db, consulateId: string, from: Date, to: Date) =>
  db.consulateHoliday.findMany({
    where: {OR: [{consulateId}, {consulateId: null}], startsAt: {lt: to}, endsAt: {gt: from}},
    select: {consulateId: true, startsAt: true, endsAt: true},
  });

/** آیا نوبتی که در این لحظه شروع می‌شود، در روز تعطیل این شعبه است؟ */
export async function isHolidayAt(db: Db, consulateId: string, at: Date): Promise<boolean> {
  const rows = await holidaysBetween(db, consulateId, at, new Date(at.getTime() + 1));
  return isHoliday(at, consulateId, rows);
}
