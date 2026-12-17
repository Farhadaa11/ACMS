import FaceLoginResume from '@/components/face/FaceLoginResume';
import type { Step } from '@/lib/face/core';

export const dynamic = 'force-dynamic';

const STEP_VALUES: Step[] = ['TURN_LEFT', 'TURN_RIGHT', 'LOOK_UP', 'LOOK_DOWN'];

function parseSteps(raw: string | undefined): Step[] | null {
  if (!raw) return null;
  try {
    const j = JSON.parse(raw);
    if (!Array.isArray(j) || j.length !== 4 || !j.every((s) => STEP_VALUES.includes(s as Step))) return null;
    return j as Step[];
  } catch { return null; }
}

/** ادامهٔ تأیید چهرهٔ ورود موبایل در وب (challengeId از اپ می‌آید؛ مراحل همان چالش سرور را کامل می‌کنند). */
export default async function FaceLoginPage({ searchParams }: { searchParams: Promise<{ challengeId?: string; steps?: string; voiceCode?: string; expiresAt?: string }> }) {
  const q = await searchParams;
  const steps = parseSteps(q.steps);
  const session = q.challengeId && steps
    ? { challengeId: q.challengeId, steps, voiceCode: q.voiceCode, expiresAt: q.expiresAt }
    : null;
  return (
    <main className="formPage">
      <div className="formShell" style={{ maxWidth: 850, margin: '35px auto' }}>
        <h2>تأیید چهرهٔ زنده</h2>
        <FaceLoginResume session={session} />
      </div>
    </main>
  );
}
