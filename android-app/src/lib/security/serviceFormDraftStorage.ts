import * as SecureStore from 'expo-secure-store';
import type { ServiceFormValues } from './serviceFormValidation';

const PREFIX = 'acms.serviceDraft.v1.';
const MAX_BYTES = 12 * 1024;
const SAFE_ID = /^[a-zA-Z0-9_-]{5,128}$/;
const SAFE_KEY = /^[a-zA-Z0-9_-]{1,48}$/;
const RESERVED_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

export type StoredServiceDraft = { serviceId: string; values: ServiceFormValues; savedAt: string };

function keyFor(serviceId: string): string {
  if (!SAFE_ID.test(serviceId)) throw new Error('شناسه خدمت معتبر نیست.');
  return PREFIX + serviceId;
}
function validDraft(raw: unknown, serviceId: string): raw is StoredServiceDraft {
  if (!raw || typeof raw !== 'object') return false;
  const v = raw as Record<string, unknown>;
  if (v.serviceId !== serviceId || typeof v.savedAt !== 'string' || !Number.isFinite(Date.parse(v.savedAt)) || !v.values || typeof v.values !== 'object' || Array.isArray(v.values)) return false;
  const entries = Object.entries(v.values as Record<string, unknown>);
  if (entries.length > 40) return false;
  return entries.every(([key, value]) => SAFE_KEY.test(key) && !RESERVED_KEYS.has(key) && (typeof value === 'string' ? value.length <= 2000 : typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value) && Number.isInteger(value) && value >= 0 && value <= 999999999999)));
}
export function serializeServiceDraft(serviceId: string, values: ServiceFormValues): string {
  keyFor(serviceId);
  const draft: StoredServiceDraft = { serviceId, values, savedAt: new Date().toISOString() };
  if (!validDraft(draft, serviceId)) throw new Error('اطلاعات پیش‌نویس معتبر نیست.');
  const serialized = JSON.stringify(draft);
  if (serialized.length > MAX_BYTES) throw new Error('حجم پیش‌نویس از حد مجاز بیشتر است.');
  return serialized;
}
export function parseServiceDraft(serialized: string | null, serviceId: string): StoredServiceDraft | null {
  keyFor(serviceId);
  if (!serialized || serialized.length > MAX_BYTES) return null;
  try {
    const parsed: unknown = JSON.parse(serialized);
    if (!validDraft(parsed, serviceId)) return null;
    return parsed;
  } catch { return null; }
}
export async function saveServiceDraft(serviceId: string, values: ServiceFormValues): Promise<void> {
  await SecureStore.setItemAsync(keyFor(serviceId), serializeServiceDraft(serviceId, values), { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
}
export async function loadServiceDraft(serviceId: string): Promise<StoredServiceDraft | null> {
  return parseServiceDraft(await SecureStore.getItemAsync(keyFor(serviceId)), serviceId);
}
export async function deleteServiceDraft(serviceId: string): Promise<void> {
  await SecureStore.deleteItemAsync(keyFor(serviceId));
}
