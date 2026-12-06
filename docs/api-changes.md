# API Contract Changes

## Status

Phase 1 adds a versioned contract and shared TypeScript client without changing existing route behavior.

## Existing route to contract mapping

| Existing route | Contract route | Compatibility |
|---|---|---|
| `POST /api/auth/login` | `POST /v1/auth/login` | Existing path retained; new v1 adapter may proxy it |
| `POST /api/auth/mfa/verify` | `POST /v1/auth/mfa/verify` | Existing path retained |
| `POST /api/mobile/auth/refresh` | `POST /v1/auth/refresh` | Existing path retained |
| `POST /api/mobile/auth/logout` | `POST /v1/auth/logout` | Existing path retained |
| `GET /api/mobile/devices` | `GET /v1/auth/sessions` | Same session concept; field mapping pending |
| `DELETE /api/mobile/devices?deviceId=...` | `DELETE /v1/auth/sessions/:id` | No existing contract change; adapter required |
| `POST /api/mobile/auth/logout-all` | `DELETE /v1/auth/sessions` | Existing POST retained; v1 DELETE added as new endpoint |
| `POST /api/auth/register` | `POST /v1/auth/register` | Existing route currently requires face challenge and no email verification |
| `POST /api/auth/password-recovery/start` | `POST /v1/auth/password-recovery/start` | Existing route retained |
| `POST /api/auth/password-recovery/verify` | `POST /v1/auth/password-recovery/verify` | Existing route retained |
| `POST /api/auth/password-recovery/reset` | `POST /v1/auth/password-recovery/reset` | Existing route retained |
| `GET /api/services` | `GET /v1/services` | Existing route retained |
| `POST /api/requests` | `POST /v1/requests` | Existing route retained |
| `GET /api/track` | `GET /v1/requests/:id` | Field mapping and public/auth distinction pending |
| `GET /api/appointments` | `GET /v1/appointments` | Existing route retained |
| `POST /api/pay` | `POST /v1/payments` | Existing route retained; no route replacement |
| `POST /api/documents` | `POST /v1/documents` | Existing route retained |
| `POST /api/auth/face/challenge`, `/step`, `/verify` | `/v1/biometric/challenges/*` | Legacy routes retained; semantics are not a drop-in API rename |

## Standardized error envelope

The target shape is:

```json
{
  "error": {
    "code": "string",
    "message": "string",
    "requestId": "string",
    "retryAfter": 0
  }
}
```

Existing `{ "error": "text", "fields": ... }` and mobile route response shapes remain backward-compatible. The shared client normalizes both legacy and target responses. Text returned by the server is not a trusted i18n key and must not bypass client translation.
