# Mobile security boundary and current status
- Tokens belong in Expo SecureStore only; never log tokens or put them in URLs.
- Native login is deliberately fail-closed until backend refresh-token rotation/device-session endpoints exist.
- Local biometrics are an app-lock convenience only; not server authentication or liveness.
- Sensitive screens can opt into screenshot prevention; ensure unprotect runs on screen exit.
- API client rejects non-HTTPS origins except localhost in development and uses a timeout.
- Ownership, role, service workflow, payment, and file validation must be enforced server-side.
- Service and case adapters require response shapes aligned to real backend contracts before integration.
- Certificate pinning and App Attest / Play Integrity are not implemented; they require native setup and server verification.

## Stage 5 integration notes (verified against extracted ACMS backend source)
- Public service catalog is `GET /api/services`; citizen sessions are filtered by nationality on the server and fees may be enriched by the pricing layer. Mobile displays this live response and does not hardcode a service list.
- Request creation is `POST /api/requests`, but it requires citizen session cookies, identity/profile checks, document gate checks, and server-side routing. The current native app does not yet have a reviewed native token/session bridge; therefore mobile request submission remains disabled.
- Case progress is `GET /api/requests/progress?id=<requestId>` and is request-specific. The mobile screen accepts a request ID and calls this verified route; the server performs access/ownership checks. A citizen-owned request-list API was not found in the inspected backend routes, so no fake list is shown.
- The progress response exposes document PDF `href` values, but native secure download/auth handling is not yet implemented. Mobile displays labels only and does not open these links.

## Stage 7 form-preview safeguards
- Service form schema is untrusted server data and is parsed defensively.
- Maximum field and option counts are bounded; keys/labels are validated and trimmed.
- Preview input does not submit, persist, or upload user data.
- Required checks are UX hints only; server validation remains mandatory.
