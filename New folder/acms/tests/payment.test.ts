import test from 'node:test';import assert from 'node:assert/strict';
import {resolvePaymentMode,canMovePayment,canActOnRequest,shouldReuseInvoice,legacyAnonPaymentAllowed,signCallback,verifyCallbackSignature,decideCallback,paymentRequiredAmount,FINANCE_QUEUE_STATUSES} from '../lib/payment-core';
import {finalPaymentOk} from '../lib/request-status';

test('حالت پرداخت: DEMO در production هرگز فعال نمی‌شود',()=>{
 assert.equal(resolvePaymentMode({DEMO_MODE:'true',NODE_ENV:'production'}),'OFF');
 assert.equal(resolvePaymentMode({PAYMENT_MODE:'demo',NODE_ENV:'production'}),'OFF');
 assert.equal(resolvePaymentMode({PAYMENT_MODE:'DEMO',NODE_ENV:'development'}),'DEMO');
 assert.equal(resolvePaymentMode({DEMO_MODE:'true',NODE_ENV:'development'}),'DEMO');
 assert.equal(resolvePaymentMode({}),'OFF');
 assert.equal(resolvePaymentMode({PAYMENT_MODE:'manual',NODE_ENV:'production'}),'MANUAL');
 assert.equal(resolvePaymentMode({PAYMENT_MODE:'gateway',NODE_ENV:'production'}),'GATEWAY');
 assert.equal(resolvePaymentMode({PAYMENT_MODE:'both',NODE_ENV:'production'}),'BOTH');
 assert.equal(resolvePaymentMode({PAYMENT_MODE:'bogus'}),'OFF')});

test('ماشین وضعیت پرداخت: حالت‌های پایانی بازنمی‌شوند',()=>{
 assert.ok(canMovePayment('PENDING','VERIFIED'));assert.ok(canMovePayment('VERIFIED','APPROVED'));assert.ok(canMovePayment('VERIFIED','REJECTED'));
 for(const t of ['PENDING','VERIFIED','FAILED','APPROVED'])assert.equal(canMovePayment('APPROVED',t),false);
 assert.equal(canMovePayment('FAILED','APPROVED'),false);assert.equal(canMovePayment('REJECTED','APPROVED'),false);
 assert.equal(canMovePayment('x','APPROVED'),false);
 assert.deepEqual([...FINANCE_QUEUE_STATUSES],['PENDING','VERIFIED'])});

test('مالکیت پرونده: شهروند دیگر یا کارمند به‌جای مالک مجاز نیست',()=>{
 assert.equal(canActOnRequest('u1',{id:'u1',role:'CITIZEN'}),'OWNER');
 assert.equal(canActOnRequest('u1',{id:'u2',role:'CITIZEN'}),'DENIED');
 assert.equal(canActOnRequest('u1',null),'DENIED');
 assert.equal(canActOnRequest('u1',{id:'u1',role:'FINANCE'}),'DENIED');
 // Stage 37: پرونده‌ی بدون مالک به‌صورت پیش‌فرض بسته است؛ فقط با پرچم صریح باز می‌شود.
 assert.equal(canActOnRequest(null,null),'DENIED');assert.equal(canActOnRequest(undefined,{id:'u2',role:'CITIZEN'}),'DENIED');
 assert.equal(canActOnRequest(null,null,{allowLegacyAnon:true}),'ANON_LEGACY');
 assert.equal(canActOnRequest('u1',{id:'u2',role:'CITIZEN'},{allowLegacyAnon:true}),'DENIED'); // پرچم، پرونده‌ی دارای مالک را باز نمی‌کند
 assert.equal(legacyAnonPaymentAllowed({}),false);assert.equal(legacyAnonPaymentAllowed({ACMS_ALLOW_LEGACY_ANON_PAYMENT:'1'}),false);assert.equal(legacyAnonPaymentAllowed({ACMS_ALLOW_LEGACY_ANON_PAYMENT:'true'}),true)});

test('استفاده‌ی مجدد از فاکتور: معتبر=بله؛ منقضی/باطل/تخفیف=خیر',()=>{
 const now=new Date('2026-11-16T10:00:00Z'),later=new Date('2026-11-17T10:00:00Z'),past=new Date('2026-11-15T10:00:00Z');
 assert.equal(shouldReuseInvoice({status:'ISSUED',validUntil:later},now,false),true);
 assert.equal(shouldReuseInvoice({status:'ISSUED',validUntil:past},now,false),false);
 assert.equal(shouldReuseInvoice({status:'VOID',validUntil:later},now,false),false);
 assert.equal(shouldReuseInvoice({status:'PAID',validUntil:later},now,false),false);
 assert.equal(shouldReuseInvoice({status:'ISSUED',validUntil:later},now,true),false);
 assert.equal(shouldReuseInvoice(null,now,false),false)});

const S='x'.repeat(32),F={ref:'PAY-1',amount:2500000,status:'OK',txId:'TX9'};
test('امضای Callback: صحیح، دستکاری مبلغ/وضعیت/شناسه، کلید کوتاه و امضای نامعتبر',()=>{
 const sig=signCallback(S,F);
 assert.equal(verifyCallbackSignature(S,F,sig),true);
 assert.equal(verifyCallbackSignature(S,{...F,amount:1},sig),false);
 assert.equal(verifyCallbackSignature(S,{...F,status:'FAILED'},sig),false);
 assert.equal(verifyCallbackSignature(S,{...F,txId:'TX1'},sig),false);
 assert.equal(verifyCallbackSignature('y'.repeat(32),F,sig),false);
 assert.equal(verifyCallbackSignature('short',F,sig),false);
 assert.equal(verifyCallbackSignature(S,F,'abc'),false);assert.equal(verifyCallbackSignature(S,F,''),false)});

const base=()=>({authentic:true,payment:{status:'PENDING',amount:2500000},callback:{amount:2500000,status:'OK',txId:'TX9'},inquiry:{ok:true,amount:2500000,txId:'TX9'},txIdUsedByOther:false});
test('تصمیم Callback: موفق فقط با استعلام معتبر',()=>assert.deepEqual(decideCallback(base()),{action:'VERIFY',code:'OK'}));
test('Callback جعلی رد می‌شود (حتی اگر بقیه درست باشد)',()=>assert.deepEqual(decideCallback({...base(),authentic:false}),{action:'REJECT',code:'FORGED_CALLBACK'}));
test('پرداخت تکراری تأییدیه‌ی دوم نمی‌سازد',()=>{
 for(const st of ['VERIFIED','APPROVED','FAILED','REJECTED'])assert.equal(decideCallback({...base(),payment:{status:st,amount:2500000}}).action,'IGNORE')});
test('عدم تطابق مبلغ درگاه با فاکتور → ناموفق',()=>{
 assert.equal(decideCallback({...base(),callback:{amount:1000,status:'OK',txId:'TX9'}}).code,'AMOUNT_MISMATCH');
 assert.equal(decideCallback({...base(),inquiry:{ok:true,amount:1000,txId:'TX9'}}).code,'INQUIRY_AMOUNT_MISMATCH')});
test('وضعیت ناموفق درگاه، استعلام ناموفق/نبود استعلام، شناسه‌ی تکراری، ناهمخوانی txId',()=>{
 assert.equal(decideCallback({...base(),callback:{amount:2500000,status:'NOK',txId:'TX9'}}).code,'GATEWAY_FAILED');
 assert.equal(decideCallback({...base(),inquiry:null}).code,'VERIFY_FAILED');
 assert.equal(decideCallback({...base(),inquiry:{ok:false,amount:2500000,txId:'TX9'}}).code,'VERIFY_FAILED');
 assert.equal(decideCallback({...base(),txIdUsedByOther:true}).code,'DUPLICATE_TRANSACTION');
 assert.equal(decideCallback({...base(),inquiry:{ok:true,amount:2500000,txId:'OTHER'}}).code,'TXID_MISMATCH')});
test('موفق بودن Callback به‌تنهایی کافی نیست',()=>{
 const d=decideCallback({...base(),inquiry:null});assert.notEqual(d.action,'VERIFY')});

test('پرداخت الزامی بر اساس فاکتور/تعرفه است، نه Service.fee',()=>{
 assert.equal(paymentRequiredAmount([],null),0);assert.equal(paymentRequiredAmount([],2500),2500);assert.equal(paymentRequiredAmount([2_500_000],null),2_500_000);
 assert.equal(finalPaymentOk(paymentRequiredAmount([],2500),'UNPAID'),false);
 assert.equal(finalPaymentOk(paymentRequiredAmount([2_500_000],null),'PENDING_APPROVAL'),false);
 assert.equal(finalPaymentOk(paymentRequiredAmount([2_500_000],null),'PAID'),true);
 assert.equal(finalPaymentOk(paymentRequiredAmount([],null),'UNPAID'),true)});
