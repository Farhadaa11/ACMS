import { readAccessToken, clearTokens } from '../auth/tokenStore';
import { safeApiPath } from './apiPathGuard.mjs';
import { classifyApiFailure } from './apiErrorHandling.mjs';
import { normalizeApiError, shouldRetry, retryDelayMs, type NormalizedApiError } from './errorModel.mjs';
import { assertApiOrigin, apiUrlForPath } from './origin';
import { refreshSession } from '../auth/mobileAuth';
import { queryCache } from '../state/cache';
import { applySecureTokenHeader, resolveRequestTimeout } from './requestPolicy.mjs';

export { assertApiOrigin, apiUrlForPath } from './origin';
export type ApiErrorPayload = { error?: string; code?: string; requestId?: string };

/** Single error type thrown by the API layer. `info` is the normalized, user-safe view (category, message, code, requestId). */
export class ACMSApiError extends Error {
  info: NormalizedApiError;
  constructor(public status: number, public payload: ApiErrorPayload) {
    super(payload.error || `Request failed (${status})`);
    this.name = 'ACMSApiError';
    this.info = normalizeApiError({ status, payload });
  }
}
/** Convert anything thrown into a user-safe normalized error (never leaks stack traces). */
export const toApiError = (e: unknown): NormalizedApiError => (e instanceof ACMSApiError ? e.info : normalizeApiError(e));

declare const __DEV__: boolean;
/** Development-only diagnostics. Logs method, path (no query string) and outcome — never headers, bodies or tokens. */
function debug(method: string, path: string, outcome: string): void {
  if (typeof __DEV__ !== 'undefined' && __DEV__) console.debug(`[acms-api] ${method} ${path.split('?')[0]} -> ${outcome}`);
}
/** Invalid/expired session: drop credentials and any cached citizen data. */
async function dropSession(): Promise<void> {
  // Clear citizen-data caches even if secure storage reports a cleanup failure.
  // The token-store error remains observable so callers cannot falsely report logout success.
  try {
    await clearTokens();
  } finally {
    queryCache.clear();
  }
}
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Combine an optional caller signal (screen unmount / user cancel) with our timeout controller. */
function linkSignal(controller: AbortController, external?: AbortSignal | null): () => void {
  if (!external) return () => {};
  if (external.aborted) { controller.abort(); return () => {}; }
  const onAbort = () => controller.abort();
  external.addEventListener('abort', onAbort, { once: true });
  return () => external.removeEventListener('abort', onAbort);
}

function baseHeaders(init: RequestInit, token: string | null): Headers {
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  headers.set('X-ACMS-Channel', 'mobile');
  applySecureTokenHeader(headers, token);
  return headers;
}

type Internal = { retried: boolean; attempt: number };

export async function apiRequest<T>(path: string, init: RequestInit = {}, timeoutMs = 15000, state: Internal | boolean = { retried: false, attempt: 0 }): Promise<T> {
  const st: Internal = typeof state === 'boolean' ? { retried: state, attempt: 0 } : state;
  assertApiOrigin();
  const endpoint = safeApiPath(path);
  const method = (init.method || 'GET').toUpperCase();
  const token = await readAccessToken();
  const headers = baseHeaders(init, token);
  const controller = new AbortController();
  const unlink = linkSignal(controller, init.signal);
  const timeout = setTimeout(() => controller.abort(), resolveRequestTimeout(timeoutMs));
  const callerAborted = () => !!init.signal?.aborted;
  try {
    const response = await fetch(apiUrlForPath(endpoint), { ...init, headers, signal: controller.signal, credentials: 'omit' });
    const contentType = response.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');
    const payload: unknown = isJson ? await response.json().catch(() => null) : null;
    if (response.status === 401) {
      // One rotation-safe refresh attempt (single-flight); only then drop the session.
      if (!st.retried && token && await refreshSession()) return apiRequest<T>(path, init, timeoutMs, { retried: true, attempt: st.attempt });
      await dropSession();
    }
    if (!response.ok) {
      const errorPayload = payload && typeof payload === 'object' ? payload as ApiErrorPayload : {};
      const err = new ACMSApiError(response.status, errorPayload);
      if (shouldRetry({ method, category: err.info.category, attempt: st.attempt })) {
        debug(method, endpoint, `retry after ${response.status}`);
        await sleep(retryDelayMs(st.attempt, response.headers.get('retry-after')));
        return apiRequest<T>(path, init, timeoutMs, { retried: st.retried, attempt: st.attempt + 1 });
      }
      debug(method, endpoint, `${response.status} ${err.info.category}`);
      throw err;
    }
    if (!isJson) throw new ACMSApiError(502, { error: undefined, code: 'INVALID_CONTENT_TYPE' });
    debug(method, endpoint, `${response.status} ok`);
    return payload as T;
  } catch (error) {
    if (error instanceof ACMSApiError) throw error;
    if (callerAborted()) throw error; // cancellation is intentional, not a failure to report
    const classified = classifyApiFailure(error);
    const err = classified.kind === 'timeout' || classified.kind === 'network'
      ? new ACMSApiError(0, { code: classified.kind === 'timeout' ? 'TIMEOUT' : 'NETWORK' })
      : null;
    if (err) {
      if (shouldRetry({ method, category: err.info.category, attempt: st.attempt })) {
        debug(method, endpoint, `retry after ${err.info.category}`);
        await sleep(retryDelayMs(st.attempt));
        return apiRequest<T>(path, init, timeoutMs, { retried: st.retried, attempt: st.attempt + 1 });
      }
      debug(method, endpoint, err.info.category);
      throw err;
    }
    throw error;
  } finally { clearTimeout(timeout); unlink(); }
}

/** Raw authorized fetch (multipart/binary): attaches the SecureStore bearer token and retries once after a token refresh. Never auto-retries (uploads are not idempotent). */
export async function authorizedFetch(path: string, init: RequestInit = {}, timeoutMs = 15000, retried = false): Promise<Response> {
  assertApiOrigin();
  const endpoint = safeApiPath(path);
  const token = await readAccessToken();
  if (!token) throw new ACMSApiError(401, { error: 'برای ادامه ابتدا وارد حساب شوید.', code: 'NOT_SIGNED_IN' });
  const headers = baseHeaders(init, token);
  const controller = new AbortController();
  const unlink = linkSignal(controller, init.signal);
  const timer = setTimeout(() => controller.abort(), resolveRequestTimeout(timeoutMs));
  try {
    const res = await fetch(apiUrlForPath(endpoint), { ...init, headers, signal: controller.signal, credentials: 'omit' });
    if (res.status === 401) {
      if (!retried && await refreshSession()) return authorizedFetch(path, init, timeoutMs, true);
      await dropSession();
    }
    debug((init.method || 'GET').toUpperCase(), endpoint, String(res.status));
    return res;
  } catch (error) {
    const c = classifyApiFailure(error);
    if (c.kind === 'timeout' || c.kind === 'network') throw new ACMSApiError(0, { code: c.kind === 'timeout' ? 'TIMEOUT' : 'NETWORK' });
    throw error;
  } finally { clearTimeout(timer); unlink(); }
}
