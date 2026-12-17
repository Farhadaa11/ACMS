# ACMS Complete System Architecture Proposal — Phase 3 (Inspection & Requirements)

- **Status:** Architecture proposal for owner review. **No implementation is authorised by this document.**
- **Inputs:** Phase 1 baseline (`docs/ACMS-INTEGRATION-BASELINE.md`), Phase 2 Kotlin plan (`docs/ANDROID-KOTLIN-API-INTEGRATION-PLAN.md`), direct source inspection of the workspace, the Expo app, and a temporary external clone of `Farhadaa11/acms-app` @ `94817c9`.
- **Evidence rule:** every “exists” claim below cites code. Where a page/route/model exists but its wiring was not traced end-to-end, it is marked IMPLEMENTED-BUT-NOT-VERIFIED or UNKNOWN — presence of a file is never treated as proof of a working feature.

Classification legend: ✅ IMPLEMENTED-AND-VERIFIED · ◐ PARTIALLY IMPLEMENTED · 🟡 IMPLEMENTED-BUT-NOT-VERIFIED · ▢ PLACEHOLDER/STUB · ⧉ DUPLICATED · ✗ INCOMPATIBLE · — MISSING · ⚠ SECURITY RISK

---

## 1. Executive summary

ACMS today is **one mature Next.js backend + web app** (153 API routes, DB-backed RBAC, hash-chained audit, encrypted document storage, workflow engine, invoice/payment, staff/super consoles, 160 backend tests), **one functional Expo Android app** (real API, payments/appointments/forms, 30 tests, but no native camera face/video), and **one Kotlin skeleton** (welcome/login/forgot/portal-stub against an incompatible invented contract). The three clients do not share one contract today; the backend is the only credible source of truth.

The four structural problems that must be resolved before any new feature work:

1. **Canonical-client ambiguity (Android):** Expo is functionally ahead; Kotlin is the intended future but implements ~5% of the surface against a wrong API. Cut-over must be gated on verified parity (§14).
2. **No generic draft/resume:** only passport applications have a server-side `DRAFT`; all other services lose form progress on navigation/logout (Expo keeps a device-local draft only). The mandatory save/resume requirement (§11) needs a backend draft model — none exists.
3. **Biometric truthfulness gap:** OCR has no confidence/provider reporting; face matching is in-house heuristics with client-computed descriptors; video upload performs **no liveness analysis** and trusts client-declared duration; three conflicting duration rules (3–60s route, 15–20s lib, required 10–25s) and two dead, contradictory `canGenerateInvoice` gates exist. Nothing may be labelled “passed” without a real provider (§15–18).
4. **Finance isolation is currently inverted for documents:** RBAC correctly excludes FINANCE from biometric review and identity-doc *review*, but `FINANCE_VISIBLE_CATEGORIES` deliberately includes **all** document categories (owner decision recorded in code), so FINANCE can download identity documents via `GET /api/documents/[id]`. This directly conflicts with the new mandatory finance restriction and needs an explicit owner decision (now APPROVED as D-02) plus field-level API redaction (§13–14).

Target: one backend, one database (PostgreSQL production / SQLite dev, parity-locked schemas), one versioned API contract consumed identically by Web, Expo (interim), and Kotlin (target native), with draft/resume, staff working copies, finance isolation, and honest video/liveness states as first-class backend concepts — not client-side behaviour.

## 1A. Owner-approved decisions (2026-12-13) — incorporated

The owner approved D-01…D-06 on 2026-12-13 (owner numbering; mapping to this proposal's original IDs in `docs/ACMS-ARCHITECTURE-DECISIONS-REQUIRED.md`). **D-07…D-12 and T-01 (document taxonomy) remain UNRESOLVED.** “Approved” below means the *decision* is settled; the *implementation* is still proposed work (§25 phases), clearly separated from verified current behaviour.

| Owner ID | Approved decision | Verified current implementation | Proposed implementation (missing today) |
|---|---|---|---|
| D-01 | Kotlin = future canonical Android; Expo preserved until parity + release acceptance | Expo functional vs real backend; Kotlin skeleton incompatible | Kotlin contract repair + parity modules (§7, Phase-2 plan) |
| D-02 | FINANCE: invoices/amounts/payment status/strictly-necessary refs only; no identity/biometric/video/OCR/full-form access | ⚠ **Exposure:** `FINANCE_VISIBLE_CATEGORIES` includes ALL document categories (`lib/service-docs-core.ts:94`); FINANCE can download identity documents via `GET /api/documents/[id]`. Biometric review/face-photo/doc-grants already exclude FINANCE | Receipt-only visibility + finance-scoped field-whitelisted APIs + regression tests (§14) |
| D-03 | Invoice timing configurable **per service by an authorised administrator** | On-demand any-status issuance; two dead contradictory gates | Per-service server-enforced policy in `POST /api/invoices`; dead gates removed (§19) |
| D-04 | Provider unavailable ⇒ authorised manual review; never false success | OCR fail-closed; face gray-zone→human; video `REQUIRES_LIVE_CHALLENGE`; no verdict lifecycle for video/OCR-confidence | Uniform manual-routing with reasons/audit across OCR/face/video (§18). *Provider selection itself remains open (§26)* |
| D-05 | Video **10–25 s inclusive, validated independently by the server** | 3–60 s client-declared (route/component), 15–20 s (lib); no probing; ref in `AuditLog.detail` | Configured 10–25 s policy + server-side media probing + `VideoEvidence` model (§15–17) |
| D-06 | Postal: **manual shipment + tracking-number registration first**, provider-API-ready architecture | Missing entirely (pickup only; transfers ≠ postal) | `PostalShipment` lifecycle with manual entry (§20) |
| R-01 | Shared **server-side** drafts/resume across Web+Android devices | Passport-only server `DRAFT`; Expo device-local drafts; web none | Generic draft model/API (§11) |
| R-02 | Staff workspaces **separate** from authoritative citizen application | Staff edit the authoritative request directly; no notes/snapshot entity | Internal notes + versioned snapshots, reference-not-copy (§12) |

## 2. Current system inventory

### 2.1 Backend (Next.js 15.5.29, React 18, Prisma 5.22, Node ≥20.9)

| Component | Status | Evidence |
|---|---|---|
| API surface | ✅ 153 `route.ts` under `app/api/` (admin 61, auth 21, account 17, mobile 10, requests 6, cron 5, appointments 5, pay 3…) | `app/api/**` |
| Web auth | ✅ `jose` HS256 cookie `acms_session` 8h, `sessionVersion` revocation, role re-read from DB | `lib/auth.ts:51-88` |
| Mobile auth | ✅ opaque 256-bit tokens, HMAC-hashed, rotation + reuse-detection, CITIZEN-only, `x-acms-channel: mobile` required on `getSession()` routes | `lib/mobile/session-core.ts`, `lib/auth.ts:56-68` |
| RBAC | ✅ 13 roles, ~31 permissions, per-user `+/-` deltas, GLOBAL/BRANCH/DEPARTMENT scopes; static guard test | `lib/rbac-core.ts`, `lib/access.ts`, `tests/api-route-guards.test.ts` |
| Middleware | ✅ CSRF + CSP nonce + security headers (no auth by design) | `middleware.ts`, `lib/csrf-core.ts`, `lib/csp-core.ts` |
| Rate limiting | ✅ DB-backed `RateBucket` widely applied; ⚠ in-memory fallback on DB error; some authenticated GETs unlimited | `lib/ratelimit-shared.ts` |
| Audit | ✅ hash-chained `AuditLog` (`prevHash/hash`), `writeAuditTx`, security events | `lib/audit-chain.ts` |
| Workflow engine | ✅ DB-driven definitions/versions/steps/instances, distinct-approver rule, SLA, optimistic `rev` | `prisma/schema.postgres.prisma:1073-1142`, `lib/workflow-*.ts` |
| Case lifecycle | ✅ 13 canonical statuses + transition table (see §10) | `lib/request-status.ts:2-29` |
| Invoice/payment | ✅ tariff→invoice (USD cents→IRR), gateway/manual/demo modes, finance approve/reject, receipt OCR cross-check | `lib/invoice.ts`, `lib/finance-core.ts`, `app/api/pay/**` |
| Appointments | ✅ slots/recommend/book/cancel/reschedule, slip HTML | `app/api/appointments/**` |
| Notifications | ◐ Email (Resend, verified-address only) + Rubika bot + in-app `Message` feed; SMS deliberately disabled; no push; no per-citizen preferences | `lib/notifications/service.ts:20-31` |
| Documents/storage | ✅ AES-256-GCM at rest, `storage/documents/` (0600, random names), ClamAV scan, authenticated grant-scoped serving; ⚠ public immutable media route exists for gallery only; orphaned plaintext-capable `lib/storage.ts` (missing `@aws-sdk/client-s3`) | `lib/docs.ts`, `app/api/media/[id]/route.ts` |
| OCR | ◐ optional self-hosted `ACMS_OCR_URL`; fail-closed `MANUAL_REQUIRED`; MRZ checksum validation; **no confidence, no provider/version**; dead duplicate adapters that throw | `lib/identity/ocr.ts`, `lib/identity/mrz.ts` |
| Face/liveness (auth) | ◐ real server re-analysis of yaw/pitch traces + heuristic anti-spoofing + 3-band match; ⚠ client-computed descriptors, anti-spoofing uncertified (stated in code) | `lib/face/core.ts`, `liveness.ts`, `anti-spoofing.ts`, `challenge-session.ts` |
| Video verification | ◐→✗ untracked route/component; 3–60s client-declared duration; format/scan checks only; `liveness:'REQUIRES_LIVE_CHALLENGE'`; ref stored in `AuditLog.detail`, **no model** | `app/api/account/verification-video/route.ts:53-81` (untracked) |
| Drafts | ◐ passport-only server `DRAFT`; ✗ no generic draft API/model; web has no client draft | `app/api/passport/applications/**` |
| Postal delivery | — **Missing.** `transfers` = money transfers + gov-inquiry, not document post. Only a `POSTAL` invoice fee line + disabled `DOCUMENT_SHIPPING` routing event exist | `app/api/transfers/**`, `lib/stage38-billing` tests |
| OpenAPI | ✗ two divergent hand-written files, neither generated from 153 routes | `contracts/openapi.yaml` (8,587 B) vs `docs/openapi.yaml` (1,944 B) |
| Tests | ✅ 160 files `tests/` + 4 root (duplicated names) + 30 Expo; ⚠ root `npm test` is a manual file list | `tests/**`, `package.json` |

### 2.2 Database

- Three parity-locked live schemas (`schema.prisma` SQLite, `schema.postgres.prisma`, generated `schema.sqlite-source.prisma`) enforced by `tests/schema-parity-all.test.mjs`; plus legacy unused `prisma/postgresql/schema.prisma` ⧉. No Prisma enums (status = `String`) — drift risk, mitigated only by code constants.
- Migrations: SQLite `prisma/migrations/` (6) via `db:push` in dev; PostgreSQL only `init` + out-of-band `prisma/postgres-constraints/001–013*.sql` — ⚠ real drift surface (parity test covers model bodies, not constraints/migration history).
- ≈60 models. Relevant existing entities are inventoried in §22; notably **absent**: generic ApplicationDraft/FormVersion, VideoEvidence/LivenessResult, structured OCRResult, face-comparison result, staff working copy/internal note, postal shipment.

### 2.3 Web application (Next.js App Router, 24 pages)

Public: `/`, `/visa`, `/exchange`, `/history[/[slug]]`, `/passport`, `/offline`. Auth: `/login`, `/register`, `/signup`, `/face-login`*, `/password-recovery`, `/email-verification`, `/change-password`. Citizen: `/account` (identity docs, my requests, family, payments, messages, profile, Rubika link), `/portal/my-applications`, `/portal/verification-video`*, `/documents/[requestId]`, `/pay`, `/messenger`. Staff: **two shells** — `/dashboard` (operational: overview/requests/services/citizens/staff/consulates/announcements/complaints/audit/payments/reports/settings via `components/AdminModules.tsx`, plus `/dashboard/service/[code]` queue and `/dashboard/transfers`) and `/super` (16 permission-gated admin tabs, 20 `components/super/*` panels). (* = untracked new work.)

Verified gaps: no dedicated finance shell (finance embedded in dashboard payments section + super tariff/rate tabs); two-person approvals API has **no traced staff UI**; duplicate audit viewers; legacy status-`PATCH` and workflow-engine are two parallel control paths; archive/issue/print routes exist with no traced dedicated UI buttons (🟡).

### 2.4 Expo Android (`android-app/`, Expo 54 / RN 0.81.5, `af.gov.acms.mobile`)

✅ Real backend integration: configurable HTTPS base URL (single source `origin.ts`, dev-loopback exception only), SecureStore token pair + deviceId, single-flight refresh, login outcomes (tokens/MFA/face-required→web handoff+`face-complete`), 3-step password recovery, service catalogue + schema-driven forms + device-local drafts, idempotent `POST /api/requests`, appointments, document upload (`POST /api/documents`), invoices + gateway/manual payments (strict gateway-URL deny-list, never sends amount), messages, profile/phone verification, devices/logout-all, biometric app-lock (60s grace/15min idle), sensitive-screen capture prevention. ✗ No native face capture (`expo-camera` absent), no video, no identity-document/OCR screen, no offline server sync. 30 contract tests.

### 2.5 Kotlin Android (`Farhadaa11/acms-app`, inspected externally)

▢/✗ Skeleton: 4 routes (welcome/login+register-tab/forgot/portal-stub), Retrofit+Moshi+OkHttp with HTTPS-only client, AndroidKeyStore-encrypted single-token session, i18n fa/ps/en strings in code. ✗ Wrong base URL (`https://acms-api.mfa.gov.af/v1/`, no `/v1` backend), snake_case DTOs, no `deviceId`, no refresh/logout-revocation, no auth interceptor, 1-step recovery stub, 4-field registration incompatibility, template `applicationId com.aistudio.applet.kyluqn`, no camera/media/deps enabled (CameraX catalogued but commented), CI publishes **debug-signed** APK as release ⚠. Full analysis: `docs/ANDROID-KOTLIN-API-INTEGRATION-PLAN.md`.

## 3. Verified implementation status (summary)

**Verified working (code-traced):** web+mobile auth incl. MFA/WebAuthn/OTP, RBAC/scope enforcement, case lifecycle + workflow engine + two-person approval API, appointments, invoice issue + gateway/manual payment + finance decision, document upload/encrypt/scan/review, identity-doc upload with OCR status, face challenge (web) with server re-analysis, staff review queue with audited decisions, audit hash-chain, email/Rubika/in-app notifications, Expo citizen flows listed in §2.4.

**Implemented-but-not-verified:** workflow auto-start on submission (no caller traced; manual `kind:'start'` only — UNKNOWN), gateway-callback-only path to `paymentStatus='PAID'` (traced `PAID` writers are finance-approval), staff UI for approvals/archive/issue/print, `CANCELLED` request-status writer (reserved in exclusion lists only).

**Partial/stub/missing:** generic drafts+resume (§11), structured OCR results, provider-backed face comparison naming, video evidence model + server media validation + liveness provider, staff working copies/internal notes, postal module, push notifications, per-citizen notification preferences, single authoritative OpenAPI, Kotlin everything beyond auth screens.

**Duplicated/conflicting sources of truth:** 3 OCR stacks (1 live, 2 dead); 3 video-duration rules; 2 dead `canGenerateInvoice` gates (mutually contradictory, one circular); legacy status PATCH vs workflow engine; 2 OpenAPI files; 2 staff shells + 2 audit viewers; 4 Prisma schemas (3 live); nested full-repo copy `New folder/` inside the tree ⧉; `integration-staging/` mobile-auth templates duplicating live `lib/mobile/*`.

## 4. Target architecture (principles)

1. **One backend, one database, one contract.** Next.js routes stay the system of record; a single generated/regenerated OpenAPI (`contracts/openapi.yaml`) is derived from route schemas and consumed by Web/Expo/Kotlin. No platform invents endpoints, fields, or business rules.
2. **Server-enforced authorization at three levels:** route role/permission → record scope (branch/owner) → field-level redaction (finance, biometric secrets via existing `stripSecrets`). UI hiding is never the control.
3. **Explicit lifecycle axes kept separate:** application `status`, `paymentStatus`, `Invoice.status`, `identityReview`, workflow `WorkflowInstance`, verification states — never collapsed into one score/status (§10, §18).
4. **Honest verification states:** absence of a provider yields `pending_provider`/`MANUAL_REVIEW_REQUIRED`/`REQUIRES_LIVE_CHALLENGE`, never success (§15–18).
5. **Files by reference, never by value:** drafts/working copies reference encrypted document blobs; no sensitive bytes in JSON, audit text, or client storage (§11–12).
6. **Kotlin is the target native app; Expo is the interim reference** until §14 acceptance passes. No big-bang replacement.

## 5. Backend module map (target; per-module contract essentials)

Modules = route groups + service libs that already exist; new modules marked NEW. Each module: responsibility → current → required → entities → security → tests (acceptance in §27).

| Module | Responsibility | Current → Required | Entities |
|---|---|---|---|
| Auth & sessions | Web cookie, mobile bearer pair, MFA/WebAuthn/OTP, recovery, device sessions | ✅ → keep; Kotlin consumes per Phase-2 plan | `User`, `MobileSession/Device`, `WebAuthn*` |
| Citizen profile & identity | Profile, applicant/family identity, household | ✅ → keep | `User`, `ApplicantProfile`, `FamilyMember` |
| Catalogue & forms | Services, tariffs, `formSchema`, official-form mapping | ✅ → add form **versioning** (NEW field) for draft safety | `Service`, `Tariff` |
| Applications & cases | `ConsularRequest` CRUD, lifecycle, events | ✅ → add generic draft lifecycle (§11) | `ConsularRequest`, `RequestEvent` |
| **Drafts (NEW)** | Server-side save/resume, autosave, conflict detection, expiry | ✗ (passport-only) → §11 | `ApplicationDraft` (proposed) |
| Documents | Upload/version/review/scan, identity docs | ✅ → structured OCR linkage (§9) | `Document`, `Applicant/FamilyIdentityDocument` |
| OCR processing | Extraction adapter, per-field confidence, warnings | ◐ → structured result contract (§18) | `OCRResult` (proposed; today JSON blob) |
| Face verification | Challenge sessions, 3-band decision, gallery | ◐ → named provider-neutral result; provider *selection* still open (D-04 fallback approved) | `FaceChallenge/Profile`, `FaceCheck` |
| Video & liveness | Upload, server probing, provider/manual verdict | ◐/✗ → `VideoEvidence`+`LivenessResult` models, unified 10–25s duration (D-05 APPROVED) | proposed §22 |
| Appointments | Slots, booking lifecycle | ✅ | `Appointment`, slot models |
| Invoices & payments | Issue/reuse/void, gateway/manual, finance decision | ✅ → per-service timing policy (D-03 APPROVED); finance field-level API (D-02) | `Invoice`, `Payment` |
| **Postal delivery (NEW)** | Address, fee, handover, tracking, delivery states | — → §20 | `PostalShipment` (proposed) |
| Notifications & messaging | Email/Rubika/in-app `Message`, routing | ◐ → per-citizen prefs (decision), archive/issue enqueue parity | `Message`, `BotSetting`, queues |
| Staff assignments & reviews | Queue, assign, workflow actions, identity/face review | ✅/◐ → internal notes + working copy (§12), approvals UI | `RequestAssignment`, `RequestApproval`, `AssignmentHistory` |
| Audit & reporting | Hash-chain audit, security events, reports/exports | ✅ → finance-safe report scoping | `AuditLog`, `SecurityEvent` |

## 6. Web module map (existing → target)

Existing pages map 1:1 onto the required 26 modules with these deltas: (1) public catalogue ✅ `/`; (2) registration/login ✅; (3) citizen dashboard = `/account` + `/portal/my-applications` ◐ (unify entry); (4) profile ✅ `/account`; (5) service selection ✅ signup/dashboard; (6) forms ✅ dynamic + official; (7) **drafts/resume ✗** (passport draft entry only) → §11 UI (“My Applications → Continue”, autosave indicator, step restore); (8) documents ✅ `/documents/[requestId]` + identity-docs in `/account`; (9) OCR status/correction ◐ (status+matches shown to citizen; correction is staff-side today — citizen correction UI needs the D-07 contract decision); (10) face capture ✅ web challenge (`/face-login`, signup flow); (11) video ✅-untracked (`/portal/verification-video`, `VideoVerification.tsx`) → §15 hardening; (12) liveness status ◐ (honest `REQUIRES_LIVE_CHALLENGE`); (13) appointments ◐ (citizen booking UI is Expo-first; web has staff calendar + slots API); (14–15) invoice/payment ✅ `/pay` + account payments tab; (16) tracking ✅ `/portal/my-applications` + progress API; (17) postal ✗ → §20; (18) messages ✅ account tab + messenger link; (19–26) staff: dashboard `/dashboard` + `/super` ✅ with gaps in §2.3 (finance shell, approvals UI, audit duplication). **No new web app is proposed** — modules are completed in place.

## 7. Kotlin Android target package map (proposal)

Current Kotlin package is a single-module skeleton (`com.example.*`). Target (incremental, no rewrite of working auth UI): rename to `af.gov.acms.mobile`, keep Compose/MVVM/`StateFlow`, then grow by feature packages inside the app module first (multi-module Gradle split only when build times justify — decision D-09). Repository pattern with one `core:network` client (§Phase-2 plan §3.4); no DI framework today (manual `MainActivity` wiring) — introducing Hilt is optional and **not** required; keep constructor wiring until a module needs scoping (justified deviation from the suggested `core:*` split).

| Proposed package | Screens/data | APIs (existing) | Permissions |
|---|---|---|---|
| `core/network` | Retrofit/OkHttp/Moshi, auth+channel interceptors, refresh `Authenticator`, error envelope | all below | INTERNET |
| `core/security` | Encrypted token/device/draft store, app-lock | — | USE_BIOMETRIC |
| `core/designsystem` | Existing theme/components/i18n strings (extend) | — | — |
| `feature/authentication` | Welcome/login/register-tab/MFA/face-handoff/recovery×3 (exists, contract-fixed) | `mobile/auth/*`, `password-recovery/*`, `auth/register` (web handoff interim) | — |
| `feature/dashboard` | Portal home (today stub) | `account`, `my/applications`, `mobile/messages` | — |
| `feature/profile` | View/edit, phone verify, devices, logout-all | `account`, `mobile/devices`, `mobile/auth/me` | — |
| `feature/services` | Catalogue + dynamic forms + drafts | `services`, `requests` | — |
| `feature/applications` | My applications, progress, tracking | `my/applications`, `requests/progress`, `track` | — |
| `feature/drafts` | Resume list/step-restore (NEW backend §11) | draft API (proposed) | — |
| `feature/documents` | Capture/gallery upload, checklist | `documents`, `account/identity-docs` | CAMERA (capture) |
| `feature/ocr` | OCR status/matches display (no local OCR claims) | identity-docs responses | — |
| `feature/faceverification` | Interim browser handoff; native frames later (§17) | `auth/face/*`, `mobile/auth/face-complete` | CAMERA (native phase) |
| `feature/videverification` | Record/preview/retake/upload/status | `account/verification-video` (after backend unification) | CAMERA+RECORD_AUDIO |
| `feature/appointments` | Slots/recommend/book/cancel/reschedule | `appointments/**` | — |
| `feature/invoices` + `feature/payments` | Invoice lookup, gateway open, manual receipt | `invoices`, `pay/**` | CAMERA/gallery (receipt) |
| `feature/tracking` + `feature/delivery` | Case tracking; postal (NEW backend) | `track`, `progress`; postal (proposed) | — |
| `feature/messages` | Feed (poll; push only if D-08 approves FCM) | `mobile/messages` | POST_NOTIFICATIONS (if push) |

Upload manager: single-flight, no auto-retry for writes, manual retry with preserved Idempotency-Key where the route supports it, WorkManager only for deferred video/document uploads after restart (status restored from server `GET` where available, else local queue marked unverified). Offline drafts: encrypted local cache mirroring server draft `version` (§11) — never the system of record.

## 8. Expo inventory & role

Expo remains the **reference implementation** for citizen flows until Kotlin passes §14: catalogue/forms/drafts-local, idempotent submission, appointments, payments, messages, profile/devices, recovery, app-lock. Its known ceilings: face via browser, no video, device-local drafts only, consulateId via env. Nothing in Expo is copied blindly — file/endpoint contracts are ported, UX reimplemented natively; Expo source is preserved untouched throughout.

## 9. Documents, OCR & identity architecture

Per-type today: passport (MRZ TD3 checksums `lib/identity/mrz.ts`, expiry), paper/e-Tazkira + Amayesh (backend types `TAZKIRA|PASSPORT|AMAYESH`; paper-vs-electronic split **not** explicit — D-02). Upload: multipart, ≤5MB, PDF/image sniff, ClamAV, encrypted storage, versioned `Document` rows; identity docs separate (`ApplicantIdentityDocument`, side `FRONT|BACK|VISA_PAGE`, SHA-256 dedupe, `ocrStatus`, server-computed `matches{}`). OCR: single live adapter path (`ACMS_OCR_URL`, allowlisted fields ≤180 chars, HTTPS-only prod, 20s/64KB caps) returning `EXTRACTED|MANUAL_REQUIRED|ERROR` with **no confidence/provider** — target contract (§5): per-field `{value, confidence}` + provider/model + warnings, stored in a structured result linked to the document, staff-correctable with audit (correction writes a new versioned result, never overwrites evidence). Face portrait: extracted server-side from document/face photos in the existing face stack; similarity (distance bands) and OCR confidence are **separate fields forever** — UI must render them in separate, labelled panels. Unavailable provider ⇒ `MANUAL_REVIEW_REQUIRED`, quality failures ⇒ recapture/manual review, never identity rejection by score alone (§18).

## 10. Complete application workflow (verified mapping)

```
Registration (web signup /register|/signup + live-face REGISTER challenge, photo+descriptor, consents)
 → email verification → login (password [+MFA] [+face] | WebAuthn | OTP)
 → profile completion → service selection (catalogue, nationality-gated)
 → application create (POST /api/requests + Idempotency-Key → SUBMITTED)
     └─ passport flow instead: POST passport draft (DRAFT) → PATCH edits → submit → SUBMITTED | IDENTITY_REVIEW*
 → documents upload (+identity docs/OCR) → staff DOCUMENT review (APPROVED|REJECTED|NEEDS_CORRECTION)
 → case review: SUBMITTED→DOCUMENTS_RECEIVED→UNDER_REVIEW→DOCUMENTS_COMPLETED
 → NEEDS_CORRECTION loop (citizen re-uploads; staff moves back)
 → EXPERT_APPROVED → MANAGER_APPROVED (two-person gate only for READY_FOR_PICKUP/COMPLETED when env-flagged)
 → workflow engine steps (optional, manual start) run in parallel with gates (payment/docs)
 → IN_PROGRESS → ARCHIVED (archive route: docs approved + PAID/zero-fee) → ISSUED (issue route)
 → READY_FOR_PICKUP → COMPLETED (terminal)
Payment axis (parallel): UNPAID →(pay start)→ PENDING_APPROVAL →(finance)→ PAID | →UNPAID on reject
Invoice: on-demand issue/reuse (any status traced today; per-service configurable timing APPROVED as D-03) — NOT step-triggered today
Identity axis (parallel): NONE→PENDING→APPROVED|REJECTED (rejection forces REJECTED)
Appointment: independent booking linked optionally to a request
Video: citizen uploads evidence-video at verification step; liveness = separate live challenge
Postal: MISSING (§20) — today: pickup only (READY_FOR_PICKUP)
```
*`IDENTITY_REVIEW` and `DRAFT` are off-canonical written values (not in `REQUEST_STATUSES`); `CANCELLED` is reserved-only. Guards: `COMPLETED` terminal; `REJECTED` super-admin override only; `ARCHIVED/ISSUED` unreachable via generic PATCH/workflow.*

Failure paths verified: validation 400 `{fields}`, identity-docs gate 409 `{missingDocs}`, duplicate 409, correction loop, payment reject→UNPAID→repay, workflow RETURN/REJECT with reason ≥5 chars, SLA breach events (no auto status change).

## 11. Draft & resume design (mandatory feature)

**Today (verified):** passport-only server draft (`DRAFT`, incomplete formData JSON, citizen PATCH while `DRAFT`, submit → `SUBMITTED|IDENTITY_REVIEW`); Expo device-local per-service form drafts (SecureStore, ≤12KB, no TTL/sync); web: none. **Required:** generic server-side drafts for all services, identical on Web/Android.

**Approved requirement R-01 (2026-12-13):** drafts are **server-side and shared across devices** — a citizen who starts on Web resumes the identical draft on Android (and vice versa) via “My Applications → Continue”. Device-local storage may cache for offline/network-interruption tolerance but is never the system of record; the server draft `version` (§11 model) arbitrates conflicts.

**Proposed model (backend, additive):** reuse `ConsularRequest` as the draft container (status `DRAFT` generalised) **or** a dedicated `ApplicationDraft` 1:1 with a future request — recommendation: dedicated entity so a draft is *not* a case (no tracking-code visibility to staff queues, no invoice/payment possible), converted atomically to `ConsularRequest` on submit with the client-supplied idempotency key stored on the draft. Fields: `id, userId(owner), serviceId, formSchemaVersion, currentStep, completedSteps[], formData(document refs only for files), version(int, optimistic lock), clientSubmissionId(unique per owner), expiresAt, createdAt/updatedAt, submittedRequestId?`. Documents attach via existing encrypted `Document`/`ApplicantIdentityDocument` rows referencing `draftId` pre-submission, re-pointed to `requestId` on submit (single transaction).

**Lifecycle (subset justified by current statuses):** `DRAFT` (editable) → autosave bumps `version` → `READY_FOR_SUBMISSION` is *derived* (validation pass), not stored → `SUBMITTED` (terminal for draft; creates request) · expiry → `EXPIRED` (purge job, files retained per retention policy or deleted with audit) · abandon → `CANCELLED` (citizen-initiated only). Post-submission states (`UNDER_REVIEW…COMPLETED`) belong to the request, not the draft — mapping: draft `DRAFT` ≙ pre-`SUBMITTED`; citizen-editable only in draft; `NEEDS_CORRECTION` reopens *documents/form on the request* (existing loop), optionally spawning a linked “correction draft” (decision D-10).

**Save semantics:** autosave on step-complete + debounce (e.g. 800ms after last edit, `PUT` with `If-Match: version` → 409 `VERSION_CONFLICT` with server copy returned, client offers keep-mine/keep-server — never silent overwrite); explicit Save button same endpoint; network failure ⇒ local encrypted queue (Web: sessionStorage+IndexedDB? — decide minimal: in-memory + `beforeunload` beacon is **not** reliable; Expo: SecureStore queue exists conceptually) retried on reconnect, draft survives browser/device kill *server-side* once any save acked. Form-version change on resume ⇒ migrate known fields, surface changed/removed fields, require re-confirmation of changed step. Submit: `POST …/submit {idempotencyKey}` in one transaction (draft→request, docs re-point, event+audit, draft consumed) — duplicate key returns the original request (existing `POST /api/requests` semantics preserved). **Proposed endpoints (do not exist today):** `POST/GET /api/account/drafts`, `GET/PATCH /api/account/drafts/[id]`, `POST /api/account/drafts/[id]/submit`, `DELETE /api/account/drafts/[id]` — bearer/cookie citizen-owner only, `private,no-store`, rate-limited like identity-docs.

## 12. Staff working copy & internal save design

**Today (verified):** no working-copy/snapshot/internal-note entity. Staff act directly on the authoritative request (status PATCH, workflow actions, doc review, assignment via `RequestAssignment`/transfers desk, `RequestEvent` history, approvals). Any staff edit *is* the case.

**Approved requirement R-02 (2026-12-13):** staff working copies/review workspaces must remain **separate** from the authoritative citizen application — the design below (internal notes + immutable snapshots applied back transactionally) implements exactly that; the citizen application stays the single system of record throughout.

**Proposed (reference-first):** (a) **Internal notes** — new append-only `InternalNote{requestId, authorId, body, createdAt}` visible to staff roles only, never synced to citizen `Message` feed (separate table/route; citizen-visible messages remain the existing `Message` flow). (b) **Review workspace = versioned snapshots on demand**: `CaseSnapshot{requestId, createdBy, reason, formDataHash, documentRefs[], fieldOverrides?}` created explicitly (“Save working copy”) capturing hashes+refs, **not duplicate file bytes** (documents referenced by id+sha256; a true byte copy only for legal hold/export, via the existing encrypted store with its own audit). Staff edits in workspace stay *proposed* until “apply” writes them to the request in one audited transaction (diff stored in `AuditLog.detail` + `RequestEvent`). Original remains authoritative at all times; snapshots are immutable once created; compare view = snapshot vs current request field diff. (c) Assignment already exists (`RequestAssignment`, branch/global desks) — add “return for correction” already covered by `NEEDS_CORRECTION` + note. Resume-after-interruption = workspace autosave same as §11 (staff-scoped `version`). Every create/apply/export/assign audited; export of identity bytes requires `DocumentAccessGrant`-style ticket (existing pattern) — no bulk download endpoint.

## 13. RBAC & permission matrix (current vs target)

Current roles (13): `SUPER_ADMIN` (all perms), `IT_ADMIN`, `CONSULAR_ADMIN`, `DEPT_MANAGER`, `OFFICER`, `PASSPORT/MEDIA/MARRIAGE/STUDENT/DOCUMENTS_OFFICER`, `FINANCE`, `SUPPORT_OFFICER`, `CITIZEN`. Requested target roles map as: STAFF→`OFFICER`+dept officers, DOCUMENT_REVIEWER→`DOCUMENTS_OFFICER`+`case.review`, BIOMETRIC_REVIEWER→new permission `biometric.review` (today: `SUPER_ADMIN|CONSULAR_ADMIN+case.review` hard-coded in `canReviewBiometricEvidence`), SUPERVISOR→`DEPT_MANAGER/MANAGER_APPROVED` step approvers, FINANCE→`FINANCE`, POSTAL_OPERATOR→**new role** (with postal module), ADMIN→`CONSULAR_ADMIN`, SYSTEM_ADMIN→`SUPER_ADMIN/IT_ADMIN` split (decision D-03b).

| Module × Action | CITIZEN | OFFICER/DEPT | DOC_REVIEWER | BIOMETRIC_REVIEWER* | SUPERVISOR | FINANCE | POSTAL_OP* | ADMIN |
|---|---|---|---|---|---|---|---|---|
| Own profile/drafts/applications CRUD | own ✅ | — | — | — | — | — | — | — |
| Service catalogue read | ✅ | ✅ | ✅ | ✅ | ✅ | ✅(tariff.view) | ✅ | ✅ |
| Case queue read (scoped) | own only | branch ✅ | branch ✅ | assigned ✅ | branch ✅ | ❌ case list; invoice-scoped only (target) | ❌ | ✅ |
| Document view/download | own ✅ | case.review ✅ | ✅ (identity in scope) | ❌ (only face evidence perms) | ✅ | ❌ target (today ⚠ ALL categories via `FINANCE_VISIBLE_CATEGORIES`) | ❌ | ✅ |
| OCR correct | ❌ own-request suggest only (D-07) | staff-correct ✅ audited | ✅ | ❌ | ✅ | ❌ | ❌ | ✅ |
| Face/video evidence view | own status only | ❌ | ❌ | ✅ (`biometric.review`, consented, scoped, audited) | ✅ on escalation | ❌ | ❌ | ✅ |
| Workflow approve/return | ❌ | step perm | step perm | ❌ | ✅ distinct-approver | ❌ | ❌ | ✅ |
| Identity-review decide | ❌ | ❌ | ❌today (CONSULAR_ADMIN+) | ✅* | ✅ | ❌ | ❌ | ✅ |
| Invoice issue/discount | own reissue ✅ | ❌ | ❌ | ❌ | ❌ | issue ✅ / discount needs `tariff.discount` | ❌ | via FINANCE perms |
| Payment approve/reject/reconcile | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ `finance.approve` | ❌ | ❌ (separation) |
| Finance reports/export | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ `report.view` scoped | ❌ | ✅ |
| Postal handover/track update | address own ✅ | ❌ | ❌ | ❌ | ❌ | fee via invoice only | ✅ NEW | ✅ |
| Users/permissions/audit | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ | ✅ |

*New role/permission — Phase-B RBAC design (finance restriction itself APPROVED as D-02; POSTAL_OPERATOR staffing per D-06). FINANCE today also lacks `case.*`/`document.*` perms (good) but document *download* is category-gated, and `FINANCE_VISIBLE_CATEGORIES` includes everything — the exact gap §14 closes.

## 14. Finance isolation policy (mandatory)

**Policy (APPROVED as D-02, 2026-12-13):** FINANCE may access invoices, amounts, payment status, and strictly necessary financial references only — no identity documents, biometric data, videos, OCR evidence, or full application contents. FINANCE receives a **finance-scoped API surface**, enforced server-side: invoice search by number/tracking-reference returns `{invoiceNumber, amount, currency, issuedAt, validUntil, status, paymentStatus, transactionRefs}` plus only the minimum reference the finance workflow proves necessary — no `formData`, no `nationalId`, no document list. Document download for FINANCE restricted to `PAYMENT_RECEIPT` category only.

**Verified current exposure (explicit):** `lib/service-docs-core.ts:94` sets `FINANCE_VISIBLE_CATEGORIES = [...DOC_CATEGORIES, ...SYSTEM_DOC_CATEGORIES]` (all categories; in-code comment records a prior owner decision finance sees all documents “to match the invoice” — superseded by D-02). `categoryVisibleTo()` therefore admits FINANCE for every category, and `GET /api/documents/[id]` (`load()`: session + `accessibleRequestForDocs` scope + category check) currently authorises FINANCE downloads of passport/Tazkira identity images (audited `DOC_VIEWED`/`DOC_DOWNLOADED`, but permitted). Already-correct exclusions to preserve: FINANCE has no `case.*`/`document.*` permissions (`lib/rbac-core.ts:71`); biometric-evidence review excludes FINANCE (`canReviewBiometricEvidence`, SUPER_ADMIN/CONSULAR_ADMIN+`case.review` only); face-photo gated by `canViewStaffBiometricPhoto`; doc-access grants deny FINANCE (`lib/doc-access-core.ts:86`); `stripSecrets` redacts biometric keys.

**Required backend remediation (proposed implementation — not done):** (1) receipt-only `FINANCE_VISIBLE_CATEGORIES`; (2) finance-scoped invoice/payment endpoints with field whitelists (no identity/full-form fields); (3) `PAYMENT_RECEIPT` review stays `finance.approve`-gated (already true in `PATCH /api/documents/[id]`); (4) audit finance invoice views; (5) regression tests in §27. UI hiding alone is not accepted as a control.

## 15. Web video architecture

Current: `VideoVerification.tsx` (untracked) uses browser capture with client timer `MIN_SEC=3/MAX_SEC=60`; upload `POST /api/account/verification-video {video, durationSec}` (10KB–25MB, WebM/MP4 sniff, ClamAV) → encrypted store, `AuditLog.detail` ref, honest `liveness:'REQUIRES_LIVE_CHALLENGE'`. Target: `getUserMedia({video,audio})` + `MediaRecorder` (mimeType negotiation `video/webm;codecs=vp9`→vp8→`video/mp4` fallback, feature-detect + unsupported-browser state) → preview/retake → XHR/fetch upload with progress (fetch + `ReadableStream` progress where supported, else determinate chunked fallback) → resume = re-upload whole file with same client-generated `uploadId` (server dedupes by owner+sha256; resumable TUS-style protocol is **not** present — decision D-06 whether to adopt before launch or accept restart-upload ≤25MB). Duration: **APPROVED policy (D-05): 10–25 seconds inclusive, validated independently by the server** — UI enforces the configured range for guidance (stop at max, reject below min with guidance) and the server must probe the actual uploaded media duration/codec/MIME (proposed backend work; today only client-declared `durationSec` 3–60 is checked — non-conforming). Refresh/navigation: keep recording in memory only, warn on leave (`beforeunload`) while recording/uploading; recovered state after refresh = server `GET` status (`NONE|VIDEO_RECEIVED`), never a phantom local “done”.

## 16. Android video architecture

CameraX `VideoCapture`+`Recorder` (H.264 MP4), front camera preferred, runtime `CAMERA`+`RECORD_AUDIO` with rationale + settings deep-link on deny, consent screen before first record (versioned, stored server-side with the verification session pattern already used for face), record UI with progress ring + auto-stop at configured max, preview+retake, file in cacheDir (app-private, deleted after ack or on replace) → upload via shared OkHttp client with progress listener → WorkManager `OneTimeWork` (constraints: connected, backoff) **only** as retry transport with the same uploadId; status restored on start from server `GET` + local queue persisted (ids/hashes only, no bytes in prefs). Rotation/process-death during recording ⇒ discard partial file, return to step with explanation (recording is evidence; partials are never uploaded).

## 17. Shared video/liveness backend

One route family for both platforms (existing `verification-video` generalised): (1) `POST` multipart `{video, durationSec(claimed), uploadId, consentVersion}` auth CITIZEN/bearer, rate-limited (exists: 10/h), sniff+size+scan (exists), **plus server-side probe** (real duration/codec/size — NEW), encrypted-at-rest via `lib/docs.ts` mechanism (exists pattern), new `VideoEvidence{owner, request?, storedName, sha256, mime, sizeBytes, durationSec(probed), consentVersion, status, retainUntil}` + `LivenessResult{videoEvidenceId, provider, modelVersion, score?, status, rawRef?, processedAt}` (proposed). (2) Status vocabulary (honest, no provider ⇒ stops at manual review): `VIDEO_UPLOADED → PROCESSING → LIVENESS_PASSED|LIVENESS_FAILED|PROVIDER_UNAVAILABLE|MANUAL_REVIEW_REQUIRED`; citizen sees exactly this. (3) Idempotency: `uploadId` unique per owner; same id+sha ⇒ original response; replace-latest only before verdict, audited. (4) Retention: cron purge like `biometric-retention` (evidence `retainUntil`; exact period to be fixed in Phase-G design — duration rule itself is APPROVED as D-05). (5) Staff playback: authenticated grant-scoped streaming/view like `DocumentAccessGrant` (no public/signedforever URLs; short-lived grant + audit view). Invoice gating must **not** reference the dead `canGenerateInvoice` copies — timing policy is D-03 (per-service configurable, APPROVED).

## 18. OCR & identity verification architecture (shared)

Single backend pipeline for Web+Android: upload → quality/scan → OCR adapter (configured endpoint; field allowlist; MRZ for passports) → structured result (per-field value+confidence, provider, model, warnings, `status`) → matches vs profile (name/father/number/DOB — exists as `matches{}`) → staff correction (new versioned result + audit) → face comparison (document portrait vs live capture) as a **separate** result with threshold + band (§9). Citizen surfaces: status + matches + correction-request messaging only; staff surfaces: all fields/confidences/evidence. Provider absence ⇒ `MANUAL_REQUIRED` end-to-end (already true for extraction; extend to face: no provider ⇒ `pending_provider`, never pass). **APPROVED (D-04, 2026-12-13):** any unavailable/low-confidence/quality-failure provider outcome routes the case to authorised manual review with reason + audit — never false verification success. (Provider *selection* remains open; D-04 approves fallback behaviour only.) Scripts: provider must be validated for Dari/Pashto/Arabic-script + English on real samples before any confidence is displayed — until then confidence fields render as absent, not invented.

## 19. Invoice & payment workflow (verified + decision)

Verified today: invoice = server-computed (active tariff × household/extras, FX snapshot, voids prior `ISSUED`, reuse while valid); issuable **on demand by citizen-owner or `invoice.issue` staff at any traced status**; payment reserves `PENDING_APPROVAL`, finance sets `PAID` (gateway callback ⇒ `VERIFIED` awaiting finance — pure-gateway-to-`PAID` path UNKNOWN); downstream gates consume `PAID` (workflow case steps, archive, env-flagged final statuses; non-privileged queues hide unpaid). The two `canGenerateInvoice` definitions are dead code with contradictory rules (one circularly requires payment-before-invoice). **APPROVED (D-03, 2026-12-13): invoice generation timing is configurable per service by an authorised administrator.** Implementation (proposed): a per-service issuance policy (e.g. allowed-from-status / required gates) enforced server-side in `POST /api/invoices`; config changes audited; citizen payment screens enable from server policy state. Both dead `canGenerateInvoice` gates are to be removed/replaced by this single policy — neither is retained. (Previous proposal recommendation of a fixed `MANAGER_APPROVED` gate is superseded by the per-service configurability decision.)

## 20. Postal delivery architecture (NEW module)

Today: pickup only (`READY_FOR_PICKUP`); transfers module is money movement, unrelated. **APPROVED (D-06, 2026-12-13): v1 = manual shipment + tracking-number registration**, architecture-ready for future provider API integration (no carrier API exists or is claimed). Proposed module (no provider invented): `PostalShipment{requestId, recipientName, address fields, method, feeInvoiceLineId?, packageRef, handedOverBy/At, carrier?, trackingNumber(manual entry first), status: PREPARING→HANDED_OVER→IN_TRANSIT→OUT_FOR_DELIVERY→DELIVERED|FAILED|RETURNED, statusHistory[], deliveredAt/ConfirmedBy}` + citizen address saved on profile/checkout step (validated server-side, min fields decision) + fee added via existing invoice extras mechanism only if D-04 timing allows · staff `POSTAL_OPERATOR` handover screen (barcode/number entry, print label from case-sheet pattern) · citizen tracking view reuses progress API shape with shipment events · provider API integration only when a carrier is contracted (manual-entry fallback is the v1). Audit every handover/status change; address PII scoped like identity data (finance sees fee line only, never address).

## 21. API compatibility matrix (summary; full matrix in Phase-2 plan §2)

Authoritative strategy: **backend routes as they exist are the contract**; Kotlin/Expo adapt; one regenerated OpenAPI from Zod/handler schemas (Phase B). Verified-existing families: mobile auth (login/refresh/logout/logout-all/me/mfa/face-complete), recovery×3, register (web-shaped), services/tariffs, requests(+form/official/progress), my/applications, track, appointments×6, documents+identity-docs, invoices, pay(+manual/callback), account(+family/household/biometric), face challenge/step/verify/defer, staff/review×2, admin (61 routes incl. workflow/archive/issue/approvals/transfers/finance/tariffs/audit-verify), cron×5, mobile messages/devices/health, passport applications (draft), verification-video (untracked). Incompatible consumers: Kotlin (§Phase-2). Missing (proposed, §11/12/17/20): drafts×4, internal-notes, case-snapshots×2, video status/probe upgrade, postal×4 — each marked proposed in its section, none presented as existing.

## 22. Database entity proposal (existing vs proposed)

Existing (verified): `User, ApplicantProfile, FamilyMember, Service, Tariff, ExchangeRate*, ConsularRequest(+clientSubmissionId unique), RequestEvent, RequestApproval, RequestAssignment, WorkflowDefinition/Version/Step/Instance/Action, SlaEvent/Extension, Document, Applicant/FamilyIdentityDocument, VerificationSession, FaceCheck, VoiceCheck, FaceChallenge, FaceProfile, BiometricEvidence, UsedAudioHash, BiometricDevice, Appointment(+slots), Invoice, Payment, ArchiveRecord, IssuanceRecord, GovExchange, Transfer*, Message, MessengerLink, BotSetting, AuditLog(hash-chain), SecurityEvent, RateBucket, MobileDevice, MobileSession, MobileMfaChallenge, WebAuthnCredential/Challenge, DocumentAccessGrant, SupportTicket, Attendance, PassportFamilyMemberApplication`.
Proposed (additive, parity across 3 schemas): `ApplicationDraft` (§11), `FormSchemaVersion` (or version column on `Service`), `OCRResult{identityDocumentId, provider, modelVersion, status, fieldsJson{value,confidence}, warningsJson, round, createdBy/correctedBy}` , `FaceComparisonResult{session/request, score, threshold, band, qualityStatus, provider, modelVersion, processedAt}` (or extend `FaceChallenge` outcome — decision in implementation), `VideoEvidence`, `LivenessResult` (§17), `InternalNote`, `CaseSnapshot`, `PostalShipment`. Ownership: every citizen artefact carries `userId`; every staff artefact carries `authorId+scope`; files referenced by `storedName+sha256` only. Integrity risks to fix in design phase: `String` statuses (add code-level consts+tests already partial), PG constraints outside Prisma, dual migration histories.

## 23. Security & privacy review (delta beyond Phase-1 §8)

Verified strengths: rotation+reuse-detection, sessionVersion revocation, CSRF/CSP, hash-chain audit, encrypted+scanned storage, `stripSecrets` biometric redaction, scope checks, rate limits, consent timestamps on sessions/profiles. Risks requiring owner decisions/mitigations: ⚠ FINANCE document visibility (§14); ⚠ client-computed face descriptors + uncertified anti-spoofing (accept-opt-in vs provider, D-05); ⚠ video duration trusted from client + no probing; ⚠ public media route reuse hazard + orphaned `lib/storage.ts`; ⚠ in-memory rate-limit fallback; ⚠ CSP Report-Only unless enforced; ⚠ draft/working-copy APIs must not leak existence (404-not-403 pattern already used for docs — keep); ⚠ Pashto draft translations; backup/restore exists (`backup:*` scripts, cron) — restore **never** tested in this audit (🟡); data-deletion: retention cron exists for biometric evidence, none traced for drafts/videos/postal (proposed with each module).

## 24. Missing / incomplete / duplicate / incompatible (consolidated)

Missing: generic drafts, structured OCR, face-comparison result entity, video model+liveness provider, internal notes/working copy, postal module, push, citizen notification prefs, finance field-level API+tests, approvals/archive/issue staff UI (traced-absent), single OpenAPI. Incomplete: workflow auto-start, gateway-only PAID path, identity-review for generic (non-passport) services?, citizen OCR-correction surface, appointment citizen web UI. Duplicated: §3 list. Incompatible: Kotlin contract; video duration triple-rule; `IDENTITY_REVIEW/DRAFT` off-canonical statuses; `/v1` assumption.

## 25. Recommended implementation sequence (roadmap proposal)

Reordered by dependency (details per phase in owner review; each phase needs explicit approval):

- **Phase A — Decisions:** ✅ **D-01…D-06 APPROVED by owner (2026-12-13)** — see §1A. Remaining before their phases: D-07 (citizen OCR surface), D-08 (push scope), D-09 (Kotlin module/DI), D-10 (correction drafts), D-11 (DB strategy), D-12 (notification channels/prefs), T-01 (document taxonomy).
- **Phase B — Contract stabilisation:** regenerate single OpenAPI; freeze mobile-auth contract; add finance field-level tests (red-green), fix `FINANCE_VISIBLE_CATEGORIES` per D-02 (APPROVED), remove/quarantine dead OCR stacks + `lib/storage.ts` + duplicate `canGenerateInvoice` (no behaviour change).
- **Phase C — Kotlin auth/session** (Phase-2 plan steps 1–4) against staging.
- **Phase D — Draft/resume backend** (§11) + Web/Expo clients, then Kotlin `feature/drafts`.
- **Phase E — Kotlin citizen modules** (dashboard/services/forms/appointments/documents/invoices-payments/messages/profile) to Expo parity (§14 acceptance).
- **Phase F — Documents/OCR structured results** (§18) + staff correction UI.
- **Phase G — Video evidence backend** (model, probing, unified 10–25s per D-05 APPROVED) → Web/Expo/Kotlin capture (§15–17).
- **Phase H — Face/liveness provider** (only if a provider is selected/procured — selection still open; D-04 manual-review fallback applies until then).
- **Phase I — Staff workspace** (internal notes, snapshots, approvals UI) (§12).
- **Phase J — Postal module** (§20) if D-08 approves scope.
- **Phase K — Parity & hardening:** port Expo's 30 tests, finance-isolation suite, upload/video abuse tests, restore-test, pen-test pass.
- **Phase L — Staging acceptance → controlled release** (Kotlin replaces Expo only here; rollback = Expo remains published).

## 26. Dependencies & blockers

External: OCR endpoint capability for Arabic-script languages (unverified — `ACMS_OCR_URL` configuration state unknown to this audit, values not inspected); face/liveness provider selection+procurement (D-05); payment gateway production credentials/flow confirmation; email (Resend) deliverability; Rubika bot token/enabled state; ClamAV availability (`REQUIRE_AV`); video probing tooling (ffprobe) on servers; postal carrier contract (if integrated tracking wanted). Internal: dirty-tree freeze/backup before Phase B; production DB provider decision (SQLite vs PostgreSQL parity burden); Pashto native review.

## 27. Acceptance criteria & testing strategy (per-area, summarised)

Backend: route-guard + RBAC + scope tests exist — extend with the approved-decision suites below. Web: form autosave/resume E2E (Playwright absent today — add or component tests), video record/upload/retake in browsers, finance UI shows no document actions. Android: Kotlin unit/Robolectric + MockWebServer contract fixtures (Phase-2 §8) + Expo-parity checklist; camera/video on device/emulator matrix. Global acceptance gates: no fake-success paths (provider-down tests assert pending/manual), no cross-role leakage tests green, schema parity test green after any additive migration, existing 160+30 tests still green (no weakened assertions).

**Required acceptance tests for approved decisions (D-01…D-06, R-01, R-02):**
1. **Finance isolation (D-02):** FINANCE × `GET /api/documents/[id]` for PASSPORT/TAZKIRA/PHOTO categories ⇒ 403/404; `PAYMENT_RECEIPT` ⇒ allowed + audited. FINANCE × face photo, biometric evidence, staff-review queue, verification-video ⇒ 403/404. Finance invoice responses contain whitelisted fields only (assert absence of `formData`, `nationalId`, document arrays, OCR/biometric fields). Non-FINANCE staff flows unchanged.
2. **Shared drafts (R-01):** create draft on Web → resume on Android (same account) restores step/fields/documents; autosave ack + kill/reopen preserves progress; concurrent editors ⇒ `409 VERSION_CONFLICT` with server copy (no silent overwrite); form-version change on resume ⇒ migrate + surface changed fields; submit idempotency (same key ⇒ same request, draft consumed once); expired draft ⇒ gone/`EXPIRED`, no resurrection.
3. **Staff workspaces (R-02):** internal note visible to authorised staff, citizen routes 404 for it; snapshot create/apply round-trip leaves original unchanged until apply; apply writes one audited diff; snapshot byte-copies do not exist (refs+hashes only); unauthorised/foreign-consulate staff ⇒ 403/404.
4. **Invoice policy (D-03):** per-service config change by authorised admin takes effect server-side (citizen + staff clients alike); issuance before configured gate ⇒ rejected with coded error; after gate ⇒ issued; dead `canGenerateInvoice` behaviours absent (no circular payment precondition); config change audited.
5. **Manual verification routing (D-04):** OCR endpoint down/unconfigured ⇒ `MANUAL_REQUIRED` (never EXTRACTED/pass); face provider absent ⇒ `pending_provider` + manual queue entry; video with no liveness provider ⇒ `MANUAL_REVIEW_REQUIRED`/`REQUIRES_LIVE_CHALLENGE` (never `LIVENESS_PASSED`); low-quality image ⇒ recapture/manual, not identity rejection.
6. **Video duration (D-05):** server probe rejects 9s and 26s (inclusive bounds: 10s and 25s accepted) even when client claims `durationSec` inside range; codec/MIME lie (renamed file) rejected; duplicate `uploadId` replays original response; oversize/scan-error paths unchanged.
7. **Postal tracking (D-06):** citizen sets address + method ⇒ shipment `PREPARING`; staff handover + manual tracking number ⇒ `IN_TRANSIT`; status updates to `DELIVERED|FAILED|RETURNED` reflected in citizen tracking; fee appears only via invoice policy (D-03); FINANCE sees fee line, never address; every transition audited; no carrier-API call is made or claimed in v1.
8. **Kotlin parity gate (D-01):** Phase-2 plan §8 acceptance (login MFA/face outcomes, refresh rotation, recovery×3, forms+idempotent submit, appointments, documents, payments URL deny-list, messages/devices) green on staging before Expo retirement is proposed.

## 28. Questions requiring business-owner decisions

See §1A (approved D-01…D-06 + R-01/R-02, 2026-12-13) and companion `docs/ACMS-ARCHITECTURE-DECISIONS-REQUIRED.md`. Still unresolved: D-07 citizen OCR-correction surface · D-08 push scope · D-09 Kotlin module/DI style · D-10 correction-draft reuse · D-11 production DB/schema strategy · D-12 notification channels/preferences · T-01 document taxonomy (paper vs electronic Tazkira).

*End of proposal. Owner decisions D-01…D-06 + requirements R-01/R-02 APPROVED (2026-12-13) and incorporated above; D-07…D-12/T-01 remain unresolved. Awaiting explicit written approval before any implementation phase.*
