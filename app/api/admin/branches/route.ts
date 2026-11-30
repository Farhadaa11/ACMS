import {NextRequest,NextResponse} from 'next/server';
import {z} from 'zod';
import {db} from '@/lib/db';
import {writeAuditTx} from '@/lib/auth';
import {actor,forbidden,badInput} from '@/lib/guard';import {isValidTimeZone} from '@/lib/tz-core';
export const dynamic='force-dynamic';
// مدیریت شعب و نمایندگی‌های کنسولی (سلسله‌مراتب: سفارت ← کنسولگری/نمایندگی).
// خواندن: مدیر کل همهٔ شعب؛ مدیر شعبه فقط شعبهٔ خودش؛ IT فهرست شعب (بدون آمار پرونده). نوشتن: فقط branch.manage (مدیر کل).
// حذف وجود ندارد: شعبه فقط غیرفعال می‌شود (حذف قبلی با Cascade خطرناک بود).
const CLOSED=['COMPLETED','READY_FOR_PICKUP','REJECTED'];
const base=z.object({
 name:z.string().min(3).max(120),city:z.string().min(2).max(80),
 code:z.string().regex(/^[A-Z0-9_-]{2,12}$/).nullish(),
 type:z.enum(['EMBASSY','CONSULATE','REPRESENTATION']).default('CONSULATE'),
 namePs:z.string().max(120).nullish(),nameEn:z.string().max(120).nullish(),
 country:z.string().max(80).optional(),address:z.string().max(300).optional(),
 email:z.string().email().max(120).nullish().or(z.literal('')),phone:z.string().max(30).nullish(),
 parentId:z.string().nullish(),
 timeZone:z.string().min(3).max(60).refine(isValidTimeZone,'منطقهٔ زمانی IANA نامعتبر است.').optional()});

export async function GET(){
 const a=await actor();if(!a||a.role==='CITIZEN')return forbidden();
 const perms=a.permissions as string[];
 if(!perms.includes('branch.view')&&!perms.includes('branch.manage')&&!perms.includes('it.manage'))return forbidden();
 const global=a.role==='SUPER_ADMIN'||a.role==='IT_ADMIN';
 if(!global&&!a.consulateId)return NextResponse.json([]);
 const where=global?{}:{id:a.consulateId!};
 const list=await db.consulate.findMany({where,orderBy:[{type:'asc'},{name:'asc'}]});
 const ids=list.map(x=>x.id);
 const withCases=perms.includes('report.view');
 const [staff,reqs]=await Promise.all([
  db.user.groupBy({by:['consulateId'],where:{consulateId:{in:ids},role:{not:'CITIZEN'},active:true},_count:true}),
  withCases?db.consularRequest.groupBy({by:['consulateId','status'],where:{consulateId:{in:ids}},_count:true}):Promise.resolve([])]);
 return NextResponse.json(list.map(c=>({
  id:c.id,code:c.code,type:c.type,name:c.name,namePs:c.namePs,nameEn:c.nameEn,city:c.city,country:c.country,address:c.address,email:c.email,phone:c.phone,active:c.active,parentId:c.parentId,timeZone:c.timeZone,
  staffCount:staff.find(s=>s.consulateId===c.id)?._count??0,
  requestsByStatus:withCases?Object.fromEntries((reqs as any[]).filter(x=>x.consulateId===c.id).map(x=>[x.status,x._count])):null})))}

async function parentOk(type:string,parentId?:string|null,selfId?:string){
 if(type==='EMBASSY')return parentId?'سفارت نمی‌تواند زیرمجموعهٔ شعبهٔ دیگر باشد.':null;
 if(!parentId)return null;if(parentId===selfId)return 'شعبه نمی‌تواند زیرمجموعهٔ خودش باشد.';
 const p=await db.consulate.findUnique({where:{id:parentId},select:{type:true}});
 return p&&p.type==='EMBASSY'?null:'شعبهٔ والد باید یک سفارت باشد.'}

export async function POST(req:NextRequest){
 const a=await actor();if(!a||!(a.permissions as string[]).includes('branch.manage'))return forbidden();
 const p=base.safeParse(await req.json().catch(()=>null));if(!p.success)return badInput();
 const d=p.data;const e=await parentOk(d.type,d.parentId);if(e)return badInput(e);
 try{const c=await db.$transaction(async tx=>{const c=await tx.consulate.create({data:{name:d.name,city:d.city,code:d.code||null,type:d.type,namePs:d.namePs||null,nameEn:d.nameEn||null,country:d.country||undefined,address:d.address||'',email:d.email||null,phone:d.phone||null,parentId:d.parentId||null,...(d.timeZone?{timeZone:d.timeZone}:{})}});await writeAuditTx(tx,a.id,'BRANCH_CREATED',c.id,JSON.stringify({name:c.name,type:c.type}));return c});return NextResponse.json({id:c.id},{status:201})}
 catch(x:any){return badInput(x?.code==='P2002'?'نام یا کد شعبه تکراری است.':undefined)}}

export async function PATCH(req:NextRequest){
 const a=await actor();if(!a||!(a.permissions as string[]).includes('branch.manage'))return forbidden();
 const p=base.partial().extend({id:z.string(),active:z.boolean().optional()}).safeParse(await req.json().catch(()=>null));if(!p.success)return badInput();
 const {id,active,...rest}=p.data;const cur=await db.consulate.findUnique({where:{id}});if(!cur)return badInput('شعبه یافت نشد.');
 const type=rest.type??cur.type;const pid=rest.parentId===undefined?cur.parentId:rest.parentId;
 const e=await parentOk(type,pid,id);if(e)return badInput(e);
 if(active===false&&cur.active){// غیرفعال‌سازی فقط وقتی پرونده‌ی باز ندارد
  const open=await db.consularRequest.count({where:{consulateId:id,status:{notIn:CLOSED}}});
  if(open>0)return NextResponse.json({error:`این شعبه ${open} پروندهٔ باز دارد؛ ابتدا آن‌ها را منتقل یا تکمیل کنید.`},{status:409})}
 try{await db.$transaction(async tx=>{await tx.consulate.update({where:{id},data:{...(rest.name!==undefined?{name:rest.name}:{}),...(rest.timeZone!==undefined?{timeZone:rest.timeZone}:{}),...(rest.city!==undefined?{city:rest.city}:{}),...(rest.code!==undefined?{code:rest.code||null}:{}),...(rest.type!==undefined?{type:rest.type}:{}),...(rest.namePs!==undefined?{namePs:rest.namePs||null}:{}),...(rest.nameEn!==undefined?{nameEn:rest.nameEn||null}:{}),...(rest.country!==undefined?{country:rest.country}:{}),...(rest.address!==undefined?{address:rest.address}:{}),...(rest.email!==undefined?{email:rest.email||null}:{}),...(rest.phone!==undefined?{phone:rest.phone||null}:{}),...(rest.parentId!==undefined?{parentId:rest.parentId||null}:{}),...(active!==undefined?{active}:{})}});await writeAuditTx(tx,a.id,active===undefined?'BRANCH_UPDATED':'BRANCH_ACTIVE_'+active,id)});return NextResponse.json({ok:true})}
 catch(x:any){return badInput(x?.code==='P2002'?'نام یا کد شعبه تکراری است.':undefined)}}
