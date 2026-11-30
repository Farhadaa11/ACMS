import {NextRequest,NextResponse} from 'next/server';import {db} from '@/lib/db';import {requirePerm,forbidden} from '@/lib/guard';import {audit} from '@/lib/auth';
import {attendanceScope,clampDays} from '@/lib/attendance-core';
export const dynamic='force-dynamic';
/** حضور کارکنان در دامنهٔ مجاز: IT/مدیر کل همه، مدیر شعبه فقط مرکز خود. محتوای پرونده‌ها هرگز در این مسیر نیست. */
export async function GET(req:NextRequest){
 const a=await requirePerm('attendance.view');if(!a)return forbidden();
 const sc=attendanceScope(a.role,a.consulateId,true);if(sc.kind==='none')return forbidden();
 const days=clampDays(req.nextUrl.searchParams.get('days'));const from=new Date(Date.now()-days*86_400_000);
 const where:any={checkInAt:{gte:from},...(sc.kind==='branch'?{consulateId:sc.consulateId}:{})};
 const rows=await db.attendance.findMany({where,orderBy:{checkInAt:'desc'},take:500});
 const users=await db.user.findMany({where:{id:{in:[...new Set(rows.map(r=>r.userId))]}},select:{id:true,username:true,fullName:true,role:true}});
 const cs=await db.consulate.findMany({where:{id:{in:[...new Set(rows.map(r=>r.consulateId).filter(Boolean) as string[])]}},select:{id:true,name:true}});
 const u=new Map(users.map(x=>[x.id,x])),c=new Map(cs.map(x=>[x.id,x.name]));
 await audit(a.id,'ATTENDANCE_VIEW',sc.kind==='branch'?sc.consulateId:'ALL').catch(()=>{});
 return NextResponse.json({days,rows:rows.map(r=>({id:r.id,username:u.get(r.userId)?.username??'—',fullName:u.get(r.userId)?.fullName??'—',role:u.get(r.userId)?.role??'—',center:r.consulateId?c.get(r.consulateId)??'—':'—',
  checkInAt:r.checkInAt,checkOutAt:r.checkOutAt,ip:r.checkInIp,faceVerified:r.faceVerified,authMethod:r.authMethod,status:r.status}))})}
