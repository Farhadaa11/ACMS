# ACMS Mobile API Integration — Stage 64.6


## Integrated into the main Next.js application

- `app/api/mobile/health/route.ts`
- `app/api/mobile/auth/login/route.ts`
- `app/api/mobile/auth/mfa/verify/route.ts`
- `app/api/mobile/auth/refresh/route.ts`
- `app/api/mobile/auth/logout/route.ts`
- `lib/mobile/*` (mobile session, challenge, request parsing, Prisma adapters, route adapter)

The mobile persistence models and migration already exist in `prisma/schema.prisma` and `prisma/migrations/20261130100000_mobile_auth/`.

## Security status

Mobile login credential and MFA adapters in `lib/mobile/deps.ts` intentionally fail closed. Do not treat login as production-ready. The mobile bearer bridge in `lib/auth.ts` is gated to `x-acms-channel: mobile`, a valid bearer token, active users, and `CITIZEN` role. A final integration must connect mobile credential checks to shared web account/password/lock/temp-password policy and implement factor continuations without bypassing Rubika OTP or face policy.

## Test status

No test suite, build, Prisma generation, or runtime smoke test was executed in this stage. Per project direction, run comprehensive tests after integration is complete. Environment dependencies may be unavailable.
