import {db} from './db';
export async function listHistory(o:{q?:string;period?:string;kind?:string}){
 const periods=await db.historyPeriod.findMany({where:{published:true},orderBy:{sortOrder:'asc'}});
 const where:any={status:'APPROVED'};if(o.period)where.period={slug:o.period};if(o.kind&&['IMAGE','FIGURE','MONUMENT','ARTIFACT','EVENT'].includes(o.kind))where.kind=o.kind;
 if(o.q){const q=o.q.slice(0,80);where.OR=[{title:{contains:q}},{description:{contains:q}},{approxDate:{contains:q}},{creator:{contains:q}}]}
 const items=await db.historyItem.findMany({where,orderBy:{createdAt:'desc'},take:120,include:{period:{select:{title:true,slug:true}}}});return{periods,items}}
