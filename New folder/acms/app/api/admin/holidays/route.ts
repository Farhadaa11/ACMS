import {NextRequest, NextResponse} from 'next/server';
import {z} from 'zod';
import {db} from '@/lib/db';
import {writeAuditTx} from '@/lib/auth';
import {requirePerm, forbidden, badInput} from '@/lib/guard';
import {zonedDayRange, DEFAULT_CONSULATE_TZ} from '@/lib/tz-core';
import {normalizeText} from '@/lib/doc-access-core';

export const dynamic = 'force-dynamic';

const schema = z.object({
  consulateId: z.string().min(5).max(40).nullable(), // null = تعطیلی سراسری (فقط مدیر کل)
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  title: z.string().min(2).max(100),
});

/** تعطیلی‌های آینده؛ مدیر شعبه فقط شعبهٔ خود را (و تعطیلی‌های سراسری را) می‌بیند. */
export async function GET() {
  const a = await requirePerm('case.approve');
  if (!a) return forbidden();
  const scope = a.role === 'SUPER_ADMIN' ? {} : {OR: [{consulateId: a.consulateId}, {consulateId: null}]};
  const rows = await db.consulateHoliday.findMany({
    where: {...scope, endsAt: {gt: new Date()}},
    orderBy: {startsAt: 'asc'},
    take: 200,
    select: {id: true, consulateId: true, startsAt: true, endsAt: true, title: true},
  });
  return NextResponse.json({holidays: rows});
}

/**
 * ثبت روز تعطیل. نوبت‌های قبلاً رزروشده در آن روز خودکار لغو نمی‌شوند (سیاست لغو/جابه‌جایی با مدیر است)؛
 * تعداد آن‌ها برگردانده می‌شود تا مدیر پیگیری کند. از این پس رزرو و ساخت بازه در آن روز رد می‌شود.
 */
export async function POST(req: NextRequest) {
  const a = await requirePerm('case.approve');
  if (!a) return forbidden();
  const p = schema.safeParse(await req.json().catch(() => null));
  if (!p.success) return badInput();
  const d = p.data;
  // تعطیلی سراسری فقط مدیر کل؛ مدیر شعبه فقط شعبهٔ خودش.
  if (d.consulateId === null ? a.role !== 'SUPER_ADMIN' : a.role !== 'SUPER_ADMIN' && a.consulateId !== d.consulateId) return forbidden();
  // منطقهٔ زمانی از رکورد مرکز خوانده می‌شود؛ مقدار ارسالی کلاینت پذیرفته نمی‌شود. تعطیلی سراسری: منطقهٔ پیش‌فرض ایران.
  let tz = DEFAULT_CONSULATE_TZ;
  if (d.consulateId) {
    const c = await db.consulate.findUnique({where: {id: d.consulateId}, select: {timeZone: true}});
    if (!c) return badInput('شعبهٔ انتخاب‌شده معتبر نیست.');
    tz = c.timeZone;
  }
  const range = zonedDayRange(d.date, tz);
  if (!range) return badInput('تاریخ نامعتبر است.');

  const dup = await db.consulateHoliday.count({where: {consulateId: d.consulateId, startsAt: range.startsAt}});
  if (dup) return NextResponse.json({error: 'این روز قبلاً به‌عنوان تعطیل ثبت شده است.'}, {status: 409});

  const affected = await db.appointment.count({
    where: {status: 'BOOKED', startsAt: {gte: range.startsAt, lt: range.endsAt}, ...(d.consulateId ? {consulateId: d.consulateId} : {})},
  });
  let created: {id: string};
  try {
    created = await db.$transaction(async (tx) => {
      const h = await tx.consulateHoliday.create({
        data: {consulateId: d.consulateId, startsAt: range.startsAt, endsAt: range.endsAt, title: normalizeText(d.title, 100), createdById: a.id},
        select: {id: true},
      });
      await writeAuditTx(tx, a.id, 'HOLIDAY_CREATED', `${d.consulateId ?? 'ALL'}:${d.date}`, `affectedBookings=${affected}`);
      return h;
    });
  } catch (e) {
    // درخواست هم‌زمان همان روز را پیش از ما ثبت کرده؛ قید یکتای دیتابیس (ایندکس جزئی) آن را رد می‌کند.
    if ((e as {code?: string})?.code === 'P2002') return NextResponse.json({error: 'این روز قبلاً به‌عنوان تعطیل ثبت شده است.'}, {status: 409});
    throw e;
  }
  return NextResponse.json({ok: true, id: created.id, affectedBookings: affected}, {status: 201});
}
