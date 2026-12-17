'use client';
/** دکمهٔ پرداخت آنلاین. فعال (submit) فقط وقتی درگاه وصل است (PAYMENT_MODE=GATEWAY)؛ در غیر این صورت غیرفعال و با توضیح. انتقال به درگاه توسط onSubmit فرم صفحه (redirectUrl سرور) انجام می‌شود. */
export default function OnlineGatewayButton({enabled}:{enabled:boolean}){
 return <div className="mt-3">
  <button type={enabled?'submit':'button'} disabled={!enabled} aria-disabled={!enabled}
   className={'group flex w-full items-center justify-center gap-3 rounded-xl px-5 py-4 text-base font-extrabold transition '+(enabled
    ?'bg-gradient-to-l from-gold to-[#f0cf82] text-navy shadow-card hover:brightness-105 active:scale-[.99]'
    :'cursor-not-allowed border border-line bg-soft text-muted')}>
   <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="3" stroke="currentColor" strokeWidth="2"/><path d="M2 10h20" stroke="currentColor" strokeWidth="2"/><path d="M6 15h4" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg>
   <span>{enabled?'پرداخت آنلاین از طریق درگاه بانکی':'پرداخت آنلاین (به‌زودی فعال می‌شود)'}</span>
  </button>
  <p className="mt-2 text-center text-xs text-muted">{enabled?'شما به درگاه امن بانکی منتقل می‌شوید و پس از پرداخت به همین سامانه برمی‌گردید.':'تا فعال شدن درگاه، از واریز مستقیم و ثبت شمارهٔ رسید استفاده کنید.'}</p>
 </div>}
