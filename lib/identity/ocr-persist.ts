/**
 * Persistence helpers for OCR results: enhanced-image storage (non-fatal),
 * sealed ocrData payloads and citizen-safe summaries parsed from the
 * stored extractedData v2 envelope. Raw OCR text never leaves the server
 * except to the owning citizen and authorized reviewers.
 */
import { saveEncrypted } from '@/lib/docs';
import { sealField, openField, CTX } from '@/lib/field-crypto';
import type { ExtractedField } from './ocr-extract';
import { compareFields, comparisonToBoolean, type Comparison } from './document-compare';

export interface OcrSummary {
  readability?: string;
  engine?: string;
  engineVersion?: string;
  ocrLang?: string;
  classification?: { category: string; confidence: number };
  quality?: { blurScore?: number; meanConfidence?: number; status?: string };
  comparisons?: Comparison[];
  fields?: ExtractedField[];
  duplicateOfOtherAccount?: boolean;
  registrationCheck?: string;
}

export async function saveEnhanced(enhanced?: Buffer): Promise<string | null> {
  if (!enhanced || enhanced.length === 0 || enhanced.length > 8 * 1024 * 1024) return null;
  try {
    return await saveEncrypted(enhanced);
  } catch {
    return null;
  }
}

export function fieldOf(fields: ExtractedField[] | undefined, name: string): ExtractedField | undefined {
  return (fields || []).find((f) => f.name === name);
}

export function buildIdentityComparisons(
  fields: ExtractedField[] | undefined,
  form: { fullName?: string | null; fatherName?: string | null; grandfatherName?: string | null; documentNumber?: string | null; birthDate?: string | null },
): Comparison[] {
  const f = (name: string) => fieldOf(fields, name);
  const inputs: Parameters<typeof compareFields>[0] = [
    { field: 'fullName', labelFa: 'نام', kind: 'name', formValue: form.fullName, docValue: f('fullName')?.value, docNormalized: f('fullName')?.normalized, docConfidence: f('fullName')?.confidence },
    { field: 'fatherName', labelFa: 'نام پدر', kind: 'name', formValue: form.fatherName, docValue: f('fatherName')?.value, docNormalized: f('fatherName')?.normalized, docConfidence: f('fatherName')?.confidence },
    { field: 'documentNumber', labelFa: 'شماره مدرک', kind: 'number', formValue: form.documentNumber, docValue: f('documentNumber')?.value, docNormalized: f('documentNumber')?.normalized, docConfidence: f('documentNumber')?.confidence },
    { field: 'birthDate', labelFa: 'تاریخ تولد', kind: 'date', formValue: form.birthDate, docValue: f('birthDate')?.value, docNormalized: f('birthDate')?.normalized, docConfidence: f('birthDate')?.confidence },
  ];
  if (form.grandfatherName) {
    inputs.push({ field: 'grandfatherName', labelFa: 'نام پدرکلان', kind: 'name', formValue: form.grandfatherName, docValue: f('grandfatherName')?.value, docNormalized: f('grandfatherName')?.normalized, docConfidence: f('grandfatherName')?.confidence });
  }
  const expiry = f('expiryDate');
  if (expiry?.value) {
    inputs.push({ field: 'expiryDate', labelFa: 'تاریخ انقضا', kind: 'expiry', formValue: null, docValue: expiry.value, docNormalized: expiry.normalized, docConfidence: expiry.confidence });
  }
  return compareFields(inputs);
}

export type RegistrationCheckStatus = 'MATCHED' | 'MISMATCH' | 'MANUAL_REVIEW_REQUIRED';

/** Derive the registration-time check status from comparisons. Never an
 *  approval: MATCHED only means every compared field matched at high
 *  confidence; staff review still decides identity. */
export function registrationCheckStatus(comparisons: Comparison[]): RegistrationCheckStatus {
  if (!comparisons.length) return 'MANUAL_REVIEW_REQUIRED';
  if (comparisons.some((c) => c.result === 'MISMATCH' || c.result === 'EXPIRED')) return 'MISMATCH';
  if (comparisons.every((c) => c.result === 'MATCH')) return 'MATCHED';
  return 'MANUAL_REVIEW_REQUIRED';
}

export function matchesFromComparisons(comparisons: Comparison[]): Record<string, boolean> {
  const keyByField: Record<string, string> = {
    fullName: 'nameMatch',
    fatherName: 'fatherNameMatch',
    documentNumber: 'numberMatch',
    birthDate: 'birthDateMatch',
  };
  const out: Record<string, boolean> = {};
  for (const c of comparisons) {
    const key = keyByField[c.field];
    if (!key) continue;
    const b = comparisonToBoolean(c);
    if (b !== null) out[key] = b;
  }
  return out;
}

export function sealOcrData(payload: unknown): string {
  return sealField(JSON.stringify(payload), CTX.documentOcr);
}

export function openOcrData(sealed: string | null | undefined): Record<string, unknown> | null {
  if (!sealed) return null;
  try {
    const raw = openField(sealed, CTX.documentOcr);
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

/** Parse the v2 extractedData envelope into a citizen-safe summary (no raw field values). */
export function citizenOcrSummary(extractedData: string | null | undefined): OcrSummary {
  const summary: OcrSummary = {};
  if (!extractedData) return summary;
  let x: Record<string, unknown>;
  try {
    x = JSON.parse(extractedData);
  } catch {
    return summary;
  }
  if (typeof x.readability === 'string') summary.readability = x.readability;
  if (typeof x.engine === 'string') summary.engine = x.engine;
  if (typeof x.engineVersion === 'string') summary.engineVersion = x.engineVersion;
  if (typeof x.ocrLang === 'string') summary.ocrLang = x.ocrLang;
  if (x.classification && typeof x.classification === 'object') summary.classification = x.classification as OcrSummary['classification'];
  if (x.quality && typeof x.quality === 'object') summary.quality = x.quality as OcrSummary['quality'];
  if (Array.isArray(x.comparisons)) summary.comparisons = x.comparisons as Comparison[];
  if (x.duplicateOfOtherAccount === true) summary.duplicateOfOtherAccount = true;
  if (typeof x.registrationCheck === 'string') summary.registrationCheck = x.registrationCheck;
  return summary;
}

/** Staff version: includes extracted field values+confidences for review. */
export function staffOcrSummary(extractedData: string | null | undefined): OcrSummary {
  const summary = citizenOcrSummary(extractedData);
  if (extractedData) {
    try {
      const x = JSON.parse(extractedData) as Record<string, unknown>;
      if (Array.isArray(x.fields)) summary.fields = x.fields as ExtractedField[];
    } catch { /* keep citizen summary */ }
  }
  return summary;
}
