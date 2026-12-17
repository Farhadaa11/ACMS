/**
 * Document OCR orchestration: service call -> structured extraction ->
 * confidence gating. Fail-closed at every step (unconfigured/unavailable
 * OCR never produces fields and never throws into upload routes).
 */
import { callOcrService, OcrServiceError } from './ocr-client';
import {
  extractFields,
  acceptedFields,
  type ExtractedField,
  type Readability,
} from './ocr-extract';
import type { MrzResult } from './mrz';

export type DocumentOcrStatus = 'EXTRACTED' | 'MANUAL_REQUIRED' | 'ERROR';

export interface DocumentOcrOutcome {
  status: DocumentOcrStatus;
  engine: string;
  engineVersion: string;
  ocrLang: string;
  /** all extracted fields with confidences (staff/audit detail) */
  fields: ExtractedField[];
  /** confidence-accepted fields only, legacy flat shape */
  flat: Record<string, string>;
  enhanced?: Buffer;
  readability: Readability;
  classification: { category: string; confidence: number };
  mrz?: MrzResult & { raw: string[] };
  meanConfidence: number;
  manualReview: boolean;
  quality?: { blurScore?: number; meanConfidence?: number; status?: string };
  lines: { text: string; confidence: number; bbox: { x: number; y: number; w: number; h: number } | null }[];
}

const NO_FIELDS_BASE = {
  engine: 'paddleocr',
  engineVersion: 'unknown',
  ocrLang: 'auto',
  fields: [] as ExtractedField[],
  flat: {} as Record<string, string>,
  readability: 'UNKNOWN' as Readability,
  classification: { category: 'UNKNOWN', confidence: 0 },
  meanConfidence: 0,
  manualReview: true,
  lines: [] as DocumentOcrOutcome['lines'],
};

export async function processDocumentBytes(
  bytes: Buffer,
  mime: string,
  documentType: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<DocumentOcrOutcome> {
  let svc;
  try {
    svc = await callOcrService(bytes, mime, documentType, env);
  } catch (e) {
    if (e instanceof OcrServiceError && e.kind === 'UNCONFIGURED') {
      return { ...NO_FIELDS_BASE, status: 'MANUAL_REQUIRED' };
    }
    return { ...NO_FIELDS_BASE, status: 'ERROR' };
  }

  const outcome = extractFields(svc.lines, documentType, { blurScore: svc.quality?.blurScore });
  const accepted = acceptedFields(outcome.fields, env);
  const flat: Record<string, string> = {};
  for (const f of accepted) {
    if (f.value && f.value.length <= 180) flat[f.name] = f.value;
  }
  const manual = outcome.manualReview || svc.status === 'LOW_QUALITY';
  const status: DocumentOcrStatus = !manual && accepted.length > 0 ? 'EXTRACTED' : 'MANUAL_REQUIRED';
  return {
    status,
    engine: svc.engine,
    engineVersion: svc.engineVersion,
    ocrLang: svc.ocrLang,
    fields: outcome.fields,
    flat,
    enhanced: svc.enhanced,
    readability: outcome.readability,
    classification: outcome.classification,
    mrz: outcome.mrz,
    meanConfidence: outcome.meanConfidence,
    manualReview: manual || status !== 'EXTRACTED',
    quality: svc.quality ? { blurScore: svc.quality.blurScore, meanConfidence: outcome.meanConfidence, status: svc.status } : undefined,
    lines: svc.lines.map((l) => ({ text: l.text, confidence: l.confidence, bbox: l.bbox })),
  };
}
