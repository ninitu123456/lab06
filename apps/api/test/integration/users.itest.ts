import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createDatabase } from '../../src/lib/prisma.js';
import { seedRoles } from '../../src/lib/roles.js';
import { createPrismaUserRepository } from '../../src/repositories/userRepository.js';

const db = createDatabase(process.env.DATABASE_URL!);
const users = createPrismaUserRepository(db);

beforeAll(() => seedRoles(db));
beforeEach(async () => {
  await db.userRole.deleteMany();
  await db.user.deleteMany();
});
afterAll(() => db.$disconnect());

describe('Prisma user repository', () => {
  it('creates one row when the first 20 requests of a user arrive together', async () => {
    const records = await Promise.all(
      Array.from({ length: 20 }, () => users.upsertFromAuth({ uid: 'uid-tu', email: 'tu@example.com', name: 'Tú' })),
    );
    expect(new Set(records.map((record) => record.id)).size).toBe(1);
    expect(await db.user.count()).toBe(1);
  });

  it('updates the profile but keeps known values when the token lacks them', async () => {
    const first = await users.upsertFromAuth({ uid: 'uid-tu', email: 'tu@example.com', name: 'Tú' });
    expect(await users.upsertFromAuth({ uid: 'uid-tu', name: 'Thiên Tú' })).toEqual({ ...first, displayName: 'Thiên Tú' });
    expect(await users.upsertFromAuth({ uid: 'uid-tu' })).toEqual({ ...first, displayName: 'Thiên Tú' });
  });

  it('accepts a display name longer than the column', async () => {
    const record = await users.upsertFromAuth({ uid: 'uid-long', name: 'a'.repeat(500) });
    expect(record.displayName).toHaveLength(200);
  });

  it('grants a role to the right user only, and granting twice is harmless', async () => {
    await users.upsertFromAuth({ uid: 'uid-mod' });
    await users.upsertFromAuth({ uid: 'uid-tu' });
    expect(await users.grantRole('uid-mod', 'moderator')).toBe(true);
    expect(await users.grantRole('uid-mod', 'moderator')).toBe(true);
    expect(await users.hasRole('uid-mod', 'moderator')).toBe(true);
    expect(await users.hasRole('uid-tu', 'moderator')).toBe(false);
    expect(await users.hasRole('uid-unknown', 'moderator')).toBe(false);
    expect(await users.grantRole('uid-unknown', 'moderator')).toBe(false);
  });
});
