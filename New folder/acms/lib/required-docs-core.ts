// هستهٔ خالص «مدارک مورد نیاز شهروند بر اساس تابعیت». افغان و غیرافغان فقط مدارک مربوط به خودشان را می‌بینند و می‌توانند بارگذاری کنند.
import {isNationality,type Nationality} from './portal-core';
export const OWN_DOC_TYPES=['TAZKIRA','PASSPORT','AMAYESH','IRAN_NATIONAL_ID'] as const;
export type OwnDocType=typeof OWN_DOC_TYPES[number];
export const OWN_DOC_FA:Record<OwnDocType,string>={TAZKIRA:'تذکره (شناسنامه افغانستان)',PASSPORT:'پاسپورت',AMAYESH:'کارت آمایش',IRAN_NATIONAL_ID:'کارت ملی ایران'};
export type Requirement={id:string;label:string;anyOf:readonly OwnDocType[]};
/** هر الزام با «یکی از» انواع برآورده می‌شود. افغان: یکی از تذکره/پاسپورت/آمایش. ایرانی: پاسپورت و کارت ملی (هر دو). سایر: پاسپورت. تابعیت نامشخص: هیچ (fail-closed). */
export function requirementsFor(n:unknown):Requirement[]{
 if(!isNationality(n))return[];
 if(n==='AF')return[{id:'af-id',label:'یک مدرک هویتی: تذکره، پاسپورت یا کارت آمایش',anyOf:['TAZKIRA','PASSPORT','AMAYESH']}];
 if(n==='IR')return[{id:'ir-passport',label:'پاسپورت ایرانی',anyOf:['PASSPORT']},{id:'ir-national',label:'کارت ملی ایران',anyOf:['IRAN_NATIONAL_ID']}];
 return[{id:'other-passport',label:'پاسپورت',anyOf:['PASSPORT']}]}
export const allowedOwnDocs=(n:unknown):OwnDocType[]=>[...new Set(requirementsFor(n).flatMap(r=>r.anyOf))];
export const ownDocAllowed=(n:unknown,t:unknown)=>(allowedOwnDocs(n) as string[]).includes(t as string);
/** مدارکی که هنوز کم است. فقط «در انتظار بررسی» و «تأییدشده» حساب می‌شود؛ مدرک ردشده یا «نیازمند اصلاح» یعنی اسکن قابل‌قبول نیست و باید اسکن اصلاح‌شده بارگذاری شود
 * (پیش‌تر «نیازمند اصلاح» هم کافی حساب می‌شد و با اسکنی که کارمند نپذیرفته بود می‌شد درخواست ثبت کرد). */
export const COUNTS_AS_SUBMITTED=(status:string)=>status!=='REJECTED'&&status!=='NEEDS_CORRECTION';
export function missingRequirements(n:unknown,docs:{documentType:string;reviewStatus:string}[]):Requirement[]{
 const ok=new Set(docs.filter(d=>COUNTS_AS_SUBMITTED(d.reviewStatus)).map(d=>d.documentType));
 return requirementsFor(n).filter(r=>!r.anyOf.some(t=>ok.has(t)))}
export const OWN_DOC_LIMITS={maxDocs:12} as const;

/** شرط ثبت درخواست: همهٔ مدارک الزامی تابعیت باید (غیر ردشده) بارگذاری شده باشند. خدمت ویزا (مخاطب NON_AFGHAN) همیشه مشروط است؛
 * برای خدمات افغانی فقط وقتی REQUIRE_IDENTITY_DOCS=1 باشد (تا حساب‌های قبلی بی‌اطلاع قفل نشوند). تابعیت نامشخص: بسته (fail-closed). */
export function docsGateApplies(audience:'AFGHAN'|'NON_AFGHAN',strictAfghan:boolean){return audience==='NON_AFGHAN'||strictAfghan}
export type GateResult={ok:true}|{ok:false;missing:Requirement[];message:string};
export function docsGate(n:unknown,docs:{documentType:string;reviewStatus:string}[],applies:boolean):GateResult{
 if(!applies)return{ok:true};
 if(!isNationality(n))return{ok:false,missing:[],message:'تابعیت شما در پروفایل مشخص نیست؛ برای ادامه با پشتیبانی تماس بگیرید.'};
 const missing=missingRequirements(n,docs);
 return missing.length?{ok:false,missing,message:'پیش از ثبت درخواست باید مدارک هویتی لازم را بارگذاری کنید: '+missing.map(m=>m.label).join(' ؛ ')}:{ok:true}}

/** تصمیم بررسی مدرک هویتی توسط کارمند. رد یا درخواست اصلاح بدون توضیح (حداقل ۵ نویسه) پذیرفته نمی‌شود تا شهروند بداند چه چیزی را باید اصلاح کند. */
export const REVIEW_DECISIONS=['APPROVED','REJECTED','NEEDS_CORRECTION'] as const;
export type ReviewDecision=typeof REVIEW_DECISIONS[number];
export function validateReview(decision:unknown,note:unknown):{ok:true;decision:ReviewDecision;note:string}|{ok:false;error:string}{
 if(typeof decision!=='string'||!(REVIEW_DECISIONS as readonly string[]).includes(decision))return{ok:false,error:'تصمیم بررسی معتبر نیست.'};
 const n=typeof note==='string'?note.trim().slice(0,500):'';
 if(decision!=='APPROVED'&&n.length<5)return{ok:false,error:'برای رد یا درخواست اصلاح، توضیح حداقل ۵ حرفی الزامی است.'};
 return{ok:true,decision:decision as ReviewDecision,note:n}}
