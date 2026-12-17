'use client';
import StaffReportsPanel from '@/components/admin/StaffReportsPanel';

/** صفحهٔ گزارش‌ها و دسترسی کارکنان؛ اختیار واقعی روی سرور است (همان دامنهٔ پرونده‌ها). */
export default function AdminReportsPage() {
  return (
    <main style={{ maxWidth: 1200, margin: '0 auto', padding: 16 }}>
      <h1>گزارش‌ها و دسترسی کارکنان</h1>
      <p><a href="/dashboard">بازگشت به داشبورد</a> · <a href="/admin/services">کنترل دسترس‌پذیری خدمات (مدیر کل)</a></p>
      <StaffReportsPanel />
    </main>
  );
}
