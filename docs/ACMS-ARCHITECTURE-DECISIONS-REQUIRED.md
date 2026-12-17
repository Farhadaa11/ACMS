# ACMS Architecture Decisions — Owner Approval Status

Companion to `docs/ACMS-COMPLETE-SYSTEM-ARCHITECTURE-PROPOSAL.md`. **Only decisions are listed here.**

**Status (2026-12-13):** Owner has explicitly approved **D-01 through D-06** (owner numbering below). **D-07 through D-12 remain UNRESOLVED** and require separate approval. Nothing in this document is implemented by approving it; implementation phases still require explicit authorisation.

## Numbering reconciliation (read first)

The owner's approval message numbers D-02…D-06 differently from the proposal's original numbering. Both are preserved here to avoid silent loss:

| Owner ID (approved) | Subject | Original proposal ID |
|---|---|---|
| D-01 | Kotlin canonical, Expo preserved until parity | D-01 (same) |
| D-02 | FINANCE least-privilege | D-03 |
| D-03 | Invoice timing configurable per service by authorised admin | D-04 |
| D-04 | Provider-unavailable ⇒ authorised manual review, never false success | D-05 (behaviour part; provider *selection* still open, see D-05 note) |
| D-05 | Video 10–25 s inclusive, server-validated | D-06 |
| D-06 | Postal: manual shipment/tracking first, provider-ready | D-08 (postal part) |

Unresolved items keep continuous numbering **D-07…D-12**: D-07 citizen OCR surface (orig. D-07) · D-08 push-notification scope (orig. D-08 remainder) · D-09 Kotlin module/DI style (orig. D-09) · D-10 correction-draft reuse (orig. D-10) · D-11 production DB/schema strategy (orig. D-11) · D-12 notification channels/preferences (orig. D-12).

**Open item T-01 (was proposal D-02 — identity document taxonomy, paper vs electronic Tazkira):** *not* covered by the owner's D-01…D-06 approval and therefore **still UNRESOLVED**. Original text preserved at the end of this document until renumbered by the owner.

**Additional approved requirements (unnumbered):**
- **R-01:** Web and Android share **server-side** application drafts and resume progress across devices (proposal §11).
- **R-02:** Staff working copies / review workspaces remain **separate** from the authoritative citizen application (proposal §12).

---

## D-01 — Canonical Android client & cut-over gate — ✅ APPROVED
- **Decision (owner):** Kotlin becomes the future canonical native Android app; preserve Expo until Kotlin passes feature parity and release acceptance.
- **Current verified implementation:** Kotlin = auth skeleton on an incompatible contract (`docs/ANDROID-KOTLIN-API-INTEGRATION-PLAN.md` §2); Expo implements catalogue/forms/appointments/payments/messages against the real backend with 30 tests. Backend has no `/v1` API.
- **Required (proposed, not yet implemented):** Kotlin contract-repair steps 1–4 of the Phase-2 plan, then citizen modules to parity; Expo remains published and untouched until the §14/proposal acceptance passes on staging. Cut-over itself still needs separate release approval.
- **Dependencies:** Phase B contract freeze, Phases C–E.

## D-02 — FINANCE least-privilege — ✅ APPROVED
- **Decision (owner):** FINANCE may access invoices, amounts, payment status, and strictly necessary financial references only. No identity documents, biometric data, videos, OCR evidence, or full application contents.
- **Current verified implementation (exposure — must be remediated):**
  - `lib/service-docs-core.ts:94` — `FINANCE_VISIBLE_CATEGORIES = [...DOC_CATEGORIES, ...SYSTEM_DOC_CATEGORIES]` with a code comment recording a prior decision that finance sees all documents “to match the invoice”. `categoryVisibleTo(role, category)` returns true for FINANCE for every category.
  - `GET /api/documents/[id]` (`app/api/documents/[id]/route.ts`, `load()`) enforces only session + `accessibleRequestForDocs` scope + `categoryVisibleTo` — therefore a FINANCE user in request scope can currently **download passport/Tazkira/other identity-document images** (audited as `DOC_VIEWED`/`DOC_DOWNLOADED`, but authorised today).
  - Correctly excluded already: FINANCE lacks `case.*`/`document.*` permissions (`lib/rbac-core.ts:71`); biometric-evidence review is SUPER_ADMIN or CONSULAR_ADMIN+`case.review` only (`lib/biometric-access-core.ts:30` `canReviewBiometricEvidence`); face-photo access is gated by `canViewStaffBiometricPhoto` (self/super-admin; branch managers may register/replace but never view); document-access grants deny FINANCE identity review (`lib/doc-access-core.ts:86`); `stripSecrets` removes biometric/secret keys from API payloads (`lib/biometric-access-core.ts:5-19`).
- **Required backend remediation (proposal — backend-enforced, not UI hiding):**
  1. Restrict `FINANCE_VISIBLE_CATEGORIES` to `PAYMENT_RECEIPT` only (superseding the prior in-code decision; this approval is that supersession).
  2. Finance-scoped invoice/payment API responses with an explicit field whitelist `{invoiceNumber, amount, currency, issuedAt, validUntil, status, paymentStatus, transactionRefs}` plus only the minimum reference the finance workflow proves necessary — no `formData`, `nationalId`, document lists, applicant identity fields beyond that minimum.
  3. Regression tests: FINANCE × identity-document GET, face photo, biometric evidence, staff-review queue, full case GET — each must 403/404/redact (today no field-level finance-isolation test exists).
  4. Audit finance invoice/document views (pattern exists for documents).
- **Alternatives considered:** keeping all-documents visibility — **rejected by this approval**.
- **Dependencies:** Phase B (before Kotlin finance-adjacent screens); `POSTAL_OPERATOR` role and `biometric.review` permission mechanics remain under D-08/D-09 process (role addition itself is implied by D-06 postal staffing, exact RBAC mechanics to be confirmed in Phase B design).

## D-03 — Invoice generation timing — ✅ APPROVED
- **Decision (owner):** Invoice generation timing is **configurable per service by an authorised administrator**.
- **Current verified implementation:** On-demand at any status — `lib/invoice.ts` checks only request exists, no PAID/PENDING_APPROVAL invoice, active tariff, usable FX rate; sole caller `POST /api/invoices`. Two dead, contradictory `canGenerateInvoice` gates exist and are wired nowhere (`lib/identity/workflow-gate.ts` — requires identity+video+payment-confirmed, circular; `lib/identity/video-verification.ts` — requires face+liveness+speech). Payment requires only `UNPAID` + unexpired `ISSUED` invoice; `PAID` gates downstream workflow/archive steps.
- **Required (proposed):** Per-service admin-configurable issuance policy (e.g. allowed-from-status / required-gates), enforced in `POST /api/invoices` server-side; both dead gates removed or replaced by the single policy implementation; citizen payment screens enable/disable from server policy state, never client clocks. Config changes audited (existing admin audit pattern).
- **Dependencies:** Phase B contract, Phase E/Kotlin payments.

## D-04 — Provider-unavailable ⇒ authorised manual review — ✅ APPROVED
- **Decision (owner):** If OCR, face verification, or liveness providers are unavailable, route the case to authorised manual review. **Never report false verification success.**
- **Current verified implementation:** Partially aligned already — OCR unconfigured ⇒ `MANUAL_REQUIRED` (`lib/identity/ocr.ts`); deleted-at-HEAD biometric provider stub returned `pending_provider` (fail-closed); video route returns `liveness:'REQUIRES_LIVE_CHALLENGE'`; face gray-zone ⇒ human REVIEW with no tokens on mobile (`face-complete`). Gaps: OCR returns no confidence/provider to route by; no named face-comparison result entity; video has no verdict lifecycle at all.
- **Required (proposed):** Uniform server-side routing: any provider-unavailable/low-confidence/quality-failure outcome ⇒ `MANUAL_REVIEW_REQUIRED` (or existing `PENDING` review queues) with reason + audit; success states emitted only from real provider results. **Provider selection/procurement itself is NOT decided by D-04** — it remains open (see T-note below and proposal §26); D-04 approves the fallback behaviour only.
- **Dependencies:** Phases F–H.

## D-05 — Video duration 10–25 s, server-validated — ✅ APPROVED
- **Decision (owner):** Video duration is **10–25 seconds inclusive, validated independently by the server**.
- **Current verified implementation (non-conforming):** Untracked route/component enforce 3–60 s (`components/face/VideoVerification.tsx` `MIN_SEC=3/MAX_SEC=60`; `app/api/account/verification-video/route.ts:53-55` validates client-declared `durationSec` 3–60); `lib/identity/video-verification.ts` says 15–20 s. No server-side media probing exists; video ref stored in `AuditLog.detail`; no `VideoEvidence` model.
- **Required (proposed):** Single configurable policy defaulting to 10–25 s inclusive; client enforcement for UX **plus** independent server validation of actual uploaded media (duration/codec/MIME/size via probing — proposed backend work); `VideoEvidence`+`LivenessResult` models (proposal §17); retention/resumable-protocol specifics to be fixed in Phase G design within this approved duration rule.
- **Dependencies:** Phase G; blocks Web/Android video hardening.

## D-06 — Postal delivery: manual first, provider-ready — ✅ APPROVED
- **Decision (owner):** Postal delivery starts with **manual shipment and tracking-number registration**, using an architecture ready for future provider API integration.
- **Current verified implementation:** Missing — pickup only (`READY_FOR_PICKUP`); `transfers` module is money movement, not document post; only a `POSTAL` invoice fee line and a disabled `DOCUMENT_SHIPPING` notification event exist. No carrier API exists or is claimed.
- **Required (proposed):** `PostalShipment` lifecycle (proposal §20): citizen address + method selection, fee association per D-03 policy, staff handover, manual tracking-number entry, status history, delivered/failed/returned states, full audit; provider integration behind the same shipment interface later. Push notifications are **not** part of this approval (see D-08).
- **Dependencies:** Phases B (contract), J (module); staffing role mechanics per D-02 note.

---

## D-07 — Citizen-facing OCR correction surface — UNRESOLVED
- **Question:** May citizens view extracted OCR fields and propose corrections, or is extraction staff-only (citizen sees status/matches only)?
- **Evidence:** `GET /api/account/identity-docs` deliberately excludes `extractedData` (returns `matches{}` + `ocrStatus`); staff correction exists conceptually via review fields, no structured result. Expo/web show no OCR values.
- **Recommended:** Citizen sees status + match/mismatch per field + “request correction” message to staff (no direct field editing); staff correction writes versioned structured results (proposal §18).
- **Alternatives:** Full citizen field editing pre-submission (needs new write contract + abuse controls).
- **Consequences:** Recommended is safer and matches current data exposure; alternative improves data quality at higher risk/complexity.
- **Dependencies:** Phase F.

## D-08 — Push notifications scope — UNRESOLVED
- **Question:** Are push notifications (FCM/web-push) wanted, and when?
- **Evidence:** No FCM/web-push code traced; notifications = email + Rubika + in-app feed. (Postal scope itself is now APPROVED as D-06; this item covers only the push remainder of the original D-08.)
- **Recommended:** Defer push; in-app polling feed suffices for v1.
- **Alternatives:** Push in v1 (needs FCM project + Play-services considerations in Kotlin).
- **Consequences:** Push adds credential/project dependencies and permission UX on Android.
- **Dependencies:** Phase K hardening; D-01 (Kotlin).

## D-09 — Kotlin module & DI style — UNRESOLVED
- **Question:** Approve single-module feature packages (proposal §7) vs immediate multi-module Gradle (`core:*`, `feature:*`) + Hilt?
- **Evidence:** Current Kotlin = single module, manual wiring in `MainActivity`, no DI framework. Expo parity work is mostly additive screens/repositories.
- **Recommended:** Single module with strict package boundaries first; extract modules only on build-time evidence; keep constructor wiring (no Hilt) until scoping pain is demonstrated.
- **Alternatives:** Full multi-module + Hilt from the start.
- **Consequences:** Multi-module adds build complexity upfront; single-module risks package-discipline drift (mitigated by architecture tests like Expo’s guard).
- **Dependencies:** Phase C.

## D-10 — Correction-draft reuse after NEEDS_CORRECTION — UNRESOLVED
- **Question:** When staff return a submitted case for correction, should the citizen edit the original request (today’s model) or a linked correction draft converted back on resubmit?
- **Evidence:** Today document re-upload + staff status moves loop on the same request; no draft entity for submitted cases. Note R-01 approves shared server-side drafts for pre-submission resume; it does not decide this post-submission question.
- **Recommended:** Keep editing the original request for corrections (audit via `RequestEvent` + document versions); reserve drafts for pre-submission only.
- **Alternatives:** Correction-draft model (cleaner diffing, more lifecycle complexity).
- **Consequences:** Alternative duplicates draft machinery post-submission; recommended reuses existing NEEDS_CORRECTION loop.
- **Dependencies:** Phase D.

## D-11 — Production database & schema strategy — UNRESOLVED
- **Question:** Confirm PostgreSQL as production (SQLite dev-only), and approve additive-migrations-only with the 3-schema parity burden (or retire SQLite source schema)?
- **Evidence:** `scripts/db-provider.mjs` selects by env/URL; parity test locks 3 schemas; PG migrations = `init` only + external constraint SQL; dev uses `db:push`.
- **Recommended:** PostgreSQL production; additive migrations applied to all live schemas together; generate a real PG migration history before Phase D/F/G/H schema additions; keep parity test as a hard gate.
- **Alternatives:** SQLite production (simpler ops, weaker concurrency for workflow/audit load).
- **Consequences:** Affects every schema-adding phase and hosting.
- **Dependencies:** Phase B (before any new model).

## D-12 — Notification channels & citizen preferences — UNRESOLVED
- **Question:** Keep email-only routing (+parallel Rubika for linked users), or add SMS/push and per-citizen preferences?
- **Evidence:** Routing persists `['EMAIL']` only (SMS deliberately disabled, no sender implemented); Rubika nevertheless delivers in parallel when bot+link active (routing does not suppress it); no per-citizen preference model; staff free-text messages create in-app rows only (no email enqueue).
- **Recommended:** v1: email (verified addresses) + Rubika + in-app feed, fix the routing/Rubika contradiction explicitly (either routing governs Rubika or document the exception), add per-citizen channel prefs only with the draft/resume notifications (expiry warnings).
- **Alternatives:** SMS/push in v1 (needs providers/credentials not present today).
- **Consequences:** Channel claims in UI must match reality per citizen configuration state.
- **Dependencies:** Phase B (contract) / Phase K (hardening).

## T-01 — Identity document taxonomy (orig. proposal D-02) — UNRESOLVED
- **Question:** How do spec types (passport / paper Tazkira / electronic Tazkira) map to backend `identityDocumentType ∈ {TAZKIRA, PASSPORT, AMAYESH}`?
- **Evidence:** `lib/validation/profile.ts` + `lib/identity/flow-core.ts` (AFGHAN→TAZKIRA/PASSPORT/AMAYESH). No paper-vs-electronic Tazkira distinction in backend or Expo picker (`TAZKIRA` labelled “electronic” in Expo UI).
- **Recommended:** Add explicit subtype at capture (`TAZKIRA_PAPER | TAZKIRA_ELECTRONIC`) mapped to backend `TAZKIRA` + side rules (paper = front/back; electronic = card front), validated by OCR/quality checks downstream.
- **Alternatives:** Keep single `TAZKIRA` and treat paper/electronic as identical flow.
- **Consequences:** Recommended needs a small additive schema/API change; alternative may under-collect back-side images for paper documents.
- **Dependencies:** Phase F (documents/OCR). **Status:** not covered by the D-01…D-06 approval; owner to renumber/decide separately.

*End of decisions list. D-01…D-06 APPROVED (2026-12-13); D-07…D-12 and T-01 await separate owner approval before their phases start.*
