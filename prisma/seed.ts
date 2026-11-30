import {loadAcmsEnv} from '../scripts/env-bootstrap.mjs';loadAcmsEnv();
import {PrismaClient} from '@prisma/client';import {schemaFor} from '../lib/forms';import bcrypt from 'bcryptjs';
const db=new PrismaClient();
async function main(){
if(process.env.NODE_ENV==='production' || process.env.DEMO_MODE!=='true') {
 throw new Error('Demo seed is disabled. Set DEMO_MODE=true only in an isolated development environment.');
}
const hash=await bcrypt.hash('Demo@12345',12);await db.user.upsert({where:{username:'admin'},update:{},create:{username:'admin',passwordHash:hash,fullName:'مدیر کل سامانه',role:'SUPER_ADMIN'}});
for(const [u,n,r] of [['officer','کارمند نمونه','OFFICER'],['finance','مسئول مالی نمونه','FINANCE'],['citizen','شهروند نمونه','CITIZEN']])await db.user.upsert({where:{username:u},update:{},create:{username:u,passwordHash:hash,fullName:n,role:r}});
const embassy=await db.consulate.upsert({where:{name:'سفارت تهران'},update:{code:'THR',type:'EMBASSY',namePs:'د تهران سفارت',nameEn:'Embassy in Tehran'},create:{name:'سفارت تهران',city:'تهران',code:'THR',type:'EMBASSY',namePs:'د تهران سفارت',nameEn:'Embassy in Tehran'}});
for(const [name,city,code,namePs,nameEn] of [['کنسولگری مشهد','مشهد','MHD','د مشهد قنسلگرۍ','Consulate General in Mashhad'],['کنسولگری زاهدان','زاهدان','ZAH','د زاهدان قنسلگرۍ','Consulate General in Zahedan'],['کنسولگری اصفهان','اصفهان','IFN','د اصفهان قنسلگرۍ','Consulate General in Isfahan'],['کنسولگری بندرعباس','بندرعباس','BND','د بندرعباس قنسلگرۍ','Consulate General in Bandar Abbas']])await db.consulate.upsert({where:{name},update:{code,type:'CONSULATE',namePs,nameEn,parentId:embassy.id},create:{name,city,code,type:'CONSULATE',namePs,nameEn,parentId:embassy.id}});
const services=[['PASSPORT','پاسپورت','درخواست صدور یا تمدید پاسپورت افغانستان',8500,15,'تذکره، عکس پرسنلی، پاسپورت قبلی در صورت تمدید'],['TAZKIRA','تذکره','ثبت و پیگیری امور تذکره',3000,20,'مدارک هویتی و اسناد پشتیبان'],['ATTESTATION','تصدیق اسناد','بررسی و تصدیق اسناد رسمی',2500,5,'اصل سند و مدرک هویتی'],['POWER_OF_ATTORNEY','وکالت‌نامه','تنظیم و تصدیق وکالت‌نامه',5000,7,'مدرک هویتی موکل و مشخصات وکیل'],['BIRTH','گواهی تولد','درخواست ثبت و صدور گواهی تولد',2000,10,'مدارک والدین و سند ولادت'],['MARRIAGE','سند ازدواج','ثبت و تصدیق سند ازدواج',4000,12,'مدارک هویتی زوجین و سند ازدواج'],['VISA','ویزا','ثبت درخواست خدمات مرتبط با ویزا',6000,10,'مدارک هویتی و فرم درخواست'],['STUDENT','امور دانشجویی','ثبت و بررسی درخواست‌های دانشجویی',2000,10,'مدارک تحصیلی و هویتی'],
['IDENTITY_VERIFY','تثبیت هویت','تثبیت هویت با نوبت حضوری',3000,10,'مدرک موجود، عکس 3x4'],['IDENTITY_VERIFY_SPECIAL','تثبیت هویت ویژه','تثبیت هویت در موارد خاص با نوبت حضوری',5000,15,'دلیل درخواست، مدرک موجود، عکس 3x4'],
['TAZKIRA_ABSENTEE','تذکره غیابی','تذکره غیابی با خویشاوند درجه یک در افغانستان و وکالت‌نامه',4000,20,'مشخصات و سند خویشاوند درجه یک، وکالت‌نامه'],
['STUDENT_TRAVEL_DOC','سند رفت‌وبرگشت دانشجویی','سند رفت‌وبرگشت دانشجو با خانواده؛ برای زنان محرم الزامی است',2000,10,'نامهٔ دانشگاه، کارت دانشجویی، پاسپورت یا وکالت‌نامه، مشخصات محرم'],['BANK_ACCOUNT','افتتاح حساب بانکی','ثبت درخواست افتتاح حساب در بانک ملی ایران یا بانک ملی افغانستان (بررسی و هماهنگی از طریق کنسولگری)',3000,14,'مدرک هویتی، عکس، آدرس محل اقامت و وکالت‌نامه در صورت نیاز'],['MONEY_TRANSFER','انتقال پول و صرافی','ثبت درخواست انتقال وجه بین ایران و افغانستان از طریق کانال‌های مجاز بانکی',2000,3,'مدرک هویتی، مشخصات فرستنده و گیرنده، منشأ وجه'],['OTHER','سایر خدمات','سایر درخواست‌های کنسولی',1500,7,'مدارک هویتی و شرح درخواست'] ] as const;
for(const [code,title,description,fee,estimatedDays,requirements] of services)await db.service.upsert({where:{code},update:{},create:{code,title,description,fee,estimatedDays,requirements}});
for(const [code] of services)await db.service.update({where:{code},data:{formSchema:schemaFor(code)}});
// پیکربندی اولیهٔ Smart Routing (داده، نه کد): حوزهٔ هر مرکز به‌صورت شهر و استان + سفارت با حوزهٔ کل‌کشور؛ همهٔ خدمات فعال برای همهٔ مراکز. مدیر IT از پنل شعبه‌ها قابل‌تغییر است.
{const J:[string,string|null][]=[['THR',null],['MHD','مشهد'],['MHD','خراسان رضوی'],['ZAH','زاهدان'],['ZAH','سیستان و بلوچستان'],['IFN','اصفهان'],['BND','بندرعباس'],['BND','هرمزگان']];
 const allC=await db.consulate.findMany({select:{id:true,code:true}});const allS=await db.service.findMany({select:{id:true}});
 for(const [code,region] of J){const c=allC.find(x=>x.code===code);if(!c)continue;
  if(!(await db.consulateJurisdiction.findFirst({where:{consulateId:c.id,countryCode:'IR',region}})))await db.consulateJurisdiction.create({data:{consulateId:c.id,countryCode:'IR',region,priority:region?100:200}})}
 for(const c of allC)for(const s of allS)await db.consulateService.upsert({where:{consulateId_serviceId:{consulateId:c.id,serviceId:s.id}},update:{},create:{consulateId:c.id,serviceId:s.id}})}
const cons=await db.consulate.findUnique({where:{name:'کنسولگری مشهد'}});
for(const [code,title] of services){const depCode=code==='STUDENT_TRAVEL_DOC'?'STUDENT':code; // سند رفت‌وبرگشت زیر مدیریت دانشجویی است
 const dep=await db.department.upsert({where:{code:depCode},update:{},create:{code:depCode,title:'بخش '+title}});await db.service.update({where:{code},data:{departmentId:dep.id}});}
await db.department.upsert({where:{code:'MEDIA'},update:{},create:{code:'MEDIA',title:'بخش تصاویر و ویدئو'}});
const pdep=await db.department.findUnique({where:{code:'PASSPORT'}});
await db.user.update({where:{username:'officer'},data:{departmentId:pdep?.id,consulateId:cons?.id,employeeNo:'E-1001',jobTitle:'کارشناس پاسپورت'}});
await db.user.upsert({where:{username:'passport_mgr'},update:{},create:{username:'passport_mgr',passwordHash:hash,fullName:'مدیر بخش پاسپورت',role:'DEPT_MANAGER',departmentId:pdep?.id,consulateId:cons?.id,employeeNo:'E-1000',jobTitle:'مدیر بخش پاسپورت'}});
const dep=async(c:string)=>(await db.department.findUnique({where:{code:c}}))?.id;
const demo:[string,string,string,string|null,string|null][]=[['it_admin','مدیر فناوری اطلاعات نمونه','IT_ADMIN',null,null],['mhd_admin','مدیر کنسولگری مشهد (نمونه)','CONSULAR_ADMIN',cons?.id??null,null],['zah_admin','مدیر کنسولگری زاهدان (نمونه)','CONSULAR_ADMIN',(await db.consulate.findUnique({where:{name:'کنسولگری زاهدان'}}))?.id??null,null],['passport_off','مسئول پاسپورت (نمونه)','PASSPORT_OFFICER',cons?.id??null,'PASSPORT'],['media_off','مسئول تصاویر و ویدئو (نمونه)','MEDIA_OFFICER',cons?.id??null,'MEDIA'],['marriage_off','مسئول اسناد ازدواج (نمونه)','MARRIAGE_OFFICER',cons?.id??null,'MARRIAGE'],['student_off','مسئول امور دانشجویی (نمونه)','STUDENT_OFFICER',cons?.id??null,'STUDENT'],['docs_off','مسئول اسناد و مدارک (نمونه)','DOCUMENTS_OFFICER',cons?.id??null,'ATTESTATION'],['support_off','مسئول پشتیبانی (نمونه)','SUPPORT_OFFICER',cons?.id??null,null]];
for(const [u,n,r,c,d] of demo)await db.user.upsert({where:{username:u},update:{},create:{username:u,passwordHash:hash,fullName:n,role:r,consulateId:c,departmentId:d?await dep(d):null}});
await db.user.update({where:{username:'finance'},data:{consulateId:cons?.id}});
// ---- Stage 37: Workflow پیش‌فرض نمونه (فقط در seed دمو) تا شروع Workflow روی نصب تازه NO_PUBLISHED_VERSION ندهد ----
{const code='STD-REVIEW';const exists=await db.workflowDefinition.findUnique({where:{code}});
 if(!exists){const admin=await db.user.findUnique({where:{username:'admin'}});
  if(admin)await db.$transaction(async tx=>{
   const def=await tx.workflowDefinition.create({data:{code,name:'بررسی و تأیید استاندارد',serviceCode:null,consulateId:null,createdById:admin.id}});
   const v=await tx.workflowVersion.create({data:{definitionId:def.id,version:1,status:'DRAFT'}});
   await tx.workflowStep.createMany({data:[
    {versionId:v.id,order:1,code:'REVIEW',name:'بررسی کارشناس',requiredPermission:'case.review',requireDistinctApprover:true,slaHours:48},
    {versionId:v.id,order:2,code:'APPROVE',name:'تأیید مدیر',requiredPermission:'case.approve',requireDistinctApprover:true,slaHours:24}]});
   await tx.workflowVersion.update({where:{id:v.id},data:{status:'PUBLISHED',publishedAt:new Date(),publishedById:admin.id}});
  })}}
// ---- Enterprise 2.0 (فقط تنظیمات پایه؛ هیچ نرخ یا تعرفه‌ی ساختگی ساخته نمی‌شود) ----
await db.rateSetting.upsert({where:{id:'default'},update:{},create:{id:'default'}});
await db.seoSetting.upsert({where:{id:'default'},update:{},create:{id:'default'}});
const periods:[string,string,string,number][]=[['ancient','دوران باستان','پیش از میلاد',1],['classical','دوران کلاسیک و کوشانی','',2],['islamic-medieval','دوران اسلامی و میانه','',3],['timurid','تیموری و صفوی/گورکانی','',4],['durrani','درانی و بارکزایی','از ۱۷۴۷ میلادی',5],['modern','دوران معاصر','',6]];
for(const [slug,title,yearLabel,sortOrder] of periods)await db.historyPeriod.upsert({where:{slug},update:{},create:{slug,title,yearLabel,sortOrder,published:false}}); // پیش‌نویس؛ متن و انتشار با مدیر کل/مورخ
for(const [title,body] of [['اطلاعیه خدمات کنسولی','شهروندان گرامی، پیش از مراجعه حضوری مدارک مورد نیاز خدمت را بررسی نمایید.'],['راهنمای پیگیری پرونده','با استفاده از کد رهگیری درج‌شده در رسید، وضعیت درخواست خود را مشاهده کنید.']] as const){const exists=await db.announcement.findFirst({where:{title}});if(!exists)await db.announcement.create({data:{title,body}})}}
main().finally(()=>db.$disconnect());
