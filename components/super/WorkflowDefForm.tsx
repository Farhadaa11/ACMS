'use client';
import { useEffect, useState } from 'react';
import { PERMISSIONS } from '@/lib/rbac-core';
import { REQUEST_STATUSES } from '@/lib/request-status';
import { APPROVER_ROLES, buildSteps, emptyStep, explainDetail, type StepRow } from '@/lib/workflow-form-core';
import { api, useMsg } from './ui';

/**
 * فرم ساخت تعریف جدید گردش‌کار و ویرایش پیش‌نویس (POST /api/admin/workflows: kind=create | replace-draft).
 * اعتبارسنجی اینجا فقط برای تجربهٔ کاربر است؛ سرور همان قواعد (و مجوز/دامنه) را دوباره و قطعی بررسی می‌کند.
 * نسخهٔ منتشرشده هرگز با این فرم ویرایش نمی‌شود (سرور VERSION_IMMUTABLE برمی‌گرداند).
 */
export default function WorkflowDefForm({ mode, versionId, initialSteps, isSuper, onDone, onCancel }: { mode: 'create' | 'edit'; versionId?: string; initialSteps?: any[]; isSuper: boolean; onDone: () => void; onCancel: () => void }) {
  const m = useMsg();
  const [code, setCode] = useState(''); const [name, setName] = useState(''); const [serviceCode, setServiceCode] = useState(''); const [consulateId, setConsulateId] = useState('');
  const [branches, setBranches] = useState<any[]>([]); const [busy, setBusy] = useState(false); const [errs, setErrs] = useState<string[]>([]);
  const [rows, setRows] = useState<StepRow[]>(() => initialSteps?.length ? initialSteps.map((s: any): StepRow => ({ code: s.code, name: s.name, requiredPermission: s.requiredPermission, approverRole: s.approverRole ?? '', requireDistinctApprover: s.requireDistinctApprover !== false, slaHours: s.slaHours ? String(s.slaHours) : '', mapsToStatus: s.mapsToStatus ?? '' })) : [emptyStep(1)]);
  useEffect(() => { if (mode === 'create' && isSuper) api('/api/admin/branches').then(r => { if (r.ok && Array.isArray(r.d)) setBranches(r.d); }); }, [mode, isSuper]);

  const set = (i: number, p: Partial<StepRow>) => setRows(rs => rs.map((r, j) => j === i ? { ...r, ...p } : r));
  const move = (i: number, d: -1 | 1) => setRows(rs => { const j = i + d; if (j < 0 || j >= rs.length) return rs; const c = [...rs];[c[i], c[j]] = [c[j], c[i]]; return c; });

  async function submit() {
    m.clear();
    const e: string[] = [];
    if (mode === 'create') {
      if (!/^[A-Z0-9_-]{3,40}$/.test(code.trim())) e.push('کد گردش‌کار باید ۳ تا ۴۰ حرف بزرگ انگلیسی/عدد/خط تیره/زیرخط باشد.');
      if (name.trim().length < 2) e.push('نام گردش‌کار حداقل ۲ نویسه است.');
      if (serviceCode.trim().length > 40) e.push('کد خدمت حداکثر ۴۰ نویسه است.');
    }
    const b = buildSteps(rows); e.push(...b.errors);
    setErrs(e); if (e.length) return;
    setBusy(true);
    const body = mode === 'create'
      ? { kind: 'create', code: code.trim(), name: name.trim(), serviceCode: serviceCode.trim() || null, consulateId: isSuper ? (consulateId || null) : null, steps: b.steps }
      : { kind: 'replace-draft', versionId, steps: b.steps };
    const r = await api('/api/admin/workflows', 'POST', body);
    setBusy(false);
    if (r.ok) { m.ok(mode === 'create' ? 'تعریف جدید به‌صورت پیش‌نویس ثبت شد.' : 'پیش‌نویس به‌روز شد.'); onDone(); }
    else m.err((r.d?.error || 'ذخیره نشد.') + (r.d?.detail ? ' — ' + explainDetail(r.d.detail) : ''));
  }

  return <div className="adminPanel" role="form" aria-label={mode === 'create' ? 'ساخت گردش‌کار' : 'ویرایش پیش‌نویس'}>
    <div className="panelHead"><h3>{mode === 'create' ? 'ساخت تعریف جدید گردش‌کار' : 'ویرایش پیش‌نویس'}</h3></div>
    {m.node}
    {errs.length > 0 && <ul className="errorBox" role="alert">{errs.map((x, i) => <li key={i}>{x}</li>)}</ul>}
    {mode === 'create' && <div className="twoFields">
      <label>کد گردش‌کار<input dir="ltr" value={code} maxLength={40} placeholder="PASSPORT-STD" onChange={e => setCode(e.target.value.toUpperCase())} /></label>
      <label>نام<input value={name} maxLength={120} onChange={e => setName(e.target.value)} /></label>
      <label>کد خدمت (اختیاری)<input dir="ltr" value={serviceCode} maxLength={40} onChange={e => setServiceCode(e.target.value)} /></label>
      {isSuper ? <label>شعبه<select value={consulateId} onChange={e => setConsulateId(e.target.value)}><option value="">همهٔ شعب</option>{branches.map((b: any) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
        : <p className="spHint">این گردش‌کار برای شعبهٔ شما ثبت می‌شود.</p>}
    </div>}
    <h4 style={{ margin: '12px 0 6px' }}>گام‌ها (به ترتیب اجرا)</h4>
    {rows.map((r, i) => <fieldset key={i} style={{ border: '1px solid #e6ebf2', borderRadius: 10, padding: 10, marginBottom: 8 }}>
      <legend>گام {i + 1}</legend>
      <div className="twoFields">
        <label>کد گام<input dir="ltr" value={r.code} maxLength={40} onChange={e => set(i, { code: e.target.value.toUpperCase() })} /></label>
        <label>نام گام<input value={r.name} maxLength={120} onChange={e => set(i, { name: e.target.value })} /></label>
        <label>مجوز لازم<select dir="ltr" value={r.requiredPermission} onChange={e => set(i, { requiredPermission: e.target.value })}>{PERMISSIONS.map(p => <option key={p} value={p}>{p}</option>)}</select></label>
        <label>نقش تأییدکننده (اختیاری)<select dir="ltr" value={r.approverRole} onChange={e => set(i, { approverRole: e.target.value })}><option value="">هر نقشِ دارای مجوز</option>{APPROVER_ROLES.map(x => <option key={x} value={x}>{x}</option>)}</select></label>
        <label>وضعیت پرونده پس از تأیید (اختیاری)<select dir="ltr" value={r.mapsToStatus} onChange={e => set(i, { mapsToStatus: e.target.value })}><option value="">بدون تغییر وضعیت</option>{REQUEST_STATUSES.filter(x => !['ARCHIVED','ISSUED','READY_FOR_PICKUP','COMPLETED'].includes(x)).map(x => <option key={x} value={x}>{x}</option>)}</select></label>
        <label>مهلت (ساعت کاری، اختیاری)<input dir="ltr" inputMode="numeric" value={r.slaHours} onChange={e => set(i, { slaHours: e.target.value.replace(/[^\d]/g, '') })} /></label>
      </div>
      <label style={{ display: 'block', margin: '6px 0' }}><input type="checkbox" checked={r.requireDistinctApprover} onChange={e => set(i, { requireDistinctApprover: e.target.checked })} /> تأییدکننده باید با تأییدکنندگان گام‌های قبل متفاوت باشد</label>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <button type="button" disabled={i === 0 || busy} onClick={() => move(i, -1)} aria-label={`انتقال گام ${i + 1} به بالا`}>↑</button>
        <button type="button" disabled={i === rows.length - 1 || busy} onClick={() => move(i, 1)} aria-label={`انتقال گام ${i + 1} به پایین`}>↓</button>
        <button type="button" disabled={rows.length === 1 || busy} onClick={() => setRows(rs => rs.filter((_, j) => j !== i))}>حذف گام</button>
      </div>
    </fieldset>)}
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
      <button type="button" disabled={busy || rows.length >= 50} onClick={() => setRows(rs => [...rs, emptyStep(rs.length + 1)])}>افزودن گام</button>
      <button type="button" className="btn primary" disabled={busy} onClick={submit}>{busy ? 'در حال ذخیره…' : mode === 'create' ? 'ثبت پیش‌نویس' : 'ذخیرهٔ تغییرات'}</button>
      <button type="button" disabled={busy} onClick={onCancel}>انصراف</button>
    </div>
    <p className="spHint">وضعیت‌های بایگانی، صدور و تحویل نهایی از مسیرهای اختصاصی دارای رکورد و تأیید دومرحله‌ای ثبت می‌شوند و در این گردش‌کار عمومی قابل انتخاب نیستند. نسخهٔ پیش‌نویس فقط پس از انتشار برای پرونده‌های جدید اجرا می‌شود و بعد از انتشار قابل ویرایش نیست.</p>
  </div>;
}
