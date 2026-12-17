-- Stage 38: OCR validation metadata for uploaded bank receipts.
ALTER TABLE "Payment" ADD COLUMN IF NOT EXISTS "receiptOcrStatus" TEXT;
ALTER TABLE "Payment" ADD COLUMN IF NOT EXISTS "receiptDateMatch" BOOLEAN;
ALTER TABLE "Payment" ADD COLUMN IF NOT EXISTS "receiptAmountMatch" BOOLEAN;
ALTER TABLE "Payment" ADD COLUMN IF NOT EXISTS "receiptTraceMatch" BOOLEAN;
ALTER TABLE "Payment" ADD COLUMN IF NOT EXISTS "receiptOcrData" TEXT;
