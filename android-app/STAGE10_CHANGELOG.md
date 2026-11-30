# Stage 10 — Appointment and Payment API adapters

- Added typed appointment API adapter for slots, recommendations, listing bookings and booking.
- Added typed payment configuration, invoice lookup and payment initiation adapter.
- Payment initiation intentionally sends no amount; server remains authoritative for invoice amount and request ownership.
- Query values use URLSearchParams and tracking code validation.

## Important integration limitation
Current backend appointment/payment endpoints are cookie-session based (`getSession`) and do not accept the mobile bearer token. Adapters are not proof of mobile authentication compatibility. Calls will fail closed (typically 401) until the backend mobile token/session bridge is implemented and tested.
- No TypeScript, Expo, device, or API tests were run in this stage.
