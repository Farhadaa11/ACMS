import {NextRequest, NextResponse} from 'next/server';
import {db} from '@/lib/db';
import {requirePerm, forbidden, badInput} from '@/lib/guard';
import {zonedDayRange} from '@/lib/tz-core';

export const dynamic = 'force-dynamic';

/**
 * فهرست نوبت‌های یک روز برای ثبت حضور/عدم مراجعه: ?date=YYYY-MM-DD&consulateId=….
 * مدیر کل هر شعبه؛ سایر کارکنان فقط شعبهٔ خودشان (پارامتر consulateId نادیده گرفته می‌شود). فقط نام و کد نوبت برمی‌گردد.
 */
export async function GET(req: NextRequest) {
  const a = await requirePerm('case.review');
  if (!a) return forbidden();
  const q = req.nextUrl.searchParams;
  const consulateId = a.role === 'SUPER_ADMIN' ? q.get('consulateId') : a.consulateId;
  if (!consulateId) return badInput('شعبه مشخص نیست.');
  const c = await db.consulate.findUnique({where: {id: consulateId}, select: {timeZone: true}});
  if (!c) return badInput('شعبه مشخص نیست.');
  const range = zonedDayRange(q.get('date') ?? '', c.timeZone);
  if (!range) return badInput('تاریخ نامعتبر است.');

  const rows = await db.appointment.findMany({
    where: {consulateId, startsAt: {gte: range.startsAt, lt: range.endsAt}},
    orderBy: {startsAt: 'asc'},
    take: 300,
    select: {id: true, reference: true, startsAt: true, endsAt: true, status: true, outcomeAt: true, user: {select: {fullName: true}}},
  });
  return NextResponse.json({appointments: rows.map(({user, ...r}) => ({...r, fullName: user.fullName}))});
}
