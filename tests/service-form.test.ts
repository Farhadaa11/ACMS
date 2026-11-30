import test from 'node:test'; import assert from 'node:assert/strict';
import { renderServiceForm, safeImageDataUri } from '../lib/service-form-core';
import { checklist } from '../lib/service-docs-core';
import { SERVICE_SCHEMAS } from '../lib/forms';
const base = () => ({ trackingCode: 'ACMS-2026-AB12', serviceTitle: 'صدور پاسپورت', createdAt: new Date('2026-11-01'), generatedAt: new Date('2026-11-26'),
  applicant: { name: 'احمد', phone: '0790000000' }, fields: SERVICE_SCHEMAS.PASSPORT, values: { type: 'تمدید', fatherName: 'محمد' },
  checklist: checklist('PASSPORT', { type: 'تمدید' }, [{ category: 'PHOTO', status: 'APPROVED', version: 1 }]), invoice: null, paymentStatus: 'UNPAID', attachments: [] as any[] });
test('فرم شامل سربرگ، فیلدهای همان خدمت و مدارک همان خدمت است', () => {
  const h = renderServiceForm(base());
  for (const t of ['سفارت امارت اسلامی افغانستان', 'سامانه مدیریت خدمات کنسولی ACMS', 'نام پدر', 'پاسپورت قبلی', 'dir="rtl"', 'size:A4']) assert.ok(h.includes(t), t);
  assert.ok(!h.includes('<img class="logo"'), 'بدون فایل مرجع لوگو ساخته نمی‌شود');
});
test('XSS: مقادیر escape می‌شوند و data URI غیرتصویری درج نمی‌شود', () => {
  const m = base(); m.values.fatherName = '<script>alert(1)</script>';
  m.attachments = [{ label: 'x', originalName: '"><img src=x>', version: 1, status: 'PENDING', mime: 'image/png', dataUri: 'data:text/html;base64,PHNjcmlwdD4=' }];
  const h = renderServiceForm(m);
  assert.ok(!h.includes('<script>alert')); assert.ok(!h.includes('data:text/html')); assert.ok(!h.includes('"><img src=x>'));
});
test('تصویر معتبر زیر فرم ضمیمه می‌شود', () => {
  const m = base(); m.attachments = [{ label: 'عکس', originalName: 'p.png', version: 1, status: 'APPROVED', mime: 'image/png', dataUri: 'data:image/png;base64,iVBORw0KGgo=' }];
  assert.ok(renderServiceForm(m).includes('class="att"')); assert.equal(safeImageDataUri('javascript:alert(1)'), null);
});
