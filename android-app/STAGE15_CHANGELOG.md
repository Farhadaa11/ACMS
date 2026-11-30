# Stage 15 — Service form validation

- Added shared client-side validation for dynamic service form fields.
- Validates required fields, required checkboxes, select-option membership, number/date/text constraints.
- Added safe request-draft builder matching the existing `/api/requests` POST payload shape.
- Services screen now shows per-field validation messages and a local validation status.
- Submission remains disabled because the backend currently authenticates `/api/requests` through web session cookies; mobile bearer-token support has not been implemented or verified.
- Added Node test suite (`npm run test:validation`) for the pure validation helper.


## Validation run in this environment

- `node --test tests/service-form-validation.test.cjs`: PASS (6/6).
- `tsc --noEmit`: NOT RUN successfully; dependencies and Expo base config are absent (`expo/tsconfig.base`, React/Expo types). This is an environment/setup limitation, not a successful project typecheck.
- Expo app build and device test: deferred to the planned full test pass.
