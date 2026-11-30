# Stage 64 Consular Workflow Audit — Preliminary
Status: IN PROGRESS.


## Verified test slices
- Service document catalog tests.
- Document review/gate behavior for required documents, latest versions, rejected/needs-correction states, and finance-owned receipt.
- Generic online form signature/generation gate and mapped official-form gate tests.
- Passport paths, special identity, family/passport logic, appointment calendar, witness rules, and Stage 58 access tests.
- Generic-form gate remains enabled: an unmapped service uses the ACMS generic form and must meet signature/form-generation requirements; no bypass was added.

## Remaining
- Review each service catalog entry against approved official requirements.
- Verify request state transitions and branch routing with API/database integration tests.
- Verify appointment concurrency and document review race conditions against live disposable DB engines.
- Validate real OCR/face/liveness asset and device behavior.
- Confirm issuance/archive handoff and audit behavior.
