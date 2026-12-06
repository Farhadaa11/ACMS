'use client';

import Image from 'next/image';
import Link from 'next/link';
import {useCallback, useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {Apple, ArrowDownToLine, Bot, CheckCircle2, FileText, Globe2, LoaderCircle, Plane, Smartphone, X} from 'lucide-react';
import {useI18n} from '@/components/i18n/I18nProvider';
import type {Lang} from '@/lib/i18n/config';

type InstallPrompt = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{outcome: 'accepted' | 'dismissed'}>;
};

type ApkState = 'loading' | 'available' | 'unavailable' | 'error';

const APK_URL = '/downloads/acms-android.apk';
export const APP_DOWNLOAD_MODAL_EVENT = 'acms:open-app-download';

const COPY: Record<Lang, {
  badge: string;
  logoAlt: string;
  title: string;
  description: string;
  close: string;
  android: string;
  androidDescription: string;
  loading: string;
  unavailable: string;
  error: string;
  retry: string;
  download: string;
  pwaInstall: string;
  pwaAndroidHelp: string;
  pwaIosHelp: string;
  pwaAccepted: string;
  pwaDismissed: string;
  pwaError: string;
  web: string;
  webDescription: string;
  webAddress: string;
  webAction: string;
  available: string;
  guideHeading: string;
  androidGuideTitle: string;
  iosStepsTitle: string;
  ios: string;
  iosDescription: string;
  iosSteps: string;
  previewLabel: string;
  previewTitle: string;
  previewWelcome: string;
  previewServices: string;
  previewPassport: string;
  previewDocuments: string;
  previewTracking: string;
  previewTabHome: string;
  previewTabCases: string;
  previewTabProfile: string;
}> = {
  fa: {
    badge: 'ACMS MOBILE',
    logoAlt: 'نشان رسمی ACMS',
    title: 'اپلیکیشن رسمی خدمات کنسولی ACMS',
    description: 'از خدمات کنسولی ACMS در موبایل استفاده کنید و درخواست‌ها و پرونده‌های خود را آسان‌تر پیگیری نمایید.',
    close: 'بستن پنجره',
    android: 'اپلیکیشن اندروید (APK)',
    androidDescription: 'فایل نصب رسمی اندروید فقط پس از انتشار از همین بخش در دسترس خواهد بود.',
    loading: 'در حال بررسی دسترسی به فایل نصب…',
    unavailable: 'فایل نصب اپلیکیشن هنوز منتشر نشده است.',
    error: 'بررسی دسترسی به فایل نصب انجام نشد. اتصال خود را بررسی کنید.',
    retry: 'تلاش دوباره',
    download: 'دانلود اپلیکیشن اندروید',
    pwaInstall: 'نصب نسخهٔ وب روی گوشی',
    pwaAndroidHelp: 'در مرورگر، منوی سه‌نقطه را باز کنید و "نصب برنامه" یا "افزودن به صفحه اصلی" را انتخاب کنید.',
    pwaIosHelp: 'در Safari روی Share بزنید و سپس «Add to Home Screen» را انتخاب کنید.',
    pwaAccepted: 'درخواست نصب ارسال شد.',
    pwaDismissed: 'نصب لغو شد؛ هر زمان خواستید دوباره اقدام کنید.',
    pwaError: 'امکان شروع نصب فراهم نشد. راهنمای مرورگر را دنبال کنید.',
    web: 'نسخه وب ACMS',
    webDescription: 'همین حالا از طریق مرورگر به سامانه خدمات کنسولی دسترسی پیدا کنید.',
    webAddress: 'نشانی سامانه',
    webAction: 'ورود به نسخهٔ وب',
    available: 'فایل نصب رسمی در دسترس است.',
    guideHeading: 'راهنمای نصب',
    androidGuideTitle: 'نصب روی اندروید',
    iosStepsTitle: 'مراحل نصب',
    ios: 'نصب روی iPhone و iPad',
    iosDescription: 'نسخهٔ وب را از طریق Safari به صفحهٔ اصلی دستگاه اضافه کنید.',
    iosSteps: 'Safari → Share → Add to Home Screen',
    previewLabel: 'پیش‌نمایش رابط خدمات کنسولی ACMS',
    previewTitle: 'خدمات کنسولی',
    previewWelcome: 'خوش آمدید به سامانه ACMS',
    previewServices: 'خدمات پرکاربرد',
    previewPassport: 'پاسپورت',
    previewDocuments: 'تصدیق اسناد',
    previewTracking: 'پیگیری پرونده',
    previewTabHome: 'خانه',
    previewTabCases: 'پرونده‌ها',
    previewTabProfile: 'حساب',
  },
  ps: {
    badge: 'ACMS MOBILE',
    logoAlt: 'د ACMS رسمي نښان',
    title: 'د ACMS رسمي قونسلي خدمتونو اپلېکېشن',
    description: 'د موبایل له لارې د ACMS قونسلي خدمتونه وکاروئ او خپلې غوښتنې او دوسیې په اسانۍ تعقیب کړئ.',
    close: 'کړکۍ بنده کړئ',
    android: 'د اندروېډ اپلېکېشن (APK)',
    androidDescription: 'د اندروېډ رسمي نصب فایل به یوازې له خپرېدو وروسته له همدې برخې ترلاسه شي.',
    loading: 'د نصب فایل د لاسرسي کتنه…',
    unavailable: 'د اپلېکېشن د نصب فایل لا نه دی خپور شوی.',
    error: 'د نصب فایل ته لاسرسی ونه کتل شو. خپل اتصال وګورئ.',
    retry: 'بیا هڅه',
    download: 'د اندروېډ اپلېکېشن ترلاسه کول',
    pwaInstall: 'په موبایل کې د وېب نسخه نصب کړئ',
    pwaAndroidHelp: 'د براوزر درې‌ټکي مینو پرانیزئ او «Install app» یا «Add to Home screen» وټاکئ.',
    pwaIosHelp: 'په Safari کې Share کېکاږئ او «Add to Home Screen» وټاکئ.',
    pwaAccepted: 'د نصب غوښتنه ولېږل شوه.',
    pwaDismissed: 'نصب لغوه شو؛ هر وخت بیا هڅه کولی شئ.',
    pwaError: 'نصب پیل نه شو. د براوزر لارښوونې تعقیب کړئ.',
    web: 'د ACMS وېب نسخه',
    webDescription: 'همدا اوس د براوزر له لارې د قونسلي خدمتونو سیسټم وکاروئ.',
    webAddress: 'د سیسټم پته',
    webAction: 'وېب نسخې ته ننوتل',
    available: 'د نصب رسمي فایل شتون لري.',
    guideHeading: 'د نصب لارښود',
    androidGuideTitle: 'په اندروېډ کې نصب',
    iosStepsTitle: 'د نصب پړاوونه',
    ios: 'په iPhone او iPad کې نصب',
    iosDescription: 'د Safari له لارې د وېب نسخه د خپل وسیله کور پاڼې ته ورزیاته کړئ.',
    iosSteps: 'Safari → Share → Add to Home Screen',
    previewLabel: 'د ACMS قونسلي خدمتونو د مخکتنې انځور',
    previewTitle: 'قونسلي خدمتونه',
    previewWelcome: 'د ACMS سیسټم ته ښه راغلاست',
    previewServices: 'ډېر کارېدونکي خدمتونه',
    previewPassport: 'پاسپورټ',
    previewDocuments: 'د اسنادو تصدیق',
    previewTracking: 'د دوسیې تعقیب',
    previewTabHome: 'کور',
    previewTabCases: 'دوسیه',
    previewTabProfile: 'حساب',
  },
  en: {
    badge: 'ACMS MOBILE',
    logoAlt: 'Official ACMS emblem',
    title: 'Official ACMS Consular Services App',
    description: 'Access ACMS consular services on your phone and follow your applications and cases more easily.',
    close: 'Close dialog',
    android: 'Android app (APK)',
    androidDescription: 'The official Android installer will be available here only after it is released.',
    loading: 'Checking APK availability…',
    unavailable: 'The app installer has not been released yet.',
    error: 'Could not check the installer. Check your connection and try again.',
    retry: 'Try again',
    download: 'Download Android app',
    pwaInstall: 'Install the web app',
    pwaAndroidHelp: 'Open your browser menu and select “Install app” or “Add to Home screen”.',
    pwaIosHelp: 'In Safari, tap Share, then choose “Add to Home Screen”.',
    pwaAccepted: 'The install request was sent.',
    pwaDismissed: 'Installation was cancelled. You can try again anytime.',
    pwaError: 'Installation could not be started. Follow your browser instructions.',
    web: 'ACMS web app',
    webDescription: 'Open the consular services portal in your browser.',
    webAddress: 'Portal address',
    webAction: 'Open web app',
    available: 'The official installer is available.',
    guideHeading: 'Installation guide',
    androidGuideTitle: 'Install on Android',
    iosStepsTitle: 'Installation steps',
    ios: 'Install on iPhone or iPad',
    iosDescription: 'Add the web app to your device home screen using Safari.',
    iosSteps: 'Safari → Share → Add to Home Screen',
    previewLabel: 'Preview of the ACMS consular services interface',
    previewTitle: 'Consular services',
    previewWelcome: 'Welcome to ACMS',
    previewServices: 'Popular services',
    previewPassport: 'Passport',
    previewDocuments: 'Document attestation',
    previewTracking: 'Track a case',
    previewTabHome: 'Home',
    previewTabCases: 'Cases',
    previewTabProfile: 'Profile',
  },
};

export default function InstallAppSection({webAppUrl}: {webAppUrl?: string}) {
  const {lang, dir} = useI18n();
  const copy = COPY[lang];
  const [apkState, setApkState] = useState<ApkState>('loading');
  const [installPrompt, setInstallPrompt] = useState<InstallPrompt | null>(null);
  const [platform, setPlatform] = useState<'android' | 'ios' | 'other'>('other');
  const [pwaMessage, setPwaMessage] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const triggerRef = useRef<HTMLElement | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  const closeModalRef = useRef<() => void>(() => {});
  const closeTimerRef = useRef<number | null>(null);
  const isClosingRef = useRef(false);

  const checkApk = useCallback(async () => {
    setApkState('loading');
    try {
      const response = await fetch(APK_URL, {method: 'HEAD', cache: 'no-store'});
      setApkState(response.ok ? 'available' : 'unavailable');
    } catch {
      setApkState('error');
    }
  }, []);

  useEffect(() => {
    void checkApk();
    const userAgent = navigator.userAgent;
    setPlatform(/android/i.test(userAgent) ? 'android' : /iphone|ipad|ipod/i.test(userAgent) ? 'ios' : 'other');

    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPrompt);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
  }, [checkApk]);

  useEffect(() => {
    const onOpenRequest = (event: Event) => {
      const trigger = (event as CustomEvent<HTMLElement>).detail;
      if (!(trigger instanceof HTMLElement)) return;
      triggerRef.current = trigger;
      trigger.setAttribute('aria-expanded', 'true');
      if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
      isClosingRef.current = false;
      setClosing(false);
      setModalOpen(true);
    };
    window.addEventListener(APP_DOWNLOAD_MODAL_EVENT, onOpenRequest);
    return () => window.removeEventListener(APP_DOWNLOAD_MODAL_EVENT, onOpenRequest);
  }, []);

  useEffect(() => () => {
    if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
  }, []);

  useEffect(() => {
    if (!modalOpen) return;

    const body = document.body;
    const scrollY = window.scrollY;
    const trigger = triggerRef.current;
    const savedBodyStyle = {
      position: body.style.position,
      top: body.style.top,
      left: body.style.left,
      right: body.style.right,
      width: body.style.width,
      overflow: body.style.overflow,
    };

    body.style.position = 'fixed';
    body.style.top = `-${scrollY}px`;
    body.style.left = '0';
    body.style.right = '0';
    body.style.width = '100%';
    body.style.overflow = 'hidden';
    closeRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeModalRef.current();
        return;
      }
      if (event.key !== 'Tab') return;

      const focusable = Array.from(modalRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
      ) || []);
      if (focusable.length === 0) {
        event.preventDefault();
        modalRef.current?.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      Object.assign(body.style, savedBodyStyle);
      trigger?.setAttribute('aria-expanded', 'false');
      trigger?.focus({preventScroll: true});
      const root = document.documentElement;
      const previousScrollBehavior = root.style.scrollBehavior;
      root.style.scrollBehavior = 'auto';
      window.scrollTo(0, scrollY);
      root.style.scrollBehavior = previousScrollBehavior;
    };
  }, [modalOpen]);

  function closeModal() {
    if (!modalOpen || isClosingRef.current) return;
    isClosingRef.current = true;
    setClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      setModalOpen(false);
      setClosing(false);
      isClosingRef.current = false;
      closeTimerRef.current = null;
    }, 180);
  }
  closeModalRef.current = closeModal;

  async function installPwa() {
    setPwaMessage('');
    if (!installPrompt) {
      setPwaMessage(platform === 'ios' ? copy.pwaIosHelp : copy.pwaAndroidHelp);
      return;
    }

    try {
      await installPrompt.prompt();
      const result = await installPrompt.userChoice;
      setPwaMessage(result.outcome === 'accepted' ? copy.pwaAccepted : copy.pwaDismissed);
      setInstallPrompt(null);
    } catch {
      setPwaMessage(copy.pwaError);
    }
  }

  const modal = modalOpen && typeof document !== 'undefined'
    ? createPortal(
      <div
        className="acms-download-overlay"
        data-closing={closing}
        onClick={(event) => {
          if (event.target === event.currentTarget) closeModal();
        }}
      >
        <div
          ref={modalRef}
          className="acms-download-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="acms-download-title"
          aria-describedby="acms-download-description"
          tabIndex={-1}
        >
          <button ref={closeRef} type="button" className="acms-download-close" onClick={closeModal} aria-label={copy.close}>
            <X size={20} aria-hidden="true"/>
          </button>
          <div className="acms-download-layout" dir={dir}>
            <div className="acms-download-content">
              <span className="acms-download-badge"><span aria-hidden="true"/> {copy.badge}</span>
              <h2 id="acms-download-title">{copy.title}</h2>
              <p id="acms-download-description" className="acms-download-description">{copy.description}</p>

              <div className="acms-download-options" aria-label={copy.badge}>
                <div className={`acms-download-option${apkState === 'available' ? ' is-available' : ' is-disabled'}`}>
                  <span className="acms-option-icon"><Smartphone size={22} aria-hidden="true"/></span>
                  <span className="acms-option-copy">
                    <strong>{copy.android}</strong>
                    <small>{copy.androidDescription}</small>
                  </span>
                  {apkState === 'available'
                    ? <a className="acms-option-action" href={APK_URL} download aria-label={copy.download}><ArrowDownToLine size={18} aria-hidden="true"/><span>{copy.download}</span></a>
                    : <div className="acms-option-status" role={apkState === 'error' ? 'alert' : 'status'} aria-live="polite">
                      {apkState === 'loading'
                        ? <><LoaderCircle className="acms-spinner" size={18} aria-hidden="true"/><span>{copy.loading}</span></>
                        : apkState === 'unavailable'
                          ? <span>{copy.unavailable}</span>
                          : <><span>{copy.error}</span><button type="button" onClick={() => void checkApk()}>{copy.retry}</button></>}
                    </div>}
                </div>

                <div className="acms-download-option">
                  <span className="acms-option-icon"><Globe2 size={22} aria-hidden="true"/></span>
                  <span className="acms-option-copy">
                    <strong>{copy.web}</strong>
                    <small>{copy.webDescription}</small>
                  </span>
                  <Link className="acms-option-action" href="/" onClick={closeModal}>{copy.webAction}</Link>
                </div>
              </div>

              <div className="acms-download-guides">
                <div className="acms-guide-card">
                  <span className="acms-guide-icon"><Smartphone size={18} aria-hidden="true"/></span>
                  <div><strong>{copy.pwaInstall}</strong><p>{copy.pwaAndroidHelp}</p></div>
                  <button type="button" className="acms-guide-button" onClick={() => void installPwa()}>{copy.pwaInstall}</button>
                </div>
                <div className="acms-guide-card">
                  <span className="acms-guide-icon"><Apple size={18} aria-hidden="true"/></span>
                  <div><strong>{copy.ios}</strong><p>{copy.iosDescription}</p><small>{copy.iosSteps}</small></div>
                </div>
              </div>
              {pwaMessage && <p className="acms-pwa-message" role="status" aria-live="polite">{pwaMessage}</p>}
            </div>

            <div className="acms-phone-stage">
              <div className="acms-phone-glow"/>
              <div className="acms-phone" role="img" aria-label={copy.previewLabel}>
                <div className="acms-phone-screen" dir={dir}>
                  <div className="acms-phone-status"><span>9:41</span><span aria-hidden="true">● ▰ ▮</span></div>
                  <div className="acms-phone-header">
                    <Image src="/images/emblem.png" width={34} height={34} alt="" className="acms-phone-emblem"/>
                    <div><strong>ACMS</strong><small>{copy.previewTitle}</small></div>
                    <span className="acms-phone-menu" aria-hidden="true">•••</span>
                  </div>
                  <div className="acms-phone-welcome"><small>{copy.previewWelcome}</small><strong>{copy.previewTitle}</strong></div>
                  <div className="acms-phone-section-title">{copy.previewServices}</div>
                  <div className="acms-phone-services">
                    <div><span><Plane size={17} aria-hidden="true"/></span><small>{copy.previewPassport}</small></div>
                    <div><span><FileText size={17} aria-hidden="true"/></span><small>{copy.previewDocuments}</small></div>
                  </div>
                  <div className="acms-phone-case">
                    <span><CheckCircle2 size={16} aria-hidden="true"/>{copy.previewTracking}</span>
                    <i aria-hidden="true"><b/></i>
                  </div>
                  <div className="acms-phone-tabs">
                    <span><Globe2 size={15} aria-hidden="true"/>{copy.previewTabHome}</span>
                    <span><FileText size={15} aria-hidden="true"/>{copy.previewTabCases}</span>
                    <span><Smartphone size={15} aria-hidden="true"/>{copy.previewTabProfile}</span>
                  </div>
                </div>
              </div>
              <span className="acms-phone-caption">{copy.previewLabel}</span>
            </div>
          </div>
        </div>
      </div>,
      document.body,
    )
    : null;

  return (
    <>
      <section id="download-app" className="acms-app-info" style={{order: 99}} dir={dir} aria-labelledby="acms-app-info-title">
        <div className="acms-app-info-container">
          <div className="acms-app-info-heading">
            <div className="acms-app-brand">
              <Image src="/images/emblem.png" width={58} height={58} alt={copy.logoAlt}/>
              <div><strong>ACMS</strong><small>{copy.badge}</small></div>
            </div>
            <div className="acms-app-info-copy">
              <span className="acms-app-info-badge">{copy.badge}</span>
              <h2 id="acms-app-info-title">{copy.title}</h2>
              <p>{copy.description}</p>
            </div>
          </div>

          <div className="acms-app-info-grid">
            <article className="acms-app-info-card">
              <div className="acms-app-info-card-title">
                <span className="acms-app-info-icon"><Bot size={23} aria-hidden="true"/></span>
                <h3>{copy.android}</h3>
              </div>
              <p>{copy.androidDescription}</p>
              <div className={`acms-app-info-status is-${apkState}`} role={apkState === 'error' ? 'alert' : 'status'} aria-live="polite">
                {apkState === 'loading' && <LoaderCircle className="acms-spinner" size={17} aria-hidden="true"/>}
                <span>{apkState === 'available' ? copy.available : apkState === 'loading' ? copy.loading : apkState === 'error' ? copy.error : copy.unavailable}</span>
              </div>
            </article>

            <article className="acms-app-info-card">
              <div className="acms-app-info-card-title">
                <span className="acms-app-info-icon"><Globe2 size={22} aria-hidden="true"/></span>
                <h3>{copy.web}</h3>
              </div>
              <p>{copy.webDescription}</p>
              {webAppUrl && <div className="acms-app-info-address"><span>{copy.webAddress}</span><code dir="ltr">{webAppUrl}</code></div>}
            </article>
          </div>

          <div className="acms-app-guide-grid" aria-label={copy.guideHeading}>
            <article className="acms-app-guide-card">
              <span className="acms-app-guide-icon"><Smartphone size={19} aria-hidden="true"/></span>
              <div><h3>{copy.androidGuideTitle}</h3><p>{copy.pwaAndroidHelp}</p></div>
            </article>
            <article className="acms-app-guide-card">
              <span className="acms-app-guide-icon"><Apple size={19} aria-hidden="true"/></span>
              <div>
                <h3>{copy.ios}</h3>
                <p>{copy.iosDescription}</p>
                <small className="acms-app-install-steps" dir="ltr"><strong>{copy.iosStepsTitle}:</strong> {copy.iosSteps}</small>
              </div>
            </article>
          </div>
        </div>
      </section>
      {modal}
      <style jsx global>{`
        .acms-app-info {
          width: 100%;
          padding: 54px 0;
          background: linear-gradient(135deg, #f1f7fc, #e8f2fb);
        }
        .acms-app-info-container { width: min(1120px, calc(100% - 40px)); margin: 0 auto; }
        .acms-app-info-heading {
          display: grid;
          grid-template-columns: auto minmax(0, 1fr);
          gap: clamp(22px, 5vw, 58px);
          align-items: center;
          margin-bottom: 25px;
        }
        .acms-app-brand {
          display: grid;
          justify-items: center;
          gap: 5px;
          min-width: 130px;
          border: 1px solid #d8e6f3;
          border-radius: 16px;
          padding: 14px;
          background: #fff;
          box-shadow: 0 8px 24px #123b640d;
          text-align: center;
        }
        .acms-app-brand img { object-fit: contain; }
        .acms-app-brand strong { display: block; color: #092b58; font-size: 17px; letter-spacing: 1.4px; }
        .acms-app-brand small { display: block; color: #71859b; font-size: 8px; font-weight: 800; letter-spacing: 1px; }
        .acms-app-info-copy { min-width: 0; }
        .acms-app-info-badge { color: #1768ad; font-size: 10px; font-weight: 900; letter-spacing: 1.4px; }
        .acms-app-info-copy h2 { margin: 5px 0 6px; color: #092b58; font-size: clamp(22px, 3vw, 30px); font-weight: 900; line-height: 1.55; }
        .acms-app-info-copy p { margin: 0; color: #647991; font-size: 13px; line-height: 1.9; }
        .acms-app-info-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
        .acms-app-info-card {
          min-width: 0;
          border: 1px solid #d9e7f3;
          border-radius: 15px;
          padding: 20px;
          background: #fff;
          box-shadow: 0 8px 25px #0b37680b;
        }
        .acms-app-info-card-title { display: flex; align-items: center; gap: 11px; }
        .acms-app-info-icon,
        .acms-app-guide-icon {
          display: grid;
          flex: 0 0 auto;
          place-items: center;
          width: 42px;
          height: 42px;
          border-radius: 12px;
          background: #eaf4fd;
          color: #1768ad;
        }
        .acms-app-info-card h3 { margin: 0; color: #16395f; font-size: 15px; font-weight: 800; }
        .acms-app-info-card > p { margin: 12px 0; color: #75899f; font-size: 11px; line-height: 1.9; }
        .acms-app-info-status {
          display: flex;
          align-items: flex-start;
          gap: 8px;
          border: 1px solid #f0dfb8;
          border-radius: 9px;
          padding: 10px 12px;
          background: #fff9eb;
          color: #775717;
          font-size: 11px;
          line-height: 1.7;
        }
        .acms-app-info-status.is-available { border-color: #c8e5d7; background: #f0faf4; color: #216747; }
        .acms-app-info-status.is-error { border-color: #f1d0cc; background: #fff4f3; color: #9c3d36; }
        .acms-app-info-address { display: grid; gap: 5px; color: #71859b; font-size: 10px; }
        .acms-app-info-address code { direction: ltr; overflow-wrap: anywhere; color: #145d9f; font-family: inherit; font-size: 11px; text-align: start; }
        .acms-app-guide-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 13px; margin-top: 15px; }
        .acms-app-guide-card {
          display: grid;
          grid-template-columns: 38px minmax(0, 1fr);
          gap: 11px;
          align-items: start;
          border: 1px solid #dce8f3;
          border-radius: 13px;
          padding: 15px;
          background: #f9fcff;
        }
        .acms-app-guide-icon { width: 38px; height: 38px; }
        .acms-app-guide-card h3 { margin: 0; color: #204264; font-size: 12px; }
        .acms-app-guide-card p { margin: 5px 0 0; color: #73889e; font-size: 10px; line-height: 1.8; }
        .acms-app-install-steps { display: block; margin-top: 6px; color: #536f8b; font-size: 9px; line-height: 1.7; }
        .acms-app-install-steps strong { color: #174f82; }
        .acms-download-close:focus-visible,
        .acms-option-action:focus-visible,
        .acms-option-status button:focus-visible,
        .acms-guide-button:focus-visible {
          outline: 3px solid #75b8f1;
          outline-offset: 3px;
        }
        .acms-download-overlay {
          position: fixed;
          z-index: 1200;
          inset: 0;
          display: grid;
          place-items: center;
          overflow-y: auto;
          padding: 18px;
          background: rgb(4 17 36 / 72%);
          backdrop-filter: blur(5px);
          animation: acms-fade-in .18s ease-out both;
        }
        .acms-download-overlay[data-closing='true'] {
          animation: acms-fade-out .18s ease-in both;
        }
        .acms-download-dialog {
          position: relative;
          width: min(940px, 100%);
          max-height: min(820px, calc(100dvh - 36px));
          overflow-y: auto;
          border: 1px solid #dce8f4;
          border-radius: 22px;
          background: #fff;
          box-shadow: 0 28px 90px rgb(1 19 42 / 35%);
          animation: acms-dialog-in .22s cubic-bezier(.2,.8,.2,1) both;
        }
        [data-closing='true'] .acms-download-dialog {
          animation: acms-dialog-out .18s ease-in both;
        }
        .acms-download-close {
          position: absolute;
          z-index: 2;
          top: 14px;
          inset-inline-end: 14px;
          display: grid;
          width: 40px;
          height: 40px;
          place-items: center;
          border: 1px solid #dce6f0;
          border-radius: 50%;
          background: #fff;
          color: #15375e;
          cursor: pointer;
        }
        .acms-download-close:hover { background: #eff6fc; }
        .acms-download-layout {
          display: grid;
          grid-template-columns: minmax(0, 1.15fr) minmax(235px, .75fr);
          gap: clamp(20px, 4vw, 46px);
          align-items: center;
          padding: clamp(28px, 5vw, 54px);
        }
        .acms-download-content { min-width: 0; }
        .acms-download-badge {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          color: #175c9f;
          font-size: 11px;
          font-weight: 900;
          letter-spacing: 1.3px;
        }
        .acms-download-badge span {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #2b82cc;
          box-shadow: 0 0 0 5px #2b82cc18;
        }
        .acms-download-content h2 {
          margin: 14px 0 9px;
          color: #092b58;
          font-size: clamp(23px, 3vw, 32px);
          font-weight: 900;
          line-height: 1.55;
        }
        .acms-download-description {
          margin: 0 0 22px;
          color: #647991;
          font-size: 13px;
          line-height: 1.95;
        }
        .acms-download-options { display: grid; gap: 11px; }
        .acms-download-option {
          display: grid;
          grid-template-columns: 42px minmax(0, 1fr) auto;
          align-items: center;
          gap: 12px;
          min-width: 0;
          padding: 14px;
          border: 1px solid #dce8f3;
          border-radius: 14px;
          background: #fff;
          box-shadow: 0 5px 16px #0b37680b;
        }
        .acms-download-option.is-disabled { background: #f8fbfe; }
        .acms-option-icon,
        .acms-guide-icon {
          display: grid;
          flex: 0 0 auto;
          place-items: center;
          width: 42px;
          height: 42px;
          border-radius: 12px;
          background: #eaf4fd;
          color: #1768ad;
        }
        .acms-option-copy { display: grid; min-width: 0; gap: 3px; }
        .acms-option-copy strong { color: #16395f; font-size: 13px; }
        .acms-option-copy small {
          color: #7a8da2;
          font-size: 10px;
          line-height: 1.7;
        }
        .acms-option-action {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          min-height: 40px;
          border: 0;
          border-radius: 9px;
          padding: 9px 12px;
          background: #0b3768;
          color: #fff;
          font-size: 11px;
          font-weight: 800;
          text-align: center;
          text-decoration: none;
          white-space: nowrap;
          cursor: pointer;
        }
        .acms-option-action:hover { background: #0d5dbb; }
        .acms-option-status {
          display: grid;
          justify-items: start;
          gap: 5px;
          max-width: 190px;
          color: #805c16;
          font-size: 10px;
          line-height: 1.6;
        }
        .acms-option-status small { color: #985b35; }
        .acms-option-status button {
          border: 0;
          padding: 2px 0;
          background: transparent;
          color: #145d9f;
          font-size: 11px;
          font-weight: 800;
          text-decoration: underline;
          cursor: pointer;
        }
        .acms-spinner { animation: acms-spin 1s linear infinite; }
        .acms-download-guides {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 11px;
          margin-top: 13px;
        }
        .acms-guide-card {
          display: grid;
          grid-template-columns: 32px minmax(0, 1fr);
          align-content: start;
          gap: 9px;
          min-width: 0;
          padding: 12px;
          border: 1px solid #e3ecf5;
          border-radius: 12px;
          background: #f7faff;
        }
        .acms-guide-icon { width: 32px; height: 32px; border-radius: 9px; }
        .acms-guide-card strong { color: #214366; font-size: 10px; line-height: 1.6; }
        .acms-guide-card p,
        .acms-guide-card small {
          display: block;
          margin: 4px 0 0;
          color: #75899f;
          font-size: 9px;
          line-height: 1.7;
        }
        .acms-guide-button {
          grid-column: 1 / -1;
          min-height: 34px;
          border: 1px solid #b9d4eb;
          border-radius: 8px;
          padding: 6px 9px;
          background: #fff;
          color: #145d9f;
          font-size: 10px;
          font-weight: 800;
          cursor: pointer;
        }
        .acms-guide-button:hover { background: #eaf4fd; }
        .acms-pwa-message {
          margin: 12px 0 0;
          border-radius: 9px;
          padding: 10px 12px;
          background: #eaf4fd;
          color: #174f82;
          font-size: 11px;
          line-height: 1.7;
        }
        .acms-phone-stage {
          position: relative;
          display: grid;
          justify-items: center;
          align-content: center;
          min-height: 480px;
          overflow: hidden;
          border-radius: 20px;
          background: radial-gradient(ellipse at center, #dcecfb 0, #f4f8fc 62%, #fff 100%);
        }
        .acms-phone-glow {
          position: absolute;
          width: 260px;
          height: 260px;
          border-radius: 50%;
          background: #c4ddf4;
          filter: blur(35px);
          opacity: .65;
        }
        .acms-phone {
          position: relative;
          width: 218px;
          height: 430px;
          border: 7px solid #112d4c;
          border-radius: 32px;
          padding: 6px;
          background: #112d4c;
          box-shadow: 0 24px 44px #0c2e5230, inset 0 0 0 1px #ffffff50;
        }
        .acms-phone::before {
          position: absolute;
          z-index: 1;
          top: 7px;
          left: 50%;
          width: 66px;
          height: 13px;
          border-radius: 0 0 10px 10px;
          background: #112d4c;
          content: '';
          transform: translateX(-50%);
        }
        .acms-phone-screen {
          position: relative;
          display: flex;
          height: 100%;
          flex-direction: column;
          overflow: hidden;
          border-radius: 21px;
          padding: 18px 11px 10px;
          background: #f8fbff;
          color: #173a5f;
        }
        .acms-phone-status {
          display: flex;
          justify-content: space-between;
          padding: 0 3px;
          color: #425f7d;
          font-size: 7px;
          font-weight: 800;
        }
        .acms-phone-header {
          display: flex;
          align-items: center;
          gap: 7px;
          margin-top: 12px;
          border-bottom: 1px solid #e6edf5;
          padding: 0 0 9px;
        }
        .acms-phone-emblem { width: 30px; height: 30px; object-fit: contain; }
        .acms-phone-header strong,
        .acms-phone-header small { display: block; }
        .acms-phone-header strong { color: #092b58; font-size: 10px; }
        .acms-phone-header small { margin-top: 1px; color: #8092a7; font-size: 6px; }
        .acms-phone-menu { margin-inline-start: auto; color: #54708d; font-size: 12px; }
        .acms-phone-welcome {
          display: grid;
          gap: 5px;
          margin-top: 10px;
          border-radius: 11px;
          padding: 12px 10px;
          background: linear-gradient(120deg, #0b3768, #176db0);
          color: #fff;
        }
        .acms-phone-welcome small { color: #cde2f6; font-size: 6px; }
        .acms-phone-welcome strong { font-size: 10px; line-height: 1.5; }
        .acms-phone-section-title { margin: 13px 0 7px; color: #254868; font-size: 8px; font-weight: 900; }
        .acms-phone-services { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; }
        .acms-phone-services > div {
          display: grid;
          justify-items: start;
          gap: 7px;
          border: 1px solid #e4edf6;
          border-radius: 9px;
          padding: 9px 8px;
          background: #fff;
        }
        .acms-phone-services > div > span {
          display: grid;
          width: 27px;
          height: 27px;
          place-items: center;
          border-radius: 8px;
          background: #eaf4fd;
          color: #1768ad;
        }
        .acms-phone-services small { color: #4e6882; font-size: 7px; font-weight: 700; }
        .acms-phone-case {
          display: grid;
          gap: 8px;
          margin-top: 9px;
          border: 1px solid #e4edf6;
          border-radius: 9px;
          padding: 9px;
          background: #fff;
        }
        .acms-phone-case > span { display: flex; align-items: center; gap: 5px; color: #335573; font-size: 7px; }
        .acms-phone-case svg { color: #21835e; }
        .acms-phone-case i { display: block; height: 4px; overflow: hidden; border-radius: 4px; background: #e7eef5; }
        .acms-phone-case b { display: block; width: 65%; height: 100%; border-radius: inherit; background: #2587c6; }
        .acms-phone-tabs {
          display: flex;
          justify-content: space-around;
          gap: 3px;
          margin: auto -3px 0;
          border-top: 1px solid #e7eef5;
          padding-top: 7px;
        }
        .acms-phone-tabs span { display: grid; justify-items: center; gap: 3px; color: #7288a0; font-size: 6px; }
        .acms-phone-tabs span:first-child { color: #1768ad; }
        .acms-phone-caption { position: relative; margin-top: 12px; color: #617c98; font-size: 9px; text-align: center; }
        @keyframes acms-fade-in { from { opacity: 0; } to { opacity: 1; } }
        @keyframes acms-fade-out { from { opacity: 1; } to { opacity: 0; } }
        @keyframes acms-dialog-in { from { opacity: 0; transform: translateY(12px) scale(.98); } to { opacity: 1; transform: translateY(0) scale(1); } }
        @keyframes acms-dialog-out { from { opacity: 1; transform: translateY(0) scale(1); } to { opacity: 0; transform: translateY(8px) scale(.985); } }
        @keyframes acms-spin { to { transform: rotate(360deg); } }
        @media (max-width: 760px) {
          .acms-app-info { padding: 40px 0; }
          .acms-app-info-heading { grid-template-columns: minmax(0, 1fr); gap: 16px; }
          .acms-app-brand { grid-template-columns: auto auto; justify-self: start; align-items: center; text-align: start; }
          .acms-app-info-grid,
          .acms-app-guide-grid { grid-template-columns: minmax(0, 1fr); }
          .acms-download-dialog { width: min(600px, 100%); }
          .acms-download-layout { grid-template-columns: minmax(0, 1fr); gap: 18px; padding: 48px 24px 24px; }
          .acms-phone-stage { min-height: 455px; }
          .acms-phone { width: 202px; height: 400px; }
        }
        @media (max-width: 480px) {
          .acms-download-overlay { align-items: end; padding: 8px; }
          .acms-download-dialog { max-height: calc(100dvh - 16px); border-radius: 19px; }
          .acms-download-layout { gap: 15px; padding: 50px 16px 18px; }
          .acms-download-content h2 { font-size: 22px; }
          .acms-download-description { margin-bottom: 16px; font-size: 12px; }
          .acms-download-option { grid-template-columns: 36px minmax(0, 1fr); gap: 9px; padding: 11px; }
          .acms-option-icon { width: 36px; height: 36px; }
          .acms-option-action,
          .acms-option-status { grid-column: 2; justify-self: start; }
          .acms-option-action { min-height: 36px; }
          .acms-download-guides { grid-template-columns: minmax(0, 1fr); }
          .acms-phone-stage { min-height: 435px; }
          .acms-phone { width: 194px; height: 384px; }
        }
        @media (prefers-reduced-motion: reduce) {
          .acms-download-overlay,
          .acms-download-dialog { animation-duration: .01ms !important; }
          .acms-spinner { animation-duration: 1.8s; }
        }
      `}</style>
    </>
  );
}
