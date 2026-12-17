'use client';
import { useState } from 'react';
import FaceCapture, { type FaceSession } from './FaceCapture';
import { useI18n } from '@/components/i18n/I18nProvider';

/**
 * ادامهٔ چالش چهرهٔ ورود موبایل در مرورگر وب: مراحل FACE/YAW/PITCH دقیقاً با همان FaceCapture وب و همان
 * endpoint (/api/auth/face/step) ثبت می‌شود؛ سرور ترتیب و شواهد را بازتحلیل می‌کند.
 * پس از تکمیل همهٔ مرحله‌ها، مرورگر با deep-link به اپ برمی‌گردد و اپ با POST /api/mobile/auth/face-complete
 * نتیجهٔ نهایی سرور را می‌گیرد و توکن موبایل صادر می‌شود. اینجا عمداً /api/auth/face/verify (کوکی وب) صدا زده نمی‌شود،
 * چون چالش را مصرف و نشست وب صادر می‌کرد و مسیر موبایل را می‌شکست.
 */
export default function FaceLoginResume({ session }: { session: FaceSession | null }) {
  const { t } = useI18n();
  const [returned, setReturned] = useState(false);
  const [cancelled, setCancelled] = useState(false);

  if (!session || !session.challengeId || !Array.isArray(session.steps) || session.steps.length !== 4) {
    return (
      <div className="errorBox" role="alert">
        {t('پیوند تأیید چهره ناقص یا منقضی است. به اپلیکیشن برگردید و دوباره وارد شوید.')}
      </div>
    );
  }

  function done() {
    setReturned(true);
    try { window.location.href = `acms://face-verified?challengeId=${encodeURIComponent(session!.challengeId)}`; } catch { /* noop */ }
  }

  if (returned) {
    return (
      <div>
        <p className="faceOk">✓ {t('مراحل تأیید چهره کامل شد.')}</p>
        <p>{t('اگر اپلیکیشن باز نشد، به اپ برگردید؛ صدور نشست موبایل پس از بررسی سرور در اپ انجام می‌شود.')}</p>
        <a className="btn primary" href={`acms://face-verified?challengeId=${encodeURIComponent(session.challengeId)}`}>{t('بازگشت به اپلیکیشن')}</a>
      </div>
    );
  }

  return (
    <div>
      <p>{t('تأیید هویت با چهرهٔ زنده: دستورات روی صفحه را انجام دهید تا با عکس ثبت‌شدهٔ شما مقایسه شود. پس از پایان، خودکار به اپلیکیشن برمی‌گردید.')}</p>
      {cancelled && <div className="errorBox" role="alert">{t('تأیید لغو شد. به اپلیکیشن برگردید و دوباره تلاش کنید.')}</div>}
      <FaceCapture
        session={session}
        stepUrl="/api/auth/face/step"
        onDone={done}
        onCancel={() => setCancelled(true)}
      />
    </div>
  );
}
