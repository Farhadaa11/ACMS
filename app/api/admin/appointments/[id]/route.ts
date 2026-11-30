import {NextRequest, NextResponse} from 'next/server';
import {z} from 'zod';
import {db} from '@/lib/db';
import {writeAuditTx} from '@/lib/auth';
import {requirePerm, forbidden, badInput} from '@/lib/guard';
import {outcomeError, isCorrection} from '@/lib/appointment-calendar-core';
import {normalizeText} from '@/lib/doc-access-core';

export const dynamic = 'force-dynamic';

const schema = z.object({outcome: z.enum(['ATTENDED', 'NO_SHOW']), note: z.string().max(300).optional()});
const MESSAGES = {
  SAME: 'نتیجهٔ نوبت قبلاً همین ثبت شده است.',
  NOT_BOOKED: 'فقط نوبت فعال قابل ثبت نتیجه است.',
  TOO_EARLY: 'هنوز زمان ثبت این نتیجه نرسیده است.',
  TOO_LATE_TO_CORRECT: 'مهلت اصلاح عدم مراجعه گذشته است.',
} as const;

/** ثبت حضور یا عدم مراجعه. فقط در شعبهٔ خود کارمند (مدیر کل: همه)؛ اصلاح «عدم مراجعه» به «حضور» فقط با case.approve. */
export async function PATCH(req: NextRequest, {params}: {params: Promise<{id: string}>}) {
  const a = await requirePerm('case.review');
  if (!a) return forbidden();
  const {id} = await params;
  const p = schema.safeParse(await req.json().catch(() => null));
  if (!p.success) return badInput();

  const ap = await db.appointment.findUnique({where: {id}});
  // بیرون از دامنه = «یافت نشد» تا وجود نوبت‌های شعبهٔ دیگر لو نرود.
  if (!ap || (a.role !== 'SUPER_ADMIN' && ap.consulateId !== a.consulateId)) return NextResponse.json({error: 'یافت نشد.'}, {status: 404});
  if (isCorrection(ap.status, p.data.outcome) && !a.permissions.includes('case.approve')) return forbidden();

  const err = outcomeError(ap, p.data.outcome);
  if (err) return NextResponse.json({error: MESSAGES[err]}, {status: 409});

  const now = new Date();
  const changed = await db.$transaction(async (tx) => {
    // شرط روی وضعیت قبلی: ثبت هم‌زمان دو کارمند یا ثبت روی نوبتِ لغوشده نتیجهٔ دیگری را بازنویسی نمی‌کند.
    const r = await tx.appointment.updateMany({
      where: {id, status: ap.status},
      data: {status: p.data.outcome, outcomeById: a.id, outcomeAt: now, outcomeNote: normalizeText(p.data.note ?? '', 300) || null},
    });
    if (r.count === 1) await writeAuditTx(tx, a.id, 'APPOINTMENT_' + p.data.outcome, ap.reference, `from=${ap.status}`);
    return r.count === 1;
  });
  if (!changed) return NextResponse.json({error: 'نوبت هم‌زمان تغییر کرده است. صفحه را تازه‌سازی کنید.'}, {status: 409});
  return NextResponse.json({ok: true, status: p.data.outcome});
}
