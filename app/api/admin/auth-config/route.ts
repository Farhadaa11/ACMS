import {NextResponse} from 'next/server';
import {requirePerm,forbidden} from '@/lib/guard';
import {audit} from '@/lib/auth';
import {rubikaConfigured} from '@/lib/notifications/rubika';
export const dynamic='force-dynamic';
/** وضعیت پیکربندی احراز هویت و OTP ایمیلی برای مدیران. هرگز رمز، کلید API یا توکن را برمی‌گرداند. */
export async function GET(){
  const a=await requirePerm('it.manage');if(!a)return forbidden();
  const emailConfigured=!!(process.env.RESEND_API_KEY&&process.env.OTP_EMAIL_FROM);
  const otpMode=process.env.OTP_LOGIN_MODE||'off';
  const emailOtpEnabled=process.env.EMAIL_OTP_ENABLED==='true';
  const mfaStaffMode=process.env.MFA_STAFF_MODE==='on';
  await audit(a.id,'AUTH_CONFIG_VIEW','-').catch(()=>{});
  return NextResponse.json({
    emailOtp:{enabled:emailOtpEnabled,providerConfigured:emailConfigured,from:emailConfigured?process.env.OTP_EMAIL_FROM!:undefined},
    otpLoginMode:otpMode,
    mfaStaffMode,
    rubikaConfigured:rubikaConfigured(),
    note:'تنظیمات احراز هویت فقط از طریق متغیرهای محیطی سرور قابل تغییر است؛ این Endpoint فقط وضعیت خواندنی برمی‌گرداند.'
  })}
export async function POST(){return NextResponse.json({error:'تنظیمات احراز هویت از طریق API قابل تغییر نیست.'},{status:405})}
export async function PUT(){return NextResponse.json({error:'تنظیمات احراز هویت از طریق API قابل تغییر نیست.'},{status:405})}
export async function PATCH(){return NextResponse.json({error:'تنظیمات احراز هویت از طریق API قابل تغییر نیست.'},{status:405})}
export async function DELETE(){return NextResponse.json({error:'تنظیمات احراز هویت از طریق API قابل تغییر نیست.'},{status:405})}
