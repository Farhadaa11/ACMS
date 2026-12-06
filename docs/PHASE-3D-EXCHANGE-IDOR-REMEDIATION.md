# Phase 3D: Exchange API IDOR Remediation

**Date:** 2026-12-05T23:xx:00Z
**Project:** ACMS STAGE64.28
**Route:** `/api/admin/integrations/exchange/route.ts`
**Backup:** `C:\Users\PC\AppData\Local\Temp\kilo\acms-backup-phase3d-20261205-234752` (SHA-256 verified)

---

## 1. Original Vulnerability Assessment

### Investigation Findings

The Phase 3C forensic report flagged `/api/admin/integrations/exchange/route.ts:18` as a potential IDOR vulnerability — a direct `db.consularRequest.findUnique({where:{id:p.data.requestId}})` without scope filtering. Upon detailed code inspection, the route **was already protected** against IDOR in its original state:

- `accessibleRequest(s, requestId)` is called on line 17 (POST) and line 10 (GET) **before** any sensitive operation
- `performExchange()` (external gov system call) is on line 21, after the scope check on line 17
- All error responses return generic "پرونده یافت نشد." (404) — no sensitive data leakage

### Root Cause (Defense-in-Depth Gap)

While not currently exploitable, the route had a defense-in-depth gap:

**Line 18 (original):**
```ts
const r=await db.consularRequest.findUnique({where:{id:p.data.requestId},select:{...}});
```

This second `findUnique` query did **not** re-apply consulate/branch scope. While protected by the prior `accessibleRequest()` check on line 17, if that check were ever removed or reordered in future maintenance, line 18 would become a direct IDOR via client-supplied `requestId`.

### Authorization Chain (Before Fix)

```
POST /api/admin/integrations/exchange
  1. requirePerm('case.review')          → 403 if missing
  2. getSession()                         → 403 if no session
  3. rateLimitShared                      → 429 if exceeded
  4. Zod validation (system, kind, requestId) → 400 if invalid
  5. accessibleRequest(s, requestId)      → 404 if no scope ✓ (scope enforced)
  6. db.consularRequest.findUnique({id})  → NO SCOPE (defense-in-depth gap)
  7. performExchange()                    → external gov call ✓ (after auth)
```

---

## 2. Remediation Applied

### Change: `app/api/admin/integrations/exchange/route.ts`

**Import addition (line 2):**
```ts
// Before:
import {accessibleRequest} from '@/lib/access';
// After:
import {accessibleRequest,requestScope} from '@/lib/access';
```

**POST route scope enforcement (lines 17-19):**
```ts
// Before:
if(!await accessibleRequest(s,p.data.requestId))return NextResponse.json({error:'پرونده یافت نشد.'},{status:404});
const r=await db.consularRequest.findUnique({where:{id:p.data.requestId},select:{...}});

// After:
if(!await accessibleRequest(s,p.data.requestId))return NextResponse.json({error:'پرونده یافت نشد.'},{status:404});
const sc2=await requestScope(s);if(!sc2)return NextResponse.json({error:'پرونده یافت نشد.'},{status:404});
const r=await db.consularRequest.findUnique({where:{id:p.data.requestId,...sc2.where},select:{...}});
```

### What the fix does

1. **Defense-in-depth:** The `findUnique` on line 19 now includes `...sc2.where`, applying the same consulate/branch scope filter as `accessibleRequest`. Even if line 17 is bypassed in the future, cross-consulate access is still blocked at the database query level.

2. **Fail-closed:** If `requestScope` returns null (inactive user, NONE scope), the route returns 404 before reaching the `findUnique`.

3. **No client override:** `sc2.where` is derived from the authenticated user's DB record (`consulateId` from `db.user.findUnique`), not from any client-supplied value.

4. **No behavior change:** Existing role restrictions (`case.review` permission), rate limiting, audit logging, and external integration behavior are unchanged.

### Authorization Chain (After Fix)

```
POST /api/admin/integrations/exchange
  1. requirePerm('case.review')          → 403 if missing
  2. getSession()                         → 403 if no session
  3. rateLimitShared                      → 429 if exceeded
  4. Zod validation                       → 400 if invalid
  5. accessibleRequest(s, requestId)      → 404 if no scope ✓
  6. requestScope(s)                      → 404 if null scope ✓ (NEW)
  7. db.consularRequest.findUnique({id,...sc2.where}) → SCOPED ✓ (NEW)
  8. performExchange()                    → external gov call ✓ (after auth)
```

---

## 3. Vulnerability Scenarios — Verified

| Scenario | Result | Evidence |
|----------|--------|----------|
| Finance c1 accessing c1 request | ALLOWED | `roleScope('FINANCE','c1')` = 'BRANCH', `sc2.where.consulateId='c1'` matches |
| Finance c1 accessing c2 request | BLOCKED | `sc2.where.consulateId='c1'` won't match c2 request → 404 |
| Finance c2 accessing c1 request | BLOCKED | `sc2.where.consulateId='c2'` won't match c1 request → 404 |
| Finance null consulateId accessing any | BLOCKED | `roleScope('FINANCE',null)` = 'NONE' → `requestScope` returns null → 404 |
| Unauthenticated request | BLOCKED | `getSession()` returns null → `requirePerm` returns null → 403 |
| Unauthorized role (no case.review) | BLOCKED | `requirePerm('case.review')` returns null → 403 |
| Client-supplied consulateId manipulation | BLOCKED | `consulateId` comes from DB via `requestScope`, not client input |
| Missing/malformed requestId | BLOCKED | Zod validation rejects empty, >64 chars, undefined → 400 |
| No external call when auth fails | VERIFIED | `accessibleRequest` (line 17) before `performExchange` (line 21); `govState` returns NOT_CONNECTED without config → `BLOCKED_NOT_CONNECTED` |
| Sensitive data in error responses | NOT LEAKED | All errors return generic messages only |

---

## 4. Test Results

### New Test File: `tests/exchange-idor.test.ts` (20 tests, all pass)

| # | Test Case | Status |
|---|-----------|--------|
| 1 | Authorized Finance c1 user — roleScope returns BRANCH | PASS |
| 1b | Authorized Finance c1 — accessibleRequest returns c1 request | PASS |
| 1c | Authorized Finance c1 — requestScope returns BRANCH with consulateId | PASS |
| 2 | Finance c1 cannot access c2 request | PASS |
| 2b | Finance c1 branchFilter limits to c1 not c2 | PASS |
| 3 | Finance c2 cannot access c1 request | PASS |
| 4 | Finance c1 scope is BRANCH not GLOBAL | PASS |
| 4b | Only SUPER_ADMIN has GLOBAL scope | PASS |
| 5 | Finance null consulateId — fail-closed NONE scope | PASS |
| 5b | Finance null consulateId — accessibleRequest returns null | PASS |
| 5c | Finance null consulateId — requestScope returns null | PASS |
| 6 | Unauthenticated — requirePerm returns null → 403 | PASS |
| 7 | CITIZEN has no case.review permission | PASS |
| 7b | CITIZEN roleScope returns NONE | PASS |
| 7c | IT_ADMIN roleScope returns NONE, no case.review | PASS |
| 8 | consulateId from DB, not client input | PASS |
| 8b | Finance c1 gets branch filter for c1 only | PASS |
| 9 | Missing requestId — zod rejects empty string | PASS |
| 9b | Malformed requestId — zod rejects >64 chars | PASS |
| 9c | Missing requestId — zod rejects undefined | PASS |
| 10 | No external call when NOT_CONNECTED — BLOCKED_NOT_CONNECTED | PASS |
| 10b | govState returns NOT_CONNECTED without config | PASS |
| 10c | performExchange called only after accessibleRequest | PASS |
| 11 | Error responses are generic — no sensitive data leaked | PASS |
| 11b | minimizeSubject excludes phone, address, passportNumber | PASS |

### Existing Test Files (all pass)

| Test File | Pass | Fail |
|-----------|------|------|
| `tests/gov-exchange.test.ts` | 10 | 0 |
| `tests/gov-integration.test.ts` | 5 | 0 |
| `tests/rbac.test.ts` | 18 | 0 |
| `tests/finance.test.ts` | 19 | 0 |
| `tests/manual-payment.test.ts` | 2 | 0 |
| `tests/stage38-finance-gate.test.ts` | 7 | 0 |
| **Total** | **81** | **0** |

### TypeScript Checks

| Project | Command | Result |
|---------|---------|--------|
| Main project | `npx tsc --noEmit` | 0 errors |
| Android app | `npx tsc --noEmit` | 0 errors |

### ESLint

| File | Command | Result |
|------|---------|--------|
| `app/api/admin/integrations/exchange/route.ts` | `npx eslint` | 0 errors |

---

## 5. Related Risk Review

A read-only review of other routes using direct `findUnique({where:{id:...}})` or equivalent client-controlled record lookups was performed (from Phase 3C). Additional possible IDOR findings:

| Route | Line | Issue | Status |
|-------|------|-------|--------|
| `/api/admin/integrations/exchange/route.ts` | 19 | **FIXED** — scope now applied via `...sc2.where` | REMEDIATED |
| `/api/admin/integrations/exchange/route.ts` | 10 | GET route — `accessibleRequest` called before `govExchange.findMany` | SAFE |
| `/api/invoices/route.ts` | 7 | `db.consularRequest.findUnique({trackingCode})` — public tracking by design | PARTIAL (by design) |
| `/api/track/route.ts` | 5 | `db.consularRequest.findUnique({trackingCode})` — public tracking by design | PARTIAL (by design) |
| `/api/documents/[id]/route.ts` | 3 | `db.document.findUnique({id})` before scope check — timing side-channel | LOW |

No additional implementation changes are recommended at this time without separate approval.

---

## 6. Conclusion

**Phase 3D remediation complete.**

The Exchange API route was already protected against IDOR via `accessibleRequest()` called before any external call or sensitive data access. A defense-in-depth improvement was applied: the `findUnique` query now includes `...sc2.where` (consulate/branch scope) from `requestScope()`, ensuring cross-consulate access is blocked at the database level even if the higher-level check is bypassed in future maintenance.

No existing role restrictions were weakened. No unrelated integration behavior was changed. No external integration calls occur before authorization is complete. All error responses remain generic.

**Backup:** `C:\Users\PC\AppData\Local\Temp\kilo\acms-backup-phase3d-20261205-234752`

**No production access. No database modifications. No unrelated feature changes.**
