import {NextRequest, NextResponse} from 'next/server';
import {z} from 'zod';
import {db} from '@/lib/db';
import {writeAuditTx} from '@/lib/auth';
import {requirePerm, forbidden, badInput} from '@/lib/guard';
import {resetMfa, isStaffRole} from '@/lib/mfa';

export const dynamic = 'force-dynamic';

/**
 * بازنشانی MFA یک کارمند (گم‌شدن دستگاه و کدهای بازیابی): فقط SUPER_ADMIN، نه برای خودش و نه برای مدیر کل دیگر.
 * راز و کدهای بازیابی پاک و همهٔ نشست‌های او باطل می‌شود؛ در حالت required باید دوباره ثبت‌نام کند. مدیر راز را هرگز نمی‌بیند.
 */
export async function POST(req: NextRequest) {
  const actor = await requirePerm('users.manage');
  if (!actor || actor.role !== 'SUPER_ADMIN') return forbidden();
  const parsed = z.object({id: z.string().min(1).max(64)}).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return badInput();

  const target = await db.user.findUnique({where: {id: parsed.data.id}, select: {id: true, username: true, role: true, mfaEnabledAt: true}});
  if (!target || target.id === actor.id || target.role === 'SUPER_ADMIN' || !isStaffRole(target.role)) {
    return badInput('این کاربر قابل بازنشانی نیست.');
  }
  // بازنشانی MFA و ممیزی در یک تراکنش
  await db.$transaction(async (tx) => {
    await resetMfa(target.id, tx);
    await writeAuditTx(tx, actor.id, 'MFA_RESET_BY_ADMIN', target.username);
  });
  return NextResponse.json({ok: true});
}
