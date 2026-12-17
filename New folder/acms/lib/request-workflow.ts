import {db} from './db';
import {enqueueStatusChange} from './notifications/service';
import {applyStatusWith,type Cur} from './request-workflow-core';

/** تغییر وضعیت اتمی؛ منطق در request-workflow-core.ts (آزمون‌شده). false = پرونده در این فاصله تغییر کرده است. */
export const applyStatus=(cur:Cur,to:string,message:string,actorName:string):Promise<boolean>=>applyStatusWith({db,enqueueStatusChange},cur,to,message,actorName);

export const twoPersonEnabled=()=>process.env.TWO_PERSON_FINAL==='true';
export const paymentRequiredBeforeFinal=()=>process.env.REQUIRE_PAYMENT_BEFORE_FINAL==='true';
