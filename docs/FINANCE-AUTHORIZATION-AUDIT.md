# Finance Authorization Audit

**Date:** 2026-12-05
**Scope:** Phase 3A — Finance role-based access control (RBAC) scoping for ACMS
**Status:** Complete

## Summary

Finance role access was previously `GLOBAL` (able to see all consular requests across all branches/consulates). This was remediated to `BRANCH`-scoped access when a `consulateId` is assigned, and `NONE` (fail-closed) when no `consulateId` is assigned. Finance users can never exceed their assigned branch scope.

## Changes

### `lib/rbac-core.ts:104`
Before: `if (role === 'FINANCE') return 'GLOBAL';`
After:  `if (role === 'FINANCE') return consulateId ? 'BRANCH' : 'NONE';`

Finance with a valid `consulateId` now gets `BRANCH` scope (limited to their assigned consulate/ branch). Finance without a `consulateId` gets `NONE` scope (no consular request access — fail-closed).

### `lib/access.ts:23-27` — `accessibleRequest()`
Finance is not explicitly listed in the `paidOnly` exemption (only `SUPER_ADMIN` and `CONSULAR_ADMIN` are exempt from payment-status filtering). Since Finance now gets `BRANCH` or `NONE` scope via `requestScope()`, Finance without `consulateId` returns `null` (no access). Finance with `consulateId` gets `BRANCH` scope but is still subject to `paymentStatus: 'PAID'` or `fee <= 0` filtering unless they are also `SUPER_ADMIN`/`CONSULAR_ADMIN`.

### `lib/access.ts:30-32` — `accessibleRequestForDocs()`
Finance is handled as a special case: it calls `requestScope(s)` and requires `sc.role === 'FINANCE'`. Finance with `consulateId` gets `BRANCH` scope and can view requests/documents in their branch. Document category visibility is enforced separately by `categoryVisibleTo(s.role, d.category)` in the calling route.

### `tests/rbac.test.ts`
Added tests:
- `roleScope('FINANCE', null)` returns `'NONE'`; `roleScope('FINANCE', 'c1')` returns `'BRANCH'`
- `branchFilter('FINANCE', null)` returns `{kind: 'none'}`; `branchFilter('FINANCE', 'c1')` returns `{kind: 'branch', consulateId: 'c1'}`
- Finance with `consulateId='c1'` cannot see consulate `c2` requests (fail-closed)
- Finance without `consulateId` has `NONE` scope — no consular request access

## Route-Level Audit

### Routes using `accessibleRequest()` — Finance BLOCKED

| Route | Method | Access Function | Finance Access |
|-------|--------|----------------|----------------|
| `app/api/requests/official/route.ts` | GET, POST | `accessibleRequest(s, id)` | **Blocked** — Finance returns `NONE`/`null` via `requestScope()`, so `accessibleRequest` returns `null` → 404 |

### Routes using `accessibleRequestForDocs()` — Finance BRANCH-scoped

| Route | Method | Access Function | Finance Access |
|-------|--------|----------------|----------------|
| `app/api/requests/form/route.ts` | GET | `accessibleRequestForDocs(s, id)` | **Allowed in branch** — Finance can view service forms and documents in their assigned consulate. Document categories filtered by `categoryVisibleTo(s.role, d.category)`. Identity documents and national ID are withheld from Finance. |
| `app/api/requests/progress/route.ts` | GET | `accessibleRequestForDocs(s, id)` | **Allowed in branch** — Finance can view case progress in their assigned consulate. Issued documents (`fileDocumentId`) are withheld from Finance (`s.role !== 'FINANCE'` check at line 31). |

### Routes using `canActOnRequest()` — UserId ownership, not role-scoped

| Route | Method | Access Function | Finance Access |
|-------|--------|----------------|----------------|
| `app/api/pay/manual/route.ts` | POST | `canActOnRequest(r.userId, s, ...)` | **Based on ownership** — Finance can submit payment receipts only if they are the request owner (`r.userId === s.id`) or legacy anonymous payment is allowed. No branch scoping. |

### Routes without Finance-specific access control

| Route | Method | Notes |
|-------|--------|-------|
| `app/api/pay/callback/route.ts` | GET, POST | Gateway callback — no user session, authenticates via gateway adapter signature + payment reference lookup. No Finance access. |
| `app/api/health/route.ts` | GET | `$queryRaw SELECT 1` health check only. No Finance access. |

## Verification

- `tests/rbac.test.ts`: 18/18 pass, including 5 new Finance-specific tests
- `tests/finance.test.ts`: 19/19 pass
- `tests/manual-payment.test.ts`: 2/2 pass
- `tests/stage38-finance-gate.test.ts`: 7/7 pass
- `npx tsc --noEmit`: 0 errors (main project and Android app)
- `npx eslint lib/rbac-core.ts lib/access.ts tests/rbac.test.ts`: 0 errors

## Residual Risk

1. `canActOnRequest()` in `app/api/pay/manual/route.ts` does not apply branch scoping — Finance users who are also request owners can submit receipts outside their branch. This is by design (payment submission is owner-based, not role-based).

2. Finance users without `consulateId` get `NONE` scope — they cannot view any consular requests. This is fail-closed and intentional. Finance users should always be assigned a `consulateId`.

3. The number of Finance users without `consulateId` in production has not been quantified. A direct DB query would be needed to count them.
