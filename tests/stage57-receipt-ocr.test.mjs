import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('Stage 57: manual payment route compares four OCR receipt fields and stores Rial',()=>{
 const s=read('app/api/pay/manual/route.ts');
 assert.match(s,/compareReceiptOcr\(/);
 assert.match(s,/ocrAmountCurrency:receiptOcr\.data\.amountCurrency/);
 assert.match(s,/receiptBankMatch,receiptOcrData:JSON\.stringify\(receiptOcrAudit\)/);
 assert.match(s,/amount:amountRial[^\n]*currency:'IRR'/);
});
test('Stage 57: confirmed bank-name mismatch participates in finance override gate',()=>{
 const s=read('lib/finance-core.ts');
 assert.match(s,/receiptBankMatch\?:boolean\|null/);
 assert.match(s,/\['bank',f\.receiptBankMatch\]/);
 const ui=read('components/AdminModules.tsx');
 assert.match(ui,/p\.receiptBankMatch===false&&'نام بانک'/);
});
test('Stage 57: finance API allowlists OCR fields and does not return raw receiptOcrData',()=>{
 const s=read("app/api/admin/[res]/route.ts");
 assert.match(s,/payments\.map\(\(\{receiptOcrData,\.\.\.p\}\)/);
 assert.match(s,/\['paymentDate','amount','traceNumber','bankName','amountCurrency','extractedAmountRial','extractedDate','extractedTrace'\]/);
 assert.doesNotMatch(s,/return NextResponse\.json\(payments\)/);
});
test('Stage 57: both main Prisma schemas and additive PostgreSQL SQL include nullable bank match',()=>{
 for(const f of ['prisma/schema.prisma','prisma/schema.postgres.prisma'])assert.match(read(f),/receiptBankMatch Boolean\?/);
 assert.match(read('prisma/postgres-constraints/011_stage57_receipt_bank_match.sql'),/ADD COLUMN IF NOT EXISTS "receiptBankMatch" BOOLEAN/);
});

test('Stage 57 hardening: bank trace is stored canonical so @unique cannot be bypassed by formatting',()=>{
 const s=read('app/api/pay/manual/route.ts');
 assert.match(s,/normalizeReceiptTrace\(parsed\.data\.receiptRef\)/);
 assert.match(s,/bankTraceNumber:canonicalTrace/);
 assert.doesNotMatch(s,/bankTraceNumber:parsed\.data\.receiptRef/);
});
test('Stage 57 hardening: OCR client refuses redirects, plain HTTP in production and oversized responses',()=>{
 const s=read('lib/identity/ocr-client.ts');
 assert.match(s,/fetch\(url,\s*\{/);
 assert.match(s,/method:'POST',\s*redirect:'error'|method: 'POST',\s*redirect: 'error'/);
 assert.match(s,/NODE_ENV !== 'production'/);
 assert.match(s,/MAX_RESPONSE_CHARS/);
 assert.match(s,/cache: 'no-store'/);
});

test('Stage 57: route rejects receipts paid before the first invoice of the request',()=>{
 const s=read('app/api/pay/manual/route.ts');
 assert.match(s,/orderBy:\{issuedAt:'asc'\}/);
 assert.match(s,/isPaidBeforeInvoice\(submittedPaidAt,firstInvoice\.issuedAt\)/);
 assert.match(s,/RECEIPT_BEFORE_INVOICE/);
});
