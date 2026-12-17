import {NextResponse} from 'next/server';
import {db} from '@/lib/db';
import {actor,forbidden} from '@/lib/guard';
import {verifyChain} from '@/lib/audit-chain';
import {canVerifyGlobalAudit} from '@/lib/admin-access-core';

export const dynamic='force-dynamic';
/** صحت زنجیرهٔ هش ممیزی را می‌سنجد؛ مقدار head را جای دیگری (مثلاً ایمیل ماهانهٔ مدیر) نگه دارید تا حذف انتهای لاگ هم آشکار شود. */
export async function GET(){
 const a=await actor();
 // اعتبارسنجی زنجیره، کل زنجیرهٔ سراسری را می‌خواند؛ خروجی آن فقط برای مدیر کل مجاز است.
 if(!a||!canVerifyGlobalAudit(a.role)||!a.permissions.includes('audit.view'))return forbidden();
 const rows=await db.auditLog.findMany({orderBy:{createdAt:'asc'},take:200_000,select:{id:true,userId:true,action:true,target:true,ipAddress:true,detail:true,createdAt:true,prevHash:true,hash:true}});
 return NextResponse.json(verifyChain(rows));
}
