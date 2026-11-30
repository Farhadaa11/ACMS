// اتصال هستهٔ Workflow/Assignment/SLA به Prisma واقعی، قواعد وضعیت موجود و ممیزی هم‌تراکنشی.
import { db } from './db';
import { writeAuditTx } from './auth';
import { withSerializableRetry, SERIALIZABLE } from './tx-retry';
import { canMoveRequest, REQUEST_STATUSES } from './request-status';
import { PERMISSIONS, ROLES } from './rbac-core';
import { addSlaHours } from './sla-engine-core.ts';
import { performActionWith, type WfArgs } from './workflow-engine-core.ts';
import { assignWith, listEligibleWith, type AssignArgs } from './assignment-core.ts';
import * as admin from './workflow-admin-core.ts';

const tzOpts = () => ({ tz: process.env.SLA_TZ || 'Asia/Tehran', weekend: (process.env.SLA_WEEKEND ?? '5').split(',').map(Number).filter(n => Number.isInteger(n) && n >= 0 && n <= 6) });
const slaAdd = (f: Date, h: number) => addSlaHours(f, h, tzOpts());
const audit = (tx: any, userId: string, action: string, target: string) => writeAuditTx(tx, userId, action, target);

export const performWorkflowAction = (a: WfArgs) =>
  performActionWith({ db, retry: withSerializableRetry, canMove: (f, t) => canMoveRequest(f, t), addSlaHours: slaAdd, serializable: SERIALIZABLE, audit }, a);
export const assignRequest = (a: AssignArgs) => assignWith({ db, retry: withSerializableRetry, serializable: SERIALIZABLE, audit }, a);
export const listEligibleAssignees = (a: { requestId: string; skill?: string | null }) => listEligibleWith({ db }, a);

const adm = { known: { permissions: PERMISSIONS, statuses: REQUEST_STATUSES, roles: ROLES.filter(r => r !== 'CITIZEN') }, db, retry: withSerializableRetry, serializable: SERIALIZABLE, audit, addSlaHours: slaAdd } as admin.AdminDeps;
export const createWorkflowDefinition = (w: admin.Who, a: Parameters<typeof admin.createDefinitionWith>[2]) => admin.createDefinitionWith(adm, w, a);
export const replaceWorkflowDraft = (w: admin.Who, a: Parameters<typeof admin.replaceDraftStepsWith>[2]) => admin.replaceDraftStepsWith(adm, w, a);
export const newWorkflowDraft = (w: admin.Who, a: { definitionId: string }) => admin.newDraftWith(adm, w, a);
export const publishWorkflowVersion = (w: admin.Who, a: { versionId: string }) => admin.publishVersionWith(adm, w, a);
export const startWorkflow = (w: admin.Who, a: { requestId: string; definitionId: string }) => admin.startInstanceWith(adm, w, a);
export const extendStepSla = (w: admin.Who & { canExtend: boolean }, a: { instanceId: string; newDueAt: Date; reason: string }) => admin.extendSlaWith(adm, w, { ...a, ...tzOpts() });
export const scanStepSla = () => admin.scanStepSlaWith(adm, tzOpts());
