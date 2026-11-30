// Stage 44 — مهرهای الکترونیکی داخلی و برگهٔ A4 راست‌چین پرونده (HTML قابل چاپ/ذخیره به PDF از مرورگر).
// ⚠ این نشان‌ها «نشان تأیید داخلی سامانه» هستند و مهر رسمی سفارت نیستند؛ تصویر مهر/لوگوی رسمی جعل یا شبیه‌سازی نمی‌شود.
import { signPayload, verificationCode, type SignedPayload } from './esign-core';

export type StampKind = 'FINANCE_PAID' | 'CASE_APPROVED' | 'CASE_ARCHIVED' | 'CASE_ISSUED';
export const STAMP_TITLE: Record<StampKind, string> = {
  FINANCE_PAID: 'پرداخت شد - تأیید امور مالی',
  CASE_APPROVED: 'تأیید شد',
  CASE_ARCHIVED: 'بایگانی شد',
  CASE_ISSUED: 'سند صادر شد',
};
export type StampInput = { kind: StampKind; caseRef: string; actorName: string; actorId: string; at: Date; department?: string; fields: Record<string, string | number> };
export type Stamp = { kind: StampKind; title: string; caseRef: string; actorName: string; actorId: string; at: string; department?: string; fields: Record<string, string | number>; token: string | null; code: string | null };

/** با کلید امضا پیکربندی‌شده، مهر Ed25519 دارد؛ بدون کلید، مهر «بدون امضا» برمی‌گردد و در برگه صریحاً همان نمایش داده می‌شود. */
export function buildStamp(i: StampInput, privateKeyPem?: string | null): Stamp {
  const at = i.at.toISOString();
  let token: string | null = null, code: string | null = null;
  if (privateKeyPem) {
    const payload: SignedPayload = { v: 1, kind: i.kind, ref: i.caseRef, issuedAt: at, issuer: i.department || 'ACMS', signerName: i.actorName, signerTitle: STAMP_TITLE[i.kind], data: { actorId: i.actorId, ...i.fields } };
    token = signPayload(payload, privateKeyPem);
    code = verificationCode(token.split('.').pop() || token);
  }
  return { kind: i.kind, title: STAMP_TITLE[i.kind], caseRef: i.caseRef, actorName: i.actorName, actorId: i.actorId, at, department: i.department, fields: i.fields, token, code };
}

export const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

export function renderStamp(s: Stamp): string {
  const rows = Object.entries(s.fields).map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join('');
  const sig = s.code ? `شناسه تأییدیه: <b dir="ltr">${esc(s.code)}</b>` : '<b>بدون امضای الکترونیکی (کلید امضا پیکربندی نشده)</b>';
  return `<section class="stamp"><div class="st-title">${esc(s.title)}</div><table>`
    + `<tr><th>شمارهٔ پرونده</th><td dir="ltr">${esc(s.caseRef)}</td></tr>`
    + (s.department ? `<tr><th>مدیریت</th><td>${esc(s.department)}</td></tr>` : '')
    + `<tr><th>مسئول</th><td>${esc(s.actorName)} <span dir="ltr">(${esc(s.actorId)})</span></td></tr>`
    + `<tr><th>تاریخ و ساعت</th><td dir="ltr">${esc(s.at)}</td></tr>${rows}</table>`
    + `<div class="st-sig">${sig}</div><div class="st-note">نشان تأیید داخلی سامانه ACMS — مهر رسمی سفارت نیست</div></section>`;
}

export type SheetModel = {
  trackingCode: string; serviceTitle: string; applicantName: string; status: string; createdAt: Date;
  invoice?: { number: string; amount: number; currency: string; status: string } | null;
  stamps: Stamp[]; logoUrl?: string | null; generatedAt: Date;
};
/** برگهٔ A4 راست‌چین. لوگو فقط وقتی logoUrl داده شود (فایل رسمی تأییدشده) درج می‌شود؛ هرگز ساخته نمی‌شود. */
export function renderCaseSheet(m: SheetModel): string {
  const logo = m.logoUrl ? `<img class="logo" src="${esc(m.logoUrl)}" alt="">` : '';
  const inv = m.invoice ? `<h2>فاکتور و پرداخت</h2><table><tr><th>شمارهٔ فاکتور</th><td dir="ltr">${esc(m.invoice.number)}</td><th>مبلغ</th><td>${esc(m.invoice.amount)} ${m.invoice.currency === 'IRR' ? 'ریال' : m.invoice.currency === 'IRT' ? 'تومان' : esc(m.invoice.currency)}</td><th>وضعیت</th><td>${esc(m.invoice.status)}</td></tr></table>` : '';
  return `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><title>پرونده ${esc(m.trackingCode)}</title><style>
@page{size:A4;margin:14mm 12mm 18mm}body{font-family:Tahoma,Vazirmatn,sans-serif;font-size:12px;color:#111}
.head{text-align:center;border-bottom:2px solid #333;padding-bottom:6px;margin-bottom:10px}.head div{line-height:1.8}.logo{height:70px}
table{width:100%;border-collapse:collapse;margin:6px 0}th,td{border:1px solid #888;padding:4px 6px;text-align:right}th{background:#eee;width:22%}
.stamp{border:2px solid #1b5e20;border-radius:8px;padding:8px;margin:8px 0;break-inside:avoid}.st-title{font-weight:700;color:#1b5e20;font-size:15px}
.st-note{font-size:10px;color:#555;margin-top:4px}h2{font-size:14px;margin:12px 0 4px}.foot{position:fixed;bottom:0;left:0;right:0;text-align:center;font-size:10px;color:#555}
</style></head><body>
<div class="head">${logo}<div>سفارت امارت اسلامی افغانستان</div><div>سامانه مدیریت خدمات کنسولی ACMS</div></div>
<h2>${esc(m.serviceTitle)}</h2>
<table><tr><th>شمارهٔ پرونده</th><td dir="ltr">${esc(m.trackingCode)}</td><th>تاریخ درخواست</th><td dir="ltr">${esc(m.createdAt.toISOString().slice(0, 10))}</td></tr>
<tr><th>متقاضی</th><td>${esc(m.applicantName)}</td><th>وضعیت</th><td>${esc(m.status)}</td></tr></table>${inv}
<h2>تأییدها</h2>${m.stamps.length ? m.stamps.map(renderStamp).join('') : '<p>هنوز تأییدی ثبت نشده است.</p>'}
<div class="foot">تاریخ تولید: <span dir="ltr">${esc(m.generatedAt.toISOString())}</span> — این برگه از سامانه ACMS تولید شده است</div></body></html>`;
}
