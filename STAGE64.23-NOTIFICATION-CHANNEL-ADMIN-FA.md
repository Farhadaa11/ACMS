# Stage 64.23 — Admin notification channel routing settings

Implemented:
- Added protected admin API `/api/admin/notification-routing` (GET/PATCH), permission `messenger.manage`.
- Stores channel-routing configuration in existing `BotSetting` record `NOTIFICATION_ROUTING`; no new schema migration.
- Per-event configuration for News, Ready, Result, Status, Incomplete documents, and Document shipping.
- Admin can enable/disable each event and choose SMS, email, or both.
- Document-shipping SMS has non-overridable required fields `address` and `postalCode` in saved configuration.
- Added Notification Routing panel to Super Admin dashboard.
- Audit log records channel configuration changes.

Limitations (not yet implemented in this stage):
- Actual SMS/email provider delivery for these event categories is not wired to dispatch queue; this stage is channel preference administration/config storage.
- Recipient profile address/postal validation at send-time is pending integration into document-shipping dispatch.
- No build or test suite run because node_modules is unavailable in this workspace.
