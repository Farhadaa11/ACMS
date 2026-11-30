// Pure helpers (no database, no Prisma). Everything is derived from prisma/schema.postgres.prisma.
// Used by check-pg-structure.mjs (compares real PostgreSQL catalog vs schema) and check-orphans.mjs (read-only SELECTs).
// Nothing here generates migration SQL.

const SCALARS = new Set(['String', 'Int', 'Boolean', 'DateTime', 'BigInt', 'Float', 'Decimal', 'Json', 'Bytes']);
const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;

export function assertIdent(value) {
  if (!IDENT.test(String(value))) throw new Error(`Unsafe SQL identifier refused: ${String(value).slice(0, 40)}`);
  return value;
}
export const q = (name) => `"${assertIdent(name)}"`;

const stripComment = (line) => line.replace(/\/\/.*$/, '').trim();
const splitList = (text) => text.split(',').map((x) => x.trim().replace(/\(.*$/, '')).filter(Boolean);

export function parseModels(schemaText) {
  const models = new Map();
  let current = null;
  for (const raw of String(schemaText).split(/\r?\n/)) {
    const line = stripComment(raw);
    const start = line.match(/^model\s+(\w+)\s*\{$/);
    if (start) { current = { name: start[1], fields: new Map(), indexes: [], uniques: [], idColumns: null }; models.set(current.name, current); continue; }
    if (line === '}') { current = null; continue; }
    if (!current || !line) continue;
    if (line.startsWith('@@')) {
      const m = line.match(/^@@(index|unique|id)\(\s*\[([^\]]*)\]/);
      if (m) {
        const cols = splitList(m[2]);
        if (m[1] === 'index') current.indexes.push(cols);
        else if (m[1] === 'unique') current.uniques.push(cols);
        else current.idColumns = cols;
      }
      continue;
    }
    const f = line.match(/^(\w+)\s+(\w+)(\[\])?(\?)?\s*(.*)$/);
    if (!f) continue;
    const [, name, type, list, optional, attrs] = f;
    current.fields.set(name, { name, type, list: !!list, optional: !!optional, attrs });
    if (/@id\b/.test(attrs)) current.idColumns = [name];
    if (/@unique\b/.test(attrs)) current.uniques.push([name]);
  }
  return models;
}

/** Real relations: @relation(fields:[..], references:[..]) on the owning side. */
export function expectedForeignKeys(models) {
  const out = [];
  for (const m of models.values()) {
    for (const f of m.fields.values()) {
      if (!models.has(f.type) || f.list) continue;
      const rel = f.attrs.match(/@relation\(([^)]*)\)/);
      if (!rel || !/fields:/.test(rel[1])) continue;
      const cols = splitList(rel[1].match(/fields:\s*\[([^\]]*)\]/)[1]);
      const refs = splitList(rel[1].match(/references:\s*\[([^\]]*)\]/)[1]);
      const del = rel[1].match(/onDelete:\s*(\w+)/)?.[1];
      // Prisma defaults: required => Restrict, optional => SetNull.
      const onDelete = del || (f.optional ? 'SetNull' : 'Restrict');
      out.push({ table: m.name, columns: cols, refTable: f.type, refColumns: refs, onDelete: onDelete.toUpperCase().replace('SETNULL', 'SET NULL').replace('SETDEFAULT', 'SET DEFAULT').replace('NOACTION', 'NO ACTION') });
    }
  }
  return out;
}

/** Non-primary indexes Prisma creates: @@index, @@unique and field-level @unique (as unique indexes). */
export function expectedIndexes(models) {
  const out = [];
  for (const m of models.values()) {
    for (const cols of m.indexes) out.push({ table: m.name, columns: cols, unique: false });
    for (const cols of m.uniques) out.push({ table: m.name, columns: cols, unique: true });
  }
  return out;
}

export const expectedTables = (models) => [...models.keys()];

// ---------- parsing PostgreSQL catalog text ----------
export function parseIndexDef(def) {
  const unique = /^CREATE\s+UNIQUE\s+INDEX/i.test(def);
  const table = def.match(/\sON\s+(?:[\w"]+\.)?"?(\w+)"?\s+USING/i)?.[1] ?? null;
  const inner = def.match(/USING\s+\w+\s*\((.*)\)\s*(?:WHERE.*)?$/is)?.[1] ?? '';
  const columns = inner.split(',').map((x) => x.trim().replace(/^"([^"]+)".*$/, '$1').replace(/\s+(ASC|DESC).*$/i, '')).filter(Boolean);
  return { table, columns, unique };
}

export function parseForeignKeyDef(table, def) {
  const m = def.match(/FOREIGN KEY \((.*?)\) REFERENCES (?:[\w"]+\.)?"?(\w+)"?\s*\((.*?)\)(.*)$/is);
  if (!m) return null;
  const strip = (s) => s.split(',').map((x) => x.trim().replace(/"/g, ''));
  const onDelete = m[4].match(/ON DELETE (CASCADE|RESTRICT|SET NULL|SET DEFAULT|NO ACTION)/i)?.[1]?.toUpperCase() ?? 'NO ACTION';
  return { table, columns: strip(m[1]), refTable: m[2], refColumns: strip(m[3]), onDelete };
}

const keyOf = (...parts) => parts.map((p) => (Array.isArray(p) ? p.join(',') : String(p))).join('|');

/**
 * Compare schema expectations with what PostgreSQL actually has.
 * actual = { tables:string[], indexes:[{table,columns,unique}], foreignKeys:[{table,columns,refTable,refColumns,onDelete}] }
 */
export function compareStructure(models, actual) {
  const problems = [];
  const tables = new Set(actual.tables);
  for (const t of expectedTables(models)) if (!tables.has(t)) problems.push(`MISSING_TABLE ${t}`);
  for (const t of tables) if (t !== '_prisma_migrations' && !models.has(t)) problems.push(`UNEXPECTED_TABLE ${t}`);

  const haveFk = new Map(actual.foreignKeys.map((x) => [keyOf(x.table, x.columns, x.refTable, x.refColumns), x]));
  const wantFk = expectedForeignKeys(models);
  for (const w of wantFk) {
    const hit = haveFk.get(keyOf(w.table, w.columns, w.refTable, w.refColumns));
    if (!hit) problems.push(`MISSING_FK ${w.table}(${w.columns}) -> ${w.refTable}(${w.refColumns})`);
    else if (hit.onDelete !== w.onDelete) problems.push(`FK_ON_DELETE_MISMATCH ${w.table}(${w.columns}) expected=${w.onDelete} actual=${hit.onDelete}`);
  }
  const wantFkKeys = new Set(wantFk.map((w) => keyOf(w.table, w.columns, w.refTable, w.refColumns)));
  for (const k of haveFk.keys()) if (!wantFkKeys.has(k)) problems.push(`UNEXPECTED_FK ${k}`);

  const haveIdx = new Set(actual.indexes.map((x) => keyOf(x.table, x.columns, x.unique)));
  for (const w of expectedIndexes(models)) {
    if (!haveIdx.has(keyOf(w.table, w.columns, w.unique))) problems.push(`MISSING_${w.unique ? 'UNIQUE' : 'INDEX'} ${w.table}(${w.columns})`);
  }
  return { ok: problems.length === 0, problems, counts: { tables: expectedTables(models).length, foreignKeys: wantFk.length, indexes: expectedIndexes(models).length } };
}

// ---------- soft references (id-like fields without a real FK) ----------
// Only names whose target is unambiguous. Anything else is reported as UNMAPPED (needs owner decision), never guessed.
const TARGET_BY_NAME = {
  userId: 'User', employeeId: 'User', reviewedById: 'User', uploadedById: 'User', issuedById: 'User',
  assignedById: 'User', decidedById: 'User', requestedById: 'User', createdById: 'User',
  consulateId: 'Consulate', fromConsulateId: 'Consulate', toConsulateId: 'Consulate',
  departmentId: 'Department', requestId: 'ConsularRequest', serviceId: 'Service',
  familyMemberId: 'FamilyMember', challengeId: 'FaceChallenge', invoiceId: 'Invoice', tariffId: 'Tariff',
  exchangeRateId: 'ExchangeRate', mediaId: 'Media', ogMediaId: 'Media', defaultOgMediaId: 'Media', periodId: 'HistoryPeriod',
};

export function softReferences(models) {
  const mapped = []; const unmapped = [];
  for (const m of models.values()) {
    const fkCols = new Set(expectedForeignKeys(models).filter((x) => x.table === m.name).flatMap((x) => x.columns));
    for (const f of m.fields.values()) {
      if (f.list || f.type !== 'String' || f.name === 'id' || !/Id$/.test(f.name) || fkCols.has(f.name)) continue;
      const target = f.name === 'previousId' ? m.name : TARGET_BY_NAME[f.name];
      if (target && models.has(target)) mapped.push({ table: m.name, column: f.name, optional: f.optional, refTable: target, refColumn: 'id' });
      else unmapped.push({ table: m.name, column: f.name });
    }
  }
  return { mapped, unmapped };
}

/** Read-only orphan count: child rows pointing at a parent id that does not exist. */
export function orphanCountSql({ table, column, refTable, refColumn }) {
  return `SELECT count(*)::int AS n FROM ${q(table)} c WHERE c.${q(column)} IS NOT NULL AND NOT EXISTS (SELECT 1 FROM ${q(refTable)} p WHERE p.${q(refColumn)} = c.${q(column)})`;
}

/** Hosts a read/validation script may run against. Refuses production-looking environments. */
export function assertNonProductionTarget({ env, url }) {
  const flagged = [env.NODE_ENV, env.ACMS_ENVIRONMENT, env.APP_ENV].some((v) => String(v || '').toLowerCase() === 'production');
  if (flagged) throw new Error('Refusing to run: environment is marked production. These checks are for disposable/staging databases only.');
  if (!/^postgres(?:ql)?:\/\//i.test(url || '')) throw new Error('DATABASE_URL must be a PostgreSQL URL.');
  const u = new URL(url);
  return { host: u.hostname, port: u.port || '5432', database: u.pathname.replace(/^\//, '') };
}
