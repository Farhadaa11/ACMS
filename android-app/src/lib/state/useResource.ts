import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { queryCache } from './cache';
import { toApiError } from '../api/client';
import type { NormalizedApiError } from '../api/errorModel.mjs';

export type ResourceState<T> = {
  /** initial: nothing yet · loading: first fetch · refreshing: data shown while refetching · error · empty/success are derived from data */
  status: 'initial' | 'loading' | 'refreshing' | 'success' | 'empty' | 'error';
  data: T | undefined; error: NormalizedApiError | null; offline: boolean; refresh: () => Promise<void>; reload: () => Promise<void>;
};
type Opts<T> = { enabled?: boolean; staleMs?: number; pollMs?: number; isEmpty?: (d: T) => boolean };

/** Cached, de-duplicated, cancellable resource. Screens never call fetch directly. */
export function useResource<T>(key: string, fetcher: () => Promise<T>, opts: Opts<T> = {}): ResourceState<T> {
  const { enabled = true, staleMs = 30_000, pollMs = 0, isEmpty } = opts;
  const fetcherRef = useRef(fetcher); fetcherRef.current = fetcher;
  const [, force] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const unsubscribe = queryCache.subscribe((k: string) => { if (k === key) force((n) => n + 1); });
    return () => { unsubscribe(); };
  }, [key]);
  const run = useCallback(async (forceFetch: boolean) => {
    setBusy(true);
    try { await queryCache.fetchKey(key, () => fetcherRef.current(), { staleMs, force: forceFetch }); } catch { /* surfaced via cache entry */ } finally { setBusy(false); }
  }, [key, staleMs]);
  useEffect(() => { if (enabled) void run(false); }, [enabled, run]);
  useEffect(() => {
    if (!enabled || pollMs <= 0) return;
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') void run(true);
    }, pollMs);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void run(true);
    });
    return () => { clearInterval(timer); subscription.remove(); };
  }, [enabled, pollMs, run]);
  const entry = queryCache.get(key) as { data?: T; error?: unknown } | undefined;
  const error = entry?.error ? toApiError(entry.error) : null;
  const data = entry?.data;
  const hasData = data !== undefined;
  let status: ResourceState<T>['status'];
  if (!enabled && !hasData) status = 'initial';
  else if (busy && hasData) status = 'refreshing';
  else if (busy || (!hasData && !error)) status = 'loading';
  else if (error && !hasData) status = 'error';
  else status = hasData && isEmpty?.(data) ? 'empty' : 'success';
  return { status, data, error, offline: error?.category === 'NETWORK_ERROR', refresh: () => run(true), reload: () => run(true) };
}
