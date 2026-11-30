import {NextRequest,NextResponse} from 'next/server';import {promises as fs} from 'fs';import path from 'path';import {audit} from '@/lib/auth';import {requirePerm,forbidden,badInput,tooMany} from '@/lib/guard';import {createBackup,listBackups,BACKUP_DIR,backupSecret} from '@/lib/backup';import {validBackupName} from '@/lib/backup-core';import {rateLimitShared} from '@/lib/ratelimit-shared';
export const dynamic='force-dynamic';
const backupConfigured=()=>{try{return backupSecret().length>=16}catch{return false}};
export async function GET(req:NextRequest){const u=await requirePerm('security.manage');if(!u)return forbidden();
 const dl=req.nextUrl.searchParams.get('download');
 if(dl){if(!validBackupName(dl))return badInput();try{const b=await fs.readFile(path.join(BACKUP_DIR,dl));await audit(u.id,'BACKUP_DOWNLOADED',dl);return new NextResponse(new Uint8Array(b),{headers:{'content-type':'application/octet-stream','content-disposition':'attachment; filename='+dl,'cache-control':'no-store'}})}catch{return NextResponse.json({error:'فایل یافت نشد.'},{status:404})}}
 return NextResponse.json({configured:backupConfigured(),items:await listBackups()})}
export async function POST(){const u=await requirePerm('security.manage');if(!u)return forbidden();const rl=await rateLimitShared('backup:'+u.id,3,10*60_000);if(!rl.ok)return tooMany(rl.retryAfter);
 if(!backupConfigured())return badInput('BACKUP_ENC_KEY اختصاصی (حداقل ۱۶ نویسه) در env تنظیم نشده است.');
 try{const r=await createBackup();await audit(u.id,'BACKUP_CREATED',r.name);return NextResponse.json({ok:true,...r},{status:201})}catch(e:any){await audit(u.id,'BACKUP_FAILED',undefined,String(e?.message||e).slice(0,300));return NextResponse.json({error:'ساخت پشتیبان ناموفق بود.'},{status:500})}}
