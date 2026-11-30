import test from 'node:test';
import assert from 'node:assert/strict';
import {validateWitnessRules,checkServiceRules,needsWitnessRules,looksLikeEtazkira,visitChecklist,WITNESS_MIN_COUNT} from '../lib/consular-units-core';
import {slotsFor,DOC_LABEL_FA,DOC_CATEGORIES} from '../lib/service-docs-core';
import {SERVICE_SCHEMAS} from '../lib/forms';

const okInput={amayeshNo:'123456789',applicantIds:['A111'],witnesses:[{fullName:'الف',fatherName:'ب',idType:'تذکره',idNo:'999-1'}],familyTazkira:{fullName:'پ',relation:'عمو',tazkiraNo:'1234-5',tazkiraType:'کاغذی'}};
const errs=(c:any)=>c.ok?[]:c.errors as string[];

test('three services need witness rules; others do not',()=>{
  for(const s of ['TAZKIRA_ABSENTEE','IDENTITY_VERIFY','IDENTITY_VERIFY_SPECIAL'])assert.equal(needsWitnessRules(s),true);
  for(const s of ['PASSPORT','BIRTH','MARRIAGE','STUDENT_TRAVEL_DOC'])assert.equal(needsWitnessRules(s),false);
});
test('valid input passes',()=>assert.deepEqual(validateWitnessRules(okInput),{ok:true}));
test('Amayesh number is mandatory',()=>assert.ok(errs(validateWitnessRules({...okInput,amayeshNo:' '})).some(e=>e.includes('آمایش'))));
test('witness is mandatory (min count)',()=>{
  assert.ok(WITNESS_MIN_COUNT>=1);
  assert.ok(errs(validateWitnessRules({...okInput,witnesses:[]})).some(e=>e.includes('شاهد')));
});
test('witness cannot be the applicant (Persian digits and separators normalised)',()=>{
  const r=validateWitnessRules({...okInput,applicantIds:['۱۲۳-۴۵۶'],witnesses:[{...okInput.witnesses[0],idNo:'123456'}]});
  assert.ok(errs(r).some(e=>e.includes('خود متقاضی')));
});
test('witness fields and id type validated',()=>{
  const r=validateWitnessRules({...okInput,witnesses:[{fullName:'',fatherName:'',idType:'کارت ملی',idNo:''}]});
  assert.ok(errs(r).length>=4);
});
test('relative tazkira must be paper: type and 13-digit e-tazkira number rejected',()=>{
  assert.ok(errs(validateWitnessRules({...okInput,familyTazkira:{...okInput.familyTazkira,tazkiraType:'الکترونیکی'}})).some(e=>e.includes('کاغذی')));
  assert.ok(errs(validateWitnessRules({...okInput,familyTazkira:{...okInput.familyTazkira,tazkiraNo:'1234567890123'}})).some(e=>e.includes('الکترونیکی')));
  assert.equal(looksLikeEtazkira('۱۲۳۴۵۶۷۸۹۰۱۲۳'),true);
  assert.equal(looksLikeEtazkira('1234-5'),false);
});
test('missing family tazkira number fails',()=>assert.ok(errs(validateWitnessRules({...okInput,familyTazkira:undefined})).length>0));

const iv={docType:'کارت آمایش',docNo:'AM-77',fatherName:'ب',birth:'2000-01-01',birthPlace:'کابل',amayeshNo:'AM-77',
  famRelation:'عمو',famName:'پ',famTazkira:'55/6/7',famTazkiraType:'کاغذی',witnessName:'ش',witnessFather:'ص',witnessIdType:'تذکره',witnessIdNo:'T-900'};
test('checkServiceRules: identity verification (+special) accepts complete data',()=>{
  assert.deepEqual(checkServiceRules('IDENTITY_VERIFY',iv),{ok:true});
  assert.deepEqual(checkServiceRules('IDENTITY_VERIFY_SPECIAL',iv),{ok:true});
});
test('checkServiceRules: identity verification rejects missing witness / same-person witness / e-tazkira',()=>{
  assert.equal(checkServiceRules('IDENTITY_VERIFY',{...iv,witnessName:'',witnessIdNo:''}).ok,false);
  assert.equal(checkServiceRules('IDENTITY_VERIFY',{...iv,witnessIdNo:'AM77'}).ok,false);   // همان شمارهٔ آمایش متقاضی
  assert.equal(checkServiceRules('IDENTITY_VERIFY_SPECIAL',{...iv,famTazkira:'1234567890123'}).ok,false);
});
const ab={relRelation:'پدر',relName:'الف',relFather:'ب',relTazkira:'77/8/9',relTazkiraType:'کاغذی',relProvince:'کابل',relDistrict:'ج',relInAfg:'بله',poaRef:'W-1',
  amayeshNo:'AM-1',witnessName:'ش',witnessFather:'ص',witnessIdType:'پاسپورت',witnessIdNo:'P0123456'};
test('checkServiceRules: absentee tazkira combines old rules with new ones',()=>{
  assert.deepEqual(checkServiceRules('TAZKIRA_ABSENTEE',ab),{ok:true});
  assert.equal(checkServiceRules('TAZKIRA_ABSENTEE',{...ab,poaRef:''}).ok,false);            // قانون قبلی هنوز برقرار
  assert.equal(checkServiceRules('TAZKIRA_ABSENTEE',{...ab,witnessName:''}).ok,false);
  assert.equal(checkServiceRules('TAZKIRA_ABSENTEE',{...ab,relTazkiraType:''}).ok,false);
  assert.equal(checkServiceRules('TAZKIRA_ABSENTEE',{...ab,amayeshNo:''}).ok,false);
});
test('document slots: Amayesh + paper relative tazkira + witness id required for the three services',()=>{
  for(const s of ['TAZKIRA_ABSENTEE','IDENTITY_VERIFY','IDENTITY_VERIFY_SPECIAL']){
    const m=new Map(slotsFor(s).map(x=>[x.category,x]));
    assert.equal(m.get('AMAYESH')?.required,true,s+' AMAYESH');
    assert.equal(m.get('RELATIVE_ID')?.required,true,s+' RELATIVE_ID');
    assert.match(m.get('RELATIVE_ID')!.label,/کاغذی/);
    assert.equal(m.get('WITNESS_ID')?.required,true,s+' WITNESS_ID');
    assert.equal(m.get('WITNESS_ID')?.reviewer,'STAFF');
  }
  assert.equal(slotsFor('PASSPORT').some(x=>x.category==='WITNESS_ID'),false);
  assert.ok((DOC_CATEGORIES as readonly string[]).includes('WITNESS_ID'));
  assert.ok(DOC_LABEL_FA.WITNESS_ID);
});
test('form schemas expose the new required fields',()=>{
  for(const s of ['TAZKIRA_ABSENTEE','IDENTITY_VERIFY','IDENTITY_VERIFY_SPECIAL']){
    const keys=new Map((SERVICE_SCHEMAS[s]??[]).map((f:any)=>[f.key,f]));
    for(const k of ['amayeshNo','witnessName','witnessFather','witnessIdType','witnessIdNo'])assert.equal(keys.get(k)?.required,true,s+':'+k);
  }
  assert.equal(SERVICE_SCHEMAS.TAZKIRA_ABSENTEE.find((f:any)=>f.key==='relTazkiraType')?.required,true);
  assert.equal(SERVICE_SCHEMAS.IDENTITY_VERIFY.find((f:any)=>f.key==='famTazkiraType')?.required,true);
});
test('appointment-day checklist mentions Amayesh, paper tazkira and the witness',()=>{
  for(const s of ['TAZKIRA_ABSENTEE','IDENTITY_VERIFY','IDENTITY_VERIFY_SPECIAL']){
    const t=visitChecklist(s).join('|');
    assert.match(t,/آمایش/);assert.match(t,/کاغذی/);assert.match(t,/شاهد/);
  }
});
