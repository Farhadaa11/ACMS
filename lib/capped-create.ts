// سقف تعداد رکورد + درج در «یک» تراکنش Serializable (جلوگیری از «شمارش، سپس درج» ناهم‌زمان).
// کلاینت تزریق می‌شود تا بدون Prisma قابل آزمون باشد؛ روی PostgreSQL واقعی آزموده نشده است.
// فایل رمزنگاری‌شده را این تابع نمی‌نویسد و حذف نمی‌کند؛ مدیریت آن با فراخوان است.
import {SERIALIZABLE, withSerializableRetry} from './tx-retry';

export type CappedClient<Tx> = {$transaction<R>(fn: (tx: Tx) => Promise<R>, opts: {isolationLevel: 'Serializable'}): Promise<R>};
export type CappedResult<T> = {ok: true; value: T} | {ok: false; reason: 'CAP'};

export async function createWithinCap<Tx, T>(
  client: CappedClient<Tx>,
  count: (tx: Tx) => Promise<number>,
  create: (tx: Tx) => Promise<T>,
  cap: number,
  beforeCount?: (tx: Tx) => Promise<void>,
): Promise<CappedResult<T>> {
  return withSerializableRetry(() => client.$transaction(async (tx): Promise<CappedResult<T>> => {
    // قفل دامنه‌ای اختیاری باید داخل همان تراکنش و پیش از شمارش/درج گرفته شود.
    await beforeCount?.(tx);
    if ((await count(tx)) >= cap) return {ok: false, reason: 'CAP'};
    return {ok: true, value: await create(tx)};
  }, SERIALIZABLE));
}
