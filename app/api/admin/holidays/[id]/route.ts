import {NextRequest, NextResponse} from 'next/server';
import {db} from '@/lib/db';
import {writeAuditTx} from '@/lib/auth';
import {requirePerm, forbidden} from '@/lib/guard';

export const dynamic = 'force-dynamic';

/** حذف روز تعطیل (مثلاً ثبت اشتباه). همان قواعد دامنه: تعطیلی سراسری فقط مدیر کل، شعبه‌ای فقط مدیر همان شعبه. */
export async function DELETE(_: NextRequest, {params}: {params: Promise<{id: string}>}) {
  const a = await requirePerm('case.approve');
  if (!a) return forbidden();
  const {id} = await params;
  const h = await db.consulateHoliday.findUnique({where: {id}});
  if (!h) return NextResponse.json({error: 'یافت نشد.'}, {status: 404});
  const allowed = a.role === 'SUPER_ADMIN' || (h.consulateId !== null && h.consulateId === a.consulateId);
  if (!allowed) return forbidden();
  await db.$transaction(async (tx) => {
    await tx.consulateHoliday.delete({where: {id}});
    await writeAuditTx(tx, a.id, 'HOLIDAY_DELETED', `${h.consulateId ?? 'ALL'}:${h.startsAt.toISOString().slice(0, 10)}`);
  });
  return NextResponse.json({ok: true});
}
