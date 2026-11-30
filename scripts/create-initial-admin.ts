/**
 * One-time creation of the first SUPER_ADMIN for a fresh production database.
 * The demo seed is (deliberately) disabled in production, so without this nobody could sign in.
 * - Credentials come from environment variables only; the password is never printed or stored in files.
 * - Refuses to run if a SUPER_ADMIN already exists (cannot be used later as a backdoor to add admins).
 * - The account is created with a temporary password: it must be changed at first sign-in.
 */
import { loadAcmsEnv } from './env-bootstrap.mjs';
loadAcmsEnv();
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { validateAdminInput } from './initial-admin-core.mjs';
import { tempPasswordFields } from '../lib/biometric-access-core';

const db = new PrismaClient();
async function main() {
  const { username, password, fullName } = validateAdminInput(process.env);
  const existing = await db.user.count({ where: { role: 'SUPER_ADMIN' } });
  if (existing > 0) throw new Error('A SUPER_ADMIN already exists; refusing to create another. Use the admin UI instead.');
  if (await db.user.findUnique({ where: { username } })) throw new Error('That username is already taken.');
  const passwordHash = await bcrypt.hash(password, 12);
  await db.user.create({ data: { username, passwordHash, fullName, role: 'SUPER_ADMIN', ...tempPasswordFields(new Date()) } });
  console.log(`Initial administrator "${username}" created. Sign in and change the password immediately (it expires).`);
}
main().catch((e) => { console.error(e instanceof Error ? e.message : 'failed'); process.exitCode = 1; }).finally(() => db.$disconnect());
