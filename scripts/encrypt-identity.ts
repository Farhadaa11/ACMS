// یک‌بار پس از تنظیم ID_ENC_KEY و ID_HASH_KEY: شمارهٔ مدارک قدیمی (متن آشکار) را رمز می‌کند و blind index می‌سازد.
// هنگام چرخش کلید (ID_ENC_KEY جدید + ID_ENC_KEY_PREV) نیز همین اسکریپت ردیف‌ها را با کلید فعلی دوباره رمز می‌کند.
// idempotent است؛ `--dry-run` فقط می‌شمارد. قبل از اجرا از دیتابیس پشتیبان بگیرید.
import {PrismaClient} from '@prisma/client';
import {sealField,openField,reseal,needsReseal,idHash,isSealed,CTX} from '../lib/field-crypto';
const db=new PrismaClient();const dry=process.argv.includes('--dry-run');const BATCH=200;
type Row={id:string;num:string|null;type:string|null;hash:string|null};
async function run(label:string,ctx:string,page:(cursor:string|undefined)=>Promise<Row[]>,write:(id:string,data:{num:string;hash?:string})=>Promise<unknown>,withHash:boolean){
 let cursor:string|undefined,seen=0,changed=0;
 for(;;){const rows=await page(cursor);if(!rows.length)break;
  for(const r of rows){seen++;if(!r.num)continue;
   const wantNum=needsReseal(r.num);const wantHash=withHash&&!!r.type&&!r.hash;if(!wantNum&&!wantHash)continue;
   const sealed=wantNum?(r.num.startsWith('enc:v1:')?reseal(r.num,ctx):sealField(r.num,ctx)):r.num;
   const plain=withHash&&r.type?openField(sealed,ctx):'';
   changed++;if(!dry)await write(r.id,{num:sealed,hash:withHash&&r.type?idHash(r.type,plain):undefined})}
  cursor=rows[rows.length-1].id}
 console.log(`${label}: بررسی ${seen}، ${dry?'نیازمند تغییر':'به‌روز شد'} ${changed}`)}
(async()=>{
 await run('ApplicantProfile',CTX.profileId,async c=>(await db.applicantProfile.findMany({take:BATCH,...(c?{skip:1,cursor:{id:c}}:{}),orderBy:{id:'asc'},select:{id:true,identityDocumentNumber:true,identityDocumentType:true,identityDocumentHash:true}})).map(x=>({id:x.id,num:x.identityDocumentNumber,type:x.identityDocumentType,hash:x.identityDocumentHash})),
  (id,d)=>db.applicantProfile.update({where:{id},data:{identityDocumentNumber:d.num,...(d.hash?{identityDocumentHash:d.hash}:{})}}),true);
 await run('FamilyMember',CTX.familyId,async c=>(await db.familyMember.findMany({take:BATCH,...(c?{skip:1,cursor:{id:c}}:{}),orderBy:{id:'asc'},select:{id:true,identityDocumentNumber:true,identityDocumentType:true,identityDocumentHash:true}})).map(x=>({id:x.id,num:x.identityDocumentNumber,type:x.identityDocumentType,hash:x.identityDocumentHash})),
  (id,d)=>db.familyMember.update({where:{id},data:{identityDocumentNumber:d.num,...(d.hash?{identityDocumentHash:d.hash}:{})}}),true);
 await run('ConsularRequest',CTX.requestId,async c=>(await db.consularRequest.findMany({take:BATCH,...(c?{skip:1,cursor:{id:c}}:{}),orderBy:{id:'asc'},select:{id:true,nationalId:true}})).map(x=>({id:x.id,num:x.nationalId,type:null,hash:null})),
  (id,d)=>db.consularRequest.update({where:{id},data:{nationalId:d.num}}),false);
 // انتقال‌های ثبت‌شده در نسخه‌های قبلی، شمارهٔ مدرک فرستنده را داخل JSON به‌صورت متن آشکار نگه می‌داشتند.
 let cursor:string|undefined,seen=0,changed=0;
 for(;;){const rows=await db.transfer.findMany({take:BATCH,...(cursor?{skip:1,cursor:{id:cursor}}:{}),orderBy:{id:'asc'},select:{id:true,sender:true}});if(!rows.length)break;
  for(const row of rows){seen++;const sender=JSON.parse(row.sender) as Record<string,unknown>;const idNo=typeof sender.idNo==='string'?sender.idNo:'';if(!idNo)continue;
   if(isSealed(idNo)&&!needsReseal(idNo))continue;
   const plain=isSealed(idNo)?openField(idNo,CTX.transferSenderId):idNo;
   changed++;if(!dry)await db.transfer.update({where:{id:row.id},data:{sender:JSON.stringify({...sender,idNo:sealField(plain,CTX.transferSenderId)})}});
  }
  cursor=rows[rows.length-1].id;
 }
 console.log(`Transfer.sender.idNo: بررسی ${seen}، ${dry?'نیازمند تغییر':'به‌روز شد'} ${changed}`);
 await db.$disconnect()})().catch(async e=>{console.error(e);await db.$disconnect();process.exit(1)});
