// مراحل پرونده برای نمایش به شهروند و کارمند: «الان کجاست، دست کدام بخش و کدام کارمند است». خالص و قابل آزمون.
export type StageState = 'DONE' | 'CURRENT' | 'TODO' | 'BLOCKED';
export type Owner = { kind: 'CITIZEN' | 'FINANCE' | 'DEPARTMENT' | 'MANAGER' | 'ARCHIVE' | 'ISSUANCE'; department?: string | null; employee?: string | null };
export type Stage = { key: string; label: string; state: StageState; owner: Owner; note?: string };
export type ProgressInput = {
  status: string; paymentStatus: string; invoiceIssued: boolean;
  docsMissingForCitizen: number;           // مدارک الزامی (غیر رسید) که هنوز بارگذاری نشده/ردشده‌اند
  receiptUploaded: boolean;
  departmentTitle?: string | null; assigneeName?: string | null;   // مسئول فعلی بخش (RequestAssignment فعال)
  financeApproverName?: string | null; managerName?: string | null;
  archived: boolean; issued: boolean;
};
const AFTER = (s: string, list: string[]) => list.includes(s);
const STAFF_DONE = ['EXPERT_APPROVED', 'MANAGER_APPROVED', 'IN_PROGRESS', 'COMPLETED', 'ARCHIVED', 'ISSUED', 'READY_FOR_PICKUP'];
/** هر مرحله فقط وقتی DONE است که شاهد واقعی داشته باشد (فاکتور، پرداخت PAID، وضعیت پرونده، رکورد بایگانی/صدور). */
export function buildProgress(i: ProgressInput): { stages: Stage[]; percent: number; currentKey: string | null; rejected: boolean } {
  const rejected = i.status === 'REJECTED';
  const dept = i.departmentTitle ?? null;
  const done: Record<string, boolean> = {
    docs: i.docsMissingForCitizen === 0,
    invoice: i.invoiceIssued,
    pay: i.receiptUploaded || i.paymentStatus === 'PAID' || i.paymentStatus === 'PENDING_APPROVAL',
    finance: i.paymentStatus === 'PAID',
    review: AFTER(i.status, ['EXPERT_APPROVED', ...STAFF_DONE]),
    approve: AFTER(i.status, ['MANAGER_APPROVED', 'IN_PROGRESS', 'COMPLETED', 'ARCHIVED', 'ISSUED', 'READY_FOR_PICKUP']) ,
    archive: i.archived || AFTER(i.status, ['ARCHIVED', 'ISSUED']),
    issue: i.issued || i.status === 'ISSUED',
    deliver: AFTER(i.status, ['READY_FOR_PICKUP', 'COMPLETED']) && i.issued,
  };
  // مرحله‌های بعد از مالی (بررسی بخش به بعد) تا وقتی پرداخت PAID نشده، شروع‌شده حساب نمی‌شوند (قفل ترتیب).
  const gated = ['review', 'approve', 'archive', 'issue', 'deliver'];
  for (const k of gated) if (!done.finance) done[k] = false;
  const defs: { key: string; label: string; owner: Owner }[] = [
    { key: 'docs', label: 'تکمیل فرم و بارگذاری مدارک', owner: { kind: 'CITIZEN' } },
    { key: 'invoice', label: 'صدور فاکتور', owner: { kind: 'FINANCE', department: 'امور مالی' } },
    { key: 'pay', label: 'پرداخت و ارسال رسید', owner: { kind: 'CITIZEN' } },
    { key: 'finance', label: 'تأیید امور مالی', owner: { kind: 'FINANCE', department: 'امور مالی', employee: i.financeApproverName } },
    { key: 'review', label: 'بررسی و انجام کار در بخش مربوطه', owner: { kind: 'DEPARTMENT', department: dept, employee: i.assigneeName } },
    { key: 'approve', label: 'تأیید مسئول بخش', owner: { kind: 'MANAGER', department: dept, employee: i.managerName } },
    { key: 'archive', label: 'بایگانی', owner: { kind: 'ARCHIVE', department: 'بایگانی' } },
    { key: 'issue', label: 'صدور سند', owner: { kind: 'ISSUANCE', department: 'صدور' } },
    { key: 'deliver', label: 'تحویل نتیجه به متقاضی', owner: { kind: 'CITIZEN' } },
  ];
  let currentSet = false;
  const stages: Stage[] = defs.map(d => {
    let state: StageState;
    if (done[d.key]) state = 'DONE';
    else if (!currentSet && !rejected) { state = 'CURRENT'; currentSet = true; }
    else state = 'TODO';
    const st: Stage = { ...d, state };
    if (state === 'CURRENT' && d.key === 'docs' && i.docsMissingForCitizen > 0) st.note = `${i.docsMissingForCitizen} مدرک الزامی هنوز کامل نیست`;
    if (state === 'CURRENT' && i.status === 'NEEDS_CORRECTION') { st.state = 'BLOCKED'; st.note = 'نقص مدارک؛ نیازمند اصلاح توسط متقاضی'; }
    if (state === 'CURRENT' && d.key === 'review' && !i.assigneeName) st.note = 'در صف بخش؛ هنوز به کارمند تخصیص نیافته است';
    return st;
  });
  const doneCount = stages.filter(s => s.state === 'DONE').length;
  const cur = stages.find(s => s.state === 'CURRENT' || s.state === 'BLOCKED');
  return { stages, percent: Math.round((doneCount / stages.length) * 100), currentKey: cur?.key ?? null, rejected };
}
