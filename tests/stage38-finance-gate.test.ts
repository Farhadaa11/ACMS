import test from 'node:test';import assert from 'node:assert/strict';
import {decideFinance,receiptMismatches,MIN_OVERRIDE_REASON} from '../lib/finance-core';
import {buildInvoiceExtras,feeConfigFromEnv,DEFAULT_FEES} from '../lib/invoice-fees';
import {SECURITY_TYPES,SEVERITY} from '../lib/security-core';
const inv={status:'PENDING_APPROVAL',convertedAmount:1_000_000};
const pay=(o={})=>({status:'PENDING',amount:1_000_000,...o});

test('مغایرت قطعی فیش بدون دلیل، تأیید مالی را مسدود می‌کند',()=>{
 for(const flag of ['receiptDateMatch','receiptAmountMatch','receiptTraceMatch','receiptBankMatch']){
  const d=decideFinance(pay({[flag]:false}),inv,'APPROVE');
  assert.equal(d.ok,false);assert.equal((d as any).code,'RECEIPT_MISMATCH');
  assert.equal(decideFinance(pay({[flag]:false}),inv,'APPROVE',undefined,'  ').ok,false);
  assert.equal(decideFinance(pay({[flag]:false}),inv,'APPROVE',undefined,'x'.repeat(MIN_OVERRIDE_REASON-1)).ok,false)}});
test('مغایرت فیش با دلیل کافی مجاز است و علامت overridden دارد',()=>{
 const d=decideFinance(pay({receiptAmountMatch:false}),inv,'APPROVE',undefined,'مبلغ روی فیش با اصل رسید بانکی تطبیق دستی شد');
 assert.deepEqual(d,{ok:true,to:'APPROVED',overridden:true})});
test('نتیجهٔ نامشخص OCR (null/undefined) مغایرت حساب نمی‌شود',()=>{
 assert.deepEqual(decideFinance(pay({receiptAmountMatch:null,receiptDateMatch:undefined,receiptTraceMatch:true}),inv,'APPROVE'),{ok:true,to:'APPROVED'});
 assert.deepEqual(receiptMismatches({receiptAmountMatch:null}),[]);assert.deepEqual(receiptMismatches({receiptBankMatch:false}),['bank'])});
test('رد پرداخت با مغایرت بدون نیاز به overrideReason فقط دلیل رد می‌خواهد',()=>{
 assert.equal(decideFinance(pay({receiptDateMatch:false}),inv,'REJECT','فیش جعلی').ok,true);
 assert.equal(decideFinance(pay({receiptDateMatch:false}),inv,'REJECT').ok,false)});
test('مغایرت فیش جایگزین کنترل مبلغ فاکتور نمی‌شود',()=>{
 const d=decideFinance(pay({amount:900_000,receiptAmountMatch:false}),inv,'APPROVE',undefined,'دلیل کافی برای عبور');
 assert.equal((d as any).code,'AMOUNT_MISMATCH')});

test('مبالغ پایهٔ Stage 38 از env قابل تنظیم‌اند و ورودی نامعتبر به پیش‌فرض برمی‌گردد',()=>{
 assert.deepEqual(feeConfigFromEnv({}),DEFAULT_FEES);
 const c=feeConfigFromEnv({PHOTO_USE_FEE_TOMAN:'250000',SYSTEM_FEE_PER_MEMBER_TOMAN:'40000',COPIES_PER_REQUEST:'2',PHOTOS_PER_MEMBER:'4'});
 assert.deepEqual(c,{photoUseFeeToman:250000,systemFeeToman:40000,copiesPerRequest:2,photosPerMember:4});
 assert.deepEqual(feeConfigFromEnv({PHOTO_USE_FEE_TOMAN:'-5',SYSTEM_FEE_PER_MEMBER_TOMAN:'abc',COPIES_PER_REQUEST:'1e9',PHOTOS_PER_MEMBER:'1.5'}),DEFAULT_FEES);
 const x=buildInvoiceExtras({memberCount:2,photoMemberCount:2,postalFeeToman:0,copyFeePerPageToman:1000},c);
 assert.equal(x.items.find(i=>i.code==='PHOTO_USE')?.amount,500000);
 assert.equal(x.items.find(i=>i.code==='SYSTEM')?.amount,80000);
 assert.equal(x.items.find(i=>i.code==='COPIES')?.amount,2000);
 assert.equal(x.items.find(i=>i.code==='PHOTO_PRINTS')?.quantity,8);
 assert.equal(x.totalToman,582000)});
test('رویداد امنیتی رسید تکراری تعریف شده است',()=>{
 assert.ok((SECURITY_TYPES as readonly string[]).includes('DUPLICATE_RECEIPT'));assert.equal(SEVERITY.DUPLICATE_RECEIPT,'MEDIUM')});
