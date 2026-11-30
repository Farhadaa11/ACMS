const REQUIRED_ANDROID_PERMISSIONS = ['android.permission.INTERNET'];

export function evaluateAndroidBuildReadiness({ packageJson, appConfig, easConfig, dependenciesInstalled = false, lockfilePresent = false }) {
  const errors = [];
  const warnings = [];
  const expo = appConfig?.expo;
  if (!expo || typeof expo !== 'object') errors.push('app.json: missing expo config');
  if (!expo?.android?.package || !/^[a-zA-Z][\w]*(\.[a-zA-Z][\w]*)+$/.test(expo.android.package)) errors.push('app.json: invalid Android applicationId');
  if (!expo?.scheme || !/^[a-z][a-z0-9+.-]*$/i.test(expo.scheme)) errors.push('app.json: missing or invalid deep-link scheme');
  for (const permission of REQUIRED_ANDROID_PERMISSIONS) {
    if (!expo?.android?.permissions?.includes(permission)) errors.push(`app.json: missing required permission ${permission}`);
  }
  const dependencies = packageJson?.dependencies ?? {};
  for (const name of ['expo', 'expo-router', 'react', 'react-native', 'expo-secure-store']) {
    if (!dependencies[name]) errors.push(`package.json: missing dependency ${name}`);
  }
  if (!dependenciesInstalled) errors.push('dependencies: node_modules is missing; install project dependencies before building');
  if (!lockfilePresent) warnings.push('dependencies: package-lock.json is missing; create and commit a lockfile for reproducible installs');
  const scripts = packageJson?.scripts ?? {};
  if (!scripts['build:android:preview']) errors.push('package.json: missing preview build script');
  if (!easConfig?.build?.preview || easConfig.build.preview.android?.buildType !== 'apk' || easConfig.build.preview.distribution !== 'internal') errors.push('eas.json: preview must produce internal Android APK');
  if (!easConfig?.build?.production || easConfig.build.production.android?.buildType !== 'app-bundle') errors.push('eas.json: production must produce Android app bundle');
  if (!packageJson?.scripts?.typecheck) warnings.push('TypeScript typecheck is configured but requires dependencies to be installed');
  return { ready: errors.length === 0, errors, warnings };
}
