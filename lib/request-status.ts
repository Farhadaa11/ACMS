// ماشین وضعیت پروندهٔ کنسولی و قواعد تأیید دو نفره؛ خالص و قابل آزمون.
export const REQUEST_STATUSES=['SUBMITTED','DOCUMENTS_RECEIVED','UNDER_REVIEW','NEEDS_CORRECTION','DOCUMENTS_COMPLETED','EXPERT_APPROVED','MANAGER_APPROVED','IN_PROGRESS','COMPLETED','ARCHIVED','ISSUED','READY_FOR_PICKUP','REJECTED'] as const;
export type ReqStatus=typeof REQUEST_STATUSES[number];

const NEXT:Record<ReqStatus,readonly ReqStatus[]>={
 SUBMITTED:['DOCUMENTS_RECEIVED','UNDER_REVIEW','NEEDS_CORRECTION'],
 DOCUMENTS_RECEIVED:['UNDER_REVIEW','NEEDS_CORRECTION','DOCUMENTS_COMPLETED'],
 UNDER_REVIEW:['NEEDS_CORRECTION','DOCUMENTS_COMPLETED','EXPERT_APPROVED','REJECTED'],
 NEEDS_CORRECTION:['DOCUMENTS_RECEIVED','UNDER_REVIEW','REJECTED'],
 DOCUMENTS_COMPLETED:['UNDER_REVIEW','NEEDS_CORRECTION','EXPERT_APPROVED','REJECTED'],
 EXPERT_APPROVED:['UNDER_REVIEW','NEEDS_CORRECTION','MANAGER_APPROVED','REJECTED'],
 MANAGER_APPROVED:['NEEDS_CORRECTION','IN_PROGRESS','REJECTED'],
 IN_PROGRESS:['NEEDS_CORRECTION','ARCHIVED','READY_FOR_PICKUP','COMPLETED'],
 ARCHIVED:['ISSUED'], // بایگانی موفق شرط صدور است
 ISSUED:['READY_FOR_PICKUP','COMPLETED'],
 READY_FOR_PICKUP:['IN_PROGRESS','COMPLETED'],
 COMPLETED:[],
 REJECTED:[], // پایانی؛ فقط مدیر کل با override می‌تواند خارج شود (مانند سایر وضعیت‌ها، به‌جز COMPLETED)
};

export const isStatus=(s:string):s is ReqStatus=>(REQUEST_STATUSES as readonly string[]).includes(s);

/** انتقال مجاز است؟ «COMPLETED» پایانی است؛ مدیر کل (override) می‌تواند از مسیر عادی خارج شود، اما نه از وضعیت پایانی. */
export function canMoveRequest(from:string,to:string,opts:{override?:boolean;viaRecord?:boolean}={}):boolean{
 // ARCHIVED/ISSUED فقط با ثبت رکورد بایگانی/صدور (lib/archive-issuance-core) قابل ورود است؛ حتی override هم دور نمی‌زند.
 if((to==='ARCHIVED'||to==='ISSUED')&&!opts.viaRecord)return false;
 if(!isStatus(from)||!isStatus(to)||from===to||from==='COMPLETED'||(from==='REJECTED'&&!opts.override))return false;
 return opts.override?true:NEXT[from].includes(to);
}

/** وضعیت‌هایی که با TWO_PERSON_FINAL=true باید نفر دوم تأیید کند. */
export const TWO_PERSON_STATUSES:readonly ReqStatus[]=['READY_FOR_PICKUP','COMPLETED'];
export const needsSecondApproval=(to:string)=>(TWO_PERSON_STATUSES as readonly string[]).includes(to);

export const checkSecondApprover=(requestedById:string,approverId:string):'OK'|'SAME_PERSON'=>requestedById===approverId?'SAME_PERSON':'OK';

/** پیش از وضعیت‌های تحویل/پایان، برای خدمات پولی باید پرداخت قطعی (PAID) شده باشد. */
export const finalPaymentOk=(fee:number,paymentStatus:string)=>fee<=0||paymentStatus==='PAID';
