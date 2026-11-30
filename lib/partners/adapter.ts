// آداپتور شریک: تنها نقطهٔ اتصال به بانک/صرافی. اتصال واقعی فقط پس از قرارداد و مستندات رسمی همان شریک نوشته می‌شود.
export type SubmitIn={ref:string;idemKey:string;sendCur:string;sendMinor:bigint;receiveCur:string;receiveMinor:bigint;sender:any;receiver:any};
export type SubmitOut={externalRef:string;state:'ACCEPTED'|'REJECTED';message?:string};
export interface PartnerAdapter{name:string;submit(i:SubmitIn):Promise<SubmitOut>;status(externalRef:string):Promise<'PENDING'|'COMPLETED'|'FAILED'>}

const mock:PartnerAdapter={name:'mock',
 async submit(i){return{externalRef:'MOCK-'+i.ref,state:'ACCEPTED',message:'آزمایشی؛ هیچ وجهی جابه‌جا نشد.'}},
 async status(){return'COMPLETED'}};

// نمونهٔ قالب برای شریک واقعی (آدرس و کلید فقط از env؛ idemKey برای جلوگیری از ارسال دوباره الزامی است):
//   async submit(i){const r=await fetch(process.env.PARTNER_X_URL+'/transfers',{method:'POST',headers:{'content-type':'application/json','authorization':'Bearer '+process.env.PARTNER_X_KEY,'idempotency-key':i.idemKey},body:JSON.stringify({...})});...}
import {makeHttpAdapter} from './http-adapter';
const REG:Record<string,PartnerAdapter>={mock};
export function adapterFor(name:string):PartnerAdapter{
 const a=name==='http'?makeHttpAdapter(process.env):REG[name];if(!a)throw new Error(name==='http'?'آداپتور HTTP پیکربندی کامل نشده است (PARTNER_HTTP_URL/TOKEN/RESPONSE_SECRET).':'آداپتور «'+name+'» ثبت نشده است.');
 if(a.name==='mock'&&process.env.NODE_ENV==='production'&&process.env.TRANSFER_ALLOW_MOCK!=='true')throw new Error('آداپتور آزمایشی در محیط واقعی مجاز نیست.');
 if(a.name!=='mock'&&process.env.TRANSFER_LIVE!=='true')throw new Error('اجرای واقعی خاموش است (TRANSFER_LIVE).');
 return a}
