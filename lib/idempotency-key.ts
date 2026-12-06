const KEY_PATTERN = /^[A-Za-z0-9_-]{16,128}$/;

export function getIdempotencyKey(storageKey: string): string {
  const saved = window.sessionStorage.getItem(storageKey);
  if (saved && KEY_PATTERN.test(saved)) return saved;
  const key = window.crypto.randomUUID();
  window.sessionStorage.setItem(storageKey, key);
  return key;
}

export function clearIdempotencyKey(storageKey: string): void {
  window.sessionStorage.removeItem(storageKey);
}
