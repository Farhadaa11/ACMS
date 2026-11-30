// Single source of truth for choosing the database provider (SQLite vs PostgreSQL).
//
// Precedence (highest first):
//   1. explicit CLI argument            --provider=sqlite|postgresql|sqlite-source
//   2. ACMS_DB_PROVIDER                 (from the shell or from .env files)
//   3. the scheme of DATABASE_URL       file:  -> sqlite,  postgres(ql)://  -> postgresql
// There is intentionally NO silent default: guessing PostgreSQL for a SQLite setup is what
// produced "DATABASE_URL is required for PostgreSQL Prisma Client generation."

export const SCHEMAS = {
  sqlite: 'prisma/schema.prisma',
  'sqlite-source': 'prisma/schema.sqlite-source.prisma',
  postgresql: 'prisma/schema.postgres.prisma',
};

export function normalizeProvider(value) {
  const v = String(value ?? '').trim().toLowerCase();
  if (!v) return '';
  if (v === 'postgres') return 'postgresql';
  return v;
}

export function providerFromUrl(url) {
  const u = String(url ?? '').trim();
  if (/^file:/i.test(u)) return 'sqlite';
  if (/^postgres(?:ql)?:\/\//i.test(u)) return 'postgresql';
  return '';
}

/** @returns {{provider: string, schema: string, source: string}} or throws a clear Error. */
export function resolveDbProvider({ cli = '', env = process.env } = {}) {
  let provider = normalizeProvider(cli);
  let source = provider ? 'cli' : '';
  if (!provider) { provider = normalizeProvider(env.ACMS_DB_PROVIDER); if (provider) source = 'ACMS_DB_PROVIDER'; }
  if (!provider) { provider = providerFromUrl(env.DATABASE_URL); if (provider) source = 'DATABASE_URL'; }
  if (!provider) {
    throw new Error(
      'Database provider is not configured. Set ACMS_DB_PROVIDER=sqlite with DATABASE_URL=file:./dev.db (development), ' +
      'or ACMS_DB_PROVIDER=postgresql with a postgresql:// DATABASE_URL.'
    );
  }
  const schema = SCHEMAS[provider];
  if (!schema) {
    throw new Error(`ACMS_DB_PROVIDER "${provider}" is invalid. Allowed values: sqlite, postgresql.`);
  }
  if (provider === 'sqlite-source') {
    if (!String(env.SQLITE_SOURCE_URL || '').startsWith('file:')) {
      throw new Error('SQLITE_SOURCE_URL must identify the persistent SQLite source file (file:...).');
    }
    return { provider, schema, source };
  }
  const url = String(env.DATABASE_URL || '').trim();
  const urlProvider = providerFromUrl(url);
  if (provider === 'sqlite') {
    if (!url) throw new Error('DATABASE_URL is required for SQLite (example: DATABASE_URL=file:./dev.db).');
    if (urlProvider !== 'sqlite') throw new Error('ACMS_DB_PROVIDER=sqlite but DATABASE_URL is not a file: URL. Fix the mismatch; nothing was changed.');
  } else {
    if (!url) throw new Error('DATABASE_URL is required for PostgreSQL Prisma Client generation.');
    if (urlProvider !== 'postgresql') throw new Error('ACMS_DB_PROVIDER=postgresql but DATABASE_URL is not a postgresql:// URL. Fix the mismatch; nothing was changed.');
  }
  return { provider, schema, source };
}
