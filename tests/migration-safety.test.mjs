import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertMigrationUrls,
  assertMigrationExecutionAllowed,
  assertModelsHaveStableIds,
  assertTargetTablesEmpty,
  findCountMismatches,
  findSourceSnapshotDrift,
  getPostgresTargetIdentity,
  assertValidModelCounts,
} from '../scripts/migration-safety-core.mjs';

const valid = {
  sourceUrl: 'file:./source.db',
  targetUrl: 'postgresql://acms:secret@localhost:5432/acms_staging',
  nodeEnv: 'test',
  approval: '1',
  targetKind: 'disposable',
  sourceFrozen: '1',
  confirmTarget: 'localhost:5432/acms_staging',
};

test('accepts SQLite source and PostgreSQL target URLs only', () => {
  assert.doesNotThrow(() => assertMigrationUrls(valid));
  assert.throws(() => assertMigrationUrls({ ...valid, sourceUrl: 'postgresql://localhost/db' }), /file:/);
  assert.throws(() => assertMigrationUrls({ ...valid, targetUrl: 'file:./target.db' }), /PostgreSQL/);
  assert.throws(() => assertMigrationUrls({ ...valid, sourceUrl: 'file::memory:' }), /persistent SQLite file/);
  assert.throws(() => assertMigrationUrls({ ...valid, targetUrl: 'postgresql:///missing-host' }), /host/);
  assert.throws(() => assertMigrationUrls({ ...valid, targetUrl: 'postgresql://localhost' }), /database name/);
  assert.throws(() => assertMigrationUrls({ ...valid, targetUrl: 'postgresql://localhost/postgres' }), /system database/);
  assert.equal(getPostgresTargetIdentity(valid.targetUrl), 'localhost:5432/acms_staging');
});

test('execute requires explicit approval and disposable target acknowledgement', () => {
  assert.doesNotThrow(() => assertMigrationExecutionAllowed(valid));
  assert.throws(() => assertMigrationExecutionAllowed({ ...valid, approval: '' }), /ACMS_ALLOW_SQLITE_TO_PG_MIGRATION/);
  assert.throws(() => assertMigrationExecutionAllowed({ ...valid, targetKind: 'production' }), /disposable/);
  assert.throws(() => assertMigrationExecutionAllowed({ ...valid, nodeEnv: 'production' }), /NODE_ENV=production/);
  assert.throws(() => assertMigrationExecutionAllowed({ ...valid, sourceFrozen: '' }), /SQLITE_SOURCE_FROZEN/);
  assert.throws(() => assertMigrationExecutionAllowed({ ...valid, confirmTarget: 'localhost:5432/other_db' }), /CONFIRM_TARGET/);
});

test('cursor migration rejects models without a single @id field', () => {
  assert.doesNotThrow(() => assertModelsHaveStableIds([{ name: 'User', idField: 'id' }]));
  assert.throws(() => assertModelsHaveStableIds([{ name: 'Join', idField: null }]), /Join/);
  assert.throws(() => assertModelsHaveStableIds([]), /No Prisma models/);
  assert.throws(() => assertModelsHaveStableIds([{ name: 'User', idField: 'id' }, { name: 'User', idField: 'id' }]), /unique/);
});

test('all destination tables are checked before any writes and must be empty', () => {
  assert.doesNotThrow(() => assertTargetTablesEmpty([{ model: 'User', source: 4, target: 0 }, { model: 'Service', source: 2, target: 0 }]));
  assert.throws(() => assertTargetTablesEmpty([{ model: 'User', source: 4, target: 0 }, { model: 'Service', source: 2, target: 1 }]), /Service=1/);
  assert.throws(() => assertTargetTablesEmpty([]), /no model counts/);
  assert.throws(() => assertTargetTablesEmpty([{ model: 'User', source: -1, target: 0 }]), /Invalid source row count/);
  assert.throws(() => assertValidModelCounts([{ model: 'User', source: 1, target: 0 }, { model: 'User', source: 1, target: 0 }]), /unique/);
});

test('count reconciliation detects source/target differences', () => {
  assert.deepEqual(findCountMismatches([{ model: 'User', source: 3, target: 3 }, { model: 'Service', source: 2, target: 1 }]), [{ model: 'Service', source: 2, target: 1 }]);
  assert.deepEqual(findSourceSnapshotDrift([{ model: 'User', source: 3, target: 0 }, { model: 'Service', source: 2, target: 0 }], [{ model: 'User', source: 3, target: 0 }, { model: 'Service', source: 4, target: 0 }]), [{ model: 'Service', source: 2, target: 0 }]);
  assert.deepEqual(findSourceSnapshotDrift([{ model: 'User', source: 3, target: 0 }], [{ model: 'User', source: 3, target: 0 }]), []);
});

test('PostgreSQL target identity is canonical and excludes system databases', () => {
  assert.equal(getPostgresTargetIdentity('postgresql://user:secret@DB.Example:5433/acms_stage?schema=public'), 'db.example:5433/acms_stage');
  assert.throws(() => getPostgresTargetIdentity('postgresql://localhost/postgres'), /system database/);
  assert.throws(() => getPostgresTargetIdentity('postgresql://localhost/template0'), /system database/);
});

test('SQLite source must be a persistent file URL', () => {
  for (const sourceUrl of ['', 'file:', 'file::memory:', 'file:////']) {
    assert.throws(() => assertMigrationUrls({ ...valid, sourceUrl }));
  }
  assert.doesNotThrow(() => assertMigrationUrls({ ...valid, sourceUrl: 'file:./source.db?mode=ro' }));
});

test('execution is bound to a frozen source and the exact confirmed destination', () => {
  assert.doesNotThrow(() => assertMigrationExecutionAllowed(valid));
  assert.throws(() => assertMigrationExecutionAllowed({ ...valid, sourceFrozen: '0' }), /SQLITE_SOURCE_FROZEN/);
  assert.throws(() => assertMigrationExecutionAllowed({ ...valid, confirmTarget: 'localhost/acms_staging' }), /CONFIRM_TARGET/);
});

test('model and count preflight rejects empty, duplicate, and malformed inputs', () => {
  assert.throws(() => assertModelsHaveStableIds([]), /No Prisma models/);
  assert.throws(() => assertModelsHaveStableIds([{ name: 'User', idField: 'id' }, { name: 'User', idField: 'id' }]), /unique/);
  assert.throws(() => assertValidModelCounts([{ model: 'User', source: '1', target: 0 }]), /Invalid source row count/);
  assert.throws(() => assertValidModelCounts([{ model: 'User', source: 1, target: 0 }, { model: 'User', source: 2, target: 0 }]), /unique/);
});

test('source snapshot drift detects changed, missing, and unexpected models', () => {
  const before = [{ model: 'User', source: 3, target: 0 }, { model: 'Service', source: 2, target: 0 }];
  const after = [{ model: 'User', source: 4, target: 0 }, { model: 'Extra', source: 1, target: 0 }];
  assert.deepEqual(findSourceSnapshotDrift(before, after).map((x) => x.model), ['User', 'Service', 'Extra']);
});

test('count reconciliation rejects incomplete preflight results', () => {
  assert.throws(() => assertTargetTablesEmpty([]), /no model counts/);
  assert.throws(() => assertTargetTablesEmpty([{ model: 'User', source: -1, target: 0 }]), /Invalid source row count/);
  assert.throws(() => findCountMismatches([{ model: 'User', source: 1, target: Number.NaN }]), /Invalid target row count/);
});
