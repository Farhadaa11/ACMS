import test from 'node:test';import assert from 'node:assert/strict';
import {readFileSync} from 'fs';import path from 'path';
import {bankInfo,groupBy4,luhnOk} from '../lib/bank-info-core';
const read=(p:string)=>readFileSync(path.resolve(__dirname,'..',p),'utf8');
const mkCard=(p:string)=>{for(let c=0;c<10;c++)if(luhnOk(p+c))return p+c;throw new Error('x')};
const GOOD=mkCard('603769353211577'),IBAN='IR'+'1'.repeat(24);

test('بدون تنظیم: null (هیچ شمارهٔ ثابتی در کد نیست)',()=>{assert.equal(bankInfo({}),null);assert.equal(bankInfo({NODE_ENV:'production'}),null)});
test('غیر production: مقدار نمونه (حتی ۱۹ رقمی) تمیز و پذیرفته می‌شود؛ نام پیش‌فرض سفارت',()=>{
 const b=bankInfo({BANK_CARD_NUMBER:'6037 6935-3211 5774 323',BANK_IBAN:' ir1450454406554054040404540450540 '});
 assert.deepEqual(b,{card:'6037693532115774323',iban:'IR1450454406554054040404540450540',holder:'سفارت افغانستان'})});
test('production: فقط کارت ۱۶ رقمی با Luhn و شبای IR+۲۴ رقم',()=>{
 assert.deepEqual(bankInfo({NODE_ENV:'production',BANK_CARD_NUMBER:GOOD,BANK_IBAN:IBAN,BANK_ACCOUNT_HOLDER:'سفارت'}),{card:GOOD,iban:IBAN,holder:'سفارت'});
 assert.equal(bankInfo({NODE_ENV:'production',BANK_CARD_NUMBER:'6037693532115774323',BANK_IBAN:IBAN}),null,'۱۹ رقمی');
 assert.equal(bankInfo({NODE_ENV:'production',BANK_CARD_NUMBER:GOOD.slice(0,15)+((+GOOD[15]+1)%10),BANK_IBAN:IBAN}),null,'Luhn غلط');
 assert.equal(bankInfo({NODE_ENV:'production',BANK_CARD_NUMBER:GOOD,BANK_IBAN:'IR1450454406554054040404540450540'}),null,'شبای نامعتبر')});
test('ورودی مخرب (HTML/اسکریپت) پذیرفته نمی‌شود',()=>{
 assert.equal(bankInfo({BANK_CARD_NUMBER:'<script>',BANK_IBAN:''}),null);assert.equal(bankInfo({BANK_CARD_NUMBER:'',BANK_IBAN:'IR12"><img'}),null)});
test('groupBy4',()=>{assert.equal(groupBy4('6037693532115774'),'6037 6935 3211 5774');assert.equal(groupBy4('IR12345'),'IR12 345');assert.equal(groupBy4(''),'')});
test('سیم‌کشی: API فقط در MANUAL حساب را برمی‌گرداند؛ صفحه کامپوننت‌ها را وصل می‌کند؛ دکمهٔ آنلاین در GATEWAY فعال است',()=>{
 const api=read('app/api/pay/route.ts');assert.ok(api.includes("bank:mode==='MANUAL'||mode==='BOTH'?bankInfo(process.env):null"));
 const pg=read('app/pay/page.tsx');
 assert.ok(pg.includes("method==='MANUAL'&&canManual&&")&&pg.includes('<BankDetails bank={bank!}'));assert.ok(pg.includes("canGateway=(mode==='GATEWAY'||mode==='BOTH')&&gatewayAvailable")&&pg.includes('disabled={!canGateway}'));
 assert.ok(pg.includes('if(d.redirectUrl){window.location.href=d.redirectUrl'),'انتقال به درگاه از redirectUrl سرور');
 const src=read('lib/bank-info-core.ts')+read('components/pay/BankDetails.tsx');assert.ok(!/\b6037\d{10,}/.test(src),'شمارهٔ کارت در کد ثابت نباشد')});
