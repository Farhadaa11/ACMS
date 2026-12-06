import {sendNotificationEmail} from './email-otp';
/** Uses the same configured email delivery service as ACMS notifications and login OTP. */
export async function sendPasswordRecoveryEmail(to:string,code:string):Promise<{ok:true;messageId?:string}|{ok:false;errorCode:string}> {
 return sendNotificationEmail(to,'بازیابی رمز عبور ACMS',`کد بازیابی رمز عبور ACMS: ${code}\nاین کد تا ۵ دقیقه اعتبار دارد. آن را با کسی شریک نسازید.`);
}
/** SMS adapter contract: POST {to, message}; provider endpoint/token are server-only. */
export async function sendPasswordRecoverySms(to:string,code:string,messageOverride?:string):Promise<{ok:true;messageId?:string}|{ok:false;errorCode:string}> {
 const endpoint=process.env.SMS_RECOVERY_API_URL;const token=process.env.SMS_RECOVERY_API_TOKEN;
 if(!endpoint||!token)return {ok:false,errorCode:'SMS_NOT_CONFIGURED'};
 try{
  const url=new URL(endpoint);
  if(url.protocol!=='https:'&&!(process.env.NODE_ENV!=='production'&&url.hostname==='localhost'))return {ok:false,errorCode:'SMS_ENDPOINT_INVALID'};
  const response=await fetch(url,{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({to,message:messageOverride??`کد بازیابی رمز ACMS: ${code} | اعتبار: ۵ دقیقه`}),signal:AbortSignal.timeout(12_000)});
  if(!response.ok)return {ok:false,errorCode:`SMS_PROVIDER_${response.status}`};
  const data=await response.json().catch(()=>({}));return {ok:true,messageId:typeof (data as any)?.id==='string'?(data as any).id:undefined};
 }catch{return {ok:false,errorCode:'SMS_PROVIDER_UNAVAILABLE'}}
}
