# Stage 9 — Document API adapter

- Added a typed mobile document checklist/list adapter for the ACMS `GET /api/documents?requestId=...` contract.
- Added multipart upload adapter for `POST /api/documents` using the server's observed fields: `requestId`, `category`, and `file`.
- Client-side metadata checks mirror the backend's 5 MB ceiling and MIME allowlist (PDF/JPEG/PNG) as a convenience only. Server validation, image sanitization, antivirus, ownership checks, and authorization remain authoritative.
- Upload uses a local URI descriptor and multipart form; it does not read the file into JavaScript memory.
- No UI upload picker is wired in this stage. Mobile bearer-token authorization is not yet supported by the existing web-session document endpoint; this adapter requires the future backend mobile-auth bridge and will currently be rejected unless that bridge is implemented.
- No build/typecheck/runtime test was performed in this stage.
