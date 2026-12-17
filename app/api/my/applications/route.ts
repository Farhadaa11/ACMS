import {NextRequest,NextResponse} from 'next/server';
import {db} from '@/lib/db';import {getSession} from '@/lib/auth';
import {parseListQuery,nextAction,REQUEST_STATUS_FA,PAYMENT_STATUS_FA} from '@/lib/my-applications-core';
export const runtime='nodejs';export const dynamic='force-dynamic';
/** «درخواست‌های من»: فقط پرونده‌های متعلق به کاربر واردشده (userId از نشست سرور؛ شناسهٔ ورودی هرگز مجوز نیست).
 *  صفحه‌بندی/جست‌وجو/فیلتر سمت سرور؛ بدون نشت nationalId/phone/formData؛ از ایندکس [userId, createdAt] استفاده می‌کند. */
export async function GET(req:NextRequest){
 const s=await getSession();if(!s)return NextResponse.json({error:'ابتدا وارد شوید.'},{status:401});
 const q=parseListQuery(req.nextUrl.searchParams);
 const where:any={userId:s.id};
 if(q.q)where.trackingCode={contains:q.q};
 if(q.status)where.status=q.status;
 if(q.pay)where.paymentStatus=q.pay;
 if(q.service)where.service={code:q.service};
 const [total,rows]=await Promise.all([
  db.consularRequest.count({where}),
  db.consularRequest.findMany({where,orderBy:{createdAt:q.sort==='old'?'asc':'desc'},skip:(q.page-1)*q.pageSize,take:q.pageSize,
   select:{id:true,trackingCode:true,status:true,paymentStatus:true,createdAt:true,updatedAt:true,consulateId:true,processingConsulateId:true,
    service:{select:{title:true,code:true,fee:true}},
    invoices:{orderBy:{issuedAt:'desc'},take:1,select:{number:true,status:true,convertedAmount:true,convertedCurrency:true,validUntil:true}}}}),
 ]);
 const officeIds=[...new Set(rows.flatMap(r=>[r.consulateId,(r as any).processingConsulateId]).filter(Boolean))] as string[];
 const officeRows=officeIds.length?await db.consulate.findMany({where:{id:{in:officeIds}},select:{id:true,name:true}}):[];const officeName=new Map(officeRows.map(c=>[c.id,c.name]));
 const now=new Date();
 return NextResponse.json({page:q.page,pageSize:q.pageSize,total,pages:Math.max(1,Math.ceil(total/q.pageSize)),
  items:rows.map(r=>{const inv=r.invoices[0]||null;return{
   id:r.id,trackingCode:r.trackingCode,service:r.service.title,serviceCode:r.service.code,
   status:r.status,statusFa:REQUEST_STATUS_FA[r.status]||r.status,
   paymentStatus:r.paymentStatus,paymentFa:PAYMENT_STATUS_FA[r.paymentStatus]||r.paymentStatus,
   createdAt:r.createdAt,lastChangeAt:r.updatedAt,
   selectedConsulateId:r.consulateId??null,selectedConsulateName:r.consulateId?officeName.get(r.consulateId)??null:null,
   processingConsulateId:(r as any).processingConsulateId??null,processingConsulateName:(r as any).processingConsulateId?officeName.get((r as any).processingConsulateId)??null:null,
   invoice:inv&&{number:inv.number,status:inv.status,amount:inv.convertedAmount,currency:inv.convertedCurrency,validUntil:inv.validUntil},
   nextAction:nextAction({status:r.status,paymentStatus:r.paymentStatus,fee:r.service.fee,invoice:inv},now)}})});
}
