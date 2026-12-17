import {promises as fs} from 'fs';import path from 'path';import {db} from './db';import {encryptBackup,backupName} from './backup-core';import {spawn} from 'child_process';import {pgDumpInvocation} from './pgdump-core';
export const BACKUP_DIR=path.join(process.cwd(),'storage','backups');
export const backupSecret=()=>{const key=process.env.BACKUP_ENC_KEY||'';if(key.length<16)throw new Error('BACKUP_ENC_KEY must be configured with at least 16 characters; document encryption keys are not accepted.');return key};
/** نسخه‌ی سازگار SQLite با VACUUM INTO (بدون قفل طولانی) → رمزگذاری → حذف فایل خام. مسیر فقط توسط سرور ساخته می‌شود. */
export async function createBackup(){
 const url=process.env.DATABASE_URL||'';
 if(/^postgres(ql)?:/.test(url))return createPgBackup(process.env.DIRECT_URL||url);
 if(!url.startsWith('file:'))throw new Error('BACKUP_UNSUPPORTED_DB: نوع پایگاه‌داده پشتیبانی نمی‌شود.');
 await fs.mkdir(BACKUP_DIR,{recursive:true,mode:0o700});const tmp=path.join(BACKUP_DIR,'tmp-'+Date.now()+'.db');
 try{await db.$executeRawUnsafe(`VACUUM INTO '${tmp.replace(/'/g,"''")}'`);const enc=encryptBackup(await fs.readFile(tmp),backupSecret());
  const name=backupName();await fs.writeFile(path.join(BACKUP_DIR,name),enc,{mode:0o600});return{name,size:enc.length}}
 finally{await fs.rm(tmp,{force:true})}}
export async function listBackups(){await fs.mkdir(BACKUP_DIR,{recursive:true});const out=[];for(const n of await fs.readdir(BACKUP_DIR)){if(!/\.db\.enc$/.test(n))continue;const st=await fs.stat(path.join(BACKUP_DIR,n));out.push({name:n,size:st.size,createdAt:st.mtime})}return out.sort((a,b)=>b.createdAt.getTime()-a.createdAt.getTime())}

/** PostgreSQL: pg_dump (قالب custom) → رمزگذاری با همان قالب ACMB1. فایل خروجی پس از رمزگشایی با pg_restore بازیابی می‌شود. نیازمند باینری pg_dump روی سرور. */
async function createPgBackup(url:string){
 const inv=pgDumpInvocation(url);await fs.mkdir(BACKUP_DIR,{recursive:true,mode:0o700});
 const plain=await new Promise<Buffer>((resolve,reject)=>{
  const p=spawn(process.env.PG_DUMP_BIN||'pg_dump',inv.args,{env:{...process.env,...inv.env},stdio:['ignore','pipe','pipe']});
  const out:Buffer[]=[];let err='';
  p.stdout.on('data',d=>out.push(d));p.stderr.on('data',d=>{if(err.length<500)err+=String(d)});
  p.on('error',e=>reject(new Error('اجرای pg_dump ممکن نیست: '+e.message)));
  p.on('close',code=>code===0?resolve(Buffer.concat(out)):reject(new Error('pg_dump با کد '+code+' شکست خورد.')));
 });
 const enc=encryptBackup(plain,backupSecret());const name=backupName();
 await fs.writeFile(path.join(BACKUP_DIR,name),enc,{mode:0o600});return{name,size:enc.length}}
