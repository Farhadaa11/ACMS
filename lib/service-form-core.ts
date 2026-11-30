// فرم درخواست A4 راست‌چین مخصوص هر خدمت + ضمیمهٔ مدارک زیر فرم. HTML قابل چاپ/ذخیره به PDF.
// لوگو فقط از فایل مرجع (logoUrl) درج می‌شود و هرگز ساخته نمی‌شود؛ تأیید رسمی‌بودن آن با سازمان است.
import { esc } from './case-sheet-core';
import type { Field } from './forms';
import type { ChecklistItem } from './service-docs-core';
import { tomanToRial } from './consular-fees-core';

export type Attachment = { label: string; originalName: string; version: number; status: string; mime: string; dataUri?: string | null; note?: string };
export type FormModel = {
  trackingCode: string; serviceTitle: string; createdAt: Date; generatedAt: Date; logoUrl?: string | null;
  applicant: { name: string; phone: string; nationalId?: string | null };
  fields: Field[]; values: Record<string, string>;
  checklist: ChecklistItem[];
  invoice?: { number: string; amount: number; currency: string; status: string } | null;
  paymentStatus: string; officeName?: string | null;
  attachments: Attachment[];
};
const ST_FA: Record<string, string> = { MISSING: 'بارگذاری نشده', PENDING: 'در انتظار بررسی', APPROVED: 'تأیید شد', REJECTED: 'رد شد', NEEDS_CORRECTION: 'نیازمند اصلاح' };
const WHO_FA: Record<string, string> = { FINANCE: 'امور مالی', STAFF: 'کارمند بخش' };
const PAY_FA: Record<string, string> = { UNPAID: 'پرداخت‌نشده', PENDING_APPROVAL: 'در انتظار تأیید مالی', PAID: 'پرداخت شد' };
/** فقط تصویر PNG/JPEG با data URI معتبر درج می‌شود؛ هر چیز دیگر (حتی ورودی دستکاری‌شده) نادیده گرفته می‌شود. */
export const safeImageDataUri = (u?: string | null) => (u && /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(u) ? u : null);

export function renderServiceForm(m: FormModel): string {
  const logo = m.logoUrl ? `<img class="logo" src="${esc(m.logoUrl)}" alt="">` : '';
  const fieldRows = m.fields.map(f => `<tr><th>${esc(f.label)}${f.required ? ' *' : ''}</th><td>${esc(m.values[f.key] ?? '')}</td></tr>`).join('');
  const docRows = m.checklist.map((c, i) => `<tr><td>${i + 1}</td><td>${esc(c.label)}</td><td>${c.required ? 'الزامی' : 'اختیاری'}</td><td>${esc(WHO_FA[c.reviewer] || '')}</td><td>${esc(ST_FA[c.state] || c.state)}${c.reviewNote ? '<br><small>' + esc(c.reviewNote) + '</small>' : ''}</td></tr>`).join('');
  const inv = m.invoice
    ? `<tr><th>شمارهٔ فاکتور</th><td dir="ltr">${esc(m.invoice.number)}</td><th>مبلغ</th><td>${esc(m.invoice.amount)} ${m.invoice.currency === 'IRR' ? 'ریال' : m.invoice.currency === 'IRT' ? 'تومان' : esc(m.invoice.currency)}</td></tr><tr><th>وضعیت فاکتور</th><td>${esc(m.invoice.status)}</td><th>وضعیت پرداخت</th><td>${esc(PAY_FA[m.paymentStatus] || m.paymentStatus)}</td></tr>`
    : `<tr><th>فاکتور</th><td colspan="3">هنوز صادر نشده است</td></tr>`;
  const att = m.attachments.map(a => {
    const img = safeImageDataUri(a.dataUri);
    const body = img ? `<img class="att" src="${img}" alt="${esc(a.label)}">` : `<div class="noimg">${esc(a.note || 'پیش‌نمایش تصویری ندارد؛ فایل در سامانه موجود است')}</div>`;
    return `<section class="attach"><div class="at-title">${esc(a.label)} — <span dir="ltr">${esc(a.originalName)}</span> (نسخه ${esc(a.version)}، ${esc(ST_FA[a.status] || a.status)})</div>${body}</section>`;
  }).join('');
  const sign = (t: string) => `<td class="sig">${esc(t)}<div class="line"></div></td>`;
  return `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><title>فرم درخواست ${esc(m.trackingCode)}</title><style>
@page{size:A4;margin:14mm 12mm 18mm}body{font-family:Tahoma,Vazirmatn,sans-serif;font-size:12px;color:#111}
.head{text-align:center;border-bottom:2px solid #333;padding-bottom:6px;margin-bottom:10px}.head div{line-height:1.8}.logo{height:70px}
table{width:100%;border-collapse:collapse;margin:6px 0}th,td{border:1px solid #888;padding:4px 6px;text-align:right;vertical-align:top}th{background:#eee;width:26%}
h2{font-size:14px;margin:12px 0 4px;break-after:avoid}.sig{height:60px;width:33%}.sig .line{margin-top:34px;border-top:1px solid #333}
.attach{break-inside:avoid;margin:10px 0;border:1px solid #888;padding:6px}.at-title{font-weight:700;margin-bottom:6px}.att{max-width:100%;max-height:230mm;display:block;margin:auto}.noimg{color:#555;padding:10px}
.pb{break-before:page}.foot{position:fixed;bottom:0;left:0;right:0;text-align:center;font-size:10px;color:#555}small{color:#444}
</style></head><body>
<div class="head">${logo}<div>سفارت امارت اسلامی افغانستان</div><div>سامانه مدیریت خدمات کنسولی ACMS</div></div>
<h2>۱. عنوان خدمت: ${esc(m.serviceTitle)}</h2>
<table><tr><th>۲. شمارهٔ پرونده</th><td dir="ltr">${esc(m.trackingCode)}</td><th>۳. تاریخ درخواست</th><td dir="ltr">${esc(m.createdAt.toISOString().slice(0, 10))}</td></tr>
<tr><th>محل ارائه خدمت</th><td colspan="3">${esc(m.officeName || '—')}</td></tr></table>
<h2>۴. مشخصات متقاضی</h2>
<table><tr><th>نام و نام خانوادگی</th><td>${esc(m.applicant.name)}</td><th>شمارهٔ تماس</th><td dir="ltr">${esc(m.applicant.phone)}</td></tr>${m.applicant.nationalId ? `<tr><th>شمارهٔ مدرک هویتی</th><td colspan="3" dir="ltr">${esc(m.applicant.nationalId)}</td></tr>` : ''}</table>
<h2>۵. اطلاعات اختصاصی خدمت</h2><table>${fieldRows || '<tr><td>فیلد اختصاصی ندارد</td></tr>'}</table>
<h2>۶. مدارک موردنیاز</h2>
<table><thead><tr><th style="width:5%">#</th><th>مدرک</th><th>الزام</th><th>بررسی‌کننده</th><th>وضعیت</th></tr></thead><tbody>${docRows}</tbody></table>
<h2>۷ و ۸. هزینه‌ها و پرداخت</h2><table>${inv}</table>
<h2>۹ تا ۱۲. تأییدها، بایگانی و صدور</h2>
<table><tr>${sign('تأیید مالی')}${sign('کارمند مسئول')}${sign('تأیید نهایی')}</tr><tr><th>شمارهٔ بایگانی</th><td></td><th>شمارهٔ سند صادرشده</th><td></td></tr></table>
<p><small>مهرهای تأیید الکترونیکی در «برگهٔ پرونده» ثبت می‌شوند و این فرم مهر رسمی سفارت نیست.</small></p>
${att ? `<div class="pb"></div><h2>ضمیمه: مدارک بارگذاری‌شده</h2>${att}` : ''}
<div class="foot">تاریخ تولید: <span dir="ltr">${esc(m.generatedAt.toISOString())}</span> — این فرم از سامانه ACMS تولید شده است</div></body></html>`;
}

export type InvoiceModel = { number: string; trackingCode: string; applicantName: string; serviceTitle: string; issuedAt: Date; validUntil: Date; generatedAt: Date; logoUrl?: string | null;
  items: { title: string; quantity: number; unitAmount: number; amount: number }[]; total: number; currency: string; discount: number; status: string; paymentStatus: string;
  /** فاکتورهای قدیمی IRT به تومان‌اند؛ فاکتورهای جدید IRR از ابتدا به ریال ذخیره می‌شوند. */
  inRial?: boolean; discountToman?: number; discountRial?: number; paidRial?: number };
/** گروه‌بندی سه‌رقمی با ارقام لاتین (قابل چاپ و بدون ابهام). */
export const fmtInt = (n: number) => String(Math.trunc(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
/** ریز اقلام از JSON ذخیره‌شده هنگام صدور خوانده می‌شود؛ ساختار نامعتبر = فهرست خالی (هرگز قیمت ساخته نمی‌شود). */
export function parseLineItems(json: string | null | undefined) {
  try { const a = JSON.parse(json || '[]'); if (!Array.isArray(a)) return [];
    return a.filter((x: any) => x && typeof x.title === 'string' && Number.isFinite(x.quantity) && Number.isFinite(x.unitAmount) && Number.isFinite(x.amount))
      .slice(0, 50).map((x: any) => ({ title: String(x.title).slice(0, 120), quantity: Number(x.quantity), unitAmount: Number(x.unitAmount), amount: Number(x.amount) })); } catch { return []; }
}
export function renderInvoiceSheet(m: InvoiceModel): string {
  const rial = m.currency === 'IRR' || (!!m.inRial && m.currency === 'IRT');
  const legacyToman = m.currency === 'IRT';
  const A = (n: number) => rial ? fmtInt(legacyToman ? tomanToRial(Math.max(0, Math.trunc(n))) : Math.max(0, Math.trunc(n))) : esc(n);
  const unit = rial ? 'ریال' : esc(m.currency);
  const paid = rial ? Math.max(0, m.paidRial ?? 0) : 0;
  const totalRial = legacyToman ? tomanToRial(m.total) : m.total;
  const remaining = rial ? Math.max(0, totalRial - paid) : 0;
  const logo = m.logoUrl ? `<img class="logo" src="${esc(m.logoUrl)}" alt="">` : '';
  const rows = m.items.map((x, i) => `<tr><td>${i + 1}</td><td>${esc(x.title)}</td><td>${esc(x.quantity)}</td><td>${A(x.unitAmount)}</td><td>${A(x.amount)}</td></tr>`).join('');
  return `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><title>فاکتور ${esc(m.number)}</title><style>
@page{size:A4;margin:14mm 12mm 18mm}body{font-family:Tahoma,Vazirmatn,sans-serif;font-size:12px;color:#111}
.head{text-align:center;border-bottom:2px solid #333;padding-bottom:6px;margin-bottom:10px}.head div{line-height:1.8}.logo{height:70px}
table{width:100%;border-collapse:collapse;margin:6px 0}th,td{border:1px solid #888;padding:4px 6px;text-align:right}th{background:#eee}h2{font-size:14px}
.foot{position:fixed;bottom:0;left:0;right:0;text-align:center;font-size:10px;color:#555}</style></head><body>
<div class="head">${logo}<div>سفارت امارت اسلامی افغانستان</div><div>سامانه مدیریت خدمات کنسولی ACMS</div></div>
<h2>فاکتور خدمات کنسولی</h2>
<table><tr><th>شمارهٔ فاکتور</th><td dir="ltr">${esc(m.number)}</td><th>شمارهٔ پرونده</th><td dir="ltr">${esc(m.trackingCode)}</td></tr>
<tr><th>نام متقاضی</th><td>${esc(m.applicantName)}</td><th>نوع خدمت</th><td>${esc(m.serviceTitle)}</td></tr>
<tr><th>تاریخ صدور</th><td dir="ltr">${esc(m.issuedAt.toISOString().slice(0, 10))}</td><th>اعتبار تا</th><td dir="ltr">${esc(m.validUntil.toISOString().slice(0, 10))}</td></tr></table>
<table><thead><tr><th>#</th><th>شرح</th><th>تعداد</th><th>قیمت واحد${rial ? ' (ریال)' : ''}</th><th>مبلغ${rial ? ' (ریال)' : ''}</th></tr></thead><tbody>${rows || '<tr><td colspan="5">ریز اقلام ثبت نشده است</td></tr>'}</tbody></table>
<table><tr><th>تخفیف</th><td>${rial ? fmtInt(legacyToman ? tomanToRial(m.discountToman ?? 0) : (m.discountRial ?? 0)) + ' ' + unit : esc(m.discount)}</td><th>مبلغ کل قابل پرداخت</th><td><b>${A(m.total)} ${unit}</b></td></tr>${rial ? `<tr><th>پرداخت‌شده</th><td>${fmtInt(paid)} ریال</td><th>مانده</th><td><b>${fmtInt(remaining)} ریال</b></td></tr>` : ''}
<tr><th>وضعیت فاکتور</th><td>${esc(m.status)}</td><th>وضعیت پرداخت</th><td>${esc(PAY_FA[m.paymentStatus] || m.paymentStatus)}</td></tr></table>
<div class="foot">تاریخ تولید: <span dir="ltr">${esc(m.generatedAt.toISOString())}</span> — قیمت فاکتور پس از صدور ثابت است</div></body></html>`;
}
