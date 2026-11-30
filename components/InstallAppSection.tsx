'use client';

import {useEffect, useState} from 'react';
import {Apple, Download, Smartphone, Share2, Globe2, CheckCircle2} from 'lucide-react';

type InstallPrompt = Event & {prompt: () => Promise<void>; userChoice: Promise<{outcome: 'accepted' | 'dismissed'}>};

export default function InstallAppSection() {
  const [platform, setPlatform] = useState<'android' | 'ios' | 'other'>('other');
  const [apkAvailable, setApkAvailable] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<InstallPrompt | null>(null);
  const [message, setMessage] = useState('');

  useEffect(() => {
    const ua = navigator.userAgent;
    setPlatform(/android/i.test(ua) ? 'android' : /iphone|ipad|ipod/i.test(ua) ? 'ios' : 'other');
    fetch('/downloads/acms-android.apk', {method: 'HEAD', cache: 'no-store'})
      .then((r) => setApkAvailable(r.ok))
      .catch(() => setApkAvailable(false));
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPrompt);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  async function installPwa() {
    if (!installPrompt) {
      setMessage(platform === 'ios'
        ? 'در Safari روی Share بزنید و سپس Add to Home Screen را انتخاب کنید.'
        : 'در Chrome منوی سه‌نقطه را باز کنید و Install app یا Add to Home screen را بزنید.');
      return;
    }
    await installPrompt.prompt();
    const result = await installPrompt.userChoice;
    setMessage(result.outcome === 'accepted' ? 'درخواست نصب ارسال شد.' : 'نصب لغو شد؛ هر زمان خواستید دوباره اقدام کنید.');
    setInstallPrompt(null);
  }

  const card: React.CSSProperties = {background: '#fff', border: '1px solid #dce8e2', borderRadius: 18, padding: 22, display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0};
  const button: React.CSSProperties = {display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 9, minHeight: 46, borderRadius: 10, padding: '10px 16px', background: '#0f5138', color: '#fff', fontWeight: 700, textDecoration: 'none', border: 0, cursor: 'pointer'};
  return (
    <section id="download-app" style={{padding: '64px 0', background: 'linear-gradient(135deg,#f2f8f4,#eaf2ed)'}}>
      <div className="container">
        <div className="sectionHead">
          <div><span className="eyebrow dark">ACMS MOBILE</span><h2>دریافت اپلیکیشن ACMS</h2><p>برای دسترسی سریع‌تر به خدمات کنسولی، ACMS را روی صفحهٔ اصلی گوشی خود نصب کنید.</p></div>
          <span className="sectionBadge">ANDROID · iPHONE · PWA</span>
        </div>
        <div style={{display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,280px),1fr))', gap: 18}}>
          <article style={card}>
            <div style={{display: 'flex', alignItems: 'center', gap: 10, color: '#0f5138'}}><Smartphone size={28}/><h3 style={{margin: 0, color: '#163b2b'}}>گوشی اندروید</h3></div>
            <p style={{margin: 0, lineHeight: 1.9}}>نسخهٔ اندروید ACMS با فایل APK قابل نصب خواهد بود. اگر فایل رسمی هنوز منتشر نشده باشد، می‌توانید فعلاً نسخهٔ وب‌اپ را نصب کنید.</p>
            {apkAvailable
              ? <a href="/downloads/acms-android.apk" download style={button}><Download size={18}/> دانلود اپلیکیشن اندروید (APK)</a>
              : <div role="status" style={{padding: 12, borderRadius: 10, background: '#fff7e6', color: '#805400'}}>فایل APK رسمی هنوز در بخش انتشار قرار نگرفته است.</div>}
            <button type="button" onClick={installPwa} style={{...button, background: '#e6f1eb', color: '#15543a'}}><Download size={18}/> نصب نسخه وب روی اندروید</button>
          </article>
          <article style={card}>
            <div style={{display: 'flex', alignItems: 'center', gap: 10, color: '#0f5138'}}><Apple size={28}/><h3 style={{margin: 0, color: '#163b2b'}}>گوشی آیفون و آیپد</h3></div>
            <p style={{margin: 0, lineHeight: 1.9}}>برای iPhone نیازی به دانلود APK نیست. نسخهٔ PWA را با مرورگر Safari به صفحهٔ اصلی اضافه کنید تا مانند یک اپلیکیشن باز شود.</p>
            <button type="button" onClick={installPwa} style={button}><Share2 size={18}/> راهنمای نصب روی آیفون</button>
            <small style={{lineHeight: 1.8, color: '#53665b'}}>Safari ← دکمهٔ Share ← Add to Home Screen ← Add</small>
          </article>
          <article style={card}>
            <div style={{display: 'flex', alignItems: 'center', gap: 10, color: '#0f5138'}}><Globe2 size={28}/><h3 style={{margin: 0, color: '#163b2b'}}>نسخهٔ وب</h3></div>
            <p style={{margin: 0, lineHeight: 1.9}}>بدون نصب هم می‌توانید از مرورگر وارد سامانه شوید. برای نصب PWA، سایت باید با HTTPS باز شود.</p>
            <a href="/" style={{...button, background: '#e6f1eb', color: '#15543a'}}>ورود به نسخهٔ وب ACMS</a>
            <small style={{display: 'flex', alignItems: 'center', gap: 6, color: '#53665b'}}><CheckCircle2 size={15}/> قابل استفاده در مرورگرهای سازگار</small>
          </article>
        </div>
        {message && <p role="status" aria-live="polite" style={{marginTop: 16, padding: 12, borderRadius: 10, background: '#e4f1e8', color: '#15543a'}}>{message}</p>}
      </div>
    </section>
  );
}
