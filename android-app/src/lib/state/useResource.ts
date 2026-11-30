import { useCallback, useEffect, useRef, useState } from 'react';
import { queryCache } from './cache';
import { toApiError } from '../api/client';
import type { NormalizedApiError } from '../api/errorModel.mjs';

export type ResourceState<T> = {
  /** initial: nothing yet · loading: first fetch · refreshing: data shown while refetching · error · empty/success are derived from data */
  status: 'initial' | 'loading' | 'refreshing' | 'success' | 'empty' | 'error';
  data: T | undefined; error: NormalizedApiError | null; offline: boolean; refresh: () => Promise<void>; reload: () => Promise<void>;
};
type Opts<T> = { enabled?: boolean; staleMs?: number; isEmpty?: (d: T) => boolean };

/** Cached, de-duplicated, cancellable resource. Screens never call fetch directly. */
export function useResource<T>(key: string, fetcher: () => Promise<T>, opts: Opts<T> = {}): ResourceState<T> {
  const { enabled = true, staleMs = 30_000, isEmpty } = opts;
  const fetcherRef = useRef(fetcher); fetcherRef.current = fetcher;
  const [, force] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => queryCache.subscribe((k) => { if (k === key) force((n) => n + 1); }), [key]);
  const run = useCallback(async (forceFetch: boolean) => {
    setBusy(true);
    try { await queryCache.fetchKey(key, () => fetcherRef.current(), { staleMs, force: forceFetch }); } catch { /* surfaced via cache entry */ } finally { setBusy(false); }
  }, [key, staleMs]);
  useEffect(() => { if (enabled) void run(false); }, [enabled, run]);
  const entry = queryCache.get<T>(key);
  const error = entry?.error ? toApiError(entry.error) : null;
  const hasData = entry?.data !== undefined;
  let status: ResourceState<T>['status'];
  if (!enabled && !hasData) status = 'initial';
  else if (busy && hasData) status = 'refreshing';
  else if (busy || (!hasData && !error)) status = 'loading';
  else if (error && !hasData) status = 'error';
  else status = hasData && isEmpty?.(entry!.data as T) ? 'empty' : 'success';
  return { status, data: entry?.data, error, offline: error?.category === 'NETWORK_ERROR', refresh: () => run(true), reload: () => run(true) };
}
