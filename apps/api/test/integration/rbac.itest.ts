import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createDatabase } from '../../src/lib/prisma.js';
import { ROLES, seedRoles } from '../../src/lib/roles.js';

const db = createDatabase(process.env.DATABASE_URL!);
const newUser = (firebaseUid: string) => db.user.create({ data: { firebaseUid } });

beforeAll(() => seedRoles(db));
beforeEach(async () => {
  await db.userRole.deleteMany();
  await db.user.deleteMany();
});
afterAll(() => db.$disconnect());

describe('users, roles, user_roles', () => {
  it('seeding twice keeps one row per role', async () => {
    await seedRoles(db);
    expect((await db.role.findMany()).map((role) => role.name)).toEqual(Object.keys(ROLES));
  });

  it('rejects a second user with the same Firebase uid', async () => {
    await newUser('uid-tu');
    await expect(newUser('uid-tu')).rejects.toMatchObject({ code: 'P2002' });
  });

  it('rejects a role assignment that points to a missing user or role (foreign keys)', async () => {
    const user = await newUser('uid-tu');
    const role = await db.role.findUniqueOrThrow({ where: { name: 'moderator' } });
    const missing = '00000000-0000-4000-8000-000000000000';
    await expect(db.userRole.create({ data: { userId: missing, roleId: role.id } })).rejects.toMatchObject({ code: 'P2003' });
    await expect(db.userRole.create({ data: { userId: user.id, roleId: 999_999 } })).rejects.toMatchObject({ code: 'P2003' });
  });

  it('rejects the same role twice, and a role in use cannot be deleted', async () => {
    const user = await newUser('uid-tu');
    const role = await db.role.findUniqueOrThrow({ where: { name: 'moderator' } });
    await db.userRole.create({ data: { userId: user.id, roleId: role.id } });
    await expect(db.userRole.create({ data: { userId: user.id, roleId: role.id } })).rejects.toMatchObject({ code: 'P2002' });
    await expect(db.role.delete({ where: { id: role.id } })).rejects.toThrow();
  });

  it('removes the role assignments together with the user', async () => {
    const user = await newUser('uid-tu');
    const role = await db.role.findUniqueOrThrow({ where: { name: 'moderator' } });
    await db.userRole.create({ data: { userId: user.id, roleId: role.id } });
    await db.user.delete({ where: { id: user.id } });
    expect(await db.userRole.count()).toBe(0);
  });

  it('has an index that starts with every foreign key column', async () => {
    const rows = await db.$queryRaw<{ column: string; indexed: boolean }[]>`
      SELECT a.attname AS column,
             EXISTS (SELECT 1 FROM pg_index i WHERE i.indrelid = c.conrelid AND i.indkey[0] = c.conkey[1]) AS indexed
      FROM pg_constraint c
      JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
      WHERE c.contype = 'f' AND c.conrelid = 'user_roles'::regclass
      ORDER BY 1`;
    expect(rows).toEqual([
      { column: 'granted_by', indexed: true },
      { column: 'role_id', indexed: true },
      { column: 'user_id', indexed: true },
    ]);
  });
});
