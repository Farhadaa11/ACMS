# ACMS PostgreSQL Local Baseline Plan

## Current architecture
Prisma schema datasource provider is sqlite (prisma/schema.prisma). Migrations are incomplete incremental changes. No baseline migration creates core tables (User, ConsularRequest, Service).

## Migration inventory
6 migrations:
- 20261128123000_passport_family_members (PassportFamilyMemberApplication)
- 20261130100000_mobile_auth (MobileDevice, MobileSession, MobileMfaChallenge)
- 20261130123000_user_email_otp (ALTER User)
- 20261201090000_user_phone_verified_at (ALTER User)
- 20261202100000_request_idempotency (ALTER ConsularRequest)
- 20261202130000_request_verification (VerificationSession, FaceCheck, VoiceCheck)

## Missing tables
User, ConsularRequest, Service, and all core models are never created by migrations.

## Root cause P3005/P3006
P3006: migration references User/ConsularRequest which don't exist yet. P3005: empty DB with baseline migration? Actually P3005 occurred because Prisma saw the DB as non-empty or migration history mismatch.

## Recommended baseline
Create a development-only baseline migration that creates all tables from prisma/schema.prisma, then mark existing incremental migrations as applied (or remove them from local history). Preserve production migration history separately.

## PostgreSQL local setup
PostgreSQL not detected; Docker not detected. Need to install PostgreSQL locally or use a container. No installation performed.

## Backup/rollback
Backup via pg_dump; restore via psql; rollback by restoring backup.

## Verification
Run prisma migrate status, prisma validate, app startup with local DB.

## Risks
- SQLite/PostgreSQL provider mismatch; schema may use SQLite-specific types.
- No local PostgreSQL installed.
- Large schema; baseline migration must be complete.

Plan complete. Awaiting approval.
