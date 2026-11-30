import {NextRequest, NextResponse} from 'next/server';
import bcrypt from 'bcryptjs';
import {z} from 'zod';
import {db} from '@/lib/db';
import {getSession, audit} from '@/lib/auth';
import {rateLimitShared} from '@/lib/ratelimit-shared';
import {recordSecurityEvent} from '@/lib/security-events';
import {checkMfaCode, resetMfa, mfaMode} from '@/lib/mfa';

export const dynamic = 'force-dynamic';

const schema = z.object({password: z.string().min(1).max(128), code: z.string().min(6).max(16)});
const reply = (error: string, status: number, headers?: Record<string, string>) => NextResponse.json({error}, {status, headers});

/** غیرفعال‌سازی MFA توسط خود کاربر: رمز + کد فعلی لازم است و در حالت required ممنوع است. */
export async function POST(req: NextRequest) {
  const s = await getSession();
  if (!s) return reply('ابتدا وارد شوید.', 401);
  if (mfaMode() === 'required') return reply('در این سامانه احراز هویت دومرحله‌ای برای کارکنان اجباری است.', 403);

  const rl = await rateLimitShared('mfa-user:' + s.id, 6, 10 * 60_000);
  if (!rl.ok) return reply('تلاش بیش از حد مجاز است. بعداً دوباره تلاش کنید.', 429, {'retry-after': String(rl.retryAfter)});
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return reply('اطلاعات ورودی معتبر نیست.', 400);

  const user = await db.user.findUnique({where: {id: s.id}});
  if (!user?.mfaEnabledAt) return reply('احراز هویت دومرحله‌ای فعال نیست.', 409);
  const passwordOk = await bcrypt.compare(parsed.data.password, user.passwordHash);
  const codeOk = passwordOk && (await checkMfaCode(user.id, parsed.data.code)).ok;
  if (!codeOk) {
    await recordSecurityEvent('LOGIN_FAILED', {req, userId: user.id, path: '/api/account/mfa/disable', detail: 'MFA_DISABLE'});
    return reply('رمز یا کد نادرست است.', 400);
  }
  await resetMfa(user.id); // نشست‌های دیگر هم باطل می‌شوند
  await audit(user.id, 'MFA_DISABLED', 'SELF');
  return NextResponse.json({ok: true});
}
