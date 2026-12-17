import {createHash} from 'node:crypto';

export const normalizeBankTrace=(v:string)=>v.trim().toUpperCase().replace(/[^A-Z0-9\-_/]/g,'').slice(0,40);
export const isSafeManualReceipt=(v:string)=>/^[A-Z0-9\-_/]{4,40}$/.test(normalizeBankTrace(v));
export const receiptFingerprint=(requestId:string,trace:string)=>createHash('sha256').update(requestId+'|'+normalizeBankTrace(trace)).digest('hex');
