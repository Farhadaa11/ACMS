import {NextResponse} from 'next/server';
import {cookies} from 'next/headers';
import {db} from '@/lib/db';
import {getSession, audit} from '@/lib/auth';

export const dynamic = 'force-dynamic';

/**
 * خروج: کوکی پاک می‌شود و (پیش‌فرض) sessionVersion کاربر افزایش می‌یابد تا توکن JWT کپی‌شده یا سرقت‌شده
 * بلافاصله باطل شود. این یعنی خروج از همهٔ دستگاه‌ها. برای خاموش‌کردن: LOGOUT_REVOKES_ALL_SESSIONS=0
 * (در آن حالت فقط کوکی همین مرورگر پاک می‌شود و توکن تا انقضا معتبر می‌ماند).
 * شکست در ابطال سمت سرور هرگز مانع پاک‌شدن کوکی نمی‌شود.
 */
export async function POST() {
  let revoked = false;
  if (process.env.LOGOUT_REVOKES_ALL_SESSIONS !== '0') {
    try {
      const s = await getSession();
      if (s) {
        await db.user.update({where: {id: s.id}, data: {sessionVersion: {increment: 1}}, select: {id: true}});
        await audit(s.id, 'LOGOUT', s.id, 'sessionVersion bumped');
        revoked = true;
      }
    } catch { /* کوکی در هر صورت پاک می‌شود */ }
  }
  (await cookies()).delete('acms_session');
  return NextResponse.json({ok: true, revoked});
}
