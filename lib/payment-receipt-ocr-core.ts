/** توابع خالص برای نرمال‌سازی خروجی OCR رسید؛ OCR فقط راهنمای کارمند مالی است. */
export function receiptDigits(value:string):string {
 return value.replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-0x06f0)).replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-0x0660));
}
export function normalizeReceiptText(value:string):string {
 return receiptDigits(value).normalize('NFKC').replace(/[يى]/g,'ی').replace(/ك/g,'ک').toLocaleLowerCase('fa-IR').replace(/[^\p{L}\p{N}]/gu,'');
}
export function normalizeReceiptTrace(value:string):string {
 return receiptDigits(value).toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,40);
}
const TOMAN_RE=/تومان|تومن|IRT|TOMAN/i;
/**
 * مقدار OCR را به ریال تبدیل می‌کند؛ اگر واحد تومان صریح باشد ×۱۰، در غیر این صورت ریال فرض می‌شود.
 * امنیت/صحت: فقط «یک» عدد قطعی پذیرفته می‌شود. متنِ چندعددی (مثل «مانده ۵۰۰۰ مبلغ ۱۲۰۰») یا اعشار غیرصفر یا منفی
 * هرگز به هم چسبانده نمی‌شود (قبلاً ارقام الحاق می‌شدند و مبلغ جعلی/اشتباه می‌ساخت)؛ نتیجه null = بررسی دستی.
 */
export function parseReceiptAmountRial(value:string|number|undefined|null,currency?:string):number|null {
 const isToman=TOMAN_RE.test(currency||'');
 if(typeof value==='number'){if(!Number.isSafeInteger(value)||value<0)return null;const n=isToman?value*10:value;return Number.isSafeInteger(n)?n:null;}
 if(typeof value!=='string'||!value.trim()||value.length>180)return null;
 let t=receiptDigits(value).replace(/٫/g,'.');
 if(/(^|[^\d])[-−–]\s*\d/.test(t))return null;
 t=t.replace(/(?<=\d)[٬،,](?=\d{3}(?!\d))/g,'').replace(/(?<=\d)[\s\u00a0\u202f](?=\d{3}(?!\d))/g,'');
 const tokens=t.match(/\d+(?:\.\d+)?/g);
 if(!tokens||tokens.length!==1)return null;
 const n0=Number(tokens[0]);
 if(!Number.isFinite(n0)||n0<0)return null;
 const n=(isToman||TOMAN_RE.test(t))?n0*10:n0;
 return Number.isSafeInteger(n)?n:null;
}
const validYmd=(y:number,mo:number,d:number)=>y>=1900&&y<=2100&&mo>=1&&mo<=12&&d>=1&&d<=new Date(Date.UTC(y,mo,0)).getUTCDate();

// ---- تبدیل جلالی → میلادی (الگوریتم jalaali-js؛ بدون وابستگی) ----
const jdiv=(a:number,b:number)=>Math.trunc(a/b),jmod=(a:number,b:number)=>a-Math.trunc(a/b)*b;
const J_BREAKS=[-61,9,38,199,426,686,756,818,1111,1181,1210,1635,2060,2097,2192,2262,2324,2394,2456,3178];
function jalCal(jy:number){
 const bl=J_BREAKS.length,gy=jy+621;let leapJ=-14,jp=J_BREAKS[0],jump=0;
 for(let i=1;i<bl;i++){const jm=J_BREAKS[i];jump=jm-jp;if(jy<jm)break;leapJ+=jdiv(jump,33)*8+jdiv(jmod(jump,33),4);jp=jm}
 let n=jy-jp;leapJ+=jdiv(n,33)*8+jdiv(jmod(n,33)+3,4);
 if(jmod(jump,33)===4&&jump-n===4)leapJ+=1;
 const leapG=jdiv(gy,4)-jdiv((jdiv(gy,100)+1)*3,4)-150,march=20+leapJ-leapG;
 if(jump-n<6)n=n-jump+jdiv(jump+4,33)*33;
 let leap=jmod(jmod(n+1,33)-1,4);if(leap===-1)leap=4;
 return{leap,gy,march};
}
const g2d=(gy:number,gm:number,gd:number)=>{let d=jdiv((gy+jdiv(gm-8,6)+100100)*1461,4)+jdiv(153*jmod(gm+9,12)+2,5)+gd-34840408;return d-jdiv(jdiv(gy+100100+jdiv(gm-8,6),100)*3,4)+752};
function d2g(jdn:number){let j=4*jdn+139361631;j+=jdiv(jdiv(4*jdn+183187720,146097)*3,4)*4-3908;const i=jdiv(jmod(j,1461),4)*5+308;const gd=jdiv(jmod(i,153),5)+1,gm=jmod(jdiv(i,153),12)+1,gy=jdiv(j,1461)-100100+jdiv(8-gm,6);return{gy,gm,gd}}
/** تاریخ جلالی معتبر (۱۳۰۰–۱۵۰۰) را به میلادی تبدیل می‌کند؛ نامعتبر → null. */
export function jalaliToGregorian(jy:number,jm:number,jd:number):{y:number;m:number;d:number}|null{
 if(!Number.isInteger(jy)||jy<1300||jy>1500||jm<1||jm>12||jd<1)return null;
 const maxDay=jm<=6?31:jm<=11?30:(jalCal(jy).leap===0?30:29);if(jd>maxDay)return null;
 const r=jalCal(jy),g=d2g(g2d(r.gy,3,r.march)+(jm-1)*31-jdiv(jm,7)*(jm-7)+jd-1);
 return{y:g.gy,m:g.gm,d:g.gd};
}
const pad2=(n:number)=>String(n).padStart(2,'0');
/**
 * تاریخ رسید را به YYYY-MM-DD میلادی نرمال می‌کند. سال ۱۳۰۰–۱۵۰۰ جلالی تلقی و تبدیل می‌شود
 * (قبلاً میلادی فرض می‌شد و مغایرت کاذب می‌ساخت)؛ سال‌های دیگر خارج از ۱۹۰۰–۲۱۰۰ → null.
 * ساعت انتهایی نادیده گرفته می‌شود. هر ابهام/نامعتبر → null (بررسی دستی).
 */
export function normalizeReceiptDate(value:string|undefined|null):string|null {
 if(!value||value.length>60)return null;
 const x=receiptDigits(value).trim().replace(/[\u200c\u200f\u200e]/g,'');
 const time='(?:[ T]\\d{1,2}:\\d{2}(?::\\d{2})?(?:\\.\\d+)?(?:Z|[+-]\\d{2}:?\\d{2})?)?';
 let y:number,mo:number,d:number;
 let m=new RegExp('^(\\d{4})[-/.](\\d{1,2})[-/.](\\d{1,2})'+time+'$').exec(x);
 if(m){y=Number(m[1]);mo=Number(m[2]);d=Number(m[3])}
 else{m=new RegExp('^(\\d{1,2})[-/.](\\d{1,2})[-/.](\\d{4})'+time+'$').exec(x);if(!m)return null;d=Number(m[1]);mo=Number(m[2]);y=Number(m[3])}
 if(y>=1300&&y<=1500){const g=jalaliToGregorian(y,mo,d);return g?`${g.y}-${pad2(g.m)}-${pad2(g.d)}`:null}
 if(!validYmd(y,mo,d))return null;
 return `${y}-${pad2(mo)}-${pad2(d)}`;
}
/** نام‌های رایج بانک‌های ایران (فارسی/لاتین) → شناسهٔ یکتا. پیشوند/پسوند «بانک/Bank» پیش از جست‌وجو حذف می‌شود. */
const BANKS:Record<string,string[]>={
 mellat:['ملت','mellat','melat'],melli:['ملی','melli','meli','melliiran','nationalbankofiran'],saderat:['صادرات','saderat','saderatiran'],tejarat:['تجارت','tejarat'],
 sepah:['سپه','sepah'],keshavarzi:['کشاورزی','keshavarzi'],maskan:['مسکن','maskan'],refah:['رفاه','refah','refahkargaran','رفاهکارگران'],
 parsian:['پارسیان','parsian'],pasargad:['پاسارگاد','pasargad'],saman:['سامان','saman'],eghtesadnovin:['اقتصادنوین','eghtesadnovin'],
 karafarin:['کارآفرین','karafarin'],sina:['سینا','sina'],shahr:['شهر','shahr'],dey:['دی','dey'],ayandeh:['آینده','ayandeh'],ansar:['انصار','ansar'],
 gardeshgari:['گردشگری','gardeshgari','tourism'],hekmat:['حکمتایرانیان','hekmatiranian','hekmat'],iranzamin:['ایرانزمین','iranzamin'],
 sarmayeh:['سرمایه','sarmayeh'],tosesaderat:['توسعهصادرات','tosesaderat','edbi'],toseetaavon:['توسعهتعاون','toseetaavon','tosetaavon'],
 postbank:['پست','postbank','postbankiran','پستبانکایران'],mehriran:['مهرایران','mehriran','قرضالحسنهمهرایران'],resalat:['رسالت','resalat','قرضالحسنهرسالت'],
 sanatmadan:['صنعتومعدن','sanatomadan','industryandmine','industryandminebank'],
};
const stripBank=(v:string)=>v.replace(/^بانک/,'').replace(/^bank(?=.)/,'').replace(/(?<=.)bank$/,'');
const ALIAS=new Map<string,string>();
for(const[id,names]of Object.entries(BANKS))for(const n of names){ALIAS.set(stripBank(normalizeReceiptText(n)),id);ALIAS.set(normalizeReceiptText(n),id)}
const isPersian=(v:string)=>/[\u0600-\u06FF]/.test(v);
/**
 * مقایسهٔ نام بانک. خالی بودن هر طرف → null. نام‌های شناخته‌شده (فارسی یا لاتین، مثل «Bank Mellat» و «ملت»)
 * به شناسهٔ یکتا تبدیل و مقایسه می‌شوند. اگر دو طرف به دو الفبای مختلف باشند و نام ناشناخته باشد،
 * نتیجه «نامشخص» (null) است نه مغایرت قطعی.
 */
export function matchReceiptBank(ocrBank:string|undefined|null,submittedBank:string|undefined|null):boolean|null {
 if(!ocrBank?.trim()||!submittedBank?.trim())return null;
 const a=stripBank(normalizeReceiptText(ocrBank)),b=stripBank(normalizeReceiptText(submittedBank));
 if(!a||!b)return null;
 const ia=ALIAS.get(a),ib=ALIAS.get(b);
 if(ia&&ib)return ia===ib;
 if(a===b)return true;
 if(isPersian(ocrBank)!==isPersian(submittedBank))return null;
 return false;
}
export function compareReceiptOcr(input:{ocrDate?:string;submittedDate:string;ocrAmount?:string|number;ocrAmountCurrency?:string;expectedAmountRial:number;ocrTrace?:string;submittedTrace:string;ocrBank?:string;submittedBank:string}) {
 const date=normalizeReceiptDate(input.ocrDate);
 const amount=parseReceiptAmountRial(input.ocrAmount,input.ocrAmountCurrency);
 const trace=input.ocrTrace?normalizeReceiptTrace(input.ocrTrace):'';
 return {
  receiptDateMatch:date?date===input.submittedDate.slice(0,10):null,
  receiptAmountMatch:amount===null?null:amount===input.expectedAmountRial,
  receiptTraceMatch:trace?trace===normalizeReceiptTrace(input.submittedTrace):null,
  receiptBankMatch:matchReceiptBank(input.ocrBank,input.submittedBank),
  extractedAmountRial:amount,
  extractedDate:date,
  extractedTrace:trace||null,
 };
}
