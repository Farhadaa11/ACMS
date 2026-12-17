/**
 * خواندن و اعتبارسنجی MRZ پاسپورت (ICAO 9303، قالب TD3: دو خط ۴۴ نویسه‌ای).
 * خروجی OCR معمولاً خطا دارد؛ در بخش‌های عددی نویسه‌های مشابه (O→0 و ...) اصلاح می‌شود و
 * سپس ارقام کنترلی (وزن ۷-۳-۱) سنجیده می‌شوند. اگر رقم کنترلی نخواند، مدرک «معتبر» حساب نمی‌شود.
 */
const W=[7,3,1];
const val=(c:string)=>c==='<'?0:c>='0'&&c<='9'?c.charCodeAt(0)-48:c>='A'&&c<='Z'?c.charCodeAt(0)-55:-1;
export function checkDigit(s:string):number{let t=0;for(let i=0;i<s.length;i++){const v=val(s[i]);if(v<0)return -1;t+=v*W[i%3]}return t%10}
const DIGIT_FIX:Record<string,string>={O:'0',Q:'0',D:'0',I:'1',L:'1',Z:'2',S:'5',B:'8',G:'6'};
const fixNum=(s:string)=>s.replace(/[A-Z]/g,c=>DIGIT_FIX[c]??c);
const fixAlpha=(s:string)=>s.replace(/0/g,'O').replace(/1/g,'I').replace(/5/g,'S').replace(/8/g,'B');
export type MrzResult={ok:boolean;errors:string[];docNumber?:string;issuingCountry?:string;nationality?:string;birthDate?:string;expiryDate?:string;sex?:string;surname?:string;givenNames?:string};
/** سال دو رقمی تولد: اگر از سال جاری بزرگ‌تر شد، قرن قبل؛ انقضا: همیشه ۲۰۰۰+. */
function ymd(s:string,kind:'birth'|'expiry',now:Date):string|null{
 if(!/^\d{6}$/.test(s))return null;const yy=+s.slice(0,2),mm=+s.slice(2,4),dd=+s.slice(4,6);
 if(mm<1||mm>12||dd<1||dd>31)return null;
 let y=2000+yy;if(kind==='birth'&&y>now.getUTCFullYear())y-=100;
 const d=new Date(Date.UTC(y,mm-1,dd));if(d.getUTCMonth()!==mm-1)return null;
 return `${y}-${String(mm).padStart(2,'0')}-${String(dd).padStart(2,'0')}`}
export function parseTd3(raw:string|string[],now=new Date()):MrzResult{
 const lines=(Array.isArray(raw)?raw:String(raw||'').split(/\r?\n/)).map(l=>l.toUpperCase().replace(/\s+/g,'').replace(/[«‹]/g,'<')).filter(Boolean);
 const errors:string[]=[];
 if(lines.length<2)return{ok:false,errors:['MRZ_LINES']};
 const [l1,l2]=lines.slice(-2);
 if(l1.length!==44||l2.length!==44)return{ok:false,errors:['MRZ_LENGTH']};
 if(l1[0]!=='P')errors.push('MRZ_NOT_PASSPORT');
 const num=l2.slice(0,9),numCd=fixNum(l2[9]),nat=fixAlpha(l2.slice(10,13)),dob=fixNum(l2.slice(13,19)),dobCd=fixNum(l2[19]),sex=l2[20],exp=fixNum(l2.slice(21,27)),expCd=fixNum(l2[27]),pers=l2.slice(28,42),persCd=fixNum(l2[42]),finCd=fixNum(l2[43]);
 const chk=(field:string,cd:string,code:string)=>{if(checkDigit(field)!==+cd||!/^\d$/.test(cd))errors.push(code)};
 chk(num,numCd,'MRZ_NUMBER_CHECK');chk(dob,dobCd,'MRZ_BIRTH_CHECK');chk(exp,expCd,'MRZ_EXPIRY_CHECK');
 // رقم کنترلی شمارهٔ شخصی ممکن است «<» باشد (خالی)
 if(!(pers.replace(/</g,'')===''&&(persCd==='<'||persCd==='0')))chk(pers,persCd,'MRZ_PERSONAL_CHECK');
 chk(l2.slice(0,10)+dob+dobCd+exp+expCd+pers+persCd,finCd,'MRZ_COMPOSITE_CHECK');
 const birthDate=ymd(dob,'birth',now),expiryDate=ymd(exp,'expiry',now);
 if(!birthDate)errors.push('MRZ_BIRTH_FORMAT');if(!expiryDate)errors.push('MRZ_EXPIRY_FORMAT');
 if(!['M','F','<','X'].includes(sex))errors.push('MRZ_SEX');
 const [sn,gn='']=l1.slice(5).split('<<');
 return{ok:errors.length===0,errors,docNumber:num.replace(/</g,''),issuingCountry:l1.slice(2,5).replace(/</g,''),nationality:nat.replace(/</g,''),birthDate:birthDate??undefined,expiryDate:expiryDate??undefined,sex,surname:sn.replace(/</g,' ').trim(),givenNames:gn.replace(/</g,' ').trim()}}
/** منقضی‌بودن یا نزدیک‌بودن انقضا (پیش‌فرض: کمتر از ۶ ماه برای ویزا معمولاً پذیرفته نمی‌شود). */
export function expiryStatus(expiry:string|undefined,now=new Date(),warnDays=180):'MISSING'|'EXPIRED'|'EXPIRING'|'VALID'{
 if(!expiry||!/^\d{4}-\d{2}-\d{2}$/.test(expiry))return'MISSING';
 const t=Date.parse(expiry+'T00:00:00Z');if(!Number.isFinite(t))return'MISSING';
 if(t<now.getTime())return'EXPIRED';return t-now.getTime()<warnDays*86_400_000?'EXPIRING':'VALID'}
export const MRZ_MESSAGES_FA:Record<string,string>={MRZ_LINES:'خطوط MRZ پاسپورت پیدا نشد؛ صفحهٔ مشخصات را کامل و با نور کافی اسکن کنید.',MRZ_LENGTH:'خطوط MRZ ناقص خوانده شد؛ پایین صفحه را کامل در کادر بگیرید.',MRZ_NOT_PASSPORT:'این مدرک پاسپورت نیست.',MRZ_NUMBER_CHECK:'رقم کنترلی شمارهٔ پاسپورت نمی‌خواند.',MRZ_BIRTH_CHECK:'رقم کنترلی تاریخ تولد نمی‌خواند.',MRZ_EXPIRY_CHECK:'رقم کنترلی تاریخ انقضا نمی‌خواند.',MRZ_PERSONAL_CHECK:'رقم کنترلی شمارهٔ شخصی نمی‌خواند.',MRZ_COMPOSITE_CHECK:'رقم کنترلی نهایی MRZ نمی‌خواند؛ دوباره اسکن کنید.',MRZ_BIRTH_FORMAT:'تاریخ تولد در MRZ معتبر نیست.',MRZ_EXPIRY_FORMAT:'تاریخ انقضا در MRZ معتبر نیست.',MRZ_SEX:'جنسیت در MRZ معتبر نیست.'};
