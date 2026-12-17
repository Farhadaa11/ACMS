import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { comparePrismaSchemas } from '../scripts/prisma-schema-parity.mjs';
import { buildSqliteSourceSchema } from '../scripts/sync-sqlite-source.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const main = read('prisma/schema.prisma');
const pg = read('prisma/schema.postgres.prisma');
const src = read('prisma/schema.sqlite-source.prisma');

const modelBlocks = (s) => new Map([...s.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)].map((m) => [m[1], m[2]]));
const norm = (b) => b.replace(/\/\/[^\n]*/g, '').replace(/\s+/g, ' ').trim();
const MISSING_14 = ['PassportFamilyMemberApplication','SupportTicket','DocumentAccessGrant','ConsulateHoliday','WorkflowDefinition','WorkflowVersion','WorkflowStep','WorkflowInstance','WorkflowAction','RequestAssignment','SlaEvent','SlaExtension','ArchiveRecord','IssuanceRecord'];

test('PostgreSQL schema has exactly the same models as the main schema, with identical definitions', () => {
  const a = modelBlocks(main), b = modelBlocks(pg);
  assert.deepEqual([...b.keys()].sort(), [...a.keys()].sort());
  for (const [name, body] of a) assert.equal(norm(b.get(name)), norm(body), `model ${name} differs`);
  assert.equal(comparePrismaSchemas(main, pg).equal, true);
});

test('SQLite source schema has every model/field/index of the main schema (no silent omission)', () => {
  const a = modelBlocks(main), b = modelBlocks(src);
  assert.deepEqual([...b.keys()].sort(), [...a.keys()].sort());
  for (const [name, body] of a) assert.equal(norm(b.get(name)), norm(body), `source model ${name} drifted`);
  assert.equal(src.replace(/\r\n/g, '\n'), buildSqliteSourceSchema(main), 'run: npm run db:sync:sqlite-source');
});

test('regression: the 14 models once missing from the source schema exist in all three schemas', () => {
  for (const [label, s] of [['main', main], ['postgres', pg], ['sqlite-source', src]]) {
    const names = modelBlocks(s);
    for (const m of MISSING_14) assert.ok(names.has(m), `${label} is missing model ${m}`);
  }
});

test('regression: PassportFamilyMemberApplication is linked to ConsularRequest in every schema', () => {
  for (const [label, s] of [['main', main], ['postgres', pg], ['sqlite-source', src]]) {
    const m = modelBlocks(s);
    assert.match(m.get('ConsularRequest'), /passportMembers\s+PassportFamilyMemberApplication\[\]/, `${label}: back-relation`);
    assert.match(m.get('PassportFamilyMemberApplication'), /request\s+ConsularRequest\s+@relation\(fields:\[requestId\], references:\[id\], onDelete:Cascade\)/, `${label}: FK cascade`);
    assert.match(m.get('PassportFamilyMemberApplication'), /@@index\(\[requestId, status\]\)/, `${label}: index`);
  }
});

test('regression: scalar columns previously dropped by the stale source client are present', () => {
  const cols = { User: ['mfaSecret','mfaEnabledAt','mfaLastStep','mfaRecovery','maxActiveCases','skills'], Consulate: ['timeZone'], Appointment: ['outcomeById','outcomeAt','outcomeNote'], Payment: ['receiptBankMatch'] };
  const m = modelBlocks(src);
  for (const [model, fields] of Object.entries(cols)) for (const f of fields) assert.match(m.get(model), new RegExp(`^\\s*${f}\\s`, 'm'), `${model}.${f} missing from source schema`);
});

// ---- detector sensitivity: these prove the checks fail on REAL differences, not just pass on today's files ----
test('detector: removing a model from the PostgreSQL schema is reported as a difference', () => {
  const broken = pg.replace(/^model PassportFamilyMemberApplication \{[\s\S]*?^\}\r?\n/m, '').replace(/^\s*passportMembers .*\r?\n/m, '');
  assert.equal(comparePrismaSchemas(main, broken).equal, false);
});
test('detector: a changed field type/default in PostgreSQL is reported', () => {
  assert.equal(comparePrismaSchemas(main, pg.replace('status String @default("DRAFT")', 'status String @default("OPEN")')).equal, false);
});
test('detector: source generator output changes when the main schema gains a column', () => {
  const grown = main.replace('model SupportTicket {', 'model SupportTicket {\n  zzProbe String?');
  assert.notEqual(buildSqliteSourceSchema(grown), src.replace(/\r\n/g, '\n'));
});

test('migration script refuses to run with stale generated clients', () => {
  const s = read('scripts/migrate-sqlite-to-postgres.ts');
  assert.match(s, /Generated Prisma clients are stale; refusing to run/);
  assert.ok(s.indexOf('Generated Prisma clients are stale') < s.indexOf('const run=async'), 'guard must precede any data access');
});
