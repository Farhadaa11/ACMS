# ACMS Stage 64 — Root Cause and Fix Log

## Scope and environment
- Working tree: extracted `ACMS-UNIFIED-FINAL.zip` at `/mnt/data/acms_audit`.
- No Git metadata exists in this extraction; original state is compared against the uploaded ZIP when possible, but Git diff/status cannot be used.
- `node_modules` is absent and network installation is unavailable. Project `tsx`, Next, Prisma, ESLint, Expo/EAS, and DB runtime verification are blocked.
- No live database, production records, migration, reset, or citizen documents were touched.

## Confirmed fixes

### Manual payment example was incomplete
- Files: `.env.sqlite.example`
- Root cause: example lacked `PAYMENT_MODE`, bank account sample, and the sample secret fields required by the manual receipt flow's regression test.
- Fix: added explicit local-only manual payment values and placeholder secrets. Comments warn that these must not be used in production.
- Validation: `payment-env-example.test.mjs` passed 2/2.

### Legacy anonymous payment default was not explicitly documented
- File: `.env.example`
- Fix: added `ACMS_ALLOW_LEGACY_ANON_PAYMENT="false"` with an explicit-review comment.
- Validation: `stage37-legacy-and-seed.test.ts` passed 3/3.

### Missing translations for liveness failure messages
- File: `lib/i18n/dict-biometric.ts`
- Root cause: ten exact Dari error messages in `lib/face/http.ts` were missing English and Pashto dictionary entries.
- Fix: added English/Pashto entries for all ten messages.
- Validation: `security.test.ts` translation audit passed.

### Document encryption key cache clarity/type safety
- File: `lib/docs.ts`
- Fix: cache lookup now returns a matching cached key directly; otherwise derives the key, updates cache, and returns the derived buffer. This avoids nullable-cache return flow and is easier to type-check.
- Validation: selected-source TypeScript typecheck passed with global TypeScript plus globally available Node types; this does not replace project-version typecheck.

### Android application contract declaration did not match `.mjs` declaration resolution
- Files: `android-app/src/lib/api/applicationsContract.d.mts` (added), old `applicationsContract.d.ts` removed.
- Root cause: the module is `.mjs`, but its declaration was named `.d.ts`; TypeScript's module-aware resolver expects `.d.mts` for an ESM declaration. Android screens and API helpers import `ApplicationItem`/`ApplicationsPage` from that `.mjs` module.
- Fix: moved the contract declaration to the matching `.d.mts` name.
- Validation: isolated TypeScript compilation of a consumer importing `ApplicationItem` and `ApplicationsPage` from the exact `.mjs` path passed.

## Test contract/fixture corrections (implementation preserved)
These were corrected after inspecting the source-of-truth logic, rather than weakening runtime behavior:
- `tests/mfa-wiring.test.ts`: SQLite source schema is generated from the main schema and must include MFA fields for full migration parity.
- `tests/appointment-calendar.test.ts`: source-schema parity includes appointment outcome fields and `ConsulateHoliday`.
- `tests/service-docs.test.ts`: BIRTH requires `RELATIVE_ID`, as specified in the service document catalog.
- `tests/special-identity-core.test.ts`: applicant photo fixture uses `image/jpeg`, not PDF; the configured photo MIME rule accepts JPEG/PNG.
- `tests/production-db-config.test.ts`: compares normalized model semantics, not raw formatting/comments; provider-specific datasource assertions remain.
- `tests/stage37-legacy-and-seed.test.ts` and `tests/case-progress.test.ts`: root paths use `process.cwd()` for the project test command/fallback runner instead of `import.meta`.
- `tests/official-forms-generated.test.ts`: signature inventory and duplicate-field logic now explicitly handle `LabelField`, which has text/coordinates but no `key`. This fixed the test's TypeScript compile error without relaxing the checks.
- `tests/service-docs-gate.test.ts`: VISA fixture now includes a valid generated/signed generic form so the test isolates pending receipt ownership rather than bypassing the Stage 48 generic-form gate.

## Important hypothesis rejected during review
A first hypothesis that generic services should bypass the official-form gate was rejected after checking `tests/official-form-stage48.test.ts` and `lib/official-forms/registry.ts`. The canonical `formDefFor` intentionally supplies a generic ACMS form for services without a mapped official form, and Stage 48 requires its signature/generation gates. The implementation in `lib/official-forms/state-core.ts` was restored unchanged; the test fixture was fixed instead. Stage 48 and service-docs-gate tests then passed together.

## Test wiring
- `package.json` root `test` command now includes the eight omitted pure suites: case progress, face snapshot core, generated official forms, schema parity, service form, Stage 58 flow/access, passport paths, and witness rules.
- `test:workspace` now invokes `test:infra` and `test:deploy` in addition to the prior suites.
- PostgreSQL-dependent integration tests remain separate and gated; they were not added to a default non-disposable test run.

## Blockers and remaining audit
- Full `npm test` cannot start: `tsx: not found`.
- Full project `tsc` cannot be interpreted as a valid project result because dependencies/types are absent. A global TypeScript 5.8.3 run emitted 7,985 diagnostics, primarily unresolved React/Next/Expo/Prisma/Node types and JSX cascades. The package declares TypeScript 5.6.3; project-version check remains blocked.
- No runtime SQLite/PostgreSQL test, migration, backup/restore, Android SDK build, EAS build, OCR/face hardware test, government integration, or performance benchmark has been run.
