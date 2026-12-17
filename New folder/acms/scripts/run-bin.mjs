// Cross-platform runner for locally installed CLI tools (prisma, next, ...).
//
// Why: since Node 20.12 (CVE-2024-27980) spawning node_modules/.bin/*.cmd without a shell throws
// EINVAL on Windows. Going through cmd.exe works but is fragile with paths that contain spaces or
// parentheses. So the primary strategy avoids cmd.exe entirely: read the package's "bin" entry and
// run that JavaScript file with the current Node binary (same on Windows, Linux and macOS).
// The .cmd shim via cmd.exe is only a fallback for packages whose bin is not a JS file.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

/** Absolute path of the JS entry point of node_modules/<name>'s bin <name>, or null. */
export function resolveBinScript(name, root = process.cwd()) {
  const pkgPath = resolve(root, 'node_modules', name, 'package.json');
  if (!existsSync(pkgPath)) return null;
  let pkg;
  try { pkg = JSON.parse(readFileSync(pkgPath, 'utf8')); } catch { return null; }
  const rel = typeof pkg.bin === 'string' ? pkg.bin : pkg.bin?.[name];
  if (!rel) return null;
  const script = resolve(dirname(pkgPath), rel);
  return /\.(c|m)?js$/.test(script) || !/\.[a-z]+$/i.test(script) ? (existsSync(script) ? script : null) : null;
}

export function binPath(name, root = process.cwd()) {
  return resolve(root, 'node_modules', '.bin', process.platform === 'win32' ? `${name}.cmd` : name);
}

const quote = (a) => (/[\s"&|<>^()%!,;=]/.test(a) ? `"${String(a).replace(/"/g, '\\"')}"` : String(a));

/** Runs the local CLI <name>. Same return/throw behavior as execFileSync. */
export function runBin(name, args = [], options = {}) {
  const { root = process.cwd(), ...rest } = options;
  const script = resolveBinScript(name, root);
  if (script) return execFileSync(process.execPath, [script, ...args], rest);

  const bin = binPath(name, root);
  if (process.platform === 'win32') {
    // cmd /s /c strips the first and last quote, so the WHOLE command line must be wrapped in one more pair.
    const line = `"${[quote(bin), ...args.map(quote)].join(' ')}"`;
    return execFileSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', line], { ...rest, windowsVerbatimArguments: true });
  }
  return execFileSync(bin, args, rest);
}
