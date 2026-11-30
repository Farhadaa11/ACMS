import {NextResponse} from 'next/server';
import {db} from '@/lib/db';
import {actor,forbidden} from '@/lib/guard';
import {requestScope} from '@/lib/access';
import {reconcile,orphanPaidIssues,duplicateApprovedIssues,mergeIssues} from '@/lib/finance-core';

export const dynamic='force-dynamic';
const MAX_ROWS=2000;

/** گزارش مغایرت مالی در دامنه‌ی دسترسی کاربر (فقط خواندنی).
 *  پنجره‌ی پرداخت‌ها محدود است، اما دو بررسی که با پنجره‌ی ناقص مثبت/منفی کاذب می‌دهند مستقیم از دیتابیس و دقیق انجام می‌شوند:
 *  «فاکتور PAID بدون پرداخت تأییدشده» و «چند پرداخت APPROVED برای یک پرونده». */
export async function GET(){
 const a=await actor();
 if(!a||!a.permissions.includes('finance.view'))return forbidden();
 const sc=await requestScope({id:a.id,username:a.username,fullName:'',role:a.role});
 if(!sc)return forbidden();
 const pays=await db.payment.findMany({where:{request:sc.where},orderBy:{createdAt:'desc'},take:MAX_ROWS,
  select:{id:true,reference:true,requestId:true,status:true,amount:true,currency:true,invoiceId:true,createdAt:true}});
 // فاکتورِ هر پرداخت داخل پنجره دقیقاً با شناسه گرفته می‌شود (نه با حدس روی پرونده) ⇒ MISSING_INVOICE کاذب ندارد.
 const invIds=[...new Set(pays.map(p=>p.invoiceId).filter((x):x is string=>!!x))];
 const invs=invIds.length?await db.invoice.findMany({where:{id:{in:invIds}},select:{id:true,requestId:true,status:true,convertedAmount:true,convertedCurrency:true}}):[];
 const windowIssues=reconcile(pays,invs,new Date(),48,{orphanPaidCheck:false});
 // فاکتورهای PAID در دامنه + پرداخت‌های APPROVED آن‌ها (بدون وابستگی به پنجره‌ی پرداخت‌ها).
 const paid=await db.invoice.findMany({where:{status:'PAID',request:sc.where},orderBy:{issuedAt:'desc'},take:MAX_ROWS,
  select:{id:true,requestId:true,status:true,convertedAmount:true,convertedCurrency:true}});
 const approved=paid.length?await db.payment.findMany({where:{status:'APPROVED',invoiceId:{in:paid.map(i=>i.id)}},select:{invoiceId:true}}):[];
 const withApproved=new Set(approved.map(p=>p.invoiceId).filter((x):x is string=>!!x));
 // چند پرداخت APPROVED برای یک پرونده (شمارش دقیق در دیتابیس).
 const dup=await db.payment.groupBy({by:['requestId'],where:{status:'APPROVED',request:sc.where},_count:{_all:true},having:{id:{_count:{gt:1}}}});
 const issues=mergeIssues(windowIssues,orphanPaidIssues(paid,withApproved),duplicateApprovedIssues(dup.map(g=>({requestId:g.requestId,count:g._count._all}))));
 return NextResponse.json({checkedPayments:pays.length,checkedPaidInvoices:paid.length,truncated:pays.length>=MAX_ROWS,paidInvoicesTruncated:paid.length>=MAX_ROWS,issues});
}
