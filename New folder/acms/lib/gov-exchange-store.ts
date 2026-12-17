import {db} from './db';import type {ExchangeStore,ExchangeRow} from './gov-exchange';
const sel={id:true,system:true,kind:true,requestId:true,idempotencyKey:true,status:true,attempts:true,trackingId:true,httpStatus:true,errorCode:true,lastAttemptAt:true} as const;
export const prismaExchangeStore:ExchangeStore={
 findByKey:(key)=>db.govExchange.findUnique({where:{idempotencyKey:key},select:sel}) as Promise<ExchangeRow|null>,
 async createOrGet(d){try{return await db.govExchange.create({data:{...d,requestedById:d.requestedById??null},select:sel}) as ExchangeRow}catch(e:any){if(e?.code==='P2002'){const r=await db.govExchange.findUnique({where:{idempotencyKey:d.idempotencyKey},select:sel});if(r)return r as ExchangeRow}throw e}},
 async claim(id,expectedStatus,expectedAttempts,now){const r=await db.govExchange.updateMany({where:{id,status:expectedStatus,attempts:expectedAttempts},data:{status:'PENDING',attempts:{increment:1},lastAttemptAt:now}});return r.count===1},
 async finish(id,d){await db.govExchange.update({where:{id},data:{status:d.status,trackingId:d.trackingId??null,httpStatus:d.httpStatus??null,errorCode:d.errorCode??null}})}};
