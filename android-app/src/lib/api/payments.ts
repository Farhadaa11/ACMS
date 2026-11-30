import { apiRequest, authorizedFetch, ACMSApiError } from './client';
import { parsePaymentConfig, parseInvoicesResponse, parsePaymentStartResponse } from './paymentContract.mjs';

export type PaymentMode = 'OFF' | 'MANUAL' | 'GATEWAY' | 'BOTH' | 'DEMO';
export type BankPaymentInfo = { bankName?: string; accountName?: string; accountNumber?: string; iban?: string } | null;
export type PaymentConfig = { mode: PaymentMode; bank: BankPaymentInfo; gatewayAvailable: boolean };
export type InvoiceLineItem = { code?: string; title?: string; quantity?: number; unitAmount?: number; amount?: number; currency?: string };
export type InvoiceSummary = {
  number: string;
  status: string;
  originalUsdCents: number;
  discountUsdCents: number;
  discountRial: number;
  exchangeRate: number;
  exchangeRateSource?: string;
  exchangeRateIsManual?: boolean;
  convertedRial: number;
  lineItems: InvoiceLineItem[];
  currency: 'IRR';
  issuedAt: string;
  validUntil: string;
};
export type InvoiceList = { invoices: InvoiceSummary[] };
export type PaymentStartResult = { reference?: string; redirectUrl?: string; status?: string; error?: string; code?: string };
export type ManualPaymentInfo = { enabled: boolean; bankName: string; accountName: string; accountNumber: string; iban: string; instructions: string };
export type ManualReceiptInput = { trackingCode: string; receiptRef: string; paidAt: string; bankName: string; note?: string; file: { uri: string; name: string; mimeType?: string } };



/** Public payment mode/config; sensitive gateway secrets are never returned by this route. */
export function getPaymentConfig(): Promise<PaymentConfig> {
  return apiRequest<unknown>('/api/pay').then(parsePaymentConfig);
}
/** Public tracking-code invoice query. Server limits returned invoice fields. */
export function getInvoices(trackingCode: string): Promise<InvoiceList> {
  const code = trackingCode.trim().toUpperCase();
  if (code.length < 6 || code.length > 40) throw new Error('کد پیگیری معتبر نیست.');
  const q = new URLSearchParams({ trackingCode: code });
  return apiRequest<unknown>(`/api/invoices?${q.toString()}`).then(parseInvoicesResponse);
}
/** Starts payment. Server calculates amount and checks request ownership; client must never send amount. */
export function startPayment(input: { trackingCode: string; paymentMethod?: 'GATEWAY' | 'DEMO' }): Promise<PaymentStartResult> {
  const trackingCode = input.trackingCode.trim().toUpperCase();
  if (trackingCode.length < 6 || trackingCode.length > 40) throw new Error('کد پیگیری معتبر نیست.');
  return apiRequest<unknown>('/api/pay', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ trackingCode, paymentMethod: input.paymentMethod }),
  }).then(parsePaymentStartResponse);
}


export type PaymentHistoryItem = { id: string; trackingCode: string; invoiceNumber: string | null; reference: string; amount: number; currency: string; status: string; method: string; createdAt: string; verifiedAt: string | null; rejectReason: string | null };
/** Fetch the authenticated citizen's limited payment history from the account endpoint. */
export async function getPaymentHistory(): Promise<PaymentHistoryItem[]> {
  const payload = await apiRequest<unknown>('/api/account');
  if (!payload || typeof payload !== 'object') return [];
  const raw = (payload as Record<string, unknown>).payments;
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 50).flatMap((item): PaymentHistoryItem[] => {
    if (!item || typeof item !== 'object') return [];
    const v = item as Record<string, unknown>;
    const req = v.request && typeof v.request === 'object' ? v.request as Record<string, unknown> : {};
    const invoice = v.invoice && typeof v.invoice === 'object' ? v.invoice as Record<string, unknown> : {};
    if (typeof v.id !== 'string' || typeof v.reference !== 'string' || typeof v.amount !== 'number' || typeof req.trackingCode !== 'string') return [];
    return [{ id: v.id, trackingCode: req.trackingCode, invoiceNumber: typeof invoice.number === 'string' ? invoice.number : null, reference: v.reference, amount: v.amount, currency: typeof v.currency === 'string' ? v.currency : 'IRR', status: typeof v.status === 'string' ? v.status : 'UNKNOWN', method: typeof v.method === 'string' ? v.method : 'UNKNOWN', createdAt: typeof v.createdAt === 'string' ? v.createdAt : '', verifiedAt: typeof v.verifiedAt === 'string' ? v.verifiedAt : null, rejectReason: typeof v.rejectReason === 'string' ? v.rejectReason : null }];
  });
}

/** Fetch manual-payment instructions. The backend decides whether this method is enabled. */
export async function getManualPaymentInfo(): Promise<ManualPaymentInfo> {
  const value = await apiRequest<unknown>('/api/pay/manual');
  if (!value || typeof value !== 'object') throw new Error('اطلاعات پرداخت دستی سرور معتبر نیست.');
  const v = value as Record<string, unknown>;
  const text = (x: unknown, max = 180) => typeof x === 'string' && x.length <= max && !/[\u0000-\u001f\u007f]/.test(x) ? x : '';
  if (typeof v.enabled !== 'boolean') throw new Error('اطلاعات پرداخت دستی سرور معتبر نیست.');
  return { enabled: v.enabled, bankName: text(v.bankName, 120), accountName: text(v.accountName, 120), accountNumber: text(v.accountNumber, 80), iban: text(v.iban, 80), instructions: text(v.instructions, 300) };
}

/** Upload a bank receipt as multipart. This request is intentionally never retried automatically. */
export async function submitManualReceipt(input: ManualReceiptInput): Promise<{ reference: string; status: string; invoice?: string; amountRial?: number; receiptOcrStatus?: string }> {
  const code = input.trackingCode.trim().toUpperCase();
  if (!/^[A-Z0-9_-]{6,40}$/.test(code)) throw new Error('کد پیگیری معتبر نیست.');
  if (!/^[A-Za-z0-9\-_/]{4,40}$/.test(input.receiptRef.trim())) throw new Error('شماره رسید معتبر نیست.');
  if (input.bankName.trim().length < 2 || input.bankName.trim().length > 80) throw new Error('نام بانک معتبر نیست.');
  if (!input.file?.uri || !input.file.name || input.file.name.length > 120) throw new Error('فایل رسید معتبر نیست.');
  const form = new FormData();
  form.append('trackingCode', code);
  form.append('receiptRef', input.receiptRef.trim());
  form.append('paidAt', input.paidAt);
  form.append('bankName', input.bankName.trim());
  if (input.note?.trim()) form.append('note', input.note.trim().slice(0, 300));
  form.append('receipt', { uri: input.file.uri, name: input.file.name, type: input.file.mimeType || 'image/jpeg' } as unknown as Blob);
  const response = await authorizedFetch('/api/pay/manual', { method: 'POST', body: form }, 45000);
  const payload = await response.json().catch(() => null) as Record<string, unknown> | null;
  if (!response.ok) throw new ACMSApiError(response.status, payload && typeof payload === 'object' ? payload : { error: 'ثبت رسید بانکی انجام نشد.' });
  if (!payload || payload.ok !== true || typeof payload.reference !== 'string' || typeof payload.status !== 'string') throw new Error('پاسخ ثبت رسید معتبر نیست.');
  return { reference: payload.reference, status: payload.status, invoice: typeof payload.invoice === 'string' ? payload.invoice : undefined, amountRial: typeof payload.amountRial === 'number' ? payload.amountRial : undefined, receiptOcrStatus: typeof payload.receiptOcrStatus === 'string' ? payload.receiptOcrStatus : undefined };
}
