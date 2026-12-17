import {tick} from './service';
// هر ۱۵ ثانیه: دریافت پیام‌های جدید (اتصال حساب) و ارسال صف اعلان. در محیط serverless از /api/cron/rubika استفاده کنید.
const G=globalThis as unknown as {__acmsMsg?:NodeJS.Timeout;__acmsMsgBusy?:boolean};
export function startMessengerScheduler(){
 if(G.__acmsMsg||process.env.MESSENGER_SCHEDULER==='off'||!process.env.RUBIKA_BOT_TOKEN)return;
 const run=async()=>{if(G.__acmsMsgBusy)return;G.__acmsMsgBusy=true;try{await tick()}catch{}finally{G.__acmsMsgBusy=false}};
 setTimeout(run,20_000);G.__acmsMsg=setInterval(run,15_000);(G.__acmsMsg as any).unref?.()}
