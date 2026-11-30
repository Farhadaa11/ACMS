// تراکنش‌های حساس به هم‌زمانی (ظرفیت نوبت) باید Serializable باشند و در تعارض (P2034) تکرار شوند.
// در PostgreSQL با سطح پیش‌فرض READ COMMITTED، شمارش-سپس-درج می‌تواند ظرفیت را بیش از حد پر کند.
// در SQLite فقط Serializable پشتیبانی می‌شود، پس این کد در هر دو پایگاه‌داده یکسان کار می‌کند.
export const SERIALIZABLE = { isolationLevel: 'Serializable' } as const;

export function isSerializationConflict(e: unknown): boolean {
  return typeof e === 'object' && e !== null && (e as { code?: unknown }).code === 'P2034';
}

export async function withSerializableRetry<T>(
  run: () => Promise<T>,
  opts: { retries?: number; baseDelayMs?: number; sleep?: (ms: number) => Promise<void> } = {},
): Promise<T> {
  const retries = opts.retries ?? 4;
  const base = opts.baseDelayMs ?? 25;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>(r => setTimeout(r, ms)));
  for (let attempt = 0; ; attempt++) {
    try {
      return await run();
    } catch (e) {
      if (!isSerializationConflict(e) || attempt >= retries) throw e;
      await sleep(base * 2 ** attempt + Math.floor(Math.random() * base));
    }
  }
}
