/** Compare SQLite and PostgreSQL Prisma datamodels while ignoring provider-only differences. */
export function normalizePrismaSchema(source) {
  return String(source)
    .replace(/^\s*\/\/[^\r\n]*$/gm, '')
    .replace(/datasource\s+db\s*\{[\s\S]*?\}/m, '')
    .replace(/\/\/[^\r\n]*/g, '')
    .replace(/\bprovider\s*=\s*"(?:sqlite|postgresql)"/, 'provider = "<DATABASE_PROVIDER>"')
    .replace(/\s+/g, ' ')
    .trim();
}

export function comparePrismaSchemas(sqliteSchema, postgresSchema) {
  const sqlite = normalizePrismaSchema(sqliteSchema);
  const postgres = normalizePrismaSchema(postgresSchema);
  return {
    equal: sqlite === postgres,
    sqliteLength: sqlite.length,
    postgresLength: postgres.length,
  };
}
