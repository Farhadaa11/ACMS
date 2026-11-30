import {NextRequest,NextResponse} from 'next/server';
import {db} from '@/lib/db';import {audit} from '@/lib/auth';import {actor,forbidden,badInput} from '@/lib/guard';
import {canManageTarget} from '@/lib/rbac-core';import {parseDataUrl,prepareFace,upsertFace,discard} from '@/lib/face/store';
export const dynamic='force-dynamic';export const runtime='nodejs';
/** ثبت/تعویض عکس ۳×۴ یک کاربر. مجاز: مدیر کل (هر کاربر از جمله خودش)؛ مدیر شعبه (کارکنان شعبهٔ خود). شهروند خودش نمی‌تواند عکس را عوض کند. */
export async function POST(req:NextRequest){
 const a=await actor();if(!a||a.role==='CITIZEN'||!a.permissions.includes('staff.manage'))return forbidden();
 const b=await req.json().catch(()=>null);if(!b||typeof b.userId!=='string')return badInput();
 if(b.consent!==true)return badInput('تأیید اخذ رضایت‌نامهٔ داده‌های بیومتریک الزامی است.');
 const t=await db.user.findUnique({where:{id:b.userId},select:{id:true,username:true,role:true,consulateId:true}});if(!t)return badInput('کاربر یافت نشد.');
 const ok=a.role==='SUPER_ADMIN'||canManageTarget({id:a.id,role:a.role,consulateId:a.consulateId},t,'staff');if(!ok)return forbidden();
 const photo=parseDataUrl(b.photo);if(!photo)return badInput('عکس ۳×۴ الزامی است (JPEG یا PNG، حداکثر ۱٫۵ مگابایت).');
 const f=await prepareFace(photo,b.photoDescriptor);if(!f.ok)return badInput(f.error);
 try{await upsertFace(t.id,f.prep,a.id)}catch{await discard(f.prep);return badInput('ذخیره نشد؛ دوباره تلاش کنید.')}
 await audit(a.id,'FACE_ENROLLED',t.username);return NextResponse.json({ok:true})}
