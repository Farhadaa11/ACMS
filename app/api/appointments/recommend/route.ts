import {NextRequest,NextResponse} from 'next/server';
import {z} from 'zod';
import {db} from '@/lib/db';
import {getSession} from '@/lib/auth';
import {rateLimitShared} from '@/lib/ratelimit-shared';
import {rankAppointmentCandidates} from '@/lib/appointment-smart-core';

export const dynamic='force-dynamic';
const json=(body:object,status=200)=>NextResponse.json(body,{status});

/** پیشنهاد هوشمند نوبت: فقط بازه‌های آینده و دارای ظرفیت را بر اساس خدمت/روز/بازه زمانی رتبه‌بندی می‌کند. */
export async function GET(req:NextRequest){
 const s=await getSession();if(!s||s.role!=='CITIZEN')return json({error:'ابتدا وارد شوید.'},401);
 if(!(await rateLimitShared('appt-recommend:'+s.id,30,60_000)).ok)return json({error:'تعداد درخواست‌ها زیاد است. کمی بعد تلاش کنید.'},429);
 const q=req.nextUrl.searchParams;
 const p=z.object({consulateId:z.string().min(5).max(40),serviceId:z.string().min(1).max(40).optional(),preferredDate:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),period:z.enum(['MORNING','AFTERNOON','ANY']).default('ANY')}).safeParse({consulateId:q.get('consulateId')||undefined,serviceId:q.get('serviceId')||undefined,preferredDate:q.get('preferredDate')||undefined,period:q.get('period')||'ANY'});
 if(!p.success)return json({error:'اطلاعات نامعتبر است.'},400);
 const from=p.data.preferredDate?new Date(p.data.preferredDate+'T00:00:00Z'):new Date();
 const start=new Date(Math.max(from.getTime(),Date.now()+60*60_000));
 const to=new Date(start.getTime()+31*86_400_000);
 const slots=await db.appointmentSlot.findMany({where:{consulateId:p.data.consulateId,active:true,startsAt:{gte:start,lt:to},...(p.data.serviceId?{OR:[{serviceId:p.data.serviceId},{serviceId:null}]}:{})},orderBy:{startsAt:'asc'},take:500});
 const ids=slots.map(x=>x.id);
 const booked=ids.length?await db.appointment.groupBy({by:['slotId'],where:{slotId:{in:ids},status:'BOOKED'},_count:{_all:true}}):[];
 const counts=new Map(booked.map(x=>[x.slotId,x._count._all]));
 const ranked=rankAppointmentCandidates(slots.map(x=>({id:x.id,startsAt:x.startsAt,endsAt:x.endsAt,capacity:x.capacity,remaining:Math.max(0,x.capacity-(counts.get(x.id)||0)),serviceId:x.serviceId})),p.data).slice(0,5);
 return json({recommendations:ranked.map(x=>({id:x.id,startsAt:x.startsAt,endsAt:x.endsAt,serviceId:x.serviceId,remaining:x.remaining}))});
}
