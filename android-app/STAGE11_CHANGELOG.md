# Stage 11 — Account and citizen messages adapter

- Added typed adapter for the inspected `GET /api/account` citizen route.
- Added `PATCH /api/account` profile adapter; server-side validation remains authoritative.
- Added read-only account messages retrieval from the same account response. No separate notifications endpoint was found during source inspection.
- This adapter is not yet operational with mobile bearer tokens: the backend route currently uses web session cookies and mobile token auth is not implemented.
- No build, typecheck, or runtime tests were run in this stage; testing is intentionally deferred per user instruction.
