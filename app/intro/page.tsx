'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import WelcomeIntro from '@/components/WelcomeIntro';

const INTRO_SESSION_KEY = 'acms_intro_done';

export default function IntroPage() {
  const router = useRouter();
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    let seen = false;
    try { seen = sessionStorage.getItem(INTRO_SESSION_KEY) === '1'; } catch { /* storage may be unavailable */ }
    if (seen) {
      router.replace('/welcome');
    } else {
      setInitialized(true);
    }
  }, [router]);

  if (!initialized) return null;

  return (
    <WelcomeIntro onFinish={() => router.push('/welcome')} />
  );
}
