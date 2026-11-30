/** Resend-backed OTP email. Fail closed if configuration or provider is unavailable. */
export async function sendLoginOtpEmail(to:string,code:string):Promise<{ok:true;messageId?:string}|{ok:false;errorCode:string}>{
 const apiKey=process.env.RESEND_API_KEY;const from=process.env.OTP_EMAIL_FROM;
 if(!apiKey||!from)return{ok:false,errorCode:'EMAIL_NOT_CONFIGURED'};
 try{
  const res=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${apiKey}`,'Content-Type':'application/json'},body:JSON.stringify({from,to:[to],subject:'کد ورود ACMS',text:`کد ورود شما: ${code}\nاین کد تا ۵ دقیقه معتبر است. اگر شما درخواست ورود نکرده‌اید، این ایمیل را نادیده بگیرید.`,html:`<div dir="rtl" style="font-family:Arial,sans-serif"><h2>کد ورود ACMS</h2><p>کد یک‌بارمصرف شما:</p><p style="font-size:28px;font-weight:bold;letter-spacing:6px">${code}</p><p>این کد تا ۵ دقیقه معتبر است. اگر شما درخواست ورود نکرده‌اید، این ایمیل را نادیده بگیرید.</p></div>`})});
  if(!res.ok)return{ok:false,errorCode:`EMAIL_PROVIDER_${res.status}`};const data=await res.json().catch(()=>({}));return{ok:true,messageId:typeof data?.id==='string'?data.id:undefined};
 }catch{return{ok:false,errorCode:'EMAIL_PROVIDER_UNAVAILABLE'}}
}

/** Generic transactional email for notifications. Keeps OTP copy isolated from event mail. */
export async function sendNotificationEmail(to:string,subject:string,text:string):Promise<{ok:true;messageId?:string}|{ok:false;errorCode:string}>{
 const apiKey=process.env.RESEND_API_KEY;const from=process.env.OTP_EMAIL_FROM;
 if(!apiKey||!from)return{ok:false,errorCode:'EMAIL_NOT_CONFIGURED'};
 const escaped=text.replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]||c));
 try{
  const res=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${apiKey}`,'Content-Type':'application/json'},body:JSON.stringify({from,to:[to],subject:subject.slice(0,160),text:text.slice(0,4000),html:`<div dir="rtl" style="font-family:Arial,sans-serif;white-space:pre-wrap">${escaped}</div>`})});
  if(!res.ok)return{ok:false,errorCode:`EMAIL_PROVIDER_${res.status}`};const data=await res.json().catch(()=>({}));return{ok:true,messageId:typeof data?.id==='string'?data.id:undefined};
 }catch{return{ok:false,errorCode:'EMAIL_PROVIDER_UNAVAILABLE'}}
}
