'use client';
import ServiceControlPanel from '@/components/admin/ServiceControlPanel';

/** صفحهٔ مستقیم کنترل دسترس‌پذیری خدمات؛ فقط مدیر کل (اعمال اختیار روی سرور). */
export default function AdminServicesPage() {
  return (
    <main style={{ maxWidth: 1200, margin: '0 auto', padding: 16 }}>
      <h1>کنترل دسترس‌پذیری خدمات</h1>
      <p><a href="/dashboard">بازگشت به داشبورد</a> · <a href="/admin/reports">گزارش‌ها و دسترسی کارکنان</a></p>
      <ServiceControlPanel />
    </main>
  );
}
