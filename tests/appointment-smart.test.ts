import test from 'node:test';
import assert from 'node:assert/strict';
import {isAppointmentEligible,rankAppointmentCandidates} from '../lib/appointment-smart-core';

test('appointment eligibility allows document-completed and operational stages only',()=>{
 assert.equal(isAppointmentEligible('DOCUMENTS_COMPLETED'),true);
 assert.equal(isAppointmentEligible('EXPERT_APPROVED'),true);
 assert.equal(isAppointmentEligible('MANAGER_APPROVED'),true);
 assert.equal(isAppointmentEligible('UNDER_REVIEW'),false);
 assert.equal(isAppointmentEligible('COMPLETED'),false);
});

test('smart ranking prefers requested day and exact service',()=>{
 const base=new Date('2026-11-17T08:00:00Z');
 const rows=[
  {id:'generic',startsAt:new Date('2026-11-17T08:00:00Z'),endsAt:new Date('2026-11-17T08:30:00Z'),capacity:5,remaining:5,serviceId:null},
  {id:'exact',startsAt:new Date('2026-11-17T09:00:00Z'),endsAt:new Date('2026-11-17T09:30:00Z'),capacity:2,remaining:1,serviceId:'passport'},
  {id:'later',startsAt:new Date('2026-11-18T09:00:00Z'),endsAt:new Date('2026-11-18T09:30:00Z'),capacity:5,remaining:5,serviceId:'passport'},
 ];
 assert.equal(base.getTime()>0,true);
 assert.equal(rankAppointmentCandidates(rows,{preferredDate:'2026-11-17',serviceId:'passport'})[0].id,'exact');
});

test('smart ranking never returns full slots',()=>{
 const rows=[
  {id:'full',startsAt:new Date('2026-11-17T08:00:00Z'),endsAt:new Date('2026-11-17T08:30:00Z'),capacity:1,remaining:0,serviceId:'passport'},
  {id:'free',startsAt:new Date('2026-11-17T09:00:00Z'),endsAt:new Date('2026-11-17T09:30:00Z'),capacity:1,remaining:1,serviceId:'passport'},
 ];
 assert.deepEqual(rankAppointmentCandidates(rows,{serviceId:'passport'}).map(x=>x.id),['free']);
});
