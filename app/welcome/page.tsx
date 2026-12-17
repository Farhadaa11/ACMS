'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import WelcomePage from '@/components/WelcomePage';

const WELCOME_SESSION_KEY = 'acms_welcome_done';

export default function WelcomePageRoute() {
  const router = useRouter();
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    let seen = false;
    try { seen = sessionStorage.getItem(WELCOME_SESSION_KEY) === '1'; } catch { /* storage may be unavailable */ }
    if (seen) {
      router.replace('/');
    } else {
      setInitialized(true);
    }
  }, [router]);

  if (!initialized) return null;

  return <WelcomePage onContinue={() => { try { sessionStorage.setItem(WELCOME_SESSION_KEY, '1'); } catch {}; router.push('/'); }} />;
}
