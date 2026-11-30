import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { I18nManager } from 'react-native';
import { color } from '../src/ui/theme';
import { AppLockGate } from '../src/ui/AppLockGate';
import { LanguageProvider } from '../src/lib/i18n/LanguageProvider';
I18nManager.allowRTL(true); // Dari/Pashto first; per-screen text direction is set from the selected language.
export default function RootLayout() {
  return <LanguageProvider><AppLockGate><StatusBar style="dark" /><Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.bg } }} /></AppLockGate></LanguageProvider>;
}
