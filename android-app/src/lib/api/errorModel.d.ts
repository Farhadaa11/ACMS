export declare const ERROR_CATEGORY: Readonly<Record<'NETWORK_ERROR'|'TIMEOUT'|'AUTHENTICATION_ERROR'|'AUTHORIZATION_ERROR'|'VALIDATION_ERROR'|'NOT_FOUND'|'RATE_LIMITED'|'SERVER_ERROR'|'FILE_UPLOAD_ERROR'|'UNKNOWN_ERROR', string>>;
export type ErrorCategory = keyof typeof ERROR_CATEGORY;
export type NormalizedApiError = { category: ErrorCategory; code: string; status: number; message: string; requestId?: string; retryable: boolean };
export declare function categoryForStatus(status: number): ErrorCategory;
export declare function isSafeServerMessage(text: unknown): boolean;
export declare function normalizeApiError(error: unknown): NormalizedApiError;
export declare function userMessage(error: unknown): string;
export declare function shouldRetry(i: { method?: string; category: string; attempt: number; maxRetries?: number }): boolean;
export declare function retryDelayMs(attempt: number, retryAfterHeader?: string | null): number;
