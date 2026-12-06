# ACMS API Security Matrix

Total Routes: 135+
Generated: 2026-12-05
Status: In Progress

## Legend

| Column | Description |
|--------|-------------|
| Path | API route path |
| Methods | HTTP methods supported |
| Auth | Session (cookie/bearer) or Public |
| Roles | Authorized roles |
| Perm | Required permission |
| Ownership | Record-level ownership check |
| Consulate | Consulate-scoped access |
| CSRF | CSRF protected |
| RateLimit | Rate limiting applied |
| InputVal | Zod/schema input validation |
| OutputVal | Output sanitization |
| Audit | Audit logging |
| Idempotent | Idempotency key support |
| Tests | Test coverage |

---

## Authentication Routes (Public/Session)

| Path | Methods | Auth | Roles | Perm | Ownership | Consulate | CSRF | RateLimit | InputVal | OutputVal | Audit | Idempotent | Tests |
|------|---------|------|-------|------|-----------|-----------|------|-----------|----------|-----------|-------|------------|-------|
| /api/auth/login | POST | Public | — | — | N/A | N/A | Yes | Per IP+user | Zod | Generic errors | Yes (security event) | No | Yes |
| /api/auth/logout | POST | Session | Any | — | Self | N/A | Yes | Per user | Zod | — | Yes | No | Yes |
| /api/auth/register | POST | Public | — | — | N/A | N/A | Yes | Per IP | Zod | — | Yes | No | Yes |
| /api/auth/email/verify | GET | Session | Any | — | Self | N/A | Yes | — | — | — | Yes | No | Partial |
| /api/auth/email/resend | POST | Session | Any | — | Self | N/A | Yes | Per user | — | — | Yes | No | Partial |
| /api/auth/phone-verification/start | POST | Session | Any | — | Self | N/A | Yes | Per user | — | — | Yes | No | Partial |
| /api/auth/phone-verification/verify | POST | Session | Any | — | Self | N/A | Yes | Per user | — | — | Yes | No | Partial |
| /api/auth/password-recovery/start | POST | Public | — | — | N/A | N/A | Yes | Per IP | — | — | Yes | No | Partial |
| /api/auth/password-recovery/verify | POST | Public | — | — | N/A | N/A | Yes | Per IP | — | — | Yes | No | Partial |
| /api/auth/password-recovery/reset | POST | Public | — | — | N/A | N/A | Yes | Per IP | — | — | Yes | No | Partial |
| /api/auth/otp/verify | POST | Session | Any | — | Self | N/A | Yes | Per user | — | — | Yes | No | Partial |
| /api/auth/mfa/enroll | POST | Session | Staff | — | Self | N/A | Yes | Per user | Zod | — | Yes | No | Partial |
| /api/auth/mfa/verify | POST | Session | Staff | — | Self | N/A | Yes | Per user | Zod | — | Yes | No | Partial |
| /api/auth/face/challenge | POST | Session | Any | — | Self | N/A | Yes | Per user | — | — | Yes | No | Partial |
| /api/auth/face/step | POST | Session | Any | — | Self | N/A | Yes | Per user | — | — | Yes | No | Partial |
| /api/auth/face/verify | POST | Session | Any | — | Self | N/A | Yes | Per user | — | — | Yes | No | Partial |
| /api/auth/face/defer | POST | Session | Any | — | Self | N/A | Yes | Per user | — | — | Yes | No | Partial |

## Account Management

| Path | Methods | Auth | Roles | Perm | Ownership | Consulate | CSRF | RateLimit | InputVal | OutputVal | Audit | Idempotent | Tests |
|------|---------|------|-------|------|-----------|-----------|------|-----------|----------|-----------|-------|------------|-------|
| /api/account | GET | Session | Any | — | Self | Self | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/account/password | POST | Session | Any | — | Self | N/A | Yes | Per user | Zod | — | Yes | No | Partial |
| /api/account/mfa/disable | POST | Session | Any | — | Self | N/A | Yes | Per user | Zod | — | Yes | No | Partial |
| /api/account/household | GET | Session | Any | — | Self | Self | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/account/biometric | GET | Session | Any | — | Self | N/A | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/account/identity-docs | GET | Session | Any | — | Self | N/A | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/account/identity-docs/[id] | GET/DELETE | Session | Any | — | Self | N/A | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/account/family | GET/POST | Session | Any | — | Self | Self | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/account/family/[id] | GET/PUT/DELETE | Session | Any | — | Self | Self | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/account/family/[id]/photo | GET | Session | Any | — | Self | N/A | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/account/family/[id]/documents | GET | Session | Any | — | Self | Self | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/account/family/[id]/documents/[docId] | GET/DELETE | Session | Any | — | Self | Self | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/account/family/[id]/biometric | GET | Session | Any | — | Self | N/A | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/account/family/[id]/face/challenge | POST | Session | Any | — | Self | N/A | Yes | Per user | — | — | Yes | No | Partial |
| /api/account/family/[id]/face/step | POST | Session | Any | — | Self | N/A | Yes | Per user | — | — | Yes | No | Partial |
| /api/account/family/[id]/face/verify | POST | Session | Any | — | Self | N/A | Yes | Per user | — | — | Yes | No | Partial |

## Mobile API

| Path | Methods | Auth | Roles | Perm | Ownership | Consulate | CSRF | RateLimit | InputVal | OutputVal | Audit | Idempotent | Tests |
|------|---------|------|-------|------|-----------|-----------|------|-----------|----------|-----------|-------|------------|-------|
| /api/mobile/auth/login | POST | Public | — | — | N/A | N/A | Yes | Per IP+device | Zod | Generic errors | Yes | No | Yes |
| /api/mobile/auth/refresh | POST | Session | Any | — | Self | N/A | Yes | Per device | Zod | — | Yes | No | Yes |
| /api/mobile/auth/logout | POST | Session | Any | — | Self | N/A | Yes | Per device | — | — | Yes | No | Yes |
| /api/mobile/auth/logout-all | POST | Session | Any | — | Self | N/A | Yes | Per device | — | — | Yes | No | Yes |
| /api/mobile/auth/me | GET | Session | Any | — | Self | N/A | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/mobile/auth/mfa/verify | POST | Session | Any | — | Self | N/A | Yes | Per device | Zod | — | Yes | No | Partial |
| /api/mobile/auth/face-complete | POST | Session | Any | — | Self | N/A | Yes | Per device | — | — | Yes | No | Partial |
| /api/mobile/devices | GET | Session | Any | — | Self | N/A | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/mobile/messages | GET | Session | Any | — | Self | Self | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/mobile/health | GET | Public | — | — | N/A | N/A | No | Per IP | — | — | No | No | Partial |

## Document Management

| Path | Methods | Auth | Roles | Perm | Ownership | Consulate | CSRF | RateLimit | InputVal | OutputVal | Audit | Idempotent | Tests |
|------|---------|------|-------|------|-----------|-----------|------|-----------|----------|-----------|-------|------------|-------|
| /api/documents | GET/POST | Session | Any | — | accessibleRequest | Yes | Yes | Per user | upload-guard | Strip secrets | Yes | No | Partial |
| /api/documents/[id] | GET/DELETE | Session | Any | — | accessibleRequestForDocs | Yes | Yes | Per user | — | Strip secrets | Yes | No | Partial |

## Payments

| Path | Methods | Auth | Roles | Perm | Ownership | Consulate | CSRF | RateLimit | InputVal | OutputVal | Audit | Idempotent | Tests |
|------|---------|------|-------|------|-----------|-----------|------|-----------|----------|-----------|-------|------------|-------|
| /api/pay | GET/POST | Session (optional) | Any | — | canActOnRequest | N/A | Yes | Per user | Zod | — | Yes | No | Partial |
| /api/pay/manual | POST | Session | Any | — | canActOnRequest | N/A | Yes | Per user | Zod | — | Yes | No | Partial |
| /api/pay/callback | GET/POST | Gateway signature | — | — | N/A | N/A | No | Per gateway | — | — | Yes | Yes | Partial |

## Staff Review

| Path | Methods | Auth | Roles | Perm | Ownership | Consulate | CSRF | RateLimit | InputVal | OutputVal | Audit | Idempotent | Tests |
|------|---------|------|-------|------|-----------|-----------|------|-----------|----------|-----------|-------|------------|-------|
| /api/staff/review | GET | Session | SUPER_ADMIN/CONSULAR_ADMIN | case.review | — | Yes (filter) | Yes | Per user | Zod | Strip secrets | Yes | No | Partial |
| /api/staff/review/decide | POST | Session | SUPER_ADMIN/CONSULAR_ADMIN | case.review | — | Yes (match) | Yes | Per user | Zod | — | Yes | No | Partial |

## Requests

| Path | Methods | Auth | Roles | Perm | Ownership | Consulate | CSRF | RateLimit | InputVal | OutputVal | Audit | Idempotent | Tests |
|------|---------|------|-------|------|-----------|-----------|------|-----------|----------|-----------|-------|------------|-------|
| /api/requests | GET/POST | Session | CITIZEN/Staff | — | CITIZEN:self / Staff:scope | Yes | Yes | Per user | Zod | Strip secrets | Yes | Idempotency-Key | Partial |
| /api/requests/form | GET | Session | Any | — | Self/scope | Yes | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/requests/progress | GET | Session | Any | — | Self/scope | Yes | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/requests/official | GET | Session | Staff | — | Scope | Yes | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/requests/verification/session | POST | Session | Any | — | Self | N/A | Yes | Per user | — | — | Yes | No | Partial |
| /api/requests/verification/challenge | POST | Session | Any | — | Self | N/A | Yes | Per user | — | — | Yes | No | Partial |

## Appointments

| Path | Methods | Auth | Roles | Perm | Ownership | Consulate | CSRF | RateLimit | InputVal | OutputVal | Audit | Idempotent | Tests |
|------|---------|------|-------|------|-----------|-----------|------|-----------|----------|-----------|-------|------------|-------|
| /api/appointments | GET/POST | Session | CITIZEN/Staff | — | Self/scope | Yes | Yes | Per user | Zod | — | Yes | No | Partial |
| /api/appointments/[id] | GET/PUT/DELETE | Session | CITIZEN/Staff | — | Self/scope | Yes | Yes | Per user | — | — | Yes | No | Partial |
| /api/appointments/[id]/slip | GET | Session | CITIZEN/Staff | — | Self/scope | Yes | Yes | Per user | — | — | Yes | No | Partial |
| /api/appointments/slots | GET | Session | Any | — | N/A | Yes | Yes | Per user | — | — | Yes | No | Partial |
| /api/appointments/recommend | GET | Session | Any | — | N/A | Yes | Yes | Per user | — | — | Yes | No | Partial |

## Services

| Path | Methods | Auth | Roles | Perm | Ownership | Consulate | CSRF | RateLimit | InputVal | OutputVal | Audit | Idempotent | Tests |
|------|---------|------|-------|------|-----------|-----------|------|-----------|----------|-----------|-------|------------|-------|
| /api/services | GET/POST | Optional/Session | SUPER_ADMIN for POST | — | N/A | N/A | Yes | Per user | Zod | — | Yes | No | Partial |

## Cron Jobs

| Path | Methods | Auth | Roles | Perm | Ownership | Consulate | CSRF | RateLimit | InputVal | OutputVal | Audit | Idempotent | Tests |
|------|---------|------|-------|------|-----------|-----------|------|-----------|----------|-----------|-------|------------|-------|
| /api/cron/rubika | POST | Bearer token | System | — | N/A | N/A | No | Per IP | — | — | Yes | Yes | Partial |
| /api/cron/sla | POST | Bearer token | System | — | N/A | N/A | No | Per IP | — | — | Yes | Yes | Partial |
| /api/cron/sla-steps | POST | Bearer token | System | — | N/A | N/A | No | Per IP | — | — | Yes | Yes | Partial |
| /api/cron/exchange-rate | POST | Bearer token | System | — | N/A | N/A | No | Per IP | — | — | Yes | Yes | Partial |
| /api/cron/biometric-retention | POST | Bearer token | System | — | N/A | N/A | No | Per IP | — | — | Yes | Yes | Partial |

## Admin Routes

| Path | Methods | Auth | Roles | Perm | Ownership | Consulate | CSRF | RateLimit | InputVal | OutputVal | Audit | Idempotent | Tests |
|------|---------|------|-------|------|-----------|-----------|------|-----------|----------|-----------|-------|------------|-------|
| /api/admin/ | — | Session | SUPER_ADMIN | — | N/A | N/A | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/admin/me | GET | Session | Staff | — | Self | Self | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/admin/requests | GET | Session | Staff | case.view | Scope | Yes | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/admin/requests/[id] | GET | Session | Staff | case.view | Scope | Yes | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/admin/requests/issue | POST | Session | Staff | case.approve | Scope | Yes | Yes | Zod | — | Yes | Yes | Partial |
| /api/admin/requests/print | GET | Session | Staff | case.view | Scope | Yes | Yes | — | — | Yes | No | Partial |
| /api/admin/requests/archive | POST | Session | Staff | case.manage | Scope | Yes | Yes | Zod | — | Yes | No | Partial |
| /api/admin/requests/approvals | GET | Session | Staff | case.approve | Scope | Yes | Yes | — | Strip secrets | Yes | No | Partial |
| /api/admin/requests/identity-review | GET | Session | Staff | case.review | Scope | Yes | Yes | — | Strip secrets | Yes | No | Partial |
| /api/admin/requests/[id]/assign | POST | Session | Staff | case.assign | Scope | Yes | Yes | Zod | — | Yes | No | Partial |
| /api/admin/requests/[id]/eligible | GET | Session | Staff | — | Scope | Yes | Yes | — | — | Yes | No | Partial |
| /api/admin/requests/[id]/workflow | POST | Session | Staff | workflow.manage | Scope | Yes | Yes | Zod | — | Yes | No | Partial |
| /api/admin/tickets | GET | Session | Staff | ticket.manage | Self | Yes | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/admin/tickets/[id] | GET/PUT | Session | Staff | ticket.manage | Self | Yes | Yes | Zod | — | Yes | No | Partial |
| /api/admin/tariffs | GET/POST | Session | Staff | tariff.manage | N/A | N/A | Yes | Per user | Zod | — | Yes | No | Partial |
| /api/admin/theme | GET/POST | Session | Staff | design.manage | N/A | N/A | Yes | Per user | — | — | Yes | No | Partial |
| /api/admin/seo | GET/POST | Session | Staff | seo.manage | N/A | N/A | Yes | Per user | Zod | — | Yes | No | Partial |
| /api/admin/security | GET/POST | Session | SUPER_ADMIN | security.manage | N/A | N/A | Yes | Per user | Zod | Strip secrets | Yes | No | Partial |
| /api/admin/rubika | GET/POST | Session | Staff | messenger.manage | N/A | N/A | Yes | Per user | Zod | — | Yes | No | Partial |
| /api/admin/backup | POST | Session | SUPER_ADMIN | security.manage | N/A | N/A | Yes | Per user | — | — | Yes | No | Partial |
| /api/admin/audit-verify | GET | Session | SUPER_ADMIN | audit.view | N/A | N/A | Yes | Per user | — | — | Yes | No | Partial |
| /api/admin/workflows | GET/POST | Session | Staff | workflow.manage | N/A | N/A | Yes | Per user | Zod | — | Yes | No | Partial |
| /api/admin/workflows/[id]/publish | POST | Session | Staff | workflow.manage | N/A | N/A | Yes | Per user | Zod | — | Yes | No | Partial |
| /api/admin/workflows/queue | GET | Session | Staff | workflow.manage | N/A | N/A | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/admin/workflows/active | GET | Session | Staff | workflow.manage | N/A | N/A | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/admin/user-access | GET | Session | Staff | users.manage | Self | Self | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/admin/user-access/mfa-reset | POST | Session | SUPER_ADMIN | users.manage | Target | Self | Yes | Per user | Zod | — | Yes | No | Partial |
| /api/admin/transfers | GET | Session | Staff | transfer.identity.view | Self | Self | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/admin/transfers/gov-inquiry | POST | Session | Staff | transfer.identity.view | Self | Self | Yes | Per user | Zod | — | Yes | No | Partial |
| /api/admin/sla/overdue | GET | Session | Staff | sla.extend | Scope | Yes | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/admin/sla/extend | POST | Session | Staff | sla.extend | Scope | Yes | Yes | Zod | — | Yes | No | Partial |
| /api/admin/branches | GET/POST | Session | Staff | branch.manage | N/A | N/A | Yes | Per user | Zod | — | Yes | No | Partial |
| /api/admin/exchange-rate | GET | Session | Staff | rate.view | N/A | N/A | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/admin/attendance | GET/POST | Session | Staff | attendance.view | Self | Self | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/admin/holidays | GET/POST | Session | Staff | — | N/A | N/A | Yes | Per user | Zod | — | Yes | No | Partial |
| /api/admin/holidays/[id] | GET/PUT/DELETE | Session | Staff | — | N/A | N/A | Yes | Per user | Zod | — | Yes | No | Partial |
| /api/admin/notification-routing | GET/POST | Session | Staff | messenger.manage | N/A | N/A | Yes | Per user | Zod | — | Yes | No | Partial |
| /api/admin/identity-docs | GET/POST | Session | Staff | — | N/A | N/A | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/admin/identity-docs/[id] | GET/PUT/DELETE | Session | Staff | — | N/A | N/A | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/admin/face | GET/POST | Session | Staff | — | N/A | N/A | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/admin/biometric-evidence | GET | Session | Staff | case.review | Scope | Yes | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/admin/biometric-devices | GET | Session | Staff | it.manage | N/A | N/A | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/admin/doc-access | GET/POST | Session | Staff | — | N/A | N/A | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/admin/doc-access/[id] | GET/PUT | Session | Staff | — | N/A | N/A | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/admin/doc-access/[id]/view | GET | Session | Staff | — | N/A | N/A | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/admin/appointment-slots | GET/POST | Session | Staff | — | N/A | N/A | Yes | Per user | Zod | — | Yes | No | Partial |
| /api/admin/admin/[res] | GET/POST/PUT/DELETE | Session | SUPER_ADMIN | — | N/A | N/A | Yes | Per user | Zod | Strip secrets | Yes | No | Partial |
| /api/admin/staff-activity | GET | Session | Staff | — | N/A | N/A | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/admin/message | POST | Session | Staff | messenger.manage | N/A | N/A | Yes | Per user | Zod | — | Yes | No | Partial |
| /api/admin/finance/reconcile | POST | Session | Staff | finance.approve | Self | Self | Yes | Per user | Zod | — | Yes | No | Partial |
| /api/admin/finance/case | GET | Session | Staff | finance.view | Scope | Yes | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/admin/media | GET/POST | Session | Staff | media.upload | N/A | N/A | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/admin/history | GET | Session | Staff | — | N/A | N/A | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/admin/integrations | GET/POST | Session | Staff | — | N/A | N/A | Yes | Per user | Zod | — | Yes | No | Partial |
| /api/admin/integrations/exchange | POST | Session | Staff | — | N/A | N/A | Yes | Per user | Zod | — | Yes | No | Partial |
| /api/admin/reports | GET | Session | Staff | report.view | Scope | Yes | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/admin/family-verification | GET/POST | Session | Staff | — | N/A | N/A | Yes | Per user | Zod | — | Yes | No | Partial |
| /api/admin/family-verification/face-photo/[id] | GET | Session | Staff | — | N/A | N/A | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/admin/family-verification/document/[id] | GET | Session | Staff | — | N/A | N/A | Yes | Per user | — | Strip secrets | Yes | No | Partial |

## Other Routes

| Path | Methods | Auth | Roles | Perm | Ownership | Consulate | CSRF | RateLimit | InputVal | OutputVal | Audit | Idempotent | Tests |
|------|---------|------|-------|------|-----------|-----------|------|-----------|----------|-----------|-------|------------|-------|
| /api/health | GET | Public | — | — | N/A | N/A | No | Per IP | — | — | No | No | Yes |
| /api/verify | GET | Public | — | — | N/A | N/A | No | Per IP | — | — | No | No | Yes |
| /api/track | GET | Public | — | — | N/A | N/A | No | Per IP | — | — | No | No | Yes |
| /api/theme | GET | Public | — | — | N/A | N/A | No | Per IP | — | — | No | No | Yes |
| /api/tariffs | GET | Public | — | — | N/A | N/A | No | Per IP | — | Strip secrets | Yes | No | Partial |
| /api/invoices | GET | Session | Any | — | Self | Self | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/transfers | GET | Session | Staff | transfer.identity.view | Self | Self | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/gate/check | GET | Session | Staff | — | N/A | N/A | Yes | Per user | — | — | Yes | No | Partial |
| /api/seo/redirect | GET | Internal | — | — | N/A | N/A | No | Per IP | — | — | No | No | Partial |
| /api/device/events | POST | Session | Any | — | Self | N/A | Yes | Per device | Zod | — | Yes | No | Partial |
| /api/media/[id] | GET | Session | Staff | media.view | Self | N/A | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/complaints | GET/POST | Session | Any | — | Self | Self | Yes | Per user | Zod | — | Yes | No | Partial |
| /api/rate | GET | Public | — | — | N/A | N/A | No | Per IP | — | Strip secrets | Yes | No | Partial |
| /api/announcements | GET | Public | — | — | N/A | N/A | No | Per IP | — | — | No | No | Partial |
| /api/passport/applications | GET/POST | Session | Any | — | Self | N/A | Yes | Per user | Zod | — | Yes | No | Partial |
| /api/passport/applications/[id] | GET | Session | Any | — | Self | N/A | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/my/applications | GET | Session | CITIZEN | — | Self | N/A | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/face/photo/[userId] | GET | Session | Staff | case.review | Target | Self | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/v1/biometric/challenges | GET/POST | Session | Staff | — | N/A | N/A | Yes | Per user | Zod | — | Yes | No | Partial |
| /api/v1/biometric/challenges/[id] | GET | Session | Staff | — | N/A | N/A | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/v1/biometric/challenges/[id]/phrase | GET | Session | Staff | — | N/A | N/A | Yes | Per user | — | Strip secrets | Yes | No | Partial |
| /api/v1/biometric/challenges/[id]/face | POST | Session | Staff | — | N/A | N/A | Yes | Per user | Zod | Strip secrets | Yes | No | Partial |
| /api/admin/appointments | GET/POST | Session | Staff | — | Scope | Yes | Yes | Per user | Zod | — | Yes | No | Partial |
| /api/admin/appointments/[id] | GET/PUT/DELETE | Session | Staff | — | Scope | Yes | Yes | Per user | Zod | — | Yes | No | Partial |
| /api/admin/notification-routing | GET/POST | Session | Staff | messenger.manage | N/A | N/A | Yes | Per user | Zod | — | Yes | No | Partial |

## Summary

- **Total Routes:** 135+
- **Authenticated Routes:** ~120
- **Public Routes:** ~15 (login, register, health, verify, track, theme, rate, announcements, seo/redirect, mobile/health, password-recovery/*)
- **Staff/Admin Routes:** ~55
- **Cron/Bearer Routes:** 5
- **Gateway Callback Routes:** 1 (pay/callback)

## Key Security Observations

1. **Finance Global Scope:** Finance with `consulateId=null` gets `GLOBAL` scope in `roleScope()` (`lib/rbac-core.ts:104`), allowing access to all consulates' data.
2. **CSP Report-Only:** CSP is report-only by default (`middleware.ts:18`), requires `CSP_ENFORCE=1` for enforcement.
3. **Audit Chain Head:** No external anchor for audit chain head; deletion of last records undetectable (`lib/audit-chain.ts:2`).
4. **PDF ObjStm:** Compressed PDF object streams not fully inspected (`lib/upload-policy-core.ts:36`).
5. **Web JWT after Password Change:** Web JWTs remain valid up to 8h TTL after password change; only sessionVersion invalidates them on next request (`lib/auth.ts:84`).
