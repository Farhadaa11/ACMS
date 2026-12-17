'use client';
import Link from 'next/link';
import VideoVerification from '@/components/face/VideoVerification';
import { useI18n } from '@/components/i18n/I18nProvider';

export default function VerificationVideoPage() {
  const { t } = useI18n();
  return (
    <main className="formPage">
      <div className="formTop"><Link href="/account">{t('بازگشت به حساب')}</Link><b>ویدئوی تأیید هویت</b></div>
      <div className="formShell" style={{ maxWidth: 850, margin: '35px auto' }}>
        <VideoVerification />
      </div>
    </main>
  );
}
