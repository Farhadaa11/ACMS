import test from 'node:test';import assert from 'node:assert/strict';
import {isDeferReason,canDeferRole,canDeferChallenge,blockedByIdentityReview} from '../lib/face-review-core';
import {reviewScopeAllows,activationOnApprove,canReviewBiometricEvidence} from '../lib/biometric-access-core';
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
test('دامنهٔ بررسی: شهروندِ بدون شعبه در صف مرکزی است، شعبهٔ دیگر نه',()=>{
  assert.ok(reviewScopeAllows({role:'SUPER_ADMIN',consulateId:null},'c2'));
  assert.ok(reviewScopeAllows({role:'CONSULAR_ADMIN',consulateId:'c1'},null),'ثبت‌نام تازه بدون consulateId نباید از صف مدیر کنسولی پنهان بماند');
  assert.ok(reviewScopeAllows({role:'CONSULAR_ADMIN',consulateId:'c1'},'c1'));
  assert.ok(!reviewScopeAllows({role:'CONSULAR_ADMIN',consulateId:'c1'},'c2'));
  assert.ok(!reviewScopeAllows({role:'CONSULAR_ADMIN',consulateId:null},null));
  assert.ok(!reviewScopeAllows({role:'OFFICER',consulateId:'c1'},null))});
test('تأیید انسانی جایگزین تأیید ایمیل نمی‌شود',()=>{
  assert.ok(!activationOnApprove({active:false,emailVerifiedAt:null}),'حسابِ بدون ایمیل تأییدشده با APPROVE چهره فعال نمی‌شود');
  assert.ok(activationOnApprove({active:false,emailVerifiedAt:new Date()}));
  assert.ok(activationOnApprove({active:true,emailVerifiedAt:null}))});
test('دسترسی صف بررسی فقط SUPER_ADMIN یا CONSULAR_ADMIN با case.review',()=>{
  assert.ok(canReviewBiometricEvidence({role:'SUPER_ADMIN',permissions:[]}));
  assert.ok(canReviewBiometricEvidence({role:'CONSULAR_ADMIN',permissions:['case.review']}));
  assert.ok(!canReviewBiometricEvidence({role:'CONSULAR_ADMIN',permissions:[]}));
  assert.ok(!canReviewBiometricEvidence({role:'OFFICER',permissions:['case.review']}))});
