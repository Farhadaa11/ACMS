# ACMS Android mobile authentication backend contract (v2)

This contract describes the implemented mobile login/session/security routes. Responses are JSON with a correlation `requestId`; error bodies carry a stable `code`.

## Required routes

- `POST /api/mobile/auth/login`: accepts `{ username, password, deviceId, platform, deviceLabel?, appVersion? }`; CITIZEN role only. Uses the shared web credential, account-lock, temporary-password, and OTP policies. Returns `{ accessToken, refreshToken, expiresIn }` only when no OTP step is required. When an OTP is sent through the existing verified account channel, it returns `200 { mfaRequired: true, challengeId }` with **no tokens**.
- `POST /api/mobile/auth/mfa/verify`: accepts `{ challengeId, code }`; validates the mobile challenge and the existing one-time `OTPVerification` record, consumes both once, and returns tokens only after success.
- `POST /api/mobile/auth/refresh`: accepts `{ refreshToken }`; rotates refresh token and returns a new token pair and expiry. Old refresh token must become invalid atomically.
- `POST /api/mobile/auth/logout`: revokes the presented refresh token/device session server-side, idempotent. Logout must not be reported as complete if server revocation fails; local token cleanup must still be attempted.
- `POST /api/mobile/auth/logout-all`: revokes every session of the authenticated user.
- `GET /api/mobile/auth/me`: returns the authenticated user's minimum profile and permissions, never credentials or biometric templates.
- `GET|DELETE /api/mobile/devices`: list and revoke the user's devices.

## Stable error codes

| HTTP | `code` | App behavior |
|---|---|---|
| 401 | `INVALID_CREDENTIALS` | generic message (no user/password distinction) |
| 423 | `ACCOUNT_LOCKED` | locked message |
| 429 | `RATE_LIMITED` (+ `Retry-After`) | wait message |
| 403 | `ROLE_NOT_ALLOWED` | citizens-only message |
| 403 | `MFA_SETUP_REQUIRED` | configure the required account verification method |
| 503 | `MFA_DELIVERY_FAILED` | retry later; no session is issued |
| 401 | `MFA_INVALID` / `MFA_CHALLENGE_EXPIRED` | retry code / restart login |

## Security requirements

- HTTPS only outside local development; no tokens in query strings, logs, analytics, or error messages.
- Tokens are opaque, high-entropy, distinct; access token short-lived; refresh token rotatable and revocable.
- Bind refresh tokens to a server-side session/device record; enforce reuse detection and revocation (reuse of a rotated token revokes the whole family).
- Apply IP/account/device rate limits and existing account status, lockout, OTP/MFA policies.
- Validate payloads, cap body size, use generic credential errors with uniform timing, and audit security events without secrets.
- Never return cookies as a substitute for native tokens; a request with both cookie and Bearer uses Bearer only.
- Mobile app must store tokens only in platform secure storage and fail closed on token-storage errors.

## Scope and verification

The login, MFA verification, refresh, and logout routes are implemented and covered by route-level/session tests. A SQLite integration test verifies a database-backed OTP challenge, one-time consumption, and session issuance. The test seeds the OTP challenge directly; actual Rubika/email delivery and password-login challenge creation still need a configured provider test. Android registration continues to open the canonical web signup/liveness flow; the app does not bypass identity verification.

The security endpoints below have backend route handlers and route-guard contract tests. Their database behavior and end-to-end device UX have not been independently exercised by the seeded SQLite integration test. This document does not authorize a parallel or weaker password flow.

## Integrated mobile security/session endpoints

- `GET /api/mobile/auth/me`: requires a mobile Bearer access token and returns a minimum citizen profile only.
- `POST /api/mobile/auth/logout-all`: revokes all mobile sessions belonging to the authenticated citizen.
- `GET /api/mobile/devices`: returns the authenticated citizen's device list; no tokens or user secrets are included.
- `DELETE /api/mobile/devices?deviceId=...`: revokes only the authenticated citizen's owned device and revokes sessions bound to that device. Unknown/unowned device IDs do not disclose ownership.
- Mobile access-token authentication and refresh additionally require the user to remain active/citizen and the device to remain owned and non-revoked.
