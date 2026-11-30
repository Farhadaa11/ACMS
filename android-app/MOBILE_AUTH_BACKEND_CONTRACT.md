# ACMS Android mobile authentication backend contract (v2, proposed)

This is a proposed contract for review, **not a claim that these routes exist**. Mobile login remains fail-closed until the backend implements and security reviews it. All responses are JSON with a correlation `requestId`; error bodies carry a stable `code`.

## Required routes

- `POST /api/mobile/auth/login`: accepts `{ username, password }`; CITIZEN role only. Returns `{ accessToken, refreshToken, expiresIn }` only after the existing account checks, rate limits, MFA/OTP policy, and lockout rules are satisfied. If MFA is required it returns `200 { mfaRequired: true, challengeId }` with **no tokens**.
- `POST /api/mobile/auth/mfa/verify`: accepts `{ challengeId, code }` (assumed numeric 6-8 digits; to confirm); attempt-limited; returns the token pair on success.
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
| 401 | `MFA_INVALID` / `MFA_CHALLENGE_EXPIRED` | retry code / restart login |

## Security requirements

- HTTPS only outside local development; no tokens in query strings, logs, analytics, or error messages.
- Tokens are opaque, high-entropy, distinct; access token short-lived; refresh token rotatable and revocable.
- Bind refresh tokens to a server-side session/device record; enforce reuse detection and revocation (reuse of a rotated token revokes the whole family).
- Apply IP/account/device rate limits and existing account status, lockout, OTP/MFA policies.
- Validate payloads, cap body size, use generic credential errors with uniform timing, and audit security events without secrets.
- Never return cookies as a substitute for native tokens; a request with both cookie and Bearer uses Bearer only.
- Mobile app must store tokens only in platform secure storage and fail closed on token-storage errors.

## Compatibility / implementation gate

Before enabling the routes, backend owners must confirm exact route names, schemas, status codes, MFA challenge flow, token lifetime, rotation behavior, revocation model, and rate limits. Add backend integration tests and contract fixtures. This document does not authorize the app to bypass web authentication or create a parallel weaker password flow.

## Integrated mobile security/session endpoints

- `GET /api/mobile/auth/me`: requires a mobile Bearer access token and returns a minimum citizen profile only.
- `POST /api/mobile/auth/logout-all`: revokes all mobile sessions belonging to the authenticated citizen.
- `GET /api/mobile/devices`: returns the authenticated citizen's device list; no tokens or user secrets are included.
- `DELETE /api/mobile/devices?deviceId=...`: revokes only the authenticated citizen's owned device and revokes sessions bound to that device. Unknown/unowned device IDs do not disclose ownership.
- Mobile access-token authentication and refresh additionally require the user to remain active/citizen and the device to remain owned and non-revoked.
