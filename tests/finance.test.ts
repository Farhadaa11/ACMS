import test from 'node:test';import assert from 'node:assert/strict';
import {decideFinance,reconcile,orphanPaidIssues,mergeIssues,duplicateApprovedIssues,type PayRow,type InvRow} from '../lib/finance-core';
import {invoiceAmountRial} from '../lib/consular-fees-core';
const inv=(o={})=>({status:'PENDING_APPROVAL',convertedAmount:2_500_000,...o});
test('تأیید: مبلغ برابر فاکتور و فاکتور معتبر',()=>{
 assert.deepEqual(decideFinance({status:'PENDING',amount:2_500_000},inv(),'APPROVE'),{ok:true,to:'APPROVED'});
 assert.deepEqual(decideFinance({status:'VERIFIED',amount:2_500_000},inv(),'APPROVE'),{ok:true,to:'APPROVED'})});
test('تأیید رد می‌شود: مبلغ نامطابق / فاکتور باطل یا ناموجود',()=>{
 const c=(p:any,i:any)=>{const d=decideFinance(p,i,'APPROVE');return d.ok?'OK':d.code};
 assert.equal(c({status:'PENDING',amount:1},inv()),'AMOUNT_MISMATCH');
 assert.equal(c({status:'PENDING',amount:2_500_000},inv({status:'VOID'})),'INVOICE_VOID');
 assert.equal(c({status:'PENDING',amount:2_500_000},null),'NO_INVOICE')});
test('رد: دلیل الزامی (حداقل ۳ نویسه، فاصله‌ی خالی کافی نیست)',()=>{
 const c=(r?:string)=>{const d=decideFinance({status:'PENDING',amount:1},null,'REJECT',r);return d.ok?'OK':d.code};
 assert.equal(c(),'REASON_REQUIRED');assert.equal(c('  ab '),'REASON_REQUIRED');assert.equal(c('رسید ناخوانا'),'OK')});
test('پرداخت پایانی یا خارج از صف قابل تصمیم نیست',()=>{
 for(const st of ['APPROVED','REJECTED','FAILED'])for(const a of ['APPROVE','REJECT'] as const){
  const d=decideFinance({status:st,amount:2_500_000},inv(),a,'دلیل کافی');assert.equal(d.ok,false);assert.equal((d as any).code,'NOT_IN_QUEUE')}});

const now=new Date('2026-11-16T12:00:00Z'),h=(n:number)=>new Date(now.getTime()-n*3600e3);
const P=(o:Partial<PayRow>={}):PayRow=>({id:'p1',reference:'R1',requestId:'r1',status:'APPROVED',amount:100,invoiceId:'i1',createdAt:h(1),...o});
const I=(o:Partial<InvRow>={}):InvRow=>({id:'i1',requestId:'r1',status:'PAID',convertedAmount:100,...o});
const codes=(a:ReturnType<typeof reconcile>)=>a.map(x=>x.code).sort();
test('مغایرت: وضعیت سالم → بدون مورد',()=>assert.deepEqual(reconcile([P()],[I()],now),[]));
test('مغایرت: مبلغ، فاکتور ناموجود، فاکتور پرداخت‌نشده، فاکتور PAID بدون پرداخت تأییدشده',()=>{
 assert.deepEqual(codes(reconcile([P({amount:99})],[I()],now)),['AMOUNT_MISMATCH']);
 assert.deepEqual(codes(reconcile([P({invoiceId:null})],[],now)),['MISSING_INVOICE']);
 assert.deepEqual(codes(reconcile([P()],[I({status:'ISSUED'})],now)),['APPROVED_INVOICE_NOT_PAID']);
 assert.deepEqual(codes(reconcile([],[I()],now)),['INVOICE_PAID_NO_APPROVED_PAYMENT'])});
test('مغایرت: دو پرداخت تأییدشده برای یک پرونده',()=>{
 const r=reconcile([P(),P({id:'p2',reference:'R2',invoiceId:'i2'})],[I(),I({id:'i2'})],now);assert.ok(codes(r).includes('DUPLICATE_APPROVED'))});
test('مغایرت: ماندن در صف مالی بیش از مهلت؛ پرداخت ردشده با مبلغ متفاوت مغایرت نیست',()=>{
 assert.deepEqual(codes(reconcile([P({status:'VERIFIED',createdAt:h(72)})],[I({status:'PENDING_APPROVAL'})],now)),['STALE_IN_QUEUE']);
 assert.deepEqual(reconcile([P({status:'VERIFIED',createdAt:h(2)})],[I({status:'PENDING_APPROVAL'})],now),[]);
 assert.deepEqual(reconcile([P({status:'REJECTED',amount:5})],[I({status:'ISSUED'})],now),[])});
test('مرتب‌سازی: موارد HIGH قبل از MEDIUM',()=>{
 const r=reconcile([P({id:'a',status:'VERIFIED',createdAt:h(72),requestId:'r2',invoiceId:'i2'}),P({amount:1})],[I(),I({id:'i2',requestId:'r2',status:'PENDING_APPROVAL',convertedAmount:100})],now);
 assert.equal(r[0].severity,'HIGH');assert.equal(r[r.length-1].severity,'MEDIUM')});

test('تأیید روی فاکتور از قبل PAID رد می‌شود (پرداخت تکراری)',()=>{
 const d=decideFinance({status:'VERIFIED',amount:2_500_000},inv({status:'PAID'}),'APPROVE');
 assert.equal(d.ok,false);assert.equal((d as any).code,'INVOICE_ALREADY_PAID')});
test('رد پرداخت روی فاکتور PAID هنوز ممکن است (دلیل الزامی)',()=>{
 assert.equal(decideFinance({status:'PENDING',amount:1},inv({status:'PAID'}),'REJECT','دلیل کافی').ok,true)});
test('wiring ایستا: تأیید پرداخت داخل تراکنش شرط وضعیت روی فاکتور و پرونده دارد',async()=>{
 const {readFileSync}=await import('node:fs');
 const s=readFileSync(new URL('../app/api/admin/[res]/route.ts',import.meta.url),'utf8');
 assert.match(s,/invoice\.updateMany\(\{where:\{id:p\.invoiceId,status:\{in:\['ISSUED','PENDING_APPROVAL'\]\}\}/);
 assert.match(s,/paymentStatus:\{not:'PAID'\}/);
 assert.match(s,/FINANCE_INVOICE_STATE/)});

const NOWR=new Date('2026-11-21T00:00:00Z');
test('reconcile: با orphanPaidCheck=false فاکتور PAID بدون پرداخت در پنجره مثبت کاذب نمی‌دهد',()=>{
 const paidInv:InvRow={id:'i9',requestId:'r9',status:'PAID',convertedAmount:5};
 assert.equal(reconcile([],[paidInv],NOWR).some(x=>x.code==='INVOICE_PAID_NO_APPROVED_PAYMENT'),true);// رفتار پیش‌فرض حفظ شده
 assert.equal(reconcile([],[paidInv],NOWR,48,{orphanPaidCheck:false}).length,0)});
test('orphanPaidIssues: فقط فاکتورهای PAID بدون پرداخت APPROVED در دیتابیس',()=>{
 const l:InvRow[]=[{id:'a',requestId:'r1',status:'PAID',convertedAmount:1},{id:'b',requestId:'r2',status:'PAID',convertedAmount:2},{id:'c',requestId:'r3',status:'ISSUED',convertedAmount:3}];
 const r=orphanPaidIssues(l,new Set(['a']));
 assert.deepEqual(r.map(x=>x.invoiceId),['b']);assert.equal(r[0].code,'INVOICE_PAID_NO_APPROVED_PAYMENT')});
test('duplicateApprovedIssues + mergeIssues: شمارش دقیق و بدون تکرار',()=>{
 const d=duplicateApprovedIssues([{requestId:'r1',count:2},{requestId:'r2',count:1}]);
 assert.equal(d.length,1);assert.equal(d[0].requestId,'r1');
 const m=mergeIssues(d,d,[{code:'STALE_IN_QUEUE',severity:'MEDIUM',paymentId:'p',requestId:'r3',detail:'x'}]);
 assert.equal(m.length,2);assert.equal(m[0].severity,'HIGH')});
test('wiring ایستا: تأیید پرداخت، ممیزی را داخل تراکنش می‌نویسد',async()=>{
 const {readFileSync}=await import('node:fs');
 const s=readFileSync(new URL('../app/api/admin/[res]/route.ts',import.meta.url),'utf8');
 assert.match(s,/import \{audit,writeAuditTx\} from '@\/lib\/auth'/);
 assert.match(s,/await writeAuditTx\(tx,a\.id,dec\.to==='APPROVED'\?'PAYMENT_APPROVED':'PAYMENT_REJECTED'/);
 assert.ok(!/\n\s*await audit\(a\.id,dec\.to==='APPROVED'/.test(s),'ممیزی بعد از commit نباید باقی بماند')});
test('wiring ایستا: مسیر مغایرت‌گیری فاکتور PAID و تکرار APPROVED را دقیق از دیتابیس می‌گیرد',async()=>{
 const {readFileSync}=await import('node:fs');
 const s=readFileSync(new URL('../app/api/admin/finance/reconcile/route.ts',import.meta.url),'utf8');
 assert.match(s,/orphanPaidCheck:false/);assert.match(s,/groupBy\(/);assert.match(s,/invoiceId:\{in:paid\.map/)});

test('واحد ریال: فاکتور جدید و پرداخت IRR دقیقاً با هم تطبیق می‌شوند؛ فاکتور قدیمی تومان ×۱۰ می‌شود',()=>{
 assert.equal(invoiceAmountRial(2_500_000,'IRR'),2_500_000);assert.equal(invoiceAmountRial(250_000,'IRT'),2_500_000);
 assert.deepEqual(decideFinance({status:'PENDING',amount:2_500_000,currency:'IRR'},inv({convertedAmount:2_500_000,convertedCurrency:'IRR'}),'APPROVE'),{ok:true,to:'APPROVED'});
 assert.deepEqual(decideFinance({status:'PENDING',amount:2_500_000,currency:'IRR'},inv({convertedAmount:250_000,convertedCurrency:'IRT'}),'APPROVE'),{ok:true,to:'APPROVED'});
 assert.equal(decideFinance({status:'PENDING',amount:249_999,currency:'IRT'},inv({convertedAmount:2_500_000,convertedCurrency:'IRR'}),'APPROVE').ok,false);
});
test('گزارش مغایرت، واحد پول را قبل از مقایسه نرمال می‌کند',()=>{
 assert.deepEqual(reconcile([P({amount:2_500_000,currency:'IRR'})],[I({convertedAmount:250_000,convertedCurrency:'IRT'})],now),[]);
 assert.deepEqual(codes(reconcile([P({amount:2_499_999,currency:'IRR'})],[I({convertedAmount:250_000,convertedCurrency:'IRT'})],now)),['AMOUNT_MISMATCH']);
});
