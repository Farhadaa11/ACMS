import { PrismaClient } from './node_modules/.prisma/client/index.js';
const db = new PrismaClient();
async function main() {
  const users = await db.user.findMany({ select: { id: true, username: true, role: true, consulateId: true } });
  console.log('Users:', users.length);
  for (const u of users) console.log(' ', u.username, u.role, u.consulateId ?? 'null');
  const consulates = await db.consulate.findMany();
  console.log('Consulates:', consulates.length);
  const services = await db.service.count();
  console.log('Services:', services);
}
main().finally(() => db.$disconnect());
