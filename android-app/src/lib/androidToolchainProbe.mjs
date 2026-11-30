import { spawnSync } from 'node:child_process';

const isWindows = process.platform === 'win32';
const commands = {
  java: isWindows ? 'java.exe' : 'java',
  sdkmanager: isWindows ? 'sdkmanager.bat' : 'sdkmanager',
  adb: isWindows ? 'adb.exe' : 'adb',
  eas: isWindows ? 'eas.cmd' : 'eas',
};

export function probeCommand(command, runner = spawnSync) {
  const result = runner(command, ['--version'], { encoding: 'utf8', timeout: 4000, stdio: ['ignore', 'pipe', 'pipe'] });
  return Boolean(result && !result.error && result.status === 0);
}

export function probeAndroidToolchain(runner = spawnSync, env = process.env) {
  const sdkRoot = env.ANDROID_SDK_ROOT || env.ANDROID_HOME || '';
  return {
    javaInstalled: probeCommand(commands.java, runner),
    sdkmanagerInstalled: probeCommand(commands.sdkmanager, runner),
    adbInstalled: probeCommand(commands.adb, runner),
    easCliInstalled: probeCommand(commands.eas, runner),
    androidSdkRoot: env.ANDROID_SDK_ROOT || '',
    androidHome: env.ANDROID_HOME || '',
    sdkRootDetected: Boolean(sdkRoot),
  };
}
