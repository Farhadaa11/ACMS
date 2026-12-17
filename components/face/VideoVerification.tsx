'use client';
import { useEffect, useRef, useState } from 'react';
import { openCamera, stopStream } from '@/lib/face/camera';
import { useI18n } from '@/components/i18n/I18nProvider';

/**
 * ضبط ویدئوی تأیید هویت وب: پنجرهٔ اجباری ۲۰ تا ۲۵ ثانیه.
 * ضبط دستی از ثانیهٔ ۲۰ قابل توقف است و در ثانیهٔ ۲۵ خودکار متوقف می‌شود.
 * مدت اعلام‌شدهٔ کلاینت هیچ‌گاه مبنای تصمیم نیست؛ سرور مدت واقعی فایل را پروب می‌کند
 * و پذیرش آپلود فقط به معنای «در انتظار بررسی» (PENDING_REVIEW) است، نه تأیید هویت.
 * دوربین فقط پس از کلیک کاربر روی «شروع ضبط» فعال می‌شود و هیچ آپلود خودکاری پیش از
 * «تأیید و ارسال» انجام نمی‌شود.
 */
type Phase = 'idle' | 'starting' | 'recording' | 'recorded' | 'uploading' | 'processing' | 'done' | 'error';
const MIN_SEC = 20, MAX_SEC = 25;
const MIME_CANDIDATES = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];

export interface VideoVerificationProps {
  onConfirmed?: () => void;
  onCancel?: () => void;
  title?: string;
}

export default function VideoVerification({ onConfirmed, onCancel, title }: VideoVerificationProps) {
  const { t } = useI18n();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startedAtRef = useRef(0);
  const [phase, setPhase] = useState<Phase>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [progress, setProgress] = useState(0);
  const [serverMsg, setServerMsg] = useState('');
  const [currentStatus, setCurrentStatus] = useState<string | null>(null);
  const [verificationState, setVerificationState] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/account/verification-video', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (j?.status) setCurrentStatus(j.status);
        if (j?.verificationState) setVerificationState(j.verificationState);
      })
      .catch(() => undefined);
    const stopTracks = () => stopStream(streamRef.current, videoRef.current);
    window.addEventListener('beforeunload', stopTracks);
    return () => {
      window.removeEventListener('beforeunload', stopTracks);
      if (timerRef.current) clearInterval(timerRef.current);
      try { recorderRef.current?.state === 'recording' && recorderRef.current.stop(); } catch { /* noop */ }
      stopStream(streamRef.current, videoRef.current);
      streamRef.current = null;
    };
  }, []);

  useEffect(() => {
    return () => { if (previewUrl) URL.revokeObjectURL(previewUrl); };
  }, [previewUrl]);

  function stopRecording() {
    try { recorderRef.current?.state === 'recording' && recorderRef.current.stop(); } catch { /* noop */ }
  }

  function stopCamera() {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
    stopStream(streamRef.current, videoRef.current);
    streamRef.current = null;
  }

  async function startCamera() {
    setErr(''); setServerMsg(''); setVerificationState(null);
    setPhase('starting');
    try {
      const v = videoRef.current;
      if (!v) throw new Error(t('دوربین در دسترس نیست.'));
      if (typeof MediaRecorder === 'undefined') throw new Error(t('مرورگر شما از ضبط ویدئو پشتیبانی نمی‌کند.'));
      const mime = MIME_CANDIDATES.find((m) => MediaRecorder.isTypeSupported(m));
      if (!mime) throw new Error(t('قالب ویدئوی قابل ضبط در این مرورگر یافت نشد.'));
      const stream = streamRef.current ?? (await openCamera(v));
      streamRef.current = stream;
      chunksRef.current = [];
      const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 1_200_000 });
      rec.ondataavailable = (e) => { if (e.data.size) chunksRef.current.push(e.data); };
      rec.onstop = () => {
        if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
        const secs = (performance.now() - startedAtRef.current) / 1000;
        setElapsed(secs);
        stopCamera();
        const out = new Blob(chunksRef.current, { type: mime.split(';')[0] });
        if (secs < MIN_SEC - 0.5 || out.size === 0) {
          setErr(t('ویدئوی شما کوتاه‌تر از ۲۰ ثانیه بود؛ دوباره ضبط کنید.'));
          setPhase('error'); setBlob(null); setPreviewUrl(null);
          return;
        }
        setBlob(out); setPreviewUrl(URL.createObjectURL(out)); setPhase('recorded');
      };
      recorderRef.current = rec;
      rec.start(250);
      startedAtRef.current = performance.now();
      setElapsed(0);
      setPhase('recording');
      timerRef.current = setInterval(() => {
        const s = (performance.now() - startedAtRef.current) / 1000;
        setElapsed(s);
        if (s >= MAX_SEC) stopRecording();
      }, 200);
    } catch (e: any) {
      stopCamera();
      setErr(e?.message || t('دوربین در دسترس نیست؛ مجوز دوربین را بررسی کنید.'));
      setPhase('error');
    }
  }

  function rerecord() {
    setBlob(null); setPreviewUrl(null); setErr(''); setProgress(0); setServerMsg(''); setElapsed(0); setVerificationState(null);
    setPhase('idle');
  }

  function cancel() {
    stopRecording();
    stopCamera();
    onCancel?.();
    setPhase('idle');
  }

  function upload() {
    if (!blob || phase === 'uploading' || phase === 'processing') return; // جلوگیری از ارسال تکراری
    setErr(''); setProgress(0); setPhase('uploading');
    const fd = new FormData();
    fd.set('video', blob, `verification.${blob.type.includes('mp4') ? 'mp4' : 'webm'}`);
    fd.set('durationSec', String(Math.min(MAX_SEC, Math.max(MIN_SEC, Math.round(elapsed)))));
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/account/verification-video');
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) setProgress(Math.round((e.loaded / e.total) * 100)); };
    xhr.onload = () => {
      setPhase('processing');
      let j: any = null;
      try { j = JSON.parse(xhr.responseText); } catch { /* noop */ }
      if (xhr.status >= 200 && xhr.status < 300) {
        setServerMsg(j?.message || t('ویدئو دریافت شد.'));
        setCurrentStatus(j?.status || 'VIDEO_RECEIVED');
        setVerificationState(j?.verificationState || 'PENDING_REVIEW');
        setProgress(100);
        setTimeout(() => setPhase('done'), 400);
      } else {
        if (j?.code === 'DURATION_TOO_SHORT') setErr(t('مدت واقعی ویدئو کمتر از ۲۰ ثانیه تشخیص داده شد؛ دوباره ضبط کنید.'));
        else if (j?.code === 'DURATION_TOO_LONG') setErr(t('مدت واقعی ویدئو بیشتر از ۲۵ ثانیه تشخیص داده شد؛ دوباره ضبط کنید.'));
        else setErr(j?.error || t('ارسال ویدئو ناموفق بود؛ دوباره تلاش کنید.'));
        setPhase('recorded');
      }
    };
    xhr.onerror = () => { setErr(t('خطای شبکه هنگام ارسال؛ اتصال را بررسی و دوباره تلاش کنید.')); setPhase('recorded'); };
    xhr.send(fd);
  }

  const whole = Math.floor(elapsed);
  const mmss = `${String(Math.floor(whole / 60)).padStart(2, '0')}:${String(whole % 60).padStart(2, '0')}`;
  const showCamera = phase === 'starting' || phase === 'recording';
  const progressPct = Math.min(100, Math.round((elapsed / MAX_SEC) * 100));
  const inSafeZone = elapsed >= MIN_SEC;

  return (
    <section className="adminPanel">
      <div className="panelHead"><h3>🎥 {t(title || 'تأیید هویت با ویدئو')}</h3></div>
      <p>{t('برای ثبت درخواست، ویدئوی ۲۰ تا ۲۵ ثانیه‌ای از چهرهٔ خود ضبط و سپس «تأیید و ارسال» را بزنید. ضبط در ثانیهٔ ۲۵ خودکار متوقف می‌شود و دکمهٔ توقف از ثانیهٔ ۲۰ فعال است. مدت واقعی ویدئو در سرور بررسی می‌شود؛ دریافت ویدئو به‌تنهایی تأیید هویت نیست و برای بررسی باقی می‌ماند.')}</p>
      {currentStatus === 'VIDEO_RECEIVED' && phase !== 'done' && <p className="faceOk">✓ {t('ویدئوی تأیید هویت شما دریافت شده است.')}</p>}
      {err && <div className="errorBox" role="alert">{err}</div>}

      <video ref={videoRef} autoPlay muted playsInline style={{ display: showCamera ? 'block' : 'none', width: '100%', maxWidth: 480, borderRadius: 10, background: '#000' }} aria-label={t('پیش‌نمایش دوربین')} />

      {phase === 'recording' && (
        <>
          <p>🔴 {t('در حال ضبط')} · <b dir="ltr">{mmss}</b> / 00:25</p>
          <div role="progressbar" aria-valuenow={progressPct} aria-valuemin={0} aria-valuemax={100} style={{ height: 10, borderRadius: 5, background: '#e5e7eb', overflow: 'hidden', maxWidth: 480 }}>
            <div style={{ height: '100%', width: `${progressPct}%`, background: inSafeZone ? '#15803d' : '#dc2626', transition: 'width .2s linear' }} />
          </div>
          <p><small>{inSafeZone ? t('اکنون می‌توانید توقف کنید؛ ضبط در ۲۵ ثانیه خودکار متوقف می‌شود.') : dirCountdown(t, whole)}</small></p>
        </>
      )}
      {phase === 'starting' && <p>{t('در حال فعال‌سازی دوربین…')}</p>}

      {(previewUrl && (phase === 'recorded' || phase === 'uploading' || phase === 'processing' || phase === 'done')) && (
        <>
          <video src={previewUrl} controls style={{ width: '100%', maxWidth: 480, borderRadius: 10, background: '#000' }} aria-label={t('پیش‌نمایش ویدئوی ضبط‌شده')} />
          <p><small>{Math.round(elapsed)}s · {(blob?.size ?? 0) > 0 ? `${((blob!.size) / 1024 / 1024).toFixed(1)} MB` : ''}</small></p>
        </>
      )}

      {phase === 'uploading' && <p>{t('در حال ارسال')}… {progress}%</p>}
      {phase === 'processing' && <p>{t('در حال بررسی ویدئو در سرور…')}</p>}
      {serverMsg && phase === 'done' && <p className="faceOk">✓ {serverMsg}</p>}
      {phase === 'done' && (
        <p>{verificationState === 'PENDING_REVIEW'
          ? t('وضعیت ویدئو: در انتظار بررسی. این به‌تنهایی تأیید هویت نیست. پس از ارسال موفق می‌توانید ادامه دهید؛ وضعیت نهایی توسط سرور و بررسی انسانی تعیین می‌شود.')
          : t('پس از ارسال موفق می‌توانید ادامه دهید؛ وضعیت نهایی توسط سرور و بررسی انسانی تعیین می‌شود.')}</p>
      )}

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {(phase === 'idle' || phase === 'error') && (
          <button type="button" className="btn primary" onClick={startCamera}>{t('شروع ضبط با دوربین')}</button>
        )}
        {phase === 'recording' && (
          <button type="button" className="btn primary" disabled={!inSafeZone} onClick={stopRecording}>{t('توقف ضبط')}</button>
        )}
        {(phase === 'recorded') && (
          <>
            <button type="button" className="btn primary" onClick={upload}>{t('تأیید و ارسال ویدئو')}</button>
            <button type="button" className="btn" onClick={rerecord}>{t('ضبط دوباره')}</button>
          </>
        )}
        {phase === 'done' && (
          <>
            {onConfirmed && <button type="button" className="btn primary" onClick={() => onConfirmed()}>{t('ادامه')}</button>}
            <button type="button" className="btn" onClick={rerecord}>{t('ضبط ویدئوی جدید')}</button>
          </>
        )}
        {onCancel && (phase === 'idle' || phase === 'recorded' || phase === 'error') && (
          <button type="button" className="btn" onClick={cancel}>{t('انصراف')}</button>
        )}
      </div>
      {phase === 'recorded' && <p><small>{t('اگر ارسال ناموفق بود، بدون ضبط دوباره می‌توانید «تأیید و ارسال ویدئو» را تکرار کنید.')}</small></p>}
    </section>
  );
}

function dirCountdown(t: (s: string) => string, whole: number): string {
  const remain = Math.max(0, MIN_SEC - whole);
  return `${t('حداقل ۲۰ ثانیه ضبط کنید')} · ${remain}s`;
}
