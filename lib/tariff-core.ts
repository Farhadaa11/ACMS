export type TariffRow={id:string;serviceId:string;consulateId:string|null;priceUsdCents:number;startsAt:Date;endsAt:Date|null};
/** تعرفه‌ی معتبر در لحظه‌ی now؛ تعرفه‌ی اختصاصی شعبه بر تعرفه‌ی عمومی اولویت دارد. */
export function pickTariff(rows:TariffRow[],serviceId:string,consulateId:string|null,now:Date):TariffRow|null{
 const ok=rows.filter(r=>r.serviceId===serviceId&&r.startsAt<=now&&(!r.endsAt||r.endsAt>now));
 const sort=(a:TariffRow,b:TariffRow)=>b.startsAt.getTime()-a.startsAt.getTime();
 return ok.filter(r=>consulateId&&r.consulateId===consulateId).sort(sort)[0]??ok.filter(r=>r.consulateId===null).sort(sort)[0]??null}


/** دامنهٔ خواندن تعرفه‌ها: مدیر کل همهٔ شعب را می‌بیند؛ سایر نقش‌ها فقط تعرفهٔ شعبهٔ خود و تعرفهٔ عمومی را. */
export function tariffReadScope(role: string, consulateId: string | null | undefined) {
 if (role === 'SUPER_ADMIN') return { kind: 'all' as const };
 if (!consulateId) return { kind: 'none' as const };
 return { kind: 'branch' as const, consulateId };
}
