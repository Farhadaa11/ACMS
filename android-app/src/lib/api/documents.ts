import { assertSafeIdentifier } from '../security/validation';
import { validateDocumentUploadMetadata, validateDocumentKind, sniffImageType } from './documentUploadPolicy.mjs';
import { ACMSApiError, authorizedFetch } from './client';
import { parseDocumentsResponse } from './documentContract.mjs';

export type MobileDocumentStatus = 'uploaded' | 'under_review' | 'approved' | 'rejected' | 'missing';
export type MobileDocument = {
  id: string; originalName: string; mimeType: string; size: number; category: string;
  version: number; status: MobileDocumentStatus; reviewNote?: string | null; createdAt?: string;
};
export type DocumentChecklist = { code: string; required: boolean; status: MobileDocumentStatus };
export type DocumentsResponse = { docs: MobileDocument[]; checklist: DocumentChecklist[]; serviceTitle?: string; trackingCode?: string };
export type UploadDocumentInput = {
  requestId: string; category: 'TAZKIRA' | 'PASSPORT' | 'AMAYESH';
  file: { uri: string; name: string; size: number; type: string };
};
/** Server-side document-recognition verdict (same contract as Web). Local checks never replace it: an upload is only stored after the server accepts it, and stays PENDING for staff review. */
export type DocumentVerification = { state: string; detectedType?: string; confidence?: number };
export type UploadDocumentResult = { id: string; version: number; verification?: DocumentVerification };


const MAX_BYTES = 5 * 1024 * 1024;
function validateResponse(value: unknown): value is DocumentsResponse {
  try { parseDocumentsResponse(value); return true; } catch { return false; }
}
export async function fetchDocuments(requestId: string): Promise<DocumentsResponse> {
  const id = assertSafeIdentifier(requestId.trim());
  const response = await authorizedFetch(`/api/documents?requestId=${encodeURIComponent(id)}`);
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new ACMSApiError(response.status, asErrorPayload(payload));
  if (!validateResponse(payload)) throw new Error('ساختار پاسخ مدارک معتبر نیست.');
  return parseDocumentsResponse(payload) as DocumentsResponse;
}
export async function uploadDocument(input: UploadDocumentInput): Promise<UploadDocumentResult> {
  const requestId = assertSafeIdentifier(input.requestId.trim());
  const category = validateDocumentKind(input.category);
  validateDocumentUploadMetadata(input.file, MAX_BYTES);
  if (!input.file.uri || !/^(file|content|ph|assets-library):/.test(input.file.uri)) throw new Error('مسیر فایل محلی معتبر نیست.');
  // Verify real content type from magic bytes: a renamed PDF/HTML/ZIP must never be uploaded as an image.
  const head = await (await fetch(input.file.uri)).arrayBuffer();
  if (head.byteLength !== input.file.size || head.byteLength > MAX_BYTES) throw new Error('UPLOAD_SIZE_INVALID');
  if (sniffImageType(head) !== input.file.type.toLowerCase()) throw new Error('UPLOAD_CONTENT_MISMATCH');
  const form = new FormData();
  form.append('requestId', requestId);
  form.append('category', category);
  form.append('file', { uri: input.file.uri, name: input.file.name, type: input.file.type } as unknown as Blob);
  const response = await authorizedFetch('/api/documents', { method: 'POST', body: form }, 45000);
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new ACMSApiError(response.status, asErrorPayload(payload));
  if (!payload || typeof payload !== 'object' || typeof (payload as any).id !== 'string' || !Number.isInteger((payload as any).version)) {
    throw new Error('پاسخ ثبت مدرک معتبر نیست.');
  }
  const rawVerification = (payload as any).verification;
  const verification = rawVerification && typeof rawVerification === 'object' && typeof rawVerification.state === 'string'
    ? { state: rawVerification.state, detectedType: typeof rawVerification.detectedType === 'string' ? rawVerification.detectedType : undefined, confidence: typeof rawVerification.confidence === 'number' ? rawVerification.confidence : undefined }
    : undefined;
  return { id: (payload as any).id, version: (payload as any).version, verification };
}
function asErrorPayload(value: unknown): { error?: string; code?: string; requestId?: string } {
  if (!value || typeof value !== 'object') return {};
  const v = value as Record<string, unknown>;
  return { error: typeof v.error === 'string' ? v.error : undefined, code: typeof v.code === 'string' ? v.code : undefined, requestId: typeof v.requestId === 'string' ? v.requestId : undefined };
}
