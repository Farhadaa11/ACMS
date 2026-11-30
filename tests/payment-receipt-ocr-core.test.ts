import test from 'node:test';
import assert from 'node:assert/strict';
import {isPaidBeforeInvoice} from '../lib/manual-payment-core';
import {compareReceiptOcr,matchReceiptBank,normalizeReceiptDate,parseReceiptAmountRial,normalizeReceiptTrace} from '../lib/payment-receipt-ocr-core';

test('OCR receipt amount parses Persian digits and separators as Rial',()=>{
 assert.equal(parseReceiptAmountRial('۱٬۲۳۴٬۵۰۰ ریال'),1234500);
 assert.equal(parseReceiptAmountRial('۱۲۳٬۴۵۰ تومان'),1234500);
 assert.equal(parseReceiptAmountRial('۱۲۳۴۵۰','TOMAN'),1234500);
 assert.equal(parseReceiptAmountRial(1234500),1234500);
 assert.equal(parseReceiptAmountRial(123450,'TOMAN'),1234500);
 assert.equal(parseReceiptAmountRial('نامشخص'),null);
 assert.equal(parseReceiptAmountRial('9007199254740992'),null);
});
test('OCR receipt date supports common Gregorian date layouts',()=>{
 assert.equal(normalizeReceiptDate('2026/11/27'),'2026-11-27');
 assert.equal(normalizeReceiptDate('27-11-2026'),'2026-11-27');
 assert.equal(normalizeReceiptDate('31/19/2026'),null);
 assert.equal(normalizeReceiptDate('31/02/2026'),null);
});
test('OCR receipt bank name ignores spacing and generic bank prefix',()=>{
 assert.equal(matchReceiptBank('بانک ملت','ملت'),true);
 assert.equal(matchReceiptBank('بانک ملی','بانک ملت'),false);
 assert.equal(matchReceiptBank('', 'ملت'),null);
});
test('OCR receipt compares date, Rial amount, trace and bank without approving payment',()=>{
 const result=compareReceiptOcr({ocrDate:'2026-11-27',submittedDate:'2026-11-27T13:00:00+03:30',ocrAmount:'۱۲۰٬۰۰۰ تومان',expectedAmountRial:1200000,ocrTrace:'AB-1234',submittedTrace:'ab 1234',ocrBank:'بانک ملت',submittedBank:'ملت'});
 assert.deepEqual(result,{receiptDateMatch:true,receiptAmountMatch:true,receiptTraceMatch:true,receiptBankMatch:true,extractedAmountRial:1200000,extractedDate:'2026-11-27',extractedTrace:'AB1234'});
});

test('OCR amount: multi-number, negative, decimal and exponent text never concatenate into a fake amount',()=>{
 assert.equal(parseReceiptAmountRial('مانده ۵۰۰۰ مبلغ ۱۲۰۰'),null);
 assert.equal(parseReceiptAmountRial('-1200000'),null);
 assert.equal(parseReceiptAmountRial('1234.50'),null);
 assert.equal(parseReceiptAmountRial('1200000.00'),1200000);
 assert.equal(parseReceiptAmountRial('1e+21'),null);
 assert.equal(parseReceiptAmountRial('1 200 000 ریال'),1200000);
 assert.equal(parseReceiptAmountRial(1.5),null);
});
test('OCR date: Jalali dates convert to Gregorian (Nowruz anchors + leap years)',()=>{
 const nowruz:Record<number,string>={1399:'2020-03-20',1400:'2021-03-21',1401:'2022-03-21',1402:'2023-03-21',1403:'2024-03-20',1404:'2025-03-21',1405:'2026-03-21',1406:'2027-03-21',1407:'2028-03-20'};
 for(const[y,g]of Object.entries(nowruz))assert.equal(normalizeReceiptDate(`${y}/01/01`),g,'Nowruz '+y);
 assert.equal(normalizeReceiptDate('۱۴۰۵/۰۹/۰۶'),'2026-11-27');
 assert.equal(normalizeReceiptDate('06-09-1405'),'2026-11-27');
 assert.equal(normalizeReceiptDate('1403/12/30'),'2025-03-20'); // 1403 کبیسه است
 assert.equal(normalizeReceiptDate('1404/12/30'),null);        // 1404 کبیسه نیست
 assert.equal(normalizeReceiptDate('1405/07/31'),null);        // مهر ۳۰ روز
 assert.equal(normalizeReceiptDate('1405/13/01'),null);
 assert.equal(normalizeReceiptDate('2026/11/27 14:35'),'2026-11-27');
 assert.equal(normalizeReceiptDate('2026-11-27T14:35:00+03:30'),'2026-11-27');
 assert.equal(normalizeReceiptDate('1850/01/01'),null);
 const r=compareReceiptOcr({ocrDate:'۱۴۰۵/۰۹/۰۶',submittedDate:'2026-11-27T10:00:00+03:30',expectedAmountRial:1,submittedTrace:'AB1234',submittedBank:'ملت'});
 assert.equal(r.receiptDateMatch,true);
});
test('OCR bank: Latin and Persian names of known Iranian banks match; unknown cross-script is unknown, not mismatch',()=>{
 assert.equal(matchReceiptBank('Bank Mellat','ملت'),true);
 assert.equal(matchReceiptBank('MELLAT BANK','بانک ملت'),true);
 assert.equal(matchReceiptBank('Bank Melli Iran','بانک ملی'),true);
 assert.equal(matchReceiptBank('Bank Mellat','بانک ملی'),false);
 assert.equal(matchReceiptBank('Bank Foobar','ملت'),null);
 assert.equal(matchReceiptBank('بانک ناشناس','ملت'),false);
 assert.equal(matchReceiptBank('Tejarat','تجارت'),true);
});
test('manual receipt: payment before the first invoice is detected with clock-skew tolerance',()=>{
 const issued=new Date('2026-11-27T10:00:00Z');
 assert.equal(isPaidBeforeInvoice(new Date('2026-11-27T09:55:00Z'),issued),false);
 assert.equal(isPaidBeforeInvoice(new Date('2026-11-27T09:40:00Z'),issued),true);
 assert.equal(isPaidBeforeInvoice(new Date('2026-11-28T00:00:00Z'),issued),false);
});
