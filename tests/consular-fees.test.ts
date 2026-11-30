import test from 'node:test'; import assert from 'node:assert/strict';
import { tomanToRial, photoCopyLines, buildRialInvoice, FeeError } from '../lib/consular-fees-core';
test('تبدیل تومان به ریال دقیق', () => { assert.equal(tomanToRial(200000), 2_000_000); assert.equal(tomanToRial(150000), 1_500_000); assert.throws(() => tomanToRial(1.5), FeeError); assert.throws(() => tomanToRial(-1), FeeError); });
test('مثال مأموریت: ۱ عکس + ۴ کپی = ۸٬۰۰۰٬۰۰۰ ریال', () => { const r = photoCopyLines({ photoSelected: true, photoFeeApplies: true, copies: 4 }); assert.equal(r.totalRial, 8_000_000); assert.equal(r.lines.length, 2); assert.equal(r.lines[1].amountRial, 6_000_000); });
test('بدون عکس / بدون کپی / عکس بدون هزینه', () => {
  assert.equal(photoCopyLines({ photoSelected: false, photoFeeApplies: true, copies: 2 }).totalRial, 3_000_000);
  assert.equal(photoCopyLines({ photoSelected: true, photoFeeApplies: true, copies: 0 }).totalRial, 2_000_000);
  assert.equal(photoCopyLines({ photoSelected: true, photoFeeApplies: false, copies: 0 }).lines.length, 0);
});
test('چند کپی و عدم ده‌برابر شدن با فراخوانی تکراری', () => { const a = photoCopyLines({ photoSelected: true, photoFeeApplies: true, copies: 3 }); const b = photoCopyLines({ photoSelected: true, photoFeeApplies: true, copies: 3 }); assert.deepEqual(a, b); assert.equal(a.totalRial, 6_500_000); assert.equal(a.lines.filter(l => l.code === 'PHOTO_FEE').length, 1); });
test('ورودی نامعتبر رد می‌شود', () => { assert.throws(() => photoCopyLines({ photoSelected: true, photoFeeApplies: true, copies: -1 }), FeeError); assert.throws(() => photoCopyLines({ photoSelected: true, photoFeeApplies: true, copies: 0.5 }), FeeError); assert.throws(() => photoCopyLines({ photoSelected: true, photoFeeApplies: true, copies: 101 }), FeeError); });
test('فاکتور: تعرفه + عکس/کپی − تخفیف، پرداخت قبلی و مانده', () => {
  const inv = buildRialInvoice({ serviceFeeRial: 10_000_000, photoSelected: true, photoFeeApplies: true, copies: 4, discountRial: 1_000_000, paidRial: 5_000_000 });
  assert.equal(inv.totalRial, 17_000_000); assert.equal(inv.remainingRial, 12_000_000);
  assert.equal(buildRialInvoice({ serviceFeeRial: 1, photoSelected: false, photoFeeApplies: false, copies: 0, paidRial: 9 }).remainingRial, 0);
  assert.throws(() => buildRialInvoice({ serviceFeeRial: 100, photoSelected: false, photoFeeApplies: false, copies: 0, discountRial: 101 }), FeeError);
});
