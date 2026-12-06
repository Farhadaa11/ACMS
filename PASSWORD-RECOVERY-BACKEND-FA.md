# STAGE64.28 — Backend Password Recovery

## Shared architecture

Web and Expo Mobile call the same Next.js API routes and use the same `User` records, password hashes, OTP records, and `sessionVersion`. A recovery reset updates `sessionVersion` to invalidate existing web JWT sessions and revokes active mobile sessions.


## Recovery endpoints

- `POST /api/auth/password-recovery/start` — body `{ identifier, channel: "EMAIL" | "SMS" }`. The identifier is an existing username or account email; the contact destination is read only from the user record. Returns a generic message and opaque `challengeId`. It does not return a masked destination, because revealing a masked address would still enable account enumeration. The message intentionally does not confirm whether the account exists.
- `POST /api/auth/password-recovery/verify` — body `{ challengeId, code }`. Validates the OTP and returns a short-lived, single-use `resetToken`.
- `POST /api/auth/password-recovery/reset` — body `{ resetToken, password, confirmPassword }`. Enforces 10–72 characters (bcrypt's 72-byte limit) with lowercase, uppercase, digit, and special character; hashes with bcrypt cost 12; increments web session version; revokes active mobile sessions.
- `POST /api/auth/phone-verification/start` — authenticated citizen, sends an OTP to the existing account phone.
- `POST /api/auth/phone-verification/verify` — authenticated citizen verifies OTP; marks `phoneVerifiedAt`.

## Security controls

- OTP is six digits, expires after 5 minutes, maximum 5 verification attempts.
- Request limiter: 3 recovery OTPs per user per 10 minutes, 5 per identifier per 15 minutes, and 10 per IP per 15 minutes (plus verify/reset IP limits).
- OTPs and reset tokens are HMAC-SHA256 hashed using a server secret; raw OTP is never stored.
- Only active citizen accounts are eligible for citizen password recovery.
- Email recovery requires `emailVerifiedAt`.
- SMS recovery requires `phoneVerifiedAt`.
- Reset token is single-use, expires after 10 minutes.
- OTP is consumed and outstanding recovery OTPs invalidated after reset.
- Do not log OTPs, reset tokens, or full destination addresses.

## Environment

```env
PASSWORD_RECOVERY_PEPPER=<random secret, at least 32 bytes>
RESEND_API_KEY=<Resend API key>
OTP_EMAIL_FROM=<verified sender in Resend>
SMS_RECOVERY_API_URL=https://your-sms-provider.example/api/send
SMS_RECOVERY_API_TOKEN=<provider secret>
```

`PASSWORD_RECOVERY_PEPPER` can fall back to `OTP_PEPPER` for compatible installations. Email sender requires Resend configuration. The SMS adapter uses a simple server-side contract: POST JSON `{ "to": "...", "message": "..." }` with `Authorization: Bearer <token>` and considers 2xx successful; provider response may include `id`. HTTPS is required in production. Adapt this payload in the adapter if the chosen SMS provider has a different API contract.


## Phone verification

A new nullable `User.phoneVerifiedAt` column is introduced. Existing phone numbers are **not** automatically trusted or marked verified. SMS password recovery remains unavailable for existing users until their number has been verified through an authenticated flow or verified by an authorized administrator.


## Database

For PostgreSQL, apply the migration `prisma/migrations/20261201090000_user_phone_verified_at/migration.sql` using the project's standard migration workflow. For SQLite/dev, regenerate Prisma and use the project's database push process. Review schema parity before deployment.
