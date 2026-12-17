// اعتبارسنجی «همهٔ فیلدها اجباری». یک منبع واحد برای سرور و کلاینت؛ خروجی: پیام فارسی برای هر فیلد.
import {normalizeNationality,idDocAllowed,isTrack,trackMatches,type SignupTrack} from '../portal-core';
import {jalaliToGregorian,normalizeDigits} from '../identity/ocr-extract';
export type Errors=Record<string,string>;
export type Result<T>={ok:true;data:T}|{ok:false;errors:Errors;error:string};
const s=(v:unknown)=>typeof v==='string'?v.trim().replace(/\s+/g,' '):'';
const fin=<T>(data:T,errors:Errors):Result<T>=>{const k=Object.keys(errors);return k.length?{ok:false,errors,error:errors[k[0]]}:{ok:true,data}};
const len=(e:Errors,k:string,label:string,v:string,min:number,max:number)=>{if(!v)e[k]=`«${label}» الزامی است.`;else if(v.length<min||v.length>max)e[k]=`«${label}» باید بین ${min} تا ${max} نویسه باشد.`};

export const GENDERS=['MALE','FEMALE'] as const;
export const ID_TYPES=['TAZKIRA','PASSPORT','AMAYESH'] as const;
export const LABELS:Record<string,string>={fullName:'نام و نام خانوادگی',fatherName:'نام پدر',grandfatherName:'نام پدرکلان',placeOfBirth:'محل تولد',phone:'شماره تماس',secondaryPhone:'شماره تماس دوم',username:'نام کاربری',password:'رمز عبور',dateOfBirth:'تاریخ تولد',gender:'جنسیت',nationality:'تابعیت',residenceCountry:'کشور اقامت',residenceCity:'شهر اقامت',address:'نشانی',addressProvince:'استان',addressDistrict:'ناحیه / ولسوالی',addressNeighborhood:'محله',addressStreet:'خیابان',addressAlley:'کوچه',addressHouseNumber:'شماره خانه / ساختمان',deliveryInstructions:'دستورالعمل تحویل',deliveryAddress:'نشانی تحویل (در صورت تفاوت)',deliveryRecipientName:'نام دریافت‌کنندهٔ تحویل',deliveryRecipientPhone:'تلفن دریافت‌کنندهٔ تحویل',postalCode:'کد پستی',identityDocumentType:'نوع مدرک هویتی',identityDocumentNumber:'شمارهٔ مدرک هویتی',consent:'رضایت‌نامهٔ داده‌های بیومتریک',employeeNo:'شمارهٔ پرسنلی',jobTitle:'عنوان شغلی',photo:'عکس ۳×۴',track:'نوع ثبت‌نام'};

export type Profile={fullName:string;fatherName:string;phone:string;dateOfBirth:string;gender:typeof GENDERS[number];nationality:string;residenceCountry:string;residenceCity:string;address:string;postalCode:string;identityDocumentType:typeof ID_TYPES[number];identityDocumentNumber:string;grandfatherName?:string;placeOfBirth?:string;secondaryPhone?:string;addressProvince?:string;addressDistrict?:string;addressNeighborhood?:string;addressStreet?:string;addressAlley?:string;addressHouseNumber?:string;deliveryInstructions?:string;deliveryAddress?:string;deliveryRecipientName?:string;deliveryRecipientPhone?:string};
export const EXTENDED_PROFILE_FIELDS=['grandfatherName','placeOfBirth','secondaryPhone','addressProvince','addressDistrict','addressNeighborhood','addressStreet','addressAlley','addressHouseNumber','deliveryInstructions','deliveryAddress','deliveryRecipientName','deliveryRecipientPhone'] as const;
export type ExtendedProfileField=typeof EXTENDED_PROFILE_FIELDS[number];

export const isoDate=(v:string)=>{const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(v);if(!m)return null;const d=new Date(Date.UTC(+m[1],+m[2]-1,+m[3]));return d.getUTCFullYear()===+m[1]&&d.getUTCMonth()===+m[2]-1&&d.getUTCDate()===+m[3]?d:null};
/** Accept Gregorian ISO (YYYY-MM-DD, dash form stays Gregorian) or Jalali
 *  slash forms YYYY/MM/DD and DD/MM/YYYY; returns normalized ISO Gregorian. */
export function normalizeDateOfBirth(v:string):string|null{
 const t=normalizeDigits(String(v||'')).trim();
 const iso=isoDate(t);if(iso)return t;
 let m=/^(\d{4})[/.](\d{1,2})[/.](\d{1,2})$/.exec(t);
 if(m){const y=+m[1];if(y>=1200&&y<=1600)return jalaliToGregorian(`${m[1]}/${m[2]}/${m[3]}`);return null}
 m=/^(\d{1,2})[/.](\d{1,2})[/](\d{4})$/.exec(t);
 if(m){const y=+m[3];if(y>=1200&&y<=1600)return jalaliToGregorian(`${m[3]}/${m[2]}/${m[1]}`)}
 return null;
}
const optLen=(e:Errors,k:string,label:string,v:string,min:number,max:number)=>{if(v&&(v.length<min||v.length>max))e[k]=`«${label}» باید بین ${min} تا ${max} نویسه باشد.`};
export const phoneOk=(v:string)=>/^\+?[0-9]{8,15}$/.test(v.replace(/[\s\-()]/g,''));

/** پروفایل شهروند: همهٔ فیلدها اجباری‌اند (ثبت‌نام و ویرایش). */
export function validateProfile(input:any,now=new Date()):Result<Profile>{
 const e:Errors={};const i=input||{};
 const p:any={fullName:s(i.fullName),fatherName:s(i.fatherName),phone:s(i.phone).replace(/[\s\-()]/g,''),dateOfBirth:s(i.dateOfBirth),gender:s(i.gender),nationality:s(i.nationality),residenceCountry:s(i.residenceCountry),residenceCity:s(i.residenceCity),address:s(i.address),postalCode:s(i.postalCode),identityDocumentType:s(i.identityDocumentType),identityDocumentNumber:s(i.identityDocumentNumber).toUpperCase()};
 for(const k of EXTENDED_PROFILE_FIELDS)p[k]=s(i[k]);
 if(p.secondaryPhone)p.secondaryPhone=p.secondaryPhone.replace(/[\s\-()]/g,'');
 if(p.deliveryRecipientPhone)p.deliveryRecipientPhone=p.deliveryRecipientPhone.replace(/[\s\-()]/g,'');
 len(e,'fullName',LABELS.fullName,p.fullName,3,120);len(e,'fatherName',LABELS.fatherName,p.fatherName,2,80);
 if(!p.phone)e.phone='«شماره تماس» الزامی است.';else if(!phoneOk(p.phone))e.phone='«شماره تماس» نامعتبر است (فقط رقم، با پیش‌شمارهٔ اختیاری +).';
 if(!p.dateOfBirth)e.dateOfBirth='«تاریخ تولد» الزامی است.';else{const iso=normalizeDateOfBirth(p.dateOfBirth);const d=iso?isoDate(iso):null;if(!d||d>now||d.getUTCFullYear()<1900)e.dateOfBirth='«تاریخ تولد» نامعتبر است.';else p.dateOfBirth=iso}
 if(!p.gender)e.gender='«جنسیت» الزامی است.';else if(!(GENDERS as readonly string[]).includes(p.gender))e.gender='«جنسیت» نامعتبر است.';
 len(e,'nationality',LABELS.nationality,p.nationality,2,60);if(!e.nationality){const c=normalizeNationality(p.nationality);if(c)p.nationality=c;else e.nationality='«تابعیت» نامعتبر است.'}len(e,'residenceCountry',LABELS.residenceCountry,p.residenceCountry,2,60);len(e,'residenceCity',LABELS.residenceCity,p.residenceCity,2,60);len(e,'address',LABELS.address,p.address,5,300);
 if(!p.postalCode)e.postalCode='«کد پستی» الزامی است.';else if(!/^[0-9۰-۹٠-٩]{4,12}$/.test(p.postalCode))e.postalCode='«کد پستی» باید ۴ تا ۱۲ رقم باشد.';else p.postalCode=p.postalCode.replace(/[۰-۹]/g,(d:string)=>String(d.charCodeAt(0)-0x06F0)).replace(/[٠-٩]/g,(d:string)=>String(d.charCodeAt(0)-0x0660));
 if(!p.identityDocumentType)e.identityDocumentType='«نوع مدرک هویتی» الزامی است.';else if(!(ID_TYPES as readonly string[]).includes(p.identityDocumentType))e.identityDocumentType='«نوع مدرک هویتی» نامعتبر است.';
 if(!e.identityDocumentType&&!e.nationality&&!idDocAllowed(p.nationality,p.identityDocumentType))e.identityDocumentType='«نوع مدرک هویتی» نامعتبر است.';
 if(!p.identityDocumentNumber)e.identityDocumentNumber='«شمارهٔ مدرک هویتی» الزامی است.';else if(!/^[A-Z0-9\-\/]{4,40}$/.test(p.identityDocumentNumber))e.identityDocumentNumber='«شمارهٔ مدرک هویتی» نامعتبر است (۴ تا ۴۰ حرف انگلیسی/رقم).';
 optLen(e,'grandfatherName',LABELS.grandfatherName,p.grandfatherName,2,80);optLen(e,'placeOfBirth',LABELS.placeOfBirth,p.placeOfBirth,2,80);
 if(p.secondaryPhone&&!phoneOk(p.secondaryPhone))e.secondaryPhone='«شماره تماس دوم» نامعتبر است.';
 optLen(e,'addressProvince',LABELS.addressProvince,p.addressProvince,2,60);optLen(e,'addressDistrict',LABELS.addressDistrict,p.addressDistrict,2,60);optLen(e,'addressNeighborhood',LABELS.addressNeighborhood,p.addressNeighborhood,2,80);optLen(e,'addressStreet',LABELS.addressStreet,p.addressStreet,2,80);optLen(e,'addressAlley',LABELS.addressAlley,p.addressAlley,1,80);optLen(e,'addressHouseNumber',LABELS.addressHouseNumber,p.addressHouseNumber,1,30);
 optLen(e,'deliveryInstructions',LABELS.deliveryInstructions,p.deliveryInstructions,5,300);optLen(e,'deliveryAddress',LABELS.deliveryAddress,p.deliveryAddress,5,300);optLen(e,'deliveryRecipientName',LABELS.deliveryRecipientName,p.deliveryRecipientName,3,120);
 if(p.deliveryRecipientPhone&&!phoneOk(p.deliveryRecipientPhone))e.deliveryRecipientPhone='«تلفن دریافت‌کنندهٔ تحویل» نامعتبر است.';
 return fin(p as Profile,e)}

export const validUsername=(v:string)=>/^[a-z0-9_.]{3,40}$/.test(v);
export const validPassword=(v:string)=>typeof v==='string'&&v.length>=10&&v.length<=128&&/[A-Za-z]/.test(v)&&/[0-9]/.test(v);

export type Signup=Profile&{username:string;password:string;email:string;confirmPassword:string;consent:true};
/** ثبت‌نام شهروند = پروفایل کامل + نام کاربری + رمز + رضایت‌نامهٔ بیومتریک. (عکس و چهره جداگانه در مسیر چهره بررسی می‌شود.) */
export type SignupOpts={requireTrack?:boolean};
export function validateSignup(input:any,now=new Date(),opts:SignupOpts={}):Result<Signup&{track?:SignupTrack}>{
 let i=input||{};
 // مسیر ثبت‌نام (افغان / غیرافغان). با requireTrack (مسیر سرور) نبودِ آن خطاست؛ تابعیتِ خالی در مسیر افغان «افغانستان» فرض می‌شود تا کاربر دوباره تایپ نکند.
 const track:unknown=i.track;let trackErr='';
 if(opts.requireTrack&&!isTrack(track))trackErr='نوع ثبت‌نام (تبعهٔ افغانستان / غیر افغان) را انتخاب کنید.';
 else if(isTrack(track)&&track==='AFGHAN'&&!s(i.nationality))i={...i,nationality:'AF'};
 const base=validateProfile(i,now);const e:Errors={};
 if(trackErr)e.track=trackErr;
 else if(isTrack(track)&&(()=>{const n=normalizeNationality(s(i.nationality));return n!==null&&!trackMatches(track,n)})())e.nationality=track==='AFGHAN'?'تابعیت واردشده با گزینهٔ «تبعهٔ افغانستان» هم‌خوان نیست.':'اتباع افغانستان باید گزینهٔ «تبعهٔ افغانستان» را انتخاب کنند؛ ثبت‌نام غیرافغان برای آن‌ها مجاز نیست.';
 // خطای مسیر/تابعیت اول می‌آید تا علت اصلی (نه خطای مدرک ناشی از آن) به کاربر نشان داده شود؛ خطاهای دیگر پروفایل بعد از آن.
 if(!base.ok)for(const [k,m] of Object.entries(base.errors))if(!(k in e))e[k]=m;
 const username=s(i.username).toLowerCase(),password=typeof i.password==='string'?i.password:'';
 const email=s(i.email).toLowerCase(),confirmPassword=typeof i.confirmPassword==='string'?i.confirmPassword:'';
 if(!username)e.username='«نام کاربری» الزامی است.';else if(!validUsername(username))e.username='«نام کاربری» فقط حروف کوچک انگلیسی، رقم، _ و . (۳ تا ۴۰ نویسه).';
 if(!password)e.password='«رمز عبور» الزامی است.';else if(!validPassword(password))e.password='رمز عبور حداقل ۱۰ نویسه و شامل حرف و عدد باشد.';
 const emailVerificationRequested=Object.prototype.hasOwnProperty.call(i,'email')||Object.prototype.hasOwnProperty.call(i,'confirmPassword');
 if(emailVerificationRequested){
  if(!email)e.email='«ایمیل» الزامی است.';else if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)e.email='«ایمیل» معتبر نیست.';
  if(confirmPassword!==password)e.confirmPassword='تکرار رمز عبور باید با رمز عبور یکسان باشد.';
 }
 if(i.consent!==true)e.consent='تأیید «رضایت‌نامهٔ داده‌های بیومتریک» الزامی است.';
 return fin({...(base.ok?base.data:({} as Profile)),username,password,email,confirmPassword,consent:true as const,...(isTrack(track)?{track}:{})},e)}

export type StaffNew={username:string;fullName:string;phone:string;employeeNo:string;jobTitle:string;password:string;consent:true};
/** فیلدهای ثابت کارمند جدید (نقش/شعبه/بخش را validateAssignment در rbac-core می‌سنجد). */
/** passwordRequired=false: مدیر شعبه رمز کارمند را تعیین نمی‌کند (رمز اولیهٔ تصادفی را سرور می‌سازد و کسی جز مدیر کل نمی‌بیند)؛ فقط مدیر کل رمز اولیه می‌دهد. پیش‌فرض true برای سازگاری با فراخواننده‌های قبلی. */
export function validateStaffNew(input:any,opts:{passwordRequired?:boolean}={}):Result<StaffNew>{
 const needPw=opts.passwordRequired!==false;
 const e:Errors={};const i=input||{};
 const username=s(i.username).toLowerCase(),fullName=s(i.fullName),phone=s(i.phone).replace(/[\s\-()]/g,''),employeeNo=s(i.employeeNo),jobTitle=s(i.jobTitle),password=typeof i.password==='string'?i.password:'';
 if(!username)e.username='«نام کاربری» الزامی است.';else if(!validUsername(username))e.username='«نام کاربری» فقط حروف کوچک انگلیسی، رقم، _ و . (۳ تا ۴۰ نویسه).';
 len(e,'fullName',LABELS.fullName,fullName,3,120);
 if(!phone)e.phone='«شماره تماس» الزامی است.';else if(!phoneOk(phone))e.phone='«شماره تماس» نامعتبر است.';
 len(e,'employeeNo',LABELS.employeeNo,employeeNo,2,30);len(e,'jobTitle',LABELS.jobTitle,jobTitle,2,80);
 if(needPw){if(!password)e.password='«رمز عبور» الزامی است.';else if(!validPassword(password))e.password='رمز عبور حداقل ۱۰ نویسه و شامل حرف و عدد باشد.'}
 if(i.consent!==true)e.consent='تأیید اخذ «رضایت‌نامهٔ داده‌های بیومتریک» از کارمند الزامی است.';
 return fin({username,fullName,phone,employeeNo,jobTitle,password:needPw?password:'',consent:true as const},e)}

export type StaffEdit={fullName:string;phone:string;employeeNo:string;jobTitle:string};
export function validateStaffEdit(input:any):Result<StaffEdit>{
 const r=validateStaffNew({...input,username:'abc',password:'Abcdefghi1',consent:true});
 if(!r.ok){const {username:_u,password:_p,consent:_c,...rest}=r.errors;const k=Object.keys(rest);return k.length?{ok:false,errors:rest,error:rest[k[0]]}:{ok:true,data:{fullName:s(input?.fullName),phone:s(input?.phone).replace(/[\s\-()]/g,''),employeeNo:s(input?.employeeNo),jobTitle:s(input?.jobTitle)}}}
 const {fullName,phone,employeeNo,jobTitle}=r.data;return{ok:true,data:{fullName,phone,employeeNo,jobTitle}}}
