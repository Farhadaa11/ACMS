# Stage 27 — Appointment response contracts

- Added `appointmentContract.mjs` with runtime validation and normalization for slot, recommendation, booking, and booking-list responses.
- API adapters now parse unknown server payloads before returning typed values to UI.
- Slot list validation rejects oversized lists, malformed date ranges, unsafe identifiers, duplicate IDs, and invalid capacity; fully booked slots are filtered and valid slots sorted.
- Booking list validation caps results and rejects duplicate references/invalid date ranges.
- Added 10 contract tests for valid and malformed appointment responses.
- Backend contract cross-check: appointment slots return `{id, startsAt, endsAt, serviceId, remaining}`; recommendation returns `{recommendations: [...]}`; booking POST returns `{reference, startsAt, endsAt}`. These shapes were checked against the supplied backend source tree.
