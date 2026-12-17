import {db} from './db';

/**
 * پرداخت ناموفق فقط وقتی منابع پرونده را آزاد می‌کند که همین فراخوانی بتواند
 * وضعیت Payment را از PENDING به FAILED تغییر دهد. این شرط مانع آن می‌شود که
 * Callback ناموفقِ هم‌زمان، رزرو یک پرداختی را که قبلاً VERIFIED شده آزاد کند.
 * خروجی true یعنی انتقال وضعیت و آزادسازی در یک تراکنش انجام شد.
 */
export async function releaseFailed(
 paymentId:string,
 requestId:string,
 invoiceId:string|null,
 code:string,
 onTransitioned?:(tx:any)=>Promise<void>,
):Promise<boolean>{
 return db.$transaction(async tx=>{
  const transitioned=await tx.payment.updateMany({
   where:{id:paymentId,requestId,status:'PENDING'},
   data:{status:'FAILED',failureCode:code},
  });
  if(transitioned.count!==1)return false;

  await tx.consularRequest.updateMany({
   where:{id:requestId,paymentStatus:'PENDING_APPROVAL'},
   data:{paymentStatus:'UNPAID'},
  });
  if(invoiceId){
   await tx.invoice.updateMany({
    where:{id:invoiceId,requestId,status:'PENDING_APPROVAL'},
    data:{status:'ISSUED'},
   });
  }
  // ممیزی در همان تراکنش: یا انتقال وضعیت و ممیزی هر دو ثبت می‌شوند یا هیچ‌کدام.
  if(onTransitioned)await onTransitioned(tx);
  return true;
 });
}
