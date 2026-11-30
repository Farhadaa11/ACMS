import test from 'node:test';
import assert from 'node:assert/strict';
import {checkStudentDocSet,requiresAppointment,resolveAppointmentCenter,validateAbsenteeTazkira,validateStudentTravelDoc,decideGate,UNIT_CATALOG} from '../lib/consular-units-core';

const rel={relation:'پدر',fullName:'الف',fatherName:'ب',tazkiraNo:'1234-5',province:'کابل',district:'ج',docUploaded:true,inAfghanistan:true};
test('appointment required services',()=>{
  for(const s of ['PASSPORT','POWER_OF_ATTORNEY','TAZKIRA_ABSENTEE','IDENTITY_VERIFY','IDENTITY_VERIFY_SPECIAL'])assert.equal(requiresAppointment(s),true);
  assert.equal(requiresAppointment('BIRTH'),false);
});
test('Zahedan books at Mashhad, Mashhad at itself, others unchanged',()=>{
  assert.equal(resolveAppointmentCenter('ZAH','PASSPORT'),'MHD');
  assert.equal(resolveAppointmentCenter('MHD','IDENTITY_VERIFY_SPECIAL'),'MHD');
  assert.equal(resolveAppointmentCenter('IFN','PASSPORT'),'IFN');
  assert.equal(resolveAppointmentCenter('ZAH','BIRTH'),'ZAH');
});
test('absentee tazkira: needs first-degree relative in Afghanistan + POA',()=>{
  assert.equal(validateAbsenteeTazkira([rel],true).ok,true);
  assert.equal(validateAbsenteeTazkira([],true).ok,false);
  assert.equal(validateAbsenteeTazkira([{...rel,relation:'عمو'}],true).ok,false);
  assert.equal(validateAbsenteeTazkira([{...rel,inAfghanistan:false}],true).ok,false);
  assert.equal(validateAbsenteeTazkira([{...rel,docUploaded:false}],true).ok,false);
  assert.equal(validateAbsenteeTazkira([rel],false).ok,false);
  assert.equal(validateAbsenteeTazkira('x',true).ok,false);
});
const base={isStudent:true,amayeshCard:true,universityLetter:true,studentCard:true,hasPassport:true};
test('student travel doc: men need no mahram, women do',()=>{
  assert.equal(validateStudentTravelDoc({...base,applicantGender:'MALE'}).ok,true);
  assert.equal(validateStudentTravelDoc({...base,applicantGender:'FEMALE'}).ok,false);
  assert.equal(validateStudentTravelDoc({...base,applicantGender:'FEMALE',mahram:{fullName:'م',relation:'برادر',docUploaded:true}}).ok,true);
  assert.equal(validateStudentTravelDoc({...base,applicantGender:'FEMALE',mahram:{fullName:'م',relation:'دوست',docUploaded:true}}).ok,false);
  assert.equal(validateStudentTravelDoc({...base,applicantGender:'FEMALE',mahram:{fullName:'م',relation:'پدر',docUploaded:false}}).ok,false);
});
test('student travel doc: student-only, letter, card, passport or POA',()=>{
  assert.equal(validateStudentTravelDoc({...base,isStudent:false,applicantGender:'MALE'}).ok,false);
  assert.equal(validateStudentTravelDoc({...base,universityLetter:false,applicantGender:'MALE'}).ok,false);
  assert.equal(validateStudentTravelDoc({...base,studentCard:false,applicantGender:'MALE'}).ok,false);
  assert.equal(validateStudentTravelDoc({...base,hasPassport:false,applicantGender:'MALE'}).ok,false);
  assert.equal(validateStudentTravelDoc({...base,hasPassport:false,hasPowerOfAttorney:true,applicantGender:'MALE'}).ok,true);
  assert.equal(validateStudentTravelDoc({...base}).ok,false);
});
test('gate is fail-closed',()=>{
  const t=new Date('2026-12-01T10:00:00Z');const a={status:'BOOKED',consulateId:'c1',startsAt:new Date('2026-12-01T09:50:00Z'),endsAt:new Date('2026-12-01T10:20:00Z')};
  const bio={faceVerified:true,fingerprintVerified:true};
  assert.equal(decideGate(a,'c1',t,bio).open,true);
  assert.equal(decideGate(null,'c1',t,bio).reason,'NO_APPOINTMENT');
  assert.equal(decideGate(a,'c2',t,bio).reason,'WRONG_CENTER');
  assert.equal(decideGate({...a,status:'CANCELLED'},'c1',t,bio).reason,'APPOINTMENT_NOT_ACTIVE');
  assert.equal(decideGate(a,'c1',new Date('2026-12-01T12:00:00Z'),bio).reason,'OUTSIDE_TIME_WINDOW');
  assert.equal(decideGate(a,'c1',t,{faceVerified:true}).reason,'FINGERPRINT_NOT_VERIFIED');
  assert.equal(decideGate(a,'c1',t,{fingerprintVerified:true}).reason,'FACE_NOT_VERIFIED');
});
test('unit catalog has the 6 requested units',()=>{assert.equal(UNIT_CATALOG.length,6)});
import {checkServiceRules} from '../lib/consular-units-core';
test('checkServiceRules: absentee tazkira form',()=>{
  // از مرحلهٔ ۶۰: کارت آمایش، شاهد و تذکرهٔ کاغذی خویشاوند هم الزامی است (جزئیات: tests/witness-rules.test.ts)
  const f={relRelation:'مادر',relName:'ا',relFather:'ب',relTazkira:'1234-5',relTazkiraType:'کاغذی',relProvince:'هرات',relDistrict:'ز',relInAfg:'بله',poaRef:'W-1',
    amayeshNo:'AM-1',witnessName:'ش',witnessFather:'ص',witnessIdType:'تذکره',witnessIdNo:'T-9'};
  assert.equal(checkServiceRules('TAZKIRA_ABSENTEE',f).ok,true);
  assert.equal(checkServiceRules('TAZKIRA_ABSENTEE',{...f,witnessName:''}).ok,false);
  assert.equal(checkServiceRules('TAZKIRA_ABSENTEE',{...f,poaRef:''}).ok,false);
  assert.equal(checkServiceRules('TAZKIRA_ABSENTEE',{...f,relRelation:'عمو'}).ok,false);
  assert.equal(checkServiceRules('TAZKIRA_ABSENTEE',{...f,relInAfg:''}).ok,false);
});
test('checkServiceRules: student travel doc form',()=>{
  const m={gender:'مرد',idDoc:'پاسپورت'};
  assert.equal(checkServiceRules('STUDENT_TRAVEL_DOC',m).ok,true);
  assert.equal(checkServiceRules('STUDENT_TRAVEL_DOC',{gender:'زن',idDoc:'پاسپورت'}).ok,false);
  assert.equal(checkServiceRules('STUDENT_TRAVEL_DOC',{gender:'زن',idDoc:'وکالت‌نامه',mahramName:'ر',mahramRelation:'پدر'}).ok,true);
  assert.equal(checkServiceRules('BIRTH',{}).ok,true);
});
import {visitChecklist} from '../lib/consular-units-core';
test('visit checklist: common + service items',()=>{
  assert.ok(visitChecklist('STUDENT_TRAVEL_DOC').some(x=>x.includes('محرم')));
  assert.ok(visitChecklist('TAZKIRA_ABSENTEE').some(x=>x.includes('وکالت')));
  assert.ok(visitChecklist('UNKNOWN').length>=3);
});

test('student travel doc requires Amayesh card',()=>assert.equal(validateStudentTravelDoc({...base,amayeshCard:false,applicantGender:'MALE'}).ok,false));
const D=(t:string,s='PENDING')=>({documentType:t,reviewStatus:s});
test('student doc set: three required, Amayesh once, non-student exempt',()=>{
 assert.equal(checkStudentDocSet(true,[D('AMAYESH'),D('UNIVERSITY_LETTER'),D('STUDENT_CARD')]).ok,true);
 assert.equal(checkStudentDocSet(true,[D('AMAYESH'),D('STUDENT_CARD')]).ok,false);
 assert.equal(checkStudentDocSet(true,[D('AMAYESH','REJECTED'),D('UNIVERSITY_LETTER'),D('STUDENT_CARD')]).ok,false);
 assert.equal(checkStudentDocSet(true,[D('AMAYESH'),D('AMAYESH'),D('UNIVERSITY_LETTER'),D('STUDENT_CARD')]).ok,false);
 assert.equal(checkStudentDocSet(false,[]).ok,true);
});
