# Stage 64.20 — Finance rejection citizen notification

## Implemented
- On finance rejection, the payment reservation is released (request returns to UNPAID; invoice returns to ISSUED) as before.
- Added a request timeline event for the rejection with actor FINANCE.
- Added a citizen Message linked to the request in the same database transaction.
- The message includes the tracking code, bounded rejection reason, and next-step guidance to correct and resubmit.
- Notification creation is transactional with the finance decision; it does not create a success/payment claim.

## Scope
Modified `app/api/admin/[res]/route.ts` only. Existing approval notification flow is preserved.

## Validation
Source branch replacement was checked for the exact target. Full tests/build were not run (final testing is deferred by request).
