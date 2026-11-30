/** Pure booking and consulate-package operations. Persistence/API callers must enforce atomicity. */
export type AppointmentSlot = {
  startsAt: Date;
  endsAt: Date;
  capacity: number;
  booked: number;
  enabled?: boolean;
};

export function validateAppointmentSlot(slot: AppointmentSlot, requestedAt: Date, now = new Date()) {
  const errors: string[] = [];
  if (!Number.isFinite(slot.startsAt.getTime()) || !Number.isFinite(slot.endsAt.getTime())) errors.push('INVALID_SLOT_DATE');
  if (slot.endsAt <= slot.startsAt) errors.push('INVALID_SLOT_RANGE');
  if (!Number.isFinite(requestedAt.getTime())) errors.push('INVALID_REQUESTED_DATE');
  if (requestedAt < now) errors.push('APPOINTMENT_IN_PAST');
  if (requestedAt < slot.startsAt || requestedAt >= slot.endsAt) errors.push('OUTSIDE_SLOT');
  if (slot.enabled === false) errors.push('SLOT_DISABLED');
  if (!Number.isInteger(slot.capacity) || slot.capacity < 1) errors.push('INVALID_CAPACITY');
  if (!Number.isInteger(slot.booked) || slot.booked < 0) errors.push('INVALID_BOOKED_COUNT');
  if (slot.booked >= slot.capacity) errors.push('SLOT_FULL');
  return { valid: errors.length === 0, errors };
}


export type ConsulateTransferStatus = 'QUEUED' | 'SENDING' | 'ACKNOWLEDGED' | 'RETRY' | 'FAILED';
export const CONSULATE_TRANSFER_ALLOWED: Record<ConsulateTransferStatus, readonly ConsulateTransferStatus[]> = {
  QUEUED: ['SENDING', 'FAILED'],
  SENDING: ['ACKNOWLEDGED', 'RETRY', 'FAILED'],
  ACKNOWLEDGED: [],
  RETRY: ['SENDING', 'FAILED'],
  FAILED: ['RETRY'],
};
export function canTransitionTransfer(from: ConsulateTransferStatus, to: ConsulateTransferStatus) {
  return CONSULATE_TRANSFER_ALLOWED[from]?.includes(to) ?? false;
}
export function assertTransferTransition(from: ConsulateTransferStatus, to: ConsulateTransferStatus) {
  if (!canTransitionTransfer(from, to)) throw new Error(`Invalid consulate transfer transition: ${from} -> ${to}`);
}
/** Idempotency key should be persisted and reused for every retry of this same case packet. */
export function makeConsulateTransferIdempotencyKey(caseId: string, packetVersion: number) {
  const safeCaseId = caseId.trim();
  if (!safeCaseId || !Number.isInteger(packetVersion) || packetVersion < 1) throw new Error('Valid case ID and packet version are required');
  return `ACMS-MSH-${safeCaseId}-V${packetVersion}`;
}
