/** Contract for GET /api/my/applications (see app/api/my/applications/route.ts). No fabricated fields. */
export const REQUEST_STATUSES = ['SUBMITTED','DOCUMENTS_RECEIVED','UNDER_REVIEW','NEEDS_CORRECTION','DOCUMENTS_COMPLETED','EXPERT_APPROVED','MANAGER_APPROVED','IN_PROGRESS','ARCHIVED','ISSUED','READY_FOR_PICKUP','COMPLETED','REJECTED'];
export const PAYMENT_STATUSES = ['UNPAID','PENDING_APPROVAL','PAID'];
export const NEXT_ACTIONS = ['FIX_DOCUMENTS','CONTINUE_PAYMENT','REISSUE_INVOICE','WAIT_FINANCE','WAIT_REVIEW','PICKUP','DONE','NONE'];

const str = (v, max = 200) => typeof v === 'string' && v.length > 0 && v.length <= max;
const isoOrNull = (v) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : null);

/** Visual tone for a request status. Unknown values are NEUTRAL — never mapped to success. */
export function statusTone(status) {
  if (status === 'COMPLETED' || status === 'ISSUED' || status === 'READY_FOR_PICKUP') return 'success';
  if (status === 'REJECTED') return 'danger';
  if (status === 'NEEDS_CORRECTION') return 'warning';
  if (REQUEST_STATUSES.includes(status)) return 'info';
  return 'neutral';
}
export function paymentTone(status) {
  if (status === 'PAID') return 'success';
  if (status === 'PENDING_APPROVAL') return 'info';
  if (status === 'UNPAID') return 'warning';
  return 'neutral';
}

export function parseApplicationItem(row) {
  if (!row || typeof row !== 'object') throw new Error('INVALID_APPLICATION_ITEM');
  if (!str(row.id, 64) || !str(row.trackingCode, 40) || !str(row.service) || !str(row.status, 40) || !str(row.paymentStatus, 40)) {
    throw new Error('INVALID_APPLICATION_ITEM');
  }
  const inv = row.invoice && typeof row.invoice === 'object' && str(row.invoice.number, 60)
    ? { number: row.invoice.number, status: String(row.invoice.status ?? ''), amount: Number.isFinite(row.invoice.amount) ? row.invoice.amount : null,
        currency: typeof row.invoice.currency === 'string' ? row.invoice.currency : null, validUntil: isoOrNull(row.invoice.validUntil) }
    : null;
  return {
    id: row.id, trackingCode: row.trackingCode, service: row.service, serviceCode: typeof row.serviceCode === 'string' ? row.serviceCode : '',
    status: row.status, statusFa: typeof row.statusFa === 'string' ? row.statusFa : row.status,
    paymentStatus: row.paymentStatus, paymentFa: typeof row.paymentFa === 'string' ? row.paymentFa : row.paymentStatus,
    createdAt: isoOrNull(row.createdAt), lastChangeAt: isoOrNull(row.lastChangeAt), invoice: inv,
    nextAction: NEXT_ACTIONS.includes(row.nextAction) ? row.nextAction : 'NONE',
  };
}

/** Malformed rows are dropped (and counted) instead of silently entering the UI. */
export function parseApplicationsPage(value) {
  if (!value || typeof value !== 'object' || !Array.isArray(value.items)) throw new Error('INVALID_APPLICATIONS_RESPONSE');
  const items = []; let dropped = 0;
  for (const row of value.items) { try { items.push(parseApplicationItem(row)); } catch { dropped++; } }
  const n = (v, d) => (Number.isInteger(v) && v >= 0 ? v : d);
  return { page: n(value.page, 1) || 1, pageSize: n(value.pageSize, items.length), total: n(value.total, items.length), pages: n(value.pages, 1) || 1, items, dropped };
}

/** Dashboard counters computed only from real rows. */
export function summarizeApplications(items) {
  const open = items.filter((i) => i.status !== 'COMPLETED' && i.status !== 'REJECTED' && i.status !== 'ARCHIVED');
  return {
    open: open.length,
    needsCorrection: items.filter((i) => i.nextAction === 'FIX_DOCUMENTS').length,
    awaitingPayment: items.filter((i) => i.nextAction === 'CONTINUE_PAYMENT' || i.nextAction === 'REISSUE_INVOICE').length,
    readyForPickup: items.filter((i) => i.status === 'READY_FOR_PICKUP').length,
  };
}

/** Same wording as the web portal (lib/my-applications-core.ts NEXT_ACTION_FA) for web/mobile consistency. */
export const NEXT_ACTION_FA = {
  FIX_DOCUMENTS: 'اصلاح یا تکمیل مدارک', CONTINUE_PAYMENT: 'ادامه پرداخت', REISSUE_INVOICE: 'صدور مجدد فاکتور و پرداخت',
  WAIT_FINANCE: 'در انتظار تأیید مالی', WAIT_REVIEW: 'در انتظار بررسی کارمند', PICKUP: 'مراجعه برای تحویل', DONE: 'مشاهده نتیجه', NONE: '',
};
