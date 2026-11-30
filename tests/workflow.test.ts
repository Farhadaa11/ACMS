import test from 'node:test';import assert from 'node:assert/strict';
import {computeHash,verifyChain,GENESIS,type AuditRow} from '../lib/audit-chain';
import {canMoveRequest,needsSecondApproval,checkSecondApprover,finalPaymentOk,REQUEST_STATUSES} from '../lib/request-status';
import {addBusinessDays,slaState} from '../lib/sla';
import {generateSlots,isBookable,canChangeAppointment,remainingCapacity,appointmentReference} from '../lib/appointments-core';

const mk=(n:number):AuditRow[]=>{const rows:AuditRow[]=[];let prev:string|null=null;
 for(let i=0;i<n;i++){const f={id:'id'+i,userId:i%2?'u1':null,action:'A'+i,target:null,ipAddress:'1.2.3.4',detail:null,createdAt:new Date(Date.UTC(2026,10,8,10,0,i))};
  const hash=computeHash(prev,f);rows.push({...f,prevHash:prev,hash});prev=hash}return rows};

test('زنجیرهٔ ممیزی: زنجیرهٔ سالم تأیید می‌شود و head برمی‌گردد',()=>{
 const r=verifyChain(mk(5));assert.equal(r.ok,true);assert.equal(r.checked,5);assert.equal(r.head?.length,64);
 assert.equal(verifyChain([]).ok,true);
});
test('زنجیرهٔ ممیزی: ویرایش، حذف میانی و درج ردیف شناسایی می‌شود',()=>{
 const edited=mk(5);edited[2]={...edited[2],action:'HACKED'};
 assert.equal(verifyChain(edited).brokenAt?.reason,'HASH_MISMATCH');assert.equal(verifyChain(edited).brokenAt?.index,2);
 const deleted=mk(5);deleted.splice(2,1);
 assert.equal(verifyChain(deleted).brokenAt?.reason,'PREV_MISMATCH');
 const forged=mk(3);forged.push({...forged[2],id:'x',hash:'f'.repeat(64),prevHash:forged[2].hash});
 assert.equal(verifyChain(forged).brokenAt?.reason,'HASH_MISMATCH');
});
test('زنجیرهٔ ممیزی: ردیف‌های قدیمی بدون هش در هر موقعیت گزارش می‌شوند اما پوشش کامل را مخدوش نمی‌کنند',()=>{
 const rows=mk(3);const legacy:AuditRow={...rows[0],id:'old',hash:null,prevHash:null};
 const ok=verifyChain([legacy,...rows]);assert.equal(ok.ok,true);assert.equal(ok.legacy,1);assert.equal(ok.checked,3);assert.equal(ok.complete,false);
 const interleaved=verifyChain([rows[0],legacy,rows[1],rows[2]]);assert.equal(interleaved.ok,true);assert.equal(interleaved.legacyInterleaved,1);
 assert.equal(computeHash(null,rows[0])===computeHash(GENESIS,rows[0]),true);
});
test('ماشین وضعیت: مسیر عادی، پایانی‌بودن COMPLETED، یکسان‌نبودن مبدأ و مقصد',()=>{
 assert.equal(canMoveRequest('SUBMITTED','UNDER_REVIEW'),true);
 assert.equal(canMoveRequest('SUBMITTED','COMPLETED'),false);
 assert.equal(canMoveRequest('COMPLETED','SUBMITTED'),false);
 assert.equal(canMoveRequest('COMPLETED','SUBMITTED',{override:true}),false);
 assert.equal(canMoveRequest('UNDER_REVIEW','UNDER_REVIEW'),false);
 assert.equal(canMoveRequest('SUBMITTED','COMPLETED',{override:true}),true);
 assert.equal(canMoveRequest('NEEDS_CORRECTION','NOPE'),false);
 // از هر مرحلهٔ کاری (به‌جز آمادهٔ تحویل، تکمیل و رد؛ REJECTED پایانی است) می‌توان برای اصلاح مدارک برگشت
 // ARCHIVED/ISSUED (Stage 43) پس از ثبت رکورد رسمی برگشت‌پذیر نیستند؛ اصلاح بعد از بایگانی نیازمند فرایند رسمی جداست.
 for(const s of REQUEST_STATUSES.filter(s=>s!=='COMPLETED'&&s!=='READY_FOR_PICKUP'&&s!=='REJECTED'&&s!=='ARCHIVED'&&s!=='ISSUED'))assert.equal(canMoveRequest(s,'NEEDS_CORRECTION')||s==='NEEDS_CORRECTION',true,s);
});
test('تأیید دو نفره و پرداخت قبل از وضعیت پایانی',()=>{
 assert.equal(needsSecondApproval('COMPLETED'),true);assert.equal(needsSecondApproval('UNDER_REVIEW'),false);
 assert.equal(checkSecondApprover('a','a'),'SAME_PERSON');assert.equal(checkSecondApprover('a','b'),'OK');
 assert.equal(finalPaymentOk(0,'UNPAID'),true);assert.equal(finalPaymentOk(500,'UNPAID'),false);assert.equal(finalPaymentOk(500,'PAID'),true);
});
test('SLA: روز کاری با تعطیلی جمعه',()=>{
 const thu=new Date('2026-11-05T08:00:00Z'); // پنجشنبه
 assert.equal(thu.getUTCDay(),4);
 assert.equal(addBusinessDays(thu,1).toISOString(),'2026-11-07T08:00:00.000Z'); // جمعه رد می‌شود → شنبه
 assert.equal(addBusinessDays(thu,0).getTime(),thu.getTime());
 assert.equal(addBusinessDays(thu,3,[]).toISOString(),'2026-11-08T08:00:00.000Z');
});
test('SLA: وضعیت‌های ON_TRACK / AT_RISK / BREACHED / PAUSED / DONE',()=>{
 const createdAt=new Date('2026-11-01T08:00:00Z');// یکشنبه
 const base={createdAt,estimatedDays:10,weekend:[] as number[]};
 const due=new Date('2026-11-11T08:00:00Z');
 assert.equal(slaState({...base,status:'UNDER_REVIEW',now:new Date('2026-11-02T08:00:00Z')}).state,'ON_TRACK');
 assert.equal(slaState({...base,status:'UNDER_REVIEW',now:new Date('2026-11-10T12:00:00Z')}).state,'AT_RISK');
 assert.equal(slaState({...base,status:'UNDER_REVIEW',now:new Date(due.getTime()+1)}).state,'BREACHED');
 assert.equal(slaState({...base,status:'NEEDS_CORRECTION',now:new Date('2027-01-01')}).state,'PAUSED');
 assert.equal(slaState({...base,status:'COMPLETED',now:new Date('2027-01-01')}).state,'DONE');
});
test('نوبت‌دهی: تولید بازه با استراحت و منطقهٔ زمانی کابل',()=>{
 const s=generateSlots({date:'2026-11-10',start:'08:00',end:'12:00',durationMinutes:30,capacity:2,breaks:[{from:'10:00',to:'10:30'}],tzOffsetMinutes:270});
 assert.equal(s.length,7);// 8 بازه منهای یک بازهٔ استراحت
 assert.equal(s[0].startsAt.toISOString(),'2026-11-10T03:30:00.000Z');// 08:00 کابل = 03:30 UTC
 assert.equal(s.some(x=>x.startsAt.toISOString()==='2026-11-10T05:30:00.000Z'),false);
 assert.throws(()=>generateSlots({date:'2026-11-10',start:'12:00',end:'08:00',durationMinutes:30,capacity:1}),/INVALID_RANGE/);
 assert.throws(()=>generateSlots({date:'x',start:'08:00',end:'09:00',durationMinutes:30,capacity:1}),/INVALID_RANGE/);
 assert.throws(()=>generateSlots({date:'2026-11-10',start:'08:00',end:'09:00',durationMinutes:1,capacity:1}),/INVALID_DURATION/);
 assert.throws(()=>generateSlots({date:'2026-11-10',start:'08:00',end:'09:00',durationMinutes:30,capacity:0}),/INVALID_CAPACITY/);
});
test('نوبت‌دهی: ظرفیت، مهلت رزرو و لغو',()=>{
 const now=new Date('2026-11-09T10:00:00Z');const slot={active:true,startsAt:new Date('2026-11-09T12:00:00Z'),capacity:2};
 assert.equal(isBookable(slot,1,now),true);assert.equal(isBookable(slot,2,now),false);
 assert.equal(isBookable({...slot,active:false},0,now),false);
 assert.equal(isBookable({...slot,startsAt:new Date('2026-11-09T10:30:00Z')},0,now),false);
 assert.equal(remainingCapacity(2,5),0);
 assert.equal(canChangeAppointment(new Date('2026-11-09T15:00:00Z'),now,4),true);
 assert.equal(canChangeAppointment(new Date('2026-11-09T13:00:00Z'),now,4),false);
 assert.match(appointmentReference(),/^APT-[0-9A-F]{8}$/);
});
