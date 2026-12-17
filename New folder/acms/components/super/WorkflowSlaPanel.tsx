'use client';
import {useCallback,useEffect,useState} from 'react';
import {api,dt,Loading,Empty,Table,useMsg} from './ui';
import WorkflowDefForm from './WorkflowDefForm';

/** پنل گردش‌کار، تخصیص و SLA — فقط به routeهای واقعی وصل است؛ هر اقدام سمت سرور مجوز و دامنهٔ دید را دوباره بررسی می‌کند. */
const ACTIONS:{k:'APPROVE'|'REJECT'|'RETURN';t:string;needReason:boolean}[]=[{k:'APPROVE',t:'تأیید مرحله',needReason:false},{k:'RETURN',t:'بازگشت',needReason:true},{k:'REJECT',t:'رد',needReason:true}];
const newKey=()=>'ui-'+(globalThis.crypto?.randomUUID?.()??Math.random().toString(36).slice(2)+Date.now());
const REJECT:Record<string,string>={INACTIVE:'غیرفعال',ROLE:'نقش مجاز نیست',BRANCH:'شعبهٔ دیگر',DEPARTMENT:'بخش دیگر',SKILL:'فاقد تخصص لازم',CAPACITY:'ظرفیت پر'};
const local=(d:Date)=>new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);

function RequestRow({row,perms,onDone}:{row:any;perms:string[];onDone:()=>void}){
 const [open,setOpen]=useState(false);const [hist,setHist]=useState<any[]|null>(null);const [reason,setReason]=useState('');const [due,setDue]=useState(local(new Date(Date.now()+864e5)));const [busy,setBusy]=useState(false);const [elig,setElig]=useState<any>(null);const [pick,setPick]=useState('');const [over,setOver]=useState(false);const [skill,setSkill]=useState('');const m=useMsg();
 const load=useCallback(async()=>{const r=await api(`/api/admin/requests/${row.requestId}/workflow`);setHist(r.ok?r.d:[]);if(!r.ok)m.err(r.d?.error||'بارگذاری نشد.')},[row.requestId]);
 useEffect(()=>{if(open&&!hist)load()},[open]);
 async function act(action:string,needReason:boolean){if(needReason&&reason.trim().length<3){m.err('ثبت دلیل (حداقل ۳ حرف) الزامی است.');return}
  if(!confirm('اقدام ثبت شود؟'))return;setBusy(true);const r=await api(`/api/admin/requests/${row.requestId}/workflow`,'POST',{kind:'action',action,reason:reason.trim()||undefined,idempotencyKey:newKey()});setBusy(false);
  if(r.ok){m.ok('اقدام ثبت شد.');setReason('');await load();onDone()}else m.err(r.d?.error||'انجام نشد.')}
 async function assign(){if(reason.trim().length<3){m.err('برای تخصیص، دلیل (حداقل ۳ حرف) الزامی است.');return}setBusy(true);const r=await api(`/api/admin/requests/${row.requestId}/assign`,'POST',{mode:'AUTO',reason:reason.trim()});setBusy(false);r.ok?(m.ok('تخصیص خودکار انجام شد.'),onDone()):m.err(r.d?.error||'تخصیص انجام نشد.')}
 async function loadElig(){setBusy(true);const q=skill.trim()?`?skill=${encodeURIComponent(skill.trim())}`:'';const r=await api(`/api/admin/requests/${row.requestId}/eligible${q}`);setBusy(false);if(r.ok){setElig(r.d);setPick('');setOver(false)}else{setElig(null);m.err(r.d?.error||'فهرست کارمندان بارگذاری نشد.')}}
 async function assignManual(){if(!pick){m.err('یک کارمند را انتخاب کنید.');return}if(reason.trim().length<3){m.err('برای تخصیص، دلیل (حداقل ۳ حرف) الزامی است.');return}if(!confirm('مسئول پرونده تغییر کند؟'))return;setBusy(true);const r=await api(`/api/admin/requests/${row.requestId}/assign`,'POST',{mode:'MANUAL',assigneeId:pick,reason:reason.trim(),skill:skill.trim()||undefined,overrideCapacity:over||undefined});setBusy(false);if(r.ok){m.ok('تخصیص دستی انجام شد.');setElig(null);setReason('');onDone()}else{m.err(r.d?.error||'تخصیص انجام نشد.');if(r.status===409||r.status===422)loadElig()}}
 async function extend(){if(reason.trim().length<5){m.err('دلیل تمدید حداقل ۵ حرف است.');return}const d=new Date(due);if(isNaN(+d)||d<=new Date()){m.err('مهلت جدید باید در آینده باشد.');return}setBusy(true);const r=await api('/api/admin/sla/extend','POST',{requestId:row.requestId,newDueAt:d.toISOString(),reason:reason.trim()});setBusy(false);r.ok?(m.ok('مهلت تمدید شد.'),onDone()):m.err(r.d?.error||'تمدید انجام نشد.')}
 return <><tr><td dir="ltr">{row.request?.trackingCode}</td><td>{row.request?.status}</td><td>{row.currentStepOrder}</td><td>{dt(row.stepDueAt)}</td><td><button onClick={()=>setOpen(!open)} aria-expanded={open}>{open?'بستن':'اقدام و تاریخچه'}</button></td></tr>
 {open&&<tr><td colSpan={5} style={{whiteSpace:'normal'}}>{m.node}
  <label style={{display:'block',marginBottom:8}}>دلیل / توضیح<input value={reason} maxLength={300} onChange={e=>setReason(e.target.value)} style={{width:'100%'}}/></label>
  <div style={{display:'flex',gap:6,flexWrap:'wrap',marginBottom:8}}>
   {ACTIONS.map(a=><button key={a.k} disabled={busy} onClick={()=>act(a.k,a.needReason)}>{a.t}</button>)}
   {perms.includes('case.assign')&&<><button disabled={busy} onClick={assign}>تخصیص خودکار</button><button disabled={busy} onClick={loadElig} aria-expanded={!!elig}>تخصیص دستی</button></>}
   {perms.includes('sla.extend')&&<><input type="datetime-local" value={due} onChange={e=>setDue(e.target.value)} aria-label="مهلت جدید"/><button disabled={busy} onClick={extend}>تمدید مهلت</button></>}
  </div>
  {elig&&<div role="group" aria-label="تخصیص دستی" style={{border:'1px solid #e6ebf2',borderRadius:10,padding:10,marginBottom:8}}>
   <label style={{display:'block',marginBottom:6}}>تخصص لازم (اختیاری)<input dir="ltr" value={skill} maxLength={40} onChange={e=>setSkill(e.target.value)} style={{marginInlineStart:6}}/> <button type="button" disabled={busy} onClick={loadElig}>اعمال فیلتر</button></label>
   {elig.rows.length===0?<Empty t="کارمند قابل تخصیصی در این محدوده وجود ندارد."/>:<label style={{display:'block'}}>کارمند
    <select value={pick} onChange={e=>setPick(e.target.value)} style={{width:'100%'}}><option value="">انتخاب…</option>
     {elig.rows.map((c:any)=>{const blocked=c.reject!==null&&!(c.reject==='CAPACITY'&&elig.canOverrideCapacity&&over);return <option key={c.id} value={c.id} disabled={blocked||c.id===elig.currentAssigneeId}>{c.fullName} — {c.role} — بار {c.load}/{c.maxActiveCases}{c.id===elig.currentAssigneeId?' — مسئول فعلی':''}{c.reject?` — ${REJECT[c.reject]||c.reject}`:''}</option>})}
    </select></label>}
   {elig.canOverrideCapacity&&<label style={{display:'block',marginTop:6}}><input type="checkbox" checked={over} onChange={e=>{setOver(e.target.checked);setPick('')}}/> عبور از ظرفیت (فقط در موارد استثنایی؛ ثبت می‌شود)</label>}
   <div style={{display:'flex',gap:6,marginTop:8}}><button disabled={busy||!pick} onClick={assignManual}>ثبت تخصیص دستی</button><button type="button" disabled={busy} onClick={()=>setElig(null)}>بستن</button></div>
  </div>}
  {!hist?<Loading/>:hist.length===0?<Empty t="گردش‌کاری برای این پرونده ثبت نشده است."/>:hist.map((i:any)=><div key={i.id}><b>وضعیت: {i.status}</b>{(i.actions||[]).length===0?<Empty t="هنوز اقدامی ثبت نشده است."/>:<Table><thead><tr><th>زمان</th><th>اقدام</th><th>مرحله</th><th>دلیل</th></tr></thead><tbody>{i.actions.map((a:any)=><tr key={a.id}><td>{dt(a.createdAt)}</td><td>{a.action}</td><td>{a.stepOrder??'—'}</td><td style={{whiteSpace:'normal'}}>{a.reason||'—'}</td></tr>)}</tbody></Table>}</div>)}
 </td></tr>}</>}

export default function WorkflowSlaPanel(){
 const [me,setMe]=useState<any>(null);const [late,setLate]=useState<any[]|null>(null);const [defs,setDefs]=useState<any[]|null>(null);const [form,setForm]=useState<null|{mode:'create'|'edit';versionId?:string;steps?:any[]}>(null);const [busyDef,setBusyDef]=useState(false);const m=useMsg();
 const loadLate=useCallback(async()=>{const r=await api('/api/admin/sla/overdue');setLate(r.ok?r.d:[]);if(!r.ok)m.err(r.d?.error||'فهرست معوقه بارگذاری نشد.')},[]);
 const loadDefs=useCallback(async(p:string[])=>{if(!p.includes('workflow.manage')){setDefs([]);return}const r=await api('/api/admin/workflows');setDefs(r.ok?r.d:[]);if(!r.ok)m.err(r.d?.error||'فهرست گردش‌کار بارگذاری نشد.')},[]);
 useEffect(()=>{api('/api/admin/me').then(r=>{if(r.ok){setMe(r.d);loadDefs(r.d.permissions)}else setMe({permissions:[]});});loadLate()},[]);
 async function publish(versionId:string){if(!confirm('این نسخه منتشر شود؟ پس از انتشار قابل ویرایش نیست.'))return;const r=await api(`/api/admin/workflows/${versionId}/publish`,'POST');r.ok?(m.ok('نسخه منتشر شد.'),loadDefs(me.permissions)):m.err(r.d?.error||'انتشار انجام نشد.')}

 async function newDraft(definitionId:string){if(!confirm('پیش‌نویس جدید از آخرین نسخه ساخته شود؟'))return;setBusyDef(true);const r=await api('/api/admin/workflows','POST',{kind:'new-draft',definitionId});setBusyDef(false);r.ok?(m.ok('پیش‌نویس جدید ساخته شد.'),loadDefs(me.permissions)):m.err(r.d?.error||'ساخت پیش‌نویس انجام نشد.')}
 const formDone=()=>{setForm(null);loadDefs(me.permissions)};
 if(!me||late===null)return <Loading/>;
 return <div className="adminPanel">{m.node}
  <div className="panelHead"><h3>پرونده‌های معوق (مهلت مرحله گذشته)</h3><button onClick={loadLate}>بازخوانی</button></div>
  {late.length===0?<Empty t="پروندهٔ معوقی وجود ندارد."/>:<Table><thead><tr><th>کد رهگیری</th><th>وضعیت</th><th>مرحله</th><th>مهلت</th><th></th></tr></thead><tbody>{late.map(r=><RequestRow key={r.id} row={r} perms={me.permissions} onDone={loadLate}/>)}</tbody></Table>}
  {me.permissions.includes('workflow.manage')&&<><div className="panelHead" style={{marginTop:18}}><h3>تعریف‌های گردش‌کار</h3>{!form&&<button onClick={()=>setForm({mode:'create'})}>تعریف جدید</button>}</div>
   {form&&<WorkflowDefForm mode={form.mode} versionId={form.versionId} initialSteps={form.steps} isSuper={me.role==='SUPER_ADMIN'} onDone={formDone} onCancel={()=>setForm(null)}/>}
   {defs===null?<Loading/>:defs.length===0?<Empty t="گردش‌کاری تعریف نشده است."/>:<Table><thead><tr><th>کد</th><th>نام</th><th>نسخه</th><th>وضعیت</th><th>گام‌ها</th><th></th></tr></thead><tbody>{defs.flatMap((d:any)=>(d.versions||[]).map((v:any)=><tr key={v.id}><td dir="ltr">{d.code}</td><td>{d.name}</td><td>{v.version}</td><td>{v.status}</td><td style={{whiteSpace:'normal'}}>{(v.steps||[]).map((s:any)=>s.order+'. '+s.name+(s.slaHours?` (${s.slaHours}h)`:'')).join(' ← ')}</td><td style={{whiteSpace:'normal'}}>{v.status==='DRAFT'&&<><button disabled={!!form||busyDef} onClick={()=>setForm({mode:'edit',versionId:v.id,steps:v.steps})}>ویرایش</button> <button disabled={!!form||busyDef} onClick={()=>publish(v.id)}>انتشار</button></>}{v.status!=='DRAFT'&&v.version===Math.max(...(d.versions||[]).map((x:any)=>x.version))&&!(d.versions||[]).some((x:any)=>x.status==='DRAFT')&&<button disabled={!!form||busyDef} onClick={()=>newDraft(d.id)}>پیش‌نویس جدید</button>}</td></tr>))}</tbody></Table>}
   <p className="spHint">نسخهٔ منتشرشده قابل ویرایش نیست؛ برای تغییر، «پیش‌نویس جدید» بسازید، ویرایش کنید و دوباره منتشر کنید (پرونده‌های در جریان با همان نسخهٔ قبلی ادامه می‌دهند).</p></>}
 </div>}
