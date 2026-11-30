// یک‌بار پس از `prisma db push`: خدمات قدیمی (audience خالی) را صریح می‌کند. VISA ← NON_AFGHAN، بقیه ← AFGHAN.
import {PrismaClient} from '@prisma/client';
const db=new PrismaClient();
(async()=>{
 const a=await db.service.updateMany({where:{audience:'',code:'VISA'},data:{audience:'NON_AFGHAN'}});
 const b=await db.service.updateMany({where:{audience:''},data:{audience:'AFGHAN'}});
 console.log(`VISA→NON_AFGHAN: ${a.count}، بقیه→AFGHAN: ${b.count}`);await db.$disconnect();
})();
