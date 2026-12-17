import { processDocumentBytes } from './document-ocr';
import { extractFields, acceptedFields, type ExtractedField, type Readability } from './ocr-extract';
import { ocrConfigured, callOcrService, OcrServiceError } from './ocr-client';
import { expiryStatus } from './mrz';

/**
 * Legacy OCR entry points (unchanged public contract), now backed by the
 * private PaddleOCR service pipeline (lib/identity/document-ocr.ts).
 * Without ACMS_OCR_URL nothing is sent anywhere and callers fall back to
 * manual review. Optional extras (fields/enhanced/readability) are additive.
 */
export interface IdentityOcrResult {
  status: string; // EXTRACTED | MANUAL_REQUIRED | ERROR
  data: Record<string, string>;
  fields?: ExtractedField[];
  enhanced?: Buffer;
  readability?: Readability;
  classification?: { category: string; confidence: number };
  engine?: string;
  engineVersion?: string;
  ocrLang?: string;
  quality?: { blurScore?: number; meanConfidence?: number; status?: string };
}

const ALLOWED = ['fullName', 'fatherName', 'documentNumber', 'birthDate', 'nationality', 'expiryDate', 'issuingCountry', 'mrz', 'paymentDate', 'amount', 'amountCurrency', 'traceNumber', 'bankName'] as const;

export async function extractIdentityText(bytes: Buffer, mime: string, documentType: string): Promise<IdentityOcrResult> {
  const out = await processDocumentBytes(bytes, mime, documentType);
  const data: Record<string, string> = {};
  for (const key of ALLOWED) {
    const v = out.flat[key];
    if (typeof v === 'string' && v.trim().length && v.length <= 180) data[key] = v.trim();
  }
  // Passport MRZ: check digits and expiry are evaluated in the extractor;
  // the result is staff guidance only — final trust stays with human review.
  if (documentType.toUpperCase().includes('PASSPORT') && out.mrz) {
    data.mrz = out.mrz.raw.join('\n').slice(0, 180);
    data.mrzValid = out.mrz.ok ? '1' : '0';
    if (!out.mrz.ok) data.mrzErrors = out.mrz.errors.join(',').slice(0, 180);
    else {
      if (out.mrz.docNumber && !data.documentNumber) data.documentNumber = out.mrz.docNumber;
      if (out.mrz.birthDate && !data.birthDate) data.birthDate = out.mrz.birthDate;
      if (out.mrz.expiryDate) {
        data.expiryDate = out.mrz.expiryDate;
        data.expiry = expiryStatus(out.mrz.expiryDate);
      }
      if (out.mrz.issuingCountry) data.issuingCountry = out.mrz.issuingCountry;
    }
  }
  return {
    status: out.status,
    data,
    fields: out.fields,
    enhanced: out.enhanced,
    readability: out.readability,
    classification: out.classification,
    engine: out.engine,
    engineVersion: out.engineVersion,
    ocrLang: out.ocrLang,
    quality: out.quality,
  };
}

/** OCR of a payment receipt; sent only to the configured internal ACMS_OCR_URL. */
export async function extractPaymentReceiptText(bytes: Buffer, mime: string): Promise<IdentityOcrResult> {
  if (!ocrConfigured()) return { status: 'MANUAL_REQUIRED', data: {} };
  let svc;
  try {
    svc = await callOcrService(bytes, mime, 'PAYMENT_RECEIPT');
  } catch (e) {
    if (e instanceof OcrServiceError && e.kind === 'UNCONFIGURED') return { status: 'MANUAL_REQUIRED', data: {} };
    return { status: 'ERROR', data: {} };
  }
  const outcome = extractFields(svc.lines, 'PAYMENT_RECEIPT', { blurScore: svc.quality?.blurScore });
  const accepted = acceptedFields(outcome.fields);
  const data: Record<string, string> = {};
  for (const f of accepted) {
    if (f.value && f.value.length <= 180) data[f.name] = f.value;
  }
  const hasCore = ['paymentDate', 'amount', 'traceNumber', 'bankName'].some((k) => !!data[k]);
  return {
    status: hasCore ? 'EXTRACTED' : 'MANUAL_REQUIRED',
    data,
    fields: outcome.fields,
    enhanced: svc.enhanced,
    readability: outcome.readability,
    classification: outcome.classification,
    engine: svc.engine,
    engineVersion: svc.engineVersion,
    ocrLang: svc.ocrLang,
    quality: svc.quality ? { blurScore: svc.quality.blurScore, meanConfidence: outcome.meanConfidence, status: svc.status } : undefined,
  };
}
