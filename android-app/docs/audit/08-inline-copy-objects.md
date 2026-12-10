# 08 — Inline copy objects that bypass translations.ts

`translations.ts` is intended as the single typed source (`TranslationKey`). These screens keep private copy objects instead — type-unsafe, unreviewed, and invisible to the parity guard.

| File | Object | Languages | Pashto quality |
|---|---|---|---|
| app/login.tsx:15–19 | `errors` (14 MobileAuthCodes) | da/ps/en | Real Pashto (unreviewed) |
| app/login.tsx:20–24 | `mfaText` | da/ps/en | Real Pashto (unreviewed) |
| app/login.tsx:25–29 | `faceText` | da/ps/en | Real Pashto (unreviewed) |
| app/login.tsx:31 | `signupLabel` + forgot-password ternary (117) + eye labels (112) | da/ps/en | Mixed |
| app/password-recovery.tsx:12–15 | `copy` (18 fields) | da/ps/en | Real Pashto (unreviewed) |
| app/(tabs)/profile-edit.tsx:21–55 | `copy` (20 fields) | da/ps/en | Real Pashto (unreviewed; subtitle line 34 is broken: 'د اندروید بیا لوډېږږي' — garbled/Dari mix) |
| app/face-verify.tsx:16–47 | `faceVerifyCopy` (8 fields) | da/ps/en | Real Pashto (unreviewed; some strings garbled, e.g. line 35) |
| app/(tabs)/cases.tsx:24–28 | `EVENT_LABELS` (13 statuses) | da/ps/en | Real Pashto (unreviewed) |
| app/(tabs)/cases.tsx:22–23 | `DOC_STATE_FA`, `DOC_TONE` | Dari only | — |
| app/upload-document.tsx:17–24 | `hintText`, `errorText()` | Dari only | — |
| app/welcome.tsx:9–16 | `steps`, `translations`, `refs` arrays | fa/ps/en | Real Pashto (unreviewed) |
| src/lib/api/applicationsContract.mjs:63–66 | `NEXT_ACTION_FA` | Dari only | Intentional (web-portal parity) |

Impact: two competing i18n systems. Consolidation (move inline copy into translations.ts, keep real Pashto where it exists, mark "needs native review") belongs to the language-layer step.
