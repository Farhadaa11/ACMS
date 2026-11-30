'use client';
import {useEffect, useState} from 'react';

type InstallEvt = Event & {prompt: () => Promise<void>; userChoice: Promise<{outcome: string}>};
const isIos = () => typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent) && !(window as unknown as {MSStream?: unknown}).MSStream;
const isStandalone = () => typeof window !== 'undefined' && (window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as {standalone?: boolean}).standalone === true);

/** ثبت Service Worker، نمایش وضعیت اتصال، دکمهٔ نصب (Android/Chromium)، راهنمای Add to Home Screen (iPhone) و اعلان نسخهٔ جدید. */
export default function PwaClient() {
  const [online, setOnline] = useState(true);
  const [installEvt, setInstallEvt] = useState<InstallEvt | null>(null);
  const [showIos, setShowIos] = useState(false);
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    setOnline(navigator.onLine);
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    const before = (e: Event) => { e.preventDefault(); setInstallEvt(e as InstallEvt); };
    window.addEventListener('beforeinstallprompt', before);
    if (isIos() && !isStandalone() && !localStorage.getItem('acms-ios-hint-dismissed')) setShowIos(true);
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register('/sw.js', {scope: '/'}).then((reg) => {
        if (reg.waiting) setWaiting(reg.waiting);
        reg.addEventListener('updatefound', () => {
          const w = reg.installing;
          w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) setWaiting(w); });
        });
      }).catch(() => {});
      let reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloaded) { reloaded = true; window.location.reload(); } });
    }
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); window.removeEventListener('beforeinstallprompt', before); };
  }, []);

  const bar: React.CSSProperties = {position: 'fixed', insetInline: 0, zIndex: 9999, padding: '8px 12px', textAlign: 'center', fontSize: 14, color: '#fff'};
  return (
    <>
      {!online && <div role="status" style={{...bar, top: 0, background: '#9a3412'}}>اتصال اینترنت قطع است؛ تغییرات شما ثبت نمی‌شود. / You are offline — nothing is being submitted.</div>}
      {waiting && <div role="status" style={{...bar, bottom: 0, background: '#0f3d2e'}}>نسخهٔ جدید آماده است. <button style={{textDecoration: 'underline', marginInlineStart: 8}} onClick={() => waiting.postMessage({type: 'SKIP_WAITING'})}>به‌روزرسانی</button></div>}
      {installEvt && !waiting && <div style={{...bar, bottom: 0, background: '#0f3d2e'}}>نصب ACMS روی دستگاه <button style={{textDecoration: 'underline', marginInlineStart: 8}} onClick={async () => { await installEvt.prompt(); await installEvt.userChoice; setInstallEvt(null); }}>نصب</button></div>}
      {showIos && !waiting && <div style={{...bar, bottom: 0, background: '#0f3d2e'}}>در iPhone: دکمهٔ «Share» ← «Add to Home Screen» را بزنید. <button style={{textDecoration: 'underline', marginInlineStart: 8}} onClick={() => { localStorage.setItem('acms-ios-hint-dismissed', '1'); setShowIos(false); }}>بستن</button></div>}
    </>
  );
}
