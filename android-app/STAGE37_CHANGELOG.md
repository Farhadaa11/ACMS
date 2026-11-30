# Stage 37 — Android Service Form Schema Hardening

- Extracted server-provided service-form schema parsing into a testable pure JavaScript module (`serviceFormSchema.mjs`).
- Rejects malformed schema JSON, malformed field keys, missing labels, duplicate field keys, and select fields without valid options.
- Bounds schema fields to 40, options to 30 per select, labels to 100 characters, option values to 80 characters.
- Normalizes select options by trimming, removing empty entries, and deduplicating.
- Preserves typed declaration for TypeScript usage from the mobile app.
- Added Node tests covering valid normalization, duplicate/invalid keys, malformed JSON, and caps.

## Verification
- `node --test tests/*.test.cjs`: 101 passed, 0 failed.
- Android build / TypeScript checks not executed here because dependencies are not installed; no APK was produced.
