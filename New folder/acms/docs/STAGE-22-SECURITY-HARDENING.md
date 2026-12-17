# Stage 22 — Security & Authorization Hardening

Date: 2026-11-16

## Scope

This stage addresses authorization boundaries for the global transfer desk and global audit-chain verification. It does not claim production deployment readiness.

## Changes

1. `GET /api/admin/transfers` no longer accepts the general `case.review` permission. It requires `finance.view` and a global desk role: `SUPER_ADMIN`, or `FINANCE` without a branch assignment.
2. `PATCH /api/admin/transfers` now requires `finance.approve` and the same global desk boundary for every state transition. Case reviewers can no longer clear, hold, reject, approve, submit, complete, or cancel transfers merely through `case.review`.
3. `POST /api/admin/transfers` rate changes are restricted to `SUPER_ADMIN` with `rate.manage`.
4. `GET /api/admin/audit-verify` is restricted to `SUPER_ADMIN` with `audit.view`, because the current verifier reads and returns information about the global audit chain.
5. Added pure authorization policy helpers in `lib/admin-access-core.ts` and unit tests in `tests/security.test.ts`.

## Why the boundary is intentionally strict

The `Transfer` Prisma model currently has no `consulateId`. Branch-level filtering therefore cannot be reliably enforced. Until a reviewed schema migration adds an explicit center/ownership relation and existing rows are backfilled, branch-assigned finance users are denied access to the global transfer desk rather than being given unscoped access.

Audit-chain verification currently processes the global ordered chain. Filtering rows by branch would invalidate chain verification semantics. Therefore the verification endpoint remains global-admin-only; a future branch-scoped audit design must be implemented separately without exposing unrelated audit details.

## Verification

- `node scripts/final-readiness.mjs`: 25 automated checks passed, 0 errors, 1 warning (missing `package-lock.json`).
- Full TypeScript tests and Next.js build: BLOCKED because dependencies are not installed (`node_modules` absent).
- `npm install --package-lock-only --ignore-scripts --no-audit --no-fund`: timed out; no lockfile is claimed as generated.
- PostgreSQL migration, backup/restore drill, DAST, and independent security assessment: NOT RUN.

## Remaining release blockers

- Generate and review `package-lock.json` in a network-enabled controlled environment.
- Run `npm ci`, `npm test`, and `npm run build`.
- Validate PostgreSQL schema and migrations on a disposable/staging database.
- Add `consulateId` or an explicit organizational scope to transfers before enabling branch-level finance access.
- Run authorized security testing and verify the full backup/restore procedure.

## Rollback

Restore the pre-stage source snapshot or revert the Stage 22 changes to:
- `app/api/admin/transfers/route.ts`
- `app/api/admin/audit-verify/route.ts`
- `lib/admin-access-core.ts`
- `tests/security.test.ts`

No production database schema or citizen records were modified.
