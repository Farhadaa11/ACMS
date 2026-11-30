export const DEVICE_ID_PATTERN: RegExp;
export function isValidDeviceId(v: unknown): v is string;
export function deviceIdFromBytes(bytes: ArrayLike<number>): string;
export function normalizePlatform(os: string): 'android' | 'ios' | 'unknown';
