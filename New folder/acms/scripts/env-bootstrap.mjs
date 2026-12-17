import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

function parseEnvValue(raw) {
  const value = String(raw ?? '').trim();
  if (!value) return '';
  const quote = value[0];
  if (quote === '"' || quote === "'") {
    const end = value.lastIndexOf(quote);
    if (end <= 0) throw new Error('Invalid quoted value in environment file.');
    const body = value.slice(1, end);
    if (quote === "'") return body;
    return body.replace(/\\n/g, '\n').replace(/\\r/g, '\r').replace(/\\t/g, '\t').replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  }
  return value.replace(/\s+#.*$/, '').trim();
}

export function parseEnvFile(source) {
  const out = {};
  for (const line of String(source).replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match) continue;
    out[match[1]] = parseEnvValue(match[2]);
  }
  return out;
}

/** Load local ACMS env files without overriding variables injected by the host/CI. */
export function loadAcmsEnv({ cwd = process.cwd(), env = process.env, nodeEnv = env.NODE_ENV || 'development' } = {}) {
  const protectedKeys = new Set(Object.keys(env));
  const loaded = [];
  const readFile = (file) => {
    const path = join(cwd, file);
    if (!existsSync(path)) return;
    const parsed = parseEnvFile(readFileSync(path, 'utf8'));
    for (const [key, value] of Object.entries(parsed)) if (!protectedKeys.has(key)) env[key] = value;
    loaded.push(file);
  };
  readFile('.env');
  const environmentName = env.ACMS_ENVIRONMENT || nodeEnv;
  readFile(`.env.${environmentName}`);
  if (environmentName !== 'test') readFile('.env.local');
  readFile(`.env.${environmentName}.local`);
  return loaded;
}

/** PostgreSQL is the default ACMS runtime; DIRECT_URL is optional for unpooled servers. */
export function loadPostgresEnv(options = {}) {
  const env = options.env || process.env;
  const loaded = loadAcmsEnv(options);
  env.ACMS_DB_PROVIDER ||= 'postgresql';
  if (!env.DIRECT_URL && env.DATABASE_URL) env.DIRECT_URL = env.DATABASE_URL;
  return loaded;
}
