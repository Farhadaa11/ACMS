// انتقال دادهٔ SQLite → PostgreSQL (پیش‌فرض: dry-run؛ فقط شمارش). هرگز روی دادهٔ عملیاتی بدون پشتیبان و آزمون روی staging اجرا نشود.
// پیش‌نیاز:
//   1) npm run db:generate:sqlite-source (با SQLITE_SOURCE_URL تنظیم‌شده؛ کلاینت منبع)
//   2) ابتدا Migrationهای دائمی را با scripts/create-pg-baseline.mjs و سپس در Development با db:migration:create بسازید؛ این ابزار فقط داده را کپی می‌کند و Migration ایجاد/اعمال نمی‌کند.
//   3) npm run db:generate:pg   (کلاینت مقصد = @prisma/client)
// dry-run: SQLITE_SOURCE_URL=file:./dev.db DATABASE_URL=postgresql://... npx tsx scripts/migrate-sqlite-to-postgres.ts
// execute فقط روی staging دورریختنی و پس از توقف نوشتن مبدأ: ACMS_ALLOW_SQLITE_TO_PG_MIGRATION=1 ACMS_PG_MIGRATION_TARGET=disposable ACMS_SQLITE_SOURCE_FROZEN=1 ACMS_PG_MIGRATION_CONFIRM_TARGET=host:port/database SQLITE_SOURCE_URL=file:./dev.db DATABASE_URL=postgresql://... npx tsx scripts/migrate-sqlite-to-postgres.ts --execute
import {readFileSync} from 'fs';import {resolve} from 'path';
import {loadPostgresEnv} from './env-bootstrap.mjs';
loadPostgresEnv();
import {parseSchema,orderModels} from './migrate-order-core';
import {comparePrismaSchemas} from './prisma-schema-parity.mjs';
import {assertMigrationExecutionAllowed,assertMigrationUrls,assertModelsHaveStableIds,assertTargetTablesEmpty,findCountMismatches,assertMigrationSetApplied} from './migration-safety-core.mjs';
import {assertPostgresMigrationHistory,getMigrationNames} from '../lib/prisma-migration-guard.mjs';
const execute=process.argv.includes('--execute');
const deprecatedAllowNonEmpty=process.argv.includes('--allow-nonempty');
const src=process.env.SQLITE_SOURCE_URL||'',dst=process.env.DIRECT_URL||process.env.DATABASE_URL||'';
if(deprecatedAllowNonEmpty){console.error('--allow-nonempty حذف شده است؛ انتقال فقط به مقصد کاملاً خالی مجاز است.');process.exit(1)}
try{
  if(execute) assertMigrationExecutionAllowed({sourceUrl:src,targetUrl:dst,nodeEnv:process.env.NODE_ENV,approval:process.env.ACMS_ALLOW_SQLITE_TO_PG_MIGRATION,targetKind:process.env.ACMS_PG_MIGRATION_TARGET,sourceFrozen:process.env.ACMS_SQLITE_SOURCE_FROZEN,confirmTarget:process.env.ACMS_PG_MIGRATION_CONFIRM_TARGET});
  else assertMigrationUrls({sourceUrl:src,targetUrl:dst});
}catch(error){console.error(error instanceof Error?error.message:error);process.exit(1)}
const lower=(n:string)=>n[0].toLowerCase()+n.slice(1);
const BATCH=500;
async function assertTargetSchemaReady(client:any, modelNames:string[]){
  const files=assertPostgresMigrationHistory(process.cwd());
  const expectedMigrations=getMigrationNames(files);
  const migrationTable=await client.$queryRawUnsafe("SELECT to_regclass(current_schema() || '._prisma_migrations') AS present");
  if(!migrationTable?.[0]?.present)throw new Error('PostgreSQL schema is not initialized by Prisma migrations; _prisma_migrations is missing.');
  const applied=await client.$queryRawUnsafe('SELECT migration_name, finished_at, rolled_back_at FROM "_prisma_migrations" ORDER BY migration_name');
  assertMigrationSetApplied(expectedMigrations,applied);
  const tables=await client.$queryRawUnsafe("SELECT table_name FROM information_schema.tables WHERE table_schema=current_schema() AND table_type='BASE TABLE'");
  const actual=new Set<string>(tables.map((x:any)=>x.table_name).filter((x:string)=>x!=='_prisma_migrations'));
  const expected=new Set(modelNames);
  const missing=[...expected].filter(x=>!actual.has(x));
  const unexpected=[...actual].filter(x=>!expected.has(x));
  if(missing.length||unexpected.length)throw new Error(`Target table set differs from Prisma schema; missing=${missing.join(',')||'-'} unexpected=${unexpected.join(',')||'-'}.`);
}

async function main(){
  const sqliteSchema=readFileSync(resolve('prisma/schema.prisma'),'utf8');
  const postgresSchema=readFileSync(resolve('prisma/schema.postgres.prisma'),'utf8');
  if(!comparePrismaSchemas(sqliteSchema,postgresSchema).equal) throw new Error('SQLite و PostgreSQL schemas differ; refusing data copy.');
  const models=parseSchema(sqliteSchema);
  assertModelsHaveStableIds(models);
  const {order,cyclic}=orderModels(models);
  if(cyclic.length) throw new Error('چرخهٔ وابستگی بین مدل‌ها؛ انتقال متوقف شد: '+cyclic.join(', '));
  const info=new Map(models.map(m=>[m.name,m]));
  const {PrismaClient:Src}=require(resolve('node_modules/.prisma/client-sqlite'));
  const {PrismaClient:Dst}=require('@prisma/client');
  const s=new Src({datasources:{db:{url:src}}}),d=new Dst({datasources:{db:{url:dst}}});
  // Fail fast: every model in schema.prisma must exist in BOTH generated clients. A stale source client (older than
  // schema.prisma) would otherwise crash mid-run or silently drop models/columns. No model may be silently omitted.
  const missingSrc=models.map(m=>m.name).filter(n=>typeof (s as any)[lower(n)]?.count!=='function');
  const missingDst=models.map(m=>m.name).filter(n=>typeof (d as any)[lower(n)]?.count!=='function');
  if(missingSrc.length||missingDst.length){
    await s.$disconnect();await d.$disconnect();
    throw new Error(`Generated Prisma clients are stale; refusing to run. missing in SQLite source client: ${missingSrc.join(', ')||'-'}; missing in PostgreSQL target client: ${missingDst.join(', ')||'-'}. Run: npm run db:sync:sqlite-source && npm run db:generate:sqlite-source && npm run db:generate:pg`);
  }
  try{
    const run=async(sourceTx:any,targetTx:any)=>{
      const preflight:{model:string;source:number;target:number}[]=[];
      for(const name of order){const k=lower(name);preflight.push({model:name,source:await sourceTx[k].count(),target:await targetTx[k].count()});}
      if(execute){
        assertTargetTablesEmpty(preflight);
        await assertTargetSchemaReady(targetTx,models.map(m=>m.name));
      }
      const report:{model:string;source:number;target:number;copied:number}[]=[];
      for(const name of order){
        const k=lower(name),m=info.get(name)!,sc=preflight.find(x=>x.model===name)!.source;
        let copied=0;
        if(execute&&sc>0){
          const strip=new Set(m.selfFkFields);let cursor:any=undefined;
          for(;;){
            const rows:any[]=await sourceTx[k].findMany({take:BATCH,...(cursor?{skip:1,cursor:{[m.idField!]:cursor}}:{}),orderBy:{[m.idField!]:'asc'}});
            if(!rows.length)break;
            const data=m.selfRef?rows.map(r=>Object.fromEntries(Object.entries(r).map(([a,b])=>[a,strip.has(a)?null:b]))):rows;
            await targetTx[k].createMany({data});copied+=rows.length;
            if(m.selfRef)for(const r of rows){const patch:any={};for(const f of strip)if(r[f]!=null)patch[f]=r[f];if(Object.keys(patch).length)await targetTx[k].update({where:{[m.idField!]:r[m.idField!]},data:patch})}
            cursor=rows[rows.length-1][m.idField!];
          }
        }
        const targetCount=execute?await targetTx[k].count():preflight.find(x=>x.model===name)!.target;
        report.push({model:name,source:sc,target:targetCount,copied});
      }
      const bad=execute?findCountMismatches(report):[];
      if(bad.length)throw new Error('PostgreSQL target row counts differ after copy: '+bad.map((x: {model:string;source:number;target:number})=>`${x.model}(${x.source}→${x.target})`).join(', '));
      for(const row of report)console.log(`${row.model.padEnd(28)} source=${row.source} target=${row.target}${execute?` copied=${row.copied}`:''}`);
      return report;
    };
    if(execute){
      // A consistent SQLite read snapshot plus one PostgreSQL transaction makes a failed copy fully rollbackable.
      await s.$transaction(async(sourceTx:any)=>d.$transaction(async(targetTx:any)=>run(sourceTx,targetTx),{maxWait:30_000,timeout:900_000}),{maxWait:30_000,timeout:900_000});
      console.log('PASS: تمام مدل‌ها در یک تراکنش PostgreSQL کپی شدند؛ شمارش رکوردها با snapshot منبع یکسان است.');
    }else{
      await s.$transaction(async(sourceTx:any)=>run(sourceTx,d),{maxWait:30_000,timeout:900_000});
      console.log('dry-run: هیچ داده‌ای نوشته نشد. برای اجرا --execute و تأییدهای محیط disposable لازم است.');
    }
  }finally{await s.$disconnect();await d.$disconnect()}
}

main().catch(e=>{console.error(e instanceof Error?e.message:e);process.exit(1)});
