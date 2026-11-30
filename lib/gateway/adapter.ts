// قرارداد درگاه پرداخت. هر درگاه واقعی باید فقط این رابط را پیاده کند؛ منطق تصمیم در lib/payment-core.ts است.
// تا زمانی که Adapter واقعی و مشخصات رسمی درگاه تنظیم نشده، getGateway() مقدار null می‌دهد و پرداخت آنلاین باز نمی‌شود (هرگز موفقیت ساختگی نمی‌دهد).
export type GatewayStart={ref:string;amount:number;currency:'IRR';callbackUrl:string};
/** amount در Callback و inquiry نیز باید پیش از بازگشت Adapter به ریال (IRR) نرمال شده باشد. */
export type GatewayCallback={ref:string;amount:number;status:string;txId:string;authentic:boolean};
export interface GatewayAdapter{
 readonly name:string;
 /** ایجاد تراکنش نزد درگاه؛ مبلغ همیشه از فاکتور سرور و به ریال می‌آید. */
 start(i:GatewayStart):Promise<{redirectUrl:string;gatewayRef:string}>;
 /** تجزیه و اعتبارسنجی اصالت Callback (امضا/کلید) از داده‌ی خام درخواست. */
 parseCallback(data:Record<string,string>):GatewayCallback|null;
 /** استعلام سمت سرور از درگاه؛ تنها مبنای ثبت پرداخت موفق. */
 /** مبلغ استعلام‌شده باید ریال باشد تا با Payment.amount مقایسه شود. */
 inquire(i:{gatewayRef:string;ref:string}):Promise<{ok:boolean;amount:number;txId:string}>;
}
type Factory=(env:NodeJS.ProcessEnv)=>GatewayAdapter|null;
const registry=new Map<string,Factory>();
/** ثبت Adapter یک درگاه (نام = مقدار PAYMENT_GATEWAY). */
export const registerGateway=(name:string,f:Factory)=>{registry.set(name.toLowerCase(),f)};
export function getGateway(env:NodeJS.ProcessEnv=process.env):GatewayAdapter|null{
 const n=(env.PAYMENT_GATEWAY||'').trim().toLowerCase();if(!n)return null;
 return registry.get(n)?.(env)??null}
