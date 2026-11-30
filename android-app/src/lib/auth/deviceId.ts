import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { deviceIdFromBytes, isValidDeviceId, normalizePlatform } from './deviceIdContract.mjs';

const KEY = 'acms.mobile.deviceId.v1';
const options: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };
let cached: string | null = null;

/** Stable random per-install id (128-bit). Created once, kept in SecureStore; regenerated if the stored value is malformed. */
export async function getDeviceId(): Promise<string> {
  if (cached) return cached;
  const stored = await SecureStore.getItemAsync(KEY, options).catch(() => null);
  if (isValidDeviceId(stored)) return (cached = stored);
  const fresh = deviceIdFromBytes(Crypto.getRandomBytes(16));
  await SecureStore.setItemAsync(KEY, fresh, options);
  return (cached = fresh);
}
export const getPlatform = () => normalizePlatform(Platform.OS);
export const getAppVersion = () => String(Constants.expoConfig?.version ?? '').slice(0, 20);
