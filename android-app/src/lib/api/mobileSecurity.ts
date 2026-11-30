import { apiRequest } from './client';
import { clearTokens } from '../auth/tokenStore';
import { queryCache } from '../state/cache';

export type MobileMe = {
  user: { id: string; username: string; fullName: string; role: 'CITIZEN'; active: boolean };
};
export type MobileDevice = {
  id: string;
  label: string;
  platform: string;
  appVersion: string;
  firstSeenAt: string;
  lastSeenAt: string;
  revokedAt: string | null;
};
export type MobileDevicesResponse = { devices: MobileDevice[] };


export async function getMobileMe(): Promise<MobileMe> {
  return apiRequest<MobileMe>('/api/mobile/auth/me');
}
export async function listMobileDevices(): Promise<MobileDevicesResponse> {
  return apiRequest<MobileDevicesResponse>('/api/mobile/devices');
}
export async function revokeMobileDevice(deviceId: string): Promise<{ ok: true; revoked: boolean }> {
  if (!/^[A-Za-z0-9_-]{22,64}$/.test(deviceId)) throw new Error('INVALID_DEVICE_ID');
  return apiRequest<{ ok: true; revoked: boolean }>(`/api/mobile/devices?deviceId=${encodeURIComponent(deviceId)}`, { method: 'DELETE' });
}
/** Server-side revocation is required; local cleanup happens only after a successful API response. */
export async function logoutAllMobileSessions(): Promise<void> {
  await apiRequest<{ ok: true }>('/api/mobile/auth/logout-all', { method: 'POST' });
  queryCache.clear();
  await clearTokens();
}
