// هستهٔ خالص انتقال وجه: محاسبه، ماشین وضعیت و دروازهٔ تطبیق. بدون دیتابیس و شبکه؛ قابل آزمون.
export const CUR={IRT:{dec:0,label:'تومان'},AFN:{dec:2,label:'افغانی'},USD:{dec:2,label:'دلار'}} as const;
export type Cur=keyof typeof CUR;
export const isCur=(c:string):c is Cur=>c in CUR;
export class TransferError extends Error{}

/** «۱۲۵۰۰۰» یا «12.5» → واحد کوچک (BigInt) بدون خطای ممیز شناور. */
export function toMinor(v:string,cur:Cur):bigint{
 const t=v.trim().replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-0x06F0));const dec=CUR[cur].dec;
 if(!new RegExp('^\\d{1,12}'+(dec?'(\\.\\d{1,'+dec+'})?':'')+'$').test(t))throw new TransferError('مبلغ نامعتبر است.');
 const [a,b='']=t.split('.');return BigInt(a+(b+'0'.repeat(dec)).slice(0,dec))}
export function fromMinor(m:bigint,cur:Cur):string{const dec=CUR[cur].dec;const s=m.toString().padStart(dec+1,'0');return dec?s.slice(0,-dec)+'.'+s.slice(-dec):s}

export type FeePolicy={bps:number;fixedMinor:bigint;minMinor:bigint};
export const feeOf=(sendMinor:bigint,p:FeePolicy)=>{const f=(sendMinor*BigInt(p.bps)+5000n)/10000n+p.fixedMinor;return f<p.minMinor?p.minMinor:f};

/** دریافتی = (ارسالی − کارمزد) × نرخ؛ گرد «نیم‌به‌بالا». کارمزد از مبلغ ارسالی کسر می‌شود و کل بدهی مشتری برابر ارسالی است. */
export function quote(a:{sendCur:Cur;receiveCur:Cur;sendMinor:bigint;rateE8:bigint;fee:FeePolicy}){
 if(a.sendCur===a.receiveCur)throw new TransferError('ارز مبدأ و مقصد یکسان است.');
 if(a.sendMinor<=0n||a.rateE8<=0n)throw new TransferError('مبلغ یا نرخ نامعتبر است.');
 const feeMinor=feeOf(a.sendMinor,a.fee);if(feeMinor>=a.sendMinor)throw new TransferError('مبلغ از کارمزد کمتر است.');
 const net=a.sendMinor-feeMinor;const sd=CUR[a.sendCur].dec,rd=CUR[a.receiveCur].dec;
 const num=net*a.rateE8*10n**BigInt(rd),den=10n**BigInt(8+sd);
 return{feeMinor,receiveMinor:(num+den/2n)/den}}

export const STATUS=['PENDING_SCREENING','ON_HOLD','SCREENED_CLEAR','APPROVED','SUBMITTED','COMPLETED','REJECTED','CANCELLED','FAILED'] as const;
export type Status=typeof STATUS[number];
const NEXT:Record<Status,Status[]>={PENDING_SCREENING:['SCREENED_CLEAR','ON_HOLD','REJECTED','CANCELLED'],ON_HOLD:['SCREENED_CLEAR','REJECTED','CANCELLED'],
 SCREENED_CLEAR:['APPROVED','ON_HOLD','REJECTED','CANCELLED'],APPROVED:['SUBMITTED','CANCELLED'],SUBMITTED:['COMPLETED','FAILED'],COMPLETED:[],REJECTED:[],CANCELLED:[],FAILED:[]};
export const canMove=(from:string,to:string)=>(NEXT[from as Status]??[]).includes(to as Status);

export type ScreenIn={partner:{active:boolean;legalCleared:boolean;licenseExpiry:Date}|null;sendCur:Cur;sendMinor:bigint;
 residenceExpiry?:string;names:string[];watchlist:string[];limitMinor:Partial<Record<Cur,bigint>>;now?:Date};
const norm=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/[ي]/g,'ی').replace(/[ك]/g,'ک').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
/** نتیجهٔ خودکار فقط «مانع‌ها و هشدارها» است؛ پاک‌شدن نهایی همیشه با تأیید یک کارمند انسانی است. */
export function screen(i:ScreenIn){
 const now=i.now??new Date(),blocks:string[]=[],warns:string[]=[];
 if(!i.partner)blocks.push('شریک اجرایی تعیین نشده است.');
 else{if(!i.partner.active)blocks.push('شریک غیرفعال است.');if(!i.partner.legalCleared)blocks.push('تأیید حقوقی/تطبیق شریک ثبت نشده است.');if(i.partner.licenseExpiry.getTime()<now.getTime())blocks.push('مجوز شریک منقضی شده است.')}
 if(i.residenceExpiry&&new Date(i.residenceExpiry+'T23:59:59Z').getTime()<now.getTime())blocks.push('مدرک اقامت منقضی است.');
 const cap=i.limitMinor[i.sendCur];if(cap!==undefined&&i.sendMinor>cap)warns.push('مبلغ از سقف خودکار بیشتر است؛ نیازمند تأیید مدیر.');
 const wl=i.watchlist.map(norm).filter(Boolean);
 for(const n of i.names.map(norm).filter(Boolean))for(const w of wl)if(n===w||n.includes(w)||w.includes(n))blocks.push('تطابق احتمالی با فهرست پایش: «'+w+'».');
 return{blocks,warns,autoClear:blocks.length===0}}
