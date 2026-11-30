import * as ScreenCapture from 'expo-screen-capture';
/** Enable screenshot prevention for screens displaying sensitive identity or payment content. */
export async function protectSensitiveScreen(): Promise<void> {
  await ScreenCapture.preventScreenCaptureAsync();
}
/** Always call on screen exit/unmount to restore capture behavior. */
export async function unprotectSensitiveScreen(): Promise<void> {
  await ScreenCapture.allowScreenCaptureAsync();
}
