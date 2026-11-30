/** DTO types intentionally contain only contract fields confirmed for mobile; no mock data. */
export type ApiEnvelope<T>={data:T;requestId?:string};
export type CitizenCaseSummary={id:string;reference:string;serviceCode:string;statusCode:string;updatedAt:string};
export type AppointmentSummary={id:string;officeCode:string;startsAt:string;statusCode:string};
export type DocumentChecklistItem={code:string;required:boolean;status:'missing'|'uploaded'|'under_review'|'approved'|'rejected'};
