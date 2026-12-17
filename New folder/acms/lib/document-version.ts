// نسخه‌بندی و سقف مدارک پرونده (ACMS-004).
// شمارش سقف، خواندن آخرین نسخه و درج رکورد باید در «یک» تراکنش Serializable انجام شوند؛
// وگرنه دو بارگذاری هم‌زمان می‌توانند نسخهٔ تکراری بسازند یا از سقف عبور کنند.
// کلاینت تزریق می‌شود تا منطق بدون Prisma/دیتابیس قابل آزمون باشد (روی Prisma واقعی آزموده نشده است).
import {SERIALIZABLE, withSerializableRetry} from './tx-retry';

export const MAX_DOCS_PER_REQUEST = 40;

export type NewDocument = {
  requestId: string; category: string; originalName: string; storedName: string;
  mimeType: string; size: number; sha256: string; scan: string; uploadedById: string | null;
};
export type DocTx = {
  document: {
    count(a: {where: {requestId: string}}): Promise<number>;
    findFirst(a: {where: {requestId: string; category: string}; orderBy: {version: 'desc'}; select: {version: true}}): Promise<{version: number} | null>;
    create(a: {data: NewDocument & {version: number}}): Promise<{id: string; version: number}>;
  };
};
export type DocClient = {$transaction<T>(fn: (tx: DocTx) => Promise<T>, opts: {isolationLevel: 'Serializable'}): Promise<T>};

export type CreateResult = {ok: true; id: string; version: number} | {ok: false; reason: 'CAP'};

const isUniqueViolation = (e: unknown) => typeof e === 'object' && e !== null && (e as {code?: unknown}).code === 'P2002';

/**
 * سقف و نسخه را داخل تراکنش Serializable می‌سنجد و رکورد را درج می‌کند.
 * تعارض (P2034) و نقض قید یکتا (P2002، پس از اعمال 003_document_version_uniqueness.sql) تکرار می‌شوند.
 * فایل رمزنگاری‌شده را این تابع نمی‌نویسد و حذف هم نمی‌کند؛ مدیریت آن با فراخوان است.
 */
export async function createVersionedDocument(client: DocClient, data: NewDocument, cap = MAX_DOCS_PER_REQUEST): Promise<CreateResult> {
  return withSerializableRetry(async () => {
    try {
      return await client.$transaction(async (tx): Promise<CreateResult> => {
        if ((await tx.document.count({where: {requestId: data.requestId}})) >= cap) return {ok: false, reason: 'CAP'};
        const last = await tx.document.findFirst({where: {requestId: data.requestId, category: data.category}, orderBy: {version: 'desc'}, select: {version: true}});
        const d = await tx.document.create({data: {...data, version: (last?.version ?? 0) + 1}});
        return {ok: true, id: d.id, version: d.version};
      }, SERIALIZABLE);
    } catch (e) {
      // تبدیل به کد قابل‌تکرار تا withSerializableRetry همان تلاش مجدد را انجام دهد.
      if (isUniqueViolation(e)) throw Object.assign(new Error('document version conflict'), {code: 'P2034'});
      throw e;
    }
  });
}
