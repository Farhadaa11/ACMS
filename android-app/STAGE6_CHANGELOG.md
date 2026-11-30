# ACMS Mobile Stage 6 — API adapter hardening

This stage builds on Stage 5 source and improves client-side validation and API response handling.

## Changes
- API origin rejects credentials, query strings, and fragments; HTTPS required outside local development.
- API path validator rejects decoded dot-segments and encoded traversal attempts.
- JSON response parsing now checks content type and clears stored tokens on 401.
- Service catalog rows are validated for required fields and numeric fee/day values.
- Case progress response is validated before use; request ID is constrained.
- Added a safe relative-path validator for server-returned document links.
- Case screen localizes common workflow status values and identifies document links without opening them.

## Not implemented / not verified
- Native bearer-token authentication: backend still has no confirmed mobile-token route. The mobile login remains intentionally fail-closed.
- PDF/document downloading and viewing are not yet wired into UI.
- Comprehensive build/runtime/device tests are deferred as requested.
- No dependency install, TypeScript typecheck, Expo bundling, or emulator/device test was run in this stage.
