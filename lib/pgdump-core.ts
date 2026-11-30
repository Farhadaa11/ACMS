// Compatibility wrapper for existing TypeScript imports; implementation is provider-neutral.
import {pgDumpInvocation as dump, pgRestoreInvocation as restore} from '../scripts/pgdump-core.mjs';

export type PgInvocation = {args: string[]; env: Record<string, string>};

const normalize = (value: {args: string[]; env: object}): PgInvocation => ({
  args: value.args,
  env: Object.fromEntries(Object.entries(value.env).map(([key, item]) => [key, String(item)])),
});

export const pgDumpInvocation = (databaseUrl: string): PgInvocation => normalize(dump(databaseUrl));
export const pgRestoreInvocation = (databaseUrl: string, archivePath: string): PgInvocation => normalize(restore(databaseUrl, archivePath));
