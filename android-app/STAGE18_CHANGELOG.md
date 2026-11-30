# Stage 18 — Appointment screen

- Added appointments tab and home quick action.
- Loads available appointment slots and current citizen bookings through the Stage 10 API adapters.
- Allows server recommendations and selection/booking of a slot; the client does not send fee/payment values.
- Requires `EXPO_PUBLIC_ACMS_CONSULATE_ID`; no consulate identifier is guessed.
- Guards and filters malformed slot/booking responses before rendering.
- API routes still require the backend's authenticated citizen session; this UI does not imply mobile bearer authentication is complete.
- Full app typecheck/build/runtime validation is deferred to the agreed final test phase.
