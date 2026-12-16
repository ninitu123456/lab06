import { createDatabase } from '../src/lib/prisma.js';
import { ROLES, seedRoles } from '../src/lib/roles.js';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not set (see apps/api/.env.example)');

const db = createDatabase(url);
try {
  await seedRoles(db);
  process.stdout.write(`Seeded roles: ${Object.keys(ROLES).join(', ')}\n`);
} finally {
  await db.$disconnect();
}
