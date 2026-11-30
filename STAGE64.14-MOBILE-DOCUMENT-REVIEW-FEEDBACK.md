# ACMS Stage 64.14 — Mobile Document Review Feedback

## Scope
- Preserve the server-provided `reviewNote` in the Android document response contract.
- Validate notes defensively: optional/null or a bounded string (<= 500 chars), no control characters.
- Display staff review feedback beside the corresponding uploaded document in the citizen case detail screen.
- This gives citizens an actionable reason when a document is rejected or needs correction; uploading a replacement remains the existing versioned server workflow.
- Added focused contract-test cases for retaining a review note and rejecting unsafe control characters. These tests are intentionally not executed during integration; comprehensive testing is deferred to the agreed final test pass.

## Files changed
- `android-app/src/lib/api/documents.ts`
- `android-app/src/lib/api/documentContract.mjs`
- `android-app/app/(tabs)/cases.tsx`
- `android-app/tests/document-contract.test.cjs`

## Verification
- Source edits and ZIP structure only. TypeScript, Android build, database, API integration, and tests are not run in this stage.
