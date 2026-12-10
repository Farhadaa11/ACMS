export type DocType = 'PASSPORT' | 'TAZKIRA_PAPER' | 'TAZKIRA_ELECTRONIC' | 'ID_CARD' | 'RESIDENCE' | 'PAYMENT_RECEIPT' | 'UNKNOWN';

export interface ImageQuality { score: number; issues: string[]; }

export interface PreprocessResult { derivedBytes: Buffer; quality: ImageQuality; orientation: number; }

export function assessImageQuality(bytes: Buffer): ImageQuality {
  if (bytes.length < 1000) return { score: 0.2, issues: ['LOW_RESOLUTION'] };
  return { score: 0.8, issues: [] };
}

export function preprocessImage(bytes: Buffer): PreprocessResult {
  return { derivedBytes: Buffer.from(bytes), quality: assessImageQuality(bytes), orientation: 0 };
}

export function classifyDocument(text: string): { type: DocType; confidence: number } {
  const t = text.toLowerCase();
  if (t.includes('passport')) return { type: 'PASSPORT', confidence: 0.9 };
  if (t.includes('tazkira')) return { type: 'TAZKIRA_PAPER', confidence: 0.8 };
  return { type: 'UNKNOWN', confidence: 0.1 };
}

export interface ExtractionSchema { fields: string[]; }

export const SCHEMAS: Record<DocType, ExtractionSchema> = {
  PASSPORT: { fields: ['fullName','fatherName','birthDate','documentNumber','expiryDate','mrz'] },
  TAZKIRA_PAPER: { fields: ['fullName','fatherName','birthDate','documentNumber'] },
  TAZKIRA_ELECTRONIC: { fields: ['fullName','fatherName','birthDate','documentNumber'] },
  ID_CARD: { fields: ['fullName','birthDate','documentNumber'] },
  RESIDENCE: { fields: ['fullName','expiryDate'] },
  PAYMENT_RECEIPT: { fields: ['amount','traceNumber','paymentDate'] },
  UNKNOWN: { fields: [] },
};

export function validateFields(fields: Record<string,string>): { ok: boolean; missing: string[] } {
  const missing = Object.keys(fields).filter(k => !fields[k]);
  return { ok: missing.length === 0, missing };
}
