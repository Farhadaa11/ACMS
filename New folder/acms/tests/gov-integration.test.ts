import test from 'node:test';import assert from 'node:assert/strict';
import {govState,allGovStates,govIdempotencyKey,interpretExchange,GOV_SYSTEMS} from '../lib/gov-integration-core';
test('بدون پیکربندی همهٔ سامانه‌ها NOT_CONNECTED هستند',()=>{for(const s of allGovStates({}))assert.equal(s.status,'NOT_CONNECTED'),assert.deepEqual(s.missing,['URL','TOKEN','AUTHORIZATION_REF','RESPONSE_SECRET'])});
test('URL غیر https یا نبودن مجوز کتبی، اتصال را فعال نمی‌کند',()=>{
 assert.equal(govState('MOFA',{ACMS_GOV_MOFA_URL:'http://x.gov',ACMS_GOV_MOFA_TOKEN:'t',ACMS_GOV_MOFA_AUTHORIZATION_REF:'A1',ACMS_GOV_MOFA_RESPONSE_SECRET:'s'.repeat(20)}).status,'NOT_CONNECTED');
 assert.deepEqual(govState('MOI',{ACMS_GOV_MOI_URL:'https://x.gov',ACMS_GOV_MOI_TOKEN:'t'}).missing,['AUTHORIZATION_REF','RESPONSE_SECRET'])});
test('پیکربندی کامل هم CONNECTED نمی‌شود، فقط CONFIGURED_NOT_VERIFIED',()=>{
 const s=govState('MOI',{ACMS_GOV_MOI_URL:'https://x.gov',ACMS_GOV_MOI_TOKEN:'t',ACMS_GOV_MOI_AUTHORIZATION_REF:'A1',ACMS_GOV_MOI_RESPONSE_SECRET:'s'.repeat(16)});assert.equal(s.status,'CONFIGURED_NOT_VERIFIED');assert.ok(!('token' in s))});
test('خطا یا پاسخ غیراصیل هرگز تأیید هویت نیست',()=>{
 assert.equal(interpretExchange({ok:false}),'UNCONFIRMED');
 assert.equal(interpretExchange({ok:true,httpStatus:200,authentic:false,trackingId:'1',result:'MATCH'}),'UNCONFIRMED');
 assert.equal(interpretExchange({ok:true,httpStatus:200,authentic:true,result:'MATCH'}),'UNCONFIRMED');
 assert.equal(interpretExchange({ok:true,httpStatus:500,authentic:true,trackingId:'1',result:'MATCH'}),'UNCONFIRMED');
 assert.equal(interpretExchange({ok:true,httpStatus:200,authentic:true,trackingId:'1',result:'MATCH'}),'CONFIRMED');
 assert.equal(interpretExchange({ok:true,httpStatus:200,authentic:true,trackingId:'1',result:'NO_MATCH'}),'REJECTED')});
test('کلید یکتا پایدار و وابسته به سامانه/پرونده/نوع است',()=>{
 assert.equal(govIdempotencyKey('MOI','r1','ID'),govIdempotencyKey('MOI','r1','ID'));
 assert.notEqual(govIdempotencyKey('MOI','r1','ID'),govIdempotencyKey('MOFA','r1','ID'));assert.equal(GOV_SYSTEMS.length,5)});
