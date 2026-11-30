# Stage 25 — API Error Handling

- Added shared API failure classification for timeout, network, auth, forbidden, rate-limit, server, HTTP and unknown failures.
- Added safe Dari/Persian user-facing messages; technical fetch details are not exposed.
- `apiRequest` now converts AbortError/network TypeError to `ACMSApiError` status 0 with stable codes (`TIMEOUT`, `NETWORK`), while preserving existing HTTP errors.
- Added focused Node tests and package script `test:api-errors`.

## Validation
- Node tests: 30/30 passing (8 error handling, 9 API path guard, 13 service-form validation).
- No Expo/Android build or backend runtime integration performed in this stage.
