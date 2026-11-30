export type CacheEntry<T = unknown> = { data: T | undefined; error: unknown; updatedAt: number; promise?: Promise<T>; version: number };
export declare function createQueryCache(o?: { now?: () => number }): {
  get<T = unknown>(key: string): CacheEntry<T> | undefined;
  fetchKey<T>(key: string, fetcher: () => Promise<T>, o?: { staleMs?: number; force?: boolean }): Promise<T>;
  invalidate(prefix?: string): void; clear(): void; subscribe(fn: (key: string) => void): () => void; size(): number;
};
