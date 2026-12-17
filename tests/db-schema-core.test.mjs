import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseModels, expectedForeignKeys, expectedIndexes, expectedTables, compareStructure, parseIndexDef, parseForeignKeyDef, softReferences, orphanCountSql, assertIdent, assertNonProductionTarget } from '../scripts/db-schema-core.mjs';

const models = parseModels(readFileSync(new URL('../prisma/schema.postgres.prisma', import.meta.url), 'utf8'));
const asActual = () => ({
  tables: [...expectedTables(models), '_prisma_migrations'],
  foreignKeys: expectedForeignKeys(models).map((x) => ({ ...x })),
  indexes: expectedIndexes(models).map((x) => ({ ...x })),
});

test('schema parse: 75 models (incl. PassportFamilyMemberApplication, WebAuthnCredential, WebAuthnChallenge), every model has an id column', () => {
  assert.equal(models.size, 75);
  assert.ok(models.has('PassportFamilyMemberApplication'), 'PostgreSQL schema must include the passport family member table');
  for (const m of models.values()) assert.ok(m.idColumns?.length, m.name);
});

test('expected foreign keys use Prisma defaults for onDelete', () => {
  const fks = expectedForeignKeys(models);
  assert.ok(fks.length >= 25);
  assert.ok(fks.every((x) => ['CASCADE', 'RESTRICT', 'SET NULL'].includes(x.onDelete)));
  const doc = fks.find((x) => x.table === 'Document' && x.refTable === 'ConsularRequest');
  assert.equal(doc.onDelete, 'CASCADE');
  const audit = fks.find((x) => x.table === 'AuditLog');
  assert.equal(audit.onDelete, 'SET NULL'); // optional relation, no explicit onDelete
});

test('indexes added in Stage 23.22 are part of the expectation', () => {
  const idx = expectedIndexes(models);
  assert.ok(idx.some((x) => x.table === 'Document' && x.columns.join() === 'requestId' && !x.unique));
  assert.ok(idx.some((x) => x.table === 'Appointment' && x.columns.join() === 'slotId,status'));
  assert.ok(idx.some((x) => x.table === 'User' && x.columns.join() === 'username' && x.unique));
});

test('compareStructure passes on a catalog that matches the schema', () => {
  const r = compareStructure(models, asActual());
  assert.deepEqual(r.problems, []);
  assert.equal(r.ok, true);
});

test('compareStructure detects missing/unexpected tables, FKs, indexes and onDelete drift', () => {
  const a = asActual();
  a.tables = a.tables.filter((t) => t !== 'Payment'); a.tables.push('Rogue');
  a.foreignKeys = a.foreignKeys.filter((x) => !(x.table === 'Document'));
  a.foreignKeys.find((x) => x.table === 'AuditLog').onDelete = 'CASCADE';
  a.foreignKeys.push({ table: 'Rogue', columns: ['x'], refTable: 'User', refColumns: ['id'], onDelete: 'CASCADE' });
  a.indexes = a.indexes.filter((x) => !(x.table === 'Document' && x.columns.join() === 'requestId'));
  const text = compareStructure(models, a).problems.join('\n');
  for (const needle of ['MISSING_TABLE Payment', 'UNEXPECTED_TABLE Rogue', 'MISSING_FK Document', 'FK_ON_DELETE_MISMATCH AuditLog', 'UNEXPECTED_FK Rogue', 'MISSING_INDEX Document(requestId)']) assert.match(text, new RegExp(needle.replace(/[()]/g, '\\$&')));
});

test('parsers read PostgreSQL definition text as emitted by pg_indexes / pg_get_constraintdef', () => {
  assert.deepEqual(parseIndexDef('CREATE INDEX "Document_requestId_idx" ON public."Document" USING btree ("requestId")'), { table: 'Document', columns: ['requestId'], unique: false });
  assert.deepEqual(parseIndexDef('CREATE UNIQUE INDEX "Tariff_a_b_key" ON public."Tariff" USING btree ("consulateId", "serviceId")'), { table: 'Tariff', columns: ['consulateId', 'serviceId'], unique: true });
  assert.deepEqual(parseForeignKeyDef('Document', 'FOREIGN KEY ("requestId") REFERENCES "ConsularRequest"(id) ON UPDATE CASCADE ON DELETE CASCADE'), { table: 'Document', columns: ['requestId'], refTable: 'ConsularRequest', refColumns: ['id'], onDelete: 'CASCADE' });
  assert.equal(parseForeignKeyDef('AuditLog', 'FOREIGN KEY ("userId") REFERENCES "User"(id) ON UPDATE CASCADE ON DELETE SET NULL').onDelete, 'SET NULL');
  assert.equal(parseForeignKeyDef('X', 'FOREIGN KEY ("a") REFERENCES "Y"(id) ON UPDATE CASCADE').onDelete, 'NO ACTION');
});

test('soft references: mapped targets exist; ambiguous ones are reported, never guessed', () => {
  const { mapped, unmapped } = softReferences(models);
  assert.ok(mapped.length > 30);
  assert.ok(mapped.every((x) => models.has(x.refTable)));
  const names = unmapped.map((x) => `${x.table}.${x.column}`);
  for (const n of ['HistoryItem.providerId', 'MessengerLink.chatId', 'ApplicantProfile.photoDocumentId']) assert.ok(names.includes(n), n);
  assert.ok(mapped.some((x) => x.table === 'Notification' && x.column === 'userId' && x.refTable === 'User'));
});

test('orphan SQL is a single read-only SELECT with quoted validated identifiers', () => {
  const sql = orphanCountSql({ table: 'Notification', column: 'userId', refTable: 'User', refColumn: 'id' });
  assert.match(sql, /^SELECT count\(\*\)::int AS n FROM "Notification" c WHERE c\."userId" IS NOT NULL AND NOT EXISTS/);
  assert.doesNotMatch(sql, /;|INSERT|UPDATE|DELETE|DROP/i);
  assert.throws(() => assertIdent('User"; DROP TABLE "User'), /Unsafe SQL identifier/);
  for (const s of softReferences(models).mapped) assert.doesNotThrow(() => orphanCountSql(s));
});

test('production-looking environments are refused', () => {
  const url = 'postgresql://u:p@localhost:5432/acms_staging_test';
  assert.deepEqual(assertNonProductionTarget({ env: {}, url }), { host: 'localhost', port: '5432', database: 'acms_staging_test' });
  assert.throws(() => assertNonProductionTarget({ env: { NODE_ENV: 'production' }, url }), /production/);
  assert.throws(() => assertNonProductionTarget({ env: { ACMS_ENVIRONMENT: 'Production' }, url }), /production/);
  assert.throws(() => assertNonProductionTarget({ env: {}, url: 'file:./dev.db' }), /PostgreSQL/);
});

test('Payment.invoiceId has a RESTRICT foreign key to Invoice (financial records must not lose their invoice)', () => {
  const fk = expectedForeignKeys(models).find((x) => x.table === 'Payment' && x.columns.join() === 'invoiceId');
  assert.ok(fk, 'FK Payment.invoiceId missing');
  assert.equal(fk.refTable, 'Invoice');
  assert.equal(fk.onDelete, 'RESTRICT');
});

test('constraint SQL 005 adds the same FK name idempotently and NOT VALID', async () => {
  const { readFileSync } = await import('node:fs');
  const sql = readFileSync(new URL('../prisma/postgres-constraints/005_payment_invoice_fk.sql', import.meta.url), 'utf8');
  assert.match(sql, /Payment_invoiceId_fkey/);
  assert.match(sql, /IF NOT EXISTS \(SELECT 1 FROM pg_constraint/);
  const code = sql.replace(/--[^\n]*/g, '');
  assert.match(code, /REFERENCES "Invoice"\("id"\) ON DELETE RESTRICT[^;]*NOT VALID;/);
  assert.ok(!/\bDROP\s|\bDELETE\s+FROM\b|\bTRUNCATE\b|\bUPDATE\s+"/i.test(sql.replace(/--[^\n]*/g, '')), 'no destructive statements');
});
