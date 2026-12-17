/** Pure safety checks for the SQLite -> PostgreSQL data-copy command. */

export function getPostgresTargetIdentity(targetUrl) {
  if (typeof targetUrl !== 'string' || !/^postgres(?:ql)?:\/\//i.test(targetUrl)) {
    throw new Error('DATABASE_URL must be a PostgreSQL URL.');
  }

  let parsed;
  try {
    parsed = new URL(targetUrl);
  } catch {
    throw new Error('DATABASE_URL is not a valid PostgreSQL URL.');
  }

  if (!['postgres:', 'postgresql:'].includes(parsed.protocol.toLowerCase())) {
    throw new Error('DATABASE_URL must use the PostgreSQL protocol.');
  }
  if (!parsed.hostname || parsed.hostname.includes(' ')) {
    throw new Error('DATABASE_URL must include a valid PostgreSQL host.');
  }
  if (parsed.hash) {
    throw new Error('DATABASE_URL must not contain a URL fragment.');
  }

  let database;
  try {
    database = decodeURIComponent(parsed.pathname.replace(/^\//, ''));
  } catch {
    throw new Error('DATABASE_URL contains an invalid encoded database name.');
  }
  if (!database || database.includes('/') || /\s/.test(database)) {
    throw new Error('DATABASE_URL must include one valid database name.');
  }
  if (['postgres', 'template0', 'template1'].includes(database.toLowerCase())) {
    throw new Error(`Refusing to use PostgreSQL system database "${database}" as a migration target.`);
  }

  const port = parsed.port || '5432';
  return `${parsed.hostname.toLowerCase()}:${port}/${database}`;
}

export function assertMigrationUrls({ sourceUrl, targetUrl }) {
  if (typeof sourceUrl !== 'string' || !sourceUrl.startsWith('file:')) {
    throw new Error('SQLITE_SOURCE_URL must be a file: URL.');
  }
  const sourcePath = sourceUrl.slice('file:'.length).split('?')[0].split('#')[0];
  if (!sourcePath || sourcePath === ':memory:' || !sourcePath.replace(/[./\\]/g, '')) {
    throw new Error('SQLITE_SOURCE_URL must identify a persistent SQLite file, not an empty or in-memory database.');
  }
  return { targetIdentity: getPostgresTargetIdentity(targetUrl) };
}

export function assertMigrationExecutionAllowed({
  sourceUrl,
  targetUrl,
  nodeEnv,
  approval,
  targetKind,
  sourceFrozen,
  confirmTarget,
}) {
  const { targetIdentity } = assertMigrationUrls({ sourceUrl, targetUrl });
  if (nodeEnv === 'production') {
    throw new Error('Refusing data migration while NODE_ENV=production. Run from an isolated operator workspace.');
  }
  if (approval !== '1') {
    throw new Error('Execution requires ACMS_ALLOW_SQLITE_TO_PG_MIGRATION=1.');
  }
  if (targetKind !== 'disposable') {
    throw new Error('Execution requires ACMS_PG_MIGRATION_TARGET=disposable.');
  }
  if (sourceFrozen !== '1') {
    throw new Error('Execution requires ACMS_SQLITE_SOURCE_FROZEN=1 to attest that application writes to the SQLite source are stopped.');
  }
  if (confirmTarget !== targetIdentity) {
    throw new Error(`Execution requires ACMS_PG_MIGRATION_CONFIRM_TARGET=${targetIdentity}.`);
  }
  return { targetIdentity };
}

export function assertModelsHaveStableIds(models) {
  if (!Array.isArray(models) || models.length === 0) {
    throw new Error('No Prisma models were found; refusing an empty migration plan.');
  }
  const seen = new Set();
  const unsupported = [];
  for (const model of models) {
    if (!model || typeof model.name !== 'string' || !model.name.trim() || seen.has(model.name)) {
      throw new Error('Migration models must have unique, non-empty names.');
    }
    seen.add(model.name);
    if (typeof model.idField !== 'string' || !model.idField.trim()) unsupported.push(model.name);
  }
  if (unsupported.length) {
    throw new Error(`Models without a single @id field cannot be cursor-migrated safely: ${unsupported.join(', ')}`);
  }
}

export function assertValidModelCounts(counts) {
  if (!Array.isArray(counts) || counts.length === 0) {
    throw new Error('Migration preflight returned no model counts; refusing to continue.');
  }
  const seen = new Set();
  for (const item of counts) {
    if (!item || typeof item.model !== 'string' || !item.model.trim() || seen.has(item.model)) {
      throw new Error('Migration counts must contain unique, non-empty model names.');
    }
    seen.add(item.model);
    for (const field of ['source', 'target']) {
      if (!Number.isSafeInteger(item[field]) || item[field] < 0) {
        throw new Error(`Invalid ${field} row count for model ${item.model}.`);
      }
    }
  }
}

export function assertTargetTablesEmpty(counts) {
  assertValidModelCounts(counts);
  const occupied = counts.filter((item) => Number(item.target) !== 0);
  if (occupied.length) {
    const summary = occupied.map((item) => `${item.model}=${item.target}`).join(', ');
    throw new Error(`PostgreSQL target must be completely empty before copying. Non-empty tables: ${summary}. Remove/recreate only the disposable staging target after review.`);
  }
}

export function findCountMismatches(counts) {
  assertValidModelCounts(counts);
  return counts.filter((item) => Number(item.source) !== Number(item.target));
}

export function findSourceSnapshotDrift(before, after) {
  assertValidModelCounts(before);
  assertValidModelCounts(after);
  const afterByModel = new Map(after.map((item) => [item.model, Number(item.source)]));
  const beforeNames = new Set(before.map((item) => item.model));
  const drift = before.filter((item) => !afterByModel.has(item.model) || Number(item.source) !== afterByModel.get(item.model));
  for (const item of after) if (!beforeNames.has(item.model)) drift.push(item);
  return drift;
}

/** Require an exact, fully successful Prisma migration set before copying application data. */
export function assertMigrationSetApplied(expectedNames, appliedRows) {
  if (!Array.isArray(expectedNames) || expectedNames.length === 0) throw new Error('No reviewed PostgreSQL migrations exist in the source tree.');
  if (!Array.isArray(appliedRows)) throw new Error('PostgreSQL migration history could not be read.');
  const expected = new Set(expectedNames);
  const seen = new Set();
  for (const row of appliedRows) {
    if (!row || typeof row.migration_name !== 'string' || !expected.has(row.migration_name)) {
      throw new Error(`Target has unknown migration ${row?.migration_name ?? '(missing name)'}.`);
    }
    if (seen.has(row.migration_name)) throw new Error(`Target has duplicate migration record ${row.migration_name}.`);
    seen.add(row.migration_name);
    if (!row.finished_at || row.rolled_back_at) throw new Error(`Target migration ${row.migration_name} is unfinished or rolled back.`);
  }
  const pending = expectedNames.filter(name => !seen.has(name));
  if (pending.length) throw new Error('Target schema has unapplied migrations: ' + pending.join(', '));
  return true;
}
