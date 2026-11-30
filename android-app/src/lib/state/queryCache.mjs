/**
 * Tiny keyed cache with in-flight de-duplication, staleness and prefix invalidation.
 * Framework-free so it is unit-testable; React binding lives in useResource.ts.
 * No new dependency: the project has no TanStack Query and installing one is unnecessary for ~6 resources.
 */
export function createQueryCache({ now = () => Date.now() } = {}) {
  const entries = new Map(); // key -> { data, error, updatedAt, promise, version }
  const listeners = new Set();
  const emit = (key) => listeners.forEach((l) => l(key));
  const get = (key) => entries.get(key);
  function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
  /** Fetch with de-duplication: concurrent callers share one request. */
  function fetchKey(key, fetcher, { staleMs = 30_000, force = false } = {}) {
    const e = entries.get(key);
    if (e?.promise) return e.promise;
    if (!force && e && e.data !== undefined && now() - e.updatedAt < staleMs) return Promise.resolve(e.data);
    const version = (e?.version ?? 0) + 1;
    const promise = (async () => {
      try {
        const data = await fetcher();
        const cur = entries.get(key);
        if (cur && cur.version !== version) return cur.data; // invalidated/cleared meanwhile
        entries.set(key, { data, error: undefined, updatedAt: now(), promise: undefined, version });
        emit(key); return data;
      } catch (error) {
        const cur = entries.get(key);
        entries.set(key, { data: cur?.data, error, updatedAt: cur?.updatedAt ?? 0, promise: undefined, version: cur?.version ?? version });
        emit(key); throw error;
      }
    })();
    entries.set(key, { data: e?.data, error: undefined, updatedAt: e?.updatedAt ?? 0, promise, version });
    emit(key);
    return promise;
  }
  /** Mark entries whose key starts with prefix stale (kept for display while refetching). */
  function invalidate(prefix = '') {
    for (const [k, v] of entries) if (k.startsWith(prefix)) { entries.set(k, { ...v, updatedAt: 0, promise: undefined, version: v.version + 1 }); emit(k); }
  }
  /** Drop everything (logout): no data of a previous user may survive. */
  function clear() { const keys = [...entries.keys()]; entries.clear(); keys.forEach(emit); }
  return { get, fetchKey, invalidate, clear, subscribe, size: () => entries.size };
}
