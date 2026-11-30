export type ApiFailureKind = 'timeout' | 'network' | 'auth' | 'forbidden' | 'rate_limit' | 'server' | 'http' | 'unknown';
export type ClassifiedApiFailure = { kind: ApiFailureKind; code: string; message: string };
export function classifyApiFailure(error: unknown): ClassifiedApiFailure;
export function userFacingApiError(error: unknown): string;
