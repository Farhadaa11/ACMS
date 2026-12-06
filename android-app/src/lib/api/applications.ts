import { apiRequest } from './client';
import { parseApplicationsPage, type ApplicationsPage } from './applicationsContract.mjs';
export type { ApplicationItem, ApplicationsPage } from './applicationsContract.mjs';

export type ApplicationsQuery = { page?: number; pageSize?: number; q?: string; status?: string; pay?: string; signal?: AbortSignal };
/** Citizen's own applications. The server derives the owner from the session; no user id is ever sent. */
export async function listMyApplications(query: ApplicationsQuery = {}): Promise<ApplicationsPage> {
  const p = new URLSearchParams();
  if (query.page && query.page > 1) p.set('page', String(Math.floor(query.page)));
  if (query.pageSize) p.set('pageSize', String(Math.min(50, Math.max(1, Math.floor(query.pageSize)))));
  if (query.q?.trim()) p.set('q', query.q.trim().toUpperCase().slice(0, 40));
  if (query.status) p.set('status', query.status);
  if (query.pay) p.set('pay', query.pay);
  const qs = p.toString();
  return parseApplicationsPage(await apiRequest<unknown>(`/api/my/applications${qs ? `?${qs}` : ''}`, { signal: query.signal }));
}

export type CreateApplicationInput = { serviceId: string; formData: Record<string, string>; notes?: string; idempotencyKey: string };
export type CreateApplicationResult = { trackingCode: string; requestId: string; fee?: number; identityReview?: string };
/** Submits a citizen application to the shared ACMS backend. Ownership, identity and routing are server-derived. */
export async function createApplication(input: CreateApplicationInput): Promise<CreateApplicationResult> {
  if (!/^[a-zA-Z0-9_-]{5,128}$/.test(input.serviceId)) throw new Error('شناسه خدمت معتبر نیست.');
  if (!/^[a-zA-Z0-9_-]{16,128}$/.test(input.idempotencyKey)) throw new Error('کلید ثبت درخواست معتبر نیست.');
  if (!input.formData || typeof input.formData !== 'object' || Array.isArray(input.formData) || Object.keys(input.formData).length > 100) throw new Error('اطلاعات فرم معتبر نیست.');
  const formData: Record<string, string> = {};
  for (const [key, value] of Object.entries(input.formData)) {
    if (!/^[a-zA-Z0-9_-]{1,48}$/.test(key) || typeof value !== 'string' || value.length > 2000) throw new Error('اطلاعات فرم معتبر نیست.');
    formData[key] = value;
  }
  const body: Record<string, unknown> = { serviceId: input.serviceId, formData };
  if (typeof input.notes === 'string' && input.notes.trim()) body.notes = input.notes.trim().slice(0, 1000);
  const result = await apiRequest<unknown>('/api/requests', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': input.idempotencyKey }, body: JSON.stringify(body) });
  if (!result || typeof result !== 'object') throw new Error('پاسخ ثبت درخواست معتبر نیست.');
  const r = result as Record<string, unknown>;
  if (typeof r.trackingCode !== 'string' || r.trackingCode.length < 6 || r.trackingCode.length > 40 || typeof r.requestId !== 'string' || r.requestId.length < 5 || r.requestId.length > 40) throw new Error('پاسخ ثبت درخواست معتبر نیست.');
  return { trackingCode: r.trackingCode, requestId: r.requestId, fee: typeof r.fee === 'number' && Number.isFinite(r.fee) ? r.fee : undefined, identityReview: typeof r.identityReview === 'string' ? r.identityReview : undefined };
}
