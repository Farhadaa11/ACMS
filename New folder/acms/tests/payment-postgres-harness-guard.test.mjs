import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const integration = await readFile(new URL('./payment-postgres.integration.test.ts', import.meta.url), 'utf8');
const compose = await readFile(new URL('../compose.stage34-payment-test.yaml', import.meta.url), 'utf8');
const docs = await readFile(new URL('../docs/STAGE-34-POSTGRES-PAYMENT-INTEGRATION-FA.md', import.meta.url), 'utf8');

test('PostgreSQL payment integration harness is opt-in and restricted to local dedicated database', () => {
  assert.match(integration, /ACMS_RUN_PG_PAYMENT_INTEGRATION === '1'/);
  assert.match(integration, /\['localhost', '127\.0\.0\.1', '::1'\]/);
  assert.match(integration, /acms_payment_test/);
  assert.match(integration, /releaseFailed\(loser\.payment\.id/);
});

test('disposable PostgreSQL compose service is loopback-only and has no persistent volume', () => {
  assert.match(compose, /127\.0\.0\.1:55432:5432/);
  assert.match(compose, /tmpfs:/);
  assert.doesNotMatch(compose, /volumes:\s*\n\s+[\w-]+:/);
  assert.match(docs, /آدرس دیتابیس تولیدی پذیرفته نمی‌شود/);
});
