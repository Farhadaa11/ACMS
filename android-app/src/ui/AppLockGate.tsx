import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { hasStoredSession, mobileLogout } from '../lib/auth/mobileAuth';
import { authenticateForLocalUnlock } from '../lib/auth/localBiometric';
import { evaluateResume } from '../lib/security/lockPolicy.mjs';
import { ACMSButton } from './ACMSButton';
import { color, type } from './theme';

/**
 * Local app lock after returning from background. This is a convenience layer over the server session:
 * long absence ⇒ server revoke + sign-out; no usable device lock ⇒ sign-out (fail closed).
 * Foreground inactivity is NOT tracked here.
 */
export function AppLockGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [locked, setLocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const backgroundedAt = useRef<number | null>(null);

  const signOut = useCallback(async () => {
    try { await mobileLogout(); } catch { /* local cleanup is attempted inside; still leave the protected area */ }
    setLocked(false);
    router.replace('/login');
  }, [router]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background' || state === 'inactive') { if (backgroundedAt.current === null) backgroundedAt.current = Date.now(); return; }
      if (state !== 'active') return;
      const at = backgroundedAt.current; backgroundedAt.current = null;
      if (at === null) return;
      void (async () => {
        if (!(await hasStoredSession().catch(() => false))) return;
        const decision = evaluateResume({ backgroundedAt: at, now: Date.now() });
        if (decision === 'LOGOUT') await signOut();
        else if (decision === 'LOCK') setLocked(true);
      })();
    });
    return () => sub.remove();
  }, [signOut]);

  const unlock = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await authenticateForLocalUnlock();
      if (r.success) setLocked(false);
      else if (r.reason === 'HARDWARE_UNAVAILABLE' || r.reason === 'NO_BIOMETRIC_ENROLLMENT') await signOut();
    } catch { /* stay locked */ } finally { setBusy(false); }
  }, [busy, signOut]);

  useEffect(() => { if (locked) void unlock(); }, [locked]); // eslint-disable-line react-hooks/exhaustive-deps

  return <View style={{ flex: 1 }}>
    <View style={{ flex: 1 }} importantForAccessibility={locked ? 'no-hide-descendants' : 'auto'} accessibilityElementsHidden={locked}>{children}</View>
    {locked ? <View style={s.overlay} accessibilityViewIsModal>
      <Text accessibilityRole="header" style={s.title}>قفل برنامه · App locked</Text>
      <Text style={s.body}>برای ادامه هویت خود را تأیید کنید. · Verify to continue.</Text>
      <ACMSButton label="باز کردن قفل · Unlock" onPress={() => void unlock()} loading={busy} />
      <ACMSButton label="خروج · Sign out" onPress={() => void signOut()} variant="secondary" />
    </View> : null}
  </View>;
}
const s = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: color.bg, alignItems: 'stretch', justifyContent: 'center', padding: 24, gap: 12 },
  title: { ...type.display, color: color.ink, textAlign: 'center' }, body: { ...type.body, color: color.inkSoft, textAlign: 'center', marginBottom: 12 },
});
