export interface WorkflowState {
  identityApproved: boolean;
  videoApproved: boolean;
  paymentConfirmed: boolean;
  manualReviewPending: boolean;
  malwareScanPassed: boolean;
}

export function canGenerateInvoice(state: WorkflowState): { allowed: boolean; reason?: string } {
  if (!state.malwareScanPassed) return { allowed: false, reason: 'MALWARE_SCAN_FAILED' };
  if (!state.identityApproved) return { allowed: false, reason: 'IDENTITY_NOT_APPROVED' };
  if (!state.videoApproved) return { allowed: false, reason: 'VIDEO_NOT_APPROVED' };
  if (state.manualReviewPending) return { allowed: false, reason: 'MANUAL_REVIEW_PENDING' };
  if (!state.paymentConfirmed) return { allowed: false, reason: 'PAYMENT_NOT_CONFIRMED' };
  return { allowed: true };
}
