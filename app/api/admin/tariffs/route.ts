import {NextRequest,NextResponse} from 'next/server';import {z} from 'zod';import {db} from '@/lib/db';import {writeAuditTx} from '@/lib/auth';import {requirePerm,forbidden,badInput} from '@/lib/guard';import {pickTariff,tariffReadScope} from '@/lib/tariff-core';import {usableRate,getSettings} from '@/lib/rate/service';import {usdCentsToToman} from '@/lib/money';
import {checkTariffStart,isUniqueViolation} from '@/lib/tariff-write-core';
class TariffInputError extends Error{}
export const dynamic='force-dynamic';
export async function GET(){const u=await requirePerm('tariff.view');if(!u)return forbidden();
 const scope=tariffReadScope(u.role,u.consulateId);if(scope.kind==='none')return forbidden();
 const tariffWhere=scope.kind==='all'?{}:{OR:[{consulateId:scope.consulateId},{consulateId:null}]};
 const consulateWhere=scope.kind==='all'?{}:{id:scope.consulateId};
 const [services,consulates,rows,pick,st]=await Promise.all([db.service.findMany({orderBy:{title:'asc'}}),db.consulate.findMany({where:consulateWhere,orderBy:{name:'asc'}}),db.tariff.findMany({where:tariffWhere,orderBy:{startsAt:'desc'},take:1000}),usableRate(),getSettings()]);
 const now=new Date();const conv=(c:number|null)=>{if(c==null||!pick.usable)return null;try{return usdCentsToToman(c,pick.usable.rate,st.roundingUnit)}catch{return null}};
 const tariffConsulateId=scope.kind==='branch'?scope.consulateId:null;
 return NextResponse.json({canManage:u.permissions.includes('tariff.manage'),rateAvailable:!!pick.usable,consulates,
  services:services.map(s=>{const cur=pickTariff(rows,s.id,tariffConsulateId,now);return{id:s.id,code:s.code,title:s.title,active:s.active,current:cur&&{...cur,toman:conv(cur.priceUsdCents)},
   history:rows.filter(r=>r.serviceId===s.id).slice(0,30).map(r=>({...r,toman:conv(r.priceUsdCents)}))}})})}
const setS=z.object({serviceId:z.string().min(5),consulateId:z.string().min(5).nullable().optional(),priceUsdCents:z.number().int().min(0).max(100_000_000),reason:z.string().trim().min(5).max(300),startsAt:z.string().datetime().optional()});
export async function POST(req:NextRequest){const u=await requirePerm('tariff.manage');if(!u)return forbidden();
 const p=setS.safeParse(await req.json().catch(()=>null));if(!p.success)return badInput();const d=p.data;
 const svc=await db.service.findUnique({where:{id:d.serviceId}});if(!svc)return badInput('خدمت یافت نشد.');
 let consulateId=d.consulateId??null;
 if(u.role!=='SUPER_ADMIN'){const me=await db.user.findUnique({where:{id:u.id},select:{consulateId:true}});if(!me?.consulateId||consulateId!==me.consulateId)return NextResponse.json({error:'فقط تعرفه‌ی شعبه‌ی خودتان را می‌توانید تغییر دهید.'},{status:403})}
 if(consulateId&&!await db.consulate.findUnique({where:{id:consulateId}}))return badInput('شعبه یافت نشد.');
 const starts=d.startsAt?new Date(d.startsAt):new Date();
 let t:{id:string};
 try{t=await db.$transaction(async tx=>{const prev=await tx.tariff.findFirst({where:{serviceId:d.serviceId,consulateId,endsAt:null},orderBy:{startsAt:'desc'}});
  const chk=checkTariffStart(prev?.startsAt??null,starts);if(!chk.ok)throw new TariffInputError(chk.message);
  if(prev)await tx.tariff.update({where:{id:prev.id},data:{endsAt:starts}});
  const nt=await tx.tariff.create({data:{serviceId:d.serviceId,consulateId,priceUsdCents:d.priceUsdCents,startsAt:starts,reason:d.reason,previousId:prev?.id,createdBy:u.username}});
  await writeAuditTx(tx,u.id,'TARIFF_CHANGED',svc.code,JSON.stringify({consulateId,usdCents:d.priceUsdCents,reason:d.reason}));
  return nt})}catch(e){
  if(e instanceof TariffInputError)return badInput(e.message);
  if(isUniqueViolation(e))return NextResponse.json({error:'هم‌زمان تعرفهٔ دیگری برای این خدمت ثبت شد؛ دوباره تلاش کنید.',code:'TARIFF_CONFLICT'},{status:409});
  throw e}
 return NextResponse.json({ok:true,id:t.id},{status:201})}
export async function PATCH(req:NextRequest){const u=await requirePerm('tariff.manage');if(!u)return forbidden(); // پایان دادن به یک تعرفه
 const p=z.object({id:z.string(),reason:z.string().trim().min(5).max(300)}).safeParse(await req.json().catch(()=>null));if(!p.success)return badInput();
 const t=await db.tariff.findUnique({where:{id:p.data.id}});if(!t||t.endsAt)return badInput();
 if(u.role!=='SUPER_ADMIN'){const me=await db.user.findUnique({where:{id:u.id},select:{consulateId:true}});if(!me?.consulateId||t.consulateId!==me.consulateId)return forbidden()}
 await db.$transaction(async tx=>{await tx.tariff.update({where:{id:t.id},data:{endsAt:new Date()}});await writeAuditTx(tx,u.id,'TARIFF_ENDED',t.id,p.data.reason)});return NextResponse.json({ok:true})}
