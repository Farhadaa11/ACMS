# ACMS Stage 64.12 — Mobile Service Form Submission Integration

## Scope
- Added `createApplication` to `android-app/src/lib/api/applications.ts`.
- Validates service ID, form data object, field keys, text lengths, and number of fields on the client.
- Sends POST `/api/requests` through the authenticated mobile API client.
- Does not send applicant/user ownership fields; backend derives citizen identity and performs authoritative validation/routing.
- Validates the server response's tracking code and request ID.
- Connected the service detail form's review step to final submission.
- Added loading state and duplicate-submit guard.
- Displays tracking code, request ID, and fee (if returned) after success.
- Deletes the locally saved draft after successful submission.

## Security boundaries
Client validation is UX-only. Backend `/api/requests` remains authoritative for citizen session, nationality/service eligibility, identity documents, field schema, service-specific rules, routing, and creation transaction.

## Verification
The changed source was inspected after editing. Full typecheck, unit tests, API integration, Prisma and Android build are intentionally deferred to the final project-wide test pass per project workflow. This package does not claim those checks passed.
