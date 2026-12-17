'use client';
import { useEffect, useMemo, useState } from 'react';

/**
 * پنل گزارش و دسترسی کارکنان: گزارش‌های تجمیعی (با همان دامنهٔ دسترسی سرور) +
 * جست‌وجوی پرونده‌ها در محدودهٔ مجاز + خروجی CSV/Excel (ثبت‌شده در ممیزی) +
 * کپی اطلاعات مجاز، چاپ برگهٔ پرونده و تغییر مجاز دفتر کنسولی پیش از پردازش.
 */
type Office = { id: string; name: string; code: string | null; city: string; country?: string };
const STATUSES = ['SUBMITTED', 'DOCUMENTS_RECEIVED', 'UNDER_REVIEW', 'NEEDS_CORRECTION', 'DOCUMENTS_COMPLETED', 'EXPERT_APPROVED', 'MANAGER_APPROVED', 'IN_PROGRESS', 'COMPLETED', 'READY_FOR_PICKUP', 'ISSUED', 'REJECTED', 'ARCHIVED', 'DRAFT'];
const EARLY = ['DRAFT', 'SUBMITTED', 'DOCUMENTS_RECEIVED'];

export default function StaffReportsPanel() {
  const [period, setPeriod] = useState('monthly');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [serviceCode, setServiceCode] = useState('');
  const [status, setStatus] = useState('');
  const [consulateId, setConsulateId] = useState('');
  const [processingId, setProcessingId] = useState('');
  const [offices, setOffices] = useState<Office[]>([]);
  const [report, setReport] = useState<any>(null);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const [q, setQ] = useState('');
  const [sFrom, setSFrom] = useState('');
  const [sTo, setSTo] = useState('');
  const [rows, setRows] = useState<any[]>([]);
  const [newOffice, setNewOffice] = useState<Record<string, string>>({});

  useEffect(() => {
    fetch('/api/consulates').then((r) => (r.ok ? r.json() : [])).then(setOffices).catch(() => undefined);
  }, []);

  const reportParams = useMemo(() => {
    const p = new URLSearchParams({ period });
    if (period === 'custom' && from) p.set('from', from);
    if (period === 'custom' && to) p.set('to', to);
    if (serviceCode.trim()) p.set('serviceCode', serviceCode.trim());
    if (status) p.set('status', status);
    if (consulateId) p.set('consulateId', consulateId);
    if (processingId) p.set('processingConsulateId', processingId);
    return p;
  }, [period, from, to, serviceCode, status, consulateId, processingId]);

  async function loadReport() {
    setLoading(true); setErr('');
    try {
      const r = await fetch('/api/admin/reports?' + reportParams.toString(), { cache: 'no-store' });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setReport(null); setErr(j?.error || 'دریافت گزارش ناموفق بود.'); return; }
      setReport(j);
    } finally { setLoading(false); }
  }
  useEffect(() => { void loadReport(); }, []); // بارگذاری اولیه؛ بقیه با دکمهٔ «دریافت گزارش»

  async function search() {
    setErr(''); setMsg('');
    const p = new URLSearchParams();
    if (q.trim()) p.set('q', q.trim());
    if (status) p.set('status', status);
    if (serviceCode.trim()) p.set('service', serviceCode.trim());
    if (consulateId) p.set('consulateId', consulateId);
    if (processingId) p.set('processingConsulateId', processingId);
    if (sFrom) p.set('from', new Date(sFrom).toISOString());
    if (sTo) p.set('to', new Date(sTo + 'T23:59:59').toISOString());
    const r = await fetch('/api/admin/requests?' + p.toString(), { cache: 'no-store' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setRows([]); setErr(j?.error || 'جست‌وجو ناموفق بود.'); return; }
    setRows(Array.isArray(j) ? j : []);
  }

  async function changeOffice(r: any) {
    const target = newOffice[r.id];
    if (!target) { setErr('کنسولگری جدید را انتخاب کنید.'); return; }
    if (!confirm(`دفتر کنسولی پروندهٔ ${r.trackingCode} تغییر کند؟ این تغییر در ممیزی ثبت می‌شود.`)) return;
    const res = await fetch('/api/admin/requests/office', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ requestId: r.id, consulateId: target }) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) { setErr(j?.error || 'تغییر دفتر ناموفق بود.'); return; }
    setMsg(`دفتر کنسولی پروندهٔ ${r.trackingCode} به «${j.selectedConsulateName}» تغییر کرد (مرکز پردازش: ${j.processingConsulateName}).`);
    await search();
  }

  const metrics = report?.metrics ? Object.entries(report.metrics).filter(([, m]: any) => m) : [];
  const isFinanceView = rows.some((r) => r && !('formData' in r) && !('nationalId' in r) && r.service);

  return (
    <div>
      <section className="adminPanel">
        <div className="panelHead"><h3>گزارش‌های مدیریتی</h3></div>
        <p><small>گزارش‌ها دقیقاً با همان دامنهٔ دسترسی سرور پرونده‌ها محاسبه می‌شوند؛ هیچ فیلتری دامنه را گشاد نمی‌کند. خروجی و مشاهده در ممیزی ثبت می‌شود.</small></p>
        {err && <div className="errorBox" role="alert">{err}</div>}
        {msg && <p className="successMsg">{msg}</p>}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'end' }}>
          <label>بازه<select value={period} onChange={(e) => setPeriod(e.target.value)}><option value="daily">روزانه</option><option value="weekly">هفتگی</option><option value="monthly">ماهانه</option><option value="yearly">سالانه</option><option value="custom">سفارشی</option></select></label>
          {period === 'custom' && (<><label>از<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label><label>تا<input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label></>)}
          <label>کد خدمت<input value={serviceCode} onChange={(e) => setServiceCode(e.target.value)} placeholder="مثلاً PASSPORT" dir="ltr" /></label>
          <label>وضعیت<select value={status} onChange={(e) => setStatus(e.target.value)}><option value="">همه</option>{STATUSES.map((s) => <option key={s} value={s} dir="ltr">{s}</option>)}</select></label>
          <label>دفتر کنسولی<select value={consulateId} onChange={(e) => setConsulateId(e.target.value)}><option value="">همه</option>{offices.map((c) => <option key={c.id} value={c.id}>{c.name} — {c.city}</option>)}</select></label>
          <label>مرکز پردازش<select value={processingId} onChange={(e) => setProcessingId(e.target.value)}><option value="">همه</option>{offices.map((c) => <option key={c.id} value={c.id}>{c.name} — {c.city}</option>)}</select></label>
          <button type="button" className="btn primary" disabled={loading} onClick={() => void loadReport()}>{loading ? 'در حال دریافت…' : 'دریافت گزارش'}</button>
          <a className="btn" href={'/api/admin/reports?' + (() => { const p = new URLSearchParams(reportParams); p.set('format', 'csv'); return p.toString(); })()}>⬇ خروجی CSV</a>
          <a className="btn" href={'/api/admin/reports?' + (() => { const p = new URLSearchParams(reportParams); p.set('format', 'xls'); return p.toString(); })()}>⬇ خروجی Excel</a>
        </div>

        {report && (
          <>
            <div className="metricGrid" style={{ marginTop: 12 }}>
              {metrics.map(([k, m]: any) => (
                <div className="metric" key={k}><div><small dir="ltr">{k}</small><strong>{Number(m.current).toLocaleString('fa-IR')}</strong><small>قبل: {Number(m.previous).toLocaleString('fa-IR')}{m.growthPct !== null ? ` · ${m.growthPct}٪` : ''}</small></div></div>
              ))}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))', gap: 16, marginTop: 16 }}>
              <div><h4>بر اساس خدمت</h4><table className="tableWrap"><tbody>{(report.byService || []).map((s: any) => <tr key={s.code}><td dir="ltr">{s.code}</td><td>{s.count}</td></tr>)}</tbody></table></div>
              <div><h4>بر اساس دفتر کنسولی</h4><table className="tableWrap"><tbody>{(report.byCenter || []).map((c: any) => <tr key={c.id}><td>{c.name}</td><td>{c.count}</td><td>تکمیل: {c.completed}</td></tr>)}</tbody></table></div>
              <div><h4>بر اساس مرکز پردازش</h4><table className="tableWrap"><tbody>{(report.byProcessingCenter || []).map((c: any) => <tr key={c.id}><td>{c.name}</td><td>{c.count}</td><td>تکمیل: {c.completed}</td></tr>)}</tbody></table></div>
            </div>
            <p><small>مبالغ تأییدشده بر اساس ارز: {JSON.stringify(report.approvedAmountByCurrency || {})}</small></p>
          </>
        )}
      </section>

      <section className="adminPanel">
        <div className="panelHead"><h3>جست‌وجوی پرونده‌ها در محدودهٔ مجاز</h3></div>
        <p><small>جست‌وجو بر اساس شماره پرونده/نام، خدمت، وضعیت، دفتر کنسولی، مرکز پردازش و بازهٔ تاریخ — همیشه داخل دامنهٔ دسترسی سرور شما. مشاهده، چاپ و خروجی‌ها در ممیزی ثبت می‌شوند.</small></p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'end' }}>
          <label>شماره پرونده / نام<input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ACMS-…" /></label>
          <label>از تاریخ<input type="date" value={sFrom} onChange={(e) => setSFrom(e.target.value)} /></label>
          <label>تا تاریخ<input type="date" value={sTo} onChange={(e) => setSTo(e.target.value)} /></label>
          <button type="button" className="btn primary" onClick={() => void search()}>جست‌وجو</button>
        </div>
        {rows.length > 0 && <div className="tableWrap" style={{ marginTop: 12 }}><table>
          <thead><tr><th>شماره پرونده</th><th>متقاضی</th><th>خدمت</th><th>وضعیت</th><th>دفتر کنسولی انتخابی</th><th>مرکز پردازش</th><th>ایجاد</th><th>اقدام</th></tr></thead>
          <tbody>{rows.map((r: any) => (
            <tr key={r.id}>
              <td dir="ltr">{r.trackingCode}</td>
              <td>{r.applicantName || '—'}</td>
              <td>{r.service?.title || r.serviceCode || '—'}</td>
              <td dir="ltr">{r.status}</td>
              <td>{r.consulateName || '—'}{EARLY.includes(r.status) && !isFinanceView && (
                <span style={{ display: 'flex', gap: 4, marginTop: 4 }}>
                  <select value={newOffice[r.id] || ''} onChange={(e) => setNewOffice((m) => ({ ...m, [r.id]: e.target.value }))}><option value="">تغییر دفتر…</option>{offices.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
                  <button type="button" className="btn" onClick={() => void changeOffice(r)}>ثبت</button>
                </span>)}
              </td>
              <td>{r.processingConsulateName || r.assignedOffice || '—'}</td>
              <td><small>{r.createdAt ? new Date(r.createdAt).toLocaleString('fa-IR') : '—'}</small></td>
              <td style={{ whiteSpace: 'nowrap' }}>
                <button type="button" className="btn" onClick={() => { void navigator.clipboard?.writeText(`${r.trackingCode} ${r.applicantName || ''}`); setMsg('اطلاعات پرونده کپی شد.'); }}>کپی</button>{' '}
                <a className="btn" href={'/api/admin/requests/print?id=' + encodeURIComponent(r.id)} target="_blank" rel="noreferrer">چاپ برگه</a>
              </td>
            </tr>
          ))}</tbody>
        </table></div>}
        {rows.length === 0 && <p><small>پس از جست‌وجو، پرونده‌های داخل محدودهٔ دسترسی شما اینجا نمایش داده می‌شوند.</small></p>}
      </section>
    </div>
  );
}
