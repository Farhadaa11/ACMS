# Stage 42 — Android Mobile Payment Contract Hardening

- Invoice numbers must be non-blank and duplicate detection is case-insensitive after trimming.
- Payment invoice line-item code/title must be non-blank.
- Parsed line items are returned through an explicit allowlist, removing unknown server properties.
- Added tests for whitespace invoice IDs, case-insensitive duplicate invoice numbers, blank line-item metadata, and unknown-property stripping.

## Verification
- `npm run test:all`: 119 passed, 0 failed.
- `npm run typecheck`: blocked in this environment because dependencies are not installed (`expo/tsconfig.base`, React, Expo modules/types missing); not a clean typecheck.
- No APK/AAB or physical-device test was performed in this stage.
