// Stage 48 — حالت فرم رسمی روی formData درخواست (کلیدهای رزرو با پیشوند «__»؛ cleanData فقط کلیدهای طرح خدمت را نگه می‌دارد، پس کاربر نمی‌تواند از مسیر عادی آن‌ها را جعل کند).
import { formFingerprint, parseSignatureRecord, signatureState, type SignatureRecord, type SignatureState } from './signature-core';
import { photoSelectionValid, type PhotoSelection } from './photo-core';
import { caseGate, type GateCode, type GateStage } from './case-gate-core';
import { formDefFor as officialFormFor } from './registry';

export const RESERVED = { photo: '__photo', sig: '__sig', rows: '__rows', form: '__form' } as const;
export const MAX_ROWS_PER_TABLE = 50, MAX_CELL_LEN = 120;
export type Rows = Record<string, Record<string, string>[]>;
export type FormMarker = { fingerprint: string; generatedAt: string; documentId: string; language: 'dari' | 'english' | 'pashto'; sha256: string };

export function parseFormData(json: string | null | undefined): Record<string, unknown> {
  try { const o = JSON.parse(json || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch { return {}; }
}
const asObj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
export function readPhotoSelection(fd: Record<string, unknown>): PhotoSelection | null {
  const o = asObj(fd[RESERVED.photo]); if (!o) return null;
  const c = asObj(o.crop);
  if (typeof o.documentId !== 'string' || !Number.isInteger(o.version) || typeof o.sha256 !== 'string' || typeof o.confirmedAt !== 'string' || !c) return null;
  return { documentId: o.documentId, version: o.version as number, sha256: o.sha256, confirmedAt: o.confirmedAt, crop: { x: Number(c.x), y: Number(c.y), w: Number(c.w), h: Number(c.h) } };
}
export const readSignature = (fd: Record<string, unknown>): SignatureRecord | null => parseSignatureRecord(fd[RESERVED.sig]);
export function readFormMarker(fd: Record<string, unknown>): FormMarker | null {
  const o = asObj(fd[RESERVED.form]);
  if (!o || typeof o.fingerprint !== 'string' || typeof o.generatedAt !== 'string' || typeof o.documentId !== 'string' || typeof o.sha256 !== 'string' || !['dari', 'english', 'pashto'].includes(String(o.language))) return null;
  return { fingerprint: o.fingerprint, generatedAt: o.generatedAt, documentId: o.documentId, language: o.language as FormMarker['language'], sha256: o.sha256 };
}
/** ردیف‌های جدول چندردیفی فقط با کلیدهای ستون‌های همان فرم، سقف ردیف و طول سلول پذیرفته می‌شوند؛ هیچ ردیفی بی‌صدا حذف نمی‌شود (اگر از سقف بیشتر بود خطا). */
export function sanitizeRows(raw: unknown, allowed: Record<string, string[]>): Rows {
  const out: Rows = {}; const o = asObj(raw); if (!o) throw new Error('ROWS_INVALID');
  for (const [table, list] of Object.entries(o)) {
    const cols = allowed[table]; if (!cols) throw new Error('ROWS_UNKNOWN_TABLE');
    if (!Array.isArray(list) || list.length > MAX_ROWS_PER_TABLE) throw new Error('ROWS_TOO_MANY');
    out[table] = list.map(r => { const ro = asObj(r); if (!ro) throw new Error('ROWS_INVALID'); const row: Record<string, string> = {};
      for (const c of cols) { const v = ro[c]; if (v !== undefined && v !== null) { const s = String(v).replace(/[\u0000-\u001F]/g, ' ').trim(); if (s.length > MAX_CELL_LEN) throw new Error('ROWS_CELL_LONG'); if (s) row[c] = s; } }
      return row; }).filter(r => Object.keys(r).length > 0);
  }
  return out;
}
export function readRows(fd: Record<string, unknown>): Rows {
  const o = asObj(fd[RESERVED.rows]); const out: Rows = {}; if (!o) return out;
  for (const [t, l] of Object.entries(o)) if (Array.isArray(l)) out[t] = l.slice(0, MAX_ROWS_PER_TABLE).map(r => { const ro = asObj(r) ?? {}; const row: Record<string, string> = {}; for (const [k, v] of Object.entries(ro)) if (typeof v === 'string') row[k] = v; return row; });
  return out;
}

export type DocLite = { id: string; category: string; status: string; version: number; sha256?: string | null; scan?: string | null };
export type OfficialProfileContext = {
  fatherName?: string | null; nationality?: string | null; residenceCountry?: string | null; residenceCity?: string | null;
  address?: string | null; postalCode?: string | null; dateOfBirth?: Date | string | null; gender?: string | null;
  identityDocumentType?: string | null; identityDocumentNumber?: string | null; passportNumber?: string | null;
};
export type EvalInput = { serviceCode: string; requestId: string; applicantName: string; formDataJson: string | null | undefined; docs: DocLite[]; context?: Record<string, unknown> };

/** Values printed from the request/profile but stored outside formData must also invalidate an old signature/PDF when changed. */
export function officialFingerprintContext(input: {
  phone?: string | null; nationalId?: string | null; trackingCode?: string | null; createdAt?: Date | string | null;
  consulateId?: string | null; profile?: OfficialProfileContext | null;
}): Record<string, unknown> {
  const p = input.profile ?? {};
  const date = (v: Date | string | null | undefined) => v instanceof Date ? v.toISOString() : v ?? null;
  return {
    phone: input.phone ?? null,
    nationalId: input.nationalId ?? null,
    trackingCode: input.trackingCode ?? null,
    createdAt: date(input.createdAt),
    consulateId: input.consulateId ?? null,
    profile: {
      fatherName: p.fatherName ?? null, nationality: p.nationality ?? null,
      residenceCountry: p.residenceCountry ?? null, residenceCity: p.residenceCity ?? null,
      address: p.address ?? null, postalCode: p.postalCode ?? null,
      dateOfBirth: date(p.dateOfBirth), gender: p.gender ?? null,
      identityDocumentType: p.identityDocumentType ?? null,
      identityDocumentNumber: p.identityDocumentNumber ?? null,
      passportNumber: p.passportNumber ?? null,
    },
  };
}
export type EvalOut = { hasForm: boolean; fingerprint: string; photoOk: boolean; signature: SignatureState; formGenerated: boolean; fd: Record<string, unknown> };
export function evaluateOfficial(i: EvalInput): EvalOut {
  const def = officialFormFor(i.serviceCode); const fd = parseFormData(i.formDataJson);
  const rows = readRows(fd);
  const photoSelection = readPhotoSelection(fd);
  const photoFingerprint = photoSelection ? { documentId: photoSelection.documentId, version: photoSelection.version, sha256: photoSelection.sha256, crop: photoSelection.crop } : null;
  const fingerprint = formFingerprint({ requestId: i.requestId, serviceCode: i.serviceCode, applicantName: i.applicantName, values: fd as Record<string, unknown>, rows, context: i.context, photo: photoFingerprint });
  const photos = i.docs.filter(d => d.category === 'PHOTO' && d.scan !== 'INFECTED').sort((a, b) => b.version - a.version);
  const photoOk = photoSelectionValid(photoSelection, photos[0] ?? null);
  const signature = signatureState(readSignature(fd), { requestId: i.requestId, fingerprint });
  const mk = readFormMarker(fd);
  const pdf = mk ? i.docs.find(d => d.id === mk.documentId && d.category === 'SIGNED_FORM' && d.scan !== 'INFECTED' && d.status !== 'REJECTED' && d.status !== 'NEEDS_CORRECTION') : null;
  return { hasForm: !!def, fingerprint, photoOk, signature, formGenerated: !!mk && !!pdf && mk.fingerprint === fingerprint && (!pdf.sha256 || pdf.sha256 === mk.sha256) && signature === 'VALID', fd };
}
/** موانع «فرم رسمی» برای عبور پرونده (اطلاعات/مدارک/فاکتور/پرداخت جای دیگر کنترل می‌شوند). خدمتِ بدون فرم رسمی ⇒ مانعی نیست. */
export function officialBlockers(i: EvalInput, stage: GateStage = 'SUBMIT'): GateCode[] {
  const def = officialFormFor(i.serviceCode); if (!def) return [];
  const e = evaluateOfficial(i);
  return caseGate({ def, requiredInfoMissing: [], docsMissing: [], photoSelectionValid: e.photoOk, signatureState: e.signature, formGenerated: e.formGenerated, invoiceIssued: true, paymentVerified: true }, stage).blocked;
}
