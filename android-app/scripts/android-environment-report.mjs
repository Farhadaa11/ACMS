import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inspectAndroidEnvironment } from '../src/lib/androidEnvironmentReport.mjs';
import { probeAndroidToolchain } from '../src/lib/androidToolchainProbe.mjs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const toolchain = probeAndroidToolchain();
const report = inspectAndroidEnvironment({
  nodeVersion: process.version,
  npmVersion: process.env.npm_config_user_agent?.match(/npm\/(\S+)/)?.[1] ?? process.env.NPM_CONFIG_USER_AGENT?.match(/npm\/(\S+)/)?.[1] ?? (() => { try { return execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['--version'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { return null; } })(),
  platform: `${process.platform}/${process.arch}`,
  androidSdkRoot: toolchain.androidSdkRoot,
  androidHome: toolchain.androidHome,
  javaInstalled: toolchain.javaInstalled,
  sdkmanagerInstalled: toolchain.sdkmanagerInstalled,
  adbInstalled: toolchain.adbInstalled,
  easCliInstalled: toolchain.easCliInstalled,
  lockfilePresent: fs.existsSync(path.join(root, 'package-lock.json')),
  dependenciesInstalled: fs.existsSync(path.join(root, 'node_modules', 'expo')) && fs.existsSync(path.join(root, 'node_modules', 'react-native')),
});
console.log('ACMS Android environment report');
console.log(JSON.stringify(report, null, 2));
if (!report.cloudBuildPrerequisitesDetected) process.exitCode = 1;
