// رمزگذاری پشتیبان (AES-256-GCM). کلید اختصاصی BACKUP_ENC_KEY با scrypt مشتق می‌شود. قالب فایل: MAGIC(5)|salt(16)|iv(12)|tag(16)|داده
import {createCipheriv,createDecipheriv,randomBytes,scryptSync} from 'crypto';
const MAGIC=Buffer.from('ACMB1');
export function encryptBackup(plain:Buffer,secret:string):Buffer{
 if(!secret||secret.length<16)throw new Error('کلید پشتیبان (BACKUP_ENC_KEY) حداقل ۱۶ نویسه لازم است.');
 const salt=randomBytes(16),iv=randomBytes(12),c=createCipheriv('aes-256-gcm',scryptSync(secret,salt,32),iv),enc=Buffer.concat([c.update(plain),c.final()]);
 return Buffer.concat([MAGIC,salt,iv,c.getAuthTag(),enc])}
export function decryptBackup(file:Buffer,secret:string):Buffer{
 if(file.length<49||!file.subarray(0,5).equals(MAGIC))throw new Error('قالب فایل پشتیبان نامعتبر است.');
 const d=createDecipheriv('aes-256-gcm',scryptSync(secret,file.subarray(5,21),32),file.subarray(21,33));d.setAuthTag(file.subarray(33,49));
 return Buffer.concat([d.update(file.subarray(49)),d.final()])}
export const backupName=(d=new Date())=>'acms-'+d.toISOString().replace(/[:.]/g,'-')+'.db.enc';
export const validBackupName=(n:string)=>/^acms-[0-9TZ-]{20,30}\.db\.enc$/.test(n);
