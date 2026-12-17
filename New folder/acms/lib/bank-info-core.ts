// اطلاعات حساب بانکی برای پرداخت دستی (حالت MANUAL). فقط از متغیرهای محیطی خوانده می‌شود؛ هیچ شماره‌ای در کد ثابت نیست.
// در production فقط قالب معتبر نمایش داده می‌شود (کارت ۱۶ رقمی با Luhn، شبای IR + ۲۴ رقم)؛ در غیر این صورت چیزی نمایش داده نمی‌شود،
// تا شمارهٔ اشتباه/آزمایشی هرگز به شهروند نشان داده نشود. خارج از production هر مقدار تمیزشده پذیرفته می‌شود (شمارهٔ نمونه).
export type BankInfo={card:string;iban:string;holder:string};
type Env={BANK_CARD_NUMBER?:string;BANK_IBAN?:string;BANK_ACCOUNT_HOLDER?:string;NODE_ENV?:string};
export const cleanCard=(v?:string)=>(v||'').replace(/[\s\-]/g,'');
export const cleanIban=(v?:string)=>(v||'').replace(/\s/g,'').toUpperCase();
export function luhnOk(d:string):boolean{
 if(!/^\d+$/.test(d))return false;let sum=0,alt=false;
 for(let i=d.length-1;i>=0;i--){let n=+d[i];if(alt){n*=2;if(n>9)n-=9}sum+=n;alt=!alt}
 return sum%10===0}
export function bankInfo(env:Env):BankInfo|null{
 const card=cleanCard(env.BANK_CARD_NUMBER),iban=cleanIban(env.BANK_IBAN),holder=(env.BANK_ACCOUNT_HOLDER||'سفارت افغانستان').trim().slice(0,80);
 if(!card&&!iban)return null;
 if(!/^\d{0,24}$/.test(card)||!/^[A-Z0-9]{0,40}$/.test(iban))return null;
 if(env.NODE_ENV==='production'){
  if(card&&!(/^\d{16}$/.test(card)&&luhnOk(card)))return null;
  if(iban&&!/^IR\d{24}$/.test(iban))return null}
 return{card,iban,holder}}
/** گروه‌بندی ۴تایی برای خوانایی (۶۰۳۷ ۶۹۳۵ …). */
export const groupBy4=(s:string)=>s.replace(/(.{4})(?=.)/g,'$1 ');
