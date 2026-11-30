const test = require('node:test');
const assert = require('node:assert/strict');
const { parseDocumentsResponse } = require('../src/lib/api/documentContract.mjs');
const doc = (overrides={}) => ({id:'doc-123',originalName:'passport.pdf',mimeType:'application/pdf',size:1024,category:'PASSPORT',version:1,status:'uploaded',createdAt:'2026-01-01T10:00:00Z',...overrides});
const checklist = (overrides={}) => ({code:'PASSPORT',required:true,status:'uploaded',...overrides});
const valid = {docs:[doc()],checklist:[checklist()],serviceTitle:'Passport',trackingCode:'ACMS-123'};
test('accepts and normalizes valid documents response',()=>{const p=parseDocumentsResponse(valid);assert.equal(p.docs[0].id,'doc-123');assert.equal(p.checklist[0].required,true);});
test('rejects malformed root and missing arrays',()=>{assert.throws(()=>parseDocumentsResponse(null));assert.throws(()=>parseDocumentsResponse({docs:[]}));});
test('rejects unknown status and MIME type',()=>{assert.throws(()=>parseDocumentsResponse({...valid,docs:[doc({status:'paid'})]}));assert.throws(()=>parseDocumentsResponse({...valid,docs:[doc({mimeType:'text/html'})]}));});
test('rejects size outside upload cap and bad version',()=>{assert.throws(()=>parseDocumentsResponse({...valid,docs:[doc({size:5*1024*1024+1})]}));assert.throws(()=>parseDocumentsResponse({...valid,docs:[doc({version:0})]}));});
test('rejects duplicate document ids and checklist codes',()=>{assert.throws(()=>parseDocumentsResponse({...valid,docs:[doc(),doc({originalName:'other.pdf'})]}));assert.throws(()=>parseDocumentsResponse({...valid,checklist:[checklist(),checklist({required:false})]}));});
test('rejects invalid checklist flags and invalid dates',()=>{assert.throws(()=>parseDocumentsResponse({...valid,checklist:[checklist({required:'yes'})]}));assert.throws(()=>parseDocumentsResponse({...valid,docs:[doc({createdAt:'not-a-date'})]}));});
test('rejects excessive arrays and unsafe text',()=>{assert.throws(()=>parseDocumentsResponse({...valid,docs:Array(201).fill(doc()).map((x,i)=>({...x,id:`doc-${i}`}))}));assert.throws(()=>parseDocumentsResponse({...valid,trackingCode:'bad\ncode'}));});
test('accepts empty lists when service has no documents yet',()=>{assert.deepEqual(parseDocumentsResponse({docs:[],checklist:[]}),{docs:[],checklist:[]});});

test('preserves citizen-facing document review note',()=>{const p=parseDocumentsResponse({...valid,docs:[doc({status:'rejected',reviewNote:'تصویر واضح نیست؛ دوباره بارگذاری کنید.'})]});assert.equal(p.docs[0].reviewNote,'تصویر واضح نیست؛ دوباره بارگذاری کنید.');});
test('rejects unsafe review note control characters',()=>{assert.throws(()=>parseDocumentsResponse({...valid,docs:[doc({reviewNote:'note\u0000unsafe'})]}));});
