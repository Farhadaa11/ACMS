export declare function filterServices<T extends { title?: string; code?: string; description?: string | null; audience?: string }>(services: T[], query?: string, audience?: 'ALL' | 'AFGHAN' | 'NON_AFGHAN'): T[];
export declare function chunkFields<T>(fields: T[], size: number): T[][];
