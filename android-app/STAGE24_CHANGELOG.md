# Stage 24 — Document API reliability and request hardening

- Routed document listing and upload URLs through the shared API origin validator and API-path guard.
- Added a 15-second timeout to document-list requests and retained the 45-second upload timeout.
- Added token cleanup when document endpoints return HTTP 401.
- Kept upload metadata checks (5 MiB maximum and PDF/JPEG/PNG MIME allowlist) and local URI scheme checks.
- Ensured request IDs are validated before building the document-list query.

## Verification
- `node --test tests/*.test.cjs`: 22 tests passed, 0 failed.
- Expo/TypeScript compilation and runtime API integration remain unverified because dependencies/server are not installed or running in this workspace.
