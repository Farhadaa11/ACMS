import { z } from "zod";
export { acmsDesignTokens } from "./design";

export const ApiError = z.object({
  code: z.string(),
  message: z.string(),
  details: z.unknown().optional(),
});
export type ApiError = z.infer<typeof ApiError>;
export const ApiErrorEnvelope = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    requestId: z.string(),
    retryAfter: z.number().int().nonnegative().optional(),
  }),
});
export type ApiErrorEnvelope = z.infer<typeof ApiErrorEnvelope>;

export type ACMSHttpError = Error & {
  status: number;
  envelope?: ApiErrorEnvelope;
};

export function normalizeApiError(payload: unknown, status: number, retryAfter?: number): ApiErrorEnvelope {
  const parsed = ApiErrorEnvelope.safeParse(payload);
  if (parsed.success) return parsed.data;
  if (typeof payload === 'object' && payload !== null) {
    const legacy = payload as { code?: unknown; error?: unknown; requestId?: unknown };
    const code = typeof legacy.code === 'string' ? legacy.code : `HTTP_${status}`;
    const requestId = typeof legacy.requestId === 'string' ? legacy.requestId : 'unknown';
    const message = typeof legacy.error === 'string' ? legacy.error : 'REQUEST_FAILED';
    return { error: { code, message, requestId, retryAfter } };
  }
  return { error: { code: `HTTP_${status}`, message: 'REQUEST_FAILED', requestId: 'unknown', retryAfter } };
}

export class ACMSApiClient {
  constructor(private readonly baseUrl: string, private readonly getAccessToken: () => Promise<string | null> = async () => null) {}

  async request<T>(path: string, init: RequestInit = {}, timeoutMs = 15000): Promise<T> {
    const method = (init.method || 'GET').toUpperCase();
    const token = await this.getAccessToken();
    const headers = new Headers(init.headers);
    headers.set('Accept', 'application/json');
    if (token) headers.set('Authorization', `Bearer ${token}`);
    if (init.body && !headers.has('Content-Type') && typeof init.body === 'string') {
      headers.set('Content-Type', 'application/json');
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(`${this.baseUrl.replace(/\/$/, '')}${path}`, {
        ...init,
        method,
        headers,
        signal: controller.signal,
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        const envelope = normalizeApiError(payload, response.status, Number(response.headers.get('retry-after')) || undefined);
        const error = new Error(envelope.error.code) as ACMSHttpError;
        error.name = 'ACMSApiError';
        error.status = response.status;
        error.envelope = envelope;
        throw error;
      }
      return payload as T;
    } finally {
      clearTimeout(timeout);
    }
  }
}

export const LoginRequest = z.object({
  identifier: z.string().min(1),
  password: z.string().min(1),
});
export type LoginRequest = z.infer<typeof LoginRequest>;

export const LoginResponse = z.object({
  accessToken: z.string(),
  refreshToken: z.string().optional(),
  user: z.object({ id: z.string(), role: z.string(), sessionVersion: z.number().int() }),
});
export type LoginResponse = z.infer<typeof LoginResponse>;

export const OtpStartRequest = z.object({
  channel: z.enum(["email", "sms"]),
  identifier: z.string().min(1),
});
export type OtpStartRequest = z.infer<typeof OtpStartRequest>;

export const OtpVerifyRequest = z.object({
  identifier: z.string().min(1),
  code: z.string().length(6),
});
export type OtpVerifyRequest = z.infer<typeof OtpVerifyRequest>;

export const PasswordRecoveryStartRequest = z.object({
  identifier: z.string().min(1),
});
export type PasswordRecoveryStartRequest = z.infer<typeof PasswordRecoveryStartRequest>;

export const PasswordRecoveryVerifyRequest = z.object({
  identifier: z.string().min(1),
  code: z.string().length(6),
});
export type PasswordRecoveryVerifyRequest = z.infer<typeof PasswordRecoveryVerifyRequest>;

export const PasswordRecoveryResetRequest = z.object({
  resetToken: z.string().min(1),
  newPassword: z.string().min(8),
});
export type PasswordRecoveryResetRequest = z.infer<typeof PasswordRecoveryResetRequest>;

export const CitizenIdentity = z.object({
  id: z.string(),
  fullName: z.string(),
  nationalId: z.string().optional(),
  passportNo: z.string().optional(),
  phone: z.string().optional(),
  phoneVerifiedAt: z.string().datetime().nullable().optional(),
  email: z.string().email().optional(),
  emailVerifiedAt: z.string().datetime().nullable().optional(),
});
export type CitizenIdentity = z.infer<typeof CitizenIdentity>;

export const SessionInfo = z.object({
  sessionId: z.string(),
  device: z.string().optional(),
  createdAt: z.string().datetime(),
  lastSeenAt: z.string().datetime().optional(),
  revoked: z.boolean().default(false),
});
export type SessionInfo = z.infer<typeof SessionInfo>;

export const ConsularApplicationStatus = z.enum([
  "draft", "submitted", "in_review", "approved", "rejected", "completed",
]);
export type ConsularApplicationStatus = z.infer<typeof ConsularApplicationStatus>;

export const ConsularApplication = z.object({
  id: z.string(),
  serviceCode: z.string(),
  status: ConsularApplicationStatus,
  citizenId: z.string(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});
export type ConsularApplication = z.infer<typeof ConsularApplication>;

export const DocumentUploadRequest = z.object({
  applicationId: z.string(),
  docType: z.string(),
  fileName: z.string(),
  mimeType: z.string(),
});
export type DocumentUploadRequest = z.infer<typeof DocumentUploadRequest>;

export const DocumentUploadResponse = z.object({
  documentId: z.string(),
  url: z.string(),
  checksum: z.string().optional(),
});
export type DocumentUploadResponse = z.infer<typeof DocumentUploadResponse>;

export const FaceVerificationRequest = z.object({
  applicationId: z.string(),
  imageBase64: z.string(),
});
export type FaceVerificationRequest = z.infer<typeof FaceVerificationRequest>;

export const FaceVerificationResult = z.object({
  verified: z.boolean(),
  score: z.number().min(0).max(1).optional(),
  reason: z.string().optional(),
});
export type FaceVerificationResult = z.infer<typeof FaceVerificationResult>;

export const VoiceVerificationRequest = z.object({
  applicationId: z.string(),
  audioBase64: z.string(),
});
export type VoiceVerificationRequest = z.infer<typeof VoiceVerificationRequest>;

export const VoiceVerificationResult = z.object({
  verified: z.boolean(),
  score: z.number().min(0).max(1).optional(),
  reason: z.string().optional(),
});
export type VoiceVerificationResult = z.infer<typeof VoiceVerificationResult>;

export const PaymentStatus = z.enum(["pending", "paid", "failed", "refunded"]);
export type PaymentStatus = z.infer<typeof PaymentStatus>;

export const PaymentRecord = z.object({
  id: z.string(),
  applicationId: z.string(),
  amount: z.number(),
  currency: z.string(),
  status: PaymentStatus,
  createdAt: z.string().datetime(),
});
export type PaymentRecord = z.infer<typeof PaymentRecord>;

export const NotificationChannel = z.enum(["email", "sms", "push", "in_app"]);
export type NotificationChannel = z.infer<typeof NotificationChannel>;

export const NotificationMessage = z.object({
  id: z.string(),
  userId: z.string(),
  channel: NotificationChannel,
  title: z.string(),
  body: z.string(),
  read: z.boolean().default(false),
  createdAt: z.string().datetime(),
});
export type NotificationMessage = z.infer<typeof NotificationMessage>;

export const StandardErrorResponse = z.object({
  error: ApiError,
});
export type StandardErrorResponse = z.infer<typeof StandardErrorResponse>;
