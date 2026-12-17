import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeBankTrace,isSafeManualReceipt,receiptFingerprint} from '../lib/manual-payment-core';

test('رسید بانکی: شماره پیگیری نرمال و محدود می‌شود',()=>{
 assert.equal(normalizeBankTrace('  ab-12 / x  '),'AB-12/X');
 assert.equal(isSafeManualReceipt('AB-1234'),true);
 assert.equal(isSafeManualReceipt('ab'),false);
 assert.equal(isSafeManualReceipt('abc!@#'),false);
});
test('اثر انگشت رسید برای تشخیص تکرار پایدار است',()=>{
 assert.equal(receiptFingerprint('r1','abc'),receiptFingerprint('r1',' ABC '));
 assert.notEqual(receiptFingerprint('r1','abc'),receiptFingerprint('r2','abc'));
});
