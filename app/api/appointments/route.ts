import {NextRequest,NextResponse} from 'next/server';
import {z} from 'zod';
import {db} from '@/lib/db';
import {getSession,audit} from '@/lib/auth';
import {rateLimitShared} from '@/lib/ratelimit-shared';
import {bookAppointment,Refuse} from '@/lib/appointments-book';

export const dynamic='force-dynamic';
const json=(body:object,status=200)=>NextResponse.json(body,{status});

/** نوبت‌های فعال و آیندهٔ خود شهروند. */
export async function GET(){
 const s=await getSession();if(!s||s.role!=='CITIZEN')return json({error:'ابتدا وارد شوید.'},401);
 return json(await db.appointment.findMany({where:{userId:s.id,status:'BOOKED',startsAt:{gte:new Date()}},orderBy:{startsAt:'asc'},take:20}));
}

/** رزرو نوبت. بررسی ظرفیت و ثبت در یک تراکنش انجام می‌شود تا رزرو هم‌زمان از ظرفیت فراتر نرود. */
export async function POST(req:NextRequest){
 const s=await getSession();if(!s||s.role!=='CITIZEN')return json({error:'ابتدا وارد شوید.'},401);
 if(!(await rateLimitShared('book:'+s.id,10,10*60_000)).ok)return json({error:'تعداد درخواست‌ها زیاد است. کمی بعد تلاش کنید.'},429);
 const p=z.object({slotId:z.string().min(5).max(40),requestId:z.string().min(5).max(40).optional()}).safeParse(await req.json().catch(()=>null));
 if(!p.success)return json({error:'اطلاعات نامعتبر است.'},400);
 try{
  const ap=await bookAppointment(db,{userId:s.id,slotId:p.data.slotId,requestId:p.data.requestId});
  await audit(s.id,'APPOINTMENT_BOOKED',ap.reference);
  return json({reference:ap.reference,startsAt:ap.startsAt,endsAt:ap.endsAt},201);
 }catch(e){
  if(e instanceof Refuse)return json({error:e.msg},e.code);
  console.error('[appointments] book failed',e instanceof Error?e.message:e);
  return json({error:'رزرو نوبت انجام نشد.'},500);
 }
}
