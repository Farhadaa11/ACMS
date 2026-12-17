import { existsSync, readFileSync, rmSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonicalize(value[key])]));
  }
  return value;
}

function sameJson(left, right) {
  return JSON.stringify(canonicalize(left)) === JSON.stringify(canonicalize(right));
}

function isExactSemver(value) {
  // SemVer 2.0.0: numeric prerelease identifiers cannot contain leading
  // zeroes, and prerelease/build sections cannot be empty.
  const numeric = '(?:0|[1-9]\\d*)';
  const nonNumericPrerelease = '(?:\\d*[A-Za-z-][0-9A-Za-z-]*)';
  const prereleaseIdentifier = `(?:${numeric}|${nonNumericPrerelease})`;
  const buildIdentifier = '[0-9A-Za-z-]+';
  const pattern = new RegExp(
    `^(?:${numeric})\\.(?:${numeric})\\.(?:${numeric})` +
    `(?:-${prereleaseIdentifier}(?:\\.${prereleaseIdentifier})*)?` +
    `(?:\\+${buildIdentifier}(?:\\.${buildIdentifier})*)?$`,
  );
  return typeof value === 'string' && pattern.test(value);
}

function hasValidIntegrity(value) {
  if (typeof value !== 'string' || !value.trim()) return false;
  const digestLengths = { sha1: 20, sha256: 32, sha384: 48, sha512: 64 };
  return value.trim().split(/\s+/).some((token) => {
    const match = token.match(/^(sha1|sha256|sha384|sha512)-([A-Za-z0-9+/]+={0,2})(?:\?.*)?$/);
    if (!match) return false;
    try {
      const digest = Buffer.from(match[2], 'base64');
      const canonical = digest.toString('base64').replace(/=+$/, '');
      const supplied = match[2].replace(/=+$/, '');
      return digest.length === digestLengths[match[1]] && canonical === supplied;
    } catch { return false; }
  });
}

function isGitSource(resolved) {
  return /^(?:git\+https?|git\+ssh|git|github:|gitlab:|bitbucket:)/i.test(resolved);
}

function hasPinnedGitCommit(resolved) {
  const fragment = resolved.slice(resolved.lastIndexOf('#') + 1);
  return /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(fragment);
}

export function validateLockfile(packageJson, lockfile) {
  const errors = [];
  if (!packageJson || typeof packageJson !== 'object' || Array.isArray(packageJson)) {
    return ['package.json content must be a JSON object.'];
  }
  if (!lockfile || typeof lockfile !== 'object' || Array.isArray(lockfile) ||
      ![2, 3].includes(lockfile.lockfileVersion)) {
    return ['package-lock.json must be a valid object using lockfileVersion 2 or 3 (npm 10 generates version 3).'];
  }

  for (const field of ['name', 'version']) {
    if (packageJson[field] && lockfile[field] !== packageJson[field]) {
      errors.push(`Top-level lockfile ${field} is missing or does not match package.json.`);
    }
  }

  const packages = lockfile.packages;
  if (!packages || typeof packages !== 'object' || Array.isArray(packages)) {
    errors.push('Lockfile is missing the packages map.');
    return errors;
  }

  const root = packages[''];
  if (!root || typeof root !== 'object' || Array.isArray(root)) {
    errors.push('Lockfile is missing packages[""] root metadata.');
  } else {
    for (const field of ['name', 'version']) {
      if (packageJson[field] && root[field] !== packageJson[field]) {
        errors.push(`Root ${field} does not match package.json.`);
      }
    }
    for (const field of [
      'dependencies', 'devDependencies', 'optionalDependencies',
      'peerDependencies', 'peerDependenciesMeta',
    ]) {
      const expected = packageJson[field] ?? {};
      const actual = root[field] ?? {};
      if (!sameJson(expected, actual)) {
        errors.push(`Root ${field} do not exactly match package.json.`);
      }
    }
  }

  for (const field of ['dependencies', 'devDependencies', 'optionalDependencies']) {
    for (const name of Object.keys(packageJson[field] ?? {})) {
      const entry = packages[`node_modules/${name}`];
      if (!entry) errors.push(`Missing locked package entry: ${name}.`);
    }
  }

  // Validate each package according to its source type. Registry tarballs need
  // SRI integrity; git dependencies need an immutable commit; local file
  // dependencies and npm links do not have registry integrity hashes.
  for (const [packagePath, entry] of Object.entries(packages)) {
    if (!packagePath) continue;
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      errors.push(`Invalid package metadata at ${packagePath}.`);
      continue;
    }
    if (entry.link === true) {
      if (typeof entry.resolved !== 'string' || !entry.resolved.trim()) {
        errors.push(`Link package at ${packagePath} has no resolved target.`);
      }
      continue;
    }
    if (typeof entry.version !== 'string' || !isExactSemver(entry.version)) {
      errors.push(`Locked package at ${packagePath} has no exact semantic version.`);
    }
    if (entry.inBundle === true) continue;
    if (typeof entry.resolved !== 'string' || !entry.resolved.trim()) {
      errors.push(`Locked package at ${packagePath} has no resolved source URL.`);
      continue;
    }

    const resolved = entry.resolved;
    if (/^file:/i.test(resolved)) continue;
    if (isGitSource(resolved)) {
      if (!hasPinnedGitCommit(resolved)) {
        errors.push(`Git package at ${packagePath} is not pinned to an immutable commit.`);
      }
      continue;
    }

    let sourceUrl;
    try { sourceUrl = new URL(resolved); }
    catch {
      errors.push(`Locked package at ${packagePath} has an unsupported source reference.`);
      continue;
    }
    if (!['http:', 'https:'].includes(sourceUrl.protocol)) {
      errors.push(`Locked package at ${packagePath} uses an unsupported source protocol.`);
      continue;
    }
    if (!hasValidIntegrity(entry.integrity)) {
      errors.push(`Locked registry package at ${packagePath} has no valid SRI integrity hash.`);
    }
  }
  return errors;
}

function run(command, args, cwd) {
  const result = spawnSync(command, args, { cwd, stdio: 'inherit', env: process.env });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} exited with status ${result.status ?? 'unknown'}.`);
}

export async function generateLockfile({ root = process.cwd() } = {}) {
  const projectRoot = resolve(root);
  const packagePath = join(projectRoot, 'package.json');
  const lockPath = join(projectRoot, 'package-lock.json');
  if (!existsSync(packagePath)) throw new Error(`package.json not found in ${projectRoot}.`);

  const packageJson = JSON.parse(readFileSync(packagePath, 'utf8'));
  if (existsSync(lockPath)) {
    const current = JSON.parse(readFileSync(lockPath, 'utf8'));
    const errors = validateLockfile(packageJson, current);
    if (errors.length) throw new Error(`Existing package-lock.json is not valid:\n- ${errors.join('\n- ')}\nIt was not overwritten.`);
    return { status: 'already-valid', lockPath };
  }

  const registryResult = spawnSync('npm', ['config', 'get', 'registry'], {
    cwd: projectRoot, encoding: 'utf8', env: process.env,
  });
  if (registryResult.status !== 0) throw new Error('Could not read npm registry configuration.');
  const registry = registryResult.stdout.trim();
  let registryUrl;
  try { registryUrl = new URL(registry); }
  catch { throw new Error(`Invalid npm registry URL: ${registry}`); }
  if (!['http:', 'https:'].includes(registryUrl.protocol)) {
    throw new Error(`Invalid npm registry protocol: ${registryUrl.protocol}`);
  }

  // Use npm itself for the health check so npmrc proxy, CA, auth and registry
  // settings are respected consistently with the subsequent install command.
  const pingResult = spawnSync('npm', [
    'ping', '--registry', registry, '--fetch-retries=0', '--fetch-timeout=8000',
  ], { cwd: projectRoot, encoding: 'utf8', timeout: 10000, env: process.env });
  if (pingResult.error || pingResult.status !== 0) {
    const detail = pingResult.error?.message || pingResult.stderr?.trim() ||
      `npm ping exited with status ${pingResult.status ?? 'unknown'}`;
    throw new Error(`npm registry is not reachable (${registry}): ${detail}. No lockfile was created.`);
  }

  try {
    run('npm', ['install', '--package-lock-only', '--ignore-scripts', '--no-audit', '--no-fund'], projectRoot);
    if (!existsSync(lockPath)) throw new Error('npm completed without creating package-lock.json.');
    const lockfile = JSON.parse(readFileSync(lockPath, 'utf8'));
    const errors = validateLockfile(packageJson, lockfile);
    if (errors.length) throw new Error(`Generated lockfile failed validation:\n- ${errors.join('\n- ')}`);
    return { status: 'created-and-validated', lockPath };
  } catch (error) {
    if (existsSync(lockPath)) rmSync(lockPath, { force: true });
    throw error;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const result = await generateLockfile();
    console.log(result.status === 'already-valid'
      ? `Valid package-lock.json already exists: ${result.lockPath}`
      : `Created and validated package-lock.json: ${result.lockPath}`);
  } catch (error) {
    console.error(`Lockfile generation stopped safely: ${error.message}`);
    process.exitCode = 1;
  }
}
