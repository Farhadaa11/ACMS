export type ApplicationItem = { id: string; trackingCode: string; service: string; serviceCode: string; status: string; statusFa: string; paymentStatus: string; paymentFa: string; createdAt: string | null; lastChangeAt: string | null; invoice: { number: string; status: string; amount: number | null; currency: string | null; validUntil: string | null } | null; nextAction: 'FIX_DOCUMENTS'|'CONTINUE_PAYMENT'|'REISSUE_INVOICE'|'WAIT_FINANCE'|'WAIT_REVIEW'|'PICKUP'|'DONE'|'NONE' };
export type ApplicationsPage = { page: number; pageSize: number; total: number; pages: number; items: ApplicationItem[]; dropped: number };
export type Tone = 'success' | 'danger' | 'warning' | 'info' | 'neutral';
export declare const REQUEST_STATUSES: string[]; export declare const PAYMENT_STATUSES: string[]; export declare const NEXT_ACTIONS: string[];
export declare function statusTone(s: string): Tone; export declare function paymentTone(s: string): Tone;
export declare function parseApplicationItem(row: unknown): ApplicationItem;
export declare function parseApplicationsPage(v: unknown): ApplicationsPage;
export declare function summarizeApplications(items: ApplicationItem[]): { open: number; needsCorrection: number; awaitingPayment: number; readyForPickup: number };
export declare const NEXT_ACTION_FA: Record<ApplicationItem['nextAction'], string>;
