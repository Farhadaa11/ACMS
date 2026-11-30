import {refreshRate} from './service';
// زمان‌بند سمت سرور: هر ۵ دقیقه یک بار «بررسی» می‌کند (دریافت واقعی فقط اگر autoFetch فعال و سرویس‌دهنده پیکربندی شده باشد).
// در محیط‌های serverless (مثل Vercel) این تایمر پایدار نیست؛ آنجا از /api/cron/exchange-rate با CRON_SECRET و یک cron خارجی استفاده کنید.
const G=globalThis as unknown as {__acmsRate?:NodeJS.Timeout};
export function startRateScheduler(){
 if(G.__acmsRate||process.env.RATE_SCHEDULER==='off')return;
 const tick=()=>{refreshRate('SCHEDULER').catch(()=>{})};
 setTimeout(tick,15_000);G.__acmsRate=setInterval(tick,5*60_000);(G.__acmsRate as any).unref?.()}
