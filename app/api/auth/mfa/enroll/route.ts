import {NextRequest, NextResponse} from 'next/server';
import {z} from 'zod';
import {db} from '@/lib/db';
import {getSession, audit} from '@/lib/auth';
import {clientIp} from '@/lib/ratelimit';
import {rateLimitShared} from '@/lib/ratelimit-shared';
import {afterFactors} from '@/lib/login-flow';
import {readStepToken, beginEnrollment, confirmEnrollment, isStaffRole} from '@/lib/mfa';

export const dynamic = 'force-dynamic';

const schema = z.discriminatedUnion('action', [
  z.object({action: z.literal('start'), enrollToken: z.string().max(2000).optional()}),
  z.object({action: z.literal('confirm'), enrollToken: z.string().max(2000).optional(), code: z.string().min(6).max(12)}),
]);
const reply = (error: string, status: number, headers?: Record<string, string>) => NextResponse.json({error}, {status, headers});

/**
 * ثبت‌نام MFA: یا هنگام ورود (توکن ثبت‌نام پس از رمز درست، الزام required) یا برای کاربر واردشده (حالت optional).
 * راز و کدهای بازیابی فقط در همین پاسخ‌ها یک‌بار نمایش داده می‌شوند.
 */
export async function POST(req: NextRequest) {
  const ip = clientIp(req);
  const rl = await rateLimitShared('mfa-enroll:' + ip, 20, 10 * 60_000);
  if (!rl.ok) return reply('تلاش بیش از حد مجاز است. بعداً دوباره تلاش کنید.', 429, {'retry-after': String(rl.retryAfter)});

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return reply('اطلاعات ورودی معتبر نیست.', 400);

  // هویت: توکن ثبت‌نام (در جریان ورود) یا نشست معتبر؛ هرگز userId از بدنهٔ درخواست.
  let userId: string | null = null;
  let method = 'SESSION';
  if (parsed.data.enrollToken) {
    const t = await readStepToken(parsed.data.enrollToken, 'mfa-enroll');
    if (t) ({userId, method} = {userId: t.userId, method: t.method});
  } else {
    userId = (await getSession())?.id ?? null;
  }
  if (!userId) return reply('نشست ثبت‌نام نامعتبر یا منقضی شده است. دوباره وارد شوید.', 401);

  try {
    const user = await db.user.findUnique({where: {id: userId}});
    if (!user || !user.active || !isStaffRole(user.role)) return reply('نشست ثبت‌نام نامعتبر یا منقضی شده است. دوباره وارد شوید.', 401);
    if (user.mfaEnabledAt) return reply('احراز هویت دومرحله‌ای از قبل فعال است.', 409);

    if (parsed.data.action === 'start') {
      const begun = await beginEnrollment(user.id, user.username);
      if (!begun) return reply('احراز هویت دومرحله‌ای از قبل فعال است.', 409);
      return NextResponse.json({ok: true, secret: begun.secret, uri: begun.uri});
    }

    const byUser = await rateLimitShared('mfa-user:' + user.id, 6, 10 * 60_000);
    if (!byUser.ok) return reply('تلاش بیش از حد مجاز است. بعداً دوباره تلاش کنید.', 429, {'retry-after': String(byUser.retryAfter)});

    const done = await confirmEnrollment(user.id, parsed.data.code);
    if (!done) return reply('کد نادرست است؛ ساعت دستگاه را بررسی و دوباره تلاش کنید.', 400);
    await audit(user.id, 'MFA_ENABLED');

    // در جریان ورود، پس از ثبت‌نام موفق ادامهٔ عوامل (چهره/نشست) انجام می‌شود؛ کاربر واردشده فقط کدهای بازیابی را می‌گیرد.
    if (parsed.data.enrollToken) {
      const r = await afterFactors(user, ip, `${method}_MFA`, true);
      return NextResponse.json({...r.body, recoveryCodes: done.recoveryCodes}, {status: r.code});
    }
    return NextResponse.json({ok: true, recoveryCodes: done.recoveryCodes});
  } catch (e) {
    console.error('[mfa-enroll] unexpected error', e instanceof Error ? e.message : e);
    return reply('خطای داخلی سامانه؛ دوباره تلاش کنید.', 500);
  }
}
