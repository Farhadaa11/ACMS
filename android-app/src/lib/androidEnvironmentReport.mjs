const nonEmpty = (value) => typeof value === 'string' && value.trim().length > 0;

export function inspectAndroidEnvironment({ nodeVersion, npmVersion, platform, androidSdkRoot, androidHome, javaInstalled = false, sdkmanagerInstalled = false, adbInstalled = false, easCliInstalled, lockfilePresent, dependenciesInstalled }) {
  const warnings = [];
  const blockers = [];
  if (!nonEmpty(nodeVersion)) blockers.push('Node.js version could not be detected');
  if (!nonEmpty(npmVersion)) blockers.push('npm version could not be detected');
  if (!nonEmpty(platform)) blockers.push('Operating system could not be detected');
  if (!lockfilePresent) warnings.push('package-lock.json is missing; install with npm ci after generating the lockfile');
  if (!dependenciesInstalled) blockers.push('Expo and React Native dependencies are not installed');
  if (!easCliInstalled) warnings.push('EAS CLI is not installed; cloud builds require EAS CLI or npx eas');
  const sdkAvailable = nonEmpty(androidSdkRoot) || nonEmpty(androidHome);
  if (!sdkAvailable) warnings.push('Android SDK path is not configured; local Android builds may not work (EAS cloud build can still be used)');
  if (!javaInstalled) warnings.push('Java is not detected; local Android compilation requires a supported JDK');
  if (!sdkmanagerInstalled) warnings.push('sdkmanager is not detected; Android SDK packages cannot be managed from this environment');
  if (!adbInstalled) warnings.push('adb is not detected; local device discovery and installation are unavailable');
  return {
    localBuildPrerequisitesDetected: blockers.length === 0 && sdkAvailable && Boolean(javaInstalled) && Boolean(sdkmanagerInstalled) && Boolean(adbInstalled),
    cloudBuildPrerequisitesDetected: blockers.length === 0,
    nodeVersion: nodeVersion ?? null,
    npmVersion: npmVersion ?? null,
    platform: platform ?? null,
    androidSdkConfigured: sdkAvailable,
    javaInstalled: Boolean(javaInstalled),
    sdkmanagerInstalled: Boolean(sdkmanagerInstalled),
    adbInstalled: Boolean(adbInstalled),
    easCliInstalled: Boolean(easCliInstalled),
    lockfilePresent: Boolean(lockfilePresent),
    dependenciesInstalled: Boolean(dependenciesInstalled),
    blockers,
    warnings,
  };
}
