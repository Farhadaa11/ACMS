import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runBin, resolveBinScript } from '../scripts/run-bin.mjs';

// Layout mimics an installed package inside a path with spaces and parentheses (the failing Windows case).
function fixture() {
  const root = join(mkdtempSync(join(tmpdir(), 'acms run-bin (1) ')), 'New folder (2)');
  mkdirSync(join(root, 'node_modules', 'tool', 'bin'), { recursive: true });
  writeFileSync(join(root, 'node_modules', 'tool', 'package.json'), JSON.stringify({ name: 'tool', bin: { tool: 'bin/cli.js' } }));
  writeFileSync(join(root, 'node_modules', 'tool', 'bin', 'cli.js'),
    "#!/usr/bin/env node\nprocess.stdout.write(JSON.stringify(process.argv.slice(2)));process.exit(Number(process.env.TOOL_EXIT||0));\n");
  return root;
}

test('runBin runs the package bin script with arguments, in a path with spaces and parentheses', () => {
  const root = fixture();
  try {
    const out = runBin('tool', ['generate', '--schema', 'prisma/schema file.prisma'], { root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
    assert.deepEqual(JSON.parse(out), ['generate', '--schema', 'prisma/schema file.prisma']);
  } finally { rmSync(join(root, '..'), { recursive: true, force: true }); }
});

test('runBin propagates the child exit code as a thrown error', () => {
  const root = fixture();
  try {
    assert.throws(
      () => runBin('tool', [], { root, stdio: 'ignore', env: { ...process.env, TOOL_EXIT: '3' } }),
      (e) => e.status === 3,
    );
  } finally { rmSync(join(root, '..'), { recursive: true, force: true }); }
});

test('resolveBinScript returns null for a package that is not installed', () => {
  const root = fixture();
  try { assert.equal(resolveBinScript('missing-tool', root), null); }
  finally { rmSync(join(root, '..'), { recursive: true, force: true }); }
});
