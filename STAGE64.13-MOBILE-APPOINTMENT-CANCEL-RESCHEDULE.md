# ACMS Stage 64.13 — Mobile Appointment Cancel / Reschedule Integration

## Integrated changes
- Preserve the server appointment `id` in the Android appointment contract when present.
- Keep compatibility with older response payloads that omit `id`; those entries cannot be canceled/rescheduled from the app.
- Add authenticated client operations for cancellation and rescheduling using the existing shared API client.
- In the appointments screen, allow selecting an existing booking and a new available slot, then reschedule it.
- Expose cancellation from the citizen's appointment list.
- Server remains authoritative for ownership, time cutoff, slot capacity, holidays, duplicate bookings, and service compatibility.
- Add appointment-contract assertions for appointment ID preservation and malformed ID rejection.

## Validation
- No full test suite, TypeScript, Expo, Prisma, Android build, or live API test was run in this stage. Final testing is deferred as requested.
