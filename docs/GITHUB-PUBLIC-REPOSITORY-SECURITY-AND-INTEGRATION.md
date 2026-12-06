# ACMS — GitHub Public Repository Security and Integration

**Status:** READ-ONLY audit and plan. No git operations, visibility changes, commits or pushes.

---

## Remote audit (current tree)
- Visibility: PUBLIC.
- .gitignore excludes `.env`, `*.db`, `storage/`, `node_modules`, `.next`, vendor, tsbuildinfo. Does NOT exclude keystores (gap).
- No obvious secret files in current tree listing (.env not present).
- Remote history not fully audited (clone prohibited); cannot confirm past secret exposure without clone.

## Owner approval required to change visibility
GitHub: Settings → General → Danger Zone → Change visibility → Private. Consequences: public access removed; collaborators need invites; Pages/Actions may be affected.

## Safe clone-and-integrate workflow (plan only)
1. Owner confirms repo private.
2. Clone remote into separate temp dir (read-only backup).
3. Copy reviewed local source into clone, respecting .gitignore.
4. Resolve conflicts.
5. Stage and review; commit only after owner approval.
6. Push (no force).

## Rollback
- Keep local backup and remote untouched until push approved.

No changes made. Stop and wait for owner.
