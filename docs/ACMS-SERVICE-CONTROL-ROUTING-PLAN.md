# ACMS — Admin Service Control, Staff Reports, Document Export & Consular Routing

Status: implementation plan (written before code changes, per requirements §7).
Backup taken before any edit: `C:\Users\PC\AppData\Local\Temp\kilo\acms-backups\20261213192607` (20 files).

## What already exists (inspected, reused — not rebuilt)

| Capability | Existing implementation |
|---|---|
| Service catalog + active flag | `Service.active`, `code @unique` (`prisma/schema.prisma:62-78`); seeded catalog `prisma/seed.ts:12-15` incl. `IDENTITY_VERIFY_SPECIAL` |
| Single-service ON/OFF | `PATCH /api/admin/[res]` `services` branch: `SUPER_ADMIN` only, `active` toggle, `SERVICE_UPDATED` audit |
| Backend availability gate | `POST /api/requests` rejects inactive service (404); `GET /api/services` lists active only |
| Consulates + per-service availability | `Consulate` (`code` e.g. `MHD` = Mashhad), `ConsulateService` (unique consulate+service, `active`), `ConsulateJurisdiction` |
| Smart routing | `lib/routing.ts` + `lib/routing-core.ts`: residence/jurisdiction/capacity → center; used when citizen does not choose |
| Staff scoping (server-side) | `lib/access.ts requestScope()`: GLOBAL / BRANCH (`consulateId`) / DEPARTMENT (`Service.departmentId` + `consulateId`), fail-closed; `accessibleRequest` adds PAID gate; FINANCE via `accessibleRequestForDocs` + `categoryVisibleTo` (D-02) |
| Document view/download audit | `app/api/documents/[id]/route.ts`: `DOC_VIEWED` / `DOC_DOWNLOADED` audit; FINANCE category restriction |
| Reports + export | `GET /api/admin/reports` (periods, JSON/CSV/SpreadsheetML-XLS, `report.view`/`export.data`, scoped, audited `REPORT_VIEW`/`REPORT_EXPORT_*`); `lib/reports-core.ts` summarize/CSV/XLS |
| Case print sheet | `GET /api/admin/requests/print` HTML sheet, audited `CASE_SHEET_VIEWED` |
| Audit trail UI/API | `GET /api/admin/audit`, hash-chained `AuditLog` (`userId, action, target, detail, createdAt`) |
| Roles | String roles in `lib/rbac-core.ts`: SUPER_ADMIN, IT_ADMIN, CONSULAR_ADMIN, DEPT_MANAGER, OFFICER, section officers, FINANCE, SUPPORT_OFFICER, CITIZEN |
| Mashhad special-identity precedent | `DEFAULT_APPOINTMENT_ROUTES` (`ZAH→MHD`, `MHD→MHD` for IDENTITY_VERIFY_SPECIAL) in `lib/consular-units-core.ts:26-29`; seeded Mashhad consulate code `MHD` |

Known inconsistency (not silently "fixed" beyond routing config): `lib/special-identity-core.ts`
uses codes `AFG-MASHHAD` / `SPECIAL_IDENTITY_VERIFICATION` that do not exist in seeded data
(`MHD` / `IDENTITY_VERIFY_SPECIAL`); it is currently unused pure logic. Routing here is driven
by DB configuration, not those constants.

## Gaps to implement (this change)

1. **Service availability scheduling + citizen message** — new additive `Service` fields:
   `unavailableMessage`, `activateAt`, `deactivateAt`, plus effective-availability core
   (`lib/service-availability-core.ts`). Effective active = manual `active` AND not before
   `activateAt` AND not at/after `deactivateAt`. Bulk set-active clears `deactivateAt`;
   bulk set-inactive clears `activateAt`. Enforced in `POST /api/requests`, passport draft
   create + final submit, and `GET /api/services` filtering. Deactivation never touches
   existing requests (no code path modifies them).
2. **Admin service control API + UI** — `app/api/admin/service-control/route.ts`
   (SUPER_ADMIN only, matching existing service-PATCH convention):
   `GET` all services with effective status + last changer (from audit), `POST action=set`
   bulk/single availability (+message/schedule), `POST action=routing` centralized config.
   Per-service `SERVICE_AVAILABILITY_CHANGED` / `SERVICE_ROUTING_CONFIGURED` audit rows.
   UI `components/admin/ServiceControlPanel.tsx` mounted in dashboard services section:
   checkboxes, select-all, bulk buttons with `confirm()`, per-row toggle/message/schedule,
   centralized-routing config, who/when column.
3. **Citizen consular-office selection** — public `GET /api/consulates` (active offices with
   address/services); picker in register + visa forms (explicit choice only, nothing
   auto-selected); server validates eligibility (active consulate + active `ConsulateService`
   link when links exist for the service) → `400 CONSULATE_NOT_ELIGIBLE`.
4. **Separate selected vs processing office** — new additive `ConsularRequest.processingConsulateId`.
   Semantics: `consulateId` = citizen-selected submission office (or routed center when the
   client sent none — legacy behavior); `processingConsulateId` = actual processing center.
   `assignedOffice` continues to display the processing center name for staff.
   `lib/access.ts` scope for BRANCH/DEPARTMENT becomes
   `OR[consulateId=mine, processingConsulateId=mine]` (factored to pure `buildScopeWhere` for
   tests) so central-center staff see centrally routed cases and legacy rows (processing null)
   still match via `consulateId`. Reports appointment count switches to `sc.consulateId`.
5. **Centralized routing config** — `Service.centralized`, `Service.centralConsulateId`.
   At submission, centralized services route to the configured center regardless of the
   citizen's selected office; missing/inactive center → `409 SERVICE_ROUTING_NOT_CONFIGURED`
   (audited, fail-closed). Routing recorded as `RequestEvent` + `REQUEST_ROUTED` audit with
   selected/processing ids. Migration sets `IDENTITY_VERIFY_SPECIAL → MHD` (by code lookup,
   only if that consulate exists) as the initial configuration — logic itself is config-driven.
   No rerouting of in-processing applications: processing center is fixed at creation;
   office change endpoint (below) refuses once processing has started.
6. **Authorized office change** — `PATCH /api/admin/requests/office`
   (SUPER_ADMIN/CONSULAR_ADMIN within scope): early states only
   (`DRAFT/SUBMITTED/DOCUMENTS_RECEIVED`), eligibility re-validated, processing recomputed
   per routing rules, `REQUEST_OFFICE_CHANGED` audit + event.
7. **Staff reports/search/export** — extend `GET /api/admin/reports` with in-scope filters
   (`serviceCode`, `status`, `consulateId`, `processingConsulateId`) and `byProcessingCenter`
   dimension (additive in `lib/reports-core.ts`); extend `GET /api/admin/requests` filters
   (`q`, `status`, `consulateId`, `processingConsulateId`, date range) inside the existing
   scope, FINANCE whitelist unchanged. UI `components/admin/StaffReportsPanel.tsx` at
   `/admin/reports`: filters, metrics/tables, CSV/XLS export buttons (audited server-side),
   application search with copy/print actions. Print sheet gains an official-use watermark
   (user + timestamp). PDF = existing browser print-to-PDF of the case sheet; no new PDF
   dependency is added (SpreadsheetML XLS + CSV remain the server export formats).
8. **Citizen + staff visibility of offices** — `GET /api/my/applications` returns
   selected-office and processing-center names; admin requests list returns the same names
   for staff rows (FINANCE whitelist unchanged).

## Database changes (additive only, safe for existing data)

- `Service`: `unavailableMessage TEXT NOT NULL DEFAULT ''`, `centralized BOOLEAN NOT NULL DEFAULT false`,
  `centralConsulateId TEXT NULL`, `activateAt TIMESTAMP NULL`, `deactivateAt TIMESTAMP NULL`.
- `ConsularRequest`: `processingConsulateId TEXT NULL` + index `[processingConsulateId, status, createdAt]`.
- Data update in same migration: `IDENTITY_VERIFY_SPECIAL.centralized=true`,
  `centralConsulateId = <id of Consulate code MHD>` guarded by EXISTS.
- Applied identically to `prisma/schema.prisma`, `prisma/schema.postgres.prisma`, and the
  generated SQLite source schema (`npm run db:sync:sqlite-source`), keeping the schema-parity
  test green. Legacy rows: `processingConsulateId` stays NULL; scope OR-logic preserves access.

## Verification

New `tests/service-control-routing.test.ts` (pure cores, following repo pattern): effective
availability + scheduling, bulk validation, eligibility, processing-center resolution
(centralized vs selected distinct), scope-where for BRANCH/DEPARTMENT/GLOBAL/FINANCE,
reports `byProcessingCenter`. Full `npm test`, `tsc --noEmit`, scoped eslint, `prisma validate`
for PG schema. Route-level auth/audit wiring is verified by inspection + typecheck; live HTTP
integration against a disposable DB is listed as remaining verification if not run.

## Phase 2 addendum (completion + live verification)

Implemented after the plan above:

- **Passport consulate selection (A)** — `app/passport/page.tsx` now fetches
  `GET /api/consulates`, offers an explicit optional selector (nothing auto-selected,
  filtered to offices linked to `PASSPORT`), and sends `consulateId` on draft create,
  draft edit, and final submit. `POST /api/passport/applications` already re-validated
  eligibility; `PATCH /api/passport/applications/[id]` now also accepts `consulateId`
  while the application is `DRAFT`, re-validates eligibility server-side, recomputes the
  processing center via `resolveProcessing`, and audits `PASSPORT_CONSULATE_CHANGED`.
- **Reports payments filter (B)** — `GET /api/admin/reports` payment aggregation now
  applies the same `serviceCode`/`status`/`consulateId`/`processingConsulateId` filters
  (`request:{...sc.where,...extra}`) instead of scope only. Report payloads remain
  aggregate-only (status/center/service/payment amount+currency); FINANCE keeps
  `report.view` and deliberately not `export.data` (`lib/rbac-core.ts`), so FINANCE CSV/XLS
  export returns 403 while CONSULAR_ADMIN/SUPER_ADMIN exports succeed and are audited
  (`REPORT_EXPORT_CSV`/`REPORT_EXPORT_XLS`).
- **PDF decision (C): NOT implemented — gap documented.** The project has no PDF library
  (checked `package.json` dependencies; none match pdf/xlsx). Server-side report formats
  remain CSV and SpreadsheetML XLS. The supported PDF path stays browser print-to-PDF of
  the case sheet (`GET /api/admin/requests/print`) with its official-use watermark.
  A hand-rolled PDF writer was rejected: Persian/Arabic/Pashto shaping and font embedding
  without a vetted library would produce broken output and new risk. PDF export must not
  be claimed as supported until a vetted server-side PDF dependency is approved and tested.
- **Central routing verification (D)** — live-verified against a disposable DB (below):
  configuring `IDENTITY_VERIFY_SPECIAL.centralized=true, centralConsulateId=<MHD consulate>`
  via `POST /api/admin/service-control` (`action:"routing"`, audited
  `SERVICE_ROUTING_CONFIGURED`) routes new submissions to `processingConsulateId=MHD`
  while `consulateId` keeps the citizen-selected office; a pre-existing application was
  not rerouted. No hardcoding: `grep` shows zero `MHD`/`MASHHAD` occurrences in
  `lib/service-availability-core.ts`, `app/api/requests/route.ts`, `lib/access.ts`, and
  `app/api/passport/applications/route.ts`; the destination comes from DB configuration
  (migration sets it by `code='MHD'` lookup).
- **Legacy review (F)** — `lib/special-identity-core.ts` (`AFG-MASHHAD`,
  `SPECIAL_IDENTITY_VERIFICATION`) is referenced only by
  `tests/special-identity-core.test.ts` (registered) and a stray unregistered duplicate
  test file at the project root; no runtime imports exist under `app/`, `lib/` (other than
  itself), or `components/`. Its constants do not match seeded data (`MHD` /
  `IDENTITY_VERIFY_SPECIAL`), so `canSendMashhadPackage` could never match a real record:
  the module is obsolete pure logic, retained untouched this phase. Removal requires
  deleting its test file and the root duplicate in the same change.
- **Live HTTP verification (E)** — run against a dedicated disposable SQLite database
  (`C:\Users\PC\AppData\Local\Temp\kilo\phase2\test.db`, created from
  `prisma/schema.sqlite-source.prisma`, seeded synthetic accounts only, deleted after the
  run; the development `dev.db` was not touched) with the dev server on port 3100
  (`OTP_LOGIN_MODE=off`, `FACE_LOGIN_MODE=off` for the test process only; synthetic Afghan
  profile for the seeded citizen test account). Script:
  `C:\Users\PC\AppData\Local\Temp\kilo\phase2\live-test.mjs` — **37/38 checks pass**,
  covering: citizen selects consulate + submits passport (draft/PATCH/submit, uploads,
  stored `consulateId`/`processingConsulateId`); pre-config vs post-config special-identity
  routing with no silent reroute; Mashhad staff visibility; reports/filters/CSV/XLS and
  audit rows (`REPORT_EXPORT_*`, `SERVICE_ROUTING_CONFIGURED`,
  `SERVICE_AVAILABILITY_CHANGED`, `PASSPORT_CONSULATE_CHANGED`, `REQUEST_ROUTED`); admin
  disables PASSPORT → new passport/requests submissions 409 `SERVICE_UNAVAILABLE` while
  existing submissions stay accessible. The single remaining script check (Zahedan selected
  office not seeing the Mashhad-routed case) contradicts the approved §4 scope design
  (`OR[consulateId, processingConsulateId]` — the citizen-selected office legitimately
  retains visibility); the unauthorized case was instead verified separately
  (`unauthorized-check.cjs`): a synthetic CONSULAR_ADMIN at an unrelated branch (IFN)
  neither lists the routed application nor opens its print sheet (404).
- **VPS readiness unchanged**: production Docker image build/smoke have still not passed;
  unit/live tests alone do not change the NOT READY decision.
