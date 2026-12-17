# ACMS Identity Verification — Root-Cause Analysis and Implementation Plan

Status: **Phase 1 (inspection) complete. No source code was changed for this document.**
Date: 2026-12-13. Workspace: `C:\Users\PC\Desktop\New folder\ACMS-STAGE64.28`, branch `master`, HEAD `f73494f`.
Baseline before this document: 78 `git status --porcelain` entries (pre-existing dirty tree + earlier Phase 1–3 docs). This document is expected to add exactly one untracked entry.

Companion documents:

- `docs/ACMS-INTEGRATION-BASELINE.md` (Phase 1 audit)
- `docs/ANDROID-KOTLIN-API-INTEGRATION-PLAN.md` (Phase 2 Kotlin inspection)
- `docs/ACMS-COMPLETE-SYSTEM-ARCHITECTURE-PROPOSAL.md` (§1A approved decisions D-01…D-06, R-01, R-02)
- `docs/ACMS-ARCHITECTURE-DECISIONS-REQUIRED.md` (D-07…D-12, T-01 still open)

Owner-approved constraints applied throughout: provider unavailable ⇒ authorised manual review, never a false success (D-04 behaviour); video 10–25 s inclusive, server-validated (D-05); FINANCE sees no identity documents/biometrics/video (D-02); web/Android share server-side drafts (R-01).

---

## 1. Executive summary

Identity verification looks implemented end-to-end in the UI, but three independent defects break it in production conditions:

1. **OCR never runs in this workspace.** `ACMS_OCR_URL` is absent from both the real `.env` and `.env.example`, so `extractIdentityText` always returns `MANUAL_REQUIRED`. Every passport field, MRZ check, and profile-match therefore silently degrades to manual review.
2. **The passport-portrait vs 3×4 match is contradictory between client and server.** The signup UI blocks `MISMATCH`/`INVALID` at final submit while its own copy promises "continue, staff will review"; the server instead routes those cases to a pending-review inactive account. The middle band (`REVIEW`, 0.55–0.72) passes signup with no review at all. Both sides trust client-computed face descriptors.
3. **The video step is unreachable and untracked.** The page, component, and API route are all untracked files; the only inbound link is a plain `<Link>` on `/account`. It is not a step in signup, register, visa, or service-form flows, its completion navigates nowhere, and three different duration rules coexist (3–60 s, 15–20 s, approved 10–25 s), with the server trusting the client-declared duration.

Supporting facts verified in this inspection: face-api models are present locally, but `ffmpeg`/`ffprobe` are not installed, there is no per-field OCR confidence, no server-side media probing, and no structured video/OCR/face-comparison persistence model.

---

## 2. Pipeline as built today

### 2.1 Passport/document scanning

- Browser capture/gallery: `components/face/DocumentScan.tsx` — normalises the image, computes quality metrics (Laplacian blur, brightness, glare) on a 480 px probe, rejects `TOO_SMALL|BLURRY|DARK` (`BLOCKING`, line 10), then finds faces with face-api and takes the largest (`DocumentScan.tsx:41-44`).
- Quality thresholds live in `lib/identity/flow-core.ts:32` (`SCAN_LIMITS`: min side 700, blur 60, mean 60–215, glare 0.04) and are explicitly uncalibrated (`DocumentScan.tsx:10` comment).
- Portrait extraction: for the NON_AFGHAN track, the detected doc face is centre-cropped to 3:4 (600×800) and re-detected to become the live-face reference (`DocumentScan.tsx:47-54`). For the AFGHAN track, the separately uploaded 3×4 photo (`components/face/PhotoField.tsx`, also 600×800 output) is the reference.
- There is **no document-boundary detection, perspective correction, warp, or per-document-type layout template** (passport photo zone vs Tazkira vs Amayesh card are handled by the same generic largest-face logic).

### 2.2 OCR and MRZ

- Live adapter: `lib/identity/ocr.ts` — POSTs raw bytes to `ACMS_OCR_URL` with `x-document-type` header and optional Bearer token, 20 s timeout, 64 KB response cap, allowlisted string fields (`ocr.ts:3,15`). HTTPS-only in production (`ocr.ts:26`).
- Passport MRZ: if the OCR service returns an `mrz` field, `parseTd3` (`lib/identity/mrz.ts`, ICAO TD3, 7-3-1 check digits, expiry status) validates it and backfills document number/birth/expiry (`ocr.ts:17-18`).
- Call sites: `app/api/account/identity-docs/route.ts:31` (own identity docs, synchronous, then compares extracted name/father/number/DOB against the profile, `route.ts:35-39`) and `app/api/account/family/[id]/documents/route.ts:31`.
- Dead code: `lib/identity/ocr-adapters.ts:10-22` — `PaddleOcrAdapter`/`DocTrAdapter` unconditionally throw "runtime unavailable". Only tested, never wired.
- Service-document uploads (`app/api/documents/route.ts:26-27`) do **no OCR at all**: `saveEncrypted` + versioned row only.
- Signup scan persistence is fire-and-forget: after successful registration the browser posts the scan to `/api/account/identity-docs` inside `try{…}catch{}` with no retry or user feedback (`app/signup/page.tsx:66`).

### 2.3 Face matching (passport portrait vs 3×4)

- Client computes both 128-d descriptors in the browser and sends them as JSON (`app/signup/page.tsx:61`).
- `docFaceDecision` (`lib/identity/flow-core.ts:15-24`): Euclidean distance, `MATCH ≤ 0.55`, `REVIEW ≤ 0.72`, `MISMATCH > 0.72`, `INVALID` for malformed vectors. Thresholds deliberately looser than live-face matching because doc photos are old/small.
- Signup UI: shows MATCH/REVIEW/MISMATCH/INVALID copy on the DOCUMENT step (`app/signup/page.tsx:131-134`), allows Next in all cases (`page.tsx:137`, disabled only when `!scan || !ref`), but `go()` **blocks final submit** for `MISMATCH`/`INVALID` (`page.tsx:57`).
- Server (`app/api/auth/register/route.ts:26-31,43-54`): only `MISMATCH`→`DOC_FACE_MISMATCH` and `INVALID`→`DOC_FACE_INVALID` set a review reason; those create an **inactive** `faceReviewStatus='PENDING'` account + support ticket + email-verification challenge. `REVIEW` sets nothing — if the live challenge passes, the account proceeds with no doc-face review.
- Live-face matching is a separate system: `decideMatch` (`lib/face/core.ts:33-53`, median ≤0.50, worst ≤0.60) and banded `decideMatchBanded` (`core.ts:77-95`, ACCEPT ≤0.50 / GRAY ≤0.65 → human review) over multi-frame descriptors from the head-movement challenge.
- Server trusts the client descriptors: it validates only shape/range (`validDescriptor`, `lib/face/core.ts:28-29`; register route line 21, 27) and never re-extracts descriptors from the stored photo/scan server-side.

### 2.4 Next → video flow

- Signup stepper: `stepsFor` = AFGHAN `[PHOTO, DOCUMENT, FACE]`, NON_AFGHAN `[DOCUMENT, FACE]` (`lib/identity/flow-core.ts:9`). **No VIDEO step anywhere.** Next buttons (`app/signup/page.tsx:40,125,137`) only advance internal state.
- Service forms (`app/register/page.tsx`, `app/visa/page.tsx`) POST to `/api/requests` directly on submit — no routing to video before or after.
- Video UI exists only at `app/portal/verification-video/page.tsx` rendering `components/face/VideoVerification.tsx` (MediaRecorder, WebM/MP4). Its only inbound link is a plain `<Link>` in `app/account/page.tsx:13`. On `done` it sets local state only (`VideoVerification.tsx:116`) — no router push, no callback to any flow.
- Upload route `app/api/account/verification-video/route.ts`: CITIZEN-only, rate-limited, size 10 KB–25 MB, magic-byte sniff (WebM/MP4, lines 16-20), ClamAV scan, `saveEncrypted`, reference stored as JSON in `AuditLog.detail` (line 70), previous file replaced. Response honestly returns `liveness: 'REQUIRES_LIVE_CHALLENGE'` (line 80).
- Duration rules conflict:
  - Component: `MIN_SEC=3, MAX_SEC=60` (`VideoVerification.tsx:12`), sends clamped client-measured `durationSec` (line 106).
  - Route: accepts 3–60 (`route.ts:54-55`) trusting that client value.
  - Library: `validateDuration` requires 15–20 (`lib/identity/video-verification.ts:5-8`) — dead code, no production caller.
  - Approved requirement (D-05): **10–25 s, server-validated**. No implementation matches it.
- `lib/identity/workflow-gate.ts` (`canGenerateInvoice` requiring identity+video+payment approvals) and `lib/identity/video-verification.ts` types (`VideoEvidence`, `VerificationResult`) are likewise unwired dead code.
- All three video files are **untracked** (`git ls-files --error-unmatch` fails for page, route, component); the `/account` link is in the modified-but-uncommitted `app/account/page.tsx`. A clean checkout/deploy from HEAD would 404 the page.

---

## 3. Root causes

### Passport/OCR

| ID | Root cause | Evidence |
|---|---|---|
| RC-P1 | OCR provider never configured in this workspace | `ACMS_OCR_URL`/`ACMS_OCR_TOKEN` absent from `.env` and `.env.example` (names checked 2026-12-13; values never printed) ⇒ `extractIdentityText` returns `MANUAL_REQUIRED` at `lib/identity/ocr.ts:6` |
| RC-P2 | No confidence/provider/version in OCR contract | Allowlisted flat strings only (`ocr.ts:3,15`); staff cannot tell a confident read from a guess |
| RC-P3 | Inconsistent OCR coverage by upload path | Identity/family docs: OCR + profile match. Service docs (`app/api/documents/route.ts`): none. Signup scan: fire-and-forget after register (`app/signup/page.tsx:66`) |
| RC-P4 | Browser-only, uncalibrated scan quality; no geometry correction | `DocumentScan.tsx:10,34-38`; `SCAN_LIMITS` `flow-core.ts:32`; no boundary/perspective/warp step |
| RC-P5 | Generic portrait extraction, no per-type layout | Largest-face heuristic `DocumentScan.tsx:41-44`; same path for passport/Tazkira/Amayesh |

### Face matching

| ID | Root cause | Evidence |
|---|---|---|
| RC-F1 | Client/server decision contradiction | UI blocks MISMATCH/INVALID at submit (`app/signup/page.tsx:57`) vs server pending-review (`app/api/auth/register/route.ts:29-30,43-54`); UI copy promises continuation (`page.tsx:133-134`) |
| RC-F2 | Middle band silently passes | `REVIEW` (0.55–0.72) sets no review reason on server (`register/route.ts:29-30`) and is not blocked in UI (`page.tsx:57`) |
| RC-F3 | Client-computed descriptors trusted by server | Descriptors sent as JSON (`page.tsx:61`); server checks shape only (`register/route.ts:21,27`); scan image persisted only after registration |
| RC-F4 | Two uncalibrated threshold systems, different reference pipelines | `DOC_MATCH` 0.55/0.72 (`flow-core.ts:16`) vs live `MATCH` 0.50/0.60 and `BAND` 0.50/0.65 (`lib/face/core.ts:33-38,77`); Afghan ref = uploaded 3×4, non-Afghan ref = cropped doc face (`DocumentScan.tsx:47-54`) |
| RC-F5 | No accuracy benchmark for the target population | face-api models present (see §4) but no golden-set evaluation for Afghan/Iranian faces, old passport photos, or beard/age change |

### Video

| ID | Root cause | Evidence |
|---|---|---|
| RC-V1 | Video is an orphan page, not a flow step | Untracked files; only inbound link `app/account/page.tsx:13`; absent from `stepsFor` (`flow-core.ts:9`) and all submit handlers |
| RC-V2 | Three conflicting duration rules; none is the approved 10–25 s | `VideoVerification.tsx:12` (3–60), `verification-video/route.ts:54` (3–60), `video-verification.ts:6` (15–20), D-05 (10–25) |
| RC-V3 | Server trusts client-declared duration; no media probing | `durationSec` from form (`route.ts:53`), clamped client-side (`VideoVerification.tsx:106`); `ffprobe`/`ffmpeg` not installed (checked 2026-12-13) |
| RC-V4 | No structured persistence or gating | Evidence only in `AuditLog.detail` JSON (`route.ts:70`); `VideoEvidence`/`canGenerateInvoice` in `lib/identity/video-verification.ts` and `workflow-gate.ts` unwired |
| RC-V5 | Liveness correctly separated but never connected | Route returns `REQUIRES_LIVE_CHALLENGE` (`route.ts:80`); nothing requires video before invoice/submit, and video carries no face-track/replay analysis |

---

## 4. External dependencies — verified state (2026-12-13)

Checked by variable **name and SET/EMPTY state only**; no secret values were printed or read into this document.

| Dependency | State in this workspace | Consequence |
|---|---|---|
| `ACMS_OCR_URL`, `ACMS_OCR_TOKEN` | **Absent** from `.env`; also absent from `.env.example` | OCR always `MANUAL_REQUIRED`; MRZ/profile-match dead in practice (RC-P1/P2) |
| `DOC_ENC_KEY` | SET in `.env` | Encrypted document/video storage works |
| `REQUIRE_AV` | SET (3 chars) in `.env` | ClamAV behaviour depends on deployment; `CLAMD_HOST`/`CLAMD_PORT` exist only in `.env.example`, absent from `.env` |
| `ffmpeg` / `ffprobe` | **Not found** on PATH | No server-side duration/codec probing possible today (RC-V3) |
| face-api models (`public/vendor/face-api/models/`) | Present: `face_recognition_model.bin` (6,444,032 B), `ssd_mobilenetv1_model.bin` (5,616,957 B), landmark/expression/age-gender models, tiny detector | Browser detection/descriptors work offline; accuracy uncertified (RC-F5) |
| Liveness/face provider env (`*LIVENESS*`, `*FACE_PROVIDER*`, `*FFPROBE*`, `*VIDEO*`) | No such names in `.env`/`.env.example` | No external liveness provider configured; in-house challenge is the only mechanism |
| Email (`RESEND_API_KEY`) | SET in `.env` | Registration/email-verification path functional |

External decisions still required before implementation phases 3–6 (do not fake around these):

1. **OCR provider**: self-hosted endpoint capable of Dari/Pashto (Arabic script) + Latin MRZ lines, or an external provider with approved data-transfer terms for identity images. Must return per-field confidence. Benchmark on consented/synthetic samples before selection.
2. **Media probing**: install `ffprobe` on servers (preferred) or adopt a vetted server-side probe library; define timeout/size guards.
3. **Face/liveness provider** (D-04/D-05 procurement): keep in-house face-api + head-movement challenge as the interim, with manual-review fallback, until/unless a provider is procured. Any provider must return match score **and** liveness verdict separately from OCR confidence.

---

## 5. What is *not* broken (keep)

- MRZ TD3 parser with ICAO check digits and expiry status (`lib/identity/mrz.ts`) — correct and tested-shaped; it is starved by RC-P1, not defective.
- Fail-closed OCR adapter shape (HTTPS-only, redirect error, timeouts, response caps, field allowlist) in `lib/identity/ocr.ts`.
- Encrypted storage, magic-byte sniffing, AV scan, rate limits, and previous-file replacement in the video route.
- Server-side pending-review account creation for doc-face mismatch (`register/route.ts:43-54`) — the correct target behaviour; the UI contradicts it (RC-F1).
- Honest `REQUIRES_LIVE_CHALLENGE` semantics: a received video alone never asserts liveness.

---

## 6. Implementation plan (phases in order; do not skip)

> Preconditions for all phases: preserve the dirty tree (no reset/clean/stash/force-checkout); freeze/backup before schema work; no production deploy, push, migration, or APK publish without explicit approval; FINANCE isolation (D-02) must land before any new document/video surface is exposed to staff roles.

### Phase 1 — Baseline freeze and metrics (this document)
- [x] Root-cause inspection of passport/OCR/portrait, face-match, and Next→video paths.
- [ ] Agree golden-sample protocol: consented/synthetic passport/Tazkira/Amayesh images (Dari/Pashto/Latin), 3×4 photos, and 10–25 s videos for OCR/face/probe benchmarking. No real citizen biometrics for testing without consent/legal basis.
- Exit: owner confirms provider-benchmark plan and the video-gating policy question in Phase 6.

### Phase 2 — Contracts (pure, testable, no behaviour change)
- OCR result contract: per-field `{value, confidence}`, provider/model/version, warnings, `MANUAL_REVIEW_REQUIRED` status; MRZ fields retained. Keep similarity (face) fields permanently separate from OCR confidence.
- Face-decision contract: single server-owned decision enum consumed by UI and API (`MATCH | REVIEW | MISMATCH | INVALID` + distance), thresholds in one server config module (env-tunable, logged), replacing the duplicated client/server interpretations.
- Video contract: `VideoEvidence` fields (duration probed server-side, codec, size, sha256, storage key, status), verification result kept distinct from liveness challenge result.
- Exit: unit tests pinning boundary values (OCR confidence absent ⇒ manual; doc-face 0.55/0.72 edges; video 9/10/25/26 s edges).

### Phase 3 — Passport scanning and portrait extraction hardening
- Add document-boundary/perspective handling or, minimally, per-type capture guidance + server-side quality re-check on the stored image before OCR/face use; calibrate `SCAN_LIMITS` against Phase 1 samples instead of guesses.
- Per-document-type portrait zone templates (passport/Tazkira/Amayesh) replacing the generic largest-face-only heuristic; reject multi-face ambiguity to manual review rather than guessing.
- Persist the signup scan **before/with** registration transactionally (remove fire-and-forget `app/signup/page.tsx:66`); failures must surface to the citizen and staff queue.
- Exit: scan-quality and portrait-detection rates measured on the golden set; blur/dark/glare recapture guidance verified in Dari/Pashto.

### Phase 4 — OCR provider integration and MRZ
- Configure and benchmark a real `ACMS_OCR_URL` (or approved provider): Arabic-script fields + MRZ lines, per-field confidence, latency, failure modes.
- Wire one OCR path for all identity-document uploads (own docs, family docs, service docs where category-appropriate); store structured, versioned OCR results linked to the document; staff-correctable with audit trail (new version, never overwrite evidence).
- Profile-match flags (name/father/number/DOB) become advisory signals for staff, never sole rejection grounds.
- Unconfigured/failing provider ⇒ `MANUAL_REVIEW_REQUIRED` queue (D-04), with monitoring/alerting on OCR error rate.
- Exit: benchmark report; MRZ check-digit pass rate on golden set; `MANUAL_REQUIRED` no longer the silent default in configured environments.

### Phase 5 — Face-match decision repair (passport portrait vs 3×4)
- Fix RC-F1/RC-F2 first (small, high-value): make UI and server agree — `MISMATCH`/`INVALID` proceed to server pending-review exactly as `register/route.ts:43-54` already implements; remove the submit block at `app/signup/page.tsx:57`; route `REVIEW` to staff review (or explicitly document and test an auto-pass policy if owner chooses — do not leave it accidental).
- Stop trusting client descriptors as authority: re-extract descriptors server-side from stored photo/scan images (feature-flagged migration with compatibility fallback + audit), or at minimum verify client descriptors against server extraction before decisions.
- Calibrate `DOC_MATCH` thresholds on the golden set per track (Afghan 3×4 reference vs non-Afghan cropped-doc reference are different distributions — RC-F4); keep live-face bands (`BAND`) separate.
- Exit: mismatch→pending-review, review→review-queue, invalid→recapture-or-review flows proven by API + UI tests; no path where a mismatch silently creates an active account.

### Phase 6 — Video: 10–25 s, server-probed, wired into the flow
- Track the three video files in git (separate, reviewed commit) so the feature exists in checkout/deploy.
- Replace client-declared duration with server probing (ffprobe sidecar on servers; see §4 decision). Enforce **10–25 s inclusive** identically in component, route, and library; delete the 3–60 and 15–20 rules. Spoofed or unprobeable files ⇒ reject/manual-review, never pass.
- Persist structured `VideoEvidence` (schema change under Phase 8 approval) instead of `AuditLog.detail` JSON; keep encrypted storage + AV scan + replacement semantics.
- Wire reachability: add VIDEO as an explicit step/gate in signup and service/visa submission flows (Next from documents/face leads to video; video completion returns to the flow with status). **Owner decision needed:** is video mandatory before submit, before invoice (per dead `workflow-gate.ts` intent), or evidence-only with staff review? Recommendation: mandatory before invoice issuance, visible as a required step before final submit, with manual-review completion path if recording is impossible.
- Keep liveness separate: video receipt never sets liveness; existing head-movement challenge remains the liveness mechanism until a provider is procured.
- Exit: duration boundary tests (9/10/25/26 s, spoofed `durationSec`, truncated files); end-to-end Next→video→submit on web.

### Phase 7 — Staff review experience (R-02)
- Staff workspace showing, side by side and separately labelled: document image, OCR fields + confidence, MRZ validity, doc-face decision + distance, live-face result, video evidence status. Staff corrections append versioned results with audit.
- Manual-review queues for OCR-unavailable, face-REVIEW/MISMATCH/INVALID, and video issues share one worklist with reasons; citizen-facing status stays simple ("under review") without leaking scores.
- Exit: staff can approve/reject/request-recapture each signal independently; FINANCE role tested to see none of these surfaces (D-02).

### Phase 8 — Schema and persistence (approval-gated)
- Propose migrations (3-schema parity): structured OCR result, face-comparison result, video evidence, server draft (R-01). No migration runs without explicit approval (D-11); SQLite/PostgreSQL parity tests must pass.
- Exit: parity tests green; rollback plan documented.

### Phase 9 — Android parity and rollout
- Expo reference parity first (camera/document/video via the shared backend contracts), then Kotlin per `docs/ANDROID-KOTLIN-API-INTEGRATION-PLAN.md` (fix `/v1` base URL and snake_case DTOs, device-bound rotating tokens, native capture). Web/Android consume identical server decisions; no client-side threshold forks.
- Full regression: backend tests, Expo tests, new OCR/face/video boundary suites, FINANCE-isolation tests. Staged rollout with OCR/face/video metrics dashboards; manual-review staffing confirmed before any auto-pass band is widened.

---

## 7. Acceptance criteria for the repair as a whole

1. With OCR configured, a golden-set passport yields fields + confidences and MRZ validation; with OCR unconfigured/failing, the case lands in manual review with a visible reason — never a silent pass or hard reject.
2. Passport-portrait vs 3×4: MATCH proceeds, REVIEW/MISMATCH/INVALID reach staff review identically in UI, API, and mobile; the account state (inactive pending) is consistent across web/Android.
3. Video: 10–25 s enforced by server probing in every entry point; shorter/longer/spoofed uploads rejected; video is reachable from Next in every required flow and its absence blocks the agreed gate (submit or invoice).
4. FINANCE cannot retrieve identity documents, OCR results, face data, or videos (negative tests per role).
5. No fake success anywhere: every unavailable provider path surfaces `MANUAL_REVIEW_REQUIRED`/recapture to citizen and staff.
6. Dirty tree preserved; schema/production changes only under explicit approval.

## 8. Open questions for owner/provider (blockers marked)

- **[Blocker for Phase 4]** OCR provider selection and Dari/Pashto benchmark approval; data-transfer terms if external.
- **[Blocker for Phase 6]** ffprobe availability on target servers (install vs library) and video gating point (submit vs invoice).
- **[Blocker for Phase 8]** Production DB/schema strategy (D-11) before structured-evidence migrations.
- Golden-set sourcing/consent for benchmarking (Phase 1) — synthetic vs consented real samples.
- Face/liveness provider procurement (D-04/D-05) — interim in-house + manual review until decided.
