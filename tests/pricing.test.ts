import test from 'node:test';import assert from 'node:assert/strict';
import {priceForService} from '../lib/pricing-core';import {tariffReadScope} from '../lib/tariff-core';
const now=new Date('2026-11-16T10:00:00Z');
const row=(o:Partial<{id:string;serviceId:string;consulateId:string|null;priceUsdCents:number;startsAt:Date;endsAt:Date|null}>={})=>({id:'t1',serviceId:'s1',consulateId:null,priceUsdCents:2500,startsAt:new Date('2026-01-01'),endsAt:null,...o});
test('قیمت = تعرفه‌ی دلاری × نرخ جاری',()=>{const p=priceForService([row()],'s1',null,100000,1,now);assert.deepEqual(p,{priceAvailable:true,priceUsdCents:2500,priceToman:2_500_000,fee:2_500_000})});
test('تغییر نرخ، قیمت را فوراً عوض می‌کند (بدون مقدار ثابت)',()=>{assert.equal(priceForService([row()],'s1',null,120000,1,now).priceToman,3_000_000)});
test('تغییر تعرفه (تعرفه‌ی جدید با شروع بعدی) اعمال می‌شود',()=>{
 const rows=[row({endsAt:new Date('2026-11-10')}),row({id:'t2',priceUsdCents:3000,startsAt:new Date('2026-11-10')})];
 assert.equal(priceForService(rows,'s1',null,100000,1,now).priceUsdCents,3000)});
test('تعرفه‌ی اختصاصی شعبه بر عمومی اولویت دارد',()=>{
 const rows=[row(),row({id:'t2',consulateId:'c1',priceUsdCents:1000})];
 assert.equal(priceForService(rows,'s1','c1',100000,1,now).priceUsdCents,1000);assert.equal(priceForService(rows,'s1','c2',100000,1,now).priceUsdCents,2500)});
test('بدون تعرفه یا بدون نرخ معتبر: قیمت در دسترس نیست (نه ۰ و نه قیمت قدیمی)',()=>{
 const a=priceForService([],'s1',null,100000,1,now);assert.equal(a.priceAvailable,false);assert.equal(a.priceToman,null);assert.equal(a.priceUsdCents,null);
 const b=priceForService([row()],'s1',null,null,1,now);assert.equal(b.priceAvailable,false);assert.equal(b.priceUsdCents,2500);assert.equal(b.priceToman,null);
 assert.equal(priceForService([row({endsAt:new Date('2026-11-01')})],'s1',null,100000,1,now).priceAvailable,false)});
test('گرد کردن به واحد ۱۰۰۰ تومان',()=>assert.equal(priceForService([row()],'s1',null,100499,1000,now).priceToman,2_512_000));

test('دامنهٔ خواندن تعرفه برای مدیر شعبه فقط شعبهٔ خودش و تعرفهٔ عمومی است',()=>{
 assert.deepEqual(tariffReadScope('CONSULAR_ADMIN','branch-1'),{kind:'branch',consulateId:'branch-1'});
 assert.deepEqual(tariffReadScope('SUPER_ADMIN',null),{kind:'all'});
 assert.deepEqual(tariffReadScope('CONSULAR_ADMIN',null),{kind:'none'});
});
