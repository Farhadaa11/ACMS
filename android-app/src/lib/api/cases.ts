import { apiRequest } from './client';
import { assertSafeIdentifier } from '../security/validation';
import { parseCaseProgress, safeDocumentPath } from './caseProgressContract.mjs';
export type CaseProgress = {
  trackingCode: string; serviceTitle: string; status?: string; paymentStatus?: string;
  missingDocs?: Array<{category:string;label:string;state:string}>; canProceedToPayment?:boolean;
  events?: Array<{status:string;createdAt:string}>;
  pdfs?: Array<{key:string;label:string;href:string}>;
};
export async function fetchCaseProgress(requestId: string): Promise<CaseProgress> {
  let id: string;
  try { id = assertSafeIdentifier(requestId.trim()); } catch { throw new Error('شناسه پرونده نامعتبر است.'); }
  const result = await apiRequest<unknown>(`/api/requests/progress?id=${encodeURIComponent(id)}`);
  return parseCaseProgress(result);
}
export { safeDocumentPath };
