/** صفحهٔ آفلاین عمومی (پیش‌کش‌شده توسط Service Worker). هیچ داده‌ٔ کاربر یا ترجمهٔ وابسته به نشست در آن نیست. */
export const dynamic = 'force-static';
export const metadata = {title: 'آفلاین | ACMS', robots: {index: false, follow: false}};
export default function OfflinePage() {
  return (
    <main style={{minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, textAlign: 'center'}}>
      <div>
        <h1 style={{fontSize: 22, marginBottom: 12}}>اتصال اینترنت برقرار نیست</h1>
        <p style={{marginBottom: 8}}>برای استفاده از ACMS به اینترنت نیاز است. درخواست یا پرداختی که هنگام قطع اتصال انجام دهید ثبت نمی‌شود.</p>
        <p style={{marginBottom: 16, opacity: 0.8}}>No internet connection. Nothing you do while offline is submitted or saved.</p>
        {/* بارگذاری کامل صفحه عمداً لازم است (تلاش مجدد پس از قطع اتصال)، نه ناوبری کلاینتی */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/" style={{textDecoration: 'underline'}}>تلاش مجدد / Retry</a>
      </div>
    </main>
  );
}
