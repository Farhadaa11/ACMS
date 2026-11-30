/** Special identity verification workflow primitives (Mashhad consulate pilot).
 * Pure functions: API routes must still enforce auth, RBAC, persistence and audit.
 */
export const SPECIAL_IDENTITY_SERVICE_CODE = 'SPECIAL_IDENTITY_VERIFICATION';
export const MASHHAD_CONSULATE_CODE = 'AFG-MASHHAD';

export const SPECIAL_IDENTITY_STATES = [
  'DRAFT', 'UPLOADING', 'SUBMITTED', 'CANCELLED', 'UNDER_DOCUMENT_REVIEW', 'CORRECTION_REQUIRED',
  'DOCUMENTS_VERIFIED', 'READY_FOR_APPOINTMENT', 'APPOINTMENT_BOOKED',
  'PACKAGE_SENT', 'CONSULATE_RECEIVED', 'READY_FOR_ARRIVAL', 'CHECKED_IN',
  'BIOMETRIC_QUEUE', 'FINGERPRINT_PROCESSING', 'FINGERPRINT_SUCCESS',
  'FINGERPRINT_RETRY', 'NO_SHOW', 'CONSULATE_COMPLETED', 'AWAITING_FINAL_RESULT', 'CLOSED',
] as const;
export type SpecialIdentityState = typeof SPECIAL_IDENTITY_STATES[number];


const transitions: Record<SpecialIdentityState, readonly SpecialIdentityState[]> = {
  DRAFT: ['UPLOADING', 'SUBMITTED'],
  UPLOADING: ['SUBMITTED', 'DRAFT'],
  SUBMITTED: ['UNDER_DOCUMENT_REVIEW'],
  UNDER_DOCUMENT_REVIEW: ['CORRECTION_REQUIRED', 'DOCUMENTS_VERIFIED'],
  CORRECTION_REQUIRED: ['UPLOADING', 'SUBMITTED'],
  DOCUMENTS_VERIFIED: ['READY_FOR_APPOINTMENT'],
  READY_FOR_APPOINTMENT: ['APPOINTMENT_BOOKED'],
  APPOINTMENT_BOOKED: ['PACKAGE_SENT', 'CANCELLED' as SpecialIdentityState],
  PACKAGE_SENT: ['CONSULATE_RECEIVED'],
  CONSULATE_RECEIVED: ['READY_FOR_ARRIVAL'],
  READY_FOR_ARRIVAL: ['CHECKED_IN', 'NO_SHOW'],
  CHECKED_IN: ['BIOMETRIC_QUEUE'],
  BIOMETRIC_QUEUE: ['FINGERPRINT_PROCESSING'],
  FINGERPRINT_PROCESSING: ['FINGERPRINT_SUCCESS', 'FINGERPRINT_RETRY'],
  FINGERPRINT_SUCCESS: ['CONSULATE_COMPLETED'],
  FINGERPRINT_RETRY: ['BIOMETRIC_QUEUE', 'CONSULATE_COMPLETED'],
  NO_SHOW: ['READY_FOR_ARRIVAL'],
  CONSULATE_COMPLETED: ['AWAITING_FINAL_RESULT', 'CLOSED'],
  AWAITING_FINAL_RESULT: ['CLOSED'],
  CLOSED: [],
  CANCELLED: [],
};

export function canTransitionSpecialIdentity(from: SpecialIdentityState, to: SpecialIdentityState): boolean {
  return transitions[from]?.includes(to) ?? false;
}


export function assertSpecialIdentityTransition(from: SpecialIdentityState, to: SpecialIdentityState): void {
  if (!canTransitionSpecialIdentity(from, to)) throw new Error(`Invalid special-identity transition: ${from} -> ${to}`);
}


export type RequiredDocument = { code: string; title: string; required: boolean; acceptedMimeTypes?: string[]; maxSizeBytes?: number };
export type UploadedDocumentInput = { code: string; status: 'UPLOADED' | 'VERIFIED' | 'REJECTED' | 'NEEDS_CORRECTION'; mimeType?: string; sizeBytes?: number };


export const DEFAULT_SPECIAL_IDENTITY_DOCUMENTS: readonly RequiredDocument[] = [
  { code: 'IDENTITY_PROOF', title: 'مدرک هویت / تذکره', required: true, acceptedMimeTypes: ['image/jpeg', 'image/png', 'application/pdf'], maxSizeBytes: 10 * 1024 * 1024 },
  { code: 'RESIDENCE_PROOF', title: 'مدرک اقامت در ایران', required: true, acceptedMimeTypes: ['image/jpeg', 'image/png', 'application/pdf'], maxSizeBytes: 10 * 1024 * 1024 },
  { code: 'APPLICANT_PHOTO', title: 'عکس متقاضی', required: true, acceptedMimeTypes: ['image/jpeg', 'image/png'], maxSizeBytes: 5 * 1024 * 1024 },
  { code: 'SUPPORTING_DOCUMENTS', title: 'مدارک تکمیلی (طبق شرایط پرونده)', required: false, acceptedMimeTypes: ['image/jpeg', 'image/png', 'application/pdf'], maxSizeBytes: 10 * 1024 * 1024 },
];


export function getSpecialIdentityDocumentReadiness(required: readonly RequiredDocument[], uploaded: readonly UploadedDocumentInput[]) {
  const byCode = new Map(uploaded.map((doc) => [doc.code, doc]));
  const missing = required.filter((doc) => doc.required && !byCode.has(doc.code));
  const notVerified = required.filter((doc) => doc.required && byCode.get(doc.code)?.status !== 'VERIFIED');
  const invalid = required.flatMap((rule) => {
    const file = byCode.get(rule.code);
    if (!file) return [];
    const issues: string[] = [];
    if (rule.acceptedMimeTypes && file.mimeType && !rule.acceptedMimeTypes.includes(file.mimeType)) issues.push('INVALID_MIME');
    if (rule.maxSizeBytes && file.sizeBytes !== undefined && file.sizeBytes > rule.maxSizeBytes) issues.push('FILE_TOO_LARGE');
    return issues.length ? [{ code: rule.code, issues }] : [];
  });
  return { complete: missing.length === 0 && notVerified.length === 0 && invalid.length === 0, missing: missing.map((d) => d.code), pendingVerification: notVerified.map((d) => d.code), invalid };
}


export function createAppointmentReference(date: Date, suffix: string): string {
  const y = date.getFullYear().toString().slice(-2);
  const m = (date.getMonth() + 1).toString().padStart(2, '0');
  const d = date.getDate().toString().padStart(2, '0');
  const safeSuffix = suffix.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(-6);
  if (safeSuffix.length < 4) throw new Error('Appointment suffix must contain at least 4 alphanumeric characters');
  return `MSH-${y}${m}${d}-${safeSuffix}`;
}


export type AppointmentCardData = {
  applicantName: string;
  serviceName: string;
  consulateName: string;
  appointmentReference: string;
  startsAt: Date;
  secureCaseToken: string; // opaque token only; never encode PII or documents in the QR payload
};
export function makeAppointmentQrPayload(card: AppointmentCardData): string {
  if (!card.secureCaseToken || card.secureCaseToken.length < 20) throw new Error('Secure case token is required');
  return `ACMS-APPT:${card.secureCaseToken}`;
}


export function canSendMashhadPackage(input: { state: SpecialIdentityState; consulateCode: string; documentReady: boolean; appointmentReference?: string }) {
  return input.state === 'APPOINTMENT_BOOKED' && input.consulateCode === MASHHAD_CONSULATE_CODE && input.documentReady && Boolean(input.appointmentReference?.trim());
}
