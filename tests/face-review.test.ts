import test from 'node:test';import assert from 'node:assert/strict';
import {isDeferReason,canDeferRole,canDeferChallenge,blockedByIdentityReview} from '../lib/face-review-core';
const ch=(o:any={})=>({purpose:'LOGIN',userId:'u1',consumedAt:null,expiresAt:new Date(Date.now()+60_000),attempts:0,...o});
test('فقط شهروند می‌تواند با بررسی کارمند ادامه دهد',()=>{assert.ok(canDeferRole('CITIZEN'));for(const r of ['SUPER_ADMIN','OFFICER','FINANCE','CONSULAR_ADMIN'])assert.ok(!canDeferRole(r))});
test('دلیل‌های مجاز',()=>{assert.ok(isDeferReason('STALLED'));assert.ok(!isDeferReason('FACE_MISMATCH'));assert.ok(!isDeferReason(1))});
test('چالش: معتبر، مصرف‌نشده، بدون شکست صریح',()=>{
 assert.ok(canDeferChallenge(ch()));
 assert.ok(!canDeferChallenge(ch({consumedAt:new Date()})));
 assert.ok(!canDeferChallenge(ch({expiresAt:new Date(Date.now()-1)})));
 assert.ok(!canDeferChallenge(ch({attempts:1})),'عدم تطابق/ضدجعل نباید دور زده شود');
 assert.ok(!canDeferChallenge(ch({purpose:'REGISTER'})));assert.ok(!canDeferChallenge(ch({userId:null})))});
test('پرونده در انتظار هویت به مراحل نهایی نمی‌رود',()=>{
 for(const s of ['EXPERT_APPROVED','MANAGER_APPROVED','IN_PROGRESS','READY_FOR_PICKUP','COMPLETED','DOCUMENTS_COMPLETED'])assert.ok(blockedByIdentityReview('PENDING',s));
 for(const s of ['UNDER_REVIEW','NEEDS_CORRECTION','REJECTED'])assert.ok(!blockedByIdentityReview('PENDING',s));
 assert.ok(!blockedByIdentityReview('APPROVED','COMPLETED'));assert.ok(!blockedByIdentityReview('NONE','COMPLETED'))});
