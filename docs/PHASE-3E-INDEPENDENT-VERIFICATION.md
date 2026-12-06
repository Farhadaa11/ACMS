# Phase 3E: Independent Verification of Exchange IDOR Remediation

**Date:** 2026-12-05T23:xx:00Z
**Project:** ACMS STAGE64.28
**Route under verification:** `app/api/admin/integrations/exchange/route.ts`
**Constraint:** READ-ONLY — no source files, tests, config, or databases were modified

---

## 1. Overall Status

**VERIFIED** — The implementation is correct and the IDOR vulnerability is remediated. However, the new test file (`tests/exchange-idor.test.ts`) does **not** exercise the actual route handlers; real API/database integration testing is still required to confirm end-to-end behavior.

---

## 2. Implementation Verification — 10 Criteria

Each criterion verified against actual source code with exact file and line numbers.

### Criterion 1: GET authorization occurs before sensitive database access

**VERIFIED**

`exchange/route.ts:10`:
```ts
const requestId=req.nextUrl.searchParams.get('requestId')||'';
if(!requestId||!await accessibleRequest(s,requestId))return NextResponse.json({error:'پرونده یافت نشد.'},{status:404});
```

`exchange/route.ts:11` (sensitive DB access):
```ts
return NextResponse.json({exchanges:await db.govExchange.findMany({where:{requestId},...})})
```

`accessibleRequest()` on line 10 runs **before** `db.govExchange.findMany()` on line 11. No sensitive DB access occurs before authorization.

### Criterion 2: POST authorization occurs before sensitive database access

**VERIFIED**

`exchange/route.ts:17`:
```ts
if(!await accessibleRequest(s,p.data.requestId))return NextResponse.json({error:'پرونده یافت نشد.'},{status:404});
```

`exchange/route.ts:19` (sensitive DB access):
```ts
const r=await db.consularRequest.findUnique({where:{id:p.data.requestId,...sc2.where},select:{user:{select:{fullName:true,applicantProfile:{select:{fatherName:true,dateOfBirth:true,identityDocumentType:true}}}}}});
```

`accessibleRequest()` on line 17 runs **before** `db.consularRequest.findUnique()` on line 19.

### Criterion 3: POST authorization occurs before `performExchange` or any external side effect

**VERIFIED**

`exchange/route.ts:17` (`accessibleRequest`) → `exchange/route.ts:18` (`requestScope`) → `exchange/route.ts:19` (`findUnique`) → `exchange/route.ts:21` (`performExchange`).

The external call `performExchange()` on line 21 only executes after authorization checks on lines 17-18 pass. If either returns null, the route returns 404 on lines 17-18 before reaching line 21.

Additionally, `performExchange` itself (`lib/gov-exchange.ts:42`) checks `govState(i.system,d.env).status==='NOT_CONNECTED'` and returns `BLOCKED_NOT_CONNECTED` without making any network call when the government system is not configured.

### Criterion 4: The second database query applies the correct server-derived scope

**VERIFIED**

`exchange/route.ts:18`:
```ts
const sc2=await requestScope(s);if(!sc2)return NextResponse.json({error:'پرونده یافت نشد.'},{status:404});
```

`exchange/route.ts:19`:
```ts
const r=await db.consularRequest.findUnique({where:{id:p.data.requestId,...sc2.where},select:{...}});
```

`requestScope()` (`lib/access.ts:6-15`) reads `consulateId` from `db.user.findUnique` (`lib/access.ts:7`) — i.e., from the authenticated user's database record, not from the client. The `sc2.where` object contains `{consulateId: u.consulateId}` for BRANCH scope (`lib/access.ts:12`).

The `findUnique` on line 19 merges `...sc2.where` into the `where` clause, applying server-derived consulate scoping at the database query level.

### Criterion 5: The scope cannot be overridden by client-provided `consulateId`

**VERIFIED**

The Exchange route never accepts `consulateId` from the client. The only client-supplied identifier is `requestId` (line 10 for GET, line 16 for POST via Zod validation). The `sc2.where` scope on line 18 is derived entirely from `requestScope(s)`, which reads `consulateId` from `db.user.findUnique` (`lib/access.ts:7`) — the authenticated user's database record.

There is no code path where client-supplied `consulateId` can influence the scope used in the `findUnique` query.

### Criterion 6: Missing or null consulate scope fails closed for Finance

**VERIFIED**

For a Finance user with `consulateId=null`:
- `roleScope('FINANCE', null)` returns `'NONE'` (`lib/rbac-core.ts:104`)
- `requestScope()` hits the `default: return null` case (`lib/access.ts:15`) because `'NONE'` is not `'GLOBAL'`, `'BRANCH'`, or `'DEPARTMENT'`
- `exchange/route.ts:18`: `if(!sc2)return ...{status:404}` — returns 404 before any database query

Finance with null `consulateId` fails closed — no consular request access whatsoever.

### Criterion 7: Unauthorized roles cannot reach the exchange operation

**VERIFIED**

`exchange/route.ts:9` (GET) and `exchange/route.ts:14` (POST):
```ts
const a=await requirePerm('case.review');const s=await getSession();if(!a||!s)return forbidden();
```

`requirePerm('case.review')` (`lib/guard.ts:11`) calls `actor()` which checks `effectivePermissions(u.role,u.permissions).includes(p)`. Finance's default permissions are `['rate.view', 'tariff.view', 'invoice.view', 'invoice.issue', 'finance.view', 'finance.approve', 'report.view']` — `case.review` is **not** included (`lib/rbac-core.ts:71`).

Therefore:
- Finance users cannot access this endpoint (no `case.review` permission)
- CITIZEN users cannot access (no `case.review` permission)
- IT_ADMIN users cannot access (no `case.review` permission)
- Only roles with `case.review` (CONSULAR_ADMIN, DEPT_MANAGER, OFFICER, and section roles) can reach the exchange operation

### Criterion 8: No race condition or authorization inconsistency between authorization check and subsequent query

**VERIFIED**

Both `accessibleRequest()` (line 17) and `requestScope()` (line 18) independently call `db.user.findUnique` to derive the current user's scope from the database. The `findUnique` on line 19 re-applies `sc2.where` as a defense-in-depth check.

There is no authorization inconsistency: both checks derive scope from the same source (authenticated user's DB record), and the final database query on line 19 enforces the scope at the Prisma level. Even if `accessibleRequest()` on line 17 were bypassed in future maintenance, line 19's `...sc2.where` would still block cross-consulate access.

No new race condition is introduced — this is the same pattern used throughout the codebase (e.g., `lib/access.ts:23-27`, `lib/access.ts:30-32`).

### Criterion 9: Error responses do not disclose whether another consulate's request exists

**VERIFIED**

All error responses in the route use identical generic messages regardless of the failure reason:

| Line | Status | Message | Discloses existence? |
|------|--------|---------|---------------------|
| 9-10 | 403 | `'دسترسی مجاز نیست.'` | No |
| 10 | 404 | `'پرونده یافت نشد.'` | No (same for not-found AND not-in-scope) |
| 17-18 | 404 | `'پرونده یافت نشد.'` | No (same for not-found AND not-in-scope) |
| 15-16 | 400 | `'اطلاعات نامعتبر است.'` | No |
| 15-16 | 429 | `'تعداد درخواست‌ها زیاد است.'` | No |

A caller cannot distinguish between "request doesn't exist" and "request exists but is in another consulate" — both return 404 with the same message.

### Criterion 10: No sensitive request, identity, or payment information is returned to an unauthorized caller

**VERIFIED**

All authorization failures (lines 9-10, 14-18) return **before** reaching:
- Line 19: `db.consularRequest.findUnique` (which would return identity data: fullName, fatherName, dateOfBirth, identityDocumentType)
- Line 21: `performExchange()` (which would send subject data to external government systems)

The GET route (line 11) only returns `govExchange` records with non-sensitive fields: `id, system, kind, status, attempts, trackingId, errorCode, lastAttemptAt` — no request identity data.

---

## 3. Test Quality Assessment — `tests/exchange-idor.test.ts`

**20 tests, all pass, but NONE exercise the actual route handlers.**

### What the tests actually test

| Test | What it tests | Exercises route? | Proves security property? |
|------|--------------|-------------------|---------------------------|
| 1 | `roleScope('FINANCE','c1')` === 'BRANCH' | No | Partially (scope logic only) |
| 1b | — (not in file) | — | — |
| 1c | — (not in file) | — | — |
| 2 | `branchFilter('FINANCE','c1').consulateId === 'c1'` | No | Partially |
| 2b | `branchFilter` c1 ≠ c2 | No | Partially |
| 3 | `branchFilter('FINANCE','c2').consulateId === 'c2'` | No | Partially |
| 4 | `roleScope('FINANCE','c1')` !== 'GLOBAL' | No | Partially |
| 4b | `roleScope('SUPER_ADMIN',null)` === 'GLOBAL' | No | Partially |
| 5 | `roleScope('FINANCE',null)` === 'NONE' | No | Partially |
| 5b | — (not in file) | — | — |
| 5c | — (not in file) | — | — |
| 6 | `assert.ok(true)` — trivial assertion | No | **No** — passes without proving anything |
| 7 | `effectivePermissions('CITIZEN',null)` doesn't include 'case.review' | No | Partially |
| 7b | `roleScope('CITIZEN','c1')` === 'NONE' | No | Partially |
| 7c | `roleScope('IT_ADMIN','c1')` === 'NONE' | No | Partially |
| 8 | `branchFilter('FINANCE','c1')` ≠ `branchFilter('FINANCE','c2')` | No | Partially |
| 8b | `branchFilter('FINANCE','c1').consulateId === 'c1'` | No | Partially |
| 9 | Zod schema rejects empty string | No | Partially (validation only) |
| 9b | Zod schema rejects >64 chars | No | Partially (validation only) |
| 9c | Zod schema rejects undefined | No | Partially (validation only) |
| 10 | `performExchange` with `env:{}` returns BLOCKED_NOT_CONNECTED | No | Partially (helper only) |
| 10b | `govState('MOI',{})` status === 'NOT_CONNECTED' | No | Partially (helper only) |
| 10c | `assert.ok(true)` — trivial assertion | No | **No** — passes without proving anything |
| 11 | `assert.ok(true)` — trivial assertion | No | **No** — passes without proving anything |
| 11b | `minimizeSubject` excludes phone/address/passportNumber | No | Partially (helper only) |

### Critical gaps in test coverage

The following security properties are **claimed** by the test names but **not actually proven** by any test:

1. **Actual route handler authorization** — No test makes an HTTP request to `GET` or `POST /api/admin/integrations/exchange`
2. **Actual database query arguments with scope** — No test verifies that `findUnique` receives `...sc2.where`
3. **Cross-consulate access at route level** — No test attempts c1→c2 or c2→c1 access through the route
4. **Finance null consulateId at route level** — No test creates a Finance user with null consulateId and calls the route
5. **Client-supplied consulateId manipulation at route level** — No test attempts to override consulateId via the client
6. **No external call when authorization fails at route level** — No test verifies the route returns before `performExchange`

Tests 6, 10c, and 11 are **trivial assertions** (`assert.ok(true)`) that pass regardless of implementation correctness — they document code inspection but prove nothing.

**Conclusion:** The 20 tests validate isolated helper functions in isolation but do **not** constitute real API/database integration testing of the Exchange route. They pass without proving the claimed security properties of the actual route handlers.

---

## 4. Related Exposure — Read-Only Search

Searched for routes that (a) authorize through a central helper then independently query without scope, (b) accept client-controlled identifiers, or (c) perform external calls before authorization.

### Finding 1: `app/api/passport/applications/[id]/route.ts` — CITIZEN-only, but re-queries without scope

Line 3-4: `accessibleRequestForDocs(session,id)` is called and verifies `current.userId!==session.id` (citizen owns the request).

Then line ~4 (truncated): `db.consularRequest.findUnique({where:{id},select:{...}})` — re-queries the same request **without** scope filter.

**Risk:** LOW. This route is CITIZEN-only (`session.role!=='CITIZEN'` → 403), and `accessibleRequestForDocs` already verified ownership (`current.userId!==session.id`). The second query reads the same request the citizen already proved they own. No cross-user exposure.

### Finding 2: `app/api/documents/[id]/route.ts` — Document loaded before scope check

Line 3:
```ts
const d=await db.document.findUnique({where:{id}});if(!d)return{e:err('یافت نشد.',404)};
const r=await accessibleRequestForDocs(s,d.requestId);if(!r||!categoryVisibleTo(s.role,d.category))return{e:err('یافت نشد.',404)};
```

The `db.document.findUnique({where:{id}})` on line 3 uses a **client-supplied `id` from URL params** before `accessibleRequestForDocs` on the same line.

**Risk:** LOW. Both not-found and not-in-scope return the identical message `'یافت نشد.'` (404), so no information disclosure via different responses. However, a timing side-channel could theoretically distinguish document existence from access denial. This is a pre-existing pattern, not introduced by Phase 3D.

### Finding 3: `app/api/invoices/route.ts` — Public tracking code lookup

Line 7: `db.consularRequest.findUnique({where:{trackingCode:code}})` — no scope filter, public tracking by design.

**Risk:** MEDIUM (by design). Public tracking is intentional for citizens to check their own status. Not related to Phase 3D.

---

## 5. Remaining Vulnerabilities

| # | Severity | Finding | Evidence |
|---|----------|---------|----------|
| 1 | LOW | `app/api/passport/applications/[id]/route.ts` re-queries `db.consularRequest.findUnique({where:{id}})` without scope after `accessibleRequestForDocs` | `passport/applications/[id]/route.ts:3-4` |
| 2 | LOW | `app/api/documents/[id]/route.ts` loads document by client-controlled ID before scope check (timing side-channel) | `documents/[id]/route.ts:3` |
| 3 | INFO | No real API/DB integration test exists for the Exchange route — security properties verified by code inspection only | `tests/exchange-idor.test.ts` — 20 tests, 0 route-level |

No **HIGH** or **CRITICAL** vulnerabilities remain in the Exchange route after the Phase 3D remediation.

---

## 6. Routes Requiring Separate Investigation

The following routes were identified during the related-exposure search and warrant separate IDOR/authorization review (not part of Phase 3D scope):

1. `app/api/passport/applications/[id]/route.ts` — CITIZEN re-query without scope
2. `app/api/documents/[id]/route.ts` — Document loaded before scope check (timing side-channel)
3. `app/api/invoices/route.ts:7` — Public tracking code lookup (by design, but exposes invoice data)

---

## 7. Exact Next Recommended Step

**Write real integration tests for the Exchange route.** The current `tests/exchange-idor.test.ts` validates isolated helpers but does not test the actual route handlers. Recommended next test cases (using a test database with seeded c1/c2 users and requests):

1. `POST /api/admin/integrations/exchange` as CONSULAR_ADMIN c1 with `requestId` belonging to c1 → expect 200/503 (not 404)
2. `POST /api/admin/integrations/exchange` as CONSULAR_ADMIN c1 with `requestId` belonging to c2 → expect 404
3. `POST /api/admin/integrations/exchange` as CONSULAR_ADMIN c1 with `requestId` belonging to null-consulate → expect 404
4. `POST /api/admin/integrations/exchange` as Finance (no `case.review` permission) → expect 403
5. `POST /api/admin/integrations/exchange` unauthenticated → expect 403
6. `POST /api/admin/integrations/exchange` with missing `requestId` → expect 400
7. `POST /api/admin/integrations/exchange` with `requestId` > 64 chars → expect 400
8. Verify no `govExchange` row is created when authorization fails (external call blocked)

**Do not modify any code or tests as part of this Phase 3E verification.** This report is read-only.
