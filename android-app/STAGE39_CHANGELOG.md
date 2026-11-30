# Stage 39 — Document checklist submission policy


- Added a pure checklist evaluator for service document requirements.
- Submission readiness requires at least one required document and every required item to be approved.
- Missing/rejected required items are surfaced separately from uploaded/under-review items.
- Optional rejected items are reported but do not block readiness.
- Invalid/duplicate checklist entries fail closed.
- Client policy is advisory; backend must independently enforce required documents.
- Added six focused tests.
