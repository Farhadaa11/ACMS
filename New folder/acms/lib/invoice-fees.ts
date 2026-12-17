/** محاسبهٔ شفاف هزینه‌های ثابت Stage 38؛ مبالغ به تومان و تعدادها مستقل از UI هستند. */
export type InvoiceLineItem={code:string;title:string;quantity:number;unitAmount:number;amount:number;currency:'IRT';photosPerMember?:number};
const money=(n:number)=>Number.isSafeInteger(n)&&n>=0?n:0;
/** مبالغ و تعدادهای پایه؛ مالیه می‌تواند با env بازنویسی کند. مقدار نامعتبر/منفی نادیده و پیش‌فرض اعمال می‌شود. فاکتورهای صادرشده ثابت می‌مانند چون ریز اقلام هنگام صدور ذخیره می‌شود. */
export type FeeConfig={photoUseFeeToman:number;systemFeeToman:number;copiesPerRequest:number;photosPerMember:number};
export const DEFAULT_FEES:FeeConfig={photoUseFeeToman:200000,systemFeeToman:30000,copiesPerRequest:4,photosPerMember:6};
const envInt=(v:string|undefined,fallback:number,max:number)=>{if(v===undefined||v.trim()==='')return fallback;const n=Number(v);return Number.isSafeInteger(n)&&n>=0&&n<=max?n:fallback};
export function feeConfigFromEnv(env:Record<string,string|undefined>=process.env):FeeConfig{return{photoUseFeeToman:envInt(env.PHOTO_USE_FEE_TOMAN,DEFAULT_FEES.photoUseFeeToman,100_000_000),systemFeeToman:envInt(env.SYSTEM_FEE_PER_MEMBER_TOMAN,DEFAULT_FEES.systemFeeToman,100_000_000),copiesPerRequest:envInt(env.COPIES_PER_REQUEST,DEFAULT_FEES.copiesPerRequest,100),photosPerMember:envInt(env.PHOTOS_PER_MEMBER,DEFAULT_FEES.photosPerMember,50)}}
export function buildInvoiceExtras(input:{memberCount:number;photoMemberCount:number;postalFeeToman:number;copyFeePerPageToman:number},fees:FeeConfig=DEFAULT_FEES){
 const members=Math.max(1,Math.min(100,money(input.memberCount)));const photoMembers=Math.max(0,Math.min(members,money(input.photoMemberCount)));
 const postal=money(input.postalFeeToman),copy=money(input.copyFeePerPageToman);const photoFee=fees.photoUseFeeToman,systemFee=fees.systemFeeToman,copies=fees.copiesPerRequest,photosPerMember=fees.photosPerMember;
 const items:InvoiceLineItem[]=[
 {code:'PHOTO_PRINTS',title:`عکس سه‌درچهار مورد نیاز (${photosPerMember} قطعه برای هر عضو)`,quantity:members*photosPerMember,unitAmount:0,amount:0,currency:'IRT',photosPerMember},
 {code:'PHOTO_USE',title:'هزینهٔ استفاده از عکس در اسناد',quantity:photoMembers,unitAmount:photoFee,amount:photoMembers*photoFee,currency:'IRT',photosPerMember},
 {code:'SYSTEM',title:'سهم سامانه',quantity:members,unitAmount:systemFee,amount:members*systemFee,currency:'IRT'},
 {code:'COPIES',title:`کپی مدارک (${copies} نسخه برای هر درخواست)`,quantity:copies,unitAmount:copy,amount:copies*copy,currency:'IRT'},
 {code:'POSTAL',title:'خدمات کد پستی',quantity:1,unitAmount:postal,amount:postal,currency:'IRT'}];
 return {items,totalToman:items.reduce((sum,item)=>sum+item.amount,0),memberCount:members,photoMemberCount:photoMembers};
}
