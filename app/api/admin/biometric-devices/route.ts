import {NextRequest,NextResponse} from 'next/server';import {z} from 'zod';
import {db} from '@/lib/db';import {audit,writeAuditTx} from '@/lib/auth';import {requirePerm,forbidden,badInput} from '@/lib/guard';import {DEVICE_STATUSES} from '@/lib/appointment-resources-core';
export const dynamic='force-dynamic';
/** مدیریت دستگاه‌های بیومتریک مرکز. مدیر شعبه فقط برای شعبهٔ خودش؛ مدیر کل برای همه. */
const scopeOk=(a:{role:string;consulateId:string|null},cid:string)=>a.role==='SUPER_ADMIN'||a.consulateId===cid;
export async function GET(req:NextRequest){const a=await requirePerm('case.approve');if(!a)return forbidden();
 const cid=req.nextUrl.searchParams.get('consulateId')||a.consulateId||'';if(!cid||!scopeOk(a,cid))return forbidden();
 return NextResponse.json({devices:await db.biometricDevice.findMany({where:{consulateId:cid},orderBy:{name:'asc'}})})}
export async function POST(req:NextRequest){const a=await requirePerm('case.approve');if(!a)return forbidden();
 const p=z.object({consulateId:z.string().min(5).max(40),name:z.string().min(2).max(60),serial:z.string().max(60).optional(),note:z.string().max(200).optional()}).safeParse(await req.json().catch(()=>null));if(!p.success)return badInput();
 if(!scopeOk(a,p.data.consulateId))return forbidden();if(!await db.consulate.findUnique({where:{id:p.data.consulateId},select:{id:true}}))return badInput('شعبه نامعتبر است.');
 try{const d=await db.biometricDevice.create({data:p.data});await audit(a.id,'BIOMETRIC_DEVICE_CREATED',d.id,p.data.name);return NextResponse.json({id:d.id},{status:201})}
 catch(e:any){if(e?.code==='P2002')return NextResponse.json({error:'دستگاه با این نام در این مرکز وجود دارد.'},{status:409});throw e}}
/** تغییر وضعیت. با MAINTENANCE/OUT_OF_SERVICE/غیرفعال‌شدن، بازه‌های آیندهٔ همان دستگاه بسته می‌شوند؛ نوبت‌های ثبت‌شده خودکار لغو نمی‌شوند و برای تماس کارمند فهرست می‌شوند. */
export async function PATCH(req:NextRequest){const a=await requirePerm('case.approve');if(!a)return forbidden();
 const p=z.object({id:z.string().min(5).max(40),status:z.enum(DEVICE_STATUSES).optional(),active:z.boolean().optional(),note:z.string().max(200).optional()}).safeParse(await req.json().catch(()=>null));if(!p.success)return badInput();
 const d=await db.biometricDevice.findUnique({where:{id:p.data.id}});if(!d)return NextResponse.json({error:'پیدا نشد.'},{status:404});if(!scopeOk(a,d.consulateId))return forbidden();
 const status=p.data.status??d.status,active=p.data.active??d.active;const unusable=status!=='OPERATIONAL'||!active;
 const now=new Date();
 const result=await db.$transaction(async tx=>{
  await tx.biometricDevice.update({where:{id:d.id},data:{status,active,note:p.data.note??d.note}});
  if(!unusable)return{closedSlots:0,affected:[] as {reference:string;startsAt:Date}[]};
  const slots=await tx.appointmentSlot.findMany({where:{deviceId:d.id,active:true,startsAt:{gt:now}},select:{id:true}});
  if(slots.length)await tx.appointmentSlot.updateMany({where:{id:{in:slots.map(s=>s.id)}},data:{active:false}});
  const affected=slots.length?await tx.appointment.findMany({where:{slotId:{in:slots.map(s=>s.id)},status:'BOOKED'},select:{reference:true,startsAt:true},orderBy:{startsAt:'asc'},take:200}):[];
  await writeAuditTx(tx,a.id,'BIOMETRIC_DEVICE_UPDATED',d.id,`${status}:${active}:closedSlots=${slots.length}:affected=${affected.length}`);return{closedSlots:slots.length,affected}});
 return NextResponse.json({ok:true,status,active,closedSlots:result.closedSlots,appointmentsNeedingContact:result.affected})}
