import test from 'node:test';import assert from 'node:assert/strict';
import {canLeaveDocumentReview} from '../lib/document-review-core';
test('workflow cannot leave document review until all required docs approved',()=>{
 assert.equal(canLeaveDocumentReview(['A:APPROVED','B:APPROVED'],['A','B']).ok,true);
 assert.deepEqual(canLeaveDocumentReview(['A:APPROVED','B:PENDING'],['A','B']),{ok:false,reason:'DOCS_NOT_APPROVED'});
 assert.deepEqual(canLeaveDocumentReview(['A:APPROVED'],['A','B']),{ok:false,reason:'DOCS_NOT_APPROVED'});
 assert.deepEqual(canLeaveDocumentReview(['A:REJECTED','B:APPROVED'],['A','B']),{ok:false,reason:'DOCS_REJECTED'});
 assert.deepEqual(canLeaveDocumentReview(['A:NEEDS_CORRECTION','B:APPROVED'],['A','B']),{ok:false,reason:'DOCS_NEED_CORRECTION'});
 assert.equal(canLeaveDocumentReview([],[]).ok,true);
});
import {checkStudentTravelRequestDocuments,isDocumentReviewStep} from '../lib/document-review-core';
test('student travel document gate requires all three approved latest document versions',()=>{
 const complete=[{category:'AMAYESH',status:'APPROVED',version:1},{category:'UNIVERSITY_LETTER',status:'APPROVED',version:1},{category:'STUDENT_CARD',status:'APPROVED',version:1}];
 assert.deepEqual(checkStudentTravelRequestDocuments(complete),{ok:true});
 assert.deepEqual(checkStudentTravelRequestDocuments(complete.slice(0,2)),{ok:false,missing:['STUDENT_CARD']});
});
test('newest document version controls student checklist status',()=>{
 const docs=[{category:'AMAYESH',status:'APPROVED',version:1},{category:'AMAYESH',status:'NEEDS_CORRECTION',version:2},{category:'UNIVERSITY_LETTER',status:'APPROVED',version:1},{category:'STUDENT_CARD',status:'APPROVED',version:1}];
 assert.deepEqual(checkStudentTravelRequestDocuments(docs),{ok:false,missing:['AMAYESH']});
 docs[1].status='APPROVED';
 assert.deepEqual(checkStudentTravelRequestDocuments(docs),{ok:true});
});
test('document review stage code is explicit and normalized',()=>{
 assert.equal(isDocumentReviewStep('DOCUMENT_REVIEW'),true);
 assert.equal(isDocumentReviewStep('documents-review'),true);
 assert.equal(isDocumentReviewStep('FINANCE'),false);
});
