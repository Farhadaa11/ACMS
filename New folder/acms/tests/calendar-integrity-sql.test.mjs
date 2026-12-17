import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// آزمون ایستا: فقط ساختار فایل SQL را می‌سنجد. اجرای واقعی روی PostgreSQL جداگانه (staging) انجام می‌شود.
const dir = 'prisma/postgres-constraints/';
const sql = readFileSync(dir + '002_calendar_integrity.sql', 'utf8');
const strip = (s) => s.replace(/--.*$/gm, '');

test('002 runs inside a single transaction and is re-runnable', () => {
  const body = strip(sql);
  assert.equal((body.match(/^BEGIN;/gm) || []).length, 1);
  assert.equal((body.match(/^COMMIT;/gm) || []).length, 1);
  assert.match(body, /CREATE UNIQUE INDEX IF NOT EXISTS "Appointment_booked_slot_user_key"/);
  assert.equal((body.match(/CREATE OR REPLACE FUNCTION/g) || []).length, 2);
  assert.equal((body.match(/DROP TRIGGER IF EXISTS/g) || []).length, 2);
});

test('002 never deletes or rewrites existing data', () => {
  const body = strip(sql);
  assert.doesNotMatch(body, /\b(DELETE\s+FROM|TRUNCATE|DROP\s+TABLE|DROP\s+COLUMN|UPDATE\s+"?\w+"?\s+SET)\b/i);
});

test('002 capacity guard locks the slot row and only counts BOOKED rows', () => {
  const body = strip(sql);
  assert.match(body, /FROM "AppointmentSlot" WHERE id = NEW\."slotId" FOR UPDATE/);
  assert.match(body, /status = 'BOOKED' AND id <> NEW\.id/);
  assert.match(body, /BEFORE INSERT OR UPDATE OF status, "slotId" ON "Appointment"/);
});

test('002 holiday guard matches the global (NULL) and branch cases and is insert-only', () => {
  const body = strip(sql);
  assert.match(body, /h\."consulateId" IS NULL OR h\."consulateId" = NEW\."consulateId"/);
  assert.match(body, /BEFORE INSERT ON "AppointmentSlot"/);
  assert.doesNotMatch(body, /ON "ConsulateHoliday"\s+FOR EACH ROW/); // holiday creation must not block on existing slots
});

test('001 keeps a partial unique index for global holidays (consulateId IS NULL)', () => {
  const s = strip(readFileSync(dir + '001_calendar_uniqueness.sql', 'utf8'));
  assert.match(s, /ON "ConsulateHoliday" \("startsAt"\) WHERE "consulateId" IS NULL/);
});
