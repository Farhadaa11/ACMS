import test from 'node:test';
import assert from 'node:assert/strict';
import {canReviewDocument,reviewNoteRequired,normalizeReviewNote,nextRequestDocumentStatus} from '../lib/document-review-core';

test('مدرک: وضعیت تاییدشده/ردشده قابل بازنویسی نیست',()=>{
  assert.equal(canReviewDocument('APPROVED','REJECTED'),false);
  assert.equal(canReviewDocument('APPROVED','NEEDS_CORRECTION'),false);
  assert.equal(canReviewDocument('REJECTED','APPROVED'),false);
  assert.equal(canReviewDocument('PENDING','APPROVED'),true);
  assert.equal(canReviewDocument('NEEDS_CORRECTION','APPROVED'),true);
});

test('مدرک: توضیح برای رد و اصلاح الزامی است',()=>{
  assert.equal(reviewNoteRequired('REJECTED'),true);
  assert.equal(reviewNoteRequired('NEEDS_CORRECTION'),true);
  assert.equal(reviewNoteRequired('APPROVED'),false);
  assert.equal(normalizeReviewNote('  abc\u0000\n  '),'abc');
  assert.equal(normalizeReviewNote(null),'');
});

test('وضعیت تجمیعی مدارک: تایید، رد، اصلاح و انتظار',()=>{
  assert.equal(nextRequestDocumentStatus(['TAZKIRA:APPROVED'],['TAZKIRA']),'APPROVED');
  assert.equal(nextRequestDocumentStatus(['TAZKIRA:REJECTED'],['TAZKIRA']),'REJECTED');
  assert.equal(nextRequestDocumentStatus(['TAZKIRA:NEEDS_CORRECTION'],['TAZKIRA']),'NEEDS_CORRECTION');
  assert.equal(nextRequestDocumentStatus(['TAZKIRA:PENDING'],['TAZKIRA']),'PENDING');
  assert.equal(nextRequestDocumentStatus(['TAZKIRA:APPROVED','PASSPORT:PENDING'],['TAZKIRA','PASSPORT']),'PENDING');
  assert.equal(nextRequestDocumentStatus(['TAZKIRA:APPROVED','PASSPORT:APPROVED'],['TAZKIRA','PASSPORT']),'APPROVED');
});
