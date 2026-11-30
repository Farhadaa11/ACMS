import {NextRequest, NextResponse} from 'next/server';
import {z} from 'zod';
import {db} from '@/lib/db';
import {audit} from '@/lib/auth';
import {clientIp} from '@/lib/ratelimit';
import {rateLimitShared} from '@/lib/ratelimit-shared';
import {recordSecurityEvent} from '@/lib/security-events';
import {isLocked} from '@/lib/login-policy';
import {recordLoginFailure} from '@/lib/login-failure';
import {afterFactors} from '@/lib/login-flow';
import {readStepToken, checkMfaCode} from '@/lib/mfa';

export const dynamic = 'force-dynamic';

const schema = z.object({challenge: z.string().min(20).max(2000), code: z.string().min(6).max(16)});
const TOO_MANY = 'تلاش بیش از حد مجاز است. بعداً دوباره تلاش کنید.';
const BAD = 'کد نادرست یا منقضی شده است. دوباره وارد شوید.';
const reply = (error: string, status: number, headers?: Record<string, string>) => NextResponse.json({error}, {status, headers});

/** مرحلهٔ دوم ورود کارکنان: توکن مرحله‌ای (پس از رمز درست) + کد TOTP یا کد بازیابی. */
export async function POST(req: NextRequest) {
  const ip = clientIp(req);
  const byIp = await rateLimitShared('mfa-verify:' + ip, 30, 10 * 60_000);
  if (!byIp.ok) return reply(TOO_MANY, 429, {'retry-after': String(byIp.retryAfter)});

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return reply(BAD, 401);
  const step = await readStepToken(parsed.data.challenge, 'mfa');
  if (!step) return reply(BAD, 401);

  // سقف برای هر کاربر (مستقل از IP): حدس‌زدن کد ۶ رقمی از چند مبدأ هم محدود می‌ماند.
  const byUser = await rateLimitShared('mfa-user:' + step.userId, 6, 10 * 60_000);
  if (!byUser.ok) return reply(TOO_MANY, 429, {'retry-after': String(byUser.retryAfter)});

  try {
    const user = await db.user.findUnique({where: {id: step.userId}});
    if (!user || !user.active || isLocked(user)) return reply(BAD, 401);

    const check = await checkMfaCode(user.id, parsed.data.code);
    if (!check.ok) {
      await recordLoginFailure(db, user.id);
      await audit(user.id, 'MFA_FAILED');
      await recordSecurityEvent('LOGIN_FAILED', {req, ip, userId: user.id, path: '/api/auth/mfa/verify', detail: 'MFA'});
      return reply(BAD, 401);
    }
    if (check.usedRecovery) await audit(user.id, 'MFA_RECOVERY_USED', undefined, `left=${check.recoveryLeft}`);
    const r = await afterFactors(user, ip, `${step.method}_MFA`, true);
    return NextResponse.json({...r.body, ...(check.usedRecovery ? {recoveryLeft: check.recoveryLeft} : {})}, {status: r.code});
  } catch (e) {
    console.error('[mfa-verify] unexpected error', e instanceof Error ? e.message : e);
    return reply('خطای داخلی سامانه؛ دوباره تلاش کنید.', 500);
  }
}
