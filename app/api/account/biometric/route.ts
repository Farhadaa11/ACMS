import {NextResponse} from 'next/server';
import {db} from '@/lib/db';import {getSession,audit} from '@/lib/auth';import {removeStored} from '@/lib/docs';
export const runtime='nodejs';
/** لغو رضایت بیومتریک خود شهروند: عکس مرجع، الگوی چهره و شواهد حذف می‌شود. فقط CITIZEN؛ کارکنان باید از طریق مدیر کل اقدام کنند تا کنترل ورود چهره دور زده نشود.
 *  اگر FACE_LOGIN_MODE=required باشد، ورود بعدی تا ثبت مجدد عکس مسدود می‌شود (پیام به کاربر داده می‌شود). */
export async function DELETE(){
 const s=await getSession();if(!s)return NextResponse.json({error:'ابتدا وارد شوید.'},{status:401});
 if(s.role!=='CITIZEN')return NextResponse.json({error:'لغو رضایت کارکنان فقط توسط مدیر کل انجام می‌شود.'},{status:403});
 const f=await db.faceProfile.findUnique({where:{userId:s.id},select:{photoStoredName:true}});
 if(!f)return NextResponse.json({error:'داده بیومتریکی ثبت نشده است.'},{status:404});
 await db.$transaction([db.biometricEvidence.deleteMany({where:{userId:s.id}}),db.faceProfile.delete({where:{userId:s.id}})]);
 await removeStored(f.photoStoredName);await audit(s.id,'BIOMETRIC_CONSENT_WITHDRAWN',s.id);
 return NextResponse.json({ok:true,warning:process.env.FACE_LOGIN_MODE==='required'?'برای ورود بعدی باید عکس ۳×۴ را دوباره ثبت کنید.':null})}
