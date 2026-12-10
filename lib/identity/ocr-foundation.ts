export type OcrStatus = 'PENDING' | 'PROCESSING' | 'EXTRACTED' | 'MANUAL_REVIEW' | 'FAILED';

export interface OcrBoundingBox { x: number; y: number; w: number; h: number; page: number; }

export interface OcrField {
  name: string;
  value: string;
  normalized?: string;
  confidence: number;
  page?: number;
  bbox?: OcrBoundingBox;
}

export interface OcrResult {
  documentId: string;
  engine: string;
  engineVersion: string;
  status: OcrStatus;
  originalText: string;
  fields: OcrField[];
  pages: number;
  processedAt: string;
  retries: number;
  error?: string;
}

export interface OcrProvider {
  name: string;
  version: string;
  extract(bytes: Buffer, mime: string, documentType: string): Promise<OcrResult>;
}

export class ManualReviewRequiredError extends Error {}

export async function runOcrWithRetry(provider: OcrProvider, bytes: Buffer, mime: string, documentType: string, maxRetries = 2): Promise<OcrResult> {
  let last: OcrResult | null = null;
  for (let i = 0; i <= maxRetries; i++) {
    try {
      const r = await provider.extract(bytes, mime, documentType);
      if (r.status === 'EXTRACTED' || r.status === 'MANUAL_REVIEW') return r;
      last = r;
    } catch (e) {
      last = { documentId: 'unknown', engine: provider.name, engineVersion: provider.version, status: 'FAILED', originalText: '', fields: [], pages: 0, processedAt: new Date().toISOString(), retries: i, error: String(e) };
    }
  }
  return last!;
}

export function validateOcrResult(r: OcrResult): { ok: boolean; reason?: string } {
  if (r.status === 'FAILED') return { ok: false, reason: 'OCR_FAILED' };
  if (r.status === 'MANUAL_REVIEW') return { ok: false, reason: 'MANUAL_REVIEW_REQUIRED' };
  if (!r.fields.length) return { ok: false, reason: 'NO_FIELDS' };
  return { ok: true };
}
