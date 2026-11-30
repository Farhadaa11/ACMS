-- ACMS Stage 30-32 — قیدهای Workflow/Assignment/SLA (PostgreSQL فقط). افزایشی و تکرارپذیر؛ هیچ داده‌ای حذف نمی‌شود.
-- پیش‌نیاز: جدول‌ها با Prisma migration/baseline ساخته شده باشند. اجرا فقط روی Staging:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f prisma/postgres-constraints/004_workflow_assignment_sla.sql
-- وضعیت: NOT VERIFIED — روی PostgreSQL واقعی اجرا نشده است.
BEGIN;

-- فقط یک تخصیص فعال برای هر پرونده (جلوی تخصیص هم‌زمان ناسازگار)
CREATE UNIQUE INDEX IF NOT EXISTS "RequestAssignment_one_active_per_request"
  ON "RequestAssignment" ("requestId") WHERE "active" = true;
-- فقط یک Workflow فعال برای هر پرونده
CREATE UNIQUE INDEX IF NOT EXISTS "WorkflowInstance_one_active_per_request"
  ON "WorkflowInstance" ("requestId") WHERE "status" = 'ACTIVE';

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='WorkflowVersion_status_chk') THEN
    ALTER TABLE "WorkflowVersion" ADD CONSTRAINT "WorkflowVersion_status_chk" CHECK ("status" IN ('DRAFT','PUBLISHED','RETIRED')) NOT VALID; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='WorkflowInstance_status_chk') THEN
    ALTER TABLE "WorkflowInstance" ADD CONSTRAINT "WorkflowInstance_status_chk" CHECK ("status" IN ('ACTIVE','COMPLETED','REJECTED','CANCELLED')) NOT VALID; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='WorkflowAction_action_chk') THEN
    ALTER TABLE "WorkflowAction" ADD CONSTRAINT "WorkflowAction_action_chk" CHECK ("action" IN ('APPROVE','REJECT','RETURN')) NOT VALID; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='WorkflowAction_reason_chk') THEN
    ALTER TABLE "WorkflowAction" ADD CONSTRAINT "WorkflowAction_reason_chk" CHECK ("action"='APPROVE' OR length(btrim(coalesce("reason",''))) >= 5) NOT VALID; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='WorkflowStep_sla_chk') THEN
    ALTER TABLE "WorkflowStep" ADD CONSTRAINT "WorkflowStep_sla_chk" CHECK ("slaHours" IS NULL OR "slaHours" > 0) NOT VALID; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='RequestAssignment_mode_chk') THEN
    ALTER TABLE "RequestAssignment" ADD CONSTRAINT "RequestAssignment_mode_chk" CHECK ("mode" IN ('AUTO','MANUAL')) NOT VALID; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='SlaExtension_forward_chk') THEN
    ALTER TABLE "SlaExtension" ADD CONSTRAINT "SlaExtension_forward_chk" CHECK ("newDueAt" > "previousDueAt" AND length(btrim("reason")) >= 5) NOT VALID; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='SlaEvent_type_chk') THEN
    ALTER TABLE "SlaEvent" ADD CONSTRAINT "SlaEvent_type_chk" CHECK ("type" IN ('WARNED','BREACHED','EXTENDED','MET')) NOT VALID; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='User_maxActiveCases_chk') THEN
    ALTER TABLE "User" ADD CONSTRAINT "User_maxActiveCases_chk" CHECK ("maxActiveCases" BETWEEN 1 AND 500) NOT VALID; END IF;
  -- کلیدهای خارجی به جدول‌های موجود (بدون Cascade: تاریخچه نباید با حذف پرونده/کاربر پاک شود)
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='WorkflowInstance_requestId_fkey') THEN
    ALTER TABLE "WorkflowInstance" ADD CONSTRAINT "WorkflowInstance_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "ConsularRequest"("id") ON DELETE RESTRICT NOT VALID; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='WorkflowAction_actorId_fkey') THEN
    ALTER TABLE "WorkflowAction" ADD CONSTRAINT "WorkflowAction_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT NOT VALID; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='RequestAssignment_assigneeId_fkey') THEN
    ALTER TABLE "RequestAssignment" ADD CONSTRAINT "RequestAssignment_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "User"("id") ON DELETE RESTRICT NOT VALID; END IF;
END $$;

-- نسخهٔ منتشرشده تغییرناپذیر است: گام‌های نسخهٔ غیرپیش‌نویس قابل درج/ویرایش/حذف نیستند
CREATE OR REPLACE FUNCTION acms_wf_step_immutable() RETURNS trigger AS $$
DECLARE v text; vid text;
BEGIN
  vid := COALESCE(NEW."versionId", OLD."versionId");
  SELECT "status" INTO v FROM "WorkflowVersion" WHERE "id" = vid;
  IF v IS DISTINCT FROM 'DRAFT' THEN RAISE EXCEPTION 'WORKFLOW_VERSION_IMMUTABLE: نسخهٔ منتشرشده قابل ویرایش نیست'; END IF;
  RETURN COALESCE(NEW, OLD);
END $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS acms_wf_step_immutable_trg ON "WorkflowStep";
CREATE TRIGGER acms_wf_step_immutable_trg BEFORE INSERT OR UPDATE OR DELETE ON "WorkflowStep"
  FOR EACH ROW EXECUTE FUNCTION acms_wf_step_immutable();

-- اعتبارسنجی قیدهای NOT VALID روی دادهٔ موجود (در صورت وجود ردیف ناسازگار، با پیام روشن متوقف می‌شود):
-- ALTER TABLE ... VALIDATE CONSTRAINT ... را پس از بررسی دستی اجرا کنید.
COMMIT;
