// منطق خالص «درخواست‌های من» (شهروند): برچسب وضعیت‌ها، اقدام بعدی، و اعتبارسنجی پارامترهای فهرست.
// فقط وضعیت‌های واقعی DB/Workflow (lib/request-status.ts و paymentStatus) استفاده می‌شوند؛ وضعیت ساختگی وجود ندارد.

export const REQUEST_STATUS_FA: Record<string, string> = {
  SUBMITTED: 'ثبت‌شده', DOCUMENTS_RECEIVED: 'مدارک دریافت شد', UNDER_REVIEW: 'در حال بررسی',
  NEEDS_CORRECTION: 'نقص مدارک', DOCUMENTS_COMPLETED: 'مدارک تکمیل شد', EXPERT_APPROVED: 'تأیید کارشناس',
  MANAGER_APPROVED: 'تأیید مدیر', IN_PROGRESS: 'در حال انجام', ARCHIVED: 'بایگانی‌شده', ISSUED: 'صادر شد',
  READY_FOR_PICKUP: 'آماده تحویل', COMPLETED: 'تکمیل‌شده', REJECTED: 'ردشده',
};
export const PAYMENT_STATUS_FA: Record<string, string> = {
  UNPAID: 'پرداخت‌نشده', PENDING_APPROVAL: 'در انتظار تأیید مالی', PAID: 'پرداخت‌شده',
};

export type NextAction = 'FIX_DOCUMENTS' | 'CONTINUE_PAYMENT' | 'REISSUE_INVOICE' | 'WAIT_FINANCE' | 'WAIT_REVIEW' | 'PICKUP' | 'DONE' | 'NONE';
export const NEXT_ACTION_FA: Record<NextAction, string> = {
  FIX_DOCUMENTS: 'اصلاح یا تکمیل مدارک', CONTINUE_PAYMENT: 'ادامه پرداخت', REISSUE_INVOICE: 'صدور مجدد فاکتور و پرداخت',
  WAIT_FINANCE: 'در انتظار تأیید مالی', WAIT_REVIEW: 'در انتظار بررسی کارمند', PICKUP: 'مراجعه برای تحویل', DONE: 'مشاهده نتیجه', NONE: '—',
};

export type RowIn = { status: string; paymentStatus: string; fee: number; invoice?: { status: string; validUntil: Date | string } | null };

/** اقدام بعدی شهروند؛ فقط از وضعیت واقعی پرونده/پرداخت/فاکتور محاسبه می‌شود و چیزی را تغییر نمی‌دهد. */
export function nextAction(r: RowIn, now: Date = new Date()): NextAction {
  if (r.status === 'REJECTED') return 'NONE';
  if (r.status === 'COMPLETED') return 'DONE';
  if (r.status === 'NEEDS_CORRECTION') return 'FIX_DOCUMENTS';
  if (r.status === 'READY_FOR_PICKUP') return 'PICKUP';
  if (r.fee > 0 && r.paymentStatus === 'UNPAID') {
    const inv = r.invoice;
    const expired = !!inv && (inv.status === 'VOID' || new Date(inv.validUntil).getTime() <= now.getTime());
    return expired ? 'REISSUE_INVOICE' : 'CONTINUE_PAYMENT';
  }
  if (r.paymentStatus === 'PENDING_APPROVAL') return 'WAIT_FINANCE';
  return 'WAIT_REVIEW';
}

export type ListQuery = { q: string; status: string; service: string; pay: string; sort: 'new' | 'old'; page: number; pageSize: number };
const STATUSES = Object.keys(REQUEST_STATUS_FA), PAYS = Object.keys(PAYMENT_STATUS_FA);
const clean = (v: string | null, max: number) => (v ?? '').trim().slice(0, max);

/** پارامترها را محدود و اعتبارسنجی می‌کند؛ مقدار نامعتبر نادیده گرفته می‌شود (نه خطای 500). */
export function parseListQuery(sp: URLSearchParams): ListQuery {
  const status = clean(sp.get('status'), 30), pay = clean(sp.get('pay'), 30);
  const page = Math.max(1, Math.min(100000, parseInt(sp.get('page') || '1', 10) || 1));
  const pageSize = Math.max(1, Math.min(50, parseInt(sp.get('pageSize') || '10', 10) || 10));
  return {
    q: clean(sp.get('q'), 40).toUpperCase().replace(/[^A-Z0-9\-_]/g, ''),
    status: STATUSES.includes(status) ? status : '',
    service: clean(sp.get('service'), 40).replace(/[^A-Za-z0-9_]/g, ''),
    pay: PAYS.includes(pay) ? pay : '',
    sort: sp.get('sort') === 'old' ? 'old' : 'new',
    page, pageSize,
  };
}
