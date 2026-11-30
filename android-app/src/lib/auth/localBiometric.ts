import * as LocalAuthentication from 'expo-local-authentication';

export type LocalBiometricResult = { success: boolean; reason?: string };
/** Local app-lock only. Never use this result as proof of identity to the server. */
export async function authenticateForLocalUnlock(): Promise<LocalBiometricResult> {
  const hardware = await LocalAuthentication.hasHardwareAsync();
  if (!hardware) return { success: false, reason: 'HARDWARE_UNAVAILABLE' };
  const enrolled = await LocalAuthentication.isEnrolledAsync();
  if (!enrolled) return { success: false, reason: 'NO_BIOMETRIC_ENROLLMENT' };
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage: 'Unlock ACMS',
    cancelLabel: 'Cancel',
    disableDeviceFallback: false,
    biometricsSecurityLevel: 'strong',
  });
  return result.success ? { success: true } : { success: false, reason: result.error ?? 'AUTH_FAILED' };
}
