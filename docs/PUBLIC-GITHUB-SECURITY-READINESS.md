# ACMS — Public GitHub Security Readiness

**Status:** READ-ONLY. Repository must remain PUBLIC. No git operations, source changes, secret rotation, or deployment performed.

---

## Remote audit (current tree)
- Visibility: PUBLIC (owner decision).
- Current tree: substantial project files; no `.env` visible. `.gitignore` excludes `.env`, `*.db`, `storage/`, etc., but does NOT exclude `*.keystore`, `*.jks`, private keys/certs. A `debug.keystore` may be present in remote history? Not verified (no clone).
- Remote history not fully audited for secrets due to no-clone constraint.

## .gitignore gaps
- Remote `.gitignore` lacks signing-key/certificate exclusions (local updated).
- Local `.gitignore` now excludes keystores/certs/keys; remote must be updated before push.

## Public release checklist
- [ ] Add keystore/cert exclusions to remote `.gitignore`.
- [ ] Verify no secrets in current tree/history (requires clone/audit).
- [ ] Provide sanitized `.env.example` only.
- [ ] Add SECURITY.md and responsible disclosure policy.
- [ ] Decide license (owner approval required).
- [ ] Sanitize GitHub Actions (no secrets).
- [ ] Ensure no citizen data/DB/uploads in repo.

## Safe clone-and-integrate plan
1. Owner approves clone to temp dir.
2. Audit history for secrets.
3. If secrets found: stop, rotate, remediate (owner approval).
4. Otherwise integrate local changes, update .gitignore, commit, push (no force).

## Blockers
- Remote history secret audit not performed (no clone).
- License undecided.
- SECURITY.md missing.

No changes made. Stop and wait for owner.
