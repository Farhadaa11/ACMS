# Stage 43 — Payment Gateway Redirect Guard

- Tightened payment redirect validation: HTTPS only, no credentials, no nonstandard port, no local/internal hostnames, and no IP-literal destinations.
- Added regression tests for localhost, `.local`, `.internal`, IPv4/IPv6 literals, nonstandard ports, and a normal public HTTPS gateway URL.
- This is a client-side safety guard; production must still enforce a configured gateway allowlist on the backend.
