import * as SecureStore from 'expo-secure-store';
import { validateTokenPair } from './tokenContract.mjs';

const ACCESS_KEY = 'acms.mobile.access.v1';
const REFRESH_KEY = 'acms.mobile.refresh.v1';
const options: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};
export const readAccessToken = () => SecureStore.getItemAsync(ACCESS_KEY, options);
export const readRefreshToken = () => SecureStore.getItemAsync(REFRESH_KEY, options);
/** Save pair fail-closed: remove both if either write fails. */
export async function saveTokens(access: string, refresh: string): Promise<void> {
  const validation = validateTokenPair(access, refresh);
  if (!validation.ok) throw new Error(`INVALID_TOKEN_PAIR:${validation.code}`);
  try {
    await SecureStore.setItemAsync(ACCESS_KEY, access, options);
    await SecureStore.setItemAsync(REFRESH_KEY, refresh, options);
  } catch (error) {
    await clearTokens();
    throw error;
  }
}
export async function clearTokens(): Promise<void> {
  const results = await Promise.allSettled([
    SecureStore.deleteItemAsync(ACCESS_KEY, options),
    SecureStore.deleteItemAsync(REFRESH_KEY, options),
  ]);
  const failures = results.filter((result): result is PromiseRejectedResult => result.status === 'rejected');
  if (failures.length) {
    // Fail closed: caller must not report logout as successful if secure storage cleanup failed.
    throw new Error('SECURE_TOKEN_DELETE_FAILED');
  }
}
