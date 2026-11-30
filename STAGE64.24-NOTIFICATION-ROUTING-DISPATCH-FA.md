# Stage 64.24 — Notification routing dispatch integration

Implemented on the cumulative workspace:
- Event notifications now read admin routing configuration and queue selected EMAIL/SMS channel rows.
- Event mapping: correction/document rejection -> INCOMPLETE; review completed -> RESULT; passport-ready events -> READY; remaining request/document/status events -> STATUS.
- EMAIL queue processing sends via Resend using verified user email only; no verified address fails closed.
- Email worker is included in the shared notification tick. Scheduler no longer requires a Rubika token to start, so email-only deployments can process email queue.
- Admin Rubika notification endpoint supports flush-email and retry-email actions and audits these actions.
- Rubika-linked delivery remains independent of admin EMAIL/SMS routing.

Limitations:
- SMS rows are queued according to routing but provider dispatch is not implemented because no SMS provider contract/configuration is present in the project.
- Email requires RESEND_API_KEY and OTP_EMAIL_FROM; verified user email.
- SMS document-shipping send-time address/postal validation is not yet wired to a shipping dispatcher.
- Build/runtime/full tests were not run.
