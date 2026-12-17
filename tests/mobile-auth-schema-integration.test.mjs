import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const main = readFileSync('prisma/schema.prisma', 'utf8');
const pg = readFileSync('prisma/schema.postgres.prisma', 'utf8');
const source = readFileSync('prisma/schema.sqlite-source.prisma', 'utf8');
const sqliteMigration = readFileSync('prisma/sqlite-migrations/20261130100000_mobile_auth/migration.sql', 'utf8');
const pgMigration = readFileSync('prisma/postgres-constraints/mobile-auth/migration.sql', 'utf8');

test('mobile auth models and User relation arrays exist in all Prisma schemas', () => {
  for (const schema of [main, pg, source]) {
    for (const model of ['MobileDevice', 'MobileSession', 'MobileMfaChallenge']) assert.match(schema, new RegExp(`model\\s+${model}\\s*\\{`));
    for (const relation of ['mobileDevices MobileDevice[]', 'mobileSessions MobileSession[]', 'mobileMfaChallenges MobileMfaChallenge[]']) assert.ok(schema.includes(relation), `missing relation ${relation}`);
  }
});

test('mobile session persistence includes hashed-only token columns and expiry/revocation fields', () => {
  for (const schema of [main, pg, source]) {
    const model = schema.match(/model MobileSession\s*\{[\s\S]*?\n\}/)?.[0] ?? '';
    for (const field of ['refreshHash', 'accessHash', 'idleExpiresAt', 'absoluteExpiresAt', 'rotatedAt', 'revokedAt', 'familyId']) assert.ok(model.includes(field), `MobileSession missing ${field}`);
    assert.ok(!model.includes('refreshToken String') && !model.includes('accessToken String'), 'raw token fields must not be persisted');
  }
});

test('SQLite and PostgreSQL migration files create mobile auth tables, indexes, and cascading user foreign keys', () => {
  for (const sql of [sqliteMigration, pgMigration]) {
    for (const table of ['MobileDevice', 'MobileSession', 'MobileMfaChallenge']) assert.ok(sql.includes(`CREATE TABLE "${table}"`), `migration missing ${table}`);
    assert.equal((sql.match(/REFERENCES "User"\("id"\) ON DELETE CASCADE ON UPDATE CASCADE/g) ?? []).length, 3);
    assert.ok(sql.includes('refreshHash') && sql.includes('accessHash'));
  }
});
