import { getPostgresTargetIdentity } from './migration-safety-core.mjs';

export function assertAuditRechainAllowed({ targetUrl, nodeEnv, environment, approval, targetKind, sourceFrozen, backupVerified, confirmTarget }) {
  const targetIdentity = getPostgresTargetIdentity(targetUrl);
  if (nodeEnv === 'production' || environment === 'production') throw new Error('Audit rechain is forbidden in production environments.');
  if (approval !== '1') throw new Error('Set ACMS_ALLOW_AUDIT_RECHAIN=1 to authorize staging audit metadata rebuild.');
  if (targetKind !== 'disposable') throw new Error('ACMS_AUDIT_RECHAIN_TARGET must be disposable.');
  if (sourceFrozen !== '1') throw new Error('Set ACMS_AUDIT_SOURCE_FROZEN=1 after stopping all application writes.');
  if (backupVerified !== '1') throw new Error('Set ACMS_AUDIT_RECHAIN_BACKUP_VERIFIED=1 after verifying a fresh backup.');
  if (confirmTarget !== targetIdentity) throw new Error(`Set ACMS_CONFIRM_AUDIT_RECHAIN_TARGET=${targetIdentity} only after verifying the disposable staging target.`);
  return targetIdentity;
}

export function assertLegacyAuditRowsAccepted(legacyCount, acknowledgement) {
  if (legacyCount > 0 && acknowledgement !== '1') throw new Error('Set ACMS_AUDIT_LEGACY_ACCEPTED=1 after reviewing that legacy audit rows have no prior hash proof.');
  return true;
}
