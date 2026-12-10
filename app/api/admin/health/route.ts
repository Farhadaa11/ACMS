import {NextResponse} from 'next/server';
import {db} from '@/lib/db';
import {requirePerm,forbidden} from '@/lib/guard';
import {audit} from '@/lib/auth';
import {existsSync,accessSync,constants,statSync} from 'node:fs';
import path from 'node:path';
import {rubikaConfigured} from '@/lib/notifications/rubika';
export const dynamic='force-dynamic';
/** وضعیت اینتگراسیونسامانه برای مدیران (it.manage). جزئیات داخلی فقط با دسترسی مدیر نمایش داده می‌شود. هیچ پوشه یا مسافت فایل‌سistem حساس برنگردانده می‌شود. */
export async function GET(){
  const a=await requirePerm('it.manage');if(!a)return forbidden();
  const started=Date.now();
  const checks:Record<string,boolean>={database:false,backupStorage:false,documentStorage:false,emailOtp:false,rubika:false};
  try{await db.$queryRaw`SELECT 1`;checks.database=true}catch{}
  for(const [name,rel] of [['backupStorage','storage/backups'],['documentStorage','storage/documents']] as const){
    const p=path.join(process.cwd(),rel);
    try{if(!existsSync(p))throw new Error('missing');const st=statSync(p);if(!st.isDirectory())throw new Error('not dir');accessSync(p,constants.R_OK|constants.W_OK);checks[name]=true}catch{}}
  checks.emailOtp=!!(process.env.RESEND_API_KEY&&process.env.OTP_EMAIL_FROM);
  checks.rubika=rubikaConfigured();
  const ok=Object.values(checks).every(Boolean);
  await audit(a.id,'SYSTEM_HEALTH_VIEW',JSON.stringify(checks)).catch(()=>{});
  return NextResponse.json({ok,status:ok?'ok':'degraded',latencyMs:Date.now()-started,uptimeSeconds:Math.floor(process.uptime()),now:new Date().toISOString(),checks,
    note:'جزئیات فقط برای مدیران؛ هیچ نشانی ذخیره‌سازی خصوصی یا توکن برنگردانده می‌شود.'})}
