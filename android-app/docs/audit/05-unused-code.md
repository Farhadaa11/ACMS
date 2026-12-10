# 05 — Unused / dead code

## Dead components (no importers)
- `src/components/branding/BrandedBanner.tsx` — not imported anywhere (still exported from `src/components/branding/index.ts`).
- `src/ui/EmptyState.tsx` — not imported anywhere.

## Unused imports
- `app/(tabs)/home.tsx:9` — `ServiceCard` imported, never used (services.tsx is the real user).
- `app/(tabs)/profile.tsx` — `startPhoneVerification`/`verifyPhoneCode` are used; `type` import unused? No — verified: `type` not imported. OK.
- `app/login.tsx:7` — `translations` used via `translations[lang]`; `Language` type used. OK.

## Dead branches / duplicate code
- `app/face-verify.tsx:88–92` — `result2.review` and `result2.ok` branches are identical (both `router.replace('/(tabs)/home')`); the distinction is dead.
- `app/(tabs)/payments.tsx:41` — identical `setNotice(...)` executed twice consecutively in `submitReceipt`.
- `app/(tabs)/home.tsx:17` — `ToneName` import used only to cast `a.tone as ToneName` after typing `tone: string` (46); typing smell, not dead.
- `app/(tabs)/home.tsx:46` — `[] as {…}[]` odd assertion, works but noisy.

## Dead translation keys (keys defined, never read)
Measured: only ~41 distinct `t('key')` calls across app/src; `translations[lang].prop` is also used (login.tsx). The following families have **zero** readers because their screens hard-code strings instead (cross-ref 01):
- `uploadTitle` … `uploadCameraPermission` (15 keys) — upload-document.tsx hard-codes.
- `paymentsTitle` … `paymentsSecurityNote` (~42 keys) — payments.tsx hard-codes.
- `appointmentsTitle` … `appointmentsNoticeCancelling` (~45 keys) — appointments.tsx hard-codes.
- `serviceDetailBack` … `serviceDetailFeeLabel` (~29 keys) — services.tsx hard-codes.
- `casesDetailBack` … `casesInvalidDropped` (13 keys) — cases.tsx hard-codes.
- `profileCardAccount` … `profileNoteBody` (~28 keys) — profile.tsx hard-codes.
- `homeTitle`, `homeHint`, `comingSoon`, `documents`, `info*` partially, `actionServices`/`actionAppointments`/`actionPayments` (used), `actionEditProfile` vs `actionProfileEdit` (duplicate keys, one unused).
Note: `tests/architecture-guard.test.cjs` enforces key *parity* across languages, not key *usage* — dead keys pass CI.
