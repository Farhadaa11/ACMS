function parsePostgresUrl(databaseUrl) {
  let url;
  try { url = new URL(databaseUrl); } catch { throw new Error('DATABASE_URL نامعتبر است.'); }
  if (!['postgresql:', 'postgres:'].includes(url.protocol)) throw new Error('DATABASE_URL از نوع PostgreSQL نیست.');
  if (!url.hostname || url.hash) throw new Error('DATABASE_URL باید host معتبر داشته باشد و fragment نداشته باشد.');
  let database;
  try { database = decodeURIComponent(url.pathname.replace(/^\//, '')); }
  catch { throw new Error('نام پایگاه‌داده در DATABASE_URL کدگذاری نامعتبر دارد.'); }
  if (!database || !/^[A-Za-z0-9_.-]+$/.test(database)) throw new Error('نام پایگاه‌داده نامعتبر است.');
  const env = {};
  if (url.username) env.PGUSER = decodeURIComponent(url.username);
  if (url.password) env.PGPASSWORD = decodeURIComponent(url.password);
  const params = {
    sslmode: 'PGSSLMODE',
    sslrootcert: 'PGSSLROOTCERT',
    sslcert: 'PGSSLCERT',
    sslkey: 'PGSSLKEY',
    sslcrl: 'PGSSLCRL',
    connect_timeout: 'PGCONNECT_TIMEOUT',
    application_name: 'PGAPPNAME',
    target_session_attrs: 'PGTARGETSESSIONATTRS',
  };
  for (const [queryKey, envKey] of Object.entries(params)) {
    const value = url.searchParams.get(queryKey);
    if (value) env[envKey] = value;
  }
  return { url, database, env };
}

export function pgDumpInvocation(databaseUrl) {
  const { url, database, env } = parsePostgresUrl(databaseUrl);
  return {
    args: ['--format=custom', '--no-owner', '--no-privileges', '--host', url.hostname, '--port', url.port || '5432', '--dbname', database],
    env,
  };
}

/** Restore a custom-format archive into an already-created, empty database. Never drops objects. */
export function pgRestoreInvocation(databaseUrl, archivePath) {
  if (!archivePath || typeof archivePath !== 'string') throw new Error('مسیر فایل پشتیبان الزامی است.');
  const { url, database, env } = parsePostgresUrl(databaseUrl);
  return {
    args: ['--exit-on-error', '--single-transaction', '--no-owner', '--no-privileges', '--host', url.hostname, '--port', url.port || '5432', '--username', env.PGUSER || '', '--dbname', database, archivePath].filter((x) => x !== ''),
    env,
  };
}
