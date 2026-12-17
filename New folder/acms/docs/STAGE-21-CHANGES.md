# ACMS Stage 21 — Operations, Health & Backup Verification

## Added
- `/api/health` operational health endpoint.
- Database connectivity check.
- Backup/document storage availability checks.
- `npm run backup:verify` encrypted-backup verification command.
- Production operations runbook.

## Safety
- Health response exposes no credentials or connection strings.
- Backup verification does not write to the database.
- Existing manual restore flow remains unchanged.


## Hardening follow-up applied

- Health checks now fail closed when required backup/document storage directories are missing, are not directories, or are not readable/writable. Empty storage directories are included in the release package.
- Backup encryption, verification and restore now accept only the dedicated `BACKUP_ENC_KEY`; the document key is never used as a fallback.
- Production environment validation requires a dedicated `BACKUP_ENC_KEY` of at least 16 characters and rejects reuse of `DOC_ENC_KEY`.
- Admin backup status reports an unconfigured key safely; backup creation returns a clear configuration error.
- Login UI no longer embeds/displays a fixed demo password.
- Readiness auth-marker scan recognizes `requirePerm`/`forbidden` authorization guards.

Runtime test status: not yet verified in this workspace because dependencies are not installed and no production PostgreSQL/secrets environment is configured. This change log is not evidence of a successful build, migration, or restore drill.
