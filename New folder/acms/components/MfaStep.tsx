'use client';
import {useEffect, useState} from 'react';
import {useI18n} from '@/components/i18n/I18nProvider';

type Props = {
  kind: 'verify' | 'enroll';
  token: string;
  /** پاسخ مرحلهٔ بعدی ورود (چهره/ریدایرکت/...) را به صفحهٔ ورود برمی‌گرداند. */
  onDone: (body: any) => void;
  onCancel: (message?: string) => void;
};

const post = async (url: string, body: unknown) => {
  const r = await fetch(url, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(body)});
  const d = await r.json().catch(() => ({error: 'خطای شبکه.'}));
  return {ok: r.ok, status: r.status, d};
};

/** مرحلهٔ MFA هنگام ورود: وارد کردن کد (verify) یا اتصال برنامهٔ احراز هویت و دریافت کدهای بازیابی (enroll). */
export default function MfaStep({kind, token, onDone, onCancel}: Props) {
  const {t} = useI18n();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [secret, setSecret] = useState('');
  const [pending, setPending] = useState<any>(null); // پاسخ ورود تا لحظهٔ ذخیرهٔ کدهای بازیابی نگه داشته می‌شود
  const [recovery, setRecovery] = useState<string[]>([]);

  useEffect(() => {
    if (kind !== 'enroll') return;
    let alive = true;
    post('/api/auth/mfa/enroll', {action: 'start', enrollToken: token}).then(({ok, d}) => {
      if (!alive) return;
      if (ok) setSecret(d.secret);
      else setError(t(d.error));
    });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, token]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    const res = kind === 'verify'
      ? await post('/api/auth/mfa/verify', {challenge: token, code})
      : await post('/api/auth/mfa/enroll', {action: 'confirm', enrollToken: token, code});
    setBusy(false);
    if (!res.ok) {
      setError(t(res.d.error));
      setCode('');
      if (res.status === 401 || res.status === 429) onCancel(t(res.d.error));
      return;
    }
    if (kind === 'enroll' && Array.isArray(res.d.recoveryCodes)) {
      const {recoveryCodes, ...rest} = res.d;
      setRecovery(recoveryCodes);
      setPending(rest);
      return;
    }
    onDone(res.d);
  }

  if (recovery.length) {
    return (
      <div>
        <p>{t('احراز هویت دومرحله‌ای فعال شد. کدهای بازیابی زیر را همین حالا در جای امن ذخیره کنید؛ هر کد فقط یک‌بار کار می‌کند و دیگر نمایش داده نمی‌شود.')}</p>
        <ul dir="ltr" style={{listStyle: 'none', padding: 0, fontFamily: 'monospace', columns: 2}}>
          {recovery.map((c) => <li key={c}>{c}</li>)}
        </ul>
        <button className="btn primary" onClick={() => onDone(pending)}>{t('کدها را ذخیره کردم؛ ادامه')}</button>
      </div>
    );
  }

  return (
    <form onSubmit={submit}>
      {kind === 'enroll' ? (
        <>
          <p>{t('مدیر سامانه احراز هویت دومرحله‌ای را برای کارکنان اجباری کرده است. در برنامهٔ احراز هویت خود (مثل Google Authenticator) یک حساب جدید با کلید زیر بسازید و کد ۶ رقمی آن را وارد کنید.')}</p>
          {secret && <p dir="ltr" style={{fontFamily: 'monospace', wordBreak: 'break-all'}}>{secret.match(/.{1,4}/g)?.join(' ')}</p>}
        </>
      ) : (
        <p>{t('کد ۶ رقمی برنامهٔ احراز هویت خود را وارد کنید. اگر دستگاه خود را ندارید، یکی از کدهای بازیابی را بنویسید.')}</p>
      )}
      <label>
        {t('کد احراز هویت')}
        <input value={code} onChange={(e) => setCode(e.target.value)} inputMode="text" autoComplete="one-time-code" dir="ltr" maxLength={16} required autoFocus />
      </label>
      {error && <div className="errorBox">{error}</div>}
      <button className="btn primary" disabled={busy || (kind === 'enroll' && !secret)}>{t('تأیید و ادامه')}</button>
    </form>
  );
}
