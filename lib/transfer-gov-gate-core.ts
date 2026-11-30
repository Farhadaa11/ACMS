// دروازهٔ استعلام رسمی هویت/مالکیت پیش از «پاک‌شدن تطبیق» انتقال. هستهٔ خالص.
// اگر مدیر الزام بگذارد (TRANSFER_GOV_IDENTITY_REQUIRED=SENDER یا SENDER,RECEIVER)، بدون استعلام تأییدشدهٔ رسمی انتقال پاک نمی‌شود.
export type Party='SENDER'|'RECEIVER';
export const GATE_KINDS=['IDENTITY_INQUIRY','OWNERSHIP_INQUIRY'] as const;
export const exchangeKind=(kind:string,party:Party)=>`${kind}:${party}`;
export const transferExchangeRef=(transferId:string)=>`transfer:${transferId}`;
export function requiredParties(v?:string):Party[]{return String(v||'').split(',').map(s=>s.trim().toUpperCase()).filter((s):s is Party=>s==='SENDER'||s==='RECEIVER')}
export type GateRow={kind:string;status:string};
export function govIdentityBlocks(required:Party[],rows:GateRow[],connected:boolean):string[]{
 const out:string[]=[];
 for(const p of required){
  const mine=rows.filter(r=>r.kind===exchangeKind('IDENTITY_INQUIRY',p));
  if(mine.some(r=>r.status==='CONFIRMED'))continue;
  if(!connected&&!mine.length)out.push(`استعلام رسمی هویت ${p==='SENDER'?'فرستنده':'گیرنده'} الزامی است ولی اتصال دولتی NOT CONNECTED است.`);
  else if(mine.some(r=>r.status==='REJECTED'))out.push(`استعلام رسمی هویت ${p==='SENDER'?'فرستنده':'گیرنده'} رد شد (عدم تطابق).`);
  else out.push(`استعلام رسمی هویت ${p==='SENDER'?'فرستنده':'گیرنده'} هنوز تأیید نشده است.`)}
 return out}
