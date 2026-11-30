-- Stage 57: OCR comparison of bank name printed on receipt with applicant-submitted bank.
ALTER TABLE "Payment" ADD COLUMN IF NOT EXISTS "receiptBankMatch" BOOLEAN;
