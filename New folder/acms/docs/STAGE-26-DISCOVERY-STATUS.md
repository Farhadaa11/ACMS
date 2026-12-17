# ACMS Stage 26: discovery and verification status

Scope of this pass: full-project discovery, test execution, and one defect fix.
It is NOT a production-readiness sign-off.

## Environment limits (why most gates did not run)
The sandbox had no npm registry access, no PostgreSQL, no ClamAV and no browser.
So `npm install`, `prisma generate`, `tsc`, `eslint`, `next build`, migrations,
E2E and camera tests were **not executed**. Do not read their absence as a pass.

## What was verified (command output, not inspection)
| Check | Result |
|---|---|
| `tsx --test` on all 64 files in `tests/` (baseline) | 514 tests: 509 pass, 0 fail, 5 skipped |
| The 5 skips (need `sharp`) with `sharp` temporarily available | pass (9/9 in the 3 upload/media files, 0 skipped) |
| `node scripts/final-readiness.mjs` | Before: 1 error (`.env.test.example` missing). After: 0 errors, 3 warnings |
| Test files not wired into `package.json` | none |

The tests cover pure cores (matching, liveness, anti-spoofing, RBAC, CSRF, CSP,
crypto helpers). They do not exercise Prisma, HTTP routes or the browser.

## Fixes made
- Restored `.env.test.example` (placeholders only, disposable-DB warning).
  The Stage 23.21 evidence lists it as present; it was lost before Stage 24.
- `POST /api/account/family/[id]/photo` had no rate limit although it runs sharp,
  the antivirus scan and an encrypted write. It now uses `rateLimitShared`
  (10 per 10 min per user+IP, after auth and ownership checks), records a
  `RATE_LIMITED` security event and returns 429 with `retry-after`, matching the
  sibling upload routes.
- New `tests/upload-ratelimit-wiring.test.ts` (4 static wiring tests, registered in
  `npm test`). Checked by mutation: removing the limiter makes 2 of 4 fail.
  These tests check wiring only; they do not exercise a running server.
- Re-run after these changes with `sharp` linked: 518 tests, 518 pass, 0 skipped.
  Without `sharp`, the upload tests skip, as before.

- ACMS-004 (document version / 40-document cap race), application layer:
  `POST /api/documents` used count -> findFirst -> create as three separate calls.
  The check, next-version computation and insert now run in ONE Serializable
  transaction (`lib/document-version.ts`, reusing `withSerializableRetry`). A unique-violation
  (P2002) is retried like a serialization conflict (P2034). The encrypted file is removed on
  every failure path (cap reached, conflict, error) so no orphan stays on disk. A conflict that
  survives the retries now returns 409 "try again" instead of a misleading 400.
- `prisma/postgres-constraints/003_document_version_uniqueness.sql`: unique index on
  (requestId, category, version) as a second layer of defence. Same convention as 001/002:
  transactional, re-runnable, aborts with a clear message if duplicates exist, never deletes
  data. It is deliberately NOT in `schema.prisma` (existing data may contain duplicates; apply
  it on staging after review). Listed in `docs-production-postgresql.md`.
- `tests/document-version.test.ts` (8 tests, in `npm test`): a concurrency MODEL, not PostgreSQL.
  The model first reproduces the old bug (duplicate versions), then shows the new code gives unique
  contiguous versions and respects the cap; 4 deliberate sabotages of the helper were each caught.
- i18n: added en/ps entries for the two new user messages (the existing i18n test caught the
  missing one). The Pashto text was written by me and needs a native-speaker review.
  The audit count went from 548 to 546 untranslated messages (not worse).
- Final run with `sharp` linked: 526 tests, 526 pass, 0 fail, 0 skipped.
  Strict `tsc` on `lib/document-version.ts` + `lib/tx-retry.ts` alone: no errors.
  The two edited routes only passed a syntax check; they are NOT typechecked
  (`next`/`prisma` types are unavailable here), including the `db as unknown as DocClient` cast.

Not changed, same pattern: `account/family/[id]/documents` and `account/identity-docs`
check their caps with count-then-insert (no version column, so only the cap can overshoot).

## R-05 review (66 mutating routes, static)
A token scan flagged 7 routes as "no auth"; reading them showed all use `actor()`
from `lib/guard` with a permission or scope check, so they were false positives
(`admin/branches`, `admin/doc-access/[id]`, `admin/face`, `admin/family-verification`,
`admin/identity-docs`, `admin/transfers`, `account/family/[id]/biometric`).
Still without a rate limit (authenticated, lower risk, not changed):
`account/biometric` DELETE, `account/household` PATCH, `account/identity-docs/[id]` DELETE,
`account/route` PATCH, and most `admin/*` mutations. The scan is token-based, so this
list is a lead, not proof; a line-by-line review is still open.

## Biometric architecture (read from source, classification per component)
| Component | Status |
|---|---|
| Face embedding (face-api 128-d, client-side) | Implemented; descriptors are computed in the browser |
| Matching (euclidean; ACCEPT <=0.5, GRAY <=0.65 to human review, else reject) | Implemented; thresholds in `lib/face/core.ts` |
| Liveness | Head-pose challenge (random order), server re-analyses frame traces. Heuristic, **not** certified PAD |
| Anti-spoofing | Heuristics (frozen/duplicate frames, noise, motion coupling, virtual-camera label). Weak signals, can be evaded |
| Template/evidence storage | AES-256-GCM at rest; evidence has retention + purge cron; no raw vectors in evidence |
| Challenge state | Server-side state machine, atomic claim, single use |
| Fallback verification | Gray band goes to human review |

Known trust gap: the server accepts client-computed descriptors, so a hostile
client can submit any vector. Mitigations exist (challenge timing, frame
analysis, identical-vector rejection), but server-side embedding of a submitted
image would be the stronger design.
Thresholds (0.5/0.65) are face-api defaults, not calibrated on this
population. Calibration needs a labelled local dataset.

## Remaining work, ranked (needs network/infra)
1. Generate and review `package-lock.json`; run `npm ci`, `tsc`, `lint`, `build`, `npm audit`.
2. Create the PostgreSQL baseline migration on a disposable DB; apply the
   two SQL constraint files; run structure/orphan checks.
3. ACMS-004: run `003_document_version_uniqueness.sql` on staging after checking for duplicates, then
   a real multi-connection upload test (the code fix is in, but only modelled, not proven on Postgres).
4. Real-Postgres concurrency tests (appointments, holidays, documents).
5. R-05: line-by-line review of the routes listed above (auth gaps were not found).
6. IDOR/BOLA tests across branches with two real accounts.
7. Browser tests: camera permissions, blur/lighting guidance, retake, CSP enforce rollout.
8. EICAR/ClamAV, backup -> restore drill, independent security assessment.

## Camera capture review (Stage 26, continued)

Verified by tests (pure logic only; no real camera/browser available):
- Fixed stream leak: `begin()` used `Promise.all([loadFaceApi, openCamera])`; if the model load failed after the camera opened, the stream was never stopped. Now `settleOpen()` stops it.
- Fixed unmount-during-start: a stream opened after the component unmounted is now stopped (`alive` ref); cleanup also releases `video.srcObject`.
- Retry after the camera was cut (`track.onended`) now reopens the camera instead of looping on a dead stream.
- Resolution: ideal 1280x720 (640x480 on low-end devices) with graceful fallback, front/rear/deviceId supported by `captureAttempts()` (default stays front camera; no UI switch yet).
- Lighting/blur: the sampler already measured `lum` and `sharp` but never showed them to the user. `assessFrames()` now gives on-screen guidance (dark/bright/blurry) in the face-matching stage. It is advisory only; the server decision (BAD_LIGHT 45/215) is unchanged.
- New: lib/face/quality.ts, tests/camera-quality.test.ts (10 tests, registered in npm test), 3 en/ps strings in dict-biometric.ts (Pashto is a draft; needs a native reviewer).

Not verified / still open:
- No real-camera, iOS/Android or browser test. FaceCapture.tsx was only syntax-checked (no react types offline), not type-checked.
- `blurBelow=1.0` is an uncalibrated guess: sharpness is measured on a 64x48 grid. Treat as a weak hint.
- No preview/retake step: the live flow is video-based, only the photo-upload paths (PhotoField, DocumentScan) use native file capture.
- No camera-switch button, no exposure/focus control (not reliably available via getUserMedia).
- 9 .mjs test files are not listed in the `npm test` script (backup-stream, calendar-integrity-sql, db-schema-core, lint-config, lockfile-bootstrap, migration-safety, next15-security-upgrade, portable-postgres, run-bin). They pass when run directly with tsx --test.

## Rate-limit review of upload routes (Stage 26, continued)
- All five citizen routes that run sharp/ClamAV/encrypted writes (family photo, family documents, identity docs, documents, manual payment) call rateLimitShared. The two admin routes with prepareFace (admin/face, admin/[res]) are staff-only and not limited.
- documents and pay/manual returned 429 without a `retry-after` header; fixed. tests/upload-ratelimit-wiring.test.ts now covers all five routes (static wiring only, no runtime/HTTP test).
- Left unchanged on purpose: account/biometric DELETE (idempotent, 404 after first call), account/household PATCH (immutable after first choice); both cheap, session-scoped and audited.

## Document caps for identity/family documents (Stage 26, continued)
- identity-docs and family/[id]/documents did count-then-insert, so concurrent uploads could exceed the cap. Both now use lib/capped-create.ts (cap check + insert in one Serializable transaction with the project's withSerializableRetry). The cheap early count check stays as a fast path before OCR/encryption.
- Orphan encrypted files are removed on CAP and on conflict; a persistent conflict returns 409 with the existing "try again" message.
- tests/capped-create.test.ts (5 tests): optimistic-conflict model (10 concurrent, cap 3 -> exactly 3), reproduction of the old bug, wiring. Mutations (no cap check, no retry) are caught.
- NOT verified: real PostgreSQL behaviour, tsc type-check of the two routes (they use `db as any`/`tx:any`), HTTP-level test. Needs staging.

## Tailwind CSS as the main CSS pipeline (Stage 26, continued)
- Done: Tailwind v3 (already a dependency) now applies to the whole app: `content` covers app/ and components/; `@tailwind components/utilities` live at the END of app/globals.css (so utilities can override legacy rules); app/tailwind.css and the per-page imports in exchange and dashboard/transfers were removed.
- `corePlugins.container=false`: the legacy `.container{width:min(1180px,...)}` in globals.css would otherwise be overridden by Tailwind's container plugin. preflight stays off on purpose (would restyle every legacy page).
- Collision audit: of 150 legacy class names, only `container` collides with a Tailwind name. tests/tailwind-pipeline.test.ts (4 static tests) guards config, ordering, removed imports and collisions.
- NOT done: the ~524 legacy rules in globals.css, super/super.css and ~120 inline `style={{}}` were NOT converted to utility classes. That is a visual refactor of every page and cannot be verified without a browser; it should be done page by page.
- NOT verified: a real Tailwind build (offline sandbox only has Tailwind v4 without PostCSS, the project uses v3.4) and rendering. Run `npm run build` and compare pages before merging.
- Theme note: Tailwind colors (navy, brand, gold...) are fixed hex values from tailwind.config.ts; the admin theme editor only changes the CSS variables used by legacy rules, so Tailwind-styled pages do not follow theme changes yet.

## Payment page: bank details + online gateway button (Stage 26, continued)
- app/pay/page.tsx: in PAYMENT_MODE=manual the page shows the embassy bank card (card number, IBAN, holder, copy buttons, invoice amount, note about payment date/time being matched to the invoice) and a disabled "online payment (coming soon)" button. In PAYMENT_MODE=gateway the button is active and submits to the existing POST /api/pay, which already returns `redirectUrl` from the gateway adapter and the page redirects there.
- Bank data is NOT hard-coded: BANK_CARD_NUMBER / BANK_IBAN / BANK_ACCOUNT_HOLDER in env (placeholders in .env.example, supplied by the owner as fake). GET /api/pay returns them only in manual mode. In production only a 16-digit Luhn-valid card and IR+24-digit IBAN are shown (the sample values are NOT valid and would be hidden).
- New: lib/bank-info-core.ts, components/pay/BankDetails.tsx, components/pay/OnlineGatewayButton.tsx (Tailwind utilities), tests/bank-info.test.ts (6 tests).
- NOT verified: visual rendering (never run in a browser; Tailwind v3 build unavailable offline), a real gateway adapter/redirect, tsc of the TSX files (syntax-checked only). The gateway adapter itself (lib/gateway/adapter) was not changed or tested here.
