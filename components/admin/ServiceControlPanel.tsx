'use client';
import { useEffect, useMemo, useState } from 'react';

/**
 * پنل کنترل دسترس‌پذیری خدمات (فقط مدیر کل): فعال/غیرفعال تکی و گروهی با تأیید،
 * پیام شهروند، زمان‌بندی فعال/غیرفعال و پیکربندی پردازش متمرکز هر خدمت.
 * اختیار واقعی روی سرور است (POST /api/admin/service-control)؛ این پنل فقط رابط است.
 */
type Svc = {
  id: string; code: string; title: string; active: boolean; effectiveActive: boolean;
  reason: string; citizenMessage: string; unavailableMessage: string;
  centralized: boolean; centralConsulateId: string | null;
  activateAt: string | null; deactivateAt: string | null;
  lastChange: { action: string; at: string; by: string | null } | null;
};
type Consulate = { id: string; name: string; code: string | null; city: string; active: boolean };

const REASON_FA: Record<string, string> = {
  OK: 'فعال', INACTIVE: 'غیرفعال', NOT_YET_ACTIVE: 'زمان‌بندی‌شده (هنوز فعال نیست)', SCHEDULE_ENDED: 'زمان‌بندی پایان یافته (غیرفعال)',
};
const fmtDate = (v: string | null) => (v ? new Date(v).toLocaleString('fa-IR') : '—');
function toLocalInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
const toISO = (v: string) => (v ? new Date(v).toISOString() : null);

export default function ServiceControlPanel() {
  const [services, setServices] = useState<Svc[]>([]);
  const [consulates, setConsulates] = useState<Consulate[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [q, setQ] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [denied, setDenied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [bulkMessage, setBulkMessage] = useState('');
  const [bulkActivateAt, setBulkActivateAt] = useState('');
  const [bulkDeactivateAt, setBulkDeactivateAt] = useState('');
  const [rowMessage, setRowMessage] = useState<Record<string, string>>({});
  const [rowActivateAt, setRowActivateAt] = useState<Record<string, string>>({});
  const [rowDeactivateAt, setRowDeactivateAt] = useState<Record<string, string>>({});
  const [rowCentralized, setRowCentralized] = useState<Record<string, boolean>>({});
  const [rowCenter, setRowCenter] = useState<Record<string, string>>({});

  async function load() {
    const r = await fetch('/api/admin/service-control', { cache: 'no-store' });
    if (r.status === 403) { setDenied(true); return; }
    if (!r.ok) { setErr('دریافت فهرست خدمات ناموفق بود.'); return; }
    const j = await r.json();
    const list: Svc[] = j.services || [];
    setServices(list); setConsulates(j.consulates || []);
    setRowMessage(Object.fromEntries(list.map((s) => [s.id, s.unavailableMessage || ''])));
    setRowActivateAt(Object.fromEntries(list.map((s) => [s.id, toLocalInput(s.activateAt)])));
    setRowDeactivateAt(Object.fromEntries(list.map((s) => [s.id, toLocalInput(s.deactivateAt)])));
    setRowCentralized(Object.fromEntries(list.map((s) => [s.id, !!s.centralized])));
    setRowCenter(Object.fromEntries(list.map((s) => [s.id, s.centralConsulateId || ''])));
  }
  useEffect(() => { void load(); }, []);

  const visible = useMemo(() => services.filter((s) => !q.trim() || `${s.title} ${s.code}`.toLowerCase().includes(q.trim().toLowerCase())), [services, q]);

  async function post(body: unknown): Promise<boolean> {
    setBusy(true); setErr(''); setMsg('');
    try {
      const r = await fetch('/api/admin/service-control', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setErr(j?.error || 'عملیات ناموفق بود.'); return false; }
      setMsg('تغییرات ذخیره شد. پرونده‌های موجود تحت تأثیر قرار نگرفتند.');
      await load();
      return true;
    } finally { setBusy(false); }
  }

  async function bulkSet(active: boolean) {
    const ids = [...selected];
    if (!ids.length) { setErr('ابتدا حداقل یک خدمت را انتخاب کنید.'); return; }
    const label = active ? 'فعال' : 'غیرفعال';
    if (!confirm(`«${label}» شدن ${ids.length} خدمت تأیید می‌شود؟\nپرونده‌های ثبت‌شدهٔ قبلی حذف یا متوقف نمی‌شوند؛ فقط ثبت‌های جدید متوقف/مجاز می‌شوند.`)) return;
    await post({
      action: 'set', ids, active,
      ...(bulkMessage.trim() ? { unavailableMessage: bulkMessage.trim() } : {}),
      ...(bulkActivateAt ? { activateAt: toISO(bulkActivateAt) } : {}),
      ...(bulkDeactivateAt ? { deactivateAt: toISO(bulkDeactivateAt) } : {}),
    });
  }

  async function toggleOne(s: Svc) {
    if (!confirm(`خدمت «${s.title}» ${s.active ? 'غیرفعال' : 'فعال'} شود؟ پرونده‌های قبلی بدون تغییر می‌مانند.`)) return;
    await post({ action: 'set', ids: [s.id], active: !s.active, activateAt: s.activateAt, deactivateAt: s.deactivateAt, unavailableMessage: s.unavailableMessage || '' });
  }

  async function saveRowText(s: Svc) {
    await post({ action: 'set', ids: [s.id], active: s.active, unavailableMessage: rowMessage[s.id] ?? '', activateAt: s.activateAt, deactivateAt: s.deactivateAt });
  }
  async function saveRowSchedule(s: Svc) {
    if (!confirm(`زمان‌بندی خدمت «${s.title}» ذخیره شود؟`)) return;
    await post({ action: 'set', ids: [s.id], active: true, activateAt: toISO(rowActivateAt[s.id] || ''), deactivateAt: toISO(rowDeactivateAt[s.id] || '') });
  }
  async function saveRowRouting(s: Svc) {
    const centralized = !!rowCentralized[s.id];
    const center = rowCenter[s.id] || '';
    if (centralized && !center) { setErr('برای پردازش متمرکز، مرکز پردازش را انتخاب کنید.'); return; }
    if (!confirm(`پیکربندی مسیریابی خدمت «${s.title}» ذخیره شود؟ (پرونده‌های در حال پردازش مسیر خود را حفظ می‌کنند)`)) return;
    await post({ action: 'routing', serviceId: s.id, centralized, centralConsulateId: centralized ? center : null });
  }

  if (denied) return <section className="adminPanel"><div className="panelHead"><h3>کنترل دسترس‌پذیری خدمات</h3></div><div className="errorBox">دسترسی مجاز نیست؛ این بخش فقط برای مدیر کل سامانه است.</div></section>;

  return (
    <section className="adminPanel">
      <div className="panelHead"><h3>کنترل دسترس‌پذیری خدمات (روشن/خاموش)</h3></div>
      <p><small>غیرفعال‌کردن خدمت فقط ثبت درخواست جدید را متوقف می‌کند؛ پرونده‌های ثبت‌شده در دسترس می‌مانند و پردازش مجاز آن‌ها ادامه دارد.</small></p>
      {err && <div className="errorBox" role="alert">{err}</div>}
      {msg && <p className="successMsg">{msg}</p>}

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'end', marginBottom: 10 }}>
        <label>جست‌وجو<input value={q} onChange={(e) => setQ(e.target.value)} placeholder="نام یا کد خدمت" /></label>
        <label>پیام شهروند (اختیاری)<input value={bulkMessage} onChange={(e) => setBulkMessage(e.target.value)} placeholder="مثلاً: این خدمت موقتاً در دسترس نیست" style={{ minWidth: 260 }} /></label>
        <label>فعال‌سازی زمان‌بندی‌شده<input type="datetime-local" value={bulkActivateAt} onChange={(e) => setBulkActivateAt(e.target.value)} /></label>
        <label>غیرفعال‌سازی زمان‌بندی‌شده<input type="datetime-local" value={bulkDeactivateAt} onChange={(e) => setBulkDeactivateAt(e.target.value)} /></label>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
        <button type="button" className="btn primary" disabled={busy} onClick={() => void bulkSet(true)}>فعال‌سازی گروهی ({selected.size})</button>
        <button type="button" className="btn" disabled={busy} onClick={() => void bulkSet(false)}>غیرفعال‌سازی گروهی ({selected.size})</button>
        <button type="button" className="btn" onClick={() => setSelected(new Set(visible.map((s) => s.id)))}>انتخاب همهٔ نمایشی</button>
        <button type="button" className="btn" onClick={() => setSelected(new Set())}>حذف انتخاب</button>
      </div>

      <div className="tableWrap"><table>
        <thead><tr><th></th><th>خدمت</th><th>وضعیت مؤثر</th><th>پیام شهروند / زمان‌بندی</th><th>پردازش متمرکز</th><th>آخرین تغییر</th><th>اقدام</th></tr></thead>
        <tbody>{visible.map((s) => (
          <tr key={s.id}>
            <td><input type="checkbox" checked={selected.has(s.id)} onChange={(e) => setSelected((prev) => { const n = new Set(prev); if (e.target.checked) n.add(s.id); else n.delete(s.id); return n; })} aria-label={`انتخاب ${s.title}`} /></td>
            <td><b>{s.title}</b><br /><small dir="ltr">{s.code}</small></td>
            <td><span style={{ fontWeight: 700, color: s.effectiveActive ? '#15803d' : '#b91c1c' }}>{REASON_FA[s.reason] || s.reason}</span><br /><small>{s.citizenMessage}</small></td>
            <td>
              <input value={rowMessage[s.id] ?? ''} onChange={(e) => setRowMessage((m) => ({ ...m, [s.id]: e.target.value }))} placeholder="پیام هنگام عدم دسترس‌پذیری" style={{ minWidth: 180 }} />
              <button type="button" className="btn" disabled={busy} onClick={() => void saveRowText(s)}>ذخیره پیام</button>
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 4 }}>
                <input type="datetime-local" aria-label="فعال‌سازی زمان‌بندی‌شده" value={rowActivateAt[s.id] ?? ''} onChange={(e) => setRowActivateAt((m) => ({ ...m, [s.id]: e.target.value }))} />
                <input type="datetime-local" aria-label="غیرفعال‌سازی زمان‌بندی‌شده" value={rowDeactivateAt[s.id] ?? ''} onChange={(e) => setRowDeactivateAt((m) => ({ ...m, [s.id]: e.target.value }))} />
                <button type="button" className="btn" disabled={busy} onClick={() => void saveRowSchedule(s)}>ذخیره زمان‌بندی</button>
              </div>
              <small>فعال‌سازی: {fmtDate(s.activateAt)} · غیرفعال‌سازی: {fmtDate(s.deactivateAt)}</small>
            </td>
            <td>
              <label><input type="checkbox" checked={!!rowCentralized[s.id]} onChange={(e) => setRowCentralized((m) => ({ ...m, [s.id]: e.target.checked }))} /> پردازش متمرکز</label>
              <select value={rowCenter[s.id] ?? ''} onChange={(e) => setRowCenter((m) => ({ ...m, [s.id]: e.target.value }))} disabled={!rowCentralized[s.id]}>
                <option value="">انتخاب مرکز پردازش…</option>
                {consulates.map((c) => <option key={c.id} value={c.id}>{c.name}{c.code ? ` (${c.code})` : ''} — {c.city}</option>)}
              </select>
              <button type="button" className="btn" disabled={busy} onClick={() => void saveRowRouting(s)}>ذخیره مسیریابی</button>
              {s.centralized && <div><small>مرکز فعلی: {consulates.find((c) => c.id === s.centralConsulateId)?.name || s.centralConsulateId || '—'}</small></div>}
            </td>
            <td><small>{s.lastChange ? `${s.lastChange.by || '—'} · ${fmtDate(s.lastChange.at)}` : '—'}</small></td>
            <td><button type="button" className="btn primary" disabled={busy} onClick={() => void toggleOne(s)}>{s.active ? 'غیرفعال‌کردن' : 'فعال‌کردن'}</button></td>
          </tr>
        ))}</tbody>
      </table></div>
      {!visible.length && <p>خدمتی با این جست‌وجو یافت نشد.</p>}
    </section>
  );
}
