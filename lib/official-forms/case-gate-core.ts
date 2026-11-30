// Stage 48 — دروازهٔ «پروندهٔ ناقص عبور نکند». خالص؛ در Backend (workflow-engine-core) و API فرم صدا زده می‌شود، نه فقط در UI.
import type { OfficialFormDef } from './registry';
export type GateInput = {
  def: OfficialFormDef | null;
  requiredInfoMissing: string[];                    // فیلدهای الزامیِ خالی (cleanData)
  docsMissing: string[];                            // مدارک الزامیِ بارگذاری‌نشده/ردشده (citizenMissing)
  photoSelectionValid: boolean;
  signatureState: 'MISSING' | 'VALID' | 'STALE';
  formGenerated: boolean;
  invoiceIssued: boolean;
  paymentVerified: boolean;                          // paymentStatus === 'PAID' (تأیید امور مالی)
};
export type GateCode = 'INFO_INCOMPLETE' | 'DOCS_INCOMPLETE' | 'PHOTO_MISSING' | 'SIGNATURE_MISSING' | 'SIGNATURE_STALE' | 'FORM_NOT_GENERATED' | 'INVOICE_NOT_ISSUED' | 'PAYMENT_NOT_VERIFIED';
export type GateStage = 'SUBMIT' | 'FINANCE' | 'REVIEW';
/** SUBMIT = ارسال/صدور فاکتور؛ FINANCE = تأیید مالی (پیش از آن فاکتور و رسید لازم است)؛ REVIEW = ورود به بررسی کارمند بخش (پرداخت تأییدشده لازم است). */
export function caseGate(i: GateInput, stage: GateStage): { ok: boolean; blocked: GateCode[] } {
  const b: GateCode[] = [];
  if (i.requiredInfoMissing.length) b.push('INFO_INCOMPLETE');
  if (i.docsMissing.length) b.push('DOCS_INCOMPLETE');
  if (i.def && i.def.photo === 'REQUIRED' && !i.photoSelectionValid) b.push('PHOTO_MISSING');
  if (i.def && i.def.signature === 'REQUIRED') { if (i.signatureState === 'MISSING') b.push('SIGNATURE_MISSING'); else if (i.signatureState === 'STALE') b.push('SIGNATURE_STALE'); }
  if (i.def && !i.formGenerated) b.push('FORM_NOT_GENERATED');
  if (stage !== 'SUBMIT' && !i.invoiceIssued) b.push('INVOICE_NOT_ISSUED');
  if (stage === 'REVIEW' && !i.paymentVerified) b.push('PAYMENT_NOT_VERIFIED');
  return { ok: b.length === 0, blocked: b };
}
