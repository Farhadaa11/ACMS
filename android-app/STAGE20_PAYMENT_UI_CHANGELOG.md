# Stage 20 — Payment & Invoice UI

- Added payment/invoice screen using existing payment API adapter.
- Loads public payment configuration and bank details when available.
- Validates tracking-code format locally before invoice lookup.
- Displays returned invoices and server-provided amounts/status.
- Payment initiation sends tracking code only; never sends a client amount.
- Opens only HTTPS gateway URLs; does not claim payment success without server confirmation.
- Added Payment tab.
- Added appointment consulate ID to `.env.example`.

Limitations: backend mobile token authentication/session compatibility has not been implemented; real API calls may fail until backend auth is integrated. No build/typecheck/runtime tests were performed in this stage.

## Stage 21 — Invoice rendering and payment eligibility hardening
- Show invoice line items (title/code, quantity, amount) from server response.
- Only show online-payment action when mode is GATEWAY/BOTH, gateway is configured, and invoice is ISSUED and not expired.
- Show an explicit non-payable message for expired/non-issued invoices.
- Backend contract was inspected locally: `/api/pay` GET returns `mode`, `bank`, `gatewayAvailable`; POST requires trackingCode and paymentMethod and checks owner, unpaid state, issued/valid invoice. `/api/invoices` GET returns `invoices` with `convertedRial`, status, validUntil and lineItems.
- Validation: service-form validation suite passes (13/13). Full TypeScript typecheck is blocked because dependencies are not installed (`expo/tsconfig.base`, React and Expo type packages unavailable); no Expo runtime/build claimed.
